/* PIN1 (Austin 12-17: 'Yes' to storing pinned buy dates as a calendar month). A buy date the user SET (buyFix: Buy date panel or Timeline drop) is kept as its calendar month h.buyYm,
   so it does not drift a month every month. Clock: the engine takes today as an argument (todayIso), as the DATE1 tests do. Run: npx vitest run tests/pin1 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const seed = () => {
  const S = E.seedPlan();
  if (!S.p) S.p = E.samplePersonal();
  return S;
};
const T0 = '2026-12-17';
/* what the Buy date panel / a Timeline drop writes: months from today, the flag, and (PIN1) the calendar month */
const pin = (h, n, today) => {
  h.buyIn = n;
  h.buyFix = true;
  h.buyYm = E.ymAt(today, n);
};

describe('PIN1 calendar-month helpers', () => {
  it('ymAt / ymIndex / ymOk', () => {
    expect(E.ymAt(T0, 0)).toBe('2026-12');
    expect(E.ymAt(T0, 3)).toBe('2027-03');
    expect(E.ymAt('2027-01-31', -1)).toBe('2026-12');
    expect(E.ymAt(T0, 25)).toBe('2029-01');
    expect(E.ymIndex(T0, '2027-03')).toBe(3);
    expect(E.ymIndex('2027-02-16', '2027-03')).toBe(1);
    expect(E.ymIndex('2027-05-01', '2027-03')).toBe(-2);
    expect(E.ymOk('2027-03')).toBe(true);
    expect(E.ymOk('2027-13')).toBe(false);
    expect(E.ymOk('2027-3')).toBe(false);
    expect(E.ymOk(null)).toBe(false);
  });
});

describe('PIN1 a pinned month stays put as the clock moves', () => {
  it('pin Mar 2027 on 2026-12-17; 1 and 3 months later it is still Mar 2027', () => {
    const S = seed();
    let h = S.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    pin(h, 3, T0);
    E.normalize(S);
    h = S.houses.find((x) => x.id === h.id); /* normalize maps the houses to new objects */
    expect(h.buyYm).toBe('2027-03');
    E.pinSync(S, '2027-01-17');
    expect(h.buyIn).toBe(2);
    E.pinSync(S, '2027-02-16');
    expect(h.buyIn).toBe(1);
    let pl = E.plan(S);
    expect(pl.purchase[h.id]).toBe(1); /* the plan buys IN Mar 2027 = 1 month from 2027-02-16 */
    const d = E.buyDate(S, h.id, pl, '2027-02-16');
    expect(d.ym).toBe('2027-03');
    expect(d.passed).toBe(false);
    expect(h.buyYm).toBe('2027-03');
  });
  it('a pinned month already behind today buys this month, keeps its month and says passed', () => {
    const S = seed(),
      h = S.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    pin(h, 3, T0);
    E.pinSync(S, '2027-05-01');
    expect(h.buyIn).toBe(0);
    expect(h.buyYm).toBe('2027-03'); /* not silently moved */
    const pl = E.plan(S),
      d = E.buyDate(S, h.id, pl, '2027-05-01');
    expect(pl.purchase[h.id]).toBe(0);
    expect(d.passed).toBe(true);
    expect(d.fixed).toBe(true);
    expect(E.buyDate(S, h.id, pl, '2027-03-01').passed).toBe(false); /* its own month is not 'passed' */
  });
  it('pinSync is idempotent and touches nothing without buyFix', () => {
    const S = seed(),
      hs = S.houses.filter((x) => x.status !== 'owned'),
      a = hs[hs.length - 1],
      b = hs[hs.length - 2];
    pin(a, 5, T0);
    b.buyIn = 7; /* typed 'Not before (months)': months from today, not pinned */
    const before = JSON.stringify(S.houses.filter((x) => x !== a));
    E.pinSync(S, '2027-02-16');
    const once = JSON.stringify(S);
    expect(E.pinSync(S, '2027-02-16')).toBe(0);
    expect(JSON.stringify(S)).toBe(once);
    expect(JSON.stringify(S.houses.filter((x) => x !== a))).toBe(before);
    expect(b.buyIn).toBe(7);
    expect('buyYm' in b).toBe(false);
  });
});

describe('PIN1 legacy saves (before PIN1)', () => {
  it('a legacy buyFix without buyYm gets it once from the save date, else today', () => {
    const S = seed(),
      hs = S.houses.filter((x) => x.status !== 'owned'),
      b = hs[hs.length - 2];
    let a = hs[hs.length - 1];
    a.buyIn = 3;
    a.buyFix = true; /* saved 2026-12-17 meaning Mar 2027 */
    b.buyIn = 4;
    b.buyFix = true;
    E.normalize(S);
    a = S.houses.find((x) => x.id === a.id);
    expect('buyYm' in a).toBe(false);
    E.pinSync(S, '2027-02-16', '2026-12-17T10:00:00.000Z');
    expect(a.buyYm).toBe('2027-03');
    expect(a.buyIn).toBe(1);
    const S2 = seed(),
      c = S2.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    c.buyIn = 4;
    c.buyFix = true;
    E.pinSync(S2, '2027-02-16'); /* no save date: today */
    expect(c.buyYm).toBe('2027-06');
    expect(c.buyIn).toBe(4);
    E.pinSync(S2, '2027-04-16'); /* derived once: from then on it is a calendar month */
    expect(c.buyIn).toBe(2);
  });
  it('a legacy save without any buyFix plans exactly as before', () => {
    const S = seed();
    const pl0 = JSON.stringify(E.plan(S).purchase);
    const raw = JSON.stringify(S);
    E.normalize(S);
    E.pinSync(S, '2027-02-16', '2026-12-17');
    expect(JSON.stringify(S)).toBe(JSON.stringify(E.normalize(JSON.parse(raw))));
    expect(JSON.stringify(E.plan(S).purchase)).toBe(pl0);
  });
  it('normalize keeps buyYm only with buyFix on a planned asset, and drops a bad one', () => {
    const S = seed(),
      hs = S.houses.filter((x) => x.status !== 'owned'),
      a = hs[hs.length - 1],
      b = hs[hs.length - 2],
      c = hs[hs.length - 3],
      by = (x) => S.houses.find((y) => y.id === x.id); /* normalize maps the houses to new objects */
    pin(a, 3, T0);
    b.buyYm = '2027-03'; /* no flag */
    c.buyFix = true;
    c.buyYm = '2027-99';
    E.normalize(S);
    expect(by(a).buyYm).toBe('2027-03');
    expect('buyYm' in by(b)).toBe(false);
    expect('buyYm' in by(c)).toBe(false);
    by(a).status = 'owned';
    E.normalize(S);
    expect('buyYm' in by(a)).toBe(false);
  });
  it("'Let the app pick' drops the calendar month too", () => {
    const S = seed(),
      a = S.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    pin(a, 3, T0);
    E.buyDateAuto(S, a.id);
    expect('buyYm' in a).toBe(false);
    expect('buyFix' in a).toBe(false);
  });
  it('buyYm survives the v22 store round trip (backups / IndexedDB)', () => {
    const RepData = require('../../data/schema.js');
    const S = seed(),
      a = S.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    pin(a, 3, T0);
    const back = RepData.fromV22(RepData.toV22(JSON.parse(JSON.stringify(S)), {}));
    expect(back.houses.find((x) => x.id === a.id).buyYm).toBe('2027-03');
  });
});
