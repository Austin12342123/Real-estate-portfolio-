/* TL2 regression (user bug: "when trying to move the assets around on the phone the screen would scroll or I would select the asset; there are 2 scroll bars; there should not be a scroll bar nested inside a page").
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/timeline-scroll.e2e.js
   1) at 320 / 393 / 820 / 1280 the Timeline page has ONE scroll container: nothing inside #app scrolls (no overflow auto/scroll element with content wider or taller than itself).
   2) at 393x852 with REAL touch events: a long press (450 ms) on a box, then a drag down two years, moves the asset (toast "moved to"), and the page does NOT scroll during the drag.
   3) a plain swipe on the page still scrolls it.  4) a finger that moves before the long press fires cancels the drag (the page scrolls, nothing moves). */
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const seed = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; };
  const openTl = async (page) => {
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=timeline-link]');
    await page.click('[data-testid=timeline-link]');
    await page.waitForSelector('[data-testid=tl-box]');
  };
  /* 1) one scroll container */
  for (const [w, h] of [[320, 640], [393, 852], [820, 1180], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await openTl(page);
    const bad = await page.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => {
      const cs = getComputedStyle(e), ov = cs.overflowX + ' ' + cs.overflowY;
      return /auto|scroll/.test(ov) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
    }).map((e) => e.tagName + '.' + e.className));
    ok(bad.length === 0, w + ': only the page scrolls, no element inside it does (' + bad.join(', ') + ')');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, w + ': no sideways page scroll (' + over + ')');
    await ctx.close();
  }
  /* 2-4) real touch at 393 */
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await openTl(page);
  const cdp = await ctx.newCDPSession(page);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const target = async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    const idx = await page.evaluate(() => { const bs = [...document.querySelectorAll('[data-tl-drag]')]; return bs.findIndex((b) => { const r = b.getBoundingClientRect(); return r.top > 150 && r.bottom < 700 && r.left > 0 && r.right < innerWidth - 90; }); });
    if (idx >= 0) return page.locator('[data-tl-drag]').nth(idx);
    const b = page.locator('[data-tl-drag]').first();
    await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    return b;
  };
  const box = await target();
  const bb = await box.boundingBox();
  const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2, y0 = await page.evaluate(() => window.scrollY);
  await tp('touchStart', cx, cy);
  await sleep(450);
  for (let i = 1; i <= 8; i++) { await tp('touchMove', cx, cy + i * 11); await sleep(30); }
  await tp('touchEnd');
  await sleep(400);
  const y1 = await page.evaluate(() => window.scrollY);
  ok(Math.abs(y1 - y0) <= 1, 'touch: the page did not scroll during the long-press drag (' + y0 + ' -> ' + y1 + ')');
  const toast = (await page.locator('[data-testid=tl-toast]').count()) ? await page.locator('[data-testid=tl-toast]').innerText() : '';
  ok(/moved to/.test(toast), 'touch: the asset moved (toast: ' + toast + ')');
  /* swipe scrolls */
  await page.evaluate(() => window.scrollTo(0, 0));
  await tp('touchStart', 200, 120);
  for (let i = 1; i <= 8; i++) { await tp('touchMove', 200, 120 - i * 25); await sleep(20); }
  await tp('touchEnd'); await sleep(400);
  const s1 = await page.evaluate(() => window.scrollY);
  ok(s1 > 60, 'touch: a plain swipe scrolls the page (' + s1 + ')');
  /* a finger that moves before the long press fires scrolls the page and moves nothing */
  const box2 = await target();
  const b2 = await box2.boundingBox();
  await page.evaluate(() => window.scrollTo(0, 0));
  const b3 = await box2.boundingBox();
  await page.evaluate(() => document.getElementById('tl-toast') && document.getElementById('tl-toast').remove());
  await tp('touchStart', b3.x + b3.width / 2, b3.y + b3.height / 2);
  for (let i = 1; i <= 8; i++) { await tp('touchMove', b3.x + b3.width / 2, b3.y + b3.height / 2 - i * 20); await sleep(20); }
  await tp('touchEnd'); await sleep(700);
  const s2 = await page.evaluate(() => window.scrollY);
  ok(s2 > 40, 'touch: a quick swipe that starts on a box scrolls the page (' + s2 + ')');
  ok((await page.locator('[data-testid=tl-toast]').count()) === 0, 'touch: and moves nothing, selects nothing by accident');
  ok(errs.length === 0, 'no page errors ' + errs.join(';'));
  await ctx.close();
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
