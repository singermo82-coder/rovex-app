const BASE = new URL('./', import.meta.url);
const LS = 'rovy.hidden';
const SB = 'https://wqlqzyrqgqbjpwgwmono.supabase.co/functions/v1/';
const NAV_VERBS = ['افتح','روح','وريني','وديني','اعرض','اذهب','خدني','انتقل','فيني'];
const CFG = {
screens: null,
navigate: (url) => { location.href = url; },
base: null,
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
let btn, panel, chat, canvasHost, state = 'idle';
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function setState(s) {
state = s;
if (!btn) return;
btn.classList.toggle('is-listen', s === 'listen');
btn.classList.toggle('is-talk', s === 'talk');
btn.classList.toggle('is-think', s === 'think');
if (panel && window.__set) window.__set({ listen: s === 'listen' ? 1 : 0, amp: s === 'talk' ? 1 : 0 });
}
function autoHide() {
const check = () => {
if (!btn) return;
const dlg = Array.prototype.filter.call(document.querySelectorAll('dialog[open], .modal, [role="dialog"], [aria-modal="true"]'), (e) => {
if (e.closest && e.closest('.rovy-panel')) return false;
const c = getComputedStyle(e), r = e.getBoundingClientRect();
return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0 && (c.position === 'fixed' || c.position === 'absolute');
})[0] || (document.body.classList.contains('modal-open') ? document.body : null);
const ae = document.activeElement;
const typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !ae.closest('.rovy-panel');
const vv = window.visualViewport;
const kb = vv && vv.height < window.innerHeight * 0.75;
const bar = document.querySelector('[data-rovy-bar], .bottom-bar, .tabbar, nav.fixed');
const hidden = !!(dlg || typing || kb || bar);
btn.classList.toggle('is-hidden', hidden);
if (!btn.classList.contains('is-drag')) { let p = null; try { p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) {} if (!p) dockPos(); }
};
['focusin', 'focusout', 'resize', 'scroll'].forEach((e) => window.addEventListener(e, check, { passive: true }));
if (window.visualViewport) window.visualViewport.addEventListener('resize', check);
new MutationObserver(check).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'class'] });
setInterval(check, 1500);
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
if (panel) anchorPanel(p.x);
}
function anchorPanel(x) {
const left = x < window.innerWidth / 2;
panel.style.left = left ? '12px' : 'auto';
panel.style.right = left ? 'auto' : '12px';
}
function restorePos() {
let p = null;
try { p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) {}
if (!p) return false;
place(p.x * window.innerWidth, p.y * window.innerHeight, false);
return true;
}
function dockPos() {
if (!btn) return;
const s = btn.offsetWidth || 80, vw = window.innerWidth, vh = window.innerHeight;
let x = 12, y = vh - s - 8;
const sb = document.querySelector('.sidebar, aside.sidebar, .app-sidebar, #sidebar');

for (const e of document.body.children) {
if (e === btn || e.contains(btn)) continue;
const c = getComputedStyle(e), q = e.getBoundingClientRect();
if (c.position === 'fixed' && q.width > vw * 0.8 && q.height > 0 && q.height < 120 && q.bottom > vh - 4) y = Math.min(y, q.top - s - 8);
}
place(x, y, false);
}
let moved = false;
function makeDraggable() {
let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
btn.addEventListener('pointerdown', (e) => {
const r = btn.getBoundingClientRect();
dragging = true; moved = false; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
try { btn.setPointerCapture(e.pointerId); } catch (err) {}
btn.classList.add('is-drag');
});
btn.addEventListener('pointermove', (e) => {
if (!dragging) return;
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
const x = el('button', 'rovy-panel__x', '×');
x.type = 'button'; x.setAttribute('aria-label', 'إغلاق');
x.addEventListener('click', close);
head.appendChild(x);
canvasHost = el('div', 'rovy-panel__stage');
chat = el('div', 'rovy-panel__chat');
chat.appendChild(el('div', 'rovy-b rov', 'أنا ROVY. اسألني عن أي حاجة في روفيكس.'));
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
handle(t);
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
body: JSON.stringify({ text: text, question: text, today: ctx.today, suppliers: ctx.suppliers || [], banks: ctx.banks || [] }),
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
window.__dbg = { screenHits: (x) => screenHits(x), norm: (x) => norm(x), verbs: () => NAV_VERBS };
function handle(t) {
say(t, 'me');
const hits = screenHits(t);
if (hits.length === 1) { navReply(hits[0]); return; }
if (hits.length > 1) { askChoices(hits); return; }
setState('think');
ask(t);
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
