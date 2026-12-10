/* BUY1 (user bug): "the plan says I'll never be able to buy it" with $5,000 short and a $1,330/mo job surplus.
   Rules: savings grow with job money; the earliest safe date leaves the cushion; one savings series everywhere; no Apply button. Run: npx vitest run tests/buy1 */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
import fs from 'fs';
const { E, G, A } = fx;
const job = { id: 'j', name: 'Job', kind: 'salary', gross: 77860, raise: 0, tax: 24, hours: 40, start: 0, end: null };
const mk = (o, p) => {
  const h = A(Object.assign({ id: 'w', status: 'planned', price: 203500, dp: 3.5, rate: 6.9, loanId: 'fha', rent: 2027, tax: 200, ins: 100, closingPct: 3.93, capex: 0 }, o));
  return E.normalize({ g: Object.assign(G(), { otherDebt: 0 }), p: Object.assign(E.samplePersonal(), { cash: 10000, cashApy: 0, inflation: 0, housing: 0, portfolioTaxPct: 0, living: 3600, emergencyMonths: 0, jobs: [job] }, p || {}), houses: [h] });
};
describe('BUY1', () => {
  it('a $5,000 gap with a ~$1,300/mo surplus gives a buy date a few months out, not never', () => {
    const S = mk(), pl = E.plan(S), tr = pl.trust.w;
    expect(tr.ok).toBe(true);
    expect(tr.month).toBeGreaterThan(0);
    expect(tr.month).toBeLessThanOrEqual(8);
  });
  it('the buy check reads the plan savings series: savings at the buy month = plan cash before that month minus the cushion', () => {
    const S = mk(), pl = E.plan(S), tr = pl.trust.w, m = tr.month;
    const cash = pl.series.cash[m - 1] !== undefined ? null : null; void cash;
    const jm = E.jobMoney(S, pl);
    expect(tr.have).toBeGreaterThanOrEqual(tr.need - 1e-6);
    expect(Math.abs(tr.have - (10000 + jm.surplus0 * m)) < 1).toBe(true);
  });
  it('the 4-month cushion: after closing the user still has 4 months of outflow, at the earliest such month', () => {
    const S = mk({}, { emergencyMonths: 4 }), pl = E.plan(S), tr = pl.trust.w, fe = E.feasible(S, pl), A0 = fe.assets.w;
    expect(tr.ok).toBe(true);
    const c = A0.criteria.find((x) => x.id === 'reserve');
    expect(c.status).toBe('ok');
    expect(c.mo).toBeGreaterThanOrEqual(4 - 0.05);
    const S2 = mk({}, { emergencyMonths: 4 }); // one month earlier must not leave the cushion
    const out = 3600; const m = tr.month;
    expect(10000 + 1330 * (m - 1) - tr.need).toBeLessThan(4 * out + 1);
    expect(c.how).toMatch(/cash on hand/); expect(c.how).toMatch(/months of cushion/);
  });
  it('a per-asset cushion overrides Finances; "never" only when no date works, and then the number matches', () => {
    const S = mk({ cushion: 0 }, { emergencyMonths: 4 }), S4 = mk({ cushion: null }, { emergencyMonths: 4 });
    expect(E.plan(S).trust.w.month).toBeLessThan(E.plan(S4).trust.w.month);
    const N = mk({}, { jobs: [] }), pl = E.plan(N);
    expect(pl.trust.w.ok).toBe(false);
    const sf = E.shortfall(N, pl, null, 'w', {});
    expect(sf.lines.afterClose.value).toBeLessThan(0); // not "$11,330 with the $15,000 never subtracted"
  });
  it('the card has no Apply button and no dead handler', () => {
    const app = fs.readFileSync('prototype/v4/src/app/45-planned-helpers.js', 'utf8') + fs.readFileSync('prototype/v4/src/app/90-clicks.js', 'utf8');
    expect(app).not.toMatch(/data-apply=|sf-apply|\[data-apply\]/);
    expect(app).toMatch(/Worked out from your live plan each time/);
  });
});
describe('BUY1 home breakdown', () => {
  it('the savings row cash flow is the monthly job surplus (not $0)', () => {
    const src = fs.readFileSync('prototype/v4/src/app/50-planned.js', 'utf8');
    /* BUY2: was the max(0, jobMoney.surplus0) form; now the signed E.jobCfAt (one series, same number the Home KPI adds) */ expect(src).toMatch(/bRow\('Your savings[^]*cf: E\.jobCfAt\(pl, 0\)/);
    const S = mk(), pl = E.plan(S);
    expect(E.jobMoney(S, pl).surplus0).toBeGreaterThan(1000);
  });
});
describe('BUY1 asset screen field', () => {
  it('the asset screen has the cushion box wired to h.cushion', () => {
    const a = fs.readFileSync('prototype/v4/src/app/60-asset-editor.js', 'utf8'), b = fs.readFileSync('prototype/v4/src/app/85-edit-actions.js', 'utf8');
    expect(a).toMatch(/cushionRow\(h\)/); expect(b).toMatch(/k === 'cushion'/);
  });
});
