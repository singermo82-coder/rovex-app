/* ROVEX — «نبهني لهذا التقرير»: مكوّن واحد مكتفي بذاته.
   بيتحمّل بسطر واحد في أي صفحة تقرير:  <script src="report-alert.js"></script>
   بيحط الزرار في هيدر الصفحة (.page-head-side) وبيحفظ alert_save بالمسار الحقيقي + البارامترات. */
(function () {
  "use strict";
  if (window.ReportAlert) return;

  var CSS = "\n  .ra-wrap{position:fixed;inset:0;background:rgba(15,23,32,.35);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px}\n  .ra-wrap[hidden]{display:none!important}\n  .ra-panel{width:100%;max-width:390px;background:#fff;border-radius:14px;padding:16px;box-shadow:0 18px 50px -18px rgba(15,23,32,.45)}\n  .ra-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}\n  .ra-x{border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#5b6b76}\n  .ra-lbl{display:block;font-size:12px;font-weight:600;color:#5b6b76;margin:10px 0 4px}\n  .ra-input{width:100%;font-family:inherit;font-size:13px;padding:8px 10px;border:1px solid #cfdde4;border-radius:10px;background:#fff}\n  .ra-actions{display:flex;gap:8px;margin-top:14px}\n  .ra-msg{font-size:12px;color:#8d2f42;margin-top:8px;min-height:16px}\n  .ra-msg.ok{color:#0b6f61}\n";
  var HTML = "<div class=\"ra-wrap\" id=\"ra-wrap\" hidden>\n  <div class=\"ra-panel card\" role=\"dialog\" aria-label=\"\u062a\u0646\u0628\u064a\u0647 \u0639\u0644\u0649 \u0627\u0644\u062a\u0642\u0631\u064a\u0631\">\n    <div class=\"ra-head\">\n      <strong>\u062a\u0646\u0628\u064a\u0647 \u0639\u0644\u0649 \u0627\u0644\u062a\u0642\u0631\u064a\u0631</strong>\n      <button type=\"button\" class=\"ra-x\" id=\"ra-close\" aria-label=\"\u0625\u063a\u0644\u0627\u0642\">\u00d7</button>\n    </div>\n    <label class=\"ra-lbl\" for=\"ra-note\">\u0645\u0644\u0627\u062d\u0638\u0629 (\u0627\u062e\u062a\u064a\u0627\u0631\u064a)</label>\n    <input class=\"ra-input\" id=\"ra-note\" type=\"text\" maxlength=\"200\" placeholder=\"\u0645\u062b\u0627\u0644: \u0631\u0627\u062c\u0639 \u0627\u0644\u0645\u062a\u0623\u062e\u0631\u0627\u062a \u0642\u0628\u0644 \u0627\u0644\u0627\u062c\u062a\u0645\u0627\u0639\">\n    <label class=\"ra-lbl\" for=\"ra-when\">\u0627\u0644\u0645\u0648\u0639\u062f</label>\n    <select class=\"ra-input\" id=\"ra-when\">\n      <option value=\"none\">\u0628\u062f\u0648\u0646 \u0645\u0648\u0639\u062f \u2014 \u064a\u0638\u0647\u0631 \u0641\u064a \u00ab\u062a\u0646\u0628\u064a\u0647\u0627\u062a\u064a\u00bb \u0628\u0633</option>\n      <option value=\"tomorrow9\">\u0628\u0643\u0631\u0629 \u0627\u0644\u0633\u0627\u0639\u0629 \u0669 \u0635\u0628\u0627\u062d\u064b\u0627</option>\n      <option value=\"nextweek9\">\u0628\u0639\u062f \u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0633\u0627\u0639\u0629 \u0669 \u0635\u0628\u0627\u062d\u064b\u0627</option>\n      <option value=\"custom\">\u062a\u0627\u0631\u064a\u062e \u0648\u0648\u0642\u062a \u0623\u062d\u062f\u062f\u0647</option>\n    </select>\n    <input class=\"ra-input\" id=\"ra-custom\" type=\"datetime-local\" hidden>\n    <div class=\"ra-actions\">\n      <button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"ra-save\">\u062d\u0641\u0638 \u0627\u0644\u062a\u0646\u0628\u064a\u0647</button>\n      <button type=\"button\" class=\"btn btn-ghost btn-sm\" id=\"ra-cancel\">\u0625\u0644\u063a\u0627\u0621</button>\n    </div>\n    <div class=\"ra-msg\" id=\"ra-msg\"></div>\n  </div>\n</div>";

  function ensureWrap() {
    if (document.getElementById("ra-wrap")) return;
    var holder = document.createElement("div");
    holder.innerHTML = HTML;
    if (holder.firstElementChild) document.body.appendChild(holder.firstElementChild);
  }
  var st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
  ensureWrap();


  "use strict";
  if (window.ReportAlert) return;

  var WHEN = {
    tomorrow9: function () { var d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; },
    nextweek9: function () { var d = new Date(); d.setDate(d.getDate() + 7); d.setHours(9, 0, 0, 0); return d; }
  };

  function autoKey() {
    var page = (location.pathname.split("/").pop() || "index.html");
    return page + (location.search || location.hash || "");
  }
  // المفتاح وقت الحفظ: اسم الصفحة + البارامترات الحالية (أو الـhash لو مفيش بارامترات)
  function liveKey(base) {
    var b = base || (location.pathname.split("/").pop() || "index.html");
    if (b.indexOf("?") > -1 || b.indexOf("#") > -1) return b;
    return b + (location.search || location.hash || "");
  }

  function el(id) { return document.getElementById(id); }

  var mounted = null;

  function mount(container, opts) {
    opts = opts || {};
    ensureWrap();
    var wrap = el("ra-wrap");
    if (!wrap) return;
    if (mounted && mounted.wrap && mounted.wrap !== wrap) { /* نافذة واحدة فقط */ }

    var key = opts.key || autoKey();
    var saving = false, saved = false;
    var label = opts.label || (document.title || "").split("—")[0].trim() || key;

    // الزر
    var host = container || document.querySelector(".page-head-side");
    if (host) {
      if (!el("ra-open")) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-ghost btn-sm";
        b.id = "ra-open";
        b.textContent = "نبهني لهذا التقرير";
        host.appendChild(b);
      }
      el("ra-open").onclick = function () {
        el("ra-note").value = "";
        el("ra-when").value = "none";
        el("ra-custom").hidden = true;
        el("ra-custom").value = "";
        el("ra-msg").textContent = "";
        el("ra-msg").className = "ra-msg";
        saving = false; saved = false;
        el("ra-save").disabled = false;
        wrap.hidden = false;
        el("ra-note").focus();
      };
    }

    function clearFields() {
      el("ra-note").value = "";
      el("ra-when").value = "none";
      el("ra-custom").hidden = true;
      el("ra-custom").value = "";
      el("ra-msg").textContent = "";
      el("ra-msg").className = "ra-msg";
    }
    function close() { wrap.hidden = true; clearFields(); }
    function toast(text) {
      var t = document.createElement("div");
      t.className = "ra-toast";
      t.textContent = text;
      t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:2147483000;background:#0f8b7a;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:90vw;text-align:center;line-height:1.5";
      document.body.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3500);
    }
    function bindClose(b) {
      if (!b) return;
      var h = function (ev) { if (ev) { ev.preventDefault(); ev.stopPropagation(); } close(); };
      b.onclick = h;
      b.addEventListener("pointerup", h);
    }
    bindClose(el("ra-close"));
    bindClose(el("ra-cancel"));
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !wrap.hidden) close(); });

    el("ra-when").onchange = function () {
      el("ra-custom").hidden = el("ra-when").value !== "custom";
    };

    el("ra-save").onclick = async function () {
      var msg = el("ra-msg");
      var btn = el("ra-save");
      if (saving || saved) return;
      saving = true;
      btn.disabled = true;
      var when = el("ra-when").value;
      var due = null;
      if (when === "custom") {
        var v = el("ra-custom").value;
        if (!v) { msg.textContent = "اختار التاريخ والوقت."; saving = false; btn.disabled = false; return; }
        var d = new Date(v);
        if (isNaN(d)) { msg.textContent = "التاريخ غير صالح."; saving = false; btn.disabled = false; return; }
        due = d.toISOString();
      } else if (WHEN[when]) {
        due = WHEN[when]().toISOString();
      }
      btn.disabled = true;
      msg.className = "ra-msg";
      msg.textContent = "جارٍ الحفظ…";
      try {
        var r = await rpc("alert_save", {
          p_report_key: liveKey(key),
          p_report_label: label,
          p_note: (el("ra-note").value || "").trim() || null,
          p_due_at: due,
          p_lead_minutes: 0
        });
        msg.className = "ra-msg ok";
        msg.textContent = (r && r.will_notify)
          ? "اتحفظ. هيوصلك إشعار في الموعد على الأجهزة المفعّلة."
          : "اتحفظ في «تنبيهاتي» بدون إشعار (مفيش موعد).";
        saved = true;
        close();
        toast("تم الحفظ في تنبيهاتي");
      } catch (e) {
        msg.className = "ra-msg";
        msg.textContent = "تعذّر الحفظ: " + (e && e.message ? e.message : String(e));
      } finally {
        saving = false;
        if (!saved) btn.disabled = false;
      }
    };

    mounted = { wrap: wrap, key: key, label: label };
    return mounted;
  }

  window.ReportAlert = { mount: mount, autoKey: autoKey };


  window.ReportAlert = { mount: mount, autoKey: autoKey };

  function boot() {
    ensureWrap();
    if (document.getElementById("ra-open")) return;
    var side = document.querySelector("#content .page-head-side") || document.querySelector(".page-head-side");
    var host = document.getElementById("report-alert") || side;
    if (!host) {
      /* صفحات الطباعة/التقارير القديمة مالهاش هيدر بزرار: نعمل شريط صغير فوق المحتوى */
      var main = document.getElementById("content") || document.body;
      if (!main) return;
      host = document.createElement("div");
      host.id = "report-alert";
      host.style.cssText = "display:flex;justify-content:flex-start;gap:8px;margin:10px 0 4px";
      main.insertBefore(host, main.firstChild);
    }
    try { mount(host); } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  var n = 0, t = setInterval(function () { n++; boot(); if (document.getElementById("ra-open") || n > 40) clearInterval(t); }, 400);
})();
