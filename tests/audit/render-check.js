/* Accuracy audit: rendered values (dump.js output) vs the engine on the SAME stored state, and cross-page consistency.
   Usage: node tests/audit/render-check.js <dumpDir>  -> appends rows to accuracy-audit/ledger-render.csv */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../prototype/v4/engine.js');
const dir = process.argv[2], rows = [];
const money = (s) => (s == null ? NaN : +String(s).replace(/[−–]/g, '-').replace(/[^0-9.\-]/g, ''));
const grab = (t, re) => { const m = re.exec(t || ''); return m ? money(m[1]) : NaN; };
const add = (sc, sec, item, app, exp, tol, how) => rows.push([sc, sec, item, app, Math.round(exp * 100) / 100, tol, how, isFinite(app) && Math.abs(app - exp) <= tol ? 'PASS' : !isFinite(app) && !isFinite(exp) ? 'PASS' : 'FAIL']);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f))); if (!d.pages) { rows.push([d.id, 'R.boot', 'page rendered', 'NO', 'YES', 0, 'boot', 'FAIL']); continue; }
  const S = d.state, id = d.id, fin = d.pages.finances || '', pl = E.planR(S), fe = E.finance(S, pl);
  add(id, 'R.errors', 'page errors', d.errs.length, 0, 0, 'pageerror events');
  if (fe) {
    add(id, 'R.fin', 'Your take-home pay', grab(fin, /Your take-home pay\s+([+−\-]?\$[\d,]+)/), Math.round(fe.kpis.takeHome), 1, 'E.finance kpis.takeHome');
    add(id, 'R.fin', 'Living costs', -grab(fin, /Living costs\s+([+−\-]?\$[\d,]+)/), Math.round(fe.kpis.living), 1, 'input');
    add(id, 'R.fin', 'Left over each month', grab(fin, /Left over each month\s+([+−\-]?\$[\d,]+)/), Math.round(fe.kpis.net0), 1, 'kpis.net0');
    const take = S.p.jobs.reduce((a, j) => a + E.jobMonthly(j, 0) * (1 - E.taxPctFor(j) / 100), 0);
    if (S.p.jobs.length) add(id, 'R.fin', 'income summary $/mo = take-home row', grab(fin, /jobs? · (\$[\d,]+)\/mo/), Math.round(take), 1, 'cross-section consistency');
    add(id, 'R.fin', 'Savings you have now (input box)', money(((d.inputs.finances || []).find((x) => x.startsWith('Savings you have now')) || '').split('=')[1]), S.p.cash, 1, 'state');
  }
  /* Real page: owned assets today */
  const real = d.pages['real:'] || '', owned = S.houses.filter((h) => h.status === 'owned');
  if (owned.length) {
    let pay = 0; owned.forEach((h) => { const v = E.view(S, h); pay += v.P + v.mip + (h.type === 'business' ? 0 : h.tax + h.ins + h.hoa); });
    add(id, 'R.real', 'Total monthly payments', grab(real, /Total monthly payments\s+(\$[\d,]+)/), Math.round(pay), 2, 'sum of P&I + MIP + tax/ins/HOA (E.view)');
    for (const h of owned) {
      const v = E.view(S, h), re = new RegExp(h.addr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' edit ›\\n[^\\n]*\\n([+−\\-]\\$[\\d,]+)\\/mo');
      const shown = grab(real, re); if (isFinite(shown)) add(id, 'R.real', h.addr + ' row cash flow', shown, Math.round(v.cf), 1, 'E.view cf = NOI - P&I - MIP');
    }
  }
}
const out = path.join(__dirname, '../../prototype/agents/playbook/accuracy-audit/ledger-render.csv');
fs.writeFileSync(out, 'scenario,section,item,app,expected,tol,oracle,verdict\n' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, "'") + '"').join(',')).join('\n') + '\n');
const sum = {}; rows.forEach((r) => { sum[r[1]] = sum[r[1]] || [0, 0]; sum[r[1]][r[7] === 'PASS' ? 0 : 1]++; });
console.log('files', new Set(rows.map((r) => r[0])).size, 'checks', rows.length); Object.keys(sum).sort().forEach((k) => console.log(k, 'pass', sum[k][0], 'fail', sum[k][1]));
rows.filter((r) => r[7] === 'FAIL').slice(0, 30).forEach((r) => console.log(r.join(' | ')));
