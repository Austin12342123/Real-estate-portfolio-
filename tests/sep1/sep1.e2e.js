/* SEP1 in the browser: every page shows its own portfolio's plan. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/sep1/sep1.e2e.js [shotDir]
   V4_DIR=<folder> runs it against another build (RED proof). Sizes 320 and 390 px, light and dark for the money checks. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = process.env.V4_DIR || path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const SHOTS = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' :: ' + x)); if (!c) fails++; };
const home = (o) => E.newHouse(Object.assign({ id: 'mine', addr: '12 Real St, Atlanta, GA 30310', status: 'owned', type: 'house', price: 900000, dp: 40, rate: 6.5, term: 360, loanId: 'custom', rent: 9000, tax: 500, ins: 200, paid: 24 }, o));
const plan0 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.houses = S.houses.slice(0, 8); S.v = DATA_V; return S; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, scheme] of [[320, 'light'], [390, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, colorScheme: scheme, serviceWorkers: 'block' });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ' ' + scheme + ': ';
    const boot = async (S, hash, ui) => {
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(([s, u]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); if (u) localStorage.setItem('rep-v4-ui', JSON.stringify(u)); }, [S, ui]);
      await page.goto(base + '/index.html?y=' + Math.random() + (hash || ''));
      await page.waitForSelector('#app *');
      await page.waitForTimeout(500);
    };
    const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(500); };
    const txt = async (id) => { const n = page.locator(`[data-testid="${id}"]`).first(); return (await n.count()) ? (await n.textContent()).replace(/\s+/g, ' ').trim() : null; };
    const grab = async (ids) => { const o = {}; for (const i of ids) o[i] = await txt(i); return o; };
    const same = (a, b, m) => Object.keys(a).forEach((k) => ok(a[k] !== null && a[k] === b[k], tag + m + ': ' + k, JSON.stringify(a[k]) + ' vs ' + JSON.stringify(b[k])));
    const PK = ['kpi-networth', 'kpi-cashflow', 'nw-planend', 'kpi-monthly', 'kpi-dscr', 'total-cf', 'total-extra', 'breakdown', 'target-years', 'cf-target'];
    const months = () => page.locator('[data-testid=tl-board]').innerText().catch(() => '');
    const planned = async () => {
      const o = await grab(PK);
      await page.evaluate(() => document.querySelectorAll('[data-coll="cat-house"]')[0].click());
      await page.waitForTimeout(300);
      o.rows = await page.locator('[data-testid=cat-house] [data-testid=ledger-row] .fcol').allInnerTexts().then((a) => a.join('|'));
      await go('#finances');
      Object.assign(o, await grab(['lowest-cash', 'sync-cf']));
      await go('#timeline');
      o.timeline = await months();
      return o;
    };
    /* SEP-3: owning a home changes nothing on Planned */
    const S0 = plan0(), S1 = plan0();
    S1.houses.unshift(home());
    await boot(S0);
    const a = await planned();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/tl-${w}.png` });
    await boot(S1);
    const b = await planned();
    same(a, b, 'SEP-3 an owned home changes no Planned figure');
    ok(!/Owned|12 Real St/.test(b.timeline), tag + 'SEP-3 the Timeline shows planned assets only');
    /* the lender check counts it, and says so */
    await boot(S1);
    const chk = await page.evaluate(() => { const d = document.querySelector('[data-testid=checks-details]'); if (d && d.getAttribute('aria-expanded') !== 'true') d.click(); return new Promise((r) => setTimeout(() => r((document.querySelector('[data-testid=check-dti]') || {}).textContent || ''), 300)); });
    ok(/what you own/.test(chk), tag + 'the debt-to-income check says it counts what you own', chk);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/planned-${w}.png`, fullPage: true });
    /* SEP-4: Real changes with nothing planned, and it is the plan Finances shows */
    const RK = ['kpi-networth', 'kpi-monthly', 'kpi-cashflow', 'kpi-dscr', 'real-loans', 'total-extra', 'total-cf'];
    const real = async (S, mv) => {
      await boot(S, '', { openOn: 'real', moneyView: mv });
      const o = await grab(RK);
      o.endNw = await page.locator('[data-testid=kpi-networth]').first().getAttribute('data-plan-end');
      return o;
    };
    for (const mv of ['today', 'todaySub', 'future']) {
      const alone = Object.assign(plan0(), { houses: [home()] });
      same(await real(alone, mv), await real(S1, mv), 'SEP-4 the planned assets change no Real figure (' + mv + ')');
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/real-${w}.png`, fullPage: true });
    {
      const r = await real(S1, 'today'), nums = (s) => (String(s).match(/[−+-]?\$[\d,]+/) || [''])[0].replace(/[^\d−-]/g, '');
      const R = E.realOnly(S1), pl = E.planR(R), want = pl.snap.filter((x) => x.id === 'mine')[0].equity;
      ok(Math.abs(+nums(r.endNw) - want) < 1, tag + 'E-SEP1-1 Real plan-end net worth = the real-only plan (Finances Real)', r.endNw + ' vs ' + Math.round(want));
      const e = pl.loanEnd.mine, y = Math.floor(e / 12), m = e % 12, want2 = (y ? y + ' yr' : '') + (y && m ? ' ' : '') + (m ? m + ' mo' : '');
      ok(isFinite(e) && r['real-loans'].includes(want2), tag + 'E-SEP1-1 Real payoff = the real-only plan (' + want2 + ')', r['real-loans']);
    }
    /* asset pages: each in its own portfolio */
    await boot(S1, '#house-mine');
    await page.evaluate(() => document.querySelectorAll('.sec.cs[data-coll=loc],.sec.cs[data-coll=impact]').forEach((n) => n.click()));
    await page.waitForTimeout(300);
    const own = await txt('trust-owned');
    ok(own && /does not pay for anything in your plan/.test(own), tag + 'an owned asset says it does not pay for the plan', own);
    const pid = S1.houses[2].id, imp = async (S) => { await boot(S, '#house-' + pid); await page.evaluate(() => { const n = document.querySelector('.sec.cs[data-coll=impact]'); if (n) n.click(); }); await page.waitForTimeout(300); return grab(['impact', 'plan-verdict']); };
    same(await imp(S0), await imp(S1), 'SEP-3 a planned asset page');
    /* pages that hold both portfolios still open */
    for (const h of ['#refi', '#money', '#settings', '#assets/house', '#order', '#best']) { await go(h); ok((await page.locator('#app').innerText()).length > 40, tag + h + ' opens'); }
    await go('#finances');
    ok(/What you own is on Real/.test(await txt('fin-now-sub')), tag + 'Finances (Planned view) never says nothing is owned while Real holds a home', await txt('fin-now-sub'));
    const st = JSON.parse(await page.evaluate(() => localStorage.getItem('rep-v4')));
    ok(st.houses.length === S1.houses.length && !('realx' in st), tag + 'the saved portfolio still holds every asset, nothing added');
    ok(!errs.length, tag + 'no page errors', errs.join(' | ').slice(0, 300));
    const ov = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(ov, tag + 'no sideways scroll');
    await ctx.close();
  }
  await browser.close();
  srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
