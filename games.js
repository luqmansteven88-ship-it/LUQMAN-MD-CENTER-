// ZAYRON Play — playable games (Snake, 2048, Memory, Tic-Tac-Toe)
import { $, $$, LS, t, I } from './core.js';

const SK = 'zy_scores';
const S = () => LS.g(SK, {});
const upd = (g, fn) => { const s = S(); s[g] = fn(s[g] || {}); LS.s(SK, s); return s[g]; };

const GAMES = [
  { id: 'snake', n: 'gSnake', d: 'gSnakeD', ic: '🐍', make: snake, stat: (s) => `${t('best')}: ${s.best || 0}` },
  { id: 'g2048', n: 'g2048', d: 'g2048D', ic: '🔢', make: game2048, stat: (s) => `${t('best')}: ${s.best || 0}` },
  { id: 'memory', n: 'gMemory', d: 'gMemoryD', ic: '🧠', make: memory, stat: (s) => `${t('best')}: ${s.best ? s.best + ' ' + t('moves').toLowerCase() : '-'}` },
  { id: 'ttt', n: 'gTtt', d: 'gTttD', ic: '❌', make: ttt, stat: (s) => `W ${s.w || 0} · D ${s.d || 0} · L ${s.l || 0}` },
];

export function gamesApp(box) {
  let destroy = null;
  function hub() {
    if (destroy) destroy(); destroy = null;
    const sc = S();
    box.innerHTML = `<div class="ghub">${GAMES.map((g) => `<button class="gcard" data-g="${g.id}"><span class="gi">${g.ic}</span><b>${t(g.n)}</b><small>${t(g.d)}</small><em>${g.stat(sc[g.id] || {})}</em></button>`).join('')}</div>`;
    $$('.gcard', box).forEach((b) => (b.onclick = () => play(GAMES.find((g) => g.id === b.dataset.g))));
  }
  function play(g) {
    box.innerHTML = `<div class="gbar"><button class="lbtn sm" id="gBack">${I('back', 16)} ${t('back')}</button><b>${g.ic} ${t(g.n)}</b><span></span></div><div class="gstage" id="gStage"></div>`;
    destroy = g.make($('#gStage', box));
    $('#gBack', box).onclick = hub;
    box.scrollTop = 0;
  }
  hub();
  return () => { if (destroy) destroy(); };
}

/* ======================= SNAKE ======================= */
function snake(box) {
  const G = 16, U = 20;
  box.innerHTML = `<div class="gstat"><span>${t('score')} <b id="sS">0</b></span><span>${t('best')} <b id="sB">${(S().snake || {}).best || 0}</b></span></div>
  <canvas class="gcv" width="640" height="640"></canvas>
  <div class="grow"><button class="lbtn gold" id="sGo">${t('start')}</button></div>
  <div class="dpad"><span></span><button data-d="u" aria-label="up">▲</button><span></span><button data-d="l" aria-label="left">◀</button><button data-d="d" aria-label="down">▼</button><button data-d="r" aria-label="right">▶</button></div>
  <p class="hint">${t('swipeHint')}</p>`;
  const cv = $('canvas', box), x = cv.getContext('2d');
  x.scale(2, 2);
  let s, d, nd, f, sc, tm = null, alive = false, speed;
  const rr = (a, b, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); x.fill(); };
  const rf = () => { let p; do { p = { x: (Math.random() * G) | 0, y: (Math.random() * G) | 0 }; } while (s.some((q) => q.x === p.x && q.y === p.y)); return p; };
  function draw(msg) {
    x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, 320, 320);
    x.fillStyle = 'rgba(255,255,255,.025)';
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) if ((i + j) % 2) x.fillRect(i * U, j * U, U, U);
    if (f) { x.fillStyle = '#BFC3C9'; x.beginPath(); x.arc(f.x * U + 10, f.y * U + 10, 6.5, 0, 7); x.fill(); }
    (s || []).forEach((p, i) => { x.fillStyle = i ? '#D4AF57' : '#f6e2a6'; rr(p.x * U + 1.5, p.y * U + 1.5, U - 3, U - 3, 6); });
    if (msg) { x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, 320, 320); x.fillStyle = '#D4AF57'; x.font = '700 24px system-ui'; x.textAlign = 'center'; x.fillText(msg, 160, 165); }
  }
  function reset() { s = [{ x: 8, y: 8 }]; d = nd = { x: 1, y: 0 }; f = rf(); sc = 0; speed = 140; $('#sS', box).textContent = 0; draw(); }
  function end() {
    alive = false; clearTimeout(tm);
    const r = upd('snake', (o) => ({ best: Math.max(o.best || 0, sc), plays: (o.plays || 0) + 1 }));
    $('#sB', box).textContent = r.best; draw(t('over')); $('#sGo', box).textContent = t('restart');
  }
  function step() {
    d = nd; const h = { x: s[0].x + d.x, y: s[0].y + d.y };
    if (h.x < 0 || h.y < 0 || h.x >= G || h.y >= G || s.some((p) => p.x === h.x && p.y === h.y)) return end();
    s.unshift(h);
    if (h.x === f.x && h.y === f.y) { sc++; $('#sS', box).textContent = sc; f = rf(); speed = Math.max(70, speed - 3); } else s.pop();
    draw(); tm = setTimeout(step, speed);
  }
  const dir = (k) => { const m = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[k]; if (!m || !alive) return; if (m[0] === -d.x && m[1] === -d.y && s.length > 1) return; nd = { x: m[0], y: m[1] }; };
  $('#sGo', box).onclick = () => { clearTimeout(tm); reset(); alive = true; tm = setTimeout(step, speed); };
  $$('.dpad button', box).forEach((b) => (b.onclick = () => dir(b.dataset.d)));
  const kh = (e) => { const m = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', w: 'u', s: 'd', a: 'l', d: 'r' }[e.key]; if (m && alive) { e.preventDefault(); dir(m); } };
  document.addEventListener('keydown', kh);
  let tx, ty;
  cv.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  cv.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return; dir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u')); });
  reset(); draw(t('pressStart'));
  return () => { alive = false; clearTimeout(tm); document.removeEventListener('keydown', kh); };
}

/* ======================= 2048 ======================= */
function game2048(box) {
  let g, sc, over, won;
  box.innerHTML = `<div class="gstat"><span>${t('score')} <b id="gS">0</b></span><span>${t('best')} <b id="gB">${(S().g2048 || {}).best || 0}</b></span><button class="lbtn sm" id="gR">${t('restart')}</button></div>
  <div class="b2048" id="b48"></div><p class="hint">${t('swipeHint')}</p><p class="gmsg" id="gM"></p>`;
  const board = $('#b48', box);
  const empty = () => { const e = []; g.forEach((v, i) => !v && e.push(i)); return e; };
  function spawn() { const e = empty(); if (!e.length) return -1; const i = e[(Math.random() * e.length) | 0]; g[i] = Math.random() < 0.9 ? 2 : 4; return i; }
  function init() { g = Array(16).fill(0); sc = 0; over = false; won = false; spawn(); spawn(); draw(-1); $('#gM', box).textContent = ''; }
  function draw(newI) {
    board.innerHTML = g.map((v, i) => `<div class="tl t${v > 2048 ? 'x' : v} ${i === newI ? 'pop' : ''}">${v || ''}</div>`).join('');
    $('#gS', box).textContent = sc;
  }
  function slide(row) {
    const a = row.filter(Boolean), out = []; let gain = 0;
    for (let i = 0; i < a.length; i++) { if (a[i] === a[i + 1]) { out.push(a[i] * 2); gain += a[i] * 2; i++; } else out.push(a[i]); }
    while (out.length < 4) out.push(0);
    return [out, gain];
  }
  function move(dir) {
    if (over) return;
    const idx = (r, c) => r * 4 + c; let changed = false;
    for (let k = 0; k < 4; k++) {
      let cells = [];
      for (let j = 0; j < 4; j++) cells.push(dir === 'l' ? idx(k, j) : dir === 'r' ? idx(k, 3 - j) : dir === 'u' ? idx(j, k) : idx(3 - j, k));
      const [out, gain] = slide(cells.map((c) => g[c]));
      cells.forEach((c, j) => { if (g[c] !== out[j]) changed = true; g[c] = out[j]; });
      sc += gain;
    }
    if (!changed) return;
    const n = spawn(); draw(n);
    if (!won && g.includes(2048)) { won = true; $('#gM', box).textContent = t('g2048Win'); }
    if (!canMove()) { over = true; $('#gM', box).textContent = t('over'); finish(); }
  }
  function canMove() { if (empty().length) return true; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const v = g[r * 4 + c]; if ((c < 3 && v === g[r * 4 + c + 1]) || (r < 3 && v === g[(r + 1) * 4 + c])) return true; } return false; }
  function finish() { const r = upd('g2048', (o) => ({ best: Math.max(o.best || 0, sc), plays: (o.plays || 0) + 1 })); $('#gB', box).textContent = r.best; }
  $('#gR', box).onclick = () => { if (!over && sc) finish(); init(); };
  const kh = (e) => { const m = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' }[e.key]; if (m) { e.preventDefault(); move(m); } };
  document.addEventListener('keydown', kh);
  let tx, ty;
  board.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  board.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return; move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u')); });
  init();
  return () => { document.removeEventListener('keydown', kh); if (!over && sc) finish(); };
}

/* ======================= MEMORY ======================= */
function memory(box) {
  const E = ['👑', '🚀', '🎧', '🎮', '⚡', '🌍', '🔥', '💎'];
  let cards, open, matched, moves, lock, started, timer, secs;
  box.innerHTML = `<div class="gstat"><span>${t('moves')} <b id="mM">0</b></span><span>⏱ <b id="mT">0</b>s</span><span>${t('best')} <b>${(S().memory || {}).best || '-'}</b></span><button class="lbtn sm" id="mR">${t('restart')}</button></div><div class="mem" id="mG"></div><p class="gmsg" id="mMsg"></p>`;
  const grid = $('#mG', box);
  function init() {
    clearInterval(timer); cards = [...E, ...E].sort(() => Math.random() - 0.5); open = []; matched = 0; moves = 0; lock = false; started = false; secs = 0;
    $('#mM', box).textContent = 0; $('#mT', box).textContent = 0; $('#mMsg', box).textContent = '';
    grid.innerHTML = cards.map((c, i) => `<button class="mc" data-i="${i}" aria-label="card"><span class="mf front">✦</span><span class="mf back">${c}</span></button>`).join('');
    $$('.mc', grid).forEach((b) => (b.onclick = () => flip(b)));
  }
  function flip(b) {
    if (lock || b.classList.contains('on') || b.classList.contains('ok')) return;
    if (!started) { started = true; timer = setInterval(() => { secs++; $('#mT', box).textContent = secs; }, 1000); }
    b.classList.add('on'); open.push(b);
    if (open.length === 2) {
      moves++; $('#mM', box).textContent = moves;
      const [a, c] = open;
      if (cards[a.dataset.i] === cards[c.dataset.i]) {
        a.classList.add('ok'); c.classList.add('ok'); open = []; matched += 2;
        if (matched === 16) {
          clearInterval(timer);
          upd('memory', (o) => ({ best: o.best ? Math.min(o.best, moves) : moves, plays: (o.plays || 0) + 1 }));
          $('#mMsg', box).textContent = `${t('won')} ${moves} ${t('moves').toLowerCase()} · ${secs}s 🎉`;
        }
      } else { lock = true; setTimeout(() => { a.classList.remove('on'); c.classList.remove('on'); open = []; lock = false; }, 750); }
    }
  }
  $('#mR', box).onclick = init;
  init();
  return () => clearInterval(timer);
}

/* ======================= TIC-TAC-TOE ======================= */
function ttt(box) {
  let b, over;
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const win = (b) => { for (const [a, c, d] of L) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.every(Boolean) ? 'D' : null; };
  function mm(b, p) {
    const w = win(b); if (w === 'O') return 1; if (w === 'X') return -1; if (w === 'D') return 0;
    let best = p === 'O' ? -2 : 2;
    for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = p; const v = mm(b, p === 'O' ? 'X' : 'O'); b[i] = ''; best = p === 'O' ? Math.max(best, v) : Math.min(best, v); }
    return best;
  }
  function aiMove() { let bi = -1, bv = -2; for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = 'O'; const v = mm(b, 'X'); b[i] = ''; if (v > bv) { bv = v; bi = i; } } if (bi >= 0) b[bi] = 'O'; }
  function stats() { const s = S().ttt || {}; return `W ${s.w || 0} · D ${s.d || 0} · L ${s.l || 0}`; }
  function init() { b = Array(9).fill(''); over = false; draw(); }
  function draw() {
    const w = win(b); let msg = '';
    if (w && !over) { over = true; msg = 1; upd('ttt', (o) => ({ ...o, [w === 'X' ? 'w' : w === 'O' ? 'l' : 'd']: (o[w === 'X' ? 'w' : w === 'O' ? 'l' : 'd'] || 0) + 1 })); }
    const txt = w === 'X' ? t('youWin') : w === 'O' ? t('aiWins') : w === 'D' ? t('draw') : '';
    box.innerHTML = `<div class="gstat"><span>${stats()}</span><button class="lbtn sm" id="tR">${t('restart')}</button></div><div class="ttt">${b.map((v, i) => `<button data-i="${i}" class="${v}">${v}</button>`).join('')}</div><p class="gmsg">${txt}</p><p class="hint">${t('tttHint')}</p>`;
    $('#tR', box).onclick = init;
    $$('.ttt button', box).forEach((x) => (x.onclick = () => { const i = +x.dataset.i; if (over || b[i]) return; b[i] = 'X'; if (!win(b)) aiMove(); draw(); }));
  }
  init();
  return () => {};
}
