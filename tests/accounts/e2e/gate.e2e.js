/* ACC1a e2e: node tests/accounts/e2e/gate.e2e.js <v4 dir>
   Runs the real app against the LOCAL STAND-IN (prototype/accounts-standin/server.js), never Supabase. Checks: gate OFF by default (nothing changes),
   gate ON: sign-up / sign-in screens, Owner claim of the device portfolio (copied, original untouched), a Member never sees the legacy portfolio,
   notices (Owner sends, Member bell + read), "Confirm it's you" after 15 minutes, suspend, temporary-password flow, 320 px. Passkeys are not exercised (need a device). */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { createStandIn } = require('../../../prototype/accounts-standin/server.js');
const dir = process.argv[2], E = require(path.join(dir, 'engine.js'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png' };
const web = http.createServer((q, r) => { const p = path.join(dir, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('Content-Type', mime[path.extname(p)] || 'text/plain'); r.end(b); } }); });
const portfolio = () => ({ v: 21, g: Object.assign({}, E.GDEF), p: E.samplePersonal(), orderV: 2, added: E.ADDITIONS.map((a) => a.key), houses: [E.newAsset('house', 'conv30', { id: 'a1', addr: 'One', price: 200000, rent: 2400 }), E.newAsset('house', 'conv30', { id: 'a2', addr: 'Two', price: 250000, rent: 2600 })] });
(async () => {
  const si = createStandIn(); await new Promise((r) => si.server.listen(0, '127.0.0.1', r)); await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + si.server.address().port, base = 'http://127.0.0.1:' + web.address().port;
  const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const seeded = JSON.stringify(portfolio());
  const mkPage = async (on, w) => {
    const ctx = await b.newContext({ viewport: { width: w || 393, height: 900 } }), page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; });
    if (on) await ctx.addInitScript((api) => { window.REP_ACCOUNTS = { enabled: true, url: api, anonKey: 'standin-key', passkey: false }; }, API);
    await page.goto(base + '/manifest.webmanifest'); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', s); }, seeded);
    return { ctx, page };
  };
  const tid = (page, id) => page.locator('[data-testid=' + id + ']');
  const lsAll = async (page) => { const st = await page.context().storageState(); const o = st.origins.find((x) => x.origin === base); return o ? o.localStorage : []; }; /* the REAL localStorage, seen from outside the page */
  const realLS = async (page, k) => { const e = (await lsAll(page)).find((x) => x.name === k); return e ? e.value : null; };
  const signUp = async (page, name, email, pw) => { await tid(page, 'gate-to-create').click(); await tid(page, 'g-name').fill(name); await tid(page, 'g-email').fill(email); await tid(page, 'g-pw').fill(pw); await tid(page, 'gate-create').click(); };
  const signIn = async (page, email, pw) => { await page.waitForSelector('[data-testid=gate]'); await tid(page, 'g-email').fill(email); await tid(page, 'g-pw').fill(pw); await tid(page, 'gate-signin').click(); };

  /* 1. OFF by default: no gate, no account UI */
  { const { page } = await mkPage(false); await page.goto(base + '/index.html'); await page.waitForSelector('[data-testid=summary]'); /* main collapses the asset lists (DC1): wait for the summary, not a row */
    t(!(await page.$('[data-testid=gate]')) && !(await page.$('[data-testid=bell]')), 'gate off by default: app opens, no gate, no bell');
    await page.evaluate(() => { location.hash = '#assumptions'; }); await page.waitForTimeout(300);
    t(!(await page.$('[data-testid=acct-settings]')), 'gate off: no Account entries in Settings'); }

  /* 2. ON: Owner (first account) */
  const own = await mkPage(true), op = own.page; await op.goto(base + '/index.html'); await op.waitForSelector('[data-testid=gate]');
  t(!(await op.$('[data-testid=ledger-row]')), 'gate on: portfolio not shown before sign-in');
  t((await tid(op, 'gate-privacy').textContent()).includes('Never sold'), 'gate shows the privacy line');
  await signUp(op, 'Gmail Person', 'x@gmail.com', 'correct horse battery'); t((await tid(op, 'gate-err').textContent()).includes('Continue with Google'), 'Gmail password sign-up refused with the Google message');
  await tid(op, 'g-email').fill('austin@example.com'); await tid(op, 'g-pw').fill('short'); await tid(op, 'gate-create').click(); t((await tid(op, 'gate-err').textContent()).includes('12'), 'password under 12 refused');
  await tid(op, 'g-name').fill('Austin'); await tid(op, 'g-email').fill('austin@example.com'); await tid(op, 'g-pw').fill('correct horse battery'); await tid(op, 'gate-create').click();
  await op.waitForSelector('[data-testid=gate-claim]', { timeout: 6000 }).catch(async () => { console.log('SCREEN: ' + (await op.innerText('#app')).slice(0, 300)); }); t((await op.locator('[data-testid=gate-claim] p').first().textContent()).includes('2 assets'), 'Owner is offered the device portfolio (2 assets)');
  await tid(op, 'gate-claim-yes').click(); await op.waitForSelector('[data-testid=summary]');
  t(/2 homes/.test(await op.locator('body').innerText()), 'claimed portfolio opens in the app (2 homes)');
  t(await op.evaluate(() => typeof Object.getOwnPropertyDescriptor(window, 'localStorage').get === 'function'), 'storage is namespaced to the account after sign-in');
  t((await realLS(op, 'rep-v4')) === seeded, 'the original rep-v4 key on the device is untouched byte for byte');
  t((await lsAll(op)).some((x) => /^rep-.*:rep-v4$/.test(x.name)), 'a copy exists under the account prefix');
  t((await tid(op, 'bell').count()) === 1, 'bell shown on the top bar');
  await op.evaluate(() => { location.hash = '#account'; }); await op.waitForSelector('[data-testid=acct-signin]'); t((await tid(op, 'acct-signin').textContent()).includes('Owner'), 'Account page: Sign-in shows Owner');
  t((await tid(op, 'acct-backups').count()) === 1 && (await tid(op, 'a-owner').count()) === 1, 'Account page: Backups and Accounts entries (Owner)');
  await op.evaluate(() => { location.hash = '#assumptions'; }); await op.waitForSelector('[data-testid=acct-settings]'); t((await tid(op, 'set-accounts').count()) === 1, 'Settings has Sign-in, Backups, Accounts entries');

  /* 3. Member on the same device (separate browser profile with the same legacy data): no claim, never sees it */
  const mem = await mkPage(true), mp = mem.page; await mp.goto(base + '/index.html'); await mp.waitForSelector('[data-testid=gate]');
  await signUp(mp, 'Pat Member', 'pat@example.com', 'another long password');
  await mp.waitForSelector('[data-testid=bell]', { timeout: 8000 }); t(!(await mp.$('[data-testid=gate-claim]')), 'Member is offered no claim');
  const memData = await mp.evaluate(() => { try { return JSON.parse(localStorage.getItem('rep-v4') || 'null'); } catch (e) { return 'x'; } });
  t(!memData || !(memData.houses || []).some((h) => h.addr === 'One'), 'Member never receives the device Owner portfolio');
  t((await realLS(mp, 'rep-v4')) === seeded, 'the legacy key stays locked and unchanged on the Member sign-in');

  /* 4. Notices */
  await op.evaluate(() => { location.hash = '#owner'; }); await op.waitForSelector('[data-testid=notice-form]');
  await tid(op, 'n-title').fill('Hello <b>all</b>'); await tid(op, 'n-body').fill('Line one\nLine <i>two</i>'); await tid(op, 'n-preview').click();
  t((await tid(op, 'n-send').textContent()).includes('2 people'), 'send button says how many people get it');
  await tid(op, 'n-send').click(); await op.waitForSelector('[data-testid=sent-notice]'); t(/read by 0/.test(await tid(op, 'sent-notice').first().textContent()), 'Owner sees the sent notice with 0 reads');
  await mp.reload(); await signIn(mp, 'pat@example.com', 'another long password');
  await mp.waitForSelector('[data-testid=bell]'); await mp.waitForFunction(() => (document.querySelector('[data-testid=bell-n]') || {}).textContent === '1', null, { timeout: 5000 }).catch(() => {});
  t((await tid(mp, 'bell-n').textContent()) === '1', 'Member bell shows 1 unread');
  await tid(mp, 'bell').click(); await mp.waitForSelector('[data-testid=notice]'); await mp.locator('[data-testid=notice] button').first().click();
  const body = await tid(mp, 'notice-body').innerHTML(); t(body.includes('&lt;i&gt;two&lt;/i&gt;') && !body.includes('<i>'), 'notice text is shown as plain text, never as page code');
  await mp.evaluate(() => { location.hash = '#'; }); await mp.waitForTimeout(500); t((await tid(mp, 'bell-n').textContent()) === '', 'bell clears after reading');
  await mp.evaluate(() => { location.hash = '#owner'; }); await mp.waitForTimeout(400); t(!(await tid(mp, 'notice-form').count()), 'Member cannot open the Owner screen');

  /* 5. Confirm it's you after 15 minutes, then suspend */
  await fetch(API + '/__standin/age', { method: 'POST', body: JSON.stringify({ ms: 16 * 60 * 1000 }) });
  await op.evaluate(() => { location.hash = '#assumptions'; }); await op.evaluate(() => { location.hash = '#owner'; }); await op.waitForSelector('[data-testid=acct-card]');
  const patCard = op.locator('[data-testid=acct-card]', { hasText: 'pat@example.com' }); await patCard.locator('[data-ac=sel]').click(); await op.waitForSelector('[data-testid=acct-suspend]');
  await tid(op, 'acct-suspend').click(); await op.waitForSelector('[data-testid=acct-reauth]'); t(true, 'an Owner change after 15 minutes asks "Confirm it\'s you"');
  await tid(op, 'a-reauth').fill('wrong password here'); await tid(op, 'acct-reauth-go').click(); await op.waitForTimeout(300); t((await tid(op, 'acct-reauth').count()) === 1, 'wrong password does not confirm');
  await tid(op, 'a-reauth').fill('correct horse battery'); await tid(op, 'acct-reauth-go').click(); await op.waitForTimeout(400);
  await op.waitForSelector('[data-testid=acct-suspend]'); await tid(op, 'acct-suspend').click(); await op.waitForTimeout(600);
  const sp = await mkPage(true); await sp.page.goto(base + '/index.html'); await signIn(sp.page, 'pat@example.com', 'another long password');
  await sp.page.waitForSelector('[data-testid=gate-err]'); t(!(await sp.page.$('[data-testid=bell]')), 'a suspended account cannot sign in');

  /* 6. Forgot password */
  const fp = await mkPage(true), f = fp.page; await f.goto(base + '/index.html'); await f.waitForSelector('[data-testid=gate]');
  await tid(f, 'gate-forgot').click(); await tid(f, 'g-email').fill('nobody@example.com'); await tid(f, 'gate-forgot-send').click(); const a1 = await tid(f, 'gate-forgot-note').textContent();
  await f.reload(); await f.waitForSelector('[data-testid=gate]'); await tid(f, 'gate-forgot').click(); await tid(f, 'g-email').fill('austin@example.com'); await tid(f, 'gate-forgot-send').click(); const a2 = await tid(f, 'gate-forgot-note').textContent();
  t(a1 === a2 && a1.includes('temporary password is on its way'), 'Forgot password gives the same answer for unknown and known emails');
  const mail = await (await fetch(API + '/__standin/mail')).json(), code = mail[mail.length - 1].code; t(/^\d{8}$/.test(code), 'temporary password is an 8-digit code');
  await tid(f, 'g-email').fill('austin@example.com'); await tid(f, 'g-code').fill(code); await tid(f, 'gate-temp-go').click(); await f.waitForSelector('[data-testid=gate-newpw-go]'); t(true, 'the temporary password goes straight to "Set a new password"');
  await tid(f, 'g-pw').fill('brand new long password'); await tid(f, 'g-pw2').fill('brand new long password'); await tid(f, 'gate-newpw-go').click();
  await f.waitForSelector('[data-testid=gate-claim], [data-testid=bell]'); t(true, 'the new password signs in');

  /* 6b. Delete my account (Member, from the Account page): confirm, then the account is gone and cannot sign in again */
  { const { page: dp } = await mkPage(true); await dp.goto(base + '/index.html'); await dp.waitForSelector('[data-testid=gate]'); await signUp(dp, 'Dee', 'dee@example.com', 'delete me please 1');
    await dp.waitForSelector('[data-testid=bell]', { timeout: 8000 }); await dp.evaluate(() => { location.hash = '#account'; }); await dp.waitForSelector('[data-testid=a-delete]');
    await tid(dp, 'a-delete').click(); await dp.waitForSelector('[data-testid=acct-confirm]'); await tid(dp, 'acct-confirm-yes').click(); await dp.waitForSelector('[data-testid=gate]', { timeout: 8000 });
    t(true, 'Delete my account: confirmed, then back at the sign-in gate');
    await signIn(dp, 'dee@example.com', 'delete me please 1'); await dp.waitForSelector('[data-testid=gate-err]'); t(!(await dp.$('[data-testid=bell]')), 'a deleted account cannot sign in again'); }

  /* 6c. Sign out and remove my data: a backup file is saved first, then the account's data is gone from the device */
  { const { page: wp } = await mkPage(true); await wp.goto(base + '/index.html'); await wp.waitForSelector('[data-testid=gate]'); await signUp(wp, 'Wes', 'wes@example.com', 'wipe my data please 1');
    await wp.waitForSelector('[data-testid=bell]', { timeout: 8000 }); await wp.evaluate(() => { location.hash = '#account'; }); await wp.waitForSelector('[data-testid=a-wipe]');
    await tid(wp, 'a-wipe').click(); await wp.waitForSelector('[data-testid=acct-confirm]'); const dl = wp.waitForEvent('download', { timeout: 8000 }); await tid(wp, 'acct-confirm-yes').click();
    t(/portfolio-backup.*\.json$/.test((await dl).suggestedFilename()), 'Sign out and remove my data saves a backup file first');
    await wp.waitForSelector('[data-testid=gate]', { timeout: 8000 }); t(!(await lsAll(wp)).some((x) => /^rep-[0-9a-f-]{8,}:/.test(x.name)), 'the account\'s keys are gone from the device after removing my data'); }

  /* 6d. A failed backup aborts the wipe and the delete: nothing removed, still signed in, plain message */
  { const { page: fp2 } = await mkPage(true); await fp2.goto(base + '/index.html'); await fp2.waitForSelector('[data-testid=gate]'); await signUp(fp2, 'Fay', 'fay@example.com', 'backup fails please 1');
    await fp2.waitForSelector('[data-testid=bell]', { timeout: 8000 }); await fp2.evaluate(() => { location.hash = '#account'; }); await fp2.waitForSelector('[data-testid=a-wipe]');
    await fp2.evaluate(() => { URL.createObjectURL = () => { throw new Error('no blobs'); }; }); const before = (await lsAll(fp2)).filter((x) => /^rep-[0-9a-f-]{8,}:/.test(x.name)).length;
    await tid(fp2, 'a-wipe').click(); await fp2.waitForSelector('[data-testid=acct-confirm]'); await tid(fp2, 'acct-confirm-yes').click(); await fp2.waitForTimeout(500);
    t(/nothing was removed/i.test(await fp2.locator('body').innerText()) && !!(await fp2.$('[data-testid=a-signout]')), 'wipe aborts with a plain message when the backup cannot be saved');
    t((await lsAll(fp2)).filter((x) => /^rep-[0-9a-f-]{8,}:/.test(x.name)).length >= before && before > 0, 'nothing was removed from the device after the failed backup');
    await tid(fp2, 'a-delete').click(); await fp2.waitForSelector('[data-testid=acct-confirm]'); await tid(fp2, 'acct-confirm-yes').click(); await fp2.waitForTimeout(500);
    t(/not deleted/i.test(await fp2.locator('body').innerText()) && !!(await fp2.$('[data-testid=a-signout]')), 'delete aborts when the backup cannot be saved'); }

  /* 7. 320 px */
  const nar = await mkPage(true, 320); await nar.page.goto(base + '/index.html'); await nar.page.waitForSelector('[data-testid=gate]');
  t(await nar.page.evaluate(() => document.documentElement.scrollWidth <= 320), 'gate has no horizontal scroll at 320 px');
  await b.close(); si.server.close(); web.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
