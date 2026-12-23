/* VH1: the Vehicles category maths and wiring (the browser behaviour is in tests/vehicles/e2e/vehicles.e2e.js, graded as A74). */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const app = fs.readFileSync(V4 + 'app.js', 'utf8');
describe('VH1 vehicles', () => {
  it('has the vehicle types the user asked for', () => {
    const k = E.VEH_TYPES.map((t) => t.k);
    ['car', 'truck', 'motorcycle', 'rv', 'boat', 'jetski', 'trailer', 'other'].forEach((x) => expect(k).toContain(x));
  });
  it('loan payment, balance and value follow the stated terms', () => {
    const v = E.vehClean({ id: 'a', type: 'boat', price: 100000, down: 20000, rate: 0, termY: 10, ins: 0, upkeep: 0, dep: 10, owned: 2 });
    const c = E.vehCalc(v, 0);
    expect(c.payment).toBeCloseTo(80000 / 120, 6);
    expect(c.debt).toBeCloseTo(80000 * (1 - 24 / 120), 6);
    expect(c.value).toBeCloseTo(100000 * 0.81, 6);
    expect(c.nw).toBeCloseTo(c.value - c.debt, 6);
  });
  it('totals add up and an empty list is zero', () => {
    expect(E.vehTotals([]).nw).toBe(0);
    const a = E.vehClean({ id: 'a', price: 10000, down: 0, rate: 5, termY: 4, dep: 20 }), b = E.vehClean({ id: 'b', price: 20000, down: 20000, dep: 0 });
    const t = E.vehTotals([a, b]);
    expect(t.n).toBe(2);
    expect(t.value).toBeCloseTo(E.vehCalc(a).value + E.vehCalc(b).value, 6);
  });
  it('the default plan is untouched by the engine addition (nothing in the plan reads vehicles)', () => {
    const S = E.seedPlan();
    const pl = E.plan(S);
    expect(JSON.stringify(Object.keys(S))).not.toMatch(/vehic/i);
    expect(pl.snap.length).toBeGreaterThan(30);
  });
  it('is off by default, keyed under rep-v4 so each account has its own, and never stored in the portfolio', () => {
    expect(app).toMatch(/let VEH = \{ on: false, items: \[\] \}/);
    expect(app).toMatch(/const VKEY = 'rep-v4-vehicles'/);
    expect(app).toMatch(/if \(!VEH\.on\) return ''/);
    expect(app).toContain("t === 'v') return vehSet");
  });
});

/* VH2: "Yes, count them": with the Vehicles switch on, vehicles count in net worth, cash flow, cash, the runway and debt-to-income, through ONE input (S.veh); never as rent or as a purchasable asset. */
describe('VH2 vehicles count in the plan', () => {
  const VL = () => E.vehList([{ id: 'c', type: 'car', price: 35000, down: 5000, owned: 1 }, { id: 'b', type: 'boat', price: 60000, down: 10000, owned: 2 }]);
  const own = (veh) => {
    const S = JSON.parse(JSON.stringify(E.seedPlan()));
    S.houses = [];
    S.p.cashApy = 0;
    S.p.cash = 200000;
    return E.withVeh(S, veh);
  };
  const costAt = (L, t) => L.reduce((x, v) => x + E.vehCalc(v, t / 12).cost, 0);
  const nwAt = (L, t) => L.reduce((x, v) => x + E.vehCalc(v, t / 12).nw, 0);
  it('net worth moves by worth minus loan, less the cash the vehicles cost, month by month', () => {
    const L = VL(), a = E.plan(own(null)), b = E.plan(own(L));
    expect(b.series.nw[0] - a.series.nw[0]).toBeCloseTo(nwAt(L, 0), 4);
    let cum = costAt(L, 0);
    for (let t = 1; t <= 240; t++) {
      cum += costAt(L, t);
      if ([1, 2, 12, 60, 130, 240].includes(t)) expect(b.series.nw[t] - a.series.nw[t]).toBeCloseTo(nwAt(L, t) - cum, 3);
    }
    expect(b.series.cash.every((v, t) => v === a.series.cash[t])).toBe(true);
  });
  it('without a personal profile (no cash is tracked) the net worth difference is exactly worth minus loan', () => {
    const L = VL(), S0 = own(null), S1 = own(L);
    S0.p = null; S1.p = null;
    const a = E.plan(S0), b = E.plan(S1);
    [0, 12, 120].forEach((t) => expect(b.series.nw[t] - a.series.nw[t]).toBeCloseTo(nwAt(L, t), 4));
  });
  it('worth follows the yearly value loss and the loan its amortisation (the loan is gone after its term)', () => {
    const L = VL(), vs = E.vehSeries(L, 200);
    expect(vs.nw[0]).toBeCloseTo(nwAt(L, 0), 6);
    expect(vs.pay[60]).toBeCloseTo(E.vehCalc(L[0], 5).payment + E.vehCalc(L[1], 5).payment, 6);
    expect(vs.pay[12 * 11]).toBe(0);
    expect(vs.cost[12 * 11]).toBeCloseTo(L[0].ins + L[0].upkeep + L[1].ins + L[1].upkeep, 6);
  });
  it('cash flow, savings burn and the runway take the payment, insurance and upkeep', () => {
    const L = VL(), S0 = own(null), S1 = own(L), a = E.plan(S0), b = E.plan(S1), fa = E.finance(S0, a), fb = E.finance(S1, b);
    [0, 12, 60, 200].forEach((t) => {
      expect(fa.series.net[t] - fb.series.net[t]).toBeCloseTo(costAt(L, t), 4);
      expect(fb.series.veh[t]).toBeCloseTo(costAt(L, t), 4);
      expect(fb.series.burn[t] - fa.series.burn[t]).toBeCloseTo(costAt(L, t), 4);
    });
    expect(fb.series.runway[0]).toBeLessThan(fa.series.runway[0]);
    expect(fb.kpis.vehicles).toBeCloseTo(costAt(L, 0), 4);
    let cum = 0;
    for (let u = 0; u <= 40; u++) cum += costAt(L, u);
    expect(fa.series.total[40] - fb.series.total[40]).toBeCloseTo(cum, 2);
  });
  it('vehicle loan payments count as debt in debt-to-income (not insurance or upkeep)', () => {
    const L = VL(), a = E.plan(own(null)), b = E.plan(own(L));
    [0, 24, 100].forEach((t) => {
      const pay = L.reduce((x, v) => x + E.vehCalc(v, t / 12).payment, 0);
      expect(b.series.dtiDebt[t] - a.series.dtiDebt[t]).toBeCloseTo(pay, 6);
      expect(b.series.dtiInc[t]).toBeCloseTo(a.series.dtiInc[t], 6);
    });
  });
  it('switch off or no vehicles: the default plan is byte-identical (month 0, 36 buys, NW 284,640,784.75, D4-2 rule)', () => {
    const S = E.seedPlan(), ref = JSON.stringify(E.plan(S)), refF = JSON.stringify(E.finance(S, E.plan(S)));
    [undefined, null, []].forEach((v) => {
      const S2 = JSON.parse(JSON.stringify(S));
      E.withVeh(S2, v);
      expect(JSON.stringify(E.plan(S2))).toBe(ref);
      expect(JSON.stringify(E.finance(S2, E.plan(S2)))).toBe(refF);
    });
    const pl = E.plan(S), buys = Object.values(pl.purchase).filter(isFinite).sort((x, y) => x - y);
    /* EXPECTATION CHANGE (VA1, Austin Dec 17: a planned home's value-add budget is paid after the buy, not in the cash to close): first buy 6 -> 0, horizon NW 296419541.6760633 -> 284640784.7472701 (the lifts now start when the work is paid from rent and job pay) */ expect(buys[0]).toBe(0);
    expect(buys.length).toBe(36);
    expect(pl.horizon.nw).toBeCloseTo(284640784.7472701, 0);
  });
  it('a vehicle never changes the buy order, the rent or an asset: it is no row of the plan and no queue entry', () => {
    const S = E.seedPlan(), a = E.plan(S), b = E.plan(E.withVeh(JSON.parse(JSON.stringify(S)), VL()));
    expect(b.queue).toEqual(a.queue);
    const order = (pl) => S.houses.map((h) => h.id).sort((x, y) => pl.purchase[x] - pl.purchase[y] || S.houses.findIndex((h) => h.id === x) - S.houses.findIndex((h) => h.id === y));
    expect(order(b)).toEqual(order(a));
    expect(E.numbering(S, b).num).toEqual(E.numbering(S, a).num);
    const mo = (pl) => S.houses.map((h) => pl.purchase[h.id]).filter(isFinite);
    expect(mo(b).every((m, i, arr) => i === 0 || m >= arr[i - 1])).toBe(true);
    const Sr = JSON.parse(JSON.stringify(S));
    Sr.houses.slice(0, 3).forEach((h) => (h.status = 'owned'));
    const ra = E.plan(Sr), rb = E.plan(E.withVeh(JSON.parse(JSON.stringify(Sr)), VL()));
    expect(rb.series.rent[0]).toBe(ra.series.rent[0]);
    expect(rb.series.noi[0]).toBe(ra.series.noi[0]);
    expect(rb.series.value[0]).toBe(ra.series.value[0]);
    expect(rb.series.debt[0]).toBe(ra.series.debt[0]);
    expect(b.snap.filter((x) => x.type !== 'cash').every((x) => S.houses.some((h) => h.id === x.id))).toBe(true); /* only real assets are rows besides the cash-type rows */
    expect(b.unfunded.every((id) => a.unfunded.includes(id) || S.houses.findIndex((h) => h.id === id) >= S.houses.findIndex((h) => isFinite(b.purchase[h.id]) === false))).toBe(true);
    expect(b.snap.find((x) => x.id === '__vehicles').type).toBe('cash');
    expect(b.series.nw[b.planM]).not.toBe(a.series.nw[a.planM]);
  });
  it('the vehicle input is never saved or backed up with a portfolio, and a clone keeps it', () => {
    const S = E.withVeh(JSON.parse(JSON.stringify(E.seedPlan())), VL());
    expect(JSON.stringify(S)).not.toMatch(/"veh"/);
    expect(Object.keys(S)).not.toContain('veh');
    expect(E.cloneS(S).veh.length).toBe(2);
    expect(E.realOnly(S).veh.length).toBe(2);
    expect(E.vehNow(S).nw).toBeCloseTo(nwAt(VL(), 0), 4);
    expect(E.vehNow(E.seedPlan())).toEqual({ n: 0, nw: 0, cost: 0, pay: 0 });
  });
  it('the card figures and the headline share one source', () => {
    const L = VL(), t = E.vehTotals(L), n = E.vehNow(E.withVeh({}, L));
    expect(n.nw).toBeCloseTo(t.nw, 6);
    expect(n.cost).toBeCloseTo(t.cost, 6);
  });
});

/* VH3: automatic, realistic value loss by kind and price. Austin's researched table; typed %/yr still overrides. */
describe('VH3 automatic value loss', () => {
  const V = (o) => E.vehClean(Object.assign({ id: 'x' }, o));
  const val = (o, t) => E.vehValueAt(V(o), t);
  const near = (a, b, tol = 0.01) => expect(Math.abs(a / b - 1)).toBeLessThanOrEqual(tol);
  const rows = [
    ['$40k new sedan', { type: 'car', price: 40000 }, [32944, 25937, 21561, 14335]],
    ['$2M new hypercar', { type: 'car', price: 2e6 }, [1928000, 1840330, 1774667, 1637165]],
    ['$60k pickup 3 yrs old', { type: 'truck', price: 60000, age: 3 }, [53436, 44492, 37045, 25161]],
    ['$500k new boat', { type: 'boat', price: 5e5 }, [420000, 351540, 313925, 249369]],
    ['$50k new EV', { type: 'car', kind: 'ev', price: 5e4 }, [37764, 26877, 20697, 11638]],
    ['$15k new motorcycle', { type: 'motorcycle', price: 15000 }, [13050, 10805, 9146, 6712]],
  ];
  rows.forEach(([n, o, exp]) => it('spec row ' + n + ' after 1/3/5/10 years (within 1%)', () => [1, 3, 5, 10].forEach((t, i) => near(val(o, t), exp[i]))));
  it('year-by-year rates of each table row (new, price chosen so the car multipliers are 1)', () => {
    const first = (o) => 1 - val(o, 1) / o.price;
    expect(first({ type: 'other', price: 1e5 })).toBeCloseTo(0.18, 9);
    expect(first({ type: 'car', price: 45000 })).toBeCloseTo(0.18, 9);
    expect(first({ type: 'motorcycle', price: 1e4 })).toBeCloseTo(0.13, 9);
    expect(first({ type: 'boat', price: 1e5 })).toBeCloseTo(0.15, 9);
    expect(first({ type: 'boat', price: 1e6 })).toBeCloseTo(0.16, 9);
    expect(first({ type: 'boat', price: 2e6 })).toBeCloseTo(0.18, 9);
    expect(first({ type: 'boat', kind: 'sail', price: 1e5 })).toBeCloseTo(0.15 * 0.85, 9);
    expect(first({ type: 'atv', price: 1e4 })).toBeCloseTo(0.13, 9);
    expect(first({ type: 'jetski', price: 1e4 })).toBeCloseTo(0.13, 9);
    expect(first({ type: 'rv', kind: 'A', price: 1e5 })).toBeCloseTo(0.2, 9);
    expect(first({ type: 'rv', kind: 'B', price: 1e5 })).toBeCloseTo(0.15, 9);
    expect(first({ type: 'rv', kind: 'C', price: 1e5 })).toBeCloseTo(0.18, 9);
    expect(first({ type: 'trailer', kind: 'travel', price: 1e4 })).toBeCloseTo(0.2, 9);
    expect(first({ type: 'trailer', kind: 'fifth', price: 1e4 })).toBeCloseTo(0.2, 9);
    /* years 2, 6-10 and 11+ of one row (RV class A: 7, 5, 4) */
    const a = { type: 'rv', kind: 'A', price: 1e5 };
    expect(val(a, 2) / val(a, 1)).toBeCloseTo(0.93, 9);
    expect(val(a, 7) / val(a, 6)).toBeCloseTo(0.95, 9);
    expect(val(a, 12) / val(a, 11)).toBeCloseTo(0.96, 9);
    const f = { type: 'trailer', kind: 'fifth', price: 1e4 };
    expect(val(f, 8) / val(f, 7)).toBeCloseTo(0.88, 9);
  });
  it('floors: worth never goes below the floor share of the new price', () => {
    [['motorcycle', '', 1e4, 0.15], ['boat', 'power', 1e5, 0.3], ['boat', 'power', 2e6, 0.2], ['jetski', '', 1e4, 0.25], ['rv', 'A', 1e5, 0.15], ['rv', 'B', 1e5, 0.2], ['rv', 'C', 1e5, 0.15], ['trailer', 'travel', 1e4, 0.1], ['other', '', 2e4, 0.08], ['car', 'gas', 1e5, 0.08], ['car', 'gas', 3e5, 0.3], ['car', 'gas', 1e6, 0.45], ['car', 'gas', 3e6, 0.6]].forEach(([type, kind, price, fl]) =>
      expect(val({ type, kind, price }, 80) / price).toBeCloseTo(fl, 6));
  });
  it('car rates are capped at 40% a year (sports/EV extremes, many miles)', () => {
    const v = { type: 'car', kind: 'ev', price: 80000, miles: 200000 };
    expect(1 - val(v, 1) / 80000).toBeCloseTo(0.4, 9);
  });
  it('the price multiplier m is linear in ln(P), flat past both ends', () => {
    const y1 = (P) => (1 - val({ type: 'car', price: P }, 1) / P) / 0.18;
    expect(y1(10000)).toBeCloseTo(0.9, 9);
    expect(y1(25000)).toBeCloseTo(0.9, 9);
    expect(y1(45000)).toBeCloseTo(1, 9);
    expect(y1(80000)).toBeCloseTo(1.25, 9);
    expect(y1(150000)).toBeCloseTo(1.4, 9);
    expect(y1(300000)).toBeCloseTo(0.9, 9);
    expect(y1(1e6)).toBeCloseTo(0.5, 9);
    expect(y1(2e6)).toBeCloseTo(0.2, 9);
    expect(y1(5e6)).toBeCloseTo(0.2, 9);
    const P = 60000, mid = 1 + (0.25 * Math.log(P / 45000)) / Math.log(80000 / 45000);
    expect(y1(P)).toBeCloseTo(mid, 9);
  });
  it('car kind multipliers k: gas 1, hybrid .9, EV 1.3, pickup .85, sports .5', () => {
    const y1 = (o) => (1 - val(Object.assign({ price: 45000 }, o), 1) / 45000) / 0.18;
    expect(y1({ type: 'car', kind: 'gas' })).toBeCloseTo(1, 9);
    expect(y1({ type: 'car', kind: 'hybrid' })).toBeCloseTo(0.9, 9);
    expect(y1({ type: 'car', kind: 'ev' })).toBeCloseTo(1.3, 9);
    expect(y1({ type: 'truck' })).toBeCloseTo(0.85, 9);
    expect(y1({ type: 'car', kind: 'sports' })).toBeCloseTo(0.5, 9);
  });
  it('a used car: P = price / R(age) with the base rates, then m and k apply to the years ahead', () => {
    const o = { type: 'car', price: 20000, age: 2 }, P = 20000 / (0.82 * 0.88);
    const m = (E.vehModel(V(o)).tb.m);
    expect(E.vehModel(V(o)).P).toBeGreaterThan(20000);
    expect(E.vehModel(V(o)).P).toBeCloseTo(20000 / Math.max(0.82 * 0.88, 0.08), 0);
    expect(m).toBeCloseTo(0.9 + 0.1 * 0, 1); /* P about 27.7k: just above the 25k point */
    expect(val(o, 1) / 20000).toBeCloseTo(1 - (0.11 * E.vehModel(V(o)).tb.m), 9);
    expect(P).toBeGreaterThan(25000);
  });
  it('a collector loses nothing; a typed negative % is a gain', () => {
    expect(val({ type: 'car', price: 1e5, coll: true }, 10)).toBe(1e5);
    expect(val({ type: 'car', price: 1e5, coll: true, dep: -5 }, 2)).toBeCloseTo(1e5 * 1.05 * 1.05, 6);
    expect(E.vehAuto(V({ type: 'car', price: 1e5, coll: true })).avg).toBe(0);
  });
  it('a typed %/yr overrides everything (owned years count, age does not)', () => {
    const o = { type: 'car', price: 100000, dep: 10, owned: 2, age: 5, miles: 90000 };
    expect(E.vehCalc(V(o), 0).value).toBeCloseTo(81000, 6);
    expect(E.vehCalc(V(o), 3).value).toBeCloseTo(100000 * Math.pow(0.9, 5), 6);
    expect(E.vehCalc(V(Object.assign({}, o, { dep: 0 })), 3).value).toBe(100000);
  });
  it('auto: years owned moves along the same curve; the age when bought shifts the start of it', () => {
    const o = { type: 'car', price: 40000 };
    expect(E.vehCalc(V(Object.assign({ owned: 2 }, o)), 0).value).toBeCloseTo(val(o, 2), 6);
    expect(E.vehCalc(V(Object.assign({ owned: 2 }, o)), 3).value).toBeCloseTo(val(o, 5), 6);
  });
  it('miles a year: +1 point per 5,000 over 12,000, -1 per 5,000 under, never below 0', () => {
    const y1 = (mi) => 1 - val({ type: 'motorcycle', price: 1e4, miles: mi }, 1) / 1e4;
    expect(y1(12000)).toBeCloseTo(0.13, 9);
    expect(y1(17000)).toBeCloseTo(0.14, 9);
    expect(y1(7000)).toBeCloseTo(0.12, 9);
    expect(y1(0)).toBeCloseTo(0.13 - 0.0240, 9);
    expect(y1(null)).toBeCloseTo(0.13, 9);
    expect(1 - val({ type: 'motorcycle', price: 1e4, miles: 0 }, 5) / 1e4).toBeGreaterThan(0);
  });
  it('saved vehicles: a typed number is kept; the old flat default (never typed) becomes automatic; blank is automatic', () => {
    expect(E.vehClean({ id: 'a', type: 'car', dep: 15 }).dep).toBe(null);
    expect(E.vehClean({ id: 'a', type: 'car', dep: 12 }).dep).toBe(12);
    expect(E.vehClean({ id: 'a', type: 'car', dep: 15, ver: 2 }).dep).toBe(15);
    expect(E.vehClean({ id: 'a', type: 'car' }).dep).toBe(null);
    expect(E.vehClean({ id: 'a', type: 'car', dep: '' }).dep).toBe(null);
    expect(E.vehClean(E.vehClean({ id: 'a', type: 'boat', dep: 8 })).dep).toBe(null);
    expect(E.vehClean({ id: 'a', type: 'car', dep: 0 }).dep).toBe(0);
    expect(E.vehClean({ id: 'a', type: 'car', kind: 'zzz' }).kind).toBe('gas');
    expect(E.vehClean({ id: 'a', type: 'rv' }).kind).toBe('C');
    expect(E.vehClean({ id: 'a', type: 'boat' }).kind).toBe('power');
  });
  it('card, headline and timeline share one value function (vehSeries equals vehCalc month by month)', () => {
    const L = E.vehList([{ id: 'a', type: 'car', price: 40000, down: 5000, owned: 1 }, { id: 'b', type: 'rv', kind: 'A', price: 200000, down: 20000, age: 2 }, { id: 'c', type: 'car', price: 50000, dep: 7 }]);
    const vs = E.vehSeries(L, 120);
    [0, 7, 36, 120].forEach((t) => expect(vs.nw[t]).toBeCloseTo(L.reduce((x, v) => x + E.vehCalc(v, t / 12).nw, 0), 6));
  });
  it('the automatic hint names the kind and tier', () => {
    const a = E.vehAuto(V({ type: 'car', price: 40000 }));
    expect(Math.round(a.avg)).toBe(12);
    expect(a.tier).toMatch(/Car, gas, \$40k/);
    expect(E.vehAuto(V({ type: 'boat', price: 5e5 })).tier).toMatch(/\$150k to \$1\.5M/);
  });
});
