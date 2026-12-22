/* اسم الشركة من الـtenant — نسخة واحدة لكل الصفحات.
   أي عنصر معلّم بـdata-company بيتعبّى من rpc("me").tenant_name،
   وطول ما الاسم لسه مجاش بيعرض "…" باهتة بدل ما يبان فاضي. */
(function () {
  var NAME = "";
  var st = document.createElement("style");
  st.textContent = "[data-company].is-pending{opacity:.45}";
  document.head.appendChild(st);

  function paint() {
    var els = document.querySelectorAll("[data-company]");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (NAME) {
        if (e.textContent !== NAME) e.textContent = NAME;
        if (e.classList.contains("is-pending")) e.classList.remove("is-pending");
      } else if (!e.textContent.trim()) {
        e.textContent = "…";
        e.classList.add("is-pending");
      }
    }
  }

  function boot() {
    paint();
    if (typeof rpc === "function") {
      try {
        rpc("me", {}).then(function (m) {
          window.__me = m || window.__me;
          NAME = (window.__me && window.__me.tenant_name) || "";
          paint();
        }).catch(function () { paint(); });
      } catch (e) { paint(); }
    }
    try {
      new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
