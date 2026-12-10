/* NW1: net worth at a chosen year, default-year rules, breakdown savings. All numbers come from the engine's own series. */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, t2 } = fx;
const base = { year: 2026, month: 11 }; /* Dec 2026 = month 0 */
const S = () => { const s = t2(); s.g.planYears = 12; s.p.inflation = 3; return s; };

describe('NW1 year picker', () => {
  it('lists every year from today to the plan end; month for a year is its December, capped at the plan end', () => {
    const pl = E.planIn(S(), 'today'), ys = E.nwYearList(pl, base);
    expect(ys[0]).toBe(2026);
    expect(ys[ys.length - 1]).toBe(E.nwYearOf(base, pl.planM));
    expect(E.nwYearMonth(pl, base, 2026)).toBe(0);
    expect(E.nwYearMonth(pl, base, 2027)).toBe(12);
    expect(E.nwYearMonth(pl, base, 2099)).toBe(pl.planM);
  });
  it('changing the year changes net worth to the plan value for that month (today dollars and future dollars)', () => {
    const s = S();
    for (const u of ['today', 'future']) {
      const pl = E.planIn(s, u, 60), a = E.nwAtMonth(s, pl, E.nwYearMonth(pl, base, 2030)), b = E.nwAtMonth(s, pl, E.nwYearMonth(pl, base, 2034));
      expect(a.nw).toBeCloseTo(pl.at(E.nwYearMonth(pl, base, 2030)).nw, 6);
      expect(b.nw).toBeCloseTo(pl.at(E.nwYearMonth(pl, base, 2034)).nw, 6);
      expect(a.nw).not.toBeCloseTo(b.nw, 0);
    }
    const raw = E.plan(s), real = E.planIn(s, 'today'), m = 72;
    expect(E.nwAtMonth(s, real, m).nw).toBeCloseTo(E.nwAtMonth(s, raw, m).nw / E.dfac(s, m), 6);
  });
  it('the plan-end year equals the plan-end net worth the page already shows', () => {
    const s = S(), pl = E.planIn(s, 'today');
    expect(E.nwAtMonth(s, pl, pl.planM).nw).toBeCloseTo(pl.horizon.nw, 6);
  });
});

describe('NW1 default-year rules', () => {
  const s = S(), pl = E.planIn(s, 'today'), lm = E.nwLastBuyMonth(s, pl), ly = E.nwYearOf(base, lm);
  it('this year', () => expect(E.nwDefaultYear(s, pl, base, 'now', 5)).toBe(2026));
  it('the year the last asset is bought', () => { expect(isFinite(lm)).toBe(true); expect(E.nwDefaultYear(s, pl, base, 'last', 5)).toBe(ly); });
  it('N years after the last purchase (N editable), kept inside the plan', () => {
    expect(E.nwDefaultYear(s, pl, base, 'after', 1)).toBe(Math.min(ly + 1, E.nwYearOf(base, pl.planM)));
    expect(E.nwDefaultYear(s, pl, base, 'after', 0)).toBe(ly);
    expect(E.nwDefaultYear(s, pl, base, 'after', 500)).toBe(E.nwYearOf(base, pl.planM));
  });
  it('follows the plan: a later purchase moves the default', () => {
    const s2 = S(); s2.p.cash = 2000; const p2 = E.planIn(s2, 'today');
    const y2 = E.nwYearOf(base, E.nwLastBuyMonth(s2, p2));
    expect(y2).toBeGreaterThanOrEqual(ly);
    expect(E.nwDefaultYear(s2, p2, base, 'last', 5)).toBe(y2);
  });
  it('no planned purchase: counts from this year', () => {
    const s3 = { ...S(), houses: [] }, p3 = E.planIn(s3, 'today');
    expect(E.nwLastBuyMonth(s3, p3)).toBe(null);
    expect(E.nwDefaultYear(s3, p3, base, 'after', 5)).toBe(2031);
  });
});

describe('NW1 savings breakdown', () => {
  it('starting savings + job money saved + other = the savings shown, in the same dollars', () => {
    const s = S(), pl = E.planIn(s, 'today'), f = E.nwAtMonth(s, pl, 36);
    expect(f.startSav).toBe(20000);
    expect(f.jobSaved).toBeGreaterThan(0);
    expect(f.sav).toBeCloseTo(pl.at(36).sav, 6);
  });
});
