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
  var MAPPED = (SECTION !== undefined);
  var OPEN = (SECTION === "");        /* لوحة الإدارة والاختصارات — متاحة للكل */

  /* نخفي الصفحة لحد ما نقرر — ممنوع يبان أي رقم قبل الحكم */
  try { document.documentElement.style.visibility = "hidden"; } catch (e) {}

  /* أسماء عربية للشاشات — تظهر في شاشة «مش من صلاحياتك» كروابط للشاشات المسموحة */
  var PAGE_LABELS = {
    "weekly-overdue.html": "تقرير المتأخرات",
    "bank-daily-report.html": "التقرير اليومي للبنوك",
    "account.html": "الحساب",
    "dashboard.html": "لوحة الإدارة"
  };

  function deny(allowedPages) {
    try {
      document.documentElement.style.visibility = "visible";
      var links = "";
      if (allowedPages && allowedPages.length) {
        links = allowedPages.filter(function (p) {
          return p.indexOf("print") < 0 && PAGE_LABELS[p];
        }).map(function (p) {
          return '<a href="' + p + '" style="display:inline-block;background:#2E6B52;color:#fff;text-decoration:none;padding:9px 18px;border-radius:9px;font-weight:700;margin:4px">' + PAGE_LABELS[p] + '</a>';
        }).join("");
      }
      if (!links) {
        links = '<a href="dashboard.html" style="display:inline-block;background:#2E6B52;color:#fff;text-decoration:none;padding:9px 18px;border-radius:9px;font-weight:700">رجوع للوحة الإدارة</a>';
      }
      /* عارضة مثبتة فوق الصفحة كلها — مستقلة عن body عشان أي رندر بعد كده مايشيلهاش */
      var ov = document.createElement("div");
      ov.id = "perm-deny";
      ov.setAttribute("dir", "rtl");
      ov.setAttribute("style", "position:fixed;top:0;right:0;left:0;bottom:0;z-index:2147483647;background:#f7f5ef;" +
        "display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,Segoe UI,Arial;overflow:auto");
      ov.innerHTML = '<div style="max-width:520px;background:#fff;border:1px solid #e2ddcf;border-radius:14px;padding:26px;text-align:center;box-shadow:0 6px 24px rgba(60,48,20,.08)">' +
        '<div style="font-size:19px;font-weight:800;color:#8C3B3B;margin-bottom:8px">مش من صلاحياتك</div>' +
        '<div style="font-size:14px;line-height:1.9;color:#4b4638">الشاشة دي مش ضمن الشاشات اللي مسموح لك بيها.<br>لو محتاجها، كلّم مدير النظام يضيفها ليك.</div>' +
        '<div style="margin-top:16px">' + links + '</div>' +
        '</div>';
      document.documentElement.appendChild(ov);
      /* ونخفي محتوى الصفحة من تحت العارضة كمان */
      setTimeout(function () { try { if (document.body) document.body.style.display = "none"; } catch (e) {} }, 0);
      setTimeout(function () { try { if (document.body) document.body.style.display = "none"; } catch (e) {} }, 1200);
    } catch (e) {}
    /* وأي نداء للسيرفر يتقفل كمان — الصفحة ماتجيبش بيانات وهي ممنوعة */
    window.__PERM_DENIED = SECTION || PAGE;
  }

  function allow() {
    try { document.documentElement.style.visibility = "visible"; } catch (e) {}
  }

  /* قسم «reports» العام مايفتحش تقارير لوحدها — لازم التقرير نفسه يكون ممنوح */
  function sectionAllows(p) {
    var perms = (p && p.permissions) || {};
    return !!(perms[SECTION] && perms[SECTION].view);
  }

  /* القرار النهائي:
     ١) المالك دايمًا داخل.
     ٢) لو المستخدم ليه قايمة شاشات (api.my_screens) — القايمة هي المسموح بالظبط،
        وأي شاشة مش فيها بترجع «مش من صلاحياتك» حتى لو كان قسمها مفتوح للكل.
     ٣) غير كده: نفس الحكم القديم بالأقسام. */
  function decide(p, screens) {
    if (!p || p.is_owner) { allow(); return; }
    if (screens && screens.length) {
      if (screens.indexOf(PAGE) >= 0) { allow(); return; }
      deny(screens); return;
    }
    if (!MAPPED || OPEN) { allow(); return; }
    if (sectionAllows(p)) { allow(); return; }
    deny();
  }

  function check() {
    var fn = window.rpc || window.call;
    if (typeof fn !== "function") { allow(); return; }
    Promise.resolve(fn("me_permissions")).then(function (p) {
      return Promise.resolve(fn("my_screens")).then(function (screens) {
        decide(p, screens);
      }).catch(function () { decide(p, null); });
    }).catch(function () { allow(); });
  }

  /* شبكة أمان: لو أي حاجة علّقت، الصفحة تفتح بعد ٤ ثواني — ممنوع نقفل البرنامج */
  setTimeout(allow, 4000);

  var tries = 0;
  (function wait() {
    if (window.rpc || window.call) { check(); return; }
    if (++tries > 60) { allow(); return; }   /* ٦ ثواني وبعدها مانقفلش الصفحة */
    setTimeout(wait, 100);
  })();
})();
