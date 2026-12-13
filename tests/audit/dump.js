/* Accuracy audit: render every page of v4 for a list of scenario states and dump the visible text (all <details> opened).
   Usage: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/audit/dump.js <scenarios.js> <outDir> [ids...]
   scenarios.js exports { list: [{ id, S, routes? }] } where S is a full app state ({g,p,houses,...}). */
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
(async () => {
  const sc = require(path.resolve(process.argv[2])), out = path.resolve(process.argv[3]), only = process.argv.slice(4);
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const s of sc.list) {
    if (only.length && !only.includes(s.id)) continue;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    const S = Object.assign({}, s.S, { v: DATA_V });
    await page.evaluate(([k, st, ls]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(st)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); for (const kk in ls || {}) localStorage.setItem(kk, ls[kk]); }, ['rep-v4', S, s.ls]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    try { await page.waitForFunction(() => window.__app && window.__app.state && document.querySelector('[data-page]'), null, { timeout: 20000 }); await page.waitForTimeout(500); } catch (e) {
      fs.writeFileSync(path.join(out, s.id + '.json'), JSON.stringify({ id: s.id, errs, boot: 'NO SUMMARY', body: await page.evaluate(() => document.body.innerText.slice(0, 3000)) }, null, 1));
      console.log(s.id, 'NO SUMMARY', errs.slice(0, 3).join(' | ')); await ctx.close(); continue; }
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const routes = s.routes || ['', 'finances', 'real:', 'real:finances', 'timeline', 'settings', ...st.houses.map((h) => 'h/' + h.id)];
    const res = { id: s.id, errs, pages: {} };
    for (const r of routes) {
      const view = r.startsWith('real:') ? 'real' : 'planned', rr = r.replace(/^real:/, '');
      await page.evaluate((rr) => { location.hash = '#' + rr; }, rr);
      await page.waitForTimeout(300);
      await page.evaluate((v) => { const b = document.querySelector('[data-page=' + v + ']'); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); }, view);
      await page.waitForTimeout(400);
      for (let i = 0; i < 6; i++) {
        await page.evaluate(() => document.querySelectorAll('details:not([open])').forEach((d) => (d.open = true)));
        const n = await page.evaluate(() => { const b = document.querySelector('[data-coll][aria-expanded=false]'); if (b) b.click(); return !!b; });
        if (!n) break; await page.waitForTimeout(120);
        for (let j = 0; j < 30; j++) { const m = await page.evaluate(() => { const b = document.querySelector('[data-coll][aria-expanded=false]'); if (b) b.click(); return !!b; }); if (!m) break; await page.waitForTimeout(60); }
      }
      await page.waitForTimeout(150);
      res.pages[r || 'home'] = await page.evaluate(() => (document.querySelector('main') || document.body).innerText);
      res.inputs = res.inputs || {};
      res.inputs[r || 'home'] = await page.evaluate(() => [...document.querySelectorAll('input,select')].filter((x) => x.type !== 'hidden').map((x) => { const l = x.getAttribute('aria-label') || (x.labels && x.labels[0] && x.labels[0].innerText) || x.closest('label,.row,.fld,div')?.innerText?.slice(0, 60) || x.name || x.id; return (l || '').replace(/\s+/g, ' ').trim() + ' = ' + (x.type === 'checkbox' ? x.checked : x.value); }));
    }
    res.state = st;
    fs.writeFileSync(path.join(out, s.id + '.json'), JSON.stringify(res, null, 1));
    console.log(s.id, 'routes', routes.length, 'errors', errs.length);
    await ctx.close();
  }
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
