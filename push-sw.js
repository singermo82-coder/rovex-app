/* ROVEX — عامل الإشعارات (push فقط، مفيش كاش ومفيش تحكم في الشبكة).
   شغله الوحيد: يستقبل الإشعار من السيرفر ويعرضه بلوجو مصنع نصار،
   ولما محمد يدوس عليه يفتح الشاشة اللي تخص الحركة — في نفس التاب لو مفتوح. */
const BASE = self.location.origin + "/rovex-app/";
/* مسارات مطلقة + رقم إصدار: الكاش بتاع المتصفح بيمسك الأيقونة القديمة */
const LOGO_192 = BASE + "icons/nassar-192.png?v=2";
const LOGO_512 = BASE + "icons/nassar-512.png?v=2";
const BADGE   = BASE + "icons/nassar-badge.png?v=2";

self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

/* نص الإشعار: اللي جاي من السيرفر، ولو ناقص بنكمّل بكلام مفهوم */
function pick(d, k) { return d && d[k] != null && String(d[k]).trim() !== "" ? String(d[k]).trim() : ""; }

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (e) { try { d = { body: event.data.text() }; } catch (e2) { d = {}; } }

  const p = d.payload || {};
  const title = pick(d, "title") || "مصانع نصار";
  const body = pick(d, "body") || "فيه حركة جديدة على البرنامج";
  const url = pick(d, "url") || "notifications.html";
  const topic = pick(d, "topic") || "generic";
  const key = p.collection_id || p.id || p.check_id || "";

  event.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: LOGO_192,
    badge: BADGE,
    image: LOGO_512,
    dir: "rtl",
    lang: "ar",
    timestamp: Date.now(),
    tag: topic + (key ? ":" + key : ""),
    data: { url: url, topic: topic, payload: p, at: Date.now() }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || "notifications.html";
  const target = new URL(raw, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.split("#")[0] === target.split("#")[0] && "focus" in w) return w.focus();
    }
    for (const w of wins) {
      if ("navigate" in w) { try { await w.navigate(target); return w.focus(); } catch (e) {} }
    }
    return clients.openWindow ? clients.openWindow(target) : null;
  })());
});
