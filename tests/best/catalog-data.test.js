/* BA1 + BA2: the homes and multi-family catalog data (src/engine/91b-best-homes.js, 91c-best-multi.js).
   Run: npx vitest run tests/best */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const CAT = E.BEST_CATALOG;
const all = (c) => E.EXAMPLES.filter((x) => x.cat === c).concat(CAT.filter((x) => x.cat === c));
const mine = CAT.filter((x) => /^bc-(house|multi)-/.test(x.id) && x.region);
const band = (p) => (p < 120000 ? 'starter' : p < 250000 ? 'mid' : p < 500000 ? 'upper' : 'high');
describe('BA1/BA2 catalog data', () => {
  it('has at least 50 house and 50 multi-family candidates (examples + catalog)', () => {
    expect(all('house').length).toBeGreaterThanOrEqual(50);
    expect(all('multi').length).toBeGreaterThanOrEqual(50);
  });
  it('ids are unique, bc- prefixed, never colliding with the examples', () => {
    const ids = E.EXAMPLES.concat(CAT).map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    CAT.forEach((x) => expect(x.id).toMatch(/^bc-[a-z0-9-]+$/));
  });
  it('every new entry is real:false, has provenance, a typical-not-a-quote note, and no apostrophes', () => {
    expect(mine.length).toBeGreaterThanOrEqual(90);
    mine.forEach((x) => {
      expect(x.prov.real).toBe(false);
      expect(['curated', 'scanned']).toContain(x.prov.kind);
      expect(x.prov.source.length).toBeGreaterThan(20);
      expect(x.prov.date).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(x.note).toMatch(/typical, not a quote/i);
      expect(x.name.length).toBeLessThanOrEqual(48);
      expect(/'/.test(x.name + x.note + x.prov.source)).toBe(false);
    });
  });
  it('every new entry builds through the Add path with finite, plausible numbers', () => {
    const S = E.seedPlan();
    mine.forEach((x) => {
      const m = E.exampleMetrics(S, x), h = E.bestAsset(x);
      ['price', 'rent', 'cash', 'down', 'closing', 'cf', 'noi', 'pay', 'loan'].forEach((k) => expect(Number.isFinite(m[k]), x.id + ' ' + k).toBe(true));
      expect(h.price).toBeGreaterThan(0);
      expect(m.rent).toBeGreaterThan(0);
      const ratio = m.rent / m.price;
      expect(ratio, x.id + ' rent/price').toBeGreaterThan(0.003);
      expect(ratio, x.id + ' rent/price').toBeLessThan(0.02);
      expect(m.cash).toBeGreaterThanOrEqual(0);
      if (x.cat === 'multi') { expect(x.units).toBeGreaterThanOrEqual(2); expect(m.units).toBe(x.units); }
      ['beds', 'baths', 'sqft', 'yearBuilt'].forEach((k) => { if (x[k] != null) expect(Number.isFinite(x[k]) && x[k] > 0).toBe(true); });
      expect(E.planR(Object.assign({}, S, { houses: S.houses.concat([h]) })).horizon.nw).toSatisfy(Number.isFinite);
    });
  });
  it('is spread over regions, price bands and loan types in each category', () => {
    ['house', 'multi'].forEach((c) => {
      const xs = all(c);
      expect(new Set(xs.map((x) => x.region).filter(Boolean)).size).toBeGreaterThanOrEqual(10);
      expect(new Set(xs.map((x) => band(x.f.price))).size).toBeGreaterThanOrEqual(c === 'house' ? 4 : 3);
      expect(new Set(xs.map((x) => x.loanId)).size).toBeGreaterThanOrEqual(3);
    });
  });
  it('every new loan id is a loan the Add screen accepts for its category', () => {
    mine.forEach((x) => {
      const list = x.cat === 'multi' ? E.MFLOANS : E.LOANS;
      expect(list.some((l) => l.id === x.loanId && (x.cat === 'multi' || l.types.indexOf('house') >= 0)), x.id).toBe(true);
    });
  });
});
