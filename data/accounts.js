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
