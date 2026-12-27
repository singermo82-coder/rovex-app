/* mobcards.js — على الموبايل كل جدول بيتحول لكروت مكدسة، صف = كارت.
   بياخد عنوان كل خانة من رأس الجدول ويحطه data-label، والـCSS بيقلبه.
   مش بيعمل أي re-render للصفحة: بيحط attributes بس، ومرة واحدة لكل جدول. */
(function () {
  "use strict";
  var MAXW = 760;

  function decorateTable(tb) {
    /* جداول ورق الطباعة (.print-doc) تفضل جداول — الكروت على الورق بتكسر الأعمدة */
    if (tb.closest && tb.closest(".print-doc")) return;
    if (!tb.tHead || !tb.tHead.rows.length) return;
    var ths = tb.tHead.rows[tb.tHead.rows.length - 1].cells;
    var labels = [];
    for (var i = 0; i < ths.length; i++) labels.push((ths[i].textContent || "").trim());

    var bodies = tb.tBodies;
    for (var b = 0; b < bodies.length; b++) {
      var rows = bodies[b].rows;
      for (var r = 0; r < rows.length; r++) {
        var cells = rows[r].cells;
        if (cells.length === 1 && cells[0].colSpan > 1) continue; /* صف «لا بيانات» */
        for (var c = 0; c < cells.length; c++) {
          var td = cells[c];
          if (td.tagName !== "TD") continue;
          var lab = labels[td.cellIndex];
          if (lab === undefined) lab = "";
          if (td.getAttribute("data-label") !== lab) td.setAttribute("data-label", lab);
        }
      }
    }
    if (!tb.hasAttribute("data-rxc")) tb.setAttribute("data-rxc", "1");
  }

  var busy = false;
  function run() {
    if (busy) return;
    busy = true;
    try {
      var list = document.querySelectorAll("table");
      for (var i = 0; i < list.length; i++) decorateTable(list[i]);
    } catch (e) {
      /* ما نكسرش الصفحة لو جدول غريب */
    }
    busy = false;
  }

  var t = null;
  function later() {
    if (t) clearTimeout(t);
    t = setTimeout(run, 120);
  }

  function start() {
    run();
    try {
      new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    window.addEventListener("resize", later);
    window.addEventListener("orientationchange", later);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
  window.roxMobCards = run;
  window.roxMobCardsMax = MAXW;
})();
