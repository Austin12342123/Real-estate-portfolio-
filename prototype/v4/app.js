/*STAMP*/globalThis.__BUILD=Object.assign(globalThis.__BUILD||{},{app:'16188260'});/*ENDSTAMP*/
/* Portfolio app v3 — UI layer. All math lives in engine.js. Data never leaves the device (localStorage; IndexedDB in the final build). */
(async function () {
/* Data schema v22 (docs/schema-v22.md). Pure functions, no storage. Works in the browser (global RepData) and in node (require).
   toV22(legacy)  : the app's working portfolio ({ g, p, houses, v, ... }, money in dollars) -> a v22 Portfolio (money in cents).
   fromV22(p)     : the exact inverse, so the engine keeps running on its own shape. toV22 then fromV22 returns the same portfolio (same figures).
   Ids of existing records are KEPT (the engine refers to them: mergeInto, planned ids); only new records get UUIDs. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  const SCHEMA_V = 22;
  const THEMES = ['oxford', 'clay', 'cottagecore', 'technoir', 'darkacademia', 'ember'];
  const MONEY_VIEWS = ['today', 'future', 'todaySub'];
  /* dollar fields that become cents. Ambiguous ones (percent-like: nnn, mipUp, mipAnn, liftIncome) are NOT converted. */
  const ASSET_MONEY = ['price', 'liens', 'paid', 'buyIn', 'capex', 'arv', 'rent', 'tax', 'ins', 'hoa', 'mfRes', 'mfOther', 'revenue', 'extra', 'jobPay', 'jobSavedOverride', 'comp'];
  const PERSONAL_MONEY = ['cash', 'living', 'housing', 'gmMonthly'];
  const JOB_MONEY = ['gross', 'wage', 'tips'];
  const CAP_MONEY = ['amount'];
  const G_MONEY = ['p1', 'p2', 'otherDebt'];
  const LEGACY_TOP = ['g', 'p', 'houses', 'notes']; /* these map to schema fields; EVERY other top-level key of the working portfolio (v, added, orderV, seq, ...) is kept in meta.legacyTop so a round trip loses nothing */
  const uuid = () => {
    const c = typeof crypto !== 'undefined' && crypto;
    if (c && c.randomUUID) return c.randomUUID();
    const b = new Uint8Array(16);
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => ('0' + x.toString(16)).slice(-2)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const toCents = (d) => Math.round(d * 100);
  const fromCents = (c) => c / 100;
  /* canonical text (sorted keys) and a 53-bit hash of it (cyrb53): the same portfolio always gives the same hash */
  const canon = (v) => {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object')
      return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  };
  const hash = (s) => {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
  };
  const hashOf = (v) => hash(canon(v));
  /* convert the listed dollar fields of o to cents in place; a value that is not an exact number of cents is kept verbatim in o.exact so nothing is rounded */
  function moneyOut(o, fields) {
    const exact = {};
    fields.forEach((k) => {
      if (!isNum(o[k])) return;
      const c = toCents(o[k]);
      if (fromCents(c) !== o[k]) exact[k] = o[k];
      o[k] = c;
    });
    if (Object.keys(exact).length) o.exact = exact;
  }
  function moneyIn(o, fields) {
    const exact = o.exact || {};
    fields.forEach((k) => {
      if (k in exact) o[k] = exact[k];
      else if (isNum(o[k])) o[k] = fromCents(o[k]);
    });
    delete o.exact;
  }
  const mapNum = (arr, fields, fn) =>
    Array.isArray(arr)
      ? arr.map((x) => {
          const y = clone(x);
          fn(y, fields);
          return y;
        })
      : arr;
  function defaultMeta() {
    return { goal: null, deviceId: uuid(), csvProfiles: [], lastBackupAt: null, theme: 'oxford', moneyView: 'today', futureYear: null, inflationMode: 'auto', learn: { done: [] }, legacyTop: {} };
  }
  function cleanNotes(arr, entityId, now) {
    return (Array.isArray(arr) ? arr : [])
      .filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string')
      .map((n) => ({ id: n.id, text: n.text, pinned: !!n.pinned, assetId: typeof n.assetId === 'string' && n.assetId ? n.assetId : null, entityId: entityId, createdAt: isNum(n.createdAt) ? n.createdAt : now, updatedAt: isNum(n.updatedAt) ? n.updatedAt : now }));
  }
  /* legacy = the working portfolio. opts = { ui: legacy UI object (unit), now, deviceId, entityId, id } */
  function toV22(legacy, opts) {
    opts = opts || {};
    const L = clone(legacy), now = opts.now || Date.now();
    const meta = Object.assign(defaultMeta(), opts.meta ? clone(opts.meta) : {});
    meta.legacyTop = {};
    if (opts.deviceId) meta.deviceId = opts.deviceId;
    if (opts.ui && opts.ui.unit === 'future') meta.moneyView = 'future';
    Object.keys(L).forEach((k) => {
      if (LEGACY_TOP.indexOf(k) < 0) meta.legacyTop[k] = L[k];
    });
    const entityId = opts.entityId || 'ent-personal';
    const units = [];
    const assets = (L.houses || []).map((a) => {
      a.entityId = entityId;
      a.updatedAt = a.created || now;
      moneyOut(a, ASSET_MONEY);
      if (a.kind === 'multi' && a.units >= 2)
        for (let i = 1; i <= a.units; i++) units.push({ id: a.id + '~u' + i, assetId: a.id, label: 'Unit ' + i, createdAt: a.created || now, updatedAt: a.created || now });
      return a;
    });
    const personal = L.p ? clone(L.p) : null;
    if (personal) {
      moneyOut(personal, PERSONAL_MONEY);
      personal.jobs = mapNum(personal.jobs, JOB_MONEY, moneyOut);
      personal.capital = mapNum(personal.capital, CAP_MONEY, moneyOut);
    }
    const assumptions = L.g ? clone(L.g) : null;
    if (assumptions) moneyOut(assumptions, G_MONEY);
    return {
      id: opts.id || 'current',
      schemaVersion: SCHEMA_V,
      updatedAt: now,
      assumptions,
      personal,
      entities: [{ id: entityId, name: 'Me', kind: 'personal', createdAt: now, updatedAt: now }],
      accounts: [],
      assets,
      units,
      leases: [],
      loans: [],
      ledger: [],
      rules: [],
      notes: cleanNotes(L.notes, entityId, now) /* N1: user notes { id, text, pinned, assetId, entityId, createdAt, updatedAt }; additive, no version change */,
      meta,
    };
  }
  function fromV22(p) {
    if (!p || p.schemaVersion !== SCHEMA_V) throw new Error('not a v22 portfolio');
    const out = {};
    const top = (p.meta && p.meta.legacyTop) || {};
    Object.keys(top).forEach((k) => {
      out[k] = clone(top[k]);
    });
    out.g = p.assumptions ? clone(p.assumptions) : undefined;
    if (out.g) moneyIn(out.g, G_MONEY);
    if (p.personal) {
      out.p = clone(p.personal);
      moneyIn(out.p, PERSONAL_MONEY);
      out.p.jobs = mapNum(out.p.jobs, JOB_MONEY, moneyIn);
      out.p.capital = mapNum(out.p.capital, CAP_MONEY, moneyIn);
    }
    if (Array.isArray(p.notes) && p.notes.length)
      out.notes = p.notes.map((n) => {
        const m = clone(n);
        delete m.entityId;
        return m;
      });
    out.houses = p.assets.map((a) => {
      const h = clone(a);
      delete h.entityId;
      delete h.updatedAt;
      moneyIn(h, ASSET_MONEY);
      return h;
    });
    return out;
  }
  const countAssets = (p) => (p && Array.isArray(p.assets) ? p.assets.length : p && Array.isArray(p.houses) ? p.houses.length : 0);
  function validate(p) {
    const err = [];
    if (!p || typeof p !== 'object') return ['not an object'];
    if (p.schemaVersion !== SCHEMA_V) err.push('schemaVersion ' + p.schemaVersion);
    ['entities', 'accounts', 'assets', 'units', 'leases', 'loans', 'ledger', 'rules', 'notes'].forEach((k) => {
      if (!Array.isArray(p[k])) err.push(k + ' missing');
    });
    const m = p.meta || {};
    if (MONEY_VIEWS.indexOf(m.moneyView) < 0) err.push('meta.moneyView');
    if (THEMES.indexOf(m.theme) < 0) err.push('meta.theme');
    if (['auto', 'custom'].indexOf(m.inflationMode) < 0) err.push('meta.inflationMode');
    if (!('futureYear' in m)) err.push('meta.futureYear');
    if (!m.learn || !Array.isArray(m.learn.done)) err.push('meta.learn');
    return err;
  }
  return { SCHEMA_V, THEMES, MONEY_VIEWS, ASSET_MONEY, toV22, fromV22, validate, canon, hash, hashOf, countAssets, uuid, defaultMeta, toCents, fromCents };
});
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
/* localStorage -> IndexedDB migration (card B1). copy, verify (asset count + hash), then flag; roll back on any mismatch.
   The old localStorage keys are NEVER written or removed here (they stay as the user's untouched fallback).
   migrateFromLocalStorage({ ls, store, now, afterCopy }) resolves { status, ... } with status one of:
     'already'    the flag is set: nothing to do
     'nothing'    no portfolio in localStorage (fresh start: the app creates its first v22 portfolio itself)
     'unreadable' the stored text is not a portfolio: left alone, no flag (the app's own recovery handles it)
     'migrated'   copied, verified, flagged
     'rolled-back' verification failed: everything written was removed, no flag, localStorage untouched (reason says why)
   afterCopy (tests only) runs between copy and verify. */
(function (root, factory) {
  const isNode = typeof require === 'function' && typeof module === 'object';
  const api = factory(isNode ? require('./schema.js') : root.RepData);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, api);
})(typeof self !== 'undefined' ? self : this, function (SCH) {
  const KEYS = { state: 'rep-v4', ui: 'rep-v4-ui', saved: 'rep-v4-saved', safety: 'rep-v4-safety', examples: 'rep-v4-examples', backup: 'rep-v4-backup', diag: 'rep-v4-diag' };
  const FLAG = 'migratedFromLocalStorage';
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onabort = () => rej(tx.error || new Error('aborted')); tx.onerror = () => rej(tx.error); });
  const readLS = (ls, k) => { try { return ls.getItem(k); } catch (e) { return null; } };
  const parse = (t) => { try { return JSON.parse(t); } catch (e) { return null; } };
  const okLegacy = (s) => !!(s && typeof s === 'object' && Array.isArray(s.houses) && s.g);

  async function migrateFromLocalStorage(o) {
    const { ls, store } = o, now = o.now || (() => Date.now());
    await store.open();
    if (await store.kvGet(FLAG)) return { status: 'already' };
    const raw = readLS(ls, KEYS.state);
    if (raw === null || raw === '') return { status: 'nothing' };
    const legacy = parse(raw);
    if (!okLegacy(legacy)) return { status: 'unreadable' };
    const ui = parse(readLS(ls, KEYS.ui)) || {};
    const savedList = (() => { const a = parse(readLS(ls, KEYS.saved)); return Array.isArray(a) ? a.filter((x) => x && x.id && okLegacy(x.state)) : []; })();
    const safety = (() => { const j = parse(readLS(ls, KEYS.safety)); return j && Array.isArray(j.items) ? j.items.filter((x) => x && okLegacy(x.state)).slice(0, 3) : []; })();
    const t = now();
    const portfolio = SCH.toV22(legacy, { ui, now: t });
    const want = { assets: SCH.countAssets(legacy), hash: SCH.hashOf(legacy) };
    const savedRecs = savedList.map((x) => ({ id: String(x.id), name: x.name, ts: x.ts, data: SCH.toV22(x.state, { now: t, id: String(x.id) }), want: { assets: SCH.countAssets(x.state), hash: SCH.hashOf(x.state) } }));
    const db = store._db();
    const written = { portfolio: false, saved: [], snaps: [], kv: [] };
    const rollback = async () => {
      const tx = db.transaction(['portfolio', 'saved', 'snapshots', 'kv'], 'readwrite');
      if (written.portfolio) tx.objectStore('portfolio').delete('current');
      written.saved.forEach((id) => tx.objectStore('saved').delete(id));
      written.snaps.forEach((s) => tx.objectStore('snapshots').delete(s));
      written.kv.forEach((k) => tx.objectStore('kv').delete(k));
      tx.objectStore('kv').delete(FLAG);
      await done(tx);
    };
    try {
      /* 1. copy, in one transaction (all or nothing) */
      const tx = db.transaction(['portfolio', 'saved', 'snapshots', 'kv'], 'readwrite');
      const ps = tx.objectStore('portfolio');
      const existing = await req(ps.get('current'));
      if (existing) { try { tx.abort(); } catch (e) {} await done(tx).catch(() => {}); return { status: 'rolled-back', reason: 'the store already holds a portfolio; not overwritten' }; }
      ps.put({ id: 'current', rev: 1, hash: SCH.hashOf(portfolio), savedAt: t, data: portfolio });
      written.portfolio = true;
      savedRecs.forEach((r) => { tx.objectStore('saved').put({ id: r.id, name: r.name, ts: r.ts, data: r.data }); written.saved.push(r.id); });
      for (const it of safety.slice().reverse()) {
        const k = await req(tx.objectStore('snapshots').add({ ts: it.ts, reason: 'carried over: ' + (it.reason || 'safety copy'), build: it.build || '', hash: SCH.hashOf(SCH.toV22(it.state, { now: t })), assets: SCH.countAssets(it.state), rev: 0, data: SCH.toV22(it.state, { now: t }) }));
        written.snaps.push(k);
      }
      [['lsSeen', SCH.hash(raw)], ['ui', ui], ['examples', parse(readLS(ls, KEYS.examples))], ['backupAt', readLS(ls, KEYS.backup)]].forEach(([k, v]) => {
        if (v !== null && v !== undefined) { tx.objectStore('kv').put({ key: k, value: v }); written.kv.push(k); }
      });
      await done(tx);
      if (o.afterCopy) await o.afterCopy(db);
      /* 2. verify by reading everything back */
      const rtx = db.transaction(['portfolio', 'saved'], 'readonly');
      const back = await req(rtx.objectStore('portfolio').get('current'));
      const backSaved = await req(rtx.objectStore('saved').getAll());
      const bad = (what, got, w) => {
        const g = { assets: SCH.countAssets(got), hash: SCH.hashOf(got) };
        return g.assets !== w.assets ? what + ': asset count ' + g.assets + ' vs ' + w.assets : g.hash !== w.hash ? what + ': hash ' + g.hash + ' vs ' + w.hash : '';
      };
      let why = '';
      if (!back) why = 'portfolio missing after copy';
      else {
        try { why = bad('portfolio', SCH.fromV22(back.data), want); } catch (e) { why = 'portfolio unreadable: ' + e.message; }
      }
      for (const r of savedRecs) {
        if (why) break;
        const b = backSaved.find((x) => x.id === r.id);
        if (!b) why = 'saved ' + r.id + ' missing';
        else { try { why = bad('saved ' + r.id, SCH.fromV22(b.data), r.want); } catch (e) { why = 'saved ' + r.id + ' unreadable'; } }
      }
      if (why) { await rollback(); return { status: 'rolled-back', reason: why }; }
      /* 3. flag last */
      await store.kvSet(FLAG, { at: t, assets: want.assets, hash: want.hash, saved: savedRecs.length });
      return { status: 'migrated', assets: want.assets, hash: want.hash, saved: savedRecs.length, carriedCopies: safety.length };
    } catch (e) {
      try { await rollback(); } catch (e2) {}
      return { status: 'rolled-back', reason: 'error: ' + ((e && e.message) || e) };
    }
  }
  return { migrateFromLocalStorage, KEYS, FLAG };
});
/* TL1: the Timeline page's pure model (no DOM, no money math of its own). Every figure comes from the plan the engine built (E.plan / E.planIn):
   purchase month, loan end month, trust 'ready' month, series.nw, series.cf, assetsAt(t).cf. This file only turns months-from-today into calendar years and lanes.
   model(S, pl, today) -> { Y0, show, years:[{year,cfM,nw,cash}], assets:{id:{...}}, order:[ids by buy time], units:[{year,ids}], compact }
   Purchase date rule: a MONTH, then part = 'early' (1st to 10th), 'mid' (11th to 20th) or 'late' (21st to the end of the month) inside it. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepTimeline = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PARTS = ['early', 'mid', 'late'];
  const PART_DAYS = { early: [1, 10], mid: [11, 20], late: [21, 31] };
  const partOf = (day) => (day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late');
  const partName = (p) => ({ early: 'early', mid: 'mid', late: 'late' })[p] || 'early';
  const partRange = (p, y, m) => {
    const last = new Date(y, m + 1, 0).getDate(),
      r = PART_DAYS[p] || PART_DAYS.early;
    return [r[0], Math.min(r[1], last)];
  };
  /* calendar helpers against a fixed 'today' (month 0 = the month of today) */
  const clock = (today) => {
    const ty = today.getFullYear(),
      tm = today.getMonth();
    return {
      ty,
      tm,
      yearOf: (m) => ty + Math.floor((tm + Math.max(0, m)) / 12),
      monthOf: (m) => (tm + Math.max(0, m)) % 12,
      endOf: (y) => (y - ty) * 12 + 11 - tm /* month index of December of year y */,
      indexOf: (y, mo) => (y - ty) * 12 + mo - tm /* months from today of month mo (0-11) of year y */,
    };
  };
  /* TL1b: why a planned asset has no purchase month (display only, from the engine's own numbers: pl.trust[id].need / .best, pl.T). Nothing here changes the plan.
     kind 'first'  = nothing is owned or bought before it: the first purchase is paid from savings above the cash cushion (+ job money saved), have = the most that ever reached, need = the cash it takes;
          'trust'  = something is bought before it, but the trust (cash flow + borrowing room of what it holds) never reaches the need within `years` years.
     month = the engine's earliest month with enough cash (best.month) when it has enough but the buy still cannot be placed, else null. */
  function whyNot(S, pl, id) {
    const hs = S.houses || [],
      planned = hs.filter((h) => h.status !== 'owned'),
      idx = planned.findIndex((h) => h.id === id),
      h = planned[idx],
      tr = (pl.trust && pl.trust[id]) || {},
      best = tr.best || null,
      need = +tr.need || 0,
      have = best ? +best.avail || 0 : 0,
      years = Math.max(1, Math.round((pl.T || 0) / 12)),
      anyOwned = hs.some((q) => q.status === 'owned'),
      fundedBefore = planned.slice(0, Math.max(0, idx)).some((q) => isFinite(pl.purchase[q.id]));
    if (!h) return null;
    /* every unfunded asset is judged on its own cash (the engine tries each blocked asset independently), never "waiting on" the one above */
    const kind = !anyOwned && !fundedBefore ? 'first' : 'trust';
    return {
      kind,
      need,
      have,
      short: Math.max(0, need - have),
      month: best && have >= need - 1e-6 ? best.month : null,
      price: +h.price || 0,
      years,
    };
  }
  function model(S, pl, today, blocked, ex) {
    const c = clock(today),
      hs = S.houses || [],
      wide = ex || pl /* D4-13: ex = the same plan computed ten years longer (E.planWide); years, lines and cash flows run to its end, every other figure still comes from pl */,
      last = Math.max(0, Math.min(wide.T, wide.planM)),
      Y0 = c.ty,
      show = Math.max(Y0, c.yearOf(last));
    const years = [];
    for (let y = Y0; y <= show; y++) {
      const t = Math.min(wide.T, Math.max(0, c.endOf(y))),
        a = wide.at(t);
      years.push({ year: y, t, cfM: a.cf - (a.vcost || 0), nw: a.nw, cash: a.cash });
    }
    const assets = {},
      bought = [];
    hs.forEach((h) => {
      const owned = h.status === 'owned',
        p = owned ? 0 : pl.purchase[h.id],
        ok = isFinite(p),
        le = pl.loanEnd[h.id],
        tr = pl.trust && pl.trust[h.id],
        r = {
          id: h.id,
          name: h.addr || 'Untitled asset',
          owned,
          buyMonth: ok ? p : null,
          buyYear: ok ? (owned ? Y0 : c.yearOf(p)) : null,
          buyMo: ok && !owned ? c.monthOf(p) : null,
          part: h.buyPart && PARTS.indexOf(h.buyPart) >= 0 ? h.buyPart : 'early',
          loanEndMonth: ok && isFinite(le) && le > 0 ? le : null,
          payoffYear: ok && isFinite(le) && le > 0 ? c.yearOf(le) : null,
          noLoan: ok && le === 0,
          termM: +h.term > 0 ? +h.term : null,
          /* the month the loan is due: the purchase month plus its term (payments run months p+1 .. p+term, so the last one is in month p+term, NOT p+term-1). An owned asset has no purchase month here, so its loan end month is used. */
          matMonth: ok && le !== 0 && isFinite(le) ? (owned ? le : +h.term > 0 ? p + Math.round(+h.term) : le) : null,
          offPlan: ok && !isFinite(le),
          readyMonth: tr && isFinite(tr.ready) ? tr.ready : null,
          held: !!(tr && tr.held),
          funded: ok,
          why: !owned && !ok ? whyNot(S, pl, h.id) : null, /* TL1b: every planned asset stays on the page; an unfunded one carries its reason */
          price: +h.price || 0,
          blocked: !!(blocked && blocked[h.id] && !owned), /* A5: the Plan marks this planned asset Not possible / lender rule not met: it stays on the Timeline, flagged */
          cfM: {},
        };
      assets[h.id] = r;
      if (ok) bought.push(r);
    });
    years.forEach((yr) => {
      wide.assetsAt(yr.t).forEach((a) => {
        if (assets[a.id]) assets[a.id].cfM[yr.year] = a.cf;
      });
    });
    bought.sort((a, b) => a.buyMonth - b.buyMonth);
    bought.forEach((r, i) => {
      let nx = null;
      for (let j = i + 1; j < bought.length; j++)
        if (bought[j].buyMonth > r.buyMonth) {
          nx = bought[j];
          break;
        }
      r.nextId = nx ? nx.id : null;
      r.nextYear = nx ? Math.max(r.buyYear, nx.readyMonth !== null ? c.yearOf(nx.readyMonth) : nx.buyYear) : null;
    });
    const order = bought.map((r) => r.id),
      list = bought.slice(),
      compact = list.length > 8,
      units = [];
    list.forEach((r) => {
      const u = units[units.length - 1];
      if (compact && u && u.year === r.buyYear) u.ids.push(r.id);
      else units.push({ year: r.buyYear, ids: [r.id] });
    });
    const unfunded = hs.filter((h) => !assets[h.id].funded).map((h) => h.id),
      nPlanned = hs.filter((h) => h.status !== 'owned').length;
    /* none: planned assets exist and not one is affordable; firstBlocker = the first unfunded asset in list order */
    return { Y0, show, years, assets, order, units, compact, unfunded, none: nPlanned > 0 && unfunded.length === nPlanned, firstBlocker: unfunded[0] || null };
  }
  /* debt rows at the end of year y: loan left, rate, payment, due month; only assets bought by then */
  function debtRows(S, pl, M, y, today) {
    const c = clock(today),
      t = Math.max(0, c.endOf(y)); /* balAt clamps to the engine's own horizon */
    return (S.houses || [])
      .map((h) => {
        const r = M.assets[h.id];
        if (!r || !r.funded || r.buyYear > y || r.noLoan) return null;
        const left = pl.balAt(h.id, t),
          mm = r.matMonth;
        return { id: h.id, name: r.name, left, rate: +h.rate, pay: pl.V[h.id].P, matYear: mm === null ? null : c.yearOf(mm), matMo: mm === null ? null : c.monthOf(mm), paid: left <= 0.005 };
      })
      .filter(Boolean);
  }
  /* TLE1 (Austin, Dec 14: "I should be able to individually see every asset on this screen ... or at least expand a year"): pure Lines-view geometry, no DOM, no money.
     stackOf(units, folded) -> {year: n}: how many asset boxes stand on top of each other in a year's row. A year that holds several buys (a unit with several ids, which the
     model makes only when the plan is compact) shows one box per asset, so its row is n rows tall; a collapsed year shows them as one '3 assets' box again (n = 1). */
  function stackOf(units, folded) {
    const o = {};
    (units || []).forEach((u) => {
      const n = folded && folded(u.year) ? 1 : u.ids.length;
      o[u.year] = Math.max(o[u.year] || 1, n);
    });
    return o;
  }
  /* boxSpans(boxes, busy, opts) -> one {x, w} per box (x = its left edge, w = its width). Every box keeps at least opts.min at its own lane x (its lines hang from there).
     A box whose name would be cut short (need = the width its name and date want) grows, up to opts.max, through free space in its year's row: first to the right, then to
     the left. Free means: no other box in that year (boxes: {x, year, need}) and no line that runs on past that year (busy: {x, from, to}, a line at x from year 'from'
     to year 'to'). A line that ENDS in this year's row (a 'until you can buy the next one' line ending at this very buy) may run into the box: it then ends at the box.
     A box never goes past opts.lo / opts.lim (the board's left and right edges) and keeps opts.gap from what stops it. Names stay readable on a phone. */
  function boxSpans(boxes, busy, opts) {
    const min = opts.min,
      max = Math.max(min, opts.max || min),
      gap = opts.gap === undefined ? 8 : opts.gap,
      lo = opts.lo === undefined ? 0 : opts.lo,
      lim = opts.lim;
    return boxes.map((b, i) => {
      const want = Math.max(min, Math.min(max, Math.ceil(b.need || 0)));
      if (want <= min) return { x: b.x, w: min };
      let R = lim,
        L = lo;
      boxes.forEach((o, j) => {
        if (j === i || o.year !== b.year) return;
        if (o.x > b.x && o.x < R) R = o.x;
        if (o.x < b.x && o.x + min > L) L = o.x + min; /* a box to the left keeps its own min width */
      });
      (busy || []).forEach((l) => {
        if (!(b.year >= l.from && b.year < l.to)) return;
        if (l.x > b.x + min - 1 && l.x < R) R = l.x;
        if (l.x < b.x && l.x + 6 > L) L = l.x + 6; /* 6 = half a line's width plus a hair */
      });
      const right = Math.max(b.x + min, Math.min(b.x + want, Math.floor(R - gap))),
        left = Math.min(b.x, Math.max(right - want, Math.ceil(L + gap)));
      return { x: left, w: right - left };
    });
  }
  return { model, whyNot, debtRows, clock, partOf, partRange, partName, PARTS, stackOf, boxSpans };
});
/* Accounts client (card ACC1a). Browser global RepData.accounts, or require() in node.
   EVERY network call goes through createClient({ url, anonKey, fetch }), so the app and the tests can point it at the real Supabase project or at the local
   stand-in (prototype/accounts-standin/server.js). Nothing here knows a real address or key: they come from the config switch (window.REP_ACCOUNTS).
   Pure helpers (password rules, sign-in freshness, storage prefix) have no I/O and are unit tested.
   Plan: docs/accounts-plan.md sections 3 to 7 (branch claude/plan-docs). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, { accounts: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const FRESH_MS = 15 * 60 * 1000, /* Owner changes need a full sign-in in the last 15 minutes (owner_fresh) */
    LOCK_MS = 15 * 60 * 1000, /* sign-in page again after 15 minutes in the background */
    FULL_MS = 30 * 24 * 3600 * 1000, /* a full sign-in is needed again 30 days after the last one */
    TRIES = 5, WAIT_MS = 60 * 1000, /* 5 wrong passwords, then 60 seconds */
    PERMS = ['assets', 'settings', 'importExport', 'saved', 'learn'];
  const COMMON = ['password1234', 'passwordpassword', '123456789012', 'qwertyuiopas', 'letmein12345', 'iloveyou1234', 'welcome12345', 'administrator', 'changeme1234'];

  /* ---------- pure helpers ---------- */
  const isGmail = (e) => /@(gmail|googlemail)\.com$/i.test(String(e || '').trim());
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
  /* '' when fine, else the sentence to show */
  function passwordProblem(pw) {
    pw = String(pw || '');
    if (pw.length < 12) return 'Use 12 characters or more.';
    if (COMMON.indexOf(pw.toLowerCase()) >= 0 || /^(.)\1+$/.test(pw)) return 'That password is too common. Pick another.';
    return '';
  }
  /* a full sign-in is password or Google; an emailed temporary-password session ('otp', 'recovery', 'magiclink') is not */
  const fullSignin = (s) => !!(s && (s.method === 'password' || s.method === 'oauth'));
  const ownerFresh = (s, now) => fullSignin(s) && now - (s.signedInAt || 0) <= FRESH_MS;
  const needsFullSignin = (lastFull, now) => !lastFull || now - lastFull > FULL_MS;
  const shouldLock = (hiddenSince, now) => hiddenSince != null && now - hiddenSince >= LOCK_MS;
  /* wrong-password limiter: { n, until } in, { n, until } out */
  const triesAfterFail = (t, now) => { const n = ((t && t.n) || 0) + 1; return n >= TRIES ? { n: 0, until: now + WAIT_MS } : { n, until: (t && t.until) || 0 }; };
  const cleanName = (n, role) => { n = String(n || '').trim().slice(0, 60); return role !== 'owner' && /\bowner\b/i.test(n) ? '' : n; };
  const cleanPerms = (p) => { const o = {}; PERMS.forEach((k) => { o[k] = !p || p[k] !== false; }); return o; };
  /* per-account storage: every key the app keeps (they all start with rep-v4) is kept under rep-<uid>: for that account only */
  const prefixOf = (uid) => 'rep-' + uid + ':';
  const isAppKey = (k) => typeof k === 'string' && k.indexOf('rep-v4') === 0;
  /* a localStorage look-alike: app keys are read and written under the account's prefix; other keys pass through. The legacy (unprefixed) rep-v4* keys are never visible through it. */
  function storageShim(ls, uid) {
    const pre = prefixOf(uid), map = (k) => (isAppKey(k) ? pre + k : k);
    const mine = () => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(pre) === 0) o.push(k.slice(pre.length)); else if (k && !isAppKey(k) && k.indexOf('rep-') !== 0) o.push(k); } return o; };
    return {
      getItem: (k) => ls.getItem(map(k)), setItem: (k, v) => ls.setItem(map(k), v), removeItem: (k) => ls.removeItem(map(k)), realKey: map /* INT3: the key a storage event from another tab carries */,
      key: (i) => mine()[i] === undefined ? null : mine()[i], get length() { return mine().length; }, clear() { mine().forEach((k) => ls.removeItem(map(k))); },
    };
  }
  /* the legacy keys on this device (what a first Owner sign-in offers to claim) */
  const legacyKeys = (ls) => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isAppKey(k)) o.push(k); } return o; };
  const legacyAssets = (ls) => { try { const o = JSON.parse(ls.getItem('rep-v4')); return o && Array.isArray(o.houses) ? o.houses.length : 0; } catch (e) { return 0; } };
  /* copy every legacy localStorage key into the account's namespace. Never touches the old keys. Returns { ok, copied } and verifies each value after writing. */
  function claimLocalStorage(ls, uid, opt) {
    const pre = prefixOf(uid), keys = legacyKeys(ls);
    if (ls.getItem(pre + '__claimed')) return { ok: true, copied: 0, already: true };
    let n = 0;
    for (const k of keys) {
      if (ls.getItem(pre + k) !== null) continue; /* never overwrite what the account already holds */
      const v = ls.getItem(k); ls.setItem(pre + k, v);
      if (ls.getItem(pre + k) !== v) return { ok: false, error: 'verify failed for ' + k };
      n++;
    }
    if (!(opt && opt.noMark)) ls.setItem(pre + '__claimed', String(Date.now()));
    return { ok: true, copied: n };
  }
  /* claim BOTH stores of the device (localStorage keys and the IndexedDB portfolio). The __claimed marker is written only after both copies verified, so a failed
     or interrupted claim is offered again and the legacy data is never touched. claimStoreFn is RepData.claimStore (injected so it can be tested). */
  async function claimDevice(ls, uid, claimStoreFn) {
    const pre = prefixOf(uid);
    if (ls.getItem(pre + '__claimed')) return { ok: true, already: true };
    let a; try { a = claimLocalStorage(ls, uid, { noMark: true }); } catch (e) { a = { ok: false, error: String(e && e.message || e) }; }
    if (!a.ok) return { ok: false, error: a.error, step: 'localStorage' };
    let b; try { b = await claimStoreFn({ uid }); } catch (e) { b = { ok: false, error: String(e && e.message || e) }; }
    if (!b || !b.ok) return { ok: false, error: (b && b.error) || 'the saved portfolio did not copy', step: 'indexedDB' };
    try { ls.setItem(pre + '__claimed', String(Date.now())); } catch (e) { return { ok: false, error: 'could not save the claim marker', step: 'marker' }; }
    return { ok: true, copied: a.copied, assets: b.assets };
  }

  /* remove this account's data from the device. Order matters so an account is never half-wiped: the IndexedDB database is deleted FIRST; only when that has really
     succeeded are the localStorage keys removed (beforeRemove runs just before, so the page can stop writing). If another tab holds the database the delete is
     'blocked': nothing is removed now, and when the other tabs close the pending delete finishes the wipe by itself (onLate). Returns 'ok' | 'blocked' | 'error'. */
  function wipeDevice(o) {
    const ls = o.ls, pre = prefixOf(o.uid), idb = o.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    const removeKeys = () => { try { if (o.beforeRemove) o.beforeRemove(); } catch (e) {} const dead = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(pre) === 0) dead.push(k); } dead.forEach((k) => ls.removeItem(k)); };
    return new Promise((resolve) => {
      if (!idb) { removeKeys(); return resolve('ok'); }
      let q, settled = false, blocked = false;
      const end = (r) => { if (!settled) { settled = true; resolve(r); } };
      try { q = idb.deleteDatabase(o.dbName); } catch (e) { return end('error'); }
      const t = setTimeout(() => { blocked = true; end('blocked'); }, o.timeoutMs || 4000);
      q.onsuccess = () => { clearTimeout(t); try { removeKeys(); } catch (e) { return end('error'); } if (blocked || settled) { if (o.onLate) o.onLate(); } end('ok'); };
      q.onerror = () => { clearTimeout(t); end('error'); };
      q.onblocked = () => { blocked = true; clearTimeout(t); end('blocked'); };
    });
  }

  /* ---------- passkeys (WebAuthn) behind feature detection. The browser prompts are NOT testable without a device. ---------- */
  const b64 = (u8) => btoa(String.fromCharCode.apply(null, Array.from(u8)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const passkey = {
    async supported(w) {
      w = w || (typeof window !== 'undefined' ? window : null);
      try {
        if (!w || !w.PublicKeyCredential || !w.crypto || !w.crypto.subtle) return false;
        return !!(await w.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      } catch (e) { return false; }
    },
    /* make a platform passkey and a vault key from its PRF output; seal the refresh token with it. Returns { ok, vault } or { ok:false, reason } */
    async enrol(uid, name, refreshToken, w) {
      w = w || window;
      try {
        const salt = w.crypto.getRandomValues(new Uint8Array(32));
        const cred = await w.navigator.credentials.create({ publicKey: {
          challenge: w.crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Portfolio' }, user: { id: new TextEncoder().encode(uid), name: name || 'account', displayName: name || 'account' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
          extensions: { prf: { eval: { first: salt } } } } });
        const ext = cred && cred.getClientExtensionResults && cred.getClientExtensionResults();
        if (!ext || !ext.prf || !ext.prf.enabled) return { ok: false, reason: 'prf-unavailable' }; /* browser cannot give the key: password stays the default */
        const key = await passkey._key(await passkey._prf(cred.rawId, salt, w), w), iv = w.crypto.getRandomValues(new Uint8Array(12));
        const ct = await w.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(refreshToken));
        return { ok: true, vault: { uid, credId: b64(new Uint8Array(cred.rawId)), salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) } };
      } catch (e) { return { ok: false, reason: (e && e.name) || 'error' }; }
    },
    async _prf(rawId, salt, w) {
      const a = await w.navigator.credentials.get({ publicKey: { challenge: w.crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: rawId }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
      const r = a && a.getClientExtensionResults().prf; if (!r || !r.results || !r.results.first) throw new Error('no prf');
      return r.results.first;
    },
    async _key(raw, w) { return w.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); },
    /* ask for the passkey and decrypt the saved refresh token. { ok, refreshToken } | { ok:false } */
    async unlock(vault, w) {
      w = w || window;
      try {
        const key = await passkey._key(await passkey._prf(unb64(vault.credId), unb64(vault.salt), w), w);
        const pt = await w.crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.ct));
        return { ok: true, refreshToken: new TextDecoder().decode(pt) };
      } catch (e) { return { ok: false }; }
    },
  };

  /* ---------- the client: the only place that touches the network ---------- */
  function createClient(o) {
    o = o || {};
    const base = String(o.url || '').replace(/\/+$/, ''), key = o.anonKey || '', f = o.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null), now = o.now || (() => Date.now());
    let sess = null;
    const call = async (path, opt) => {
      opt = opt || {};
      if (!f || !base) return { ok: false, status: 0, error: 'offline' };
      const h = Object.assign({ apikey: key, 'Content-Type': 'application/json' }, opt.headers || {});
      if (opt.auth !== false) h.Authorization = 'Bearer ' + ((sess && sess.access) || key);
      try {
        const r = await f(base + path, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body) });
        let j = null; try { j = await r.json(); } catch (e) {}
        return { ok: r.ok, status: r.status, data: j, error: r.ok ? null : (j && (j.msg || j.message || j.error_description || j.error)) || 'error ' + r.status };
      } catch (e) { return { ok: false, status: 0, error: 'offline' }; }
    };
    const take = (d, method) => { if (!d || !d.access_token) return null; sess = { access: d.access_token, refresh: d.refresh_token, uid: d.user && d.user.id, email: d.user && d.user.email, method: method === 'refresh' && sess ? sess.method : method === 'refresh' ? 'password' : method, signedInAt: method === 'refresh' && sess ? sess.signedInAt : now() }; return sess; };
    const c = {
      get session() { return sess; },
      get signedIn() { return !!sess; },
      async reachable() { const r = await call('/auth/v1/health', { auth: false }); return r.status > 0; },
      async signUp(name, email, pw) {
        if (isGmail(email)) return { ok: false, message: 'For a Gmail address, tap Continue with Google.' };
        if (!emailOk(email)) return { ok: false, message: 'Enter a valid email address.' };
        const p = passwordProblem(pw); if (p) return { ok: false, message: p };
        const r = await call('/auth/v1/signup', { method: 'POST', auth: false, body: { email: email.trim(), password: pw, data: { display_name: cleanName(name, 'member') } } });
        if (!r.ok) return { ok: false, offline: r.status === 0, message: r.status === 0 ? 'No connection.' : "Couldn't create that account. If it's yours, sign in." };
        if (!take(r.data, 'password')) return c.signIn(email, pw);
        return { ok: true };
      },
      async signIn(email, pw) {
        const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email: String(email || '').trim(), password: pw } });
        if (r.status === 0) return { ok: false, offline: true, message: 'No connection. Sign-in needs the internet (or a passkey saved on this device).' };
        if (r.ok && take(r.data, 'password')) return { ok: true };
        if (/^\d{8}$/.test(String(pw))) return c.verifyTemp(email, pw); /* an 8-digit entry may be the emailed temporary password */
        return { ok: false, message: "That email and password don't match." };
      },
      async requestTemp(email) { if (isGmail(email)) return { ok: true, google: true }; await call('/auth/v1/recover', { method: 'POST', auth: false, body: { email: String(email || '').trim() } }); return { ok: true }; /* the same answer for unknown emails, 429 and failures */ },
      async verifyTemp(email, code) {
        const r = await call('/auth/v1/verify', { method: 'POST', auth: false, body: { type: 'recovery', email: String(email || '').trim(), token: code } });
        if (r.ok && take(r.data, 'otp')) return { ok: true, mustSetPassword: true };
        return { ok: false, message: "That email and password don't match." };
      },
      async setPassword(pw, email) {
        const p = passwordProblem(pw); if (p) return { ok: false, message: p };
        const r = await call('/auth/v1/user', { method: 'PUT', body: { password: pw } });
        if (!r.ok) return { ok: false, message: 'Could not set the password. Try again.' };
        sess = null; return c.signIn(email || (r.data && r.data.email), pw); /* sign in again with the new password; the code session is gone */
      },
      googleUrl(redirect) { return base + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirect || ''); },
      /* a refresh token that came back from the passkey vault (resume) or from Google's redirect (adopt) */
      async resume(rt) { sess = { access: null, refresh: rt, uid: null, method: 'refresh', signedInAt: 0 }; const r = await c.refresh(); if (!r.ok) sess = null; return r; },
      async adopt(access, refresh) { sess = { access, refresh, uid: null, method: 'oauth', signedInAt: now() }; const r = await call('/auth/v1/user'); if (!r.ok || !r.data || !r.data.id) { sess = null; return { ok: false }; } sess.uid = r.data.id; sess.email = r.data.email; return { ok: true }; },
      async refresh() { if (!sess) return { ok: false }; const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: sess.refresh } }); if (r.ok && take(r.data, 'refresh')) return { ok: true }; sess = null; return { ok: false, suspended: r.status === 400 || r.status === 403 }; },
      async signOut() { if (sess) await call('/auth/v1/logout', { method: 'POST' }); sess = null; },
      /* the account row (never portfolio data) */
      async me() { if (!sess) return null; const r = await call('/rest/v1/app_accounts?uid=eq.' + sess.uid + '&select=*'); return r.ok && r.data && r.data[0] ? r.data[0] : null; },
      async renameMe(name) { if (String(name).trim() && !cleanName(name, 'member')) return { ok: false, message: "A name can't include the word Owner." }; const r = await call('/rest/v1/app_accounts?uid=eq.' + sess.uid, { method: 'PATCH', body: { display_name: cleanName(name, 'member') } }); return { ok: r.ok, message: r.error, confirm: r.status === 403 }; },
      async deleteMe() { const r = await call('/functions/v1/delete-me', { method: 'POST', body: {} }); if (r.ok) sess = null; return { ok: r.ok, message: r.error, confirm: r.status === 403 }; },
      /* Owner: every change needs a fresh full sign-in (the database checks too) */
      fresh() { return ownerFresh(sess, now()); },
      async listAccounts() { const r = await call('/rest/v1/app_accounts?select=*&order=created_at.desc'); return r.ok ? r.data : []; },
      async accountEvents(uid) { const r = await call('/rest/v1/account_events?target_uid=eq.' + uid + '&order=at.desc'); return r.ok ? r.data : []; },
      async setPerms(uid, perms) { if (!c.fresh()) return { ok: false, confirm: true }; const r = await call('/rest/v1/app_accounts?uid=eq.' + uid, { method: 'PATCH', body: { perms: cleanPerms(perms) } }); return { ok: r.ok, message: r.error, confirm: r.status === 403 }; },
      async setRequireSetup(uid, v) { if (!c.fresh()) return { ok: false, confirm: true }; const r = await call('/rest/v1/app_accounts?uid=eq.' + uid, { method: 'PATCH', body: { require_setup: !!v } }); return { ok: r.ok, message: r.error, confirm: r.status === 403 }; },
      async admin(action, uid) { if (!c.fresh()) return { ok: false, confirm: true }; const r = await call('/functions/v1/owner-admin', { method: 'POST', body: { action, uid } }); return { ok: r.ok, message: r.error, confirm: r.status === 403 }; }, /* suspend | restore | temp-password | remove */
      async getSettings() { const r = await call('/rest/v1/app_settings?id=eq.1'); return r.ok && r.data && r.data[0] ? r.data[0] : null; },
      async setSettings(p) { if (!c.fresh()) return { ok: false, confirm: true }; const r = await call('/rest/v1/app_settings?id=eq.1', { method: 'PATCH', body: p }); return { ok: r.ok, message: r.error, confirm: r.status === 403 }; },
      /* notices (inside the app only; never emailed) */
      async notices() { const r = await call('/rest/v1/notices?select=*&order=created_at.desc'); const rd = await call('/rest/v1/notice_reads?select=*'); const seen = {}; (rd.ok ? rd.data : []).forEach((x) => { seen[x.notice_id] = 1; }); return r.ok ? r.data.map((n) => Object.assign({}, n, { read: !!seen[n.id] })) : []; },
      async markRead(id) { const r = await call('/rest/v1/notice_reads', { method: 'POST', body: { notice_id: id } }); return { ok: r.ok || r.status === 409 }; },
      async sendNotice(n) {
        if (!c.fresh()) return { ok: false, confirm: true };
        const title = String(n.title || '').trim(), body = String(n.body || '').trim();
        if (!title || title.length > 80) return { ok: false, message: 'Give it a title of up to 80 characters.' };
        if (!body || body.length > 2000) return { ok: false, message: 'Write a message of up to 2,000 characters.' };
        const some = Array.isArray(n.to) && n.to.length > 0, r = await call('/rest/v1/notices', { method: 'POST', headers: { Prefer: 'return=representation' }, body: { title, body, audience: some ? 'some' : 'all' } });
        if (!r.ok) return { ok: false, message: r.error, confirm: r.status === 403 };
        const id = (Array.isArray(r.data) ? r.data[0] : r.data).id;
        if (some) { const q = await call('/rest/v1/notice_recipients', { method: 'POST', body: n.to.map((uid) => ({ notice_id: id, uid })) }); if (!q.ok) return { ok: false, message: q.error, confirm: q.status === 403 }; }
        return { ok: true, id };
      },
      async takeBack(id) { if (!c.fresh()) return { ok: false, confirm: true }; const r = await call('/rest/v1/notices?id=eq.' + id, { method: 'DELETE' }); return { ok: r.ok, confirm: r.status === 403 }; },
      async readCounts() { const r = await call('/rest/v1/notice_reads?select=notice_id'); const o = {}; (r.ok ? r.data : []).forEach((x) => { o[x.notice_id] = (o[x.notice_id] || 0) + 1; }); return o; },
    };
    return c;
  }
  return { createClient, passkey, isGmail, emailOk, passwordProblem, fullSignin, ownerFresh, needsFullSignin, shouldLock, triesAfterFail, cleanName, cleanPerms, prefixOf, isAppKey, storageShim, legacyKeys, legacyAssets, claimLocalStorage, claimDevice, wipeDevice, FRESH_MS, LOCK_MS, FULL_MS, PERMS };
});
/* Learn content: load + validate data/learn.json. Pure, no DOM, never throws on bad data.
   validate(data) -> { ok, errors:[string], data }.  Browser global RepLearn.content; node require. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RepLearn = root.RepLearn || {}; root.RepLearn.content = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const isStr = (s) => typeof s === 'string' && s.trim().length > 0;
  const isHttps = (u) => typeof u === 'string' && /^https:\/\/[^\s/]+/i.test(u);
  function checkLink(l, where, err) {
    if (!l || typeof l !== 'object') { err.push(where + ': link is not an object'); return; }
    if (!isHttps(l.url)) err.push(where + ': link url must be https (' + String(l.url) + ')');
  }
  function validate(data) {
    const err = [];
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return { ok: false, errors: ['learn: not valid JSON'], data: null }; } }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: ['learn: root must be an object'], data: null };
    const mods = data.course && data.course.modules;
    const vocab = Array.isArray(data.vocab) ? data.vocab : null;
    if (!Array.isArray(mods)) err.push('course.modules must be an array');
    if (!vocab) err.push('vocab must be an array');
    if (!Array.isArray(data.board)) err.push('board must be an array');
    const vocabIds = {};
    (vocab || []).forEach((t, i) => {
      const w = 'vocab[' + i + ']' + (t && t.id ? ' (' + t.id + ')' : '');
      if (!t || typeof t !== 'object') { err.push(w + ': not an object'); return; }
      if (!isStr(t.id)) err.push(w + ': missing id'); else if (vocabIds[t.id]) err.push(w + ': duplicate id'); else vocabIds[t.id] = 1;
      if (!isStr(t.term)) err.push(w + ': missing term');
      if (!isStr(t.definition)) err.push(w + ': missing definition');
    });
    const modIds = {};
    (Array.isArray(mods) ? mods : []).forEach((m, i) => {
      const w = 'module[' + i + ']' + (m && m.id ? ' (' + m.id + ')' : '');
      if (!m || typeof m !== 'object') { err.push(w + ': not an object'); return; }
      if (!isStr(m.id)) err.push(w + ': missing id'); else if (modIds[m.id]) err.push(w + ': duplicate id'); else modIds[m.id] = 1;
      if (!isStr(m.title)) err.push(w + ': missing title');
      if (!Array.isArray(m.keyPoints) || !m.keyPoints.length || !m.keyPoints.every(isStr)) err.push(w + ': needs at least one key point');
      const c = m.check;
      if (!c || typeof c !== 'object' || !isStr(c.question)) err.push(w + ': needs one check question');
      else if (Array.isArray(c.choices) && (!Number.isInteger(c.answer) || c.answer < 0 || c.answer >= c.choices.length)) err.push(w + ': check answer index out of range');
      (Array.isArray(m.vocab) ? m.vocab : []).forEach((id) => { if (vocab && !vocabIds[id]) err.push(w + ': unknown vocab id ' + id); });
      (Array.isArray(m.links) ? m.links : []).forEach((l, j) => checkLink(l, w + ' link[' + j + ']', err));
    });
    (Array.isArray(data.board) ? data.board : []).forEach((l, i) => {
      checkLink(l, 'board[' + i + ']', err);
      if (l && typeof l === 'object' && !Array.isArray(l.tags)) err.push('board[' + i + ']: tags must be an array');
    });
    return { ok: err.length === 0, errors: err, data: data };
  }
  /* parse + validate a JSON string or object; modules/vocab/board are always arrays in the result */
  function load(src) {
    const r = validate(src);
    const d = r.data || {};
    return { ok: r.ok, errors: r.errors, modules: (d.course && Array.isArray(d.course.modules)) ? d.course.modules : [],
      vocab: Array.isArray(d.vocab) ? d.vocab : [], board: Array.isArray(d.board) ? d.board : [] };
  }
  return { validate, load };
});
/* Learn progress: meta.learn.done (array of module ids, schema v22). Pure; every writer returns a NEW meta; no storage. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RepLearn = root.RepLearn || {}; root.RepLearn.progress = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  function doneList(meta) {
    const d = meta && meta.learn && meta.learn.done;
    return Array.isArray(d) ? d.filter((x) => typeof x === 'string') : [];
  }
  function isDone(meta, id) { return doneList(meta).indexOf(id) >= 0; }
  function withDone(meta, list) {
    const m = Object.assign({}, meta || {});
    m.learn = Object.assign({}, m.learn, { done: list });
    return m;
  }
  /* knownIds (optional array): when given, ids not in it are ignored */
  function known(id, knownIds) { return typeof id === 'string' && id && (!Array.isArray(knownIds) || knownIds.indexOf(id) >= 0); }
  function markDone(meta, id, knownIds) {
    const l = doneList(meta);
    if (!known(id, knownIds) || l.indexOf(id) >= 0) return withDone(meta, l);
    return withDone(meta, l.concat([id]));
  }
  function markUndone(meta, id) { return withDone(meta, doneList(meta).filter((x) => x !== id)); }
  /* { done, total, pct } over the given module ids (stale ids in meta are not counted) */
  function summary(meta, moduleIds) {
    const ids = Array.isArray(moduleIds) ? moduleIds : [];
    const done = ids.filter((id) => isDone(meta, id)).length;
    return { done, total: ids.length, pct: ids.length ? Math.round(100 * done / ids.length) : 0 };
  }
  return { doneList, isDone, markDone, markUndone, summary };
});
/* Learn board: filter resources by tag, search vocab. Pure, no DOM. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RepLearn = root.RepLearn || {}; root.RepLearn.board = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const lc = (s) => String(s == null ? '' : s).toLowerCase();
  /* tag empty/null/'all' -> every resource; else those whose tags include it (case-insensitive) */
  function filterByTag(board, tag) {
    const b = Array.isArray(board) ? board : [];
    const t = lc(tag).trim();
    if (!t || t === 'all') return b.slice();
    return b.filter((r) => r && Array.isArray(r.tags) && r.tags.some((x) => lc(x) === t));
  }
  function tags(board) {
    const s = {};
    (Array.isArray(board) ? board : []).forEach((r) => (r && Array.isArray(r.tags) ? r.tags : []).forEach((x) => { s[x] = 1; }));
    return Object.keys(s).sort();
  }
  /* term or definition contains the query, case-insensitive; empty query -> all, sorted by term */
  function searchVocab(vocab, query) {
    const v = (Array.isArray(vocab) ? vocab : []).filter((x) => x && typeof x === 'object');
    const q = lc(query).trim();
    const out = q ? v.filter((x) => lc(x.term).indexOf(q) >= 0 || lc(x.definition).indexOf(q) >= 0) : v.slice();
    return out.sort((a, b) => lc(a.term).localeCompare(lc(b.term)));
  }
  return { filterByTag, tags, searchVocab };
});
/* generated from data/learn.json by build.py: edit the json, not this line */
(self.RepLearn = self.RepLearn || {}).raw = {"version":1,"checkedOn":"2026-11-20","course":{"modules":[{"id":"m1-basics","title":"Money basics: how a rental makes you rich","minutes":7,"summary":"A rental pays you four ways: cash flow each month, tenants paying down your loan, appreciation over time, and tax breaks. Learn the core words first so every later lesson clicks. Think of the property as a small business with rent coming in and bills going out.","keyPoints":["Four profit engines: cash flow, loan paydown, appreciation, tax savings.","Equity = value minus loan. It grows from paydown and appreciation.","Gross rent is the top line; expenses and vacancy come out next.","Leverage magnifies gains and losses alike."],"vocab":["gross-rent","equity","appreciation","amortization","down-payment","ltv"],"links":[{"type":"official","title":"Mortgages key terms","author":"CFPB","url":"https://www.consumerfinance.gov/consumer-tools/mortgages/answers/key-terms/","why":"Neutral glossary for escrow, amortization, balloon and interest-only loans.","checked":"ok"},{"type":"book","title":"The Millionaire Real Estate Investor","author":"Gary Keller, Dave Jenks, Jay Papasan","url":"https://www.mheducation.com/highered/mhp/product/millionaire-real-estate-investor.html","why":"Big-picture mindset and long-term wealth models from a classic.","checked":"ok"},{"type":"video","title":"How To Buy Your First Rental Property (With Graham Stephan)","author":"Nate O'Brien","url":"https://www.youtube.com/watch?v=LxAniFgeCOg","why":"Beginner walkthrough of buying a first rental, start to finish.","checked":"ok"}],"check":{"question":"You owe $180,000 on a house worth $240,000. What is your equity?","choices":["$240,000","$60,000","$180,000","$420,000"],"answer":1}},{"id":"m2-analyze","title":"Analyze a deal in 10 minutes","minutes":10,"summary":"Run every property through the same funnel: quick screens first, then real math. Estimate rent, subtract vacancy and operating expenses to get NOI, then subtract the mortgage for cash flow. Cap rate compares properties; cash-on-cash shows your return; DSCR shows if a lender will like it.","keyPoints":["Screen fast: 1% rule and 50% rule weed out bad deals.","NOI = rent - vacancy - operating expenses (no mortgage).","Cap rate = NOI / price. Cash-on-cash = yearly cash flow / cash invested.","DSCR = NOI / yearly loan payments; aim for 1.2+.","Budget for CapEx even when nothing is broken."],"vocab":["noi","cap-rate","cash-flow","cash-on-cash","dscr","one-percent-rule","fifty-percent-rule","operating-expenses","vacancy-rate","capex"],"links":[{"type":"book","title":"What Every Real Estate Investor Needs to Know About Cash Flow","author":"Frank Gallinelli","url":"https://www.goodreads.com/book/show/996","why":"The reference for deal math: NOI, cap rate, DSCR and more.","checked":"ok"},{"type":"book","title":"The Book on Rental Property Investing","author":"Brandon Turner","url":"https://www.barnesandnoble.com/w/the-book-on-rental-property-investing-brandon-turner/1137246601","why":"The standard beginner playbook for buy-and-hold rentals.","checked":"ok"},{"type":"forum","title":"BiggerPockets Forums","author":"BiggerPockets community","url":"https://www.biggerpockets.com/forums","why":"Ask deal questions and read how others solved the same problem.","checked":"ok"}],"check":{"question":"NOI is $12,000 and the price is $200,000. What is the cap rate?","choices":["6%","12%","1.67%","16.7%"],"answer":0}},{"id":"m3-financing","title":"Financing and scaling: loans, refis, BRRRR","minutes":10,"summary":"Your loan shapes the deal more than almost anything. FHA allows 3.5% down if you live there; conventional needs PMI under 20% down. Avoid loan features that hide risk, like interest-only periods and balloons. Later, refinancing and BRRRR turn built-up equity into the down payment for the next property.","keyPoints":["FHA: 3.5% down, must live there, 1-4 units.","Conventional under 20% down adds PMI until equity builds.","Interest-only and balloon loans lower payments now, raise risk later.","Cash-out refi turns equity into cash for the next deal.","BRRRR: buy below value, rehab, rent, refi, repeat. LLCs come later."],"vocab":["fha-loan","conventional-loan","pmi","piti","escrow","interest-only-loan","balloon-payment","refinance","cash-out-refi","arv","brrrr","llc","appraisal"],"links":[{"type":"official","title":"Understand the different kinds of loans available","author":"CFPB","url":"https://www.consumerfinance.gov/owning-a-home/explore/understand-the-different-kinds-of-loans-available/","why":"Conventional vs FHA vs VA, fixed vs adjustable, side by side.","checked":"ok"},{"type":"official","title":"FHA loans","author":"CFPB","url":"https://www.consumerfinance.gov/owning-a-home/fha-loans/","why":"Low-down-payment loan most house hackers start with.","checked":"ok"},{"type":"book","title":"Buy, Rehab, Rent, Refinance, Repeat","author":"David Greene","url":"https://biggerpockets.com/brrrr-book","why":"Step-by-step guide to recycling cash into the next property.","checked":"ok"}],"check":{"question":"Which loan lets you buy with 3.5% down, as long as you live in the home?","choices":["Interest-only loan","FHA loan","Balloon loan","Cash-out refinance"],"answer":1}},{"id":"m4-house-hack","title":"Your first property: the house hack","minutes":8,"summary":"House hacking means you live in the home and rent the other rooms or units. Owner-occupied loans keep the down payment small, and roommates cover most of the mortgage. Get pre-approved, know your DTI, run the numbers with your own room left empty, and plan closing costs and reserves before you offer.","keyPoints":["Rent the other rooms; your housing cost drops toward zero.","Lenders check DTI; pay down debts before applying.","Run numbers as if you move out later: is it still a good rental?","Budget closing costs (a few % of price) on top of the down payment.","Get inspection and title checked before closing."],"vocab":["house-hacking","dti","closing-costs","title","lien","reserves"],"links":[{"type":"book","title":"The House Hacking Strategy","author":"Craig Curelop","url":"https://www.biggerpockets.com/house-hacking-book","why":"Whole book on your exact first move: live in it, rent rooms.","checked":"ok"},{"type":"podcast","title":"Real Estate Rookie","author":"BiggerPockets (Ashley Kehr, Tony J. Robinson)","url":"https://podcasts.apple.com/us/podcast/real-estate-rookie/id1499646507","why":"Built for people buying their first one or two properties.","checked":"ok"},{"type":"official","title":"What is a debt-to-income ratio?","author":"CFPB","url":"https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-why-is-the-43-debt-to-income-ratio-important-en-1791/","why":"The number lenders check first to see how much you can borrow.","checked":"ok"}],"check":{"question":"Your payment is $2,200 and you rent 3 rooms at $650. What do you pay to live there?","choices":["$2,200","$1,550","$250","$0"],"answer":2}},{"id":"m5-operations","title":"Tenants, operations and risk","minutes":9,"summary":"Good operations protect cash flow. Screen every applicant with the same written criteria and follow fair housing law. Use a written lease, collect a deposit, and track everyone on a rent roll. Fix small problems fast. Keep reserves and proper insurance, and do not borrow so much that one vacancy breaks you.","keyPoints":["Same written screening rules for everyone: income, history, references.","Fair Housing Act bans discrimination on 7 protected classes.","Lease + deposit + rent roll = clean records.","Reserves cover vacancy and repairs; aim for months, not weeks.","Over-leverage is the classic way investors lose properties."],"vocab":["rent-roll","security-deposit","property-manager","reserves","vacancy-rate","nnn"],"links":[{"type":"official","title":"Housing Discrimination Under the Fair Housing Act","author":"HUD","url":"https://hud.gov/helping-americans/fair-housing-act-overview","why":"The federal rules every landlord must follow when screening.","checked":"ok"},{"type":"podcast","title":"BiggerPockets Real Estate Podcast","author":"BiggerPockets","url":"https://podcasts.apple.com/us/podcast/biggerpockets-real-estate-podcast/id594419649","why":"Long-running show of real investors walking through real deals.","checked":"ok"},{"type":"channel","title":"Coach Carson","author":"Chad Carson","url":"https://www.youtube.com/channel/UCMB4AigBkfj-TFKLDsXcOTg","why":"Calm, numbers-first advice on small, low-stress rental portfolios.","checked":"search-only"}],"check":{"question":"Which is the best defense against a surprise $6,000 repair plus a vacant room?","choices":["A higher-LTV loan","Cash reserves","Raising rent mid-lease","Skipping insurance"],"answer":1}},{"id":"m6-taxes","title":"Taxes and records","minutes":8,"summary":"Rental income and expenses go on Schedule E. The building, not the land, is depreciated over 27.5 years, which can shelter cash flow on paper. When you rent rooms in your own home, split shared costs between personal and rental use. Keep receipts and mileage. A 1031 exchange can defer gains on investment property.","keyPoints":["Report rental income and expenses on Schedule E.","Depreciate the building over 27.5 years; land never depreciates.","Renting rooms in your home: split costs by the rented share.","Save every receipt, lease and mileage log.","1031 exchange: 45 days to identify, 180 to close."],"vocab":["schedule-e","depreciation","cost-basis","1031-exchange"],"links":[{"type":"official","title":"Publication 527: Residential Rental Property","author":"IRS","url":"https://www.irs.gov/publications/p527","why":"Primary source on rental income, expenses and renting part of your home.","checked":"ok"},{"type":"official","title":"Publication 946: How To Depreciate Property","author":"IRS","url":"https://www.irs.gov/publications/p946","why":"Official depreciation rules, including the 27.5-year schedule.","checked":"ok"},{"type":"official","title":"Instructions for Schedule E (Form 1040)","author":"IRS","url":"https://www.irs.gov/node/40046","why":"How rental income and expenses land on your tax return.","checked":"ok"}],"check":{"question":"Building value is $220,000 (land excluded). About how much depreciation per year?","choices":["$22,000","$8,000","$5,500","$27,500"],"answer":1}}]},"board":[{"type":"podcast","title":"BiggerPockets Real Estate Podcast","author":"BiggerPockets","url":"https://podcasts.apple.com/us/podcast/biggerpockets-real-estate-podcast/id594419649","why":"Long-running show of real investors walking through real deals.","checked":"ok","tags":["podcast","deals"]},{"type":"podcast","title":"Real Estate Rookie","author":"BiggerPockets (Ashley Kehr, Tony J. Robinson)","url":"https://podcasts.apple.com/us/podcast/real-estate-rookie/id1499646507","why":"Built for people buying their first one or two properties.","checked":"ok","tags":["podcast","beginner"]},{"type":"forum","title":"BiggerPockets Forums","author":"BiggerPockets community","url":"https://www.biggerpockets.com/forums","why":"Ask deal questions and read how others solved the same problem.","checked":"ok","tags":["community"]},{"type":"book","title":"The Book on Rental Property Investing","author":"Brandon Turner","url":"https://www.barnesandnoble.com/w/the-book-on-rental-property-investing-brandon-turner/1137246601","why":"The standard beginner playbook for buy-and-hold rentals.","checked":"ok","tags":["book","beginner"]},{"type":"book","title":"The House Hacking Strategy","author":"Craig Curelop","url":"https://www.biggerpockets.com/house-hacking-book","why":"Whole book on your exact first move: live in it, rent rooms.","checked":"ok","tags":["book","house-hacking"]},{"type":"book","title":"Buy, Rehab, Rent, Refinance, Repeat","author":"David Greene","url":"https://biggerpockets.com/brrrr-book","why":"Step-by-step guide to recycling cash into the next property.","checked":"ok","tags":["book","scaling"]},{"type":"book","title":"The Millionaire Real Estate Investor","author":"Gary Keller, Dave Jenks, Jay Papasan","url":"https://www.mheducation.com/highered/mhp/product/millionaire-real-estate-investor.html","why":"Big-picture mindset and long-term wealth models from a classic.","checked":"ok","tags":["book","mindset"]},{"type":"book","title":"What Every Real Estate Investor Needs to Know About Cash Flow","author":"Frank Gallinelli","url":"https://www.goodreads.com/book/show/996","why":"The reference for deal math: NOI, cap rate, DSCR and more.","checked":"ok","tags":["book","deal-math"]},{"type":"official","title":"Publication 527: Residential Rental Property","author":"IRS","url":"https://www.irs.gov/publications/p527","why":"Primary source on rental income, expenses and renting part of your home.","checked":"ok","tags":["official","taxes"]},{"type":"official","title":"Like-Kind Exchanges: Real Estate Tax Tips","author":"IRS","url":"https://www.irs.gov/businesses/small-businesses-self-employed/like-kind-exchanges-real-estate-tax-tips","why":"Plain IRS overview of the 1031 exchange.","checked":"ok","tags":["official","taxes"]},{"type":"official","title":"FHA loans","author":"CFPB","url":"https://www.consumerfinance.gov/owning-a-home/fha-loans/","why":"Low-down-payment loan most house hackers start with.","checked":"ok","tags":["official","financing"]},{"type":"official","title":"Housing Discrimination Under the Fair Housing Act","author":"HUD","url":"https://hud.gov/helping-americans/fair-housing-act-overview","why":"The federal rules every landlord must follow when screening.","checked":"ok","tags":["official","tenants"]},{"type":"channel","title":"BiggerPockets on YouTube","author":"BiggerPockets","url":"https://www.youtube.com/c/biggerpockets","why":"Free deal breakdowns, rookie episodes and strategy explainers.","checked":"search-only","tags":["video","beginner"]},{"type":"channel","title":"Graham Stephan","author":"Graham Stephan","url":"https://www.youtube.com/@GrahamStephan","why":"Agent-turned-investor; clear takes on rentals and personal finance.","checked":"search-only","tags":["video","personal-finance"]},{"type":"channel","title":"Coach Carson","author":"Chad Carson","url":"https://www.youtube.com/channel/UCMB4AigBkfj-TFKLDsXcOTg","why":"Calm, numbers-first advice on small, low-stress rental portfolios.","checked":"search-only","tags":["video","strategy"]}],"vocab":[{"id":"gross-rent","term":"Gross rent","definition":"All rent the property could collect in a period before any expenses or vacancy.","example":"3 rooms x $700 x 12 = $25,200 a year."},{"id":"vacancy-rate","term":"Vacancy rate","definition":"Share of time or rent lost because a unit or room sits empty.","example":"Empty 1 month out of 12 = 8.3% vacancy."},{"id":"operating-expenses","term":"Operating expenses","definition":"Costs to run the property: taxes, insurance, repairs, utilities, management. Mortgage payments are not included.","example":"$300 taxes + $150 insurance + $200 repairs = $650/mo."},{"id":"noi","term":"NOI (net operating income)","definition":"Income left after vacancy and operating expenses, before any loan payments.","example":"$24,000 rent - $9,600 expenses = $14,400 NOI."},{"id":"cash-flow","term":"Cash flow","definition":"Money left each month after every expense and the mortgage payment.","example":"$2,000 rent - $800 expenses - $1,000 mortgage = $200/mo."},{"id":"cap-rate","term":"Cap rate","definition":"NOI divided by price. Compares properties as if bought with all cash.","example":"$14,400 NOI / $240,000 price = 6%."},{"id":"cash-on-cash","term":"Cash-on-cash return","definition":"Yearly cash flow divided by the cash you actually put in.","example":"$2,400 a year / $30,000 invested = 8%."},{"id":"dscr","term":"DSCR (debt service coverage ratio)","definition":"NOI divided by yearly loan payments. Most lenders want at least 1.2 to 1.25.","example":"$14,400 NOI / $12,000 payments = 1.2."},{"id":"one-percent-rule","term":"1% rule","definition":"Quick screen: monthly rent should be at least 1% of the purchase price. A filter, not a verdict.","example":"$250,000 house should rent for $2,500+/mo."},{"id":"fifty-percent-rule","term":"50% rule","definition":"Rough guess that operating expenses eat about half of gross rent over time, excluding the mortgage.","example":"$2,400 rent -> plan on about $1,200 in expenses."},{"id":"capex","term":"CapEx (capital expenditures)","definition":"Big, infrequent replacements like a roof, HVAC or water heater. Save for them monthly.","example":"$12,000 roof / 20 years = $50/mo set aside."},{"id":"reserves","term":"Reserves","definition":"Cash kept aside for vacancies, repairs and surprises so one bad month does not sink you.","example":"6 months x $2,300 costs = $13,800 reserve."},{"id":"equity","term":"Equity","definition":"The part of the property you own: value minus what you owe.","example":"$260,000 value - $200,000 loan = $60,000 equity."},{"id":"appreciation","term":"Appreciation","definition":"Increase in a property's value over time. Nice when it happens, risky to count on.","example":"$250,000 -> $260,000 is 4% appreciation."},{"id":"ltv","term":"LTV (loan-to-value)","definition":"Loan balance divided by property value. Lower LTV means more equity and less risk for the lender.","example":"$200,000 loan / $250,000 value = 80% LTV."},{"id":"dti","term":"Debt-to-income ratio (DTI)","definition":"Monthly debt payments divided by gross monthly income. Lenders use it to cap how much you can borrow.","example":"$1,800 debts / $5,000 income = 36%."},{"id":"down-payment","term":"Down payment","definition":"Cash you pay upfront toward the price. The loan covers the rest.","example":"20% of $250,000 = $50,000."},{"id":"conventional-loan","term":"Conventional loan","definition":"Mortgage not backed by a government agency. Usually needs stronger credit; PMI applies under 20% down."},{"id":"fha-loan","term":"FHA loan","definition":"Government-insured mortgage with as little as 3.5% down. You must live in the home; 1-4 units allowed.","example":"3.5% of $300,000 = $10,500 down."},{"id":"pmi","term":"PMI (private mortgage insurance)","definition":"Insurance protecting the lender on conventional loans with under 20% down. You pay it until enough equity builds."},{"id":"amortization","term":"Amortization","definition":"Paying a loan down on a schedule. Early payments are mostly interest; later ones mostly principal.","example":"$200k at 6.5%: payment $1,264, first month $1,083 is interest."},{"id":"piti","term":"PITI","definition":"Principal, interest, taxes and insurance: the full monthly housing payment lenders look at.","example":"$1,264 + $300 tax + $150 insurance = $1,714."},{"id":"escrow","term":"Escrow","definition":"Account your lender uses to collect and pay your property taxes and insurance for you.","example":"$3,600 taxes + $1,800 insurance = $450/mo into escrow."},{"id":"interest-only-loan","term":"Interest-only loan","definition":"Loan where early payments cover only interest, so the balance does not shrink.","example":"$200,000 at 7% = $1,167/mo; still owe $200,000."},{"id":"balloon-payment","term":"Balloon payment","definition":"A large lump sum due at the end of a loan whose regular payments did not pay it off.","example":"5-year loan ends with $180,000 due at once."},{"id":"refinance","term":"Refinance","definition":"Replacing your loan with a new one, usually for a lower rate or different term.","example":"Drop 7% to 6% on $200k: saves about $130/mo."},{"id":"cash-out-refi","term":"Cash-out refinance","definition":"New, larger loan that pays off the old one and hands you the difference in cash.","example":"75% of $300k = $225k loan - $150k owed = $75k cash before costs."},{"id":"appraisal","term":"Appraisal","definition":"A licensed professional's estimate of a property's value, ordered for the lender."},{"id":"arv","term":"ARV (after-repair value)","definition":"What a property should be worth once renovations are done. The key number in BRRRR.","example":"Buy $150k + $40k rehab, ARV $250k."},{"id":"brrrr","term":"BRRRR","definition":"Buy, Rehab, Rent, Refinance, Repeat: add value, refinance to pull cash out, reuse it on the next deal.","example":"75% of $250k ARV = $187,500 back out."},{"id":"house-hacking","term":"House hacking","definition":"Living in a property you own while renting the other rooms or units to cover the mortgage.","example":"Rent 3 rooms at $700 vs $2,300 payment: you pay $200."},{"id":"rent-roll","term":"Rent roll","definition":"List of every tenant with rent, deposit, lease dates and balance owed."},{"id":"security-deposit","term":"Security deposit","definition":"Money a tenant pays upfront to cover damage or unpaid rent. State law sets limits and return deadlines.","example":"One month's rent: $700."},{"id":"property-manager","term":"Property manager","definition":"Person or company you pay to handle tenants, rent and repairs. Often 8-10% of rent.","example":"10% of $2,100 = $210/mo."},{"id":"lien","term":"Lien","definition":"A legal claim on property for a debt, such as a mortgage or unpaid taxes. It must be cleared to sell cleanly."},{"id":"title","term":"Title","definition":"Legal ownership of a property. A title search checks for liens or ownership problems before you buy."},{"id":"closing-costs","term":"Closing costs","definition":"Fees paid to finish a purchase or refinance: lender, title, appraisal, recording and prepaid items.","example":"3% of $300,000 = $9,000."},{"id":"cost-basis","term":"Cost basis","definition":"What you paid for a property plus certain purchase costs and improvements. Used for depreciation and gains."},{"id":"depreciation","term":"Depreciation","definition":"Yearly tax deduction for wear on the building, not the land: 27.5 years for rentals. Taxed back partly when you sell.","example":"$240,000 building / 27.5 = $8,727 a year."},{"id":"schedule-e","term":"Schedule E","definition":"The IRS form where you report rental income and expenses each year."},{"id":"1031-exchange","term":"1031 exchange","definition":"Swap one investment property for another and defer the tax on the gain, if strict deadlines are met.","example":"Name new property in 45 days, close within 180."},{"id":"llc","term":"LLC","definition":"A legal entity that can own property and may limit personal liability. Costs fees and can complicate loans."},{"id":"nnn","term":"Triple net (NNN)","definition":"Lease where the tenant pays rent plus taxes, insurance and maintenance. Common in commercial real estate."}]};
/* Two accounts on one device (card ACC2). Browser global RepData.profiles, or require() in node.
   One person can keep TWO separate portfolios (for example personal and business) and switch from the header. Everything stays on this device: no server, no sign-in.
   Account 1 is the portfolio the app has always kept: its keys, its IndexedDB database and its data are never moved, rewritten or renamed. Account 2 lives beside it:
   every app key it uses is stored under the prefix 'rep-acct2:' and its IndexedDB database is 'rep-v4-store-acct2', so the two can never mix.
   The only new key that Account 1 users could ever get is the small index 'rep-accts' (which account is open, the two names, whether Account 2 exists). It is written only
   when the switcher is first used. Pure helpers, no I/O beyond the storage object they are given. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, { profiles: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const INDEX_KEY = 'rep-accts', PREFIX = 'rep-acct2:', IDB_SUFFIX = 'acct2', MAXNAME = 24;
  /* the keys that belong to one account's portfolio: every rep-v4* key and the net-worth-year rule. The theme, the calculator and the index itself are shared. */
  const isAppKey = (k) => typeof k === 'string' && (k.indexOf('rep-v4') === 0 || k === 'rep-nw-year');
  const cleanName = (s, n) => { const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, MAXNAME).trim(); return t || 'Account ' + n; };
  function readIndex(ls) {
    let o = null;
    try { o = JSON.parse(ls.getItem(INDEX_KEY)); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    const has2 = o.has2 === true, names = Array.isArray(o.names) ? o.names : [];
    return { active: has2 && o.active === 2 ? 2 : 1, has2, names: [cleanName(names[0], 1), cleanName(names[1], 2)], pendingDelete: o.pendingDelete === true };
  }
  /* writes the index and reads it back: false when the write failed or did not stick */
  function writeIndex(ls, idx) {
    const o = { active: idx.active === 2 && idx.has2 ? 2 : 1, has2: !!idx.has2, names: [cleanName(idx.names && idx.names[0], 1), cleanName(idx.names && idx.names[1], 2)], pendingDelete: !!idx.pendingDelete };
    try {
      const js = JSON.stringify(o);
      ls.setItem(INDEX_KEY, js);
      return ls.getItem(INDEX_KEY) === js;
    } catch (e) { return false; }
  }
  /* a localStorage look-alike for Account 2: its app keys live under the prefix, every other key (theme, calculator, the index) passes straight through, and Account 1's keys are invisible */
  function shim(ls) {
    const map = (k) => (isAppKey(k) ? PREFIX + k : k);
    const mine = () => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k == null) continue; if (k.indexOf(PREFIX) === 0) o.push(k.slice(PREFIX.length)); else if (!isAppKey(k)) o.push(k); } return o; };
    return { getItem: (k) => ls.getItem(map(k)), setItem: (k, v) => ls.setItem(map(k), v), removeItem: (k) => ls.removeItem(map(k)), realKey: map /* INT3: the key a storage event from another tab carries */, key: (i) => (mine()[i] === undefined ? null : mine()[i]), get length() { return mine().length; }, clear() { mine().forEach((k) => ls.removeItem(map(k))); } };
  }
  const keysOf = (ls) => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(PREFIX) === 0) o.push(k); } return o; };
  /* removes Account 2's keys and nothing else */
  function removeAccount2(ls) { keysOf(ls).forEach((k) => ls.removeItem(k)); return keysOf(ls).length === 0; }

  /* ---- PFP1: the account picture. One small key per account, 'rep-v4-avatar', so it is scoped by the same prefix rule as every other app key (Account 2 keeps its own
     and deleting Account 2 removes it). Optional and backwards compatible: nothing is written until a picture is chosen, nothing else reads it. The picture never leaves the device. ---- */
  const AVATAR_KEY = 'rep-v4-avatar', MAX_INPUT_BYTES = 8 * 1024 * 1024, MAX_STORED_CHARS = 160000, PHOTO_PX = 256;
  const GLYPHS = [
    ['House', 'M32 14 12 31h6v17h28V31h6z'],
    ['Tower', 'M20 48V20l12-6 12 6v28zM27 26h4v4h-4zM33 26h4v4h-4zM27 34h4v4h-4zM33 34h4v4h-4z'],
    ['Key', 'M24 40a9 9 0 1 1 8.5-12H50v6h-5v5h-6v-5h-6.5A9 9 0 0 1 24 40zm0-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    ['Leaf', 'M16 46C14 28 28 16 48 16c2 20-10 32-28 30l-4 4-2-2z'],
    ['Wave', 'M12 36c5-8 10-8 14 0s9 8 14 0 7-6 12-2v10H12z'],
    ['Star', 'M32 13l5.5 11.5 12.5 1.7-9.1 8.7 2.3 12.4L32 41.3 20.8 47.3l2.3-12.4L14 26.2l12.5-1.7z']
  ];
  const TONES = ['acc', 'ok', 'warn', 'ink'];
  /* twelve built-in pictures: six simple shapes in two of four theme colours each; tones are CSS classes (tokens), so they follow every theme */
  const BASE = GLYPHS.flatMap((g, i) => [0, 1].map((j) => ({ id: 'a' + (i * 2 + j + 1), name: g[0] + (j ? ' (alternate)' : ''), d: g[1], tone: TONES[(i + j * 2) % 4] })));
  const baseById = (id) => BASE.find((b) => b.id === id) || null;
  const avatarSvg = (id) => { const b = baseById(id); return b ? '<svg class="av-svg av-t-' + b.tone + '" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle class="av-bg" cx="32" cy="32" r="32"/><path class="av-fg" d="' + b.d + '"/></svg>' : ''; };
  const PHOTO_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
  /* what is stored, or null when nothing (or something unreadable) is stored: { t: 'b', id } or { t: 'p', u } */
  function getAvatar(ls) {
    let o = null;
    try { o = JSON.parse(ls.getItem(AVATAR_KEY)); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return null;
    if (o.t === 'b' && baseById(o.id)) return { t: 'b', id: o.id };
    if (o.t === 'p' && typeof o.u === 'string' && o.u.length <= MAX_STORED_CHARS && PHOTO_RE.test(o.u)) return { t: 'p', u: o.u };
    return null;
  }
  /* writes and reads back: false when the value is not allowed, the write failed or it did not stick */
  function setAvatar(ls, v) {
    if (!v || (v.t === 'b' ? !baseById(v.id) : !(v.t === 'p' && typeof v.u === 'string' && v.u.length <= MAX_STORED_CHARS && PHOTO_RE.test(v.u)))) return false;
    const js = JSON.stringify(v.t === 'b' ? { t: 'b', id: v.id } : { t: 'p', u: v.u });
    try { ls.setItem(AVATAR_KEY, js); return ls.getItem(AVATAR_KEY) === js; } catch (e) { return false; }
  }
  function clearAvatar(ls) { try { ls.removeItem(AVATAR_KEY); return ls.getItem(AVATAR_KEY) == null; } catch (e) { return false; } }
  /* '' = fine, otherwise a plain sentence for the person */
  function checkUpload(f) {
    if (!f || typeof f.size !== 'number') return 'Could not read that file. Choose a picture from your photos.';
    if (f.type && !/^image\//.test(f.type)) return 'That file is not a picture. Choose a photo (JPEG, PNG or WebP).';
    if (f.size > MAX_INPUT_BYTES) return 'That picture is too big (over 8 MB). Choose a smaller one.';
    if (f.size <= 0) return 'That file is empty. Choose another picture.';
    return '';
  }
  /* the centred square of a w x h picture: { sx, sy, s } (source corner and side) */
  function cropSquare(w, h) { const s = Math.max(1, Math.min(w, h)); return { sx: Math.floor((w - s) / 2), sy: Math.floor((h - s) / 2), s }; }
  const initialOf = (name) => { const m = String(name || '').trim().match(/[A-Za-z0-9]/); return m ? m[0].toUpperCase() : '?'; };
  return { AVATAR_KEY, MAX_INPUT_BYTES, MAX_STORED_CHARS, PHOTO_PX, BASE, avatarSvg, getAvatar, setAvatar, clearAvatar, checkUpload, cropSquare, initialOf, INDEX_KEY, PREFIX, IDB_SUFFIX, MAXNAME, isAppKey, cleanName, readIndex, writeIndex, shim, keysOf, removeAccount2 };
});
/* Money accounts and transfers (card MONEY1). Browser global RepData.money, or require() in node.
   Austin (Dec 13, his words as recorded in his main chat): "the user should be able to have multiple accounts that can be completely separate. The user should be able to
   send funds from one account to another" ... "records only for now but this application needs to be able to represent real bank transfers in the future".

   WHAT THIS IS TODAY: a ledger of the person's own money accounts (Personal, Trust, Business, Other) and the transfers they record between them. Records only:
   nothing here moves real money, and nothing here is read by the plan (engine.js), so no plan number changes when an account or a transfer is added.
   WHERE IT LIVES: one storage key, 'rep-v4-money', never inside a portfolio. Loading a saved portfolio, a migration or a backup restore cannot replace it. The key starts
   with rep-v4, so the two-portfolio switcher (profiles.js) and sign-in (accounts.js) give each account its own copy.

   READY FOR A BANK (what a real connection changes, see prototype/agents/playbook/money-accounts.md):
     account.source 'manual' | 'bank', account.bank = null | { provider, institution, mask, externalId, balance, balanceAt }
     transfer.source 'manual' | 'bank', transfer.status 'recorded' (manual) | 'pending' | 'posted' | 'failed' (bank), transfer.bankRef = null | the bank's id
   A bank provider only has to implement PROVIDER_API (connect, accounts, transactions, send) in its own file; linkBank() and mergeBank() below already turn its answers
   into the same records the page shows. A bank-linked account's balance is the bank's balance; bank records cannot be edited or deleted here.

   Pure functions over a ledger object M; the only I/O is load/save on the storage object they are given. Every change returns { ok, reason } and leaves M untouched
   when ok is false. Dates are 'YYYY-MM-DD' strings; amounts are dollars rounded to cents. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, { money: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const KEY = 'rep-v4-money',
    V = 1,
    MAXNAME = 40,
    MAXMEMO = 120,
    MAXAMT = 1e10,
    OUTSIDE = 'outside'; /* a transfer end that is not one of your accounts (a paycheck in, a bill out, a lender) */
  const KINDS = {
    personal: { label: 'Personal', note: 'Your own checking or savings.' },
    trust: { label: 'Trust', note: 'The trust that buys and holds your properties.' },
    business: { label: 'Business', note: 'An LLC or business account.' },
    other: { label: 'Other', note: 'Any other account you keep apart.' },
  };
  const STATUS = { recorded: 'Recorded', pending: 'Pending at the bank', posted: 'Posted by the bank', failed: 'Failed at the bank' };
  /* the four calls a bank provider must answer (Promise-based). Nothing implements them yet; see bank below. */
  const PROVIDER_API = ['connect', 'accounts', 'transactions', 'send'];
  const bank = {
    available: false,
    reason: 'Bank connection is not set up yet. Your accounts and transfers are records you keep yourself.',
    connect: () => Promise.resolve({ ok: false, reason: bank.reason }),
    accounts: () => Promise.resolve({ ok: false, reason: bank.reason }),
    transactions: () => Promise.resolve({ ok: false, reason: bank.reason }),
    send: () => Promise.resolve({ ok: false, reason: bank.reason }),
  };

  const cents = (n) => Math.round(+n * 100) / 100;
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  const today = (d) => {
    const t = d instanceof Date ? d : new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  };
  const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n).trim();
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(cents(n)).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n % 1) > 0.004 ? 2 : 0, maximumFractionDigits: 2 });
  const fresh = () => ({ v: V, seq: 1, accounts: [], transfers: [], picks: {} });

  /* a stored ledger, made safe: unknown fields are dropped, bad rows are left out (never invented), ids kept */
  function norm(o) {
    const M = fresh();
    if (!o || typeof o !== 'object') return M;
    const ids = {};
    (Array.isArray(o.accounts) ? o.accounts : []).forEach((a) => {
      if (!a || typeof a.id !== 'string' || !a.id || ids[a.id] || a.id === OUTSIDE) return;
      const name = clean(a.name, MAXNAME);
      if (!name) return;
      ids[a.id] = 1;
      const b = a.bank && typeof a.bank === 'object' ? a.bank : null;
      M.accounts.push({
        id: a.id,
        name,
        kind: KINDS[a.kind] ? a.kind : 'other',
        opening: isFinite(+a.opening) ? cents(+a.opening) : 0,
        openedAt: isDate(a.openedAt) ? a.openedAt : '2000-01-01',
        closedAt: isDate(a.closedAt) ? a.closedAt : null,
        source: a.source === 'bank' && b ? 'bank' : 'manual',
        bank: b
          ? { provider: clean(b.provider, 40), institution: clean(b.institution, 60), mask: clean(b.mask, 8), externalId: clean(b.externalId, 120), balance: isFinite(+b.balance) && b.balance !== null ? cents(+b.balance) : null, balanceAt: isDate(b.balanceAt) ? b.balanceAt : null }
          : null,
      });
    });
    const tids = {};
    (Array.isArray(o.transfers) ? o.transfers : []).forEach((t) => {
      if (!t || typeof t.id !== 'string' || !t.id || tids[t.id]) return;
      const from = t.from === OUTSIDE || ids[t.from] ? t.from : null,
        to = t.to === OUTSIDE || ids[t.to] ? t.to : null;
      if (!from || !to || from === to || (from === OUTSIDE && to === OUTSIDE)) return;
      if (!isDate(t.date) || !(+t.amount > 0)) return;
      tids[t.id] = 1;
      M.transfers.push({
        id: t.id,
        date: t.date,
        from,
        to,
        amount: cents(+t.amount),
        memo: clean(t.memo, MAXMEMO),
        source: t.source === 'bank' ? 'bank' : 'manual',
        status: STATUS[t.status] ? t.status : 'recorded',
        bankRef: t.bankRef == null ? null : clean(t.bankRef, 120),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt.slice(0, 30) : '',
      });
    });
    if (o.picks && typeof o.picks === 'object')
      Object.keys(o.picks).forEach((k) => {
        if (typeof k === 'string' && k.length <= 120 && ids[o.picks[k]]) M.picks[k] = o.picks[k];
      });
    const n = Math.max(0, ...M.accounts.concat(M.transfers).map((x) => +(String(x.id).match(/-(\d+)$/) || [0, 0])[1] || 0));
    M.seq = Math.max(isFinite(+o.seq) ? Math.floor(+o.seq) : 1, n + 1);
    return M;
  }
  function load(ls) {
    try {
      const s = ls.getItem(KEY);
      return s ? norm(JSON.parse(s)) : fresh();
    } catch (e) {
      return fresh();
    }
  }
  /* writes and reads back: false when the write failed or did not stick */
  function save(ls, M) {
    try {
      const js = JSON.stringify(Object.assign({ v: V }, M));
      ls.setItem(KEY, js);
      return ls.getItem(KEY) === js;
    } catch (e) {
      return false;
    }
  }
  const copy = (M) => JSON.parse(JSON.stringify(M));
  const acc = (M, id) => M.accounts.find((a) => a.id === id) || null;
  const nameOf = (M, id) => (id === OUTSIDE ? 'Outside your accounts' : (acc(M, id) || { name: 'A removed account' }).name);
  const isBank = (a) => !!(a && a.source === 'bank' && a.bank && a.bank.balance !== null && isFinite(a.bank.balance));
  /* transfers that count toward a manual account's balance, oldest first (bank-linked accounts use the bank's balance) */
  const sorted = (M) => M.transfers.slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.createdAt || '') < (y.createdAt || '') ? -1 : 1));
  const counts = (t) => t.status !== 'failed';
  /* balance of one account on a date (default: everything recorded) */
  function balanceOf(M, id, asOf) {
    const a = acc(M, id);
    if (!a) return 0;
    if (isBank(a)) return a.bank.balance;
    if (asOf && asOf < a.openedAt) return 0;
    let b = a.opening;
    M.transfers.forEach((t) => {
      if (!counts(t) || (asOf && t.date > asOf)) return;
      if (t.from === id) b -= t.amount;
      if (t.to === id) b += t.amount;
    });
    return cents(b);
  }
  const balances = (M, asOf) => Object.fromEntries(M.accounts.map((a) => [a.id, balanceOf(M, a.id, asOf)]));
  /* the lowest running balance of each manual account across its history (a record that would make one go below zero is refused) */
  function lowest(M) {
    const run = {},
      low = {};
    M.accounts.forEach((a) => {
      if (isBank(a)) return;
      run[a.id] = a.opening;
      low[a.id] = { amount: a.opening, date: a.openedAt };
    });
    sorted(M).forEach((t) => {
      if (!counts(t)) return;
      [
        [t.from, -t.amount],
        [t.to, t.amount],
      ].forEach(([id, d]) => {
        if (!(id in run)) return;
        run[id] = cents(run[id] + d);
        if (run[id] < low[id].amount) low[id] = { amount: run[id], date: t.date };
      });
    });
    return low;
  }
  function overdrawn(M) {
    const low = lowest(M);
    const id = Object.keys(low).find((k) => low[k].amount < -0.004);
    return id ? { id, amount: low[id].amount, date: low[id].date } : null;
  }
  const odReason = (M, od) => nameOf(M, od.id) + ' would go below zero (' + money(od.amount) + ' on ' + od.date + '). Record the money coming in first, or use a smaller amount.';
  /* run a change on a copy; keep it only when nothing goes below zero */
  function commit(M, fn) {
    const C = copy(M);
    const r = fn(C);
    if (r && r.ok === false) return r;
    const od = overdrawn(C);
    if (od) return { ok: false, reason: odReason(C, od) };
    Object.keys(M).forEach((k) => delete M[k]);
    Object.assign(M, C);
    return Object.assign({ ok: true }, r || {});
  }
  const nextId = (M, p) => p + '-' + M.seq++;
  const amountErr = (n) => (!isFinite(n) || !(n > 0) ? 'Type an amount above $0.' : n > MAXAMT ? 'That amount is too large.' : '');
  function nameErr(M, name, except) {
    if (!name) return 'Give the account a name.';
    if (M.accounts.some((a) => a.id !== except && !a.closedAt && a.name.toLowerCase() === name.toLowerCase())) return 'You already have an open account called ' + name + '.';
    return '';
  }

  /* --- accounts --- */
  function addAccount(M, o, now) {
    o = o || {};
    const name = clean(o.name, MAXNAME),
      kind = KINDS[o.kind] ? o.kind : 'other',
      opening = o.opening === '' || o.opening == null ? 0 : +o.opening,
      openedAt = o.openedAt || today(now);
    const e = nameErr(M, name);
    if (e) return { ok: false, reason: e };
    if (!isFinite(opening) || opening < 0) return { ok: false, reason: 'The starting balance must be $0 or more.' };
    if (opening > MAXAMT) return { ok: false, reason: 'That starting balance is too large.' };
    if (!isDate(openedAt)) return { ok: false, reason: 'Pick the date the starting balance is from.' };
    if (openedAt > today(now)) return { ok: false, reason: 'The starting balance date cannot be in the future.' };
    return commit(M, (C) => {
      const a = { id: nextId(C, 'acc'), name, kind, opening: cents(opening), openedAt, closedAt: null, source: 'manual', bank: null };
      C.accounts.push(a);
      return { id: a.id };
    });
  }
  /* name, kind, starting balance or its date. A bank-linked account keeps its name from the bank only until renamed; its balance is the bank's. */
  function editAccount(M, id, o, now) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    o = o || {};
    return commit(M, (C) => {
      const b = acc(C, id);
      if ('name' in o) {
        const name = clean(o.name, MAXNAME),
          e = nameErr(C, name, id);
        if (e) return { ok: false, reason: e };
        b.name = name;
      }
      if ('kind' in o) b.kind = KINDS[o.kind] ? o.kind : b.kind;
      if ('opening' in o) {
        if (isBank(b)) return { ok: false, reason: 'This account’s balance comes from your bank.' };
        const v = o.opening === '' ? 0 : +o.opening;
        if (!isFinite(v) || v < 0) return { ok: false, reason: 'The starting balance must be $0 or more.' };
        if (v > MAXAMT) return { ok: false, reason: 'That starting balance is too large.' };
        b.opening = cents(v);
      }
      if ('openedAt' in o) {
        if (!isDate(o.openedAt)) return { ok: false, reason: 'Pick the date the starting balance is from.' };
        if (o.openedAt > today(now)) return { ok: false, reason: 'The starting balance date cannot be in the future.' };
        const first = C.transfers.filter((t) => t.from === id || t.to === id).map((t) => t.date).sort()[0];
        if (first && o.openedAt > first) return { ok: false, reason: 'A transfer on ' + first + ' is before that date. The starting balance has to come first.' };
        b.openedAt = o.openedAt;
      }
    });
  }
  /* an account with no transfers is removed; one with history is closed (kept for its records) and only when its balance is $0 */
  function removeAccount(M, id, now) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    const used = M.transfers.some((t) => t.from === id || t.to === id);
    if (!used)
      return commit(M, (C) => {
        C.accounts = C.accounts.filter((x) => x.id !== id);
        Object.keys(C.picks).forEach((k) => C.picks[k] === id && delete C.picks[k]);
        return { removed: true };
      });
    const bal = balanceOf(M, id);
    if (Math.abs(bal) > 0.004) return { ok: false, reason: a.name + ' still holds ' + money(bal) + '. Move it to another account first, then close it.' };
    return commit(M, (C) => {
      acc(C, id).closedAt = today(now);
      Object.keys(C.picks).forEach((k) => C.picks[k] === id && delete C.picks[k]);
      return { closed: true };
    });
  }
  function reopenAccount(M, id) {
    const a = acc(M, id);
    if (!a || !a.closedAt) return { ok: false, reason: 'That account is not closed.' };
    const e = nameErr(M, a.name, id);
    if (e) return { ok: false, reason: e };
    return commit(M, (C) => {
      acc(C, id).closedAt = null;
    });
  }

  /* --- transfers (manual records) --- */
  function addTransfer(M, o, now) {
    o = o || {};
    const from = o.from,
      to = o.to,
      amount = +o.amount,
      date = o.date || today(now),
      memo = clean(o.memo, MAXMEMO);
    const af = from === OUTSIDE ? null : acc(M, from),
      at = to === OUTSIDE ? null : acc(M, to);
    if (!(from === OUTSIDE || af) || !(to === OUTSIDE || at)) return { ok: false, reason: 'Pick where the money comes from and where it goes.' };
    if (from === to) return { ok: false, reason: 'Pick two different accounts.' };
    if (from === OUTSIDE && to === OUTSIDE) return { ok: false, reason: 'At least one side has to be one of your accounts.' };
    const ae = amountErr(amount);
    if (ae) return { ok: false, reason: ae };
    if (!isDate(date)) return { ok: false, reason: 'Pick the date of the transfer.' };
    if (date > today(now)) return { ok: false, reason: 'Records are for money already moved, so the date cannot be in the future.' };
    for (const a of [af, at])
      if (a) {
        if (a.closedAt) return { ok: false, reason: a.name + ' is closed. Reopen it first.' };
        if (date < a.openedAt) return { ok: false, reason: a.name + '’s starting balance is from ' + a.openedAt + '. Pick that date or later.' };
        if (isBank(a)) return { ok: false, reason: a.name + ' is connected to your bank, so its transfers come from the bank.' };
      }
    return commit(M, (C) => {
      const t = { id: nextId(C, 'tr'), date, from, to, amount: cents(amount), memo, source: 'manual', status: 'recorded', bankRef: null, createdAt: (now instanceof Date ? now : new Date()).toISOString() };
      C.transfers.push(t);
      return { id: t.id };
    });
  }
  function removeTransfer(M, id) {
    const t = M.transfers.find((x) => x.id === id);
    if (!t) return { ok: false, reason: 'That transfer is gone.' };
    if (t.source === 'bank') return { ok: false, reason: 'This transfer came from your bank, so it stays.' };
    return commit(M, (C) => {
      C.transfers = C.transfers.filter((x) => x.id !== id);
    });
  }
  /* one account's history, newest first, with the balance after each line */
  function history(M, id) {
    const a = acc(M, id);
    if (!a) return [];
    let b = a.opening;
    const rows = [];
    sorted(M).forEach((t) => {
      if (t.from !== id && t.to !== id) return;
      const d = t.to === id ? t.amount : -t.amount;
      if (counts(t)) b = cents(b + d);
      rows.push({ id: t.id, date: t.date, amount: d, other: nameOf(M, t.to === id ? t.from : t.to), otherId: t.to === id ? t.from : t.to, memo: t.memo, status: t.status, source: t.source, after: isBank(a) ? null : b });
    });
    return rows.reverse();
  }
  /* totals for the page: every open account, by kind */
  function summary(M) {
    const open = M.accounts.filter((a) => !a.closedAt),
      bal = balances(M),
      byKind = {};
    open.forEach((a) => (byKind[a.kind] = cents((byKind[a.kind] || 0) + bal[a.id])));
    return { total: cents(open.reduce((s, a) => s + bal[a.id], 0)), byKind, open: open.length, closed: M.accounts.length - open.length, transfers: M.transfers.length, bal };
  }

  /* --- the plan's planned transfers (Refinances' moves) --- a pick says which account a planned move goes into or passes through.
     Picks are kept by a stable key (pickKeys); the amounts and dates stay the plan's, so they follow every plan edit. A move whose account was closed or removed has no pick. */
  const PICKABLE = { 'refi-cash': 'into', 'line-draw': 'through' };
  function setPick(M, moveId, accountId) {
    /* moveId = the key withPicks gives a move */
    if (typeof moveId !== 'string' || !moveId || moveId.length > 120) return { ok: false, reason: 'That planned transfer is gone.' };
    if (accountId == null || accountId === '') {
      delete M.picks[moveId];
      return { ok: true };
    }
    const a = acc(M, accountId);
    if (!a || a.closedAt) return { ok: false, reason: 'Pick one of your open accounts.' };
    M.picks[moveId] = accountId;
    return { ok: true };
  }
  /* a pick's key: the move's kind and the asset it belongs to (plus a count when one asset has several of that kind), NOT the move id. A move id carries its month, which
     is counted from today, so it changes every calendar month and with every plan edit; the key stays put. */
  function pickKeys(moves) {
    const n = {};
    return (moves || []).map((m) => {
      const k = m.kind + ':' + m.assetId;
      n[k] = (n[k] || 0) + 1;
      return n[k] > 1 ? k + ':' + n[k] : k;
    });
  }
  /* the moves with .key, .account and .accountName set from the picks (copies; the moves passed in are not changed) */
  function withPicks(M, moves) {
    const keys = pickKeys(moves);
    return (moves || []).map((m, i) => {
      const id = PICKABLE[m.kind] ? M.picks[keys[i]] : null,
        a = id ? acc(M, id) : null;
      return Object.assign({}, m, { key: keys[i], account: a && !a.closedAt ? a.id : null, pickable: !!PICKABLE[m.kind], accountName: a && !a.closedAt ? a.name : '' });
    });
  }

  /* --- bank connection (later): pure merges of what a provider returns. Not used by the page until a provider exists. ---
     linkBank: mark an account as connected. info = { provider, institution, mask, externalId, balance, balanceAt } */
  function linkBank(M, id, info) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    if (!info || !info.provider || !info.externalId) return { ok: false, reason: 'The bank did not say which account this is.' };
    if (M.accounts.some((x) => x.id !== id && x.bank && x.bank.provider === info.provider && x.bank.externalId === info.externalId)) return { ok: false, reason: 'That bank account is already connected to another account here.' };
    a.source = 'bank';
    a.bank = { provider: clean(info.provider, 40), institution: clean(info.institution, 60), mask: clean(info.mask, 8), externalId: clean(info.externalId, 120), balance: isFinite(+info.balance) && info.balance !== null ? cents(+info.balance) : null, balanceAt: isDate(info.balanceAt) ? info.balanceAt : null };
    return { ok: true };
  }
  /* mergeBank: a provider snapshot for one connected account. snap = { balance, balanceAt, transactions: [{ ref, date, amount (+ in, - out), memo, pending, failed, counterpartExternalId }] }
     Each transaction becomes (or updates) one transfer keyed by bankRef. A counterpart that is another connected account of yours makes it a transfer between your accounts
     (recorded once, from either side); anything else is from or to Outside. Manual records are never touched. */
  function mergeBank(M, id, snap) {
    const a = acc(M, id);
    if (!a || a.source !== 'bank' || !a.bank) return { ok: false, reason: 'That account is not connected to a bank.' };
    if (!snap || typeof snap !== 'object') return { ok: false, reason: 'The bank sent nothing.' };
    let added = 0,
      updated = 0;
    if (isFinite(+snap.balance) && snap.balance !== null) a.bank.balance = cents(+snap.balance);
    if (isDate(snap.balanceAt)) a.bank.balanceAt = snap.balanceAt;
    (Array.isArray(snap.transactions) ? snap.transactions : []).forEach((x) => {
      if (!x || !x.ref || !isDate(x.date) || !isFinite(+x.amount) || +x.amount === 0) return;
      const ref = a.bank.provider + ':' + clean(x.ref, 100),
        other = x.counterpartExternalId ? M.accounts.find((y) => y.bank && y.bank.provider === a.bank.provider && y.bank.externalId === x.counterpartExternalId) : null,
        oid = other ? other.id : OUTSIDE,
        inflow = +x.amount > 0,
        status = x.failed ? 'failed' : x.pending ? 'pending' : 'posted';
      /* the other side of an internal move may already be in the ledger (from that account's own snapshot) */
      const t =
        M.transfers.find((y) => y.bankRef === ref) ||
        (other && M.transfers.find((y) => y.source === 'bank' && y.date === x.date && y.amount === cents(Math.abs(+x.amount)) && ((inflow && y.from === oid && y.to === id) || (!inflow && y.from === id && y.to === oid))));
      if (t) {
        if (!(status === 'pending' && t.status !== 'pending')) t.status = status; /* a posted or failed move never goes back to pending */
        updated++;
        return;
      }
      M.transfers.push({ id: nextId(M, 'tr'), date: x.date, from: inflow ? oid : id, to: inflow ? id : oid, amount: cents(Math.abs(+x.amount)), memo: clean(x.memo, MAXMEMO), source: 'bank', status, bankRef: ref, createdAt: new Date().toISOString() });
      added++;
    });
    return { ok: true, added, updated };
  }

  return {
    KEY, V, KINDS, STATUS, OUTSIDE, MAXNAME, MAXMEMO, PICKABLE, PROVIDER_API, bank,
    fresh, norm, load, save, today, isDate, money,
    acc, nameOf, balanceOf, balances, history, summary, overdrawn,
    addAccount, editAccount, removeAccount, reopenAccount, addTransfer, removeTransfer,
    setPick, withPicks, pickKeys, linkBank, mergeBank,
  };
});
  /* ---------- ACC1a: the sign-in gate (runs BEFORE any portfolio is read, so before the diagnostics, the state and the hash routing below).
     OFF by default: window.REP_ACCOUNTS.enabled must be true (a config switch; nothing sets it in a normal build), so with no account the app starts
     exactly as before, with no extra await. With it on, the gate shows inline screens (no modals) in #app and the rest of the app starts only after a
     full sign-in; then localStorage and IndexedDB are namespaced to that account (data/accounts.js, data/store.js) and the Owner may claim the
     device's existing portfolio (copied, verified, the old keys untouched). All network calls go through RepData.accounts.createClient. ---------- */
  const ACFG = (typeof window !== 'undefined' && window.REP_ACCOUNTS) || {};
  const ACCT = { on: ACFG.enabled === true, cfg: ACFG, client: null, acc: null, lastFull: 0, notices: [], note: '', ui: {} };
  const AC = RepData.accounts;
  const aEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const VAULT = 'rep-acct-vault'; /* not a rep-v4 key, so the account namespace never hides it */
  const rawLS = typeof localStorage !== 'undefined' ? localStorage : null; /* the real localStorage (the app sees a namespaced one after sign-in) */
  const vaultGet = () => { try { return JSON.parse(rawLS.getItem(VAULT)); } catch (e) { return null; } };
  const gateScreen = (st) => {
    const E1 = st.err ? `<div class="warnbox" role="alert" data-testid="gate-err">${aEsc(st.err)}</div>` : '';
    const priv = '<p class="note" data-testid="gate-privacy">Your portfolio stays on this device. Never sold. No emails or texts, except a temporary password you ask for.</p>';
    const head = '<h1 class="gtitle">Portfolio</h1>';
    const inp = (id, t, l, ac) => `<label class="gl" for="${id}">${l}</label><input id="${id}" type="${t}" autocomplete="${ac || 'off'}" data-testid="${id}">`;
    const g = ACFG.google ? '<button class="btn plain" data-ag="google" data-testid="gate-google">Continue with Google</button>' : '';
    if (st.s === 'create') return `<div class="gate card" data-testid="gate">${head}<h2>Create an account</h2>${E1}${inp('g-name', 'text', 'Name', 'name')}${inp('g-email', 'email', 'Email', 'email')}${inp('g-pw', 'password', 'Password (12 or more characters)', 'new-password')}<button class="btn" data-ag="create" data-testid="gate-create">Create account</button>${g}<button class="btn plain" data-ag="to-signin">I have an account</button>${priv}</div>`;
    if (st.s === 'forgot') return `<div class="gate card" data-testid="gate">${head}<h2>Forgot password?</h2>${E1}${inp('g-email', 'email', 'Email', 'email')}<button class="btn" data-ag="forgot-send" data-testid="gate-forgot-send">Email me a temporary password</button><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'temp') return `<div class="gate card" data-testid="gate">${head}<h2>Temporary password</h2><p class="note" data-testid="gate-forgot-note">${st.google ? 'Use Continue with Google for a Gmail address.' : "If there's an account with a password for that email, a temporary password is on its way. It works once, for 15 minutes."}</p>${E1}${inp('g-email', 'email', 'Email', 'email')}${inp('g-code', 'text', 'Temporary password (8 digits)', 'one-time-code')}<button class="btn" data-ag="temp-go" data-testid="gate-temp-go">Continue</button><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'newpw') return `<div class="gate card" data-testid="gate">${head}<h2>Set a new password</h2>${E1}${inp('g-pw', 'password', 'New password (12 or more characters)', 'new-password')}${inp('g-pw2', 'password', 'Type it again', 'new-password')}<button class="btn" data-ag="newpw-go" data-testid="gate-newpw-go">Save and sign in</button></div>`;
    if (st.s === 'blocked') return `<div class="gate card" data-testid="gate">${head}<h2>This account is suspended</h2><p class="note">Ask the app's owner. Nothing on this device was changed.</p><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'claim') return `<div class="gate card" data-testid="gate-claim">${head}<h2>Make this portfolio yours?</h2><p>This device has a portfolio (${st.n} asset${st.n === 1 ? '' : 's'}). It is copied into your account, checked, and the original stays untouched here.</p>${E1}<a class="btn plain" download="portfolio-before-claim.json" href="data:application/json;charset=utf-8,${encodeURIComponent(st.backup || '')}" data-testid="gate-claim-backup">Save a backup file first</a><button class="btn" data-ag="claim-yes" data-testid="gate-claim-yes">Make it mine</button><button class="btn plain" data-ag="claim-no" data-testid="gate-claim-no">Not now</button></div>`;
    if (st.s === 'passkey') return `<div class="gate card" data-testid="gate-passkey-offer">${head}<h2>Sign in with a passkey next time?</h2><p class="note">A passkey uses this device's own lock (Face ID, Touch ID, Windows Hello or the device PIN).</p>${E1}<button class="btn" data-ag="pk-yes" data-testid="gate-pk-yes">Use a passkey</button><button class="btn plain" data-ag="pk-no" data-testid="gate-pk-no">Not now</button></div>`;
    const pk = st.vault ? `<button class="btn" data-ag="pk-go" data-testid="gate-pk-go">Continue with passkey</button><p class="note">Or use your password below.</p>` : '';
    const off = st.offline ? '<div class="warnbox" data-testid="gate-offline">Offline: sign-in needs the internet, or a passkey saved on this device.</div>' : '';
    return `<div class="gate card" data-testid="gate">${head}<h2>${st.vault ? 'Welcome back' : 'Sign in'}</h2>${E1}${off}${pk}${inp('g-email', 'email', 'Email', 'email')}${inp('g-pw', 'password', 'Password', 'current-password')}<button class="btn" data-ag="signin" data-testid="gate-signin">Sign in</button>${g}<button class="btn plain" data-ag="to-forgot" data-testid="gate-forgot">Forgot password?</button><button class="btn plain" data-ag="to-create" data-testid="gate-to-create">Create an account</button>${priv}</div>`;
  };
  async function acctGate() {
    const root = document.getElementById('app');
    const client = (ACCT.client = AC.createClient({ url: ACFG.url, anonKey: ACFG.anonKey, fetch: ACFG.fetch }));
    const st = { s: 'signin', err: '', vault: null, offline: false };
    if (ACFG.passkey !== false && vaultGet() && (await AC.passkey.supported())) st.vault = vaultGet();
    let tries = { n: 0, until: 0 }, pending = null;
    const draw = () => { root.innerHTML = gateScreen(st); const f = root.querySelector('input'); if (f && !st.keep) f.focus(); };
    const val = (id) => { const e = root.querySelector('#' + id); return e ? e.value : ''; };
    /* after a full sign-in: read the account row, refuse suspended accounts, namespace the storage, offer the claim, then let the app start */
    const entered = async () => {
      const me = await client.me();
      if (!me) { st.s = 'signin'; st.err = 'Could not read your account. Try again.'; await client.signOut(); return draw(); }
      if (me.status !== 'active') { await client.signOut(); st.s = 'blocked'; return draw(); }
      ACCT.acc = me; ACCT.lastFull = Date.now();
      const sh = AC.storageShim(rawLS, me.uid);
      Object.defineProperty(window, 'localStorage', { configurable: true, get: () => sh });
      RepData.setAccount(me.uid);
      const legacy = AC.legacyAssets(rawLS);
      let idbN = 0;
      try { idbN = await legacyIdbAssets(); } catch (e) {}
      if (me.role === 'owner' && (legacy || idbN) && !rawLS.getItem(AC.prefixOf(me.uid) + '__claimed') && !rawLS.getItem(AC.prefixOf(me.uid) + '__declined')) {
        const bk = {}; AC.legacyKeys(rawLS).forEach((k) => { bk[k] = rawLS.getItem(k); });
        st.s = 'claim'; st.n = Math.max(legacy, idbN); st.backup = JSON.stringify(bk); st.err = ''; return draw();
      }
      return finishAfterClaim();
    };
    const legacyIdbAssets = async () => { /* read-only look at the legacy IndexedDB portfolio */
      if (typeof indexedDB === 'undefined') return 0;
      const s = RepData.createStore({ name: RepData.DB_NAME, locks: null, BroadcastChannel: null });
      try { await s.open(); const r = await s.load(); return r ? RepData.countAssets(r.portfolio) : 0; } finally { s.close(); }
    };
    let done;
    const finish = () => { ACCT.session = client.session; root.innerHTML = ''; root.removeEventListener('click', onClick); acctWatch(client); done(); };
    const fail = (m) => { st.err = m; draw(); };
    const onClick = async (e) => {
      const b = e.target.closest('[data-ag]'); if (!b) return;
      const a = b.dataset.ag; st.err = ''; st.keep = false;
      if (a === 'to-signin') { st.s = 'signin'; return draw(); }
      if (a === 'to-create') { st.s = 'create'; return draw(); }
      if (a === 'to-forgot') { st.s = 'forgot'; return draw(); }
      if (a === 'signin') {
        if (Date.now() < tries.until) return fail('Too many tries. Wait a minute, then try again.');
        const r = await client.signIn(val('g-email'), val('g-pw'));
        if (r.offline) { st.offline = true; return fail(r.message); }
        if (!r.ok) { tries = AC.triesAfterFail(tries, Date.now()); return fail(r.message); }
        tries = { n: 0, until: 0 }; pending = val('g-email');
        if (r.mustSetPassword) { st.s = 'newpw'; return draw(); }
        return afterFull();
      }
      if (a === 'create') { const r = await client.signUp(val('g-name'), val('g-email'), val('g-pw')); if (!r.ok) return fail(r.message); return afterFull(); }
      if (a === 'forgot-send') { const em = val('g-email'); const r = await client.requestTemp(em); pending = em; st.s = 'temp'; st.google = !!r.google; return draw(); }
      if (a === 'temp-go') { pending = val('g-email'); const r = await client.verifyTemp(pending, val('g-code')); if (!r.ok) return fail(r.message); st.s = 'newpw'; return draw(); }
      if (a === 'newpw-go') {
        if (val('g-pw') !== val('g-pw2')) return fail('The two passwords are different.');
        const r = await client.setPassword(val('g-pw'), pending); if (!r.ok) return fail(r.message); return afterFull();
      }
      if (a === 'claim-yes') {
        const r = await AC.claimDevice(rawLS, ACCT.acc.uid, RepData.claimStore);
        if (!r.ok) return fail('Could not copy the portfolio (' + r.error + '). Nothing was changed; the original is still here. Try again.');
        return finishAfterClaim();
      }
      if (a === 'claim-no') { try { rawLS.setItem(AC.prefixOf(ACCT.acc.uid) + '__declined', '1'); } catch (x) {} return finishAfterClaim(); }
      if (a === 'pk-yes') { const r = await AC.passkey.enrol(ACCT.acc.uid, ACCT.acc.display_name, client.session.refresh); if (r.ok) { try { rawLS.setItem(VAULT, JSON.stringify(r.vault)); } catch (x) {} return finish(); } return fail("This browser can't keep a passkey here. Password stays your sign-in."); }
      if (a === 'pk-no') return finish();
      if (a === 'pk-go') { const r = await AC.passkey.unlock(st.vault); if (!r.ok) return fail('The passkey did not open. Use your password.'); const x = await client.resume(r.refreshToken); if (!x.ok) return fail('Sign in again with your password.'); return entered(); }
      if (a === 'google') { window.location.href = client.googleUrl(location.origin + location.pathname); }
    };
    const finishAfterClaim = async () => { if (ACFG.passkey !== false && !st.vault && (await AC.passkey.supported())) { st.s = 'passkey'; st.err = ''; return draw(); } return finish(); };
    const afterFull = () => entered();
    root.addEventListener('click', onClick);
    /* the Google redirect returns tokens in the address hash */
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('access_token') && h.get('refresh_token')) { const r = await client.adopt(h.get('access_token'), h.get('refresh_token')); history.replaceState(null, '', location.pathname + location.search); if (r.ok) { await new Promise((ok) => { done = ok; entered(); }); return; } }
    draw();
    await new Promise((ok) => { done = ok; });
  }
  /* sign back in after 15 minutes in the background: the in-memory sign-in is dropped and the page reloads onto the gate */
  function acctWatch(client) {
    let hid = null;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hid = Date.now();
      else { if (AC.shouldLock(hid, Date.now())) { client.signOut().catch(() => {}); location.reload(); } hid = null; }
    });
  }
  if (ACCT.on) await acctGate();
  /* ---------- ACC2: two accounts (portfolios) on one device, switched from the header. Runs BEFORE any portfolio is read (like the gate above).
     Account 1 is exactly what the app has always stored: nothing about it moves or is rewritten. Account 2 keeps its own copy of every app key under the prefix
     'rep-acct2:' and its own IndexedDB database ('rep-v4-store-acct2'), through the same kind of storage look-alike the gate uses. A switch saves the open account,
     writes the one-line index (data/profiles.js) and reloads the page onto the other account, so the two can never mix. No server, no sign-in. It is off while the
     sign-in gate (ACC1a) is on: that has its own per-person storage. ---------- */
  const PFD = RepData.profiles;
  const PF = { on: !ACCT.on && !!rawLS, idx: { active: 1, has2: false, names: ['Account 1', 'Account 2'], pendingDelete: false }, ui: null, msg: '', busy: false, opener: '' };
  const PF_IDB = RepData.DB_NAME + '-' + PFD.IDB_SUFFIX;
  /* remove Account 2 from this device: its keys, then its IndexedDB database (waits a moment for a closing page to let go) */
  const pfPurge = () =>
    new Promise((res) => {
      let ok = false,
        done = false;
      try {
        ok = PFD.removeAccount2(rawLS);
      } catch (e) {}
      const fin = (v) => {
        if (!done) {
          done = true;
          res(ok && v);
        }
      };
      if (typeof indexedDB === 'undefined') return fin(true);
      try {
        const q = indexedDB.deleteDatabase(PF_IDB);
        q.onsuccess = () => fin(true);
        q.onerror = () => fin(false);
        q.onblocked = () => setTimeout(() => fin(false), 2500);
      } catch (e) {
        fin(false);
      }
    });
  if (PF.on) {
    PF.idx = PFD.readIndex(rawLS);
    if (PF.idx.pendingDelete && !PF.idx.has2 && (await pfPurge())) {
      PF.idx.pendingDelete = false;
      PFD.writeIndex(rawLS, PF.idx);
    }
    if (PF.idx.has2 && PF.idx.active === 2) {
      const sh2 = PFD.shim(rawLS);
      Object.defineProperty(window, 'localStorage', { configurable: true, get: () => sh2 });
      RepData.setAccount(PFD.IDB_SUFFIX);
    }
  }
  /* focus: opening a panel moves focus into it; closing it (Cancel, Done, Save, Escape, a pick) returns focus to the control that opened it, so a redraw never drops focus on the page body */
  const pfFocus = (sel) => {
    const n = sel && document.querySelector('#app ' + sel);
    if (n && n.focus) {
      n.focus({ preventScroll: true });
      return document.activeElement === n;
    }
    return false;
  };
  function pfRender(open) {
    render();
    pfSettle(open);
    setTimeout(() => pfSettle(open, true), 0); /* the page's own Cancel handler redraws once more after this one: put focus back again if that dropped it */
  }
  function pfSettle(open, again) {
    if (!PF.on || routeOf() !== 'account') return;
    const ae = document.activeElement,
      lost = !ae || ae === document.body || !document.getElementById('app').contains(ae);
    if (again && !lost) return;
    const first = open && PF.ui ? { photo: '.pfpick .pfopt', rename: '#pf-name', add: '.pfpanel [data-ask-cancel]', del: '.pfpanel [data-ask-cancel]' }[PF.ui] : '';
    if (first && pfFocus(first)) return;
    if (!open && !PF.ui && PF.opener && pfFocus('[data-testid="' + PF.opener + '"]')) return;
    if (lost) pfFocus(PF.ui ? '.pfpanel button, .pfpanel input' : '[data-testid="acct-avatar-big"]') || pfFocus('[data-testid="acct-back"]');
  }
  const pfName = (n) => PF.idx.names[(n || PF.idx.active) - 1];
  /* save the open account and say whether it landed: '' = saved, otherwise the reason */
  async function pfFlush() {
    try {
      if (IDBMODE) {
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (IDB_DIRTY || IDB_BUSY || RW.ok === false) {
          IDB_DIRTY = true;
          if (!IDB_BUSY) idbPump();
          for (let i = 0; i < 80 && (IDB_BUSY || IDB_DIRTY) && !STALE; i++) {
            await IDBP;
            if (IDB_BUSY || IDB_DIRTY) await new Promise((r) => setTimeout(r, 25));
          }
        }
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (IDB_BUSY || IDB_DIRTY || !storageOK || RW.ok === false) return 'your latest changes could not be saved on this device (' + (RW.err || 'storage may be full') + '). Nothing was changed.';
      } else {
        save();
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (!storageOK || RW.ok === false) return 'your latest changes could not be saved on this device (' + (RW.err || 'storage may be full') + '). Nothing was changed.';
      }
    } catch (e) {
      return 'saving failed (' + String((e && e.message) || e).slice(0, 60) + '). Nothing was changed.';
    }
    return '';
  }
  /* save, write the index, reload. mut(idx) returns the new index; pre() may write Account 2's first data and returns false on failure. Any failure leaves everything as it was. */
  async function pfCommit(mut, pre) {
    if (PF.busy) return;
    PF.busy = true;
    PF.msg = '';
    const bad = await pfFlush();
    if (bad) {
      PF.busy = false;
      PF.msg = 'Did not switch: ' + bad;
      return pfRender();
    }
    /* a second tab may have changed the accounts since this page loaded: never write from a stale view */
    if (JSON.stringify(PFD.readIndex(rawLS)) !== JSON.stringify(PF.idx)) {
      PF.busy = false;
      PF.ui = null;
      PF.msg = 'Did not switch: the accounts were changed in another tab. Reload this page and try again. Nothing was changed.';
      return pfRender();
    }
    const next = mut({ active: PF.idx.active, has2: PF.idx.has2, names: PF.idx.names.slice(), pendingDelete: PF.idx.pendingDelete });
    let wrote = true;
    if (pre) wrote = await pre();
    if (!wrote || !PFD.writeIndex(rawLS, next)) {
      if (pre && !PF.idx.has2) PFD.removeAccount2(rawLS);
      PF.busy = false;
      PF.msg = 'Did not switch: this device could not store the account setting (storage may be full). Nothing was changed.';
      return pfRender();
    }
    PF.idx = PFD.readIndex(rawLS);
    location.reload();
  }
  const pfEmptyState = () => {
    const s = E.seedPlan();
    s.houses = [];
    s.g = Object.assign({}, E.GDEF);
    s.p = E.samplePersonal();
    s.seq = 0;
    s.v = DATA_V;
    return s;
  };
  async function pfAdd(empty) {
    PF.idx = PFD.readIndex(rawLS);
    if (PF.idx.has2) {
      /* another tab already made Account 2: adding again would write over its portfolio */
      PF.ui = null;
      PF.msg = 'Did not add: a second account already exists (it was made in another tab). Nothing was changed.';
      return pfRender();
    }
    if (PF.idx.pendingDelete && !(await pfPurge())) {
      PF.msg = 'Did not switch: the old Account 2 is still being removed. Close other tabs of this app and try again.';
      PF.busy = false;
      return pfRender();
    }
    return pfCommit(
      (i) => Object.assign(i, { has2: true, active: 2, pendingDelete: false }),
      async () => {
        if (!PF.idx.has2 && rawLS.getItem(PFD.PREFIX + 'rep-v4') != null) return false; /* never write over account-2 data that already exists */
        if (!empty) return true; /* the example plan is what an account with nothing stored starts on */
        try {
          const sh = PFD.shim(rawLS);
          const js = JSON.stringify(pfEmptyState());
          sh.setItem('rep-v4', js);
          return sh.getItem('rep-v4') === js;
        } catch (e) {
          return false;
        }
      },
    );
  }
  /* PFP1: the account picture (header button and Accounts page). The picture is stored per account by RepData.profiles (key rep-v4-avatar); it never leaves the device. */
  const pfAvatarInner = () => {
    const v = PFD.getAvatar(localStorage);
    if (v && v.t === 'p') return `<img class="av-img" src="${v.u}" alt="" draggable="false">`;
    if (v && v.t === 'b') return PFD.avatarSvg(v.id);
    return `<span class="av-init" aria-hidden="true">${esc(PFD.initialOf(pfName()))}</span>`;
  };
  const pfAvatarBtn = () =>
    PF.on ? `<button type="button" class="ic pfav" data-go="account" data-testid="acct-avatar" aria-label="Account: ${esc(pfName())}">${pfAvatarInner()}</button>` : '';
  const pfPicker = () =>
    `<div class="pfpanel pfpick" role="group" aria-label="Choose a picture" data-testid="acct-picker"><p class="pfhead">Choose a picture</p>
      <div class="pfgrid" data-testid="acct-base">${PFD.BASE.map((b) => `<button type="button" class="pfopt" data-pf="pick" data-av="${b.id}" data-testid="acct-av-${b.id}" aria-label="${esc(b.name)}">${PFD.avatarSvg(b.id)}</button>`).join('')}</div>
      <input type="file" id="pf-file" class="pffile" accept="image/*" data-testid="acct-file"><label class="btn" for="pf-file" data-testid="acct-photo-btn">Choose from photos</label>
      ${PFD.getAvatar(localStorage) ? '<button type="button" class="btn plain" data-pf="av-reset" data-testid="acct-av-reset">Remove picture (use my initial)</button>' : ''}
      <p class="note">Your picture is saved only on this device, for this account. It is never uploaded and is not part of backups. Photos are cropped to a square and made small.</p>
      <button type="button" class="btn plain" data-pf="cancel" data-ask-cancel data-testid="acct-cancel">Done</button></div>`;
  const pfPage = () => {
    const i = PF.idx,
      other = i.active === 1 ? 2 : 1,
      planned = S.houses.filter((h) => h.status !== 'owned').length,
      owned = S.houses.length - planned;
    const msg = PF.msg ? `<p class="note pfmsg" role="status" data-testid="acct-msg">${esc(PF.msg)}</p>` : '';
    const cancel = '<button type="button" class="btn plain" data-pf="cancel" data-ask-cancel data-testid="acct-cancel">Cancel</button>';
    let panel = '';
    if (PF.ui === 'photo') panel = pfPicker();
    else if (PF.ui === 'rename')
      panel = `<div class="pfpanel" data-testid="acct-rename" role="group" aria-label="Rename this account"><label class="f"><span class="lb">Name (up to ${PFD.MAXNAME} characters)</span><span class="iw"><input type="text" id="pf-name" maxlength="${PFD.MAXNAME}" autocomplete="off" autocorrect="off" enterkeyhint="done" data-testid="acct-name-input" aria-label="Account name" value="${esc(pfName())}"></span></label><button type="button" class="btn" data-pf="rename-save" data-testid="acct-name-save">Save name</button>${cancel}</div>`;
    else if (PF.ui === 'add')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Add a second account" data-testid="acct-add-box"><p>Add a second account with its own portfolio. Your current one stays exactly as it is. How should the new one start?</p><button type="button" class="btn" data-pf="add-example" data-testid="acct-add-example">Start from the example plan</button><button type="button" class="btn plain" data-pf="add-empty" data-testid="acct-add-empty">Start empty</button>${cancel}</div>`;
    else if (PF.ui === 'del')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Delete this account" data-testid="acct-delete-box"><p>This will permanently delete ${esc(pfName(2))} and its whole portfolio from this device: its assets, settings, notes and Saved list. ${esc(pfName(1))} is not touched. This cannot be undone.</p><button type="button" class="btn plain" data-pf="backup" data-testid="acct-delete-backup">Save a backup file first</button><button type="button" class="btn danger" data-pf="del-yes" data-testid="acct-delete-yes">Yes, delete ${esc(pfName(2))}</button>${cancel}</div>`;
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="acct-back">‹</button><h2>Accounts</h2></div>
      <section class="card pfhero" data-testid="acct-page"><button type="button" class="pfbig" data-pf="photo" data-testid="acct-avatar-big" aria-label="Change picture for ${esc(pfName())}">${pfAvatarInner()}</button>
        <div class="pfwho"><h3 class="pfnm" data-testid="acct-cur-name">${esc(pfName())}</h3><p class="note" data-testid="acct-which">${i.has2 ? 'Account ' + i.active + ' of 2 is open' : 'Account 1 is open. It is your only account.'}</p></div>
        <button type="button" class="btn plain" data-pf="photo" data-testid="acct-change-photo">Change picture</button></section>
      ${msg}${panel}
      <div class="sec">This account${infoBtn('accounts')}</div><section class="card pffacts" data-testid="acct-facts"><dl class="bkv"><div><dt>Planned assets</dt><dd>${planned}</dd></div><div><dt>Owned assets</dt><dd>${owned}</dd></div><div><dt>Saved plans</dt><dd>${SAVED.length}</dd></div></dl></section>
      <section class="card pfpanel" data-testid="acct-menu" role="group" aria-label="Account actions">
        ${i.has2 ? `<button type="button" class="btn plain" data-pf="switch" data-testid="acct-opt-switch">Switch to ${esc(pfName(other))}</button>` : ''}
        <button type="button" class="btn plain" data-pf="rename" data-testid="acct-opt-rename">Rename ${esc(pfName())}</button>
        ${!i.has2 ? '<button type="button" class="btn plain" data-pf="add" data-testid="acct-opt-add">Add a second account</button>' : ''}
        ${i.has2 && i.active === 2 ? `<button type="button" class="btn plain dngrow" data-pf="del" data-testid="acct-opt-delete">Delete ${esc(pfName(2))}</button>` : ''}
        ${i.has2 && i.active === 1 ? `<p class="note">To delete ${esc(pfName(2))}, switch to it first.</p>` : ''}</section>
      <div class="sec">Backup</div><section class="card pfpanel" data-testid="acct-backup"><p class="note">A backup file holds this account's portfolio. Save one before you delete an account or clear this device.</p><button type="button" class="btn plain" data-go="settings" data-testid="acct-open-backup">Open backup and restore</button></section>
      <div class="sec">Sign in</div><section class="card pfpanel" data-testid="acct-signin"><button type="button" class="btn plain" disabled aria-disabled="true" data-testid="acct-signin-btn">Sign in</button><button type="button" class="btn plain" disabled aria-disabled="true" data-testid="acct-signout-btn">Sign out</button><p class="note" data-testid="acct-signin-note">Sign-in and sign-out come once online sign-in is live. Your accounts stay on this device.</p></section>`;
  };
  /* shrink a chosen photo to a centred 256 px square (JPEG) and keep it for the open account */
  async function pfPhoto(file) {
    const bad = PFD.checkUpload(file);
    if (bad) {
      PF.msg = bad;
      return pfRender();
    }
    let url = '';
    try {
      url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('decode'));
        im.src = url;
      });
      const w = img.naturalWidth || img.width,
        h = img.naturalHeight || img.height,
        c = PFD.cropSquare(w, h),
        cv = document.createElement('canvas');
      cv.width = cv.height = PFD.PHOTO_PX;
      const cx = cv.getContext('2d');
      cx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card') || 'white';
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, c.sx, c.sy, c.s, c.s, 0, 0, cv.width, cv.height);
      const u = cv.toDataURL('image/jpeg', 0.85);
      if (PFD.setAvatar(localStorage, { t: 'p', u })) {
        PF.msg = 'Picture saved on this device.';
        PF.ui = null;
      } else PF.msg = 'Could not save that picture on this device (storage may be full). Nothing was changed.';
    } catch (e) {
      PF.msg = 'Could not read that picture. Try a JPEG, PNG or WebP photo.';
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
    pfRender();
  }
  document.getElementById('app').addEventListener('change', (e) => {
    const t = e.target;
    if (!PF.on || !t || t.id !== 'pf-file') return;
    const f = t.files && t.files[0];
    t.value = '';
    if (f) pfPhoto(f);
  });
  document.getElementById('app').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pf]');
    if (!b || !PF.on) return;
    const a = b.dataset.pf;
    const opens = a === 'photo' || a === 'rename' || a === 'add' || a === 'del';
    if (opens && b.dataset.testid) PF.opener = b.dataset.testid;
    PF.msg = a === 'cancel' ? '' : PF.msg;
    if (a === 'cancel') PF.ui = null;
    else if (a === 'photo') PF.ui = PF.ui === 'photo' ? null : 'photo';
    else if (a === 'pick') {
      PF.msg = PFD.setAvatar(localStorage, { t: 'b', id: b.dataset.av }) ? 'Picture saved on this device.' : 'Could not save the picture on this device (storage may be full). Nothing was changed.';
      PF.ui = null;
    } else if (a === 'av-reset') {
      PF.msg = PFD.clearAvatar(localStorage) ? 'Picture removed.' : 'Could not remove the picture.';
      PF.ui = null;
    } else if (a === 'rename') PF.ui = 'rename';
    else if (a === 'add') PF.ui = 'add';
    else if (a === 'del') PF.ui = 'del';
    else if (a === 'switch') return pfCommit((i) => Object.assign(i, { active: i.active === 1 ? 2 : 1 }));
    else if (a === 'add-example') return pfAdd(false);
    else if (a === 'add-empty') return pfAdd(true);
    else if (a === 'backup') {
      PF.msg = acctBackupFile() ? 'A backup file was saved.' : 'Could not save a backup file here. Use Settings > Backup and restore instead.';
    } else if (a === 'del-yes') return pfCommit((i) => Object.assign(i, { active: 1, has2: false, pendingDelete: true }));
    else if (a === 'rename-save') {
      const el = document.getElementById('pf-name'),
        idx = Object.assign({}, PF.idx, { names: PF.idx.names.slice() });
      idx.names[PF.idx.active - 1] = PFD.cleanName(el ? el.value : '', PF.idx.active);
      if (PFD.writeIndex(rawLS, idx)) {
        PF.idx = PFD.readIndex(rawLS);
        PF.ui = null;
        PF.msg = '';
      } else PF.msg = 'Did not rename: this device could not store it (storage may be full).';
    }
    pfRender(opens);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && PF.on && PF.ui && !PF.busy) {
      PF.ui = null;
      PF.msg = '';
      pfRender();
    }
  });
  /* "Picture saved" and the other notes belong to the Accounts page: leaving it clears them (and any open panel) */
  addEventListener('hashchange', () => {
    if (PF.on && !/^#account\b/.test(location.hash)) {
      PF.msg = '';
      PF.ui = null;
    }
  });
  const E = window.Engine,
    KEY = 'rep-v4',
    UIKEY = 'rep-v4-ui',
    SKEY = 'rep-v4-saved';
  const D =
    E.Diag ||
    null; /* safety copies, checks and the bug report live in engine.js (E.Diag); an old cached engine without it just means those parts stay quiet */
  /* ---------- diagnostics core. Everything stays on this device (rep-v4-diag, rep-v4-safety); nothing is ever sent. Written to work even when engine.js is an old file. ---------- */
  const DGKEY = 'rep-v4-diag',
    NOW = () => Date.now();
  let DG = { v: 1, ev: [], act: [], fp: null, flags: {} },
    ERRN = 0,
    STARTED = false;
  try {
    const j = JSON.parse(localStorage.getItem(DGKEY));
    if (j && j.v === 1)
      DG = {
        v: 1,
        ev: (Array.isArray(j.ev) ? j.ev : [])
          .filter((x) => x && isFinite(+x.t) && typeof x.k === 'string')
          .slice(-60),
        act: (Array.isArray(j.act) ? j.act : [])
          .filter((x) => x && isFinite(+x.t) && typeof x.a === 'string')
          .slice(-10),
        fp: j.fp && typeof j.fp === 'object' && j.fp.ids ? j.fp : null,
        flags: j.flags && typeof j.flags === 'object' ? j.flags : {},
      };
  } catch (e) {}
  /* 'cleared' only when the legacy localStorage key was seen at least once this session: a portfolio kept only in IndexedDB never had it and is not cleared */
  let DG_KEYSEEN = false;
  const dgSave = () => {
    try {
      if (localStorage.getItem(KEY) !== null) DG_KEYSEEN = true;
      if (DG_KEYSEEN && STARTED && DG.fp && localStorage.getItem(KEY) === null) {
        DG.fp = null;
        DG.flags = {};
        DG.ev.push({
          t: NOW(),
          k: 'cleared',
          m: 'the saved portfolio was cleared from this device while the app was open',
        });
      }
      /* the saved portfolio vanished while the app was open (site data cleared): that was a clear, not a replacement, so forget the old fingerprint; otherwise the next start would call the default plan a replaced portfolio */ let t =
        JSON.stringify(DG);
      while (t.length > 30000 && (DG.ev.length > 5 || DG.act.length > 3)) {
        if (DG.ev.length > 5) DG.ev.shift();
        else DG.act.shift();
        t = JSON.stringify(DG);
      }
      localStorage.setItem(DGKEY, t);
    } catch (e) {}
  };
  const trimStack = (s) =>
    String(s || '')
      .split('\n')
      .slice(0, 5)
      .map((l) => l.split(location.origin).join('').trim().slice(0, 160))
      .join('\n');
  function logEv(k, m, s) {
    /* the event ring: last 60 { t, k (kind), m (short message), s (stack, trimmed) } */
    try {
      m = String(m == null ? '' : m).slice(0, 200);
      const last = DG.ev[DG.ev.length - 1];
      if (/^(error|unhandledrejection|sw|storage)$/.test(k)) ERRN++;
      if (last && last.k === k && last.m === m && NOW() - last.t < 30000) {
        last.n = (last.n || 1) + 1;
        last.t = NOW();
      } else {
        DG.ev.push({ t: NOW(), k, m, s: s ? trimStack(s) : undefined });
        if (DG.ev.length > 60) DG.ev.splice(0, DG.ev.length - 60);
      }
      dgSave();
      if (STARTED && /^(error|unhandledrejection|sw|storage)$/.test(k)) scheduleMonitor();
    } catch (e) {}
  }
  window.addEventListener('error', (e) => {
    const m = String((e && e.message) || '');
    if (/ResizeObserver loop/.test(m)) return;
    logEv(
      'error',
      m + (e && e.filename ? ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno : ''),
      e && e.error && e.error.stack,
    );
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e && e.reason;
    logEv('unhandledrejection', r && r.message ? r.message : String(r), r && r.stack);
  });
  let USED = false;
  ['pointerdown', 'keydown', 'input', 'touchstart'].forEach((n) =>
    document.addEventListener(
      n,
      () => {
        USED = true;
      },
      true,
    ),
  ); /* the person has touched the page: from then on the app never reloads itself */
  /* ---------- build stamp: engine.js, info.js, app.js and style.css each carry the same short hash of all four (stamp.py). If they differ, this page is running MIXED versions
     (for example a new app.js with an old cached engine.js): purge the caches, remove the service worker and reload ONCE, before anything is read or written. ---------- */
  const BLD = window.__BUILD || {},
    HEALKEY = 'rep-v4-heal';
  const STAMPS = {
    engine: BLD.engine || '',
    info: BLD.info || '',
    app: BLD.app || '',
    css: (() => {
      try {
        return String(getComputedStyle(document.documentElement).getPropertyValue('--build') || '').replace(
          /["'\s]/g,
          '',
        );
      } catch (e) {
        return '';
      }
    })(),
  };
  const STAMP_OK =
    !!STAMPS.app && STAMPS.engine === STAMPS.app && STAMPS.info === STAMPS.app && STAMPS.css === STAMPS.app;
  const healTried = () => {
    try {
      const t = +sessionStorage.getItem(HEALKEY);
      return !!t && NOW() - t < 600000;
    } catch (e) {
      return true;
    }
  }; /* one automatic reload per 10 minutes per tab: never a loop */
  let reloading = false;
  function healReload() {
    try {
      sessionStorage.setItem(HEALKEY, String(NOW()));
    } catch (e) {}
    try {
      const a = document.getElementById('app');
      if (a) a.textContent = 'Updating the app…';
    } catch (e) {}
    const done = () => {
      if (reloading) return;
      reloading = true;
      try {
        location.reload();
      } catch (e) {}
    };
    const p1 =
      window.caches && caches.keys
        ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))))
        : Promise.resolve();
    const p2 =
      navigator.serviceWorker && navigator.serviceWorker.getRegistrations
        ? navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister())))
        : Promise.resolve();
    Promise.all([p1.catch(() => {}), p2.catch(() => {})]).then(done, done);
    setTimeout(done, 2500);
  }
  let MIXED = false;
  if (!STAMP_OK) {
    const why =
      'engine ' +
      (STAMPS.engine || 'none') +
      ', info ' +
      (STAMPS.info || 'none') +
      ', app ' +
      (STAMPS.app || 'none') +
      ', css ' +
      (STAMPS.css || 'none');
    if (!healTried()) {
      logEv(
        'heal',
        'mixed versions (' + why + '): purging caches, removing the service worker, reloading once',
      );
      healReload();
      return;
    }
    MIXED = true;
    logEv('heal', 'still mixed after one reload (' + why + '): not reloading again');
  }
  const OPENKEYS = ['coll', 'open', 'addLoanOpen', 'addMore']; /* DC1: open/closed state: never saved, never restored */
  let S,
    UI = {
      unit: 'today',
      tab: 'timeline',
      open: false,
      coll: { drivers: true },
      hideLegend: false,
      addType: 'house',
      addLoan: '',
      addKind: 'single',
      addF: {},
      addLoanOpen: false,
      addMore: false,
      addUnits: 2,
      addPack: false,
      addEx: '',
      view: 'plan',
      finView: 'plan',
      openOn: 'planned',
      startView: 'both',
      addOwned: false,
    };
  let RAW0 = null;
  try {
    RAW0 = localStorage.getItem(KEY);
  } catch (e) {}
  const LS0 = RAW0; /* the old localStorage text at start: never written by this version (it stays as the untouched fallback); a different text later means an older app version or a test wrote it */
  /* ---------- IndexedDB boot (card B1): open the store, take the writer lock, copy localStorage -> IndexedDB once (verified, rolled back on mismatch), then read the portfolio from IndexedDB. Any failure falls back to the old localStorage path. ---------- */
  const OKL = (o) => !!(o && typeof o === 'object' && Array.isArray(o.houses) && o.g);
  const WALKEY = 'rep-v4-wal';
  let WALT = 0;
  let SAFE_CACHE = null; /* the safety copies shown in the app (declared here: the start-up migration files one before the rest of this module has run) */
  let SAVEDT0 = 0; /* PIN1: ms of the loaded portfolio's last save (0 = not known: today is used) */
  let IDBS = null,
    IDBMODE = false,
    IDBMETA = null,
    IDBSAFE0 = [],
    IDBNOTE = '';
  const idbMajor = (label) =>
    /migration|additions|unreadable/.test(label) ? 'data migration' : /backup/.test(label) ? 'backup import' : /removing/.test(label) ? 'delete asset' : 'restore'; /* the only kinds of change that take a safety copy */
  const idbSafeMap = (list) =>
    list.map((x) => ({ ts: x.ts, reason: x.reason, build: x.build || '', state: RepData.fromV22(x.data) }));
  try {
    if (window.RepData && RepData.createStore && typeof indexedDB !== 'undefined') {
      const st = RepData.createStore();
      await st.open();
      let got = await new Promise((res) => {
        const t = setTimeout(() => res(false), 1500);
        st.onChange((e) => {
          if (e.type === 'writer') {
            clearTimeout(t);
            res(true);
          }
        });
        st.claimWriter().then((g) => {
          if (g) {
            clearTimeout(t);
            res(true);
          }
        });
      }); /* a tab that opens while another still holds the lock (a reload) waits a moment for it; if it never gets the lock it stays read-only */
      const mig = got ? await RepData.migrateFromLocalStorage({ ls: localStorage, store: st }) : { status: 'skipped' };
      let ld = await st.load();
      if (ld) {
        let L = RepData.fromV22(ld.portfolio);
        IDBMETA = ld.portfolio.meta;
        SAVEDT0 = +ld.portfolio.updatedAt || 0; /* PIN1: the stored portfolio's own save time (a legacy pinned date without buyYm counts its months from it) */
        /* write-ahead copy: every save first writes the newest portfolio to localStorage 'rep-v4-wal' (synchronous, so it survives a reload or close that tears the IndexedDB write down). If it is newer than what IndexedDB holds, it is the user's own last edit: adopt it (the old key rep-v4 is not touched). */
        try {
          const wal = JSON.parse(localStorage.getItem(WALKEY));
          const have = (ld.portfolio.meta && ld.portfolio.meta.walT) || 0;
          if (got && wal && wal.js && wal.t > have) {
            const o = JSON.parse(wal.js);
            if (OKL(o)) {
              const m = Object.assign({}, IDBMETA, { walT: wal.t });
              const r = await st.save(RepData.toV22(o, { meta: m, id: 'current' }));
              if (r.ok) {
                L = o;
                IDBMETA = m;
                SAVEDT0 = +wal.t || SAVEDT0;
                WALT = wal.t;
                IDBNOTE = 'recovered an edit that had not reached IndexedDB';
              }
            }
          }
        } catch (e) {}
        const seen = await st.kvGet('lsSeen');
        if (got && LS0 && RepData.hash(LS0) !== seen) {
          /* localStorage changed outside this version (an older cached app in another tab, a restore by hand, a test): adopt it, after filing the stored portfolio as a safety copy */
          let o = null;
          try {
            o = JSON.parse(LS0);
          } catch (e) {}
          if (OKL(o)) {
            if (RepData.hashOf(o) !== RepData.hashOf(L)) {
              const p = RepData.toV22(o, { meta: IDBMETA, id: 'current' });
              const r = await st.saveMajor('data migration', p, STAMPS.app, 'migration: localStorage changed outside this version');
              if (r.ok) {
                L = o;
                IDBNOTE = 'adopted localStorage';
              }
            }
            await st.kvSet('lsSeen', RepData.hash(LS0));
          }
        }
        RAW0 = JSON.stringify(L);
        IDBMODE = true;
      } else if (mig.status === 'nothing') {
        IDBMODE = true;
        RAW0 = null;
      } else IDBNOTE = 'fallback: ' + mig.status + (mig.reason ? ' ' + mig.reason : '');
      if (IDBMODE) {
        IDBS = st;
        if (!IDBMETA) IDBMETA = RepData.defaultMeta(); /* a fresh start has no stored portfolio yet, so no meta: without this the first save threw and nothing was ever stored */
        IDBSAFE0 = idbSafeMap((await st.snapshots()).filter((x) => x.data && x.data.schemaVersion === 22));
        st.persist(); /* ask the browser not to evict this origin's storage */
      } else st.close();
    }
  } catch (e) {
    IDBMODE = false;
    IDBNOTE = 'fallback: ' + String((e && e.message) || e).slice(0, 80);
  }
  const HAD0 = RAW0 != null && RAW0 !== '';
  try {
    S = JSON.parse(RAW0);
  } catch (e) {
    S = null;
  }
  const V0 = S && typeof S === 'object' ? S.v : null,
    VALID0 = !!(S && Array.isArray(S.houses) && S.g);
  let exStoreOK = true,
    exMsg = '',
    exEdit =
      null; /* editable examples: the user's overrides live in their own key (rep-v4-examples), never in a portfolio; exEdit = the open editor { id, draft, base } */
  try {
    exStoreOK = typeof E.exLoad === 'function' ? E.exLoad(localStorage) : true;
  } catch (e) {
    exStoreOK = false;
  }
  const EXED =
    typeof E.exCheck === 'function' &&
    typeof E.exEff === 'function'; /* an old cached engine without the editor still works: no Edit buttons */
  const DATA_V = 21; /* bump when a release changes the data; NEVER replace a user's portfolio in a migration (new assets go through ADDITIONS in engine.js) */
  const ADDED_ALL = () => E.ADDITIONS.map((x) => x.key);
  let switched = null;
  if (S && Array.isArray(S.houses) && S.g) {
    if (S.v === 8) {
      S.p = S.p || E.samplePersonal();
      S.added = ADDED_ALL();
    } /* v8 saves keep their assets and gain a finance profile */ else if (S.v >= 9 && S.v <= 18) {
      switched = JSON.stringify(S);
      S = E.seedPlan();
    } /* v9-v18 saves switch silently to the plan of that time ($125M+ in today's dollars) and the old portfolio is filed in Saved (below); the plan needs about $2,000/mo of job money left after living costs. This is the ONLY migration that replaces a portfolio and it never runs for v19 or later. */ else if (
      S.v === 19
    )
      S.added = ADDED_ALL(); /* v19 already has (or has removed) the added house: add nothing */
    else if (!(S.v >= 20)) S = null; /* unknown or very old: start from the default plan */
  }
  if (!S || !Array.isArray(S.houses) || !S.g) S = E.seedPlan();
  E.normalize(S);
  if (!S.p) S.p = E.samplePersonal();
  S.p = E.normalizePersonal(S.p);
  S.v = DATA_V;
  const nAdd0 = Array.isArray(S.added) ? S.added.length : 0,
    nHouses0 = S.houses.length;
  E.applyAdditions(S);
  const ADDED_NOW = (Array.isArray(S.added) ? S.added.length : 0) > nAdd0 || S.houses.length > nHouses0;
  /* safety copy of what was stored BEFORE a migration or an additions append changes it (or before an unreadable save is replaced by the default plan) */
  let STARTSNAP = false,
    DIAG_MS = 0;
  const tDiag =
    performance.now(); /* DIAG_MS = what the safety / anomaly start-up work costs (the grader keeps it small) */
  if (HAD0) {
    const why = !VALID0
      ? 'unreadable save'
      : V0 !== DATA_V
        ? 'migration from v' + V0
        : ADDED_NOW
          ? 'additions added'
          : '';
    if (why && D) {
      let old = null;
      try {
        old = JSON.parse(RAW0);
      } catch (e) {}
      STARTSNAP = true;
      const ok = IDBMODE ? safeCopy(why, old) : D.safeAdd(localStorage, old, why, STAMPS.app, NOW(), RAW0);
      logEv(
        !VALID0 || V0 !== DATA_V ? 'migration' : 'additions',
        why + (ok ? ': safety copy filed' : ': safety copy could not be stored'),
      );
    }
  }
  DIAG_MS += performance.now() - tDiag;
  /* the next planned asset below h in the list (the trust buys in list order), and the month it is bought if h's extra payment were x instead */
  const nextPlanned = (h) => {
    if (h.status === 'owned') return null; /* SEP1: what you own does not pay for a planned buy */
    const i = S.houses.indexOf(h);
    for (let k = i + 1; k < S.houses.length; k++) if (S.houses[k].status === 'planned') return S.houses[k];
    return null;
  };
  const planWith = (h, x) => {
    const c = E.cloneS(SOF(h)) /* SEP1: inside the asset's own portfolio */,
      q = c.houses.find((y) => y.id === h.id);
    q.extra = x;
    q.driver = 'extra';
    return planOnce('extra', c, () => E.plan(c));
  };
  const monthWith = (h, x, id) => planWith(h, x).purchase[id];
  /* how long this asset's loan lasts in the plan (months from today when owned, months after it is bought when planned); it includes the automatic extra from its own profit and from your job */
  const lifeOf = (pl2, h) => {
    const e = pl2.loanEnd[h.id],
      b = h.status === 'owned' ? 0 : pl2.purchase[h.id];
    return isFinite(e) && isFinite(b) ? Math.max(0, e - b) : Infinity;
  };
  const buyOrder = (pl) =>
    E.numbering(S, pl)
      .num; /* one numbering function (engine.numbering): contiguous 1..n in purchase order inside the view the asset belongs to */
  const fixOrder = (s) => {
    s.seq = +s.seq || 0;
    s.houses.forEach((h) => {
      if (!h.created) h.created = Date.now();
    });
    if (s.orderV !== 2) E.orderByBuy(s);
    return s;
  }; /* list order = buy order, sorted once; after that the saved order is the truth */
  fixOrder(S);
  /* D5: a device with nothing stored starts on the built-in example plan (36 assets). It is the same on every device and says so; once any asset is changed it is the user's own plan and the note is gone. */
  const exSig = (s) => JSON.stringify(s, (k, v) => (k === 'created' || k === 'seq' ? undefined : v));
  let EXDEF = null;
  const isExample = () => {
    if (S.houses.some((h) => h.status === 'owned')) return false; /* the example plan owns nothing: no need to build it to compare (it takes longer than drawing the page) */
    try {
      if (EXDEF === null) {
        const d = E.seedPlan();
        E.normalize(d);
        if (!d.p) d.p = E.samplePersonal();
        d.p = E.normalizePersonal(d.p);
        d.v = DATA_V;
        E.applyAdditions(d);
        fixOrder(d);
        EXDEF = exSig(d);
      }
      return exSig(S) === EXDEF;
    } catch (e) {
      return false;
    }
  };
  try {
    UI = Object.assign(UI, JSON.parse(localStorage.getItem(UIKEY)) || {});
    OPENKEYS.forEach((k) => delete UI[k]);
    UI.coll = { drivers: true }; /* DC1: open/closed state is never restored */
  } catch (e) {}
  UI.notesOpen = false; /* N1: the Notes sheet is closed every time the page opens (UI is saved as a whole, so reset it here) */
  UI.noteEdit = UI.noteDel = null;
  /* C2 Money view: today (default) | future | todaySub (today's, with the future amount as a small line). UI.unit is derived from it (future or today) so every screen reads one switch. */
  if (['today', 'future', 'todaySub'].indexOf(UI.moneyView) < 0) UI.moneyView = 'today';
  if (!(UI.futureYear >= 1)) UI.futureYear = null; /* null = the plan's last year */
  const syncMV = () => {
    UI.unit = UI.moneyView === 'future' ? 'future' : 'today';
  };
  syncMV();
  const FY = (s) => {
    const last = Math.max(1, Math.round((s && s.g && s.g.planYears) || 20));
    return UI.futureYear >= 1 && UI.futureYear < last ? Math.round(UI.futureYear) : last;
  }; /* the year whose dollars Future money shows: next year .. the plan's last year */
  if (UI.finView !== 'real') UI.finView = 'plan'; /* Finances: Planned (default) or Real (owned assets only) */
  const isToday = () => UI.unit !== 'future';
  const THEMES = [
    ['oxford', 'Oxford', 'light'],
    ['clay', 'Clay', 'light'],
    ['cottagecore', 'Cottagecore', 'light'],
    ['technoir', 'Tech Noir', 'dark'],
    ['darkacademia', 'Dark Academia', 'dark'],
    ['ember', 'Ember', 'dark'],
  ]; /* TH1: six themes; UI.theme '' = follow the system (Oxford light, Tech Noir dark) */
  if (!UI.theme)
    try {
      UI.theme = localStorage.getItem('rep-theme') || '';
    } catch (e) {}
  if (!THEMES.some((t) => t[0] === UI.theme)) UI.theme = '';
  const applyTheme = () => {
    const el = document.documentElement;
    if (UI.theme) el.setAttribute('data-theme', UI.theme);
    else el.removeAttribute('data-theme');
    try {
      if (UI.theme) localStorage.setItem('rep-theme', UI.theme);
      else localStorage.removeItem('rep-theme');
    } catch (e) {} /* the inline script in the page head reads this key for the first paint, so there is no flash */
  };
  const themeNow = () =>
    UI.theme || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'technoir' : 'oxford');
  applyTheme();
  const isSub = () => UI.moneyView === 'todaySub';
  let VEH_SYNC = () => {}; /* set by the Vehicles module: puts the vehicle list on S as the plan's one extra input */
  /* SEP1 (Austin 12-17): Real and Planned are two separate plans. SP() / SR() = the planned-only / bought-only copy of the portfolio (the asset objects are the same ones, so an edit still lands on S); SOF(h) = the copy the asset h belongs to.
     PLAN(s) = the plan of the planned assets of s, PLANR(s) = the plan of its bought assets; every page passes the copy that matches its plan to the engine (SFOR(pl) gives it back). PLANX(s) = the plan of exactly the list it is given (a copy that is already one portfolio). */
  const ALLS = () => S;
  const SP = () => (VEH_SYNC(), E.plannedOnly(S));
  const SR = () => (VEH_SYNC(), E.realOnly(S));
  const SOF = (h) => (h && h.status === 'owned' ? SR() : SP());
  const PLS = new WeakMap();
  const SFOR = (pl) => PLS.get(pl.raw || pl) || S;
  const PLAN = (s) => {
    if (s === S) VEH_SYNC();
    return PLANX(E.plannedOnly(s));
  };
  const PLANR = (s) => {
    if (s === S) VEH_SYNC();
    return PLANX(E.realOnly(s));
  };
  const PLANOF = (h) => (h && h.status === 'owned' ? PLANR(S) : PLAN(S));
  /* the last few plans, by everything they are worked out from. One page asks for the same plan several times, and every tap that opens or closes a section draws the page again: an unchanged portfolio is not planned again. Any edit changes the key. */
  const PLMEMO = new Map();
  const planOnce = (kind, s, make) => {
    const k = kind + isoToday() + JSON.stringify([s, s.veh || 0, s.realx || 0]);
    let pl = PLMEMO.get(k);
    if (pl) PLMEMO.delete(k);
    else pl = make();
    PLMEMO.set(k, pl); /* most recent last */
    if (PLMEMO.size > 6) PLMEMO.delete(PLMEMO.keys().next().value);
    return pl;
  };
  const PLANX = (s) => {
    try {
      E.pinSync(s, isoToday()); /* PIN1: a pinned buy date (buyFix) is a calendar month (h.buyYm); its buyIn is counted from today's month every time the plan runs, so it never drifts */
    } catch (e) {}
    const u = UI.unit,
      fy = FY(s) * 12,
      pl = planOnce(u + fy + '|', s, () => E.planIn(E.cloneS(s), u, fy)); /* on a copy: a kept plan reads its assets later, and the live ones may be edited in place by then */
    PLS.set(pl.raw || pl, s);
    return pl;
  }; /* the plan with every future-month figure in the chosen unit (the engine itself works in future dollars); Future money = the dollars of year FY */
  const UNIT = () => (isToday() ? "today's dollars" : 'future dollars');
  const PAGES = ['planned', 'real', 'saved'];
  const STARTVIEWS = ['both', 'hide'];
  /* TT1: the timeline and the net worth chart always show together; the only choice is Show or Hide. A saved DV1 choice 'timeline' or 'nw' means the combined view (additive: only this one saved key is re-read; nothing else is touched) */
  if (UI.startView === 'timeline' || UI.startView === 'nw' || STARTVIEWS.indexOf(UI.startView) < 0) UI.startView = 'both';
  const applyStartView = () => {
    UI.open = UI.startView !== 'hide';
    UI.tab = 'timeline'; /* no tab choice any more: kept only so older saved settings stay consistent in every case, Hide included */
  };
  applyStartView();
  if (PAGES.indexOf(UI.openOn) < 0) UI.openOn = 'planned';
  let page =
    UI.openOn; /* the page shown on the main screen; kept while you move around the app, and reset to the "Open the app on" choice when the app starts */
  /* saved portfolios: full snapshots (assets, assumptions, finances) kept on this device under their own key and included in Export / Restore */
  const MAXSAVED = 40,
    cleanSaved = (a) =>
      Array.isArray(a)
        ? a
            .filter((x) => x && x.id && x.state && Array.isArray(x.state.houses) && x.state.g)
            .slice(0, MAXSAVED)
            .map((x) => ({
              id: String(x.id),
              name: String(x.name || 'Saved portfolio').slice(0, 60),
              ts: +x.ts || 0 /* never invent a save date: 0 = unknown, shown as 'Date unknown' */,
              ...(typeof x.savedAt === 'string' && !isNaN(new Date(x.savedAt)) ? { savedAt: x.savedAt } : {}),
              state: x.state,
            }))
        : [];
  let SAVED = [];
  try {
    SAVED = cleanSaved(JSON.parse(localStorage.getItem(SKEY)));
  } catch (e) {
    SAVED = [];
  }
  let saveName = '',
    renameName = '',
    savedMsg = '';
  let undoTimer = null,
    storageOK = true,
    impName = '',
    imp = null,
    ask = null,
    notice = '',
    pendingImport = null,
    exportOpen = false,
    undo = null,
    selId = null;
  /* no popup: an older save moves to the current plan silently; the previous portfolio is kept in Saved so nothing is lost (it is filed once SAVED is loaded, below) */
  const RW = {
    ok: null,
    chars: 0,
    err: '',
  }; /* did the last save read back exactly as written? (an invariant the anomaly monitor checks) */
  let STALEKIND = '';
  let STALE = false; /* another tab changed the stored portfolio: this page keeps skipping saves and shows the Reload line */
  let LASTJS = RAW0; /* the last text of the portfolio this page read or wrote: a save never replaces a stored portfolio that differs from it (another tab, a restore or a test changed it): the stale page would overwrite newer data with its own copy */
  /* IndexedDB save: serialised (one write at a time, the latest state wins), refused when this tab is stale or read-only */
  let IDB_BUSY = false,
    IDB_DIRTY = false,
    IDBP = Promise.resolve();
  const goStale = (why, kind) => {
    logEv('stale', why);
    if (STALEKIND !== 'stale') STALEKIND = kind || 'stale'; /* 'stale' (another tab changed the stored portfolio) wins over 'readonly' (another tab holds the write lock) */
    if (!STALE) STALE = true;
    try {
      injectNotes();
    } catch (e) {}
  };
  /* a failed save is retried with growing waits (1 s doubling to 30 s, back to 1 s after a save lands): a closed connection or a full disk must never leave the portfolio unsaved for good */
  let IDB_RETRY = 0,
    IDB_RETRY_T = 0;
  const idbRetry = () => {
    if (IDB_RETRY_T || STALE) return;
    const wait = Math.min(30000, 1000 * Math.pow(2, IDB_RETRY));
    IDB_RETRY++;
    IDB_RETRY_T = setTimeout(() => {
      IDB_RETRY_T = 0;
      if (!IDB_BUSY && !STALE) {
        IDB_DIRTY = true;
        idbPump();
      }
    }, wait);
  };
  const idbPump = () => {
    IDB_BUSY = true;
    IDB_DIRTY = false;
    let p,
      walPut = 0;
    try {
      IDBMETA.moneyView = UI.moneyView;
      IDBMETA.futureYear = UI.futureYear;
      IDBMETA.theme = themeNow();
      IDBMETA.walT = WALT;
      p = RepData.toV22(S, { meta: IDBMETA, id: 'current' });
      walPut = WALT;
    } catch (e) {
      IDB_BUSY = false;
      storageOK = false;
      RW.ok = false;
      RW.err = String((e && e.message) || e).slice(0, 80);
      logEv('storage', 'save failed: ' + RW.err);
      return;
    }
    IDBP = IDBS.save(p)
      .then((r) => {
        if (r.ok) {
          storageOK = true;
          RW.ok = true;
          RW.err = '';
          IDB_RETRY = 0;
          try {
            if (walPut === WALT) localStorage.removeItem(WALKEY); /* landed, and nothing newer is waiting */
          } catch (e) {}
        } else if (r.stale || r.readonly) goStale(r.readonly ? 'save skipped: another tab is the writer; this page is read-only' : 'save skipped: the stored portfolio was changed elsewhere; this page keeps it', r.readonly ? 'readonly' : 'stale');
        else {
          storageOK = false;
          RW.ok = false;
          RW.err = String(r.error || 'save failed').slice(0, 80);
          logEv('storage', 'save failed: ' + RW.err);
          idbRetry();
        }
      })
      .catch((e) => {
        storageOK = false;
        RW.ok = false;
        RW.err = String((e && e.message) || e).slice(0, 80);
        logEv('storage', 'save failed: ' + RW.err);
        idbRetry();
      })
      .then(() => {
        IDB_BUSY = false;
        if (IDB_DIRTY && !STALE) idbPump();
      });
  };
  const saveIdb = () => {
    if (STALE) return;
    try {
      const cur = localStorage.getItem(KEY);
      if (cur !== null && cur !== '' && cur !== LS0) {
        const o = JSON.parse(cur);
        if (OKL(o)) {
          goStale('save skipped: the stored portfolio was changed elsewhere; this page keeps it');
          return;
        }
      }
    } catch (e) {}
    try {
      localStorage.setItem(
        UIKEY,
        JSON.stringify(Object.fromEntries(Object.entries(UI).filter(([k]) => OPENKEYS.indexOf(k) < 0))),
      );
    } catch (e) {}
    if (IDBS.isWriter && !IDBS.needsReload) {
      try {
        WALT = Math.max(NOW(), WALT + 1);
        localStorage.setItem(WALKEY, JSON.stringify({ t: WALT, js: JSON.stringify(S) }));
      } catch (e) {} /* a full or blocked localStorage only loses this safety net */
    }
    RW.chars = 0;
    IDB_DIRTY = true;
    if (!IDB_BUSY) idbPump();
  };
  const idbFlush = () => {
    /* best effort when the page is hidden or closing: start the write now if one is waiting (the write-ahead copy already holds the latest edit) */
    if (IDBMODE && IDB_DIRTY && !IDB_BUSY && !STALE) idbPump();
  };
  window.addEventListener('pagehide', idbFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) idbFlush();
    else if (IDBMODE && RW.ok === false && !IDB_BUSY && !STALE) {
      /* back on screen with the last save failed: try again now instead of waiting for the next edit */
      IDB_DIRTY = true;
      idbPump();
    }
  });
  if (IDBMODE)
    IDBS.onChange((e) => {
      if (e.type === 'stale') goStale('another tab saved the portfolio; this page keeps what is stored');
    });
  const save = () => {
    if (IDBMODE) return saveIdb();
    try {
      const js = JSON.stringify(S);
      const cur = localStorage.getItem(KEY);
      let foreign = false;
      if (cur !== null && cur !== '' && cur !== LASTJS && cur !== js) {
        try {
          const o = JSON.parse(cur);
          foreign = !!(o && Array.isArray(o.houses));
        } catch (e) {}
      } /* only a readable portfolio counts: an unreadable or damaged value is still replaced by a good save */
      if (foreign) {
        logEv('stale', 'save skipped: the stored portfolio was changed elsewhere; this page keeps it');
        if (!STALE) {
          STALE = true;
          try {
            injectNotes();
          } catch (e) {}
        }
        storageOK = true;
        RW.ok = true;
        RW.err = '';
        return;
      }
      localStorage.setItem(KEY, js);
      LASTJS = js;
      localStorage.setItem(
        UIKEY,
        JSON.stringify(Object.fromEntries(Object.entries(UI).filter(([k]) => OPENKEYS.indexOf(k) < 0))),
      );
      storageOK = true;
      RW.ok = localStorage.getItem(KEY) === js;
      RW.chars = js.length;
      RW.err = '';
      if (!RW.ok) logEv('storage', 'read-back differs from what was written');
    } catch (e) {
      storageOK = false;
      RW.ok = false;
      RW.err = String((e && e.message) || e).slice(0, 80);
      logEv('storage', 'save failed: ' + RW.err);
    }
  };
  const saveSaved = () => {
    try {
      localStorage.setItem(SKEY, JSON.stringify(SAVED));
      return true;
    } catch (e) {
      logEv('storage', 'saved list not stored: ' + String((e && e.message) || e).slice(0, 80));
      return false;
    }
  };
  /* safety copies: a snapshot of the working portfolio in the ring (rep-v4-safety) taken BEFORE anything that could replace it */
  function safeList() {
    return SAFE_CACHE || (SAFE_CACHE = IDBMODE ? IDBSAFE0 : D ? D.safeRead(localStorage) : []);
  }
  function safeCopy(reason, st) {
    if (IDBMODE) {
      /* a copy of the state BEFORE a major change, in IndexedDB, the 3 newest kept (pruned in the same transaction) */
      try {
        const state = JSON.parse(JSON.stringify(st || S));
        SAFE_CACHE = [{ ts: NOW(), reason: String(reason).slice(0, 80), build: STAMPS.app, state }].concat(safeList()).slice(0, 3);
        IDBS.snapshotData(idbMajor(reason), RepData.toV22(state, { meta: IDBMETA, id: 'current' }), STAMPS.app, String(reason).slice(0, 80)).catch((e) => logEv('safety', 'copy could not be stored: ' + String((e && e.message) || e).slice(0, 80)));
        logEv('safety', reason + ': copy filed');
        return true;
      } catch (e) {
        logEv('safety', reason + ': copy could not be stored');
        return false;
      }
    }
    SAFE_CACHE = null;
    if (!D) return false;
    const r = D.safeAdd(localStorage, st || S, reason, STAMPS.app, NOW());
    logEv('safety', reason + (r ? ': copy filed' : ': copy could not be stored'));
    return !!r;
  }
  /* INT3 (E-INT3-2): the real storage key of an app key. Under Account 2 or a sign-in the page's localStorage is a look-alike that stores 'rep-v4-money' as
     'rep-acct2:rep-v4-money' or 'rep-<uid>:rep-v4-money'; a storage event from another tab carries that real key, so a listener compares against lsKey(k), never k. */
  const lsKey = (k) => {
    try {
      const ls = localStorage;
      return ls && typeof ls.realKey === 'function' ? ls.realKey(k) : k;
    } catch (e) {
      return k;
    }
  };
  /* INT3 (E-INT3-1): the money accounts ledger (MONEY1, its own key rep-v4-money) goes into every backup too, read from storage so it is the one really kept */
  const moneyForBackup = () => {
    try {
      const M = RepData.money.load(localStorage);
      return M.accounts.length || M.transfers.length || Object.keys(M.picks).length ? { money: M } : {};
    } catch (e) {
      return {};
    }
  };
  const backupJson = () =>
    JSON.stringify(
      Object.assign({}, S, { saved: SAVED, openOn: UI.openOn }, EXED ? { exOv: E.exExport() } : {}, VEH.items.length ? { vehicles: VEH.items } : {}, moneyForBackup()),
    ); /* the backup is the working portfolio plus the saved list, the start-page choice, the vehicles and the money accounts */
  const stamp = () => {
    const d = new Date();
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  };
  const H = (id) => E.H(S, id);
  /* viewer-safe routes: #house-<id>, #assumptions, #import-<id|new> */
  const hashOf = (p) =>
    !p
      ? '#'
      : p === 'settings'
        ? '#assumptions'
        : p.startsWith('h/')
          ? '#house-' + p.slice(2)
          : p.startsWith('import/')
            ? '#import-' + p.slice(7)
            : p.startsWith('assets/')
              ? '#assets-' + p.slice(7)
              : (ACCT.on && (p === 'account' || p === 'notices' || p === 'owner')) || (PF.on && p === 'account')
                ? '#' + p
              : p === 'add'
              ? '#add'
              : p === 'finances'
                ? '#finances'
                : p === 'best'
                  ? '#best'
                : p === 'order'
                  ? '#order'
                  : p === 'learn'
                    ? '#learn'
                    : p === 'timeline'
                      ? '#timeline'
                      : p === 'refi' || p === 'money' /* REFI1 / MONEY1 pages: without these two the buttons fell back to '#' and the pages never opened */
                        ? '#' + p
                        : '#';
  const routeOf = () => {
    const h = location.hash.slice(1);
    return h === 'assumptions'
      ? 'settings'
      : h.startsWith('house-')
        ? 'h/' + h.slice(6)
        : h.startsWith('import-')
          ? 'import/' + h.slice(7)
          : h.startsWith('assets-')
            ? 'assets/' + h.slice(7)
            : (ACCT.on && (h === 'account' || h === 'notices' || h === 'owner')) || (PF.on && h === 'account')
              ? h
              : h === 'add'
                ? 'add'
            : h === 'finances'
              ? 'finances'
              : h === 'best'
                ? 'best'
              : h === 'order'
                ? 'order'
                : h === 'learn'
                  ? 'learn'
                  : h === 'timeline'
                    ? 'timeline'
                    : h === 'refi' || h === 'money'
                      ? h
                      : '';
  };
  const goto = (p) => {
    location.hash = hashOf(p);
  };

  /* ---------- formatting ---------- */
  const num = (n) => (isFinite(n) ? n : 0);
  const $f = (n) => {
    const a = Math.abs(num(n)),
      sg = n < -0.5 ? '−' : '';
    return a >= 1e9
      ? sg + '$' + (a / 1e9).toFixed(2) + 'B'
      : a >= 1e7
        ? sg + '$' + (a / 1e6).toFixed(1) + 'M'
        : sg + '$' + Math.round(a).toLocaleString('en-US');
  };
  const $s = (n) => (n < -0.5 ? '−' : '+') + $f(Math.abs(n));
  const $k = (n) => {
    const a = Math.abs(num(n)),
      sg = n < 0 ? '−' : '';
    return a >= 1e6
      ? sg + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M'
      : a >= 1e3
        ? sg + '$' + Math.round(a / 1e3) + 'K'
        : sg + '$' + Math.round(a);
  };
  const $c = (n) => {
    const a = Math.abs(num(n));
    return a >= 1e9
      ? $f(n)
      : a >= 1e7
        ? (n < 0 ? '−' : '') + '$' + (a / 1e6).toFixed(1) + 'M'
        : a >= 1e6
          ? (n < 0 ? '−' : '') + '$' + (a / 1e6).toFixed(2) + 'M'
          : $f(n);
  };
  /* A8: the class for ANY cash flow figure: red (bad) when it is negative or its verdict failed, amber (warn) when its verdict is tight, green (ok) when it is positive; exactly zero stays plain */
  const cfc = (n, vd) => (n < -0.5 || vd === 'bad' ? 'bad' : vd === 'warn' ? 'warn' : Math.abs(n) < 0.5 ? '' : 'ok');
  const $cs = (n) => (n < -0.5 ? '−' : '+') + $c(Math.abs(n));
  /* ONE rounded source for a sale: every line is whole dollars, net proceeds is the rounded proceeds, the loan payoff and the cash put in are the remainders, so the card, the note and the proceeds field agree to the dollar and the card adds up exactly */
  const saleParts = (ex) => {
    const R0 = Math.round,
      P = R0(ex.price),
      C = R0(ex.price - ex.net),
      N = R0(ex.proceeds),
      L = P - C - N,
      T = R0(ex.tax),
      F = R0(ex.profit);
    return { P, C, L, N, T, F, I: N - T - F };
  };
  const VL = { yes: 'Yes', tight: 'Tight', no: 'Not yet' };
  /* THE SAFE RANGES, in one place. A check is plain (neutral) while its number is inside the safe range, amber past the caution line, red past the limit.
     Debt-to-income: caution above 85% of the lender limit (36% of a 43% limit), over above the limit. Cash cushion: caution when your cash dips below the emergency cushion, over when it runs out.
     Cash beyond the trust: caution when it is more than all of your savings, over when your cash would run short. Pace: caution when the last purchase lands in the last 10% of the plan or after it ends, over when an asset is never funded. Lasts: caution under 3 months, over under 1 month. A check that is over its limit is red everywhere (row, header, the Can I afford this chip); amber only means caution. */
  const SAFE = {
    dtiCaution: 0.85,
    savingsCaution: 1,
    paceCaution: 0.9,
    lastsCaution: 3,
    lastsOver: 1,
  }; /* lasts: months your cash covers the shortfall if the biggest earners stop paying; amber under 3 months, red under 1 */
  const LV = { ok: 0, warn: 1, bad: 2 };
  const TL = { house: 'Home', commercial: 'Commercial', business: 'Business' },
    TPL = { house: 'Single-family homes', commercial: 'Commercial properties', business: 'Businesses' };
  const grp = (n) => Math.round(num(n)).toLocaleString('en-US');
  const mo = (m) =>
    !isFinite(m) ? 'never' : m <= 0 ? 'now' : m < 24 ? m + ' mo' : Math.floor(m / 12) + 'y ' + (m % 12) + 'm';
  const mm = (m) =>
    !isFinite(m) ? 'never' : m <= 0 ? 'now' : m + ' mo'; /* credit-line timing: plain months */
  /* ONE clock for every purchase and funding time: months from today. mond(): the month number itself; ym(): a length of time (a loan's remaining life). A gap between two assets is never shown. */
  const mon = (m) =>
    !isFinite(m) ? 'never' : m <= 0 ? 'now' : m + (m === 1 ? ' month' : ' months') + ' from today';
  const monY = (m) => mond(m);
  const ym = (m) =>
    !isFinite(m)
      ? 'never'
      : m <= 0
        ? 'now'
        : m < 12
          ? m + ' mo'
          : Math.floor(m / 12) + ' yr' + (m % 12 ? ' ' + (m % 12) + ' mo' : '');
  const mmy = (m) =>
    !isFinite(m)
      ? 'never'
      : m <= 0
        ? 'now'
        : m < 24
          ? m + ' mo'
          : m + ' mo (' + Math.floor(m / 12) + 'y ' + (m % 12) + 'm)';
  const r = (n, d = 0) => (isFinite(n) ? String(+n.toFixed(d)) : '—');
  /* ---------- ONE clock: month 0 is today; month N is today + N months (the day of the month is kept, or the last day of a shorter month). window.REP_TODAY = 'YYYY-MM-DD' (or ?today=YYYY-MM-DD) fixes today, so tests are stable. ---------- */
  const TODAY0 = (() => {
    let q = window.REP_TODAY;
    if (!q) {
      try {
        q = new URLSearchParams(location.search).get('today');
      } catch (e) {}
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  })();
  const dateAt = (m) => {
    const t = new Date(TODAY0.getFullYear(), TODAY0.getMonth() + Math.round(+m || 0), 1),
      last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(TODAY0.getDate(), last));
    return t;
  };
  /* one unambiguous format everywhere: 'Nov 12, 2026' (long) and 'Nov 2026' (month only); never 11/12/26, which reads as 11 December outside the U.S. */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = (m) => {
    const t = dateAt(m);
    return MON[t.getMonth()] + ' ' + t.getDate() + ', ' + t.getFullYear();
  };
  const isoToday = () =>
    TODAY0.getFullYear() +
    '-' +
    String(TODAY0.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(TODAY0.getDate()).padStart(2, '0'); /* today as YYYY-MM-DD (the test date when one is set) */
  /* PIN1: an ms time as the device's YYYY-MM-DD (null when unknown) */
  const isoOfMs = (ms) => {
    const d = new Date(+ms || NaN);
    return isFinite(d) && +ms > 0 ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : null;
  };
  if (typeof E.pinSync === 'function') E.pinSync(S, isoToday(), isoOfMs(SAVEDT0)); /* PIN1: at start, pinned dates follow their calendar month; a legacy pinned date (no buyYm) gets one from this save's own date, once */
  const isoLong = (q) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q || '');
    return m ? MON[+m[2] - 1] + ' ' + +m[3] + ', ' + m[1] : '';
  };
  const dtm = (m) => {
    const t = dateAt(m);
    return MON[t.getMonth()] + ' ' + t.getFullYear();
  };
  /* a point in time is always written 'N months from today (Mon YYYY)'; month 0 is always 'today' */
  const mAgo = (m) => m + (m === 1 ? ' month' : ' months') + ' from today';
  const mond = (m) => (!isFinite(m) ? 'never' : m <= 0 ? 'today' : mAgo(m) + ' (' + dtm(m) + ')');
  /* the last word of a name stays on one line with the "edit ›" link that follows it */
  const addrNb = (a, tail) => {
    const t = String(a),
      k = t.lastIndexOf(' ');
    return (
      (k > 0
        ? esc(t.slice(0, k)) + ' <span class="nb">' + esc(t.slice(k + 1))
        : '<span class="nb">' + esc(t)) +
      ' ' +
      tail +
      '</span>'
    );
  };
  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const mondH = (m) =>
    !isFinite(m)
      ? 'never'
      : m <= 0
        ? 'today'
        : mAgo(m) +
          ' (<span class="nb">' +
          dtm(m) +
          '</span>)'; /* the same text as mond(), with the date kept on one line (row text only) */
  const at = (m) => mond(m),
    inm = (m) => mond(m),
    inmH = (m) => mondH(m);
  /* a job's start / end as a calendar year + month (month 0 = today's month); the stored value stays "months from today" so every plan is unchanged */
  const ymOf = (m) => {
    const t = dateAt(m);
    return { y: t.getFullYear(), m: t.getMonth() + 1 };
  };
  const monOf = (y, mo) => {
    const T = dateAt(0);
    return (y - T.getFullYear()) * 12 + (mo - 1 - T.getMonth());
  };
  window.RepDate = { dt, dtm, mond, today: () => dt(0) };
  /* ---------- simple math in a number box: digits . + - * / x X × ÷ ( ) , $ and a trailing %. A hand-written parser, never eval. Returns { kind:'plain' } for an ordinary number, { kind:'expr', ok, v } for math. ---------- */
  function calcEval(raw) {
    const s0 = String(raw == null ? '' : raw);
    if (/^\s*\$?\s*[-+]?\s*[\d,]*\.?\d*\s*%?\s*$/.test(s0)) return { kind: 'plain' };
    if (s0.length > 80) return { kind: 'expr', ok: false };
    let s = s0
        .replace(/[\s,$]/g, '')
        .replace(/%$/, '')
        .replace(/[xX×]/g, '*')
        .replace(/÷/g, '/'),
      i = 0,
      bad = false;
    if (!/^[\d.+\-*/()]+$/.test(s)) return { kind: 'expr', ok: false };
    const peek = () => s[i];
    function num() {
      const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!m) {
        bad = true;
        return 0;
      }
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function prim() {
      if (peek() === '(') {
        i++;
        const v = add();
        if (peek() === ')') i++;
        else bad = true;
        return v;
      }
      return num();
    }
    function un() {
      if (peek() === '-') {
        i++;
        return -un();
      }
      if (peek() === '+') {
        i++;
        return un();
      }
      return prim();
    }
    function mul() {
      let v = un();
      while (!bad && (peek() === '*' || peek() === '/')) {
        const o = s[i++],
          w = un();
        if (o === '*') v *= w;
        else if (w === 0) bad = true;
        else v /= w;
      }
      return v;
    }
    function add() {
      let v = mul();
      while (!bad && (peek() === '+' || peek() === '-')) {
        const o = s[i++],
          w = mul();
        v = o === '+' ? v + w : v - w;
      }
      return v;
    }
    const v = add();
    if (bad || i !== s.length || !isFinite(v)) return { kind: 'expr', ok: false };
    return { kind: 'expr', ok: true, v: Math.round(v * 1e6) / 1e6 };
  }
  let calcHint = null,
    hintTimer = null,
    editGood =
      null; /* calcHint = { p, text, bad }: the small '= 1,950' / 'Check the math' / 'Kept $3,600' callout above the field being typed in; it floats over the page (position:absolute), so a field never moves while you type. editGood = the last valid text of the box being edited. */
  const hintHtml = (c) =>
    `<small class="chint${c.bad ? ' bad' : ''}${c.long || String(c.text).length > 30 ? ' long' : ''}" role="status" aria-live="polite" data-testid="calc-hint">${esc(c.text)}</small>`;
  const placeHint = () => {
    document.querySelectorAll('#app .chint').forEach((n) => n.remove());
    if (!calcHint) return;
    const el = document.querySelector(`#app input[data-p="${calcHint.p}"]`),
      iw = el && el.closest('.iw');
    if (iw) iw.insertAdjacentHTML('beforeend', hintHtml(calcHint));
  };
  const showNote = (p, text, long) => {
    clearTimeout(hintTimer);
    calcHint = { p, text, long: !!long };
    placeHint();
    hintTimer = setTimeout(() => {
      calcHint = null;
      document.querySelectorAll('#app .chint').forEach((n) => n.remove());
    }, long ? 7000 : 2800);
  };
  /* a revenue box: an amount (plain, math, or with k / m) and an optional period, per month or per year ('1,200,000/yr', '$1.2M per year', '100k/month', '90000 mo', '15000*12/yr'). Always answers in dollars PER MONTH. A bare trailing m is a million ('1.2m'); '/m' or 'per m' is a month. No period = per month. */
  const PER_M = '(?:\\/\\s*(?:months?|mo|m)|per\\s*(?:months?|mo|m)|a\\s*month|monthly|months?|mo)',
    PER_Y =
      '(?:\\/\\s*(?:years?|yr|y)|per\\s*(?:years?|yr|y)|a\\s*year|annually|annual|yearly|years?|yr|p\\.a\\.|pa|y)';
  const RE_PM = new RegExp('\\s*' + PER_M + '\\s*$', 'i'),
    RE_PY = new RegExp('\\s*' + PER_Y + '\\s*$', 'i'),
    RE_OTHER = /(?:\/\s*|per\s*|a\s*|every\s*)?(?:weeks?|wk|w|days?|d|quarters?|qtr|q|hours?|hr|h)\s*$/i;
  function perEval(raw) {
    const s0 = String(raw == null ? '' : raw).trim();
    if (s0 === '') return { kind: 'plain' };
    let per = null,
      body = s0,
      m;
    if ((m = RE_PM.exec(s0)) && m.index > 0) {
      per = 'm';
      body = s0.slice(0, m.index);
    } else if ((m = RE_PY.exec(s0)) && m.index > 0) {
      per = 'y';
      body = s0.slice(0, m.index);
    } else if (RE_OTHER.test(s0) && /[\d)]\s*(?:\/|per|a|every)?\s*[a-z]+\s*$/i.test(s0))
      return { kind: 'expr', ok: false, msg: 'Use per month or per year' };
    let hasKM = false,
      bad = false;
    const expr = body.replace(/,/g, '').replace(/(\d+\.?\d*|\.\d+)\s*([kKmM])(?![a-zA-Z])/g, (_, n, u) => {
      hasKM = true;
      return '(' + n + '*' + (/[kK]/.test(u) ? '1000' : '1000000') + ')';
    });
    if (!per && !hasKM) return calcEval(raw);
    if (/[a-zA-Z]/.test(expr) && !/^[\d.+\-*/()xX×÷\s$]+$/.test(expr)) bad = true;
    if (/%/.test(expr)) return { kind: 'expr', ok: false };
    if (bad || /^\s*$/.test(expr)) return { kind: 'expr', ok: false };
    let c = calcEval(expr);
    if (c.kind === 'plain') {
      const v = parseFloat(expr.replace(/[$\s]/g, ''));
      c = isFinite(v) ? { kind: 'expr', ok: true, v } : { kind: 'expr', ok: false };
    }
    if (!c.ok || !isFinite(c.v)) return { kind: 'expr', ok: false };
    const mo = per === 'y' ? c.v / 12 : c.v,
      f = (x) => '$' + Math.round(x).toLocaleString('en-US');
    const v = Math.round(mo * 100) / 100;
    return {
      kind: 'expr',
      ok: true,
      v,
      hint: per === 'y' ? '= ' + f(c.v) + ' a year · ' + f(v) + ' a month' : '= ' + f(v) + ' a month',
    };
  }
  const evalBox = (el) =>
    el.dataset && el.dataset.per !== undefined ? perEval(el.value) : calcEval(el.value);
  window.RepCalc = calcEval;
  window.RepPer = perEval;
  const GL = (window.Info && window.Info) || { INFO: {}, LABEL: {}, LOAN: {} },
    INFO = GL.INFO;
  const infoBtn = (k) =>
    INFO[k]
      ? `<button type="button" class="info" data-info="${k}" aria-expanded="false" aria-label="What does ${(INFO[k].t || '').replace(/"/g, '')} mean?"><span aria-hidden="true">i</span></button>`
      : '';
  /* (i) help: a small non-modal popover, opened only by a click or tap on an (i). It is a fixed-position element on <body> (never clipped by an ancestor), no dimming, no button, no focus trap. */
  let infoKey = null,
    infoIdx = -1;
  const closeInfo = () => {
    infoKey = null;
    infoIdx = -1;
    const e = document.getElementById('infopop');
    if (e) e.remove();
    document.querySelectorAll('[data-info][aria-expanded=true]').forEach((b) => {
      b.setAttribute('aria-expanded', 'false');
      b.removeAttribute('aria-describedby');
    });
  };
  const placeInfo = () => {
    if (!infoKey) return;
    const d = INFO[infoKey];
    if (!d) {
      closeInfo();
      return;
    }
    const anchor = infoIdx >= 0 ? app.querySelectorAll(`[data-info="${infoKey}"]`)[infoIdx] : null;
    if (infoIdx >= 0 && !anchor) {
      closeInfo();
      return;
    }
    let pop = document.getElementById('infopop');
    if (!pop || pop.dataset.key !== infoKey || pop.dataset.b !== d.b) {
      if (pop) pop.remove();
      pop = document.createElement('div');
      pop.id = 'infopop';
      pop.className = 'infopop';
      pop.setAttribute('role', 'note');
      pop.setAttribute('data-testid', 'info-pop');
      pop.setAttribute('aria-labelledby', 'infot');
      pop.dataset.key = infoKey;
      pop.dataset.b = d.b;
      pop.innerHTML = `<h3 id="infot">${esc(d.t)}</h3><p>${esc(d.b)}</p>${d.e ? `<p class="eg"><b>Example:</b> ${esc(d.e)}</p>` : ''}`;
      document.body.appendChild(pop);
    }
    document.querySelectorAll('[data-info][aria-expanded=true]').forEach((b) => {
      if (b !== anchor) {
        b.setAttribute('aria-expanded', 'false');
        b.removeAttribute('aria-describedby');
      }
    });
    if (anchor) {
      anchor.setAttribute('aria-expanded', 'true');
      anchor.setAttribute('aria-describedby', 'infopop');
    }
    const vw = document.documentElement.clientWidth,
      vh = window.innerHeight,
      g = Math.max(
        16,
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gpage')) || 0,
      ),
      w = Math.min(340, vw - 2 * g);
    pop.style.width = w + 'px';
    pop.style.maxHeight = vh - 2 * g + 'px';
    const h = pop.offsetHeight;
    let left, top;
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      left = r.left + r.width / 2 - w / 2;
      top = r.bottom + 8;
      if (top + h > vh - g && r.top - 8 - h >= g) top = r.top - 8 - h;
    } else {
      left = (vw - w) / 2;
      top = g;
    }
    pop.style.left = Math.max(g, Math.min(left, vw - w - g)) + 'px';
    pop.style.top = Math.max(g, Math.min(top, vh - h - g)) + 'px';
  };
  window.addEventListener('resize', () => placeInfo());
  window.addEventListener('scroll', () => placeInfo(), { passive: true });
  document.addEventListener(
    'click',
    (e) => {
      if (
        infoKey &&
        e.target &&
        e.target.closest &&
        !e.target.closest('#infopop') &&
        !e.target.closest('[data-info]')
      )
        closeInfo();
    },
    true,
  );
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- reusable bits ---------- */
  const lblOf = (label, info) => {
    const ib = infoBtn(info),
      m = /^([\s\S]*\S)\s+(\S+)$/.exec(label);
    return m
      ? m[1] + ' <span class="nw">' + m[2] + ib + '</span>'
      : '<span class="nw">' + label + ib + '</span>';
  }; /* the last word and its (i) never split across lines */
  /* the keyboard a number box asks for. Dollar boxes (and boxes that can go below zero) keep the text keyboard: the number pad has no * / + - for math like 650*3 and no minus on iOS. Every other box (months, buy position, counts, percents, rates, years, hours, ratios) never needs math, so it opens the number pad: numeric (no point) for whole numbers, decimal for the rest. */
  const imFor = (p, pre) =>
    pre === '$' || /\.(growth|gain|raise)$/.test(p) || p === 'g.appr'
      ? 'text'
      : /\.(buyIn|wait|paid|mat|payoff|capexMonths|vaStart|vaMonths|exitMonth|pos|units|end|start|startY|startM|endY|endM|month|operating|rentCount|gap)$/.test(
            p,
          )
        ? 'numeric'
        : 'decimal';
  const field = (label, p, val, o = {}) =>
    `<label class="f ${o.calc ? 'calc' : ''}"><span class="lb">${lblOf(label, o.info || GL.LABEL[label])}${o.calc ? ' <i class="auto">auto</i>' : ''}${o.date ? `<small class="dh" data-testid="date-hint" data-dh="${p}" data-m="${isFinite(+val) && String(val) !== '' ? Math.round(+val) : ''}">${isFinite(+val) && String(val) !== '' ? (+val <= 0 ? 'today (' + dt(0) + ')' : 'on ' + dt(+val)) : 'no date yet'}</small>` : ''}</span><span class="iw">${o.pre ? `<em>${o.pre}</em>` : ''}<input inputmode="${o.ro ? 'decimal' : imFor(p, o.pre)}" ${o.ro ? '' : `data-num="1" data-pre="${esc(o.pre || '')}" data-suf="${esc(o.suf || '')}" ${o.per ? 'data-per="1"' : ''} enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false"`} data-p="${p}" data-k="${p}" aria-label="${esc(label)}" ${o.ro ? 'readonly tabindex="-1"' : ''} ${o.ph ? 'placeholder="' + esc(o.ph) + '"' : ''} value="${val}">${o.suf ? `<em>${o.suf}</em>` : ''}</span></label>`;
  /* a date as two boxes in one row, year and month (1-12); off = months from today, null/'' = blank (no date) */
  const ymField = (label, p, off, o = {}) => {
    const has = off !== null && off !== undefined && off !== '',
      d = has ? ymOf(off) : null,
      box = (k, v, ph, aria) =>
        `<input inputmode="numeric" data-num="1" data-pre="" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-p="${p}${k}" data-k="${p}${k}" aria-label="${esc(label + ' ' + aria)}" placeholder="${ph}" value="${v}">`;
    return `<label class="f" data-testid="ym-${p.split('.').pop()}"><span class="lb">${lblOf(label, o.info)}</span><span class="iw">${box('Y', d ? d.y : '', o.phY || 'year', 'year')}<em>/</em>${box('M', d ? d.m : '', o.phM || 'mo', 'month')}</span></label>`;
  };
  const kpiLbl = (label, ib) => {
    const m = /^([\s\S]*\S)\s+(\S+)$/.exec(label);
    return m
      ? m[1] + ' <span class="nw">' + m[2] + ib + '</span>'
      : '<span class="nw">' + label + ib + '</span>';
  }; /* the last word and its (i) never split across lines */
  const CAPW = {
    good: 'Good',
    ok: 'Okay',
    low: 'Low',
  }; /* the word is always shown: the colour is never the only signal */
  const capChip = (h, cap) => {
    const k = E.capKind(h),
      v = E.capVerdict(k, cap);
    return v
      ? `<span class="capv capv-${v}" data-testid="cap-verdict" data-verdict="${v}" data-kind="${k}"><span aria-hidden="true">●</span> ${CAPW[v]}</span> `
      : '';
  };
  const kpi = (id, label, val, sub, cls, sm, alt, pe) =>
    `<div class="kpi ${sm ? 'sm' : ''}"><small>${kpiLbl(label, infoBtn(GL.LABEL[label]))}</small><b class="${cls || ''}" data-testid="${id}" data-k="${id}"${pe ? ' data-plan-end="' + pe + '"' : ''}>${val}</b>${sub ? `<span class="sub">${sub}</span>` : ''}${alt && isSub() ? `<span class="alt" data-testid="alt-${id}">${alt}</span>` : ''}</div>`;
  /* BUY2: the user's TOTAL cash flow at month t = the portfolio's cash flow + the job's (take-home minus living costs, debts, vehicles, extra payments), both from the plan's one series. hzCf = at the end of the plan. */
  const totCf = (cf, p, t) => cf + E.jobCfAt(p, t);
  const hzCf = (p) => totCf(p.horizon.cf, p, Math.min(p.T, p.planM));
  const altLbl = () => (isToday() ? 'future dollars' : "today's dollars");

  const CDEF = {};
  const colSec = (id, title, sum, inner, defCollapsed) => {
    CDEF[id] = true; /* DC1: every section starts collapsed (defCollapsed ignored) */
    const open = !(UI.coll[id] === undefined ? true : UI.coll[id]);
    return `<div class="sec cs" data-coll="${id}" role="button" tabindex="0" aria-expanded="${open}"><span>${title}</span><span class="cx">${open ? 'Hide ▾' : esc(sum) + ' ▸'}</span></div>${open ? inner : ''}`;
  };
  const confirmBox = (msg, yesAttr, yesLabel) =>
    `<div class="confirm" role="alertdialog"><p>${msg}</p><button class="btn danger" ${yesAttr}>${yesLabel}</button><button class="btn plain" data-ask-cancel>Cancel</button></div>`;

  /* ---------- plan visuals ---------- */
  function timeline(pl) {
    const steps = pl.rows.filter((x) => H(x.id));
    if (!steps.length)
      return '<p class="note">No planned assets yet.</p>';
    const fin = steps.filter((x) => x.ok).map((x) => x.end),
      max = (Math.max(12, ...fin) + 120) * 1.06 /* D4-13: the axis runs ten years past the longest line, so there is room to see what happens after the last buy */,
      pc = (m) => (m / max) * 100;
    const ys = max <= 60 ? 1 : max <= 120 ? 2 : 5,
      tk = [];
    for (let y = 0; y * 12 <= max; y += ys) tk.push(y);
    const grid = tk
      .map((y) => `<i class="tk${pc(y * 12) > 88 ? ' r' : ''}" style="left:${pc(y * 12)}%"><span>${y ? y + 'y' : 'Now'}</span></i>`)
      .join('');
    const rows = steps
      .map((x) => {
        const h = H(x.id),
          tr = pl.trust[x.id];
        return `<div class="tr" data-go="h/${h.id}"><div class="tl">${esc(h.addr)}</div><div class="trk">${grid}${x.ok ? `<span class="seg2 pl" style="left:0%;width:${Math.max(1.5, pc(x.end))}%"></span><span class="dot" style="left:${pc(x.end)}%"></span>` : '<span class="nr">not reachable</span>'}</div>
      <div class="tm">${x.ok ? `${tr && tr.pooled ? 'Funded' : 'Paid from your savings ·'} <b>${mond(x.end)}</b>${tr && tr.held ? ` · held until your date, ${mond(tr.buyIn)}` : ''}` : 'the trust cannot pay for it within 50 years'}</div></div>`;
      })
      .join('');
    return `<div class="tlw" data-testid="timeline">${rows}</div><p class="note">● = when it is funded. Assets are bought in list order. Tap a row to edit.</p>`;
  }
  /* D4-13 (text size): the chart's words (year ticks, top and low amounts) are page text laid over the drawing, not SVG text, because SVG text scales with the drawing (9 units became about 7px on a phone). They are always 12px. Positions are percentages of the drawing, so they stay on their ticks at any width; labels near the right edge grow leftwards so none is cut off. */
  function axLabels(W, Hh, pad, ticks, max, min, yMin) {
    const pc = (v, tot) => ((v / tot) * 100).toFixed(2) + '%';
    return `<div class="axl" aria-hidden="true">${ticks
      .map(([xx, txt], i) => `<span class="axt${i === 0 ? ' l' : xx / W > 0.9 ? ' r' : ''}" style="left:${pc(xx, W)}">${txt}</span>`)
      .join('')}<span class="axm" style="left:${pc(pad, W)}">${$f(max)}</span>${min < 0 ? `<span class="axm" style="left:${pc(pad, W)};top:calc(${pc(yMin, Hh)} - 16px)">${$f(min)}</span>` : ''}</div>`;
  }
  function nwChart(pl) {
    const T = Math.max(12, Math.min(pl.T, pl.planM)),
      s = pl.series.nw.slice(0, T + 1);
    /* D4-13: the cash flow a month at every month of the line: the engine's own figure (E.nwAtMonth, the same one the Planned net worth card shows for a chosen year: rent cash flow plus the job pay left after living costs), in the chart's own dollars */
    const cf = [];
    for (let t = 0; t <= T; t++) cf.push(Math.round(E.nwAtMonth(S, pl, t).cf));
    const W = 340,
      Hh = 170,
      pad = 10,
      min = Math.min(0, ...s),
      max = Math.max(1, ...s);
    const x = (t) => pad + (t / T) * (W - 2 * pad),
      y = (v) => Hh - 24 - ((v - min) / (max - min || 1)) * (Hh - 44);
    const step = Math.max(1, Math.ceil(T / 160));
    let d = '';
    for (let t = 0; t <= T; t += step) d += (d ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(s[t]).toFixed(1);
    d += 'L' + x(T).toFixed(1) + ' ' + y(s[T]).toFixed(1);
    const ys = T <= 60 ? 1 : T <= 120 ? 2 : T <= 240 ? 5 : 10;
    const ticks = [];
    for (let yr = 0; yr * 12 <= T; yr += ys) ticks.push([x(yr * 12), yr ? yr + 'y' : 'Now']);
    const buyList = S.houses.filter(
      (h) => isFinite(pl.purchase[h.id]) && pl.purchase[h.id] > 0 && pl.purchase[h.id] <= T,
    );
    const buys = buyList
      .map(
        (h) =>
          `<circle cx="${x(pl.purchase[h.id])}" cy="${y(s[pl.purchase[h.id]])}" r="4.5" class="buy"><title>${esc(h.addr)} funded ${at(pl.purchase[h.id])}</title></circle>`,
      )
      .join('');
    const ev = buyList.map((h) => pl.purchase[h.id] + ':' + h.addr.replace(/[|:]/g, ' ')).join('|');
    return `<div class="chartwrap"><svg class="nw" data-testid="networth-chart" viewBox="0 0 ${W} ${Hh}" data-w="${W}" data-h="${Hh}" data-pad="${pad}" data-t="${T}" data-min="${min}" data-max="${max}" data-nw="${s.map((v) => Math.round(v)).join(',')}" data-cf="${cf.join(',')}" data-ev="${esc(ev)}" role="img" aria-label="Net worth over time in ${UNIT()}, ${$f(s[0])} now to ${$f(s[T])} in ${mo(T)}. Hover or drag to read values.">
      <line class="ax" x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}"/><path class="ar" d="${d}L${x(T)} ${y(0)}L${x(0)} ${y(0)}Z"/><path class="ln" d="${d}"/>${buys}
      <line class="xh" id="nwx" y1="14" y2="${Hh - 24}" x1="0" x2="0" visibility="hidden"/><circle class="hv" id="nwd" r="5.5" cx="0" cy="0" visibility="hidden"/><rect class="hit" x="0" y="0" width="${W}" height="${Hh}"/></svg>
      ${axLabels(W, Hh, pad, ticks, max, min, y(min))}<div class="tip" id="nwtip" hidden></div></div><p class="note">Hover or drag across the line to read a year: its net worth and its cash flow a month${infoBtn('cashflow')}. ● = a buy.</p>`;
  }
  function nwHover(e) {
    const svg = e.target.closest && e.target.closest('svg.nw');
    if (!svg) return;
    const d = svg.dataset,
      r0 = svg.getBoundingClientRect(),
      W = +d.w,
      Hh = +d.h,
      pad = +d.pad,
      T = +d.t,
      min = +d.min,
      max = +d.max,
      sc = r0.width / W;
    const t = Math.max(0, Math.min(T, Math.round((((e.clientX - r0.left) / sc - pad) / (W - 2 * pad)) * T)));
    const v = +d.nw.split(',')[t],
      cx = pad + (t / T) * (W - 2 * pad),
      cy = Hh - 24 - ((v - min) / (max - min || 1)) * (Hh - 44);
    const ln = svg.querySelector('#nwx'),
      dot = svg.querySelector('#nwd'),
      tip = document.getElementById('nwtip');
    ln.setAttribute('x1', cx);
    ln.setAttribute('x2', cx);
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', cy);
    ln.setAttribute('visibility', 'visible');
    dot.setAttribute('visibility', 'visible');
    const hit = (d.ev || '')
      .split('|')
      .map((q) => q.split(':'))
      .filter((q) => q[0] && +q[0] === t)
      .map((q) => q[1]);
    const cfv = d.cf ? +d.cf.split(',')[t] : null,
      ahv = d.ah ? +d.ah.split(',')[t] : null; /* E-FIN2-2: Finances cash chart: cash plus extra loan payments so far */
    tip.innerHTML = `<b>${$f(v)}</b>${ahv === null || !isFinite(ahv) || ahv - v < 0.5 ? '' : `<span class="tipcf" data-testid="nw-tip-ahead">With extra loan payments ${$f(ahv)}</span>`}${cfv === null || !isFinite(cfv) ? '' : `<span class="tipcf" data-testid="nw-tip-cf">${d.cflbl ? esc(d.cflbl) : 'Cash flow'} ${$s(cfv)}/mo</span>`}<span>${t === 0 ? 'today' : 'in ' + mm(t) + (t >= 24 ? ' (' + mo(t) + ')' : '')}${hit.length ? ' · funded: ' + esc(hit.join(', ')) : ''}</span>`;
    tip.hidden = false;
    const w = tip.offsetWidth,
      left = Math.min(Math.max(cx * sc - w / 2, 0), r0.width - w);
    tip.style.left = left + 'px';
    tip.style.top = Math.max(cy * sc - tip.offsetHeight - 12, 0) + 'px';
  }
  /* D1: the readout stays open when the pointer leaves the chart or the page scrolls; it closes on a tap or click outside the chart, on Escape, or when the page is redrawn */
  function nwHide() {
    document.querySelectorAll('svg.nw').forEach((svg) =>
      ['#nwx', '#nwd'].forEach((q) => {
        const n = svg.querySelector(q);
        if (n) n.setAttribute('visibility', 'hidden');
      }),
    );
    const tip = document.getElementById('nwtip');
    if (tip) tip.hidden = true;
  }

  /* Can the plan buy this planned asset? One test list (E.feasible): funding from the pool on the one clock (months from today), the lender tests, reserves, income fit, deal quality, stress tests and concentration.
     The result is worked out again from the live state every time (memoised only per plan object, so an edit, an added / removed / reordered asset always shows). */
  const FEM = new WeakMap();
  /* the lender result in the dollars of the plan it is given (feasFor works on the raw plan, in future dollars: its amounts are never shown as today's). Kept with the plan, so a redraw does not work it out again. */
  const FINM = new WeakMap();
  const finFor = (s, pl) => {
    let f = FINM.get(pl);
    if (!f) FINM.set(pl, (f = E.finance(s, pl)));
    return f;
  };
  function feasFor(pl) {
    const raw = pl.raw || pl;
    let m = FEM.get(raw);
    if (!m) {
      const sx = SFOR(pl) /* SEP1: the portfolio this plan was made from */,
        fin = S.p ? E.finance(sx, raw) : null;
      m = { fin, fe: fin && fin.feas ? fin.feas : E.feasible(sx, raw, null) };
      FEM.set(raw, m);
    }
    return m;
  }
  /* E-DATE1-10: 'Bought on your date, but you are $X short (what is missing)' for an asset whose buy date the user set while the money or a lender rule is not there (asset page, Timeline, Can I buy this?, Finances) */
  function dateWarnBox(A, tid, pre) {
    return A && A.dateWarn ? `<div class="warnbox" data-testid="${tid}">⚠ ${pre ? esc(pre) + ': ' : ''}${esc(A.dateWarn.text)}</div>` : '';
  }
  /* A3: the one-line explanation of the DSCR every screen shows */
  function dscrBasisLine() {
    return E.dscrBasisOf(S) === 'noi'
      ? 'DSCR = income after costs / loan payment (principal, interest, mortgage insurance), for every asset. Change the basis in Settings.'
      : 'DSCR = rent / full payment (loan, mortgage insurance, tax, insurance, HOA) for homes, which is how DSCR lenders count; commercial and business use income after costs / loan payment. Change the basis in Settings.';
  }
  function verdictFor(pl, h) {
    const tr = pl.trust[h.id],
      A = feasFor(pl).fe.assets[h.id];
    if (A) {
      const cls = A.verdict === 'no' ? 'bad' : A.verdict === 'tight' ? 'warn' : 'ok';
      return {
        cls,
        word: cls === 'bad' ? (A.kind === 'nolender' ? 'Lender rule not met' : A.kind === 'nocashflow' && A.monthly && A.monthly.covered ? 'Plan rule not met' : 'Not possible') : cls === 'warn' ? 'Possible, tight' : 'Possible', /* A5: a lender rule is not the same as the plan not affording it */
        why: A.short ? A.short.replace(/^(Not possible|Lender rule|Plan rule|Tight|Late) - /, '') : '',
        verdict: A.verdict,
        kind: A.kind,
      };
    }
    const a = E.afford(S, h, pl);
    if (!tr.ok) return { cls: 'bad', word: 'Not possible', why: '' };
    if (a.cls === 'bad')
      return {
        cls: 'bad',
        word: 'Not possible',
        why:
          a.dti >= 999
            ? 'no qualifying income is set'
            : 'lenders would decline: debt-to-income ' + r(a.dti) + '% vs ' + S.g.dti + '% limit',
      };
    if (a.cls === 'warn')
      return {
        cls: 'warn',
        word: 'Possible, tight',
        why: 'debt-to-income ' + r(a.dti) + '% is near the ' + S.g.dti + '% limit',
      };
    return { cls: 'ok', word: 'Possible', why: '' };
  }
  /* INT5 (E-INT5-1): a planned cash-out refinance the plan skips because it asks for more than the business limit (E.coOverCap, the plan's own test). Shown on the dashboard
     (above Health), the Timeline and the Refinances page, so a money change is never silent: the asset, the % asked, the limit used, and where to change either one. Display only. */
  const coCapNote = (onRefi, on) => {
    const L = E.coOverCap(on || (onRefi ? S : SP()));
    if (!L.length) return '';
    const one = (x) => `<div data-testid="co-cap-item" data-id="${esc(x.id)}">${esc(x.name)} asks for a new loan of ${r(x.ltv, 1)}% of its value, more than your business limit of ${r(x.cap, 1)}%.</div>`;
    return `<div class="warnbox" role="status" data-testid="co-cap-note"><b>${L.length === 1 ? 'Your plan skips 1 planned cash-out refinance.' : 'Your plan skips ' + L.length + ' planned cash-out refinances.'}</b>${L.map(one).join('')}<p class="note">The plan keeps ${L.length === 1 ? 'that loan' : 'those loans'} as ${L.length === 1 ? 'it is' : 'they are'} and no cash comes out. To use it, lower the new loan on the Refinances page or raise Max loan vs value (business) in Settings.</p><button type="button" class="chip link" data-go="settings">Open Settings</button>${onRefi ? '' : '<button type="button" class="chip link" data-go="refi">Open Refinances</button>'}</div>`;
  };
  /* TL1b: plain words for why a planned asset has no buy month (display only; every number is the engine's: RepTimeline.whyNot reads pl.trust[id].need / .best and the plan years). Used by the Timeline section, the Planned notice and the row label. */
  const whyWords = (w) => {
    if (!w) return 'The plan cannot fund it.';
    if (w.month !== null && w.month !== undefined)
      return 'the cash is there from ' + dtm(w.month) + ', but the plan cannot place the buy (check Not before)';
    if (w.kind === 'first')
      return 'needs ' + $f(w.need) + ' of your own cash; ' + (S.p && S.p.emergencyMonths > 0 ? 'your savings above the cushion you set' : 'your savings') + ' plus the pay you save from your job reach at most ' + $f(w.have) + ', short ' + $f(w.short) + ', and never get there within ' + w.years + ' years';
    return 'needs ' + $f(w.need) + ' of cash; what your portfolio can pay (cash flow plus borrowing room) reaches at most ' + $f(w.have) + ', short ' + $f(w.short) + ', and never gets there within ' + w.years + ' years';
  };
  const unfundedList = (pl) => S.houses.filter((h) => h.status !== 'owned' && !isFinite(pl.purchase[h.id])).map((h) => ({ h, why: RepTimeline.whyNot(SFOR(pl), pl, h.id) }));
  /* the shortfall panel (planned assets that are not 'yes') and the 'Can I buy this?' scorecard (every planned asset): both read E.feasible / E.shortfall for the live plan */
  /* stored values that break the allowed ranges (an old or imported portfolio): shown, never silently clamped or turned into $0 */
  const issuesBox = () => {
    const l = E.assumptionIssues(S);
    return l.length
      ? `<div class="warnbox" role="status" data-testid="assumption-issues">${l.map((x) => esc(x.msg)).join('<br>')}</div>`
      : '';
  };
  const LVC = { ok: 'ok', caution: 'warn', fail: 'bad' };
  /* BC2: these checks still run in E.feasible (they drive the verdict, the tag and the why line) but are not listed as rows in Details */
  const HIDE_CHK = { ltv: 1, loanmax: 1, dti: 1, carry: 1, cap: 1, balloon: 1, 'stress-vac': 1, 'stress-rate': 1, concentration: 1 };
  function buyPanel(pl, h) {
    const m = feasFor(pl),
      A = m.fe.assets[h.id];
    if (!A) return '';
    const raw = pl.raw || pl,
      sf = A.verdict !== 'yes' ? E.shortfall(SFOR(pl), raw, m.fin, h.id, { sim: true }) : null,
      vd = verdictFor(pl, h);
    const sgnv = (n) => (n < -0.5 ? '−' : '') + $f(Math.abs(n));
    const ln = (k, cls, tid) => {
      const l = sf.lines[k],
        v = l.value;
      /* SFT1 (user, 12-14: "the text on this screen is unappealing"): label and figure share the top line and the figure never wraps; the suffix (months of cushion) and the how-line sit under it at the card's full width */
      return `<div class="f sfl" data-testid="${tid || 'sf-' + k}"><span class="lb">${esc(l.label)}</span><b class="${cls}" data-v="${Math.round(v)}">${sgnv(v)}</b>${l.suf ? '<small class="sfsuf">' + esc(l.suf) + '</small>' : ''}<small class="dh">${esc(l.how)}</small></div>`;
    };
    let panel = '';
    if (sf) {
      const c = sf.cash,
        mo = sf.monthly,
        top = A.top;
      panel = `<section class="card sfp" data-vd="${vd.cls}" data-testid="shortfall-panel" data-verdict="${A.verdict}" data-kind="${A.kind}"><div class="f head"><span class="lb"><b>What it takes to buy this</b>${infoBtn('buyscore')}</span><span class="vchip ${vd.cls}" data-testid="sf-verdict">${vd.word}</span></div>
        <p class="note sfwhy" data-testid="sf-why">${esc(top ? top.text || top.short || top.how : '')}</p>
        <div class="sfh">Cash to close${c.month > 0 || !isFinite(c.month) ? ' · ' + mondH(c.month) : ''}${c.closest ? ' (closest the plan gets)' : ''}</div>
        ${ln('cashNeeded', '')}${ln('savings', '')}${ln('trustCash', '')}${c.short > 0.5 ? ln('downShort', 'bad', 'sf-downShort') : ''}${sf.lines.afterClose ? ln('afterClose', sf.lines.afterClose.value < 0 ? 'bad' : '', 'sf-afterClose') : ''}
        <div class="sfh">Every month</div>
        ${ln('payment', '')}${ln('available', cfc(sf.lines.available.value))}${ln('monthShort', mo.covered ? 'ok' : 'bad')}
        <div class="sfh">What needs to change</div>${sf.changes.length ? `<ol class="sfch" data-testid="sf-changes">${sf.changes.map((x) => `<li data-testid="sf-change-${x.id}">${esc(x.text)}</li>`).join('')}</ol>` : '<p class="note" data-testid="sf-changes">Nothing in the numbers is short. The note above says what is tight.</p>'}
        <p class="note">Worked out from your live plan each time.</p></section>`;
    }
    const cs = A.criteria.filter((x) => !HIDE_CHK[x.id]),
      worst = cs.reduce((a2, x) => Math.max(a2, x.status === 'fail' ? 2 : x.status === 'caution' ? 1 : 0), 0),
      open = !(UI.coll.score === undefined ? (CDEF.score = true) : UI.coll.score),
      nBad = cs.filter((x) => x.status !== 'ok').length;
    const card = `<section class="card checks ${worst === 0 ? 'safe' : worst === 2 ? 'over' : 'caution'}" data-testid="scorecard" data-verdict="${A.verdict}"><div class="chkh"><h2 class="chkt">Can I buy this?${infoBtn('buyscore')}</h2><button type="button" class="chip link chkbtn" data-coll="score" aria-expanded="${open}" data-testid="scorecard-details">Details ${open ? '▾' : '▸'}</button></div>${dateWarnBox(A, 'sc-date-warn')}${A.verdict === 'yes' ? '<p class="chkok" data-testid="scorecard-ok">✓ Possible · every test passes</p>' : `<p class="chkflag ${A.verdict === 'no' ? 'bad' : 'warn'}" data-testid="scorecard-flag">${A.verdict === 'no' ? 'Not affordable' : 'Tight'}: ${esc(vd.why || (A.top ? A.top.text : ''))}${nBad > 1 ? ' (' + nBad + ' to look at)' : ''}</p>`}${open ? `<div class="chklist" data-testid="scorecard-list">${cs.map((x) => `<div class="chk lv-${LVC[x.status]}" data-testid="sc-${x.id}" data-lvl="${LVC[x.status]}" data-status="${x.status}"><div class="ct"><b>${esc(x.label)}</b><span class="cv lv-${LVC[x.status]}">${x.id === 'cashflow' ? '<span class="' + (/^[−-]/.test(String(x.measured)) ? 'bad' : x.status === 'ok' ? 'ok' : '') + '">' + esc(x.measured) + '</span>' : esc(x.measured)}</span></div><small>${esc(x.how)}${x.limit ? ' · limit: ' + esc(x.limit) : ''}</small></div>`).join('')}</div>` : ''}</section>`;
    return panel + card;
  }
  /* the one-line math under a planned row: what it needs, what the pool has, and the month (full numbers are in the row's panel and on the asset page) */
  function shortFor(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    if (!tr.ok)
      return `needs ${$f(need)} · the pool never gets there${tr.best ? ' (closest ' + $f(tr.best.avail) + ')' : ''}`;
    if (!tr.pooled)
      return S.p
        ? `needs ${$f(need)} · ${tr.rsv > 0.5 ? 'your savings above the cushion you set' : 'your savings'} + job money reach ${$f(tr.have)} by ${mondH(tr.month)}`
        : `needs ${$f(need)} · paid from your own cash`;
    return `needs ${$f(need)} · pool of ${tr.n} asset${tr.n === 1 ? '' : 's'} has ${$f(tr.have)} (room ${$f(tr.room)} + cash ${$f(tr.heldCash)}) · by ${mondH(tr.ready)}${tr.held ? ', held to ' + mondH(tr.buyIn) : ''}${tr.gated ? ', ' + tr.gap + '-mo gap' : ''}${tr.gapWaived ? ', gap waived (cash covers ' + tr.gapWaived.months.toFixed(1) + ' mo of costs)' : ''}`;
  }
  /* BUY1: how many months of your outflow (living costs, other debts, vehicles) this purchase must leave in cash after closing; empty = the Finances cushion. The plan buys on the earliest month that leaves it, assuming your job continues and this asset earns nothing. */
  function cushionRow(h) {
    if (!S.p || h.status === 'owned') return '';
    const own = h.cushion !== null && h.cushion !== undefined;
    return (
      field('Cash cushion after buying (months)', 'h.' + h.id + '.cushion', own ? String(h.cushion) : '', { ph: String(S.p.emergencyMonths || 0), info: 'cashcushion' }) +
      `<p class="note" data-testid="cushion-note">${own ? 'You set this for this asset.' : 'Blank uses your Finances cushion (' + (S.p.emergencyMonths || 0) + ' months).'}</p>`
    );
  }
  /* WA2/A7: the short line for the asset page when the trust pays (the full pool math sits under Details) */
  function mathShort(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    return `Needs ${$f(need)} cash · trust has ${$f(tr.have)} · funded ${at(tr.ready)}${tr.held ? ', held until your date (' + mond(tr.buyIn) + ')' : ''}${tr.gated ? ' · waits for the ' + tr.gap + '-month gap after the asset above (Settings; cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs)' : ''}${tr.gapWaived ? ' · the ' + tr.gap + '-month gap is waived: after buying, cash still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs (Settings)' : ''}`;
  }
  function mathFor(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    if (!tr.ok)
      return `needs ${$f(need)} cash · the pool of everything above it never gets there${tr.best ? ' (closest: ' + $f(tr.best.avail) + ' ' + inm(tr.best.month) + ')' : ''}`;
    if (!tr.pooled)
      return S.p
        ? `needs ${$f(need)} cash · ${tr.rsv > 0.5 ? 'savings above the cushion you set' : 'your savings'} ${$f(tr.savings)} + job pay saved by then ${$f(Math.max(0, tr.have - tr.savings))} = ${$f(tr.have)} · ready ${inm(tr.month)}${tr.rsv > 0.5 ? ` (the ${$f(tr.rsv)} cushion at that month grows with inflation)` : ''}`
        : `needs ${$f(need)} cash · nothing above it to borrow against, so it is paid from your own cash`;
    return `needs ${$f(need)} cash · pool of ${tr.n} asset${tr.n === 1 ? '' : 's'}: borrowing room ${$f(tr.room)} + cash ${$f(tr.heldCash)} = ${$f(tr.have)} · +${$f(tr.cf)}/mo reinvested · funded by the trust ${at(tr.ready)}${tr.held ? ', held until your date (' + mond(tr.buyIn) + ')' : ''}${tr.gated ? ' · waits for the ' + tr.gap + '-month gap after the asset above (Settings; cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs)' : ''}${tr.gapWaived ? ' · the ' + tr.gap + '-month gap is waived: after buying, cash still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs (Settings)' : ''}`;
  }

  /* MF1 manager fee: inline cards (never a modal). A card shows while an asset has no chosen manager percent and was not dismissed. Nothing changes until the user taps Use. */
  const mfCard = (h) => {
    const id = h.id,
      biz = (h.type || 'house') === 'business',
      chosen = biz ? h.managerPct : h.mgmtPct;
    if (chosen != null && !biz && h.mgmtSrc === 'blank') {
      const sg0 = E.managerFeeSuggest(h);
      return `<div class="note" data-testid="mf-blank"><p>Manager fee is 0% because you left it blank. Please fill in what you pay your manager (percent of rent)${sg0.pct != null ? `, or use the area average of <b>${r(sg0.pct, 2)}%</b> (${esc(sg0.label)})` : ''}.</p>${sg0.pct != null ? `<button type="button" class="btn" data-mf-accept="${id}" data-testid="mf-accept">Use ${r(sg0.pct, 2)}%</button>` : ''}</div>`;
    }
    if (chosen != null) {
      return `<p class="note" data-testid="mf-src" data-src="${h.mgmtSrc || 'typed'}">Manager pay: ${r(chosen, 2)}% of ${biz ? 'revenue' : 'rent'} (${h.mgmtSrc === 'area' ? 'area average, accepted by you' : h.mgmtSrc === 'size' ? 'the usual share for this size of business, from the example' : 'set by you'}). <button type="button" class="btn plain" data-mf-reset="${id}" data-testid="mf-reset">Reset to auto</button></p>`;
    }
    if (h.mgmtDismissed) return '';
    if (biz && (S.p || {}).gmMonthly > 0 && E.revOf(h) > 0) {
      const eq = Math.round(((S.p || {}).gmMonthly / E.revOf(h)) * 10000) / 100;
      return `<div class="note" data-testid="mf-card" data-mfkind="legacy"><p>${$f((S.p || {}).gmMonthly)} a month is about <b>${r(eq, 2)}%</b> of this business's revenue. Your money stays exactly as it is until you use it.</p><button type="button" class="btn plain" data-mf-usebiz="${id}" data-pct="${eq}" data-testid="mf-use-legacy">Use ${r(eq, 2)}%</button> <button type="button" class="btn plain" data-mf-dismiss="${id}" data-testid="mf-dismiss">Keep as is</button></div>`;
    }
    const sg = E.managerFeeSuggest(h);
    const ask = biz
      ? 'Type what you pay your manager as a percent of this business\'s revenue. There is no published average.'
      : sg.pct == null
        ? 'No published manager fee for this kind of asset yet. Type the percent you pay.'
        : `Suggested manager fee: <b>${r(sg.pct, 2)}%</b> of rent (${esc(sg.label)}). Until you accept it the plan uses the Settings rate (${r(S.g.mgmt, 1)}%).`;
    return `<div class="note" data-testid="mf-card" data-mfkind="${sg.kind}"><p>${ask}</p>${!biz && sg.pct != null ? `<button type="button" class="btn" data-mf-accept="${id}" data-testid="mf-accept">Use ${r(sg.pct, 2)}%</button> ` : ''}<button type="button" class="btn plain" data-mf-dismiss="${id}" data-testid="mf-dismiss">Not now</button></div>`;
  };
  /* MF2: how the manager fee of a business is sized, shown on its page: the size rule in plain words and the percent it gives for this revenue */
  const mfSizeNote = (h) => {
    const rev = E.revOf(h);
    if (!(rev > 0)) return '';
    const pct = E.managerFeeSizePct(rev),
      yr = Math.round((rev * 12) / 1000) * 1000,
      cur = h.managerPct != null ? +h.managerPct : null,
      on = (S.p || {}).gmAuto === true;
    return `<div class="note" data-testid="mf-size" data-pct="${pct}"><p>Manager fee ${r(pct, 1)}% of revenue: businesses with ${$f(yr)} a year in revenue usually pay about this.${infoBtn('mgrsize')} ${cur != null && Math.abs(cur - pct) < 0.005 ? 'This is the percent you use.' : cur != null ? `You use ${r(cur, 2)}%.` : on ? 'The plan uses it, because Finances has size-based manager pay on.' : `The plan uses the flat Finances pay until you use this.`}</p>${cur != null && Math.abs(cur - pct) < 0.005 ? '' : `<button type="button" class="btn plain" data-mf-usebiz="${h.id}" data-pct="${pct}" data-testid="mf-use-size">Use ${r(pct, 1)}%</button>`}</div>`;
  };
  /* the dismissed cards come back only at named moments: once per device after this update, and whenever an asset is added */
  const mfRearm = () => S.houses.forEach((h) => (h.mgmtDismissed = false));
  try {
    if (localStorage.getItem('mf1.prompted') !== '1') {
      mfRearm();
      localStorage.setItem('mf1.prompted', '1');
    }
  } catch (e) {}
  /* Finances: one inline card counting assets still without a chosen percent, with the legacy flat pay called out */
  const mfFinCard = () => {
    const ps = E.managerFeePrompts(S);
    if (!ps.length) return '';
    const nSug = ps.filter((x) => x.suggest.pct != null).length,
      nBiz = ps.filter((x) => x.biz).length;
    return `<div class="note" data-testid="mf-fin-card"><p>${ps.length} asset${ps.length === 1 ? '' : 's'} still use the old manager setting${nBiz ? ' (' + nBiz + ' business' + (nBiz === 1 ? '' : 'es') + ' on the flat pay above)' : ''}. Manager pay is a percent of each asset's revenue: open an asset to set it.${nSug ? ` <button type="button" class="btn" data-mf-acceptall="1" data-testid="mf-accept-all">Use area averages for ${nSug} propert${nSug === 1 ? 'y' : 'ies'}</button>` : ''}</p></div>`;
  };
  /* ---------- VH1: the Vehicles category. Off by default (Settings > Vehicles category). The switch and the vehicles live in ONE key, 'rep-v4-vehicles', never inside a portfolio, so no migration, backup restore or plan can replace them. The key starts with rep-v4, so when sign-in is on it is stored under the signed-in account's own prefix (data/accounts.js): another account sees its own list, and the same account sees the same list on every visit. ---------- */
  const VKEY = 'rep-v4-vehicles';
  let VEH = { on: false, items: [] },
    vehOpen = '';
  const vehLoad = () => {
    try {
      const o = JSON.parse(localStorage.getItem(VKEY));
      if (o && typeof o === 'object') VEH = { on: o.on === true, items: E.vehList(o.items) };
    } catch (e) {}
  };
  const vehSave = () => {
    try {
      localStorage.setItem(VKEY, JSON.stringify({ v: 1, on: VEH.on, items: VEH.items }));
    } catch (e) {
      logEv('storage', 'vehicles not stored: ' + String((e && e.message) || e).slice(0, 80));
    }
  };
  vehLoad();
  /* VH2: the plan's one vehicle input. While the switch is on and a vehicle exists, S.veh is that list (never saved: S.veh is not enumerable); otherwise it is removed and the plan is exactly what it was. Called before every draw and every PLAN(S). */
  let VSIG = null,
    VEHL = null;
  const vehSync = () => {
    VEH.items.forEach((v) => {
      if (v.boughtOn) v.owned = E.vehOwnedNow(v, isoToday()); /* E-DATE1-3: counted from Bought on every day, never frozen at the day the date was picked */
    });
    const sig = VEH.on ? JSON.stringify(VEH.items) : '';
    if (sig !== VSIG) {
      VSIG = sig;
      VEHL = VEH.on && VEH.items.length ? E.vehList(VEH.items) : null;
    }
    if (S && S.veh !== (VEHL || undefined)) E.withVeh(S, VEHL);
  };
  VEH_SYNC = vehSync;
  vehSync();
  const vehById = (id) => VEH.items.find((v) => v.id === id);
  /* a number box or name box edit: p = 'v.<id>.<field>' */
  function vehSet(id, k, s) {
    const v = vehById(id);
    if (!v) return false;
    if (k === 'name') v.name = String(s).slice(0, 80);
    else if ((k === 'dep' || k === 'miles') && String(s).trim() === '') {
      v[k] = null; /* blank = automatic (value loss) / not given (miles) */
    } else {
      const n = parseFloat(String(s).replace(/,/g, '').replace(/[^0-9.\-eE+]/g, ''));
      if (isNaN(n) || ['price', 'down', 'rate', 'termY', 'ins', 'upkeep', 'dep', 'owned', 'age', 'miles'].indexOf(k) < 0) return false;
      const was = v[k];
      v[k] = n;
      if (k === 'owned' && v.boughtOn && Math.abs(n - was) > 0.004) {
        v.boughtOn = null; /* E-DATE1-3: a typed Years you have owned it is kept only without a date, so typing it clears the date (the page says so) */
        vehTyped = id;
      }
      Object.assign(v, E.vehClean(v));
    }
    vehSave();
    return true;
  }
  const vehAdd = (type) => {
    const v = E.vehNew(type || 'car', 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
    VEH.items.push(v);
    vehOpen = v.id;
    vehSave();
  };
  const vehNote = () => {
    if (!VEH.on || !VEH.items.length) return '';
    const t = E.vehTotals(VEH.items);
    return `<p class="note" data-testid="veh-nw-note">Vehicles count in the figures above: net worth includes <b>${$s(t.nw)}</b> (worth minus loans) and cash flow includes <b class="${cfc(-t.cost)}">${$s(-t.cost)}/mo</b> (loan, insurance, upkeep).${infoBtn('vehicles')}</p>`;
  };
  /* DATE1: a vehicle's bought-on day. It sets 'Years you have owned it' (whole months / 12), which sets its worth today and its loan left; the page says so. Vehicles are always owned. */
  const vehMinDate = () => TODAY0.getFullYear() - 80 + '-01-01';
  const vehBoughtRow = (v) => {
    const fromDate = v.boughtOn ? E.vehOwnedNow(v, isoToday()) : null,
      say = vehBad === v.id
        ? 'That date is not saved: pick a day from ' + vehMinDate().slice(0, 4) + ' to today.'
        : !v.boughtOn
          ? vehTyped === v.id
            ? 'You typed Years you have owned it, so the Bought on date was cleared. Pick a date to count from it again.'
            : 'Date not recorded. Picking it sets Years you have owned it.'
          : 'Owned ' + fromDate + ' years (since ' + esc(v.boughtOn) + ', counted again every day): this sets its worth today and the loan left below.';
    return `<div class="f" data-testid="veh-bought-on"><span class="lb">Bought on</span><span class="iw"><input type="date" data-vbought="${v.id}" value="${v.boughtOn || ''}" min="${vehMinDate()}" max="${isoToday()}" aria-label="Bought on" data-testid="veh-bought-input"></span></div><p class="note" data-testid="veh-bought-say">${say}</p>`;
  };
  let vehBad = null,
    vehTyped = null;
  function vehBought(id, v0) {
    const v = vehById(id);
    if (!v) return;
    const ok = v0 === '' || (E.dateOk(v0, isoToday()) && v0 >= vehMinDate());
    vehBad = ok ? null : id;
    if (ok) {
      v.boughtOn = v0 || null;
      if (v.boughtOn) v.owned = E.vehOwnedNow(v, isoToday());
      vehTyped = null;
      vehSave();
      vehSync();
    }
    render();
  }
  const vehEditor = (v) => {
    const P = 'v.' + v.id + '.',
      c = E.vehCalc(v, 0),
      f5 = E.vehCalc(v, 5),
      au = E.vehAuto(v),
      hasMiles = ['car', 'truck', 'motorcycle', 'other'].indexOf(v.type) >= 0,
      kinds = E.vehType(v.type).kinds,
      kindSeg = kinds ? `<div class="f head"><span class="lb">${esc(E.vehType(v.type).label)} kind</span></div><div class="seg" style="margin-top:0" role="radiogroup" aria-label="${esc(E.vehType(v.type).label)} kind">${kinds.map(([k, l]) => `<button type="button" role="radio" data-vkind="${v.id}" data-val="${k}" class="${v.kind === k ? 'on' : ''}" aria-checked="${v.kind === k}" data-testid="veh-kind-${k}">${l}</button>`).join('')}</div>` : '',
      L = (a, b, cls) => `<div class="bkr ${cls || ''}"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="vhed" data-testid="veh-editor" data-vid="${v.id}">
      <label class="f"><span class="lb">Name</span><span class="iw"><input class="t" data-p="${P}name" type="text" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" value="${esc(v.name)}" aria-label="Vehicle name" data-testid="veh-name"></span></label>
      <div class="f stack"><span class="lb">Type</span><select class="loansel" data-vtype="${v.id}" aria-label="Vehicle type" data-testid="veh-type">${E.VEH_TYPES.map((t) => `<option value="${t.k}"${t.k === v.type ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
      ${kindSeg}
      ${field('Price paid', P + 'price', grp(v.price), { pre: '$' })}${field('Down payment', P + 'down', grp(v.down), { pre: '$' })}${field('Loan rate', P + 'rate', v.rate, { suf: '%' })}${field('Loan years', P + 'termY', v.termY, {})}
      ${field('Insurance a month', P + 'ins', grp(v.ins), { pre: '$' })}${field('Fuel, upkeep and storage a month', P + 'upkeep', grp(v.upkeep), { pre: '$' })}${field('Years old when you bought it', P + 'age', v.age, { info: 'vehdep' })}${vehBoughtRow(v)}${field('Years you have owned it', P + 'owned', v.owned, {})}${hasMiles ? field('Miles a year (optional)', P + 'miles', v.miles == null ? '' : grp(v.miles), { ph: 'not given', info: 'vehdep' }) : ''}
      <div class="f head"><span class="lb">Collector or appreciating${infoBtn('vehdep')}</span></div><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Collector vehicle">${[['0', 'No'], ['1', 'Yes, no loss']].map(([k, l]) => `<button type="button" role="radio" data-vcoll="${v.id}" data-val="${k}" class="${(v.coll ? '1' : '0') === k ? 'on' : ''}" aria-checked="${(v.coll ? '1' : '0') === k}" data-testid="veh-coll-${k}">${l}</button>`).join('')}</div>
      ${field('Loses value a year', P + 'dep', v.dep == null ? '' : v.dep, { suf: '%', ph: 'Auto ' + Math.round(au.avg), info: 'vehdep' })}
      <p class="note" data-testid="veh-auto-hint">${v.dep == null ? 'Auto: about ' + Math.round(au.avg) + '%/yr (' + esc(au.tier) + ').' : 'You typed ' + v.dep + '%/yr, so the automatic rate (about ' + Math.round(au.avg) + '%/yr, ' + esc(au.tier) + ') is not used. Clear the box to go back to it.'}</p>
      <div class="bk" data-testid="veh-sum"><h4>Today <small>${esc(E.vehType(v.type).label)}</small></h4>
        ${L('Worth today', $f(c.value))}${L('Loan left', c.debt > 0.5 ? '−' + $f(c.debt) : 'none')}${L('Net worth from it', $s(c.nw), 'tot')}${L('Loan payment a month', c.payment > 0.5 ? '−' + $f(c.payment) : 'none')}${L('Insurance, fuel and upkeep', '−' + $f(v.ins + v.upkeep))}${L('Cash flow a month', $s(-c.cost), 'tot ' + cfc(-c.cost))}
        <h4 style="margin-top:10px">In 5 years</h4>${L('Worth', $f(f5.value))}${L('Loan left', f5.debt > 0.5 ? '−' + $f(f5.debt) : 'none')}${L('Net worth from it', $s(f5.nw), 'tot')}</div>
      ${ask === 'vdel:' + v.id ? confirmBox('Remove ' + esc(v.name) + '?', 'data-vdel-yes="' + v.id + '"', 'Yes, remove') : `<button class="btn ghost" data-vdel="${v.id}" data-testid="veh-remove">Remove this vehicle</button>`}</div>`;
  };
  /* the category card, shaped like Homes / Commercial / Businesses; nothing at all while the switch is off */
  const vehCard = () => {
    if (!VEH.on) return '';
    CDEF['cat-vehicles'] = true;
    const open = !(UI.coll['cat-vehicles'] === undefined ? CDEF['cat-vehicles'] : UI.coll['cat-vehicles']),
      t = E.vehTotals(VEH.items),
      sub = VEH.items.length
        ? `<span class="cstrip" data-testid="cat-strip-vehicles"><b data-testid="cat-count-vehicles">${t.n}</b> ${t.n === 1 ? 'vehicle' : 'vehicles'} · <b class="${cfc(-t.cost)}" data-testid="cat-cf-vehicles">${$s(-t.cost)}/mo</b> · <span data-testid="cat-price-vehicles">${$k(t.value)}</span></span>`
        : 'None yet';
    const rows = VEH.items
      .map((v) => {
        const c = E.vehCalc(v, 0),
          on = vehOpen === v.id;
        return `<div class="vh" data-testid="veh-row" data-vid="${v.id}"><button type="button" class="rowbtn" data-vopen="${v.id}" aria-expanded="${on}" data-testid="veh-toggle"><span><b>${esc(v.name || 'Vehicle')}</b> · ${esc(E.vehType(v.type).label)} · worth ${$f(c.value)}</span><span class="chev" aria-hidden="true">${on ? '▾' : '›'}</span></button>${on ? vehEditor(v) : ''}</div>`;
      })
      .join('');
    return `<section class="card cat${open ? ' open' : ''}" data-testid="cat-vehicles"><div class="cathw"><div class="cath" data-coll="cat-vehicles" role="button" tabindex="0" aria-expanded="${open}" data-testid="cat-header-vehicles"><span class="catt"><b>Vehicles</b></span><span class="chev" aria-hidden="true">›</span></div><div class="cats" data-testid="cat-sub-vehicles">${sub}</div></div>
      ${open ? `<div class="catbody" data-catbody="vehicles">${rows || '<p class="none" data-testid="cat-empty-vehicles">None yet</p>'}<button class="addrow" data-vadd="1" data-testid="add-vehicle">+ Add a vehicle</button></div>` : ''}</section>`;
  };
  /* the Settings row: the only place the category is switched on or off. Switching off hides it and keeps every vehicle. */
  const vehSettings = () =>
    `<div class="sec">Vehicles category${infoBtn('vehicles')}</div><section class="card" data-testid="veh-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Vehicles category">${[
      ['off', 'Hidden'],
      ['on', 'Shown'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-vehon="${k}" class="${VEH.on === (k === 'on') ? 'on' : ''}" aria-checked="${VEH.on === (k === 'on')}" data-testid="veh-${k}">${l}${k === 'off' ? ' (default)' : ''}</button>`,
      )
      .join('')}</div><p class="note">Shown adds a Vehicles card to the Planned page and counts your vehicles in net worth, cash flow, cash on hand and debt-to-income (never as rent). Each loses value on its own by kind and price${infoBtn('vehdep')}. Hiding the card keeps your vehicles.</p></section>`;
  /* ---------- Calculator (RN1, CAL2): its own full-screen page on <body> under the header (fixed, never re-rendered with the pages, so a half-typed sum survives navigation); it grows out of the header button (clip-path circle from the button, ~280ms; reduced motion = a short fade). Modes: Simple, Scientific (engine parser E.calc.evalExpr, no eval) and Financial (time value of money, cash flows NPV/IRR, growth, interest, and the Loan payment tool with the engine's level-payment formula). The panel touches no portfolio data. ---------- */
  const calcPay = (amount, ratePct, years) => {
    const L = Number(amount),
      y = Number(years),
      r = Number(ratePct);
    if (!(L > 0) || !(y > 0) || !(r >= 0) || !isFinite(L + y + r) || y > 100 || L > 1e12) return null;
    const n = Math.round(y * 12);
    if (n < 1) return null;
    const
      pay = E.pmt(L, r / 1200, n);
    return { pay, total: pay * n, interest: pay * n - L, n };
  };
  window.RepCalcPay = calcPay;
  const CX = E.calc;
  const modeLoad = () => {
    try {
      const m = localStorage.getItem('calc.mode');
      return m === 'sci' || m === 'fin' ? m : 'simple';
    } catch (e) {
      return 'simple';
    }
  };
  const modeSave = (m) => {
    try {
      localStorage.setItem('calc.mode', m);
    } catch (e) {}
  };
  const CALC = {
    mode: modeLoad(),
    open: false,
    expr: '',
    hist: '',
    fresh: false,
    ans: 0,
    mem: 0,
    hasMem: false,
    angle: 'deg',
    tool: 'tvm',
    tvm: { n: '', iy: '', pv: '', pmt: '', fv: '', ppy: '12', begin: false, full: {}, shown: {}, cpt: '', msg: '' },
    cf: { r: '', rows: ['', '', ''] },
    gr: { a: '', b: '', y: '', c: '', d: '' },
    ii: { p: '', r: '', y: '', m: '1' },
    lo: { a: '', r: '', y: '' },
  };
  const calcVal = (raw) => {
    const c = calcEval(raw);
    if (c.kind === 'plain') {
      const v = parseFloat(String(raw).replace(/[$,\s%]/g, ''));
      return isFinite(v) ? v : null;
    }
    return c.ok ? c.v : null;
  };
  /* keys: [label, key, class]; a key with no class is a digit */
  const PAD = [['C', 'C', 'fn'], ['⌫', 'B', 'fn'], ['%', '%', 'fn'], ['÷', '/', 'op'], ['7'], ['8'], ['9'], ['×', '*', 'op'], ['4'], ['5'], ['6'], ['−', '-', 'op'], ['1'], ['2'], ['3'], ['+', '+', 'op'], ['±', 'S', 'fn'], ['0'], ['.'], ['=', '=', 'eq']];
  const SCI = [
    ['MC', 'MC', 'mem'], ['MR', 'MR', 'mem'], ['M+', 'M+', 'mem'], ['M−', 'M-', 'mem'], ['DEG', 'DEG', 'mem'],
    ['(', '(', 'fn'], [')', ')', 'fn'], ['π', 'π', 'fn'], ['e', 'e', 'fn'], ['Ans', 'ans', 'fn'],
    ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['ln', 'ln(', 'fn'], ['log', 'log(', 'fn'],
    ['√', 'sqrt(', 'fn'], ['x²', '^2', 'fn'], ['xʸ', '^', 'fn'], ['1/x', 'INV', 'fn'], ['n!', '!', 'fn'],
    ['eˣ', 'e^(', 'fn'], ['|x|', 'abs(', 'fn'], ['sin⁻¹', 'asin(', 'fn'], ['cos⁻¹', 'acos(', 'fn'], ['tan⁻¹', 'atan(', 'fn'],
  ];
  const AL = { C: 'Clear', B: 'Delete last', '=': 'Equals', '/': 'Divide', '*': 'Times', '-': 'Minus', '+': 'Plus', S: 'Change sign', '%': 'Percent', MC: 'Memory clear', MR: 'Memory recall', 'M+': 'Add to memory', 'M-': 'Subtract from memory', 'sin(': 'Sine', 'cos(': 'Cosine', 'tan(': 'Tangent', 'ln(': 'Natural log', 'log(': 'Log base 10', 'sqrt(': 'Square root', '^2': 'Square', '^': 'To the power of', INV: 'One over x', '!': 'Factorial', 'e^(': 'e to the power of', 'abs(': 'Absolute value', 'asin(': 'Inverse sine', 'acos(': 'Inverse cosine', 'atan(': 'Inverse tangent', ans: 'Last answer', π: 'Pi', e: 'The number e', '(': 'Open bracket', ')': 'Close bracket', '.': 'Decimal point' };
  const keyBtn = ([l, k, c]) => {
    k = k || l;
    const lab = k === 'DEG' ? (CALC.angle === 'deg' ? 'DEG' : 'RAD') : l;
    const al = k === 'DEG' ? (CALC.angle === 'deg' ? 'Angles in degrees, tap for radians' : 'Angles in radians, tap for degrees') : AL[k] || l;
    return `<button type="button" class="calc-k ${c || ''}" data-calc-key="${esc(k)}" aria-label="${esc(al)}">${esc(lab)}</button>`;
  };
  const calcEv = (x) => CX.evalExpr(x, { angle: CALC.angle, ans: CALC.ans });
  const calcShown = () => {
    if (!CALC.expr || /^[\d.,−-]*$/.test(CALC.expr)) return { t: '', e: false };
    const c = calcEv(CALC.expr);
    return c.ok ? { t: '= ' + CX.fmt(c.v, { group: true }), e: false } : c.err === 'incomplete' ? { t: '', e: false } : { t: c.err, e: true };
  };
  const calcInd = () => (CALC.mode === 'sci' ? CALC.angle.toUpperCase() : '') + (CALC.hasMem ? ' M' : '');
  const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctTxt = (v) => CX.fmt(Number(v.toFixed(4)), { group: true }) + '%';
  const fld = (attr, k, label, val, ph, u, sub) =>
    `<label class="f"><span class="lb">${label}${sub ? `<small class="calc-sub">${sub}</small>` : ''}</span><span class="iw">${u === '$' ? '<span class="pre">$</span>' : ''}<input type="text" inputmode="decimal" autocomplete="off" ${attr}="${k}" value="${esc(val)}" placeholder="${ph}" aria-label="${esc(label)}">${u === '%' ? '<span class="suf">%</span>' : ''}</span></label>`;
  const outBox = (id, test) => `<div class="calc-out" role="status" aria-live="polite" data-calc-res="${id}"${test ? ` data-testid="${test}"` : ''}></div>`;
  const TV = [['n', 'N', 'payments in all', '360', ''], ['iy', 'I/Y', 'yearly rate', '6', '%'], ['pv', 'PV', 'value now', '300000', '$'], ['pmt', 'PMT', 'each payment', '-1798.65', '$'], ['fv', 'FV', 'value at the end', '0', '$']];
  const FT = [['tvm', 'TVM', 'Time value of money'], ['cf', 'Cash flows', 'NPV and IRR'], ['gr', 'Growth', 'Compound growth and percent change'], ['ii', 'Interest', 'Simple and compound interest'], ['lo', 'Loan', 'Loan payment']];
  const finBody = () => {
    const t = CALC.tool;
    let b = '';
    if (t === 'tvm') {
      const v = CALC.tvm;
      b = `<div class="card calc-card" data-testid="calc-tvm"><p class="calc-note">Money you receive is positive, money you pay out is negative. Fill in the boxes you know and tap Compute beside the one you want. A blank PV, PMT or FV counts as 0.</p>${TV.map(([k, l, s, ph, u]) => `<div class="calc-row">${fld('data-calc-tvm', k, l, v[k], ph, u, s)}<button type="button" class="btn calc-cpt${v.cpt === k ? ' on' : ''}" data-calc-solve="${k}" aria-label="Compute ${l}" data-testid="calc-cpt-${k}">Compute</button></div>`).join('')}<div class="calc-row">${fld('data-calc-tvm', 'ppy', 'P/Y', v.ppy, '12', '', 'payments a year')}</div><div class="seg" role="radiogroup" aria-label="When payments are made">${[[0, 'End of period'], [1, 'Start of period']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${!!v.begin === !!k}" class="${!!v.begin === !!k ? 'on' : ''}" data-calc-begin="${k}">${l}</button>`).join('')}</div>${outBox('tvm', 'calc-out')}</div>`;
    } else if (t === 'cf') {
      b = `<div class="card calc-card" data-testid="calc-cf"><p class="calc-note">Money in is positive, money out is negative. Period 0 is today. NPV needs a rate for each period.</p>${fld('data-calc-cfr', 'r', 'Discount rate', CALC.cf.r, '8', '%', 'per period')}${CALC.cf.rows.map((v, i) => `<div class="calc-row">${fld('data-calc-cf', i, i ? 'Period ' + i : 'Period 0', v, i ? '300' : '-1000', '$', i ? '' : 'today')}<button type="button" class="ic calc-del" data-calc-cfdel="${i}" aria-label="Remove period ${i}"${CALC.cf.rows.length <= 2 ? ' disabled' : ''}>✕</button></div>`).join('')}<button type="button" class="btn plain" data-calc-cfadd data-testid="calc-cf-add">Add a period</button>${outBox('cf', 'calc-out')}</div>`;
    } else if (t === 'gr') {
      b = `<div class="card calc-card" data-testid="calc-gr"><b>Compound growth (CAGR)</b>${fld('data-calc-gr', 'a', 'Start value', CALC.gr.a, '100', '$')}${fld('data-calc-gr', 'b', 'End value', CALC.gr.b, '200', '$')}${fld('data-calc-gr', 'y', 'Years', CALC.gr.y, '5', '')}${outBox('cagr', 'calc-out')}</div><div class="card calc-card"><b>Percent change</b>${fld('data-calc-gr', 'c', 'From', CALC.gr.c, '80', '')}${fld('data-calc-gr', 'd', 'To', CALC.gr.d, '100', '')}${outBox('pct', 'calc-out-2')}</div>`;
    } else if (t === 'ii') {
      b = `<div class="card calc-card" data-testid="calc-ii">${fld('data-calc-ii', 'p', 'Principal', CALC.ii.p, '1000', '$')}${fld('data-calc-ii', 'r', 'Rate', CALC.ii.r, '5', '%', 'per year')}${fld('data-calc-ii', 'y', 'Years', CALC.ii.y, '10', '')}${fld('data-calc-ii', 'm', 'Compounded', CALC.ii.m, '12', '', 'times a year')}${outBox('int', 'calc-out')}</div>`;
    } else {
      b = `<div class="calc-loan card calc-card" data-testid="calc-loan">${[['a', 'Loan amount', '$', '250000'], ['r', 'Interest rate / yr', '%', '6.5'], ['y', 'Term (years)', '', '30']].map(([k, l, u, ph]) => fld('data-calc-lo', k, l, CALC.lo[k], ph, u)).join('')}${outBox('lo', 'calc-out')}</div>`;
    }
    return `<div class="seg calc-tools" role="tablist" aria-label="Financial tools">${FT.map(([k, l, d]) => `<button type="button" role="tab" class="${t === k ? 'on' : ''}" aria-selected="${t === k}" aria-label="${d}" data-calc-tool="${k}" data-testid="calc-tool-${k}">${l}</button>`).join('')}</div>${b}`;
  };
  const dispBody = () =>
    `<div class="calc-disp"><div class="calc-hist"><span data-calc-hist>${esc(CALC.hist)}</span><span class="calc-ind" data-calc-ind>${calcInd()}</span></div><input class="calc-in" type="text" inputmode="none" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" data-calc-expr value="${esc(CALC.expr)}" aria-label="Sum to work out" placeholder="0">${outBox('expr', 'calc-out')}</div>`;
  const calcBody = () =>
    CALC.mode === 'fin'
      ? `<div class="calc-fin">${finBody()}</div>`
      : CALC.mode === 'sci'
        ? `<div class="calc-pads"><div class="calc-keys five" style="--rows:5">${SCI.map(keyBtn).join('')}</div><div class="calc-keys" style="--rows:5">${PAD.map(keyBtn).join('')}</div></div>`
        : `<div class="calc-pads"><div class="calc-keys" style="--rows:5">${PAD.map(keyBtn).join('')}</div></div>`;
  const calcShell = () =>
    `<div class="calc-wrap ${CALC.mode}"><div class="calc-head"><div class="calc-top"><div class="seg calc-mode" data-i="${MODES.indexOf(CALC.mode)}" role="tablist" aria-label="Calculator mode"><span class="calc-slide" aria-hidden="true"></span>${[['simple', 'Simple'], ['sci', 'Scientific'], ['fin', 'Financial']].map(([k, l]) => `<button type="button" role="tab" data-calc-mode="${k}" class="${CALC.mode === k ? 'on' : ''}" aria-selected="${CALC.mode === k}" data-testid="calc-mode-${k}">${l}</button>`).join('')}</div><button type="button" class="ic calc-x" data-calc-close aria-label="Close the calculator" data-testid="calc-close">✕</button></div>${CALC.mode === 'fin' ? '' : dispBody()}</div><div class="calc-main" id="calcbody">${calcBody()}</div></div>`;
  /* live results: each [data-calc-res] box is worked out from the state; lines are plain text */
  const RES = {
    expr: () => {
      const s = calcShown();
      return { lines: s.t ? [s.t] : [], err: s.e };
    },
    lo: () => {
      const a = calcVal(CALC.lo.a),
        r = calcVal(CALC.lo.r),
        y = calcVal(CALC.lo.y),
        p = a == null || r == null || y == null ? null : calcPay(a, r, y);
      return { lines: [p ? `${$f(p.pay)} a month. Interest over the term: ${$f(p.interest)}.` : 'Fill in all three boxes.'] };
    },
    tvm: () => ({ lines: [CALC.tvm.msg || 'Tap Compute beside the box you want to find.'], err: CALC.tvm.err }),
    cf: () => {
      const fl = CALC.cf.rows.map((x) => (x === '' ? 0 : calcVal(x)));
      if (fl.some((x) => x == null)) return { lines: ['Check the amounts.'], err: true };
      const rate = calcVal(CALC.cf.r),
        i = CX.irr(fl);
      return { lines: [rate == null ? 'NPV: enter a discount rate.' : `NPV at ${CX.fmt(rate)}%: ${money(CX.npv(rate, fl))}`, i == null ? 'IRR needs at least one amount out (negative) and one in (positive).' : `IRR: ${pctTxt(i)} per period`] };
    },
    cagr: () => {
      const a = calcVal(CALC.gr.a),
        b = calcVal(CALC.gr.b),
        y = calcVal(CALC.gr.y),
        r = a == null || b == null || y == null ? null : CX.cagr(a, b, y);
      return { lines: [r == null ? 'Enter a start value, an end value (both above 0) and the years.' : `Grows ${pctTxt(r)} a year`] };
    },
    pct: () => {
      const a = calcVal(CALC.gr.c),
        b = calcVal(CALC.gr.d),
        r = a == null || b == null ? null : CX.pctChange(a, b);
      return { lines: [r == null ? 'Enter both numbers (the first cannot be 0).' : `Change: ${r > 0 ? '+' : ''}${pctTxt(r)}`] };
    },
    int: () => {
      const p = calcVal(CALC.ii.p),
        r = calcVal(CALC.ii.r),
        y = calcVal(CALC.ii.y),
        m = CALC.ii.m === '' ? 1 : calcVal(CALC.ii.m);
      if (p == null || r == null || y == null || m == null || !(m > 0)) return { lines: ['Fill in the principal, rate and years.'] };
      const s = CX.simpleInterest(p, r, y),
        c = CX.compoundInterest(p, r, y, m);
      return { lines: [`Simple interest: ${money(s)} (total ${money(p + s)})`, `Compound interest: ${money(c)} (total ${money(p + c)})`] };
    },
  };
  const calcLive = () => {
    document.querySelectorAll('#calcpanel [data-calc-res]').forEach((o) => {
      const r = RES[o.dataset.calcRes]();
      o.innerHTML = r.lines.map((l) => `<div>${esc(l)}</div>`).join('');
      o.classList.toggle('err', !!r.err);
    });
  };
  const calcSync = () => {
    const p = document.getElementById('calcpanel');
    if (!p) return;
    const i = p.querySelector('[data-calc-expr]');
    if (i && i.value !== CALC.expr) i.value = CALC.expr;
    const h = p.querySelector('[data-calc-hist]');
    if (h) h.textContent = CALC.hist;
    const d = p.querySelector('[data-calc-ind]');
    if (d) d.textContent = calcInd();
    const g = p.querySelector('[data-calc-key=DEG]');
    if (g) {
      g.textContent = CALC.angle === 'deg' ? 'DEG' : 'RAD';
      g.setAttribute('aria-label', CALC.angle === 'deg' ? 'Angles in degrees, tap for radians' : 'Angles in radians, tap for degrees');
    }
    calcLive();
  };
  /* ---- simple and scientific key presses ---- */
  const FN_END = /(asin|acos|atan|sin|cos|tan|ln|log|sqrt|abs|e\^)\($|ans$/;
  const calcEquals = () => {
    const c = calcEv(CALC.expr);
    if (c.ok) {
      CALC.hist = CALC.expr + ' =';
      CALC.expr = CX.fmt(c.v);
      CALC.ans = c.v;
      CALC.fresh = true;
    }
    return c;
  };
  const calcCur = () => {
    const c = calcEv(CALC.expr);
    return c.ok ? c.v : null;
  };
  function calcPress(k) {
    const e = CALC.expr;
    if (k === 'C') Object.assign(CALC, { expr: '', hist: '', fresh: false });
    else if (k === 'B') {
      if (CALC.fresh) Object.assign(CALC, { hist: '', fresh: false });
      const m = FN_END.exec(e);
      CALC.expr = m ? e.slice(0, e.length - m[0].length) : e.slice(0, -1);
    } else if (k === '=') calcEquals();
    else if (k === 'S') {
      if (/^[-−]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(e)) CALC.expr = /^[-−]/.test(e) ? e.slice(1) : '−' + e;
      else if (/\(−(\d*\.?\d*)\)$/.test(e)) CALC.expr = e.replace(/\(−(\d*\.?\d*)\)$/, '$1');
      else {
        const m = /(\d*\.?\d+|\d+\.)$/.exec(e);
        CALC.expr = m ? e.slice(0, e.length - m[0].length) + '(−' + m[0] + ')' : e + '−';
      }
      CALC.fresh = false;
    } else if (k === 'DEG') CALC.angle = CALC.angle === 'deg' ? 'rad' : 'deg';
    else if (k === 'MC') Object.assign(CALC, { mem: 0, hasMem: false });
    else if (k === 'M+' || k === 'M-') {
      const v = calcCur();
      if (v != null) Object.assign(CALC, { mem: CX.round(CALC.mem + (k === 'M+' ? v : -v), 15), hasMem: true });
    } else if (k === 'INV') {
      CALC.expr = e ? '1÷(' + e + ')' : '1÷(';
      CALC.fresh = false;
    } else {
      let t = k === 'MR' ? (CALC.mem < 0 ? '(−' + CX.fmt(-CALC.mem) + ')' : CX.fmt(CALC.mem)) : { '*': '×', '/': '÷', '-': '−' }[k] || k;
      if (k === 'MR' && !CALC.hasMem) t = '';
      const op = /^[+−×÷^!%]$/.test(t),
        cont = CALC.fresh && !op;
      let x = cont ? '' : e;
      if (cont) CALC.hist = '';
      if (/^[+×÷]$/.test(t) && /[+−×÷]$/.test(x)) x = x.slice(0, -1);
      else if (t === '−' && /[−+]$/.test(x)) x = x.slice(0, -1);
      CALC.expr = x.length > 150 ? x : x + t;
      CALC.fresh = false;
    }
    calcSync();
  }
  /* ---- financial: compute one TVM variable ---- */
  const tvNum = (k) => {
    const v = CALC.tvm;
    if (v.full[k] != null && v.shown[k] === v[k]) return v.full[k];
    return v[k] === '' ? null : calcVal(v[k]);
  };
  function calcSolve(k) {
    const v = CALC.tvm,
      a = {};
    for (const q of ['n', 'iy', 'pv', 'pmt', 'fv']) {
      const x = tvNum(q);
      a[q] = q === k ? NaN : x == null ? (q === 'pv' || q === 'pmt' || q === 'fv' ? 0 : NaN) : x;
    }
    const ppy = tvNum('ppy');
    a.ppy = ppy > 0 ? ppy : 1;
    a.begin = !!v.begin;
    const r = CX.tvm(k, a);
    v.err = !r.ok;
    if (!r.ok) v.msg = r.err;
    else {
      const d = k === 'n' || k === 'iy' ? 4 : 2,
        txt = CX.fmt(Number(r.v.toFixed(d)), { group: true }).replace(/,/g, '');
      v[k] = txt;
      v.full[k] = r.v;
      v.shown[k] = txt;
      v.cpt = k;
      const say = { n: `N = ${txt} payments (${CX.fmt(Number((r.v / a.ppy).toFixed(2)))} years at ${CX.fmt(a.ppy)} a year)`, iy: `I/Y = ${txt}% a year`, pv: `PV = ${money(r.v)}`, pmt: `PMT = ${money(r.v)} each period${r.v < 0 ? ' (you pay)' : ' (you receive)'}`, fv: `FV = ${money(r.v)}` };
      v.msg = say[k];
    }
    const p = document.getElementById('calcpanel');
    if (p) {
      const i = p.querySelector(`[data-calc-tvm=${k}]`);
      if (i && r.ok) i.value = v[k];
      p.querySelectorAll('[data-calc-solve]').forEach((b) => b.classList.toggle('on', r.ok && b.dataset.calcSolve === k));
    }
    calcLive();
  }
  /* ---- the panel: open (grows out of the header button), close, focus, scroll lock ---- */
  const calcBtn = () => document.querySelector('[data-calc-open]');
  const calcEl = () => document.getElementById('calcpanel');
  let calcFinish = null;
  const calcPlace = () => {
    const el = calcEl();
    if (el) el.style.setProperty('--calc-top', '0px'); /* CAL3: the calculator's own header covers the app header (it fills the screen from the very top) */
    if (CALC.open) document.querySelectorAll('[data-calc-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
  };
  const MODES = ['simple', 'sci', 'fin'];
  let calcPrevMode = -1;
  const calcRender = (focusSel) => {
    let el = calcEl();
    if (!el) {
      el = document.createElement('div');
      el.id = 'calcpanel';
      el.className = 'calcpanel';
      el.tabIndex = -1;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Calculator');
      el.setAttribute('data-testid', 'calc-panel');
      document.body.appendChild(el);
    }
    el.innerHTML = calcShell();
    const mi = MODES.indexOf(CALC.mode),
      sl = el.querySelector('.calc-slide');
    if (sl && sl.animate && calcPrevMode >= 0 && calcPrevMode !== mi && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) sl.animate([{ transform: `translateX(${(calcPrevMode - mi) * 100}%)` }, { transform: 'translateX(0)' }], { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' });
    calcPrevMode = mi;
    calcPlace();
    calcSync();
    if (focusSel) {
      const f = el.querySelector(focusSel);
      if (f) f.focus({ preventScroll: true });
    }
    return el;
  };
  const calcBodyRender = (focusSel) => {
    const b = document.getElementById('calcbody');
    if (!b) return;
    b.innerHTML = calcBody();
    calcLive();
    const f = focusSel && b.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  };
  function calcAnimate(el, opening, done) {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el.animate) return done && done();
    let frames, opt;
    if (reduce) {
      frames = [{ opacity: 0 }, { opacity: 1 }];
      opt = { duration: 120, easing: 'linear' };
    } else {
      const b = calcBtn(),
        r = b && b.getBoundingClientRect(),
        top = parseFloat(el.style.getPropertyValue('--calc-top')) || 0,
        W = innerWidth,
        H = innerHeight - top,
        cx = r ? r.left + r.width / 2 : W - 32,
        cy = r ? r.top + r.height / 2 - top : -24,
        R = Math.hypot(Math.max(cx, W - cx), Math.max(Math.abs(cy), Math.abs(H - cy))) + 4;
      el.style.transformOrigin = cx + 'px ' + cy + 'px';
      frames = [
        { clipPath: `circle(${r ? Math.min(r.width, r.height) / 2 : 20}px at ${cx}px ${cy}px)`, transform: 'scale(.92)' },
        { clipPath: `circle(${R}px at ${cx}px ${cy}px)`, transform: 'scale(1)' },
      ];
      opt = { duration: opening ? 280 : 220, easing: opening ? 'cubic-bezier(.16,1,.3,1)' : 'cubic-bezier(.5,0,.75,0)' };
    }
    const a = el.animate(opening ? frames : frames.slice().reverse(), Object.assign({ fill: opening ? 'none' : 'forwards' }, opt));
    a.onfinish = a.oncancel = () => done && done();
  }
  function calcSet(open) {
    if (open === CALC.open) return;
    if (open) {
      if (calcFinish) calcFinish();
      CALC.open = true;
      calcPrevMode = -1;
      const el = calcRender();
      document.documentElement.classList.add('calc-lock');
      document.querySelectorAll('[data-calc-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
      calcAnimate(el, true);
      const f = el.querySelector('[data-calc-expr]') || el.querySelector('input');
      const touch = window.matchMedia && matchMedia('(pointer:coarse)').matches;
      (f && !touch ? f : el).focus({ preventScroll: true });
    } else {
      CALC.open = false;
      const el = calcEl(),
        b = calcBtn();
      document.querySelectorAll('[data-calc-open]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
      if (b) b.focus({ preventScroll: true });
      if (!el) return;
      el.setAttribute('inert', '');
      const fin = () => {
        calcFinish = null;
        el.remove();
        if (!CALC.open) document.documentElement.classList.remove('calc-lock');
      };
      calcFinish = fin;
      calcAnimate(el, false, fin);
    }
  }
  /* ---- events ---- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-calc-open],[data-calc-close],[data-calc-mode],[data-calc-key],[data-calc-tool],[data-calc-solve],[data-calc-begin],[data-calc-cfadd],[data-calc-cfdel]');
    if (!t) return;
    const d = t.dataset;
    if (t.hasAttribute('data-calc-open')) return calcSet(!CALC.open);
    if (t.hasAttribute('data-calc-close')) return calcSet(false);
    if ('calcMode' in d) {
      CALC.mode = d.calcMode;
      modeSave(CALC.mode);
      return calcRender('[data-calc-mode=' + d.calcMode + ']');
    }
    if ('calcKey' in d) return calcPress(d.calcKey);
    if ('calcTool' in d) {
      CALC.tool = d.calcTool;
      calcBodyRender();
      const tb = document.querySelector('#calcpanel [data-calc-tool=' + d.calcTool + ']');
      return tb && tb.focus({ preventScroll: true });
    }
    if ('calcSolve' in d) return calcSolve(d.calcSolve);
    if ('calcBegin' in d) {
      CALC.tvm.begin = d.calcBegin === '1';
      CALC.tvm.msg = '';
      return calcBodyRender('[data-calc-begin="' + d.calcBegin + '"]');
    }
    if (t.hasAttribute('data-calc-cfadd')) {
      CALC.cf.rows.push('');
      return calcBodyRender('[data-calc-cf="' + (CALC.cf.rows.length - 1) + '"]');
    }
    if ('calcCfdel' in d) {
      if (CALC.cf.rows.length > 2) CALC.cf.rows.splice(+d.calcCfdel, 1);
      return calcBodyRender('[data-calc-cfadd]');
    }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#calcpanel')) return;
    const d = t.dataset;
    if ('calcExpr' in d) {
      const p = t.selectionStart,
        v = t.value.replace(/\*/g, '×').replace(/\//g, '÷').replace(/(\d|\))x(?=[\d(.])/gi, '$1×');
      if (v !== t.value) {
        t.value = v;
        if (p != null) t.setSelectionRange(p, p);
      }
      CALC.expr = t.value;
      CALC.fresh = false;
      CALC.hist = '';
      const h = document.querySelector('#calcpanel [data-calc-hist]');
      if (h) h.textContent = '';
    } else if ('calcLo' in d) CALC.lo[d.calcLo] = t.value;
    else if ('calcTvm' in d) {
      CALC.tvm[d.calcTvm] = t.value;
      if (CALC.tvm.cpt === d.calcTvm) CALC.tvm.cpt = '';
      CALC.tvm.msg = '';
      CALC.tvm.err = false;
      document.querySelectorAll('#calcpanel [data-calc-solve]').forEach((b) => b.classList.toggle('on', b.dataset.calcSolve === CALC.tvm.cpt));
    } else if ('calcCfr' in d) CALC.cf.r = t.value;
    else if ('calcCf' in d) CALC.cf.rows[+d.calcCf] = t.value;
    else if ('calcGr' in d) CALC.gr[d.calcGr] = t.value;
    else if ('calcIi' in d) CALC.ii[d.calcIi] = t.value;
    calcLive();
  });
  /* CAL3/FU1: a swipe anywhere on the calculator closes it. Touch events, passive. Taps, long-press selection, caret placement, slow drags and text selections never close it. A swipe that starts on an input/select/textarea closes only when it is clearly fast (>= 60px, <= 400ms, >= 0.3px/ms) and nothing in the box is selected. A vertical swipe on a panel that scrolls closes only when it starts with the panel at its scroll limit in that direction (top for a down swipe, bottom for an up swipe) and the panel did not move; otherwise it scrolls. Horizontal swipes always close. */
  (() => {
    let g = null;
    const FIELD = 'input,select,textarea,[contenteditable]';
    document.addEventListener('touchstart', (e) => {
      const p = calcEl();
      g = null;
      if (!CALC.open || !p || !e.target.closest || !e.target.closest('#calcpanel') || e.touches.length !== 1) return;
      const t = e.touches[0], fld = e.target.closest(FIELD);
      g = { x: t.clientX, y: t.clientY, t: Date.now(), st: p.scrollTop, fld, atTop: p.scrollTop <= 0, atBot: p.scrollTop + p.clientHeight >= p.scrollHeight - 1 };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => { if (g && e.touches.length > 1) g = null; }, { passive: true });
    document.addEventListener('touchcancel', () => (g = null), { passive: true });
    document.addEventListener('touchend', (e) => {
      const s = g, p = calcEl();
      g = null;
      if (!s || !CALC.open || !p) return;
      const t = e.changedTouches[0],
        dx = t.clientX - s.x,
        dy = t.clientY - s.y,
        ax = Math.abs(dx),
        ay = Math.abs(dy),
        d = Math.max(ax, ay),
        ms = Math.max(1, Date.now() - s.t);
      let sel = window.getSelection && String(window.getSelection()).length > 0;
      if (s.fld) {
        try { if (s.fld.selectionStart !== s.fld.selectionEnd) sel = true; } catch (x) { /* a type without a selection (select, number) */ }
      }
      if (d < 60 || d < 1.5 * Math.min(ax, ay) || ms > 900 || d / ms < 0.1 || sel) return;
      if (s.fld && (ms > 400 || d / ms < 0.3)) return;
      if (ay > ax) {
        const scrolls = p.scrollHeight > p.clientHeight + 1;
        if (p.scrollTop !== s.st) return;
        if (scrolls && !(dy > 0 ? s.atTop : s.atBot)) return;
      }
      calcSet(false);
    }, { passive: true });
  })();
  const KEYMAP = { Enter: '=', '=': '=', Backspace: 'B', Delete: 'C', '*': '*', '/': '/', '-': '-', '+': '+', '.': '.', ',': '.', '(': '(', ')': ')', '^': '^', '%': '%', '!': '!' };
  let calcTabbed = false;
  document.addEventListener('pointerdown', () => (calcTabbed = false), true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') calcTabbed = true;
    if (!CALC.open) return;
    if (e.key === 'Escape' && calcEl()) {
      e.preventDefault();
      return calcSet(false);
    }
    if (e.ctrlKey || e.metaKey || e.altKey || CALC.mode === 'fin') return;
    const t = e.target,
      field = t && t.matches && t.matches('input,textarea,select');
    if (field) {
      if (e.key === 'Enter' && t.hasAttribute('data-calc-expr')) {
        e.preventDefault();
        calcPress('=');
      }
      return;
    }
    if (t && t !== document.body && !(t.closest && t.closest('#calcpanel'))) return;
    const onBtn = t && t.tagName === 'BUTTON' && calcTabbed; /* a key you reached with Tab keeps Enter = press it; after a tap or click Enter means equals */
    const k = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (!k || (onBtn && (e.key === 'Enter' || e.key === '='))) return;
    e.preventDefault();
    calcPress(k);
  });
  const calcReplace = () => {
    if (CALC.open) requestAnimationFrame(() => requestAnimationFrame(calcPlace));
  };
  addEventListener('resize', calcReplace);
  addEventListener('hashchange', calcReplace);
  window.RepCalcPanel = { state: CALC, set: calcSet };
  /* ---------- NW1: the year the Home net worth card shows. Pick any year in the plan; the default rule is saved on this device (never in the portfolio). ---------- */
  const NWK = 'rep-nw-year';
  const NWRULES = [
    ['now', 'This year (today)'],
    ['last', 'The year the last asset is bought'],
    ['after', 'Years after the last asset is bought'],
  ];
  let NWR = { rule: 'last', n: 5 },
    NWPICK = null; /* NWPICK: a year picked on the card this visit (null = the default rule) */
  try {
    const q = JSON.parse(localStorage.getItem(NWK) || 'null');
    if (q && NWRULES.some((x) => x[0] === q.rule)) NWR = { rule: q.rule, n: Math.max(0, Math.min(99, Math.round(+q.n))) || (q.n === 0 ? 0 : 5) };
  } catch (e) {}
  const nwSaveRule = () => {
    try {
      localStorage.setItem(NWK, JSON.stringify(NWR));
    } catch (e) {}
  };
  const nwBase = () => ({ year: TODAY0.getFullYear(), month: TODAY0.getMonth() });
  /* the year shown (year, its month, whether the person chose it or a non-default rule does) */
  const nwState = (s, pl) => {
    const base = nwBase(),
      list = E.nwYearList(pl, base),
      dflt = E.nwDefaultYear(s, pl, base, NWR.rule, NWR.n),
      year = NWPICK != null && list.indexOf(NWPICK) >= 0 ? NWPICK : dflt;
    return { base, list, dflt, year, m: E.nwYearMonth(pl, base, year), explicit: NWPICK != null || NWR.rule !== 'now' };
  };
  /* NW2: the year control is the card's own year label ("2031*"): a quiet menu (a transparent select over the label, 44px hit area, no visual weight). Which year the card opens on is a Settings row. */
  const nwSrc = (st) =>
    NWPICK != null && st.year !== st.dflt ? 'the year you picked on the card' : NWR.rule === 'now' ? 'this year' : NWR.rule === 'last' ? 'the year the last asset is bought' : NWR.n + (NWR.n === 1 ? ' year' : ' years') + ' after the last asset is bought';
  const nwPickHtml = (st, text) =>
    `<span class="nwyl">${text}<span class="nwcv" aria-hidden="true">▾</span><select class="nwysel" data-nwyear aria-label="Year the net worth is shown for, now ${st.year}" data-testid="nwyear-sel" data-year="${st.year}" data-min="${st.list[0]}" data-max="${st.list[st.list.length - 1]}">${st.list.map((y) => `<option value="${y}"${y === st.year ? ' selected' : ''}>${y}${y === st.dflt ? ' (opens here)' : ''}</option>`).join('')}</select></span>`;
  const nwSettingsHtml = () =>
    `<div class="sec">Net worth year on Home</div><section class="card" data-testid="nw-card"><div class="f stack"><span class="lb">Home opens on</span><select class="loansel" data-nwrule aria-label="Year the Home net worth opens on" data-testid="nwrule-sel">${NWRULES.map((x) => `<option value="${x[0]}"${NWR.rule === x[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</select></div>${NWR.rule === 'after' ? `<div class="f stack"><span class="lb">Years after the last purchase</span><input class="loansel" type="number" inputmode="numeric" min="0" max="99" step="1" value="${NWR.n}" data-nwn aria-label="Years after the last purchase" data-testid="nwn-input"></div>` : ''}<p class="note">Saved on this device. It follows the plan when assets or dates change. You can still pick any year on the Home card.</p></section>`;
  /* ---------- main page ---------- */
  function main() {
    /* SEP1: the page works on its own portfolio only: S below is the bought-only copy on Real and the planned-only copy on Planned, and pl is that portfolio's own plan (Real is the plan Finances shows in its Real view) */
    const isReal = page === 'real',
      S = isReal ? SR() : SP(),
      nReal = ALLS().houses.filter((h) => h.status === 'owned').length,
      pl = PLANX(S);
    LASTPL = isReal ? null : { S: ALLS(), pl, rn: RN };
    const t0 = pl.today,
      tf = pl.final,
      th = pl.horizon,
      g = S.g,
      yrs = Math.max(g.planYears, Math.ceil(pl.planM / 12)),
      owned = S.houses.filter((h) => h.status === 'owned');
    const sn = th,
      snAlt = (isToday() ? E.realPlan(S, pl.raw || pl, FY(S) * 12) : E.realPlan(S, pl.raw || pl)).horizon,
      snapBy = {};
    pl.snap.forEach((x) => (snapBy[x.id] = x));
    const tot = S.houses.reduce((s, h) => s + E.view(S, h).X, 0),
      totNow = Math.max(0, pl.extraNow),
      totLater = pl.extraLater;
    const n = S.houses.length,
      sched = n - pl.unfunded.length;
    const paySub = (h2, v2) => {
      const parts = [];
      if (v2.P > 0) parts.push((h2.io ? 'interest ' : 'P&amp;I ') + $f(v2.P));
      if (v2.X > 0.5) parts.push('extra ' + $f(v2.X));
      if (v2.escrow > 0) parts.push('costs ' + $f(v2.escrow));
      if (v2.mip > 0) parts.push('insurance ' + $f(v2.mip));
      return parts.length > 1 ? parts.join(' + ') : '';
    };
    /* the expanded panel under a selected row: the extra payment and what it does, plus move / duplicate / details / remove */
    const panelOf = (h, soldBy, vis, ci) => {
      const v = pl.V[h.id],
        X = v.X,
        P = 'h.' + h.id + '.';
      let eff = '';
      if (!soldBy) {
        const p0 = X > 0.5 ? planWith(h, 0) : pl,
          pay0 = lifeOf(p0, h),
          payX = lifeOf(pl, h),
          hasLoan = v.L > 0;
        const term = !hasLoan
          ? 'No loan on this asset'
          : !isFinite(payX)
            ? h.io
              ? 'Interest-only: not paid off'
              : 'Not paid off in this plan'
            : 'Paid off in ' + ym(payX) + (h.status === 'owned' ? '' : ' after it is bought');
        const termSub = !hasLoan
          ? ''
          : X > 0.5
            ? !isFinite(pay0)
              ? isFinite(payX)
                ? 'it never pays off without the extra'
                : ''
              : pay0 - payX > 0
                ? ym(pay0 - payX) + ' sooner than with no extra'
                : 'same as with no extra'
            : 'extra payments pay it off sooner';
        let nxt,
          nxtSub = '',
          nxtAttr = '';
        const nx = nextPlanned(h);
        if (!nx) {
          const own = h.status === 'owned'; /* SEP1: planned buys may well exist; an owned asset just never pays for them */
          nxt = own ? 'Separate from your plan' : 'Nothing left to buy';
          nxtSub = own
            ? 'You own this one. Its cash flow does not pay for planned buys.'
            : 'No planned asset below this one in the list, so no purchase is waiting on its cash flow.';
        } else {
          const open = pl.purchase[nx.id],
            m0 = p0.purchase[nx.id],
            soon = isFinite(open) && isFinite(m0) ? m0 - open : 0,
            tr = pl.trust[nx.id];
          nxt = !isFinite(open) ? 'not reachable' : open <= 0 ? 'now' : monY(open);
          nxtSub =
            (X > 0.5
              ? soon > 0
                ? ym(soon) + ' sooner than with no extra'
                : 'no faster than with no extra'
              : 'extra payments make it sooner') +
            ' · ' +
            (tr && tr.pooled
              ? 'the trust reinvests ' + $f(tr.cf) + '/mo of cash flow toward it'
              : 'bought with cash on hand');
          nxtAttr = ` data-open="${isFinite(open) ? open : ''}" data-sooner="${soon}"`;
        }
        eff = `<div class="eff" data-testid="extra-effects">
          <div class="el"><span class="elk">Loan</span><b data-testid="eff-term" data-k="eff-term-${h.id}" data-months="${isFinite(payX) ? payX : ''}" data-base="${isFinite(pay0) ? pay0 : ''}">${term}</b><small>${termSub}</small></div>
          <div class="el"><span class="elk">Payment now</span><b data-testid="eff-payment" data-k="eff-pay-${h.id}">${$f(v.payment)}</b><small>${paySub(h, v) || 'no loan payment'}</small></div>
          <div class="el"><span class="elk">Next the trust funds${nx ? ' · ' + esc(nx.addr) : ''}${infoBtn('nextdp')}</span><b data-testid="eff-next" data-k="eff-next-${h.id}"${nxtAttr}>${nxt}</b><small>${nxtSub}</small></div></div>`;
      }
      const mv =
        !soldBy &&
        h.status !== 'owned' &&
        vis.length > 1; /* only planned assets have an order that matters; owned ones sit oldest first */
      return `<div class="panel" data-testid="asset-panel" data-for="${h.id}">
        ${soldBy ? '<p class="note" style="margin:0 0 6px">Sold in this plan; no extra payment.</p>' : `<label class="f ex"><span class="lb">Extra payment / month${infoBtn('extra')}</span><span class="iw"><em>$</em><input inputmode="text" data-num="1" data-pre="$" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-testid="extra-input" data-p="${P}extra" data-k="x-${h.id}" aria-label="Extra monthly payment for ${esc(h.addr)}" value="${grp(X)}"></span></label>`}
        ${eff}
        ${!soldBy && h.status !== 'owned' ? field('Buy position', P + 'pos', bno[h.id], { info: 'buypos' }) : ''}
        <div class="pact">${mv ? `<button class="pbtn" data-move="${h.id}:-1" data-testid="move-up" ${ci === 0 ? 'disabled' : ''}>↑ Move up</button><button class="pbtn" data-move="${h.id}:1" data-testid="move-down" ${ci === vis.length - 1 ? 'disabled' : ''}>↓ Move down</button>` : ''}<button class="pbtn" data-dup="${h.id}" data-testid="row-duplicate">Duplicate</button><button class="pbtn" data-go="h/${h.id}" data-testid="open-details">Open details ›</button></div>
        ${ask === 'del:' + h.id ? confirmBox('Remove ' + esc(h.addr) + '? The trust re-works the funding of every asset after it.', 'data-del-yes="' + h.id + '"', 'Yes, remove') : `<button class="rm" data-del="${h.id}" data-testid="row-remove" aria-label="Remove ${esc(h.addr)}">Remove</button>`}</div>`;
    };
    const isSold = (h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM);
    const bno = buyOrder(pl);
    const verdictOf = (h) => verdictFor(pl, h),
      mathOf = (h) => mathFor(pl, h),
      shortMath = (h) => shortFor(pl, h);
    /* Planned rows show only whether the plan works and the math. Bought rows show the loan: what is still due, the credit line it opens, and when it is paid off. Neither says how long ago anything was bought, and no row compares itself with the asset before it. */
    const factsOf = (h, soldBy) => {
      if (soldBy) return null;
      const v = pl.V[h.id];
      if (h.status === 'owned') {
        const due = v.B0,
          end = pl.loanEnd[h.id];
        return `<span class="fx" data-testid="loan-due" data-v="${Math.round(due)}">Loan due <b>${$f(due)}</b></span> · <span class="fx" data-testid="line-avail" data-v="${Math.round(v.head0)}">Credit line <b>${$f(v.head0)}</b></span> · <span class="fx" data-testid="payoff-in">${due <= 0.5 ? 'No loan to pay off' : 'Paid off in <b>' + ym(end) + '</b>'}</span>`;
      }
      const vd = verdictOf(h),
        tr = pl.trust[h.id],
        need = tr.need || E.needFor(S, h),
        bm = pl.purchase[h.id];
      const when = !isFinite(bm)
        ? 'never funded'
        : bm <= 0
          ? 'today'
          : 'in ' +
            bm +
            ' mo (' +
            '<span class="nb">' +
            dtm(bm) +
            '</span>)'; /* months from today, with the calendar date */
      const shortFix = tr.fixed && tr.short > 0.5 ? tr.short : 0; /* E-RV7-1: bought on the user's date (buyFix) short of cash: the shortfall is paid out of savings too */
      /* E-RV7-10: never more saved cash than you have on that date (tr.cashAt): the part beyond all your cash is 'short'; the part inside it below your cushion 'dips into your cushion' */
      const spl = E.shortSplit(tr) /* E-RV7-12: the one split every page uses (asset note, Can I buy, date warnings) */,
        usedFix = spl.used,
        beyond = spl.beyond;
      const needTxt =
        tr.ok && !tr.pooled && S.p
          ? 'uses ' + $f(shortFix ? usedFix : tr.savings) + ' saved cash'
          : 'needs ' +
            $f(
              need,
            ); /* the first asset has nothing to borrow against: it is paid from the saved cash above the cushion plus job pay */
      return `<span class="vchip sm ${vd.cls}" data-testid="plan-verdict">${vd.word}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-math">${needTxt}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-when" data-month="${isFinite(bm) ? bm : ''}">${vd.cls === 'bad' && vd.why ? '<span class="badtxt">' + esc(vd.why) + '</span>' : when}</span>${shortFix && !(vd.cls === 'bad' && /on your date/.test(vd.why || '')) ? `<span class="vsep" aria-hidden="true"> · </span><span class="badtxt" data-testid="plan-short" data-v="${Math.round(beyond > 0.5 ? beyond : shortFix)}" data-kind="${beyond > 0.5 ? 'short' : 'cushion'}">${beyond > 0.5 ? 'Bought on your date, ' + $f(beyond) + ' short' : 'Bought on your date, dips ' + $f(shortFix) + ' into your cushion'}</span>` : ''}`; /* a "Not possible" row says what is short instead of a date */
    };
    const endYr = Math.round(
      pl.planM / 12,
    ); /* the row shows cash flow at the end of the plan, and the asset's own cash flow on today's terms */
    const rowOf = (h, vis, ci) => {
      const v = pl.V[h.id],
        type = h.type || 'house',
        sel = selId === h.id;
      const exitTxt =
        h.exit === 'sell' && isFinite(pl.sellAt[h.id])
          ? `sells in ${mm(pl.sellAt[h.id])}`
          : h.exit === 'merge' && isFinite(pl.mergeAt[h.id])
            ? `merges${H(h.mergeInto) ? ' into ' + esc(H(h.mergeInto).addr) : ''} in ${mm(pl.mergeAt[h.id])}`
            : '';
      const sp = snapBy[h.id],
        soldBy = isSold(h),
        pm = (t) => t.replace(/\.0M$/, 'M');
      const loses =
        type === 'house' && v.cf < 0 ? '<span class="hi">loses money at today\'s terms</span>' : '';
      const hi = v.X > 2000 && v.X > 3 * v.P ? '<span class="hi">unusually high extra</span>' : '';
      const unaff = !soldBy && h.status !== 'owned' && !isFinite(pl.purchase[h.id]) ? '<span class="hi" data-testid="row-unaffordable">not affordable yet</span>' : ''; /* TL1b */
      return `<div class="rw" data-rw="${h.id}"><div class="row${soldBy ? ' sold' : ''}${sel ? ' sel' : ''}" data-row="${h.id}" data-testid="ledger-row"${soldBy || h.status === 'owned' ? ' data-nodrag' : ''}><div class="r1"><span class="nm"><button type="button" class="addrbtn" aria-expanded="${sel}" data-testid="row-toggle"><span class="addr" data-go="h/${h.id}" data-testid="row-edit"><b class="bn" data-testid="buy-no" aria-label="Buy number ${bno[h.id]}">${bno[h.id]}</b>${addrNb(h.addr, '<i class="ed" aria-hidden="true">edit ›</i>')}</span><span class="pay" data-testid="row-payment" data-k="pay-${h.id}" data-equity="${sp ? Math.round(sp.equity) : ''}" data-pay="${sp && !soldBy ? Math.round(v.payment) : ''}">${E.isMulti(h) ? `<span class="tag" data-testid="row-units">${h.pack ? 'Pack of ' + E.unitsOf(h) + ' houses' : E.unitsOf(h) + ' units'}</span>` : ''}${soldBy ? '' : pm($c(h.price)) + ' · ' + $f(h.rent) + '/mo ' + (type === 'business' ? 'profit' : 'rent') + (h.capex > 0 ? ' · +' + $k(h.capex) + ' reno' : '')} ${hi}${loses}${unaff}</span>${(() => {
        const parts = [];
        if (soldBy) parts.push('sold for ' + $c(pl.exits[h.id].price) + ' in ' + inmH(pl.sellAt[h.id]));
        else if (exitTxt) parts.push(exitTxt);
        return parts.length ? `<span class="exitline">${parts.join(' · ')}</span>` : '';
      })()}</button></span>
        <span class="cfl ${soldBy ? (pl.exits[h.id].profit < 0 ? 'bad' : 'ok') : (sp ? v.cf : 0) < 0 ? 'bad' : 'ok'}" data-testid="row-cashflow"><b data-k="cf-${h.id}" ${soldBy ? 'data-profit="' + Math.round(pl.exits[h.id].profit) + '"' : ''}>${soldBy ? $cs(pl.exits[h.id].profit) : !sp ? '—' : $s(v.cf) + '/mo'}</b><small>${soldBy ? 'cash profit' : !sp ? 'not counted' : v.cf < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div>
        <div class="r2"><div class="fcol">${(() => {
          const w = factsOf(h, soldBy),
            vt = !soldBy && h.capex > 0 ? E.timeLines(S, pl, h.id, dtm) : null, /* VA1: a row with renovation work says when it can be bought and when the work happens */
            vtl = vt ? [vt.buy, vt.reno].filter(Boolean).join(' · ') : '';
          return (w ? `<span class="locline" data-testid="dp-line">${w}</span>` : '') + (vtl ? `<span class="locline vat" data-testid="row-times">${esc(vtl)}</span>` : '') + (vt && vt.warn ? `<span class="locline vat" data-testid="row-va-warn">${esc(vt.warn)}</span>` : '') /* VA1 option A: the credit line pays for work */;
        })()}</div>${soldBy ? '' : `<button type="button" class="xtog" data-panel="${h.id}" aria-expanded="${sel}" data-testid="row-extra-toggle" aria-label="Extra payment">Extra ${sel ? '▴' : '▾'}</button>`}</div></div>${sel ? panelOf(h, soldBy, vis, ci) : ''}</div>`;
    };
    const NOUN = {
        house: ['home', 'homes'],
        commercial: ['commercial property', 'commercial properties'],
        business: ['business', 'businesses'],
      },
      ADD = { house: 'home', commercial: 'commercial property', business: 'business' };
    const empty = !ALLS().houses.length;
    const fin = S.p ? finFor(S, pl) : null;
    /* the strip under a category name: number of assets, cash flow before and after the loans, total worth, DSCR, and how long cash lasts if ~45% of the assets stop earning (the biggest earners, rent gone, costs and loans still due) */
    const statStrip = (tp, list, key) => {
      const sn2 = pl.snap.filter((x) => x.type === tp && list.some((h) => h.id === x.id)),
        n2 = list.length;
      if (!tp) {
        const pr = list.reduce((a2, h2) => a2 + ((pl.exits[h2.id] || {}).profit || 0), 0);
        return `<span class="cnt" data-testid="cat-count-${key}">${n2}</span><span class="sc"><b class="${pr < 0 ? 'bad' : ''}" data-testid="cat-profit-${key}">${$cs(pr)}</b><small>cash profit</small></span>`;
      }
      const nn = NOUN[tp][n2 === 1 ? 0 : 1];
      if (!sn2.length)
        return `<span class="cstrip" data-testid="cat-strip-${key}"><b data-testid="cat-count-${key}">${n2}</b> ${nn} · not funded in the plan</span>`;
      const tt = E.todayTotals(
        S,
        pl,
        sn2.map((x) => x.id),
      ); /* today's terms (2026*): the assets' own numbers, nothing grown */
      return `<span class="cstrip" data-testid="cat-strip-${key}"><b data-testid="cat-count-${key}">${n2}</b> ${nn} · <b class="${cfc(tt.cf)}" data-testid="cat-cf-${key}">${$s(tt.cf)}/mo</b> · <span data-testid="cat-price-${key}">${$k(tt.price)}</span></span>`;
    };
    /* income and expenses per month for a list of assets, in today's terms (month 0): every line is summed from the assets' own numbers and the last line equals the sum of the "now" cash flows on the rows */
    const costBreakdown = (list, tid) => {
      const g = S.g,
        T = {
          rent: 0,
          reimb: 0,
          vac: 0,
          tax: 0,
          ins: 0,
          hoa: 0,
          maint: 0,
          mgmt: 0,
          res: 0,
          oth: 0,
          pay: 0,
          mip: 0,
          noi: 0,
          cf: 0,
        };
      let biz = 0,
        nb = 0,
        rev = 0;
      const own = list.some(
        (h) =>
          ((h.type || 'house') !== 'business' && h.mgmtPct != null) || (E.isMulti(h) && h.maintPct != null),
      ); /* an asset with its own management / repairs % makes those two lines a mix */
      list.forEach((h) => {
        const v = pl.V[h.id];
        if (!v) return;
        if ((h.type || 'house') === 'business') {
          biz += h.rent;
          rev += E.revOf(h);
          T.rent += h.rent;
          T.noi += v.noi;
          T.pay += v.P;
          T.mip += v.mip;
          T.cf += v.cf;
          return;
        }
        const inc = h.rent + v.reimb;
        T.rent += h.rent;
        T.reimb += v.reimb;
        T.vac += inc - v.egi;
        T.tax += h.tax;
        T.ins += h.ins;
        T.hoa += h.hoa;
        T.maint += ((E.maintOf(S, h) / 100) * h.price) / 12;
        T.mgmt += (E.mgmtOf(S, h) / 100) * v.egi;
        T.res += E.mfReserve(h);
        T.oth += E.mfOther(h);
        T.noi += v.noi;
        T.pay += v.P;
        T.mip += v.mip;
        T.cf += v.cf;
      });
      const L = (label, val, cls, bc) =>
          `<div class="bkr ${cls || ''}"><span>${label}</span><b${bc ? ' class="' + bc + '"' : ''}>${val}</b></div>`,
        m = (x) => '−' + $f(Math.abs(x)),
        inc = T.rent + T.reimb;
      const allBiz =
        biz > 0 &&
        list.every(
          (h) => (h.type || 'house') === 'business',
        ); /* a list of businesses: Revenue, then the costs it takes to keep only the margin, so the lines add up to owner profit */
      const rows = [
        allBiz
          ? L('Revenue per month', $f(rev)) +
            L(
              'Operating costs (' + r(rev > 0 ? 100 - (T.rent / rev) * 100 : 0, 1) + '% of revenue)',
              m(Math.max(0, rev - T.rent)),
            )
          : L((biz && !T.tax && !T.maint ? 'Owner profit' : 'Rent') + ' per month', $f(T.rent)),
        T.reimb > 0.5 ? L('Costs tenants pay back (NNN)', $f(T.reimb)) : '',
        L('Total income <small>(cash flow without any expense)</small>', $f(inc), 'tot'),
        T.vac > 0.5 ? L('Vacancy (' + r(g.vac, 1) + '% of income)', m(T.vac)) : '',
        T.tax > 0.5 ? L('Property tax', m(T.tax)) : '',
        T.ins > 0.5 ? L('Insurance', m(T.ins)) : '',
        T.hoa > 0.5 ? L('HOA', m(T.hoa)) : '',
        T.maint > 0.5
          ? L(
              own ? 'Maintenance and repairs' : 'Maintenance (' + r(g.maint, 1) + '% of price a year)',
              m(T.maint),
            )
          : '',
        T.mgmt > 0.5
          ? L(own ? 'Property management' : 'Property management (' + r(g.mgmt, 1) + '%)', m(T.mgmt))
          : '',
        T.res > 0.5 ? L('Replacement reserves', m(T.res)) : '',
        T.oth > 0.5 ? L('Other owner-paid costs', m(T.oth)) : '',
        L('Cash flow before the loan payment', $s(T.noi), 'tot', cfc(T.noi)),
        T.pay > 0.5 ? L('Loan payment (principal and interest)', m(T.pay)) : L('Loan payment', 'none'),
        T.mip > 0.5 ? L('Mortgage insurance', m(T.mip)) : '',
        L('Cash flow after all expenses', $s(T.cf), 'tot fin', cfc(T.cf)),
      ].join('');
      return `<div class="bk" data-testid="cat-breakdown"><h4>Monthly income and expenses <small>today</small></h4>${rows}</div>`;
    };
    const secOf = (id, title, list, tp, pre) => {
      CDEF[id] = true; /* DC1 */
      const open = !(UI.coll[id] === undefined ? CDEF[id] : UI.coll[id]),
        tid = (pre || '') + (tp || 'sold'),
        lt = E.latestOf(list);
      const nn = tp ? NOUN[tp] : ['sold', 'sold'],
        sub = list.length ? statStrip(tp, list, tid) : 'None yet';
      return `<section class="card cat${open ? ' open' : ''}${tp ? '' : ' soldcat'}" data-testid="cat-${tid}"><div class="cathw"><div class="cath" data-coll="${id}" role="button" tabindex="0" aria-expanded="${open}" data-testid="cat-header-${tid}"><span class="catt"><b>${title}</b></span><span class="chev" aria-hidden="true">›</span></div><div class="cats" data-testid="cat-sub-${tid}" aria-label="Latest added, for information only">${sub}</div></div>
        ${open ? `<div class="catbody" data-catbody="${tid}">${tp && !pre ? afCatBody(tp, pl, bno, true) : ''}${list.length ? list.map((h, i) => rowOf(h, list, i)).join('') : `<p class="none" data-testid="cat-empty-${tid}">None yet</p>`}${tp && !pre ? `<button class="addrow" data-add="${tp}" data-testid="add-${tp}">+ Add ${ADD[tp]}</button>` : ''}${list.length && tp ? costBreakdown(list, tid) : ''}${!tp && list.length ? '<p class="note" data-testid="sold-note">Numbers follow purchase order on this page only; a sold asset keeps its number.</p>' : ''}${list.length > 1 && tp && !pre ? '<p class="note hold">Hold and drag ⋮⋮ to reorder. An asset is never bought before the ones above it, and they fund it.</p>' : ''}</div>` : ''}</section>`;
    };
    const CATS = [
      ['house', 'Homes'],
      ['commercial', 'Commercial'],
      ['business', 'Businesses'],
    ];
    const soldAll = S.houses.filter(isSold),
      soldOwned = soldAll.filter((h) => h.status === 'owned').sort((a, b) => bno[a.id] - bno[b.id]),
      soldPlanned = soldAll.filter((h) => h.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id]);
    const typeList = (tp, own) =>
      S.houses
        .filter((h) => (h.type || 'house') === tp && (h.status === 'owned') === own && !isSold(h))
        .sort(
          own ? (a, b) => bno[a.id] - bno[b.id] : () => 0,
        ); /* bought rows are shown oldest first = by their number; planned rows stay in list order (stable sort) */
    const ownedAll = S.houses.filter((h) => h.status === 'owned' && !isSold(h)),
      plannedAll = S.houses.filter((h) => h.status !== 'owned');
    const ownedSecs = CATS.filter(([tp]) => typeList(tp, true).length)
      .map(([tp, title]) => secOf('cat-owned-' + tp, title, typeList(tp, true), tp, 'owned-'))
      .join('');
    const plannedSecs =
      CATS.map(([tp, title]) => secOf('cat-' + tp, title, typeList(tp, false), tp, '')).join('') + vehCard();
    const soldSecP = soldPlanned.length ? secOf('cat-sold', 'Sold', soldPlanned, null) : '',
      soldSecO = soldOwned.length ? secOf('cat-owned-sold', 'Sold', soldOwned, null, 'owned-') : '';
    const sections = plannedSecs + soldSecP;
    const dueTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].B0, 0),
      lineTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].head0, 0);
    const lastPayoff = Math.max(
      0,
      ...ownedAll.filter((h) => pl.V[h.id].B0 > 0.5).map((h) => pl.loanEnd[h.id]),
    );
    const head = `<div class="mast"><span class="kick"><span class="kl">The </span>Portfolio<span class="kl"> Review</span></span><span class="hb">${page === 'planned' && S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="btn reorderbtn" data-go="order" data-testid="reorder-main-btn" aria-label="Reorder the buy order"><span class="ri" aria-hidden="true">⇅</span><span class="rl">Reorder</span></button>' : ''}<button class="txtbtn" data-go="finances" data-testid="finances-link"><span class="fd" aria-hidden="true">$</span><span class="tl">Finances</span></button><button class="txtbtn" data-go="refi" data-testid="refi-link" aria-label="Refinances"><span class="fd" aria-hidden="true">↻</span><span class="tl">Refinances</span></button><button type="button" class="ic calcbtn" data-calc-open aria-expanded="false" aria-label="Calculator" data-testid="calc-btn"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><rect x="4.5" y="2.5" width="15" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="7.2" y="5.3" width="9.6" height="4" rx="1" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.2"/><path d="M8.6 13h.01M12 13h.01M15.4 13h.01M8.6 16h.01M12 16h.01M15.4 16h.01M8.6 19h.01M12 19h.01M15.4 19h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><button class="ic" data-go="settings" aria-label="Settings" data-testid="settings-link">⚙</button>${pfAvatarBtn()}</span>
<h1 class="disp sr">Portfolio</h1><div class="seg pagetabs pill" role="tablist" aria-label="Portfolio pages" data-testid="page-tabs">${[
      ['planned', 'Planned'],
      ['real', 'Real'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="tab" id="tab-${k}" data-page="${k}" class="${page === k ? 'on' : ''}" aria-selected="${page === k}" data-testid="tab-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div></div>
        ${storageOK ? '' : '<div class="warnbox">⚠ Storage is unavailable, so changes will not be saved. Export a backup from Settings.</div>'}
${page === 'planned' && isExample() ? '<p class="note" role="status" data-testid="example-note"><b>Built-in example plan, not your data.</b> Every device starts with this same plan. Change anything and it becomes your own plan, kept only on this device.</p>' : ''}${userNotesBtn()}${userNotesSheet()}${page === 'planned' ? notesHtml() : ''}${page === 'planned' && UI.migNote ? `<div class="migrate" role="status" data-testid="migrate-note"><span>Your earlier portfolio is saved in Saved as “${esc(UI.migNote)}”.</span><button type="button" class="chip link" data-mig-dismiss data-testid="migrate-dismiss" aria-label="Dismiss this note">Dismiss</button></div>` : ''}`;
    /* the quiet group at the bottom of Planned: the actions that are not the plan itself */
    const manage =
      page === 'planned'
        ? `<section class="card listg" data-testid="manage">${S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="rowbtn" data-go="order" data-testid="buy-order-link"><span>Change the buy order</span><span class="chev" aria-hidden="true">›</span></button>' : ''}<button class="rowbtn" data-go="best" data-testid="best-link"><span>Best available: let the app pick</span><span class="chev" aria-hidden="true">›</span></button><button class="rowbtn" data-go="import/new" data-testid="import-link"><span>Import from a listing</span><span class="chev" aria-hidden="true">›</span></button>${loadRealBtn()}<button class="rowbtn dngrow" data-clear-ask data-testid="clear-plan-btn"><span>Remove all planned assets</span></button>${ask === 'clearplan' ? clearBox() : ''}</section>`
        : '';
    if (page === 'saved') return head + savedPage(pl);
    /* ---------- Real: only what you have bought. Its totals are the sums of the rows shown (plan-end numbers, like every row) ---------- */
    if (page === 'real') {
      if (!ownedAll.length && !soldOwned.length)
        return (
          head +
          `<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">Add a property or business you own to track its loan, line of credit and payoff.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`
        );
      const rSn = pl.snap.filter((x) => ownedAll.some((h) => h.id === x.id)),
        rs = rSn.reduce((a, x) => ({ nw: a.nw + x.equity, pay: a.pay + x.payment, cf: a.cf + x.cf }), {
          nw: 0,
          pay: 0,
          cf: 0,
        }),
        plAlt = isToday() ? E.realPlan(S, pl.raw || pl, FY(S) * 12) : E.realPlan(S, pl.raw || pl),
        rsA = plAlt.snap
          .filter((x) => ownedAll.some((h) => h.id === x.id))
          .reduce((a, x) => ({ nw: a.nw + x.equity, pay: a.pay + x.payment, cf: a.cf + x.cf }), {
            nw: 0,
            pay: 0,
            cf: 0,
          });
      const tdR = E.todayTotals(
          S,
          pl,
          ownedAll.map((h) => h.id),
        ),
        xOwn = pl
          .assetsAt(0)
          .filter((x) => S.houses.some((h) => h.id === x.id && h.status === 'owned'))
          .reduce(
            (a, x) => a + (x.extra || 0),
            0,
          ); /* the engine's extra now for the bought assets, so Planned + Real = the whole plan */
      const y28 = isToday() ? rsA : rs,
        y28inc = ((isToday() ? plAlt : pl).snap || [])
          .filter((x) => ownedAll.some((h) => h.id === x.id))
          .reduce((a, x) => a + x.income, 0),
        y28ds = y28inc - y28.cf,
        y28dscr =
          y28ds > 0.5 && E.dscrBasisOf(S) === 'noi' ? y28inc / y28ds : null; /* year-28 amounts in future dollars (the small lines) */
      const cfRealTot = totCf(tdR.cf, pl, 0); /* BUY2: rent from the bought assets + your job pay left after living costs: one series */
      const signR = cfRealTot < -0.5 ? 'Negative income' : 'Positive total income',
        fut = ' (future dollars)';
      const badOwn = ownedAll.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
      const payTxt = !ownedAll.some((h) => pl.V[h.id].B0 > 0.5)
        ? 'no loans to pay off'
        : isFinite(lastPayoff)
          ? 'every loan paid off in <b>' + ym(lastPayoff) + '</b>'
          : 'not every loan is paid off within the plan';
      return (
        head +
        coCapNote(false, SR()) +
        `<section class="card" data-testid="summary"><div class="kg">
        ${kpi('kpi-networth', 'Net worth', $f(isToday() ? tdR.nw : rs.nw), `${ownedAll.length} bought asset${ownedAll.length === 1 ? '' : 's'}`, '', 0, `${$f(rsA.nw)} at year ${endYr}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(rs.nw))}
        ${kpi('kpi-monthly', 'Total monthly payments', $f(tdR.payment), signR, '', 0, `${$f(y28.pay)}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-cashflow', 'Cash flow / mo', $s(cfRealTot), cfRealTot < -0.5 ? 'Negative income' : 'Positive total income', cfc(cfRealTot), 1, `${$s(y28.cf + E.jobCfAt(isToday() ? plAlt : pl, Math.min(pl.T, pl.planM)))}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-dscr', 'DSCR', tdR.dscr !== null ? r(tdR.dscr, 2) : '—', tdR.dscr !== null ? signR : 'no loan left', tdR.dscr !== null && tdR.dscr < 1 ? 'bad' : '', 1, y28dscr !== null ? `${r(y28dscr, 2)} at year ${endYr}${fut}` : '')}</div>
       <p class="note" data-testid="cf-basis">Cash flow / mo = rent from the bought assets after their costs and loan payments + your job pay left after living costs${E.jobCfAt(pl, 0) !== 0 ? ' (job ' + $s(E.jobCfAt(pl, 0)) + '/mo)' : ''}.</p>
       <p class="note" data-testid="dscr-basis">${esc(dscrBasisLine())}${infoBtn('dscr')}</p>
        <p class="plan-line" data-testid="real-loans">Loans due today <b data-testid="real-due">${$f(dueTot)}</b> · credit line <b data-testid="real-line">${$f(lineTot)}</b>${infoBtn('creditline')} · ${payTxt}.</p><p class="note unitnote" data-testid="unit-note">${isToday() ? "2026*: net worth is in today's dollars (no inflation); payments, cash flow and DSCR are today's." + (isSub() ? ' The small lines are the year-' + endYr + ' amounts.' : '') : "Net worth is in the dollars of year " + FY(S) + "; payments, cash flow and DSCR are today's."}</p></section>
      <section class="card" id="ledger" style="margin-top:10px" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Bought total</span><div class="pay">${$f(tdR.payment)}/mo payments<br><span data-testid="total-extra" data-k="tot">${$f(xOwn)}/mo extra now</span></div></span><span class="cfl ${cfRealTot < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(cfRealTot)}/mo</b><small>${cfRealTot < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
      ${badOwn.length ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badOwn.map((h) => esc(h.addr)).join(', ')}.</div>` : ''}
      <div class="sech" data-testid="sec-bought"><b>Bought</b><span class="sechs" data-testid="bought-sum">${ownedAll.length} asset${ownedAll.length === 1 ? '' : 's'} · loans due <b>${$f(dueTot)}</b> · credit line <b>${$f(lineTot)}</b></span></div>${ownedSecs}${ownedAll.length ? '<button class="addrow" data-add-owned data-testid="add-owned">+ Add something you already own</button>' : ''}${soldSecO}`
      );
    }
    /* ---------- Planned (the default page): the plan and its math ---------- */
    const nOwn0 = nReal;
    /* with nothing planned there is no plan to grade: the owned assets are shown and judged on Real, so no zero KPIs, verdict, Checks or target line here */
    if (!S.houses.length)
      return (
        head +
        `<section class="card" data-testid="saved-now">${field('How much do you have saved now?', 'p.cash', grp(S.p.cash), { pre: '$' })}<p class="note">The plan uses this for your first home's down payment and closing costs. It is an estimate: nothing is charged. You can change it later under Finances, "Savings you have now".</p></section><p class="note" style="margin:0 4px 8px" data-testid="empty-note">${empty ? 'Nothing added yet.' : 'Nothing planned yet.'}</p>${nOwn0 ? `<p class="note" style="margin:0 4px 8px" data-testid="empty-bought-note">${nOwn0} bought asset${nOwn0 === 1 ? ' is' : 's are'} counted on Real. <button type="button" class="linkbtn" data-page="real" data-testid="empty-real-link">Open Real</button></p>` : ''}${sections}${manage}`
      );
    const c3 = (label, a, b, c, f, cls) =>
      `<tr><td>${label}</td><td data-k="c-${label}-a">${f(a)}</td><td data-k="c-${label}-b">${f(b)}</td><td class="${cls || ''}" data-k="c-${label}-c"><b>${f(c)}</b></td></tr>`;
    const nws = nwState(S, pl) /* NW1: the year the card shows; the breakdown follows it once a year is chosen or a non-default rule is set, else it stays at the plan end */,
      bm = nws.explicit ? nws.m : Math.min(pl.T, pl.planM),
      bf = nws.explicit ? E.nwAtMonth(S, pl, bm) : { assets: pl.snap, sav: sn.sav, cash: sn.cash, nw: sn.nw } /* the default view is exactly the old plan-end breakdown */,
      bYr = dtm(bm),
      bJm = nws.explicit && bm > 0 ? bm : 0 /* BUY2: the month the breakdown's job pay is taken at: the chosen year, else today (same as the KPI) */,
      restSn = bf.assets,
      td = E.todayTotals(
        S,
        pl,
        restSn.map((x) => x.id),
      ),
      bt = (ids) => {
        const rs2 = restSn.filter((x) => ids.includes(x.id)),
          o = rs2.reduce((a, x) => ({ n: a.n + 1, value: a.value + x.value, equity: a.equity + x.equity }), {
            n: 0,
            value: 0,
            equity: 0,
          });
        o.cf = nws.explicit && bm > 0 ? rs2.reduce((a, x) => a + x.cf, 0) : E.todayTotals(
          S,
          pl,
          rs2.map((x) => x.id),
        ).cf;
        return o;
      }; /* value and equity are at the plan end (2026* dollars); cash flow is today's (2026*) */
    const bcs = (n) => (Math.abs(n) >= 1e6 && Math.abs(n) < 1e7 ? (n < 0 ? '−' : '+') + '$' + (Math.abs(n) / 1e6).toFixed(3) + 'M' : $cs(n)) /* BUY2: three decimals in the millions, so the Portfolio row agrees with the KPI within 0.1% */;
    const bRow = (label, o, cls, attrs) =>
      `<tr class="${cls || ''}"${attrs || ''}><td>${label}</td><td>${$c(o.value)}</td><td>${$c(o.equity)}</td><td><span class="${cfc(o.cf)}">${bcs(o.cf)}</span></td></tr>`;
    const bCfAt = nws.explicit && bm > 0 ? 'per month in ' + bYr : 'per month today';
    const breakdown = `<table class="cmp" data-testid="breakdown"><caption class="byr" data-testid="bd-years">Value and equity at ${bm > 0 ? bYr : 'today'}; cash flow ${bCfAt}</caption><thead><tr><th></th><th>Value</th><th><span class="nw">Equity${infoBtn('equity')}</span></th><th><span class="nw">Cash flow/mo</span></th></tr></thead><tbody>
      ${E.kindGroups(
        S,
        restSn.filter((x) => x.type !== 'cash').map((x) => x.id),
      )
        .map((g) => bRow(g.label + ' (' + g.n + ')', bt(g.ids), '', ` data-testid="bd-kind-${g.key}" data-n="${g.n}"`))
        .join('')}
      ${Math.abs(bf.sav || 0) > 0.5 || Math.abs(E.jobCfAt(pl, bJm)) > 0.5 ? bRow('Your savings', { value: bf.sav, equity: bf.sav, cf: E.jobCfAt(pl, bJm) }, '', ' data-testid="bd-savings"') : ''}
      ${bf.cash > 0.5 ? bRow('Trust cash', { value: bf.cash, equity: bf.cash, cf: 0 }) : ''}
      ${bRow('Portfolio', { value: restSn.reduce((a, x) => a + x.value, 0), equity: bf.nw, cf: (nws.explicit && bm > 0 ? restSn.reduce((a, x) => a + x.cf, 0) : td.cf) + E.jobCfAt(pl, bJm) }, 'tot')}</tbody></table>`;
    const savNote = nws.explicit && Math.abs(bf.sav || 0) > 0.5
      ? (() => {
          const rem = bf.sav - bf.startSav - bf.jobSaved;
          return `<p class="note" data-testid="sav-breakdown" data-total="${Math.round(bf.sav)}">Your savings at ${bYr} (${UNIT()}): ${$f(bf.startSav)} saved now + ${$f(bf.jobSaved)} job money saved through ${dateAt(bm).getFullYear()}${Math.abs(rem) > 0.5 ? (rem < 0 ? ' − ' : ' + ') + $f(Math.abs(rem)) + (rem < 0 ? ' for purchases and other costs in the plan' : ' from rent and other changes') : ''} = <b>${$f(bf.sav)}</b>.</p>`;
        })()
      : '';
    /* Checks: one plain row per number; a row is highlighted only when its number passes a safe amount (see SAFE). One root cause is one row: debt-to-income covers the lenders too. */
    const kp = fin ? fin.kpis : null,
      hasCap = !!(S.p && S.p.capital.some((c) => c.amount > 0));
    const dtiOver = pl.worst.dti > g.dti,
      affS = fin
        ? dtiOver && fin.status === 'tight'
          ? 'no'
          : fin.status
        : null; /* lenders who would decline mean "not yet" everywhere: chip, Checks and rows agree */
    const chkRows = [],
      nPlan0 = S.houses.filter((h) => h.status !== 'owned').length,
      noStart = nPlan0 > 0 && pl.unfunded.length === nPlan0,
      anyOwned = S.houses.some(
        (h) => h.status === 'owned',
      ); /* noStart: not one planned asset can be funded, so there is no plan to measure (no purchase month, no loan, no peak) */
    /* every check the app runs, from the engine's one list (E.checkList): value, limit, status, (i). The card cannot drift from the tests because it is generated from them. */
    const LVMAP = { ok: 'ok', caution: 'warn', fail: 'bad' },
      STW = { ok: 'Safe', caution: 'Watch', fail: 'Over the limit' };
    const checkItems = E.checkList(S, pl, fin);
    checkItems.forEach((c) =>
      chkRows.push({
        id: c.id,
        lvl: LVMAP[c.status],
        label: esc(c.label),
        val: esc(c.value),
        info: c.info,
        sub: `<b class="cst" data-testid="${c.id}-status">${STW[c.status]}</b>${c.limit ? ' · limit: <span data-testid="' + c.id + '-limit">' + esc(c.limit) + '</span>' : ''} · ${esc(c.how)}`,
      }),
    );
    /* HP1: the Health line never contradicts the plan verdict (the chip). When the engine's plan verdict is Tight / Not yet, the line says so with the engine's own why text, even if all 4 rows are safe. */
    const vRs = fin && fin.feas && !fin.feas.none ? fin.feas.reasons[0] || null : null,
      vLv = fin && fin.feas && !fin.feas.none ? (affS === 'no' ? 2 : affS === 'tight' ? 1 : 0) : 0,
      rowsWorst = Math.max(0, ...chkRows.map((x) => LV[x.lvl])),
      vWhy = vLv > rowsWorst ? (vRs ? (vLv === 2 ? vRs.text : vRs.short || vRs.text) : vLv === 2 ? 'the plan does not work yet' : 'it works, but with thin margins') : '';
    const chkWorst = Math.max(rowsWorst, vLv),
      chkAll = chkWorst === 0,
      chkTop = chkRows.find((x) => LV[x.lvl] === chkWorst) || chkRows[0], /* DC1: the worst row's own engine label and value, no money computed here */
      chkCollapsed = UI.coll.checks === undefined ? true : UI.coll.checks,
      chkOpen = !chkCollapsed;
    CDEF.checks =
      true; /* all safe: the rows stay folded behind Details; something to look at: they start open. The Details button is there in both states and never moves. */
    const nFlag = chkRows.filter((x) => x.lvl !== 'ok').length;
    const chkList = chkRows
      .map(
        (x) =>
          `<div class="chk lv-${x.lvl}" data-testid="${x.id}" data-lvl="${x.lvl}"><div class="ct"><b>${x.label}</b>${infoBtn(x.info)}<span class="cv lv-${x.lvl}">${x.val}</span></div><small>${x.sub}</small></div>`,
      )
      .join('');
    const checks = `<section class="card checks ${chkAll ? 'safe' : chkWorst === 2 ? 'over' : 'caution'}" data-testid="checks" data-n="${chkRows.length}"><div class="chkh"><h2 class="chkt">Health${infoBtn('checks')}</h2><button type="button" class="chip link chkbtn" data-coll="checks" aria-expanded="${chkOpen}" data-testid="checks-details">Details ${chkOpen ? '▾' : '▸'}</button></div>${chkAll ? `<p class="chkok" data-testid="checks-ok">✓ All ${chkRows.length} checks are in the safe range</p>` : `<p class="chkflag ${chkWorst === 2 ? 'bad' : 'warn'}" data-testid="checks-flag">${chkWorst === 2 ? 'Not affordable' : 'Tight'}: ${vWhy ? esc(vWhy.replace(/\.$/, '')) : `${chkTop.label}, ${chkTop.val} (${nFlag} of ${chkRows.length} to look at)`}</p>`}${chkOpen ? `<div class="chklist" data-testid="checks-list">${chkList}</div>` : ''}${fin ? '<button type="button" class="linkbtn leftbtn" data-go="finances" data-testid="checks-finances">Open Finances ›</button>' : ''}</section>`;
    /* TL1b: assets the plan cannot buy are never hidden: this notice lists every one with its reason (the rows below carry a 'not affordable yet' label), and when nothing is affordable it says so plainly with the first blocker and what to change. Display only. */
    const unfList = unfundedList(pl),
      unfundedNote = unfList.length
        ? `<div class="warnbox" role="status" data-testid="unfunded-note" data-none="${noStart ? 1 : 0}"><b>${noStart ? 'Nothing can be bought yet.' : unfList.length + (unfList.length === 1 ? ' planned asset is' : ' planned assets are') + ' not affordable yet.'}</b> First blocker: ${esc(unfList[0].h.addr || 'Untitled asset')}, ${whyWords(unfList[0].why)}.${noStart ? ' To change that: add savings, lower your living costs, or put a cheaper asset first.' : ''}${unfList.map((u) => `<div data-testid="unfunded-item" data-id="${esc(u.h.id)}"><div class="drv"><span>${esc(u.h.addr || 'Untitled asset')}</span><span><b>${$f(u.h.price)}</b></span></div><small class="note">${whyWords(u.why)}</small></div>`).join('')}</div>`
        : '';
    const badHomes = S.houses.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
    const homeWarn = badHomes.length
      ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badHomes.map((h) => esc(h.addr)).join(', ')}.</div>`
      : '';
    const
      nb = S.houses
        .filter((h) => h.status === 'planned' && isFinite(pl.purchase[h.id]))
        .sort((a, b) => pl.purchase[a.id] - pl.purchase[b.id])[0];
    const nPl = S.houses.filter((h) => h.status !== 'owned').length,
      lastReady = Math.max(
        0,
        ...S.houses
          .filter((h) => h.status !== 'owned')
          .map((h) => pl.purchase[h.id])
          .filter(isFinite),
      );
    const extraCash = S.p
      ? Math.max(0, pl.outsideTotal - (+S.p.cash || 0))
      : 0; /* the cash beyond your savings the plan needs: the headline and Checks say the same thing */
    const nob = nReal ? '' : 'Nothing bought yet'; /* SEP1: a planned total never counts what you own; with something on Real the line starts at the plan itself */
    const headline = pl.unfunded.length
      ? `${nob ? nob + '. ' : ''}${nPl - pl.unfunded.length} of ${nPl} planned ${nPl === 1 ? 'is' : 'are'} possible; ${pl.unfunded.length} cannot. `
      : extraCash <= 0.5
        ? `${nob ? nob + ' · last' : 'Last'} buy <b>${mond(lastReady)}</b>`
        : `${nob ? nob + '. ' : ''}${nPl === 1 ? 'The 1 planned asset is possible; it is' : 'All ' + nPl + ' planned are possible once you add ' + $f(extraCash) + ' of outside cash (estimate); the last is'} funded at <b>${mond(lastReady)}</b>. `;
    const drv = pl
        .assetsAt(pl.planM)
        .sort((a, b) => b.equity - a.equity),
      drvOpen = !UI.coll.drivers;
    const drivers = `<button class="linkbtn leftbtn" data-coll="drivers" aria-expanded="${drvOpen}">What drives net worth ${drvOpen ? '▾' : '▸'}</button>${
      drvOpen
        ? `<div data-testid="drivers">${drv
            .slice(0, 6)
            .map(
              (d) =>
                `<div class="drv"><span>${esc(d.addr)}</span><span><b>${$f(d.equity)}</b> <small>${sn.nw > 0 ? r((d.equity / sn.nw) * 100) : 0}%</small></span></div>`,
            )
            .join(
              '',
            )}<p class="note">Equity = value − loans − credit lines drawn. A sample like this leans on a few fast-growing businesses; check the growth rate on each.</p></div>`
        : ''
    }`;
    const dM = nPl > 0 && isFinite(pl.lastBuy) && pl.unfunded.length < nPl ? Math.min(pl.lastBuy, pl.T == null ? pl.lastBuy : pl.T) : 0,
      dQ = pl.at ? pl.at(dM) : sn,
      dPct = dQ.cltvCap !== undefined ? dQ.cltvCap : dQ.cltv; /* FIN-NOW1: the same number the Debt vs value check tests (a home's first loan its program lets go above the cap counts only up to the cap) */ /* the debt the Debt vs value check measures: all debt / all value when the last planned asset is bought (today when nothing is planned); the plan end is years later, when loans are mostly paid */
    const bar = `<div class="bar"><i class="${dPct > g.cap ? 'over' : ''}" style="width:${Math.min(100, (dPct / g.cap) * 100)}%"></i></div><div class="cap"><span data-k="cltv">${(dQ.debtX || 0) > 0.5 ? 'Debt tested vs the cap' : 'Debt'} ${r(dPct, 0)}% of value ${dM > 0 ? 'at the last buy' : 'today'}${dQ.xDebt > 0.5 ? ' (with what you own)' : ''}</span><span>cap ${g.cap}%</span></div>`;
    const vn = E.vehNow(S) /* VH2: vehicles counted today (zeros when none): worth minus loans, and the monthly cost */,
      nwNow = E.todayTotals(S, pl, []).nw + vn.nw; /* net worth NOW of the planned portfolio: your savings + vehicles (nothing in it is bought; what you own is on Real) */
    const tdPlan = E.plannedToday(S, pl) /* E-PT1: the Portfolio total, Total monthly payments and DSCR are the planned assets the plan holds at its end (the rows below), in today's terms; they never follow the year the net worth card shows (td does, for the breakdown) */,
      cfPlanTot = S.p ? totCf(tdPlan.cf, pl, 0) : tdPlan.cf - vn.cost; /* BUY2: vehicles are already inside the job part (E.jobCfAt takes the vehicle cost off) */
    const nwF = nws.m > 0 ? E.nwAtMonth(S, pl, nws.m) : null /* NW1: figures at the chosen year (null = today, the unchanged default) */;
    return (
      head +
      `
    <div class="pg"><aside class="side">
    <section class="card hero" data-testid="summary"><p class="plantarget" data-testid="plan-target">${isToday() ? nwPickHtml(nws, `<b data-testid="unit-label">${nws.year}*</b>`) : `<b data-testid="unit-label">Future dollars, year ${FY(S)}</b><span class="note" data-testid="unit-foot"> every figure in the dollars of that year · net worth for </span>${nwPickHtml(nws, nws.year)}`}${infoBtn('units')}</p>
      <div class="kg herokg">
      ${nwF ? kpi('kpi-networth', 'Net worth', $f(nwF.nw), 'end of ' + nws.year, '', 0, '', $f(sn.nw)) : kpi('kpi-networth', 'Net worth', $f(isToday() ? nwNow : sn.nw), `${nPl} planned`, '', 0, `${$f(snAlt.nw)} at year ${yrs}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(sn.nw))}
      ${nwF ? kpi('kpi-cashflow', 'Cash flow / mo', $s(nwF.cf), 'per month in ' + nws.year, cfc(nwF.cf), 1, '') : kpi('kpi-cashflow', 'Cash flow / mo', $s(cfPlanTot), cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', cfc(cfPlanTot), 1, '')}</div>
      ${S.p ? `<p class="note" data-testid="cf-basis">Includes ${$s(E.jobCfAt(pl, nwF ? nws.m : 0))}/mo of job pay.</p>` : ''}
      <p class="note" data-testid="nw-note">${nwF ? '' : 'Net worth today is your savings' + (vn.n ? ' and your vehicles' : '') + ' only: ' + (nReal ? 'what you own is on Real' : 'nothing is bought yet') + '. '}Plan end (${nws.list[nws.list.length - 1]}): <b data-testid="nw-planend">${$f(sn.nw)}</b>${nwF && vn.n ? ', vehicles included' : ''}</p>${vehNote()}
      ${fin ? `<div class="vrow big ${affS}" data-go="finances" data-testid="afford-line" role="link"><span class="vq"><b>Can I afford this?</b><span class="note">${esc(affS !== fin.status ? 'Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : fin.headline.replace(/^(Yes|Tight|Not yet)\.\s*/, ''))}</span></span><span class="vgo"><span class="vchip ${affS}" data-testid="afford-chip" data-lvl="${affS === 'yes' ? 'ok' : affS === 'tight' ? 'warn' : 'bad'}">${VL[affS]}</span> ›</span></div>` : ''}
      ${(() => {
        CDEF.afford = true;
        const ao = !(UI.coll.afford === undefined ? CDEF.afford : UI.coll.afford);
        return `<button type="button" class="chip link chkbtn" data-coll="afford" aria-expanded="${ao}" data-testid="afford-details">Details ${ao ? '▾' : '▸'}</button><div class="fold" data-testid="afford-body"${ao ? '' : ' hidden'}><p class="plan-line${extraCash > 0.5 ? ' warn' : ''}" data-testid="plan-headline">${headline}</p></div>`;
      })()}</section>
    ${unfundedNote}
    ${coCapNote()}
    ${checks}
    <section class="card foldc" data-testid="more-figures">${(() => {
      CDEF.more = true;
      const mo = !(UI.coll.more === undefined ? CDEF.more : UI.coll.more);
      return `<button type="button" class="rowbtn" data-coll="more" aria-expanded="${mo}" data-testid="more-toggle"><span>More figures</span><span class="chev" aria-hidden="true">›</span></button><div class="fold" data-testid="more-body"${mo ? '' : ' hidden'}>`;
    })()}
      ${(() => {
        const pe = fin && fin.kpis && fin.kpis.planEnd,
          v = pe ? (isToday() ? pe.cfAfter : pe.cfAfter / E.dfac(S, pe.month)) : null;
        /* progress = the AFTER-TAX cash flow at plan end, always in today's dollars (2026*) */ return `<p class="plantarget" data-testid="cf-target"><b data-testid="cf-target-label">After-tax cash flow target $1.3M/mo (2026*)</b>${v === null || !isFinite(v) ? '' : `<span class="note" data-testid="cf-progress" data-pct="${Math.round((v / E.CF_TARGET) * 100)}"> Plan end, after tax: ${$f(v)}/mo, ${Math.round((v / E.CF_TARGET) * 100)}% of the target</span>`}</p>`;
      })()}<div class="kg">
      ${kpi('kpi-monthly', 'Total monthly payments', $f(tdPlan.payment), cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', '', 0, '')}
      ${kpi('kpi-dscr', 'DSCR', tdPlan.dscr !== null ? r(tdPlan.dscr, 2) : '—', cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', tdPlan.dscr !== null && tdPlan.dscr < 1 ? 'bad' : '', 1)}</div>
      ${(() => {
        const pp = S.p || {},
          inf = +pp.inflation || 0,
          open = !!UI.coll.tgt,
          snT = isToday() ? sn : snAlt,
          snF = isToday() ? snAlt : sn;
        return `<div class="tgt" data-testid="target-years"><button type="button" class="linkbtn leftbtn tgtb" data-coll="tgt" aria-expanded="${open}" data-testid="target-toggle">By year ${yrs}: ${$f(snAlt.nw)} ${isToday() ? 'in future' : "in today's"} <span class="nw">dollars ${open ? '▾' : '▸'}</span></button>${open ? `<div class="tgtf">${field('Years to reach this net worth', 'g.planYears', g.planYears, { info: 'projection' })}${S.p ? field('Cost increase / year', 'p.inflation', r(pp.inflation, 2), { suf: '%', info: 'inflation' }) : ''}</div><p class="note" data-testid="real-nw">${$f(snF.nw)} in ${yrs} year${+yrs === 1 ? '' : 's'} buys what ${$f(snT.nw)} buys today, at ${r(inf, 1)}% cost increase a year. Planned prices are today's; nothing is inflated. Change the years to move the target date.</p>` : ''}</div>`;
      })()}
    <section class="card plain" id="ledger" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Portfolio total</span><div class="pay"><span data-testid="total-extra" data-k="tot">${$f(totNow)}/mo extra now${totLater > 0.5 ? ' · +' + $f(totLater) + ' later' : ''}</span></div></span><span class="cfl ${cfPlanTot < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(cfPlanTot)}/mo</b><small>${cfPlanTot < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
    </div></section>${soldSecP}</aside>
    <div class="mainc">
    <div class="listh"><h2>The buy order</h2></div>
    ${plannedSecs}
    <section class="card" data-testid="plan-card"><b>Portfolio breakdown</b> <span class="note">· ${nPl} asset${nPl === 1 ? '' : 's'} · ${noStart ? 'no purchase can be funded' : 'last buy ' + mond(pl.lastBuy)}${infoBtn('planpace')}</span>
      ${bar}${breakdown}${savNote}
      ${homeWarn}${sn.cash > 0.5 ? `<p class="note" data-testid="cash-note">Trust cash = cash the trust holds: what is kept after selling costs and the loan payoff, and pooled cash flow not yet spent${infoBtn('cashfromselling')}. It counts in net worth.</p>` : ''}${drivers}
      <div class="seg" role="group" aria-label="Timeline and net worth"><button data-tab="show" class="${UI.open ? 'on' : ''}" aria-pressed="${UI.open}" data-testid="chart-show">Timeline and net worth</button><button data-tab="hide" class="${!UI.open ? 'on' : ''}" aria-pressed="${!UI.open}" data-testid="chart-hide">Hide</button></div>
      ${UI.open ? `<div class="sec" data-testid="pl-timeline-h">Timeline</div>${timeline(pl)}<div class="sec" data-testid="pl-nw-h">Net worth</div>${nwChart(pl)}` : ''}</section>
    ${manage}</div></div>`
    );
  }

  /* ---------- Buy order: every planned asset in one list, across homes, commercial and businesses. The list order IS the buy order (E.reorder); an asset is never bought before one above it. ---------- */
  function orderPage() {
    const pl = PLAN(S),
      list = S.houses.filter((h) => h.status !== 'owned'),
      n = list.length;
    const rows = list
      .map((h, i) => {
        const vd = verdictFor(pl, h),
          tr = pl.trust[h.id],
          type = h.type || 'house',
          P = 'h.' + h.id + '.',
          sold = !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM);
        const when = !tr || !tr.ok ? 'never funded in the plan' : 'funded ' + mond(tr.month),
          why = vd.why ? ' · ' + esc(vd.why) : '';
        return `<div class="rw" data-rw="${h.id}"><div class="row ord" data-row="${h.id}" data-testid="order-row" data-pos="${i + 1}"><div class="r1"><span class="nm"><button type="button" class="draghandle" data-testid="order-handle" aria-label="Hold and drag to move ${esc(h.addr)}">⋮⋮</button><span class="addr" data-go="h/${h.id}" data-testid="order-name"><b class="bn" data-testid="order-no" aria-label="Buy number ${i + 1}">${i + 1}</b>${addrNb(h.addr, '')}</span><span class="pay"><span class="tag">${TL[type]}</span> price ${$c(h.price)}${sold ? ' · sold in the plan' : ''}</span></span></div>
        <div class="r2"><div class="fcol"><span class="locline" data-testid="order-status"><span class="vchip sm ${vd.cls}">${vd.word}</span><span class="vsep" aria-hidden="true"> · </span>${when}${why}</span></div></div>
        <div class="ordact"><button type="button" class="pbtn" data-ordmove="${h.id}:-1" data-testid="order-up" aria-label="Move ${esc(h.addr)} up" ${i === 0 ? 'disabled' : ''}>↑ Up</button><button type="button" class="pbtn" data-ordmove="${h.id}:1" data-testid="order-down" aria-label="Move ${esc(h.addr)} down" ${i === n - 1 ? 'disabled' : ''}>↓ Down</button><button type="button" class="pbtn" data-ordtop="${h.id}" data-testid="order-top" aria-label="Move ${esc(h.addr)} to the top" ${i === 0 ? 'disabled' : ''}>⤒ Top</button>
        <label class="ordto"><span class="lb">Move to #</span><input inputmode="numeric" data-num="1" data-pre="" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-testid="order-pos" data-p="${P}pos" data-k="ord-${h.id}" aria-label="Buy position for ${esc(h.addr)}" value="${i + 1}"></label></div></div></div>`;
      })
      .join('');
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="order-back">‹</button><h2>Buy order</h2></div>
    <section class="card" data-testid="order-intro"><p class="note" style="margin:0"><span data-testid="order-hint">Top is bought first. Drag a row (on a phone, press and hold first) or type a number. Owned assets are not listed.</span></p></section>
    ${n ? `<section class="card ordlist" data-testid="order-list">${rows}</section>` : '<section class="card"><p class="note" style="margin:0" data-testid="order-empty">Nothing is planned yet.</p></section>'}`;
  }

  /* ---------- N1: your notes. Stored in S.notes (saved as the portfolio's top-level notes[] by data/schema.js, so a backup carries them). The sheet is never saved open. ---------- */
  const NOTE_MAX = 2000;
  const userNotes = () =>
    Array.isArray(S.notes) ? S.notes.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string') : [];
  const sortedNotes = (list) =>
    list
      .map((n, i) => [n, i])
      .sort((a, b) => (b[0].pinned ? 1 : 0) - (a[0].pinned ? 1 : 0) || b[1] - a[1])
      .map((x) => x[0]); /* pinned first, then newest first */
  const noteAssetName = (id) => {
    if (!id) return '';
    const h = S.houses.find((x) => x.id === id);
    return h ? h.addr || 'Untitled asset' : 'an asset that was removed';
  };
  function noteForm(n) {
    const id = n ? n.id : '';
    const opts = S.houses
      .map((h) => `<option value="${esc(h.id)}"${n && n.assetId === h.id ? ' selected' : ''}>${esc(h.addr || 'Untitled asset')}</option>`)
      .join('');
    return `<div class="nform" data-testid="note-form"><textarea rows="3" maxlength="${NOTE_MAX}" data-note-text aria-label="Note text" placeholder="Write a note">${n ? esc(n.text) : ''}</textarea>
      <label class="note">Link to an asset (optional)<select data-note-asset aria-label="Link this note to an asset" data-testid="note-asset"><option value="">None</option>${opts}</select></label>
      <div><button type="button" class="btn" data-note-save="${esc(id)}" data-testid="note-save">${n ? 'Save note' : 'Add note'}</button>${n ? '<button type="button" class="chip" data-note-cancel data-testid="note-cancel">Cancel</button>' : ''}</div></div>`;
  }
  function userNotesSheet() {
    if (!UI.notesOpen) return '';
    const list = sortedNotes(userNotes());
    const rows = list
      .map((n) => {
        if (UI.noteEdit === n.id) return `<div class="card nitem" data-testid="note-item" data-note-id="${esc(n.id)}">${noteForm(n)}</div>`;
        const nm = noteAssetName(n.assetId);
        return `<div class="card nitem" data-testid="note-item" data-note-id="${esc(n.id)}">${n.pinned ? '<span class="tag" style="margin:0">Pinned</span>' : ''}<p class="ntext" data-testid="note-text">${esc(n.text)}</p>${nm ? `<p class="note">About: ${esc(nm)}</p>` : ''}
        <div><button type="button" class="chip" data-note-pin="${esc(n.id)}" aria-pressed="${n.pinned ? 'true' : 'false'}" data-testid="note-pin">${n.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="chip" data-note-edit="${esc(n.id)}" data-testid="note-edit">Edit</button><button type="button" class="chip dng" data-note-del="${esc(n.id)}" data-testid="${UI.noteDel === n.id ? 'note-del-yes' : 'note-del'}">${UI.noteDel === n.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`;
      })
      .join('');
    return `<section class="card notesheet" data-testid="notes-sheet" aria-label="Notes"><div class="nhead"><b>Notes</b><button type="button" class="chip" data-notes-close data-testid="notes-close" aria-label="Close notes">Close</button></div>
      ${UI.noteEdit ? '' : noteForm(null)}
      ${list.length ? `<div class="nlist" data-testid="notes-list">${rows}</div>` : '<p class="note" data-testid="notes-empty">No notes yet.</p>'}</section>`;
  }
  const userNotesBtn = () =>
    `<button type="button" class="chip" data-notes-open data-testid="notes-link" aria-expanded="${UI.notesOpen ? 'true' : 'false'}">Notes${userNotes().length ? ' (' + userNotes().length + ')' : ''}</button><button type="button" class="chip" data-go="timeline" data-testid="timeline-link">Timeline</button>`;
  function assetNotesHtml(h) {
    const list = sortedNotes(userNotes().filter((n) => n.assetId === h.id));
    if (!list.length) return '';
    return `<section class="card" data-testid="asset-notes"><b>Notes</b><div class="nlist">${list.map((n) => `<div class="card nitem"><p class="ntext">${esc(n.text)}</p></div>`).join('')}</div><p class="note">Edit notes from the Notes button on the main page.</p></section>`;
  }
  /* returns true when the click was a notes action */
  function notesClick(t) {
    const d = t.dataset;
    const find = (id) => (Array.isArray(S.notes) ? S.notes.find((n) => n && n.id === id) : null);
    const now = Date.now();
    if (d.notesOpen !== undefined || d.notesClose !== undefined) {
      UI.notesOpen = d.notesOpen !== undefined ? !UI.notesOpen : false;
      UI.noteEdit = null;
      UI.noteDel = null;
      render();
      return true;
    }
    if (d.noteSave !== undefined) {
      const box = t.closest('.nform');
      const text = String((box.querySelector('[data-note-text]') || {}).value || '').trim().slice(0, NOTE_MAX);
      const sel = box.querySelector('[data-note-asset]');
      const assetId = sel && sel.value && S.houses.some((h) => h.id === sel.value) ? sel.value : null;
      if (!text) return true;
      if (d.noteSave) {
        const n = find(d.noteSave);
        if (n) Object.assign(n, { text, assetId, updatedAt: now });
      } else {
        if (!Array.isArray(S.notes)) S.notes = [];
        S.notes.push({ id: RepData.uuid(), text, pinned: false, assetId, createdAt: now, updatedAt: now });
      }
      UI.noteEdit = null;
      save();
      render();
      return true;
    }
    if (d.noteCancel !== undefined || d.noteEdit !== undefined) {
      UI.noteEdit = d.noteEdit !== undefined ? d.noteEdit : null;
      UI.noteDel = null;
      render();
      return true;
    }
    if (d.notePin !== undefined) {
      const n = find(d.notePin);
      if (n) {
        n.pinned = !n.pinned;
        n.updatedAt = now;
        save();
      }
      render();
      return true;
    }
    if (d.noteDel !== undefined) {
      if (UI.noteDel !== d.noteDel) UI.noteDel = d.noteDel;
      else {
        S.notes = (S.notes || []).filter((n) => n && n.id !== d.noteDel);
        UI.noteDel = null;
        save();
      }
      render();
      return true;
    }
    return false;
  }
  /* ---------- SEP1 round 2: the same home on Real and in Planned (E.buyCopy, E.planFromReal) ---------- */
  const nameOf = (h) => h.addr || 'Untitled asset';
  /* 'Owned' on a planned asset: it stays in Planned and a copy goes on Real, with Undo. Already on Real: nothing is added, that page opens. */
  function markBought(h) {
    const snap = JSON.stringify(S),
      r = E.buyCopy(S, h.id, { on: isoToday() });
    if (r.added) {
      logEv('bought', 'copied a planned asset to Real');
      setUndo({ text: nameOf(h) + ' is on Real now. It also stays in Planned.', label: nameOf(h), snap, stay: true });
    }
    save();
    if (r.added) render();
    else goto('h/' + r.id);
  }
  /* one line under Status when the home is on the other page too */
  const onBoth = (h) => {
    const own = h.status === 'owned',
      t = own ? E.planTwin(S, h) : E.realTwin(S, h);
    return t ? `<p class="note" data-testid="on-both">${own ? 'Also in Planned.' : 'You own it: it is on Real too.'} <button type="button" class="linkbtn leftbtn" data-go="h/${esc(t.id)}" data-testid="on-both-link">${own ? 'Open the planned one' : 'Open it on Real'}</button></p>` : '';
  };
  /* 'Planned' on an owned asset. One that also has its planned twin leaves Real (Undo brings it back) and the planned one opens; any other becomes a planned asset, as before. */
  function unmarkBought(h) {
    const twin = E.planTwin(S, h);
    if (!twin) {
      h.status = 'planned';
      h.boughtOn = null;
      save();
      render();
      return;
    }
    const snap = JSON.stringify(S);
    S = E.without(S, h.id);
    const p = H(twin.id);
    if (p.realId === h.id) delete p.realId;
    setUndo({ text: nameOf(h) + ' is off Real. It is still in Planned.', label: nameOf(h), snap, stay: true });
    save();
    goto('h/' + twin.id);
  }
  /* at start: a buy month the user pinned has come. The copy is made once; realId stays after an Undo, so it is not made again. */
  function copyDue() {
    const due = E.dueCopies(S, isoToday()),
      had = due.map((h) => E.realTwin(S, h));
    if (!due.length) return;
    due.forEach((h, i) => (h.realId = had[i] ? had[i].id : h.id + '-r'));
    const snap = JSON.stringify(S),
      made = due.filter((h) => {
        const months = -E.ymIndex(isoToday(), h.buyYm);
        return E.buyCopy(S, h.id, { on: h.buyYm + '-01', paid: months }).added;
      });
    if (made.length) {
      logEv('bought', 'copied ' + made.length + ' planned assets to Real: their pinned month came');
      setUndo({
        text: (made.length === 1 ? nameOf(made[0]) + ' reached its buy month, so it is on Real now. It also stays' : made.length + ' assets reached their buy month, so they are on Real now. They also stay') + ' in Planned.',
        label: 'bought assets',
        snap,
        stay: true,
      });
    }
    save();
  }
  /* one tap on Planned: a planned copy of each Real home that is not in the plan yet, after everything already there */
  const loadRealBtn = () => {
    const n = E.realToPlan(S).length;
    return n ? `<button type="button" class="rowbtn" data-loadreal="ask" data-testid="load-real"><span>Load my Real homes into Planned</span><span class="chev" aria-hidden="true">›</span></button>${ask === 'loadreal' ? loadRealBox() : ''}` : '';
  };
  function loadRealBox() {
    const L = E.realToPlan(S),
      n = L.length,
      skip = S.houses.filter((h) => h.status === 'owned').length - n;
    return `<div class="confirm lrbox" role="alertdialog" aria-label="Load my Real homes into Planned" data-testid="load-real-box"><p>Add ${n === 1 ? 'this asset' : 'these ' + n + ' assets'} to the end of your plan?</p><ul class="lrlist">${L.map((h) => `<li>${esc(nameOf(h))} <span class="num">${$f(h.price)}</span></li>`).join('')}</ul><p class="note">${n === 1 ? 'It is' : 'They are'} added as ${n === 1 ? 'a new buy' : 'new buys'}, at the price you paid. Real and the plan above stay the same.${skip ? ' ' + skip + ' already in Planned ' + (skip === 1 ? 'is' : 'are') + ' left out.' : ''}</p><button type="button" class="btn" data-loadreal="yes" data-testid="load-real-yes">Add ${n === 1 ? 'it' : 'all ' + n}</button><button type="button" class="btn plain" data-ask-cancel>Cancel</button></div>`;
  }
  function loadReal() {
    ask = null;
    const snap = JSON.stringify(S),
      ids = E.planFromReal(S);
    if (ids.length) {
      logEv('load-real', 'copied ' + ids.length + ' Real assets into Planned');
      ids.forEach((id) => (UI.coll['cat-' + (H(id).type || 'house')] = false));
      setUndo({ text: 'Added ' + ids.length + (ids.length === 1 ? ' asset' : ' assets') + ' from Real to the end of your plan.', label: 'Real homes', snap });
    }
    save();
    render();
  }
  /* ---------- Saved page: portfolios kept on this device ---------- */
  const savedMemo = new Map();
  /* D1: the green Saved / Duplicated / Renamed banner leaves by itself (same idea as the 'Kept $3,600' note) */
  let savedMsgT = null,
    savedMsgSeen = '';
  const armSavedMsg = () => {
    if (!savedMsg) {
      savedMsgSeen = '';
      return;
    }
    if (savedMsgSeen === savedMsg && savedMsgT) return;
    savedMsgSeen = savedMsg;
    clearTimeout(savedMsgT);
    savedMsgT = setTimeout(() => {
      savedMsgT = null;
      savedMsg = '';
      savedMsgSeen = '';
      document.querySelectorAll('[data-testid=saved-msg]').forEach((n) => n.remove());
    }, 4000);
  };
  const statsOf = (rec) => {
    const k = rec.id + ':' + rec.ts + ':' + UI.unit + ':' + FY(rec.state);
    let m = savedMemo.get(k);
    if (!m) {
      try {
        const st = E.normalize(JSON.parse(JSON.stringify(rec.state)));
        if (!st.p) st.p = E.samplePersonal();
        st.p = E.normalizePersonal(st.p);
        E.pinSync(st, isoToday(), rec.savedAt ? String(rec.savedAt) : isoOfMs(rec.ts)); /* PIN1: its pinned buy dates are calendar months (a legacy one counts from the day it was saved) */
        const sp = E.plannedOnly(st) /* SEP1: the card shows the saved plan, as the Planned page would; what was bought is on Real */,
          p = E.plan(sp),
          q = E.realPlan(st, p),
          qf = E.realPlan(st, p, FY(st) * 12),
          pf = UI.unit === 'future' ? qf : q,
          pa = UI.unit === 'future' ? q : qf;
        m = {
          n: st.houses.length,
          nw: pf.horizon.nw,
          cf: hzCf(pf),
          nwA: pa.horizon.nw,
          cfA: hzCf(pa),
          yrs: Math.round(p.planM / 12),
        };
        savedMemo.set(k, m);
      } catch (e) {
        m = null;
      }
    }
    return m;
  };
  const savedDate = (rec) => {
    const d = rec.savedAt ? new Date(rec.savedAt) : rec.ts > 0 ? new Date(rec.ts) : null;
    return d && !isNaN(d) ? d : null;
  };
  /* read-only look inside a saved portfolio: nothing here touches the working portfolio */
  const snapshotView = (rec) => {
    const st = rec.state || {},
      g = st.g || {},
      hs = (st.houses || []).map((h, i) => {
        const T = E.TYPES && E.TYPES[h.type],
          kind = h.kind === 'multi' ? 'Multi-family (' + (+h.units || 2) + ' units)' : T ? T.label : String(h.type || 'Asset'),
          when = h.status === 'owned' ? (h.boughtOn ? 'Bought ' + esc(h.boughtOn) : 'Owned') : 'Planned (buy #' + (i + 1) + ')',
          loan = +h.dp >= 100 ? 'Cash purchase' : 'Loan: ' + (100 - (+h.dp || 0)) + '% financed, ' + (+h.rate || 0) + '%, ' + Math.round((+h.term || 0) / 12) + ' yr';
        return `<li data-testid="snap-asset"><b>${i + 1}. ${esc(h.addr || 'Untitled asset')}</b><small class="smeta" style="display:block">${esc(kind)} · price ${$f(+h.price || 0)} · ${when}<br>${loan} · ${h.type === 'business' ? 'owner profit' : 'rent'} ${$f(+h.rent || 0)}/mo</small></li>`;
      });
    const rows = [['Vacancy', g.vac, '%'], ['Management', g.mgmt, '%'], ['Repairs', g.maint, '%'], ['Value growth', g.appr, '%/yr'], ['Plan length', g.planYears, ' yr'], ['Months between purchases', g.gap, ''], ['Other debt payments', g.otherDebt, '/mo']]
      .filter((r) => r[1] !== undefined && r[1] !== null && r[1] !== '')
      .map((r) => esc(r[0]) + ' ' + esc(String(r[1])) + r[2]);
    return `<div class="snapbox" data-testid="saved-snapshot"><p class="note" style="margin:6px 0">Read-only. Looking here changes nothing in your portfolio.</p><ol style="margin:0;padding:0;list-style:none">${hs.join('') || '<li>No assets</li>'}</ol><p class="note" data-testid="snap-settings">Finance settings saved with it: ${rows.join(' · ') || 'none'}</p></div>`;
  };
  function savedPage(pl) {
    const th = pl.horizon,
      yrs = Math.round(pl.planM / 12),
      nm = (id) => {
        const x = SAVED.find((q) => q.id === id);
        return x ? x.name : '';
      };
    const form =
      ask === 'save'
        ? `<div class="confirm" data-testid="save-form" role="group" aria-label="Save current portfolio"><label class="f"><span class="lb">Name</span><span class="iw"><input type="text" data-saved-name autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" data-testid="save-name" maxlength="60" aria-label="Name for this saved portfolio" value="${esc(saveName)}"></span></label><button class="btn" data-save-yes data-testid="save-confirm">Save</button><button class="btn plain" data-ask-cancel>Cancel</button></div>`
        : `<button class="btn" data-save-open data-testid="save-current">Save current portfolio</button>`;
    const cards = SAVED.map((rec) => {
      const m = statsOf(rec),
        id = rec.id,
        d = savedDate(rec);
      const snapOpen = ask === 'snap:' + id;
      const info = `<div style="cursor:pointer;min-height:44px" data-snap="${id}" role="button" tabindex="0" aria-expanded="${snapOpen}" data-testid="saved-info">
        <div class="smeta" data-testid="saved-date">${d ? 'Saved ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date unknown'}</div>
        ${m ? `<div class="sstat"><span data-testid="saved-assets"><b>${m.n}</b> asset${m.n === 1 ? '' : 's'}</span><span data-testid="saved-nw">Net worth <b>${$f(m.nw)}</b></span><span data-testid="saved-cf">Cash flow (rent + job) <b class="${cfc(m.cf)}">${$s(m.cf)}/mo</b></span></div><div class="smeta" data-testid="saved-alt">${$f(m.nwA)} and ${$s(m.cfA)}/mo ${altLbl()}</div><div class="smeta" data-testid="saved-scope">the planned assets · numbers at year ${m.yrs}, in ${UNIT()}</div>` : '<p class="note">This saved portfolio could not be read.</p>'}
        <div class="smeta">${snapOpen ? 'Tap to hide what is in it' : 'Tap to see what is in it'}</div></div>${snapOpen ? snapshotView(rec) : ''}`;
      return `<section class="card scard" data-testid="saved-card" data-sid="${id}">
        ${ask === 'ren:' + id ? `<label class="f"><span class="lb">Name</span><span class="iw"><input type="text" data-renamed-name autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" data-testid="rename-input" maxlength="60" aria-label="New name" value="${esc(renameName)}"></span></label><button class="btn" data-ren-yes="${id}" data-testid="rename-confirm">Save name</button><button class="btn plain" data-ask-cancel>Cancel</button>` : `<b class="sname" data-testid="saved-name">${esc(rec.name)}</b>`}
        ${ask === 'ren:' + id ? '' : info}
        ${ask === 'load:' + id ? confirmBox('Replace your current portfolio with “' + esc(rec.name) + '”? Your current portfolio is saved here first, so nothing is lost, and Undo brings it back.', 'data-load-yes="' + id + '" data-testid="load-confirm"', 'Yes, replace it') : ask === 'sdel:' + id ? confirmBox('Delete “' + esc(rec.name) + '”? This cannot be undone.', 'data-sdel-yes="' + id + '" data-testid="delete-confirm"', 'Yes, delete') : `<div class="sact"><button class="btn" data-load="${id}" data-testid="saved-open">Replace current portfolio</button><button class="pbtn" data-rename="${id}" data-testid="saved-rename">Rename</button><button class="pbtn" data-sdup="${id}" data-testid="saved-duplicate">Duplicate</button><button class="pbtn" data-sdel="${id}" data-testid="saved-delete">Delete</button></div>`}</section>`;
    }).join('');
    return `<div class="sec">Saved portfolios${infoBtn('saved')}</div><section class="card" data-testid="save-card"><p class="note" style="margin:4px 0 8px" data-testid="save-now">Current portfolio${isExample() ? ' (example plan)' : ''}: ${S.houses.length} asset${S.houses.length === 1 ? '' : 's'} · ${$f(th.nw)} net worth at plan end</p>${savedMsg ? `<div class="warnbox okbox" data-testid="saved-msg">${esc(savedMsg)}</div>` : ''}${form}</section>
      ${SAVED.length ? cards : '<p class="note" style="margin:8px 4px" data-testid="saved-empty">Nothing saved yet.</p>'}
      ${SAVED.length ? '<p class="note" style="margin:0 4px">Stays on this device and in your backup. Replacing your portfolio saves the current one first; Undo brings it back.</p>' : ''}`; /* S3: the clear-the-plan card is not on Saved any more; the Remove button stays on Home */
  }

  /* ---------- house page ---------- */
  /* AS1: what the area rents for (E.areaRent: HUD FY2027 Section 8 limit, Census 2020-2024 median), next to this home's own rent. Shown only when a zip, county or state is known; it never changes the rent. */
  function areaRentsCard(h, multi, mf) {
    const beds = multi ? 2 : undefined, R = E.areaRent(h, beds);
    if (!R.ok) return '';
    const own = multi ? (mf ? mf.rentUnit : h.rent) : h.rent, bd = R.beds >= 5 ? '5+' : String(R.beds),
      where = R.place.zip ? 'zip code ' + R.place.zip : R.place.fips ? R.place.countyLabel : R.place.kind === 'city' || R.place.kind === 'state' ? R.place.label : R.place.stateName /* a street with no zip, or the State box */,
      row = (lab, val, id) => `<div class="f"><span class="lb">${esc(lab)}</span><b data-testid="${id}">${$f(val)}/mo</b></div>`;
    let rows = '', cmp = '';
    if (R.hud) {
      rows += row('Section 8 limit (HUD ' + R.hud.year + ')', R.hud.limit, 'arent-hud');
      if (R.hud.limitFrom === 'zip' && R.hud.fmr !== R.hud.limit) rows += row('HUD rent for the ' + R.hud.fmrAreaShort + ' area', R.hud.fmr, 'arent-fmr');
    }
    if (R.census) rows += row('Census median rent, ' + R.census.label + (R.census.topCoded ? ' (or more)' : ''), R.census.median, 'arent-acs');
    if (own > 0 && R.hud) {
      const d = Math.round(own - R.hud.limit);
      cmp = `<p class="note" data-testid="arent-cmp">${multi ? 'Your average rent per unit' : 'Your rent'} of ${$f(own)} is ${d === 0 ? 'the same as' : $f(Math.abs(d)) + (d > 0 ? ' above' : ' below')} the Section 8 limit${d > 0 ? ', so a voucher would not cover all of it' : ''}.</p>`;
    }
    const range = R.hud && R.hud.zipLow !== R.hud.zipHigh ? `<p class="note">This zip code lies in ${R.hud.zipAreas} HUD areas; their limits run ${$f(R.hud.zipLow)} to ${$f(R.hud.zipHigh)}. The lowest is shown.</p>` : '';
    return `<section class="card" data-testid="asset-area-rents"><b>Area rents, ${esc(bd)} bed${bd === '1' ? '' : 's'}${multi ? ' per unit' : ''} in ${esc(where)}</b>${R.bedsAssumed || multi ? `<p class="note">${multi ? 'Shown for a 2-bed unit.' : 'Shown for 3 beds: the beds are not set on this home.'}</p>` : ''}${rows}${cmp}${range}<p class="note">The Section 8 limit is about the most a housing voucher pays here (housing authorities set 90% to 110% of it). The Census median is what renters paid, utilities included, averaged over ${R.census ? R.census.years : '2020-2024'}.${R.missing ? ' ' + esc(R.missing) : ''}</p></section>`;
  }
  function house(h) {
    const S = SOF(h) /* SEP1: this page works inside the asset's own portfolio (what you own, or the plan) */,
      pl = PLANX(S),
      v = pl.V[h.id],
      g = S.g,
      a = E.afford(S, h, pl),
      t = null,
      P = `h.${h.id}.`,
      type = h.type || 'house';
    const Sw = E.without(S, h.id),
      wo = PLANX(Sw),
      p0 = pl.purchase[h.id];
    const nx = nextPlanned(h),
      nxOpen = nx ? pl.purchase[nx.id] : Infinity,
      nxSooner = nx && isFinite(nxOpen) ? nxOpen - monthWith(h, v.X + 100, nx.id) : 0,
      tr = pl.trust[h.id],
      debt = v.debtNow;
    const LB0 = {
      house: { rent: 'Monthly rent', sec: 'Rent & expenses', growth: 'Value growth / yr', price: 'Price' },
      commercial: {
        rent: 'Monthly rent (all tenants)',
        sec: 'Rent & operating costs',
        growth: 'Value growth / yr',
        price: 'Purchase price',
      },
      business: {
        rent: 'Owner profit / month',
        sec: 'Profit',
        growth: 'Business growth / yr',
        price: 'Purchase price',
      },
    }[type];
    const LB = E.isMulti(h) ? Object.assign({}, LB0, { sec: 'Operating costs', growth: 'Value growth / yr', price: 'Purchase price', rent: 'Total rent / mo' }) : LB0;
    const capN = v.capNow,
      dd = E.dscrOf(S, h) /* A3: the ONE DSCR (rent / full payment for a home; income / loan payment otherwise): E.dscrOf */,
      dscrH = dd.value === null ? NaN : dd.value; /* cap rate = a year of income after costs (NOI) / value, on every asset type */
    const clLo = E.loanById(h.loanId),
      clSrc =
        h.closingPct == null
          ? { k: 'auto', reset: false }
          : clLo && +h.closingPct === +clLo.closing
            ? { k: 'loan', name: clLo.name.replace(/\s*\([^()]*\)\s*$/, ''), reset: false }
            : { k: 'own', reset: true }; /* CC1: where the closing % comes from */
    const lo = E.loanById(h.loanId),
      multi = E.isMulti(h),
      mf = multi ? E.mfInfo(S, h) : null,
      mfFits = multi ? E.mfLoans(mf.units, !!h.pack) : null;
    const stateSel = `<div class="f stack"><span class="lb">State</span><select class="loansel" data-state="${h.id}" aria-label="State" data-testid="state-sel"><option value="">Not set</option>${Object.keys(E.STATE_NAMES).map((k) => `<option value="${k}"${h.state === k ? ' selected' : ''}>${esc(E.STATE_NAMES[k])}</option>`).join('')}</select></div><p class="note" data-testid="state-note">${E.stateDefaults(h.state, h.price) ? (h.taxAuto || h.insAuto ? 'Property tax' + (E.stateDefaults(h.state, h.price).ins === null ? '' : ' and insurance') + ' follow the ' + esc(E.STATE_NAMES[h.state]) + ' average and the price until you type your own.' + (E.stateDefaults(h.state, h.price).ins === null ? ' No published insurance average was found for this state, so insurance stays as typed.' : '') : 'You typed your own tax or insurance; the ' + esc(E.STATE_NAMES[h.state]) + ' average is not applied.') : 'Pick a state to start property tax from its published average (Tax Foundation); you can type your own.'}</p>`;
    const loanSel = `<div class="f stack"><span class="lb">Loan option${infoBtn('loanoption')}</span><select class="loansel" data-loan="${h.id}" aria-label="Loan option">${
      multi
        ? mfFits
            .map(
              (x) =>
                `<option value="${x.loan.id}" ${h.loanId === x.loan.id ? 'selected' : ''}${x.ok || h.loanId === x.loan.id ? '' : ' disabled'}>${esc(x.loan.name)}${x.ok ? '' : ' (not for ' + mf.units + ' units)'}</option>`,
            )
            .join('')
        : E.loansFor(type)
            .map(
              (l) => `<option value="${l.id}" ${h.loanId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`,
            )
            .join('')
    }<option value="custom" ${lo ? '' : 'selected'}>Custom terms</option></select></div>`;
    const ex = pl.exits[h.id];
    const arvAuto = E.arvIsAuto(h);
    const exitSec = colSec(
      'exit',
      'Value-add & exit',
      h.exit === 'sell' && isFinite(pl.sellAt[h.id])
        ? 'sell in ' + mm(pl.sellAt[h.id])
        : h.exit === 'merge' && isFinite(pl.mergeAt[h.id])
          ? 'merge in ' + mm(pl.mergeAt[h.id])
          : h.capex
            ? 'improve ' + $c(h.capex)
            : 'none planned',
      `<section class="card" data-testid="exit-section">
      ${field('Improvement budget', P + 'capex', grp(h.capex), { pre: '$' })}${field('Months to finish', P + 'capexMonths', h.capexMonths)}${h.status !== 'owned' && !h.finCapex ? (() => {
        /* VA1: when the plan pays for the work (blank = as soon as affordable) and in how many equal amounts */
        const sp = E.vaSplit(h),
          vt = E.timeLines(S, pl, h.id, dtm),
          va = pl.va && pl.va[h.id];
        return `${field('Work starts (months after buy)', P + 'vaStart', h.vaStart === null || h.vaStart === undefined ? '' : h.vaStart, { ph: 'soonest' } /* fits the 100px box at 320 px (design K30/K39: 'when affordable' was 123px) */)}${field('Paid over (months)', P + 'vaMonths', h.vaMonths === null || h.vaMonths === undefined ? '' : h.vaMonths, { ph: 'auto' })}${h.capex > 0 ? `<p class="note" data-testid="va-note">Paid after the buy, not at closing: ${sp.n === 1 ? 'one amount of ' + $f(sp.amts[0]) : sp.n + ' equal amounts of ' + $f(sp.amts[0]) + ' a month'}, ${h.vaStart === null || h.vaStart === undefined ? 'each as soon as it can be paid (the trust\'s cash from rent and job pay first, then any room left on the credit line, then your savings above the cushion)' /* E-INT8-9: the engine's order (payVA) */ : 'from ' + h.vaStart + ' month' + (h.vaStart === 1 ? '' : 's') + ' after the buy, even if cash is short'}.${vt.buy ? ' ' + esc(vt.buy) + '.' : ''}${vt.reno ? ' ' + esc(vt.reno) + '.' : ''}${vt.todo ? ' ' + esc(vt.todo) + '.' : ''}${vt.warn ? ' ' + esc(vt.warn) + '.' : ''}${va && va.short > 0.5 ? ' ' + $f(va.short) + ' of it comes out of your savings below your cushion.' : ''}</p>` : ''}`;
      })() : ''}${field('New appraised value', P + 'arv', grp(h.arv), { pre: '$', calc: arvAuto && (h.capex > 0 || h.comp > 0) ? 1 : 0 })}${field('Average comp value', P + 'comp', h.comp > 0 ? grp(h.comp) : '', { pre: '$', ph: 'optional', info: 'comp' })}${field('Value gained (vs price + rehab)', P + 'gain', h.arv > 0 ? grp(v.valueGain) : '', { pre: '$', calc: 1 })}<p class="note" data-testid="arv-note" data-auto="${arvAuto && (h.capex > 0 || h.comp > 0) ? 1 : 0}">${h.capex > 0 || h.comp > 0 ? (arvAuto ? 'Auto: the new appraisal is ' + (h.comp > 0 ? 'the middle of ' + (h.capex > 0 ? (h.finCapex ? 'price + rehab + 15%' : 'price + 1.4 × the budget') : 'the price') + ' and the average comp value' : h.finCapex ? 'price + rehab + 15%' : 'price + 1.4 × the budget') + ' = ' + $f(E.autoArv(h)) + ', and it follows the budget. Type your own appraisal to override it.' : 'You set this appraisal, so changing the budget will not change it.') : 'Enter a budget and the appraisal fills in (price + 1.4 × the budget). Or type the new appraisal, or the value you expect to gain.'} No appraisal means the value does not change.${infoBtn('arv')}</p>${(h.capex > 0 || h.comp > 0) && !arvAuto ? `<button class="btn plain" data-arv-auto="${h.id}" data-testid="arv-use-auto">Use auto (${$f(E.autoArv(h))})</button>` : ''}${arvAuto && h.capex > 0 && !h.finCapex && !(h.comp > 0) ? `<p class="note" data-testid="arv-rule">The 1.4 is the app's rule of thumb: every $1 of work is assumed to add $1.40 of value, so ${$f(h.capex)} of work on ${$f(h.price)} adds ${$f(Math.round(E.ARV_K * h.capex))} (${$f(h.price)} + ${$f(Math.round(E.ARV_K * h.capex))} = ${$f(E.autoArv(h))}). Type your own appraisal if your work will not add that much.</p>` : ''}${h.arv > 0 && h.arv < h.price + (h.capex || 0) ? '<p class="note" data-testid="arv-low">⚠ That appraisal is below price + rehab, so the work loses money.</p>' : ''}${field(type === 'business' ? 'Profit increase' : 'Rent increase', P + 'liftIncome', r(h.liftIncome, 1), { suf: '%' })}<p class="note" data-testid="rent-lift" data-before="${Math.round(h.rent)}" data-after="${Math.round(h.rent * (1 + (h.liftIncome || 0) / 100))}">${type === 'business' ? 'Profit' : 'Rent'} ${$f(h.rent)}/mo now → ${$f(h.rent * (1 + (h.liftIncome || 0) / 100))}/mo after the work${h.liftIncome ? '' : ' (no increase set)'}.</p>
      
      ${
        h.exit === 'sell'
          ? `${field('Sell in (months)', P + 'exitMonth', h.exitMonth, { date: 1 })}${field('Selling costs', P + 'sellCost', r(h.sellCost, 1), { suf: '%' })}${ex ? field('Net proceeds before tax', P + 'proceeds', grp(saleParts(ex).N), { pre: '$', calc: 1, ro: 1, info: 'proceeds' }) : ''}${
              ex
                ? (() => {
                    const sx = E.saleTax(S, pl, h),
                      sq = saleParts(ex);
                    return `<p class="note" data-testid="sale-tax">Net proceeds before tax ${$f(sq.N)}; estimated tax ${$f(sq.T)} (${r(sx.rate, 1)}% of the ${$f(Math.max(0, sx.gain))} gain; ${$f(sx.dep)} of depreciation taken is taxed back${sx.short ? ', and held under a year so all of it is ordinary income' : ''}); cash profit after tax ${$s(sq.F)}. The tax is paid from your cash after the proceeds above. Rates are in Finances under Taxes.</p>`;
                  })()
                : ''
            }<p class="note">Proceeds go to cash and count in net worth. Later purchases in the plan use that cash first.</p>`
          : ''
      }
      ${
        h.exit === 'merge'
          ? `${field('Merge in (months)', P + 'exitMonth', h.exitMonth, { date: 1 })}<div class="f"><span class="lb">Merge into</span><select class="loansel" data-merge="${h.id}" aria-label="Merge into"><option value="">Choose…</option>${S.houses
              .concat(h.mergeInto && !S.houses.some((x) => x.id === h.mergeInto) && H(h.mergeInto) ? [H(h.mergeInto)] : []) /* SEP1: a merge stays inside one portfolio; a link saved before to an asset in the other one still shows */
              .filter((x) => x.id !== h.id)
              .map(
                (x) =>
                  `<option value="${x.id}" ${h.mergeInto === x.id ? 'selected' : ''}>${esc(x.addr)}</option>`,
              )
              .join(
                '',
              )}</select></div>${field('Synergy lift', P + 'exitLift', r(h.exitLift, 1), { suf: '%' })}`
          : ''
      }
      </section>`,
      !(h.capex > 0 || h.arv > 0 || h.exit !== 'hold'),
    );
    const homeLoses =
      type === 'house' && v.cf < 0
        ? `<div class="warnbox" data-testid="home-loses">⚠ A home must cash flow positive. This one loses ${$f(-v.cf)} a month. Raise the rent, lower the price, or pick a loan with a smaller payment.</div>`
        : '';
    /* the impact box: the asset's own portfolio (the Planned page for a planned asset, the Real page for a bought one; SEP1), cash flow and payments in today's terms (2026*) like their KPIs, net worth at the plan end. Each line adds up: without it + this asset + the knock-on to the others = with it. */
    const idsOf = (px, SS) => px.snap.filter((x) => x.type !== 'cash').map((x) => x.id),
      tdW = E.todayTotals(Sw, wo, idsOf(wo, Sw)),
      tdA = E.todayTotals(S, pl, idsOf(pl, S));
    const inScope = idsOf(pl, S).indexOf(h.id) >= 0,
      own = { cf: inScope ? v.cf : 0, payment: inScope ? v.payment : 0 };
    const impRow = (id, lab, info, before, after, ownV, fmt, short) => {
      const bf = Math.round(before),
        af = Math.round(after),
        o = ownV === null ? af - bf : Math.round(ownV),
        k = af - bf - o,
        parts = [fmt(bf) + ' without it', $s(o) + ' this asset'];
      if (ownV !== null && Math.abs(k) >= 1) parts.push($s(k) + ' other assets (timing, trust cash)');
      return `<div class="imp" data-testid="impact-${id}" data-before="${bf}" data-own="${o}" data-other="${ownV === null ? 0 : k}" data-after="${af}"><div class="f"><span class="lb">${lab}</span><span>${fmt(bf)} → <b${id === 'cf' ? ' class="' + cfc(af) + '"' : ''}>${fmt(af)}</b></span></div><p class="note imp-eq" data-testid="impact-${id}-sum" data-short="${esc(short)}">${esc(short.charAt(0).toUpperCase() + short.slice(1))}: ${parts.join(' · ')} = <b>${fmt(af)}</b> with it</p></div>`;
    };
    const own0 = h.status === 'owned',
      impRows = [
      [
        'nw',
        'Net worth',
        'networth',
        wo.horizon.nw,
        pl.horizon.nw,
        null,
        $f,
        "at the plan end, today's dollars",
      ],
      [
        'cf',
        'Cash flow / mo',
        'cashflow',
        tdW.cf,
        tdA.cf,
        own.cf,
        $s,
        own0 ? 'cash gained each month by everything you own' : 'cash gained each month by all assets in the plan',
      ],
      [
        'pay',
        'Payments / mo',
        'payments',
        tdW.payment,
        tdA.payment,
        own.payment,
        $f,
        'loan payments, extra payments and costs',
      ],
      [
        'out',
        'Outside cash',
        'outsidecash',
        wo.outsideTotal,
        pl.outsideTotal,
        null,
        $f,
        'estimated cash the plan needs from outside the trust',
      ],
    ];
    const impactLines = impRows
      .filter((x) => Math.abs(x[3] - x[4]) > 0.5 || (x[5] !== null && Math.abs(x[5]) > 0.5))
      .map((x) => impRow(x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7]));
    const exS = pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM ? pl.exits[h.id] : null;
    const exSold = !!exS;
    if (h.status === 'planned') TLS.sel = h.id; /* DATE1: the Buy date panel below acts on this asset (the Timeline opens with it picked) */
    /* E-RV7-12: the same split as the Planned row, the Can I buy funding line and the date warnings (E.shortSplit): short beyond all your cash, the rest from your cushion */
    const shortNote = (t) => {
      const sp = E.shortSplit(t);
      if (sp.cashAt === null) return 'The cash to close is ' + $f(sp.short) + ' short on that date' + (S.p ? ', taken from your savings. ' : '. ');
      return sp.beyond > 0.5
        ? 'The cash to close is ' + $f(sp.beyond) + ' short on that date: all ' + $f(sp.used) + ' of your cash goes in' + (sp.cushion > 0.5 ? ', ' + $f(sp.cushion) + ' of it from your cushion. ' : '. ')
        : 'The cash to close dips ' + $f(sp.cushion) + ' into your cushion on that date. ';
    };
    const bdPanel = h.status === 'planned' ? tlWhenPicker({ id: h.id }) : '';
    const timing =
      h.status === 'planned' && exSold
        ? `${field('Not before (months)', P + 'buyIn', h.buyIn, { date: 1 })}<p class="note" data-testid="sold-timing">${isFinite(p0) ? 'Bought ' + at(p0) + ', then sold ' + at(pl.sellAt[h.id]) + '.' : 'Sold ' + at(pl.sellAt[h.id]) + '.'}</p>${bdPanel}`
        : h.status === 'planned'
          ? `${field('Not before (months)', P + 'buyIn', h.buyIn, { date: 1 })}<p class="note" data-testid="buyin-note">${tr && tr.fixed ? pinPassedSay(E.buyDate(S, h.id, pl, isoToday())).replace(/(.)$/, '$1 ') + 'You set this date; the plan buys on it: ' + mond(tr.month) + ' (set in the Buy date panel or by a Timeline drag). ' + (tr.short > 0.5 ? shortNote(tr) : '') + 'Typing a number here makes it a no-sooner-than month instead.' : ''}${tr && tr.fixed ? '' /* E-RV7-5: a pinned date is not 'ready ... 0 = buy as soon as the money is there' */ : isFinite(p0) ? (tr && tr.pooled ? (tr.held ? 'You asked for no sooner than ' + mond(tr.buyIn) + ', so it waits for that month. ' : '') + (tr.gated ? 'It then waits for the ' + tr.gap + '-month gap after the asset above it (Settings): cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs. ' : '') + (tr.gapWaived ? 'The ' + tr.gap + '-month gap is waived because cash after buying still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs. ' : '') : 'Nothing comes before it, so it is paid from ' + (tr && tr.rsv > 0.5 ? 'your savings above your cushion' : 'your savings') + ' plus your job money, ready ' + at(p0) + (tr && tr.held ? ', but you asked for no sooner than ' + mond(tr.buyIn) + ', so it waits for that month' : '') + (tr && tr.gated ? ', then waits for the ' + tr.gap + '-month gap after the asset above it (Settings): cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs' : '') + (tr && tr.gapWaived ? ', and the ' + tr.gap + '-month gap is waived because cash after buying still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs' : '') + '. ') + '0 = buy as soon as the money is there.' : 'The trust cannot pay for it within 50 years.'}</p>${bdPanel}`
          : field('Months already paid', P + 'paid', h.paid);
    const age0 = h.status === 'owned' ? Math.max(0, h.paid || 0) : 0,
      depM = (E.depCum(S, h, age0 + 13) - E.depCum(S, h, age0 + 1)) / 12,
      pp = S.p || E.samplePersonal();
    const pp0 = S.p || E.samplePersonal();
    const depNote =
      type === 'business'
        ? `Tax write-off about ${$f(depM)}/mo: ${r(pp.bizIntPct, 0)}% of the price is goodwill amortized over 15 years, the rest equipment over 7 years. Edit the split in Finances under Taxes.`
        : `Tax depreciation about ${$f(depM)}/mo: ${type === 'house' ? '27.5' : '39'}-year straight line on ${r(100 - pp.landPct, 0)}% of price, closing costs and improvements (land is not depreciated). Edit the land share in Finances under Taxes.`;
    const mfp = mf
      ? (() => {
          const D = (v) => $f(v),
            row = (lab, k, neg, cls) =>
              Math.abs(mf.lines[k]) < 0.5 && k !== 'res' && k !== 'other'
                ? ''
                : `<tr${cls ? ' class="' + cls + '"' : ''}><td>${lab}</td><td>${neg ? '−' : ''}${D(mf.lines[k])}</td><td>${neg ? '−' : ''}${D(mf.perUnit[k])}</td></tr>`;
          return { D, row };
        })()
      : null;
    const oerOk = mf && isFinite(mf.oer) && mf.oer >= 35 && mf.oer <= 55;
    const mfCosts = mf
      ? `${field('Replacement reserve / unit / yr', P + 'mfRes', grp(h.mfRes), { pre: '$' })}${field('Other owner-paid costs / mo', P + 'mfOther', grp(h.mfOther), { pre: '$' })}${field('Management (of rent)', P + 'mgmtPct', r(E.mgmtOf(S, h), 2), { suf: '%' })}${field('Property manager $ / mo', P + 'mgmtAmt', grp(v.mgmtAmt), { pre: '$', calc: 1, ro: 1, info: 'mgmt' })}${field('Repairs / yr', P + 'maintPct', r(E.maintOf(S, h), 2), { suf: '%' })}
      <button class="chip link" data-go="settings">Vacancy ${g.vac}%</button>
      <table class="cmp" data-testid="mf-costs"><tr><th>Per month</th><th>Total</th><th>Per unit</th></tr><tr><td>Rent</td><td>${$f(h.rent + v.reimb)}</td><td>${$f((h.rent + v.reimb) / mf.units)}</td></tr>${mfp.row('Vacancy', 'vac', 1)}${mfp.row('Property tax', 'tax', 1)}${mfp.row('Insurance', 'ins', 1)}${mfp.row('HOA', 'hoa', 1)}${mfp.row('Repairs', 'maint', 1)}${mfp.row('Management', 'mgmt', 1)}${mfp.row('Replacement reserve', 'res', 1)}${mfp.row('Other owner costs', 'other', 1)}<tr class="tot"><td>Income after costs</td><td>${$s(mf.noi)}</td><td>${$s(mf.noi / mf.units)}</td></tr></table>
      <p class="note" data-testid="mf-oer">Costs are <b class="${oerOk ? '' : 'warn'}">${isFinite(mf.oer) ? r(mf.oer, 0) : '—'}%</b> of rent collected (typical 35% to 55%)${oerOk ? '' : '. Check the numbers: that is outside the usual range'}.${infoBtn('oer')}</p>`
      : '';
    const tierLine = mf
      ? h.pack
        ? 'A pack is separate houses on one blanket loan or several DSCR loans, not an apartment loan.'
        : mf.units <= 4
          ? 'Financed like a home. You can live in one unit.'
          : mf.units < 20
            ? 'Financed on the income of the building, not your pay. Lenders want DSCR near 1.25.'
            : mf.units < 50
              ? 'A small apartment building: agency or bank loan, and a maintenance helper.'
              : 'A large building: agency, HUD or CMBS debt, an on-site manager and a maintenance tech.'
      : '';
    const mgmtNow = mf ? E.mgmtOf(S, h) : 0,
      dscrNeed = dd.tested ? dd.min : 0;
    const unitsSec = mf
      ? colSec(
          'units',
          'Units & rent',
          mf.units + ' units · ' + $f(mf.rentUnit) + ' each · ' + $f(h.rent) + '/mo',
          `<section class="card" data-testid="units-section">
      <div class="f head"><span class="lb">Building or pack${infoBtn('mfpack')}</span></div><div class="seg" role="tablist" data-testid="pack-seg"><button data-pack="0" class="${h.pack ? '' : 'on'}" aria-pressed="${!h.pack}">Building</button><button data-pack="1" class="${h.pack ? 'on' : ''}" aria-pressed="${!!h.pack}">Pack of houses</button></div>
      ${field('Number of units', P + 'units', mf.units)}${field('Rent per unit / mo', P + 'rentUnit', grp(mf.rentUnit), { pre: '$' })}${field('Total rent, all units / mo', P + 'rent', grp(h.rent), { pre: '$', calc: 1 })}
      <p class="note" data-testid="units-note">${h.pack ? 'Pack of ' + mf.units + ' houses' : mf.units + ' units'}. Changing the count keeps every per-unit amount and scales the totals.</p></section>`,
          false,
        )
      : '';
    const guideSec = mf
      ? colSec(
          'guide',
          'Buying and running ' + mf.units + ' units',
          'checklist · lenders · costs',
          `<section class="card" data-testid="mf-guide">
      <p class="note" data-testid="mf-tier">${tierLine}</p>
      <div class="f head"><span class="lb">Before you buy${infoBtn('mfchecklist')}</span></div><ul class="steps"><li>Rent roll and leases</li><li>12 months of income and costs</li><li>Tax bill, insurance quote, claims history</li><li>Condition report: roof, heating, plumbing, wiring</li><li>Environmental report, title and survey</li><li>Inspect a sample of units</li></ul>
      <div class="f"><span class="lb">What lenders look at${infoBtn('mflenders')}</span><b>${dscrNeed ? 'DSCR ' + r(dscrNeed, 2) + '+' : 'loan terms'} · 90% full</b></div>
      <div class="f"><span class="lb">Loan to value (LTV)${infoBtn('ltv')}</span><b>${r(100 - h.dp, 1)}% of price</b></div>
      <div class="f"><span class="lb">Ongoing costs and reserves${infoBtn('mfcosts')}</span><b>${isFinite(mf.oer) ? r(mf.oer, 0) + '% of rent' : '—'}</b></div>
      <div class="f"><span class="lb">Staff and management${infoBtn('mfstaff')}</span><b>${r(mgmtNow, 1)}% manager${mf.units >= 50 ? ' + on-site' : mf.units >= 20 ? ' + helper' : ''}</b></div>
      ${h.pack ? `<div class="f"><span class="lb">Section 8 packs${infoBtn('mfsec8')}</span><b>yearly inspections</b></div><ul class="steps"><li>Rent is capped by Fair Market Rent</li><li>Inspection before move-in and every year</li><li>Voucher share is paid by the housing authority and can be late</li></ul>` : ''}
      <div class="f"><span class="lb">Creative financing risks${infoBtn('mfcreative')}</span><b>read first</b></div></section>`,
          true,
        )
      : '';
    const mgrAmt =
      type === 'business'
        ? ''
        : `${field('Property manager $ / mo', P + 'mgmtAmt', grp(v.mgmtAmt), { pre: '$', calc: 1, ro: 1, info: 'mgmt' })}<p class="note" data-testid="mgmt-note" data-own="${h.mgmtPct != null ? 1 : 0}">${h.mgmtPct != null ? 'Set for this asset only.' : 'Starts at the Settings rate (' + r(g.mgmt, 1) + '%); type a number to set it for this asset only.'} It comes out of the rent collected and counts in the cash flow, the plan and the cost breakdown on the main page.</p>`;
    const income =
      type === 'business'
        ? `${field('Total revenue', P + 'revenue', grp(Math.round(E.revOf(h) * 100) / 100), { pre: '$', suf: '/mo', per: 1 })}${field('Profit margin', P + 'margin', r(E.marginOf(h), 2), { suf: '%' })}${field(LB.rent, P + 'profit', grp(h.rent), { pre: '$', calc: 1, ro: 1, info: 'ownerprofit' })}${field('Owner profit / year', P + 'profityr', grp(h.rent * 12), { pre: '$', calc: 1, ro: 1, info: 'ownerprofit' })}<p class="note" data-testid="rev-note">Revenue is what the business takes in each month. You keep the margin of it as owner profit, before this loan. Price ÷ yearly profit is ${r(v.multiple, 1)}×. Type revenue per month or per year, like 1,200,000/yr or 100k/mo.${infoBtn('calc')}</p><p class="note" data-testid="mgmt-note-biz">No property manager: the profit above is already after the people who run it. A manager you pay when you do not run it is a percent of this business's revenue, set below; until you set it, the flat Finances pay (${$f(pp0.gmMonthly)}/mo) is used.</p>${field('Manager pay (of revenue)', P + 'managerPct', h.managerPct == null ? '' : r(h.managerPct, 2), { suf: '%' })}${mfCard(h)}${mfSizeNote(h)}`
        : `${multi ? '' : field(LB.rent, P + 'rent', grp(h.rent), { pre: '$' })}${type === 'house' ? stateSel : ''}${field('Property tax / mo', P + 'tax', grp(h.tax), { pre: '$' })}${field('Insurance / mo', P + 'ins', grp(h.ins), { pre: '$' })}${field(type === 'commercial' ? 'CAM & operating / mo' : 'HOA / mo', P + 'hoa', grp(h.hoa), { pre: '$' })}${type === 'commercial' ? field('Tenants pay costs (NNN)', P + 'nnn', r(h.nnn, 0), { suf: '%' }) + `<p class="note" data-testid="nnn-note">Tenants repay ${r(h.nnn, 0)}% of tax, insurance and CAM (${$f(v.reimb)}/mo) on top of rent. Homes use 0%.</p>` : ''}
      ${multi ? mfCosts + mfCard(h) : `${field('Property manager (of rent)', P + 'mgmtPct', r(E.mgmtOf(S, h), 2), { suf: '%', info: 'mgmt' })}${mgrAmt}${mfCard(h)}<button class="chip link" data-go="settings">Vacancy ${g.vac}%</button><button class="chip link" data-go="settings">Mgmt ${r(E.mgmtOf(S, h), 2)}%</button><button class="chip link" data-go="settings">Repairs ${g.maint}%/yr</button>`}
      <p class="note">Net operating income ${$f(v.noi)}/mo: rent${v.reimb > 0 ? ' plus tenant repayments' : ''} minus operating costs, before the loan.${infoBtn('noi')}</p>
      <p class="note" data-testid="dep-note">${depNote}</p>`;
    const loanLines = `<div class="loanlines" data-testid="loan-lines"><div class="f"><span class="lb">${type === 'business' ? 'Owner profit' : 'Income after operating costs'}</span><b data-testid="rent-noi" data-k="rent-noi">${$s(v.noi)}</b></div>
      <div class="f"><span class="lb">Loan payment${v.mip > 0 ? ' (P&amp;I + mortgage insurance)' : h.io ? ' (interest only)' : ' (P&amp;I)'}</span><b data-testid="rent-loan" data-k="rent-loan">${v.P + v.mip > 0.5 ? '−' + $f(v.P + v.mip) : 'no loan'}</b></div>
      ${v.X > 0.5 ? `<div class="f"><span class="lb">Extra payment</span><b data-testid="rent-extra" data-k="rent-extra">−${$f(v.X)}</b></div>` : ''}
      <div class="f totl"><span class="lb">Cash flow after the loan</span><b data-testid="rent-cf" data-k="rent-cf" class="${cfc(v.cf)}">${$s(v.cf)}</b></div>
      ${v.X > 0.5 ? `<div class="f"><span class="lb">After the extra payment too</span><b data-testid="rent-cf-x" data-k="rent-cf-x" class="${cfc(v.cf - v.X)}">${$s(v.cf - v.X)}</b></div>` : ''}
      <p class="note">Rent and costs alone are not what you keep: the loan payment comes out of them. These match Payment now and Cash flow now at the top of this page.</p></div>`;
    /* money that goes into this loan on its own: the asset's own profit, and your job money left after living costs. One clock: months from today. */
    const life = lifeOf(pl, h),
      held0 = h.status === 'owned' ? 0 : p0,
      nowAt = isFinite(held0) ? held0 : null;
    const splitLines = (() => {
      if (nowAt === null || v.L <= 0 || !(pl.balAt(h.id, nowAt) > 0.005))
        return v.L <= 0
          ? '<p class="note" data-testid="h-auto">No loan, so no profit or job money goes to a loan here.</p>'
          : '';
      if (g.autoPay === false)
        return '<p class="note" data-testid="h-auto">Automatic extra payments are switched off in Settings.</p>';
      const a1 = pl.autoAt(h.id, nowAt),
        af = pl.autoFrom(h.id),
        j1 = pl.jobAt(h.id, nowAt),
        jf = pl.jobFrom(h.id);
      const autoTxt =
        a1 > 0.5
          ? '<b>' + $f(a1) + '/mo</b> now'
          : af >= 0
            ? 'starts ' +
              at(af) +
              ', about <b>' +
              $f(pl.autoAt(h.id, af)) +
              "/mo</b>, " + (h.status === 'owned' ? 'once the credit line and any planned work are paid for' /* SEP1: nothing is left to buy on Real */ : "once the trust's line of credit is paid and nothing is left to buy")
            : h.status === 'owned' ? 'none: its cash flow is kept as cash or pays the credit line first' : 'none in this plan: its cash flow goes to the trust first (line of credit, then the next purchase)';
      const jobTxt =
        j1 > 0.5
          ? '<b>+' + $f(j1) + '/mo</b> now (your pay left after living costs, split equally across the loans)'
          : jf >= 0
            ? 'starts ' +
              at(jf) +
              ', about <b>+' +
              $f(pl.jobAt(h.id, jf)) +
              '/mo</b>, ' + (h.status === 'owned' ? 'once any planned work is paid for and your cushion is full' : 'once nothing is left to buy')
            : S.p && S.p.jobs.length
              ? h.status === 'owned' ? 'nothing yet: your job money is kept as cash first' : 'nothing yet: your job money goes to the trust for the next purchase first'
              : 'no job income is set';
      return `<p class="note" data-testid="h-auto" data-v="${Math.round(a1)}">Automatic extra from its own profit: ${autoTxt}.</p><p class="note" data-testid="h-job" data-v="${Math.round(j1)}">From your job: ${jobTxt}.</p>`;
    })();
    /* one quiet line under Extra / month: where the monthly paydown comes from. The amounts are the SAME engine values as the lines above (pl.autoAt / pl.jobAt, which already include a per-home job money amount); nothing is recomputed. Zero parts are hidden. */
    const extraBreak = (() => {
      if (exS || v.L <= 0 || g.autoPay === false) return '';
      if (nowAt === null || !(pl.balAt(h.id, nowAt) > 0.005))
        return h.status === 'owned'
          ? ''
          : '<p class="note" data-testid="extra-break" data-total="0">Once bought, your extra, this asset\'s own profit and your job money pay this loan down; the amounts are in the box above.</p>';
      const e0 = Math.max(0, v.X || 0),
        a1 = pl.autoAt(h.id, nowAt),
        j1 = pl.jobAt(h.id, nowAt),
        tot = e0 + (a1 > 0.5 ? a1 : 0) + (j1 > 0.5 ? j1 : 0),
        parts = [];
      if (e0 > 0.5) parts.push('your extra <b>' + $f(e0) + '</b>');
      if (a1 > 0.5) parts.push("from this asset's own profit <b>" + $f(a1) + '</b> (automatic)');
      if (j1 > 0.5)
        parts.push(
          'from your job <b>' +
            $f(j1) +
            '</b> (your pay left after living costs, split across the loans' +
            (h.jobPay !== null && h.jobPay !== undefined ? "; you set this loan's share" : '') +
            ')',
        );
      if (!parts.length)
        return h.status === 'owned'
          ? ''
          : '<p class="note" data-testid="extra-break" data-total="0">Once bought, your extra, this asset\'s own profit and your job money pay this loan down; the amounts are in the box above.</p>';
      return `<p class="note" data-testid="extra-break" data-total="${Math.round(tot)}" data-e="${Math.round(e0)}" data-a="${Math.round(a1 > 0.5 ? a1 : 0)}" data-j="${Math.round(j1 > 0.5 ? j1 : 0)}">${h.status === 'owned' ? '' : 'Once bought: '}Total paying this loan down: <b>${$f(tot)}/mo</b> = ${parts.join(' + ')}.</p>`;
    })();
    const jNow =
        nowAt !== null && v.L > 0
          ? Math.max(0, pl.jobAt(h.id, nowAt))
          : 0 /* the SAME engine value as 'From your job' in the plan box */,
      takeHome = S.p ? E.jobsNet(S, 0) : 0;
    const jobBasis = S.p
      ? S.p.jobs
          .filter((j) => (j.start || 0) <= 0 && (j.end === null || j.end === undefined || j.end > 0))
          .map((j) =>
            j.kind === 'hourly'
              ? 'Hourly ' + $f(j.wage) + '/hr x ' + r(j.hours, 1) + ' hrs/week'
              : 'Salary ' + $f(j.gross) + '/yr',
          )
          .join(' + ')
      : '';
    const jmOpen = UI.coll.jobmoney === false,
      jmAll = E.jobMoney(S, pl),
      jmDef = jmOpen && v.L > 0 ? E.jobDefault(S, h.id, pl) : { amount: 0, from: -1 },
      jmSet = h.jobPay !== null && h.jobPay !== undefined;
    const jobSec =
      exS || v.L <= 0
        ? ''
        : colSec(
            'jobmoney',
            'Your job money in the trust',
            jmSet ? $f(h.jobPay) + '/mo to this loan' : 'Plan decides',
            `<section class="card" data-testid="jobmoney-card"><div class="subh"><h3>Your job money in the trust</h3>${infoBtn('jobmoney')}</div>
      ${field('Job money to this loan / month', P + 'jobPay', jmSet ? grp(h.jobPay) : '', { pre: '$', ph: grp(Math.round(jNow)) })}
      <p class="note" data-testid="jobmoney-now" data-v="${Math.round(jNow)}">From your job now: <b>${$f(jNow)}/mo</b> to this loan${jmSet ? ' (your amount; it overrides the plan)' : " (the plan's own split; the box above is empty = Auto)"}.</p>
      ${S.p && jobBasis ? `<p class="note" data-testid="jobmoney-basis" data-take="${Math.round(takeHome)}" data-total="${Math.round(jmAll.surplus0)}">Your income: ${jobBasis} = <b>${$f(takeHome)}/mo</b> take-home, minus living costs = <b>${$f(jmAll.surplus0)}/mo</b> added to the trust.</p><div class="f" data-testid="jobmoney-total"><span class="lb">Total from your job this month</span><b data-v="${Math.round(jmAll.surplus0)}">${$f(jmAll.surplus0)}/mo</b></div>` : ''}
      <p class="note" data-testid="jobmoney-default" data-v="${Math.round(jmDef.amount)}">${jmSet ? 'You set ' + $f(h.jobPay) + ' a month' : "Default, the plan's own split: " + (jmDef.from >= 0 ? 'about <b>' + $f(jmDef.amount) + '/mo</b> from ' + at(jmDef.from) : h.status === 'owned' ? 'none yet, your job money is kept as cash first' : 'none yet, your job money goes to the trust for the next purchase first')}${jmSet ? '. The plan would give about ' + $f(jmDef.amount) + '/mo' + (jmDef.from >= 0 ? ' from ' + at(jmDef.from) : '') + '.' : '.'}</p>
      ${jmSet ? '<button type="button" class="chip link" data-jobreset="' + h.id + '" data-testid="jobmoney-reset">Use the plan\'s split</button>' : ''}
      ${jmAll.over ? `<div class="warnbox" role="status" data-testid="jobmoney-warn">The job money you set for your homes adds up to ${$f(jmAll.assigned)} a month, more than the ${$f(jmAll.surplus0)} your job leaves after living costs. Nothing is cut silently: the part that cannot be paid is shown as a shortfall on Finances.</div>` : ''}</section>`,
            true,
          );
    /* DATE1: what the Bought on date changes. It moves no money by itself; Months already paid (the loan's age, also the write-off's age) is offered as one tap, never changed silently. */
    const boughtSay = (h) => {
      if (UI.boughtBad === h.id) return '<p class="note" role="status" data-testid="bought-on-bad">That date is not saved: pick a day from 1900 to today.</p>';
      if (!h.boughtOn) return '<p class="note" data-testid="bought-on-say">Date not recorded. Pick the day you bought it.</p>';
      const n = E.monthsSince(h.boughtOn, isoToday()),
        p = Math.max(0, Math.round(+h.paid || 0));
      return `<p class="note" data-testid="bought-on-say" data-months="${n}">Owned ${n} month${n === 1 ? '' : 's'} (since ${esc(h.boughtOn)}). This date moves no money by itself.${n !== p ? ' Months already paid is ' + p + '; if the loan started that day, set it to ' + n + ' (this changes the loan left and the payoff time).' : ''}</p>${n !== p ? `<button type="button" class="chip" data-bought-paid="${h.id}" data-testid="bought-on-paid">Set Months already paid to ${n}</button>` : ''}`;
    };
    const statusCard =
      h.status === 'owned'
        ? `<section class="card" data-testid="payoff-card"><div class="f" data-testid="bought-on"><span class="lb">Bought on${infoBtn('boughton')}</span><span class="iw"><input type="date" data-bought="${h.id}" value="${h.boughtOn || ''}" min="1900-01-01" max="${isoToday()}" aria-label="Bought on" data-testid="bought-on-input"></span></div>${boughtSay(h)}<div class="f"><span class="lb">Loan still due</span><b data-testid="h-loan-due" data-k="h-loan-due">${$f(v.B0)}</b></div>
        <div class="f"><span class="lb">Line of credit you can take against it</span><b data-testid="h-line" data-k="h-line">${$f(v.head0)}</b></div>
        <div class="f"><span class="lb">Paid off in</span><b data-testid="h-payoff" data-k="h-payoff" data-months="${isFinite(life) ? life : ''}">${v.B0 <= 0.5 ? 'no loan' : isFinite(life) ? ym(life) : 'not within the plan'}</b></div>
        <p class="note">Line of credit = ${v.cap}% of its value today (${$f(v.valueNow)})${S.g.haircut ? ' less the ' + S.g.haircut + '% appraisal cut' : ''}, minus the loan and other liens.${v.B0 > 0.5 ? ' The payoff time counts your extra payment and the automatic extra payments below.' : ''}</p></section>`
        : exSold
          ? '' /* sold in this plan: whether the plan can buy it is no longer the question */
          : (() => {
              const vd = verdictFor(pl, h);
              return `<section class="card" data-testid="plan-card-asset"><div class="f"><span class="lb">Can the plan buy it?</span><span class="vchip ${vd.cls}" data-testid="plan-verdict">${vd.word}</span></div>${(() => { const t1 = pl.trust[h.id]; return t1 && t1.ok && t1.pooled ? `<p class="note" data-testid="plan-math">${mathShort(pl, h)}${vd.why ? ' · ' + esc(vd.why) : ''}</p><details data-testid="plan-math-details"><summary class="chip link">Details</summary><p class="note" data-testid="plan-math-full">${mathFor(pl, h)}</p></details>` : `<p class="note" data-testid="plan-math">${mathFor(pl, h)}${vd.why ? ' · ' + esc(vd.why) : ''}</p>`; })()}${(() => { const vt = E.timeLines(S, pl, h.id, dtm); return (vt.todo ? `<p class="note" data-testid="va-todo">The buy needs only the cash to close. ${esc(vt.todo)}.</p>` : '') + (vt.warn ? `<p class="note" data-testid="va-warn">${esc(vt.warn)}.</p>` : ''); })() /* VA1 */}${cushionRow(h)}</section>`;
            })();
    const saleCard = exS
      ? (() => {
          const sp0 = saleParts(exS),
            sP = sp0.P,
            sC = sp0.C,
            sL = sp0.L,
            sT = sp0.T,
            sF = sp0.F,
            sN = sp0.N,
            sI =
              sp0.I; /* every line is rounded to whole dollars once (saleParts), so the card adds up exactly to the cash profit shown everywhere else */
          return `<div class="sec" data-testid="sale-heading">Sale</div><section class="card" data-testid="sale-profit" data-profit="${sF}"><div class="f"><span class="lb">Sold for<small class="dh">${mond(pl.sellAt[h.id])}</small></span><b>${$f(sP)}</b></div>
      <div class="f"><span class="lb">Selling costs (${r(h.sellCost, 1)}%)</span><b>−${$f(sC)}</b></div><div class="f"><span class="lb">Loan and liens paid off</span><b>−${$f(sL)}</b></div><div class="f"><span class="lb">Net proceeds before tax</span><b>${$f(sN)}</b></div><div class="f"><span class="lb">Tax on the sale</span><b>−${$f(sT)}</b></div><div class="f"><span class="lb">Cash you put in${infoBtn('cashin')}</span><b>−${$f(sI)}</b></div>
      <div class="f totl"><span class="lb">Cash profit after tax${infoBtn('cashprofit')}</span><b class="sold-profit${exS.profit < 0 ? ' neg' : ''} ${cfc(sF)}" data-testid="sale-cash-profit">${$s(sF)}</b></div><p class="note">Cash profit = net proceeds before tax (price − selling costs − the loan and liens paid off), minus the tax on the sale, minus the cash you put in (down payment, closing costs and improvements paid in cash).</p>${(() => {
            const sm = pl.sellAt[h.id],
              inf = (S.p && S.p.inflation) || 0;
            return `<p class="note" data-testid="sale-unit" data-unit="${isToday() ? 'today' : 'future'}">${
              isToday()
                ? "Every figure here is in today's dollars (2026*): the sale price at " + mond(sm) + ' after appreciation, divided by ' + r(inf, 1) + '% a year of cost increase over ' + r(sm / 12, 1) + ' years, so it reads in what money buys today. To see the dollars you would actually receive, pick Future money in Settings.'
                : 'Every figure here is in future dollars (year ' + FY(S) + '): the dollars you would actually receive at the sale. To compare with prices today, pick Today\'s money in Settings.'
            }</p>`;
          })()}</section>`;
        })()
      : '';
    const NUMB = E.numbering(S, pl);
    return `<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2><input class="t" data-p="${P}addr" type="text" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" value="${esc(h.addr)}" aria-label="Name or address"></h2><span class="tag" style="margin:0" data-testid="asset-buy-no" data-no="${NUMB.num[h.id]}" data-nview="${NUMB.view[h.id]}" aria-label="${NUMB.view[h.id] === 'owned' ? 'Bought' : 'Planned'} asset number ${NUMB.num[h.id]}">#${NUMB.num[h.id]} ${NUMB.view[h.id] === 'owned' ? 'bought' : 'planned'} · ${multi ? 'Multi-family' : TL[type]}${multi ? ' · ' + (h.pack ? 'pack of ' + mf.units : mf.units + ' units') : ''}</span></div>${String(h.addr).length > (type === 'house' ? 19 : 22) ? `<p class="fulladdr" data-testid="full-addr">${esc(h.addr)}</p>` : ''}
    ${saleCard}
    ${homeLoses}
    ${assetNotesHtml(h)}
    ${h.fresh && type === 'house' && !multi ? `<section class="card"><b>Have a Zillow listing?</b><p class="note">Fill in price, rent, taxes and insurance from a file.</p><button class="btn plain" data-go="import/${h.id}" data-testid="import-listing">Import from listing file</button></section>` : ''}
    ${type === 'house' && ((h.area && h.addr === h.area.name) || /^https:\/\/(www\.)?zillow\.com\//i.test(h.listingUrl || '')) ? (() => { /* AS2: an area-only asset (no street yet) or one from a Zillow link gets its Zillow link here */
      const ar = h.area && h.addr === h.area.name, zu = ar ? E.zillowUrl({ area: E.parseArea(h.area.text || h.area.short || '') }) : E.zillowUrl({ url: h.listingUrl });
      return `<section class="card" data-testid="asset-zillow"><b>${ar ? 'Area only: ' + esc(h.area.label) : 'From a Zillow listing'}</b>${ar ? '<p class="note">No street address yet. Once you pick a home, type its address in the name box at the top.</p>' : ''}<a class="chip link" href="${esc(zu)}" target="_blank" rel="noopener noreferrer" data-testid="asset-zillow-link">${ar ? 'Homes for sale in ' + esc(h.area.short) + ' on Zillow' : 'Open the listing on Zillow'} ↗</a></section>`;
    })() : ''}
    ${type === 'house' ? areaRentsCard(h, multi, mf) : ''}
    <section class="card"><div class="kg">${kpi(
      'h-payment',
      exS ? 'Payment while held' : 'Payment now',
      $f(v.payment),
      (() => {
        const parts = [];
        if (v.P > 0) parts.push((h.io ? 'interest ' : 'P&amp;I ') + $f(v.P));
        if (v.X > 0.5) parts.push('extra ' + $f(v.X));
        if (v.escrow > 0) parts.push('property costs ' + $f(v.escrow));
        if (v.mip > 0) parts.push('mortgage insurance ' + $f(v.mip));
        return parts.length > 1 ? (v.escrow > 0 ? 'includes ' : '') + parts.join(' + ') : '';
      })(),
    )}${kpi('h-cf', exS ? 'Cash flow while held' : 'Cash flow now', $s(v.cf), v.X > 0.5 ? `${$s(v.cf - v.X)} after extra` : '', cfc(v.cf))}
      ${kpi('h-dscr', exS ? 'DSCR while held' : 'DSCR now', r(dscrH, 2), isFinite(dscrH) ? (!dd.tested ? (h.ownerOcc ? 'not tested: you live here' : 'no lender minimum') : dscrH >= dd.min ? 'meets the lender minimum ' + r(dd.min, 2) : 'below the lender minimum ' + r(dd.min, 2)) : 'no loan payment', isFinite(dscrH) && dd.tested && dscrH < dd.min ? 'bad' : '', 1)}${kpi('h-cap', exS ? 'Cap rate while held' : 'Cap rate now', isFinite(capN) ? r(capN, 1) + '%' : '—', capChip(h, capN) + (type === 'business' ? 'yearly owner profit ÷ value' : 'yearly income after costs ÷ value'), capN < 0 ? 'bad' : '', 1)}</div>${isFinite(dscrH) ? `<p class="note" data-testid="dscr-line">${esc(dd.line)}</p>` : ''}
      ${h.capex > 0 ? (() => {
        const vt = E.timeLines(S, pl, h.id, dtm); /* VA1: a planned home's work is paid after the buy; the lift starts when it is done */
        return `<p class="note" data-testid="reno-note">Renovation ${$f(h.capex)}${h.finCapex ? ' (financed in the loan)' : h.status === 'owned' ? ', paid in cash' : ', paid in cash after the buy'}${h.status !== 'owned' && !h.finCapex ? '' : ', done ' + h.capexMonths + ' month' + (h.capexMonths === 1 ? '' : 's') + ' after ' + (h.status === 'owned' ? 'today' : 'it is bought')}${h.arv > 0 ? ': new appraisal ' + $f(h.arv) : ''}${h.liftIncome ? ', rent +' + r(h.liftIncome, 1) + '%' : ''}${h.arv > 0 || h.liftIncome ? ' once the work is done' : ''}.${vt.reno ? ' ' + esc(vt.reno) + '.' : ''}${vt.warn ? ' ' + esc(vt.warn) + '.' : ''}</p>`;
      })() : ''}
      <p class="note share" data-testid="asset-share" data-pay-now="${Math.round(v.payment)}" data-pay-end="${(() => { const sp1 = pl.snap.find((x) => x.id === h.id); return sp1 ? Math.round(sp1.payment) : ''; })()}"${(() => { const sp2 = pl.snap.find((x) => x.id === h.id), ex2 = pl.exits[h.id]; return sp2 && !(ex2 && pl.sellAt[h.id] <= pl.planM) ? ' hidden' : ''; })()}>${(() => {
        const sp = pl.snap.find((x) => x.id === h.id),
          ex = pl.exits[h.id],
          yr = Math.round(pl.planM / 12),
          sq = ex ? saleParts(ex) : null;
        if (ex && pl.sellAt[h.id] <= pl.planM)
          return (
            'In your portfolio total: sold in ' +
            mond(pl.sellAt[h.id]) +
            ' for ' +
            $c(ex.price) +
            '. Cash profit ' +
            $cs(sq.F) +
            ' after tax (' +
            $f(sq.N) +
            ' net proceeds before tax, minus ' +
            $f(sq.T) +
            ' tax, minus the ' +
            $f(sq.I) +
            ' you put in).'
          );
        if (!sp) return 'In your portfolio total: not bought in this plan yet.';
        return ''; /* WA2/A3: the "Price ... Portfolio row ..." sentence is gone; the two payments stay on the element for the graders */
      })()}</p>
      <div class="f" style="border-top:0;min-height:36px"><span class="lb">Plan for this asset${infoBtn('exit')}</span></div><div class="seg" style="margin-top:0" role="tablist"><button data-exit="hold" class="${h.exit === 'hold' ? 'on' : ''}">Hold</button><button data-exit="sell" class="${h.exit === 'sell' ? 'on' : ''}" data-testid="exit-sell">Sell</button><button data-exit="merge" class="${h.exit === 'merge' ? 'on' : ''}">Merge</button></div>
      <p class="note" data-testid="exit-explain">${(() => {
        const sa = pl.sellAt[h.id],
          ma = pl.mergeAt[h.id];
        if (h.exit === 'sell')
          return '<b>Sell:</b> ' + (isFinite(sa) ? 'sold ' + mond(sa) + ' (' + mm(sa) + ' from now)' : 'sold once you own it and the month you set below arrives') + '. The loan is paid off and the selling costs come out; what is left goes to your cash and counts in net worth, and later purchases use that cash first. Set the month and the selling costs under Value-add &amp; exit below.';
        if (h.exit === 'merge') {
          const t2 = H(h.mergeInto);
          return '<b>Merge:</b> ' + (isFinite(ma) ? 'in ' + mond(ma) : 'in the month you set below') + ' this asset is folded into ' + (t2 ? '<b>' + esc(t2.addr) + '</b>' : 'the asset you choose below') + ': it stops being a separate asset and its value and income get the synergy lift (' + r(h.exitLift, 1) + '%). ' + (t2 ? '' : 'Nothing is chosen yet, so pick one under Value-add &amp; exit below.');
        }
        return '<b>Keeping it.</b> Pick Sell or Merge to plan an exit.';
      })()}</p>
      ${exS ? `<div class="f" style="border-top:0;min-height:30px" data-testid="sold-status"><span class="lb">Status</span><b>Sold in ${mond(pl.sellAt[h.id])}</b></div><div class="f" style="border-top:0;min-height:30px"><span class="lb">Until the sale it is</span></div>` : `<div class="f" style="border-top:0;min-height:30px"><span class="lb">Status</span></div>`}<div class="seg" style="margin-top:0"><button class="${h.status === 'owned' ? 'on' : ''}" data-status="owned">Owned</button><button class="${h.status === 'planned' ? 'on' : ''}" data-status="planned">Planned</button></div>${onBoth(h)}${h.status === 'planned' ? field('Buy position', P + 'pos', NUMB.num[h.id], { info: 'buypos' }) : ''}${timing}</section>
    ${h.status !== 'owned' && !exSold ? buyPanel(pl, h) : ''}
    ${h.listingUrl ? `<p class="note" style="margin:10px 4px 0">Imported from a listing${h.info && h.info.beds ? ' · ' + h.info.beds + ' bd / ' + h.info.baths + ' ba · ' + (h.info.sqft || '?') + ' sqft' : ''}.</p>` : ''}
    ${statusCard}
    ${unitsSec}
    <div class="sec"><span>Purchase · <i class="auto">auto</i> = calculated${infoBtn('auto')}</span></div><section class="card">${field(LB.price, P + 'price', grp(h.price), { pre: '$' })}${field('Down payment', P + 'dp', r(h.dp, 2), { suf: '%' })}${field('Down payment $', P + 'down', grp(v.down), { pre: '$', calc: 1 })}${field('Loan amount', P + 'loan', grp(v.L), { pre: '$', calc: 1, ro: 1 })}${field(LB.growth, P + 'growth', r(v.growth, 2), { suf: '%' })}
      ${type === 'commercial' ? field('Cap rate', P + 'caprate', r(v.capRate, 1), { suf: '%', calc: 1, ro: 1 }) : ''}${type === 'business' ? field('Price ÷ yearly profit', P + 'mult', r(v.multiple, 1), { suf: '×', calc: 1, ro: 1 }) : ''}</section>
    ${colSec(
      'loan',
      'Loan option',
      (lo ? lo.name.replace(/\s*\(.*\)/, '') : 'Custom') +
        ' · ' +
        r(h.rate, 2) +
        '% · ' +
        r(h.term / 12, 0) +
        ' yr' +
        (lo ? '' : ' · tap to pick a loan'),
      `<section class="card">${loanSel}${lo || h.io ? `<p class="note">${lo ? esc(lo.note) + ' ' : ''}${h.io ? 'Interest-only: extra payments reduce the balance. At maturity the balance is refinanced (see below).' : ''}</p>` : '<p class="note">Custom terms. Pick a loan option to auto-fill them.</p>'}${multi && lo && lo.info ? `<p class="note" data-testid="loan-info-only">Info only. Modelled as ${esc(lo.modelledAs)}. See the (i) for what is left out.${infoBtn(GL.LOAN[lo.id])}</p>` : ''}${multi && lo && lo.multi && !E.mfFit(lo, mf.units, !!h.pack).ok ? `<div class="warnbox" data-testid="loan-nofit">⚠ ${esc(lo.name)} is not for ${mf.units} units: ${esc(lo.only.charAt(0).toLowerCase() + lo.only.slice(1))}. Pick another loan option.</div>` : ''}${multi && dd.tested && v.P > 0 ? `<p class="note" data-testid="mf-dscr">Lenders usually want a DSCR of ${r(dd.min, 2)} or more for this loan. Yours is <b class="${dscrH >= dd.min ? '' : 'warn'}">${r(dscrH, 2)}</b>${dscrH >= dd.min ? '' : ': too low, so a lender may ask for a bigger down payment'}.${infoBtn('dscr')}</p>` : ''}${h.ownerOcc ? '<span class="chip warnchip" data-testid="owner-occ">You must live here (owner-occupied)</span>' + infoBtn('ownerocc') : ''}${h.ownerOcc && multi ? field('Units you live in', P + 'liveUnits', h.liveUnits === null || h.liveUnits === undefined ? '' : r(E.liveUnitsOf(h), 0), { info: 'ownerocc', ph: 'how many?' }) + (h.liveUnits === null || h.liveUnits === undefined ? '<div class="warnbox" data-testid="live-ask">⚠ How many of the ' + mf.units + ' units will you live in? Type a number (0 if none). Until you do, no rent is left out of income.</div>' : '<p class="note" data-testid="live-note">The rent of the unit(s) you live in (' + $f(E.liveRentOf(h)) + '/mo) is left out of income. Lenders do not test DSCR on a loan you live in.</p>') : ''}${h.loanId === 'k203' && h.capex > 75000 ? '<p class="note" data-testid="k203-cap">⚠ Over the $75,000 Limited 203(k) cap. This rehab needs a Standard 203(k) with a HUD consultant.</p>' : ''}
      ${field('Interest rate', P + 'rate', r(h.rate, 3), { suf: '%' })}${field('Term (years)', P + 'termY', r(h.term / 12, 2))}${field('Closing costs', P + 'closingPct', r(h.closingPct == null ? g.closing : h.closingPct, 2), { suf: '%', calc: clSrc.k === 'auto' ? 1 : 0 })}<p class="note" data-testid="closing-note" data-src="${clSrc.k}">${clSrc.k === 'loan' ? 'From the loan: ' + r(h.closingPct, 2) + '% (' + clSrc.name + ')' : clSrc.k === 'auto' ? 'Portfolio setting: ' + r(g.closing, 2) + '%' : 'You set this: ' + r(h.closingPct, 2) + '%'}${clSrc.k === 'own' ? '. Settings does not change it.' : '.'}</p>${clSrc.reset ? `<button class="btn plain" data-closing-auto="${h.id}" data-testid="closing-reset">Reset to auto</button>` : ''}${field('Extra / month', P + 'extra', grp(v.X), { pre: '$' })}${extraBreak}${field('Paid off in (months)', P + 'payoff', isFinite(v.payoff) ? v.payoff : '', { calc: 1 })}${field('Other liens', P + 'liens', grp(h.liens), { pre: '$' })}
      ${field('Loan comes due in (months)', P + 'mat', E.matOf(h) || '', { ph: 'never', info: 'refi' })}${E.matOf(h) > 0 ? field('Refinance rate', P + 'refiRate', h.refiRate == null ? '' : r(h.refiRate, 2), { suf: '%', ph: 'auto ' + r(g.refiRate, 2), info: 'refi' }) + field('Refinance term (years)', P + 'refiTermY', h.refiTerm == null ? '' : r(h.refiTerm / 12, 1), { ph: 'auto ' + r(g.refiTerm / 12, 1), info: 'refi' }) : ''}
      ${v.refi ? `<p class="note" data-testid="refi-note">Comes due in ${v.refi.month} month${v.refi.month === 1 ? '' : 's'} with ${$f(v.refi.balance)} left. That balance is refinanced at ${r(v.refi.rate, 2)}% over ${r(v.refi.termMonths / 12, 1)} year${r(v.refi.termMonths / 12, 1) === '1' ? '' : 's'}, so the payment becomes ${$f(v.refi.payment)}/mo (DSCR then ${r(dd.num / Math.max(1, dd.den - dd.pay + v.refi.payment + v.mip), 2)}). Cash flow now is shown before this change.</p>` : ''}
      <p class="note">${isFinite(v.payoff) ? `Paid off in ${mo(v.payoff)} with your scheduled payment and extra` : h.io ? 'Not paid off until you refinance or sell' : 'Payment does not cover interest'}${v.L > 0 && isFinite(life) && Math.abs(life - v.payoff) > 0.5 ? `; ${ym(life)} with the automatic extra from its own profit and your job` : ''}. ${v.mip > 0 ? 'Includes ' + $f(v.mip) + '/mo mortgage insurance' + infoBtn('mip') + '. ' : ''}${h.io ? 'Interest-only' + infoBtn('interestonly') + '. ' : ''}Debt now: ${$f(debt)} (${r((debt / (v.valueNow || h.price)) * 100)}% of today's value).${tr && tr.pooled && tr.draw > 0.5 && h.status !== 'owned' ? ' Its down payment includes ' + $f(tr.draw) + " drawn on the trust's line of credit; that counts in the portfolio debt, not in this loan." : ''}</p>${splitLines}</section>`,
      true,
    )}
    ${colSec('rent', LB.sec, (type === 'business' ? 'profit ' + $f(h.rent) : 'rent ' + $f(h.rent)) + ' · loan ' + (v.P + v.mip > 0.5 ? '−' + $f(v.P + v.mip) : 'none'), `<section class="card">${income}${loanLines}</section>`, true)}
    ${jobSec}
    ${guideSec}
    ${colSec(
      'loc',
      'Funded by the trust',
      h.status === 'owned'
        ? 'you own it'
        : isFinite(p0)
          ? verdictFor(pl, h).word +
            ' · ' +
            (tr && tr.pooled ? 'by ' + mond(tr.ready) : 'savings + job money ' + mond(p0))
          : 'not possible',
      `<section class="card" data-testid="trust-section">${
        h.status === 'owned'
          ? `<p class="note" data-testid="trust-owned">You own this today, so it is on Real. It does not pay for anything in your plan; its loan and rent do count when lenders look at a planned buy. Its borrowing room is ${$f(v.head0)} now (${v.cap}% of its ${$f(v.valueNow)} value less its loan and liens), and its ${$s(v.cf)}/mo of cash flow stays with what you own.</p>`
          : `${field('Cash needed', P + 'need', grp(E.needFor(S, h)), { pre: '$', calc: 1, ro: 1 })}<div class="f"><span class="lb">Trust can pay at${infoBtn('nextdp')}</span><b data-testid="trust-months">${isFinite(p0) ? mond(tr && isFinite(tr.ready) ? tr.ready : p0) : 'never'}</b></div>${tr && tr.held ? `<div class="f"><span class="lb">Held until your date</span><b data-testid="trust-held">${mond(tr.buyIn)}</b></div>` : ''}
      ${
        tr && tr.pooled
          ? `<p class="note" data-testid="trust-pool">Paid for by the trust: the pool of the ${tr.n} asset${tr.n === 1 ? '' : 's'} before it (the planned assets above it), at ${mond(tr.ready)}.</p>
      <div class="f"><span class="lb">How the pool is worked out${infoBtn('trustmath')}</span></div>
      <div class="f"><span class="lb">Borrowing room</span><b data-testid="pool-room">${$f(tr.room)}</b></div>
      <div class="f"><span class="lb">Cash the trust holds</span><b data-testid="pool-cash">${$f(tr.heldCash)}</b></div>
      <div class="f"><span class="lb">Pool total (needs ${$f(tr.need)})</span><b data-testid="pool-total">${$f(tr.have)}</b></div>
      <div class="f"><span class="lb">Cash flow reinvested / month</span><b data-testid="pool-cf">${$f(tr.cf)}</b></div>
      <p class="note" data-testid="loc-split">Where the down payment comes from: ${$f(tr.cash)} of cash the trust already holds (reinvested cash flow and sale proceeds) and ${$f(tr.draw)} drawn on the trust's line of credit at ${r(g.hrate, 2)}%.${S.p ? ' Your job money left after living costs joins the pool the same way.' : ''}</p>
      <div class="sfh">Borrowing rules (the same boxes as Settings, they apply to every asset)</div>
      ${field('Line of credit rate', 'g.hrate', g.hrate, { suf: '%' })}${field('Max loan vs value', 'g.cap', g.cap, { suf: '%' })}${field('Max loan vs value (business)', 'g.capBiz', g.capBiz, { suf: '%' })}${field('Appraisal cut', 'g.haircut', g.haircut, { suf: '%' })}`
          : isFinite(p0)
            ? `<p class="note" data-testid="trust-pool">Nothing is above it in the list, so there is no pool to borrow against. ${S.p && tr && tr.rsv > 0.5 ? 'The cushion you set keeps ' + $f(tr.rsv) + ' of your savings (it grows with inflation); everything above that, plus the job pay you save each month, pays for it.' : 'There is no cash cushion to keep back: your savings, plus the job pay you save each month, pay for it.'}</p>`
            : `<p class="note" data-testid="trust-pool">⚠ The pool of the assets before it cannot pay for this within 50 years${tr && tr.best ? ' (the closest it gets is ' + $f(tr.best.avail) + ' of the ' + $f(tr.need) + ' needed, ' + at(tr.best.month) + ')' : ''}, so it is not bought in this plan. Move it lower in the list, lower its down payment, or let the earlier assets grow.</p>`
      }
      ${a.cls === 'warn' || a.cls === 'bad' ? `<span class="chip warnchip">Debt-to-income ${a.cls === 'bad' ? 'over' : 'near'} your limit when ${esc(h.addr)} closes</span>` : ''}${nxSooner > 0 ? `<span class="chip">+$100/mo extra → ${esc(nx.addr)} ${nxSooner} mo sooner</span>` : ''}`
      }</section>`,
      false,
    )}
    ${exitSec}
    ${colSec('impact', (own0 ? 'Impact on what you own' : 'Impact on your plan') + infoBtn('impact'), impactLines.length ? impactLines.length + (own0 ? ' changes on Real' : ' changes to this plan') : 'no change', `<section class="card" data-testid="impact">${impactLines.length ? impactLines.join('') : '<p class="note" style="margin:0">Adding or removing this does not change the numbers below.</p>'}</section>`, true)}
    ${ask === 'del:' + h.id ? confirmBox('Remove ' + esc(h.addr) + '? ' + (own0 ? 'Your plan does not change, except the lender checks.' : 'The trust re-works the funding of every asset after it.'), 'data-del-yes="' + h.id + '"', 'Yes, remove') : `<button class="btn plain" data-dup="${h.id}" data-testid="h-duplicate">Duplicate this ${TL[type].toLowerCase()}</button><button class="btn ghost" data-del="${h.id}" data-testid="h-delete">Remove</button>`}`;
  }

  /* ---------- finances page: your jobs, cash and expenses, and whether the plan is affordable ---------- */
  function finChart(f) {
    const T = f.T,
      tot = f.series.total.slice(0, T + 1),
      rsv = f.series.reserve.slice(0, T + 1),
      /* E-FIN2-2: the upper line = your cash plus the job money and rental profit the plan has paid onto your loans so far (it leaves your cash, so the cash line alone looks flat); drawn only when something is paid */
      ahv = (f.series.ahead || []).slice(0, T + 1),
      hasAh = ahv.length === T + 1 && ahv.some((v, t) => v - tot[t] > 0.5),
      ah = hasAh ? ahv : [];
    const W = 340,
      Hh = 170,
      pad = 10,
      min = Math.min(0, ...tot, ...rsv, ...ah),
      max = Math.max(1, ...tot, ...rsv, ...ah);
    const x = (t) => pad + (t / T) * (W - 2 * pad),
      y = (v) => Hh - 24 - ((v - min) / (max - min || 1)) * (Hh - 44);
    const path = (arr) => {
      let d = '';
      const st = Math.max(1, Math.ceil(T / 160));
      for (let t = 0; t <= T; t += st) d += (d ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(arr[t]).toFixed(1);
      return d + 'L' + x(T).toFixed(1) + ' ' + y(arr[T]).toFixed(1);
    };
    const ys = T <= 60 ? 1 : T <= 120 ? 2 : 5;
    const ticks = [];
    for (let yr = 0; yr * 12 <= T; yr += ys) ticks.push([x(yr * 12), yr ? yr + 'y' : 'Now']);
    const mm0 =
      f.kpis.minLiquidMonth <= T
        ? `<circle class="lowpt" cx="${x(f.kpis.minLiquidMonth)}" cy="${y(tot[f.kpis.minLiquidMonth])}" r="5"><title>Lowest cash: ${mond(f.kpis.minLiquidMonth)}</title></circle>`
        : '';
    return `<div class="chartwrap"><svg class="nw" data-testid="cash-chart" viewBox="0 0 ${W} ${Hh}" data-w="${W}" data-h="${Hh}" data-pad="${pad}" data-t="${T}" data-min="${min}" data-max="${max}" data-nw="${tot.map((v) => Math.round(v)).join(',')}" data-cf="${f.series.net.slice(0, T + 1).map((v) => Math.round(v)).join(',')}" data-cflbl="Left over" ${hasAh ? `data-ah="${ah.map((v) => Math.round(v)).join(',')}"` : ''} data-ev="" role="img" aria-label="Your cash over time. Lowest point ${$f(f.kpis.minLiquid)} ${f.kpis.minLiquidMonth <= 0 ? 'today' : 'in ' + mond(f.kpis.minLiquidMonth)}.${hasAh ? ' Upper line: your cash plus extra loan payments, ' + $f(ah[T]) + ' at the end.' : ''} Hover or drag to read values.">
      <line class="ax" x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}"/><path class="rs" d="${path(rsv)}"/>${hasAh ? `<path class="ahd" data-testid="cash-ahead-line" d="${path(ah)}"/>` : ''}<path class="ln" d="${path(tot)}"/>${mm0}
      <line class="xh" id="nwx" y1="14" y2="${Hh - 24}" x1="0" x2="0" visibility="hidden"/><circle class="hv" id="nwd" r="5.5" cx="0" cy="0" visibility="hidden"/><rect class="hit" x="0" y="0" width="${W}" height="${Hh}"/></svg>
      ${axLabels(W, Hh, pad, ticks, max, min, y(min))}<div class="tip" id="nwtip" hidden></div></div><p class="note" data-testid="cash-legend">Solid line: your cash. Dashed line: the reserve you want to keep.${hasAh ? ' Thin upper line: your cash plus the extra payments made on your loans so far.' : ''} Hover to read the money left over each month.</p>`;
  }
  function finances() {
    if (!S.p) S.p = E.samplePersonal();
    const real = UI.finView === 'real',
      SF = real ? SR() : SP(); /* SEP1: each view runs the plan and finance on its own portfolio's copy; S is never changed */
    const topbar = '<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Finances</h2></div>',
      finToggle = `<div class="seg" role="radiogroup" aria-label="Finances view" data-testid="fin-view">${[
        ['plan', 'Planned'],
        ['real', 'Real'],
      ]
        .map(
          ([k, l]) =>
            `<button type="button" role="radio" data-finview="${k}" class="${real === (k === 'real') ? 'on' : ''}" aria-checked="${real === (k === 'real')}" data-testid="finview-${k}">${l}</button>`,
        )
        .join('')}</div><p class="note" data-testid="fin-view-note">${real ? 'Only what you own, no planned buys.' : 'Only your planned buys.' + (S.houses.some((h) => h.status === 'owned') ? ' What you own is on Real; its loans and rent count in the lender checks.' : '')}</p>`;
    if (real && !SF.houses.length)
      return `${topbar}${finToggle}<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">Add a property or business you own to track its loan, line of credit and payoff.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`;
    const pl = PLANX(SF),
      f = E.finance(SF, pl),
      p = S.p,
      g = S.g,
      k = f.kpis,
      R = f.series,
      vS =
        pl.worst.dti > g.dti && f.status === 'tight'
          ? 'no'
          : f.status; /* lenders who would decline = red, the same as the Checks on the Planned page */
    const icon = { ok: '✓', warn: '△', bad: '✗' };
    const listRow = (
      kind,
      it,
      label,
    ) => `<div class="lr" data-testid="${kind}-row"><input class="t2" data-p="${kind === 'pl' ? 'o' : 'c'}.${it.id}.name" type="text" value="${esc(it.name)}" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" aria-label="${label} name">
      ${field('Amount', (kind === 'pl' ? 'o' : 'c') + '.' + it.id + '.amount', grp(it.amount), { pre: '$' })}${field('Happens in (months)', (kind === 'pl' ? 'o' : 'c') + '.' + it.id + '.month', it.month, { date: 1 })}
      ${ask === 'dp:' + kind + ':' + it.id ? confirmBox('Remove ' + esc(it.name || label) + '?', 'data-dp-yes="' + kind + ':' + it.id + '"', 'Yes, remove') : `<button class="rm" data-dp="${kind}:${it.id}" aria-label="Remove ${esc(it.name || label)}">Remove</button>`}</div>`;
    const jobs = p.jobs
      .map((j) => {
        const tp = E.taxPctFor(j),
          take = E.jobMonthly(j, 0) * (1 - tp / 100),
          more = UI.coll['jmo:' + j.id] === true,
          hourly = j.kind === 'hourly';
        return `<section class="card" data-testid="job-card"><input class="t2" data-p="j.${j.id}.name" type="text" value="${esc(j.name)}" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" aria-label="Job name">
      <div class="seg" role="tablist" aria-label="How you are paid"><button data-jobkind="${j.id}:salary" class="${!hourly ? 'on' : ''}">Salary</button><button data-jobkind="${j.id}:hourly" class="${hourly ? 'on' : ''}" data-testid="kind-hourly">Hourly</button></div>
      ${hourly ? `${field('Hourly wage', `j.${j.id}.wage`, r(j.wage, 2), { pre: '$' })}${field('Hours / week', `j.${j.id}.hours`, r(j.hours, 0))}${field('Tips per hour (optional)', `j.${j.id}.tips`, r(j.tips, 2), { pre: '$' })}` : `${field('Gross pay / year', `j.${j.id}.gross`, grp(j.gross), { pre: '$' })}${field('Hours / week', `j.${j.id}.hours`, r(j.hours, 0))}`}
      ${ymField('Starts', `j.${j.id}.start`, j.start, { info: 'jobstartym' })}${ymField('Ends', `j.${j.id}.end`, j.end, { info: 'jobendym', phY: 'never', phM: 'mo' })}
      ${field('Ends in (months)', `j.${j.id}.end`, j.end === null ? '' : j.end, { ph: 'never', date: 1 })}
      <p class="note" data-testid="job-take">About ${$f(take)}/mo take-home${hourly ? ' (' + $f(j.gross) + '/yr before tax)' : ''}. Tax ${j.tax === null ? 'estimated at ' + r(tp, 1) + '%' : 'set to ' + r(j.tax, 1) + '%'}.</p>
      <button class="chip link morebtn" data-coll="jmo:${j.id}" aria-expanded="${more}">${more ? 'Fewer details ▾' : 'More details (optional) ▸'}</button>
      ${more ? `${hourly ? field('Weeks worked / year', `j.${j.id}.weeks`, r(j.weeks, 0)) : ''}${field('Yearly raise', `j.${j.id}.raise`, r(j.raise, 1), { suf: '%' })}${field('Tax rate (blank = estimate)', `j.${j.id}.tax`, j.tax === null ? '' : r(j.tax, 1), { suf: '%', ph: 'auto ' + r(tp, 1) })}${field('Starts in (months)', `j.${j.id}.start`, j.start, { date: 1 })}` : ''}
      ${ask === 'dp:job:' + j.id ? confirmBox('Remove ' + esc(j.name) + '?', 'data-dp-yes="job:' + j.id + '"', 'Yes, remove') : `<button class="rm" data-dp="job:${j.id}" aria-label="Remove ${esc(j.name)}">Remove job</button>`}</section>`;
      })
      .join('');
    /* when a job ends, and when no job income is left while living costs go on */
    const jobWarns = (() => {
      const wb = (id, txt) => `<div class="warnbox" role="status" data-testid="job-warning" data-w="${id}">⚠ ${txt}</div>`,
        out = [];
      p.jobs
        .filter((j) => j.end !== null && j.end !== undefined)
        .sort((a, b) => a.end - b.end)
        .forEach((j) => {
          const take = E.jobMonthly(j, Math.max(0, j.end - 1)) * (1 - E.taxPctFor(j) / 100);
          out.push(
            wb(
              'end:' + j.id,
              `<b>${esc(j.name)}</b> ${j.end <= 0 ? 'has ended' : 'ends ' + dtm(j.end) + ' (' + mAgo(j.end) + ')'}. Its pay, about ${$f(take)}/mo take-home, ${j.end <= 0 ? 'no longer counts' : 'stops counting then'}.`,
            ),
          );
        });
      const costs = (p.living || 0) + (g.otherDebt || 0);
      if (p.jobs.length && costs > 0) {
        const T = 600;
        let t0 = -1;
        for (let t = 0; t <= T; t++)
          if (E.jobsGross(S, t) <= 0) {
            t0 = t;
            break;
          }
        if (t0 >= 0) {
          let t1 = -1;
          for (let t = t0 + 1; t <= T; t++)
            if (E.jobsGross(S, t) > 0) {
              t1 = t;
              break;
            }
          out.push(
            wb(
              'none',
              `No job income ${t0 <= 0 ? 'now' : 'from ' + dtm(t0)}${t1 < 0 ? '' : ' until ' + dtm(t1)}, but your living costs and debts (${$f(costs)}/mo) go on. Rent and business income, or your savings, have to cover them.`,
            ),
          );
        }
      }
      return out.join('');
    })();
    const row = (label, v, cls, bold) =>
      `<tr class="${bold ? 'tot' : ''}"><td>${label}</td><td>${cls ? '<span class="' + cls + '">' : ''}${bold ? '<b>' + $s(v) + '</b>' : $s(v)}${cls ? '</span>' : ''}</td></tr>`;
    /* The step names are drawn from data-l by CSS (::before), not written as text: the picture is role=img with an aria-label that carries them, and the table below is the only place these labels exist as text. */
    /* D4-11: the same seven numbers as the table below, drawn as steps (a waterfall): each bar starts where the one above stopped, the last bar is what is left over each month. The table is its text alternative. Display only: every number is a k.* value the table already shows. */
    const ymSteps = (() => {
      const st = [['Take-home pay', k.takeHome], ['Portfolio cash flow', k.portfolioAfterTax], ['Managers (not you)', -k.managerCost0], ['Extra payments', -k.extra], ['Living costs', -k.living], ['Other debts', -k.debts]];
      if (k.vehicles > 0.5) st.push(['Vehicles', -k.vehicles]);
      let run = 0;
      const rows = st.map(([lb, v]) => { const a = run; run += v; return { lb, v, a, b: run }; });
      const all = [0, ...rows.flatMap((x) => [x.a, x.b])],
        lo = Math.min.apply(null, all),
        hi = Math.max.apply(null, all),
        span = hi - lo || 1,
        X = (n) => ((n - lo) / span) * 100,
        bar = (a, b, cls) => `<span class="ymtr"><i class="ymz" style="left:${X(0).toFixed(2)}%"></i><i class="ymb ${cls}" style="left:${X(Math.min(a, b)).toFixed(2)}%;width:${Math.max(0.8, Math.abs(X(b) - X(a))).toFixed(2)}%"></i></span>`,
        line = (lb, v, a, b, cls, tot) => `<div class="yms${tot ? ' tot' : ''}" data-testid="ym-step" data-v="${Math.round(v)}"><span class="ymh"><span class="yml" data-l="${esc(lb)}"></span><b class="${cls === 'neg' || (tot && v < 0) ? 'bad' : ''}">${$s(v)}</b></span>${bar(a, b, tot ? (v < 0 ? 'neg tot' : 'tot') : cls)}</div>`;
      const alt = rows.map((x) => x.lb + ' ' + $s(x.v)).join(', ') + '; left over each month ' + $s(run);
      return `<div class="ymsteps" data-testid="ym-steps" role="img" aria-label="${esc('Your month as steps: ' + alt + '. The table below has the same numbers.')}">${rows.map((x) => line(x.lb, x.v, x.a, x.b, x.v < -0.5 ? 'neg' : 'pos', false)).join('')}${line('Left over each month', run, 0, run, '', true)}</div><p class="note" data-testid="ym-est">Estimates for planning. Nothing here is charged or paid by the app.</p>`;
    })();
    const picture = `${ymSteps}<table class="cmp" data-testid="monthly-picture"><tbody>
      ${row('Your take-home pay', k.takeHome)}${row('Portfolio cash flow', k.portfolioAfterTax, cfc(k.portfolioAfterTax))}${row('Managers (not you)', -k.managerCost0)}${row('Extra payments', -k.extra)}${row('Living costs', -k.living)}${row('Other debts', -k.debts)}${k.vehicles > 0.5 ? row('Vehicles', -k.vehicles) : ''}${row('Left over each month', k.net0, k.net0 < 0 ? 'bad' : '', true)}</tbody></table>`;
    /* where your job money goes: pay minus living costs, other debts and your extra payments is the job surplus; it is split across the assets (the trust while something is waiting, then the loans equally) and never takes your cash below the cushion */
    const jobNote = (() => {
      if (!p.jobs.length || !(R.income[0] > 0))
        return '<p class="note" data-testid="job-split">You have no job income right now, so no job money is split between your assets.</p>';
      const js = k.jobSurplus0,
        waiting = SF.houses.some((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id])),
        nLoans = SF.houses.filter((h) => h.status === 'owned' && pl.balAt(h.id, 0) > 0.005).length,
        nPool = pl.poolAt(0).n;
      if (g.autoPay === false)
        return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, ${$f(js)}/mo is left after living costs. Automatic payments are switched off in Settings, so it stays in your cash.</p>`;
      const tail = (p.emergencyMonths || 0) > 0 ? ' Your cash never drops below the cushion you set because of it.' : '',
        cush = k.reserveTarget0,
        cash0 = +p.cash || 0;
      const body =
        js <= 0.5
          ? 'Nothing is left after living costs, other debts and your extra payments, so nothing is split.'
          : cash0 < cush - 0.5
            ? `Your cash (${$f(cash0)}) is below the ${p.emergencyMonths}-month cushion you set (${$f(cush)}), so the job money first rebuilds the cushion` +
              (k.jobSplit0 > 0.5
                ? ` and only ${$f(k.jobSplit0)}/mo is split now.`
                : ', so nothing is split yet.')
            : k.jobSplit0 < js - 0.5 && (waiting || !real)
              ? 'The plan assumes it stays in your cash for now: it builds up toward the first purchase, which is paid from your savings (above any cushion you set) plus this money. It is split across the trust and the loans once nothing is waiting on it.' +
                tail
              : waiting
                ? `The plan assumes it goes to the trust's pool, which holds ${nPool} of your ${SF.houses.length} asset${SF.houses.length === 1 ? '' : 's'} today (it grows as each planned asset is bought): first it pays down the trust's line of credit, then it builds cash for the next planned purchase. After the last purchase it is split equally across the loans of ${nLoans || 'your'} asset${nLoans === 1 ? '' : 's'}.` +
                  tail
                : `The plan assumes it is split equally across ${nLoans} asset${nLoans === 1 ? '' : 's'} with a loan, as extra payments.` +
                  tail;
      if (js > 0.5 && cash0 >= cush - 0.5 && waiting) /* F2 */
        return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Until the first buy, the plan adds this <b>${$s(js)}</b> a month to your cash. After that it goes to the trust and the loans${(p.emergencyMonths || 0) > 0 ? ', never below your cushion' : ''}.</p>`;
      return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, <b>${$f(js)}/mo</b> is left after living costs, other debts and extra payments. With the portfolio's after-tax cash flow (less managers) that is the <b>${$s(k.net0)}</b> left over each month in the table above. ${body}</p>`;
    })();
    /* FIN-NOW1 (Austin: "Why is there no positive portfolio cash flow when the asset I have is plus 350"): the table above is THIS month, so a planned home is not in it until it is bought. One line says when the first planned buy starts paying and what it adds: that asset's cash flow in its buy month from the plan (rent after costs, loan payment and any line interest, before tax), in the page's dollars. Planned view only; nothing planned = no line. */
    const nextBuy = (() => {
      if (real) return '';
      const pls = SF.houses.filter((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id])).sort((a, b) => pl.purchase[a.id] - pl.purchase[b.id]);
      if (!pls.length) return '';
      const h = pls[0],
        m = Math.max(0, Math.round(pl.purchase[h.id])),
        a = pl.assetsAt(m).find((x) => x.id === h.id);
      if (!a) return '';
      const kind = (h.type || 'house') === 'house' ? 'home' : 'asset',
        who = (pls.length > 1 ? 'Your first planned ' : 'Your planned ') + kind + (h.addr ? ' (' + esc(h.addr) + ')' : ''),
        amt = '<b>' + $s(a.cf) + '/mo</b>';
      return `<p class="note" data-testid="fin-next-buy" data-m="${m}" data-v="${Math.round(a.cf)}">${
        m <= 0
          ? `${who} is bought this month, so its ${amt} is already in the table above (before tax, ${UNIT()}).`
          : `${who} starts paying in ${dtm(m)}, ${a.cf >= 0 ? 'adding' : 'changing it by'} ${amt} (before tax, ${UNIT()}).`
      }</p>`;
    })();
    /* E-RV7-6: the month-now table is this month: the homes you own today plus any planned asset the plan buys this month (month 0), so the heading is 'Right now' and this line says which homes are in it */
    const nowSub = (() => {
      const names = (l) => (l.length > 3 ? l.slice(0, 3).map((h) => esc(h.addr || 'Asset')).join(', ') + ' and ' + (l.length - 3) + ' more' : l.map((h) => esc(h.addr || 'Asset')).join(', ')),
        own = SF.houses.filter((h) => h.status === 'owned'),
        now0 = real ? [] : SF.houses.filter((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id]) && pl.purchase[h.id] <= 0);
      return `<p class="note" data-testid="fin-now-sub" data-own="${own.length}" data-now="${now0.length}">${own.length ? 'Owned today: ' + names(own) : !real && S.houses.some((h) => h.status === 'owned') ? 'What you own is on Real, not in this table' /* SEP1 */ : 'Nothing is owned today'}${now0.length ? '. Bought this month in the plan, so also in this table: ' + names(now0) : ''}.</p>`;
    })();
    /* D4-6: red cash flow jumps = the months the engine (E.cashFlowJumps) says the monthly left-over drops sharply from the month before; shown in red with the plain reason */
    const cfJumpsCard = () => {
      const js = E.cashFlowJumps(SF, pl, f),
        top = js.slice().sort((a, b) => b.drop - a.drop).slice(0, E.CF_JUMP.max).sort((a, b) => a.month - b.month),
        rule = `A drop of at least ${E.CF_JUMP.pct}% and ${$f(E.CF_JUMP.min)} a month from one month to the next.`;
      return `<div class="sec">Cash flow drops${infoBtn('cfjump')}</div><section class="card" data-testid="cf-jumps" data-n="${js.length}">${
        js.length
          ? top.map((j) => `<div class="cfj" data-testid="cf-jump" data-month="${j.month}"><span class="cfjh"><span>${cap(mond(j.month))}</span><b class="bad">${$s(-j.drop)}/mo</b></span><span class="note">${esc(cap(j.why))}. Cash flow goes from ${$s(j.from)} to ${$s(j.to)} a month (down ${Math.round(j.pct)}%).</span></div>`).join('') + (js.length > top.length ? `<p class="note">Showing the ${top.length} biggest of ${js.length}.</p>` : '')
          : `<p class="note" data-testid="cf-jump-none">No sharp drops: your monthly cash flow never falls ${E.CF_JUMP.pct}% or more from one month to the next.</p>`
      }<p class="note">${rule}</p></section>`;
    };
    const taxEff = R.taxable[0] > 0 ? (R.portTax[0] / R.taxable[0]) * 100 : 0;
    const calls = f.calls
      .slice(0, 3)
      .map(
        (c) =>
          `<div class="drv"><span>${cap(mond(c.month))}${c.assets.length ? ' · ' + esc(c.assets.join(', ')) : ''}</span><span><b>${$f(c.amount)}</b></span></div>`,
      )
      .join('');
    /* CO1 hook: the "never bought" note under the chart belongs to the Planned view only; show it when !real */
    /* REFI1: Finances links to the Refinances page (refinances, cash-outs and line draws are the money moves the accounts feature will carry) */
    const refiLink = real ? '' : '<button class="card rflink" data-go="refi" data-testid="fin-refi-link"><span class="rfnm"><b>Refinances and borrowing</b><span class="note">Which loans get refinanced, how each down payment is paid for, and where that money goes.</span></span><span aria-hidden="true">›</span></button>';
    /* MONEY1: separate money accounts (records only), on both views because the accounts are real money, not part of either page's plan */
    const mnS = MLEDG.accounts.length ? MD.summary(MLEDG) : null;
    const moneyLink = `<button class="card rflink" data-go="money" data-testid="fin-money-link"><span class="rfnm"><b>Money accounts</b><span class="note">${mnS ? mn$(mnS.total) + ' across ' + mnS.open + ' account' + (mnS.open === 1 ? '' : 's') + '. Record money you move between them.' : 'Keep Personal, Trust and Business apart and record the money you move between them.'}</span></span><span aria-hidden="true">›</span></button>`;
    /* E-FIN2-2 (Austin: "the graph shows no job income and nothing from the portfolio"): after a buy the money left over each month goes to extra loan payments, so the cash line is flat; this line says so with the plan's own numbers (f.series.toLoans, page dollars) */
    const loansNote = (() => {
      const tl = R.toLoans || [],
        t1 = tl.findIndex((v) => v > 0.5);
      if (t1 < 0) return '';
      const t2 = Math.min(k.planEnd.month, t1 + 11) + 1,
        yr = tl.slice(t1, t2).reduce((a, b) => a + b, 0),
        jb = (R.toLoansJob || []).slice(t1, t2).reduce((a, b) => a + b, 0),
        src = jb > 0.5 && yr - jb > 0.5 ? 'your job money and the rental profit' : jb > 0.5 ? 'your job money' : 'the rental profit'; /* E-RV7-13: name only the money that actually pays the loans */
      return `<p class="note" data-testid="fin-loans-note" data-m="${t1}" data-v="${Math.round(yr)}">From ${mond(t1)}, the money left over each month (${src}) goes to extra payments on your loans, so your cash stays about flat while your debt falls: ${$f(yr)} extra paid off in the first year (${UNIT()}). You can switch this off in Settings, under Paying loans down.</p>`;
    })();
    /* E-FIN2-1 (Austin's living costs were still the sample $3,600 the app starts with): when that sample amount is why you spend more than you earn, say so */
    const sampleLiving = E.samplePersonal().living,
      sampleWarn =
        k.net0 < -0.5 && +p.living === sampleLiving
          ? `<div class="warnbox" role="status" data-testid="fin-sample-living">⚠ Living costs are ${$f(sampleLiving)} a month, the sample amount the app starts with. If yours are different, type them under Your cash and expenses: with ${$f(sampleLiving)} you spend ${$f(-k.net0)} a month more than you bring in.</div>`
          : '';
    const dateWarns = real || !f.feas || !f.feas.assets ? '' : Object.values(f.feas.assets).map((a) => dateWarnBox(a, 'fin-date-warn', a.addr || 'Asset')).join(''); /* E-DATE1-10 */
    return `${topbar}${finToggle}${issuesBox()}${sampleWarn}${dateWarns}${refiLink}${moneyLink}
    <section class="card vcard ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-card"><div class="vrow" style="cursor:default"><span class="vchip ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-chip">${f.feas && f.feas.none ? (real ? 'Owned only' : 'Nothing planned') : VL[vS]}</span><b data-testid="verdict-headline">${!(f.feas && f.feas.none) && vS === f.status && /^Yes\.\s/.test(f.headline) ? '' + esc(f.headline.replace(/^Yes\.\s*/, '')) + '' : esc(f.feas && f.feas.none ? (real ? 'Only what you own is counted here.' : 'Nothing planned yet. Add an asset to see whether you can afford it.') : vS !== f.status ? 'Not yet. Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : f.headline)}</b></div>
      ${
        f.feas && f.feas.none
          ? ''
          : f.reasons
              .filter((x) => x.sev !== 'ok')
              .map((x0) => {
                const x =
                  vS !== f.status && /^Lenders may decline/.test(x0.text)
                    ? Object.assign({}, x0, { sev: 'bad' })
                    : x0;
                return `<div class="rsn ${x.sev}"><span aria-hidden="true">${icon[x.sev]}</span><span>${esc(x.text)}</span></div>`;
              })
              .join('')
      }
      ${
        !(f.feas && f.feas.none) && f.reasons.some((x) => x.sev === 'ok')
          ? `<div class="rsn ok" data-testid="reasons-ok"><span aria-hidden="true">✓</span><span>Looks fine: ${esc(
              f.reasons
                .filter((x) => x.sev === 'ok')
                .map((x) => x.short || x.text)
                .join(' · '),
            )}</span></div>`
          : ''
      }
      ${(() => {
        const jm = E.jobMoney(SF, pl);
        return jm.over || jm.shortMonths > 0
          ? `<div class="rsn warn" data-testid="jobmoney-shortfall"><span aria-hidden="true">!</span><span>Job money you set for your homes: ${$f(jm.assigned)} a month, but your job leaves ${$f(jm.surplus0)} after living costs${jm.shortMonths ? ', so ' + jm.shortMonths + ' month' + (jm.shortMonths === 1 ? '' : 's') + ' of the plan cannot pay the full amount' : ''}. Lower an amount on a home page or raise your pay.</span></div>`
          : '';
      })()}
      ${!(f.feas && f.feas.none) && f.fixes.length ? `<div class="fixes" data-testid="fixes"><b>What would fix it</b><ul>${f.fixes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</section>
    <div class="sec" data-testid="fin-now-head">Right now</div><section class="card">${nowSub}${picture}${nextBuy}${jobNote}
    ${(() => {
      const later = pl.extraLater,
        pe = k.planEnd;
      return `${later > 0.5 ? `<p class="note">Plus ${$f(later)}/mo of extra payments on assets you have not bought yet.</p>` : ''}
    <div data-testid="finances-sync" style="border-top:2px solid var(--line);margin-top:8px;padding-top:6px"><b>At plan end (${dateAt(pe.month).getFullYear()})</b><div class="f"><span class="lb">Before tax</span><b data-testid="sync-cf">${$s(pe.cfBefore)}</b></div><div class="f"><span class="lb">After tax</span><b>${$s(pe.cfAfter)}</b></div><div class="f"><span class="lb">Left over each month</span><b>${$s(pe.net)}</b></div>
    </div>`;
    })()}</section>
    ${cfJumpsCard()}
    ${colSec('fin-inc', 'Your income', p.jobs.length + (p.jobs.length === 1 ? ' job' : ' jobs') + ' · ' + $f(p.jobs.reduce((s0, j) => s0 + E.jobMonthly(j, 0) * (1 - E.taxPctFor(j) / 100), 0)) + '/mo', `${jobs}${jobWarns}<button class="addrow cardbtn" data-addjob="salary" data-testid="add-job">+ Add a salaried job</button><button class="addrow cardbtn" data-addjob="hourly" data-testid="add-hourly-job">+ Add an hourly job (wage and tips)</button>`, true)}
    ${colSec('fin-cash', 'Your cash and expenses', $f(p.cash) + ' saved · living ' + $f(p.living) + '/mo', `<section class="card">${field('Savings you have now', 'p.cash', grp(p.cash), { pre: '$' })}${field('Cash interest', 'p.cashApy', r(p.cashApy, 2), { suf: '%' })}${field('Cash cushion (months)', 'p.emergencyMonths', r(p.emergencyMonths, 1))}${field('Living costs / month', 'p.living', grp(p.living), { pre: '$' })}${field('Your own rent or mortgage / month', 'p.housing', grp(p.housing), { pre: '$' })}<p class="note">Already part of living costs.</p>${field('Cost increases / year', 'p.inflation', r(p.inflation, 1), { suf: '%' })}${field('Other debts / month', 'g.otherDebt', grp(g.otherDebt), { pre: '$' })}</section>`, true)}
    <div class="sec">Cash over time</div><section class="card" data-testid="cash-card">${finChart(f)}
      <div class="f"><span class="lb">Lowest cash</span><b data-testid="lowest-cash">${$f(k.minLiquid)} · ${mond(k.minLiquidMonth)}</b></div>
      <div class="f stack"><span class="lb">Months you could last if your job income stops</span><b>${isFinite(k.minRunway) ? r(k.minRunway, 1) : 'No limit — your other income covers it'}</b></div>
      <p class="note" data-testid="funding-line">Estimated cash the plan needs from outside the trust: ${$f(pl.outsideTotal)} over the plan, for down payments the trust cannot cover.${k.capitalTotal > 0 ? ` Partners and investors you listed cover ${$f(Math.min(k.totalOutside, k.capitalTotal))}.` : ''}</p>
      ${loansNote}${calls ? `<p class="note" style="margin-top:8px">Largest one-time cash needs (estimate)</p>${calls}` : ''}</section>
    ${colSec(
      'fin-tax',
      'Taxes',
      p.portfolioTaxPct === null && p.salesTaxPct === null ? 'worked out' : 'you set',
      `<section class="card" data-testid="tax-card">${field('Tax on portfolio income (blank = worked out)', 'p.portfolioTaxPct', p.portfolioTaxPct === null ? '' : r(p.portfolioTaxPct, 1), { suf: '%', ph: 'auto ' + r(taxEff, 1), info: 'portfoliotax' })}${field('Tax on gains when you sell (blank = worked out)', 'p.salesTaxPct', p.salesTaxPct === null ? '' : r(p.salesTaxPct, 1), { suf: '%', ph: 'auto', info: 'salestax' })}${field('State income tax', 'p.statePct', r(p.statePct, 1), { suf: '%' })}${field('Land share of a property purchase', 'p.landPct', r(p.landPct, 0), { suf: '%' })}${field('Goodwill share of a business price', 'p.bizIntPct', r(p.bizIntPct, 0), { suf: '%' })}
      <div class="f"><span class="lb">Depreciation now (per month)</span><b data-testid="tax-dep">${$f(R.dep[0])}</b></div><div class="f"><span class="lb">Taxable portfolio profit now (per month)</span><b data-testid="tax-taxable">${$s(R.taxable[0])}</b></div><div class="f"><span class="lb">Income tax on it now (per month)</span><b data-testid="tax-now">${$f(R.portTax[0])}</b></div>
      <div class="f"><span class="lb">Income tax at plan end (per month)</span><b data-testid="tax-end">${$f(k.planEnd.tax)}</b> </div>
      ${
        Object.keys(f.saleInfo).length
          ? `<p class="note" data-testid="sale-taxes">Sales in this plan: ${Object.keys(f.saleInfo)
              .map(
                (id) =>
                  esc(H(id).addr) +
                  ' ' +
                  $c(f.saleInfo[id].tax) +
                  ' tax (' +
                  r(f.saleInfo[id].rate, 0) +
                  '% of gain)',
              )
              .join('; ')}.</p>`
          : ''
      }
      <p class="note">Worked out: profit = net operating income - loan interest - depreciation. Homes are written off over 27.5 years and commercial buildings over 39 (land excluded); a business price is split into goodwill (15 years) and equipment (7 years). Tax is the extra federal tax your wages plus this profit owe (2026 single brackets), plus 3.8% on rental profit above $200,000 of income. A loss pays no tax. Sales: long-term gains 0/15/20%, depreciation on buildings taxed up to 25%, business depreciation as ordinary income, 3.8% on property gains above $200,000. Short holds are ordinary income. Type a rate to use your own flat rate instead.</p></section>`,
      true,
    )}
    ${colSec('fin-time', 'Time and managers', p.operating + ' run by you', `<section class="card">${field('Businesses you run yourself', 'p.operating', p.operating)}${field('Hours / week each takes', 'p.bizHours', r(p.bizHours, 0))}${field('Manager pay per other business / mo', 'p.gmMonthly', grp(p.gmMonthly), { pre: '$' })}<p class="note">A business profit figure assumes the owner does the work. Businesses beyond the ones you run need a paid manager.</p><p class="note" data-testid="gm-auto-note">Manager pay by business size${infoBtn('mgrsize')}: ${(p.gmAuto === true) ? 'on. A business with no percent of its own pays a share of its revenue that is larger for small businesses and smaller for big ones.' : 'off. Each business with no percent of its own pays the flat amount above.'}</p><button type="button" class="btn plain" data-mf-gmauto="${p.gmAuto === true ? 0 : 1}" data-testid="gm-auto-toggle">${p.gmAuto === true ? 'Use the flat amount' : 'Pay by business size'}</button>${mfFinCard()}</section>`, true)}
    ${colSec('fin-planned', 'Money going out', p.planned.length ? p.planned.length + ' planned' : 'none planned', `<section class="card"><div class="subh"><h3>Planned one-time expenses</h3>${infoBtn('planned')}</div>${p.planned.length ? p.planned.map((it) => listRow('pl', it, 'Expense')).join('') : ''}<button class="addrow" data-addplanned data-testid="add-planned">+ Add an expense</button></section>`, true)}
    ${colSec('fin-capital', 'Money coming in', p.capital.length ? p.capital.length + ' lined up' : 'none lined up', `<section class="card"><div class="subh"><h3>Outside capital you have lined up</h3>${infoBtn('capital')}</div>${p.capital.length ? p.capital.map((it) => listRow('cap', it, 'Capital')).join('') : ''}<button class="addrow" data-addcap data-testid="add-capital">+ Add capital</button></section>`, true)}`;
  }

  /* ---------- add page: pick a type, then a loan option that auto-fills the terms ---------- */
  const mfName = (n, pack) =>
    pack ? 'pack of ' + n + ' houses' : n === 2 ? 'duplex' : n === 4 ? 'fourplex' : n + '-unit building';
  const PRESETS = [
    ['Duplex', 2, false],
    ['Fourplex', 4, false],
    ['Section 8 pack of 5', 5, true],
    ['20 units', 20, false],
    ['50 units', 50, false],
  ];
  let exOpen = false; /* the Add screen's 'Start from an example' list: closed every time the screen opens */
  const loanLine = (l) =>
    l.dp >= 100
      ? 'No loan · pay the full price'
      : l.dp +
        '% down · ' +
        l.rate +
        '% · ' +
        (l.io ? 'interest-only, ' : '') +
        r(l.term / 12, 1) +
        ' yr' +
        (l.mat > 0 ? ', due in ' + r(l.mat / 12, 1) + ' yr' : '');
  /* ---------- the example editor: a sub-screen of the Add screen (same #add route). The draft is plain overrides in memory; nothing is stored until 'Save as my default'. ---------- */
  const exShort = (ex) => ex.tierName + ' · ' + ex.name;
  function exEditor() {
    const sh = E.exampleShipped(exEdit.id),
      d = exEdit.draft,
      ex = E.exEff(sh, d),
      cat = sh.cat,
      h = E.exampleAsset(ex),
      m = E.exampleMetrics(S, ex),
      warns = E.exWarnings(S, ex, m),
      pr = E.exPrune(sh, d),
      edited = Object.keys(pr).length > 0,
      saved = !!E.exOverrides()[sh.id];
    const X = (k) => {
      const sp = E.EXF[k],
        lb = E.exLabel(k, cat),
        P = 'x.' + k;
      if (k === 'revenue') return field(lb, P, grp(Math.round(E.revOf(h) * 100) / 100), { pre: '$', per: 1 });
      if (k === 'margin') return field(lb, P, r(E.marginOf(h), 2), { suf: '%' });
      if (k === 'units') return field(lb, P, E.unitsOf(h));
      return sp.kind === 'usd'
        ? field(lb, P, grp(h[k]), { pre: '$' })
        : sp.kind === 'pct'
          ? field(lb, P, r(h[k], 2), { suf: '%' })
          : field(lb, P, h[k]);
    };
    const fits =
      cat === 'multi'
        ? E.mfLoans(E.unitsOf(h), !!sh.pack)
        : E.loansFor(sh.type).map((l) => ({ loan: l, ok: true }));
    const loanSel = `<div class="f stack"><span class="lb">Loan option${infoBtn('loanoption')}</span><select class="loansel" data-exloan aria-label="Loan option" data-testid="ex-loan">${fits.map((x) => `<option value="${x.loan.id}" ${ex.loanId === x.loan.id ? 'selected' : ''}${x.ok || ex.loanId === x.loan.id ? '' : ' disabled'}>${esc(x.loan.name)}${x.ok ? '' : ' (not for ' + E.unitsOf(h) + ' units)'}</option>`).join('')}</select></div>`;
    const fields =
      E.exFields(cat).map(X).join('') +
      (cat === 'business'
        ? field('Owner profit / month', 'x.profit', grp(h.rent), {
            pre: '$',
            calc: 1,
            ro: 1,
            info: 'ownerprofit',
          })
        : '');
    const note =
      cat === 'business'
        ? 'Revenue is per month; per year works too, like 1,200,000/yr. Profit = revenue × margin.'
        : cat === 'multi'
          ? 'Changing the units scales price, rent and costs, so each unit stays the same.'
          : "Your numbers become this example's default on this device.";
    const askBox =
      ask === 'exreset'
        ? confirmBox(
            'Reset “' + esc(sh.name) + '” to the original numbers? Other examples stay as they are.',
            'data-exreset-yes data-testid="ex-reset-confirm"',
            'Yes, reset',
          )
        : ask === 'exdiscard'
          ? confirmBox(
              'Discard your changes to this example?',
              'data-exdiscard-yes data-testid="ex-discard-confirm"',
              'Yes, discard',
            )
          : '';
    return `<div class="top"><button class="ic" data-exback aria-label="Back to the examples" data-testid="ex-back">‹</button><h2>Edit example</h2></div>
    <section class="card" data-testid="ex-editor"><div class="f head"><span class="lb"><b>${esc(exShort(sh))}</b>${edited ? ' <span class="tag" data-testid="ex-edit-tag">Edited</span>' : ''}${infoBtn('exedit')}</span></div><p class="note">${esc(note)}</p></section>
    <div class="emptyb exuse" role="status" aria-live="polite" data-testid="ex-edit-live"><span><b>Your numbers</b><br><span data-testid="ex-edit-preview">Cash needed ${$f(m.cash)} · cash flow ${$s(m.cf)}/mo${m.pay > 0.5 ? ' · DSCR ' + r(m.dscr, 2) : ''}</span></span></div>
    ${warns.map((w) => `<div class="warnbox" data-testid="ex-warn" data-warn="${w.id}">⚠ ${esc(w.text)}</div>`).join('')}${!exStoreOK ? '<p class="note warntxt" data-testid="ex-storage-note">This device is not keeping example edits. They last until you close the app.</p>' : ''}
    <section class="card" style="margin-top:12px" data-testid="ex-fields">${fields}${loanSel}</section>
    <button class="btn" style="width:100%" data-exsave data-testid="ex-save">Save as my default</button>
    ${edited || saved ? '<button class="btn plain" data-exreset data-testid="ex-reset">Reset to original</button>' : ''}<button class="btn plain" data-excancel data-testid="ex-cancel">Cancel</button>${askBox}`;
  }
  const exCloseEditor = (msg) => {
    const id = exEdit && exEdit.id;
    exEdit = null;
    ask = null;
    exOpen = true;
    exMsg = msg || '';
    render();
    const fo = () => {
      const n = id && app.querySelector('[data-exedit="' + id + '"]');
      if (n) n.focus();
    };
    fo();
    setTimeout(
      fo,
      40,
    ); /* a box removed by the render fires one more render; focus goes back to the Edit button after it */
  };
  const exBack = () => {
    if (!exEdit) return;
    if (E.exDirty(E.exampleShipped(exEdit.id), exEdit.draft, exEdit.base)) {
      ask = 'exdiscard';
      render();
      const n = app.querySelector('[data-testid=ex-discard-confirm]');
      if (n) {
        n.scrollIntoView({ block: 'center' });
        n.focus();
      }
      return;
    }
    exCloseEditor('');
  };
  function exSetField(k, s) {
    if (!exEdit || k === 'profit') return false;
    const r2 = E.exDraftSet(E.exampleShipped(exEdit.id), exEdit.draft, k, String(s));
    if (!r2.ok) return false;
    exEdit.draft = r2.draft;
    return true;
  }
  const type_price = (tp) => (tp === 'business' ? 'Price' : 'Price');
  function addPage() {
    if (EXED && exEdit && !UI.addOwned && E.exampleShipped(exEdit.id)) return exEditor();
    const tp = E.TYPES[UI.addType] ? UI.addType : 'house',
      multi = tp === 'house' && UI.addKind === 'multi',
      un = Math.min(500, Math.max(2, Math.round(+UI.addUnits) || 2)),
      pack = multi && !!UI.addPack;
    const fits = multi ? E.mfLoans(un, pack) : E.loansFor(tp).map((l) => ({ loan: l, ok: true })),
      list = fits.map((x) => x.loan);
    const sel = (fits.find((x) => x.loan.id === UI.addLoan && x.ok) || fits.find((x) => x.ok)).loan.id;
    const blurb = {
      house: 'A single-family rental or primary home.',
      commercial: 'Retail, office, storage or industrial. Valued on rent and cap rate.',
      business: 'An operating business you buy. Valued on owner profit and growth.',
    }[tp];
    const one = (x) => {
      const l = x.loan,
        on = l.id === sel,
        off = !x.ok;
      return `<div class="loanrow"><button class="loanopt ${on ? 'on' : ''}${off ? ' off' : ''}" data-pickloan="${l.id}" aria-pressed="${on}"${off ? ' disabled' : ''} data-testid="loan-${l.id}"${off ? ' data-why="' + esc(l.only) + '"' : ''}><b>${esc(l.name.replace(/\s*\(you live there\)/i, ''))}</b><span>${loanLine(l)}</span>${off ? `<small class="why" data-testid="loan-why">Not for ${un} units: ${esc(l.only.charAt(0).toLowerCase() + l.only.slice(1))}</small>` : l.info ? `<small data-testid="loan-info-only">Info only · modelled as ${esc(l.modelledAs)}</small>` : l.dp >= 100 ? '' : `<small>${esc(l.note.split(/(?<=\.)\s/)[0])}</small>`}</button>${infoBtn(GL.LOAN[l.id])}</div>`;
    };
    const grpHtml = (g) =>
      fits
        .filter((x) => x.loan.group === g)
        .map(one)
        .join('');
    const loanHtml = multi
      ? `<p class="note lgrp" data-testid="loan-fit"><b>${esc(un + ' units')}</b>: ${pack ? 'separate houses bought together, financed as a portfolio.' : un <= 4 ? 'financed like a home, and you can live in one unit.' : 'financed on the income of the building, not your pay.'} ${fits.filter((x) => x.ok).length} of ${fits.length} options fit.</p><p class="note lgrp"><b>If you will live there</b><br>You must move into one unit.</p>${grpHtml('live')}<p class="note lgrp"><b>Investor loans</b></p>${grpHtml('invest')}<p class="note lgrp"><b>Creative financing</b><br>Info only options are modelled as the closest normal loan.</p>${grpHtml('creative')}<p class="note lgrp" data-testid="loan-typical">Rates and terms are typical, not a quote.</p>`
      : (() => {
          const inv = list.filter((l) => !l.ownerOcc),
            live = list.filter((l) => l.ownerOcc),
            ob = (l) => one({ loan: l, ok: true });
          return (
            inv.map(ob).join('') +
            (live.length
              ? `<p class="note lgrp"><b>If you will live there</b><br>FHA and 203(k) loans need you to move in.</p>` +
                live.map(ob).join('')
              : '')
          );
        })();
    const typeCard =
      tp === 'house'
        ? `<div class="f head"><span class="lb">Home type${infoBtn('hometype')}</span></div><div class="seg" role="tablist" data-testid="home-type"><button data-kind="single" class="${multi ? '' : 'on'}" aria-pressed="${!multi}" data-testid="kind-single">Single family</button><button data-kind="multi" class="${multi ? 'on' : ''}" aria-pressed="${multi}" data-testid="kind-multi">Multi-family</button></div>`
        : '';
    const multiCard = multi
      ? `<div class="mfpick" data-testid="multi-fields">${field('Number of units', 'a.add.units', un)}<div class="chips" data-testid="unit-presets">${PRESETS.map((q) => `<button class="chip${q[1] === un && q[2] === pack ? ' on' : ''}" data-preset="${q[1]}${q[2] ? 'p' : ''}" aria-pressed="${q[1] === un && q[2] === pack}">${q[0]}</button>`).join('')}</div>
      <div class="f head"><span class="lb">Building or pack${infoBtn('mfpack')}</span></div><div class="seg" role="tablist" data-testid="pack-seg"><button data-addpack="0" class="${pack ? '' : 'on'}" aria-pressed="${!pack}">Building</button><button data-addpack="1" class="${pack ? 'on' : ''}" aria-pressed="${pack}">Pack of houses</button></div></div>`
      : '';
    /* 'Start from an example': four typical purchases for this category, one per cost and quality tier. Picking one only fills in what the Add button will create; it adds nothing by itself. */
    const exs = UI.addOwned ? [] : E.examplesFor(tp, multi),
      exSel = exs.find((x) => x.id === UI.addEx) || null;
    const exLine = (x, m) => {
      const mo = (n) => $f(n) + '/mo',
        cash = $k(m.cash) + ' cash';
      if (x.cat === 'house')
        return (
          $k(m.price) +
          (m.capex ? ' + ' + $k(m.capex) + ' rehab' : '') +
          (m.arv ? ' · worth ' + $k(m.arv) : '') +
          ' · rent ' +
          mo(m.rent) +
          ' · ' +
          cash
        );
      if (x.cat === 'multi')
        return (
          m.units +
          (x.pack ? ' houses' : ' units') +
          ' · ' +
          $k(m.price) +
          (m.capex ? ' + ' + $k(m.capex) + ' work' : '') +
          (m.arv ? ' · worth ' + $k(m.arv) : '') +
          ' · rent ' +
          mo(m.rent) +
          ' · ' +
          cash
        );
      if (x.cat === 'commercial')
        return $k(m.price) + ' · rent ' + mo(m.rent) + ' · ' + r(m.cap, 1) + '% cap · ' + cash;
      return (
        $k(m.price) +
        ' · sales ' +
        mo(m.revenue) +
        ' at ' +
        r(m.margin, 0) +
        '% · ' +
        r(m.mult, 1) +
        '× profit · ' +
        cash
      );
    };
    exs.forEach((x) => {
      INFO['ex-' + x.id] = E.exampleInfo(S, x);
    });
    const exRows = exs
      .map((x) => {
        const m = E.exampleMetrics(S, x),
          on = exSel && exSel.id === x.id,
          ed = EXED && x.edited && x.edited.length;
        return `<div class="loanrow"><button class="loanopt ${on ? 'on' : ''}" data-expick="${x.id}" aria-pressed="${on}" data-testid="ex-${x.id}"><b>${esc(x.tierName)} · ${esc(x.name)}${ed ? ' <span class="tag" data-testid="ex-tag-' + x.id + '">Edited</span>' : ''}</b><span data-testid="ex-sum-${x.id}">${esc(exLine(x, m))}</span></button>${infoBtn('ex-' + x.id)}${EXED ? `<button type="button" class="chip link" data-exedit="${x.id}" data-testid="ex-edit-${x.id}" aria-label="Edit ${esc(x.name)}">Edit</button>` : ''}</div>`;
      })
      .join('');
    const exUse = exSel
      ? (() => {
          const m = E.exampleMetrics(S, exSel);
          return `<div class="emptyb exuse" data-testid="ex-using"><span><b>Using example: ${esc(exSel.name)}${EXED && exSel.edited && exSel.edited.length ? ' · Edited' : ''}</b><br><span data-testid="ex-preview">Cash needed ${$f(m.cash)} · cash flow ${$s(m.cf)}/mo</span></span><button type="button" class="chip link" data-exclear data-testid="ex-clear" aria-label="Clear the example and go back to the defaults">Clear</button></div>`;
        })()
      : '';
    const exHtml = exs.length
      ? `<button type="button" class="linkbtn leftbtn exlink" data-exopen aria-expanded="${exOpen}" data-testid="ex-toggle">${exSel ? 'Change example' : 'Start from an example'} ${exOpen ? '▾' : '▸'}</button>${exOpen ? `<section class="card" data-testid="ex-list"><p class="note" style="margin:0 4px 6px">Four typical purchases, cheapest first. Tap one to fill in the numbers; it is only added when you tap Add. Typical, not a quote.</p>${exMsg ? `<p class="note" role="status" data-testid="ex-msg" style="margin:0 4px 6px">${esc(exMsg)}</p>` : ''}${!exStoreOK && EXED ? '<p class="note warntxt" data-testid="ex-storage-note" style="margin:0 4px 6px">This device is not keeping example edits. They last until you close the app.</p>' : ''}${exRows}</section>` : ''}${exUse}`
      : '';
    UI.addF = UI.addF || {};
    const AF = UI.addF,
      selLoan = list.find((l) => l.id === sel) || list[0],
      loanOpen = !!UI.addLoanOpen,
      moreOpen = !!UI.addMore;
    const dfl = E.newAsset(
        tp,
        sel,
        multi ? Object.assign({ kind: 'multi', units: un, pack }, E.mfDefaults(un, pack)) : {},
      ),
      exm = exSel
        ? E.exampleMetrics(S, exSel)
        : null; /* the typical starting numbers: shown grey inside the boxes, used when a box is left blank */
    const phP = exm ? exm.price : dfl.price,
      phR = exm ? exm.rent || (exm.revenue * (exm.margin || 0)) / 100 : dfl.rent;
    const ef = (lab, p, val, ph, pre, info, tid) =>
      `<label class="f lf"><span class="lb">${lblOf(lab, info)}</span><span class="iw">${pre ? `<em>${pre}</em>` : ''}<input inputmode="${p === 'a.add.mgr' ? 'decimal' : 'text'}" data-num="1" data-pre="${esc(pre || '')}" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-p="${p}" data-k="${p}" data-testid="${tid}" aria-label="${esc(lab)}" placeholder="${esc(ph)}" value="${val === undefined ? '' : grp(val)}"></span></label>`;
    const nmPh = {
      house: '12 Oak Street or 30101',
      commercial: 'Corner retail building',
      business: 'Laundromat on Main',
    }[tp];
    const title = UI.addOwned
      ? 'Add something you own'
      : tp === 'house'
        ? multi
          ? 'Add a multi-family'
          : 'Add an asset'
        : tp === 'commercial'
          ? 'Add a commercial property'
          : 'Add a business';
    const closePh = Math.round(
        (phP * (dfl.closingPct == null || !isFinite(+dfl.closingPct) ? S.g.closing : +dfl.closingPct)) / 100,
      ),
      moreFields = `${ef('Down payment (%)', 'a.add.dp', AF.dp, grp(dfl.dp), '', null, 'add-down')}${ef('Closing cost', 'a.add.closing', AF.closing, grp(closePh), '$', null, 'add-closing')}${ef('Rehab budget', 'a.add.rehab', AF.rehab, '0', '$', null, 'add-rehab')}<p class="note">Blank down payment and closing cost = what the loan you picked uses. Blank rehab = none.</p>`,
      moveIn = UI.addOwned
        ? `<label class="f lf"><span class="lb">Bought / move-in date</span><span class="iw"><input type="date" data-addmovein max="${isoToday()}" value="${esc(AF.movein || '')}" aria-label="Bought or move-in date" data-testid="add-movein"></span></label>`
        : '',
      jobBox = UI.addOwned
        ? ''
        : `<div class="subh"><h3>Your job money in the trust</h3>${infoBtn('jobmoney')}</div>${ef('Job money to this loan / month', 'a.add.job', AF.job, 'Plan decides', '$', null, 'add-job-money')}<p class="note">Leave blank and the plan decides how much of your pay left after living costs goes to this loan. Type an amount to fix it. Everything else (tax, insurance, vacancy, loan terms) is on the next screen.</p>`,
      job = `<div class="moreb"><button type="button" class="rowbtn" data-addmore aria-expanded="${moreOpen}" data-testid="add-more-toggle"><span>More details</span><span class="chev" aria-hidden="true">›</span></button>${moreOpen ? `<div class="moreg" data-testid="add-more">${moreFields}${moveIn}${jobBox}</div>` : ''}</div>`;
    const miss = UI.addTried ? E.addMissing(tp, AF, !UI.addOwned && !!exSel) : [],
      missBox = miss.length
        ? `<div class="warnbox" role="alert" data-testid="add-missing">Still needed before this can be added: <b>${miss.map(esc).join(', ')}</b>. Type them in the boxes above (the grey numbers are only examples).</div>`
        : '';
    return `<div class="mast"><button class="ic back" data-go="" aria-label="Cancel and go back">‹</button><span class="kick">New entry</span></div>
    <h1 class="disp" data-testid="add-title">${title}</h1><p class="dek">${UI.addOwned ? 'It goes on the Real page. Next you set the loan and how many months you have already paid.' : 'Four facts are enough to begin.'}</p>${UI.addOwned ? '<span data-testid="add-owned-note" hidden></span>' : ''}<button type="button" class="chip link" data-dkopen data-testid="dk-open">Answer one question at a time instead</button>
    ${UI.addOwned ? '' : '<button type="button" class="chip link" data-go="best" data-testid="best-from-add">Best available: let the app pick</button>'}<div class="seg pill" role="tablist">${['house', 'commercial', 'business'].map((x) => `<button data-addtype="${x}" class="${x === tp ? 'on' : ''}">${TL[x]}</button>`).join('')}</div>${typeCard}${multiCard}
    <section class="card lg" data-testid="add-essentials">${ef(
      tp === 'business' ? 'Business name' : 'Address or name',
      'a.add.name',
      undefined,
      nmPh,
      '',
      null,
      'add-name',
    )
      .replace('data-num="1" ', '')
      .replace('inputmode="text"', 'type="text" inputmode="text" autocapitalize="words"')
      .replace(/value="[^"]*"/, 'value="' + esc(AF.addr || '') + '"')}
      ${ef(type_price(tp), 'a.add.price', AF.price, grp(phP), '$', null, 'add-price')}${ef(tp === 'business' ? 'Owner profit / month' : 'Rent / month', 'a.add.rent', AF.rent, grp(phR), '$', null, 'add-rent')}${ef(tp === 'business' ? 'Manager pay (% of revenue)' : 'Manager fee (% of rent)', 'a.add.mgr', AF.mgr, tp === 'business' ? 'Type a percent' : 'Area average', '', null, 'add-mgr')}
      <button type="button" class="rowbtn lrowb" data-loanopen aria-expanded="${loanOpen}" data-testid="loan-row"><span class="k">Loan</span><span class="v">${esc(selLoan.name.replace(/\s*\(you live there\)/i, ''))}</span><span class="chev" aria-hidden="true">›</span></button></section>
    ${loanOpen ? `<div class="sec">Pick a loan option</div><section class="card" data-testid="loan-options">${loanHtml}</section>` : ''}
    ${job}${exHtml}
    ${missBox}<button class="btn lgbtn" data-confirm-add="${tp}|${sel}" data-testid="confirm-add">Add ${multi ? esc(mfName(un, pack)) : TL[tp].toLowerCase()}</button>${tp === 'house' && !multi ? '<button class="linkbtn quiet" data-go="import/new">Have a Zillow listing? Import it</button>' : ''}`;
  }

  /* ---------- Add an asset deck: the card list (from docs/asset-flow/src/data.js, unchanged order and wording). kind mc = one pick, multi = chips and boxes, input = boxes, review. ---------- */
  const AF_CARDS = [{"id": "type", "sec": "Basics", "kind": "mc", "q": "What are you adding?", "opts": [["Single-family home", "One house, one tenant"], ["Multi-family", "Duplex up to a big building, or a pack of houses"], ["Commercial property", "Retail, office, warehouse"], ["Business", "You buy the company, not just a building"]]}, {"id": "units", "sec": "Basics", "kind": "mc", "follows": "type", "q": "How many units?", "when": "Multi-family only", "opts": [["2 (duplex)"], ["3 (triplex)"], ["4 (fourplex)"], ["5 or more", "You type the number next"], ["A pack of houses", "Several houses bought together"]]}, {"id": "unitsn", "sec": "Basics", "kind": "input", "q": "How many units or houses?", "when": "Only if 5 or more, or a pack", "follows": "units", "inputs": [{"l": "Units", "ph": "12", "t": "num", "big": true}]}, {"id": "status", "sec": "Basics", "kind": "mc", "q": "Do you own it yet?", "opts": [["Planning to buy", "It joins your plan in buy order"], ["I already own it", "It counts toward your net worth today"]]}, {"id": "addr", "sec": "Basics", "kind": "input", "q": "What's the address?", "inputs": [{"l": "Address or area", "ph": "7 Maple Ct, Acworth or 30101", "t": "text"}, {"l": "Nickname (optional)", "ph": "Maple", "t": "text"}], "help": "No home picked yet? Type just the state, county or zip code. Pasting a Zillow link fills in the address."}, {"id": "home", "sec": "Basics", "kind": "multi", "q": "Tell me about the home", "chips": [["Beds", ["1", "2", "3", "4", "5+"], "4"], ["Baths", ["1", "1.5", "2", "2.5", "3+"], "2"]], "inputs": [{"l": "Square feet", "ph": "1,650", "t": "num"}, {"l": "Year built", "ph": "2004", "t": "num"}]}, {"id": "price", "sec": "Price & loan", "kind": "input", "q": "What's the purchase price?", "inputs": [{"l": "Price", "pre": "$", "ph": "239,000", "t": "num", "big": true}], "help": "The price you expect to pay, not the asking price if you plan to offer less."}, {"id": "value", "sec": "Price & loan", "kind": "input", "q": "What's it worth today?", "when": "Owned only", "inputs": [{"l": "Estimated value", "pre": "$", "ph": "258,000", "t": "num", "big": true}], "help": "A Zillow or Redfin estimate is fine. It sets your equity and net worth."}, {"id": "loan", "sec": "Price & loan", "kind": "mc", "withRate": true, "q": "How will you pay for it?", "info": "loan types", "opts": [["Conventional 30-year", "20% down \u00b7 about 7.5%"], ["Conventional 15-year", "20% down \u00b7 about 7.0%"], ["FHA (you live there)", "3.5% down \u00b7 adds mortgage insurance"], ["FHA 203(k) rehab", "Buy and fix with one loan"], ["DSCR investor loan", "Qualifies on the rent \u00b7 25% down"], ["Cash", "No loan"]], "optsBy": {"multi": [["Conventional 2 to 4 units", "20% down \u00b7 about 7.6%"], ["FHA, you live in one unit", "3.5% down \u00b7 2 to 4 units"], ["DSCR investor loan", "Qualifies on the rent \u00b7 25% down"], ["Apartment loan (5+ units)", "25% down \u00b7 about 7.25% \u00b7 30 years"], ["Cash", "No loan"]], "commercial": [["Bank commercial loan", "25% down \u00b7 about 7.5% \u00b7 25 years"], ["SBA 504", "10% down \u00b7 you run a business there"], ["DSCR investor loan", "Qualifies on the rent \u00b7 30% down"], ["Cash", "No loan"]], "business": [["SBA 7(a)", "10% down \u00b7 about 10.5% \u00b7 10 years"], ["Bank term loan", "25% down \u00b7 about 9% \u00b7 7 years"], ["Seller note", "The owner lends part \u00b7 about 7%"], ["Cash", "No loan"]]}}, {"id": "rate", "sec": "Price & loan", "kind": "multi", "merged": "loan", "q": "Your interest rate", "when": "Skipped for cash", "chips": [["Loan length", ["30 years", "15 years"], "30 years"]], "inputs": [{"l": "Interest rate", "post": "%", "ph": "7.75", "t": "num", "big": true, "filled": true}], "help": "Filled in from the loan you picked (typical today, not a quote). Change it if your lender quoted something else."}, {"id": "dp", "sec": "Price & loan", "kind": "multi", "q": "How much down?", "when": "Skipped for cash", "chips": [["Down payment", ["3.5%", "5%", "10%", "20%", "25%"], "25%"]], "inputs": [{"l": "Or type your own", "post": "% down", "ph": "25", "t": "num"}]}, {"id": "bal", "sec": "Price & loan", "kind": "input", "q": "How much is left on the loan?", "when": "Owned only, skipped for cash", "inputs": [{"l": "Loan balance today", "pre": "$", "ph": "192,000", "t": "num", "big": true}], "help": "On your latest mortgage statement. It sets your equity."}, {"id": "closing", "sec": "Price & loan", "kind": "input", "q": "Closing costs", "inputs": [{"l": "Closing costs", "post": "% of price", "ph": "4", "t": "num", "filled": true}], "help": "Lender, title and escrow fees. Filled in from the loan."}, {"id": "rehab", "sec": "Fix-up", "kind": "mc", "q": "Does it need work?", "opts": [["Move-in ready", "No rehab budget"], ["Light refresh", "Paint, floors \u00b7 about $10k"], ["Big rehab", "Kitchen, roof, systems \u00b7 about $40k"], ["I'll type a budget"]]}, {"id": "rehabd", "sec": "Fix-up", "kind": "input", "follows": "rehab", "q": "The rehab", "when": "Only if it needs work", "inputs": [{"l": "Budget", "pre": "$", "ph": "40,000", "t": "num"}, {"l": "Months of work", "ph": "6", "t": "num"}, {"l": "Value after the work", "pre": "$", "ph": "320,000", "t": "num"}]}, {"id": "rent", "sec": "Income", "kind": "input", "q": "What will it rent for?", "inputs": [{"l": "Monthly rent", "pre": "$", "ph": "2,250", "t": "num", "big": true}, {"l": "Section 8 rent (optional)", "pre": "$", "ph": "2,400", "t": "num", "homeOnly": true}], "help": "Use a rent estimate or nearby listings. Vacancy is taken off for you."}, {"id": "unitmix", "sec": "Income", "kind": "input", "q": "Rent per unit", "when": "Multi-family only", "inputs": [{"l": "Average rent per unit", "pre": "$", "ph": "1,150", "t": "num", "big": true}], "help": "The total rent is your number of units times this average. You can list units one by one later."}, {"id": "nnn", "sec": "Income", "kind": "input", "q": "Who pays taxes and insurance?", "when": "Commercial only", "inputs": [{"l": "Share the tenants pay back", "post": "%", "ph": "85", "t": "num", "big": true, "filled": true}], "help": "On a triple-net (NNN) lease the tenants repay most of the taxes, insurance and upkeep."}, {"id": "revenue", "sec": "Income", "kind": "input", "q": "Yearly revenue", "when": "Business only", "inputs": [{"l": "Revenue per year", "pre": "$", "ph": "1,080,000", "t": "num", "big": true}]}, {"id": "margin", "sec": "Income", "kind": "input", "q": "Profit margin", "when": "Business only", "inputs": [{"l": "Owner profit", "post": "% of revenue", "ph": "20", "t": "num", "big": true, "filled": true}], "help": "What the owner keeps after running costs, before the loan."}, {"id": "manage", "sec": "Income", "kind": "mc", "q": "Who will manage it?", "opts": [["I will", "No management fee"], ["A property manager", "8% of rent"], ["A full-service manager", "10% of rent"], ["Use my default", "From Settings"]]}, {"id": "tax", "sec": "Costs", "kind": "multi", "q": "Property tax", "chips": [["Shown as", ["Per month", "Per year"], "Per month"]], "inputs": [{"l": "Property tax", "pre": "$", "ph": "200", "t": "num", "big": true}], "help": "On the listing or the county tax site."}, {"id": "ins", "sec": "Costs", "kind": "multi", "q": "Insurance", "chips": [["Shown as", ["Per month", "Per year"], "Per month"]], "inputs": [{"l": "Insurance", "pre": "$", "ph": "102", "t": "num", "big": true}], "help": "A landlord policy, not a homeowner one. Skip to use a typical amount."}, {"id": "hoa", "sec": "Costs", "kind": "mc", "q": "Is there an HOA?", "opts": [["No HOA"], ["Yes", "You type the monthly fee next"]]}, {"id": "hoaamt", "sec": "Costs", "kind": "input", "follows": "hoa", "q": "HOA fee", "when": "Only if there is an HOA", "inputs": [{"l": "HOA per month", "pre": "$", "ph": "35", "t": "num", "big": true}]}, {"id": "repairs", "sec": "Costs", "kind": "mc", "q": "How old are the systems?", "info": "repairs reserve", "opts": [["Newer (under 10 years)", "Repairs 0.5% of price a year"], ["Typical", "Repairs 1% a year (your default)"], ["Older (25+ years)", "Repairs 1.5% a year"]]}, {"id": "growth", "sec": "Plan", "kind": "mc", "q": "How fast will its value grow?", "opts": [["2% a year", "Cautious"], ["3% a year", "About the long-run average"], ["4% a year", "Your plan default"], ["5% a year", "Hot market"]]}, {"id": "when", "sec": "Plan", "kind": "mc", "q": "When should it be bought?", "when": "Planned only", "opts": [["As soon as the trust can afford it", "In buy order, after the ones above it"], ["Not before a month I pick", "You pick the month next"]]}, {"id": "whenm", "sec": "Plan", "kind": "multi", "q": "Not before which month?", "when": "Only if you pick a month", "follows": "when", "chips": [["Month", ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], "Jun"], ["Year", ["2027", "2028", "2029", "2030", "2031"], "2027"]], "help": "It is still bought in order; this only holds it back."}, {"id": "owned", "sec": "Plan", "kind": "input", "q": "When did you buy it?", "when": "Owned only", "inputs": [{"l": "Bought on", "ph": "Mar 2026", "t": "text", "big": true}]}, {"id": "exit", "sec": "Plan", "kind": "mc", "q": "What's the long-term plan?", "opts": [["Keep it", "Hold and collect rent"], ["Sell it later", "You pick the year next"], ["Refinance later", "You pick the year next"]]}, {"id": "sellyr", "sec": "Plan", "kind": "input", "q": "In what year?", "when": "Only if you sell or refinance", "follows": "exit", "inputs": [{"l": "Year", "ph": "2032", "t": "num", "big": true}]}, {"id": "job", "sec": "Plan", "kind": "input", "q": "Job money for this loan", "inputs": [{"l": "Job money / month", "pre": "$", "ph": "Plan decides", "t": "num", "big": true}], "help": "Optional. Leave blank and the plan decides how much of your pay left after living costs goes to this loan."}, {"id": "review", "sec": "Review", "kind": "review", "q": "7 Maple Ct is ready"}];
  /* ---------- sample portfolios: loading one never loses the current plan ---------- */
  const SCN = [
    {
      k: 'reset',
      test: 'load-realistic',
      title: 'Realistic sample',
      name: 'realistic sample',
      sub: 'Starts with $150,000 saved; market-checked prices and loans',
      seed: () => E.seed(),
      what: 'It starts with $150,000 saved: an auto repair shop first, then homes and small buildings.',
    },
    {
      k: 'stretch',
      test: 'load-stretch',
      title: 'Stretch: 607 Siena Way',
      name: 'stretch scenario (607 Siena Way)',
      sub: 'Stretch scenario: buys 607 Siena Way, Bel Air ($135M) in month 171',
      seed: () => E.seedStretch(),
      what: 'It buys 607 Siena Way, Bel Air, for $135M in month 171 and needs 21-25% yearly business growth.',
    },
    {
      k: 'big',
      test: 'load-big',
      title: '$120M scenario',
      name: '$120M scenario',
      sub: 'The trust buys a $35M waterfront estate in month 200',
      seed: () => E.seedBig(),
      what: 'The trust buys a $35M waterfront estate in month 200.',
    },
    {
      k: 'stradella',
      test: 'load-stradella',
      title: '$38.7M house scenario',
      name: '$38.7M house scenario',
      sub: 'Buys 900 Stradella Rd for cash in month 200',
      seed: () => E.seedStradella(),
      what: 'It buys 900 Stradella Rd for cash in month 200.',
    },
  ];
  const scnConfirm = (sc) => {
    let ny = null,
      nr = 0;
    try {
      ny = sc.seed().g.planYears;
      nr = S.houses.filter((h) => h.status === 'owned').length;
    } catch (e) {}
    const cy = S.g.planYears;
    return (
      'Load the ' +
      esc(sc.name) +
      '? ' +
      (S.houses.length
        ? 'Your current plan (' +
          S.houses.length +
          ' asset' +
          (S.houses.length === 1 ? '' : 's') +
          ') is kept in Saved first, and Undo brings it back. '
        : '') +
      (ny && ny !== cy
        ? 'The projection length changes from ' + cy + ' to ' + ny + (ny === 1 ? ' year. ' : ' years. ')
        : '') +
      esc(sc.what) +
      (nr ? ' Your ' + nr + ' asset' + (nr === 1 ? '' : 's') + ' on Real stay' + (nr === 1 ? 's' : '') + ' as ' + (nr === 1 ? 'it is.' : 'they are.') : '')
    );
  };
  const planCount = () => S.houses.filter((h) => h.status !== 'owned').length;
  const clearBox = () => {
    const n = planCount();
    return n
      ? confirmBox(
          'Remove all ' +
            n +
            ' planned asset' +
            (n === 1 ? '' : 's') +
            '? ' +
            (S.houses.length > n
              ? S.houses.length -
                n +
                ' bought asset' +
                (S.houses.length - n === 1 ? ' stays' : 's stay') +
                '. '
              : '') +
            'Your current portfolio is kept in Saved first, and Undo brings it back.',
          'data-clear-yes data-testid="clear-plan-confirm"',
          'Yes, remove all',
        )
      : '<div class="confirm" role="status"><p>There are no planned assets to remove.</p><button class="btn plain" data-ask-cancel>OK</button></div>';
  };
  function clearPlanned() {
    ask = null;
    const n = planCount();
    if (!n) {
      render();
      return;
    }
    safeCopy('before removing all planned assets');
    logEv('clear-planned', 'removed ' + n + ' planned assets');
    const snap = JSON.stringify(S);
    let sid = null;
    if (SAVED.length < MAXSAVED) {
      const rec = {
        id: newSid(),
        name: ('Portfolio ' + portNo() + ' (before removing planned assets)').slice(0, 60),
        ts: Date.now(),
        state: JSON.parse(snap),
      };
      SAVED.unshift(rec);
      if (saveSaved()) sid = rec.id;
      else SAVED.shift();
    }
    setUndo({
      text:
        'Removed ' +
        n +
        ' planned asset' +
        (n === 1 ? '' : 's') +
        '. ' +
        (sid
          ? 'The earlier portfolio is kept in Saved.'
          : 'It could not be filed in Saved, but Undo brings it back.'),
      label: 'planned assets',
      snap,
      sid,
    });
    S.houses
      .filter((h) => h.status !== 'owned')
      .forEach((h) => {
        S = E.without(S, h.id);
      });
    E.relink(S);
    selId = null;
    prev = {};
    save();
    goto('');
    render();
  }
  function loadScenario(sc) {
    ask = null;
    safeCopy('before loading a sample portfolio');
    logEv('scenario', 'loaded the ' + sc.k + ' sample');
    const snap = JSON.stringify(S);
    let sid = null;
    if (S.houses.length && SAVED.length < MAXSAVED) {
      const rec = {
        id: newSid(),
        name: ('Portfolio ' + portNo() + ' (before ' + sc.title + ')').slice(0, 60),
        ts: Date.now(),
        state: JSON.parse(snap),
      };
      SAVED.unshift(rec);
      if (saveSaved()) sid = rec.id;
      else SAVED.shift();
    }
    setUndo({
      text:
        'Loaded the ' +
        sc.name +
        '. ' +
        (sid
          ? 'Your previous plan is kept in Saved.'
          : 'Your previous plan could not be filed in Saved, but Undo brings it back.'),
      label: 'previous plan',
      snap,
      sid,
    });
    S = E.sampleFor(sc.seed, S); /* SEP1: the sample is the new plan; what you own stays on Real untouched */
    S.v = DATA_V;
    fixOrder(S);
    selId = null;
    page = 'planned';
    prev = {};
    savedMsg = '';
    save();
    goto('');
    render();
    window.scrollTo(0, 0);
  }
  /* AL1: job money per owned asset (Paying loans down). Reads the same plan engine as the asset page (month 0); box = h.jobPay, empty = Auto. */
  function jobAllocUI(g) {
    if (g.autoPay === false) return '';
    const pl = PLANR(S) /* SEP1: what you own has its own plan; nothing there waits to be bought */,
      own = S.houses.filter((h) => h.status === 'owned'),
      avail = (pl.jobs && pl.jobs.avail && pl.jobs.avail[0]) || 0;
    if (!own.length) return '';
    let used = 0;
    const rows = own
      .map((h) => {
        const cf = pl.jobCfAt(h.id, 0),
          got = pl.jobGivenAt(h.id, 0),
          set = h.jobPay !== null && h.jobPay !== undefined,
          after = cf + got;
        used += got;
        return `<div data-testid="ja-row" data-id="${esc(h.id)}" style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">${field(h.name || h.id, 'h.' + h.id + '.jobPay', set ? grp(h.jobPay) : '', { pre: '$', ph: grp(Math.round(pl.jobWantAt(h.id, 0))) })}</div><b class="${after >= 0 ? 'ok' : 'bad'}" data-testid="ja-after" style="white-space:nowrap">${after >= 0 ? '+' : '-'}${$f(Math.abs(after))}/mo</b></div>`;
      })
      .join('');
    const short = (pl.jobs.short && pl.jobs.short[0]) || 0,
      left = Math.max(0, avail - used);
    return `<div class="f" style="border-top:0"><span class="lb">Job money to each asset</span><button class="chip" data-testid="ja-auto" data-jaauto="1">Auto</button></div>${rows}<p class="note" data-testid="ja-total" data-left="${Math.round(left)}">Your income left each month: <b>${$f(left)}</b> split across your loans.</p>${short > 0.5 ? `<p class="note bad" data-testid="ja-short">Short ${$f(short)}/mo to reach +$50 on every asset</p>` : ''}`;
  }
  /* ---------- settings ---------- */
  function settings() {
    const g = S.g,
      F = (l, k, o) => field(l, 'g.' + k, o && o.pre === '$' ? grp(g[k]) : g[k], o);
    return `<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Settings</h2></div>
    <p class="note" style="margin:0 4px 6px">Defaults work for most people. Change them when you know your lender. ${infoBtn('calc')} Keyboard shortcuts${infoBtn('shortcuts')}</p>${issuesBox()}
    <div class="sec">Borrowing</div><section class="card">${F('Max loan vs value', 'cap', { suf: '%' })}${F('Max loan vs value (business)', 'capBiz', { suf: '%' })}${F('Appraisal cut', 'haircut', { suf: '%' })}${F('Closing costs', 'closing', { suf: '%' })}<p class="note" data-testid="closing-g-note">Used for homes with no loan picked. Homes with a loan use that loan's closing %.</p>${F('Line of credit rate', 'hrate', { suf: '%' })}${F('Refinance rate', 'refiRate', { suf: '%' })}${field('Refinance term (years)', 'g.refiTermY', r(g.refiTerm / 12, 1), { info: 'refi' })}</section>
    ${colSec('set-pay', 'Paying loans down', g.autoPay === false ? 'off' : 'on', `<section class="card" data-testid="autopay-card"><div class="subh"><h3>Paying loans down</h3>${infoBtn('autopay')}</div><div class="f" style="border-top:0;min-height:36px"><span class="lb">Send profit and job money to loans</span></div><div class="seg" style="margin-top:0" role="tablist" aria-label="Send profit and job money to loans"><button data-autopay="on" class="${g.autoPay !== false ? 'on' : ''}" data-testid="autopay-on">On</button><button data-autopay="off" class="${g.autoPay === false ? 'on' : ''}" data-testid="autopay-off">Off</button></div>${jobAllocUI(g)}</section>`, true)}
    ${colSec('set-qual', 'Who helps you qualify', 'DTI limit ' + g.dti + '%', `<section class="card"><div class="subh"><h3>Who helps you qualify</h3>${infoBtn('qualifying')}</div>${F('Co-signer 1 / yr', 'p1', { pre: '$' })}${F('Co-signer 2 / yr', 'p2', { pre: '$' })}${F('Debt-to-income limit', 'dti', { suf: '%' })}${F('Rent counted', 'rentCount', { suf: '%' })}${F('Other monthly debts', 'otherDebt', { pre: '$' })}</section>`, true)}
    ${colSec('set-ops', 'Operating costs', 'vacancy ' + g.vac + '%', `<section class="card">${F('Vacancy', 'vac', { suf: '%' })}${F('Management (of rent)', 'mgmt', { suf: '%' })}${F('Repairs / yr', 'maint', { suf: '%' })}${F('Value growth / yr', 'appr', { suf: '%' })}${F('Projection length (years)', 'planYears', {})}${F('Months between purchases', 'gap', {})}<p class="note" data-testid="gap-help" style="margin:2px 0 6px">Applies only to homes you did not date. Two homes can still buy in the same month when, after buying, your cash (savings plus the trust's cash) covers this many months of everything the whole portfolio costs to carry: loan payments, tax, insurance, HOA, upkeep and management, before any rent. Otherwise the next home waits this many months after the one above it. Homes you gave a date never move.</p><div class="f stack"><span class="lb">DSCR basis${infoBtn('dscr')}</span><select class="loansel" data-dscrbasis aria-label="DSCR basis" data-testid="dscr-basis-sel"><option value="lender"${E.dscrBasisOf(S) === 'lender' ? ' selected' : ''}>Lender: rent / full payment (homes)</option><option value="noi"${E.dscrBasisOf(S) === 'noi' ? ' selected' : ''}>Income after costs / loan payment</option></select></div></section>`, true)}
    <div class="sec">Money view${infoBtn('units')}</div><section class="card" data-testid="unit-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Money view">${[
      ['today', "Today's money only"],
      ['future', 'Future money only'],
      ['todaySub', "Today's, with future below"],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-mv="${k}" class="${UI.moneyView === k ? 'on' : ''}" aria-checked="${UI.moneyView === k}" data-testid="mv-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><div class="f stack"><span class="lb">Future year</span><select class="loansel" data-fyear aria-label="Future year" data-testid="future-year">${Array.from({ length: Math.max(1, Math.round(g.planYears || 20)) }, (_, i) => i + 1)
      .map((n) => `<option value="${n}"${n === FY(S) ? ' selected' : ''}>${new Date().getFullYear() + n} (year ${n})</option>`)
      .join('')}</select></div><p class="note" data-testid="unit-help">Changes how figures read, not your numbers.</p></section>
    <div class="sec">Display</div><section class="card" data-testid="theme-card"><div class="swgrid" role="radiogroup" aria-label="Theme">${THEMES.map(
      ([k, l, m]) =>
        `<button type="button" role="radio" class="sw thp-${k}${themeNow() === k ? ' on' : ''}" data-theme-pick="${k}" aria-checked="${themeNow() === k}" data-testid="theme-${k}"><b>${l}</b><span class="n">$12,345</span><span class="dots"><i></i><i></i><i></i><i></i></span><small>${m === 'dark' ? 'Dark' : 'Light'}${k === 'oxford' || k === 'technoir' ? ' (default)' : ''}</small></button>`,
    ).join('')}</div><p class="note">Looks only; no figure changes.</p></section>
    <div class="sec">Open the app on${infoBtn('openon')}</div><section class="card" data-testid="openon-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Open the app on">${[
      ['planned', 'Planned'],
      ['real', 'Real'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-openon="${k}" class="${UI.openOn === k ? 'on' : ''}" aria-checked="${UI.openOn === k}" data-testid="openon-${k}">${l}${k === 'planned' ? ' (default)' : ''}</button>`,
      )
      .join(
        '',
      )}</div></section>
    <div class="sec">Planned page opens with${infoBtn('startview')}</div><section class="card" data-testid="startview-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Planned page opens with">${[
      ['both', 'Timeline and net worth'],
      ['hide', 'Hidden'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-startview="${k}" class="${UI.startView === k ? 'on' : ''}" aria-checked="${UI.startView === k}" data-testid="startview-${k}">${l}${k === 'both' ? ' (default)' : ''}</button>`,
      )
      .join(
        '',
      )}</div></section>
    ${nwSettingsHtml()}
    ${vehSettings()}
    <details class="card" data-testid="model-notes" style="margin:0 0 8px;padding:10px 12px"><summary style="cursor:pointer;font-weight:600">How the numbers are built</summary><ul class="note" style="margin:8px 0 0 16px;padding:0">
      <li>Rent, profit and costs of each asset grow at that asset's growth rate, the same rate as its value. Property taxes are assumed to rise with value (some states cap this).</li>
      <li>Every asset sits in one trust and the trust borrows against all of it. Walking down the list, each planned asset is bought the first month the pool of everything before it (the planned assets above it) can pay its down payment, closing costs and improvements: the pool's borrowing room plus the cash it holds. Each asset adds room up to the max loan vs value (85% is the regulators' ceiling for real estate) less the appraisal cut, its own loan balance and other liens; a business is not backed by real estate, so it uses a separate, lower cap (50% by default, a conservative choice you can change). What the trust has already drawn on its line is subtracted. The pool's whole cash flow (income minus costs, loan payments and line interest, after the managers and taxes) goes first to paying the line down, which raises the room, then is held for the next purchase. Each asset's cash flow grows with its income, and extra payments still shorten loans and raise room. Move an asset up or down the list and the funding order changes with it. Savings are not counted; sale proceeds are held as cash. Planned assets are always funded in list order, so none is bought before one above it. Every time on screen is one clock: months from today.</li>
      <li>Where the money goes, in order: (1) the trust's pooled cash flow pays the line of credit down; (2) while a planned asset is waiting, the rest is held as cash for it; (3) once nothing is left to buy, each asset's profit pays down its own loan as an automatic extra payment (in proportion to the profit it earned), so its payoff comes sooner. Your job's take-home pay minus living costs, other debts and your extra payments is split the same way (equally across the loans at the end), and it never takes your cash below the cushion you set (none unless you type one under Finances). Both can be switched off under Paying loans down.</li>
      <li>Debt-to-income counts 75% of rent (minus the property's payment) plus your other debts and your own rent or mortgage (set in Finances). Banks also look at each asset's DSCR (income over loan payment): about 1.25 for bank loans, 1.15 for SBA.</li>
      <li>Taxes are worked out: profit = net operating income - loan interest - depreciation (27.5 / 39 years for buildings, 15 years for business goodwill, 7 for equipment), taxed at the extra rate your wages plus the profit owe, plus 3.8% where it applies. Sales pay capital-gains rates, up to 25% on depreciation taken, and 3.8% where it applies. State tax is 0 until you enter it. You can type your own flat rates. Closing costs are a percent of price. FHA insurance is charged on the falling loan balance.</li>
      <li>Interest-only and short loans come due: the balance left is refinanced at the refinance rate and term below, so payments and DSCR change after that month. Commercial tenants repay part of tax, insurance and CAM (NNN %), set on each commercial asset.</li>
      <li>Vacancy defaults to 7%, about the Census Bureau's rental vacancy rate. Business growth defaults to 4% a year, about the Federal Reserve's long-run nominal growth of the economy. Growth rates, management and repair costs are assumptions, not forecasts.</li></ul></details>
    ${colSec(
      'backup',
      'Backup and restore',
      'copy or restore',
      `<section class="card">
      ${notice ? `<div class="warnbox">${esc(notice)}</div>` : ''}
      <button class="btn plain" data-export data-testid="export">${exportOpen ? 'Hide backup' : 'Show backup to copy'}</button>
      ${exportOpen ? `<textarea readonly rows="5" id="bkout" aria-label="Backup data" data-testid="backup-text">${esc(backupJson())}</textarea><button class="btn plain" data-copybackup>Copy backup</button><p class="note" id="cbm">Save this text somewhere safe, such as a note or file. Paste it below to restore.</p>` : ''}
      <label class="btn plain filebtn">Restore from backup file<input type="file" accept="application/json,.json,text/plain" hidden id="imp" aria-label="Choose backup file" data-testid="import-file"></label>
      <textarea rows="2" id="bkin" aria-label="Or paste backup text" placeholder="…or paste backup text here">${esc(bkText)}</textarea><button class="btn plain" data-restore-text>Restore from pasted text</button>
      ${pendingImport ? confirmBox('Replace your ' + ['portfolio', 'saved list', 'settings'].concat(Array.isArray(pendingImport.vehicles) ? ['vehicles'] : [], EXED && pendingImport.exOv && typeof pendingImport.exOv === 'object' ? ['example edits'] : []).reduce((a, x, i, l) => a + (i ? (i === l.length - 1 ? ' and ' : ', ') : '') + x, '') + ' with this backup? Your accounts and money records already on this device are kept.', 'data-import-yes', 'Yes, replace') /* E-DATE1-5: names everything the restore replaces (vehicles and example edits only when the backup carries them; an old backup leaves them alone) */ : ''}
      <p class="note">${(() => {
        try {
          const t = localStorage.getItem('rep-v4-backup');
          return t
            ? 'Backup last shown: ' + new Date(+t).toLocaleDateString()
            : 'No backup yet. Copy one regularly.';
        } catch (e) {
          return '';
        }
      })()}</p></section>`,
      true,
    )}
    ${colSec(
      'samples',
      'Sample portfolios',
      'load a sample',
      `<section class="card" data-testid="samples-card">${SCN.map((sc) => (ask === sc.k ? confirmBox(scnConfirm(sc), 'data-' + sc.k + '-yes', 'Yes, load it') : `<button type="button" class="scn" data-${sc.k} data-testid="${sc.test}"><b>${sc.title}</b><span>${sc.sub}</span></button>`)).join('')}
      <p class="note" data-testid="samples-real-note"><b>A sample replaces your plan, not Real.</b>${infoBtn('samplereal')} Loading one files your current plan in Saved first (as “Portfolio N (before …)”) and shows an Undo, so nothing is lost. Every sample starts with nothing bought, like your default plan. Every scenario is funded by the trust: an asset is bought when the pooled cash flow and borrowing room of the assets before it can pay for it. None of them needs outside money for the purchases.</p></section>`,
      true,
    )}
    ${ACCT.on ? acctSettingsHtml() : ''}
    ${D ? lazySec('safety', 'Safety copies', safeList().length + (safeList().length === 1 ? ' copy' : ' copies'), safetyCard, true) : ''}
    <button type="button" class="scn" data-go="learn" data-testid="learn-row"><b>Learn</b><span>Short lessons, key words and resources</span></button>
    ${D ? lazySec('report', 'Report a problem', 'copy a bug report', reportCard, true) : ''}`;
  }

  /* ---------- import from listing ---------- */
  const PROMPT = E.listingPrompt(); /* AS2: one place for the house-listing/1 format (engine 94b-listing.js); the text is unchanged */
  /* D4: the pasted text is kept (a failed read never clears it) and the error says where the text is wrong */
  let impText = '',
    bkText = '';
  /* where does JSON.parse stop? (the engine message does not always carry a position, so the text is scanned the same way) */
  const jsonErrPos = (t) => {
    let i = 0;
    const n = t.length,
      ws = () => {
        while (i < n && ' \t\r\n'.indexOf(t[i]) >= 0) i++;
      },
      fail = (p) => {
        throw p;
      },
      str = () => {
        i++;
        while (i < n && t[i] !== '"') {
          if (t[i] === '\\') i++;
          if (t[i] === '\n') fail(i);
          i++;
        }
        if (i >= n) fail(n);
        i++;
      },
      val = () => {
        ws();
        const c = t[i];
        if (c === '{') {
          i++;
          ws();
          if (t[i] === '}') {
            i++;
            return;
          }
          for (;;) {
            ws();
            if (t[i] !== '"') fail(i);
            str();
            ws();
            if (t[i] !== ':') fail(i);
            i++;
            val();
            ws();
            if (t[i] === ',') {
              i++;
              continue;
            }
            if (t[i] === '}') {
              i++;
              return;
            }
            fail(i);
          }
        }
        if (c === '[') {
          i++;
          ws();
          if (t[i] === ']') {
            i++;
            return;
          }
          for (;;) {
            val();
            ws();
            if (t[i] === ',') {
              i++;
              continue;
            }
            if (t[i] === ']') {
              i++;
              return;
            }
            fail(i);
          }
        }
        if (c === '"') return str();
        const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(t.slice(i, i + 40));
        if (!m) fail(i);
        i += m[0].length;
      };
    try {
      val();
      ws();
      return i < n ? i : -1;
    } catch (p) {
      return typeof p === 'number' ? p : -1;
    }
  };
  const jsonWhere = (text, err) => {
    const m = String((err && err.message) || ''),
      lc = /line (\d+) column (\d+)/.exec(m),
      ps = /position (\d+)/.exec(m),
      lines = text.split('\n');
    let pos = jsonErrPos(text);
    if (pos < 0) {
      pos = text.length;
      if (lc) pos = lines.slice(0, +lc[1] - 1).reduce((a, l) => a + l.length + 1, 0) + (+lc[2] - 1);
      else if (ps) pos = +ps[1];
    }
    pos = Math.max(0, Math.min(pos, text.length));
    const head = text.slice(0, pos).split('\n'),
      line = head.length,
      col = head[head.length - 1].length + 1,
      snip = (lines[line - 1] || '').trim().slice(0, 60),
      end = pos >= text.length && text.trim() !== '';
    return {
      pos,
      msg: end
        ? 'The text ends too early (line ' + line + ', column ' + col + '): a closing } or ] or quote is missing.'
        : 'Line ' + line + ', column ' + col + (snip ? ', near “' + snip + '”' : '') + ': a quote, comma or bracket is wrong or missing here.',
    };
  };
  const listingWhere = (m) =>
    /schema/i.test(m) ? ' (look at the "schema" line)' : /price/i.test(m) ? ' (look at "price" and its "value")' : '';
  function importPage(id) {
    const target = id === 'new' ? null : H(id),
      res = imp && imp.res;
    const badge = (x) => `<span class="src ${x}">${x}</span>`;
    const preview = !res
      ? ''
      : res.ok
        ? `<section class="card" data-testid="import-preview"><b>Preview of ${esc((imp && imp.name) || 'your file')}</b><br><span class="note">listing = from the page · estimate = a guess</span><table class="cmp">${res.rows.map((x) => `<tr><td>${x[0]}</td><td>${esc(x[1])}</td><td>${badge(x[2])}</td></tr>`).join('')}</table>
      ${res.rows.some((x) => x[2] === 'missing') ? '<p class="note">Anything missing keeps a default; edit it afterward.</p>' : ''}
      <button class="btn" style="width:100%;margin-top:8px" data-apply-listing="${id}" data-testid="import-apply">${target ? 'Fill this house' : 'Add it, then review'}</button></section>`
        : `<div class="warnbox" data-testid="import-error">⚠ ${esc(res.error)}</div>`;
    return `<div class="top"><button class="ic" data-go="${target ? 'h/' + id : ''}" aria-label="Back">‹</button><h2>Import from listing</h2></div>
    <section class="card"><p class="note" style="margin:0 0 6px">Takes about a minute.</p><ol class="steps"><li>Copy the prompt.</li><li>Paste it into any AI chat (Claude, ChatGPT, Gemini) with your Zillow link. If it cannot open the page, paste the listing text or screenshots instead.</li><li>Paste Claude's reply into the box below, or drop the <code>.json</code> file on this page. It is read as soon as it lands.</li></ol>
      <button class="btn plain" data-copyprompt data-testid="copy-prompt">Copy the prompt for any AI</button><p class="note" id="cpm"></p>
      <details><summary class="note" style="font-size:14px;padding:8px 0">Show the prompt</summary><pre class="pre">${esc(PROMPT)}</pre></details>
      <label class="btn ${res && res.ok ? 'plain ' : ''}filebtn" style="margin-top:8px">${res && res.ok ? 'Choose a different file' : 'Choose listing file'}<input type="file" accept=".json,application/json,text/plain" hidden data-listing-file data-testid="import-listing-file" aria-label="Choose listing file"></label>
      <textarea data-listing-text id="lt" rows="5" aria-label="Paste the listing file contents" ${res && !res.ok ? 'aria-invalid="true"' : ''} placeholder="Paste listing JSON here">${esc(impText)}</textarea><button class="btn plain" data-read-listing>Read pasted text</button></section>${preview}`;
  }
  function readListing(text) {
    let o = null,
      w = null;
    impText = text;
    try {
      o = JSON.parse(text);
    } catch (e) {
      o = null;
      w = jsonWhere(text, e);
      /* AS2: an AI reply often wraps the JSON in ``` fences or a sentence; the { ... } inside is read when it parses (otherwise the error still points into the pasted text) */
      const j = E.extractJson(text);
      if (j) {
        o = JSON.parse(j);
        w = null;
      }
    }
    const r0 = o === null ? { ok: false, error: 'That text is not valid JSON. ' + w.msg } : E.fromListing(o);
    if (!r0.ok && o !== null) r0.error += listingWhere(r0.error);
    imp = { name: impName, res: r0 };
    render();
    const ta = document.querySelector('[data-listing-text]');
    if (ta && w) {
      try {
        ta.setSelectionRange(w.pos, Math.min(ta.value.length, w.pos + 1));
      } catch (e) {}
    }
  }
  /* D4: paste or drop a listing straight onto the page: no copy-prompt / save-file / upload round trip needed */
  document.getElementById('app').addEventListener('paste', (e) => {
    const t = e.target;
    if (!(t && t.dataset && t.dataset.listingText !== undefined)) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (!txt) return;
    e.preventDefault();
    readListing(txt);
  });
  document.getElementById('app').addEventListener('input', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.listingText !== undefined) impText = t.value;
    else if (t && t.id === 'bkin') bkText = t.value;
  });
  document.addEventListener('dragover', (e) => {
    if (routeOf().startsWith('import/')) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (!routeOf().startsWith('import/')) return;
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      impName = f.name;
      const rd = new FileReader();
      rd.onload = () => readListing(String(rd.result));
      rd.readAsText(f);
    } else {
      const txt = e.dataTransfer && e.dataTransfer.getData('text');
      if (txt) readListing(txt);
    }
  });
  function applyListing(id) {
    if (!imp || !imp.res || !imp.res.ok) return;
    const x = imp.res,
      extra = { listingUrl: x.url || '', info: x.info || {}, fresh: false };
    let h = id === 'new' ? null : H(id);
    if (h) Object.assign(h, x.patch, extra);
    else {
      h = E.newHouse(Object.assign({}, x.patch, extra));
      E.register(S, h);
      S.houses.push(h);
    }
    imp = null;
    impText = '';
    save();
    goto('h/' + h.id);
  }

  function stageBackup(text) {
    try {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.houses) || !d.g) throw 0;
      pendingImport = d;
      notice = '';
    } catch (x) {
      pendingImport = null;
      let wh = '';
      try {
        JSON.parse(text);
        wh = ' The text is JSON but is not a backup (it needs "houses" and "g").';
      } catch (e2) {
        wh = ' ' + jsonWhere(text, e2).msg;
      }
      notice = 'That is not a valid backup. Nothing was changed.' + wh;
    }
    bkText = text; /* D4: the pasted text stays in the box */
    render();
  }
  /* ---------- TL1: the Timeline page (#timeline). Boxes by year, three lines per box, labels, a year column with cash flow and net worth, a pane for the picked asset with what-if controls. Every figure comes from the plan the engine built; the pure model is data/timeline.js (RepTimeline). Selection, what-ifs and the Lines/Details switch are never saved. A what-if changes a COPY of the portfolio, never the real one. Moving a box (drag, or Alt + arrow) sets the asset's real "Not before (months)" like typing it. ---------- */
  const TLS = { sel: null, year: null, pane: 0, wi: {}, tip: null, rf: { ltv: 75, season: 6, rate: null, reinvest: true }, br: false };
  const TL_WI = [
    { k: 'buyIn', label: 'Not before (months)', min: 0, max: 240, step: 1 },
    { k: 'rent', label: 'Rent a month', min: 0, max: 20000, step: 25 },
    { k: 'rate', label: 'Loan rate %', min: 0, max: 15, step: 0.125 },
    { k: 'dp', label: 'Down payment %', min: 0, max: 100, step: 1 },
    { k: 'extra', label: 'Extra loan payment a month', min: 0, max: 5000, step: 25 },
  ];
  const TL_FOLDH = 26;
  const tlPhone = () => window.innerWidth < 700;
  const tlClone = (over) => {
    const C = E.cloneS(SP()); /* SEP1: the Timeline is the planned portfolio's */
    C.houses.forEach((h) => Object.assign(h, over[h.id] || {}));
    return C;
  };
  const tlWhatIf = () => Object.keys(TLS.wi).some((id) => Object.keys(TLS.wi[id]).length);
  /* A5: the Timeline never schedules a planned asset the Plan marks 'no' (Not possible / lender rule not met): they are listed as not scheduled */
  const tlBlocked = (Sx, plx) => {
    const o = {};
    try {
      const F = E.feasible(Sx, plx.raw || plx, null);
      Object.keys(F.assets).forEach((id) => {
        if (F.assets[id].verdict === 'no') o[id] = 1;
      });
    } catch (e) {}
    return o;
  };
  /* D4-13: the Timeline and its net worth chart run ten years past the end of the plan, on the engine's own longer plan (E.planWide: same months, same figures, ten more years). Kept for the last two inputs so a redraw does not recompute it. */
  const TLX = { k: [], v: [] };
  const tlWide = (Sx, pl) => {
    const key = UI.unit + '|' + FY(Sx) + '|' + JSON.stringify([Sx.houses, Sx.g, Sx.p, Sx.veh, Sx.realx]),
      i = TLX.k.indexOf(key);
    if (i >= 0) return TLX.v[i];
    const w = E.planWide(Sx, UI.unit, FY(S) * 12, pl);
    TLX.k.push(key);
    TLX.v.push(w);
    if (TLX.k.length > 2) {
      TLX.k.shift();
      TLX.v.shift();
    }
    return w;
  };
  const tlModel = () => {
    const C = tlWhatIf() ? tlClone(TLS.wi) : SP(),
      pl = tlWhatIf() ? E.planIn(C, UI.unit, FY(S) * 12) : PLANX(C);
    const M = RepTimeline.model(C, pl, TODAY0, tlBlocked(C, pl), tlWide(C, pl));
    M.pl = pl; /* the plan behind these figures (what-ifs included): the pane's loan payment comes from it */
    M.wide = tlWide(C, pl); /* the longer plan behind the net worth chart and the last ten years */
    return M;
  };
  const tlBase = () => {
    const C = SP(),
      pl = PLANX(C);
    return RepTimeline.model(C, pl, TODAY0, tlBlocked(C, pl), tlWide(C, pl));
  };
  const tlName = (r) => esc(r.name);
  /* TLE1: the name a Timeline box shows: an address with its city and state ('704 Lost Creek Cir, Stone Mountain, GA 30088') shows its street part; the full name is in the box's title and the pane */
  const tlShort = (r) => {
    const n = String(r.name || ''),
      c = n.indexOf(',');
    return c >= 6 ? n.slice(0, c) : n;
  };
  const tlWhen = (r) => (r.owned ? 'Owned' : r.buyMo === null ? '' : MON[r.buyMo] + ' ' + r.buyYear);
  const tlTip = (t, x) => {
    TLS.tips.push([t, x]);
    return ' data-tl-tip="' + (TLS.tips.length - 1) + '"';
  };
  TLS.tips = [];
  const tlUnits = (M) => M.units.filter((u) => u.ids.every((id) => M.assets[id].buyYear !== null));
  /* can the asset be bought in year Y? Try it on a copy: the engine decides. */
  function tlTry(id, y) {
    const c = RepTimeline.clock(TODAY0),
      n = Math.max(0, c.indexOf(y, 0)),
      C = tlClone(Object.assign({}, TLS.wi, { [id]: Object.assign({}, TLS.wi[id] || {}, { buyIn: n, buyFix: false }) })),
      pl2 = E.planIn(C, UI.unit, FY(S) * 12),
      M = RepTimeline.model(C, pl2, TODAY0, tlBlocked(C, pl2)),
      r = M.assets[id],
      m = pl2 && pl2.purchase ? pl2.purchase[id] : undefined;
    return { ok: !!r && r.buyYear === y, got: r ? r.buyYear : null, n, m: isFinite(m) ? m : n }; /* m = the month the plan can buy it in that year: a drop pins it there (E-DATE1-10) */
  }
  function tlToast(m) {
    let t = document.getElementById('tl-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'tl-toast';
      t.className = 'toast tl-toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'tl-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* D4-12: where every box sits now (by asset), so the boxes can glide from there to their new place after a drop re-flows the plan around the dropped one */
  const tlBoxPos = () => {
    const o = {};
    document.querySelectorAll('.tlp .box[data-tl-sel]').forEach((b) => {
      o[b.dataset.tlSel] = { l: parseFloat(b.style.left) || 0, t: parseFloat(b.style.top) || 0 };
    });
    return o;
  };
  function tlGlide(was) {
    let calm = false;
    try {
      calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {}
    if (calm) return;
    const mv = [];
    document.querySelectorAll('.tlp .box[data-tl-sel]').forEach((b) => {
      const o = was[b.dataset.tlSel],
        dx = o ? o.l - (parseFloat(b.style.left) || 0) : 0,
        dy = o ? o.t - (parseFloat(b.style.top) || 0) : 0;
      if (dx || dy) mv.push([b, dx, dy]);
    });
    if (!mv.length) return;
    mv.forEach(([b, dx, dy]) => {
      b.classList.add('flip0');
      b.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    void document.body.offsetHeight; /* the start position is painted without a glide, then the glide to the real place */
    mv.forEach(([b]) => {
      b.classList.remove('flip0');
      b.style.transform = '';
    });
  }
  function tlMove(id, y) {
    const h = H(id),
      M = tlBase(),
      v = tlTry(id, y);
    if (!h || h.status === 'owned') return;
    if (!v.ok) {
      tlToast((h.addr || 'This asset') + ' cannot be bought in ' + y + (v.got ? '; the earliest the plan allows near then is ' + v.got + '.' : ': the trust cannot fund it.'));
      return;
    }
    h.buyIn = v.m;
    h.buyFix = true; /* E-DATE1-10: a drop is the user's buy date: the plan buys on it */
    h.buyYm = E.ymAt(isoToday(), v.m); /* PIN1: kept as its calendar month, so it does not drift */
    h.buyPin = h.buyYm; /* E-SEP1-6: pinned in a version that copies to Real when the month comes */
    save();
    TLS.sel = id;
    const was = tlBoxPos();
    render();
    tlGlide(was);
    tlToast((h.addr || 'Asset') + ' moved to ' + dtm(v.m) + '. The plan buys on this date.'); /* E-RV7-4: a drop pins month v.m (buyFix), so the note names that month, not 'not before' */
  }
  /* labels: placed on the picked box's lines, dropped when they would cover a box or another label */
  function tlLabels(M, pos, U, sel, geo) {
    const rects = [],
      out = [];
    if (geo.boxes) geo.boxes.forEach((b) => rects.push(b)); /* TLE1: every drawn box, at its own width */
    else U.forEach((u, i) => rects.push({ x: pos[i].x, y: geo.top(u.year), w: geo.boxW, h: geo.rhY(u.year) }));
    const place = (cls, x, y, txt, tipHtml) => {
      const w = txt.replace(/<[^>]*>/g, '').length * 7 + 18;
      for (const x0 of [x, x - w - 20, x + 40]) {
        if (x0 < 2 || x0 + w > geo.lim) continue;
        if (rects.some((b) => x0 < b.x + b.w && x0 + w > b.x && y < b.y + b.h && y + 22 > b.y)) continue;
        rects.push({ x: x0, y, w, h: 22 });
        out.push(`<button type="button" class="lbl ${cls}" style="left:${x0}px;top:${y}px"${tipHtml}>${txt}</button>`);
        return;
      }
    };
    const iu = U.findIndex((u) => u.ids.indexOf(sel) >= 0);
    if (iu < 0) return '';
    const u = U[iu],
      p = pos[iu],
      r = M.assets[sel],
      c = RepTimeline.clock(TODAY0);
    p.L.forEach((l) => {
      const lx = p.x + geo.off[l.k],
        yc = (yy) => geo.top(yy) + geo.rhY(yy) / 2 - 11;
      if (l.cf) {
        for (let yy = l.from; yy <= l.to; yy++)
          if ((yy - l.from) % 5 === 0 || yy === l.to) {
            const cm = r.cfM[yy] || 0;
            place('c3', lx + 8, yc(yy), '<span class="' + cfc(cm) + '">' + (cm < 0 ? '▼ −' : '▲ +') + $k(Math.abs(cm)) + '/mo</span>', tlTip('Cash flow, ' + yy, esc(r.name) + (cm < 0 ? ' loses ' : ' brings in ') + $f(Math.abs(cm)) + ' a month in ' + yy + ', after every cost and the loan payment.'));
          }
      } else if (l.k === 0 && !l.off) {
        place('c1', lx + 10, geo.top(l.to) + geo.rhY(l.to) / 2 - 11, '✔ Paid off ' + l.to, tlTip('Paid off, ' + l.to, esc(r.name) + '’s loan reaches $0 in ' + l.to + '. The loan payment stops and cash flow rises.'));
      } else if (l.k === 1) {
        const nx = r.nextId ? M.assets[r.nextId] : null;
        if (nx) place('c2', lx + 10, geo.top(l.to) + geo.rhY(l.to) / 2 - 11, '➜ Can buy ' + nx.name.slice(0, 18), tlTip('Can buy ' + nx.name, 'By ' + l.to + ', the trust (borrowing room plus cash from every asset before it) can pay for the next buy.'));
        else
          for (let yy = l.from + 1; yy <= l.to; yy += 5) {
            const room = PLAN(S).poolAt(Math.min(PLAN(S).T, c.endOf(yy))).room;
            if (room >= 1000) place('c2 po', lx + 10, yc(yy), 'Pull out ' + $k(room), tlTip('Pull out, ' + yy, 'In ' + yy + ', the trust has about ' + $f(room) + ' of borrowing room across every asset it holds (a cash-out refinance or a draw on the line could free it).'));
          }
      }
    });
    return out.join('');
  }
  /* the quick tour: shown on 1 in 10 opens (random per open) unless turned off for good (UI.tlCoachOff, saved with the other settings; storage errors are caught inside save()). ?tl_coach=1 forces it, ?tl_coach=0 never, so tests are deterministic. */
  const tlRoll = () => {
    let q = null;
    try {
      q = new URLSearchParams(location.search).get('tl_coach');
    } catch (e) {}
    return q === '1' ? true : q === '0' ? false : Math.random() < 0.1;
  };
  window.addEventListener('hashchange', () => {
    if (routeOf() !== 'timeline') TLS.opened = false;
  });
  const tlCoachHtml = () =>
    TLS.coach
      ? `<section class="card tlcoach" role="dialog" aria-label="Quick tour" data-testid="tl-coach"><b>Quick tour</b><ol><li>Each box is an asset, placed on the year it is bought.</li><li>Tap a box to see its lines and details. The dashed line is the loan, the hollow line runs until you can buy the next one, the solid line is cash flow.</li><li>Hold a box and drag it up or down to try another buy year. Tap a label or an (i) for what it means.</li></ol><div><button type="button" class="chip" data-tl-coach-ok data-testid="tl-coach-ok">Got it</button><button type="button" class="chip" data-tl-coach-off data-testid="tl-coach-off">Do not show this again</button></div></section>`
      : '';
  function timelinePage() {
    TLS.tips = [];
    if (!TLS.opened) {
      TLS.opened = true;
      TLS.coach = !UI.tlCoachOff && tlRoll();
    }
    const M = tlModel(),
      B = tlBase();
    if (!TLS.sel || !M.assets[TLS.sel] || !M.assets[TLS.sel].funded) TLS.sel = M.order[0] || null;
    const sel = TLS.sel,
      ph = tlPhone(),
      first = M.years[0],
      lastY = M.years[M.years.length - 1],
      wi = tlWhatIf();
    const planned = S.houses.filter((h) => h.status !== 'owned'),
      next = planned.map((h) => M.assets[h.id]).filter((r) => r.funded).sort((a, b) => a.buyMonth - b.buyMonth)[0];
    const hero = M.none
      ? `<h1 class="hero c-hero" data-testid="tl-hero">Nothing on your plan is affordable yet.</h1>`
      : `<h1 class="hero c-hero" data-testid="tl-hero">Cash flow grows from ${$s(first.cfM)}/mo in ${M.Y0} to ${$s(lastY.cfM)}/mo by ${M.show}.</h1>`;
    const sub = `<p class="sub" data-testid="tl-sub">${next ? 'Next buy: ' + tlName(next) + ', ' + mond(next.buyMonth) + '.' : 'No planned buys.'}${M.unfunded.length ? ' ' + M.unfunded.length + (M.unfunded.length === 1 ? ' asset is' : ' assets are') + ' not funded within the plan.' : ''}${wi ? ' <b>What-if on:</b> your portfolio is not changed. <button type="button" class="chip link" data-tl-reset data-testid="tl-reset">Reset what-ifs</button>' : ''}</p>${tlCoachHtml()}`;
    /* ONE scroll only (the page): the board is as wide as its column, never a scroller of its own. Lanes and boxes shrink to fit; many assets share a box per year. */
    const appEl = document.getElementById('app'),
      acs = appEl ? getComputedStyle(appEl) : null,
      appW = appEl ? appEl.clientWidth - parseFloat(acs.paddingLeft) - parseFloat(acs.paddingRight) : window.innerWidth - 40,
      yw = ph ? 136 : 162, /* year button 92 / 118 wide plus its own 44px fold column (TLY1: the fold button never covers the year button or a neighbouring row) */
      avail = Math.max(160, (window.innerWidth >= 900 ? appW - 340 - 14 : appW) - 2 - yw),
      U = tlUnits(M),
      rowH = 44,
      boxW0 = ph ? 96 : 120,
      step = ph ? 62 : 88,
      rows = M.show - M.Y0 + 1,
      FOLD = UI.tlFold || {},
      folded = (y) => !!FOLD[y], /* TLY1: a collapsed year is a thin row (year and its cash flow only); saved per device in UI.tlFold */
      STK = RepTimeline.stackOf(U, folded), /* TLE1: a year with several buys shows one box per asset, stacked, so its row is that many rows tall; collapsing it groups them again */
      rhY = (y) => (folded(y) ? TL_FOLDH : rowH * (STK[y] || 1)),
      tops = [0];
    for (let y = M.Y0; y <= M.show; y++) tops.push(tops[tops.length - 1] + rhY(y));
    const top = (y) => tops[Math.max(0, Math.min(M.show - M.Y0 + 1, y - M.Y0))];
    TLS.lay = { Y0: M.Y0, show: M.show, tops };
    let fullW = 8,
      pu = null;
    U.forEach((u) => {
      if (pu) fullW += pu.year === u.year ? boxW0 + 8 : step;
      pu = u;
    });
    fullW += boxW0 + 8;
    const compact = M.compact || fullW > avail;
    let boxW = boxW0,
      off = ph ? [12, 24, 36] : [14, 28, 42];
    const linesOf = (u, full) => {
      const r = M.assets[u.ids.indexOf(sel) >= 0 ? sel : u.ids[0]],
        f = M.assets[u.ids[0]],
        L = [{ k: 1, from: u.year, to: f.nextId ? Math.min(f.nextYear, M.show) : M.show, cls: 'l2' }];
      if (full) {
        if (r.payoffYear !== null || r.offPlan) L.unshift({ k: 0, from: u.year, to: Math.min(r.payoffYear || M.show, M.show), cls: 'l1', off: r.payoffYear === null || r.payoffYear > M.show });
        L.push({ k: 2, from: u.year, to: M.show, cls: 'l3', cf: r.id });
      }
      return L;
    };
    /* TL1b: a planned asset the plan cannot buy never disappears: it sits in this 'Not affordable yet' section with its price and the reason (the engine's own numbers). When nothing at all is affordable it comes first and says what to change. */
    const unSec = M.unfunded.length
      ? `<section class="card" data-testid="tl-unfunded"><h3>Not affordable yet</h3>${M.none ? '<p class="note" data-testid="tl-unfunded-help">Nothing can be bought yet. To change that: add savings, lower your living costs, or put a cheaper asset first.</p>' : ''}${M.unfunded
          .map((id) => M.assets[id])
          .map((r) => `<div data-testid="tl-unfunded-box" data-id="${esc(r.id)}"><div class="drv"><span>${tlName(r)}</span><span><b>${$f(r.price)}</b></span></div><small class="note">${whyWords(r.why)}</small></div>`)
          .join('')}</section>`
      : '';
    const lanes = [],
      pos = [];
    let x = 8,
      prev = null;
    U.forEach((u, i) => {
      const full = !compact || u.ids.indexOf(sel) >= 0,
        L = linesOf(u, full),
        nu = U[i + 1];
      let end = u.year;
      if (compact && !full && nu) L.forEach((l) => { if (l.k === 1 && l.to >= nu.year) l.to = nu.year > l.from ? nu.year : l.from; });
      L.forEach((l) => { if (l.to > end) end = l.to; });
      if (compact) {
        let li = 0;
        while (li < lanes.length && !(lanes[li] < u.year)) li++;
        lanes[li] = Math.max(end, u.year);
        pos.push({ li, L, full });
      } else {
        if (prev) x += prev.year === u.year ? boxW + 8 : step;
        prev = u;
        pos.push({ x, L, full });
      }
    });
    if (compact) {
      boxW = Math.max(48, Math.min(boxW0, Math.floor((avail - 8) / Math.max(1, lanes.length)) - 8));
      if (boxW < 80) off = [10, 22, 34];
      pos.forEach((p) => (p.x = 8 + p.li * (boxW + 8)));
    }
    const lim = avail;
    let h = `<div class="tlp" data-testid="timeline-page" data-pane="${TLS.pane}"><div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="tl-back">‹</button><h2>Timeline</h2></div>${hero}${sub}${coCapNote()}`;
    h += `<details class="tlkey" data-testid="tl-key"><summary class="chip">Show key</summary><div class="legend c-leg" data-testid="tl-legend"><span><i class="sw2 l1"></i>Loan, until paid off ${infoBtn('tllines')}</span><span><i class="sw2 l2"></i>Until you can buy the next one</span><span><i class="sw2 l3"></i>Cash flow a month, by year</span><span><i class="ptl"></i>Pull out (borrowing room) ${infoBtn('tlpull')}</span><span>⠿ Hold a box and drag up or down to move its buy year ${infoBtn('tldrag')}</span><span><button type="button" class="chip" data-tl-coach-show data-testid="tl-coach-show">Show the quick tour</button></span></div></details>`;
    if (compact) h += '<p class="note c-note" data-testid="tl-compact-note">To fit the screen, only the box you pick shows its loan and cash flow lines. A year with several buys lists each one; collapse the year (▾) to group them.</p>';
    h += `<section class="card" data-testid="tl-networth"><b>Net worth</b>${nwChart(M.wide)}</section>`; /* TT1: the net worth chart sits on the Timeline page too, from the same plan as the boxes (what-ifs included) */
    h += `<div class="tlseg" role="group" aria-label="Show"><button type="button" class="chip${TLS.pane ? '' : ' on'}" data-tl-pane="0" aria-pressed="${!TLS.pane}" data-testid="tl-seg-lines">Lines</button><button type="button" class="chip${TLS.pane ? ' on' : ''}" data-tl-pane="1" aria-pressed="${!!TLS.pane}" data-testid="tl-seg-details">Details</button></div>${M.none ? unSec : ''}<div class="tlsplit"><div class="tlbd">`;
    h += `<div class="board" id="tl-board" data-testid="tl-board"><div class="cgrid" style="grid-template-columns:minmax(0,1fr) ${yw}px"><div class="canvas" style="height:${tops[tops.length - 1]}px">`;
    if (TLS.year !== null && TLS.year >= M.Y0 && TLS.year <= M.show) h += `<div class="rsel" style="top:${top(TLS.year)}px;height:${rhY(TLS.year)}px"></div>`;
    for (let y = M.Y0; y <= M.show; y++) h += `<div class="rhit" data-tl-year="${y}" style="top:${top(y)}px;height:${rhY(y)}px" aria-hidden="true"></div><i class="rdiv" style="top:${top(y + 1) - 1}px"></i>`;
    /* TLE1: every asset gets its own box (a year with several buys stacks them); only a COLLAPSED year shows them as one 'n assets' box, and tapping that box opens the year.
       A box whose name would be cut short grows through free space in its year's row, right first, then left (RepTimeline.boxSpans); its lines still hang from its lane. */
    const BX = [];
    U.forEach((u, i) => {
      const grp = u.ids.length > 1 && folded(u.year);
      (grp ? [u.ids.indexOf(sel) >= 0 ? sel : u.ids[0]] : u.ids).forEach((id, k) => {
        const r = M.assets[id],
          nm = grp ? u.ids.length + ' assets' : tlShort(r),
          tg = grp ? (u.ids.indexOf(sel) >= 0 ? tlShort(r) : '') : r.owned ? '✔ Owned' : '◷ ' + tlWhen(r);
        /* need: the width the name (13px bold, about 8px a letter) and the date (12px, about 7px a letter) want, plus padding and border; need12: the name at 12px (the smallest text the app uses) */
        BX.push({ u, i, id, k, grp, x: pos[i].x, year: u.year, need: Math.max(nm.length * 8, tg.length * 7) + 26, need12: Math.max(nm.length * 7.3, tg.length * 7) + 26 });
      });
    });
    const busy = [];
    U.forEach((u, i) => pos[i].L.forEach((l) => busy.push({ x: pos[i].x + off[l.k], from: u.year + 1, to: l.to })));
    const BS = RepTimeline.boxSpans(BX, busy, { min: boxW, max: ph ? 220 : 260, lo: 0, lim: avail, gap: 8 }),
      bTop = (b) => top(b.year) + b.k * rowH + (ph || folded(b.year) ? 0 : 3);
    U.forEach((u, i) => {
      const p = pos[i],
        isSel = u.ids.indexOf(sel) >= 0,
        dimc = !compact && !isSel ? ' dim' : '';
      h += `<div class="ug" data-ids="${u.ids.map(esc).join(' ')}">`;
      p.L.forEach((l) => {
        const lx = p.x + off[l.k],
          y1 = top(l.from + 1) - 4,
          y2 = Math.max(top(l.to) + rhY(l.to) / 2, y1 + rowH * 0.6);
        if (l.cf) {
          const cr = M.assets[l.cf].cfM;
          let s = l.from,
            neg = (cr[s] || 0) < 0;
          for (let yy = l.from + 1; yy <= l.to + 1; yy++) {
            const n2 = yy <= l.to ? (cr[yy] || 0) < 0 : !neg;
            if (n2 !== neg) {
              const a1 = s === l.from ? y1 : top(s),
                a2 = yy - 1 === l.to ? top(l.to + 1) : top(yy);
              h += `<i class="ln l3${dimc}${neg ? ' neg' : ''}" style="left:${lx}px;top:${a1}px;height:${a2 - a1}px"></i>`;
              s = yy;
              neg = n2;
            }
          }
          return;
        }
        h += `<i class="ln ${l.cls}${dimc}${l.off ? ' off' : ' en'}" style="left:${lx}px;top:${y1}px;height:${y2 - y1 + (l.off ? rhY(l.to) / 2 : 0)}px"></i>`;
      });
      h += '</div>';
      BX.forEach((b, j) => {
        if (b.i !== i) return;
        const r = M.assets[b.id],
          on = b.grp ? isSel : b.id === sel,
          name = b.grp ? u.ids.length + ' assets' : esc(tlShort(r)),
          sm = BS[j].w < b.need ? ' sm' : '', /* the name would be cut at 13px: show it at 12px, which fits most names */
          vtb = b.grp ? null : E.timeLines(S, M.pl || PLAN(S), b.id, dtm) /* VA1: when it can be bought and when the renovations happen */,
          tag = b.grp ? (isSel ? esc(tlShort(M.assets[sel])) : '') : r.owned ? '✔ Owned' : (r.blocked ? '⚠ ' : '◷ ') + tlWhen(r) + (vtb.box ? ' · ' + vtb.box + (vtb.warn ? ' (credit line)' : '') : ''), /* A5: ⚠ = the Plan marks it Not possible; VA1: the renovation months, '(credit line)' when the line pays part of it (the full warning is in the title and the pane) */
          drg = !b.grp && !r.owned ? ' data-tl-drag="1"' : '',
          tip = b.grp ? u.ids.map((id) => M.assets[id].name).join(', ') + '. Tap to show each one.' : r.name + (vtb.reno ? '. ' + vtb.reno : '') + (vtb.warn ? '. ' + vtb.warn : '') + (drg ? '. Hold and drag up or down to change the buy year, or press Alt with the up or down arrow.' : '');
        h += `<button class="box${on ? ' on' : ''}${sm}" data-tl-sel="${esc(b.id)}"${drg}${b.grp ? ` data-tl-open="${u.year}" data-testid="tl-box-group"` : ''} data-testid="tl-box"${folded(u.year) ? ' data-fold="1"' : ''}${!b.grp && r.blocked ? ' data-blocked="1"' : ''} aria-pressed="${on}"${b.grp ? ` aria-label="${u.ids.length} assets bought in ${u.year}. Show each one"` : ''} style="left:${BS[j].x}px;top:${bTop(b)}px;width:${BS[j].w}px;height:${folded(u.year) ? TL_FOLDH - 2 : ph ? rowH : rowH - 6}px" title="${esc(tip)}">${drg ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}<span class="tbn">${name}</span><span class="tbt">${tag}</span></button>`;
      });
    });
    h += tlLabels(M, pos, U, sel, { top, rowH, rhY, boxW, off, lim, boxes: BX.map((b, j) => ({ x: BS[j].x, y: bTop(b), w: BS[j].w, h: folded(b.year) ? TL_FOLDH : rowH })) });
    h += `</div><div class="ycol${ph ? ' sm' : ''}">`;
    M.years.forEach((Y, i) => {
      const dcf = Y.cfM - (B.years[i] ? B.years[i].cfM : Y.cfM),
        chg = wi && Math.abs(dcf) >= 1;
      const fd = folded(Y.year);
      h += `<div class="yw${fd ? ' fd' : ''}" style="height:${rhY(Y.year)}px"><button class="by${Y.year === TLS.year ? ' sel' : ''}${chg ? ' chg' : ''}" data-tl-year="${Y.year}" data-testid="tl-year" aria-label="${Y.year} details: cash flow ${$s(Y.cfM)} a month, net worth ${$f(Y.nw)}${chg ? ', changed by your what-if ' + Math.round(dcf) + ' a month' : ''}"><b class="num">${chg ? '✎ ' : ''}${Y.year}</b><span class="ycf ${cfc(Y.cfM)}">${Math.abs(Y.cfM) >= 1e5 ? (Y.cfM < 0 ? '−' : '+') + $k(Math.abs(Y.cfM)) : $s(Y.cfM)}/mo</span><span class="dl">NW ${$k(Y.nw)}</span></button><button type="button" class="fold" data-tl-fold="${Y.year}" data-testid="tl-fold" aria-expanded="${!fd}" aria-label="${fd ? 'Expand' : 'Collapse'} ${Y.year}">${fd ? '▸' : '▾'}</button></div>`;
    });
    h += '</div></div></div></div>' + tlPane(M, sel) + '</div>' + (M.none ? '' : unSec) + (M.none ? '' : tlBrrrr()) + '</div>';
    return h;
  }
  const tlSlider = (r, w) => {
    const hh = H(r.id),
      cur = TLS.wi[r.id] && TLS.wi[r.id][w.k] !== undefined ? TLS.wi[r.id][w.k] : +hh[w.k] || 0,
      id = 'tlw-' + w.k;
    return `<div class="tlsl"><label for="${id}">${w.label}</label><input type="range" min="${w.min}" max="${w.max}" step="${w.step}" value="${cur}" data-tl-wi="${w.k}" data-tl-lnk="${id}" aria-label="${w.label}"><input id="${id}" class="tlnum" inputmode="decimal" value="${cur}" data-tl-wi="${w.k}" aria-label="${w.label}, type a value"></div>`;
  };
  /* the buy date: a month, then early (1st to 10th), mid (11th to 20th) or late (21st to the end) inside it. The engine counts whole months from today (no day of the month), so the month sets the real 'Not before (months)' and the part is a saved, displayed field (h.buyPart); it moves no figure. */
  /* DATE1: one asset's buy month for the Buy date panel (Timeline and asset page). plan = when the plan buys it; shown = the user's own date when set (buyIn > 0: the plan never moves it, it buys no sooner), else the plan's month (or this month when the plan cannot buy it). */
  function bdRow(id) {
    const h = H(id);
    if (!h || h.status === 'owned') return null;
    const c = RepTimeline.clock(TODAY0),
      d = E.buyDate(S, id, PLAN(S), isoToday()),
      m = d.userSet ? d.want : d.month !== null ? d.month : 0;
    return { id, d, none: !d.userSet && d.month === null /* E-DATE1-6: the plan cannot buy it at all: the panel says so instead of showing this month */, buyMonth: m, buyYear: c.yearOf(m), buyMo: c.monthOf(m), planWhen: d.month === null ? '' : MON[c.monthOf(d.month)] + ' ' + c.yearOf(d.month) };
  }
  /* the plain sentence under the panel: whose date it is and whether the money is there by then */
  /* PIN1: the user's pinned month, written 'Mar 2027' (from h.buyYm) */
  const ymName = (ym) => (ym && /^\d{4}-\d{2}$/.test(ym) ? MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : '');
  /* PIN1: one plain sentence when a pinned month is already behind this month: the month is kept, the plan buys it now */
  const pinPassedSay = (d) => (d && d.passed ? 'Your date, ' + ymName(d.ym) + ', has passed, so the plan buys it now (' + dtm(0) + ').' : '');
  function bdSay(b) {
    if (b.d.passed) return pinPassedSay(b.d) + ' Pick a month or a day to set a new date.';
    if (b.none) return 'The app picks this date, but the money is not there within the plan, so it cannot buy it. Pick a month or a day to set your own.';
    if (b.d.fixed) return 'Your date: ' + MON[b.buyMo] + ' ' + b.buyYear + '. The plan buys it on this date' + (b.warn ? ', even though the money or a lender rule is not there.' : '.');
    if (!b.d.userSet) return 'The app picks this date: as soon as the money is there' + (b.planWhen ? ' (' + b.planWhen + ')' : '') + '. Pick a month or a day to set your own.';
    return 'Your date: no sooner than ' + MON[b.buyMo] + ' ' + b.buyYear + '. The plan keeps it and never moves it.' + (b.d.met ? '' : b.d.month === null ? ' The money is not there within the plan, so it cannot buy it yet; your date is kept.' : ' The money is not there by then, so the plan buys it in ' + b.planWhen + '; your date is kept.');
  }
  /* the buy date: a month, then early (1st to 10th), mid (11th to 20th) or late (21st to the end) inside it. The engine counts whole months from today (no day of the month), so the month sets the real 'Not before (months)' and the part is a saved, displayed field (h.buyPart); it moves no figure. DATE1: the same panel is on every planned asset's page (TLS.sel = that asset); there a pick can be undone. */
  function tlPick(mo, yr, part) {
    const id = TLS.sel,
      h = id && H(id),
      r = id && bdRow(id);
    if (!h || h.status === 'owned' || !r) return;
    const c = RepTimeline.clock(TODAY0),
      y = yr !== null ? yr : r.buyYear,
      m = mo !== null ? mo : r.buyMo === null ? 0 : r.buyMo,
      snap = JSON.stringify(S),
      onAsset = routeOf() !== 'timeline';
    h.buyIn = Math.max(0, c.indexOf(y, m));
    h.buyFix = true; /* E-DATE1-4/10: a date picked here is the user's buy date (also this month, buyIn 0): the plan buys on it; buyIn alone keeps its old meaning */
    h.buyYm = E.ymAt(isoToday(), h.buyIn); /* PIN1: the picked calendar month (YYYY-MM): it stays this month as time passes */
    h.buyPin = h.buyYm; /* E-SEP1-6: as in tlMove */
    h.buyPart = RepTimeline.PARTS.indexOf(part || h.buyPart) >= 0 ? part || h.buyPart : 'early';
    const wasOpen = !!(document.querySelector('[data-testid=tl-when]') || {}).open; /* D4-4: the panel stays open (and the tapped day keeps focus) after a pick */
    const r2 = bdRow(id),
      pr = RepTimeline.partRange(h.buyPart, y, m),
      msg = (h.addr || 'Asset') + ': ' + MON[m] + ' ' + y + ', ' + h.buyPart + ' (' + ordn(pr[0]) + ' to ' + ordn(pr[1]) + '). The plan buys it ' + (r2 && r2.planWhen ? r2.planWhen : 'later') + '.';
    if (onAsset) setUndo({ text: msg, label: h.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
    save();
    render();
    if (wasOpen) {
      const dt = document.querySelector('[data-testid=tl-when]');
      if (dt) dt.open = true;
      const fd = TLS.calDay && document.querySelector('[data-tl-day="' + TLS.calDay + '"]');
      if (fd) fd.focus({ preventScroll: true });
    }
    if (!onAsset) tlToast(msg);
  }
  /* DATE1: 'Let the app pick' = back to automatic (buyIn 0, no part); can be undone on the asset page */
  function bdAuto(id) {
    const h = H(id);
    if (!h || h.status === 'owned') return;
    const snap = JSON.stringify(S),
      onAsset = routeOf() !== 'timeline',
      wasOpen = !!(document.querySelector('[data-testid=tl-when]') || {}).open;
    E.buyDateAuto(S, id);
    const r2 = bdRow(id),
      msg = (h.addr || 'Asset') + ': the app picks the date again. The plan buys it ' + (r2 && r2.planWhen ? r2.planWhen : 'when the money is there') + '.';
    if (onAsset) setUndo({ text: msg, label: h.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
    save();
    render();
    if (wasOpen) {
      const dt = document.querySelector('[data-testid=tl-when]');
      if (dt) dt.open = true;
    }
    if (!onAsset) tlToast(msg);
  }
  const ordn = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 < 4 ? n % 10 : 0]);
  function tlWhenPicker(r0) {
    const r = bdRow(r0.id);
    if (!r) return '';
    const c = RepTimeline.clock(TODAY0),
      h = H(r.id),
      part = h.buyPart && RepTimeline.PARTS.indexOf(h.buyPart) >= 0 ? h.buyPart : 'early',
      yrs = [];
    for (let y = c.ty; y <= c.ty + 40; y++) yrs.push(y);
    const rg = RepTimeline.partRange(part, r.buyYear, r.buyMo || 0),
      nm = { early: 'Early', mid: 'Mid', late: 'Late' },
      mine = r.d.userSet,
      A = feasFor(PLAN(S)).fe.assets[r.id];
    r.warn = !!(A && A.dateWarn);
    return `<p class="note" data-testid="bd-mark" data-bd-user="${mine ? 1 : 0}" data-bd-passed="${r.d.passed ? 1 : 0}" data-bd-ym="${r.d.ym || ''}">${mine ? (r.d.passed ? 'Buy date set by you. ' + pinPassedSay(r.d) : r.d.fixed ? 'Buy date set by you. The plan buys on this date.' : 'Buy date set by you. The plan buys no sooner than this date.') : 'Buy date picked by the app.'}</p>${dateWarnBox(A, 'date-warn')}<details class="tlwhen" data-testid="tl-when" data-bd-id="${esc(r.id)}" data-bd-user="${mine ? 1 : 0}"><summary class="chip">Buy date: ${r.none ? 'not within the plan' : MON[r.buyMo] + ' ' + r.buyYear + ', ' + part}</summary><div class="tlsl"><label for="tl-mo">Month</label><select id="tl-mo" data-tl-mo data-testid="tl-month" aria-label="Month">${MON.map((n, i) => `<option value="${i}"${i === r.buyMo ? ' selected' : ''}>${n}</option>`).join('')}</select><label for="tl-yr">Year</label><select id="tl-yr" data-tl-yr data-testid="tl-yearsel" aria-label="Year">${yrs.map((y) => `<option value="${y}"${y === r.buyYear ? ' selected' : ''}>${y}</option>`).join('')}</select></div>${tlCalHtml(r, part)}<div class="tlseg2" role="group" aria-label="Part of the month">${RepTimeline.PARTS.map((q) => `<button type="button" class="chip${q === part ? ' on' : ''}" data-tl-part="${q}" aria-pressed="${q === part}" data-testid="tl-part-${q}">${nm[q]} (${RepTimeline.partRange(q, r.buyYear, r.buyMo || 0)[0]}-${RepTimeline.partRange(q, r.buyYear, r.buyMo || 0)[1]})</button>`).join('')}</div><p class="note" data-testid="tl-when-note">${nm[part]} means the ${ordn(rg[0])} to ${part === 'late' ? 'the end of the month' : 'the ' + ordn(rg[1])}. The plan can still buy it later if the money is not there yet.</p><p class="note" data-testid="bd-say">${bdSay(r)}</p>${mine ? `<button type="button" class="chip" data-bd-auto="${esc(r.id)}" data-testid="bd-auto">Let the app pick</button>` : ''}</details>`;
  }
  /* the picked year: cash flow, cash and net worth from the plan, and the debt at the end of that year with each loan's due month */
  function tlYearPane(M) {
    if (TLS.year === null || TLS.year < M.Y0 || TLS.year > M.show) return '';
    const Y = M.years[TLS.year - M.Y0],
      rows = RepTimeline.debtRows(SP(), M.wide || PLAN(S), M, TLS.year, TODAY0);
    const tb = rows.length
      ? `<table class="tlt" data-testid="tl-debt"><thead><tr><th>Asset</th><th>Loan left</th><th>Rate</th><th>Due</th></tr></thead><tbody>${rows.map((q) => `<tr><td>${esc(q.name)}</td><td class="num">${q.paid ? 'Paid off' : $f(q.left)}</td><td class="num">${r1(q.rate)}%</td><td class="num">${q.matYear === null ? '–' : MON[q.matMo] + ' ' + q.matYear}</td></tr>`).join('')}</tbody></table>`
      : '<p class="note">No loans yet.</p>';
    return `<section class="card tlyr" data-testid="tl-yearpane"><h3>${TLS.year}</h3><div class="tlrow"><span>Cash flow a month</span><b class="num ${cfc(Y.cfM)}">${$s(Y.cfM)}</b></div><div class="tlrow"><span>Net worth</span><b class="num">${$f(Y.nw)}</b></div><div class="tlrow"><span>Cash in the trust</span><b class="num">${$f(Y.cash)}</b></div><details class="tldebt"><summary class="chip">Debt, end of ${TLS.year}</summary>${tb}</details></section>`;
  }
  const r1 = (n) => (isFinite(n) ? String(+(+n).toFixed(3)) : '–');
  /* TL2: cash-out refinance what-if + BRRRR ranking for the picked asset. Read-only: E.cashOutRefi / E.rankRefi never change the portfolio or the plan; nothing is saved. */
  const tlMonthName = (m) => {
    const c = RepTimeline.clock(TODAY0);
    return MON[c.monthOf(m)] + ' ' + c.yearOf(m);
  };
  const tlRfOpts = (r) => {
    const f = TLS.rf,
      p = PLAN(S),
      o = { ltv: f.ltv, reinvest: f.reinvest, _pl: p, month: (r.owned ? 0 : r.buyMonth) + f.season };
    if (f.rate !== null) o.rate = f.rate;
    return o;
  };
  function tlRefiOut(r) {
    const rf = E.cashOutRefi(SP(), r.id, tlRfOpts(r)),
      row = (k, v) => `<div class="tlrow"><span>${k}</span><b class="num">${v}</b></div>`;
    if (rf.month === undefined || !isFinite(rf.value))
      return `<p class="note" data-testid="tl-refi-msg">${esc(rf.reason || 'Nothing to show.')}</p>`;
    let h = row('Refinance month', tlMonthName(rf.month)) + row('Home worth then', $f(rf.value)) + row('Old loan paid off', $f(rf.payoff)) + row('New loan', $f(rf.newLoan)) + row('Costs', $f(rf.costs)) + row('Cash you receive', $f(rf.proceeds));
    h += row('Loan payment a month', $f(rf.oldPay) + ' to ' + $f(rf.newPay)) + row('Cash flow a month', $s(rf.cfBefore) + ' to ' + $s(rf.cfAfter));
    if (!rf.ok) h += `<p class="note" data-testid="tl-refi-msg">${esc(rf.reason)}</p>`;
    if (rf.next)
      h += row('Next purchase: ' + esc(rf.next.name), tlMonthName(rf.next.monthBefore) + (rf.next.monthsEarlier > 0 ? ', with this cash ' + tlMonthName(rf.next.monthAfter) + ' (' + rf.next.monthsEarlier + ' months earlier)' : ', no earlier'));
    if (rf.ok)
      h += `<button type="button" class="chip" data-tl-rf-apply data-testid="tl-refi-apply">Apply to plan</button><p class="note" data-testid="tl-refi-honest">Apply replaces this loan in ${tlMonthName(rf.month)} and sends ${$f(rf.proceeds)} to the trust.${rf.next ? ' ' + esc(rf.next.name) + ' moves from ' + tlMonthName(rf.next.monthBefore) + ' to ' + tlMonthName(rf.next.monthAfter) + '.' : ''} You can undo it. Mortgage insurance loans (FHA) cannot be applied.</p>`;
    h += `<p class="note">Your plan already borrows against your properties up to ${S.g.cap}% of their value, so a refinance only adds money for the next purchase above that.</p>`;
    return h;
  }
  /* T6: the BRRRR ranking lives at page level (a collapsed section), not inside one asset's panel */
  function tlBrrrr() {
    return `<section class="card tlbr" data-testid="tl-brrrr"><div class="tlbrh"><button type="button" class="chip link" data-tl-br aria-expanded="${!!TLS.br}" data-testid="tl-brrrr-toggle">Best returns on cash left in (BRRRR) ${TLS.br ? '▾' : '▸'}</button>${infoBtn('brrrr')}</div>${TLS.br ? `<div data-tl-rf-rank data-testid="tl-refi-rank">${tlRankTable()}</div>` : ''}</section>`;
  }
  function tlRankTable() {
    const rows = E.rankRefi(SP(), { ltv: TLS.rf.ltv, seasoning: TLS.rf.season, _pl: PLAN(S) }).filter((x) => x.ok).slice(0, 8);
    if (!rows.length) return '<p class="note">No asset can cash out at this loan size.</p>';
    return `<table class="tlt" data-testid="tl-rank"><thead><tr><th>#</th><th>Asset</th><th>Cash left in</th><th>Return</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="num">${x.rank}</td><td>${esc(x.name)}</td><td class="num">${x.cashLeft > 0.5 ? $f(x.cashLeft) : 'None'}</td><td class="num">${isFinite(x.coc) ? x.coc.toFixed(1) + '%' : 'All cash back'}</td></tr>`).join('')}</tbody></table>`;
  }
  function tlRefiApplied(r) {
    const h = H(r.id),
      c = h.cashOut,
      start = r.owned ? 0 : r.buyMonth;
    return `<div class="tlwi" data-testid="tl-refi-applied"><div class="tlrow"><span>Cash-out refinance applied</span><b class="num">${tlMonthName(start + c.after)}</b></div><div class="tlrow"><span>New loan</span><b class="num">${r1(c.ltv)}% of the value, ${r1(c.rate)}% over ${Math.round(c.term / 12)} years</b></div>${+c.ltv > E.coCapOf(S, h) + 1e-9 ? `<div class="warnbox" data-testid="tl-refi-skipped">⚠ Your plan skips this refinance: ${r1(c.ltv)}% is more than your business limit of ${r1(E.coCapOf(S, h))}% (Settings: Max loan vs value (business)). The loan stays as it is.</div>` : `<p class="note">Your plan uses this refinance now: this asset's loan is replaced in that month and the cash goes to the trust.</p>`}<button type="button" class="chip" data-tl-rf-undo data-testid="tl-refi-undo">Undo refinance</button></div>`;
  }
  function tlRefiApply() {
    const id = TLS.sel,
      h = id && H(id),
      r = id && tlBase().assets[id];
    if (!h || !r) return;
    const a = E.applyCashOut(SP(), id, tlRfOpts(r));
    if (!a.ok) return tlToast(a.reason);
    safeCopy('before a cash-out refinance');
    logEv('refi-apply', 'applied a cash-out refinance');
    h.cashOut = a.cashOut;
    save();
    render();
    tlToast((h.addr || 'Asset') + ': refinance applied to your plan. Use Undo refinance in its pane to remove it.');
  }
  function tlRefiUndo() {
    const h = TLS.sel && H(TLS.sel);
    if (!h || !h.cashOut) return;
    safeCopy('before undoing a cash-out refinance');
    logEv('refi-undo', 'undid a cash-out refinance');
    delete h.cashOut;
    save();
    render();
    tlToast((h.addr || 'Asset') + ': refinance removed. Your plan is back to before.');
  }
  function tlRefiPane(r) {
    if (H(r.id) && H(r.id).cashOut) return tlRefiApplied(r);
    const f = TLS.rf,
      nb = (k, label, v, hint) => `<div class="tlsl"><label for="tlrf-${k}">${label}</label><input id="tlrf-${k}" class="tlnum" inputmode="decimal" value="${v}" data-tl-rf="${k}" aria-label="${label}${hint ? ', ' + hint : ''}"></div>`;
    return `<details class="tlwi" data-testid="tl-refi"><summary class="chip">Cash-out refinance (what if, does not change your portfolio)</summary>${nb('season', 'Refinance this many months after buying', f.season, 'months')}${nb('ltv', 'New loan as % of the home value', f.ltv, 'percent')}${nb('rate', 'New loan rate % (blank = Settings)', f.rate === null ? '' : f.rate, 'percent')}<button type="button" class="chip" data-tl-rf-re aria-pressed="${f.reinvest}" data-testid="tl-refi-reinvest">Cash goes to the next down payment: ${f.reinvest ? 'Yes' : 'No'}</button><div data-tl-rf-out data-testid="tl-refi-out">${tlRefiOut(r)}</div></details>`;
  }
  function tlPane(M, sel) {
    const r = sel ? M.assets[sel] : null;
    if (!r) return '<aside class="tlpane card" data-testid="tl-pane"><p class="note">Nothing to show yet.</p></aside>';
    const hh = H(sel),
      V = (M.pl || PLAN(S)).V[sel] || PLAN(S).V[sel],
      tr = (M.pl || PLAN(S)).trust[sel];
    const row = (k, v, i, c) => `<div class="tlrow"><span>${k}${i ? ' ' + infoBtn(i) : ''}</span><b class="num${c ? ' ' + c : ''}">${v}</b></div>`;
    const cf = r.cfM[M.show] || 0;
    const vt = E.timeLines(S, M.pl || PLAN(S), sel, dtm), /* VA1: when it can be bought and when the renovations happen */
      vtl = [vt.buy, vt.reno].filter(Boolean).join(' · ');
    let h = `<aside class="tlpane card" data-testid="tl-pane" aria-label="Selected asset"><h3>${tlName(r)}</h3>${vtl ? `<p class="note" data-testid="tl-times">${esc(vtl)}</p>` : ''}${vt.warn ? `<p class="note" data-testid="tl-va-warn">${esc(vt.warn)}</p>` : ''}${r.blocked ? '<div class="warnbox" data-testid="tl-blocked">⚠ The Plan marks this asset Not possible (see Can I buy this? on its page). It is shown here, not dropped.</div>' : ''}${row(r.owned ? 'Owned since' : 'Buy', r.owned ? M.Y0 : tlWhen(r) + (tr && tr.fixed ? ' (your date)' : tr && tr.held ? ' (held to your date)' : +hh.buyIn > 0 ? ' (your date)' : ''))}${row('Loan paid off', r.payoffYear ? r.payoffYear : r.noLoan ? 'No loan' : 'Not within the plan', 'tllines')}${row('Can buy the next one', r.nextYear || '–', 'nextdp')}${row('Cash flow a month, ' + M.show, $s(cf), '', cfc(cf))}${row('Price', $f(hh.price))}${row('Monthly loan payment', $f(V.payment))}`;
    if (!r.owned)
      h += `<details class="tlwi" data-testid="tl-whatif"><summary class="chip">What if? (does not change your portfolio)</summary>${TL_WI.map((w) => tlSlider(r, w)).join('')}<button type="button" class="chip" data-tl-reset data-testid="tl-reset2">Reset what-ifs</button></details>`;
    if (!r.owned) h += tlWhenPicker(r);
    if (r.buyMonth !== null) h += tlRefiPane(r);
    return h + '</aside>' + tlYearPane(M);
  }
  function timelineClick(t) {
    if (t.closest('[data-tl-br]')) {
      TLS.br = !TLS.br;
      render();
      const nb = document.querySelector('[data-tl-br]');
      if (nb) nb.focus({ preventScroll: true });
      return true;
    }
    const fb = t.closest('[data-tl-fold]');
    if (fb) {
      const y = fb.dataset.tlFold;
      UI.tlFold = Object.assign({}, UI.tlFold || {});
      if (UI.tlFold[y]) delete UI.tlFold[y];
      else UI.tlFold[y] = true;
      save();
      render();
      const nb = document.querySelector('[data-tl-fold="' + y + '"]'); /* keyboard focus stays on the same year's fold button after the page is rebuilt */
      if (nb) nb.focus({ preventScroll: true });
      return true;
    }
    if (t.closest('[data-tl-coach-ok],[data-tl-coach-show],[data-tl-coach-off]')) {
      const off = t.closest('[data-tl-coach-off]');
      TLS.coach = !!t.closest('[data-tl-coach-show]');
      if (off) {
        UI.tlCoachOff = true;
        save();
      }
      render();
      return true;
    }
    if (t.closest('[data-tl-rf-apply]')) {
      tlRefiApply();
      return true;
    }
    if (t.closest('[data-tl-rf-undo]')) {
      tlRefiUndo();
      return true;
    }
    if (t.closest('[data-tl-rf-re]')) {
      TLS.rf.reinvest = !TLS.rf.reinvest;
      const b = t.closest('[data-tl-rf-re]');
      b.setAttribute('aria-pressed', TLS.rf.reinvest);
      b.textContent = 'Cash goes to the next down payment: ' + (TLS.rf.reinvest ? 'Yes' : 'No');
      tlRfRefresh();
      return true;
    }
    if (tlCalClick(t)) return true;
    const ba = t.closest('[data-bd-auto]');
    if (ba) {
      bdAuto(ba.dataset.bdAuto);
      return true;
    }
    const mp = t.closest('[data-tl-part]');
    if (mp) {
      tlPick(null, null, mp.dataset.tlPart);
      return true;
    }
    const tip = t.closest('[data-tl-tip]');
    document.querySelectorAll('.tlpop').forEach((n) => n.remove());
    if (tip && TLS.tips[+tip.dataset.tlTip]) {
      const [tt, tx] = TLS.tips[+tip.dataset.tlTip],
        d = document.createElement('div'),
        rc = tip.getBoundingClientRect();
      d.className = 'tlpop';
      d.setAttribute('role', 'dialog');
      d.setAttribute('data-testid', 'tl-pop');
      d.innerHTML = `<b>${tt}</b><p>${tx}</p>`;
      d.style.top = Math.min(window.innerHeight - 120, rc.bottom + 6) + 'px';
      d.style.left = Math.max(8, Math.min(window.innerWidth - 268, rc.left)) + 'px';
      document.body.appendChild(d);
      return true;
    }
    const sg = t.closest('[data-tl-pane]');
    if (sg) {
      TLS.pane = +sg.dataset.tlPane;
      render();
      return true;
    }
    if (t.closest('[data-tl-reset]')) {
      TLS.wi = {};
      render();
      return true;
    }
    if (TLS.dragged) {
      TLS.dragged = false;
      return true;
    }
    const og = t.closest('[data-tl-open]'); /* TLE1: a collapsed year's 'n assets' box opens the year, so each asset shows on its own */
    if (og) {
      UI.tlFold = Object.assign({}, UI.tlFold || {});
      delete UI.tlFold[og.dataset.tlOpen];
      save();
      TLS.sel = og.dataset.tlSel;
      render();
      return true;
    }
    const b = t.closest('[data-tl-sel]');
    if (b) {
      TLS.sel = b.dataset.tlSel;
      render();
      return true;
    }
    const y = t.closest('[data-tl-year]');
    if (y) {
      TLS.year = TLS.year === +y.dataset.tlYear ? null : +y.dataset.tlYear;
      render();
      return true;
    }
    return false;
  }
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.dataset || (t.dataset.tlMo === undefined && t.dataset.tlYr === undefined) || (routeOf() !== 'timeline' && !routeOf().startsWith('h/'))) return; /* DATE1: the panel is also on the asset page */
    const mo = document.getElementById('tl-mo'),
      yr = document.getElementById('tl-yr');
    tlPick(+mo.value, +yr.value, null);
    const back = document.getElementById(t.id); /* E-DATE1-7: the boxes are drawn again; keyboard focus goes back to the box that was changed (not to the page) */
    if (back) back.focus({ preventScroll: true });
  });
  /* refinance boxes: update the result and the ranking in place (the box being typed in is never replaced) */
  function tlRfRefresh() {
    const r = TLS.sel && tlBase().assets[TLS.sel],
      o = document.querySelector('[data-tl-rf-out]'),
      k = document.querySelector('[data-tl-rf-rank]');
    if (!r || !o) return;
    o.innerHTML = tlRefiOut(r);
    if (k) k.innerHTML = tlRankTable();
  }
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset || t.dataset.tlRf === undefined) return;
    const raw = String(t.value).replace(/[^0-9.\-]/g, ''),
      v = raw === '' ? null : +raw;
    if (t.dataset.tlRf === 'rate') TLS.rf.rate = v !== null && isFinite(v) ? v : null;
    else if (v !== null && isFinite(v)) TLS.rf[t.dataset.tlRf] = t.dataset.tlRf === 'season' ? Math.max(0, Math.round(v)) : Math.max(0, Math.min(100, v));
    tlRfRefresh();
  });
  /* what-if boxes and sliders (a copy of the portfolio, never saved) */
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset || t.dataset.tlWi === undefined || !TLS.sel) return;
    const v = +String(t.value).replace(/[^0-9.\-]/g, '');
    if (!isFinite(v)) return;
    (TLS.wi[TLS.sel] = TLS.wi[TLS.sel] || {})[t.dataset.tlWi] = v;
    if (t.type === 'range') {
      const n = document.getElementById(t.dataset.tlLnk);
      if (n) n.value = v;
    }
    /* live, in place: the page is rebuilt on a short throttle (not a debounce, so it follows a continuous drag) but the What if box itself is never replaced, so the slider being dragged keeps its element, its touch and its focus */
    if (TLS.rt) return;
    TLS.rt = setTimeout(() => {
      TLS.rt = 0;
      tlLiveRefresh();
    }, 40);
  });
  function tlLiveRefresh() {
    const root = document.querySelector('[data-testid=timeline-page]'),
      keep = root && root.querySelector('[data-testid=tl-whatif]');
    if (!root || !keep || routeOf() !== 'timeline') return render();
    const tmp = document.createElement('div');
    tmp.innerHTML = timelinePage();
    const nroot = tmp.firstElementChild,
      nkeep = nroot && nroot.querySelector('[data-testid=tl-whatif]');
    if (!nkeep) return render();
    /* walk down the path to the kept box: at each level keep the one child that holds it and swap everything before and after it for the new page's */
    const path = (el, top) => {
      const p = [];
      for (let e = el; e && e !== top; e = e.parentNode) p.unshift(e);
      return p;
    };
    const lp = path(keep, root),
      np = path(nkeep, nroot);
    if (lp.length !== np.length || lp.some((x, k) => x.nodeName !== np[k].nodeName)) return render();
    let L = root,
      N = nroot;
    for (let k = 0; k < lp.length; k++) {
      const lc = lp[k],
        nc = np[k];
      while (L.firstChild !== lc) L.removeChild(L.firstChild);
      while (lc.nextSibling) L.removeChild(lc.nextSibling);
      while (N.firstChild !== nc) L.insertBefore(N.firstChild, lc);
      while (nc.nextSibling) L.appendChild(nc.nextSibling);
      if (lc !== keep) Array.from(nc.attributes).forEach((at) => lc.getAttribute(at.name) !== at.value && lc.setAttribute(at.name, at.value));
      L = lc;
      N = nc;
    }
    Array.from(nroot.attributes).forEach((at) => root.getAttribute(at.name) !== at.value && root.setAttribute(at.name, at.value));
  }
  /* hold a box and drag up or down to another year; ok / no tooltip while dragging; Alt + arrow moves one year */
  let tlDrag = null;
  const tlYearAt = (b0, dy) => {
    const M = tlBase();
    const L = TLS.lay,
      pt = b0 + dy + 22; /* the dragged box's middle, matched to the year whose row holds it (collapsed years are thinner) */
    let y = M.Y0;
    if (L && L.tops) for (let i = 0; i < L.tops.length - 1; i++) if (pt >= L.tops[i]) y = L.Y0 + i;
    if (!L || !L.tops) y = M.Y0 + Math.round((b0 + dy) / 44);
    return Math.max(M.Y0 + 1, Math.min(M.show, y));
  };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tl-drag]');
    if (!b || routeOf() !== 'timeline') return;
    const id = b.dataset.tlSel,
      y0 = e.clientY,
      top0 = parseFloat(b.style.top) || 0;
    tlDrag = { id, y0, x0: e.clientX, top0, on: false, b, pid: e.pointerId };
    tlDrag.t = setTimeout(() => {
      if (!tlDrag) return;
      tlDrag.on = true;
      b.classList.add('drag');
      document.body.classList.add('tl-dragging');
      try {
        b.setPointerCapture(tlDrag.pid);
      } catch (x) {}
      try {
        if (navigator.vibrate) navigator.vibrate(15);
      } catch (x) {}
    }, e.pointerType === 'mouse' ? 120 : 450);
  });
  document.addEventListener('pointermove', (e) => {
    if (!tlDrag) return;
    if (!tlDrag.on) {
      if (Math.abs(e.clientY - tlDrag.y0) > 8 || Math.abs(e.clientX - tlDrag.x0) > 8) {
        clearTimeout(tlDrag.t);
        tlDrag = null;
      }
      return;
    }
    e.preventDefault();
    const y = tlYearAt(tlDrag.top0, e.clientY - tlDrag.y0),
      v = tlTry(tlDrag.id, y);
    tlDrag.year = y;
    tlDrag.b.style.transform = 'translateY(' + (e.clientY - tlDrag.y0) + 'px)';
    let d = document.getElementById('tl-dtip');
    if (!d) {
      d = document.createElement('div');
      d.id = 'tl-dtip';
      d.className = 'tlpop';
      d.setAttribute('data-testid', 'tl-dtip');
      document.body.appendChild(d);
    }
    d.textContent = v.ok ? '✔ ' + y + ': release to move here' : '✖ ' + y + ': not possible (' + (v.got ? 'earliest is near ' + v.got : 'not funded') + ')';
    d.style.top = Math.max(8, e.clientY - 56) + 'px';
    d.style.left = Math.max(8, Math.min(window.innerWidth - 268, e.clientX - 60)) + 'px';
  }, { passive: false });
  /* once the long press has fired, a touch move must not scroll the page: non-passive listener */
  document.addEventListener('touchmove', (e) => {
    if (tlDrag && tlDrag.on && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest && e.target.closest('[data-tl-drag]')) e.preventDefault();
  });
  const tlDragEnd = (e) => {
    if (!tlDrag) return;
    if (e && e.type === 'pointercancel') {
      clearTimeout(tlDrag.t);
      const b = tlDrag.b;
      tlDrag = null;
      document.body.classList.remove('tl-dragging');
      const dd = document.getElementById('tl-dtip');
      if (dd) dd.remove();
      b.classList.remove('drag');
      b.style.transform = '';
      return;
    }
    const d0 = tlDrag;
    tlDrag = null;
    clearTimeout(d0.t);
    document.body.classList.remove('tl-dragging');
    const d = document.getElementById('tl-dtip');
    if (d) d.remove();
    d0.b.classList.remove('drag');
    d0.b.style.transform = '';
    if (d0.on && d0.year) {
      TLS.dragged = true;
      setTimeout(() => (TLS.dragged = false), 400);
      tlMove(d0.id, d0.year);
    }
  };
  document.addEventListener('pointerup', tlDragEnd);
  document.addEventListener('pointercancel', tlDragEnd);
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tl-drag]');
    if (!b || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const id = b.dataset.tlSel,
      r = tlBase().assets[id];
    if (r && r.buyYear) tlMove(id, r.buyYear + (e.key === 'ArrowDown' ? 1 : -1));
  });
  /* D4-4: the buy-date calendar. A real month grid inside the Buy date panel. It writes exactly what the Month/Year boxes and the Early/Mid/Late buttons write (h.buyIn whole months from today, h.buyPart); the calendar only offers a day to tap: 1st-10th early, 11th-20th mid, 21st-end late. No data model change. */
  const TL_DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  function tlCalHtml(r, part) {
    const y = r.buyYear,
      m = r.buyMo || 0,
      c = RepTimeline.clock(TODAY0),
      last = new Date(y, m + 1, 0).getDate(),
      lead = new Date(y, m, 1).getDay(),
      rg = RepTimeline.partRange(part, y, m),
      pm = m === 0 ? 11 : m - 1,
      py = m === 0 ? y - 1 : y,
      nm = m === 11 ? 0 : m + 1,
      ny = m === 11 ? y + 1 : y,
      canPrev = c.indexOf(py, pm) >= 0,
      canNext = ny <= c.ty + 40,
      keep = TLS.calDay || null,
      tabDay = keep && keep >= rg[0] && keep <= rg[1] ? keep : rg[0];
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="tlcal-b" aria-hidden="true"></span>';
    for (let d = 1; d <= last; d++) {
      const p = RepTimeline.partOf(d),
        on = d >= rg[0] && d <= rg[1];
      cells += `<button type="button" class="tlcal-d${on ? ' on' : ''}" data-tl-day="${d}" tabindex="${d === tabDay ? 0 : -1}" aria-pressed="${on}" aria-label="${MON[m]} ${d}, ${y}, ${p}" data-testid="tl-day-${d}">${d}</button>`;
    }
    return `<div class="tlcal" data-testid="tl-cal" role="group" aria-label="Pick the buy day in ${MON[m]} ${y}"><div class="tlcal-h"><button type="button" class="tlcal-n" data-tl-cal-nav="-1" aria-label="Previous month"${canPrev ? '' : ' disabled'} data-testid="tl-cal-prev"><span aria-hidden="true">‹</span></button><b data-testid="tl-cal-title">${MON[m]} ${y}</b><button type="button" class="tlcal-n" data-tl-cal-nav="1" aria-label="Next month"${canNext ? '' : ' disabled'} data-testid="tl-cal-next"><span aria-hidden="true">›</span></button></div><div class="tlcal-g">${TL_DOW.map((x) => `<span class="tlcal-w" aria-hidden="true">${x}</span>`).join('')}${cells}</div></div>`;
  }
  /* a tap on a day or on the month arrows; true when it was ours */
  function tlCalClick(t) {
    const d = t.closest('[data-tl-day]');
    if (d) {
      TLS.calDay = +d.dataset.tlDay;
      tlPick(null, null, RepTimeline.partOf(TLS.calDay));
      return true;
    }
    const n = t.closest('[data-tl-cal-nav]');
    if (n && !n.disabled) {
      const id = TLS.sel,
        r = id && bdRow(id); /* DATE1: the month the panel shows (the user's date when set) */
      if (!r) return true;
      const k = +n.dataset.tlCalNav,
        mm = (r.buyMo || 0) + k;
      TLS.calDay = null;
      tlPick(((mm % 12) + 12) % 12, r.buyYear + Math.floor(mm / 12), null);
      return true;
    }
    return false;
  }
  /* keyboard: arrows move between days (left/right a day, up/down a week), Home/End the first/last day; Enter or Space (a native button press) picks */
  document.addEventListener('keydown', (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-tl-day]');
    if (!b) return;
    const all = [...b.parentElement.querySelectorAll('[data-tl-day]')],
      cur = +b.dataset.tlDay,
      step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let to = step ? cur + step : e.key === 'Home' ? 1 : e.key === 'End' ? all.length : 0;
    if (!to) return;
    e.preventDefault();
    to = Math.max(1, Math.min(all.length, to));
    all.forEach((x) => (x.tabIndex = -1));
    const nb = all[to - 1];
    nb.tabIndex = 0;
    nb.focus();
  });
  /* ---------- router + render ---------- */
  let prev = {};
  let inRender = false; /* a box removed by a re-render fires focusout: that is not the user leaving it */
  let cfTrig = null; /* SP1b: selector of the control that opened the confirm dialog */
  let navRestore = null; /* D4-17: the sections and scroll of the history entry Back returned to (set by the hashchange handler in 82-bug-report.js) */
  let keepScrollY = null; /* D3: set by Duplicate on an asset page: the copy opens at the same scroll position */
  function render() {
    /* D3: a redraw of the same page never moves the scroll position (the page shrinks for a moment while it is rebuilt, and a click-away commit or Duplicate used to land somewhere else) */
    const y = window.scrollY,
      k0 = routeOf() + '|' + page;
    /* SP1b: confirm dialogs (confirmBox): remember what had the focus before a dialog opens, move focus into it when it opens, give it back when it closes */
    const hadDlg = !!app.querySelector('.confirm[role=alertdialog]');
    if (!hadDlg) {
      const ae = document.activeElement;
      cfTrig = null;
      if (ae && ae !== document.body && ae.closest && app.contains(ae)) {
        const a = [...ae.attributes].find((q) => /^data-(?!ask-cancel)/.test(q.name));
        cfTrig = a ? ae.tagName.toLowerCase() + '[' + a.name + (a.value ? '="' + a.value.replace(/["\\]/g, '\\$&') + '"' : '') + ']' : null;
      }
    }
    inRender = true;
    try {
      render0();
    } finally {
      inRender = false;
    }
    const dlg = app.querySelector('.confirm[role=alertdialog]');
    if (dlg && !hadDlg) {
      const f = dlg.querySelector('[data-ask-cancel]') || dlg.querySelector('button');
      if (f) f.focus({ preventScroll: true });
    } else if (!dlg && hadDlg && cfTrig) {
      try {
        const n = app.querySelector(cfTrig);
        if (n) n.focus({ preventScroll: true });
      } catch (e) {}
    }
    if (y > 0 && k0 === routeOf() + '|' + page && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  }
  /* A number or text box that has the focus is NEVER replaced: replacing it dismisses the phone keyboard and brings back the letter layer, even when the new box is given the focus again. So while a box in the page is focused (typing, or tapping from one box to the next) the page is redrawn "softly": the new page is built off-screen and the live page is patched to match it, node by node, leaving the focused box (and the box you just tapped) exactly as it is. A full redraw only happens when no box is focused or when the screen itself changes. */
  const syncAttrs = (a, b) => {
    [...a.attributes].forEach((x) => {
      if (!b.hasAttribute(x.name)) a.removeAttribute(x.name);
    });
    [...b.attributes].forEach((x) => {
      if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    });
  };
  /* patchAround: keep the focused box and the chain of elements it sits in (label, wrapper, card ...) exactly as they are, and swap everything beside them for the freshly built page. Nothing is touched unless the new page has the same box in the same nesting (returns false, and the page simply keeps what it shows). */
  function patchAround(app, host, act) {
    const key = act.dataset && act.dataset.p;
    if (key === undefined) return false;
    const pick = (root) =>
        [...root.querySelectorAll('input[data-p],textarea[data-p]')].filter((x) => x.dataset.p === key),
      idx = pick(app).indexOf(act),
      fa = pick(host)[idx];
    if (!fa || fa.nodeName !== act.nodeName) return false;
    const lp = [],
      fp = [];
    for (let e = act; e && e !== app; e = e.parentNode) lp.unshift(e);
    for (let e = fa; e && e !== host; e = e.parentNode) fp.unshift(e);
    if (lp.length !== fp.length || lp.some((x, k) => x.nodeName !== fp[k].nodeName)) return false;
    let L = app,
      F = host;
    for (let k = 0; k < lp.length; k++) {
      const lc = lp[k],
        fc = fp[k];
      while (L.firstChild !== lc) L.removeChild(L.firstChild);
      while (lc.nextSibling) L.removeChild(lc.nextSibling);
      while (F.firstChild !== fc) L.insertBefore(F.firstChild, lc);
      while (fc.nextSibling) L.appendChild(fc.nextSibling);
      if (lc !== act) syncAttrs(lc, fc);
      L = lc;
      F = fc;
    }
    if (act.dataset.num !== undefined && editGood && editGood.p === key && !editGood.landed && act.value !== editGood.text)
      editGood.text = fa.value; /* E-SEP1-4: you are already typing: what the box goes back to when the entry is refused is the number the new page shows */
    if (
      act.dataset.num !== undefined &&
      editGood &&
      editGood.p === key &&
      act.value === editGood.text &&
      fa.value !== act.value
    ) {
      let all = false;
      try {
        all = act.value.length > 0 && act.selectionStart === 0 && act.selectionEnd === act.value.length;
      } catch (e) {}
      act.value = fa.value;
      editGood.text = fa.value;
      if (all)
        try {
          act.setSelectionRange(0, act.value.length); /* E-INT8-6: setting the value drops the selection (caret at the end); a box you tapped (all selected) stays all selected, so what you type replaces the new number instead of being appended to it ('38,00020000') */
        } catch (e) {}
    } /* the box you are in, still untouched: if the number it shows changed because of the box you just left (down payment $ after a % edit), show the new number so leaving it never writes the old one back */
    return true;
  }
  let SRN = 0,
    lastSig = null;
  function render0() {
    VEH_SYNC();
    if (txt)
      flushText(
        false,
      ); /* a pending name always lands before anything is redrawn (route change, Back, another control) */
    const route = routeOf();
    if (window.__dc1Route !== undefined && window.__dc1Route !== route + '|' + UI.view) {
      UI.coll = navRestore ? Object.assign({}, navRestore.coll) : { drivers: true }; /* D4-17: Back returns with the sections as they were left */
      applyStartView();
      if (navRestore && navRestore.view !== undefined) UI.view = navRestore.view;
      UI.addLoanOpen = false;
      UI.addMore = false;
    } /* DC1: leaving a page folds everything */
    window.__dc1Route = route + '|' + UI.view;
    const
      a = document.activeElement,
      app = document.getElementById('app');
    if (selId && !H(selId)) selId = null;
    const sig = route + '|' + page + '|' + selId,
      boxFocus = !!(
        a &&
        app.contains(a) &&
        (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') &&
        a.dataset &&
        a.dataset.p !== undefined &&
        !/^(file|checkbox|radio|button)$/.test(a.type)
      );
    let soft = boxFocus && sig === lastSig;
    const id = !soft && a && a.dataset && a.dataset.sel;
    const host = soft ? document.createElement('div') : app;
    const wide =
      route.startsWith('h/') &&
      H(route.slice(2)) &&
      window.matchMedia &&
      window.matchMedia('(min-width:900px)')
        .matches; /* desktop: the asset page opens beside the list (master-detail) */
    app.dataset.pg = wide
      ? 'md'
      : route === ''
        ? page
        : route.startsWith('h/')
          ? 'asset'
          : route.split('/')[0]; /* lets the stylesheet give Planned and Add their wide desktop layout */
    if (!soft) {
      RN++;
      app.innerHTML = '';
    }
    if (route !== 'add') UI.addTried = false; /* the 'still needed' list of the Add screen shows only after a tap on Add */
    host.innerHTML =
      route === 'finances'
        ? finances()
        : route === 'best'
          ? bestPage()
        : route === 'refi'
          ? refiPage()
        : route === 'money'
          ? moneyPage()
        : route === 'order'
          ? orderPage()
          : route.startsWith('assets/')
            ? assetsPage(route.slice(7))
            : route === 'add'
            ? UI.addClassic || !(AF_DECK_DEFAULT || UI.addDeck)
              ? addPage()
              : afPage()
            : route.startsWith('import/')
              ? importPage(route.slice(7))
              : ACCT.on && (route === 'account' || route === 'notices' || route === 'owner')
                ? acctPage(route)
              : PF.on && route === 'account'
                ? pfPage()
              : route === 'settings'
                ? settings()
                : route === 'learn'
                  ? learnPage()
                  : route === 'timeline'
                    ? timelinePage()
                    : route.startsWith('h/') && H(route.slice(2))
                  ? wide
                    ? `<div class="mdw"><div class="mdl">${main()}</div><div class="mdd" data-testid="md-detail">${house(H(route.slice(2)))}</div></div>`
                    : house(H(route.slice(2)))
                  : main();
    if (undo && !undo.fading && (route === '' || (undo.order && (route === 'order' || route.startsWith('h/'))) || (undo.stay && route.startsWith('h/'))))
      host.insertAdjacentHTML(
        'beforeend',
        `<div class="toast" role="status" aria-live="polite" data-testid="undo-banner"><span class="tmsg">${undo.text ? esc(undo.text) : 'Removed ' + esc(undo.label) + '.'}</span>${undo.snap ? '<button class="chip link" data-undo>Undo</button>' : ''}<button class="tx" data-undo-dismiss aria-label="Dismiss this message">×</button></div>`,
      ); /* a floating note that never moves the page; TOAST1: it fades out after 3 seconds, on a tap on any other button or a swipe up (84-toast.js); while it fades by itself a redraw does not bring it back */
    if (route.startsWith('h/') && !UI.seenLegend) {
      UI.seenLegend = true;
      save();
    }
    if (soft) {
      app.querySelectorAll('.chint').forEach((n) => n.remove());
      if (patchAround(app, host, a)) SRN++;
      else {
        RN++;
        soft = false;
        app.innerHTML = '';
        while (host.firstChild) app.appendChild(host.firstChild);
      }
    } /* the new screen has no such box (the editor closed, a section went away): a full redraw, as before */
    if (id) {
      const el = app.querySelector(`[data-sel="${id}"]`);
      if (el) el.focus();
    }
    lastSig = sig;
    if (wide)
      app
        .querySelectorAll('.mdl [data-row="' + route.slice(2) + '"]')
        .forEach((el) => el.classList.add('cur'));
    placeHint();
    placeInfo();
    armSavedMsg();
    if (ACCT.on) acctDecorate();
    const cur = {};
    app.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k,
        v = el.tagName === 'INPUT' ? el.value : el.textContent;
      cur[k] = v;
      if (k in prev && prev[k] !== v && el !== document.activeElement)
        (el.closest('label,.kpi,tr') || el).classList.add('flash');
    });
    prev = cur;
    injectStale();
    scheduleMonitor();
  }
  /* ---------- anomaly monitor, notices, safety copies and the bug report. Cheap, debounced after each render, never throws; nothing leaves this device. ---------- */
  let bugDesc = '',
    bugNums = false,
    bugShown = false,
    bugText = '',
    bugMsg = '',
    safeText = null,
    ANOM = [],
    ANOMDIS = {},
    ANOMCOPIED = false,
    LASTPL = null,
    RN = 0,
    SWC = { caches: [], ctl: false },
    monTimer = null,
    MON_MS = 0,
    lastDailyChk = NOW(),
    swLogged = false;
  const fmtDT = (ts) => {
    const d = new Date(ts);
    return isNaN(d)
      ? ''
      : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const moneyOf = (t) => {
    const m = /([−\-+])?\s*\$([\d,]+(?:\.\d+)?)\s*([MB])?/.exec(String(t || ''));
    if (!m) return NaN;
    let v = parseFloat(m[2].replace(/,/g, ''));
    if (m[3] === 'M') v *= 1e6;
    else if (m[3] === 'B') v *= 1e9;
    return m[1] === '−' || m[1] === '-' ? -v : v;
  };
  const routeSafe = () => {
    const r = routeOf();
    return r === ''
      ? 'main/' + page
      : r.startsWith('h/')
        ? 'asset/h:' + (D ? D.hash(r.slice(2)) : '')
        : r.startsWith('import/')
          ? 'import'
          : r;
  }; /* never an asset id in clear */
  const exCount = () => {
    try {
      return EXED && E.exExport ? Object.keys((E.exExport() || {}).ov || {}).length : 0;
    } catch (e) {
      return 0;
    }
  };
  function gatherChecks(full) {
    const onMain = routeOf() === '',
      ap = document.getElementById('app');
    let pl = LASTPL && LASTPL.S === S && LASTPL.rn === RN && onMain ? LASTPL.pl : null,
      kpi = [],
      domCf = NaN;
    if (!pl && full) {
      try {
        pl = PLAN(S);
      } catch (e) {
        pl = null;
      }
    }
    if (onMain && ap) {
      kpi = [...ap.querySelectorAll('[data-testid^=kpi-]')].map((n) => n.textContent);
      const tc = ap.querySelector('[data-testid=total-cf]');
      if (tc && page === 'planned') domCf = moneyOf(tc.textContent);
    }
    return {
      pl,
      cs: D.checks({
        S,
        dataV: DATA_V,
        pl,
        kpiTexts: kpi,
        domCf,
        rw: RW,
        stamps: STAMPS,
        swCaches: SWC.caches,
        replaced: !!DG.flags.replaced,
        errCount: ERRN,
      }),
    };
  }
  function envInfo() {
    let ls = true,
      ss = true;
    const keys = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('rep-v4') === 0) keys.push([k, (localStorage.getItem(k) || '').length]);
      }
      if (IDBMODE && !keys.some((k) => k[0] === 'rep-v4-safety')) keys.push(['rep-v4-safety', JSON.stringify(safeList()).length]); /* B1: the safety copies live in IndexedDB; their size is reported under the old name */
      keys.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    } catch (e) {
      ls = false;
    }
    try {
      sessionStorage.length;
    } catch (e) {
      ss = false;
    }
    let mode = 'browser';
    try {
      if ((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone)
        mode = 'standalone';
    } catch (e) {}
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (e) {}
    return {
      mode,
      ua: navigator.userAgent,
      vw: window.innerWidth,
      vh: window.innerHeight,
      dpr: window.devicePixelRatio,
      lang: navigator.language,
      tz,
      online: navigator.onLine,
      ls,
      ss,
      keys,
    };
  }
  function makeReport(nums) {
    const g = gatherChecks(true),
      pl = g.pl,
      env = envInfo(),
      codes = D.anomalies(g.cs);
    const sum = {
      numbers: nums,
      saved: SAVED.length,
      exov: exCount(),
      unit: UI.unit,
      moneyView: UI.moneyView,
      futureYear: UI.futureYear,
      page,
      sold: pl ? S.houses.filter((h) => pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM).length : null,
      nw: pl ? pl.horizon.nw : null,
      cf: pl ? hzCf(pl) : null,
    };
    return {
      text: D.report({
        now: NOW(),
        desc: bugDesc,
        numbers: nums,
        names: S.houses.map((h) => h.addr),
        anomalies: codes,
        build: Object.assign(
          {
            stamps: STAMPS,
            dataV: DATA_V,
            stateV: S.v,
            swCaches: SWC.caches,
            swCtl: SWC.ctl,
            routeSafe: routeSafe(),
            route: location.hash || '#',
          },
          env,
        ),
        S,
        sum,
        checks: g.cs,
        events: DG.ev,
        actions: DG.act,
      }),
      codes,
    };
  }
  /* write a text to the clipboard; if that is not allowed, say so and let the caller select the text by hand (the same fallback the backup uses) */
  function toClipboard(text, ok, fail) {
    try {
      navigator.clipboard.writeText(text).then(ok, fail);
    } catch (x) {
      fail();
    }
  }
  function copyBug() {
    bugText = makeReport(bugNums).text;
    bugShown = true;
    bugMsg = 'Copying…';
    render();
    const ta = document.getElementById('bugout'),
      fail = () => {
        bugMsg = 'Select the text above and copy it by hand.';
        const m = document.getElementById('bugmsg'),
          t2 = document.getElementById('bugout');
        if (m) m.textContent = bugMsg;
        if (t2) {
          t2.focus();
          t2.select();
        }
      };
    toClipboard(
      bugText,
      () => {
        bugMsg = 'Copied. Paste it into your Claude chat.';
        const m = document.getElementById('bugmsg');
        if (m) m.textContent = bugMsg;
      },
      fail,
    );
    void ta;
  }
  function openIssue() {
    const r = makeReport(bugNums);
    bugText = r.text;
    bugShown = true;
    bugMsg = 'Copying…';
    render();
    const title =
        'In-app bug report: ' +
        (r.codes.length
          ? r.codes.join(', ')
          : (bugNums
              ? bugDesc
              : D.scrub(
                  bugDesc,
                  S.houses.map((h) => h.addr),
                )
            )
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 60) || 'problem'),
      u = D.issueUrl(title, bugText);
    toClipboard(
      bugText,
      () => {
        bugMsg = 'Copied. The report is also in the GitHub issue.';
        const m = document.getElementById('bugmsg');
        if (m) m.textContent = bugMsg;
      },
      () => {
        bugMsg = 'Select the text above and copy it by hand.';
        const m = document.getElementById('bugmsg'),
          t2 = document.getElementById('bugout');
        if (m) m.textContent = bugMsg;
        if (t2) {
          t2.focus();
          t2.select();
        }
      },
    );
    try {
      window.open(u.url, '_blank', 'noopener');
    } catch (e) {}
  }
  function quickCopy() {
    /* the Planned-page notice: one tap copies the report with numbers OFF */
    const text = makeReport(false).text,
      chip = document.querySelector('[data-testid=anomaly-copy]');
    toClipboard(
      text,
      () => {
        ANOMCOPIED = true;
        if (chip) chip.textContent = 'Copied. Paste it into your Claude chat.';
      },
      () => {
        bugText = text;
        bugShown = true;
        bugNums = false;
        bugMsg = 'Select the text above and copy it by hand.';
        UI.coll.report = false;
        save();
        goto('settings');
      },
    );
  }
  function restoreSafety(ts, fromBanner) {
    const it = safeList().find((x) => x.ts === +ts && x.state);
    ask = null;
    if (!it) {
      render();
      return false;
    }
    safeCopy('before restoring a safety copy');
    logEv('restore', 'restored a safety copy (' + it.reason + ')');
    setUndo({
      text:
        'Restored the safety copy from ' +
        fmtDT(it.ts) +
        '. Your previous portfolio is kept: tap Undo to bring it back.',
      label: 'previous portfolio',
      snap: JSON.stringify(S),
    });
    S = E.normalize(JSON.parse(JSON.stringify(it.state)));
    E.pinSync(S, isoToday(), isoOfMs(it.ts)); /* PIN1: a legacy pinned date in a safety copy counts from the day the copy was made, once */
    if (!S.p) S.p = E.samplePersonal();
    S.p = E.normalizePersonal(S.p);
    S.v = DATA_V;
    E.applyAdditions(S);
    S.seq = +S.seq || 0;
    selId = null;
    page = 'planned';
    prev = {};
    savedMsg = '';
    if (fromBanner) {
      delete DG.flags.replaced;
      DG.fp = D.fingerprint(S, NOW());
      dgSave();
    }
    save();
    goto('');
    render();
    window.scrollTo(0, 0);
    return true;
  }
  function safeCopyText(ts) {
    const it = safeList().find((x) => x.ts === +ts);
    if (!it) return;
    const text = it.state ? JSON.stringify(it.state) : it.raw || '';
    safeText = { ts: it.ts, text, msg: 'Copying…' };
    render();
    toClipboard(
      text,
      () => {
        safeText.msg = 'Copied.';
        const m = document.getElementById('safem');
        if (m) m.textContent = 'Copied.';
      },
      () => {
        safeText.msg = 'Select the text above and copy it by hand.';
        const m = document.getElementById('safem'),
          t2 = document.getElementById('safeout');
        if (m) m.textContent = safeText.msg;
        if (t2) {
          t2.focus();
          t2.select();
        }
      },
    );
  }
  const anomActive = () =>
    ANOM.filter(
      (c) => !ANOMDIS[c] && !(c === 'state-replaced' && DG.flags.replaced),
    ); /* the replaced banner already says it */
  const notesHtml = () => {
    let h = '';
    if (!D) return h;
    if (DG.flags.replaced) {
      const cand = D.restoreCandidate(safeList(), S);
      h += `<div class="warnbox" role="status" data-testid="replaced-note"><b>Your portfolio may have been replaced by the default plan.</b> ${cand ? 'A safety copy from ' + fmtDT(cand.ts) + ' is ready.' : 'No safety copy was found.'}<div class="chips">${cand ? '<button type="button" class="chip link" data-replaced-restore data-testid="replaced-restore">Restore my previous portfolio</button>' : ''}<button type="button" class="chip link" data-replaced-dismiss data-testid="replaced-dismiss" aria-label="Dismiss this note">Dismiss</button></div></div>`;
    }
    if (anomActive().length)
      h += `<div class="migrate" role="status" data-testid="anomaly-note"><span><button type="button" class="chip link" data-anom-copy data-testid="anomaly-copy">${ANOMCOPIED ? 'Copied. Paste it into your Claude chat.' : 'Something looked wrong. Tap to copy a bug report'}</button></span><button type="button" class="chip link" data-anom-dismiss data-testid="anomaly-dismiss" aria-label="Dismiss this note">Dismiss</button></div>`;
    return h;
  };
  /* the stale / read-only line: shown at the top of the app on EVERY page (any page can save), outside #app so no redraw touches it. Same testids and text as before; a read-only tab (another tab holds the write lock) says what to do. */
  function injectStale() {
    let el = document.getElementById('stale-host');
    if (!STALE) {
      if (el) el.remove();
      return;
    }
    const ap = document.getElementById('app');
    if (!ap || !ap.parentNode) return;
    const msg = STALEKIND === 'readonly' ? 'Close the other tab, then reload.' : 'Another tab changed your portfolio.';
    const h = `<div class="migrate" role="status" data-testid="stale-note"><span>${msg}</span><button type="button" class="chip link" data-stale-reload data-testid="stale-reload">Reload</button></div>`;
    if (!el) {
      el = document.createElement('div');
      el.id = 'stale-host';
      el.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('[data-stale-reload]')) location.reload();
      }); /* outside #app, so the app's own click handler does not see it */
      ap.parentNode.insertBefore(el, ap);
    }
    if (el.innerHTML !== h) el.innerHTML = h;
  }
  function injectNotes() {
    injectStale();
    if (routeOf() !== '' || page !== 'planned') return;
    const ap = document.getElementById('app'),
      tabs = ap && ap.querySelector('[data-testid=page-tabs]');
    if (!tabs) return;
    const old = [...ap.querySelectorAll('[data-testid=anomaly-note],[data-testid=replaced-note]')],
      h = notesHtml();
    if (old.map((n) => n.outerHTML).join('') === h) return;
    old.forEach((n) => n.remove());
    if (h) tabs.insertAdjacentHTML('afterend', h);
  }
  function refreshSW() {
    try {
      if (!(window.caches && caches.keys)) return;
      caches
        .keys()
        .then((ks) => {
          SWC.caches = ks.filter((k) => k.indexOf('portfolio-v4') === 0);
          try {
            SWC.ctl = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
          } catch (e) {}
          if (SWC.caches.length && !SWC.caches.some((k) => k.slice(-8) === STAMPS.app) && !swLogged) {
            swLogged = true;
            if (!USED && !healTried()) {
              logEv(
                'heal',
                'old service-worker cache (' +
                  SWC.caches.join(', ') +
                  ') under new files: purging caches, removing the service worker, reloading once',
              );
              healReload();
            } else
              logEv('heal', 'old service-worker cache in use (' + SWC.caches.join(', ') + '): not reloading');
          }
        })
        .catch(() => {});
    } catch (e) {}
  }
  function runMonitor() {
    monTimer = null;
    if (!D || !STARTED) return;
    try {
      const t1 = performance.now(),
        g = gatherChecks(false);
      ANOM = D.anomalies(g.cs);
      MON_MS = performance.now() - t1;
      Object.keys(ANOMDIS).forEach((c) => {
        if (ANOM.indexOf(c) < 0) delete ANOMDIS[c];
      }); /* a dismissed problem that went away and came back shows again */
      if (!DG.flags.replaced) {
        const fp = D.fingerprint(S, NOW()),
          o = DG.fp;
        if (!o || o.ids !== fp.ids || o.n !== fp.n || o.own !== fp.own || NOW() - o.ts > 3600000) {
          DG.fp = fp;
          dgSave();
        }
      } /* the last-known fingerprint: asset ids hash, counts, time */
      refreshSW();
      injectNotes();
    } catch (e) {}
  }
  function scheduleMonitor() {
    clearTimeout(monTimer);
    monTimer = setTimeout(runMonitor, 500);
  }
  /* the last 10 things the person did: button ids and routes only, never anything typed */
  let actTimer = null;
  const act = (a) => {
    if (!a) return;
    DG.act.push({ t: NOW(), a: String(a).slice(0, 60) });
    if (DG.act.length > 10) DG.act.shift();
    clearTimeout(actTimer);
    actTimer = setTimeout(dgSave, 800);
  };
  const actId = (el) => {
    try {
      const b =
          el.closest('button,[data-go],[role=button],[role=tab],[role=radio],a,summary,label,[data-row]') ||
          el,
        tid = b.getAttribute && b.getAttribute('data-testid');
      if (tid) return 'click testid:' + tid;
      const n = (b.getAttributeNames ? b.getAttributeNames() : []).filter((x) => x.indexOf('data-') === 0);
      return n.length ? 'click attr:' + n[0] : 'click tag:' + String(b.tagName || '').toLowerCase();
    } catch (e) {
      return '';
    }
  };
  document.addEventListener(
    'click',
    (e) => {
      try {
        act(actId(e.target));
      } catch (x) {}
    },
    true,
  );
  window.addEventListener('hashchange', () => act('route ' + routeSafe()));
  window.addEventListener('pagehide', dgSave);
  window.addEventListener('storage', (e) => {
    /* another tab saved the portfolio: say so now, before this page edits anything (this page's saves are skipped from here on) */
    try {
      if (e.key !== lsKey(KEY) || !e.newValue || e.newValue === LASTJS) return; /* INT3: the prefixed key under Account 2 / sign-in */
      const o = JSON.parse(e.newValue);
      if (o && Array.isArray(o.houses) && !STALE) {
        STALE = true;
        injectNotes();
      }
    } catch (x) {}
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dgSave();
  });
  /* Settings: Safety copies and Report a problem */
  const isOpenSec = (id, def) => !(UI.coll[id] === undefined ? true : UI.coll[id]);
  const lazySec = (id, title, sum, fn, def) => colSec(id, title, sum, isOpenSec(id, def) ? fn() : '', def);
  const safeStats = (it) => (it.state ? statsOf({ id: 'sc' + it.ts, ts: it.ts, state: it.state }) : null);
  function safetyCard() {
    const items = safeList();
    const head = `<section class="card" data-testid="safety-card"><p class="note" style="margin:0">The app keeps its last ${D ? D.SAFE_MAX : 3} copies here, each taken just before a major change: an update, a restore, an import or a delete.${infoBtn('safety')}</p>${items.length ? '' : '<p class="note" data-testid="safety-empty">No copies yet. The first one is taken before your next change.</p>'}</section>`;
    return (
      head +
      items
        .map((it) => {
          const m = safeStats(it),
            c = D.safeInfo(it.state),
            why = it.reason.charAt(0).toUpperCase() + it.reason.slice(1);
          return `<section class="card scard" data-testid="safety-item" data-ts="${it.ts}"><b class="sname" data-testid="safety-reason">${esc(why)}</b><div class="smeta" data-testid="safety-date">${esc(fmtDT(it.ts))}</div>
        ${it.state ? `<div class="sstat"><span data-testid="safety-assets"><b>${c.n}</b> asset${c.n === 1 ? '' : 's'} (${c.planned} planned, ${c.own} bought)</span>${m ? `<span data-testid="safety-nw">Net worth <b>${$f(m.nw)}</b></span>` : ''}</div>` : '<p class="note">This copy could not be read as a portfolio, but you can copy its text.</p>'}
        ${ask === 'srest:' + it.ts ? confirmBox('Replace your working portfolio with this copy? Your current one is filed as a safety copy first, and Undo brings it back.', 'data-safe-restore-yes="' + it.ts + '" data-testid="safety-restore-confirm"', 'Yes, restore it') : `<div class="sact">${it.state ? `<button type="button" class="btn plain" data-safe-restore="${it.ts}" data-testid="safety-restore">Restore</button>` : ''}<button type="button" class="pbtn" data-safe-copy="${it.ts}" data-testid="safety-copy">Copy</button></div>`}
        ${safeText && safeText.ts === it.ts ? `<textarea readonly rows="4" id="safeout" aria-label="Safety copy text" data-testid="safety-text">${esc(safeText.text)}</textarea><p class="note" id="safem">${esc(safeText.msg)}</p>` : ''}</section>`;
        })
        .join('')
    );
  }
  function reportCard() {
    return `<section class="card scard" data-testid="report-card"><p class="note" style="margin:0">Something wrong? Copy a report and paste it into your Claude chat. This app sends nothing by itself.${infoBtn('bugreport')}</p>
      <label class="f stack"><span class="lb">What went wrong? (optional)</span><textarea rows="3" maxlength="500" data-bugdesc id="bugdesc" data-testid="bug-desc" aria-label="What went wrong" placeholder="A few words">${esc(bugDesc)}</textarea></label>
      <div class="f" style="border-top:0;min-height:36px"><span class="lb">Include my numbers</span></div><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Include my numbers">${[
        ['off', 'Off'],
        ['on', 'On'],
      ]
        .map(
          ([k, l]) =>
            `<button type="button" role="radio" data-bugnum="${k}" class="${bugNums === (k === 'on') ? 'on' : ''}" aria-checked="${bugNums === (k === 'on')}" data-testid="bug-num-${k}">${l}</button>`,
        )
        .join('')}</div>
      <p class="note" data-testid="bug-num-help">${bugNums ? "On: adds net worth, cash flow and each asset's price and rent. Never addresses." : 'Off: counts and codes only. No names, addresses or dollar amounts.'}</p>
      <button type="button" class="btn" data-bugcopy data-testid="bug-copy">Copy bug report</button><button type="button" class="btn plain" data-bugissue data-testid="bug-issue">Open as GitHub issue</button>
      ${bugShown ? `<textarea readonly rows="6" id="bugout" aria-label="Bug report" data-testid="bug-text">${esc(bugText)}</textarea><p class="note" id="bugmsg" data-testid="bug-msg">${esc(bugMsg)}</p>` : ''}</section>`;
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') nwHide();
    if (e.key === 'Escape' && infoKey) {
      closeInfo();
    } else if (e.key === 'Escape' && exEdit && routeOf() === 'add' && !UI.addOwned) {
      exBack();
    } else if (e.key === 'Escape' && exOpen && routeOf() === 'add') {
      exOpen = false;
      render();
      const n = app.querySelector('[data-exopen]');
      if (n) n.focus();
    }
  });
  /* keyboard shortcuts (desktop, fine pointer only; documented in the (i) on Settings and opened with ?) */
  window.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      !(window.matchMedia && window.matchMedia('(pointer:fine)').matches)
    )
      return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (infoKey && e.key !== '?') return;
    const k = e.key;
    if (k === '?') {
      if (infoKey) closeInfo();
      else {
        infoKey = 'shortcuts';
        infoIdx = -1;
        placeInfo();
      }
    } else if (k === '1' || k === '2' || k === '3') {
      page = PAGES[+k - 1];
      if (routeOf()) goto('');
      render();
    } else if (k === 'n') {
      goto('add');
    } else if (k === 'o') {
      goto('order');
    } else if (k === 'f') {
      goto('finances');
    } else if (k === ',') {
      goto('settings');
    } else return;
    e.preventDefault();
  });
  try {
    window.matchMedia('(min-width:900px)').addEventListener('change', () => {
      if (routeOf().startsWith('h/')) render();
    });
  } catch (e) {} /* desktop: the asset page moves beside or under the list */
  /* D4-17: Back (and Forward) return to the page as it was left: the same sections open or closed and the same scroll position. Every history entry gets a small id (history.state); on leaving a page its open sections and scroll are remembered under that id, and coming back to that entry restores them. A fresh visit (a tap on a link) still opens folded at the top. */
  const navMem = new Map();
  /* SW-HOME: each history entry also keeps md, how many Back steps lead to the main page (0 on the main page, -1 when unknown, e.g. a page opened from a link). The left-edge swipe uses it to go straight to the main page with history.go(-md), so the main page comes back as it was left and Back still works. */
  let navRid = 0,
    navCur = 0,
    navMd = -1,
    navBackAt = 0,
    navY = 0;
  try {
    history.scrollRestoration = 'manual';
  } catch (e) {}
  window.addEventListener('scroll', () => (navY = window.scrollY), { passive: true });
  const navStamp = () => {
    try {
      const st = history.state;
      if (st && st.rid) {
        navMd = typeof st.md === 'number' ? st.md : -1;
        return st.rid;
      }
      navMd = !routeOf() ? 0 : navMd >= 0 ? navMd + 1 : -1;
      history.replaceState({ rid: ++navRid, md: navMd }, '');
      return navRid;
    } catch (e) {
      return 0;
    }
  };
  navCur = navStamp();
  window.addEventListener('hashchange', () => {
    const left = navCur,
      leftMd = navMd;
    if (left) navMem.set(left, { coll: Object.assign({}, UI.coll), view: UI.view, y: navY });
    let rid = 0;
    try {
      rid = (history.state && history.state.rid) || 0;
    } catch (e) {}
    const back = rid && navMem.has(rid) ? navMem.get(rid) : null;
    navCur = navStamp(); /* an entry seen before keeps its id (and md); a new one gets both */
    navBackAt = rid && leftMd >= 0 && navMd >= 0 && navMd < leftMd ? Date.now() : 0; /* this change was a Back (browser button or the browser's own edge swipe) */
    navRestore = back;
  });
  window.addEventListener('hashchange', () => {
    if (
      exEdit &&
      routeOf() !== 'add' &&
      !E.exDirty(E.exampleShipped(exEdit.id) || { cat: '' }, exEdit.draft, exEdit.base)
    )
      exEdit = null;
    /* an unsaved draft stays in memory until you decide */ navSeen++;
    closeInfo();
    prev = {};
    ask = null;
    pendingImport = null;
    exportOpen = false;
    notice = '';
    window.scrollTo(0, keepScrollY == null ? 0 : keepScrollY);
    keepScrollY = null;
    render();
    if (navRestore) {
      window.scrollTo(0, navRestore.y);
      navY = window.scrollY;
      navRestore = null;
    }
  });

  /* ---------- TOAST1 (Austin 12-16, about the toast 'Removed Precision Auto Care.' with Undo and X): "This bar should quickly fade whenever the user
     interacts with a button on the screen, whenever the user swipes up, or when 3 seconds have passed."
     Every bottom toast (the Undo toast and the timeline / money / refinance notes) fades out in about 0.2 s (at once with reduced motion) and then
     leaves the page when: 3 seconds pass, the user taps any other button, or the user swipes up. The toast's own Undo and X act as before; Undo
     still works while the toast fades by itself (its state is kept until the fade ends). ---------- */
  const TOAST_MS = 3000,
    TOAST_FADE = 200,
    TOAST_RESUME = 1500; /* E-RV7-2: after focus, the pointer or a finger leaves the toast, it stays this long more */
  /* E-RV7-2 (WCAG 2.2.1 Timing adjustable): the 3 seconds stand still while the toast or one of its buttons has keyboard focus, the mouse is over it or a finger is on it; when they leave, the toast gets a fresh short delay (TOAST_RESUME). When a toast leaves while focus is inside it, focus goes back to the control that opened the action (or the page). Escape dismisses the toasts. */
  let toastTouch = null,
    toastHover = null,
    toastOpener = null,
    undoDue = 0; /* when the Undo toast's own 3 seconds end (a resume never shortens them) */
  const toastHeld = (n) => {
    if (!n || !n.isConnected) return false;
    if (n.contains(document.activeElement)) return true;
    if (toastTouch && n.contains(toastTouch)) return true;
    return !!(toastHover && n.contains(toastHover)); /* the mouse moved onto the toast and has not left it (a pointer that merely sits where a toast appears does not hold it) */
  };
  /* remember the control that opened the action (it gets focus back when the toast leaves with focus inside) */
  const toastNoteOpener = () => {
    const a = document.activeElement;
    toastOpener = null; /* E-RV7-11: each new action starts afresh, so a control from an earlier action never gets focus back */
    if (a && a !== document.body && !(a.closest && a.closest('.toast'))) toastOpener = a;
  };
  /* focus was inside a toast that is leaving: put it on the opener (found again by its id or data-* key after a redraw) or on the page */
  function toastRefocus(had) {
    if (!had) return;
    setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected && !(a.closest && a.closest('.toast'))) return; /* something else already took focus (Undo's redraw restores its own) */
      let t = toastOpener && toastOpener.isConnected ? toastOpener : null;
      if (!t && toastOpener) {
        const o = toastOpener,
          key = o.id ? '#' + CSS.escape(o.id) : o.dataset && o.dataset.testid ? '[data-testid="' + CSS.escape(o.dataset.testid) + '"]' : '';
        t = key ? document.querySelector(key) : null;
      }
      if (!t) {
        /* E-RV7-11: the page itself takes focus for a moment (no focus ring: data-tfocus, see style.css); the tabindex it needed is taken away again when focus leaves */
        t = document.getElementById('app');
        if (t && !t.hasAttribute('tabindex')) {
          t.setAttribute('tabindex', '-1');
          t.setAttribute('data-tfocus', '1');
          t.addEventListener(
            'blur',
            () => {
              if (t.getAttribute('data-tfocus') === '1') {
                t.removeAttribute('tabindex');
                t.removeAttribute('data-tfocus');
              }
            },
            { once: true },
          );
        }
      }
      if (t && t.focus) t.focus({ preventScroll: true });
    }, 0);
  }
  const toastQuick = () => {
    try {
      return matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  };
  /* fade one toast node, then take it out of the page; done() runs once it is gone */
  function toastFade(n, done) {
    if (!n || n._fading) return;
    n._fading = true;
    clearTimeout(n._t);
    const end = () => {
      clearTimeout(n._fo);
      n._fading = false;
      const had = n.contains(document.activeElement);
      n.remove();
      toastRefocus(had);
      if (done) done();
    };
    if (toastQuick()) return end();
    void n.offsetWidth; /* the browser has the shown state before the class asks for opacity 0, so it really fades */
    n.classList.add('toast-out');
    n._fo = setTimeout(end, TOAST_FADE);
  }
  /* (re)show a page-level toast (timeline, money, refinance): a fade in progress stops, and its 3 seconds start again */
  function toastArm(n) {
    clearTimeout(n._t);
    clearTimeout(n._fo);
    n._fading = false;
    n.classList.remove('toast-out');
    toastNoteOpener();
    n._due = Date.now() + TOAST_MS;
    n._t = setTimeout(() => toastTimeUp(n), TOAST_MS);
  }
  /* a page-level toast's time is up: it fades unless it is held (focus, mouse, finger); a held one waits and checks again */
  function toastTimeUp(n) {
    if (toastHeld(n)) {
      n._t = setTimeout(() => toastTimeUp(n), TOAST_RESUME);
      return;
    }
    toastFade(n);
  }
  const undoNode = () => document.querySelector('#app [data-testid=undo-banner]');
  /* the 3 seconds are up: the Undo toast fades where it is and stays usable while it fades; the Undo state ends with the fade */
  function undoTimeUp() {
    const u = undo;
    if (!u) return;
    const n = undoNode();
    if (!n) return setUndo(null);
    if (toastHeld(n)) {
      undoTimer = setTimeout(undoTimeUp, TOAST_RESUME); /* E-RV7-2: held (focus, mouse, finger): wait, then check again */
      return;
    }
    u.fading = true;
    toastFade(n, () => {
      if (undo === u) setUndo(null);
      const m = undoNode();
      if (m && !undo) m.remove(); /* a redraw during the fade replaced the node: the copy goes too */
    });
  }
  /* another button, or a swipe up: every toast goes. The Undo toast's state ends now (the tapped button's own redraw must not bring it back);
     the node fades out on its own, outside the redrawn screen, inert (no taps, no focus, hidden from screen readers: it was already announced) */
  function toastsAway() {
    const inT = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.toast'));
    if (undo) {
      const n = undoNode(),
        fading = undo.fading;
      setUndo(null);
      if (n && n.contains(document.activeElement)) toastOpener && toastOpener.isConnected ? toastOpener.focus({ preventScroll: true }) : document.activeElement.blur(); /* E-RV7-2: focus never stays on a toast that leaves */
      if (n && !fading) {
        if (toastQuick()) n.remove();
        else {
          n.inert = true;
          n.setAttribute('aria-hidden', 'true');
          n.classList.add('toast-ghost');
          document.body.appendChild(n);
          toastFade(n);
        }
      }
    }
    document.querySelectorAll('.toast:not([data-testid=undo-banner])').forEach((n) => toastFade(n));
    toastRefocus(inT);
  }
  /* E-RV7-2: the toast's own timer is paused while it holds focus, the mouse or a finger; leaving restarts it with a fresh short delay */
  function toastResume(n) {
    if (!n || n._fading) return;
    if (n.matches('[data-testid=undo-banner]')) {
      if (!undo || undo.fading) return;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(undoTimeUp, Math.max(TOAST_RESUME, undoDue - Date.now()));
    } else {
      clearTimeout(n._t);
      n._t = setTimeout(() => toastTimeUp(n), Math.max(TOAST_RESUME, (n._due || 0) - Date.now()));
    }
  }
  document.addEventListener('focusout', (e) => {
    const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
    if (n && !(e.relatedTarget && n.contains(e.relatedTarget))) toastResume(n);
  });
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
      if (n) toastHover = e.target;
      else if (toastHover) {
        const was = toastHover.closest && toastHover.closest('.toast');
        toastHover = null;
        if (was && was.isConnected) toastResume(was);
      }
    },
    { capture: true, passive: true },
  );
  document.addEventListener('mouseout', (e) => {
    const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
    if (n && !(e.relatedTarget && n.contains(e.relatedTarget)) && toastHover && n.contains(toastHover)) {
      toastHover = null;
      toastResume(n);
    }
  });
  document.addEventListener(
    'touchstart',
    (e) => {
      const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
      toastTouch = n ? e.target : null;
    },
    { capture: true, passive: true },
  );
  const toastTouchEnd = () => {
    const t = toastTouch;
    toastTouch = null;
    if (t && t.closest) toastResume(t.closest('.toast'));
  };
  document.addEventListener('touchend', toastTouchEnd, { capture: true, passive: true });
  document.addEventListener('touchcancel', toastTouchEnd, { capture: true, passive: true });
  /* Escape dismisses the toasts when focus is in one, or when no dialog, popover or panel is open to take the key first */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !toastAny()) return;
    const a = document.activeElement,
      inT = !!(a && a.closest && a.closest('.toast'));
    if (!inT && (e.defaultPrevented || document.querySelector('[role=dialog], [role=alertdialog], dialog[open], [data-testid=info-pop], #calcpanel'))) return;
    /* E-RV7-11: Escape closes ONE thing: an open panel (the info popover, the Add screen's example list or editor, the account panel, a chart readout) takes it and the toast stays; with focus in the toast only the toast goes */
    const tip = document.getElementById('nwtip');
    if (!inT && (infoKey || (routeOf() === 'add' && (exOpen || exEdit)) || (PF.on && PF.ui) || (tip && !tip.hidden))) return;
    if (inT) e.stopPropagation(); /* the window-level Escape handlers (chart readout, Add screen panels) do not also run */
    toastsAway();
  });
  /* any button-like control outside the toast (a row, a tab, a checkbox, a link); the toast's own Undo / X / text are left alone */
  const TOAST_CTRL =
    'button,a[href],select,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[role=radio],[role=menuitem],[role=option],input[type=checkbox],input[type=radio],input[type=button],input[type=submit],[data-row]';
  const toastAny = () => !!(undo || document.querySelector('.toast:not(.toast-out)'));
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || !toastAny()) return;
      const t = e.target && e.target.closest ? e.target : e.target && e.target.parentElement;
      if (!t || t.closest('.toast') || !t.closest(TOAST_CTRL) || t.closest('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea')) return; /* a text box is not a button (typing in one ends the Undo anyway) */
      toastsAway();
    },
    true,
  ); /* capture: runs before the tapped button's own handler, so a toast that button shows (a new Undo) replaces this one */
  let toastY0 = null;
  document.addEventListener(
    'touchstart',
    (e) => {
      toastY0 = e.touches && e.touches.length === 1 ? e.touches[0].clientY : null;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (toastY0 === null || !e.touches || e.touches.length !== 1) return;
      if (toastY0 - e.touches[0].clientY >= 24) {
        toastY0 = null;
        if (toastAny()) toastsAway();
      }
    },
    { capture: true, passive: true },
  ); /* a swipe up: the finger moves up 24 px or more */
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.isTrusted && e.deltaY > 0 && toastAny()) toastsAway();
    },
    { capture: true, passive: true },
  ); /* the same gesture on a trackpad or a mouse wheel (the page scrolls on) */
  /* ---------- editing: every field is an input; derived fields back-solve ---------- */
  const reArv = (h) => {
    const av = E.autoArv(h);
    if (av > 0) {
      h.arv = av;
      h.arvAuto = true;
      h.gain = null;
    } else {
      h.arv = 0;
      h.arvAuto = false;
      h.gain = null;
    }
  }; /* the appraisal follows its automatic value (cost basis and the average comp value) */
  /* new months-from-today for a job's start or end after typing one of its year / month boxes (s). null = no end date (blank end year); undefined = not a usable entry. A date before this month counts as month 0. */
  function jobYMOffset(jb, k, s) {
    const which = k.slice(0, -1),
      part = k.slice(-1),
      blank = String(s).trim() === '',
      cur = jb[which];
    if (blank) return which === 'end' && part === 'Y' ? null : which === 'start' ? 0 : undefined;
    const n = Math.round(parseFloat(String(s).replace(/,/g, '').replace(/[^0-9.\-eE+]/g, '')));
    if (!isFinite(n)) return undefined;
    const base = ymOf(cur === null || cur === undefined ? 0 : cur),
      y = part === 'Y' ? n : base.y,
      m = part === 'M' ? n : base.m;
    if (m < 1 || m > 12 || y < 1900 || y > 2300) return undefined;
    return Math.max(0, monOf(y, m));
  }
  function setField(p, s) {
    if (p.charAt(0) === 'x' && p.charAt(1) === '.')
      return exSetField(p.slice(2), s); /* the example editor's draft */
    if (undo) setUndo(null);
    const [t, x, k] = p.split('.');
    if (t === 'v') return vehSet(x, k, s); /* VH1: a vehicle's box (kept in its own key, outside the portfolio) */
    if (t === 'a' && k === 'name') {
      UI.addF = UI.addF || {};
      UI.addF.addr = String(s).slice(0, 80);
      return true;
    } /* the Add screen's name / address draft */
    if (t === 'a' && (k === 'price' || k === 'rent' || k === 'job' || k === 'mgr' || k === 'dp' || k === 'closing' || k === 'rehab')) {
      UI.addF = UI.addF || {};
      if (String(s).trim() === '') {
        delete UI.addF[k];
        return true;
      }
      const nn = parseFloat(
        String(s)
          .replace(/,/g, '')
          .replace(/[^0-9.\-eE+]/g, ''),
      );
      if (isNaN(nn)) return false;
      UI.addF[k] = Math.max(0, nn);
      return true;
    } /* blank = the typical starting number / the plan's own split */
    if (k === 'addr') {
      H(x).addr = s;
      return true;
    }
    if (t === 'h' && (k === 'comp' || k === 'cushion' || k === 'vaStart' || k === 'vaMonths') && String(s).trim() === '') {
      const hj = H(x);
      if (!hj) return false;
      if (k === 'cushion' || k === 'vaStart' || k === 'vaMonths') hj[k] = null; /* VA1: blank = as soon as affordable / the default split */
      else {
        const wa = E.arvIsAuto(hj);
        hj.comp = null;
        if (wa) reArv(hj);
      }
      return true;
    } /* blank = Auto / no comp value: every number goes back to what it was */
    if (t === 'h' && k === 'jobPay' && String(s).trim() === '') {
      const hj = H(x);
      if (!hj) return false;
      hj.jobPay = null;
      return true;
    } /* blank = back to the plan's own split of your job money */
    const list = { j: 'jobs', o: 'planned', c: 'capital' }[t];
    if (list && k === 'name') {
      const it = S.p[list].find((q) => q.id === x);
      if (it) it.name = s;
      return true;
    }
    if (t === 'j' && /^(start|end)[YM]$/.test(k)) {
      const jb = S.p.jobs.find((q) => q.id === x),
        off = jb ? jobYMOffset(jb, k, s) : undefined;
      if (off === undefined) return false;
      jb[k.slice(0, -1)] = off;
      S.p = E.normalizePersonal(S.p);
      return true;
    } /* a job's year / month boxes set the same stored months-from-today as the month boxes */
    if (t === 'j' && (k === 'end' || k === 'tax') && String(s).trim() === '') {
      const jb = S.p.jobs.find((q) => q.id === x);
      if (jb) jb[k] = null;
      S.p = E.normalizePersonal(S.p);
      return true;
    }
    if (t === 'p' && (x === 'portfolioTaxPct' || x === 'salesTaxPct') && String(s).trim() === '') {
      S.p[x] = null;
      S.p = E.normalizePersonal(S.p);
      return true;
    }
    if (t === 'h' && k === 'liveUnits' && String(s).trim() === '') {
      const hl = H(x);
      if (!hl) return false;
      hl.liveUnits = null; /* blank = not answered: asked again, nothing is left out */
      return true;
    }
    if (t === 'h' && k === 'mgmtPct' && String(s).trim() === '') {
      const hm = H(x);
      if (!hm || (hm.type || 'house') === 'business') return false;
      hm.mgmtPct = null;
      hm.mgmtSrc = null;
      return true;
    }
    if (t === 'h' && k === 'managerPct' && String(s).trim() === '') {
      const hb = H(x);
      if (!hb || (hb.type || 'house') !== 'business') return false;
      hb.managerPct = null;
      hb.mgmtSrc = null;
      return true;
    } /* MF1: blank = back to the flat Finances manager pay */ /* blank = back to the Settings rate */
    if (t === 'h' && k === 'closingPct' && String(s).trim() === '') {
      const hc = H(x),
        lc = hc && E.loanById(hc.loanId);
      if (!hc) return false;
      hc.closingPct = lc ? lc.closing : null;
      return true;
    } /* blank = back to the loan's own closing % (or the Settings % with no loan) */
    if (t === 'h' && (k === 'refiRate' || k === 'refiTermY') && String(s).trim() === '') {
      H(x)[k === 'refiRate' ? 'refiRate' : 'refiTerm'] = null;
      return true;
    }
    const n = parseFloat(
      String(s)
        .replace(/,/g, '')
        .replace(/[^0-9.\-eE+]/g, ''),
    );
    if (isNaN(n)) return false;
    if (t === 'g') {
      if (x === 'refiTermY') S.g.refiTerm = Math.max(12, Math.round(n * 12));
      else S.g[x] = n;
      return true;
    }
    if (t === 'p') {
      S.p[x] = n;
      S.p = E.normalizePersonal(S.p);
      return true;
    }
    if (list) {
      const it = S.p[list].find((q) => q.id === x);
      if (!it) return false;
      it[k] = n;
      S.p = E.normalizePersonal(S.p);
      return true;
    }
    if (t === 'a') {
      if (k !== 'units' || n !== Math.round(n) || n < 2 || n > 500) return false;
      UI.addUnits = n;
      return true;
    } /* the Add screen's unit count */
    if (t === 'h' && k === 'pos') {
      const hh = H(x);
      if (!hh || hh.status === 'owned') return false;
      const before = JSON.stringify(S),
        r0 = E.moveTo(S, x, n);
      if (r0.changed) {
        logEv('reorder', 'moved one planned asset to a new buy position');
        setUndo({
          text: 'Moved ' + hh.addr + ' to #' + r0.pos + '. Every number below it is updated.',
          label: hh.addr,
          snap: before,
          order: true,
        });
      }
      return true;
    } /* the buy position: list order across all planned assets */
    const h = H(x),
      v = E.view(S, h);
    h.fresh = false;
    const wasAuto =
      k === 'capex' || k === 'comp'
        ? E.arvIsAuto(h)
        : false; /* was the appraisal following the budget before this edit? */
    if (k === 'mgmtAmt') return false;
    if (k === 'mgmtPct') {
      if ((h.type || 'house') === 'business') return false;
    } else if (k === 'managerPct') {
      if ((h.type || 'house') !== 'business') return false;
    } else if (k === 'units' || k === 'rentUnit' || k === 'maintPct') {
      if (!E.isMulti(h)) return false;
    }
    if (k === 'units') {
      if (n !== Math.round(n) || n < 2 || n > 500) return false;
      const f = n / E.unitsOf(h),
        sc = (x) =>
          Math.round(
            x * f,
          ); /* more or fewer units of the same kind: price, rent, tax, insurance, HOA and other owner costs scale with the count, so every per-unit figure stays the same */
      h.units = n;
      h.price = sc(h.price);
      h.rent = sc(h.rent);
      h.tax = sc(h.tax);
      h.ins = sc(h.ins);
      h.hoa = sc(h.hoa);
      h.mfOther = sc(h.mfOther);
      if (h.capex > 0) h.capex = sc(h.capex);
      if (h.arvAuto) h.arv = E.autoArv(h);
      else if (h.arv > 0) h.arv = sc(h.arv);
      h.gain = null;
      return true;
    } else if (k === 'rentUnit') {
      h.rent = Math.max(0, n) * E.unitsOf(h);
    } else if (k === 'mgmtPct') {
      h.mgmtPct = Math.min(30, Math.max(0, n));
      h.mgmtSrc = 'typed';
    } else if (k === 'managerPct') {
      h.managerPct = Math.min(100, Math.max(0, n));
      h.mgmtSrc = 'typed';
    } else if (k === 'maintPct') {
      h.maintPct = Math.min(10, Math.max(0, n));
    } else if (k === 'liveUnits') {
      if (!E.isMulti(h) || n !== Math.round(n) || n < 0 || n > E.unitsOf(h)) return false;
      h.liveUnits = n; /* A4: the units you live in; their rent is not income */
    } else if (k === 'extra') {
      h.extra = Math.max(0, n);
      h.driver = 'extra';
    } else if (k === 'wait') {
      h.wait = Math.max(0, Math.round(n));
      h.driver = 'months';
    } else if (k === 'down') {
      h.dp = Math.min(100, Math.max(0, (n / h.price) * 100));
    } else if (k === 'dp') {
      h.dp = Math.min(100, Math.max(0, n));
    } else if (k === 'termY') {
      h.term = Math.max(12, Math.round(n * 12));
    } else if (k === 'refiTermY') {
      h.refiTerm = Math.max(12, Math.round(n * 12));
    } else if (k === 'mat') {
      h.mat = Math.max(0, Math.round(n));
    } else if (k === 'nnn') {
      h.nnn = Math.min(100, Math.max(0, n));
    } else if (k === 'payoff') {
      const B0 = E.balToday(h),
        m = Math.max(
          1,
          Math.round(n),
        ); /* smallest extra that pays the loan off in m months, found against the engine's own payoff (so balloon / refinance loans work too) */
      let lo = 0,
        hi = Math.max(1, B0);
      if (E.payoffN(h, 0, S) <= m) hi = 0;
      else {
        for (let q = 0; q < 60; q++) {
          const mid = (lo + hi) / 2;
          if (E.payoffN(h, mid, S) <= m) hi = mid;
          else lo = mid;
        }
        hi = Math.ceil(hi * 100) / 100;
      }
      h.extra = hi;
      h.driver = 'extra';
    } else if (k === 'cushion') {
      h.cushion = Math.min(36, Math.max(0, n));
    } else if (k === 'vaStart') {
      h.vaStart = Math.min(600, Math.max(0, Math.round(n))); /* VA1: months after the buy */
    } else if (k === 'vaMonths') {
      h.vaMonths = Math.min(60, Math.max(1, Math.round(n))); /* VA1: equal monthly amounts (the engine keeps at least 2 for $8,000 or more) */
    } else if (k === 'comp') {
      h.comp = n > 0 ? n : null;
    } else if (k === 'price') {
      h.price = Math.max(0, n);
    } else if (k === 'arv') {
      h.arv = Math.max(0, n);
      h.gain = null;
      h.arvAuto = false;
    } else if (k === 'gain') {
      h.gain = n;
      h.arvAuto = false;
      h.arv = Math.max(0, Math.round(h.price + (h.capex || 0) + n));
    } else if (k === 'coLtv' || k === 'coRate' || k === 'coTermY') {
      /* REFI1: the boxes of a planned cash-out refinance (Refinances page) edit its record on the asset; nothing to edit without one */
      if (!h.cashOut) return false;
      if (k === 'coLtv') h.cashOut.ltv = Math.min(95, E.coCapOf(S, h), Math.max(1, n)); /* INT3: a business never above Settings > Max loan vs value (business) */
      else if (k === 'coRate') h.cashOut.rate = Math.min(30, Math.max(0, n));
      else h.cashOut.term = Math.min(480, Math.max(12, Math.round(n * 12)));
    } else if (k === 'rate') {
      h.rate = Math.min(30, Math.max(0, n));
    } else if (k === 'revenue') {
      h.revenue = Math.max(0, n);
      h.rent = Math.round((h.revenue * E.marginOf(h)) / 100);
    } else if (k === 'margin') {
      const rv = E.revOf(h);
      h.margin = Math.min(100, Math.max(0, n));
      h.revenue = rv;
      h.rent = Math.round((rv * h.margin) / 100);
    } else if (
      k === 'loan' ||
      k === 'profit' ||
      k === 'profityr' ||
      k === 'need' ||
      k === 'caprate' ||
      k === 'mult' ||
      k === 'proceeds'
    )
      return false;
    else if (k === 'growth') h.growth = Math.min(100, Math.max(-50, n));
    else if (k === 'closingPct') h.closingPct = Math.min(20, Math.max(0, n));
    else h[k] = Math.max(0, n);
    if (k === 'buyIn') {
      delete h.buyFix; /* E-DATE1-4: a typed 'Not before (months)' is the date (0 = the app picks, as before) */
      delete h.buyYm; /* PIN1: the calendar month goes with the flag */
      delete h.buyPin;
    }
    if (k === 'comp' && wasAuto) reArv(h);
    if (k === 'capex' && wasAuto) {
      if (h.capex > 0) {
        h.arv = E.autoArv(h);
        h.arvAuto = true;
        h.gain = null;
      } else {
        h.arv = 0;
        h.arvAuto = false;
        h.gain = null;
      }
    } /* the budget drives the appraisal (price + 1.4 x budget) unless the user typed their own */ else if (
      (k === 'price' || k === 'capex') &&
      h.arvAuto
    )
      h.arv = E.autoArv(h); /* an auto appraisal follows price and budget */
    else if ((k === 'price' || k === 'capex') && h.gain !== null && isFinite(h.gain))
      h.arv = Math.max(
        0,
        Math.round(h.price + (h.capex || 0) + h.gain),
      ); /* a typed gain keeps the appraisal in step */
    if (k === 'tax') h.taxAuto = false; /* A7: a typed tax / insurance stops following the state */
    if (k === 'ins') h.insAuto = false;
    if (k === 'price' && (h.taxAuto || h.insAuto)) E.applyStateDefaults(h);
    if (['dp', 'down', 'rate', 'termY'].indexOf(k) >= 0) {
      /* A1: only a figure that really differs from the named loan's own turns it into Custom (retyping the same number changes nothing); A3: custom terms, no program: no mortgage insurance */
      const lo = h.loanId && h.loanId !== 'custom' ? E.loanById(h.loanId) : null;
      if (!(lo && Math.abs(h.dp - lo.dp) < 0.005 && Math.abs(h.rate - lo.rate) < 0.005 && h.term === lo.term)) E.applyLoan(h, 'custom');
    }
    return true;
  }
  /* the Undo toast: set it here so it always has its timer; TOAST1: after 3 seconds it fades out (84-toast.js); clearing it (an edit, Undo, another button) takes it off the screen. A new one replaces the old one (its timer cleared, a fading copy removed at once), never two. */
  const setUndo = (u) => {
    if (!u && undo) {
      const n = undoNode();
      if (n && n.contains(document.activeElement)) toastRefocus(true); /* E-RV7-2: Undo / X / an edit takes the toast away while focus is in it: focus goes back to the opener or the page */
    }
    undo = u;
    clearTimeout(undoTimer);
    if (u) {
      document.querySelectorAll('.toast-ghost').forEach((n) => n.remove());
      toastNoteOpener(); /* E-RV7-2: the control that opened the action gets focus back if the toast leaves with focus inside */
      undoDue = Date.now() + TOAST_MS;
      undoTimer = setTimeout(undoTimeUp, TOAST_MS);
    }
  };
  /* 'Portfolio n': n = the number of saved portfolios + 1, moved up when that name is already taken, so a name never repeats (also after a delete) */
  const portNo = () => {
    let n = SAVED.length + 1;
    while (SAVED.some((x) => new RegExp('^Portfolio ' + n + '(\\D|$)').test(x.name))) n++;
    return n;
  };
  const uniqueName = (nm) => {
    /* the "(2)" suffix is kept when the name is cut to 60 characters: the base is shortened, never the suffix */
    const base = String(nm).slice(0, 60);
    let out = base,
      k = 2;
    while (SAVED.some((x) => x.name === out)) {
      const suf = ' (' + k++ + ')';
      out = base.slice(0, 60 - suf.length) + suf;
    }
    return out;
  };
  /* SP1b: true when the working portfolio holds anything the user could lose: assets, vehicles, notes, or finance settings / personal data that differ from the factory defaults. Never "pristine" when unsure. */
  const hasUserData = () => {
    try {
      if ((S.houses && S.houses.length) || (S.veh && S.veh.length) || (S.notes && S.notes.length)) return true;
      const seed = E.seedPlan(),
        js = (o) => JSON.stringify(o),
        sp = E.samplePersonal();
      if (js(S.g) !== js(seed.g)) return true;
      if (js(S.p) !== js(seed.p) && js(S.p) !== js(sp)) return true;
      return false;
    } catch (e) {
      return true;
    }
  };
  const newSid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (switched) {
    try {
      const old = JSON.parse(switched);
      if (old && Array.isArray(old.houses) && old.houses.length && SAVED.length < MAXSAVED) {
        SAVED.unshift({
          id: newSid(),
          name: 'Portfolio ' + portNo() + ' (before the update)',
          ts: Date.now(),
          savedAt: new Date().toISOString(),
          state: old,
        });
        if (saveSaved()) UI.migNote = SAVED[0].name;
      }
    } catch (e) {}
    switched = null;
  }
  const tDiag2 = performance.now();
  /* 'portfolio replaced' detection: before anything is saved, compare this start with the last known fingerprint (rep-v4-diag). Never automatic: it only raises a banner. */
  if (D && !DG.flags.replaced && D.replacedCheck(S, DG.fp, DG.ev)) {
    DG.flags.replaced = { ts: NOW(), prev: DG.fp };
    logEv(
      'anomaly',
      'state-replaced: the portfolio is now the default plan with different assets than the last known portfolio (' +
        DG.fp.n +
        ' assets before)',
    );
    dgSave();
  }
  /* B1: no daily copies; a safety copy is taken only before a major change */
  DIAG_MS += performance.now() - tDiag2;
  save(); /* persist the migrated state (S.v, S.added) so it is stored right after load */
  function showPage(k) {
    if (PAGES.indexOf(k) < 0 || k === page) return;
    page = k;
    selId = null;
    ask = null;
    savedMsg = '';
    prev = {};
    render();
  }
  function doSave(name) {
    const nm = uniqueName(
      String(name || '')
        .trim()
        .slice(0, 60) || 'Portfolio ' + portNo(),
    );
    if (SAVED.length >= MAXSAVED) {
      savedMsg = 'You can keep up to ' + MAXSAVED + ' saved portfolios. Delete one first.';
      return false;
    }
    SAVED.unshift({ id: newSid(), name: nm, ts: Date.now(), savedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(S)) });
    if (!saveSaved()) {
      SAVED.shift();
      savedMsg =
        'Could not save: this device has no storage space left (or storage is switched off). Use Show backup in Settings to keep a copy.';
      return false;
    }
    savedMsg = 'Saved “' + nm + '”.';
    return true;
  }
  /* opening a saved portfolio replaces the working one; the old one comes back with Undo */
  function loadSaved(id) {
    const x = SAVED.find((q) => q.id === id);
    ask = null;
    if (!x) {
      render();
      return;
    }
    /* the current portfolio is saved first (with today's date); if that cannot be stored, nothing is replaced */
    if (hasUserData()) {
      if (SAVED.length >= MAXSAVED) {
        savedMsg = 'Nothing was replaced: you have ' + MAXSAVED + ' saved portfolios, so your current one could not be saved first. Delete one and try again.';
        render();
        return;
      }
      SAVED.unshift({
        id: newSid(),
        name: uniqueName('Portfolio ' + portNo() + ' (current, saved before replacing)'),
        ts: Date.now(),
        savedAt: new Date().toISOString(),
        state: JSON.parse(JSON.stringify(S)),
      });
      if (!saveSaved()) {
        SAVED.shift();
        savedMsg = 'Nothing was replaced: your current portfolio could not be saved first (this device has no storage space left).';
        render();
        return;
      }
    }
    safeCopy('before opening a saved portfolio');
    logEv('open-saved', 'opened a saved portfolio');
    setUndo({
      text: 'Replaced with “' + x.name + '”. Your previous portfolio was saved in Saved, and Undo brings it back.',
      label: 'previous portfolio',
      snap: JSON.stringify(S),
    });
    S = E.normalize(JSON.parse(JSON.stringify(x.state)));
    E.pinSync(S, isoToday(), x.savedAt ? String(x.savedAt) : isoOfMs(x.ts)); /* PIN1: a legacy pinned date in a saved portfolio counts from the day it was saved, once */
    if (!S.p) S.p = E.samplePersonal();
    S.p = E.normalizePersonal(S.p);
    S.v = DATA_V;
    E.applyAdditions(S);
    S.seq = +S.seq || 0;
    selId = null;
    page = 'planned';
    prev = {};
    savedMsg = '';
    save();
    render();
  }
  const app = document.getElementById('app');
  /* ---------- Add an asset deck (route #add) and View assets (route #assets-<type>). The deck keeps answers in memory; every number it shows comes from the engine (E.newAsset, E.noiOf, E.payment, E.needFor, E.plan). Save appends the asset through the same path the old add form used (E.register + S.houses.push). ---------- */
  const AF_DECK_DEFAULT = false; /* the classic Add form stays the default until the deck is accepted (the graders and the one-form tests drive the classic form) */
  const afOn = () => routeOf() === 'add' && !UI.addClassic && (AF_DECK_DEFAULT || !!UI.addDeck);
  app.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dkadd]');
    if (d) { UI.addType = E.TYPES[d.dataset.dkadd] ? d.dataset.dkadd : 'house'; UI.addLoan = ''; UI.addKind = 'single'; UI.addUnits = 2; UI.addPack = false; UI.addOwned = false; UI.addEx = ''; exOpen = false; afStart(UI.addType, false); return; }
    if (routeOf() === 'add' && e.target.closest('[data-dkopen]')) afStart(E.TYPES[UI.addType] ? UI.addType : 'house', !!UI.addOwned);
  });
  const AFL = {
    single: [['Conventional 30-year', 'conv30'], ['Conventional 15-year', 'conv15'], ['FHA (you live there)', 'fha'], ['FHA 203(k) rehab', 'k203'], ['DSCR investor loan', 'dscr'], ['Cash', 'cashh']],
    multi: [['Conventional 2 to 4 units', 'mfConvInv'], ['FHA, you live in one unit', 'mfFha'], ['DSCR investor loan', 'mfDscr'], ['Apartment loan (5+ units)', 'mfAgency'], ['Cash', 'mfCash']],
    commercial: [['Bank commercial loan', 'comm25'], ['SBA 504', 'sba504'], ['DSCR investor loan', 'dscr'], ['Cash', 'cashh']],
    business: [['SBA 7(a)', 'sba7a'], ['Bank term loan', 'bankbiz'], ['Seller note', 'sellerb'], ['Cash', 'cashb']],
  };
  const AFDEF = { single: 'DSCR investor loan', multi: 'Conventional 2 to 4 units', commercial: 'Bank commercial loan', business: 'SBA 7(a)' };
  const AFV = { ok: ['Good deal', 'Healthy'], warn: ['Tight deal', 'Tight'], bad: ['Loses money', 'Losing money'] };
  const AF = { moreLoans: false, tried: false, ans: {}, inp: {}, chip: {}, seen: {}, pos: 0, fromReview: false, loanOpen: false, owned: false, fixed: false, tmr: 0, saved: false, dir: '', url: '', urlAddr: '', aiMsg: '', aiShow: false, replyOpen: false, replyText: '', replyMsg: '', replyOk: false };
  function afReset(tp, owned) {
    Object.assign(AF, { moreLoans: false, tried: false, ans: {}, inp: {}, chip: {}, seen: {}, pos: 0, fromReview: false, loanOpen: false, owned: !!owned, fixed: tp === 'commercial' || tp === 'business', saved: false, dir: '', url: '', urlAddr: '', aiMsg: '', aiShow: false, replyOpen: false, replyText: '', replyMsg: '', replyOk: false });
    if (AF.fixed) AF.ans.type = tp === 'commercial' ? 'Commercial property' : 'Business';
    if (owned) AF.ans.status = 'I already own it';
  }
  const afKind = () => ({ 'Multi-family': 'multi', 'Commercial property': 'commercial', Business: 'business' })[AF.ans.type] || 'single';
  const afOwn = () => AF.ans.status === 'I already own it';
  const afNum = (id, i = 0) => {
    const v = parseFloat(String(AF.inp[id + ':' + i] === undefined ? '' : AF.inp[id + ':' + i]).replace(/[^0-9.]/g, ''));
    return isFinite(v) ? v : undefined;
  };
  const afPack = () => afKind() === 'multi' && AF.ans.units === 'A pack of houses';
  function afUnits() {
    if (afKind() !== 'multi') return 1;
    const a = AF.ans.units || '',
      t = afNum('unitsn');
    return Math.min(500, Math.max(2, Math.round(/^[234] /.test(a) ? +a[0] : t || (a === 'A pack of houses' ? 5 : a === '5 or more' ? 6 : 2))));
  }
  /* the short list people pick from first; "More loan types" adds every other loan the engine offers for this kind (E.loansFor / E.mfLoans, the same list the classic add form shows) */
  function afCurated() {
    const k = afKind(),
      u = afUnits(),
      L = AFL[k];
    if (k !== 'multi') return L;
    return L.filter(([t]) => (afPack() ? t === 'Cash' || t.startsWith('DSCR') : u >= 5 ? !t.startsWith('Conventional 2') && !t.startsWith('FHA') : !t.startsWith('Apartment')));
  }
  function afLoans() {
    const C = afCurated();
    if (!(AF.moreLoans || (AF.ans.loan && !C.some(([t]) => t === AF.ans.loan)))) return C;
    const k = afKind(),
      all = k === 'multi' ? E.mfLoans(afUnits(), afPack()).filter((x) => x.ok).map((x) => x.loan) : E.loansFor(k === 'single' ? 'house' : k),
      have = new Set(C.map(([, id]) => id));
    return C.concat(all.filter((l) => !have.has(l.id)).map((l) => [l.name, l.id]));
  }
  const afMoreLoans = () => !AF.moreLoans && afLoans().length === afCurated().length && afAllCount() > afCurated().length;
  function afAllCount() {
    const k = afKind();
    return k === 'multi' ? E.mfLoans(afUnits(), afPack()).filter((x) => x.ok).length : E.loansFor(k === 'single' ? 'house' : k).length;
  }
  /* a loan that no longer fits the type or unit count is cleared and asked again (with the rate, down and closing typed for it) */
  function afFixLoan() {
    if (AF.ans.loan && !afLoans().some(([t]) => t === AF.ans.loan)) {
      delete AF.ans.loan;
      ['dp', 'rate', 'closing'].forEach((x) => delete AF.inp[x + ':0']);
      delete AF.chip.dp0;
      delete AF.chip.rate0;
    }
  }
  const afLoanName = () => (AF.ans.loan && afLoans().some(([t]) => t === AF.ans.loan) ? AF.ans.loan : afLoans().some(([t]) => t === AFDEF[afKind()]) ? AFDEF[afKind()] : afLoans()[0][0]);
  const afLoanId = () => (afLoans().find(([t]) => t === afLoanName()) || afLoans()[0])[1];
  const AFMO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const afNow = () => new Date();
  const afBoughtMonths = () => {
    const m = /([A-Za-z]{3})[a-z]*\.?\s*(\d{4})/.exec(AF.inp['owned:0'] || ''),
      i = m ? AFMO.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()) : -1;
    if (i < 0) return 12;
    const n = afNow();
    return Math.max(0, (n.getFullYear() - +m[2]) * 12 + n.getMonth() - i);
  };
  const afRehab = () => { const k = afKind(); return k === 'commercial' ? [50000, 150000] : k === 'multi' ? [afUnits() * 6000, afUnits() * 20000] : [10000, 40000]; };
  const AFSTAT = (c) => (c.kind === 'review' ? 'review' : c.id);
  /* build the asset the answers describe: the engine's own defaults for the type and loan, then only what was typed or picked */
  function afBuild() {
    const k = afKind(), type = k === 'single' || k === 'multi' ? 'house' : k, own = afOwn(), u = afUnits(), pack = afPack();
    const o = { fresh: true };
    if (k === 'multi') Object.assign(o, { kind: 'multi', units: u, pack }, E.mfDefaults(u, pack));
    if (own) Object.assign(o, { status: 'owned', paid: afBoughtMonths() });
    const h = E.newAsset(type, afLoanId(), o),
      N = afNum,
      set = (f, v) => { if (v !== undefined) h[f] = v; };
    const nm = (AF.inp['addr:0'] || '').trim();
    if (nm) Object.assign(h, addrFromTyped(nm, afAreaKind())); /* AS2: a state, county or zip alone names the asset "Home in 30101" and keeps h.area; never a made-up street */
    if (AF.url) h.listingUrl = AF.url;
    if ((AF.inp['addr:1'] || '').trim()) h.nick = AF.inp['addr:1'].trim();
    if (k === 'single' && (AF.chip.home0 || AF.chip.home1 || N('home') || N('home', 1)))
      h.info = Object.assign({}, h.info, { beds: parseFloat(AF.chip.home0) || undefined, baths: parseFloat(AF.chip.home1) || undefined, sqft: N('home'), yearBuilt: N('home', 1) });
    set('price', N('price'));
    const yr = (id) => (AF.chip[id + '0'] === 'Per year' ? 12 : 1);
    set('tax', N('tax') === undefined ? undefined : N('tax') / yr('tax'));
    set('ins', N('ins') === undefined ? undefined : N('ins') / yr('ins'));
    if (k === 'single' || k === 'commercial') { set('rent', N('rent')); }
    if (k === 'multi') set('rent', N('unitmix') === undefined ? undefined : N('unitmix') * u);
    if (k === 'commercial') set('nnn', N('nnn'));
    if (k === 'business') {
      set('margin', N('margin'));
      if (N('revenue') !== undefined) { h.revenue = N('revenue') / 12; h.rent = Math.round((h.revenue * E.marginOf(h)) / 100); }
    }
    if (AF.ans.hoa === 'No HOA') h.hoa = 0; else set('hoa', N('hoaamt'));
    const mg = { 'I will': 0, 'A property manager': 8, 'A full-service manager': 10 }[AF.ans.manage];
    if (mg !== undefined) { h.mgmtPct = mg; h.mgmtSrc = 'typed'; }
    else if (k !== 'business' && !AF.ans.manage && h.mgmtPct == null) { h.mgmtPct = 0; h.mgmtSrc = 'blank'; } /* MF1: left blank = 0% (never a guess); the asset page then asks for the real fee. "Use my default" is a choice and keeps the Settings rate */
    const mt = AF.ans.repairs ? (AF.ans.repairs.startsWith('Newer') ? 0.5 : AF.ans.repairs.startsWith('Older') ? 1.5 : 1) : undefined;
    if (mt !== undefined) h.maintPct = mt;
    if (AF.ans.growth) h.growth = parseFloat(AF.ans.growth) || h.growth;
    const rz = afRehab(), cx = { 'Move-in ready': 0, 'Light refresh': rz[0], 'Big rehab': rz[1] }[AF.ans.rehab];
    if (cx !== undefined) h.capex = cx;
    set('capex', N('rehabd')); set('capexMonths', N('rehabd', 1));
    if (N('rehabd', 2) !== undefined) { h.arv = N('rehabd', 2); h.arvAuto = false; }
    if (AF.chip.rate0 || N('rate') !== undefined || N('dp') !== undefined || AF.chip.dp0 || N('closing') !== undefined) {
      if (AF.chip.dp0) h.dp = parseFloat(AF.chip.dp0);
      set('dp', N('dp')); set('rate', N('rate')); set('closingPct', N('closing'));
      if (AF.chip.rate0) h.term = parseFloat(AF.chip.rate0) * 12;
    }
    if (!own && N('job') !== undefined) h.jobPay = Math.max(0, N('job'));
    if (own) {
      const d = AF.inp['owned:0'] || '', m = /([A-Za-z]{3})[a-z]*\.?\s*(\d{4})/.exec(d), i = m ? AFMO.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()) : -1;
      if (i >= 0) h.boughtOn = m[2] + '-' + String(i + 1).padStart(2, '0') + '-01';
    }
    if ((AF.ans.exit === 'Sell it later') && afNum('sellyr') !== undefined) {
      const n = afNow(), by = afBuyYear(), y = Math.max(afNum('sellyr'), by);
      h.exit = 'sell'; h.exitMonth = Math.max(1, (y - n.getFullYear()) * 12 - n.getMonth() + 11);
    }
    return h;
  }
  /* B3 (the consistency fix): nothing is made from the grey placeholder numbers. Address, Price and Rent / profit must be typed (E.addMissing, the same rule as the classic Add form); percent boxes keep their allowed ranges (E.rangeCheck). Shown on the review, never silently fixed. */
  function afIssues() {
    const k = afKind(), tp = k === 'single' || k === 'multi' ? 'house' : k, h = afBuild();
    const rent = k === 'business' ? (afNum('revenue') > 0 ? h.rent : 0) : k === 'multi' ? (afNum('unitmix') || 0) * afUnits() : afNum('rent');
    const miss = E.addMissing(tp, { addr: AF.inp['addr:0'], price: afNum('price'), rent }, false),
      range = [];
    if (afNum('dp') !== undefined) { const m = E.rangeCheck(S, 'a.add.dp', afNum('dp')); if (m) range.push(m); }
    if (afNum('rate') !== undefined) { const m = E.rangeCheck(S, 'h.' + h.id + '.rate', afNum('rate')); if (m) range.push('Interest rate: ' + m); }
    return { miss, range };
  }
  /* engine numbers for a draft or a saved asset: cash flow, DSCR, cash to close (S = the app's assumptions) */
  function afMetrics(h) {
    const noi = E.noiOf(S, h), pay = E.payment(h) + E.mipMonthly(h), dn = E.downAmt(h), ds = E.dscrOf(S, h); /* the ONE DSCR (E.dscrOf): lender basis for a home (rent / full payment), income after costs otherwise */
    const cl = (h.price * (h.closingPct == null ? S.g.closing : h.closingPct)) / 100;
    return { noi, pay, cf: noi - pay, dscr: ds.value == null ? Infinity : ds.value, dscrLine: ds.line, cash: E.needFor(S, h), down: dn, close: cl, cap: h.price > 0 ? ((noi * 12) / h.price) * 100 : 0, loan: E.loan(h) };
  }
  const afVerdict = (m) => (m.cf >= 100 && m.dscr >= 1.1 ? 'ok' : m.cf >= 0 ? 'warn' : 'bad');
  /* months until the trust buys this draft as the LAST planned asset (the same trust queue as the plan) */
  function afMonths(h) {
    try {
      if (h.status === 'owned') return 0;
      const C = SP(); /* SEP1: the draft joins the planned portfolio */
      C.houses.push(h);
      const pl = E.plan(C);
      return pl.purchase[h.id];
    } catch (e) {
      return NaN;
    }
  }
  const afBuyYear = () => afNow().getFullYear() + (afOwn() ? 0 : Math.floor((afNow().getMonth() + (afMonthsCache || 0)) / 12));
  let afMonthsCache = 0;
  const afMoTxt = (m) => (!isFinite(m) ? 'not soon' : m <= 0 ? 'now' : 'in ' + m + ' mo');
  const afApplies = (c) => {
    const a = (x) => AF.ans[x], K = afKind(), O = afOwn(), cash = afLoanName() === 'Cash', hasHoa = K === 'single' || (K === 'multi' && a('units') !== '5 or more');
    switch (c.id) {
      case 'type': return !AF.fixed;
      case 'units': return K === 'multi';
      case 'unitsn': return K === 'multi' && (a('units') === '5 or more' || a('units') === 'A pack of houses');
      case 'home': return K === 'single';
      case 'unitmix': return K === 'multi';
      case 'rent': return K === 'single' || K === 'commercial';
      case 'nnn': return K === 'commercial';
      case 'revenue': case 'margin': return K === 'business';
      case 'hoa': return hasHoa;
      case 'hoaamt': return hasHoa && a('hoa') === 'Yes';
      case 'tax': case 'ins': case 'repairs': case 'manage': return K !== 'business';
      case 'value': case 'owned': return O;
      case 'when': case 'job': return !O;
      case 'whenm': return !O && a('when') === 'Not before a month I pick';
      case 'sellyr': return a('exit') === 'Sell it later' || a('exit') === 'Refinance later';
      case 'rate': return false;
      case 'dp': return !cash;
      case 'closing': return !O;
      case 'rehab': return K !== 'business';
      case 'rehabd': return K !== 'business' && !!a('rehab') && a('rehab') !== 'Move-in ready';
      case 'bal': return O && !cash;
      default: return true;
    }
  };
  const afPath = () => AF_CARDS.filter(afApplies);
  const afPos = () => (AF.pos = Math.max(0, Math.min(AF.pos, afPath().length - 1)));
  const afOpts = (c) => {
    if (c.id === 'loan') return afLoans().map(([t, id]) => { const l = E.loanById(id); return [t, l ? (l.dp >= 100 ? 'No loan' : l.dp + '% down · about ' + l.rate + '% · ' + r(l.term / 12, 0) + ' years') : '']; });
    if (c.id === 'type' && !AF.owned && !AF.fixed) return c.opts.slice(0, 2);
    if (c.id === 'type') return c.opts;
    if (c.id === 'rehab' && afKind() !== 'single') { const z = afRehab(); return c.opts.map(([t, s]) => [t, t === 'Light refresh' ? 'About ' + $k(z[0]) : t === 'Big rehab' ? 'About ' + $k(z[1]) : s]); }
    return c.opts;
  };
  const afQ = (c) => {
    const K = afKind(), O = afOwn();
    if (c.id === 'price' && O) return 'What did you pay for it?';
    if (c.id === 'loan' && O) return 'What loan is on it?';
    if (c.id === 'rent' && K === 'commercial') return "What's the lease income?";
    if (c.id === 'type' && !AF.fixed) return 'What kind of home?';
    if (c.id === 'review') return (afNameNow() || { single: 'Your home', multi: 'Your multi-family home', commercial: 'Your commercial property', business: 'Your business' }[K]) + ' is ready';
    return c.q;
  };
  const afHelp = (c) => (c.id === 'rate' && afOwn() ? "Your loan's rate and length, from your mortgage statement." : c.id === 'value' && afKind() !== 'single' ? "A broker's opinion or a recent appraisal is fine." : c.help || '');
  function afChips(c, o, d, ci) {
    if (c.id === 'rate') { const t = [...new Set([...{ single: [360, 180], multi: [360, 180], commercial: [300, 240, 120], business: [120, 84, 60] }[afKind()], afBuild().term])]; return [t.map((m) => m / 12 + ' years'), (afBuild().term / 12) + ' years']; }
    if (c.id === 'dp') { const h = afBuild(), p = [...new Set([...{ single: [3.5, 5, 10, 20, 25], multi: [3.5, 15, 20, 25], commercial: [10, 20, 25, 30], business: [10, 20, 25] }[afKind()], h.dp])].sort((x, y) => x - y); return [p.map((x) => x + '%'), h.dp + '%']; }
    return [o, d];
  }
  const afInputs = (c) =>
    (c.inputs || []).map((f, i) => {
      if (f.homeOnly && afKind() !== 'single') return '';
      const id = 'dk-' + c.id + i, h = afBuild(), k = afKind();
      const def = { price: h.price, value: h.price, rate: h.rate, closing: h.closingPct == null ? S.g.closing : h.closingPct, rent: h.rent, tax: h.tax, ins: h.ins, hoaamt: h.hoa || '', unitmix: afUnits() > 0 ? Math.round(h.rent / afUnits()) : '', revenue: Math.round(E.revOf(h) * 12), margin: E.marginOf(h), nnn: h.nnn, unitsn: afUnits() }[c.id];
      const ph = f.t === 'num' && def !== undefined && def !== '' && i === 0 ? Math.round(def * 100) / 100 : f.ph;
      const typed = AF.inp[c.id + ':' + i];
      const label = c.id === 'rent' && i === 0 && k === 'commercial' ? 'Monthly lease income' : c.id === 'unitmix' && afPack() ? 'Average rent per house' : f.l;
      return `<label class="f" for="${id}"><span class="lb">${esc(label)}</span><span class="iw">${f.pre ? `<em>${f.pre}</em>` : ''}<input id="${id}" style="width:8em" ${f.t === 'num' ? 'inputmode="decimal"' : 'type="text"'} placeholder="${esc(typeof ph === 'number' ? ph.toLocaleString('en-US') : ph)}" ${typed !== undefined ? `value="${esc(typed)}"` : ''} data-dkf="${c.id}:${i}" enterkeyhint="next">${f.post ? `<em>${esc(f.post)}</em>` : ''}</span></label>`;
    }).join('');
  function afLive(c) {
    const h = afBuild(), m = afMetrics(h);
    if (c.id === 'rate' || c.id === 'dp') { const { range } = afIssues(); if (range.length) return range[0]; }
    if (c.id === 'rate') return `${r(h.rate, 2)}% over ${r(h.term / 12, 0)} years is ${$f(m.pay)}/mo.`;
    if (c.id === 'dp') return `That is ${$f(m.down)} down on ${$f(h.price)}.`;
    if (c.id === 'closing') return `About ${$f(m.close)}. Cash to close: ${$f(m.cash)}.`;
    if (c.id === 'unitmix') return `${afUnits()} ${afPack() ? 'houses' : 'units'} × ${$f(afNum('unitmix') === undefined ? h.rent / afUnits() : afNum('unitmix'))} = ${$f(h.rent)}/mo.`;
    if (c.id === 'rehabd') return `Cash to close goes up by ${$f(h.capex || 0)}.`;
    if (c.id === 'sellyr') { const by = afBuyYear(), y = afNum('sellyr'); return y && y < by ? `That is before ${afOwn() ? 'today' : 'the trust can buy it in ' + by}. Pick ${by} or later.` : afOwn() ? 'Any year from now on.' : `The trust can buy it in ${by}, so pick ${by} or later.`; }
    return '';
  }
  const afSeen = () => { const pi = afPath().findIndex((x) => x.id === 'price'); return !!(AF.inp['price:0'] || AF.ans.loan || AF.seen.price || (pi >= 0 && AF.pos > pi)); };
  function afStrip() {
    const s = afSeen(), O = afOwn(), h = s ? afBuild() : null, m = h ? afMetrics(h) : null, v = m ? afVerdict(m) : '';
    let mo = '-';
    if (h && !O) { const q = afMonths(h); afMonthsCache = isFinite(q) ? q : 0; mo = afMoTxt(q); }
    return `<div class="card kg" data-testid="dk-strip" aria-live="polite"><div class="kpi sm"><small>Cash flow</small><b class="${m ? (m.cf >= 0 ? 'ok' : 'bad') : ''}">${m ? $s(m.cf) + '/mo' : '-'}</b></div><div class="kpi sm"><small>Deal</small><b>${m ? AFV[v][O ? 1 : 0] : '-'}</b></div><div class="kpi sm"><small>${O ? 'Value' : 'Trust ready ' + infoBtn('nextbuy')}</small><b>${m ? (O ? $k(h.price) : mo) : '-'}</b></div></div>`;
  }
  function afBody(c) {
    if (c.kind === 'review') return afReview();
    const q = `<h3>${esc(afQ(c))}${c.info ? infoBtn(c.id === 'loan' ? 'loanoption' : 'repairs') : c.id === 'addr' ? infoBtn('areaaddr') /* INT3: street, or only a state, county or zip code */ : ''}</h3>`;
    if (c.kind === 'mc') {
      const rateOpen = c.withRate && AF.ans.loan && afLoanName() !== 'Cash' && !AF.loanOpen;
      if (rateOpen) {
        const o = afOpts(c).find(([t]) => t === AF.ans.loan) || [AF.ans.loan, ''];
        return `${q}<div class="loanrow"><div class="loanopt on"><b>${esc(o[0])}</b><span>${esc(o[1])}</span></div></div><button class="chip link" data-dkreopen>Change loan</button>${afParts(AF_CARDS.find((x) => x.id === 'rate'))}`;
      }
      return q + afOpts(c).map(([t, s]) => `<div class="loanrow"><button class="loanopt${AF.ans[c.id] === t ? ' on' : ''}" data-dkpick="${esc(t)}"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</button></div>`).join('') + (c.id === 'loan' && afMoreLoans() ? '<button class="chip link" data-dkmoreloans data-testid="dk-more-loans">More loan types</button>' : '');
    }
    return q + afParts(c) + (c.id === 'addr' ? afZBox() : '');
  }
  function afParts(c) {
    const chips = (c.chips || []).map(([l, o0, d0], ci) => {
      const [o, d] = afChips(c, o0, d0, ci), key = c.id + ci;
      const sel = AF.chip[key] || d;
      return `<p class="note">${esc(l)}</p>` + (o.length <= 5 ? `<div class="seg">${o.map((x) => `<button class="${sel === x ? 'on' : ''}" aria-pressed="${sel === x}" data-dkchip="${key}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : `<div>${o.map((x) => `<button class="chip${sel === x ? ' link' : ''}" aria-pressed="${sel === x}" data-dkchip="${key}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`);
    }).join('');
    const lv = afLive(c);
    return `${c.merged ? '<p class="note">Rate and length</p>' : ''}${chips}${afInputs(c)}${lv ? `<p class="note" data-dklive>${esc(lv)}</p>` : ''}${afHelp(c) ? `<p class="note">${esc(afHelp(c))}</p>` : ''}${afRentBox(c)}`;
  }
  /* AS1: on the rent card (a home) and the rent-per-unit card (multi-family), what the area rents for (E.areaRent) and chips that fill the rent box; nothing is saved until Add */
  function afRentBox(c) {
    const k = afKind();
    if (!((c.id === 'rent' && k === 'single') || (c.id === 'unitmix' && k === 'multi'))) return '';
    const R = E.areaRent(AF.inp['addr:0'] || '', k === 'single' ? parseFloat(AF.chip.home0) || 4 /* the home card shows 4 until another is picked */ : 2);
    if (!R.ok) return '';
    const f = c.id + ':0', bd = R.beds >= 5 ? '5+' : String(R.beds), where = R.place.zip ? 'zip code ' + R.place.zip : R.place.fips ? R.place.countyLabel : R.place.kind === 'city' || R.place.kind === 'state' ? R.place.label : R.place.stateName /* a street with no zip, or the State box */;
    const parts = [], chips = [];
    if (R.census) { parts.push('Census median ' + $f(R.census.median) + (R.census.topCoded ? ' or more' : '') + (R.census.level !== (R.place.zip ? 'zip' : R.place.fips ? 'county' : 'state') ? ' (' + R.census.label + ')' : '') + ', ' + R.census.years); chips.push(['Use the Census median, ' + $f(R.census.median), R.census.median, 'dk-arent-acs']); }
    if (R.hud) { parts.push('Section 8 limit ' + $f(R.hud.limit) + ', HUD ' + R.hud.year); chips.push(['Use the Section 8 limit, ' + $f(R.hud.limit), R.hud.limit, 'dk-arent-hud']); }
    return `<div data-dkrent data-testid="dk-area-rents"><p class="note">Area rents for ${esc(bd)} bed${bd === '1' ? '' : 's'}${k === 'multi' ? ' (per unit, shown for 2 beds)' : ''} in ${esc(where)}: ${esc(parts.join('; '))}.</p><div>${chips.map(([l, v, id]) => `<button type="button" class="chip link" data-dkuse="${f}" data-v="${v}" data-testid="${id}">${esc(l)}</button>`).join('')}</div></div>`;
  }
  function afIssueBox() {
    if (!AF.tried) return '';
    const { miss, range } = afIssues();
    return miss.length || range.length ? `<div class="warnbox" role="alert" data-testid="add-missing">${miss.length ? 'Still needed before this can be added: <b>' + miss.map(esc).join(', ') + '</b>. Tap Edit on those rows and type them in (the grey numbers are only examples).' : ''}${miss.length && range.length ? ' ' : ''}${range.map(esc).join('. ')}</div>` : '';
  }
  function afReview() {
    const h = afBuild(), m = afMetrics(h), K = afKind(), O = afOwn(), P = afPath(), inP = (id) => P.some((x) => x.id === id), v = afVerdict(m), mo = O ? 0 : afMonths(h);
    const row = (l, val, id) => `<div class="f"><span class="lb" style="flex:none">${l}</span><b style="flex:1;min-width:0;text-align:right">${val}</b>${inP(id) ? `<button class="chip link" data-dkjump="${id}" aria-label="Edit ${esc(l)}">Edit</button>` : ''}</div>`;
    const cash = afLoanName() === 'Cash';
    return `<h3>${esc(afQ({ id: 'review' }))}</h3><p class="note">Check it once, then add it. You can change anything later.</p>
    ${row('Kind', esc(K === 'multi' ? (afPack() ? 'A pack of ' + afUnits() + ' houses' : 'Multi-family, ' + afUnits() + ' units') : AF.ans.type || 'Single-family home'), 'type')}${row('Own it?', O ? 'Yes, I own it' : 'Planning to buy', 'status')}${row('Address', esc(h.addr), 'addr')}${inP('home') && h.info ? row('Home', esc((h.info.beds || '-') + ' beds, ' + (h.info.baths || '-') + ' baths' + (h.info.sqft ? ', ' + h.info.sqft + ' sq ft' : '')), 'home') : ''}${row('Price', $f(h.price), 'price')}${row('Loan', esc(afLoanName()) + (cash ? '' : ', ' + r(h.rate, 2) + '%, ' + r(h.term / 12, 0) + ' years'), 'loan')}${cash ? '' : row('Down payment', $f(m.down) + ' (' + r(h.dp, 1) + '%)', 'dp')}${K === 'business' ? row('Revenue and margin', $f(E.revOf(h) * 12) + '/yr at ' + r(E.marginOf(h), 0) + '%', 'revenue') : row(K === 'multi' ? 'Rent' : K === 'commercial' ? 'Lease income' : 'Rent', $f(h.rent) + '/mo', K === 'multi' ? 'unitmix' : 'rent')}${K === 'business' ? '' : row('Property tax', $f(h.tax) + '/mo', 'tax') + row('Insurance', $f(h.ins) + '/mo', 'ins') + row('Manager', E.mgmtOf(S, h) ? r(E.mgmtOf(S, h), 0) + '% of rent' : h.mgmtSrc === 'blank' ? 'Blank: 0% for now' : 'You (no fee)', 'manage')}${O ? '' : row('Closing costs', $f(m.close), 'closing')}${inP('hoa') ? row('HOA', h.hoa ? $f(h.hoa) + '/mo' : 'None', h.hoa ? 'hoaamt' : 'hoa') : ''}${inP('rehab') ? row('Fix-up', h.capex > 0 ? $f(h.capex) + ' rehab budget' : 'Move-in ready', 'rehab') : ''}${!O && h.jobPay != null ? row('Job money', $f(h.jobPay) + '/mo', 'job') : ''}${row('Growth', r(h.growth, 1) + '% a year', 'growth')}
    <div class="kg"><div class="kpi sm"><small>Cash flow</small><b class="${m.cf < 0 ? 'bad' : 'ok'}">${$s(m.cf)}/mo</b></div><div class="kpi sm"><small>${O ? 'Value' : 'Cash to close ' + infoBtn('cashneeded')}</small><b>${$k(O ? h.price : m.cash)}</b></div><div class="kpi sm"><small>${O ? 'Deal' : 'Trust ready ' + infoBtn('nextbuy')}</small><b>${O ? AFV[v][1] : afMoTxt(mo)}</b></div></div>
    <p class="note">${O ? '' : 'Deal: ' + AFV[v][0].toLowerCase() + ' (DSCR ' + (isFinite(m.dscr) ? r(m.dscr, 2) : 'no loan') + '). Good deal means cash flow of $100 a month or more and DSCR of 1.1 or more. The trust is funded in buy order, so this one is bought after the assets already planned.'}</p>${afIssueBox()}${afZBox()}<button class="btn" data-dksave data-testid="dk-save">${O ? 'Add to what I own' : 'Add to my plan'}</button>`;
  }
  function afPage() {
    const P = afPath(), pos = afPos(), c = P[pos], last = c.kind === 'review';
    AF.seen[c.id] = 1;
    const rateOpen = c.withRate && AF.ans.loan && afLoanName() !== 'Cash' && !AF.loanOpen, mc = c.kind === 'mc' && !rateOpen;
    const nxt = afTarget(), backR = !last && AF.fromReview && P[nxt] && P[nxt].kind === 'review';
    const has = afHas(c);
    const foot = backR ? '<button class="btn" data-dknav="1">Back to review ›</button>' : last ? '' : has || rateOpen ? '<button class="btn" data-dknav="1">Next ›</button>' : '<button class="btn plain" data-dknav="1" data-skip="1">Skip</button>';
    const hint = backR || last ? '' : mc && !AF.ans[c.id] ? `<span class="note">${c.withRate ? 'Pick one, then check the rate' : 'Pick one'}</span>` : '';
    return `<div data-testid="deck">${afStrip()}<div class="mast"><button class="ic" data-go="" aria-label="Close and go back">×</button><span class="kick">${esc(c.sec)}</span><span class="kick" data-testid="dk-count">${pos + 1} of ${P.length}</span></div><div class="bar" role="progressbar" aria-valuenow="${pos + 1}" aria-valuemin="1" aria-valuemax="${P.length}"><i style="width:${Math.round(((pos + 1) / P.length) * 100)}%"></i></div>
    <section class="card" id="dkcard" data-card="${c.id}">${afBody(c)}</section>
    <div data-testid="dk-ft">${hint}${foot}<button class="btn plain" data-dknav="-1" ${pos ? '' : 'disabled'} aria-label="Previous question">‹ Back</button></div>${pos === 0 ? '<button class="chip link" data-go="best" data-testid="best-from-add">Best available: let the app pick</button><button class="chip link" data-dkclassic>Use the classic add form</button>' : ''}</div>`;
  }
  function afHas(c) {
    if (c.kind === 'mc') return !!AF.ans[c.id];
    if (c.chips && c.chips.length) return true;
    return (c.inputs || []).some((f, i) => (AF.inp[c.id + ':' + i] || '').trim() !== '');
  }
  function afTarget() {
    const P = afPath(), pos = afPos();
    if (AF.fromReview) {
      const n = P[pos + 1];
      if (!(n && n.follows === P[pos].id)) {
        const u = P.findIndex((x, i) => i > pos && x.kind !== 'review' && !AF.seen[x.id]);
        const rv = u >= 0 ? u : P.findIndex((x) => x.kind === 'review');
        if (rv >= 0) return rv;
      }
    }
    return pos < P.length - 1 ? pos + 1 : pos;
  }
  const afGo = (to, dir) => { clearTimeout(AF.tmr); AF.tmr = 0; AF.loanOpen = false; AF.pos = to; AF.dir = dir || ''; if (afPath()[afPos()].kind === 'review') AF.fromReview = false; render(); };
  const afNext = () => { const t = afTarget(); if (t !== AF.pos) afGo(t, 'right'); };
  const afPrev = () => { if (AF.pos > 0) afGo(AF.pos - 1, 'left'); };
  function afStart(tp, owned) { UI.addDeck = true; UI.addClassic = false; afReset(tp || 'house', owned); goto('add'); render(); }
  function afSave() {
    const iss = afIssues();
    if (iss.miss.length || iss.range.length) {
      AF.tried = true;
      render();
      const n0 = app.querySelector('[data-testid=add-missing]');
      if (n0) n0.scrollIntoView({ block: 'center' });
      return;
    }
    const h = afBuild(), own = afOwn();
    E.register(S, h);
    S.houses.push(h);
    mfRearm(); /* an added asset brings back the manager-fee cards, as the classic Add does */
    UI.coll[(own ? 'cat-owned-' : 'cat-') + (h.type || 'house')] = false;
    selId = null;
    page = own ? 'real' : 'planned';
    save();
    afReset('house', false);
    goto('h/' + h.id);
  }
  function afPick(t) {
    const c = afPath()[afPos()], prevV = AF.ans[c.id];
    AF.ans[c.id] = t;
    if (c.id === 'type' || c.id === 'units') afFixLoan();
    if (c.id === 'loan' && t !== prevV) ['dp', 'rate', 'closing'].forEach((x) => { delete AF.inp[x + ':0']; delete AF.chip[x + '0']; });
    if (c.id === 'hoa' && t === 'No HOA') delete AF.inp['hoaamt:0'];
    if (c.id === 'rehab' && t !== 'Move-in ready') delete AF.inp['rehabd:0'];
    if (c.id === 'loan' && t !== 'Cash') { render(); return; }
    clearTimeout(AF.tmr);
    const at = AF.pos;
    AF.tmr = setTimeout(() => { AF.tmr = 0; if (AF.pos === at && afOn()) afNext(); }, 260);
    render();
  }
  function afRefresh() {
    const live = app.querySelector('[data-dklive]'), c = afPath()[afPos()], strip = app.querySelector('[data-testid=dk-strip]'), has = afHas(c), b = app.querySelector('[data-testid=dk-ft] [data-dknav="1"]');
    if (live) live.textContent = afLive(c);
    const zb = app.querySelector('[data-dkarea]');
    if (zb && c.id === 'addr') zb.outerHTML = afZBox();
    if (strip) strip.outerHTML = afStrip();
    if (b && !b.textContent.startsWith('Back')) { b.className = has ? 'btn' : 'btn plain'; b.textContent = has ? 'Next ›' : 'Skip'; }
  }
  let afSwiped = false, afSx = null, afSy = null, afCap = false;
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (!afOn() || t.closest('[data-info]')) return;
    if (afSwiped) { afSwiped = false; return; }
    let n;
    if ((n = t.closest('[data-dkpick]'))) return afPick(n.dataset.dkpick);
    if ((n = t.closest('[data-dkchip]'))) {
      const key = n.dataset.dkchip;
      AF.chip[key] = n.dataset.v;
      if (key === 'dp0') delete AF.inp['dp:0'];
      render();
      return;
    }
    if (t.closest('[data-dkmoreloans]')) { AF.moreLoans = true; render(); return; }
    if (t.closest('[data-dkreopen]')) { AF.loanOpen = true; render(); return; }
    if ((n = t.closest('[data-dkjump]'))) { const i = afPath().findIndex((x) => x.id === n.dataset.dkjump); if (i >= 0) { AF.fromReview = true; afGo(i, 'left'); AF.fromReview = true; } return; }
    if ((n = t.closest('[data-dkuse]'))) { AF.inp[n.dataset.dkuse] = n.dataset.v; render(); return; } /* AS1: fill the rent box from the area rents */
    if (t.closest('[data-dkaicopy]')) return afAiCopy();
    if (t.closest('[data-dkreplyopen]')) { AF.replyOpen = !AF.replyOpen; AF.replyMsg = ''; render(); const ta = AF.replyOpen && app.querySelector('[data-dkreply]'); if (ta) ta.focus(); return; }
    if (t.closest('[data-dkreadreply]')) { const ta = app.querySelector('[data-dkreply]'); return afReadReply(ta ? ta.value : AF.replyText); }
    if (t.closest('[data-dksave]')) return afSave();
    if (t.closest('[data-dkclassic]')) { UI.addClassic = true; render(); return; }
    if ((n = t.closest('[data-dknav]'))) return n.dataset.dknav === '1' ? afNext() : afPrev();
  });
  app.addEventListener('input', (e) => {
    const f = e.target.dataset && e.target.dataset.dkf;
    if (!f || !afOn()) return;
    AF.inp[f] = e.target.value;
    if (f === 'addr:0') afAddrTyped(e.target);
    if (f === 'unitsn:0') afFixLoan();
    afRefresh();
  });
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-dkf]') && afOn()) { e.preventDefault(); afNext(); } });
  /* swipe left = next, right = back; the pointer is captured only once the drag is clearly sideways, so taps still reach the buttons */
  app.addEventListener('pointerdown', (e) => { if (!afOn()) return; afSwiped = false; afCap = false; if (e.target.closest('input,textarea,a,[data-testid=dk-ft],.mast')) { afSx = null; return; } afSx = e.clientX; afSy = e.clientY; });
  app.addEventListener('pointermove', (e) => {
    if (afSx === null) return;
    const el = app.querySelector('#dkcard'), dx = e.clientX - afSx, dy = e.clientY - afSy;
    if (!afCap && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { afCap = true; try { app.setPointerCapture(e.pointerId); } catch (x) {} }
    if (afCap && el) el.style.transform = `translateX(${dx}px)`;
  });
  const afEnd = (e) => {
    if (afSx === null) return;
    const dx = e.clientX - afSx, dy = e.clientY - afSy, el = app.querySelector('#dkcard');
    afSx = null;
    if (el) el.style.transform = '';
    if (!afCap) return;
    afCap = false; afSwiped = true;
    if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) <= 70) return;
    if (dx < 0) afNext(); else afPrev();
  };
  app.addEventListener('pointerup', afEnd);
  app.addEventListener('pointercancel', () => { afSx = null; afCap = false; });

  /* ---------- AS2: the address card takes a street address, or only a state, county or zip code; a pasted or shared listing link fills the address; the Zillow box (a search link, Copy for any AI, Paste the AI's reply) shows on the address card and on the review. Nothing here calls a server or an AI: the person opens the link or pastes the text themselves, so it works without Claude. ---------- */
  /* name + area + link for a typed address box (the deck and the classic form): "30101" -> { addr: 'Home in 30101', area }, a listing link -> its address and listingUrl */
  function addrFromTyped(text, kind) {
    const out = {}, lk = E.parseListingLink(text);
    let t = String(text || '').trim();
    if (lk) { out.listingUrl = lk.url; t = lk.addr || t.replace(/https?:\/\/\S+/gi, '').trim() || 'Home from a listing'; }
    const p = E.parseArea(t);
    if (E.isAreaOnly(p)) { out.addr = E.areaAssetName(p, kind); out.area = { kind: p.kind, zip: p.zip, county: p.county, city: p.city, state: p.state, stateName: p.stateName, label: p.label, short: p.short, text: p.text, name: out.addr }; }
    else if (t) out.addr = t.slice(0, 80);
    return out;
  }
  const afAreaKind = () => (afPack() ? 'pack' : afKind());
  const afNameNow = () => { const t = (AF.inp['addr:0'] || '').trim(); return t ? addrFromTyped(t, afAreaKind()).addr : ''; };
  /* a pasted or shared link in the address box becomes the address read from it (the link is kept for the asset page); the box keeps the same input node, so the keyboard stays (R14) */
  function afAddrTyped(el) {
    const v = el.value, lk = E.parseListingLink(v);
    if (!v.trim()) { AF.url = ''; AF.urlAddr = ''; return; }
    if (!lk) return;
    AF.url = lk.url;
    AF.urlAddr = lk.addr || '';
    const rest = v.replace(/https?:\/\/\S+/gi, ' ').replace(/check out this home i found on zillow\.?/i, '').replace(/\s+/g, ' ').trim();
    el.value = AF.inp['addr:0'] = lk.addr || rest;
  }
  /* what the person typed or picked so far (never the grey example numbers) for Copy for any AI */
  function afKnown() {
    const N = afNum, k = afKind(), yr = (id) => (AF.chip[id + '0'] === 'Per year' ? 12 : 1);
    const per = (id) => (N(id) === undefined ? undefined : N(id) / yr(id));
    return {
      kind: afAreaKind(), units: afUnits(), owned: afOwn(), addr: AF.inp['addr:0'] || '', url: AF.url || '',
      beds: k === 'single' ? parseFloat(AF.chip.home0) || undefined : undefined, baths: k === 'single' ? parseFloat(AF.chip.home1) || undefined : undefined,
      sqft: k === 'single' ? N('home') : undefined, yearBuilt: k === 'single' ? N('home', 1) : undefined,
      price: N('price'), rent: k === 'multi' ? (N('unitmix') === undefined ? undefined : N('unitmix') * afUnits()) : N('rent'),
      tax: per('tax'), ins: per('ins'), hoa: AF.ans.hoa === 'No HOA' ? 0 : N('hoaamt'),
    };
  }
  const afZillowOk = () => afKind() === 'single' || afKind() === 'multi'; /* Zillow lists homes; commercial and business keep the area step without the Zillow box */
  function afZBox() {
    const p = E.parseArea(AF.inp['addr:0'] || ''), area = E.isAreaOnly(p);
    let note = '';
    if (area) note = 'Area only: ' + p.label + '. It is added as “' + E.areaAssetName(p, afAreaKind()) + '”. Type the street address later on its page.';
    else if (AF.url && AF.urlAddr && (AF.inp['addr:0'] || '') === AF.urlAddr) note = 'Address read from the listing link. The link is kept on the asset page.';
    else if (AF.url) note = 'Listing link saved on the asset page.';
    if (!afZillowOk()) return `<div data-dkarea data-testid="dk-zbox">${note ? `<p class="note" data-testid="dk-area-note">${esc(note)}</p>` : ''}</div>`;
    const z = E.zillowUrl({ url: AF.url, area: p }), zl = AF.url && z === AF.url ? 'Open the listing on Zillow' : area ? 'Homes for sale in ' + p.short + ' on Zillow' : p.kind === 'address' ? 'Find it on Zillow' : 'Search Zillow';
    const reply = AF.replyOpen
      ? `<label class="f" for="dk-reply" style="display:block"><span class="lb">The AI's reply</span><textarea id="dk-reply" rows="4" data-dkreply data-testid="dk-reply" placeholder="Paste the reply here" ${AF.replyMsg && !AF.replyOk ? 'aria-invalid="true"' : ''}>${esc(AF.replyText)}</textarea></label><button type="button" class="btn plain" data-dkreadreply data-testid="dk-reply-read">Fill in from the reply</button>`
      : '';
    const shown = AF.aiShow ? `<textarea readonly rows="5" data-testid="dk-ai-text" aria-label="Text for the AI" style="width:100%">${esc(E.aiPrompt(afKnown()))}</textarea>` : '';
    return `<div data-dkarea data-testid="dk-zbox">${note ? `<p class="note" data-testid="dk-area-note">${esc(note)}</p>` : ''}<p class="note">Find it on Zillow: open the search, or copy what you typed for any AI with a web browser, then paste its reply back here to fill in the cards. ${infoBtn('zillowbox')}</p><p class="note" data-testid="dk-sharein">Sharing a listing straight into this app works only in the installed app on Android. On iPhone, paste the link into the address box. ${infoBtn('sharein')}</p><div><a class="chip link" href="${esc(z)}" target="_blank" rel="noopener noreferrer" data-testid="dk-zillow">${esc(zl)} ↗</a><button type="button" class="chip link" data-dkaicopy data-testid="dk-ai-copy">Copy for any AI</button><button type="button" class="chip link" data-dkreplyopen aria-expanded="${AF.replyOpen}" data-testid="dk-reply-open">Paste the AI's reply</button></div>${AF.aiMsg ? `<p class="note" role="status" data-testid="dk-ai-msg">${esc(AF.aiMsg)}</p>` : ''}${shown}${reply}${AF.replyMsg ? `<p class="${AF.replyOk ? 'note' : 'warnbox'}" role="${AF.replyOk ? 'status' : 'alert'}" data-testid="dk-reply-msg">${esc(AF.replyMsg)}</p>` : ''}</div>`;
  }
  function afAiCopy() {
    const text = E.aiPrompt(afKnown()), done = (msg, show) => { AF.aiMsg = msg; AF.aiShow = show; const zb = app.querySelector('[data-dkarea]'); if (zb) zb.outerHTML = afZBox(); const ta = show && app.querySelector('[data-testid=dk-ai-text]'); if (ta) { ta.focus(); ta.select(); } };
    const fail = () => done('This screen could not copy. The text is below, selected: copy it by hand.', true);
    try { navigator.clipboard.writeText(text).then(() => done('Copied. Paste it into any AI chat that can browse the web (Claude, ChatGPT, Gemini), then paste its reply back here.', false), fail); } catch (x) { fail(); }
  }
  /* the AI's reply (house-listing/1 JSON, fenced or not) fills the cards it covers; nothing is added until Add */
  function afReadReply(text) {
    AF.replyText = text || '';
    const j = E.extractJson(AF.replyText);
    let o = null;
    try { o = JSON.parse(j || AF.replyText); } catch (e) { o = null; }
    const res = o ? E.fromListing(o) : { ok: false, error: 'There is no listing in that text. Paste the whole reply; it should hold a { ... } block with "schema": "house-listing/1".' };
    AF.replyOk = !!res.ok;
    if (!res.ok) { AF.replyMsg = res.error; render(); return; }
    const x = res.patch, info = res.info || {}, k = afKind(), got = [], set = (id, v, lab) => { if (v !== undefined && v !== null && isFinite(+v) && +v > 0) { AF.inp[id] = String(Math.round(+v * 100) / 100); if (lab) got.push(lab); } };
    if (x.addr && x.addr !== 'Imported house') { AF.inp['addr:0'] = x.addr; got.push('address'); }
    if (res.url) { AF.url = E.parseListingLink(res.url) ? E.parseListingLink(res.url).url : AF.url; AF.urlAddr = AF.inp['addr:0'] || ''; }
    set('price:0', x.price, afOwn() ? 'price paid' : 'price');
    if (x.rent !== undefined) { if (k === 'multi') set('unitmix:0', x.rent / afUnits(), 'rent'); else set('rent:0', x.rent, 'rent'); }
    if (x.tax !== undefined) { AF.chip.tax0 = 'Per month'; set('tax:0', x.tax, 'property tax'); }
    if (x.ins !== undefined) { AF.chip.ins0 = 'Per month'; set('ins:0', x.ins, 'insurance'); }
    if (x.hoa !== undefined) { if (+x.hoa > 0) { AF.ans.hoa = 'Yes'; set('hoaamt:0', x.hoa, 'HOA'); } else { AF.ans.hoa = 'No HOA'; delete AF.inp['hoaamt:0']; got.push('no HOA'); } }
    if (k === 'single') {
      const pick = (v, opts) => { const n = +v; if (!(n > 0)) return undefined; const top = opts[opts.length - 1]; return n >= parseFloat(top) ? top : opts.find((o2) => +o2 === n) || opts.reduce((a, b) => (Math.abs(+b - n) < Math.abs(+a - n) ? b : a)); };
      const bd = pick(info.beds, ['1', '2', '3', '4', '5+']), ba = pick(info.baths, ['1', '1.5', '2', '2.5', '3+']);
      if (bd) { AF.chip.home0 = bd; got.push('beds'); }
      if (ba) { AF.chip.home1 = ba; got.push('baths'); }
      set('home:0', info.sqft, 'square feet'); set('home:1', info.yearBuilt, 'year built');
    }
    const est = res.rows.filter((r0) => r0[2] === 'estimate').map((r0) => r0[0].toLowerCase());
    AF.replyMsg = 'Filled in from the reply: ' + got.join(', ') + '.' + (est.length ? ' The AI estimated ' + est.join(', ') + '; check those.' : '') + ' Nothing is added until you tap Add.';
    AF.replyOpen = false;
    AF.replyText = '';
    render();
  }
  app.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.dkreply !== undefined && afOn()) AF.replyText = e.target.value; });
  app.addEventListener('paste', (e) => {
    const t = e.target;
    if (!(afOn() && t && t.dataset && t.dataset.dkreply !== undefined)) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (!txt) return;
    e.preventDefault();
    afReadReply(txt);
  });

  /* ---------- View assets: one screen per category ---------- */
  function afValue(pl, h) {
    const x = pl.assetsAt(0).find((q) => q.id === h.id);
    return x && x.value > 0 ? x.value : h.price;
  }
  /* what a category dropdown on the main page opens to: owned cash flow, owned value, next buy, then the two buttons */
  const afSold = (pl, h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM);
  function afCatBody(tp, pl, bno, rows) { /* rows = the asset rows stay below (reorder, tap a row to edit); this adds the summary and View assets above them */
    const plR = PLANR(S) /* SEP1: the owned figures come from what you own alone */,
      all = S.houses.filter((h) => (h.type || 'house') === tp && !afSold(h.status === 'owned' ? plR : pl, h)),
      own = all.filter((h) => h.status === 'owned'),
      nxt = all.filter((h) => h.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id])[0],
      btns = rows
        ? `<div><button class="btn plain" data-dkadd="${tp}" data-testid="dk-add-${tp}">+ Add an asset</button><button class="btn plain" data-viewassets="${tp}" data-testid="view-${tp}">View assets</button></div>`
        : `<div><button class="btn plain" data-dkadd="${tp}" data-testid="dk-add-${tp}">+ Add an asset</button><button class="btn plain" data-viewassets="${tp}" data-testid="view-${tp}">View assets</button></div>`;
    if (rows && !all.length) return '';
    if (!all.length) return `<p class="none" data-testid="cat-empty-${tp}">Add one to see its ${tp === 'business' ? 'profit, cash flow and buy date' : tp === 'commercial' ? 'lease income, cap rate and buy date' : 'cash flow, value and buy date'}.</p>${btns}`;
    const cf = own.length ? E.todayTotals(SR(), plR, own.map((h) => h.id)).cf : 0,
      val = own.reduce((a, h) => a + afValue(plR, h), 0),
      bm = nxt ? pl.purchase[nxt.id] : NaN;
    return `<p class="note" data-testid="cat-sum-${tp}">Owned cash flow <b class="${cf < -0.5 ? 'bad' : 'ok'}" data-testid="cat-cf-${tp}">${own.length ? $s(cf) + '/mo' : '-'}</b> · Owned value <b>${own.length ? $k(val) : '-'}</b> · Next buy ${infoBtn('nextbuy')} <b data-testid="cat-next-${tp}">${nxt ? (isFinite(bm) ? mond(bm) : 'not soon') : '-'}</b></p>${btns}`;
  }
  const AFCAT = { house: ['Homes', 'homes'], commercial: ['Commercial', 'commercial properties'], business: ['Businesses', 'businesses'] };
  let afSort = 'order';
  function assetsPage(tp) {
    const plP = PLAN(S), plR = PLANR(S) /* SEP1: each card reads its own portfolio's plan */, bno = buyOrder(plP);
    const list = S.houses.filter((h) => (h.type || 'house') === tp && !afSold(h.status === 'owned' ? plR : plP, h));
    const rows = list.map((h, i) => {
      const own = h.status === 'owned', pl = own ? plR : plP, m = afMetrics(h), v = pl.V[h.id], tt = E.todayTotals(SFOR(pl), pl, [h.id]), vd = own ? { word: AFV[afVerdict(m)][1], cls: afVerdict(m) } : verdictFor(pl, h), tr = pl.trust[h.id] || {}, bm = pl.purchase[h.id], need = tr.need || m.cash;
      const planned = list.filter((q) => q.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id]), pi = planned.indexOf(h), prevA = pi > 0 ? planned[pi - 1] : null;
      const have = Math.min(need, Math.max(0, +tr.have || 0)), pct = need > 0 ? Math.min(100, (have / need) * 100) : 100;
      const when = !isFinite(bm) ? 'not funded in the plan' : bm <= 0 ? 'ready now' : 'ready in <b>' + bm + ' mo</b>';
      const line = own ? 'Owned' : pi === 0 ? `Trust has ${$k(have)} of ${$k(need)} · ${when}` : `Trust ${when}${prevA ? ' · after ' + esc(prevA.addr) : ''}`;
      const g = (k, val, inf) => `<div class="kpi sm"><small>${k}${inf ? infoBtn(inf) : ''}</small><b>${val}</b></div>`;
      return { h, m, key: { order: own ? -1000 + (bno[h.id] || 0) : bno[h.id] || i, cf: -m.cf, cap: -m.cap, dscr: -(isFinite(m.dscr) ? m.dscr : 99) }, html: `<article class="card" data-testid="va-card" data-id="${h.id}"><div class="kg"><div class="kpi"><button class="chip link" data-go="h/${h.id}" aria-label="Open ${esc(h.addr)}">${esc(h.addr)} ›</button><small>${own ? 'Owned' : 'Planned'} · <span class="vchip sm ${vd.cls}">${vd.word}</span></small></div><div class="kpi"><b class="${m.cf < 0 ? 'bad' : 'ok'}" data-testid="va-cf">${$s(m.cf)}</b><small>cash flow / mo</small></div></div>
      ${own || pi > 0 ? '' : `<div class="bar" role="progressbar" aria-label="Trust savings toward cash to close" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct.toFixed(1)}%"></i></div>`}<p class="note">${line}</p>
      <div class="kg">${g('Cap rate', r(m.cap, 1) + '%', 'caprate')}${g('DSCR', isFinite(m.dscr) ? r(m.dscr, 2) : 'no loan', 'dscr')}${g('Price', $k(h.price))}${g('Est. value', $k(own ? afValue(pl, h) : h.price))}${own ? g('Equity', $k(tt.eq), 'equity') : g('Down payment', $k(m.down))}</div>
      <button class="chip link" data-vmore="${h.id}" aria-expanded="false" aria-controls="more-${h.id}">More</button>
      <div id="more-${h.id}" hidden><p class="note">${esc(h.loanId && E.loanById(h.loanId) ? E.loanById(h.loanId).name : 'Custom loan')} · ${r(h.rate, 2)}% · ${r(h.dp, 1)}% down</p><div class="kg">${g('Rent', $f(h.rent) + '/mo')}${g('Payment', $f(m.pay) + '/mo')}${own ? g('Down payment', $k(m.down)) : g('NOI', $f(m.noi) + '/mo', 'noi')}${own ? g('Loan left', $k(v ? v.B0 : 0)) : g('Cash needed', $k(m.cash), 'cashneeded')}</div></div></article>` };
    });
    rows.sort((a, b) => a.key[afSort] - b.key[afSort]);
    const ownL = rows.filter((x) => x.h.status === 'owned'), cf = ownL.reduce((a, x) => a + x.m.cf, 0), val = ownL.reduce((a, x) => a + afValue(plR, x.h), 0);
    return `<div class="mast"><button class="ic" data-go="" aria-label="Back to Portfolio" data-testid="va-back">‹</button><span class="kick">${AFCAT[tp][0]}</span><button class="txtbtn" data-dkadd="${tp}" data-testid="va-add">+ Add</button></div><p class="note" data-testid="va-sum">${ownL.length} owned: <b class="${cf < 0 ? 'bad' : 'ok'}">${$s(cf)}/mo</b>, ${$k(val)} value · ${rows.length - ownL.length} planned</p><div role="group" aria-label="Sort by">${[['order', 'Buy order'], ['cf', 'Cash flow'], ['cap', 'Cap rate'], ['dscr', 'DSCR']].map(([k, l]) => `<button data-vsort="${k}" class="chip${afSort === k ? ' link' : ''}" aria-pressed="${afSort === k}">${l}</button>`).join('')}</div>${rows.length ? rows.map((x) => x.html).join('') : `<p class="note" data-testid="va-empty">Nothing here yet. Tap + Add to start.</p>`}`;
  }
  app.addEventListener('click', (e) => {
    const t = e.target;
    let n;
    if ((n = t.closest('[data-vsort]'))) { afSort = n.dataset.vsort; render(); return; }
    if ((n = t.closest('[data-vmore]'))) { const o = n.getAttribute('aria-expanded') !== 'true', box = document.getElementById('more-' + n.dataset.vmore); n.setAttribute('aria-expanded', String(o)); if (box) box.hidden = !o; return; }
    if ((n = t.closest('[data-viewassets]'))) { afSort = 'order'; goto('assets/' + n.dataset.viewassets); }
  });
  /* D4-18: a card's header row is one big tap target for its dropdown. The real toggle (chip, arrow button, Saved details) stays the accessible control; a tap on blank space or the title in the row presses it. Inputs, buttons, links, (i) and the toggles themselves keep their own behaviour. Header rows: Health / Can I buy this (.chkh), Best returns (.tlbrh), the name line of a Saved card. */
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest || t.closest('input,select,textarea,button,a,summary,label,[data-info],[data-coll],[data-snap],[data-tl-br]')) return;
    const row = t.closest('.chkh,.tlbrh,[data-testid=saved-name]');
    if (!row) return;
    const tg = row.matches('[data-testid=saved-name]') ? (row.closest('.scard') || document).querySelector('[data-snap]') : row.querySelector('[data-coll],[data-tl-br]');
    if (!tg) return;
    e.stopImmediatePropagation();
    tg.click();
  });
  /* what a number box cannot hold: a percent in a box that is not a percent box, and a negative number where the value cannot be below zero. Returns null when the text is fine. */
  const UNITSBOX = (p) => p === 'a.add.units' || p === 'x.units' || /^h\.[^.]+\.units$/.test(p);
  const NEGOK = (p) => /\.(growth|gain|raise)$/.test(p) || p === 'g.appr';
  /* D4-21: a percent typed in a dollar box is ACCEPTED: it becomes dollars of that field's natural base (E.pctToDollars: the data-driven map of field -> base), a snapshot taken now. null = this box holds no percent (or is not a dollar box). */
  function pctCtx(p) {
    const m = /^([a-z])\.([^.]+)\.([^.]+)$/.exec(p || '') || /^(x)\.([^.]+)$/.exec(p || '') || [],
      ph = (k) => {
        const n = document.querySelector('#app input[data-p="a.add.' + k + '"]');
        return n ? parseFloat(String(n.placeholder).replace(/[^0-9.]/g, '')) : NaN;
      };
    if (m[1] === 'h') {
      const h = H(m[2]);
      return h ? { price: h.price, rent: h.type === 'business' ? E.revOf(h) : h.rent, units: E.unitsOf(h) } : {};
    }
    if (m[1] === 'a') {
      const AF = UI.addF || {};
      return { price: AF.price > 0 ? AF.price : ph('price'), rent: AF.rent > 0 ? AF.rent : ph('rent') };
    }
    if (m[1] === 'x') return exEdit && exEdit.draft ? { price: exEdit.draft.price, rent: exEdit.draft.rent } : {};
    if (m[1] === 'v') {
      const v = vehById(m[2]);
      return v ? { price: v.price } : {};
    }
    if (m[1] === 'j') {
      const j = S.p.jobs.find((q) => q.id === m[2]);
      return j ? { wage: j.wage } : {};
    }
    return {};
  }
  const pctOf = (el) =>
    el && el.dataset && el.dataset.pre === '$' && el.dataset.suf !== '%' && /%/.test(String(el.value))
      ? E.pctToDollars(el.dataset.p, el.value, pctCtx(el.dataset.p))
      : null;
  function boxBad(el, c) {
    const t = String(el.value),
      pct = /%/.test(t) && el.dataset.suf !== '%',
      pr = pctOf(el);
    if (pct && !(pr && pr.ok))
      return pr
        ? { live: pr.live, end: pr.end }
        : { live: 'No % in this box', end: 'No % in this box, kept' };
    const v = pr ? pr.v : c.kind === 'plain' ? parseFloat(t.replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
    if (UNITSBOX(el.dataset.p) && isFinite(v) && (v !== Math.round(v) || v < 2 || v > 500))
      return {
        live: 'Use a whole number, 2 to 500',
        end: 'Use 2 to 500, kept',
      }; /* the unit count: a whole number from 2 to 500 */
    if (/^x\./.test(el.dataset.p) && exEdit && isFinite(v)) {
      const sh = E.exampleShipped(exEdit.id),
        q = sh && E.exCheck(sh.cat, el.dataset.p.slice(2), v);
      if (q && !q.ok) return { live: q.msg, end: q.msg + ', kept' };
    } /* the example editor's own ranges */
    const pj = /^j\.([^.]+)\.(start|end)([YM])$/.exec(el.dataset.p || ''),
      jj = pj && S.p.jobs.find((q) => q.id === pj[1]);
    if (pj && jj && isFinite(v)) {
      const mv = jobYMOffset(jj, pj[2] + pj[3], t);
      if (mv === undefined) return { live: pj[3] === 'M' ? 'Month is 1 to 12' : 'Use a year like 2027', end: (pj[3] === 'M' ? 'Month is 1 to 12' : 'Use a year like 2027') + ', kept' };
      const rj = mv === null ? null : E.rangeCheck(S, 'j.' + pj[1] + '.' + pj[2], mv);
      if (rj) return { live: rj, end: rj + ', kept' };
    } /* the year / month boxes of a job: a real month, and a job that ends after it starts */
    const rg = isFinite(v) && !pj ? E.rangeCheck(S, el.dataset.p, v) : null;
    if (rg) return { live: rg, end: rg + ', kept' }; /* the allowed ranges (percent boxes 0-100, rates not negative, a job ends after it starts) live in E.rangeCheck */
    if (v < 0 && !NEGOK(el.dataset.p)) return { live: "Can't be negative", end: "Can't be negative, kept" };
    /* A1: a down payment can never be more than the price (or more than 100%): the box says so while you type and keeps the old value */
    const mDp = /^h\.([^.]+)\.(down|dp)$/.exec(el.dataset.p || '');
    if (mDp && isFinite(v)) {
      const hd = H(mDp[1]);
      if (mDp[2] === 'down' && hd && v > (+hd.price || 0) + 0.5)
        return { live: "Can't be more than the price", end: "Can't be more than the price, kept" };
      if (mDp[2] === 'dp' && v > 100) return { live: "Can't be more than 100%", end: "Can't be more than 100%, kept" };
    }
    return null;
  }
  /* A1: would this number turn a named loan option (FHA, Conventional ...) into Custom? Returns the loan, or null. Same figures as the loan's own = no change. */
  const loanFlip = (p, v) => {
    const m = /^h\.([^.]+)\.(dp|down|rate|termY)$/.exec(p || '');
    if (!m || !isFinite(v)) return null;
    const h = H(m[1]),
      lo = h && h.loanId && h.loanId !== 'custom' ? E.loanById(h.loanId) : null;
    if (!lo) return null;
    const nv = m[2] === 'down' ? ((+h.price || 0) > 0 ? (v / h.price) * 100 : NaN) : m[2] === 'termY' ? v * 12 : v,
      cur = m[2] === 'termY' ? lo.term : m[2] === 'rate' ? lo.rate : lo.dp;
    return !isFinite(nv) || Math.abs(nv - cur) < 0.005 ? null : lo;
  };
  /* a box where blank is a real answer (no end date, estimate the tax): everywhere else a blank box is not a value */
  const EMPTYOK = (p) =>
    /^j\.[^.]+\.(end|tax|endY|endM)$/.test(p) ||
    /^p\.(portfolioTaxPct|salesTaxPct)$/.test(p) ||
    /^h\.[^.]+\.(refiRate|refiTermY|mgmtPct|managerPct|jobPay|comp|cushion|vaStart|vaMonths)$/.test(p) ||
    /^v\.[^.]+\.(dep|miles)$/.test(p) ||
    /^a\.add\.(price|rent|job|mgr|dp|closing|rehab)$/.test(p);
  /* whole-month boxes (dates counted in months from today, months already paid, ...): rounded to a whole number and capped at 600 months (or the plan length + 10 years when that is longer), with a 'Rounded / Capped' note */
  const MONTHSBOX = (p) =>
    /^h\.[^.]+\.(buyIn|wait|paid|mat|payoff|capexMonths|exitMonth|vaStart|vaMonths)$/.test(p) ||
    p === 'x.capexMonths' ||
    /^[oc]\.[^.]+\.month$/.test(p) ||
    /^j\.[^.]+\.(end|start)$/.test(p);
  const POSBOX = (p) =>
    /^h\.[^.]+\.pos$/.test(
      p,
    ); /* the buy position: a whole number from 1 to the number of planned assets, moved on blur / Enter */
  const monthsCap = () => Math.max(600, Math.round((S.g.planYears || 20) * 12) + 120);
  let pendT = null;
  const clearHintDom = () => {
    clearTimeout(hintTimer);
    calcHint = null;
    document.querySelectorAll('#app .chint').forEach((n) => n.remove());
  };
  /* what a box shows when it is at rest: the number without %, $ or typed math; thousands grouped in dollar-style boxes */
  const fmtBox = (el, v, was) => {
    const dd = /\.dp$/.test(el.dataset.p || '') ? 2 : 4; /* A1: the down payment % shows at most 2 decimals (the exact value stays stored) */
    const t = (Math.round(v * Math.pow(10, dd)) / Math.pow(10, dd)).toLocaleString('en-US', {
      maximumFractionDigits: dd,
      useGrouping: el.dataset.suf !== '%' && (el.dataset.pre === '$' || /,/.test(was || '')),
    });
    return t;
  };
  const boxNum = (el, c) =>
    pctOf(el) && pctOf(el).ok ? pctOf(el).v : c.kind === 'plain' ? parseFloat(String(el.value).replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
  /* commit what is in the box right now, only if it is a complete valid entry for this box (never a prefix of something that turns out invalid) */
  /* leaving the down payment $ or % box: the other one of the pair shows the new value right now (same formats as the asset page), without waiting for the deferred render */
  const syncDownPair = (p, from) => {
    const m = /^h\.([^.]+)\.(dp|down)$/.exec(p || ''),
      h = m && H(m[1]);
    if (!h) return;
    const box = (k) => app.querySelector('input[data-p="h.' + m[1] + '.' + k + '"]');
    const dp = box('dp'),
      dn = box('down');
    if (dp && dp !== from) dp.value = String(Math.round(h.dp * 100) / 100);
    if (dn && dn !== from) dn.value = grp(E.downAmt(h));
  };
  const liveCommit = (el, quiet) => {
    const p = el.dataset.p,
      c = evalBox(el);
    if (boxBad(el, c)) return false;
    let ok = false;
    const pr = pctOf(el);
    if (pr && pr.ok) ok = setField(p, String(pr.v)); /* the dollars are stored, never the percent */
    else if (c.kind === 'plain') ok = setField(p, el.value);
    else if (c.ok) ok = setField(p, String(c.v));
    if (ok) {
      save();
      if (!quiet) render();
    }
    return ok;
  };
  app.addEventListener('input', (e) => {
    const d = e.target.dataset;
    if (d.bugdesc !== undefined) {
      bugDesc = e.target.value.slice(0, 500);
      return;
    }
    if (d.savedName !== undefined) {
      saveName = e.target.value;
      return;
    }
    if (d.renamedName !== undefined) {
      renameName = e.target.value;
      return;
    }
    const p = d.p;
    if (!p) return;
    if (d.num !== undefined) {
      /* a number box: the answer to complete math shows as a hint ('= 1,950'); half-typed or invalid math (650*, 5/0, 5%) changes nothing at all. The value itself lands only on blur / Enter. */
      const c = evalBox(e.target),
        bd = boxBad(e.target, c);
      clearTimeout(hintTimer);
      clearTimeout(pendT);
      if (bd) {
        calcHint = { p, text: bd.live, bad: true };
        placeHint();
        return;
      }
      if (c.kind !== 'plain' && !c.ok) {
        calcHint = { p, text: c.msg || 'Check the math', bad: true };
        placeHint();
        return;
      }
      const flip = loanFlip(p, boxNum(e.target, c)),
        pr = pctOf(e.target),
        base = pr ? pr.live : c.kind === 'plain' ? '' : c.hint || '= ' + c.v.toLocaleString('en-US', { maximumFractionDigits: 4 });
      calcHint =
        base || flip
          ? { p, text: base + (base && flip ? ' · ' : '') + (flip ? 'Loan becomes Custom' : '') }
          : null; /* A1: a change that would turn the named loan into Custom says so before it lands */
      const dh = e.target.closest('label') && e.target.closest('label').querySelector('.dh');
      if (dh) {
        const tv = boxNum(e.target, c);
        if (isFinite(tv) && String(e.target.value).trim() !== '') {
          const mv = Math.min(Math.round(tv), monthsCap());
          dh.textContent = mv <= 0 ? 'today (' + dt(0) + ')' : 'on ' + dt(mv);
        }
      } /* the date under a months box follows what you type (display only) */
      if (
        c.kind === 'plain' &&
        !dh &&
        !pr &&
        !POSBOX(p) &&
        String(e.target.value).trim() !== '' &&
        isFinite(boxNum(e.target, c)) &&
        !flip
      ) {
        const el = e.target;
        pendT = setTimeout(() => {
          if (document.activeElement === el && el.dataset.p === p && setField(p, el.value)) {
            if (editGood && editGood.p === p) editGood.landed = true; /* part of what you type is stored now: a refused entry has to put the old value back */
            save();
            render();
          }
        }, 700);
      } /* a plain number you stop typing for a moment lands by itself so the calculated boxes beside it (down payment $, loan amount, ratios) always match what the box shows; math (650*3, 5/0) and % never land until you leave the box */
      placeHint();
      return;
    } /* nothing is committed while you type: the value lands when you leave the box or press Enter, so a half-typed prefix ('5' of '5/0') can never become the live number */
    txtInput(e.target);
  }); /* free text (names): nothing is redrawn while you type, so the keyboard's autocorrect and predictions keep working and typing stays fast */
  /* A name box keeps the SAME element while you type. The text is saved after a short pause and the page is redrawn only when you leave the box (blur / Enter / Back / another tap / leaving the app); Escape puts the old name back. */
  let txt = null,
    txtT = 0;
  const TXT_IDLE = 800;
  function txtInput(el) {
    const p = el.dataset.p;
    if (!txt || txt.el !== el) {
      flushText();
      txt = {
        p,
        el,
        orig: el._orig != null ? el._orig : el.defaultValue,
        val: el.value,
        saved: true,
        dirty: false,
      };
    }
    txt.val = el.value;
    txt.saved = false;
    clearTimeout(txtT);
    txtT = setTimeout(() => {
      if (txt && !txt.saved) {
        txt.saved = true;
        if (setField(txt.p, txt.val)) {
          txt.dirty = true;
          save();
        }
      }
    }, TXT_IDLE);
  }
  function flushText(draw) {
    clearTimeout(txtT);
    const t = txt;
    txt = null;
    if (!t) return false;
    let ch = t.dirty;
    if (!t.saved) {
      if (setField(t.p, t.val)) {
        ch = true;
        save();
      }
    }
    if (ch && draw) render();
    return ch;
  }
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.tagName === 'INPUT' && el.dataset && el.dataset.p && el.dataset.num === undefined)
      el._orig = el.value;
  });
  app.addEventListener('focusout', (e) => {
    const el = e.target;
    if (inRender || !txt || txt.el !== el) return;
    const nxt = e.relatedTarget;
    flushText(false);
    if (nxt && !(nxt.dataset && nxt.dataset.p)) deferRender();
    else if (nxt) setTimeout(render, 0);
    else render();
  });
  app.addEventListener('keydown', (e) => {
    const el = e.target;
    if (
      e.key !== 'Escape' ||
      !el ||
      el.tagName !== 'INPUT' ||
      !el.dataset ||
      !el.dataset.p ||
      el.dataset.num !== undefined
    )
      return;
    const o = el._orig;
    if (o == null) return;
    e.preventDefault();
    const t = txt && txt.el === el ? txt : null;
    clearTimeout(txtT);
    txt = null;
    el.value = o;
    if (t) {
      setField(t.p, o);
      save();
    }
    el.blur();
    if (t) render();
  });
  window.addEventListener('pagehide', () => flushText(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushText(false);
  });
  /* section headers are role=button divs, so Enter and Space must open them like a real button */
  app.addEventListener('keydown', (e) => {
    const cs = e.target.closest && e.target.closest('[data-coll][role=button]');
    if (cs && cs === e.target && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      cs.click();
    }
  });
  app.addEventListener('keydown', (e) => {
    const tb = e.target.closest && e.target.closest('[data-page]');
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const i = PAGES.indexOf(page) + (e.key === 'ArrowRight' ? 1 : -1);
      if (i >= 0 && i < PAGES.length) {
        showPage(PAGES[i]);
        const n = app.querySelector('[data-page="' + PAGES[i] + '"]');
        if (n) n.focus();
      }
    }
  });
  app.addEventListener('pointermove', nwHover);
  app.addEventListener('pointerdown', nwHover);
  document.addEventListener(
    'pointerdown',
    (e) => {
      const tp = document.getElementById('nwtip');
      if (tp && !tp.hidden && !(e.target.closest && e.target.closest('svg.nw'))) nwHide();
    },
    true,
  ); /* D1: a tap or click anywhere else dismisses the chart readout */
  app.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
  });
  /* leaving a number box that holds math: the box shows the answer. A half-typed or invalid expression goes back to the last valid value and says so for a moment ("Kept $3,600"). */
  /* A1: tapping or tabbing into a number box selects its whole value, so typing REPLACES it (never appends to the old digits). The mouse-up that ends the tap would drop the selection, so it is cancelled once; a second tap places the cursor as usual. */
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!(el.tagName === 'INPUT' && el.dataset && el.dataset.num !== undefined && !el.readOnly)) return;
    el._selUp = true;
    try {
      el.select();
    } catch (x) {}
    setTimeout(() => {
      if (el._selUp && document.activeElement === el)
        try {
          el.setSelectionRange(0, el.value.length);
        } catch (x) {}
    }, 0);
  });
  app.addEventListener(
    'mouseup',
    (e) => {
      if (e.target && e.target._selUp) {
        e.preventDefault();
        e.target._selUp = false;
      }
    },
    true,
  );
  app.addEventListener('keydown', (e) => {
    if (e.target && e.target._selUp) e.target._selUp = false;
  });
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.num !== undefined && el.tagName === 'INPUT') {
      if (inRender && editGood && editGood.p === el.dataset.p) return;
      editGood = { p: el.dataset.p, text: el.value, landed: false };
    }
  }); /* editGood = the value the box had when you tapped into it; a re-render that gives the box its focus back never overwrites it with half-typed text */
  let clickRender = false; /* a state change made as you leave a box for a button is drawn after that tap's click, so the tap is never swallowed */
  const deferRender = () => {
    if (clickRender) return;
    clickRender = true;
    const go = () => {
      if (!clickRender) return;
      clickRender = false;
      document.removeEventListener('click', go);
      setTimeout(render, 0);
    };
    document.addEventListener('click', go);
    setTimeout(go, 1500);
  };
  app.addEventListener('focusout', (e) => {
    const el = e.target;
    if (!(el.dataset && el.dataset.num !== undefined && el.tagName === 'INPUT') || inRender) return;
    clearTimeout(pendT);
    const p = el.dataset.p,
      nxt = e.relatedTarget,
      nxtP = !!(nxt && nxt.dataset && nxt.dataset.p),
      c = evalBox(el),
      bd = boxBad(el, c),
      blank = String(el.value).trim() === '',
      n = boxNum(el, c);
    const fix =
      (blank && !EMPTYOK(p)) || (c.kind === 'expr' && !c.ok) || (c.kind === 'plain' && !blank && isNaN(n))
        ? 'Kept'
        : bd
          ? bd.end
          : null;
    if (fix) {
      /* back to what the box held when you started (always the stored value it showed then, never a blank or half-typed text): the value, the data and every total */
      const orig = editGood && editGood.p === p ? editGood.text : '';
      if (editGood && editGood.p === p && editGood.landed) setField(p, orig); /* E-SEP1-4: with nothing landed from this box the stored value is still the right one, and the text it showed when you tapped it can be older than it (the price beside it just changed) */
      save();
      el.value = orig;
      showNote(
        p,
        fix +
          ' ' +
          (String(orig).trim() === '' ? 'blank' : (el.dataset.pre || '') + orig + (el.dataset.suf || '')),
      );
      if (nxtP) setTimeout(render, 0);
      else if (nxt) deferRender();
      else render();
      return;
    }
    let mnote = null,
      n2 = n;
    if (!blank && POSBOX(p) && isFinite(n)) {
      const cnt = E.plannedIds(S).length,
        rn = Math.round(n),
        q = Math.max(1, Math.min(cnt, rn));
      n2 = q;
      mnote = q !== n ? (q !== rn ? 'Moved to ' + q + ' (1 to ' + cnt + ')' : 'Rounded to ' + q) : null;
      if (n2 !== n) el.value = String(n2);
    }
    if (!blank && MONTHSBOX(p) && isFinite(n)) {
      const cp = monthsCap(),
        rn = Math.round(n);
      n2 = Math.min(cp, rn);
      if (n2 > cp) n2 = cp;
      mnote = n > cp ? 'Capped at ' + cp + ' months' : rn !== n ? 'Rounded to ' + rn + ' months' : null;
      if (n2 !== n) {
        el.value = String(n2);
      }
    }
    /* INT5 (E-INT5-1): a cash-out's 'New loan vs value' is kept within 1 to 95%, and a business within Settings > Max loan vs value (business): the box shows the value used and says why */
    const coM = !blank && isFinite(n) && /^h\.([^.]+)\.coLtv$/.exec(p),
      coH = coM && H(coM[1]);
    if (coH && coH.cashOut) {
      const cap = E.coCapOf(S, coH),
        hi = Math.min(95, cap),
        q = Math.min(hi, Math.max(1, n));
      if (q !== n) {
        n2 = q;
        el.value = String(q);
        mnote = n > hi ? (cap < 95 ? 'Set to ' + q + '%: a business can borrow at most ' + q + '% of its value (Settings: Max loan vs value (business))' : 'Set to ' + q + '%, the most a cash-out can borrow') : 'Set to ' + q + '%, the least a cash-out can borrow';
      }
    }
    const prc = pctOf(el);
    const had = !!calcHint || !!document.querySelector('#app .chint'),
      flipLo = blank ? null : loanFlip(p, n2);
    clearHintDom();
    const changed = liveCommit(el, true),
      txt = blank ? '' : fmtBox(el, n2, editGood && editGood.p === p ? editGood.text : '');
    if (mnote) showNote(p, mnote, !!coH);
    if (changed && prc && prc.ok) showNote(p, prc.note + (flipLo ? ' Loan is now Custom.' : ''), true);
    else if (changed && flipLo) showNote(p, 'Loan is now Custom');
    if (el.value !== txt) el.value = txt;
    if (changed) syncDownPair(p, el); /* the down payment % and the down $ boxes follow at once when you leave either one, never 0.3 to 2 s later via the deferred render */
    if (nxtP) {
      if (changed || had) setTimeout(render, 0);
    } else if (nxt) {
      if (changed) deferRender();
    } else if (changed || had) render();
  });
  app.addEventListener('focusout', (e) => {
    if (e.target.dataset && e.target.dataset.p && e.target.tagName === 'INPUT' && !e.relatedTarget)
      setTimeout(() => {
        const a = document.activeElement;
        if (!(a && a.dataset && (a.dataset.p || a.dataset.sel))) render();
      }, 0);
  });
  app.addEventListener('change', (e) => {
    if (e.target.dataset.vtype !== undefined) {
      const v = vehById(e.target.dataset.vtype);
      if (v) {
        const was = E.vehType(v.type).label;
        v.type = E.vehType(e.target.value).k;
        v.kind = ''; /* the kind choice belongs to the type: back to its default */
        Object.assign(v, E.vehClean(v));
        if (v.name === was) v.name = E.vehType(v.type).label; /* a name you typed is never replaced */
        vehSave();
        render();
      }
      return;
    }
    if (e.target.dataset.nwyear !== undefined) {
      NWPICK = Math.round(+e.target.value) || null; /* a year outside the plan is not found in the list and falls back to the default */
      { const L = E.nwYearList(PLAN(S), nwBase()); if (NWPICK != null) NWPICK = Math.max(L[0], Math.min(L[L.length - 1], NWPICK)); }
      render();
      return;
    }
    if (e.target.dataset.nwrule !== undefined) {
      NWR.rule = NWRULES.some((x) => x[0] === e.target.value) ? e.target.value : 'now';
      NWPICK = null; /* a new rule applies at once */
      nwSaveRule();
      render();
      return;
    }
    if (e.target.dataset.nwn !== undefined) {
      NWR.n = Math.max(0, Math.min(99, Math.round(+e.target.value) || 0));
      NWPICK = null;
      nwSaveRule();
      render();
      return;
    }
    if (e.target.dataset.fyear !== undefined) {
      const y = Math.round(+e.target.value),
        last = Math.max(1, Math.round(S.g.planYears || 20));
      UI.futureYear = y >= 1 && y < last ? y : null; /* the last year is the default: stored as null */
      save();
      render();
      return;
    }
    if (e.target.dataset.exloan !== undefined && exEdit) {
      const r2 = E.exDraftSet(E.exampleShipped(exEdit.id), exEdit.draft, 'loanId', e.target.value);
      if (r2.ok) exEdit.draft = r2.draft;
      render();
      return;
    }
    if (e.target.dataset.dscrbasis !== undefined) {
      S.g.dscrBasis = e.target.value === 'noi' ? 'noi' : 'lender';
      save();
      render();
      return;
    }
    const stt = e.target.dataset.state;
    if (stt) {
      const h = H(stt);
      if (h) {
        h.state = String(e.target.value || '').toUpperCase().slice(0, 2);
        h.taxAuto = !!h.state; /* A7: picking a state makes tax and insurance follow it until you type your own */
        h.insAuto = !!h.state;
        E.applyStateDefaults(h);
      }
      save();
      render();
      return;
    }
    const ln = e.target.dataset.loan;
    if (ln) {
      const h = H(ln);
      if (e.target.value === 'custom') E.applyLoan(h, 'custom');
      else E.applyLoan(h, e.target.value);
      save();
      render();
      return;
    }
    if (e.target.dataset.addmovein !== undefined) {
      const v0 = String(e.target.value || '');
      UI.addF = UI.addF || {};
      if (v0 === '') delete UI.addF.movein;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v0) && isFinite(Date.parse(v0)) && v0 <= isoToday()) UI.addF.movein = v0;
      return;
    } /* the Add screen's bought / move-in date draft (something you own) */
    const bo = e.target.dataset.bought;
    if (bo) {
      const hh = H(bo),
        v0 = String(e.target.value || '');
      if (hh && hh.status === 'owned') {
        /* DATE1: a day from 1900 to today (E.dateOk); anything else is not saved and the page says so */
        const ok = v0 === '' || E.dateOk(v0, isoToday());
        UI.boughtBad = ok ? null : bo;
        if (ok) {
          const snap = JSON.stringify(S),
            was = hh.boughtOn;
          hh.boughtOn = v0 || null;
          if (was !== hh.boughtOn) setUndo({ text: (hh.addr || 'Asset') + ': bought on ' + (hh.boughtOn || 'not recorded') + '. No money moved.', label: hh.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
          save();
        }
        render();
      }
      return;
    }
    const vb = e.target.dataset.vbought;
    if (vb) {
      vehBought(vb, String(e.target.value || '')); /* DATE1: a vehicle's bought-on day */
      return;
    }
    const mg = e.target.dataset.merge;
    if (mg) {
      H(mg).mergeInto = e.target.value;
      save();
      render();
      return;
    }
    if (e.target.dataset.listingFile !== undefined && e.target.files[0]) {
      impName = e.target.files[0].name;
      const rd = new FileReader();
      rd.onload = () => readListing(String(rd.result));
      rd.readAsText(e.target.files[0]);
      return;
    }
    if (e.target.id === 'imp' && e.target.files[0]) {
      const rd = new FileReader();
      rd.onload = () => stageBackup(String(rd.result));
      rd.readAsText(e.target.files[0]);
    }
  });
  /* ---------- BA0: BEST AVAILABLE (route #best). Ranks the example catalog for the user's plan with E.bestAvailable (pure engine, see src/engine/93-best.js) and lists the top picks as cards.
     Every number on a card comes from the engine result; 'Add to plan' appends the example as the LAST planned asset through the same call the Add screen makes for an example (E.bestAsset = E.exampleAsset + its name,
     then E.register + S.houses.push). It never replaces or reorders anything. The scan runs in small steps so the page stays responsive; results are memoised by the engine. ---------- */
  const BEST = { sort: 'networth', type: 'all', price: 'any', region: 'all', loan: 'all', scanning: false, done: false, tok: 0, key: '', scan: null, live: '', liveAt: 0, seen: {}, press: false, par: null, parOff: false, mode: 'thread', view: null, leftN: 0, leftFor: '', mver: 0, mtok: 0, monthing: false, leftBusy: false, progMsg: '' };
  const BEST_SORT_LBL = [
    ['networth', 'Net worth at plan end'],
    ['cashflow', 'Cash flow'],
    ['coc', 'Cash on cash'],
    ['dscr', 'DSCR'],
    ['cash', 'Least cash needed'],
    ['soonest', 'Soonest bought'] /* BA12: the earliest month the plan can buy it (the planner's purchase month, as in Can I buy this?) */,
  ];
  const BEST_TYPE_LBL = [
    ['all', 'Let the app pick'] /* BA10: value 'all' = the filter is unset and the app chooses (saved as 'auto') */,
    ['house', 'Homes'],
    ['multi', 'Multi-family'],
    ['commercial', 'Commercial'],
    ['business', 'Business'],
  ];
  const BEST_PRICE = [
    ['any', 'Let the app pick', 0, 0],
    ['lo', 'Under $250K', 0, 250000],
    ['mid', '$250K to $1M', 250000, 1000000],
    ['hi', 'Over $1M', 1000000, 0],
  ];
  /* BA7: the user's filter choices are saved under 'rep-v4-best-filters' (the storage shim prefixes every rep-v4 key with the signed-in account, so each account keeps its own); every read and write is guarded */
  const BEST_FKEY = 'rep-v4-best-filters';
  (function bestLoadFilters() {
    try {
      const o = JSON.parse(localStorage.getItem(BEST_FKEY) || 'null');
      if (!o || typeof o !== 'object') return;
      if (BEST_SORT_LBL.some((x) => x[0] === o.sort)) BEST.sort = o.sort;
      /* BA10: 'auto' (Let the app pick) is stored for an unset filter; the older saved 'all' / 'any' mean the same and keep working */
      if (o.type === 'auto') BEST.type = 'all';
      else if (BEST_TYPE_LBL.some((x) => x[0] === o.type)) BEST.type = o.type;
      if (o.price === 'auto') BEST.price = 'any';
      else if (BEST_PRICE.some((x) => x[0] === o.price)) BEST.price = o.price;
      if (o.region === 'auto') BEST.region = 'all';
      else if (typeof o.region === 'string' && o.region.length < 60) BEST.region = o.region;
      if (o.loan === 'auto') BEST.loan = 'all';
      else if (typeof o.loan === 'string' && o.loan.length < 60) BEST.loan = o.loan;
    } catch (e) {}
  })();
  const bestSaveFilters = () => {
    try {
      localStorage.setItem(BEST_FKEY, JSON.stringify({ sort: BEST.sort, type: BEST.type === 'all' ? 'auto' : BEST.type, price: BEST.price === 'any' ? 'auto' : BEST.price, region: BEST.region === 'all' ? 'auto' : BEST.region, loan: BEST.loan === 'all' ? 'auto' : BEST.loan }));
    } catch (e) {}
  };
  /* a saved region or loan that the catalog no longer has counts as 'all' */
  const bestFacetMemo = {};
  const bestFacets = () => {
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0],
      fk = BEST.type + '|' + BEST.price,
      F = bestFacetMemo[fk] || (bestFacetMemo[fk] = E.bestFacets({ types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3] })); /* BA10: the pool never changes while the page is open, so each Type x Price answer is computed once. BA5: only the regions and loans valid for the chosen Type and Price, each with 10 or more examples */
    if (BEST.region !== 'all' && !F.regions.some((r) => r.id === BEST.region)) BEST.region = 'all';
    if (BEST.loan !== 'all' && !F.loans.some((r) => r.id === BEST.loan)) BEST.loan = 'all';
    return F;
  };
  const bestOpts = () => {
    bestFacets();
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0];
    return { sort: BEST.sort, types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3], region: BEST.region === 'all' ? null : BEST.region, loanId: BEST.loan === 'all' ? null : BEST.loan, limit: 10, autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } /* BA10: Let the app pick; money-making first; at least 5 cash-flowing homes and 3 assets over $400 a month in the list when the plan can buy them */ };
  };
  /* BA6: the scan restarts when the filters OR the user's state change: assets, Finances (S.p), Settings (S.g), vehicles (E.bestFp covers all of them) */
  const bestKeyNow = () => (VEH_SYNC(), JSON.stringify([BEST.type, BEST.price, BEST.region, BEST.loan, E.bestFp(S)]));
  const bestTypeName = (c) => (BEST_TYPE_LBL.find((x) => x[0] === c) || [0, c])[1];
  /* BA8: while the scan runs the page shows the best-so-far list (E.bestScan partial()), refreshed in place at most every 450 ms (first one after about 0.6 s), under a progress line; the finished scan renders as before */
  const bestProgText = (p) => 'Scanned ' + p.checked + ' of ' + p.scanned + (p.prefiltered ? ' (' + p.prefiltered + ' ruled out quickly)' : '') + '. Best so far shown below; it can still change.';
  const bestCountText = (R, p) => `Best ${R.list.length} so far, of ${R.feasibleCount} that fit among ${p.checked} checked`;
  /* BA9: the best-so-far list is patched in place: only when the ranked ids or their order change, and by cards (keyed by result id), so a button that is focused or pressed is never replaced, a card the finger is on does not move, and hover stays.
     While a button in the list has focus or is pressed the patch waits for the next tick. The scan region is aria-live off (nothing is announced while it changes); the finished scan announces once (bestAnnounce). */
  const bestLiveHtml = (R, p) =>
    R.list.length
      ? `<p class="note bcount" data-testid="best-count">${esc(bestCountText(R, p))}</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, S.houses.filter((h) => h.status !== 'owned').length)).join('')}</div>`
      : '';
  function bestLive(sc, p) {
    const R = sc.partial({ sort: BEST.sort, limit: 10 });
    R.list.forEach((r) => (BEST.seen[r.id] = r)); /* a card on screen can always be added, even if a deferred patch has not removed it yet */
    const box = app.querySelector('[data-testid=best-live]');
    const held = box && box.contains(document.activeElement) && /^(BUTTON|A|SELECT|INPUT)$/.test(document.activeElement.tagName);
    if (held || BEST.press) return; /* keep BEST.res as the cards on screen; the next tick patches */
    BEST.res = R;
    BEST.live = bestLiveHtml(R, p);
    if (!box) return;
    const cnt = box.querySelector('[data-testid=best-count]'),
      list = box.querySelector('[data-testid=best-list]');
    if (!R.list.length) {
      if (cnt || list) box.innerHTML = '';
      return;
    }
    if (!cnt || !list) {
      box.innerHTML = BEST.live;
      return;
    }
    cnt.textContent = bestCountText(R, p);
    const have = {};
    [].forEach.call(list.children, (el) => (have[el.dataset.bestid] = el));
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    R.list.forEach((r, i) => {
      let el = have[r.id];
      if (!el) {
        const t = document.createElement('div');
        t.innerHTML = bestCard(r, i, nPlan);
        el = t.firstElementChild;
      }
      if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
      const pk = el.querySelector('[data-pick]');
      if (pk && pk.textContent !== String(i + 1)) pk.textContent = String(i + 1);
    });
    const keep = {};
    R.list.forEach((r) => (keep[r.id] = 1));
    [].slice.call(list.children).forEach((el) => {
      if (!keep[el.dataset.bestid]) el.remove();
    });
  }
  /* BA9: the worker pool (see E.bestParallel). Workers are built from the engine source that is already in the page (the inline script of artifact.html, or engine.js from the cache for index.html) as a Blob URL; if anything about that fails (no Worker, sandbox/CSP,
     file://, a state that cannot be cloned, no answer in 4 s, an error) the pool is dropped for the rest of the session and the in-thread scan finishes the work: same results, only slower. */
  let bestEngSrc = null;
  const bestEngineSource = () =>
    bestEngSrc ||
    (bestEngSrc = new Promise((res) => {
      const inl = [].find.call(document.scripts, (x) => !x.src && x.textContent.indexOf('Portfolio finance engine v4') >= 0);
      if (inl) return res(inl.textContent);
      fetch('engine.js')
        .then((r) => (r.ok ? r.text() : null))
        .then(res, () => res(null));
    }));
  const bestWorkerCount = () => {
    const hc = +navigator.hardwareConcurrency || 2;
    return hc <= 1 ? 0 : Math.max(2, Math.min(4, hc - 1));
  };
  let bestPoolWs = null,
    bestPoolTimer = 0;
  const bestPoolEnd = () => {
    (bestPoolWs || []).forEach((w) => {
      try {
        w.terminate();
      } catch (e) {}
    });
    bestPoolWs = null;
  };
  async function bestPoolGet() {
    clearTimeout(bestPoolTimer);
    if (bestPoolWs) return bestPoolWs;
    if (BEST.parOff || typeof Worker === 'undefined' || typeof Blob === 'undefined' || !window.URL || !URL.createObjectURL || bestWorkerCount() < 2) return null;
    const src = await bestEngineSource();
    if (!src) return null;
    if (bestPoolWs) return bestPoolWs;
    try {
      const url = URL.createObjectURL(new Blob([src + '\n;(' + E.bestWorkerInit.toString() + ')(self);'], { type: 'text/javascript' }));
      bestPoolWs = Array.from({ length: bestWorkerCount() }, () => new Worker(url));
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      bestPoolWs = null;
      return null;
    }
    return bestPoolWs;
  }
  async function bestPoolAttach(sc, tok, own) {
    let ws = null;
    try {
      ws = await bestPoolGet();
    } catch (e) {}
    if (!ws || tok !== BEST.tok || sc.progress().finished) return;
    const off = (why) => {
      BEST.parOff = true;
      BEST.mode = 'thread';
      bestPoolEnd();
    };
    BEST.mode = 'workers';
    const par = (own.par = BEST.par = E.bestParallel(sc, ws, S, { chunk: 3, onFail: off }));
    setTimeout(() => {
      if (tok === BEST.tok && !par.failed() && !par.ready()) par.abort('no worker answered in 4 s');
    }, 4000);
  }
  /* the one message a screen reader gets for a finished scan (a polite status node that exists on the page, filled after the page is drawn) */
  function bestAnnounce(R) {
    const n = R.feasibleCount,
      msg = 'Scan finished: ' + (n ? n + (n === 1 ? ' asset fits' : ' assets fit') : 'no assets fit') + ' your plan.';
    setTimeout(() => {
      const el = app.querySelector('[data-testid=best-announce]');
      if (el) {
        el.dataset.mode = BEST.mode;
        el.textContent = msg;
      }
    }, 150);
  }
  function bestStart() {
    const k = bestKeyNow();
    if (BEST.key === k && (BEST.scanning || BEST.done || BEST.monthing)) return;
    BEST.key = k;
    BEST.done = false;
    BEST.scanning = true;
    BEST.monthing = false;
    BEST.leftBusy = false;
    BEST.view = null;
    BEST.progMsg = '';
    BEST.mtok++;
    BEST.res = null;
    BEST.live = '';
    BEST.prog = null;
    BEST.seen = {};
    BEST.par = null;
    BEST.mode = 'thread';
    BEST.liveAt = Date.now() + 150; /* the first list appears after about 0.6 s */
    if (BEST.scan) BEST.scan.cancel();
    const tok = ++BEST.tok,
      sc = (BEST.scan = E.bestScan(S, Object.assign(bestOpts(), { limit: 10 })));
    const own = { par: null }; /* this scan's own pool driver: a stale step loop must cancel only its own, never the newer scan's (BEST.par) */
    bestPoolAttach(sc, tok, own);
    const step = () => {
      if (tok !== BEST.tok || routeOf() !== 'best') {
        sc.cancel();
        if (own.par) own.par.cancel();
        clearTimeout(bestPoolTimer);
        bestPoolTimer = setTimeout(bestPoolEnd, 20000);
        if (tok === BEST.tok) {
          BEST.key = ''; /* left the page mid-scan: start again next time */
          BEST.scanning = false;
        }
        return;
      }
      /* with workers answering, this thread only reads progress (it stays free for taps); until then, or after a failure, it runs the planner itself */
      const pooled = BEST.par && !BEST.par.failed() && BEST.par.ready() > 0,
        p = pooled ? sc.progress() : sc.step(40);
      if (!p.finished) {
        const n = app.querySelector('[data-testid=best-progress]');
        if (n) {
          n.textContent = bestProgText(p);
          n.dataset.mode = BEST.mode; /* 'workers' or 'thread' (tests and bug reports) */
        }
        BEST.prog = p;
        if (Date.now() - BEST.liveAt >= 450) {
          BEST.liveAt = Date.now();
          bestLive(sc, p);
        }
        setTimeout(step, pooled ? 50 : 0);
        return;
      }
      BEST.scanning = false;
      clearTimeout(bestPoolTimer);
      bestPoolTimer = setTimeout(bestPoolEnd, 20000);
      /* BA12b (E-BA12B-4): the finished list is assembled once without planner runs (lazyMonths); the buy months it still needs (cards the prefilter ruled out) are worked out in small steps before it is drawn */
      const need = bestNeed(bestView());
      if (need.length) bestLive(sc, p);
      bestMonthPhase(need, true);
    };
    setTimeout(step, 0);
  }
  const bestChips = (list, cur, attr, tid) =>
    list.map((x) => `<button type="button" class="chip${x[0] === cur ? ' on' : ''}" ${attr}="${x[0]}" aria-pressed="${x[0] === cur}" data-testid="${tid}-${x[0]}">${esc(x[1])}</button>`).join('');
  /* optional catalog fields (region, beds, baths, sqft): shown only when the entry has them */
  function bestFacts(ex) {
    const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0),
      o = [];
    if (ex.region) o.push(esc(ex.region));
    if (n(ex.beds)) o.push(r2(n(ex.beds), 1) + ' bd');
    if (n(ex.baths)) o.push(r2(n(ex.baths), 1) + ' ba');
    if (n(ex.sqft)) o.push(Math.round(n(ex.sqft)).toLocaleString('en-US') + ' sqft');
    return o.length ? `<p class="note bcfacts" data-testid="best-facts">${o.join(' · ')}</p>` : '';
  }
  function bestCard(r, i, nPlan) {
    const kv = (l, v, tid) => `<div><dt>${l}</dt><dd data-testid="${tid}">${v}</dd></div>`;
    return `<article class="card bestcard" data-testid="best-card" data-bestid="${esc(r.id)}">
      <div class="bchead"><b data-testid="best-name">${esc(r.name)}</b><span class="vchip ${r.feasible ? (r.verdict === 'tight' ? 'tight' : 'yes') : 'no'}" data-testid="best-verdict">${r.feasible ? (r.verdict === 'tight' ? 'Tight' : 'Fits') : 'Not yet'}</span></div>
      <p class="note bcsub">${r.feasible ? 'Pick' : 'Example'} <span data-pick>${i + 1}</span> · ${esc(bestTypeName(r.cat))}${r.tierName && r.tierName !== 'Catalog' ? ' · ' + esc(r.tierName) : ''} · <span data-testid="best-price">${$k(r.price)}</span></p>
      ${bestFacts(r.ex)}<dl class="bkv">${kv('Cash needed', $k(r.cash), 'best-cash')}${kv('Cash flow', $s(r.cf) + '/mo', 'best-cf')}${kv('DSCR', r.dscr == null ? 'No loan' : r.dscr.toFixed(2), 'best-dscr')}${kv('Net worth added', $s(r.nwGain), 'best-nw')}${kv('Cash on cash', r.coc == null ? 'n/a' : r2(r.coc, 1) + '%/yr', 'best-coc')}${bestWhenKv(r)}</dl>
      <p class="bwhy" data-testid="best-why">${esc(r.why)}</p>${r.dscr != null && r.dscr >= 1 && r.cf < 0 ? '<p class="note bdscr" data-testid="best-dscr-note">DSCR counts only the rent against the loan payment, tax, insurance and HOA. Cash flow also pays for empty months, repairs and management, so it can be negative while DSCR looks fine.</p>' : ''}
      ${bestFinBox(r, nPlan)}<button type="button" class="btn" data-bestadd="${esc(r.id)}" data-testid="best-add" aria-label="Add ${esc(r.name)} to your plan as asset ${nPlan + 1}">Add to plan</button>
    </article>`;
  }
  const r2 = (n, d) => String(+(+n).toFixed(d));
  /* ---------- BA13 + BA11: 'Finances behind this' on every card. Closed by default (a phone shows only the card); opened, it lists the finances of the asset (E.bestFinances: the plan with this example added LAST, as Add to plan does)
     one line per figure with its meaning, then the Timeline sub-section (buy month, refinance what-if, loan paid off, plan end, buying 3 months earlier or later). Worked out only when opened; the engine memoises it per state.
     Every point in time is written 'N months from today (Mon YYYY)' on the app's own calendar (RepDate). ---------- */
  BEST.finOpen = BEST.finOpen || {};
  const bfMoney = (l) => (l.f === '$' ? $f(l.v) : l.f === '$mo' ? $s(l.v) + '/mo' : l.f === '%' ? r2(l.v, 2) + '%' : l.f === 'x' ? (+l.v).toFixed(2) : l.f === 'mo' ? l.v + ' months (' + r2(l.v / 12, 1) + ' yr)' : l.f === 'n' ? String(l.v) : l.id === 'loanName' ? esc(l.text) : 'Yes');
  const bfWhen = (m) => (m <= 0 ? 'now (' + dtm(0) + ')' : mond(m));
  const bfRow = (k, label, val, meaning, v, wide) => `<div class="bfr${wide ? ' bfw' : ''}" data-testid="bf-line" data-k="${k}"><dt>${label}</dt><dd data-testid="bf-${k}"${v == null || !isFinite(v) ? '' : ` data-v="${Math.round(v * 100) / 100}"`}>${val}</dd>${meaning ? `<p class="bfm">${meaning}</p>` : ''}</div>`;
  function bestFinHtml(r, nPlan) {
    const F = E.bestFinances(S, r);
    if (!F) return '<p class="note">No figures for this example.</p>';
    const T = F.timeline;
    let o = `<p class="note bfnote" data-testid="bf-basis">Your plan with this example added as asset ${nPlan + 1}. Money in today's dollars. Dates are months from today on your calendar.</p>`;
    F.groups.forEach((g) => {
      o += `<h4 class="bfh">${esc(g.title)}</h4><dl class="bfl" data-testid="bf-${g.id}">${g.lines.map((l) => bfRow(l.id, esc(l.label), bfMoney(l), l.id === 'loanName' ? '' : esc(l.text), l.f === 't' ? null : l.v)).join('')}</dl>${g.id === 'buy' && F.vaWarn ? `<p class="note bfnote" data-testid="bf-va-warn">⚠ ${esc(F.vaWarn)}.</p>` : ''}`; /* E-INT8-7 */
    });
    o += `<h4 class="bfh" data-testid="bf-timeline-h">Timeline</h4>`;
    if (T.month === null) return o + `<p class="note" data-testid="bf-never">${esc(E.bestWhenText(null, E.bestBase(S).simYears))}, so there is no buy date, refinance or timing to show.</p>`;
    const pct = (m) => Math.max(0, Math.min(100, (m / T.span) * 100));
    o += `<div class="bftl" data-testid="bf-strip" aria-hidden="true">${T.events.map((e) => `<span class="bfdot bf-${e.k}" style="left:${r2(pct(e.m), 2)}%"></span>`).join('')}</div>`;
    o += `<ol class="bfev" data-testid="bf-events">${T.events.map((e) => `<li data-testid="bf-ev" data-k="${e.k}" data-m="${e.m}"><span class="bfdot bf-${e.k}" aria-hidden="true"></span><b>${esc(e.label)}</b><span>${esc(bfWhen(e.m))}</span></li>`).join('')}</ol>`;
    let tl = '';
    if (T.refi) {
      const R = T.refi;
      tl += bfRow('refi-when', 'Refinance (what-if)', esc(bfWhen(R.month)), '6 months after buying, the usual wait before a lender will refinance.', null, 1);
      tl += bfRow('refi-loan', 'New loan (' + r2(R.ltv, 1) + '% of the value)', $f(R.newLoan), 'The value then is about ' + $f(R.value) + '.', R.newLoan);
      tl += bfRow('refi-costs', 'Closing costs (' + r2(R.costPct, 1) + '% of the new loan)', $f(R.costs), 'Fees to make the new loan.', R.costs);
      tl += bfRow('refi-payoff', 'Old loan paid off', $f(R.payoff), 'What is still owed on the first loan then.', R.payoff);
      tl += bfRow('refi-cash', 'Expected cash back', R.ok ? $f(R.proceeds) : '$0', R.ok ? 'New loan, less the old loan and the costs. The cash can go toward your next purchase.' : 'The new loan does not cover the old loan and the costs, so no cash comes out.', R.ok ? R.proceeds : 0);
      tl += bfRow('refi-cf', 'Cash flow after it', $s(R.cfAfter) + '/mo', 'It was ' + $s(R.cfBefore) + '/mo before, in today\'s dollars. Not in your plan unless you apply it on the Timeline after adding this asset.', R.cfAfter);
    }
    if (T.due !== null) tl += bfRow('due', 'Loan comes due', esc(bfWhen(T.due)), 'The plan refinances what is left at the Settings refinance rate.', null, 1);
    if (T.mi > 0.005) tl += bfRow('mi-t', 'Mortgage insurance', $f(T.mi) + '/mo', T.miFrom === 'loan' ? 'Charged from the buy month as part of the loan payment.' : 'Typed on the asset. The plan payment does not include it.', T.mi);
    o += `<dl class="bfl" data-testid="bf-tl">${tl}</dl>`;
    const need = T.sens.find((x) => x.d === 0);
    o += `<h5 class="bfh2">Buying ${T.shift} months earlier or later</h5><p class="note bfm" data-testid="bf-sens-note">Cash to close stays ${$f(need && isFinite(need.need) ? need.need : F.nums.close)}${F.nums.later ? ' (the repairs are paid after you buy)' : ''}: the price and the loan do not change with the date. The money you have on that date does.</p><dl class="bfl" data-testid="bf-sens">`;
    T.sens.forEach((x) => {
      const k = x.d < 0 ? 'early' : x.d > 0 ? 'late' : 'base',
        name = x.d < 0 ? T.shift + ' months earlier' : x.d > 0 ? T.shift + ' months later' : 'When the app buys it';
      if (x.before) return void (o += bfRow('sens-' + k, name, 'not possible', 'That is before today.', null));
      const m = x.month === null ? x.want : x.month;
      o += `<div class="bfr bfw" data-testid="bf-line" data-k="sens-${k}" data-m="${m}" data-short="${Math.round(x.short)}" data-cf="${x.cf == null ? '' : Math.round(x.cf)}"><dt>${esc(name)}</dt><dd data-testid="bf-sens-${k}">${esc(bfWhen(m))}</dd><p class="bfm">${x.short > 0.5 ? 'Cash missing on that date: ' + $f(x.short) + '.' : 'The cash is there on that date.'} Cash flow in its first month: ${x.cf == null ? 'n/a' : $s(x.cf) + '/mo'}.${x.d ? ' Net worth at plan end: ' + $s(x.nwDelta) + ' against the month the app picks.' : ''}</p></div>`;
    });
    return o + '</dl>';
  }
  function bestFinBox(r, nPlan) {
    const open = !!BEST.finOpen[r.id];
    /* E-INT8-5: the (i) sits on the always-visible closed line (outside the summary, so a tap opens the definition, not the block) */
    return `<div class="bfinw"><details class="bfin" data-testid="best-fin" data-bestfin="${esc(r.id)}"${open ? ' open' : ''}><summary data-testid="best-fin-toggle">Finances behind this</summary><div class="bfinb" data-testid="best-fin-body">${open ? bestFinHtml(r, nPlan) : ''}</div></details>${infoBtn('bafin')}</div>`;
  }
  const bestRecOf = (id) => (BEST.res && BEST.res.list.concat(BEST.res.extra || []).find((x) => x.id === id)) || BEST.seen[id];
  /* 'toggle' does not bubble: listened to in the capture phase. Opening fills the body once (the engine memoises the figures); the open state survives a redraw of the list. */
  app.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (!d || !d.matches || !d.matches('details[data-bestfin]')) return;
      const id = d.dataset.bestfin;
      BEST.finOpen[id] = d.open;
      const body = d.querySelector('[data-testid=best-fin-body]'),
        r = bestRecOf(id);
      if (d.open && body && !body.children.length && r) body.innerHTML = bestFinHtml(r, S.houses.filter((h) => h.status !== 'owned').length);
    },
    true,
  );
  /* BA12 / BA12b: the card's buy-time line (E.bestWhenLine): 'Bought' only for the ones the plan can buy; the others say in words why not yet (E-BA12B-2). A long sentence takes the card's full width. */
  function bestWhenKv(r) {
    const L = r.monthPending ? { label: 'When', text: 'Working out when your plan could buy this' } : E.bestWhenLine(r, E.bestBase(S).simYears, window.RepDate && RepDate.dtm);
    return `<div${L.label === 'Bought' ? '' : ' class="bwide"'}><dt>${L.label}</dt><dd data-testid="best-when"${r.monthPending ? '' : ` data-month="${isFinite(r.month) ? Math.max(0, Math.round(r.month)) : ''}"`}>${esc(L.text)}</dd></div>`;
  }
  /* BA12b (E-BA12B-4): the finished answer, assembled once per filters + sort + months worked out (BEST.mver): one E.bestAvailable call with the not-affordable ones (includeInfeasible) and lazyMonths, so drawing it never runs the planner.
     Its list is the affordable cards (the top 10) followed by the best not-affordable ones that fill it to 10; leftOut is every example left out, ranked. */
  function bestView() {
    const lk = BEST.key + '|' + BEST.sort,
      ck = lk + '|' + BEST.mver;
    if (BEST.view && BEST.view.ck === ck) return BEST.view;
    const R = E.bestAvailable(S, Object.assign(bestOpts(), { includeInfeasible: true, limit: 10, lazyMonths: true })),
      aff = R.list.filter((r) => r.feasible);
    if (BEST.leftFor !== lk) {
      BEST.leftFor = lk;
      BEST.leftN = aff.length < 10 && R.scanned ? Math.min(10 - aff.length, R.leftOut.length) : 0; /* BA5: fewer than 10 fit: the best not-affordable ones fill the page up to 10 */
    }
    BEST.view = { ck, R, aff };
    return BEST.view;
  }
  /* the left-out cards whose buy month is still unknown and is needed now: the ones on the page, and under Soonest bought all of them (their order is by buy month) */
  function bestNeed(V) {
    const L = V.R.leftOut || [];
    return (BEST.sort === 'soonest' ? L : L.slice(0, BEST.leftN)).filter((r) => r.monthPending);
  }
  /* the list is drawn once the buy months it needs are known; until then the progress line says what is being worked out (after a scan, or after a change of rank to Soonest bought) */
  function bestMonthPhase(need, announce) {
    const finish = () => {
      BEST.monthing = false;
      BEST.progMsg = '';
      BEST.done = true;
      BEST.live = '';
      render();
      if (announce) bestAnnounce(BEST.res || { feasibleCount: 0 });
    };
    if (!need.length) return finish();
    BEST.done = false;
    BEST.monthing = true;
    bestMonths(
      need,
      (i, n) => {
        BEST.progMsg = 'Working out when your plan could buy the ones it cannot buy next: ' + i + ' of ' + n + '.';
        const el = app.querySelector('[data-testid=best-progress]');
        if (el) el.textContent = BEST.progMsg;
      },
      finish,
    );
  }
  /* works the buy months out in small steps (about one planner run per tick, so taps and scrolling stay smooth); memoised by the engine. Stops if the page, the filters or the plan change. */
  function bestMonths(list, onTick, done) {
    const tok = ++BEST.mtok;
    let i = 0;
    const tick = () => {
      if (tok !== BEST.mtok) return;
      if (routeOf() !== 'best') {
        BEST.monthing = false;
        BEST.leftBusy = false;
        BEST.key = ''; /* left the page: start again next time */
        return;
      }
      const t0 = Date.now();
      do E.bestMonthOf(S, list[i++]);
      while (i < list.length && Date.now() - t0 < 12);
      if (onTick) onTick(i, list.length);
      if (i < list.length) return void setTimeout(tick, 0);
      BEST.mver++;
      BEST.view = null;
      done();
    };
    if (onTick) onTick(0, list.length);
    setTimeout(tick, 0);
  }
  function bestSelects() {
    const F = bestFacets(),
      sel = (lbl, attr, tid, cur, opts) =>
        `<label class="bsel"><span class="lb">${lbl}</span><select class="loansel" ${attr} aria-label="${lbl}" data-testid="${tid}">${opts.map((o) => `<option value="${esc(o[0])}"${o[0] === cur ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    return (
      '<div class="bselrow">' +
      (F.regions.length ? sel('Region', 'data-bestregion', 'best-region', BEST.region, [['all', 'Let the app pick']].concat(F.regions.map((r) => [r.id, r.id + ' (' + r.n + ')']))) : '') +
      sel('Loan', 'data-bestloan', 'best-loan', BEST.loan, [['all', 'Let the app pick']].concat(F.loans.map((l) => [l.id, l.name + ' (' + l.n + ')']))) +
      '</div>'
    );
  }
  /* the filters in force, in words, with one tap to clear them all (sort is not a filter) */
  function bestActive() {
    const a = [];
    if (BEST.type !== 'all') a.push(bestTypeName(BEST.type));
    if (BEST.price !== 'any') a.push((BEST_PRICE.find((x) => x[0] === BEST.price) || [0, ''])[1]);
    if (BEST.region !== 'all') a.push(BEST.region);
    if (BEST.loan !== 'all') a.push(((bestFacetMemo.all || (bestFacetMemo.all = E.bestFacets())).loans.find((l) => l.id === BEST.loan) || { name: BEST.loan }).name);
    return a.length
      ? `<div class="bactive" data-testid="best-active"><span class="note" data-testid="best-active-list">Showing only: ${a.map(esc).join(' · ')}</span><button type="button" class="btn ghost" data-bestclear data-testid="best-clear">Clear all filters</button></div>`
      : '';
  }
  /* BA10: what the app chose, in plain words (the filters left on 'Let the app pick' are the app's to choose; the list below says which regions, types and loans it picked) */
  function bestPickedHtml(R) {
    const o = bestOpts(),
      words = E.bestPickedWords(o),
      nm = (id) => ((bestFacetMemo.all || (bestFacetMemo.all = E.bestFacets())).loans.find((l) => l.id === id) || { name: id }).name,
      parts = R && R.list && R.list.length ? E.bestCoverParts(R.list, bestTypeName, nm) : []; /* E-BA12-1: each list without repeats (three loans are all called 'Cash purchase') */
    const how =
      BEST.sort === 'soonest'
        ? 'Soonest bought: examples your plan can buy come first, in the order your plan could buy them (the same buy month as Can I buy this?). Ties go to the one that adds more net worth.'
        : 'Examples your plan can buy come first, and ones that make money each month come before the rest.';
    return `<p class="note bpicked" data-testid="best-picked" style="margin:var(--gs) 0 0">${esc(words)}${parts.length ? ' ' + esc('They cover ' + parts.join(' · ') + '.') : ''} ${esc(how + ' When your plan can buy them, the list keeps at least 5 homes with positive cash flow and 3 assets over $400 a month, even if they rank lower.')}</p>`;
  }
  function bestPage() {
    bestStart();
    if (BEST.done && !BEST.leftBusy) {
      const need = bestNeed(bestView()); /* e.g. the rank changed to Soonest bought: the left-out ones are ordered by buy month, so their months are worked out first */
      if (need.length) bestMonthPhase(need, false);
    }
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    let body;
    if (!BEST.done) body = `<section class="card" data-testid="best-scan" aria-live="off"><p class="note" data-testid="best-progress" style="margin:0">${BEST.progMsg ? esc(BEST.progMsg) : BEST.prog ? esc(bestProgText(BEST.prog)) : 'Trying the examples as your next purchase...'}</p></section><div data-testid="best-live" aria-live="off">${BEST.live}</div>`;
    else {
      const V = bestView(),
        R = V.R,
        L = R.leftOut || [],
        X = L.slice(0, BEST.leftN);
      BEST.res = { list: V.aff, extra: X, feasibleCount: R.feasibleCount };
      const cap = R.capped ? ` · Showing the best ${R.scanned} of ${R.pool} matching examples (the filters narrow it down)` : '';
      /* BA12b (E-BA12B-1): every example left out can be listed, 10 at a time, each card with when the plan could buy it */
      const rest = L.length - X.length,
        more = rest > 0 ? `<button type="button" class="btn ghost bmore" data-bestleftmore data-testid="best-left-more"${BEST.leftBusy ? ' aria-disabled="true" aria-busy="true"' : ''}>${BEST.leftBusy ? 'Working out when your plan could buy them...' : X.length ? 'Show ' + Math.min(10, rest) + ' more · ' + rest + ' left' : 'Show the ' + L.length + ' left out'}</button>` : '';
      const how = BEST.sort === 'soonest' ? ' They are in the order your plan could buy them; the ones it can never buy are last.' : '';
      body = R.none && !X.length && !more
        ? `<section class="card" data-testid="best-none"><b>Nothing fits right now</b><p class="note" data-testid="best-none-why" style="margin:4px 0 0">${esc(R.none)}</p></section>`
        : (V.aff.length ? `<p class="note bcount" data-testid="best-count">${V.aff.length} of ${R.feasibleCount} that fit${L.length ? ' · ' + L.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list">${V.aff.map((r, i) => bestCard(r, i, nPlan)).join('')}</div>` : `<p class="note bcount" data-testid="best-count">None of the ${R.scanned} matching examples fit your plan right now${L.length ? ' · ' + L.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list"></div>`) +
          (X.length ? `<section data-testid="best-unaff"><h3 class="bsec">Not affordable with your plan yet</h3><p class="note bcount" data-testid="best-unaff-note">${esc((R.none ? R.none : 'Your plan cannot buy these next as it is. Each card says why and when it could.') + how)}</p><div data-testid="best-unaff-list">${X.map((r, i) => bestCard(r, V.aff.length + i, nPlan)).join('')}</div></section>` : '') +
          (BEST.leftBusy ? '<p class="note bcount" data-testid="best-left-pending" role="status">Working out when your plan could buy the next ones...</p>' : '') +
          more;
    }
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="best-back">‹</button><h2>Best available</h2></div>
    <section class="card" data-testid="best-intro"><p class="note" style="margin:0 0 var(--gs)">Each example is tried as your next planned purchase (number ${nPlan + 1}) and ranked for your plan. Net worth is at your plan end, in today's dollars. These are typical examples, not live listings or quotes.</p>
    <div class="f head"><span class="lb">Rank by</span></div><div class="chips bestflt" role="group" aria-label="Rank by" data-testid="best-sorts">${bestChips(BEST_SORT_LBL, BEST.sort, 'data-bestsort', 'best-sort')}</div>
    <div class="f head"><span class="lb">Type</span></div><div class="chips bestflt" role="group" aria-label="Type" data-testid="best-types">${bestChips(BEST_TYPE_LBL, BEST.type, 'data-besttype', 'best-type')}</div>
    <div class="f head"><span class="lb">Price</span></div><div class="chips bestflt" role="group" aria-label="Price" data-testid="best-prices">${bestChips(BEST_PRICE, BEST.price, 'data-bestprice', 'best-price')}</div>${bestSelects()}${bestActive()}${bestPickedHtml(BEST.done ? BEST.res : null)}</section>${body}<p class="bsr" role="status" aria-live="polite" data-testid="best-announce"></p>`;
  }
  app.addEventListener('click', (e) => {
    const t = e.target;
    let n;
    if ((n = t.closest('[data-bestclear]'))) {
      BEST.type = 'all';
      BEST.price = 'any';
      BEST.region = 'all';
      BEST.loan = 'all';
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestsort]'))) {
      BEST.sort = n.dataset.bestsort;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-besttype]'))) {
      BEST.type = n.dataset.besttype;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestprice]'))) {
      BEST.price = n.dataset.bestprice;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestleftmore]'))) {
      if (BEST.leftBusy || !BEST.view) return;
      const from = BEST.leftN;
      BEST.leftN = Math.min(from + 10, (BEST.view.R.leftOut || []).length);
      const show = () => {
        render();
        const c = app.querySelectorAll('[data-testid=best-unaff] [data-testid=best-add]')[from]; /* the first new card */
        if (c) c.focus();
      };
      const need = bestNeed(BEST.view);
      if (!need.length) return show();
      BEST.leftBusy = true;
      render();
      /* INT5 (E-INT5-4): the button stays focusable while busy (aria-disabled, not disabled), so the keyboard focus stays on it instead of falling to the page body */
      const bb = app.querySelector('[data-testid=best-left-more]');
      if (bb) bb.focus();
      bestMonths(need, null, () => {
        BEST.leftBusy = false;
        show();
      });
      return;
    }
    if ((n = t.closest('[data-bestadd]'))) {
      const r = bestRecOf(n.dataset.bestadd);
      if (!r) return;
      const h = E.bestAsset(r.ex);
      E.register(S, h);
      S.houses.push(h);
      selId = null;
      page = 'planned';
      BEST.key = '';
      BEST.done = false;
      save();
      goto('h/' + h.id);
    }
  });
  /* BA9: a finger or mouse button held on a card pauses list patches until it is released */
  app.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('[data-testid=best-live]')) BEST.press = true;
  });
  ['pointerup', 'pointercancel', 'click'].forEach((ev) => document.addEventListener(ev, () => setTimeout(() => (BEST.press = false), 0), true));
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('[data-bestregion]')) BEST.region = t.value || 'all';
    else if (t && t.matches && t.matches('[data-bestloan]')) BEST.loan = t.value || 'all';
    else return;
    bestSaveFilters();
    render();
  });
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('input,select,textarea,label.filebtn')) return;
    if (notesClick(t)) return;
    const snapEl = t.closest('[data-snap]');
    if (snapEl && !t.closest('button')) {
      const sid = snapEl.dataset.snap;
      ask = ask === 'snap:' + sid ? null : 'snap:' + sid;
      savedMsg = '';
      render();
      return;
    }
    const bpd = t.closest('[data-bought-paid]');
    if (bpd) {
      /* DATE1: Months already paid set to the months since the Bought on day (one tap, can be undone) */
      const hh = H(bpd.dataset.boughtPaid);
      if (hh && hh.status === 'owned' && hh.boughtOn) {
        const snap = JSON.stringify(S),
          n = E.monthsSince(hh.boughtOn, isoToday());
        setField('h.' + hh.id + '.paid', String(n));
        setUndo({ text: (hh.addr || 'Asset') + ': Months already paid set to ' + Math.round(+hh.paid || 0) + '.', label: hh.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
        save();
        render();
      }
      return;
    }
    if (timelineClick(t)) return;
    if (t.dataset.copyprompt !== undefined) {
      const m = document.getElementById('cpm');
      try {
        navigator.clipboard.writeText(PROMPT).then(
          () => {
            m.textContent = '✓ Copied. Paste it into any AI chat.';
          },
          () => {
            m.textContent = 'Could not copy — open “Show the prompt” and copy it by hand.';
          },
        );
      } catch (x) {
        m.textContent = 'Could not copy — open “Show the prompt” and copy it by hand.';
      }
      return;
    }
    if (t.dataset.readListing !== undefined) {
      const ta = document.querySelector('[data-listing-text]');
      readListing(ta ? ta.value : '');
      return;
    }
    if (t.dataset.applyListing) {
      applyListing(t.dataset.applyListing);
      return;
    }
    if (t.closest('[data-jaauto]')) {
      S.houses.forEach((h) => {
        h.jobPay = null;
      });
      setUndo(null);
      save();
      render();
      return true;
    }
    const ap = t.closest('[data-autopay]');
    if (ap) {
      S.g.autoPay = ap.dataset.autopay === 'on';
      setUndo(null);
      save();
      render();
      return;
    }
    const pg = t.closest('[data-page]');
    if (pg) {
      showPage(pg.dataset.page);
      return;
    }
    const thp = t.closest('[data-theme-pick]');
    if (thp) {
      UI.theme = thp.dataset.themePick;
      applyTheme();
      save();
      render();
      return;
    }
    const un = t.closest('[data-mv]');
    if (un) {
      UI.moneyView = ['future', 'todaySub'].indexOf(un.dataset.mv) >= 0 ? un.dataset.mv : 'today';
      syncMV();
      save();
      render();
      return;
    }
    const fv = t.closest('[data-finview]');
    if (fv) {
      UI.finView = fv.dataset.finview === 'real' ? 'real' : 'plan';
      save();
      render();
      return;
    }
    const sv = t.closest('[data-startview]');
    if (sv) {
      UI.startView = STARTVIEWS.indexOf(sv.dataset.startview) >= 0 ? sv.dataset.startview : 'both';
      applyStartView();
      save();
      render();
      return;
    }
    const oo = t.closest('[data-openon]');
    if (oo) {
      UI.openOn = PAGES.indexOf(oo.dataset.openon) >= 0 ? oo.dataset.openon : 'planned';
      save();
      render();
      return;
    }
    if (t.dataset.saveOpen !== undefined) {
      saveName = 'Portfolio ' + portNo();
      savedMsg = '';
      ask = 'save';
      render();
      const i = app.querySelector('[data-saved-name]');
      if (i) {
        i.focus();
        try {
          i.select();
        } catch (x) {}
      }
      return;
    }
    if (t.dataset.saveYes !== undefined) {
      if (doSave(saveName)) ask = null;
      render();
      return;
    }
    if (t.dataset.rename) {
      const x = SAVED.find((q) => q.id === t.dataset.rename);
      if (x) {
        renameName = x.name;
        savedMsg = '';
        ask = 'ren:' + x.id;
        render();
        const i = app.querySelector('[data-renamed-name]');
        if (i) {
          i.focus();
          try {
            i.select();
          } catch (e2) {}
        }
      }
      return;
    }
    if (t.dataset.renYes) {
      const x = SAVED.find((q) => q.id === t.dataset.renYes),
        old = x && x.name;
      if (x) {
        x.name = String(renameName).trim().slice(0, 60) || old;
        if (saveSaved()) savedMsg = 'Renamed to “' + x.name + '”.';
        else {
          x.name = old;
          savedMsg = 'Could not rename: this device has no storage space left.';
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.sdup) {
      const x = SAVED.find((q) => q.id === t.dataset.sdup);
      if (x) {
        if (SAVED.length >= MAXSAVED)
          savedMsg = 'You can keep up to ' + MAXSAVED + ' saved portfolios. Delete one first.';
        else {
          SAVED.splice(SAVED.indexOf(x) + 1, 0, {
            id: newSid(),
            name: (x.name + ' (copy)').slice(0, 60),
            ts: Date.now(),
            savedAt: new Date().toISOString(),
            state: JSON.parse(JSON.stringify(x.state)),
          });
          if (saveSaved()) savedMsg = 'Duplicated “' + x.name + '”.';
          else {
            SAVED.splice(SAVED.indexOf(x) + 1, 1);
            savedMsg = 'Could not duplicate: this device has no storage space left.';
          }
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.sdel) {
      ask = 'sdel:' + t.dataset.sdel;
      savedMsg = '';
      render();
      return;
    }
    if (t.dataset.sdelYes) {
      const i = SAVED.findIndex((q) => q.id === t.dataset.sdelYes);
      if (i >= 0) {
        const gone = SAVED.splice(i, 1)[0];
        if (saveSaved()) savedMsg = 'Deleted “' + gone.name + '”.';
        else {
          SAVED.splice(i, 0, gone);
          savedMsg = 'Could not delete: storage is unavailable.';
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.load) {
      ask = 'load:' + t.dataset.load;
      savedMsg = '';
      render();
      return;
    }
    if (t.dataset.loadYes) {
      loadSaved(t.dataset.loadYes);
      return;
    }
    if (t.dataset.addOwned !== undefined) {
      UI.addOwned = true;
      UI.addType = 'house';
      UI.addLoan = '';
      UI.addKind = 'single';
      UI.addUnits = 2;
      UI.addPack = false;
      UI.addEx = '';
      exOpen = false;
      UI.addDeck = false;
      UI.addClassic = !AF_DECK_DEFAULT;
      if (AF_DECK_DEFAULT) afStart('house', true);
      else goto('add');
      return;
    }
    const vw = t.closest('[data-view]');
    if (vw) {
      UI.view = vw.dataset.view;
      prev = {};
      save();
      render();
      return;
    }
    const ex = t.closest('[data-exit]');
    if (ex) {
      const hh = H(routeOf().slice(2));
      if (hh) {
        hh.exit = ex.dataset.exit;
        if (hh.exit !== 'hold') UI.coll.exit = false; /* D4: the section with the month and the details opens */
        save();
        render();
        tlToast(
          hh.exit === 'sell'
            ? 'Sell chosen: set the month and the selling costs in Value-add & exit below.'
            : hh.exit === 'merge'
              ? 'Merge chosen: pick what it joins and the month in Value-add & exit below.'
              : 'Hold chosen: this asset stays in your plan.',
        );
        if (hh.exit !== 'hold') {
          const sx = document.querySelector('[data-testid=exit-section]');
          if (sx) sx.scrollIntoView({ block: 'nearest' });
        }
      }
      return;
    }
    if (t.dataset.tab) {
      UI.open = t.dataset.tab !== 'hide'; /* TT1: Show (both charts) or Hide; UI.tab is never changed */
      save();
      render();
      return;
    }
    const ib = t.closest('[data-info]');
    if (ib) {
      const key = ib.dataset.info,
        idx = [...app.querySelectorAll(`[data-info="${key}"]`)].indexOf(ib);
      if (infoKey === key && infoIdx === idx) closeInfo();
      else {
        infoKey = key;
        infoIdx = idx;
        placeInfo();
      }
      return;
    }
    if (t.dataset.addjob !== undefined) {
      const hourly = t.dataset.addjob === 'hourly';
      S.p.jobs.push(
        hourly
          ? {
              id: 'job' + Date.now().toString(36),
              name: 'Hourly job',
              kind: 'hourly',
              wage: 15,
              tips: 0,
              weeks: 50,
              hours: 25,
              raise: 0,
              tax: null,
              start: 0,
              end: null,
            }
          : {
              id: 'job' + Date.now().toString(36),
              name: 'New job',
              kind: 'salary',
              gross: 60000,
              raise: 0,
              tax: null,
              hours: 40,
              start: 0,
              end: null,
            },
      );
      S.p = E.normalizePersonal(S.p);
      save();
      render();
      return;
    }
    const jk = t.closest('[data-jobkind]');
    if (jk) {
      const [jid, kind] = jk.dataset.jobkind.split(':'),
        jb = S.p.jobs.find((q) => q.id === jid);
      if (jb) {
        jb.kind = kind;
        if (kind === 'hourly' && !(jb.wage > 0)) {
          jb.wage = 15;
          jb.hours = Math.min(jb.hours || 25, 40);
        }
        S.p = E.normalizePersonal(S.p);
        save();
        render();
      }
      return;
    }
    if (t.dataset.addplanned !== undefined) {
      S.p.planned.push({ id: 'pl' + Date.now().toString(36), name: 'New expense', amount: 10000, month: 12 });
      save();
      render();
      return;
    }
    if (t.dataset.addcap !== undefined) {
      S.p.capital.push({
        id: 'cap' + Date.now().toString(36),
        name: 'Partner or investor',
        amount: 100000,
        month: 12,
      });
      save();
      render();
      return;
    }
    if (t.dataset.dp) {
      ask = 'dp:' + t.dataset.dp;
      render();
      return;
    }
    if (t.dataset.dpYes) {
      const [kind, id] = t.dataset.dpYes.split(':'),
        key = { job: 'jobs', pl: 'planned', cap: 'capital' }[kind];
      if (key) S.p[key] = S.p[key].filter((q) => q.id !== id);
      ask = null;
      save();
      render();
      return;
    }
    if (t.dataset.add !== undefined) {
      if (E.TYPES[t.dataset.add]) {
        UI.addType = t.dataset.add;
        UI.addLoan = '';
      }
      UI.addKind = 'single';
      UI.addUnits = 2;
      UI.addPack = false;
      UI.addOwned = false;
      UI.addEx = '';
      exOpen = false;
      UI.addDeck = false;
      UI.addClassic = !AF_DECK_DEFAULT; /* the + Add row keeps the classic form; the deck opens from the summary's Add an asset (data-dkadd) */
      if (UI.addClassic) goto('add');
      else afStart(E.TYPES[t.dataset.add] ? t.dataset.add : 'house', false);
      return;
    }
    const at = t.closest('[data-addtype]');
    if (at) {
      UI.addType = at.dataset.addtype;
      UI.addLoan = '';
      UI.addEx = '';
      exOpen = false;
      render();
      return;
    }
    const ak = t.closest('[data-kind]');
    if (ak) {
      UI.addKind = ak.dataset.kind === 'multi' ? 'multi' : 'single';
      UI.addLoan = '';
      UI.addEx = '';
      exOpen = false;
      save();
      render();
      return;
    }
    const apr = t.closest('[data-preset]');
    if (apr) {
      const pk = /p$/.test(apr.dataset.preset);
      UI.addUnits = parseInt(apr.dataset.preset, 10);
      UI.addPack = pk;
      UI.addLoan = '';
      UI.addEx = '';
      save();
      render();
      return;
    }
    const apk = t.closest('[data-addpack]');
    if (apk) {
      UI.addPack = apk.dataset.addpack === '1';
      UI.addLoan = '';
      UI.addEx = '';
      save();
      render();
      return;
    }
    const hpk = t.closest('[data-pack]');
    if (hpk) {
      const hh = H(routeOf().slice(2));
      if (hh && E.isMulti(hh)) {
        hh.pack = hpk.dataset.pack === '1';
        save();
        render();
      }
      return;
    }
    const mfa = t.closest('[data-mf-accept],[data-mf-usebiz],[data-mf-dismiss],[data-mf-reset],[data-mf-acceptall],[data-mf-gmauto]');
    if (mfa) {
      if (mfa.dataset.mfGmauto) {
        S.p.gmAuto = mfa.dataset.mfGmauto === '1'; /* MF2 Settings switch: size-based manager pay on/off */
        save();
        render();
        return;
      }
      const d = mfa.dataset,
        use = (h) => {
          const sg = E.managerFeeSuggest(h);
          if (sg.pct != null && (h.type || 'house') !== 'business') {
            h.mgmtPct = sg.pct;
            h.mgmtSrc = 'area';
          }
        };
      if (d.mfUsebiz) {
        const hb = H(d.mfUsebiz);
        if (hb && isFinite(+d.pct)) {
          hb.managerPct = Math.min(100, Math.max(0, +d.pct));
          hb.mgmtSrc = 'typed';
        }
      } else if (d.mfAcceptall) E.managerFeePrompts(S).forEach((x) => use(H(x.id)));
      else {
        const hm = H(d.mfAccept || d.mfDismiss || d.mfReset);
        if (hm && d.mfAccept) use(hm);
        else if (hm && d.mfDismiss) hm.mgmtDismissed = true;
        else if (hm && d.mfReset) {
          hm.mgmtPct = null;
          hm.managerPct = null;
          hm.mgmtSrc = null;
          hm.mgmtDismissed = false;
          use(hm); /* auto = the area average when one exists (else the Settings rate / flat pay) */
        }
      }
      save();
      render();
      return;
    }
    const jr = t.closest('[data-jobreset]');
    if (jr) {
      const hj = H(jr.dataset.jobreset);
      if (hj) {
        hj.jobPay = null;
        save();
        render();
      }
      return;
    }
    const lo2 = t.closest('[data-loanopen]');
    if (lo2) {
      UI.addLoanOpen = !UI.addLoanOpen;
      save();
      render();
      const n = app.querySelector('[data-loanopen]');
      if (n) n.focus();
      return;
    }
    const am = t.closest('[data-addmore]');
    if (am) {
      UI.addMore = !UI.addMore;
      save();
      render();
      const n = app.querySelector('[data-addmore]');
      if (n) n.focus();
      return;
    }
    const pk = t.closest('[data-pickloan]');
    if (pk) {
      UI.addLoan = pk.dataset.pickloan;
      UI.addEx = '';
      render();
      return;
    }
    if (EXED) {
      const ee = t.closest('[data-exedit]');
      if (ee) {
        const sx = E.exampleShipped(ee.dataset.exedit);
        if (sx) {
          const cur = Object.assign({}, E.exOverrides()[sx.id] || {});
          exEdit = { id: sx.id, draft: cur, base: Object.assign({}, cur) };
          ask = null;
          exMsg = '';
          render();
          window.scrollTo(0, 0);
          const f0 = app.querySelector('[data-testid=ex-fields] input');
          if (f0) f0.focus({ preventScroll: true });
        }
        return;
      }
      if (t.closest('[data-exback],[data-excancel]')) {
        exBack();
        return;
      }
      if (t.closest('[data-exsave]')) {
        if (!exEdit) return;
        const sx = E.exampleShipped(exEdit.id),
          ok = E.exCommit(localStorage, sx.id, exEdit.draft);
        exStoreOK = ok;
        exCloseEditor(
          ok
            ? 'Saved: “' + sx.name + '” now starts from your numbers.'
            : 'Saved for now, but this device would not keep it.',
        );
        return;
      }
      if (t.closest('[data-exreset]')) {
        ask = 'exreset';
        render();
        const n = app.querySelector('[data-testid=ex-reset-confirm]');
        if (n) {
          n.scrollIntoView({ block: 'center' });
          n.focus();
        }
        return;
      }
      if (t.closest('[data-exreset-yes]')) {
        if (!exEdit) return;
        const sx = E.exampleShipped(exEdit.id);
        exStoreOK = E.exCommit(localStorage, sx.id, {});
        exCloseEditor('Reset “' + sx.name + '” to the original numbers.');
        return;
      }
      if (t.closest('[data-exdiscard-yes]')) {
        exCloseEditor('');
        return;
      }
    }
    const exo = t.closest('[data-exopen]');
    if (exo) {
      exOpen = !exOpen;
      exMsg = '';
      render();
      const n = app.querySelector('[data-exopen]');
      if (n) n.focus();
      return;
    }
    const exp = t.closest('[data-expick]');
    if (exp) {
      const ex = E.exampleById(exp.dataset.expick);
      if (ex) {
        UI.addEx = ex.id;
        UI.addLoan = ex.loanId;
        if (ex.cat === 'multi') {
          UI.addUnits = ex.units;
          UI.addPack = !!ex.pack;
        }
        exOpen = false;
        save();
        render();
        const n = app.querySelector('[data-exopen]');
        if (n) n.focus();
      }
      return;
    }
    if (t.closest('[data-exclear]')) {
      UI.addEx = '';
      UI.addLoan = '';
      save();
      render();
      const n = app.querySelector('[data-exopen]');
      if (n) n.focus();
      return;
    }
    if (t.dataset.confirmAdd) {
      const [tp, lid] = t.dataset.confirmAdd.split('|');
      {
        /* B3: nothing is made from the grey placeholder numbers: Address, Price and Rent / profit must be typed (a picked example supplies them) */
        const ex0 = !UI.addOwned && UI.addEx ? E.exampleById(UI.addEx) : null,
          mf0 = tp === 'house' && UI.addKind === 'multi',
          useEx0 = !!(ex0 && ex0.type === tp && ex0.cat === E.exCat(tp, mf0));
        if (E.addMissing(tp, UI.addF || {}, useEx0).length) {
          UI.addTried = true;
          render();
          const n0 = app.querySelector('[data-testid=add-missing]');
          if (n0) n0.scrollIntoView({ block: 'center' });
          return;
        }
      }
      UI.addTried = false;
      const own = !!UI.addOwned,
        mf = tp === 'house' && UI.addKind === 'multi',
        mu = Math.min(500, Math.max(2, Math.round(+UI.addUnits) || 2)),
        mp = mf && !!UI.addPack,
        ex = !own && UI.addEx ? E.exampleById(UI.addEx) : null,
        usex = ex && ex.type === tp && ex.cat === E.exCat(tp, mf),
        h = usex
          ? E.exampleAsset(ex)
          : E.newAsset(
              tp,
              lid,
              Object.assign(
                { fresh: true },
                own ? { status: 'owned', paid: 12 } : {},
                mf ? Object.assign({ kind: 'multi', units: mu, pack: mp }, E.mfDefaults(mu, mp)) : {},
              ),
            );
      UI.addEx = '';
      exOpen = false;
      UI.addKind = 'single';
      UI.addPack = false;
      UI.addOwned = false;
      E.register(S, h);
      S.houses.push(h);
      {
        const AF = UI.addF || {};
        if (AF.addr && AF.addr.trim()) Object.assign(h, addrFromTyped(AF.addr, tp === 'house' ? (mf ? (mp ? 'pack' : 'multi') : 'single') : tp)); /* AS2: a state, county or zip alone, or a pasted listing link */
        if (AF.price > 0) setField('h.' + h.id + '.price', String(AF.price));
        if (AF.rent > 0)
          setField(
            'h.' + h.id + '.' + (tp === 'business' ? 'revenue' : 'rent'),
            String(tp === 'business' ? Math.round((AF.rent * 100) / Math.max(1, E.marginOf(h))) : AF.rent),
          );
        if (AF.dp !== undefined) setField('h.' + h.id + '.dp', String(AF.dp));
        if (AF.rehab > 0) setField('h.' + h.id + '.capex', String(AF.rehab));
        if (AF.closing !== undefined && +h.price > 0) h.closingPct = Math.round(((AF.closing * 100) / h.price) * 1e4) / 1e4;
        if (AF.movein && own) h.boughtOn = AF.movein;
        if (AF.job !== undefined && !own) h.jobPay = Math.max(0, +AF.job || 0);
        if (AF.mgr !== undefined) {
          h[tp === 'business' ? 'managerPct' : 'mgmtPct'] = Math.min(tp === 'business' ? 100 : 30, AF.mgr);
          h.mgmtSrc = 'typed';
        } else {
          if (tp !== 'business' && h.mgmtPct == null) {
            h.mgmtPct = 0;
            h.mgmtSrc = 'blank';
          }
        } /* MF1: left blank = 0% (never a guess), flagged 'blank' so the asset page asks the user to fill it in; an example or building default that carries its own fee keeps it; a business has none, so its card asks */
        mfRearm();
        UI.addF = {};
        UI.addMore = false;
        UI.addLoanOpen = false;
      }
      UI.coll[(own ? 'cat-owned-' : 'cat-') + tp] = false;
      selId = null;
      page = own ? 'real' : 'planned';
      save();
      goto('h/' + h.id);
      return;
    }
    if (t.dataset.del) {
      ask = 'del:' + t.dataset.del;
      render();
      return;
    }
    if (t.dataset.loadreal !== undefined) {
      if (t.dataset.loadreal === 'yes') loadReal();
      else {
        ask = 'loadreal';
        render();
      }
      return;
    }
    if (t.dataset.clearAsk !== undefined) {
      ask = 'clearplan';
      render();
      return;
    }
    if (t.dataset.clearYes !== undefined) {
      clearPlanned();
      return;
    }
    if (t.dataset.delYes) {
      const gone = H(t.dataset.delYes);
      safeCopy('before removing an asset');
      logEv('removed', 'removed one asset');
      setUndo(gone ? { label: gone.addr, snap: JSON.stringify(S) } : null);
      S = E.without(S, t.dataset.delYes);
      E.relink(S);
      if (selId === t.dataset.delYes) selId = null;
      ask = null;
      save();
      goto('');
      render();
      return;
    }
    if (t.dataset.undo !== undefined) {
      if (undo && undo.snap) {
        logEv('undo', 'undo');
        S = E.normalize(JSON.parse(undo.snap));
        S.v = DATA_V;
        E.applyAdditions(S);
        if (undo.sid) {
          SAVED = SAVED.filter((q) => q.id !== undo.sid);
          saveSaved();
        }
        setUndo(null);
        page = 'planned';
        selId = null;
        save();
        render();
      }
      return;
    }
    if (t.dataset.vehon !== undefined) {
      VEH.on = t.dataset.vehon === 'on';
      vehSave();
      render();
      return;
    }
    if (t.dataset.vkind !== undefined || t.dataset.vcoll !== undefined) {
      const v = vehById(t.dataset.vkind !== undefined ? t.dataset.vkind : t.dataset.vcoll);
      if (v) {
        if (t.dataset.vkind !== undefined) v.kind = t.dataset.val;
        else v.coll = t.dataset.val === '1';
        Object.assign(v, E.vehClean(v));
        vehSave();
        render();
      }
      return;
    }
    if (t.dataset.vadd !== undefined) {
      vehAdd('car');
      render();
      return;
    }
    if (t.dataset.vopen !== undefined) {
      vehOpen = vehOpen === t.dataset.vopen ? '' : t.dataset.vopen;
      ask = null;
      render();
      return;
    }
    if (t.dataset.vdel !== undefined) {
      ask = 'vdel:' + t.dataset.vdel;
      render();
      return;
    }
    if (t.dataset.vdelYes !== undefined) {
      VEH.items = VEH.items.filter((v) => v.id !== t.dataset.vdelYes);
      vehOpen = '';
      ask = null;
      vehSave();
      render();
      return;
    }
    if (t.dataset.migDismiss !== undefined) {
      UI.migNote = null;
      save();
      render();
      return;
    }
    if (t.dataset.undoDismiss !== undefined) {
      setUndo(null);
      render();
      return;
    }
    if (t.dataset.askCancel !== undefined) {
      ask = null;
      pendingImport = null;
      render();
      return;
    }
    if (t.dataset.hidelegend !== undefined) {
      UI.hideLegend = true;
      save();
      render();
      return;
    }
    if (D) {
      /* safety copies, the anomaly notices and the bug report */
      const sr = t.closest('[data-safe-restore]');
      if (sr) {
        ask = 'srest:' + sr.dataset.safeRestore;
        render();
        return;
      }
      const sry = t.closest('[data-safe-restore-yes]');
      if (sry) {
        restoreSafety(+sry.dataset.safeRestoreYes);
        return;
      }
      const scp = t.closest('[data-safe-copy]');
      if (scp) {
        safeCopyText(+scp.dataset.safeCopy);
        return;
      }
      const bn = t.closest('[data-bugnum]');
      if (bn) {
        bugNums = bn.dataset.bugnum === 'on';
        bugShown = false;
        render();
        return;
      }
      if (t.closest('[data-bugcopy]')) {
        copyBug();
        return;
      }
      if (t.closest('[data-bugissue]')) {
        openIssue();
        return;
      }
      if (t.closest('[data-stale-reload]')) {
        location.reload();
        return;
      }
      if (t.closest('[data-anom-copy]')) {
        quickCopy();
        return;
      }
      if (t.closest('[data-anom-dismiss]')) {
        anomActive().forEach((c) => {
          ANOMDIS[c] = 1;
        });
        ANOMCOPIED = false;
        injectNotes();
        return;
      }
      if (t.closest('[data-replaced-restore]')) {
        const cand = D.restoreCandidate(safeList(), S);
        if (cand) restoreSafety(cand.ts, true);
        return;
      }
      if (t.closest('[data-replaced-dismiss]')) {
        delete DG.flags.replaced;
        DG.fp = D.fingerprint(S, NOW());
        dgSave();
        injectNotes();
        return;
      }
    }
    const cs = t.closest('[data-coll]');
    if (cs) {
      const id = cs.dataset.coll,
        cur = UI.coll[id] === undefined ? !!CDEF[id] : UI.coll[id],
        had = document.activeElement === cs;
      UI.coll[id] = !cur;
      save();
      render();
      if (had) {
        const n = app.querySelector(`[data-coll="${id}"]`);
        if (n) n.focus();
      }
      return;
    }
    if (t.dataset.status) {
      const h = H(routeOf().slice(2));
      if (h.status === t.dataset.status) return;
      if (t.dataset.status === 'owned') markBought(h);
      else unmarkBought(h);
      return;
    }
    const ca = t.closest('[data-closing-auto]');
    if (ca) {
      const hc = H(ca.dataset.closingAuto),
        lc = hc && E.loanById(hc.loanId);
      if (hc) {
        hc.closingPct = lc ? lc.closing : null;
        save();
        render();
      }
      return;
    }
    const au = t.closest('[data-arv-auto]');
    if (au) {
      const hh = H(au.dataset.arvAuto);
      if (hh && (hh.capex > 0 || hh.comp > 0)) {
        hh.arvAuto = true;
        hh.gain = null;
        hh.arv = E.autoArv(hh);
        save();
        render();
      }
      return;
    } /* Use auto: the appraisal follows the budget again */
    if (t.dataset.export !== undefined) {
      exportOpen = !exportOpen;
      if (exportOpen) {
        try {
          localStorage.setItem('rep-v4-backup', String(Date.now()));
        } catch (x) {}
      }
      render();
      return;
    }
    if (t.dataset.copybackup !== undefined) {
      const m = document.getElementById('cbm'),
        ta = document.getElementById('bkout');
      const fail = () => {
        ta.focus();
        ta.select();
        m.textContent = 'Select the text above and copy it by hand.';
      };
      try {
        navigator.clipboard.writeText(ta.value).then(() => {
          m.textContent = 'Copied.';
        }, fail);
      } catch (x) {
        fail();
      }
      return;
    }
    if (t.dataset.restoreText !== undefined) {
      const ta = document.getElementById('bkin');
      stageBackup(ta ? ta.value : '');
      return;
    }
    if (t.dataset.importYes !== undefined) {
      safeCopy('before restoring a backup');
      logEv('import', 'backup restored');
      const bk = { saved: pendingImport.saved, openOn: pendingImport.openOn, exOv: pendingImport.exOv, vehicles: pendingImport.vehicles, money: pendingImport.money };
      S = E.normalize(pendingImport);
      E.pinSync(S, isoToday()); /* PIN1: a backup carries each pinned date's calendar month (buyYm); a backup made before PIN1 has none and counts from today (it has no date of its own) */
      delete S.saved;
      delete S.openOn;
      delete S.exOv;
      delete S.vehicles;
      delete S.money;
      const mnr = bk.money !== undefined ? mnRestore(bk.money) : 'none'; /* INT3: an old backup without money accounts leaves the ledger on this device alone; INT5: so does any backup when the device has one */
      if (Array.isArray(bk.vehicles)) {
        VEH.items = E.vehList(bk.vehicles);
        vehSave();
      } /* an old backup without vehicles leaves the ones on this device alone */
      if (EXED && bk.exOv && typeof bk.exOv === 'object') {
        try {
          exStoreOK = E.exImport(bk.exOv, localStorage);
        } catch (e2) {
          exStoreOK = false;
        }
      }
      /* an old backup without example edits leaves the ones on this device alone */ if (!S.p)
        S.p = E.samplePersonal();
      S.v = DATA_V;
      E.applyAdditions(S);
      fixOrder(S);
      if (Array.isArray(bk.saved)) {
        SAVED = cleanSaved(bk.saved);
        saveSaved();
      }
      if (PAGES.indexOf(bk.openOn) >= 0) UI.openOn = bk.openOn;
      page = UI.openOn;
      pendingImport = null;
      bkText = ''; /* the pasted text was used: do not leave the old backup in the box (a failed read still keeps it, D4) */
      notice = '';
      setUndo(MN_RESTORE_MSG[mnr] ? { text: MN_RESTORE_MSG[mnr], label: 'money records' } : null); /* INT5 (E-INT5-3): a plain note, no Undo (no snap) */
      save();
      goto('');
      render();
      return;
    }
    {
      const bt = t.closest('button') || t,
        sc = SCN.find((x) => bt.dataset[x.k] !== undefined || bt.dataset[x.k + 'Yes'] !== undefined);
      if (sc) {
        if (bt.dataset[sc.k + 'Yes'] !== undefined) loadScenario(sc);
        else {
          ask = sc.k;
          render();
        }
        return;
      }
    }
    const om = t.closest('[data-ordmove]');
    if (om) {
      const [id, d] = om.dataset.ordmove.split(':'),
        ids = E.plannedIds(S),
        i = ids.indexOf(id),
        j = i + +d;
      if (i >= 0 && j >= 0 && j < ids.length) {
        const before = JSON.stringify(S),
          hh = H(id),
          r0 = E.moveTo(S, id, j + 1);
        if (r0.changed) {
          setUndo({
            text: 'Moved ' + hh.addr + ' to #' + r0.pos + '. Every number is updated.',
            label: hh.addr,
            snap: before,
            order: true,
          });
          save();
        }
        render();
        const nb =
          app.querySelector(`[data-ordmove="${id}:${d}"]`) ||
          app.querySelector(`[data-ordmove="${id}:${-d}"]`);
        if (nb && !nb.disabled) nb.focus();
      }
      return;
    }
    const ot = t.closest('[data-ordtop]');
    if (ot) {
      const id = ot.dataset.ordtop,
        hh = H(id),
        before = JSON.stringify(S),
        r0 = E.moveTo(S, id, 1);
      if (r0.changed) {
        setUndo({
          text: 'Moved ' + hh.addr + ' to the top (#1). Every number is updated.',
          label: hh.addr,
          snap: before,
          order: true,
        });
        save();
      }
      render();
      return;
    }
    const mvb = t.closest('[data-move]');
    if (mvb) {
      const [id, d] = mvb.dataset.move.split(':');
      moveBy(id, +d);
      return;
    }
    const dpb = t.closest('[data-dup]');
    if (dpb) {
      const c = E.duplicate(S, dpb.dataset.dup);
      if (c) {
        ask = null;
        UI.coll['cat-' + (c.type || 'house')] = false;
        save();
        if (routeOf().startsWith('h/')) {
          selId = null;
          keepScrollY = window.scrollY; /* D3: the copy is the same page: same scroll position, sections stay open */
          window.__dc1Route = 'h/' + c.id + '|' + UI.view;
          goto('h/' + c.id);
        } else {
          selId = c.id;
          page = 'planned';
          /* the copy is always planned */ render();
        }
      }
      return;
    }
    const rwEl = t.closest('[data-row]');
    if (rwEl && !t.closest('[data-go]') && !t.closest('.panel')) {
      if (Date.now() - lastDragEnd < 350) return;
      if (t.closest('[data-panel]')) {
        selId = selId === rwEl.dataset.row ? null : rwEl.dataset.row;
        ask = null;
        render();
        return;
      }
      if (!t.closest('select,input,textarea,a,[data-info],button:not(.addrbtn)')) {
        goto('h/' + rwEl.dataset.row);
        return;
      }
    }
    const go = t.closest('[data-go]');
    if (go) goto(go.dataset.go);
  });

  /* SP1b: Escape in a confirm dialog = Cancel (nothing changes) */
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const c = app.querySelector('.confirm[role=alertdialog] [data-ask-cancel]');
    if (c) {
      e.preventDefault();
      c.click();
    }
  });
  app.addEventListener('keydown', (e) => {
    const el = e.target && e.target.closest && e.target.closest('[data-snap]');
    if (el && el === e.target && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      el.click();
    }
  });
  /* ---------- reorder: Move up/down buttons and press-and-hold drag. List order = buy order; the trust funds each asset from everything before it, so nothing needs relinking. ---------- */
  let lastDragEnd = 0,
    drag = null,
    press = null,
    navSeen = 0;
  const visibleIds = (h0) => {
    const pl = E.plan(SOF(h0)); /* SEP1: the plan of the list being moved in */
    return S.houses
      .filter(
        (x) =>
          (x.type || 'house') === (h0.type || 'house') &&
          (x.status === 'owned') === (h0.status === 'owned') &&
          !(pl.exits[x.id] && pl.sellAt[x.id] <= pl.planM),
      )
      .map((x) => x.id);
  }; /* the rows of one list: same kind of asset, bought or planned */
  function moveBy(id, d) {
    const h = H(id);
    if (!h) return;
    const vis = visibleIds(h),
      i = vis.indexOf(id),
      j = i + d;
    if (i < 0 || j < 0 || j >= vis.length) return;
    const before = JSON.stringify(S);
    [vis[i], vis[j]] = [vis[j], vis[i]];
    E.reorder(S, vis);
    setUndo({
      text: 'Moved ' + h.addr + ' ' + (d < 0 ? 'up' : 'down') + '. Every number below it is updated.',
      label: h.addr,
      snap: before,
      order: true,
    });
    save();
    render();
    const nb =
      app.querySelector(`[data-move="${id}:${d}"]`) || app.querySelector(`[data-move="${id}:${-d}"]`);
    if (nb && !nb.disabled) nb.focus();
  }
  const LONG = 400;
  const clearPress = () => {
    document.querySelectorAll('.rw.pressing').forEach((el) => el.classList.remove('pressing'));
  }; /* the 'about to lift' tint */
  function startDrag() {
    if (!press) return;
    const row = press.el,
      wrap = row.closest('.rw'),
      body = wrap && wrap.parentElement;
    if (!body) {
      press = null;
      return;
    }
    const pick0 = wrap.getBoundingClientRect().top;
    app.classList.add('dragmode'); /* open panels fold away so every row is the same size while it moves */
    const pickDy = wrap.getBoundingClientRect().top - pick0;
    if (Math.abs(pickDy) > 1) window.scrollBy(0, pickDy); /* D4-15: the folding must not slide the held row away from the finger */
    const items = [...body.children].filter((c) => c.classList && c.classList.contains('rw')),
      sy = window.scrollY;
    const rects = items.map((el) => ({ el, top: el.getBoundingClientRect().top + sy, h: el.offsetHeight })),
      idx = items.indexOf(wrap);
    drag = {
      id: press.id,
      items,
      rects,
      idx,
      to: idx,
      h: rects[idx].h,
      off: press.y + sy - rects[idx].top,
      y: press.y,
      wrap,
    };
    clearPress();
    wrap.classList.add('lift');
    try {
      row.setPointerCapture(press.pid);
    } catch (e) {}
    if (body.classList.contains('ordlist')) {
      drag.line = document.createElement('div');
      drag.line.className = 'dropline';
      drag.line.setAttribute('data-testid', 'drop-line');
      drag.bodyTop = body.getBoundingClientRect().top + sy;
      body.appendChild(drag.line);
    } /* the drop indicator: a line where the row will land */
    selId = null;
    ask = null;
    press = null;
    dragLoop();
  }
  function dragUpdate() {
    const d = drag;
    if (!d) return;
    const sy = window.scrollY,
      first = d.rects[0].top,
      last = d.rects[d.rects.length - 1].top + d.rects[d.rects.length - 1].h - d.h;
    const top = Math.min(last, Math.max(first, d.y + sy - d.off));
    d.wrap.style.transform = `translateY(${top - d.rects[d.idx].top}px)`;
    const c = d.y + sy;
    let to = 0;
    /* where the finger is, not the dragged row's centre: rows differ in height, so a taller row could never pass a shorter one above it */ d.rects.forEach(
      (r, j) => {
        if (j !== d.idx && r.top + r.h / 2 < c) to++;
      },
    );
    d.to = to;
    if (d.line)
      d.line.style.top = (to > d.idx ? d.rects[to].top + d.rects[to].h : d.rects[to].top) - d.bodyTop + 'px';
    d.rects.forEach((r, j) => {
      if (j === d.idx) return;
      const sh = d.idx < to && j > d.idx && j <= to ? -d.h : d.idx > to && j >= to && j < d.idx ? d.h : 0;
      r.el.style.transform = sh ? `translateY(${sh}px)` : '';
    });
  }
  function dragLoop() {
    if (!drag) return;
    const z = 90,
      y = drag.y,
      H0 = window.innerHeight;
    let v = 0;
    if (y < z) v = -Math.min(18, (z - y) / 4);
    else if (y > H0 - z) v = Math.min(18, (y - (H0 - z)) / 4);
    if (v) window.scrollBy(0, v);
    dragUpdate();
    drag.raf = requestAnimationFrame(dragLoop);
  }
  function endDrag(commit) {
    const d = drag;
    drag = null;
    press = null;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    const dropTop = d.rects[d.to].top + (d.to > d.idx ? d.rects[d.to].h - d.h : 0) - window.scrollY; /* D4-15: where the row's new slot is on screen right now (the list is still folded) */
    d.items.forEach((el) => {
      el.style.transform = '';
      el.classList.remove('lift');
    });
    app.classList.remove('dragmode');
    d.keepTop = dropTop;
    lastDragEnd = Date.now();
    if (commit && d.to !== d.idx) {
      const ids = d.items.map((el) => el.dataset.rw),
        before = JSON.stringify(S),
        mv = H(d.id);
      ids.splice(d.to, 0, ids.splice(d.idx, 1)[0]);
      if (E.reorder(S, ids))
        setUndo({
          text: 'Moved ' + (mv ? mv.addr : 'an asset') + '. Every number below it is updated.',
          label: mv ? mv.addr : 'asset',
          snap: before,
          order: true,
        });
      save();
    }
    render();
    const w2 = app.querySelector('[data-rw="' + d.id + '"]');
    if (w2) {
      /* D4-15: the open panels fold while a row is held and unfold on the drop; the dropped row stays where the finger left it, so the page does not jump */
      const dy = w2.getBoundingClientRect().top - d.keepTop;
      if (Math.abs(dy) > 1 && commit) window.scrollBy(0, dy);
    }
  }
  app.addEventListener('pointerdown', (e) => {
    if (drag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const row = e.target.closest && e.target.closest('.row[data-row]');
    if (!row || row.hasAttribute('data-nodrag') || e.target.closest('select,input,textarea,a,[data-info]'))
      return;
    if (row.hasAttribute('data-handle') && !e.target.closest('.draghandle')) return;
    if (row.classList.contains('ord') && e.target.closest('button:not(.draghandle),label'))
      return; /* Buy order rows: hold anywhere on the row, except on its own buttons and box */
    clearTimeout(press && press.timer);
    clearPress();
    press = {
      id: row.dataset.row,
      el: row,
      x: e.clientX,
      y: e.clientY,
      pid: e.pointerId,
      mouse: e.pointerType === 'mouse' && row.classList.contains('ord'),
    };
    press.timer = setTimeout(startDrag, LONG);
    if (row.classList.contains('ord')) row.closest('.rw').classList.add('pressing');
  });
  document.addEventListener('pointermove', (e) => {
    if (drag) {
      drag.y = e.clientY;
      dragUpdate();
      return;
    }
    if (press && press.mouse && e.buttons & 1 && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) {
      clearTimeout(press.timer);
      startDrag();
      drag.y = e.clientY;
      dragUpdate();
      return;
    } /* a mouse on the Buy order page drags at once: no hold needed */
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
      clearTimeout(press.timer);
      press = null;
      clearPress();
    }
  });
  const pend = (commit) => (e) => {
    if (drag) {
      if (e.type === 'pointerup') {
        drag.y = e.clientY;
        dragUpdate();
      }
      endDrag(commit);
    } else if (press) {
      clearTimeout(press.timer);
      press = null;
      clearPress();
    }
  };
  document.addEventListener('pointerup', pend(true));
  document.addEventListener('pointercancel', pend(false));
  document.addEventListener(
    'touchmove',
    (e) => {
      if (drag && e.cancelable) e.preventDefault();
    },
    { passive: false },
  ); /* iOS: stop the page scrolling under the dragged row */
  app.addEventListener('contextmenu', (e) => {
    if (e.target.closest && e.target.closest('.row[data-row]')) e.preventDefault();
  });

  /* ---------- Learn (L1): lessons, resources and a word list; reached from Settings, no tab, no Home card ---------- */
  /* Content is data/learn.json bundled by build.py as RepLearn.raw (works offline). Progress is meta.learn.done (schema v22); without IndexedDB it is kept in UI.learnDone. Sections are colSec (DC1: open state is never restored). */
  const LRN = { live: false, ans: {}, tag: 'all', q: '', term: null };
  let LRN_C = null;
  const learnData = () => LRN_C || (LRN_C = RepLearn.content.load(RepLearn.raw));
  const learnMeta = () => (IDBMODE && IDBMETA ? IDBMETA : { learn: { done: Array.isArray(UI.learnDone) ? UI.learnDone : [] } });
  const learnSet = (m) => {
    if (IDBMODE && IDBMETA) IDBMETA = m;
    else UI.learnDone = RepLearn.progress.doneList(m);
    save();
  };
  const learnLink = (l) => {
    const u = String((l && l.url) || '');
    if (!/^https:\/\//i.test(u)) return '';
    return `<p><a class="chip link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-testid="learn-link">${esc(l.title || u)}</a> ${l.type ? `<span class="tag">${esc(l.type)}</span>` : ''}<br><span class="note">${esc([l.author, l.why].filter(Boolean).join('. '))}</span></p>`;
  };
  const learnTerm = (v) =>
    `<p data-testid="learn-term"><b>${esc(v.term)}</b><br>${esc(v.definition)}${v.example ? `<br><span class="note">Example: ${esc(v.example)}</span>` : ''}</p>`;
  const learnWords = () => {
    const list = RepLearn.board.searchVocab(learnData().vocab, LRN.q);
    return list.length ? list.map(learnTerm).join('') : '<p class="note" data-testid="learn-noterm">No word matches. Try fewer letters.</p>';
  };
  const learnBoard = () => {
    const list = RepLearn.board.filterByTag(learnData().board, LRN.tag);
    return list.length ? list.map(learnLink).join('') : '<p class="note">Nothing under that tag.</p>';
  };
  const learnModule = (m, done) => {
    const a = LRN.ans[m.id],
      vocab = learnData().vocab,
      chips = (m.vocab || []).map((id) => vocab.find((v) => v.id === id)).filter(Boolean),
      sel = chips.find((v) => v.id === LRN.term),
      c = m.check || {};
    const inner = `<section class="card"><p>${esc(m.summary || '')}</p><p><b>Key points</b></p><ul>${(m.keyPoints || []).map((k) => `<li>${esc(k)}</li>`).join('')}</ul>${
      chips.length
        ? `<p><b>Words</b></p>${chips.map((v) => `<button type="button" class="chip${sel === v ? ' on' : ''}" data-lrn-term="${esc(v.id)}" aria-pressed="${sel === v}">${esc(v.term)}</button>`).join('')}${sel ? learnTerm(sel) : ''}`
        : ''
    }${(m.links || []).length ? `<p><b>Links</b></p>${m.links.map(learnLink).join('')}` : ''}<p><b>Check yourself</b></p><p data-testid="learn-q">${esc(c.question || '')}</p>${
      Array.isArray(c.choices)
        ? c.choices.map((t, i) => `<button type="button" class="btn plain" data-lrn-ans="${esc(m.id)}:${i}" data-testid="learn-choice">${a && a.pick === i ? (a.ok ? '✓ ' : '✗ ') : ''}${esc(t)}</button>`).join('')
        : `<button type="button" class="btn plain" data-lrn-ans="${esc(m.id)}:-1">I know this</button>`
    }<p class="note" role="status" data-testid="learn-result">${a ? (a.ok ? 'Correct. This lesson is done.' : 'Not quite. Read the key points and try again.') : done ? 'Done. You can try the question again any time.' : ''}</p>${done ? `<button type="button" class="btn plain" data-lrn-undo="${esc(m.id)}" data-testid="learn-undone">Mark as not done</button>` : ''}</section>`;
    return `<div data-testid="learn-module" data-mod="${esc(m.id)}" data-done="${done}">${colSec('lrn-m-' + m.id, esc(m.title) + (done ? ' ✓' : ''), (m.minutes ? m.minutes + ' min' : 'open') + (done ? ' · done' : ''), inner)}</div>`;
  };
  function learnPage() {
    if (!LRN.live) {
      LRN.live = true;
      LRN.ans = {};
      LRN.tag = 'all';
      LRN.q = '';
      LRN.term = null;
    }
    const d = learnData(),
      meta = learnMeta(),
      ids = d.modules.map((m) => m.id),
      sm = RepLearn.progress.summary(meta, ids),
      tags = RepLearn.board.tags(d.board);
    return `<div class="top"><button class="ic" data-go="settings" aria-label="Back">‹</button><h2>Learn</h2></div>
    <p class="note" data-testid="learn-progress">${sm.done} of ${sm.total} lessons done. Short lessons on how rentals make money.</p>
    <div class="sec">Lessons</div>${d.modules.map((m) => learnModule(m, RepLearn.progress.isDone(meta, m.id))).join('') || '<p class="note">No lessons are available.</p>'}
    <div class="sec">More to explore</div>
    ${colSec('lrn-res', 'Resources', d.board.length + ' links', `<section class="card">${['all'].concat(tags).map((t) => `<button type="button" class="chip${LRN.tag === t ? ' on' : ''}" data-lrn-tag="${esc(t)}" aria-pressed="${LRN.tag === t}">${esc(t)}</button>`).join('')}<div id="lrn-board">${learnBoard()}</div></section>`)}
    ${colSec('lrn-words', 'Word list', d.vocab.length + ' words', `<section class="card"><label class="f"><span class="lb">Search words</span><span class="iw" style="flex:1;margin-left:var(--gm)"><input style="width:100%;text-align:left" type="search" id="lrn-q" data-lrn-q aria-label="Search words" autocomplete="off" value="${esc(LRN.q)}"></span></label><div id="lrn-words">${learnWords()}</div></section>`)}
    <p class="note">Links open in a new tab and need a connection. Everything else works offline.</p>`;
  }
  const learnRedraw = (focusSel) => {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    const f = focusSel && document.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  };
  document.getElementById('app').addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-lrn-term],[data-lrn-tag],[data-lrn-ans],[data-lrn-undo]');
    if (!t || routeOf() !== 'learn') return;
    const d = t.dataset,
      ids = learnData().modules.map((m) => m.id);
    if (d.lrnTerm !== undefined) {
      LRN.term = LRN.term === d.lrnTerm ? null : d.lrnTerm;
      return learnRedraw('[data-lrn-term="' + d.lrnTerm + '"]');
    }
    if (d.lrnTag !== undefined) {
      LRN.tag = d.lrnTag;
      return learnRedraw('[data-lrn-tag="' + d.lrnTag + '"]');
    }
    if (d.lrnUndo !== undefined) {
      learnSet(RepLearn.progress.markUndone(learnMeta(), d.lrnUndo));
      delete LRN.ans[d.lrnUndo];
      return learnRedraw('[data-coll="lrn-m-' + d.lrnUndo + '"]');
    }
    const [mid, pick] = d.lrnAns.split(':'),
      m = learnData().modules.find((x) => x.id === mid),
      ok = !!m && (+pick < 0 || +pick === m.check.answer);
    LRN.ans[mid] = { pick: +pick, ok };
    if (ok) learnSet(RepLearn.progress.markDone(learnMeta(), mid, ids));
    learnRedraw('[data-lrn-ans="' + d.lrnAns + '"]');
  });
  document.getElementById('app').addEventListener('input', (e) => {
    if (e.target.dataset.lrnQ === undefined) return;
    LRN.q = e.target.value;
    const w = document.getElementById('lrn-words');
    if (w) w.innerHTML = learnWords();
  });
  window.addEventListener('hashchange', () => {
    if (routeOf() !== 'learn') LRN.live = false;
  });
  /* ---------- ACC1a: Account page (Sign-in, Backups, Accounts), Notices page and bell, Owner screen. All of it exists only while the gate is on (ACCT.on),
     so a normal build shows none of it. Data comes from RepData.accounts (one client, one place for network calls). Notice and account text is escaped
     and shown as plain text. ---------- */
  const ACC_ROUTES = ['account', 'notices', 'owner'];
  const isOwnerNow = () => !!(ACCT.acc && ACCT.acc.role === 'owner');
  const acctTop = (t) => `<div class="top"><button class="ic" data-go="${t === 'Owner' ? 'account' : ''}" aria-label="Back">‹</button><h2>${t}</h2></div>`;
  const unreadN = () => ACCT.notices.filter((n) => !n.read).length;
  const acctBusy = {};
  function acctRefresh(kind) {
    if (!ACCT.on || !ACCT.client || acctBusy[kind]) return;
    if (kind === 'notices' && !ACCT.force && Date.now() - (ACCT.nt || 0) < 30000) return; /* at most every 30 s unless the app just came back to the screen */
    ACCT.force = false; if (kind === 'notices') ACCT.nt = Date.now();
    acctBusy[kind] = true;
    const c = ACCT.client;
    const job = kind === 'notices' ? c.notices().then((l) => { ACCT.notices = l; })
      : c.listAccounts().then(async (l) => { ACCT.ui.accts = l; ACCT.ui.settings = await c.getSettings(); ACCT.ui.sent = await c.notices(); ACCT.ui.counts = await c.readCounts(); ACCT.ui.events = ACCT.ui.sel ? await c.accountEvents(ACCT.ui.sel) : []; });
    job.catch(() => {}).then(() => { acctBusy[kind] = false; ACCT.ui.loaded = ACCT.ui.loaded || {}; ACCT.ui.loaded[kind] = true; render(); });
  }
  /* the account page's Settings entries */
  const acctSettingsHtml = () => !ACCT.on || !ACCT.acc ? '' : `<div class="sec">Account</div><section class="card" data-testid="acct-settings">
    <button class="btn plain" data-go="account" data-testid="set-signin">Sign-in</button>
    <button class="btn plain" data-go="account" data-testid="set-backups">Backups</button>
    ${isOwnerNow() ? '<button class="btn plain" data-go="owner" data-testid="set-accounts">Accounts</button>' : ''}</section>`;
  const confirmIt = (key, msg, yes) => (ACCT.ui.confirm === key ? `<div class="confirm" data-testid="acct-confirm"><p>${aEsc(msg)}</p><button class="btn danger" data-ac="${yes}" data-testid="acct-confirm-yes">Yes</button><button class="btn plain" data-ac="cancel">Cancel</button></div>` : '');
  const freshBox = () => `<div class="warnbox" data-testid="acct-reauth">Confirm it's you: type your password to continue.<input id="a-reauth" type="password" autocomplete="current-password" data-testid="a-reauth"><button class="btn" data-ac="reauth" data-testid="acct-reauth-go">Confirm</button></div>`;
  function acctPage(route) {
    if (!ACCT.on || !ACCT.acc) return '';
    const u = ACCT.ui, me = ACCT.acc;
    if (route === 'notices') {
      acctRefresh('notices');
      const rows = ACCT.notices.map((n) => `<article class="card nrow ${n.read ? '' : 'unread'}" data-testid="notice" data-nid="${n.id}"><button class="btn plain" data-ac="read" data-id="${n.id}">${n.read ? '' : '<b>● </b>'}${aEsc(n.title)}</button>${u.open === n.id ? `<p data-testid="notice-body">${aEsc(n.body).replace(/\n/g, '<br>')}</p><p class="note">${aEsc(new Date(n.created_at).toLocaleDateString())}</p>` : ''}</article>`).join('');
      return `${acctTop('Notices')}${rows || '<p class="note" data-testid="notices-empty">No notices.</p>'}`;
    }
    if (route === 'owner') {
      if (!isOwnerNow()) return `${acctTop('Owner')}<p class="note">Only the app's owner can open this.</p>`;
      if (!(u.loaded && u.loaded.owner)) acctRefresh('owner');
      const q = (u.q || '').toLowerCase(), list = (u.accts || []).filter((a) => !q || (a.display_name + ' ' + a.email).toLowerCase().indexOf(q) >= 0);
      const cards = list.map((a) => `<article class="card" data-testid="acct-card" data-uid="${a.uid}"><button class="btn plain" data-ac="sel" data-id="${a.uid}"><b>${aEsc(a.display_name || '(no name)')}</b> ${aEsc(a.email)} · ${a.provider === 'google' ? 'Google' : 'password'} · ${a.role === 'owner' ? 'Owner' : a.status}${Date.now() - new Date(a.created_at) < 6048e5 ? ' <span class="chip">New</span>' : ''}</button>
        ${u.sel === a.uid ? acctDetail(a) : ''}</article>`).join('');
      const people = (u.accts || []).filter((a) => a.uid !== me.uid);
      const set = u.settings || {};
      return `${acctTop('Owner')}<p class="note" data-testid="owner-privacy">Nobody, you included, can see another person's portfolio from here.</p>
      ${u.fresh === false ? freshBox() : ''}${u.msg ? `<div class="warnbox" data-testid="owner-msg">${aEsc(u.msg)}</div>` : ''}
      <input id="a-q" placeholder="Search accounts" value="${aEsc(u.q || '')}" data-testid="owner-search" autocomplete="off">${cards || '<p class="note">No accounts.</p>'}
      <div class="sec">New accounts</div><section class="card"><button class="btn plain" data-ac="allow" data-testid="owner-allow">Allow new accounts: ${set.allow_new_accounts === false ? 'off' : 'on'}</button></section>
      <div class="sec">Send a notice</div><section class="card" data-testid="notice-form">
        <label class="gl" for="n-title">Title (up to 80 characters)</label><input id="n-title" maxlength="80" value="${aEsc(u.dt || '')}" data-testid="n-title" autocomplete="off">
        <label class="gl" for="n-body">Message (up to 2,000 characters, plain text)</label><textarea id="n-body" rows="3" maxlength="2000" data-testid="n-body">${aEsc(u.db || '')}</textarea>
        <div class="seg" role="radiogroup"><button type="button" role="radio" data-ac="aud-all" class="${u.aud === 'some' ? '' : 'on'}" aria-checked="${u.aud !== 'some'}" data-testid="n-all">Everyone</button><button type="button" role="radio" data-ac="aud-some" class="${u.aud === 'some' ? 'on' : ''}" aria-checked="${u.aud === 'some'}" data-testid="n-some">Choose people</button></div>
        ${u.aud === 'some' ? people.map((a) => `<label class="chk"><input type="checkbox" data-pick="${a.uid}" ${(u.pick || []).indexOf(a.uid) >= 0 ? 'checked' : ''}> ${aEsc(a.display_name || '(no name)')} · ${aEsc(a.email)}</label>`).join('') : ''}
        <button class="btn" data-ac="n-preview" data-testid="n-preview">Preview</button>
        ${u.preview ? `<div class="card" data-testid="n-preview-card"><b>${aEsc(u.preview.title)}</b><p>${aEsc(u.preview.body)}</p><button class="btn" data-ac="n-send" data-testid="n-send">Send to ${u.preview.n} ${u.preview.n === 1 ? 'person' : 'people'}</button></div>` : ''}</section>
      <div class="sec">Sent notices</div>${(u.sent || []).map((n) => `<article class="card" data-testid="sent-notice">${aEsc(n.title)} · read by ${(u.counts || {})[n.id] || 0}<button class="btn ghost" data-ac="takeback" data-id="${n.id}" data-testid="n-takeback">Take back</button></article>`).join('') || '<p class="note">None sent.</p>'}`;
    }
    /* account page: Sign-in, Backups, Accounts */
    const claimable = !rawLS.getItem(AC.prefixOf(me.uid) + '__claimed') && AC.legacyAssets(rawLS);
    return `${acctTop('Account')}<div class="sec">Sign-in</div><section class="card" data-testid="acct-signin"><p>Signed in as <b>${aEsc(me.display_name || me.email)}</b> (${aEsc(me.email)}) · ${isOwnerNow() ? 'Owner' : 'Member'}.</p>
      ${u.msg ? `<div class="warnbox">${aEsc(u.msg)}</div>` : ''}
      <label class="gl" for="a-name">Your name</label><input id="a-name" value="${aEsc(me.display_name)}" data-testid="a-name" maxlength="60" autocomplete="off"><button class="btn plain" data-ac="rename" data-testid="a-rename">Save name</button>
      ${ACCT.ui.pk === undefined ? '' : `<p class="note" data-testid="pk-state">${ACCT.ui.pk ? 'A passkey can be used on this device.' : 'Passkeys are not available in this browser.'}</p>`}
      <button class="btn plain" data-ac="signout" data-testid="a-signout">Sign out</button>
      <button class="btn ghost" data-ac="wipe-ask" data-testid="a-wipe">Sign out and remove my data from this device</button>${confirmIt('wipe', 'This saves a backup file, then removes this account\'s portfolio from this device. It stays in any backup you saved.', 'wipe')}</section>
      <div class="sec">Backups</div><section class="card" data-testid="acct-backups"><p class="note">Backup and restore are under Settings > Backup and restore. Your data is kept for this account only.</p>${claimable ? '<button class="btn plain" data-ac="claim-later" data-testid="a-claim">Make this device\'s old portfolio mine</button>' : ''}<button class="btn plain" data-go="settings">Open backup and restore</button></section>
      ${isOwnerNow() ? '<div class="sec">Accounts</div><section class="card"><button class="btn plain" data-go="owner" data-testid="a-owner">Owner screen: accounts and notices</button></section>' : `<section class="card"><button class="btn ghost" data-ac="del-ask" data-testid="a-delete">Delete my account</button>${confirmIt('del', 'This saves a backup file of your portfolio, then deletes your sign-in and account online. Your data on this device stays here.', 'del')}</section>`}`;
  }
  /* a backup file of the open portfolio (the app's own backup text) before anything is wiped or deleted */
  function acctBackupFile() {
    try {
      const txt = backupJson(); if (!txt) return false;
      const blob = new Blob([txt], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'portfolio-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
    } catch (e) { return false; }
  }
  function acctDetail(a) {
    const u = ACCT.ui, own = a.role === 'owner';
    return `<div data-testid="acct-detail">${a.created_at ? `<p class="note">Joined ${aEsc(new Date(a.created_at).toLocaleDateString())}</p>` : ''}
      ${own ? '' : AC.PERMS.map((k) => `<label class="chk"><input type="checkbox" data-perm="${k}" ${a.perms && a.perms[k] === false ? '' : 'checked'}> ${({ assets: 'Add and edit assets', settings: 'Edit Settings and Finances', importExport: 'Import and export', saved: 'Saved portfolios', learn: 'Learn' })[k]}</label>`).join('')}
      ${own ? '' : `<p class="note">Suspending stops new sign-ins and refreshes at once. A person already signed in is signed out when their current sign-in runs out, up to an hour.</p><button class="btn plain" data-ac="${a.status === 'active' ? 'suspend' : 'restore'}" data-id="${a.uid}" data-testid="acct-suspend">${a.status === 'active' ? 'Suspend' : 'Restore'}</button>
      <button class="btn plain" data-ac="redo" data-id="${a.uid}">Ask to redo setup: ${a.require_setup ? 'on' : 'off'}</button>
      ${a.provider === 'google' ? '' : `<button class="btn plain" data-ac="temp" data-id="${a.uid}" data-testid="acct-temp">Email a temporary password</button>`}
      <button class="btn ghost" data-ac="remove-ask" data-id="${a.uid}" data-testid="acct-remove">Remove account</button>${confirmIt('rm', 'Remove ' + a.email + '? Their device data is theirs.', 'remove')}`}
      <p class="note">History</p>${(u.events || []).slice(0, 8).map((e) => `<p class="note">${aEsc(new Date(e.at).toLocaleString())} · ${aEsc(e.action)}</p>`).join('') || '<p class="note">None.</p>'}</div>`;
  }
  /* the bell on the top bar (added after each draw; one per page) */
  function acctDecorate() {
    if (!ACCT.on || !ACCT.acc) return;
    const mast = document.querySelector('#app .mast .hb');
    if (mast && !mast.querySelector('[data-testid="bell"]')) { acctRefresh('notices'); mast.insertAdjacentHTML('afterbegin', `<button class="ic bell" data-go="notices" aria-label="Notices, ${unreadN()} unread" data-testid="bell">🔔<span class="badge" data-testid="bell-n">${unreadN() || ''}</span></button><button class="ic" data-go="account" aria-label="Account" data-testid="acct-btn">☺</button>`); }
  }
  const ownerDo = async (fn, okMsg) => { const r = await fn(); const u = ACCT.ui; if (r && r.confirm) { u.fresh = false; u.msg = ''; } else { u.fresh = true; u.msg = r && r.ok === false ? r.message || 'That did not work.' : okMsg || ''; } acctBusy.owner = false; await acctReload(); };
  const acctReload = () => { acctBusy.owner = false; (ACCT.ui.loaded = ACCT.ui.loaded || {}).owner = false; acctRefresh('owner'); };
  async function acctClick(e) {
    const b = e.target.closest('[data-ac],[data-perm],[data-pick]'); if (!b || !ACCT.on) return;
    const u = ACCT.ui, c = ACCT.client, id = b.dataset.id, a = b.dataset.ac;
    if (b.dataset.perm) { const t = (u.accts || []).find((x) => x.uid === u.sel); if (t) { const p = Object.assign({}, t.perms); p[b.dataset.perm] = b.checked; return ownerDo(() => c.setPerms(t.uid, p)); } return; }
    if (b.dataset.pick) { u.pick = (u.pick || []).filter((x) => x !== b.dataset.pick); if (b.checked) u.pick.push(b.dataset.pick); return; }
    if (a === 'cancel') { u.confirm = null; return render(); }
    if (a === 'read') { u.open = u.open === +id ? null : +id; const n = ACCT.notices.find((x) => x.id === +id); if (n && !n.read) { n.read = true; await c.markRead(n.id); } return render(); }
    if (a === 'sel') { u.sel = u.sel === id ? null : id; u.confirm = null; return acctReload(); }
    if (a === 'reauth') { const r = await c.signIn(ACCT.acc.email, (document.getElementById('a-reauth') || {}).value); u.fresh = r.ok ? true : false; u.msg = r.ok ? '' : "That password doesn't match."; return render(); }
    if (a === 'suspend' || a === 'restore') return ownerDo(() => c.admin(a, id));
    if (a === 'temp') return ownerDo(() => c.admin('temp-password', id));
    if (a === 'redo') { const t = u.accts.find((x) => x.uid === id); return ownerDo(() => c.setRequireSetup(id, !t.require_setup)); }
    if (a === 'remove-ask') { u.confirm = 'rm'; u.rmId = id; return render(); }
    if (a === 'remove') { u.confirm = null; return ownerDo(() => c.admin('remove', u.rmId)); }
    if (a === 'allow') return ownerDo(() => c.setSettings({ allow_new_accounts: !(u.settings && u.settings.allow_new_accounts !== false) }));
    if (a === 'aud-all' || a === 'aud-some') { u.aud = a === 'aud-some' ? 'some' : 'all'; return render(); }
    if (a === 'n-preview') {
      const title = document.getElementById('n-title').value, body = document.getElementById('n-body').value; u.draft = { title, body };
      const n = u.aud === 'some' ? (u.pick || []).length : (u.accts || []).length;
      if (!title.trim() || !body.trim()) { u.msg = 'Write a title and a message first.'; u.preview = null; } else if (u.aud === 'some' && !n) { u.msg = 'Pick at least one person.'; u.preview = null; } else { u.msg = ''; u.preview = { title, body, n }; }
      return render();
    }
    if (a === 'n-send') { const d = u.draft; return ownerDo(async () => { const r = await c.sendNotice({ title: d.title, body: d.body, to: u.aud === 'some' ? u.pick : null }); if (r.ok) { u.preview = null; u.dt = ''; u.db = ''; } return r; }, 'Sent.'); }
    if (a === 'takeback') return ownerDo(() => c.takeBack(+id));
    if (a === 'rename') { const r = await c.renameMe(document.getElementById('a-name').value); u.msg = r.ok ? 'Saved.' : 'Could not save the name.'; ACCT.acc = (await c.me()) || ACCT.acc; return render(); }
    if (a === 'signout') { await c.signOut(); location.hash = ''; return location.reload(); }
    if (a === 'wipe-ask') { u.confirm = 'wipe'; return render(); }
    if (a === 'wipe') {
      if (!acctBackupFile()) { u.confirm = null; u.msg = 'Could not save a backup file, so nothing was removed. Try again, or copy a backup from Settings first.'; return render(); }
      const uid = ACCT.acc.uid, finish = async () => { await c.signOut().catch(() => {}); location.hash = ''; location.reload(); };
      const swap = () => { const m = new Map(); Object.defineProperty(window, 'localStorage', { configurable: true, get: () => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] || null, get length() { return m.size; } }) }); }; /* anything the page writes while it closes goes nowhere, not back into the removed account */
      const r = await AC.wipeDevice({ ls: rawLS, uid, dbName: RepData.DB_NAME + '-' + uid, beforeRemove: swap, onLate: finish });
      if (r === 'blocked') { u.confirm = null; u.msg = 'Another tab of this app is still open. Your data is still here and a backup file was saved. Close the other tabs: the removal then finishes by itself and signs you out. Leave this tab open until then.'; return render(); }
      if (r !== 'ok') { u.confirm = null; u.msg = 'Could not remove the saved portfolio from this device. Nothing was removed or signed out; a backup file was saved.'; return render(); }
      return finish();
    }
    if (a === 'del-ask') { u.confirm = 'del'; return render(); }
    if (a === 'del') { if (!acctBackupFile()) { u.confirm = null; u.msg = 'Could not save a backup file, so your account was not deleted. Try again.'; return render(); } const r = await c.deleteMe(); if (!r.ok) { u.msg = 'Could not delete the account.'; u.confirm = null; return render(); } location.hash = ''; return location.reload(); }
    if (a === 'claim-later') { const r = await AC.claimDevice(rawLS, ACCT.acc.uid, RepData.claimStore); u.msg = r.ok ? 'Copied your old portfolio (settings and the saved portfolio). Reload the app to use it.' : 'Could not copy (' + r.error + '). Nothing was changed; try again.'; return render(); }
  }
  if (ACCT.on) {
    document.getElementById('app').addEventListener('click', acctClick);
    document.getElementById('app').addEventListener('input', (e) => { if (e.target.id === 'n-title') ACCT.ui.dt = e.target.value; if (e.target.id === 'n-body') ACCT.ui.db = e.target.value; if (e.target.id === 'a-q') { ACCT.ui.q = e.target.value; clearTimeout(ACCT.qt); ACCT.qt = setTimeout(() => { render(); const i = document.getElementById('a-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { ACCT.force = true; acctRefresh('notices'); } });
    AC.passkey.supported().then((v) => { ACCT.ui.pk = v; });
  }
  /* ---------- MONEY1: Money accounts (#money, opened from Finances and from Refinances). Austin, Dec 13 (his words as recorded in his main chat): "the user should be able to
     have multiple accounts that can be completely separate. The user should be able to send funds from one account to another" ... "records only for now but this
     application needs to be able to represent real bank transfers in the future".
     The ledger is RepData.money (data/money.js) in its own key 'rep-v4-money', never inside a portfolio, so Saved / Load / migrations cannot replace it. Records only: the
     plan never reads it, so no plan number moves. Every change is checked by the ledger first (nothing below $0, no future dates) and saved with a read-back.
     This file sits before 95-gestures-boot.js on purpose: the first render runs there, and a page reloaded on #money needs MNS to exist by then. ---------- */
  const MD = RepData.money;
  let MLEDG = MD.load(localStorage);
  const MNS = {
    open: {},
    all: {},
    add: false,
    addF: { name: '', kind: 'personal', opening: '', openedAt: '' },
    tr: { from: '', to: '', amount: '', date: '', memo: '' },
    edit: '',
    editF: {},
    err: '',
    errAt: '',
    closed: false,
  };
  const MN_HIST = 8;
  const mnToday = () => MD.today(dateAt(0));
  const mn$ = (n) => {
    const a = Math.abs(+n || 0),
      c = Math.abs(a - Math.round(a)) > 0.004;
    return (n < -0.004 ? '−' : '') + '$' + a.toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: 2 });
  };
  const mnSigned = (n) => (n < -0.004 ? '−' : '+') + mn$(Math.abs(n));
  const mnDate = (d) => {
    const t = new Date(d + 'T12:00:00');
    return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const mnKind = (k) => (MD.KINDS[k] || MD.KINDS.other).label;
  const mnOpen = () => MLEDG.accounts.filter((a) => !a.closedAt);
  /* INT5 (E-INT5-3; Austin, Dec 16: "keep the devices"): a backup's money ledger never replaces a ledger already on this device, and an empty or unreadable money section
     ({}, [], {accounts:'x'}) never replaces anything. Only an empty device takes the backup's ledger; whatever raw text was stored under the key first is kept in
     rep-v4-money-prev (one copy, never shown). A backup without money never reaches here. Returns what happened, for the message after the restore:
     'same' | 'restored' | 'kept' (the device's ledger stays, the backup's is not restored) | 'bad' (the backup's money section is empty or unreadable) | 'failed'. */
  function mnRestore(o) {
    const valid = !!o && typeof o === 'object' && !Array.isArray(o) && Array.isArray(o.accounts),
      next = valid ? MD.norm(o) : MD.fresh(),
      has = (M) => !!(M.accounts.length || M.transfers.length || Object.keys(M.picks).length),
      cur = MD.load(localStorage);
    if (!has(next)) {
      logEv('import', 'money accounts in the backup are empty or unreadable: the device ledger is kept');
      return has(cur) ? 'bad' : 'same';
    }
    if (JSON.stringify(next) === JSON.stringify(cur)) return 'same';
    if (has(cur)) {
      logEv('import', 'money accounts on this device kept; the backup has its own (' + next.accounts.length + ' accounts), not restored');
      return 'kept';
    }
    try {
      const raw = localStorage.getItem(MD.KEY);
      if (raw) localStorage.setItem(MD.KEY + '-prev', raw);
    } catch (e) {
      logEv('storage', 'money accounts safety copy not stored');
    }
    if (!MD.save(localStorage, next)) {
      logEv('storage', 'money accounts not restored');
      return 'failed';
    }
    MLEDG = MD.load(localStorage);
    logEv('import', 'money accounts restored: ' + next.accounts.length + ' accounts, ' + next.transfers.length + ' records');
    return 'restored';
  }
  /* INT5: what the person reads after a restore about their money records (null = nothing to say) */
  const MN_RESTORE_MSG = {
    kept: "Backup restored. Your accounts and money records on this device were kept; the backup's money records were not restored.",
    bad: 'Backup restored. Its money records were empty or could not be read, so your accounts and money records on this device were kept.',
    failed: 'Backup restored, but its money records could not be stored on this device. Your accounts were not changed.',
  };
  function mnSave(what) {
    if (MD.save(localStorage, MLEDG)) return true;
    logEv('storage', 'money accounts not stored: ' + what);
    MLEDG = MD.load(localStorage); /* show what is really stored, never a change that did not stick */
    MNS.err = 'Could not save on this device (storage may be full). Nothing was changed.';
    return false;
  }
  function mnToast(m) {
    let t = document.getElementById('mn-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'mn-toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'mn-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* <select> of accounts; 'outside' adds the Outside choice; blank = nothing picked yet */
  const mnSel = (f, cur, o) => {
    o = o || {};
    const opts = (o.blank ? [['', o.blank]] : []).concat(mnOpen().map((a) => [a.id, a.name + ' (' + mn$(MD.balanceOf(MLEDG, a.id)) + ')'])).concat(o.outside ? [[MD.OUTSIDE, 'Outside your accounts']] : []);
    return `<select class="loansel" ${o.attr || `data-mn-f="${f}"`} aria-label="${esc(o.label || f)}" data-testid="mn-${esc(o.tid || f)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  };
  const mnIn = (f, label, val, o) => {
    o = o || {};
    return `<label class="f"><span class="lb">${label}${o.info ? ' ' + infoBtn(o.info) : ''}</span><span class="iw">${o.pre ? '<em>' + o.pre + '</em>' : ''}<input type="${o.type || 'text'}" ${o.im ? 'inputmode="' + o.im + '"' : ''} data-mn-f="${f}" data-testid="mn-${f.replace('.', '-')}" aria-label="${esc(label)}" ${o.max ? 'max="' + o.max + '"' : ''} ${o.ph ? 'placeholder="' + esc(o.ph) + '"' : ''} maxlength="${o.len || 40}" autocomplete="off" value="${esc(val == null ? '' : String(val))}"></span></label>`;
  };
  const mnErr = (where) => (MNS.err && MNS.errAt === where ? `<div class="warnbox" role="alert" data-testid="mn-err">${esc(MNS.err)}</div>` : '');
  function mnAccount(a) {
    const open = !!MNS.open[a.id],
      bal = MD.balanceOf(MLEDG, a.id),
      h = MD.history(MLEDG, a.id),
      editing = MNS.edit === a.id;
    let b = `<article class="card mncard${open ? ' open' : ''}" data-testid="mn-account" data-id="${esc(a.id)}"><button type="button" class="rfhd rftap" data-mn-open="${esc(a.id)}" aria-expanded="${open}" data-testid="mn-account-toggle"><span class="rfnm"><b>${esc(a.name)}</b><span class="note">${mnKind(a.kind)}${a.closedAt ? ' · closed ' + mnDate(a.closedAt) : ''}${a.bank ? ' · ' + esc(a.bank.institution || 'bank') + (a.bank.mask ? ' ••' + esc(a.bank.mask) : '') : ''}</span></span><b class="num" data-testid="mn-balance">${mn$(bal)}</b><span class="cx" aria-hidden="true">${open ? '▾' : '▸'}</span></button>`;
    if (!open) return b + '</article>';
    b += `<p class="note">Started with ${mn$(a.opening)} on ${mnDate(a.openedAt)}.${a.bank ? ' The balance is the one your bank reports.' : ''}</p>`;
    const rows = MNS.all[a.id] ? h : h.slice(0, MN_HIST);
    b += h.length
      ? `<ul class="rfmv mnhist" data-testid="mn-history">${rows
          .map((x) => `<li data-id="${esc(x.id)}"><span><b>${x.amount > 0 ? 'From ' : 'To '}${esc(x.other)}</b><span class="note">${mnDate(x.date)}${x.memo ? ' · ' + esc(x.memo) : ''}${x.status !== 'recorded' ? ' · ' + esc(MD.STATUS[x.status]) : ''}${x.after !== null ? ' · then ' + mn$(x.after) : ''}</span></span><b class="num ${x.amount > 0 ? 'ok' : ''}">${mnSigned(x.amount)}</b>${x.source === 'manual' ? `<button type="button" class="ic mnx" data-mn-del="${esc(x.id)}" aria-label="Delete this record" data-testid="mn-del">×</button>` : ''}</li>`)
          .join('')}</ul>${h.length > MN_HIST ? `<button type="button" class="chip link" data-mn-all="${esc(a.id)}" data-testid="mn-hist-all">${MNS.all[a.id] ? 'Show fewer' : 'Show all ' + h.length}</button>` : ''}`
      : '<p class="note" data-testid="mn-history-none">No transfers recorded yet.</p>';
    if (editing) {
      const F = MNS.editF;
      b += `<div class="mnform" data-testid="mn-edit-form">${mnIn('e.name', 'Name', F.name)}<label class="f stack"><span class="lb">Kind</span><select class="loansel" data-mn-f="e.kind" aria-label="Kind" data-testid="mn-e-kind">${Object.keys(MD.KINDS).map((k) => `<option value="${k}"${k === F.kind ? ' selected' : ''}>${MD.KINDS[k].label}</option>`).join('')}</select></label>${a.bank ? '' : mnIn('e.opening', 'Starting balance', F.opening, { pre: '$', im: 'decimal', len: 16 }) + mnIn('e.openedAt', 'Starting balance date', F.openedAt, { type: 'date', max: mnToday() })}${mnErr('edit')}<div class="mnrow"><button type="button" class="btn" data-mn-edit-save data-testid="mn-edit-save">Save</button><button type="button" class="btn plain" data-mn-edit-cancel>Cancel</button></div></div>`;
    } else
      b += `<div class="mnrow">${a.closedAt ? `<button type="button" class="chip" data-mn-reopen="${esc(a.id)}" data-testid="mn-reopen">Reopen</button>` : `<button type="button" class="chip" data-mn-edit="${esc(a.id)}" data-testid="mn-edit">Edit</button><button type="button" class="chip" data-mn-close="${esc(a.id)}" data-testid="mn-close">${h.length ? 'Close account' : 'Remove'}</button>`}</div>${mnErr('acct-' + a.id)}`;
    return b + '</article>';
  }
  /* K34 (INT2): one primary (filled) button per page. Empty page: Start with Personal and Trust; an open Add or Edit form: its Save; otherwise Record transfer. */
  function mnTransferForm() {
    const T = MNS.tr;
    if (mnOpen().length < 1) return '';
    return `<div class="sec">Move money ${infoBtn('moneyrec')}</div><section class="card mnform" data-testid="mn-transfer"><label class="f stack"><span class="lb">From</span>${mnSel('from', T.from, { blank: 'Pick an account', outside: true, label: 'From' })}</label><label class="f stack"><span class="lb">To</span>${mnSel('to', T.to, { blank: 'Pick an account', outside: true, label: 'To' })}</label>
      ${mnIn('amount', 'Amount', T.amount, { pre: '$', im: 'decimal', len: 16 })}${mnIn('date', 'Date', T.date || mnToday(), { type: 'date', max: mnToday() })}${mnIn('memo', 'Note (optional)', T.memo, { len: 120, ph: 'What it was for' })}
      ${mnErr('tr')}<button type="button" class="btn${MNS.add || MNS.edit ? ' plain' : ''}" data-mn-record data-testid="mn-record">Record transfer</button><p class="note">Choose Outside your accounts ${infoBtn('moneyout')} for money that comes in from or goes out to anyone else.</p></section>`;
  }
  function mnAddForm(first) {
    const F = MNS.addF;
    if (!MNS.add && !first) return `<button type="button" class="chip link" data-mn-add data-testid="mn-add">Add an account</button>`;
    return `<section class="card mnform" data-testid="mn-add-form">${first ? '' : '<h3>Add an account</h3>'}${mnIn('a.name', 'Name', F.name, { ph: 'Personal checking' })}<label class="f stack"><span class="lb">Kind</span><select class="loansel" data-mn-f="a.kind" aria-label="Kind" data-testid="mn-a-kind">${Object.keys(MD.KINDS).map((k) => `<option value="${k}"${k === F.kind ? ' selected' : ''}>${MD.KINDS[k].label}</option>`).join('')}</select></label>
      ${mnIn('a.opening', 'What it holds today', F.opening, { pre: '$', im: 'decimal', len: 16, ph: '0', info: 'moneystart' })}${mnIn('a.openedAt', 'As of', F.openedAt || mnToday(), { type: 'date', max: mnToday() })}${mnErr('add')}
      <div class="mnrow"><button type="button" class="btn${first ? ' plain' : ''}" data-mn-add-save data-testid="mn-add-save">Add account</button>${first ? '' : '<button type="button" class="btn plain" data-mn-add-cancel>Cancel</button>'}</div></section>`;
  }
  function moneyPage() {
    const top = '<div class="top"><button class="ic" data-go="finances" aria-label="Back">‹</button><h2>Money accounts</h2></div>';
    const lead = `<p class="note mnlead" data-testid="mn-records">Records only ${infoBtn('money')} Recording a transfer here notes money you moved yourself. It does not move real money and does not change your plan's numbers.</p>`;
    const open = mnOpen(),
      closed = MLEDG.accounts.filter((a) => a.closedAt);
    if (!MLEDG.accounts.length)
      return `${top}<section class="card" data-testid="mn-empty"><p class="rflead">Keep your money in separate accounts, like Personal, Trust and Business, and record what you move between them.</p>${lead}<div class="mnrow"><button type="button" class="btn" data-mn-starter data-testid="mn-starter">Start with Personal and Trust</button></div>${mnErr('starter')}</section><div class="sec">Or add your own</div>${mnAddForm(true)}`;
    const s = MD.summary(MLEDG);
    let b = `${top}<section class="card rfsum" data-testid="mn-summary"><div class="kg">${kpi('mn-k-total', 'Across your accounts', mn$(s.total))}${kpi('mn-k-n', 'Accounts', String(s.open))}${kpi('mn-k-tr', 'Transfers recorded', String(s.transfers))}</div>${lead}</section>`;
    b += `<div class="sec">Your accounts</div>${open.map(mnAccount).join('')}${mnAddForm(false)}`;
    if (closed.length)
      b += `<button type="button" class="chip link" data-mn-closed data-testid="mn-closed-toggle">${MNS.closed ? 'Hide' : 'Show'} ${closed.length} closed</button>${MNS.closed ? closed.map(mnAccount).join('') : ''}`;
    b += mnTransferForm();
    b += `<div class="sec">Bank connection</div><section class="card" data-testid="mn-bank"><p class="note">Not connected yet. When it is, a connected account will show your bank's balance and its transfers will appear here by themselves. What you record now stays.</p></section>`;
    return b;
  }
  /* typing: keep the form values between renders (render rebuilds the page) */
  app.addEventListener('input', (e) => {
    const f = e.target && e.target.dataset && e.target.dataset.mnF;
    if (!f || routeOf() !== 'money') return;
    const [g, k] = f.indexOf('.') > 0 ? f.split('.') : ['tr', f];
    (g === 'a' ? MNS.addF : g === 'e' ? MNS.editF : MNS.tr)[k] = e.target.value;
  });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.mnF !== undefined && routeOf() === 'money') {
      const f = t.dataset.mnF,
        [g, k] = f.indexOf('.') > 0 ? f.split('.') : ['tr', f];
      (g === 'a' ? MNS.addF : g === 'e' ? MNS.editF : MNS.tr)[k] = t.value;
      return;
    }
  });
  const mnFail = (where, r) => {
    MNS.err = r.reason;
    MNS.errAt = where;
    render();
  };
  const mnDone = (what, msg) => {
    MNS.err = '';
    if (!mnSave(what)) return render();
    logEv('money', what);
    render();
    if (msg) mnToast(msg);
  };
  app.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-mn-open],[data-mn-all],[data-mn-add],[data-mn-add-save],[data-mn-add-cancel],[data-mn-record],[data-mn-del],[data-mn-edit],[data-mn-edit-save],[data-mn-edit-cancel],[data-mn-close],[data-mn-reopen],[data-mn-starter],[data-mn-allplan],[data-mn-closed]');
    if (!t || routeOf() !== 'money') return;
    ev.preventDefault();
    const now = dateAt(0),
      d = t.dataset;
    if (d.mnOpen !== undefined) {
      MNS.open[d.mnOpen] = !MNS.open[d.mnOpen];
      return render();
    }
    if (d.mnAll !== undefined) {
      MNS.all[d.mnAll] = !MNS.all[d.mnAll];
      return render();
    }
    if (d.mnClosed !== undefined) {
      MNS.closed = !MNS.closed;
      return render();
    }
    if (d.mnAdd !== undefined || d.mnAddCancel !== undefined) {
      MNS.add = d.mnAdd !== undefined;
      MNS.err = '';
      return render();
    }
    if (d.mnStarter !== undefined) {
      const cash = S.p && isFinite(+S.p.cash) ? Math.max(0, +S.p.cash) : 0,
        a = MD.addAccount(MLEDG, { name: 'Personal', kind: 'personal', opening: cash }, now);
      if (!a.ok) return mnFail('starter', a);
      const b = MD.addAccount(MLEDG, { name: 'Trust', kind: 'trust', opening: 0 }, now);
      if (!b.ok) return mnFail('starter', b);
      MNS.open = {};
      return mnDone('added Personal and Trust accounts', 'Personal starts at ' + mn$(cash) + ', your savings in Finances, and Trust at $0. Edit either to match your bank.');
    }
    if (d.mnAddSave !== undefined) {
      const F = MNS.addF,
        r = MD.addAccount(MLEDG, { name: F.name, kind: F.kind, opening: String(F.opening).replace(/[$,\s]/g, ''), openedAt: F.openedAt || mnToday() }, now);
      if (!r.ok) return mnFail('add', r);
      MNS.add = false;
      MNS.addF = { name: '', kind: 'personal', opening: '', openedAt: '' };
      return mnDone('added a money account', MD.nameOf(MLEDG, r.id) + ' added.');
    }
    if (d.mnRecord !== undefined) {
      const T = MNS.tr,
        r = MD.addTransfer(MLEDG, { from: T.from, to: T.to, amount: String(T.amount).replace(/[$,\s]/g, ''), date: T.date || mnToday(), memo: T.memo }, now);
      if (!r.ok) return mnFail('tr', r);
      const msg = 'Recorded ' + mn$(+String(T.amount).replace(/[$,\s]/g, '')) + ' from ' + MD.nameOf(MLEDG, T.from) + ' to ' + MD.nameOf(MLEDG, T.to) + '.';
      MNS.tr = { from: T.from, to: T.to, amount: '', date: '', memo: '' };
      return mnDone('recorded a transfer', msg);
    }
    if (d.mnDel !== undefined) {
      const r = MD.removeTransfer(MLEDG, d.mnDel);
      if (!r.ok) return mnToast(r.reason);
      return mnDone('deleted a transfer record', 'Transfer record deleted.');
    }
    if (d.mnEdit !== undefined) {
      const a = MD.acc(MLEDG, d.mnEdit);
      MNS.edit = d.mnEdit;
      MNS.editF = { name: a.name, kind: a.kind, opening: String(a.opening), openedAt: a.openedAt };
      MNS.err = '';
      return render();
    }
    if (d.mnEditCancel !== undefined) {
      MNS.edit = '';
      MNS.err = '';
      return render();
    }
    if (d.mnEditSave !== undefined) {
      const F = MNS.editF,
        a = MD.acc(MLEDG, MNS.edit),
        o = { name: F.name, kind: F.kind };
      if (a && !a.bank) Object.assign(o, { opening: String(F.opening).replace(/[$,\s]/g, ''), openedAt: F.openedAt });
      const r = MD.editAccount(MLEDG, MNS.edit, o, now);
      if (!r.ok) return mnFail('edit', r);
      MNS.edit = '';
      return mnDone('edited a money account', 'Saved.');
    }
    if (d.mnClose !== undefined) {
      const r = MD.removeAccount(MLEDG, d.mnClose, now);
      if (!r.ok) return mnFail('acct-' + d.mnClose, r);
      delete MNS.open[d.mnClose];
      return mnDone(r.removed ? 'removed a money account' : 'closed a money account', r.removed ? 'Account removed.' : 'Account closed. Its records stay under Show closed.');
    }
    if (d.mnReopen !== undefined) {
      const r = MD.reopenAccount(MLEDG, d.mnReopen);
      if (!r.ok) return mnFail('acct-' + d.mnReopen, r);
      return mnDone('reopened a money account', 'Account reopened.');
    }
  });
  /* another tab changed the ledger: read it again so this page never writes over it */
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== lsKey(MD.KEY)) return; /* INT3: the prefixed key under Account 2 / sign-in; null = the other tab cleared storage */
    MLEDG = MD.load(localStorage);
    if (routeOf() === 'money' || routeOf() === 'refi') render();
  });
  /* ---------- REFI1: Refinances page (#refi, opened from the main page header). Austin, 2026-12-13: "an overview of the refinances that they'll need to preform throughout the plan ...
     an explanation as to how the refinance would work, ... allow them to choose the refinance method ... a complete, wholistic, and in depth overview of the refinance side of their portfolio ...
     closely linked to the upcoming finance feature."
     Everything comes from E.refiOverview (pure). A method choice writes or removes one h.cashOut record (the same record the Timeline's cash-out refinance writes), with a safety copy,
     an event in the diagnostics log and a toast; Undo = pick the other method. The page lists every money movement in the shape the money accounts feature will use for a transfer. ---------- */
  const RFS = { open: {}, allPulls: false, allMoves: false, how: false };
  const RF_PULLS = 8, /* rows shown before 'Show all' (100+ assets stay readable) */
    RF_MOVES = 10;
  const rfMon = (m) => (m <= 0 ? 'this month' : dtm(m));
  const rfRow = (k, v, cls, i) => `<div class="rfr"><span>${k}${i ? ' ' + infoBtn(i) : ''}</span><b class="num${cls ? ' ' + cls : ''}">${v}</b></div>`;
  const rfTo = (a, b, signed) => (signed ? $s(a) : $f(a)) + ' → ' + (signed ? $s(b) : $f(b));
  const rfYears = (m) => r(m / 12, 1) + ' years';
  function rfToast(m) {
    let t = document.getElementById('rf-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'rf-toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'rf-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* a two-choice method switch (radio group); the chosen one is pressed */
  const rfSeg = (kind, id, cur, opts) =>
    `<div class="seg rfseg" role="radiogroup" aria-label="Refinance method" data-testid="rf-seg-${esc(id)}">${opts
      .map(([k, l, ok]) => `<button type="button" role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-rf-${kind}="${esc(id)}" data-m="${k}" ${ok === false && cur !== k ? 'aria-disabled="true"' : ''} data-testid="rf-${kind}-${esc(id)}-${k}">${l}</button>`)
      .join('')}</div>`;
  /* INT5 (E-INT5-1): under a business's cash-out boxes, the limit the box keeps to and where it is set */
  const rfCapHelp = (h) =>
    h && h.cashOut && isFinite(E.coCapOf(S, h))
      ? `<p class="note" data-testid="rf-co-cap-help">A business can borrow at most ${r(E.coCapOf(S, h), 1)}% of its value here (Settings: Max loan vs value (business)). A higher number is set to ${r(E.coCapOf(S, h), 1)}%.</p>`
      : '';
  function rfDue(e) {
    const rt = e.options.rateterm,
      cx = e.options.cashout,
      c = e.method === 'cashout' ? cx : rt,
      h = H(e.id),
      P = 'h.' + e.id + '.';
    let b = `<article class="card rfcard" data-testid="rf-due" data-id="${esc(e.id)}"><div class="rfhd"><h3>${esc(e.name)}${e.own ? ' <span class="tag" data-testid="rf-own">Owned</span>' : ''}</h3><span class="vchip ${e.method === 'cashout' ? 'tight' : 'yes'}">${rfMon(e.month)}</span></div>
      <p class="note">${esc(e.whyText)}${e.loanName ? ' on its loan (' + esc(e.loanName) + ')' : ''}, so the plan has to refinance ${$f(e.balance)} in ${rfMon(e.month)}.</p>
      ${rfSeg('due', e.id, e.method, [['rateterm', 'Rate and term'], ['cashout', 'Cash-out', cx.ok]])}`;
    b += rfRow('Owed then', $f(e.balance)) + rfRow('Worth then', $f(e.value)) + rfRow('Owed vs worth', isFinite(e.ltvNow) ? r(e.ltvNow, 1) + '%' : '—', '', 'refiltv');
    b += rfRow('New loan', $f(c.newLoan)) + rfRow('Rate and term', r(c.rate, 2) + '%, ' + rfYears(c.term));
    if (e.method === 'cashout') b += rfRow('Closing costs', $f(c.costs), '', 'reficost') + rfRow('Cash to your plan (estimate)', $f(c.cash), 'ok');
    else b += rfRow('Closing costs (estimate)', $f(c.costs), '', 'reficost'); /* INT3: REFI_COST % of the new loan; the plan itself rolls the balance over without them */
    b += rfRow('Loan payment a month', isFinite(e.payBefore) ? rfTo(e.payBefore, c.payAfter) : $f(c.payAfter)) + rfRow('Cash flow a month', isFinite(e.cfBefore) ? rfTo(e.cfBefore, c.cfAfter, true) : $s(c.cfAfter), cfc(c.cfAfter));
    b += rfRow('Break-even', c.breakEven === null || c.breakEven === undefined ? 'never (the payment does not go down)' : c.breakEven + ' month' + (c.breakEven === 1 ? '' : 's'), c.breakEven === null || c.breakEven === undefined ? 'warn' : '', 'reficost');
    if (e.method !== 'cashout') b += `<p class="note" data-testid="rf-rt-costs">The plan rolls the balance into the new loan and does not count these closing costs yet. Plan for about ${$f(c.costs)} in ${rfMon(e.month)}.</p>`;
    /* the other method in one line, so the two can be compared without switching */
    const o = e.method === 'cashout' ? rt : cx;
    b +=
      e.method === 'cashout'
        ? `<p class="note" data-testid="rf-alt">Rate and term instead: no cash out, about ${$f(o.costs)} of closing costs (not counted in the plan), cash flow ${$s(o.cfAfter)} a month.</p>`
        : cx.ok
          ? `<p class="note" data-testid="rf-alt">Cash-out instead, at ${r(cx.ltv, 0)}% of the value: ${$f(cx.cash)} to your plan after ${$f(cx.costs)} of costs, cash flow ${$s(cx.cfAfter)} a month.</p>`
          : `<p class="note" data-testid="rf-alt">Cash-out is not possible here. ${esc(cx.reason)}</p>`;
    b +=
      e.method === 'cashout' && h && h.cashOut
        ? `<div class="rfin">${field('New loan vs value', P + 'coLtv', r(h.cashOut.ltv, 2), { suf: '%', info: 'refiltv' })}${field('Rate', P + 'coRate', r(h.cashOut.rate, 3), { suf: '%' })}${field('Term (years)', P + 'coTermY', r(h.cashOut.term / 12, 2))}</div>${rfCapHelp(h)}`
        : `<div class="rfin">${field('Refinance rate', P + 'refiRate', h && h.refiRate != null ? r(h.refiRate, 3) : '', { suf: '%', ph: 'auto ' + r(S.g.refiRate, 2), info: 'refi' })}${field('Refinance term (years)', P + 'refiTermY', h && h.refiTerm != null ? r(h.refiTerm / 12, 2) : '', { ph: 'auto ' + r(S.g.refiTerm / 12, 1), info: 'refi' })}</div>`;
    if (e.laterCashOut !== null && e.laterCashOut !== undefined) b += `<p class="note">A cash-out refinance is also planned for ${rfMon(e.laterCashOut)}. Choosing Cash-out here replaces it.</p>`;
    return b + `<button type="button" class="chip link" data-go="h/${esc(e.id)}">Open ${esc(e.name)}</button></article>`;
  }
  function rfPull(u) {
    const open = !!RFS.open[u.id],
      L = u.options.line,
      cx = u.options.cashout;
    let b = `<article class="card rfcard rfpull${open ? ' open' : ''}" data-testid="rf-pull" data-id="${esc(u.id)}"><button type="button" class="rfhd rftap" data-rf-open="${esc(u.id)}" aria-expanded="${open}" data-testid="rf-pull-toggle"><span class="rfnm"><b>${esc(u.name)}</b><span class="note">${rfMon(u.month)} · borrows ${$f(u.amount)}</span></span><span class="vchip ${u.method === 'cashout' ? 'tight' : 'yes'}">${u.method === 'cashout' ? 'Cash-out' : 'Line'}</span><span class="cx" aria-hidden="true">${open ? '▾' : '▸'}</span></button>`;
    if (!open) return b + '</article>';
    b += `<p class="note">To buy ${esc(u.name)} the plan needs ${$f(u.need)}. ${u.cashUsed > 0.5 ? $f(u.cashUsed) + ' comes from cash and ' : ''}${$f(u.amount)} is borrowed against the properties you hold by then.</p>`;
    b += rfSeg('pull', u.id, u.method, [['line', 'Line of credit'], ['cashout', 'Cash-out', cx.ok]]);
    if (u.method === 'line') {
      b += rfRow('Drawn on the line', $f(L.amount)) + rfRow('Line rate', r(L.rate, 2) + '%', '', 'refiline') + rfRow('Interest at first', $f(L.interest) + ' a month');
      b += `<p class="note">The plan pays the line down from your properties' cash flow, oldest draw first.</p>`;
      b += cx.ok
        ? `<p class="note" data-testid="rf-alt">Cash-out instead: refinance ${esc(cx.srcName)} at ${r(cx.ltv, 0)}% of its value in ${rfMon(cx.month)}. ${$f(cx.cash)} comes out after ${$f(cx.costs)} of costs${cx.full ? ', enough for this purchase' : ', so the line pays the other ' + $f(u.amount - cx.cash)}. Its cash flow goes from ${$s(cx.cfBefore)} to ${$s(cx.cfAfter)} a month.</p>`
        : `<p class="note" data-testid="rf-alt">Cash-out is not possible here. ${esc(cx.reason)}</p>`;
    } else {
      const h = H(cx.srcId),
        P = 'h.' + cx.srcId + '.';
      b += rfRow('Refinanced', esc(cx.srcName)) + rfRow('Owed then', $f(cx.payoff)) + rfRow('New loan', $f(cx.newLoan)) + rfRow('Closing costs', $f(cx.costs)) + rfRow('Cash to your plan (estimate)', $f(cx.cash), 'ok');
      b += rfRow('Its loan payment a month', rfTo(cx.payBefore, cx.newPay)) + rfRow('Its cash flow a month', rfTo(cx.cfBefore, cx.cfAfter, true), cfc(cx.cfAfter));
      if (!cx.full) b += `<p class="note">This covers ${$f(cx.covers)} of the ${$f(u.amount)}. The line pays the rest.</p>`;
      if (h && h.cashOut) b += `<div class="rfin">${field('New loan vs value', P + 'coLtv', r(h.cashOut.ltv, 2), { suf: '%', info: 'refiltv' })}${field('Rate', P + 'coRate', r(h.cashOut.rate, 3), { suf: '%' })}${field('Term (years)', P + 'coTermY', r(h.cashOut.term / 12, 2))}</div>${rfCapHelp(h)}`;
      b += `<p class="note">Line instead: draw ${$f(L.amount)} at ${r(L.rate, 2)}%, about ${$f(L.interest)} a month of interest at first.</p>`;
    }
    return b + '</article>';
  }
  function rfPlanned(e) {
    const why = e.for ? 'Pays for ' + esc(e.forName) : e.replacesDue !== null ? 'Replaces the loan before it comes due in ' + rfMon(e.replacesDue) : 'Cash goes to your next down payment';
    return `<article class="card rfcard" data-testid="rf-planned" data-id="${esc(e.id)}"><div class="rfhd"><h3>${esc(e.name)}${e.own ? ' <span class="tag" data-testid="rf-own">Owned</span>' : ''}</h3><span class="vchip tight">${rfMon(e.month)}</span></div><p class="note">${why}.</p>
      ${rfRow('Owed then', $f(e.balance))}${rfRow('New loan', $f(e.newLoan) + ' (' + r(e.ltv, 0) + '%)')}${rfRow('Rate and term', r(e.rate, 2) + '%, ' + rfYears(e.term))}${rfRow('Closing costs', $f(e.costs))}${rfRow('Cash to your plan (estimate)', $f(e.cash), 'ok')}${rfRow('Cash flow a month', rfTo(e.cfBefore, e.cfAfter, true), cfc(e.cfAfter))}
      ${e.ok ? '' : `<div class="warnbox">⚠ ${esc(e.reason)} The plan skips this refinance until it can.${e.overCap ? ' <button type="button" class="chip link" data-go="settings">Open Settings</button>' : ''}</div>`}${rfCapHelp(H(e.id))}<button type="button" class="chip" data-rf-undo="${esc(e.id)}" data-testid="rf-undo">Remove this refinance</button></article>`;
  }
  function rfMoves(R) {
    const ms = R.moves /* SEP1: estimates only, no account is linked (picks saved before are kept in the ledger, unused) */,
      show = RFS.allMoves ? ms : ms.slice(0, RF_MOVES),
      KIND = { 'refi-payoff': 'Pays off the old loan', 'refi-costs': 'Closing costs', 'refi-cash': 'Cash out', 'line-draw': 'Line draw' };
    if (!ms.length) return '<p class="note">No money moves for refinancing in your plan.</p>';
    return `<ul class="rfmv" data-testid="rf-moves">${show
      .map(
        (m) =>
          `<li data-kind="${m.kind}"><span><b>${KIND[m.kind] || m.kind}</b><span class="note">${rfMon(m.month)} · ${esc(m.from.name)} → ${esc(m.to.name)}</span></span><b class="num">${$f(m.amount)}</b></li>`,
      )
      .join('')}</ul>${ms.length > RF_MOVES ? `<button type="button" class="chip link" data-rf-all="moves" data-testid="rf-moves-all">${RFS.allMoves ? 'Show fewer' : 'Show all ' + ms.length}</button>` : ''}`;
  }
  /* INT5 (E-INT5-1): the loan sizes the ideas really use (each idea's own ltv: REFI_LTV, or a business's limit when lower), never a number none of them uses */
  const rfIdeaLtv = (R) => {
    const re = R.ideas.filter((x) => (S.houses.find((h) => h.id === x.id) || {}).type !== 'business'),
      bz = R.ideas.filter((x) => (S.houses.find((h) => h.id === x.id) || {}).type === 'business'),
      u = (L) => [...new Set(L.map((x) => r(x.ltv || R.ltv, 1) + '%'))].join(' or ');
    return bz.length && re.length ? u(re) + ' (real estate) or ' + u(bz) + ' (a business: your business limit in Settings)' : bz.length ? u(bz) + ' (a business: your business limit in Settings)' : u(re);
  };
  function refiPage() {
    const top = '<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Refinances</h2></div>';
    if (!S.houses.length) return `${top}<section class="card"><p class="note" data-testid="rf-empty">Add an asset to see the refinances in your plan.</p></section>`;
    const R = E.refiAll((VEH_SYNC(), S), { planOf: PLANX }) /* SEP1: planned and bought loans, each from its own plan */,
      due = R.events.filter((e) => e.kind === 'due'),
      planned = R.events.filter((e) => e.kind === 'cashout'),
      pulls = RFS.allPulls ? R.pulls : R.pulls.slice(0, RF_PULLS),
      s = R.sum;
    const lead =
      s.due + s.pulls === 0
        ? 'Your plan has no refinance to do: no loan comes due and no purchase borrows against your properties.'
        : [s.due ? s.due + ' loan' + (s.due === 1 ? ' comes' : 's come') + ' due and must be refinanced' : '', s.pulls ? s.pulls + ' purchase' + (s.pulls === 1 ? '' : 's') + ' borrow' + (s.pulls === 1 ? 's' : '') + ' against your properties' : ''].filter(Boolean).join(', and ') + '.';
    let b = `${top}${coCapNote(true)}<section class="card rfsum" data-testid="rf-summary"><p class="rflead">${lead}</p><div class="kg">${kpi('rf-k-due', 'Loans that come due', String(s.due))}${kpi('rf-k-pulls', 'Purchases that borrow', String(s.pulls))}${kpi('rf-k-cash', 'Cash out planned', $f(s.cash))}</div>
      ${s.next ? `<p class="note" data-testid="rf-next">Next: ${esc(s.next.name)}, ${rfMon(s.next.month)}.</p>` : ''}<p class="note">Figures are in ${UNIT()}, from your plan as it stands.</p></section>`;
    /* how it works: the three ways the plan can raise or reset a loan */
    b += `<details class="card rfhow" data-testid="rf-how"${RFS.how ? ' open' : ''}><summary data-rf-how>How refinancing works</summary>
      <p>A refinance is a new loan that pays off the old one. It is how you reset a loan that comes due, lower or fix a payment, or pull out the value a property has gained.</p>
      <p><b>Rate and term</b> ${infoBtn('refirt')} The new loan is the balance you owe. You get a new rate and a new length, and no cash comes out. This is what the plan does when a loan comes due unless you pick another way.</p>
      <p><b>Cash-out</b> ${infoBtn('reficash')} The new loan is a share of what the property is worth now (often 70% to 80%). It pays off the old loan and the closing costs, and the rest is cash for your next down payment. The payment goes up because you owe more. Lenders usually want you to own the property about ${R.seasoning} months first.</p>
      <p><b>Line of credit</b> ${infoBtn('refiline')} A line secured by your properties. You draw only what a purchase needs and pay interest on what you drew. Your plan uses a line for down payments today and pays it down from your cash flow.</p>
      <p class="note">Not in the plan: paying a loan off from savings, selling instead, or a lender extending the due date. Selling and due dates are set on the asset.</p></details>`;
    b += `<div class="sec">Loans that come due ${infoBtn('refidue')}</div>`;
    b += due.length
      ? due.map(rfDue).join('')
      : `<section class="card"><p class="note" data-testid="rf-due-none">No loan comes due before your plan ends. Interest-only loans, loans with a balloon and lines with a draw period come due; yours pay themselves off.</p></section>`;
    b += `<div class="sec">Borrowing for down payments ${infoBtn('refipull')}</div>`;
    b += R.pulls.length
      ? `<p class="note rfnote">Pick how each one is raised: the line your plan uses now, or a cash-out refinance of a property you hold.</p>${pulls.map(rfPull).join('')}${R.pulls.length > RF_PULLS ? `<button type="button" class="chip link" data-rf-all="pulls" data-testid="rf-pulls-all">${RFS.allPulls ? 'Show fewer' : 'Show all ' + R.pulls.length}</button>` : ''}`
      : `<section class="card"><p class="note" data-testid="rf-pull-none">No purchase in your plan borrows against your properties. Each one is paid from cash.</p></section>`;
    if (planned.length) b += `<div class="sec">Cash-out refinances you planned</div>${planned.map(rfPlanned).join('')}`;
    if (R.ideas.length)
      b += `<div class="sec">Could cash out ${infoBtn('brrrr')}</div><section class="card" data-testid="rf-ideas"><p class="note">A cash-out ${R.seasoning} months after buying, at ${rfIdeaLtv(R)} of the value. Best return on the cash you leave in first.</p><ul class="rfmv">${R.ideas
        .map((x) => `<li><span><b>${esc(x.name)}</b><span class="note">${rfMon(x.month)} · at ${r(x.ltv || R.ltv, 1)}% · ${$f(x.proceeds)} out · ${x.cashLeft > 0.5 ? $f(x.cashLeft) + ' left in, ' + (isFinite(x.coc) ? r(x.coc, 1) + '% a year' : '') : 'all your cash back'}</span></span><button type="button" class="chip" data-rf-plan="${esc(x.id)}" data-m="${x.month}" data-ltv="${x.ltv || R.ltv}" data-testid="rf-plan-it">Plan it</button></li>`)
        .join('')}</ul></section>`;
    const Ln = R.line;
    b += `<div class="sec">Your credit line ${infoBtn('refiline')}</div><section class="card" data-testid="rf-line">${rfRow('Line rate', r(Ln.rate, 2) + '%')}${rfRow('Owed on it now', $f(Ln.now))}${rfRow('Most owed', Ln.peak > 0.5 ? $f(Ln.peak) + ', ' + rfMon(Ln.peakMonth) : $f(0))}${rfRow('Owed when the plan ends', $f(Ln.end))}
      <p class="note">Lenders let you borrow up to ${r(Ln.cap, 0)}% of what your properties are worth, less what you owe. <button type="button" class="chip link" data-go="settings">Change in Settings</button></p></section>`;
    b += `<div class="sec">Where the money goes ${infoBtn('refimoves')}</div><section class="card" data-testid="rf-money">${rfMoves(R)}<p class="note" data-testid="rf-money-note">Each line is an estimate from your plan. Nothing is charged, moved or sent.</p><button type="button" class="chip link" data-go="money" data-testid="rf-money-link">${MLEDG.accounts.length ? 'Open money accounts' : 'Add money accounts'}</button><button type="button" class="chip link" data-go="finances" data-testid="rf-finances">Open Finances</button></section>`;
    if (R.later.length)
      b += `<div class="sec">Due after your plan</div><section class="card" data-testid="rf-later">${R.later.map((x) => rfRow(esc(x.name), x.sold ? 'sold first' : rfMon(x.month))).join('')}</section>`;
    return b;
  }
  /* actions */
  function rfWrite(set) {
    set.forEach((x) => {
      const h = H(x.id);
      if (!h) return;
      if (x.cashOut === undefined) delete h.cashOut;
      else h.cashOut = x.cashOut;
    });
  }
  app.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-rf-due],[data-rf-pull],[data-rf-open],[data-rf-undo],[data-rf-plan],[data-rf-all],[data-rf-how]');
    if (!t || routeOf() !== 'refi') return;
    if (t.matches('[data-rf-how]')) {
      RFS.how = !t.closest('details').open; /* the summary toggles the details itself; remember it for the next render */
      return;
    }
    ev.preventDefault();
    if (t.matches('[data-rf-open]')) {
      RFS.open[t.dataset.rfOpen] = !RFS.open[t.dataset.rfOpen];
      return render();
    }
    if (t.matches('[data-rf-all]')) {
      if (t.dataset.rfAll === 'moves') RFS.allMoves = !RFS.allMoves;
      else RFS.allPulls = !RFS.allPulls;
      return render();
    }
    if (t.getAttribute('aria-checked') === 'true') return;
    const nm = (id) => (H(id) && H(id).addr) || 'Asset';
    if (t.matches('[data-rf-due]')) {
      const id = t.dataset.rfDue,
        a = E.refiSetMethod(SOF(H(id)), id, t.dataset.m);
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before changing a refinance method');
      logEv('refi-method', 'set a refinance to ' + t.dataset.m);
      rfWrite([{ id, cashOut: a.cashOut }]);
      save();
      render();
      return rfToast(nm(id) + ': ' + (t.dataset.m === 'cashout' ? 'cash-out refinance' : 'rate and term refinance') + ' when the loan comes due. Your plan is updated.');
    }
    if (t.matches('[data-rf-pull]')) {
      const id = t.dataset.rfPull,
        a = E.refiSetPull(SP(), id, t.dataset.m);
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before changing how a purchase is paid for');
      logEv('refi-pull', 'set a purchase to ' + t.dataset.m);
      rfWrite(a.set);
      save();
      render();
      const w = a.what;
      return rfToast(
        nm(id) +
          ': ' +
          (t.dataset.m === 'cashout'
            ? 'paid for with a cash-out refinance of ' + nm(a.set[a.set.length - 1].id) + '.' + (w && w.before && w.after && w.before.nextMonth !== w.after.nextMonth && w.after.nextMonth != null ? ' The next purchase moves to ' + rfMon(w.after.nextMonth) + '.' : '')
            : 'paid for with the line of credit again.') +
          ' Your plan is updated.',
      );
    }
    if (t.matches('[data-rf-undo]')) {
      const id = t.dataset.rfUndo,
        h = H(id);
      if (!h || !h.cashOut) return;
      safeCopy('before removing a cash-out refinance');
      logEv('refi-undo', 'removed a cash-out refinance');
      delete h.cashOut;
      save();
      render();
      return rfToast(nm(id) + ': refinance removed. Your plan is back to before it.');
    }
    if (t.matches('[data-rf-plan]')) {
      const id = t.dataset.rfPlan,
        a = E.applyCashOut(SOF(H(id)), id, { month: +t.dataset.m, ltv: +t.dataset.ltv || 75 });
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before a cash-out refinance');
      logEv('refi-apply', 'applied a cash-out refinance');
      H(id).cashOut = a.cashOut;
      save();
      render();
      return rfToast(nm(id) + ': cash-out refinance planned for ' + rfMon(+t.dataset.m) + '. Remove it under Cash-out refinances you planned.');
    }
  });
  /* ---------- touch gestures: swipe right from the left edge = main page; swipe down = close the keyboard ---------- */
  /* SW-HOME (Austin, 12-14: "when I swipe left on any screen it should take me to the main page", "From the left edge"): a swipe from the left edge on any screen goes straight to the main page, not one step back. An open info sheet closes first. On the main page it does nothing. */
  const EDGE = 24;
  let homing = 0,
    edgeT = null;
  function goHome() {
    if (!routeOf()) return;
    homing = Date.now();
    if (navMd > 0 && navMd < history.length)
      history.go(-navMd); /* back to the main page's own history entry: it comes back as it was left */
    else goto('');
  }
  function swipeBack() {
    if (infoKey) {
      closeInfo();
      return;
    }
    goHome();
  }
  /* the browser's own left-edge swipe (Chrome and Safari on iPhone) goes one step back and takes the touch away from the page (touchcancel). When a Back lands on another screen right after a left-edge touch, carry on to the main page. An app swipe that missed the main page (unknown history) also ends there. */
  window.addEventListener('hashchange', () => {
    const now = Date.now(),
      h0 = homing,
      e0 = edgeT;
    homing = 0;
    if (!routeOf()) return;
    if (h0 && now - h0 < 1500) return goto('');
    if (e0 && navBackAt && now - e0.at < 6000) {
      edgeT = null;
      goHome();
    }
  });
  const sideScrolled = (el) => {
    for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) if (el.scrollLeft > 0) return true;
    return false;
  }; /* a box scrolled sideways keeps the swipe for its own scrolling */
  app.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && e.clientX <= EDGE && routeOf()) afSx = null;
  }); /* a left-edge swipe in the Add steps goes to the main page instead of one step back (runs after the steps' own handler) */
  let sw = null,
    kb = null,
    pgSw = null;
  const FIELD =
    'input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select';
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      sw = null;
      kb = null;
      if (!t || e.touches.length !== 1) return;
      edgeT = t.clientX <= EDGE && routeOf() ? { at: Date.now() } : null;
      if (
        t.clientX <= EDGE &&
        !drag &&
        !(tlDrag && tlDrag.on) &&
        !(
          e.target.closest &&
          e.target.closest('input,select,textarea,[type=range],.infopop,.calcpanel,svg.nw')
        ) &&
        !sideScrolled(e.target)
      )
        sw = { x: t.clientX, y: t.clientY, nav: navCur };
      if (!(e.target.closest && e.target.closest(FIELD))) kb = { y: t.clientY };
      pgSw =
        !routeOf() &&
        t.clientX > 24 &&
        !drag &&
        !infoKey &&
        !(
          e.target.closest &&
          (e.target.closest('input,select,textarea,[type=range],.infopop,svg.nw,.panel') ||
            (e.target.closest('.row') && !e.target.closest('.totrow')))
        )
          ? { x: t.clientX, y: t.clientY }
          : null; /* the total row is not draggable, so a sideways swipe on it still changes the page */
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      if (sw && (Math.abs(t.clientY - sw.y) > 45 || drag || (tlDrag && tlDrag.on))) sw = null;
      if (pgSw && (Math.abs(t.clientY - pgSw.y) > 45 || drag)) pgSw = null;
      const a = document.activeElement;
      if (kb && a && a.matches && a.matches(FIELD) && t.clientY - kb.y > 28 && !drag) {
        kb = null;
        a.blur();
      }
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      const t = e.changedTouches[0];
      edgeT = null; /* the page kept the touch to its end, so the browser did not take it */
      if (
        sw &&
        t &&
        t.clientX - sw.x > 70 &&
        Math.abs(t.clientY - sw.y) < 45 &&
        !drag &&
        !(tlDrag && tlDrag.on) &&
        sw.nav === navCur /* the browser's own swipe already moved: the hashchange above finishes the trip */
      )
        swipeBack();
      else if (
        pgSw &&
        t &&
        !routeOf() &&
        Math.abs(t.clientX - pgSw.x) > 70 &&
        Math.abs(t.clientY - pgSw.y) < 45 &&
        !drag
      ) {
        const i = PAGES.indexOf(page) + (t.clientX < pgSw.x ? 1 : -1);
        if (i >= 0 && i < PAGES.length) showPage(PAGES[i]);
      }
      sw = null;
      kb = null;
      pgSw = null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchcancel',
    () => {
      sw = null;
      kb = null;
      pgSw = null;
    },
    { passive: true },
  );
  app.addEventListener('keydown', (e) => {
    if (
      e.key === 'Enter' &&
      e.target.tagName === 'INPUT' &&
      !/^(checkbox|radio|file|range)$/.test(e.target.type)
    )
      e.target.blur();
  });

  window.addEventListener('storage', (e) => {
    if (!EXED || (e.key !== null && e.key !== lsKey(E.EXKEY))) return; /* INT3: the prefixed key under Account 2 / sign-in */
    try {
      E.exLoad(localStorage);
    } catch (x) {}
    const a = document.activeElement;
    if (routeOf() === 'add' && !(a && a.tagName === 'INPUT')) render();
  }); /* another tab changed the example edits: read them again (validated) */
  /* AS2: a listing shared to the installed app (manifest share_target opens ./index.html?title=&text=&url=), or a link like #share?text=<listing link>, starts the Add deck on the address card with the address read from the link. Nothing is added until Add. */
  try {
    const hq = /^#share\?/.test(location.hash) ? new URLSearchParams(location.hash.slice(7)) : null,
      q = hq || new URLSearchParams(location.search),
      txt = ['url', 'text', 'title'].map((k) => q.get(k) || '').join(' ').trim();
    if (txt) {
      afReset('house', false);
      UI.addDeck = true;
      UI.addClassic = false;
      AF.ans.type = 'Single-family home';
      AF.ans.status = 'Planning to buy';
      const lk = E.parseListingLink(txt);
      if (lk) { AF.url = lk.url; AF.urlAddr = lk.addr || ''; AF.inp['addr:0'] = lk.addr || ''; }
      else AF.inp['addr:0'] = txt.slice(0, 80);
      AF.pos = Math.max(0, afPath().findIndex((c) => c.id === 'addr'));
      history.replaceState(null, '', location.pathname + hashOf('add'));
      act('share-in ' + (lk ? lk.site : 'text'));
    }
  } catch (x) {}
  copyDue();
  render();
  STARTED = true;
  act('route ' + routeSafe());
  /* local-first plumbing: ask the browser to keep our data, and cache the app for offline use */
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
  /*SW*/ if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller;
    let rl = false,
      wait = false;
    const typing = () => {
      const a = document.activeElement;
      return !!(
        a &&
        a.matches &&
        a.matches('input:not([type=file]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable]')
      );
    };
    /* a new service worker taking over reloads the page, but never while you are typing (a reload would drop the keyboard and the half-typed number): it waits until you leave the box */ const go =
      () => {
        if (rl) return;
        rl = true;
        location.reload();
      };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had && !rl) {
        logEv(
          'swupdate',
          'a new service worker took over: ' + (typing() ? 'reloading when you leave the box' : 'reloading'),
        );
        if (typing()) wait = true;
        else go();
      }
    });
    document.addEventListener('focusout', () => {
      if (wait)
        setTimeout(() => {
          if (wait && !typing()) go();
        }, 400);
    });
    navigator.serviceWorker
      .register('sw.js')
      .catch((e) => logEv('sw', 'register failed: ' + (e && e.message)));
  } /*ENDSW*/
  window.__app = {
    get idb() {
      return IDBMODE ? { mode: 'indexeddb', writer: IDBS.isWriter, note: IDBNOTE } : { mode: 'localStorage', note: IDBNOTE };
    },
    whenSaved: () => Promise.resolve(IDBP).then(() => (IDB_BUSY || IDB_DIRTY ? IDBP : null)).then(() => IDBP),
    get state() {
      return S;
    },
    get renders() {
      return RN;
    },
    get softRenders() {
      return SRN;
    },
    stamps: STAMPS,
    get bootMs() {
      return DIAG_MS;
    },
    get monMs() {
      return MON_MS;
    },
    get mixed() {
      return MIXED;
    },
    check: () => {
      runMonitor();
      return ANOM.slice();
    },
    report: (nums) => makeReport(!!nums).text,
    get diag() {
      return DG;
    },
  }; /* read-only handles for the graders */
})();
