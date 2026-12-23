/* ROVEX — الشريط العلوي الموحّد لكل الشاشات (BUILD 100404)
   يُحمّل من b-core / b-full / b-acct / b-dash. لو الصفحة راسماه بنفسها، ميفعلش حاجة. */
(function () {
  "use strict";
  if (window.__RXTOP) return;
  window.__RXTOP = 1;

  var ESC = (typeof window.esc === "function") ? window.esc : function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var ROLES = { owner: "مالك", admin: "مدير", manager: "مدير", accountant: "محاسب", user: "مستخدم", viewer: "مطّلع" };
  function roleLabel(r) {
    if (typeof window.roleLabel === "function" && window.roleLabel !== roleLabel) { try { return window.roleLabel(r); } catch (e) {} }
    return ROLES[r] || r || "";
  }
  function theme() { try { return localStorage.getItem("rovex_rx_theme") || "1"; } catch (e) { return "1"; } }
  function lang() { try { return localStorage.getItem("rovex_lang") || "ar"; } catch (e) { return "ar"; } }

  /* الثيم قبل الرسم — عشان مفيش وميض */
  (function applyTheme() {
    var k = theme();
    document.body.classList.remove("rx1", "rx2", "rx3");
    document.body.classList.add("rx", "rx" + k);
    window.__RX_THEME = k;
  })();

  function css() {
    if (document.querySelector('link[data-rxcss]')) return;
    /* لو الصفحة محمّلة theme.css بنفسها، مش بنحقن نسخة تانية: نسختين بترتيب
       مختلف بتخلّي نسخة قديمة تكسب وتلغى أي تعديل في الثيم. */
    var have = document.querySelector('link[rel="stylesheet"][href^="theme.css"]');
    if (have) { have.setAttribute("data-rxcss", "1"); return; }
    /* رقم البناء بيتاخد من نفس وسم rx-top.js، فمش بيتجمّد عند رقم قديم. */
    var v = "";
    try {
      var src = (document.currentScript && document.currentScript.src) || "";
      var m = /[?&]v=([^&]+)/.exec(src);
      if (m) v = m[1];
    } catch (e) { v = ""; }
    var l = document.createElement("link");
    l.rel = "stylesheet"; l.href = "theme.css" + (v ? "?v=" + v : "");
    l.setAttribute("data-rxcss", "1");
    document.head.appendChild(l);
  }

  function build(me) {
    if (document.querySelector(".rx-topbar")) return;
    if (!me || !me.member) return;
    if (document.body.classList.contains("print") || /[?&]print/i.test(location.search)) return;
    var name = (me.full_name ? String(me.full_name) : "").trim();
    var parts = name.split(/\s+/).filter(Boolean);
    var initials = (parts.length >= 2 ? parts[0][0] + " " + parts[1][0] : (parts[0] || "؟").slice(0, 2));
    var cur = theme();
    var sw = function (k, c, t) {
      return '<button type="button" class="rx-sw' + (cur === k ? " on" : "") + '" data-rx="' + k +
        '" title="' + t + '" aria-label="' + t + '" style="--sw:' + c + '"></button>';
    };
    var el = document.createElement("header");
    el.className = "rx-topbar";
    el.innerHTML =
      '<div class="rx-tools">' +
        
        
        '<div class="rx-user">' +
      '<button type="button" class="rx-avatar" id="rxAvatar" aria-haspopup="menu" aria-expanded="false" title="' +
          ESC(name) + '" style="width:36px;height:36px;min-width:36px;flex:0 0 36px;overflow:hidden;border-radius:50%;padding:0">' +
          '<img id="rxAvImg" alt="" hidden style="width:36px;height:36px;max-width:36px;max-height:36px;object-fit:cover;border-radius:50%;display:block"><span id="rxAvIni">' + ESC(initials) + "</span></button>" +
        '<div class="rx-menu" id="rxMenu" hidden role="menu">' +
          '<div class="rx-menu-head"><div class="rx-menu-name">' + ESC(name) + "</div>" +
          '<div class="rx-menu-role">' + ESC(roleLabel(me.role)) + "</div></div>" +
          '<div class="rx-avbox">' +
            '<div class="rx-av-prev" id="rxPrev"><span id="rxPrevIni">' + ESC(initials) + '</span><img id="rxPrevImg" alt="" hidden></div>' +
            '<div class="rx-av-col">' +
              '<button type="button" class="rx-mini-btn" id="rxPick">اختيار صورة…</button>' +
              '<button type="button" class="rx-mini-btn ghost" id="rxDel">إزالة الصورة</button>' +
              '<div class="rx-av-msg" id="rxAvMsg"></div>' +
            "</div>" +
            '<input type="file" id="rxFile" accept="image/jpeg,image/png,image/webp" hidden>' +
          "</div>" +
          '<a class="rx-menu-item" href="account.html" role="menuitem">الحساب وكلمة المرور</a>' +
          '<button type="button" class="rx-menu-item" id="rxOut" role="menuitem">خروج</button>' +
          '<div class="rx-menu-build" id="rxBuild">build —</div>' +
        "</div>" +
          '<span class="rx-user-name">' + ESC((me.full_name || "")) + "</span>" +
        '</div>' +
      '<div class="rx-themes" role="group" aria-label="لون البرنامج">' +
          sw("1", "#2f4f86", "كحلي فاتح") + sw("2", "#1d7558", "أخضر فاتح") + sw("3", "#8a6a3c", "بيج رملي") +
        "</div>" +
'<div class="rx-lang" role="group" aria-label="اللغة">' +
          '<button type="button" data-lang="ar" class="' + (lang() === "ar" ? "on" : "") + '">عربي</button>' +
          '<button type="button" data-lang="en" class="' + (lang() === "en" ? "on" : "") + '">EN</button>' +
        "</div>" +
      "</div>" +
      '<div class="rx-brand"><img class="rx-logo" src="brand/rovex-erp.svg?v=174400" alt="ROVEX ERP" width="193" height="28"></div>';

    document.body.insertBefore(el, document.body.firstChild);

    /* حماية الشريط العلوي: الحجم والتثبيت جوّه الماركب نفسه، فمش بيتأثر لو ملف الستايل اتأخر أو فشل تحميله */
    (function rxTopGuard() {
      if (document.getElementById("rx-top-guard")) return;
      var st = document.createElement("style");
      st.id = "rx-top-guard";
      st.textContent =
        ".rx-topbar{position:sticky;top:0;z-index:60}" +
        ".rx-topbar .rx-avatar{width:36px;height:36px;min-width:36px;flex:0 0 36px;overflow:hidden;border-radius:50%;padding:0}" +
        ".rx-topbar .rx-avatar img{width:36px;height:36px;max-width:36px;max-height:36px;object-fit:cover;border-radius:50%;display:block}" +
        ".rx-av-prev img{max-width:72px;max-height:72px;object-fit:cover;border-radius:50%}" +
        "@media (max-width:760px){.rx-topbar{position:sticky;top:0}}" +
        /* الكروت: الأرقام ما تطلعش برّه الصندوق على أي عرض */
        ".kpi,.kpi-grid>*{min-width:0}" +
        ".kpi .kpi-value{overflow-wrap:anywhere;word-break:break-word}" +
        ".rx-name,.wordmark{display:inline-flex;flex-direction:row;align-items:baseline;gap:.34em;white-space:nowrap;unicode-bidi:isolate;line-height:inherit}" +
        ".erp-mark{display:inline-block;unicode-bidi:isolate;direction:ltr;background:none;border:0;padding:0;margin:0;color:inherit;font-weight:inherit;font-size:1em;letter-spacing:normal;line-height:inherit;white-space:nowrap;opacity:1}" +
        ".lockup-h{display:inline-flex;flex-direction:row;align-items:baseline;gap:.34em;white-space:nowrap}" +
        ".rx-logo{display:block;height:28px;width:auto;max-height:28px;flex:0 0 auto}" +
        ".rx-logo-sm{height:28px;max-height:28px}" +
        ".rx-logo-lg{height:auto;width:514px;max-width:100%;max-height:64px}" +
        "@media (max-width:640px){.rx-logo{height:22px;max-height:22px}.rx-topbar{gap:8px;padding:0 10px 0 0}.rx-topbar .rx-brand{gap:6px;flex:0 0 auto!important;justify-content:flex-end!important;margin:0}.rx-topbar .rx-tools{gap:6px}.rx-topbar .rx-themes{gap:4px}.rx-topbar .rx-sw{width:14px;height:14px;border-width:1.5px}.rx-topbar .rx-lang button{padding:4px 6px;font-size:10.5px}.rx-topbar .rx-avatar{width:24px!important;height:24px!important;min-width:24px!important;flex:0 0 24px!important}.rx-topbar .rx-avatar img{width:24px!important;height:24px!important;max-width:24px!important;max-height:24px!important}}" +
        "@media (max-width:760px){.rx-topbar .rx-brand{flex-wrap:nowrap;min-width:0;flex:1 1 auto;overflow:hidden}.rx-topbar .rx-brand small{display:block;min-width:0;max-width:34vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.1;font-size:10.5px}.rx-topbar .rx-name{flex:0 0 auto}.rx-topbar .rx-tools{flex:0 0 auto}}" +
        "@media (max-width:480px){.rx-topbar .rx-brand small{display:none}.rx-topbar .rx-brand{flex:0 1 auto}}"
      document.head.appendChild(st);
    })();

    var menu = el.querySelector("#rxMenu"), av = el.querySelector("#rxAvatar");
    var toggle = function (on) { menu.hidden = !on; av.setAttribute("aria-expanded", on ? "true" : "false"); };
    av.addEventListener("click", function (e) { e.stopPropagation(); toggle(menu.hidden); });
    document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target)) toggle(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
    el.querySelector("#rxOut").addEventListener("click", function () { if (typeof signOut === "function") signOut(); });

    el.querySelectorAll("[data-lang]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem("rovex_lang", b.dataset.lang); } catch (e) {}
        location.reload();
      });
    });
    el.querySelectorAll("[data-rx]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.rx;
        document.body.classList.remove("rx1", "rx2", "rx3");
        document.body.classList.add("rx", "rx" + k);
        window.__RX_THEME = k;
        try { localStorage.setItem("rovex_rx_theme", k); } catch (e) {}
        el.querySelectorAll("[data-rx]").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });

    fetch("sw.js", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
      var m2 = /const BUILD = "([^"]+)"/.exec(t);
      if (m2) el.querySelector("#rxBuild").textContent = "build " + m2[1];
    }).catch(function () {});

    /* ===== صورة المستخدم ===== */
    var avImg = el.querySelector("#rxAvImg"), avIni = el.querySelector("#rxAvIni");
    var prevImg = el.querySelector("#rxPrevImg"), prevIni = el.querySelector("#rxPrevIni");
    var fileIn = el.querySelector("#rxFile"), msg = el.querySelector("#rxAvMsg");
    var say = function (t, bad) { msg.textContent = t || ""; msg.className = "rx-av-msg" + (bad ? " bad" : ""); };
    var setAv = function (data) {
      if (!data) {
        avImg.hidden = true; avIni.hidden = false;
        prevImg.hidden = true; prevIni.hidden = false;
        return;
      }
      avImg.src = data; avImg.hidden = false; avIni.hidden = true;
      prevImg.src = data; prevImg.hidden = false; prevIni.hidden = true;
    };
    avImg.addEventListener("error", function () { setAv(null); });
    prevImg.addEventListener("error", function () { setAv(null); });
    el.querySelector("#rxPick").addEventListener("click", function () { fileIn.value = ""; fileIn.click(); });
    fileIn.addEventListener("change", function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { say("الصيغة غير مدعومة — jpg أو png أو webp فقط.", true); return; }
      if (f.size > 5 * 1024 * 1024) { say("الصورة أكبر من ٥ ميجا — اختر صورة أصغر.", true); return; }
      say("جارٍ التجهيز…");
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () {
          var S = 256, c = document.createElement("canvas");
          c.width = S; c.height = S;
          var x = c.getContext("2d");
          var side = Math.min(im.width, im.height);
          x.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, S, S);
          var out = c.toDataURL("image/webp", 0.9);
          if (out.indexOf("data:image/webp") !== 0) out = c.toDataURL("image/jpeg", 0.9);
          prevImg.src = out; prevImg.hidden = false; prevIni.hidden = true;
          say("معاينة جاهزة — جارٍ الحفظ…");
          rpc("my_avatar_set", { p_data: out }).then(function () { setAv(out); say("تم حفظ الصورة ✓"); })
            .catch(function (e) { say((e && e.message) || "تعذّر الحفظ — جرّب صورة أصغر.", true); });
        };
        im.onerror = function () { say("تعذّر قراءة الصورة.", true); };
        im.src = fr.result;
      };
      fr.onerror = function () { say("تعذّر قراءة الملف.", true); };
      fr.readAsDataURL(f);
    });
    el.querySelector("#rxDel").addEventListener("click", function () {
      rpc("my_avatar_clear", {}).then(function () { setAv(null); say("تمت الإزالة — رجعنا للحرفين."); })
        .catch(function () { say("تعذّرت الإزالة.", true); });
    });
    rpc("my_avatar", {}).then(function (v) { if (v && v.avatar) setAv(v.avatar); }).catch(function () {});
  }

  function boot() {
    css();
    /* صندوق الاسم/خروج في السايدبار بيتشال — الخروج واللغة بقوا في قائمة الأفاتار */
    var hideFoot = function () {
      document.querySelectorAll(".sidebar-foot, .sidebar .user-chip").forEach(function (n) { n.style.display = "none"; });
    };
    hideFoot();
    setTimeout(hideFoot, 800);
    setTimeout(hideFoot, 2500);
    if (typeof window.rpc !== "function") return;
    if (typeof window.rxTopbar === "function") { /* الصفحة بترسمه بنفسها */ }
    window.rpc("me", {}).then(function (me) { build(me); }).catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* رفيق روفي — سطر واحد في try/catch. بيتحمّل بعد load + idle، على كل الشاشات ما عدا المستثنى، وبفلاج.
   مفيش حاجة بتتحمّل قبل load، وأي فشل (ملف مش موجود، موديل مش متوافق) = صمت تام. */
(function () {
  try {
    var page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    var skip = /^print-/.test(page) || /-print\.html$/.test(page) || /^login\.html$/.test(page) || /^assistant(-tests)?\.html$/.test(page) || /^test-companion\.html$/.test(page) || /^customer-grades\.html$/.test(page) || /^hr-payslip\.html$/.test(page) || location.pathname.indexOf("/rovy-demo/") >= 0;
    var flag = true;                                  /* مفعّل افتراضيًا على كل الشاشات (allow-by-default) */
    try { if (localStorage.getItem("rovy_companion") === "0") flag = false; } catch (e) {}
    try { if (new URLSearchParams(location.search).get("rovy") === "0") flag = false; } catch (e) {}
    if (!flag || skip) return;
    var v = "";
    try {
      var el = document.querySelector('script[src*="?v="]');
      var m = el && String(el.src).match(/[?&]v=([^&"]+)/);
      v = m ? "?v=" + m[1] : "";
    } catch (e) {}
    var boot = function () {
      try {
        var go = function () {
          try {
            if (!window.RovyCompanion) return;
            if (window.RovyCompanion.configure) {
              window.RovyCompanion.configure({
                getToken: function () {
                  try { var s = JSON.parse(localStorage.getItem("nizam_session") || "null"); return (s && s.token) || ""; } catch (e) { return ""; }
                },
                getContext: function () {
                  /* نفس شكل assistant.html: البنوك من supplier_banks مش bank_accounts */
                  try {
                    var today = new Date().toISOString().slice(0, 10);
                    if (window.__rovyCtx && window.__rovyCtx.today === today) return window.__rovyCtx;
                    if (typeof rpc !== "function") return { today: today, suppliers: [], banks: [] };
                    rpc("supplier_directory", {}).then(function (sup) {
                      window.__rovySup = (sup || []).map(function (s) { return { id: s.id, name: s.name, type: "supplier", outstanding: Number(s.outstanding || 0) }; });
                      window.__rovyCtx = { today: today, suppliers: window.__rovySup || [], banks: window.__rovyBanks || [] };
                    }).catch(function () {});
                    rpc("supplier_banks", {}).then(function (b) {
                      window.__rovyBanks = (b || []).map(function (x) { return { id: x.id, name: x.name, currency: x.currency || "EGP" }; });
                      window.__rovyCtx = { today: today, suppliers: window.__rovySup || [], banks: window.__rovyBanks || [] };
                    }).catch(function () {});
                    return { today: today, suppliers: window.__rovySup || [], banks: window.__rovyBanks || [] };
                  } catch (e) { return {}; }
                }
              });
            }
            var boot = function () {
              if (window.RovyCompanion.mount) window.RovyCompanion.mount({ lang: "ar" });
            };
            /* الـtenant لازم قبل الـmount عشان ذاكرة المحادثة تتربط بالشركة الصح، مش بـ"default". */
            try {
              if (window.RovyCompanion.configure && typeof rpc === "function") {
                var t = (window.__me && window.__me.tenant_id) || "";
                if (t) { window.RovyCompanion.configure({ tenant: t }); boot(); }
                else rpc("me", {}).then(function (m) {
                  if (m && m.tenant_id) window.RovyCompanion.configure({ tenant: m.tenant_id });
                  boot();
                }).catch(boot);
              } else boot();
            } catch (e) { boot(); }
          } catch (e) {}
        };
        if (window.RovyCompanion) { go(); return; }
        var l = document.createElement("link");
        l.rel = "stylesheet"; l.href = "rovy/rovy-companion.css" + v;
        document.head.appendChild(l);
        var s = document.createElement("script");
        s.type = "module"; s.src = "rovy/rovy-companion.js" + v;
        s.onload = function () { go(); };
        s.onerror = function () {};
        document.body.appendChild(s);
      } catch (e) {}
    };
    var idle = window.requestIdleCallback || function (f) { setTimeout(f, 1200); };
    if (document.readyState === "complete") idle(boot);
    else window.addEventListener("load", function () { idle(boot); }, { once: true });
  } catch (e) {}
})();
