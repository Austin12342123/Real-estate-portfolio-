/* BA9: worker-chunked Best available scan equals the in-thread scan (all 5 sorts, 2 plans), including real worker_threads isolates and the fallback paths.
   Run: npx vitest run tests/best/ba9.test.js */
import { describe, it, expect } from 'vitest';
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import fx from '../fixtures/money.js';
const { E } = fx;
const ENGINE = path.resolve(__dirname, '../../prototype/v4/engine.js');
const SORTS = ['networth', 'cashflow', 'coc', 'dscr', 'cash'];
const plans = [['seed plan', () => E.seedPlan()], ['low-cash plan', () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 3); S.p.cash = 8000; return S; }]];
const slim = (R) => [R.feasibleCount, R.total, R.rejected.length, R.list.map((r) => [r.id, r.rank, r.verdict, r.nwEnd, r.nwGain, r.cf, r.cash, r.month, r.dscr, r.coc, r.short, r.why])];
/* the worker program is the text of E.bestWorkerInit, exactly as the page puts it into a Blob worker (engine source + this function's text) */
const WCODE = `const { parentPort } = require('worker_threads'); const E = require(${JSON.stringify(ENGINE)});
const scope = { Engine: E, postMessage: (m) => parentPort.postMessage(m) }; (${E.bestWorkerInit.toString()})(scope);
parentPort.on('message', (d) => scope.onmessage({ data: d }));`;
function spawn(n, opt) {
  const ws = [];
  for (let k = 0; k < n; k++) {
    const nw = new Worker(WCODE, { eval: true });
    const w = { onmessage: null, onerror: null, postMessage: (m) => nw.postMessage(m), terminate: () => nw.terminate() };
    nw.on('message', (d) => w.onmessage && w.onmessage({ data: d }));
    nw.on('error', (e) => w.onerror && w.onerror(e));
    ws.push(w);
  }
  return ws;
}
const waitDone = (sc, ms) => new Promise((res, rej) => { const t0 = Date.now(); const id = setInterval(() => { if (sc.progress().finished) { clearInterval(id); res(); } else if (Date.now() - t0 > ms) { clearInterval(id); rej(new Error('timeout')); } }, 20); });
describe('BA9 worker pool equals the in-thread scan', () => {
  for (const [name, mk] of plans) {
    it(name + ': 3 real workers, chunks of 3, same list for all 5 sorts', async () => {
      for (const sort of SORTS) {
        const S = mk(), o = { sort, limit: 10 };
        const ref = slim(E.bestAvailable(JSON.parse(JSON.stringify(S)), o)); /* in-thread, run before the worker scan so the memo cannot help the pool */
        const S2 = mk();
        E.bestClearMemo();
        const sc = E.bestScan(S2, Object.assign({ sort, limit: 10 }));
        const ws = spawn(3);
        let ticks = 0;
        const par = E.bestParallel(sc, ws, S2, { chunk: 3, onTick: () => ticks++ });
        await waitDone(sc, 60000);
        expect(par.failed()).toBe(false);
        expect(ticks).toBeGreaterThan(1);
        expect(sc.progress().checked).toBe(sc.progress().scanned);
        /* the pool's finished partial() equals the in-thread bestAvailable, and so does bestAvailable served from the pool-filled memo */
        expect(slim(sc.partial())).toEqual(ref);
        expect(slim(E.bestAvailable(S2, { sort, limit: 10 }))).toEqual(ref);
        ws.forEach((w) => w.terminate());
      }
    }, 120000);
  }
  it('records from a worker equal the in-thread records field by field (Infinity, nulls, prefiltered)', async () => {
    E.bestClearMemo();
    const S = E.seedPlan(), sc = E.bestScan(S, { limit: 10 }), cands = [];
    for (let k = 0; k < 8; k++) { const x = sc.next(1); if (x.length) cands.push(x[0]); }
    sc.release();
    const [w] = spawn(1);
    const got = await new Promise((res) => { w.onmessage = (e) => { if (e.data.t === 'ready') w.postMessage({ t: 'run', id: 1, sid: 7, usePre: true, cands: cands.map((c) => E.bestPlain(c.cand)) }); else res(e.data); }; w.postMessage({ t: 'init', sid: 7, S }); });
    expect(got.t).toBe('res');
    E.bestClearMemo();
    const S2 = E.seedPlan();
    cands.forEach((c, k) => { const r = Object.assign({}, E.bestEvaluate(S2, c.cand, undefined, true)); delete r.ex; expect(got.recs[k]).toEqual(r); });
    w.terminate();
  }, 60000);
});
describe('BA9 fallback', () => {
  it('a worker that errors hands its chunk back and the in-thread step finishes with the same list', async () => {
    E.bestClearMemo();
    const S = E.seedPlan(), sc = E.bestScan(S, { limit: 10 });
    const bad = { onmessage: null, onerror: null, postMessage(m) { if (m.t === 'init') setTimeout(() => this.onerror && this.onerror({ message: 'boom' }), 5); }, terminate() {} };
    let why = '';
    const par = E.bestParallel(sc, [bad], S, { onFail: (w) => (why = w) });
    await new Promise((r) => setTimeout(r, 40));
    expect(par.failed()).toBe(true);
    expect(why).toBe('boom');
    while (!sc.step(1000).finished);
    const got = slim(sc.partial()); E.bestClearMemo(); expect(got).toEqual(slim(E.bestAvailable(E.seedPlan(), { limit: 10 })));
  }, 60000);
  it('a worker that dies mid-scan (after some results): released chunks are finished in-thread, list identical', async () => {
    E.bestClearMemo();
    const S = E.seedPlan(), sc = E.bestScan(S, { limit: 10 });
    const [good] = spawn(1);
    let n = 0;
    const flaky = { onmessage: good.onmessage, onerror: null, postMessage(m) { if (m.t === 'run' && ++n > 3) { setTimeout(() => this.onerror({ message: 'died' }), 1); return; } good.postMessage(m); }, terminate() { good.terminate(); } };
    const par = E.bestParallel(sc, [flaky], S, {});
    good.onmessage = (e) => flaky.onmessage && flaky.onmessage(e);
    await new Promise((r) => setTimeout(r, 1500));
    expect(par.failed()).toBe(true);
    expect(sc.progress().done).toBeGreaterThan(0);
    while (!sc.step(1000).finished);
    const got = slim(sc.partial()); E.bestClearMemo(); expect(got).toEqual(slim(E.bestAvailable(E.seedPlan(), { limit: 10 })));
    good.terminate();
  }, 60000);
  it('a postMessage that throws (state not cloneable) fails cleanly; stale-scan messages are ignored', () => {
    E.bestClearMemo();
    const S = E.seedPlan(), sc = E.bestScan(S, { limit: 10 });
    const w = { onmessage: null, onerror: null, postMessage() { throw new Error('DataCloneError'); }, terminate() {} };
    let why = '';
    const par = E.bestParallel(sc, [w], S, { onFail: (x) => (why = x) });
    expect(par.failed()).toBe(true);
    expect(why).toMatch(/DataCloneError/);
    w.onmessage({ data: { t: 'res', id: 99, sid: 12345, recs: [] } }); /* ignored, no throw */
    while (!sc.step(1000).finished);
    expect(sc.progress().checked).toBe(sc.progress().scanned);
  });
});
describe('BA9+BA5 partial() before any example is evaluated', () => {
  it('does not throw while workers still hold every candidate', () => {
    E.bestClearMemo();
    const sc = E.bestScan(E.seedPlan(), { limit: 10, type: 'homes', price: 'u250', region: 'Atlanta GA' });
    sc.next(3); /* handed to workers, nothing accepted yet */
    expect(() => sc.partial()).not.toThrow();
    sc.release(); sc.cancel();
  });
});
