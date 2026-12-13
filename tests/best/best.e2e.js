/* BA0 e2e: Best available (route #best). Real browser at 320 / 390 / 1280: open from Planned, sort, filter, add, the result is appended LAST.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/best.e2e.js   (SHOTS=dir saves 390 screenshots, light and dark) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const PAGE_OPTS = { autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } }; /* BA10: the page's own options (Let the app pick, cash flowing first, the 5 / 3 floors); the engine reference is called with the same ones */
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const state = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 6); S.v = DATA_V; return S; };
/* BA8: the list now shows while the scan runs; every wait below means the FINISHED scan (progress line gone, list or empty state present) */
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]'), null, { timeout: 60000 });
const num = (t) => +String(t).replace(/[^0-9.\-]/g, '');
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [1280, 900]]) {
    for (const scheme of w === 390 ? ['light', 'dark'] : ['light']) {
      const tag = w + ' ' + scheme + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme }), page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
      const S = state();
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
      await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
      await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
      await page.waitForSelector('[data-testid=summary]');
      /* open from the Planned page */
      const link = page.locator('[data-testid=best-link]'); await link.scrollIntoViewIfNeeded();
      ok(await link.count() === 1, tag + 'Planned page has a Best available entry');
      await link.click();
      await SETTLED(page);
      ok(await page.locator('[data-testid=best-card]').count() >= 3, tag + 'cards listed');
      const first = async () => (await page.locator('[data-testid=best-card]').first().getAttribute('data-bestid'));
      const want = E.bestAvailable(S, { ...PAGE_OPTS,  }).list;
      ok((await first()) === want[0].id, tag + 'top card = engine rank 1 (' + want[0].id + ')');
      const txt = (await page.locator('[data-testid=best-card]').first().innerText()).replace(/\s+/g, ' ');
      ok(/cash needed/i.test(txt) && /cash flow/i.test(txt) && /dscr/i.test(txt) && /add to plan/i.test(txt) && !/NaN|undefined/.test(txt), tag + 'card shows the key numbers and the button: ' + txt.slice(0, 120));
      ok((await page.locator('[data-testid=best-why]').first().innerText()).length > 20, tag + 'why line present');
      /* no horizontal overflow, text >= 12px, taps >= 44px */
      const geo = await page.evaluate(() => {
        const d = document.documentElement, small = [], tap = [];
        document.querySelectorAll('#app *').forEach((n) => { const c = getComputedStyle(n); if (n.childNodes.length && [...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && parseFloat(c.fontSize) < 12 && c.display !== 'none') small.push(n.className + ':' + c.fontSize); });
        document.querySelectorAll('[data-testid^=best-sort-],[data-testid^=best-type-],[data-testid^=best-price-],[data-testid=best-add],[data-testid=best-back],[data-testid=best-loan],[data-testid=best-region],[data-testid=best-clear]').forEach((n) => { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) tap.push(n.dataset.testid + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
        return { over: d.scrollWidth - d.clientWidth, small, tap };
      });
      ok(geo.over <= 0, tag + 'no horizontal overflow (' + geo.over + ')'); ok(!geo.small.length, tag + 'text >= 12px ' + geo.small.slice(0, 3)); ok(!geo.tap.length, tag + 'taps >= 44px ' + geo.tap.slice(0, 3));
      if (process.env.SHOTS && w === 390) await page.screenshot({ path: path.join(process.env.SHOTS, 'best-390-' + scheme + '.png'), fullPage: false });
      if (scheme === 'dark') { ok(errs.length === 0, tag + 'no page errors ' + errs.join('|')); await ctx.close(); continue; }
      /* BA7 filters: loan (always there), region (only when the catalog has regions), active-filters line, clear all, saved across reload, plain empty state */
      ok(await page.locator('[data-testid=best-active]').count() === 0, tag + 'no active-filter line while nothing is filtered');
      const F = E.bestFacets(), loan = F.loans.find((l) => l.id === 'dscr') || F.loans[0];
      await page.selectOption('[data-testid=best-loan]', loan.id); await SETTLED(page);
      const wantL = E.bestAvailable(S, { ...PAGE_OPTS, loanId: loan.id, limit: 10 }).list.map((r) => r.id);
      const gotL = await page.locator('[data-testid=best-list] [data-testid=best-card]').evaluateAll((n) => n.map((x) => x.dataset.bestid));
      ok(JSON.stringify(gotL) === JSON.stringify(wantL) && wantL.length > 0, tag + 'loan filter = engine ' + wantL.join());
      ok(/Showing only/.test(await page.locator('[data-testid=best-active-list]').innerText()) && (await page.locator('[data-testid=best-clear]').count()) === 1, tag + 'active filter shown with Clear all');
      const geo2 = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, tap: [...document.querySelectorAll('[data-testid=best-loan],[data-testid=best-region],[data-testid=best-clear]')].filter((n) => n.getBoundingClientRect().height < 43.5).map((n) => n.dataset.testid) }));
      ok(geo2.over <= 0 && !geo2.tap.length, tag + 'filter row: no overflow, taps >= 44 ' + geo2.tap);
      await page.reload(); await page.waitForSelector('[data-testid=best-loan]', { timeout: 60000 });
      ok((await page.locator('[data-testid=best-loan]').inputValue()) === loan.id, tag + 'filter choice is saved (key rep-v4-best-filters) and restored after reload');
      if (F.regions.length) {
        await page.selectOption('[data-testid=best-region]', F.regions[0].id); await SETTLED(page);
        const wantR = E.bestAvailable(S, { ...PAGE_OPTS, loanId: loan.id, region: F.regions[0].id, limit: 10 }).list.map((r) => r.id);
        ok(JSON.stringify(await page.locator('[data-testid=best-list] [data-testid=best-card]').evaluateAll((n) => n.map((x) => x.dataset.bestid))) === JSON.stringify(wantR), tag + 'region + loan filter = engine');
        if (wantR.length) ok(/\S/.test(await page.locator('[data-testid=best-facts]').first().innerText()), tag + 'card shows its region');
      } else ok(await page.locator('[data-testid=best-region]').count() === 0, tag + 'no region select while no entry has a region');
      await page.click('[data-testid=best-type-business]'); await page.selectOption('[data-testid=best-loan]', 'sba7a'); /* BA5: the Loan list follows the Type (was 'cashh', not a business loan) */
      await SETTLED(page);
      await page.click('[data-testid=best-clear]'); await SETTLED(page);
      ok((await page.locator('[data-testid=best-loan]').inputValue()) === 'all' && (await page.locator('[data-testid=best-active]').count()) === 0 && (await page.locator('[data-testid=best-type-all]').getAttribute('aria-pressed')) === 'true', tag + 'Clear all resets every filter');
      ok(JSON.parse(await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /rep-v4-best-filters$/.test(x)); return localStorage.getItem(k) || 'null'; })).loan === 'auto', tag + 'cleared choice is saved too (stored as auto)');
      /* sort chips */
      for (const s of ['cashflow', 'cash', 'coc', 'dscr']) {
        await page.click('[data-testid=best-sort-' + s + ']'); await SETTLED(page);
        const exp = E.bestAvailable(S, { ...PAGE_OPTS, sort: s }).list[0].id;
        ok((await first()) === exp, tag + 'sort ' + s + ' top = engine (' + exp + ')');
        ok((await page.locator('[data-testid=best-sort-' + s + ']').getAttribute('aria-pressed')) === 'true', tag + 'sort ' + s + ' chip pressed');
      }
      await page.click('[data-testid=best-sort-networth]');
      /* type filter */
      await page.click('[data-testid=best-type-business]'); await SETTLED(page);
      const ids = await page.locator('[data-testid=best-list] [data-testid=best-card]').evaluateAll((n) => n.map((x) => x.dataset.bestid));
      ok(ids.length > 0 && ids.every((i) => /biz|business/.test(i)), tag + 'type Business shows only businesses ' + ids.join());
      /* price filter with nothing: empty state */
      await page.click('[data-testid=best-type-house]'); await page.click('[data-testid=best-price-hi]');
      await SETTLED(page); /* BA5: every Type x Price now has examples; the old empty state (Homes over $1M) is gone: at least 10 cards (affordable first, then the not-affordable section) */
      ok(await page.locator('[data-testid=best-card]').count() >= 10, tag + 'Homes over $1M shows >= 10 examples (was: empty state)');
      await page.click('[data-testid=best-type-all]'); await page.click('[data-testid=best-price-any]'); await SETTLED(page);
      /* add the top pick: appended LAST in the planned list, same numbers as the engine */
      const topId = await first(), nBefore = (await page.evaluate(() => window.__app.state.houses.length));
      const prev = await page.evaluate(() => JSON.stringify(window.__app.state.houses.map((x) => x.id + ':' + x.price)));
      await page.locator('[data-testid=best-card]').first().locator('[data-testid=best-add]').click();
      await page.waitForFunction((n) => window.__app.state.houses.length === n + 1, nBefore);
      const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
      const planned = st.houses.filter((x) => x.status !== 'owned'), last = planned[planned.length - 1], ex = E.bestAvailable(S, { ...PAGE_OPTS,  }).list[0].ex;
      ok(last.addr === ex.name && last.price === E.exampleAsset(ex).price && last.status === 'planned', tag + 'added asset is the LAST planned asset: ' + last.addr);
      ok(JSON.stringify(st.houses.slice(0, nBefore).map((x) => x.id + ':' + x.price)) === prev, tag + 'nothing else replaced or reordered');
      const S2 = E.normalize(JSON.parse(JSON.stringify(st))); ok(Math.abs(E.planR(S2).horizon.nw - E.bestAvailable(S, { ...PAGE_OPTS, limit: 50 }).list.find((r) => r.id === topId).nwEnd) < 1, tag + 'plan after adding = the card number');
      ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
      await ctx.close();
    }
  }
  /* Add flow entry */
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }), page = await ctx.newPage(); const S = state();
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#add'); await page.waitForSelector('[data-testid=best-from-add]');
    await page.click('[data-testid=best-from-add]'); await SETTLED(page);
    ok(await page.locator('[data-testid=best-card]').count() > 0, 'reachable from the Add screen'); await ctx.close(); }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
