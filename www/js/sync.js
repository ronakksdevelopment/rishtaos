// Sync: a private chat between two linked phones.
// Messages are end-to-end encrypted and relayed (relay.js), so it works on any network.
(() => {
  const KEY = 'rishtaos.chat.v1', NS = 'rishtaos4/', MAX_MSGS = 500, CODE_LIFE = 5 * 60e3;
  const EMOJI = '😀 😂 🥰 😍 😘 😊 😉 😎 🤗 🤔 😴 😅 🥺 😢 😭 😡 🙄 😋 🤭 😇 👍 👎 👏 🙏 👋 💪 ❤️ 💕 💔 🔥 ✨ 🎉 🌹 ☕ 🍫 🎂'.split(' ');
  const $ = id => document.getElementById(id);
  const sheet = $('sheetSync'), chat = $('chat'), log = $('chatLog'), input = $('chatInput'), video = $('syncVideo');

  const { random, aesKey, seal, unseal, keyPair, agree } = window.Relay;
  const OFFLINE = 'Can’t reach the relay. Check your internet.';
  const newCode = () => String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
  const clean = s => Array.from(String(s ?? '').replace(/\s+/g, ' ').trim()).slice(0, 20).join('');
  const initial = s => (Array.from(s || '?')[0] || '?').toUpperCase();

  /* ---------- saved data ---------- */
  const blank = () => ({ nick: '', link: null, msgs: [], unread: 0 });
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      return d && Array.isArray(d.msgs) ? { ...blank(), ...d } : blank();
    } catch (e) { return blank(); }
  }
  let db = load();
  function save() {
    if (db.msgs.length > MAX_MSGS) db.msgs.splice(0, db.msgs.length - MAX_MSGS);
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) {
      db.msgs.splice(0, Math.ceil(db.msgs.length / 2));
      try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e2) { showToast('Could not save the chat. Storage is full.', 'error'); }
    }
  }

  /* ---------- live link between the two phones ---------- */
  let relay = null, mySession = '', peerSession = '', lastSeen = 0, lastPing = 0, partnerLeft = false;
  let inbox = Promise.resolve(), outbox = Promise.resolve();
  const tried = new Map();
  const active = () => !!(db.link && db.link.on && !db.link.ended);
  const online = () => !!(relay && relay.ready && peerSession && Date.now() - lastSeen < 14000);

  function openLink() {
    const link = db.link, key = aesKey(link.key), host = link.role === 'host';
    mySession = random(8); peerSession = ''; lastPing = 0; tried.clear();
    const r = relay = window.Relay.open(`${NS}l/${link.room}/${host ? 'h' : 'g'}`, {
      onReady: () => { if (relay === r) { post('hi'); update(); } },
      onData: p => {
        inbox = inbox.then(async () => {
          const d = await unseal(key, p.box);
          if (d && relay === r) onData(d);
        }).catch(e => console.warn(e));
      },
    });
    r.out = `${NS}l/${link.room}/${host ? 'g' : 'h'}`;
    r.key = key;
  }

  function post(t, extra = {}, qos = 1) {
    const r = relay;
    if (!r) return;
    const data = { t, s: mySession, to: peerSession, ...extra };
    outbox = outbox.then(async () => r.send(r.out, { box: await seal(r.key, data) }, qos)).catch(e => console.warn(e));
  }

  // Forget the link now; close it after anything already queued (a goodbye) has left.
  function dropLink(linger = 0) {
    const r = relay;
    relay = null; peerSession = '';
    hideTyping();
    if (r) outbox.then(() => r.close(linger));
  }

  // `to` must name this run of the app, so old or copied packets are ignored.
  function onData(d) {
    if (!active() || typeof d.s !== 'string') return;
    if (d.to !== mySession) {
      if (d.t === 'hi') post('yo', { to: d.s });
      return;
    }
    if (d.t === 'bye') { peerSession = ''; partnerLeft = d.why === 'off'; hideTyping(); return update(); }
    if (d.t === 'unlink') {
      db.link.ended = true; db.link.on = false; save(); dropLink();
      showToast(`${db.link.name} unlinked this chat.`, 'error');
      update(); return renderLog();
    }
    const fresh = d.s !== peerSession || !online();
    peerSession = d.s; lastSeen = Date.now(); partnerLeft = false;
    if (fresh || d.t === 'ping' || d.t === 'hi') post('pong', {}, 0);
    if (fresh) db.msgs.filter(m => m.me && !m.ok).forEach(sendMsg);
    if (d.t === 'msg') receive(d);
    else if (d.t === 'typing') showTyping();
    else if (d.t === 'ack') {
      const m = db.msgs.find(m => m.me && m.id === d.id);
      if (m && !m.ok) { m.ok = true; save(); renderLog(); }
    }
    if (fresh) update();
  }

  function receive(d) {
    if (typeof d.id !== 'string' || typeof d.text !== 'string') return;
    const id = d.id.slice(0, 40);
    hideTyping();
    if (!db.msgs.some(m => !m.me && m.id === id)) {
      const m = { id, me: false, text: d.text.slice(0, 1000), ts: Math.min(Number(d.ts) || Date.now(), Date.now()) };
      db.msgs.push(m);
      if (!watching()) {
        db.unread++;
        showToast(`${db.link.name}: ${m.text.length > 60 ? Array.from(m.text).slice(0, 60).join('') + '…' : m.text}`);
      }
      save(); renderLog(); update();
    }
    post('ack', { id });
  }

  function sendMsg(m) { tried.set(m.id, Date.now()); post('msg', { id: m.id, text: m.text, ts: m.ts }); }

  // One steady loop keeps the link alive: heartbeat and resending.
  function tick() {
    if (!active()) return;
    if (!navigator.onLine) { if (relay) dropLink(); return update(); }
    if (!relay) openLink();
    else if (relay.ready) {
      const now = Date.now();
      if (!document.hidden && now - lastPing > 4000) { lastPing = now; post(online() ? 'ping' : 'hi', {}, 0); }
      if (online()) db.msgs.forEach(m => { if (m.me && !m.ok && now - (tried.get(m.id) || 0) > 6000) sendMsg(m); });
    }
    update();
  }

  function setOn(on) {
    if (!db.link || db.link.ended) return;
    db.link.on = on; save();
    partnerLeft = false;
    if (on) tick();
    else { post('bye', { why: 'off' }); dropLink(500); }
    update();
  }

  async function unlink() {
    const l = db.link;
    if (!l) return;
    if (!l.ended && !await askConfirm('Unlink this phone?', `The chat with ${l.name} will be deleted from this phone.`)) return;
    post('unlink');
    dropLink(500);
    db = { ...blank(), nick: db.nick };
    save(); closeChat(); renderLog(); update();
    showToast('Unlinked.');
  }

  function status() {
    const l = db.link;
    if (!l) return ['none', ''];
    if (l.ended) return ['ended', `${l.name} unlinked`];
    if (!l.on) return ['off', 'Disconnected'];
    if (!navigator.onLine) return ['off', 'No internet'];
    if (online()) return ['on', 'Connected'];
    if (relay && relay.ready) return ['wait', partnerLeft ? `${l.name} disconnected` : `Waiting for ${l.name}`];
    return ['wait', 'Connecting…'];
  }

  /* ---------- chat room ---------- */
  const watching = () => chat.classList.contains('open') && !document.hidden;
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function update() {
    const [state, text] = status(), l = db.link;
    $('chatState').dataset.state = state;
    setText($('chatStateText'), text);
    setText($('chatName'), l ? l.name : 'Chat');
    setText($('chatAvatar'), initial(l && l.name));
    const toggle = $('chatToggle');
    toggle.hidden = !l || l.ended;
    setText(toggle, l && l.on ? 'Disconnect' : 'Connect');
    toggle.classList.toggle('primary', !!l && !l.on);
    $('chatForm').hidden = !l || l.ended;
    $('chatEnded').hidden = !(l && l.ended);
    if (l && l.ended) $('chatEmoji').hidden = true;
    const badge = $('syncBadge');
    badge.hidden = !(state === 'on' || db.unread);
    badge.classList.toggle('count', !!db.unread);
    setText(badge, db.unread ? String(Math.min(db.unread, 99)) : '');
    $('qaSync').setAttribute('aria-label', db.unread ? `Sync, ${db.unread} unread` : state === 'on' ? 'Sync, connected' : 'Sync');
    setText($('chatRowSub'), !l ? 'Link two phones and talk' : `${l.name} · ${db.unread ? db.unread + ' new' : l.ended ? 'unlinked' : text}`);
  }

  function dayLabel(ts) {
    const d = new Date(ts), today = new Date(), y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  function renderLog(toEnd) {
    const stick = toEnd || log.scrollHeight - log.scrollTop - log.clientHeight < 80, top = log.scrollTop;
    const out = document.createDocumentFragment();
    let day = '';
    db.msgs.forEach(m => {
      const label = dayLabel(m.ts);
      if (label !== day) out.appendChild(el('p', 'chat-day', day = label));
      const row = el('div', 'msg' + (m.me ? ' me' : ''));
      // one to three emoji on their own are shown large
      const big = /^(?:\p{Extended_Pictographic}\uFE0F?\s?){1,3}$/u.test(m.text);
      row.appendChild(el('p', big ? 'big' : '', m.text));
      const meta = el('small', '', new Date(m.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      if (m.me) {
        const i = el('i', m.ok ? 'fa-solid fa-check' : 'fa-regular fa-clock');
        i.title = m.ok ? 'Delivered' : 'Sends when connected';
        i.setAttribute('aria-label', i.title);
        meta.appendChild(i);
      }
      row.appendChild(meta);
      out.appendChild(row);
    });
    if (!db.msgs.length && db.link) out.appendChild(el('p', 'chat-empty', `Say hi to ${db.link.name} 👋`));
    log.replaceChildren(out);
    log.scrollTop = stick ? log.scrollHeight : top;
  }

  let typingT = 0, sentTyping = 0;
  function showTyping() {
    setText($('chatTyping'), `${db.link.name} is typing…`);
    $('chatTyping').classList.add('show');
    clearTimeout(typingT);
    typingT = setTimeout(hideTyping, 3000);
  }
  function hideTyping() { clearTimeout(typingT); $('chatTyping').classList.remove('show'); }

  function fit() {
    const vv = window.visualViewport;
    // on phones, keep the message box above the on-screen keyboard
    const use = vv && chat.classList.contains('open') && matchMedia('(pointer:coarse)').matches;
    chat.style.height = use ? vv.height + 'px' : '';
    chat.style.top = use ? vv.offsetTop + 'px' : '';
  }
  function seen() { if (db.unread && watching()) { db.unread = 0; save(); update(); } }
  function openChat() {
    if (!db.link) return;
    closeSheet('sheetSync');
    chat.classList.add('open');
    document.body.style.overflow = 'hidden';
    fit(); seen(); update(); renderLog(true); tick();
  }
  function closeChat() {
    if (!chat.classList.contains('open')) return;
    chat.classList.remove('open');
    document.body.style.overflow = '';
    $('chatEmoji').hidden = true; input.blur(); fit();
  }
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 120) + 'px'; }

  function submit() {
    const text = input.value.trim();
    if (!text || !db.link || db.link.ended) return;
    const m = { id: random(8), me: true, text: text.slice(0, 1000), ts: Date.now(), ok: false };
    db.msgs.push(m); save();
    input.value = ''; grow(); sentTyping = 0;
    if (online()) sendMsg(m);
    renderLog(true);
  }

  /* ---------- pairing: create or join ---------- */
  let pair = null, doneT = 0;
  const STEPS = { menu: 'Sync', setup: 'Chat', create: 'Create', join: 'Join', done: 'Linked' };
  let current = 'menu';
  function step(name) {
    current = name;
    sheet.querySelectorAll('[data-step]').forEach(s => s.hidden = s.dataset.step !== name);
    setText($('syncTitle'), STEPS[name]);
    $('syncBack').hidden = name === 'menu' || name === 'done';
  }
  function thread(id, state, them) {
    const t = $(id);
    t.dataset.state = state;
    t.firstElementChild.textContent = initial(db.nick);
    t.lastElementChild.textContent = them ? initial(them) : '?';
  }

  const pairTopic = (code, who) => `${NS}p/${code}/${who}`;
  // handle packets one at a time, in order
  const inOrder = (me, fn) => p => { me.chain = (me.chain || Promise.resolve()).then(() => pair === me && fn(p)).catch(e => console.warn(e)); };

  function endPair(linger = 0) {
    const p = pair;
    pair = null;
    stopScan();
    if (!p) return;
    clearTimeout(p.timer); clearInterval(p.every);
    if (!p.relay) return;
    if (!p.done) { // tell the other side we left
      if (p.host && p.cand) { p.relay.send(pairTopic(p.code, p.cand.id), { t: 'no' }); linger = 300; }
      if (!p.host && p.keys) { p.relay.send(pairTopic(p.code, 'h'), { t: 'cancel', id: p.id }); linger = 300; }
    }
    p.relay.close(linger);
  }

  function createFail(text) {
    endPair();
    $('syncQr').replaceChildren();
    setText($('syncCode'), '––––');
    setText($('syncCreateMsg'), text);
    $('syncAsk').hidden = true; $('syncRetry').hidden = false;
    thread('syncThreadCreate', 'off');
  }

  function create() {
    endPair(); step('create');
    const me = { host: true, code: newCode(), token: random(8), cand: null };
    pair = me;
    $('syncQr').replaceChildren(el('i', 'fa-solid fa-spinner fa-spin'));
    setText($('syncCode'), '––––');
    $('syncAsk').hidden = true; $('syncRetry').hidden = true;
    setText($('syncCreateMsg'), 'Getting a code…'); thread('syncThreadCreate', 'wait');
    if (!navigator.onLine) return createFail('No internet. Connect and try again.');
    if (!crypto.subtle) return createFail('This device can’t run live chat.');
    me.kp = keyPair();

    const waiting = () => { $('syncAsk').hidden = true; setText($('syncCreateMsg'), 'Waiting for the other phone…'); thread('syncThreadCreate', 'wait'); };
    const reply = (id, packet) => me.relay.send(pairTopic(me.code, id), packet);
    const welcome = async c => reply(c.id, { t: 'welcome', box: await seal(c.keys.pair, { name: db.nick }) });
    me.approve = () => {
      const c = me.cand;
      if (!c || !c.keys) return;
      c.approved = true;
      $('syncAsk').hidden = true;
      setText($('syncCreateMsg'), 'Connecting…');
      welcome(c);
    };

    const onPacket = async p => {
      if (typeof p.id !== 'string' || !/^[0-9a-f]{16}$/.test(p.id)) return;
      if (p.t === 'knock') {
        if (me.cand && me.cand.id !== p.id) return reply(p.id, { t: 'busy' });
        if (!me.cand) me.cand = { id: p.id, pub: p.pub };
        me.cand.seen = Date.now();
        return reply(p.id, { t: 'hello', pub: (await me.kp).pub });
      }
      const c = me.cand;
      if (!c || c.id !== p.id) return;
      c.seen = Date.now();
      if (p.t === 'cancel') { me.cand = null; return waiting(); }
      if (p.t === 'join') {
        if (c.approved) return welcome(c); // the first welcome got lost
        if (c.keys) return; // still waiting for Accept
        const { priv } = await me.kp;
        let keys = await agree(priv, c.pub, me.token), d = await unseal(keys.pair, p.box);
        const scanned = !!d;
        if (!d) { keys = await agree(priv, c.pub, ''); d = await unseal(keys.pair, p.box); }
        if (!d || pair !== me || me.cand !== c) return;
        c.keys = keys; c.name = clean(d.name) || 'Partner';
        thread('syncThreadCreate', 'wait', c.name);
        // scanning the QR proves they can see this screen; a typed code needs a yes
        if (scanned) return me.approve();
        setText($('syncAskText'), `${c.name} wants to connect`);
        $('syncAsk').hidden = false;
        setText($('syncCreateMsg'), 'Do you know them?');
      } else if (p.t === 'ok' && c.approved) {
        const d = await unseal(c.keys.pair, p.box);
        if (d && d.ok && pair === me) finish({ role: 'host', room: c.keys.room, key: c.keys.key, name: c.name });
      }
    };

    me.timer = setTimeout(() => createFail(OFFLINE), 15000);
    me.relay = window.Relay.open(pairTopic(me.code, 'h'), {
      onData: inOrder(me, onPacket),
      onReady: () => {
        if (pair !== me || me.shown) return;
        me.shown = true;
        clearTimeout(me.timer);
        me.timer = setTimeout(() => createFail('Code expired.'), CODE_LIFE);
        const qr = qrcode(0, 'M');
        qr.addData(`rishtaos:pair:${me.code}:${me.token}`); qr.make();
        $('syncQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
        setText($('syncCode'), me.code);
        waiting();
        // drop someone who went away without saying so
        me.every = setInterval(() => { if (me.cand && Date.now() - me.cand.seen > 12000) { me.cand = null; waiting(); } }, 2000);
      },
    });
  }

  function joinMsg(text, busy = false) {
    setText($('syncJoinMsg'), text);
    ['syncJoinBtn', 'syncScanBtn', 'syncCodeInput'].forEach(id => $(id).disabled = busy);
  }
  function joinFail(text) { endPair(); joinMsg(text); }

  function join(code, token = '') {
    endPair();
    if (!navigator.onLine) return joinMsg('No internet. Connect and try again.');
    if (!crypto.subtle) return joinMsg('This device can’t run live chat.');
    const me = { code, id: random(8) };
    pair = me;
    joinMsg('Looking for the other phone…', true);
    me.kp = keyPair();
    const toHost = packet => me.relay.send(pairTopic(code, 'h'), { ...packet, id: me.id });
    // repeated until answered, so a lost packet does no harm
    const knock = async () => {
      if (pair === me) toHost(me.box ? { t: 'join', box: me.box } : { t: 'knock', pub: (await me.kp).pub });
    };
    const onPacket = async p => {
      if (p.t === 'hello' && !me.keys) {
        me.keys = await agree((await me.kp).priv, p.pub, token);
        me.box = await seal(me.keys.pair, { name: db.nick });
        if (pair !== me) return;
        clearTimeout(me.timer);
        me.timer = setTimeout(() => joinFail('No answer. Try again.'), 60000);
        joinMsg(token ? 'Connecting…' : 'Waiting for them to accept…', true);
        knock();
      } else if (p.t === 'welcome' && me.keys) {
        const d = await unseal(me.keys.pair, p.box);
        const box = await seal(me.keys.pair, { ok: true });
        if (!d || pair !== me) return;
        [0, 300, 600].forEach(ms => setTimeout(() => toHost({ t: 'ok', box }), ms));
        finish({ role: 'guest', room: me.keys.room, key: me.keys.key, name: clean(d.name) || 'Partner' });
      } else if (p.t === 'no') joinFail('Request declined. Ask for a new code.');
      else if (p.t === 'busy') joinFail('That code is busy. Try again.');
    };
    me.timer = setTimeout(() => joinFail(me.ready ? 'No phone found with that code.' : OFFLINE), 15000);
    me.relay = window.Relay.open(pairTopic(code, me.id), {
      onData: inOrder(me, onPacket),
      onReady: () => {
        if (pair !== me || me.ready) return;
        me.ready = true;
        knock();
        me.every = setInterval(knock, 2000);
      },
    });
  }

  function finish(link) {
    dropLink();
    db = { ...blank(), nick: db.nick, link: { ...link, on: true, ended: false } };
    save();
    pair.done = true; endPair(900);
    partnerLeft = false;
    step('done');
    thread('syncThreadDone', 'wait', link.name);
    setText($('syncDoneMsg'), `Linking with ${link.name}…`);
    renderLog(true); tick();
    const at = Date.now();
    clearInterval(doneT);
    doneT = setInterval(() => {
      const on = status()[0] === 'on';
      if (!on && Date.now() - at < 10000) return;
      clearInterval(doneT);
      if (on) { thread('syncThreadDone', 'on', link.name); setText($('syncDoneMsg'), `You and ${link.name} are connected`); }
      doneT = setTimeout(openChat, on ? 1400 : 0);
    }, 200);
  }

  /* ---------- camera ---------- */
  let stream = null, scanT = 0, scanRun = 0;
  function stopScan() {
    scanRun++;
    clearTimeout(scanT);
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; video.srcObject = null;
    $('syncScanBox').hidden = true;
    setText($('syncScanLabel'), 'Scan QR code');
  }
  async function startScan() {
    if (stream) return stopScan();
    stopScan();
    const run = scanRun;
    if (!navigator.mediaDevices?.getUserMedia) return joinMsg('Camera not available. Enter the code instead.');
    joinMsg('Opening camera…');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (run !== scanRun) return s.getTracks().forEach(t => t.stop());
      stream = s; video.srcObject = s;
      $('syncScanBox').hidden = false;
      await video.play();
    } catch (e) {
      if (run !== scanRun) return;
      stopScan();
      return joinMsg('Camera blocked. Allow it in Settings, or enter the code.');
    }
    if (run !== scanRun) return;
    setText($('syncScanLabel'), 'Stop camera');
    joinMsg('Point at the QR code');
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
    const look = () => {
      if (run !== scanRun) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = video.videoWidth * k; canvas.height = video.videoHeight * k;
        g.drawImage(video, 0, 0, canvas.width, canvas.height);
        const found = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        const m = found && /^rishtaos:pair:(\d{4}):([0-9a-f]{16})$/.exec(found.data);
        if (m) { stopScan(); $('syncCodeInput').value = m[1]; return join(m[1], m[2]); }
        if (found && found.data) joinMsg('That is not a RishtaOS chat code.');
      }
      scanT = setTimeout(look, 200);
    };
    look();
  }

  /* ---------- buttons ---------- */
  $('qaSync').addEventListener('click', () => { clearInterval(doneT); step('menu'); update(); openSheet('sheetSync'); });
  $('openChat').addEventListener('click', () => {
    if (db.link) return openChat();
    $('syncNick').value = db.nick || clean(state.profile.name);
    $('syncNick').closest('.field').classList.remove('has-error');
    step('setup');
  });
  function nickReady() {
    const nick = clean($('syncNick').value);
    $('syncNick').closest('.field').classList.toggle('has-error', !nick);
    if (!nick) { $('syncNick').focus(); return false; }
    db.nick = nick; save(); $('syncNick').blur();
    return true;
  }
  $('syncNick').addEventListener('input', e => e.target.closest('.field').classList.remove('has-error'));
  $('syncCreateBtn').addEventListener('click', () => { if (nickReady()) create(); });
  $('syncJoinStart').addEventListener('click', () => {
    if (!nickReady()) return;
    endPair(); step('join'); $('syncCodeInput').value = ''; joinMsg('');
  });
  $('syncBack').addEventListener('click', () => { endPair(); step(current === 'setup' ? 'menu' : 'setup'); });
  $('syncRetry').addEventListener('click', () => create());
  $('syncAccept').addEventListener('click', () => { if (pair && pair.approve) pair.approve(); });
  $('syncDecline').addEventListener('click', () => create()); // turns them away and makes a fresh code
  $('syncScanBtn').addEventListener('click', startScan);
  $('syncCodeInput').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
  $('syncJoinForm').addEventListener('submit', e => {
    e.preventDefault();
    const code = $('syncCodeInput').value;
    if (code.length !== 4) return joinMsg('Enter all 4 digits.');
    $('syncCodeInput').blur(); stopScan(); join(code);
  });
  // Closing the sheet by any route stops the camera and the pairing code.
  new MutationObserver(() => { if (!sheet.classList.contains('open')) { endPair(); clearInterval(doneT); } })
    .observe(sheet, { attributes: true, attributeFilter: ['class'] });

  $('chatBack').addEventListener('click', closeChat);
  $('chatToggle').addEventListener('click', () => setOn(!db.link.on));
  $('chatUnlink').addEventListener('click', unlink);
  $('chatRemove').addEventListener('click', unlink);
  $('chatForm').addEventListener('submit', e => { e.preventDefault(); submit(); });
  // keep the keyboard open when tapping send or emoji
  ['chatSend', 'emojiBtn', 'chatEmoji'].forEach(id => $(id).addEventListener('pointerdown', e => { if (document.activeElement === input) e.preventDefault(); }));
  input.addEventListener('input', () => {
    grow();
    if (input.value && Date.now() - sentTyping > 1500) { sentTyping = Date.now(); if (online()) post('typing', {}, 0); }
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); submit(); }
  });
  $('chatEmoji').append(...EMOJI.map(e => { const b = el('button', '', e); b.type = 'button'; return b; }));
  $('chatEmoji').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || input.value.length + b.textContent.length > 1000) return;
    input.setRangeText(b.textContent, input.selectionStart, input.selectionEnd, 'end');
    grow();
  });
  $('emojiBtn').addEventListener('click', () => {
    const box = $('chatEmoji'), stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    box.hidden = !box.hidden;
    $('emojiBtn').setAttribute('aria-expanded', !box.hidden);
    if (stick) log.scrollTop = log.scrollHeight;
  });
  // capture phase: runs before the app closes a confirm box, so Esc only closes one thing
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector('.confirm-overlay.open')) closeChat();
  }, true);

  window.visualViewport?.addEventListener('resize', () => { fit(); if (chat.classList.contains('open') && document.activeElement === input) log.scrollTop = log.scrollHeight; });
  window.visualViewport?.addEventListener('scroll', fit);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (stream) stopScan(); return; }
    // sockets often die while the app is in the background
    if (!online()) dropLink();
    lastPing = 0; seen(); tick();
  });
  // another tab of the web version changed the chat
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === null) { db = load(); if (!active()) dropLink(); update(); renderLog(); } });
  window.addEventListener('online', () => { dropLink(); tick(); });
  window.addEventListener('offline', tick);
  window.addEventListener('pagehide', () => { post('bye', { why: 'gone' }); dropLink(100); endPair(); });
  window.addEventListener('pageshow', e => { if (e.persisted) { db = load(); update(); renderLog(); tick(); } });

  // used by "Erase everything"
  window.RishtaSync = {
    wipe() {
      post('unlink');
      endPair(); dropLink(500); closeChat();
      db = blank(); localStorage.removeItem(KEY);
      renderLog(); update();
    },
  };

  update();
  setInterval(tick, 1000);
  tick();
})();
