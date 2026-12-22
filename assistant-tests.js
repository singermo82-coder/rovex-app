/* ROVEX — اختبارات تحويل الكلام إلى أرقام وتواريخ وأسماء.
   نفس الملف يعمل في المتصفح (صفحة assistant-tests.html) وفي Node:
       node assistant-tests.js
   كل حالة تقول الجملة، وما يجب أن تفهمه الطبقة، وما فهمته فعلًا. */
(function (global) {
  "use strict";

  var A = (typeof module !== "undefined" && module.exports) ? require("./assistant-intent.js") : global.AIntent;

  var CTX = {
    today: "2026-12-21",
    suppliers: [
      { id: "s1", name: "السد العالي للتوريدات" },
      { id: "s2", name: "النصر للبلاستيك" },
      { id: "s3", name: "مصانع الشرق" },
      { id: "s4", name: "الأمل للتوريدات" },
      { id: "s5", name: "شركة النيل للمواسير" },
      { id: "s6", name: "الأمل للكيماويات" },
      { id: "s7", name: "المهدى لمستلزمات المصانع" }
    ],
    banks: [
      { id: "b1", name: "البنك الأهلي المصري", currency: "EGP" },
      { id: "b2", name: "بنك مصر", currency: "EGP" },
      { id: "b3", name: "البنك التجاري الدولي", currency: "EGP" },
      { id: "b4", name: "بنك الإسكندرية", currency: "EGP" }
    ],
    customers: [
      { id: "c1", name: "شركة النور للتجارة" },
      { id: "c2", name: "مؤسسة الأمل" },
      { id: "c3", name: "محمد عبد الرحمن" }
    ]
  };

  /* أطراف الشيك: موردون وعملاء معًا */
  CTX.parties = CTX.suppliers.map(function (s) { return { id: s.id, name: s.name, type: "supplier" }; })
    .concat(CTX.customers.map(function (c) { return { id: c.id, name: c.name, type: "customer" }; }));

  /* كل حالة: الجملة + المتوقع. الحقول الغائبة عن المتوقع لا تُقاس. */
  var CASES = [
    { id: 1, s: "سدد مليون جنيه للسد العالي بتاريخ ١٥/١٢/٢٠٢٦ من البنك الأهلي",
      e: { kind: "payment", amount: 1000000, date: "2026-12-15", supplier: "السد العالي للتوريدات", bank: "البنك الأهلي المصري" } },
    { id: 2, s: "سدد مية ألف جنيه للنصر للبلاستيك من بنك مصر",
      e: { kind: "payment", amount: 100000, supplier: "النصر للبلاستيك", bank: "بنك مصر", date: "2026-12-21" } },
    { id: 3, s: "ادفع خمستاشر ألف للمورد مصانع الشرق من البنك التجاري الدولي",
      e: { kind: "payment", amount: 15000, supplier: "مصانع الشرق", bank: "البنك التجاري الدولي" } },
    { id: 4, s: "سدد تلاتة وتلاتين ألف وسبعمية جنيه لشركة النيل للمواسير من الأهلي",
      e: { kind: "payment", amount: 33700, supplier: "شركة النيل للمواسير", bank: "البنك الأهلي المصري" } },
    { id: 5, s: "اصرف شيك للسد العالي بمبلغ ٢٥٠ ألف جنيه من بنك مصر بتاريخ ٢٠/١٢/٢٠٢٦",
      e: { kind: "cheque", amount: 250000, date: "2026-12-20", supplier: "السد العالي للتوريدات", bank: "بنك مصر" } },
    { id: 6, s: "اصرف شيك لشركة النور للتجارة بمبلغ ٤٥٠٠٠ جنيه من البنك الأهلي رقم الشيك ١٢٣٤٥٦",
      e: { kind: "cheque", amount: 45000, chequeNo: "123456", supplier: "شركة النور للتجارة" } },
    { id: 7, s: "سجل حركة إيداع مليون ومية ألف جنيه في البنك الأهلي",
      e: { kind: "movement", amount: 1100000, direction: "in", bank: "البنك الأهلي المصري" } },
    { id: 8, s: "سجل حركة صرف ٧٥٠٠ جنيه من بنك الإسكندرية",
      e: { kind: "movement", amount: 7500, direction: "out", bank: "بنك الإسكندرية" } },
    { id: 9, s: "سدد ألفين جنيه للأمل للتوريدات من بنك مصر بكرة",
      e: { kind: "payment", amount: 2000, date: "2026-12-22", supplier: "الأمل للتوريدات" } },
    { id: 10, s: "سدد مليون ونص للسد العالي من الأهلي النهاردة",
      e: { kind: "payment", amount: 1500000, date: "2026-12-21", supplier: "السد العالي للتوريدات" } },
    { id: 11, s: "سدد تسعمية وخمسين ألف جنيه للنصر للبلاستيك من بنك مصر يوم ٥",
      e: { kind: "payment", amount: 950000, date: "2026-12-05", supplier: "النصر للبلاستيك" } },
    { id: 12, s: "سدد 1,250,000 جنيه لمصانع الشرق من الأهلي",
      e: { kind: "payment", amount: 1250000, supplier: "مصانع الشرق" } },
    { id: 13, s: "اصرف شيك لشركة النيل بمبلغ مليون وربع من التجاري الدولي",
      e: { kind: "cheque", amount: 1250000, supplier: "شركة النيل للمواسير", bank: "البنك التجاري الدولي" } },
    { id: 22, s: "خصّص سداد المهدى لمستلزمات المصانع",
      e: { kind: "allocate", supplier: "المهدى لمستلزمات المصانع" } },
    { id: 23, s: "تخصيص سداد لمصانع الشرق",
      e: { kind: "allocate", supplier: "مصانع الشرق" } },
    { id: 14, s: "وريني المتأخرات",
      e: { kind: "overdue" } },
    { id: 15, s: "افتح كشف حساب شركة النور للتجارة",
      e: { kind: "statement", customer: "شركة النور للتجارة" } },
    { id: 16, s: "سدد ٨٠ ألف للشرق من الأهلي بتاريخ ١٥ مارس ٢٠٢٦",
      e: { kind: "payment", amount: 80000, date: "2026-03-15", supplier: "مصانع الشرق" } },
    { id: 17, s: "سجل حركة صرف خمسة آلاف جنيه من بنك مصر",
      e: { kind: "movement", amount: 5000, direction: "out" } },
    { id: 18, s: "سدد ٣٠٠ ألف للمورد",
      e: { kind: "payment", amount: 300000, supplier: null } },
    { id: 19, s: "سدد ٥٠ ألف للأمل من بنك مصر",
      e: { kind: "payment", amount: 50000, supplier: null } },          /* اسم ملتبس: الأمل للتوريدات / الأمل للكيماويات */
    { id: 20, s: "سجل حركة ٢٠ ألف من بنك مصر",
      e: { kind: "movement", amount: 20000, direction: null } },        /* الاتجاه مش متقال */
    { id: 21, s: "اصرف شيك للنصر بمبلغ ١٨٠ ألف من بنك مصر بتاريخ ٣١/١/٢٠٢٧",
      e: { kind: "cheque", amount: 180000, date: "2027-01-31", supplier: "النصر للبلاستيك" } },

    /* حد المبالغ الكبيرة: فوق ١٠ مليون لازم الرقم يكون مكتوبًا حرفيًا،
       وإلا الطبقة بترفض المبلغ وتطلب الرقم صريحًا (الحماية في الكود لا في الـprompt). */
    { id: 900, s: "سدد ١٥ مليون جنيه لمصانع الشرق من الأهلي", e: { kind: "payment", amount: null } },
    { id: 901, s: "سدد 15000000 جنيه لمصانع الشرق من الأهلي", e: { kind: "payment", amount: 15000000 } },
    { id: 902, s: "سدد 15,000,000 جنيه لمصانع الشرق من الأهلي", e: { kind: "payment", amount: 15000000 } },
    { id: 903, s: "سدد 9 مليون لمصانع الشرق من الأهلي", e: { kind: "payment", amount: 9000000 } }
  ];

  /* حالات المسار المالي: قرار السداد (تخصيص/جديد · أكبر من المستحق · تكرار · بلا مورد) */
  var DECISION_CASES = [
    { id: "M1", s: "سدد ٥٠٠٠ لمصانع الشرق من بنك مصر، وعنده سداد غير مخصص ٢٠٠٠٠",
      run: function () {
        var it = A.parseCommand("سدد ٥٠٠٠ جنيه لمصانع الشرق من بنك مصر", CTX);
        var d = A.decidePayment(it, { allocatable_count: 2, allocatable_total: 20000, open_balance: 30000 });
        return { kind: it.kind, mode: d.mode, blocked: d.blocked, warns: d.warnings.map(function (w) { return w.code; }) };
      },
      e: { kind: "payment", mode: "new", blocked: false, warns: ["has_allocatable"] } },
    { id: "M2", s: "سداد أكبر من المستحق المفتوح",
      run: function () {
        var it = A.parseCommand("سدد ٥٠٠ ألف جنيه لمصانع الشرق من بنك مصر", CTX);
        var d = A.decidePayment(it, { allocatable_count: 0, allocatable_total: 0, open_balance: 100000 });
        return { kind: it.kind, mode: d.mode, blocked: d.blocked, warns: d.warnings.map(function (w) { return w.code; }) };
      },
      e: { kind: "payment", mode: "new", blocked: false, warns: ["over_open_balance"] } },
    { id: "M3", s: "نفس السداد مرتين ورا بعض (٢ ثانية بينهم)",
      run: function () {
        var it = A.parseCommand("سدد ٥٠٠٠ جنيه لمصانع الشرق من بنك مصر", CTX);
        var seen = {};
        var first = A.duplicateGuard(seen, it, 1000);
        seen[first.fp] = 1000;
        var second = A.duplicateGuard(seen, it, 3000);
        return { first: first.duplicate, second: second.duplicate, sameFp: first.fp === second.fp };
      },
      e: { first: false, second: true, sameFp: true } },
    { id: "M5", s: "عنده سدادات بس كلها غير قابلة للتخصيص (مرآة شيك)",
      run: function () {
        var it = A.parseCommand("سدد ٥٠٠٠ جنيه لمصانع الشرق من بنك مصر", CTX);
        var d = A.decidePayment(it, { allocatable_count: 0, allocatable_total: 0, unallocatable_count: 5, open_balance: 50000 });
        return { kind: it.kind, mode: d.mode, blocked: d.blocked, warns: d.warnings.map(function (w) { return w.code; }) };
      },
      e: { kind: "payment", mode: "new", blocked: false, warns: ["only_unallocatable"] } },
    { id: "M4", s: "أمر سداد بلا مورد واضح",
      run: function () {
        var it = A.parseCommand("سدد ٣٠٠ ألف جنيه من بنك مصر", CTX);
        var d = A.decidePayment(it, { allocatable_count: 0, allocatable_total: 0, open_balance: 0 });
        return { kind: it.kind, supplier: it.supplier ? it.supplier.name : null, mode: d.mode, blocked: d.blocked };
      },
      e: { kind: "payment", supplier: null, mode: "new", blocked: true } }
  ];

  /* حالات التحقق من رد الـLLM: الـLLM بيقترح والكود بيقرر */
  var LLM_CASES = [
    { id: "L1", s: "رد سليم لسداد كامل",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مصانع الشرق", amount: 5000, date: null, bank_key: 2, direction: "out", needs_clarification: false, confidence: 0.9 },
      text: "سدد ٥ آلاف لمصانع الشرق من بنك مصر", e: { ok: true } },
    { id: "L2", s: "مورد مش في القائمة",
      r: { intent: "payment", supplier_key: 99, supplier_name: "مورد وهمي", amount: 5000, bank_key: 2, needs_clarification: false, confidence: 0.9 },
      text: "سدد ٥ آلاف لمورد وهمي", e: { ok: false } },
    { id: "L3", s: "مبلغ ٥٠ مليون مش مذكور في الجملة",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مصانع الشرق", amount: 50000000, bank_key: 2, needs_clarification: false, confidence: 0.8 },
      text: "سدد لمصانع الشرق من بنك مصر", e: { ok: false } },
    { id: "L4", s: "محادثة فيها مبلغ (مرفوضة)",
      r: { intent: "chat", reply: "أهلاً", amount: 1000, needs_clarification: false, confidence: 0.9 },
      text: "إزاي حالك", e: { ok: false } },
    { id: "L5", s: "سداد ناقص بلا سؤال (مرفوض)",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مصانع الشرق", amount: null, bank_key: null, needs_clarification: false, confidence: 0.7 },
      text: "سدد لمصانع الشرق", e: { ok: false } },
    { id: "L6", s: "سداد ناقص بس بسؤال (مقبول)",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مصانع الشرق", amount: null, bank_key: null, needs_clarification: true, question: "السداد بكام ومن أنهي حساب؟", confidence: 0.7 },
      text: "سدد لمصانع الشرق", e: { ok: true } },
    { id: "L8", s: "الاسم مش مطابق للرقم (مرفوض)",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مورد تاني خالص", amount: 5000, bank_key: 2, needs_clarification: false, confidence: 0.9 },
      text: "سدد ٥ آلاف لمورد تاني خالص من بنك مصر", e: { ok: false } },
    { id: "L7", s: "مبلغ ١٢ مليون مذكور صراحةً (مقبول)",
      r: { intent: "payment", supplier_key: 3, supplier_name: "مصانع الشرق", amount: 12000000, bank_key: 2, needs_clarification: false, confidence: 0.9 },
      text: "سدد ١٢ مليون لمصانع الشرق من بنك مصر", e: { ok: true } }
  ];

  function runLLMTests() {
    return LLM_CASES.map(function (c) {
      var got = A.validateLLM(c.r, CTX, c.text);
      var fails = [];
      if (got.ok !== c.e.ok) fails.push("ok: متوقع " + c.e.ok + " · طلع " + got.ok + (got.reason ? " (" + got.reason + ")" : ""));
      return { id: c.id, sentence: c.s, expected: c.e, got: { ok: got.ok, reason: got.reason || null }, pass: fails.length === 0, fails: fails };
    });
  }

  function runDecisionTests() {
    return DECISION_CASES.map(function (c) {
      var got = c.run(), fails = [];
      Object.keys(c.e).forEach(function (k) {
        var want = c.e[k], have = got[k];
        var same = JSON.stringify(want) === JSON.stringify(have);
        if (!same) fails.push(k + ": متوقع " + JSON.stringify(want) + " · طلع " + JSON.stringify(have));
      });
      return { id: c.id, sentence: c.s, expected: c.e, got: got, pass: fails.length === 0, fails: fails };
    });
  }

  function actualOf(intent) {
    return {
      kind: intent.kind,
      amount: intent.amount,
      date: intent.date,
      supplier: intent.supplier ? intent.supplier.name : null,
      bank: intent.bank ? intent.bank.name : null,
      customer: intent.customer ? intent.customer.name : null,
      direction: intent.direction,
      chequeNo: intent.chequeNo
    };
  }

  function runTests(cases, ctx) {
    cases = cases || CASES; ctx = ctx || CTX;
    return cases.map(function (c) {
      var intent = A.parseCommand(c.s, ctx);
      var got = actualOf(intent);
      var fails = [];
      Object.keys(c.e).forEach(function (k) {
        var want = c.e[k], have = got[k];
        var same = (typeof want === "number" && typeof have === "number")
          ? Math.abs(want - have) < 0.005
          : want === have;
        if (!same) fails.push(k + ": متوقع " + JSON.stringify(want) + " · طلع " + JSON.stringify(have));
      });
      return { id: c.id, sentence: c.s, expected: c.e, got: got, pass: fails.length === 0, fails: fails, intent: intent };
    });
  }

  var API = { CASES: CASES, DECISION_CASES: DECISION_CASES, CTX: CTX, runTests: runTests, runDecisionTests: runDecisionTests, runLLMTests: runLLMTests, actualOf: actualOf };
  global.ATests = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;

  if (typeof module !== "undefined" && require.main === module) {
    var rows = runTests().concat(runDecisionTests()).concat(runLLMTests());
    var ok = rows.filter(function (r) { return r.pass; }).length;
    console.log("عدد الحالات: " + rows.length + " · ناجحة: " + ok + " · فاشلة: " + (rows.length - ok));
    console.log("");
    rows.forEach(function (r) {
      var g = r.got;
      console.log((r.pass ? "PASS" : "FAIL") + " #" + r.id + " | " + r.sentence);
      console.log("      → " + g.kind + " · " + (g.amount == null ? "—" : g.amount) + " " + (g.date || "") +
        " · مورد: " + (g.supplier || "—") + " · بنك: " + (g.bank || "—") +
        (g.direction ? " · اتجاه: " + g.direction : "") + (g.chequeNo ? " · شيك: " + g.chequeNo : ""));
      if (r.fails.length) r.fails.forEach(function (f) { console.log("      ✗ " + f); });
    });
    if (ok !== rows.length) process.exitCode = 1;
  }
})(typeof window !== "undefined" ? window : globalThis);
