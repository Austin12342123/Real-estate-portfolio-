import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../../prototype/v4/engine.js');
const SCH = require('../../data/schema.js');
const { createStore } = require('../../data/store.js');

const figures = (S) => { const pl = E.plan(S); return JSON.stringify({ today: E.todayTotals(S, pl), purchase: pl.purchase, final: pl.final }); };
const withNotes = () => {
  const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal();
  S.notes = [
    { id: 'n-1', text: 'Call the lender', pinned: true, assetId: null, createdAt: 1000, updatedAt: 1000 },
    { id: 'n-2', text: 'Roof quote', pinned: false, assetId: S.houses[0].id, createdAt: 2000, updatedAt: 2500 },
  ];
  return S;
};

describe('N1 notes in the v22 schema (additive: no schema version change, no portfolio replaced)', () => {
  it('toV22 puts notes in the top-level notes[] with envelope fields and validates', () => {
    const S = withNotes(), p = SCH.toV22(S, { now: 5000 });
    expect(SCH.validate(p)).toEqual([]);
    expect(p.schemaVersion).toBe(22);
    expect(p.notes).toHaveLength(2);
    expect(p.notes[1]).toMatchObject({ id: 'n-2', text: 'Roof quote', pinned: false, assetId: S.houses[0].id, entityId: 'ent-personal', createdAt: 2000, updatedAt: 2500 });
    expect(p.meta.legacyTop.notes).toBeUndefined();
  });
  it('round trip keeps notes and leaves the figures alone', () => {
    const S = withNotes(), back = SCH.fromV22(SCH.toV22(S, { now: 5000 }));
    expect(back.notes).toEqual(S.notes);
    const plain = E.seedPlan(); if (!plain.p) plain.p = E.samplePersonal();
    expect(figures(back)).toBe(figures(plain));
  });
  it('a portfolio with no notes stays without a notes key after a round trip', () => {
    const S = E.seedPlan(), back = SCH.fromV22(SCH.toV22(S));
    expect('notes' in back).toBe(false);
  });
  it('a note about a removed asset and damaged entries are handled, not dropped silently', () => {
    const S = withNotes(); S.notes.push({ id: 'n-3', text: 'Old', assetId: 'gone' }, null, { text: 'no id' });
    const back = SCH.fromV22(SCH.toV22(S, { now: 7 }));
    expect(back.notes.map((n) => n.id)).toEqual(['n-1', 'n-2', 'n-3']);
    expect(back.notes[2]).toMatchObject({ assetId: 'gone', pinned: false, createdAt: 7 });
  });
});

describe('N1 notes survive IndexedDB reload and a backup round trip', () => {
  it('save, reopen on the same database, same notes', async () => {
    const idb = new IDBFactory(), mk = () => createStore({ indexedDB: idb, locks: null, BroadcastChannel: null });
    const a = mk(); await a.open(); await a.claimWriter(); await a.load();
    expect((await a.save(SCH.toV22(withNotes(), { id: 'current' }))).ok).toBe(true);
    const b = mk(); await b.open(); const ld = await b.load();
    expect(SCH.fromV22(ld.portfolio).notes).toEqual(withNotes().notes);
  });
  it('backup JSON (the working portfolio) -> parse -> store -> load keeps the notes', async () => {
    const text = JSON.stringify(Object.assign({}, withNotes(), { saved: [], openOn: 'planned' }));
    const d = JSON.parse(text); delete d.saved; delete d.openOn;
    const S = E.normalize(d);
    expect(S.notes).toHaveLength(2);
    const idb = new IDBFactory(), st = createStore({ indexedDB: idb, locks: null, BroadcastChannel: null });
    await st.open(); await st.claimWriter(); await st.load();
    await st.save(SCH.toV22(S, { id: 'current' }));
    expect(SCH.fromV22((await st.load()).portfolio).notes.map((n) => n.text)).toEqual(['Call the lender', 'Roof quote']);
  });
});
