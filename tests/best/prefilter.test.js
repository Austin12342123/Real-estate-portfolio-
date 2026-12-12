/* BA6 + BA7 engine: prefilter property test (prefiltered scan == full scan on the buyable ranks), sliced scan, 800-entry synthetic perf test, state fingerprint, region/loan filters.
   The synthetic catalog is generated here and removed again after each test (nothing is shipped). Run: npx vitest run tests/best */
import { describe, it, expect, afterEach } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
E.bestGenEnable(false); /* BA5: this file tests the scan mechanics on the hand-curated pool it was written for; the generated catalog is tested in ba5-gen.test.js */
const REGIONS = ['Midwest', 'Sun Belt', 'Northeast', 'West Coast', 'Mountain'];
/* deterministic generator: scales the real entries' price / rent so many entries are poor buys, too big, or fine */
function synth(n, withRegion) {
  const base = E.BEST_CATALOG.filter((x) => !x.id.startsWith('bc-syn-')).slice(0, 12), out = [];
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < n; i++) {
    const b = base[i % base.length], k = 0.2 + rnd() * 6, j = 0.55 + rnd() * 0.9;
    const f = Object.assign({}, b.f, { price: Math.round((b.f.price * k) / 1000) * 1000, rent: Math.round(b.f.rent * k * j) });
    ['tax', 'ins', 'capex', 'arv', 'hoa'].forEach((q) => { if (f[q]) f[q] = Math.round(f[q] * k); });
    const e = Object.assign({}, b, { id: 'bc-syn-' + i, name: b.name + ' ' + i, f });
    if (withRegion && i % 7 !== 0) e.region = REGIONS[i % REGIONS.length];
    out.push(e);
  }
  return out;
}
let added = 0;
const addSynth = (n, wr) => { const s = synth(n, wr); E.BEST_CATALOG.push(...s); added += s.length; };
afterEach(() => { if (added) { E.BEST_CATALOG.splice(E.BEST_CATALOG.length - added, added); added = 0; } });
const seedPlan = () => E.seedPlan();
const smallPlan = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); return S; };
const poorPlan = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 3); S.p.cash = 8000; return S; };
const tinyPlan = () => { const S = E.seedPlan(); S.houses = []; S.p.cash = 20000; S.p.jobs = []; return S; };
const slim = (R) => R.list.map((r) => [r.id, r.rank, r.verdict, r.nwEnd, r.nwGain, r.cf, r.cash, r.month, r.why]);
describe('BA6 prefilter: the scan with cheap rejects first equals the full scan', () => {
  for (const [name, mk] of [['seed plan', seedPlan], ['2-house plan', smallPlan], ['low-cash plan', poorPlan], ['no-income tiny plan (exercises the cash ceiling)', tinyPlan]]) {
    it(name + ': buyable ranks, counts and rejected ids are identical; every prefiltered-out candidate is non-buyable in the full scan (real catalog + 40 synthetic)', () => {
      addSynth(40, true);
      const S = mk(), o = { limit: 9999, maxScan: 2000 };
      let pre = 0;
      for (const sort of E.BEST_SORTS) {
        const A = E.bestAvailable(S, Object.assign({ sort }, o)), B = E.bestAvailable(S, Object.assign({ sort, prefilter: false }, o));
        expect(slim(A)).toEqual(slim(B));
        expect(A.feasibleCount).toBe(B.feasibleCount);
        expect(A.rejected.map((r) => r.id).sort()).toEqual(B.rejected.map((r) => r.id).sort());
        expect(A.scanned).toBe(B.scanned);
      }
      /* the proof: every candidate the prefilter rejected has a not-buyable verdict when the planner runs on it */
      const sc = E.bestCandidates(S, o).list, base = E.bestBase(S);
      sc.forEach((c) => {
        const p = E.bestPre(S, c, base);
        if (p) { pre++; const full = E.bestEvaluate(S, c, base, false); expect(full.feasible, c.ex.id + ' was prefiltered (' + p.short + ') but the planner says ' + full.verdict).toBe(false); }
      });
      console.log(name + ': ' + pre + ' of ' + sc.length + ' prefiltered out without a plan run');
      expect(sc.length).toBeGreaterThan(50);
      if (name.indexOf('tiny') === 0) { expect(sc.filter((c) => E.bestPre(S, c, base) && /more than your plan ever holds/.test(E.bestPre(S, c, base).short)).length).toBeGreaterThan(0); }
    }, 240000);
  }
  it('the prefilter rejects something on the 2-house plan (it is not a no-op) and never runs the planner for it', () => {
    addSynth(40, true);
    const S = smallPlan(), sc = E.bestCandidates(S, { maxScan: 2000 }).list, base = E.bestBase(S);
    const n = sc.filter((c) => E.bestPre(S, c, base)).length;
    expect(n).toBeGreaterThan(5);
    const s = E.bestScan(S, { maxScan: 2000 });
    expect(s.progress().prefiltered).toBe(n);
    expect(s.progress().total).toBeLessThan(sc.length - n + 1);
  });
  it('default maxScan is 120 with the prefilter and 60 without it', () => {
    addSynth(100, false);
    expect(E.bestCandidates(smallPlan(), {}).list.length).toBe(Math.min(120, E.bestCandidates(smallPlan(), { maxScan: 2000 }).pool));
    expect(E.bestCandidates(smallPlan(), { prefilter: false }).list.length).toBe(60);
  });
});
describe('BA6 state fingerprint (the review finding: Finances / Settings changes must restart the scan)', () => {
  it('bestFp changes with Finances (S.p), Settings (S.g) and the assets, and not otherwise', () => {
    const S = smallPlan(), a = E.bestFp(S);
    expect(E.bestFp(smallPlan())).toBe(a);
    const p = smallPlan(); p.p.cash += 1000; expect(E.bestFp(p)).not.toBe(a);
    const g = smallPlan(); g.g.vac = (g.g.vac || 0) + 1; expect(E.bestFp(g)).not.toBe(a);
    const h = smallPlan(); h.houses[0].price += 1; expect(E.bestFp(h)).not.toBe(a);
  });
  it('a Finances change gives a fresh result (not the memo of the old state)', () => {
    const S = smallPlan(), a = E.bestAvailable(S, { limit: 50 });
    S.p.cash += 500000;
    const b = E.bestAvailable(S, { limit: 50 });
    expect(b.base.nw).not.toBe(a.base.nw);
  });
});
describe('BA6 sliced scan, performance and cancel (800-entry synthetic catalog)', () => {
  it('cold scan of 800 + 28 candidates finishes under the documented budget (45 s), every slice stays small, progress rises, result equals bestAvailable', () => {
    addSynth(800, true);
    const S = smallPlan(); S.p.cash += 3; /* cold */
    const o = { maxScan: 2000, limit: 20 };
    const t0 = Date.now(), s = E.bestScan(S, o);
    const first = s.progress();
    expect(first.scanned).toBeGreaterThanOrEqual(800);
    expect(first.prefiltered).toBeGreaterThan(100);
    let prev = -1, worst = 0, steps = 0;
    for (;;) {
      const a = Date.now(), p = s.step(40); worst = Math.max(worst, Date.now() - a); steps++;
      expect(p.done).toBeGreaterThanOrEqual(prev); prev = p.done;
      if (p.finished) break;
      expect(steps).toBeLessThan(100000);
    }
    const cold = Date.now() - t0;
    console.log('800-entry cold scan: ' + cold + ' ms, ' + steps + ' slices, worst slice ' + worst + ' ms, ' + first.prefiltered + ' prefiltered, ' + first.total + ' planned');
    expect(cold).toBeLessThan(45000);
    expect(worst).toBeLessThan(1500); /* a slice = the 40 ms budget + at most one candidate (25-60 ms) + the slowest single plan */
    const t1 = Date.now(), R = E.bestAvailable(S, o);
    expect(Date.now() - t1).toBeLessThan(2500); /* served from the memo */
    expect(R.scanned).toBe(first.scanned);
    expect(R.list.length).toBe(20);
  }, 120000);
  it('cancel stops the scan: further steps evaluate nothing, progress says cancelled, nothing throws', () => {
    addSynth(120, false);
    const S = smallPlan(); S.p.cash += 7;
    const s = E.bestScan(S, { maxScan: 2000 });
    const p1 = s.step(1);
    expect(p1.finished).toBe(false);
    s.cancel();
    const p2 = s.step(1000), p3 = s.step(1000);
    expect(p2.cancelled).toBe(true); expect(p2.finished).toBe(false);
    expect(p3.done).toBe(p2.done); expect(p2.done).toBe(p1.done);
  });
  it('a stepped scan can use an injected clock (deterministic slices)', () => {
    const S = smallPlan(); S.p.cash += 11; let t = 0;
    const s = E.bestScan(S, { now: () => (t += 100) }), p = s.step(40);
    expect(p.done).toBe(1); /* one candidate per slice when every clock read costs 100 ms */
  });
});
describe('BA7 region and loan filters, facets, absence handled', () => {
  it('facets list regions and loans present in the pool; regions are empty when no entry carries one', () => {
    const f0 = E.bestFacets();
    expect(f0.regions.every((r) => typeof r.id === 'string' && r.n > 0)).toBe(true);
    expect(f0.loans.length).toBeGreaterThan(3);
    f0.loans.forEach((l) => { expect(l.name.length).toBeGreaterThan(2); expect(l.n).toBeGreaterThan(0); });
    addSynth(35, true);
    const f1 = E.bestFacets();
    REGIONS.forEach((r) => expect(f1.regions.map((x) => x.id)).toContain(r));
  });
  it('region filter keeps only entries with that region; entries without a region never match it; no region filter keeps everything', () => {
    addSynth(35, true);
    const S = smallPlan(), o = { limit: 9999, maxScan: 2000, includeInfeasible: true };
    const all = E.bestAvailable(S, o), mw = E.bestAvailable(S, Object.assign({ region: 'Midwest' }, o));
    expect(mw.scanned).toBeGreaterThan(0); expect(mw.scanned).toBeLessThan(all.scanned);
    mw.list.forEach((r) => expect(r.ex.region).toBe('Midwest'));
    const two = E.bestAvailable(S, Object.assign({ regions: ['Midwest', 'Sun Belt'] }, o));
    expect(two.scanned).toBeGreaterThan(mw.scanned);
    expect(E.bestAvailable(S, Object.assign({ region: 'Nowhere' }, o)).list.length).toBe(0);
    expect(E.bestAvailable(S, Object.assign({ region: 'Nowhere' }, o)).none).toMatch(/No example matches these filters/);
  });
  it('loan filter keeps only that loan; combined with type and region; prefiltered result still equals the full scan', () => {
    addSynth(35, true);
    const S = smallPlan(), o = { limit: 9999, maxScan: 2000, loanId: 'dscr', types: ['house', 'multi'], region: 'Sun Belt' };
    const A = E.bestAvailable(S, o), B = E.bestAvailable(S, Object.assign({ prefilter: false }, o));
    A.list.forEach((r) => { expect(r.ex.loanId).toBe('dscr'); expect(r.ex.region).toBe('Sun Belt'); });
    expect(slim(A)).toEqual(slim(B));
  });
  it('entries with no region, beds, baths or sqft still rank and build (all optional display fields)', () => {
    const r = E.bestAvailable(smallPlan(), { limit: 50 });
    expect(r.list.length).toBeGreaterThan(3);
    r.list.forEach((x) => expect(x.why).not.toMatch(/undefined|NaN/));
  });
});
