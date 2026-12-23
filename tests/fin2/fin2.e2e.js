/* FIN2 e2e (Austin 12-17, rows E-FIN2-1..4 in prototype/agents/playbook/escaped-defects.md): the Finances page with Austin's state.
   1 living costs left at the sample $3,600 (savings $15,000, hourly $15 x 20 h, one planned $202,000 home): 'Not yet. You run short of cash 5 months from today.'; the page says why:
     the reason names take-home pay and living costs, a warning says $3,600 is the sample amount, the 'Your cash and expenses' summary shows living costs.
   2 living $300: the page never shows negative cash or 'run short'; the chart draws the upper line (cash + extra loan payments, data-ah, rising after the buy),
     data-cf carries the money left over each month (job + portfolio, positive), and a note says the money goes to loan payments so cash stays flat while debt falls.
   3 the same owned home: Real and Planned show the same cash line.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/fin2/fin2.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const BOOT = require(path.join(V4, '../grader/boot.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const austin = (o) => {
  o = o || {};
  const p = Object.assign(E.samplePersonal(), { cash: 15000 }, o.p || {});
  p.jobs = [{ id: 'j1', name: 'Job', kind: 'hourly', wage: 15, hours: 20, weeks: 50, tips: 0, raise: 3, tax: 24, start: 0, end: null }];
  const h = E.newAsset('house', 'fha', Object.assign({ id: 'p1', addr: '1 Oak St', price: 202000, rent: 2500 }, o.h || {}));
  const S = E.normalize({ g: Object.assign({}, E.GDEF), p, houses: [h] });
  S.v = DATA_V;
  return S;
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const open = async (S, hash) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
    page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
    await BOOT.boot(page, { base, tag: 'fin2', write: [BOOT.writeS, ['rep-v4', S]], S, DATA_V, hash: '#' + (hash || 'finances') });
    await page.waitForSelector('[data-testid=verdict-headline]', { timeout: 8000 });
    return { ctx, page };
  };
  const txt = (page, id) => page.locator('[data-testid=' + id + ']').first().innerText().then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const chart = (page) => page.evaluate(() => { const c = document.querySelector('[data-testid=cash-chart]'), a = (k) => (c.dataset[k] ? c.dataset[k].split(',').map(Number) : null); return { nw: a('nw'), ah: a('ah'), cf: a('cf'), line: !!c.querySelector('[data-testid=cash-ahead-line]') }; });
  try {
    /* 1 living costs left at the sample */
    {
      const S = austin(), f = E.finance(S, E.planR(S));
      ok(f.kpis.firstShortMonth === 5 && f.kpis.net0 < 0, 'setup: sample living costs -> short in month 5 (net ' + Math.round(f.kpis.net0) + ')');
      const { ctx, page } = await open(S);
      const head = await txt(page, 'verdict-headline'), card = await txt(page, 'verdict-card'), warn = await txt(page, 'fin-sample-living');
      ok(/^Not yet\. You run short of cash 5 months from today/.test(head), 'E-FIN2-1 headline: "' + head + '"');
      ok(card.includes('a month more than you bring in right now (take-home pay ' + money(f.kpis.takeHome)) && card.includes('living costs ' + money(f.kpis.living)), 'E-FIN2-1 the reason names take-home and living costs: "' + card.slice(0, 400) + '"');
      ok(/Living costs are \$3,600 a month, the sample amount/.test(warn), 'E-FIN2-1 sample living warning: "' + warn + '"');
      const sum = await page.locator('[data-coll="fin-cash"]').first().innerText().catch(() => '');
      ok(/living \$3,600\/mo/.test(sum), 'E-FIN2-1 the Your cash and expenses summary shows living costs: "' + sum.replace(/\s+/g, ' ') + '"');
      await ctx.close();
    }
    /* 2 living $300 */
    {
      const S = austin({ p: { living: 300, housing: 0 } }), pl = E.plan(S), m = pl.purchase.p1;
      const { ctx, page } = await open(S);
      const head = await txt(page, 'verdict-headline'), card = await txt(page, 'verdict-card'), low = await txt(page, 'lowest-cash'), note = await txt(page, 'fin-loans-note');
      ok(!/run short|run out of cash/.test(card) && !/spend .* more than you bring in/.test(card), 'E-FIN2-3 no "run short" with money coming in: "' + head + '"');
      ok(!/[-−]\$/.test(low), 'E-FIN2-3 lowest cash is not negative: "' + low + '"');
      ok((await page.locator('[data-testid=fin-sample-living]').count()) === 0, 'no sample warning when living costs are typed');
      const c = await chart(page);
      ok(Math.min.apply(null, c.nw) >= 0, 'E-FIN2-3 the cash line never goes below $0 (min ' + Math.min.apply(null, c.nw) + ')');
      ok(c.line && c.ah && c.ah.length === c.nw.length, 'E-FIN2-2 the chart draws the cash + extra loan payments line');
      let rising = true; for (let t = m + 2; t < Math.min(c.ah.length, m + 120); t++) if (c.ah[t] < c.ah[t - 1]) { rising = false; break; }
      ok(rising && c.ah[m + 13] - c.nw[m + 13] > 5000, 'E-FIN2-2 the upper line rises every month after the buy (ahead ' + (c.ah && c.ah[m + 13]) + ' vs cash ' + c.nw[m + 13] + ')');
      ok(c.cf && c.cf[0] > 0 && c.cf[m + 2] > c.cf[0] * 0.5, 'E-FIN2-2 data-cf = money left over each month, positive (' + (c.cf && c.cf.slice(0, 4).join(',')) + ')');
      ok(/goes to extra payments on your loans, so your cash stays about flat while your debt falls: \$[\d,]+ extra paid off in the first year/.test(note), 'E-FIN2-2 loans note: "' + note + '"');
      const leg = await txt(page, 'cash-legend');
      ok(/upper line: your cash plus the extra payments/.test(leg), 'E-FIN2-2 legend names the upper line: "' + leg + '"');
      /* hover shows the left-over and the ahead figure */
      const bb = await page.locator('[data-testid=cash-chart]').boundingBox();
      await page.evaluate(() => document.querySelector('[data-testid=cash-chart]').scrollIntoView({ block: 'center' }));
      const bb2 = await page.locator('[data-testid=cash-chart]').boundingBox();
      await page.mouse.move(bb2.x + bb2.width * 0.5, bb2.y + bb2.height * 0.5);
      await page.waitForTimeout(150);
      const tip = await page.evaluate(() => { const t = document.getElementById('nwtip'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ') : ''; });
      ok(/Left over \+\$/.test(tip) && /With extra loan payments \$/.test(tip), 'E-FIN2-2 hover shows the left-over and the cash + loan payments: "' + tip + '" ' + !!bb);
      await ctx.close();
    }
    /* 4 E-FIN2-5: a car loan (Settings > Vehicles on): counted once on Finances, never a box or line on the Timeline */
    {
      const S = austin({ p: { living: 300, housing: 0 } }), car = { id: 'v1', name: 'Car', type: 'car', price: 25000, down: 0, rate: 7.5, termY: 5, ins: 150, upkeep: 150, owned: 0 };
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
      page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
      await BOOT.boot(page, { base, tag: 'fin2v', write: [([s, c]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-vehicles', JSON.stringify({ v: 1, on: true, items: [c] })); }, [S, car]], S, DATA_V, hash: '#finances' });
      await page.waitForSelector('[data-testid=verdict-headline]');
      const steps = await page.evaluate(() => [...document.querySelectorAll('[data-testid=ym-step]')].map((x) => +x.dataset.v));
      const SV = E.withVeh(JSON.parse(JSON.stringify(S)), E.vehList([car])), fv = E.finance(SV, E.planR(SV));
      const left = steps[steps.length - 1], sumParts = steps.slice(0, -1).reduce((a, b) => a + b, 0);
      ok(Math.abs(left - sumParts) <= 2 && Math.abs(left - Math.round(fv.kpis.net0)) <= 1 && steps.slice(0, -1).filter((v) => v === -Math.round(fv.kpis.vehicles)).length === 1, 'E-FIN2-5 Finances counts the vehicle once: steps ' + steps.join(',') + ' vs engine net ' + Math.round(fv.kpis.net0));
      const card = await txt(page, 'verdict-card');
      ok(card.includes('vehicles ' + money(fv.kpis.vehicles)), 'E-FIN2-5 the reason names the vehicles: "' + card.slice(0, 300) + '"');
      await page.evaluate(() => { location.hash = '#timeline'; }); await page.waitForSelector('[data-testid=tl-board]', { timeout: 8000 });
      const tb = await page.evaluate(() => ({ boxes: document.querySelectorAll('[data-testid=tl-box]').length, txt: document.querySelector('[data-testid=tl-board]').innerText }));
      ok(tb.boxes === 1 && !/\bCar\b/.test(tb.txt), 'E-FIN2-5 the Timeline has one box (the home) and no Car box or line (boxes ' + tb.boxes + ')');
      await ctx.close();
    }
    /* 3 the Real view of an owned home is its own plan. EXPECTATION CHANGE (SEP1, Austin 12-17: Real and Planned are separate plans): was "Real and Planned cash lines agree for the same owned home";
       the Planned view no longer holds an owned home, so now: the Real lines are the same with and without something planned, and equal the engine's plan of the owned home alone */
    {
      const S = austin({ p: { living: 300, housing: 0 }, h: { status: 'owned' } }), S2 = JSON.parse(JSON.stringify(S)), RS = E.realOnly(S), fr = E.finance(RS, E.planR(RS));
      S2.houses.push(Object.assign(JSON.parse(JSON.stringify(S.houses[0])), { id: 'p2', addr: '2 Planned St', status: 'planned', boughtOn: null, paid: 0 }));
      const o2 = await open(S2);
      await o2.page.click('[data-testid=finview-real]'); await o2.page.waitForTimeout(250);
      const b = await chart(o2.page), hb = await txt(o2.page, 'verdict-headline');
      await o2.ctx.close();
      const { ctx, page } = await open(S);
      await page.click('[data-testid=finview-real]'); await page.waitForTimeout(250);
      const a = await chart(page), ha = await txt(page, 'verdict-headline');
      ok(a.nw.length > 100 && a.nw.join(',') === b.nw.join(',') && ha === hb, 'E-FIN2-4 the Real cash line is the same with and without a planned home');
      ok((a.ah || []).join(',') === (b.ah || []).join(','), 'E-FIN2-4 the Real upper line is the same with and without a planned home');
      ok(Math.abs(Math.min.apply(null, a.nw) - fr.kpis.minLiquid) <= 1, 'E-FIN2-4 the Real line is the engine plan of the owned home alone');
      ok(Math.min.apply(null, a.nw) >= 0, 'E-FIN2-4 owned home cash never below $0');
      ok(ha.length > 0 && hb.length > 0, 'both views have a verdict: "' + ha + '" / "' + hb + '"');
      await ctx.close();
    }
  } catch (e) { ok(false, 'exception: ' + (e && e.stack || e)); }
  await browser.close(); srv.close();
  console.log('FIN2 e2e: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})();
