/* rovy-companion.js — floating Rovy companion for ROVEX pages.
   API: RovyCompanion.mount({lang:'ar'}) | .open() | .close() | .hide() | .show()
        .setState('idle'|'listen'|'talk') | .say(text) | .onReply(fn) */
const BASE = new URL('./', import.meta.url);
const LS = 'rovy.hidden';
/* contract read from the live ROVEX assistant page (assistant.html, va-2.0-llm) */
const SB = 'https://wqlqzyrqgqbjpwgwmono.supabase.co/functions/v1/';
const CFG = {
  askUrl: SB + 'assistant-ask',
  parseUrl: SB + 'assistant-parse',
  mode: 'ask',
  timeout: 20000,
  getToken: function () {
    try {
      const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x));
      if (k) { const v = JSON.parse(localStorage.getItem(k) || '{}'); return v.access_token || (v.currentSession && v.currentSession.access_token) || ''; }
      const s = localStorage.getItem('rovex_session');
      if (s) return JSON.parse(s).token || '';
    } catch (e) {}
    return '';
  },
  getContext: function () { return { today: new Date().toISOString().slice(0, 10), suppliers: [], banks: [] }; }
};
let btn, panel, chat, canvasHost, state = 'idle', blinkTimer, talkTimer, replyFn = null;

function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

function setState(s) {
  state = s;
  if (!btn) return;
  btn.classList.toggle('is-listen', s === 'listen');
  btn.classList.toggle('is-talk', s === 'talk');
  btn.classList.toggle('is-think', s === 'think');
  clearInterval(talkTimer);
  const img = btn.querySelector('.rovy-btn__img');
  if (s === 'talk') {
    let f = 0;
    talkTimer = setInterval(() => { img.style.backgroundPosition = (f++ % 2 ? '0%' : '100%') + ' 50%'; }, 120);
  } else if (img) {
    img.style.backgroundPosition = '';
  }
  if (panel && window.__set) window.__set({ listen: s === 'listen' ? 1 : 0, amp: s === 'talk' ? 1 : 0 });
}

function blinkLoop() {
  clearTimeout(blinkTimer);
  const wait = 3200 + Math.random() * 3800;
  blinkTimer = setTimeout(() => {
    if (state === 'idle' && btn) {
      const img = btn.querySelector('.rovy-btn__img');
      img.style.backgroundPosition = '50% 50%';
      setTimeout(() => { if (state === 'idle') img.style.backgroundPosition = ''; }, 130);
    }
    blinkLoop();
  }, wait);
}

function buildButton() {
  btn = el('button', 'rovy-btn');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'روفي');
  const im = el('span', 'rovy-btn__img');
  btn.appendChild(im);
  const pre = new Image();
  pre.onload = () => im.classList.add('is-ready');
  pre.src = new URL('./rovy-sprite.webp', BASE).href;
  btn.addEventListener('click', () => (panel ? close() : open()));
  document.body.appendChild(btn);
  blinkLoop();
}

function buildPanel() {
  panel = el('section', 'rovy-panel');
  panel.setAttribute('role', 'dialog');
  const head = el('div', 'rovy-panel__head');
  head.appendChild(el('span', 'rovy-panel__title', 'روفي'));
  const tg = el('button', 'rovy-mode', 'سؤال');
  tg.type = 'button';
  tg.addEventListener('click', () => {
    CFG.mode = CFG.mode === 'parse' ? 'ask' : 'parse';
    tg.textContent = CFG.mode === 'parse' ? 'أمر' : 'سؤال';
  });
  head.appendChild(tg);
  const x = el('button', 'rovy-panel__x', '×');
  x.type = 'button'; x.setAttribute('aria-label', 'إغلاق');
  x.addEventListener('click', close);
  head.appendChild(x);
  canvasHost = el('div', 'rovy-panel__stage');
  chat = el('div', 'rovy-panel__chat');
  chat.appendChild(el('div', 'rovy-b rov', 'أنا روفي. اسألني عن أي حاجة في روفيكس.'));
  const bar = el('div', 'rovy-panel__bar');
  const mic = el('button', 'rovy-panel__mic', '🎙'); mic.type = 'button';
  mic.addEventListener('click', () => {
    const on = mic.classList.toggle('on');
    setState(on ? 'listen' : 'idle');
  });
  const q = el('input', 'rovy-panel__q'); q.placeholder = 'اكتب سؤالك…';
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !q.value.trim()) return;
    const t = q.value.trim(); q.value = '';
    say(t, 'me');
    setState('think');
    ask(t);
      ask(t);
  });
  bar.append(mic, q);
  panel.append(head, canvasHost, chat, bar);
  document.body.appendChild(panel);
  loadViewer();
}

async function loadViewer() {
  const cv = document.createElement('canvas'); cv.id = 'cv';
  canvasHost.appendChild(cv);
  try {
    await import(new URL('./viewer.js?v=' + Date.now(), BASE).href);
    if (window.__setAngle) window.__setAngle('front');
  } catch (e) { canvasHost.dataset.error = String(e); }
}

function open() {
  if (!btn) buildButton();
  if (!panel) buildPanel();
  btn.classList.add('is-open');
}
function close() {
  if (window.__stop) window.__stop();
  if (panel) panel.remove();
  panel = chat = canvasHost = null;
  if (btn) btn.classList.remove('is-open');
}
const AR = {
  payment: 'سداد', receipt: 'تحصيل', statement: 'كشف حساب', cheque: 'شيك', transfer: 'تحويل',
  out: 'صرف', in: 'تحصيل', inward: 'وارد', outward: 'صادر', none: 'بدون'
};
const ar = (v) => (v == null ? null : (AR[String(v)] || v));

function fieldLabels(res) {
  const out = [];
  const add = (label, v) => { if (v !== null && v !== undefined && v !== '') out.push(label + ': ' + v); };
  add('النوع', ar(res.intent || res.kind));
  add('المبلغ', res.amount == null ? null : res.amount);
  add('العملة', res.currency);
  add('التاريخ', res.date);
  add('الاتجاه', ar(res.direction));
  add('الشيك', res.cheque_no);
  add('البيان', res.description);
  if (res.supplier && res.supplier.name) add('الطرف', res.supplier.name);
  if (res.bank && res.bank.name) add('البنك', res.bank.name);
  return out;
}

async function ask(text, force) {
  const url = (force || CFG.mode) === 'parse' ? CFG.parseUrl : CFG.askUrl;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), CFG.timeout);
  let ok = false, payload = null, errText = '';
  try {
    const ctx = CFG.getContext() || {};
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (CFG.getToken() || '') },
      body: JSON.stringify({ text: text, today: ctx.today, suppliers: ctx.suppliers || [], banks: ctx.banks || [] }),
      signal: ctl.signal
    });
    payload = await r.json().catch(() => null);
    if (!r.ok || !payload || !payload.ok) errText = (payload && (payload.error || payload.detail)) || ('HTTP ' + r.status);
    else ok = true;
  } catch (e) {
    errText = e && e.name === 'AbortError' ? 'timeout' : 'network';
  } finally { clearTimeout(timer); }

  if (!ok) { failed(errText); return; }
  const reply = payload.needs_clarification ? payload.question : (payload.reply || payload.answer || '');
  if (!reply) { failed('shape'); return; }
  const warn = payload.grounded === false;
  say(String(reply), 'rov', warn ? 'warn' : null);
  const raw = payload.result || payload.raw;
  if (raw) details(raw);
  setState('idle');
}

function details(raw) {
  if (!chat) return;
  const wrap = el('div', 'rovy-det');
  const b = el('button', 'rovy-det__t', 'التفاصيل');
  b.type = 'button';
  const pre = el('pre', 'rovy-det__p', JSON.stringify(raw, null, 1));
  pre.hidden = true;
  b.addEventListener('click', () => { pre.hidden = !pre.hidden; });
  wrap.append(b, pre);
  chat.appendChild(wrap);
  chat.scrollTop = chat.scrollHeight;
}

function failed(reason) {
  setState('idle');
  if (!chat) return;
  const box = el('div', 'rovy-b rov rovy-b--err');
  box.appendChild(el('div', null, 'مش قادر أوصل دلوقتي.'));
  const again = el('button', 'rovy-retry', 'إعادة المحاولة');
  again.type = 'button';
  again.addEventListener('click', () => {
    const last = chat.querySelector('.rovy-b.me:last-of-type');
    const q = last ? last.textContent : '';
    box.remove();
    if (q) { setState('think'); ask(q); }
  });
  box.appendChild(again);
  chat.appendChild(box);
  chat.scrollTop = chat.scrollHeight;
}

function say(text, who, kind) {
  if (!chat) return;
  const b = el('div', 'rovy-b ' + (who || 'rov') + (kind === 'warn' ? ' rovy-b--warn' : ''));
  if (kind === 'warn') b.appendChild(el('span', 'rovy-warn-i', '⚠ '));
  b.appendChild(document.createTextNode(text));
  chat.appendChild(b);
  chat.scrollTop = chat.scrollHeight;
}
function hide() { localStorage.setItem(LS, '1'); if (btn) btn.style.display = 'none'; close(); }
function show() { localStorage.removeItem(LS); if (!btn) buildButton(); else btn.style.display = ''; }

function mount(opts) {
  const o = opts || {};
  if (localStorage.getItem(LS) === '1') return { hidden: true, show };
  if (btn) return api;
  buildButton();
  if (o.open) open();
  return api;
}

const api = {
  mount, open, close, hide, show, setState, say,
  configure: (o) => { Object.assign(CFG, o || {}); return api; },
  command: (t) => { if (t) { say(t, 'me'); setState('think'); ask(t, 'parse'); } },
  ask: (t) => { if (t) { say(t, 'me'); setState('think'); ask(t); } },
  get state() { return state; }
};
export default api;
window.RovyCompanion = api;
