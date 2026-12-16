/* BA0 Best available (engine): E.bestAvailable ranks the example catalog for the user's plan.
   Run: npx vitest run tests/best */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
E.bestGenEnable(false); /* BA5: this file tests the scan mechanics on the hand-curated pool it was written for; the generated catalog is tested in ba5-gen.test.js */
const small = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); return S; };
const KEY = { networth: (r) => r.nwEnd, cashflow: (r) => r.cf, coc: (r) => (r.coc == null ? -Infinity : r.coc), dscr: (r) => (r.dscr == null ? Infinity : r.dscr), cash: (r) => -r.cash, soonest: (r) => (isFinite(r.month) ? -r.month : -Infinity) };
describe('BA0 engine: bestAvailable', () => {
  it('is exported with the catalog and sorts', () => {
    expect(typeof E.bestAvailable).toBe('function');
    expect(E.BEST_CATALOG.length).toBeGreaterThanOrEqual(12);
    expect(E.BEST_SORTS).toEqual(['networth', 'cashflow', 'coc', 'dscr', 'cash', 'soonest']); /* BA12 added 'soonest' (Soonest bought) */
  });
  it('never mutates the state and is deterministic', () => {
    const S = small(), before = JSON.stringify(S);
    const a = E.bestAvailable(S, { limit: 50 }), b = E.bestAvailable(S, { limit: 50 });
    expect(JSON.stringify(S)).toBe(before);
    expect(JSON.stringify(a.list.map((r) => [r.id, r.nwEnd, r.why]))).toBe(JSON.stringify(b.list.map((r) => [r.id, r.nwEnd, r.why])));
  });
  it('ranks by plan-end net worth by default, highest first, ranks 1..n', () => {
    const r = E.bestAvailable(small(), { limit: 50 });
    expect(r.sort).toBe('networth');
    expect(r.list.length).toBeGreaterThan(3);
    r.list.forEach((x, i) => { expect(x.rank).toBe(i + 1); if (i) expect(x.nwEnd).toBeLessThanOrEqual(r.list[i - 1].nwEnd + 1e-6); });
  });
  it('every sort chip orders its own key and is stable across calls', () => {
    const S = small();
    E.BEST_SORTS.forEach((s) => {
      const r = E.bestAvailable(S, { sort: s, limit: 50 }), r2 = E.bestAvailable(S, { sort: s, limit: 50 });
      expect(r.list.map((x) => x.id)).toEqual(r2.list.map((x) => x.id));
      r.list.forEach((x, i) => { if (i) expect(KEY[s](x) <= KEY[s](r.list[i - 1])).toBe(true); });
    });
  });
  it('an asset the plan cannot buy never ranks above one it can', () => {
    for (const s of E.BEST_SORTS) {
      const r = E.bestAvailable(small(), { sort: s, limit: 9999, maxScan: 2000, includeInfeasible: true });
      expect(r.list.some((x) => !x.feasible)).toBe(true);
      const firstBad = r.list.findIndex((x) => !x.feasible);
      expect(firstBad).toBeGreaterThan(0);
      r.list.slice(firstBad).forEach((x) => expect(x.feasible).toBe(false));
    }
    const only = E.bestAvailable(small(), { limit: 50 });
    only.list.forEach((x) => expect(x.feasible).toBe(true));
    expect(only.rejected.length).toBeGreaterThan(0);
  });
  it('each result equals a direct plan of the same addition (net worth, buy month, cash flow, verdict)', () => {
    const S = small(), r = E.bestAvailable(S, { limit: 6 });
    r.list.forEach((x) => {
      const h = E.bestAsset(x.ex, 'ba-' + x.id), S2 = Object.assign({}, S, { houses: S.houses.concat([h]) });
      const pl = E.planR(S2), m = E.exampleMetrics(S, x.ex);
      expect(x.nwEnd).toBeCloseTo(pl.horizon.nw, 4);
      expect(x.month).toBe(pl.purchase[h.id]);
      expect(x.cf).toBeCloseTo(m.cf, 6);
      expect(x.cash).toBeCloseTo(m.cash, 6);
      const v = E.feasible(S2, pl.raw).assets[h.id].verdict;
      expect(x.verdict).toBe(v === 'yes' ? 'ok' : v);
      expect(x.nwGain).toBeCloseTo(pl.horizon.nw - E.planR(S).horizon.nw, 4);
    });
  });
  it('added asset is the LAST planned asset (the same append the Add screen does) and the result matches the plan', () => {
    const S = small(), top = E.bestAvailable(S, { limit: 1 }).list[0];
    const h = E.bestAsset(top.ex); E.register(S, h); S.houses.push(h);
    const planned = S.houses.filter((q) => q.status !== 'owned');
    expect(planned[planned.length - 1].id).toBe(h.id);
    expect(E.planR(S).purchase[h.id]).toBe(top.month);
    expect(E.planR(S).horizon.nw).toBeCloseTo(top.nwEnd, 4);
  });
  it('type and price filters, limit, scan cap', () => {
    const S = small();
    expect(E.bestAvailable(S, { types: ['business'], limit: 50 }).list.every((x) => x.cat === 'business')).toBe(true);
    const mid = E.bestAvailable(S, { minPrice: 250000, maxPrice: 1000000, limit: 50 });
    mid.list.forEach((x) => { expect(x.price).toBeGreaterThanOrEqual(250000); expect(x.price).toBeLessThanOrEqual(1000000); });
    expect(E.bestAvailable(S, { limit: 3 }).list.length).toBe(3);
    const cap = E.bestAvailable(S, { maxScan: 5 });
    expect(cap.scanned).toBe(5); expect(cap.capped).toBe(true); expect(cap.pool).toBeGreaterThan(5);
  });
  it('empty states say why in plain words', () => {
    const S = small();
    const none = E.bestAvailable(S, { minPrice: 9e9 });
    expect(none.list.length).toBe(0); expect(none.none).toMatch(/No example matches/);
    const poor = small(); poor.p.cash = 0; poor.p.jobs = []; poor.houses = [];
    const r = E.bestAvailable(poor, { limit: 5 });
    if (!r.list.length) expect(r.none).toMatch(/None of the \d+ examples/);
  });
  it('the why line is one plain sentence with money, no NaN/undefined', () => {
    E.BEST_SORTS.forEach((s) => E.bestAvailable(small(), { sort: s, limit: 50, includeInfeasible: true }).list.forEach((x) => {
      expect(x.why.length).toBeGreaterThan(20); expect(x.why).not.toMatch(/NaN|undefined|Infinity|null/); expect(x.why).toMatch(/\$|never|after/i);
    }));
  });
  it('the 16 shipped examples stay 4 per category (the catalog is separate) and catalog entries are well formed', () => {
    expect(E.EXAMPLES.length).toBe(16);
    ['house', 'multi', 'commercial', 'business'].forEach((c) => expect(E.examplesFor(c === 'multi' ? 'house' : c, c === 'multi').length).toBe(4));
    const ids = new Set(E.EXAMPLES.map((x) => x.id));
    E.BEST_CATALOG.forEach((x) => {
      expect(x.id).toMatch(/^bc-[a-z0-9-]+$/); expect(ids.has(x.id)).toBe(false); ids.add(x.id);
      expect(['house', 'multi', 'commercial', 'business']).toContain(x.cat);
      expect(x.prov.real).toBe(false); expect(x.prov.date).toMatch(/^\d{4}-\d\d-\d\d$/); expect(['curated', 'scanned', 'generated']).toContain(x.prov.kind); expect(x.prov.source.length).toBeGreaterThan(10);
      expect(E.loanById(x.loanId)).toBeTruthy();
      const m = E.exampleMetrics(E.seedPlan(), x);
      [m.price, m.cash, m.cf, m.rent].forEach((v) => expect(Number.isFinite(v)).toBe(true));
      expect(x.note).toMatch(/typical, not a quote/i);
    });
  });
  it('is fast enough: a full default scan on a small plan takes under 15 s (cold) and a re-sort under 1 s (memo)', () => {
    const S = small(); S.p.cash += 1; /* new fingerprint = cold */
    let t = Date.now(); E.bestAvailable(S, {}); const cold = Date.now() - t;
    t = Date.now(); E.bestAvailable(S, { sort: 'cash' }); const warm = Date.now() - t;
    expect(cold).toBeLessThan(15000); expect(warm).toBeLessThan(1000);
  });
});
