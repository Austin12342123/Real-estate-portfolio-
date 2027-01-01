/* SEP1 round 2: samples are plans (nothing lands on Real); a bought asset stays in Planned and is copied to Real; Real homes can be copied into Planned; a home on both pages is one home to a lender.
   Run: npx vitest run tests/sep1        RED proof: ENGINE_PATH=<engine.js of main> npx vitest run tests/sep1 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fx from '../fixtures/money.js';
const { E, G, P, A } = fx;
const SCH = createRequire(import.meta.url)('../../data/schema.js');
const clone = (S) => JSON.parse(JSON.stringify(S));
const home = (o) => E.newHouse(Object.assign({ id: 'mine', addr: '12 Real St', status: 'owned', type: 'house', price: 300000, dp: 25, rate: 6.5, term: 360, loanId: 'custom', rent: 2600, tax: 250, ins: 110, paid: 24 }, o));
const dev = (houses, o) => Object.assign({ g: E.GDEF, p: E.samplePersonal(), houses }, o);
const SEEDS = { realistic: E.seed, stretch: E.seedStretch, big: E.seedBig, stradella: E.seedStradella, plan: E.seedPlan };
const plannedPl = (S) => E.plan(E.plannedOnly(S));

describe('SEP-5 loading a sample', () => {
  /* plan-end net worth of the planned plan, today's dollars: the samples lost their 3 owned homes and must still be worth what they promise */
  const FLOOR = { realistic: 20e6, stretch: 250e6, big: 75e6, stradella: 80e6, plan: 125e6 };
  for (const k of Object.keys(SEEDS)) {
    it(k + ': brings planned assets only, and every one of them is bought inside the plan years', () => {
      const S = E.sampleFor(SEEDS[k], dev([])), Q = E.plannedOnly(S), pl = E.planR(Q);
      expect(S.houses.filter((h) => h.status === 'owned')).toEqual([]);
      expect(S.houses.length).toBe(SEEDS[k]().houses.length);
      expect(pl.unfunded).toEqual([]);
      expect(Math.max(...S.houses.map((h) => pl.purchase[h.id]))).toBeLessThanOrEqual(S.g.planYears * 12);
      expect(pl.horizon.nw).toBeGreaterThan(FLOOR[k]);
      expect(E.finance(Q, E.plan(Q)).status).not.toBe('no');
    });
    it(k + ': what you own stays exactly as it is and moves no planned buy', () => {
      const mine = [home(), home({ id: 'maple', addr: '9 Other Rd', price: 90000 })], cur = dev(mine), before = JSON.stringify(cur);
      const S = E.sampleFor(SEEDS[k], cur), alone = E.sampleFor(SEEDS[k], dev([]));
      expect(JSON.stringify(cur)).toBe(before);
      expect(S.houses.filter((h) => h.status === 'owned')).toEqual(clone(mine));
      expect(new Set(S.houses.map((h) => h.id)).size).toBe(S.houses.length); /* your 'maple' and the sample's 'maple' are two assets */
      const months = (X) => { const pl = plannedPl(X); return X.houses.filter((h) => h.status !== 'owned').map((h) => [h.addr, pl.purchase[h.id]]); };
      expect(months(S)).toEqual(months(alone));
    });
  }
  it('a merge still points at the sample asset it was written for when that id is taken on Real', () => {
    const S = E.sampleFor(E.seed, dev([home({ id: 'auto', addr: '1 Elsewhere' })])), k = S.houses.find((h) => h.id === 'keystone');
    expect(S.houses.find((h) => h.id === k.mergeInto).addr).toBe('Precision Auto Care');
    expect(S.houses.find((h) => h.id === k.mergeInto).status).toBe('planned');
  });
  it('the Stretch and house scenarios buy their estate in the month the Settings page says', () => {
    const at = (f, id) => plannedPl(E.sampleFor(f, dev([]))).purchase[id];
    expect([at(E.seedStretch, 'siena'), at(E.seedBig, 'estate'), at(E.seedStradella, 'stradella')]).toEqual([171, 200, 200]);
  });
});

describe('SEP-12 buying a planned asset copies it to Real', () => {
  const S0 = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); return S; };
  it('it stays in Planned, unchanged; Real gets one owned copy; no planned buy or dollar moves', () => {
    const S = S0(), id = S.houses[1].id, h0 = clone(S.houses[1]), pl0 = plannedPl(S), r = E.buyCopy(S, id, { on: '2026-12-23' });
    const h = S.houses.find((x) => x.id === id), c = S.houses.find((x) => x.id === r.id);
    expect(r.added).toBe(true);
    expect(Object.assign(clone(h), { realId: undefined })).toEqual(Object.assign(h0, { realId: undefined }));
    expect(h.realId).toBe(c.id);
    expect([c.status, c.boughtOn, c.paid, c.price, c.addr, c.realId]).toEqual(['owned', '2026-12-23', 0, h.price, h.addr, undefined]);
    const pl = plannedPl(S);
    expect(pl.purchase).toEqual(pl0.purchase);
    expect(pl.series.nw).toEqual(pl0.series.nw);
    expect(E.plan(E.realOnly(S)).V[c.id]).toBeTruthy();
  });
  it('never twice, and never over something already on Real (same link or same address)', () => {
    const S = S0(), id = S.houses[0].id, a = E.buyCopy(S, id), n = S.houses.length, text = JSON.stringify(S.houses.find((x) => x.id === a.id));
    expect(E.buyCopy(S, id)).toEqual({ id: a.id, added: false });
    expect(S.houses.length).toBe(n);
    expect(JSON.stringify(S.houses.find((x) => x.id === a.id))).toBe(text);
    const T = S0(), mine = home({ addr: ' ' + T.houses[2].addr.toUpperCase(), rent: 1234 });
    T.houses.unshift(mine);
    const was = JSON.stringify(mine);
    expect(E.buyCopy(T, T.houses[3].id)).toEqual({ id: 'mine', added: false });
    expect(JSON.stringify(T.houses[0])).toBe(was);
  });
  it('two unnamed or area-only homes are not taken for the same home', () => {
    for (const o of [{ addr: 'New home' }, { addr: '' }, { addr: 'Home in 30101', area: { zip: '30101' } }]) {
      const S = dev([home(o), home(Object.assign({}, o, { id: 'p', status: 'planned', paid: 0 }))]);
      expect(E.buyCopy(S, 'p').added).toBe(true);
    }
  });
  it('a pinned buy month that has come is due once; a month the plan picked, a later month and an asset already copied are not', () => {
    const S = S0(), [a, b, c, d] = S.houses;
    Object.assign(a, { buyFix: true, buyYm: '2026-11', buyPin: '2026-11' });
    Object.assign(b, { buyFix: true, buyYm: '2027-01', buyPin: '2027-01', buyIn: 1 });
    Object.assign(c, { buyFix: true, buyYm: '2026-12', buyPin: '2026-12' });
    d.buyIn = 0;
    expect(E.dueCopies(S, '2026-12-23').map((h) => h.id)).toEqual([a.id, c.id]);
    const r = E.buyCopy(S, a.id, { paid: 1, on: '2026-11-01' });
    expect(E.dueCopies(S, '2026-12-23').map((h) => h.id)).toEqual([c.id]);
    S.houses = S.houses.filter((h) => h.id !== r.id); /* deleted from Real by the user: it does not come back by itself */
    expect(E.dueCopies(S, '2026-12-23').map((h) => h.id)).toEqual([c.id]);
    expect(E.buyCopy(S, a.id).added).toBe(true); /* but marking it bought again works */
  });
  it('E-SEP1-6: a month pinned before this version, or changed by an older one, is never due; the plan still buys on it', () => {
    const S = S0(), [a, b, c] = S.houses;
    Object.assign(a, { buyFix: true, buyYm: '2026-11', buyIn: 0 });
    Object.assign(b, { buyFix: true, buyYm: '2026-12', buyPin: '2026-09', buyIn: 0 });
    Object.assign(c, { buyFix: true, buyYm: '2026-12', buyPin: '2026-12', buyIn: 0 });
    E.normalize(S);
    E.pinSync(S, '2026-12-23');
    expect(S.houses.slice(0, 3).map((h) => h.buyPin)).toEqual([undefined, undefined, '2026-12']);
    expect(E.dueCopies(S, '2026-12-23').map((h) => h.id)).toEqual([c.id]);
    expect([a.buyFix, a.buyYm, a.buyIn]).toEqual([true, '2026-11', 0]);
    expect(plannedPl(S).purchase[a.id]).toBe(0);
    const d = E.duplicate(S, c.id);
    expect(d.buyPin).toBe(undefined);
    E.buyDateAuto(S, c.id);
    expect('buyPin' in S.houses.find((h) => h.id === c.id)).toBe(false);
  });
  it('the link survives normalize and the stored formats', () => {
    const S = S0(), id = S.houses[0].id, r = E.buyCopy(S, id);
    expect(E.normalize(clone(S)).houses.find((h) => h.id === id).realId).toBe(r.id);
    expect(SCH.fromV22(SCH.toV22(clone(S), {})).houses.find((h) => h.id === id).realId).toBe(r.id);
  });
});

describe('SEP-13 Load my Real homes into Planned', () => {
  it('adds a planned copy of each Real home after everything planned; Real and the plan above stay as they were', () => {
    const S = E.seedPlan(); S.houses = [home(), home({ id: 'm2', addr: '14 Real St' })].concat(S.houses.slice(0, 5));
    const before = clone(S.houses), ids = E.planFromReal(S);
    expect(clone(S.houses.slice(0, before.length))).toEqual(before);
    const added = S.houses.slice(before.length);
    expect(added.map((h) => [h.id, h.status, h.addr, h.realId, h.paid, h.boughtOn])).toEqual([[ids[0], 'planned', '12 Real St', 'mine', 0, null], [ids[1], 'planned', '14 Real St', 'm2', 0, null]]);
    expect(E.realToPlan(S)).toEqual([]);
    expect(E.planFromReal(S)).toEqual([]);
  });
  it('a home already in Planned (bought from it, or the same address) is not added again', () => {
    const S = E.seedPlan(); S.houses = S.houses.slice(0, 3); E.buyCopy(S, S.houses[0].id);
    S.houses.push(home({ addr: S.houses[1].addr }));
    expect(E.realToPlan(S)).toEqual([]);
    S.houses.push(home({ id: 'x', addr: '99 New Rd' }));
    expect(E.realToPlan(S).map((h) => h.id)).toEqual(['x']);
  });
});

describe('SEP-14 a home on both pages is one home to a lender', () => {
  const job = { id: 'j', name: 'Job', kind: 'salary', gross: 120000, raise: 0, tax: 25, hours: 40, start: 0, end: null };
  const base = () => ({ g: Object.assign(G(), { rentCount: 75, otherDebt: 0, p1: 0, p2: 0, dti: 43 }), p: P({ cash: 900000, jobs: [job], living: 1000, emergencyMonths: 0 }), houses: [A({ id: 'w', addr: '1 Way', status: 'planned', price: 200000, dp: 20, rate: 6, io: true, rent: 0, tax: 0, ins: 0, loanId: 'fha' })] });
  it('its loan payment is in the debt-to-income once, before and after it is marked bought; no second FHA loan', () => {
    const S = base(), d0 = plannedPl(S).series.dtiDebt;
    E.buyCopy(S, 'w');
    const s = plannedPl(S).series;
    expect(plannedPl(S).purchase.w).toBe(0);
    expect(s.dtiDebt[0]).toBeCloseTo(d0[0], 6);
    expect(plannedPl(S).at(0).cltvCap).toBeCloseTo(plannedPl(base()).at(0).cltvCap, 6);
    const Q = E.plannedOnly(S);
    expect(E.feasible(Q, E.plan(Q)).assets.w.criteria.some((c) => c.id === 'fha-one')).toBe(false);
  });
  it('worked example: $160,000 at 6% interest-only = $800/mo. Until the plan buys the planned one, the Real loan counts', () => {
    const S = base(); Object.assign(S.houses[0], { buyIn: 10, loanId: 'custom', mipUp: 0, mipAnn: 0 });
    const bare = plannedPl(S).series.dtiDebt.slice();
    E.buyCopy(S, 'w');
    const pl = plannedPl(S), m = pl.purchase.w;
    expect(m).toBeGreaterThanOrEqual(10);
    expect(pl.series.dtiDebt[0] - bare[0]).toBeCloseTo(800, 6);
    expect(pl.series.dtiDebt[m - 1] - bare[m - 1]).toBeGreaterThan(799); /* an unrented home on Real also runs up a little line interest by then */
    expect(pl.series.dtiDebt[m] - bare[m]).toBeCloseTo(0, 6);
  });
});

describe('plans kept between redraws (20-state.js planOnce, 45 feasFor, isExample)', () => {
  const refs = (o, set, out = [], seen = new Set()) => { if (!o || typeof o !== 'object' || seen.has(o)) return out; seen.add(o); if (set.has(o)) out.push(o); else Object.keys(o).forEach((k) => refs(o[k], set, out, seen)); return out; };
  it('a kept plan and its lender result hold no live asset, so an edit made in place cannot change them', () => {
    const S = E.seedPlan(), Q = E.plannedOnly(S), pl = E.planIn(E.cloneS(Q), 'today', 336), live = new Set([...S.houses, S.g, S.p]);
    expect(refs(pl, live)).toEqual([]);
    expect(refs(E.finance(Q, pl.raw || pl), live)).toEqual([]);
  });
  it('the example plan owns nothing (isExample answers no at once for a portfolio that owns an asset)', () => {
    expect(E.seedPlan().houses.filter((h) => h.status === 'owned')).toEqual([]);
  });
});
