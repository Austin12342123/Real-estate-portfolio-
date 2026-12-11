/* BUY2 e2e (user bug): a stored "job money saved up" of 0 froze the savings at $10,000 ("never", short $5,000). Real browser, the user's state:
   cash $10,000, take-home minus costs about $1,330/mo, FHA 3.5% on a $200k asset, cash to close about $15,000, a legacy jobSavedOverride (0 and 5000), nothing owned.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/buy2/buy2.e2e.js */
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
const job = { id: 'j', name: 'Job', kind: 'salary', gross: 77860, raise: 0, tax: 24, hours: 40, start: 0, end: null };
const state = (legacy) => {
  const S = E.seedPlan(); S.houses = [];
  S.g = Object.assign(S.g, { otherDebt: 0 });
  S.p = Object.assign(E.samplePersonal(), { cash: 10000, cashApy: 0, inflation: 0, housing: 0, portfolioTaxPct: 0, living: 3600, emergencyMonths: 0, jobs: [job] });
  const h = E.newHouse({ addr: 'Acworth Home', price: 200000, rent: 2027, tax: 420, ins: 155, dp: 3.5, rate: 6.9, loanId: 'fha', closingPct: 4, status: 'planned' });
  if (legacy !== undefined) h.jobSavedOverride = legacy;
  S.houses.push(h); S.v = DATA_V; return S;
};
const num = (t) => +String(t).replace(/[^0-9.\-]/g, '');
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const legacy of [0, 5000, undefined]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }), page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const S = state(legacy), tag = 'legacy=' + legacy + ': ';
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); /* NW1: pin the Home card to This year (month 0), like grade.js */ }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=summary]');
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const id = st.houses[0].id, h = st.houses[0];
    ok(!('jobSavedOverride' in h), tag + 'the stored value is gone from the app state');
    const notes = (st.notes || []).filter((n) => n.assetId === id);
    ok(legacy > 0 ? notes.length === 1 && /5,000/.test(notes[0].text) : notes.length === 0, tag + 'a nonzero legacy value is kept as one note on the asset, 0/none adds none (' + notes.length + ')');
    const body = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    let t = await body();
    const bad = /Nothing can be bought yet|never get there|Not possible|the plan never reaches|never gets there|short \$5,000/i.exec(t);
    ok(!bad, tag + 'Planned page: no "nothing can be bought / never gets there / Not possible / short $5,000" (Health may still say the job-stops runway is short: that is a separate, real finding) ' + (bad ? '[' + t.slice(Math.max(0, bad.index - 80), bad.index + 120) + ']' : ''));
    ok(await page.locator('[data-testid=cf-basis]').count() >= 1, tag + 'Planned page labels the cash flow figure (rent + job)');
    const cfP = num(await page.locator('[data-testid=kpi-cashflow]').first().innerText());
    { const S2 = E.normalize(JSON.parse(JSON.stringify(S))), pr = E.planR(S2), want = E.jobCfAt(pr, 0) + E.todayTotals(S2, pr, S2.houses.map((x) => x.id)).cf; ok(Math.abs(cfP - want) < 2 && want > E.todayTotals(S2, pr, S2.houses.map((x) => x.id)).cf + 1000, tag + 'Planned KPI Cash flow / mo = the asset cash flow + the job surplus (' + cfP + ' vs ' + Math.round(want) + ')'); }
    /* the same savings at month m on every screen: plan series (engine) = what the pages quote */
    const pl = E.plan(E.normalize(JSON.parse(JSON.stringify(S)))), tr = pl.trust[id];
    ok(tr.ok && tr.month === 4 && tr.have >= tr.need, tag + 'engine: buy month ' + tr.month + ', savings ' + Math.round(tr.have) + ' >= ' + Math.round(tr.need));
    /* asset screen: no Job money saved up, no Apply */
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#house-' + id); await page.waitForSelector('[data-testid=plan-card-asset]');
    const sec = page.locator('[data-testid=plan-card-asset]');
    t = (await sec.innerText()).replace(/\s+/g, ' ');
    ok(!/Job money saved up/i.test(await page.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('[data-testid=asset-notes]').forEach((n) => n.remove()); return c.innerText; })) && (await page.locator('[data-p$=".jobSavedOverride"]').count()) === 0 && (await page.locator('[data-testid=jobsaved-note],[data-testid=jobsaved-auto]').count()) === 0, tag + 'asset screen: the Job money saved up box is gone');
    ok((await page.locator('[data-apply],[data-testid=sf-apply],button:has-text("Apply")').count()) === 0, tag + 'asset screen / Can I buy this? card: no Apply button (real DOM)');
    ok(/Possible/.test(t) && !/Not possible/.test(t), tag + 'asset card says Possible: ' + t.slice(0, 160));
    const m = /your savings \$([\d,]+) \+ job pay saved by then \$([\d,]+) = \$([\d,]+)/i.exec(t);
    ok(!!m && Math.abs(num(m[3]) - Math.round(tr.have)) <= 1, tag + 'asset card savings at the buy month = engine (' + (m && m[3]) + ' vs ' + Math.round(tr.have) + ')');
    /* Real page */
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random()); await page.waitForSelector('[data-testid=tab-real]'); await page.click('[data-testid=tab-real]'); await page.waitForTimeout(400);
    const real = page.locator('[data-testid=kpi-cashflow]'); if (await real.count()) { const cfR = num(await real.first().innerText()); ok(Math.abs(cfR - 1331) < 2 && (await page.locator('[data-testid=cf-basis]').count()) >= 1, tag + 'Real page KPI cash flow = $1,331 job surplus (nothing bought) and says so (' + cfR + ')'); }
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
