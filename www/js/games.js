// Tic-tac-toe for two people facing each other across one phone.
// X sits at the bottom, O sits at the top (that half is turned upside down).
(() => {
  const root = document.getElementById('ttt'), board = document.getElementById('tttBoard');
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  // hand-drawn marks: each stroke draws itself, with a stitched line like the home tiles
  const mark = (cls, ink) => `<svg class="mk ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ink}</svg>`;
  const ring = cls => `<circle class="${cls}" cx="24" cy="24" r="15" pathLength="1"/>`;
  const MARK = {
    X: mark('mk-x', '<path class="ink" pathLength="1" d="M12 12l24 24"/><path class="ink two" pathLength="1" d="M36 12L12 36"/><path class="stitch" d="M13 13l22 22M35 13L13 35"/>'),
    O: mark('mk-o', ring('ink') + '<circle class="stitch" cx="24" cy="24" r="15"/>'),
  };
  const score = { X: 0, O: 0 };
  let cells, turn, starter = 'X', winner, line;

  board.innerHTML = Array.from({ length: 9 }, (_, i) => `<button type="button" class="ttt-cell" data-i="${i}"></button>`).join('');
  root.querySelectorAll('.ttt-side').forEach(side => {
    side.innerHTML = `<div class="ttt-face"><div class="ttt-who"><span class="ttt-mark">${MARK[side.dataset.p]}</span><b class="ttt-name"></b><span class="ttt-score"></span></div>
      <p class="ttt-status" aria-live="polite"></p>
      <div class="ttt-actions"><button type="button" class="btn btn-primary ttt-again">Play again</button><button type="button" class="btn btn-ghost ttt-leave">Leave game</button></div></div>`;
  });

  function paint() {
    [...board.children].forEach((c, i) => {
      if (c.dataset.p !== cells[i]) c.innerHTML = cells[i] ? MARK[cells[i]] : '';
      c.dataset.p = cells[i] || '';
      c.classList.toggle('win', !!line && line.includes(i));
      c.disabled = !!cells[i] || !!winner;
      c.setAttribute('aria-label', `Square ${i + 1}, ${cells[i] || 'empty'}`);
    });
    root.querySelectorAll('.ttt-side').forEach(side => {
      const p = side.dataset.p;
      side.classList.toggle('active', !winner && turn === p);
      side.querySelector('.ttt-score').textContent = score[p];
      side.querySelector('.ttt-status').textContent = winner === 'draw' ? 'It’s a draw' : winner ? (winner === p ? 'You win!' : 'You lose') : turn === p ? 'Your turn' : 'Wait…';
      side.querySelector('.ttt-again').hidden = !winner;
    });
  }
  function newRound() { cells = Array(9).fill(''); turn = starter; winner = null; line = null; paint(); }
  function open() {
    const me = state.profile.name || 'Player 1', them = state.profile.partnerName || 'Player 2';
    root.querySelector('.ttt-bottom .ttt-name').textContent = me;
    root.querySelector('.ttt-top .ttt-name').textContent = them;
    closeSheet('sheetGames');
    newRound();
    root.classList.add('open');
  }
  const close = () => root.classList.remove('open');

  board.addEventListener('click', e => {
    const c = e.target.closest('.ttt-cell');
    if (!c || winner || cells[c.dataset.i]) return;
    cells[c.dataset.i] = turn;
    line = LINES.find(l => l.every(i => cells[i] === turn)) || null;
    if (line) { winner = turn; score[turn]++; }
    else if (cells.every(Boolean)) winner = 'draw';
    else turn = turn === 'X' ? 'O' : 'X';
    if (winner) starter = starter === 'X' ? 'O' : 'X';
    paint();
  });
  root.addEventListener('click', e => {
    if (e.target.closest('.ttt-again')) newRound();
    if (e.target.closest('.ttt-leave')) close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.getElementById('qaGames').addEventListener('click', () => openSheet('sheetGames'));
  document.getElementById('playTtt').addEventListener('click', open);
})();
