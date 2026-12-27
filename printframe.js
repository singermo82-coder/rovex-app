/* ROVEX_PRINT — الطباعة والـ PDF من غير تاب جديد.
   بنحمّل صفحة الطباعة في iframe مخفي (بره حدود الشاشة، مش display:none عشان
   المتصفح ميطبعش ورقة فاضية)، بنستنى لحد ما الورقة تجهز، بننادي print جواها،
   وبعد ما الطباعة تخلص بنشيلها. أي لينك أو زرار عليه data-printframe بيتعامل
   معاه كده تلقائيًا — نفس التاب، مفيش تبويب زيادة. */
(function () {
  if (window.ROVEX_PRINT) return;

  function printUrl(url, onDone) {
    if (!url) return;
    const fr = document.createElement("iframe");
    fr.setAttribute("aria-hidden", "true");
    fr.setAttribute("tabindex", "-1");
    fr.style.cssText =
      "position:fixed;right:0;bottom:0;width:1024px;height:1400px;opacity:0;" +
      "pointer-events:none;border:0;z-index:-1;overflow:hidden";
    let gone = false;
    const cleanup = () => {
      if (gone) return;
      gone = true;
      try { fr.remove(); } catch (e) {}
      if (typeof onDone === "function") { try { onDone(); } catch (e) {} }
    };
    fr.addEventListener("load", () => {
      let tries = 0;
      const tick = () => {
        tries++;
        let doc = null;
        try { doc = fr.contentDocument; } catch (e) {}
        const ready = doc && doc.body &&
          (doc.body.classList.contains("print-ready") || doc.querySelector(".print-doc, .print-page"));
        if (ready) {
          setTimeout(() => {
            try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {}
          }, 250);
          return;
        }
        if (tries > 75) { /* ١٥ ثانية وبعدها نشيلها بدل ما تفضل معلقة */ cleanup(); return; }
        setTimeout(tick, 200);
      };
      tick();
    });
    document.body.appendChild(fr);
    try { fr.contentWindow.addEventListener("afterprint", cleanup); } catch (e) {}
    fr.src = url;
    setTimeout(cleanup, 90000);
  }

  window.ROVEX_PRINT = { open: printUrl };

  /* أي لينك عليه data-printframe بيتطبع من هنا بدل ما يفتح تاب */
  document.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest("[data-printframe]") : null;
    if (!a) return;
    const url = a.getAttribute("href") || a.getAttribute("data-printframe");
    if (!url) return;
    e.preventDefault();
    printUrl(url);
  }, true);
})();
