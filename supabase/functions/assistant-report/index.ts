// ROVEX — assistant-report
// مسار التقرير الحر: لو مفيش استعلام جاهز يغطي السؤال، الموديل يختار جدول وأعمدة
// من كتالوج مسموح، والسيرفر يبني استعلام قراءة (GET) وينفّذه بصلاحية المستخدم نفسه.
// قراءة فقط · whitelist · حد صفوف · timeout · ولو فشل: رد صريح.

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

const MAX_ROWS = 100;
const RPC_TIMEOUT_MS = 8000;
const MAX_TOKENS = 700;
const RL_LIMIT = 30;
const RL_WINDOW_MS = 60_000;

/* ---------- كتالوج مسموح: جداول قراءة وأعمدتها ---------- */
const TABLES: Record<string, { desc: string; cols: Record<string, string> }> = {
  customer_invoices: {
    desc: "فواتير المبيعات للعملاء",
    cols: {
      invoice_no: "رقم الفاتورة", invoice_date: "تاريخ الفاتورة", due_date: "تاريخ الاستحقاق",
      customer_id: "معرّف العميل", amount: "المبلغ", settled_amount: "المسدد", currency: "العملة",
      status: "الحالة", credit_days: "أيام الائتمان", exclude_from_overdue_report: "مستبعد من المتأخرات",
    },
  },
  collections: {
    desc: "التحصيلات من العملاء",
    cols: {
      collection_date: "تاريخ التحصيل", customer_id: "معرّف العميل", amount: "المبلغ",
      currency: "العملة", payment_method: "طريقة الدفع", representative: "المندوب",
      reference_no: "المرجع", status: "الحالة", cancelled_at: "تاريخ الإلغاء",
    },
  },
  expenses: {
    desc: "المصروفات",
    cols: {
      expense_date: "تاريخ المصروف", expense_type: "نوع المصروف", expense_item: "البند",
      beneficiary: "المستفيد", amount: "المبلغ", egp_amount: "المبلغ بالجنيه", currency: "العملة",
      debit_account_code: "كود الحساب المدين", reference_no: "المرجع", voided_at: "تاريخ الإلغاء",
    },
  },
  customers: {
    desc: "العملاء",
    cols: {
      name: "الاسم", representative: "المندوب", status: "الحالة", credit_limit: "حد الائتمان",
      credit_days: "أيام الائتمان", customer_type: "نوع العميل", account_currency: "العملة",
    },
  },
  suppliers: {
    desc: "الموردون",
    cols: {
      name: "الاسم", supply_type: "نوع التوريد", status: "الحالة", credit_days: "أيام الائتمان",
      settlement_currency: "عملة التسوية", payment_method: "طريقة الدفع",
    },
  },
  bank_transactions: {
    desc: "حركات البنوك والخزينة",
    cols: {
      txn_date: "تاريخ الحركة", bank_account_id: "الحساب", amount: "المبلغ", direction: "الاتجاه",
      txn_type: "نوع الحركة", currency: "العملة", egp_amount: "المبلغ بالجنيه",
      description: "الوصف", reference_no: "المرجع",
    },
  },
  supplier_deliveries: {
    desc: "توريدات/مشتريات الموردين (المستحقات للموردين)",
    cols: {
      supplier_id: "المورد", supply_date: "تاريخ التوريد", invoice_no: "رقم الفاتورة",
      invoice_date: "تاريخ الفاتورة", due_date: "تاريخ الاستحقاق", amount: "المبلغ",
      paid_amount: "المدفوع", currency: "العملة", status: "الحالة", supply_type: "نوع التوريد",
    },
  },
  bank_future_checks: {
    desc: "الشيكات (مستقبلية/مستحقة)",
    cols: {
      check_no: "رقم الشيك", due_date: "تاريخ الاستحقاق", issue_date: "تاريخ الإصدار",
      amount: "المبلغ", beneficiary: "المستفيد", supplier_id: "المورد", status: "الحالة",
      cleared_date: "تاريخ التحصيل", financing_source: "مصدر التمويل",
    },
  },
};

const OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike"];

const SYSTEM = `أنت تبني استعلام قراءة واحد داخل ROVEX (نظام محاسبة مصري) لتقرير مش موجود على شاشة.
مخرجك JSON فقط: جدول واحد + أعمدة + فلاتر + ترتيب + حد صفوف.
قواعد صارمة:
1. اختر جدولًا واحدًا فقط من الكتالوج المسموح. ممنوع أي جدول تاني.
2. الأعمدة لازم تكون من أعمدة نفس الجدول بالحرف. ممنوع تأليف عمود.
3. الفلاتر: عمود + عملية من (eq, neq, gt, gte, lt, lte, like, ilike) + قيمة نصية. التواريخ YYYY-MM-DD.
4. limit بين ١ و١٠٠. لو السؤال بيقول «كل» استخدم ١٠٠.
5. ممنوع أي SQL أو `;` أو دوال. إنت بتختار من الكتالوج بس.
6. لو السؤال محتاج جدول مش في الكتالوج → can_build=false مع سبب قصير.
7. title: عنوان عربي قصير للتقرير. columns_ar: أسماء عربية للأعمدة اللي اخترتها بنفس الترتيب.
8. ممنوع تحسب أي رقم بنفسك. لو السؤال محتاج جمع (إجمالي/أكبر/أعلى)، استخدم agg_group (العمود اللي تتجمع عليه، مثال supplier_id) و agg_sum (عمود المبلغ، مثال amount) — السيرفر هو اللي بيجمع.
8b. البحث النصي: استخدم جذر الكلمة في ilike مع % (مثال «كهرب%» بدل «كهرباء»)، لأن البيانات مكتوبة بالعامية أحيانًا.
8c. متفلترش على status إلا لو متأكد من القيم بالظبط — سيب العمود في العرض بدل الفلترة.
8d. لو السؤال عن مقياس مش موجود كعمود في أي جدول مسموح → can_build=false مع سبب واضح، وممنوع تجيب عمود تاني وتحط اسمه.
9. حقل labels: كائن يربط معرّفات (customer_id/supplier_id/bank_account_id) بالاسم العربي من جداول customers/suppliers لو السؤال محتاج عرض الاسم — سيبها فاضية لو مش متأكد.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    can_build: { type: "BOOLEAN" },
    reason: { type: "STRING", nullable: true },
    table: { type: "STRING", enum: Object.keys(TABLES) },
    select: { type: "ARRAY", items: { type: "STRING" } },
    columns_ar: { type: "ARRAY", items: { type: "STRING" } },
    filters: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          col: { type: "STRING" },
          op: { type: "STRING", enum: OPS },
          val: { type: "STRING" },
        },
        required: ["col", "op", "val"],
      },
    },
    order_col: { type: "STRING", nullable: true },
    order_dir: { type: "STRING", enum: ["asc", "desc"] },
    limit: { type: "INTEGER" },
    title: { type: "STRING" },
    agg_group: { type: "STRING", nullable: true },
    agg_sum: { type: "STRING", nullable: true },
  },
  required: ["can_build", "table", "select", "columns_ar", "title", "limit"],
};

const RL = new Map<string, number[]>();
function rateOk(uid: string) {
  const now = Date.now();
  const hits = (RL.get(uid) ?? []).filter((t) => now - t < RL_WINDOW_MS);
  if (hits.length >= RL_LIMIT) { RL.set(uid, hits); return false; }
  hits.push(now); RL.set(uid, hits);
  if (RL.size > 500) for (const [k, v] of RL) if (!v.some((t) => now - t < RL_WINDOW_MS)) RL.delete(k);
  return true;
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function csvEscape(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

async function askLLM(system: string, user: string, schema: unknown) {
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0, maxOutputTokens: MAX_TOKENS, responseMimeType: "application/json", responseSchema: schema, thinkingConfig: { thinkingBudget: 0 } },
        }),
        signal: AbortSignal.timeout(7000),
      }).catch(() => null);
      if (!r) continue;
      if (r.ok) {
        const d = await r.json();
        const raw = d?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        try { return { result: JSON.parse(raw), model }; } catch {
          const m = raw.match(/\{[\s\S]*\}/);
          if (m) { try { return { result: JSON.parse(m[0]), model }; } catch { /* */ } }
          continue;
        }
      }
      await r.text();
      if (r.status !== 429 && r.status !== 503 && r.status !== 500) return { error: "llm_" + r.status };
      await new Promise((res) => setTimeout(res, 300 * (attempt + 1)));
    }
  }
  return { error: "llm_unavailable" };
}

function catalogPrompt() {
  return Object.entries(TABLES).map(([t, v]) =>
    `- ${t} (${v.desc}): ` + Object.entries(v.cols).map(([c, ar]) => `${c}=${ar}`).join(" | ")
  ).join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const t0 = Date.now();
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
    const who = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { Authorization: auth, apikey: ANON } });
    if (!who.ok) return json({ error: "unauthorized" }, 401);
    const me = await who.json().catch(() => ({}));
    const uid = String(me?.id || "");
    if (!uid) return json({ error: "unauthorized" }, 401);
    if (!rateOk(uid)) return json({ error: "rate_limited", limit: RL_LIMIT }, 429);
    if (!GEMINI_KEY) return json({ error: "missing_key" }, 503);

    const body = await req.json();
    const question = String(body.question ?? "").slice(0, 400);
    if (!question.trim()) return json({ error: "empty" }, 400);
    const today = String(body.today ?? "").slice(0, 10);

    const plan = await askLLM(SYSTEM,
      ["تاريخ اليوم: " + today, "الكتالوج المسموح:", catalogPrompt(), "السؤال: " + question].join("\n"),
      SCHEMA);
    if (plan.error || !plan.result) return json({ error: plan.error ?? "plan_failed", ms: Date.now() - t0 }, 502);

    const p: any = plan.result;
    if (!p.can_build) {
      return json({ ok: true, kind: "clarify", reply: "مقدرتش أبني التقرير ده من البيانات المتاحة: " + (p.reason || "مفيش جدول فيه البيانات المطلوبة"),
        needs_clarification: true, question: "مقدرتش أبني التقرير ده من البيانات المتاحة.", ms: Date.now() - t0 });
    }

    /* ---------- تحقق صارم ---------- */
    const spec = TABLES[p.table];
    if (!spec) return json({ ok: false, error: "table_not_allowed", ms: Date.now() - t0 }, 400);
    const cols = Array.isArray(p.select) ? p.select.filter((c: string) => spec.cols[c]) : [];
    if (!cols.length) return json({ ok: false, error: "no_valid_columns" }, 400);
    const filters = (Array.isArray(p.filters) ? p.filters : []).filter((f: any) =>
      f && spec.cols[f.col] && OPS.includes(f.op) && typeof f.val === "string" && !/[;\\]/.test(f.val));
    const orderCol = p.order_col && spec.cols[p.order_col] ? p.order_col : null;
    const aggGroup = p.agg_group && spec.cols[p.agg_group] ? p.agg_group : null;
    const aggSum = p.agg_sum && spec.cols[p.agg_sum] ? p.agg_sum : null;
    const isAgg = !!(aggGroup && aggSum);
    const limit = isAgg ? 1000 : Math.min(MAX_ROWS, Math.max(1, Number(p.limit) || 50));

    const params = new URLSearchParams();
    const selectCols = isAgg ? Array.from(new Set([aggGroup, aggSum])) : cols;
    params.set("select", selectCols.join(","));
    params.set("limit", String(limit));
    for (const f of filters) params.append(f.col, `${f.op}.${f.val}`);
    if (orderCol) params.set("order", `${orderCol}.${p.order_dir === "asc" ? "asc" : "desc"}`);

    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), RPC_TIMEOUT_MS);
    let rows: any[] = [];
    let fetchError = "";
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${p.table}?${params.toString()}`, {
        headers: { apikey: ANON, Authorization: auth, "Accept-Profile": "public" },
        signal: ctl.signal,
      });
      const txt = await r.text();
      if (!r.ok) fetchError = "http_" + r.status + " " + txt.slice(0, 160);
      else { try { rows = JSON.parse(txt); } catch { fetchError = "bad_json"; } }
    } catch (e) {
      fetchError = String(e).includes("abort") ? "timeout" : "exception";
    } finally { clearTimeout(timer); }

    if (fetchError) {
      return json({ ok: true, kind: "clarify", reply: "مقدرتش أبني التقرير ده — الاستعلام فشل.",
        needs_clarification: true, question: "مقدرتش أبني التقرير ده.", error: fetchError, ms: Date.now() - t0 });
    }

    let finalCols = cols;
    let finalColsAr = Array.isArray(p.columns_ar) && p.columns_ar.length === cols.length
      ? p.columns_ar
      : cols.map((c: string) => spec.cols[c]);
    let matrix = rows.map((r) => cols.map((c: string) => (r as any)[c]));

    /* الجمع بالكود — مفيش دور للموديل */
    if (isAgg) {
      const groups = new Map<string, number>();
      for (const r of rows) {
        const k = String((r as any)[aggGroup!] ?? "");
        groups.set(k, Math.round(((groups.get(k) || 0) + (Number((r as any)[aggSum!]) || 0)) * 100) / 100);
      }
      const sorted = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, Math.min(MAX_ROWS, Number(p.limit) || 10));
      finalCols = [aggGroup!, aggSum!];
      finalColsAr = ["المعرّف", "الإجمالي"];
      matrix = sorted.map(([k, v]) => [k, v.toLocaleString("en-US")]);
    }

    const csv = [finalColsAr.map(csvEscape).join(","), ...matrix.map((row) => row.map(csvEscape).join(","))].join("\n");

    return json({
      ok: true,
      kind: "report",
      generated: true,
      reply: (p.title || "التقرير") + " — " + rows.length + " صف",
      report: {
        title: p.title || p.table,
        subtitle: "تقرير مبني على السؤال — " + p.table,
        kpis: [{ label: "عدد الصفوف", value: String(rows.length) }],
        columns: finalColsAr,
        rows: matrix.slice(0, 10),
        rows_total: matrix.length,
        rows_truncated: matrix.length > 10,
        aggregated: isAgg,
        source: p.table,
        generated: true,
        as_of: today,
      },
      export: { filename: p.table + "-" + today + ".csv", mime: "text/csv", content: csv },
      query: { table: p.table, select: cols, filters, order: orderCol ? `${orderCol}.${p.order_dir || "desc"}` : null, limit },
      model: plan.model,
      ms: Date.now() - t0,
    });
  } catch (e) {
    return json({ error: "exception", detail: String(e).slice(0, 200), ms: Date.now() - t0 }, 500);
  }
});
