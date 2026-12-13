/* Accuracy audit: the Calculator (Simple / Scientific / Financial) vs an independent oracle.
   TVM: each of N, I/Y, PV, PMT, FV is solved by E.calc.tvm, then checked by SIMULATING the account period by period
   (balance starts at PV, payment at the start or end of each period, interest each period; at the end balance + FV must be 0).
   That simulation shares no formula with the app's closed forms. Plus textbook values, NPV/IRR by definition, CAGR, % change,
   simple and compound interest by repeated multiplication, the Loan tab (E.pmt) by simulation, and expression parsing.
   Usage: node tests/audit/calc-oracle.js [outCsv]  -> prints counts, exit 1 on any fail. */
'use strict';
const path = require('path'), fs = require('fs');
const E = require(path.join(__dirname, '../../prototype/v4/engine.js'));
const C = E.calc;
const rows = [];
const chk = (sec, item, app, exp, tol, how) => {
  const ok = app === exp || (typeof app === 'number' && typeof exp === 'number' && Math.abs(app - exp) <= tol);
  rows.push([sec, item, app, exp, tol, how, ok ? 'PASS' : 'FAIL']);
  return ok;
};
let seed = 12345;
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
/* period-by-period simulation; returns the end balance + FV (0 = consistent) */
function sim(v) {
  const ppy = v.ppy > 0 ? v.ppy : 1, i = v.iy / 100 / ppy, n = v.n;
  let bal = v.pv;
  const whole = Math.floor(n + 1e-9), frac = n - whole;
  for (let t = 0; t < whole; t++) { if (v.begin) bal += v.pmt; bal *= 1 + i; if (!v.begin) bal += v.pmt; }
  if (frac > 1e-9) { /* fractional N: continue the closed-form growth for the fraction (only used when solving N) */
    const g = Math.pow(1 + i, frac);
    bal = bal * g + (i === 0 ? v.pmt * frac : v.pmt * (v.begin ? 1 + i : 1) * (g - 1) / i);
  }
  return bal + v.fv;
}
/* 1. TVM: 200 random consistent cases, solve each variable */
for (let c = 0; c < 200; c++) {
  const ppy = [1, 4, 12, 12, 12, 26, 52][Math.floor(rnd() * 7)], years = 1 + Math.floor(rnd() * 30);
  const v = { n: ppy * years, iy: Math.round(rnd() * 1500) / 100, pv: Math.round((rnd() * 900000 + 1000)), pmt: 0, fv: 0, ppy, begin: rnd() < 0.3 };
  if (c % 4 === 3) v.iy = 0;
  v.fv = rnd() < 0.5 ? 0 : -Math.round(rnd() * v.pv);
  const pm = C.tvm('pmt', Object.assign({}, v, { pmt: NaN }));
  if (!pm.ok) { chk('TVM', 'case' + c + ' pmt solvable', false, true, 0, 'solver'); continue; }
  v.pmt = pm.v;
  const scale = Math.max(1, Math.abs(v.pv), Math.abs(v.fv), Math.abs(v.pmt) * v.n);
  chk('TVM', `c${c} PMT (n=${v.n},i=${v.iy}%,pv=${v.pv},fv=${v.fv},ppy=${ppy},begin=${v.begin})`, sim(v) / scale, 0, 1e-9, 'simulate balance, residual / scale');
  for (const k of ['fv', 'pv', 'n', 'iy']) {
    const r = C.tvm(k, Object.assign({}, v, { [k]: NaN }));
    if (k === 'iy' && v.iy === 0 && v.fv === 0) { /* rate 0: any solver answer must reproduce the flows */ }
    if (!r.ok) { chk('TVM', `c${c} ${k} solvable`, r.err, 'ok', 0, 'solver'); continue; }
    const w = Object.assign({}, v, { [k]: r.v });
    chk('TVM', `c${c} ${k}=${r.v.toFixed(6)} vs input ${v[k]}`, (k === 'iy' ? Math.abs(r.v - v[k]) : Math.abs(r.v - v[k]) / Math.max(1, Math.abs(v[k]))), 0, k === 'iy' ? 5e-5 : 1e-7, k === 'iy' ? 'recovers the input at the 4 decimals the box shows' : 'recovers the input it was built from');
    chk('TVM', `c${c} ${k} residual`, sim(w) / scale, 0, 1e-7, 'simulate balance with the solved value');
  }
}
/* textbook values (amortization tables / HP-12C manual style) */
const tb = (item, which, v, exp, tol) => { const r = C.tvm(which, Object.assign({ pv: 0, pmt: 0, fv: 0, ppy: 12, begin: false }, v, { [which]: NaN })); chk('TVM.textbook', item, r.ok ? +r.v.toFixed(2) : r.err, exp, tol, 'standard table'); };
tb('$300,000 30y 6% -> PMT -1798.65', 'pmt', { n: 360, iy: 6, pv: 300000 }, -1798.65, 0.005);
tb('$250,000 30y 6.5% -> PMT -1580.17', 'pmt', { n: 360, iy: 6.5, pv: 250000 }, -1580.17, 0.005);
tb('$200,000 15y 7% -> PMT -1797.66', 'pmt', { n: 180, iy: 7, pv: 200000 }, -1797.66, 0.005);
tb('$10,000 at 5% yearly for 10 y -> FV -16288.95', 'fv', { n: 10, iy: 5, pv: 10000, ppy: 1 }, -16288.95, 0.005);
tb('$100/mo 30y 7% end -> FV -121997.10', 'fv', { n: 360, iy: 7, pmt: 100 }, -121997.1, 0.01);
tb('annuity due $100/mo 30y 7% -> FV -122708.75', 'fv', { n: 360, iy: 7, pmt: 100, begin: true }, -122708.75, 0.01);
/* 2. Loan tab = E.pmt, simulated */
for (let c = 0; c < 60; c++) {
  const L = Math.round(20000 + rnd() * 1500000), r = Math.round(rnd() * 1200) / 100, y = [5, 10, 15, 20, 25, 30, 40][c % 7], n = y * 12;
  const p = E.pmt(L, r / 1200, n);
  let bal = L; for (let t = 0; t < n; t++) bal = bal * (1 + r / 1200) - p;
  chk('Loan', `L=${L} r=${r}% ${y}y pay=${p.toFixed(2)}`, bal / L, 0, 1e-9, 'balance after the last payment / loan');
}
/* 3. NPV / IRR by definition */
const irrCases = [[[-100, 110], 10], [[-1000, 300, 400, 500], null], [[-5000, 1000, 1000, 1000, 1000, 1000, 1000], null], [[-250000, 18000, 18000, 18000, 18000, 320000], null]];
irrCases.forEach(([f, known], k) => {
  const i = C.irr(f), npvAt = f.reduce((s, c, t) => s + c / Math.pow(1 + i / 100, t), 0);
  chk('IRR', `flows#${k} irr=${i && i.toFixed(4)}%`, npvAt / Math.abs(f[0]), 0, 1e-8, 'NPV at the IRR = 0');
  if (known != null) chk('IRR', `flows#${k} known`, +i.toFixed(6), known, 1e-6, 'textbook');
});
chk('IRR', '[-1000,300,400,500] = 8.8963%', +C.irr([-1000, 300, 400, 500]).toFixed(4), 8.8963, 0.0001, 'textbook (Excel IRR)');
for (let c = 0; c < 40; c++) {
  const f = [-Math.round(1000 + rnd() * 100000)]; for (let t = 0; t < 1 + (c % 9); t++) f.push(Math.round((rnd() - 0.2) * 30000));
  const r = Math.round(rnd() * 2000) / 100; let ex = 0; f.forEach((x, t) => { let d = 1; for (let q = 0; q < t; q++) d *= 1 + r / 100; ex += x / d; });
  chk('NPV', `#${c} r=${r}%`, C.npv(r, f), ex, 1e-6 * Math.abs(f[0]), 'sum of flow / (1+r)^t by repeated multiplication');
}
/* 4. growth, percent change, interest */
chk('CAGR', '100 -> 200 in 10 y = 7.1773%', +C.cagr(100, 200, 10).toFixed(4), 7.1773, 1e-4, '2^(1/10)-1');
chk('CAGR', '250000 -> 400000 in 12 y', +C.cagr(250000, 400000, 12).toFixed(6), +((Math.pow(1.6, 1 / 12) - 1) * 100).toFixed(6), 1e-6, 'definition');
chk('PCT', '80 -> 100 = +25%', C.pctChange(80, 100), 25, 1e-12, 'definition');
chk('PCT', '-50 -> -25 = +50%', C.pctChange(-50, -25), 50, 1e-12, 'change / |start|');
chk('INT', 'simple 1000 5% 10y = 500', C.simpleInterest(1000, 5, 10), 500, 1e-9, 'P r t');
for (const m of [1, 4, 12, 365]) { let x = 1000; for (let q = 0; q < m * 10; q++) x *= 1 + 0.05 / m; chk('INT', `compound 1000 5% 10y m=${m}`, C.compoundInterest(1000, 5, 10, m), x - 1000, 1e-6, 'repeated multiplication (1+r/m), m*t times'); }
/* 5. expressions (Simple / Scientific) */
const ex = (s, exp, angle) => { const r = C.evalExpr(s, { angle: angle || 'deg', ans: 0 }); chk('EXPR', s + (angle ? ' [' + angle + ']' : ''), r.ok ? +r.v.toPrecision(12) : 'ERR ' + r.err, exp, 1e-9, 'math'); };
ex('2+3×4', 14); ex('(2+3)×4', 20); ex('10÷4', 2.5); ex('2^3^2', 512); ex('−2^2', -4); ex('2(3)', 6); ex('0.1+0.2', 0.3); ex('200+10%', 220); ex('200−10%', 180); ex('50%', 0.5);
ex('5!', 120); ex('0!', 1); ex('sqrt(144)', 12); ex('log(1000)', 3); ex('ln(e)', 1); ex('sin(30)', 0.5); ex('cos(60)', 0.5); ex('tan(45)', 1); ex('asin(0.5)', 30); ex('sin(π÷6)', 0.5, 'rad');
ex('abs(−7)', 7); ex('e^(1)', 2.71828182846); ex('1÷(4)', 0.25); ex('1.05^30', 4.32194237515); ex('300000×0.06÷12', 1500);
const bad = rows.filter((r) => r[6] === 'FAIL');
const by = {}; rows.forEach((r) => { by[r[0]] = by[r[0]] || [0, 0]; by[r[0]][r[6] === 'PASS' ? 0 : 1]++; });
console.log('checks', rows.length, 'pass', rows.length - bad.length, 'fail', bad.length, JSON.stringify(by));
bad.slice(0, 30).forEach((r) => console.log('FAIL', r.join(' | ')));
if (process.argv[2]) fs.writeFileSync(process.argv[2], 'section,item,app,expected,tol,oracle,verdict\n' + rows.map((r) => r.map((x) => JSON.stringify(String(x))).join(',')).join('\n') + '\n');
process.exit(bad.length ? 1 : 0);
