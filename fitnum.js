/* قاعدة عامة: الرقم جوه أي كارت ميتكسرش. بيصغّر الخط على خطوات لحد ما يدخل،
   ولو مش دخل بأصغر مقاس مقروء بيتحول لصيغة مختصرة (1.2M) مع القيمة الكاملة في title. */
(function () {
  var SEL = ".kpi-value,.stat-value,.card-val,.db-card .val,.sp-card .val,.dq-card .val,.hb-card .val,.kpi .val,.stat .val";
  var MIN = 11;

  function compact(txt) {
    var m = /^(-?[\d,]+(?:\.\d+)?)/.exec(String(txt).replace(/\s/g, ""));
    if (!m) return null;
    var n = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(n) || Math.abs(n) < 1000) return null;
    var abs = Math.abs(n), v = n, suf = "";
    if (abs >= 1e9) { v = n / 1e9; suf = "B"; }
    else if (abs >= 1e6) { v = n / 1e6; suf = "M"; }
    else { v = n / 1e3; suf = "K"; }
    return (Math.round(v * 10) / 10).toFixed(1) + suf;
  }

  function fit(el) {
    if (!el || el.offsetParent === null && el.getClientRects().length === 0) return;
    var full = el.getAttribute("data-full");
    if (!full) { full = (el.textContent || "").trim(); if (!full) return; el.setAttribute("data-full", full); }
    el.style.whiteSpace = "nowrap";
    el.textContent = full;
    var size = parseFloat(el.getAttribute("data-fs") || "") || parseFloat(getComputedStyle(el).fontSize) || 20;
    if (!el.getAttribute("data-fs")) el.setAttribute("data-fs", size);
    el.style.fontSize = size + "px";
    var guard = 0;
    while (el.scrollWidth > el.clientWidth + 1 && size > MIN && guard++ < 40) {
      size -= 1; el.style.fontSize = size + "px";
    }
    if (el.scrollWidth > el.clientWidth + 1) {
      var c = compact(full);
      if (c) { el.textContent = c; el.title = full; }
    } else if (el.title && el.title === full) {
      el.removeAttribute("title");
    }
  }

  function sweep() {
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) fit(els[i]);
  }

  var t = null;
  function later() { clearTimeout(t); t = setTimeout(sweep, 120); }

  function start() {
    sweep();
    setTimeout(sweep, 400);
    setTimeout(sweep, 1200);
    setTimeout(sweep, 2500);
    window.addEventListener("resize", later);
    try {
      new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.ROVEX_FITNUM = sweep;
})();
