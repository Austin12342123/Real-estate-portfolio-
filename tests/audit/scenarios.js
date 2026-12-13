/* Accuracy audit scenarios: 60 distinct portfolios (seeded mix + named edge cases). Each = { id, note, S }. Built with the engine's own constructors (newHouse/samplePersonal) so the
   stored shape is exactly what the app stores; every NUMBER is set here explicitly so the oracle knows the inputs. */
'use strict';
const path = require('path');
const E = require(process.env.ENGINE_PATH || path.join(__dirname, '../../prototype/v4/engine.js'));
function rng(seed) { let s = seed >>> 0 || 1; const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let k = 0; k < 8; k++) f(); return f; } /* warm-up: a small seed's first draws are tiny (supervisor: every S01-S40 had 0 jobs) */
const pick = (r, a) => a[Math.floor(r() * a.length)];
const STATES = ['GA', 'OH', 'TX', 'FL', 'IN', 'TN', 'MO', 'NJ', 'CA', 'NY', 'IL', 'AZ', 'NC', 'MI', 'PA'];
function job(r, i, gross, taxNull) { return { id: 'j' + i, name: 'Job ' + i, kind: 'salary', gross, raise: pick(r, [0, 2, 3, 4]), tax: taxNull ? null : pick(r, [18, 22, 24, 28]), hours: 40, start: 0, end: null }; }
function asset(r, i, kind, status) {
  let h;
  if (kind === 'house') {
    const price = Math.round((90000 + r() * 610000) / 1000) * 1000, loanId = pick(r, ['conv30', 'conv15', 'dscr', 'fha', 'va', 'cashh', 'iohome', 'hardm', 'heloc', 'conv40', 'sellerh', 'private', 'subto', 'k203']);
    h = E.newHouse({ type: 'house', loanId, addr: 'H' + i, price, rent: Math.round(price * (0.006 + r() * 0.006)), state: pick(r, STATES) });
  } else if (kind === 'multi') {
    const units = pick(r, [2, 3, 4, 6, 12, 24]), price = units * Math.round(80000 + r() * 120000);
    const loanId = units <= 4 ? pick(r, ['mfFha', 'mfConvInv', 'mfDscr', 'mfVa']) : pick(r, ['mfAgency', 'mfSbl', 'mfBank5', 'mfCmbs', 'mfHud']);
    h = E.newHouse({ type: 'house', kind: 'multi', units, loanId, addr: 'M' + i, price, rent: Math.round(price * (0.007 + r() * 0.004)), tax: Math.round(price * 0.012 / 12), ins: Math.round(units * 60), hoa: 0 });
  } else if (kind === 'commercial') {
    const price = Math.round((400000 + r() * 4600000) / 1000) * 1000, loanId = pick(r, ['comm25', 'sba504', 'bridge', 'sellerc']);
    h = E.newHouse({ type: 'commercial', loanId, addr: 'C' + i, price, rent: Math.round(price * (0.006 + r() * 0.004)), tax: Math.round(price * 0.0125 / 12), ins: Math.round(price * 0.003 / 12), hoa: Math.round(price * 0.002 / 12), nnn: pick(r, [0, 50, 85, 100]) });
  } else {
    const price = Math.round((150000 + r() * 4850000) / 1000) * 1000, loanId = pick(r, ['sba7a', 'bankbiz', 'sellerb', 'cashb']);
    h = E.newHouse({ type: 'business', loanId, addr: 'B' + i, price, rent: Math.round(price / pick(r, [2.5, 3, 3.5, 4]) / 12) });
  }
  h.id = 'a' + i; h.status = status; h.growth = pick(r, [null, 0, 2, 3, 4, 5]); h.exit = 'hold';
  if (status === 'owned') h.paid = pick(r, [0, 6, 24, 60, 120]);
  return h;
}
function base(r, o) {
  const S = E.seedPlan(); S.houses = [];
  S.g = Object.assign({}, E.GDEF, { autoPay: false, planYears: o.years || 20, horizon: 480, otherDebt: o.otherDebt || 0 });
  S.p = Object.assign(E.samplePersonal(), { cash: o.cash, cashApy: o.apy == null ? 3 : o.apy, inflation: o.infl == null ? 3 : o.infl, living: o.living || 3600, housing: o.housing || 0, emergencyMonths: 0, statePct: o.state || 0, jobs: o.jobs || [] });
  return S;
}
const list = [];
/* 40 seeded mixes */
for (let n = 1; n <= 40; n++) {
  const r = rng(1000 + n), kinds = n <= 10 ? ['house'] : n <= 18 ? ['house', 'multi'] : n <= 26 ? ['house', 'commercial'] : n <= 34 ? ['house', 'business', 'commercial'] : ['multi', 'business'];
  const jobs = []; const nj = pick(r, [0, 1, 1, 1, 2]); for (let j = 0; j < nj; j++) jobs.push(job(r, j, Math.round((30000 + r() * 270000) / 1000) * 1000, r() < 0.4));
  const S = base(r, { cash: Math.round(r() * 400000), jobs, infl: pick(r, [0, 2, 3, 4]), apy: pick(r, [0, 1, 3, 4.5]), living: pick(r, [2000, 3600, 6000]), otherDebt: pick(r, [0, 300, 900]), housing: pick(r, [0, 1400, 2500]), state: pick(r, [0, 0, 4.5, 9.3]), years: pick(r, [10, 20, 30]) });
  const na = 1 + Math.floor(r() * 6);
  for (let i = 0; i < na; i++) S.houses.push(asset(r, n * 10 + i, pick(r, kinds), r() < 0.35 ? 'owned' : 'planned'));
  list.push({ id: 'S' + String(n).padStart(2, '0'), note: 'seeded mix ' + kinds.join('+'), S });
}
/* 20 named edge cases */
const R0 = rng(7);
const ed = (id, note, f) => { const S = base(R0, { cash: 50000, jobs: [job(R0, 0, 90000, false)] }); f(S); list.push({ id, note, S }); };
ed('E01', 'zero income, zero cash, one planned home', (S) => { S.p.jobs = []; S.p.cash = 0; S.houses.push(asset(rng(1), 1, 'house', 'planned')); });
ed('E02', 'negative cash flow owned home (rent far below costs)', (S) => { const h = asset(rng(2), 2, 'house', 'owned'); h.loanId = 'conv30'; E.applyLoan(h, 'conv30'); h.rent = Math.round(h.price * 0.003); S.houses.push(h); });
ed('E03', 'FHA 3.5% down owner-occupied', (S) => { const h = E.newHouse({ loanId: 'fha', price: 350000, rent: 2600, tax: 300, ins: 150 }); h.id = 'f'; h.status = 'owned'; h.paid = 12; S.houses.push(h); });
ed('E04', 'VA 0% down', (S) => { const h = E.newHouse({ loanId: 'va', price: 420000, rent: 3000, tax: 350, ins: 160 }); h.id = 'v'; h.status = 'owned'; S.houses.push(h); });
ed('E05', 'all cash home', (S) => { const h = E.newHouse({ loanId: 'cashh', price: 180000, rent: 1600, tax: 180, ins: 100 }); h.id = 'c'; h.status = 'owned'; S.houses.push(h); });
ed('E06', 'conventional 5% down (max leverage conventional)', (S) => { const h = E.newHouse({ loanId: 'conv30', price: 300000, rent: 2200, tax: 300, ins: 120 }); h.dp = 5; h.id = 'x'; h.status = 'owned'; S.houses.push(h); });
ed('E07', 'very large portfolio (seed plan, 36 assets)', (S) => { const P = E.seedPlan(); S.houses = P.houses; S.g = Object.assign({}, P.g, { autoPay: false }); });
ed('E08', 'business heavy, 4 businesses', (S) => { const r = rng(8); for (let i = 0; i < 4; i++) S.houses.push(asset(r, 80 + i, 'business', i ? 'planned' : 'owned')); });
ed('E09', 'sold asset: home sold at month 60 with 6% selling cost', (S) => { const h = E.newHouse({ loanId: 'conv30', price: 250000, rent: 2000, tax: 250, ins: 110 }); h.id = 's'; h.status = 'owned'; h.paid = 24; h.growth = 4; h.exit = 'sell'; h.exitMonth = 60; S.houses.push(h); });
ed('E10', 'plan end 5 years', (S) => { S.g.planYears = 5; S.houses.push(asset(rng(10), 100, 'house', 'owned')); });
ed('E11', 'plan end 40 years', (S) => { S.g.planYears = 40; S.houses.push(asset(rng(11), 110, 'house', 'owned')); S.houses.push(asset(rng(12), 111, 'commercial', 'planned')); });
ed('E12', 'inflation 0 (today = future dollars)', (S) => { S.p.inflation = 0; S.houses.push(asset(rng(13), 120, 'house', 'owned')); });
ed('E13', 'inflation 8%', (S) => { S.p.inflation = 8; S.houses.push(asset(rng(14), 130, 'house', 'owned')); });
ed('E14', 'interest-only 10y investor loan refinanced at maturity', (S) => { const h = E.newHouse({ loanId: 'iohome', price: 400000, rent: 3100, tax: 350, ins: 130 }); h.id = 'io'; h.status = 'owned'; h.paid = 100; S.houses.push(h); });
ed('E15', 'seller financing 5-year balloon', (S) => { const h = E.newHouse({ loanId: 'sellerh', price: 260000, rent: 2100, tax: 240, ins: 100 }); h.id = 'sb'; h.status = 'owned'; h.paid = 50; S.houses.push(h); });
ed('E16', 'high earner $600k + state 9.3%', (S) => { S.p.jobs = [job(R0, 1, 600000, true)]; S.p.statePct = 9.3; const r = rng(16); S.houses.push(asset(r, 160, 'commercial', 'owned')); S.houses.push(asset(r, 161, 'house', 'owned')); });
ed('E17', 'extra payments $500/mo on owned home', (S) => { const h = E.newHouse({ loanId: 'conv30', price: 280000, rent: 2300, tax: 260, ins: 110 }); h.id = 'xp'; h.status = 'owned'; h.paid = 36; h.extra = 500; S.houses.push(h); });
ed('E18', 'multi-family seeded (rng 18), owned', (S) => { S.houses.push(asset(rng(18), 180, 'multi', 'owned')); });
ed('E19', 'FHA 4-plex owner lives in 1 unit', (S) => { const h = E.newHouse({ kind: 'multi', units: 4, loanId: 'mfFha', price: 600000, rent: 6400, tax: 600, ins: 260, liveUnits: 1 }); h.id = 'fp'; h.status = 'owned'; S.houses.push(h); });
ed('E20', 'hourly job only, no assets', (S) => { S.p.jobs = [{ id: 'h', name: 'Hourly', kind: 'hourly', gross: 41600, raise: 2, tax: null, hours: 40, start: 0, end: null }]; });
/* supervisor round 2: the 17 multi-family presets the seeded mix never reached, one owned building each (E21-E37) */
[['mfConvOO', 4], ['mfK203', 4], ['mfBlanket', 6], ['mfSbl', 12], ['mfHud', 30], ['mfBank10', 8], ['mfCmbs', 40], ['mfSba504', 6], ['mfBridge', 10], ['mfSeller', 6], ['mfSellerIO', 6], ['mfAssume', 8], ['mfLease', 6], ['mfSubTo', 4], ['mfJv', 16], ['mfCash', 4], ['mfDscr', 4]].forEach(([loanId, units], k) => {
  if (!E.loanById(loanId)) return;
  ed('E' + (21 + k), 'multi-family ' + units + ' units, ' + loanId, (S) => { const h = E.newHouse({ kind: 'multi', units, loanId, price: units * 150000, rent: Math.round(units * 150000 * 0.0085), tax: Math.round(units * 150000 * 0.012 / 12), ins: units * 70, liveUnits: /OO|K203|Fha|Va/.test(loanId) ? 1 : 0 }); h.id = 'mf' + k; h.status = 'owned'; h.paid = 12 + k; S.houses.push(h); });
});
module.exports = { E, list };
