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
  my_avatar: 300000,        // صورة البروفايل: ثابتة تقريبًا، وتتفرّغ مع أي كتابة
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

/* وقت البيانات: متى قُرئت من قاعدة البيانات، لا متى رُسمت الشاشة.
   الكاش يخزّن وقت الجلب، فالتاريخ المعروض على الشاشة هو تاريخ الرقم نفسه. */
const DATA_AT = {};
window.RPC_DATA_AT = DATA_AT;
function markAt(fn, ts) { if (!fn || !ts) return; DATA_AT[fn] = DATA_AT[fn] ? Math.min(DATA_AT[fn], ts) : ts; }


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
    markAt(fn, box.at);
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

var DELETE_FN = /(delete|cancel|remove|void)$/i;
var ALREADY_CONFIRMED = { cancel_collection: 1, invoice_delete: 1, supplier_check_plan_delete: 1, supplier_cleanup_delete: 1 };
async function rpc(fn, args) {
  if (DELETE_FN.test(String(fn)) && !ALREADY_CONFIRMED[String(fn)]) {
    var okDel = false;
    try { okDel = window.confirm("\u0645\u062a\u0623\u0643\u062f \u0625\u0646\u0643 \u0639\u0627\u064a\u0632 \u062a\u0646\u0641\u0651\u0630 \u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064a\u0629\u061f \u0627\u0644\u062d\u0630\u0641 \u0648\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0645\u0628\u064a\u0631\u062c\u0639\u0648\u0634."); } catch (e) { okDel = true; }
    if (!okDel) { noteBox("err", "\u0623\u0644\u063a\u064a\u062a \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u2014 \u0645\u0641\u064a\u0634 \u062d\u0627\u062c\u0629 \u0627\u062a\u063a\u064a\u0631\u062a."); throw new Error("cancelled by user"); }
  }
  const cached = cacheRead(fn, args);
  if (cached) { if (window.ROVEX_NOTES_FROM_CODES) window.ROVEX_NOTES_FROM_CODES(cached.data); return cached.data; }
  let data;
  try {
    data = await rpcFetch(fn, args);
  } catch (e) {
    if (WRITE_FN.test(String(fn))) noteBox("err", "\u0641\u0634\u0644 \u0627\u0644\u062d\u0641\u0638: " + ((e && (e.message || e.hint || e.details)) || String(e)));
    throw e;
  }
  if (WRITE_FN.test(String(fn))) noteBox("ok", "\u062a\u0645 \u0627\u0644\u062d\u0641\u0638 \u2014 " + String(fn).replace(/_/g, " "));
  if (window.ROVEX_NOTES_FROM_CODES) window.ROVEX_NOTES_FROM_CODES(data);
  markAt(fn, Date.now());
  cacheWrite(fn, args, data);
  if (!RPC_CACHE_TTL[fn]) cacheClear();   // كتابة: كل ما بعده يُقرأ من جديد
  return data;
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
/* Shared formatting and the page shell. */

const moneyFmt = (d) => new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtMoney = (v) => moneyFmt(0).format(Number(v || 0));
const fmtMoney2 = (v) => moneyFmt(2).format(Number(v || 0));
const fmtPct = (v, d = 1) => Number(v || 0).toFixed(d) + "%";
/* the suppliers module calls its formatters by their own names; these are thin
   aliases over the shell's, so each rule has exactly one implementation */
const m2 = fmtMoney2, m0 = fmtMoney, pct = fmtPct;
const cur = (v, c) => fmtMoney2(v) + " " + (c || "ج.م");
const dt = (v) => fmtDate(v);
function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v + (String(v).length === 10 ? "T00:00:00" : ""));
  if (isNaN(d)) return "—";
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const NAV_MODULES = [
  { type: "link", href: "dashboard.html", key: "dash", label: "لوحة الإدارة" },
  { type: "link", href: "position.html", key: "position", label: "الموقف المالي" },
  { type: "module", key: "customers", label: "العملاء", href: "customers-dashboard.html", sections: [
      { label: "بيانات العملاء", links: [
          { href: "customers-dashboard.html", key: "custdash", label: "داش بورد العملاء" },
          { href: "customers.html", key: "customers", label: "كل العملاء" },
          { href: "period-compare.html", key: "periodcmp", label: "المقارنات الزمنية" },
          { href: "statement.html", key: "statement", label: "كشف حساب عميل" },
          { href: "customer-360.html", key: "c360", label: "ملف العميل" } ] },
      { label: "الفواتير", links: [
          { href: "invoices.html", key: "invoices", label: "الفواتير" },
          { href: "invoice-import.html", key: "import", label: "استيراد فواتير" } ] },
      { label: "التحصيل", links: [
          { href: "collections.html", key: "collections", label: "التحصيل" } ] },
      { label: "المتأخرات", links: [
          { href: "due-schedule.html", key: "due", label: "جدول الاستحقاقات" },
          { href: "upcoming-dues.html", key: "upcoming", label: "الاستحقاقات القادمة" },
          { href: "weekly-overdue.html", key: "weekly", label: "التقرير الأسبوعي" },
          { href: "weekly-control.html", key: "wcontrol", label: "اعتماد الأسابيع" },
          { href: "delay-manual.html", key: "delay", label: "أسابيع التأخير" } ] } ] },
  { type: "module", key: "banks", label: "البنوك والخزينة", sections: [
      { label: "اليومي", links: [
          { href: "banks.html", key: "banks", label: "الحسابات والأرصدة" },
          { href: "bank-daily-entry.html", key: "entry", label: "الإدخال اليومي" },
          { href: "bank-daily-report.html", key: "report", label: "التقرير اليومي" },
          { href: "bank-due-checks.html", key: "checks", label: "الشيكات المستحقة" } ] },
      { label: "الكشوف والمطابقة", links: [
          { href: "bank-statement.html", key: "statement", label: "كشوف الحسابات" },
          { href: "bank-import.html", key: "import", label: "استيراد الكشوف" },
          { href: "bank-connectivity.html", key: "conn", label: "مركز المطابقة" },
          { href: "bank-settlements.html", key: "settle", label: "تسويات الشبكات" },
          { href: "bank-rates.html", key: "rates", label: "أسعار العملات" } ] },
      { label: "التسهيلات", links: [
          { href: "credit-facilities.html", key: "facilities", label: "التسهيلات المصرفية" },
          { href: "facility-open.html", key: "fac_open", label: "مضاربة جديدة" },
          { href: "facility-cheques.html", key: "fac_cheques", label: "صرف الشيكات" } ] } ] },
  { type: "module", key: "cashflow", label: "التدفقات النقدية", sections: [
      { label: "السيولة", links: [
          { href: "cash-flow.html", key: "cashflow", label: "مركز السيولة" },
          { href: "cash-flow-details.html", key: "cashflow_details", label: "الحركة التفصيلية" } ] } ] },
  { type: "module", key: "suppliers", label: "الموردين والمستحقات", sections: [
      { label: "نظرة عامة", links: [
          { href: "suppliers.html", key: "sup_hub", label: "الرئيسية" },
          { href: "suppliers-directory.html", key: "sup_dir", label: "الدليل" },
          { href: "supplier-form.html", key: "sup_form", label: "مورد جديد" },
          { href: "supplier-360.html", key: "sup_360", label: "ملف المورد" } ] },
      { label: "المدفوعات والشيكات", links: [
          { href: "supplier-payment-form.html", key: "sup_pay", label: "تسجيل سداد" },
          { href: "supplier-future-checks.html", key: "sup_fut", label: "الشيكات المستقبلية" },
          { href: "supplier-check-conversion.html", key: "sup_conv", label: "تحويل الشيكات" },
          { href: "supplier-check-distribution.html", key: "sup_dist", label: "توزيع الشيكات" } ] },
      { label: "الاستحقاقات والتوريدات", links: [
          { href: "supplier-due-schedule.html", key: "sup_due", label: "استحقاقات الموردين" },
          { href: "supplier-deliveries.html", key: "sup_del", label: "التوريدات" },
          { href: "supplier-delivery-installments.html", key: "sup_inst", label: "جدول السداد" } ] },
      { label: "الأرصدة والتقارير", links: [
          { href: "supplier-dashboard.html", key: "sup_dash", label: "اللوحة" },
          { href: "supplier-statements.html", key: "sup_stmt", label: "الكشوف" },
          { href: "supplier-opening-balances.html", key: "sup_open", label: "الأرصدة الافتتاحية" },
          { href: "supplier-invoice-import.html", key: "sup_imp", label: "استيراد الفواتير" } ] } ] },
  /* الموارد البشرية: الخمس شاشات الموجودة اليوم فقط. القسيمة تُفتح من سطر في المسير، لا من القائمة.
     شاشات جاهزة وتنتظر: hr.html، hr-employees.html، hr-payroll.html، hr-payslip.html، hr-leaves.html.
     لسه جاية: hr-employee.html، hr-contracts.html، hr-attendance.html،
     hr-settlement.html، hr-org.html، hr-reports.html، hr-settings.html. */
  { type: "module", key: "hr", label: "الموارد البشرية", sections: [
      { label: "الملفات", links: [
          { href: "hr.html", key: "hr_dash", label: "لوحة الموارد البشرية" },
          { href: "hr-employees.html", key: "hr_emp", label: "الموظفون" } ] },
      { label: "التشغيل", links: [
          { href: "hr-leaves.html", key: "hr_leaves", label: "الإجازات" } ] },
      { label: "المرتبات", links: [
          { href: "hr-payroll.html", key: "hr_pay", label: "مسير الرواتب" } ] } ] },
  { type: "module", key: "acct", label: "الحسابات العامة", sections: [
      { label: "الدفتر", links: [
          { href: "ledger.html", key: "ledger", label: "الأستاذ العام" },
          { href: "accounts.html", key: "accounts", label: "دليل الحسابات" },
          { href: "expenses.html", key: "expenses", label: "المصروفات" } ] },
      { label: "الإقفال", links: [
          { href: "opening.html", key: "opening", label: "فتح السنة" },
          { href: "before-close.html", key: "before_close", label: "قبل الإقفال" },
          { href: "closing.html", key: "closing", label: "الحسابات الختامية" },
          { href: "assets.html", key: "assets", label: "الأصول الثابتة" } ] },
      ] },
  { type: "module", key: "budget", label: "البادجت", sections: [
      { label: "الميزانية", links: [
          { href: "budget.html", key: "budget", label: "البادجت السنوي" } ] } ] },
  { type: "module", key: "fleet", label: "أسطول الشركة", sections: [
      { label: "الأسطول", links: [
          { href: "fleet.html", key: "fleet", label: "الأسطول" } ] } ] },
  { type: "module", key: "settings", label: "الإعدادات", href: "settings.html", sections: [
      { label: "عام", links: [
          { href: "settings.html", key: "set_hub", label: "كل الإعدادات" },
          { href: "nav-settings.html", key: "set_nav", label: "عناصر القايمة" } ] },
      { label: "المستخدمون", links: [
          { href: "users.html", key: "users", label: "صلاحيات المستخدمين" } ] },
      { label: "الإشعارات", links: [
          { href: "notifications.html", key: "notifications", label: "الإشعارات" } ] } ] },
  { type: "link", href: "account.html", key: "account", label: "الحساب" }
];

function currentPage() {
  const last = (location.pathname.split("/").pop() || "index.html");
  return last === "" ? "index.html" : last;
}

function navMarkup(active) {
  const here = currentPage();
  const flat = [];
  NAV_MODULES.forEach((m) => {
    if (m.type === "link") flat.push(m);
    else m.sections.forEach((s) => s.links.forEach((l) => flat.push(l)));
  });
  const byHref = flat.find((l) => l.href === here);
  const byKey = flat.find((l) => l.key === active);
  const activeHref = byHref ? byHref.href : (byKey ? byKey.href : null);

  return NAV_MODULES.map((m) => {
    if (m.type === "link") {
      const on = m.href === activeHref;
      return `<a class="nav-link ${on ? "active" : ""}" href="${m.href}">${m.label}</a>`;
    }
    const inside = m.sections.some((s) => s.links.some((l) => l.href === activeHref));
    const open = inside ? " open" : "";
    const sections = m.sections.map((s) => {
      // Hide the section label when one of its own screens already carries that name,
      // so the list never reads as a screen listed twice.
      const showLabel = !s.links.some((l) => l.label === s.label);
      return `
          <div class="nav-section${showLabel ? "" : " bare"}">
            ${showLabel ? `<div class="nav-section-label">${s.label}</div>` : ""}
            ${s.links.map((l) => `<a class="nav-link ${l.href === activeHref ? "active" : ""}" href="${l.href}">${l.label}</a>`).join("")}
          </div>`;
    }).join("");
    const head = m.href
      ? `<a class="nav-module nav-module-go" style="text-decoration:none;color:inherit" href="${m.href}"${inside ? ' aria-current="true"' : ""}>
          <span>${m.label}</span><span class="nav-caret" aria-hidden="true"></span>
        </a>`
      : `<button class="nav-module" type="button" aria-expanded="${inside ? "true" : "false"}">
          <span>${m.label}</span><span class="nav-caret" aria-hidden="true"></span>
        </button>`;
    return `<div class="nav-group${open}">
        ${head}
        <div class="nav-sections">${sections}</div>
      </div>`;
  }).join("");
}

function activeLabelFor(active) {
  const here = currentPage();
  const flat = [];
  for (const m of NAV_MODULES) {
    if (m.type === "link") flat.push(m);
    else for (const s of m.sections) for (const l of s.links) flat.push(l);
  }
  /* 1) الصفحة نفسها موجودة في القوائم: اسمها هو الصح */
  const byHref = flat.find((l) => l.href === here);
  if (byHref && byHref.label && byHref.label !== "الرئيسية") return byHref.label;
  /* 2) عنوان الصفحة نفسه */
  const fromTitle = ((document.title || "").split("—")[0].split("·")[0].split("-")[0].trim()) || "";
  if (fromTitle) return fromTitle;
  /* 3) أخيرًا اسم القسم المفتوح */
  const byKey = flat.find((l) => l.key === active);
  return (byKey && byKey.label) || "";
}

function shell(active, me, opts) {
  const links = navMarkup(active);
  const activeLabel = activeLabelFor(active);

  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark"><img src="data:image/png;base64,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" alt=""></div>
          <div class="brand-copy"><span class="brand-name">${esc(me ? me.tenant_name : "إدارة الأعمال")}</span></div>
        </div>
        <span class="nav-current">${esc(activeLabel)}</span>
        <nav class="nav">${links}</nav>
        <div class="sidebar-foot">
          <a class="user-chip" href="account.html" title="الحساب وكلمة المرور">
            <div class="user-name">${esc(me ? me.full_name : "")}</div>
            <div class="user-role">${roleLabel(me && me.role)}</div>
          </a>
          <button class="btn btn-ghost btn-sm" onclick="signOut()">خروج</button>
        </div>
        <button class="nav-toggle" type="button" aria-label="القائمة" aria-expanded="false" aria-controls="nav-panel">
          <span></span><span></span><span></span>
        </button>
      </aside>
      <div class="main"><main class="content" id="content"></main></div>
    </div>
    <div class="nav-backdrop" id="nav-backdrop" hidden></div>
    <nav class="nav-panel" id="nav-panel" aria-hidden="true" aria-label="القائمة">
      <div class="nav-panel-head">
        <span class="np-name">${esc(me ? me.tenant_name : "إدارة الأعمال")}</span>
        <button class="nav-close" type="button" aria-label="إغلاق القائمة">×</button>
      </div>
      <div class="nav-panel-links">${links}</div>
      <div class="nav-panel-foot">
        <a class="user-chip" href="account.html" title="الحساب وكلمة المرور">
          <div class="user-name">${esc(me ? me.full_name : "")}</div>
          <div class="user-role">${roleLabel(me && me.role)}</div>
        </a>
        <button class="btn btn-ghost btn-sm" onclick="signOut()">خروج</button>
      </div>
    </nav>`);
  document.querySelector(".shell").classList.add("ready");
  if (window.navHideInit) setTimeout(function () { window.navHideInit(); }, 0);
  /* الشريط الأصفر لازم يفضل فوق: بعض الصفحات بتبني الهيكل بعد ما الشريط يتحط، فيقع تحته */
  var _tb = document.querySelector(".rx-topbar");
  if (_tb && _tb.parentNode === document.body && document.body.firstElementChild !== _tb) document.body.insertBefore(_tb, document.body.firstChild);
  window.__me = me || null;
  wireNavModules();
  wireNavPanel();
  if (!opts || opts.print !== false) wirePrint();
}

function wireNavModules() {
  /* الربط لكل زرار بيضيع لما الشريط يتعاد رسمه، وده اللي كان بيخلي أقسام القائمة
     ما تفتحش خالص. ربط مفوَّض على المستند بيفضل شغال مهما اتعاد الرسم. */
  if (window.__navDelegated) return;
  window.__navDelegated = true;
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".nav-module") : null;
    if (!btn || btn.tagName === "A") return;
    var g = btn.closest(".nav-group");
    if (!g) return;
    btn.setAttribute("aria-expanded", g.classList.toggle("open") ? "true" : "false");
  }, true); /* capture: أسبق أي handler تاني بيعمل stopPropagation */
}

function wireNavPanel() {
  const toggle = document.querySelector(".nav-toggle");
  const panel = document.getElementById("nav-panel");
  const backdrop = document.getElementById("nav-backdrop");
  const close = document.querySelector(".nav-close");
  if (!toggle || !panel || !backdrop) return;

  const isOpen = () => document.body.classList.contains("nav-open");
  function open() {
    document.body.classList.add("nav-open");
    panel.setAttribute("aria-hidden", "false");
    toggle.setAttribute("aria-expanded", "true");
    backdrop.hidden = false;
    try { history.pushState({ navPanel: 1 }, ""); } catch (e) {}
  }
  function closePanel() {
    document.body.classList.remove("nav-open");
    panel.setAttribute("aria-hidden", "true");
    toggle.setAttribute("aria-expanded", "false");
    backdrop.hidden = true;
  }
  function dismiss() {
    if (history.state && history.state.navPanel) history.back();
    else closePanel();
  }

  toggle.addEventListener("click", () => (isOpen() ? dismiss() : open()));
  if (close) close.addEventListener("click", dismiss);
  backdrop.addEventListener("click", dismiss);
  panel.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => closePanel()));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) dismiss();
  });
  window.addEventListener("popstate", () => {
    if (isOpen()) closePanel();
  });
}

function roleLabel(r) {
  return { owner: "مالك", accountant: "محاسب", viewer: "مشاهد" }[r] || "";
}

function pageHead(eyebrow, title, sub, actions) {
  return `<div class="page-head">
    <div>
      <div class="eyebrow">${esc(eyebrow)}</div>
      <h1>${esc(title)}</h1>
      <p class="muted">${sub}</p>
    </div>
    <div class="page-head-side">${actions || ""}</div>
  </div>`;
}

function kpi(label, value, foot, cls, href) {
  const inner = `<span class="kpi-label">${esc(label)}</span>
    <span class="kpi-value">${value}</span>
    <span class="kpi-foot">${foot || ""}</span>`;
  return href
    ? `<a class="kpi ${cls || ""}" href="${esc(href)}" style="text-decoration:none;color:inherit">${inner}</a>`
    : `<div class="kpi ${cls || ""}">${inner}</div>`;
}

function errorBox(msg) {
  return `<div class="alert">${esc(msg)}</div>`;
}

function canWrite(me) { return me && (me.role === "owner" || me.role === "accountant"); }

/* ---------- print / PDF ----------
   One paginator for every module. A report prints as a document of real pages:
   each page carries the company, the report title and the period, the column
   header repeats, and the footer says صفحة X من Y. The page box and the @page
   margins are derived from the same numbers, so they cannot drift apart. */
const PRINT_PAGE = { w: 210, h: 297, top: 12, right: 10, bottom: 16, left: 10 };
const PRINT_W = Math.round((PRINT_PAGE.w - PRINT_PAGE.left - PRINT_PAGE.right) / 25.4 * 96);
const PRINT_H = Math.round((PRINT_PAGE.h - PRINT_PAGE.top - PRINT_PAGE.bottom) / 25.4 * 96);
const PRINT_FOOT = 30;

const PRINT_CSS = `
@page { size: A4; margin: ${PRINT_PAGE.top}mm ${PRINT_PAGE.right}mm ${PRINT_PAGE.bottom}mm ${PRINT_PAGE.left}mm; }
.print-doc { background:#fff; color:#16202b; width:${PRINT_W}px; margin:0 auto; }
.print-page { padding: 0 0 ${PRINT_FOOT}px; page-break-after: always; break-after: page; position: relative; }
.print-page:last-child { page-break-after: auto; break-after: auto; }
.print-brand { display:flex; align-items:center; gap:8px; }
.print-logo { width:40px; height:40px; display:block; border-radius:5px; flex:0 0 auto; }
.print-head { display:flex; justify-content:space-between; align-items:flex-start; gap:16px;
  border-bottom:1px solid #333; padding-bottom:8px; margin-bottom:10px; }
.print-company { font-weight:700; font-size:17px; }
.print-title { color:#0b6f61; font-size:12px; font-weight:600; letter-spacing:1px; margin-top:2px; }
.print-period { font-size:12.5px; color:#55616f; text-align:left; line-height:1.8; }
.print-closing .sign { display:grid; grid-template-columns:repeat(3,1fr); gap:20px; margin-top:18px; font-size:12px; color:#55616f; }
.print-closing .sign div { border-top:1px solid #d8d8d8; padding-top:8px; text-align:center; }
.print-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:8px; margin:8px 0 12px; }
.print-kpis div { border:1px solid #dfe5ec; border-radius:8px; padding:6px 9px; }
.print-kpis span { display:block; font-size:10.5px; color:#55616e; }
.print-kpis b { display:block; font-size:15px; direction:ltr; unicode-bidi:embed; text-align:right; }
.print-doc h3 { font-size:13px; margin:12px 0 5px; }
.print-doc table { width:100%; border-collapse:collapse; font-size:11px; }
.print-doc thead { display:table-header-group; }
.print-doc th { background:#eef1f5; color:#55616f; font-weight:600; text-align:right; padding:5px 7px; border-bottom:1px solid #d8d8d8; }
.print-doc td { padding:4px 7px; border-bottom:1px solid #eceff3; }
.print-doc tfoot th { background:#f7f9fb; border-top:1px solid #333; }
.print-doc .num, .print-doc td.n { text-align:right; direction:ltr; unicode-bidi:embed; }
.print-foot { position:absolute; bottom:0; left:0; right:0; display:flex; justify-content:space-between;
  border-top:1px solid #d8d8d8; padding-top:5px; font-size:10px; color:#55616e; }
@media print {
  .sidebar, .nav-panel, .nav-backdrop, .nav-toggle, .nav-current, .page-head, .filters,
  .btn, .notes, .scroll-hint, .noprint { display:none !important; }
  .shell { display:block !important; } .main, .content { padding:0 !important; max-width:none !important; }
  body { background:#fff !important; }
  .print-doc { width:auto !important; margin:0 !important; }
}`;

function printHeadHtml(cfg, first) {
  const period = cfg.period
    ? '<div><b>الفترة</b> من ' + fmtDate(cfg.period.from) + ' إلى ' + fmtDate(cfg.period.to) + '</div>'
    : (cfg.periodText ? '<div>' + esc(cfg.periodText) + '</div>' : '');
  let h = '<div class="print-head"><div class="print-brand"><img class="print-logo" src="data:image/png;base64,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" alt=""><div><div class="print-company">' + esc(cfg.company || "") +
    '</div><div class="print-title">' + esc(cfg.title || "") + '</div></div></div><div class="print-period">' +
    period + (cfg.meta || []).map((m) => '<div>' + esc(m[0]) + ': <b>' + esc(m[1]) + '</b></div>').join("") +
    '<div>تاريخ الطباعة: ' + fmtDate(new Date().toISOString().slice(0, 10)) + '</div></div></div>';
  if (first && cfg.kpis && cfg.kpis.length) {
    h += '<div class="print-kpis">' + cfg.kpis.map((k) =>
      '<div><span>' + esc(k[0]) + '</span><b>' + k[1] + '</b></div>').join("") + '</div>';
  }
  return h;
}

function printDoc(cfg) {
  /* Pages are filled by measuring the real page element at the print width, one
     row at a time, instead of adding up estimated block heights. Screen and
     print therefore lay out the same, and the page count is the true count. */
  if (!cfg.company) cfg.company = companyName();
  const holder = document.createElement("div");
  holder.style.cssText = "position:absolute;left:-9999px;top:0;width:" + PRINT_W + "px";
  holder.innerHTML = "<style>" + PRINT_CSS + "</style>";
  const doc = document.createElement("div");
  doc.className = "print-doc";
  holder.appendChild(doc);
  document.body.appendChild(holder);

  /* a flowed document (the banks print pages) mixes cards and tables, and Chrome
     breaks a card or a table row onto the next sheet a little before the measured
     box runs out; the margin keeps the measured page and the printed page agreeing */
  const budget = PRINT_H - 2 - (cfg.flow ? 45 : 0);
  const pages = [];
  let page = null;
  let tbody = null;
  let cards = null;
  let curSec = -1;

  const height = () => page.getBoundingClientRect().height;

  const newPage = () => {
    page = document.createElement("section");
    page.className = "print-page";
    page.innerHTML = printHeadHtml(cfg, pages.length === 0);
    doc.appendChild(page);
    pages.push(page);
    tbody = null;
    cards = null;
    curSec = -1;
  };

  const openSection = (si) => {
    const sec = cfg.sections[si];
    const h = document.createElement("h3");
    h.textContent = sec.heading + (pages.length > 1 ? " (تكملة)" : "");
    const tbl = document.createElement("table");
    tbl.innerHTML = "<thead><tr>" + sec.cols.map((c) => "<th>" + c + "</th>").join("") +
      "</tr></thead><tbody></tbody>";
    page.appendChild(h);
    page.appendChild(tbl);
    if (sec.note) {
      const n = document.createElement("p");
      n.className = "print-note";
      n.innerHTML = sec.note;
      page.appendChild(n);
    }
    tbody = tbl.querySelector("tbody");
    curSec = si;
  };

  /* a card section (one box per account, two across) paginates the same way:
     append a card, measure the page, and open a new page when it no longer fits.
     A card is never split across a page. */
  const openCards = (si) => {
    const sec = cfg.sections[si];
    const h = document.createElement("h3");
    h.textContent = (sec.heading || "") + (pages.length > 1 ? " (تكملة)" : "");
    if (sec.heading) page.appendChild(h);
    const box = document.createElement("div");
    box.className = "print-cards";
    box.style.cssText = "display:grid;grid-template-columns:repeat(" + (sec.cardCols || 2) + ",1fr);gap:8px;align-items:start";
    page.appendChild(box);
    cards = box;
    curSec = si;
  };

  newPage();
  (cfg.sections || []).forEach((sec, si) => {
    if (curSec >= 0 && !cfg.flow) newPage();
    if (sec.blocks) {
      const openBlocks = () => { curSec = si; };
      openBlocks();
      (sec.blocks || []).forEach((html) => {
        page.insertAdjacentHTML("beforeend", html);
        const last = page.lastElementChild;
        if (height() > budget && page.children.length > 1) {
          last.remove();
          newPage();
          page.insertAdjacentHTML("beforeend", html);
        }
      });
      return;
    }
    if (sec.cards) {
      openCards(si);
      (sec.cards || []).forEach((html) => {
        cards.insertAdjacentHTML("beforeend", html);
        if (height() > budget) {
          cards.lastElementChild.remove();
          if (!cards.children.length) {
            /* the box and its heading did not fit in the room left: move the
               section to a fresh page rather than leave an empty heading */
            const box = cards;
            const h = box.previousElementSibling;
            box.remove();
            if (h && h.tagName === "H3") h.remove();
          }
          newPage();
          openCards(si);
          cards.insertAdjacentHTML("beforeend", html);
        }
      });
      return;
    }
    openSection(si);
    if (height() > budget) {
      /* the heading and the header row alone did not fit in the room left, so the
         table would print as a header on one page and its rows on the next */
      const tbl = tbody.closest("table");
      const h = tbl.previousElementSibling;
      tbl.remove();
      if (h && h.tagName === "H3") h.remove();
      newPage();
      openSection(si);
    }
    const rows = (sec.rows && sec.rows.length)
      ? sec.rows
      : ['<tr><td colspan="' + sec.cols.length + '">لا توجد بيانات</td></tr>'];
    rows.forEach((html) => {
      tbody.insertAdjacentHTML("beforeend", html);
      const last = tbody.lastElementChild;
      if (height() > budget && tbody.children.length > 1) {
        last.remove();
        newPage();
        openSection(si);
        tbody.insertAdjacentHTML("beforeend", html);
      }
    });
    if (sec.foot) {
      const tf = document.createElement("tfoot");
      tf.innerHTML = "<tr>" + sec.foot + "</tr>";
      tbody.parentNode.appendChild(tf);
      if (height() > budget && tbody.children.length > 1) {
        tbody.parentNode.removeChild(tf);
        const carry = tbody.lastElementChild;
        carry.remove();
        newPage();
        openSection(si);
        tbody.insertAdjacentHTML("beforeend", carry.outerHTML);
        const tf2 = document.createElement("tfoot");
        tf2.innerHTML = "<tr>" + sec.foot + "</tr>";
        tbody.parentNode.appendChild(tf2);
      }
    }
  });

  if (cfg.closing) {
    const box = document.createElement("div");
    box.className = "print-closing";
    box.innerHTML = cfg.closing;
    page.appendChild(box);
    if (height() > budget) {
      box.remove();
      newPage();
      page.appendChild(box);
    }
  }

  const total = pages.length;
  const heights = pages.map((pg) => Math.round(pg.getBoundingClientRect().height));
  pages.forEach((pg, i) => {
    pg.setAttribute("data-page", String(i + 1));
    const foot = document.createElement("div");
    foot.className = "print-foot";
    foot.innerHTML = "<span>" + esc(cfg.company || "") + " · " + esc(cfg.title || "") + "</span>" +
      '<span class="page-no">صفحة ' + (i + 1) + " من " + total + "</span>";
    pg.appendChild(foot);
  });

  const html = '<style>' + PRINT_CSS + '</style><div class="print-doc" id="printdoc">' +
    pages.map((pg) => pg.outerHTML).join("") + '</div>' +
    '<div class="noprint" style="text-align:center;margin:14px 0">' +
    '<button class="btn btn-primary" onclick="window.print()">طباعة</button> ' +
    '<button class="btn" type="button" id="print-back">رجوع</button></div>';
  holder.remove();
  if (cfg.back) window.__printBack = cfg.back;
  window.__printDiag = { pageBox: PRINT_H, width: PRINT_W, pages: total, heights: heights };
  return html;
}

/* after render: if any page is taller than its box the page count is a lie, so
   every footer drops the total and keeps the page number alone. */
/* the banks print pages build their own document (head, tables, card boxes, a
   signature block). This turns that document into a printDoc cfg, so they print
   through the same paginator as the rest of the app instead of the browser's own
   page breaks. */
function printCfgFromBanks(root, opts) {
  const o = opts || {};
  const cfg = {
    company: o.company || companyName(),
    title: o.title || "",
    sub: o.sub || "",
    flow: true,
    sections: [],
  };
  let heading = "";
  let pending = [];
  const flush = () => {
    if (pending.length) {
      cfg.sections.push({ blocks: pending });
      pending = [];
    }
  };
  Array.from(root.children).forEach((n) => {
    if (n.classList.contains("no-print") || n.classList.contains("print-head")) return;
    if (/^H[1-3]$/.test(n.tagName)) { flush(); heading = n.textContent.trim(); return; }
    if (n.classList.contains("bank-cards") || n.classList.contains("acct-cards")) {
      flush();
      cfg.sections.push({
        heading: heading,
        cards: Array.from(n.children).map((c) => c.outerHTML),
        cardCols: o.cardCols || 2,
      });
      heading = "";
      return;
    }
    if (n.classList.contains("sign") || n.classList.contains("print-sign")) {
      flush();
      cfg.closing = n.outerHTML;
      return;
    }
    const tbl = n.tagName === "TABLE" ? n : n.querySelector("table");
    if (tbl) {
      flush();
      const cols = Array.from(tbl.querySelectorAll("thead th")).map((th) => th.innerHTML);
      const rows = Array.from(tbl.querySelectorAll("tbody tr")).map((tr) => tr.outerHTML);
      const tf = tbl.querySelector("tfoot tr");
      cfg.sections.push({ heading: heading, cols: cols, rows: rows, foot: tf ? tf.innerHTML : "" });
      heading = "";
      return;
    }
    pending.push(n.outerHTML);
  });
  flush();
  return cfg;
}

/* the module print pages build a cfg and hand it to printDoc; this is the wrapper
   that puts the document on the screen, wires رجوع, and checks the page count */
async function printPage(fn) {
  /* the print pages do not run the shell, so fetch the company name here: every
     page of the document carries it */
  if (!window.__me) { try { window.__me = await rpc("me", {}); } catch (e) {} }
  else if (typeof window.__me.then === "function") {
    /* the page started the company-name call itself, in parallel with its own data */
    try { window.__me = await window.__me; } catch (e) { window.__me = null; }
  }
  let html;
  try {
    html = await fn();
  } catch (e) {
    /* a print page that cannot build its document says so instead of showing nothing */
    const root = document.getElementById("content") || document.body;
    const boot = document.getElementById("boot");
    if (boot) boot.remove();
    root.innerHTML = '<div class="alert">تعذّر تحميل النموذج: ' + esc(String((e && e.message) || e)) + "</div>";
    return null;
  }
  const root = document.getElementById("content") || document.body;
  const boot = document.getElementById("boot");
  if (boot) boot.remove();
  root.innerHTML = html;
  const back = document.getElementById("print-back");
  if (back) back.addEventListener("click", () => {
    if (window.__printBack) location.href = window.__printBack;
    else history.back();
  });
  document.body.classList.add("print-ready");
  verifyPrintPages();
  return window.__printDiag;
}

/* render a banks print page through the paginator, in place */
function printBanksView(rootId, opts) {
  const root = document.getElementById(rootId || "root");
  if (!root) return null;
  const o = Object.assign({}, opts || {});
  const head = root.querySelector(".print-head h1");
  if (!o.title && head) o.title = head.textContent.trim();
  const meta = root.querySelector(".print-meta");
  if (!o.sub && meta) o.sub = meta.textContent.trim();
  const cfg = printCfgFromBanks(root, o);
  const html = printDoc(cfg);
  root.innerHTML = html;
  const back = document.getElementById("print-back");
  if (back) back.addEventListener("click", () => { if (o.back) location.href = o.back; else history.back(); });
  document.body.classList.add("print-ready");
  verifyPrintPages();
  return window.__printDiag;
}

function verifyPrintPages() {
  let bad = 0;
  document.querySelectorAll(".print-page").forEach((pg) => {
    const foot = pg.querySelector(".print-foot");
    const footH = foot ? foot.offsetHeight : 0;
    if (pg.scrollHeight - footH > PRINT_H + 4) bad++;
  });
  if (bad) {
    document.querySelectorAll(".print-foot .page-no").forEach((el, i) => {
      el.textContent = "صفحة " + (i + 1);
    });
  }
  return { pages: document.querySelectorAll(".print-page").length, overflowed: bad, pageBox: PRINT_H, width: PRINT_W };
}

function companyName() {
  return (window.__me && (window.__me.tenant_name || window.__me.company_name)) || "";
}

/* Build the print document from what the screen already shows, so a report page
   needs no print code of its own: head from .page-head, KPIs, and the data table. */
function reportConfig() {
  const content = document.getElementById("content");
  if (!content) return null;
  const table = content.querySelector("table.table");
  if (!table) return null;
  const h1 = content.querySelector(".page-head h1");
  const sub = content.querySelector(".page-head p");
  const cols = Array.prototype.map.call(table.querySelectorAll("thead th"), (th) => th.innerHTML.trim());
  const rows = Array.prototype.map.call(table.querySelectorAll("tbody tr"), (tr) => {
    Array.prototype.forEach.call(tr.children, (td) => {
      if (td.classList.contains("num") && !td.classList.contains("n")) td.classList.add("n");
    });
    return tr.outerHTML;
  });
  const footTr = table.querySelector("tfoot tr");
  const kpis = Array.prototype.map.call(content.querySelectorAll(".kpi"), (k) => {
    const label = k.querySelector(".kpi-label");
    const value = k.querySelector(".kpi-value");
    return [label ? label.textContent.trim() : "", value ? value.innerHTML.trim() : ""];
  });
  const eyebrow = content.querySelector(".page-head .eyebrow");
  return {
    company: companyName(),
    title: h1 ? h1.textContent.trim() : document.title,
    periodText: sub ? sub.textContent.trim() : "",
    kpis: kpis,
    sections: [{
      heading: eyebrow ? eyebrow.textContent.trim() : (h1 ? h1.textContent.trim() : ""),
      cols: cols,
      rows: rows,
      foot: footTr ? footTr.innerHTML : null
    }]
  };
}

function openPrintView() {
  const content = document.getElementById("content");
  const cfg = reportConfig();
  if (!content || !cfg) return null;
  const restore = content.innerHTML;
  content.innerHTML = printDoc(cfg);
  const back = document.getElementById("print-back");
  if (back) back.addEventListener("click", () => {
    content.innerHTML = restore;
    wirePrint();
  });
  window.__printCheck = verifyPrintPages();
  return window.__printCheck;
}

function wirePrint() {
  const content = document.getElementById("content");
  if (!content) return;
  let scheduled = false;
  const refresh = () => {
    scheduled = false;
    if (!content.querySelector("table.table")) return;
    const side = content.querySelector(".page-head-side");
    if (side && !side.querySelector(".print-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-ghost print-btn";
      btn.textContent = "طباعة / PDF";
      btn.addEventListener("click", () => { openPrintView(); });
      side.appendChild(btn);
    }
  };
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(refresh, 30);
  });
  observer.observe(content, { childList: true, subtree: true });
  refresh();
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
    ["shortcuts.html", "shortcuts", "اختصارات"],
  ["position.html", "position", "الموقف المالي"],
    ["customers.html", "customers", "العملاء"],
    ["hub-banks.html", "banks", "البنوك والخزينة"],
    ["accounts.html", "acct", "الحسابات العامة"],
    ["credit-facilities.html", "facilities", "التسهيلات المصرفية"],
    ["facility-open.html", "fac_open", "مضاربة جديدة"],
    ["facility-cheques.html", "fac_cheques", "صرف الشيكات"],
    ["cash-flow.html", "cashflow", "التدفقات النقدية"],
    ["suppliers.html", "sup_hub", "الموردين والمستحقات"],
    ["hub-hr.html", "hr", "الموارد البشرية"],
    ["budget.html", "budget", "البادجت"],
    ["fleet.html", "fleet", "أسطول الشركة"],
    ["settings.html", "settings", "الإعدادات"],
    ["account.html", "account", "الحساب"],
  ];
  const role = { owner: "مالك", accountant: "محاسب", viewer: "مشاهد" }[me && me.role] || "";
  const here = (location.pathname.split("/").pop() || "index.html");
  const curLabel = ((MOD_TABS.find((t) => t[0] === here) || [])[2]) || ((document.title || "").split("—")[0].split("·")[0].split("-")[0].trim()) || "الرئيسية";
  /* صفحات المحاسبة ليست «البنوك»: القسم المضيء لها هو الحسابات العامة */
  const ACCT_TABS = ["accounts.html", "expenses.html", "budget.html", "ledger.html", "opening.html", "before-close.html", "closing.html", "assets.html"];
  const inAcct = ACCT_TABS.indexOf(here) >= 0;
  /* صلاحيات المستخدمين صفحة إعدادات لا صفحة بنوك: القسم المضيء لها هو الإعدادات */
  const activeKey = active === "users" ? "settings" : active;
  const inBanks = (MOD_TABS.some((t) => t[0] === here) || here === "") && !inAcct && activeKey !== "settings";
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark"><img src="data:image/png;base64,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" alt=""></div>
          <div class="brand-copy"><span class="brand-name">${esc(me ? me.tenant_name : "إدارة الأعمال")}</span></div>
        </div>
        <span class="nav-current">${esc(curLabel)}</span>
        <nav class="nav">${navMarkup(active)}</nav>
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
      <div class="nav-panel-head"><span class="np-name">${esc(me ? me.tenant_name : "إدارة الأعمال")}</span>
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
  /* الشريط الأصفر لازم يفضل فوق: بعض الصفحات بتبني الهيكل بعد ما الشريط يتحط، فيقع تحته */
  var _tb = document.querySelector(".rx-topbar");
  if (_tb && _tb.parentNode === document.body && document.body.firstElementChild !== _tb) document.body.insertBefore(_tb, document.body.firstChild);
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
  /* شريط رفيع واحد بدل صفوف الأزرار: المسار، وعلى الشمال إجراءان سريعان كأيقونتين. */
  const c = document.getElementById("content");
  if (c) {
    const grp = (() => {
      for (const m of NAV_MODULES) {
        if (m.type === "link") { if (m.href === here || m.key === active) return ""; continue; }
        for (const s of m.sections) for (const l of s.links) if (l.href === here || l.key === active) return m.label;
      }
      return "";
    })();
    c.insertAdjacentHTML("beforebegin",
      `<div class="crumb"><span class="crumb-path">${grp ? `<span class="crumb-grp">${esc(grp)}</span><span class="crumb-sep">›</span>` : ""}<b>${esc(curLabel)}</b></span>
        <span class="crumb-acts">
          <button class="icobtn" type="button" title="طباعة" aria-label="طباعة" onclick="window.print()">⎙</button>
          <a class="icobtn" href="dashboard.html" title="لوحة الإدارة" aria-label="لوحة الإدارة">⌂</a>
        </span></div>`);
  }
  if (!document.getElementById("crumb-css")) {
    const st = document.createElement("style");
    st.id = "crumb-css";
    st.textContent =
      ".crumb{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 2px 9px;margin:0 0 6px;border-bottom:1px solid #e6ebf0}" +
      ".crumb-path{font-size:12.5px;color:#5b6b7c;display:flex;align-items:center;gap:6px}" +
      ".crumb-path b{color:#0f1720;font-size:13px;font-weight:700}" +
      ".crumb-sep{opacity:.55}" +
      ".crumb-acts{display:flex;align-items:center;gap:6px}" +
      ".icobtn{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #e6ebf0;background:#fff;border-radius:9px;color:#0f1720;font-size:15px;line-height:1;cursor:pointer;text-decoration:none}" +
      ".icobtn:hover{background:#f4f7fa}" +
      ".mod-tabs{display:none !important}" +
      "@media print{.crumb{display:none}}";
    document.head.appendChild(st);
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
      const me = await rpc("me", {});
      banksShell(document.body.dataset.tab || "", me);
      /* الزرار بيربط على العنصر، وإعادة رسم الشريط بتضيّع الربط؛ الربط المفوَّض
         على المستند (capture) بيتسجّل مرة واحدة وبيفضل شغال مهما اتعاد الرسم. */
      wireNavModules();
      if (b) b.remove();
      await fn(me);
      if (window.navHideInit) setTimeout(function () { window.navHideInit(); }, 0);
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
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) { try { reg.update(); } catch (e) {} document.addEventListener("visibilitychange", function () { if (!document.hidden) { try { reg.update(); } catch (e) {} } }); }).catch(function () {}); });
}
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


/* ===== الشريط العلوي الموحّد + الثيم على كل الشاشات ===== */
(function () {
  if (window.__RXTOPLOAD) return;
  window.__RXTOPLOAD = 1;
  try {
    var s = document.createElement("script");
    var self = document.currentScript || document.querySelector('script[src*="b-full.js"]');
    var q = (self && self.src && self.src.indexOf("?") > -1) ? self.src.slice(self.src.indexOf("?")) : "";
    s.src = "rx-top.js" + q; s.defer = true;
    (document.body || document.documentElement).appendChild(s);
  } catch (e) {}
})();

/* ===== تنبيه «فيه نسخة جديدة» + تحديث قسري =====
   محمد بيفتح التطبيق من الشاشة الرئيسية ومش بيعمل refresh، والـHTML على GitHub Pages
   بيتكاش ١٠ دقايق. فالصفحة نفسها بتقارن رقم البناء اللي في sw.js بالرقم اللي في وسم السكربت،
   ولو مختلف: شريط فوق ثابت + reload تلقائي مرة واحدة لكل بناء. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var reloaded = false;
  function bar(txt, withBtn) {
    var d = document.getElementById("rx-upd");
    if (!d) {
      d = document.createElement("div");
      d.id = "rx-upd";
      d.setAttribute("dir", "rtl");
      d.style.cssText = "position:fixed;inset-inline:0;top:0;z-index:2147483000;display:flex;gap:12px;align-items:center;justify-content:center;background:#17191B;color:#fff;font:700 13px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;padding:10px 14px;box-shadow:0 6px 18px rgba(0,0,0,.25)";
      (document.body || document.documentElement).appendChild(d);
    }
    d.innerHTML = '<span>' + txt + '</span>' + (withBtn ? '<button type="button" id="rx-upd-btn" style="background:#0F8B7A;color:#fff;border:0;border-radius:8px;padding:7px 16px;font:inherit;cursor:pointer">حدّث الآن</button>' : "");
    var b = d.querySelector("#rx-upd-btn");
    if (b) b.onclick = function () { b.textContent = "بنحدّث…"; hardReload(); };
  }
  function hardReload() {
    var u;
    try { u = new URL(location.href); } catch (e) { u = null; }
    function go() {
      if (u) { u.searchParams.set("r", String(Date.now())); location.replace(u.toString()); }
      else location.reload();
    }
    try {
      var jobs = [];
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }));
      }
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (ks) {
          return Promise.all(ks.filter(function (k) { return k.indexOf("rovex-") === 0; }).map(function (k) { return caches.delete(k); }));
        }));
      }
      Promise.all(jobs).then(go).catch(go);
    } catch (e) { go(); }
  }
  function myBuild() {
    var s = document.querySelector('script[src*="?v="]');
    var m = s && String(s.getAttribute("src")).match(/[?]v=([0-9]+)/);
    return m ? m[1] : null;
  }
  function check() {
    fetch("sw.js?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        var m = t && t.match(/const BUILD = "([^"]+)"/);
        if (!m) return;
        var server = m[1], mine = myBuild();
        if (!mine || mine === server) return;
        bar("فيه نسخة جديدة (" + server + ") — بنحدّث…", true);
        if (reloaded) return;
        reloaded = true;
        var k = "rx_upd_" + server;
        try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch (e) {}
        setTimeout(hardReload, 2200);
      })
      .catch(function () {});
  }
  function register() {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
      if (reg.waiting) bar("فيه نسخة جديدة — بنحدّث…", true);
      try { reg.update(); } catch (e) {}
      setInterval(function () { try { reg.update(); } catch (e) {} }, 60000);
    }).catch(function () {});
  }
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    bar("اتحدّث البرنامج — بنعيد التحميل…", false);
    if (!reloaded) { reloaded = true; setTimeout(hardReload, 900); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
  register();
  check();
  setTimeout(check, 4000);
})();


/* ---- every write shows its result: green for saved, red with the server's own words ---- */
var WRITE_FN = /(_save|_create|_update|_delete|_allocate|_transfer|_new|_bulk|_clear|cancel|_post|_set|_approve|_import|_allocate)$/i;
function noteBox(kind, text) {
  try {
    var n = document.getElementById("saveNote");
    if (!n) {
      n = document.createElement("div");
      n.id = "saveNote";
      n.style.cssText = "position:fixed;top:12px;right:12px;left:12px;z-index:2147483000;margin:0;padding:12px 40px 12px 14px;border-radius:10px;font-size:14px;font-weight:600;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.18);display:none;direction:rtl";
      var x = document.createElement("button");
      x.type = "button";
      x.textContent = "\u00d7";
      x.setAttribute("aria-label", "\u0625\u063a\u0644\u0627\u0642");
      x.style.cssText = "position:absolute;left:8px;top:6px;border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:inherit";
      x.addEventListener("click", function () { n.style.display = "none"; });
      n.appendChild(x);
      var t = document.createElement("span");
      t.id = "saveNoteText";
      n.appendChild(t);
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

try {
  window.addEventListener("unhandledrejection", function (ev) {
    try {
      var r = ev.reason || {};
      noteBox("err", "\u0641\u0634\u0644: " + (r.message || r.error_description || r.hint || String(r)));
    } catch (e) {}
  });
} catch (e) {}

/* ---------------- إخفاء عناصر القايمة (tenant) — عرض فقط ---------------- */
window.navHideInit = async function () {
  try {
    var keyByHref = {};
    NAV_MODULES.forEach(function (m) {
      if (m.type === "link") { keyByHref[m.href] = m.key; }
      else { m.sections.forEach(function (s) { s.links.forEach(function (l) { keyByHref[l.href] = l.key; }); }); }
    });
    [].slice.call(document.querySelectorAll(".nav a, .nav-panel-links a")).forEach(function (a) {
      var h = (a.getAttribute("href") || "").split("?")[0];
      var k = keyByHref[h];
      if (k) a.setAttribute("data-navkey", k);
    });
    /* الموبايل: نفس الـ١١ زرار بنفس الترتيب */
    var panel = document.getElementById("nav-panel");
    var box = panel && panel.querySelector(".nav-panel-links");
    if (box) {
      box.innerHTML = NAV_SIMPLE.map(function (it) {
        return '<a class="nav-link" data-navkey="' + it[1] + '" href="' + it[0] + '">' + navIcon(it[1], "nav-ico-sm") + '<span class="nav-txt">' + it[2] + "</span></a>";
      }).join("");
    }
    secTabsInit();
    var hidden = [];
    try { hidden = (await rpc("nav_hidden_list")) || []; } catch (e) { return; }
    var set = {};
    hidden.forEach(function (k) { set[String(k)] = 1; });
    document.querySelectorAll("[data-navkey]").forEach(function (a) {
      var k = a.getAttribute("data-navkey");
      /* التبويبات بتتخزن بـ tab: والشاشات بمفتاحها — عشان إخفاء تاب مش يخفي كارت شاشة بنفس الاسم */
      a.classList.toggle("nav-off", !!(set[k] || set["tab:" + k]));
    });
  } catch (e) { /* القايمة تفضل زي ما هي */ }
};

/* ================= القايمة المبسّطة: ١١ عنصر بالترتيب اللي محمد طلبه ================= */
const NAV_SIMPLE = [
  ["dashboard.html", "dash", "لوحة الإدارة"],
  ["shortcuts.html", "shortcuts", "اختصارات"],
  ["position.html", "position", "الموقف المالي"],
  ["banks.html", "banks", "البنوك والخزينة"],
  ["hub-cashflow.html", "cashflow", "التدفق النقدي"],
  ["hub-acct.html", "acct", "الحسابات العامة"],
  ["hub-customers.html", "customers", "العملاء"],
  ["hub-suppliers.html", "sup_hub", "الموردين"],
  ["budget.html", "budget", "البادجيت"],
  ["hr.html", "hr", "الموارد البشرية"],
  ["fleet.html", "fleet", "اسطول الشركة"],
  ["hub-settings.html", "settings", "الاعدادات"]
];

/* كل شاشات القسم الحالي كشرائح فوق المحتوى — عشان مفيش شاشة تبقى مش متاحة */
function secTabsInit() {
  try {
    var here = (location.pathname.split("/").pop() || "dashboard.html");
    var mod = null;
    NAV_MODULES.forEach(function (m) {
      if (m.type === "link") return;
      if (m.sections.some(function (s) { return s.links.some(function (l) { return l.href === here; }); })) mod = m;
    });
    if (!mod) return;
    var links = [];
    mod.sections.forEach(function (s) { s.links.forEach(function (l) { links.push(l); }); });
    if (links.length < 2) return;
    var main = document.querySelector(".main");
    if (!main || main.querySelector(".sec-tabs")) return;
    var bar = document.createElement("div");
    bar.className = "sec-tabs";
    bar.innerHTML = links.map(function (l) {
      return '<a class="sec-tab' + (l.href === here ? " is-here" : "") + '" href="' + l.href + '">' + l.label + "</a>";
    }).join("");
    main.insertBefore(bar, main.firstChild);
  } catch (e) { /* بدون شرائح */ }
}

/* القايمة الجانبية: ١١ زرار بس، مفيش مجموعات ولا فرعيات */
function navMarkup(active) {
  var here = (location.pathname.split("/").pop() || "dashboard.html");
  var activeKey = active || "";
  var inHref = null;
  NAV_SIMPLE.forEach(function (it) { if (it[0] === here) inHref = it[0]; });
  if (!inHref) {
    NAV_MODULES.forEach(function (m) {
      if (m.type === "link") return;
      m.sections.forEach(function (s) {
        s.links.forEach(function (l) {
          if (l.href === here) NAV_SIMPLE.forEach(function (it) { if (it[1] === m.key) inHref = it[0]; });
        });
      });
    });
  }
  return NAV_SIMPLE.map(function (it) {
    var on = (inHref ? it[0] === inHref : it[1] === activeKey);
    return '<a class="nav-btn' + (on ? " is-here" : "") + '" data-navkey="' + it[1] + '" href="' + it[0] + '">' +
      navIcon(it[1]) + '<span class="nav-txt">' + it[2] + "</span></a>";
  }).join("");
}

/* أيقونات القايمة — SVG inline، خطوط بس، نفس المقاس */
const NAV_ICONS = {
  dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  position: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-6"/><path d="M22 20H2"/>',
  banks: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8"/><path d="M10 10v8"/><path d="M14 10v8"/><path d="M19 10v8"/><path d="M3 21h18"/>',
  cashflow: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  acct: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5z"/><path d="M8 3v18"/><path d="M12 8h5"/><path d="M12 12h5"/>',
  customers: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0111 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 20a4.5 4.5 0 015.5-4.4"/>',
  sup_hub: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/>',
  budget: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  hr: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.5a3.6 3.6 0 016.4 0"/><path d="M14.5 10h4"/><path d="M14.5 13.5h4"/>',
  fleet: '<path d="M3 16V9l3-4h8l3 4h3a1 1 0 011 1v6"/><circle cx="7" cy="17.5" r="1.9"/><circle cx="17" cy="17.5" r="1.9"/><path d="M9 17.5h6"/>',
  shortcuts: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 7.2l2 1.2M17.5 15.6l2 1.2M4.5 16.8l2-1.2M17.5 8.4l2-1.2"/>'
};
function navIcon(key, cls) {
  var p = NAV_ICONS[key];
  if (!p) return "";
  return '<svg class="nav-ico ' + (cls || "") + '" viewBox="0 0 24 24" width="20" height="20" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>";
}
