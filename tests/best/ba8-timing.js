/* BA8 timing: Best available on the seed plan at 390. Prints time to progress line, first card, done. Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba8-timing.js [width] */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const w = +process.argv[2] || 390;
  for (let run = 0; run < 2; run++) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }), page = await ctx.newPage();
    const S = E.seedPlan(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=summary]');
    const link = page.locator('[data-testid=best-link]'); await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => { window.__t0 = performance.now(); window.__ev = {};
      new MutationObserver(() => { const t = performance.now() - window.__t0, e = window.__ev;
        if (!e.prog && document.querySelector('[data-testid=best-progress]')) e.prog = t;
        if (!e.card && document.querySelector('[data-testid=best-card]')) e.card = t;
        if (!e.done && document.querySelector('[data-testid=best-count],[data-testid=best-none]') && !document.querySelector('[data-testid=best-progress]')) e.done = t;
      }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await link.click();
    await page.waitForSelector('[data-testid=best-list],[data-testid=best-none]', { timeout: 90000 });
    await page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') || window.__ev.done, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(500);
    const ev = await page.evaluate(() => window.__ev);
    const cards = await page.locator('[data-testid=best-card]').count();
    console.log('w' + w + ' run' + run, JSON.stringify(ev, (k, v) => typeof v === 'number' ? Math.round(v) : v), 'cards', cards);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
