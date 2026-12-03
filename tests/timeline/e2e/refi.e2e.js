/* B1 e2e: Timeline cash-out refinance. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/refi.e2e.js
   Checks: the what-if is read-only (typing in the boxes changes nothing stored); Apply writes h.cashOut once; the pane then shows Applied + Undo; Undo removes it and the stored portfolio equals the one before Apply. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[390, 852], [1280, 900]]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0#timeline'); await page.waitForSelector('[data-testid=tl-box]'); await page.locator('[data-testid=tl-box]').first().click();
    if (w < 900) await page.click('[data-testid=tl-seg-details]');
    const stored = async () => { try { await page.evaluate(() => (window.__app && window.__app.whenSaved ? window.__app.whenSaved() : null)); } catch (e) {} return page.evaluate(() => new Promise((res) => { const ls = () => { try { return JSON.parse(localStorage.getItem('rep-v4')); } catch (e) { return null; } }; if (!window.RepData || !window.__app || !window.__app.idb || window.__app.idb.mode !== 'indexeddb') return res(ls()); const r = indexedDB.open('rep-v4-store'); r.onerror = () => res(ls()); r.onsuccess = () => { const d = r.result, g = d.transaction('portfolio', 'readonly').objectStore('portfolio').get('current'); g.onsuccess = () => { d.close(); try { res(g.result ? window.RepData.fromV22(g.result.data) : null); } catch (e) { res(null); } }; }; })); }; /* same reader as grader/boot.js: the portfolio lives in IndexedDB (schema v22) */
    const cash = (st) => st.houses.filter((x) => x.cashOut).map((x) => x.id);
    await page.locator('[data-testid=tl-refi] summary').click(); const t = w + ': ';
    await page.locator('#tlrf-ltv').fill('80'); await page.locator('#tlrf-season').fill('12'); await page.waitForTimeout(400);
    ok((await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'tlrf-season', t + 'the typed box keeps focus while the result updates');
    const before = await stored(); ok(cash(before).length === 0, t + 'what-if is read-only: nothing stored after typing in the boxes');
    ok(/Apply writes this refinance/.test(await page.locator('[data-testid=tl-refi-honest]').innerText()), t + 'the note says what Apply changes');
    await page.locator('[data-testid=tl-refi-apply]').click(); await page.waitForTimeout(500);
    const after = await stored(); ok(cash(after).length === 1, t + 'Apply writes exactly one refinance record');
    const rec = after.houses.find((x) => x.cashOut).cashOut; ok(rec.ltv === 80 && rec.after >= 12, t + 'the record has the typed numbers ' + JSON.stringify(rec));
    ok((await page.locator('[data-testid=tl-refi-applied]').count()) === 1, t + 'the pane shows Applied');
    const strip = (st) => JSON.stringify(st.houses.map((x) => { const y = Object.assign({}, x); delete y.cashOut; return y; }));
    ok(strip(after) === strip(before), t + 'Apply changes only the cashOut record on that asset');
    await page.locator('[data-testid=tl-refi-undo]').click(); await page.waitForTimeout(500);
    const undone = await stored(); ok(cash(undone).length === 0 && strip(undone) === strip(before), t + 'Undo removes it and the portfolio equals the one before Apply');
    ok(errs.length === 0, t + 'no page errors ' + errs.join(' | '));
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
