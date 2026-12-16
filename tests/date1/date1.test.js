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
