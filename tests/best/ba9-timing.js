/* BA9 timing: Best available on the seed plan at 390 with N workers (navigator.hardwareConcurrency is overridden to N+1; N=0 = no Workers). Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba9-timing.js [0 1 2 3 4 ...] */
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
  const ns = process.argv.slice(2).map(Number); if (!ns.length) ns.push(0, 1, 2, 3);
  for (const n of ns) for (let run = 0; run < 2; run++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }), page = await ctx.newPage();
    if (n === 0) await page.addInitScript(() => { delete window.Worker; }); else await page.addInitScript((h) => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => h }), n + 1);
    const S = E.seedPlan(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=summary]');
    const link = page.locator('[data-testid=best-link]'); await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => { window.__t0 = performance.now(); window.__ev = {};
      new MutationObserver(() => { const t = performance.now() - window.__t0, e = window.__ev;
        if (!e.card && document.querySelector('[data-testid=best-card]')) e.card = Math.round(t);
        const a = document.querySelector('[data-testid=best-announce]'); if (!e.done && a && a.textContent) { e.done = Math.round(t); e.mode = a.dataset.mode; }
      }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await page.evaluate(() => { window.__t0 = performance.now(); }); await link.click();
    await page.waitForFunction(() => window.__ev.done, null, { timeout: 90000 });
    console.log('workers ' + n + ' run' + run, JSON.stringify(await page.evaluate(() => window.__ev)), 'hc=' + (await page.evaluate(() => navigator.hardwareConcurrency)));
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
