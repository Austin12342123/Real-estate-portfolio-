/* SMP1 e2e: a real (owned) asset is added; viewing and loading a sample includes it in buy order; the user's own data is kept in Saved, unchanged.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/smp1/smp1.e2e.js */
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
const state = () => {
  const S = E.seedPlan(); S.houses = [];
  S.houses.push(E.newHouse({ id: 'myreal', addr: '77 Real Ave', status: 'owned', type: 'house', price: 180000, dp: 20, rate: 6.5, loanId: 'custom', rent: 1800, tax: 180, ins: 90, paid: 20 }));
  S.v = DATA_V; return S;
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const w of [320, 390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + 'px: ';
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', state()]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#assumptions');
    await page.waitForSelector('[data-testid=samples-card], #app [data-coll]');
    for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
    const note = page.locator('[data-testid=samples-real-note]');
    ok(/Samples include your real assets/.test(await note.innerText()), tag + 'the samples note says "Samples include your real assets"');
    const ib = note.locator('[data-info]').first();
    if (await ib.count()) { const bb = await ib.boundingBox(); ok(bb.width >= 43.5 && bb.height >= 43.5, tag + 'the (i) button is a 44px tap target (' + Math.round(bb.width) + 'x' + Math.round(bb.height) + ')'); await ib.click(); await page.waitForTimeout(150); const t = await page.locator('body').innerText(); ok(/never changed|are never changed/.test(t) && /Samples \+ real/.test(t), tag + 'the (i) explains it'); await page.keyboard.press('Escape'); await page.mouse.click(5, 5); }
    else ok(false, tag + 'the note has an (i) button');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal scroll');
    const fs12 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid=samples-real-note]')).fontSize)); ok(fs12 >= 12, tag + 'note text >= 12px (' + fs12 + ')');
    /* view: the confirm names the real asset */
    await page.click('[data-testid=load-big]');
    const ct = await page.locator('[role=alertdialog]').innerText();
    ok(/Your 1 real asset is included/.test(ct), tag + 'the confirm says your real asset is included: ' + ct.slice(-90));
    await page.click('[data-big-yes]'); await page.waitForTimeout(250);
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const want = E.sampleFor(E.seedBig, { houses: state().houses });
    ok(st.houses.some((h) => h.id === 'myreal' && h.status === 'owned'), tag + 'the loaded sample includes the real asset');
    ok(st.houses.length === E.seedBig().houses.length + 1, tag + 'every other sample asset is still there (' + st.houses.length + ')');
    const pos = st.houses.findIndex((h) => h.id === 'myreal'), exp = want.houses.findIndex((h) => h.id === 'myreal');
    ok(pos === exp && pos >= 0, tag + 'it sits at its buy-order place, ' + (pos + 1) + ' of ' + st.houses.length + ' (engine says ' + (exp + 1) + ')');
    ok(st.houses.slice(0, pos).every((h) => h.status === 'owned' && (+h.paid || 0) >= 20), tag + 'only assets bought earlier come before it');
    /* the user's own plan is filed in Saved, unmodified */
    const saved = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('rep-v4-saved') || '[]'); } catch (e) { return null; } });
    const rec = saved && saved.find((r) => /before/.test(r.name));
    ok(!!rec && rec.state.houses.length === 1 && rec.state.houses[0].id === 'myreal' && rec.state.houses[0].addr === '77 Real Ave' && rec.state.houses[0].rent === 1800, tag + 'your previous portfolio is filed in Saved, unchanged ' + (rec ? '' : JSON.stringify(Object.keys(await page.evaluate(() => Object.assign({}, localStorage))))));
    /* SMP2: sampleIds survive a reload (rep-v4 / IndexedDB), and a second sample load keeps the real asset exactly once */
    const ids1 = st.sampleIds;
    ok(Array.isArray(ids1) && ids1.length === E.seedBig().houses.length && !ids1.includes('myreal'), tag + 'S.sampleIds lists the sample\'s assets, not yours');
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#assumptions'); await page.waitForTimeout(500);
    const st2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    /* E-SMP3-1: sampleOwned must be DEFINED and non-empty (seedBig owns maple, cedar, auto); comparing two undefined values passed vacuously before */
    ok(Array.isArray(st.sampleOwned) && st.sampleOwned.length > 0 && Array.isArray(st2.sampleOwned) && st2.sampleOwned.length > 0, tag + 'sampleOwned is defined and non-empty before and after the reload (' + JSON.stringify(st2.sampleOwned) + ')');
    ok(JSON.stringify(st2.sampleIds) === JSON.stringify(ids1) && JSON.stringify(st2.sampleOwned) === JSON.stringify(st.sampleOwned), tag + 'sampleIds and sampleOwned are the same after a reload');
    for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
    const hasStretch = await page.evaluate(() => !!document.querySelector('[data-testid=load-stretch]'));
    ok(hasStretch, tag + 'the Stretch sample button is there after the reload (the second-load check must not skip)');
    if (hasStretch) {
      await page.click('[data-testid=load-stretch]'); await page.click('[data-stretch-yes]'); await page.waitForTimeout(250);
      const st4 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
      ok(st4.houses.filter((h) => h.id === 'myreal').length === 1 && st4.houses.length === E.seedStretch().houses.length + 1, tag + 'second sample load after a reload keeps your asset once (' + st4.houses.length + ')');
    }
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal scroll after loading');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
