/* SB1 (Austin, 2026-12-14): every sample that can be loaded must have no error that would stop the plan from happening, and every
   asset a sample sells must sell at a cash profit above $0.
   Verbatim: "Every sample that can be loaded shouldn't have any errors. It can have minor errors, like an asset being a large percent of
   the portfolio, but there cannot be errors that prevent the plan from happening. For example a number of assets have a dscr under 1.25
   which would prevent lenders from offering a loan." and "In every example sample, every sold asset needs to have a positive profit."
   This file only READS the engine (E.feasible / E.plan / E.planR / E.planIn); it never changes a limit. A blocker is anything a lender or
   the cash plan would use to stop a purchase:
     - a planned asset whose own verdict is 'no' (loan over a program limit, cash to close never there, DTI over the limit at closing, ...)
     - a planned asset whose loan DSCR is UNDER the minimum its loan wants (also when the app shows it only as a caution because it is
       within 0.05 of the minimum: under the minimum is under the minimum)
     - a portfolio test that fails: funding, debt-to-income peak over the lender limit, total debt over the debt-vs-value cap, cash runs out
     - a planned asset the plan never buys
     - an asset the sample sells inside the plan at a cash profit after tax of $0 or less (in today's dollars, future dollars and the
       engine's own month dollars)
   Minor (allowed, listed only): one asset a large share of the portfolio, a rich price (low cap rate), a DSCR at or just above the
   minimum, a DTI near the limit, long hours, a thin stress / runway test, a late last purchase, and the job-money top-up note. */
'use strict';
const SAMPLES = (E) => [
  ['realistic sample', E.seed],
  ['stretch (607 Siena Way)', E.seedStretch],
  ['$120M scenario', E.seedBig],
  ['$38.7M house scenario', E.seedStradella],
  ['default plan', E.seedPlan],
];
/* EXPECTATION CHANGE (SEP1, Austin 12-17: Real and Planned are fully separate; a sample puts nothing on Real): was the seed as written (3 assets owned) and the seed with a real owned home merged into its list, both planned as one mixed list;
   now what the app loads (E.sampleFor) on a device with nothing on Real and on one that owns a home, each checked as the PLANNED plan (E.plannedOnly: the owned home's loan and rent count in the lender checks only). Also a blocker: an owned asset the sample brought. */
/* a typical real (owned) asset a person may have */
const REAL = (E) =>
  E.newAsset('house', 'conv30', {
    id: 'sb1-own',
    addr: '1 Test Owned Rd',
    status: 'owned',
    price: 240000,
    rate: 6.75,
    paid: 24,
    rent: 2150,
    tax: 240,
    ins: 110,
    growth: 4,
  });
function blockers(E, S) {
  const out = [],
    pl = E.plan(S),
    fin = E.finance(S, pl),
    fe = fin.feas;
  const name = (id) => {
    const h = S.houses.find((x) => x.id === id);
    return h ? h.addr || id : id;
  };
  fe.planned.forEach((id) => {
    const a = fe.assets[id];
    if (!a) return;
    if (a.verdict === 'no') {
      const c = a.criteria.find((x) => x.hard && x.status === 'fail') || a.top || {};
      out.push(name(id) + ': not possible (' + (c.text || c.short || c.id) + ')');
    }
    const h = S.houses.find((x) => x.id === id),
      d = E.dscrOf(S, h);
    if (d.tested && d.value !== null && d.value < d.min - 1e-9 && a.verdict !== 'no')
      out.push(name(id) + ': DSCR ' + d.value.toFixed(2) + ' under the ' + d.min + ' its loan wants');
  });
  fe.criteria.forEach((c) => {
    if (c.status !== 'fail') return;
    if (c.hard || c.id === 'p-dti' || c.id === 'p-funding' || c.id === 'p-cltv' || c.id === 'p-cash')
      out.push('portfolio: ' + c.label + ' fails (' + c.measured + ', ' + c.limit + ')');
  });
  pl.unfunded.forEach((id) => out.push(name(id) + ': never bought in the plan'));
  const views = [
    ['month dollars', pl],
    ["today's dollars", E.planR(S)],
    ['future dollars', E.planIn(S, 'future', 0)],
  ];
  Object.keys(pl.exits || {}).forEach((id) => {
    if (!(pl.sellAt[id] <= pl.planM)) return;
    views.forEach(([u, p]) => {
      const ex = p.exits && p.exits[id];
      if (ex && !(Math.round(ex.profit) > 0))
        out.push(name(id) + ': sold in month ' + pl.sellAt[id] + ' at a cash profit of $' + Math.round(ex.profit) + ' (' + u + ')');
    });
  });
  return out;
}
/* the minor warnings left (for the report only) */
function minors(E, S) {
  const pl = E.plan(S),
    fin = E.finance(S, pl);
  return fin.reasons.filter((r) => r.sev !== 'ok').map((r) => r.text);
}
function run(E) {
  const res = [];
  SAMPLES(E).forEach(([n, fn]) => {
    const load = (own) => E.sampleFor(fn, { houses: own }),
      onReal = (S, n0) => (S.houses.filter((h) => h.status === 'owned').length === n0 ? [] : ['the sample put an asset on Real']),
      a = load([]),
      b = load([REAL(E)]),
      pa = E.plannedOnly(a),
      pb = E.plannedOnly(b),
      moved = JSON.stringify(E.plan(pa).purchase) === JSON.stringify(E.plan(pb).purchase) ? [] : ['the home on Real moved a planned buy'];
    res.push({ name: n, blockers: onReal(a, 0).concat(blockers(E, pa)), minors: minors(E, pa) });
    res.push({ name: n + ' + a real owned home', blockers: onReal(b, 1).concat(moved, blockers(E, pb)), minors: [] });
  });
  return res;
}
module.exports = { run, blockers, minors, SAMPLES };
if (require.main === module) {
  const E = require(process.argv[2] ? require('path').resolve(process.argv[2]) : require('path').resolve(__dirname, '../../v4/engine.js'));
  const r = run(E);
  r.forEach((x) => {
    console.log((x.blockers.length ? 'FAIL ' : 'ok   ') + x.name);
    x.blockers.forEach((b) => console.log('   x ' + b));
    if (process.argv.includes('--minor')) x.minors.forEach((b) => console.log('   - ' + b));
  });
  process.exit(r.some((x) => x.blockers.length) ? 1 : 0);
}
