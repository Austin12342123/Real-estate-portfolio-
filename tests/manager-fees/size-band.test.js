import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const biz = (id, rev, pct) =>
  E.normalize({ houses: [E.newAsset('business', 'cashb', { id, revenue: rev, rent: rev * 0.2, managerPct: pct })], g: {} }).houses[0];
describe('MF2 size-aware default manager fee', () => {
  it('band table (yearly revenue -> effective percent of revenue)', () => {
    const y = (a) => E.managerFeeSizePct(a / 12);
    expect(y(250000)).toBe(3);
    expect(y(1000000)).toBe(4.5);
    expect(y(3000000)).toBe(6.2);
    expect(y(10000000)).toBe(8.2);
    expect(y(50000000)).toBe(9.6);
    expect(y(0)).toBe(3);
  });
  it('percent and dollar pay both rise as revenue grows (monotonic)', () => {
    let lp = -1, ld = -1;
    for (let r = 1000; r <= 5e6; r *= 1.07) {
      const p = E.managerFeeSizeFee(r) / r, d = E.managerFeeSizeFee(r);
      expect(p * 100).toBeGreaterThanOrEqual(lp - 1e-9);
      expect(d).toBeGreaterThan(ld);
      lp = p * 100; ld = d;
    }
  });
  it('default pays the size percent of revenue; a typed percent and a custom flat pay are unchanged', () => {
    const hs = [biz('a', 100000, null)];
    const auto = E.managerFeeSizePct(100000);
    expect(E.bizManagerPay({ operating: 0, gmMonthly: 8000, gmAuto: true }, hs, 1)).toBeCloseTo((auto / 100) * 100000, 6);
    expect(E.bizManagerPay({ operating: 0, gmMonthly: 5000, gmAuto: false }, hs, 1)).toBe(5000);
    expect(E.bizManagerPay({ operating: 0, gmMonthly: 8000, gmAuto: true }, [biz('b', 100000, 4)], 1)).toBeCloseTo(4000, 6);
    expect(E.managerFeeOf({ p: {} }, hs[0])).toMatchObject({ src: 'default' });
  });
  it('managerFeeBiz explains the rule', () => {
    const r = E.managerFeeBiz({ operating: 0, gmMonthly: 8000, gmAuto: true }, biz('a', 100000, null));
    expect(r).toMatchObject({ kind: 'size' });
    expect(r.pct).toBe(E.managerFeeSizePct(100000));
  });
});
