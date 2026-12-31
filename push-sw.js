/* ROVEX — عامل الإشعارات (push فقط، مفيش كاش ومفيش تحكم في الشبكة).
   شغله الوحيد: يستقبل الإشعار من السيرفر ويعرضه بلوجو مصنع نصار،
   ولما محمد يدوس عليه يفتح الشاشة اللي تخص الحركة — في نفس التاب لو مفتوح.

   التوجيه عام: الإشعار بيقول نوعه (type) ومعرّف السجل (id)، والخريطة تحت
   هي المكان الوحيد اللي بيتعدل لما يتضاف نوع جديد. مفيش if لكل حالة. */
const BASE = self.location.origin + "/rovex-app/";
/* أيقونة التطبيق نفسها ROVEX، لكن الإشعار بياخد لوجو الشركة صاحبة الإشعار
   من الـpayload (علامة الشركة في الداتابيز). لو الشركة مالها لوجو، بترجع ROVEX. */
const FALLBACK_192   = BASE + "icon-192.png?v=4";
const FALLBACK_BADGE = BASE + "icons/rov-badge.png?v=4";

/* ---------- خريطة التوجيه ----------
   type  →  الصفحة + اسم بارامتر السجل + اسم بارامتر اليوم (لو الصفحة بتفتح يوم).
   أي نوع مش موجود هنا بيروح لصفحة الإشعارات — مايفتحش صفحة غلط. */
const ROUTES = {
  collection_new:         { page: "collections.html",      idParam: "id",    dateParam: "d" },
  bank_txn_new:           { page: "bank-daily-entry.html", idParam: "mv",    dateParam: "date" },
  supplier_check_cleared: { page: "bank-due-checks.html",  idParam: "check", dateParam: "date" },
  credit_limit_warn:      { page: "credit-limits.html",    idParam: "c" },
  credit_limit_reached:   { page: "credit-limits.html",    idParam: "c" }
};
/* التوبيك بييجي مختصر من السيرفر (collection / report_alert) — بنرجّعه لنوعه */
const TOPIC_TYPE = { collection: "collection_new", report_alert: "report_alert_due" };
/* أسماء المفاتيح اللي بتيجي من السيرفر — بنقراها كلها بدل ما نفترض اسم واحد */
const ID_KEYS   = ["collection_id", "bank_txn_id", "check_id", "id", "record_id",
                   "txn_id", "transaction_id", "movement_id", "doc_id", "customer_id"];
const DATE_KEYS = ["collection_date", "txn_date", "check_date", "date", "d",
                   "movement_date", "due_date", "cleared_date", "payment_date"];
const DEFAULT_PAGE = "notifications.html";

self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

/* نص الإشعار: اللي جاي من السيرفر، ولو ناقص بنكمّل بكلام مفهوم */
function pick(d, k) { return d && d[k] != null && String(d[k]).trim() !== "" ? String(d[k]).trim() : ""; }

/* أول قيمة موجودة من قايمة مفاتيح — عشان اسم المفتاح يختلف من نوع لنوع */
function firstOf(obj, keys) {
  if (!obj) return "";
  for (let i = 0; i < keys.length; i++) {
    const v = obj[keys[i]];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

/* يوم صالح بس — أي حاجة تانية بتتساب، والصفحة بترجع لتاريخها الافتراضي */
function isoDay(v) {
  const t = String(v || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : "";
}

/* نوع الإشعار: السيرفر بيحط type_key جوه payload، والغلاف فيه topic */
function typeOf(d, p) {
  const t = pick(p, "type_key") || pick(d, "type") || pick(p, "type") || pick(d, "topic") || pick(p, "topic");
  return TOPIC_TYPE[t] || t;
}

/* ---------- الوجهة ----------
   النوع المعروف بيروح لشاشته وبينضاف له معرّف السجل — ده اللي بيفتح السجل
   نفسه بدل ما يوقف على القايمة. النوع اللي مش في الخريطة بيمشي على url
   اللي السيرفر بعته، ولو مفيش، صفحة الإشعارات. الناتج دايمًا داخل نفس الموقع. */
function targetFor(data) {
  const d = data || {};
  const p = d.payload || {};
  const type = typeOf(d, p);
  const given = pick(d, "url") || pick(p, "url");
  const r = ROUTES[type];
  let rel = "";

  if (r) {
    const id = firstOf(p, ID_KEYS) || pick(d, "id");
    const day = isoDay(firstOf(p, DATE_KEYS) || pick(d, "date"));
    const qs = [];
    if (id) qs.push(encodeURIComponent(r.idParam) + "=" + encodeURIComponent(id));
    if (day && r.dateParam) qs.push(encodeURIComponent(r.dateParam) + "=" + encodeURIComponent(day));
    rel = r.page + (qs.length ? "?" + qs.join("&") : "");
  } else if (given) {
    rel = given;
  } else {
    rel = DEFAULT_PAGE;
  }

  /* السيرفر بيبعت url بادئ بـ/ (زي /collections.html) — نلزّقه بمجلد البرنامج
     مش بجذر الموقع، وإلا الرابط يطلع برّه rovex-app. */
  rel = String(rel).replace(/^\/+/, "").replace(/^rovex-app\//, "");
  try { return new URL(rel, BASE).href; }
  catch (e) { return BASE + DEFAULT_PAGE; }
}

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (e) { try { d = { body: event.data.text() }; } catch (e2) { d = {}; } }

  const p = d.payload || {};
  const title = pick(d, "title") || "ROVEX";
  const body = pick(d, "body") || "فيه حركة جديدة على البرنامج";
  const topic = pick(d, "topic") || "generic";
  const type = typeOf(d, p) || topic;
  const key = firstOf(p, ID_KEYS);
  /* لوجو الشركة صاحبة الإشعار — من العلامة التجارية، ومفيش لوجو شركة تانية */
  const icon  = pick(d, "icon")  || pick(p, "icon")  || FALLBACK_192;
  const badge = pick(d, "badge") || pick(p, "badge") || FALLBACK_BADGE;
  const big   = pick(d, "image") || pick(p, "big")   || "";

  event.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: icon,
    badge: badge,
    ...(big ? { image: big } : {}),
    dir: "rtl",
    lang: "ar",
    timestamp: Date.now(),
    tag: topic + (key ? ":" + key : ""),
    data: {
      url: targetFor(d),
      type: type,
      topic: topic,
      payload: p,
      at: Date.now()
    }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  /* إشعار اتعرض من غير url (زي الإشعار التجريبي من صفحة الإشعارات) —
     بنحسب الوجهة من النوع والمعرّف بنفس القاعدة. */
  const raw = data.url || targetFor(data);
  const target = new URL(raw, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    /* نفس السجل مفتوح خلاص؟ نروحله من غير ما نعمل تحميل جديد */
    for (const w of wins) {
      if (w.url === target && "focus" in w) return w.focus();
    }
    /* البرنامج مفتوح على صفحة تانية: نوديه للسجل في نفس التاب — مش تاب جديد */
    for (const w of wins) {
      if ("navigate" in w) { try { await w.navigate(target); return w.focus(); } catch (e) {} }
    }
    /* البرنامج مقفول خالص: نفتحه على السجل نفسه، مش على الرئيسية */
    return clients.openWindow ? clients.openWindow(target) : null;
  })());
});
