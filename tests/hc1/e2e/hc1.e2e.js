/* HC1 e2e (user bug, 12-07): Health said "Not affordable: Cash cushion, short $267,413 (3 of 4 to look at)".
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/hc1/e2e/hc1.e2e.js
   At 320 and 393 px, light and dark:
   A) cash 60,000, a $200,000 home with 20% down, living 3,600: the home is bought now, the Health card says nothing about a cushion and is not flagged;
   B) the job ends in month 34 and the plan keeps going: the Health card says the cash runs out, that it keeps falling to the end of the plan (so the low point is
      the last month), the runway row is named "If your job income stops", and the numbers on the card equal the engine's;
   screenshots at 320 px in both themes go to prototype/v4/screens/hc1/. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const OUT = path.join(V4, 'screens/hc1'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const state = (o) => {
  const S = E.seedPlan(); S.v = DATA_V; S.p = E.samplePersonal(); S.g.otherDebt = 0; S.p.housing = 0; S.p.cash = 60000; S.p.living = 3600;
  S.p.jobs = [{ id: 'j1', name: 'Job', kind: 'salary', gross: 96000, raise: 0, tax: 25, hours: 40, start: 0, end: o.jobEnd === undefined ? null : o.jobEnd }];
  S.houses = [E.newHouse({ addr: 'Home', price: 200000, dp: o.dp, rent: o.rent, tax: 200, ins: 80, status: 'planned' })];
  return S;
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [393, 852]]) for (const cs of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: cs });
    const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ' ' + cs + ': ';
    const open = async (S) => {
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
      await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
      await page.waitForSelector('[data-testid=checks]');
      const b = await page.$('[data-testid=checks-details][aria-expanded=false]'); if (b) { await b.click(); await page.waitForTimeout(60); }
    };
    /* A */
    const SA = state({ dp: 20, rent: 2400 }), pA = E.plan(SA);
    ok(pA.purchase[SA.houses[0].id] === 0, tag + 'engine: the home is bought now (cash 60,000 pays 46,000 down + closing)');
    await open(SA);
    const txA = (await page.locator('[data-testid=checks]').innerText()).replace(/\s+/g, ' ');
    ok(!/cushion/i.test(txA), tag + 'A: the Health card never says "cushion": ' + txA.slice(0, 160));
    ok((await page.locator('[data-testid=checks-flag]').count()) === 0, tag + 'A: the card is not flagged (no Not affordable / Tight)');
    ok(/job income stops/i.test(txA) && !/paycheck/i.test(txA), tag + 'A: the runway row is "If your job income stops"');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'A: no sideways page scroll');
    /* B */
    const SB = state({ dp: 2, rent: 1700, jobEnd: 34 }), plB = E.planR(SB), fin = E.finance(SB, plB), k = fin.kpis; /* the page shows today's dollars: the same plan view */
    await open(SB);
    const txB = (await page.locator('[data-testid=checks]').innerText()).replace(/\s+/g, ' ');
    ok(/Not affordable/.test(txB), tag + 'B: a plan whose cash really runs out is still "Not affordable" (' + txB.slice(0, 90) + ')');
    ok(/job income stops/i.test(txB) && !/cushion/i.test(txB), tag + 'B: no cushion wording, runway row renamed');
    const cashRow = (await page.locator('[data-testid=check-cushion]').innerText()).replace(/\s+/g, ' ');
    ok(/runs out/i.test(cashRow) && /end of the plan|still falling/i.test(cashRow), tag + 'B: the cash row explains the run-out and that cash is still falling at the end: ' + cashRow);
    const money = '$' + Math.round(-k.minLiquid).toLocaleString('en-US');
    ok(k.minLiquidMonth === fin.T && cashRow.includes(money), tag + 'B: the short amount on the card is the engine low point (' + money + ' at month ' + k.minLiquidMonth + ' of ' + fin.T + ')');
    const rw = (await page.locator('[data-testid=check-runway]').innerText()).replace(/\s+/g, ' ');
    ok(/0\.0 mo/.test(rw) === (k.minRunway < 0.05), tag + 'B: runway figure equals the engine (' + k.minRunway.toFixed(2) + '): ' + rw);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'B: no sideways page scroll');
    if (w === 320) {
      await page.locator('[data-testid=checks]').scrollIntoViewIfNeeded();
      await page.locator('[data-testid=checks]').screenshot({ path: path.join(OUT, 'health-job-ends-' + w + '-' + cs + '.png') });
      await open(SA); await page.locator('[data-testid=checks]').screenshot({ path: path.join(OUT, 'health-no-cushion-' + w + '-' + cs + '.png') });
    }
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
