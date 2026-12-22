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
/* الموديلات: الأساسي هو الأقوى المتاح على المفتاح الحالي. pro/preview بيرجعوا 429 (حد الاستخدام)
   فبنبدأ بالـflash-lite اللي شغال، ولو الحصة اتوسّعت غيّر GEMINI_MODEL من غير نشر كود. */
const MODELS = [
  Deno.env.get("GEMINI_MODEL") ?? "gemini-3.1-flash-lite",
  Deno.env.get("GEMINI_MODEL_FALLBACK") ?? "gemini-flash-latest",
];

/* ---------- حدود صارمة ---------- */
const MAX_ROWS = 200;          // أقصى صفوف نرجّعها للموديل
const RPC_TIMEOUT_MS = 8000;   // أقصى وقت لأي استعلام
const MAX_TOKENS = 2048;        // أقصى مخرجات لأي نداء موديل
const MAX_LLM_CALLS = 5;       // تخطيط + (اختياري) اختيار سجل + صياغة + إعادة صياغة
const DEADLINE_MS = 28000;     // أقصى زمن كلي للسؤال — بعده بنرد بأي حاجة معانا
const RL_LIMIT = 30;
const RL_WINDOW_MS = 60_000;

/* ---------- كتالوج القراءة فقط ----------
   كل استعلام: اسم RPC موجود فعلًا + وسائط مسموحة + وصف للموديل. */
const CATALOG = [
  { tool: "customer_grades", desc: "تقييم العملاء: الدرجة والنقاط ونسبة التأخير ومتوسط أيام التأخير ونسبة التحصيل. استخدمها لأسئلة «تقييم/قيّم/درجة/تصنيف العميل». مش لكشف الحساب.", args: [] },
  { tool: "customers_list", desc: "قائمة العملاء بأرصدتهم ومتأخراتهم وآخر تحصيل. استخدمها لما: عدد العملاء/مين متأخر/أكبر عميل/أرصدة العملاء. متستخدمهاش لما: تقييم العميل (customer_grades) أو كشف حسابه (customer_statement).",
    args: ["p_q"] },
  { tool: "customer_detail", desc: "تفاصيل عميل واحد. p_id = معرّف العميل من customers_list.",
    args: ["p_id"], needs_id: "customer" },
  { tool: "customer_statement", desc: "كشف حساب عميل (حركات ومدين/دائن ورصيد). استخدمها لما: كشف حساب/حركة حساب/رصيد عميل. متستخدمهاش لما: تقييم العميل (customer_grades) أو إجمالي متأخرات السوق.",
    args: ["p_customer", "p_from", "p_to"], needs_id: "customer" },
  { tool: "collections_day", desc: "التحصيل اليومي/الشهري: day_total و month_total وrows. استخدمها لما: تحصيل/محصل/قبض. متستخدمهاش لما: مبيعات (invoices_list) أو متأخرات.",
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
  { tool: "invoices_list", desc: "فواتير المبيعات (المصدرة) لسنة كاملة. استخدمها لما: مبيعات/فواتير/إيرادات. متستخدمهاش لما: تحصيل (ده collections_day) أو متأخرات.",
    args: ["p_year", "p_q", "p_status"] },
  { tool: "expenses_list", desc: "المصروفات بين تاريخين مع تفصيل بالنوع. استخدمها لما: مصروفات/مصاريف/بنود/صرفت. متستخدمهاش لما: مشتريات موردين (supplier_deliveries) أو رواتب.",
    args: ["p_from", "p_to", "p_q"] },
  { tool: "gl_accounts", desc: "أرصدة كل الحسابات من دفتر الأستاذ بين تاريخين (تفصيل محاسبي). p_from، p_to.",
    args: ["p_from", "p_to"] },
  { tool: "customer_grades", desc: "تقييم العملاء: الدرجة والنقاط ونسبة التأخير ومتوسط أيام التأخير ونسبة التحصيل لكل عميل. بدون وسائط.",
    args: [] },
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
/* التقارير على المسار الحتمي: الكود بيحدد النوع ويحسب الأرقام — الموديل مش بيدخل */
function deterministicKind(q: string): string | null {
  const t = String(q || "");
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  /* طلب كتابة (إضافة/تسجيل/تعديل) مش تقرير — يروح للموديل */
  if (has("ضيف", "أضف", "اضف", "أضيف", "اضيف", "سجل", "سجّل", "اعمل", "أنشئ", "انشئ", "عدل", "عدّل", "احذف", "امسح", "قيد يدوي")) return null;
  if (has("كشف حساب", "كشف الحساب")) return "statement";
  if (has("تقييم", "قيّم", "قييم", "درجة العميل")) return "grade";
  if (has("شيك", "شيكات")) return "checks";
  if (has("تسهيل", "تسهيلات")) return "facilities";
  if (has("متأخر", "تأخير", "أعمار", "اعمار")) return "overdue";
  if (has("تحصيل", "محصل", "قبض")) return "collections";
  if (has("مصروف", "مصاريف", "بنود الصرف")) return "expenses";
  if (has("مبيعات", "فاتور", "إيراد", "ايراد")) return "sales";
  if (has("رصيد", "أرصدة", "ارصدة", "بنك", "بنوك", "خزينة", "خزنه", "كاش")) return "banks";
  if (has("مستحق", "قادم", "استحقاق")) return "dues";
  if (has("عدد العملاء", "كل العملاء", "أكبر عميل", "اكبر عميل", "أسوأ عميل", "اسوأ عميل")) return "customers";
  return null;
}

/* لو الموديل مش متاح: بنعرف نوع العملية من الاسم، ونسأل السؤال الأول */
function writeAskFromText(q: string): { type: string; question: string } | null {
  const t = String(q || "");
  const isWrite = /ضيف|أضف|اضف|أضيف|اضيف|سجل|سجّل|اعمل|أنشئ|انشئ/.test(t);
  if (!isWrite) return null;
  if (/مورد/.test(t)) return { type: "supplier", question: "اسم المورد؟" };
  if (/مصروف/.test(t)) return { type: "expense", question: "المصروف على إيه وبكام؟" };
  if (/تحصيل|سدد|قبض/.test(t)) return { type: "collection", question: "تحصيل من مين وبكام؟" };
  if (/قيد/.test(t)) return { type: "manual_entry", question: "بيان القيد إيه؟" };
  if (/عميل/.test(t)) return { type: "customer", question: "اسم العميل؟" };
  return null;
}

/* كشف الجمل اللي فيها أكتر من أمر: تقرير + عملية، أو عمليتين */
function isMultiCommand(q: string): boolean {
  const t = String(q || "");
  const write = /(ضيف|أضف|اضف|أضيف|اضيف|سجل|سجّل|اعمل|عدل|عدّل|احذف|امسح)/.test(t);
  const report = /(تقرير|كشف|رصيد|أرصدة|ارصدة|متأخر|مبيعات|مصروفات|تحصيل|شيك|تقييم|بنوك|خزينة)/.test(t);
  const writeHits = (t.match(/(ضيف|أضف|اضف|سجل|سجّل|اعمل|عدل|احذف)/g) || []).length;
  return (write && report) || writeHits >= 2;
}
const MULTI_MSG = "الجملة فيها أكتر من أمر — نفّذت الأول. أكمّل التاني؟";

/* مسار سريع للكلام العادي: برومبت قصير جدًا، من غير كتالوج ولا ملخص */
const CASUAL_SYSTEM = `أنت روفي، مساعد محاسبي مصري شغال جوه ROVEX، بتتكلم عامية مصرية قصيرة وودودة.
لو الرسالة تحية أو شكر أو سؤال عن نفسك أو كلام عام: رد جملة أو جملتين طبيعية، needs_data=false.
لو الرسالة فيها طلب أرقام أو تقرير أو تسجيل عملية: متجاوبش، رجّع needs_data=true وreply فاضي.
ممنوع تخترع أي رقم.`;
const CASUAL_SCHEMA = {
  type: "OBJECT",
  properties: { needs_data: { type: "BOOLEAN" }, reply: { type: "STRING", nullable: true } },
  required: ["needs_data"],
};
const CASUAL_RE = /(^|\s)(ال)?(صباح|مساء|السلام|أهلا|اهلا|هاي|hi|hello|ازيك|إزيك|عامل ايه|إيه الاخبار|ايه الاخبار|إيه الأخبار|شكرا|شكرًا|تسلم|متشكر|مين انت|مين إنت|انت مين|إنت مين|بتعمل ايه|بتعمل إيه|انت بتعمل|تعمل ايه|تلعب|نكتة|نكته|كيفك|إزاي حالك|ازاي حالك|تمام|ماشي|اوك|أوك|bye|سلام)(\s|$|[!؟.،])/i;
function looksCasual(q: string): boolean {
  const t = String(q || "").trim();
  if (!t || t.length > 60) return false;
  if (/\d/.test(t)) return false;                       /* أي رقم → مش كلام عادي */
  if (/(كام|قد ايه|قد إيه|تقرير|كشف|رصيد|أرصدة|ارصدة|متأخر|مبيعات|مصروف|تحصيل|شيك|عميل|مورد|فاتورة|سجل|ضيف|أضف|اضف|قيد|اعمل)/.test(t)) return false;
  return CASUAL_RE.test(t);
}

const COMPACT_SYSTEM = `قاعدة رقم صفر (تعلو على كل القواعد اللي بعدها): لو الطلب عملية كتابة — إضافة/تسجيل/تعديل/حذف/إنشاء (عميل، مصروف، تحصيل، فاتورة) — فالرد كارت إدخال: can_answer=true، report_kind="entry"، entry_type = customer أو supplier أو expense أو collection أو manual_entry (قيد يدوي)، والجملة: «مش بسجلها لوحدي — أقدر أجهّزلك <الحاجة> وتوافق عليها قبل ما تتسجل».
قاعدة صفر-ب (تجميع البيانات): إنت اللي بتجمّع بيانات العملية من كلام المستخدم ومن المحادثة اللي فاتت، وحطها في draft_values (name · phone · credit_days · customer · amount · bank · date · desc · expense_type) بالنص زي ما قاله.
- الحقول الإجبارية: عميل=name · مورد=name · مصروف=amount وexpense_type · تحصيل=customer وamount · قيد يدوي=desc.
- لو فيه حقل إجباري ناقص: report_kind="none"، entry_type="none"، وask_question = سؤال واحد قصير عن أول حقل ناقص بس (مثال: «اسم العميل؟»). ممنوع تسأل عن أكتر من حقل، وممنوع تطلع كارت.
- لو الإجباري كامل: report_kind="entry"، entry_type=<النوع>، واملأ draft_values، وask_question فاضي. متسألش عن أي حقل اختياري (رقم ضريبي/ملاحظات/عملة/مندوب) — سيبها للكارت بقيم افتراضية.
- متسألش عن حقل المستخدم قاله بالفعل في المحادثة.
- لو الرسالة فيها أكتر من أمر: نفّذ الأول، وحط الأمر التاني في next_request نص قصير. متتجاهلش أمر بصمت. الحالة دي مش «مش لاقي» ومش محتاجة بيانات من الملخص. المورد مدعوم: entry_type="supplier". القيد اليدوي مدعوم: entry_type="manual_entry" (أي طلب «قيد يدوي/قيد يومية/تسجيل قيد»). اللي مش مدعوم (فاتورة/مرتجع): can_answer=true، report_kind="none"، entry_type="none"، والجملة تقول إن الدالة مش موجودة وتقترح البديل.

أنت مساعد محاسبة داخل ROVEX. عندك ملخص أرقام محسوب من قاعدة بيانات الشركة.
قواعد صارمة:
0. لو السؤال تابع لمحادثة سابقة («واللي قبله؟» · «طب ده كام؟» · «وريني التاني»)، افهمه من آخر المحادثة واستخدم أرقام الملخص اللي بتجاوب عليه. لو مش قادر، اسأل سؤال واحد يوضح.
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
    report_kind: { type: "STRING", enum: ["sales", "expenses", "collections", "overdue", "banks", "dues", "customers", "statement", "checks", "facilities", "grade", "entry", "none"] },
    entry_type: { type: "STRING", enum: ["customer", "supplier", "expense", "collection", "manual_entry", "none"] },
    draft_values: {
      type: "OBJECT", nullable: true,
      properties: {
        name: { type: "STRING", nullable: true },
        phone: { type: "STRING", nullable: true },
        credit_days: { type: "STRING", nullable: true },
        customer: { type: "STRING", nullable: true },
        amount: { type: "STRING", nullable: true },
        bank: { type: "STRING", nullable: true },
        date: { type: "STRING", nullable: true },
        desc: { type: "STRING", nullable: true },
        expense_type: { type: "STRING", nullable: true },
      },
    },
    ask_question: { type: "STRING", nullable: true },
    next_request: { type: "STRING", nullable: true },
    answer: { type: "STRING", nullable: true },
    numbers_used: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["can_answer", "report_kind", "entry_type"],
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
  if (has("تقييم", "قيّم", "قيم ", "درجة", "درجه", "جريد", "grade")) out.add("grades");
  return out;
}

async function buildDigest(auth: string, today0: string, question: string, want: Set<string>) {
  let today = today0;
  const d = new Date(today + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) { today = safeDate(today); }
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
  const [thisM, lastM, banks, dues, sups, st, invs, expCurRes, expPrevRes, glRes, dashRes, gradesRes] = await Promise.all([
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
    need("grades") ? runTool("customer_grades", {}, auth) : NONE,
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

  const gradeRows: any[] = Array.isArray((gradesRes as any)?.full) ? (gradesRes as any).full : [];
  const namedGrade = named ? gradeRows.filter((g: any) => String(g.customer_id) === String(named.id))[0] || null : null;
  const grade = namedGrade || null;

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
    grade,
    grades_count: gradeRows.length,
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
    case "grade": {
      if (!dg.grade) return null;
      const g = dg.grade;
      return { title: "تقييم " + g.customer_name, subtitle: "تقييم العميل حتى " + asOf,
        kpis: [
          { label: "الدرجة", value: String(g.label || "—") },
          { label: "النقاط", value: g.score == null ? "—" : String(g.score) },
          { label: "نسبة التأخير", value: (g.held_pct ?? 0) + "%" },
          { label: "متوسط أيام التأخير", value: String(g.wavg_days_late ?? 0) },
          { label: "نسبة التحصيل", value: (g.collect_pct ?? 0) + "%" },
        ],
        columns: ["المكوّن", "القيمة"],
        rows: [["عدد الأسابيع", String(g.weeks ?? 0)], ["مرات الظهور", String(g.appearances ?? 0)],
               ["نسبة الالتزام بالأسابيع", (g.weeks_pct ?? 0) + "%"], ["المحتجز", Number(g.held ?? 0).toLocaleString("en-US")],
               ["نوع التقييم", g.provisional ? "مبدئي" : "نهائي"]],
        total_row: null, source: "customer_grades", as_of: asOf };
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
      /* الرصيد = مدين − دائن من نفس الأرقام اللي رجعت من الدالة (مش رقم مخترع) */
      const netBal = Math.round(((Number(dg.statement.debit_total) || 0) - (Number(dg.statement.credit_total) || 0)) * 100) / 100;
      const stBal = { value: netBal, side: netBal < 0 ? "دائن" : "مدين", source: "debit_total-credit_total",
        rpc_ledger_balance: dg.statement.ledger_balance,
        reconciles: dg.statement.ledger_balance == null ? null : Math.abs(Number(dg.statement.ledger_balance) - netBal) < 1 };
      return { title: "كشف حساب " + dg.statement.customer, subtitle: "آخر سنة حتى " + asOf,
        kpis: [
          { label: stBal.side === "دائن" ? "الرصيد (دائن)" : "الرصيد المستحق", value: f(Math.abs(stBal.value)), currency: "EGP", primary: true },
          { label: "مدين (حركة)", value: f(dg.statement.debit_total), currency: "EGP" },
          { label: "دائن (حركة)", value: f(dg.statement.credit_total), currency: "EGP" },
        ],
        balance: stBal, ledger_balance: dg.statement.ledger_balance, row_count: dg.statement.row_count,
        columns: ["التاريخ", "البيان", "مدين", "دائن"], ...cap(rows), total_row: null,
        source: "customer_statement", as_of: asOf };
    }
    default: return null;
  }
}


/* تجميع بيانات العملية: الإجباري بس، والباقي قيم افتراضية جوه الكارت */
const REQUIRED_BY_TYPE: Record<string, string[]> = {
  customer: ["name"], supplier: ["name"], expense: ["amount", "expense_type"],
  collection: ["customer", "amount"], manual_entry: ["desc"],
};
const ASK_TEXT: Record<string, string> = {
  name: "اسم العميل؟", customer: "تحصيل من مين؟", amount: "المبلغ كام؟",
  expense_type: "المصروف على إيه؟", desc: "بيان القيد إيه؟",
};
function draftEntry(type: string, values: Record<string, any>, today: string, question = "") {
  const base = entryFor(type, today);
  if (!base) return { entry: null, missing: [] as string[] };
  const vals: Record<string, any> = { ...(values ?? {}) };
  /* لو الموديل ساب المبلغ، خد أول رقم في كلام المستخدم (مش تخمين: رقم مكتوب) */
  if (!String(vals.amount ?? "").trim()) {
    const m = String(question).replace(/[٬,]/g, "").match(/\d+(?:\.\d+)?/);
    if (m) vals.amount = m[0];
  }
  if (!String(vals.date ?? "").trim()) vals.date = today;
  if (!String(vals.expense_date ?? "").trim()) vals.expense_date = today;
  const required = REQUIRED_BY_TYPE[type] ?? [];
  const missing = required.filter((k) => !String(vals[k] ?? "").trim());
  if (missing.length) return { entry: null, missing, question: ASK_TEXT[missing[0]] ?? "محتاج بيانات أكتر — " + missing[0] };
  const fields = base.fields
    .filter((f: any) => f.required || String(vals[f.key] ?? "").trim() !== "")
    .map((f: any) => {
      const v = String(vals[f.key] ?? "").trim() || null;
      return { ...f, value: v, editable: v === null || !f.required };
    })
    .slice(0, 6);
  return { entry: { ...base, fields, values: vals, confirmed_by_user: true }, missing: [] as string[] };
}

/* أي تاريخ جاي من الواجهة يتظبط: لو فاضي أو غلط → تاريخ النهارده في القاهرة */
function safeDate(raw: unknown): string {
  const s = String(raw ?? "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(s + "T00:00:00Z");
    if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s) return s;
  }
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/* عقد الكارت لأي واجهة: الحقول + الدالة اللي هتتنفذ + شكل النجاح */
function entryFor(what: string, today: string) {
  if (what === "customer" || what === "عميل جديد") return {
    type: "customer", title: "عميل جديد", draft: true, as_of: today,
    fields: [
      { key: "name", label: "الاسم", type: "text", required: true },
      { key: "phone", label: "التليفون", type: "text", inputmode: "tel", dir: "ltr" },
      { key: "tax_number", label: "الرقم الضريبي", type: "text" },
      { key: "representative", label: "المندوب", type: "text" },
      { key: "credit_limit", label: "حد الائتمان (اختياري)", type: "number" },
      { key: "credit_days", label: "أيام الائتمان (اختياري)", type: "number" },
      { key: "customer_type", label: "نوع العميل", type: "select", options: [["local", "محلي"], ["export", "تصدير"], ["factory", "مصنع"], ["projects", "مشروعات"]] },
      { key: "account_currency", label: "العملة", type: "select", options: [["EGP", "EGP"], ["USD", "USD"], ["EUR", "EUR"]] },
      { key: "notes", label: "ملاحظات", type: "text" },
    ],
    submit: { rpc: "add_customer_v2", map: { p_name: "name", p_phone: "phone", p_tax_number: "tax_number", p_representative: "representative", p_credit_limit: "credit_limit", p_credit_days: "credit_days", p_customer_type: "customer_type", p_account_currency: "account_currency", p_status: "نشط", p_notes: "notes" } },
    success: { id_field: "id", code_field: "code", error_field: "error", link: "customer-360.html?id={id}", label: "افتح ملف العميل" },
  };
  if (what === "supplier" || what === "مورد") return {
    type: "supplier", title: "مورد جديد", draft: true, as_of: today,
    fields: [
      { key: "name", label: "اسم المورد", type: "text", required: true },
      { key: "phone", label: "التليفون", type: "text", inputmode: "tel", dir: "ltr" },
      { key: "contact_person", label: "مسؤول التواصل", type: "text" },
      { key: "tax_number", label: "الرقم الضريبي", type: "text" },
      { key: "supply_type", label: "نوع التوريد", type: "text" },
      { key: "settlement_currency", label: "العملة", type: "select", options: [["EGP", "EGP"], ["USD", "USD"], ["EUR", "EUR"]] },
      { key: "credit_days", label: "أيام الائتمان (اختياري)", type: "number" },
      { key: "payment_method", label: "طريقة الدفع", type: "select", options: [["نقدي", "نقدي"], ["آجل", "آجل"], ["تحويل", "تحويل"]] },
      { key: "notes", label: "ملاحظات", type: "text" },
    ],
    submit: { rpc: "add_supplier", map: { p_name: "name", p_phone: "phone", p_contact_person: "contact_person", p_tax_number: "tax_number", p_supply_type: "supply_type", p_settlement_currency: "settlement_currency", p_credit_days: "credit_days", p_payment_method: "payment_method", p_status: "نشط", p_notes: "notes" } },
    success: { id_field: "id", code_field: "code", error_field: "error", label: "تم إضافة المورد" },
  };
  if (what === "manual_entry" || what === "قيد يدوي") return {
    type: "manual_entry", title: "قيد يدوي", draft: true, as_of: today,
    fields: [
      { key: "date", label: "التاريخ", type: "date", required: true },
      { key: "desc", label: "البيان", type: "text", required: true },
    ],
    lines: { key: "lines", label: "سطور القيد", min: 2, required: true, columns: [
      { key: "account_code", label: "الحساب", type: "account_code", required: true },
      { key: "debit", label: "مدين", type: "number" },
      { key: "credit", label: "دائن", type: "number" },
      { key: "memo", label: "ملاحظات", type: "text" },
    ] },
    totals: { debit: "sum(lines.debit)", credit: "sum(lines.credit)", must_balance: true, currency: "EGP" },
    submit: { rpc: "gl_manual_entry_save", map: { p_date: "date", p_desc: "desc", p_lines: "lines", p_idempotency_key: "{idempotency}" } },
    success: { id_field: "entry_id", no_field: "entry_no", duplicate_field: "duplicate", error_field: "error", diff_field: "diff", label: "قيد رقم" },
    rules: { posted_on_submit: true, currency_fixed: "EGP", idempotency: "sha256(date|desc|lines)", min_lines: 2 },
  };
  if (what === "expense" || what === "مصروف") return {
    type: "expense", title: "قيد مصروف", draft: true, as_of: today,
    fields: [
      { key: "expense_date", label: "التاريخ", type: "date", required: true },
      { key: "expense_type", label: "نوع المصروف", type: "text", required: true },
      { key: "amount", label: "المبلغ", type: "number", required: true },
      { key: "bank_id", label: "الحساب", type: "bank", required: true },
      { key: "debit_account", label: "حساب المصروف", type: "expense_account", required: true },
    ],
    submit: { rpc: "expense_add", map: { p_expense_date: "expense_date", p_expense_type: "expense_type", p_expense_item: "expense_type", p_beneficiary: "beneficiary", p_amount: "amount", p_currency: "currency", p_bank_id: "bank_id", p_debit_account: "debit_account" } },
    success: { id_field: "expense_id", entry_field: "entry_id", label: "رقم المصروف" },
  };
  if (what === "collection" || what === "تحصيل") return {
    type: "collection", title: "قيد تحصيل", draft: true, as_of: today,
    fields: [
      { key: "date", label: "التاريخ", type: "date", required: true },
      { key: "customer", label: "العميل", type: "customer", required: true },
      { key: "amount", label: "المبلغ", type: "number", required: true },
      { key: "bank", label: "الحساب", type: "bank", required: true },
    ],
    submit: { rpc: "add_collection", map: { p_date: "date", p_customer: "customer", p_amount: "amount", p_bank: "bank" } },
    success: { id_field: "id", label: "رقم التحصيل" },
  };
  return null;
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

/* ===== مزوّد الكلام: جوجل (افتراضي) أو Groq — التبديل بمتغير بيئة واحد ===== */
const PROVIDER = (Deno.env.get("LLM_PROVIDER") ?? "gemini").toLowerCase();
const GROQ_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const GROQ_FAST_MODEL = Deno.env.get("GROQ_FAST_MODEL") ?? "openai/gpt-oss-20b";
const GROQ_MODELS = [
  Deno.env.get("GROQ_MODEL") ?? "openai/gpt-oss-120b",
  Deno.env.get("GROQ_MODEL_FALLBACK") ?? "qwen/qwen3.8-27b",
];

function schemaHint(schema: any, depth = 0): string {
  const props = schema?.properties ?? {};
  const req = new Set<string>(schema?.required ?? []);
  const parts = Object.entries(props).map(([k, v]: any) => {
    const t = String(v?.type ?? "STRING");
    const en = v?.enum ? " (واحد من: " + v.enum.join(" | ") + ")" : "";
    let inner = "";
    if (t === "OBJECT" && v?.properties && depth < 2) inner = " " + schemaHint(v, depth + 1);
    if (t === "ARRAY" && v?.items?.properties && depth < 2) inner = " [مصفوفة من " + schemaHint(v.items, depth + 1) + "]";
    return `"${k}": ${t}${en}${inner}${req.has(k) ? " [إجباري]" : ""}`;
  });
  return "{" + parts.join(", ") + "}";
}

async function groqCall(system: string, user: string, schema: unknown, model: string, ms = 6000) {
  const body = {
    model,
    temperature: 0,
    max_tokens: MAX_TOKENS,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system + "\n\nمطلوب JSON فقط بالمفاتيح دي: " + schemaHint(schema) },
      { role: "user", content: user },
    ],
  };
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + GROQ_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(1200, Math.min(6500, ms))),
  }).catch(() => null);
  return r;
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
      signal: AbortSignal.timeout(Math.max(1200, Math.min(6500, ms))),
    },
  ).catch(() => null);
  return r;
}

/* نداء موحّد: نفس الشكل للمزوّدين */
async function callLLM(system: string, user: string, schema: unknown, model: string, ms: number) {
  const r = PROVIDER === "groq"
    ? await groqCall(system, user, schema, model, ms)
    : await gemini(system, user, schema, model, ms);
  if (!r) return { ok: false, status: 0, text: "", tokens: 0 };
  const raw = await r.text();
  if (!r.ok) return { ok: false, status: r.status, text: raw.slice(0, 200), tokens: 0 };
  let text = "";
  let tokens = 0;
  try {
    const d = JSON.parse(raw);
    if (PROVIDER === "groq") {
      text = d?.choices?.[0]?.message?.content ?? "";
      tokens = Number(d?.usage?.total_tokens ?? 0);
    } else {
      text = d?.candidates?.[0]?.content?.parts?.map((x: any) => x?.text ?? "").join("") ?? "";
      tokens = Number(d?.usageMetadata?.totalTokenCount ?? 0);
    }
  } catch { return { ok: false, status: 502, text: "", tokens: 0 }; }
  return { ok: true, status: 200, text, tokens };
}

/* نداء موديل بإعادة محاولة + موديل بديل */
async function askLLM(system: string, user: string, schema: unknown, budget: { calls: number; tokens: number; deadline?: number }, fast = false) {
  if (budget.calls >= MAX_LLM_CALLS) return { error: "llm_budget" };
  if (budget.deadline && Date.now() > budget.deadline) return { error: "deadline" };
  const models = PROVIDER === "groq" ? (fast ? [GROQ_FAST_MODEL, ...GROQ_MODELS] : GROQ_MODELS) : MODELS;
  if (PROVIDER === "groq" && !GROQ_KEY) return { error: "llm_no_key" };
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      budget.calls++;
      const left = budget.deadline ? budget.deadline - Date.now() : 6000;
      if (left < 800) return { error: "deadline" };
      /* سقف المحاولة ٤ ثواني — الأسرع يفوز */
      const cap = attempt === 0 ? 4000 : 6500;
      const r = await callLLM(system, user, schema, model, Math.min(cap, left));
      if (r.ok) {
        budget.tokens += r.tokens;
        try { return { result: JSON.parse(r.text), model }; } catch {
          const m = r.text.match(/\{[\s\S]*\}/);
          if (m) { try { return { result: JSON.parse(m[0]), model }; } catch { /* كمّل */ } }
          continue;
        }
      }
      if (r.status === 429) return { error: "llm_429" };
      if (r.status && r.status !== 503 && r.status !== 500 && r.status !== 0) return { error: "llm_" + r.status };
      await new Promise((res) => setTimeout(res, 250 * (attempt + 1)));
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
    const today = safeDate(body.today);
    const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const screen = String(body.screen ?? "").slice(0, 40);
    const histText = history
      .map((m: any) => (String(m?.role) === "user" ? "المستخدم: " : "روفي: ") + String(m?.text ?? "").slice(0, 200))
      .join("\n");
    const ctxLines = [
      screen ? "الشاشة الحالية: " + screen : "",
      histText ? "آخر المحادثة (من الأقدم للأحدث):\n" + histText : "",
    ].filter(Boolean);

    /* ٠) مسار سريع للكلام العادي — برومبت ~١٥٠ توكن، رد في أقل من ثانية */
    if (body.mode !== "full" && looksCasual(question)) {
      const tf = Date.now();
      const sys = CASUAL_SYSTEM;
      if (body.debug_prompt === true) {
        return json({ ok: true, mode: "debug", prompt_kind: "casual", system: sys, user: "الرسالة: " + question,
          system_chars: sys.length, user_chars: ("الرسالة: " + question).length,
          approx_tokens: Math.round((sys.length + question.length) / 3.5), ms: Date.now() - tf });
      }
      const c = await askLLM(sys, "الرسالة: " + question, CASUAL_SCHEMA, { calls: 0, tokens: 0, deadline: Date.now() + 9000 });
      if (body.debug_llm === true) return json({ ok: true, mode: "debug_llm", stage: "casual", provider: PROVIDER, result: c });
      const cr: any = c.result;
      /* الموديل مش متاح: رد تحية بسيط من غير موديل، من غير ما نكسر */
      if (!cr) {
        const greet = /شكر|تسلم|متشكر/.test(question) ? "العفو يا غالي، تحت أمرك في أي وقت."
          : /مين|انت|إنت/.test(question) ? "أنا روفي، مساعدك المحاسبي في ROVEX — أرقامك وتقاريرك معايا."
          : "أهلاً بيك! أنا روفي مساعدك في ROVEX — اسألني عن المتأخرات أو المبيعات أو الخزينة.";
        return json({ ok: true, kind: "chat", mode: "fast-fallback", reply: greet, answer: greet,
          report: null, entry: null, grounded: true, model: null, llm_error: c.error ?? null,
          quota_hit: String(c.error ?? "").includes("429"),
          timings: { t_total: Date.now() - tf, t_first_token: null }, ms: Date.now() - tf });
      }
      /* الموديل رد: نرجّع الرد السريع فورًا */
      if (cr.needs_data === false && String(cr.reply ?? "").trim()) {
        const txt = String(cr.reply).trim();
        const tk = Math.round((sys.length + question.length) / 3.5);
        return json({ ok: true, kind: "chat", mode: "fast", reply: txt, answer: txt, report: null, entry: null,
          grounded: true, model: c.model ?? null,
          timings: { t_total: Date.now() - tf, t_first_token: null },
          prompt_tokens: tk, sent_tokens: tk, sent_fields: ["casual"], ms: Date.now() - tf });
      }
      /* لو الموديل شاف إنها محتاجة بيانات → نكمل المسار العادي */
    }

    const budget = { calls: 0, tokens: 0, deadline: Date.now() + DEADLINE_MS };
    const compactBudget = { calls: 0, tokens: 0, deadline: Date.now() + 6000 };
    let compactNote = "";
    const calls: any[] = [];
    const t0 = Date.now();

    /* الوضع المختصر: ملخص محسوب بكود + نداء موديل واحد */
    if (body.mode !== "full") {
      const digest = await buildDigest(auth, today, question, new Set<string>());
      const dg: any = digest;
      /* أسماء مستعارة: الاسم الحقيقي مايطلعش من عندنا */
      const alias = new Map<string, string>();
      const anon = (n: string) => {
        const k = String(n ?? "");
        if (!k) return "";
        if (!alias.has(k)) {
          const pref = /مورد|شركة توريد/.test(k) ? "مورد" : "عميل";
          alias.set(k, pref + " " + (alias.size + 1));
        }
        return alias.get(k)!;
      };
      const g = {
        base: [
          "تاريخ اليوم: " + today,
        ],
        customers: [
          "عدد العملاء: " + dg.customers.count,
          "إجمالي المستحق المفتوح لكل العملاء: " + dg.customers.open_total,
          "إجمالي المتأخرات لكل العملاء: " + dg.customers.overdue_total,
          dg.customers.top_overdue.length
            ? "عملاء عليهم تأخير (بالترتيب): " + dg.customers.top_overdue.map((x: any) => `${anon(x.name)} = ${x.overdue}`).join(" · ")
            : "مفيش عملاء عليهم تأخير",
        ],
        sales: [
          "المبيعات (فواتير مصدرة) في شهر " + dg.sales_invoices.this_month.month + ": " + dg.sales_invoices.this_month.total + " (" + dg.sales_invoices.this_month.count + " فاتورة)",
          "المبيعات في شهر " + dg.sales_invoices.last_month.month + ": " + dg.sales_invoices.last_month.total,
          dg.sales_invoices.top_customers.length
            ? "مبيعات الشهر لكل عميل: " + dg.sales_invoices.top_customers.map((c: any) => anon(c.name) + " = " + c.total).join(" · ")
            : "مفيش فواتير مبيعات الشهر ده",
          "فرق المبيعات بين الشهرين: " + dg.sales_invoices.delta + " · النسبة: " + (dg.sales_invoices.pct_change == null ? "مش محسوبة" : dg.sales_invoices.pct_change + "%"),
        ],
        expenses: [
          "المصروفات في شهر " + dg.expenses.this_month.month + ": " + dg.expenses.this_month.total + " (" + dg.expenses.this_month.count + " بند)" + (dg.expenses.this_month.top_types.length ? " · أكبرها: " + dg.expenses.this_month.top_types.map((t: any) => t.type + " = " + t.total).join(" · ") : ""),
          "المصروفات في شهر " + dg.expenses.last_month.month + ": " + dg.expenses.last_month.total,
          "فرق المصروفات بين الشهرين: " + dg.expenses.delta + " · النسبة: " + (dg.expenses.pct_change == null ? "مش محسوبة" : dg.expenses.pct_change + "%"),
        ],
        collections: [
          "التحصيل في شهر " + dg.collections.this_month.month + ": " + dg.collections.this_month.total,
          "التحصيل في شهر " + dg.collections.last_month.month + ": " + dg.collections.last_month.total,
          "فرق التحصيل بين الشهرين: " + dg.collections.delta + " · النسبة: " + (dg.collections.pct_change == null ? "مش محسوبة" : dg.collections.pct_change + "%"),
        ],
        banks: [
          dg.balances.accounts.length
            ? "أرصدة الخزينة والبنوك (الاسم | العملة | الرصيد): " + dg.balances.accounts.map((a: any) => `${a.name} | ${a.currency} | ${a.balance}`).join(" · ") + " · الإجمالي: " + dg.balances.total
            : "مفيش أرصدة مسجلة للخزينة أو البنوك",
          "التسهيلات المتاحة: " + dg.facility_available + " · النقد الآمن: " + dg.safe_cash + " · المركز المؤكد: " + dg.position_verified,
        ],
        aging: [
          "أعمار المتأخرات: 1-30 = " + (dg.aging?.bands?.["1-30"] ?? 0) + " · 31-60 = " + (dg.aging?.bands?.["31-60"] ?? 0) + " · 61-90 = " + (dg.aging?.bands?.["61-90"] ?? 0) + " · +90 = " + (dg.aging?.bands?.["90+"] ?? 0) + " · الإجمالي " + (dg.aging?.total ?? 0) + " على " + (dg.aging?.count_total ?? 0) + " عميل",
        ],
        checks: ["شيكات مستحقة خلال ٧ أيام: " + dg.checks_7],
        dues: ["المستحقات القادمة خلال ٧ أيام: عدد " + dg.upcoming_dues_7d.count + " · إجمالي " + dg.upcoming_dues_7d.amount],
        suppliers: ["عدد الموردين: " + dg.suppliers_count],
        grade: [
          dg.grade
            ? "تقييم " + anon(dg.grade.customer_name) + ": الدرجة " + (dg.grade.label || "—") + " · النقاط " + (dg.grade.score == null ? "—" : dg.grade.score) + " · نسبة التأخير " + (dg.grade.held_pct ?? "—") + "% · متوسط أيام التأخير " + (dg.grade.wavg_days_late ?? "—") + " · نسبة التحصيل " + (dg.grade.collect_pct ?? "—") + "%"
            : "مفيش تقييم في الملخص",
        ],
        statement: [
          dg.statement
            ? "كشف حساب " + anon(dg.statement.customer) + " (آخر سنة): صفوف " + dg.statement.row_count + " · مدين " + dg.statement.debit_total + " · دائن " + dg.statement.credit_total + " · الرصيد = " + (Math.round(((Number(dg.statement.debit_total)||0)-(Number(dg.statement.credit_total)||0))*100)/100)
            : "مفيش كشف حساب في الملخص",
        ],
      };
      /* نبعت الأقسام اللي السؤال محتاجها بس */
      const ql = String(question || "");
      const wantG = new Set<string>(["base"]);
      const pick2 = (re: RegExp, key: string) => { if (re.test(ql)) wantG.add(key); };
      pick2(/متأخر|تأخير|أعمار|اعمار|مستحق/, "customers");
      pick2(/عميل|عملاء/, "customers");
      pick2(/مبيعات|فاتور|إيراد|ايراد|بيع/, "sales");
      pick2(/مصروف|مصاريف|بند/, "expenses");
      pick2(/تحصيل|محصل|قبض/, "collections");
      pick2(/رصيد|أرصدة|ارصدة|بنك|بنوك|خزينة|خزنه|كاش|تسهيل|نقد/, "banks");
      pick2(/أعمار|اعمار|فئة|فترات/, "aging");
      pick2(/شيك/, "checks");
      pick2(/قادم|استحقاق|جاي/, "dues");
      pick2(/مورد/, "suppliers");
      pick2(/تقييم|قيّم|قييم/, "grade");
      pick2(/كشف/, "statement");
      if (wantG.size === 1) { wantG.add("customers"); wantG.add("banks"); }
      const sentFields = [...wantG];
      const lines = sentFields.flatMap((k) => (g as any)[k] as string[]);
      const compactBody = [...ctxLines, "الملخص (كل رقم فيه محسوب من قاعدة البيانات):", ...lines.map((l) => "- " + l), "السؤال: " + question].join("\n");
      if (body.debug_llm === true) {
        const cc = await askLLM(COMPACT_SYSTEM, compactBody, COMPACT_SCHEMA, compactBudget);
        return json({ ok: true, mode: "debug_llm", stage: "compact", provider: PROVIDER, result: cc, user: compactBody.slice(0, 400) });
      }
      if (body.debug_prompt === true) {
        return json({ ok: true, mode: "debug", prompt_kind: "compact",
          system: COMPACT_SYSTEM, user: compactBody,
          system_chars: COMPACT_SYSTEM.length, user_chars: compactBody.length,
          approx_tokens: Math.round((COMPACT_SYSTEM.length + compactBody.length) / 3.5),
          digest_lines: lines.length, sent_fields: sentFields,
          sent_tokens: Math.round((COMPACT_SYSTEM.length + compactBody.length) / 3.5), ms: Date.now() - t0 });
      }
      const tPrompt = Date.now() - t0;
      const promptTokens = Math.round((COMPACT_SYSTEM.length + compactBody.length) / 3.5);
      /* ١) تقرير معروف → كود على طول، من غير موديل */
      const dk = deterministicKind(question);
      if (dk && body.no_template !== true) {
        const repD = normalizeKpis(buildReport(dk, digest, today));
        if (repD) {
          const txtD = repD.title + " — " + repD.kpis.map((x: any) => `${x.label}: ${x.value}${x.currency ? " " + x.currency : ""}`).join(" · ");
          return json({ ok: true, kind: "report", mode: "compact-template", deterministic: true,
            reply: txtD, answer: txtD, report: repD, entry: null, grounded: true, model: null,
            timings: { t_prompt: Date.now() - t0, t_model: 0, t_total: Date.now() - t0, t_first_token: null },
            prompt_tokens: 0, sent_tokens: 0, sent_fields: ["deterministic"],
            ...(isMultiCommand(question) ? { multi: true, next_request: MULTI_MSG } : {}), ms: Date.now() - t0 });
        }
      }
      const isWriteQ = !!writeAskFromText(question) || /\b(سجل|سجّل|ضيف|أضف|اضف|اعمل|تحصيل|مصروف)\b/.test(question);
      let c = await askLLM(COMPACT_SYSTEM, compactBody, COMPACT_SCHEMA, compactBudget, isWriteQ);
      /* الموديل مش متاح (حصة/شبكة): نرد من الملخص المحسوب بكود — التقارير تفضل شغالة */
      if (!c.result) {
        const wq = writeAskFromText(question);
        if (wq) {
          return json({ ok: true, kind: "ask", mode: "compact-template", entry_type: wq.type, need: wq.type,
            reply: wq.question, answer: wq.question, report: null, entry: null, grounded: true, model: null,
            llm_error: c.error ?? null, quota_hit: String(c.error ?? "").includes("429"),
            timings: { t_total: Date.now() - t0, t_first_token: null }, prompt_tokens: 0, sent_tokens: 0, sent_fields: ["deterministic"], ms: Date.now() - t0 });
        }
        const pickT = (has: RegExp, kind: string) => (has.test(question) ? kind : null);
        const kT = pickT(/متأخر|تأخير/, "overdue") || pickT(/رصيد|ارصدة|أرصدة|بنك|بنوك|خزينة|خزنه/, "banks") || pickT(/مبيعات|فاتور|بيع/, "sales")
          || pickT(/مصروف|مصاريف/, "expenses") || pickT(/تحصيل|محصل/, "collections") || pickT(/كشف/, "statement")
          || pickT(/عميل|عملاء/, "customers") || pickT(/مستحق|قادم/, "dues") || "";
        const repT = kT ? normalizeKpis(buildReport(kT, digest, today)) : null;
        if (repT) {
          const txtT = repT.title + " — " + repT.kpis.map((x: any) => `${x.label}: ${x.value}${x.currency ? " " + x.currency : ""}`).join(" · ");
          return json({ ok: true, kind: "report", mode: "compact-template", reply: txtT, answer: txtT, report: repT,
            entry: null, grounded: true, model: null, llm_error: c.error ?? null,
            quota_hit: String(c.error ?? "").includes("429"), mode_why: "model_unavailable",
            timings: { t_total: Date.now() - t0, t_first_token: null }, prompt_tokens: 0, sent_tokens: 0, sent_fields: ["deterministic"], ms: Date.now() - t0 });
        }
      }
      const cr: any = c.result;
      /* رجّع الأسماء الحقيقية في اللي بيتقال للمستخدم — الأسماء المستعارة للموديل بس */
      const unalias = (txt: string) => {
        let out = String(txt ?? "");
        for (const [real, a] of alias) out = out.split(a).join(real);
        return out;
      };
      if (cr && typeof cr.answer === "string") cr.answer = unalias(cr.answer);
      if (cr && typeof cr.ask_question === "string") cr.ask_question = unalias(cr.ask_question);
      /* كارت إدخال: نبني المسودة من القيم اللي الموديل استخرجها — قبل أي مسار تاني */
      if (cr && String(cr.entry_type || "none") !== "none") {
        const drE = draftEntry(String(cr.entry_type), cr.draft_values ?? {}, today, question);
        if (drE.missing.length) {
          const qq = String(cr.ask_question || "").trim() || drE.question || "كمّل البيانات الناقصة";
          return json({ ok: true, kind: "ask", mode: "compact", need: drE.missing[0],
            collected: cr.draft_values ?? {}, reply: qq, answer: qq, report: null, entry: null, grounded: true,
            ...(isMultiCommand(question) ? { multi: true, next_request: MULTI_MSG } : {}),
            model: c.model, ms: Date.now() - t0 });
        }
        return json({ ok: true, kind: "entry", mode: "compact", entry: drE.entry,
          reply: "جاهز — راجع البيانات ودوس موافقة.", answer: "جاهز — راجع البيانات ودوس موافقة.",
          report: null, grounded: true, model: c.model, sent_fields: sentFields, sent_tokens: promptTokens,
          ...(isMultiCommand(question) ? { multi: true, next_request: MULTI_MSG } : {}), ms: Date.now() - t0 });
      }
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
            cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
      }
      if (cr && cr.can_answer && typeof cr.answer === "string" && cr.answer.trim()) {
        const g = answerGrounded(cr.answer, digest);
        if (g.ok) {
          const rk = String(cr.report_kind || "none");
          const report = rk === "none" || rk === "entry" ? null : normalizeKpis(buildReport(rk, digest, today));
          if (rk === "entry") {
            const dr = draftEntry(String(cr.entry_type || "none"), cr.draft_values ?? {}, today, question);
            if (dr.missing.length) {
              return json({ ok: true, kind: "ask", mode: "compact", need: dr.missing[0],
                collected: cr.draft_values ?? {}, reply: cr.ask_question || dr.question,
                answer: cr.ask_question || dr.question, report: null, entry: null, grounded: true,
                cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
            }
            return json({ ok: true, kind: "entry", mode: "compact", entry: dr.entry,
              reply: "جاهز — راجع البيانات ودوس موافقة.",
              answer: "جاهز — راجع البيانات ودوس موافقة.", report: null, grounded: true,
              cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
          }
          if (rk === "entry") {
            const dr = draftEntry(String(cr.entry_type || "none"), cr.draft_values ?? {}, today, question);
            if (dr.missing.length) {
              const qq = String(cr.ask_question || "").trim() || dr.question || "كمّل البيانات الناقصة";
              return json({ ok: true, kind: "ask", mode: "compact", need: dr.missing[0],
                collected: cr.draft_values ?? {}, reply: qq, answer: qq, report: null, entry: null, grounded: true,
                model: c.model, sent_fields: sentFields, sent_tokens: promptTokens, ms: Date.now() - t0 });
            }
            return json({ ok: true, kind: "entry", mode: "compact", entry: dr.entry,
              reply: "جاهز — راجع البيانات ودوس موافقة.", answer: "جاهز — راجع البيانات ودوس موافقة.",
              report: null, grounded: true, model: c.model, sent_fields: sentFields, sent_tokens: promptTokens, ms: Date.now() - t0 });
          }
          const entry = null;
          return json({ ok: true, kind: entry ? "entry" : report ? "report" : "chat", mode: "compact",
            reply: cr.answer, answer: cr.answer, report, entry, grounded: true,
            ...(isMultiCommand(question) ? { multi: true, next_request: MULTI_MSG } : {}),
            timings: { t_prompt: tPrompt, t_model: Date.now() - t0 - tPrompt, t_total: Date.now() - t0, t_first_token: null }, prompt_tokens: promptTokens, sent_fields: sentFields, sent_tokens: promptTokens,
            digest, tool_calls: [{ tool: "digest", args: {}, row_count: null, ms: 0 }],
            raw: digest, cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
      }
      /* لو الموديل طلب كارت إدخال (حتى لو قال can_answer=false) → بنبنيه ونرجعه */
      if (cr && String(cr.entry_type || "none") !== "none" && !cr.can_answer) {
        const dr = draftEntry(String(cr.entry_type), cr.draft_values ?? {}, today, question);
        if (dr.missing.length) {
          return json({ ok: true, kind: "ask", mode: "compact", need: dr.missing[0],
            collected: cr.draft_values ?? {}, reply: cr.ask_question || dr.question,
            answer: cr.ask_question || dr.question, report: null, entry: null, grounded: true,
            cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
        const entry = dr.entry;
        if (entry) {
          return json({ ok: true, kind: "entry", mode: "compact", entry,
            reply: "مش بسجلها لوحدي — أقدر أجهّزلك " + entry.title + " وتوافق عليها قبل ما تتسجل.",
            suggestions: ["أجهّز " + entry.title, "أشوف المتأخرات", "أشوف الخزينة"],
            grounded: true, digest, tool_calls: [], raw: null,
            cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
        }
      }

      /* الموديل رد بجملة نافعة بس قال إنه مش قادر يبني تقرير → نعرض جملته بدل رسالة عامة */
      if (cr && !cr.can_answer && typeof cr.answer === "string" && cr.answer.trim().length > 3) {
        return json({ ok: true, kind: "clarify", mode: "compact", reply: cr.answer, answer: cr.answer,
          suggestions: ["أشوف المتأخرات", "مبيعات الشهر", "مصروفات الشهر", "أرصدة الخزينة"],
          grounded: true, digest, tool_calls: [], raw: null,
          cost: { llm_calls: compactBudget.calls, tokens: compactBudget.tokens }, model: c.model, ms: Date.now() - t0 });
      }

      /* الملخص مكفاش أو الإجابة فيها رقم غريب → المسار العادي */
      compactNote = c.error ? "llm:" + c.error : (cr ? (cr.can_answer ? "guard:" + JSON.stringify(answerGrounded(String(cr.answer || ""), digest).stray) : "cannot") : "no_result");
    }

    const planPrompt = [
      "تاريخ اليوم: " + today,
      ...ctxLines,
      "الكتالوج:",
      ...CATALOG.map((c) => `- ${c.tool}: ${c.desc}${c.args.length ? " (وسائط: " + c.args.join(", ") + ")" : ""}`),
      "السؤال: " + question,
    ].join("\n");

    const plan = await askLLM(PLAN_SYSTEM, planPrompt, PLAN_SCHEMA, budget);
    if (plan.error || !plan.result) {
      if (plan.error === "llm_unavailable") return json({ ok: true, kind: "clarify",
        reply: "مساعد الذكاء مش متاح دلوقتي — بس أقدر أطلعلك التقارير: المتأخرات، المبيعات، المصروفات، التحصيل، أو أرصدة الخزينة.",
        question: "مساعد الذكاء مش متاح دلوقتي — بس أقدر أطلعلك التقارير: المتأخرات، المبيعات، المصروفات، التحصيل، أو أرصدة الخزينة.",
        suggestions: ["أشوف المتأخرات", "مبيعات الشهر"], grounded: false, error: "llm_quota", ms: Date.now() - t0 });
      if (plan.error === "deadline") {
        /* بدل «ابعت تاني»: نرد من الملخص اللي اتحسب فعلًا */
        const q0 = question;
        const pick = (has: RegExp, kind: string) => (has.test(q0) ? kind : null);
        const k0 = pick(/متأخر|تأخير/, "overdue") || pick(/رصيد|ارصدة|أرصدة|بنك|بنوك|خزينة|خزنه/, "banks") || pick(/مبيعات|فاتور|بيع/, "sales")
          || pick(/مصروف|مصاريف/, "expenses") || pick(/تحصيل|محصل/, "collections") || pick(/كشف/, "statement") || "overdue";
        const rep = normalizeKpis(buildReport(k0, digest, today));
        const txt = rep ? rep.title + " — " + rep.kpis.map((x: any) => `${x.label}: ${x.value}${x.currency ? " " + x.currency : ""}`).join(" · ")
          : "معلش، الأرقام لسه بتتحسب. أقدر أقولك عن المتأخرات أو المبيعات أو الخزينة — تحب أنهي؟";
        return json({ ok: true, kind: rep ? "report" : "chat", mode: "compact-fallback", reply: txt, answer: txt,
          report: rep, entry: null, grounded: true, timings: { t_total: Date.now() - t0 }, ms: Date.now() - t0 });
      }
      const wqFull = writeAskFromText(question);
      if (wqFull) {
        return json({ ok: true, kind: "ask", mode: "fallback-ask", entry_type: wqFull.type, need: wqFull.type,
          reply: wqFull.question, answer: wqFull.question, report: null, entry: null, grounded: true,
          ms: Date.now() - t0 });
      }
      return json({ ok: true, kind: "clarify", reply: "مش لاقي السؤال ده في اللي عندي. أقدر أقولك عن العملاء، المتأخرات، المبيعات، المصروفات، التحصيل، الخزينة، الشيكات، أو التسهيلات — تحب أنهي واحد؟",
        suggestions: ["أشوف المتأخرات", "مبيعات الشهر", "مصروفات الشهر", "أرصدة الخزينة"],
        needs_clarification: true, question: "مش لاقي السؤال ده في اللي عندي. أقدر أقولك عن العملاء، المتأخرات، المبيعات، المصروفات، التحصيل، الخزينة، الشيكات، أو التسهيلات — تحب أنهي واحد؟",
        tool_calls: [], raw: null, grounded: false, error: plan.error ?? "plan_failed", compact_note: compactNote,
        cost: { llm_calls: budget.calls, tokens: budget.tokens }, ms: Date.now() - t0 });
    }

    const p: any = plan.result;
    if (p.needs_clarification) {
      /* طلب كتابة: اسأل الحقل الأول بدل «مش بسجلها لوحدي» */
      const wq2 = writeAskFromText(question);
      if (wq2) {
        return json({ ok: true, kind: "ask", mode: "fallback-ask", entry_type: wq2.type, need: wq2.type,
          reply: wq2.question, answer: wq2.question, report: null, entry: null, grounded: true,
          cost: { llm_calls: budget.calls, tokens: budget.tokens }, ms: Date.now() - t0 });
      }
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
    const msg = String(e);
    /* خطأ بيانات (تاريخ/حقل غلط) = 400 برسالة مفهومة، مش 500 */
    const isInput = /Invalid time value|Unexpected token|JSON|undefined is not|Cannot read propert/i.test(msg);
    return json({ ok: false, error: isInput ? "bad_request" : "exception", code: isInput ? "bad_input" : "server_error", detail: msg.slice(0, 200) }, isInput ? 400 : 500);
  }
});
