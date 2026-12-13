/* PMI (Austin's decision 2026-12-13, option A): conventional loans with less than 20% down pay private mortgage insurance, default 0.5% of the loan a year,
   until the balance reaches 78% of the ORIGINAL value (CFPB / Homeowners Protection Act automatic termination), then 0.
   ORACLE (no engine maths): monthly PMI = original loan x rate / 12 while balance (month recurrence) > 78% of the price, else 0.
   Checks: preset defaults, first-month mortgage insurance, the month PMI stops, plan monthly cash flow of the asset at sample months (rent after costs - P&I - PMI),
   20% down or more = no PMI, FHA unchanged, typed PMI rate respected, stored loan without the field gets the default on load (normalize).
   Usage: node tests/audit/pmi-check.js ; exit 1 on any FAIL. */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../prototype/v4/engine.js'));
const O = require('./oracle.js');
let fail = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fail++; console.log('FAIL', msg); } };
const near = (a, b, t, msg) => ok(Number.isFinite(a) && Math.abs(a - b) <= t, msg + ' app ' + a + ' oracle ' + b);
/* 1) presets */
for (const id of ['conv30', 'conv15', 'conv40', 'mfConvOO', 'mfConvInv']) { const l = E.loanById(id); ok(l && l.pmi === 0.5, id + ' preset pmi 0.5 (got ' + (l && l.pmi) + ')'); }
for (const id of ['fha', 'va', 'dscr', 'cashh']) { const l = E.loanById(id); ok(l && !(l.pmi > 0), id + ' has no PMI'); }
/* 2) one home at several down payments / PMI rates */
const pmiOracle = (price, dp, rate, term, pmiPct) => { const L = price * (1 - dp / 100), P = O.payIter(L, rate, term); let B = L; const out = []; for (let m = 0; m <= term; m++) { out.push({ B, pmi: dp < 20 && pmiPct > 0 && B > 0.78 * price + 1e-9 ? L * pmiPct / 100 / 12 : 0, P }); B = B * (1 + rate / 1200) - P; if (B < 0) B = 0; } return out; };
for (const [dp, pmiPct] of [[5, null], [10, null], [15, 0.8], [19, null], [20, null], [3, 1.2]]) {
  const h = E.newHouse({ loanId: 'conv30', price: 300000, rent: 2400, tax: 225, ins: 205 });
  h.dp = dp; if (pmiPct != null) h.pmi = pmiPct;
  const r = pmiPct == null ? 0.5 : pmiPct, or = pmiOracle(300000, dp, h.rate, h.term, r);
  near(E.mipMonthly(h), or[0].pmi, 0.01, `dp ${dp}% pmi ${r}: first-month mortgage insurance`);
  const stop = or.findIndex((x) => x.pmi === 0);
  /* the month it stops, through the plan's own month-by-month asset cash flow */
  const S = E.seedPlan(); S.houses = [Object.assign(h, { id: 'p', status: 'owned', paid: 0 })]; S.g = Object.assign({}, E.GDEF, { autoPay: false, planYears: 30, horizon: 480 });
  S.p = Object.assign(E.samplePersonal(), { cash: 0, jobs: [], living: 0, inflation: 0, cashApy: 0 }); h.growth = 0;
  const pl = E.plan(S), noi = E.noiOf(S, h);
  for (const m of [1, Math.max(1, stop - 1), stop + 1, 200].filter((x) => x > 0 && x < 360)) {
    const cfApp = pl.series && pl.series.cf ? pl.series.cf[m] : null;
    const exp = noi - or[m].P - or[m].pmi;
    if (cfApp != null) near(cfApp, exp, 0.6, `dp ${dp}% month ${m} plan cash flow (PMI ${or[m].pmi.toFixed(2)})`);
  }
  if (dp >= 20) ok(stop === 0, 'dp ' + dp + '% no PMI at all');
}
/* 3) FHA unchanged: MIP 0.55% of the base loan */
const f = E.newHouse({ loanId: 'fha', price: 300000, rent: 2400, tax: 225, ins: 205 });
near(E.mipMonthly(f), 300000 * 0.965 * 0.0055 / 12, 0.01, 'FHA MIP unchanged');
/* 4) stored conventional loan saved before PMI existed (no field) gets the default on load */
const S0 = E.seedPlan(); const h0 = E.newHouse({ loanId: 'conv30', price: 250000, rent: 2000 }); h0.dp = 10; delete h0.pmi; h0.id = 'old'; S0.houses = [h0];
const N = E.normalize(JSON.parse(JSON.stringify(S0)));
ok(N.houses[0].pmi === 0.5, 'stored conv30 10% down without a pmi field -> 0.5 on load (got ' + N.houses[0].pmi + ')');
const h1 = JSON.parse(JSON.stringify(h0)); h1.pmi = 0; S0.houses = [h1];
ok(E.normalize(JSON.parse(JSON.stringify(S0))).houses[0].pmi === 0, 'a typed 0 stays 0');
console.log('PMI checks', n, 'fail', fail);
process.exit(fail ? 1 : 0);
