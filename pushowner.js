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
    /* العامل المسؤول عن الإشعارات لازم يكون push-sw.js — ده اللي بيعرض
       لوجو مصنع نصار والأيقونة الصغيرة. لو الجهاز عليه عامل قديم (sw.js)
       أو مفيش عامل خالص، بنسجّل الصح. */
    var ensureWorker = function () {
      return navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.active && String(reg.active.scriptURL || "").indexOf("push-sw.js") >= 0) return reg;
        return navigator.serviceWorker.register("push-sw.js").catch(function () { return reg || null; });
      }).catch(function () { return null; });
    };
    var owner = localStorage.getItem("rovex_push_owner");
    if (!owner || owner === mine) {
      ensureWorker().then(function (reg) {
        if (!reg) return null;
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub) { try { localStorage.setItem("rovex_push_owner", mine); } catch (e) {} refreshTopics(sub); }
        });
      }).catch(function () {});
      return;
    }
    var b64url = function (buf) {
      if (!buf) return "";
      var bytes = new Uint8Array(buf), s = "";
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };
    /* تحديث توبيكات الاشتراك بصمت لو الكتالوج زاد أنواع جديدة — من غير ما
       المستخدم يدوس حاجة. مرة كل ٦ ساعات على الأكثر. */
    var refreshTopics = function (sub) {
      try {
        if (typeof rpc !== "function") return;
        var last = Number(localStorage.getItem("rovex_push_topics_at") || 0);
        var stale = Date.now() - last >= 6 * 3600 * 1000;
        rpc("notify_types_list", {}).then(function (list) {
          var keys = (list || []).map(function (x) { return x && x.type_key; }).filter(Boolean);
          if (!keys.length) return null;
          /* نفس السبب: توبيكات التحصيل والتنبيهات بتمشي بالاسم القديم على السيرفر */
          if (keys.indexOf("collection") < 0) keys.push("collection");
          if (keys.indexOf("report_alert") < 0) keys.push("report_alert");
          var sig = keys.join("|");
          if (!stale && localStorage.getItem("rovex_push_topics_sig") === sig) return null;
          return rpc("push_subscribe", {
            p_endpoint: sub.endpoint,
            p_p256dh: b64url(sub.getKey("p256dh")),
            p_auth: b64url(sub.getKey("auth")),
            p_device_label: (navigator.platform || "device"),
            p_user_agent: navigator.userAgent,
            p_topics: keys
          }).then(function () {
            localStorage.setItem("rovex_push_topics_at", String(Date.now()));
            try { localStorage.setItem("rovex_push_topics_sig", keys.join("|")); } catch (e) {}
          });
        }).catch(function () {});
      } catch (e) {}
    };
    ensureWorker().then(function (reg) {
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
