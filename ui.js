/* Shared formatting and the page shell. */

const fmtMoney = (v) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Number(v || 0));
const fmtPct = (v, d = 1) => Number(v || 0).toFixed(d) + "%";
function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v + (String(v).length === 10 ? "T00:00:00" : ""));
  if (isNaN(d)) return "—";
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function shell(active, me) {
  const nav = [
    ["index.html", "dashboard", "لوحة المتابعة"],
    ["customers.html", "customers", "العملاء"],
    ["collections.html", "collections", "التحصيل"],
    ["users.html", "users", "المستخدمون"]
  ].filter(([, key]) => key !== "users" || (me && me.role === "owner"));

  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">ن</div>
          <div class="brand-copy"><strong>${esc(me ? me.tenant_name : "نظام")}</strong><small>إدارة الأعمال</small></div>
        </div>
        <nav class="nav">
          ${nav.map(([href, key, label]) =>
            `<a class="nav-link ${active === key ? "active" : ""}" href="${href}">${label}</a>`).join("")}
        </nav>
        <div class="sidebar-foot">
          <div class="user-chip">
            <div class="user-name">${esc(me ? me.full_name : "")}</div>
            <div class="user-role">${roleLabel(me && me.role)}</div>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="signOut()">خروج</button>
        </div>
      </aside>
      <div class="main"><main class="content" id="content"></main></div>
    </div>`);
  document.querySelector(".shell").classList.add("ready");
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

function kpi(label, value, foot, cls) {
  return `<div class="kpi ${cls || ""}">
    <span class="kpi-label">${esc(label)}</span>
    <span class="kpi-value">${value}</span>
    <span class="kpi-foot">${foot || ""}</span>
  </div>`;
}

function errorBox(msg) {
  return `<div class="alert">${esc(msg)}</div>`;
}

function canWrite(me) { return me && (me.role === "owner" || me.role === "accountant"); }
