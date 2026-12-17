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

const NAV_MODULES = [
  { type: "link", href: "index.html", key: "dashboard", label: "لوحة المتابعة" },
  { type: "module", key: "customers", label: "العملاء", sections: [
      { label: "بيانات العملاء", links: [
          { href: "customers.html", key: "customers", label: "العملاء" },
          { href: "statement.html", key: "statement", label: "كشف الحساب" } ] },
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
    return `<div class="nav-group${open}">
        <button class="nav-module" type="button" aria-expanded="${inside ? "true" : "false"}">
          <span>${m.label}</span><span class="nav-caret" aria-hidden="true"></span>
        </button>
        <div class="nav-sections">${sections}</div>
      </div>`;
  }).join("");
}

function activeLabelFor(active) {
  const here = currentPage();
  for (const m of NAV_MODULES) {
    if (m.type === "link") { if (m.href === here || m.key === active) return m.label; continue; }
    for (const s of m.sections) for (const l of s.links) {
      if (l.href === here || l.key === active) return l.label;
    }
  }
  return "";
}

function shell(active, me) {
  const links = navMarkup(active);
  const activeLabel = activeLabelFor(active);

  document.body.insertAdjacentHTML("afterbegin", `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark"><img src="brand-mark.svg" alt=""></div>
          <div class="brand-copy"><strong class="wordmark">ROVEX</strong><small>${esc(me ? me.tenant_name : "إدارة الأعمال")}</small></div>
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
        <strong class="wordmark">ROVEX</strong>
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
  window.__me = me || null;
  wireNavModules();
  wireNavPanel();
  wirePrint();
}

function wireNavModules() {
  document.querySelectorAll(".nav-module").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.closest(".nav-group");
      const open = group.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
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

/* ---------- print / PDF ----------
   A report page prints as a document, not as a screenshot of the app: the
   print head carries the company, the report title and the period it covers,
   the app chrome is dropped by the print stylesheet, and the data table is
   forced back to a real table so its header row repeats on every page. */
function companyName() {
  return (window.__me && (window.__me.tenant_name || window.__me.company_name)) || "";
}

function buildPrintHead() {
  const content = document.getElementById("content");
  if (!content) return;
  const table = content.querySelector(".table");
  const cards = content.querySelector(".card-list");
  if (!table && !cards) return;
  const h1 = content.querySelector(".page-head h1");
  const period = content.querySelector(".page-head p");
  const head = document.createElement("div");
  head.className = "print-head";
  head.innerHTML = `
    <div class="ph-row"><b>${esc(companyName())}</b><span>${esc(fmtDate(new Date().toISOString().slice(0, 10)))}</span></div>
    <h2>${esc(h1 ? h1.textContent.trim() : document.title)}</h2>
    <div class="ph-period">${esc(period ? period.textContent.trim() : "")}</div>`;
  const old = content.querySelector(".print-head");
  if (old) old.remove();
  content.prepend(head);
}

function wirePrint() {
  const content = document.getElementById("content");
  if (!content) return;
  let scheduled = false;
  const refresh = () => {
    scheduled = false;
    if (!content.querySelector(".table, .card-list")) return;
    buildPrintHead();
    const side = content.querySelector(".page-head-side");
    if (side && !side.querySelector(".print-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-ghost print-btn";
      btn.textContent = "طباعة / PDF";
      btn.addEventListener("click", () => { buildPrintHead(); window.print(); });
      side.appendChild(btn);
    }
  };
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(refresh, 30);
  });
  observer.observe(content, { childList: true, subtree: true });
  window.addEventListener("beforeprint", buildPrintHead);
  refresh();
}
