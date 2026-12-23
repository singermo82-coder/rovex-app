/* Point these at your Supabase project. */
window.NIZAM = {
  url: "https://wqlqzyrqgqbjpwgwmono.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndxbHF6eXJxZ3FianB3Z3dtb25vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0OTI1NzMsImV4cCI6MjExMzA2ODU3M30.7I9QeHnSmVN6o3qh5BEWFna7vYKFhKzjqMEX180gHkI"
};
/* Supabase REST calls, no SDK: auth, session, and RPC. */

const N = window.NIZAM;

function saveSession(payload) {
  if (!payload || !payload.access_token) return;
  localStorage.setItem("nizam_session", JSON.stringify({
    token: payload.access_token,
    refresh: payload.refresh_token || null,
    user: payload.user || null,
    expires_at: Date.now() + (payload.expires_in || 3600) * 1000
  }));
}

function session() {
  try { return JSON.parse(localStorage.getItem("nizam_session") || "null"); }
  catch (e) { return null; }
}

function clearSession() { localStorage.removeItem("nizam_session"); }

function headers(auth) {
  const h = { "apikey": N.anonKey, "Content-Type": "application/json" };
  if (auth !== false) {
    const s = session();
    if (s && s.token) h["Authorization"] = "Bearer " + s.token;
  }
  return h;
}

async function authRequest(path, body) {
  const res = await fetch(N.url + path, { method: "POST", headers: headers(false), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error_description || data.msg || data.error || data.message || "تعذّر إكمال الطلب.";
    throw new Error(msg);
  }
  return data;
}

async function signUp(email, password) { return authRequest("/auth/v1/signup", { email, password }); }
async function signIn(email, password) { return authRequest("/auth/v1/token?grant_type=password", { email, password }); }

/* ---------- ذاكرة الجلسة ----------
   الصفحات تُفتح كاملة عند كل تنقّل، فكل قراءة تُدفع من جديد. هنا تُحفظ قراءات
   القراءة فقط (لا الكتابة) في sessionStorage، لكل جلسة على حدة، بمدة صلاحية
   قصيرة. أي عملية كتابة ناجحة تُفرّغ الذاكرة كلها حتى لا يُقرأ رقم قديم بعد حفظ. */
const RPC_CACHE_TTL = {
  me: 900000,               // العضوية والدور: أي كتابة تُفرّغ الذاكرة كلها
  me_permissions: 900000,
  banks_reference: 900000,  // البنوك وأنواع الحركة: مرجع شبه ثابت
  gl_accounts: 900000,      // دليل الحسابات
  users_list: 300000,
  audit_log: 300000,
  budget_view: 300000,
  expenses_list: 300000,
  fixed_assets_list: 300000,
  opening_get: 300000,
  dashboard: 300000,
  cashflow_bundle: 300000,
  supplier_dashboard: 300000,
  customers_list: 300000,
  bank_daily_data: 300000,
  bank_day_movements: 300000,
  gl_trial_balance: 300000,
  gl_journal: 300000,
  gl_orphans: 300000
};
const RPC_CACHE_PREFIX = "nizam_rpc:";

function cacheKey(fn, args) {
  return RPC_CACHE_PREFIX + fn + ":" + JSON.stringify(args || {});
}

function cacheRead(fn, args) {
  const ttl = RPC_CACHE_TTL[fn];
  if (!ttl) return null;
  try {
    const raw = sessionStorage.getItem(cacheKey(fn, args));
    if (!raw) return null;
    const box = JSON.parse(raw);
    if (!box || (Date.now() - box.at) > ttl) { sessionStorage.removeItem(cacheKey(fn, args)); return null; }
    return { hit: true, data: box.data };
  } catch (e) { return null; }
}

function cacheWrite(fn, args, data) {
  if (!RPC_CACHE_TTL[fn]) return;
  try { sessionStorage.setItem(cacheKey(fn, args), JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
}

function cacheClear() {
  try {
    const dead = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.indexOf(RPC_CACHE_PREFIX) === 0) dead.push(k);
    }
    dead.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
}


/* ---- every write reports its result, and every delete asks first ---- */
var WRITE_FN = /(_save|_create|_update|_delete|_allocate|_transfer|_new|_bulk|_clear|cancel|_post|_set|_approve|_import)$/i;
var DELETE_FN = /(delete|cancel|remove|void)$/i;
var ALREADY_CONFIRMED = { cancel_collection: 1, invoice_delete: 1 };
function noteBox(kind, text) {
  try {
    var n = document.getElementById("saveNote");
    if (!n) {
      n = document.createElement("div");
      n.id = "saveNote";
      n.style.cssText = "position:fixed;top:12px;right:12px;left:12px;z-index:2147483000;margin:0;padding:12px 40px 12px 14px;border-radius:10px;font-size:14px;font-weight:600;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.18);display:none;direction:rtl";
      var x = document.createElement("button");
      x.type = "button"; x.textContent = "\u00d7"; x.setAttribute("aria-label", "\u0625\u063a\u0644\u0627\u0642");
      x.style.cssText = "position:absolute;left:8px;top:6px;border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:inherit";
      x.addEventListener("click", function () { n.style.display = "none"; });
      n.appendChild(x);
      var t = document.createElement("span"); t.id = "saveNoteText"; n.appendChild(t);
      document.body.appendChild(n);
    }
    var txt = document.getElementById("saveNoteText");
    if (txt) txt.textContent = (kind === "ok" ? "\u2713 " : "\u26a0 ") + text;
    n.style.background = kind === "ok" ? "#e9f5f1" : "#fde8e8";
    n.style.border = kind === "ok" ? "2px solid #7cc3b1" : "2px solid #e79a9a";
    n.style.color = kind === "ok" ? "#0b6f61" : "#8d2f42";
    n.style.display = "block";
    if (kind === "ok") setTimeout(function () { if (n.style.display !== "none") n.style.display = "none"; }, 4500);
  } catch (e) {}
}
window.rovNote = noteBox;
async function rpc(fn, args) {
  if (DELETE_FN.test(String(fn)) && !ALREADY_CONFIRMED[String(fn)]) {
    var okDel = false;
    try { okDel = window.confirm("\u0645\u062a\u0623\u0643\u062f \u0625\u0646\u0643 \u0639\u0627\u064a\u0632 \u062a\u0646\u0641\u0651\u0630 \u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064a\u0629\u061f \u0627\u0644\u062d\u0630\u0641 \u0648\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0645\u0628\u064a\u0631\u062c\u0639\u0648\u0634."); } catch (e) { okDel = true; }
    if (!okDel) { noteBox("err", "\u0623\u0644\u063a\u064a\u062a \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u2014 \u0645\u0641\u064a\u0634 \u062d\u0627\u062c\u0629 \u0627\u062a\u063a\u064a\u0631\u062a."); throw new Error("cancelled by user"); }
  }
  const cached = cacheRead(fn, args);
  if (cached) return cached.data;
  let data;
  try {
    data = await rpcFetch(fn, args);
  } catch (e) {
    if (WRITE_FN.test(String(fn))) noteBox("err", "\u0641\u0634\u0644 \u0627\u0644\u062d\u0641\u0638: " + ((e && (e.message || e.hint || e.details)) || String(e)));
    throw e;
  }
  if (WRITE_FN.test(String(fn))) noteBox("ok", "\u062a\u0645 \u0627\u0644\u062d\u0641\u0638 \u2014 " + String(fn).replace(/_/g, " "));
  cacheWrite(fn, args, data);
  if (!RPC_CACHE_TTL[fn]) cacheClear();   // كتابة: كل ما بعده يُقرأ من جديد
  return data;
}

/* القراءة السريعة: اللقطة الجاهزة أولًا، والحيّة احتياطي لو فشلت أو رجعت فاضية */
async function rpcFast(fastFn, liveFn, args) {
  try {
    const v = await rpc(fastFn, args);
    const full = v && (Array.isArray(v) ? v.length : Object.keys(v).length);
    if (full) return v;
  } catch (e) {}
  return rpc(liveFn, args);
}

async function rpcFetch(fn, args) {
  // The business functions live in the api schema; PostgREST picks the schema
  // from the profile header, so every rpc call names it.
  const h = headers();
  h["Accept-Profile"] = "api";
  h["Content-Profile"] = "api";
  const res = await fetch(N.url + "/rest/v1/rpc/" + fn, {
    method: "POST", headers: h, body: JSON.stringify(args || {})
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) {
    if (res.status === 401) { clearSession(); location.href = "login.html"; }
    const msg = (data && (data.message || data.hint || data.error)) || "تعذّر تحميل البيانات.";
    throw new Error(msg);
  }
  return data;
}

function authError(data) {
  const raw = (data && (data.msg || data.error_description || data.message || data.error)) || "";
  const m = String(raw).toLowerCase();
  if (m.includes("invalid login credentials")) return "كلمة المرور الحالية غير صحيحة.";
  if (m.includes("should be different")) return "كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.";
  if (m.includes("at least")) return "كلمة المرور الجديدة قصيرة: ٨ أحرف على الأقل.";
  if (m.includes("weak")) return "كلمة المرور ضعيفة: استخدم حروف وأرقام.";
  if (m.includes("rate limit") || m.includes("too many")) return "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.";
  return raw || "تعذّر إتمام الطلب.";
}

async function updatePassword(newPassword) {
  const s = session();
  if (!s || !s.token) throw new Error("انتهت الجلسة. ادخل من جديد.");
  const res = await fetch(N.url + "/auth/v1/user", {
    method: "PUT",
    headers: { "apikey": N.anonKey, "Content-Type": "application/json", "Authorization": "Bearer " + s.token },
    body: JSON.stringify({ password: newPassword })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) { clearSession(); location.href = "login.html"; }
    throw new Error(authError(data));
  }
  return data;
}

async function signOut() {
  try { await fetch(N.url + "/auth/v1/logout", { method: "POST", headers: headers() }); } catch (e) {}
  clearSession();
  location.href = "login.html";
}

function requireSession() {
  const s = session();
  if (!s || !s.token) { location.href = "login.html"; return null; }
  return s;
}
/* banks.js — shell, formatting and small builders for module 3 screens.
   Uses the app's own config.js / api.js (rpc) and styles.css; adds only the
   module's navigation and a few table helpers. */

const BQ = new URLSearchParams(location.search);
const TODAY_ISO = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const qDate = () => BQ.get("date") || TODAY_ISO();
// يوم قبل أو بعد تاريخ، بحساب التقويم لا بجمع الأيام على النص
const shiftDay = (iso, n) => {
  const d = new Date(String(iso) + "T00:00:00");
  if (isNaN(d)) return String(iso);
  d.setDate(d.getDate() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

const fmt2 = (v) => {
  const n = Number(v || 0);
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const fmt0 = (v) => Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const dmy = (v) => {
  if (!v) return "—";
  const s = String(v).slice(0, 10).split("-");
  return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(v);
};
const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const dayName = (iso) => {
  const d = new Date(iso + "T00:00:00");
  return isNaN(d) ? "" : AR_DAYS[d.getDay()];
};
const shortSrc = (s) => String(s || "").split("—")[0].trim();
const srcChip = (s) => {
  const k = s === "يدوي" ? "manual" : (s === "مرحل" ? "carried" : "unknown");
  return `<span class="src src-${k}">${esc(s || "غير محدد")}</span>`;
};
const urgency = (u) => ({ overdue: ["u-overdue", "متأخر"], today: ["u-today", "اليوم"], soon: ["u-soon", "قريب"], later: ["u-later", "لاحق"] }[u] || ["u-mute", "—"]);

const MOD_TABS = [
  ["banks.html", "hub", "المركز"],
  ["bank-daily-entry.html", "entry", "الإدخال اليومي"],
  ["bank-daily-report.html", "report", "التقرير اليومي"],
  ["bank-due-checks.html", "checks", "الشيكات المستحقة"],
  ["bank-statement.html", "statement", "كشوف الحسابات"],
  ["bank-settlements.html", "settle", "تسويات الشيكات"],
  ["bank-rates.html", "rates", "أسعار العملات"],
  ["bank-import.html", "import", "استيراد الكشوف"],
  ["bank-connectivity.html", "conn", "مركز المطابقة"],
  ["ledger.html", "ledger", "الأستاذ العام"],
  ["cancelled.html", "cancelled", "الإلغاءات"],
  ["accounts.html", "accounts", "دليل الحسابات"],
  ["expenses.html", "expenses", "المصروفات"],
  ["budget.html", "budget", "البادجت"],
  ["opening.html", "opening", "فتح السنة"],
  ["before-close.html", "before_close", "قبل الإقفال"],
  ["closing.html", "closing", "الحسابات الختامية"],
  ["assets.html", "assets", "الأصول الثابتة"],
  ["users.html", "users", "صلاحيات المستخدمين"],
];

const BANK_LOGOS = [
  ["الكويت الوطني", "nbk.svg"],
  ["أبو ظبي الإسلامي", "adib.png"],
  ["أبو ظبي الأول", "fab.svg"],
  ["الإسكندرية", "alexbank-icon.png"],
  ["قطر الوطني", "qnb.png"],
  ["ساييب", "saib.png"],
  ["التجاري الدولي", "cib.svg"],
  ["بنك مصر", "banque-misr.png"],
  ["البنك الأهلي", "nbe.svg"]
];
const TALL_LOGOS = { "nbk.svg": 1, "saib.png": 1 };
/* ALEXBANK's mark is its own tile: the orange frame is the artwork, so it fills a
   44x44 square edge to edge, no white behind it and no border. Every other mark sits
   on a white tile with a hairline border. */
const ICON_LOGOS = { "alexbank-icon.png": 1 };
/* some banks pages load this file without ui.js, others with it: define esc and kpi
   only when the shell has not already provided them, and never as a second top-level
   const (that is a redeclaration error and kills the whole file) */
if (typeof window.esc !== "function") {
  window.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
if (typeof window.kpi !== "function") {
  window.kpi = (label, value, foot, cls, href) => {
    const inner = `<div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${foot ? `<div class="kpi-foot">${foot}</div>` : ""}`;
    return href
      ? `<a class="kpi ${cls || ""}" href="${href}" style="text-decoration:none;color:inherit">${inner}</a>`
      : `<div class="kpi ${cls || ""}">${inner}</div>`;
  };
}

if (typeof window.money2 !== "function") {
  /* the banks screens call money2 for two-decimal money; it lives in ui.js on most
     pages, so alias it here for the pages that load this file without the shell */
  window.money2 = (v) => (typeof m2 === "function" ? m2(v) : String(v == null ? 0 : v));
}
function bankLogoTile(name) {
  const n = String(name || "");
  const hit = BANK_LOGOS.find(function (pair) { return n.indexOf(pair[0]) >= 0; });
  if (!hit) return "";
  const file = hit[1];
  const cls = "bc-logo" + (ICON_LOGOS[file] ? " icon" : "") + (TALL_LOGOS[file] ? " tall" : "");
  return '<span class="' + cls + '"><img src="logos/' + file + '" alt=""></span>';
}

function banksShell(active, me) {
  /* نفس بنود الشريط الجانبي في ui.js: من داخل البنوك لازم يوصل لأي قسم */
  const nav = [
    ["dashboard.html", "dash", "لوحة الإدارة"],
    ["position.html", "position", "الموقف المالي"],
    ["customers-dashboard.html", "custdash", "داش بورد العملاء"],
    ["customers.html", "customers", "كل العملاء"],
    ["period-compare.html", "periodcmp", "المقارنات الزمنية"],
    ["banks.html", "banks", "البنوك والخزينة"],
    ["accounts.html", "acct", "الحسابات العامة"],
    ["credit-facilities.html", "facilities", "التسهيلات المصرفية"],
    ["facility-open.html", "fac_open", "مضاربة جديدة"],
    ["facility-cheques.html", "fac_cheques", "صرف الشيكات"],
    ["cash-flow.html", "cashflow", "التدفقات النقدية"],
    ["suppliers.html", "sup_hub", "الموردين والمستحقات"],
    ["hr.html", "hr", "الموارد البشرية"],
    ["budget.html", "budget", "البادجت"],
    ["fleet.html", "fleet", "أسطول الشركة"],
    ["users.html", "settings", "الإعدادات"],
    ["notifications.html", "notifications", "الإشعارات"],
    ["account.html", "account", "الحساب"],
  ];
  const role = { owner: "مالك", accountant: "محاسب", viewer: "مشاهد" }[me && me.role] || "";
  const here = (location.pathname.split("/").pop() || "index.html");
  const curLabel = ((MOD_TABS.find((t) => t[0] === here) || [])[2]) || ((document.title || "").split("—")[0].split("-")[0].trim()) || "الرئيسية";
  /* صفحات المحاسبة ليست «البنوك»: القسم المضيء لها هو الحسابات العامة */
  const ACCT_TABS = ["accounts.html", "expenses.html", "budget.html", "ledger.html", "opening.html", "before-close.html", "closing.html", "assets.html", "cancelled.html"];
  const inAcct = ACCT_TABS.indexOf(here) >= 0;
  /* صلاحيات المستخدمين صفحة إعدادات لا صفحة بنوك: القسم المضيء لها هو الإعدادات */
  const activeKey = active === "users" ? "settings" : active;
  const inBanks = (MOD_TABS.some((t) => t[0] === here) || here === "") && !inAcct && activeKey !== "settings";
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJ0AAACdCAMAAACZ+IrkAAABgFBMVEX9/v0BAQCx1sKs1L2ty7rO2tPO5diBgYFzdXSXmZdXWljm5+cRFxPY6+G2zcFmZmazubYyNzRHR0eGh4YnJyenqKfIycja8+VVY1uSpppxhHkWIxq74s1gXl5cZ2F7iIE2RDsbKCGas6U8RkE6VkZgXmCYrKFac2QjHiBdXmB+loegnZ0aNSd+foHg4d4gHB5gYF6CfYGBgH6dnaHM8dvj3+AhIB48O0BBP0BBQD5+oI+hoJ6+vsDAv73Dv8DAwr/h3d4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADTpkNBAAAAgHRSTlP/////////AP///////////////////////////////////////////////////////////////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALjtjpkAABPGSURBVHjazVwJe+M2kiVAFJr3pVv2tO3u3k4m18zOzN7H7P//VYuqAkiQAGXZkXfF5FMcHeBDna8KJSWJucpN9v6rxYfPR/z3Zleb0PUJH7biDq89owPzZ7HL33v9FR/OWX7Chxtdu9ZgyghdJUTyey8A86Ahud21E2Jj0BWi+v1rKdSDVvUN4XVCwKfEPNwAHa5RK31DdMkgMoNum9wI3eG26IzcDLr2969jcX0EuuIGorPo1D2i04r9IU3lHaJTaUrolLypbm+DDlLp0El1d+iUTNWIrr47dKkFZf6QcGfotBw1a/6Q94bOaDbVVsVS3qFmHbqbOu1t0Elfdsn92Z1DZ8LxffmsyRMGUwoWXZoqeT/oDugS5prQ3c70fj86aTzBXCnzO4PN/K3uBh2Cc7LTpOPbZbMboFNodxzmNCtWNvp+ZHc4SIOvsc6rtAZ1L+hqYJJCcc5oVo0F2j1xY7I1Y3M3pe63QgfE2aVs7rKuOBA6dUv69B505arrHjAY/7/WZFpdLMrUKjHew4ej011zgaZIkyrWwzB08LHomvHmEEOnEriUJEC9veK4Ht1BTfcWUXSHyymseTs7uB6dAeeY0UbsYgQU/7nM79VHoQNjWG7rVaSl1iAVkGl5YYm304Or0al0rGdKIUQZRZeqC+gOSBA+CB2qzeqNGrkr6F5Z4Y2Wd73s8O52cWw5vxmdxIpIwUdplm/fwCFpbEN8jg5J6Ao6w6n481J/mN2R2Zv9N8mDCDqSIFdJMaTYwGDS/EHoGpYdwpONsbxlN7fm20fBEXXmnX2UV8h0Qlc/hIZHZhURDVdCBP3jIkoNDI8KB8hDdIhARVNEOl5v7bFcnyvESaZWflJ+CU8R1ipF5aF7K8G6El0NnRCHVHJCkLILnJZfUqvFONlEqt7Wx7gKnTa6PArxRY7wAtlpG3Eg/Cz7g5OeekvIuwIdoFljfui15Mo61CxJyIvXjkgb0kUfeXy0r1NYWcG3z7N22FZ4eOej+8PFRgQtmWN+IHB0j5MQ2gdCDpsQvHr2WfZW/e9HtzNiMkt88PPgncEm16IDF+If8GNPeDvqOP0kKu1lBnwKYSm/xQPKbkWrF5FJRU0Duz2/T/XzMD+W3VypWZN/KL6ZvX7Fz/UuL8FZFHJMm9g9YXFQH4WfPDTU75ESdMHyqLX5oGtrSGt/G//c+mUoNrv9dXZ3UKnVxt+Yl3gyz8SOA2yDbQo5ZgmWl2Kh01VnS85QS47MAF0/Aus33ZpXHNc4hfVRvDPtcVyhFdwZQ0VLPwk0zGXsxvThjB+rAvc2TFYdLbCq2JWXfPYYyz9ydFByRHKLwb38q1HLQU7vUTO2wBtLHxnbkubjp/TJiu359I6IQlFkzD/UwRERVueM3HdUF33hkC2N3O4b9LkioR07ffmsPo5OztJPSt0R8qxFCLaqp5OUUTu8H/1DFBumnYJeOSoKMhfPTKPoXFizSZV7N11wM6lshkot9o0VqMFGhuDF1SlA0zu/fdGPo928gu4PYYHj2IhkfI6v9wvLdJqv2IpyJtFSk1UVEUbyjBo9ay3tzvFhvQqPoOO7urQzOWQ/MzxtlU+HUJ+t+22RpZoP4d8PqDkIbmckXI9kwuXe+mp0mA5SOSEb007uG542tv1IDoEe6KJWhQGPweU6llIH3IDkgGOtgkJzfSU6ldowR3szRc5kMU53BE5/rn7S7BHICfh6wI8fXoxSNe9NnrJ542UzVkFqsu5V11h6hXK2hIGWKqiu99XSO79EeZ01KwVDR5X1lsWcRFXzOjI98AdAxOo0OZKrNUq/QAdTfnB5eorVwxj2zcYVYv3O7WsTIioTuDLxjDHmace1NZ47HhEp3iUPb/1ZHWwd6YLWK+gch0ynjs5+akpQdC3ZI+R3MZmhyXI5GA845tINVUBHJ3vGl+sG7zIEdzarPejaJZs0Svrmdsfu4GHDftPEDhHPf1t6kIspgxp0NK6gp8JHtKgGJF61sY9K/ClyZ0yNoB3PinnGDJ2NP7M3DsPcLTJKBpaO2qLbqNyQY6mniYrO2AM+Y2SnG4VyiqPD9RTHppjp+ehqrvfnMq428wUHDMPMjscRvtbc3Dypp2mUwqCDhkjryYDcheg6MQZw8E8pV+2O2eKiYqb0ZDMSsajEOo3Hs7G6NdD0VK9ucU3VoOz6msxgSZKs7IW2kT1aDXsMqlSOLc1kZ24/9JPTCiyfzT8HMeUHEo2Sj3QqQNePaJEADfH9+lCF6Eq/iDgwYYYous+23xHrNZgoVjnh0n65ySlJtT1bTok30ameZgIqcmfg9FuJWDuy7O3ebNKOWR6h++OUXwP4GzG1w3ZkKLZDDF2RsynuE0QH8nFaHm2gLfxaJlYh9hPp4bStV9GBlNEJMDF1w9hpbZbjM1gSJ6nfcOEJ3bCcf40PIJZ7v1MVzmNM6FS6QrW6udMWenZ+jTieWra7dLQ755Hi+Lwquki/Ra35LIbYV5sIeJ9ftCUW03PVjnxWept38ULr79+qXzJ4vb1DuoUIun+wefHV7hra94M9XncRG40RbInmrTCIqs+xRJNaa3lNayzSYhvRqTTiEsuLeAAsIrvxgO6ZonGYjpgnXndQgX47msZcs3ouOmjbLNvMC3NOCthNIXjTe01N2GGewGwml91ky8euaRiHI14OnUz9lbvJ2SAIL5x3vLttTVygFIuqOYTFq5wvfsnyFjJ26MYpMD+OuzR/qLWuR9TEjVIPBZg3kUfo0LG47vYt6nBJeAsZW3QwU+yfPHTfoVH2aoDQfQkcaFtgitWxsU/LffFBSzkupNdPgwJ0LSlAzXjcqFlX1+F/G04WS0WVJ+BYFUVnyydLk3ChZmKQu8BKdSA75qfuuaPYtkXx9bkStnxJx2KDu3gyMCPD0RpmOYtzvKlTn05FBOVCwvebXyFTpp+5LaPTLrwaNeqkZ8JZm7+E9pq+kriuSWUmhHWbwTaQ9ta8aEoriCkw9bS5eJ/OZFB+uS3z9sRPam486jm6ASQ7RSMbPEDnPk+jz4IaqumIT79gckrk8WGRQt2YjEojmp2ENx2r2N6WbVoCm0TtmnLWCa3sqBQDnyhgjDcFlcb+HGjpGrRIO74GKb5MnDUH6JR/lELuhCzStmhtw9fwZ/b2knItSrXTvmY1oeLOs+LIAz1yOSdme5yUxb+Bg/XOOLuwfpYyRWVNtSLbMV4/aGolUXffxHVnHjaiaMpjWvEpplaP1ERS3rQVk+s8jq7TVmahu0hfdt6rGpsBYxNBPNJr3GfVATdmjSprEo/Y/ivmk2D4Wl3E0R3Byg4WRZMtpGhRDadz9pT/3ccHRJCfSxPhDV+slwTUoVOEGtjbz788/3BadiWNyepqbOcUbb7ZZIV94uhkh1G9Uc3B6z8yOg3n0ZP63dTEZOllrFhs2esYR1HcKzB28UXKR+Q8QfHLNQxen5upo/pE6Jy9UexupmodrIuOPbSxiuWs1li/ONH3lfTyrGjMs7x+CT9U6D8xSjGmkIPxAds10sY0X2jvyoU321gD72wPZBUYg5VfvbMpCaxdHKKys7svxVeIYvN4ixoJm7bdu3FeAVJ7hiK5tWabmzFbbWclSGUDQ4SjtORs3A8T53iG3k3r/iRdN4P7YOo0ZmmXGVC4taMoXdyV2hnJ7y+h0zbRDsGwxKx0f8opONnzJhijvlt21g5mxg2j5Po2zzdt7wVxuv7JtSzQZdN4L8DiXqmeLLi87vgklGm+cuctI3/zU74xoYOUTnLFNOEG7Vx4Vi10SALxmozpJ8S/NLjhzzeGJHBlQWSzVg2lHTkdqNg+EVYIilOjsiEDGj8I/Mx9XL8xKF60XNbb47fduKLaRL/5ljtNlApG7i5NiAEXtlyKonzMQLVqUPVk8pipIWijVMm8OM9htSarsZ41lGl3ARyuirHhTNKaWtWUlaQ9w5hMx7AdzbG6UcEQTzk73KPuluEccgUdJVKowm5M8h8zG0ajfjksRp7AFtqwGDmp8d1t/CxsdjRDlbI4LVPA1L8jjhVxinwGjm0kGHmy1ZiiDhuMhVxBJhedATCv/HVZyB9hvbuoqJn/Cjj+/2JZ3QMHJIrp+ZgIdqRWveZm8zQ+P+cKOrPmjk/BG5bg7CH38hSnpjINMNv345kLWv5zbAa43HoHM+7Au4k05v1vqCqdia/RUFIuu9H9YfElBQyX2vCaQkw3RkOvZTi/w+FuWPBAY9HtJXQ1HA2ps+wBGhOv2kg/gGP9U1BVm7efHf0bnNHpsHPz65i5NABYN2gAqeP+4mmK/GzyQGPPthVXEcGRsdV1tzxXgrMlIlvuVXfUFV22vex+scDHEIbDfCiX+inagZzNBcDZxJymsSMyuo+BG1tzM3jl+cVlz4JSF5ScqrR//rr/6t50YkqPcdzcrsyiN1rIDgfXvuMECcY+Vy+puNlMg6ll7vP5YmIzlR2yYN3+15+nGrPWUj+aS5tL5f18vTXZNZJMhQTnaE+3/BqMqkcqORTFsOCVnfNqfLkD406GZ3e5x0xMfj2dz1l2PH779txPH3+BMrnkFcZpcZHTwezIiaMBOaPTGLOb1d9uOIOneivAqrrqZx9MGtMX0YE9lhYv44KuN6OgHrmwhH18/bMG5av+LRc1Sy6hq00u1/liP9M0pfHi1B1A/hbBlstHl96qN4M76WA6bpYrgLia1F4N8LmepiZssTyeKi9+FGSAxO/XZm+Ctt3ZASpTjJRx2aHk+HzemlzfaTlrM9gZCzU/haOfBxmJpx5TTPvjtTodSaIKOqdenq3BIe/yPAc99QTHsU3pnyvv882vm13n93OcbnrxIxLgYhvo2DhJ9YDXS/9cFNlG+aNlcP1kZdNMU2RTe3C9da48zudP8ZR4IVOmzQIeX7gLXptRJXR/Xhuq9Ht3drAl9sbfXDk2oQsaCdZqUymnAdpXz0cuT6U2ylcuDe6EjrWjrHBCvuwGI7INM47c69zamUDlZsrdQlDQ7/D8Jb8CnWtmlvbcGYcrx5Gtx+NU1Hgsd9j3YrNJZkcsxi3ES5kF83KPx0dqIXqb/M9Fc2UtV7hYRX/8mxiHjd1k0N8qgqqa5eG3kVSe+A2kQkxTKLxB18HATLlQ6R/pmLYKeE9Es53bxG6Yzd3gaJAWP4396Km22tjxAeX5DC0J+JI983fTQScRMvmM7liKsGwI7c4x/n0RjAadsMPsx2SKe7TjPku8M7g9S+3hzIOWtoetQBsk4fTpP7I8Ir9dFM6QuZP2fREpz6payflEc8slzq5NPIe2T+YFKAtOWabfR6zLouuDCdEIOqQp/0rdjmCZns7/G+XjG2y9+TnxTpEKGoQA9U3axsWk8ggD3jC6IZyWCtCVRMXisqss9QfbMUfW+5X1YdzTK7QL6tko/U3P3TP5n9gh/BOja8Mp0Qi6HU9w7gPZlV6Zp+yAizY7/mcKjfhNQI8+Px8aqc/LzJnHZj8sumJFdr6UysL6BRSxBmPv8VCMsJCN5cocHR4Thd0TpNL5Crrtit0t0LVUgYSyKzZzp6dg8X2c55i+psgs8ZiEWbTKIvVDdtlnj3N0JVWk++CbAz8mS72Y3M4zn//C5zy15Q+wMmtcflURw/sLoYNr4p1BR9Qy4rMiCetYgKND0jA6ZPf6OVbzmlDfJhF0m+tzBaLbUauvDZcuwm+5uRIMf+sLvZPGH61EAxzFPrLBkUnnyVXoqAOSLHFkO9xlGK4a2wTuEpMLuA96sEXtUrfbMunDZ82qRS9iPeE4OvSL3RJdxXJaO8lAH6A5WE5yWfjVBfrO8iZshKFmIRZqVtChX2yzcOkk2k9geI3lq430WgbzG+4Hem8V89l1BhWgI79YvBkGfn5hHZmLhF+U/UJKYllnG2xls+MNlhF0bUy1K+h2Ibqd2G77oO+WDK5pfqJvQHHMy1zi6xaxuKcldhF0+5haVtBFBF30wzCExlu585qT9/XewvWG5+gqswJmiyLGAoRY6S5G0LUBuq1DPddLtbfPf5HToFEP9sn9fJbSptoqlisysZIrZugGl/Gz0CkI3bxDaZ3HqEVOjcRhY1U72wlHgdDvM5crgki4JruAJnaFo3jtgvPxOpU/yFOIqeTwbKOLb3DKs8Vr6GBwTjBH1+Zupe0CHdm4eXcz1RUFG/jCg6wkt8t4bNFtQtUG6HbOKBbobCTplksQXzY+myzZJ1oYRGwDX1xukAN06M0Busopv23nAbcYOV4+9wpTV/f4oXqq1IajqLrdQlGtXXmYexbPHfclF6vd5Wp721e5rdEXtFiM/Sl/CaOkfNvzMNTINVvCkAVHH8XYW/MzCJhrX+JQAsQ6ZPFORZm88eqSW1+3+jVSLi0+BF1xm7XgjmRX0kBtt4IOzaLDN5Q0D/C+n+V5PzrYlp0wqTRmbDBgaKi6Ho9WMJtsxfsk8G7NDvi9ChyjN262J0mheLrSsvnOxCDzrwkXSVaVpcH3fyq7jsSxE/tS9IWJX9vO/L8AJgWIbidKI9m9Db1D8W50w7t8YIuFm0kHYlcKQEntTXLgmVFEl/Tb1rw69BS9xfvt7j0fzVF8phwwVVZeijLH8J+5HABsjkb7VUtKHd7l0TvRfjJ5rn/7J7f4xRRgdCTBBzAo233OvBMTZmZ0uh3wO19b8R4JmATVfVoOX1xpd/tNBsku38Fm1+XGP9oM+1bci83zvCw3ZIKbTZ7AxjzxHr0O+IvpmAJzzHJXXpQQ3QXTIz7gq9Pf9D77jjddZcmNuk/BoeW9XMgCPyWf7vn6Xyd10XZrhelkAAAAAElFTkSuQmCC" alt=""></div>
          <div class="brand-copy"><strong class="wordmark">ROVEX</strong>
            <small>${esc(me ? me.tenant_name : "إدارة الأعمال")}</small></div>
        </div>
        <span class="nav-current">${esc(curLabel)}</span>
        <nav class="nav">
          ${nav.map(([href, key, label]) =>
            `<a class="nav-link ${(key === activeKey || (key === "banks" && inBanks) || (key === "acct" && inAcct)) ? "active" : ""}" href="${href}">${label}</a>`).join("")}
        </nav>
        <div class="sidebar-foot">
          <a class="user-chip" href="account.html" title="الحساب وكلمة المرور">
            <div class="user-name">${esc(me ? me.full_name : "")}</div>
            <div class="user-role">${role}</div>
          </a>
          <button class="btn btn-ghost btn-sm" onclick="signOut && signOut()">خروج</button>
        </div>
        <button class="nav-toggle" type="button" aria-label="القائمة" aria-expanded="false" aria-controls="nav-panel">
          <span></span><span></span><span></span>
        </button>
      </aside>
      <div class="main"><main class="content" id="content"></main></div>
    </div>
    <div class="nav-backdrop" id="nav-backdrop" hidden></div>
    <nav class="nav-panel" id="nav-panel" aria-hidden="true" aria-label="القائمة">
      <div class="nav-panel-head"><strong class="wordmark">ROVEX</strong>
        <button class="nav-close" type="button" aria-label="إغلاق القائمة">×</button></div>
      <div class="nav-panel-links">
        ${nav.map(([href, key, label]) =>
          `<a class="nav-link ${(key === activeKey || (key === "banks" && inBanks) || (key === "acct" && inAcct)) ? "active" : ""}" href="${href}">${label}</a>`).join("")}
      </div>
      <div class="nav-panel-foot">
        <a class="user-chip" href="account.html"><div class="user-name">${esc(me ? me.full_name : "")}</div>
          <div class="user-role">${role}</div></a>
        <button class="btn btn-ghost btn-sm" onclick="signOut && signOut()">خروج</button>
      </div>
    </nav>`);
  document.querySelector(".shell").classList.add("ready");
  /* نفس سلوك شريط ui.js على التابلت والموبايل: زر قائمة ولوحة منسدلة */
  (function wireBanksNav(){
    const toggle = document.querySelector(".nav-toggle");
    const panel = document.getElementById("nav-panel");
    const backdrop = document.getElementById("nav-backdrop");
    const close = document.querySelector(".nav-close");
    if (!toggle || !panel || !backdrop) return;
    const open = () => { document.body.classList.add("nav-open"); panel.setAttribute("aria-hidden","false"); toggle.setAttribute("aria-expanded","true"); backdrop.hidden = false; };
    const shut = () => { document.body.classList.remove("nav-open"); panel.setAttribute("aria-hidden","true"); toggle.setAttribute("aria-expanded","false"); backdrop.hidden = true; };
    toggle.addEventListener("click", open);
    if (close) close.addEventListener("click", shut);
    backdrop.addEventListener("click", shut);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  })();
  const c = document.getElementById("content");
  if (c) {
    c.insertAdjacentHTML("beforebegin",
      `<div class="mod-tabs">${MOD_TABS.map(([href, key, label]) =>
        `<a class="${key === active ? "on" : ""}" href="${href}${BQ.get("date") ? "?date=" + BQ.get("date") : ""}">${label}</a>`).join("")}</div>`);
  }
}

function head(eyebrow, title, sub, actions, headline) {
  const hn = (headline && headline.value !== undefined && headline.value !== null && String(headline.value).trim() !== "")
    ? `<div style="margin:10px 0 2px"><span style="display:block;font-size:11.5px;font-weight:800;letter-spacing:.08em;opacity:.78">${esc(headline.label || "")}</span><b style="font-size:clamp(24px,7.5vw,34px);font-weight:800;letter-spacing:-.6px;direction:ltr;display:inline-block;line-height:1.25">${esc(String(headline.value))}</b></div>`
    : "";
  return `<div class="page-head">
    <div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${hn}
      <p class="muted">${sub || ""}</p></div>
    <div class="page-head-side">${actions || ""}</div>
  </div>`;
}
const panel = (title, body, side) => `<div class="panel">
  ${title ? `<div class="panel-head"><h2>${esc(title)}</h2><div>${side || ""}</div></div>` : ""}
  ${body}</div>`;
const alertBox = (m, ok) => `<div class="alert ${ok ? "alert-ok" : ""}">${esc(m)}</div>`;

async function call(fn, args) {
  try {
    return await rpc(fn, args || {});
  } catch (e) {
    const box = document.getElementById("err");
    if (box) { box.innerHTML = alertBox(e.message || "تعذّر تنفيذ الطلب."); box.style.display = "block"; }
    throw e;
  }
}

function dateBar(value, extra) {
  return `<div class="panel"><form class="form stmt-bar" method="get">
    <div class="form-row"><label>تاريخ الموقف</label>
      <input type="date" name="date" value="${esc(value)}"></div>
    ${extra || ""}
    <button class="btn btn-primary" type="submit">عرض</button>
  </form></div>`;
}

function boot(fn) {
  document.addEventListener("DOMContentLoaded", async () => {
    const b = document.getElementById("boot");
    try {
      const meP = rpc("me", {});
      banksShell(document.body.dataset.tab || "", null);   /* الهيكل فورًا */
      if (b) b.remove();
      const me = await meP;
      applyMe(me);
      await fn(me);
    } catch (e) {
      if (b) b.innerHTML = alertBox(e.message || "تعذّر تحميل الصفحة.");
    }
  });
}

/* ---- بصمة البناء + تسجيل عامل الخدمة ---- */
window.ROVEX_BUILD = "101246b";
/* ختم البناء في الفوتر يقرأ رقم البناء الحقيقي من sw.js — نفس الرقم اللي بيتغيّر مع كل رفع */
(function () {
  function paint(v) {
    window.ROVEX_BUILD = v;
    var el = document.querySelector(".build-tag");
    if (el) el.textContent = "build " + v;
  }
  try {
    fetch("sw.js", { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /const\s+BUILD\s*=\s*"([^"]+)"/.exec(t || "");
      if (m && m[1]) paint(m[1]);
    }).catch(function () {});
  } catch (e) {}
})();
/* الـservice worker اتشال نهائيًا (قرار محمد): البرنامج بيقرأ من الشبكة كل مرة.
   أي تسجيل قديم بيتشال، وأي كاش ROVEX قديم بيتمسح — عشان مفيش صفحة قديمة تفضل شغالة. */
(function () {
  try {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      rs.forEach(function (r) { try { r.unregister(); } catch (e) {} });
    }).catch(function () {});
    if (window.caches && caches.keys) {
      caches.keys().then(function (ks) {
        ks.forEach(function (k) { if (k.indexOf("rovex-") === 0) { try { caches.delete(k); } catch (e) {} } });
      }).catch(function () {});
    }
  } catch (e) {}
})();
document.addEventListener("DOMContentLoaded", function () {
  setTimeout(function () {
    var f = document.querySelector(".sidebar-foot");
    if (f && !f.querySelector(".build-tag")) {
      var d = document.createElement("div");
      d.className = "build-tag";
      d.style.cssText = "font-size:10px;color:#55657a;margin-top:6px;direction:ltr;text-align:right";
      d.textContent = "build " + window.ROVEX_BUILD;
      f.appendChild(d);
    }
  }, 900);
});

/* ---- الثيمات: ثلاثة مجموعات متغيّرات على :root، والاختيار محفوظ لكل جهاز ----
   لا يتغيّر أي شيء في الصفحات: كل الألوان تُقرأ من هذه المتغيّرات أصلاً.
   الطباعة تبقى أسود على أبيض في كل الثيمات. */
(function () {
  var THEMES = {
    default: null,   /* الثيم الحالي كما هو في styles.css */
    dark: {
      "--g-bg": "#11161d", "--g-bg-soft": "#161d26", "--g-panel": "#1b232e", "--g-panel-2": "#212b37",
      "--g-line": "#2c3846", "--g-line-soft": "#242f3b",
      "--g-text": "#e8eef5", "--g-text-dim": "#a9b6c4", "--g-text-mute": "#8391a1",
      "--g-teal": "#2ec4ac", "--g-rose": "#ff7d95", "--g-amber": "#e0a83c", "--g-violet": "#9aa0ff"
    },
    warm: {
      "--g-bg": "#fbf7f0", "--g-bg-soft": "#f4ede1", "--g-panel": "#ffffff", "--g-panel-2": "#faf4ea",
      "--g-line": "#e2d6c3", "--g-line-soft": "#efe6d8",
      "--g-text": "#1a1410", "--g-text-dim": "#5b4c3d", "--g-text-mute": "#6a5946",
      "--g-teal": "#0b6b52", "--g-rose": "#a41f38", "--g-amber": "#8a5a00", "--g-violet": "#4a3fa8"
    }
  };
  var LABELS = { default: "الحالي", dark: "داكن", warm: "دافئ" };

  function stored() {
    try { return localStorage.getItem("rovex_theme") || "default"; } catch (e) { return "default"; }
  }
  function apply(name) {
    var root = document.documentElement;
    var set = THEMES[name] || null;
    /* امسح أي متغيّر وضعه ثيم سابق */
    Object.keys(THEMES.dark).forEach(function (k) { root.style.removeProperty(k); });
    if (set) Object.keys(set).forEach(function (k) { root.style.setProperty(k, set[k]); });
    root.setAttribute("data-theme", name);
    try { localStorage.setItem("rovex_theme", name); } catch (e) {}
    document.querySelectorAll("[data-theme-btn]").forEach(function (b) {
      b.classList.toggle("btn-primary", b.getAttribute("data-theme-btn") === name);
    });
  }

  /* بعض الألوان في الأنماط مكتوبة صريحة (أبيض، أخضر، أحمر). هنا تُعاد إلى متغيّرات الثيم
     حتى يبقى النص مقروءًا والمؤشرات (أعلى/أقل من البادجت) مميّزة في الثيمات الثلاثة. */
  var fix = document.createElement("style");
  fix.textContent =
    'html[data-theme="dark"] .user-chip{background:#1b232e;border-color:#2c3846;color:#e8eef5}' +
    'html[data-theme="dark"] .user-chip:hover{background:#212b37;border-color:#3a4a5c}' +
    'html[data-theme="dark"] .pos,html[data-theme="dark"] .amount.pos{color:#2ec4ac}' +
    'html[data-theme="dark"] .neg,html[data-theme="dark"] .amount.neg{color:#ff7d95}' +
    'html[data-theme="dark"] th{background:#212b37;color:#c8d4e0}' +
    'html[data-theme="dark"] .card .basis,html[data-theme="dark"] .empty-note{background:#1f2833;border-color:#2c3846;color:#a9b6c4}' +
    'html[data-theme="dark"] .pill-on{background:rgba(46,196,172,.18);color:#7ff0dd}' +
    'html[data-theme="dark"] .pill-off{background:rgba(255,125,149,.16);color:#ffb3c1}' +
    'html[data-theme="warm"] .pos{color:#0b6b52}' +
    'html[data-theme="warm"] .neg{color:#a41f38}' +
    'html[data-theme="warm"] th{background:#f4ede1}';
  document.head.appendChild(fix);

  /* الطباعة: ورق أبيض بحبر أسود في كل الثيمات */
  var st = document.createElement("style");
  st.textContent = "@media print{html,body{background:#fff!important;color:#000!important}" +
    "body *{background-image:none!important;box-shadow:none!important}" +
    ".sidebar,.nav,.no-print{display:none!important}}";
  document.head.appendChild(st);

  function mount() {
    var foot = document.querySelector(".sidebar-foot");
    if (!foot || foot.querySelector(".theme-pick")) return;
    var box = document.createElement("div");
    box.className = "theme-pick";
    box.style.cssText = "display:flex;gap:4px;margin-top:8px;flex-wrap:wrap";
    Object.keys(THEMES).forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost";
      b.style.cssText = "font-size:10.5px;padding:2px 6px";
      b.textContent = LABELS[k];
      b.setAttribute("data-theme-btn", k);
      b.addEventListener("click", function () { apply(k); });
      box.appendChild(b);
    });
    foot.appendChild(box);
    apply(stored());
  }

  apply(stored());
  document.addEventListener("DOMContentLoaded", function () { setTimeout(mount, 1000); });
})();

/* ===== ROVEX perf: كاش القراءات الثقيلة + بدء قراءات الشاشة قبل طلبها (2026-12-20) ===== */
(function () {
  try {
    Object.assign(RPC_CACHE_TTL, {
      my_avatar: 300000,
      dashboard_bundle: 300000, dashboard_bundle_fast: 120000, customer_grade: 300000, customer_grades: 300000, customer_grades_fast: 60000, customer_credit_proposals_fast: 60000, customers_list_fast: 30000, rep_grades_fast: 60000, cashflow_bundle_fast: 60000,
      customer_credit_proposals: 300000, weekly_overdue: 300000,
      overdue_weeks_summary: 300000, collections_day: 300000, invoices_list: 300000,
      invoice_years: 900000, rep_grades: 300000, balance_sheet: 300000,
      income_statement: 300000, cash_flow_direct: 300000, bank_accounts: 900000,
      customer_detail: 300000
    });
  } catch (e) {}

  /* الحاجات القابلة للتغيير: كاش قصير 30 ثانية — عشان تعديل عميل أو فاتورة يبان فورًا */
  try {
    Object.assign(RPC_CACHE_TTL, {
      customers_list: 30000, invoices_list: 30000, customer_detail: 30000,
      weekly_overdue: 30000, expenses_list: 30000, customer_grades: 30000,
      customer_grade: 30000, collections_day: 30000
    });
  } catch (e) {}

  /* نفس النداء مرتين في نفس اللحظة = طلب شبكة واحد */
  var _orig = rpc, _inflight = {};
  window.rpc = function (fn, args) {
    if (!RPC_CACHE_TTL[fn]) return _orig(fn, args);
    var k = fn + ":" + JSON.stringify(args || {});
    if (_inflight[k]) {
      /* لو الطلب الجاري فشل، اللي مستنيه يعيد المحاولة لوحده مرة واحدة بدل ما يعلّق */
      return _inflight[k].catch(function () { return _orig(fn, args); });
    }
    var pr = _orig(fn, args);
    _inflight[k] = pr;
    /* النداء الجاري يفضل مربوط بنتيجته طول عمر الكاش: الصفحة تطلبه تاني فترجع نفس الوعد بدل طلب جديد */
    var done = function () { setTimeout(function () { delete _inflight[k]; }, (RPC_CACHE_TTL[fn] || 0) > 0 ? Math.min(RPC_CACHE_TTL[fn], 30000) : 30); };
    pr.then(done, done);
    return pr;
  };

  var today = new Date().toISOString().slice(0, 10);
  var qs = new URLSearchParams(location.search);
  var page = (location.pathname.split("/").pop() || "index.html");
  var go = function (fn, args) {
    try { var x = window.rpc(fn, args || {}); if (x && x.catch) x.catch(function () {}); } catch (e) {}
  };
  try {
    go("me", {});
    if (page === "dashboard.html") {
      go("dashboard_bundle_fast", { p_date: today });
      /* التقييمات وحواف الائتمان مستقلّة عن الـbundle: تبدأ مع أول الصفحة مش بعده */
      go("customer_grades_fast", { p_as_of: today });
      go("customer_credit_proposals_fast", { p_as_of: today });
    } else if (page === "customers.html") {
      var _pq = qs.get("q") || "";
      go(_pq ? "customers_list" : "customers_list_fast", { p_q: _pq });
      go("customer_grades_fast", { p_as_of: today });
      go("customer_credit_proposals_fast", { p_as_of: today });
    } else if (page === "customers-dashboard.html") {
      go("customers_list_fast", { p_q: "" });
      go("weekly_overdue", { p_report_date: today, p_from: null });
      go("collections_day", { p_date: today });
      go("overdue_weeks_summary", { p_as_of: null });
    } else if (page === "weekly-overdue.html") {
      var rd = qs.get("d") || today;
      go("weekly_overdue", { p_report_date: rd, p_from: null });
      go("customer_grades_fast", { p_as_of: rd });
    } else if (page === "invoices.html") {
      go("invoice_years", {});
      go("invoices_list", { p_year: Number(qs.get("y") || new Date().getFullYear()), p_q: qs.get("q") || "", p_status: qs.get("s") || "" });
      go("customer_credit_proposals_fast", { p_as_of: today });
    } else if (page === "customer-grades.html") {
      go("customers_list_fast", { p_q: "" });
      go("customer_grades_fast", { p_as_of: qs.get("d") || today });
    } else if (page === "rep-grades.html") {
      go("rep_grades_fast", { p_as_of: today });
      go("customers_list_fast", { p_q: null });
    }
  } catch (e) {}

  /* لو الشاشة فضلت على «جارٍ التحميل» أكتر من 20 ثانية: بلّغ بدل ما تفضل معلّقة */
  setTimeout(function () {
    var b = document.getElementById("boot");
    if (!b || !b.parentNode) return;
    b.classList.remove("skeleton");
    b.innerHTML = '<div style="padding:18px;text-align:center;font-size:14px;color:#b42318">تعذّر جلب الرقم — ' +
      '<a href="#" onclick="location.reload();return false" style="color:#0f8b7a;font-weight:700;text-decoration:underline">إعادة المحاولة</a></div>';
  }, 20000);
})();

/* الهيكل يُرسم قبل me: الاسم والدور بيتحطّوا لما توصل، مش قبل الرسم */
function applyMe(me) {
  if (!me) return;
  window.__me = me;
  var tenant = me.tenant_name || "إدارة الأعمال";
  Array.prototype.forEach.call(document.querySelectorAll(".brand-copy small"), function (el) { el.textContent = tenant; });
  var name = me.full_name || "";
  Array.prototype.forEach.call(document.querySelectorAll(".user-chip .user-name"), function (el) { el.textContent = name; });
  var role = (typeof roleLabel === "function") ? roleLabel(me.role) : ({ owner: "مالك", accountant: "محاسب", viewer: "مشاهد" }[me.role] || "");
  Array.prototype.forEach.call(document.querySelectorAll(".user-chip .user-role"), function (el) { el.textContent = role; });
}


/* ===== الشريط العلوي الموحّد + الثيم على كل الشاشات ===== */
(function () {
  if (window.__RXTOPLOAD) return;
  window.__RXTOPLOAD = 1;
  try {
    var s = document.createElement("script");
    var self = document.currentScript || document.querySelector('script[src*="b-"]');
    var q = (self && self.src && self.src.indexOf("?") > -1) ? self.src.slice(self.src.indexOf("?")) : "";
    s.src = "rx-top.js" + q; s.defer = true;
    (document.body || document.documentElement).appendChild(s);
  } catch (e) {}
})();
