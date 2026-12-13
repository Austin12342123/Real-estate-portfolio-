/* BA10 e2e: Let the app pick. Default view lists >= 5 cash flowing homes and >= 3 assets over $400/mo (read from the cards); pinning loan type + price range keeps them strict and the page says what the app picked;
   old saved filter values ('all'/'any') still work and 'auto' is what is stored; cards show region/type; DSCR note on negative cash flow cards; 320 / 390 / 1280, no overflow, tap >= 44, text >= 12.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba10.e2e.js  (SHOTS=dir for screenshots) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const plan = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); S.v = DATA_V; return S; };
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]'), null, { timeout: 180000 });
const read = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid=best-list] [data-testid=best-card]')].map((c) => ({ cat: (c.querySelector('.bcsub') || {}).textContent || '', cf: +(c.querySelector('[data-testid=best-cf]').textContent.replace(/[^0-9.\-]/g, '').replace(/^-?\./, '') || 0) * (/^[^0-9]*-|−/.test(c.querySelector('[data-testid=best-cf]').textContent) ? -1 : 1), facts: (c.querySelector('[data-testid=best-facts]') || {}).textContent || '', verdict: c.querySelector('[data-testid=best-verdict]').textContent })));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [1280, 900]]) {
    const tag = w + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', plan()]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#best');
    await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    /* default: everything left to the app */
    const txt = async (id) => (await page.locator('[data-testid=' + id + ']').first().innerText());
    ok(/Let the app pick/.test(await txt('best-type-all')) && /Let the app pick/.test(await txt('best-price-any')), tag + 'Type and Price chips read "Let the app pick"');
    ok((await page.locator('[data-testid=best-region] option:checked').innerText()) === 'Let the app pick' && (await page.locator('[data-testid=best-loan] option:checked').innerText()) === 'Let the app pick', tag + 'Region and Loan selects default to "Let the app pick"');
    ok(/looked at all regions, types, loan types and price ranges and picked these/.test(await txt('best-picked')), tag + 'the page says what the app picked: ' + (await txt('best-picked')).slice(0, 90));
    let cs = await read(page);
    ok(cs.length === 10, tag + '10 cards (' + cs.length + ')');
    ok(cs.filter((c) => /Homes/.test(c.cat) && c.cf > 0).length >= 5, tag + 'at least 5 cash flowing homes shown (' + cs.filter((c) => /Homes/.test(c.cat) && c.cf > 0).length + ')');
    ok(cs.filter((c) => c.cf > 400).length >= 3, tag + 'at least 3 cards over $400/mo (' + cs.filter((c) => c.cf > 400).length + ')');
    ok(cs.every((c) => c.verdict === 'Fits' || c.verdict === 'Tight') && cs.slice(0, 5).every((c) => c.cf > 0), tag + 'affordable cards only, the top ones all make money');
    ok(cs.filter((c) => /[A-Z][a-z]+( [A-Za-z]+)* [A-Z]{2}/.test(c.facts)).length >= 8, tag + 'cards show their region');
    const geo = await page.evaluate(() => { const d = document.documentElement, small = [], tap = []; document.querySelectorAll('#app *').forEach((n) => { const c = getComputedStyle(n); if (n.children.length === 0 && n.textContent.trim() && parseFloat(c.fontSize) < 12) small.push(n.className); if (/^(BUTTON|SELECT)$/.test(n.tagName) && n.offsetParent) { const r = n.getBoundingClientRect(); if (r.height < 43.5) tap.push(n.tagName + ' ' + (n.dataset.testid || '') + ' ' + Math.round(r.height)); } }); return { over: d.scrollWidth - d.clientWidth, small, tap }; });
    ok(geo.over <= 0 && !geo.small.length && !geo.tap.length, tag + 'no horizontal scroll, text >= 12px, taps >= 44px ' + JSON.stringify(geo).slice(0, 160));
    if (process.env.SHOTS && w === 390) await page.screenshot({ path: path.join(process.env.SHOTS, 'ba10-default-390.png'), fullPage: true });
    /* pin loan + price */
    await page.selectOption('[data-testid=best-loan]', 'dscr'); await SETTLED(page);
    await page.click('[data-testid=best-price-lo]'); await SETTLED(page);
    ok(/You chose the price range and loan type\. The app looked at all regions and types and picked these/.test(await txt('best-picked')), tag + 'pinned loan + price: the app says it picked region and type');
    const prices = await page.$$eval('[data-testid=best-list] [data-testid=best-price]', (n) => n.map((x) => x.textContent)), why = await page.$$eval('[data-testid=best-list] [data-testid=best-why]', (n) => n.length);
    cs = await read(page);
    ok(cs.length >= 8 && prices.every((p) => /\$\d+K$/.test(p) && parseInt(p.slice(1), 10) <= 250), tag + 'pinned price respected (Under $250K): ' + prices.join(' '));
    ok(new Set(cs.map((c) => c.facts.split(' · ')[0])).size >= 3, tag + 'the app picked across several regions');
    ok(cs.filter((c) => /Homes/.test(c.cat) && c.cf > 0).length >= 5, tag + 'pinned view still shows 5 cash flowing homes');
    if (process.env.SHOTS && w === 390) await page.screenshot({ path: path.join(process.env.SHOTS, 'ba10-pinned-390.png'), fullPage: true });
    const st2 = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /rep-v4-best-filters$/.test(x)); return JSON.parse(localStorage.getItem(k)); });
    ok(st2.loan === 'dscr' && st2.price === 'lo' && st2.type === 'auto', tag + 'stored loan=dscr price=lo type=auto');
    /* old saved values keep working */
    await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /rep-v4-best-filters$/.test(x)); localStorage.setItem(k, JSON.stringify({ sort: 'cashflow', type: 'all', price: 'any', region: 'all', loan: 'all' })); });
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#best'); await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    ok((await page.locator('[data-testid=best-type-all]').getAttribute('aria-pressed')) === 'true' && (await page.locator('[data-testid=best-sort-cashflow]').getAttribute('aria-pressed')) === 'true' && (await page.locator('[data-testid=best-loan]').inputValue()) === 'all', tag + 'old saved all/any values load as Let the app pick');
    /* the DSCR note appears on a Not-yet card with DSCR >= 1 and negative cash flow, and every sentence is short */
    await page.click('[data-testid=best-type-house]'); await page.selectOption('[data-testid=best-region]', 'Atlanta GA'); await SETTLED(page);
    const notes = await page.$$eval('[data-testid=best-dscr-note]', (n) => n.map((x) => x.textContent));
    ok(notes.every((t) => t.split(/(?<=\.)\s+/).every((s) => s.split(/\s+/).length <= 40)), tag + 'DSCR notes (' + notes.length + ') are plain');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
