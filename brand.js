/* علامة الشركة على الشاشة: الاسم واللوجو واللون من الداتابيز لكل شركة على حدة.
   مفيش أي fallback لعلامة شركة تانية — لو الشركة مالها لوجو، بنسيب اللوجو الافتراضي
   وبنكتب اسمها هي، ومش بنحط لوجو حد تاني. */
(function () {
  var API = window.NIZAM || {};
  function token() {
    try { var s = JSON.parse(localStorage.getItem("nizam_session") || "null"); return s && s.token; } catch (e) { return null; }
  }
  function call() {
    var t = token();
    if (!t || !API.url) return Promise.resolve(null);
    return fetch(API.url + "/rest/v1/rpc/branding_get", {
      method: "POST",
      headers: { "apikey": API.anonKey, "Authorization": "Bearer " + t, "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function setMeta(name, val) {
    var m = document.querySelector('meta[name="' + name + '"]');
    if (!m) { m = document.createElement("meta"); m.setAttribute("name", name); document.head.appendChild(m); }
    m.setAttribute("content", val);
  }
  function swapName(str, shortName) {
    return String(str).replace(/ROVEX ERP/g, shortName).replace(/ROVEX/g, shortName);
  }
  function manifestBlob(b) {
    var m = {
      name: b.display_name, short_name: b.short_name, lang: "ar", dir: "rtl",
      start_url: location.pathname.replace(/[^/]*$/, ""), scope: location.pathname.replace(/[^/]*$/, ""),
      display: "standalone", background_color: "#f4f6f9", theme_color: b.color_primary || "#0f8b7a",
      icons: []
    };
    if (b.logo_192) m.icons.push({ src: b.logo_192, sizes: "192x192", type: "image/png", purpose: "any" });
    if (b.logo_512) m.icons.push({ src: b.logo_512, sizes: "512x512", type: "image/png", purpose: "any" });
    if (b.badge) m.icons.push({ src: b.badge, sizes: "96x96", type: "image/png", purpose: "maskable" });
    if (!m.icons.length) return null;
    return URL.createObjectURL(new Blob([JSON.stringify(m)], { type: "application/manifest+json" }));
  }
  function apply(b) {
    if (!b || !b.ok) return;
    var short = b.short_name || b.display_name;
    window.__BRAND = b;
    document.title = swapName(document.title, short);
    setMeta("apple-mobile-web-app-title", short);
    setMeta("application-name", short);
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc && b.color_primary) tc.setAttribute("content", b.color_primary);
    if (b.color_primary) document.documentElement.style.setProperty("--rx-brand", b.color_primary);

    var words = document.querySelectorAll(".wordmark");
    for (var i = 0; i < words.length; i++) words[i].textContent = short;

    if (b.logo_192) {
      var marks = document.querySelectorAll(".brand-mark img, .nav-panel-head img");
      for (var j = 0; j < marks.length; j++) {
        marks[j].src = b.logo_192;
        marks[j].alt = b.display_name || "";
        marks[j].style.objectFit = "contain";
      }
    }
    var link = document.querySelector('link[rel="manifest"]');
    var url = manifestBlob(b);
    if (link && url) link.href = url;
  }
  function run() { call().then(apply); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
  /* الشريط الجانبي بيتركّب بعد القراءة، فبنعيد التطبيق مرة كمان بعد ثانية */
  setTimeout(run, 1200);
})();
