/* Expected page totals, computed from the engine the way the pages define them:
   SEP1 (Austin 12-17: Real and Planned are two separate plans): Planned page = the plan of the planned assets alone (E.plannedOnly), Real page = the plan of the bought assets alone (E.realOnly).
   EXPECTATION CHANGE: was the ONE plan of both, Planned = its horizon minus what the bought assets contribute, Real = the bought assets' shares of it. */
module.exports = function (E) {
  const copy = (S) => JSON.parse(JSON.stringify(S));
  /* both plans side by side for one state: totals (horizon, series, extraNow, outsideTotal, worst ...) are the PLANNED plan's; the per-asset maps and rows hold every asset, each from its own portfolio's plan; .own = the Real plan */
  function sepPlan(S, nominal) {
    const run = (q) => (nominal ? E.plan(q) : E.planR(q)), P = run(E.plannedOnly(copy(S))), R = run(E.realOnly(copy(S))), o = Object.assign({}, P, { sep: true, own: R });
    ['V', 'exits', 'sellAt', 'purchase', 'loanEnd', 'funds', 'trust'].forEach((k) => { if (P[k] && R[k] && !Array.isArray(P[k])) o[k] = Object.assign({}, R[k], P[k]); });
    o.snap = P.snap.concat(R.snap.filter((x) => x.type !== 'cash'));
    return o;
  }
  const own2 = (S, pl) => (pl && pl.sep ? pl : sepPlan(S, !!pl && !pl.real));
  const isOwn = (S, id) => S.houses.some((q) => q.id === id && q.status === 'owned');
  const split = (S, pl0) => { const pl = own2(S, pl0), own = pl.snap.filter((x) => x.type !== 'cash' && isOwn(S, x.id)); return { own, rest: pl.snap.filter((x) => !own.includes(x)) }; };
  const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
  /* TODAY'S TERMS (2026*), worked out here from the engine's per-asset month-0 numbers (pl.V), not from E.todayTotals: cash flow, payments, income, debt service and DSCR of a list of assets.
     The main-page KPIs show these; the plan-end (year 28) figures stay under .y28 */
  function todayOf(S, pl, ids) {
    const o = { cf: 0, monthly: 0, noi: 0, ds: 0 }; let dn = 0, dm = 0; ids.forEach((id) => { const v = pl.V[id], h = S.houses.find((q) => q.id === id); if (!v) return; o.cf += v.noi - v.P - v.mip; o.monthly += v.P + v.X + v.escrow + v.mip; o.noi += v.noi; o.ds += v.P + v.mip;
      /* A3 (was noi / ds for every asset): ONE DSCR basis: a home counts rent / full payment (loan, mortgage insurance, tax, insurance, HOA); commercial and business income / loan payment */
      if (h && (h.type || 'house') === 'house' && E.dscrBasisOf(S) === 'lender') { dn += h.rent - E.liveRentOf(h) + (v.reimb || 0); dm += v.P + v.mip + (+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0); } else { dn += v.noi; dm += v.P + v.mip; } });
    o.cfx = o.cf; o.dscr = o.ds > 0.5 ? dn / dm : 0; return o;
  }
  /* planned-only horizon (all fields the Planned KPIs show): net worth, value, debt at the plan end; cash flow, payments, DSCR in today's terms */
  function plannedHz(S, pl0) {
    const pl = own2(S, pl0), th = pl.horizon, y28 = { cf: th.cf, monthly: th.monthly, noi: th.noi, ds: th.ds, dscr: th.dscr };
    return Object.assign({}, th, todayOf(S, pl, split(S, pl).rest.filter((x) => x.type !== 'cash').map((x) => x.id)), { y28 });
  }
  /* bought-only horizon: just the owned assets' shares */
  function realHz(S, pl) {
    pl = own2(S, pl); const { own } = split(S, pl), o = { nw: sum(own, 'equity'), monthly: sum(own, 'payment'), cf: sum(own, 'cf'), noi: sum(own, 'income'), value: sum(own, 'value'), debt: sum(own, 'debt'), extra: sum(own, 'extra'), count: own.length };
    o.ds = o.noi - o.cf; o.dscr = o.ds > 0.5 ? o.noi / o.ds : 0; o.cltv = o.value > 0 ? (o.debt / o.value) * 100 : 0; o.y28 = { cf: o.cf, monthly: o.monthly, noi: o.noi, ds: o.ds, dscr: o.dscr }; Object.assign(o, todayOf(S, pl, own.map((x) => x.id))); return o;
  }
  /* extra payments being paid now by the planned assets (bought assets' extra belongs to the Real page) */
  const plannedExtraNow = (S, pl) => Math.max(0, own2(S, pl).extraNow);
  /* BUY2 REQUIREMENT CHANGE (user: the total cash flow includes the job surplus): the Home KPI / ledger total 'cf' = rent cash flow (cfRent, the old number) + the job's cash flow today (E.jobCfAt(pl, 0)); y28.cf stays rent only (y28.job = the job's cash flow at the plan end, added by the pages' alt line) */
  const withJob = (fn) => (S, pl) => { pl = own2(S, pl); const o = fn(S, pl), jp = fn === realHz ? pl.own : pl, j0 = S.p ? E.jobCfAt(jp, 0) : 0; o.cfRent = o.cf; o.cf = o.cf + j0; o.job0 = j0; if (o.y28) o.y28.job = S.p ? E.jobCfAt(jp, Math.min(jp.T, jp.planM)) : 0; return o; };
  return { sepPlan, plannedExtraNow, plannedHz: withJob(plannedHz), realHz: withJob(realHz), split, isOwn, todayOf };
};
