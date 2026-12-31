/* deepopen.js — فتح سجل واحد جاي من إشعار.
   الشاشات بتقرا المعرّف من الرابط (?id= / ?mv= / ?check=)، ولو السجل مش في
   القايمة المعروضة بتقراه من الـREST بنفس جلسة المستخدم — يعني RLS هي اللي
   بتقرر إذا كان من حقه يشوفه ولا لأ. الإشعار مش باب خلفي.
   الاستخدام: DeepOpen.one(table, id) · DeepOpen.card({...}) · DeepOpen.notice(...) */
(function () {
  var N = window.NIZAM || {};
  var CSS = ""
    + ".deep-card{border-right:4px solid #0f8b7a;background:#f2fbf8}"
    + ".deep-card .deep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 16px;margin-top:6px}"
    + ".deep-card .deep-cell .lbl{display:block;font-size:12px;color:#64748b;margin-bottom:2px}"
    + ".deep-card .deep-cell .val{font-weight:700;font-size:15px}"
    + ".deep-note{border-right:4px solid #b45309;background:#fff8ec}"
    + ".deep-bad{border-right:4px solid #b91c1c;background:#fdf2f2}"
    + "tr.deep-focus td{background:#e7f5f1!important;box-shadow:inset 0 0 0 2px #0f8b7a}"
    + "@media (prefers-reduced-motion:no-preference){tr.deep-focus td{animation:deepPulse 1.6s ease-out 1}}"
    + "@keyframes deepPulse{0%{background:#c9ece2}100%{background:#e7f5f1}}";

  function injectCss() {
    if (document.getElementById("deep-css")) return;
    var st = document.createElement("style");
    st.id = "deep-css";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function hdr() {
    var base = (typeof headers === "function")
      ? headers()
      : { apikey: N.anonKey, "Content-Type": "application/json" };
    return Object.assign({}, base, { "Accept-Profile": "public" });
  }

  /* قراءة سجل واحد. الحالات: ok · notfound · denied · unavailable · error · none */
  function one(table, id) {
    if (!id) return Promise.resolve({ status: "none" });
    var qs = new URLSearchParams({ select: "*", id: "eq." + String(id), limit: "1" });
    return fetch(N.url + "/rest/v1/" + table + "?" + qs.toString(), { headers: hdr() })
      .then(function (res) {
        if (res.status === 401 || res.status === 403) return { status: "denied" };
        if (res.status === 404) return { status: "unavailable" };
        if (!res.ok) return { status: "error", message: res.status + " " + res.statusText };
        return res.json().then(function (rows) {
          return (rows && rows.length) ? { status: "ok", row: rows[0] } : { status: "notfound" };
        }, function () { return { status: "error", message: "رد غير مقروء" }; });
      })
      .catch(function (e) { return { status: "error", message: String((e && e.message) || e) }; });
  }

  /* أول قيمة موجودة — أسماء الحقول بتختلف من جدول لجدول */
  function pick(row, keys) {
    for (var i = 0; i < keys.length; i++) {
      var v = row[keys[i]];
      if (v != null && String(v).trim() !== "") return v;
    }
    return "";
  }

  function cell(label, value) {
    if (value === "" || value == null) return "";
    return '<div class="deep-cell"><span class="lbl">' + esc(label) + '</span><span class="val">' + esc(String(value)) + '</span></div>';
  }

  function closeHref() {
    var u = new URL(location.href);
    ["id", "mv", "check"].forEach(function (k) { u.searchParams.delete(k); });
    return u.pathname.split("/").pop() + (u.searchParams.toString() ? "?" + u.searchParams.toString() : "");
  }

  /* كارت السجل — عنوان + خانات + رابط إغلاق */
  function card(opts) {
    injectCss();
    var o = opts || {};
    var cells = (o.cells || []).join("");
    var back = o.backHref || closeHref();
    return '<section class="panel deep-card" id="deep-card">'
      + '<div class="panel-head"><h2>' + esc(o.title || "السجل") + '</h2>'
      + '<span class="muted small">' + esc(o.sub || "") + '</span></div>'
      + '<div class="deep-grid">' + cells + '</div>'
      + (o.note ? '<div class="notes" style="margin-top:10px">' + esc(o.note) + '</div>' : '')
      + '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'
      + '<a class="btn btn-ghost btn-sm" href="' + esc(back) + '">رجوع للقايمة</a>'
      + (o.rowId ? '<button type="button" class="btn btn-primary btn-sm" onclick="DeepOpen.scrollTo(\'' + esc(String(o.rowId).replace(/'/g, "")) + '\')">شوف السجل في القايمة</button>' : '')
      + '</div>'
      + '</section>';
  }

  /* رسالة حالة: السجل مش موجود / مش من صلاحياته / تعذّرت القراءة */
  function notice(kind, text, backHref) {
    injectCss();
    var cls = kind === "denied" ? "deep-bad" : "deep-note";
    var head = kind === "denied" ? "مش من صلاحياتك" : "مش لاقي السجل";
    return '<section class="panel ' + cls + '" id="deep-card">'
      + '<div class="panel-head"><h2>' + esc(head) + '</h2></div>'
      + '<div class="notes">' + esc(text) + '</div>'
      + '<div style="margin-top:10px"><a class="btn btn-ghost btn-sm" href="' + esc(backHref || closeHref()) + '">رجوع للقايمة</a></div>'
      + '</section>';
  }

  /* تمييز السجل في القايمة — من غير ما نسحب الشاشة بعيد عن الكارت.
     الكارت فوق هو اللي بيبان أول حاجة، والزرار بينزّل للسطر لو حب. */
  function highlight(id) {
    injectCss();
    var tr = document.querySelector('tr[data-row-id="' + String(id).replace(/"/g, '') + '"]');
    if (!tr) return false;
    tr.classList.add("deep-focus");
    return true;
  }

  function scrollTo(id) {
    var tr = document.querySelector('tr[data-row-id="' + String(id).replace(/"/g, '') + '"]');
    if (!tr) return false;
    try { tr.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { try { tr.scrollIntoView(); } catch (e2) {} }
    return true;
  }

  window.DeepOpen = { one: one, card: card, notice: notice, highlight: highlight,
                      scrollTo: scrollTo, pick: pick, cell: cell };
})();
