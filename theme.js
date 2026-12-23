/* theme.js — ستايل المستخدم ولون البرنامج.
   كل حاجة بتتخزن في مكان واحد: RVX_PREFS_KEY، ومفاتيحها معرّف المستخدم.
   القراءة قبل أول رسم (السكربت في <head> قبل الستايل)، فمفيش فلاش ستايل غلط.
   لما الداتابيز تتفتح، التغيير الوحيد المطلوب هنا: getPrefs/setPrefs تقرا/تكتب من صف المستخدم. */
(function () {
  var KEY = "rovex.prefs.v1";
  var STYLES = ["odoo", "fiori", "saas", "minimal"];
  var DEFAULT = { style: "odoo", accent: "#0f766e" };

  function readAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function currentUserId() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) {
          var v = JSON.parse(localStorage.getItem(k) || "{}");
          var id = (v && v.user && v.user.id) || null;
          if (id) return id;
        }
      }
    } catch (e) {}
    try {
      var ses = JSON.parse(localStorage.getItem("nizam_session") || "null");
      var tok = ses && ses.token;
      if (tok && tok.split(".").length === 3) {
        var pl = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        var j = JSON.parse(atob(pl + "===".slice((pl.length + 3) % 4)));
        if (j && j.sub) return j.sub;
      }
    } catch (e) {}
    try { if (window.__me && window.__me.id) return window.__me.id; } catch (e) {}
    return "anon";
  }
  function getPrefs() {
    var all = readAll(), uid = currentUserId();
    var p = all[uid] || all["anon"] || {};
    return {
      style: STYLES.indexOf(p.style) > -1 ? p.style : DEFAULT.style,
      accent: /^#[0-9a-fA-F]{6}$/.test(p.accent || "") ? p.accent : DEFAULT.accent,
      userId: uid
    };
  }
  function setPrefs(patch) {
    var all = readAll(), uid = currentUserId();
    var cur = all[uid] || all["anon"] || {};
    var next = {
      style: STYLES.indexOf(patch && patch.style) > -1 ? patch.style : (cur.style || DEFAULT.style),
      accent: /^#[0-9a-fA-F]{6}$/.test((patch && patch.accent) || "") ? patch.accent : (cur.accent || DEFAULT.accent)
    };
    all[uid] = next;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    applyPrefs(next);
    return next;
  }
  function hexToRgb(h) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || "");
    if (!m) return "15,118,110";
    return parseInt(m[1], 16) + "," + parseInt(m[2], 16) + "," + parseInt(m[3], 16);
  }
  function applyPrefs(p) {
    var prefs = p || getPrefs();
    var el = document.documentElement;
    el.setAttribute("data-style", prefs.style);
    el.style.setProperty("--accent", prefs.accent);
    el.style.setProperty("--accent-rgb", hexToRgb(prefs.accent));
    el.style.setProperty("--accent-soft", "rgba(" + hexToRgb(prefs.accent) + ",.12)");
    try { document.dispatchEvent(new CustomEvent("rovex:theme", { detail: prefs })); } catch (e) {}
    return prefs;
  }
  window.RVX_PREFS_KEY = KEY;
  window.RVX_STYLES = STYLES;
  window.getPrefs = getPrefs;
  window.setPrefs = setPrefs;
  window.applyPrefs = applyPrefs;
  applyPrefs();
})();
