/* E-IDB1 e2e: node tests/storage/closed-connection.e2e.js <v4 dir>
   The browser may close the app's IndexedDB connection while the app is open. Every later edit must still be saved (stored rev goes up after each edit),
   the app must not show "storage unavailable", and the diagnostics must not claim the saved portfolio was 'cleared'. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '../../prototype/v4'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png', '.json': 'application/json' };
const web = http.createServer((q, r) => { const p = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'))); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('Content-Type', mime[path.extname(p)] || 'application/octet-stream'); r.end(b); } }); });
(async () => {
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + web.address().port, b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  let fails = 0; const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const ctx = await b.newContext({ viewport: { width: 393, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; });
  await ctx.addInitScript(() => {
    window.REP_TODAY = '2026-11-12'; window.__conns = [];
    const o = IDBFactory.prototype.open; window.__origOpen = o;
    IDBFactory.prototype.open = function () { const r = o.apply(this, arguments); r.addEventListener('success', () => window.__conns.push(r.result)); return r; };
    window.__closeAll = () => { let n = 0; window.__conns.forEach((d) => { try { d.close(); n++; } catch (e) {} }); return n; };
  });
  await page.goto(base + '/index.html#assumptions'); await page.waitForSelector('#app > *'); await page.waitForTimeout(600);
  const rev = () => page.evaluate(() => new Promise((res) => { const r = window.__origOpen.call(indexedDB, 'rep-v4-store'); r.onsuccess = () => { const d = r.result, g = d.transaction('portfolio', 'readonly').objectStore('portfolio').get('current'); g.onsuccess = () => { d.close(); res(g.result ? g.result.rev : -1); }; }; r.onerror = () => res(-2); }));
  const diag = () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('rep-v4-diag')).ev.map((e) => e.k); } catch (e) { return []; } });
  const expandAll = async () => { for (const x of await page.locator('[data-coll]').all()) if ((await x.getAttribute('aria-expanded')) !== 'true') await x.click().catch(() => {}); };
  await expandAll();
  const edit = async (p, v) => { const el = page.locator('input[data-p="' + p + '"]').first(); await el.fill(String(v)); await el.press('Enter'); await page.waitForTimeout(500); };
  let r0 = await rev(); t(r0 >= 1, 'the app stored its portfolio at start (rev ' + r0 + ')');
  await edit('g.cap', 61);
  const r1 = await rev(); t(r1 > r0, 'an edit is stored (rev ' + r0 + ' -> ' + r1 + ')');
  const n = await page.evaluate(() => window.__closeAll()); t(n >= 1, 'closed the app\'s IndexedDB connection(s): ' + n);
  await edit('g.cap', 62);
  const r2 = await rev(); t(r2 > r1, 'an edit after the connection was closed is stored (rev ' + r1 + ' -> ' + r2 + ')');
  await page.evaluate(() => window.__closeAll());
  await edit('g.cap', 63);
  const r3 = await rev(); t(r3 > r2, 'a second edit after another close is stored (rev ' + r2 + ' -> ' + r3 + ')');
  const ev = await diag(); t(ev.indexOf('cleared') < 0, 'no "cleared" diagnostic event (events: ' + ev.join(',') + ')');
  t(ev.indexOf('storage') < 0, 'no "storage" failure event');
  await page.reload(); await page.waitForSelector('#app > *'); await page.waitForTimeout(300); await expandAll();
  t((await page.locator('input[data-p="g.cap"]').first().inputValue()) === '63', 'after a reload the last edit (63) is still there');
  await b.close(); web.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
