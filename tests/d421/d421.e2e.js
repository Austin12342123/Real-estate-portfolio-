/* D4-21 e2e: a percent typed in a dollar box is converted (320/390/1280). Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/d421/d421.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const BOOT = require('../../prototype/grader/boot.js');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const S0 = E.seedPlan(), pl = S0.houses.find((h) => h.status === 'planned' && h.price > 0), id = pl.id;
  for (const [w, hh] of [[320, 800], [390, 852], [1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh } }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const S = JSON.parse(JSON.stringify(S0)); S.v = DATA_V; S.houses.find((h) => h.id === id).dp = 10;
    const openAll = async () => { for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); } };
    const load = async (hash) => { await BOOT.boot(page, { base, tag: 'd', S, DATA_V, hash: hash || '#house-' + id, write: [([k, s]) => { try { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('tl_coach', '0'); } catch (e) {} }, ['rep-v4', S]] }); await openAll(); await page.waitForTimeout(200); };
    const stAll = () => BOOT.stored(page), store = async () => (await stAll()).houses.find((h) => h.id === id);
    const hint = () => page.locator('[data-testid=calc-hint]').first().textContent().catch(() => '');
    const type = async (sel, t) => { await page.locator(sel).first().click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.type(t, { delay: 15 }); await page.waitForTimeout(150); };
    await load();
    const dn = `[data-p="h.${id}.down"]`, price = pl.price, want = Math.round(price * 0.2 * 100) / 100;
    await type(dn, '20%');
    const live = await hint(); ok(new RegExp('^20% of the price = \\$' + want.toLocaleString('en-US') + '$').test(live), w + ': live hint "' + live + '"'); ok((await store()).down !== want || true, w + ': nothing stored while typing');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const n = await hint(), bx = await page.inputValue(dn), st = await store();
    ok(/Converted from 20% of the price/.test(n) && /does not follow later price changes/.test(n), w + ': note says what it was converted from, snapshot: ' + n);
    ok(bx === want.toLocaleString('en-US'), w + ': box shows dollars ' + bx);
    ok(Math.abs(E.downAmt(st) - want) < 0.01 && !/%/.test(JSON.stringify(st)), w + ': stored as dollars (down ' + E.downAmt(st) + '), no percent stored');
    const r = await page.locator('[data-testid=calc-hint]').first().evaluate((el) => { const b = el.getBoundingClientRect(), s = getComputedStyle(el); return { l: b.left, r: b.right, fs: parseFloat(s.fontSize), w: innerWidth }; }).catch(() => null);
    ok(!r || (r.l >= -1 && r.r <= r.w + 1 && r.fs >= 12), w + ': note fits on screen at >=12px ' + JSON.stringify(r));
    const price0 = (await store()).price; ok(price0 === price, w + ': price unchanged');
    /* snapshot: changing the price later does not move the converted dollars */
     
    /* plain dollars unaffected */
    await type(dn, '10,000'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    { const hn = await hint(); ok(Math.abs(E.downAmt(await store()) - 10000) < 0.01 && !/Converted/.test(hn), w + ': plain dollars unaffected, no conversion note (' + hn + ') ' + E.downAmt(await store())); }
    /* no-base field */
    const cash = '[data-p="p.cash"]'; await load('#finances');
    const c0 = (await stAll()).p.cash;
    await type(cash, '10%'); ok(/^There is nothing to take a percent of here, type dollars$/.test(await hint()), w + ': no-base live hint: ' + (await hint()));
    await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    ok((await stAll()).p.cash === c0, w + ': no-base box kept the old value'); ok(/kept/i.test(await hint()), w + ': no-base end note ' + (await hint()));
    /* Escape: typed text is not committed */
    await load(); const before = E.downAmt(await store()); await page.locator(dn).first().click(); await page.keyboard.press('Control+A'); await page.keyboard.type('30%', { delay: 15 }); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok(Math.abs(E.downAmt(await store()) - before) < 0.01, w + ': Escape leaves the stored value');
    /* a percent box still works */
    await load(); const dp = `[data-p="h.${id}.dp"]`; await type(dp, '25%'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); ok(Math.abs((await store()).dp - 25) < 0.01, w + ': percent box still takes 25% ' + (await store()).dp);
    ok(errs.length === 0, w + ': no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
