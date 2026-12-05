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
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=timeline-link]');
    await page.click('[data-testid=timeline-link]');
    await page.waitForSelector('[data-testid=timeline-page]');
    ok((await page.evaluate(() => location.hash)) === '#timeline', tag + 'route is #timeline');
    const n = await page.locator('[data-testid=tl-box]').count();
    ok(n > 0 && n <= S.houses.length, tag + 'boxes drawn (' + n + ' of ' + S.houses.length + ' assets; same-year buys share a box when there are many)');
    ok((await page.locator('[data-testid=tl-year]').count()) > 5, tag + 'year column rows');
    ok((await page.locator('[data-testid=tl-pane]').count()) === 1, tag + 'selected asset pane');
    const before = await page.locator('[data-testid=tl-pane] h3').innerText();
    const b2 = page.locator('[data-testid=tl-box]').nth(Math.min(2, n - 1));
    await b2.scrollIntoViewIfNeeded(); await b2.evaluate((e) => { const bd = document.getElementById('tl-board'); bd.scrollLeft = Math.max(0, e.offsetLeft - 20); });
    await b2.click({ force: true });
    const after = await page.locator('[data-testid=tl-pane] h3').innerText();
    ok(n < 3 || before !== after, tag + 'select a box changes the pane (' + before + ' -> ' + after + ')');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal page overflow');
    const small = await page.evaluate(() => [...document.querySelectorAll('.tlp *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
    ok(small === 0, tag + 'no text under 12px (' + small + ')');
    const tiny = await page.evaluate(() => [...document.querySelectorAll('.tlp button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5) && !b.classList.contains('box') && !b.classList.contains('by') && !b.classList.contains('lbl'); }).map((b) => b.className + ':' + Math.round(b.getBoundingClientRect().height)));
    ok(tiny.length === 0, tag + '44px targets ' + tiny.join(','));
    /* segment 2 */
    ok((await page.locator('[data-testid=tl-key]').evaluate((d) => !d.open)), tag + 'Show key starts closed');
    ok((await page.locator('[data-testid=tl-whatif]').count()) === 1 && (await page.locator('[data-testid=tl-whatif]').evaluate((d) => !d.open)), tag + 'what-if section starts collapsed');
    ok((await page.locator('.tlp .lbl').count()) > 0, tag + 'labels drawn on the picked box (' + (await page.locator('.tlp .lbl').count()) + ')');
    await page.locator('.tlp .lbl').first().click({ force: true });
    ok((await page.locator('[data-testid=tl-pop]').count()) === 1, tag + 'a label opens its popover');
    await page.mouse.click(2, 2);
    if (w < 900) {
      await page.click('[data-testid=tl-seg-details]');
      ok(await page.locator('[data-testid=tl-pane]').isVisible(), tag + 'Details shows the pane on a phone');
      await page.click('[data-testid=tl-seg-lines]');
    }
    if (w < 900) await page.click('[data-testid=tl-seg-details]');
    await page.locator('[data-testid=tl-whatif] > summary').click();
    const nowTxt = await page.locator('[data-testid=tl-hero]').innerText();
    await page.locator('input.tlnum[data-tl-wi=rent]').fill('6000');
    await page.waitForTimeout(600);
    ok((await page.locator('[data-testid=tl-reset]').count()) >= 1, tag + 'what-if shows the notice and a reset');
    const saved = await page.evaluate(() => localStorage.getItem('rep-v4'));
    ok(!saved.includes('"rent":6000'), tag + 'what-if never changes the saved portfolio');
    await page.locator('[data-testid=tl-reset]').first().click();
    if (w < 900) await page.click('[data-testid=tl-seg-lines]');
    ok((await page.locator('[data-testid=tl-hero]').innerText()) === nowTxt, tag + 'reset restores the plan');
    const dr = page.locator('[data-tl-drag]').first();
    await dr.scrollIntoViewIfNeeded(); await dr.evaluate((e) => { const bd = document.getElementById('tl-board'); bd.scrollLeft = Math.max(0, e.offsetLeft - 20); });
    const bb = await dr.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 88, { steps: 4 });
    ok((await page.locator('[data-testid=tl-dtip]').count()) === 1, tag + 'dragging shows the ok/no tooltip');
    await page.mouse.up();
    await page.waitForSelector('[data-testid=tl-toast]');
    ok((await page.locator('[data-testid=tl-toast]').innerText()).length > 5, tag + 'toast after a drag: ' + (await page.locator('[data-testid=tl-toast]').innerText()));
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
    await ctx.close();
  }
  /* segment 3: date picker, year pane, tutorial (deterministic with ?tl_coach) */
  for (const [w, h, scheme] of [[393, 852, 'light'], [393, 852, 'dark'], [1280, 900, 'light']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + scheme + ': ';
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    const open = async (q) => { await page.goto(base + '/index.html?' + q + '&y=' + Math.random()); await page.waitForSelector('[data-testid=timeline-link]'); await page.click('[data-testid=timeline-link]'); await page.waitForSelector('[data-testid=timeline-page]'); };
    await open('tl_coach=1');
    ok((await page.locator('[data-testid=tl-coach]').count()) === 1, tag + 'tutorial shows when forced');
    await page.click('[data-testid=tl-coach-ok]');
    ok((await page.locator('[data-testid=tl-coach]').count()) === 0, tag + 'Got it closes the tour');
    await page.click('[data-testid=tl-key] > summary');
    await page.click('[data-testid=tl-coach-show]');
    ok((await page.locator('[data-testid=tl-coach]').count()) === 1, tag + 'Show the quick tour reopens it');
    await page.click('[data-testid=tl-coach-off]');
    await open('tl_coach=1');
    ok((await page.locator('[data-testid=tl-coach]').count()) === 0, tag + 'turned off for good: not shown even when forced');
    if (w < 900) await page.click('[data-testid=tl-seg-details]');
    await page.locator('[data-testid=tl-when] > summary').click();
    await page.selectOption('[data-testid=tl-month]', '4');
    await page.waitForTimeout(300);
    const det = page.locator('[data-testid=tl-when]');
    if (!(await det.evaluate((d) => d.open))) await det.locator('summary').click();
    await page.click('[data-testid=tl-part-late]');
    await page.waitForTimeout(300);
    const tt = await page.locator('[data-testid=tl-toast]').innerText();
    ok(tt.indexOf('late') >= 0, tag + 'toast names the part: ' + tt);
    await page.reload();
    await page.waitForSelector('[data-testid=timeline-page]');
    if (w < 900) await page.click('[data-testid=tl-seg-details]');
    const sm = await page.locator('[data-testid=tl-when] > summary').first().innerText();
    ok(/, late$/.test(sm), tag + 'part late survives a reload (' + sm + ')');
    if (w < 900) await page.click('[data-testid=tl-seg-lines]').catch(() => {});
    await page.locator('[data-testid=tl-year]').nth(8).click();
    if (w < 900) await page.click('[data-testid=tl-seg-details]');
    ok((await page.locator('[data-testid=tl-yearpane]').count()) === 1, tag + 'year pane with the debt table');
    if (w < 900) await page.click('[data-testid=tl-seg-lines]');
    if (process.env.TL_SHOT) await page.screenshot({ path: process.env.TL_SHOT + '-' + w + '-' + scheme + '.png' });
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
