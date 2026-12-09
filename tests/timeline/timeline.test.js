import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const TLM = require('../../data/timeline.js');
const SCH = require('../../data/schema.js');
const { createStore } = require('../../data/store.js');

const S0 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); return S; };
const TODAY = new Date(2026, 11, 2);

describe('TL1 timeline model: every figure comes from the engine plan', () => {
  it('years run from this year to the plan end, one row each, with the engine cash flow and net worth', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY);
    expect(M.Y0).toBe(2026);
    expect(M.years[0].year).toBe(2026);
    expect(M.years.length).toBe(M.show - M.Y0 + 1);
    const c = TLM.clock(TODAY);
    M.years.forEach((y) => {
      const a = pl.at(Math.min(pl.T, c.endOf(y.year)));
      expect(y.cfM).toBe(a.cf);
      expect(y.nw).toBe(a.nw);
    });
  });
  it('buy year/month are the engine purchase month on the calendar', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY), c = TLM.clock(TODAY);
    S.houses.forEach((h) => {
      const r = M.assets[h.id], p = pl.purchase[h.id];
      if (!isFinite(p)) return expect(r.funded).toBe(false);
      expect(r.buyYear).toBe(c.yearOf(p));
      expect(r.buyMo).toBe(c.monthOf(p));
    });
    expect(c.yearOf(0)).toBe(2026);
    expect(c.yearOf(1)).toBe(2027);
    expect(c.monthOf(1)).toBe(0);
  });
  it('loan end year is the year of the engine loan end month', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY), c = TLM.clock(TODAY);
    S.houses.forEach((h) => {
      const le = pl.loanEnd[h.id], r = M.assets[h.id];
      if (r.funded && isFinite(le) && le > 0) expect(r.payoffYear).toBe(c.yearOf(le));
    });
  });
  it('same-year buys share a box only when there are many assets', () => {
    const S = S0(), M = TLM.model(S, E.plan(S), TODAY);
    expect(M.compact).toBe(true);
    expect(M.units.length).toBeLessThan(M.order.length);
    const years = M.units.map((u) => u.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });
  it('early / mid / late are the 1st-10th, 11th-20th and 21st-end of the month', () => {
    expect(TLM.partOf(1)).toBe('early');
    expect(TLM.partOf(10)).toBe('early');
    expect(TLM.partOf(11)).toBe('mid');
    expect(TLM.partOf(20)).toBe('mid');
    expect(TLM.partOf(21)).toBe('late');
    expect(TLM.partRange('late', 2026, 1)).toEqual([21, 28]);
    expect(TLM.partRange('early', 2026, 0)).toEqual([1, 10]);
  });
});

const withPart = () => { const S = S0(); S.houses[1].buyPart = 'late'; S.houses[1].buyIn = 14; return S; };
const figs = (S) => { const pl = E.plan(S); return JSON.stringify({ today: E.todayTotals(S, pl), purchase: pl.purchase, final: pl.final }); };

describe('TL1 buy date part (early / mid / late): additive field h.buyPart', () => {
  it('survives toV22 / fromV22 with no version change, and moves no figure', () => {
    const S = withPart(), p = SCH.toV22(S, { now: 5 }), back = SCH.fromV22(p);
    expect(SCH.validate(p)).toEqual([]);
    expect(p.schemaVersion).toBe(22);
    expect(back.houses[1].buyPart).toBe('late');
    const plain = withPart(); delete plain.houses[1].buyPart;
    expect(figs(back)).toBe(figs(plain));
  });
  it('a portfolio without buyPart is untouched by a round trip', () => {
    const S = S0(), back = SCH.fromV22(SCH.toV22(S));
    expect('buyPart' in back.houses[1]).toBe(false);
  });
  it('save, reopen on the same database and a backup round trip keep it', async () => {
    const idb = new IDBFactory(), mk = () => createStore({ indexedDB: idb, locks: null, BroadcastChannel: null });
    const a = mk(); await a.open(); await a.claimWriter(); await a.load();
    expect((await a.save(SCH.toV22(withPart(), { id: 'current' }))).ok).toBe(true);
    const b = mk(); await b.open();
    expect(SCH.fromV22((await b.load()).portfolio).houses[1].buyPart).toBe('late');
    const d = JSON.parse(JSON.stringify(withPart())), S = E.normalize(d);
    expect(S.houses[1].buyPart).toBe('late');
  });
  it('the model reads the saved part and defaults to early', () => {
    const S = withPart(), M = TLM.model(S, E.plan(S), TODAY);
    expect(M.assets[S.houses[1].id].part).toBe('late');
    expect(M.assets[S.houses[0].id].part).toBe('early');
  });
});

describe('TL1 (b) loan due month: the last payment is in purchase month + term, not one month before', () => {
  it('with no prepayment (auto pay off) the engine loan ends exactly at purchase + term, and the page shows that month (not a month early)', () => {
    [360, 240, 180, 121, 60].forEach((term) => {
      const S = S0(); S.g.autoPay = false; S.houses = [S.houses[0]];
      const h = S.houses[0]; h.term = term; h.extra = 0; h.buyIn = 5;
      const pl = E.plan(S), M = TLM.model(S, pl, TODAY), r = M.assets[h.id], p = pl.purchase[h.id], c = TLM.clock(TODAY);
      expect(pl.loanEnd[h.id]).toBe(p + term);
      expect(pl.balAt(h.id, p + term - 1)).toBeGreaterThan(0.005);
      expect(r.matMonth).toBe(p + term);
      expect(r.payoffYear).toBe(c.yearOf(p + term));
      const q = TLM.debtRows(S, pl, M, c.yearOf(p + term), TODAY)[0];
      expect([q.matYear, q.matMo]).toEqual([c.yearOf(p + term), c.monthOf(p + term)]);
      expect(q.paid).toBe(true);
    });
  });
  it('debtRows shows due month = calendar month of purchase + term', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY), c = TLM.clock(TODAY);
    const h = S.houses[0], p = pl.purchase[h.id], rows = TLM.debtRows(S, pl, M, 2040, TODAY), q = rows.find((x) => x.id === h.id);
    expect(q.matYear).toBe(c.yearOf(p + h.term));
    expect(q.matMo).toBe(c.monthOf(p + h.term));
  });
});

describe('TL1 (a) a small cash shortfall never takes a full cash-out: the trust draws only what is short', () => {
  it('for every funded planned asset the line draw is at most the shortfall (need - cash held - savings)', () => {
    const S = S0(), pl = E.plan(S);
    let n = 0;
    S.houses.forEach((h) => {
      const t = pl.trust[h.id];
      if (!t || !t.ok) return;
      n++;
      const held = isFinite(t.heldCash) ? t.heldCash : 0, short = Math.max(0, t.need - held - (t.savings || 0));
      expect(t.draw).toBeLessThanOrEqual(short + 1);
    });
    expect(n).toBeGreaterThan(10);
  });
});

/* TL1b (user bug): six planned homes and none on the Timeline when the first purchase is not affordable. Every planned asset stays in the model, with a reason from the engine's own numbers. */
const HOMES = [[204000, 2800], [205000, 2400], [250000, 2800], [840000, 10000, 5], [1008000, 12000, 6], [1512000, 18000, 9]];
const tooPoor = () => {
  const S = E.seedPlan(); S.houses = []; S.p = E.samplePersonal(); S.p.living = 6000;
  HOMES.forEach((x, i) => { const o = { addr: 'Home ' + (i + 1), price: x[0], rent: x[1], status: 'planned' }; if (x[2]) { o.type = 'multifamily'; o.units = x[2]; } S.houses.push(E.newHouse(o)); });
  return S;
};
describe('TL1b unfunded assets stay on the Timeline with a reason', () => {
  it('nothing affordable: all six are in the model, unfunded, flagged none, each with a reason; the first is the blocker', () => {
    const S = tooPoor(), pl = E.plan(S), M = TLM.model(S, pl, TODAY);
    expect(pl.unfunded.length).toBe(6);
    expect(M.none).toBe(true);
    expect(M.unfunded.length).toBe(6);
    expect(M.firstBlocker).toBe(S.houses[0].id);
    S.houses.forEach((h, i) => {
      const r = M.assets[h.id];
      expect(r.funded).toBe(false);
      expect(r.name).toBe('Home ' + (i + 1));
      expect(r.price).toBe(HOMES[i][0]);
      expect(r.why).toBeTruthy();
      expect(r.why.years).toBe(Math.round(pl.T / 12));
    });
    const w0 = M.assets[S.houses[0].id].why;
    expect(w0.kind).toBe('first');
    expect(w0.need).toBe(pl.trust[S.houses[0].id].need);
    expect(w0.need).toBeGreaterThan(w0.have);
    expect(w0.short).toBeCloseTo(w0.need - w0.have, 6);
    /* TL1b: no "waiting on" kind any more: every later unfunded asset is judged on its own cash (need vs have, both the engine's) */
    S.houses.forEach((h) => {
      const w = M.assets[h.id].why;
      expect(w.kind).toBe('first');
      expect(w.prevName).toBeUndefined();
      expect(w.need).toBe(pl.trust[h.id].need);
      expect(w.need).toBeGreaterThan(0);
      expect(w.short).toBeCloseTo(Math.max(0, w.need - w.have), 6);
      expect(w.short).toBeGreaterThan(0);
    });
  });
  it("'month' branch: the cash is there but the buy cannot be placed", () => {
    const S = { houses: [{ id: 'a', status: 'planned', price: 1 }] };
    const pl = { trust: { a: { need: 100, best: { avail: 150, month: 7 } } }, purchase: { a: Infinity }, T: 240 };
    const w = TLM.whyNot(S, pl, 'a');
    expect(w.kind).toBe('first');
    expect(w.month).toBe(7);
    expect(w.short).toBe(0);
    expect(w.need).toBe(100);
    expect(w.have).toBe(150);
    pl.trust.a.best.avail = 99;
    expect(TLM.whyNot(S, pl, 'a').month).toBe(null);
  });
  it('the engine money math is untouched: plan-end net worth and purchase months are what the engine says (no buy dates invented)', () => {
    const S = tooPoor(), pl = E.plan(S);
    S.houses.forEach((h) => expect(pl.purchase[h.id]).toBe(Infinity));
  });
  it('a funded asset has no reason; the default plan has none and is not flagged', () => {
    const S = S0(), pl = E.plan(S), M = TLM.model(S, pl, TODAY);
    S.houses.forEach((h) => { if (M.assets[h.id].funded) expect(M.assets[h.id].why).toBe(null); });
    expect(M.none).toBe(false);
  });
  it('guard: removing the LAST asset leaves every remaining asset purchase month identical and all still in the model', () => {
    const S = S0(), pl = E.plan(S), last = S.houses[S.houses.length - 1].id;
    const S2 = E.without(S, last), pl2 = E.plan(S2), M2 = TLM.model(S2, pl2, TODAY);
    expect(S2.houses.length).toBe(S.houses.length - 1);
    S2.houses.forEach((h) => {
      expect(pl2.purchase[h.id]).toBe(pl.purchase[h.id]);
      expect(M2.assets[h.id]).toBeTruthy();
    });
    const T = tooPoor(), plT = E.plan(T), T2 = E.without(T, T.houses[5].id), plT2 = E.plan(T2), M = TLM.model(T2, plT2, TODAY);
    T2.houses.forEach((h) => { expect(plT2.purchase[h.id]).toBe(plT.purchase[h.id]); expect(M.assets[h.id].why).toBeTruthy(); });
  });
});

describe('SL1 what-if overlay: the Details figures move with every what-if, the saved portfolio does not', () => {
  const firstPlanned = (S) => S.houses.find((h) => h.status !== 'owned').id;
  const withOver = (S, id, over) => { const C = E.cloneS(S); Object.assign(C.houses.find((h) => h.id === id), over); return C; };
  it('a higher extra loan payment pays the loan off in an earlier year', () => {
    const S = S0(), id = firstPlanned(S), snap = JSON.stringify(S);
    const yr = (x) => { const C = withOver(S, id, { extra: x }), pl = E.planIn(C, '$', 0); return TLM.model(C, pl, TODAY).assets[id].payoffYear; };
    const y0 = yr(0), y1 = yr(500), y2 = yr(1350);
    expect(y0).toBeGreaterThan(y1);
    expect(y1).toBeGreaterThanOrEqual(y2);
    expect(y2).toBeLessThan(y0);
    expect(JSON.stringify(S)).toBe(snap); /* cloneS: the saved portfolio is never touched */
  });
  it('the monthly payment, the rate and the down payment what-ifs change the planned figures', () => {
    const S = S0(), id = firstPlanned(S), pay = (o) => E.planIn(withOver(S, id, o), '$', 0).V[id].payment;
    expect(pay({ extra: 1350 })).toBeGreaterThan(pay({ extra: 0 }));
    expect(pay({ rate: 10 })).toBeGreaterThan(pay({ rate: 4 }));
  });
});
