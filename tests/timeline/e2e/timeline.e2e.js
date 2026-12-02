/* TL1 e2e: the Timeline page. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/timeline.e2e.js
   At 320 / 393 / 1280. Segment 1: route opens, boxes, year column, pane, select, no sideways scroll, 44px targets, no text under 12px. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [393, 852], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ': ';
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?y=' + Math.random());
    await page.waitForSelector('[data-testid=timeline-link]');
    await page.click('[data-testid=timeline-link]');
    await page.waitForSelector('[data-testid=timeline-page]');
    ok((await page.evaluate(() => location.hash)) === '#timeline', tag + 'route is #timeline');
    const n = await page.locator('[data-testid=tl-box]').count();
    ok(n > 0 && n <= S.houses.length, tag + 'boxes drawn (' + n + ' of ' + S.houses.length + ' assets; same-year buys share a box when there are many)');
    ok((await page.locator('[data-testid=tl-year]').count()) > 5, tag + 'year column rows');
    ok((await page.locator('[data-testid=tl-pane]').count()) === 1, tag + 'selected asset pane');
    const before = await page.locator('[data-testid=tl-pane] h3').innerText();
    await page.locator('[data-testid=tl-box]').nth(Math.min(2, n - 1)).click({ force: true });
    const after = await page.locator('[data-testid=tl-pane] h3').innerText();
    ok(n < 3 || before !== after, tag + 'select a box changes the pane (' + before + ' -> ' + after + ')');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal page overflow');
    const small = await page.evaluate(() => [...document.querySelectorAll('.tlp *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
    ok(small === 0, tag + 'no text under 12px (' + small + ')');
    const tiny = await page.evaluate(() => [...document.querySelectorAll('.tlp button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5) && !b.classList.contains('box') && !b.classList.contains('by'); }).map((b) => b.className + ':' + Math.round(b.getBoundingClientRect().height)));
    ok(tiny.length === 0, tag + '44px targets ' + tiny.join(','));
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
