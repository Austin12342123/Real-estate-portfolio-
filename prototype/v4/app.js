/*STAMP*/globalThis.__BUILD=Object.assign(globalThis.__BUILD||{},{app:'6cff6d75'});/*ENDSTAMP*/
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
  const LEGACY_TOP = ['g', 'p', 'houses']; /* these map to schema fields; EVERY other top-level key of the working portfolio (v, added, orderV, seq, ...) is kept in meta.legacyTop so a round trip loses nothing */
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
      notes: [],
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
    const st = {
      get rev() { return rev; },
      get isWriter() { return isWriter; },
      get needsReload() { return needsReload; },
      onChange(fn) { listeners.push(fn); },
      async open() {
        if (db) return st;
        if (!idb) throw new Error('IndexedDB is not available');
        db = await new Promise((res, rej) => {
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
        });
        db.onversionchange = () => { db.close(); db = null; };
        if (BC) {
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
        const tx = db.transaction('portfolio', 'readonly');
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
        const tx = db.transaction(['portfolio', 'snapshots'], 'readwrite');
        const cur = await req(tx.objectStore('portfolio').get('current'));
        if (cur) addSnap(tx, cur, reason, build);
        await done(tx);
        return { ok: true };
      },
      /* file a copy of a portfolio the caller holds (the state BEFORE a major change, which may not be stored yet); prunes to the 3 newest in the same transaction */
      async snapshotData(reason, portfolio, build, label) {
        if (!isMajor(reason)) return { ok: false, error: 'not a major change: ' + reason };
        const tx = db.transaction('snapshots', 'readwrite');
        addSnap(tx, { hash: SCH.hashOf(portfolio), rev: rev || 0, data: portfolio }, reason, build, label);
        await done(tx);
        return { ok: true };
      },
      async _write(portfolio, major) {
        if (!isWriter) return { ok: false, readonly: true };
        if (needsReload) return { ok: false, stale: true };
        const errs = SCH.validate(portfolio);
        if (errs.length) return { ok: false, error: 'invalid portfolio: ' + errs.join(', ') };
        const tx = db.transaction(['portfolio', 'snapshots'], 'readwrite');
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
        const tx = db.transaction('snapshots', 'readonly');
        const all = await req(tx.objectStore('snapshots').getAll());
        return all.sort((a, b) => b.seq - a.seq);
      },
      async restoreSnapshot(seq, build) { /* restoring is itself a major change: the current portfolio is filed first */
        const tx0 = db.transaction('snapshots', 'readonly');
        const s = await req(tx0.objectStore('snapshots').get(seq));
        if (!s) return { ok: false, error: 'no such copy' };
        return st.saveMajor('restore', Object.assign({}, s.data), build);
      },
      async getSaved() { return req(db.transaction('saved', 'readonly').objectStore('saved').getAll()); },
      async putSaved(list) { /* replace the saved list */
        const tx = db.transaction('saved', 'readwrite');
        const s = tx.objectStore('saved');
        s.clear();
        (list || []).forEach((x) => s.put(x));
        await done(tx);
      },
      async kvGet(key) { const r = await req(db.transaction('kv', 'readonly').objectStore('kv').get(key)); return r ? r.value : undefined; },
      async kvSet(key, value) { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ key, value }); await done(tx); },
      async kvDelete(key) { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(key); await done(tx); },
      /* raw transaction for the migration (copy / verify / roll back) */
      _db: () => db,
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
      const tx = dst._db().transaction(['portfolio', 'saved', 'snapshots', 'kv'], 'readwrite');
      tx.objectStore('portfolio').put({ id: 'current', rev: 1, hash: cur.hash, savedAt: Date.now(), data: cur.portfolio });
      saved.forEach((x) => tx.objectStore('saved').put(x));
      snaps.slice().reverse().forEach((x) => { const y = Object.assign({}, x); delete y.seq; tx.objectStore('snapshots').add(y); });
      tx.objectStore('kv').put({ key: 'claimedFrom', value: { legacy: DB_NAME, at: Date.now() } });
      await done(tx);
      const back = await dst.load(), n = SCH.countAssets(cur.portfolio);
      if (!back || SCH.countAssets(back.portfolio) !== n || SCH.hashOf(back.portfolio) !== SCH.hashOf(cur.portfolio)) return { ok: false, error: 'claimed copy does not match' };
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
      getItem: (k) => ls.getItem(map(k)), setItem: (k, v) => ls.setItem(map(k), v), removeItem: (k) => ls.removeItem(map(k)),
      key: (i) => mine()[i] === undefined ? null : mine()[i], get length() { return mine().length; }, clear() { mine().forEach((k) => ls.removeItem(map(k))); },
    };
  }
  /* the legacy keys on this device (what a first Owner sign-in offers to claim) */
  const legacyKeys = (ls) => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isAppKey(k)) o.push(k); } return o; };
  const legacyAssets = (ls) => { try { const o = JSON.parse(ls.getItem('rep-v4')); return o && Array.isArray(o.houses) ? o.houses.length : 0; } catch (e) { return 0; } };
  /* copy every legacy localStorage key into the account's namespace. Never touches the old keys. Returns { ok, copied } and verifies each value after writing. */
  function claimLocalStorage(ls, uid) {
    const pre = prefixOf(uid), keys = legacyKeys(ls);
    if (ls.getItem(pre + '__claimed')) return { ok: true, copied: 0, already: true };
    let n = 0;
    for (const k of keys) {
      if (ls.getItem(pre + k) !== null) continue; /* never overwrite what the account already holds */
      const v = ls.getItem(k); ls.setItem(pre + k, v);
      if (ls.getItem(pre + k) !== v) return { ok: false, error: 'verify failed for ' + k };
      n++;
    }
    ls.setItem(pre + '__claimed', String(Date.now()));
    return { ok: true, copied: n };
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
  return { createClient, passkey, isGmail, emailOk, passwordProblem, fullSignin, ownerFresh, needsFullSignin, shouldLock, triesAfterFail, cleanName, cleanPerms, prefixOf, isAppKey, storageShim, legacyKeys, legacyAssets, claimLocalStorage, FRESH_MS, LOCK_MS, FULL_MS, PERMS };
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
        const uid = ACCT.acc.uid, ls = AC.claimLocalStorage(rawLS, uid);
        let ids = { ok: true }; try { ids = await RepData.claimStore({ uid }); } catch (x) { ids = { ok: false, error: String(x && x.message || x) }; }
        if (!ls.ok || !ids.ok) return fail('Could not copy the portfolio (' + (ls.error || ids.error) + '). Nothing was changed; the original is still here.');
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
  const dgSave = () => {
    try {
      if (STARTED && DG.fp && localStorage.getItem(KEY) === null) {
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
    const i = S.houses.indexOf(h);
    for (let k = i + 1; k < S.houses.length; k++) if (S.houses[k].status === 'planned') return S.houses[k];
    return null;
  };
  const planWith = (h, x) => {
    const c = JSON.parse(JSON.stringify(S)),
      q = c.houses.find((y) => y.id === h.id);
    q.extra = x;
    q.driver = 'extra';
    return E.plan(c);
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
  try {
    UI = Object.assign(UI, JSON.parse(localStorage.getItem(UIKEY)) || {});
  } catch (e) {}
  if (UI.unit !== 'future')
    UI.unit = 'today'; /* Show figures in: today's dollars (default) or future dollars */
  if (UI.finView !== 'real') UI.finView = 'plan'; /* Finances: Planned (default) or Real (owned assets only) */
  const isToday = () => UI.unit !== 'future';
  const PLAN = (s) =>
    E.planIn(
      s,
      UI.unit,
    ); /* the plan with every future-month figure in the chosen unit (the engine itself works in future dollars) */
  const UNIT = () => (isToday() ? "today's dollars" : 'future dollars');
  const PAGES = ['planned', 'real', 'saved'];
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
              ts: +x.ts || Date.now(),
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
  const idbPump = () => {
    IDB_BUSY = true;
    IDB_DIRTY = false;
    let p,
      walPut = 0;
    try {
      IDBMETA.moneyView = UI.unit === 'future' ? 'future' : 'today';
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
          try {
            if (walPut === WALT) localStorage.removeItem(WALKEY); /* landed, and nothing newer is waiting */
          } catch (e) {}
        } else if (r.stale || r.readonly) goStale(r.readonly ? 'save skipped: another tab is the writer; this page is read-only' : 'save skipped: the stored portfolio was changed elsewhere; this page keeps it', r.readonly ? 'readonly' : 'stale');
        else {
          storageOK = false;
          RW.ok = false;
          RW.err = String(r.error || 'save failed').slice(0, 80);
          logEv('storage', 'save failed: ' + RW.err);
        }
      })
      .catch((e) => {
        storageOK = false;
        RW.ok = false;
        RW.err = String((e && e.message) || e).slice(0, 80);
        logEv('storage', 'save failed: ' + RW.err);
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
      localStorage.setItem(UIKEY, JSON.stringify(UI));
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
      localStorage.setItem(UIKEY, JSON.stringify(UI));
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
  const backupJson = () =>
    JSON.stringify(
      Object.assign({}, S, { saved: SAVED, openOn: UI.openOn }, EXED ? { exOv: E.exExport() } : {}),
    ); /* the backup is the working portfolio plus the saved list and the start-page choice */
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
            : ACCT.on && (p === 'account' || p === 'notices' || p === 'owner')
              ? '#' + p
              : p === 'add'
              ? '#add'
              : p === 'finances'
                ? '#finances'
                : p === 'order'
                  ? '#order'
                  : '#';
  const routeOf = () => {
    const h = location.hash.slice(1);
    return h === 'assumptions'
      ? 'settings'
      : h.startsWith('house-')
        ? 'h/' + h.slice(6)
        : h.startsWith('import-')
          ? 'import/' + h.slice(7)
          : ACCT.on && (h === 'account' || h === 'notices' || h === 'owner')
            ? h
            : h === 'add'
              ? 'add'
            : h === 'finances'
              ? 'finances'
              : h === 'order'
                ? 'order'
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
    `<small class="chint${c.bad ? ' bad' : ''}" role="status" aria-live="polite" data-testid="calc-hint">${esc(c.text)}</small>`;
  const placeHint = () => {
    document.querySelectorAll('#app .chint').forEach((n) => n.remove());
    if (!calcHint) return;
    const el = document.querySelector(`#app input[data-p="${calcHint.p}"]`),
      iw = el && el.closest('.iw');
    if (iw) iw.insertAdjacentHTML('beforeend', hintHtml(calcHint));
  };
  const showNote = (p, text) => {
    clearTimeout(hintTimer);
    calcHint = { p, text };
    placeHint();
    hintTimer = setTimeout(() => {
      calcHint = null;
      document.querySelectorAll('#app .chint').forEach((n) => n.remove());
    }, 2800);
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
    if (!pop || pop.dataset.key !== infoKey) {
      if (pop) pop.remove();
      pop = document.createElement('div');
      pop.id = 'infopop';
      pop.className = 'infopop';
      pop.setAttribute('role', 'note');
      pop.setAttribute('data-testid', 'info-pop');
      pop.setAttribute('aria-labelledby', 'infot');
      pop.dataset.key = infoKey;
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
      : /\.(buyIn|wait|paid|mat|payoff|capexMonths|exitMonth|pos|units|end|start|month|operating|rentCount)$/.test(
            p,
          )
        ? 'numeric'
        : 'decimal';
  const field = (label, p, val, o = {}) =>
    `<label class="f ${o.calc ? 'calc' : ''}"><span class="lb">${lblOf(label, o.info || GL.LABEL[label])}${o.calc ? ' <i class="auto">auto</i>' : ''}${o.date ? `<small class="dh" data-testid="date-hint" data-dh="${p}" data-m="${isFinite(+val) && String(val) !== '' ? Math.round(+val) : ''}">${isFinite(+val) && String(val) !== '' ? (+val <= 0 ? 'today (' + dt(0) + ')' : 'on ' + dt(+val)) : 'no date yet'}</small>` : ''}</span><span class="iw">${o.pre ? `<em>${o.pre}</em>` : ''}<input inputmode="${o.ro ? 'decimal' : imFor(p, o.pre)}" ${o.ro ? '' : `data-num="1" data-pre="${esc(o.pre || '')}" data-suf="${esc(o.suf || '')}" ${o.per ? 'data-per="1"' : ''} enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false"`} data-p="${p}" data-k="${p}" aria-label="${esc(label)}" ${o.ro ? 'readonly tabindex="-1"' : ''} ${o.ph ? 'placeholder="' + esc(o.ph) + '"' : ''} value="${val}">${o.suf ? `<em>${o.suf}</em>` : ''}</span></label>`;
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
    `<div class="kpi ${sm ? 'sm' : ''}"><small>${kpiLbl(label, infoBtn(GL.LABEL[label]))}</small><b class="${cls || ''}" data-testid="${id}" data-k="${id}"${pe ? ' data-plan-end="' + pe + '"' : ''}>${val}</b>${sub ? `<span class="sub">${sub}</span>` : ''}${alt ? `<span class="alt" data-testid="alt-${id}">${alt}</span>` : ''}</div>`;
  const altLbl = () => (isToday() ? 'future dollars' : "today's dollars");

  const CDEF = {};
  const colSec = (id, title, sum, inner, defCollapsed) => {
    CDEF[id] = !!defCollapsed;
    const open = !(UI.coll[id] === undefined ? !!defCollapsed : UI.coll[id]);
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
      max = Math.max(12, ...fin) * 1.06,
      pc = (m) => (m / max) * 100;
    const ys = max <= 60 ? 1 : max <= 120 ? 2 : 5,
      tk = [];
    for (let y = 0; y * 12 <= max; y += ys) tk.push(y);
    const grid = tk
      .map((y) => `<i class="tk" style="left:${pc(y * 12)}%"><span>${y ? y + 'y' : 'Now'}</span></i>`)
      .join('');
    const rows = steps
      .map((x) => {
        const h = H(x.id),
          tr = pl.trust[x.id];
        return `<div class="tr" data-go="h/${h.id}"><div class="tl">${esc(h.addr)}</div><div class="trk">${grid}${x.ok ? `<span class="seg2 pl" style="left:0%;width:${Math.max(1.5, pc(x.end))}%"></span><span class="dot" style="left:${pc(x.end)}%"></span>` : '<span class="nr">not reachable</span>'}</div>
      <div class="tm">${x.ok ? `${tr && tr.pooled ? 'the trust can pay at' : 'paid from your savings + job money at'} <b>${mond(x.end)}</b>${tr && tr.pooled ? ` · pool of ${tr.n} asset${tr.n === 1 ? '' : 's'}` : ''}${tr && tr.held ? ` · held until your date, ${mond(tr.buyIn)}` : ''}` : 'the trust cannot pay for it within 50 years'}</div></div>`;
      })
      .join('');
    return `<div class="tlw" data-testid="timeline">${rows}</div><p class="note">Every bar and dot counts months from today: ● = the month the trust (everything above it in the list) can pay for it. Assets are never funded before the ones above them. Tap a row to edit.</p>`;
  }
  function nwChart(pl) {
    const T = Math.max(12, Math.min(pl.T, pl.planM)),
      s = pl.series.nw.slice(0, T + 1);
    /* the Planned page covers the planned assets only: take the bought assets' equity out of the curve */
    if (S.houses.some((h) => h.status === 'owned'))
      for (let t = 0; t <= T; t++)
        s[t] -= pl
          .assetsAt(t)
          .filter((x) => S.houses.some((q) => q.id === x.id && q.status === 'owned'))
          .reduce((a, x) => a + x.equity, 0);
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
    let ticks = '';
    for (let yr = 0; yr * 12 <= T; yr += ys)
      ticks += `<text x="${x(yr * 12)}" y="${Hh - 8}" text-anchor="${yr === 0 ? 'start' : 'middle'}">${yr ? yr + 'y' : 'Now'}</text>`;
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
    return `<div class="chartwrap"><svg class="nw" data-testid="networth-chart" viewBox="0 0 ${W} ${Hh}" data-w="${W}" data-h="${Hh}" data-pad="${pad}" data-t="${T}" data-min="${min}" data-max="${max}" data-nw="${s.map((v) => Math.round(v)).join(',')}" data-ev="${esc(ev)}" role="img" aria-label="Net worth over time in ${UNIT()}, ${$f(s[0])} now to ${$f(s[T])} in ${mo(T)}. Hover or drag to read values.">
      <line class="ax" x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}"/><path class="ar" d="${d}L${x(T)} ${y(0)}L${x(0)} ${y(0)}Z"/><path class="ln" d="${d}"/>${buys}${ticks}
      <text x="${pad}" y="12">${$f(max)}</text>${min < 0 ? `<text x="${pad}" y="${y(min) - 4}">${$f(min)}</text>` : ''}
      <line class="xh" id="nwx" y1="14" y2="${Hh - 24}" x1="0" x2="0" visibility="hidden"/><circle class="hv" id="nwd" r="5.5" cx="0" cy="0" visibility="hidden"/><rect class="hit" x="0" y="0" width="${W}" height="${Hh}"/></svg>
      <div class="tip" id="nwtip" hidden></div></div><p class="note">Net worth in ${UNIT()} = value − loans − other liens − lines of credit drawn. Hover or drag across the line to read it. ● = the trust can pay for an asset.</p>`;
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
    tip.innerHTML = `<b>${$f(v)}</b><span>${t === 0 ? 'today' : 'in ' + mm(t) + (t >= 24 ? ' (' + mo(t) + ')' : '')}${hit.length ? ' · funded: ' + esc(hit.join(', ')) : ''}</span>`;
    tip.hidden = false;
    const w = tip.offsetWidth,
      left = Math.min(Math.max(cx * sc - w / 2, 0), r0.width - w);
    tip.style.left = left + 'px';
    tip.style.top = Math.max(cy * sc - tip.offsetHeight - 12, 0) + 'px';
  }
  function nwLeave(e) {
    const svg = e.target && e.target.closest && e.target.closest('svg.nw');
    if (!svg) return;
    ['#nwx', '#nwd'].forEach((q) => svg.querySelector(q).setAttribute('visibility', 'hidden'));
    const tip = document.getElementById('nwtip');
    if (tip) tip.hidden = true;
  }

  /* Can the plan buy this planned asset? One test list (E.feasible): funding from the pool on the one clock (months from today), the lender tests, reserves, income fit, deal quality, stress tests and concentration.
     The result is worked out again from the live state every time (memoised only per plan object, so an edit, an added / removed / reordered asset always shows). */
  const FEM = new WeakMap();
  function feasFor(pl) {
    const raw = pl.raw || pl;
    let m = FEM.get(raw);
    if (!m) {
      const fin = S.p ? E.finance(S, raw) : null;
      m = { fin, fe: fin && fin.feas ? fin.feas : E.feasible(S, raw, null) };
      FEM.set(raw, m);
    }
    return m;
  }
  function verdictFor(pl, h) {
    const tr = pl.trust[h.id],
      A = feasFor(pl).fe.assets[h.id];
    if (A) {
      const cls = A.verdict === 'no' ? 'bad' : A.verdict === 'tight' ? 'warn' : 'ok';
      return {
        cls,
        word: cls === 'bad' ? 'Not possible' : cls === 'warn' ? 'Possible, tight' : 'Possible',
        why: A.short ? A.short.replace(/^(Not possible|Tight|Late) - /, '') : '',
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
  /* the shortfall panel (planned assets that are not 'yes') and the 'Can I buy this?' scorecard (every planned asset): both read E.feasible / E.shortfall for the live plan */
  const LVC = { ok: 'ok', caution: 'warn', fail: 'bad' };
  function buyPanel(pl, h) {
    const m = feasFor(pl),
      A = m.fe.assets[h.id];
    if (!A) return '';
    const raw = pl.raw || pl,
      sf = A.verdict !== 'yes' ? E.shortfall(S, raw, m.fin, h.id, { sim: true }) : null,
      vd = verdictFor(pl, h);
    const sgnv = (n) => (n < -0.5 ? '−' : '') + $f(Math.abs(n));
    const ln = (k, cls, tid) => {
      const l = sf.lines[k],
        v = l.value;
      return `<div class="f sfl" data-testid="${tid || 'sf-' + k}"><span class="lb">${esc(l.label)}<small class="dh">${esc(l.how)}</small></span><b class="${cls}" data-v="${Math.round(v)}">${sgnv(v)}${l.suf ? '<small>' + esc(l.suf) + '</small>' : ''}</b></div>`;
    };
    let panel = '';
    if (sf) {
      const c = sf.cash,
        mo = sf.monthly,
        top = A.top;
      panel = `<section class="card sfp ${vd.cls}" data-testid="shortfall-panel" data-verdict="${A.verdict}" data-kind="${A.kind}"><div class="f head"><span class="lb"><b>Can I buy this?</b>${infoBtn('buyscore')}</span><span class="vchip ${vd.cls}" data-testid="sf-verdict">${vd.word}</span></div>
        <p class="note sfwhy" data-testid="sf-why">${esc(top ? top.text : '')}</p>
        <div class="sfh">Cash to close · ${mondH(c.month)}${c.closest ? ' (closest the plan gets)' : ''}</div>
        ${ln('cashNeeded', '')}${ln('savings', '')}${ln('trustCash', '')}${ln('room', '')}${ln('pull', '')}${ln('downShort', c.short > 0.5 ? 'bad' : 'ok', 'sf-downShort')}${ln('uncovered', c.uncovered > 0.5 ? 'bad' : 'ok')}
        <div class="sfh">Every month · today's dollars</div>
        ${ln('payment', '')}${ln('available', '')}${ln('monthShort', mo.covered ? 'ok' : 'bad')}
        <div class="sfh">What needs to change</div>${sf.changes.length ? `<ol class="sfch" data-testid="sf-changes">${sf.changes.map((x) => `<li data-testid="sf-change-${x.id}">${esc(x.text)}</li>`).join('')}</ol>` : '<p class="note" data-testid="sf-changes">Nothing in the numbers is short. The note above says what is tight.</p>'}
        <p class="note">Worked out from your live plan each time. Cash amounts are the plan's own, at the month it buys this (prices are today's, nothing is inflated); monthly amounts are in today's dollars.</p></section>`;
    }
    const cs = A.criteria,
      worst = cs.reduce((a2, x) => Math.max(a2, x.status === 'fail' ? 2 : x.status === 'caution' ? 1 : 0), 0),
      open = !(UI.coll.score === undefined ? worst === 0 : UI.coll.score),
      nBad = cs.filter((x) => x.status !== 'ok').length;
    const card = `<section class="card checks ${worst === 0 ? 'safe' : worst === 2 ? 'over' : 'caution'}" data-testid="scorecard" data-verdict="${A.verdict}"><div class="chkh"><h2 class="chkt">Can I buy this?${infoBtn('buyscore')}</h2><button type="button" class="chip link chkbtn" data-coll="score" aria-expanded="${open}" data-testid="scorecard-details">Details ${open ? '▾' : '▸'}</button></div>${A.verdict === 'yes' ? '<p class="chkok" data-testid="scorecard-ok">✓ Possible. Every test passes</p>' : `<p class="chkflag ${A.verdict === 'no' ? 'bad' : 'warn'}" data-testid="scorecard-flag">${A.verdict === 'no' ? 'Not possible' : 'Possible, tight'}: ${esc(vd.why || (A.top ? A.top.text : ''))}${nBad > 1 ? ' (' + nBad + ' to look at)' : ''}</p>`}${open ? `<div class="chklist" data-testid="scorecard-list">${cs.map((x) => `<div class="chk lv-${LVC[x.status]}" data-testid="sc-${x.id}" data-lvl="${LVC[x.status]}" data-status="${x.status}"><div class="ct"><b>${esc(x.label)}</b><span class="cv lv-${LVC[x.status]}">${esc(x.measured)}</span></div><small>${esc(x.how)}${x.limit ? ' · limit: ' + esc(x.limit) : ''}</small></div>`).join('')}</div>` : ''}</section>`;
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
        ? `needs ${$f(need)} · your savings above the cushion + job money reach ${$f(tr.have)} by ${mondH(tr.month)}`
        : `needs ${$f(need)} · paid from your own cash`;
    return `needs ${$f(need)} · pool of ${tr.n} has ${$f(tr.have)} (room ${$f(tr.room)} + cash ${$f(tr.heldCash)}) · by ${mondH(tr.ready)}${tr.held ? ', held to ' + mondH(tr.buyIn) : ''}`;
  }
  /* the job money saved up in "Can the plan buy it?": Auto (empty) = the plan's own number; a typed amount replaces it for this asset's first purchase. Shown only where that sentence has the job-money part. */
  function jobSavedRow(pl, h) {
    const tr = pl.trust && pl.trust[h.id];
    if (!S.p || !tr || h.status === 'owned') return '';
    const set = h.jobSavedOverride !== null && h.jobSavedOverride !== undefined,
      auto = Math.max(0, (tr.have || 0) - (tr.savings || 0));
    if (!set && (!tr.ok || tr.pooled)) return '';
    return (
      field('Job money saved up', 'h.' + h.id + '.jobSavedOverride', set ? grp(h.jobSavedOverride) : '', {
        pre: '$',
        ph: grp(Math.round(auto)),
        info: 'jobsaved',
      }) +
      `<p class="note" data-testid="jobsaved-note">${set ? "You set this amount: it counts as real cash and replaces the plan's own." : "Empty = Auto: the plan's own " + $f(auto) + '.'} Type your own to replace it.</p>` +
      (set
        ? `<button type="button" class="btn plain" data-jobsaved-auto="${h.id}" data-testid="jobsaved-auto">Reset to auto</button>`
        : '')
    );
  }
  function mathFor(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    if (!tr.ok)
      return `needs ${$f(need)} cash · the pool of everything above it never gets there${tr.best ? ' (closest: ' + $f(tr.best.avail) + ' ' + inm(tr.best.month) + ')' : ''}`;
    if (!tr.pooled)
      return S.p
        ? `needs ${$f(need)} cash · savings above the cushion ${$f(tr.savings)} + job money saved up ${$f(Math.max(0, tr.have - tr.savings))} = ${$f(tr.have)} · ready ${inm(tr.month)} (the ${$f(tr.rsv)} cushion at that month grows with inflation)`
        : `needs ${$f(need)} cash · nothing above it to borrow against, so it is paid from your own cash`;
    return `needs ${$f(need)} cash · pool of ${tr.n}: borrowing room ${$f(tr.room)} + cash ${$f(tr.heldCash)} = ${$f(tr.have)} · +${$f(tr.cf)}/mo reinvested · funded by the trust ${at(tr.ready)}${tr.held ? ', held until your date (' + mond(tr.buyIn) + ')' : ''}`;
  }

  /* ---------- main page ---------- */
  function main() {
    const pl = PLAN(S);
    LASTPL = { S, pl, rn: RN };
    const t0 = pl.today,
      tf = pl.final,
      th = pl.horizon,
      g = S.g,
      yrs = g.planYears,
      owned = S.houses.filter((h) => h.status === 'owned');
    /* The Planned page totals cover the planned assets only: take the bought (Real) assets out of the plan totals, so each page's finances are its own */
    const ownSn = pl.snap.filter(
        (x) => x.type !== 'cash' && S.houses.some((q) => q.id === x.id && q.status === 'owned'),
      ),
      osum = (k) => ownSn.reduce((a, x) => a + (x[k] || 0), 0);
    const subOwn = (px) => {
        const th = px.horizon,
          ownSn = px.snap.filter(
            (x) => x.type !== 'cash' && S.houses.some((q) => q.id === x.id && q.status === 'owned'),
          ),
          osum = (k) => ownSn.reduce((a, x) => a + (x[k] || 0), 0);
        if (!ownSn.length) return th;
        const o = Object.assign({}, th);
        o.nw = th.nw - osum('equity');
        o.monthly = th.monthly - osum('payment');
        o.cf = th.cf - osum('cf');
        o.cfx = th.cfx - osum('cf');
        o.noi = th.noi - osum('income');
        o.value = th.value - osum('value');
        o.debt = th.debt - osum('debt');
        o.count = Math.max(0, (th.count || 0) - ownSn.length);
        o.extra = Math.max(0, th.extra - osum('extra'));
        const dsv = o.noi - o.cf;
        o.ds = dsv;
        o.dscr = dsv > 0.5 ? o.noi / dsv : 0;
        o.cltv = o.value > 0 ? (o.debt / o.value) * 100 : 0;
        return o;
      },
      sn = subOwn(pl),
      snAlt = subOwn(isToday() ? pl.raw : E.realPlan(S, pl)),
      snapBy = {};
    pl.snap.forEach((x) => (snapBy[x.id] = x));
    const tot = S.houses.reduce((s, h) => s + E.view(S, h).X, 0),
      totNow = Math.max(
        0,
        pl.extraNow -
          pl
            .assetsAt(0)
            .filter((x) => S.houses.some((q) => q.id === x.id && q.status === 'owned'))
            .reduce((s, x) => s + (x.extra || 0), 0),
      ) /* the bought assets' extra belongs to the Real page */,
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
          nxt = 'Nothing left to buy';
          nxtSub = 'No planned asset below this one in the list, so no purchase is waiting on its cash flow.';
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
      const needTxt =
        tr.ok && !tr.pooled && S.p
          ? 'uses ' + $f(tr.savings) + ' saved cash'
          : 'needs ' +
            $f(
              need,
            ); /* the first asset has nothing to borrow against: it is paid from the saved cash above the cushion plus job pay */
      return `<span class="vchip sm ${vd.cls}" data-testid="plan-verdict">${vd.word}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-math">${needTxt}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-when" data-month="${isFinite(bm) ? bm : ''}">${vd.cls === 'bad' && vd.why ? '<span class="badtxt">' + esc(vd.why) + '</span>' : when}</span>`; /* a "Not possible" row says what is short instead of a date */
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
      return `<div class="rw" data-rw="${h.id}"><div class="row${soldBy ? ' sold' : ''}${sel ? ' sel' : ''}" data-row="${h.id}" data-testid="ledger-row"${soldBy || h.status === 'owned' ? ' data-nodrag' : ''}><div class="r1"><span class="nm"><button type="button" class="addrbtn" aria-expanded="${sel}" data-testid="row-toggle"><span class="addr" data-go="h/${h.id}" data-testid="row-edit"><b class="bn" data-testid="buy-no" aria-label="Buy number ${bno[h.id]}">${bno[h.id]}</b>${addrNb(h.addr, '<i class="ed" aria-hidden="true">edit ›</i>')}</span><span class="pay" data-testid="row-payment" data-k="pay-${h.id}" data-equity="${sp ? Math.round(sp.equity) : ''}" data-pay="${sp && !soldBy ? Math.round(v.payment) : ''}">${E.isMulti(h) ? `<span class="tag" data-testid="row-units">${h.pack ? 'Pack of ' + E.unitsOf(h) + ' houses' : E.unitsOf(h) + ' units'}</span>` : ''}${soldBy ? '' : pm($c(h.price)) + ' · ' + $f(h.rent) + '/mo ' + (type === 'business' ? 'profit' : 'rent') + (h.capex > 0 ? ' · +' + $k(h.capex) + ' reno' : '')} ${hi}${loses}</span>${(() => {
        const parts = [];
        if (soldBy) parts.push('sold for ' + $c(pl.exits[h.id].price) + ' in ' + inmH(pl.sellAt[h.id]));
        else if (exitTxt) parts.push(exitTxt);
        return parts.length ? `<span class="exitline">${parts.join(' · ')}</span>` : '';
      })()}</button></span>
        <span class="cfl ${soldBy ? (pl.exits[h.id].profit < 0 ? 'bad' : 'ok') : (sp ? v.cf : 0) < 0 ? 'bad' : 'ok'}" data-testid="row-cashflow"><b data-k="cf-${h.id}" ${soldBy ? 'data-profit="' + Math.round(pl.exits[h.id].profit) + '"' : ''}>${soldBy ? $cs(pl.exits[h.id].profit) : !sp ? '—' : $s(v.cf) + '/mo'}</b><small>${soldBy ? 'cash profit' : !sp ? 'not counted' : v.cf < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div>
        <div class="r2"><div class="fcol">${(() => {
          const w = factsOf(h, soldBy);
          return w ? `<span class="locline" data-testid="dp-line">${w}</span>` : '';
        })()}</div>${soldBy ? '' : `<button type="button" class="xtog" data-panel="${h.id}" aria-expanded="${sel}" data-testid="row-extra-toggle" aria-label="Extra payment">Extra ${sel ? '▴' : '▾'}</button>`}</div></div>${sel ? panelOf(h, soldBy, vis, ci) : ''}</div>`;
    };
    const NOUN = {
        house: ['home', 'homes'],
        commercial: ['commercial property', 'commercial properties'],
        business: ['business', 'businesses'],
      },
      ADD = { house: 'home', commercial: 'commercial property', business: 'business' };
    const empty = !S.houses.length;
    const fin = S.p ? E.finance(S, pl) : null;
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
      return `<span class="cstrip" data-testid="cat-strip-${key}"><b data-testid="cat-count-${key}">${n2}</b> ${nn} · <b class="${tt.cf < -0.5 ? 'bad' : ''}" data-testid="cat-cf-${key}">${$s(tt.cf)}/mo</b> · <span data-testid="cat-price-${key}">${$k(tt.price)}</span></span>`;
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
      const L = (label, val, cls, tip) =>
          `<div class="bkr ${cls || ''}"><span>${label}</span><b>${val}</b></div>`,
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
        L('Cash flow before the loan payment', $s(T.noi), 'tot'),
        T.pay > 0.5 ? L('Loan payment (principal and interest)', m(T.pay)) : L('Loan payment', 'none'),
        T.mip > 0.5 ? L('Mortgage insurance', m(T.mip)) : '',
        L('Cash flow after all expenses', $s(T.cf), 'tot fin'),
      ].join('');
      return `<div class="bk" data-testid="cat-breakdown"><h4>Monthly income and expenses <small>today</small></h4>${rows}</div>`;
    };
    const secOf = (id, title, list, tp, pre) => {
      CDEF[id] = id === 'cat-house' || id === 'cat-owned-house' || empty ? false : true;
      const open = !(UI.coll[id] === undefined ? CDEF[id] : UI.coll[id]),
        tid = (pre || '') + (tp || 'sold'),
        lt = E.latestOf(list);
      const nn = tp ? NOUN[tp] : ['sold', 'sold'],
        sub = list.length ? statStrip(tp, list, tid) : 'None yet';
      return `<section class="card cat${open ? ' open' : ''}${tp ? '' : ' soldcat'}" data-testid="cat-${tid}"><div class="cathw"><div class="cath" data-coll="${id}" role="button" tabindex="0" aria-expanded="${open}" data-testid="cat-header-${tid}"><span class="catt"><b>${title}</b></span><span class="chev" aria-hidden="true">›</span></div><div class="cats" data-testid="cat-sub-${tid}" aria-label="Latest added, for information only">${sub}</div></div>
        ${open ? `<div class="catbody" data-catbody="${tid}">${list.length ? list.map((h, i) => rowOf(h, list, i)).join('') : `<p class="none" data-testid="cat-empty-${tid}">None yet</p>`}${tp && !pre ? `<button class="addrow" data-add="${tp}" data-testid="add-${tp}">+ Add ${ADD[tp]}</button>` : ''}${list.length && tp ? costBreakdown(list, tid) : ''}${!tp && list.length ? '<p class="note" data-testid="sold-note">Numbers follow purchase order on this page only; a sold asset keeps its number.</p>' : ''}${list.length > 1 && tp && !pre ? '<p class="note hold">Hold and drag ⋮⋮ to reorder. An asset is never bought before the ones above it, and they fund it.</p>' : ''}</div>` : ''}</section>`;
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
    const plannedSecs = CATS.map(([tp, title]) =>
      secOf('cat-' + tp, title, typeList(tp, false), tp, ''),
    ).join('');
    const soldSecP = soldPlanned.length ? secOf('cat-sold', 'Sold', soldPlanned, null) : '',
      soldSecO = soldOwned.length ? secOf('cat-owned-sold', 'Sold', soldOwned, null, 'owned-') : '';
    const sections = plannedSecs + soldSecP;
    const dueTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].B0, 0),
      lineTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].head0, 0);
    const lastPayoff = Math.max(
      0,
      ...ownedAll.filter((h) => pl.V[h.id].B0 > 0.5).map((h) => pl.loanEnd[h.id]),
    );
    const head = `<div class="mast"><span class="kick"><span class="kl">The </span>Portfolio<span class="kl"> Review</span></span><span class="hb">${page === 'planned' && S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="btn reorderbtn" data-go="order" data-testid="reorder-main-btn" aria-label="Reorder the buy order"><span class="ri" aria-hidden="true">⇅</span><span class="rl">Reorder</span></button>' : ''}<button class="txtbtn" data-go="finances" data-testid="finances-link">Finances</button><button class="ic" data-go="settings" aria-label="Settings" data-testid="settings-link">⚙</button></span></div><h1 class="disp sr">Portfolio</h1>
        ${storageOK ? '' : '<div class="warnbox">⚠ Storage is unavailable, so changes will not be saved. Export a backup from Assumptions.</div>'}
    <div class="seg pagetabs pill" role="tablist" aria-label="Portfolio pages" data-testid="page-tabs">${[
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
      )}</div>${page === 'planned' ? notesHtml() : ''}${page === 'planned' && UI.migNote ? `<div class="migrate" role="status" data-testid="migrate-note"><span>Your earlier portfolio is saved in Saved as “${esc(UI.migNote)}”.</span><button type="button" class="chip link" data-mig-dismiss data-testid="migrate-dismiss" aria-label="Dismiss this note">Dismiss</button></div>` : ''}`;
    /* the quiet group at the bottom of Planned: the actions that are not the plan itself */
    const manage =
      page === 'planned'
        ? `<section class="card listg" data-testid="manage">${S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="rowbtn" data-go="order" data-testid="buy-order-link"><span>Change the buy order</span><span class="chev" aria-hidden="true">›</span></button>' : ''}<button class="rowbtn" data-go="import/new" data-testid="import-link"><span>Import from a listing</span><span class="chev" aria-hidden="true">›</span></button><button class="rowbtn dngrow" data-clear-ask data-testid="clear-plan-btn"><span>Remove all planned assets</span></button>${ask === 'clearplan' ? clearBox() : ''}</section>`
        : '';
    if (page === 'saved') return head + savedPage(pl);
    /* ---------- Real: only what you have bought. Its totals are the sums of the rows shown (plan-end numbers, like every row) ---------- */
    if (page === 'real') {
      if (!ownedAll.length && !soldOwned.length)
        return (
          head +
          `<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">This page shows what you have really bought: the loan still due, the line of credit it opens and when each loan is paid off. Add something you already own to see it here. Your plan on the Planned page does not need anything bought.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`
        );
      const rSn = pl.snap.filter((x) => ownedAll.some((h) => h.id === x.id)),
        rs = rSn.reduce((a, x) => ({ nw: a.nw + x.equity, pay: a.pay + x.payment, cf: a.cf + x.cf }), {
          nw: 0,
          pay: 0,
          cf: 0,
        }),
        plAlt = isToday() ? pl.raw : E.realPlan(S, pl),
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
        y28inc = ((pl.raw || pl).snap || [])
          .filter((x) => ownedAll.some((h) => h.id === x.id))
          .reduce((a, x) => a + x.income, 0),
        y28ds = y28inc - y28.cf,
        y28dscr =
          y28ds > 0.5 ? y28inc / y28ds : null; /* year-28 amounts in future dollars (the small lines) */
      const signR = tdR.cf < -0.5 ? 'Negative income' : 'Positive total income',
        fut = ' (future dollars)';
      const badOwn = ownedAll.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
      const payTxt = !ownedAll.some((h) => pl.V[h.id].B0 > 0.5)
        ? 'no loans to pay off'
        : isFinite(lastPayoff)
          ? 'every loan paid off in <b>' + ym(lastPayoff) + '</b>'
          : 'not every loan is paid off within the plan';
      return (
        head +
        `<section class="card" data-testid="summary"><div class="kg">
        ${kpi('kpi-networth', 'Net worth', $f(tdR.nw), `${ownedAll.length} bought asset${ownedAll.length === 1 ? '' : 's'}`, '', 0, `${$f(rsA.nw)} at year ${endYr}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(rs.nw))}
        ${kpi('kpi-monthly', 'Total monthly payments', $f(tdR.payment), signR, '', 0, `${$f(y28.pay)}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-cashflow', 'Cash flow / mo', $s(tdR.cf), signR, tdR.cf < 0 ? 'bad' : '', 1, `${$s(y28.cf)}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-dscr', 'DSCR', tdR.dscr !== null ? r(tdR.dscr, 2) : '—', tdR.dscr !== null ? signR : 'no loan left', tdR.dscr !== null && tdR.dscr < 1 ? 'bad' : '', 1, y28dscr !== null ? `${r(y28dscr, 2)} at year ${endYr}${fut}` : '')}</div>
        <p class="plan-line" data-testid="real-loans">Loans due today <b data-testid="real-due">${$f(dueTot)}</b> · credit line <b data-testid="real-line">${$f(lineTot)}</b>${infoBtn('creditline')} · ${payTxt}.</p><p class="note unitnote" data-testid="unit-note">${isToday() ? "2026*: net worth is in today's dollars (no inflation); payments, cash flow and DSCR are today's. The small lines are the year-" + endYr + ' amounts.' : "Net worth is in future dollars; payments, cash flow and DSCR are today's. The small lines are the year-" + endYr + ' amounts.'}</p></section>
      <section class="card" id="ledger" style="margin-top:10px" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Bought total</span><div class="pay">${$f(tdR.payment)}/mo payments<br><span data-testid="total-extra" data-k="tot">${$f(xOwn)}/mo extra now</span></div></span><span class="cfl ${tdR.cf < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(tdR.cf)}/mo</b><small>${tdR.cf < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
      ${badOwn.length ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badOwn.map((h) => esc(h.addr)).join(', ')}.</div>` : ''}
      <div class="sech" data-testid="sec-bought"><b>Bought</b><span class="sechs" data-testid="bought-sum">${ownedAll.length} asset${ownedAll.length === 1 ? '' : 's'} · loans due <b>${$f(dueTot)}</b> · credit line <b>${$f(lineTot)}</b></span></div>${ownedSecs}${ownedAll.length ? '<button class="addrow" data-add-owned data-testid="add-owned">+ Add something you already own</button>' : ''}${soldSecO}`
      );
    }
    /* ---------- Planned (the default page): the plan and its math ---------- */
    const nOwn0 = S.houses.filter((x) => x.status === 'owned').length;
    /* with nothing planned there is no plan to grade: the owned assets are shown and judged on Real, so no zero KPIs, verdict, Checks or target line here */
    if (empty || nOwn0 === S.houses.length)
      return (
        head +
        `<section class="card" data-testid="saved-now">${field('How much do you have saved now?', 'p.cash', grp(S.p.cash), { pre: '$' })}<p class="note">Before your first home this pays its down payment and closing costs (the part above your cash cushion). You can change it later under Finances, "Savings you have now".</p></section><p class="note" style="margin:0 4px 8px" data-testid="empty-note">${empty ? 'Nothing added yet.' : 'Nothing planned yet.'}</p>${nOwn0 ? `<p class="note" style="margin:0 4px 8px" data-testid="empty-bought-note">${nOwn0} bought asset${nOwn0 === 1 ? ' is' : 's are'} counted on Real. <button type="button" class="linkbtn" data-page="real" data-testid="empty-real-link">Open Real</button></p>` : ''}${sections}${manage}`
      );
    const c3 = (label, a, b, c, f, cls) =>
      `<tr><td>${label}</td><td data-k="c-${label}-a">${f(a)}</td><td data-k="c-${label}-b">${f(b)}</td><td class="${cls || ''}" data-k="c-${label}-c"><b>${f(c)}</b></td></tr>`;
    const restSn = pl.snap.filter((x) => !ownSn.includes(x)),
      td = E.todayTotals(
        S,
        pl,
        restSn.map((x) => x.id),
      ),
      bt = (tp) => {
        const rs2 = restSn.filter((x) => x.type === tp),
          o = rs2.reduce((a, x) => ({ n: a.n + 1, value: a.value + x.value, equity: a.equity + x.equity }), {
            n: 0,
            value: 0,
            equity: 0,
          });
        o.cf = E.todayTotals(
          S,
          pl,
          rs2.map((x) => x.id),
        ).cf;
        return o;
      }; /* value and equity are at the plan end (2026* dollars); cash flow is today's (2026*) */
    const bRow = (label, o, cls) =>
      `<tr class="${cls || ''}"><td>${label}</td><td>${$c(o.value)}</td><td>${$c(o.equity)}</td><td class="${o.cf < 0 ? 'bad' : ''}">${$cs(o.cf)}</td></tr>`;
    const breakdown = `<table class="cmp" data-testid="breakdown"><thead><tr><th></th><th>Value</th><th><span class="nw">Equity${infoBtn('equity')}</span></th><th><span class="nw">Cash flow/mo</span></th></tr></thead><tbody>
      ${['house', 'commercial', 'business']
        .map((tp) => {
          const o = bt(tp);
          return o.n ? bRow(TPL[tp] + ' (' + o.n + ')', o) : '';
        })
        .join('')}
      ${Math.abs(sn.sav || 0) > 0.5 ? bRow('Your savings', { value: sn.sav, equity: sn.sav, cf: 0 }) : ''}
      ${sn.cash > 0.5 ? bRow('Trust cash', { value: sn.cash, equity: sn.cash, cf: 0 }) : ''}
      ${bRow('Portfolio', { value: restSn.reduce((a, x) => a + x.value, 0), equity: sn.nw, cf: td.cf }, 'tot')}</tbody></table>`;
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
    const chkWorst = Math.max(0, ...chkRows.map((x) => LV[x.lvl])),
      chkAll = chkWorst === 0,
      chkCollapsed = UI.coll.checks === undefined ? chkAll : UI.coll.checks,
      chkOpen = !chkCollapsed;
    CDEF.checks =
      chkAll; /* all safe: the rows stay folded behind Details; something to look at: they start open. The Details button is there in both states and never moves. */
    const nFlag = chkRows.filter((x) => x.lvl !== 'ok').length;
    const chkList = chkRows
      .map(
        (x) =>
          `<div class="chk lv-${x.lvl}" data-testid="${x.id}" data-lvl="${x.lvl}"><div class="ct"><b>${x.label}</b>${infoBtn(x.info)}<span class="cv lv-${x.lvl}">${x.val}</span></div><small>${x.sub}</small></div>`,
      )
      .join('');
    const checks = `<section class="card checks ${chkAll ? 'safe' : chkWorst === 2 ? 'over' : 'caution'}" data-testid="checks" data-n="${chkRows.length}"><div class="chkh"><h2 class="chkt">Health${infoBtn('checks')}</h2><button type="button" class="chip link chkbtn" data-coll="checks" aria-expanded="${chkOpen}" data-testid="checks-details">Details ${chkOpen ? '▾' : '▸'}</button></div>${chkAll ? `<p class="chkok" data-testid="checks-ok">✓ All ${chkRows.length} checks are in the safe range</p>` : `<p class="chkflag ${chkWorst === 2 ? 'bad' : 'warn'}" data-testid="checks-flag">${nFlag} of ${chkRows.length} to look at</p>`}${chkOpen ? `<div class="chklist" data-testid="checks-list">${chkList}</div>` : ''}${fin ? '<button type="button" class="linkbtn leftbtn" data-go="finances" data-testid="checks-finances">Open Finances ›</button>' : ''}</section>`;
    const badHomes = S.houses.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
    const homeWarn = badHomes.length
      ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badHomes.map((h) => esc(h.addr)).join(', ')}.</div>`
      : '';
    const tab = UI.tab,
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
    const headline = nPl
      ? pl.unfunded.length
        ? `${n - nPl ? n - nPl + ' bought. ' : 'Nothing bought yet. '}${nPl - pl.unfunded.length} of ${nPl} planned ${nPl === 1 ? 'is' : 'are'} possible; ${pl.unfunded.length} cannot. `
        : `${n - nPl ? n - nPl + ' bought. ' : 'Nothing bought yet. '}${nPl === 1 ? 'The 1 planned asset is possible; it is' : extraCash > 0.5 ? 'All ' + nPl + ' planned are possible once you add ' + $f(extraCash) + ' from your own pocket; the last is' : 'All ' + nPl + ' planned are possible; the last is'} funded at <b>${mond(lastReady)}</b>. `
      : n === 1
        ? 'Your 1 asset is bought. '
        : `All ${n} assets are bought. `;
    const drv = pl
        .assetsAt(pl.planM)
        .filter((x) => !ownSn.some((o) => o.id === x.id))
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
    const bar = `<div class="bar"><i class="${sn.cltv > g.cap ? 'over' : ''}" style="width:${Math.min(100, (sn.cltv / g.cap) * 100)}%"></i></div><div class="cap"><span data-k="cltv">Debt ${r(sn.cltv)}% of value</span><span>cap ${g.cap}%</span></div>`;
    const nwNow = E.todayTotals(
      S,
      pl,
      ownedAll.map((h) => h.id),
    ).nw; /* net worth NOW: bought assets + savings (one engine function, same as the Real page) */
    const plSn = pl.snap.filter((x) => x.type !== 'cash'),
      isOwnSn = (x) => S.houses.some((h) => h.id === x.id && h.status === 'owned'),
      bCf = plSn.filter(isOwnSn).reduce((a, x) => a + x.cf, 0),
      bN = plSn.filter(isOwnSn).length;
    return (
      head +
      `
    <div class="pg"><aside class="side">
    <section class="card hero" data-testid="summary"><p class="plantarget" data-testid="plan-target"><b data-testid="unit-label">${isToday() ? '2026*' : 'Future dollars'}</b>${infoBtn('units')}${isToday() ? '' : '<span class="note" data-testid="unit-foot"> each figure in the dollars of its own year</span>'}</p>
      <div class="kg herokg">
      ${kpi('kpi-networth', 'Net worth', $f(nwNow), `${n - nPl} bought${nPl ? ' · ' + nPl + ' planned' : ''}`, '', 0, `${$f(snAlt.nw)} at year ${yrs}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(sn.nw))}
      ${kpi('kpi-cashflow', 'Cash flow / mo', $s(td.cf), td.cf < -0.5 ? 'Negative income' : 'Positive total income', td.cf < -0.5 ? 'bad' : '', 1, '')}</div>
      ${fin ? `<div class="vrow big ${affS}" data-go="finances" data-testid="afford-line" role="link"><span class="vq"><b>Can I afford this?</b><span class="note">${esc(affS !== fin.status ? 'Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : fin.headline.replace(/^(Yes|Tight|Not yet)\.\s*/, ''))}</span></span><span class="vgo"><span class="vchip ${affS}" data-testid="afford-chip" data-lvl="${affS === 'yes' ? 'ok' : affS === 'tight' ? 'warn' : 'bad'}">${VL[affS]}</span> ›</span></div>` : ''}
      ${(() => {
        CDEF.afford = true;
        const ao = !(UI.coll.afford === undefined ? CDEF.afford : UI.coll.afford);
        return `<button type="button" class="chip link chkbtn" data-coll="afford" aria-expanded="${ao}" data-testid="afford-details">Details ${ao ? '▾' : '▸'}</button><div class="fold" data-testid="afford-body"${ao ? '' : ' hidden'}><p class="plan-line${extraCash > 0.5 ? ' warn' : ''}" data-testid="plan-headline">${headline}</p></div>`;
      })()}</section>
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
      ${kpi('kpi-monthly', 'Total monthly payments', $f(td.payment), td.cf < -0.5 ? 'Negative income' : 'Positive total income', '', 0, '')}
      ${kpi('kpi-dscr', 'DSCR', td.dscr !== null ? r(td.dscr, 2) : '—', td.cf < -0.5 ? 'Negative income' : 'Positive total income', td.dscr !== null && td.dscr < 1 ? 'bad' : '', 1)}</div>
      ${(() => {
        const pp = S.p || {},
          inf = +pp.inflation || 0,
          open = !!UI.coll.tgt,
          snT = isToday() ? sn : snAlt,
          snF = isToday() ? snAlt : sn;
        return `<div class="tgt" data-testid="target-years"><button type="button" class="linkbtn leftbtn tgtb" data-coll="tgt" aria-expanded="${open}" data-testid="target-toggle">By year ${yrs}: ${$f(snAlt.nw)} ${isToday() ? 'in future' : "in today's"} <span class="nw">dollars ${open ? '▾' : '▸'}</span></button>${open ? `<div class="tgtf">${field('Years to reach this net worth', 'g.planYears', g.planYears, { info: 'projection' })}${S.p ? field('Cost increase / year', 'p.inflation', r(pp.inflation, 2), { suf: '%', info: 'inflation' }) : ''}</div><p class="note" data-testid="real-nw">${$f(snF.nw)} in ${yrs} year${+yrs === 1 ? '' : 's'} buys what ${$f(snT.nw)} buys today, at ${r(inf, 1)}% cost increase a year. Planned prices are today's; nothing is inflated. Change the years to move the target date.</p>` : ''}</div>`;
      })()}
    <section class="card plain" id="ledger" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Portfolio total</span><div class="pay">${$f(td.payment)}/mo payments<br><span data-testid="total-extra" data-k="tot">${$f(totNow)}/mo extra now${totLater > 0.5 ? ' · +' + $f(totLater) + ' later' : ''}</span></div></span><span class="cfl ${td.cf < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(td.cf)}/mo</b><small>${td.cf < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
    </div></section>${soldSecP}</aside>
    <div class="mainc">
    <div class="listh"><h2>The buy order</h2></div>
    ${plannedSecs}
    <section class="card" data-testid="plan-card"><b>Portfolio breakdown</b> <span class="note">${nPl} asset${nPl === 1 ? '' : 's'} · ${noStart ? 'no purchase can be funded' : 'last purchase ' + mond(pl.lastBuy)}${infoBtn('planpace')}</span>
      ${bar}<p class="note" data-testid="bd-unit">${isToday() ? '2026*' : 'Future dollars'}: value and equity at the end of the plan (${dtm(pl.planM)}); cash flow today. Planned prices are today's prices; nothing is inflated.</p>${breakdown}
      ${homeWarn}${sn.cash > 0.5 ? `<p class="note" data-testid="cash-note">Trust cash = cash the trust holds: what is kept after selling costs and the loan payoff, and pooled cash flow not yet spent${infoBtn('cashfromselling')}. It counts in net worth.</p>` : ''}${drivers}
      <div class="seg" role="tablist"><button data-tab="timeline" class="${tab === 'timeline' && UI.open ? 'on' : ''}" data-testid="timeline-toggle">Timeline</button><button data-tab="nw" class="${tab === 'nw' && UI.open ? 'on' : ''}" data-testid="networth-toggle">Net worth</button><button data-tab="hide" class="${!UI.open ? 'on' : ''}">Hide</button></div>
      ${UI.open ? (tab === 'nw' ? nwChart(pl) : timeline(pl)) : ''}</section>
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
    <section class="card" data-testid="order-intro"><p class="note" style="margin:0">The first asset is bought first, paid for by the trust from everything above it. Drag a row, use the arrows or type a number. Assets you already own are not in this list.</p></section>
    ${n > 1 ? '<p class="note hold ordhint" data-testid="order-hint">On a phone or tablet, press and hold a row before dragging.</p>' : ''}
    ${n ? `<section class="card ordlist" data-testid="order-list">${rows}</section>` : '<section class="card"><p class="note" style="margin:0" data-testid="order-empty">Nothing is planned yet.</p></section>'}`;
  }

  /* ---------- Saved page: portfolios kept on this device ---------- */
  const savedMemo = new Map();
  const statsOf = (rec) => {
    const k = rec.id + ':' + rec.ts + ':' + UI.unit;
    let m = savedMemo.get(k);
    if (!m) {
      try {
        const st = E.normalize(JSON.parse(JSON.stringify(rec.state)));
        if (!st.p) st.p = E.samplePersonal();
        st.p = E.normalizePersonal(st.p);
        const p = E.plan(st),
          q = E.realPlan(st, p),
          pf = UI.unit === 'future' ? p : q,
          pa = UI.unit === 'future' ? q : p;
        m = {
          n: st.houses.length,
          nw: pf.horizon.nw,
          cf: pf.horizon.cf,
          nwA: pa.horizon.nw,
          cfA: pa.horizon.cf,
          yrs: Math.round(p.planM / 12),
        };
        savedMemo.set(k, m);
      } catch (e) {
        m = null;
      }
    }
    return m;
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
        d = new Date(rec.ts);
      return `<section class="card scard" data-testid="saved-card" data-sid="${id}">
        ${ask === 'ren:' + id ? `<label class="f"><span class="lb">Name</span><span class="iw"><input type="text" data-renamed-name autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" data-testid="rename-input" maxlength="60" aria-label="New name" value="${esc(renameName)}"></span></label><button class="btn" data-ren-yes="${id}" data-testid="rename-confirm">Save name</button><button class="btn plain" data-ask-cancel>Cancel</button>` : `<b class="sname" data-testid="saved-name">${esc(rec.name)}</b>`}
        <div class="smeta" data-testid="saved-date">Saved ${isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
        ${m ? `<div class="sstat"><span data-testid="saved-assets"><b>${m.n}</b> asset${m.n === 1 ? '' : 's'}</span><span data-testid="saved-nw">Net worth <b>${$f(m.nw)}</b></span><span data-testid="saved-cf">Cash flow <b>${$s(m.cf)}/mo</b></span></div><div class="smeta" data-testid="saved-alt">${$f(m.nwA)} and ${$s(m.cfA)}/mo ${altLbl()}</div><div class="smeta" data-testid="saved-scope">whole portfolio (planned and bought) · numbers at year ${m.yrs}, in ${UNIT()}</div>` : '<p class="note">This saved portfolio could not be read.</p>'}
        ${ask === 'load:' + id ? confirmBox('Replace your working portfolio with “' + esc(rec.name) + '”? Tap Undo afterwards to get your current one back.', 'data-load-yes="' + id + '" data-testid="load-confirm"', 'Yes, open it') : ask === 'sdel:' + id ? confirmBox('Delete “' + esc(rec.name) + '”? This cannot be undone.', 'data-sdel-yes="' + id + '" data-testid="delete-confirm"', 'Yes, delete') : `<div class="sact"><button class="btn" data-load="${id}" data-testid="saved-open">Open</button><button class="pbtn" data-rename="${id}" data-testid="saved-rename">Rename</button><button class="pbtn" data-sdup="${id}" data-testid="saved-duplicate">Duplicate</button><button class="pbtn" data-sdel="${id}" data-testid="saved-delete">Delete</button></div>`}</section>`;
    }).join('');
    return `<div class="sec">Saved portfolios${infoBtn('saved')}</div><section class="card" data-testid="save-card"><p class="note" style="margin:4px 0 8px" data-testid="save-now">Working portfolio now (whole portfolio, planned and bought): ${S.houses.length} asset${S.houses.length === 1 ? '' : 's'} · net worth ${$f(th.nw)} · cash flow ${$s(th.cf)}/mo in year ${yrs} (${UNIT()}). The Planned and Real pages each show their own part of this.</p>${savedMsg ? `<div class="warnbox okbox" data-testid="saved-msg">${esc(savedMsg)}</div>` : ''}${form}</section>
      ${SAVED.length ? cards : '<p class="note" style="margin:8px 4px" data-testid="saved-empty">Nothing saved yet.</p>'}
      ${SAVED.length ? '<p class="note" style="margin:0 4px">Stays on this device and in your backup. Opening one replaces your portfolio; Undo brings it back.</p>' : ''}<section class="card" data-testid="clear-card"><b class="sn">Planned portfolio</b><p class="note" style="margin:4px 0 8px">${planCount()} planned asset${planCount() === 1 ? '' : 's'} in the working portfolio.</p>${ask === 'clearplan' ? clearBox() : `<button class="btn danger-o" data-clear-ask data-testid="saved-clear-plan">Remove every planned asset</button>`}</section>`; /* the saved list comes before the destructive clear-the-plan card */
  }

  /* ---------- house page ---------- */
  function house(h) {
    const pl = PLAN(S),
      v = pl.V[h.id],
      g = S.g,
      a = E.afford(S, h, pl),
      t = null,
      P = `h.${h.id}.`,
      type = h.type || 'house';
    const Sw = E.without(S, h.id),
      wo = PLAN(Sw),
      p0 = pl.purchase[h.id];
    const nx = nextPlanned(h),
      nxOpen = nx ? pl.purchase[nx.id] : Infinity,
      nxSooner = nx && isFinite(nxOpen) ? nxOpen - monthWith(h, v.X + 100, nx.id) : 0,
      tr = pl.trust[h.id],
      debt = v.debtNow;
    const LB = {
      house: { rent: 'Monthly rent', sec: 'Rent & expenses', growth: 'Appreciation / yr', price: 'Price' },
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
    const capN = v.capNow,
      dscrH =
        v.P > 0
          ? v.noi / v.P
          : NaN; /* cap rate = a year of income after costs (NOI) / value, on every asset type */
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
      ${field('Improvement budget', P + 'capex', grp(h.capex), { pre: '$' })}${field('Months to finish', P + 'capexMonths', h.capexMonths)}${field('New appraised value', P + 'arv', grp(h.arv), { pre: '$', calc: arvAuto && (h.capex > 0 || h.comp > 0) ? 1 : 0 })}${field('Average comp value', P + 'comp', h.comp > 0 ? grp(h.comp) : '', { pre: '$', ph: 'optional', info: 'comp' })}${field('Value gained (vs price + rehab)', P + 'gain', h.arv > 0 ? grp(v.valueGain) : '', { pre: '$', calc: 1 })}<p class="note" data-testid="arv-note" data-auto="${arvAuto && (h.capex > 0 || h.comp > 0) ? 1 : 0}">${h.capex > 0 || h.comp > 0 ? (arvAuto ? 'Auto: the new appraisal is ' + (h.comp > 0 ? 'the middle of ' + (h.capex > 0 ? (h.finCapex ? 'price + rehab + 15%' : 'price + 1.4 × the budget') : 'the price') + ' and the average comp value' : h.finCapex ? 'price + rehab + 15%' : 'price + 1.4 × the budget') + ' = ' + $f(E.autoArv(h)) + ', and it follows the budget. Type your own appraisal to override it.' : 'You set this appraisal, so changing the budget will not change it.') : 'Enter a budget and the appraisal fills in (price + 1.4 × the budget). Or type the new appraisal, or the value you expect to gain.'} No appraisal means the value does not change.${infoBtn('arv')}</p>${(h.capex > 0 || h.comp > 0) && !arvAuto ? `<button class="btn plain" data-arv-auto="${h.id}" data-testid="arv-use-auto">Use auto (${$f(E.autoArv(h))})</button>` : ''}${h.arv > 0 && h.arv < h.price + (h.capex || 0) ? '<p class="note" data-testid="arv-low">⚠ That appraisal is below price + rehab, so the work loses money.</p>' : ''}${field(type === 'business' ? 'Profit increase' : 'Rent increase', P + 'liftIncome', r(h.liftIncome, 1), { suf: '%' })}<p class="note" data-testid="rent-lift" data-before="${Math.round(h.rent)}" data-after="${Math.round(h.rent * (1 + (h.liftIncome || 0) / 100))}">${type === 'business' ? 'Profit' : 'Rent'} ${$f(h.rent)}/mo now → ${$f(h.rent * (1 + (h.liftIncome || 0) / 100))}/mo after the work${h.liftIncome ? '' : ' (no increase set)'}.</p>
      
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
            }<p class="note">Proceeds go to cash and count in net worth. Later purchases use that cash before outside money.</p>`
          : ''
      }
      ${
        h.exit === 'merge'
          ? `${field('Merge in (months)', P + 'exitMonth', h.exitMonth, { date: 1 })}<div class="f"><span class="lb">Merge into</span><select class="loansel" data-merge="${h.id}" aria-label="Merge into"><option value="">Choose…</option>${S.houses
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
    /* the impact box: the whole portfolio (planned + bought = the Planned page plus the Real page), cash flow and payments in today's terms (2026*) like their KPIs, net worth at the plan end. Each line adds up: without it + this asset + the knock-on to the others = with it. */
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
      return `<div class="imp" data-testid="impact-${id}" data-before="${bf}" data-own="${o}" data-other="${ownV === null ? 0 : k}" data-after="${af}"><div class="f"><span class="lb">${lab}</span><span>${fmt(bf)} → <b>${fmt(af)}</b></span></div><p class="note imp-eq" data-testid="impact-${id}-sum" data-short="${esc(short)}">${esc(short.charAt(0).toUpperCase() + short.slice(1))}: ${parts.join(' · ')} = <b>${fmt(af)}</b> with it</p></div>`;
    };
    const impRows = [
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
        'cash gained each month by all assets in the trust',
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
        'cash from your own pocket',
      ],
    ];
    const impactLines = impRows
      .filter((x) => Math.abs(x[3] - x[4]) > 0.5 || (x[5] !== null && Math.abs(x[5]) > 0.5))
      .map((x) => impRow(x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7]));
    const exS = pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM ? pl.exits[h.id] : null;
    const exSold = !!exS;
    const timing =
      h.status === 'planned' && exSold
        ? `${field('Not before (months)', P + 'buyIn', h.buyIn, { date: 1 })}<p class="note" data-testid="sold-timing">${isFinite(p0) ? 'Bought ' + at(p0) + ', then sold ' + at(pl.sellAt[h.id]) + '.' : 'Sold ' + at(pl.sellAt[h.id]) + '.'}</p>`
        : h.status === 'planned'
          ? `${field('Not before (months)', P + 'buyIn', h.buyIn, { date: 1 })}<p class="note" data-testid="buyin-note">${isFinite(p0) ? (tr && tr.pooled ? 'The trust can pay for this ' + at(tr.ready) : 'Nothing comes before it, so it is paid from your savings above your cushion plus your job money, ready ' + at(p0)) + (tr && tr.held ? ', but you asked for no sooner than ' + mond(tr.buyIn) + ', so it waits for that month' : '') + '. Leave 0 to buy as soon as the money is there.' : 'The trust cannot pay for it within 50 years.'}</p>`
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
      dscrNeed = lo && lo.dscr > 0 ? lo.dscr : 0;
    const unitsSec = mf
      ? colSec(
          'units',
          'Units',
          mf.units + ' units · ' + $f(mf.rentUnit) + ' each',
          `<section class="card" data-testid="units-section">
      <div class="f head"><span class="lb">Building or pack${infoBtn('mfpack')}</span></div><div class="seg" role="tablist" data-testid="pack-seg"><button data-pack="0" class="${h.pack ? '' : 'on'}" aria-pressed="${!h.pack}">Building</button><button data-pack="1" class="${h.pack ? 'on' : ''}" aria-pressed="${!!h.pack}">Pack of houses</button></div>
      ${field('Number of units', P + 'units', mf.units)}${field('Rent per unit / mo', P + 'rentUnit', grp(mf.rentUnit), { pre: '$' })}${field('Total rent / mo', P + 'rent', grp(h.rent), { pre: '$', calc: 1 })}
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
        : `${field('Property manager $ / mo', P + 'mgmtAmt', grp(v.mgmtAmt), { pre: '$', calc: 1, ro: 1, info: 'mgmt' })}<p class="note" data-testid="mgmt-note" data-own="${h.mgmtPct != null ? 1 : 0}">${h.mgmtPct != null ? 'Set for this asset only.' : 'Starts at the Assumptions rate (' + r(g.mgmt, 1) + '%); type a number to set it for this asset only.'} It comes out of the rent collected and counts in the cash flow, the plan and the cost breakdown on the main page.</p>`;
    const income =
      type === 'business'
        ? `${field('Total revenue', P + 'revenue', grp(Math.round(E.revOf(h) * 100) / 100), { pre: '$', suf: '/mo', per: 1 })}${field('Profit margin', P + 'margin', r(E.marginOf(h), 2), { suf: '%' })}${field(LB.rent, P + 'profit', grp(h.rent), { pre: '$', calc: 1, ro: 1, info: 'ownerprofit' })}${field('Owner profit / year', P + 'profityr', grp(h.rent * 12), { pre: '$', calc: 1, ro: 1, info: 'ownerprofit' })}<p class="note" data-testid="rev-note">Revenue is what the business takes in each month. You keep the margin of it as owner profit, before this loan. Price ÷ yearly profit is ${r(v.multiple, 1)}×. Type revenue per month or per year, like 1,200,000/yr or 100k/mo.${infoBtn('calc')}</p><p class="note" data-testid="mgmt-note-biz">No property manager: the profit above is already after the people who run it. A manager you pay when you do not run it is set in Finances (${$f(pp0.gmMonthly)}/mo each).</p>`
        : `${multi ? '' : field(LB.rent, P + 'rent', grp(h.rent), { pre: '$' })}${field('Property tax / mo', P + 'tax', grp(h.tax), { pre: '$' })}${field('Insurance / mo', P + 'ins', grp(h.ins), { pre: '$' })}${field(type === 'commercial' ? 'CAM & operating / mo' : 'HOA / mo', P + 'hoa', grp(h.hoa), { pre: '$' })}${type === 'commercial' ? field('Tenants pay costs (NNN)', P + 'nnn', r(h.nnn, 0), { suf: '%' }) + `<p class="note" data-testid="nnn-note">Tenants repay ${r(h.nnn, 0)}% of tax, insurance and CAM (${$f(v.reimb)}/mo) on top of rent. Homes use 0%.</p>` : ''}
      ${multi ? mfCosts : `${field('Property manager (of rent)', P + 'mgmtPct', r(E.mgmtOf(S, h), 2), { suf: '%', info: 'mgmt' })}${mgrAmt}<button class="chip link" data-go="settings">Vacancy ${g.vac}%</button><button class="chip link" data-go="settings">Mgmt ${r(E.mgmtOf(S, h), 2)}%</button><button class="chip link" data-go="settings">Repairs ${g.maint}%/yr</button>`}
      <p class="note">Net operating income ${$f(v.noi)}/mo: rent${v.reimb > 0 ? ' plus tenant repayments' : ''} minus operating costs, before the loan.${infoBtn('noi')}</p>
      <p class="note" data-testid="dep-note">${depNote}</p>`;
    const loanLines = `<div class="loanlines" data-testid="loan-lines"><div class="f"><span class="lb">${type === 'business' ? 'Owner profit' : 'Income after operating costs'}</span><b data-testid="rent-noi" data-k="rent-noi">${$s(v.noi)}</b></div>
      <div class="f"><span class="lb">Loan payment${v.mip > 0 ? ' (P&amp;I + mortgage insurance)' : h.io ? ' (interest only)' : ' (P&amp;I)'}</span><b data-testid="rent-loan" data-k="rent-loan">${v.P + v.mip > 0.5 ? '−' + $f(v.P + v.mip) : 'no loan'}</b></div>
      ${v.X > 0.5 ? `<div class="f"><span class="lb">Extra payment</span><b data-testid="rent-extra" data-k="rent-extra">−${$f(v.X)}</b></div>` : ''}
      <div class="f totl"><span class="lb">Cash flow after the loan</span><b data-testid="rent-cf" data-k="rent-cf" class="${v.cf < 0 ? 'bad' : ''}">${$s(v.cf)}</b></div>
      ${v.X > 0.5 ? `<div class="f"><span class="lb">After the extra payment too</span><b data-testid="rent-cf-x" data-k="rent-cf-x">${$s(v.cf - v.X)}</b></div>` : ''}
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
        return '<p class="note" data-testid="h-auto">Automatic extra payments are switched off in Assumptions.</p>';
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
              "/mo</b>, once the trust's line of credit is paid and nothing is left to buy"
            : 'none in this plan: its cash flow goes to the trust first (line of credit, then the next purchase)';
      const jobTxt =
        j1 > 0.5
          ? '<b>+' + $f(j1) + '/mo</b> now (your pay left after living costs, split equally across the loans)'
          : jf >= 0
            ? 'starts ' +
              at(jf) +
              ', about <b>+' +
              $f(pl.jobAt(h.id, jf)) +
              '/mo</b>, once nothing is left to buy'
            : S.p && S.p.jobs.length
              ? 'nothing yet: your job money goes to the trust for the next purchase first'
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
      <p class="note" data-testid="jobmoney-default" data-v="${Math.round(jmDef.amount)}">${jmSet ? 'You set ' + $f(h.jobPay) + ' a month' : "Default, the plan's own split: " + (jmDef.from >= 0 ? 'about <b>' + $f(jmDef.amount) + '/mo</b> from ' + at(jmDef.from) : 'none yet, your job money goes to the trust for the next purchase first')}${jmSet ? '. The plan would give about ' + $f(jmDef.amount) + '/mo' + (jmDef.from >= 0 ? ' from ' + at(jmDef.from) : '') + '.' : '.'}</p>
      ${jmSet ? '<button type="button" class="chip link" data-jobreset="' + h.id + '" data-testid="jobmoney-reset">Use the plan\'s split</button>' : ''}
      ${jmAll.over ? `<div class="warnbox" role="status" data-testid="jobmoney-warn">The job money you set for your homes adds up to ${$f(jmAll.assigned)} a month, more than the ${$f(jmAll.surplus0)} your job leaves after living costs. Nothing is cut silently: the part that cannot be paid is shown as a shortfall on Finances.</div>` : ''}</section>`,
            true,
          );
    const statusCard =
      h.status === 'owned'
        ? `<section class="card" data-testid="payoff-card"><div class="f" data-testid="bought-on"><span class="lb">Bought on${infoBtn('boughton')}</span><span class="iw"><input type="date" data-bought="${h.id}" value="${h.boughtOn || ''}" max="${isoToday()}" aria-label="Bought on" data-testid="bought-on-input"></span></div><div class="f"><span class="lb">Loan still due</span><b data-testid="h-loan-due" data-k="h-loan-due">${$f(v.B0)}</b></div>
        <div class="f"><span class="lb">Line of credit you can take against it</span><b data-testid="h-line" data-k="h-line">${$f(v.head0)}</b></div>
        <div class="f"><span class="lb">Paid off in</span><b data-testid="h-payoff" data-k="h-payoff" data-months="${isFinite(life) ? life : ''}">${v.B0 <= 0.5 ? 'no loan' : isFinite(life) ? ym(life) : 'not within the plan'}</b></div>
        <p class="note">Line of credit = ${v.cap}% of its value today (${$f(v.valueNow)})${S.g.haircut ? ' less the ' + S.g.haircut + '% appraisal cut' : ''}, minus the loan and other liens.${v.B0 > 0.5 ? ' The payoff time counts your extra payment and the automatic extra payments below.' : ''}</p>${splitLines}</section>`
        : exSold
          ? '' /* sold in this plan: whether the plan can buy it is no longer the question */
          : (() => {
              const vd = verdictFor(pl, h);
              return `<section class="card" data-testid="plan-card-asset"><div class="f"><span class="lb">Can the plan buy it?</span><span class="vchip ${vd.cls}" data-testid="plan-verdict">${vd.word}</span></div><p class="note" data-testid="plan-math">${mathFor(pl, h)}${vd.why ? ' · ' + esc(vd.why) : ''}</p>${jobSavedRow(pl, h)}${splitLines}</section>`;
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
      <div class="f totl"><span class="lb">Cash profit after tax${infoBtn('cashprofit')}</span><b class="sold-profit${exS.profit < 0 ? ' neg' : ''}" data-testid="sale-cash-profit">${$s(sF)}</b></div><p class="note">Cash profit = net proceeds before tax (price − selling costs − the loan and liens paid off), minus the tax on the sale, minus the cash you put in (down payment, closing costs and improvements paid in cash).</p></section>`;
        })()
      : '';
    const NUMB = E.numbering(S, pl);
    return `<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2><input class="t" data-p="${P}addr" type="text" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" value="${esc(h.addr)}" aria-label="Name or address"></h2><span class="tag" style="margin:0" data-testid="asset-buy-no" data-no="${NUMB.num[h.id]}" data-nview="${NUMB.view[h.id]}" aria-label="${NUMB.view[h.id] === 'owned' ? 'Bought' : 'Planned'} asset number ${NUMB.num[h.id]}">#${NUMB.num[h.id]} ${NUMB.view[h.id] === 'owned' ? 'bought' : 'planned'} · ${TL[type]}${multi ? ' · ' + (h.pack ? 'pack of ' + mf.units : mf.units + ' units') : ''}</span></div>${String(h.addr).length > 19 ? `<p class="fulladdr" data-testid="full-addr">${esc(h.addr)}</p>` : ''}
    ${saleCard}
    ${homeLoses}
    ${h.fresh && type === 'house' && !multi ? `<section class="card"><b>Have a Zillow listing?</b><p class="note">Fill in price, rent, taxes and insurance from a file.</p><button class="btn plain" data-go="import/${h.id}" data-testid="import-listing">Import from listing file</button></section>` : ''}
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
    )}${kpi('h-cf', exS ? 'Cash flow while held' : 'Cash flow now', $s(v.cf), v.X > 0.5 ? `${$s(v.cf - v.X)} after extra` : '', v.cf < 0 ? 'bad' : '')}
      ${kpi('h-dscr', exS ? 'DSCR while held' : 'DSCR now', r(dscrH, 2), isFinite(dscrH) ? (dscrH >= 1.2 ? 'income covers the loan' : dscrH >= 1 ? 'thin cushion' : 'below 1.0') : 'no loan payment', isFinite(dscrH) && dscrH < 1 ? 'bad' : '', 1)}${kpi('h-cap', exS ? 'Cap rate while held' : 'Cap rate now', isFinite(capN) ? r(capN, 1) + '%' : '—', capChip(h, capN) + (type === 'business' ? 'yearly owner profit ÷ value' : 'yearly income after costs ÷ value'), capN < 0 ? 'bad' : '', 1)}</div>
      ${h.capex > 0 ? `<p class="note" data-testid="reno-note">Renovation ${$f(h.capex)}${h.finCapex ? ' (financed in the loan)' : ', paid in cash'}, done ${h.capexMonths} month${h.capexMonths === 1 ? '' : 's'} after it is bought${h.arv > 0 ? ': new appraisal ' + $f(h.arv) : ''}${h.liftIncome ? ', rent +' + r(h.liftIncome, 1) + '%' : ''}.</p>` : ''}
      <p class="note share" data-testid="asset-share">${(() => {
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
        return (
          'Price ' +
          $c(h.price).replace(/\.0M$/, 'M') +
          '. Portfolio row: ' +
          (sp.payment > 0.5 ? $f(sp.payment) + '/mo' : 'no loan') +
          '.'
        );
      })()}</p>
      <div class="f" style="border-top:0;min-height:36px"><span class="lb">Plan for this asset${infoBtn('exit')}</span></div><div class="seg" style="margin-top:0" role="tablist"><button data-exit="hold" class="${h.exit === 'hold' ? 'on' : ''}">Hold</button><button data-exit="sell" class="${h.exit === 'sell' ? 'on' : ''}" data-testid="exit-sell">Sell</button><button data-exit="merge" class="${h.exit === 'merge' ? 'on' : ''}">Merge</button></div>
      ${exS ? `<div class="f" style="border-top:0;min-height:30px" data-testid="sold-status"><span class="lb">Status</span><b>Sold in ${mond(pl.sellAt[h.id])}</b></div><div class="f" style="border-top:0;min-height:30px"><span class="lb">Until the sale it is</span></div>` : `<div class="f" style="border-top:0;min-height:30px"><span class="lb">Status</span></div>`}<div class="seg" style="margin-top:0"><button class="${h.status === 'owned' ? 'on' : ''}" data-status="owned">Owned</button><button class="${h.status === 'planned' ? 'on' : ''}" data-status="planned">Planned</button></div>${h.status === 'planned' ? field('Buy position', P + 'pos', NUMB.num[h.id], { info: 'buypos' }) : ''}${timing}</section>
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
      `<section class="card">${loanSel}${lo || h.io ? `<p class="note">${lo ? esc(lo.note) + ' ' : ''}${h.io ? 'Interest-only: extra payments reduce the balance. At maturity the balance is refinanced (see below).' : ''}</p>` : '<p class="note">Custom terms. Pick a loan option to auto-fill them.</p>'}${multi && lo && lo.info ? `<p class="note" data-testid="loan-info-only">Info only. Modelled as ${esc(lo.modelledAs)}. See the (i) for what is left out.${infoBtn(GL.LOAN[lo.id])}</p>` : ''}${multi && lo && lo.multi && !E.mfFit(lo, mf.units, !!h.pack).ok ? `<div class="warnbox" data-testid="loan-nofit">⚠ ${esc(lo.name)} is not for ${mf.units} units: ${esc(lo.only.charAt(0).toLowerCase() + lo.only.slice(1))}. Pick another loan option.</div>` : ''}${multi && dscrNeed > 0 && v.P > 0 ? `<p class="note" data-testid="mf-dscr">Lenders usually want a DSCR of ${r(dscrNeed, 2)} or more for this loan. Yours is <b class="${dscrH >= dscrNeed ? '' : 'warn'}">${r(dscrH, 2)}</b>${dscrH >= dscrNeed ? '' : ': too low, so a lender may ask for a bigger down payment'}.${infoBtn('dscr')}</p>` : ''}${h.ownerOcc ? '<span class="chip warnchip" data-testid="owner-occ">You must live here (owner-occupied)</span>' + infoBtn('ownerocc') : ''}${h.loanId === 'k203' && h.capex > 75000 ? '<p class="note" data-testid="k203-cap">⚠ Over the $75,000 Limited 203(k) cap. This rehab needs a Standard 203(k) with a HUD consultant.</p>' : ''}
      ${field('Interest rate', P + 'rate', r(h.rate, 3), { suf: '%' })}${field('Term (years)', P + 'termY', r(h.term / 12, 2))}${field('Closing costs', P + 'closingPct', r(h.closingPct == null ? g.closing : h.closingPct, 2), { suf: '%', calc: clSrc.k === 'auto' ? 1 : 0 })}<p class="note" data-testid="closing-note" data-src="${clSrc.k}">${clSrc.k === 'loan' ? 'From the loan: ' + r(h.closingPct, 2) + '% (' + clSrc.name + ')' : clSrc.k === 'auto' ? 'Portfolio setting: ' + r(g.closing, 2) + '%' : 'You set this: ' + r(h.closingPct, 2) + '%'}${clSrc.k === 'own' ? '. Assumptions does not change it.' : '.'}</p>${clSrc.reset ? `<button class="btn plain" data-closing-auto="${h.id}" data-testid="closing-reset">Reset to auto</button>` : ''}${field('Extra / month', P + 'extra', grp(v.X), { pre: '$' })}${extraBreak}${field('Paid off in (months)', P + 'payoff', isFinite(v.payoff) ? v.payoff : '', { calc: 1 })}${field('Other liens', P + 'liens', grp(h.liens), { pre: '$' })}
      ${field('Loan comes due in (months)', P + 'mat', E.matOf(h) || '', { ph: 'never', info: 'refi' })}${E.matOf(h) > 0 ? field('Refinance rate', P + 'refiRate', h.refiRate == null ? '' : r(h.refiRate, 2), { suf: '%', ph: 'auto ' + r(g.refiRate, 2), info: 'refi' }) + field('Refinance term (years)', P + 'refiTermY', h.refiTerm == null ? '' : r(h.refiTerm / 12, 1), { ph: 'auto ' + r(g.refiTerm / 12, 1), info: 'refi' }) : ''}
      ${v.refi ? `<p class="note" data-testid="refi-note">Comes due in ${v.refi.month} month${v.refi.month === 1 ? '' : 's'} with ${$f(v.refi.balance)} left. That balance is refinanced at ${r(v.refi.rate, 2)}% over ${r(v.refi.termMonths / 12, 1)} year${r(v.refi.termMonths / 12, 1) === '1' ? '' : 's'}, so the payment becomes ${$f(v.refi.payment)}/mo (DSCR then ${r(v.noi / Math.max(1, v.refi.payment + v.mip), 2)}). Cash flow now is shown before this change.</p>` : ''}
      <p class="note">${isFinite(v.payoff) ? `Paid off in ${mo(v.payoff)} with your scheduled payment and extra` : h.io ? 'Not paid off until you refinance or sell' : 'Payment does not cover interest'}${v.L > 0 && isFinite(life) && Math.abs(life - v.payoff) > 0.5 ? `; ${ym(life)} with the automatic extra from its own profit and your job` : ''}. ${v.mip > 0 ? 'Includes ' + $f(v.mip) + '/mo mortgage insurance' + infoBtn('mip') + '. ' : ''}${h.io ? 'Interest-only' + infoBtn('interestonly') + '. ' : ''}Debt now: ${$f(debt)} (${r((debt / (v.valueNow || h.price)) * 100)}% of today's value).${tr && tr.pooled && tr.draw > 0.5 && h.status !== 'owned' ? ' Its down payment includes ' + $f(tr.draw) + " drawn on the trust's line of credit; that counts in the portfolio debt, not in this loan." : ''}</p></section>`,
      true,
    )}
    ${colSec('rent', LB.sec, (type === 'business' ? 'profit ' + $f(h.rent) : 'rent ' + $f(h.rent)) + ' · loan ' + (v.P + v.mip > 0.5 ? '−' + $f(v.P + v.mip) : 'none'), `<section class="card">${income}${loanLines}</section>`, true)}
    ${jobSec}
    ${guideSec}
    ${colSec(
      'loc',
      'Funded by the trust',
      h.status === 'owned'
        ? 'in the trust today'
        : isFinite(p0)
          ? verdictFor(pl, h).word +
            ' · ' +
            (tr && tr.pooled ? 'by ' + mond(tr.ready) : 'savings + job money ' + mond(p0))
          : 'not possible',
      `<section class="card" data-testid="trust-section">${
        h.status === 'owned'
          ? `<p class="note" data-testid="trust-owned">Owned today, so it is already in the trust. Its borrowing room (${$f(v.head0)} now: ${v.cap}% of its ${$f(v.valueNow)} value less its loan and liens) and its cash flow (${$s(v.cf)}/mo) count toward paying for every planned asset below it in the list. Its cash flow first pays the trust's line of credit, then builds cash for the next purchase; once nothing is left to buy it goes to its own loan.</p>${nx ? `<p class="note" data-testid="trust-next">Next asset the trust funds: ${esc(nx.addr)}, ${isFinite(nxOpen) ? (nxOpen <= 0 ? 'now' : at(nxOpen)) : 'not reachable'}.</p>` : ''}${nxSooner > 0 ? `<span class="chip">+$100/mo extra → ${nxSooner} mo sooner</span>` : ''}`
          : `${field('Cash needed', P + 'need', grp(E.needFor(S, h)), { pre: '$', calc: 1, ro: 1 })}<div class="f"><span class="lb">Trust can pay at${infoBtn('nextdp')}</span><b data-testid="trust-months">${isFinite(p0) ? mond(tr && isFinite(tr.ready) ? tr.ready : p0) : 'never'}</b></div>${tr && tr.held ? `<div class="f"><span class="lb">Held until your date</span><b data-testid="trust-held">${mond(tr.buyIn)}</b></div>` : ''}
      ${
        tr && tr.pooled
          ? `<p class="note" data-testid="trust-pool">Paid for by the trust: the pool of the ${tr.n} asset${tr.n === 1 ? '' : 's'} before it (everything you own today and the planned assets above it), at ${mond(tr.ready)}.</p>
      <div class="f"><span class="lb">How the pool is worked out${infoBtn('trustmath')}</span></div>
      <div class="f"><span class="lb">Borrowing room</span><b data-testid="pool-room">${$f(tr.room)}</b></div>
      <div class="f"><span class="lb">Cash the trust holds</span><b data-testid="pool-cash">${$f(tr.heldCash)}</b></div>
      <div class="f"><span class="lb">Pool total (needs ${$f(tr.need)})</span><b data-testid="pool-total">${$f(tr.have)}</b></div>
      <div class="f"><span class="lb">Cash flow reinvested / month</span><b data-testid="pool-cf">${$f(tr.cf)}</b></div>
      <p class="note" data-testid="loc-split">Where the down payment comes from: ${$f(tr.cash)} of cash the trust already holds (reinvested cash flow and sale proceeds) and ${$f(tr.draw)} drawn on the trust's line of credit at ${r(g.hrate, 2)}%.${S.p ? ' Your job money left after living costs joins the pool the same way.' : ''}</p>
      <div class="sfh">Borrowing rules (the same boxes as Assumptions, they apply to every asset)</div>
      ${field('Line of credit rate', 'g.hrate', g.hrate, { suf: '%' })}${field('Max loan vs value', 'g.cap', g.cap, { suf: '%' })}${field('Max loan vs value (business)', 'g.capBiz', g.capBiz, { suf: '%' })}${field('Appraisal cut', 'g.haircut', g.haircut, { suf: '%' })}`
          : isFinite(p0)
            ? `<p class="note" data-testid="trust-pool">Nothing is above it in the list, so there is no pool to borrow against. Your cushion keeps ${S.p && tr ? $f(tr.rsv) : 'some'} of your savings (it grows with inflation); everything above that, plus the job money saved up since, pays for it.</p>`
            : `<p class="note" data-testid="trust-pool">⚠ The pool of the assets before it cannot pay for this within 50 years${tr && tr.best ? ' (the closest it gets is ' + $f(tr.best.avail) + ' of the ' + $f(tr.need) + ' needed, ' + at(tr.best.month) + ')' : ''}, so it is not bought in this plan. Move it lower in the list, lower its down payment, or let the earlier assets grow.</p>`
      }
      ${a.cls === 'warn' || a.cls === 'bad' ? `<span class="chip warnchip">Debt-to-income ${a.cls === 'bad' ? 'over' : 'near'} your limit when ${esc(h.addr)} closes</span>` : ''}${nxSooner > 0 ? `<span class="chip">+$100/mo extra → ${esc(nx.addr)} ${nxSooner} mo sooner</span>` : ''}`
      }</section>`,
      false,
    )}
    ${exitSec}
    ${colSec('impact', 'Impact on your plan' + infoBtn('impact'), impactLines.length ? impactLines.length + ' changes to this plan' : 'no change', `<section class="card" data-testid="impact">${impactLines.length ? impactLines.join('') : '<p class="note" style="margin:0">Adding or removing this does not change the numbers below.</p>'}</section>`, true)}
    ${ask === 'del:' + h.id ? confirmBox('Remove ' + esc(h.addr) + '? The trust re-works the funding of every asset after it.', 'data-del-yes="' + h.id + '"', 'Yes, remove') : `<button class="btn plain" data-dup="${h.id}" data-testid="h-duplicate">Duplicate this ${TL[type].toLowerCase()}</button><button class="btn ghost" data-del="${h.id}" data-testid="h-delete">Remove</button>`}`;
  }

  /* ---------- finances page: your jobs, cash and expenses, and whether the plan is affordable ---------- */
  function finChart(f) {
    const T = f.T,
      tot = f.series.total.slice(0, T + 1),
      rsv = f.series.reserve.slice(0, T + 1);
    const W = 340,
      Hh = 170,
      pad = 10,
      min = Math.min(0, ...tot, ...rsv),
      max = Math.max(1, ...tot, ...rsv);
    const x = (t) => pad + (t / T) * (W - 2 * pad),
      y = (v) => Hh - 24 - ((v - min) / (max - min || 1)) * (Hh - 44);
    const path = (arr) => {
      let d = '';
      const st = Math.max(1, Math.ceil(T / 160));
      for (let t = 0; t <= T; t += st) d += (d ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(arr[t]).toFixed(1);
      return d + 'L' + x(T).toFixed(1) + ' ' + y(arr[T]).toFixed(1);
    };
    const ys = T <= 60 ? 1 : T <= 120 ? 2 : 5;
    let ticks = '';
    for (let yr = 0; yr * 12 <= T; yr += ys)
      ticks += `<text x="${x(yr * 12)}" y="${Hh - 8}" text-anchor="${yr === 0 ? 'start' : 'middle'}">${yr ? yr + 'y' : 'Now'}</text>`;
    const mm0 =
      f.kpis.minLiquidMonth <= T
        ? `<circle class="lowpt" cx="${x(f.kpis.minLiquidMonth)}" cy="${y(tot[f.kpis.minLiquidMonth])}" r="5"><title>Lowest cash: ${mond(f.kpis.minLiquidMonth)}</title></circle>`
        : '';
    return `<div class="chartwrap"><svg class="nw" data-testid="cash-chart" viewBox="0 0 ${W} ${Hh}" data-w="${W}" data-h="${Hh}" data-pad="${pad}" data-t="${T}" data-min="${min}" data-max="${max}" data-nw="${tot.map((v) => Math.round(v)).join(',')}" data-ev="" role="img" aria-label="Your cash over time. Lowest point ${$f(f.kpis.minLiquid)} ${f.kpis.minLiquidMonth <= 0 ? 'today' : 'in ' + mond(f.kpis.minLiquidMonth)}. Hover or drag to read values.">
      <line class="ax" x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}"/><path class="rs" d="${path(rsv)}"/><path class="ln" d="${path(tot)}"/>${mm0}${ticks}
      <text x="${pad}" y="12">${$f(max)}</text>${min < 0 ? `<text x="${pad}" y="${y(min) - 4}">${$f(min)}</text>` : ''}
      <line class="xh" id="nwx" y1="14" y2="${Hh - 24}" x1="0" x2="0" visibility="hidden"/><circle class="hv" id="nwd" r="5.5" cx="0" cy="0" visibility="hidden"/><rect class="hit" x="0" y="0" width="${W}" height="${Hh}"/></svg>
      <div class="tip" id="nwtip" hidden></div></div><p class="note">Solid line: your cash. Dashed line: the reserve you want to keep.</p>`;
  }
  function finances() {
    if (!S.p) S.p = E.samplePersonal();
    const real = UI.finView === 'real',
      SF = real ? E.realOnly(S) : S; /* the Real view runs the plan and finance on a copy with only the owned assets; S is never changed */
    const topbar = '<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Finances</h2></div>',
      finToggle = `<div class="seg" role="radiogroup" aria-label="Finances view" data-testid="fin-view">${[
        ['plan', 'Planned'],
        ['real', 'Real'],
      ]
        .map(
          ([k, l]) =>
            `<button type="button" role="radio" data-finview="${k}" class="${real === (k === 'real') ? 'on' : ''}" aria-checked="${real === (k === 'real')}" data-testid="finview-${k}">${l}</button>`,
        )
        .join('')}</div><p class="note" data-testid="fin-view-note">${real ? 'Only what you own, no planned buys.' : 'What you own plus every planned buy.'}</p>`;
    if (real && !SF.houses.length)
      return `${topbar}${finToggle}<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">This page shows what you have really bought: the loan still due, the line of credit it opens and when each loan is paid off. Add something you already own to see it here. Your plan on the Planned page does not need anything bought.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`;
    const pl = PLAN(SF),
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
      ${field('Ends in (months)', `j.${j.id}.end`, j.end === null ? '' : j.end, { ph: 'never', date: 1 })}
      <p class="note" data-testid="job-take">About ${$f(take)}/mo take-home${hourly ? ' (' + $f(j.gross) + '/yr before tax)' : ''}. Tax ${j.tax === null ? 'estimated at ' + r(tp, 1) + '%' : 'set to ' + r(j.tax, 1) + '%'}.</p>
      <button class="chip link morebtn" data-coll="jmo:${j.id}" aria-expanded="${more}">${more ? 'Fewer details ▾' : 'More details (optional) ▸'}</button>
      ${more ? `${hourly ? field('Weeks worked / year', `j.${j.id}.weeks`, r(j.weeks, 0)) : ''}${field('Yearly raise', `j.${j.id}.raise`, r(j.raise, 1), { suf: '%' })}${field('Tax rate (blank = estimate)', `j.${j.id}.tax`, j.tax === null ? '' : r(j.tax, 1), { suf: '%', ph: 'auto ' + r(tp, 1) })}${field('Starts in (months)', `j.${j.id}.start`, j.start, { date: 1 })}` : ''}
      ${ask === 'dp:job:' + j.id ? confirmBox('Remove ' + esc(j.name) + '?', 'data-dp-yes="job:' + j.id + '"', 'Yes, remove') : `<button class="rm" data-dp="job:${j.id}" aria-label="Remove ${esc(j.name)}">Remove job</button>`}</section>`;
      })
      .join('');
    const row = (label, v, cls, bold) =>
      `<tr class="${bold ? 'tot' : ''}"><td>${label}</td><td class="${cls || ''}">${bold ? '<b>' + $s(v) + '</b>' : $s(v)}</td></tr>`;
    const picture = `<table class="cmp" data-testid="monthly-picture"><tbody>
      ${row('Your take-home pay', k.takeHome)}${row('Portfolio cash flow', k.portfolioAfterTax, k.portfolioAfterTax < 0 ? 'bad' : '')}${row('Managers (not you)', -k.managerCost0)}${row('Extra payments', -k.extra)}${row('Living costs', -k.living)}${row('Other debts', -k.debts)}${row('Left over each month', k.net0, k.net0 < 0 ? 'bad' : '', true)}</tbody></table>`;
    /* where your job money goes: pay minus living costs, other debts and your extra payments is the job surplus; it is split across the assets (the trust while something is waiting, then the loans equally) and never takes your cash below the cushion */
    const jobNote = (() => {
      if (!p.jobs.length || !(R.income[0] > 0))
        return '<p class="note" data-testid="job-split">You have no job income right now, so no job money is split between your assets.</p>';
      const js = k.jobSurplus0,
        waiting = SF.houses.some((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id])),
        nLoans = SF.houses.filter((h) => h.status === 'owned' && pl.balAt(h.id, 0) > 0.005).length,
        nPool = pl.poolAt(0).n;
      if (g.autoPay === false)
        return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, ${$f(js)}/mo is left after living costs. Automatic payments are switched off in Assumptions, so it stays in your cash.</p>`;
      const tail = ' Your cash never drops below the cushion because of it.',
        cush = k.reserveTarget0,
        cash0 = +p.cash || 0;
      const body =
        js <= 0.5
          ? 'Nothing is left after living costs, other debts and your extra payments, so nothing is split.'
          : cash0 < cush - 0.5
            ? `Your cash (${$f(cash0)}) is below your ${p.emergencyMonths}-month cushion (${$f(cush)}), so the job money first rebuilds the cushion` +
              (k.jobSplit0 > 0.5
                ? ` and only ${$f(k.jobSplit0)}/mo is split now.`
                : ', so nothing is split yet.')
            : k.jobSplit0 < js - 0.5 && (waiting || !real)
              ? 'It stays in your cash for now: it builds up toward the first purchase, which is paid from your savings above the cushion plus this money. It is split across the trust and the loans once nothing is waiting on it.' +
                tail
              : waiting
                ? `It is split across ${nPool} asset${nPool === 1 ? '' : 's'} (the trust's pool): first it pays down the trust's line of credit, then it builds cash for the next planned purchase. After the last purchase it is split equally across the loans of ${nLoans || 'your'} asset${nLoans === 1 ? '' : 's'}.` +
                  tail
                : `It is split equally across ${nLoans} asset${nLoans === 1 ? '' : 's'} with a loan, as extra payments.` +
                  tail;
      return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, <b>${$f(js)}/mo</b> is left after living costs. ${body}</p>`;
    })();
    const taxEff = R.taxable[0] > 0 ? (R.portTax[0] / R.taxable[0]) * 100 : 0;
    const calls = f.calls
      .slice(0, 3)
      .map(
        (c) =>
          `<div class="drv"><span>${cap(mond(c.month))}${c.assets.length ? ' · ' + esc(c.assets.join(', ')) : ''}</span><span><b>${$f(c.amount)}</b></span></div>`,
      )
      .join('');
    /* CO1 hook: the "never bought" note under the chart belongs to the Planned view only; show it when !real */
    return `${topbar}${finToggle}
    <section class="card vcard ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-card"><div class="vrow" style="cursor:default"><span class="vchip ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-chip">${f.feas && f.feas.none ? (real ? 'Owned only' : 'Nothing planned') : VL[vS]}</span><b data-testid="verdict-headline">${esc(f.feas && f.feas.none ? (real ? 'Only what you own is counted here.' : 'Nothing planned yet. Add an asset to see whether you can afford it.') : vS !== f.status ? 'Not yet. Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : f.headline)}</b></div>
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
    <div class="sec">Your month: now and at plan end</div><section class="card">${picture}${jobNote}<p class="note">Cash flow the trust reinvests, and the job money above, move out of your cash into the trust or its loans each month; that is already taken out under Cash over time.</p>
    ${(() => {
      const later = pl.extraLater,
        pe = k.planEnd;
      return `${later > 0.5 ? `<p class="note">Plus ${$f(later)}/mo of extra payments on assets you have not bought yet.</p>` : ''}
    <div data-testid="finances-sync" style="border-top:2px solid var(--line);margin-top:8px;padding-top:6px"><b>At plan end</b> <span class="note">(the plan end, in ${UNIT()}; the Portfolio page shows today's terms)</span><div class="f"><span class="lb">Before tax</span><b data-testid="sync-cf">${$s(pe.cfBefore)}</b></div><div class="f"><span class="lb">After tax</span><b>${$s(pe.cfAfter)}</b></div><div class="f"><span class="lb">Left over each month</span><b>${$s(pe.net)}</b></div>
    </div>`;
    })()}</section>
    ${colSec('fin-inc', 'Your income', p.jobs.length + (p.jobs.length === 1 ? ' job' : ' jobs') + ' · ' + $f(p.jobs.reduce((s0, j) => s0 + E.jobMonthly(j, 0) * (1 - E.taxPctFor(j) / 100), 0)) + '/mo', `${jobs}<button class="addrow cardbtn" data-addjob="salary" data-testid="add-job">+ Add a salaried job</button><button class="addrow cardbtn" data-addjob="hourly" data-testid="add-hourly-job">+ Add an hourly job (wage and tips)</button>`, true)}
    ${colSec('fin-cash', 'Your cash and expenses', $f(p.cash) + ' saved', `<section class="card">${field('Savings you have now', 'p.cash', grp(p.cash), { pre: '$' })}${field('Cash interest', 'p.cashApy', r(p.cashApy, 2), { suf: '%' })}${field('Cash cushion (months)', 'p.emergencyMonths', r(p.emergencyMonths, 1))}${field('Living costs / month', 'p.living', grp(p.living), { pre: '$' })}${field('Your own rent or mortgage / month', 'p.housing', grp(p.housing), { pre: '$' })}<p class="note">Already part of living costs.</p>${field('Cost increases / year', 'p.inflation', r(p.inflation, 1), { suf: '%' })}${field('Other debts / month', 'g.otherDebt', grp(g.otherDebt), { pre: '$' })}</section>`, true)}
    <div class="sec">Cash over time</div><section class="card" data-testid="cash-card"><p class="note" data-testid="fin-unit">Amounts for later months are in ${UNIT()}; amounts for today are the same in both. Change this in Assumptions.</p>${finChart(f)}
      <div class="f"><span class="lb">Lowest cash</span><b data-testid="lowest-cash">${$f(k.minLiquid)} · ${mond(k.minLiquidMonth)}</b></div>
      <div class="f stack"><span class="lb">Months you could last without a paycheck</span><b>${isFinite(k.minRunway) ? r(k.minRunway, 1) : 'No limit — portfolio income covers it'}</b></div>
      <p class="note" data-testid="funding-line">Paid from your own pocket: the down payments the trust cannot fund (sale proceeds, pooled cash flow and its line of credit do not cover them) total ${$f(pl.outsideTotal)} over the plan. ${k.capitalTotal > 0 ? `Partners and investors you listed cover ${$f(Math.min(k.totalOutside, k.capitalTotal))}; the rest` : 'All of it'} comes out of your savings and monthly income.</p>
      ${calls ? `<p class="note" style="margin-top:8px">Biggest cash calls</p>${calls}` : ''}</section>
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
    ${colSec('fin-time', 'Time and managers', p.operating + ' run by you', `<section class="card">${field('Businesses you run yourself', 'p.operating', p.operating)}${field('Hours / week each takes', 'p.bizHours', r(p.bizHours, 0))}${field('Manager pay per other business / mo', 'p.gmMonthly', grp(p.gmMonthly), { pre: '$' })}<p class="note">A business profit figure assumes the owner does the work. Businesses beyond the ones you run need a paid manager.</p></section>`, true)}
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
      `<label class="f lf"><span class="lb">${lblOf(lab, info)}</span><span class="iw">${pre ? `<em>${pre}</em>` : ''}<input inputmode="text" data-num="1" data-pre="${esc(pre || '')}" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-p="${p}" data-k="${p}" data-testid="${tid}" aria-label="${esc(lab)}" placeholder="${esc(ph)}" value="${val === undefined ? '' : grp(val)}"></span></label>`;
    const nmPh = {
      house: '12 Oak Street',
      commercial: 'Corner retail building',
      business: 'Laundromat on Main',
    }[tp];
    const title = UI.addOwned
      ? 'Add something you own'
      : tp === 'house'
        ? multi
          ? 'Add a multi-family'
          : 'Add a house'
        : tp === 'commercial'
          ? 'Add a commercial property'
          : 'Add a business';
    const job = UI.addOwned
      ? ''
      : `<div class="moreb"><button type="button" class="rowbtn" data-addmore aria-expanded="${moreOpen}" data-testid="add-more-toggle"><span>More details</span><span class="chev" aria-hidden="true">›</span></button>${moreOpen ? `<div class="moreg" data-testid="add-more"><div class="subh"><h3>Your job money in the trust</h3>${infoBtn('jobmoney')}</div>${ef('Job money to this loan / month', 'a.add.job', AF.job, 'Plan decides', '$', null, 'add-job-money')}<p class="note">Leave blank and the plan decides how much of your pay left after living costs goes to this loan. Type an amount to fix it. Everything else (tax, insurance, vacancy, loan terms) is on the next screen.</p></div>` : ''}</div>`;
    return `<div class="mast"><button class="ic back" data-go="" aria-label="Cancel and go back">‹</button><span class="kick">New entry</span></div>
    <h1 class="disp" data-testid="add-title">${title}</h1><p class="dek">${UI.addOwned ? 'It goes on the Real page. Next you set the loan and how many months you have already paid.' : 'Four facts are enough to begin.'}</p>${UI.addOwned ? '<span data-testid="add-owned-note" hidden></span>' : ''}
    <div class="seg pill" role="tablist">${['house', 'commercial', 'business'].map((x) => `<button data-addtype="${x}" class="${x === tp ? 'on' : ''}">${TL[x]}</button>`).join('')}</div>${typeCard}${multiCard}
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
      ${ef(type_price(tp), 'a.add.price', AF.price, grp(phP), '$', null, 'add-price')}${ef(tp === 'business' ? 'Owner profit / month' : 'Rent / month', 'a.add.rent', AF.rent, grp(phR), '$', null, 'add-rent')}
      <button type="button" class="rowbtn lrowb" data-loanopen aria-expanded="${loanOpen}" data-testid="loan-row"><span class="k">Loan</span><span class="v">${esc(selLoan.name.replace(/\s*\(you live there\)/i, ''))}</span><span class="chev" aria-hidden="true">›</span></button></section>
    ${loanOpen ? `<div class="sec">Pick a loan option</div><section class="card" data-testid="loan-options">${loanHtml}</section>` : ''}
    ${job}${exHtml}
    <button class="btn lgbtn" data-confirm-add="${tp}|${sel}" data-testid="confirm-add">Add ${multi ? esc(mfName(un, pack)) : TL[tp].toLowerCase()}</button>${tp === 'house' && !multi ? '<button class="linkbtn quiet" data-go="import/new">Have a Zillow listing? Import it</button>' : ''}`;
  }

  /* ---------- sample portfolios: loading one never loses the current plan ---------- */
  const SCN = [
    {
      k: 'reset',
      test: 'load-realistic',
      title: 'Realistic sample',
      name: 'realistic sample',
      sub: 'A few assets already bought; market-checked prices and loans',
      seed: () => E.seed(),
      what: 'It keeps a few assets already bought, to show the Real page.',
    },
    {
      k: 'stretch',
      test: 'load-stretch',
      title: 'Stretch: 607 Siena Way',
      name: 'stretch scenario (607 Siena Way)',
      sub: 'Stretch scenario: buys 607 Siena Way, Bel Air ($135M) in month 170',
      seed: () => E.seedStretch(),
      what: 'It buys 607 Siena Way, Bel Air, for $135M in month 170 and needs 21-25% yearly business growth.',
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
    let ny = null;
    try {
      ny = sc.seed().g.planYears;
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
      esc(sc.what)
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
    S = sc.seed();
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
  /* ---------- settings ---------- */
  function settings() {
    const g = S.g,
      F = (l, k, o) => field(l, 'g.' + k, o && o.pre === '$' ? grp(g[k]) : g[k], o);
    return `<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Assumptions</h2></div>
    <p class="note" style="margin:0 4px 6px">Defaults work for most people. Change them when you know your lender. You can type simple math in any number box, like 650*3.${infoBtn('calc')} Keyboard shortcuts${infoBtn('shortcuts')}</p>
    <div class="sec">Borrowing</div><section class="card">${F('Max loan vs value', 'cap', { suf: '%' })}${F('Max loan vs value (business)', 'capBiz', { suf: '%' })}${F('Appraisal cut', 'haircut', { suf: '%' })}${F('Closing costs', 'closing', { suf: '%' })}<p class="note" data-testid="closing-g-note">Used by homes with no loan picked (${S.houses.filter((x) => x.closingPct == null).length} use it). A home with a loan uses that loan's own closing %.</p>${F('Line of credit rate', 'hrate', { suf: '%' })}${F('Refinance rate', 'refiRate', { suf: '%' })}${field('Refinance term (years)', 'g.refiTermY', r(g.refiTerm / 12, 1), { info: 'refi' })}<p class="note">Appraisal cut: what lenders subtract from a home's value. Rent counted: the share of rent lenders accept as income.</p></section>
    ${colSec('set-pay', 'Paying loans down', g.autoPay === false ? 'off' : 'on', `<section class="card" data-testid="autopay-card"><div class="subh"><h3>Paying loans down</h3>${infoBtn('autopay')}</div><div class="f" style="border-top:0;min-height:36px"><span class="lb">Send profit and job money to loans</span></div><div class="seg" style="margin-top:0" role="tablist" aria-label="Send profit and job money to loans"><button data-autopay="on" class="${g.autoPay !== false ? 'on' : ''}" data-testid="autopay-on">On</button><button data-autopay="off" class="${g.autoPay === false ? 'on' : ''}" data-testid="autopay-off">Off</button></div></section>`, true)}
    ${colSec('set-qual', 'Who helps you qualify', 'DTI limit ' + g.dti + '%', `<section class="card"><div class="subh"><h3>Who helps you qualify</h3>${infoBtn('qualifying')}</div>${F('Co-signer 1 / yr', 'p1', { pre: '$' })}${F('Co-signer 2 / yr', 'p2', { pre: '$' })}${F('Debt-to-income limit', 'dti', { suf: '%' })}${F('Rent counted', 'rentCount', { suf: '%' })}${F('Other monthly debts', 'otherDebt', { pre: '$' })}</section>`, true)}
    ${colSec('set-ops', 'Operating costs', 'vacancy ' + g.vac + '%', `<section class="card">${F('Vacancy', 'vac', { suf: '%' })}${F('Management (of rent)', 'mgmt', { suf: '%' })}${F('Repairs / yr', 'maint', { suf: '%' })}${F('Growth / yr', 'appr', { suf: '%' })}${F('Projection length (years)', 'planYears', {})}</section>`, true)}
    <div class="sec">Show figures in${infoBtn('units')}</div><section class="card" data-testid="unit-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Show figures in">${[
      ['today', "Today's dollars"],
      ['future', 'Future dollars'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-unit="${k}" class="${isToday() === (k === 'today') ? 'on' : ''}" aria-checked="${isToday() === (k === 'today')}" data-testid="unit-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><p class="note" data-testid="unit-help">${isToday() ? 'Every figure at the end of the plan is divided by the cost increase of those years, so it reads in what money buys today; the future-dollar amount is shown smaller.' : "Every figure at the end of the plan is shown in the dollars of that year (rents, values and costs have grown). Today's-dollar amounts are shown smaller."} Prices of planned assets are today's prices; nothing is inflated.</p></section>
    <div class="sec">Open the app on${infoBtn('openon')}</div><section class="card" data-testid="openon-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Open the app on">${[
      ['planned', 'Planned'],
      ['real', 'Real'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-openon="${k}" class="${UI.openOn === k ? 'on' : ''}" aria-checked="${UI.openOn === k}" data-testid="openon-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><p class="note">Planned is the default.</p></section>
    <details class="card" data-testid="model-notes" style="margin:0 0 8px;padding:10px 12px"><summary style="cursor:pointer;font-weight:600">How the numbers are built</summary><ul class="note" style="margin:8px 0 0 16px;padding:0">
      <li>The main screen has three pages. Planned is the plan and its math (net worth and cash flow at the end of the plan, every planned asset). Real is only what you have already bought: its totals are the sum of its rows. Saved holds copies of whole portfolios (assets, assumptions and finances) that you can open later; they are kept on this device and are part of the backup. Choose which page opens first at the top of this screen.</li>
      <li>Any number box accepts simple math: type 650*3 or (2000-300)/2 and the box shows the answer when you leave it. Every month number is counted from today (month 0), and the date it falls on is shown beside it.</li>
      <li>Figures for a future month are shown in today's dollars by default (choose Future dollars at the top of this screen): each is divided by the cost increase of those years (3% a year by default), so $1 reads as what $1 buys today. Prices of planned assets are today's prices; nothing is inflated. Inside the math, rents and values grow at each asset's growth rate, living costs and manager pay rise by the cost-increase rate, and loan payments stay fixed.</li>
      <li>Rent, profit and costs of each asset grow at that asset's growth rate, the same rate as its value. Property taxes are assumed to rise with value (some states cap this).</li>
      <li>Every asset sits in one trust and the trust borrows against all of it. Walking down the list, each planned asset is bought the first month the pool of everything before it (what you own today plus the planned assets above it) can pay its down payment, closing costs and improvements: the pool's borrowing room plus the cash it holds. Each asset adds room up to the max loan vs value (85% is the regulators' ceiling for real estate) less the appraisal cut, its own loan balance and other liens; a business is not backed by real estate, so it uses a separate, lower cap (50% by default, a conservative choice you can change). What the trust has already drawn on its line is subtracted. The pool's whole cash flow (income minus costs, loan payments and line interest, after the managers and taxes) goes first to paying the line down, which raises the room, then is held for the next purchase. Each asset's cash flow grows with its income, and extra payments still shorten loans and raise room. Move an asset up or down the list and the funding order changes with it. Savings are not counted; sale proceeds are held as cash. Planned assets are always funded in list order, so none is bought before one above it. Every time on screen is one clock: months from today.</li>
      <li>Where the money goes, in order: (1) the trust's pooled cash flow pays the line of credit down; (2) while a planned asset is waiting, the rest is held as cash for it; (3) once nothing is left to buy, each asset's profit pays down its own loan as an automatic extra payment (in proportion to the profit it earned), so its payoff comes sooner. Your job's take-home pay minus living costs, other debts and your extra payments is split the same way (equally across the loans at the end), and it never takes your cash below the emergency cushion. Both can be switched off under Paying loans down.</li>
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
      <textarea rows="2" id="bkin" aria-label="Or paste backup text" placeholder="…or paste backup text here"></textarea><button class="btn plain" data-restore-text>Restore from pasted text</button>
      ${pendingImport ? confirmBox('Replace all current data with this backup?', 'data-import-yes', 'Yes, replace') : ''}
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
      <p class="note">Loading one files your current plan in Saved first (as “Portfolio N (before …)”) and shows an Undo, so nothing is lost. The samples keep a few assets already bought, to show the Real page; your default plan starts with nothing bought. Every scenario is funded by the trust: an asset is bought when the pooled cash flow and borrowing room of the assets before it can pay for it. None of them needs outside money for the purchases.</p></section>`,
      true,
    )}
    ${ACCT.on ? acctSettingsHtml() : ''}
    ${D ? lazySec('safety', 'Safety copies', safeList().length + (safeList().length === 1 ? ' copy' : ' copies'), safetyCard, true) : ''}
    ${D ? lazySec('report', 'Report a problem', 'copy a bug report', reportCard, true) : ''}`;
  }

  /* ---------- import from listing ---------- */
  const PROMPT = `Here is a Zillow listing: <PASTE THE LINK HERE, or paste the listing text / attach screenshots>

Create a file named house.json for my real estate portfolio app. Use only facts you can actually read from the listing. Do not guess. If a value is not shown, set it to null and mark its source "missing". If you can only estimate a value (for example insurance), mark its source "estimate" and say how in "note".

Reply with JSON only, in exactly this format:

{
  "schema": "house-listing/1",
  "listingUrl": "<url or null>",
  "capturedOn": "YYYY-MM-DD",
  "address": "street, city, state zip",
  "price":       { "value": 0, "source": "listing" },
  "rentMonthly": { "value": 0, "source": "listing|estimate|missing", "note": "" },
  "taxAnnual":   { "value": 0, "source": "listing|estimate|missing" },
  "insuranceAnnual": { "value": 0, "source": "listing|estimate|missing" },
  "hoaMonthly":  { "value": 0, "source": "listing|missing" },
  "info": { "beds": 0, "baths": 0, "sqft": 0, "yearBuilt": 0, "propertyType": "" }
}

Money is US dollars as plain numbers. taxAnnual and insuranceAnnual are per YEAR; rentMonthly and hoaMonthly are per MONTH. Do not include interest rate or down payment.`;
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
    <section class="card"><p class="note" style="margin:0 0 6px">Takes about a minute.</p><ol class="steps"><li>Copy the prompt.</li><li>Paste it into a Claude chat with your Zillow link. If Claude cannot open the page, paste the listing text or screenshots instead.</li><li>Save Claude's reply as a <code>.json</code> file and choose it below.</li></ol>
      <button class="btn plain" data-copyprompt data-testid="copy-prompt">Copy Claude prompt</button><p class="note" id="cpm"></p>
      <details><summary class="note" style="font-size:14px;padding:8px 0">Show the prompt</summary><pre class="pre">${esc(PROMPT)}</pre></details>
      <label class="btn ${res && res.ok ? 'plain ' : ''}filebtn" style="margin-top:8px">${res && res.ok ? 'Choose a different file' : 'Choose listing file'}<input type="file" accept=".json,application/json,text/plain" hidden data-listing-file data-testid="import-listing-file" aria-label="Choose listing file"></label>
      <button class="linkbtn" data-togglepaste>${UI.paste ? 'Hide pasted text' : 'Or paste the file contents'}</button>
      ${UI.paste ? `<textarea data-listing-text id="lt" rows="4" aria-label="Paste the listing file contents" placeholder="Paste the JSON Claude gave you"></textarea><button class="btn plain" data-read-listing>Read pasted text</button>` : ''}</section>${preview}`;
  }
  function readListing(text) {
    let o = null;
    try {
      o = JSON.parse(text);
    } catch (e) {
      o = null;
    }
    imp = {
      name: impName,
      res: o === null ? { ok: false, error: 'That text is not valid JSON.' } : E.fromListing(o),
    };
    render();
  }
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
      notice = 'That is not a valid backup. Nothing was changed.';
    }
    render();
  }
  /* ---------- router + render ---------- */
  let prev = {};
  let inRender = false; /* a box removed by a re-render fires focusout: that is not the user leaving it */
  function render() {
    inRender = true;
    try {
      render0();
    } finally {
      inRender = false;
    }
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
    if (
      act.dataset.num !== undefined &&
      editGood &&
      editGood.p === key &&
      act.value === editGood.text &&
      fa.value !== act.value
    ) {
      act.value = fa.value;
      editGood.text = fa.value;
    } /* the box you are in, still untouched: if the number it shows changed because of the box you just left (down payment $ after a % edit), show the new number so leaving it never writes the old one back */
    return true;
  }
  let SRN = 0,
    lastSig = null;
  function render0() {
    if (txt)
      flushText(
        false,
      ); /* a pending name always lands before anything is redrawn (route change, Back, another control) */
    const route = routeOf(),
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
    host.innerHTML =
      route === 'finances'
        ? finances()
        : route === 'order'
          ? orderPage()
          : route === 'add'
            ? addPage()
            : route.startsWith('import/')
              ? importPage(route.slice(7))
              : ACCT.on && (route === 'account' || route === 'notices' || route === 'owner')
                ? acctPage(route)
              : route === 'settings'
                ? settings()
                : route.startsWith('h/') && H(route.slice(2))
                  ? wide
                    ? `<div class="mdw"><div class="mdl">${main()}</div><div class="mdd" data-testid="md-detail">${house(H(route.slice(2)))}</div></div>`
                    : house(H(route.slice(2)))
                  : main();
    if (undo && (route === '' || (undo.order && (route === 'order' || route.startsWith('h/')))))
      host.insertAdjacentHTML(
        'beforeend',
        `<div class="toast" role="status" aria-live="polite" data-testid="undo-banner"><span class="tmsg">${undo.text ? esc(undo.text) : 'Removed ' + esc(undo.label) + '.'}</span><button class="chip link" data-undo>Undo</button><button class="tx" data-undo-dismiss aria-label="Dismiss this message">×</button></div>`,
      ); /* a floating note that never moves the page; it goes away by itself after 10 seconds */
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
      page,
      sold: pl ? S.houses.filter((h) => pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM).length : null,
      nw: pl ? pl.horizon.nw : null,
      cf: pl ? pl.horizon.cf : null,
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
      if (e.key !== KEY || !e.newValue || e.newValue === LASTJS) return;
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
  /* Assumptions: Safety copies and Report a problem */
  const isOpenSec = (id, def) => !(UI.coll[id] === undefined ? !!def : UI.coll[id]);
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
  /* keyboard shortcuts (desktop, fine pointer only; documented in the (i) on Assumptions and opened with ?) */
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
    window.scrollTo(0, 0);
    render();
  });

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
  function setField(p, s) {
    if (p.charAt(0) === 'x' && p.charAt(1) === '.')
      return exSetField(p.slice(2), s); /* the example editor's draft */
    if (undo) setUndo(null);
    const [t, x, k] = p.split('.');
    if (t === 'a' && k === 'name') {
      UI.addF = UI.addF || {};
      UI.addF.addr = String(s).slice(0, 80);
      return true;
    } /* the Add screen's name / address draft */
    if (t === 'a' && (k === 'price' || k === 'rent' || k === 'job')) {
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
    if (t === 'h' && (k === 'comp' || k === 'jobSavedOverride') && String(s).trim() === '') {
      const hj = H(x);
      if (!hj) return false;
      if (k === 'jobSavedOverride') hj.jobSavedOverride = null;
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
    if (t === 'h' && k === 'mgmtPct' && String(s).trim() === '') {
      const hm = H(x);
      if (!hm || (hm.type || 'house') === 'business') return false;
      hm.mgmtPct = null;
      return true;
    } /* blank = back to the Assumptions rate */
    if (t === 'h' && k === 'closingPct' && String(s).trim() === '') {
      const hc = H(x),
        lc = hc && E.loanById(hc.loanId);
      if (!hc) return false;
      hc.closingPct = lc ? lc.closing : null;
      return true;
    } /* blank = back to the loan's own closing % (or the Assumptions % with no loan) */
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
    } else if (k === 'maintPct') {
      h.maintPct = Math.min(10, Math.max(0, n));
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
    } else if (k === 'jobSavedOverride') {
      h.jobSavedOverride = Math.max(0, n);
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
    if (['dp', 'down', 'rate', 'termY'].indexOf(k) >= 0) h.loanId = 'custom';
    return true;
  }
  /* the Undo toast: set it here so it always has its 10-second timer; clearing it (an edit, Undo, the timer) takes the toast off the screen */
  const setUndo = (u) => {
    undo = u;
    clearTimeout(undoTimer);
    if (u)
      undoTimer = setTimeout(() => {
        undo = null;
        const n = document.querySelector('[data-testid=undo-banner]');
        if (n) n.remove();
      }, 10000);
  };
  /* 'Portfolio n': n = the number of saved portfolios + 1, moved up when that name is already taken, so a name never repeats (also after a delete) */
  const portNo = () => {
    let n = SAVED.length + 1;
    while (SAVED.some((x) => new RegExp('^Portfolio ' + n + '(\\D|$)').test(x.name))) n++;
    return n;
  };
  const uniqueName = (nm) => {
    let out = nm,
      k = 2;
    while (SAVED.some((x) => x.name === out)) out = (nm + ' (' + k++ + ')').slice(0, 60);
    return out;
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
    SAVED.unshift({ id: newSid(), name: nm, ts: Date.now(), state: JSON.parse(JSON.stringify(S)) });
    if (!saveSaved()) {
      SAVED.shift();
      savedMsg =
        'Could not save: this device has no storage space left (or storage is switched off). Use Show backup in Assumptions to keep a copy.';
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
    safeCopy('before opening a saved portfolio');
    logEv('open-saved', 'opened a saved portfolio');
    setUndo({
      text: 'Opened “' + x.name + '”. Your previous portfolio is kept: tap Undo to bring it back.',
      label: 'previous portfolio',
      snap: JSON.stringify(S),
    });
    S = E.normalize(JSON.parse(JSON.stringify(x.state)));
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
  /* what a number box cannot hold: a percent in a box that is not a percent box, and a negative number where the value cannot be below zero. Returns null when the text is fine. */
  const UNITSBOX = (p) => p === 'a.add.units' || p === 'x.units' || /^h\.[^.]+\.units$/.test(p);
  const NEGOK = (p) => /\.(growth|gain|raise)$/.test(p) || p === 'g.appr';
  function boxBad(el, c) {
    const t = String(el.value),
      pct = /%/.test(t) && el.dataset.suf !== '%';
    if (pct)
      return {
        live: el.dataset.pre === '$' ? 'No % in a dollar box' : 'No % in this box',
        end: el.dataset.pre === '$' ? 'No % in a dollar box, kept' : 'No % in this box, kept',
      };
    const v = c.kind === 'plain' ? parseFloat(t.replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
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
    if (v < 0 && !NEGOK(el.dataset.p)) return { live: "Can't be negative", end: "Can't be negative, kept" };
    return null;
  }
  /* a box where blank is a real answer (no end date, estimate the tax): everywhere else a blank box is not a value */
  const EMPTYOK = (p) =>
    /^j\.[^.]+\.(end|tax)$/.test(p) ||
    /^p\.(portfolioTaxPct|salesTaxPct)$/.test(p) ||
    /^h\.[^.]+\.(refiRate|refiTermY|mgmtPct|jobPay|comp|jobSavedOverride)$/.test(p) ||
    /^a\.add\.(price|rent|job)$/.test(p);
  /* whole-month boxes (dates counted in months from today, months already paid, ...): rounded to a whole number and capped at 600 months (or the plan length + 10 years when that is longer), with a 'Rounded / Capped' note */
  const MONTHSBOX = (p) =>
    /^h\.[^.]+\.(buyIn|wait|paid|mat|payoff|capexMonths|exitMonth)$/.test(p) ||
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
    const t = (Math.round(v * 1e4) / 1e4).toLocaleString('en-US', {
      maximumFractionDigits: 4,
      useGrouping: el.dataset.suf !== '%' && (el.dataset.pre === '$' || /,/.test(was || '')),
    });
    return t;
  };
  const boxNum = (el, c) =>
    c.kind === 'plain' ? parseFloat(String(el.value).replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
  /* commit what is in the box right now, only if it is a complete valid entry for this box (never a prefix of something that turns out invalid) */
  const liveCommit = (el, quiet) => {
    const p = el.dataset.p,
      c = evalBox(el);
    if (boxBad(el, c)) return false;
    let ok = false;
    if (c.kind === 'plain') ok = setField(p, el.value);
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
      calcHint =
        c.kind === 'plain'
          ? null
          : { p, text: c.hint || '= ' + c.v.toLocaleString('en-US', { maximumFractionDigits: 4 }) };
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
        !POSBOX(p) &&
        String(e.target.value).trim() !== '' &&
        isFinite(boxNum(e.target, c))
      ) {
        const el = e.target;
        pendT = setTimeout(() => {
          if (document.activeElement === el && el.dataset.p === p && setField(p, el.value)) {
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
  app.addEventListener('pointerleave', nwLeave, true);
  app.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
  });
  /* leaving a number box that holds math: the box shows the answer. A half-typed or invalid expression goes back to the last valid value and says so for a moment ("Kept $3,600"). */
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.num !== undefined && el.tagName === 'INPUT') {
      if (inRender && editGood && editGood.p === el.dataset.p) return;
      editGood = { p: el.dataset.p, text: el.value };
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
      if (!setField(p, orig) && String(orig).trim() === '') {
        /* nothing was stored as text: leave the stored value alone */
      }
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
    const had = !!calcHint || !!document.querySelector('#app .chint');
    clearHintDom();
    const changed = liveCommit(el, true),
      txt = blank ? '' : fmtBox(el, n2, editGood && editGood.p === p ? editGood.text : '');
    if (mnote) showNote(p, mnote);
    if (el.value !== txt) el.value = txt;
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
    if (e.target.dataset.exloan !== undefined && exEdit) {
      const r2 = E.exDraftSet(E.exampleShipped(exEdit.id), exEdit.draft, 'loanId', e.target.value);
      if (r2.ok) exEdit.draft = r2.draft;
      render();
      return;
    }
    const ln = e.target.dataset.loan;
    if (ln) {
      const h = H(ln);
      if (e.target.value === 'custom') h.loanId = 'custom';
      else E.applyLoan(h, e.target.value);
      save();
      render();
      return;
    }
    const bo = e.target.dataset.bought;
    if (bo) {
      const hh = H(bo),
        v0 = String(e.target.value || '');
      if (
        hh &&
        hh.status === 'owned' &&
        (v0 === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v0) && isFinite(Date.parse(v0)) && v0 <= isoToday()))
      ) {
        hh.boughtOn = v0 || null;
        save();
        render();
      }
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
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('input,select,textarea,label.filebtn')) return;
    if (t.dataset.copyprompt !== undefined) {
      const m = document.getElementById('cpm');
      try {
        navigator.clipboard.writeText(PROMPT).then(
          () => {
            m.textContent = '✓ Copied. Paste it into a Claude chat.';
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
    const un = t.closest('[data-unit]');
    if (un) {
      UI.unit = un.dataset.unit === 'future' ? 'future' : 'today';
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
      goto('add');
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
        save();
        render();
      }
      return;
    }
    if (t.dataset.tab) {
      if (t.dataset.tab === 'hide') UI.open = false;
      else {
        UI.open = true;
        UI.tab = t.dataset.tab;
      }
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
      goto('add');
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
    const jsa = t.closest('[data-jobsaved-auto]');
    if (jsa) {
      const hj = H(jsa.dataset.jobsavedAuto);
      if (hj) {
        hj.jobSavedOverride = null;
        save();
        render();
      }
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
        if (AF.addr && AF.addr.trim()) h.addr = AF.addr.trim();
        if (AF.price > 0) setField('h.' + h.id + '.price', String(AF.price));
        if (AF.rent > 0)
          setField(
            'h.' + h.id + '.' + (tp === 'business' ? 'revenue' : 'rent'),
            String(tp === 'business' ? Math.round((AF.rent * 100) / Math.max(1, E.marginOf(h))) : AF.rent),
          );
        if (AF.job !== undefined && !own) h.jobPay = Math.max(0, +AF.job || 0);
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
      if (undo) {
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
    if (t.dataset.togglepaste !== undefined) {
      UI.paste = !UI.paste;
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
      const h = H(routeOf().slice(2)),
        was = h.status;
      h.status = t.dataset.status;
      if (h.status === 'owned' && was !== 'owned') h.boughtOn = isoToday();
      else if (h.status !== 'owned') h.boughtOn = null;
      /* the day it was marked bought */ save();
      render();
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
      const bk = { saved: pendingImport.saved, openOn: pendingImport.openOn, exOv: pendingImport.exOv };
      S = E.normalize(pendingImport);
      delete S.saved;
      delete S.openOn;
      delete S.exOv;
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
      notice = '';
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
  /* ---------- reorder: Move up/down buttons and press-and-hold drag. List order = buy order; the trust funds each asset from everything before it, so nothing needs relinking. ---------- */
  let lastDragEnd = 0,
    drag = null,
    press = null,
    navSeen = 0;
  const visibleIds = (h0) => {
    const pl = E.plan(S);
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
    app.classList.add('dragmode'); /* open panels fold away so every row is the same size while it moves */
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
    d.items.forEach((el) => {
      el.style.transform = '';
      el.classList.remove('lift');
    });
    app.classList.remove('dragmode');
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
      <button class="btn ghost" data-ac="wipe-ask" data-testid="a-wipe">Sign out and remove my data from this device</button>${confirmIt('wipe', 'This removes this account\'s portfolio from this device (a backup file is offered first). It stays in any backup you saved.', 'wipe')}</section>
      <div class="sec">Backups</div><section class="card" data-testid="acct-backups"><p class="note">Backup and restore are under Assumptions > Backup and restore. Your data is kept for this account only.</p>${claimable ? '<button class="btn plain" data-ac="claim-later" data-testid="a-claim">Make this device\'s old portfolio mine</button>' : ''}<button class="btn plain" data-go="settings">Open backup and restore</button></section>
      ${isOwnerNow() ? '<div class="sec">Accounts</div><section class="card"><button class="btn plain" data-go="owner" data-testid="a-owner">Owner screen: accounts and notices</button></section>' : `<section class="card"><button class="btn ghost" data-ac="del-ask" data-testid="a-delete">Delete my account</button>${confirmIt('del', 'This deletes your sign-in and account online. Your data on this device is offered as a backup first.', 'del')}</section>`}`;
  }
  function acctDetail(a) {
    const u = ACCT.ui, own = a.role === 'owner';
    return `<div data-testid="acct-detail">${a.created_at ? `<p class="note">Joined ${aEsc(new Date(a.created_at).toLocaleDateString())}</p>` : ''}
      ${own ? '' : AC.PERMS.map((k) => `<label class="chk"><input type="checkbox" data-perm="${k}" ${a.perms && a.perms[k] === false ? '' : 'checked'}> ${({ assets: 'Add and edit assets', settings: 'Edit Settings and Finances', importExport: 'Import and export', saved: 'Saved portfolios', learn: 'Learn' })[k]}</label>`).join('')}
      ${own ? '' : `<button class="btn plain" data-ac="${a.status === 'active' ? 'suspend' : 'restore'}" data-id="${a.uid}" data-testid="acct-suspend">${a.status === 'active' ? 'Suspend' : 'Restore'}</button>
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
    if (a === 'wipe') { try { const pre = AC.prefixOf(ACCT.acc.uid); const dead = []; for (let i = 0; i < rawLS.length; i++) { const k = rawLS.key(i); if (k && k.indexOf(pre) === 0) dead.push(k); } dead.forEach((k) => rawLS.removeItem(k)); try { indexedDB.deleteDatabase(RepData.DB_NAME + '-' + ACCT.acc.uid); } catch (x) {} } catch (x) {} await c.signOut(); location.hash = ''; return location.reload(); }
    if (a === 'del-ask') { u.confirm = 'del'; return render(); }
    if (a === 'del') { const r = await c.deleteMe(); if (!r.ok) { u.msg = 'Could not delete the account.'; u.confirm = null; return render(); } location.hash = ''; return location.reload(); }
    if (a === 'claim-later') { const ls = AC.claimLocalStorage(rawLS, ACCT.acc.uid); u.msg = ls.ok ? 'Copied. Reload the app to use it.' : 'Could not copy: ' + ls.error; return render(); }
  }
  if (ACCT.on) {
    document.getElementById('app').addEventListener('click', acctClick);
    document.getElementById('app').addEventListener('input', (e) => { if (e.target.id === 'n-title') ACCT.ui.dt = e.target.value; if (e.target.id === 'n-body') ACCT.ui.db = e.target.value; if (e.target.id === 'a-q') { ACCT.ui.q = e.target.value; clearTimeout(ACCT.qt); ACCT.qt = setTimeout(() => { render(); const i = document.getElementById('a-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { ACCT.force = true; acctRefresh('notices'); } });
    AC.passkey.supported().then((v) => { ACCT.ui.pk = v; });
  }
  /* ---------- touch gestures: swipe right from the left edge = back; swipe down = close the keyboard ---------- */
  function swipeBack() {
    if (infoKey) {
      closeInfo();
      return;
    }
    if (exEdit && routeOf() === 'add' && !UI.addOwned) {
      exBack();
      return;
    }
    if (!routeOf()) return;
    if (navSeen > 0 && history.length > 1) history.back();
    else goto('');
  }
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
      if (
        t.clientX <= 24 &&
        !drag &&
        !(e.target.closest && e.target.closest('input,select,textarea,[type=range],.infopop'))
      )
        sw = { x: t.clientX, y: t.clientY };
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
      if (sw && (Math.abs(t.clientY - sw.y) > 45 || drag)) sw = null;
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
      if (sw && t && t.clientX - sw.x > 70 && Math.abs(t.clientY - sw.y) < 45 && !drag) swipeBack();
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
    if (!EXED || (e.key !== null && e.key !== E.EXKEY)) return;
    try {
      E.exLoad(localStorage);
    } catch (x) {}
    const a = document.activeElement;
    if (routeOf() === 'add' && !(a && a.tagName === 'INPUT')) render();
  }); /* another tab changed the example edits: read them again (validated) */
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
