/* Accuracy audit regression checks: default property tax and insurance must match the real-world figures the app itself cites
   (15-state-defaults.js: Tax Foundation Facts & Figures 2026 Table 33, US effective rate 0.90% of value; Bankrate 2025-08-25 press release, national average
   homeowners premium $2,470 a year for $300,000 of dwelling coverage). Before the fix: a new home defaulted to $300/mo tax (1.20%/yr) and $110/mo insurance ($1,320/yr). */
import { describe, it, expect } from 'vitest';
const E = require('../../prototype/v4/engine.js');
describe('acc-audit default tax and insurance', () => {
  it('a new home (no state) starts near the US average tax rate and insurance premium', () => {
    const h = E.newHouse({});
    expect(h.price).toBe(300000);
    expect(Math.abs((h.tax * 12) / h.price * 100 - 0.9)).toBeLessThanOrEqual(0.05); /* 0.90% +- 0.05 */
    expect(Math.abs(h.ins * 12 - 2470) / 2470).toBeLessThanOrEqual(0.05); /* $2,470/yr +- 5% */
  });
  it('a state with no published premium uses the national average scaled by price, not the old flat $110', () => {
    const d = E.stateDefaults('GA', 300000);
    expect(d.ins).not.toBeNull();
    expect(Math.abs(d.ins * 12 - 2470) / 2470).toBeLessThanOrEqual(0.05);
    expect(E.stateDefaults('GA', 600000).ins).toBeGreaterThan(d.ins);
    expect(E.stateDefaults('FL', 300000).ins).toBe(Math.round(5735 / 12 / 5) * 5); /* published states unchanged */
  });
});
