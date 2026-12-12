/* BA8: hands-off manager percent matches the size rule, display names are unique, incremental scan snapshots.
   Run: npx vitest run tests/best/ba8.test.js */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
E.bestGenEnable(false); /* BA5: this file tests the scan mechanics on the hand-curated pool it was written for; the generated catalog is tested in ba5-gen.test.js */
const ALL = E.EXAMPLES.concat(E.BEST_CATALOG);
describe('BA8 catalog data', () => {
  it('every hands-off (size rule) business manager percent is within 0.15 of E.managerFeeSizePct(revenue)', () => {
    const hs = E.BEST_CATALOG.filter((x) => x.f.mgmtSrc === 'size' || x.handsOff);
    expect(hs.length).toBeGreaterThanOrEqual(20);
    hs.forEach((x) => expect(Math.abs(x.f.managerPct - E.managerFeeSizePct(x.f.revenue)), x.id).toBeLessThanOrEqual(0.15));
  });
  it('display names are unique across examples and catalog', () => {
    const seen = {};
    ALL.forEach((x) => { (seen[x.name] = seen[x.name] || []).push(x.id); });
    expect(Object.entries(seen).filter((a) => a[1].length > 1)).toEqual([]);
  });
});
const slim = (R) => R.list.map((r) => [r.id, r.rank, r.verdict, r.nwEnd, r.cf, r.cash, r.month, r.why]);
describe('BA8 incremental scan', () => {
  const plans = [['seed plan', () => E.seedPlan()], ['low-cash plan', () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 3); S.p.cash = 8000; return S; }]];
  for (const [name, mk] of plans) {
    it(name + ': partial() grows, ranks only what was checked, and the finished partial equals bestAvailable (any order, any sort)', () => {
      const S = mk();
      for (const sort of ['networth', 'cashflow', 'coc', 'dscr', 'cash']) {
        const o = { sort, limit: 10, types: ['house'] };
        const full = E.bestAvailable(S, Object.assign({ prefilter: false }, o, { maxScan: 2000 }));
        const sc = E.bestScan(S, o);
        let prev = -1, steps = 0;
        const p0 = sc.partial();
        expect(p0.feasibleCount).toBeGreaterThanOrEqual(0);
        while (!sc.progress().finished && steps < 400) {
          const pr = sc.step(15); steps++;
          expect(pr.checked).toBeGreaterThanOrEqual(prev); prev = pr.checked;
          const P = sc.partial();
          expect(P.feasibleCount + P.rejected.length).toBeLessThanOrEqual(pr.checked + 0 + (pr.scanned - pr.total));
          P.list.forEach((r) => expect(r.feasible).toBe(true));
        }
        const fin = sc.partial(), done = E.bestAvailable(S, o);
        expect(slim(fin)).toEqual(slim(done));
        expect(fin.feasibleCount).toBe(done.feasibleCount);
        expect(sc.progress().checked).toBe(sc.progress().scanned);
        /* the same candidates scanned in catalog order give the same finished ranking */
        const sc2 = E.bestScan(S, Object.assign({ order: false }, o)); while (!sc2.step(1000).finished);
        expect(slim(sc2.partial())).toEqual(slim(done));
        /* and it agrees with the full scan on the buyable ranks */
        expect(slim(done)).toEqual(slim(E.bestAvailable(S, Object.assign({}, o, { prefilter: false, maxScan: 2000 }))));
        expect(full.feasibleCount).toBe(done.feasibleCount);
      }
    });
  }
});
