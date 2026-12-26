/* ROVEX — العامل (service worker) اتشال بقرار محمد.
   الملف سايبه موجود بالاسم ده بس عشان أي جهاز فيه نسخة قديمة مسجّلة
   تلاقي عامل جديد ياخد مكانه، ويمسح نفسه ويمسح كل كاش ROVEX القديم.
   بعد كده مفيش كاش صفحات ولا نسخة قديمة ولا شريط تحديث: كل حاجة من الشبكة. */
const BUILD = "132852";
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(function (k) { return k.indexOf("rovex-") === 0; })
        .map(function (k) { return caches.delete(k); }));
    } catch (err) {}
    try { await self.registration.unregister(); } catch (err) {}
  })());
});
