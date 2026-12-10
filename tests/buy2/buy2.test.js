/* BUY2 (user bug, second report): Home said "Nothing can be bought yet ... reach at most $10,000, short $5,000, never" while the buy card showed a $1,330/mo surplus.
   ROOT CAUSE: the asset-screen box "Job money saved up" (h.jobSavedOverride). Any stored value, even 0 (a tapped, emptied or defaulted box), REPLACED the plan's accrued job money
   for the first purchase, so the plan's savings were frozen at today's cash while every other screen kept growing. User decision: remove the box; savings come from ONE series.
   Run: npx vitest run tests/buy2 */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
import fs from 'fs';
const { E, G, A } = fx;
const job = (o) => Object.assign({ id: 'j', name: 'Job', kind: 'salary', gross: 77860, raise: 0, tax: 24, hours: 40, start: 0, end: null }, o);
const mk = (o, p, extra) => {
  const h = A(Object.assign({ id: 'w', status: 'planned', price: 200000, dp: 3.5, rate: 6.9, loanId: 'fha', rent: 2027, tax: 200, ins: 100, closingPct: 3.93, capex: 0 }, o));
  return E.normalize(Object.assign({ g: Object.assign(G(), { otherDebt: 0 }), p: Object.assign(E.samplePersonal(), { cash: 10000, cashApy: 0, inflation: 0, housing: 0, portfolioTaxPct: 0, living: 3600, emergencyMonths: 0, jobs: [job()] }, p || {}), houses: [h] }, extra || {}));
};
const legacy = (v) => { const S = mk(); S.houses[0].jobSavedOverride = v; return E.normalize(JSON.parse(JSON.stringify(S))); };
describe('BUY2 root cause: a stored "job money saved up" value must not freeze the savings', () => {
  it('a legacy 0 (or any value) no longer freezes savings at $10,000: buy date found within ~4 months', () => {
    for (const v of [0, 5000, 1e6]) {
      const S = legacy(v), pl = E.plan(S), tr = pl.trust.w;
      expect(tr.ok, 'override ' + v).toBe(true);
      expect(tr.month).toBeGreaterThan(0); expect(tr.month).toBeLessThanOrEqual(5);
      expect(tr.have).toBeGreaterThanOrEqual(tr.need - 1e-6);
      expect(E.plan(S).trust.w.best.avail).toBeCloseTo(E.plan(mk()).trust.w.best.avail, 6);
    }
  });
  it('the plan with no override: savings reach the $15,000 within ~4 months (surplus about $1,330)', () => {
    const S = mk(), pl = E.plan(S), tr = pl.trust.w, jm = E.jobMoney(S, pl);
    expect(jm.surplus0).toBeGreaterThan(1300); expect(jm.surplus0).toBeLessThan(1360);
    expect(tr.ok).toBe(true); expect(tr.month).toBeLessThanOrEqual(4);
  });
  it('the field is gone from the engine data model: newHouse has no jobSavedOverride and normalize drops it', () => {
    expect('jobSavedOverride' in mk().houses[0]).toBe(false);
    expect('jobSavedOverride' in legacy(7).houses[0]).toBe(false);
    expect('jobSavedOverride' in legacy(0).houses[0]).toBe(false);
  });
  it('migration never loses data: a nonzero stored value becomes ONE note on that asset (idempotent); 0 / empty adds nothing', () => {
    const S = legacy(5000), n = (S.notes || []).filter((x) => x.assetId === 'w');
    expect(n.length).toBe(1); expect(n[0].text).toMatch(/5,000/); expect(n[0].text).toMatch(/Job money saved up/);
    const S2 = E.normalize(JSON.parse(JSON.stringify(S))); expect((S2.notes || []).filter((x) => x.assetId === 'w').length).toBe(1);
    const S0 = legacy(0); expect((S0.notes || []).length).toBe(0);
    expect(E.plan(S).purchase.w).toBe(E.plan(mk()).purchase.w);
  });
  it('one savings series: plan cash, the buy check, the finance cash series and the jobs surplus agree at every month before the buy', () => {
    const S = mk({}, { emergencyMonths: 0 }), pl = E.plan(S), fin = E.finance(S, pl), tr = pl.trust.w, m = tr.month, s0 = E.jobMoney(S, pl).surplus0;
    expect(pl.series.sav[0]).toBeCloseTo(10000, 6); // month 0 = today's savings (documented), later months are after that month's flow
    for (let t = 1; t < m; t++) {
      expect(Math.abs(fin.series.liquid[t] - (10000 + s0 * (t + 1)))).toBeLessThan(1);
      expect(Math.abs(pl.series.sav[t] - fin.series.liquid[t])).toBeLessThan(1);
    }
    expect(Math.abs(tr.have - (10000 + s0 * m))).toBeLessThan(1);
    expect(Math.abs(tr.best.avail - tr.have)).toBeLessThan(1e-6);
  });
  it('all screens read the same engine number: whyNot/timeline text, health and the shortfall say the same savings at the closest month', () => {
    const S = mk({}, {}, {}); S.p.jobs = []; const pl = E.plan(S); // no job: truly never; every screen then says $10,000
    const sf = E.shortfall(S, pl, null, 'w', {}), tr = pl.trust.w;
    expect(tr.ok).toBe(false); expect(Math.round(tr.best.avail)).toBe(10000);
    expect(Math.round(sf.lines.savings.value)).toBe(10000);
  });
});
describe('BUY2 total cash flow includes the job (one series)', () => {
  it('the engine exposes the job cash flow per month (pl.jobs.net: take-home minus living, debts, vehicles, extra payments)', () => {
    const S = mk(), pl = E.plan(S);
    expect(Array.isArray(pl.jobs.net)).toBe(true);
    expect(Math.abs(pl.jobs.net[0] - E.jobMoney(S, pl).surplus0)).toBeLessThan(0.01);
    expect(E.jobCfAt(pl, 0)).toBeCloseTo(pl.jobs.net[0], 6);
    const R = E.realPlan(S, pl); expect(E.jobCfAt(R, 0)).toBeCloseTo(pl.jobs.net[0], 6);
  });
  it('Home (Real and Planned pages), alt KPI, breakdown and saved summary are all wired to E.jobCfAt', () => {
    const p = fs.readFileSync('prototype/v4/src/app/50-planned.js', 'utf8'), s = fs.readFileSync('prototype/v4/src/app/58-saved.js', 'utf8');
    expect((p.match(/E\.jobCfAt\(/g) || []).length).toBeGreaterThanOrEqual(4);
    expect(s).toMatch(/hzCf\(/); expect(fs.readFileSync("prototype/v4/src/app/40-widgets.js", "utf8")).toMatch(/E\.jobCfAt\(/);
    expect(p).toMatch(/data-testid="cf-basis"/);
  });
});
describe('BUY2 removed UI', () => {
  it('no "Job money saved up" box, handler, info key or job-saved text remains in the app source', () => {
    for (const f of ['45-planned-helpers.js', '60-asset-editor.js', '85-edit-actions.js', '88-inputs.js', '90-clicks.js']) {
      const t = fs.readFileSync('prototype/v4/src/app/' + f, 'utf8');
      expect(t, f).not.toMatch(/jobSavedOverride|jobsaved|Job money saved up/);
    }
    for (const f of ['50-plan.js', '70-shortfall.js', '20-asset.js']) expect(fs.readFileSync('prototype/v4/src/engine/' + f, 'utf8'), f).not.toMatch(/jobSavedOverride/);
  });
});
describe('BUY2 the user\'s exact case: cash to close $15,000, savings $10,000, surplus ~$1,330/mo, loan payment $1,792, cushion months 0', () => {
  const exact = (legacy) => { const S = mk({ tax: 420, ins: 155, closingPct: 4 }, { emergencyMonths: 0 }); if (legacy !== undefined) S.houses[0].jobSavedOverride = legacy; return E.normalize(JSON.parse(JSON.stringify(S))); };
  it('the numbers are the user\'s', () => {
    const S = exact(), pl = E.plan(S), v = pl.V.w;
    expect(S.p.emergencyMonths).toBe(0);
    expect(pl.trust.w.need).toBe(15000);
    expect(Math.abs(v.payment - 1792)).toBeLessThan(6);
    expect(Math.abs(E.jobMoney(S, pl).surplus0 - 1330)).toBeLessThan(3);
  });
  for (const legacy of [undefined, 0]) {
    it('buy date ~4 months out on every engine screen (legacy override ' + legacy + ')', () => {
      const S = exact(legacy), pl = E.plan(S), tr = pl.trust.w, fe = E.feasible(S, pl).assets.w, sf = E.shortfall(S, pl, null, 'w', {});
      expect(tr.ok).toBe(true); expect(tr.month).toBe(4); expect(pl.purchase.w).toBe(4); expect(pl.unfunded).toEqual([]);
      expect(fe.month).toBe(4);                                   // Can I buy this? / Health
      expect(fe.criteria.find((c) => c.id === 'funding').status).toBe('ok');
      expect(Math.round(sf.lines.savings.value)).toBeGreaterThanOrEqual(15000 - 1); // the shortfall panel's savings line
      expect(tr.best.avail).toBeGreaterThanOrEqual(15000);       // what the red box / timeline reason reads
      expect(E.plan(S).trust.w.best.month).toBe(4);
    });
  }
});
describe('BUY2 the in-app bug report (stamp 38c6f3d1): one planned house $200,000, rent $2,800, $10,000 savings, ~$1,330/mo job surplus, cushion 0, plan end net worth ~$454,836, plan-end cash flow 0, buy check "never"', () => {
  const rep = (legacy, yrs) => { const S = mk({ rent: 2800, tax: 420, ins: 155, closingPct: 4 }, { emergencyMonths: 0 }); S.g.planYears = yrs || 28; if (legacy !== undefined) S.houses[0].jobSavedOverride = legacy; return E.normalize(JSON.parse(JSON.stringify(S))); };
  it('the buy check and the plan-end series agree: it IS bought at month 4, and plan-end net worth is far above the $454,836 savings-only line', () => {
    for (const legacy of [undefined, 0]) {
      const S = rep(legacy), pl = E.plan(S);
      expect(pl.trust.w.ok).toBe(true); expect(pl.purchase.w).toBe(4);
      expect(pl.horizon.nw).toBeGreaterThan(454836); // the report's frozen state grew only by savings
      expect(pl.horizon.cf).toBeGreaterThan(1000);   // the asset's rent cash flow at plan end (the old report showed 0 because nothing was bought)
    }
  });
  it('a plan that buys nothing (asset out of reach) still shows the job in every total cash flow: plan-end = job surplus, savings grow like the report (~$450k)', () => {
    const S = mk({ rent: 2800, price: 5e7 }, { emergencyMonths: 0 }); S.g.planYears = 28; const pl = E.plan(S);
    expect(pl.unfunded).toEqual(['w']);
    expect(pl.horizon.cf).toBe(0);                                       // rent-only plan-end cash flow = the report's 0
    const total = pl.horizon.cf + E.jobCfAt(pl, Math.min(pl.T, pl.planM)); // what Home / breakdown / saved summary now show
    expect(Math.abs(total - 1331)).toBeLessThan(3);
    expect(Math.abs(pl.horizon.nw - (10000 + 1331.13 * 12 * 28))).toBeLessThan(5000); // ~ $454k: the savings series
    const src = fs.readFileSync('prototype/v4/src/app/50-planned.js', 'utf8'); expect(src).toMatch(/E\.jobCfAt\(isToday\(\) \? plAlt : pl/);
  });
});
