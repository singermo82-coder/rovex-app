/* عائلات الأيقونات الأربع — أشكال مرسومة لكل ثيم على حدة، مش نفس المسار بسُمك مختلف */
(function () {
  "use strict";
  var FAMILY = { odoo: "orig", fiori: "slate", saas: "nova", minimal: "pure" };

  /* كل عائلة ليها سمات الـ svg الخاصة بيها + مساراتها المرسومة */
  var SPEC = {
    orig:  { sw: 2,   cap: "round", join: "round",  fill: "none" },
    slate: { sw: 1.5, cap: "square", join: "miter", fill: "none" },
    nova:  { sw: 2,   cap: "round", join: "round",  fill: "none" },
    pure:  { sw: 1,   cap: "square", join: "miter", fill: "none" }
  };

  var P = {
    /* ---------- لوحة الإدارة ---------- */
    dash: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><rect x="6.8" y="6.8" width="4.6" height="4.6" rx="1.4" fill="currentColor"/><rect x="12.6" y="6.8" width="4.6" height="4.6" rx="1.4" fill="currentColor"/><rect x="6.8" y="12.6" width="4.6" height="4.6" rx="1.4" fill="currentColor"/><rect x="12.6" y="12.6" width="4.6" height="4.6" rx="1.4" fill="currentColor"/>',
      slate: '<path d="M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7zM3.5 13.5h7v7h-7zM13.5 13.5h7v7h-7z"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><rect x="7.2" y="7.2" width="3.8" height="3.8" rx="1.6"/><rect x="13" y="7.2" width="3.8" height="3.8" rx="1.6"/><rect x="7.2" y="13" width="3.8" height="3.8" rx="1.6"/><rect x="13" y="13" width="3.8" height="3.8" rx="1.6"/>',
      pure:  '<path d="M3.5 3.5h7.2v7.2H3.5zM13.3 3.5h7.2v7.2h-7.2zM3.5 13.3h7.2v7.2H3.5zM13.3 13.3h7.2v7.2h-7.2z"/>'
    },
    /* ---------- الموقف المالي ---------- */
    position: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M7 15.5v-3M11 15.5v-6.5M15 15.5v-4.5M19 15.5v-8" stroke-width="2.4"/>',
      slate: '<path d="M4 20V4M4 20h16M7.5 20v-6M12 20v-10M16.5 20v-3.5M21 20V6"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M7.6 15.6v-3.2M11.2 15.6v-6.4M14.8 15.6v-4.6M18 15.6v-8"/>',
      pure:  '<path d="M4 20V4M4 20h16.5M7.6 20v-6.4M12 20v-10M16.4 20v-3.6M20.8 20V6.2"/>'
    },
    /* ---------- البنوك والخزينة ---------- */
    banks: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M12 6.5 18 10H6z" fill="currentColor" stroke-width="0"/><path d="M7.5 11.5v5M10.5 11.5v5M13.5 11.5v5M16.5 11.5v5M6 18.5h12"/>',
      slate: '<path d="M3 9.5 12 4l9 5.5M4.5 20h15M6.5 11v7M10.2 11v7M13.8 11v7M17.5 11v7"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M12 6.2 17.4 9.6H6.6z" fill="currentColor" stroke-width="0"/><path d="M8.2 11.4v5.2M11.2 11.4v5.2M14.8 11.4v5.2M17.8 11.4v5.2M7 17.9h10"/>',
      pure:  '<path d="M3.2 9.4 12 4l8.8 5.4M4.6 20h14.8M6.6 11.2v6.8M10.4 11.2v6.8M13.6 11.2v6.8M17.4 11.2v6.8"/>'
    },
    /* ---------- التدفق النقدي ---------- */
    cashflow: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M7 9h9l-2.6-2.6M17 15H8l2.6 2.6" stroke-width="2.2"/>',
      slate: '<path d="M3.5 8.5h16M16 5l3.5 3.5L16 12M20.5 15.5h-16M8 12l-3.5 3.5L8 19"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M7.4 9.2h9.2l-2.4-2.4M16.6 14.8H7.4l2.4 2.4"/>',
      pure:  '<path d="M3.4 8.6h16.2M16.4 5.2l3.4 3.4-3.4 3.4M20.6 15.4H4.4M7.6 12l-3.4 3.4 3.4 3.4"/>'
    },
    /* ---------- الحسابات العامة ---------- */
    acct: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><rect x="6.6" y="7" width="10.8" height="10" rx="1.8" stroke-width="1.8"/><path d="M6.6 10.6h10.8M10 7v10"/>',
      slate: '<path d="M4 4h16v16H4zM4 9.5h16M4 15h16M9.5 4v16"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><rect x="7" y="7.4" width="10" height="9.2" rx="2.4"/><path d="M7 10.8h10M11 7.4v9.2"/>',
      pure:  '<path d="M4 4.2h16v15.6H4zM4 9.4h16M4 14.6h16M9.6 4.2v15.6"/>'
    },
    /* ---------- العملاء ---------- */
    customers: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><circle cx="9.4" cy="9.6" r="2.6" fill="currentColor" stroke-width="0"/><circle cx="15.4" cy="10.4" r="2" fill="currentColor" stroke-width="0" fill-opacity=".6"/><path d="M5.6 17c.6-2.6 2.2-3.8 3.9-3.8s3.3 1.2 3.9 3.8M14 13.6c1.9 0 3.4 1 3.9 3.4"/>',
      slate: '<path d="M3.5 6.5h17v13h-17zM8.6 6.5c0-1.9 1.3-3.2 3.4-3.2s3.4 1.3 3.4 3.2M8 12.5h8M8 16h5"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><circle cx="10" cy="9.6" r="2.4" fill="currentColor" stroke-width="0"/><circle cx="15.6" cy="10.4" r="1.8" fill="currentColor" stroke-width="0" fill-opacity=".65"/><path d="M6.4 17c.6-2.4 2-3.6 3.6-3.6s3 1.2 3.6 3.6M14.4 13.8c1.7 0 3.1 1 3.6 3.2"/>',
      pure:  '<path d="M3.4 6.4h17.2v13.2H3.4zM8.4 6.4c0-1.9 1.4-3.2 3.6-3.2s3.6 1.3 3.6 3.2M8.2 12.4h7.6M8.2 15.8h4.8"/>'
    },
    /* ---------- الموردين ---------- */
    sup_hub: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M6.5 16.5V9.4l3.4 3 2.1-3.6 2.1 3.6 3.4-3v7.1" stroke-width="2"/><circle cx="12" cy="7" r="1.5" fill="currentColor" stroke-width="0"/>',
      slate: '<path d="M4 20V8l4 3.6 4-5.6 4 5.6L20 8v12M4 20h16"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M6.8 16.4V9.6l3.2 2.8 2-3.4 2 3.4 3.2-2.8v6.8"/><circle cx="12" cy="6.6" r="1.3" fill="currentColor" stroke-width="0"/>',
      pure:  '<path d="M4.2 19.8V8.2l3.8 3.4L12 6l4 5.6 3.8-3.4v11.6M4.2 19.8h15.6"/>'
    },
    /* ---------- الموازنة ---------- */
    budget: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="12" r="5.6" stroke-width="2"/><path d="M12 9v6M10.4 10.4h2.4a1.3 1.3 0 0 1 0 2.6h-2.4M10.4 13h2.8" stroke-width="1.6"/>',
      slate: '<path d="M4 4h16v16H4zM4 8.5h16M8 12.5h3M8 16h6M14.5 11.5v5"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><circle cx="12" cy="12" r="5.2"/><path d="M12 9.2v5.6M10.6 10.4h2.2a1.2 1.2 0 0 1 0 2.4h-2.2M10.6 12.8h2.6"/>',
      pure:  '<path d="M4.2 4.2h15.6v15.6H4.2zM4.2 8.6h15.6M8.2 12.6h3M8.2 16h6.2M14.6 11.4v5.2"/>'
    },
    /* ---------- الموارد البشرية ---------- */
    hr: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="9.4" r="2.8" fill="currentColor" stroke-width="0"/><path d="M6.8 17.4c.5-3 2.7-4.4 5.2-4.4s4.7 1.4 5.2 4.4" stroke-width="2"/>',
      slate: '<path d="M3.5 4h17v16h-17zM8 20v-5h8v5M8 9h3M13.5 9H17M8 12.5h3"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><circle cx="12" cy="9.6" r="2.6" fill="currentColor" stroke-width="0"/><path d="M7.2 17.2c.5-2.8 2.5-4.2 4.8-4.2s4.3 1.4 4.8 4.2"/>',
      pure:  '<path d="M3.6 4.2h16.8v15.6H3.6zM8.2 19.8v-4.8h7.6v4.8M8.2 9.2h3M13.6 9.2h2.6M8.2 12.4h3"/>'
    },
    /* ---------- الأسطول ---------- */
    fleet: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M6 14.5V11l1.6-3.2h6.8L16 11v3.5z" fill="currentColor" stroke-width="0" fill-opacity=".85"/><circle cx="8.4" cy="16.4" r="1.5" fill="currentColor" stroke-width="0"/><circle cx="14.6" cy="16.4" r="1.5" fill="currentColor" stroke-width="0"/>',
      slate: '<path d="M3.5 16.5V11h9l3 3h4.5v2.5M3.5 16.5h17M6.5 11V7.5h6V11M6 19.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM18 19.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M6.6 14.6v-3.2l1.4-2.8h6.2l1.4 2.8v3.2z" fill="currentColor" stroke-width="0" fill-opacity=".85"/><circle cx="8.8" cy="16.2" r="1.3" fill="currentColor" stroke-width="0"/><circle cx="14.4" cy="16.2" r="1.3" fill="currentColor" stroke-width="0"/>',
      pure:  '<path d="M3.6 16.4v-5.2h8.8l3 3h4.8v2.2M3.6 16.4h16.6M6.6 11.2V7.6h6v3.6M6 19.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM18 19.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"/>'
    },
    /* ---------- اختصارات ---------- */
    shortcuts: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><path d="M12 6.4l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="currentColor" stroke-width="0"/>',
      slate: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9L3.5 9.7l5.9-.8z"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><path d="M12 6.8l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="currentColor" stroke-width="0"/>',
      pure:  '<path d="M12 3.4l2.7 5.6 6 .9-4.4 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.3 9.9l6-.9z"/>'
    },
    /* ---------- الإعدادات ---------- */
    settings: {
      orig:  '<rect x="3" y="3" width="18" height="18" rx="5.5" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="12" r="2.7" fill="currentColor" stroke-width="0"/><path d="M12 6.4v1.6M12 16v1.6M6.4 12h1.6M16 12h1.6M7.9 7.9l1.1 1.1M15 15l1.1 1.1M16.1 7.9L15 9M9 15l-1.1 1.1" stroke-width="2"/>',
      slate: '<path d="M4 6.5h16M4 12h16M4 17.5h16M8.5 4v5M15.5 9.5v5M8.5 15v5"/>',
      nova:  '<circle cx="12" cy="12" r="9.4" fill="currentColor" fill-opacity=".17"/><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke-width="0"/><path d="M12 6.8v1.4M12 15.8v1.4M6.8 12h1.4M15.8 12h1.4M8.4 8.4l1 1M14.6 14.6l1 1M15.6 8.4l-1 1M9.4 14.6l-1 1"/>',
      pure:  '<path d="M4.2 6.6h15.6M4.2 12h15.6M4.2 17.4h15.6M8.6 4.2v4.8M15.4 9.6v4.8M8.6 14.4v5.4"/>'
    }
  };

  var ALIAS = {
    bank: "banks", banknote: "banks", money: "banks", moneybag: "banks", coin: "banks",
    cheque: "budget", chequecheck: "budget", receipt: "budget", docchart: "budget", scale: "budget",
    table: "acct", columns: "acct", book: "acct", paper: "acct", form: "acct", tree: "acct", flow: "acct",
    users: "customers", user: "customers", userplus: "customers", idcard: "customers", addressbook: "customers",
    truck: "sup_hub", building: "sup_hub", box: "sup_hub", upload: "sup_hub", download: "sup_hub",
    gear: "settings", sliders: "settings", lock: "settings", door: "settings", broom: "settings",
    clock: "position", hourglass: "position", gauge: "position", target: "position", bars: "position", week: "position",
    caldot: "position", calarrow: "position", calcheck: "position", calalert: "position", calclock: "position",
    star: "shortcuts", grid: "dash", layout: "dash", bell: "customers", network: "sup_hub",
    pencil: "acct", plus: "dash", swap: "cashflow", checkdoc: "budget"
  };

  function family() {
    var s = (document.documentElement.getAttribute("data-style") || "odoo");
    return FAMILY[s] || "orig";
  }

  function svgFor(name, size, cls) {
    var fam = family();
    var spec = SPEC[fam];
    var key = P[name] ? name : (ALIAS[name] || "dash");
    var body = P[key][fam];
    var sz = size || 20;
    return '<svg class="nav-ico ' + (cls || "") + ' ico-' + fam + '" data-ico="' + key + '" viewBox="0 0 24 24" ' +
      'width="' + sz + '" height="' + sz + '" fill="' + spec.fill + '" stroke="currentColor" ' +
      'stroke-width="' + spec.sw + '" stroke-linecap="' + spec.cap + '" stroke-linejoin="' + spec.join + '" ' +
      'aria-hidden="true">' + body + "</svg>";
  }

  window.roxIcon = svgFor;

  /* استبدال الدالتين الأصليتين */
  var oldNav = window.navIcon;
  window.navIcon = function (key, cls) { return svgFor(key, 20, cls); };
  if (!oldNav) { window.navIcon = function (k, c) { return svgFor(k, 20, c); }; }

  var oldHb = window.hbIcon;
  window.hbIcon = function (name, size) { return svgFor(name, size || 24, "hb-svg"); };
  if (!oldHb) { window.hbIcon = function (n, s) { return svgFor(n, s || 24, "hb-svg"); }; }

  /* إعادة رسم الأيقونات الموجودة على الشاشة عند تغيير الثيم — من غير أي re-render للصفحة */
  function repaint() {
    var nodes = document.querySelectorAll("svg[data-ico]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute("data-ico");
      var sz = parseInt(el.getAttribute("width"), 10) || 20;
      var cls = (el.getAttribute("class") || "").split(/\s+/).filter(function (c) {
        return c && c !== "nav-ico" && !/^ico-(orig|slate|nova|pure)$/.test(c);
      }).join(" ");
      var wrap = document.createElement("div");
      wrap.innerHTML = svgFor(key, sz, cls);
      var nu = wrap.firstChild;
      if (nu && el.parentNode) el.parentNode.replaceChild(nu, el);
    }
  }
  window.roxRepaintIcons = repaint;

  try {
    new MutationObserver(function () { repaint(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ["data-style"] });
  } catch (e) {}
})();
