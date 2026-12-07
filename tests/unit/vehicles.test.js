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
  it('switch off or no vehicles: the default plan is byte-identical (month 6, 36 buys, NW 316,006,480.80)', () => {
    const S = E.seedPlan(), ref = JSON.stringify(E.plan(S)), refF = JSON.stringify(E.finance(S, E.plan(S)));
    [undefined, null, []].forEach((v) => {
      const S2 = JSON.parse(JSON.stringify(S));
      E.withVeh(S2, v);
      expect(JSON.stringify(E.plan(S2))).toBe(ref);
      expect(JSON.stringify(E.finance(S2, E.plan(S2)))).toBe(refF);
    });
    const pl = E.plan(S), buys = Object.values(pl.purchase).filter(isFinite).sort((x, y) => x - y);
    expect(buys[0]).toBe(6);
    expect(buys.length).toBe(36);
    expect(pl.horizon.nw).toBeCloseTo(316006480.79602623, 0);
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
