// Visual-only enhancements. Reads the DOM, never touches app state.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.getElementById('heroSection');
  const ring = (r, c) => `<circle class="track" cx="100" cy="100" r="${r}" stroke="#FFF0E4"/><circle class="arc" cx="100" cy="100" r="${r}" pathLength="100" stroke="${c}"/><g class="arm"><circle cx="${100 + r}" cy="100" r="8" fill="${c}"/></g>`;
  const last = {};
  const decorate = () => {
    const grid = hero.querySelector('.uptime-grid');
    if (!grid) return;
    let orbit = hero.querySelector('.orbit');
    if (!orbit) {
      grid.insertAdjacentHTML('beforebegin', `<div class="orbit"><svg viewBox="0 0 200 200" aria-hidden="true">${ring(92, '#F59A52')}${ring(72, '#FF7A5E')}</svg><div class="core"><b></b><span>days together</span></div></div>`);
      orbit = hero.querySelector('.orbit');
    }
    const val = id => Number(document.getElementById(id).textContent);
    const total = val('upTotalDays'), b = orbit.querySelector('b');
    if (b.textContent !== String(total)) b.textContent = total;
    [val('upSeconds') / 60, val('upMinutes') / 60].forEach((f, i) => {
      orbit.querySelectorAll('.arc')[i].style.setProperty('--p', f * 100);
      const arm = orbit.querySelectorAll('.arm')[i];
      // keep turning forwards when the value wraps from 59 to 0
      let deg = f * 360;
      if (last[i] !== undefined) deg += 360 * Math.ceil((last[i] - deg) / 360);
      last[i] = deg;
      arm.style.rotate = deg + 'deg';
    });
  };
  new MutationObserver(records => {
    decorate();
    records.forEach(({ target, removedNodes }) => {
      if (!target.classList || !target.classList.contains('num') || !removedNodes.length) return;
      if (removedNodes[0].textContent === target.textContent) return;
      target.classList.remove('tick'); void target.offsetWidth; target.classList.add('tick');
    });
  }).observe(hero, { childList: true, subtree: true });
  decorate();

  const spawn = (parent, cls, style, ms) => {
    const el = document.createElement(cls === 'ripple' ? 'span' : 'i');
    el.className = cls; Object.assign(el.style, style);
    parent.appendChild(el); setTimeout(() => el.remove(), ms);
    return el;
  };
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest('.btn,.quick-action,.date-chip-card,.list-row,.topbar-icon-btn');
    if (!t || calm.matches) return;
    const r = t.getBoundingClientRect();
    spawn(t, 'ripple', { left: e.clientX - r.left + 'px', top: e.clientY - r.top + 'px' }, 600);
  });
  // Hearts only when a save actually succeeded (app shows a success toast).
  let point = null;
  document.addEventListener('click', e => {
    if (e.target.closest('[id^="save"]')) point = { x: e.clientX, y: e.clientY, at: Date.now() };
  }, true);
  new MutationObserver(records => {
    const ok = records.some(r => [...r.addedNodes].some(n => n.querySelector && n.querySelector('.fa-circle-check')));
    if (!ok || !point || Date.now() - point.at > 1000 || calm.matches) return;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * 2 * i / 12, d = 50 + Math.random() * 60;
      // In the desktop phone frame, fixed items are placed relative to the body.
      const o = getComputedStyle(document.body).transform !== 'none' ? document.body.getBoundingClientRect() : { left: 0, top: 0 };
      const h = spawn(document.body, 'heart-burst', { left: point.x - o.left + 'px', top: point.y - o.top + 'px' }, 900);
      h.classList.add('fa-solid', 'fa-heart');
      h.style.setProperty('--x', Math.cos(a) * d + 'px');
      h.style.setProperty('--y', Math.sin(a) * d + 'px');
    }
    point = null;
  }).observe(document.getElementById('toastStack'), { childList: true });
})();

// App-like behaviour: no context menu or drag ghost outside text fields.
['contextmenu', 'dragstart'].forEach(type => document.addEventListener(type, e => {
  if (!e.target.closest('input, textarea')) e.preventDefault();
}));

// Gel indicator for the bottom bar
(() => {
  const nav = document.getElementById('bottomNav'), gel = document.createElement('span');
  gel.className = 'nav-gel'; gel.setAttribute('aria-hidden', 'true'); nav.prepend(gel);
  let last = null;
  const move = () => {
    const a = nav.querySelector('.nav-item.active');
    if (!a || !a.offsetWidth) return;
    const l = a.offsetLeft;
    if (last !== null && l !== last) gel.className = 'nav-gel ' + (l > last ? 'fwd' : 'back');
    last = l;
    gel.style.left = l + 'px';
    gel.style.right = nav.clientWidth - l - a.offsetWidth + 'px';
  };
  new MutationObserver(move).observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] });
  new ResizeObserver(move).observe(nav);
})();

// Plus button blooms into three choices
(() => {
  const old = document.getElementById('fabAdd'), fab = old.cloneNode(true);
  old.replaceWith(fab);
  const menu = document.createElement('div');
  menu.className = 'bloom';
  [['fa-calendar-plus', 'New date', 'qaAddDate'], ['fa-note-sticky', 'New note', 'qaAddNote'], ['fa-droplet', 'Log period', 'addCycleBtn']].forEach(([icon, label, id], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.style.setProperty('--i', i);
    b.innerHTML = `<span>${label}</span><i class="fa-solid ${icon}"></i>`;
    b.onclick = () => { set(false); document.getElementById(id).click(); };
    menu.appendChild(b);
  });
  document.body.appendChild(menu);
  const set = open => { menu.classList.toggle('show', open); fab.classList.toggle('spin', open); fab.setAttribute('aria-expanded', open); };
  fab.onclick = () => set(!menu.classList.contains('show'));
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !fab.contains(e.target)) set(false); });
  document.getElementById('bottomNav').addEventListener('click', () => set(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
})();
