/* ROVEX — طبقة النية للأوامر الصوتية.
   ملف مستقل تمامًا: لا يقرأ ولا يكتب أي بيانات، ولا يستدعي أي RPC.
   مدخلها: جملة عربية (من التعرف على الكلام أو من الكتابة) + قوائم الموردين والبنوك والعملاء.
   مخرجها: نية مفهومة (سداد / شيك / حركة / كشف حساب / متأخرات) بكل حقولها بالأرقام،
   ومعها قائمة الغامض والناقص حتى تعرض الشاشة الاختيارات بدل ما تخمّن.
   يعمل في المتصفح (window.AIntent) وفي Node (module.exports) لاختبار التحويل. */
(function (global) {
  "use strict";

  /* ---------- 1) تطبيع النص العربي ---------- */
  var AR_DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

  function normalize(s) {
    s = String(s == null ? "" : s);
    s = s.replace(/[٠-٩۰-۹]/g, function (d) { return AR_DIGITS[d]; });
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, "");        // تشكيل وتطويل
    s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
    s = s.replace(/ة/g, "ه");
    s = s.replace(/[٬,](?=\d{3}\b)/g, "");                 // فاصل الآلاف: 1,250,000
    s = s.replace(/[،؛]/g, " ").replace(/[«»"'’‘]/g, " ");
    s = s.replace(/[^\w\u0600-\u06FF\/\-\.\s]/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }

  function words(s) { return normalize(s).split(" ").filter(Boolean); }

  /* ---------- 2) أرقام الكلام المصري ---------- */
  var NUM = {
    "واحد": 1, "واحده": 1, "واحدة": 1, "اتنين": 2, "اثنين": 2, "تنين": 2,
    "تلاته": 3, "ثلاثه": 3, "تلات": 3, "ثلاث": 3, "اربع": 4, "اربعه": 4, "أربعه": 4,
    "خمس": 5, "خمسه": 5, "ست": 6, "سته": 6, "سبع": 7, "سبعه": 7,
    "تمن": 8, "تمنيه": 8, "تمانيه": 8, "ثمانيه": 8, "تسع": 9, "تسعه": 9,
    "عشر": 10, "عشره": 10,
    "حداشر": 11, "احداشر": 11, "احدعشر": 11, "اتناشر": 12, "اثناشر": 12,
    "تلاتاشر": 13, "تلتاشر": 13, "اربعتاشر": 14, "خمستاشر": 15, "خمسطاشر": 15,
    "ستاشر": 16, "سبعتاشر": 17, "تمنتاشر": 18, "تمانتاشر": 18, "تسعتاشر": 19,
    "عشرين": 20, "تلاتين": 30, "ثلاثين": 30, "تلتين": 30, "اربعين": 40,
    "خمسين": 50, "ستين": 60, "سبعين": 70, "تمانين": 80, "تمنين": 80, "تسعين": 90,
    "ميه": 100, "مايه": 100, "مئه": 100, "ميتين": 200, "ميتان": 200,
    "تلتميه": 300, "تلاتميه": 300, "ربعميه": 400, "اربعميه": 400,
    "خمسميه": 500, "خمسميت": 500, "ستميه": 600, "ستميت": 600, "سبعميه": 700, "سبعميت": 700,
    "تمنميه": 800, "تمانميه": 800, "تمنميت": 800, "تسعميه": 900, "تسعميت": 900,
    "تلتميت": 300, "تلاتميت": 300, "ربعميت": 400, "اربعميت": 400
  };
  var SCALE = { "الف": 1e3, "الاف": 1e3, "الالف": 1e3, "مليون": 1e6, "ملايين": 1e6, "المليون": 1e6 };
  var SCALE_FIXED = { "الفين": 2e3, "مليونين": 2e6 };
  var FRACTION = { "نص": 0.5, "نصف": 0.5, "ربع": 0.25, "تلت": 1 / 3, "ثلث": 1 / 3 };

  function isNumWord(t) { return NUM[t] != null || SCALE[t] != null || SCALE_FIXED[t] != null || FRACTION[t] != null; }
  function isDigits(t) { return /^\d+(\.\d+)?$/.test(t); }
  function numValue(t) { return NUM[t] != null ? NUM[t] : null; }

  /* يقيس تعبير رقم واحد: "مليون" · "مية ألف" · "تلاته وتلاتين ألف" · "مليون ومية ألف" · "ألف وخمسميه" · "مليون ونص" */
  function evalRun(list) {
    var total = 0, current = 0, used = false, lastScale = 0;
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (isDigits(t)) { current += parseFloat(t); used = true; continue; }
      if (SCALE_FIXED[t] != null) { total += SCALE_FIXED[t]; lastScale = SCALE_FIXED[t]; used = true; continue; }
      if (SCALE[t] != null) { total += (current || 1) * SCALE[t]; lastScale = SCALE[t]; current = 0; used = true; continue; }
      if (FRACTION[t] != null) {
        var base = lastScale || current || 1;
        total += base * FRACTION[t]; used = true; continue;
      }
      if (NUM[t] != null) { current += NUM[t]; used = true; continue; }
    }
    var v = total + current;
    return used ? Math.round(v * 100) / 100 : null;
  }

  /* يجد كل تعبيرات الأرقام في الجملة مع موضعها */
  function extractNumbers(text) {
    var toks = normalize(text).split(" ").filter(Boolean);
    var out = [], run = [], start = 0;
    function flush(end) {
      if (!run.length) return;
      var v = evalRun(run);
      if (v != null && v > 0) out.push({ raw: run.join(" "), value: v, start: start, end: end });
      run = [];
    }
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], cand = null;
      if (isNumWord(t) || isDigits(t)) cand = t;
      else if (t.length > 2 && t.charAt(0) === "و") {
        var rest = t.slice(1);
        if (isNumWord(rest) || isDigits(rest)) cand = rest;
      }
      if (cand) { if (!run.length) start = i; run.push(cand); }
      else flush(i);
    }
    flush(toks.length);
    return out;
  }

  /* ---------- 3) التواريخ ---------- */
  var MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "ابريل": 4, "مايو": 5, "يونيو": 6,
    "يوليو": 7, "اغسطس": 8, "سبتمبر": 9, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12
  };
  function iso(d) { return d.toISOString().slice(0, 10); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function makeDate(y, m, d) {
    if (!(y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return y + "-" + pad(m) + "-" + pad(d);
  }

  function parseDate(text, todayIso) {
    var t = normalize(text);
    var base = todayIso ? new Date(todayIso + "T00:00:00Z") : new Date();
    var m;
    if ((m = t.match(/(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})/))) {
      var y = +m[3]; if (y < 100) y += 2000;
      var d1 = makeDate(y, +m[2], +m[1]);              // اليوم/الشهر/السنة (العُرف المصري)
      if (d1) return { date: d1, source: "صريح", raw: m[0] };
    }
    if ((m = t.match(/(\d{1,2})\s+(يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر)(?:\s+(\d{4}))?/))) {
      var yy = m[3] ? +m[3] : base.getUTCFullYear();
      var d2 = makeDate(yy, MONTHS[m[2]], +m[1]);
      if (d2) return { date: d2, source: "صريح", raw: m[0] };
    }
    if (/(النهارده|النهاردة|اليوم)/.test(t)) return { date: iso(base), source: "اليوم" };
    if (/(بعد بكره|بعد بكرة)/.test(t)) { var p2 = new Date(base.getTime() + 2 * 864e5); return { date: iso(p2), source: "بعد بكرة" }; }
    if (/(بكره|بكرة|غدا|غدًا)/.test(t)) { var p1 = new Date(base.getTime() + 864e5); return { date: iso(p1), source: "بكرة" }; }
    if ((m = t.match(/(?:يوم|تاريخ)\s+(\d{1,2})(?!\d)/))) {
      var d3 = makeDate(base.getUTCFullYear(), base.getUTCMonth() + 1, +m[1]);
      if (d3) return { date: d3, source: "يوم في الشهر الحالي", raw: m[0] };
    }
    return { date: iso(base), source: "افتراضي (تاريخ اليوم)", guessed: true };
  }

  function extractChequeNo(text) {
    var m = normalize(text).match(/(?:رقم\s+الشيك|شيك\s+رقم|رقم\s+شيك)\s*:?\s*(\d{2,})/);
    return m ? m[1] : null;
  }

  /* ---------- 4) مطابقة الأسماء (fuzzy) ---------- */
  /* جذر الكلمة: نشيل «ال» وحروف الجر الملتصقة، فـ«للسد» و«بالسد» و«السد» يبقوا «سد» */
  function stem(w) {
    var x = w;
    if (x.length > 3 && /^و/.test(x)) x = x.slice(1);
    if (x.length > 4 && /^[بكف](ال|ل)/.test(x)) x = x.slice(1);
    if (/^لل/.test(x)) x = x.slice(2);
    else if (/^ال/.test(x)) x = x.slice(2);
    else if (x.length > 3 && /^ل/.test(x)) x = x.slice(1);
    if (/^ال/.test(x)) x = x.slice(2);
    return x;
  }

  var STOP = { "من": 1, "علي": 1, "الى": 1, "في": 1, "عن": 1, "مع": 1, "شركه": 1, "مؤسسه": 1, "مصنع": 1, "مصانع": 1, "بنك": 1, "مورد": 1, "ل": 1, "ب": 1 };
  /* كلمات لوحدها لا تكفي للحكم على الاسم: بتتكرر في أسماء كتير */
  var GENERIC = { "توريدات": 1, "تجاره": 1, "مواسير": 1, "مصري": 1, "دولي": 1, "عالي": 1, "تجاري": 1, "بلاستيك": 1 }; 

  function tokensFor(s) {
    return normalize(s).split(" ").map(stem).filter(function (w) { return w && !STOP[w] && w.length > 1; });
  }
  function bigrams(s) {
    var out = {}, i;
    for (i = 0; i < s.length - 1; i++) out[s.substr(i, 2)] = (out[s.substr(i, 2)] || 0) + 1;
    return out;
  }
  function dice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    var A = bigrams(a), B = bigrams(b), hit = 0, total = 0, k;
    for (k in A) { total += A[k]; if (B[k]) hit += Math.min(A[k], B[k]); }
    for (k in B) total += B[k];
    return total ? (2 * hit) / total : 0;
  }

  /* كل كلمة في اسم العنصر موجودة في الجملة = تغطية عالية، ويُضاف تشابه الحروف لتحمّل أخطاء التعرف على الكلام */
  function scoreItem(transcript, name) {
    var tt = tokensFor(transcript), nt = tokensFor(name);
    if (!nt.length) return 0;
    var matched = nt.map(function (w) {
      if (tt.indexOf(w) >= 0) return 1;
      return tt.some(function (x) { return dice(x, w) >= 0.78; }) ? 0.85 : 0;
    });
    var hits = matched.reduce(function (a, b) { return a + b; }, 0);
    var coverage = hits / nt.length;
    var best = 0, run = 0;
    matched.forEach(function (v) { run = v > 0 ? run + v : 0; if (run > best) best = run; });
    var runCoverage = best / nt.length;
    var sim = dice(nt.join(""), tt.join(""));
    var score = coverage * 0.5 + runCoverage * 0.3 + sim * 0.2;
    /* اسم مميز من كلمة واحدة كفاية: «الأهلي» · «النيل» · «الإسكندرية» */
    nt.forEach(function (w, i) {
      if (matched[i] >= 1 && w.length >= 3 && !GENERIC[w]) score = Math.max(score, 0.72);
    });
    return Math.round(score * 1000) / 1000;
  }

  function matchEntity(transcript, list, opts) {
    opts = opts || {};
    var label = opts.label || function (x) { return x.name; };
    var scored = (list || []).map(function (it) {
      return { item: it, name: label(it), score: scoreItem(transcript, label(it)) };
    }).filter(function (s) { return s.score > 0.2; }).sort(function (a, b) { return b.score - a.score; });

    if (!scored.length) return { match: null, choices: [], ambiguous: false, score: 0 };
    var top = scored[0], second = scored[1];
    /* الالتباس = مرشحان متقاربان. أما مطابقة واحدة معقولة (٥٠٪+) بلا منافس فتُقبل،
       والكارت يعرض الاسم كاملًا فيراه محمد قبل التأكيد. */
    var competing = !!second && (top.score - second.score) < 0.06 && second.score >= 0.45;
    if (competing) {
      var close = scored.filter(function (s) { return top.score - s.score < 0.06; }).slice(0, 4);
      return { match: null, choices: close, ambiguous: true, score: top.score };
    }
    if (top.score >= (opts.threshold || 0.5)) return { match: top.item, choices: [], ambiguous: false, score: top.score };
    var near = scored.filter(function (s) { return s.score >= Math.max(0.35, top.score - 0.1); }).slice(0, 4);
    return { match: null, choices: near, ambiguous: near.length > 0, score: top.score };
  }

  /* ---------- 5) النية ---------- */
  var CURRENCY = [
    { re: /(جنيه|جنية|جنيها|ج\.م|ج م|قرش)/, code: "EGP" },
    { re: /(دولار|دولارات|\$)/, code: "USD" },
    { re: /(يورو|يوروهات|€)/, code: "EUR" }
  ];

  function detectCurrency(t) {
    for (var i = 0; i < CURRENCY.length; i++) if (CURRENCY[i].re.test(t)) return CURRENCY[i].code;
    return "EGP";
  }

  function pickAmount(nums, t) {
    if (!nums.length) return null;
    var withCurrency = nums.filter(function (n) {
      var around = t.split(" ");
      var idx = around.indexOf(n.raw.split(" ")[0]);
      var win = around.slice(Math.max(0, idx - 2), idx + n.raw.split(" ").length + 3).join(" ");
      return /(جنيه|جنية|جنيها|ج\.م|قرش|دولار|يورو)/.test(win);
    });
    var pool = withCurrency.length ? withCurrency : nums;
    return pool.reduce(function (a, b) { return b.value > a.value ? b : a; }).value;
  }

  var KINDS = [
    { kind: "allocate", re: /(خصص|خصّص|تخصيص|خصصه|خصص دفعه|خصص سداد)/ },
    { kind: "statement", re: /(كشف حساب|كشف الحساب|كشف)/ },
    { kind: "overdue", re: /(المتاخرات|متاخرات|المتأخرات|المتاخر|متاخر|اللي عليه|اللي عليهم)/ },
    { kind: "payment", re: /(سداد|سدد|اسدد|أسدد|ادفع|أدفع|دفعت|سلمت|حولت|تحويل لمورد|سداد لمورد)/ },
    { kind: "cheque", re: /(شيك|شيكات|اصرف شيك|اكتب شيك)/ },
    { kind: "movement", re: /(حركه|حركة|سجل حركه|سجّل حركة|ايداع|إيداع|صرف|سحب|دخل|خرج)/ }
  ];

  function detectKind(t) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].re.test(t)) return KINDS[i].kind;
    return "unknown";
  }

  function detectDirection(t) {
    if (/(ايداع|إيداع|دخل|وارد|استلمت|تحصيل|قبض)/.test(t)) return "in";
    if (/(صرف|صادر|سحب|خرج|دفعت|سددت|منصرف)/.test(t)) return "out";
    return null;
  }

  /* حد تأكيد المبالغ الكبيرة: فوق الرقم ده لازم المبلغ يكون مكتوبًا حرفيًا في الجملة،
     وإلا الطلب بيتوقف ويطلب الرقم صريحًا. الحماية هنا في الكود، مش في الـprompt بس. */
  var AMOUNT_CONFIRM_THRESHOLD = 10000000;

  function parseCommand(text, ctx) {
    ctx = ctx || {};
    var raw = String(text || "");
    var t = normalize(raw);
    var today = ctx.today || iso(new Date());
    var suppliers = ctx.suppliers || [], banks = ctx.banks || [], customers = ctx.customers || [];

    var kind = detectKind(t);
    var dateInfo = parseDate(t, today);
    var chequeNo = extractChequeNo(t);

    /* إخفاء التاريخ ورقم الشيك قبل قراءة المبلغ، حتى لا يُقرأ 15/12/2026 أو رقم الشيك مبلغًا */
    var masked = t
      .replace(/\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{2,4}/g, " ")
      .replace(/(?:رقم\s+الشيك|شيك\s+رقم|رقم\s+شيك)\s*:?\s*\d+/g, " ");
    var nums = extractNumbers(masked);
    var amount = pickAmount(nums, masked);
    var currency = detectCurrency(t);

    /* مبلغ فوق ١٠ مليون لازم يكون مكتوبًا حرفيًا (أرقام) في الجملة اللي اتقالت.
       لو اتحسب من كلام — «مليون ونص» أو مجموع — بنوقّف ونطلب الرقم صريحًا. */
    var amountGuard = null;
    if (amount && amount > AMOUNT_CONFIRM_THRESHOLD) {
      var literal = normalize(raw).replace(/[\s,٬]/g, "").indexOf(String(Math.round(amount))) !== -1;
      if (!literal) {
        amountGuard = { code: "big_amount_not_literal", value: amount, threshold: AMOUNT_CONFIRM_THRESHOLD };
        amount = null;
      }
    }

    var out = {
      kind: kind, transcript: raw, normalized: t,
      amount: amount, currency: currency, amountGuard: amountGuard,
      date: dateInfo.date, dateSource: dateInfo.source, dateGuessed: !!dateInfo.guessed,
      chequeNo: chequeNo, direction: null,
      supplier: null, bank: null, customer: null,
      choices: { supplier: [], bank: [], customer: [] },
      ambiguous: [], missing: [], numbers: nums
    };

    if (kind === "payment" || kind === "cheque") {
      /* الشيك ممكن يكون لمورد أو لعميل — نطابق الاتنين ونعرف نوع الطرف */
      var parties = (kind === "cheque" && ctx.parties) ? ctx.parties : suppliers;
      var sup = matchEntity(t, parties, { label: function (x) { return x.name; } });
      if (sup.match) out.partyType = sup.match.type || "supplier";
      out.supplier = sup.match; out.choices.supplier = sup.choices;
      if (sup.ambiguous) out.ambiguous.push("supplier");
      var bk = matchEntity(t, banks, { label: function (x) { return x.name; } });
      out.bank = bk.match; out.choices.bank = bk.choices;
      if (bk.ambiguous) out.ambiguous.push("bank");
      if (!out.amount) out.missing.push("amount");
      if (!out.supplier) out.missing.push("supplier");
      if (!out.bank) out.missing.push("bank");
    }

    if (kind === "allocate") {
      var pa = matchEntity(t, ctx.parties || suppliers, { label: function (x) { return x.name; } });
      out.supplier = pa.match; out.choices.supplier = pa.choices;
      if (pa.match) out.partyType = pa.match.type || "supplier";
      if (pa.ambiguous) out.ambiguous.push("supplier");
      if (!out.supplier) out.missing.push("supplier");
    }

    if (kind === "movement") {
      var b2 = matchEntity(t, banks, { label: function (x) { return x.name; } });
      out.bank = b2.match; out.choices.bank = b2.choices;
      if (b2.ambiguous) out.ambiguous.push("bank");
      out.direction = detectDirection(t);
      if (!out.amount) out.missing.push("amount");
      if (!out.bank) out.missing.push("bank");
      if (!out.direction) out.missing.push("direction");
      out.description = t.replace(/(سجل|سجّل|حركه|حركة|جنيه|ج\.م)/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "حركة بنكية";
    }

    if (kind === "statement") {
      var cu = matchEntity(t, customers, { label: function (x) { return x.name; } });
      out.customer = cu.match; out.choices.customer = cu.choices;
      if (cu.ambiguous) out.ambiguous.push("customer");
      if (!out.customer) out.missing.push("customer");
    }

    if (kind === "unknown") out.missing.push("kind");
    return out;
  }

  /* ---------- 6) صياغة الكارت: كل حقل بالأرقام ---------- */
  function fmtMoney(v, ccy) {
    var n = Number(v || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return n + " " + (ccy === "USD" ? "دولار" : ccy === "EUR" ? "يورو" : "ج.م");
  }
  function fmtDateDmy(d) {
    if (!d) return "—";
    var p = d.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  /* ---------- 7) قرار السداد: تخصيص موجود ولا سداد جديد ----------
     info = { unlinked_count, unlinked_total, open_balance }
     القاعدة: لو فيه سداد غير مخصص يكفي المبلغ → لازم نسأل، وممنوع نعمل جديد لوحدنا. */
  function decidePayment(it, info) {
    var out = { mode: "new", ask: null, warnings: [], blocked: false, reasons: [] };
    if (!it || it.kind !== "payment") { out.blocked = true; out.reasons.push("مش أمر سداد"); return out; }
    if (!it.supplier) { out.blocked = true; out.reasons.push("مفيش مورد واضح"); }
    if (!(it.amount > 0)) { out.blocked = true; out.reasons.push("مفيش مبلغ"); }
    var inf = info || {};
    var unlinkedCount = Number(inf.unlinked_count || 0);
    var unlinkedTotal = Number(inf.unlinked_total || 0);
    var openBal = Number(inf.open_balance || 0);

    /* المصدر الوحيد للحكم: supplier_unallocated_payments والصفوف القابلة للتخصيص بس.
       ممنوع نستنتج «سداد غير مخصص» من رصيد كشف الحساب أو من عدّاد. */
    var allocCount = Number(inf.allocatable_count || 0);
    var allocTotal = Number(inf.allocatable_total || 0);
    /* التخصيص مش خيار تنفيذ في الأسستنت دلوقتي (محتاج تحديد فواتير).
       فالقرار دايمًا «سداد جديد»، والسدادات الموجودة بتتعرض كمعلومة + لينك ملف المورد. */
    if (allocCount > 0) {
      out.warnings.push({ code: "has_allocatable", allocatable_count: allocCount, allocatable_total: allocTotal });
    } else if (Number(inf.unallocatable_count || 0) > 0) {
      out.warnings.push({ code: "only_unallocatable", unallocatable_count: Number(inf.unallocatable_count) });
    }
    if (it.amount > 0 && openBal > 0 && it.amount > openBal + 0.005) {
      out.warnings.push({ code: "over_open_balance", open_balance: openBal });
    }
    return out;
  }

  /* بصمة الأمر: نفس المورد ونفس المبلغ ونفس التاريخ = نفس الأمر، ممنوع يتنفذ مرتين */
  function fingerprint(it) {
    if (!it) return "";
    return [it.kind, it.supplier ? it.supplier.id : "-", Number(it.amount || 0).toFixed(2), it.date, it.chequeNo || "-", it.direction || "-"].join("|");
  }

  /* منع الإرسال المكرر في الواجهة: نفس البصمة خلال دقيقتين = مرفوض */
  function duplicateGuard(seen, it, now, windowMs) {
    var fp = fingerprint(it), t = seen ? seen[fp] : null;
    var win = windowMs || 120000;
    return { duplicate: !!t && (now - t) < win, fp: fp };
  }

  /* ---------- 8) التحقق من رد الـLLM ----------
     الـLLM بيقترح؛ والكود هو اللي بيقرر. أي شك = مفيش كارت. */
  var INTENTS = { payment: 1, cheque: 1, movement: 1, allocate: 1, statement: 1, overdue: 1, chat: 1, unknown: 1 };
  var REQUIRED = {
    payment: ["supplier", "amount", "bank"],
    cheque: ["supplier", "amount", "bank"],
    movement: ["bank", "amount", "direction"],
    allocate: ["supplier"],
    statement: [],
    overdue: [],
    chat: [],
    unknown: []
  };

  function resolveKey(list, key, name) {
    if (key == null) return { item: null, why: null };
    var k = Number(key);
    if (!(k >= 1 && k <= list.length) || k !== Math.floor(k)) return { item: null, why: "رقم مش في القائمة" };
    var item = list[k - 1];
    /* لو الموديل اختار رقم، لازم يطابق الاسم اللي كتبه — وإلا مفيش ثقة */
    if (name && normalize(String(name)) !== normalize(String(item.name))) {
      return { item: null, why: "الاسم مش مطابق للرقم" };
    }
    return { item: item, why: null };
  }

  function validateLLM(res, ctx, text) {
    var fail = function (why, hint) { return { ok: false, reason: why, hint: hint || null }; };
    if (!res || typeof res !== "object") return fail("مش JSON");
    if (!INTENTS[res.intent]) return fail("نية غير معروفة");
    var c = Number(res.confidence);
    if (!(c >= 0 && c <= 1)) return fail("ثقة غير صالحة");

    var suppliers = (ctx && ctx.suppliers) || [];
    var banks = (ctx && ctx.banks) || [];
    var parties = suppliers.concat((ctx && ctx.customers) || []);

    /* مورد/حساب: إما رقم من القائمة (الطريقة الحالية) أو معرّف كامل (توافق قديم) */
    var sup = null, bank = null;
    if (res.supplier_key != null) {
      var r1 = resolveKey(parties, res.supplier_key, res.supplier_name);
      if (!r1.item) return fail("مورد: " + r1.why);
      sup = r1.item;
    } else if (res.supplier_id != null) {
      sup = parties.filter(function (x) { return String(x.id) === String(res.supplier_id); })[0] || null;
      if (!sup) return fail("مورد مش في القائمة");
    }
    if (res.bank_key != null) {
      var r2 = resolveKey(banks, res.bank_key, res.bank_name);
      if (!r2.item) return fail("حساب: " + r2.why);
      bank = r2.item;
    } else if (res.bank_id != null) {
      bank = banks.filter(function (x) { return String(x.id) === String(res.bank_id); })[0] || null;
      if (!bank) return fail("حساب مش في القائمة");
    }

    if (res.amount != null) {
      var a = Number(res.amount);
      if (!(a > 0) || a >= 1e9) return fail("مبلغ خارج المدى");
      if (a > 1e7) {
        var nums = extractNumbers(text || "").map(function (n) { return n.value; });
        var seen = nums.some(function (v) { return Math.abs(v - a) <= Math.max(1, a * 0.01); });
        if (!seen) return fail("مبلغ كبير مش مذكور صراحةً", "المبلغ كبير — اكتب المبلغ بالأرقام في الجملة عشان أتأكد منه.");
      }
    }
    if (res.date != null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(res.date))) return fail("تاريخ غير صالح");
      var y = Number(String(res.date).slice(0, 4));
      if (y < 2020 || y > 2030) return fail("سنة خارج المدى");
    }
    if (res.currency != null && ["EGP", "USD", "EUR"].indexOf(res.currency) < 0) return fail("عملة غير معروفة");
    if (res.intent === "movement" && res.direction != null && ["in", "out"].indexOf(res.direction) < 0) return fail("اتجاه غير معروف");

    if (res.intent === "chat") {
      if (!res.reply || String(res.reply).length > 300) return fail("رد محادثة غير صالح");
      if (res.amount != null || sup || bank) return fail("محادثة فيها حقول مالية");
      return { ok: true, intent: res, supplier: null, bank: null };
    }
    if (res.intent === "unknown") return { ok: true, intent: res, supplier: null, bank: null };

    if (res.needs_clarification) {
      if (!res.question) return fail("طلب توضيح بدون سؤال");
      return { ok: true, intent: res, supplier: sup, bank: bank };
    }

    var have = { supplier: sup, bank: bank, amount: res.amount == null ? null : Number(res.amount), direction: res.direction || null };
    var req = REQUIRED[res.intent] || [];
    var missing = req.filter(function (k) { return have[k] == null; });
    if (missing.length) return fail("حقول ناقصة بدون سؤال: " + missing.join(","), "محتاج أعرف: " + missing.join(" و") + ".");
    return { ok: true, intent: res, supplier: sup, bank: bank };
  }

  var API = {
    normalize: normalize, extractNumbers: extractNumbers, evalRun: evalRun,
    parseDate: parseDate, matchEntity: matchEntity, parseCommand: parseCommand,
    detectKind: detectKind,
    AMOUNT_CONFIRM_THRESHOLD: AMOUNT_CONFIRM_THRESHOLD, fmtMoney: fmtMoney, fmtDateDmy: fmtDateDmy, dice: dice,
    decidePayment: decidePayment, fingerprint: fingerprint, duplicateGuard: duplicateGuard,
    validateLLM: validateLLM
  };
  global.AIntent = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
