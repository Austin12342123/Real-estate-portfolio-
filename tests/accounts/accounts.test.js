/* ACC1a unit tests: helpers, client against the LOCAL STAND-IN (never Supabase), per-account storage and the claim (fake-indexeddb). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
import 'fake-indexeddb/auto';
const require = createRequire(import.meta.url);
const A = require('../../data/accounts.js'), STORE = require('../../data/store.js'), SCH = require('../../data/schema.js');
const { createStandIn } = require('../../prototype/accounts-standin/server.js');

describe('helpers', () => {
  it('password rules', () => { expect(A.passwordProblem('short')).toMatch(/12/); expect(A.passwordProblem('passwordpassword')).toMatch(/common/); expect(A.passwordProblem('correct horse battery')).toBe(''); });
  it('gmail', () => { expect(A.isGmail('a@gmail.com')).toBe(true); expect(A.isGmail('a@GoogleMail.com')).toBe(true); expect(A.isGmail('a@example.com')).toBe(false); });
  it('full sign-in vs emailed-code session', () => { expect(A.fullSignin({ method: 'password' })).toBe(true); expect(A.fullSignin({ method: 'oauth' })).toBe(true); expect(A.fullSignin({ method: 'otp' })).toBe(false); expect(A.fullSignin(null)).toBe(false); });
  it('owner freshness is 15 minutes', () => { const s = { method: 'password', signedInAt: 1000 }; expect(A.ownerFresh(s, 1000 + 15 * 60 * 1000)).toBe(true); expect(A.ownerFresh(s, 1001 + 15 * 60 * 1000)).toBe(false); expect(A.ownerFresh({ method: 'otp', signedInAt: 1000 }, 1000)).toBe(false); });
  it('30 days, 15 minute lock, 5 tries then 60 s', () => {
    expect(A.needsFullSignin(0, 5)).toBe(true); expect(A.needsFullSignin(1, 1 + A.FULL_MS)).toBe(false); expect(A.needsFullSignin(1, 2 + A.FULL_MS)).toBe(true);
    expect(A.shouldLock(null, 9e9)).toBe(false); expect(A.shouldLock(0, A.LOCK_MS)).toBe(true); expect(A.shouldLock(0, A.LOCK_MS - 1)).toBe(false);
    let t = null; for (let i = 0; i < 4; i++) t = A.triesAfterFail(t, 100); expect(t.until).toBe(0); t = A.triesAfterFail(t, 100); expect(t.until).toBe(100 + 60000);
  });
  it('a Member name cannot include Owner; perms are exactly the five switches', () => { expect(A.cleanName('The Owner', 'member')).toBe(''); expect(A.cleanName('The Owner', 'owner')).toBe('The Owner'); expect(Object.keys(A.cleanPerms({ assets: false, junk: 1 }))).toEqual(A.PERMS); expect(A.cleanPerms({ assets: false }).assets).toBe(false); });
});

describe('storage namespace and claim', () => {
  const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; }, _m: m }; };
  it('legacy keys are invisible to an account and writes land under its prefix', () => {
    const ls = mkLS(); ls.setItem('rep-v4', '{"houses":[1,2]}'); ls.setItem('rep-v4-ui', 'x'); const sh = A.storageShim(ls, 'u1');
    expect(sh.getItem('rep-v4')).toBeNull(); sh.setItem('rep-v4', 'mine'); expect(ls.getItem('rep-v4')).toBe('{"houses":[1,2]}'); expect(ls.getItem('rep-u1:rep-v4')).toBe('mine'); expect(sh.getItem('rep-v4')).toBe('mine');
    const sh2 = A.storageShim(ls, 'u2'); expect(sh2.getItem('rep-v4')).toBeNull(); /* accounts never mix */
  });
  it('claim copies every legacy key, verifies, never touches the originals, never overwrites', () => {
    const ls = mkLS(); ls.setItem('rep-v4', '{"houses":[1,2,3]}'); ls.setItem('rep-v4-saved', '[]'); ls.setItem('other', 'o');
    expect(A.legacyAssets(ls)).toBe(3); const r = A.claimLocalStorage(ls, 'owner1'); expect(r).toMatchObject({ ok: true, copied: 2 });
    expect(ls.getItem('rep-v4')).toBe('{"houses":[1,2,3]}'); expect(A.storageShim(ls, 'owner1').getItem('rep-v4-saved')).toBe('[]');
    expect(A.claimLocalStorage(ls, 'owner1').already).toBe(true);
    const ls2 = mkLS(); ls2.setItem('rep-v4', 'legacy'); ls2.setItem('rep-u:rep-v4', 'account-already-has-data'); A.claimLocalStorage(ls2, 'u'); expect(ls2.getItem('rep-u:rep-v4')).toBe('account-already-has-data');
  });
  it('IndexedDB claim: copies portfolio, saved and safety copies into the account database; the legacy database is only marked', async () => {
    STORE.setAccount('');
    const p = { v: 22, houses: [], assets: [{ id: 'a' }, { id: 'b' }], meta: SCH.defaultMeta ? SCH.defaultMeta() : {} };
    const leg = STORE.createStore({ locks: null, BroadcastChannel: null }); await leg.open();
    const portfolio = SCH.toV22({ v: 21, g: {}, houses: [{ id: 'a', addr: 'A', price: 100000, rent: 1000 }, { id: 'b', addr: 'B', price: 100000, rent: 1000 }] }, { meta: SCH.defaultMeta(), id: 'current' });
    await leg.load(); const w = await leg.save(portfolio); expect(w).toMatchObject({ ok: true }); await leg.putSaved([{ id: 's1', name: 'x', data: {} }]); const before = await leg.load(); leg.close();
    const r = await STORE.claimStore({ uid: 'owner1' }); expect(r.ok).toBe(true); expect(r.assets).toBe(2);
    STORE.setAccount('owner1'); const mine = STORE.createStore({ locks: null, BroadcastChannel: null }); await mine.open(); const got = await mine.load();
    expect(SCH.hashOf(got.portfolio)).toBe(SCH.hashOf(before.portfolio)); expect((await mine.getSaved()).length).toBe(1); mine.close();
    STORE.setAccount(''); const leg2 = STORE.createStore({ locks: null, BroadcastChannel: null }); await leg2.open(); const after = await leg2.load();
    expect(after.hash).toBe(before.hash); expect(after.rev).toBe(before.rev); expect(await leg2.kvGet('claimedBy')).toBe('owner1'); leg2.close();
    const again = await STORE.claimStore({ uid: 'owner1' }); expect(again.already).toBe(true); /* second claim never overwrites */
    const other = await STORE.claimStore({ uid: 'member9' }); expect(other.ok).toBe(true); /* a different account claiming is a code path the app never offers; it is still a copy only */
    STORE.setAccount('');
  });
  it('with no account the store names are exactly the old ones', async () => { STORE.setAccount(''); expect(STORE.DB_NAME).toBe('rep-v4-store'); });
});

describe('client against the stand-in', () => {
  let si, api, now = Date.now();
  beforeAll(async () => { si = createStandIn({ now: () => now }); await new Promise((r) => si.server.listen(0, '127.0.0.1', r)); api = 'http://127.0.0.1:' + si.server.address().port; });
  afterAll(() => si.server.close());
  const cli = (clock) => A.createClient({ url: api, anonKey: 'k', now: clock || (() => now) });
  it('unreachable server reads as offline, not as a wrong password', async () => { const r = await A.createClient({ url: 'http://127.0.0.1:1', anonKey: 'k' }).signIn('a@b.co', 'x'.repeat(12)); expect(r.offline).toBe(true); });
  it('first account is Owner, second is Member; Gmail refused before any call', async () => {
    const o = cli(); expect((await o.signUp('Austin', 'austin@example.com', 'correct horse battery')).ok).toBe(true); expect((await o.me()).role).toBe('owner');
    const m = cli(); expect((await m.signUp('Pat Owner', 'pat@example.com', 'another long password')).ok).toBe(true); const me = await m.me(); expect(me.role).toBe('member'); expect(me.display_name).toBe('');
    expect((await cli().signUp('G', 'g@gmail.com', 'correct horse battery')).message).toMatch(/Google/);
    expect((await cli().signUp('Dup', 'pat@example.com', 'another long password')).message).toMatch(/Couldn't create/);
  });
  it('wrong password gives one message that does not say whether the email exists', async () => { const a = await cli().signIn('nobody@example.com', 'wrong password!!'), b = await cli().signIn('pat@example.com', 'wrong password!!'); expect(a.message).toBe(b.message); });
  it('a Member can only rename; the database-side rules the stand-in mimics refuse the rest', async () => {
    const m = cli(); await m.signIn('pat@example.com', 'another long password'); expect((await m.renameMe('Pat')).ok).toBe(true); expect((await m.renameMe('Owner Pat')).ok).toBe(false);
    expect((await m.listAccounts()).length).toBe(1); /* a Member reads only their own row */
    expect((await m.admin('suspend', 'x')).ok).toBe(false); expect((await m.sendNotice({ title: 't', body: 'b' })).ok).toBe(false);
  });
  it('notices: everyone vs chosen people, plain text kept as text, reads, take back, owner needs fresh sign-in', async () => {
    const o = cli(), m = cli(); await o.signIn('austin@example.com', 'correct horse battery'); await m.signIn('pat@example.com', 'another long password');
    const people = await o.listAccounts(), pat = people.find((x) => x.email === 'pat@example.com');
    const all = await o.sendNotice({ title: 'Hi <b>x</b>', body: 'body' }); expect(all.ok).toBe(true);
    const some = await o.sendNotice({ title: 'Only me', body: 'b', to: [people.find((x) => x.role === 'owner').uid] }); expect(some.ok).toBe(true);
    const seen = await m.notices(); expect(seen.map((n) => n.title)).toEqual(['Hi <b>x</b>']); expect(seen[0].read).toBe(false);
    expect((await m.markRead(seen[0].id)).ok).toBe(true); expect((await m.notices())[0].read).toBe(true); expect((await o.readCounts())[seen[0].id]).toBe(1);
    expect((await m.markRead(some.id)).ok).toBe(false); /* cannot mark a notice you cannot see */
    expect((await o.sendNotice({ title: '', body: 'b' })).ok).toBe(false); expect((await o.sendNotice({ title: 'x'.repeat(81), body: 'b' })).ok).toBe(false);
    const late = cli(() => now + 16 * 60 * 1000); await late.signIn('austin@example.com', 'correct horse battery'); const stale = cli(() => now + 40 * 60 * 1000); stale.session; /* freshness is measured from the sign-in time */
    expect(o.fresh()).toBe(true); expect(A.ownerFresh({ method: 'password', signedInAt: now }, now + 16 * 60 * 1000)).toBe(false);
    expect((await o.takeBack(all.id)).ok).toBe(true); expect((await m.notices()).length).toBe(0); void pat;
  });
  it('suspend blocks refresh and sign-in; restore brings it back', async () => {
    const o = cli(), m = cli(); await o.signIn('austin@example.com', 'correct horse battery'); await m.signIn('pat@example.com', 'another long password');
    const pat = (await o.listAccounts()).find((x) => x.email === 'pat@example.com'); expect((await o.admin('suspend', pat.uid)).ok).toBe(true);
    expect((await m.refresh()).ok).toBe(false); expect((await cli().signIn('pat@example.com', 'another long password')).ok).toBe(false);
    expect((await o.admin('restore', pat.uid)).ok).toBe(true); expect((await cli().signIn('pat@example.com', 'another long password')).ok).toBe(true);
  });
  it('temporary password: same answer for unknown, works once, only reaches "set a new password", old password works until then', async () => {
    const c = cli(); expect((await c.requestTemp('nobody@example.com')).ok).toBe(true); expect((await c.requestTemp('x@gmail.com')).google).toBe(true);
    await c.requestTemp('pat@example.com'); const code = si.db.sentMail[si.db.sentMail.length - 1].code; expect(code).toMatch(/^\d{8}$/);
    expect((await cli().signIn('pat@example.com', 'another long password')).ok).toBe(true); /* old password still works */
    const t = cli(); const v = await t.signIn('pat@example.com', code); expect(v.mustSetPassword).toBe(true); expect(A.fullSignin(t.session)).toBe(false);
    expect(await t.me()).toBeNull(); expect(await t.notices()).toEqual([]); /* a code session reads nothing */
    expect((await cli().signIn('pat@example.com', code)).ok).toBe(false); /* once */
    expect((await t.setPassword('short', 'pat@example.com')).ok).toBe(false);
    expect((await t.setPassword('a brand new password', 'pat@example.com')).ok).toBe(true); expect(A.fullSignin(t.session)).toBe(true);
    expect((await cli().signIn('pat@example.com', 'another long password')).ok).toBe(false);
  });
  it('delete-me removes a Member; the Owner cannot', async () => {
    const m = cli(); await m.signIn('pat@example.com', 'a brand new password'); expect((await m.deleteMe()).ok).toBe(true); expect((await cli().signIn('pat@example.com', 'a brand new password')).ok).toBe(false);
    const o = cli(); await o.signIn('austin@example.com', 'correct horse battery'); expect((await o.deleteMe()).ok).toBe(false);
  });
  it('passkeys are off where the browser cannot do them (feature detection)', async () => { expect(await A.passkey.supported({})).toBe(false); expect(await A.passkey.supported({ PublicKeyCredential: { isUserVerifyingPlatformAuthenticatorAvailable: async () => false }, crypto: { subtle: {} } })).toBe(false); });
});

describe('claim of both stores (ACC1a review fix)', () => {
  const mk = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
  it('claimStore rejects: marker NOT set, legacy intact, a retry then works and sets it', async () => {
    const ls = mk(); ls.setItem('rep-v4', JSON.stringify({ houses: [{ id: 'a' }] })); ls.setItem('rep-v4-ui', 'ui');
    const bad = await A.claimDevice(ls, 'u1', async () => { throw new Error('idb boom'); });
    expect(bad.ok).toBe(false); expect(bad.step).toBe('indexedDB'); expect(bad.error).toMatch(/idb boom/);
    expect(ls.getItem('rep-u1:__claimed')).toBeNull(); expect(ls.getItem('rep-v4')).toBe(JSON.stringify({ houses: [{ id: 'a' }] })); expect(ls.getItem('rep-v4-ui')).toBe('ui');
    expect(A.legacyAssets(ls)).toBe(1); /* the claim screen would be offered again */
    const bad2 = await A.claimDevice(ls, 'u1', async () => ({ ok: false, error: 'claimed copy does not match' })); expect(bad2.ok).toBe(false); expect(ls.getItem('rep-u1:__claimed')).toBeNull();
    const good = await A.claimDevice(ls, 'u1', async () => ({ ok: true, assets: 1 })); expect(good.ok).toBe(true); expect(ls.getItem('rep-u1:__claimed')).not.toBeNull(); expect(ls.getItem('rep-u1:rep-v4-ui')).toBe('ui');
    expect((await A.claimDevice(ls, 'u1', async () => { throw new Error('not called'); })).already).toBe(true);
  });
  it('real claimStore through claimDevice sets the marker only on success', async () => {
    const ls = mk(); ls.setItem('rep-v4', JSON.stringify({ houses: [] }));
    const r = await A.claimDevice(ls, 'owner-real-1', STORE.claimStore); expect(r.ok).toBe(true); expect(ls.getItem('rep-owner-real-1:__claimed')).not.toBeNull();
  });
});

describe('wipeDevice: never a half-wiped account (ACC1a re-review)', () => {
  const mk = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
  const openDb = (name) => new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  it('ok: database deleted, then the account keys; other accounts untouched', async () => {
    const ls = mk(); ls.setItem('rep-w1:rep-v4', 'a'); ls.setItem('rep-w2:rep-v4', 'b'); ls.setItem('rep-v4', 'legacy'); (await openDb('db-w1')).close();
    expect(await A.wipeDevice({ ls, uid: 'w1', dbName: 'db-w1' })).toBe('ok');
    expect(ls.getItem('rep-w1:rep-v4')).toBeNull(); expect(ls.getItem('rep-w2:rep-v4')).toBe('b'); expect(ls.getItem('rep-v4')).toBe('legacy');
  });
  it('blocked: nothing removed now (keys intact); when the other tab closes the pending delete finishes the wipe and calls onLate', async () => {
    const ls = mk(); ls.setItem('rep-w3:rep-v4', 'a'); const other = await openDb('db-w3'); let late = 0;
    const r = await A.wipeDevice({ ls, uid: 'w3', dbName: 'db-w3', timeoutMs: 300, onLate: () => { late++; } });
    expect(r).toBe('blocked'); expect(ls.getItem('rep-w3:rep-v4')).toBe('a'); expect(late).toBe(0);
    other.close(); await new Promise((ok) => setTimeout(ok, 300));
    expect(late).toBe(1); expect(ls.getItem('rep-w3:rep-v4')).toBeNull();
  });
});
