import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const emb = require('../../scripts/manager-fees/embed.js');
const house = (addr, extra) => E.newAsset('house', 'conv30', Object.assign({ id: 'h1', addr }, extra || {}));
describe('MF1 engine: manager fee suggestion', () => {
  it('state average, national average, range midpoint, business none', () => {
    const ca = E.managerFeeSuggest(house('1 A St, Fresno, CA 93701'));
    expect(ca).toMatchObject({ pct: 7.44, kind: 'state' });
    const tx = E.managerFeeSuggest(house('1 A St, Austin, TX'));
    expect(tx).toMatchObject({ pct: 8.49, kind: 'national', label: 'national average' });
    const mf = E.managerFeeSuggest(house('1 A St, Austin, TX', { kind: 'multi', units: 8 }));
    expect(mf).toMatchObject({ pct: 12.5, kind: 'estimate' });
    expect(mf.label).toMatch(/estimate: midpoint of the published 10-15%/);
    expect(mf.label).toMatch(/covers 2-4 units/);
    const co = E.managerFeeSuggest(E.newAsset('commercial', 'bankcom', { id: 'c1', addr: '5 B St, Tampa, FL' }));
    expect(co).toMatchObject({ pct: 8, kind: 'estimate' });
    const bz = E.managerFeeSuggest(E.newAsset('business', 'cashb', { id: 'b1', addr: 'Shop' }));
    expect(bz).toMatchObject({ pct: null, kind: 'none' });
  });
  it('setManagerFeeData swaps the data file', () => {
    const d = JSON.parse(fs.readFileSync('data/manager-fees.json', 'utf8'));
    d.types.home.byState.TX = { pct: 9.5, source: 'x' };
    expect(E.managerFeeSuggest(house('1 A St, Austin, TX'), d)).toMatchObject({ pct: 9.5, kind: 'state' });
  });
  it('embedded data is in sync with data/manager-fees.json', () => {
    expect(fs.readFileSync(emb.out, 'utf8')).toBe(emb.build());
  });
});
describe('MF1 engine: business manager pay', () => {
  const biz = (id, rev, pct) =>
    E.normalize({ houses: [E.newAsset('business', 'cashb', { id, revenue: rev, rent: rev * 0.2, managerPct: pct })], g: {} }).houses[0];
  it('legacy flat pay is unchanged while managerPct is null', () => {
    const hs = [biz('a', 100000, null), biz('b', 50000, null), biz('c', 80000, null)];
    expect(hs.every((h) => h.managerPct === null)).toBe(true);
    expect(E.bizManagerPay({ operating: 1, gmMonthly: 8000 }, hs, 1)).toBe(16000);
  });
  it('a typed percent is that % of the asset revenue; others stay flat', () => {
    const hs = [biz('a', 100000, null), biz('b', 50000, 10), biz('c', 80000, null)];
    expect(E.bizManagerPay({ operating: 1, gmMonthly: 8000 }, hs, 1)).toBeCloseTo(5000 + 8000, 6);
    expect(E.bizManagerPay({ operating: 0, gmMonthly: 8000 }, hs, 2)).toBeCloseTo((8000 + 5000 + 8000) * 2, 6);
  });
  it('default plan: no asset has a chosen manager percent (plan figures unchanged)', () => {
    const S = E.seedPlan ? E.seedPlan() : E.seed();
    expect(S.houses.every((h) => h.managerPct == null && h.mgmtPct == null)).toBe(true);
    expect(E.managerFeePrompts(S).length).toBe(S.houses.length);
  });
});
