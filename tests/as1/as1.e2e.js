/* AS1 e2e (merged into v119): the area rents box on the Add deck's rent cards and the Area rents card on the asset page, at 320 and 390 px, light and dark; and how an asset added with an area rent
   behaves in the planned portfolio (last in the buy order, other assets unchanged, a pinned buy month kept, the page and Best available still open).
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/as1/as1.e2e.js   (SHOTS=<dir> saves screenshots) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0, passes = 0; const ok = (c, m, i = '') => { if (!c) { console.log('FAIL ' + m + ' ' + i); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
/* every element inside sel: text >= 12px, controls >= 44px high, nothing past its card or the screen, no two siblings overlapping; and the page has no sideways scroll */
const layout = (page, sel) => page.evaluate((sel) => {
  const out = [], root = document.querySelector(sel); if (!root) return ['missing ' + sel];
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('sideways scroll ' + document.documentElement.scrollWidth);
  const R = (root.closest('section.card,#dkcard') || root).getBoundingClientRect(), vis = [...root.querySelectorAll('*')].filter((e) => e.getClientRects().length);
  for (const e of vis) {
    const r = e.getBoundingClientRect(), t = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), nm = e.tagName + ' "' + e.textContent.trim().slice(0, 30) + '"';
    if (t && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('small text ' + nm);
    if (r.left < Math.max(0, R.left) - 1 || r.right > Math.min(innerWidth, R.right) + 1) out.push('outside its card ' + nm);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible') out.push('cut off ' + nm);
    if (e.matches('button,a,input') && r.height < 43.5) out.push('tap ' + r.height.toFixed(0) + 'px ' + nm);
    const s = e.nextElementSibling; if (s && s.getClientRects().length) { const q = s.getBoundingClientRect(); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push('overlap ' + nm); }
  }
  return out;
}, sel);
const seed = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); };
  try {
    for (const w of [320, 390]) for (const scheme of ['light', 'dark']) {
      const T = w + ' ' + scheme + ': ', ctx = await browser.newContext({ viewport: { width: w, height: 844 }, colorScheme: scheme, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), page = await ctx.newPage(), errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
      const go = async (hash) => { await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + hash); await page.waitForSelector('#app *'); await page.waitForTimeout(250); };
      const card = () => page.locator('#dkcard').getAttribute('data-card');
      const next = async () => { await page.click('[data-testid=dk-ft] [data-dknav="1"]'); await page.waitForTimeout(70); };
      const to = async (id) => { for (let n = 0; n < 45 && (await card()) !== id; n++) await next(); return (await card()) === id; };
      const toReview = async () => { for (let n = 0; n < 45 && !(await page.locator('[data-dksave]').count()); n++) await next(); };
      const start = async (type) => { await go('#add'); if (await page.locator('[data-testid=dk-open]').count()) await page.click('[data-testid=dk-open]'); await page.waitForTimeout(150); for (const x of [type, 'Planning to buy']) if (await page.locator('[data-dkpick="' + x + '"]').count()) { await page.click('[data-dkpick="' + x + '"]'); await page.waitForTimeout(400); } return to('addr'); };
      await page.goto(base + '/manifest.webmanifest'); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, seed());
      await go('#home');
      const before = await st();
      /* a home: the rent card */
      ok(await start('Single-family home'), T + 'the deck reaches the address card');
      await page.fill('[data-dkf="addr:0"]', '30101');
      await to('price'); await page.fill('[data-dkf="price:0"]', '250000');
      ok(await to('rent'), T + 'the deck reaches the rent card');
      const tx = await page.locator('[data-testid=dk-area-rents]').innerText().catch(() => '');
      ok(/Area rents for 4 beds in zip code 30101: Census median \$2,181, 2020-2024; Section 8 limit \$2,660, HUD FY2027\./.test(tx), T + 'rent card: both numbers with source and year', tx);
      let L = await layout(page, '[data-testid=dk-area-rents]'); ok(!L.length, T + 'rent card layout', L.join(' | ')); await shot(page, 'deck-' + w + '-' + scheme);
      await page.click('[data-testid=dk-arent-hud]'); await page.waitForTimeout(80);
      ok((await page.locator('[data-dkf="rent:0"]').inputValue()).replace(/,/g, '') === '2660', T + 'the Section 8 chip fills the rent');
      await page.click('[data-testid=dk-arent-acs]'); await page.waitForTimeout(80);
      ok((await page.locator('[data-dkf="rent:0"]').inputValue()).replace(/,/g, '') === '2181', T + 'the Census chip fills the rent');
      ok((await st()).houses.length === before.houses.length, T + 'nothing is saved before Add');
      await toReview(); await page.click('[data-dksave]'); await page.waitForTimeout(400);
      let s = await st(); const a = s.houses[s.houses.length - 1];
      ok(s.houses.length === before.houses.length + 1 && a.addr === 'Home in 30101' && a.rent === 2181 && a.status !== 'owned', T + 'saved as a planned asset with rent 2181', JSON.stringify([a.addr, a.rent, a.status]));
      const N = E.numbering(s, E.plan(E.normalize(JSON.parse(JSON.stringify(s)))));
      ok(N.view[a.id] === 'planned' && N.num[a.id] === N.count.planned, T + 'it is the last number in the planned buy order', N.num[a.id] + ' of ' + N.count.planned);
      ok(before.houses.every((h) => { const n = s.houses.find((x) => x.id === h.id); return n && n.rent === h.rent && n.price === h.price && n.addr === h.addr && n.buyIn === h.buyIn; }), T + 'the other assets are unchanged');
      /* the asset page card */
      await go('#house-' + a.id);
      const c = await page.locator('[data-testid=asset-area-rents]').innerText().catch(() => '');
      ok(/Section 8 limit \(HUD FY2027\)/.test(c) && /Census median rent, zip code 30101/.test(c) && /2020-2024/.test(c), T + 'asset page: sources and years', c);
      await page.locator('[data-testid=asset-area-rents]').scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => null); L = await layout(page, '[data-testid=asset-area-rents]'); ok(!L.length, T + 'asset page card layout', L.join(' | ')); await shot(page, 'asset-' + w + '-' + scheme);
      if (w === 390) {
        /* PIN1: a buy month set on it is kept as a calendar month; VA1: repairs on it still plan; then the Timeline and Best available (BA13) open with it in the plan */
        const P = '[data-testid=tl-when][data-bd-id="' + a.id + '"]', y = new Date().getFullYear() + 3;
        await page.locator(P + ' summary').click(); await page.waitForTimeout(80);
        await page.locator(P + ' [data-testid=tl-yearsel]').selectOption(String(y)); await page.waitForTimeout(150);
        await page.locator(P + ' [data-testid=tl-month]').selectOption('2'); await page.waitForTimeout(250);
        const h = (await st()).houses.find((x) => x.id === a.id); ok(h.buyFix === true && h.buyYm === y + '-03' && h.rent === 2181, T + 'PIN1: Mar ' + y + ' is kept on it', JSON.stringify([h.buyFix, h.buyYm, h.rent]));
        const S2 = E.normalize(await st()), h2 = S2.houses.find((x) => x.id === a.id); h2.capex = 20000; h2.capexMonths = 2; const pl = E.plan(S2); ok(!!pl.V[a.id] && a.id in pl.purchase && !Number.isNaN(pl.purchase[a.id]), T + 'VA1: the plan with repairs on it computes', String(pl.purchase[a.id]));
        await go('#timeline'); ok((await page.locator('#app').innerText()).length > 200, T + 'the Timeline opens');
        await go('#best'); await page.waitForSelector('[data-testid=best-card],[data-testid=best-none]', { timeout: 120000 }).catch(() => null);
        ok((await page.locator('[data-testid=best-card],[data-testid=best-none]').count()) > 0, T + 'BA13: Best available opens with it in the plan');
      }
      /* multi-family: rent per unit, by county; Connecticut by planning region */
      for (const [addr, re] of [['Cobb County, GA', /\(per unit, shown for 2 beds\) in Cobb County, GA: Census median \$1,712, 2020-2024; Section 8 limit \$1,762, HUD FY2027\./], ['Lower Connecticut River Valley Planning Region, CT', /in Lower Connecticut River Valley Planning Region, CT: Census median \$1,614, 2020-2024; Section 8 limit \$[\d,]+, HUD FY2027\./]]) {
        await start('Multi-family'); await page.fill('[data-dkf="addr:0"]', addr); await to('unitmix');
        const t = await page.locator('[data-testid=dk-area-rents]').innerText().catch(() => ''); ok(re.test(t), T + 'multi-family, ' + addr, t);
        L = await layout(page, '[data-testid=dk-area-rents]'); ok(!L.length, T + 'multi-family layout, ' + addr, L.join(' | ')); await shot(page, 'multi-' + addr.slice(0, 4) + '-' + w + '-' + scheme);
      }
      ok(!errs.length, T + 'no page errors', errs.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log('as1 e2e: ' + passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})();
