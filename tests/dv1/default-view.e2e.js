/* DV1: the Planned page opens on Timeline by default; Settings > "Planned page opens with" (Timeline / Net worth / Hide) is saved on the device and applied when the page opens.
   node tests/dv1/default-view.e2e.js [v4dir]   (320 and 393 px) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V4 = path.resolve(process.argv[2] || path.join(__dirname, '../../prototype/v4'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
(async () => {
  const srv = http.createServer((q, rs) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { rs.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); rs.end(fs.readFileSync(path.join(V4, p))); } catch (e) { rs.writeHead(404); rs.end(); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(); let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
  /* what the chart area shows: timeline | nw | hide */
  const shown = (page) => page.evaluate(() => (document.querySelector('[data-testid=timeline]') ? 'timeline' : document.querySelector('svg.nw') ? 'nw' : 'hide'));
  const on = (page, tid) => page.getAttribute('[data-testid=' + tid + ']', 'aria-checked');
  const go = async (page, h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(450); };
  for (const w of [320, 393]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block' }); await ctx.addInitScript(() => { window.REP_TODAY = '2026-11-12'; });
    const page = await ctx.newPage(); await page.goto(BASE); await page.waitForSelector('[data-testid=timeline-toggle]'); await page.waitForTimeout(500);
    ok((await shown(page)) === 'timeline', w + ': new device: the Planned page opens on Timeline');
    ok((await page.locator('[data-testid=timeline-toggle].on').count()) === 1, w + ': the Timeline button is the one lit');
    await page.click('[data-testid=networth-toggle]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'nw', w + ': page toggle still switches to Net worth');
    await page.click('[data-tab=hide]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'hide', w + ': page toggle still hides the chart');
    await page.click('[data-tab=timeline]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'timeline', w + ': page toggle back to Timeline');
    await page.click('[data-tab=nw]'); await go(page, '#assumptions'); await go(page, '#');
    ok((await shown(page)) === 'timeline', w + ': a page toggle lasts the visit only: back on the page it is the default again');
    /* Settings control */
    await go(page, '#assumptions');
    ok((await page.locator('[data-testid=startview-card] [data-info=startview]').count()) + (await page.locator('[data-info=startview]').count()) >= 1, w + ': Settings row has an (i)');
    ok((await on(page, 'startview-timeline')) === 'true' && (await on(page, 'startview-nw')) === 'false' && (await on(page, 'startview-hide')) === 'false', w + ': Settings shows Timeline chosen by default');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), w + ': Settings has no sideways scroll');
    for (const k of ['nw', 'hide', 'timeline']) {
      await go(page, '#assumptions');
      await page.click('[data-testid=startview-' + k + ']'); await page.waitForTimeout(150);
      const ui = await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'));
      ok(ui.startView === k, w + ': choice ' + k + ' is saved (' + ui.startView + ')');
      await page.reload(); await page.waitForTimeout(900);
      await go(page, '#assumptions');
      ok((await on(page, 'startview-' + k)) === 'true', w + ': ' + k + ' still chosen after reload');
      await go(page, '#');
      ok((await shown(page)) === k, w + ': after reload the Planned page opens on ' + k + ' (' + (await shown(page)) + ')');
      if (k === 'hide') { await page.click('[data-testid=timeline-toggle]'); await page.waitForTimeout(100); ok((await shown(page)) === 'timeline', w + ': Hide default: the page toggle still opens Timeline for the session'); }
      if (k === 'nw') { await page.click('[data-testid=timeline-toggle]'); await page.waitForTimeout(100); ok((await shown(page)) === 'timeline', w + ': Net worth default: the page toggle still switches to Timeline'); await go(page, '#assumptions'); await go(page, '#'); ok((await shown(page)) === 'nw', w + ': leave and come back: Net worth again'); }
    }
    /* a saved choice survives; an old device with a saved UI and no choice gets Timeline; junk is ignored */
    await page.click('[data-testid=networth-toggle]');
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'); o.startView = 'hide'; o.tab = 'nw'; localStorage.setItem('rep-v4-ui', JSON.stringify(o)); });
    await page.reload(); await page.waitForTimeout(900);
    ok((await shown(page)) === 'hide', w + ': a saved Hide choice survives');
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'); delete o.startView; o.tab = 'nw'; localStorage.setItem('rep-v4-ui', JSON.stringify(o)); });
    await page.reload(); await page.waitForTimeout(900);
    ok((await shown(page)) === 'timeline', w + ': an existing device with no saved choice gets Timeline (old saved tab does not count)');
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'); o.startView = 'bogus'; localStorage.setItem('rep-v4-ui', JSON.stringify(o)); });
    await page.reload(); await page.waitForTimeout(900);
    ok((await shown(page)) === 'timeline', w + ': an unknown saved value falls back to Timeline');
    const cnt = await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-ui') || '{}').open);
    ok(cnt === undefined, w + ': the open/closed state itself is still never saved');
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'DV1 E2E FAILED ' + fails : 'DV1 E2E PASS'); process.exit(fails ? 1 : 0);
})();
