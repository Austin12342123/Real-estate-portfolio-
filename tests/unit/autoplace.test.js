/* D4-2 auto-place rule (Austin Dec 4): g.gap (default 4) applies only to auto-placed assets (no user date). It may be waived (bought sooner) only when the purchase keeps cash flow not negative, savings not falling, the trust affords it, and cash after buying still covers the ASSET'S OWN editable cushion (h.cushion months, default 4 = Finances cushion), not g.gap. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const run = (mut) => {
  const S = E.seedPlan();
  if (mut) mut(S);
  const pl = E.plan(S);
  const hs = S.houses.filter((h) => h.status !== 'owned');
  return { S, pl, hs, m: hs.map((h) => pl.trust[h.id].month) };
};
describe('D4-2 auto-place waiver', () => {
  it('every waived purchase keeps cash flow >= 0 and savings not falling, and reports both', () => {
    const { pl, hs } = run();
    const w = hs.filter((h, i) => i > 0 && pl.trust[h.id].gapWaived);
    expect(w.length).toBeGreaterThan(0);
    w.forEach((h) => {
      const c = pl.trust[h.id].gapWaived;
      expect(c.cfAfter).toBeGreaterThanOrEqual(-1e-6);
      expect(c.saveDelta).toBeGreaterThanOrEqual(-1e-6);
    });
  });
  it('the waiver cushion is the asset\'s own h.cushion, not g.gap', () => {
    /* gap 12 but cushion 1: cash covering 1+ months waives the gap; gap 1 but cushion 36: needs 36 months of cash, so far fewer waivers */
    const lo = run((S) => { S.g.gap = 12; S.houses.forEach((h) => (h.cushion = 1)); });
    const hi = run((S) => { S.g.gap = 1; S.houses.forEach((h) => (h.cushion = 36)); });
    lo.hs.forEach((h, i) => { const c = lo.pl.trust[h.id].gapWaived; if (c) { expect(c.cushion).toBe(1); expect(c.reserve).toBeGreaterThanOrEqual(1 * c.outflow - 1e-6); } });
    hi.hs.forEach((h) => { const c = hi.pl.trust[h.id].gapWaived; if (c) expect(c.reserve).toBeGreaterThanOrEqual(36 * c.outflow - 1e-6); });
    expect(lo.hs.filter((h) => lo.pl.trust[h.id].gapWaived).length).toBeGreaterThan(hi.hs.filter((h) => hi.pl.trust[h.id].gapWaived).length);
  });
  it('a dated asset (buyIn > 0) is never gated nor waived', () => {
    const r = run((S) => { S.houses.filter((h) => h.status !== 'owned')[3].buyIn = 90; });
    expect(r.pl.trust[r.hs[3].id].gated).toBe(false);
    expect(r.pl.trust[r.hs[3].id].gapWaived).toBeNull();
  });
});
