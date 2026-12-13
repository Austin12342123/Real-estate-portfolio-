/* BA5: the generated catalog. Austin: "You should create enough asset examples for each category so then the user can select any group of features and at least 10 assets should be available."
   Every filter combination the Best available page can make (Type x Price x Region x Loan, each with 'Any') must match >= 10 examples, counted over examples that MATCH the filters (affordability aside: the page shows the
   ones the plan cannot afford in their own section, see ba5.e2e.js). Run: npx vitest run tests/best/ba5-gen.test.js */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const GEN = E.bestGenAll(), HAND = E.BEST_CATALOG, ALL = E.EXAMPLES.concat(HAND, GEN);
const TYPES = [['all', null], ['house', ['house']], ['multi', ['multi']], ['commercial', ['commercial']], ['business', ['business']]];
const PRICES = [['any', 0, 0], ['lo', 0, 250000], ['mid', 250000, 1000000], ['hi', 1000000, 0]]; /* exactly the page's bands (src/app/89-best.js BEST_PRICE) */
const match = (x, t, p, region, loan) => (!t || t.indexOf(x.cat) >= 0) && x.f.price >= p[1] && x.f.price <= (p[2] || Infinity) && (!region || x.region === region) && (!loan || x.loanId === loan);
describe('BA5 generated catalog: every selectable filter combination has >= 10 examples', () => {
  it('enumerates every combination the page can make (Type x Price x Region x Loan, Any for each) and every one matches >= 10', () => {
    let combos = 0, min = Infinity, worst = '';
    for (const [tn, t] of TYPES) for (const p of PRICES) {
      const F = E.bestFacets({ types: t, minPrice: p[1], maxPrice: p[2] });
      expect(F.regions.length, tn + '/' + p[0] + ' offers regions').toBeGreaterThanOrEqual(25);
      expect(F.loans.length, tn + '/' + p[0] + ' offers loans').toBeGreaterThan(0);
      for (const region of [null].concat(F.regions.map((r) => r.id))) for (const loan of [null].concat(F.loans.map((l) => l.id))) {
        const n = ALL.reduce((a, x) => a + (match(x, t, p, region, loan) ? 1 : 0), 0);
        combos++;
        if (n < min) { min = n; worst = [tn, p[0], region, loan].join('/'); }
        if (n < 10) throw new Error('only ' + n + ' for ' + [tn, p[0], region, loan].join('/'));
      }
    }
    expect(combos).toBeGreaterThan(4000);
    console.log('BA5 combinations checked: ' + combos + ', minimum matches ' + min + ' at ' + worst);
    expect(min).toBeGreaterThanOrEqual(10);
  });
  it('the facets are exactly what is valid: every offered option has >= 10 matches, and every loan present with >= 10 matches is offered', () => {
    for (const [tn, t] of TYPES) for (const p of PRICES) {
      const F = E.bestFacets({ types: t, minPrice: p[1], maxPrice: p[2] }), ln = {};
      ALL.forEach((x) => { if (match(x, t, p, null, null)) ln[x.loanId] = (ln[x.loanId] || 0) + 1; });
      F.loans.forEach((l) => { expect(l.n).toBe(ln[l.id]); expect(l.n).toBeGreaterThanOrEqual(10); });
      Object.keys(ln).filter((k) => ln[k] >= 10).forEach((k) => expect(F.loans.map((l) => l.id), tn + '/' + p[0]).toContain(k));
    }
  });
  it('the loan list follows the Type: no SBA loan on a home, no house loan on a business, CMBS only over $1M', () => {
    const ids = (t, p) => E.bestFacets({ types: t, minPrice: p[1], maxPrice: p[2] }).loans.map((l) => l.id);
    expect(ids(['house'], PRICES[0]).sort()).toEqual(['cashh', 'conv30', 'dscr', 'fha', 'sellerh']);
    expect(ids(['business'], PRICES[0]).sort()).toEqual(['bankbiz', 'sba7a', 'sellerb']);
    expect(ids(['commercial'], PRICES[0]).sort()).toEqual(['bridge', 'comm25', 'sba504', 'sellerc']);
    expect(ids(['multi'], PRICES[1])).not.toContain('mfCmbs');
    expect(ids(['multi'], PRICES[3])).toContain('mfCmbs');
    expect(ids(['house'], PRICES[3])).not.toContain('fha');
  });
  it('the page filter functions agree with an independent oracle (own filter over the raw example + catalog + generated pool) on 300 random combinations, capped ones included, and Austin\'s combination has >= 10', () => {
    const S = E.seedPlan();
    let seed = 7; const rnd = (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    let capped = 0, full = 0;
    for (let i = 0; i < 300; i++) {
      const [tn, t] = TYPES[rnd(5)], p = PRICES[rnd(4)], F = E.bestFacets({ types: t, minPrice: p[1], maxPrice: p[2] });
      const region = rnd(3) ? F.regions[rnd(F.regions.length)].id : null, loan = rnd(2) ? F.loans[rnd(F.loans.length)].id : null, label = [tn, p[0], region, loan].join('/');
      /* the oracle: its own filter on type / price / region / loan straight from the raw pool (not E.bestCandidates) */
      const oracle = ALL.filter((x) => (!t || t.indexOf(x.cat) >= 0) && x.f.price >= p[1] && (p[2] ? x.f.price <= p[2] : true) && (!region || x.region === region) && (!loan || x.loanId === loan)).map((x) => x.id);
      const oset = new Set(oracle);
      const big = E.bestCandidates(S, { maxScan: 1e9, types: t, minPrice: p[1], maxPrice: p[2], region, loanId: loan });
      expect(big.pool, label).toBe(oracle.length);
      if (oracle.length <= 2000) { /* maxScan is huge (engine hard cap 2000): nothing is dropped, so the result set is exactly the oracle set */
        expect(big.capped, label).toBe(false);
        expect(big.list.map((c) => c.ex.id).sort(), label).toEqual(oracle.slice().sort()); full++;
      }
      const cap = 10 + rnd(41), c = E.bestCandidates(S, { maxScan: cap, types: t, minPrice: p[1], maxPrice: p[2], region, loanId: loan }), ids = c.list.map((x) => x.ex.id);
      expect(c.pool, label + ' cap ' + cap).toBe(oracle.length);
      expect(ids.length, label + ' cap ' + cap).toBe(Math.min(cap, oracle.length));
      expect(c.capped, label).toBe(oracle.length > cap); if (c.capped) capped++;
      expect(new Set(ids).size, label + ' no duplicates').toBe(ids.length);
      ids.forEach((id) => expect(oset.has(id), label + ' ' + id + ' is in the oracle set').toBe(true));
    }
    expect(capped).toBeGreaterThanOrEqual(50); expect(full).toBeGreaterThanOrEqual(50);
    const a = E.bestCandidates(S, { types: ['house'], maxPrice: 250000, region: 'Atlanta GA' });
    expect(a.pool).toBeGreaterThanOrEqual(10);
  });
});
describe('BA5 generated catalog: data rules', () => {
  it('ids unique and stable-looking, names unique, no two entries share (type, price, rent, loan, region)', () => {
    expect(GEN.length).toBeGreaterThanOrEqual(15000);
    const ids = new Set(), names = new Set(), tup = new Set();
    ALL.forEach((x) => {
      expect(ids.has(x.id), 'id ' + x.id).toBe(false); ids.add(x.id);
      expect(names.has(x.name), 'name ' + x.name).toBe(false); names.add(x.name);
      const k = [x.type, x.f.price, x.f.rent, x.loanId, x.region].join('|');
      expect(tup.has(k), 'tuple ' + k).toBe(false); tup.add(k);
    });
    GEN.forEach((x) => expect(x.id).toMatch(/^bc-gen-(house|multi|commercial|business)-[a-z0-9-]+-(lo|mid|hi)-[A-Za-z0-9]+-\d\d$/));
  });
  it('all real:false, kind generated, with the generated-from-benchmarks provenance, no apostrophes, typical-not-a-quote note, region set', () => {
    GEN.forEach((x) => {
      expect(x.prov).toEqual({ kind: 'generated', source: 'generated typical example from regional benchmark factors; not a listing; no page read', date: '2026-12-12', real: false });
      expect(x.note).toMatch(/Typical, not a quote\.$/);
      expect(/'/.test(x.name + x.note)).toBe(false);
      expect(x.region).toBeTruthy(); expect(x.best).toBe(true); expect(x.tier).toBe(0);
    });
  });
  it('hand-curated regions now use one spelling (City ST) so a region means the same in every category', () => {
    const regs = new Set(E.BEST_GEN_REGIONS.map((r) => r[0]));
    HAND.filter((x) => x.region).forEach((x) => expect(regs.has(x.region), x.id + ' ' + x.region).toBe(true));
    expect(E.bestFacets().regions.length).toBe(25);
  });
  it('hands-off businesses: manager percent equals the size rule (within 0.15), and stays under the owner earnings; owner-operated have none', () => {
    const biz = GEN.filter((x) => x.cat === 'business'), hs = biz.filter((x) => x.f.mgmtSrc === 'size');
    expect(hs.length).toBeGreaterThan(100);
    hs.forEach((x) => { expect(Math.abs(x.f.managerPct - E.managerFeeSizePct(x.f.revenue)), x.id).toBeLessThanOrEqual(0.15); expect(x.handsOff).toBe(true); expect((x.f.managerPct / 100) * x.f.revenue).toBeLessThan(x.f.rent); });
    biz.filter((x) => !x.handsOff).forEach((x) => expect(x.f.managerPct).toBeUndefined());
  });
  it('numbers build through the Add path and are plausible (one in every 20 entries, plus the first of every cell)', () => {
    const S = E.seedPlan(), seen = new Set();
    GEN.forEach((x, i) => {
      const cell = x.id.replace(/-\d\d$/, '');
      if (i % 20 && seen.has(cell)) return;
      seen.add(cell);
      const m = E.exampleMetrics(S, x), h = E.bestAsset(x);
      ['price', 'rent', 'cash', 'down', 'closing', 'cf', 'noi', 'pay', 'loan', 'cap'].forEach((k) => expect(Number.isFinite(m[k]), x.id + ' ' + k).toBe(true));
      expect(h.price).toBeGreaterThan(0); expect(m.cash).toBeGreaterThan(0);
      if (x.cat === 'house' || x.cat === 'multi') { expect(m.rent / m.price).toBeGreaterThan(0.003); expect(m.rent / m.price).toBeLessThan(0.02); }
      if (x.cat === 'multi') { expect(x.units).toBeGreaterThanOrEqual(2); expect(m.units).toBe(x.units); expect(E.mfFit(E.loanById(x.loanId), x.units, !!x.pack).ok, x.id + ' loan fits ' + x.units).toBe(true); }
      if (x.cat === 'commercial') { expect(Math.abs(m.cap - x.capTarget), x.id).toBeLessThan(0.25); expect(m.cap).toBeGreaterThan(4.5); expect(m.cap).toBeLessThan(11); if (x.loanId === 'sba504') expect(x.name + x.note).toMatch(/owner|operate/i); }
      if (x.cat === 'business') { expect(m.mult).toBeGreaterThanOrEqual(x.multRange[0]); expect(m.mult).toBeLessThanOrEqual(x.multRange[1]); if (x.loanId === 'sba7a') expect(m.loan).toBeLessThanOrEqual(5e6); }
      ['beds', 'baths', 'sqft', 'yearBuilt'].forEach((k) => { if (x[k] != null) expect(Number.isFinite(x[k]) && x[k] > 0).toBe(true); });
    });
  });
  it('prices sit strictly inside their band (never on the $250K / $1M boundary) and the id band matches', () => {
    GEN.forEach((x) => { const b = x.id.split('-').slice(-3)[0]; expect(b === 'lo' ? x.f.price < 250000 : b === 'mid' ? x.f.price > 250000 && x.f.price < 1000000 : x.f.price > 1000000, x.id).toBe(true); });
  });
  it('is deterministic: a second engine load makes the same ids, names and numbers', () => {
    const p = require.resolve('../../prototype/v4/engine.js');
    delete require.cache[p];
    const E2 = require(p), a = E2.bestGenAll();
    expect(a.length).toBe(GEN.length);
    for (let i = 0; i < a.length; i += 37) expect(JSON.stringify([a[i].id, a[i].name, a[i].f])).toBe(JSON.stringify([GEN[i].id, GEN[i].name, GEN[i].f]));
  });
});
describe('BA5 the scan stays bounded and fast with the big catalog', () => {
  const S = E.seedPlan();
  it('the unfiltered default scan evaluates at most 120 candidates of a pool of 15,000+, flagged capped', () => {
    const c = E.bestCandidates(S, {});
    expect(c.list.length).toBe(120); expect(c.capped).toBe(true); expect(c.pool).toBeGreaterThan(15000);
  });
  it('a combination under the cap is scanned in full (identical to before: no proxy cut), a capped one keeps the best by proxy', () => {
    const o = { types: ['house'], maxPrice: 250000, region: 'Atlanta GA' }, c = E.bestCandidates(S, o);
    expect(c.capped).toBe(false); expect(c.list.length).toBe(c.pool);
    const big = E.bestCandidates(S, { types: ['commercial'] });
    expect(big.capped).toBe(true); expect(big.list.length).toBe(120);
  });
  const budget = (name, o, maxMs) => it(name + ': filtered scan finishes within ' + maxMs + ' ms on the seed plan, slices stay small', () => {
    const t0 = Date.now(), sc = E.bestScan(S, o); let worst = 0;
    for (;;) { const a = Date.now(), p = sc.step(40); worst = Math.max(worst, Date.now() - a); if (p.finished) break; }
    const dt = Date.now() - t0, R = E.bestAvailable(S, Object.assign({ includeInfeasible: true, limit: 10 }, o));
    console.log('BA5 timing ' + name + ': ' + dt + ' ms, worst slice ' + worst + ' ms, scanned ' + R.scanned + ' of ' + R.pool);
    expect(dt).toBeLessThan(maxMs); expect(worst).toBeLessThan(400); expect(R.list.length).toBeGreaterThanOrEqual(10);
  }, 120000);
  budget('Homes, Under $250K, Atlanta GA, any loan', { types: ['house'], maxPrice: 250000, region: 'Atlanta GA' }, 20000);
  budget('Multi-family, Denver CO', { types: ['multi'], region: 'Denver CO' }, 30000);
  budget('Business, Over $1M', { types: ['business'], minPrice: 1000000 }, 30000);
  budget('unfiltered default', {}, 45000);
  it('the Unaffordable path: a plan with almost no cash still gets >= 10 matching examples (includeInfeasible), affordable ones first', () => {
    const P = E.seedPlan(); P.houses = P.houses.slice(0, 1); P.p.cash = 2000;
    const o = { types: ['house'], maxPrice: 250000, region: 'Atlanta GA', includeInfeasible: true, limit: 10 };
    const R = E.bestAvailable(P, o);
    expect(R.list.length).toBe(10);
    const f = R.list.map((r) => r.feasible); expect(f).toEqual(f.slice().sort((a, b) => (b ? 1 : 0) - (a ? 1 : 0)));
    R.list.filter((r) => !r.feasible).forEach((r) => expect(r.why.length).toBeGreaterThan(20));
  }, 60000);
});
