/* BA9 e2e: worker-pool scan + a11y + stable refresh at 320/390/1280, the no-Worker fallback, and the single-file artifact.html (file://).
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba9.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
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
const seedState = () => { const S = E.seedPlan(); S.v = DATA_V; return S; };
async function open(browser, w, url, noWorker, seedUrl) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }), page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  if (noWorker) await page.addInitScript(() => { delete window.Worker; });
  if (seedUrl) await page.goto(seedUrl); else await page.goto(url.replace(/\/[^/]*$/, '/manifest.webmanifest?x=' + Math.random()));
  await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seedState()]);
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'tl_coach=0&y=' + Math.random());
  await page.waitForSelector('[data-testid=summary]');
  return { ctx, page, errs };
}
async function goBest(page) {
  const link = page.locator('[data-testid=best-link]'); await link.scrollIntoViewIfNeeded();
  const t0 = Date.now(); await link.click();
  await page.waitForSelector('[data-testid=best-card]', { timeout: 30000 });
  return Date.now() - t0;
}
const finished = (page, ms) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-announce]') && document.querySelector('[data-testid=best-announce]').textContent, null, { timeout: ms || 90000 });
const cardsNow = (page) => page.$$eval('[data-testid=best-card]', (ns) => ns.map((n) => [n.dataset.bestid, n.querySelector('[data-testid=best-why]').textContent]));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  console.log('cores (navigator.hardwareConcurrency in headless chromium): ' + (await (async () => { const c = await browser.newContext(), p = await c.newPage(); const n = await p.evaluate(() => navigator.hardwareConcurrency); await c.close(); return n; })()) + ', os.cpus ' + os.cpus().length);
  const want = (sort) => E.bestAvailable(seedState(), { ...PAGE_OPTS, sort, limit: 10 }).list.map((r) => [r.id, r.why]);
  for (const w of [320, 390, 1280]) {
    const tag = w + ' workers: ';
    const { ctx, page, errs } = await open(browser, w, base + '/index.html');
    await page.evaluate(() => { window.__ann = []; new MutationObserver(() => { const a = document.querySelector('[data-testid=best-announce]'); if (a && a.textContent) { const t = a.textContent; if (window.__ann[window.__ann.length - 1] !== t) window.__ann.push(t); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    const t0 = Date.now(), tFirst = await goBest(page);
    ok(tFirst < 1500, tag + 'first card in ' + tFirst + ' ms (< 1500)');
    /* a11y while scanning: no live announcements from the progress line or the best-so-far list */
    const a11y = await page.evaluate(() => { const p = document.querySelector('[data-testid=best-progress]'); const lv = document.querySelector('[data-testid=best-live]'); const c = document.querySelector('[data-testid=best-count]');
      return { progRole: p.getAttribute('role'), progLive: p.closest('[aria-live]').getAttribute('aria-live'), liveLive: lv.getAttribute('aria-live'), countRole: c && c.getAttribute('role'), countLive: c && c.closest('[aria-live]').getAttribute('aria-live') }; });
    ok(!a11y.progRole && a11y.progLive === 'off', tag + 'progress line has no role=status and sits in aria-live=off (' + JSON.stringify(a11y) + ')');
    ok(a11y.liveLive === 'off' && !a11y.countRole && a11y.countLive === 'off', tag + 'best-so-far list region is aria-live=off, count line has no role');
    /* focus + a tap during the scan */
    const first = page.locator('[data-testid=best-add]').first();
    await first.focus();
    await page.evaluate(() => { const b = document.activeElement; b.__mark = 'kept'; window.__fid = b.closest('[data-testid=best-card]').dataset.bestid; });
    await page.waitForTimeout(1600);
    const kept = await page.evaluate(() => ({ same: document.activeElement && document.activeElement.__mark === 'kept', id: window.__fid, scanning: !!document.querySelector('[data-testid=best-progress]') }));
    ok(kept.same || !kept.scanning, tag + 'a focused Add button keeps focus (same node) across patches while scanning (' + JSON.stringify(kept) + ')');
    const mode = await page.evaluate(() => (document.querySelector('[data-testid=best-progress]') || document.querySelector('[data-testid=best-announce]') || {}).dataset?.mode);
    console.log(tag + 'mode ' + mode);
    ok(mode === 'workers', tag + 'scan ran with workers (data-mode=' + mode + ')');
    await finished(page); const tDone = Date.now() - t0;
    console.log(tag + 'all done in ' + tDone + ' ms');
    console.log('INFO ' + tag + 'finished in ' + tDone + ' ms (4 s target is not asserted: this container has about 2 cores of real throughput, see BA9 hand-back)');
    ok(tDone < 60000, tag + 'finished within 60 s');
    const ann = await page.evaluate(() => window.__ann);
    ok(ann.length === 1 && /^Scan finished: \d+ assets? fits? your plan\.$|^Scan finished: no assets fit your plan\.$|^Scan finished: \d+ assets fit your plan\.$/.test(ann[0]), tag + 'exactly one polite announcement: ' + JSON.stringify(ann));
    const fa = await page.evaluate(() => { const a = document.querySelector('[data-testid=best-announce]'); const c = document.querySelector('[data-testid=best-count]'); return { role: a.getAttribute('role'), live: a.getAttribute('aria-live'), countRole: c && c.getAttribute('role') }; });
    ok(fa.role === 'status' && fa.live === 'polite' && !fa.countRole, tag + 'the finish message is the only status node (' + JSON.stringify(fa) + ')');
    const got = await cardsNow(page), exp = want('networth');
    ok(JSON.stringify(got) === JSON.stringify(exp), tag + 'finished list equals E.bestAvailable (' + got.length + ' cards, ids+why)');
    const n = +/(\d+) assets? fit/.exec(ann[0] || '')[1], feas = E.bestAvailable(seedState(), { ...PAGE_OPTS, limit: 10 }).feasibleCount;
    ok(n === feas, tag + 'announced count ' + n + ' = engine feasibleCount ' + feas);
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    for (const sort of ['cashflow', 'coc', 'dscr', 'cash']) {
      await page.locator('[data-testid=best-sort-' + sort + ']').click();
      await page.waitForFunction(() => document.querySelector('[data-testid=best-card]') && !document.querySelector('[data-testid=best-progress]'), null, { timeout: 30000 });
      await page.waitForTimeout(100);
      ok(JSON.stringify(await cardsNow(page)) === JSON.stringify(want(sort)), tag + 'sort ' + sort + ' list equals engine');
    }
    await ctx.close();
  }
  /* the tap: click Add on the first card during the scan (real mouse), the asset is appended last */
  {
    const { ctx, page } = await open(browser, 390, base + '/index.html');
    await goBest(page);
    await page.waitForTimeout(500); /* a patch happens meanwhile */
    const card = page.locator('[data-testid=best-card]').first();
    const nm = await card.locator('[data-testid=best-name]').innerText();
    await card.locator('[data-testid=best-add]').click();
    await page.waitForFunction(() => /^#house-/.test(location.hash), null, { timeout: 5000 }).catch(() => {});
    const hash = await page.evaluate(() => location.hash);
    ok(/^#house-/.test(hash), 'tap on Add during the scan opens the new asset (' + hash + ')');
    const txt = await page.evaluate(() => document.body.innerText + ' ' + [].map.call(document.querySelectorAll('input'), (i) => i.value).join(' '));
    ok(txt.indexOf(nm) >= 0, 'the asset added is the card that was tapped (' + nm + ')');
    await ctx.close();
  }
  /* fallback: no Worker at all */
  {
    const { ctx, page, errs } = await open(browser, 390, base + '/index.html', true);
    const t0 = Date.now(); await goBest(page); const tFirst = Date.now() - t0;
    await finished(page); const tDone = Date.now() - t0;
    const mode = await page.evaluate(() => document.querySelector('[data-testid=best-announce]').dataset.mode);
    ok(mode === 'thread', 'no Worker: scan runs in-thread (data-mode=' + mode + '), first card ' + tFirst + ' ms, done ' + tDone + ' ms');
    ok(JSON.stringify(await cardsNow(page)) === JSON.stringify(want('networth')), 'no Worker: finished list equals E.bestAvailable');
    ok(errs.length === 0, 'no Worker: no page errors');
    await ctx.close();
  }
  /* the single-file artifact.html (one inline engine script, no engine.js): served as the only file, utf-8 */
  {
    const art = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); fs.createReadStream(path.join(V4, 'artifact.html')).pipe(r); });
    await new Promise((r) => art.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + art.address().port + '/';
    const { ctx, page, errs } = await open(browser, 390, url, false, url);
    const t0 = Date.now(); await goBest(page); const tFirst = Date.now() - t0;
    await finished(page); const tDone = Date.now() - t0;
    const mode = await page.evaluate(() => document.querySelector('[data-testid=best-announce]').dataset.mode);
    console.log('INFO artifact.html (single file) mode=' + mode + ' first card ' + tFirst + ' ms, done ' + tDone + ' ms');
    ok(mode === 'workers' || mode === 'thread', 'artifact.html: scan finished (mode ' + mode + ')');
    ok(JSON.stringify(await cardsNow(page)) === JSON.stringify(want('networth')), 'artifact.html: finished list equals E.bestAvailable');
    ok(errs.length === 0, 'artifact.html: no page errors ' + errs.join('|'));
    await ctx.close(); art.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
