/* Accuracy audit runner (engine level): every scenario x every section, engine value vs the independent oracle (tests/audit/oracle.js).
   Writes prototype/agents/playbook/accuracy-audit/ledger-engine.csv (one row per check) and prints a per-section summary.
   Usage: node tests/audit/run.js [--quiet] */
'use strict';
const fs = require('fs'), path = require('path');
const O = require('./oracle.js');
const { E, list } = require('./scenarios.js');
const rows = [];
const add = (sc, sec, item, app, exp, tol, how) => {
  const bad = (typeof app === 'number' && typeof exp === 'number' && isNaN(app) && isNaN(exp)) ? false : !(isFinite(app) || isFinite(exp)) ? app !== exp : !(Math.abs(app - exp) <= tol + 1e-9 * Math.abs(exp));
  rows.push([sc, sec, item, fmt(app), fmt(exp), tol, how, bad ? 'FAIL' : 'PASS']);
};
const fmt = (v) => (typeof v === 'number' ? (isFinite(v) ? Math.round(v * 100) / 100 : String(v)) : String(v));
const refiRate = (S, h) => (h.refiRate != null && isFinite(+h.refiRate) ? +h.refiRate : S.g.refiRate);
const refiTerm = (S, h) => (h.refiTerm != null && isFinite(+h.refiTerm) ? +h.refiTerm : S.g.refiTerm);
/* oracle loan path: months from the asset's start (today if owned, purchase if planned) -> { bal(k), payoff } */
function oPath(S, h) {
  const L = O.loanAmt(h), P = h.io ? L * h.rate / 1200 : O.payIter(L, h.rate, h.term), age = h.status === 'owned' ? (h.paid || 0) : 0;
  const X = h.extra || 0;
  let b = L; for (let j = 0; j < age; j++) { b = h.io ? b : b * (1 + h.rate / 1200) - P; if (b < 0.005) { b = 0; break; } } /* before today: scheduled payments only */
  const mat = +h.mat > 0 ? +h.mat : h.io ? h.term : 0, m = mat > 0 && b > 0.005 ? Math.max(0, mat - age) : Infinity;
  const bal = [b]; let r = h.rate, p = P, cur = b;
  for (let k = 0; k < 900; k++) {
    if (k === m && cur > 0.005) { r = refiRate(S, h); p = O.payIter(cur, r, refiTerm(S, h)); }
    cur = cur > 0.005 ? Math.max(0, cur * (1 + r / 1200) - p - X) : 0; if (cur < 0.005) cur = 0; bal.push(cur);
  }
  let payoff = Infinity; for (let k = 0; k < bal.length; k++) if (bal[k] <= 0.005) { payoff = k; break; }
  return { L, P, bal, payoff };
}
function oValue(S, h, k) { /* k = months since the asset's start */
  const g = h.growth == null || !isFinite(+h.growth) ? S.g.appr : +h.growth, age = h.status === 'owned' ? (h.paid || 0) : 0, cm = Math.max(0, h.capexMonths || 0);
  return +h.arv > 0 && k >= cm ? O.grow(h.arv, g, k - cm) : O.grow(h.price, g, age + k);
}
for (const s of list) {
  const S = s.S, id = s.id;
  /* ---- A: asset page / loan numbers (view) ---- */
  for (const h of S.houses) {
    const v = E.view(S, h), o = oPath(S, h), nm = h.id + ' ' + h.loanId;
    const cl = h.closingPct == null ? S.g.closing : h.closingPct;
    add(id, 'A.loan', nm + ' loan amount', v.L, o.L, 0.01, 'oracle loanAmt: (price+financed rehab) x (1-down%) x (1+upfront fee%)');
    add(id, 'A.loan', nm + ' payment P&I', v.P, o.P, 0.01, h.io ? 'IO: L x r/12' : 'bisection on month-by-month balance');
    add(id, 'A.loan', nm + ' MIP month 1', v.mip, O.mipFirst(h, o.bal[0]), 0.01, 'annual MIP% x base loan / 12 (24 CFR 203.284) + PMI while balance > 78% of value (CFPB)');
    add(id, 'A.loan', nm + ' down payment', v.down, (h.price + (h.finCapex ? h.capex || 0 : 0)) * h.dp / 100, 0.01, '(price+financed rehab) x down%');
    add(id, 'A.loan', nm + ' closing cost', v.closingCost, h.price * cl / 100, 0.01, 'price x closing%');
    add(id, 'A.loan', nm + ' debt today', v.B0, o.bal[0], 0.05, 'month-by-month balance after months paid');
    add(id, 'A.loan', nm + ' payoff month', v.payoff, o.payoff, 0, 'first month balance <= 0 (with refinance at maturity, extra payments)');
    const n = O.noi(h, S.g);
    add(id, 'A.income', nm + ' NOI', v.noi, n, 0.01, 'EGI - tax - ins - HOA - repairs - mgmt - reserves');
    add(id, 'A.income', nm + ' cash flow', v.cf, n - o.P - O.mipFirst(h, o.bal[0]), 0.01, 'NOI - P&I - MIP');
    if (h.price > 0) add(id, 'A.income', nm + ' cap rate %', v.capRate, n * 12 / h.price * 100, 0.0001, 'NOI x 12 / price');
    const d = E.dscrOf(S, h).value, od = O.dscr(h, S.g, o.P, O.mipFirst(h));
    add(id, 'A.income', nm + ' DSCR', d == null ? NaN : d, od == null ? NaN : od, 0.0001, h.type === 'house' ? 'lender: gross rent / PITIA' : 'NOI / debt service');
    /* ---- D: depreciation ---- */
    for (const a of [1, 12, 60, 331, 470]) add(id, 'D.dep', nm + ' cumulative dep @' + a + 'mo', E.depCum(S, h, a), O.depIter(h, S.p.landPct, S.p.bizIntPct, cl, a), 0.05, 'straight line, mid-month, 27.5/39 y; biz 15 y goodwill + 7 y MACRS 200% DB half-year equipment (Pub 946 A-1)');
  }
  /* ---- P: plan (Timeline / Net worth / Home) ---- */
  const pl = E.plan(S), plr = E.realPlan(S, pl), T = pl.T;
  for (const t of [0, 12, 60, 120, Math.min(T, pl.planM)]) {
    const at = pl.at(t), list2 = pl.assetsAt(t);
    let sv = 0, sd = 0; list2.forEach((x) => { if (String(x.id).startsWith('__')) return; sv += x.value; sd += x.debt; });
    add(id, 'P.ident', 't' + t + ' value = sum of assets', at.value, sv, 0.5, 'sum of per-asset rows');
    add(id, 'P.ident', 't' + t + ' net worth = equity + savings + trust cash', at.nw, sv - sd + at.sav + at.cash, 0.5, 'NW identity');
    add(id, 'P.ident', 't' + t + ' cash flow = NOI - debt service', at.cf, at.noi - at.ds, 0.01, 'identity');
    const rf = Math.pow(1 + (S.p.inflation || 0) / 100, t / 12);
    add(id, 'P.real', 't' + t + " net worth in today's dollars", plr.at(t).nw, at.nw / rf, 0.5, 'nominal / (1+cost increase)^(t/12)');
    for (const h of S.houses) {
      const m0 = pl.purchase[h.id]; if (!(isFinite(m0) && t >= m0)) continue; const sold = pl.sellAt && pl.sellAt[h.id]; if (sold != null && t >= sold) continue;
      const k = t - m0, row = list2.find((x) => x.id === h.id); if (!row) continue;
      add(id, 'P.value', 't' + t + ' ' + h.id + ' value (future $)', row.value, oValue(S, h, k), 0.5, 'price x (1+growth)^(age/12) (after rehab: appraisal grows from the finish month)');
      const o = oPath(S, h);
      add(id, 'P.debt', 't' + t + ' ' + h.id + ' loan balance', pl.balAt(h.id, t), o.bal[k], 1, 'month-by-month balance incl. refinance at maturity and extra payments');
    }
    /* DTI (Fannie-style: 75% of gross rent net of PITIA) */
    let inc = (S.g.p1 + S.g.p2) / 12, debts = S.g.otherDebt + (S.p.housing || 0) * Math.pow(1 + (S.p.inflation || 0) / 100, t / 12);
    for (const j of S.p.jobs) inc += t < (j.start || 0) || (j.end != null && t >= j.end) ? 0 : j.gross / 12 * Math.pow(1 + (j.raise || 0) / 100, Math.floor((t - (j.start || 0)) / 12));
    let ok = true;
    for (const h of S.houses) {
      const m0 = pl.purchase[h.id]; if (!(isFinite(m0) && t >= m0)) continue; const sold = pl.sellAt && pl.sellAt[h.id]; if (sold != null && t >= sold) { continue; }
      const k = t - m0, o = oPath(S, h), B = o.bal[k];
      const gfac = oValue(S, Object.assign({}, h, { arv: 0 }), k) / oValue(S, Object.assign({}, h, { arv: 0 }), 0);
      const units = h.kind === 'multi' ? Math.max(2, Math.round(h.units || 2)) : 1, live = h.liveUnits > 0 ? Math.min(units, h.liveUnits) : 0;
      const rent = (h.type === 'business' ? h.rent : h.rent - h.rent * live / units) * gfac, reimb = (h.type === 'business' ? 0 : (h.nnn || 0) / 100 * (h.tax + h.ins + h.hoa)) * gfac;
      const mat = +h.mat > 0 ? +h.mat : h.io ? h.term : 0, age = h.status === 'owned' ? h.paid || 0 : 0, mm = mat > 0 ? Math.max(0, mat - age) : Infinity;
      let pay = 0; if (B > 0.005 || (k > 0 && o.bal[k - 1] > 0.005)) pay = k < mm ? o.P : O.payIter(o.bal[mm], refiRate(S, h), refiTerm(S, h));
      if (!(B > 0.005)) pay = 0;
      const mip = B > 0.005 ? (h.mipAnn > 0 ? B / (1 + (h.mipUp || 0) / 100) * h.mipAnn / 100 / 12 : 0) + O.pmiAt(h, B) : 0;
      const esc = h.type === 'business' ? 0 : h.tax + h.ins + h.hoa;
      const rw = list2.find((x) => x.id === h.id), hel = rw ? Math.max(0, rw.debt - pl.balAt(h.id, t) - (h.liens || 0)) * S.g.hrate / 1200 : 0; /* the trust's credit-line draw behind this asset: its interest is a monthly debt */
      const net = S.g.rentCount / 100 * (rent + reimb) - (pay + mip + esc + hel); if (net >= 0) inc += net; else debts += -net;
      if (+h.arv > 0) ok = false;
    }
    if (ok) add(id, 'P.dti', 't' + t + ' DTI %', at.dti, inc > 0 ? Math.min(999, debts / inc * 100) : debts > 0 ? 999 : 0, 0.05, 'Fannie B3-3.1-08: 75% of gross rent - PITIA; job gross with raises; other debts + own housing');
  }
  /* ---- T: taxes ---- */
  if (id === 'S01') for (let g0 = 5000; g0 <= 1500000; g0 = Math.round(g0 * 1.35)) add(id, 'T.job', 'estimated job tax % on $' + g0, E.estTaxPct(g0), Math.round(O.fedPlusFicaPct(g0) * 10) / 10, 0.1, '2026 single brackets walked + FICA');
  for (const j of S.p.jobs) if (j.tax == null) add(id, 'T.job', 'estimated job tax % on $' + j.gross, E.estTaxPct(j.gross), Math.round(O.fedPlusFicaPct(j.gross) * 10) / 10, 0.1, '2026 single brackets walked + 7.65% FICA (SS to $184,500)');
  for (const [re, bz] of [[1000, 0], [10000, 0], [0, 15000], [60000, 40000], [-500, 2000]]) {
    const W = E.jobsGross(S, 0) * 12;
    add(id, 'T.port', 'portfolio tax/mo re=' + re + ' biz=' + bz, E.portTaxAt(S, 0, re, bz), O.portTaxMonthly(W, re, bz, S.p.statePct), 0.05, 'incremental 2026 federal over wages + NIIT 3.8% on rental part over $200k + state');
  }
  /* ---- X: selling (variant of this scenario: its first property or business sells at month 60, or E09's own sale) ---- */
  {
    const C = JSON.parse(JSON.stringify(S)); const h = C.houses.find((x) => x.exit === 'sell') || C.houses[0];
    if (h) {
      if (h.exit !== 'sell') { h.exit = 'sell'; h.exitMonth = 60; }
      const p2 = E.plan(C), ex = p2.exits[h.id];
      if (ex) {
        const m0 = p2.purchase[h.id], k = ex.month - m0, val = oValue(C, h, k), sc = h.sellCost == null ? 6 : h.sellCost;
        add(id, 'X.sale', h.id + ' sale price (future $)', ex.price, val, 0.5, 'value at the sale month');
        add(id, 'X.sale', h.id + ' net of selling costs', ex.net, val * (1 - sc / 100), 0.5, 'price x (1 - selling cost%)');
        const cl = h.closingPct == null ? C.g.closing : h.closingPct, age = ex.age;
        const dep = O.depIter(h, C.p.landPct, C.p.bizIntPct, cl, age);
        add(id, 'X.sale', h.id + ' depreciation taken', ex.dep, dep, 0.5, 'straight line to the sale month');
        const gain = val * (1 - sc / 100) - (h.price + h.price * cl / 100 + (h.capex || 0) - dep);
        const W = C.p.jobs.reduce((a, j) => a + (ex.month < (j.start || 0) || (j.end != null && ex.month >= j.end) ? 0 : j.gross * Math.pow(1 + (j.raise || 0) / 100, Math.floor((ex.month - (j.start || 0)) / 12))), 0);
        const tt = Math.min(p2.T, ex.month), R = Math.max(0, (p2.series.txRE[tt] + p2.series.txBiz[tt]) * 12);
        const st = E.saleTax(C, p2, h);
        add(id, 'X.sale', h.id + ' taxable gain', st.gain, gain, 0.5, 'net - (price + closing + improvements - depreciation)');
        add(id, 'X.sale', h.id + ' tax on the sale', st.tax, O.saleTax({ W, R, gain, dep: ex.dep, biz: h.type === 'business', short: age < 12, reYear: p2.series.txRE[tt] * 12, statePct: C.p.statePct }), 1, '1250 at <=25%, LTCG 0/15/20, NIIT, state; stacked on wages + profit');
      }
    }
  }
  /* ---- F: Finances page month table (today) ---- */
  const f = E.finance(S, pl);
  if (f) {
    const th = S.p.jobs.reduce((a, j) => a + (t0(j) ? j.gross / 12 * (1 - (j.tax == null ? E.estTaxPct(j.gross) : j.tax) / 100) : 0), 0);
    add(id, 'F.month', 'take-home pay today', f.kpis.takeHome, th, 0.01, 'gross/12 x (1 - tax%) per job');
    add(id, 'F.month', 'living costs today', f.kpis.living, S.p.living, 0.01, 'input');
    add(id, 'F.month', 'other debts today', f.kpis.debts, S.g.otherDebt, 0.01, 'input');
    add(id, 'F.month', 'left over today = sum of rows', f.kpis.net0, f.kpis.takeHome + f.kpis.portfolioAfterTax - f.kpis.living - f.kpis.debts - f.kpis.extra - f.kpis.vehicles - f.kpis.managerCost0, 0.01, 'table identity');
    add(id, 'F.month', 'cash today', f.kpis.cash0, S.p.cash, 0.01, 'input');
    const pe = f.kpis.planEnd; add(id, 'F.end', 'plan end after tax = before - tax', pe.cfAfter, pe.cfBefore - pe.tax, 0.01, 'identity');
  }
}
function t0(j) { return (j.start || 0) <= 0 && !(j.end != null && j.end <= 0); }
const out = path.join(__dirname, '../../prototype/agents/playbook/accuracy-audit/ledger-engine.csv');
fs.writeFileSync(out, 'scenario,section,item,app,expected,tol,oracle,verdict\n' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, "'") + '"').join(',')).join('\n') + '\n');
const sum = {}; rows.forEach((r) => { const k = r[1]; sum[k] = sum[k] || [0, 0]; sum[k][r[7] === 'PASS' ? 0 : 1]++; });
console.log('scenarios', list.length, 'checks', rows.length); Object.keys(sum).sort().forEach((k) => console.log(k.padEnd(10), 'pass', sum[k][0], 'fail', sum[k][1]));
if (!process.argv.includes('--quiet')) rows.filter((r) => r[7] === 'FAIL').slice(0, 60).forEach((r) => console.log(r.join(' | ')));
