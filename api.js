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
  my_screens: 900000,        // شاشات المستخدم المحدودة: أي تعديل بياخد لحد ١٥ دقيقة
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
