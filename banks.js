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
  window.kpi = (label, value, foot, cls) => `<div class="kpi ${cls || ""}"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${foot ? `<div class="kpi-foot">${foot}</div>` : ""}</div>`;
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
  const nav = [
    ["index.html", "dashboard", "لوحة المتابعة"],
    ["customers.html", "customers", "العملاء"],
    ["collections.html", "collections", "التحصيل"],
    ["banks.html", "banks", "البنوك والخزينة"],
    ["account.html", "account", "الحساب"],
  ];
  const role = { owner: "مالك", accountant: "محاسب", viewer: "مشاهد" }[me && me.role] || "";
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">R</div>
          <div class="brand-copy"><strong class="wordmark">ROVEX</strong>
            <small>${esc(me ? me.tenant_name : "إدارة الأعمال")}</small></div>
        </div>
        <nav class="nav">
          ${nav.map(([href, key, label]) =>
            `<a class="nav-link ${key === "banks" ? "active" : ""}" href="${href}">${label}</a>`).join("")}
        </nav>
        <div class="sidebar-foot">
          <a class="user-chip" href="account.html" title="الحساب وكلمة المرور">
            <div class="user-name">${esc(me ? me.full_name : "")}</div>
            <div class="user-role">${role}</div>
          </a>
          <button class="btn btn-ghost btn-sm" onclick="signOut && signOut()">خروج</button>
        </div>
      </aside>
      <div class="main"><main class="content" id="content"></main></div>
    </div>`);
  document.querySelector(".shell").classList.add("ready");
  const c = document.getElementById("content");
  if (c) {
    c.insertAdjacentHTML("beforebegin",
      `<div class="mod-tabs">${MOD_TABS.map(([href, key, label]) =>
        `<a class="${key === active ? "on" : ""}" href="${href}${BQ.get("date") ? "?date=" + BQ.get("date") : ""}">${label}</a>`).join("")}</div>`);
  }
}

function head(eyebrow, title, sub, actions) {
  return `<div class="page-head">
    <div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>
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
      if (b) b.remove();
      await fn(me);
    } catch (e) {
      if (b) b.innerHTML = alertBox(e.message || "تعذّر تحميل الصفحة.");
    }
  });
}
