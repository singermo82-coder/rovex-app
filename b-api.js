/* Point these at your Supabase project. */
window.NIZAM = {
  url: "https://wqlqzyrqgqbjpwgwmono.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndxbHF6eXJxZ3FianB3Z3dtb25vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0OTI1NzMsImV4cCI6MjExMzA2ODU3M30.7I9QeHnSmVN6o3qh5BEWFna7vYKFhKzjqMEX180gHkI"
};
/* Supabase REST calls, no SDK: auth, session, and RPC. */

const N = window.NIZAM;

function saveSession(payload) {
  if (!payload || !payload.access_token) return;
  localStorage.setItem("nizam_session", JSON.stringify({
    token: payload.access_token,
    refresh: payload.refresh_token || null,
    user: payload.user || null,
    expires_at: Date.now() + (payload.expires_in || 3600) * 1000
  }));
}

function session() {
  try { return JSON.parse(localStorage.getItem("nizam_session") || "null"); }
  catch (e) { return null; }
}

function clearSession() { localStorage.removeItem("nizam_session"); }

function headers(auth) {
  const h = { "apikey": N.anonKey, "Content-Type": "application/json" };
  if (auth !== false) {
    const s = session();
    if (s && s.token) h["Authorization"] = "Bearer " + s.token;
  }
  return h;
}

async function authRequest(path, body) {
  const res = await fetch(N.url + path, { method: "POST", headers: headers(false), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error_description || data.msg || data.error || data.message || "تعذّر إكمال الطلب.";
    throw new Error(msg);
  }
  return data;
}

async function signUp(email, password) { return authRequest("/auth/v1/signup", { email, password }); }
async function signIn(email, password) { return authRequest("/auth/v1/token?grant_type=password", { email, password }); }

/* ---------- ذاكرة الجلسة ----------
   الصفحات تُفتح كاملة عند كل تنقّل، فكل قراءة تُدفع من جديد. هنا تُحفظ قراءات
   القراءة فقط (لا الكتابة) في sessionStorage، لكل جلسة على حدة، بمدة صلاحية
   قصيرة. أي عملية كتابة ناجحة تُفرّغ الذاكرة كلها حتى لا يُقرأ رقم قديم بعد حفظ. */
const RPC_CACHE_TTL = {
  my_avatar: 300000,        // صورة البروفايل: ثابتة تقريبًا، وتتفرّغ مع أي كتابة
  me: 900000,               // العضوية والدور: أي كتابة تُفرّغ الذاكرة كلها
  me_permissions: 900000,
  banks_reference: 900000,  // البنوك وأنواع الحركة: مرجع شبه ثابت
  gl_accounts: 900000,      // دليل الحسابات
  users_list: 300000,
  audit_log: 300000,
  budget_view: 300000,
  expenses_list: 300000,
  fixed_assets_list: 300000,
  opening_get: 300000,
  dashboard: 300000,
  cashflow_bundle: 300000,
  supplier_dashboard: 300000,
  customers_list: 300000,
  bank_daily_data: 300000,
  bank_day_movements: 300000,
  gl_trial_balance: 300000,
  gl_journal: 300000,
  gl_orphans: 300000
};
const RPC_CACHE_PREFIX = "nizam_rpc:";

function cacheKey(fn, args) {
  return RPC_CACHE_PREFIX + fn + ":" + JSON.stringify(args || {});
}

function cacheRead(fn, args) {
  const ttl = RPC_CACHE_TTL[fn];
  if (!ttl) return null;
  try {
    const raw = sessionStorage.getItem(cacheKey(fn, args));
    if (!raw) return null;
    const box = JSON.parse(raw);
    if (!box || (Date.now() - box.at) > ttl) { sessionStorage.removeItem(cacheKey(fn, args)); return null; }
    return { hit: true, data: box.data };
  } catch (e) { return null; }
}

function cacheWrite(fn, args, data) {
  if (!RPC_CACHE_TTL[fn]) return;
  try { sessionStorage.setItem(cacheKey(fn, args), JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
}

function cacheClear() {
  try {
    const dead = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.indexOf(RPC_CACHE_PREFIX) === 0) dead.push(k);
    }
    dead.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
}


/* ---- every write reports its result, and every delete asks first ---- */
var WRITE_FN = /(_save|_create|_update|_delete|_allocate|_transfer|_new|_bulk|_clear|cancel|_post|_set|_approve|_import)$/i;
var DELETE_FN = /(delete|cancel|remove|void)$/i;
var ALREADY_CONFIRMED = { cancel_collection: 1, invoice_delete: 1 };
function noteBox(kind, text) {
  try {
    var n = document.getElementById("saveNote");
    if (!n) {
      n = document.createElement("div");
      n.id = "saveNote";
      n.style.cssText = "position:fixed;top:12px;right:12px;left:12px;z-index:2147483000;margin:0;padding:12px 40px 12px 14px;border-radius:10px;font-size:14px;font-weight:600;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.18);display:none;direction:rtl";
      var x = document.createElement("button");
      x.type = "button"; x.textContent = "\u00d7"; x.setAttribute("aria-label", "\u0625\u063a\u0644\u0627\u0642");
      x.style.cssText = "position:absolute;left:8px;top:6px;border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:inherit";
      x.addEventListener("click", function () { n.style.display = "none"; });
      n.appendChild(x);
      var t = document.createElement("span"); t.id = "saveNoteText"; n.appendChild(t);
      document.body.appendChild(n);
    }
    var txt = document.getElementById("saveNoteText");
    if (txt) txt.textContent = (kind === "ok" ? "\u2713 " : "\u26a0 ") + text;
    n.style.background = kind === "ok" ? "#e9f5f1" : "#fde8e8";
    n.style.border = kind === "ok" ? "2px solid #7cc3b1" : "2px solid #e79a9a";
    n.style.color = kind === "ok" ? "#0b6f61" : "#8d2f42";
    n.style.display = "block";
    if (kind === "ok") setTimeout(function () { if (n.style.display !== "none") n.style.display = "none"; }, 4500);
  } catch (e) {}
}
window.rovNote = noteBox;
async function rpc(fn, args) {
  if (DELETE_FN.test(String(fn)) && !ALREADY_CONFIRMED[String(fn)]) {
    var okDel = false;
    try { okDel = window.confirm("\u0645\u062a\u0623\u0643\u062f \u0625\u0646\u0643 \u0639\u0627\u064a\u0632 \u062a\u0646\u0641\u0651\u0630 \u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064a\u0629\u061f \u0627\u0644\u062d\u0630\u0641 \u0648\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0645\u0628\u064a\u0631\u062c\u0639\u0648\u0634."); } catch (e) { okDel = true; }
    if (!okDel) { noteBox("err", "\u0623\u0644\u063a\u064a\u062a \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u2014 \u0645\u0641\u064a\u0634 \u062d\u0627\u062c\u0629 \u0627\u062a\u063a\u064a\u0631\u062a."); throw new Error("cancelled by user"); }
  }
  const cached = cacheRead(fn, args);
  if (cached) return cached.data;
  let data;
  try {
    data = await rpcFetch(fn, args);
  } catch (e) {
    if (WRITE_FN.test(String(fn))) noteBox("err", "\u0641\u0634\u0644 \u0627\u0644\u062d\u0641\u0638: " + ((e && (e.message || e.hint || e.details)) || String(e)));
    throw e;
  }
  if (WRITE_FN.test(String(fn))) noteBox("ok", "\u062a\u0645 \u0627\u0644\u062d\u0641\u0638 \u2014 " + String(fn).replace(/_/g, " "));
  cacheWrite(fn, args, data);
  if (!RPC_CACHE_TTL[fn]) cacheClear();   // كتابة: كل ما بعده يُقرأ من جديد
  return data;
}

async function rpcFetch(fn, args) {
  // The business functions live in the api schema; PostgREST picks the schema
  // from the profile header, so every rpc call names it.
  const h = headers();
  h["Accept-Profile"] = "api";
  h["Content-Profile"] = "api";
  const res = await fetch(N.url + "/rest/v1/rpc/" + fn, {
    method: "POST", headers: h, body: JSON.stringify(args || {})
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) {
    if (res.status === 401) { clearSession(); location.href = "login.html"; }
    const msg = (data && (data.message || data.hint || data.error)) || "تعذّر تحميل البيانات.";
    throw new Error(msg);
  }
  return data;
}

function authError(data) {
  const raw = (data && (data.msg || data.error_description || data.message || data.error)) || "";
  const m = String(raw).toLowerCase();
  if (m.includes("invalid login credentials")) return "كلمة المرور الحالية غير صحيحة.";
  if (m.includes("should be different")) return "كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.";
  if (m.includes("at least")) return "كلمة المرور الجديدة قصيرة: ٨ أحرف على الأقل.";
  if (m.includes("weak")) return "كلمة المرور ضعيفة: استخدم حروف وأرقام.";
  if (m.includes("rate limit") || m.includes("too many")) return "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.";
  return raw || "تعذّر إتمام الطلب.";
}

async function updatePassword(newPassword) {
  const s = session();
  if (!s || !s.token) throw new Error("انتهت الجلسة. ادخل من جديد.");
  const res = await fetch(N.url + "/auth/v1/user", {
    method: "PUT",
    headers: { "apikey": N.anonKey, "Content-Type": "application/json", "Authorization": "Bearer " + s.token },
    body: JSON.stringify({ password: newPassword })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) { clearSession(); location.href = "login.html"; }
    throw new Error(authError(data));
  }
  return data;
}

async function signOut() {
  try { await fetch(N.url + "/auth/v1/logout", { method: "POST", headers: headers() }); } catch (e) {}
  clearSession();
  location.href = "login.html";
}

function requireSession() {
  const s = session();
  if (!s || !s.token) { location.href = "login.html"; return null; }
  return s;
}

/* ---- بصمة البناء + تسجيل عامل الخدمة ---- */
window.ROVEX_BUILD = "101246b";
/* ختم البناء في الفوتر يقرأ رقم البناء الحقيقي من sw.js — نفس الرقم اللي بيتغيّر مع كل رفع */
(function () {
  function paint(v) {
    window.ROVEX_BUILD = v;
    var el = document.querySelector(".build-tag");
    if (el) el.textContent = "build " + v;
  }
  try {
    fetch("sw.js", { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /const\s+BUILD\s*=\s*"([^"]+)"/.exec(t || "");
      if (m && m[1]) paint(m[1]);
    }).catch(function () {});
  } catch (e) {}
})();
/* الـservice worker اتشال نهائيًا (قرار محمد): البرنامج بيقرأ من الشبكة كل مرة.
   أي تسجيل قديم بيتشال، وأي كاش ROVEX قديم بيتمسح — عشان مفيش صفحة قديمة تفضل شغالة. */
(function () {
  try {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      rs.forEach(function (r) { try { r.unregister(); } catch (e) {} });
    }).catch(function () {});
    if (window.caches && caches.keys) {
      caches.keys().then(function (ks) {
        ks.forEach(function (k) { if (k.indexOf("rovex-") === 0) { try { caches.delete(k); } catch (e) {} } });
      }).catch(function () {});
    }
  } catch (e) {}
})();
document.addEventListener("DOMContentLoaded", function () {
  setTimeout(function () {
    var f = document.querySelector(".sidebar-foot");
    if (f && !f.querySelector(".build-tag")) {
      var d = document.createElement("div");
      d.className = "build-tag";
      d.style.cssText = "font-size:10px;color:#55657a;margin-top:6px;direction:ltr;text-align:right";
      d.textContent = "build " + window.ROVEX_BUILD;
      f.appendChild(d);
    }
  }, 900);
});

/* ---- الثيمات: ثلاثة مجموعات متغيّرات على :root، والاختيار محفوظ لكل جهاز ----
   لا يتغيّر أي شيء في الصفحات: كل الألوان تُقرأ من هذه المتغيّرات أصلاً.
   الطباعة تبقى أسود على أبيض في كل الثيمات. */
(function () {
  var THEMES = {
    default: null,   /* الثيم الحالي كما هو في styles.css */
    dark: {
      "--g-bg": "#11161d", "--g-bg-soft": "#161d26", "--g-panel": "#1b232e", "--g-panel-2": "#212b37",
      "--g-line": "#2c3846", "--g-line-soft": "#242f3b",
      "--g-text": "#e8eef5", "--g-text-dim": "#a9b6c4", "--g-text-mute": "#8391a1",
      "--g-teal": "#2ec4ac", "--g-rose": "#ff7d95", "--g-amber": "#e0a83c", "--g-violet": "#9aa0ff"
    },
    warm: {
      "--g-bg": "#fbf7f0", "--g-bg-soft": "#f4ede1", "--g-panel": "#ffffff", "--g-panel-2": "#faf4ea",
      "--g-line": "#e2d6c3", "--g-line-soft": "#efe6d8",
      "--g-text": "#1a1410", "--g-text-dim": "#5b4c3d", "--g-text-mute": "#6a5946",
      "--g-teal": "#0b6b52", "--g-rose": "#a41f38", "--g-amber": "#8a5a00", "--g-violet": "#4a3fa8"
    }
  };
  var LABELS = { default: "الحالي", dark: "داكن", warm: "دافئ" };

  function stored() {
    try { return localStorage.getItem("rovex_theme") || "default"; } catch (e) { return "default"; }
  }
  function apply(name) {
    var root = document.documentElement;
    var set = THEMES[name] || null;
    /* امسح أي متغيّر وضعه ثيم سابق */
    Object.keys(THEMES.dark).forEach(function (k) { root.style.removeProperty(k); });
    if (set) Object.keys(set).forEach(function (k) { root.style.setProperty(k, set[k]); });
    root.setAttribute("data-theme", name);
    try { localStorage.setItem("rovex_theme", name); } catch (e) {}
    document.querySelectorAll("[data-theme-btn]").forEach(function (b) {
      b.classList.toggle("btn-primary", b.getAttribute("data-theme-btn") === name);
    });
  }

  /* بعض الألوان في الأنماط مكتوبة صريحة (أبيض، أخضر، أحمر). هنا تُعاد إلى متغيّرات الثيم
     حتى يبقى النص مقروءًا والمؤشرات (أعلى/أقل من البادجت) مميّزة في الثيمات الثلاثة. */
  var fix = document.createElement("style");
  fix.textContent =
    'html[data-theme="dark"] .user-chip{background:#1b232e;border-color:#2c3846;color:#e8eef5}' +
    'html[data-theme="dark"] .user-chip:hover{background:#212b37;border-color:#3a4a5c}' +
    'html[data-theme="dark"] .pos,html[data-theme="dark"] .amount.pos{color:#2ec4ac}' +
    'html[data-theme="dark"] .neg,html[data-theme="dark"] .amount.neg{color:#ff7d95}' +
    'html[data-theme="dark"] th{background:#212b37;color:#c8d4e0}' +
    'html[data-theme="dark"] .card .basis,html[data-theme="dark"] .empty-note{background:#1f2833;border-color:#2c3846;color:#a9b6c4}' +
    'html[data-theme="dark"] .pill-on{background:rgba(46,196,172,.18);color:#7ff0dd}' +
    'html[data-theme="dark"] .pill-off{background:rgba(255,125,149,.16);color:#ffb3c1}' +
    'html[data-theme="warm"] .pos{color:#0b6b52}' +
    'html[data-theme="warm"] .neg{color:#a41f38}' +
    'html[data-theme="warm"] th{background:#f4ede1}';
  document.head.appendChild(fix);

  /* الطباعة: ورق أبيض بحبر أسود في كل الثيمات */
  var st = document.createElement("style");
  st.textContent = "@media print{html,body{background:#fff!important;color:#000!important}" +
    "body *{background-image:none!important;box-shadow:none!important}" +
    ".sidebar,.nav,.no-print{display:none!important}}";
  document.head.appendChild(st);

  function mount() {
    var foot = document.querySelector(".sidebar-foot");
    if (!foot || foot.querySelector(".theme-pick")) return;
    var box = document.createElement("div");
    box.className = "theme-pick";
    box.style.cssText = "display:flex;gap:4px;margin-top:8px;flex-wrap:wrap";
    Object.keys(THEMES).forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost";
      b.style.cssText = "font-size:10.5px;padding:2px 6px";
      b.textContent = LABELS[k];
      b.setAttribute("data-theme-btn", k);
      b.addEventListener("click", function () { apply(k); });
      box.appendChild(b);
    });
    foot.appendChild(box);
    apply(stored());
  }

  apply(stored());
  document.addEventListener("DOMContentLoaded", function () { setTimeout(mount, 1000); });
})();
