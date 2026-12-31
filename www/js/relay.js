// Encrypted relay. Phones meet on public MQTT brokers, so any two networks can talk.
// Brokers only ever see public keys and AES-GCM ciphertext.
(() => {
  // Several brokers at once: if one is down, the others still carry the chat.
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = u => Array.from(new Uint8Array(u), b => b.toString(16).padStart(2, '0')).join('');
  const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

  const aesKey = h => crypto.subtle.importKey('raw', Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);

  async function seal(key, data) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key, enc.encode(JSON.stringify(data))));
    const out = new Uint8Array(12 + body.length);
    out.set(iv); out.set(body, 12);
    return b64(out);
  }
  // null for anything that was not sealed with this key
  async function unseal(key, box) {
    try {
      const u = unb64(box);
      return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await key, u.slice(12))));
    } catch (e) { return null; }
  }

  async function keyPair() {
    const k = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']);
    return { priv: k.privateKey, pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)) };
  }
  // Both phones arrive at the same secrets. The QR token, when scanned, is mixed in.
  async function agree(priv, theirPub, token) {
    const pub = await crypto.subtle.importKey('raw', unb64(theirPub), ECDH, false, []);
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveBits']);
    const derive = async (label, bytes) => hex(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(token), info: enc.encode(label) }, base, bytes * 8));
    return { pair: await aesKey(await derive('pair', 16)), key: await derive('key', 16), room: await derive('room', 12) };
  }

  // Listen on one topic, publish to any. onReady fires each time a broker is usable.
  function open(topic, { onReady, onData }) {
    const seen = new Set();
    let closed = false;
    const clients = (window.RISHTA_BROKERS || BROKERS).map(url => { // override is used for local testing
      const c = mqtt.connect(url, { clientId: 'rishta-' + random(8), clean: true, keepalive: 30, connectTimeout: 10000, reconnectPeriod: 4000 });
      c.usable = false;
      c.on('connect', () => c.subscribe(topic, { qos: 1 }, err => { if (!err && !closed) { c.usable = true; onReady(); } }));
      c.on('close', () => { c.usable = false; });
      c.on('error', () => {});
      c.on('message', (t, payload) => {
        const text = payload.toString();
        // the same packet arrives once per broker
        if (closed || text.length > 20000 || seen.has(text)) return;
        seen.add(text);
        if (seen.size > 500) seen.delete(seen.values().next().value);
        let p;
        try { p = JSON.parse(text); } catch (e) { return; }
        if (p && typeof p === 'object') onData(p);
      });
      return c;
    });
    return {
      get ready() { return clients.some(c => c.usable); },
      send(to, packet, qos = 1) {
        const text = JSON.stringify({ ...packet, n: random(4) });
        clients.forEach(c => { if (c.usable) c.publish(to, text, { qos }); });
      },
      close(linger = 0) {
        closed = true;
        setTimeout(() => clients.forEach(c => c.end(!c.connected)), linger);
      },
    };
  }

  window.Relay = { open, random, aesKey, seal, unseal, keyPair, agree };
})();
