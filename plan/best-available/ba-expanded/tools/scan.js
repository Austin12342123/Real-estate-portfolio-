// Prototype of the Best available scan over every example card, with timing and a reliability test.
// Plain code, no AI call: the cards are static data and every step is arithmetic.
// Run: node scan.js            (timing on the 998 cards, plus 400 random cases checked against brute force)
// The real app runs the same steps against its own engine (BA3, BA4); here the "full run" is a
// stand-in that differs from the quick score by a bounded error, so the pruning rule can be tested.
'use strict';
const path = require('path');
const { LOANS, pmt, CONFORMING, FHA_FLOOR } = require('./model.js');
const DATA = require(path.join(__dirname, '..', '..', 'best-available-templates-expanded.json')).templates;

// ---------- Step 0: index, once per app open (cards are static, so this can also ship precomputed) ----------
const CATS = ['house', 'multi', 'commercial', 'business'];
const LOAN_IDS = Object.keys(LOANS);
const LIVE_LOANS = new Set(['fha', 'k203', 'mfFha', 'mfK203', 'mfConvOO', 'mfVa']);
// Standard loans tried per card, besides the card's own (Best for me, up to 8 per card).
function loanChoices(c) {
  const own = c.loanId, s = new Set([own]);
  if (c.cat === 'house') (c.tags.live ? ['fha', 'k203', 'conv30', 'dscr'] : ['conv30', 'conv15', 'dscr']).forEach(x => s.add(x));
  else if (c.cat === 'multi') {
    if (c.pack) s.add('mfBlanket');
    else if (c.units <= 4) (c.tags.live ? ['mfFha', 'mfK203', 'mfConvOO', 'mfVa', 'mfConvInv', 'mfDscr'] : ['mfConvInv', 'mfDscr']).forEach(x => s.add(x));
    else ['mfBank5', 'mfBank10', 'mfAgency', 'mfSbl', 'mfHud', 'mfCmbs'].forEach(x => s.add(x));
  } else if (c.cat === 'business') {
    s.add('sba7a'); if (c.tags.realEstate) s.add('sba504'); if (c.f.price <= 300000) s.add('sellerb');
  }
  return [...s].slice(0, 8);
}
function buildIndex(cards) {
  const n = cards.length, F = k => new Float64Array(n);
  const ix = { n, cards, cat: new Uint8Array(n), price: F(), rent: F(), fixed: F(), mgmt: F(), units: F(), pack: new Uint8Array(n),
    capex: F(), revenue: F(), mgrPct: F(), dpOwn: F(), rateOwn: F(), live: new Uint8Array(n), handsOff: new Uint8Array(n), loans: [] };
  cards.forEach((c, i) => {
    const f = c.f;
    ix.cat[i] = CATS.indexOf(c.cat); ix.price[i] = f.price; ix.rent[i] = f.rent;
    ix.fixed[i] = (f.tax || 0) + (f.ins || 0) + (f.hoa || 0); ix.mgmt[i] = f.mgmtPct != null ? f.mgmtPct / 100 : 0.08;
    ix.units[i] = c.units || 1; ix.pack[i] = c.pack ? 1 : 0; ix.capex[i] = f.capex || 0; ix.revenue[i] = f.revenue || 0;
    ix.mgrPct[i] = (c.managerPayPctOfRevenue || 0) / 100; ix.dpOwn[i] = f.dp != null ? f.dp : -1; ix.rateOwn[i] = f.rate != null ? f.rate : -1;
    ix.live[i] = c.tags.live ? 1 : 0; ix.handsOff[i] = c.tags.work === 'hands-off' ? 1 : 0;
    ix.loans.push(loanChoices(c).map(id => LOAN_IDS.indexOf(id)));
  });
  return ix;
}

// ---------- The base plan: one run of the user's plan, read many times ----------
// cash[m] = trust cash on hand in month m without the new buy. suffixMin[m] = lowest cash from m to plan end,
// so "cash never runs out after this buy" is one lookup instead of a loop over every month.
function basePlan(o) {
  const T = o.months, cash = new Float64Array(T), sm = new Float64Array(T);
  for (let m = 0; m < T; m++) cash[m] = o.cash0 + o.save * m - (o.dip && m >= o.dip[0] && m < o.dip[1] ? o.dip[2] : 0);
  sm[T - 1] = cash[T - 1]; for (let m = T - 2; m >= 0; m--) sm[m] = Math.min(cash[m], sm[m + 1]);
  return { ...o, cash, suffixMin: sm };
}

// ---------- Step 2: quick check, plain arithmetic, no allocation ----------
// Scale s: price, costs and rehab x s; rent or owner profit x s^0.85 (homes, commercial, businesses);
// for 2 to 4 units, packs and buildings s = new units / card units, price and rent per unit unchanged.
const Q = { ok: false, cf: 0, cfAfter: 0, dscr: 0, cashIn: 0, stressCf: 0, min: 0, why: '' };
function quick(ix, i, li, s, plan, ask) {
  const ln = LOANS[LOAN_IDS[li]], cat = ix.cat[i], multi = cat === 1;
  const P = ix.price[i] * s, R = ix.rent[i] * (multi ? s : Math.pow(s, 0.85)), units = multi ? Math.round(ix.units[i] * s) : 1;
  // The card's own loan keeps the card's down payment; another loan uses its own default or the card's, whichever is more.
  const ownLoan = LOAN_IDS[li] === ix.cards[i].loanId;
  const dp = (ownLoan ? (ix.dpOwn[i] >= 0 ? ix.dpOwn[i] : ln.dp) : Math.max(ln.dp, ix.dpOwn[i])) / 100;
  const rate = ix.rateOwn[i] >= 0 && LOAN_IDS[li] === ix.cards[i].loanId ? ix.rateOwn[i] : ln.rate;
  const rehabFin = ln.rehabFinanced ? ix.capex[i] * s : ln.defaultRehab ? ln.defaultRehab : 0;
  let loan = (P + rehabFin) * (1 - dp); if (ln.mip) loan *= 1.0175; if (ln.vaFee) loan *= 1 + ln.vaFee / 100;
  const r = rate / 1200, nper = ln.yrs * 12, k = r / (1 - Math.pow(1 + r, -nper));
  let pay = loan * k + (ln.mip ? loan * 0.0055 / 12 : 0) + (ln.pmi ? loan * ln.pmi / 1200 : 0);
  let noi, lenderNoi, mgr = 0;
  if (cat === 3) { noi = R; mgr = ix.mgrPct[i] * ix.revenue[i] * Math.pow(s, 0.85); lenderNoi = noi - mgr; }
  else if (multi) { noi = R * 0.93 * 0.92 - 0.01 * P / 12 - units * (ix.pack[i] ? 304 : 242.5); lenderNoi = noi; }
  else { noi = R * 0.93 * (1 - ix.mgmt[i]) - ix.fixed[i] * s - 0.01 * P / 12; lenderNoi = noi; }
  const cf = noi - pay, dscr = pay > 0 ? lenderNoi / pay : 99, min = ln.min || 1.0;
  Q.ok = false; Q.cf = cf; Q.cfAfter = cat === 3 && (ask.handsOff || ix.handsOff[i]) ? cf - mgr : cf; Q.dscr = dscr; Q.min = min;
  // Gates (same lines as model.js, which the checker uses).
  const mar = ln.assumedYrs ? 0 : 0.02;
  if (ln.min && dscr < ln.min + mar) { Q.why = 'dscr'; return Q; }
  if (cat === 3 && dscr < 1.28) { Q.why = 'dscr'; return Q; }
  if (ln.cfGate && cf < 20) { Q.why = 'cashflow'; return Q; }
  if (ln.selfSuff && units >= 3 && 0.75 * R < pay + units * 242.5) { Q.why = 'selfsuff'; return Q; }
  if (ln.debtYield && noi * 12 / loan < ln.debtYield) { Q.why = 'debtyield'; return Q; }
  if (ln.loanMax && loan > ln.loanMax) { Q.why = 'loansize'; return Q; }
  if (ln.rehabCap && ix.capex[i] * s > ln.rehabCap) { Q.why = 'loansize'; return Q; }
  const id = LOAN_IDS[li], u4 = Math.min(units, 4);
  if ((id === 'conv30' || id === 'conv15' || id === 'mfConvInv' || id === 'mfConvOO') && loan > CONFORMING[u4]) { Q.why = 'loansize'; return Q; }
  if ((id === 'fha' || id === 'k203' || id === 'mfFha' || id === 'mfK203') && loan > FHA_FLOOR[u4]) { Q.why = 'loansize'; return Q; }
  if ((id === 'dscr' || id === 'mfDscr') && (loan > 1500000 || loan < 75000)) { Q.why = 'loansize'; return Q; }
  if (ln.sponsor && loan < 1000000) { Q.why = 'loansize'; return Q; }
  if (ln.needsVA && !ask.va) { Q.why = 'va'; return Q; }
  const closePct = cat === 3 ? (id === 'sba7a' ? 0.045 : 0.03) : cat === 2 ? 0.03 : 0.04;
  const cashIn = (P + rehabFin) * dp + P * closePct + (rehabFin ? 0 : ix.capex[i] * s);
  Q.cashIn = cashIn;
  if (cashIn > ask.cashCard) { Q.why = 'cashcard'; return Q; }
  // Stress: rate up 2 points, and for rentals rent down 10%; the worse one counts.
  const k2 = (r + 2 / 1200) / (1 - Math.pow(1 + r + 2 / 1200, -nper));
  const rateCf = cf - loan * (k2 - k);
  Q.stressCf = cat === 3 ? rateCf : Math.min(rateCf, cf - 0.1 * R * 0.93);
  Q.ok = true; Q.why = ''; return Q;
}
// Earliest month in the allowed window when the trust can pay cash in and never run out after.
function fundMonth(plan, ask, cashIn) {
  const a = ask.month, last = Math.min(a + 6, plan.months - 1);
  for (let m = a; m <= last; m++) if (plan.suffixMin[m] >= cashIn) return m;
  return -1;
}

// ---------- Quick score: the same 100 points, goal estimated from first-year cash flow ----------
function parts(plan, ask, q, m, mark) {
  const rise = Math.max(0, q.cfAfter) * plan.growth;
  const goal = mark > 0 ? 40 * Math.min(1, rise / mark) : 0;
  const dscrPts = q.dscr >= 99 ? 10 : Math.max(0, Math.min(10, 10 * (q.dscr - q.min) / 0.35));
  const left = plan.cash[m] - q.cashIn, need = plan.emergency;
  const resPts = left >= 2 * need ? 10 : left >= need ? 5 + 5 * (left - need) / need : Math.max(0, 5 * left / need);
  const stressPts = q.stressCf > 0 ? 10 : -q.stressCf <= plan.surplus ? 5 : 0;
  const coc = q.cf * 12 / q.cashIn, cashPts = Math.max(0, Math.min(20, 20 * coc / 0.12));
  const timePts = Math.max(0, 10 - 1.5 * (m - ask.month));
  return { goal, safety: dscrPts + resPts + stressPts, cash: cashPts, timing: timePts, rise };
}
const total = p => p.goal + p.safety + p.cash + p.timing;

// ---------- Steps 1 to 4 for one category: filter, size, quick score every card ----------
const BANDS = { house: [0.6, 1.6], commercial: [0.5, 2], business: [0.5, 2] };
function bandOf(ix, i) {
  const c = ix.cards[i];
  if (c.cat !== 'multi') return BANDS[c.cat];
  const u = ix.units[i];
  const lo = c.pack ? 4 : u <= 4 ? 2 : u <= 40 ? 5 : 40, hi = c.pack ? 12 : u <= 4 ? 4 : u <= 40 ? 40 : 300;
  return [lo / u, hi / u];
}
function scanCategory(ix, plan, ask, cat, stats) {
  const out = [], ci = CATS.indexOf(cat);
  let checks = 0;
  for (let i = 0; i < ix.n; i++) {
    if (ix.cat[i] !== ci) continue;
    if (ask.live === 'yes' && !ix.live[i]) continue;          // filters first: no arithmetic for cards that can't fit
    if (ask.live === 'no' && ix.live[i]) continue;
    if (ask.work === 'hands-off' && !ix.handsOff[i] && cat !== 'business') continue;
    const [lo, hi] = bandOf(ix, i);
    for (const li of ix.loans[i]) {
      if (LIVE_LOANS.has(LOAN_IDS[li]) && ask.live !== 'yes') continue;
      // Largest passing size: every gate is monotone in size (rent tapers, cash and loan size grow),
      // so test the top of the band, then halve the gap 7 times. Loan floors ($75k, $1M) are checked at the end.
      let best = -1; checks++;
      if (quick(ix, i, li, hi, plan, ask).ok && fundMonth(plan, ask, Q.cashIn) >= 0) best = hi;
      else {
        let a = lo, b = hi; checks++;
        if (!(quick(ix, i, li, lo, plan, ask).ok && fundMonth(plan, ask, Q.cashIn) >= 0)) {
          // The bottom of the band fails: if a loan floor is the reason, the middle may still pass.
          if (Q.why !== 'loansize') continue;
          a = -1;
          for (let t = 1; t <= 3 && a < 0; t++) { const s = lo + (hi - lo) * t / 4; checks++; if (quick(ix, i, li, s, plan, ask).ok && fundMonth(plan, ask, Q.cashIn) >= 0) a = s; }
          if (a < 0) continue;
        }
        for (let h = 0; h < 7; h++) { const mid = (a + b) / 2; checks++; if (quick(ix, i, li, mid, plan, ask).ok && fundMonth(plan, ask, Q.cashIn) >= 0) a = mid; else b = mid; }
        best = a;
      }
      for (const s of best * 0.75 >= lo ? [best, best * 0.75] : [best]) {
        checks++; const q = quick(ix, i, li, s, plan, ask); if (!q.ok) continue;
        const m = fundMonth(plan, ask, q.cashIn); if (m < 0) continue;
        out.push({ i, li, s, m, q: { ...q } });
      }
    }
  }
  stats.checks += checks;
  return out;
}

// ---------- The whole tap ----------
// fullRun(cand) stands in for the engine: the real one runs the plan with the buy added (24 to 46 ms).
function bestAvailable(ix, plan, ask, fullRun, opt = {}) {
  const stats = { checks: 0, fullRuns: 1 /* base plan */, closeCall: false };
  const budget = Math.min(20, Math.max(5, Math.floor(2000 / (opt.baseRunMs || 35))));
  const byCat = {};
  for (const cat of CATS) byCat[cat] = scanCategory(ix, plan, ask, cat, stats);
  const all = [].concat(...Object.values(byCat));
  if (!byCat[ask.cat].length) return nothingFits(ix, plan, ask, stats);
  // Goal mark: largest estimated rise in the search, or the fair share of the gap if smaller.
  let maxRise = 0; for (const c of all) maxRise = Math.max(maxRise, Math.max(0, c.q.cfAfter) * plan.growth);
  const mark = Math.min(maxRise, plan.fairShare);
  if (opt.onMark) opt.onMark(mark);
  for (const c of all) { c.p = parts(plan, ask, c.q, c.m, mark); c.quick = total(c.p); }
  const order = (a, b) => (b.full ?? b.quick) - (a.full ?? a.quick) || a.q.cashIn - b.q.cashIn || ix.cards[a.i].id.localeCompare(ix.cards[b.i].id);
  const mine = byCat[ask.cat].sort((a, b) => b.quick - a.quick || a.q.cashIn - b.q.cashIn || ix.cards[a.i].id.localeCompare(ix.cards[b.i].id));
  // Finalists: best 4 cards, each at its largest size and 75% of it (both are already in the list).
  const run = c => { if (c.full == null) { c.full = fullRun(c); stats.fullRuns++; } return c.full; };
  const finalists = [], seenCard = new Set();
  for (const c of mine) { if (seenCard.has(c.i)) continue; seenCard.add(c.i); finalists.push(c); if (finalists.length === 4) break; }
  for (const f of finalists) for (const c of mine) if (c.i === f.i && c.li === f.li && stats.fullRuns < budget - 4) run(c);
  // Pruning guarantee. Only the goal part and the safety part can come out different in a full run:
  // cash return and timing are the same arithmetic. BA3's tests measure the most the full run moves
  // them (eps = largest relative change in the plan-end rise, sigma = largest change in safety points)
  // and this tap widens both if it sees more. Each candidate then gets an upper bound UB that its full
  // score can't exceed. Candidates are run best UB first; the first whose UB is below the leader's
  // full score proves every one after it can't win either.
  let eps = opt.eps ?? 0.15, sigma = opt.sigma ?? 3;
  const ub = c => Math.min(40, c.p.rise * (1 + eps) / (mark || 1) * 40 * (mark > 0 ? 1 : 0)) + Math.min(30, c.p.safety + sigma) + c.p.cash + c.p.timing;
  const learn = c => { if (c.fp) { if (c.p.rise > 0) eps = Math.max(eps, Math.abs(c.fp.rise / c.p.rise - 1) * 1.25); sigma = Math.max(sigma, Math.abs(c.fp.safety - c.p.safety) * 1.25); } };
  const leader = () => mine.filter(c => c.full != null).sort(order)[0];
  for (const c of mine) if (c.full != null) learn(c);
  const rest = mine.filter(c => c.full == null).sort((a, b) => ub(b) - ub(a) || a.q.cashIn - b.q.cashIn);
  let gapBound = 0;
  for (const c of rest) {
    const L = leader(), u = ub(c);
    if (u < L.full - 1e-9) break;                                   // sorted by UB: nothing after this can win
    if (Math.abs(u - L.full) <= 1e-9 && c.q.cashIn >= L.q.cashIn) continue; // can only tie, and a tie goes to less cash
    if (stats.fullRuns >= budget - 2) { stats.closeCall = true; gapBound = Math.max(0, u - L.full); break; }
    run(c); learn(c);
  }
  const best = leader();
  // Better category: only worth a run when another category could beat the pick by 10 or more.
  const warn = [];
  for (const cat of CATS) {
    if (cat === ask.cat || !byCat[cat].length) continue;
    const top = byCat[cat].sort((a, b) => b.quick - a.quick || a.q.cashIn - b.q.cashIn)[0];
    if (ub(top) < best.full + 10) continue;            // can't reach the 10-point gap: no run needed
    if (stats.fullRuns < budget && run(top) >= best.full + 10) warn.push({ cat, card: ix.cards[top.i].id, score: top.full });
  }
  const others = mine.filter(c => c.full != null && c !== best && c.i !== best.i).sort(order).slice(0, 2);
  return { pick: describe(ix, best), score: +best.full.toFixed(1), others: others.map(c => describe(ix, c)), warn, stats: { ...stats, candidates: all.length, eps: +eps.toFixed(3), sigma: +sigma.toFixed(2), gapBound: +gapBound.toFixed(2) } };
}
function describe(ix, c) { return { id: ix.cards[c.i].id, loan: LOAN_IDS[c.li], size: +c.s.toFixed(3), price: Math.round(ix.price[c.i] * c.s), cashIn: Math.round(c.q.cashIn), month: c.m }; }

// Nothing fits in the window: find the earliest month any card fits, with one lookup per card and loan.
function nothingFits(ix, plan, ask, stats) {
  const ci = CATS.indexOf(ask.cat); let best = null; const reasons = {};
  for (let i = 0; i < ix.n; i++) {
    if (ix.cat[i] !== ci || (ask.live === 'yes' && !ix.live[i]) || (ask.live === 'no' && ix.live[i])) continue;
    const [lo, hi] = bandOf(ix, i);
    for (const li of ix.loans[i]) {
      if (LIVE_LOANS.has(LOAN_IDS[li]) && ask.live !== 'yes') continue;
      for (const s of [lo, (lo + hi) / 2]) {
        stats.checks++; const q = quick(ix, i, li, s, plan, { ...ask, cashCard: Infinity });
        if (!q.ok) { reasons[q.why] = (reasons[q.why] || 0) + 1; continue; }          // this gate doesn't improve with time
        if (q.cashIn > ask.cashCard) { reasons.cashcard = (reasons.cashcard || 0) + 1; continue; }
        // suffixMin rises with the month, so the first month that covers cash in is found by halving.
        let a = ask.month, b = plan.months - 1;
        if (plan.suffixMin[b] < q.cashIn) { reasons.cash = (reasons.cash || 0) + 1; continue; }
        while (a < b) { const mid = (a + b) >> 1; if (plan.suffixMin[mid] >= q.cashIn) b = mid; else a = mid + 1; }
        if (!best || a < best.month || (a === best.month && q.cashIn < best.cashIn)) best = { id: ix.cards[i].id, loan: LOAN_IDS[li], size: s, month: a, cashIn: Math.round(q.cashIn) };
      }
    }
  }
  if (best) stats.fullRuns += Math.min(4, 4); // the app confirms the month with up to 4 full runs
  return { nothingFits: true, earliest: best, biggestGap: Object.entries(reasons).sort((x, y) => y[1] - x[1])[0]?.[0] || null, stats };
}

module.exports = { buildIndex, basePlan, bestAvailable, scanCategory, quick, CATS };

// ---------- Timing and the reliability test ----------
if (require.main === module) {
  const { evalCard } = require('./model.js');
  let t0 = process.hrtime.bigint();
  const ix = buildIndex(DATA);
  const indexMs = Number(process.hrtime.bigint() - t0) / 1e6;
  // 1. The quick check agrees with the checker's model on every card at its own size and loan.
  let agree = 0, shown = 0;
  for (let i = 0; i < ix.n; i++) {
    const c = DATA[i], e = evalCard(c), q = quick(ix, i, LOAN_IDS.indexOf(c.loanId), 1, null, { cashCard: Infinity, va: true });
    if (q.ok === e.ok && Math.abs(q.cf - e.cf) < 0.01 && Math.abs(q.dscr - e.dscr) < 1e-9) agree++; else if (shown++ < 5) console.log('differs', c.id, q.ok, e.ok, q.why, e.fails, q.cf.toFixed(1), e.cf.toFixed(1));
  }
  console.log(`quick check matches model.js on ${agree} of ${ix.n} cards`);
  // 2. Random cases: a varied base plan and answers. The stand-in full run = quick score plus a
  //    fixed per-candidate error of up to +-5 points (the real gap gets measured in BA3).
  const hash = (c, salt) => { const h = Math.sin((c.i + 1) * 12.9898 + c.li * 78.233 + c.s * 37.719 + salt * 3.1) * 43758.5453; return h - Math.floor(h) - 0.5; };
  // Stand-in full run: the plan-end rise moves by up to +-eps and safety by up to +-sigma points;
  // goal stays capped at 40 and safety at 0 to 30, as in the real score.
  const fullOf = (M, mark) => c => {
    const rise = c.p.rise * (1 + 2 * M.e * hash(c, 1)), safety = Math.max(0, Math.min(30, c.p.safety + 2 * M.s * hash(c, 2)));
    c.fp = { rise, safety };
    return (mark > 0 ? 40 * Math.min(1, rise / mark) : 0) + safety + c.p.cash + c.p.timing;
  };
  const MODELS = {
    'rise off by up to 15%, safety by up to 3 points (harsh)': { e: 0.15, s: 3 },
    'rise off by up to 5%, safety by up to 1 point (after calibration runs)': { e: 0.05, s: 1 },
  };
  for (const [label, M] of Object.entries(MODELS)) {
  const rnd = (() => { let s = 7; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  let closeRight = 0, gapSum = 0, gapMax = 0, boundMax = 0;
  let cases = 0, same = 0, close = 0, maxMs = 0, sumMs = 0, maxRuns = 0, sumRuns = 0, nf = 0, maxChecks = 0;
  for (let k = 0; k < 400; k++) {
    const plan = basePlan({ months: 240, cash0: [20000, 60000, 150000, 400000, 1500000, 6000000][k % 6] * (0.5 + rnd()), save: 1000 + rnd() * 40000,
      dip: rnd() < 0.3 ? [10, 40, 50000 * rnd()] : null, growth: 1.5 + rnd() * 6, fairShare: 2000 + rnd() * 60000, emergency: 5000 + rnd() * 40000, surplus: rnd() * 8000 });
    const ask = { cat: CATS[k % 4], month: Math.floor(rnd() * 12), live: ['any', 'yes', 'no'][Math.floor(rnd() * 3)], work: rnd() < 0.2 ? 'hands-off' : 'any',
      handsOff: rnd() < 0.5, va: rnd() < 0.2, cashCard: rnd() < 0.3 ? 50000 + rnd() * 500000 : Infinity };
    if (ask.cat !== 'house' && ask.cat !== 'multi') ask.live = 'no';
    t0 = process.hrtime.bigint();
    let markSeen = 0;
    const res = bestAvailable(ix, plan, ask, c => fullOf(M, markSeen)(c), { eps: M.e, sigma: M.s, onMark: m => { markSeen = m; } });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    maxMs = Math.max(maxMs, ms); sumMs += ms; maxRuns = Math.max(maxRuns, res.stats.fullRuns); sumRuns += res.stats.fullRuns; maxChecks = Math.max(maxChecks, res.stats.checks);
    cases++;
    if (res.nothingFits) { nf++; same++; continue; }
    // Brute force: full-run every candidate in the category and take the true best (ties to less cash).
    const cands = scanCategory(ix, plan, ask, ask.cat, { checks: 0 });
    const allC = [].concat(...CATS.map(c => c === ask.cat ? cands : scanCategory(ix, plan, ask, c, { checks: 0 })));
    let maxRise = 0; for (const c of allC) maxRise = Math.max(maxRise, Math.max(0, c.q.cfAfter) * plan.growth);
    const mark = Math.min(maxRise, plan.fairShare);
    for (const c of cands) { c.p = parts(plan, ask, c.q, c.m, mark); c.quick = total(c.p); c.full = fullOf(M, mark)(c); }
    cands.sort((a, b) => b.full - a.full || a.q.cashIn - b.q.cashIn || ix.cards[a.i].id.localeCompare(ix.cards[b.i].id));
    const truth = cands[0];
    const right = truth && ix.cards[truth.i].id === res.pick.id && LOAN_IDS[truth.li] === res.pick.loan && Math.abs(truth.full - res.score) < 0.05;
    if (res.stats.closeCall) { close++; const g = truth.full - res.score;  gapSum += g; gapMax = Math.max(gapMax, g); boundMax = Math.max(boundMax, res.stats.gapBound); if (right) closeRight++; if (g > res.stats.gapBound + 1e-6) console.log('GAP OVER BOUND', g, res.stats.gapBound); }
    else if (right) same++;
    else console.log('MISS', JSON.stringify(ask), ix.cards[truth.i].id, truth.full.toFixed(1), JSON.stringify(res.pick), res.score);
  }
  console.log(`\n[${label}] index ${indexMs.toFixed(1)} ms for ${ix.n} cards`);
  console.log(`${cases} random cases: proven best in ${same} (nothing fits in ${nf}); budget ran out with near-ties in ${close}, where the pick was still the true best in ${closeRight} and otherwise ${close ? (gapSum / close).toFixed(1) : 0} points short on average (most ${gapMax.toFixed(1)}, bound shown ${boundMax.toFixed(1)}); wrong picks outside near-ties ${cases - same - close}`);
  console.log(`scan of all ${ix.n} cards (every category, sizing, quick scores): average ${(sumMs / cases).toFixed(1)} ms, worst ${maxMs.toFixed(1)} ms in Node; quick checks per tap up to ${maxChecks}`);
  console.log(`full runs per tap (base plan included): average ${(sumRuns / cases).toFixed(1)}, most ${maxRuns}, cap 20`);
  console.log(`at 4x CPU slowdown (the BA4 phone test) the scan is about ${(4 * sumMs / cases).toFixed(0)} ms average, ${(4 * maxMs).toFixed(0)} ms worst, before full runs`);
  }
}
