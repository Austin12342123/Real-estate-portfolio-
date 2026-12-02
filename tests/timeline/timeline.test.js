import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const TLM = require('../../data/timeline.js');

const S0 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); return S; };
const TODAY = new Date(2026, 11, 2);

describe('TL1 timeline model: every figure comes from the engine plan', () => {
  it('years run from this year to the plan end, one row each, with the engine cash flow and net worth', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY);
    expect(M.Y0).toBe(2026);
    expect(M.years[0].year).toBe(2026);
    expect(M.years.length).toBe(M.show - M.Y0 + 1);
    const c = TLM.clock(TODAY);
    M.years.forEach((y) => {
      const a = pl.at(Math.min(pl.T, c.endOf(y.year)));
      expect(y.cfM).toBe(a.cf);
      expect(y.nw).toBe(a.nw);
    });
  });
  it('buy year/month are the engine purchase month on the calendar', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY), c = TLM.clock(TODAY);
    S.houses.forEach((h) => {
      const r = M.assets[h.id], p = pl.purchase[h.id];
      if (!isFinite(p)) return expect(r.funded).toBe(false);
      expect(r.buyYear).toBe(c.yearOf(p));
      expect(r.buyMo).toBe(c.monthOf(p));
    });
    expect(c.yearOf(0)).toBe(2026);
    expect(c.yearOf(1)).toBe(2027);
    expect(c.monthOf(1)).toBe(0);
  });
  it('loan end year is the year of the engine loan end month', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY), c = TLM.clock(TODAY);
    S.houses.forEach((h) => {
      const le = pl.loanEnd[h.id], r = M.assets[h.id];
      if (r.funded && isFinite(le) && le > 0) expect(r.payoffYear).toBe(c.yearOf(le));
    });
  });
  it('same-year buys share a box only when there are many assets', () => {
    const S = S0(), M = TLM.model(S, E.plan(S), TODAY);
    expect(M.compact).toBe(true);
    expect(M.units.length).toBeLessThan(M.order.length);
    const years = M.units.map((u) => u.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });
  it('early / mid / late are the 1st-10th, 11th-20th and 21st-end of the month', () => {
    expect(TLM.partOf(1)).toBe('early');
    expect(TLM.partOf(10)).toBe('early');
    expect(TLM.partOf(11)).toBe('mid');
    expect(TLM.partOf(20)).toBe('mid');
    expect(TLM.partOf(21)).toBe('late');
    expect(TLM.partRange('late', 2026, 1)).toEqual([21, 28]);
    expect(TLM.partRange('early', 2026, 0)).toEqual([1, 10]);
  });
});
