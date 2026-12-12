/* PFP1 unit tests: the account picture helpers in data/profiles.js. Run: npx vitest run tests/pfp1 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const P = require('../../data/profiles.js');
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; }, _m: m }; };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
describe('avatar storage', () => {
  it('has twelve distinct built-in pictures with ids, names and drawings', () => {
    expect(P.BASE.length).toBe(12);
    expect(new Set(P.BASE.map((b) => b.id)).size).toBe(12);
    P.BASE.forEach((b) => expect(P.avatarSvg(b.id)).toMatch(/^<svg /));
    expect(P.avatarSvg('nope')).toBe('');
  });
  it('nothing stored reads as null and reading writes nothing', () => { const ls = mkLS(); expect(P.getAvatar(ls)).toBeNull(); expect(ls.length).toBe(0); });
  it('stores a built-in or a photo and reads it back; rejects bad ids and non-image data', () => {
    const ls = mkLS();
    expect(P.setAvatar(ls, { t: 'b', id: 'a3' })).toBe(true); expect(P.getAvatar(ls)).toEqual({ t: 'b', id: 'a3' });
    expect(P.setAvatar(ls, { t: 'p', u: PNG })).toBe(true); expect(P.getAvatar(ls)).toEqual({ t: 'p', u: PNG });
    expect(P.setAvatar(ls, { t: 'b', id: 'zz' })).toBe(false);
    expect(P.setAvatar(ls, { t: 'p', u: 'javascript:alert(1)' })).toBe(false);
    expect(P.setAvatar(ls, { t: 'p', u: 'data:text/html;base64,AAAA' })).toBe(false);
    expect(P.getAvatar(ls)).toEqual({ t: 'p', u: PNG });
  });
  it('a stored value too big or tampered with is ignored', () => {
    const ls = mkLS();
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(P.MAX_STORED_CHARS);
    expect(P.setAvatar(ls, { t: 'p', u: big })).toBe(false);
    ls.setItem(P.AVATAR_KEY, JSON.stringify({ t: 'p', u: big })); expect(P.getAvatar(ls)).toBeNull();
    ls.setItem(P.AVATAR_KEY, 'not json'); expect(P.getAvatar(ls)).toBeNull();
  });
  it('a failed write says false', () => { const ls = mkLS(); ls.setItem = () => { throw new Error('quota'); }; expect(P.setAvatar(ls, { t: 'b', id: 'a1' })).toBe(false); });
  it('clear removes it', () => { const ls = mkLS(); P.setAvatar(ls, { t: 'b', id: 'a1' }); expect(P.clearAvatar(ls)).toBe(true); expect(P.getAvatar(ls)).toBeNull(); });
  it('each account has its own picture: Account 2 sits under the prefix, Account 1 is untouched', () => {
    const raw = mkLS(), sh = P.shim(raw);
    expect(P.isAppKey(P.AVATAR_KEY)).toBe(true);
    P.setAvatar(raw, { t: 'b', id: 'a1' }); P.setAvatar(sh, { t: 'b', id: 'a7' });
    expect(P.getAvatar(raw)).toEqual({ t: 'b', id: 'a1' }); expect(P.getAvatar(sh)).toEqual({ t: 'b', id: 'a7' });
    expect(raw._m.has(P.PREFIX + P.AVATAR_KEY)).toBe(true);
    P.removeAccount2(raw); expect(P.getAvatar(sh)).toBeNull(); expect(P.getAvatar(raw)).toEqual({ t: 'b', id: 'a1' });
  });
});
describe('upload size cap and crop', () => {
  it('accepts up to 8 MB, rejects over, empty, and non-images, with plain messages', () => {
    expect(P.checkUpload({ size: 1000, type: 'image/jpeg' })).toBe('');
    expect(P.checkUpload({ size: 8 * 1024 * 1024, type: 'image/png' })).toBe('');
    expect(P.checkUpload({ size: 8 * 1024 * 1024 + 1, type: 'image/png' })).toMatch(/too big.*8 MB/);
    expect(P.checkUpload({ size: 10, type: 'application/pdf' })).toMatch(/not a picture/);
    expect(P.checkUpload({ size: 0, type: 'image/png' })).toMatch(/empty/);
    expect(P.checkUpload(null)).toMatch(/Could not read/);
  });
  it('crops the centred square', () => {
    expect(P.cropSquare(400, 200)).toEqual({ sx: 100, sy: 0, s: 200 });
    expect(P.cropSquare(200, 301)).toEqual({ sx: 0, sy: 50, s: 200 });
    expect(P.cropSquare(0, 0).s).toBe(1);
  });
  it('initial of the name', () => { expect(P.initialOf('  maria')).toBe('M'); expect(P.initialOf('')).toBe('?'); expect(P.initialOf('Account 2')).toBe('A'); });
});
