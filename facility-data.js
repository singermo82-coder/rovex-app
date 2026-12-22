/* Data access for the credit-facilities module.
   Reads only, through the same REST surface as the rest of the app: it uses
   api.js `headers()` when present, so a signed-in member's JWT and the table's
   RLS policy decide what comes back. Nothing here writes. */

const FacilityData = (() => {
  const N = window.NIZAM;

  function hdr() {
    const base = (typeof headers === "function")
      ? headers()
      : { apikey: N.anonKey, "Content-Type": "application/json" };
    return Object.assign({}, base, { "Accept-Profile": "public" });
  }

  async function get(table, params) {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    const res = await fetch(N.url + "/rest/v1/" + table + qs, { headers: hdr() });
    if (res.status === 404) return { rows: [], missing: true };
    // A table the member cannot read is not an error for this screen: it means
    // the data is served by an api function instead, or is not exposed at all.
    if (res.status === 401 || res.status === 403) return { rows: [], denied: true };
    if (!res.ok) {
      let msg = res.status + " " + res.statusText;
      try { const e = await res.json(); msg = e.message || e.hint || msg; } catch (x) {}
      throw new Error(table + ": " + msg);
    }
    return { rows: await res.json(), missing: false };
  }

  const num = (v) => Number(v || 0);
  const sum = (rows, f) => rows.reduce((a, x) => a + f(x), 0);

  async function load() {
    const out = { missing: [] };

    /* مسار تجريبي (?screen=1): الشاشة كلها من نداء واحد api.credit_facilities_screen
       بدل ١٦ نداء. أي نقص أو خطأ بيرجّع المسار القديم زي ما هو. */
    let single = null;
    if (typeof rpc === "function" && new URLSearchParams(location.search).get("screen") === "1") {
      try { single = await rpc("credit_facilities_screen"); } catch (e) { single = null; }
      if (!single || !Array.isArray(single.facilities)) single = null;
    }
    const jobs = [
      ["facilities", "credit_facilities", { select: "*", order: "legacy_id" }],
      ["guarantees", "facility_guarantees", { select: "*", order: "expiry_date.asc.nullslast" }],
      ["mudarabas", "facility_mudarabas", { select: "*", order: "mudaraba_no" }],
      ["payments", "facility_mudaraba_payments", { select: "*", order: "payment_date" }],
      ["saib", "saib_murabahas", { select: "*", order: "due_date" }],
      ["rates", "adib_profit_rates", { select: "*", order: "effective_date" }],
      ["settlements", "adib_historical_cost_settlements", { select: "*", order: "posting_date" }],
      ["costs", "adib_finance_cost_actual", { select: "*", order: "cost_date" }],
      ["saibPayments", "saib_murabaha_payments", { select: "*", order: "payment_date" }],
      ["settings", "cashflow_settings", { select: "*" }],
      ["banksTable", "bank_accounts", { select: "id,name,currency", order: "name" }],
      ["chequesTable", "bank_future_checks_view", { select: "id,check_no,supplier_id,beneficiary,amount,due_date,status,financing_source", order: "due_date" }, "bank_future_checks"],
      ["plans", "supplier_check_plans", { select: "id,actual_check_id,financing_source,status", order: "id" }],
      ["allocations", "facility_check_payments", { select: "*", order: "id" }],
      ["suppliers", "suppliers", { select: "id,name", order: "name" }]
    ];
    const got = single ? [] : await Promise.all(jobs.map(async (j) => {
      const r = await get(j[1], j[2]);
      /* The trimmed view may not exist yet (or may be renamed): fall back to
         the base table so the cheques screen never goes empty. */
      if ((r.missing || r.denied) && j[3]) return await get(j[3], { select: "*", order: j[2].order });
      return r;
    }));
    jobs.forEach((j, i) => {
      if (single) { out[j[0]] = single[j[0]] || []; return; }
      out[j[0]] = got[i].rows || [];
      if (got[i].missing) out.missing.push(j[1]);
    });

    // Account names and currencies come from the api function the rest of the
    // app uses; the table itself is not granted to members.
    out.banks = [];
    if (single && Array.isArray(single.banks) && single.banks.length) {
      out.banks = single.banks;
    } else {
      if (typeof rpc === "function") {
        try { const list = await rpc("bank_accounts", {}); if (Array.isArray(list)) out.banks = list; } catch (e) {}
      }
      if (!out.banks.length) out.banks = out.banksTable || [];
    }
    out.facility = out.facilities[0] || null;
    out.bankById = new Map(out.banks.map((b) => [String(b.id), b]));
    /* His correction: the bank's Arabic name is بنك سايب. The account row in his
       chart of accounts still spells it ساييب, and that row is his data, not mine
       to rename; the screens print the corrected label. */
    out.displayBankName = (name) => String(name || "").replace(/ساييب|سييب/g, "سايب");
    out.bankName = (id) => {
      const b = out.bankById.get(String(id));
      return b ? out.displayBankName(b.name) + " — " + b.currency : "حساب غير معروف";
    };

    /* Currencies are never added together. Every facility figure here is EGP;
       if a repayment was made from a foreign-currency account it is listed
       separately instead of being folded into the pound total, because the old
       system's habit of summing across currencies is exactly the defect we are
       not repeating. */
    out.fx = { egp: 0, other: [], otherTotal: 0, noAccount: 0 };
    for (const p of out.payments) {
      const b = out.bankById.get(String(p.bank_id));
      if (!b) { out.fx.noAccount += 1; continue; }
      if (b.currency === "EGP") out.fx.egp += num(p.amount);
      else {
        out.fx.otherTotal += num(p.amount);
        out.fx.other.push({ currency: b.currency, account: b.name, amount: num(p.amount), date: p.payment_date });
      }
    }
    const setting = (k) => {
      const r = out.settings.find((s) => s.key === k);
      return r ? num(r.value) : null;
    };
    out.saibLimit = setting("saib_limit");
    out.saibRate = setting("saib_rate");

    // Usage: drawn principal and guarantees are counted separately, because a
    // letter of guarantee consumes the limit without being money drawn.
    const open = (m) => num(m.original_amount) - num(m.paid_amount);
    /* الملغي خارج الحساب: الصف يفضل في السجل، لكنه ما يحجزش من الحد ولا يدخل الإجماليات */
    const adibOpen = out.mudarabas.filter((m) => m.status !== "ملغي" && (num(m.outstanding_amount) > 0 || m.status === "قائم"));
    out.adib = {
      limit: num(out.facility && out.facility.limit_amount),
      parentLimit: num(out.facility && out.facility.parent_limit),
      clean: sum(adibOpen.filter((m) => m.support_type === "Clean"), open),
      semi: sum(adibOpen.filter((m) => m.support_type !== "Clean"), open),
      drawn: sum(adibOpen, open),
      openCount: adibOpen.length,
      totalCount: out.mudarabas.filter((m) => m.status !== "ملغي").length,
      guarantees: sum(out.guarantees.filter((g) => g.status === "قائم" || g.status === "محجوز"),
        (g) => num(g.original_amount) - num(g.settled_amount)),
      guaranteeCount: out.guarantees.filter((g) => g.status === "قائم" || g.status === "محجوز").length
    };
    out.adib.used = out.adib.drawn + out.adib.guarantees;
    out.adib.available = out.adib.limit - out.adib.used;
    out.adib.util = out.adib.limit ? (out.adib.used / out.adib.limit) * 100 : 0;

    /* Cheque allowance: a mudaraba can back cheques up to its original amount,
       less whatever it has already backed. This is his rule (main.py:18471-18473),
       and it is deliberately not the same thing as its paid balance. */
    out.allocatedByMudaraba = new Map();
    for (const a of out.allocations) {
      const k = String(a.mudaraba_id);
      out.allocatedByMudaraba.set(k, (out.allocatedByMudaraba.get(k) || 0) + num(a.amount));
    }
    out.checkAvailable = (m) => Math.max(0, num(m.original_amount) - (out.allocatedByMudaraba.get(String(m.id)) || 0));

    /* A cheque is eligible when its supplier check plan says the ADIB facility
       finances it, which is where his old system kept that tag too. */
    const adibPlanCheques = new Set(out.plans
      .filter((p) => p.financing_source === "adib_facility" && p.actual_check_id)
      .map((p) => String(p.actual_check_id)));
    out.eligibleCheques = out.chequesTable
      .filter((c) => c.status === "معلق" && (c.financing_source === "adib_facility" || adibPlanCheques.has(String(c.id))))
      .filter((c) => !out.allocations.some((a) => String(a.check_id) === String(c.id)))
      .sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || "")));
    out.adibAccounts = out.banks.filter((b) => /أبو ظبي الإسلامي/.test(b.name));
    out.saibAccounts = out.banks.filter((b) => /ساييب|سايب|سييب|SAIB/i.test(b.name))
      .map((b) => Object.assign({}, b, { label: out.displayBankName(b.name) }));
    const supplierName = new Map((out.suppliers || []).map((x) => [String(x.id), x.name]));
    for (const c of out.eligibleCheques) {
      c.payee = supplierName.get(String(c.supplier_id)) || c.beneficiary || "";
    }

    const saibOpen = out.saib.filter((m) => num(m.outstanding_amount) > 0);
    out.saibSummary = {
      limit: out.saibLimit,
      drawn: sum(saibOpen, (m) => num(m.outstanding_amount)),
      openCount: saibOpen.length,
      totalCount: out.saib.length,
      totalAmount: sum(out.saib, (m) => num(m.amount)),
      paid: sum(out.saib, (m) => num(m.paid_amount)),
      cost: sum(out.saibPayments, (p) => num(p.finance_cost))
    };
    out.saibById = new Map(out.saib.map((x) => [String(x.id), x]));
    out.saibSummary.available = out.saibLimit == null ? null : out.saibLimit - out.saibSummary.drawn;
    out.saibSummary.util = out.saibLimit ? (out.saibSummary.drawn / out.saibLimit) * 100 : 0;

    return out;
  }

  /* The engine keys rows by a numeric id, because it came from the old system
     where mudarabas had integer ids. ROVEX uses uuid keys, so each row gets a
     stable surrogate number here and every child row is pointed at it. A child
     row whose mudaraba cannot be found keeps its own value and the engine will
     simply not attach it: nothing is silently dropped from a total. */
  function keyed(d) {
    const key = new Map();
    d.mudarabas.forEach((m, i) => key.set(String(m.id), i + 1));
    const k = (v) => {
      const hit = key.get(String(v));
      if (hit) return hit;
      const n = Number(v);
      return isFinite(n) ? n : 0;
    };
    return {
      key,
      mudarabas: d.mudarabas.map((m, i) => Object.assign({}, m, { id: i + 1, uuid: m.id })),
      payments: d.payments.map((p) => Object.assign({}, p, { mudarabaId: k(p.mudaraba_id) })),
      settlements: d.settlements.map((x) => Object.assign({}, x, { mudarabaId: k(x.mudaraba_id) })),
      costs: d.costs.map((x) => Object.assign({}, x, { mudarabaId: k(x.mudaraba_id) }))
    };
  }

  /* The engine reads the columns the old system used; these are the same rows. */
  function portfolio(d) {
    const p = keyed(d);
    return { mudarabas: p.mudarabas, payments: p.payments, settlements: p.settlements, costs: p.costs, rates: d.rates };
  }

  return { load, portfolio, keyed };
})();
