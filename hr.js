/* hr.js — shared shell, helpers and a demo data layer for the HR module.
   Loads after ui.js: it adds the module to the app's own nav array, so the
   sidebar, the panel and the breakpoints stay exactly the app's. */

/* The nav entry for this module lives in ui.js (the app shell owns the menu).
   Nothing here injects into NAV_MODULES. */

/* ---------- helpers (guarded: ui.js and banks.js define some of these) ---------- */
if (typeof window.head !== "function") {
  window.head = function head(eyebrow, title, sub, actions) {
    return `<div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>
      <p class="muted">${sub || ""}</p></div><div class="page-head-side">${actions || ""}</div></div>`;
  };
}
if (typeof window.panel !== "function") {
  window.panel = function panel(title, body, side) {
    return `<div class="panel">${title ? `<div class="panel-head"><h2>${esc(title)}</h2><div>${side || ""}</div></div>` : ""}${body}</div>`;
  };
}
if (typeof window.alertBox !== "function") {
  window.alertBox = (m, ok) => `<div class="alert ${ok ? "alert-ok" : ""}">${esc(m)}</div>`;
}
const hrNum = (v, d = 2) => Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const hr0 = (v) => Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const hrDate = (v) => (v ? String(v).slice(0, 10).split("-").reverse().join("/") : "—");
const hrMonth = (y, m) => `${String(m).padStart(2, "0")}/${y}`;
const HR_STATUS = {
  active: ["نشط", "ok"], on_leave: ["في إجازة", "warn"], suspended: ["موقوف", "warn"],
  terminated: ["منتهي", "off"], draft: ["مسودة", "off"], computed: ["محسوب", "warn"],
  approved: ["معتمد", "ok"], posted: ["مرحّل", "ok"], reversed: ["معكوس", "off"],
  submitted: ["بانتظار الاعتماد", "warn"], rejected: ["مرفوض", "off"], cancelled: ["ملغي", "off"],
  present: ["حاضر", "ok"], absent: ["غائب", "bad"], leave: ["إجازة", "warn"], rest: ["راحة", "off"],
  holiday: ["عطلة", "off"], sick: ["مرضي", "warn"], remote: ["عن بعد", "warn"]
};
const hrPill = (k) => {
  const s = HR_STATUS[k] || [k || "—", "off"];
  return `<span class="hr-pill hr-pill-${s[1]}">${esc(s[0])}</span>`;
};

/* ---------- data layer ----------
   In production every call is the app's own rpc(). With ?demo=1 the page
   renders from fixed sample rows so the layout can be checked without a
   session; the demo never writes and never touches the database. */
const HR_DEMO = new URLSearchParams(location.search).get("demo") === "1";
const HRC = async (fn, args) => {
  if (HR_DEMO) return demoCall(fn, args || {});
  const p = rpc(fn, args || {});
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("انتهت مهلة الاتصال قبل وصول الرد")), 20000))]);
};

function hrBoot(active, fn) {
  document.addEventListener("DOMContentLoaded", async () => {
    const b = document.getElementById("boot");
    try {
      const me = HR_DEMO ? { full_name: "م. محمد صلاح", role: "owner", role_name: "مالك", tenant_name: "مصنع النور" }
                         : await rpc("me", {});
      shell(active, me);
      if (b) b.remove();
      await fn(me);
    } catch (e) {
      if (b) b.innerHTML = alertBox(e.message || "تعذّر تحميل الصفحة.");
      const err = document.getElementById("err");
      if (err) { err.innerHTML = alertBox(e.message || "تعذّر تحميل الصفحة."); err.style.display = "block"; }
    }
  });
}

function hrError(e) {
  const box = document.getElementById("err");
  if (box) { box.innerHTML = alertBox(e.message || "تعذّر تنفيذ الطلب."); box.style.display = "block"; }
}

/* ---------- demo fixtures ----------
   One builder for a slip, used by both the run and the slip page, so the two
   cannot disagree: the base, the insurance and the tax all come from the same
   numbers, exactly as hr.payslip_compute does in the database. */
const DEMO = (() => {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  /* Law 7/2024 art 8: ladder, with the lower brackets falling away above 600k */
  function taxAnnual(annual) {
    const inc = Math.floor(Math.max(0, annual) / 10) * 10;
    if (inc >= 1200000) return r2(inc * 0.275);
    let first = 1;
    if (inc >= 800000) first = 6;
    else if (inc >= 700000) first = 5;
    else if (inc >= 600000) first = 4;
    const bands = [
      [1, 40000, 0.00], [40000, 55000, 0.10], [55000, 70000, 0.15],
      [70000, 200000, 0.20], [200000, 400000, 0.225], [400000, Infinity, 0.25]
    ];
    let tax = 0;
    bands.forEach(([lo, hi, rate], idx) => {
      if (idx + 1 < first) return;
      tax += Math.max(0, Math.min(inc, hi) - lo) * rate;
    });
    return r2(tax);
  }

  const depts = [
    { id: "d0", name: "المصنع", code: "PLANT", parent_id: null, manager: "م. محمد صلاح", cost_center: "CC-100", headcount: 69, payroll_cost: 1112000 },
    { id: "d1", name: "الإنتاج", code: "PRD", parent_id: "d0", manager: "أحمد سيد عبد الحميد", cost_center: "CC-110", headcount: 42, payroll_cost: 612000 },
    { id: "d2", name: "الجودة", code: "QA", parent_id: "d1", manager: "هدى فتحي محمود", cost_center: "CC-120", headcount: 6, payroll_cost: 96000 },
    { id: "d3", name: "المخازن", code: "WH", parent_id: "d0", manager: "طارق عبد الله ناصر", cost_center: "CC-130", headcount: 9, payroll_cost: 118000 },
    { id: "d4", name: "المبيعات", code: "SAL", parent_id: "d0", manager: "سارة وليد شاكر", cost_center: "CC-140", headcount: 7, payroll_cost: 154000 },
    { id: "d5", name: "الإدارة المالية", code: "FIN", parent_id: "d0", manager: null, cost_center: "CC-150", headcount: 5, payroll_cost: 132000 }
  ];

  const raw = [
    ["e1", "EMP-001", "أحمد سيد عبد الحميد", "مشرف إنتاج", "الإنتاج", 12000, 3000, "active", "2016-03-01", 4, 0],
    ["e2", "EMP-002", "منى إبراهيم حسن", "محاسب أول", "الإدارة المالية", 14000, 2500, "active", "2019-07-14", 0, 800],
    ["e3", "EMP-003", "كريم مصطفى علي", "فني صيانة", "الإنتاج", 9000, 1800, "active", "2021-01-05", 0, 0],
    ["e4", "EMP-004", "هدى فتحي محمود", "أخصائي جودة", "الجودة", 11000, 2000, "active", "2020-09-20", 4, 0],
    ["e5", "EMP-005", "طارق عبد الله ناصر", "أمين مخزن", "المخازن", 7500, 1200, "on_leave", "2022-05-02", 0, 0],
    ["e6", "EMP-006", "سارة وليد شاكر", "مندوب مبيعات", "المبيعات", 8000, 3500, "active", "2023-02-11", 0, 0],
    ["e7", "EMP-007", "مصطفى جمال الدين", "عامل إنتاج", "الإنتاج", 7000, 900, "active", "2024-06-01", 4]
  ];

  const list = raw.map(([id, code, name, job, dept, basic, allow, status, hire, ot, insurable]) => ({
    id, code, name, job, department: dept, status, hire_date: hire, basic, allowances: allow,
    gross: basic + allow, insurable: insurable || 0, phone: "0100 000 0000", insurance_no: "2" + code.slice(4)
  }));

  function makeSlip(e, otHours) {
    const basic = e.basic, allow = e.allowances;
    const hourly = basic / 30 / 8;
    const overtime = r2(otHours * hourly * 1.35);
    const gross = r2(basic + allow + overtime);
    /* the contribution wage is basic + insurable allowances only: transport and
       housing are two of the four exclusions in Insurance Law 148/2019 art 1/8 */
    const base = r2(Math.min(Math.max(basic + (e.insurable || 0), 2700), 16700));
    const ins = r2(base * 0.11);
    const empr = r2(base * 0.1875);
    const tax = r2(taxAnnual(gross * 12 - ins * 12 - 20000) / 12);
    const net = r2(gross - ins - tax);
    return {
      id: "s-" + e.id, employee_id: e.id, name: e.name, code: e.code, department: e.department,
      days_worked: 26, days_absent: 0, basic, allowances: allow, overtime,
      gross, insurance_base: base, insurance_employee: ins, insurance_employer: empr,
      tax, penalties: 0, net, employer_cost: r2(gross + empr),
      lines: [
        { kind: "earning", name_ar: "الأجر الأساسي", qty: 26, rate: r2(basic / 30), amount: basic },
        { kind: "earning", name_ar: "البدلات", amount: allow },
        { kind: "earning", name_ar: "عمل إضافي", qty: otHours, rate: r2(hourly), amount: overtime },
        { kind: "deduction", name_ar: "تأمينات اجتماعية — حصة العامل", amount: ins },
        { kind: "deduction", name_ar: "ضريبة كسب العمل", amount: tax },
        { kind: "employer", name_ar: "تأمينات — حصة صاحب العمل", amount: empr }
      ]
    };
  }

  const slips = raw.map((row, i) => makeSlip(list[i], row[9]));

  const totals = slips.reduce((a, s) => ({
    employees: a.employees + 1,
    gross: r2(a.gross + s.gross),
    net: r2(a.net + s.net),
    tax: r2(a.tax + s.tax),
    insurance_employee: r2(a.insurance_employee + s.insurance_employee),
    insurance_employer: r2(a.insurance_employer + s.insurance_employer),
    employer_cost: r2(a.employer_cost + s.employer_cost)
  }), { employees: 0, gross: 0, net: 0, tax: 0, insurance_employee: 0, insurance_employer: 0, employer_cost: 0 });

  /* --- end-of-service demo calculation ---------------------------------
     Mirrors hr.settle_calc (013) so the screen and the database cannot
     tell two different stories. Rates come from the same rule register. */
  const BIRTH = { e1: "1962-04-10", e2: "1990-01-15", e3: "1995-08-22",
                  e4: "1992-11-03", e5: "1988-06-30", e6: "1996-02-19", e7: "1998-09-12" };
  const SRULES = { gratuity_age: 60, gratuity_rate_first5: 0.5, gratuity_rate_after: 1,
                   gratuity_basis: 0, notice_months: 3, unfair_dismissal_months: 2 };
  const LPAY = { e1: { type: "إجازة سنوية", code: "ANNUAL", remaining: 22 },
                 e2: { type: "إجازة سنوية", code: "ANNUAL", remaining: 0 },
                 e3: { type: "إجازة سنوية", code: "ANNUAL", remaining: 13 },
                 e4: { type: "إجازة سنوية", code: "ANNUAL", remaining: 12 },
                 e5: { type: "إجازة سنوية", code: "ANNUAL", remaining: 0 },
                 e6: { type: "إجازة سنوية", code: "ANNUAL", remaining: 9 },
                 e7: { type: "إجازة سنوية", code: "ANNUAL", remaining: 6 } };

  const yrsBetween = (a, b) => (new Date(a) - new Date(b)) / 86400000 / 365;
  const addYears = (d, n) => { const x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; };
  const round4 = (n) => Math.round(Number(n) * 10000) / 10000;

  function settleCalc(a) {
    const e = list.find((x) => x.id === a.employee_id) || list[0];
    const end = (a && a.end_date) || "2026-12-31";
    const opts = (a && a.opts) || {};
    const reason = (a && a.reason) || "resignation";
    const wage = e.basic + e.allowances;
    const daily = r2(wage / 30);
    const years = round4(yrsBetween(end, e.hire_date));
    const birth = BIRTH[e.id] || null;
    const age = birth ? Math.floor(yrsBetween(end, birth)) : null;
    const lines = [];
    const warnings = [];
    let paidYears = 0, grat = 0, notice = 0, unfair = 0, leavePay = 0, other = 0, ded = 0;

    if (!birth) warnings.push("تاريخ الميلاد غير مسجل — لا يمكن التحقق من سن المعاش (م171)");

    if (age !== null && age >= SRULES.gratuity_age) {
      paidYears = SRULES.gratuity_basis === 1 ? years : round4(Math.max(0, yrsBetween(end, addYears(birth, SRULES.gratuity_age))));
      grat = r2(wage * (Math.min(paidYears, 5) * SRULES.gratuity_rate_first5 +
                        Math.max(paidYears - 5, 0) * SRULES.gratuity_rate_after));
      lines.push({ key: "gratuity", label: "مكافأة نهاية الخدمة (م172)", amount: grat, article: "م172",
        basis: paidYears + " سنة × نصف شهر (أول 5) ثم شهر — أساس: " +
               (SRULES.gratuity_basis === 1 ? "كل مدة الخدمة" : "المدة بعد سن الستين") + " — أجر شهري " + Number(wage).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
    } else {
      lines.push({ key: "gratuity", label: "مكافأة نهاية الخدمة (م172)", amount: 0, article: "م172",
        basis: age === null ? "غير محسوبة — تاريخ الميلاد ناقص"
                            : "غير مستحقة — السن عند نهاية الخدمة " + age + " أقل من " + SRULES.gratuity_age });
    }

    if (opts.notice_served === false && (reason === "dismissal" || reason === "end_of_term")) {
      notice = r2(wage * SRULES.notice_months);
      lines.push({ key: "notice_pay", label: "أجر مقابل مدة الإخطار (م156/م164)", amount: notice,
        article: "م156، م164", basis: SRULES.notice_months + " شهر × " + Number(wage).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
    }
    if (reason === "dismissal" && opts.unfair) {
      unfair = r2(wage * SRULES.unfair_dismissal_months * years);
      lines.push({ key: "unfair", label: "تعويض فصل تعسفي (م165)", amount: unfair, article: "م165",
        basis: years + " سنة × " + SRULES.unfair_dismissal_months + " شهر × " + Number(wage).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
    }

    const lb = LPAY[e.id];
    const leaveLines = lb ? [{ leave_type_id: "lt1", code: lb.code, name: lb.type,
      remaining: lb.remaining, pays_out: true, amount: r2(Math.max(0, lb.remaining) * daily) }] : [];
    leavePay = leaveLines.reduce((s2, x) => s2 + x.amount, 0);
    if (leavePay > 0) lines.push({ key: "leave_pay", label: "بدل رصيد الإجازات (م125)", amount: leavePay,
      article: "م125", basis: "رصيد × أجر يومي " + Number(daily).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });

    if (e.id === "e3") {
      ded = 2000;
      lines.push({ key: "loans", label: "أقساط سلف مستحقة", amount: -ded, article: "",
        basis: "أقساط حالة الاستحقاق حتى تاريخ نهاية الخدمة" });
    }
    other = Number(opts.other_dues || 0);
    ded = ded + Number(opts.deductions || 0);
    const net = r2(grat + notice + unfair + leavePay + other - ded);

    return {
      employee: { id: e.id, code: e.code, name: e.name, job: e.job, department: e.department,
        hire_date: e.hire_date, end_date: end, reason: reason, service_years: years, age: age,
        contract_no: "C-" + e.code.slice(4) + "/2026" },
      wage: { basic: e.basic, allowances: e.allowances, total: wage, daily: daily, month_days: 30 },
      lines: lines, leave_lines: leaveLines,
      totals: { gratuity: grat, notice_pay: notice, unfair: unfair, leave_pay: leavePay,
                other_dues: other, deductions: ded, net: net },
      rule_version: { id: "rv-2026", code: "EG-2026-01", title: "سنة 2026 — حدود تأمين جديدة، وباقي القواعد كما هي",
        checked_at: "2026-12-18", sources: ["https://www.nosi.gov.eg/ar/News/Pages/2025-11-30.aspx"] },
      params: SRULES, warnings: warnings
    };
  }

  return {
    hr_dashboard: () => ({
      headcount: 69, by_department: depts.map(d => ({ name: d.name, n: d.headcount, cost: d.payroll_cost })),
      pending_leaves: 4, contracts_expiring: 3, documents_expiring: 6, absent_today: 2, present_today: 64,
      minimum_wage: 7000,
      run: { id: "r1", status: "computed", month: 12, year: 2026, rule: "EG-2026-01", totals },
      last_runs: [
        { year: 2026, month: 12, status: "computed", cost: totals.employer_cost },
        { year: 2026, month: 11, status: "posted", cost: 91050 },
        { year: 2026, month: 10, status: "posted", cost: 90480 },
        { year: 2026, month: 9, status: "posted", cost: 89700 },
        { year: 2026, month: 8, status: "posted", cost: 89210 },
        { year: 2026, month: 7, status: "posted", cost: 88600 }
      ]
    }),
    hr_employees_list: () => list,
    /* headcount and cost are computed from the same employee list and the same
       slip builder the other screens use, so no two screens can disagree */
    hr_departments: () => depts.map(d => {
      const mine = list.filter(e => e.department === d.name);
      return Object.assign({}, d, {
        headcount: mine.length,
        payroll_cost: r2(mine.reduce((a, e) => a + makeSlip(e, 0).employer_cost, 0))
      });
    }),
    hr_contracts_list: () => list.slice(0, 5).map((e, i) => ({
      id: "c" + i, employee_id: e.id, name: e.name, code: e.code, department: e.department,
      type: i % 2 ? "fixed" : "indefinite", start: e.hire_date,
      end: i % 2 ? "2027-03-31" : null, basic: e.basic, status: "active", days_left: i % 2 ? 103 : null
    })),
    hr_employee_get: () => ({
      employee: { id: "e1", code: "EMP-001", full_name_ar: "أحمد سيد عبد الحميد", job_title: "مشرف إنتاج",
        department_id: "d1", hire_date: "2016-03-01", status: "active", national_id: "284…", phone: "0100 111 2222",
        insurance_number: "2000123456", tax_number: "123456789", bank_name: "بنك مصر", bank_account: "10002345678" },
      department: "الإنتاج",
      contracts: [{ id: "c1", no: "C-2016-14", type: "indefinite", start: "2016-03-01", end: null,
        probation_end: "2016-06-01", basic: 12000, notice_days: null, status: "active",
        allowances: [{ name_ar: "بدل مواصلات", amount: 1200, taxable: true, in_insurance: false },
                     { name_ar: "بدل سكن", amount: 1800, taxable: true, in_insurance: false }] }],
      documents: [{ doc_type: "national_id", title: "بطاقة الرقم القومي", number: "284…", expiry_date: "2027-04-12" },
                  { doc_type: "health_card", title: "شهادة صحية", number: "H-99", expiry_date: "2026-12-28" }],
      history: [{ effective_date: "2019-01-01", change_type: "salary", reason: "علاوة دورية 3%" }],
      balances: [{ type: "إجازة سنوية", year: 2026, entitlement: 30, carried: 4, used: 12, adjusted: 0, paid_out: 0, remaining: 22 }],
      payslips: [{ id: "s-e1", year: 2026, month: 11, gross: 15000, net: 12100, status: "posted" }],
      insurance_year: { year: 2026, base: 12000, source: "registered" }
    }),
    hr_payroll_get: () => (new URLSearchParams(location.search).get("norun") === "1" ? {
      run: null,
      rule: { code: "EG-2026-01", title_ar: "سنة 2026 — حدود تأمين جديدة، وباقي القواعد كما هي",
              effective_from: "2026-01-01", checked_at: "2026-12-18" },
      payslips: []
    } : {
      run: { id: "r1", year: 2026, month: 12, status: "computed", rule_version_id: "v2", totals },
      rule: { code: "EG-2026-01", title_ar: "سنة 2026 — حدود تأمين جديدة، وباقي القواعد كما هي",
              effective_from: "2026-01-01", checked_at: "2026-12-18" },
      payslips: slips
    }),
    hr_payslip_get: (args) => {
      const s = slips.find(x => x.id === args.p_id) || slips[0];
      const e = list.find(x => x.id === s.employee_id) || list[0];
      return {
        slip: s,
        employee: { full_name_ar: e.name, code: e.code, job_title: e.job,
          insurance_number: "2000123456", bank_name: "بنك مصر" },
        department: e.department,
        run: { year: 2026, month: 12, status: "posted" },
        rule: { code: "EG-2026-01" },
        lines: s.lines
      };
    },
    hr_rules_list: () => ([
      { code: "EG-2027-01", title: "سنة 2027 — حد أدنى 8,500 وأجر ساعة 34 وعلاوة 3% بحد 350",
        from: "2027-01-01", status: "active", checked_at: "2026-12-18",
        params: { minimum_wage_monthly: { value: 8500, unit: "EGP/month", note: "قرار المجلس القومي للأجور 15/11/2026" },
                  minimum_wage_hourly: { value: 34, unit: "EGP/hour", note: "نفس القرار" },
                  annual_increment_min_amount: { value: 350, unit: "EGP", note: "نفس القرار" } } },
      { code: "EG-2026-01", title: "سنة 2026 — حدود تأمين جديدة، وباقي القواعد كما هي",
        from: "2026-01-01", to: "2026-12-31", status: "active", checked_at: "2026-12-18",
        params: { minimum_wage_monthly: { value: 7000, unit: "EGP/month", note: "قرار 9/2/2025" },
                  insurance_base_min: { value: 2700, unit: "EGP/month", note: "إعلان الهيئة 30/11/2025" },
                  insurance_base_max: { value: 16700, unit: "EGP/month", note: "إعلان الهيئة 30/11/2025" },
                  ot_day_pct: { value: 0.35, unit: "ratio", note: "م121" },
                  ot_night_pct: { value: 0.70, unit: "ratio", note: "م121" } } },
      { code: "EG-2025-09", title: "قانون العمل 14/2025 — بدء العمل به", from: "2025-09-01",
        to: "2025-12-31", status: "superseded", checked_at: "2026-12-18",
        params: { insurance_base_min: { value: 2300, unit: "EGP/month", note: "حدود 2025" },
                  insurance_base_max: { value: 14500, unit: "EGP/month", note: "حدود 2025" } } }
    ]),
    hr_attendance_month: (args) => {
      const y = (args && args.p_year) || 2026, m = (args && args.p_month) || 12;
      const last = new Date(y, m, 0).getDate();
      const rows = list.map((e, idx) => {
        const days = [];
        for (let d = 1; d <= Math.min(last, 18); d++) {
          const iso = y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
          const wd = new Date(iso + "T00:00:00").getDay();
          let status = "present";
          if (wd === 5) status = "rest";
          else if ((idx + d) % 17 === 0) status = "absent";
          else if ((idx + d) % 13 === 0) status = "leave";
          const otDay = status === "present" && (idx + d) % 6 === 0 ? 90 : 0;
          const otNight = status === "present" && (idx + d) % 11 === 0 ? 60 : 0;
          days.push({ date: iso, status, in: "08:00", out: "17:00", late: 0,
                      ot_day: otDay, ot_night: otNight, id: "a" + idx + d });
        }
        return { employee_id: e.id, name: e.name, department: e.department, days,
                 absent: days.filter(x => x.status === "absent").length,
                 ot_day: days.reduce((a, x) => a + x.ot_day, 0) / 60,
                 ot_night: days.reduce((a, x) => a + x.ot_night, 0) / 60 };
      });
      return { from: y + "-" + String(m).padStart(2, "0") + "-01",
               to: y + "-" + String(m).padStart(2, "0") + "-" + String(last), rows };
    },
    hr_leaves_bundle: () => ({
      types: [
        { id: "lt1", name_ar: "إجازة سنوية", paid_pct: 100, max_days_year: null, counts_from_annual: false, legal_ref: "م124-125" },
        { id: "lt2", name_ar: "إجازة عارضة", paid_pct: 100, max_days_year: 7, counts_from_annual: true, legal_ref: "م128" },
        { id: "lt3", name_ar: "إجازة مرضية", paid_pct: 75, max_days_year: 180, counts_from_annual: false, legal_ref: "م131 / تأمينات م76" },
        { id: "lt4", name_ar: "إجازة وضع", paid_pct: 100, max_days_year: 120, counts_from_annual: false, legal_ref: "م54" },
        { id: "lt5", name_ar: "إجازة حج", paid_pct: 100, max_days_year: 30, counts_from_annual: false, legal_ref: "م130" }
      ],
      balances: [
        { employee_id: "e1", name: "أحمد سيد عبد الحميد", type: "إجازة سنوية", type_id: "lt1",
          entitlement: 30, carried: 4, used: 12, adjusted: 0, paid_out: 0, remaining: 22 },
        { employee_id: "e2", name: "منى إبراهيم حسن", type: "إجازة سنوية", type_id: "lt1",
          entitlement: 21, carried: 2, used: 21, adjusted: 0, paid_out: 2, remaining: 0 },
        { employee_id: "e3", name: "كريم مصطفى علي", type: "إجازة سنوية", type_id: "lt1",
          entitlement: 21, carried: 0, used: 8, adjusted: 0, paid_out: 0, remaining: 13 },
        { employee_id: "e4", name: "هدى فتحي محمود", type: "إجازة سنوية", type_id: "lt1",
          entitlement: 21, carried: 6, used: 15, adjusted: 0, paid_out: 0, remaining: 12 }
      ],
      requests: [
        { id: "q1", employee_id: "e1", name: "أحمد سيد عبد الحميد", type: "إجازة سنوية",
          from: "2026-12-21", to: "2026-12-25", days: 5, status: "submitted", reason: "سفر عائلي" },
        { id: "q2", employee_id: "e3", name: "كريم مصطفى علي", type: "إجازة عارضة",
          from: "2026-12-20", to: "2026-12-20", days: 1, status: "submitted", reason: "ظرف عائلي" },
        { id: "q3", employee_id: "e4", name: "هدى فتحي محمود", type: "إجازة مرضية",
          from: "2026-12-06", to: "2026-12-08", days: 3, status: "approved", reason: "شهادة طبية" },
        { id: "q4", employee_id: "e2", name: "منى إبراهيم حسن", type: "إجازة سنوية",
          from: "2026-11-02", to: "2026-11-12", days: 9, status: "approved", reason: "" }
      ]
    }),
    hr_settings: () => ({ month_days: 30, work_week: "sunday_thursday" }),

    /* --- end of service: same arithmetic as hr.settle_calc in 013 --- */
    hr_settlement_compute: (a) => settleCalc(a),
    hr_settlements: () => ([
      { id: "st1", employee_id: "e5", name: "طارق عبد الله ناصر", code: "EMP-005",
        end_date: "2026-09-30", reason: "resignation", gratuity: 0, leave_pay: 4750,
        notice_pay: 0, other_dues: 0, deductions: 0, net: 4750, status: "posted",
        journal_entry_id: "je-9f21", rule_version: "EG-2026-01" }
    ]),
    hr_settlement_save: () => "st-demo",
    hr_settlement_post: () => "je-demo",

    /* --- shifts and assignments (api.hr_shifts) --- */
    hr_shifts: () => ({
      shifts: [
        { id: "sh1", name: "وردية صباحية", start: "08:00:00", end: "17:00:00", break_minutes: 60,
          work_days: [0, 1, 2, 3, 4, 6], is_active: true, hours: 8, headcount: 5 },
        { id: "sh2", name: "وردية مسائية", start: "16:00:00", end: "00:00:00", break_minutes: 45,
          work_days: [0, 1, 2, 3, 4], is_active: true, hours: 7.25, headcount: 2 },
        { id: "sh3", name: "وردية ليلية", start: "00:00:00", end: "08:00:00", break_minutes: 60,
          work_days: [0, 1, 2, 3, 6], is_active: false, hours: 7, headcount: 0 }
      ],
      assignments: [
        { id: "a1", employee_id: "e1", name: "أحمد سيد عبد الحميد", code: "EMP-001", shift_id: "sh1", shift_name: "وردية صباحية", from_date: "2026-01-01", to_date: null, is_active: true, note: "" },
        { id: "a2", employee_id: "e2", name: "منى إبراهيم حسن", code: "EMP-002", shift_id: "sh1", shift_name: "وردية صباحية", from_date: "2026-01-01", to_date: null, is_active: true, note: "" },
        { id: "a3", employee_id: "e3", name: "كريم مصطفى علي", code: "EMP-003", shift_id: "sh2", shift_name: "وردية مسائية", from_date: "2026-03-01", to_date: null, is_active: true, note: "تغطية خط التعبئة" },
        { id: "a4", employee_id: "e4", name: "هدى فتحي محمود", code: "EMP-004", shift_id: "sh1", shift_name: "وردية صباحية", from_date: "2026-01-01", to_date: null, is_active: true, note: "" },
        { id: "a5", employee_id: "e5", name: "طارق عبد الله ناصر", code: "EMP-005", shift_id: "sh2", shift_name: "وردية مسائية", from_date: "2026-02-01", to_date: null, is_active: true, note: "" },
        { id: "a6", employee_id: "e6", name: "سارة وليد شاكر", code: "EMP-006", shift_id: "sh1", shift_name: "وردية صباحية", from_date: "2026-01-01", to_date: null, is_active: true, note: "" },
        { id: "a7", employee_id: "e7", name: "مصطفى جمال الدين", code: "EMP-007", shift_id: "sh1", shift_name: "وردية صباحية", from_date: "2026-05-01", to_date: null, is_active: true, note: "" }
      ],
      employees: list.map(e => ({
        id: e.id, code: e.code, name: e.name,
        shift_id: ({ e1: "sh1", e2: "sh1", e3: "sh2", e4: "sh1", e5: "sh2", e6: "sh1", e7: "sh1" })[e.id] || null
      }))
    }),
    hr_shift_save: () => "sh-demo",
    hr_shift_assign: () => "a-demo",

    /* --- reports: the five blocks api.hr_reports returns --- */
    hr_reports: (a) => {
      const from = (a && a.from) || "2026-01-01";
      const to = (a && a.to) || "2026-12-31";
      const active = list.filter(e => e.status !== "terminated");
      const slips = list.map(e => makeSlip(e, 4));
      const byDept = {};
      active.forEach(e => { byDept[e.department] = (byDept[e.department] || 0) + 1; });
      const costByDept = {};
      slips.forEach((p2, i) => {
        const d = list[i].department;
        costByDept[d] = (costByDept[d] || 0) + p2.employer_cost;
      });
      return {
        range: { from: from, to: to },
        headcount: {
          total: active.length,
          by_status: { active: 6, on_leave: 1 },
          by_department: Object.keys(byDept).map(k => ({ department: k, headcount: byDept[k] }))
            .sort((x, y) => y.headcount - x.headcount),
          by_gender: { male: 5, female: 2 },
          hires: 2, leavers: 1
        },
        payroll: {
          runs: [
            { id: "run-11", year: 2026, month: 11, status: "posted", gross: 96750, net: 81240, cost: 110900, employees: 7, journal_entry_id: "je-7712" },
            { id: "run-12", year: 2026, month: 12, status: "computed", gross: 96750, net: 81240, cost: 110900, employees: 7, journal_entry_id: null }
          ],
          by_department: Object.keys(costByDept).map(k => ({ department: k, cost: Math.round(costByDept[k]) }))
            .sort((x, y) => y.cost - x.cost)
        },
        attendance: { days: { present: 162, absent: 7, rest: 26, leave: 9 }, overtime_hours: 84.5, late_minutes: 210 },
        leaves: {
          taken: [{ type: "إجازة سنوية", days: 12 }, { type: "إجازة مرضية", days: 3 }, { type: "إجازة عارضة", days: 2 }],
          liability: 41800
        },
        settlements: [
          { id: "st1", name: "طارق عبد الله ناصر", end_date: "2026-09-30", net: 4750, status: "posted" }
        ]
      };
    }
  };
})();

function demoCall(fn, args) {
  const f = DEMO[fn];
  if (!f) return Promise.resolve(null);
  return new Promise((res) => setTimeout(() => res(f(args || {})), 60));
}
