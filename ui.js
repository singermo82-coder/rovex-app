/* Shared formatting and the page shell. */

const moneyFmt = (d) => new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtMoney = (v) => moneyFmt(0).format(Number(v || 0));
const fmtMoney2 = (v) => moneyFmt(2).format(Number(v || 0));
const fmtPct = (v, d = 1) => Number(v || 0).toFixed(d) + "%";
/* the suppliers module calls its formatters by their own names; these are thin
   aliases over the shell's, so each rule has exactly one implementation */
const m2 = fmtMoney2, m0 = fmtMoney, pct = fmtPct;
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
  { type: "link", href: "banks.html", key: "banks", label: "البنوك والخزينة" },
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
.print-head { display:flex; justify-content:space-between; align-items:flex-start; gap:16px;
  border-bottom:1px solid #333; padding-bottom:8px; margin-bottom:10px; }
.print-company { font-weight:700; font-size:17px; }
.print-title { color:#0b6f61; font-size:12px; font-weight:600; letter-spacing:1px; margin-top:2px; }
.print-period { font-size:12.5px; color:#55616f; text-align:left; line-height:1.8; }
.print-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:8px; margin:8px 0 12px; }
.print-kpis div { border:1px solid #dfe5ec; border-radius:8px; padding:6px 9px; }
.print-kpis span { display:block; font-size:10.5px; color:#77828f; }
.print-kpis b { display:block; font-size:15px; }
.print-doc h3 { font-size:13px; margin:12px 0 5px; }
.print-doc table { width:100%; border-collapse:collapse; font-size:11px; }
.print-doc thead { display:table-header-group; }
.print-doc th { background:#eef1f5; color:#55616f; font-weight:600; text-align:right; padding:5px 7px; border-bottom:1px solid #d8d8d8; }
.print-doc td { padding:4px 7px; border-bottom:1px solid #eceff3; }
.print-doc tfoot th { background:#f7f9fb; border-top:1px solid #333; }
.print-doc .num, .print-doc td.n { text-align:right; direction:ltr; unicode-bidi:embed; }
.print-foot { position:absolute; bottom:0; left:0; right:0; display:flex; justify-content:space-between;
  border-top:1px solid #d8d8d8; padding-top:5px; font-size:10px; color:#77828f; }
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
  let h = '<div class="print-head"><div><div class="print-company">' + esc(cfg.company || "") +
    '</div><div class="print-title">' + esc(cfg.title || "") + '</div></div><div class="print-period">' +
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
  const holder = document.createElement("div");
  holder.style.cssText = "position:absolute;left:-9999px;top:0;width:" + PRINT_W + "px";
  holder.innerHTML = "<style>" + PRINT_CSS + "</style>";
  const doc = document.createElement("div");
  doc.className = "print-doc";
  holder.appendChild(doc);
  document.body.appendChild(holder);

  const budget = PRINT_H - 2;
  const pages = [];
  let page = null;
  let tbody = null;
  let curSec = -1;

  const height = () => page.getBoundingClientRect().height;

  const newPage = () => {
    page = document.createElement("section");
    page.className = "print-page";
    page.innerHTML = printHeadHtml(cfg, pages.length === 0);
    doc.appendChild(page);
    pages.push(page);
    tbody = null;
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
    tbody = tbl.querySelector("tbody");
    curSec = si;
  };

  newPage();
  (cfg.sections || []).forEach((sec, si) => {
    if (curSec >= 0) newPage();
    openSection(si);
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
  window.__printDiag = { pageBox: PRINT_H, width: PRINT_W, pages: total, heights: heights };
  return html;
}

/* after render: if any page is taller than its box the page count is a lie, so
   every footer drops the total and keeps the page number alone. */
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
