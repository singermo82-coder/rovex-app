/* علامة الشركة — مزوّد بيانات فقط.
   قاعدة محمد (٢٧/١٢): أيقونة التطبيق واسمه على شاشة الموبايل = ROVEX.
   الإشعار فقط هو اللي بياخد لوجو الشركة صاحبة الإشعار واسمها.
   فالملف ده مش بيغيّر عنوان ولا لوجو ولا مانيفست — بيقرأ العلامة ويحطها في
   window.__BRAND عشان الإشعارات وورق الطباعة يستخدموها. */
(function () {
  var API = window.NIZAM || {};
  function token() {
    try { var s = JSON.parse(localStorage.getItem("nizam_session") || "null"); return s && s.token; } catch (e) { return null; }
  }
  var t = token();
  if (!t || !API.url) return;
  fetch(API.url + "/rest/v1/rpc/branding_get", {
    method: "POST",
    headers: { "apikey": API.anonKey, "Authorization": "Bearer " + t, "Content-Type": "application/json" },
    body: "{}"
  }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (b) { if (b && b.ok) window.__BRAND = b; })
    .catch(function () {});
})();
