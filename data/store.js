/* IndexedDB store for the v22 portfolio (card B1). Browser global RepData.createStore, or require() in node (tests pass fake-indexeddb).
   Stores: portfolio (one record 'current' { id, rev, hash, savedAt, data }), saved (saved portfolios), snapshots (safety copies, newest 3),
   kv (flags and small values). Everything is injectable: createStore({ indexedDB, locks, BroadcastChannel, now, name }).
   Rules:
   - STALE GUARD (carried from A72F): a page remembers the rev it loaded; a save is refused (stale:true) when the stored rev differs, so a page that is
     still open on old data can never overwrite a newer stored portfolio. The check and the write are ONE transaction.
   - ONE WRITER: a tab saves only while it holds the Web Lock 'rep-v4-writer'. Other tabs are read-only and are told through a BroadcastChannel when the
     writer saved (they must reload). When the writer closes, a waiting tab gets the lock, but must reload before its first save.
   - SAFETY COPIES: only before a major change (MAJOR below). The copy and the change are one transaction; the 3 newest copies are kept and older ones are
     deleted in that same transaction. There are no daily or weekly copies. */
(function (root, factory) {
  const api = factory(typeof require === 'function' && typeof module === 'object' ? require('./schema.js') : root.RepData);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, api);
})(typeof self !== 'undefined' ? self : this, function (SCH) {
  const DB_NAME = 'rep-v4-store', DB_VER = 1, SAFE_KEEP = 3, LOCK_BASE = 'rep-v4-writer', CHAN_BASE = 'rep-v4-store';
  /* ACC1a: with a signed-in account every store, lock and channel name gets the account id, so each account has its own IndexedDB database. With no account
     (guest, gate off) ACCT is '' and every name is exactly what it was. */
  let ACCT = '';
  const setAccount = (uid) => { ACCT = uid ? String(uid) : ''; };
  const suffix = () => (ACCT ? '-' + ACCT : '');
  /* the only reasons a safety copy may be taken (a reason must start with one of these) */
  const MAJOR = ['data migration', 'backup import', 'restore', 'csv import', 'delete asset', 'delete entity'];
  const isMajor = (r) => typeof r === 'string' && MAJOR.some((m) => r.indexOf(m) === 0);
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onabort = () => rej(tx.error || new Error('transaction aborted')); tx.onerror = () => rej(tx.error); });

  function createStore(o) {
    o = o || {};
    const idb = o.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    const locks = o.locks !== undefined ? o.locks : typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null;
    const BC = o.BroadcastChannel !== undefined ? o.BroadcastChannel : typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null;
    const now = o.now || (() => Date.now());
    const name = o.name || DB_NAME + suffix(), LOCK_NAME = LOCK_BASE + suffix(), CHAN_NAME = CHAN_BASE + suffix();
    let db = null, rev = null, isWriter = !locks, needsReload = false, chan = null, releaseLock = null, listeners = [];
    /* ONE in-flight open. The browser may close the connection under the app (db.onclose, versionchange, storage pressure): forget it, and the next
       transaction reopens it once, so a closed connection never turns into 'storage unavailable' */
    let opening = null;
    const isClosed = (e) => !!e && (e.name === 'InvalidStateError' || /connection is closing|database connection is closing|has been closed/i.test(String(e.message || '')));
    const forget = (d) => () => { if (db === d) db = null; };
    function openDb() {
      if (db) return Promise.resolve(db);
      if (opening) return opening;
      if (!idb) return Promise.reject(new Error('IndexedDB is not available'));
      opening = new Promise((res, rej) => {
        const r = idb.open(name, DB_VER);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('portfolio', { keyPath: 'id' });
          d.createObjectStore('saved', { keyPath: 'id' });
          d.createObjectStore('snapshots', { keyPath: 'seq', autoIncrement: true });
          d.createObjectStore('kv', { keyPath: 'key' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('open blocked'));
      }).then((d) => {
        db = d;
        d.onclose = forget(d);
        d.onversionchange = () => { try { d.close(); } catch (e) {} forget(d)(); };
        return d;
      }).finally(() => { opening = null; });
      return opening;
    }
    /* a transaction that survives a closed connection: reopen once and retry */
    async function T(names, mode) {
      const d = await openDb();
      try { return d.transaction(names, mode); } catch (e) {
        if (!isClosed(e)) throw e;
        if (db === d) db = null;
        return (await openDb()).transaction(names, mode);
      }
    }
    const st = {
      get rev() { return rev; },
      get isWriter() { return isWriter; },
      get needsReload() { return needsReload; },
      onChange(fn) { listeners.push(fn); },
      async open() {
        if (db) return st;
        await openDb();
        if (BC && !chan) {
          chan = new BC(CHAN_NAME);
          chan.onmessage = (e) => {
            const m = e.data || {};
            if (m.type === 'saved' && m.rev !== rev) { needsReload = true; listeners.forEach((f) => f({ type: 'stale', rev: m.rev })); }
          };
        }
        return st;
      },
      close() {
        if (releaseLock) releaseLock();
        if (chan) chan.close();
        if (db) db.close();
        db = null; chan = null;
      },
      /* take the writer lock. Resolves true when this tab is the writer now, false when another tab is (this tab stays read-only and is promoted later: onChange gets {type:'writer'}) */
      async claimWriter() {
        if (!locks) { isWriter = true; return true; }
        const got = await new Promise((resolve) => {
          const hold = (granted) => {
            if (!granted) { resolve(false); return undefined; }
            resolve(true);
            return new Promise((rel) => { releaseLock = rel; });
          };
          locks.request(LOCK_NAME, { ifAvailable: true }, hold).catch(() => resolve(false));
        });
        isWriter = got;
        if (!got) {
          locks.request(LOCK_NAME, () => {
            isWriter = true; needsReload = true; /* the data this tab holds may be older than the stored one: reload before the first save */
            listeners.forEach((f) => f({ type: 'writer' }));
            return new Promise((rel) => { releaseLock = rel; });
          }).catch(() => {});
        }
        return got;
      },
      /* read the working portfolio; remembers its rev for the stale guard */
      async load() {
        const tx = await T('portfolio', 'readonly');
        const r = await req(tx.objectStore('portfolio').get('current'));
        rev = r ? r.rev : 0;
        needsReload = false;
        return r ? { portfolio: r.data, rev: r.rev, hash: r.hash } : null;
      },
      /* save the working portfolio. { ok:true, rev } | { ok:false, readonly | stale | error } ; never overwrites a newer stored portfolio */
      async save(portfolio) { return st._write(portfolio, null); },
      /* a major change: the stored portfolio is filed as a safety copy and the new one written in ONE transaction; the 3 newest copies are kept */
      async saveMajor(reason, portfolio, build, label) {
        if (!isMajor(reason)) return { ok: false, error: 'not a major change: ' + reason };
        return st._write(portfolio, { reason, build, label });
      },
      /* a major change that is not a save (nothing new to write, e.g. before deleting rows elsewhere): file a copy of the stored portfolio now */
      async snapshotNow(reason, build) {
        if (!isMajor(reason)) return { ok: false, error: 'not a major change: ' + reason };
        const tx = await T(['portfolio', 'snapshots'], 'readwrite');
        const cur = await req(tx.objectStore('portfolio').get('current'));
        if (cur) addSnap(tx, cur, reason, build);
        await done(tx);
        return { ok: true };
      },
      /* file a copy of a portfolio the caller holds (the state BEFORE a major change, which may not be stored yet); prunes to the 3 newest in the same transaction */
      async snapshotData(reason, portfolio, build, label) {
        if (!isMajor(reason)) return { ok: false, error: 'not a major change: ' + reason };
        const tx = await T('snapshots', 'readwrite');
        addSnap(tx, { hash: SCH.hashOf(portfolio), rev: rev || 0, data: portfolio }, reason, build, label);
        await done(tx);
        return { ok: true };
      },
      async _write(portfolio, major) {
        if (!isWriter) return { ok: false, readonly: true };
        if (needsReload) return { ok: false, stale: true };
        const errs = SCH.validate(portfolio);
        if (errs.length) return { ok: false, error: 'invalid portfolio: ' + errs.join(', ') };
        const tx = await T(['portfolio', 'snapshots'], 'readwrite');
        const ps = tx.objectStore('portfolio');
        const cur = await req(ps.get('current'));
        if ((cur ? cur.rev : 0) !== rev) { try { tx.abort(); } catch (e) {} await done(tx).catch(() => {}); needsReload = true; return { ok: false, stale: true }; }
        if (major && cur) addSnap(tx, cur, major.reason, major.build, major.label);
        const next = rev + 1, data = Object.assign({}, portfolio, { updatedAt: now() });
        ps.put({ id: 'current', rev: next, hash: SCH.hashOf(data), savedAt: now(), data });
        await done(tx);
        rev = next;
        if (chan) chan.postMessage({ type: 'saved', rev });
        return { ok: true, rev };
      },
      async snapshots() {
        const tx = await T('snapshots', 'readonly');
        const all = await req(tx.objectStore('snapshots').getAll());
        return all.sort((a, b) => b.seq - a.seq);
      },
      async restoreSnapshot(seq, build) { /* restoring is itself a major change: the current portfolio is filed first */
        const tx0 = await T('snapshots', 'readonly');
        const s = await req(tx0.objectStore('snapshots').get(seq));
        if (!s) return { ok: false, error: 'no such copy' };
        return st.saveMajor('restore', Object.assign({}, s.data), build);
      },
      async getSaved() { return req((await T('saved', 'readonly')).objectStore('saved').getAll()); },
      async putSaved(list) { /* replace the saved list */
        const tx = await T('saved', 'readwrite');
        const s = tx.objectStore('saved');
        s.clear();
        (list || []).forEach((x) => s.put(x));
        await done(tx);
      },
      async kvGet(key) { const r = await req((await T('kv', 'readonly')).objectStore('kv').get(key)); return r ? r.value : undefined; },
      async kvSet(key, value) { const tx = await T('kv', 'readwrite'); tx.objectStore('kv').put({ key, value }); await done(tx); },
      async kvDelete(key) { const tx = await T('kv', 'readwrite'); tx.objectStore('kv').delete(key); await done(tx); },
      /* raw transaction for the migration (copy / verify / roll back) */
      _db: () => db,
      _T: T,
      /* ask the browser not to evict this origin's storage; resolves true / false / null (unsupported) and records the answer */
      async persist() {
        try {
          const s = typeof navigator !== 'undefined' ? navigator.storage : null;
          if (!s || !s.persist) return null;
          const ok = (s.persisted && (await s.persisted())) || (await s.persist());
          await st.kvSet('persistGranted', !!ok);
          return !!ok;
        } catch (e) { return null; }
      },
    };
    function addSnap(tx, cur, reason, build, label) {
      const ss = tx.objectStore('snapshots');
      ss.add({ ts: now(), kind: reason, reason: label || reason, build: build || '', hash: cur.hash, assets: SCH.countAssets(cur.data), rev: cur.rev, data: cur.data });
      /* prune in the same transaction: keep the SAFE_KEEP newest by seq */
      const k = ss.getAllKeys();
      k.onsuccess = () => { const keys = k.result.slice().sort((a, b) => a - b); keys.slice(0, Math.max(0, keys.length - SAFE_KEEP)).forEach((x) => ss.delete(x)); };
    }
    return st;
  }
  /* CLAIM (ACC1a): copy the device's existing (legacy, unprefixed) IndexedDB portfolio into the account's own database. The legacy database is only READ
     (plus one 'claimedBy' marker in its kv); it is never changed or emptied. Verifies the asset count and hash. Never overwrites a portfolio the account already holds. */
  async function claimStore(o) {
    const uid = String(o.uid || ''), idb = o.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    if (!uid || !idb) return { ok: false, error: 'no account or no IndexedDB' };
    const src = createStore({ indexedDB: idb, name: DB_NAME, locks: null, BroadcastChannel: null }), dst = createStore({ indexedDB: idb, name: DB_NAME + '-' + uid, locks: null, BroadcastChannel: null });
    try {
      await src.open(); await dst.open();
      const cur = await src.load(), have = await dst.load();
      if (have) return { ok: true, already: true, assets: SCH.countAssets(have.portfolio) };
      if (!cur) return { ok: true, empty: true, assets: 0 };
      const saved = await src.getSaved(), snaps = await src.snapshots();
      const tx = await dst._T(['portfolio', 'saved', 'snapshots', 'kv'], 'readwrite');
      tx.objectStore('portfolio').put({ id: 'current', rev: 1, hash: cur.hash, savedAt: Date.now(), data: cur.portfolio });
      saved.forEach((x) => tx.objectStore('saved').put(x));
      snaps.slice().reverse().forEach((x) => { const y = Object.assign({}, x); delete y.seq; tx.objectStore('snapshots').add(y); });
      tx.objectStore('kv').put({ key: 'claimedFrom', value: { legacy: DB_NAME, at: Date.now() } });
      await done(tx);
      const back = await dst.load(), n = SCH.countAssets(cur.portfolio);
      if (!back || SCH.countAssets(back.portfolio) !== n || SCH.hashOf(back.portfolio) !== SCH.hashOf(cur.portfolio)) {
        try { const t2 = await dst._T(['portfolio', 'saved', 'snapshots', 'kv'], 'readwrite'); t2.objectStore('portfolio').delete('current'); t2.objectStore('saved').clear(); t2.objectStore('snapshots').clear(); t2.objectStore('kv').delete('claimedFrom'); await done(t2); } catch (e) {} /* a bad copy is removed so a retry is not mistaken for 'already claimed' */
        return { ok: false, error: 'claimed copy does not match' };
      }
      await src.kvSet('claimedBy', uid);
      return { ok: true, assets: n };
    } finally { src.close(); dst.close(); }
  }
  return { createStore, MAJOR, isMajor, SAFE_KEEP, DB_NAME, setAccount, claimStore };
});
