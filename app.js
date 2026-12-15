// ZAYRON OS — shell: window manager, dock, command palette, settings, install (PWA)
import { $, $$, esc, LS, bus, state, t, setLang, toast, I } from './core.js';
import { aiApp } from './ai-chat.js';
import { gamesApp } from './games.js';
import { musicApp } from './music.js';
import { accountApp, handleAuthHash } from './account.js';

const mobile = () => matchMedia('(max-width:768px)').matches;

/* ---------- settings ---------- */
const settings = Object.assign({ theme: 'dark', accent: 'gold', motion: true }, LS.g('zy_settings', {}));
const saveSettings = () => LS.s('zy_settings', settings);
function applyTheme() {
  let th = settings.theme;
  if (th === 'auto') th = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const r = document.documentElement;
  r.dataset.theme = th; r.dataset.accent = settings.accent; r.dataset.motion = settings.motion ? 'on' : 'off';
  $('meta[name=theme-color]').content = th === 'light' ? '#f3f1ec' : '#090909';
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => settings.theme === 'auto' && applyTheme());
bus.addEventListener('settings-reload', () => { Object.assign(settings, LS.g('zy_settings', {})); applyTheme(); });

/* ---------- apps ---------- */
const APPS = [
  { id: 'ai', icon: 'bot', n: 'ai', d: 'aiD', render: aiApp },
  { id: 'games', icon: 'gamepad', n: 'games', d: 'gamesD', render: gamesApp },
  { id: 'music', icon: 'music', n: 'music', d: 'musicD', render: musicApp },
  { id: 'account', icon: 'user', n: 'account', d: 'accountD', render: accountApp },
  { id: 'owner', icon: 'crown', n: 'owner', d: 'ownerD', render: ownerApp },
  { id: 'settings', icon: 'sliders', n: 'settings', d: 'settingsD', render: settingsApp },
];
const DOCK = ['ai', 'games', 'music', 'account'];

/* ---------- window manager ---------- */
const wins = new Map();
let z = 100, offset = 0;

function openApp(id) {
  const a = APPS.find((x) => x.id === id); if (!a) return;
  let w = wins.get(id);
  if (w) { w.el.classList.remove('min'); focusWin(w); chrome(); return; }
  const el = document.createElement('section');
  el.className = 'win'; el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="tb"><div class="tt">${I(a.icon, 18)}<span></span></div><div class="tc">
    <button class="wbtn mn" aria-label="Minimize">${I('minus', 16)}</button>
    <button class="wbtn mx" aria-label="Maximize">${I('square', 14)}</button>
    <button class="wbtn cl" aria-label="Close">${I('x', 16)}</button></div></div><div class="wb"></div>`;
  if (!mobile()) { el.style.left = 60 + (offset % 6) * 30 + 'px'; el.style.top = 80 + (offset % 6) * 30 + 'px'; offset++; }
  $('#wins').append(el);
  w = { el, id, cleanup: null, app: a };
  wins.set(id, w);
  $('.tt span', el).textContent = t(a.n);
  w.cleanup = a.render($('.wb', el)) || null;
  el.addEventListener('pointerdown', () => focusWin(w));
  $('.mn', el).onclick = () => { el.classList.add('min'); chrome(); };
  $('.mx', el).onclick = () => el.classList.toggle('max');
  $('.cl', el).onclick = () => requestClose(id);
  dragify(el);
  if (mobile()) history.pushState({ zw: id }, '');
  focusWin(w);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  chrome();
}
function focusWin(w) { w.el.style.zIndex = ++z; $$('.win').forEach((e) => e.classList.toggle('focus', e === w.el)); }
function requestClose(id) {
  if (mobile() && history.state && history.state.zw === id) history.back(); else closeWin(id);
}
function closeWin(id) {
  const w = wins.get(id); if (!w) return;
  try { w.cleanup && w.cleanup('close'); } catch (e) {}
  wins.delete(id);
  w.el.classList.remove('in');
  setTimeout(() => w.el.remove(), 320);
  chrome();
}
window.addEventListener('popstate', () => {
  const open = [...wins.values()].filter((w) => !w.el.classList.contains('min'));
  if (!open.length) return;
  open.sort((a, b) => +b.el.style.zIndex - +a.el.style.zIndex);
  closeWin(open[0].id);
});
function dragify(el) {
  const tb = $('.tb', el); let sx, sy, ox, oy, drag = false;
  tb.addEventListener('pointerdown', (e) => {
    if (mobile() || e.target.closest('button') || el.classList.contains('max')) return;
    drag = true; sx = e.clientX; sy = e.clientY; ox = el.offsetLeft; oy = el.offsetTop; tb.setPointerCapture(e.pointerId); el.classList.add('dragging');
  });
  tb.addEventListener('pointermove', (e) => {
    if (!drag) return;
    el.style.left = Math.min(innerWidth - 80, Math.max(-200, ox + e.clientX - sx)) + 'px';
    el.style.top = Math.min(innerHeight - 60, Math.max(0, oy + e.clientY - sy)) + 'px';
  });
  const end = () => { drag = false; el.classList.remove('dragging'); };
  tb.addEventListener('pointerup', end); tb.addEventListener('pointercancel', end);
}
function chrome() {
  const visible = [...wins.values()].filter((w) => !w.el.classList.contains('min'));
  document.body.classList.toggle('wopen', mobile() && visible.length > 0); // locks the page behind => no double scroll
  renderDock();
}
function reRender() {
  wins.forEach((w) => {
    try { w.cleanup && w.cleanup('rerender'); } catch (e) {}
    const b = $('.wb', w.el); b.innerHTML = ''; b.className = 'wb';
    $('.tt span', w.el).textContent = t(w.app.n);
    w.cleanup = w.app.render(b) || null;
  });
}

/* ---------- dock & home ---------- */
function renderDock() {
  const vis = (id) => wins.has(id) && !wins.get(id).el.classList.contains('min');
  $('#dock').innerHTML =
    `<button class="dk" data-h="home" aria-label="Home">${I('home', 24)}</button>` +
    DOCK.map((id) => { const a = APPS.find((x) => x.id === id); return `<button class="dk ${vis(id) ? 'on' : ''}" data-app="${id}" aria-label="${esc(t(a.n))}">${I(a.icon, 24)}</button>`; }).join('') +
    `<button class="dk" data-h="search" aria-label="Search">${I('search', 24)}</button>`;
  $$('.dk', $('#dock')).forEach((b) => (b.onclick = () => {
    if (b.dataset.h === 'home') { wins.forEach((w) => w.el.classList.add('min')); chrome(); $('#home').scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (b.dataset.h === 'search') openPal();
    else openApp(b.dataset.app);
  }));
}
function renderGrid() {
  $('#appGrid').innerHTML = APPS.map((a) => `<button class="card" data-app="${a.id}"><span class="cic">${I(a.icon, 26)}</span><b>${esc(t(a.n))}</b><small>${esc(t(a.d))}</small></button>`).join('');
  $$('.card', $('#appGrid')).forEach((b) => (b.onclick = () => openApp(b.dataset.app)));
  $('#soon').innerHTML = ['sNews', 'sSports', 'sWork', 'sKnow', 'sCinema', 'sCode', 'sCloud', 'sCommunity'].map((k) => `<span class="chip dim">${esc(t(k))}</span>`).join('');
}
function applyI18n() {
  $$('[data-i]').forEach((e) => (e.textContent = t(e.dataset.i)));
  $$('[data-i-ph]').forEach((e) => (e.placeholder = t(e.dataset.iPh)));
  $('#bLang').innerHTML = `<span class="lt">${state.lang === 'en' ? 'SW' : 'EN'}</span>`;
  $('#offpill').textContent = t('offline');
  renderGrid(); renderDock(); renderInstall();
}
bus.addEventListener('lang', () => { applyI18n(); reRender(); });

/* ---------- command palette ---------- */
let psel = 0, pitems = [];
function cmds(q) {
  const l = APPS.map((a) => ({ ic: a.icon, tx: t('open') + t(a.n), run: () => openApp(a.id) }));
  l.push({ ic: 'sliders', tx: t('cmdTheme'), run: () => { settings.theme = settings.theme === 'dark' ? 'light' : 'dark'; saveSettings(); applyTheme(); } });
  l.push({ ic: 'globe', tx: t('cmdLang'), run: () => setLang(state.lang === 'en' ? 'sw' : 'en') });
  if (deferred) l.push({ ic: 'download', tx: t('install'), run: doInstall });
  const r = q ? l.filter((c) => c.tx.toLowerCase().includes(q.toLowerCase())) : l;
  if (q) r.push({ ic: 'bot', tx: t('askPrefix') + q, run: () => { state.pendingAsk = q; openApp('ai'); bus.dispatchEvent(new Event('ask')); } });
  return r;
}
function drawPal() {
  pitems = cmds($('#pin').value.trim()); psel = Math.max(0, Math.min(psel, pitems.length - 1));
  $('#plist').innerHTML = pitems.map((c, i) => `<div class="pi ${i === psel ? 'sel' : ''}" data-i="${i}">${I(c.ic, 18)}<span>${esc(c.tx)}</span></div>`).join('');
  $$('.pi', $('#plist')).forEach((e) => (e.onclick = () => runPal(+e.dataset.i)));
}
function runPal(i) { const c = pitems[i]; if (!c) return; closePal(); c.run(); }
function openPal() { $('#pal').classList.add('show'); $('#pin').value = ''; psel = 0; drawPal(); setTimeout(() => $('#pin').focus(), 60); }
function closePal() { $('#pal').classList.remove('show'); $('#pin').blur(); }
$('#pin').addEventListener('input', () => { psel = 0; drawPal(); });
$('#pin').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { psel = Math.min(psel + 1, pitems.length - 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { psel = Math.max(psel - 1, 0); drawPal(); e.preventDefault(); }
  else if (e.key === 'Enter') runPal(psel);
});
$('#pal').addEventListener('pointerdown', (e) => { if (e.target.id === 'pal') closePal(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); }
  if (e.key === 'Escape') closePal();
});

/* ---------- install (PWA) ---------- */
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; renderInstall(); });
window.addEventListener('appinstalled', () => { deferred = null; renderInstall(); toast(t('installed'), 'ok'); });
async function doInstall() { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; renderInstall(); }
function renderInstall() {
  const c = $('#installCard'); if (!c) return;
  if (standalone()) { c.innerHTML = ''; return; }
  c.innerHTML = `<div class="install glass"><span class="cic">${I('download', 24)}</span><div class="it"><b>${esc(t('instTitle'))}</b><span>${esc(deferred ? t('instDesc') : isIOS ? t('instIOS') : t('instManual'))}</span></div>${deferred ? `<button class="lbtn gold" id="doInstall">${esc(t('install'))}</button>` : ''}</div>`;
  const b = $('#doInstall'); if (b) b.onclick = doInstall;
}

/* ---------- Owner app ---------- */
function ownerApp(box) {
  box.innerHTML = `<div class="own"><div class="orb">${I('crown', 34)}</div><h2>LUQMAN SJ</h2><p class="muted">${esc(t('oTitle'))}</p></div>` +
    t('oLines').map((l, i) => `<div class="card flat" style="animation-delay:${i * 60}ms">${esc(l)}</div>`).join('') +
    `<p class="oFoot">${esc(t('oFoot'))}</p>`;
}

/* ---------- Settings app ---------- */
function settingsApp(box) {
  const seg = (key, opts) => `<div class="seg" data-k="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(settings[key]) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  box.innerHTML = `
  <div class="set">
    <div class="srow"><label>${t('theme')}</label>${seg('theme', [['dark', t('dark')], ['light', t('light')], ['auto', t('auto')]])}</div>
    <div class="srow"><label>${t('accent')}</label>${seg('accent', [['gold', t('gold')], ['silver', t('silver')]])}</div>
    <div class="srow"><label>${t('language')}</label><div class="seg" data-k="lang"><button data-v="en" class="${state.lang === 'en' ? 'on' : ''}">English</button><button data-v="sw" class="${state.lang === 'sw' ? 'on' : ''}">Kiswahili</button></div></div>
    <div class="srow"><label>${t('motion')}</label>${seg('motion', [[true, t('on')], [false, t('off')]])}</div>
    <div class="srow"><label>${t('installApp')}</label>${standalone() ? `<span class="muted">${t('installedYes')}</span>` : deferred ? `<button class="lbtn gold" id="sInst">${I('download', 18)} ${t('install')}</button>` : `<span class="muted">${esc(isIOS ? t('instIOS') : t('instManual'))}</span>`}</div>
    <div class="srow"><label>${t('data')}</label><button class="lbtn danger" id="sClr">${I('trash', 18)} ${t('clearData')}</button></div>
    <p class="muted ver">ZAYRON OS v2.0 · ${t('foundedBy')} <b>LUQMAN SJ</b></p>
  </div>`;
  $$('.seg', box).forEach((s) => $$('button', s).forEach((b) => (b.onclick = () => {
    const k = s.dataset.k, v = b.dataset.v;
    if (k === 'lang') return setLang(v);
    settings[k] = k === 'motion' ? v === 'true' : v; saveSettings(); applyTheme();
    $$('button', s).forEach((x) => x.classList.toggle('on', x === b));
  })));
  const si = $('#sInst', box); if (si) si.onclick = doInstall;
  const cl = $('#sClr', box); let armed = false;
  cl.onclick = () => {
    if (!armed) { armed = true; cl.innerHTML = `${I('trash', 18)} ${t('tapAgain')}`; setTimeout(() => { armed = false; cl.innerHTML = `${I('trash', 18)} ${t('clearData')}`; }, 3500); return; }
    Object.keys(localStorage).filter((k) => k.startsWith('zy_') && k !== 'zy_session').forEach((k) => localStorage.removeItem(k));
    toast(t('cleared'), 'ok'); setTimeout(() => location.reload(), 600);
  };
}

/* ---------- ripple position for liquid buttons ---------- */
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.lbtn,.dk,.card,.gcard,.wbtn,.chip');
  if (!b) return;
  const r = b.getBoundingClientRect();
  b.style.setProperty('--x', ((e.clientX - r.left) / r.width) * 100 + '%');
  b.style.setProperty('--y', ((e.clientY - r.top) / r.height) * 100 + '%');
}, { passive: true });

/* ---------- boot ---------- */
applyTheme();
$('#bSearch').innerHTML = I('search', 20);
$('#bSet').innerHTML = I('sliders', 20);
$('#hSearch .ic').innerHTML = I('search', 18);
$('#palIc').innerHTML = I('search', 18);
$('#crownIc').innerHTML = I('crown', 40);
$('#yr').textContent = new Date().getFullYear();
$('#bSearch').onclick = openPal; $('#hSearch').onclick = openPal;
$('#bLang').onclick = () => setLang(state.lang === 'en' ? 'sw' : 'en');
$('#bSet').onclick = () => openApp('settings');
$('#cExplore').onclick = () => $('#appsH').scrollIntoView({ behavior: 'smooth', block: 'start' });
$('#cAI').onclick = () => openApp('ai');
$('#cOwner').onclick = () => openApp('owner');
document.documentElement.lang = state.lang;
applyI18n();

window.addEventListener('online', () => document.body.classList.remove('offline'));
window.addEventListener('offline', () => document.body.classList.add('offline'));
if (!navigator.onLine) document.body.classList.add('offline');

if (handleAuthHash()) openApp('account');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) toast(t('updated'), 'ok', { action: t('reload'), fn: () => location.reload() });
      });
    });
  }).catch(() => {});
}
