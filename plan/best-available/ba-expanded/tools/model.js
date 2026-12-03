// Engine model for Best available cards (Dec 3 2026).
// Calibrated against the 30 BA2b templates' cash flow and DSCR in the plan doc
// ("Best available: plan for picking your next asset", rev 180): every one of the 30
// reproduces within a few dollars. It is a stand-in for the real engine (10-catalog.js,
// 30-loans.js, 60-trust.js), which BA2b's test uses to regenerate every figure.
'use strict';

// Nov 2026 catalog values from the plan doc. assumedYrs marks loans whose amortization
// the doc does not state: the checker uses a short, conservative 25 years for them.
const LOANS = {
  conv30:    { rate: 7.9,  yrs: 30, dp: 25,  kind: 'home',  min: 0,    cfGate: true },
  conv15:    { rate: 7.2,  yrs: 15, dp: 25,  kind: 'home',  min: 0,    cfGate: true },
  dscr:      { rate: 8.25, yrs: 30, dp: 25,  kind: 'home',  min: 1.0,  cfGate: true },
  fha:       { rate: 7.0,  yrs: 30, dp: 3.5, kind: 'home',  min: 0,    cfGate: true, mip: true, live: true },
  k203:      { rate: 7.25, yrs: 30, dp: 3.5, kind: 'home',  min: 0,    cfGate: true, mip: true, live: true, rehabFinanced: true, rehabCap: 75000 },
  mfFha:     { rate: 7.0,  yrs: 30, dp: 3.5, kind: 'multi', min: 0,    cfGate: true, mip: true, live: true, selfSuff: true },
  mfK203:    { rate: 7.25, yrs: 30, dp: 3.5, kind: 'multi', min: 0,    cfGate: true, mip: true, live: true, selfSuff: true, defaultRehab: 40000 },
  mfConvOO:  { rate: 7.4,  yrs: 30, dp: 5,   kind: 'multi', min: 0,    cfGate: true, pmi: 0.6, live: true },
  mfVa:      { rate: 6.9,  yrs: 30, dp: 0,   kind: 'multi', min: 0,    cfGate: true, vaFee: 2.15, live: true, needsVA: true },
  mfConvInv: { rate: 7.9,  yrs: 30, dp: 25,  kind: 'multi', min: 0,    cfGate: true },
  mfDscr:    { rate: 8.25, yrs: 30, dp: 25,  kind: 'multi', min: 1.1,  cfGate: true },
  mfBlanket: { rate: 8.5,  yrs: 30, dp: 25,  kind: 'multi', min: 1.15, cfGate: true },
  mfBank5:   { rate: 7.0,  yrs: 25, dp: 25,  kind: 'multi', min: 1.25 },
  mfBank10:  { rate: 7.25, yrs: 25, dp: 25,  kind: 'multi', min: 1.25, assumedYrs: true },
  mfAgency:  { rate: 6.4,  yrs: 30, dp: 25,  kind: 'multi', min: 1.25, sponsor: true },
  mfSbl:     { rate: 6.75, yrs: 25, dp: 25,  kind: 'multi', min: 1.25, assumedYrs: true, sponsor: true },
  mfHud:     { rate: 6.0,  yrs: 25, dp: 25,  kind: 'multi', min: 1.25, assumedYrs: true, sponsor: true },
  mfCmbs:    { rate: 6.75, yrs: 25, dp: 25,  kind: 'multi', min: 1.25, assumedYrs: true, sponsor: true, debtYield: 0.08 },
  comm25:    { rate: 7.25, yrs: 25, dp: 25,  kind: 'comm',  min: 1.25 },
  sba7a:     { rate: 9.75, yrs: 10, dp: 10,  kind: 'biz',   min: 1.25, loanMax: 5000000 },
  sba504:    { rate: 6.85, yrs: 25, dp: 10,  kind: 'biz',   min: 1.25 },
  sellerb:   { rate: 7.0,  yrs: 5,  dp: 50,  kind: 'biz',   min: 1.25 },
};

// Loan limits (2026 national figures; FHA uses HUD's low-cost floor so a card passes in any county).
const CONFORMING = { 1: 832750, 2: 1066250, 3: 1288800, 4: 1601750 };
const FHA_FLOOR = { 1: 541287, 2: 693063, 3: 837720, 4: 1041138 };

// Engine constants recovered from the 30 templates.
const VACANCY = 0.07;          // the app's default vacancy
const MGMT_DEFAULT = 0.08;     // starting management of rent (area average replaces it under MF1)
const REPAIRS_PCT_YR = 0.01;   // repairs, a yearly percent of value
const MF_UNIT_COST = 242.5;    // engine's default tax + insurance per unit a month, buildings
const MF_PACK_COST = 304;      // same, per house in a pack

function pmt(L, rate, yrs) { const r = rate / 1200, n = yrs * 12; return L * r / (1 - Math.pow(1 + r, -n)); }

function evalCard(c) {
  const ln = LOANS[c.loanId];
  if (!ln) return { ok: false, fails: ['unknown loan ' + c.loanId] };
  const f = c.f, P = f.price, R = f.rent;
  const dp = (f.dp != null ? f.dp : ln.dp) / 100;
  const rate = f.rate != null ? f.rate : ln.rate;
  let financedRehab = 0;
  if (ln.rehabFinanced) financedRehab = f.capex || 0;
  if (ln.defaultRehab) financedRehab = ln.defaultRehab;
  let loan = (P + financedRehab) * (1 - dp);
  if (ln.mip) loan *= 1.0175;
  if (ln.vaFee) loan *= 1 + ln.vaFee / 100;
  let pay = loan > 0 ? pmt(loan, rate, ln.yrs) : 0;
  if (ln.mip) pay += loan * 0.0055 / 12;
  if (ln.pmi) pay += loan * ln.pmi / 100 / 12;
  let noi, lenderNoi;
  const units = c.units || 1;
  if (c.cat === 'business') {
    noi = R;
    lenderNoi = R - (c.managerPayPctOfRevenue || 0) / 100 * f.revenue;
  } else if (c.cat === 'multi') {
    noi = R * (1 - VACANCY) * (1 - MGMT_DEFAULT) - REPAIRS_PCT_YR * P / 12 - units * (c.pack ? MF_PACK_COST : MF_UNIT_COST);
    lenderNoi = noi;
  } else {
    const m = f.mgmtPct != null ? f.mgmtPct / 100 : MGMT_DEFAULT;
    noi = R * (1 - VACANCY) * (1 - m) - (f.tax || 0) - (f.ins || 0) - (f.hoa || 0) - REPAIRS_PCT_YR * P / 12;
    lenderNoi = noi;
  }
  const cf = noi - pay;
  const dscr = pay > 0 ? lenderNoi / pay : 99;
  const fails = [];
  if (!(P > 0) || !(noi > 0)) fails.push('no price or no income');
  // A small margin over each minimum, so the real engine (rounding, closing details) still passes.
  const margin = ln.assumedYrs ? 0 : 0.02; // assumed-term loans are already checked at a short 25-year amortization
  if (ln.min && dscr < ln.min + margin) fails.push(`DSCR ${dscr.toFixed(2)} < ${ln.min}`);
  if (ln.cfGate && cf < 20) fails.push(`cash flow ${cf.toFixed(0)} < $20`);
  if (c.cat === 'business' && dscr < 1.25 + 0.03) fails.push(`DSCR after manager pay ${dscr.toFixed(2)} < 1.28`);
  if (ln.selfSuff && units >= 3 && 0.75 * R < pay + units * MF_UNIT_COST) fails.push('FHA self-sufficiency');
  if (ln.debtYield && noi * 12 / loan < ln.debtYield) fails.push('CMBS debt yield');
  if (ln.loanMax && loan > ln.loanMax) fails.push('loan over SBA 7(a) cap');
  if (ln.rehabCap && (f.capex || 0) > ln.rehabCap) fails.push('203(k) rehab cap');
  if (['conv30', 'conv15', 'mfConvInv', 'mfConvOO'].includes(c.loanId)) {
    const lim = CONFORMING[Math.min(units, 4)];
    if (loan > lim) fails.push('over conforming limit');
  }
  if (['fha', 'k203', 'mfFha', 'mfK203'].includes(c.loanId) && loan > FHA_FLOOR[Math.min(units, 4)]) fails.push('over FHA limit');
  if (['dscr', 'mfDscr'].includes(c.loanId) && (loan > 1500000 || loan < 75000)) fails.push('DSCR loan outside $75k to $1.5M');
  if (['mfAgency', 'mfSbl', 'mfCmbs', 'mfHud'].includes(c.loanId) && loan < 1000000) fails.push('agency-type loan under $1M');
  // Cash in: down payment, closing, any rehab paid in cash (an estimate for tiers only).
  const down = (P + financedRehab) * dp;
  const closePct = c.cat === 'business' ? (c.loanId === 'sba7a' ? 0.045 : 0.03) : c.cat === 'commercial' ? 0.03 : 0.04;
  const cashRehab = ln.rehabFinanced || ln.defaultRehab ? 0 : (f.capex || 0);
  const cashIn = down + P * closePct + cashRehab;
  return { ok: fails.length === 0, fails, loan, pay, noi, lenderNoi, cf, dscr, cashIn, down };
}

module.exports = { LOANS, evalCard, pmt, CONFORMING, FHA_FLOOR };
