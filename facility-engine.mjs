/**
 * ADIB credit-facility cost engine — parity build v2.
 *
 * This module reproduces the OLD system's behaviour exactly. The reference is
 * the old Flask app (main.py in the archive), functions:
 *   adib_rate_on(conn, d)
 *   adib_simulated_cost(conn, start_date, end_date)
 *   adib_revolving_forecast_cost(conn, start_date, end_date)
 *
 * The rules below are transcribed from that source, including its quirks,
 * which are listed in QUIRKS so nobody "fixes" them by accident. Money is kept
 * in integer piasters and every fraction is exact; the old code accumulates
 * binary floats, so the two agree to the piaster after rounding, and the parity
 * harness reports the residual drift at full precision.
 *
 * Section 6 of the written spec lists components with minus signs. The old code
 * ADDS all of them (see computeActual: grandProfit = simProfit + historical +
 * closing; grandStamp = simStamp + historical; total = grandProfit +
 * grandStamp + actualCosts). 'add' is therefore the behaviour, and it is the
 * only behaviour this module implements; the parity harness also prints the
 * literal-minus reading so the difference is visible.
 */

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const RATE_SCHEDULE = [
  { from: '2026-01-01', annualRateBp: 2200 },
  { from: '2026-11-05', annualRateBp: 2300 },
];

export const DAY_BASIS = 360;
/** Daily profit = balanceCents × rateBp / PROFIT_DEN. */
export const PROFIT_DEN = 100n * BigInt(DAY_BASIS) * 100n; // 3,600,000
/** Relative stamp = originalCents × 0.0005 = originalCents / STAMP_DEN. */
export const STAMP_DEN = 2000n;
/** The old code's balance stop threshold: 0.005 currency units. */
export const ZERO_EPS_CENTS = 0n;

/**
 * QUIRKS — old behaviour that is reproduced on purpose.
 * Q1. Profit only counts for days inside the window (d >= start), but the
 *     balance is rolled forward from the draw date, so payments before the
 *     window still reduce it.
 * Q2. A historical settlement removes its (mudaraba, month) from BOTH computed
 *     profit and computed stamp for that month, for every month, not only the
 *     window's months.
 * Q3. A settlement only exists for this calculation when its POSTING date is
 *     inside the window. A settlement whose period month is inside the window
 *     but whose posting date is outside is ignored, so that month is computed
 *     as if it had never been settled.
 * Q4. Stamp is charged for every calendar month the window touches from the
 *     later of the window start and the draw month, one full month's stamp per
 *     month, regardless of how many days of that month the window covers. A
 *     one-day window therefore charges a whole month's stamp.
 * Q5. Stamp is charged on the ORIGINAL amount even for a mudaraba whose balance
 *     reached zero before the window; profit is zero there, stamp is not.
 *     INHERITED BY DECISION, not a defect we introduced: the owner was shown
 *     this on 17 Dec 2026 and answered "سيبها" — leave it. Keep the behaviour
 *     exactly, do not add a switch that changes the default, do not prorate.
 *     In December 2026 this charges 21,440.27 on the 77 contracts already
 *     settled, out of 47,777.05 of stamp; that is the old system's number and
 *     therefore ours.
 * Q6. The forecast charges a full month's stamp for the month that contains the
 *     last day of the window, and for the month of the first active day.
 * Q7. Nothing is rounded inside the calculation; the old code carries floats to
 *     the end. This module carries exact fractions to the end.
 */

/* ------------------------------------------------------------------ */
/* Exact money and dates                                               */
/* ------------------------------------------------------------------ */

export function toCents(value) {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'object' && 'cents' in value) return BigInt(value.cents);
  let s = typeof value === 'string' ? value.trim() : String(value);
  s = s.replace(/[,\s\u00a0]/g, '');
  let neg = false;
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  const [intPart = '0', fracRaw = ''] = s.split('.');
  const frac = (fracRaw + '00').slice(0, 2);
  const extra = fracRaw.slice(2);
  let cents = BigInt(intPart || '0') * 100n + BigInt(frac || '0');
  if (extra && Number(extra[0]) >= 5) cents += 1n;
  return neg ? -cents : cents;
}

export function centsToString(cents) {
  const n = BigInt(cents);
  const neg = n < 0n;
  const a = neg ? -n : n;
  return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}`;
}

export function roundFraction(num, den, mode = 'half-up') {
  const n = BigInt(num);
  const d = BigInt(den);
  if (d === 0n) throw new Error('division by zero');
  const neg = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  let q = an / ad;
  const r = an % ad;
  if (mode === 'half-up') { if (r * 2n >= ad) q += 1n; }
  else if (mode === 'ceil') { if (r > 0n) q += 1n; }
  else if (mode === 'floor') { if (neg && r > 0n) q += 1n; }
  return neg ? -q : q;
}

/** Exact fraction as a decimal string with `places` digits (no rounding up). */
export function fractionToString(num, den, places = 6) {
  const scale = 10n ** BigInt(places);
  const n = BigInt(num);
  const d = BigInt(den);
  const neg = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const scaled = (an * scale) / ad;
  const whole = scaled / scale;
  const frac = (scaled % scale).toString().padStart(places, '0');
  return `${neg ? '-' : ''}${whole}.${frac}`;
}

/** Minimal exact fraction helpers: {n, d} with bigint parts. */
export function frac(n, d = 1n) { return { n: BigInt(n), d: BigInt(d) }; }
export function fracAdd(a, b) { return { n: a.n * b.d + b.n * a.d, d: a.d * b.d }; }
export function fracAddInt(a, c) { return { n: a.n + BigInt(c) * a.d, d: a.d }; }
export function fracRound(a, mode = 'half-up') { return roundFraction(a.n, a.d, mode); }
export function fracToString(a, places = 6) { return fractionToString(a.n, a.d, places); }

export function dateToMs(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d));
  if (!m) throw new Error(`bad date: ${d}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
export function msToDate(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export const DAY_MS = 86400000;
export const addDays = (date, n) => msToDate(dateToMs(date) + n * DAY_MS);
export const monthKey = (date) => String(date).slice(0, 7);
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function monthStart(date) { return `${monthKey(date)}-01`; }
export function monthEnd(date) {
  const ms = dateToMs(monthStart(date));
  const d = new Date(ms);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return msToDate(next - DAY_MS);
}
export function nextMonthStart(date) {
  const d = new Date(dateToMs(monthStart(date)));
  return msToDate(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
}

/* ------------------------------------------------------------------ */
/* Rates                                                               */
/* ------------------------------------------------------------------ */

/** Build a schedule from old-style rows: [{effective_date, annual_rate}]. */
export function scheduleFromRows(rows) {
  return rows
    .map((r) => ({
      from: String(r.effective_date).slice(0, 10),
      annualRateBp: BigInt(Math.round(Number(r.annual_rate) * 100)),
    }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/** The rate in force on a date: latest effective row at or before it, else 22%. */
export function rateBpForDate(date, schedule = RATE_SCHEDULE) {
  let bp = null;
  for (const row of schedule) if (date >= row.from) bp = row.annualRateBp;
  return bp === null ? 2200n : BigInt(bp); // old default is 22.0
}

/* ------------------------------------------------------------------ */
/* Input normalisation                                                 */
/* ------------------------------------------------------------------ */

/**
 * portfolio: {
 *   mudarabas: [{ id, mudarabaNo, supportType, originalAmount, drawDate,
 *                 createdAt, dueDate, status }],
 *   payments:  [{ id, mudarabaId, amount, paymentDate }],
 *   settlements:[{ mudarabaId, periodMonth, profitAmount, stampAmount,
 *                  closingProfit, postingDate }],
 *   costs:     [{ mudarabaId, costDate, costType, amount }],
 *   rates:     [{ effectiveDate, annualRate }]   // optional, default schedule
 * }
 * Camel-case or the old snake_case column names are both accepted.
 */
export function normalise(portfolio = {}) {
  const pick = (o, ...keys) => {
    for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
    return undefined;
  };
  const mudarabas = (portfolio.mudarabas || []).map((m) => {
    const rawDraw = pick(m, 'drawDate', 'draw_date');
    const createdAt = pick(m, 'createdAt', 'created_at') || '';
    const drawDate = rawDraw ? String(rawDraw).slice(0, 10) : String(createdAt).slice(0, 10);
    return {
      id: Number(pick(m, 'id')),
      mudarabaNo: String(pick(m, 'mudarabaNo', 'mudaraba_no') ?? ''),
      supportType: String(pick(m, 'supportType', 'support_type') ?? ''),
      originalCents: toCents(pick(m, 'originalAmount', 'original_amount') ?? 0),
      drawDate,
      dueDate: pick(m, 'dueDate', 'due_date') || '',
      status: String(pick(m, 'status') ?? ''),
      raw: m,
    };
  }).filter((m) => isDate(m.drawDate));
  const payments = (portfolio.payments || []).map((p) => ({
    id: Number(pick(p, 'id')),
    mudarabaId: Number(pick(p, 'mudarabaId', 'mudaraba_id')),
    amountCents: toCents(pick(p, 'amount') ?? 0),
    date: String(pick(p, 'paymentDate', 'payment_date') || '').slice(0, 10),
  })).filter((p) => isDate(p.date)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
  const settlements = (portfolio.settlements || []).map((s) => ({
    id: Number(pick(s, 'id')),
    mudarabaId: Number(pick(s, 'mudarabaId', 'mudaraba_id')),
    periodMonth: String(pick(s, 'periodMonth', 'period_month') || '').slice(0, 7),
    profitCents: toCents(pick(s, 'profitAmount', 'profit_amount') ?? 0),
    stampCents: toCents(pick(s, 'stampAmount', 'stamp_amount') ?? 0),
    closingProfitCents: toCents(pick(s, 'closingProfit', 'closing_profit') ?? 0),
    postingDate: String(pick(s, 'postingDate', 'posting_date') || '').slice(0, 10),
    notes: String(pick(s, 'notes') ?? ''),
  }));
  const costs = (portfolio.costs || []).map((c) => ({
    id: Number(pick(c, 'id')),
    mudarabaId: Number(pick(c, 'mudarabaId', 'mudaraba_id')),
    date: String(pick(c, 'costDate', 'cost_date') || '').slice(0, 10),
    costType: String(pick(c, 'costType', 'cost_type') ?? ''),
    amountCents: toCents(pick(c, 'amount') ?? 0),
    notes: String(pick(c, 'notes') ?? ''),
  })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
  const rateRows = portfolio.rates || portfolio.profitRates || null;
  const schedule = rateRows && rateRows.length
    ? scheduleFromRows(rateRows.map((r) => ({
        effective_date: r.effectiveDate ?? r.effective_date,
        annual_rate: r.annualRate ?? r.annual_rate,
      })))
    : RATE_SCHEDULE;
  return { mudarabas, payments, settlements, costs, schedule };
}

/* ------------------------------------------------------------------ */
/* Actual calculation (mirrors adib_simulated_cost)                    */
/* ------------------------------------------------------------------ */

/**
 * options: { startDate, endDate, ledger=true, rounding='half-up' }
 * Returns the old function's figures plus a day-by-day and month-by-month
 * audit trail that the old function never exposed.
 */
export function computeActual(portfolio, options = {}) {
  const { mudarabas, payments, settlements, costs, schedule } = normalise(portfolio);
  const start = options.startDate;
  const end = options.endDate;
  if (!isDate(start) || !isDate(end)) throw new Error('startDate and endDate are required (YYYY-MM-DD)');
  const rounding = options.rounding || 'half-up';
  const withLedger = options.ledger !== false;

  // Q3: only settlements posted inside the window take part.
  const activeSettlements = settlements.filter((s) => s.postingDate >= start && s.postingDate <= end);
  const covered = new Set(activeSettlements.map((s) => `${s.mudarabaId}|${s.periodMonth}`));

  const paymentsByMudaraba = new Map();
  for (const p of payments) {
    const list = paymentsByMudaraba.get(p.mudarabaId) || [];
    list.push(p);
    paymentsByMudaraba.set(p.mudarabaId, list);
  }

  const rows = [];
  const ledger = [];
  let simProfitNum = 0n; // / PROFIT_DEN
  let simStampNum = 0n; // / STAMP_DEN

  for (const m of mudarabas) {
    if (m.drawDate > end) continue; // old query: draw (or created) <= end
    const pays = paymentsByMudaraba.get(m.id) || [];
    const payByDate = new Map();
    for (const p of pays) payByDate.set(p.date, (payByDate.get(p.date) || 0n) + p.amountCents);

    let balance = m.originalCents;
    let profitNum = 0n;
    const monthProfitNum = new Map();
    const days = [];
    for (let d = m.drawDate; d <= end && balance > ZERO_EPS_CENTS; d = addDays(d, 1)) {
      const key = monthKey(d);
      const counted = d >= start && !covered.has(`${m.id}|${key}`);
      const rateBp = rateBpForDate(d, schedule);
      const dayNum = balance * rateBp;
      if (counted) {
        profitNum += dayNum;
        monthProfitNum.set(key, (monthProfitNum.get(key) || 0n) + dayNum);
      }
      const pay = payByDate.get(d) || 0n;
      const closing = balance - pay > 0n ? balance - pay : 0n;
      if (withLedger && (counted || pay > 0n)) {
        days.push({
          date: d,
          rateBp: rateBp.toString(),
          annualRate: `${Number(rateBp) / 100}%`,
          counted,
          opening: centsToString(balance),
          profit: counted ? fractionToString(dayNum, PROFIT_DEN * 100n, 6) : '0.000000',
          payment: centsToString(pay),
          closing: centsToString(closing),
        });
      }
      balance = closing;
    }

    // Q4/Q5: one full stamp per calendar month from max(start, draw) to end.
    let stampMonths = 0;
    const stampMonthList = [];
    for (let cur = monthStart(start > m.drawDate ? start : m.drawDate); cur <= end; cur = nextMonthStart(cur)) {
      const key = monthKey(cur);
      if (monthEnd(cur) >= m.drawDate && !covered.has(`${m.id}|${key}`)) {
        stampMonths += 1;
        stampMonthList.push(key);
      }
    }
    const stampNum = m.originalCents * BigInt(stampMonths);

    if (profitNum !== 0n || stampNum !== 0n) {
      rows.push({
        mudarabaId: m.id,
        mudarabaNo: m.mudarabaNo,
        supportType: m.supportType,
        originalCents: centsToString(m.originalCents),
        profitCents: centsToString(roundFraction(profitNum, PROFIT_DEN, rounding)),
        stampCents: centsToString(roundFraction(stampNum, STAMP_DEN, rounding)),
        totalCents: centsToString(fracRound(fracAdd(frac(profitNum, PROFIT_DEN), frac(stampNum, STAMP_DEN)), rounding)),
        profitExact: fractionToString(profitNum, PROFIT_DEN, 6),
        stampExact: fractionToString(stampNum, STAMP_DEN, 6),
        stampMonths,
        stampMonthList,
        source: 'محسوب',
      });
    }
    if (withLedger) {
      ledger.push({
        mudarabaId: m.id,
        mudarabaNo: m.mudarabaNo,
        drawDate: m.drawDate,
        originalCents: centsToString(m.originalCents),
        days,
        months: [...monthProfitNum.entries()].sort().map(([month, num]) => ({
          month,
          profit: centsToString(roundFraction(num, PROFIT_DEN, rounding)),
          profitExact: fractionToString(num, PROFIT_DEN * 100n, 6),
          settled: covered.has(`${m.id}|${month}`),
        })),
      });
    }
    simProfitNum += profitNum;
    simStampNum += stampNum;
  }

  const historicalRows = activeSettlements.map((s) => {
    const m = mudarabas.find((x) => x.id === s.mudarabaId);
    return {
      mudarabaId: s.mudarabaId,
      mudarabaNo: m ? m.mudarabaNo : '',
      supportType: m ? m.supportType : '',
      originalCents: m ? centsToString(m.originalCents) : '0.00',
      profitCents: centsToString(s.profitCents),
      stampCents: centsToString(s.stampCents),
      closingCents: centsToString(s.closingProfitCents),
      totalCents: centsToString(s.profitCents + s.stampCents + s.closingProfitCents),
      periodMonth: s.periodMonth,
      postingDate: s.postingDate,
      notes: s.notes,
    };
  });
  const historicalProfit = activeSettlements.reduce((a, s) => a + s.profitCents, 0n);
  const historicalStamp = activeSettlements.reduce((a, s) => a + s.stampCents, 0n);
  const historicalClosing = activeSettlements.reduce((a, s) => a + s.closingProfitCents, 0n);

  const actualCostRows = costs.filter((c) => c.date >= start && c.date <= end);
  const actualTotal = actualCostRows.reduce((a, c) => a + c.amountCents, 0n);

  // Every reported figure is the rounding of its own exact value, never the sum
  // of already-rounded children. The old code adds floats and rounds the sum.
  const simProfitF = frac(simProfitNum, PROFIT_DEN);
  const simStampF = frac(simStampNum, STAMP_DEN);
  const grandProfitF = fracAddInt(fracAddInt(simProfitF, historicalProfit), historicalClosing);
  const grandStampF = fracAddInt(simStampF, historicalStamp);
  const totalF = fracAddInt(fracAdd(grandProfitF, grandStampF), actualTotal);
  const simProfit = fracRound(simProfitF, rounding);
  const simStamp = fracRound(simStampF, rounding);
  const grandProfit = fracRound(grandProfitF, rounding);
  const grandStamp = fracRound(grandStampF, rounding);
  const total = fracRound(totalF, rounding);

  return {
    window: { startDate: start, endDate: end },
    rows,
    ledger: withLedger ? ledger : undefined,
    historicalRows,
    actualCostRows: actualCostRows.map((c) => ({
      mudarabaId: c.mudarabaId, date: c.date, costType: c.costType, amountCents: centsToString(c.amountCents), notes: c.notes,
    })),
    totals: {
      simProfitCents: centsToString(simProfit),
      simStampCents: centsToString(simStamp),
      historicalProfitCents: centsToString(historicalProfit),
      historicalStampCents: centsToString(historicalStamp),
      historicalClosingCents: centsToString(historicalClosing),
      actualCostsCents: centsToString(actualTotal),
      grandProfitCents: centsToString(grandProfit),
      grandStampCents: centsToString(grandStamp),
      totalCents: centsToString(total),
      // Exact values behind the rounded figures, for auditing a cent.
      exact: {
        simProfit: fracToString(simProfitF, 6),
        simStamp: fracToString(simStampF, 6),
        grandProfit: fracToString(grandProfitF, 6),
        grandStamp: fracToString(grandStampF, 6),
        total: fracToString(totalF, 6),
      },
      // The literal-minus reading of the spec's section 6, for comparison only.
      totalIfSubtractedCents: centsToString(
        fracRound(fracAddInt(fracAddInt(fracAdd(frac(simProfitNum, PROFIT_DEN), frac(simStampNum, STAMP_DEN)),
          -(historicalProfit + historicalClosing + historicalStamp + actualTotal)), 0n), rounding)),
      totalSignsUsed: 'add',
    },
  };
}

/* ------------------------------------------------------------------ */
/* Forecast (mirrors adib_revolving_forecast_cost)                     */
/* ------------------------------------------------------------------ */

export function computeForecast(portfolio, options = {}) {
  const { mudarabas, payments, schedule } = normalise(portfolio);
  const rounding = options.rounding || 'half-up';
  let start = options.startDate;
  let end = options.endDate;
  if (!isDate(start) || !isDate(end)) throw new Error('startDate and endDate are required (YYYY-MM-DD)');
  if (end <= start) end = addDays(start, 1); // old code: pe = ps + 1 day

  const rows = [];
  let profitNum = 0n; // / PROFIT_DEN
  let stampNum = 0n; // / STAMP_DEN

  for (const m of mudarabas) {
    if (m.originalCents <= 0n) continue;
    if (m.drawDate >= end) continue;
    let paidBefore = 0n;
    for (const p of payments) if (p.mudarabaId === m.id && p.date < start) paidBefore += p.amountCents;
    const base = m.originalCents - paidBefore > 0n ? m.originalCents - paidBefore : 0n;
    if (base <= ZERO_EPS_CENTS && m.drawDate < start) continue; // fully repaid, not revived
    const activeFrom = start > m.drawDate ? start : m.drawDate;
    if (activeFrom >= end) continue;
    const principal = m.drawDate < start ? base : m.originalCents;
    if (principal <= ZERO_EPS_CENTS) continue;

    let mudProfitNum = 0n;
    const days = [];
    for (let d = activeFrom; d < end; d = addDays(d, 1)) {
      const rateBp = rateBpForDate(d, schedule);
      const dayNum = principal * rateBp;
      mudProfitNum += dayNum;
      if (options.ledger !== false) {
        days.push({
          date: d,
          rateBp: rateBp.toString(),
          annualRate: `${Number(rateBp) / 100}%`,
          profit: fractionToString(dayNum, PROFIT_DEN * 100n, 6),
        });
      }
    }
    // Q6: one stamp per calendar month touched by [activeFrom, end).
    let stampMonths = 0;
    for (let cur = monthStart(activeFrom); cur <= addDays(end, -1); cur = nextMonthStart(cur)) stampMonths += 1;
    const mudStampNum = principal * BigInt(stampMonths);

    rows.push({
      mudarabaId: m.id,
      mudarabaNo: m.mudarabaNo,
      principalCents: centsToString(principal),
      activeFrom,
      days: days.length,
      profitCents: centsToString(roundFraction(mudProfitNum, PROFIT_DEN, rounding)),
      profitExact: fractionToString(mudProfitNum, PROFIT_DEN, 6),
      stampCents: centsToString(roundFraction(mudStampNum, STAMP_DEN, rounding)),
      stampMonths,
      totalCents: centsToString(fracRound(fracAdd(frac(mudProfitNum, PROFIT_DEN), frac(mudStampNum, STAMP_DEN)), rounding)),
      ledger: options.ledger !== false ? days : undefined,
    });
    profitNum += mudProfitNum;
    stampNum += mudStampNum;
  }

  const profitF = frac(profitNum, PROFIT_DEN);
  const stampF = frac(stampNum, STAMP_DEN);
  const profit = fracRound(profitF, rounding);
  const stamp = fracRound(stampF, rounding);
  const total = fracRound(fracAdd(profitF, stampF), rounding);
  return {
    window: { startDate: start, endDate: end, endExclusive: true, days: Math.round((dateToMs(end) - dateToMs(start)) / DAY_MS) },
    rows,
    totals: {
      profitCents: centsToString(profit),
      stampCents: centsToString(stamp),
      totalCents: centsToString(total),
      exact: { profit: fracToString(profitF, 6), stamp: fracToString(stampF, 6), total: fracToString(fracAdd(profitF, stampF), 6) },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Legacy float mirror — proof of rule identity, not the product path  */
/* ------------------------------------------------------------------ */

/**
 * The old code accumulates IEEE-754 doubles. JavaScript numbers are the same
 * doubles, so this path reproduces the old figures bit for bit when the
 * operations are performed in the old order. It exists to prove that the rules
 * above are the old rules: if the exact engine and this mirror ever disagree by
 * more than a rounding tie, a rule was misread. Do not use it to produce the
 * numbers the ERP shows; use computeActual.
 */
export function computeActualLegacy(portfolio, options = {}) {
  const { mudarabas, payments, settlements, costs, schedule } = normalise(portfolio);
  const start = options.startDate;
  const end = options.endDate;
  const rateOn = (d) => Number(rateBpForDate(d, schedule)) / 100;

  const activeSettlements = settlements.filter((s) => s.postingDate >= start && s.postingDate <= end);
  const covered = new Set(activeSettlements.map((s) => `${s.mudarabaId}|${s.periodMonth}`));
  const paymentsByMudaraba = new Map();
  for (const p of payments) {
    const list = paymentsByMudaraba.get(p.mudarabaId) || [];
    list.push(p);
    paymentsByMudaraba.set(p.mudarabaId, list);
  }

  const rows = [];
  const daily = new Map(); // mudarabaId -> { date: float profit } (for day-level parity)
  let totalProfit = 0;
  let totalStamp = 0;
  for (const m of [...mudarabas].sort((a, b) => a.id - b.id)) {
    if (m.drawDate > end) continue;
    const events = (paymentsByMudaraba.get(m.id) || []).map((p) => [p.date, Number(centsToString(p.amountCents))]);
    let bal = Number(centsToString(m.originalCents));
    let profit = 0;
    const dayMap = new Map();
    for (let d = m.drawDate; d <= end && bal > 0.005; d = addDays(d, 1)) {
      const key = monthKey(d);
      if (d >= start && !covered.has(`${m.id}|${key}`)) {
        const val = (bal * (rateOn(d) / 100)) / 360;
        profit += val;
        dayMap.set(d, val);
      }
      for (const [pd, amt] of events) if (pd === d) bal = Math.max(0, bal - amt);
    }
    daily.set(m.id, dayMap);
    let stamp = 0;
    const from = start > m.drawDate ? start : m.drawDate;
    for (let cur = monthStart(from); cur <= end; cur = nextMonthStart(cur)) {
      const key = monthKey(cur);
      if (monthEnd(cur) >= m.drawDate && !covered.has(`${m.id}|${key}`)) {
        stamp += Number(centsToString(m.originalCents)) * 0.0005;
      }
    }
    if (profit || stamp) {
      rows.push({
        mudarabaId: m.id, mudarabaNo: m.mudarabaNo, supportType: m.supportType,
        originalCents: centsToString(m.originalCents),
        profit, stamp, total: profit + stamp, source: 'محسوب',
      });
      totalProfit += profit;
      totalStamp += stamp;
    }
  }

  let historicalProfit = 0;
  let historicalStamp = 0;
  let historicalClosing = 0;
  const historicalRows = activeSettlements.map((s) => {
    const hp = Number(centsToString(s.profitCents));
    const hs = Number(centsToString(s.stampCents));
    const hc = Number(centsToString(s.closingProfitCents));
    historicalProfit += hp;
    historicalStamp += hs;
    historicalClosing += hc;
    const m = mudarabas.find((x) => x.id === s.mudarabaId);
    return {
      mudarabaId: s.mudarabaId, mudarabaNo: m ? m.mudarabaNo : '', periodMonth: s.periodMonth,
      postingDate: s.postingDate, profit: hp, stamp: hs, closing: hc, total: hp + hs + hc,
    };
  });
  const actualCostRows = costs.filter((c) => c.date >= start && c.date <= end);
  let actualTotal = 0;
  for (const c of actualCostRows) actualTotal += Number(centsToString(c.amountCents));

  const grandProfit = totalProfit + historicalProfit + historicalClosing;
  const grandStamp = totalStamp + historicalStamp;
  return {
    rows, historicalRows, actualTotal, daily,
    totals: {
      simProfit: totalProfit, simStamp: totalStamp,
      historicalProfit, historicalStamp, historicalClosing,
      actualTotal, grandProfit, grandStamp,
      total: grandProfit + grandStamp + actualTotal,
    },
  };
}

/** Old forecast, in old float order. */
export function computeForecastLegacy(portfolio, options = {}) {
  const { mudarabas, payments, schedule } = normalise(portfolio);
  let start = options.startDate;
  let end = options.endDate;
  if (end <= start) end = addDays(start, 1);
  const rateOn = (d) => Number(rateBpForDate(d, schedule)) / 100;
  const rows = [];
  let totalProfit = 0;
  let totalStamp = 0;
  for (const m of [...mudarabas].sort((a, b) => a.id - b.id)) {
    const original = Number(centsToString(m.originalCents));
    if (!(original > 0)) continue;
    if (m.drawDate >= end) continue;
    let paidBefore = 0;
    for (const p of payments) {
      if (p.mudarabaId === m.id && p.date < start) paidBefore += Number(centsToString(p.amountCents));
    }
    const base = Math.max(0, original - paidBefore);
    if (base <= 0.005 && m.drawDate < start) continue;
    const activeFrom = start > m.drawDate ? start : m.drawDate;
    if (activeFrom >= end) continue;
    const principal = m.drawDate < start ? base : original;
    if (principal <= 0.005) continue;
    let profit = 0;
    for (let d = activeFrom; d < end; d = addDays(d, 1)) profit += (principal * (rateOn(d) / 100)) / 360;
    let stamp = 0;
    const lastDay = addDays(end, -1);
    for (let cur = monthStart(activeFrom); cur <= lastDay; cur = nextMonthStart(cur)) stamp += principal * 0.0005;
    rows.push({ mudarabaId: m.id, mudarabaNo: m.mudarabaNo, principal, profit, stamp, total: profit + stamp });
    totalProfit += profit;
    totalStamp += stamp;
  }
  return { rows, totals: { profit: totalProfit, stamp: totalStamp, total: totalProfit + totalStamp, days: Math.round((dateToMs(end) - dateToMs(start)) / DAY_MS) } };
}
