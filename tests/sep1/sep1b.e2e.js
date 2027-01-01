/* SEP1 round 2 in the browser: a bought asset stays in Planned and is copied to Real; Load my Real homes into Planned; samples leave Real alone; plan figures read as estimates. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/sep1/sep1b.e2e.js [shotDir]
   V4_DIR=<folder> runs it against another build (RED proof). Sizes 320 and 390 px, light and dark for the money checks. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = process.env.V4_DIR || path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const SHOTS = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' :: ' + x)); if (!c) fails++; };
const home = (o) => E.newHouse(Object.assign({ id: 'mine', addr: '12 Real St, Atlanta, GA 30310', status: 'owned', type: 'house', price: 900000, dp: 40, rate: 6.5, term: 360, loanId: 'custom', rent: 9000, tax: 500, ins: 200, paid: 24 }, o));
const plan0 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.houses = S.houses.slice(0, 5); S.v = DATA_V; return S; };
const ym = (d) => { const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() + d); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0'); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, scheme] of [[320, 'light'], [320, 'dark'], [390, 'light'], [390, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, colorScheme: scheme, serviceWorkers: 'block' });
    const page = await ctx.newPage(), errs = [], tag = w + ' ' + scheme + ': ';
    page.on('pageerror', (e) => errs.push(String(e)));
    page.setDefaultTimeout(8000);
    const open = async (hash) => { await page.goto(base + '/index.html?y=' + Math.random() + (hash || '')); await page.waitForSelector('#app *'); await page.waitForTimeout(400); };
    const boot = async (S, hash) => {
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
      await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S);
      await open(hash);
    };
    const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(400); };
    const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const txt = async (id) => { const n = page.locator(`[data-testid="${id}"]`).first(); return (await n.count()) ? (await n.innerText()).replace(/\s+/g, ' ').trim() : ''; };
    const tap = async (sel) => { const n = page.locator(sel).first(); if (!(await n.count())) return false; await n.click(); await page.waitForTimeout(300); return true; };
    const fits = async (m) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no sideways scroll: ' + m);
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}-${w}-${scheme}.png` }); };
    const own = (S) => S.houses.filter((h) => h.status === 'owned'), plan = (S) => S.houses.filter((h) => h.status !== 'owned');
    try {
      /* SEP-12: Owned on a planned asset */
      const S0 = plan0(), id = S0.houses[1].id;
      await boot(S0); const nw0 = await txt('nw-planend'), order = plan(await st()).map((h) => h.id);
      await go('#house-' + id); await tap('[data-status=owned]');
      let S = await st(), c = own(S)[0];
      ok(own(S).length === 1 && c.addr === S0.houses[1].addr && plan(S).map((h) => h.id).join() === order.join(), tag + 'SEP-12 marking it bought puts one copy on Real and leaves the planned list as it was', JSON.stringify(S.houses.map((h) => h.id + ' ' + h.status)));
      ok(/on Real now.*stays in Planned/.test(await txt('undo-banner')), tag + 'SEP-12 a toast says so, with Undo', await txt('undo-banner'));
      ok(/on Real too/.test(await txt('on-both')), tag + 'SEP-12 the planned page says it is on Real too');
      await page.locator('[data-testid=on-both]').first().scrollIntoViewIfNeeded().catch(() => 0); await fits('asset page'); await shot('bought');
      ok(await tap('[data-undo]'), tag + 'SEP-12 Undo is there');
      S = await st(); ok(!own(S).length && plan(S).length === 5, tag + 'SEP-12 Undo takes the copy off Real');
      await go('#house-' + id); await tap('[data-status=owned]'); await tap('[data-status=owned]');
      S = await st(); ok(own(S).length === 1 && /^#?(h\/|house-)/.test((await page.evaluate(() => location.hash))) && (await page.evaluate(() => location.hash)).includes(own(S)[0] ? own(S)[0].id : '?'), tag + 'SEP-12 tapping Owned again adds nothing and opens the one on Real', await page.evaluate(() => location.hash));
      await go(''); ok((await txt('nw-planend')) === nw0 && !!nw0, tag + 'SEP-12 no Planned figure moved', nw0 + ' vs ' + (await txt('nw-planend')));
      if (own(S)[0]) { await go('#house-' + own(S)[0].id); await tap('[data-status=planned]'); }
      S = await st(); ok(!own(S).length && plan(S).length === 5, tag + 'SEP-12 Planned on the Real copy takes it off Real; the plan still has it once');
      /* a pinned month that has come */
      const P = plan0(); Object.assign(P.houses[2], { buyFix: true, buyYm: ym(-2), buyPin: ym(-2), buyIn: 0 }); Object.assign(P.houses[3], { buyFix: true, buyYm: ym(3), buyPin: ym(3), buyIn: 3 });
      await boot(P); S = await st(); c = own(S)[0];
      ok(own(S).length === 1 && c.addr === P.houses[2].addr && c.paid === 2 && c.boughtOn === ym(-2) + '-01' && plan(S).length === 5, tag + 'SEP-12 a pinned buy month that has come copies it to Real, bought that month', JSON.stringify(own(S).map((h) => [h.addr, h.paid, h.boughtOn])));
      await shot('due'); ok(/reached its buy month/.test(await txt('undo-banner')), tag + 'SEP-12 and says so', await txt('undo-banner'));
      await page.waitForTimeout(300); await open(); S = await st(); ok(own(S).length === 1, tag + 'SEP-12 opening the app again adds no second copy');
      await boot(P); await tap('[data-undo]'); await page.waitForTimeout(300); await open(); S = await st(); ok(!own(S).length && plan(S).length === 5, tag + 'SEP-12 after Undo it does not come back by itself');
      /* SEP-13 */
      const R = plan0(); R.houses.unshift(home(), home({ id: 'm2', addr: '14 Real St, Atlanta, GA 30310' }), home({ id: 'm3', addr: R.houses[0].addr }));
      await boot(R); const before = await st(); ok(await tap('[data-testid=load-real]'), tag + 'SEP-13 Planned offers Load my Real homes into Planned');
      const box = await txt('load-real-box'); ok(/12 Real St/.test(box) && /14 Real St/.test(box) && /Add all 2/i.test(box) && /1 already in Planned is left out/.test(box), tag + 'SEP-13 the preview names what is added and what is left out', box);
      S = await st(); ok(S.houses.length === before.houses.length, tag + 'SEP-13 the preview adds nothing');
      await page.locator('[data-testid=load-real-yes]').scrollIntoViewIfNeeded().catch(() => 0);
      const prim = await page.evaluate(() => [...document.querySelectorAll('.btn:not(.plain):not(.ghost):not(.danger):not(.danger-o):not(.reorderbtn):not(.chip)')].filter((n) => n.offsetWidth).map((n) => n.textContent)); ok(prim.length === 1, tag + 'SEP-13 Add is the only primary button on the page', prim.join('|'));
      const hs = await page.locator('[data-testid=load-real-box] .btn').evaluateAll((a) => a.map((n) => n.getBoundingClientRect().height)); ok(hs.length === 2 && hs.every((h) => h >= 43.5), tag + 'SEP-13 both buttons are 44px', hs.join());
      await fits('preview'); await shot('loadreal'); await tap('[data-testid=load-real-yes]');
      S = await st(); ok(plan(S).length === 7 && plan(S).slice(5).map((h) => h.realId).join() === 'mine,m2' && JSON.stringify(S.houses.slice(0, before.houses.length)) === JSON.stringify(before.houses), tag + 'SEP-13 two planned copies at the end; everything before them is unchanged', JSON.stringify(S.houses.map((h) => h.id)));
      ok(/Added 2 assets from Real/.test(await txt('undo-banner')) && !(await page.locator('[data-testid=load-real]').count()), tag + 'SEP-13 toast shown; the row goes away when nothing is left to add'); await shot('loaded');
      await tap('[data-undo]'); S = await st(); ok(S.houses.length === before.houses.length, tag + 'SEP-13 Undo takes the copies out');
      /* SEP-5 */
      await boot(R, '#assumptions'); for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
      const now = own(await st()); await page.click('[data-testid=load-realistic]'); await page.waitForTimeout(150); await page.locator('[role=alertdialog] .btn').first().click(); await page.waitForTimeout(400);
      S = await st(); ok(now.length === 3 && JSON.stringify(own(S)) === JSON.stringify(now) && plan(S).length === E.seed().houses.length, tag + 'SEP-5 a loaded sample leaves Real as it was', JSON.stringify(own(S).map((h) => h.id)));
      /* SEP-11: every page that shows plan money */
      const BAD = /your own pocket|cash calls|still needs? an account|Account it goes/i;
      for (const h of ['', '#finances', '#refi', '#money', '#timeline', '#house-' + plan(S)[0].id]) { await go(h); await page.evaluate(() => document.querySelectorAll('#app [data-coll][aria-expanded=false]').forEach((n) => n.click())); await page.waitForTimeout(200); const t = await page.locator('#app').innerText(), m = BAD.exec(t); ok(!m, tag + 'SEP-11 ' + (h || 'Planned') + ' shows estimates, not charges', m && t.slice(Math.max(0, m.index - 60), m.index + 60)); await fits(h || 'Planned'); if (h === '#finances') { ok(/^Estimated cash the plan needs from outside the trust: \$/.test(await txt('funding-line')), tag + 'SEP-11 funding line', await txt('funding-line')); await page.locator('[data-testid=ym-est]').scrollIntoViewIfNeeded().catch(() => 0); await shot('finances'); } if (h === '#refi') { ok(/estimate from your plan/.test(await txt('rf-money-note')), tag + 'SEP-11 Refinances note'); await page.locator('[data-testid=rf-money-note]').scrollIntoViewIfNeeded().catch(() => 0); await shot('refi'); } }
      ok(!(await page.locator('[data-mn-pick],[data-testid=mn-planned]').count()), tag + 'SEP-11 no account pickers');
    } catch (e) { ok(false, tag + 'ran to the end', String(e).slice(0, 300)); }
    ok(!errs.length, tag + 'no page errors', errs.join(' | ').slice(0, 300));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
