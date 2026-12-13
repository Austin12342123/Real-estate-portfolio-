/* BA10 (Austin): "at least 5 homes need to appear cash flow positive. At least 3 assets make more than 400/month. ... the user should allow the app pick specific filter selections ... allow the app to choose the rest ...
   it gives the best assets they can afford." Engine checks: E.bestAutoPick, the cash-flow-first ranking, the floors, pinned filters respected, DSCR vs cash flow basis.
   Cash flow everywhere = the figure the cards show (exampleMetrics cf = net income after vacancy, management, repairs, tax, insurance, HOA minus the loan payment). Run: npx vitest run tests/best/ba10.test.js */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const small = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); return S; };
const modest = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; return S; };
const PR = [[0, 0], [0, 250000], [250000, 1000000], [1000000, 0]];
const TY = [null, ['house'], ['multi'], ['commercial'], ['business']];
const pos = (R) => R.list.filter((r) => r.feasible && r.cat === 'house' && r.cf > 0).length;
const big = (R) => R.list.filter((r) => r.feasible && r.cf > 400).length;
describe('BA10 DSCR vs cash flow: both numbers are right, on different bases', () => {
  it('a card with DSCR above 1.1 and negative cash flow is the normal case: DSCR = rent / (loan payment + tax + insurance + HOA); cash flow also pays vacancy, management and repairs', () => {
    const S = small(), ex = E.bestGenAll().find((x) => x.region === 'Atlanta GA' && x.cat === 'house' && x.loanId === 'dscr' && x.f.price > 200000 && x.f.price < 245000), m = E.exampleMetrics(S, ex), d = E.dscrOf(S, m.h);
    expect(d.basis).toBe('lender');
    expect(m.dscr).toBeCloseTo(m.rent / (m.pay + ex.f.tax + ex.f.ins + (ex.f.hoa || 0)), 6);
    const egi = m.rent * (1 - S.g.vac / 100), costs = ex.f.tax + ex.f.ins + (ex.f.hoa || 0) + (S.g.maint / 100) * m.price / 12 + (S.g.mgmt / 100) * egi;
    expect(m.cf).toBeCloseTo(egi - costs - m.pay, 6); /* the card's cash flow */
    expect(m.dscr).toBeGreaterThan(1.1);
    expect(m.cf).toBeLessThan(0);
    const r = E.bestEvaluate(S, { ex, src: 'catalog', key: ex.id });
    expect(r.cf).toBeCloseTo(m.cf, 6); /* the scan record, and the plan's own cash flow for it, are the same number */
    expect(r.dscr).toBeCloseTo(m.dscr, 6);
  });
  it('the reason line never quotes one example\'s dollar figure for all of them', () => {
    const S = modest(), R = E.bestAvailable(S, { types: ['house'], region: 'Atlanta GA', maxPrice: 250000, loanId: 'dscr', limit: 10, includeInfeasible: true, autoPick: true });
    expect(R.feasibleCount).toBeLessThan(R.scanned);
    if (R.none) expect(R.none).not.toMatch(/\$\d/);
  });
});
describe('BA10 Let the app pick: E.bestAutoPick', () => {
  it('pinned filters are strictly respected, unpinned ones are chosen by the app; the words say which', () => {
    const S = small(), R = E.bestAutoPick(S, { loanId: 'dscr', minPrice: 0, maxPrice: 250000 }, 'networth', { maxScan: 30 });
    expect(R.list.length).toBeGreaterThan(0);
    R.list.forEach((r) => { expect(r.ex.loanId).toBe('dscr'); expect(r.price).toBeLessThanOrEqual(250000); });
    expect(R.pinned.sort()).toEqual(['loan', 'price']);
    expect(R.auto.sort()).toEqual(['region', 'types']);
    expect(R.words).toMatch(/looked at all regions and types and picked these/);
    expect(new Set(R.picked.regions.map((x) => x.id)).size).toBeGreaterThan(2); /* it really searched across regions */
    expect(new Set(R.picked.types.map((x) => x.id)).size).toBeGreaterThanOrEqual(1);
    expect(E.bestPickedWords({})).toMatch(/all regions, types, loan types and price ranges/);
    expect(E.bestPickedWords({ types: ['house'], region: 'Atlanta GA', loanId: 'dscr', minPrice: 1 })).toMatch(/You chose every filter/);
  });
  it('every sentence it shows is plain: at most 40 words', () => {
    ['', 'types', 'price', 'region', 'loan'].forEach((k) => {
      const w = E.bestPickedWords(k ? { types: k === 'types' ? ['house'] : null, minPrice: k === 'price' ? 1 : 0, region: k === 'region' ? 'Atlanta GA' : null, loanId: k === 'loan' ? 'dscr' : null } : {});
      w.split(/(?<=[.!?])\s+/).forEach((s) => expect(s.split(/\s+/).length).toBeLessThanOrEqual(40));
    });
  });
  it('deterministic, never changes the state', () => {
    const S = small(), before = JSON.stringify(S), a = E.bestAutoPick(S, { types: ['house'] }, 'cashflow', { maxScan: 24 }), b = E.bestAutoPick(S, { types: ['house'] }, 'cashflow', { maxScan: 24 });
    expect(JSON.stringify(S)).toBe(before);
    expect(JSON.stringify(a.list.map((r) => [r.id, r.cf, r.why]))).toBe(JSON.stringify(b.list.map((r) => [r.id, r.cf, r.why])));
  });
  it('a pinned region and type give a list inside them (Austin\'s screenshot filters), affordable ones first, the others below', () => {
    const S = modest(), R = E.bestAutoPick(S, { types: ['house'], region: 'Atlanta GA', minPrice: 0, maxPrice: 250000 }, 'networth', { maxScan: 40, includeInfeasible: true, limit: 14 });
    R.list.forEach((r) => { expect(r.cat).toBe('house'); expect(r.ex.region).toBe('Atlanta GA'); expect(r.price).toBeLessThanOrEqual(250000); });
    let seenNo = false;
    R.list.forEach((r) => { if (!r.feasible) seenNo = true; else expect(seenNo, 'an affordable example below an unaffordable one').toBe(false); });
  });
});
describe('BA10 ranking: the ones that make money and that the plan can buy come first', () => {
  it('feasible first, then cash flowing first, then the sort; unaffordable examples never above an affordable one (every sort)', () => {
    const S = small();
    E.BEST_SORTS.forEach((sort) => {
      const R = E.bestAutoPick(S, {}, sort, { maxScan: 30, includeInfeasible: true, limit: 30 });
      let phase = 0; /* 0 feasible + cash flowing, 1 feasible losing/zero, 2 not feasible */
      R.list.forEach((r) => {
        const ph = !r.feasible ? 2 : r.cf > 0 ? 0 : 1;
        expect(ph, sort + ': ' + r.id + ' out of order').toBeGreaterThanOrEqual(phase);
        phase = ph;
      });
    });
  });
  it('the unaffordable ones are listed cheapest-to-start first (closest to affordable)', () => {
    const S = modest(), R = E.bestAvailable(S, { types: ['house'], region: 'Atlanta GA', includeInfeasible: true, autoPick: true, cfFirst: true, limit: 60, maxScan: 60 }), no = R.list.filter((r) => !r.feasible);
    no.forEach((r, i) => { if (i) expect(r.cash).toBeGreaterThanOrEqual(no[i - 1].cash); });
  });
  it('without the new options the old ranking is unchanged (no cfFirst, no floors, no autoPick)', () => {
    const S = small(), a = E.bestAvailable(S, { limit: 20, maxScan: 20 });
    for (let i = 1; i < a.list.length; i++) expect(a.list[i].nwEnd).toBeLessThanOrEqual(a.list[i - 1].nwEnd + 1e-6);
  });
});
describe('BA10 cash flow guarantees (measured with the cards\' own cash flow)', () => {
  it('default view (everything left to the app): at least 5 cash flowing homes and 3 assets over $400 a month, for three different plans and every sort', () => {
    [['small', small()], ['modest', modest()], ['seed', E.seedPlan()]].forEach(([n, S]) => {
      ['networth', 'cashflow', 'coc', 'dscr', 'cash'].forEach((sort) => {
        if (n === 'seed' && sort !== 'networth' && sort !== 'cash') return; /* the 36-asset plan is slow: two sorts */
        const R = E.bestAutoPick(S, {}, sort, { maxScan: n === 'seed' ? 40 : 60 });
        expect(R.list.length).toBe(10);
        expect(pos(R), n + '/' + sort + ' cash flowing homes').toBeGreaterThanOrEqual(5);
        expect(big(R), n + '/' + sort + ' assets over $400').toBeGreaterThanOrEqual(3);
      });
    });
  }, 300000);
  it('each Type filter: Homes list has at least 5 cash flowing homes; every Type has at least 3 assets over $400 a month', () => {
    const S = small();
    [['house'], ['multi'], ['commercial'], ['business']].forEach((t) => {
      const R = E.bestAutoPick(S, { types: t }, 'networth', { maxScan: 60 });
      expect(big(R), t + ' over $400').toBeGreaterThanOrEqual(3);
      if (t[0] === 'house') expect(pos(R), 'homes cash flowing').toBeGreaterThanOrEqual(5);
    });
  }, 120000);
  it('at least 200 sampled filter combinations (Type x Price x Region x Loan, each pinned or left to the app): the guarantees hold where they can; the cells where they cannot are listed with the reason', () => {
    const S = small();
    let seed = 20261213;
    const rnd = (n) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
    const bad = [], short = [], seen = new Set();
    let n = 0;
    for (let tries = 0; n < 220 && tries < 600; tries++) {
      const ty = TY[rnd(TY.length)], pr = PR[rnd(PR.length)], F = E.bestFacets({ types: ty, minPrice: pr[0], maxPrice: pr[1] });
      const region = rnd(3) ? F.regions[rnd(F.regions.length)].id : null, loan = rnd(2) ? F.loans[rnd(F.loans.length)].id : null,
        key = JSON.stringify([ty, pr, region, loan]);
      if (seen.has(key)) continue;
      seen.add(key);
      const R = E.bestAutoPick(S, { types: ty, minPrice: pr[0], maxPrice: pr[1], region, loanId: loan }, 'networth', { maxScan: 24 });
      n++;
      R.list.forEach((r) => { /* pinned filters strictly respected */
        if (ty) expect(ty).toContain(r.cat);
        if (region) expect(r.ex.region).toBe(region);
        if (loan) expect(r.ex.loanId).toBe(loan);
        expect(r.price).toBeGreaterThanOrEqual(pr[0]);
        if (pr[1]) expect(r.price).toBeLessThanOrEqual(pr[1]);
      });
      /* what the scan found for this combination (same candidates, no limit): the floors must show 5 cash flowing homes and 3 over $400 whenever the scan found that many the plan can buy */
      const all = E.bestAvailable(S, E.bestAutoOpts({ types: ty, minPrice: pr[0], maxPrice: pr[1], region, loanId: loan }, 'networth', { maxScan: 24, limit: 500 })),
        availH = all.list.filter((r) => r.cat === 'house' && r.cf > 0).length, avail4 = all.list.filter((r) => r.cf > 400).length;
      if (pos(R) < Math.min(5, availH) || big(R) < Math.min(3, avail4)) bad.push({ key, homes: pos(R), over400: big(R), availH, avail4 });
      if (availH < 5 || avail4 < 3) short.push(key + ' (homes+ ' + availH + ', over400 ' + avail4 + ')');
    }
    expect(n).toBeGreaterThanOrEqual(200);
    console.log('BA10 sampled combinations: ' + n + '; floors not honoured: ' + bad.length + '; combinations where fewer than 5 cash flowing homes or 3 over $400 can be bought at all (guarantee infeasible, shown as found): ' + short.length + ' e.g. ' + short.slice(0, 5).join(' | '));
    expect(bad, 'the floors must hold whenever the scan found enough').toEqual([]);
  }, 600000);
});
describe('BA10 the whole planned portfolio counts (Austin: "accounts for the users planned portfolio")', () => {
  const withPlanned = (k) => { const S = E.seedPlan(), owned = S.houses.filter((h) => h.status === 'owned'), pl = S.houses.filter((h) => h.status !== 'owned'); S.houses = owned.concat(pl.slice(0, k)); return S; };
  it('the same example gets a later buy month, a different verdict and a different net worth gain when planned assets use up the cash first; the candidate is bought last in the buy order', () => {
    const ex = E.bestGenAll().find((x) => x.cat === 'house' && x.loanId === 'dscr' && x.region === 'Memphis TN' && x.f.price > 150000 && x.f.price < 245000);
    const rs = [0, 5, 12].map((k) => { const S = withPlanned(k); return { k, S, r: E.bestEvaluate(S, { ex, src: 'catalog', key: ex.id }) }; });
    expect(rs[0].S.houses.filter((h) => h.status !== 'owned').length).toBe(0);
    expect(rs[1].S.houses.filter((h) => h.status !== 'owned').length).toBe(5);
    expect(rs[0].r.month).toBeLessThan(rs[1].r.month);
    expect(rs[1].r.month).toBeLessThan(rs[2].r.month);
    expect(new Set(rs.map((x) => Math.round(x.r.nwGain))).size).toBe(3);
    expect(new Set(rs.map((x) => x.r.verdict + '|' + x.r.short)).size).toBeGreaterThanOrEqual(2);
    expect(rs[0].r.cf).toBeCloseTo(rs[2].r.cf, 6); /* the card's cash flow is the example's own; the timing and the gain are the plan's */
    const S = rs[1].S, h = E.bestAsset(ex, 'ba-x'), S2 = Object.assign({}, S, { houses: S.houses.concat([h]) }), pl = E.planR(S2);
    S.houses.filter((x) => x.status !== 'owned').forEach((x) => expect(pl.purchase[x.id]).toBeLessThanOrEqual(pl.purchase[h.id]));
  });
  it('whole lists differ between a plan with no planned assets and the same plan with 5 planned', () => {
    const a = E.bestAutoPick(withPlanned(0), { types: ['house'] }, 'networth', { maxScan: 20 }), b = E.bestAutoPick(withPlanned(5), { types: ['house'] }, 'networth', { maxScan: 20 });
    expect(JSON.stringify(a.list.map((r) => [r.id, r.month, Math.round(r.nwGain)]))).not.toBe(JSON.stringify(b.list.map((r) => [r.id, r.month, Math.round(r.nwGain)])));
  });
});
