/* ACC2 unit tests: the pure "two accounts on one device" helpers (data/profiles.js, global RepData.profiles).
   Written FIRST: red on v100 (the module does not exist), green after the build. Run: npx vitest run tests/acc2 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const P = require('../../data/profiles.js');
const mkLS = (opt) => {
  const m = new Map(); let writes = 0;
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (opt && opt.fail && opt.fail(k)) throw new Error('QuotaExceededError'); writes++; m.set(k, String(v)); }, removeItem: (k) => m.delete(k), key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; }, _m: m, get writes() { return writes; } };
};
const V100 = { v: 21, houses: [{ id: 'maple', addr: '1412 Maple Ridge Dr', price: 35000, rent: 470 }], g: { vac: 5 }, added: ['a'], p: { cash: 1 } }; /* a stored v100-shaped portfolio */

describe('index', () => {
  it('a device with no index is one account, Account 1, and reading it writes nothing', () => {
    const ls = mkLS(); ls.setItem('rep-v4', JSON.stringify(V100)); const w = ls.writes;
    const i = P.readIndex(ls);
    expect(i).toEqual({ active: 1, has2: false, names: ['Account 1', 'Account 2'], pendingDelete: false });
    expect(ls.writes).toBe(w);
  });
  it('garbage or out-of-range values fall back to safe ones; a missing second account cannot be active', () => {
    const ls = mkLS(); ls.setItem(P.INDEX_KEY, '{nope'); expect(P.readIndex(ls).active).toBe(1);
    ls.setItem(P.INDEX_KEY, JSON.stringify({ active: 2, has2: false })); expect(P.readIndex(ls).active).toBe(1);
    ls.setItem(P.INDEX_KEY, JSON.stringify({ active: 7, has2: true })); expect(P.readIndex(ls).active).toBe(1);
    ls.setItem(P.INDEX_KEY, JSON.stringify({ active: 2, has2: true, names: ['  Me  ', 'x'.repeat(40)] }));
    const i = P.readIndex(ls); expect(i.active).toBe(2); expect(i.names[0]).toBe('Me'); expect(i.names[1].length).toBe(24);
  });
  it('names: trimmed, 24 characters at most, empty falls back to the default', () => {
    expect(P.cleanName('  Business  ', 2)).toBe('Business'); expect(P.cleanName('', 1)).toBe('Account 1'); expect(P.cleanName('   ', 2)).toBe('Account 2'); expect(P.cleanName('y'.repeat(30), 1)).toHaveLength(24); expect(P.cleanName(null, 2)).toBe('Account 2');
  });
  it('writeIndex round-trips and reports a failed write instead of pretending', () => {
    const ls = mkLS(); const idx = { active: 2, has2: true, names: ['Personal', 'Business'], pendingDelete: false };
    expect(P.writeIndex(ls, idx)).toBe(true); expect(P.readIndex(ls)).toEqual(idx);
    const bad = mkLS({ fail: (k) => k === P.INDEX_KEY }); expect(P.writeIndex(bad, idx)).toBe(false); expect(P.readIndex(bad).active).toBe(1);
  });
});

describe('storage of account 2', () => {
  it('account 2 sees its own app keys (including the net-worth-year rule); other keys are shared; account 1 keys are invisible to it', () => {
    const ls = mkLS(); ls.setItem('rep-v4', 'A1'); ls.setItem('rep-nw-year', 'A1nw'); ls.setItem('rep-theme', 'clay'); ls.setItem('calc.mode', 'sci');
    const sh = P.shim(ls);
    expect(sh.getItem('rep-v4')).toBeNull(); expect(sh.getItem('rep-nw-year')).toBeNull();
    sh.setItem('rep-v4', 'A2'); sh.setItem('rep-nw-year', 'A2nw'); sh.setItem('rep-v4-saved', 'S2');
    expect(ls.getItem('rep-v4')).toBe('A1'); expect(ls.getItem('rep-nw-year')).toBe('A1nw'); /* no cross-contamination */
    expect(sh.getItem('rep-v4')).toBe('A2'); expect(sh.getItem('rep-theme')).toBe('clay'); expect(sh.getItem('calc.mode')).toBe('sci');
    sh.setItem('calc.mode', 'basic'); expect(ls.getItem('calc.mode')).toBe('basic'); /* the calculator is shared */
  });
  it('deleting account 2 removes only its keys: account 1 stays byte-identical', () => {
    const ls = mkLS(); ls.setItem('rep-v4', JSON.stringify(V100)); ls.setItem('rep-v4-saved', '[1]'); ls.setItem('rep-v4-ui', '{"a":1}'); ls.setItem('rep-nw-year', '{"rule":"now"}'); ls.setItem('rep-theme', 'ember');
    const before = JSON.stringify(Array.from(ls._m.entries()));
    const sh = P.shim(ls); sh.setItem('rep-v4', 'B'); sh.setItem('rep-v4-saved', 'B'); sh.setItem('rep-nw-year', 'B'); sh.setItem('rep-v4-safety', 'B');
    expect(P.keysOf(ls).length).toBe(4);
    P.removeAccount2(ls);
    expect(P.keysOf(ls)).toEqual([]); expect(JSON.stringify(Array.from(ls._m.entries()))).toBe(before);
  });
  it('shim length/key list only the visible keys', () => {
    const ls = mkLS(); ls.setItem('rep-v4', 'A1'); ls.setItem('calc.mode', 'x'); const sh = P.shim(ls); sh.setItem('rep-v4', 'A2');
    const ks = []; for (let i = 0; i < sh.length; i++) ks.push(sh.key(i)); expect(ks.sort()).toEqual(['calc.mode', 'rep-v4']);
  });
});
