/* SL1 e2e (user bug, iPhone Safari): Timeline > Details > What if sliders.
   (a) a touch drag that pauses and continues keeps tracking: the same range element stays in the DOM (identity kept) and the number box + detail rows update live;
   (b) a higher "Extra loan payment a month" moves "Loan paid off" earlier on the Details card;
   (c) the saved portfolio is unchanged after what-ifs.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/whatif-live.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 852 }, hasTouch: true, isMobile: true }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
  await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
  await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
  await page.goto(base + '/index.html?tl_coach=0#timeline'); await page.waitForSelector('[data-testid=tl-box]');
  await page.locator('[data-testid=tl-box]').first().click(); await page.click('[data-testid=tl-seg-details]');
  const stored = () => page.evaluate(() => localStorage.getItem('rep-v4'));
  const before = await stored();
  await page.locator('[data-testid=tl-whatif] summary').click();
  const row = (k) => page.evaluate((k) => { for (const r of document.querySelectorAll('[data-testid=tl-pane] .tlrow')) if (r.firstElementChild.textContent.trim().startsWith(k)) return r.lastElementChild.textContent.trim(); return null; }, k);
  const slider = page.locator('input[type=range][data-tl-wi=extra]'); await slider.scrollIntoViewIfNeeded();
  const payoff0 = await row('Loan paid off'), pay0 = await row('Monthly loan payment');
  await page.evaluate(() => { const el = document.querySelector('input[type=range][data-tl-wi=extra]'); el.__mark = 'same'; });
  const bb = await slider.boundingBox(), y = bb.y + bb.height / 2, xAt = (f) => bb.x + bb.width * f;
  const cdp = await ctx.newCDPSession(page);
  const tp = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await tp('touchStart', xAt(0.05)); for (const f of [0.1, 0.15, 0.2]) { await tp('touchMove', xAt(f)); await page.waitForTimeout(30); }
  const v1 = +(await slider.inputValue());
  await page.waitForTimeout(700); /* the pause: longer than the old 250 ms re-render timer */
  ok(await page.evaluate(() => document.querySelector('input[type=range][data-tl-wi=extra]').__mark === 'same'), 'the same range element is still in the page after a pause (not rebuilt)');
  for (const f of [0.4, 0.6, 0.8]) { await tp('touchMove', xAt(f)); await page.waitForTimeout(30); }
  const v2 = +(await slider.inputValue());
  await tp('touchEnd'); await page.waitForTimeout(700);
  ok(v2 > v1 && v2 > 2500, 'the drag keeps tracking after the pause (value ' + v1 + ' -> ' + v2 + ')');
  ok(await page.evaluate(() => document.querySelector('input[type=range][data-tl-wi=extra]').__mark === 'same'), 'the range element is the same one after the drag ends');
  ok(+(await page.locator('#tlw-extra').inputValue()) === v2, 'the number box shows the slider value ' + v2);
  const payoff1 = await row('Loan paid off');
  ok(/^\d{4}$/.test(payoff0 || '') && /^\d{4}$/.test(payoff1 || '') && +payoff1 < +payoff0, 'Loan paid off moved earlier with extra ' + v2 + ': ' + payoff0 + ' -> ' + payoff1);
  const pay1 = await row('Monthly loan payment'); ok(pay0 !== pay1, 'Monthly loan payment on the card follows the extra payment (' + pay0 + ' -> ' + pay1 + ')');
  /* typing a number moves the payoff too, and the details rows update without waiting */
  await page.locator('#tlw-extra').fill('0'); await page.waitForTimeout(300);
  const p0 = await row('Loan paid off'); await page.locator('#tlw-extra').fill('1350'); await page.waitForTimeout(300);
  const p1 = await row('Loan paid off'); ok(+p1 < +p0 || p0 !== p1, 'typing 1350 extra changes Loan paid off (' + p0 + ' -> ' + p1 + ')');
  ok(await stored() === before, 'the saved portfolio is unchanged after the what-ifs');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
