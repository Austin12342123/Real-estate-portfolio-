/* D4-C (Austin's Dec 4 list): D4-10 duplicate '40%' warning, D4-6 red cash flow jumps (engine part), D4-11 Your month steps (engine part).
   D4-10 ROOT CAUSE: E.finance().reasons carries the portfolio-level 'Lenders may decline ... (limit 40%)' AND one 'Lender rule: debt-to-income reaches N% with this loan (limit 40%)' row per planned asset (the feasibility lead rows), so the verdict card repeated the SAME debt-to-income limit message 2 to 16 times.
   Run: npx vitest run tests/d4c */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const E = require(path.resolve(__dirname, '../../prototype/v4/engine.js'));
const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const plans = () => {
  const out = [], rnd = lcg(7);
  for (let i = 0; i < 40; i++) {
    const f = 0.2 + rnd() * 4, S = E.seedPlan();
    S.houses.forEach((h) => { if (rnd() < 0.5) h.price *= f; });
    S.g.dti = [30, 35, 40, 43, 50][i % 5]; S.g.cap = [40, 50, 60, 85][i % 4];
    if (i % 3 === 0) S.p.cash *= rnd();
    out.push(S);
  }
  out.push(E.seedPlan());
  return out;
};
const limitRows = (f) => f.reasons.filter((x) => x.sev !== 'ok' && /debt-to-income|debt payments reach/.test(x.text) && /\(limit \d+%\)/.test(x.text));
describe('D4-10: a debt-to-income limit message shows once in the Finances verdict reasons', () => {
  it('at most ONE non-ok reason carries the debt-to-income "(limit N%)" message, in every sample/random plan', () => {
    let withDup = 0, checked = 0;
    for (const S of plans()) {
      const f = E.finance(S, E.plan(S)), rows = limitRows(f);
      checked++;
      if (rows.length > 1) withDup++;
      expect(rows.length, rows.map((x) => x.text).join(' | ')).toBeLessThanOrEqual(1);
    }
    expect(checked).toBeGreaterThan(10);
  });
  it('no two reasons are identical text', () => {
    for (const S of plans()) { const t = E.finance(S, E.plan(S)).reasons.map((x) => x.text); expect(new Set(t).size).toBe(t.length); }
  });
  it('the one row still names the assets whose loan breaks the limit, and keeps severity worst-of', () => {
    for (const S of plans()) {
      const pl = E.plan(S), f = E.finance(S, pl), fe = f.feas;
      const asset = fe.reasons.filter((x) => x.asset && /debt-to-income reaches/.test(x.text));
      if (!asset.length) continue;
      const rows = limitRows(f); expect(rows.length).toBe(1);
      const names = asset.map((x) => x.text.split(' - ')[0]);
      names.slice(0, 3).forEach((n) => expect(rows[0].text).toContain(n));
      const worst = asset.some((x) => x.sev === 'bad') ? 'bad' : 'warn';
      if (worst === 'bad') expect(rows[0].sev).toBe('bad');
    }
  });
});
describe('D4-6: cash flow jumps (engine)', () => {
  const S0 = E.seedPlan(), pl0 = E.plan(S0), f0 = E.finance(S0, pl0), R = f0.series;
  it('the threshold is documented: at least 10% and $200 a month, month over month, on the left-over series', () => {
    expect(E.CF_JUMP.pct).toBe(10); expect(E.CF_JUMP.min).toBe(200);
    const js = E.cashFlowJumps(S0, pl0, f0);
    expect(js.length).toBeGreaterThanOrEqual(5);
    for (const j of js) {
      expect(j.drop).toBeGreaterThanOrEqual(200 - 1e-9);
      expect(j.drop).toBeGreaterThanOrEqual(0.1 * Math.max(Math.abs(j.from), 1) - 1e-9);
      expect(j.from).toBeCloseTo(R.net[j.month - 1], 6); expect(j.to).toBeCloseTo(R.net[j.last], 6);
    }
  });
  it('every month with a qualifying drop is listed (no misses, no extras)', () => {
    const want = []; for (let t = 1; t <= f0.T; t++) { const d = R.net[t - 1] - R.net[t]; if (d >= 200 && d >= 0.1 * Math.max(Math.abs(R.net[t - 1]), 1)) want.push(t); }
    const got = []; E.cashFlowJumps(S0, pl0, f0).forEach((j) => { for (let t = j.month; t <= j.last; t++) got.push(t); });
    expect(got).toEqual(want);
  });
  it('a purchase month names the asset bought, a tiny drop on a huge cash flow is not a jump', () => {
    const js = E.cashFlowJumps(S0, pl0, f0), buy = js.find((j) => /you buy/.test(j.why));
    expect(buy).toBeTruthy();
    const h = S0.houses.find((x) => pl0.purchase[x.id] >= buy.month && pl0.purchase[x.id] <= buy.last); expect(buy.why).toContain(h.addr);
    expect(js.some((j) => j.month === 322 || j.month === 323)).toBe(false); /* -$10,921 of $1.76M is 0.6% */
  });
});
