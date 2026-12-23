/* ============================================================================
   dp.js — منتقي التاريخ الموحّد لـ ROVEX
   ----------------------------------------------------------------------------
   القاعدة: كل حقل تاريخ في أي شاشة له زر تقويم ظاهر، والزر بيفتح نفس التقويم
   في كل مكان. الملف مستقل تمامًا: مفيش مكتبات، مفيش خطوط خارجية، مفيش HTML
   مطلوب في الصفحة. بيتحمّل بسطر واحد:
       <script src="dp.js"></script>
   وبعدها أي <input type="date"> في الصفحة بياخد الزر لوحده — حتى لو الحقل
   اتولد بعد تحميل الصفحة (الشاشات بتعيد الرسم بـ innerHTML).

   - يكتب القيمة بصيغة YYYY-MM-DD (نفس صيغة input[type=date]).
   - بعد الاختيار بيطلق input و change، فالكود القديم بيشتغل عادي.
   - عربي RTL، الأسبوع يبدأ بالأحد (مصر)، أسماء الشهور والأيام عربية.
   - الزر مخفي في الطباعة.
   ============================================================================ */
(function () {
  "use strict";
  if (window.dp && window.dp.version) return;

  var VERSION = "1.0.0";
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
                "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var DAYS = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
  var ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">' +
    '<rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
    '<circle cx="8.5" cy="14.5" r="1.25" fill="currentColor"/>' +
    '<circle cx="12" cy="14.5" r="1.25" fill="currentColor"/>' +
    '<circle cx="15.5" cy="14.5" r="1.25" fill="currentColor"/></svg>';

  var css = document.createElement("style");
  css.setAttribute("data-dp-style", "1");
  css.textContent = [
    ".dp-btn{position:absolute;left:3px;top:50%;transform:translateY(-50%);width:25px;height:25px;",
    "display:inline-flex;align-items:center;justify-content:center;padding:0;margin:0;",
    "border:1px solid #cfd8d4;border-radius:6px;background:#fff;color:#0a3f38;",
    "cursor:pointer;line-height:0;z-index:2;box-shadow:none;font:inherit;",
    "-webkit-appearance:none;appearance:none}",
    ".dp-btn:hover{background:#eef5f2;border-color:#0a3f38}",
    ".dp-btn:focus-visible{outline:2px solid #0a3f38;outline-offset:1px}",
    ".dp-pop{position:fixed;z-index:2147483000;direction:rtl;background:#fff;color:#12211e;",
    "border:1px solid #d5ded9;border-radius:12px;box-shadow:0 18px 44px rgba(10,63,56,.22);",
    "padding:10px;width:268px;font-family:inherit;font-size:13px;user-select:none}",
    ".dp-pop *{box-sizing:border-box}",
    ".dp-h{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px}",
    ".dp-t{font-weight:700;font-size:13px;color:#0a3f38}",
    ".dp-nav{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;",
    "border:1px solid #d5ded9;border-radius:7px;background:#fff;color:#0a3f38;cursor:pointer;",
    "padding:0;line-height:0;font:inherit;-webkit-appearance:none;appearance:none}",
    ".dp-nav:hover{background:#eef5f2}",
    ".dp-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}",
    ".dp-dow{text-align:center;font-size:10.5px;color:#6b7c77;padding:3px 0;font-weight:600}",
    ".dp-d{position:relative;height:30px;border:0;border-radius:7px;background:transparent;color:#12211e;",
    "font:inherit;font-size:12.5px;cursor:pointer;padding:0;-webkit-appearance:none;appearance:none}",
    ".dp-d:hover{background:#eef5f2}",
    ".dp-d.dp-out{color:#b8c4c0}",
    ".dp-d.dp-today{box-shadow:inset 0 0 0 1.5px #7fb3a5}",
    ".dp-d.dp-sel{background:#0a3f38;color:#fff;font-weight:700}",
    ".dp-d.dp-sel:hover{background:#0a3f38}",
    ".dp-f{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:8px;",
    "border-top:1px solid #eef1ef;padding-top:8px}",
    ".dp-lnk{border:0;background:transparent;color:#0a3f38;font:inherit;font-size:12px;cursor:pointer;",
    "padding:3px 6px;border-radius:6px}",
    ".dp-lnk:hover{background:#eef5f2}",
    "@media print{.dp-btn{display:none!important}.dp-pop{display:none!important}}",
    ".dp-txt{font-variant-numeric:tabular-nums;text-align:center;letter-spacing:.4px}"
  ].join("");

  function boot() {
    if (!document.head) return;
    document.head.appendChild(css);
    scan();
    var pending = false;
    var mo = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      (window.requestAnimationFrame || setTimeout)(function () { pending = false; scan(); }, 16);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  function isDateField(el) {
    if (!el || el.nodeType !== 1 || el.tagName !== "INPUT") return false;
    if (el.disabled || el.readOnly) return false;
    var t = (el.getAttribute("type") || "").toLowerCase();
    if (t === "date") return true;
    if (el.hasAttribute("data-dp")) return true;
    return false;
  }

  function scan() {
    var list = document.querySelectorAll('input[type="date"],[data-dp]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!isDateField(el) || el.getAttribute("data-dp-bound") === "1") continue;
      bind(el);
    }
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function fmtIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "").trim());
    return m ? (m[3] + "/" + m[2] + "/" + m[1]) : "";
  }

  function parseDmy(s) {
    var m = /^(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})$/.exec(String(s || "").trim());
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return y + "-" + pad2(mo) + "-" + pad2(d);
  }

  function fire(el) {
    try {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {
      var ev = document.createEvent("HTMLEvents");
      ev.initEvent("change", true, false);
      el.dispatchEvent(ev);
    }
  }

  function bind(el) {
    el.setAttribute("data-dp-bound", "1");
    var host = el.parentNode;
    if (!host || host.nodeType !== 1) return;
    var cs = window.getComputedStyle(host);
    if (cs.position === "static") host.style.position = "relative";

    /* الحقل الظاهر بقى حقل نص بصيغة يوم/شهر/سنة، والحقل الأصلي (type=date)
       بيفضل موجود ومخفي بيحمل نفس الـname والقيمة ISO — فالكود القديم والفورم
       مش بيتغيروا، والقيمة اللي بتوصل للسيرفر لسه YYYY-MM-DD. */
    /* الأبعاد بتتقرا من الحقل الأصلي قبل ما يتخفي، لأن الصندوق الظاهر مش هياخد
       نفس الـclass: لو خده، أي كود بيدور على الحقل بـclass (زي .sc-id) هيلاقي
       الصندوق النصي بصيغة يوم/شهر/سنة ويبعتها للسيرفر بدل ISO. */
    var _cs = window.getComputedStyle(el);
    var _w = _cs.width, _mw = _cs.maxWidth;
    var txt = document.createElement("input");
    txt.type = "text";
    txt.setAttribute("inputmode", "numeric");
    txt.setAttribute("autocomplete", "off");
    txt.className = "dp-txt";
    if (_w && _w !== "auto") txt.style.width = _w;
    /* سقف العرض: الحقل المخفي بيقيس عرضه في سياق تاني، فلما ننسخه بالبكسل
       كان بيتعدى خليته ويدوس على الحقل اللي جانبه (مثال: كارت «تسجيل تحصيل»). */
    txt.style.maxWidth = (_mw && _mw !== "none") ? "min(" + _mw + ",100%)" : "100%";
    txt.setAttribute("data-dp-txt", "1");
    txt.setAttribute("placeholder", "يوم/شهر/سنة");
    txt.setAttribute("dir", "ltr");
    txt.value = fmtIso(el.value);
    el.style.display = "none";
    el.setAttribute("aria-hidden", "true");
    el.tabIndex = -1;
    host.insertBefore(txt, el);
    el.__dpTxt = txt;

    var pl = parseFloat(window.getComputedStyle(el).paddingLeft) || 0;
    if (pl < 30) txt.style.paddingLeft = "30px";

    var sync = function () { txt.value = fmtIso(el.value); };

    /* أي كتابة برمجية على el.value (زي «حط تاريخ النهارده») لازم تظهر في الصندوق
       الظاهر، وإلا الحقل يبان فاضي والقيمة مستخبية. */
    try {
      var vd = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (vd && vd.get && vd.set) {
        Object.defineProperty(el, "value", {
          configurable: true,
          get: function () { return vd.get.call(this); },
          set: function (v) { vd.set.call(this, v); txt.value = fmtIso(vd.get.call(this)); }
        });
      }
    } catch (e) { /* متصفح يرفض التجاوز: الصندوق الظاهر يفضل زي ما هو */ }

    txt.addEventListener("input", function () {
      var iso = parseDmy(txt.value);
      if (iso) { el.value = iso; fire(el); }
    });
    txt.addEventListener("blur", function () {
      var iso = parseDmy(txt.value);
      if (iso) { el.value = iso; fire(el); txt.value = fmtIso(iso); }
      else if (!txt.value.trim()) { el.value = ""; fire(el); }
      else { sync(); }             /* تاريخ غير صالح: رجّع القيمة الأخيرة */
    });
    txt.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); txt.blur(); }
    });

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dp-btn";
    btn.setAttribute("aria-label", "فتح التقويم");
    btn.setAttribute("title", "التقويم");
    btn.innerHTML = ICON;
    btn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      open(el, btn);
    });
    host.appendChild(btn);
    /* الزر بيتثبت على الصندوق الظاهر نفسه. لو الحقل جوه صندوق فيه أكتر من عنصر
       (تاريخ + رقم جانب بعض)، كان الزر بيقع فوق العنصر التاني بدل التاريخ. */
    var placeBtn = function () {
      if (!btn.isConnected) return;
      var r = txt.getBoundingClientRect(), h = host.getBoundingClientRect();
      if (!r.height) return;
      btn.style.left = (r.left - h.left + 3) + "px";
      btn.style.top = (r.top - h.top + r.height / 2) + "px";
      btn.style.transform = "translateY(-50%)";
    };
    placeBtn();
    window.addEventListener("resize", placeBtn);
    try { if (window.ResizeObserver) new ResizeObserver(placeBtn).observe(txt); } catch (e) {}
    el.__dpBtn = btn;
    el.__dpSync = sync;
  }

  /* ------------------------------- التقويم ------------------------------- */
  var pop = null, cur = null, curBtn = null, viewY = 0, viewM = 0;

  function open(input, btn) {
    close();
    cur = input;
    curBtn = btn;
    var d = parseISO(input.value) || new Date();
    viewY = d.getFullYear();
    viewM = d.getMonth();

    pop = document.createElement("div");
    pop.className = "dp-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "اختيار التاريخ");
    pop.addEventListener("mousedown", function (e) { e.preventDefault(); });
    pop.addEventListener("click", function (e) { e.stopPropagation(); });
    document.body.appendChild(pop);
    render();
    place(btn);

    setTimeout(function () {
      document.addEventListener("mousedown", onOutside, true);
      document.addEventListener("keydown", onKey, true);
      window.addEventListener("resize", onViewport, true);
      window.addEventListener("scroll", onViewport, true);
    }, 0);
  }

  function place(btn) {
    if (!pop || !btn) return;
    var r = btn.getBoundingClientRect();
    var w = pop.offsetWidth || 268, h = pop.offsetHeight || 300;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    var top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) {
      top = r.top - h - 6;
      if (top < 8) top = Math.max(8, window.innerHeight - h - 8);
    }
    pop.style.left = left + "px";
    pop.style.top = top + "px";
  }

  function render() {
    if (!pop) return;
    var today = new Date();
    var todayKey = key(today.getFullYear(), today.getMonth(), today.getDate());
    var selKey = cur && cur.value ? cur.value : "";

    var first = new Date(viewY, viewM, 1);
    var startDow = first.getDay(); // 0 = الأحد
    var daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    var prevDays = new Date(viewY, viewM, 0).getDate();

    var html = '<div class="dp-h">' +
      '<button type="button" class="dp-nav" data-nav="prev" aria-label="الشهر السابق">&#8250;</button>' +
      '<div class="dp-t">' + MONTHS[viewM] + " " + viewY + "</div>" +
      '<button type="button" class="dp-nav" data-nav="next" aria-label="الشهر التالي">&#8249;</button>' +
      "</div><div class=\u0022dp-grid\u0022>";

    for (var w = 0; w < 7; w++) html += '<div class="dp-dow">' + DAYS[w] + "</div>";

    var cells = [];
    for (var i = startDow - 1; i >= 0; i--) cells.push({ d: prevDays - i, out: true, y: viewY, m: viewM - 1 });
    for (var d2 = 1; d2 <= daysInMonth; d2++) cells.push({ d: d2, out: false, y: viewY, m: viewM });
    while (cells.length % 7 !== 0) cells.push({ d: cells.length - startDow - daysInMonth + 1, out: true, y: viewY, m: viewM + 1 });

    for (var c = 0; c < cells.length; c++) {
      var cell = cells[c];
      var k = key(cell.y, cell.m, cell.d);
      var cls = "dp-d" + (cell.out ? " dp-out" : "") + (k === todayKey ? " dp-today" : "") + (k === selKey ? " dp-sel" : "");
      html += '<button type="button" class="' + cls + '" data-d="' + k + '">' + cell.d + "</button>";
    }
    html += "</div>";
    html += '<div class="dp-f">' +
      '<button type="button" class="dp-lnk" data-act="today">اليوم</button>' +
      '<button type="button" class="dp-lnk" data-act="clear">مسح</button>' +
      "</div>";

    pop.innerHTML = html;

    var nav = pop.querySelectorAll("[data-nav]");
    for (var n = 0; n < nav.length; n++) {
      nav[n].addEventListener("click", function () {
        var dir = this.getAttribute("data-nav") === "next" ? 1 : -1;
        var m = viewM + dir, y = viewY;
        if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
        viewM = m; viewY = y; render();
      });
    }
    var days = pop.querySelectorAll("[data-d]");
    for (var x = 0; x < days.length; x++) {
      days[x].addEventListener("click", function () { pick(this.getAttribute("data-d")); });
    }
    var acts = pop.querySelectorAll("[data-act]");
    for (var a = 0; a < acts.length; a++) {
      acts[a].addEventListener("click", function () {
        if (this.getAttribute("data-act") === "today") {
          var t = new Date();
          pick(key(t.getFullYear(), t.getMonth(), t.getDate()));
        } else {
          setValue("");
          close();
        }
      });
    }
  }

  function pick(k) {
    if (!k) return;
    setValue(k);
    close();
  }

  function setValue(k) {
    if (!cur) return;
    cur.value = k;
    if (cur.__dpSync) cur.__dpSync();
    try {
      cur.dispatchEvent(new Event("input", { bubbles: true }));
      cur.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {
      var ev = document.createEvent("HTMLEvents");
      ev.initEvent("change", true, false);
      cur.dispatchEvent(ev);
    }
  }

  function close() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null; cur = null; curBtn = null;
    document.removeEventListener("mousedown", onOutside, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onViewport, true);
    window.removeEventListener("scroll", onViewport, true);
  }

  function onOutside(ev) {
    if (pop && !pop.contains(ev.target) && ev.target !== curBtn && !(curBtn && curBtn.contains(ev.target))) close();
  }
  function onKey(ev) {
    if (ev.key === "Escape" || ev.key === "Esc") { close(); if (cur) cur.focus(); }
  }
  function onViewport() { if (pop && curBtn) place(curBtn); }

  function key(y, m, d) {
    var dt = new Date(y, m, d);
    var mm = String(dt.getMonth() + 1), dd = String(dt.getDate());
    return dt.getFullYear() + "-" + (mm.length < 2 ? "0" + mm : mm) + "-" + (dd.length < 2 ? "0" + dd : dd);
  }

  function parseISO(s) {
    if (!s || typeof s !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  window.dp = {
    version: VERSION,
    fmtIso: fmtIso,
    parseDmy: parseDmy,
    sync: function () {
      var list = document.querySelectorAll('input[type="date"][data-dp-bound="1"]');
      for (var i = 0; i < list.length; i++) { if (list[i].__dpSync) list[i].__dpSync(); }
    },
    open: function (input) { if (input) open(input, input.__dpBtn || input); },
    refresh: scan,
    close: close
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
