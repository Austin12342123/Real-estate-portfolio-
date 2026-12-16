/* BA12b (Austin: "make sure every Best available card shows when the plan can buy it, on every rank and filter, and the 9 that are left out too"). Engine side:
   (1) E.bestAvailable returns leftOut: every example the plan cannot buy next, ranked, so the page can list them all (paged);
   (2) E.bestWhenLine: a card the plan cannot buy never reads 'Bought: in 2 yr' (a lender rule / after the plan ends / never are said in words, each sentence <= 40 words);
   (3) Soonest bought orders the ones the plan cannot buy by buy month too (never last);
   (4) lazyMonths: assembling the page's answer runs no planner (the buy months of prefilter-ruled-out cards are filled later in small steps), same months afterwards;
   (5) one formatter: the 'why' line and the card use E.bestWhenText.
   Run: npx vitest run tests/best/ba12b.test.js */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const modest = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; return S; };
const PAGE = { limit: 10, autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } };
const PHX = { types: ['commercial'], minPrice: 1000000, region: 'Phoenix AZ' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d = (m) => MON[(11 + m) % 12] + ' ' + (2026 + Math.floor((11 + m) / 12)); /* plan starts Dec 2026 */
const words = (s) => s.split(/(?<=[.!?])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length);
describe('BA12b the left-out examples are listed, not only counted', () => {
  it('leftOut = every example the plan cannot buy next (same ids as rejected), each with a buy month or never', () => {
    const S = modest(), R = E.bestAvailable(S, Object.assign({}, PAGE, PHX, { sort: 'networth', includeInfeasible: true }));
    expect(Array.isArray(R.leftOut)).toBe(true);
    expect(R.leftOut.length).toBe(R.rejected.length);
    expect(R.leftOut.length).toBeGreaterThan(10);
    expect(R.leftOut.map((r) => r.id).sort()).toEqual(R.rejected.map((r) => r.id).sort());
    R.leftOut.forEach((r) => expect(r.feasible).toBe(false));
    /* the infeasible cards already in the list are the top of leftOut */
    const X = R.list.filter((r) => !r.feasible);
    expect(X.map((r) => r.id)).toEqual(R.leftOut.slice(0, X.length).map((r) => r.id));
  }, 120000);
  it('Soonest bought: the left-out ones are in buy-month order too, the ones the plan can never buy last', () => {
    const S = modest(), R = E.bestAvailable(S, Object.assign({}, PAGE, PHX, { sort: 'soonest', includeInfeasible: true }));
    const ms = R.leftOut.map((r) => (isFinite(r.month) ? r.month : Infinity));
    for (let i = 1; i < ms.length; i++) expect(ms[i] >= ms[i - 1], 'month ' + ms.join(',')).toBe(true);
    expect(ms.some((m) => !isFinite(m))).toBe(true);
    expect(ms.filter((m) => isFinite(m)).length).toBeGreaterThan(10);
    const X = R.list.filter((r) => !r.feasible).map((r) => r.month);
    for (let i = 1; i < X.length; i++) expect(X[i] >= X[i - 1], 'Not affordable section ' + X.join(',')).toBe(true);
    R.leftOut.forEach((r) => expect(r.monthPending, r.id).toBeFalsy());
  }, 120000);
  it('lazyMonths: no planner run while assembling; months unknown so far are marked pending; after E.bestMonthOf the same months as the eager answer', () => {
    const S = modest(), o = Object.assign({}, PAGE, PHX, { sort: 'networth', includeInfeasible: true, maxScan: 60 });
    E.bestClearMemo();
    E.bestAvailable(S, Object.assign({}, o, { lazyMonths: true })); /* the scan itself (memoised) */
    const t0 = Date.now(), L = E.bestAvailable(S, Object.assign({}, o, { lazyMonths: true })), dt = Date.now() - t0;
    const pend = L.leftOut.filter((r) => r.monthPending);
    expect(pend.length, 'prefilter-ruled-out cards wait for their month').toBeGreaterThan(0);
    pend.forEach((r) => expect(r.pre).toBe(true));
    expect(dt, 'assembling took ' + dt + ' ms').toBeLessThan(250);
    pend.forEach((r) => E.bestMonthOf(S, r));
    const L2 = E.bestAvailable(S, Object.assign({}, o, { lazyMonths: true })), Eg = E.bestAvailable(S, o);
    expect(L2.leftOut.filter((r) => r.monthPending).length).toBe(0);
    expect(L2.leftOut.map((r) => [r.id, r.month])).toEqual(Eg.leftOut.map((r) => [r.id, r.month]));
  }, 120000);
});
describe('BA12b a card the plan cannot buy never reads as bought', () => {
  const rec = (o) => Object.assign({ id: 'x', feasible: false, verdict: 'no', month: 24, short: '', pre: false }, o);
  it('bestWhenLine: Bought only for the ones the plan buys; a rule, after the plan, never, each in words', () => {
    expect(E.bestWhenLine(rec({ feasible: true, verdict: 'ok', month: 24 }), 50, d)).toEqual({ label: 'Bought', text: 'in 2 yr · Dec 2028' });
    expect(E.bestWhenLine(rec({ short: 'Lender rule - DSCR 0.91 vs 1.2', pre: true }), 50, d)).toEqual({ label: 'When', text: 'Your plan has the money in 2 yr · Dec 2028, but a lender rule blocks it.' });
    expect(E.bestWhenLine(rec({ short: 'Not possible: the loan payment is $9,000/mo but only $4,000/mo is available to carry it' }), 50, d).text).toBe('Your plan has the money in 2 yr · Dec 2028, but the reason below blocks it.');
    expect(E.bestWhenLine(rec({ verdict: 'late', month: 372, short: 'It could only be bought after your plan ends' }), 50, d).text).toBe('Your plan could buy it in 31 yr · Dec 2057, after your plan ends.');
    expect(E.bestWhenLine(rec({ verdict: 'never', month: Infinity }), 50, d)).toEqual({ label: 'When', text: 'Your plan cannot buy this within 50 years' });
    for (const r of [rec({ short: 'Lender rule - x' }), rec({ verdict: 'late', month: 400 }), rec({ short: 'Plan rule - loses money' })]) {
      const t = E.bestWhenLine(r, 50, d).text;
      expect(t).not.toMatch(/^(in |now)/);
      words(t).forEach((n) => expect(n, t).toBeLessThanOrEqual(40));
    }
  });
  it('every left-out card of the Phoenix commercial view (all ranks): label When, never Bought', () => {
    const S = modest();
    for (const sort of E.BEST_SORTS) {
      const R = E.bestAvailable(S, Object.assign({}, PAGE, PHX, { sort, includeInfeasible: true }));
      R.leftOut.slice(0, 12).forEach((r) => {
        const L = E.bestWhenLine(r, 50, d);
        expect(L.label, sort + ' ' + r.id).toBe('When');
        if (isFinite(r.month)) expect(L.text.indexOf(E.bestWhenText(r.month, 50, d)) >= 0, L.text).toBe(true);
      });
    }
  }, 240000);
});
describe('BA12b one formatter for the buy time', () => {
  it('the why line and the card both use E.bestWhenText (months 0..700)', () => {
    for (let m = 0; m <= 700; m += 7) {
      const r = { id: 'a', feasible: true, verdict: 'ok', month: m, nwEnd: 1, nwGain: 1, cf: 10, cash: 100, price: 100, dscr: null, coc: null, short: '', ex: {} };
      const why = E.bestRank([r], { sort: 'soonest' })[0].why;
      expect(why.startsWith('Bought soonest: ' + E.bestWhenText(m) + ';'), m + ' ' + why).toBe(true);
      const why2 = E.bestRank([r], { sort: 'cash' })[0].why;
      expect(why2.indexOf('bought ' + E.bestWhenText(m) + '.') >= 0, m + ' ' + why2).toBe(true);
    }
    expect(E.bestWhen).toBeUndefined();
  });
});
