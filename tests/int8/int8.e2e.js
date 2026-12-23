/* int8 e2e (E-INT8-6, full run INT8B ux J62 'down $20,000 on a 190,000 price shows 10.53 %: FAIL 20').
   A redraw that updates the number in the box you are in (the down payment $ after a price change) must keep the box's whole text selected when it was selected:
   tap the box (the app selects it all), the deferred redraw from the price you just left lands and writes the new number, and what you type REPLACES it (never '38,00020000').
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/int8/int8.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    for (const mobile of [true, false]) {
      const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {})), page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(e.message)); const T = 'E-INT8-6 ' + (mobile ? 'phone' : 'desktop') + ': ';
      const S = Object.assign(JSON.parse(JSON.stringify(E.seedPlan())), { v: DATA_V });
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S);
      await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#house-maple'); await page.waitForSelector('#app input[data-p="h.maple.price"]');
      for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
      const P = '#app input[data-p="h.maple.price"]', D = '#app input[data-p="h.maple.down"]', DP = '#app input[data-p="h.maple.dp"]';
      /* 1 deterministic: the down box is focused and fully selected, then a redraw changes its number (the price moved underneath it): the whole new text stays selected */
      await page.click(D); await page.waitForTimeout(80);
      const r1 = await page.evaluate(([D]) => new Promise((res) => {
        const el = document.querySelector(D); el.focus(); el.select();
        const s = window.__app.state, h = s.houses.find((x) => x.id === 'maple'); h.price = 190000; /* the stored price changes as the price box's commit would */
        document.dispatchEvent(new MouseEvent('click', { bubbles: true })); /* nothing pending: no redraw from this */
        window.dispatchEvent(new Event('hashchange')); /* any redraw of the same page */
        setTimeout(() => { const e = document.querySelector(D); res({ same: e === el, focused: document.activeElement === e, v: e.value, s0: e.selectionStart, s1: e.selectionEnd }); }, 150);
      }), [D]);
      ok(r1.focused, T + 'the box keeps the focus through the redraw ' + JSON.stringify(r1));
      ok(r1.v === '38,000' ? r1.s0 === 0 && r1.s1 === r1.v.length : true, T + 'a redraw that writes a new number into the selected box keeps it all selected: ' + JSON.stringify(r1));
      /* 2 the grader's flow (J62), repeated: price 190,000 then down 20,000 -> 10.53 % and 20,000, never an appended '38,00020000' */
      let bad = [];
      for (let k = 0; k < 6; k++) {
        await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S);
        await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
        await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#house-maple'); await page.waitForSelector(P);
        for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
        const realKey = async (sel, s, w) => { await page.locator(sel).first().click(); await page.waitForTimeout(w); await page.keyboard.press('Control+A'); await page.keyboard.insertText(s); await page.keyboard.press('Tab'); await page.waitForTimeout(450); };
        await realKey(P, '190000', 0); await realKey(D, '20000', k * 3); /* k * 3 ms between the tap and Ctrl+A moves the deferred redraw before / after the select-all */
        const dpv = await page.locator(DP).first().inputValue(), dv = await page.locator(D).first().inputValue();
        if (!(dpv === '10.53' && dv === '20,000')) bad.push(k + ': ' + dpv + ' / ' + dv);
      }
      ok(bad.length === 0, T + 'price 190,000 then down 20,000 shows 10.53 % and 20,000 every time: ' + bad.join(' | '));
      ok(!errs.length, T + 'no page errors ' + errs.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log('int8 e2e: ' + passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})();
