const BASE = new URL('./', import.meta.url);
const LS = 'rovy.hidden';
const SB = 'https://wqlqzyrqgqbjpwgwmono.supabase.co/functions/v1/';
const NAV_VERBS = ['افتح','روح','وريني','وديني','اعرض','اذهب','خدني','انتقل','فيني'];
const CFG = {
screens: null,
navigate: (url) => { location.href = url; },
base: null,
tenant: '',
urlFor: (s) => {
const f = String(s.file || '').replace(/^\/+/, '');
const root = CFG.base ? new URL(CFG.base, location.href) : new URL('./', location.href);
const u = new URL(f, root);
const b = new URLSearchParams(location.search).get('b');
if (b) u.searchParams.set('b', b);
return u.href;
},
goBack: () => history.back(),
askUrl: SB + 'assistant-ask',
voiceUrl: SB + 'assistant-voice',
voiceMode: 'multipart',
render: '2d',
parseUrl: SB + 'assistant-parse',
mode: 'ask',
timeout: 20000,
getToken: function () {
try {
const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x));
if (k) { const v = JSON.parse(localStorage.getItem(k) || '{}'); return v.access_token || (v.currentSession && v.currentSession.access_token) || ''; }
const ns = localStorage.getItem('nizam_session');
if (ns) { const v = JSON.parse(ns); if (v && v.token) return v.token; }
const s = localStorage.getItem('rovex_session');
if (s) return JSON.parse(s).token || '';
} catch (e) {}
return '';
},
getContext: function () { return { today: new Date().toISOString().slice(0, 10), suppliers: [], banks: [] }; }
};
let btn, panel, chat, canvasHost, state = 'idle';
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function setState(s) {
state = s;
if (!btn) return;
btn.classList.toggle('is-listen', s === 'listen');
btn.classList.toggle('is-talk', s === 'talk');
btn.classList.toggle('is-think', s === 'think');
if (canvasHost) {
canvasHost.classList.toggle('is-listen', s === 'listen');
canvasHost.classList.toggle('is-talk', s === 'talk' || s === 'think');
}
if (panel && window.__set) window.__set({ listen: s === 'listen' ? 1 : 0, amp: s === 'talk' ? 1 : (s === 'think' ? 0.32 : 0) });
}
function autoHide() {
let queued = false;
const run = () => {
queued = false;
if (!btn) return;
let dlg = null;
const cands = document.querySelectorAll('dialog[open], .modal, [role="dialog"], [aria-modal="true"]');
for (let i = 0; i < cands.length; i++) {
const e = cands[i];
if (e.closest && e.closest('.rovy-panel')) continue;
const r = e.getBoundingClientRect();
if (r.width > 0 && r.height > 0) { dlg = e; break; }
}
if (!dlg && document.body.classList.contains('modal-open')) dlg = document.body;
const ae = document.activeElement;
const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !ae.closest('.rovy-panel');
const vv = window.visualViewport;
const kb = vv && vv.height < window.innerHeight * 0.75;
const bar = document.querySelector('[data-rovy-bar], .bottom-bar, .tabbar, nav.fixed');
btn.classList.toggle('is-hidden', !!(dlg || typing || kb || bar));
};
const check = () => { if (queued) return; queued = true; setTimeout(run, 16); };
['focusin', 'focusout', 'resize', 'scroll'].forEach((e) => window.addEventListener(e, check, { passive: true }));
if (window.visualViewport) window.visualViewport.addEventListener('resize', check);
new MutationObserver(check).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'hidden'] });
setInterval(check, 500);
check();
}
let scrollT = null;
function watchScroll() {
window.addEventListener('scroll', () => {
if (!btn) return;
btn.classList.add('is-scrolling');
clearTimeout(scrollT);
scrollT = setTimeout(() => btn.classList.remove('is-scrolling'), 800);
}, { passive: true, capture: true });
}
const POS_KEY = 'rovy.pos';
function clampPos(x, y) {
const w = window.innerWidth, h = window.innerHeight, s = btn.offsetWidth || 96, m = 8;
return { x: Math.max(m, Math.min(w - s - m, x)), y: Math.max(m, Math.min(h - s - m, y)) };
}
function place(x, y, persist) {
const p = clampPos(x, y);
btn.style.left = p.x + 'px'; btn.style.top = p.y + 'px';
btn.style.right = 'auto'; btn.style.bottom = 'auto';
if (persist) {
try { localStorage.setItem(POS_KEY, JSON.stringify({ x: p.x / window.innerWidth, y: p.y / window.innerHeight })); } catch (e) {}
}
if (panel) layoutPanel();
}
function layoutPanel() {
if (!panel) return;
const vw = window.innerWidth, vh = window.innerHeight, m = 8;
panel.style.right = 'auto';
panel.style.bottom = 'auto';
if (vw < 500) {
const h = Math.min(Math.round(vh * 0.78), vh - 2 * m);
panel.classList.add('is-sheet');
panel.style.width = (vw - 2 * m) + 'px';
panel.style.height = h + 'px';
panel.style.left = m + 'px';
panel.style.top = (vh - h - m) + 'px';
return;
}
panel.classList.remove('is-sheet');
const w = Math.min(vw >= 1000 ? 420 : vw >= 700 ? 380 : 360, vw - 2 * m);
const h = Math.min(Math.round(vh * 0.6), vh - 2 * m);
panel.style.width = w + 'px';
panel.style.height = h + 'px';
const br = btn.getBoundingClientRect();
let left = br.left + br.width - w;
if (left < m) left = br.left;
left = Math.min(Math.max(m, left), vw - w - m);
let top = br.top - h - 10;
if (top < m) top = br.bottom + 10;
top = Math.min(Math.max(m, top), vh - h - m);
panel.style.left = left + 'px';
panel.style.top = top + 'px';
}
function dockPos() {
if (!btn) return;
const s = btn.offsetWidth || 80, vw = window.innerWidth, vh = window.innerHeight;
let x = 12, y = vh - s - 8;
for (const e of document.body.children) {
if (e === btn || e.contains(btn)) continue;
const c = getComputedStyle(e), q = e.getBoundingClientRect();
if (c.position === 'fixed' && q.width > vw * 0.8 && q.height > 0 && q.height < 120 && q.bottom > vh - 4) y = Math.min(y, q.top - s - 8);
}
place(x, y, false);
}
function restorePos() {
let p = null;
try { p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) {}
if (!p) return;
place(p.x * window.innerWidth, p.y * window.innerHeight, false);
}
let moved = false;
function makeDraggable() {
let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
btn.addEventListener('pointerdown', (e) => {
try { e.preventDefault(); } catch (err) {}
const r = btn.getBoundingClientRect();
dragging = true; moved = false; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
try { btn.setPointerCapture(e.pointerId); } catch (err) {}
btn.classList.add('is-drag');
});
btn.addEventListener('pointermove', (e) => {
if (!dragging) return;
try { e.preventDefault(); } catch (err) {}
const dx = e.clientX - sx, dy = e.clientY - sy;
if (!moved && Math.abs(dx) + Math.abs(dy) > 6) moved = true;
if (moved) place(ox + dx, oy + dy, false);
});
const end = () => {
if (!dragging) return;
dragging = false;
btn.classList.remove('is-drag');
if (moved) { const r = btn.getBoundingClientRect(); place(r.left, r.top, true); }
};
btn.addEventListener('pointerup', end);
btn.addEventListener('pointercancel', end);
window.addEventListener('resize', () => { let p = null; try { p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) {} if (p) place(p.x * window.innerWidth, p.y * window.innerHeight, false); else dockPos(); });
}
/* mic state lives at module scope: micStart/micStop (module level) must reach it */
let micStateEl = null;
let micCntEl = null;
let micPermState = 'unknown';
function setMicState(t, bad) {
if (!micStateEl) return;
micStateEl.textContent = t || '';
micStateEl.classList.toggle('bad', !!bad);
}
function micPermWatch() {
try {
if (!navigator.permissions || !navigator.permissions.query) return;
navigator.permissions.query({ name: 'microphone' }).then(function (p) {
micPermState = p.state;
dlog('perm ' + p.state);
if (p.state === 'denied') setMicState('\u0627\u0644\u0645\u0627\u064a\u0643 \u0645\u0631\u0641\u0648\u0636 \u2014 \u0627\u0641\u062a\u062d \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u0622\u064a\u0641\u0648\u0646 \u203a ROVEX \u203a \u0627\u0644\u0645\u0627\u064a\u0643\u0631\u0648\u0641\u0648\u0646', true);
p.onchange = function () { micPermState = p.state; dlog('perm->' + p.state); if (p.state !== 'denied' && micPhase === 'err') setMicState(''); };
}).catch(function () {});
} catch (e) {}
}
let tapGuard = 0;

function buildButton() {
btn = el('button', 'rovy-btn');
btn.type = 'button';
btn.setAttribute('aria-label', 'ROVY');
const im = el('span', 'rovy-btn__img');
btn.appendChild(im);
const pre = new Image();
pre.onload = () => im.classList.add('is-ready');
pre.src = new URL('./rovy-rovy.webp', BASE).href;
btn.addEventListener('click', (e) => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); return; } if (panel) close(); else open(); });
document.body.appendChild(btn);
if (!restorePos()) dockPos();
makeDraggable();
autoHide();
watchScroll();
}
function buildPanel() {
panel = el('section', 'rovy-panel');
panel.setAttribute('role', 'dialog');
const head = el('div', 'rovy-panel__head');
head.appendChild(el('span', 'rovy-panel__title', 'ROVY'));
const tg = el('button', 'rovy-mode', 'سؤال');
tg.type = 'button';
tg.addEventListener('click', () => {
CFG.mode = CFG.mode === 'parse' ? 'ask' : 'parse';
tg.textContent = CFG.mode === 'parse' ? 'أمر' : 'سؤال';
});
head.appendChild(tg);
const tts = el('button', 'rovy-panel__tts' + (ttsOn ? '' : ' is-off'), '\ud83d\udd0a');
tts.type = 'button';
tts.setAttribute('aria-pressed', ttsOn ? 'true' : 'false');
tts.setAttribute('aria-label', '\u0627\u0644\u0635\u0648\u062a');
tts.addEventListener('click', () => {
ttsOn = !ttsOn;
ttsSave();
tts.classList.toggle('is-off', !ttsOn);
tts.setAttribute('aria-pressed', ttsOn ? 'true' : 'false');
if (!ttsOn && window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
});
head.appendChild(tts);
const x = el('button', 'rovy-panel__x', '×');
x.type = 'button'; x.setAttribute('aria-label', 'إغلاق');
x.addEventListener('click', close);
head.appendChild(x);
canvasHost = el('div', 'rovy-panel__stage');
chat = el('div', 'rovy-panel__chat');
chat.addEventListener('scroll', () => chat.classList.toggle('is-sc', chat.scrollTop > 4), { passive: true });
renderMem();
const bar = el('div', 'rovy-panel__bar');
const mic = el('button', 'rovy-panel__mic', '\ud83c\udf99'); mic.type = 'button';
micEl = mic;
mic.setAttribute('aria-label', '\u062a\u0633\u062c\u064a\u0644 \u0635\u0648\u062a\u064a');
/* mic: one gesture (pointerup), no VAD, no AudioContext, fixed-size button, explicit state machine */
micStateEl = el('div', 'rovy-mstate', '');
micCntEl = el('span', 'rovy-mcnt', '');
function micToggle() {
tapGuard = Date.now();
dlog('tap phase=' + micPhase + ' perm=' + micPermState);
if (micPhase === 'rec' && rec) { micStop(); return; }
if (micPhase === 'send') { setMicState('\u0628\u064a\u0628\u0639\u062a \u0627\u0644\u0644\u064a \u0633\u062c\u0651\u0644\u062a\u0647 \u2014 \u0627\u0633\u062a\u0646\u0649 \u0644\u062d\u0637\u0629'); return; }
if (micPermState === 'denied') {
setMicState('\u0627\u0644\u0645\u0627\u064a\u0643 \u0645\u0631\u0641\u0648\u0636 \u2014 \u0627\u0641\u062a\u062d \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u0622\u064a\u0641\u0648\u0646 \u203a ROVEX \u203a \u0627\u0644\u0645\u0627\u064a\u0643\u0631\u0648\u0641\u0648\u0646', true);
micPhase = 'err'; return;
}
micPhase = 'idle'; micStart();
}
mic.addEventListener('pointerdown', (e) => {
try { e.preventDefault(); e.stopPropagation(); } catch (err) {}
try { ttsUnlock(); micToggle(); }
catch (err) { dlog('tap FAILED ' + ((err && (err.name + ': ' + err.message)) || err)); setMicState('\u062d\u0635\u0644\u062a \u0645\u0634\u0643\u0644\u0629 \u062c\u0648\u0651\u0629 \u0627\u0644\u0645\u0627\u064a\u0643 \u2014 \u0627\u0642\u0641\u0644 \u0627\u0644\u0635\u0641\u062d\u0629 \u0648\u0627\u0641\u062a\u062d\u0647\u0627', true); }
}, { passive: false });
mic.addEventListener('click', (e) => {
try { e.preventDefault(); } catch (err) {}
if (Date.now() - tapGuard < 600) return;
micToggle();
});
const q = el('input', 'rovy-panel__q'); q.placeholder = 'اكتب سؤالك…';
q.addEventListener('keydown', (e) => {
if (e.key !== 'Enter' || !q.value.trim()) return;
const t = q.value.trim(); q.value = '';
handle(t);
});
const typeHint = el('div', 'rovy-typehint', '\u0627\u0636\u063a\u0637 \u0648\u0627\u062a\u0643\u0644\u0645 \u2014 \u0623\u0648 \u0627\u0643\u062a\u0628');
bar.append(mic, micCntEl, q);
const barWrap = el('div', 'rovy-barwrap');
barWrap.appendChild(typeHint);
diagEl = el('div', 'rovy-diag');
diagEl.hidden = true;
diagTxt = el('pre', 'rovy-diagtext', '');
const diagCopy = el('button', 'rovy-diagcopy', '\u0646\u0633\u062e \u0627\u0644\u0633\u062c\u0644'); diagCopy.type = 'button';
diagCopy.addEventListener('pointerup', (e) => { try { e.preventDefault(); } catch (err) {} copyDiag(); diagCopy.textContent = '\u0627\u062a\u0646\u0633\u062e'; });
diagEl.appendChild(diagTxt);
diagEl.appendChild(diagCopy);
panel.append(head, canvasHost, chat, micStateEl, diagEl, bar, barWrap);
document.body.appendChild(panel);
loadViewer();
}
async function loadViewer() {
if (CFG.render !== '3d') {
canvasHost.classList.add('is-2d');
canvasHost.appendChild(el('div', 'rovy-face'));
return;
}
const cv = document.createElement('canvas'); cv.id = 'cv';
canvasHost.appendChild(cv);
window.__ROVY_ZOOM = canvasHost.offsetHeight < 130 ? 1.3 : 1.16;
try {
await import(new URL('./viewer.js?v=' + Date.now(), BASE).href);
const fix = () => window.dispatchEvent(new Event('resize'));
fix();
micPermWatch();
setTimeout(fix, 120);
if (window.ResizeObserver) new ResizeObserver(fix).observe(canvasHost);
else setTimeout(fix, 400);
if (window.__setAngle) window.__setAngle('front');
} catch (e) { canvasHost.dataset.error = String(e); }
}
let rec = null, chunks = [], stream = null, tick = null, micEl = null, diagEl = null, diagTxt = null, diagTimer = null, recStart = 0;
function micOK() { return !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
const DLOG = [];
function dlog(line) {
const ts = new Date().toISOString().slice(11, 19);
DLOG.push(ts + ' ' + line);
if (DLOG.length > 60) DLOG.shift();
if (diagEl) { diagTxt.textContent = DLOG.join('\n'); diagEl.hidden = false; }
try { console.log('[rovy]', line); } catch (e) {}
}
function diag(t, keep) { dlog(String(t == null ? '' : t)); }
function copyDiag() {
const txt = DLOG.join('\n');
try { navigator.clipboard.writeText(txt); } catch (e) {}
return txt;
}
function micErr(e) {
const n = (e && (e.name || (e.error && e.error.name))) || 'Unknown';
const map = {
NotAllowedError: '\u0627\u0633\u0645\u062d \u0628\u0627\u0644\u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646 \u0645\u0646 \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0622\u064a\u0641\u0648\u0646',
SecurityError: '\u0627\u0633\u0645\u062d \u0628\u0627\u0644\u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646 \u0645\u0646 \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0622\u064a\u0641\u0648\u0646',
NotFoundError: '\u0645\u0641\u064a\u0634 \u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646',
NotReadableError: '\u0627\u0644\u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646 \u0645\u0634\u063a\u0648\u0644',
AbortError: '\u0627\u0644\u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646 \u0645\u0634\u063a\u0648\u0644',
NotSupportedError: '\u0627\u0644\u0645\u062a\u0635\u0641\u062d \u062f\u0647 \u0645\u0634 \u0628\u064a\u0633\u062c\u0644 \u0635\u0648\u062a',
OverconstrainedError: '\u0645\u0641\u064a\u0634 \u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646'
};
say(map[n] || ('\u062d\u0635\u0644\u062a \u0645\u0634\u0643\u0644\u0629: ' + n), 'rov', 'warn');
diag('mic: error ' + n);
setState('idle');
}
function pickMime() {
const list = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
for (let i = 0; i < list.length; i++) {
try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
}
return '';
}
async function sendVoice(blob) {
try { await sendVoiceCore(blob); }
finally { micPhase = 'idle'; setMicState(''); if (micEl) micEl.classList.remove('on'); }
}
async function sendVoiceCore(blob) {
const my = ++reqId;
setState('think');
showTyping();
const meta = JSON.stringify({ history: mem.slice(-6).map((m) => ({ role: m.role, text: m.text })), screen: (location.pathname.split('/').pop() || '').replace(/\.html$/, ''), company: CFG.tenant || '' });
let ok = false, payload = null, errText = '';
try {
const tk = CFG.getToken() || '';
if (!tk) dlog('NO TOKEN \u2014 \u0627\u0644\u062c\u0644\u0633\u0629 \u0645\u0634 \u0645\u0642\u0631\u0648\u0629');
const h = { Authorization: 'Bearer ' + tk };
let body;
if (CFG.voiceMode === 'base64') {
const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(blob); });
h['Content-Type'] = 'application/json';
body = JSON.stringify({ audio: b64, mime: blob.type, meta: meta });
} else {
body = new FormData();
body.append('audio', blob, 'voice.' + (blob.type.indexOf('mp4') >= 0 ? 'm4a' : 'webm'));
body.append('meta', meta);
}
diag('mic: ' + (blob.type || '?') + ' \u00b7 ' + Math.max(1, Math.round(blob.size / 1024)) + 'KB');
const ctl = new AbortController();
const t0 = Date.now();
const slow = setTimeout(() => { if (micPhase === 'send') setMicState('\u0628\u062c\u0647\u0632 \u0627\u0644\u0631\u062f\u2026'); }, 3000);
const timer = setTimeout(() => ctl.abort(), 25000);
let r;
try {
r = await fetch(CFG.voiceUrl, { method: 'POST', headers: h, body: body, signal: ctl.signal });
} catch (eUp) {
clearTimeout(timer);
dlog('voice POST ' + (Date.now() - t0) + 'ms ' + (eUp && eUp.name === 'AbortError' ? 'timeout(25s)' : 'network ' + (eUp && eUp.message)));
setMicState('\u0627\u0644\u0625\u0631\u0633\u0627\u0644 \u0627\u062a\u0623\u062e\u0631 \u2014 \u062c\u0631\u0651\u0628 \u062a\u0627\u0646\u064a');
micPhase = 'err'; setState('idle'); hideTyping(); return;
} finally { clearTimeout(timer); clearTimeout(slow); }
const raw = await r.text().catch(() => '');
payload = null; try { payload = JSON.parse(raw); } catch (e) {}
dlog('voice POST ' + (Date.now() - t0) + 'ms HTTP ' + r.status + ' ' + raw.slice(0, 200).replace(/\s+/g, ' '));
try {
if (payload) {
const tm = payload.timings || {};
dlog('voice diag rid=' + (payload.rid || '-') + ' bytes=' + (payload.audio_bytes || '-') + ' mime=' + (payload.mime || '-') + ' ms=' + (payload.ms || (Date.now() - t0)) + ' tr=' + (tm.transcribe_ms != null ? tm.transcribe_ms : '-') + ' ask=' + (tm.ask_ms != null ? tm.ask_ms : '-'));
if (payload.code) dlog('voice code=' + payload.code);
}
} catch (e) {}
ok = !!(r.ok && payload && payload.ok);
if (!ok) errText = (payload && (payload.error || payload.detail)) || ('HTTP ' + r.status);
} catch (e) { errText = e && e.name === 'AbortError' ? 'timeout' : 'network'; }
if (my !== reqId) return;
hideTyping();
if (!ok) {
const CODE_MSG = {
unauthorized: '\u0627\u0644\u062c\u0644\u0633\u0629 \u0627\u0646\u062a\u0647\u062a \u2014 \u0633\u062c\u0651\u0644 \u062f\u062e\u0648\u0644 \u062a\u0627\u0646\u064a',
empty_audio: '\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0637\u0644\u0639 \u0641\u0627\u0636\u064a',
transcribe_failed: '\u0645\u0633\u0645\u0639\u062a\u0634\u060c \u062c\u0631\u0651\u0628 \u062a\u0627\u0646\u064a',
unsupported_audio_type: '\u0646\u0648\u0639 \u0627\u0644\u0635\u0648\u062a \u0645\u0634 \u0645\u062f\u0639\u0648\u0645'
};
const code = payload && payload.code;
const shown = (code === 'voice_paused' && payload && payload.error) ? String(payload.error) : CODE_MSG[code] || (r.status >= 500 ? '\u062d\u0635\u0644\u062a \u0645\u0634\u0643\u0644\u0629 \u0641\u064a \u0627\u0644\u0633\u064a\u0631\u0641\u0631' : ('\u0645\u0634 \u0642\u0627\u062f\u0631 \u0623\u0648\u0635\u0644 (' + String(errText || '').slice(0, 20) + ')'));
setMicState(shown);
micPhase = 'err'; setState('idle'); failed(shown); return;
}
setMicState('\u0628\u064a\u0641\u0643\u0631\u2026');
const heard = payload.transcript || payload.text || '';
if (heard) say(String(heard), 'me');
const rep = payload.report || (payload.kind === 'report' ? payload : null);
if (rep) { report(rep); if (payload.reply || payload.question) speakReply(payload.reply || payload.question); setState('idle'); return; }
const ent = payload.entry || (payload.kind === 'entry' ? payload : null);
if (ent) { entryCard(ent); if (payload.reply || payload.question) speakReply(payload.reply || payload.question); setState('idle'); return; }
const txt = payload.needs_clarification ? payload.question : (payload.reply || payload.answer || payload.text || payload.question || '');
const spoken = String(txt || '\u0645\u0634 \u0641\u0627\u0647\u0645 \u0627\u0644\u0637\u0644\u0628 \u062f\u0647 \u2014 \u062c\u0631\u0628 \u0635\u064a\u063a\u0629 \u062a\u0627\u0646\u064a\u0629.');
say(spoken, 'rov', payload.grounded === false ? 'warn' : null);
speakReply(spoken);
setState('idle');
}
let micPhase = 'idle';
function withTimeout(p, ms, label) {
return Promise.race([p, new Promise((_, rej) => setTimeout(() => { const e = new Error('timeout:' + label); e.name = 'timeout:' + label; rej(e); }, ms))]);
}
let micGen = 0;
async function micStart() {
const gen = ++micGen;
dlog('mic: start');
const _mr = !!window.MediaRecorder, _md = !!navigator.mediaDevices, _gum = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
dlog('mic: caps MediaRecorder=' + _mr + ' mediaDevices=' + _md + ' getUserMedia=' + _gum);
if (!micOK()) {
dlog('mic: unsupported \u2014 no recorder on this browser');
setMicState(window.navigator.standalone ? '\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0645\u0634 \u0645\u062a\u0627\u062d \u062c\u0648\u0651\u0629 \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u2014 \u0627\u0641\u062a\u062d ROVEX \u0645\u0646 Safari' : '\u0627\u0644\u0645\u062a\u0635\u0641\u062d \u062f\u0647 \u0645\u0634 \u0628\u064a\u0633\u062c\u0644 \u0635\u0648\u062a', true);
micPhase = 'err'; return;
}
setMicState('\u0628\u064a\u0641\u062a\u062d \u0627\u0644\u0645\u064a\u0643\u0631\u0648\u0641\u0648\u0646\u2026');
let st = null;
dlog('mic: requesting');
try { st = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 10000, 'gum'); }
catch (e) {
if (gen !== micGen) { dlog('mic: stale attempt ignored'); return; }
const nm = (e && (e.name || e.message)) || 'unknown';
dlog('mic: error ' + nm);
setMicState(nm === 'timeout:gum' ? '\u0627\u0644\u0645\u0627\u064a\u0643 \u0645\u0634 \u0631\u0627\u0636\u064a \u064a\u0641\u062a\u062d \u2014 \u0627\u0642\u0641\u0644 \u0627\u0644\u0635\u0641\u062d\u0629 \u0648\u0627\u0641\u062a\u062d\u0647\u0627 \u062a\u0627\u0646\u064a' : (nm === 'NotAllowedError' ? '\u0627\u0644\u0645\u0627\u064a\u0643 \u0645\u0631\u0641\u0648\u0636 \u2014 \u0627\u0641\u062a\u062d \u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0627\u0644\u0622\u064a\u0641\u0648\u0646 \u203a ROVEX \u203a \u0627\u0644\u0645\u0627\u064a\u0643\u0631\u0648\u0641\u0648\u0646' : (nm === 'NotFoundError' ? '\u0645\u0641\u064a\u0634 \u0645\u0627\u064a\u0643' : '\u0645\u0634 \u0645\u0633\u0645\u0648\u062d \u0628\u0627\u0644\u0645\u0627\u064a\u0643 \u2014 ' + nm)), true);
micPhase = 'err'; return;
}
dlog('mic: granted tracks=' + ((st.getAudioTracks && st.getAudioTracks().length) || 0));
const mime = pickMime();
dlog('mic: mime ' + (mime || 'none'));
if (!mime) { try { st.getTracks().forEach((t) => t.stop()); } catch (e) {} setMicState('\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0645\u0634 \u0645\u062f\u0639\u0648\u0645', true); micPhase = 'err'; return; }
chunks = [];
try { rec = new MediaRecorder(st, { mimeType: mime }); }
catch (e) {
dlog('rec ctor ' + e); try { st.getTracks().forEach((t) => t.stop()); } catch (e2) {}
setMicState('\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0645\u0634 \u0645\u062f\u0639\u0648\u0645', true); micPhase = 'err'; return;
}
stream = st;
rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
rec.onerror = (e) => { dlog('rec error ' + ((e && e.error && e.error.name) || 'x')); micStop(); };
rec.onstop = () => {
try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
stream = null;
const size = chunks.reduce((n, c) => n + (c.size || 0), 0);
const type = (chunks[0] && chunks[0].type) || mime;
dlog('rec stop ' + type + ' ' + Math.round(size / 1024) + 'KB');
if (!size) { setMicState('\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0637\u0644\u0639 \u0641\u0627\u0636\u064a \u2014 \u062c\u0631\u0651\u0628 \u062a\u0627\u0646\u064a', true); micPhase = 'idle'; return; }
sendVoice(new Blob(chunks, { type: type }));
};
try { rec.start(); } catch (e) { dlog('recorder: start FAILED ' + e); setMicState('\u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0645\u0634 \u0645\u062f\u0639\u0648\u0645', true); micPhase = 'err'; return; }
recStart = Date.now();
micPhase = 'rec';
dlog('recorder: start ' + mime);
setMicState('\u0628\u064a\u0633\u0645\u0639\u2026');
micEl.classList.add('on');
tick = setInterval(() => {
const sec = Math.floor((Date.now() - recStart) / 1000);
if (micCntEl) micCntEl.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + ' / 0:30';
if (sec >= 30) { dlog('cap 30s auto-send'); micStop(); }
}, 250);
}
function micStop() {
clearInterval(tick); tick = null;
if (micCntEl) micCntEl.textContent = '';
if (micEl) micEl.classList.remove('on');
if (!rec) { micPhase = 'idle'; return; }
micPhase = 'send';
setMicState('\u0628\u064a\u0628\u0639\u062a\u2026');
try { rec.stop(); } catch (e) { dlog('stop fail ' + e); micPhase = 'idle'; }
rec = null;
}
function open() {
if (!btn) buildButton();
if (!panel) buildPanel();
layoutPanel();
btn.classList.add('is-open');
}
function close() {
if (window.__stop) window.__stop();
clearTimeout(slowT);
typing = null; lastReply = null; lastReplyText = ''; lastRep = null; lastRepT = '';
if (panel) panel.remove();
panel = chat = canvasHost = null;
if (btn) btn.classList.remove('is-open');
}
let reqId = 0;
async function ask(text, force) {
const my = ++reqId;
setState('think');
showTyping();
const url = (force || CFG.mode) === 'parse' ? CFG.parseUrl : CFG.askUrl;
const ctl = new AbortController();
const tA = Date.now();
const timer = setTimeout(() => ctl.abort(), CFG.timeout);
let ok = false, payload = null, errText = '';
try {
const ctx = CFG.getContext() || {};
const r = await fetch(url, {
method: 'POST',
headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (CFG.getToken() || '') },
body: JSON.stringify({ text: text, question: text, today: ctx.today, suppliers: ctx.suppliers || [], banks: ctx.banks || [], history: mem.slice(-6).map((m) => ({ role: m.role, text: m.text })), screen: (location.pathname.split('/').pop() || '').replace(/\.html$/, '') }),
signal: ctl.signal
});
payload = await r.json().catch(() => null);
dlog('ask POST ' + (Date.now() - tA) + 'ms HTTP ' + r.status + ' ' + JSON.stringify(payload || {}).slice(0, 200));
if (!r.ok || !payload || !payload.ok) errText = r.status >= 500 ? '\u062d\u0635\u0644\u062a \u0645\u0634\u0643\u0644\u0629 \u0641\u064a \u0627\u0644\u0633\u064a\u0631\u0641\u0631' : ((payload && (payload.error || payload.detail)) || ('HTTP ' + r.status));
else ok = true;
} catch (e) {
errText = e && e.name === 'AbortError' ? 'timeout' : 'network';
} finally { clearTimeout(timer); }
if (my !== reqId) return;
hideTyping();
if (!ok) { failed(errText); return; }
const rep = payload.report || (payload.kind === 'report' ? payload : null);
if (rep) { report(rep); setState('idle'); return; }
const ent = payload.entry || (payload.kind === 'entry' ? payload : null);
if (ent) { entryCard(ent); setState('idle'); return; }
const reply = payload.needs_clarification ? payload.question : (payload.reply || payload.answer || '');
if (!reply) { failed('shape'); return; }
const warn = payload.grounded === false;
say(String(reply), 'rov', warn ? 'warn' : null);
setState('idle');
}
const SCREENS=[
['dashboard.html','لوحة الإدارة|الرئيسية|الداشبورد'],
['position.html','الموقف المالي|مركز الشركة'],
['customers-dashboard.html','داشبورد العملاء|بيانات العملاء'],
['customers.html','العملاء|كل العملاء|دليل العملاء|قائمة العملاء'],
['statement.html','كشف حساب عميل|كشف حساب|حساب العميل'],
['customer-360.html','ملف العميل|كل حاجة عن العميل'],
['invoices.html','الفواتير|فواتير العملاء|المبيعات'],
['collections.html','التحصيل|تحصيل|مدفوعات العملاء'],
['weekly-overdue.html','تقرير المتأخرات|المتأخرات|مين متأخر|التقرير الأسبوعي'],
['due-schedule.html','جدول الاستحقاقات|الاستحقاقات|المستحق'],
['upcoming-dues.html','الاستحقاقات القادمة|اللي جاي|المستحق قريب'],
['rep-grades.html','تقييم المناديب|تقييم المندوبين|درجات المناديب'],
['credit-facilities.html','التسهيلات|التسهيلات المصرفية|الحدود'],
['facility-cheques.html','صرف الشيكات|شيكات التسهيلات'],
['banks.html','البنوك|الخزينة|الحسابات والأرصدة|أرصدة البنوك'],
['bank-daily-report.html','التقرير اليومي|تقرير البنوك|حركة البنوك النهاردة'],
['bank-due-checks.html','الشيكات المستحقة|الشيكات|شيكات جاية'],
['bank-statement.html','كشوف الحسابات|كشف البنك|كشف حساب بنكي'],
['bank-settlements.html','تسويات الشبكات|التسويات|المطابقة'],
['cash-flow.html','السيولة|التدفقات النقدية|مركز السيولة|الكاش'],
['suppliers.html','الموردين'],
['supplier-360.html','ملف المورد|كل حاجة عن المورد'],
['supplier-due-schedule.html','استحقاقات الموردين|مستحقات الموردين'],
['supplier-future-checks.html','الشيكات المستقبلية|شيكات الموردين'],
['supplier-statements.html','كشوف الموردين|كشف مورد'],
['ledger.html','الأستاذ العام|اليومية|القيود'],
['accounts.html','دليل الحسابات|شجرة الحسابات|الحسابات'],
['closing.html','الحسابات الختامية|الإقفال|المركز المالي آخر السنة'],
['expenses.html','المصروفات|مصاريف'],
['assets.html','الأصول|الأصول الثابتة|العهد'],
['budget.html','البادجت|الموازنة|الميزانية التقديرية'],
['hr.html','الموارد البشرية|الموظفين'],
['hr-payroll.html','الرواتب|مسير الرواتب|المرتبات'],
['fleet.html','الأسطول|العربيات|السيارات']
].map(([f,p])=>({file:f,phrases:p.split('|'),title:p.split('|')[0]}));
function norm(s) {
return String(s || '')
.replace(/[\u064B-\u0652\u0670\u0640]/g, '')
.replace(/[\u0623\u0625\u0622]/g, '\u0627')
.replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
.replace(/[^\u0621-\u064A0-9a-zA-Z\s]/g, ' ')
.replace(/\s+/g, ' ').trim();
}
function ed1(a, b) {
if (a === b) return true;
if (Math.abs(a.length - b.length) > 1) return false;
let i = 0, k = 0, diff = 0;
while (i < a.length && k < b.length) {
if (a[i] === b[k]) { i++; k++; continue; }
if (++diff > 1) return false;
if (a.length > b.length) i++;
else if (b.length > a.length) k++;
else { i++; k++; }
}
return true;
}
function screenHits(text) {
const t = norm(text);
const words = t.split(' ');
const verb = NAV_VERBS.some((v) => t.indexOf(norm(v)) === 0 || t.indexOf(' ' + norm(v)) > -1);
const scored = [];
(CFG.screens || SCREENS).forEach((s) => {
let best = 0;
(s.phrases || []).forEach((p) => {
const q = norm(p);
if (!q) return;
if (q === t) { best = Math.max(best, 4); return; }
if (t.indexOf(q) > -1) { best = Math.max(best, 3); return; }
const qs = q.split(' ');
const hit = qs.filter((w) => w.length > 2 && words.some((x) => x === w || ed1(x, w) ||
(x.length > 3 && x.replace(/^\u0627\u0644/, '') === w) ||
(w.length > 3 && w.replace(/^\u0627\u0644/, '') === x))).length;
if (hit === qs.length) best = Math.max(best, 2);
else if (hit > 0 && qs.length > 1) best = Math.max(best, 1);
});
if (best) scored.push({ s: s, n: best });
});
if (!scored.length) return [];
const max = Math.max.apply(null, scored.map((x) => x.n));
if (max < 3 && !verb) return [];
return scored.filter((x) => x.n === max).map((x) => x.s);
}
function navReply(hit) {
setState('idle');
say('\u0641\u062a\u062d\u062a\u0644\u0643 ' + (hit.title || hit.url), 'rov');
const back = el('button', 'rovy-retry', '\u0631\u062c\u0648\u0639');
back.type = 'button';
back.addEventListener('click', () => CFG.goBack());
if (chat) { chat.appendChild(back); chat.scrollTop = chat.scrollHeight; }
CFG.navigate(CFG.urlFor ? CFG.urlFor(hit) : hit.url);
}
function askChoices(hits) {
setState('idle');
say('\u0641\u064a\u0647 \u0623\u0643\u062a\u0631 \u0645\u0646 \u0634\u0627\u0634\u0629 \u0628\u0627\u0644\u0627\u0633\u0645 \u062f\u0647 \u2014 \u0627\u062e\u062a\u0627\u0631:', 'rov');
const wrap = el('div', 'rovy-choices');
hits.slice(0, 6).forEach((h) => {
const b = el('button', 'rovy-choice', h.title || h.url);
b.type = 'button';
b.addEventListener('click', () => { wrap.remove(); navReply(h); });
wrap.appendChild(b);
});
if (chat) { chat.appendChild(wrap); chat.scrollTop = chat.scrollHeight; }
}
let lastRep = null, lastRepT = '';
const SRC = { invoices: 'invoices.html', expenses: 'expenses.html', collections: 'collections.html', customers: 'customers.html', overdue: 'weekly-overdue.html', banks: 'banks.html' };
function cells(v, cols) { return Array.isArray(v) ? v : cols.map((c) => v[c]); }
function csvLine(arr) {
return arr.map((v) => {
const s = v == null ? '' : String(v);
return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}).join(',');
}
function csvOf(rep) {
const lines = [csvLine(rep.columns)];
(rep.rows || []).forEach((r) => lines.push(csvLine(cells(r, rep.columns))));
if (rep.total_row) lines.push(csvLine(cells(rep.total_row, rep.columns)));
return lines.join('\r\n');
}
function saveCsv(rep) {
const blob = new Blob(['\ufeff' + csvOf(rep)], { type: 'text/csv;charset=utf-8' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = String(rep.title || 'report').replace(/[\\/:*?"<>|]+/g, '-') + '.csv';
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function esc(s) {
return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
function printRep(rep) {
/* الورقة بتتطبع في iframe مخفي جوه نفس التاب — من غير تاب جديد */
const fr = document.createElement('iframe');
fr.setAttribute('aria-hidden', 'true');
fr.setAttribute('tabindex', '-1');
fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1024px;height:1400px;opacity:0;pointer-events:none;border:0;z-index:-1';
document.body.appendChild(fr);
const w = fr.contentWindow;
if (!w) { try { fr.remove(); } catch (e) {} return; }
const dropFrame = () => { try { fr.remove(); } catch (e) {} };
try { w.addEventListener('afterprint', dropFrame); } catch (e) {}
setTimeout(dropFrame, 90000);
let h = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>' + esc(rep.title) + '</title>';
h += '<style>body{font-family:system-ui,Tahoma,sans-serif;padding:14px}h1{font-size:17px;margin:0 0 6px}p{margin:0 0 10px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid;padding:5px 7px;text-align:right}tr.rv-tot td{font-weight:700}@media print{@page{margin:10mm}}</style>';
h += '<h1>' + esc(rep.title) + '</h1>';
if (rep.subtitle) h += '<p>' + esc(rep.subtitle) + '</p>';
if (rep.columns && rep.columns.length) {
h += '<table><thead><tr>' + rep.columns.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>';
(rep.rows || []).forEach((r) => { h += '<tr>' + cells(r, rep.columns).map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>'; });
if (rep.total_row) h += '<tr class="tot">' + cells(rep.total_row, rep.columns).map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>';
h += '</tbody></table>';
}
if (rep.as_of) h += '<p>' + esc('\u0623\u0631\u0642\u0627\u0645 \u062d\u062a\u0649 ' + rep.as_of) + '</p>';
w.document.write(h + '</body></html>');
w.document.close();
w.focus();
setTimeout(() => { try { w.print(); } catch (e) {} }, 150);
}
function sha256hex(str) {
const bytes = [];
const enc = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(str)) : null;
if (enc) { for (let i = 0; i < enc.length; i++) bytes.push(enc[i]); }
else {
const u = unescape(encodeURIComponent(String(str)));
for (let i = 0; i < u.length; i++) bytes.push(u.charCodeAt(i) & 255);
}
const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const bitLen = bytes.length * 8;
bytes.push(0x80);
while (bytes.length % 64 !== 56) bytes.push(0);
bytes.push(0, 0, 0, 0, (bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255);
const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
for (let off = 0; off < bytes.length; off += 64) {
const w = new Array(64);
for (let k = 0; k < 16; k++) w[k] = ((bytes[off + k * 4] << 24) | (bytes[off + k * 4 + 1] << 16) | (bytes[off + k * 4 + 2] << 8) | bytes[off + k * 4 + 3]) >>> 0;
for (let k = 16; k < 64; k++) {
const s0 = (rotr(w[k - 15], 7) ^ rotr(w[k - 15], 18) ^ (w[k - 15] >>> 3)) >>> 0;
const s1 = (rotr(w[k - 2], 17) ^ rotr(w[k - 2], 19) ^ (w[k - 2] >>> 10)) >>> 0;
w[k] = (w[k - 16] + s0 + w[k - 7] + s1) >>> 0;
}
let a = H[0], b2 = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
for (let k = 0; k < 64; k++) {
const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
const ch = ((e & f) ^ (~e & g)) >>> 0;
const t1 = (h + S1 + ch + K[k] + w[k]) >>> 0;
const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
const mj = ((a & b2) ^ (a & c) ^ (b2 & c)) >>> 0;
const t2 = (S0 + mj) >>> 0;
h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b2; b2 = a; a = (t1 + t2) >>> 0;
}
H = [(H[0] + a) >>> 0, (H[1] + b2) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0, (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0];
}
return H.map((x) => ('00000000' + x.toString(16)).slice(-8)).join('');
}
function entryCard(e) {
if (!chat) return;
const fields = e.fields || [];
const vals = {};
fields.forEach((f) => { vals[f.key] = f.value != null ? f.value : (f.editable === true ? '' : (f.options && f.options[0] ? f.options[0][0] : '')); });
const L = e.lines && e.lines.columns ? e.lines : null;
const lcols = L ? (L.columns || []) : [];
const lmin = (L && L.min) || 2;
const blank = () => { const o = {}; lcols.forEach((c) => { o[c.key] = ''; }); return o; };
let lrows = [];
if (L) {
const seed = L.rows || L.value || [];
lrows = seed.map((r) => { const o = blank(); Object.keys(r || {}).forEach((k) => { if (k in o) o[k] = r[k]; }); return o; });
while (lrows.length < lmin) lrows.push(blank());
}
const box = el('section', 'doc');
const h = el('div', 'doc-h');
h.appendChild(el('div', 'doc-t', String(e.title || 'تأكيد')));
box.appendChild(h);
const b = el('div', 'doc-b');
const rows = el('div', 'doc-rows');
b.appendChild(rows);
const linesWrap = el('div', 'doc-lines');
b.appendChild(linesWrap);
const st = el('div', 'doc-st');
st.hidden = true;
box.appendChild(b);
box.appendChild(st);
const acts = el('div', 'doc-a');
const ok = el('button', 'doc-ok', 'موافق، أضف');
const ed = el('button', 'doc-ed', 'تعديل');
ok.type = 'button';
ed.type = 'button';
acts.append(ok, ed);
box.appendChild(acts);
let editing = false, limit = 6, done = false;
const labelOf = (f, v) => {
const o = (f.options || []).filter((x) => String(x[0]) === String(v))[0];
return o ? o[1] : v;
};
const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const sum = (k) => lrows.reduce((n, r) => n + num(r[k]), 0);
const linesPayload = () => lrows.map((r) => {
const o = {};
lcols.forEach((c) => { o[c.key] = (c.type === 'number' || c.key === 'debit' || c.key === 'credit') ? num(r[c.key]) : String(r[c.key] == null ? '' : r[c.key]); });
return o;
});
const paintTotals = () => {
if (!L) return;
const bal = linesWrap.querySelector('.doc-bal');
if (!bal) return;
const d = sum('debit'), c = sum('credit');
const must = !(e.totals && e.totals.must_balance === false);
const diff = Math.round((d - c) * 100) / 100;
const ccy = (e.totals && e.totals.currency) || '';
if (!must) { bal.textContent = ''; bal.className = 'doc-bal'; return; }
if (Math.abs(diff) < 0.005) {
bal.className = 'doc-bal is-ok';
bal.textContent = 'متوازن · ' + d.toLocaleString('en-US') + ' ' + ccy;
} else {
bal.className = 'doc-bal is-off';
bal.textContent = 'غير متوازن · الفرق ' + Math.abs(diff).toLocaleString('en-US') + ' ' + ccy;
}
};
const paintLines = () => {
if (!L) return;
linesWrap.textContent = '';
const tb = document.createElement('table');
tb.className = 'doc-lt';
const thead = document.createElement('thead');
const hr = document.createElement('tr');
lcols.forEach((c) => hr.appendChild(el('th', c.type === 'number' ? 'num' : '', String(c.label || c.key))));
if (editing) hr.appendChild(el('th', '', ''));
thead.appendChild(hr);
tb.appendChild(thead);
const tbody = document.createElement('tbody');
lrows.forEach((row, idx) => {
const tr = document.createElement('tr');
lcols.forEach((c) => {
const td = document.createElement('td');
if (c.type === 'number' || c.key === 'debit' || c.key === 'credit') td.className = 'num';
if (editing) {
const inp = document.createElement('input');
inp.className = 'doc-lin';
inp.type = (c.type === 'number' || c.key === 'debit' || c.key === 'credit') ? 'number' : 'text';
if (inp.type === 'number') { inp.setAttribute('inputmode', 'decimal'); inp.dir = 'ltr'; }
inp.value = row[c.key] == null ? '' : row[c.key];
inp.addEventListener('input', () => { row[c.key] = inp.value; paintTotals(); });
td.appendChild(inp);
} else {
const v = row[c.key];
td.textContent = (v == null || v === '') ? '—' : String(v);
}
tr.appendChild(td);
});
if (editing) {
const td = document.createElement('td');
if (lrows.length > lmin) {
const del = el('button', 'doc-del', '×');
del.type = 'button';
del.setAttribute('aria-label', 'حذف السطر');
del.addEventListener('click', () => { lrows.splice(idx, 1); paintLines(); });
td.appendChild(del);
}
tr.appendChild(td);
}
tbody.appendChild(tr);
});
tb.appendChild(tbody);
const tfoot = document.createElement('tfoot');
const fr = document.createElement('tr');
fr.className = 'doc-ltot';
lcols.forEach((c, i) => {
const td = document.createElement('td');
if (c.key === 'debit') { td.className = 'num'; td.textContent = sum('debit').toLocaleString('en-US'); }
else if (c.key === 'credit') { td.className = 'num'; td.textContent = sum('credit').toLocaleString('en-US'); }
else if (i === 0) td.textContent = 'الإجمالي';
fr.appendChild(td);
});
if (editing) fr.appendChild(document.createElement('td'));
tfoot.appendChild(fr);
tb.appendChild(tfoot);
linesWrap.appendChild(tb);
if (editing) {
const add = el('button', 'doc-more', '+ سطر');
add.type = 'button';
add.addEventListener('click', () => { lrows.push(blank()); paintLines(); });
linesWrap.appendChild(add);
}
const bal = el('div', 'doc-bal');
linesWrap.appendChild(bal);
paintTotals();
};
const paint = () => {
rows.textContent = '';
fields.slice(0, limit).forEach((f) => {
const r = el('div', 'doc-r');
r.appendChild(el('span', 'doc-k', String(f.label || f.key) + (f.required ? ' *' : '')));
if (editing) {
let inp;
if (f.type === 'select' && f.options && f.options.length) {
inp = document.createElement('select');
if (vals[f.key] == null || vals[f.key] === '') { const op0 = document.createElement('option'); op0.value = ''; op0.textContent = 'اختر…'; inp.appendChild(op0); }
f.options.forEach((o) => { const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; inp.appendChild(op); });
inp.value = vals[f.key] == null ? '' : vals[f.key];
} else {
inp = document.createElement('input');
inp.type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text';
inp.value = vals[f.key] == null ? '' : vals[f.key];
}
inp.className = 'doc-inp';
if (f.inputmode) inp.setAttribute('inputmode', f.inputmode);
if (f.dir) inp.dir = f.dir;
inp.addEventListener('input', () => { vals[f.key] = inp.value; });
inp.addEventListener('change', () => { vals[f.key] = inp.value; });
r.appendChild(inp);
} else {
const v = vals[f.key];
const empty = v == null || v === '';
const pick = empty && f.editable === true;
r.appendChild(el('span', 'doc-v' + (pick ? ' doc-pick' : ''), pick ? 'اختر…' : String(empty ? '—' : (f.type === 'select' ? labelOf(f, v) : v))));
}
rows.appendChild(r);
});
if (fields.length > limit) {
const more = el('button', 'doc-more', '+' + (fields.length - limit) + ' تانيين');
more.type = 'button';
more.addEventListener('click', () => { limit = fields.length; paint(); });
rows.appendChild(more);
}
ed.textContent = editing ? 'تم' : 'تعديل';
paintLines();
};
ed.addEventListener('click', () => { if (done) return; editing = !editing; paint(); });
const show = (txt, okc) => { st.hidden = false; st.textContent = txt; st.className = 'doc-st' + (okc ? ' is-ok' : ''); };
ok.addEventListener('click', async () => {
const sm = e.submit || {};
const fn = window.rpc;
if (typeof fn !== 'function' || !sm.rpc) { show('مش قادر أسجله من هنا — سجله من الشاشة'); return; }
const params = {};
const map = sm.map || {};
const lp = L ? linesPayload() : null;
const idem = L ? sha256hex([String(vals.date == null ? '' : vals.date), String(vals.desc == null ? '' : vals.desc), JSON.stringify(lp)].join('|')) : '';
Object.keys(map).forEach((key) => {
const src = map[key];
if (L && src === 'lines') { params[key] = lp; return; }
if (src === '{idempotency}') { params[key] = idem; return; }
params[key] = Object.prototype.hasOwnProperty.call(vals, src) ? vals[src] : src;
});
ok.disabled = true;
try {
const res = await fn(sm.rpc, params);
const errF = (e.success && e.success.error_field) || 'error';
if (res && res[errF]) {
const df = e.success && e.success.diff_field;
show(df && res[df] != null ? String(res[errF]) + ' · الفرق ' + res[df] : String(res[errF]));
ok.disabled = false;
return;
}
const no = e.success && res ? res[e.success.no_field] : null;
const lbl = (e.success && e.success.label) || 'تم';
const dup = e.success && res && e.success.duplicate_field ? res[e.success.duplicate_field] : false;
const code = e.success && res ? res[e.success.code_field] : null;
let msg;
if (dup) msg = 'نفس القيد اتسجل قبل كده · ' + lbl + ' ' + (no != null ? no : '');
else if (no != null) msg = lbl + ' ' + no;
else msg = lbl + (code != null ? ' · ' + code : '');
show(msg, true);
done = true;
editing = false;
ok.hidden = true;
ed.hidden = true;
} catch (err) {
show(String((err && err.message) || err));
ok.disabled = false;
}
});
paint();
chat.appendChild(box);
tail();
chat.scrollTop = chat.scrollHeight;
}
function report(rep) {
if (!chat) return;
const box = el('div', 'rv-rp');
if (rep.title) {
const tt = el('div', 'rv-rt', String(rep.title));
if (rep.generated) tt.appendChild(el('span', 'rv-rb', '\u062a\u0642\u0631\u064a\u0631 \u0645\u0628\u0646\u064a'));
box.appendChild(tt);
}
if (rep.subtitle) box.appendChild(el('div', 'rv-rs', String(rep.subtitle)));
if (rep.kpis && rep.kpis.length) {
const g = el('div', 'rv-ks');
rep.kpis.forEach((k) => {
const c = el('div', 'rv-kp');
c.appendChild(el('div', 'rv-kl', String(k.label == null ? '' : k.label)));
const r = el('div', 'rv-kr');
r.appendChild(el('span', 'rv-kv', String(k.value)));
if (k.delta != null && k.delta !== '') {
const d = String(k.delta);
const num = (v) => parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
let diff = (k.prev != null || k.previous != null) ? num(k.value) - num(k.prev != null ? k.prev : k.previous) : num(d);
if (isNaN(diff)) diff = 0;
if (diff !== 0) {
const down = diff < 0;
r.appendChild(el('span', 'rv-kd ' + (down ? 'dn' : 'up'), (down ? '\u25bc ' : '\u25b2 ') + d.replace(/^\s*[+\-\u2212]/, '')));
}
}
c.appendChild(r); g.appendChild(c);
});
box.appendChild(g);
}
if (rep.columns && rep.columns.length) {
const wrap = el('div', 'rv-tb');
const t = document.createElement('table');
const hr = el('tr');
rep.columns.forEach((c) => hr.appendChild(el('th', null, String(c))));
const hd = document.createElement('thead'); hd.appendChild(hr); t.appendChild(hd);
const tb = document.createElement('tbody');
(rep.rows || []).forEach((row) => {
const tr = el('tr');
cells(row, rep.columns).forEach((v) => tr.appendChild(el('td', null, v == null ? '' : String(v))));
tb.appendChild(tr);
});
if (rep.total_row) {
const tr = el('tr', 'rv-tot');
cells(rep.total_row, rep.columns).forEach((v) => tr.appendChild(el('td', null, v == null ? '' : String(v))));
tb.appendChild(tr);
}
t.appendChild(tb); wrap.appendChild(t); box.appendChild(wrap);
}
const foot = [];
if (rep.as_of) foot.push('\u0623\u0631\u0642\u0627\u0645 \u062d\u062a\u0649 ' + rep.as_of);
const rt = rep.rows_truncated;
if (rt) {
const obj = typeof rt === 'object';
const shown = obj ? rt.shown : (rep.rows || []).length;
const total = obj ? rt.total : (typeof rt === 'number' ? rt : 0);
foot.push('\u0623\u0648\u0644 ' + shown + (total ? ' \u0645\u0646 \u0623\u0635\u0644 ' + total : ''));
}
if (foot.length) box.appendChild(el('div', 'rv-rf', foot.join(' \u00b7 ')));
const acts = el('div', 'rv-ra');
const csv = el('button', 'rv-rg', '\u062a\u0646\u0632\u064a\u0644 CSV');
csv.type = 'button';
csv.addEventListener('click', () => saveCsv(rep));
const pr = el('button', 'rv-rg', '\u0637\u0628\u0627\u0639\u0629');
pr.type = 'button';
pr.addEventListener('click', () => printRep(rep));
acts.append(csv, pr);
box.appendChild(acts);
const key = rep.source ? String(rep.source) : '';
const file = SRC[key] || (key ? key.replace(/\.html$/, '') + '.html' : '');
if (file) {
const go = el('button', 'rv-rg', '\u0627\u0641\u062a\u062d \u0627\u0644\u0634\u0627\u0634\u0629');
go.type = 'button';
go.addEventListener('click', () => CFG.navigate(CFG.urlFor({ file: file })));
acts.appendChild(go);
}
const k2 = (rep.title || '') + (rep.as_of || '');
if (lastRep && lastRep.isConnected && lastRepT === k2) lastRep.remove();
chat.appendChild(box);
lastRep = box; lastRepT = k2;
tail();
chat.scrollTop = chat.scrollHeight;
}
function handle(t) {
say(t, 'me');
const hits = screenHits(t);
if (hits.length === 1) { navReply(hits[0]); return; }
if (hits.length > 1) { askChoices(hits); return; }
setState('think');
ask(t);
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
const prev = chat.querySelector('.rovy-b--err');
if (prev && prev !== box) prev.remove();
chat.appendChild(box);
tail();
chat.scrollTop = chat.scrollHeight;
}
let lastReply = null, lastReplyText = '', typing = null, slowT = null;
function showTyping() {
if (!chat) return;
hideTyping();
typing = el('div', 'rovy-b rov rovy-typing');
const dots = el('span', 'rovy-dots');
dots.append(el('i'), el('i'), el('i'));
const slow = el('span', 'rovy-typing__slow', '\u0644\u0633\u0647 \u0628\u062d\u0633\u0628\u2026');
slow.hidden = true;
typing.append(dots, slow);
chat.appendChild(typing);
chat.scrollTop = chat.scrollHeight;
slowT = setTimeout(() => { if (typing) { slow.hidden = false; chat.scrollTop = chat.scrollHeight; } }, 4000);
}
function hideTyping() {
clearTimeout(slowT);
if (typing) { typing.remove(); typing = null; }
}
function chatKey() { return 'rovy:chat:' + (CFG.tenant || 'default'); }
let mem = [];
function loadMem() {
try {
const v = JSON.parse(localStorage.getItem(chatKey()) || '[]');
mem = Array.isArray(v) ? v : [];
} catch (e) { mem = []; }
return mem;
}
function saveMem() {
try { localStorage.setItem(chatKey(), JSON.stringify(mem.slice(-30))); } catch (e) {}
}
function pushMem(role, text) {
mem.push({ role: role, text: String(text), ts: Date.now() });
if (mem.length > 30) mem = mem.slice(-30);
saveMem();
}
function when(ts) {
try {
const d = new Date(ts);
return d.toLocaleDateString('ar-EG-u-nu-latn', { day: '2-digit', month: '2-digit' }) + ' \u00b7 ' + d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
} catch (e) { return ''; }
}
function renderMem() {
if (!chat) return;
loadMem();
const hi = '\u0623\u0646\u0627 ROVY. \u0627\u0633\u0623\u0644\u0646\u064a \u0639\u0646 \u0623\u064a \u062d\u0627\u062c\u0629 \u0641\u064a ROVEX.';
if (!mem.length) { chat.appendChild(el('div', 'rovy-b rov', hi)); return; }
const last = mem[mem.length - 1];
if (last && Date.now() - last.ts > 21600000) chat.appendChild(el('div', 'rovy-gap', '\u0622\u062e\u0631 \u0645\u0631\u0629 \u0627\u062a\u0643\u0644\u0645\u0646\u0627 ' + when(last.ts)));
mem.forEach((m) => say(m.text, m.role === 'user' ? 'me' : 'rov', null, true));
tail();
}
function tail() {
if (!chat) return;
let t = chat.querySelector('.rovy-clr');
if (!t) {
t = el('button', 'rovy-clr', '\u0645\u062d\u0627\u062f\u062b\u0629 \u062c\u062f\u064a\u062f\u0629');
t.type = 'button';
t.addEventListener('click', clearMem);
}
chat.appendChild(t);
}
function clearMem() {
mem = [];
saveMem();
if (chat) {
chat.textContent = '';
chat.appendChild(el('div', 'rovy-b rov', '\u0623\u0646\u0627 ROVY. \u0627\u0633\u0623\u0644\u0646\u064a \u0639\u0646 \u0623\u064a \u062d\u0627\u062c\u0629 \u0641\u064a ROVEX.'));
tail();
}
}
let ttsOn = true, ttsUnlocked = false;
try { if (localStorage.getItem('rovy:voice:on') === '0') ttsOn = false; } catch (e) {}
function ttsSave() { try { localStorage.setItem('rovy:voice:on', ttsOn ? '1' : '0'); } catch (e) {} }
function ttsPick() {
if (!window.speechSynthesis) return null;
let vs = [];
try { vs = speechSynthesis.getVoices() || []; } catch (e) { return null; }
let best = null, score = -1;
vs.forEach((v) => {
const lg = String(v.lang || '').toLowerCase();
if (lg.indexOf('ar') !== 0) return;
let sc = 1;
if (lg.indexOf('ar-eg') === 0) sc = 3; else if (lg.indexOf('ar-sa') === 0) sc = 2;
if (/maged|hoda|naayf|zeina|arabic/i.test(String(v.name || ''))) sc += 0.5;
if (sc > score) { score = sc; best = v; }
});
return best;
}
function ttsShort(t) {
let s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
if (!s) return '';
if (s.length <= 200) return s;
const parts = s.match(/[^.!?\u061f\n]+[.!?\u061f]?/g) || [s];
return parts.slice(0, 2).join(' ').slice(0, 220).trim();
}
function ttsUnlock() {
if (ttsUnlocked || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
ttsUnlocked = true;
try { const u = new SpeechSynthesisUtterance(''); u.volume = 0; u.lang = 'ar-EG'; speechSynthesis.speak(u); } catch (e) {}
}
function speakReply(t) {
if (!ttsOn || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
const s = ttsShort(t);
if (!s) return;
try {
speechSynthesis.cancel();
const u = new SpeechSynthesisUtterance(s);
const v = ttsPick();
u.lang = v && v.lang ? v.lang : 'ar-EG';
if (v) u.voice = v;
u.rate = 1;
u.pitch = 1;
u.onstart = () => setState('talk');
u.onend = () => setState('idle');
u.onerror = () => setState('idle');
speechSynthesis.speak(u);
} catch (e) {}
}
let lastMe = '', lastMeAt = 0;
function say(text, who, kind, silent) {
if (!chat) return;
const t = String(text);
const w = who || 'rov';
if (w === 'me') {
const now = Date.now();
if (t === lastMe && now - lastMeAt < 400) return;
lastMe = t;
lastMeAt = now;
}
if (!silent && w === 'rov' && t === lastReplyText && lastReply && lastReply.isConnected) {
lastReply.remove();
}
const b = el('div', 'rovy-b ' + w + (kind === 'warn' ? ' rovy-b--warn' : ''));
if (kind === 'warn') b.appendChild(el('span', 'rovy-warn-i', '\u26a0 '));
b.appendChild(document.createTextNode(t));
chat.appendChild(b);
if (w === 'rov') { lastReply = b; lastReplyText = t; }
if (!silent) pushMem(w === 'me' ? 'user' : 'rov', t);
tail();
chat.scrollTop = chat.scrollHeight;
}
function mount(opts) {
const o = opts || {};
try { localStorage.removeItem(LS); } catch (e) {}
if (btn) return api;
buildButton();
if (o.open) open();
return api;
}
const api = {
mount, open, close, setState, say,
configure: (o) => { Object.assign(CFG, o || {}); return api; },
command: (t) => { if (t) { say(t, 'me'); setState('think'); ask(t, 'parse'); } },
ask: (t) => { if (t) handle(t); },
get state() { return state; }
};
export default api;
window.RovyCompanion = api;
