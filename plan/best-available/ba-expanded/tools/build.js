// Builds best-available-templates-expanded.json from the four generators.
// Run: node build.js   (writes ../best-available-templates-expanded.json and ../build-report.json)
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./gen-common.js');

const TARGET = { house: 250, multi: 250, commercial: 250, business: Infinity };
const QUOTA = { multi: { 'small-live': 70, 'small-investor': 65, pack: 45, bldg: 70 } };
const gens = { house: require('./gen-house.js'), multi: require('./gen-multi.js'), commercial: require('./gen-comm.js'), business: require('./gen-biz.js') };

function typeOf(id) {
  const p = id.split('-');
  return (p[1] === 'str' || p[1] === 'pack') ? p[1] + '-' + p[2] : p[1];
}

const report = { built: new Date().toISOString(), cats: {} };
const all = [];
for (const [cat, g] of Object.entries(gens)) {
  const cands = g.build();
  const passing = cands.filter(c => !c.dropped);
  const failed = cands.filter(c => c.dropped);
  const rnd = C.rng(20261203 + cat.length);
  // Seeded shuffle so sizes and loans mix, then take turns by group and market.
  for (let i = passing.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [passing[i], passing[j]] = [passing[j], passing[i]]; }
  // Two cards whose numbers are identical (same loan, price, rent and costs) count as the same deal for the app,
  // even in different towns, so keep only the first of each.
  const sigSeen = new Set(); let sameNumbers = 0;
  for (let i = 0; i < passing.length; i++) {
    const c = passing[i]; const sig = c.loanId + '|' + JSON.stringify(c.f) + '|' + (c.units || '');
    if (sigSeen.has(sig)) { passing.splice(i--, 1); sameNumbers++; } else sigSeen.add(sig);
  }
  const mk = c => (c.tags.market || c.tags.size || '') + '/' + c.loanId;
  let picked;
  if (QUOTA[cat]) {
    // Fixed share per family so big buildings don't crowd out live-in and small investor deals.
    picked = [];
    for (const [top, n] of Object.entries(QUOTA[cat])) {
      const pool = passing.filter(c => c._group.split('-')[0] === top || c._group === top);
      picked.push(...C.spreadByMarket(pool, Math.min(n, pool.length), c => c._group, mk));
    }
  } else picked = Number.isFinite(TARGET[cat]) ? C.spreadByMarket(passing, TARGET[cat], c => c._group, mk) : passing;
  picked.sort((a, b) => a.id < b.id ? -1 : 1);
  for (const c of picked) {
    c.tags.type = typeOf(c.id);
    if (c.loanId === 'sba504' && c.f.dp === 10) delete c.f.dp;
    const e = c._e;
    c.check = { cashFlow: Math.round(e.cf), dscr: +e.dscr.toFixed(2), cashIn: Math.round(e.cashIn / 1000) * 1000 };
    delete c._e; delete c._group; delete c._key;
    all.push(c);
  }
  report.cats[cat] = { combinationsTried: cands.length, passedGates: passing.length + sameNumbers, sameNumbersRemoved: sameNumbers, failedGates: failed.length, kept: picked.length, failedExamples: failed.slice(0, 400).map(f => f.why) };
}

const out = {
  note: 'Best available example cards, expanded set (Dec 3 2026). Same fields as best-available-templates.json (price, rent or revenue and margin, monthly tax, ins and hoa (other monthly costs for short-term and mid-term rentals and running costs for gross-lease commercial), nnn, mgmtPct, dp in percent, rate only where it differs, capex, capexMonths, arv; units and pack for multi-family; hoursPerWeek and managerPayPctOfRevenue for businesses). New per card: tags (type, kind, strategy, condition, market or industry, size, live, work) for filters, why and basis text, and check (cash flow, DSCR and cash in from the model in tools/model.js, for reference only; the engine recomputes them). Figures are typical estimates for late 2026, not listings. The original 30 stay in best-available-templates.json.',
  counts: Object.fromEntries(Object.keys(gens).map(k => [k, all.filter(c => c.cat === k).length])),
  templates: all,
};
const dir = path.join(__dirname, '..');
fs.writeFileSync(path.join(dir, '..', 'best-available-templates-expanded.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(dir, 'build-report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(out.counts), 'total', all.length);
for (const [k, v] of Object.entries(report.cats)) console.log(k, 'tried', v.combinationsTried, 'passed', v.passedGates, 'failed', v.failedGates, 'kept', v.kept);
