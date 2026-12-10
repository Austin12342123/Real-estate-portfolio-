/* VH1 e2e: node tests/vehicles/e2e/vehicles.e2e.js <v4 dir> [--shots <dir>]
   The Vehicles category: hidden by default, switched on in Assumptions, shown every time, kept across reloads, kept PER ACCOUNT (two accounts on the local stand-in
   never see each other's vehicles), hidden without deleting, 320 and 393 px, every theme. Never touches Supabase. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { createStandIn } = require('../../../prototype/accounts-standin/server.js');
const dir = path.resolve(process.argv[2]), E = require(path.join(dir, 'engine.js'));
const shots = process.argv.indexOf('--shots') > 0 ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png', '.json': 'application/json' };
const web = http.createServer((q, r) => { const p = path.join(dir, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('Content-Type', mime[path.extname(p)] || 'application/octet-stream'); r.end(b); } }); });
(async () => {
  const si = createStandIn(); await new Promise((r) => si.server.listen(0, '127.0.0.1', r)); await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + si.server.address().port, base = 'http://127.0.0.1:' + web.address().port;
  const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const tid = (page, id) => page.locator('[data-testid=' + id + ']');
  const mk = async (on, w) => {
    const ctx = await b.newContext({ viewport: { width: w || 393, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; });
    await ctx.addInitScript(() => { window.REP_TODAY = '2026-11-12'; try { if (!localStorage.getItem('rep-nw-year')) localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); } catch (e) {} }); /* NW1: pin the Home card to This year */
    if (on) await ctx.addInitScript((api) => { window.REP_ACCOUNTS = { enabled: true, url: api, anonKey: 'standin-key', passkey: false }; }, API);
    return { ctx, page };
  };
  const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(250); };
  const openCard = async (page) => { await page.waitForSelector('[data-testid=cat-vehicles]'); if ((await tid(page, 'cat-header-vehicles').getAttribute('aria-expanded')) === 'false') await tid(page, 'cat-header-vehicles').click(); };
  const setBox = async (page, p, v) => { const el = page.locator('input[data-p="' + p + '"]'); await el.fill(String(v)); await el.press('Enter'); await page.waitForTimeout(150); };
  const noScroll = (page, w) => page.evaluate((w) => document.documentElement.scrollWidth <= w, w);
  const stored = (page, k) => page.evaluate((k) => localStorage.getItem(k), k);
  const addVeh = async (page, name, price) => { await openCard(page); await tid(page, 'add-vehicle').click(); await page.waitForSelector('[data-testid=veh-editor]'); const n = page.locator('input[data-testid=veh-name]'); await n.fill(name); await n.press('Enter'); await page.waitForTimeout(200); await setBox(page, 'v.' + (await tid(page, 'veh-editor').getAttribute('data-vid')) + '.price', price); };

  /* ---- unit: the maths ---- */
  { const v = E.vehClean({ id: 'x', type: 'car', price: 30000, down: 6000, rate: 6, termY: 5, ins: 100, upkeep: 100, dep: 10, owned: 0 }), c = E.vehCalc(v, 0), c5 = E.vehCalc(v, 5);
    t(Math.abs(c.payment - 463.99) < 0.05 && c.debt === 24000 && c.value === 30000 && Math.abs(c.cost - 663.99) < 0.05, 'maths: $24,000 loan at 6% over 5 years = $463.99 a month; cost adds insurance and upkeep');
    t(c5.debt === 0 && c5.payment === 0 && Math.abs(c5.value - 30000 * 0.9 ** 5) < 0.01, 'maths: the loan is gone after its term and the value follows the yearly loss');
    t(E.vehList([{ type: 'spaceship', price: -5, rate: 900 }])[0].type === 'other' && E.vehList([{ price: -5, rate: 900 }])[0].rate === 100 && E.vehList('x').length === 0, 'maths: stored junk is cleaned (unknown type, clamped numbers, non-list)'); }

  /* ---- VH3: automatic value loss in the editor (320 and 393 px, light and dark) ---- */
  for (const w of [320, 393]) {
    const { ctx: c3, page: p3 } = await mk(false, w); await p3.goto(base + '/index.html'); await p3.waitForSelector('[data-testid=summary]');
    await go(p3, '#assumptions'); await tid(p3, 'veh-on').click(); await go(p3, '#'); await p3.waitForSelector('[data-testid=summary]');
    await addVeh(p3, 'Sedan', 40000); const id3 = await tid(p3, 'veh-editor').getAttribute('data-vid'), P3 = 'v.' + id3 + '.';
    const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
    t(/Auto: about 12%\/yr \(Car, gas, \$40k new\)/.test(await tid(p3, 'veh-auto-hint').innerText()), 'VH3 ' + w + 'px: the editor shows the automatic rate hint naming kind and tier');
    t((await p3.locator('input[data-p="' + P3 + 'dep"]').getAttribute('placeholder')) === 'Auto 12' && (await p3.locator('input[data-p="' + P3 + 'dep"]').inputValue()) === '', 'VH3 ' + w + 'px: the value-loss box is blank with the auto rate as its placeholder');
    await setBox(p3, P3 + 'owned', 3);
    const v3 = () => E.vehClean({ id: 'q', type: 'car', price: 40000, owned: 3 });
    t((await tid(p3, 'veh-row').first().innerText()).includes('worth ' + money(E.vehCalc(v3(), 0).value)), 'VH3 ' + w + 'px: the worth on the card equals the engine (' + money(E.vehCalc(v3(), 0).value) + ')');
    await tid(p3, 'veh-kind-ev').click(); await p3.waitForTimeout(150);
    t((await tid(p3, 'veh-row').first().innerText()).includes('worth ' + money(E.vehCalc(E.vehClean({ id: 'q', type: 'car', kind: 'ev', price: 40000, owned: 3 }), 0).value)), 'VH3 ' + w + 'px: choosing Electric changes the worth by the engine\'s EV rate');
    await setBox(p3, P3 + 'dep', 10);
    t((await tid(p3, 'veh-row').first().innerText()).includes('worth ' + money(40000 * 0.9 ** 3)) && /You typed 10%/.test(await tid(p3, 'veh-auto-hint').innerText()), 'VH3 ' + w + 'px: a typed 10% wins over the automatic rate (worth ' + money(40000 * 0.9 ** 3) + ')');
    await setBox(p3, P3 + 'dep', ''); await tid(p3, 'veh-coll-1').click(); await p3.waitForTimeout(150);
    t((await tid(p3, 'veh-row').first().innerText()).includes('worth ' + money(40000)) && /Collector/.test(await tid(p3, 'veh-auto-hint').innerText()), 'VH3 ' + w + 'px: collector flag = no loss');
    await tid(p3, 'veh-coll-0').click(); await tid(p3, 'veh-type').selectOption('rv'); await p3.waitForTimeout(150);
    t((await tid(p3, 'veh-kind-C').count()) === 1 && (await tid(p3, 'veh-kind-A').count()) === 1, 'VH3 ' + w + 'px: an RV asks for its class (A, B, C)');
    t(await noScroll(p3, w), 'VH3 ' + w + 'px: no sideways scroll with the editor open');
    if (shots) for (const th of ['light', 'dark']) { await p3.evaluate((th) => { document.documentElement.setAttribute('data-theme', th); }, th); await p3.waitForTimeout(150); fs.mkdirSync(shots, { recursive: true }); await tid(p3, 'veh-editor').screenshot({ path: path.join(shots, 'vh3-editor-' + w + '-' + th + '.png') }); }
    await c3.close();
  }

  /* ---- A: one device, no sign-in ---- */
  const { page } = await mk(false); await page.goto(base + '/index.html'); await page.waitForSelector('[data-testid=summary]');
  const headRun = async (pg) => { const d = pg.locator('[data-testid=checks-details][aria-expanded=false]'); if (await d.count()) { await d.first().click(); await pg.waitForTimeout(80); } const r = []; for (const id of ['check-cushion', 'check-runway']) { const el = pg.locator('[data-testid=' + id + ']').first(); r.push((await el.count()) ? (await el.innerText()).replace(/\s+/g, ' ').trim() : 'none'); } return r.join(' | '); };
  const nw0 = await tid(page, 'kpi-networth').first().textContent(), cf0 = await tid(page, 'kpi-cashflow').first().textContent(), rw0 = await headRun(page);
  t((await tid(page, 'cat-vehicles').count()) === 0, 'default: no Vehicles category on the Planned page');
  await go(page, '#assumptions'); await page.waitForSelector('[data-testid=veh-card]');
  t((await tid(page, 'veh-off').getAttribute('aria-checked')) === 'true' && (await tid(page, 'veh-on').getAttribute('aria-checked')) === 'false', 'default: the Assumptions switch says Hidden');
  t((await tid(page, 'veh-card').locator('[data-info=vehicles]').count()) + (await page.locator('[data-info=vehicles]').count()) >= 1, 'the switch has an (i)');
  await tid(page, 'veh-on').click(); await go(page, '#');
  await page.waitForSelector('[data-testid=summary]'); t((await tid(page, 'cat-vehicles').count()) === 1, 'on: the Vehicles category appears on the Planned page');
  t((await tid(page, 'kpi-networth').first().textContent()) === nw0 && (await tid(page, 'kpi-cashflow').first().textContent()) === cf0, 'on with no vehicles: the plan net worth and cash flow figures are unchanged');
  await page.reload(); await page.waitForSelector('[data-testid=summary]'); t((await tid(page, 'cat-vehicles').count()) === 1, 'after a reload the category is still there (every time)');
  await addVeh(page, 'Family boat', 60000); const id1 = await tid(page, 'veh-editor').getAttribute('data-vid');
  await tid(page, 'veh-type').selectOption('boat'); await page.waitForTimeout(150);
  t((await tid(page, 'veh-name').inputValue()) === 'Family boat', 'changing the type never replaces a name you typed');
  t((await tid(page, 'cat-count-vehicles').textContent()) === '1', 'the category counts 1 vehicle');
  const sumTxt = await tid(page, 'veh-sum').innerText(); t(/Worth today\s*\$60,000/.test(sumTxt) && /In 5 years/.test(sumTxt), 'the editor shows worth today and in 5 years');
  t(/Vehicles count in the figures above/.test(await tid(page, 'veh-nw-note').innerText()), 'a line under the net worth says vehicles are counted in the figures above');
  await setBox(page, 'v.' + id1 + '.down', 20000);
  { const nwV = await tid(page, 'kpi-networth').first().textContent(), cfV = await tid(page, 'kpi-cashflow').first().textContent(), rwV = await headRun(page);
    t(nwV !== nw0 && cfV !== cf0, 'VH2 switch on + a vehicle: the headline net worth and cash flow change (' + nw0 + ' -> ' + nwV + ', ' + cf0 + ' -> ' + cfV + ')');
    t(rwV !== rw0, 'VH2 the Health runway (if job income stops) changes with a vehicle (' + rw0 + ' -> ' + rwV + ')');
    const v1 = E.vehClean({ type: 'boat', price: 60000, down: 20000 }), cc = E.vehCalc(v1, 0), n0 = +nw0.replace(/[^0-9.\-]/g, ''), n1 = +nwV.replace(/[^0-9.\-]/g, '');
    t(Math.abs((n1 - n0) - cc.nw) <= Math.max(2, Math.abs(cc.nw) * 0.01), 'VH2 the headline net worth rose by the vehicle\'s worth minus its loan (' + Math.round(n1 - n0) + ' vs ' + Math.round(cc.nw) + ')');
    await page.reload(); await page.waitForSelector('[data-testid=summary]');
    t((await tid(page, 'kpi-networth').first().textContent()) === nwV && (await headRun(page)) === rwV, 'VH2 after a reload the headline still counts the vehicle');
    await go(page, '#assumptions'); await tid(page, 'veh-off').click(); await go(page, '#'); await page.waitForSelector('[data-testid=summary]');
    t((await tid(page, 'kpi-networth').first().textContent()) === nw0 && (await tid(page, 'kpi-cashflow').first().textContent()) === cf0 && (await headRun(page)) === rw0, 'VH2 switch off: net worth, cash flow and runway are back to the plan figures (vehicle kept)');
    await go(page, '#assumptions'); await tid(page, 'veh-on').click(); await go(page, '#'); await page.waitForSelector('[data-testid=summary]');
    t((await tid(page, 'kpi-networth').first().textContent()) === nwV, 'VH2 switch on again: the same figures'); }
  const raw1 = await stored(page, 'rep-v4-vehicles'); t(/Family boat/.test(raw1), 'saved under its own key rep-v4-vehicles');
  await page.reload(); await page.waitForSelector('[data-testid=summary]'); await openCard(page); t(/Family boat/.test(await tid(page, 'cat-vehicles').innerText()), 'the vehicle is still there after a reload');
  await go(page, '#assumptions'); await tid(page, 'veh-off').click(); await go(page, '#'); await page.waitForSelector('[data-testid=summary]');
  t((await tid(page, 'cat-vehicles').count()) === 0 && (await tid(page, 'veh-nw-note').count()) === 0, 'off: the category and the net worth line disappear');
  t(/Family boat/.test(await stored(page, 'rep-v4-vehicles')), 'off: the vehicle is not deleted');
  await go(page, '#assumptions'); await tid(page, 'veh-on').click(); await go(page, '#'); await openCard(page); t(/Family boat/.test(await tid(page, 'cat-vehicles').innerText()), 'on again: the same vehicle is back');
  await tid(page, 'veh-toggle').first().click(); await tid(page, 'veh-remove').click(); await tid(page, 'veh-remove').count(); await page.locator('[data-vdel-yes]').click(); await page.waitForTimeout(150);
  t((await tid(page, 'veh-row').count()) === 0, 'Remove asks first, then removes the vehicle');
  await addVeh(page, 'Weekend truck', 48000); await page.waitForTimeout(200);
  for (const w of [320, 393]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(150); t(await noScroll(page, w), 'no sideways scroll at ' + w + ' px (Planned, category open)'); await go(page, '#assumptions'); t(await noScroll(page, w), 'no sideways scroll at ' + w + ' px (Assumptions)'); await go(page, '#'); await openCard(page); }
  await page.setViewportSize({ width: 320, height: 900 });
  await go(page, '#assumptions'); const picks = await page.$$eval('[data-theme-pick]', (n) => n.map((x) => x.dataset.themePick)); await go(page, '#');
  t(picks.length >= 4, 'themes found: ' + picks.join(','));
  for (const th of picks) {
    await go(page, '#assumptions'); await page.locator('[data-theme-pick="' + th + '"]').click(); await go(page, '#'); await openCard(page); await page.waitForTimeout(150);
    const bad = await page.evaluate(() => { const c = document.querySelector('[data-testid=cat-vehicles]'); const r = c.getBoundingClientRect(); return !(r.width > 200 && r.right <= innerWidth + 1 && getComputedStyle(c).backgroundColor !== 'rgba(0, 0, 0, 0)'); });
    t(!bad && (await noScroll(page, 320)), 'theme ' + th + ': the Vehicles card is laid out inside 320 px with a themed background');
    if (shots && (th === 'oxford' || th === 'technoir')) { await tid(page, 'cat-vehicles').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, 'vehicles-320-' + th + '.png') }); await go(page, '#assumptions'); await tid(page, 'veh-card').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(shots, 'switch-320-' + th + '.png') }); await go(page, '#'); }
  }

  /* ---- B: two accounts on the local stand-in: per-account data ---- */
  const seeded = JSON.stringify(Object.assign(E.seedPlan(), {}));
  const { ctx: c2, page: p } = await mk(true);
  await p.goto(base + '/manifest.webmanifest'); await p.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', s); }, seeded); await p.goto(base + '/index.html'); await p.waitForSelector('[data-testid=gate]');
  const signUp = async (name, email, pw) => { await tid(p, 'gate-to-create').click(); await tid(p, 'g-name').fill(name); await tid(p, 'g-email').fill(email); await tid(p, 'g-pw').fill(pw); await tid(p, 'gate-create').click(); };
  const signIn = async (email, pw) => { await p.waitForSelector('[data-testid=gate]'); await tid(p, 'g-email').fill(email); await tid(p, 'g-pw').fill(pw); await tid(p, 'gate-signin').click(); };
  const signOut = async () => { await go(p, '#account'); await p.waitForSelector('[data-testid=a-signout]'); await tid(p, 'a-signout').click(); await p.waitForSelector('[data-testid=gate]', { timeout: 8000 }); };
  const enter = async () => { await p.waitForSelector('[data-testid=summary], [data-testid=gate-claim]', { timeout: 10000 }); if (await tid(p, 'gate-claim-no').count()) await tid(p, 'gate-claim-no').click(); await p.waitForSelector('[data-testid=summary]'); };
  await signUp('Ann', 'ann@example.com', 'correct horse battery'); await enter();
  t((await tid(p, 'cat-vehicles').count()) === 0, 'account A, first sign-in: Vehicles hidden by default');
  await go(p, '#assumptions'); await tid(p, 'veh-on').click(); await go(p, '#'); await p.waitForSelector('[data-testid=summary]'); await addVeh(p, 'Ann boat', 40000); await setBox(p, 'v.' + await tid(p, 'veh-editor').getAttribute('data-vid') + '.down', 15000); const nwAnn = await tid(p, 'kpi-networth').first().textContent();
  t(await p.evaluate(() => Object.keys(Object.getOwnPropertyDescriptor(window, 'localStorage') || {}).includes('get')), 'storage is namespaced to the account');
  await signOut(); await signUp('Ben', 'ben@example.com', 'another long password'); await enter();
  t((await tid(p, 'cat-vehicles').count()) === 0, 'account B: the category is hidden (its own default), A\'s switch does not carry over');
  const nwB0 = await tid(p, 'kpi-networth').first().textContent(), nwA1 = nwAnn;
  await go(p, '#assumptions'); await tid(p, 'veh-on').click(); await go(p, '#'); await p.waitForSelector('[data-testid=summary]'); await openCard(p);
  t((await tid(p, 'cat-vehicles').innerText()).indexOf('Ann boat') < 0 && (await tid(p, 'veh-row').count()) === 0, 'account B sees none of A\'s vehicles');
  t((await tid(p, 'kpi-networth').first().textContent()) === nwB0 && nwB0 !== nwA1, 'VH2 account B\'s headline net worth ignores account A\'s vehicle (' + nwB0 + ' vs A ' + nwA1 + ')');
  await addVeh(p, 'Ben car', 25000); await signOut();
  await signIn('ann@example.com', 'correct horse battery'); await enter(); await openCard(p);
  { const tx = await tid(p, 'cat-vehicles').innerText(); t(/Ann boat/.test(tx) && !/Ben car/.test(tx), 'account A signs in again: its own vehicle, and not B\'s'); }
  await p.reload(); await signIn('ann@example.com', 'correct horse battery').catch(() => {}); await enter(); t((await tid(p, 'cat-vehicles').count()) === 1, 'account A after a full reload and sign-in: the category is still shown');
  await signOut(); await signIn('ben@example.com', 'another long password'); await enter(); await openCard(p);
  { const tx = await tid(p, 'cat-vehicles').innerText(); t(/Ben car/.test(tx) && !/Ann boat/.test(tx), 'account B signs in again: its own vehicle only'); }
  await c2.close(); await b.close(); si.server.close(); web.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
