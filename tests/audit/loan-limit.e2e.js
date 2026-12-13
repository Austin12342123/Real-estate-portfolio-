/* Loan limits (Austin 2026-12-13: "2, yes") and the PMI field (E-ACC-9) on the asset page. Warning only: the loan maths does not change.
   Limits read at the source: FHFA 2026 conforming 1-unit $832,750, high-cost ceiling $1,249,125 (fhfa.gov news release, read 2026-12-13); 2-4 units $1,066,250 / $1,288,800 / $1,601,750
   (FHFA CY2026 addendum PDF, supervisor READ); FHA 2026 floor $541,287 / $693,050 / $837,700 / $1,041,125 and ceiling $1,249,125 / $1,599,375 / $1,933,200 / $2,402,625 (HUD ML 2025-23 PDF, read 2026-12-13).
   Usage: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/audit/loan-limit.e2e.js  (exit 0 = pass) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
const fails = [];
const chk = (c, m) => { if (!c) fails.push(m); };
/* engine: oracle cases (base loan = price x (1 - down%); the FHA limit is on the loan before the financed upfront premium) */
const cases = [
  [{ loanId: 'conv30', price: 1000000 }, null], /* 800,000: inside 832,750 */
  [{ loanId: 'conv30', price: 1100000 }, 'conf'], /* 880,000 */
  [{ loanId: 'fha', price: 500000 }, null], /* 482,500 */
  [{ loanId: 'fha', price: 600000 }, 'fhaFloor'], /* 579,000 > 541,287 */
  [{ loanId: 'fha', price: 1400000 }, 'fhaCeil'], /* 1,351,000 > 1,249,125 */
  [{ loanId: 'mfConvInv', kind: 'multi', units: 2, price: 1400000 }, 'conf'], /* 1,120,000 > 1,066,250 */
  [{ loanId: 'mfConvInv', kind: 'multi', units: 4, price: 1400000 }, null], /* 1,120,000 < 1,601,750 */
  [{ loanId: 'dscr', price: 2000000 }, null], /* not a conforming / FHA loan: no line */
];
for (const [o, want] of cases) {
  if (!E.loanLimitNote) { fails.push('E.loanLimitNote missing'); break; }
  const h = E.newHouse(Object.assign({ rent: 2000 }, o)), n = E.loanLimitNote(h), got = n && n.over ? n.kind : null;
  chk(got === want, `${o.loanId} $${o.price} ${o.units || 1} unit(s): over-limit kind ${got}, want ${want} (${n && n.text})`);
}
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const W of [320, 390]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: 900 } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(baseUrl + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    const S = E.seedPlan(); S.houses = [];
    const big = E.newHouse({ loanId: 'conv30', price: 1100000, rent: 7000 }); big.id = 'big'; big.addr = 'Big One'; big.dp = 10;
    const ok = E.newHouse({ loanId: 'conv30', price: 300000, rent: 2400 }); ok.id = 'ok'; ok.addr = 'Small One';
    S.houses.push(big, ok); S.v = DATA_V;
    await page.evaluate(([st]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(st)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); }, [S]);
    for (const [id, over] of [['big', true], ['ok', false]]) {
      await page.goto(baseUrl + '/index.html?tl_coach=0&y=' + Math.random());
      await page.waitForFunction(() => window.__app && window.__app.state && document.querySelector('[data-page]'), null, { timeout: 20000 });
      await page.evaluate((id) => { location.hash = '#house-' + id; }, id);
      await page.waitForTimeout(400);
      for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { document.querySelectorAll('details:not([open])').forEach((d) => (d.open = true)); const b = document.querySelector('[data-coll][aria-expanded=false]'); if (b) b.click(); return !!b; }); if (!n) break; await page.waitForTimeout(60); }
      const r = await page.evaluate(() => {
        const w = document.querySelector('[data-testid=loan-limit]'), p = document.querySelector('input[data-p$=".pmi"]');
        return { txt: w ? w.innerText : '', warn: !!(w && w.classList.contains('warnbox')), pmi: p ? p.value : null, info: !!(w && w.querySelector('button')), fs: w ? parseFloat(getComputedStyle(w).fontSize) : 0, sw: document.documentElement.scrollWidth };
      });
      chk(r.txt, `${W}px ${id}: loan-limit line missing`);
      chk(r.warn === over, `${W}px ${id}: warning ${r.warn}, want ${over} ("${r.txt}")`);
      chk(!over || /\$832,750/.test(r.txt), `${W}px ${id}: warning should name $832,750 ("${r.txt}")`);
      chk(r.info, `${W}px ${id}: no (i) on the loan-limit line`);
      chk(r.fs >= 12, `${W}px ${id}: text ${r.fs}px < 12`);
      chk(r.sw <= W + 1, `${W}px ${id}: page wider than the screen (${r.sw})`);
      chk(r.pmi !== null && Math.abs(parseFloat(r.pmi) - 0.5) < 1e-9, `${W}px ${id}: PMI field ${r.pmi}, want 0.5`);
      if (W === 390) console.log(id, JSON.stringify(r));
    }
    if (errs.length) fails.push('page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS loan limits + PMI field');
})().catch((e) => { console.error(e); process.exit(2); });
