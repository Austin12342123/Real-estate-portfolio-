/* Accuracy audit round 3: generic render scan. For every scenario, at 320 and 390 px, render every page (Planned / Real / Saved home, Finances (planned + real),
   Timeline, Settings, Best, Order, Learn, Add, each asset-type list, every asset page), first as loaded (collapsed) then with every section expanded, and FAIL on
   - visible text matching NaN | undefined | Infinity | $- | a bare '--' | null
   - a page wider than the viewport (document scrollWidth > viewport + 1), with the widest offending element
   - any page error.
   Usage: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/audit/scan.js <scenarios.js> <out.csv> [ids...]
   Writes one CSV row per (scenario, width, route, state) with verdict PASS/FAIL and the offending snippets. Exit code 1 if any FAIL. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
const BAD = /NaN|undefined|Infinity|\$-|\$−|(?<![\w\-–—])--(?![\w\-])|\bnull\b/g;
const WIDTHS = (process.env.WIDTHS || '320,390').split(',').map(Number);
(async () => {
  const sc = require(path.resolve(process.argv[2])), outF = path.resolve(process.argv[3]), only = process.argv.slice(4);
  const rows = ['scenario,width,route,state,verdict,detail'];
  let fails = 0;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const s of sc.list) {
    if (only.length && !only.includes(s.id)) continue;
    for (const W of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: W, height: 800 } }), page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
      const S = Object.assign({}, s.S, { v: DATA_V });
      await page.evaluate(([k, st, ls]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(st)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); for (const kk in ls || {}) localStorage.setItem(kk, ls[kk]); }, ['rep-v4', S, s.ls]);
      await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
      try { await page.waitForFunction(() => window.__app && window.__app.state && document.querySelector('[data-page]'), null, { timeout: 20000 }); } catch (e) { rows.push([s.id, W, 'boot', '', 'FAIL', 'no app ' + errs.join(' | ')].join(',')); fails++; await ctx.close(); continue; }
      await page.waitForTimeout(300);
      const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
      const types = [...new Set(st.houses.map((h) => h.type || 'house'))];
      const routes = s.routes || ['', 'real:', 'saved:', 'finances', 'real:finances', 'timeline', 'real:timeline', 'settings', 'best', 'order', 'learn', 'add', ...types.map((t) => 'assets/' + t), ...st.houses.map((h) => 'h/' + h.id), ...st.houses.filter((h) => h.status === 'owned').slice(0, 3).map((h) => 'real:h/' + h.id)];
      for (const r of routes) {
        const m = /^(real|saved):/.exec(r), view = m ? m[1] : 'planned', rr = r.replace(/^(real|saved):/, '');
        const hs = rr.startsWith('h/') ? 'house-' + rr.slice(2) : rr.startsWith('assets/') ? 'assets-' + rr.slice(7) : rr === 'settings' ? 'assumptions' : rr; /* the app's hash names (20-state.js routeOf) */
        await page.evaluate((hs) => { location.hash = '#' + hs; }, hs);
        await page.waitForTimeout(200);
        await page.evaluate((v) => { const b = document.querySelector('[data-page=' + v + ']'); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); }, view);
        await page.waitForTimeout(250);
        for (const state of ['collapsed', 'expanded']) {
          if (state === 'expanded') {
            for (let i = 0; i < 40; i++) {
              const n = await page.evaluate(() => { document.querySelectorAll('details:not([open])').forEach((d) => (d.open = true)); const b = document.querySelector('[data-coll][aria-expanded=false]'); if (b) b.click(); return !!b; });
              if (!n) break; await page.waitForTimeout(50);
            }
            await page.waitForTimeout(150);
          }
          const res = await page.evaluate((W) => {
            const txt = document.body.innerText;
            const sw = document.documentElement.scrollWidth;
            let wide = '';
            if (sw > W + 1) {
              let best = null;
              document.querySelectorAll('body *').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && b.right > W + 1 && getComputedStyle(e).position !== 'fixed') { let p = e.parentElement, clipped = false; while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { clipped = true; break; } p = p.parentElement; } if (!clipped && (!best || b.right > best.r)) best = { r: Math.round(b.right), t: (e.tagName + '.' + (e.className && e.className.baseVal === undefined ? e.className : '') + ' ' + (e.innerText || '').slice(0, 40)).replace(/\s+/g, ' ') }; } });
              wide = 'scrollWidth ' + sw + (best ? ' widest ' + best.r + ' ' + best.t : '');
            }
            return { txt, wide };
          }, W);
          if (process.env.DBG) console.log(W, r, state, res.txt.length, JSON.stringify(res.txt.slice(0, 300)));
          if (process.env.DUMPDIR) fs.writeFileSync(path.join(process.env.DUMPDIR, s.id + '-' + W + '-' + (r || 'home').replace(/[^\w]+/g, '_') + '-' + state + '.txt'), res.txt);
          const bad = [];
          let mm; BAD.lastIndex = 0;
          while ((mm = BAD.exec(res.txt)) && bad.length < 4) bad.push(res.txt.slice(Math.max(0, mm.index - 40), mm.index + 20).replace(/\s+/g, ' '));
          const chk = await page.evaluate(() => location.hash); if (rr && chk === '' ) bad.push('ROUTE LOST ' + r);
          const det = [bad.length ? 'TEXT: ' + bad.join(' || ') : '', res.wide ? 'OVERFLOW: ' + res.wide : '', errs.length ? 'ERR: ' + errs.join(' | ') : ''].filter(Boolean).join(' ;; ');
          const v = det ? 'FAIL' : 'PASS'; if (det) fails++;
          rows.push([s.id, W, r || 'home', state, v, JSON.stringify(det)].join(','));
          errs.length = 0;
        }
      }
      await ctx.close();
    }
    console.log(s.id, 'done; fails so far', fails);
  }
  fs.writeFileSync(outF, rows.join('\n') + '\n');
  await browser.close(); srv.close();
  console.log('rows', rows.length - 1, 'fails', fails);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
