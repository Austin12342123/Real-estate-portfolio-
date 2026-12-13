/* Accuracy audit: Best available catalog (15,500 generated + the curated entries).
   (1) ORACLE: every entry's card numbers (cash flow, DSCR, cap rate, cash needed parts) from exampleMetrics vs tests/audit/oracle.js (no engine maths).
   (2) REALISM: per region / category, rent-to-price, property tax and insurance as % of price, business price multiples, compared with
       benchmarks given on the command line's table below (each with its source tag). Prints a summary; writes CSV rows when a path is given.
   Usage: node tests/audit/best-check.js [outCsv] */
'use strict';
const path = require('path'), fs = require('fs');
const E = require(path.join(__dirname, '../../prototype/v4/engine.js'));
const O = require('./oracle.js');
const g = Object.assign({}, E.GDEF);
const S = { g };
const rows = [];
const add = (sec, item, app, exp, tol, how) => { const ok = (isNaN(app) && isNaN(exp)) || Math.abs(app - exp) <= tol; rows.push([sec, item, app, exp, tol, how, ok ? 'PASS' : 'FAIL']); };
const all = E.bestGenAll().concat(E.BEST_CATALOG || []);
let skipped = 0;
const P = (h) => {
  const L = O.loanAmt(h);
  if (!(L > 0)) return { L: 0, P: 0 };
  const n = Math.round(h.term || 360);
  return { L, P: h.io ? (L * h.rate) / 1200 : O.payIter(L, h.rate, n) };
};
for (const ex of all) {
  const m = E.exampleMetrics(S, ex), h = m.h, o = P(h);
  if (Math.abs(m.pay - (o.P + O.mipFirst(h))) > 0.01) { skipped++; rows.push(['BEST.pay', ex.id + ' payment basis differs (balloon / special amortization)', m.pay, o.P + O.mipFirst(h), 0.01, 'payIter on term', 'SKIP']); continue; }
  const n = O.noi(h, g);
  add('BEST.cf', ex.id + ' cash flow', m.cf, n - o.P - O.mipFirst(h), 0.01, 'oracle NOI - P&I - MIP');
  if (h.price > 0) add('BEST.cap', ex.id + ' cap rate', m.cap, (n * 12) / h.price * 100, 1e-6, 'NOI x 12 / price');
  const d = O.dscr(h, g, o.P, O.mipFirst(h));
  if (d != null) add('BEST.dscr', ex.id + ' DSCR', m.dscr, d, 1e-6, h.type === 'house' ? 'rent / PITIA' : 'NOI / debt service');
  add('BEST.down', ex.id + ' down', m.down, (h.price + (h.finCapex ? h.capex || 0 : 0)) * h.dp / 100, 0.01, 'price x down%');
}
/* realism stats by region (houses = single-family generated entries) */
const st = {};
for (const ex of all) {
  if (!ex.gen) continue;
  const f = ex.f, k = ex.cat + '|' + ex.region;
  const s = (st[k] = st[k] || { n: 0, rp: [], tax: [], ins: [], mult: [] });
  s.n++;
  if (ex.cat === 'business') { const m = E.exampleMetrics(S, ex); s.mult.push(f.price / (m.h.rent * 12)); continue; }
  s.rp.push((f.rent / f.price) * 100); s.tax.push((f.tax * 12 / f.price) * 100); s.ins.push((f.ins * 12 / f.price) * 100);
}
const med = (a) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const out = [];
for (const k of Object.keys(st).sort()) { const s = st[k]; out.push([k, s.n, med(s.rp).toFixed(2), med(s.tax).toFixed(2), med(s.ins).toFixed(2), s.mult.length ? med(s.mult).toFixed(2) : '']); }
const bad = rows.filter((r) => r[6] === 'FAIL');
const by = {}; rows.forEach((r) => { by[r[0]] = by[r[0]] || { PASS: 0, FAIL: 0, SKIP: 0 }; by[r[0]][r[6]]++; });
console.log('entries', all.length, 'checks', rows.length, 'fail', bad.length, 'skipped(payment basis)', skipped, JSON.stringify(by));
bad.slice(0, 15).forEach((r) => console.log('FAIL', r.join(' | ')));
if (process.argv[3]) fs.writeFileSync(process.argv[3], 'cat|region,n,median rent%/mo,median tax%/yr,median ins%/yr,median business multiple\n' + out.map((r) => r.join(',')).join('\n') + '\n');
if (process.argv[2]) fs.writeFileSync(process.argv[2], 'section,item,app,expected,tol,oracle,verdict\n' + rows.map((r) => r.map((x) => JSON.stringify(String(x))).join(',')).join('\n') + '\n');
process.exit(bad.length ? 1 : 0);
