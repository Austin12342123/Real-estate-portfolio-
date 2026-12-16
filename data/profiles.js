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
