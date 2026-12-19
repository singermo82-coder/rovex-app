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

async function rpc(fn, args) {
  const cached = cacheRead(fn, args);
  if (cached) return cached.data;
  const data = await rpcFetch(fn, args);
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
window.ROVEX_BUILD = "20261219.1004";
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
document.addEventListener("DOMContentLoaded", function () {
  setTimeout(function () {
    var f = document.querySelector(".sidebar-foot");
    if (f && !f.querySelector(".build-tag")) {
      var d = document.createElement("div");
      d.className = "build-tag";
      d.style.cssText = "font-size:10px;color:#9aa4b2;margin-top:6px;direction:ltr;text-align:right";
      d.textContent = "build " + window.ROVEX_BUILD;
      f.appendChild(d);
    }
  }, 900);
});
