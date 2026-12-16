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
/* INT5: a plan where an owned business can cash out (see the INT3 lender cap block) */
const bizSource = () => {
  const s = seed();
  s.houses = s.houses.filter((h) => ['auto', 'birch', 'linden'].includes(h.id));
  s.houses.find((h) => h.id === 'auto').dp = 75;
  const b = s.houses.find((h) => h.id === 'birch');
  Object.assign(b, { buyIn: 12, price: 1200000, rent: 10800 });
  s.p.cash = 0;
  return s;
};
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
      /* EXPECTATION CHANGE (INT3, E-INT3-5): was newLoan > balance for every loan; a business is now priced at its lender cap (Settings: Max loan vs value (business), 50%),
         where the new loan can be smaller than what it owes, so then the cash-out is refused for that reason. Real estate has no such cap here: it keeps the 75% default and
         the old expectation. INT5 (E-INT5-2) tightened the business branch: was 'any non-empty reason'; now the loan size must be the business limit and a refusal must be
         the cash reason (the new loan does not repay the old one) or the limit reason, nothing else. */
      if (e.type === 'business') {
        const cx = e.options.cashout, s0 = withDue();
        expect(cx.ltv).toBe(Math.min(75, s0.g.capBiz));
        if (cx.ok) expect(cx.newLoan).toBeGreaterThan(e.balance);
        else expect(cx.reason).toMatch(/^At \d+(\.\d+)?% of the value the new loan \(\d+\) does not repay the old loan \(\d+\) and the costs|more than your limit of \d+(\.\d+)?% for a business/);
      } else expect(e.options.cashout.newLoan).toBeGreaterThan(e.balance);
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

/* INT3 (grade B of v114, E-INT3-5): rate and term closing costs + break-even, and the lender cap on a business cash-out. Expected values are recomputed here from the
   amortization formula and the stated rules (2% of the new loan; break-even = costs / monthly saving, rounded up; never when the payment does not go down). */
const pmt = (L, ratePct, n) => { const i = ratePct / 1200; return i ? (L * i) / (1 - Math.pow(1 + i, -n)) : L / n; };
describe('INT3 rate and term costs and break-even', () => {
  it('a balloon refinanced at a lower rate: costs 2% of the balance, break-even = ceil(costs / saving) from the payment formula', () => {
    const s = seed(), h = s.houses.find((x) => x.id === 'maple');
    h.mat = 84; h.refiRate = 4; h.refiTerm = 360;
    const e = E.refiOverview(s).events.find((x) => x.id === 'maple' && x.kind === 'due');
    expect(e).toBeTruthy();
    const rt = e.options.rateterm, oldPay = E.payment(h), newPay = pmt(e.balance, 4, 360), costs = 0.02 * e.balance;
    expect(rt.costs).toBeCloseTo(costs, 6);
    expect(rt.newPay).toBeCloseTo(newPay, 6);
    expect(rt.inPlan).toBe(false);
    expect(e.payBefore - rt.payAfter).toBeCloseTo(oldPay - newPay, 2); /* the plan's own payment change equals the formula's */
    expect(rt.breakEven).toBe(Math.ceil(costs / (oldPay - newPay)));
    expect(rt.breakEven).toBe(4); /* worked example: $1,727.31 / $523.14 a month = 3.3 -> 4 months */
  });
  it('interest-only loans that end: homes get a higher level payment (never breaks even); the 9.5% business saves at the 7.5% refinance rate', () => {
    const s = withDue(), R = E.refiOverview(s);
    const due = R.events.filter((e) => e.kind === 'due');
    expect(due.length).toBe(3);
    for (const e of due) {
      const h = s.houses.find((x) => x.id === e.id), ioPay = E.payment(h) /* the interest-only payment the plan charges (on the loan amount; extra payments lower the balance, not the payment) */, newPay = pmt(e.balance, s.g.refiRate, s.g.refiTerm), costs = 0.02 * e.balance;
      expect(e.options.rateterm.costs).toBeCloseTo(costs, 6);
      expect(e.payBefore - e.options.rateterm.payAfter).toBeCloseTo(ioPay - newPay, 2);
      expect(e.options.rateterm.breakEven).toBe(ioPay - newPay > 0.005 ? Math.ceil(costs / (ioPay - newPay)) : null);
    }
    expect(due.find((e) => e.id === 'maple').options.rateterm.breakEven).toBe(null);
    expect(due.find((e) => e.id === 'auto').options.rateterm.breakEven).toBeGreaterThan(0);
  });
  it('the estimate is not charged in the plan: no cost record and summary costs leave it out', () => {
    const R = E.refiOverview(withDue());
    expect(R.moves.some((m) => m.kind === 'refi-costs' && R.events.find((e) => e.id === m.assetId && e.kind === 'due' && e.method === 'rateterm'))).toBe(false);
    expect(R.sum.costs).toBe(0);
  });
});
describe('INT3 lender cap on cash-outs', () => {
  /* INT5 (E-INT5-2): the seed plan never offers a business as a source (0 of 4 pulls, 0 of 5 ideas), so the check was empty. bizSource() is a plan where the owned
     business CAN cash out: Precision Auto Care with 75% down (owes about a quarter of its value), no savings, and a $1.2M home bought in month 12 that must borrow.
     Proven by mutation (int5 hand-back): refiLtvOf -> REFI_LTV makes the business vanish as a source (cashOutRefi refuses 75%); coCapOf -> Infinity offers it at 75%. */
  it('no business is a cash-out source above Settings business cap (50%); Precision Auto Care is offered, at 50% at most', () => {
    const s = bizSource(), R = E.refiOverview(s);
    const biz = s.houses.filter((h) => h.type === 'business').map((h) => h.id);
    const bp = R.pulls.filter((u) => biz.includes(u.options.cashout.srcId)), bi = R.ideas.filter((x) => biz.includes(x.id));
    expect(bp.map((u) => u.options.cashout.srcId)).toContain('auto');
    expect(bi.map((x) => x.id)).toContain('auto');
    for (const u of bp) { expect(u.options.cashout.ok).toBe(true); expect(u.options.cashout.ltv).toBeLessThanOrEqual(s.g.capBiz); expect(u.options.cashout.ltv).toBe(s.g.capBiz); }
    for (const x of bi) { expect(x.ltv).toBeLessThanOrEqual(s.g.capBiz); expect(x.ltv).toBe(s.g.capBiz); }
    for (const u of R.pulls) if (!biz.includes(u.options.cashout.srcId) && u.options.cashout.ok) expect(u.options.cashout.ltv).toBe(75);
    /* the seed plan, kept as before: nothing above the cap there either */
    const s2 = seed(), R2 = E.refiOverview(s2), b2 = s2.houses.filter((h) => h.type === 'business').map((h) => h.id);
    for (const u of R2.pulls) if (b2.includes(u.options.cashout.srcId)) expect(u.options.cashout.ltv).toBeLessThanOrEqual(s2.g.capBiz);
    for (const x of R2.ideas) if (b2.includes(x.id)) expect(x.ltv).toBeLessThanOrEqual(s2.g.capBiz);
  });
  it('choosing Cash-out for that purchase writes a business record at the limit, never 75%', () => {
    const s = bizSource(), u = E.refiOverview(s).pulls.find((x) => x.options.cashout.srcId === 'auto');
    const r = E.refiSetPull(s, u.id, 'cashout');
    expect(r.ok).toBe(true);
    expect(r.set.find((x) => x.id === 'auto').cashOut.ltv).toBe(s.g.capBiz);
  });
  it('a cash-out above the cap is refused with the Settings name, and Apply refuses it', () => {
    const s = seed(), r = E.cashOutRefi(s, 'auto', { month: 6, ltv: 75 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Max loan vs value \(business\)/);
    expect(E.applyCashOut(s, 'auto', { month: 6, ltv: 75 }).ok).toBe(false);
    s.g.capBiz = 80; /* the person raises the limit: the same cash-out is allowed if cash comes out */
    const r2 = E.cashOutRefi(s, 'auto', { month: 6, ltv: 75 });
    expect(r2.overCap).toBe(false);
  });
  it('a stored record above the cap is skipped by the plan (same as no record) and the page says why', () => {
    const s = seed(), base = E.plan(s);
    const h = s.houses.find((x) => x.id === 'auto');
    h.cashOut = { after: 6, ltv: 75, rate: 7.5, term: 300, costPct: 2 };
    const pl = E.plan(s);
    expect(pl.series.nw[pl.planM]).toBeCloseTo(base.series.nw[base.planM], 6);
    const ev = E.refiOverview(s).events.find((e) => e.id === 'auto' && e.kind === 'cashout');
    expect(ev.ok).toBe(false);
    expect(ev.reason).toMatch(/more than your limit of 50%/);
  });
  it('real estate keeps its 75% default and the Timeline range up to 95% (the business limit applies to businesses only)', () => {
    const s = seed(), r = E.cashOutRefi(s, 'maple', { month: 6 });
    expect(r.ltv).toBe(75);
    expect(r.overCap).toBe(false);
    expect(E.cashOutRefi(s, 'maple', { month: 30, ltv: 90 }).overCap).toBe(false);
  });
});

/* INT5 (grade B+ of v115, E-INT5-1): a stored business cash-out above the business limit is skipped by the plan (v115); every page that shows the plan names it.
   coOverCap lists each such record with the limit used, so the pages say the same thing. Display only: the plan numbers are the v115 ones. */
describe('INT5 cash-outs the plan skips for the business limit', () => {
  it('lists a business record above the limit with its name, asked % and limit, and nothing else', () => {
    const s = seed();
    expect(E.coOverCap(s)).toEqual([]);
    s.houses.find((x) => x.id === 'auto').cashOut = { after: 6, ltv: 75, rate: 7.5, term: 300, costPct: 2 };
    s.houses.find((x) => x.id === 'maple').cashOut = { after: 30, ltv: 90, rate: 7.5, term: 300, costPct: 2 }; /* real estate: no business limit */
    const L = E.coOverCap(s);
    expect(L).toEqual([{ id: 'auto', name: 'Precision Auto Care', ltv: 75, cap: 50 }]);
    s.g.capBiz = 80;
    expect(E.coOverCap(s)).toEqual([]);
  });
  it('the list matches what the plan does: a listed record changes nothing in the plan', () => {
    const s = seed(), base = E.plan(s);
    s.houses.find((x) => x.id === 'auto').cashOut = { after: 6, ltv: 75, rate: 7.5, term: 300, costPct: 2 };
    expect(E.coOverCap(s).length).toBe(1);
    const pl = E.plan(s);
    expect(pl.series.nw[pl.planM]).toBeCloseTo(base.series.nw[base.planM], 6);
  });
});
