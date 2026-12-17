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
  const sections = [
    ["الموردين والمستحقات", [
      ["suppliers.html", "hub", "الرئيسية"],
      ["suppliers-directory.html", "dir", "الدليل"],
      ["supplier-form.html", "form", "مورد جديد"],
      ["supplier-360.html", "360", "ملف المورد"]
    ]],
    ["المدفوعات والشيكات", [
      ["supplier-payment-form.html", "pay", "تسجيل سداد"],
      ["supplier-future-checks.html", "fut", "الشيكات المستقبلية"],
      ["supplier-check-conversion.html", "conv", "تحويل الشيكات"],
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
  return '<div class="panel" style="padding:10px 12px;margin-bottom:14px">' + sections.map(sec =>
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0">' +
    '<span class="muted small" style="min-width:130px">' + sec[0] + '</span>' +
    sec[1].map(it => '<a class="btn btn-sm ' + (it[1] === active ? 'btn-primary' : '') + '" href="' + it[0] + '">' + it[2] + '</a>').join("") +
    '</div>').join("") + '</div>';
}

async function boot(active, render) {
  const s = requireSession(); if (!s) return;
  const me = await rpc("me", {});
  shell(active, me || window.__me || { tenant_name: "", full_name: "" }, { print: false });
  const c = document.getElementById("content");
  const b = document.getElementById("boot"); if (b) b.remove();
  try { await render(c, me); }
  catch (e) { c.innerHTML = errorBox(e.message || "تعذّر تحميل البيانات."); }
}
