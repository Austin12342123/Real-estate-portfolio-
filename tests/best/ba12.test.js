/* BA12 (Austin): 'Soonest bought' rank (earliest month the plan can buy the example; ties: net worth at plan end, then id; examples the plan cannot buy last), E-BA12-1 (the 'They cover ...'
   summary never repeats a label) and 'Every asset should include when it can be bought' (every card has a buy-time line: 'in 7.3 yr · Mar 2034' or 'Your plan cannot buy this within 50 years').
   The buy month is checked against an independent oracle: the example added the way the Add button adds it (E.exampleAsset + E.register, pushed LAST) and the app's live plan E.plan, read like Can I buy this? / auto-place do.
   Run: npx vitest run tests/best/ba12.test.js */
import { describe, it, expect } from 'vitest';
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import fx from '../fixtures/money.js';
const { E } = fx;
const ENGINE = path.resolve(__dirname, '../../prototype/v4/engine.js');
const small = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); return S; };
const modest = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; return S; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dtmFrom = (y, m0) => (m) => MON[(m0 + m) % 12] + ' ' + (y + Math.floor((m0 + m) / 12)); /* a plan that starts in month m0 (0 = Jan) of year y */
const WHEN = /^(now|in \d+ mo|in \d+(\.\d)? yr) · [A-Z][a-z]{2} \d{4}$|^Your plan cannot buy this within \d+ years$/;
/* soonest order among the buyable: month ascending, then net worth descending, then id */
const soonOk = (list) => {
  const ok = list.filter((r) => r.feasible);
  for (let i = 1; i < ok.length; i++) {
    const a = ok[i - 1], b = ok[i];
    if (b.month < a.month) return 'month ' + a.id + ' ' + a.month + ' > ' + b.id + ' ' + b.month;
    if (b.month === a.month && (b.nwEnd > a.nwEnd + 1e-9 || (Math.abs(b.nwEnd - a.nwEnd) <= 1e-9 && b.id < a.id))) return 'tie ' + a.id + ' / ' + b.id;
  }
  const fb = list.findIndex((r) => !r.feasible);
  if (fb >= 0 && list.slice(fb).some((r) => r.feasible)) return 'a buyable example below one the plan cannot buy';
  return '';
};
describe('BA12 Soonest bought: the sort', () => {
  it('is the sixth rank choice (the other five unchanged)', () => {
    expect(E.BEST_SORTS).toEqual(['networth', 'cashflow', 'coc', 'dscr', 'cash', 'soonest']);
  });
  it('bestRank: month ascending, ties by net worth then id, the ones the plan cannot buy last (synthetic records)', () => {
    const rec = (id, month, nwEnd, feasible, cf) => ({ id, month, nwEnd, feasible, cf: cf == null ? 100 : cf, cash: 1000, price: 1000, nwGain: 0, dscr: null, coc: null, short: 'x', verdict: feasible ? 'ok' : 'never', ex: {} });
    const R = E.bestRank([rec('d', 30, 5, true), rec('a', 12, 1, true), rec('c', 12, 9, true), rec('b', 12, 9, true), rec('z', Infinity, 99, false), rec('e', 3, 0, true, -50), rec('y', 1, 99, false)], { sort: 'soonest', cfFirst: true });
    expect(R.map((r) => r.id)).toEqual(['e', 'b', 'c', 'a', 'd', 'y', 'z']); /* e loses money but is bought first: Soonest bought ignores the money-making step */
    R.forEach((r) => expect(r.why.length).toBeGreaterThan(5));
    expect(R[0].why).toMatch(/^Bought soonest: in 3 mo/);
  });
  it('bestAvailable (plain and Let the app pick, with the 5 / 3 floors): buy months never go down, ties ordered, unbuyable last; 2 plans x 3 filters', () => {
    for (const mk of [small, modest]) {
      const S = mk();
      for (const pin of [{}, { types: ['house'] }, { region: 'Atlanta GA', maxPrice: 250000 }]) {
        const R = E.bestAutoPick(S, pin, 'soonest', { maxScan: 30, includeInfeasible: true, limit: 30 });
        expect(R.sort).toBe('soonest');
        expect(soonOk(R.list), JSON.stringify(pin)).toBe('');
        const F = E.bestAutoPick(S, pin, 'soonest', { maxScan: 30 });
        expect(soonOk(F.list), 'floors ' + JSON.stringify(pin)).toBe('');
      }
      expect(soonOk(E.bestAvailable(S, { sort: 'soonest', limit: 40, maxScan: 40, includeInfeasible: true }).list)).toBe('');
    }
  }, 240000);
  it('the 5 / 3 floors still hold with Soonest bought in the default view (they hold for the other sorts in ba10)', () => {
    for (const S of [small(), modest()]) {
      const R = E.bestAutoPick(S, {}, 'soonest', { maxScan: 60 });
      expect(R.list.length).toBe(10);
      expect(R.list.filter((r) => r.feasible && r.cat === 'house' && r.cf > 0).length).toBeGreaterThanOrEqual(5);
      expect(R.list.filter((r) => r.feasible && r.cf > 400).length).toBeGreaterThanOrEqual(3);
    }
  }, 240000);
});
describe('BA12 the buy month is the one Can I buy this? and auto-place use (independent oracle)', () => {
  it('a sample of examples: the scan month equals E.plan(state + the example added like the Add button).purchase, and the verdict equals E.feasible', () => {
    const S = modest(), R = E.bestAvailable(S, { sort: 'soonest', region: 'Atlanta GA', limit: 60, maxScan: 60, includeInfeasible: true, prefilter: false });
    const sample = R.list.filter((r, i) => i % 6 === 0).slice(0, 10);
    expect(sample.length).toBeGreaterThan(4);
    for (const r of sample) {
      const S2 = E.cloneS ? E.cloneS(S) : JSON.parse(JSON.stringify(S)), h = E.exampleAsset(r.ex);
      E.register(S2, h);
      S2.houses.push(h);
      const pl = E.plan(E.withVeh(S2, S2.veh)), m = pl.purchase[h.id];
      expect(isFinite(m) ? m : Infinity, r.id).toBe(isFinite(r.month) ? r.month : Infinity);
      if (isFinite(m) && m <= pl.planM) {
        const A = E.feasible(S2, pl).assets[h.id], v = A.verdict === 'yes' ? 'ok' : A.verdict;
        expect(v, r.id).toBe(r.verdict);
      }
    }
  }, 120000);
  it('a card the prefilter ruled out still gets its buy month from the same planner run (the cards on screen only)', () => {
    const S = modest(), R = E.bestAvailable(S, { types: ['house'], region: 'Jacksonville FL', loanId: 'dscr', maxPrice: 250000, includeInfeasible: true, limit: 10, maxScan: 40 });
    const pre = R.list.filter((r) => r.pre);
    expect(pre.filter((r) => /^Lender rule - DSCR/.test(r.short) && isFinite(r.month)).length, 'lender-rule cards with a buy month').toBeGreaterThan(0); /* the planner would buy them; the lender rule is why they are 'Not yet' */
    pre.forEach((r) => {
      const S2 = JSON.parse(JSON.stringify(S)), h = E.exampleAsset(r.ex);
      E.register(S2, h);
      S2.houses.push(h);
      const m = E.plan(E.withVeh(S2, S2.veh)).purchase[h.id];
      expect(r.month, r.id).toBe(isFinite(m) ? m : Infinity);
    });
  }, 120000);
  it('workers and the in-thread scan give the same Soonest bought list (real worker_threads)', async () => {
    const WCODE = `const { parentPort } = require('worker_threads'); const E = require(${JSON.stringify(ENGINE)});
const scope = { Engine: E, postMessage: (m) => parentPort.postMessage(m) }; (${E.bestWorkerInit.toString()})(scope);
parentPort.on('message', (d) => scope.onmessage({ data: d }));`;
    const o = { sort: 'soonest', limit: 10, autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 }, maxScan: 40 };
    const slim = (R) => R.list.map((r) => [r.id, r.rank, r.month, r.nwEnd, r.verdict, r.why]);
    const ref = slim(E.bestAvailable(modest(), o));
    E.bestClearMemo();
    const S2 = modest(), sc = E.bestScan(S2, o), ws = [];
    for (let k = 0; k < 3; k++) {
      const nw = new Worker(WCODE, { eval: true }), w = { onmessage: null, onerror: null, postMessage: (m) => nw.postMessage(m), terminate: () => nw.terminate() };
      nw.on('message', (d) => w.onmessage && w.onmessage({ data: d }));
      ws.push(w);
    }
    const par = E.bestParallel(sc, ws, S2, { chunk: 3 });
    await new Promise((res, rej) => { const t0 = Date.now(), id = setInterval(() => { if (sc.progress().finished) { clearInterval(id); res(); } else if (Date.now() - t0 > 90000) { clearInterval(id); rej(new Error('timeout')); } }, 20); });
    expect(par.failed()).toBe(false);
    expect(slim(sc.partial())).toEqual(ref);
    ws.forEach((w) => w.terminate());
  }, 120000);
});
describe('BA12 every card says when the plan can buy it', () => {
  it('bestWhenText: month-year = buy month + plan start; never bought = the plain sentence with the planner\'s years', () => {
    const d = dtmFrom(2026, 11); /* plan starts Dec 2026 */
    expect(E.bestWhenText(0, 50, d)).toBe('now · Dec 2026');
    expect(E.bestWhenText(7, 50, d)).toBe('in 7 mo · Jul 2027');
    expect(E.bestWhenText(88, 50, d)).toBe('in 7.3 yr · Apr 2034');
    expect(E.bestWhenText(Infinity, 50, d)).toBe('Your plan cannot buy this within 50 years');
    expect(E.bestBase(modest()).simYears).toBe(50); /* the default horizon: the planner looks 600 months ahead */
  });
  it('every card of every rank x Type x Price view (Let the app pick, with the not-affordable ones) has a buy-time line that matches its month', () => {
    const S = modest(), base = E.bestBase(S), d = dtmFrom(2026, 11);
    let n = 0;
    for (const types of [null, ['house'], ['multi'], ['commercial'], ['business']])
      for (const [lo, hi] of [[0, 0], [0, 250000], [250000, 1000000], [1000000, 0]]) {
        const views = E.BEST_SORTS.map((sort) => E.bestAutoPick(S, { types, minPrice: lo, maxPrice: hi }, sort, { maxScan: 20, includeInfeasible: true, limit: 10 }));
        views.forEach((R) => R.list.forEach((r) => {
          const t = E.bestWhenText(r.month, base.simYears, d);
          expect(t, r.id).toMatch(WHEN);
          expect(typeof r.month === 'number' && !Number.isNaN(r.month), r.id + ' month').toBe(true);
          if (isFinite(r.month)) expect(t.endsWith(' · ' + d(r.month)), r.id).toBe(true);
          n++;
        }));
      }
    expect(n).toBeGreaterThan(500);
  }, 600000);
});
describe('E-BA12-1 the summary never repeats a label', () => {
  it('Austin\'s filters (Type and Loan left to the app, Under $250K, Atlanta GA; Rank by DSCR): "Cash purchase" once', () => {
    const S = modest(), R = E.bestAutoPick(S, { region: 'Atlanta GA', minPrice: 0, maxPrice: 250000 }, 'dscr', {});
    const nm = (id) => (E.bestFacets().loans.find((l) => l.id === id) || { name: id }).name;
    const ids = E.bestPickedOf(R.list).loans.map((l) => l.id);
    expect(ids.filter((id) => nm(id) === 'Cash purchase').length).toBeGreaterThan(1); /* the state that showed the bug: two loan ids with the same name */
    const parts = E.bestCoverParts(R.list, (t) => t, nm);
    parts.forEach((p) => { const a = p.split(', '); expect(new Set(a).size, p).toBe(a.length); });
    expect(parts.join(' · ').match(/Cash purchase/g).length).toBe(1);
  });
  it('types and regions are de-duplicated by their words too', () => {
    const list = [{ cat: 'house', ex: { region: 'Atlanta GA', loanId: 'cashh' } }, { cat: 'multi', ex: { region: 'Atlanta GA', loanId: 'mfCash' } }, { cat: 'business', ex: { region: 'Austin TX', loanId: 'cashb' } }];
    expect(E.bestCoverParts(list, () => 'Homes', () => 'Cash purchase')).toEqual(['2 regions', 'Homes', 'Cash purchase']);
  });
});
