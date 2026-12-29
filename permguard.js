/* permguard.js — حارس الصلاحيات على الشاشة نفسها، مش على القايمة بس.
   بيتحمّل أول حاجة في كل صفحة: يخفي الصفحة لحد ما يعرف صلاحيات المستخدم،
   ولو الشاشة مش من حقه بيوقف كل حاجة ويوري شاشة «غير مصرح» بالعربي.
   ملاحظة: لو قراءة الصلاحيات نفسها فشلت (شبكة) بنسمح بالمرور — عشان ما نقفلش
   البرنامج على الناس بسبب عطل شبكة. القرار «ممنوع» لازم يكون صريح من السيرفر. */
(function () {
  var PUBLIC = { "login.html": 1, "signup.html": 1, "reset.html": 1, "index.html": 1, "style-preview.html": 1, "assistant-tests.html": 1 };
  var PAGE = (location.pathname.split("/").pop() || "index.html");
  if (PUBLIC[PAGE]) return;

  /* كل شاشة بتتبع قسم صلاحيات. الشاشات اللي مش في الخريطة بتفضل مفتوحة. */
  function sectionFor(p) {
    var m = {
      "dashboard.html": "", "shortcuts.html": "", "hub-customers.html": "customers",
      "hub-banks.html": "banks", "hub-acct.html": "ledger", "hub-suppliers.html": "suppliers",
      "hub-hr.html": "hr", "hub-cashflow.html": "cashflow", "hub-settings.html": "users",
      "customers.html": "customers", "customers-dashboard.html": "customers",
      "customers-directory.html": "customers", "customer-new.html": "customers",
      "customer-360.html": "customers", "customer-opening-balances.html": "customers",
      "due-schedule.html": "customers", "upcoming-dues.html": "customers",
      "collections.html": "collections", "customer-effects.html": "collections",
      "credit-limits.html": "customers", "credit-limits-print.html": "customers",
      "invoices.html": "invoices", "invoice-edit.html": "invoices", "invoice-print.html": "invoices",
      "inv-official.html": "invoices", "invoice-import.html": "invoices",
      "bank-daily-entry.html": "banks", "bank-due-checks.html": "banks", "banks.html": "banks",
      "bank-settlements.html": "banks", "bank-statement.html": "banks", "bank-import.html": "banks",
      "bank-rates.html": "banks", "bank-connectivity.html": "banks",
      "bank-supplier-transfer.html": "banks", "bank-daily-report.html": "rep_bank",
      "cash-flow.html": "cashflow", "cash-flow-details.html": "cashflow", "position.html": "reports",
      "ledger.html": "ledger", "expenses.html": "ledger", "accounts.html": "ledger",
      "account.html": "ledger", "assets.html": "ledger", "closing.html": "ledger",
      "opening.html": "ledger", "opening-invoices.html": "ledger", "before-close.html": "ledger",
      "cancelled.html": "ledger",
      "suppliers.html": "suppliers", "supplier-deliveries.html": "suppliers",
      "supplier-dashboard.html": "suppliers", "supplier-form.html": "suppliers",
      "suppliers-home.html": "suppliers", "suppliers-directory.html": "suppliers",
      "supplier-due-schedule.html": "suppliers", "supplier-future-checks.html": "suppliers",
      "supplier-payment-form.html": "suppliers", "supplier-payment-multi.html": "suppliers",
      "supplier-statements.html": "suppliers", "supplier-statement.html": "suppliers",
      "supplier-check-distribution.html": "suppliers", "supplier-check-conversion.html": "suppliers",
      "supplier-check-cleanup.html": "suppliers", "supplier-check-edit.html": "suppliers",
      "supplier-opening-balances.html": "suppliers", "supplier-invoice-import.html": "suppliers",
      "supplier-delivery-installments.html": "suppliers", "supplier-360.html": "suppliers",
      "hr.html": "hr", "hr-employees.html": "hr", "hr-employee.html": "hr", "hr-attendance.html": "hr",
      "hr-contracts.html": "hr", "hr-leaves.html": "hr", "hr-org.html": "hr", "hr-payroll.html": "hr",
      "hr-payslip.html": "hr", "hr-reports.html": "hr", "hr-settings.html": "hr",
      "hr-shifts.html": "hr", "hr-settlement.html": "hr",
      "fleet.html": "fleet",
      "facility.html": "facilities", "facility-open.html": "facilities",
      "facility-cheques.html": "facilities", "credit-facilities.html": "facilities",
      "budget.html": "reports",
      "users.html": "users", "settings.html": "users", "company-settings.html": "users",
      "nav-settings.html": "users", "shortcuts-settings.html": "users",
      "styles-settings.html": "users", "brand-erp.html": "users", "notifications.html": "users",
      /* التقارير — كل تقرير بقسم لوحده */
      "weekly-overdue.html": "rep_weekly", "weekly-overdue-print.html": "rep_weekly",
      "weekly-control.html": "rep_weekly", "weekly-control-print.html": "rep_weekly",
      "weekly-entry.html": "rep_entry", "weekly-entry-print.html": "rep_entry",
      "statement.html": "rep_statement", "customer-statement.html": "rep_statement",
      "customer-statement-print.html": "rep_statement", "customer-360-print.html": "rep_statement",
      "collections-print.html": "rep_collections", "cash-flow-print.html": "rep_cashflow",
      "print-trial-balance.html": "rep_ledger", "print-balance-sheet.html": "rep_ledger",
      "print-income-statement.html": "rep_ledger",
      "print-bank-daily-report.html": "rep_bank", "print-bank-reconciliation.html": "rep_bank",
      "print-bank-settlements.html": "rep_bank", "print-bank-statement.html": "rep_bank",
      "rep-grades.html": "rep_grades", "rep-grades-trend.html": "rep_grades",
      "customer-grades.html": "rep_grades", "grade-criteria.html": "rep_grades",
      "customer-performance.html": "rep_grades", "period-compare.html": "customers",
      "delay-weeks.html": "customers", "delay-weeks-print.html": "customers",
      "delay-manual.html": "customers"
    };
    return m.hasOwnProperty(p) ? m[p] : undefined;
  }

  var SECTION = sectionFor(PAGE);
  if (SECTION === undefined) return;          /* شاشة غير مصنّفة: سيبها زي ما هي */
  if (SECTION === "") return;                  /* لوحة الإدارة والاختصارات للكل */

  /* نخفي الصفحة لحد ما نقرر — ممنوع يبان أي رقم قبل الحكم */
  try { document.documentElement.style.visibility = "hidden"; } catch (e) {}

  function deny() {
    try {
      document.documentElement.style.visibility = "visible";
      var html = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f7f5ef;font-family:system-ui,Segoe UI,Arial">' +
        '<div style="max-width:520px;background:#fff;border:1px solid #e2ddcf;border-radius:14px;padding:26px;text-align:center;box-shadow:0 6px 24px rgba(60,48,20,.08)">' +
        '<div style="font-size:19px;font-weight:800;color:#8C3B3B;margin-bottom:8px">مش من صلاحياتك</div>' +
        '<div style="font-size:14px;line-height:1.9;color:#4b4638">الشاشة دي مش ضمن الأقسام اللي مسموح لك بيها.<br>لو محتاجها، كلّم مدير النظام يضيفها لصلاحياتك.</div>' +
        '<div style="margin-top:16px"><a href="dashboard.html" style="display:inline-block;background:#2E6B52;color:#fff;text-decoration:none;padding:9px 18px;border-radius:9px;font-weight:700">رجوع للوحة الإدارة</a></div>' +
        '</div></div>';
      document.body.innerHTML = html;
    } catch (e) {}
    /* وأي نداء للسيرفر يتقفل كمان — الصفحة ماتجيبش بيانات وهي ممنوعة */
    window.__PERM_DENIED = SECTION;
  }

  function allow() {
    try { document.documentElement.style.visibility = "visible"; } catch (e) {}
  }

  function check() {
    var fn = window.rpc || window.call;
    if (typeof fn !== "function") { allow(); return; }
    Promise.resolve(fn("me_permissions")).then(function (p) {
      if (!p || p.is_owner) { allow(); return; }
      var perms = p.permissions || {};
      var ok = !!(perms[SECTION] && perms[SECTION].view);
      if (ok) { allow(); return; }
      /* قسم «reports» العام مايفتحش تقارير لوحدها — لازم التقرير نفسه يكون ممنوح */
      deny();
    }).catch(function () { allow(); });
  }

  var tries = 0;
  (function wait() {
    if (window.rpc || window.call) { check(); return; }
    if (++tries > 60) { allow(); return; }   /* ٦ ثواني وبعدها مانقفلش الصفحة */
    setTimeout(wait, 100);
  })();
})();
