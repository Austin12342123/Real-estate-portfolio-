/* Accuracy audit round 3: vehicles. ORACLE (no engine maths): loan payment by bisection, balance by month recurrence, flat %/yr worth by compounding,
   totals by summing; the automatic value-loss curve is compared with the real-world bands in REALWORLD (source tags in FINDINGS.md).
   Usage: node tests/audit/veh-check.js <out.csv> ; exit 1 on any FAIL. */
'use strict';
const path = require('path'), fs = require('fs');
const E = require(path.join(__dirname, '../../prototype/v4/engine.js'));
const O = require('./oracle.js');
const rows = ['case,item,app,expected,tol,verdict'];
let fail = 0;
const chk = (c, item, app, exp, tol) => { const ok = Number.isFinite(app) && Math.abs(app - exp) <= tol; if (!ok) fail++; rows.push([c, item, app.toFixed(4), exp.toFixed(4), tol, ok ? 'PASS' : 'FAIL'].join(',')); };
let seed = 99; const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const types = E.VEH_TYPES.map((t) => t.k);
let n = 0;
for (let c = 0; c < 300; c++) {
  const type = types[c % types.length], price = Math.round(3000 + r() * (c % 25 === 0 ? 2e6 : 150000)), down = Math.round(price * [0, 0.1, 0.2, 1][c % 4]);
  const rate = [0, 3.9, 7.54, 11.19, 18][c % 5], termY = [3, 4, 5, 6, 7, 10][c % 6], owned = [0, 0.5, 1, 2.25, 4, 9][c % 6], dep = c % 3 === 0 ? [10, 15, -2, 0][c % 4] : null;
  const v = E.vehClean({ id: 'v' + c, type, price, down, rate, termY, owned, dep, ins: 100 + c, upkeep: 50 + c, ver: 2, age: c % 7 === 0 ? 3 : 0 });
  const L = Math.max(0, price - down), N = Math.round(termY * 12), pay = O.payIter(L, rate, N);
  for (const y of [0, 1, 3, 5]) {
    const k = Math.round((owned + y) * 12), a = E.vehCalc(v, y), cs = 'V' + c + '.' + type + '.y' + y;
    const expPay = k < N ? pay : 0, bal = k >= N ? 0 : O.balIter(L, rate, pay, k);
    chk(cs, 'payment', a.payment, expPay, 0.01);
    chk(cs, 'loan balance', a.debt, bal, Math.max(0.05, L * 1e-6));
    chk(cs, 'monthly cost', a.cost, expPay + v.ins + v.upkeep, 0.01);
    if (dep != null) chk(cs, 'worth flat %/yr', a.value, price * Math.pow(1 - dep / 100, owned + y), 0.01);
    chk(cs, 'net worth = worth - loan', a.nw, a.value - a.debt, 1e-6);
    n++;
  }
}
/* totals = sum of the cars */
const list = E.vehList([{ type: 'car', price: 35000, down: 5000, rate: 7.54, termY: 5 }, { type: 'boat', price: 60000 }, { type: 'truck', price: 50000, down: 50000 }]);
const T = E.vehTotals(list); let sv = 0, sd = 0, sc = 0; list.forEach((v) => { const a = E.vehCalc(v, 0); sv += a.value; sd += a.debt; sc += a.cost; });
chk('totals', 'value', T.value, sv, 1e-6); chk('totals', 'debt', T.debt, sd, 1e-6); chk('totals', 'cost', T.cost, sc, 1e-6);
/* textbook: $30,000 at 7.54% for 60 months = $602.65 a month (standard amortisation formula, computed by hand: 30000*i/(1-(1+i)^-60), i=0.0754/12) */
const tb = E.vehCalc(E.vehClean({ type: 'car', price: 30000, rate: 7.54, termY: 5 }), 0);
chk('textbook', '$30K 60mo 7.54%', tb.payment, 30000 * (0.0754 / 12) / (1 - Math.pow(1 + 0.0754 / 12, -60)), 0.005);
/* real world: automatic curve for a $35K gas car (default car) vs published bands (all SNIPPET-level sources: Carfax, KBB, iSeeCars; see FINDINGS) */
const car = E.vehClean({ type: 'car', price: 35000 });
const lost = (y) => 100 * (1 - E.vehValueAt(car, y) / 35000);
const RW = [[1, 12, 25], [3, 22, 45], [5, 40, 60]];
RW.forEach(([y, lo, hi]) => { const l = lost(y), ok = l >= lo && l <= hi; if (!ok) fail++; rows.push(['realworld car $35K', 'value lost after ' + y + ' y (%)', l.toFixed(2), lo + '-' + hi, 'band', ok ? 'PASS' : 'FAIL'].join(',')); });
fs.writeFileSync(process.argv[2] || '/dev/null', rows.join('\n') + '\n');
console.log('vehicle cases', n, 'checks', rows.length - 1, 'fail', fail, '| car $35K lost y1/y3/y5', [1, 3, 5].map((y) => lost(y).toFixed(1)).join(' / '));
process.exit(fail ? 1 : 0);
