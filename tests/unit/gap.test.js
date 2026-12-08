/* GAP1: months between purchases (g.gap, default 4, 0 to 36). Auto-placed assets keep the gap after the asset above; assets the user dated stay put. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const run = (gap, mut) => {
  const S = E.seedPlan();
  if (gap !== undefined) S.g.gap = gap;
  if (mut) mut(S);
  const pl = E.plan(S);
  const pl2 = S.houses.filter((h) => h.status !== 'owned');
  return { S, pl, m: pl2.map((h) => pl.trust[h.id].month), hs: pl2 };
};
describe('GAP1 months between purchases', () => {
  it('defaults to 4 and normalize keeps an old portfolio additive (missing = 4, clamped 0..36)', () => {
    expect(E.GDEF ? E.GDEF.gap : 4).toBe(4);
    const S = E.seedPlan();
    delete S.g.gap;
    E.normalize(S);
    expect(S.g.gap).toBe(4);
    S.g.gap = 99;
    E.normalize(S);
    expect(S.g.gap).toBe(36);
    S.g.gap = -3;
    E.normalize(S);
    expect(S.g.gap).toBe(0);
  });
  it('every auto-placed purchase is at least gap months after the one above it', () => {
    for (const gap of [1, 4, 12]) {
      const { m } = run(gap);
      for (let i = 1; i < m.length; i++) if (isFinite(m[i]) && isFinite(m[i - 1])) expect(m[i] - m[i - 1]).toBeGreaterThanOrEqual(gap);
    }
  });
  it('gap 0 lets purchases share a month; gap 4 is the default and later than gap 0 overall', () => {
    const a = run(0),
      d = run(),
      b = run(4);
    expect(d.m).toEqual(b.m);
    expect(a.m.some((x, i) => i > 0 && x === a.m[i - 1])).toBe(true);
    expect(Math.max(...b.m.filter(isFinite))).toBeGreaterThan(Math.max(...a.m.filter(isFinite)));
  });
  it('gap 36 spreads the purchases 36 months apart (edge) and the first asset is not delayed', () => {
    const a = run(0),
      c = run(36);
    expect(c.m[0]).toBe(a.m[0]);
    for (let i = 1; i < c.m.length; i++) if (isFinite(c.m[i]) && isFinite(c.m[i - 1])) expect(c.m[i] - c.m[i - 1]).toBeGreaterThanOrEqual(36);
  });
  it('an asset the user dated stays where it is; auto assets after it re-flow to keep the gap', () => {
    const { S, m, hs } = run(4, (S) => {
      const q = S.houses.filter((h) => h.status !== 'owned');
      q[2].buyIn = 100;
    });
    const base = run(4);
    expect(m[2]).toBeGreaterThanOrEqual(100);
    expect(m[2]).toBe(Math.max(100, base.m[2]));
    expect(m[3] - m[2]).toBeGreaterThanOrEqual(4);
    expect(m[3]).toBeGreaterThanOrEqual(104);
    expect(hs[2].buyIn).toBe(100);
    expect(S.houses.filter((h) => h.status !== 'owned').length).toBe(hs.length);
  });
  it('a dated asset ignores the gap (it is not pushed later by the asset above it)', () => {
    const base = run(0);
    const { m } = run(36, (S) => {
      const q = S.houses.filter((h) => h.status !== 'owned');
      q[1].buyIn = base.m[1];
    });
    expect(m[1]).toBe(base.m[1]);
  });
  it('trust reports the gate so the asset page can say why it waits', () => {
    const { pl, hs, m } = run(4);
    const gated = hs.filter((h) => pl.trust[h.id].gated);
    expect(gated.length).toBeGreaterThan(0);
    gated.forEach((h) => expect(pl.trust[h.id].gap).toBe(4));
    expect(pl.trust[hs[0].id].gated).toBe(false);
    expect(m.length).toBe(hs.length);
  });
});
