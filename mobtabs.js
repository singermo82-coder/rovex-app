/* mobtabs.js — على الموبايل شريط تبويبات القسم يبقى سطر واحد:
   التبويب النشط + زر «المزيد» اللي بيفتح bottom sheet بكل التبويبات. */
(function () {
  "use strict";
  var MQ = window.matchMedia("(max-width:760px)");
  var sheet = null;

  var BARS = ".mod-tabs, .section-bar";
  function activeOf(bar) {
    var on = bar.querySelector("a.on, a.is-active");
    return on || bar.querySelector("a");
  }

  function buildSheet(bar) {
    var old = document.getElementById("mtSheet");
    if (old) old.remove();
    sheet = document.createElement("div");
    sheet.id = "mtSheet";
    sheet.className = "mt-sheet";
    sheet.hidden = true;
    var grid = document.createElement("div");
    grid.className = "mt-grid";
    var links = bar.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var c = document.createElement("a");
      c.href = a.getAttribute("href");
      c.textContent = (a.textContent || "").trim();
      if (a.classList.contains("on") || a.classList.contains("is-active")) c.className = "on";
      grid.appendChild(c);
    }
    var box = document.createElement("div");
    box.className = "mt-box";
    var head = document.createElement("div");
    head.className = "mt-head";
    head.textContent = "تبويبات القسم";
    box.appendChild(head);
    box.appendChild(grid);
    sheet.appendChild(box);
    sheet.addEventListener("mousedown", function (e) { if (e.target === sheet) closeSheet(); });
    document.body.appendChild(sheet);
  }

  function openSheet() {
    if (!sheet) return;
    sheet.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    document.body.style.overflow = "";
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet();
  });

  function sync() {
    var bars = document.querySelectorAll(BARS);
    for (var i = 0; i < bars.length; i++) {
      var bar = bars[i];
      var more = bar.querySelector(".mt-more");
      if (!MQ.matches) {
        bar.classList.remove("mt-ready");
        if (more) more.remove();
        continue;
      }
      if (!more) {
        more = document.createElement("button");
        more.type = "button";
        more.className = "mt-more";
        more.innerHTML = '<span class="mt-chev" aria-hidden="true">‹</span> المزيد';
        more.addEventListener("click", function (ev) {
          var b = ev.currentTarget.parentNode;
          buildSheet(b);
          openSheet();
        });
        bar.appendChild(more);
      }
      bar.classList.add("mt-ready");
      if (!sheet) buildSheet(bar);
    }
    if (!MQ.matches && sheet) closeSheet();
  }

  var t = null;
  function later() { if (t) clearTimeout(t); t = setTimeout(sync, 150); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync);
  else sync();
  window.addEventListener("resize", later);
  // شريط التبويبات بيرسم بعد تحميل البيانات، فنتابع ظهوره
  try {
    var host = document.getElementById("content") || document.body;
    new MutationObserver(later).observe(host, { childList: true, subtree: true });
  } catch (e) {}
  window.roxMobTabs = sync;
})();
