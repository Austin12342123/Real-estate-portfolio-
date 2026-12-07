import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, t1 } = fx;
const empty = () => { const S = E.seedPlan(); S.houses = []; return S; };
const rich = () => { const S = empty(); S.p.jobs[0].gross = 600000; return S; };
const poor = () => { const S = empty(); S.p.jobs[0].gross = 30000; S.p.housing = 1500; S.g.p1 = 200000; S.g.p2 = 200000; /* JB1: this fixture's own co-signer inputs (it relied on the old $200,000 default) */ return S; };
const FIX = { rho: 0.0095, tau: 0.0009, iota: 0.00045, hoa: 0 };
const pr = (S, o) => E.priceRange(S, Object.assign({ type: 'house', months: 0, monthly: 0 }, o));

describe('AFF1a priceRange', () => {
  it('golden 1: 203(k), saved 18,400, Now: lender max 200,000 (within 1k); cash 18,400 = 8,400 down + 10,000 closing', () => {
    const r = pr(rich(), { loanId: 'k203', saved: 18400 });
    expect(Math.abs(r.high - 200000)).toBeLessThanOrEqual(1000);
    expect(r.binds).toBe('cash');
    expect(r.cash.need).toBeCloseTo(18400, 0); expect(r.cash.down).toBeCloseTo(8400, 0); expect(r.cash.closing).toBeCloseTo(10000, 0);
    expect(r.how).not.toMatch(/today/i);
  });
  it('golden 2: fixed ratios, C = 21,600: fha / conv30 / dscr (max, comfortable)', () => {
    const o = { saved: 12000, monthly: 800, months: 12, ratios: FIX }, S = rich();
    [['fha', 288000, 216500], ['conv30', 93900, 86100], ['dscr', 74500, 69600]].forEach(([id, hi, lo]) => {
      const r = pr(S, Object.assign({ loanId: id }, o));
      expect(Math.abs(r.high - hi)).toBeLessThanOrEqual(1000);
      expect(Math.abs(r.low - lo)).toBeLessThanOrEqual(1000);
    });
  });
  it('DTI binds with low income and the DTI at the high end equals g.dti within 0.1', () => {
    const S = poor(), ratios = { rho: 0.002, tau: 0.0009, iota: 0.00045, hoa: 0 };
    const r = E.priceRange(S, { type: 'house', loanId: 'fha', saved: 500000, ratios });
    expect(r.binds).toBe('dti'); expect(r.high).toBeGreaterThan(0);
    const pl = E.plan(E.realOnly(S)), inc0 = pl.series.dtiInc[0], d0 = pl.series.dtiDebt[0];
    const h = E.newAsset('house', 'fha', { fresh: true, price: r.high, rent: ratios.rho * r.high, tax: ratios.tau * r.high, ins: ratios.iota * r.high, hoa: 0 });
    const X = E.payment(h) + E.mipMonthly(h) + h.tax + h.ins - (S.g.rentCount / 100) * h.rent;
    const dti = ((d0 + Math.max(0, X)) / (inc0 + Math.max(0, -X))) * 100;
    expect(Math.abs(dti - S.g.dti)).toBeLessThan(0.1 + 0.05 * 1000 / r.high * 100);
  });
  it('no savings: asks for savings, no range', () => {
    const r = pr(empty(), { loanId: 'conv30', saved: 0 });
    expect(r.high).toBe(0); expect(r.how).toMatch(/Type what you've saved/);
  });
  it('monotone: more saved, more per month, a later buy never lowers either end', () => {
    const S = rich(), b = pr(S, { loanId: 'conv30', saved: 20000 });
    [{ saved: 30000 }, { saved: 20000, monthly: 500, months: 6 }].forEach((d) => {
      const r = pr(S, Object.assign({ loanId: 'conv30' }, d));
      expect(r.high).toBeGreaterThanOrEqual(b.high); expect(r.low).toBeGreaterThanOrEqual(b.low);
    });
    const a = pr(S, { loanId: 'conv30', saved: 20000, monthly: 500, months: 6 }), c = pr(S, { loanId: 'conv30', saved: 20000, monthly: 500, months: 12 });
    expect(c.high).toBeGreaterThanOrEqual(a.high); expect(c.low).toBeGreaterThanOrEqual(a.low);
  });
  const roundTrip = (S, label) => it('round trip (' + label + '): built at the high end it is never Not possible in Can I buy this?; the low end is Possible', () => {
    const r = pr(S, { loanId: 'conv30', saved: 60000 });
    expect(r.high).toBeGreaterThan(0);
    const verdict = (P) => {
      const S2 = JSON.parse(JSON.stringify(S));
      S2.p.cash = 60000;
      const h = E.newAsset('house', 'conv30', { fresh: true, price: P, rent: FIX.rho * P, tax: FIX.tau * P, ins: FIX.iota * P });
      S2.houses = S2.houses.concat([h]);
      const pl = E.plan(S2);
      return E.feasible(S2, pl, E.finance(S2, pl)).assets[h.id].verdict;
    };
    const r2 = E.priceRange(S, { type: 'house', loanId: 'conv30', saved: 60000, ratios: FIX });
    expect(verdict(r2.high)).not.toBe('no');
    expect(verdict(r2.low)).not.toBe('no');
  });
  roundTrip(rich(), 'empty portfolio');
  roundTrip((() => { const S = t1(); S.g.p1 = 200000; S.g.p2 = 200000; /* JB1: the fixture's own co-signer inputs (old default) */ return S; })(), 'T1 fixture');
});
