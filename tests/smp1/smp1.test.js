/* SMP1 (Austin): every sample portfolio the app can load includes the user's REAL (owned) assets, each at its proper place in the sample's buy order.
   Derived at view/load time; the user's own portfolio is never modified. With no real assets every sample is byte-identical to before (golden hashes taken from the unmodified engine at a8f7e3e).
   Run: npx vitest run tests/smp1 */
import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import fx from '../fixtures/money.js';
const { E } = fx;
const SEEDS = { reset: E.seed, stretch: E.seedStretch, big: E.seedBig, stradella: E.seedStradella, plan: E.seedPlan };
const GOLD = { reset: ['6e1b08bd72f24152', '05d2c9c5ac3785f4', '88606c50b46a7a3b', 14], stretch: ['8f6586a2f450d5b6', 'e71365da9b9bf1da', '5075a5d62bcdf2d0', 20], big: ['e15106ab2137fc4d', '8de2301112108803', '1134db5aa0fbc167', 20], stradella: ['b2f4abf9b301ca89', '3a44316c09efcd05', '571f4a7cb585cb89', 20], plan: ['5b72cf7782743be0', '8ce3f50ec6642468', '8c5365b45418c6c4', 36] };
const hash = (o) => crypto.createHash('sha256').update(JSON.stringify(o, (k, v) => (typeof v === 'function' ? undefined : k === 'created' ? undefined : v))).digest('hex').slice(0, 16);
const loaded = (f) => { const s = f(); if (s.orderV !== 2) E.orderByBuy(s); return s; }; /* what the app does when it loads a sample (fixOrder) */
const real = (o) => E.newHouse(Object.assign({ id: 'realhome', addr: '12 Real St', status: 'owned', type: 'house', price: 150000, dp: 20, rate: 6.5, loanId: 'custom', rent: 1500, tax: 150, ins: 80, paid: 20 }, o));
const mine = (houses, extra) => Object.assign({ g: E.GDEF, p: E.samplePersonal(), houses }, extra || {});
describe('SMP1: with no real assets every sample is unchanged (no number moves)', () => {
  for (const k of Object.keys(SEEDS)) {
    it(k + ': seed, purchase months and trust match the golden hashes from the old engine', () => {
      const S = SEEDS[k](), pl = E.plan(S);
      expect([hash(S), hash(pl.purchase), hash(pl.trust), S.houses.length]).toEqual(GOLD[k]);
    });
    it(k + ': withReal with nothing real returns the very same sample', () => {
      const S = SEEDS[k](), before = JSON.stringify(S);
      expect(E.withReal(S, [])).toBe(S);
      expect(E.withReal(S, mine([]))).toBe(S);
      expect(E.withReal(S, mine([E.newHouse({ id: 'pl', status: 'planned' })]))).toBe(S); /* planned assets are not real */
      expect(JSON.stringify(S)).toBe(before);
    });
    it(k + ': sampleFor with an empty real portfolio plans exactly like the seed', () => {
      const S = E.sampleFor(SEEDS[k], mine([])), pl = E.plan(S);
      expect(hash(pl.purchase)).toBe(GOLD[k][1]); expect(hash(pl.trust)).toBe(GOLD[k][2]);
      expect(S.houses.length).toBe(GOLD[k][3]);
    });
  }
});
describe('SMP1: with a real asset every sample includes it at its buy position', () => {
  for (const k of Object.keys(SEEDS)) {
    it(k + ': the real asset is in the sample, owned, the rest in their old order', () => {
      const base = loaded(SEEDS[k]), S = E.sampleFor(SEEDS[k], mine([real()]));
      expect(S.houses.length).toBe(base.houses.length + 1);
      const r = S.houses.find((h) => h.id === 'realhome');
      expect(r.status).toBe('owned'); expect(r.addr).toBe('12 Real St');
      expect(S.houses.filter((h) => h.id !== 'realhome').map((h) => h.id)).toEqual(base.houses.map((h) => h.id));
      const pl = E.plan(S); /* SMP2: was `Number.isFinite(plan.final) || true` (vacuous; plan.final is an object). Now: the plan counts the extra asset and its figures are finite */
      expect(Number.isFinite(pl.final.nw)).toBe(true); expect(pl.final.count).toBe(E.plan(base).final.count + 1);
    });
  }
  it('position: among owned assets oldest first (paid months); before every planned one', () => {
    const own = (S) => S.houses.filter((h) => h.status === 'owned').map((h) => [h.id, h.paid]);
    const S = E.sampleFor(E.seed, mine([real({ id: 'r40', addr: '40 Old Rd', paid: 40 }), real({ id: 'r15', addr: '15 Mid Rd', paid: 15 }), real({ id: 'r0', addr: '0 New Rd', paid: 0 })]));
    const o = S.houses.filter((h) => h.status === 'owned');
    const sorted = o.map((h) => +h.paid || 0);
    expect(sorted).toEqual([...sorted].sort((a, b) => b - a));
    expect(o[0].id).toBe('r40');
    const firstPlanned = S.houses.findIndex((h) => h.status !== 'owned');
    expect(S.houses.slice(0, firstPlanned).every((h) => h.status === 'owned')).toBe(true);
    expect(own(S).length).toBe(6);
  });
  it('a sample with nothing owned gets the real asset first, ahead of all planned assets', () => {
    const S = E.sampleFor(E.seedPlan, mine([real()]));
    expect(S.houses[0].id).toBe('realhome');
  });
  it('after the app sorts by buy order nothing moves (order is stable)', () => {
    const S = E.sampleFor(E.seed, mine([real({ paid: 24 })])), ids = S.houses.map((h) => h.id), S2 = JSON.parse(JSON.stringify(S));
    E.orderByBuy(S2);
    expect(S2.houses.map((h) => h.id)).toEqual(ids);
  });
  it('the plan counts the real asset (its rent and loan are in the sample)', () => {
    const S = E.sampleFor(E.seedBig, mine([real()])), pl = E.plan(S);
    expect(pl.purchase.realhome).toBe(0); /* SMP2: was `undefined || finite || true` (vacuous). An owned asset is already bought: purchase month 0 */
    expect(pl.final.count).toBe(E.plan(E.seedBig()).final.count + 1);
    expect(E.plan(S).final).not.toEqual(E.plan(E.seedBig()).final);
  });
});
describe('SMP1: no duplicates, real data untouched', () => {
  it('an asset the sample already has (same id or same address, any case) is not added again', () => {
    const base = E.seed(), m = base.houses[0];
    const byId = E.sampleFor(E.seed, mine([real({ id: m.id, addr: 'Elsewhere' })]));
    const byAddr = E.sampleFor(E.seed, mine([real({ id: 'zzz', addr: '  ' + m.addr.toUpperCase() })]));
    expect(byId.houses.length).toBe(base.houses.length); expect(byAddr.houses.length).toBe(base.houses.length);
  });
  it('loading twice (the merged result as the new real portfolio) never duplicates', () => {
    const once = E.sampleFor(E.seedBig, mine([real()])), twice = E.sampleFor(E.seedBig, once);
    expect(twice.houses.filter((h) => h.addr === '12 Real St').length).toBe(1);
    expect(twice.houses.length).toBe(once.houses.length);
  });
  it('an id clash means the same asset (ids are never reused): left as the sample has it, ids stay unique', () => {
    const base = E.seed(), S = E.sampleFor(E.seed, mine([real({ id: base.houses[3].id, addr: '99 Other Ave' })]));
    expect(S.houses.length).toBe(base.houses.length);
    expect(new Set(S.houses.map((h) => h.id)).size).toBe(S.houses.length);
  });
  it('the user portfolio and its assets are not modified or aliased', () => {
    const user = mine([real(), E.newHouse({ id: 'plan1', status: 'planned', addr: '5 Plan Ln' })]), before = JSON.stringify(user);
    const S = E.sampleFor(E.seedBig, user);
    S.houses.find((h) => h.id === 'realhome').rent = 1;
    expect(JSON.stringify(user)).toBe(before);
    expect(S.houses.some((h) => h.id === 'plan1')).toBe(false); /* only owned assets are real */
  });
  it('assets a sample brought itself are not treated as real when loading the next sample', () => {
    const a = E.sampleFor(E.seed, mine([])); /* Realistic sample: owns maple, cedar, auto */
    expect(E.realAssetsOf(a).length).toBe(0);
    const b = E.sampleFor(E.seedBig, a);
    expect(b.houses.length).toBe(E.seedBig().houses.length);
    const c = E.sampleFor(E.seed, mine([real()])); /* the real one stays real next time */
    expect(E.realAssetsOf(c).map((h) => h.id)).toEqual(['realhome']);
    expect(E.sampleFor(E.seedBig, c).houses.some((h) => h.id === 'realhome')).toBe(true);
  });
});
/* SMP2: assets the user adds while a sample is loaded are the user's own and must survive the next sample load (data-loss class bug). */
describe('SMP2: assets added while a sample is loaded are never dropped', () => {
  const addOwn = (S, o) => { const h = E.newHouse(Object.assign({ id: 'mine1', addr: '9 Mine Ct', status: 'owned', type: 'house', price: 120000, dp: 20, rate: 6, loanId: 'custom', rent: 1200, tax: 100, ins: 60, paid: 5 }, o)); E.register(S, h); S.houses.push(h); return h; };
  it('an OWNED asset added inside sample A is still there after loading sample B, in buy order', () => {
    const a = E.sampleFor(E.seed, mine([])); addOwn(a, {});
    const b = E.sampleFor(E.seedBig, a);
    expect(b.houses.filter((h) => h.addr === '9 Mine Ct').length).toBe(1);
    const firstPlanned = b.houses.findIndex((h) => h.status !== 'owned');
    expect(b.houses.findIndex((h) => h.id === 'mine1')).toBeLessThan(firstPlanned < 0 ? 1e9 : firstPlanned);
    expect(b.houses.length).toBe(E.seedBig().houses.length + 1);
  });
  it('a PLANNED asset added inside sample A is still there after loading sample B, and stays planned (after the owned ones)', () => {
    const a = E.sampleFor(E.seed, mine([real()])); addOwn(a, { id: 'mine2', addr: '3 Later Ln', status: 'planned', paid: 0 });
    const b = E.sampleFor(E.seedBig, a);
    const m = b.houses.find((h) => h.id === 'mine2');
    expect(m && m.status).toBe('planned');
    expect(b.houses.some((h) => h.id === 'realhome')).toBe(true);
    expect(b.houses.length).toBe(E.seedBig().houses.length + 2);
    expect(b.houses.slice(0, b.houses.findIndex((h) => h.status !== 'owned')).every((h) => h.status === 'owned')).toBe(true);
  });
  it('three loads in a row (A, B, A) never lose or duplicate the user assets', () => {
    let s = E.sampleFor(E.seed, mine([real()]));
    addOwn(s, {}); addOwn(s, { id: 'mine2', addr: '3 Later Ln', status: 'planned' });
    s = E.sampleFor(E.seedBig, s); s = E.sampleFor(E.seedPlan, s); s = E.sampleFor(E.seed, s);
    ['12 Real St', '9 Mine Ct', '3 Later Ln'].forEach((ad) => expect(s.houses.filter((h) => h.addr === ad).length).toBe(1));
    expect(new Set(s.houses.map((h) => h.id)).size).toBe(s.houses.length);
  });
  it('a sample asset the user BOUGHT (planned in the sample, owned now) is theirs and survives the next load', () => {
    const a = E.sampleFor(E.seedPlan, mine([])), pid = a.houses.find((h) => h.status === 'planned').id, addr = a.houses.find((h) => h.id === pid).addr;
    a.houses.find((h) => h.id === pid).status = 'owned';
    const b = E.sampleFor(E.seedBig, a);
    expect(b.houses.filter((h) => h.addr === addr && h.status === 'owned').length).toBe(1);
  });
  it('sample assets (same sample reloaded) are replaced, not kept as the user\'s', () => {
    const a = E.sampleFor(E.seed, mine([])); const b = E.sampleFor(E.seed, a);
    expect(b.houses.length).toBe(E.seed().houses.length);
  });
  it('with no sample loaded (no sampleIds) a PLANNED asset is still not carried (only owned assets are real)', () => {
    const S = E.sampleFor(E.seedBig, mine([E.newHouse({ id: 'plx', status: 'planned', addr: '1 Plan Rd' })]));
    expect(S.houses.some((h) => h.id === 'plx')).toBe(false);
  });
});
/* SMP2: S.sampleIds is part of the saved portfolio: it survives every save/restore path. */
describe('SMP2: sampleIds persistence', () => {
  const SCH = require('../../data/schema.js');
  it('survives a JSON round trip (localStorage rep-v4, backup file text) and normalize', () => {
    const a = E.sampleFor(E.seedBig, mine([real()]));
    const back = E.normalize(JSON.parse(JSON.stringify(a)));
    expect(back.sampleIds).toEqual(a.sampleIds);
    expect(a.sampleIds.length).toBe(E.seedBig().houses.length);
    expect(a.sampleIds).not.toContain('realhome');
    expect(E.sampleFor(E.seed, back).houses.some((h) => h.id === 'realhome')).toBe(true);
  });
  it('survives the v22 schema round trip used by the on-device store (including each account\'s own copy)', () => {
    const a1 = E.sampleFor(E.seedBig, mine([real()])), a2 = E.sampleFor(E.seed, mine([]));
    [a1, a2].forEach((a) => { const r = SCH.fromV22(SCH.toV22(a, {})); expect(r.sampleIds).toEqual(a.sampleIds); });
    expect(SCH.fromV22(SCH.toV22(a1, {})).sampleIds).not.toEqual(SCH.fromV22(SCH.toV22(a2, {})).sampleIds); /* the two accounts keep separate lists */
  });
});
