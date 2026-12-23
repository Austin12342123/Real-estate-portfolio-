/* D4-16: the 'next down payment' detail (need, pool, room, cash, month) matches the engine for every planned asset of the seed plan and of the sample personal plan. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const plans = () => {
  const a = E.seedPlan();
  const b = E.seedPlan();
  if (!b.p) b.p = E.samplePersonal();
  return [a, b];
};
describe('D4-16 next down payment detail matches the engine', () => {
  it('pooled: have = room + cash, need = needFor, have covers need in the buy month, ready <= month', () => {
    let n = 0;
    for (const S of plans()) {
      const pl = E.plan(S);
      S.houses.filter((h) => h.status !== 'owned').forEach((h) => {
        const tr = pl.trust[h.id];
        if (!tr.ok || !tr.pooled) return;
        n++;
        expect(Math.abs(tr.have - (tr.room + tr.heldCash))).toBeLessThan(0.01);
        expect(tr.have).toBeGreaterThanOrEqual(tr.need - 0.01);
        expect(Math.abs(tr.need - E.needClose(S, h))).toBeLessThan(0.01); /* EXPECTATION CHANGE (VA1): was E.needFor (which includes the value-add budget); the cash to close is now E.needClose (down + closing; the work is paid after the buy) */
        expect(tr.ready).toBeLessThanOrEqual(tr.month);
        expect(Math.abs(tr.cash + tr.draw - tr.need)).toBeLessThan(0.01);
      });
    }
    expect(n).toBeGreaterThan(0);
  });
  it('own-cash: have = savings + job pay saved (>= savings), covers need', () => {
    for (const S of plans()) {
      const pl = E.plan(S);
      S.houses.filter((h) => h.status !== 'owned').forEach((h) => {
        const tr = pl.trust[h.id];
        if (!tr.ok || tr.pooled || !S.p) return;
        expect(tr.have).toBeGreaterThanOrEqual(tr.savings - 0.01);
        expect(tr.have).toBeGreaterThanOrEqual(tr.need - 0.01);
      });
    }
  });
});
