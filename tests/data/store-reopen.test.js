import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const SCH = require('../../data/schema.js');
const { createStore } = require('../../data/store.js');

/* an IDBFactory whose connections can be closed from outside, the way a browser does (storage pressure, version change, profile cleanup) */
const spy = () => {
  const f = new IDBFactory(), conns = [], opens = { n: 0 };
  const o = f.open.bind(f);
  f.open = (...a) => { opens.n++; const r = o(...a); r.addEventListener('success', () => conns.push(r.result)); return r; };
  const closeAll = () => conns.forEach((d) => { d.close(); if (d.onclose) d.onclose(); });
  return { f, conns, opens, closeAll };
};
const port = () => { const s = E.seedPlan(); s.v = 21; E.normalize(s); return SCH.toV22(s, { id: 'current' }); };

describe('E-IDB1 closed connection', () => {
  it('works after the connection is closed (load, save, kv, saved)', async () => {
    const { f, closeAll } = spy();
    const st = createStore({ indexedDB: f, locks: null, BroadcastChannel: null });
    await st.open();
    await st.load();
    expect((await st.save(port())).ok).toBe(true);
    closeAll();
    expect(await st.kvGet('x')).toBeUndefined();
    closeAll();
    await st.kvSet('x', 1);
    closeAll();
    expect(await st.kvGet('x')).toBe(1);
    closeAll();
    expect(await st.getSaved()).toEqual([]);
    closeAll();
    expect((await st.load()).portfolio).toBeTruthy();
  });
  it('a write after close succeeds and rev increases (also when onclose never fires)', async () => {
    const { f, conns } = spy();
    const st = createStore({ indexedDB: f, locks: null, BroadcastChannel: null });
    await st.open(); await st.load();
    const r1 = await st.save(port());
    conns.forEach((d) => d.close()); /* no onclose event: only InvalidStateError tells */
    const r2 = await st.save(port());
    expect(r2.ok).toBe(true);
    expect(r2.rev).toBe(r1.rev + 1);
    conns.forEach((d) => d.close());
    const r3 = await st.save(port());
    expect(r3.rev).toBe(r2.rev + 1);
    expect((await st.load()).rev).toBe(r3.rev);
  });
  it('concurrent opens share one connection', async () => {
    const { f, opens } = spy();
    const st = createStore({ indexedDB: f, locks: null, BroadcastChannel: null });
    await Promise.all([st.open(), st.open(), st.load().catch(() => {}), st.kvGet('a'), st.kvGet('b')]);
    expect(opens.n).toBe(1);
  });
});
