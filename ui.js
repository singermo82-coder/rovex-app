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
  { type: "link", href: "index.html", key: "dashboard", label: "لوحة المتابعة" },
  { type: "module", key: "customers", label: "العملاء", sections: [
      { label: "بيانات العملاء", links: [
          { href: "customers.html", key: "customers", label: "العملاء" },
          { href: "statement.html", key: "statement", label: "كشف الحساب" },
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
  { type: "link", href: "banks.html", key: "banks", label: "البنوك والخزينة" },
  { type: "link", href: "credit-facilities.html", key: "facilities", label: "التسهيلات المصرفية" },
  { type: "link", href: "facility-open.html", key: "fac_open", label: "مضاربة جديدة" },
  { type: "link", href: "facility-cheques.html", key: "fac_cheques", label: "صرف الشيكات" },
  { type: "module", key: "cashflow", label: "التدفقات النقدية", sections: [
      { label: "السيولة", links: [
          { href: "cash-flow.html", key: "cashflow", label: "مركز السيولة" },
          { href: "cash-flow-details.html", key: "cashflow_details", label: "الحركة التفصيلية" } ] } ] },
  { type: "module", key: "suppliers", label: "الموردين والمستحقات", sections: [
      { label: "الموردين والمستحقات", links: [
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
          { href: "supplier-due-schedule.html", key: "sup_due", label: "جدول الاستحقاقات" },
          { href: "supplier-deliveries.html", key: "sup_del", label: "التوريدات" },
          { href: "supplier-delivery-installments.html", key: "sup_inst", label: "جدول السداد" } ] },
      { label: "الأرصدة والتقارير", links: [
          { href: "supplier-dashboard.html", key: "sup_dash", label: "اللوحة" },
          { href: "supplier-statements.html", key: "sup_stmt", label: "الكشوف" },
          { href: "supplier-opening-balances.html", key: "sup_open", label: "الأرصدة الافتتاحية" },
          { href: "supplier-invoice-import.html", key: "sup_imp", label: "استيراد الفواتير" } ] } ] },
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

function shell(active, me, opts) {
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
  if (!opts || opts.print !== false) wirePrint();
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
.print-closing .sign { display:grid; grid-template-columns:repeat(3,1fr); gap:20px; margin-top:18px; font-size:12px; color:#55616f; }
.print-closing .sign div { border-top:1px solid #d8d8d8; padding-top:8px; text-align:center; }
.print-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:8px; margin:8px 0 12px; }
.print-kpis div { border:1px solid #dfe5ec; border-radius:8px; padding:6px 9px; }
.print-kpis span { display:block; font-size:10.5px; color:#77828f; }
.print-kpis b { display:block; font-size:15px; direction:ltr; unicode-bidi:embed; text-align:right; }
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
