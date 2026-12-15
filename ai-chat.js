// ZAYRON Intelligence — AI chat (Gemini through the Netlify function)
import { $, $$, esc, LS, bus, state, t, toast, I, md } from './core.js';

const MODELS = [
  ['gemini-3.5-flash', 'Gemini 3.5 Flash'],
  ['gemini-3-flash-preview', 'Gemini 3 Flash (preview)'],
];
let convs = LS.g('zy_convs', []);
let curId = LS.g('zy_cur', null);
let model = LS.g('zy_model', MODELS[0][0]);
if (!MODELS.some((m) => m[0] === model)) model = MODELS[0][0];

const save = () => { LS.s('zy_convs', convs.slice(0, 50)); LS.s('zy_cur', curId); };
const cur = () => convs.find((c) => c.id === curId);
function newConv() {
  const c = { id: Date.now().toString(36), title: '', ts: Date.now(), msgs: [] };
  convs.unshift(c); curId = c.id; save(); return c;
}
const hhmm = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function aiApp(box) {
  box.classList.add('flex');
  if (!cur()) { convs.length ? (curId = convs[0].id) : newConv(); }
  let busy = false, alive = true, drawer = false;

  box.innerHTML = `
    <div class="ai-top">
      <button class="lbtn icon sm" id="aiMenu" aria-label="${esc(t('history'))}">${I('menu', 18)}</button>
      <select class="sel" id="aiModel" aria-label="Model">${MODELS.map((m) => `<option value="${m[0]}" ${m[0] === model ? 'selected' : ''}>${m[1]}</option>`).join('')}</select>
      <button class="lbtn icon sm" id="aiNew" aria-label="${esc(t('newChat'))}">${I('plus', 18)}</button>
    </div>
    <div class="ai-main">
      <div class="ai-msgs" id="aiMsgs"></div>
      <div class="ai-drawer" id="aiDraw"></div>
    </div>
    <form class="ai-comp" id="aiForm">
      <textarea id="aiIn" rows="1" placeholder="${esc(t('typeMsg'))}" enterkeyhint="send"></textarea>
      <button class="lbtn gold icon" id="aiSend" type="submit" aria-label="${esc(t('send'))}">${I('send', 20)}</button>
    </form>`;

  const msgsEl = $('#aiMsgs', box), drawEl = $('#aiDraw', box), inp = $('#aiIn', box);

  function drawMsgs() {
    const c = cur();
    let h = '';
    if (!c.msgs.length) {
      h = `<div class="ai-empty"><div class="orb">✦</div><h3>${esc(t('aiHello'))}</h3><p>${esc(t('aiWelcome'))}</p>
        <div class="chips">${['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((k) => `<button class="chip" data-p="${k}">${esc(t(k))}</button>`).join('')}</div></div>`;
    } else {
      h = c.msgs.map((m, i) => {
        const u = m.role === 'user';
        const body = u ? `<p>${esc(m.content)}</p>` : m.err ? `<p>⚠️ ${esc(m.content)}</p><button class="chip retry">${I('refresh', 14)} ${esc(t('retry'))}</button>` : md(m.content);
        return `<div class="msg ${u ? 'u' : 'a'} ${m.err ? 'err' : ''}"><div class="bub">${body}</div><div class="mt"><span>${hhmm(m.ts)}</span>${u || m.err ? '' : `<button class="mcp" data-i="${i}" aria-label="${esc(t('copy'))}">${I('copy', 14)}</button>`}</div></div>`;
      }).join('');
    }
    if (busy) h += `<div class="msg a"><div class="bub typing"><i></i><i></i><i></i></div></div>`;
    msgsEl.innerHTML = h;
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function drawDrawer(q = '') {
    const list = convs.filter((c) => !q || (c.title || '').toLowerCase().includes(q.toLowerCase()) || c.msgs.some((m) => m.content.toLowerCase().includes(q.toLowerCase())));
    drawEl.innerHTML = `<div class="dr-h"><input class="txt" id="aiQ" placeholder="${esc(t('searchChats'))}" value="${esc(q)}"><button class="lbtn icon sm" id="aiClose" aria-label="close">${I('x', 16)}</button></div>
      <div class="dr-l">${list.length ? list.map((c) => `<div class="dr-i ${c.id === curId ? 'cur' : ''}" data-id="${c.id}"><div><b>${esc(c.title || t('newChat'))}</b><span>${new Date(c.ts).toLocaleDateString()} · ${c.msgs.length}</span></div><button class="del" data-del="${c.id}" aria-label="delete">${I('trash', 16)}</button></div>`).join('') : `<p class="muted pad">${esc(t('noChats'))}</p>`}</div>`;
    const qi = $('#aiQ', drawEl);
    qi.oninput = () => { const pos = qi.selectionStart; drawDrawer(qi.value); const n = $('#aiQ', drawEl); n.focus(); n.setSelectionRange(pos, pos); };
    $('#aiClose', drawEl).onclick = () => toggleDrawer(false);
    $$('.dr-i', drawEl).forEach((el) => el.onclick = (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        convs = convs.filter((c) => c.id !== del.dataset.del);
        if (!convs.length) newConv();
        if (!cur()) curId = convs[0].id;
        save(); drawDrawer(qi.value); drawMsgs(); return;
      }
      curId = el.dataset.id; save(); toggleDrawer(false); drawMsgs();
    });
  }
  function toggleDrawer(v) { drawer = v; drawEl.classList.toggle('open', v); if (v) drawDrawer(); }

  async function run(c) {
    try {
      if (!navigator.onLine) throw new Error(t('offlineErr'));
      const r = await fetch('/.netlify/functions/ai', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: c.msgs.filter((m) => !m.err).slice(-20).map((m) => ({ role: m.role, content: m.content })) }),
      });
      const raw = await r.text();
      let d; try { d = JSON.parse(raw); } catch (e) { throw new Error(t('aiNoFn')); }
      if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
      c.msgs.push({ role: 'assistant', content: d.text, ts: Date.now(), model: d.model });
    } catch (e) {
      c.msgs.push({ role: 'assistant', content: e.message, ts: Date.now(), err: true });
    }
    busy = false; save();
    if (alive) { drawMsgs(); $('#aiSend', box).disabled = false; }
  }
  async function send(q) {
    q = (q || '').trim(); if (!q || busy) return;
    const c = cur();
    c.msgs.push({ role: 'user', content: q, ts: Date.now() });
    if (!c.title) c.title = q.slice(0, 42);
    c.ts = Date.now(); busy = true; save();
    $('#aiSend', box).disabled = true; drawMsgs();
    await run(c);
  }

  $('#aiForm', box).onsubmit = (e) => { e.preventDefault(); const v = inp.value; inp.value = ''; inp.style.height = 'auto'; send(v); };
  inp.addEventListener('input', () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('#aiForm', box).requestSubmit(); }
  });
  $('#aiMenu', box).onclick = () => toggleDrawer(!drawer);
  $('#aiNew', box).onclick = () => { if (!cur().msgs.length) { inp.focus(); return; } newConv(); toggleDrawer(false); drawMsgs(); inp.focus(); };
  $('#aiModel', box).onchange = (e) => { model = e.target.value; LS.s('zy_model', model); };

  msgsEl.addEventListener('click', async (e) => {
    const cp = e.target.closest('.cp');
    if (cp) { await copy(cp.closest('.code').querySelector('code').textContent); cp.textContent = t('copied'); setTimeout(() => (cp.textContent = t('copy')), 1400); return; }
    const mc = e.target.closest('.mcp');
    if (mc) { await copy(cur().msgs[+mc.dataset.i].content); toast(t('copied'), 'ok'); return; }
    if (e.target.closest('.retry')) { const c = cur(); c.msgs.pop(); busy = true; drawMsgs(); run(c); return; }
    const ch = e.target.closest('[data-p]');
    if (ch) send(t(ch.dataset.p));
  });
  async function copy(txt) { try { await navigator.clipboard.writeText(txt); } catch (e) { toast(t('err'), 'err'); } }

  const onAsk = () => { if (state.pendingAsk) { const q = state.pendingAsk; state.pendingAsk = null; send(q); } };
  bus.addEventListener('ask', onAsk);

  drawMsgs();
  if (state.pendingAsk) setTimeout(onAsk, 80);
  return () => { alive = false; bus.removeEventListener('ask', onAsk); };
}
