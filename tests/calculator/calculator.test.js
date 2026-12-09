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
