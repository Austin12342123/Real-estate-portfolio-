/* TL1b e2e (user bug): the first purchase is not affordable, so no planned asset has a buy month. Every planned asset must still show on the Timeline and on the Planned page, labelled 'not affordable yet', with a plain reason; the page says plainly that nothing is affordable.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/unfunded.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const RT = require(path.resolve(__dirname, '../../../data/timeline.js'));
const fm = (n) => '$' + Math.round(n).toLocaleString('en-US');
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const HOMES = [[204000, 2800], [205000, 2400], [250000, 2800], [840000, 10000, 5], [1008000, 12000, 6], [1512000, 18000, 9]];
const state = (living) => {
  const S = E.seedPlan(); S.houses = []; S.p = E.samplePersonal(); S.p.living = living; S.v = DATA_V;
  HOMES.forEach((x, i) => { const o = { addr: 'Home ' + (i + 1), price: x[0], rent: x[1], status: 'planned' }; if (x[2]) { o.type = 'multifamily'; o.units = x[2]; } S.houses.push(E.newHouse(o)); });
  return S;
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [393, 852], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ': ';
    const S = state(6000), pl = E.plan(S);
    ok(pl.unfunded.length === 6, tag + 'setup: the engine funds none of the six (' + pl.unfunded.length + ' unfunded)');
    const before = JSON.stringify(S.houses.map((x) => [x.id, x.price, x.buyIn]));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=timeline-link]');
    /* Planned page */
    const nt = await page.locator('[data-testid=unfunded-note]').count();
    ok(nt === 1, tag + 'Planned page: a plain notice says nothing is affordable yet');
    const nTxt = nt ? await page.locator('[data-testid=unfunded-note]').innerText() : '';
    ok(/nothing/i.test(nTxt) && /Home 1/.test(nTxt) && /savings|cushion|living|cheaper/i.test(nTxt), tag + 'notice names the first blocker and what to change: ' + nTxt.replace(/\s+/g, ' ').slice(0, 160));
    ok((await page.locator('[data-testid=unfunded-item]').count()) === 6, tag + 'Planned page: all 6 assets are listed in the notice');
    await page.click('[data-testid=cat-header-house]');
    ok((await page.locator('[data-testid=row-unaffordable]').count()) === 6, tag + 'Planned page: all 6 rows carry the not-affordable label');
    ok((await page.locator('[data-testid=ledger-row]').count()) === 6, tag + 'Planned page: 6 rows');
    /* Timeline */
    await page.click('[data-testid=timeline-link]');
    await page.waitForSelector('[data-testid=timeline-page]');
    ok((await page.locator('[data-testid=tl-unfunded]').count()) === 1, tag + 'Timeline: the not-affordable section is there');
    const items = page.locator('[data-testid=tl-unfunded-box]');
    ok((await items.count()) === 6, tag + 'Timeline: all 6 assets show (' + (await items.count()) + ')');
    const txt = await page.locator('[data-testid=tl-unfunded]').innerText();
    ok(HOMES.every((x, i) => txt.includes('Home ' + (i + 1))), tag + 'each name is shown');
    ok(/\$204,000/.test(txt) && /\$1\.51M|\$1,512,000/.test(txt), tag + 'prices are shown');
    ok(/short|cushion/i.test(await items.nth(0).innerText()), tag + 'the first asset says what is short: ' + (await items.nth(0).innerText()).replace(/\s+/g, ' ').slice(0, 140));
    for (let i = 0; i < 6; i++) {
      const t = await items.nth(i).innerText(), w = RT.whyNot(S, pl, S.houses[i].id);
      ok(!/waiting on/i.test(t), tag + 'asset ' + (i + 1) + ' no longer says it waits on another');
      ok(t.includes('needs ' + fm(w.need)) && t.includes('short ' + fm(w.short)) && /your own cash/.test(t) && /pay you save from your job/.test(t), tag + 'asset ' + (i + 1) + ' shows its own need and shortfall: ' + t.replace(/\s+/g, ' ').slice(-150));
    }
    const hero = await page.locator('[data-testid=tl-hero]').innerText();
    ok(/nothing/i.test(hero), tag + 'the headline does not claim growth: ' + hero);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no horizontal page overflow');
    const small = await page.evaluate(() => [...document.querySelectorAll('.tlp *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length);
    ok(small === 0, tag + 'no text under 12px (' + small + ')');
    const cut = await page.evaluate(() => [...document.querySelectorAll('[data-testid=tl-unfunded-box]')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
    ok(cut === 0, tag + 'no clipped asset boxes (' + cut + ')');
    /* data never altered */
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4')).houses.map((x) => [x.id, x.price, x.buyIn]));
    ok(JSON.stringify(after) === before, tag + 'saved portfolio unchanged');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    if (w === 393) {
      /* with enough living-cost room the same homes are partly funded: the section only holds the unfunded ones and the headline is back */
      await page.evaluate(([k, s]) => { localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', (() => { const T = state(3600); T.p.cash = 400000; return T; })()]);
      await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
      await page.waitForSelector('[data-testid=timeline-link]');
      await page.click('[data-testid=timeline-link]');
      await page.waitForSelector('[data-testid=timeline-page]');
      const T = state(3600); T.p.cash = 400000; const p2 = E.plan(T);
      const nU = p2.unfunded.length;
      ok(await page.locator('[data-testid=tl-box]').count() > 0, tag + 'funded case: boxes drawn (' + (6 - nU) + ' funded)');
      ok((await page.locator('[data-testid=tl-unfunded-box]').count()) === nU, tag + 'funded case: unfunded count matches the engine (' + nU + ')');
      ok(!/nothing/i.test(await page.locator('[data-testid=tl-hero]').innerText()), tag + 'funded case: normal headline');
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
