// ROVEX — assistant-ask
// مسار سؤال/جواب على بيانات الشركة الحقيقية. قراءة فقط.
// المبدأ: الموديل يختار استعلام من كتالوج ثابت، والسيرفر ينفّذه بصلاحية المستخدم نفسه،
// وبعدين الموديل يحكي الأرقام اللي رجعت — وأي رقم في الإجابة مش موجود في نتيجة
// الاستعلام بيتم رفض الإجابة. صفر اختراع.
//
// النشر: supabase functions deploy assistant-ask --project-ref wqlqzyrqgqbjpwgwmono

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "https://wqlqzyrqgqbjpwgwmono.supabase.co";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const MODELS = [
  Deno.env.get("GEMINI_MODEL") ?? "gemini-3.1-flash-lite",
  Deno.env.get("GEMINI_MODEL_FALLBACK") ?? "gemini-3-flash-preview",
];

/* ---------- حدود صارمة ---------- */
const MAX_ROWS = 200;          // أقصى صفوف نرجّعها للموديل
const RPC_TIMEOUT_MS = 8000;   // أقصى وقت لأي استعلام
const MAX_TOKENS = 600;        // أقصى مخرجات لأي نداء موديل
const MAX_LLM_CALLS = 4;       // تخطيط + (اختياري) اختيار سجل + صياغة + إعادة صياغة
const DEADLINE_MS = 20000;     // أقصى زمن كلي للسؤال — بعده بنرد بأي حاجة معانا
const RL_LIMIT = 30;
const RL_WINDOW_MS = 60_000;

/* ---------- كتالوج القراءة فقط ----------
   كل استعلام: اسم RPC موجود فعلًا + وسائط مسموحة + وصف للموديل. */
const CATALOG = [
  { tool: "customers_list", desc: "قائمة العملاء. لكل عميل: open (المستحق المفتوح) · overdue (المتأخرات) · last_collection (آخر تحصيل، null لو مفيش). تُستخدم لأسوأ/أكبر العملاء في التأخير وللتحصيل. p_q = بحث بالاسم (اختياري).",
    args: ["p_q"] },
  { tool: "customer_detail", desc: "تفاصيل عميل واحد. p_id = معرّف العميل من customers_list.",
    args: ["p_id"], needs_id: "customer" },
  { tool: "customer_statement", desc: "كشف حساب عميل بين تاريخين. p_customer = معرّف العميل، p_from، p_to.",
    args: ["p_customer", "p_from", "p_to"], needs_id: "customer" },
  { tool: "collections_day", desc: "تحصيل يوم أو شهر. p_date = يوم (YYYY-MM-DD). النتيجة فيها day_total (إجمالي اليوم) و month_total (إجمالي الشهر كله) و rows فيها كل تحصيل بالاسم والمبلغ.",
    args: ["p_date", "p_month"] },
  { tool: "overdue_weeks_summary", desc: "ملخص التأخير أسبوع بأسبوع. p_as_of = التاريخ.",
    args: ["p_as_of"] },
  { tool: "weekly_overdue", desc: "تقرير المتأخرات الأسبوعي. p_report_date = التاريخ، p_from = null.",
    args: ["p_report_date", "p_from"] },
  { tool: "upcoming_dues", desc: "المستحقات القادمة بين تاريخين. p_from، p_to، p_customer (اختياري)، p_show_excluded=false.",
    args: ["p_from", "p_to", "p_customer", "p_show_excluded"] },
  { tool: "bank_accounts", desc: "الحسابات البنكية وأرصدتها. «الخزينة» أو «رصيد الخزينة» يقصد بها الحساب النقدي/الخزينة الرئيسية — استخدم الاستعلام ده. بدون وسائط.",
    args: [] },
  { tool: "supplier_directory", desc: "قائمة الموردين. بدون وسائط.",
    args: [] },
  { tool: "supplier_due_schedule", desc: "مستحقات الموردين بين تاريخين. p_from، p_to.",
    args: ["p_from", "p_to"] },
  { tool: "supplier_360", desc: "ملف مورد كامل. p_supplier = معرّف المورد من supplier_directory.",
    args: ["p_supplier"], needs_id: "supplier" },
  { tool: "invoices_list", desc: "فواتير المبيعات (المصدرة) لسنة كاملة: رقم الفاتورة، التاريخ، العميل، المبلغ، الحالة. p_year = السنة. دي المبيعات، مش التحصيل.",
    args: ["p_year", "p_q", "p_status"] },
  { tool: "expenses_list", desc: "المصروفات بين تاريخين: rows + الإجمالي + تفصيل بالنوع (by_type). p_from، p_to، p_q.",
    args: ["p_from", "p_to", "p_q"] },
  { tool: "gl_accounts", desc: "أرصدة كل الحسابات من دفتر الأستاذ بين تاريخين (تفصيل محاسبي). p_from، p_to.",
    args: ["p_from", "p_to"] },
  { tool: "dashboard_bundle", desc: "حزمة الداشبورد: أرصدة البنوك والخزائن · المركز المؤكد · النقد الآمن · شيكات ٧ أيام · التسهيلات المتاحة · أعمار المتأخرات · مستحقات العملاء. ده نفس مصدر أرقام الشاشة.",
    args: [] },
];

const PLAN_SYSTEM = `أنت مترجم أسئلة إلى استعلامات قراءة داخل ROVEX (نظام محاسبة مصري).
مهمتك: تختار استعلامًا واحدًا من الكتالوج فقط. ممنوع أي شيء غير الكتالوج.
قواعد:
1. لو السؤال مش واضح أو محتاج بيانات مش في الكتالوج → needs_clarification=true واسأل سؤالًا واحدًا محددًا.
2. ممنوع تأليف معرّفات. لو الاستعلام محتاج معرّف (id) مش عندك، اختر الاستعلام اللي بيرجّع القائمة (customers_list أو supplier_directory) والسيرفر هيكمّل لوحده.
6. المقارنة بين فترتين أو شهرين: استخدم tool للفترة الأولى و tool2 للفترة التانية (اتنين كتير جدًا، ممنوع أكتر).
7. «أسوأ/أكبر/أفضل عملاء» → customers_list. «الخزينة» → bank_accounts.
8. «كشف حساب <عميل>» → customer_statement (مش customers_list). لو الاسم مش عندك، السيرفر بيجيب المعرّف لوحده.
3. التواريخ YYYY-MM-DD. «الشهر ده» و«الشهر اللي فات» تُحسب من تاريخ اليوم المعطى.
4. لا تحسب أي أرقام بنفسك. اختار الاستعلام بس.
5. مخرجك JSON فقط.
6. لو السؤال طلب عملية كتابة (أضف/سجّل/عدّل/احذف) → needs_clarification=true وسؤال من سطر واحد بالمصري يعرض البديل: «مش بسجلها لوحدي — أقدر أجهّزها وتوافق عليها». ممنوع «عذراً» و«لا يمكنني» و«صلاحياتي».`;

const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    tool: { type: "STRING", enum: CATALOG.map((c) => c.tool) },
    args: {
      type: "OBJECT",
      properties: {
        p_q: { type: "STRING", nullable: true },
        p_id: { type: "STRING", nullable: true },
        p_customer: { type: "STRING", nullable: true },
        p_supplier: { type: "STRING", nullable: true },
        p_date: { type: "STRING", nullable: true },
        p_month: { type: "STRING", nullable: true },
        p_from: { type: "STRING", nullable: true },
        p_to: { type: "STRING", nullable: true },
        p_as_of: { type: "STRING", nullable: true },
        p_report_date: { type: "STRING", nullable: true },
        p_show_excluded: { type: "BOOLEAN", nullable: true },
        p_year: { type: "INTEGER", nullable: true },
        p_status: { type: "STRING", nullable: true },
      },
    },
    tool2: { type: "STRING", enum: CATALOG.map((c) => c.tool), nullable: true },
    args2: { type: "OBJECT", nullable: true, properties: {
      p_q: { type: "STRING", nullable: true },
      p_id: { type: "STRING", nullable: true },
      p_customer: { type: "STRING", nullable: true },
      p_supplier: { type: "STRING", nullable: true },
      p_date: { type: "STRING", nullable: true },
      p_month: { type: "STRING", nullable: true },
      p_from: { type: "STRING", nullable: true },
      p_to: { type: "STRING", nullable: true },
      p_as_of: { type: "STRING", nullable: true },
      p_report_date: { type: "STRING", nullable: true },
    } },
    needs_clarification: { type: "BOOLEAN" },
    question: { type: "STRING", nullable: true },
    need_ids: { type: "STRING", nullable: true },
  },
  required: ["tool", "needs_clarification"],
};

const ANSWER_SYSTEM = `أنت مساعد محاسبة داخل ROVEX. عندك نتيجة استعلام واحدة (JSON) جايّة من قاعدة بيانات الشركة.
قواعد صارمة:
1. كل رقم تكتبه لازم يكون موجودًا حرفيًا في نتيجة الاستعلام. ممنوع أي حساب ذهني أو تقريب أو استنتاج.
2. لو الرقم مش في النتيجة، اكتب «مش لاقي الرقم ده في البيانات».
3. الإجابة بالعامية المصرية، قصيرة (سطرين إلى أربعة)، بأرقام واضحة مع الفواصل.
4. لو النتيجة فاضية، قول إن مفيش بيانات، مش صفر.
5. ممنوع تقترح تنفيذ أي عملية. أنت بتقرأ بس.
6. ممنوع تعيد تسمية حقل: لو السؤال عن التحصيل والحقل بتاع التحصيل فاضي أو null، ابدأ بـ«مفيش تحصيل مسجل لكل عميل» — وبعدها لو حبيت اعرض أقرب حقل متاح وسمّيه باسمه الحقيقي (مثال: «لكن أكبر عميل بالرصيد المفتوح هو فلان بمبلغ كذا»). ممنوع تسمية حقل باسم حقل تاني.
7. لو السؤال بيسأل عن حاجة مش موجودة في نتيجة الاستعلام أصلًا، قول «الحقل ده مش موجود في البيانات اللي رجعت» بدل ما تجاوب بحقل تاني.`;

const ANSWER_SCHEMA = {
  type: "OBJECT",
  properties: {
    answer: { type: "STRING" },
    numbers_used: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["answer"],
};

/* ---------- الوضع المختصر ----------
   ملخص بيتحسب بكود من نفس استعلامات القراءة الحقيقية، والموديل بيصيغ الجملة بس.
   لو الحقل المطلوب مش في الملخص، بنرجع للمسار العادي. */
const COMPACT_SYSTEM = `أنت مساعد محاسبة داخل ROVEX. عندك ملخص أرقام محسوب من قاعدة بيانات الشركة.
قواعد صارمة:
1. جاوب من الملخص فقط. كل رقم تكتبه لازم يكون حرفيًا في الملخص.
2. لو الحقل اللي السؤال محتاجه مش موجود في الملخص، رجّع can_answer=false وسيب answer فاضي.
3. ممنوع أي حساب: ممنوع تجمع أو تطرح أو تحسب فرق أو نسبة. الأرقام جاهزة في الملخص.
4. لو الملخص فيه صفر أو فاضي، قول «مفيش» بصراحة.
5. الإجابة بالعامية المصرية، سطرين إلى أربعة، وممنوع تقترح تنفيذ أي عملية.
12. النبرة: مصري بسيط زي واحد قاعد جنب صاحبه. ممنوع «عذراً» و«يُرجى» و«لا يمكنني» و«صلاحياتي» و«النظام لا يدعم». ممنوع تكرر نفس الرد. والقاعدة دي بتنطبق على حقل question كمان مش على answer بس.`;
const COMPACT_SCHEMA = {
  type: "OBJECT",
  properties: {
    can_answer: { type: "BOOLEAN" },
    report_kind: { type: "STRING", enum: ["sales", "expenses", "collections", "overdue", "banks", "dues", "customers", "statement", "checks", "facilities", "none"] },
    answer: { type: "STRING", nullable: true },
    numbers_used: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["can_answer", "report_kind"],
};

/* تصنيف سريع بالكلمات المفتاحية — بيحدد الاستعلامات اللي تتسحب، عشان الزمن */
function pickSections(q: string): Set<string> {
  const t = String(q || "");
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  const out = new Set<string>();
  if (has("مبيعات", "مبيعات", "فاتور", "بيع", "بعت", "إيراد", "ايراد")) out.add("sales");
  if (has("مصروف", "مصاريف", "بند", "بنود", "صرفت")) out.add("expenses");
  if (has("تحصيل", "محصل", "قبض", "حصلت")) out.add("collections");
  if (has("متأخر", "تأخير", "متأخرات", "أسوأ", "اسوأ")) out.add("overdue");
  if (has("رصيد", "أرصدة", "ارصدة", "بنك", "بنوك", "خزينة", "خزنه", "كاش")) out.add("banks");
  if (has("مستحق", "استحقاق", "قادم", "جاي", "الأسبوع")) out.add("dues");
  if (has("عميل", "عملاء", "زباين")) out.add("customers");
  if (has("كشف", "حساب عميل")) out.add("statement");
  if (has("مورد", "موردين")) out.add("suppliers");
  if (has("شيك", "شيكات")) out.add("checks");
  if (has("تسهيل", "تسهيلات")) out.add("facilities");
  return out;
}

async function buildDigest(auth: string, today: string, question: string, want: Set<string>) {
  const d = new Date(today + "T00:00:00Z");
  const prevLast = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)).toISOString().slice(0, 10);
  const plus7 = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 7)).toISOString().slice(0, 10);
  const from1y = new Date(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);

  /* ١) قائمة العملاء (محتاجينها للحساب ولاختيار العميل المذكور في السؤال) */
  const cust = await runTool("customers_list", { p_q: "" }, auth);
  const rows = Array.isArray(cust.data) ? cust.data : [];
  const norm = (x: string) => String(x || "").replace(/\s+/g, " ").trim();
  const qn = norm(question);
  const named = rows.find((c: any) => norm(c.name).length >= 4 && qn.includes(norm(c.name)));

  /* ٢) الباقي كله بالتوازي — وكشف الحساب معاهم لو فيه عميل مذكور */
  const curMonth = today.slice(0, 7);
  const prevMonth = prevLast.slice(0, 7);
  const curStart = curMonth + "-01";
  const prevStart = prevMonth + "-01";
  const NONE: any = Promise.resolve(null);
  const need = (k: string) => want.size === 0 || want.has(k);
  const [thisM, lastM, banks, dues, sups, st, invs, expCurRes, expPrevRes, glRes, dashRes] = await Promise.all([
    need("collections") ? runTool("collections_day", { p_date: today }, auth) : NONE,
    need("collections") ? runTool("collections_day", { p_date: prevLast }, auth) : NONE,
    need("banks") ? runTool("bank_accounts", {}, auth) : NONE,
    need("dues") ? runTool("upcoming_dues", { p_from: today, p_to: plus7, p_customer: null, p_show_excluded: false }, auth) : NONE,
    need("suppliers") ? runTool("supplier_directory", {}, auth) : NONE,
    named ? runTool("customer_statement", { p_customer: named.id, p_from: from1y, p_to: today }, auth) : NONE,
    need("sales") ? runTool("invoices_list", { p_year: d.getUTCFullYear() }, auth) : NONE,
    need("expenses") ? runTool("expenses_list", { p_from: curStart, p_to: today, p_q: null }, auth) : NONE,
    need("expenses") ? runTool("expenses_list", { p_from: prevStart, p_to: prevLast, p_q: null }, auth) : NONE,
    need("banks") ? runTool("gl_accounts", { p_from: from1y, p_to: today }, auth) : NONE,
    runTool("dashboard_bundle", {}, auth),
  ]);

  /* المبيعات = الفواتير المصدرة (مش التحصيل). كل الحساب هنا بالكود. */
  const invRows: any[] = Array.isArray((invs as any)?.full) ? (invs as any).full : [];
  const liveInv = invRows.filter((r) => !r.excluded);
  const inMonth = (m: string) => liveInv.filter((r) => String(r.invoice_date || "").slice(0, 7) === m);
  const sumAmt = (a: any[]) => Math.round(a.reduce((x, r) => x + (Number(r.amount) || 0), 0) * 100) / 100;
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const salesNow = sumAmt(inMonth(curMonth));
  const salesPrev = sumAmt(inMonth(prevMonth));
  /* مبيعات الشهر لكل عميل — بالكود */
  const byCust: Record<string, number> = {};
  for (const r of inMonth(curMonth)) {
    const k = String(r.customer_name || "بدون اسم");
    byCust[k] = Math.round(((byCust[k] || 0) + (Number(r.amount) || 0)) * 100) / 100;
  }
  const topCustomersSales = Object.entries(byCust).map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total).slice(0, 5);
  const expNow: any = (expCurRes as any)?.full ?? {};
  const expPrevData: any = (expPrevRes as any)?.full ?? {};
  const expNowTotal = Number(expNow.total ?? 0);
  const expPrevTotal = Number(expPrevData.total ?? 0);
  const topTypes = Object.entries(expNow.by_type ?? {})
    .map(([k, v]: any) => ({ type: k, total: Number(v?.total ?? 0) }))
    .sort((a, b) => b.total - a.total).slice(0, 3);
  const glAcc: any[] = Array.isArray((glRes as any)?.full?.accounts) ? (glRes as any).full.accounts : [];
  /* المصدر المطابق للشاشة: dashboard_bundle (نفس اللي الداشبورد بيستخدمه) */
  const dash: any = (dashRes as any)?.full ?? {};
  const cf: any = dash.cashflow ?? {};
  const dsh: any = dash.dashboard ?? {};
  const bb: any[] = Array.isArray(cf.bank_balances) ? cf.bank_balances : [];
  const bankAccounts = bb.map((b: any) => ({ name: b.name, currency: b.currency || "EGP", balance: Number(b.egp ?? b.native ?? 0) }));
  const bankTotal = Math.round(bankAccounts.reduce((x, a) => x + a.balance, 0) * 100) / 100;
  const aging = dsh.aging ?? null;
  const checks7 = Number(cf.checks_7 ?? 0);
  const facilityAvailable = Number(cf.facility_available ?? 0);
  const safeCash = Number(cf.safe_cash ?? 0);
  const positionVerified = Number(cf.position_verified ?? 0);
  const receivables = Number(cf.customer_receivables_total ?? 0);

  const moneyAcc = glAcc.filter((a) => String(a.code || "").startsWith("111") && a.is_postable !== false)
    .map((a) => ({ code: a.code, name: a.name_ar, currency: (String(a.name_ar).match(/(EGP|USD|EUR)/) || [null, "EGP"])[1], balance: Number(a.balance) || 0 }));
  const moneyTotal = Math.round(moneyAcc.reduce((x, a) => x + a.balance, 0) * 100) / 100;
  const collNow = Number((thisM as any)?.full?.month_total ?? 0);
  const collPrev = Number((lastM as any)?.full?.month_total ?? 0);

  const sum = (k: string) => Math.round(rows.reduce((a: number, x: any) => a + (Number(x?.[k]) || 0), 0) * 100) / 100;
  const overdue = rows.filter((x: any) => (Number(x?.overdue) || 0) > 0)
    .sort((a: any, b: any) => (b.overdue || 0) - (a.overdue || 0))
    .slice(0, 5)
    .map((x: any) => ({ name: x.name, overdue: x.overdue }));
  const withCollection = rows.filter((x: any) => x.last_collection)
    .map((x: any) => ({ name: x.name, last_collection: x.last_collection }));

  const stFull: any = st ? (st as any).full : null;
  const stRows = Array.isArray(stFull?.rows) ? stFull.rows.slice(0, 8) : [];
  const statement = named && stFull ? {
    customer: named.name,
    rows: stRows.map((r: any) => ({ date: r.d || r.date, kind: r.kind, debit: r.debit, credit: r.credit })),
    debit_total: stFull.debit_total ?? null,
    credit_total: stFull.credit_total ?? null,
    ledger_balance: stFull.ledger_balance ?? null,
    row_count: stFull.rows?.length ?? 0,
  } : null;

  return {
    date: today,
    statement,
    customers: { count: rows.length, open_total: sum("open"), overdue_total: sum("overdue"), top_overdue: overdue, last_collection_by_customer: withCollection },
    sales_invoices: {
      this_month: { month: curMonth, total: salesNow, count: inMonth(curMonth).length },
      last_month: { month: prevMonth, total: salesPrev, count: inMonth(prevMonth).length },
      delta: Math.round((salesNow - salesPrev) * 100) / 100,
      pct_change: pct(salesNow, salesPrev),
      top_customers: topCustomersSales,
    },
    expenses: {
      this_month: { month: curMonth, total: expNowTotal, count: Number(expNow.count ?? 0), top_types: topTypes },
      last_month: { month: prevMonth, total: expPrevTotal, count: Number(expPrevData.count ?? 0) },
      delta: Math.round((expNowTotal - expPrevTotal) * 100) / 100,
      pct_change: pct(expNowTotal, expPrevTotal),
    },
    collections: {
      this_month: { month: curMonth, total: collNow },
      last_month: { month: prevMonth, total: collPrev },
      delta: Math.round((collNow - collPrev) * 100) / 100,
      pct_change: pct(collNow, collPrev),
    },
    banks: (Array.isArray((banks as any)?.data) ? banks.data : []).map((b: any) => ({ name: b.name, currency: b.currency })),
    balances: { accounts: bankAccounts, total: bankTotal, source: "dashboard_bundle.cashflow.bank_balances" },
    aging: aging,
    checks_7: checks7,
    facility_available: facilityAvailable,
    safe_cash: safeCash,
    position_verified: positionVerified,
    receivables: receivables,
    upcoming_dues_7d: { count: Number((dues as any)?.full?.totals?.count ?? 0), amount: Number((dues as any)?.full?.totals?.amount ?? 0) },
    suppliers_count: Array.isArray((sups as any)?.data) ? sups.data.length : 0,
  };
}


/* اتجاه كل رقم بيتحسب من إشارة الفرق نفسه، والفرق صفر = مفيش سهم ولا لون */
function normalizeKpis(rep: any) {
  if (!rep || !Array.isArray(rep.kpis)) return rep;
  for (const k of rep.kpis) {
    const d = k.delta;
    if (d == null || String(d).trim() === "") { delete k.delta; delete k.direction; delete k.delta_dir; continue; }
    const s = String(d).trim();
    const dir = s.startsWith("-") ? "down" : s.startsWith("+") ? "up" : "flat";
    if (dir === "flat") { delete k.delta; delete k.direction; delete k.delta_dir; continue; }
    k.direction = dir;
    k.delta_dir = dir;
  }
  return rep;
}

/* ---------- كائن التقرير ----------
   بيتبني بالكود من نفس بيانات الملخص — مفيش دور للموديل في أي رقم. */
function buildReport(kind: string, dg: any, asOf: string) {
  const f = (n: any) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const sgn = (n: number) => (n > 0 ? "+" : "") + f(n);
  const dir = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "flat");
  const cap = (rows: any[]) => ({ rows: rows.slice(0, 10), rows_total: rows.length, rows_truncated: rows.length > 10 });
  const S = dg.sales_invoices, E = dg.expenses, C = dg.collections, B = dg.balances;
  switch (kind) {
    case "sales": {
      const rows = S.top_customers.map((c: any) => [c.name, f(c.total)]);
      return { title: "مبيعات " + S.this_month.month, subtitle: "مقارنة بـ" + S.last_month.month,
        kpis: [
          { label: "إجمالي المبيعات", value: f(S.this_month.total), currency: "EGP", delta: S.pct_change == null ? null : sgn(S.pct_change) + "%", direction: dir(S.delta) },
          { label: "عدد الفواتير", value: String(S.this_month.count) },
          { label: "الشهر السابق", value: f(S.last_month.total), currency: "EGP" },
          { label: "الفرق", value: sgn(S.delta), currency: "EGP", direction: dir(S.delta) },
        ],
        columns: ["العميل", "المبلغ"], ...cap(rows), total_row: ["الإجمالي", f(S.this_month.total)],
        source: "invoices_list", as_of: asOf };
    }
    case "expenses": {
      const rows = E.this_month.top_types.map((t: any) => [t.type, f(t.total)]);
      return { title: "مصروفات " + E.this_month.month, subtitle: "مقارنة بـ" + E.last_month.month,
        kpis: [
          { label: "إجمالي المصروفات", value: f(E.this_month.total), currency: "EGP", delta: E.pct_change == null ? null : sgn(E.pct_change) + "%", direction: dir(E.delta) },
          { label: "عدد البنود", value: String(E.this_month.count) },
          { label: "الشهر السابق", value: f(E.last_month.total), currency: "EGP" },
          { label: "الفرق", value: sgn(E.delta), currency: "EGP", direction: dir(E.delta) },
        ],
        columns: ["البند", "المبلغ"], ...cap(rows), total_row: ["الإجمالي", f(E.this_month.total)],
        source: "expenses_list", as_of: asOf };
    }
    case "collections": {
      const rows = [["الشهر الحالي " + C.this_month.month, f(C.this_month.total)], ["الشهر السابق " + C.last_month.month, f(C.last_month.total)]];
      return { title: "التحصيل " + C.this_month.month, subtitle: "مقارنة بـ" + C.last_month.month,
        kpis: [
          { label: "تحصيل الشهر", value: f(C.this_month.total), currency: "EGP", delta: C.pct_change == null ? null : sgn(C.pct_change) + "%", direction: dir(C.delta) },
          { label: "الشهر السابق", value: f(C.last_month.total), currency: "EGP" },
          { label: "الفرق", value: sgn(C.delta), currency: "EGP", direction: dir(C.delta) },
        ],
        columns: ["الفترة", "المبلغ"], ...cap(rows), total_row: ["الإجمالي", f(C.this_month.total)],
        source: "collections_day", as_of: asOf };
    }
    case "overdue": {
      const rows = dg.customers.top_overdue.map((c: any) => [c.name, f(c.overdue)]);
      return { title: "المتأخرات حتى " + asOf, subtitle: dg.customers.top_overdue.length + " عميل عليهم تأخير",
        kpis: [
          { label: "إجمالي المتأخرات", value: f(dg.customers.overdue_total), currency: "EGP" },
          { label: "إجمالي المستحق المفتوح", value: f(dg.customers.open_total), currency: "EGP" },
          { label: "عدد العملاء", value: String(dg.customers.count) },
        ],
        columns: ["العميل", "المتأخرات"], ...cap(rows), total_row: ["الإجمالي", f(dg.customers.overdue_total)],
        aging: dg.aging, source: "customers_list+dashboard_bundle", as_of: asOf };
    }
    case "banks": {
      const rows = B.accounts.map((a: any) => [a.name, a.currency, f(a.balance)]);
      return { title: "أرصدة الخزينة والبنوك", subtitle: "من دفتر الأستاذ حتى " + asOf,
        kpis: [
          { label: "إجمالي الأرصدة", value: f(B.total), currency: "EGP" },
          { label: "عدد الحسابات", value: String(B.accounts.length) },
        ],
        columns: ["الحساب", "العملة", "الرصيد"], ...cap(rows), total_row: ["الإجمالي", "", f(B.total)],
        source: "gl_accounts", as_of: asOf };
    }
    case "checks":
      return { title: "الشيكات المستحقة خلال ٧ أيام", subtitle: "حتى " + asOf,
        kpis: [{ label: "شيكات ٧ أيام", value: f(dg.checks_7), currency: "EGP" },
               { label: "النقد الآمن", value: f(dg.safe_cash), currency: "EGP" }],
        columns: [], rows: [], total_row: ["الإجمالي", f(dg.checks_7)], source: "dashboard_bundle.cashflow.checks_7", as_of: asOf };
    case "facilities":
      return { title: "التسهيلات والمركز", subtitle: "حتى " + asOf,
        kpis: [{ label: "المتاح من التسهيلات", value: f(dg.facility_available), currency: "EGP" },
               { label: "المركز المؤكد", value: f(dg.position_verified), currency: "EGP" },
               { label: "النقد الآمن", value: f(dg.safe_cash), currency: "EGP" }],
        columns: [], rows: [], total_row: null, source: "dashboard_bundle.cashflow", as_of: asOf };
    case "dues":
      return { title: "المستحقات القادمة (٧ أيام)", subtitle: "حتى " + asOf,
        kpis: [
          { label: "عدد المستحقات", value: String(dg.upcoming_dues_7d.count) },
          { label: "الإجمالي", value: f(dg.upcoming_dues_7d.amount), currency: "EGP" },
        ], columns: [], rows: [], total_row: ["الإجمالي", f(dg.upcoming_dues_7d.amount)],
        source: "upcoming_dues", as_of: asOf };
    case "customers":
      return { title: "العملاء حتى " + asOf, subtitle: dg.customers.count + " عميل",
        kpis: [
          { label: "عدد العملاء", value: String(dg.customers.count) },
          { label: "إجمالي المستحق المفتوح", value: f(dg.customers.open_total), currency: "EGP" },
          { label: "إجمالي المتأخرات", value: f(dg.customers.overdue_total), currency: "EGP" },
        ], columns: [], rows: [], total_row: null, source: "customers_list", as_of: asOf };
    case "statement": {
      if (!dg.statement) return null;
      const rows = dg.statement.rows.map((r: any) => [r.date || "", r.kind || "", f(r.debit || 0), f(r.credit || 0)]);
      return { title: "كشف حساب " + dg.statement.customer, subtitle: "آخر سنة حتى " + asOf,
        kpis: [
          { label: "مدين", value: f(dg.statement.debit_total), currency: "EGP" },
          { label: "دائن", value: f(dg.statement.credit_total), currency: "EGP" },
          { label: "رصيد الكشف", value: f(dg.statement.ledger_balance), currency: "EGP" },
        ],
        columns: ["التاريخ", "البيان", "مدين", "دائن"], ...cap(rows), total_row: null,
        source: "customer_statement", as_of: asOf };
    }
    default: return null;
  }
}

const RL = new Map<string, number[]>();
function rateOk(uid: string) {
  const now = Date.now();
  const hits = (RL.get(uid) ?? []).filter((t) => now - t < RL_WINDOW_MS);
  if (hits.length >= RL_LIMIT) { RL.set(uid, hits); return false; }
  hits.push(now);
  RL.set(uid, hits);
  if (RL.size > 500) for (const [k, v] of RL) if (!v.some((t) => now - t < RL_WINDOW_MS)) RL.delete(k);
  return true;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

async function gemini(system: string, user: string, schema: unknown, model: string, ms = 6000) {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: MAX_TOKENS,
          responseMimeType: "application/json",
          responseSchema: schema,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal: AbortSignal.timeout(Math.max(1200, Math.min(6000, ms))),
    },
  ).catch(() => null);
  return r;
}

/* نداء موديل بإعادة محاولة + موديل بديل */
async function askLLM(system: string, user: string, schema: unknown, budget: { calls: number; tokens: number; deadline?: number }) {
  if (budget.calls >= MAX_LLM_CALLS) return { error: "llm_budget" };
  if (budget.deadline && Date.now() > budget.deadline) return { error: "deadline" };
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      budget.calls++;
      const left = budget.deadline ? budget.deadline - Date.now() : 6000;
      const r = await gemini(system, user, schema, model, left);
      if (!r) { await new Promise((res) => setTimeout(res, 250)); continue; }
      if (r.ok) {
        const d = await r.json();
        budget.tokens += Number(d?.usageMetadata?.totalTokenCount ?? 0);
        const raw = d?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        try { return { result: JSON.parse(raw), model }; } catch {
          /* لو الرد فيه كلام حوالين الـJSON، بنستخرج أول كائن منه */
          const m = raw.match(/\{[\s\S]*\}/);
          if (m) { try { return { result: JSON.parse(m[0]), model }; } catch { /* كمّل */ } }
          continue;
        }
      }
      await r.text();
      if (r.status !== 429 && r.status !== 503 && r.status !== 500) return { error: "llm_" + r.status };
      await new Promise((res) => setTimeout(res, 350 * (attempt + 1)));
    }
  }
  return { error: "llm_unavailable" };
}

/* تنفيذ استعلام قراءة بصلاحية المستخدم نفسه */
async function runTool(tool: string, args: Record<string, unknown>, auth: string) {
  const spec = CATALOG.find((c) => c.tool === tool);
  if (!spec) return { error: "tool_not_allowed" };
  const clean: Record<string, unknown> = {};
  for (const k of spec.args) {
    const v = args?.[k];
    if (v !== null && v !== undefined && v !== "") clean[k] = v;
  }
  /* أي معرّف لازم يكون UUID حقيقي — الاسم مش معرّف */
  const ID_ARGS = ["p_id", "p_customer", "p_supplier"];
  for (const k of ID_ARGS) {
    if (clean[k] != null && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-/.test(String(clean[k]))) delete clean[k];
  }
  /* p_month لوحده مش مقبول — لازم معاه p_date */
  if (clean.p_month && !clean.p_date) clean.p_date = new Date().toISOString().slice(0, 10);

  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RPC_TIMEOUT_MS);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${tool}`, {
      method: "POST",
      headers: {
        apikey: ANON,
        Authorization: auth,
        "Content-Type": "application/json",
        "Accept-Profile": "api",
        "Content-Profile": "api",
      },
      body: JSON.stringify(clean),
      signal: ctl.signal,
    });
    const text = await r.text();
    const ms = Date.now() - t0;
    if (!r.ok) return { tool, args: clean, error: "rpc_" + r.status, detail: text.slice(0, 200), ms };
    let data: unknown = null;
    try { data = JSON.parse(text); } catch { return { tool, args: clean, error: "bad_json", ms }; }
    const rows = Array.isArray(data) ? data : (data && Array.isArray((data as any).rows) ? (data as any).rows : null);
    const total = rows ? rows.length : (data == null ? 0 : 1);
    const sliced = rows ? rows.slice(0, MAX_ROWS) : data;
    return { tool, args: clean, ms, row_count: total, truncated: rows ? total > MAX_ROWS : false, data: sliced, full: data };
  } catch (e) {
    return { tool, args: clean, error: String(e).includes("abort") ? "timeout" : "exception", ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

/* كل رقم في الإجابة لازم يكون موجود في بيانات الاستعلام */
function numbersIn(text: string): number[] {
  const norm = String(text).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const out: number[] = [];
  for (const m of norm.matchAll(/\d[\d,٬]*(?:\.\d+)?/g)) {
    const v = Number(m[0].replace(/[٬,]/g, ""));
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

function numbersInData(data: unknown): Set<number> {
  const set = new Set<number>();
  const walk = (v: unknown) => {
    if (v == null) return;
    if (typeof v === "number") { set.add(Math.round(v * 100) / 100); return; }
    if (typeof v === "string") {
      for (const n of numbersIn(v)) set.add(Math.round(n * 100) / 100);
      const d = Date.parse(v);
      if (!Number.isNaN(d)) return;
      return;
    }
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (typeof v === "object") { for (const x of Object.values(v as any)) walk(x); }
  };
  walk(data);
  return set;
}

/* ملخص احتياطي مبني بالكود من الصفوف — بدون أي دور للموديل */
function composeFromRows(data: any): string {
  const rows = Array.isArray(data?.rows) ? data.rows : (Array.isArray(data) ? data : null);
  if (!rows) return "";
  if (!rows.length) return "الاستعلام رجع صفر صفوف — مفيش بيانات.";
  const fmt = (n: any) => Number(n || 0).toLocaleString("en-US");
  const lines = rows.slice(0, 6).map((r: any) => {
    const day = r.date || r.d || r.collection_date || r.due_date || "";
    const kind = r.kind || r.invoice_no || r.customer_name || r.name || "";
    const amt = r.debit ?? r.amount ?? r.overdue ?? r.open ?? 0;
    return [day, kind, amt ? fmt(amt) : ""].filter(Boolean).join(" · ");
  });
  const tail = data?.ledger_balance != null ? " · رصيد الكشف: " + fmt(data.ledger_balance) : "";
  return lines.join("\n") + tail;
}

function answerGrounded(answer: string, data: unknown): { ok: boolean; stray: number[] } {
  const allowed = numbersInData(data);
  const stray: number[] = [];
  for (const n of numbersIn(answer)) {
    if (n < 100 && Number.isInteger(n)) continue;            // أرقام صغيرة زي «٣ بنود» أو «٢٠٢٦» مسموحة كصياغة
    const hit = allowed.has(Math.round(n * 100) / 100) ||
      [...allowed].some((a) => Math.abs(a - n) <= Math.max(0.5, Math.abs(a) * 0.0001));
    if (!hit) stray.push(n);
  }
  return { ok: stray.length === 0, stray };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
    const who = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { Authorization: auth, apikey: ANON } });
    if (!who.ok) return json({ error: "unauthorized" }, 401);
    const me = await who.json().catch(() => ({}));
    const uid = String((me && me.id) || "");
    if (!uid) return json({ error: "unauthorized" }, 401);
    if (!rateOk(uid)) return json({ error: "rate_limited", limit: RL_LIMIT, window_seconds: 60 }, 429);
    if (!GEMINI_KEY) return json({ error: "missing_key" }, 503);

    const body = await req.json();
    const question = String(body.question ?? "").slice(0, 400);
    if (!question.trim()) return json({ error: "empty" }, 400);
    const today = String(body.today ?? "").slice(0, 10);

    const budget = { calls: 0, tokens: 0, deadline: Date.now() + DEADLINE_MS };
    let compactNote = "";
    const calls: any[] = [];
    const t0 = Date.now();

    /* طلب عملية كتابة: عرض بديل فورًا، بدون أي نداء موديل — ممنوع الرفض الجاف */
    const WRITE_REQ = /(أضف|اضف|ضيف|أضيف|اضيف|سجل|سجّل|عدّل|عدل|احذف|امسح|اعمل|أنشئ|انشئ|ارفع|ضاعف|حول)/;
    if (WRITE_REQ.test(question)) {
      const what = /عميل/.test(question) ? "عميل جديد" : /مورد/.test(question) ? "مورد جديد"
        : /فاتور/.test(question) ? "فاتورة" : /مصروف|بنزين|كهرب/.test(question) ? "مصروف"
        : /تحصيل|قبض/.test(question) ? "تحصيل" : /شيك/.test(question) ? "شيك" : "العملية";
      return json({ ok: true, kind: "offer", reply: "مش بسجلها لوحدي — أقدر أجهّزلك " + what + " وتوافق عليها قبل ما تتسجل.",
        suggestions: ["أجهّز " + what, "أشوف المتأخرات", "أشوف الخزينة"],
        needs_clarification: false, tool_calls: [], raw: null, grounded: true, ms: Date.now() - t0 });
    }

    /* الوضع المختصر: ملخص محسوب بكود + نداء موديل واحد */
    if (body.mode !== "full") {
      const digest = await buildDigest(auth, today, question, pickSections(question));
      const dg: any = digest;
      const lines = [
        "تاريخ اليوم: " + today,
        "عدد العملاء: " + dg.customers.count,
        "إجمالي المستحق المفتوح لكل العملاء: " + dg.customers.open_total,
        "إجمالي المتأخرات لكل العملاء: " + dg.customers.overdue_total,
        dg.customers.top_overdue.length
          ? "العملاء اللي عليهم تأخير (الأكبر أولًا): " + dg.customers.top_overdue.map((x: any) => `${x.name} = ${x.overdue}`).join(" · ")
          : "مفيش عملاء عليهم تأخير",
        dg.customers.last_collection_by_customer.length
          ? "آخر تحصيل لكل عميل (تاريخ فقط، مش مبلغ): " + dg.customers.last_collection_by_customer.map((x: any) => `${x.name} = ${x.last_collection}`).join(" · ")
          : "مفيش أي تحصيل مسجل لأي عميل",
        "المبيعات (فواتير مصدرة) في شهر " + dg.sales_invoices.this_month.month + ": " + dg.sales_invoices.this_month.total + " (" + dg.sales_invoices.this_month.count + " فاتورة)",
        "المبيعات (فواتير مصدرة) في شهر " + dg.sales_invoices.last_month.month + ": " + dg.sales_invoices.last_month.total + " (" + dg.sales_invoices.last_month.count + " فاتورة)",
        dg.sales_invoices.top_customers.length
          ? "مبيعات الشهر لكل عميل (الأكبر أولًا): " + dg.sales_invoices.top_customers.map((c: any) => c.name + " = " + c.total).join(" · ")
          : "مفيش فواتير مبيعات الشهر ده",
        "فرق المبيعات بين الشهرين: " + dg.sales_invoices.delta + " · النسبة: " + (dg.sales_invoices.pct_change == null ? "مش محسوبة" : dg.sales_invoices.pct_change + "%"),
        "المصروفات في شهر " + dg.expenses.this_month.month + ": " + dg.expenses.this_month.total + " (" + dg.expenses.this_month.count + " بند)" + (dg.expenses.this_month.top_types.length ? " · أكبرها: " + dg.expenses.this_month.top_types.map((t: any) => t.type + " = " + t.total).join(" · ") : ""),
        "المصروفات في شهر " + dg.expenses.last_month.month + ": " + dg.expenses.last_month.total,
        "فرق المصروفات بين الشهرين: " + dg.expenses.delta + " · النسبة: " + (dg.expenses.pct_change == null ? "مش محسوبة" : dg.expenses.pct_change + "%"),
        "التحصيل في شهر " + dg.collections.this_month.month + ": " + dg.collections.this_month.total,
        "التحصيل في شهر " + dg.collections.last_month.month + ": " + dg.collections.last_month.total,
        "فرق التحصيل بين الشهرين: " + dg.collections.delta + " · النسبة: " + (dg.collections.pct_change == null ? "مش محسوبة" : dg.collections.pct_change + "%"),
        "عدد الموردين: " + dg.suppliers_count,
        dg.balances.accounts.length
          ? "أرصدة الخزينة والبنوك من الداشبورد (الاسم | العملة | الرصيد): " + dg.balances.accounts.map((a: any) => `${a.name} | ${a.currency} | ${a.balance}`).join(" · ") + " · الإجمالي: " + dg.balances.total
          : "مفيش أرصدة مسجلة في دفتر الأستاذ للخزينة أو البنوك",
        "أعمار المتأخرات: 1-30 يوم = " + (dg.aging?.bands?.["1-30"] ?? 0) + " · 31-60 = " + (dg.aging?.bands?.["31-60"] ?? 0) + " · 61-90 = " + (dg.aging?.bands?.["61-90"] ?? 0) + " · +90 = " + (dg.aging?.bands?.["90+"] ?? 0) + " · الإجمالي " + (dg.aging?.total ?? 0) + " على " + (dg.aging?.count_total ?? 0) + " عميل",
        "شيكات مستحقة خلال ٧ أيام: " + dg.checks_7,
        "التسهيلات المتاحة: " + dg.facility_available + " · النقد الآمن: " + dg.safe_cash + " · المركز المؤكد: " + dg.position_verified,
        "مستحقات العملاء (إجمالي): " + dg.receivables,
        dg.banks.length ? "الحسابات البنكية (الاسم | العملة): " + dg.banks.map((b: any) => `${b.name} | ${b.currency}`).join(" · ") 
          : "مفيش حسابات بنكية",
        "المستحقات القادمة خلال ٧ أيام: عدد " + dg.upcoming_dues_7d.count + " · إجمالي " + dg.upcoming_dues_7d.amount,
        dg.statement
          ? "كشف حساب " + dg.statement.customer + " (آخر سنة): صفوف " + dg.statement.row_count + " · مدين " + dg.statement.debit_total + " · دائن " + dg.statement.credit_total + " · رصيد الكشف " + dg.statement.ledger_balance + " · الحركات: " + dg.statement.rows.map((r: any) => `${r.date} ${r.kind || ""} ${r.debit ? "مدين " + r.debit : "دائن " + r.credit}`).join(" · ")
          : "مفيش كشف حساب في الملخص (السؤال مذكرش اسم عميل موجود في القائمة)",
      ];
      let c = await askLLM(COMPACT_SYSTEM,
        ["الملخص (كل رقم فيه محسوب من قاعدة البيانات):", ...lines.map((l) => "- " + l), "السؤال: " + question].join("\n"),
        COMPACT_SCHEMA, budget);
      if (!c.result) c = await askLLM(COMPACT_SYSTEM,
        ["الملخص (كل رقم فيه محسوب من قاعدة البيانات):", ...lines.map((l) => "- " + l), "السؤال: " + question].join("\n"),
        COMPACT_SCHEMA, budget);
      const cr: any = c.result;
      /* لو الموديل رد بجملة فيها رقم مش من الملخص، بنبني الجملة من التقرير بالكود */
      if (cr && cr.can_answer && cr.report_kind && cr.report_kind !== "none") {
        const rk0 = String(cr.report_kind);
        const rep0 = normalizeKpis(buildReport(rk0, digest, today));
        const g0 = cr.answer ? answerGrounded(String(cr.answer), digest) : { ok: false };
        if (rep0 && !g0.ok) {
          const k = rep0.kpis.map((x: any) => `${x.label}: ${x.value}${x.currency ? " " + x.currency : ""}`).join(" · ");
          return json({ ok: true, kind: "report", mode: "compact-template", reply: rep0.title + " — " + k,
            answer: rep0.title + " — " + k, report: rep0, grounded: true, digest,
            tool_calls: [{ tool: "digest", args: {}, row_count: null, ms: 0 }], raw: digest,
            cost: { llm_calls: budget.calls, tokens: budget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
      }
      if (cr && cr.can_answer && typeof cr.answer === "string" && cr.answer.trim()) {
        const g = answerGrounded(cr.answer, digest);
        if (g.ok) {
          const rk = String(cr.report_kind || "none");
          const report = rk === "none" ? null : normalizeKpis(buildReport(rk, digest, today));
          return json({ ok: true, kind: report ? "report" : "chat", mode: "compact",
            reply: cr.answer, answer: cr.answer, report, grounded: true,
            digest, tool_calls: [{ tool: "digest", args: {}, row_count: null, ms: 0 }],
            raw: digest, cost: { llm_calls: budget.calls, tokens: budget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
      }
      /* الملخص مكفاش أو الإجابة فيها رقم غريب → المسار العادي */
      compactNote = c.error ? "llm:" + c.error : (cr ? (cr.can_answer ? "guard:" + JSON.stringify(answerGrounded(String(cr.answer || ""), digest).stray) : "cannot") : "no_result");
    }

    const planPrompt = [
      "تاريخ اليوم: " + today,
      "الكتالوج:",
      ...CATALOG.map((c) => `- ${c.tool}: ${c.desc}${c.args.length ? " (وسائط: " + c.args.join(", ") + ")" : ""}`),
      "السؤال: " + question,
    ].join("\n");

    const plan = await askLLM(PLAN_SYSTEM, planPrompt, PLAN_SCHEMA, budget);
    if (plan.error || !plan.result) {
      if (plan.error === "deadline") return json({ ok: true, reply: "لسه بحسب، ثانية — ابعتلي السؤال تاني حالًا.",
        needs_clarification: true, question: "لسه بحسب، ثانية — ابعتلي السؤال تاني حالًا.",
        tool_calls: [], raw: null, grounded: false, error: "deadline", ms: Date.now() - t0 });
      return json({ ok: true, reply: "مش لاقي السؤال ده في اللي عندي. أقدر أقولك عن العملاء، المتأخرات، المبيعات، المصروفات، التحصيل، الخزينة، الشيكات، أو التسهيلات — تحب أنهي واحد؟",
        needs_clarification: true, question: "مش لاقي السؤال ده في اللي عندي. أقدر أقولك عن العملاء، المتأخرات، المبيعات، المصروفات، التحصيل، الخزينة، الشيكات، أو التسهيلات — تحب أنهي واحد؟",
        tool_calls: [], raw: null, grounded: false, error: plan.error ?? "plan_failed", compact_note: compactNote,
        cost: { llm_calls: budget.calls, tokens: budget.tokens }, ms: Date.now() - t0 });
    }

    const p: any = plan.result;
    if (p.needs_clarification) {
      return json({ ok: true, needs_clarification: true, question: p.question ?? "محتاج توضيح أكتر للسؤال.",
        tool_calls: [], raw: null, cost: { llm_calls: budget.calls, tokens: budget.tokens }, ms: Date.now() - t0 });
    }
    const spec = CATALOG.find((c) => c.tool === p.tool);
    if (!spec) return json({ ok: false, error: "tool_not_allowed", calls, ms: Date.now() - t0 }, 400);

    /* لو الاستعلام محتاج معرّف مش موجود: بنجيب القائمة الأول وبنختار منها */
    let first: any = null;
    if (spec.needs_id) {
      const idKey = spec.tool === "supplier_360" ? "p_supplier" : spec.tool === "customer_statement" ? "p_customer" : "p_id";
      const given = (p.args ?? {})[idKey];
      const isUuid = given != null && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-/.test(String(given));
      if (!isUuid) {
        const listTool = spec.tool === "supplier_360" ? "supplier_directory" : "customers_list";
        const listArgs = listTool === "customers_list" ? { p_q: String(question).slice(0, 60) } : {};
        let listRes = await runTool(listTool, listArgs, auth);
        calls.push(listRes);
        let rows = Array.isArray(listRes.data) ? listRes.data.slice(0, 60) : [];
        /* البحث بنص السؤال ممكن مايرجعش حاجة — بنجيب القائمة كلها ونختار منها */
        if (!rows.length && listTool === "customers_list") {
          listRes = await runTool(listTool, { p_q: "" }, auth);
          calls.push(listRes);
          rows = Array.isArray(listRes.data) ? listRes.data.slice(0, 60) : [];
        }
        const pick = await askLLM(
          "أنت تختار صفًا واحدًا من نتيجة بحث. رجّع JSON: id = معرّف الصف المطابق، أو null لو مفيش تطابق واضح.",
          ["السؤال: " + question, "الصفوف:", JSON.stringify(rows)].join("\n"),
          { type: "OBJECT", properties: { id: { type: "STRING", nullable: true } }, required: ["id"] },
          budget,
        );
        const pickedId = pick.result && (pick.result as any).id;
        if (!pickedId) {
          return json({ ok: true, needs_clarification: true, question: "مش لاقي السجل المطلوب. اكتب الاسم بالظبط زي ما هو في القائمة.",
            tool_calls: calls.map((c) => ({ tool: c.tool, args: c.args, row_count: c.row_count ?? null, ms: c.ms })),
            raw: rows, cost: { llm_calls: budget.calls, tokens: budget.tokens }, ms: Date.now() - t0 });
        }
        first = await runTool(spec.tool, { ...(p.args ?? {}), [idKey]: pickedId }, auth);
        calls.push(first);
      }
    }

    if (!first) { first = await runTool(p.tool, p.args ?? {}, auth); calls.push(first); }

    /* استعلام تاني للمقارنة (حد أقصى واحد) */
    let second: any = null;
    if (p.tool2) { second = await runTool(p.tool2, p.args2 ?? {}, auth); calls.push(second); }

    if (false) {
      const rows = Array.isArray(first.data) ? first.data.slice(0, 40) : [];
      const pick = await askLLM(
        "أنت تختار صفًا واحدًا من نتيجة بحث. رجّع JSON: id = معرّف الصف المطابق، أو null لو مفيش تطابق واضح.",
        ["السؤال: " + question, "الصفوف:", JSON.stringify(rows)].join("\n"),
        {
          type: "OBJECT",
          properties: { id: { type: "STRING", nullable: true }, name: { type: "STRING", nullable: true } },
          required: ["id"],
        },
        budget,
      );
      const id = pick.result && (pick.result as any).id;
      if (id) {
        const target = spec.tool === "supplier_360" ? "p_supplier" : spec.tool === "customer_statement" ? "p_customer" : "p_id";
        const second = await runTool(spec.tool, { ...(p.args ?? {}), [target]: id }, auth);
        calls.push(second);
        first = second;
      }
    }

    if (first.error) {
      return json({ ok: false, error: first.error, detail: first.detail, tool_calls: calls,
        ms: Date.now() - t0, cost: { llm_calls: budget.calls, tokens: budget.tokens } }, 502);
    }

    const answer = await askLLM(
      ANSWER_SYSTEM,
      ["السؤال: " + question,
       "نتيجة الاستعلام (" + first.tool + "):", JSON.stringify(first.data),
       ...(second ? ["نتيجة الاستعلام التاني (" + second.tool + "):", JSON.stringify(second.data)] : [])].join("\n"),
      ANSWER_SCHEMA,
      budget,
    );

    let text = (answer.result && (answer.result as any).answer) || "";
    let grounded = text ? answerGrounded(text, second ? [first.data, second.data] : first.data) : { ok: false, stray: [] };
    let fallback = false;
    if (!text || !grounded.ok) {
      /* الإجابة فيها رقم مش في البيانات → محاولة تانية بتعليمات أضيق، وبعدها رد بشري قصير */
      const retry = await askLLM(
        ANSWER_SYSTEM + "\n8. ممنوع أي رقم مش موجود حرفيًا في النتيجة. لو محتاج، اكتب «مش لاقي» بدل أي رقم.",
        ["السؤال: " + question, "نتيجة الاستعلام (" + first.tool + "):", JSON.stringify(first.data)].join("\n"),
        ANSWER_SCHEMA,
        budget,
      );
      const t2 = (retry.result && (retry.result as any).answer) || "";
      const g2 = t2 ? answerGrounded(t2, second ? [first.data, second.data] : first.data) : { ok: false, stray: [] };
      if (t2 && g2.ok) { text = t2; grounded = g2; } else {
        fallback = true;
        const rows = first.row_count ?? (Array.isArray(first.data) ? first.data.length : 0);
        const composed = composeFromRows(first.data);
        text = composed
          ? "مش هقدر أأكد رقم من البيانات للسؤال ده، لكن دي الصفوف اللي رجعت:\n" + composed
          : "مش هقدر أأكد رقم من البيانات للسؤال ده. الاستعلام رجع " + rows + " صف، وتفاصيله تحت في الأرقام الخام.";
      }
    }

    return json({
      ok: true,
      kind: first.data ? "report" : "chat",
      reply: text,
      answer: text,
      report: first.data ? {
        title: first.tool, subtitle: "حتى " + today,
        kpis: [], columns: [], rows: Array.isArray(first.data) ? first.data.slice(0, 10).map((r: any) => [String(r.name || r.customer_name || r.invoice_no || r.date || ""), String(r.amount ?? r.overdue ?? r.open ?? r.balance ?? "")]) : [],
        rows_total: first.row_count ?? 0, rows_truncated: !!first.truncated,
        source: first.tool, as_of: today,
      } : null,
      grounded: !fallback,
      stray_numbers: fallback ? grounded.stray : [],
      tool_calls: calls.map((c) => ({ tool: c.tool, args: c.args, row_count: c.row_count ?? null, truncated: !!c.truncated, ms: c.ms })),
      raw: first.data,
      row_count: first.row_count ?? null,
      truncated: !!first.truncated,
      cost: { llm_calls: budget.calls, tokens: budget.tokens },
      compact_note: compactNote,
      model: answer.model ?? plan.model,
      ms: Date.now() - t0,
    });
  } catch (e) {
    return json({ error: "exception", detail: String(e).slice(0, 200) }, 500);
  }
});
