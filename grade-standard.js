/* معيار التقييم — بلوك واحد لكل الشاشات ونسخة الطباعة.
   الأرقام دي مؤكدة من الدالة الحيّة (تصحيح وكيل الداتابيز، ٢٠/١٢ ١٩:٢٢):
   العملاء: A ≥ 80 · B ≥ 65 · C ≥ 50 · D أقل من 50
            55% ظهور في تقرير المتأخرات · 25% أيام التأخير · 10% المحتجز · 10% السداد
   المناديب: نفس الحروف، معادلة مختلفة (60% نصيبه من إجمالي المتأخرات + 40% سلوك).
   لو الدالة اتغيّرت بعدين، الأرقام دي هي اللي تتعدّل — مكان واحد. */
(function () {
  "use strict";
  var WORD = { A: "ممتاز", B: "جيد", C: "مقبول", D: "ضعيف" };
  window.gradeWord = function (g) {
    var k = String(g == null ? "" : g).toUpperCase();
    return WORD[k] || (g == null ? "" : String(g));
  };

  var SCALE = "ممتاز 80+ · جيد 65–79 · مقبول 50–64 · ضعيف أقل من 50";

  /* أوزان المناديب — مكان واحد بس. لو الدالة الحيّة رجّعت weights.rep (بتمريرها من
     الصفحة في opts.gradeW) بتاخد الأولوية، وإلا الأرقام المؤكدة دي. */
  var REP = { money: 60, behaviour: 40, weeks: 55, delay: 25, collect: 20 };
  window.REP_WEIGHTS = REP;
  window.repWeightsOf = function (w) { return (w && (w.rep || w.rep_weights)) || REP; };
  function repLines(r) {
    return [
      SCALE,
      r.money + "% نصيبه من إجمالي المتأخرات · " + r.behaviour + "% سلوك (" +
        r.weeks + "% أسابيع مش متأخرة · " + r.delay + "% متوسط أيام التأخير · " +
        r.collect + "% نسبة التحصيل)",
      "مش قابل للمقارنة بتقييم العميل — نصيبه نسبي بيتغيّر بتأخير باقي المناديب"
    ];
  }

  var LINES = {
    customer: [
      SCALE,
      "55% عدد مرات الظهور في تقرير المتأخرات · 25% أيام التأخير · 10% المبلغ المحتجز · 10% نسبة السداد",
      "ظهور صفر في المتأخرات = أرضية B · ملوش فواتير = مش محسوبة · بيانات قليلة = مبدئي"
    ]
  };

  var CSS = ".gstd{border:1px solid #e3e9ee;border-radius:10px;background:#f8fafb;margin:0 0 12px}" +
    ".gstd-h{display:none;width:100%;text-align:right;background:none;border:0;padding:9px 11px;font:inherit;font-weight:700;color:#0f172a;cursor:pointer}" +
    ".gstd-h .ar{float:left;color:#64748b}" +
    ".gstd-b{padding:9px 11px;font-size:12px;line-height:1.75;color:#475569}" +
    ".gstd-b p{margin:0}" +
    ".gstd-b .gstd-t{display:block;font-weight:700;color:#0f172a;margin-bottom:2px}" +
    ".gstd-b a{color:#0f8b7a;font-weight:700;text-decoration:none}" +
    "@media (max-width:899px){.gstd-h{display:block}.gstd-b .gstd-t{display:none}.gstd[data-open=\"0\"] .gstd-b{display:none}}" +
    "@media print{.gstd-h{display:none}.gstd-b{display:block!important}.gstd-b .gstd-t{display:block!important}}";

  function injectCss() {
    if (document.getElementById("gstd-css")) return;
    var s = document.createElement("style");
    s.id = "gstd-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* scope: "customer" (افتراضي) أو "rep". opts.print: يفتح البلوك دايمًا للورق */
  window.gradeStandardHtml = function (scope, opts) {
    injectCss();
    if (scope && typeof scope === "object") { opts = scope; scope = "customer"; }
    var lines = scope === "rep" ? repLines(window.repWeightsOf(opts && opts.gradeW)) : LINES.customer;
    var print = !!(opts && opts.print);
    var open = print || !window.matchMedia || !window.matchMedia("(max-width:899px)").matches;
    var body = '<b class="gstd-t">معيار التقييم (من 100)</b>';
    for (var i = 0; i < lines.length; i++) body += "<p>" + lines[i] + "</p>";
    body += '<p><a href="grade-criteria.html">التفاصيل</a></p>';
    return '<div class="gstd" data-open="' + (open ? "1" : "0") + '">' +
      '<button class="gstd-h" type="button">معيار التقييم (من 100)<span class="ar">▾</span></button>' +
      '<div class="gstd-b">' + body + "</div></div>";
  };

  /* الطي والفتح على الموبايل — مفوّض على المستند، فبيشتغل مع أي إعادة رسم */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest(".gstd-h") : null;
    if (!b) return;
    var box = b.parentNode;
    box.setAttribute("data-open", box.getAttribute("data-open") === "1" ? "0" : "1");
  });
})();
