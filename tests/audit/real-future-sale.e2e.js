/* E-ACC-2 regression: on the Real page an OWNED asset whose sale is planned in the FUTURE is still owned today.
   It must be counted as bought (net worth, monthly payments, loans due), not listed under Sold.
   The engine never sells an owned asset before month 1 (sellAt = max(exitMonth, purchase + 1), owned purchase = 0), so 'sell at month 0' is next month: still owned today.
   The Planned page keeps "sold before the plan ends".
   Usage: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/audit/real-future-sale.e2e.js  (exit 0 = pass) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
function state(exitMonth) {
  const base = E.seedPlan();
  base.g = Object.assign({}, E.GDEF, { autoPay: false, planYears: 10, horizon: 480, otherDebt: 0 });
  base.p = Object.assign(E.samplePersonal(), { cash: 50000, cashApy: 3, inflation: 3, living: 3600, housing: 0, emergencyMonths: 0, statePct: 0, jobs: [] });
  base.houses = [];
  const h = E.newHouse({ loanId: 'conv30', price: 250000, rent: 2000, tax: 250, ins: 110 });
  h.id = 's'; h.addr = 'Sale later'; h.status = 'owned'; h.paid = 24; h.growth = 4; h.exit = 'sell'; h.exitMonth = exitMonth;
  base.houses.push(h);
  return base;
}
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const fails = [];
  for (const [exitMonth, expectOwned] of [[60, true], [0, true]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(baseUrl + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    const S = Object.assign(state(exitMonth), { v: DATA_V });
    await page.evaluate(([st]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(st)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); }, [S]);
    await page.goto(baseUrl + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForFunction(() => window.__app && window.__app.state && document.querySelector('[data-page]'), null, { timeout: 20000 });
    await page.evaluate(() => document.querySelector('[data-page=real]').click());
    await page.waitForTimeout(500);
    const got = await page.evaluate(() => {
      const t = (s) => (document.querySelector('[data-testid="' + s + '"]') || {}).innerText || '';
      return { sum: t('bought-sum'), due: t('real-due'), kpi: t('kpi-networth'), soldCat: !!document.querySelector('[data-testid="cat-owned-sold"]'), empty: !!document.querySelector('[data-testid="real-empty"]') };
    });
    const pl = E.plan(JSON.parse(JSON.stringify(S))), B0 = pl.V.s.B0;
    const dueNum = +(got.due.replace(/[^0-9.]/g, '') || 0);
    if (expectOwned) {
      if (!/^1 asset/.test(got.sum)) fails.push(`exit ${exitMonth}: bought-sum "${got.sum}" should start "1 asset"`);
      if (Math.abs(dueNum - Math.round(B0)) > 1) fails.push(`exit ${exitMonth}: loans due today ${got.due} should be the loan balance ${Math.round(B0)}`);
      if (got.soldCat) fails.push(`exit ${exitMonth}: listed under Sold although the sale is in the future`);
    } else {
      if (/^1 asset/.test(got.sum)) fails.push(`exit ${exitMonth}: already-sold asset counted as bought ("${got.sum}")`);
    }
    if (errs.length) fails.push(`exit ${exitMonth}: page errors ${errs.slice(0, 2).join(' | ')}`);
    console.log('exit', exitMonth, JSON.stringify(got), 'B0', Math.round(B0));
    await ctx.close();
  }
  await browser.close(); srv.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS E-ACC-2 (Real page: an owned asset with a planned sale is still owned today)');
})().catch((e) => { console.error(e); process.exit(2); });
