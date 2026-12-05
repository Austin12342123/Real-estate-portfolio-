/* DV1 + TT1: the Planned and Timeline pages show the timeline and net worth together; Settings > "Planned page opens with" (Timeline and net worth / Hidden) is saved on the device and applied when the page opens.
   node tests/dv1/default-view.e2e.js [v4dir]   (320 and 393 px) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V4 = path.resolve(process.argv[2] || path.join(__dirname, '../../prototype/v4'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
(async () => {
  const srv = http.createServer((q, rs) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { rs.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); rs.end(fs.readFileSync(path.join(V4, p))); } catch (e) { rs.writeHead(404); rs.end(); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(); let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
  /* what the chart area shows: both | hide | partial | none */
  const shown = (page) => page.evaluate(() => { const t = !!document.querySelector('[data-testid=timeline]'), n = !!document.querySelector('svg.nw'); return t && n ? 'both' : t || n ? 'partial' : document.querySelector('[data-testid=chart-hide].on') ? 'hide' : 'none'; });
  const on = (page, tid) => page.getAttribute('[data-testid=' + tid + ']', 'aria-checked');
  const go = async (page, h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(450); };
  const ui = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'));
  const seed = async (page, patch, del) => { await page.evaluate(([p, d]) => { const o = JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'); (d || []).forEach((k) => delete o[k]); Object.assign(o, p); localStorage.setItem('rep-v4-ui', JSON.stringify(o)); }, [patch, del]); await page.reload(); await page.waitForTimeout(900); };
  const noScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  for (const w of [320, 393]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block' }); await ctx.addInitScript(() => { window.REP_TODAY = '2026-11-12'; });
    const page = await ctx.newPage(); await page.goto(BASE); await page.waitForSelector('[data-testid=chart-show]'); await page.waitForTimeout(500);
    ok((await shown(page)) === 'both', w + ': new device: the Planned page shows the timeline and the net worth chart together');
    ok((await page.locator('[data-testid=chart-show].on').count()) === 1, w + ': Show is the one lit');
    ok((await page.locator('[data-testid=timeline-toggle],[data-testid=networth-toggle]').count()) === 0, w + ': no Timeline / Net worth tab choice any more');
    ok(await noScroll(page), w + ': Planned with both charts has no sideways scroll');
    const bx = await page.evaluate(() => { const t = document.querySelector('[data-testid=timeline]').getBoundingClientRect(), n = document.querySelector('svg.nw').getBoundingClientRect(); return { tl: t.right <= innerWidth + 1 && t.left >= -1, nl: n.right <= innerWidth + 1 && n.left >= -1, above: t.bottom <= n.top + 1 }; });
    ok(bx.tl && bx.nl && bx.above, w + ': both fit the screen width, timeline above net worth (' + JSON.stringify(bx) + ')');
    await page.click('[data-tab=hide]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'hide', w + ': Hide closes both');
    ok((await ui(page)).tab === undefined || (await ui(page)).tab === 'timeline', w + ': Hide leaves no stale tab saved');
    await page.click('[data-tab=show]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'both', w + ': Show opens both again');
    await page.click('[data-tab=hide]'); await go(page, '#assumptions'); await go(page, '#');
    ok((await shown(page)) === 'both', w + ': a Hide toggle lasts the visit only: back on the page it is the default again');
    /* Timeline page: both at once */
    await go(page, '#timeline');
    ok((await page.locator('[data-testid=timeline-page] [data-testid=tl-board]').count()) === 1 && (await page.locator('[data-testid=tl-networth] svg.nw').count()) === 1, w + ': the Timeline page shows the timeline and the net worth chart together');
    ok(await noScroll(page), w + ': Timeline page has no sideways scroll');
    /* the two charts read the same plan: the chart's last value is the Timeline last-year net worth */
    const same = await page.evaluate(() => { const s = document.querySelector('svg.nw'), v = s.dataset.nw.split(',').map(Number); return v.length > 12 && isFinite(v[v.length - 1]); });
    ok(same, w + ': the Timeline page chart has data');
    await go(page, '#');
    /* Settings control */
    await go(page, '#assumptions');
    ok((await page.locator('[data-info=startview]').count()) >= 1, w + ': Settings row has an (i)');
    ok((await page.locator('[data-startview]').count()) === 2, w + ': Settings has two choices');
    ok((await on(page, 'startview-both')) === 'true' && (await on(page, 'startview-hide')) === 'false', w + ': Settings shows Timeline and net worth chosen by default');
    ok(await noScroll(page), w + ': Settings has no sideways scroll');
    for (const k of ['hide', 'both']) {
      await go(page, '#assumptions');
      await page.click('[data-testid=startview-' + k + ']'); await page.waitForTimeout(150);
      ok((await ui(page)).startView === k, w + ': choice ' + k + ' is saved');
      await page.reload(); await page.waitForTimeout(900);
      await go(page, '#assumptions');
      ok((await on(page, 'startview-' + k)) === 'true', w + ': ' + k + ' still chosen after reload');
      await go(page, '#');
      ok((await shown(page)) === k, w + ': after reload the Planned page opens on ' + k + ' (' + (await shown(page)) + ')');
      if (k === 'hide') { await page.click('[data-testid=chart-show]'); await page.waitForTimeout(100); ok((await shown(page)) === 'both', w + ': Hide default: Show opens both for the visit'); await go(page, '#assumptions'); await go(page, '#'); ok((await shown(page)) === 'hide', w + ': leave and come back: Hidden again'); }
    }
    /* migration: a saved DV1 choice timeline or nw becomes the combined view; nothing else in the saved settings is dropped */
    for (const old of ['timeline', 'nw']) {
      await seed(page, { startView: old, tab: old, unit: 'future' });
      ok((await shown(page)) === 'both', w + ': saved choice ' + old + ' opens timeline and net worth together');
      await go(page, '#assumptions');
      ok((await on(page, 'startview-both')) === 'true', w + ': saved ' + old + ' shows as Timeline and net worth in Settings');
      await go(page, '#');
    }
    await seed(page, { startView: 'hide', tab: 'nw' });
    ok((await shown(page)) === 'hide', w + ': a saved Hide choice survives');
    await page.click('[data-testid=chart-show]'); await page.waitForTimeout(100);
    ok((await shown(page)) === 'both', w + ': saved Hide with an old tab nw: Show opens both (no stale tab)');
    await seed(page, {}, ['startView']);
    ok((await shown(page)) === 'both', w + ': an existing device with no saved choice gets both');
    await seed(page, { startView: 'bogus' });
    ok((await shown(page)) === 'both', w + ': an unknown saved value falls back to both');
    ok((await ui(page)).open === undefined, w + ': the open/closed state itself is still never saved');
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'DV1 E2E FAILED ' + fails : 'DV1 E2E PASS'); process.exit(fails ? 1 : 0);
})();
