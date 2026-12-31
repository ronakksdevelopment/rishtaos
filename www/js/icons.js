// Animated icon set. Every <i class="fa-… fa-name"> in the app is drawn here, in the style of the home tiles.
(() => {
  const g = (cls, body) => `<g class="a ${cls}">${body}</g>`;
  const d = (path, cls) => `<path${cls ? ` class="${cls}"` : ''} d="${path}"/>`;
  const c = (x, y, r, cls) => `<circle${cls ? ` class="${cls}"` : ''} cx="${x}" cy="${y}" r="${r}"/>`;
  const box = (x, y, w, h, r, cls = 's') => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const HEART = 'M12 20c-5-3.3-8.5-6.2-8.5-10.3A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 8.500 1.700c0 4.100-3.500 7-8.500 10.300z';
  const mini = (y = 0) => g('beat', d(`M12 ${18 + y}c-2.800-1.900-4.500-3.400-4.500-5.200a2.300 2.300 0 0 1 4.500-1 2.300 2.300 0 0 1 4.500 1c0 1.800-1.700 3.300-4.500 5.200z`, 'f'));
  const cal = inner => box(3.5, 5, 17, 16, 4.5) + d('M8 3v4M16 3v4M4 10h16') + inner;
  const page = inner => d('M7 3h7l5 5v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z', 's') + d('M14 3v3a2 2 0 0 0 2 2h3') + inner;
  const ring = inner => c(12, 12, 9, 's') + inner;

  const ICONS = {
    'arrow-left': g('left', d('M19 12H6M11 6l-6 6 6 6')),
    'chevron-left': g('left', d('M14.500 6l-6 6 6 6')),
    'chevron-right': g('right', d('M9.500 6l6 6-6 6')),
    bell: g('swing', d('M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 's') + d('M10 21h4') + c(12, 3.5, 1, 'f')),
    'cake-candles': box(4, 11, 16, 10, 3) + d('M4 15c2.700 2.500 5.300 2.500 8 0 2.700 2.500 5.300 2.500 8 0M9 11V7M15 11V7') + g('flicker', c(9, 4.5, 1.4, 'f') + c(15, 4.5, 1.4, 'f')),
    calendar: cal(mini(1)),
    'calendar-check': cal(g('draw', d('M8.500 15.500l2.500 2.500 4.500-5'))),
    'calendar-days': cal([8, 12, 16].map(x => g('blink', c(x, 14, 1.1, 'f') + c(x, 17.5, 1.1, 'f'))).join('')),
    'calendar-plus': cal(g('pop', d('M12 13v5M9.500 15.500h5'))),
    camera: d('M4 8h3l2-3h6l2 3h3v12H4z', 's') + g('beat', c(12, 13.5, 3.5)),
    check: g('draw', d('M5 12.500l4.500 4.500L19 7')),
    'circle-check': ring(g('draw', d('M7.500 12.500l3 3 6-6.500'))),
    'circle-exclamation': ring(g('wig', d('M12 7v6') + c(12, 17, 1.3, 'f'))),
    'circle-info': ring(g('bob', d('M12 11v6') + c(12, 7.5, 1.3, 'f'))),
    clock: ring(d('M12 12h4') + g('hand', d('M12 12V7'))),
    'cloud-arrow-up': d('M7 18a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 10a4 4 0 0 1-1 8z', 's') + g('up', d('M12 16v-5M9.500 13.500L12 11l2.500 2.500')),
    comments: g('bob', d('M3 5h12v9H8l-4 3v-3H3z', 's')) + g('bob late', d('M10 11h11v8h-1v3l-4-3h-6z', 's')),
    droplet: g('drip', d('M12 3c4 5 7 8 7 12a7 7 0 0 1-14 0c0-4 3-7 7-12z', 's') + d('M9 15a3 3 0 0 0 3 3')),
    'face-smile': ring(g('blink', c(9, 10, 1.3, 'f') + c(15, 10, 1.3, 'f')) + d('M8 14.500c2 3 6 3 8 0')),
    'file-code': page(g('beat', d('M10 12l-2.500 2.500L10 17M13 12l2.500 2.500L13 17'))),
    'file-export': page(g('up', d('M11.500 18v-6M9 14.500l2.500-2.500 2.500 2.500'))),
    'file-import': page(g('down', d('M11.500 11v6M9 14.500l2.500 2.500 2.500-2.500'))),
    gear: g('turn', d('M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100') + c(12, 12, 6, 's') + c(12, 12, 2, 'f')),
    hashtag: g('wig', d('M9.500 4l-2 16M16.500 4l-2 16M4.500 9h16M3.500 15h16')),
    heart: g('beat', d(HEART, 'f')),
    'heart-circle-plus': g('beat', d(HEART, 's')) + g('pop', c(18, 18, 5, 'f') + d('M18 15.800v4.400M15.800 18h4.400', 'cut')),
    'heart-pulse': g('beat', d(HEART, 's')) + g('draw', d('M5 12h4l2-3 2.500 6 1.500-3h4')),
    house: d('M4 11l8-7 8 7v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 's') + mini(),
    'id-card': box(2.5, 5, 19, 14, 4) + g('bob', c(8.5, 10.5, 2, 'f') + d('M5.500 16c.5-3 5.500-3 6 0')) + d('M14 10h4M14 14h3'),
    'link-slash': g('left', d('M10 8H8a4 4 0 0 0 0 8h2')) + g('right', d('M14 8h2a4 4 0 0 1 0 8h-2')) + d('M10 3l1 2M14 21l-1-2'),
    'note-sticky': d('M7 4h10a3 3 0 0 1 3 3v7l-6 6H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z', 's') + d('M14 20v-4a2 2 0 0 1 2-2h4') + g('draw', d('M8 9h8M8 13h4')),
    'paper-plane': g('fly', d('M3 11l18-7-6 17-3.500-7z', 's') + d('M11.500 14L21 4')),
    pen: g('scribble', d('M8 16l1-4 8.500-8.500 3 3L12 15z', 's') + d('M15 6l3 3')) + g('ink', d('M4 20.500h16')),
    'love-plus': d('M12 3.500v17M3.500 12h17', 'thick') + g('beat', d('M12 15.600c-2.600-1.700-4-3-4-4.700a2.100 2.100 0 0 1 4-.9 2.100 2.100 0 0 1 4 .9c0 1.700-1.400 3-4 4.700z', 'core')),
    plus: g('pop', d('M12 5v14M5 12h14')),
    qrcode: box(3, 3, 7, 7, 2) + box(14, 3, 7, 7, 2) + box(3, 14, 7, 7, 2) + g('blink', box(14, 14, 3, 3, 1, 'f') + box(18, 18, 3, 3, 1, 'f')),
    question: g('wig', d('M8.500 8.500a3.500 3.500 0 1 1 5 3.200c-1 .6-1.500 1.200-1.500 2.800') + c(12, 19, 1.4, 'f')),
    'right-to-bracket': d('M14 4h3a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-3') + g('right', d('M4 12h11M11 8l4 4-4 4')),
    'shield-heart': d('M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6z', 's') + mini(-2),
    spinner: d('M12 3a9 9 0 1 1-9 9'),
    star: g('twinkle', d('M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200-5.600-3.100L6.400 20l1.200-6.200L3 9.500l6.300-.8z', 's')),
    'trash-can': g('lid', d('M4 7h16M9 7V4h6v3')) + d('M6 9.500h12l-1 10a2 2 0 0 1-2 1.500H9a2 2 0 0 1-2-1.500z', 's') + d('M10 13v4M14 13v4'),
    'triangle-exclamation': d('M12 3.500L22 20H2z', 's') + g('wig', d('M12 9.500v4') + c(12, 17, 1.2, 'f')),
    utensils: g('wig', d('M6 3v5a2.500 2.500 0 0 0 5 0V3M8.500 3v18')) + g('wig late', d('M18 3c-3 2-4 6-3 10h3v8')),
    'wand-magic-sparkles': d('M4 20L15 9') + g('twinkle', d('M17 2l1.200 3.300L21.500 6.500 18.200 7.700 17 11l-1.200-3.300-3.300-1.200 3.300-1.200z', 'f')) + g('twinkle late', c(6, 7, 1.4, 'f') + c(19, 16, 1.4, 'f')),
    xmark: g('pop', d('M7 7l10 10M17 7L7 17')),
  };

  const SELECTOR = 'i[class*="fa-"]';
  function paint(el) {
    const name = Array.from(el.classList, k => k.slice(3)).find(n => Object.hasOwn(ICONS, n));
    if (!name || (el.dataset.ico === name && el.firstChild)) return;
    el.dataset.ico = name;
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  }
  const scan = node => {
    if (node.matches(SELECTOR)) paint(node);
    node.querySelectorAll(SELECTOR).forEach(paint);
  };
  // icons added or renamed later (lists, toasts, pickers) are drawn too
  new MutationObserver(changes => changes.forEach(m => {
    if (m.type === 'attributes') { if (m.target.matches(SELECTOR)) paint(m.target); }
    else m.addedNodes.forEach(n => { if (n.nodeType === 1) scan(n); });
  })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  scan(document.body);
})();
