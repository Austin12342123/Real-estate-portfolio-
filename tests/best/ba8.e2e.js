/* BA8 e2e: incremental Best available (first card < 1.5 s, progress line, cancel on leave) at 320/390/1280. Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba8.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const PAGE_OPTS = { autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } }; /* BA10: the page's own options (Let the app pick, cash flowing first, the 5 / 3 floors); the engine reference is called with the same ones */
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [1280, 900]]) {
    const tag = w + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const S = E.seedPlan(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=summary]');
    const link = page.locator('[data-testid=best-link]'); await link.scrollIntoViewIfNeeded();
    const t0 = Date.now(); await link.click();
    await page.waitForSelector('[data-testid=best-card]', { timeout: 20000 });
    const tFirst = Date.now() - t0;
    ok(tFirst < 1500, tag + 'first card in ' + tFirst + ' ms (< 1500)');
    const prog = (await page.locator('[data-testid=best-progress]').innerText()).trim();
    ok(/^Scanned \d+ of \d+/.test(prog), tag + 'progress line while scanning: ' + prog);
    const n1 = await page.locator('[data-testid=best-card]').count();
    ok(n1 >= 1 && n1 <= 10, tag + 'best-so-far cards: ' + n1);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal scroll while scanning');
    const fs = await page.locator('[data-testid=best-progress]').evaluate((n) => parseFloat(getComputedStyle(n).fontSize));
    ok(fs >= 12, tag + 'progress text >= 12px (' + fs + ')');
    const addH = await page.locator('[data-testid=best-add]').first().evaluate((n) => n.getBoundingClientRect().height);
    ok(addH >= 44, tag + 'Add button tap height >= 44 (' + addH + ')');
    /* the list may change while scanning but the count line stays and a card can be added only when shown; wait for the end */
    await page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]'), null, { timeout: 60000 });
    const want = E.bestAvailable(S, { ...PAGE_OPTS,  }).list.map((r) => r.id);
    const got = await page.locator('[data-testid=best-card]').evaluateAll((n) => n.map((x) => x.dataset.bestid));
    ok(JSON.stringify(got) === JSON.stringify(want), tag + 'finished list = engine list (' + got.length + ')');
    /* leaving mid-scan cancels: change a filter to restart, leave, and no error / no stuck scan on return */
    await page.click('[data-testid=best-type-business]');
    await page.waitForSelector('[data-testid=best-progress],[data-testid=best-list]');
    await page.click('[data-testid=best-back]');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => !document.querySelector('[data-testid=best-progress]')), tag + 'left the page: no scan UI left');
    await page.locator('[data-testid=best-link]').scrollIntoViewIfNeeded(); await page.click('[data-testid=best-link]');
    await page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]'), null, { timeout: 60000 });
    const ids = await page.locator('[data-testid=best-card]').evaluateAll((n) => n.map((x) => x.dataset.bestid));
    const wantB = E.bestAvailable(S, { ...PAGE_OPTS, types: ['business'] }).list.map((r) => r.id);
    ok(JSON.stringify(ids) === JSON.stringify(wantB), tag + 'return after leaving mid-scan: business list = engine');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
