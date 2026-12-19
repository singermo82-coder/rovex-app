/* ROVEX shell worker.
   القاعدة: الصفحة والملفات تُخدَم من الكاش فورًا وتُحدَّث في الخلفية (stale-while-revalidate).
   كل نسخة كاش مربوطة برقم بناء؛ بناء جديد = كاش جديد، والقديم يُمسح عند التنشيط.
   لا يُخزَّن أي رقم: كل ما يأتي من قاعدة البيانات يمرّ إلى الشبكة دائمًا. */
const BUILD = "101310";
const SHELL_CACHE = "rovex-shell-" + BUILD;
const META_CACHE = "rovex-meta-" + BUILD;
const PRECACHE = [
  "styles.css", "banks.css",
  "b-core.js", "b-full.js", "b-acct.js", "b-api.js", "b-dash.js", "backup.js", "i18n.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    await Promise.allSettled(PRECACHE.map((u) => c.add(new Request(u, { cache: "reload" }))));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== META_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isData(url) {
  // لا شيء من قاعدة البيانات يدخل الكاش: لا Supabase ولا أي أصل خارج موقعنا.
  return url.origin !== self.location.origin || /\/rest\/|\/auth\/|\/rpc\//.test(url.pathname);
}

function cacheable(url) {
  return /\.(html|js|css|png|jpg|jpeg|webp|svg|woff2?|ttf|json|webmanifest)$/i.test(url.pathname) ||
         url.pathname.endsWith("/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isData(url)) return;                    // شبكة مباشرة، بلا كاش
  if (!cacheable(url)) return;

  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    /* مفتاح واحد لكل ملف بلا بارامترات: التحديث يستبدل نفس المدخل،
       وإلا بقي الإصدار القديم في الكاش إلى الأبد لأن ignoreSearch يجده دائمًا. */
    const key = new Request(url.origin + url.pathname, { method: "GET" });
    const hit = await cache.match(key);
    /* لا تثق بكاش المتصفح: اطلب من الشبكة نسخة مُعاد التحقق منها،
       وإلا بقي الملف القديم يُنسخ فوق نفسه كل مرة. */
    const network = fetch(new Request(req.url, { cache: "no-cache", credentials: "same-origin" })).then((res) => {
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { event.waitUntil(network); return hit; }   // من الكاش فورًا، والتحديث في الخلفية
    const res = await network;
    return res || new Response("غير متاح دون اتصال.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  })());
});
