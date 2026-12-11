import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const TLM = require('../../data/timeline.js');
const S0 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); return S; };
const TODAY = new Date(2026, 11, 2);

describe('D4-13 the longer plan behind the Timeline', () => {
  for (const u of ['today', 'future']) {
    it('planWide (' + u + ') is the same plan: every month the two share has the same figures, 10 more years after', () => {
      const S = S0(), a = E.planIn(S, u, 240), w = E.planWide(S, u, 240, a);
      expect(w.planM).toBeGreaterThanOrEqual(a.planM + 120);
      expect(w.T).toBeGreaterThanOrEqual(a.planM + 120);
      expect(JSON.stringify(w.purchase)).toBe(JSON.stringify(a.purchase));
      for (const k of Object.keys(a.series)) for (let t = 0; t <= Math.min(a.T, a.planM); t++) expect(w.series[k][t]).toBeCloseTo(a.series[k][t], 4);
    });
  }
  it('the plan, the cards and the Plan checks keep the plain plan (no number moves)', () => {
    const S = S0(), a = E.plan(S);
    E.planWide(S, 'today', 0, a);
    expect(E.plan(S).T).toBe(a.T);
    expect(JSON.stringify(E.finance(S, E.plan(S)).kpis)).toBe(JSON.stringify(E.finance(S, a).kpis));
  });
  it('the Timeline model runs 10 years past the plan end and keeps every earlier year the same', () => {
    const S = S0(), pl = E.planIn(S, 'today', 0), w = E.planWide(S, 'today', 0, pl);
    const M0 = TLM.model(S, pl, TODAY, {}), M1 = TLM.model(S, pl, TODAY, {}, w);
    expect(M1.show).toBe(M0.show + 10);
    M0.years.forEach((y, i) => expect(M1.years[i]).toEqual(y));
    expect(M1.order).toEqual(M0.order);
  });
  it('the cash flow a month at any month of the wide plan is the engine figure (nwAtMonth), job pay included', () => {
    const S = S0(), w = E.planWide(S, 'today', 0), m = w.planM - 5;
    const r = E.nwAtMonth(S, w, m);
    expect(isFinite(r.cf)).toBe(true);
    expect(r.cf).toBeCloseTo(w.at(m).cf + (((w.jobs || {}).net || [])[m] || 0), 4);
  });
});
