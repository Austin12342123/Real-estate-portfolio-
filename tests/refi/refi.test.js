/* REFI1 unit tests: the Refinances page's engine (src/engine/58b-refi-overview.js).
   Austin (Dec 13): an overview of the refinances the plan needs, how each works, and a choice of method per refinance, linked to the finance feature.
   Run: npx vitest run tests/refi */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const path = require('path');
const E = require(process.env.ENGINE_PATH || path.join(__dirname, '../../prototype/v4/engine.js'));
const clone = (s) => JSON.parse(JSON.stringify(s));
const seed = () => E.normalize(E.seed());
/* three owned or early houses switched to 5-year interest-only loans, so their loans come due inside the plan */
const withDue = () => {
  const s = seed();
  s.houses.slice(0, 3).forEach((h) => { h.io = true; h.term = 60; });
  return s;
};

describe('overview', () => {
  it('the seed plan has no loan coming due and borrows on the line for its purchases', () => {
    const R = E.refiOverview(seed());
    expect(R.sum.due).toBe(0);
    expect(R.sum.pulls).toBeGreaterThan(0);
    expect(R.pulls.every((x) => x.method === 'line')).toBe(true);
    expect(R.line.peak).toBeGreaterThan(0);
    expect(Object.keys(R.methods).sort()).toEqual(['cashout', 'line', 'rateterm']);
  });
  it('a loan whose interest-only period ends inside the plan shows as a refinance, with both methods priced', () => {
    const R = E.refiOverview(withDue());
    const due = R.events.filter((e) => e.kind === 'due');
    expect(due.length).toBeGreaterThan(0);
    for (const e of due) {
      expect(e.method).toBe('rateterm');
      expect(e.balance).toBeGreaterThan(0);
      expect(e.options.rateterm.newLoan).toBeCloseTo(e.balance, 0);
      expect(e.options.cashout.newLoan).toBeGreaterThan(e.balance);
      expect(e.month).toBeLessThanOrEqual(R.T);
    }
    expect(R.sum.due).toBe(due.length);
  });
  it('the overview does not change the portfolio it reads', () => {
    const s = withDue(); const before = JSON.stringify(s);
    E.refiOverview(s);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('every money move is a transfer-shaped record the accounts feature can carry later', () => {
    const R = E.refiOverview(withDue());
    expect(R.moves.length).toBeGreaterThan(0);
    for (const m of R.moves) {
      expect(typeof m.id).toBe('string');
      expect(['refi-payoff', 'refi-costs', 'refi-cash', 'line-draw']).toContain(m.kind);
      expect(m.amount).toBeGreaterThan(0);
      expect(m.status).toBe('planned');
      expect(m.account).toBe(null);
      expect(m.from && m.from.kind).toBeTruthy();
      expect(m.to && m.to.kind).toBeTruthy();
    }
    expect(new Set(R.moves.map((m) => m.id)).size).toBe(R.moves.length);
  });
});

describe('choosing a method', () => {
  it('cash-out on a loan that comes due writes a cash-out record at the due month, and rate and term removes it', () => {
    const s = withDue();
    const e = E.refiOverview(s).events.find((x) => x.kind === 'due');
    const r = E.refiSetMethod(s, e.id, 'cashout');
    expect(r.ok).toBe(true);
    expect(r.cashOut).toBeTruthy();
    const h = s.houses.find((x) => x.id === e.id);
    h.cashOut = r.cashOut;
    const R2 = E.refiOverview(s);
    expect(R2.events.find((x) => x.id === e.id && x.kind === 'due').method).toBe('cashout');
    const back = E.refiSetMethod(s, e.id, 'rateterm');
    expect(back.ok).toBe(true);
    expect(back.cashOut).toBe(undefined);
  });
  it('paying a down payment with a cash-out tags the record with the purchase, and normalize keeps the tag', () => {
    const s = seed();
    const R = E.refiOverview(s);
    const p = R.pulls.find((x) => x.options.cashout && x.options.cashout.ok !== false && x.options.cashout.srcId);
    expect(p).toBeTruthy();
    const r = E.refiSetPull(s, p.id, 'cashout');
    expect(r.ok).toBe(true);
    for (const x of r.set) s.houses.find((h) => h.id === x.id).cashOut = x.cashOut;
    const src = s.houses.find((h) => h.id === p.options.cashout.srcId);
    expect(src.cashOut.for).toBe(p.id);
    expect(E.normalize(clone(s)).houses.find((h) => h.id === src.id).cashOut.for).toBe(p.id);
    expect(E.refiOverview(s).pulls.find((x) => x.id === p.id).method).toBe('cashout');
    const off = E.refiSetPull(s, p.id, 'line');
    expect(off.ok).toBe(true);
    expect(off.set.every((x) => x.cashOut === undefined)).toBe(true);
  });
  it('a cash-out source has been held at least 6 months, closes by the purchase, and a refused cash-out says why', () => {
    const s = seed(); const R = E.refiOverview(s); const pl = E.plan(s);
    for (const p of R.pulls) {
      const c = p.options.cashout;
      if (c.ok === false) { expect(c.reason.length).toBeGreaterThan(0); continue; }
      expect(c.month).toBeLessThanOrEqual(p.month);
      const bought = pl.purchase && pl.purchase[c.srcId] !== undefined ? pl.purchase[c.srcId] : null;
      if (bought !== null) expect(c.month - bought).toBeGreaterThan(5);
    }
  });
  it('an unknown asset or method is refused without changing anything', () => {
    const s = seed(); const before = JSON.stringify(s);
    expect(E.refiSetMethod(s, 'nope', 'cashout').ok).toBe(false);
    expect(E.refiSetPull(s, 'nope', 'cashout').ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });
});
