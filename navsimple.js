/* navsimple.js — القايمة الجانبية الموحّدة: ١٢ عنصر بالترتيب اللي محمد طلبه.
   بيشتغل مع أي bundle (b-full, b-core, b-dash, ui, b-acct, banks) عشان كل الصفحات
   تشوف نفس القايمة — قبل كده كل bundle كان بيرسم القايمة القديمة بمجموعاتها. */
(function () {
  if (window.__NAVSIMPLE_READY) return;
  window.__NAVSIMPLE_READY = 1;

  var NAV_SIMPLE = [
    ["dashboard.html", "dash", "لوحة الإدارة"],
    ["shortcuts.html", "shortcuts", "اختصارات"],
    ["position.html", "position", "الموقف المالي"],
    ["banks.html", "banks", "البنوك والخزينة"],
    ["hub-cashflow.html", "cashflow", "التدفق النقدي"],
    ["hub-acct.html", "acct", "الحسابات العامة"],
    ["customers-dashboard.html", "customers", "العملاء"],
    ["hub-suppliers.html", "sup_hub", "الموردين"],
    ["budget.html", "budget", "البادجيت"],
    ["hub-hr.html", "hr", "الموارد البشرية"],
    ["fleet.html", "fleet", "اسطول الشركة"],
    ["hub-settings.html", "settings", "الاعدادات"]
  ];

  var NAV_ICONS = {
    dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    position: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-6"/><path d="M22 20H2"/>',
    banks: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8"/><path d="M10 10v8"/><path d="M14 10v8"/><path d="M19 10v8"/><path d="M3 21h18"/>',
    cashflow: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
    acct: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5z"/><path d="M8 3v18"/><path d="M12 8h5"/><path d="M12 12h5"/>',
    customers: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0111 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 20a4.5 4.5 0 015.5-4.4"/>',
    sup_hub: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/>',
    budget: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    hr: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.5a3.6 3.6 0 016.4 0"/><path d="M14.5 10h4"/><path d="M14.5 13.5h4"/>',
    fleet: '<path d="M3 16V9l3-4h8l3 4h3a1 1 0 011 1v6"/><circle cx="7" cy="17.5" r="1.9"/><circle cx="17" cy="17.5" r="1.9"/><path d="M9 17.5h6"/>',
    shortcuts: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 7.2l2 1.2M17.5 15.6l2 1.2M4.5 16.8l2-1.2M17.5 8.4l2-1.2"/>'
  };
  var NAV_COLORS = {
    dash: "#475569", shortcuts: "#1d4ed8", position: "#475569", banks: "#0f766e",
    cashflow: "#0f766e", acct: "#475569", customers: "#1d4ed8", sup_hub: "#6d28d9",
    budget: "#475569", hr: "#1d4ed8", fleet: "#6d28d9", settings: "#1d4ed8"
  };
  function icon(key, cls) { if (window.roxIcon) { try { return window.roxIcon(key, 20, cls); } catch (e) {} }
    var p = NAV_ICONS[key];
    if (!p) return "";
    return '<svg class="nav-ico ' + (cls || "") + '" viewBox="0 0 24 24" width="20" height="20" fill="none" ' +
      'style="color:' + (NAV_COLORS[key] || "#475569") + '" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>";
  }
  function here() { return (location.pathname.split("/").pop() || "dashboard.html"); }
  function activeHref() {
    var h = here(), i;
    for (i = 0; i < NAV_SIMPLE.length; i++) if (NAV_SIMPLE[i][0] === h) return h;
    var mods = window.NAV_MODULES || [];
    for (i = 0; i < mods.length; i++) {
      var m = mods[i];
      if (m.type === "link") continue;
      var hit = (m.sections || []).some(function (s) {
        return (s.links || []).some(function (l) { return l.href === h; });
      });
      if (hit) {
        for (var j = 0; j < NAV_SIMPLE.length; j++) if (NAV_SIMPLE[j][1] === m.key) return NAV_SIMPLE[j][0];
      }
    }
    return null;
  }
  function desktopMarkup() {
    var act = activeHref();
    return NAV_SIMPLE.map(function (it) {
      return '<a class="nav-btn' + (act === it[0] ? " is-here" : "") + '" data-navkey="' + it[1] + '" href="' + it[0] + '">' +
        icon(it[1]) + '<span class="nav-txt">' + it[2] + "</span></a>";
    }).join("");
  }
  function mobileMarkup() {
    return NAV_SIMPLE.map(function (it) {
      return '<a class="nav-link" data-navkey="' + it[1] + '" href="' + it[0] + '">' +
        icon(it[1], "nav-ico-sm") + '<span class="nav-txt">' + it[2] + "</span></a>";
    }).join("");
  }
  function dropAccount() {
    try {
      /* الحساب جوه الإعدادات بس. الحجب محصور في عنصر الحساب نفسه —
         ممنوع closest("div") لأنه بيوصل لحاوية الشل ويخفي الصفحة كلها. */
      document.querySelectorAll('.nav a[href*="account.html"], .nav a[href*="logout"], .nav [data-account], .nav .nav-user, .nav .nav-account, .nav .nav-foot').forEach(function (el) {
        var host = el.closest(".nav-user, .nav-account, .nav-foot");
        (host || el).style.display = "none";
      });
    } catch (e) {}
  }
  /* ---------- وضع «شاشات محدودة» ----------
     لو السيرفر رجّع للمستخدم قايمة شاشات (api.my_screens)، القايمة بتتبني منها
     هي بس — مفيش عناصر تانية خالص. ده اللي بيخلي الصلاحيات تتوسّع شاشة شاشة. */
  var SCREEN_NAV = [
    ["weekly-overdue.html", "rep_weekly", "تقرير المتأخرات", "position"],
    ["bank-daily-report.html", "rep_bank", "التقرير اليومي للبنوك", "banks"],
    ["account.html", "account", "الحساب", "settings"]
  ];
  function restrictedItems(screens) {
    var out = [];
    SCREEN_NAV.forEach(function (it) {
      if (screens.indexOf(it[0]) >= 0) out.push(it);
    });
    return out;
  }
  function restrictedMarkup(screens, mobile) {
    var act = here(), items = restrictedItems(screens);
    if (mobile) {
      return items.map(function (it) {
        return '<a class="nav-link' + (act === it[0] ? " is-here" : "") + '" href="' + it[0] + '">' +
          icon(it[3], "nav-ico-sm") + '<span class="nav-txt">' + it[2] + "</span></a>";
      }).join("");
    }
    return items.map(function (it) {
      return '<a class="nav-btn' + (act === it[0] ? " is-here" : "") + '" href="' + it[0] + '">' +
        icon(it[3]) + '<span class="nav-txt">' + it[2] + "</span></a>";
    }).join("");
  }
  function paintRestricted(screens) {
    window.__NAV_RESTRICTED = screens;
    try {
      var nav = document.querySelector(".nav");
      if (nav) { nav.innerHTML = restrictedMarkup(screens, false); nav.setAttribute("data-navsimple", "r"); }
      var box = document.querySelector("#nav-panel .nav-panel-links, .nav-panel-links");
      if (box) { box.innerHTML = restrictedMarkup(screens, true); box.setAttribute("data-navsimple", "r"); }
    } catch (e) {}
  }

  function paint() {
    try {
      if (window.__NAV_RESTRICTED) { paintRestricted(window.__NAV_RESTRICTED); return; }
      dropAccount();
      var nav = document.querySelector(".nav");
      if (nav && nav.querySelectorAll(".nav-btn").length !== NAV_SIMPLE.length) {
        nav.innerHTML = desktopMarkup();
        nav.setAttribute("data-navsimple", "1");
      }
      var box = document.querySelector("#nav-panel .nav-panel-links, .nav-panel-links");
      if (box && box.querySelectorAll(".nav-link").length !== NAV_SIMPLE.length) {
        box.innerHTML = mobileMarkup();
        box.setAttribute("data-navsimple", "1");
      }
    } catch (e) {}
  }
  function hide() {
    var fn = window.rpc || window.call;
    if (typeof fn !== "function") return;
    Promise.resolve(fn("nav_hidden_list")).then(function (l) {
      var set = {};
      (l || []).forEach(function (k) { set[String(k)] = 1; });
      document.querySelectorAll("[data-navkey]").forEach(function (a) {
        var k = a.getAttribute("data-navkey");
        a.classList.toggle("nav-off", !!(set[k] || set["tab:" + k]));
      });
    }).catch(function () {});
  }
  /* كل عنصر في القايمة بيتبني على قسم صلاحيات. اللي ملهوش صلاحية «عرض» على القسم
     بيتشال من القايمة — محدش يدوس على حاجة ويقرأ «غير مصرح». المالك بيشوف كل حاجة. */
  var KEY_SECTION = {
    banks: "banks", cashflow: "cashflow", acct: "ledger", customers: "customers",
    sup_hub: "suppliers", budget: "reports", hr: "hr", fleet: "fleet",
    position: "reports", settings: "users"
  };
  function sectionFilter(perms) {
    document.querySelectorAll("[data-navkey]").forEach(function (a) {
      var k = a.getAttribute("data-navkey");
      var sec = KEY_SECTION[k];
      if (!sec) return;                                  /* لوحة الإدارة والاختصارات دايمًا ظاهرة */
      var ok = !!(perms[sec] && perms[sec].view);
      if (!ok) { a.style.setProperty("display", "none", "important"); a.setAttribute("data-nav-blocked", "1"); }
    });
  }
  function permFilter() {
    var fn = window.rpc || window.call;
    if (typeof fn !== "function") return;
    Promise.resolve(fn("me_permissions")).then(function (p) {
      if (!p || p.is_owner || !p.permissions) return;
      var perms = p.permissions;
      return Promise.resolve(fn("my_screens")).then(function (screens) {
        if (screens && screens.length) { paintRestricted(screens); return; }
        sectionFilter(perms);
      }).catch(function () { sectionFilter(perms); });
    }).catch(function () {});
  }
  function apply() { paint(); setTimeout(paint, 400); setTimeout(paint, 1200); setTimeout(hide, 1400); setTimeout(paint, 2000); setTimeout(permFilter, 900); setTimeout(permFilter, 2100); }
  window.navSimpleApply = apply;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("#nav-toggle, .nav-open, [data-nav-open]")) setTimeout(apply, 60);
  }, true);
})();

/* على صفحات الـhub: اسم القسم مرة واحدة بس (في البانر) — نشيل شارة السايدبار المكررة */
(function () {
  function hideDup() {
    try {
      if (!document.body || !document.body.classList.contains("hub-page")) return;
      document.querySelectorAll(".nav-current").forEach(function (n) {
        n.style.setProperty("display", "none", "important");
      });
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hideDup);
  hideDup();
  setTimeout(hideDup, 400); setTimeout(hideDup, 1500);
})();
