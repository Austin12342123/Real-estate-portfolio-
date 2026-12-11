/* CAL2: the calculator engine (E.calc): parser, floating point, errors, time value of money, cash flows, growth, interest. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const C = require(V4 + 'engine.js').calc;
const v = (s, o) => C.evalExpr(s, o).v;
describe('CAL2 expression parser', () => {
  it('operator precedence and unary minus', () => {
    expect(v('2+3*4')).toBe(14);
    expect(v('(2+3)*4')).toBe(20);
    expect(v('-2^2')).toBe(-4);
    expect(v('2^3^2')).toBe(512);
    expect(v('2^-1')).toBe(0.5);
    expect(v('10-4-3')).toBe(3);
    expect(v('100/4/5')).toBe(5);
    expect(v('2×3÷4−1')).toBe(0.5);
    expect(v('2(3+4)')).toBe(14);
    expect(v('2pi')).toBeCloseTo(6.283185307, 8);
  });
  it('floating point: 0.1+0.2 is 0.3, 0.1*3 is 0.3, 1/3 is 12 digits', () => {
    expect(v('0.1+0.2')).toBe(0.3);
    expect(v('0.1*3')).toBe(0.3);
    expect(v('1.1+2.2')).toBe(3.3);
    expect(C.fmt(v('0.1+0.2'))).toBe('0.3');
    expect(C.fmt(v('1/3'))).toBe('0.333333333333');
  });
  it('percent: alone it is /100, after + or - it is a share of the number before', () => {
    expect(v('50%')).toBe(0.5);
    expect(v('200+10%')).toBe(220);
    expect(v('200-10%')).toBe(180);
    expect(v('200*10%')).toBe(20);
  });
  it('parentheses: a missing close is closed, a stray close is an error', () => {
    expect(v('(2+3')).toBe(5);
    expect(C.evalExpr('2+3)').ok).toBe(false);
    expect(C.evalExpr('()').ok).toBe(false);
  });
  it('half-typed input is "incomplete", not an error', () => {
    for (const s of ['', '5+', '5*', '(', 'sin(']) expect(C.evalExpr(s)).toEqual({ ok: false, err: 'incomplete' });
  });
  it('division by zero and domain errors give a sentence, never Infinity/NaN', () => {
    for (const s of ['5/0', '1/(2-2)', '0^-1']) expect(C.evalExpr(s)).toEqual({ ok: false, err: 'Cannot divide by zero' });
    expect(C.evalExpr('sqrt(-1)').ok).toBe(false);
    expect(C.evalExpr('ln(0)').ok).toBe(false);
    expect(C.evalExpr('log(-5)').ok).toBe(false);
    expect(C.evalExpr('10^400').ok).toBe(false);
    expect(C.evalExpr('abc').ok).toBe(false);
    expect(C.evalExpr('2**3').ok).toBe(false);
  });
  it('factorial: 0..170 whole numbers only', () => {
    expect(v('0!')).toBe(1);
    expect(v('5!')).toBe(120);
    expect(v('10!')).toBe(3628800);
    expect(C.evalExpr('170!').ok).toBe(true);
    expect(C.evalExpr('171!').ok).toBe(false);
    expect(C.evalExpr('2.5!').ok).toBe(false);
    expect(C.evalExpr('(-1)!').ok).toBe(false);
  });
  it('scientific functions, degrees and radians', () => {
    expect(v('sqrt(16)')).toBe(4);
    expect(v('ln(e)')).toBe(1);
    expect(v('log(1000)')).toBe(3);
    expect(v('e^2')).toBeCloseTo(7.389056099, 8);
    expect(v('abs(-3.5)')).toBe(3.5);
    expect(v('sin(30)')).toBe(0.5);
    expect(v('sin(180)')).toBe(0);
    expect(v('cos(90)')).toBe(0);
    expect(v('cos(60)')).toBe(0.5);
    expect(v('tan(45)')).toBe(1);
    expect(C.evalExpr('tan(90)').ok).toBe(false);
    expect(v('sin(pi/2)', { angle: 'rad' })).toBe(1);
    expect(v('cos(pi)', { angle: 'rad' })).toBe(-1);
    expect(v('sin(pi)', { angle: 'rad' })).toBe(0);
    expect(v('asin(1)')).toBe(90);
    expect(v('ans*2', { ans: 21 })).toBe(42);
  });
  it('is not eval: code is rejected', () => {
    for (const s of ['alert(1)', 'process.exit()', 'constructor', '1;2', '[1]']) expect(C.evalExpr(s).ok).toBe(false);
  });
  it('fmt: commas, no trailing zeros, e-notation for huge numbers, no -0', () => {
    expect(C.fmt(1234567.5, { group: true })).toBe('1,234,567.5');
    expect(C.fmt(-1234.5, { group: true })).toBe('-1,234.5');
    expect(C.fmt(-0)).toBe('0');
    expect(C.fmt(1e21)).toBe('1e+21');
    expect(C.fmt(NaN)).toBe('');
  });
});
describe('CAL2 time value of money', () => {
  it('30 year 6% $300,000 loan: payment 1798.65', () => {
    const r = C.tvm('pmt', { n: 360, iy: 6, pv: 300000, fv: 0, ppy: 12 });
    expect(r.ok).toBe(true);
    expect(r.v).toBeCloseTo(-1798.65, 2);
  });
  it('FV of $1000 at 5% for 10 years is 1628.89', () => {
    expect(C.tvm('fv', { n: 10, iy: 5, pv: -1000, pmt: 0, ppy: 1 }).v).toBeCloseTo(1628.89, 2);
  });
  it('PV, N and I/Y invert the same loan', () => {
    expect(C.tvm('pv', { n: 360, iy: 6, pmt: -1798.65, fv: 0, ppy: 12 }).v).toBeCloseTo(300000, -1);
    expect(C.tvm('n', { iy: 6, pv: 300000, pmt: -1798.65, fv: 0, ppy: 12 }).v).toBeCloseTo(360, 0);
    expect(C.tvm('iy', { n: 360, pv: 300000, pmt: -1798.65, fv: 0, ppy: 12 }).v).toBeCloseTo(6, 3);
    expect(C.tvm('iy', { n: 10, pv: -1000, pmt: 0, fv: 1628.89, ppy: 1 }).v).toBeCloseTo(5, 3);
  });
  it('payments at the start of the period: annuity due is smaller by 1+i', () => {
    const end = C.tvm('pmt', { n: 12, iy: 12, pv: 1000, fv: 0, ppy: 12 }).v,
      beg = C.tvm('pmt', { n: 12, iy: 12, pv: 1000, fv: 0, ppy: 12, begin: true }).v;
    expect(beg).toBeCloseTo(end / 1.01, 6);
  });
  it('0% rate is straight division; savings plan FV', () => {
    expect(C.tvm('pmt', { n: 10, iy: 0, pv: 1000, fv: 0, ppy: 1 }).v).toBeCloseTo(-100, 8);
    expect(C.tvm('fv', { n: 120, iy: 6, pv: 0, pmt: -100, ppy: 12 }).v).toBeCloseTo(16387.93, 2);
  });
  it('missing boxes and impossible inputs are errors with a reason', () => {
    expect(C.tvm('pmt', { n: 360, iy: 6, pv: NaN, fv: 0, ppy: 12 }).ok).toBe(false);
    expect(C.tvm('pmt', { n: 0, iy: 6, pv: 1, fv: 0, ppy: 12 }).ok).toBe(false);
    expect(C.tvm('n', { iy: 0, pv: 1000, pmt: 0, fv: 0, ppy: 12 }).ok).toBe(false);
  });
});
describe('CAL2 cash flows, growth and interest', () => {
  it('NPV at 8% of -1000, 300, 400, 500 is 17.63', () => {
    expect(C.npv(8, [-1000, 300, 400, 500])).toBeCloseTo(17.63, 2);
    expect(C.npv(0, [-1000, 300, 400, 500])).toBe(200);
  });
  it('IRR of -1000, 300, 400, 500 is 8.90%, and NPV at the IRR is zero', () => {
    const r = C.irr([-1000, 300, 400, 500]);
    expect(r).toBeCloseTo(8.896, 2);
    expect(Math.abs(C.npv(r, [-1000, 300, 400, 500]))).toBeLessThan(1e-6);
    expect(C.irr([-100, 110])).toBeCloseTo(10, 6);
    expect(C.irr([-100, -50])).toBe(null);
    expect(C.irr([100, 50])).toBe(null);
    expect(C.irr([-1000, 500, 500, 500])).toBeCloseTo(23.375, 2);
  });
  it('CAGR: 100 to 200 over 5 years is 14.87%', () => {
    expect(C.cagr(100, 200, 5)).toBeCloseTo(14.87, 2);
    expect(C.cagr(0, 200, 5)).toBe(null);
    expect(C.cagr(100, 200, 0)).toBe(null);
  });
  it('percent change, simple and compound interest', () => {
    expect(C.pctChange(80, 100)).toBe(25);
    expect(C.pctChange(100, 80)).toBe(-20);
    expect(C.pctChange(0, 5)).toBe(null);
    expect(C.simpleInterest(1000, 5, 10)).toBe(500);
    expect(C.compoundInterest(1000, 5, 10, 1)).toBeCloseTo(628.89, 2);
    expect(C.compoundInterest(1000, 5, 10, 12)).toBeCloseTo(647.01, 2);
  });
});
