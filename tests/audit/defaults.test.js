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
/* E-ACC-3: generated Best available homes and small apartment buildings in a state with a published premium (Florida, Bankrate $5,735 for $300K = 1.91%): insurance at least that average (before the fix: Tampa 1.70%, Jacksonville 1.42% of value) */
describe('acc-audit Best available insurance', () => {
  it('no generated home or 2-80 unit building insures below 90% of its state\'s cited premium (the 0.9-1.1 jitter)', () => {
    const low = [];
    for (const ex of E.bestGenAll()) {
      if (ex.cat !== 'house' && ex.cat !== 'multi') continue;
      const sd = E.STATE_DEFAULTS[ex.region.slice(-2)]; if (sd.insYear == null) continue; const ref = sd.insYear / 300000;
      if (ex.f.ins > 45 && (ex.f.ins * 12) / ex.f.price < ref * 0.9 - 1e-4) low.push(ex.id);
    }
    expect(low.slice(0, 5)).toEqual([]);
  });
});
