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
