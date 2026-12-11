/* ACC2 stale-tab guard: a second tab that still shows "no second account" must not write over Account 2's data.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/acc2/stale.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const T = (id) => '[data-testid=' + id + ']';
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const A = await ctx.newPage(), B = await ctx.newPage();
  for (const p of [A, B]) { p.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; }); }
  await A.goto(base + '/index.html?tl_coach=0&y=1'); await A.waitForSelector(T('page-tabs'));
  await B.goto(base + '/index.html?tl_coach=0&y=2'); await B.waitForSelector(T('page-tabs'));
  /* tab A (the one holding the save lock) creates Account 2 from the example plan; tab B still shows "no second account" */
  await A.click(T('acct-switch')); await A.waitForSelector(T('acct-menu')); await A.click(T('acct-opt-add'));
  await A.waitForSelector(T('acct-add-box'));
  await Promise.all([A.waitForNavigation({ timeout: 8000 }), A.click(T('acct-add-example'))]); await A.waitForSelector(T('page-tabs'));
  await A.waitForTimeout(1500);
  const raw = (p) => p.evaluate(() => localStorage.getItem('rep-acct2:rep-v4'));
  const emptyHouses = (js) => { try { return JSON.parse(js).houses.length === 0; } catch (e) { return false; } };
  const before = await raw(A);
  ok(!emptyHouses(before), 'Account 2 starts from the example plan (not an empty stored plan)');
  await B.click(T('acct-switch')); await B.waitForSelector(T('acct-menu'));
  ok((await B.locator(T('acct-opt-add')).count()) === 1, 'tab B is stale: it still offers Add a second account');
  await B.click(T('acct-opt-add')); await B.waitForSelector(T('acct-add-box'));
  await B.click(T('acct-add-empty')); await B.waitForTimeout(1500);
  const after = await raw(B);
  ok(!emptyHouses(after), 'Account 2 data was not replaced by the stale tab with an empty plan');
  ok(/Did not (add|switch)/i.test(await B.locator('body').innerText()), 'the stale tab says nothing was done');
  const idx = JSON.parse(await B.evaluate(() => localStorage.getItem('rep-accts')));
  ok(idx.active === 2 && idx.has2 === true, 'the account index is still the one tab A wrote');
  await browser.close(); srv.close();
  console.log(fails ? 'STALE E2E FAILED ' + fails : 'STALE E2E OK'); process.exit(fails ? 1 : 0);
})();
