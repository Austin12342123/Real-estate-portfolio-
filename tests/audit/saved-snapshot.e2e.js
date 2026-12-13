/* E-ACC-7 regression: the Saved page's read-only snapshot numbers planned assets 'buy #N' with the app's numbering policy (E.numbering: planned assets only,
   in list order), so an owned asset listed first does not shift the planned buy numbers. Also checks the save date and that the card's net worth equals the
   'Current portfolio' line for the same portfolio.
   Usage: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/audit/saved-snapshot.e2e.js  (exit 0 = pass) */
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
function state() {
  const base = E.seedPlan();
  base.g = Object.assign({}, E.GDEF, { autoPay: false, planYears: 10, horizon: 480, otherDebt: 0 });
  base.p = Object.assign(E.samplePersonal(), { cash: 90000, cashApy: 3, inflation: 3, living: 3600, housing: 0, emergencyMonths: 0, statePct: 0, jobs: [] });
  base.houses = [];
  const mk = (id, addr, status) => { const h = E.newHouse({ loanId: 'conv30', price: 200000, rent: 1800, tax: 180, ins: 140 }); h.id = id; h.addr = addr; h.status = status; if (status === 'owned') h.paid = 12; return h; };
  base.houses.push(mk('o1', 'Owned One', 'owned'), mk('p1', 'Planned One', 'planned'), mk('p2', 'Planned Two', 'planned'));
  return base;
}
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const fails = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }), page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(baseUrl + '/manifest.webmanifest?x=' + Math.random());
  await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
  const S = Object.assign(state(), { v: DATA_V });
  const rec = [{ id: 'r1', name: 'Snap', ts: Date.parse('2026-11-02T15:00:00Z'), savedAt: '2026-11-02T15:00:00.000Z', state: S }];
  await page.evaluate(([st, sv]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(st)); localStorage.setItem('rep-v4-saved', JSON.stringify(sv)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); }, [S, rec]);
  await page.goto(baseUrl + '/index.html?tl_coach=0&y=' + Math.random());
  await page.waitForFunction(() => window.__app && window.__app.state && document.querySelector('[data-page]'), null, { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-page=saved]').click());
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-snap]').click());
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => {
    const t = (s) => [...document.querySelectorAll('[data-testid="' + s + '"]')].map((x) => x.innerText);
    return { assets: t('snap-asset'), date: t('saved-date')[0] || '', nw: t('saved-nw')[0] || '', now: t('save-now')[0] || '' };
  });
  const want = E.numbering(JSON.parse(JSON.stringify(S)), E.plan(JSON.parse(JSON.stringify(S)))).num;
  const line = (addr) => got.assets.find((x) => x.indexOf(addr) >= 0) || '';
  [['Planned One', want.p1], ['Planned Two', want.p2]].forEach(([a, n]) => { if (line(a).indexOf('buy #' + n + ')') < 0) fails.push(`${a}: snapshot says "${(/Planned \(buy #\d+\)/.exec(line(a)) || ['?'])[0]}", app numbering is buy #${n}`); });
  if (/buy #/.test(line('Owned One'))) fails.push('owned asset shows a buy number');
  if (got.date.trim() !== 'Saved Nov 2, 2026') fails.push(`save date "${got.date}" should be "Saved Nov 2, 2026"`);
  const num = (t) => +((/\$([\d,]+)/.exec(t) || [, ''])[1].replace(/,/g, ''));
  if (!(num(got.nw) > 0) || num(got.nw) !== num(got.now)) fails.push(`card net worth ${got.nw} vs current line ${got.now}`);
  if (errs.length) fails.push('page errors ' + errs.slice(0, 2).join(' | '));
  console.log(JSON.stringify(got).slice(0, 600));
  await browser.close(); srv.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS E-ACC-7 (Saved snapshot buy numbers, save date, net worth)');
})().catch((e) => { console.error(e); process.exit(2); });
