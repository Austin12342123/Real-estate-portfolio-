/* FIN2 (Austin 12-17: "the Finances page math for the Planned portfolio is wrong ... $900 in debt within 5 months ... the graph shows no job income and nothing from the portfolio"; rows E-FIN2-n in prototype/agents/playbook/escaped-defects.md).
   Austin's state: savings $15,000, hourly $15 x 20 h/week (take-home about $950-1,200), one planned $202,000 home renting $2,500.
   E-FIN2-1: with living costs left at the sample $3,600 the plan is short in month 5 (-$934): the verdict must NAME the monthly parts (take-home, living costs, ...) so the cause is visible.
   E-FIN2-2: with living $300 the cash line is flat after the buy because job money and rental profit go to extra loan payments (autoPay): the engine exposes that money
             (f.series.toLoans, f.series.ahead = cash + extra loan payments so far) so the chart can show it; 'ahead' rises every month after the buy.
   E-FIN2-3 (invariant): money coming in each month (left over >= 0) and no buy pinned short of cash => the cash line is never below $0.
   E-FIN2-4 (invariant): Real and Planned agree for the same owned home (nothing planned).
   Run: npx vitest run tests/fin2 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const austin = (o) => {
  o = o || {};
  const p = Object.assign(E.samplePersonal(), { cash: 15000 }, o.p || {});
  p.jobs = [Object.assign({ id: 'j1', name: 'Job', kind: 'hourly', wage: 15, hours: 20, weeks: 50, tips: 0, raise: 3, tax: 24, start: 0, end: null }, o.job || {})];
  const h = E.newAsset('house', 'fha', Object.assign({ id: 'p1', addr: '1 Oak St', price: 202000, rent: 2500 }, o.h || {}));
  return E.normalize({ g: Object.assign({}, E.GDEF, o.g || {}), p, houses: [h] });
};
const fin = (S) => E.finance(S, E.planR(S));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

describe('E-FIN2-1 the verdict names why you run short (sample living costs)', () => {
  it('living left at the sample $3,600: short in month 5 and the reason lists take-home and living costs', () => {
    const S = austin(),
      f = fin(S),
      k = f.kpis;
    expect(f.status).toBe('no');
    expect(k.firstShortMonth).toBe(5);
    expect(k.net0).toBeLessThan(0);
    const r = f.reasons.find((x) => /a month more than you bring in/.test(x.text));
    expect(r).toBeTruthy();
    expect(r.text).toContain('take-home pay ' + money(k.takeHome));
    expect(r.text).toContain('living costs ' + money(k.living));
    expect(r.text).toContain(money(-k.net0));
  });
});

describe('E-FIN2-2 the money that goes to your loans is shown, not lost', () => {
  const S = austin({ p: { living: 300, housing: 0 } }),
    pl = E.plan(S),
    f = fin(S),
    R = f.series,
    m = pl.purchase.p1;
  it('setup: bought early, cash about flat afterwards, never below $0', () => {
    expect(m).toBeLessThanOrEqual(3);
    expect(Math.min.apply(null, R.total)).toBeGreaterThan(0);
    expect(R.total[m + 12] - R.total[m + 1]).toBeLessThan(0.2 * 12 * f.kpis.jobSurplus0); /* flat: most of the job money does not stay in cash */
  });
  it('toLoans = the job money and rental profit paid onto the loan each month (positive after the buy)', () => {
    expect(Array.isArray(R.toLoans)).toBe(true);
    for (let t = m + 1; t <= m + 24; t++) expect(R.toLoans[t]).toBeGreaterThan(0.5 * f.kpis.jobSurplus0);
    for (let t = 0; t < m; t++) expect(R.toLoans[t]).toBe(0);
  });
  it('ahead = cash + extra loan payments so far rises every month after the buy (you are ahead every month)', () => {
    expect(Array.isArray(R.ahead)).toBe(true);
    for (let t = m + 1; t <= Math.min(f.T, m + 120); t++) expect(R.ahead[t]).toBeGreaterThan(R.ahead[t - 1]);
    expect(R.ahead[m + 12] - R.total[m + 12]).toBeGreaterThan(10 * f.kpis.jobSurplus0);
  });
  it('the loan balance falls by at least the extra payments', () => {
    const raw = E.plan(S),
      paid = raw.balAt('p1', m + 1) - raw.balAt('p1', m + 13),
      fr = E.finance(S, raw),
      extra = fr.series.toLoans.slice(m + 2, m + 14).reduce((a, b) => a + b, 0);
    expect(paid).toBeGreaterThanOrEqual(extra * 0.95);
  });
});

describe('E-FIN2-3 invariant: money coming in and no pinned shortfall => cash never below $0', () => {
  it('a grid of savings, living costs, cushions and jobs', () => {
    let n = 0;
    for (const cash of [0, 5000, 10000, 15000, 16000, 20000, 45000])
      for (const living of [300, 600, 900])
        for (const em of [0, 4])
          for (const od of [0, 250])
            for (const job of [{}, { kind: 'salary', gross: 14000, tax: null }]) {
              const S = austin({ p: { cash, living, housing: 0, emergencyMonths: em }, g: { otherDebt: od }, job }),
                f = fin(S);
              if (Math.min.apply(null, f.series.net) < 0) continue;
              n++;
              expect(f.kpis.minLiquid, JSON.stringify({ cash, living, em, od, job })).toBeGreaterThanOrEqual(-0.5);
              expect(f.kpis.firstShortMonth).toBe(-1); /* never 'You run short of cash' (a lender rule can still say no) */
            }
    expect(n).toBeGreaterThan(50);
  });
});

describe('E-FIN2-4 Real and Planned agree for the same owned home', () => {
  it('owned-only portfolio: the same cash line in both views', () => {
    const S = austin({ p: { living: 300, housing: 0 }, h: { status: 'owned' } }),
      a = fin(S),
      RS = E.realOnly(S),
      b = fin(RS);
    let d = 0;
    for (let t = 0; t <= Math.min(a.T, b.T); t++) d = Math.max(d, Math.abs(a.series.total[t] - b.series.total[t]), Math.abs(a.series.ahead[t] - b.series.ahead[t]));
    expect(d).toBeLessThan(0.01);
    expect(a.headline).toBe(b.headline);
  });
});

/* E-FIN2-5 (Austin's Timeline screenshot: a car in his state; 2026 at -$360/mo): a vehicle (Settings > Vehicles) is counted ONCE in Finances: left over = take-home + portfolio - living - debts - vehicles,
   the 'spend more' reason names it, the cash line moves by exactly the left-over before the first buy, and the plan has no asset for it (it is never an asset/line on the Timeline). */
describe('E-FIN2-5 a vehicle loan is counted once and is not an asset', () => {
  const car = E.vehList([{ id: 'v1', name: 'Car', type: 'car', price: 25000, down: 0, rate: 7.5, termY: 5, ins: 150, upkeep: 150, owned: 0 }]);
  const S = E.withVeh(austin({ p: { living: 300, housing: 0, cashApy: 0 } }), car),
    pl = E.plan(S),
    f = E.finance(S, pl),
    k = f.kpis,
    R = f.series;
  it('vehicles cost once in the month table and the reason', () => {
    expect(k.vehicles).toBeGreaterThan(700);
    expect(Math.abs(k.net0 - (k.takeHome + k.portfolioAfterTax - k.managerCost0 - k.extra - k.living - k.debts - k.vehicles))).toBeLessThan(0.01);
    const r = f.reasons.find((x) => /a month more than you bring in/.test(x.text));
    expect(r && r.text).toContain('vehicles ' + money(k.vehicles));
  });
  it('before the first buy the cash line moves by exactly the left-over each month (no second vehicle charge)', () => {
    const m = pl.purchase.p1;
    expect(m).toBeGreaterThan(3);
    for (let t = 1; t < Math.min(m, 24); t++) expect(Math.abs(R.total[t] - R.total[t - 1] - R.net[t])).toBeLessThan(0.01);
  });
  it('no asset for the vehicle in the plan (Timeline boxes come from S.houses)', () => {
    expect(S.houses.map((h) => h.id)).toEqual(['p1']);
    expect(Object.keys(pl.purchase)).toEqual(['p1']);
  });
});
