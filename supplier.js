/* Shared pieces for the suppliers module: formatting, tables, chips, tabs. */

/* m2, m0, cur, dt, pct and esc are the shell's (ui.js): one implementation of each
   rule for the whole app, no per-module copies to drift. */

function badge(state) {
  const map = {
    "متأخر": "chip-warn", "مستحق اليوم": "chip-warn", "مستحق خلال 7 أيام": "chip",
    "قادم": "chip", "مسدد": "chip-teal", "غير مسدد": "chip", "مسدد جزئيا": "chip",
    "معلق": "chip-teal", "تم الصرف": "chip", "بدون رقم": "chip-warn",
    "مخطط": "chip", "مكتوب": "chip-teal", "ملغي": "chip-warn",
    "مفتوح": "chip", "نشط": "chip-teal", "متوقف": "chip-warn"
  };
  return '<span class="chip ' + (map[state] || "") + '">' + esc(state || "—") + '</span>';
}

function table(cols, rows, foot, cards) {
  const head = '<div class="table-wrap ' + (cards ? 'cards' : '') + '"><table class="table"><thead><tr>' + cols.map(c => '<th>' + c + '</th>').join("") + '</tr></thead>';
  if (!rows.length) {
    return head + '<tbody><tr><td class="empty" colspan="' + cols.length + '">لا توجد بيانات</td></tr></tbody></table></div>';
  }
  return head + '<tbody>' + rows.join("") + '</tbody>' + (foot ? '<tfoot><tr>' + foot + '</tr></tfoot>' : '') + '</table></div>';
}

function cardList(rows) { return '<div class="card-list">' + rows.join("") + '</div>'; }
function money(v, cls) { return '<span class="num ' + (cls || "") + '">' + m2(v) + '</span>'; }

function moduleNav(active) {
  /* شريط تنقّل واحد رفيع (سطر واحد) بدل شبكة الأزرار.
     على اللاب: العناصر المستخدمة كتير ظاهرة، والباقي في «المزيد».
     على الموبايل: ٣ عناصر أساسية + «المزيد». مفيش شبكة أزرار على الموبايل. */
  const GROUPS = [
    ["الموردين والمستحقات", [
      ["suppliers.html", "hub", "الرئيسية"],
      ["suppliers-directory.html", "dir", "الدليل"],
      ["supplier-form.html", "form", "مورد جديد"],
      ["supplier-360.html", "360", "ملف المورد"]
    ]],
    ["المدفوعات والشيكات", [
      ["supplier-payment-form.html", "pay", "تسجيل سداد"],
      ["supplier-check-conversion.html", "conv", "تحويل الشيكات"],
      ["supplier-future-checks.html", "fut", "الشيكات المستقبلية"],
      ["supplier-check-distribution.html", "dist", "توزيع الشيكات"]
    ]],
    ["الاستحقاقات والتوريدات", [
      ["supplier-due-schedule.html", "due", "جدول الاستحقاقات"],
      ["supplier-deliveries.html", "del", "التوريدات"],
      ["supplier-delivery-installments.html", "inst", "جدول السداد"]
    ]],
    ["الأرصدة والتقارير", [
      ["supplier-dashboard.html", "dash", "اللوحة"],
      ["supplier-statements.html", "stmt", "الكشوف"],
      ["supplier-opening-balances.html", "open", "الأرصدة الافتتاحية"],
      ["supplier-invoice-import.html", "imp", "استيراد الفواتير"],
      ["supplier-360-print.html", "p360", "طباعة الملف"],
      ["supplier-deliveries-print.html", "pdel", "طباعة التوريدات"],
      ["supplier-check-conversion-print.html", "pconv", "طباعة الشيكات"]
    ]]
  ];
  const PRIMARY = ["hub", "conv", "pay"];        /* ظاهرة على الموبايل */
  const DESKTOP = ["hub", "dir", "form", "360", "pay", "conv", "fut", "dist"]; /* ظاهرة على اللاب */

  const flat = [];
  GROUPS.forEach((g) => g[1].forEach((it) => flat.push({ href: it[0], key: it[1], label: it[2], group: g[0] })));

  /* لو الصفحة الحالية في «المزيد»، بنطلعها للسطر عشان المستخدم يشوف مكانه */
  let desk = flat.filter((x) => DESKTOP.indexOf(x.key) >= 0);
  const cur = flat.filter((x) => x.key === active)[0];
  if (cur && DESKTOP.indexOf(cur.key) < 0) {
    desk = desk.slice(0, Math.max(1, desk.length - 1)).concat([cur]);
    desk.sort((a, b) => flat.indexOf(a) - flat.indexOf(b));
  }
  const deskKeys = desk.map((x) => x.key);
  const more = flat.filter((x) => deskKeys.indexOf(x.key) < 0);

  const link = (x, cls) => '<a class="mn-a ' + cls + (x.key === active ? " on" : "") + '" href="' + x.href + '">' +
    esc(x.label) + "</a>";

  /* فواصل رفيعة بين المجموعات في السطر */
  let row = "";
  let lastGroup = null;
  desk.forEach((x) => {
    if (lastGroup !== null && x.group !== lastGroup) row += '<span class="mn-sep" aria-hidden="true"></span>';
    lastGroup = x.group;
    const mobile = PRIMARY.indexOf(x.key) >= 0 ? " mn-mob" : " mn-desk";
    row += link(x, "mn-row" + mobile);
  });

  /* «المزيد»: مجمّعة بعناوين الأقسام */
  let menu = "";
  GROUPS.forEach((g) => {
    const its = more.filter((x) => x.group === g[0]);
    if (!its.length) return;
    menu += '<div class="mn-gt">' + esc(g[0]) + "</div>" +
      its.map((x) => '<a class="mn-mi' + (x.key === active ? " on" : "") + '" href="' + x.href + '">' +
        esc(x.label) + "</a>").join("");
  });

  return '<nav class="mn" aria-label="أقسام الموردين">' +
    row +
    (more.length ? '<div class="mn-more"><button type="button" class="mn-btn" aria-expanded="false">المزيد' +
      '<span class="mn-car" aria-hidden="true"></span></button>' +
      '<div class="mn-menu" hidden>' + menu + "</div></div>" : "") +
    "</nav>";
}

/* أنماط الشريط: تُحقن مرة واحدة من هنا، فمافيش ملف CSS جديد */
(function () {
  if (document.getElementById("mn-css")) return;
  var st = document.createElement("style");
  st.id = "mn-css";
  st.textContent = [
    "@media (max-width:760px){.mn{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;flex-wrap:nowrap;-webkit-overflow-scrolling:touch}}",
    "@media (max-width:760px){.mn::-webkit-scrollbar{display:none}}",
    "@media (max-width:760px){.mn-more{position:sticky;inset-inline-end:0;background:var(--g-panel,#fff);box-shadow:-8px 0 10px -6px rgba(0,0,0,.18)}}",
    ".mn{position:relative;display:flex;align-items:center;gap:2px;height:44px;",
    "border-bottom:1px solid var(--g-line);margin:0 0 14px;overflow:visible}",
    ".mn-a{display:inline-flex;align-items:center;height:100%;padding:0 10px;font-size:12.5px;",
    "font-weight:500;color:var(--g-text-dim);text-decoration:none;white-space:nowrap;",
    "border-bottom:2px solid transparent}",
    ".mn-a:hover{color:var(--g-teal);background:transparent;text-decoration:none}",
    ".mn-a.on{color:var(--g-teal);font-weight:700;border-bottom-color:var(--g-teal)}",
    ".mn-sep{width:1px;height:18px;background:var(--g-line);margin:0 6px;flex:0 0 auto}",
    ".mn-more{position:relative;margin-inline-start:auto}",
    ".mn-btn{display:inline-flex;align-items:center;gap:5px;border:0;background:transparent;",
    "color:var(--g-text-dim);font:inherit;font-size:12.5px;font-weight:600;padding:6px 8px;",
    "border-radius:8px;cursor:pointer;height:30px}",
    ".mn-btn:hover{background:var(--g-bg-soft);color:var(--g-text)}",
    ".mn-car{width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;",
    "border-top:5px solid currentColor;display:inline-block}",
    ".mn-menu{position:absolute;top:calc(100% + 4px);inset-inline-start:0;min-width:210px;z-index:80;",
    "background:var(--g-panel,#fff);border:1px solid var(--g-line);border-radius:12px;padding:6px;",
    "box-shadow:0 14px 34px rgba(15,23,32,.18)}",
    ".mn-menu[hidden]{display:none}",
    ".mn-gt{font-size:10.5px;color:var(--g-text-mute);padding:6px 8px 3px;font-weight:700}",
    ".mn-mi{display:block;padding:7px 9px;border-radius:8px;font-size:12.5px;color:var(--g-text);",
    "text-decoration:none;white-space:nowrap}",
    ".mn-mi:hover{background:var(--g-bg-soft);text-decoration:none}",
    ".mn-mi.on{background:var(--g-teal);color:#fff;font-weight:600}",
    "@media (max-width:760px){",
    ".mn{height:42px;gap:0;overflow:visible}",
    ".mn .mn-desk{display:none}",
    ".mn-a{padding:0 8px;font-size:12px}",
    ".mn-sep{display:none}",
    ".mn-more{margin-inline-start:auto}",
    ".mn-menu{min-width:200px}",
    "}"
  ].join("");
  document.head.appendChild(st);
  /* توسيط التاب الحالي على الموبايل بعد ما الشريط يتحقن */
  (function centerActive(){
    var tries = 0;
    var t = setInterval(function(){
      tries++;
      var on = document.querySelector(".mn-a.on");
      if (on && on.scrollIntoView) {
        try { on.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) { on.scrollIntoView(); }
        clearInterval(t);
      } else if (tries > 20) { clearInterval(t); }
    }, 150);
  })();
  /* فتح/قفل «المزيد» */
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".mn-btn") : null;
    var open = document.querySelectorAll(".mn-menu:not([hidden])");
    if (btn) {
      var box = btn.parentNode.querySelector(".mn-menu");
      var wasOpen = box && !box.hidden;
      Array.prototype.forEach.call(open, function (m) { m.hidden = true; });
      if (box) { box.hidden = wasOpen; btn.setAttribute("aria-expanded", wasOpen ? "false" : "true"); }
      e.preventDefault();
      return;
    }
    if (open.length && !(e.target.closest && e.target.closest(".mn-menu"))) {
      Array.prototype.forEach.call(open, function (m) { m.hidden = true; });
      Array.prototype.forEach.call(document.querySelectorAll(".mn-btn"), function (b) { b.setAttribute("aria-expanded", "false"); });
    }
  });
})();

async function boot(active, render) {
  const s = requireSession(); if (!s) return;
  const me = await rpc("me", {});
  shell(active, me || window.__me || { tenant_name: "", full_name: "" }, { print: false });
  const c = document.getElementById("content");
  const b = document.getElementById("boot"); if (b) b.remove();
  try { await render(c, me); }
  catch (e) { c.innerHTML = errorBox(e.message || "تعذّر تحميل البيانات."); }
}
