/* ROVEX shell worker.
   القاعدة: الصفحة والملفات تُخدَم من الكاش فورًا وتُحدَّث في الخلفية (stale-while-revalidate).
   كل نسخة كاش مربوطة برقم بناء؛ بناء جديد = كاش جديد، والقديم يُمسح عند التنشيط.
   لا يُخزَّن أي رقم: كل ما يأتي من قاعدة البيانات يمرّ إلى الشبكة دائمًا.
   إضافة هذه النسخة: استقبال Web Push وعرض الإشعار والانتقال للصفحة الصح عند الضغط. */
const BUILD = "112234";
const SHELL_CACHE = "rovex-v2-" + BUILD;
const META_CACHE = "rovex-v2-meta-" + BUILD;
const PRECACHE = [
  "styles.css", "banks.css",
  "b-core.js", "b-full.js", "b-acct.js", "b-api.js", "b-dash.js", "backup.js", "i18n.js",
  "assistant-intent.js", "assistant-tests.js", "tenant-name.js"
];

self.addEventListener("message",function(e){if(e.data&&e.data.type==="SKIP_WAITING")self.skipWaiting();});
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
    /* المسح محصور في كاش ROVEX بس: نفس الـorigin فيه تطبيقات تانية،
       وممنوع إن تنشيط الـworker يمسح كاش حد تاني. */
    await Promise.all(
      keys.filter((k) => k.indexOf("rovex-") === 0 && k !== SHELL_CACHE && k !== META_CACHE)
          .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

function isData(url) {
  // لا شيء من قاعدة البيانات يدخل الكاش: لا Supabase ولا أي أصل خارج موقعنا.
  return url.origin !== self.location.origin || /\/rest\/|\/auth\/|\/rpc\//.test(url.pathname);
}

/* الصفحات (HTML) مش بتتخزن خالص: أي نسخة قديمة من صفحة = شريط/كود قديم
   بيفضل ظاهر للمستخدم بعد ما يتشال من الكود. الصفحة دائمًا من الشبكة،
   ولو مفيش شبكة بنستخدم آخر نسخة محفوظة (لو موجودة) وإلا رسالة عدم اتصال. */
function cacheable(url) {
  if (/\.html$/i.test(url.pathname) || url.pathname.endsWith("/")) return false;
  return /\.(js|css|png|jpg|jpeg|webp|svg|woff2?|ttf|json|webmanifest)$/i.test(url.pathname);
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
    /* الشبكة أولًا: الملف يُجلب ويُخزَّن ثم يُخدَم، فإن انقطعت الشبكة يُخدَم آخر نسخة.
       السبب: مع «الكاش أولًا» يرى المستخدم نسخة النشر السابقة مرة كاملة بعد كل نشر،
       ولو كان النشر إصلاحًا فهو لا يراه ويظن أن الإصلاح لم يحدث. */
    try {
      /* الصفحات (HTML) بتتطلب دائمًا من الشبكة بلا كاش HTTP: GitHub Pages بيرسل
         max-age=600 على الصفحات، فبدون reload ممكن ترجع صفحة عمرها ١٠ دقايق
         وفيها رقم بناء قديم في وسم السكربت. */
      const isHtml = req.mode === "navigate" || /\.html$/i.test(url.pathname) || url.pathname.endsWith("/");
      const res = await fetch(new Request(req.url, { cache: isHtml ? "reload" : "no-cache", credentials: "same-origin" }));
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    } catch (e) {
      const hit = await cache.match(key);
      return hit || new Response("غير متاح دون اتصال.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  })());
});

/* ---------------- Web Push ----------------
   الإشعار يوصل والبرنامج مقفول: الخدمة هي اللي تصحّي العامل ده.
   الحمولة من قاعدة البيانات: { topic, title, body, url, payload }.
   url هو صفحة حقيقية (مثال: /collections.html أو /weekly-overdue.html?week=2026-12-19)
   وليس الصفحة الرئيسية، لأن الضغط لازم يفتح التقرير نفسه. */

function pushPayload(event) {
  if (!event.data) return {};
  try { return event.data.json() || {}; } catch (e) { /* ليست JSON */ }
  try { return { body: event.data.text() }; } catch (e) { return {}; }
}

function absoluteUrl(raw) {
  const v = String(raw || "/").trim() || "/";
  const withSlash = v.charAt(0) === "/" ? v : "/" + v;
  try { return new URL(withSlash, self.location.origin).href; } catch (e) { return self.location.origin + "/"; }
}

self.addEventListener("push", (event) => {
  const d = pushPayload(event);
  const title = d.title || "ROVEX";
  const options = {
    body: d.body || "",
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: d.topic || "rovex",
    dir: "rtl",
    lang: "ar",
    data: { url: absoluteUrl(d.url), topic: d.topic || "", payload: d.payload || {} }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = absoluteUrl(data.url);
  const targetPath = (() => { try { return new URL(target).pathname; } catch (e) { return "/"; } })();

  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // ١) نفس الصفحة مفتوحة: ركّز عليها وحدّثها للمسار المطلوب (بما فيه البارامترات)
    for (const c of all) {
      try {
        const u = new URL(c.url);
        if (u.origin !== self.location.origin) continue;
        if (u.pathname === targetPath) {
          await c.focus();
          if (c.navigate && c.url !== target) { try { await c.navigate(target); } catch (e) {} }
          return;
        }
      } catch (e) { /* عميل غير صالح */ }
    }
    // ٢) أي نافذة مفتوحة من البرنامج: نفس النافذة تنتقل للصفحة المطلوبة
    for (const c of all) {
      try {
        const u = new URL(c.url);
        if (u.origin !== self.location.origin) continue;
        await c.focus();
        if (c.navigate) { try { await c.navigate(target); return; } catch (e) { /* أكمل */ } }
      } catch (e) { /* أكمل */ }
    }
    // ٣) مفيش نافذة: افتح واحدة
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
