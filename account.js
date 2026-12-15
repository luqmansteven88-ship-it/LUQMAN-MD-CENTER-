// ZAYRON Account — real Supabase Auth (email + password) and cloud sync
import { SUPABASE_URL as URL_, SUPABASE_ANON_KEY as KEY } from './config.js';
import { $, $$, esc, LS, bus, t, toast, I } from './core.js';

const cfgOk = () => /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)/i.test(URL_ || '') && (KEY || '').length > 20;
const SK = 'zy_session';
let sess = LS.g(SK, null);
let recovery = false;

async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
  const r = await fetch(URL_ + path, {
    method,
    headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const txt = await r.text();
  let d = {}; try { d = txt ? JSON.parse(txt) : {}; } catch (e) {}
  if (!r.ok) throw new Error(d.msg || d.error_description || d.message || d.error || 'HTTP ' + r.status);
  return d;
}
function setSess(d) {
  sess = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: d.user || (sess && sess.user) || null };
  LS.s(SK, sess);
}
function clearSess() { sess = null; LS.d(SK); }
async function token() {
  if (!sess) throw new Error('no session');
  if (sess.expires_at - 60 < Date.now() / 1000) {
    try { setSess(await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sess.refresh_token } })); }
    catch (e) { clearSess(); throw new Error('session expired'); }
  }
  return sess.access_token;
}

/** Called once at startup: handles links from confirmation / password-reset emails. */
export function handleAuthHash() {
  const h = location.hash;
  if (!h.includes('access_token=')) return false;
  const p = new URLSearchParams(h.replace(/^#/, ''));
  const at = p.get('access_token'); if (!at) return false;
  sess = { access_token: at, refresh_token: p.get('refresh_token'), expires_at: Math.floor(Date.now() / 1000) + (+p.get('expires_in') || 3600), user: null };
  LS.s(SK, sess);
  recovery = p.get('type') === 'recovery';
  history.replaceState(null, '', location.pathname + location.search);
  return true;
}

const SYNC_KEYS = { settings: 'zy_settings', scores: 'zy_scores', chats: 'zy_convs', favs: 'zy_favs' };

export function accountApp(box) {
  let alive = true, mode = 'login';
  const msg = (el, text, ok) => { el.textContent = text; el.className = 'fmsg ' + (ok ? 'ok' : 'bad'); };

  async function view() {
    if (!alive) return;
    if (!cfgOk()) return notConfigured();
    if (sess) {
      try {
        const tk = await token();
        if (!sess.user || recovery) sess.user = await api('/auth/v1/user', { token: tk });
        LS.s(SK, sess);
      } catch (e) { clearSess(); return guest(); }
      return recovery ? recoveryView() : profile();
    }
    guest();
  }

  function notConfigured() {
    box.innerHTML = `<div class="acc-card glass"><div class="orb sm">${I('lock', 26)}</div><h3>${t('accNotCfg')}</h3><p class="muted">${t('accNotCfgD')}</p>
    <ol class="steps"><li>${t('accS1')}</li><li>${t('accS2')}</li><li>${t('accS3')}</li></ol></div>`;
  }

  function guest() {
    box.innerHTML = `<div class="acc-card glass">
      <div class="orb sm">${I('user', 26)}</div><h3>${t('accWelcome')}</h3><p class="muted">${t('accWelcomeD')}</p>
      <div class="seg two"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">${t('login')}</button><button data-m="reg" class="${mode === 'reg' ? 'on' : ''}">${t('register')}</button></div>
      <form id="af" novalidate>
        ${mode === 'reg' ? `<label class="field"><span>${t('dispName')}</span><input name="name" autocomplete="nickname" maxlength="40"></label>` : ''}
        <label class="field"><span>${t('email')}</span><input name="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field"><span>${t('password')}</span><input name="pw" type="password" autocomplete="${mode === 'reg' ? 'new-password' : 'current-password'}" required></label>
        <button class="lbtn gold wide" type="submit">${mode === 'reg' ? t('register') : t('login')}</button>
        <p class="fmsg" id="am"></p>
        ${mode === 'login' ? `<button class="link" type="button" id="forgot">${t('forgot')}</button>` : ''}
      </form></div>`;
    $$('.seg button', box).forEach((b) => (b.onclick = () => { mode = b.dataset.m; guest(); }));
    const f = $('#af', box), am = $('#am', box);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const email = f.email.value.trim(), pw = f.pw.value;
      if (!/^\S+@\S+\.\S+$/.test(email)) return msg(am, t('badEmail'));
      if (pw.length < 8) return msg(am, t('badPw'));
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try {
        if (mode === 'reg') {
          const d = await api('/auth/v1/signup', { method: 'POST', body: { email, password: pw, data: { display_name: f.name.value.trim() } } });
          if (d.access_token) { setSess(d); toast(t('welcomeIn'), 'ok'); return view(); }
          msg(am, t('checkMail'), true);
        } else {
          setSess(await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: pw } }));
          toast(t('welcomeIn'), 'ok'); return view();
        }
      } catch (er) { msg(am, er.message); }
      btn.disabled = false;
    };
    const fg = $('#forgot', box);
    if (fg) fg.onclick = async () => {
      const email = f.email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return msg(am, t('badEmail'));
      try { await api('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin), { method: 'POST', body: { email } }); msg(am, t('resetSent'), true); }
      catch (er) { msg(am, er.message); }
    };
  }

  function recoveryView() {
    box.innerHTML = `<div class="acc-card glass"><div class="orb sm">${I('lock', 26)}</div><h3>${t('newPw')}</h3>
      <form id="rf"><label class="field"><span>${t('password')}</span><input name="pw" type="password" autocomplete="new-password" required></label>
      <button class="lbtn gold wide" type="submit">${t('save')}</button><p class="fmsg" id="rm"></p></form></div>`;
    $('#rf', box).onsubmit = async (e) => {
      e.preventDefault(); const pw = e.target.pw.value, rm = $('#rm', box);
      if (pw.length < 8) return msg(rm, t('badPw'));
      try { await api('/auth/v1/user', { method: 'PUT', token: await token(), body: { password: pw } }); recovery = false; toast(t('pwChanged'), 'ok'); view(); }
      catch (er) { msg(rm, er.message); }
    };
  }

  function profile() {
    const u = sess.user || {}, name = (u.user_metadata && u.user_metadata.display_name) || (u.email || '').split('@')[0];
    box.innerHTML = `<div class="acc-card glass">
      <div class="avatar">${esc((name || '?')[0].toUpperCase())}</div>
      <h3>${esc(name)}</h3><p class="muted">${esc(u.email || '')}</p>
      <form id="nf" class="inline"><input class="txt" name="name" value="${esc(name)}" maxlength="40" aria-label="${esc(t('dispName'))}"><button class="lbtn sm" type="submit">${t('save')}</button></form>
      <h4 class="sub-h">${t('cloudSync')}</h4><p class="muted">${t('cloudSyncD')}</p>
      <div class="grow"><button class="lbtn gold" id="up">${I('upload', 18)} ${t('syncUp')}</button><button class="lbtn" id="down">${I('download', 18)} ${t('syncDown')}</button></div>
      <p class="fmsg" id="pm"></p>
      <button class="lbtn wide danger" id="out">${I('logout', 18)} ${t('logout')}</button></div>`;
    const pm = $('#pm', box);
    $('#nf', box).onsubmit = async (e) => {
      e.preventDefault();
      try { const d = await api('/auth/v1/user', { method: 'PUT', token: await token(), body: { data: { display_name: e.target.name.value.trim() } } }); sess.user = d; LS.s(SK, sess); toast(t('saved'), 'ok'); profile(); }
      catch (er) { msg(pm, er.message); }
    };
    $('#up', box).onclick = async () => {
      try {
        const tk = await token(), rows = [];
        for (const [k, lk] of Object.entries(SYNC_KEYS)) { const v = LS.g(lk, null); if (v !== null) rows.push({ user_id: sess.user.id, key: k, value: v, updated_at: new Date().toISOString() }); }
        if (JSON.stringify(rows).length > 1500000) throw new Error(t('tooBig'));
        await api('/rest/v1/user_data?on_conflict=user_id,key', { method: 'POST', token: tk, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: rows });
        msg(pm, t('syncedUp'), true);
      } catch (er) { msg(pm, er.message); }
    };
    $('#down', box).onclick = async () => {
      try {
        const tk = await token();
        const rows = await api('/rest/v1/user_data?select=key,value&user_id=eq.' + sess.user.id, { token: tk });
        if (!rows.length) return msg(pm, t('nothingCloud'));
        rows.forEach((r) => SYNC_KEYS[r.key] && LS.s(SYNC_KEYS[r.key], r.value));
        bus.dispatchEvent(new Event('settings-reload'));
        msg(pm, t('syncedDown'), true);
      } catch (er) { msg(pm, er.message); }
    };
    $('#out', box).onclick = async () => {
      try { await api('/auth/v1/logout', { method: 'POST', token: sess.access_token }); } catch (e) {}
      clearSess(); toast(t('loggedOut'), 'ok'); view();
    };
  }

  view();
  return () => { alive = false; };
}
