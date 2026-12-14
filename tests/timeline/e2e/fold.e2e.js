/* TLY1 + NS1 e2e (TLE1: expanded years are 44px per asset box): each Timeline year can be collapsed and expanded (thin row, saved per device, survives reload, boxes still tappable, drag still maps to the right year); no text can be selected in the app chrome while inputs stay selectable. Run: NODE_PATH=$(npm root -g) node tests/timeline/e2e/fold.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[390, 852], [1280, 900]]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; const t = w + ': ';
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0#timeline'); await page.waitForSelector('[data-testid=tl-box]');
    const hts = () => page.evaluate(() => [...document.querySelectorAll('.tlp .yw')].map((e) => Math.round(e.getBoundingClientRect().height)));
    const canvasH = () => page.evaluate(() => Math.round(document.querySelector('.tlp .canvas').getBoundingClientRect().height));
    const h0 = await hts(), c0 = await canvasH(), n = h0.length;
    /* TLE1: an expanded year is 44px for each asset box it holds (a year with several buys stacks one box per asset), 44px when it holds none */
    const want = () => page.evaluate(() => { const rh = [...document.querySelectorAll('.tlp .rhit')], bx = [...document.querySelectorAll('.tlp .box')].map((b) => parseFloat(b.style.top)); return rh.map((r) => { const t0 = parseFloat(r.style.top), t1 = t0 + parseFloat(r.style.height); return 44 * Math.max(1, bx.filter((y) => y >= t0 - 0.5 && y < t1 - 0.5).length); }); });
    const w0 = await want();
    ok(n > 2 && h0.every((x, i) => x === w0[i]) && h0.some((x) => x > 44), t + 'all years start expanded (44px per asset bought that year) ' + h0.join(','));
    ok((await page.locator('[data-testid=tl-fold]').count()) === n, t + 'every year has a fold button');
    const folds = page.locator('[data-testid=tl-fold]');
    await folds.nth(1).click(); await folds.nth(2).click();
    const h1 = await hts(); ok(h1[1] === 26 && h1[2] === 26 && h1[0] === h0[0], t + 'collapsed years are thin ' + h1.join(','));
    ok((await canvasH()) === c0 - (h0[1] - 26) - (h0[2] - 26), t + 'the board shrinks by the collapsed rows (' + c0 + ' -> ' + (await canvasH()) + ')');
    ok((await page.locator('[data-testid=tl-fold]').nth(1).getAttribute('aria-expanded')) === 'false', t + 'aria-expanded is false when collapsed');
    // each year row and its canvas row stay aligned
    const aligned = await page.evaluate(() => { const y = [...document.querySelectorAll('.tlp .yw')], c = document.querySelector('.tlp .canvas').getBoundingClientRect().top, rh = [...document.querySelectorAll('.tlp .rhit')]; return rh.every((r, i) => Math.abs(r.getBoundingClientRect().top - y[i].getBoundingClientRect().top) < 1.5 && Math.abs(r.getBoundingClientRect().height - y[i].getBoundingClientRect().height) < 1.5); });
    ok(aligned, t + 'canvas rows line up with the year column');
    await page.waitForTimeout(600);
    await page.reload(); await page.waitForSelector('[data-testid=tl-box]');
    const h2 = await hts(); ok(h2[1] === 26 && h2[2] === 26 && h2[0] === h0[0], t + 'collapsed years persist after reload ' + h2.join(','));
    await page.locator('[data-testid=tl-box]').first().click(); ok((await page.locator('[data-testid=tl-box]').count()) > 0, t + 'boxes still tappable');
    await page.locator('[data-testid=tl-fold]').nth(1).click(); await page.locator('[data-testid=tl-fold]').nth(2).click();
    const h3 = await hts(); ok(h3.every((x, i) => x === h0[i]), t + 'expand restores the rows (44px per asset) ' + h3.join(','));
    // fold survives the live what-if refresh (SL1): fold a year, move a what-if slider, the year stays folded and the state is saved
    await page.locator('[data-testid=tl-fold]').nth(1).click();
    await page.locator('[data-testid=tl-box]').first().click(); if (await page.locator('[data-testid=tl-seg-details]').isVisible()) await page.click('[data-testid=tl-seg-details]');
    await page.locator('[data-testid=tl-whatif] summary').click();
    const sl = page.locator('input[type=range][data-tl-wi=extra]'); await sl.scrollIntoViewIfNeeded();
    await sl.evaluate((el) => { el.value = String(Math.min(+el.max, +el.value + 2 * (+el.step || 1))); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(400);
    if (await page.locator('[data-testid=tl-seg-lines]').isVisible()) await page.click('[data-testid=tl-seg-lines]');
    const hw = await hts(); ok(hw[1] === 26 && hw[0] >= 44 && hw[0] % 44 === 0, t + 'folded year stays folded after a what-if slider move ' + hw.join(','));
    ok(await page.evaluate(() => !!(JSON.parse(localStorage.getItem('rep-v4')).ui || {}).tlFold || JSON.stringify(localStorage).includes('tlFold')), t + 'fold state is saved on the device');
    await page.locator('[data-testid=tl-fold]').nth(1).click();
    // TLY1 review fixes: fold button is its own column (no overlap with the year button or any other tappable), keeps keyboard focus, text is not clipped
    const geo = await page.evaluate(() => { const bs = [...document.querySelectorAll('.tlp .yw')].map((y) => { const f = y.querySelector('.fold').getBoundingClientRect(), by = y.querySelector('.by'), b = by.getBoundingClientRect(); return { fw: f.width, fh: f.height, overlap: f.left < b.right - 0.5 && f.right > b.left + 0.5, clip: by.scrollWidth > by.clientWidth + 1, h: y.getBoundingClientRect().height }; }); const fs = [...document.querySelectorAll('.tlp .fold')].map((e) => e.getBoundingClientRect()); const rowOverlap = fs.some((a, i) => i && a.top < fs[i - 1].bottom - 0.5); return { bs, rowOverlap }; });
    ok(geo.bs.every((g) => g.fw >= 43.5 && !g.overlap && !g.clip), t + 'fold buttons are 44 wide, never overlap their year button, and no year text is clipped ' + JSON.stringify(geo.bs.find((g) => g.fw < 43.5 || g.overlap || g.clip) || 'ok'));
    ok(!geo.rowOverlap && geo.bs.filter((g) => g.h >= 43.5).every((g) => g.fh >= 43.5), t + 'fold buttons do not overlap neighbouring rows; expanded ones are 44px tall');
    await page.locator('[data-testid=tl-fold]').nth(3).focus(); await page.keyboard.press('Enter');
    const fy = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-tl-fold')), wy = await page.locator('[data-testid=tl-fold]').nth(3).getAttribute('data-tl-fold');
    ok(fy && fy === wy, t + 'keyboard focus stays on the same year\'s fold button after folding (' + fy + ')');
    await page.keyboard.press('Enter');
    ok((await page.evaluate(() => document.activeElement.getAttribute('data-tl-fold'))) === wy && (await hts()).every((x) => x % 44 === 0 || x === 26), t + 'and after expanding again');
    // NS1: the calculator answer stays selectable (copyable)
    await page.goto(base + '/index.html?tl_coach=0'); await page.waitForSelector('[data-testid=calc-btn]');
    await page.click('[data-testid=calc-btn]'); await page.fill('[data-calc-expr]', '650*3');
    ok((await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid=calc-out]')).userSelect)) !== 'none', t + 'the calculator answer (.calc-out) is selectable');
    await page.keyboard.press('Escape');
    // NS1
    const us = await page.evaluate(() => { const g = (e) => getComputedStyle(e).userSelect; return { body: g(document.body), h1: g(document.querySelector('h2,h1')), btn: g(document.querySelector('button')) }; });
    ok(us.body === 'none' && us.h1 === 'none' && us.btn === 'none', t + 'text is not selectable on the Timeline page ' + JSON.stringify(us));
    await page.mouse.dblclick(w / 2, 120); await page.keyboard.press('Control+a');
    ok((await page.evaluate(() => String(window.getSelection()))) === '', t + 'select-all selects no text on the Timeline page');
    for (const hash of ['#', '#settings', '#finances', '#learn']) {
      await page.goto(base + '/index.html?tl_coach=0' + hash); await page.waitForTimeout(500);
      await page.keyboard.press('Control+a');
      const sel = await page.evaluate(() => String(window.getSelection()).replace(/\s/g, '')); ok(sel === '', t + 'no selectable text on ' + (hash || 'home') + ' (got ' + sel.slice(0, 40) + ')');
      const inp = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea')].filter((e) => getComputedStyle(e).userSelect === 'none').length); ok(inp === 0, t + 'inputs stay selectable on ' + (hash || 'home'));
    }
    ok(errs.length === 0, t + 'no page errors ' + errs.join(' | '));
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
