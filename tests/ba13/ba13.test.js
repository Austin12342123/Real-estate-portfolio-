/* BA13 + BA11 (Austin): "Every best available example should instead show the finances behind each asset. For a home it would show the total cash needed, value add, rent, etc" and the per-card buy timeline
   (loan terms, refinance: when, cash back, 2% closing costs; buying 3 months earlier / later; a small timeline in months from today). E.bestFinances(S, r) is checked against an independent oracle: the example added the
   way Add to plan adds it (E.bestAsset + E.register, pushed LAST) and the live plan read like the asset page (pl.V[id], E.needFor) and Can I buy this? (E.feasible criteria 'funding' and 'cashflow').
   Run: npx vitest run tests/ba13 */
import { describe, it, expect, beforeAll } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const plan2 = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; return S; };
const plan6 = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); return S; };
const money = (t) => { const m = /(−|-)?\$([\d,]+(?:\.\d+)?)/.exec(String(t)); return m ? (m[1] ? -1 : 1) * +m[2].replace(/,/g, '') : NaN; };
/* the Add to plan path, then the numbers the asset page and Can I buy this? show */
function added(S, r) {
  const T = JSON.parse(JSON.stringify(S)), h = E.bestAsset(r.ex);
  E.register(T, h); T.houses.push(h);
  const pl = E.planR(T), v = pl.V[h.id], A = E.feasible(T, pl.raw || pl).assets[h.id];
  return { T, h, v, need: E.needFor(T, h), close: E.needClose(T, h), trustNeed: pl.trust[h.id].need, month: pl.purchase[h.id], A };
}
const crit = (A, id) => (A && A.criteria.find((c) => c.id === id)) || null;
let lists = [];
beforeAll(() => {
  E.bestGenEnable(false); /* the hand-curated pool (fast and stable); the generated examples go through the same functions */
  for (const S of [plan2(), plan6()]) {
    for (const t of ['house', 'multi', 'commercial', 'business']) {
      const R = E.bestAvailable(S, { types: [t], limit: 4, maxScan: 30, includeInfeasible: true });
      lists.push({ S, t, list: R.list.slice(0, 3) });
    }
  }
}, 300000);
describe('BA13 the finances behind a card', () => {
  it('E.bestFinances is exported and returns the four groups with plain lines', () => {
    expect(typeof E.bestFinances).toBe('function');
    for (const { S, t, list } of lists) {
      expect(list.length, t).toBeGreaterThan(0);
      for (const r of list) {
        const F = E.bestFinances(S, r);
        expect(F.groups.map((g) => g.id)).toEqual(['buy', 'value', 'month', 'loan']);
        expect(F.kind).toBe(t === 'house' ? 'home' : t);
        for (const g of F.groups)
          for (const l of g.lines) {
            expect(l.label.length, l.id).toBeGreaterThan(1);
            expect(l.label.length, l.label).toBeLessThanOrEqual(48);
            expect(l.text.length, l.id).toBeGreaterThan(4);
            l.text.split(/(?<=[.!?])\s+/).forEach((s) => expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(40));
            if (l.f !== 't') expect(Number.isFinite(l.v), r.id + ' ' + l.id).toBe(true);
          }
      }
    }
  }, 300000);
  it('every kind shows its own fields: home/multi rent, multi units, commercial NNN, business revenue + margin + owner profit; all show total cash needed, value add, payment, cash flow', () => {
    for (const { S, t, list } of lists)
      for (const r of list) {
        const F = E.bestFinances(S, r), ids = F.groups.flatMap((g) => g.lines.map((l) => l.id));
        ['price', 'down', 'closing', 'cash', 'valueAdd', 'rent', 'noi', 'pay', 'cf', 'loanName'].forEach((k) => expect(ids, t + ' ' + r.id + ' ' + k).toContain(k));
        if (t === 'business') ['revenue', 'margin'].forEach((k) => expect(ids).toContain(k));
        else expect(ids).toContain('costs');
        if (t === 'multi') expect(ids).toContain('units');
        if (t === 'commercial' && (+r.ex.f.nnn || 0) > 0) expect(ids).toContain('reimb');
        if (F.nums.loan > 0.5) ['loanAmt', 'rate', 'term'].forEach((k) => expect(ids).toContain(k));
      }
  }, 300000);
  it('numbers agree: card (exampleMetrics) = finances = asset page after Add to plan (pl.V, E.needFor) = Can I buy this? (funding need, cash flow after the loan)', () => {
    let n = 0;
    for (const { S, list } of lists)
      for (const r of list) {
        const F = E.bestFinances(S, r), o = added(S, r), N = F.nums;
        expect(Math.abs(N.cash - r.cash), 'card cash ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.cf - r.cf), 'card cf ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.cash - o.need), 'asset page Cash needed ' + r.id).toBeLessThan(0.01);
        /* int8 (VA1 changed what Can I buy this? calls Cash to close: down + closing; a planned asset's cash repairs are paid after the buy). Was: N.cash = o.trustNeed. */
        expect(Math.abs(N.close - o.trustNeed), 'Can I buy cash to close ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.close - o.close), 'needClose ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.cf - o.v.cf), 'asset page cash flow ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.noi - o.v.noi), 'asset page income ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.pay - (o.v.P + o.v.mip)), 'asset page loan payment ' + r.id).toBeLessThan(0.01);
        expect(Math.abs(N.valueAdd - o.v.valueGain), 'value added ' + r.id).toBeLessThan(0.01);
        if (o.A) {
          const cf = crit(o.A, 'cashflow'), fu = crit(o.A, 'funding');
          if (cf) expect(Math.abs(money(cf.measured) - N.cf), 'Can I buy cash flow ' + cf.measured + ' vs ' + N.cf).toBeLessThanOrEqual(1);
          if (fu && /needs/.test(fu.limit || '')) expect(Math.abs(money(fu.limit) - N.close), 'Can I buy ' + fu.limit).toBeLessThanOrEqual(1); /* int8: was N.cash */
        }
        const cashLine = F.groups[0].lines.find((l) => l.id === 'cash');
        expect(cashLine.v).toBe(N.cash);
        expect(Math.abs(F.month - (isFinite(o.month) ? o.month : Infinity)) < 1e-9 || (!isFinite(F.month) && !isFinite(o.month))).toBe(true);
        n++;
      }
    expect(n).toBeGreaterThanOrEqual(16);
  }, 300000);
  it('int8 (VA1 x BA13): an example with cash repairs shows Cash to close (= Can I buy this?, down + closing) apart from Total cash needed (= card and asset page, + the repairs paid after the buy)', () => {
    let n = 0;
    for (const { S, list } of lists)
      for (const r of list) {
        const F = E.bestFinances(S, r), N = F.nums, ids = F.groups[0].lines.map((l) => l.id), o = added(S, r);
        expect(Math.abs(N.cash - N.close - (N.later ? N.capex : 0)), r.id).toBeLessThan(0.01);
        if (!N.later) { expect(ids).not.toContain('close'); continue; }
        expect(ids.indexOf('close'), r.id).toBeGreaterThan(-1);
        expect(ids.indexOf('close')).toBeLessThan(ids.indexOf('cash'));
        const cl = F.groups[0].lines.find((l) => l.id === 'close'), rp = F.groups[0].lines.find((l) => l.id === 'repairs');
        expect(cl.v).toBe(N.close);
        expect(Math.abs(cl.v - o.trustNeed)).toBeLessThan(0.01);
        expect(Math.abs(N.cash - o.need)).toBeLessThan(0.01);
        expect(N.cash - N.close).toBeGreaterThan(0.5);
        expect(rp.text).toMatch(/^Paid after you buy, in (one amount|\d+ equal amounts): the trust's cash first, then any room left on the credit line, then your savings\. Not part of the cash to close\.$/); /* E-INT8-7: was '... from your cash. Not part of the cash to close.' */
        expect(o.T && E.planR(o.T).va && E.planR(o.T).va[o.h.id]).toBeTruthy(); /* the plan schedules the repairs after the buy */
        const sens0 = F.timeline.sens.find((x) => x.d === 0);
        if (sens0) expect(Math.abs(sens0.need - N.close)).toBeLessThan(0.01);
        n++;
      }
    expect(n).toBeGreaterThan(0);
  }, 300000);
  it('pure: never changes the state, and is memoised per state', () => {
    const { S, list } = lists[0], before = JSON.stringify(S);
    const a = E.bestFinances(S, list[0]), b = E.bestFinances(S, list[0]);
    expect(a).toBe(b);
    expect(JSON.stringify(S)).toBe(before);
  });
});
describe('BA11 the buy timeline', () => {
  it('refinance: 6 months after buying, closing costs 2% of the new loan, cash back = new loan - payoff - costs (E.cashOutRefi, the Timeline what-if)', () => {
    let n = 0;
    for (const { S, list } of lists)
      for (const r of list) {
        const T = E.bestFinances(S, r).timeline;
        if (T.month === null) { expect(T.refi).toBe(null); expect(T.sens.length).toBe(0); continue; }
        expect(T.refi.month).toBe(Math.round(T.month) + 6);
        expect(T.refi.costPct).toBe(2);
        expect(Math.abs(T.refi.costs - 0.02 * T.refi.newLoan)).toBeLessThan(0.01);
        expect(Math.abs(T.refi.proceeds - (T.refi.newLoan - T.refi.payoff - T.refi.costs))).toBeLessThan(0.01);
        n++;
      }
    expect(n).toBeGreaterThan(4);
  }, 300000);
  it('timing: 3 months earlier and later re-run the plan with the date pinned (buyFix = the real buy date); events in month order from today', () => {
    let n = 0;
    for (const { S, list } of lists)
      for (const r of list) {
        const T = E.bestFinances(S, r).timeline;
        if (T.month === null) continue;
        expect(T.sens.map((x) => x.d)).toEqual([-3, 0, 3]);
        const m0 = Math.round(T.month);
        T.sens.forEach((x) => {
          if (x.before) { expect(m0 + x.d).toBeLessThan(0); return; }
          expect(x.month, r.id + ' d' + x.d).toBe(m0 + x.d);
          expect(Number.isFinite(x.short) && x.short >= 0).toBe(true);
          expect(Number.isFinite(x.nwEnd)).toBe(true);
        });
        expect(T.sens[1].nwDelta).toBe(0);
        expect(T.events[0]).toEqual({ k: 'today', m: 0, label: 'Today' });
        T.events.forEach((e, i) => i && expect(e.m).toBeGreaterThanOrEqual(T.events[i - 1].m));
        expect(T.events.some((e) => e.k === 'buy' && e.m === m0)).toBe(true);
        expect(T.events.some((e) => e.k === 'end')).toBe(true);
        expect(T.span).toBeGreaterThanOrEqual(Math.max(...T.events.map((e) => e.m)));
        n++;
      }
    expect(n).toBeGreaterThan(4);
  }, 300000);
  it('the pinned date is the real buy date: 3 months later = that month in the plan the user would get after adding it with that date', () => {
    const { S, list } = lists.find((x) => x.list.some((r) => r.feasible)), r = list.find((q) => q.feasible);
    const T = E.bestFinances(S, r).timeline, later = T.sens[2];
    const C = JSON.parse(JSON.stringify(S)), h = E.bestAsset(r.ex); h.buyIn = later.want; h.buyFix = true; E.register(C, h); C.houses.push(h);
    const pl = E.planR(C);
    expect(pl.purchase[h.id]).toBe(later.month);
    expect(Math.abs(pl.horizon.nw - later.nwEnd)).toBeLessThan(0.01);
  }, 120000);
  it('reads h.pmi when the loan has no mortgage insurance of its own', () => {
    const { S, list } = lists[0], r = list.find((q) => !(q.ex.f.mipAnn > 0)) || list[0];
    const ex = Object.assign({}, r.ex, { id: r.ex.id + '-pmi', f: Object.assign({}, r.ex.f, { pmi: 87 }) });
    const F = E.bestFinances(S, { ex });
    expect(F.timeline.mi).toBe(87);
    expect(F.timeline.miFrom).toBe('pmi');
    expect(F.groups[2].lines.some((l) => l.id === 'mi' && l.v === -87)).toBe(true);
  }, 120000);
});
