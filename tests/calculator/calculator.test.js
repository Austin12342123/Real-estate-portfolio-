/* RN1: calculator payment maths, header markup and the Settings rename (browser behaviour: tests/calculator/e2e/calculator.e2e.js). */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const app = fs.readFileSync(V4 + 'app.js', 'utf8');
describe('RN1', () => {
  it('level payment: $250,000 at 6.5% over 30 years is $1,580.17 a month', () => {
    expect(E.pmt(250000, 0.065 / 12, 360)).toBeCloseTo(1580.17, 2);
  });
  it('calcPay guards: tiny/huge terms and blank/negative inputs give no payment, never Infinity or NaN', () => {
    const m = app.match(/const calcPay = [\s\S]*?\n  \};/);
    expect(m).toBeTruthy();
    const calcPay = new Function('E', m[0] + '; return calcPay;')(E);
    for (const bad of [[1000, 5, 0.01], [1000, 5, 1e9], [0, 5, 10], ['', 5, 10], [-5, 5, 10], [1000, -1, 10], [1000, 5, '']]) expect(calcPay(...bad)).toBe(null);
    expect(calcPay(1000, 0, 1).pay).toBeCloseTo(83.33, 2);
    const ok = calcPay(250000, 6.5, 30);
    expect(ok.pay).toBeCloseTo(1580.17, 2);
    expect(Number.isFinite(ok.total) && Number.isFinite(ok.interest)).toBe(true);
  });
  it('the bundle has the calculator, the header tabs and no Assumptions label', () => {
    expect(app).toContain('data-calc-open');
    expect(app).toContain('data-testid="page-tabs"');
    expect(app).toContain('<h2>Settings</h2>');
    expect(app).not.toContain('<h2>Assumptions</h2>');
  });
  it('keeps the #assumptions link working', () => {
    expect(app).toContain("'#assumptions'");
  });
});
