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
    { id: "d1", name: "الإنتاج", headcount: 42, payroll_cost: 612000 },
    { id: "d2", name: "الجودة", headcount: 6, payroll_cost: 96000 },
    { id: "d3", name: "المخازن", headcount: 9, payroll_cost: 118000 },
    { id: "d4", name: "المبيعات", headcount: 7, payroll_cost: 154000 },
    { id: "d5", name: "الإدارة المالية", headcount: 5, payroll_cost: 132000 }
  ];

  const raw = [
    ["e1", "EMP-001", "أحمد سيد عبد الحميد", "مشرف إنتاج", "الإنتاج", 12000, 3000, "active", "2016-03-01", 4],
    ["e2", "EMP-002", "منى إبراهيم حسن", "محاسب أول", "الإدارة المالية", 14000, 2500, "active", "2019-07-14", 0],
    ["e3", "EMP-003", "كريم مصطفى علي", "فني صيانة", "الإنتاج", 9000, 1800, "active", "2021-01-05", 0],
    ["e4", "EMP-004", "هدى فتحي محمود", "أخصائي جودة", "الجودة", 11000, 2000, "active", "2020-09-20", 4],
    ["e5", "EMP-005", "طارق عبد الله ناصر", "أمين مخزن", "المخازن", 7500, 1200, "on_leave", "2022-05-02", 0],
    ["e6", "EMP-006", "سارة وليد شاكر", "مندوب مبيعات", "المبيعات", 8000, 3500, "active", "2023-02-11", 0],
    ["e7", "EMP-007", "مصطفى جمال الدين", "عامل إنتاج", "الإنتاج", 7000, 900, "active", "2024-06-01", 4]
  ];

  const list = raw.map(([id, code, name, job, dept, basic, allow, status, hire]) => ({
    id, code, name, job, department: dept, status, hire_date: hire, basic, allowances: allow,
    gross: basic + allow, phone: "0100 000 0000", insurance_no: "2" + code.slice(4)
  }));

  function makeSlip(e, otHours) {
    const basic = e.basic, allow = e.allowances;
    const hourly = basic / 30 / 8;
    const overtime = r2(otHours * hourly * 1.35);
    const gross = r2(basic + allow + overtime);
    const base = r2(Math.min(Math.max(basic + allow, 2700), 16700));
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
    hr_departments: () => depts,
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
      balances: [{ type: "إجازة سنوية", year: 2026, entitlement: 30, carried: 4, used: 12, adjusted: 0, remaining: 22 }],
      payslips: [{ id: "s-e1", year: 2026, month: 11, gross: 15000, net: 12100, status: "posted" }],
      insurance_year: { year: 2026, base: 15000, source: "registered" }
    }),
    hr_payroll_get: () => ({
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
    hr_settings: () => ({ month_days: 30, work_week: "sunday_thursday" })
  };
})();

function demoCall(fn, args) {
  const f = DEMO[fn];
  if (!f) return Promise.resolve(null);
  return new Promise((res) => setTimeout(() => res(f(args || {})), 60));
}
