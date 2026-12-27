/* ملكية اشتراك الإشعارات على الجهاز.
   اشتراك واحد لكل جهاز، مربوط بالحساب اللي فعّله. لو حساب تاني فتح البرنامج
   على نفس الجهاز، بنفصل اشتراك الحساب القديم فورًا (خدمة الدفع بتلغي الصف
   القديم أول ما تلاقيه ميت)، وبنطلب من الحساب الجديد يفعّل من جديد — عشان
   حد مايشوفش إشعارات حد تاني. */
(function () {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    var raw = localStorage.getItem("nizam_session");
    var s = raw ? JSON.parse(raw) : null;
    if (!s || !s.token) return;
    var mine = null;
    try {
      var payload = JSON.parse(atob(String(s.token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      mine = payload && payload.sub ? String(payload.sub) : null;
    } catch (e) {}
    if (!mine) return;
    var owner = localStorage.getItem("rovex_push_owner");
    if (!owner || owner === mine) return;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return null;
      return reg.pushManager.getSubscription().then(function (sub) {
        if (!sub) return null;
        return sub.unsubscribe().then(function () {
          try { localStorage.removeItem("rovex_push_owner"); } catch (e) {}
          try { localStorage.setItem("rovex_push_needs_enable", "1"); } catch (e) {}
        });
      });
    }).catch(function () {});
  } catch (e) {}
})();
