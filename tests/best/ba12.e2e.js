/* BA12 e2e: (1) 'Soonest bought' rank chip: visible, selectable, saved, loads after a reload, cards in buy-month order; (2) E-BA12-1: the 'They cover ...' summary never repeats a label
   (Austin: Type and Loan on 'Let the app pick', Under $250K, Atlanta GA read '... · Cash purchase, Cash purchase, Seller note'; reproduced with Rank by DSCR on a 2-home plan); (3) every card says when the plan can buy it
   ('in 7.3 yr · Mar 2034' = the app's own month-year of the buy month, or 'Your plan cannot buy this within N years'), the not-affordable cards too. 320 / 390 / 820 px, no overflow, text >= 12, taps >= 44.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba12.e2e.js  (SHOTS=dir for screenshots) */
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
const plan = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; S.v = DATA_V; return S; };
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]') && !document.querySelector('[data-testid=best-left-pending]'), null, { timeout: 180000 });
const FK = (page) => page.evaluate(() => Object.keys(localStorage).find((x) => /rep-v4-best-filters$/.test(x)) || 'rep-v4-best-filters');
/* BA12b (E-BA12B-2): a card the plan buys says 'Bought: in 7.3 yr · Mar 2034'; a 'Not yet' card says 'When: Your plan has the money in 2 yr · Dec 2028, but a lender rule blocks it.' (or after the plan ends, or cannot buy within 50 years) */
const WHEN = /^(now|in \d+ mo|in \d+(\.\d)? yr) · [A-Z][a-z]{2} \d{4}$|^Your plan cannot buy this within \d+ years$|^Your plan (has the money|could buy it) (now|in \d+ mo|in \d+(\.\d)? yr) · [A-Z][a-z]{2} \d{4}, (but .* blocks it|after your plan ends)\.$/;
/* BA12b (E-BA12B-5): an independent month-year oracle: the page is loaded with today = 2026-11-15, so month m is MON[(10 + m) % 12] + ' ' + (2026 + floor((10 + m) / 12)) (not the RepDate.dtm the card uses) */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ORACLE = (m) => MON[(10 + m) % 12] + ' ' + (2026 + Math.floor((10 + m) / 12));
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid=best-card]')].map((c) => {
  const w = c.querySelector('[data-testid=best-when]');
  return { id: c.dataset.bestid, when: w ? w.textContent.trim() : '', month: w && w.dataset.month !== undefined ? (w.dataset.month === '' ? null : +w.dataset.month) : undefined, label: w && w.previousElementSibling ? w.previousElementSibling.textContent.trim() : '', verdict: c.querySelector('[data-testid=best-verdict]').textContent, aff: !!c.closest('[data-testid=best-list]') };
})).then((cs) => cs.map((c) => Object.assign(c, { dtm: c.month != null ? ORACLE(c.month) : '' })));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [820, 1000]]) {
    const tag = w + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    /* Austin's filters: Type and Loan left to the app, Under $250K, Atlanta GA */
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('rep-v4-best-filters', JSON.stringify({ sort: 'dscr', type: 'auto', price: 'lo', region: 'Atlanta GA', loan: 'auto' })); }, ['rep-v4', plan()]);
    await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best');
    await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    const picked = await page.locator('[data-testid=best-picked]').innerText(), cover = (/They cover (.*?)\./.exec(picked) || [])[1] || '';
    const parts = cover.split(' · ').map((p) => p.split(', ')), dup = parts.filter((p) => new Set(p).size !== p.length);
    ok(cover && !dup.length, tag + 'E-BA12-1 summary repeats no label: "They cover ' + cover + '"');
    if (process.env.ONLY_DEDUPE) { await ctx.close(); continue; }
    /* the chip */
    const chip = page.locator('[data-testid=best-sort-soonest]');
    ok((await chip.count()) === 1 && (await chip.isVisible()) && (await chip.innerText()).trim() === 'Soonest bought', tag + 'Rank by has a visible "Soonest bought" chip');
    if (await chip.count()) {
      await chip.click(); await SETTLED(page);
      ok((await chip.getAttribute('aria-pressed')) === 'true', tag + 'Soonest bought chip is pressed after a tap');
      const st = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), await FK(page));
      ok(st && st.sort === 'soonest', tag + 'stored sort=soonest (' + JSON.stringify(st) + ')');
      ok(/in the order your plan could buy them/.test(await page.locator('[data-testid=best-picked]').innerText()), tag + 'the page says how Soonest bought ranks');
      await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best'); await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
      ok((await page.locator('[data-testid=best-sort-soonest]').getAttribute('aria-pressed')) === 'true', tag + 'Soonest bought is still chosen after a reload');
      const cs = (await cards(page)).filter((c) => c.aff), ms = cs.map((c) => c.month);
      ok(cs.length > 0 && ms.every((m, i) => !i || (m != null && ms[i - 1] != null && m >= ms[i - 1])), tag + 'affordable cards in buy-month order: ' + ms.join(','));
    }
    /* every card, every view below: a buy-time line in the app's own month-year */
    const checkWhen = async (label) => {
      const cs = await cards(page), bad = cs.filter((c) => !WHEN.test(c.when) || (c.month != null && c.when.indexOf(c.dtm) < 0) || (c.month == null && !/cannot buy this within/.test(c.when)) || (c.label === 'Bought') !== (c.verdict !== 'Not yet'));
      ok(cs.length > 0 && !bad.length, tag + label + ': ' + cs.length + ' cards each show when the plan can buy them ' + JSON.stringify(bad.slice(0, 2)) + ' e.g. "' + (cs[0] || {}).when + '"');
      return cs;
    };
    await checkWhen('Atlanta under $250K, Soonest bought');
    for (const s of ['networth', 'cashflow', 'cash']) { await page.click('[data-testid=best-sort-' + s + ']'); await SETTLED(page); await checkWhen('Atlanta under $250K, ' + s); }
    /* a plan that can afford little: the 'Not affordable with your plan yet' cards say when too (or that the plan cannot buy them) */
    await page.click('[data-testid=best-type-commercial]'); await SETTLED(page);
    await page.click('[data-testid=best-price-hi]'); await SETTLED(page);
    await page.selectOption('[data-testid=best-region]', 'Phoenix AZ'); await SETTLED(page);
    const hi = await checkWhen('Commercial over $1M, Phoenix AZ');
    ok(hi.filter((c) => !c.aff).length > 0 && hi.filter((c) => !c.aff).every((c) => / in .* · [A-Z][a-z]{2} \d{4}[,.]/.test(c.when) && c.label === 'When'), tag + 'Commercial over $1M, Phoenix AZ: the not-affordable cards show their buy time (' + hi.filter((c) => !c.aff).map((c) => c.when).join(' | ') + ')');
    if (process.env.SHOTS && w === 390) await page.screenshot({ path: path.join(process.env.SHOTS, 'ba12-hi-390.png'), fullPage: true });
    /* a legacy saved sort still loads */
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ sort: 'cash', type: 'all', price: 'any', region: 'all', loan: 'all' })), await FK(page));
    await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best'); await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    ok((await page.locator('[data-testid=best-sort-cash]').getAttribute('aria-pressed')) === 'true', tag + 'a legacy saved sort (cash, all/any) still loads');
    await page.click('[data-testid=best-sort-soonest]').catch(() => {}); await SETTLED(page);
    await checkWhen('default view, Soonest bought');
    const geo = await page.evaluate(() => { const d = document.documentElement, small = [], tap = []; document.querySelectorAll('#app *').forEach((n) => { const c = getComputedStyle(n); if (n.children.length === 0 && n.textContent.trim() && n.offsetParent && parseFloat(c.fontSize) < 12) small.push(n.className); if (/^(BUTTON|SELECT)$/.test(n.tagName) && n.offsetParent) { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) tap.push(n.tagName + ' ' + (n.dataset.testid || '') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } }); const ch = document.querySelector('[data-testid=best-sort-soonest]'); const cr = ch ? ch.getBoundingClientRect() : null; return { over: d.scrollWidth - d.clientWidth, small, tap, chip: cr ? [Math.round(cr.left), Math.round(cr.right)] : null, vw: d.clientWidth }; });
    ok(geo.over <= 0 && !geo.small.length && !geo.tap.length && geo.chip && geo.chip[0] >= 0 && geo.chip[1] <= geo.vw, tag + 'no horizontal scroll, chip inside the screen, text >= 12px, taps >= 44px ' + JSON.stringify(geo).slice(0, 200));
    if (process.env.SHOTS && w === 390) await page.screenshot({ path: path.join(process.env.SHOTS, 'ba12-soonest-390.png'), fullPage: true });
    /* a plan that can never buy these (living costs above the income): the cards say so plainly instead of hiding the time */
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('rep-v4-best-filters', JSON.stringify({ sort: 'soonest', type: 'commercial', price: 'hi', region: 'auto', loan: 'auto' })); }, ['rep-v4', Object.assign(plan(), { p: Object.assign(plan().p, { cash: 8000, living: 9000 }) })]);
    await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best'); await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    const nv = await cards(page);
    ok(nv.length >= 10 && nv.every((c) => !c.aff && c.when === 'Your plan cannot buy this within 50 years' && c.month === null), tag + 'a plan that cannot buy them: every card says "Your plan cannot buy this within 50 years" (' + nv.length + ' cards, e.g. "' + (nv[0] || {}).when + '")');
    if (process.env.SHOTS && w === 320) await page.screenshot({ path: path.join(process.env.SHOTS, 'ba12-never-320.png'), fullPage: true });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(ov <= 0, tag + 'no horizontal scroll with the long sentence (' + ov + ')');
    ok(!errs.length, tag + 'no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
