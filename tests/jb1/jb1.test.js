/* JB1 (Austin, 12-07): (A) "Who helps you qualify" defaults to $0; (B) several jobs, each with a start and an optional end (year + month in the UI),
   pay as salary or hourly, income counted only between start and end.  Run: npx vitest run tests/jb1 */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, G, P, A } = fx;
const close = (a, b, d = 0.01) => expect(Math.abs(a - b)).toBeLessThan(d);
const sal = (id, gross, start, end) => ({ id, name: id, kind: 'salary', gross, raise: 0, tax: 20, hours: 40, start, end: end === undefined ? null : end });
const mk = (jobs, g) => E.normalize({ g: Object.assign(G(), { p1: 0, p2: 0, otherDebt: 0 }, g || {}), p: P({ cash: 10000, living: 1000, jobs: jobs.map((j) => j) }), houses: [A({ id: 'a', price: 200000, dp: 20, rent: 2000, tax: 100, ins: 50, loanId: 'conv30', io: false, rate: 7 })] });

describe('JB1-A the co-signer defaults are $0, stored values stay', () => {
  it('new installs and unset profiles get 0 / 0', () => {
    expect(E.GDEF.p1).toBe(0);
    expect(E.GDEF.p2).toBe(0);
    expect(E.seed().g.p1).toBe(0);
    expect(E.normalize({ g: {}, p: E.samplePersonal(), houses: [] }).g.p2).toBe(0);
  });
  it('a stored 200000 stays 200000 (never migrated)', () => {
    const S = E.normalize({ g: { p1: 200000, p2: 200000 }, p: E.samplePersonal(), houses: [] });
    expect(S.g.p1).toBe(200000);
    expect(S.g.p2).toBe(200000);
  });
  it('qualifying income is the jobs + co-signers; with no co-signer it is the jobs only', () => {
    const a = E.plan(mk([sal('j', 120000, 0)], { p1: 0, p2: 0 })), b = E.plan(mk([sal('j', 120000, 0)], { p1: 12000, p2: 0 }));
    close(b.series.dtiInc[0] - a.series.dtiInc[0], 1000, 0.5);
  });
});

describe('JB1-B jobs with start and end months', () => {
  it('a job that starts in month 12 pays nothing before it and pays from it', () => {
    const j = sal('j', 120000, 12);
    expect(E.jobMonthly(j, 11)).toBe(0);
    close(E.jobMonthly(j, 12), 10000);
    const S = mk([j]);
    expect(E.jobsGross(S, 0)).toBe(0);
    close(E.jobsGross(S, 12), 10000);
    expect(E.finance(S, E.plan(S)).series.income[11]).toBe(0);
  });
  it('a job that ends in month 9 pays months 0-8 and stops from month 9', () => {
    const j = sal('j', 120000, 0, 9);
    close(E.jobMonthly(j, 8), 10000);
    expect(E.jobMonthly(j, 9)).toBe(0);
    const S = mk([j]), f = E.finance(S, E.plan(S));
    expect(f.series.income[8]).toBeGreaterThan(0);
    expect(f.series.income[9]).toBe(0);
  });
  it('two overlapping jobs add up, and only inside their own windows', () => {
    const S = mk([sal('a', 60000, 0, 20), sal('b', 36000, 10, 30)]);
    close(E.jobsGross(S, 5), 5000);
    close(E.jobsGross(S, 15), 8000);
    close(E.jobsGross(S, 25), 3000);
    expect(E.jobsGross(S, 30)).toBe(0);
    const pl = E.plan(S);
    expect(pl.series.dtiInc[15]).toBeGreaterThan(pl.series.dtiInc[25]);
    close(pl.series.dtiInc[15] - pl.series.dtiInc[25], 5000 + 0 /* rent same */, 400);
  });
  it('an hourly job is rate x hours x weeks / 12 (52 weeks: rate x hours x 52 / 12)', () => {
    const p = E.normalizePersonal(P({ jobs: [{ id: 'h', kind: 'hourly', wage: 20, hours: 30, weeks: 52, tips: 0, start: 0, end: null, tax: 20 }] }));
    close(E.jobMonthly(p.jobs[0], 0), (20 * 30 * 52) / 12, 0.05);
  });
  it('removing a job removes its income (and the others stay)', () => {
    const S = mk([sal('a', 60000, 0), sal('b', 36000, 0)]);
    close(E.jobsGross(S, 0), 8000);
    S.p.jobs = S.p.jobs.filter((j) => j.id !== 'b');
    close(E.jobsGross(S, 0), 5000);
  });
  it('migration is additive: a stored single job (old shape, no start/end keys) becomes job 1 with the same numbers', () => {
    const old = P({ jobs: [{ id: 'job1', name: 'Day job (salary)', kind: 'salary', gross: 96000, raise: 3, tax: 24, hours: 40 }] });
    const n = E.normalizePersonal(old);
    expect(n.jobs.length).toBe(1);
    expect(n.jobs[0].start).toBe(0);
    expect(n.jobs[0].end).toBe(null);
    close(E.jobMonthly(n.jobs[0], 0), 8000);
    close(E.jobMonthly(n.jobs[0], 12), 8000 * 1.03);
  });
  it('the default 36-asset plan: figures unchanged except the DTI the co-signer default moved', () => {
    const S = E.seedPlan(), pl = E.plan(S), f = E.finance(S, pl);
    const buys = Object.values(pl.purchase).filter(isFinite).sort((a, b) => a - b);
    expect(f.status).toBe('yes');
    /* EXPECTATION CHANGE (VA1, Austin Dec 17: a planned home's value-add budget is paid after the buy, not in the cash to close; option A Dec 23: from cash, then the line's room, then savings): first buy 6 -> 0, last buy 278 (same), horizon NW 296419541.6760633 -> 296398682.6528977 (rvfix 1af0523 -> now) */ expect(buys[0]).toBe(0);
    expect(buys.length).toBe(36);
    expect(buys[buys.length - 1]).toBe(278);
    close(pl.horizon.nw, 296398682.6528977, 0.01);
    expect(pl.worst.dti).toBeLessThan(43);
  });
});
