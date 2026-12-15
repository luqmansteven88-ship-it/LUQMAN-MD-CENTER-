// ZAYRON Music — local library (saved in the phone's browser storage), radio, visualizer
import { $, $$, esc, LS, t, toast, I, fmtTime } from './core.js';

const LA = new Audio(); LA.preload = 'metadata';
const RA = new Audio(); RA.preload = 'none';
let actx = null, an = null;

const M = {
  tracks: [], loaded: false, idx: -1, tab: 'lib',
  shuffle: LS.g('zy_shuf', false), repeat: LS.g('zy_rep', 'off'),
  favs: new Set(LS.g('zy_favs', [])), recent: LS.g('zy_recent', []),
  ui: null, radio: null,
};

/* ---------- IndexedDB (songs stay on the device) ---------- */
const DB = () => new Promise((res, rej) => {
  const r = indexedDB.open('zayron', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => { const db = await DB(); return new Promise((res, rej) => { const q = fn(db.transaction('tracks', mode).objectStore('tracks')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
const dbAll = () => tx('readonly', (s) => s.getAll());
const dbPut = (v) => tx('readwrite', (s) => s.put(v));
const dbDel = (id) => tx('readwrite', (s) => s.delete(id));

async function loadLib() {
  if (M.loaded) return;
  try {
    const all = (await dbAll()).sort((a, b) => a.added - b.added);
    M.tracks = all.map((r) => ({ id: r.id, name: r.name, url: URL.createObjectURL(r.blob) }));
  } catch (e) { M.tracks = []; }
  M.loaded = true;
}
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|opus|flac|weba|amr|3gp)$/i;
async function addFiles(files) {
  let n = 0;
  for (const f of files) {
    if (!(f.type.startsWith('audio/') || AUDIO_EXT.test(f.name))) continue;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const name = f.name.replace(/\.[^.]+$/, '');
    try { await dbPut({ id, name, blob: f, added: Date.now() }); } catch (e) { toast(t('storeErr'), 'err'); break; }
    M.tracks.push({ id, name, url: URL.createObjectURL(f) }); n++;
  }
  if (n) { toast(t('added', n), 'ok'); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} }
  return n;
}

/* ---------- playback engine ---------- */
function ensureCtx() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    an = actx.createAnalyser(); an.fftSize = 128; an.smoothingTimeConstant = 0.8;
    const src = actx.createMediaElementSource(LA); src.connect(an); an.connect(actx.destination);
  } catch (e) { actx = null; an = null; }
}
function meta(tr) {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: tr.name, artist: 'ZAYRON Music', album: 'ZAYRON OS' }); } catch (e) {}
}
function play(i) {
  const tr = M.tracks[i]; if (!tr) return;
  M.idx = i; M.radio = null; RA.pause(); ensureCtx();
  LA.src = tr.url; LA.play().catch(() => {});
  M.recent = [tr.id, ...M.recent.filter((x) => x !== tr.id)].slice(0, 30); LS.s('zy_recent', M.recent);
  meta(tr); M.ui && M.ui.sync();
}
function next(auto) {
  const n = M.tracks.length; if (!n) return;
  if (auto && M.repeat === 'one') { LA.currentTime = 0; LA.play(); return; }
  let i;
  if (M.shuffle && n > 1) { do { i = (Math.random() * n) | 0; } while (i === M.idx); }
  else { i = M.idx + 1; if (i >= n) { if (M.repeat === 'off' && auto) { M.ui && M.ui.sync(); return; } i = 0; } }
  play(i);
}
function prev() { if (LA.currentTime > 3) { LA.currentTime = 0; return; } const n = M.tracks.length; if (n) play((M.idx - 1 + n) % n); }
function toggle() { if (M.radio) { RA.paused ? RA.play() : RA.pause(); M.ui && M.ui.sync(); return; } if (M.idx < 0) { if (M.tracks.length) play(0); return; } ensureCtx(); LA.paused ? LA.play() : LA.pause(); }

LA.addEventListener('ended', () => next(true));
LA.addEventListener('play', () => M.ui && M.ui.sync());
LA.addEventListener('pause', () => M.ui && M.ui.sync());
LA.addEventListener('timeupdate', () => M.ui && M.ui.tick());
LA.addEventListener('loadedmetadata', () => M.ui && M.ui.tick());
LA.addEventListener('error', () => { if (LA.src) toast(t('playErr'), 'err'); });
RA.addEventListener('play', () => M.ui && M.ui.sync());
RA.addEventListener('pause', () => M.ui && M.ui.sync());
RA.addEventListener('error', () => { if (RA.src && M.radio) toast(t('radioErr'), 'err'); });
if ('mediaSession' in navigator) {
  [['play', () => toggle()], ['pause', () => toggle()], ['previoustrack', prev], ['nexttrack', () => next(false)]].forEach(([a, f]) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) {} });
}

/* ---------- UI ---------- */
export function musicApp(box) {
  let raf = 0, tab = M.tab;
  box.innerHTML = `
  <div class="mu-now glass">
    <div class="disc" id="disc"><span>✦</span></div>
    <div class="mu-meta"><b id="muT">—</b><span id="muS"></span></div>
    <canvas id="muV" class="mu-viz" width="600" height="110"></canvas>
    <div class="mu-seek"><span id="tC">0:00</span><input type="range" id="muSeek" min="0" max="1000" value="0" aria-label="seek"><span id="tD">0:00</span></div>
    <div class="mu-ctl">
      <button class="lbtn icon sm" id="bShuf" aria-label="shuffle">${I('shuffle', 18)}</button>
      <button class="lbtn icon" id="bPrev" aria-label="previous">${I('prev', 22)}</button>
      <button class="lbtn gold icon big" id="bPlay" aria-label="play">${I('play', 26)}</button>
      <button class="lbtn icon" id="bNext" aria-label="next">${I('next', 22)}</button>
      <button class="lbtn icon sm" id="bRep" aria-label="repeat">${I('repeat', 18)}</button>
    </div>
    <div class="mu-vol">${I('volume', 16)}<input type="range" id="muVol" min="0" max="1" step="0.02" value="${LA.volume}" aria-label="volume"><button class="lbtn icon sm" id="bFav" aria-label="favorite">${I('heart', 16)}</button></div>
  </div>
  <div class="seg" id="muTabs">
    <button data-k="lib">${t('library')}</button><button data-k="fav">${t('favorites')}</button><button data-k="rec">${t('recent')}</button><button data-k="radio">${t('radio')}</button>
  </div>
  <div id="muBody"></div>`;

  const body = $('#muBody', box);
  const cur = () => (M.idx >= 0 ? M.tracks[M.idx] : null);

  M.ui = {
    sync() {
      const tr = cur();
      const playing = M.radio ? !RA.paused : !LA.paused;
      $('#muT', box).textContent = M.radio ? M.radio.name : tr ? tr.name : '—';
      $('#muS', box).textContent = M.radio ? t('liveRadio') : tr ? 'ZAYRON Music' : t('noTrack');
      $('#bPlay', box).innerHTML = I(playing ? 'pause' : 'play', 26);
      $('#disc', box).classList.toggle('spin', playing);
      $('#bShuf', box).classList.toggle('on', M.shuffle);
      $('#bRep', box).classList.toggle('on', M.repeat !== 'off');
      $('#bRep', box).dataset.mode = M.repeat;
      $('#bFav', box).classList.toggle('on', !!tr && M.favs.has(tr.id));
      $$('.trk', body).forEach((e) => e.classList.toggle('cur', !M.radio && tr && e.dataset.id === tr.id));
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    },
    tick() {
      if (M.radio) { $('#tC', box).textContent = 'LIVE'; $('#tD', box).textContent = ''; return; }
      const d = LA.duration || 0;
      $('#tC', box).textContent = fmtTime(LA.currentTime); $('#tD', box).textContent = fmtTime(d);
      if (!$('#muSeek', box).matches(':active')) $('#muSeek', box).value = d ? (LA.currentTime / d) * 1000 : 0;
    },
  };

  $('#bPlay', box).onclick = toggle;
  $('#bPrev', box).onclick = prev;
  $('#bNext', box).onclick = () => next(false);
  $('#bShuf', box).onclick = () => { M.shuffle = !M.shuffle; LS.s('zy_shuf', M.shuffle); M.ui.sync(); };
  $('#bRep', box).onclick = () => { M.repeat = M.repeat === 'off' ? 'all' : M.repeat === 'all' ? 'one' : 'off'; LS.s('zy_rep', M.repeat); M.ui.sync(); toast(t('rep_' + M.repeat)); };
  $('#bFav', box).onclick = () => { const tr = cur(); if (!tr) return; toggleFav(tr.id); M.ui.sync(); if (M.tab === 'fav') drawTab(); };
  $('#muVol', box).oninput = (e) => { LA.volume = RA.volume = +e.target.value; };
  $('#muSeek', box).oninput = (e) => { if (!M.radio && LA.duration) LA.currentTime = (LA.duration * e.target.value) / 1000; };
  $$('#muTabs button', box).forEach((b) => (b.onclick = () => { tab = M.tab = b.dataset.k; drawTab(); }));

  function toggleFav(id) { M.favs.has(id) ? M.favs.delete(id) : M.favs.add(id); LS.s('zy_favs', [...M.favs]); }

  function addBar() {
    return `<label class="lbtn gold addbtn">${I('plus', 18)} ${t('addSongs')}<input type="file" id="muFile" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac" multiple hidden></label><p class="hint">${t('pickHint')}</p>`;
  }
  function rows(list, emptyMsg) {
    if (!list.length) return `<p class="muted pad">${emptyMsg}</p>`;
    return list.map((tr) => {
      const i = M.tracks.indexOf(tr);
      return `<div class="trk ${!M.radio && i === M.idx ? 'cur' : ''}" data-id="${tr.id}" data-i="${i}"><span class="tn">${esc(tr.name)}</span><button class="ib fv ${M.favs.has(tr.id) ? 'on' : ''}" data-fav="${tr.id}" aria-label="favorite">${I('heart', 17)}</button><button class="ib" data-del="${tr.id}" aria-label="delete">${I('trash', 17)}</button></div>`;
    }).join('');
  }
  function bindRows() {
    $$('.trk', body).forEach((r) => (r.onclick = async (e) => {
      const f = e.target.closest('[data-fav]'), d = e.target.closest('[data-del]');
      if (f) { toggleFav(f.dataset.fav); M.ui.sync(); f.classList.toggle('on', M.favs.has(f.dataset.fav)); if (M.tab === 'fav') drawTab(); return; }
      if (d) {
        const id = d.dataset.del, i = M.tracks.findIndex((x) => x.id === id);
        if (i < 0) return;
        if (i === M.idx) { LA.pause(); LA.removeAttribute('src'); M.idx = -1; } else if (i < M.idx) M.idx--;
        URL.revokeObjectURL(M.tracks[i].url); M.tracks.splice(i, 1); M.favs.delete(id); LS.s('zy_favs', [...M.favs]);
        try { await dbDel(id); } catch (er) {}
        M.ui.sync(); drawTab(); return;
      }
      play(+r.dataset.i);
    }));
    const fi = $('#muFile', body);
    if (fi) fi.onchange = async (e) => { await addFiles([...e.target.files]); e.target.value = ''; drawTab(); if (M.idx < 0 && M.tracks.length) play(0); };
  }

  async function drawTab() {
    $$('#muTabs button', box).forEach((b) => b.classList.toggle('on', b.dataset.k === tab));
    if (tab === 'radio') return radioTab();
    await loadLib();
    if (tab === 'lib') body.innerHTML = addBar() + rows(M.tracks, t('noTracks'));
    else if (tab === 'fav') body.innerHTML = rows(M.tracks.filter((x) => M.favs.has(x.id)), t('noFavs'));
    else body.innerHTML = rows(M.recent.map((id) => M.tracks.find((x) => x.id === id)).filter(Boolean), t('noRecent'));
    bindRows(); M.ui && M.ui.sync();
  }

  /* ----- radio (free Radio Browser directory) ----- */
  const SERVERS = ['https://de1.api.radio-browser.info', 'https://at1.api.radio-browser.info', 'https://nl1.api.radio-browser.info'];
  const BASE = '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=40';
  function radioTab() {
    body.innerHTML = `<form class="inp" id="rF"><input class="txt" id="rQ" placeholder="${esc(t('searchRadio'))}"><button class="lbtn gold" type="submit">${t('go')}</button></form>
    <div class="chips"><button class="chip" data-q="countrycode=TZ">🇹🇿 Tanzania</button><button class="chip" data-q="countrycode=KE">🇰🇪 Kenya</button><button class="chip" data-q="tag=gospel">Gospel</button><button class="chip" data-q="tag=hip hop">Hip-hop</button><button class="chip" data-q="tag=news">News</button></div>
    <div id="rL"></div><p class="hint">${t('radioNote')}</p>`;
    const list = $('#rL', body);
    async function load(qs) {
      list.innerHTML = `<p class="muted pad">${t('loading')}</p>`;
      let data = null, lastErr;
      for (const s of SERVERS) { try { const r = await fetch(s + BASE + '&' + qs); if (!r.ok) throw new Error('HTTP ' + r.status); data = await r.json(); break; } catch (e) { lastErr = e; } }
      if (!data) { list.innerHTML = `<p class="muted pad">⚠️ ${t('err')}: ${esc(lastErr ? lastErr.message : '')}</p>`; return; }
      data = data.filter((s) => s.url_resolved && s.url_resolved.startsWith('https'));
      list.innerHTML = data.length ? data.slice(0, 30).map((s) => `<div class="trk ${M.radio && M.radio.url === s.url_resolved ? 'cur' : ''}" data-u="${esc(s.url_resolved)}" data-n="${esc(s.name.trim())}"><span class="tn">${I('radio', 16)} ${esc(s.name.trim())}</span><span class="muted">${esc(s.countrycode || '')}</span></div>`).join('') : `<p class="muted pad">${t('noRes')}</p>`;
      $$('.trk', list).forEach((e) => (e.onclick = () => {
        LA.pause(); M.radio = { name: e.dataset.n, url: e.dataset.u };
        RA.src = e.dataset.u; RA.play().catch(() => {});
        $$('.trk', list).forEach((z) => z.classList.remove('cur')); e.classList.add('cur'); M.ui.sync(); M.ui.tick();
      }));
    }
    $('#rF', body).onsubmit = (e) => { e.preventDefault(); const q = $('#rQ', body).value.trim(); if (q) load('name=' + encodeURIComponent(q)); };
    $$('.chip', body).forEach((c) => (c.onclick = () => load(c.dataset.q.replace(/=(.*)$/, (m, v) => '=' + encodeURIComponent(v)))));
    load('countrycode=TZ');
  }

  /* ----- visualizer (local songs only) ----- */
  const cv = $('#muV', box), x = cv.getContext('2d'); x.scale(2, 2);
  (function loop() {
    x.clearRect(0, 0, 300, 55);
    const live = an && !LA.paused && !M.radio;
    const n = 36, w = 300 / n;
    const d = live ? new Uint8Array(an.frequencyBinCount) : null;
    if (live) an.getByteFrequencyData(d);
    const css = getComputedStyle(document.documentElement);
    const c1 = css.getPropertyValue('--accent').trim() || '#D4AF57', c2 = css.getPropertyValue('--sil').trim() || '#BFC3C9';
    for (let i = 0; i < n; i++) {
      const v = live ? d[Math.min(d.length - 1, (i * 1.6) | 0)] / 255 : 0.04;
      const h = Math.max(2, v * 52);
      x.fillStyle = i % 2 ? c1 : c2; x.globalAlpha = live ? 0.95 : 0.35;
      x.fillRect(i * w + 1.5, 55 - h, w - 3, h);
    }
    x.globalAlpha = 1;
    raf = requestAnimationFrame(loop);
  })();

  M.ui.sync(); M.ui.tick(); drawTab();
  return (reason) => {
    cancelAnimationFrame(raf); M.ui = null;
    if (reason !== 'rerender') { LA.pause(); RA.pause(); }
  };
}
