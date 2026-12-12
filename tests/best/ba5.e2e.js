/* BA5 e2e: Austin's screenshot combination (Homes, Under $250K, Atlanta GA, Any loan) shows >= 10 cards; 10 random other combinations do too; the Not affordable section for a plan that cannot buy.
   Real browser at 320 / 390 / 1280. Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba5.e2e.js */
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
const plans = { rich: () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); S.v = DATA_V; return S; }, poor: () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 1); S.p.cash = 500; S.p.jobs = []; S.v = DATA_V; return S; } };
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]'), null, { timeout: 120000 });
let seed = 11; const rnd = (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >>> 8) % n;
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [1280, 900]]) for (const pn of ['rich', 'poor']) {
    if (pn === 'poor' && w === 390) continue;
    const tag = w + ' ' + pn + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', plans[pn]()]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#best');
    await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    const cards = () => page.locator('[data-testid=best-card]').count();
    /* Austin's screenshot: Type = Homes, Price = Under $250K, Region = Atlanta GA, Loan = Any loan */
    await page.click('[data-testid=best-type-house]'); await page.click('[data-testid=best-price-lo]');
    await page.selectOption('[data-testid=best-region]', 'Atlanta GA'); await SETTLED(page);
    ok((await page.locator('[data-testid=best-loan]').inputValue()) === 'all', tag + 'Loan = Any loan');
    ok((await cards()) >= 10, tag + 'Homes / Under $250K / Atlanta GA / Any loan shows >= 10 cards (' + (await cards()) + ')');
    ok(await page.locator('[data-testid=best-none]').count() === 0, tag + 'no "Nothing fits right now"');
    const un = page.locator('[data-testid=best-unaff]');
    if (pn === 'poor') {
      ok(await un.count() === 1 && /Not affordable with your plan yet/.test(await un.innerText()), tag + 'section "Not affordable with your plan yet" is shown');
      const why = await un.locator('[data-testid=best-why]').allInnerTexts(); ok(why.length >= 10 && why.every((t) => t.length > 20), tag + 'every card there says why');
      ok((await un.locator('[data-testid=best-verdict]').first().innerText()) === 'Not yet', tag + 'chip says Not yet');
    }
    const geo = await page.evaluate(() => { const d = document.documentElement, small = [], tap = []; document.querySelectorAll('#app *').forEach((n) => { const c = getComputedStyle(n); if ([...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && parseFloat(c.fontSize) < 12 && c.display !== 'none') small.push(n.tagName + ':' + n.textContent.trim().slice(0, 20)); }); document.querySelectorAll('[data-testid=best-add],[data-testid=best-region],[data-testid=best-loan],[data-testid=best-clear]').forEach((n) => { if (n.getBoundingClientRect().height < 43.5) tap.push(n.dataset.testid); }); return { over: d.scrollWidth - d.clientWidth, small, tap }; });
    ok(geo.over <= 0 && !geo.small.length && !geo.tap.length, tag + 'no overflow, text >= 12px, taps >= 44px ' + JSON.stringify(geo));
    /* 10 random other combinations from the choices the page offers */
    for (let i = 0; i < 10; i++) {
      const t = ['all', 'house', 'multi', 'commercial', 'business'][rnd(5)], p = ['any', 'lo', 'mid', 'hi'][rnd(4)];
      await page.click('[data-testid=best-type-' + t + ']'); await page.click('[data-testid=best-price-' + p + ']');
      const regs = await page.locator('[data-testid=best-region] option').evaluateAll((o) => o.map((x) => x.value)), r = rnd(3) ? regs[rnd(regs.length)] : 'all';
      await page.selectOption('[data-testid=best-region]', r);
      const lns = await page.locator('[data-testid=best-loan] option').evaluateAll((o) => o.map((x) => x.value)), l = rnd(2) ? lns[rnd(lns.length)] : 'all';
      await page.selectOption('[data-testid=best-loan]', l); await SETTLED(page);
      const n = await cards();
      ok(n >= 10, tag + [t, p, r, l].join(' / ') + ' shows ' + n + ' cards (>= 10)');
    }
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
