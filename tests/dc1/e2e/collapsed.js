/* DC1: every dropdown starts collapsed. node tests/dc1/e2e/collapsed.js [v4dir]   (default prototype/v4; 393 and 1280 px)
   open sections -> open within the page; switch page and come back -> collapsed; reload -> collapsed;
   old saved coll/open keys ignored; saved UI state has no open/closed keys; typed values survive;
   Health collapsed header carries a one-line verdict. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V4 = path.resolve(process.argv[2] || path.join(__dirname, '../../../prototype/v4'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const nOpen = (page) => page.evaluate(() => document.querySelectorAll('[aria-expanded="true"], details[open]').length);
(async () => {
  const srv = http.createServer((q, rs) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { rs.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); rs.end(fs.readFileSync(path.join(V4, p))); } catch (e) { rs.writeHead(404); rs.end(); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(); let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
  for (const w of [393, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block' }); await ctx.addInitScript(() => { window.REP_TODAY = '2026-11-12'; });
    const page = await ctx.newPage(); await page.goto(BASE); await page.waitForTimeout(1000);
    ok((await nOpen(page)) === 0, w + ': fresh open: nothing expanded');
    const hv = await page.evaluate(() => { const e = document.querySelector('[data-testid=checks-ok],[data-testid=checks-flag]'); return e ? e.textContent : ''; });
    ok(/checks are in the safe range|Tight:|Not affordable:/.test(hv), w + ': Health collapsed verdict line: ' + hv.slice(0, 70));
    await page.click('[data-testid=checks-details]'); await page.waitForTimeout(80);
    ok((await page.getAttribute('[data-testid=checks-details]', 'aria-expanded')) === 'true' && (await page.locator('[data-testid=checks-list]').count()) === 1, w + ': Health Details opens on the first tap');
    for (const b of await page.$$('[data-coll][aria-expanded="false"]')) { try { await b.click({ timeout: 800 }); } catch (e) {} }
    ok((await nOpen(page)) > 0, w + ': sections open within the visit');
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'); o.coll = { more: false, afford: false, checks: false }; o.open = true; localStorage.setItem('rep-v4-ui', JSON.stringify(o)); });
    for (const r of ['#finances', '#assumptions', '#']) { await page.evaluate((h) => { location.hash = h; }, r); await page.waitForTimeout(500); }
    ok((await nOpen(page)) === 0, w + ': switch page and come back: collapsed');
    await page.reload(); await page.waitForTimeout(1000);
    ok((await nOpen(page)) === 0, w + ': reload: collapsed (old saved open state ignored)');
    const ui = await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-ui') || '{}'));
    const bad = ['coll', 'open', 'addLoanOpen', 'addMore'].filter((k) => k in ui);
    ok(bad.length === 0, w + ': saved UI state has no open/closed keys' + (bad.length ? ' (' + bad + ')' : ''));
    /* asset page: every section collapsed too (Loan option, Rent & expenses, Funded by the trust ...) */
    await page.evaluate(() => { location.hash = '#house-maple'; }); await page.waitForTimeout(600);
    ok((await page.locator('[data-coll]').count()) > 3 && (await nOpen(page)) === 0, w + ': asset page: sections present, all collapsed');
    if (await page.locator('[data-testid=scorecard-details]').count()) {
      await page.click('[data-testid=scorecard-details]'); await page.waitForTimeout(80);
      ok((await page.getAttribute('[data-testid=scorecard-details]', 'aria-expanded')) === 'true' && (await page.locator('[data-testid=scorecard-list]').count()) === 1, w + ': Can I buy this? Details opens on the first tap');
    }
    /* typed value survives a reload while sections reset */
    await page.evaluate(() => { location.hash = '#assumptions'; }); await page.waitForTimeout(500);
    for (const b of await page.$$('[data-coll][aria-expanded="false"]')) { try { await b.click({ timeout: 800 }); } catch (e) {} }
    const inp = page.locator('label.f input:not([readonly]):not([disabled])').first(); const nm = await inp.getAttribute('data-k');
    await inp.fill('7.25'); await inp.blur(); await page.waitForTimeout(600);
    const typed = await inp.inputValue(); await page.reload(); await page.waitForTimeout(1000);
    await page.evaluate(() => { location.hash = '#assumptions'; }); await page.waitForTimeout(500);
    ok((await nOpen(page)) === 0, w + ': settings page collapsed after reload');
    for (const b of await page.$$('[data-coll][aria-expanded="false"]')) { try { await b.click({ timeout: 800 }); } catch (e) {} }
    const after = await page.locator('label.f input[data-k="' + nm + '"]').first().inputValue().catch(() => 'MISSING');
    ok(nm && after === typed && /7\.25/.test(after), w + ': typed value still there after reload (' + nm + ': ' + typed + ' -> ' + after + ')');
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'DC1 E2E FAILED ' + fails : 'DC1 E2E PASS'); process.exit(fails ? 1 : 0);
})();
