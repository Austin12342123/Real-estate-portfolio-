/* RV7 (independent review of v117, E-RV7-n in prototype/agents/playbook/escaped-defects.md): engine rules behind the fixes.
   E-RV7-3: the FIN-NOW1 first-loan allowance is bounded by the program's own maximum loan (100% - its minimum down payment) and by the loan taken,
            and only ONE live-in first loan (FHA / 203(k) / VA: you live in one home at a time) gets it in any month.
   E-RV7-7: with no Finances profile there are no savings, so a pinned asset's shortfall never 'comes out of your savings'.
   E-RV7-1: the planned row's cash figure for a pinned (buyFix) first purchase includes the shortfall (engine side: savings + short).
   Run: npx vitest run tests/rv7 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const A = E.newAsset;
const P0 = (o) => Object.assign({ rsvV: 1, cash: 0, cashApy: 0, living: 0, inflation: 0, emergencyMonths: 0, portfolioTaxPct: 0, salesTaxPct: 0, statePct: 0, landPct: 20, bizIntPct: 70, housing: 0, operating: 1, gmMonthly: 0, bizHours: 0, jobs: [], planned: [], capital: [] }, o || {});
const JOB = { jobs: [{ id: 'j1', name: 'Job', kind: 'salary', gross: 90000, hours: 40, raise: 0, tax: 20, start: 0, end: null }] };
const mkF = (houses, p, g) => E.normalize({ g: Object.assign({}, E.GDEF, { closing: 0, autoPay: false }, g || {}), p: p === null ? null : P0(Object.assign({}, JOB, p)), houses });
const home = (id, o) => A('house', 'fha', Object.assign({ id, addr: id + ' Oak St', price: 200000, rent: 2200, tax: 200, ins: 100 }, o || {}));
const cltv = (S) => {
  const pl = E.plan(S),
    f = E.finance(S, pl);
  return { pl, f, c: f.feas.criteria.find((x) => x.id === 'p-cltv'), q: pl.at(Math.min(pl.T, pl.lastBuy)) };
};

describe('E-RV7-3 the first-loan allowance is bounded and does not stack', () => {
  it('one FHA home at the program 3.5% down still passes (FIN-NOW1 kept)', () => {
    const r = cltv(mkF([home('p1')], { cash: 80000 }));
    expect(r.c.status).toBe('ok');
    expect(r.q.debtX).toBeGreaterThan(0);
  });
  it('FHA with 0% down typed is not fully exempt: only the program maximum (96.5%) is allowed above the cap', () => {
    const h = home('p1', { dp: 0 }),
      r = cltv(mkF([h], { cash: 80000 }));
    expect(h.loanId).toBe('fha');
    const allowed = (0.965 * (1 + (E.loanById('fha').upfrontMip || 0) / 100) - 0.85) * r.q.valueC; /* the program maximum includes its financed upfront mortgage insurance */
    expect(r.q.debtX).toBeLessThanOrEqual(allowed + 1);
    expect(r.q.cltvCap).toBeGreaterThan(85.5); /* a 100% loan (plus insurance) less at most the program allowance stays over the cap */
    expect(r.c.status).toBe('fail');
  });
  it('the allowance never exceeds the loan above the cap (a 10% down FHA loan gets 5%, not 11.5%)', () => {
    const r = cltv(mkF([home('p1', { dp: 10 })], { cash: 80000 }));
    expect(r.q.debtX).toBeLessThanOrEqual(r.q.debt - 0.85 * r.q.valueC + 1);
    expect(r.c.status).toBe('ok');
  });
  it('five FHA homes bought within 9 months do not all pass at exactly the cap; the Debt vs value text says why', () => {
    const five = [0, 2, 4, 6, 8].map((m, i) => home('h' + i, { buyIn: m, buyFix: true })),
      S = mkF(five, { cash: 2000000 }),
      r = cltv(S);
    expect(five.map((x) => r.pl.purchase[x.id])).toEqual([0, 2, 4, 6, 8]);
    expect(r.q.cltvCap).toBeGreaterThan(86);
    expect(r.c.status).toBe('fail');
    expect(r.q.debtXn).toBe(4); /* four other live-in first loans counted in full */
    expect(r.c.how).toMatch(/one home you live in at a time/);
    const fe = E.feasible(S, r.pl);
    expect(Object.values(fe.assets).some((a) => a.criteria.some((c) => c.id === 'fha-one'))).toBe(true); /* the tight 'more than one FHA loan at once' rule stays */
    const ck = E.checkList(S, r.pl, r.f).find((x) => x.id === 'check-cltv');
    expect(ck.how).toMatch(/one home you live in at a time/);
  });
});

describe('E-RV7-7 no Finances profile: no savings to take the shortfall from', () => {
  it('a pinned asset short of cash with S.p null does not say it comes out of your savings', () => {
    const S = E.seedPlan();
    S.p = null;
    const hs = S.houses.filter((h) => h.status !== 'owned'),
      last = hs[hs.length - 1];
    last.buyIn = 3;
    last.buyFix = true;
    const pl = E.plan(S);
    expect(pl.trust[last.id].short).toBeGreaterThan(0.5);
    const a = E.feasible(S, pl).assets[last.id],
      c = a.criteria.find((x) => x.id === 'funding');
    expect(c.how).not.toMatch(/out of your savings/);
    expect(c.how).toMatch(/not covered/);
  });
  it('with a profile the shortfall still comes out of your savings (E-RV7-12: named as your cushion or your cash)', () => {
    const S = E.seedPlan();
    if (!S.p) S.p = E.samplePersonal();
    const hs = S.houses.filter((h) => h.status !== 'owned'),
      last = hs[hs.length - 1];
    last.buyIn = 3;
    last.buyFix = true;
    const pl = E.plan(S),
      c = E.feasible(S, pl).assets[last.id].criteria.find((x) => x.id === 'funding');
    expect(c.how).toMatch(/comes out of your (savings|cushion)|of your cash goes in/); /* E-RV7-12: was /comes out of your savings/ */
  });
});

/* E-RV7-9 (review of rvfix): the first-loan allowance is bounded by what the PROGRAM lends on THIS purchase: (100% - its minimum down) x (1 + the upfront fee) x the amount it lends on
   (price, or for a 203(k) price + the financed rehab, at most 110% of the after-repair value), never by the value alone; a VA subsequent-use funding fee (up to 3.3%) is financed too. */
describe('E-RV7-9 the allowance follows the amount the program lends on (203(k) rehab, VA funding fee)', () => {
  const k203 = (o) => A('house', 'k203', Object.assign({ id: 'k1', addr: 'k1 Elm St', price: 200000, capex: 40000, finCapex: true, arv: 230000, rent: 2400, tax: 200, ins: 100 }, o || {}));
  it('203(k) price $200k + rehab $40k, after-repair value $230k: passes at exactly the cap', () => {
    const r = cltv(mkF([k203()], { cash: 80000 }));
    expect(r.q.debt).toBeGreaterThan(0.85 * r.q.valueC + 1000); /* the loan itself is above the cap */
    expect(r.q.cltvCap).toBeLessThanOrEqual(85.001);
    expect(r.c.status).toBe('ok');
  });
  it('203(k) is still bounded by 110% of the after-repair value (ARV $200k: lends on $220k, not $240k)', () => {
    const r = cltv(mkF([k203({ arv: 200000 })], { cash: 80000 }));
    const allowed = 0.965 * 1.0175 * 220000 - 0.85 * r.q.valueC;
    expect(r.q.debtX).toBeLessThanOrEqual(allowed + 1); /* debtX = the part of the first loan left out of the cap test */
    expect(r.q.cltvCap).toBeGreaterThan(85.5);
    expect(r.c.status).toBe('fail');
  });
  it('ordinary FHA 3.5% and VA 0% stay at exactly the cap', () => {
    for (const lo of ['fha', 'va']) {
      const r = cltv(mkF([A('house', lo, { id: 'h1', addr: 'h1 Oak St', price: 200000, rent: 2200, tax: 200, ins: 100 })], { cash: 80000 }));
      expect(r.q.cltvCap, lo).toBeLessThanOrEqual(85.001);
      expect(r.q.cltvCap, lo).toBeGreaterThan(84.999);
      expect(r.c.status, lo).toBe('ok');
    }
  });
  it('VA subsequent use (3.3% funding fee financed) passes at the cap; a fee above the VA maximum is not exempt', () => {
    const r = cltv(mkF([A('house', 'va', { id: 'v1', addr: 'v1 Oak St', price: 200000, rent: 2200, tax: 200, ins: 100, mipUp: 3.3 })], { cash: 80000 }));
    expect(r.q.cltvCap).toBeLessThanOrEqual(85.001);
    expect(r.c.status).toBe('ok');
    const r2 = cltv(mkF([A('house', 'va', { id: 'v2', addr: 'v2 Oak St', price: 200000, rent: 2200, tax: 200, ins: 100, mipUp: 6 })], { cash: 80000 }));
    expect(r2.q.cltvCap).toBeGreaterThan(85.5);
  });
});

/* E-RV7-10 (review of rvfix): the Planned row of a pinned first purchase claimed more saved cash than exists (seed, price x6: total cash $45,000, row 'uses $73,300 saved cash').
   The plan record carries cashAt = your cash on that date (savings + job money saved by then); the row uses at most that, and the rest is 'short' (beyond all your cash) or comes out of your cushion. */
describe('E-RV7-10 a pinned first purchase never uses more saved cash than you have', () => {
  const pinned = (k) => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); const h = S.houses.find((x) => x.status !== 'owned'); h.price *= k; h.buyIn = 0; h.buyFix = true; return { S: E.normalize(S), id: h.id }; };
  it('price x6: cashAt is the cash on hand (about $45,000), below the need; short beyond it = need - cashAt', () => {
    const { S, id } = pinned(6), pl = E.plan(S), tr = pl.trust[id];
    expect(tr.fixed).toBe(true);
    expect(typeof tr.cashAt).toBe('number');
    expect(tr.cashAt).toBeLessThanOrEqual(S.p.cash + 1);
    expect(tr.need).toBeGreaterThan(tr.cashAt);
    expect(tr.short).toBeGreaterThanOrEqual(tr.need - tr.cashAt - 1); /* short counts from the cushion; the part beyond all cash is smaller or equal */
  });
  it('price x3 (was x2 before VA1 took the $25,000 work budget out of the cash to close): enough cash on hand, only the cushion is used (no shortfall beyond your cash)', () => {
    const { S, id } = pinned(3), pl = E.plan(S), tr = pl.trust[id];
    if (tr.short > 0.5) expect(tr.cashAt).toBeGreaterThanOrEqual(0);
    expect(Math.min(tr.need, tr.cashAt)).toBeLessThanOrEqual(S.p.cash + 1);
  });
});

/* E-RV7-12 (independent review of fin2): a pinned first purchase that needs more than the cash on hand shows ONE split everywhere:
   beyond = need - cashAt (the real shortfall, beyond all your cash), cushion = tr.short - beyond (taken from savings below your cushion).
   Seed, first planned price x6: need $73,300, cash $45,000, short $52,600 -> $28,300 short, $24,300 from the cushion; x2: cash covers the need, it only dips $20,400 into the cushion.
   VA1 (int8): the $25,000 work budget is no longer in the cash to close: x6 needs $48,300 ($3,300 short, $24,300 from the cushion); the cushion-only case is now x3 (needs $24,150, dips $3,450; x2 needs $16,100 and dips nothing). */
describe('E-RV7-12 one split of a pinned shortfall: beyond your cash vs from your cushion', () => {
  const m$ = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const pinned = (k) => {
    const S = E.seedPlan();
    if (!S.p) S.p = E.samplePersonal();
    const h = S.houses.find((x) => x.status !== 'owned');
    h.price *= k;
    h.buyIn = 0;
    h.buyFix = true;
    const SN = E.normalize(S),
      pl = E.plan(SN),
      tr = pl.trust[h.id],
      a = E.feasible(SN, pl).assets[h.id];
    return { SN, tr, a, c: a.criteria.find((x) => x.id === 'funding') };
  };
  it('x6: the split helper, the funding check and the date warning name $X short beyond your cash and $Y of your cushion', () => {
    const { SN, tr, a, c } = pinned(6),
      beyond = tr.need - tr.cashAt,
      cushion = tr.short - beyond;
    expect(tr.need).toBeGreaterThan(SN.p.cash);
    expect(beyond).toBeGreaterThan(0.5);
    expect(cushion).toBeGreaterThan(0.5);
    const sp = E.shortSplit(tr);
    expect(Math.round(sp.beyond)).toBe(Math.round(beyond));
    expect(Math.round(sp.cushion)).toBe(Math.round(cushion));
    expect(Math.round(sp.used)).toBe(Math.round(Math.min(tr.need, tr.cashAt)));
    expect(a.dateWarn.text).toMatch(new RegExp('^Bought on your date, but you are \\' + m$(beyond) + ' short \\(cash to close'));
    expect(c.text).toBe('Bought on your date, but you are ' + m$(beyond) + ' short of the cash to close');
    expect(c.how).toContain('all ' + m$(tr.cashAt) + ' of your cash goes in (' + m$(cushion) + ' of it from your cushion)');
    expect(c.how).toContain(m$(beyond) + ' is not covered');
    /* never more out of savings than the cash you have */
    expect(c.how).not.toContain(m$(tr.short));
    expect(a.dateWarn.text).not.toContain(m$(tr.short));
  });
  it('x3 (was x2 before VA1): cash covers the need, so nothing says "short": it dips $Y into your cushion', () => {
    const { tr, a, c } = pinned(3);
    expect(tr.cashAt).toBeGreaterThanOrEqual(tr.need);
    expect(tr.short).toBeGreaterThan(0.5);
    const sp = E.shortSplit(tr);
    expect(sp.beyond).toBe(0);
    expect(Math.round(sp.cushion)).toBe(Math.round(tr.short));
    expect(a.dateWarn.text).toMatch(new RegExp('^Bought on your date, but it dips \\' + m$(tr.short) + ' into your cushion \\(cash to close'));
    expect(a.dateWarn.text).not.toMatch(/you are .* short/);
    expect(c.text).toBe('Bought on your date, dipping ' + m$(tr.short) + ' into your cushion for the cash to close');
    expect(c.how).toContain(m$(tr.short) + ' comes out of your cushion');
  });
});

/* E-RV7-13 (review of fin2): the Finances loans note names only the money that actually pays the loans (job money, rental profit) */
describe('E-RV7-13 series.toLoansJob splits the extra loan payments by source', () => {
  it('toLoansJob is the job share of toLoans, never more', () => {
    const S = E.seedPlan();
    if (!S.p) S.p = E.samplePersonal();
    const f = E.finance(S, E.planR(S)),
      R = f.series;
    expect(Array.isArray(R.toLoansJob)).toBe(true);
    for (let t = 0; t < R.toLoans.length; t++) {
      expect(R.toLoansJob[t]).toBeGreaterThanOrEqual(-0.01);
      expect(R.toLoansJob[t]).toBeLessThanOrEqual(R.toLoans[t] + 0.01);
    }
  });
});
