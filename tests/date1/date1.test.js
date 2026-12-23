/* DATE1 (Austin 12-16): "On every asset there should be a way to change the date the asset it bought."
   Engine/data rules behind the date controls. Run: npx vitest run tests/date1 */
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

describe('DATE1 bought-on dates (owned assets, vehicles)', () => {
  it('E.dateOk accepts YYYY-MM-DD from 1900-01-01 to today only', () => {
    expect(E.dateOk('2020-05-17', '2026-12-16')).toBe(true);
    expect(E.dateOk('1900-01-01', '2026-12-16')).toBe(true);
    expect(E.dateOk('1899-12-31', '2026-12-16')).toBe(false);
    expect(E.dateOk('2026-12-17', '2026-12-16')).toBe(false);
    expect(E.dateOk('2026-02-30', '2026-12-16')).toBe(false);
    expect(E.dateOk('', '2026-12-16')).toBe(false);
  });
  it('E.monthsSince counts whole months from the bought day to today', () => {
    expect(E.monthsSince('2026-12-16', '2026-12-16')).toBe(0);
    expect(E.monthsSince('2025-12-16', '2026-12-16')).toBe(12);
    expect(E.monthsSince('2025-12-17', '2026-12-16')).toBe(11);
    expect(E.monthsSince('2020-01-31', '2020-02-29')).toBe(1); /* the 31st counts on the last day of February */
    expect(E.monthsSince('2020-01-31', '2020-02-28')).toBe(0);
    expect(E.monthsSince('2000-06-01', '2026-12-16')).toBe(26 * 12 + 6);
  });
  it('normalize keeps a valid owned boughtOn and drops one before 1900', () => {
    const S = seed();
    S.houses[0].status = 'owned';
    S.houses[0].boughtOn = '1999-04-10';
    S.houses[1].status = 'owned';
    S.houses[1].boughtOn = '0001-01-01';
    E.normalize(S);
    expect(S.houses[0].boughtOn).toBe('1999-04-10');
    expect(S.houses[1].boughtOn).toBe(null);
  });
  it('a vehicle keeps its bought-on date (additive field) and drops a bad one', () => {
    expect(E.vehClean({ id: 'a', type: 'car', owned: 2, boughtOn: '2024-12-01' }).boughtOn).toBe('2024-12-01');
    expect(E.vehClean({ id: 'a', type: 'car', owned: 2 }).boughtOn).toBe(null);
    expect(E.vehClean({ id: 'a', type: 'car', boughtOn: '1850-01-01' }).boughtOn).toBe(null);
    expect(E.vehClean({ id: 'a', type: 'car', boughtOn: 'x' }).boughtOn).toBe(null);
  });
});

describe('DATE1 buy dates (planned assets): a user-set date stays put', () => {
  it('E.buyDate says whether the date is the user\'s, when the plan buys, and whether the date is met', () => {
    const S = seed(),
      h = S.houses[3];
    let pl = E.plan(S),
      d = E.buyDate(S, h.id, pl);
    expect(d.userSet).toBe(false);
    expect(d.month).toBe(pl.purchase[h.id]);
    h.buyIn = pl.purchase[h.id] + 7; /* later than the money allows: met */
    pl = E.plan(S);
    d = E.buyDate(S, h.id, pl);
    expect(d.userSet).toBe(true);
    expect(d.want).toBe(h.buyIn);
    expect(pl.purchase[h.id]).toBe(h.buyIn);
    expect(d.met).toBe(true);
  });
  it('an early date the money cannot meet is kept (not moved) and reported as not met', () => {
    const S = seed(),
      h = S.houses[5],
      auto = E.plan(S).purchase[h.id];
    expect(auto).toBeGreaterThan(2);
    h.buyIn = 1;
    const pl = E.plan(S),
      d = E.buyDate(S, h.id, pl);
    expect(h.buyIn).toBe(1); /* the plan never rewrites the user's date */
    expect(pl.purchase[h.id]).toBeGreaterThan(1);
    expect(d.met).toBe(false);
    expect(d.month).toBe(pl.purchase[h.id]);
  });
  it('planning, reordering another asset and normalizing never move a user-set date', () => {
    const S = seed();
    S.houses[4].buyIn = 40;
    S.houses[4].buyPart = 'mid';
    E.plan(S);
    E.moveTo(S, S.houses[10].id, 2);
    E.normalize(S);
    const h = S.houses.find((x) => x.buyPart === 'mid');
    expect(h.buyIn).toBe(40);
    expect(E.plan(S).purchase[h.id]).toBeGreaterThanOrEqual(40);
  });
  it('E.buyDateAuto (Let the app pick) clears the user date and the plan picks the month again', () => {
    const S = seed(),
      h = S.houses[4],
      auto = E.plan(S).purchase[h.id];
    h.buyIn = 60;
    h.buyPart = 'late';
    expect(E.buyDateAuto(S, h.id)).toBe(true);
    expect(h.buyIn).toBe(0);
    expect('buyPart' in h).toBe(false);
    expect(E.plan(S).purchase[h.id]).toBe(auto);
    expect(E.buyDateAuto(S, 'nope')).toBe(false);
  });
  it('a buy date survives a JSON round trip (backup, Saved snapshot, reload)', () => {
    const S = seed();
    S.houses[2].buyIn = 30;
    S.houses[2].buyPart = 'late';
    const T = E.normalize(JSON.parse(JSON.stringify(S)));
    expect(T.houses[2].buyIn).toBe(30);
    expect(T.houses[2].buyPart).toBe('late');
  });
});

/* Review fixes (E-DATE1-3 .. E-DATE1-9): each case below failed on f063976 */
describe('DATE1 review fixes', () => {
  it('E-DATE1-3: a vehicle with a Bought on date has its years owned counted from the date on every day (not frozen when the date was set)', () => {
    const v = E.vehClean({ id: 'a', type: 'car', owned: 4.5, boughtOn: '2022-06-01' });
    expect(E.vehOwnedNow(v, '2026-12-16')).toBe(4.5);
    expect(E.vehOwnedNow(v, '2027-02-16')).toBe(4.67); /* 56 whole months */
    const typed = E.vehClean({ id: 'b', type: 'car', owned: 3.25 });
    expect(E.vehOwnedNow(typed, '2027-02-16')).toBe(3.25); /* no date: the typed number is kept */
    const fut = E.vehClean({ id: 'c', type: 'car', owned: 1, boughtOn: '2026-12-10' });
    expect(E.vehOwnedNow(fut, '2026-12-16')).toBe(0);
  });
  it('E-DATE1-4: the current month picked by the user is the user\'s date (buyFix), old saves with buyIn 0 stay automatic', () => {
    const S = seed(),
      h = S.houses[6];
    expect(E.buyDate(S, h.id, E.plan(S)).userSet).toBe(false); /* old meaning kept */
    h.buyIn = 0;
    h.buyFix = true;
    const pl = E.plan(S),
      d = E.buyDate(S, h.id, pl);
    expect(d.userSet).toBe(true);
    expect(d.want).toBe(0);
    expect(d.met).toBe(pl.purchase[h.id] === 0);
    const T = E.normalize(JSON.parse(JSON.stringify(S)));
    expect(T.houses[6].buyFix).toBe(true); /* survives a reload / backup */
    expect(E.buyDateAuto(T, h.id)).toBe(true);
    expect('buyFix' in T.houses[6]).toBe(false);
    const U = seed();
    U.houses[6].buyIn = 12;
    U.houses[6].buyFix = true; /* a later month: kept (E-DATE1-10: the flag marks any user-set date) */
    U.houses[0].status = 'owned';
    U.houses[0].buyFix = true;
    E.normalize(U);
    expect(U.houses[6].buyFix).toBe(true);
    expect('buyFix' in U.houses[0]).toBe(false);
  });
  it('E-DATE1-9: dateOk and monthsSince are function declarations (vehClean in 68-vehicles uses them before 72-normalize runs)', () => {
    const fs = require('fs'),
      src = fs.readFileSync(V4 + 'engine.js', 'utf8');
    expect(/function dateOk\s*\(/.test(src)).toBe(true);
    expect(/function monthsSince\s*\(/.test(src)).toBe(true);
    expect(/const (dateOk|monthsSince)\s*=/.test(src)).toBe(false);
  });
});

/* E-DATE1-10 (Austin 12-16, "Always buy on my date"): a buy date SET BY THE USER on the Buy date panel / Timeline drag (buyFix) is the buy date, not 'not before'.
   Short of cash or a lender rule: the plan still buys that month and says how much is short and what is missing. App-picked dates and legacy buyIn (no flag) keep 'wait until affordable'. */
describe('DATE1 always buy on my date (buyFix)', () => {
  const pick = (S) => {
    const pl = E.plan(S),
      hs = S.houses.filter((h) => h.status !== 'owned'),
      k = hs.findIndex((h, i) => i >= 3 && pl.purchase[h.id] > 6);
    return { pl, h: hs[k], k, hs };
  };
  it('an early user date is the buy month even when the money is not there; the shortfall is reported', () => {
    const S = seed(),
      { pl: pl0, h, k, hs } = pick(S);
    h.buyIn = 1;
    h.buyFix = true;
    const pl = E.plan(S),
      tr = pl.trust[h.id];
    expect(pl.purchase[h.id]).toBe(1);
    expect(tr.fixed).toBe(true);
    expect(tr.short).toBeGreaterThan(1);
    expect(Math.abs(tr.need - tr.have - tr.short)).toBeLessThan(1); /* short = cash to close - what the plan could pull out that month */
    const d = E.buyDate(S, h.id, pl);
    expect(d.userSet && d.fixed && d.met).toBe(true);
    for (const x of hs) /* every app-picked asset still waits until the pool can pay (the pinned purchase uses money, so their months can move later) */
      if (x.id !== h.id && isFinite(pl.purchase[x.id]) && pl.trust[x.id].pooled) expect(pl.trust[x.id].have).toBeGreaterThanOrEqual(pl.trust[x.id].need - 1e-6);
    for (let i = 0; i < k; i++) expect(pl.purchase[hs[i].id]).toBeGreaterThanOrEqual(pl0.purchase[hs[i].id]); /* in this plan the assets above the pinned one move later or stay (the pinned purchase takes money they would have used); this is what this seed does, not a promise that a pin can never move another asset sooner (E-RV7-8) */
    const A = E.feasible(S, pl).assets[h.id];
    /* E-RV7-12: the warning follows the one shortfall split: 'you are $X short' only beyond all your cash, else 'it dips $Y into your cushion' */
    expect(A.dateWarn && A.dateWarn.text).toMatch(E.shortSplit(tr).beyond > 0.5 ? /^Bought on your date, but you are \$[\d,.]+[KM]? short \(cash to close/ : /^Bought on your date, but it dips \$[\d,.]+[KM]? into your cushion \(cash to close/);
    expect(A.criteria.find((c) => c.id === 'funding').status).toBe('fail');
  });
  it('a pinned asset far down the list buys on its date even before an asset above it', () => {
    const S = seed(),
      { hs } = pick(S),
      last = hs[hs.length - 1];
    last.buyIn = 3;
    last.buyFix = true;
    const pl = E.plan(S);
    expect(pl.purchase[last.id]).toBe(3);
    expect(pl.trust[last.id].short).toBeGreaterThan(0);
  });
  it('a user date later than the money allows: bought exactly then, nothing short, no warning', () => {
    const S = seed(),
      { pl: pl0, h } = pick(S);
    h.buyIn = pl0.purchase[h.id] + 9;
    h.buyFix = true;
    const pl = E.plan(S);
    expect(pl.purchase[h.id]).toBe(h.buyIn);
    expect(pl.trust[h.id].short || 0).toBe(0);
    expect(E.feasible(S, pl).assets[h.id].dateWarn).toBe(null);
  });
  it('legacy buyIn without the flag stays not before; app-picked plans are unchanged', () => {
    const S = seed(),
      base = JSON.stringify(E.plan(seed()).purchase),
      { pl: pl0, h } = pick(S);
    expect(JSON.stringify(pl0.purchase)).toBe(base);
    h.buyIn = 1;
    const pl = E.plan(S);
    expect(pl.purchase[h.id]).toBe(pl0.purchase[h.id]);
    expect(!!pl.trust[h.id].fixed).toBe(false);
    expect(E.buyDate(S, h.id, pl).fixed).toBe(false);
  });
  it('the flag survives a reload, is dropped on an owned asset, and Let the app pick removes it', () => {
    const S = seed();
    S.houses[6].buyIn = 20;
    S.houses[6].buyFix = true;
    S.houses[0].status = 'owned';
    S.houses[0].buyFix = true;
    const T = E.normalize(JSON.parse(JSON.stringify(S)));
    expect(T.houses[6].buyFix).toBe(true);
    expect('buyFix' in T.houses[0]).toBe(false);
    E.buyDateAuto(T, T.houses[6].id);
    expect('buyFix' in T.houses[6]).toBe(false);
  });
});
