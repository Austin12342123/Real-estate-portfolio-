import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, t1 } = fx;

describe('C2 money view (engine side)', () => {
  const S = t1(), pl = E.plan(S), td = E.todayTotals(S, pl);
  it('T1 net worth today is 150000 (Today and Today-with-subtext read the month-0 figure)', () => expect(td.nw).toBe(150000));
  it('Future at the plan last year equals the engine nominal figure; no base = today figures', () => {
    const f = E.planIn(S, 'future', pl.planM), t = E.planIn(S, 'today');
    expect(f.horizon.nw).toBeCloseTo(pl.horizon.nw, 6);
    expect(t.horizon.nw).toBeCloseTo(E.realPlan(S, pl).horizon.nw, 6);
  });
  it('Future in an earlier year = nominal figure divided by the cost increase between that year and the plan end', () => {
    const y = Math.max(1, Math.round(pl.planM / 12) - 3), f = E.planIn(S, 'future', y * 12);
    expect(f.horizon.nw).toBeCloseTo((pl.horizon.nw * E.dfac(S, y * 12)) / E.dfac(S, pl.planM), 6);
  });
  it('converting never changes the stored plan', () => {
    const before = JSON.stringify(S);
    E.planIn(S, 'future', 12);
    E.planIn(S, 'today');
    expect(JSON.stringify(S)).toBe(before);
  });
});
