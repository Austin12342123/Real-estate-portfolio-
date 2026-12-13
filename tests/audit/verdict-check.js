/* Accuracy audit round 3: 'Can I buy this?' verdicts, the shortfall panel and the buy order, for the 77 audit scenarios + 25 verdict-stress scenarios (V01-V25).
   Checks (oracle = tests/audit/oracle.js, no engine maths):
   V.rule   asset verdict = 'no' if a hard fail, 'tight' if any other caution/fail, else 'yes' (the rule the app states); portfolio verdict >= every asset verdict
   V.need   'Cash to close' need = down + closing (+ rehab not financed), oracle from price / down % / closing %
   V.ltv    loan-to-value shown = oracle loan / price
   V.dscr   DSCR shown (2 decimals) = oracle DSCR; below the loan minimum => not 'ok'
   V.dti    status follows measured vs limit (fail > limit, caution > 85% of limit)
   V.fund   'Cash to close' fails  <=>  the asset is in the plan's unfunded list
   V.cf.cash   counterfactual: add the 'Raise $X more cash' amount (+ $1) to savings => that asset's Cash to close no longer fails
   V.cf.cash.pooled  a 2nd+ purchase (the trust funds it): the cash line says the trust is short, never 'Raise $X more cash' (savings do not fund it)
   V.cf.price  counterfactual: set the price to the 'Lower the price to $P' value => Cash to close no longer fails
   V.order  buy month never earlier than the previous planned asset in the buy order (assets bought in the order shown)
   Usage: node tests/audit/verdict-check.js <out.csv> ; exit 1 on any FAIL. */
'use strict';
const path = require('path'), fs = require('fs');
const sc = require('./scenarios.js'), E = sc.E, O = require('./oracle.js');
const rows = ['scenario,asset,item,app,expected,verdict,note'];
let fail = 0, n = 0;
const put = (s, a, item, app, exp, ok, note) => { n++; if (!ok) fail++; rows.push([s, a, item, JSON.stringify(String(app)), JSON.stringify(String(exp)), ok ? 'PASS' : 'FAIL', JSON.stringify(note || '')].join(',')); };
const money = (t) => { const m = /\$([\d,]+(?:\.\d+)?)(M)?/.exec(t || ''); return m ? +m[1].replace(/,/g, '') * (m[2] ? 1e6 : 1) : NaN; };
const RANK = { yes: 0, tight: 1, no: 2 };
/* 25 stress scenarios: thin cash, big DTI, weak DSCR, expensive commercial, many planned assets, high living costs */
const extra = [];
for (let k = 1; k <= 25; k++) {
  const S = JSON.parse(JSON.stringify(sc.list[(k * 3) % 40].S));
  S.p.cash = [0, 5000, 20000, 60000, 150000][k % 5];
  S.p.living = [1500, 4000, 9000][k % 3];
  S.g.otherDebt = [0, 800, 2500][k % 3];
  S.p.jobs = k % 4 === 0 ? [] : [{ id: 'jv', name: 'Job', kind: 'salary', gross: [40000, 85000, 160000][k % 3], raise: 3, tax: null, hours: 40, start: 0, end: null }];
  S.houses.forEach((h, i) => { if (h.status !== 'owned' && k % 2) h.rent = Math.round(h.rent * 0.7); if (i % 2 && h.status === 'owned') h.status = 'planned'; });
  if (k % 5 === 0) S.g.planYears = 5;
  extra.push({ id: 'V' + String(k).padStart(2, '0'), S });
}
const G = (S) => ({ vac: S.g.vac, mgmt: S.g.mgmt, maint: S.g.maint });
for (const s of sc.list.concat(extra)) {
  const S = JSON.parse(JSON.stringify(s.S));
  const pl = E.plan(S), fin = E.finance(S, pl), F = E.feasible(S, pl, fin);
  const planned = S.houses.filter((h) => h.status !== 'owned');
  let worst = 0;
  for (const h of planned) {
    const A = F.assets[h.id]; if (!A) { put(s.id, h.id, 'V.present', 'missing', 'scorecard', false); continue; }
    const cr = A.criteria, hard = cr.some((c) => c.status === 'fail' && c.hard), bad = cr.some((c) => c.status !== 'ok');
    const want = hard ? 'no' : bad ? 'tight' : 'yes';
    put(s.id, h.id, 'V.rule', A.verdict, want, A.verdict === want);
    worst = Math.max(worst, RANK[A.verdict]);
    const fund = cr.find((c) => c.id === 'funding');
    if (fund) {
      const pm = pl.purchase[h.id], unf = pl.unfunded.indexOf(h.id) >= 0 || !(pm <= pl.planM); /* not fundable, or bought only after the plan ends */
      put(s.id, h.id, 'V.fund', fund.status, unf ? 'fail' : 'ok|caution', unf ? fund.status === 'fail' : fund.status !== 'fail');
      const needApp = money(fund.limit), rehab = h.finCapex ? 0 : Math.max(0, h.capex || 0);
      const needOr = (h.price + (h.finCapex ? Math.max(0, h.capex || 0) : 0)) * h.dp / 100 + h.price /* FHA 203(k) / financed rehab: the down payment is on price + rehab (HUD 4000.1) */ * (h.closingPct || 0) / 100 + rehab;
      if (isFinite(needApp)) put(s.id, h.id, 'V.need', needApp, Math.round(needOr), Math.abs(needApp - needOr) <= 1.01 + needOr * 1e-6 || /M$/.test(fund.limit.trim()) && Math.abs(needApp - needOr) <= 5000, fund.limit);
    }
    const ltv = cr.find((c) => c.id === 'ltv');
    if (ltv && h.price > 0 && /^[\d.]+%/.test(ltv.measured)) { const app = parseFloat(ltv.measured), L = O.loanAmt(h) / (1 + (h.mipUp || 0) / 100); put(s.id, h.id, 'V.ltv', app, (100 * L / (h.price + (h.finCapex ? Math.max(0, h.capex || 0) : 0))).toFixed(1), Math.abs(app - 100 * L / (h.price + (h.finCapex ? Math.max(0, h.capex || 0) : 0))) <= 0.051, ltv.how); }
    const ds = cr.find((c) => c.id === 'dscr');
    if (ds && /^\d/.test(ds.measured) && h.rate != null) {
      const L = O.loanAmt(h), P = h.io ? L * h.rate / 1200 : O.payIter(L, h.rate, h.term), mip = O.mipFirst(h), d = O.dscr(h, G(S), P, mip), app = parseFloat(ds.measured), min = money('$' + (/min ([\d.]+)/.exec(ds.limit) || [])[1]);
      put(s.id, h.id, 'V.dscr', app, d == null ? 'n/a' : d.toFixed(2), d == null || Math.abs(app - d) <= 0.0051, ds.how);
      if (isFinite(min) && app < min) put(s.id, h.id, 'V.dscr.status', ds.status, 'not ok (below min ' + min + ')', ds.status !== 'ok');
    }
    const dti = cr.find((c) => c.id === 'dti');
    if (dti && /%/.test(dti.measured)) {
      const m = parseFloat(dti.measured), lim = parseFloat((/([\d.]+)%/.exec(dti.limit) || [])[1]);
      if (isFinite(m) && isFinite(lim) && Math.abs(m - lim) > 0.6 && Math.abs(m - 0.85 * lim) > 0.6) { const st = m > lim ? 'fail' : m > 0.85 * lim ? 'caution' : 'ok'; put(s.id, h.id, 'V.dti', dti.status, st, dti.status === st, dti.measured + ' vs ' + dti.limit); }
    }
    /* counterfactuals from the shortfall panel */
    if (fund && fund.status === 'fail') {
      const sf = E.shortfall(S, pl, fin, h.id) || {}, ch = sf.changes || sf.ch || sf.items || [];
      for (const c of ch) {
        if (c.id === 'cash' && c.amount > 0 && A.cash && A.cash.pooled) { /* E-ACC-6: once the trust funds purchases your savings do not; the line must not tell you to raise savings */
          put(s.id, h.id, 'V.cf.cash.pooled', c.text.slice(0, 40), 'no "Raise $X more cash"', !/^Raise /.test(c.text), c.text);
        } else if (c.id === 'cash' && c.amount > 0) {
          const S2 = JSON.parse(JSON.stringify(S)); S2.p.cash += c.amount + 1;
          const F2 = E.feasible(S2, E.plan(S2)), f2 = F2.assets[h.id] && F2.assets[h.id].criteria.find((x) => x.id === 'funding');
          put(s.id, h.id, 'V.cf.cash', f2 && f2.status, 'not fail after +' + Math.round(c.amount + 1), f2 && f2.status !== 'fail', c.text);
        }
        if (c.id === 'price' && c.price > 0) {
          const S2 = JSON.parse(JSON.stringify(S)); S2.houses.find((x) => x.id === h.id).price = c.price;
          const F2 = E.feasible(S2, E.plan(S2)), f2 = F2.assets[h.id] && F2.assets[h.id].criteria.find((x) => x.id === 'funding');
          put(s.id, h.id, 'V.cf.price', f2 && f2.status, 'not fail at ' + c.price, f2 && f2.status !== 'fail', c.text);
        }
      }
    }
  }
  if (planned.length) put(s.id, '-', 'V.port', F.verdict, '>= ' + ['yes', 'tight', 'no'][worst], RANK[F.verdict] >= worst);
  /* buy order: purchases happen in the order shown */
  const bo = E.numbering(S, pl).num; /* the app's '#N': planned list order = purchase order (85-buyorder.js) */
  if (bo) {
    const seq = planned.filter((h) => isFinite(pl.purchase[h.id]) && pl.unfunded.indexOf(h.id) < 0).sort((a, b) => bo[a.id] - bo[b.id]);
    for (let i = 1; i < seq.length; i++) { const a = pl.purchase[seq[i - 1].id], b = pl.purchase[seq[i].id], ma = a && a.month != null ? a.month : a, mb = b && b.month != null ? b.month : b; put(s.id, seq[i].id, 'V.order', mb, '>= ' + ma, !(mb < ma)); }
  }
}
fs.writeFileSync(process.argv[2] || '/dev/null', rows.join('\n') + '\n');
const by = {}; rows.slice(1).forEach((r) => { const c = r.split(','), k = c[2]; by[k] = by[k] || [0, 0]; by[k][0]++; if (c[5] === 'FAIL') by[k][1]++; });
console.log('checks', n, 'fail', fail, JSON.stringify(by));
process.exit(fail ? 1 : 0);
