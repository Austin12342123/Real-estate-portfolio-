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
    return { getItem: (k) => ls.getItem(map(k)), setItem: (k, v) => ls.setItem(map(k), v), removeItem: (k) => ls.removeItem(map(k)), key: (i) => (mine()[i] === undefined ? null : mine()[i]), get length() { return mine().length; }, clear() { mine().forEach((k) => ls.removeItem(map(k))); } };
  }
  const keysOf = (ls) => { const o = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(PREFIX) === 0) o.push(k); } return o; };
  /* removes Account 2's keys and nothing else */
  function removeAccount2(ls) { keysOf(ls).forEach((k) => ls.removeItem(k)); return keysOf(ls).length === 0; }
  return { INDEX_KEY, PREFIX, IDB_SUFFIX, MAXNAME, isAppKey, cleanName, readIndex, writeIndex, shim, keysOf, removeAccount2 };
});
