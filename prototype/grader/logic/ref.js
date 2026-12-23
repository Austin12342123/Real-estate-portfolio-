/* Independent reference implementations used by logic-grade.js. Deliberately written WITHOUT importing engine.js:
   every function here iterates month by month (or uses textbook closed forms) so it can disagree with the engine's closed forms.
   Percentages are plain numbers (85 = 85%). Money in dollars. Time in months. */
'use strict';

/* ---- loans ---- */
/* level payment by simple recurrence search free of the closed form: bisection on the payment so the balance after n months is 0 */
function paymentIter(L, ratePct, n) {
  if (L <= 0) return 0;
  const i = ratePct / 1200;
  if (i === 0) return L / n;
  let lo = 0, hi = L * (1 + i) + 1;
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2; let b = L;
    for (let m = 0; m < n; m++) b = b * (1 + i) - mid;
    if (b > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/* closed form, textbook M = L i / (1 - (1+i)^-n) */
function paymentClosed(L, ratePct, n) { const i = ratePct / 1200; return L <= 0 ? 0 : i === 0 ? L / n : (L * i) / (1 - Math.pow(1 + i, -n)); }
/* balance after k months, paying `pay` each month (month-by-month) */
function balanceAfter(L, ratePct, pay, k) { const i = ratePct / 1200; let b = L; for (let m = 0; m < k; m++) { b = b * (1 + i) - pay; if (b <= 0) return 0; } return b; }
/* number of months to pay a balance B off with payment `pay` (first month the balance is <= 0), Infinity if never */
function payoffMonths(B, ratePct, pay, cap) {
  const i = ratePct / 1200; if (B <= 0.005) return 0; let b = B;
  for (let m = 1; m <= (cap || 40000); m++) { b = b * (1 + i) - pay; if (b <= 0.005) return m; if (m > 5 && pay <= i * B + 1e-9) return Infinity; }
  return Infinity;
}
/* FHA: financed upfront premium, annual premium on a declining balance (HUD Handbook 4000.1 App. 1.0 / ML 2023-05) */
function fhaLoan(base, dpPct, upfrontPct) { return base * (1 - dpPct / 100) * (1 + upfrontPct / 100); }
function fhaAnnualOnBalance(balance, annualPct) { return (balance * annualPct) / 100 / 12; }

/* ---- income model ---- */
/* monthly NOI of a rental: vacancy off the rent, management % of collected rent, repairs % of price per year, fixed escrow costs */
function noiRental(rent, price, tax, ins, hoa, vacPct, mgmtPct, maintPct, nnnPct) {
  const reimb = (nnnPct || 0) / 100 * (tax + ins + hoa); /* tenants repay nnn% of tax + insurance + CAM; the repayment is collected like rent (vacant space repays nothing) */
  const collected = (rent + reimb) * (1 - vacPct / 100), mgmt = collected * mgmtPct / 100, repairs = price * maintPct / 100 / 12;
  return collected - mgmt - repairs - tax - ins - hoa;
}
const capRate = (noiMonthly, price) => (noiMonthly * 12) / price * 100;
const dscr = (noiMonthly, debtService) => (debtService > 0 ? noiMonthly / debtService : Infinity);

/* ---- value ---- */
const valueAt = (price, growthPct, ageMonths) => price * Math.pow(1 + growthPct / 100, ageMonths / 12);

/* ---- credit-line headroom (the cash a lender will advance behind an asset) ----
   cap = max combined loan-to-value %, haircut = % the lender takes off the appraised value, liens = other claims.
   headroom = cap * (value * (1 - haircut)) - balance - liens, floored at 0. */
function headroom(value, capPct, haircutPct, balance, liens) { return Math.max(0, (capPct / 100) * value * (1 - haircutPct / 100) - balance - (liens || 0)); }

/* months until headroom + saved cash flow covers `need` (month-by-month, independent of the engine's closed-form balance).
   o.payAt(k) = scheduled payment in month k (so a refinance can change it); o.savedAt(k) = cash flow saved in month k (it grows with the asset's income). */
function monthsToLine(o) {
  let cum = 0;
  for (let k = 0; k <= 600; k++) {
    if (k > 0 && !o.noCash) cum += o.savedAt(k - 1);
    const h = headroom(o.valueAt(k), o.capPct, o.haircutPct, o.balAt(k), o.liens);
    if (h + cum >= o.need) return k;
  }
  return Infinity;
}
/* loan with an optional balloon: month-by-month balances and payments. At month mat the balance left is refinanced into a level-payment loan (refiRatePct, refiTermMonths). */
function loanSim(o) {
  const N = o.months || 400, bal = [o.B0], pay = [], rate = []; let b = o.B0, p = o.pay, r = o.ratePct;
  for (let k = 0; k < N; k++) {
    if (o.mat > 0 && k === o.mat) { r = o.refiRatePct; p = paymentClosed(b, r, o.refiTermMonths); }
    pay.push(b > 0.005 ? p : 0); rate.push(r);
    b = b > 0.005 ? Math.max(0, b * (1 + r / 1200) - p - (o.extra || 0)) : 0; if (b <= 0.005) b = 0; bal.push(b);
  }
  let payoff = Infinity; for (let k = 0; k < bal.length; k++) if (bal[k] <= 0.005) { payoff = k; break; }
  return { bal, pay, rate, payoff };
}
/* straight-line depreciation by month (IRS Pub. 946): first month half (mid-month convention), no more than the basis */
function depSim(basis, years, months, mid) { let tot = 0; const u = basis / (years * 12), cum = [0]; for (let m = 0; m < months; m++) { tot = Math.min(basis, tot + u * (mid && m === 0 ? 0.5 : 1)); cum.push(tot); } return cum; }
/* federal tax on an amount of ordinary income by walking up in $25 slices (independent of the engine's closed-form brackets) */
function taxWalk(startTaxable, amount, kind) {
  const br = TAX2026.brackets; let t = 0; const step = 25;
  for (let x = 0; x < amount; x += step) { const w = Math.min(step, amount - x), at = startTaxable + x + w / 2;
    let rate = 0, lo = 0; for (const [hi, r] of br) { if (at <= hi) { rate = r; break; } }
    if (kind === '1250') rate = Math.min(rate, 0.25);
    if (kind === 'ltcg') rate = at <= 49450 ? 0 : at <= 545500 ? 0.15 : 0.20;
    t += w * rate; }
  return t;
}


/* ---- the TRUST funding model, re-implemented from its plain-English definition (no engine code) ----
   Every asset sits in one trust. Walking down the list, a planned asset is bought the first month the POOL of everything before it can pay its cash need
   (down payment + closing + improvements): max(0, pool room) + cash >= need, and the month is at least its own "not before" month (buyIn).
     pool room = sum over assets held of max(0, cap% x (1 - cut%) x value - loan balance - liens)  minus the line the trust has drawn.
   A purchase spends held cash first and draws the rest on the line. Each month's pooled cash flow (income at the grown rate - loan payment - line interest at hrate/12, no tax or
   manager pay in this reference: it is for portfolios without a personal profile) is, when positive, swept to pay the line down (oldest draw first), then (while something is
   still waiting to be bought) held as cash. The first asset when nothing is owned or bought has no pool: it is bought on its own month. An asset that cannot be funded in 600 months is
   skipped (the rest are re-run without it). spec = { g:{cap,capBiz,haircut,closing,hrate,vac,mgmt,maint,appr}, assets:[{id,type,status,price,dp,rate,term,closingPct,paid,extra,rent,tax,ins,hoa,nnn,growth,liens,buyIn,capex}] } */
function trustSim(spec) {
  const g = spec.g, A = spec.assets, TS = 600, skipped = {};
  const info = A.map((a) => {
    const close = (a.closingPct == null ? g.closing : a.closingPct), L = a.price * (1 - a.dp / 100), P = L <= 0 ? 0 : paymentClosed(L, a.rate, a.term), age0 = a.status === 'owned' ? (a.paid || 0) : 0;
    const B0 = a.status === 'owned' ? balanceAfter(L, a.rate, P, age0) : L, gr = a.growth == null ? g.appr : a.growth, sim = loanSim({ B0, ratePct: a.rate, pay: P, extra: a.extra || 0, mat: 0, months: TS + 5 });
    const noi0 = a.type === 'business' ? a.rent : noiRental(a.rent, a.price, a.tax || 0, a.ins || 0, a.hoa || 0, g.vac, g.mgmt, g.maint, a.nnn || 0);
    /* VA1 (Austin Dec 17) + option A (Dec 23): a planned asset's improvement budget is NOT in the cash to close; it is paid after the buy in equal amounts (1 under $8,000, else
       one per month to finish, at least 2), one a month from the buy month: the trust's cash first, then the room left on the line (drawn on that asset), the rest from outside money.
       EXPECTATION CHANGE: was need = down + closing + improvements (paid at closing). */
    const later = a.status !== 'owned' && (a.capex || 0) > 0, b = later ? a.capex : 0, nva = b <= 0 ? 0 : Math.max(b >= 8000 ? 2 : 1, Math.min(60, b >= 8000 ? Math.round(a.capexMonths || 0) || 1 : 1)), cents = Math.round(b * 100), base = nva ? Math.floor(cents / nva) : 0;
    const vaAmts = new Array(nva).fill(0).map((_, i) => (base + (i < cents - base * nva ? 1 : 0)) / 100);
    return { a, close, need: a.price * a.dp / 100 + a.price * close / 100 + (later ? 0 : (a.capex || 0)), vaAmts, age0, gr, sim, noi0, cap: a.type === 'business' ? g.capBiz : g.cap, buy: Math.max(0, Math.round(a.buyIn || 0)) };
  });
  const at = (x, age) => ({ val: valueAt(x.a.price, x.gr, x.age0 + age), bal: x.sim.bal[age], pay: x.sim.pay[age], noi: x.noi0 * Math.pow(1 + x.gr / 100, age / 12) });
  for (let round = 0; round <= A.length + 1; round++) {
    const P0 = {}, fund = {}, draw = {}, held = [], queue = info.filter((x) => x.a.status !== 'owned' && !skipped[x.a.id]), va = []; let C = 0, qi = 0;
    info.forEach((x) => { P0[x.a.id] = x.a.status === 'owned' ? 0 : Infinity; draw[x.a.id] = 0; if (x.a.status === 'owned') held.push(x); });
    for (let t = 0; t <= TS; t++) {
      const room = () => held.reduce((s2, x) => { const o = at(x, t - P0[x.a.id]); return s2 + Math.max(0, x.cap / 100 * (1 - g.haircut / 100) * o.val - o.bal - (x.a.liens || 0)) - draw[x.a.id]; }, 0);
      const payVA = () => { let rm = null; va.forEach((v) => { if (v.i >= v.x.vaAmts.length || v.last === t) return; const amt = v.x.vaAmts[v.i], c = Math.min(Math.max(0, C), amt); if (rm === null) rm = Math.max(0, room()); const d = Math.min(rm, amt - c); C -= c; draw[v.x.a.id] += d; rm -= d; v.i++; v.last = t; }); };
      payVA(); /* VA1: work on assets bought before this month first */
      while (qi < queue.length) {
        const x = queue[qi], pool = held.length > 0, gp = Math.max(0, Math.min(36, Math.round(isFinite(+g.gap) ? +g.gap : 0)));
        const gate = x.buy <= 0 && qi > 0 && isFinite(P0[queue[qi - 1].a.id]) ? P0[queue[qi - 1].a.id] + gp : 0;
        /* months between purchases (g.gap): an undated asset waits for the one above it plus the gap, UNLESS the cushion is there: once it is affordable, if the trust's cash left after buying covers gp months of the whole portfolio's carrying outflow (loan payments + line interest + tax, insurance, HOA, repairs, management, all before rent), the gap is waived and several assets can buy in the same month */
        if (t < x.buy) break;
        const opex = (y, age) => (y.a.type === 'business' ? 0 : Math.max(0, (y.a.rent + (y.a.nnn || 0) / 100 * ((y.a.tax || 0) + (y.a.ins || 0) + (y.a.hoa || 0))) * (1 - g.vac / 100) - y.noi0) * Math.pow(1 + y.gr / 100, age / 12));
        if (pool) { const head = room(); if (Math.max(0, head) + C < x.need - 1e-6) break; const useC = Math.min(C, x.need);
          if (t < gate) { let out = (x.need - useC) * g.hrate / 1200 + x.sim.pay[0] + opex(x, 0); held.forEach((y) => { const age = t - P0[y.a.id]; out += y.sim.pay[age] + draw[y.a.id] * g.hrate / 1200 + opex(y, age); }); if (C - useC < gp * out - 1e-6) break; }
          C -= useC; draw[x.a.id] = x.need - useC; fund[x.a.id] = { n: held.length, room: Math.max(0, head), cash: useC, draw: x.need - useC }; } else { if (t < gate) break; fund[x.a.id] = { n: 0, room: 0, cash: 0, draw: 0 }; }
        P0[x.a.id] = t; held.push(x); qi++; if (x.vaAmts.length) va.push({ x, i: 0, last: -1 });
      }
      payVA(); /* VA1: the first amount of an asset bought this month */
      let cf = 0; held.forEach((x) => { const o = at(x, t - P0[x.a.id]); cf += o.noi - o.pay - draw[x.a.id] * g.hrate / 1200; });
      const vaOpen = va.some((v) => v.i < v.x.vaAmts.length), due = va.reduce((s2, v) => s2 + (v.i < v.x.vaAmts.length ? v.x.vaAmts[v.i] : 0), 0);
      if (cf > 0) { const toVA = Math.min(cf, Math.max(0, due - Math.max(0, C))); C += toVA; let rem = cf - toVA; /* VA1: the month's cash flow covers next month's amounts before paying the line down */
        for (const x of held) { if (rem <= 0) break; const p = Math.min(draw[x.a.id], rem); draw[x.a.id] -= p; rem -= p; } if (qi < queue.length || vaOpen) C += rem; }
    }
    if (qi < queue.length) { skipped[queue[qi].a.id] = 1; continue; }
    return { purchase: P0, fund, skipped: Object.keys(skipped) };
  }
  return null;
}

/* ---- U.S. single-filer tax estimate, tax year 2026 ----
   IRS Rev. Proc. 2025-32 / IRS 2026 inflation release: standard deduction 16,100; brackets below. IRS Pub. 15 (2026): social security wage base 184,500, 6.2% + 1.45% employee share. */
const TAX2026 = { std: 16100, brackets: [[12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]], ssBase: 184500, ss: 0.062, medicare: 0.0145 };
function taxPct2026(gross) {
  if (!(gross > 0)) return 0;
  const taxable = Math.max(0, gross - TAX2026.std); let fed = 0, lo = 0;
  for (const [hi, r] of TAX2026.brackets) { if (taxable > lo) fed += (Math.min(taxable, hi) - lo) * r; lo = hi; }
  const fica = Math.min(gross, TAX2026.ssBase) * TAX2026.ss + gross * TAX2026.medicare;
  return Math.round(((fed + fica) / gross) * 1000) / 10;
}

/* ---- qualifying DTI (Fannie-style rental treatment: count 75% of gross rent; net of the property's full payment; a positive net adds to income, a negative net adds to debts) ---- */
function dtiRef(o) {
  const income = o.otherIncomeMonthly; let debts = o.otherDebt + (o.housing || 0), inc = income; /* the borrower's own rent or mortgage is a debt */
  for (const a of o.assets) { const net = o.rentCountPct / 100 * a.grossRent - a.payment; if (net >= 0) inc += net; else debts += -net; }
  return inc > 0 ? Math.min(999, debts / inc * 100) : debts > 0 ? 999 : 0;
}

/* ---- small seeded RNG for reproducible random cases ---- */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

module.exports = { trustSim, loanSim, depSim, taxWalk, paymentIter, paymentClosed, balanceAfter, payoffMonths, fhaLoan, fhaAnnualOnBalance, noiRental, capRate, dscr, valueAt, headroom, monthsToLine, TAX2026, taxPct2026, dtiRef, rng };
