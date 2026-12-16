/* BA12b e2e (Austin: "make sure every Best available card shows when the plan can buy it, on every rank and filter, and the 9 that are left out too"). At 320 / 390 / 820 px:
   (1) E-BA12B-1: the examples counted in 'N left out because your plan cannot buy them next' are reachable: 'Show the N left out' / 'Show more' list them all as cards (10 at a time), each with its buy time;
   (2) E-BA12B-2: a 'Not yet' card never reads 'Bought: in 2 yr' (the label is When and the sentence says what blocks it);
   (3) E-BA12B-3: under Soonest bought the not-affordable cards are in buy-month order (the ones the plan can never buy last);
   (4) E-BA12B-4: the page does not freeze when a scan finishes (PerformanceObserver longtask): the task that draws the finished list < 100 ms, and no task while the left-out buy months are worked out (scan end -> list drawn) >= 200 ms.
   (5) E-BA12B-5: the month-year on every card is checked against an independent oracle: the page is loaded with ?today=2026-11-15, so month m is MON[(10 + m) % 12] + ' ' + (2026 + floor((10 + m) / 12)).
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/best/ba12b.e2e.js  (SHOTS=dir for screenshots, ONLY=freeze|left|soon|focus to run one part) */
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
const ONLY = process.env.ONLY || '';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ORACLE = (m) => MON[(10 + m) % 12] + ' ' + (2026 + Math.floor((10 + m) / 12)); /* today = 2026-11-15: month 0 = Nov 2026, month 2 = Jan 2027 */
const plan = (p) => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; Object.assign(S.p, p || {}); S.v = DATA_V; return S; };
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]') && !document.querySelector('[data-testid=best-left-pending]'), null, { timeout: 180000 });
const TIME = /(now|in \d+ mo|in \d+(\.\d)? yr) · ([A-Z][a-z]{2} \d{4})/;
const cards = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel + ' [data-testid=best-card]')].map((c) => {
  const w = c.querySelector('[data-testid=best-when]'), dt = w && w.previousElementSibling;
  return { id: c.dataset.bestid, when: w ? w.textContent.trim() : '', label: dt ? dt.textContent.trim() : '', month: w && w.dataset.month !== undefined ? (w.dataset.month === '' ? null : +w.dataset.month) : undefined, verdict: c.querySelector('[data-testid=best-verdict]').textContent.trim() };
}), sel);
const oracleBad = (cs) => cs.filter((c) => {
  if (c.month === undefined) return true;
  if (c.month === null) return c.when !== 'Your plan cannot buy this within 50 years';
  const t = TIME.exec(c.when);
  return !t || t[3] !== ORACLE(c.month) || (c.verdict === 'Not yet' ? c.label === 'Bought' || /^(in |now)/.test(c.when) : c.label !== 'Bought');
});
async function open(page, base, S, filters) {
  await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
  await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
  await page.evaluate(([s, f]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-best-filters', JSON.stringify(f)); }, [S, filters]);
  await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best');
  await page.waitForSelector('[data-testid=best-types]');
  await SETTLED(page);
}
const geoOf = (page) => page.evaluate(() => { const d = document.documentElement, small = [], tap = []; document.querySelectorAll('#app *').forEach((n) => { const c = getComputedStyle(n); if ([...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && n.offsetParent && parseFloat(c.fontSize) < 12) small.push(n.tagName + ':' + n.textContent.trim().slice(0, 20)); if (/^(BUTTON|SELECT)$/.test(n.tagName) && n.offsetParent) { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) tap.push((n.dataset.testid || n.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } }); return { over: d.scrollWidth - d.clientWidth, small: small.slice(0, 3), tap: tap.slice(0, 3) }; });
/* tap 'Show the N left out' / 'Show more' until every left-out example is on the page */
async function showAll(page, tag) {
  let taps = 0;
  for (; taps < 20; taps++) {
    const b = page.locator('[data-testid=best-left-more]');
    if (!(await b.count())) break;
    await b.click(); await SETTLED(page);
  }
  return taps;
}
const leftCount = async (page) => { const t = await page.locator('[data-testid=best-count]').innerText(); const m = /(\d+) left out because/.exec(t); return m ? +m[1] : 0; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 900], [820, 1000]]) {
    const tag = w + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h } }), errs = [];
    await ctx.addInitScript(() => {
      window.__lt = []; window.__t0 = 0; window.__tM = 0; window.__tD = 0;
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
      new MutationObserver(() => { const sc = document.querySelector('[data-testid=best-scan]'), pr = document.querySelector('[data-testid=best-progress]'); if (!window.__t0 && sc) window.__t0 = performance.now(); if (!window.__tM && pr && /^Working out/.test(pr.textContent)) window.__tM = performance.now(); if (window.__t0 && !window.__tD && !sc && document.querySelector('[data-testid=best-list],[data-testid=best-none]')) window.__tD = performance.now(); }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(String(e)));
    /* (4) the freeze: views where the not-affordable cards were ruled out by the prefilter, so each card's buy month needs a planner run */
    if (!ONLY || ONLY === 'freeze') {
      for (const [nm, S, f] of [
        ['default plan, default view', Object.assign(E.seedPlan(), { v: DATA_V }), { sort: 'networth', type: 'auto', price: 'auto', region: 'auto', loan: 'auto' }],
        ['default plan, Homes under $250K, Tampa FL, DSCR loan (most cards ruled out by the lender rule)', Object.assign(E.seedPlan(), { v: DATA_V }), { sort: 'networth', type: 'house', price: 'lo', region: 'Tampa FL', loan: 'dscr' }],
        ['a plan that cannot buy them, Commercial over $1M', plan({ cash: 8000, living: 9000 }), { sort: 'networth', type: 'commercial', price: 'hi', region: 'auto', loan: 'auto' }],
        ['2-home plan, Commercial over $1M Phoenix AZ, Soonest bought', plan(), { sort: 'soonest', type: 'commercial', price: 'hi', region: 'Phoenix AZ', loan: 'auto' }],
      ]) {
        await open(page, base, S, f);
        const lt = await page.evaluate(() => ({ t0: window.__t0, tM: window.__tM, tD: window.__tD, tasks: window.__lt.filter((x) => x[0] >= window.__t0) }));
        const draw = Math.max(0, ...lt.tasks.filter((x) => x[0] <= lt.tD + 1 && lt.tD <= x[0] + x[1] + 1).map((x) => x[1])), mph = Math.max(0, ...lt.tasks.filter((x) => lt.tM && x[0] >= lt.tM - 1 && x[0] < lt.tD).map((x) => x[1]));
        ok(lt.t0 > 0 && lt.tD > 0 && draw < 100 && mph < 200, tag + 'E-BA12B-4 ' + nm + ': the task that draws the finished list ' + draw + ' ms (< 100); longest task while buy months are worked out ' + mph + ' ms (< 200)' + (lt.tM ? '' : ' (none needed)') + ' ' + JSON.stringify({ tM: Math.round(lt.tM), tD: Math.round(lt.tD), long: lt.tasks.filter((x) => x[1] >= 90) }));
      }
    }
    /* (1) + (2) + (5): Phoenix commercial over $1M on a 2-home plan: 5 fit, the rest are left out */
    if (!ONLY || ONLY === 'left') {
      for (const sort of ['networth', 'cash', 'soonest']) {
        await open(page, base, plan(), { sort, type: 'commercial', price: 'hi', region: 'Phoenix AZ', loan: 'auto' });
        const n = await leftCount(page);
        const taps = await showAll(page, tag);
        const un = await cards(page, '[data-testid=best-unaff]'), bad = oracleBad(un);
        ok(n > 10 && un.length === n && taps >= 2, tag + 'E-BA12B-1 ' + sort + ': all ' + n + ' left out are listed as cards after ' + taps + ' taps (' + un.length + ' cards)');
        ok(un.length > 0 && !bad.length, tag + 'E-BA12B-2/5 ' + sort + ': every left-out card has its buy time (oracle month-year), label When, never "Bought" ' + JSON.stringify(bad.slice(0, 2)) + ' e.g. "' + (un.find((c) => c.month != null) || {}).when + '"');
        const aff = await cards(page, '[data-testid=best-list]'), ab = oracleBad(aff);
        ok(aff.length > 0 && !ab.length, tag + sort + ': the affordable cards: oracle month-year, label Bought ' + JSON.stringify(ab.slice(0, 2)));
        if (sort === 'soonest') {
          const ms = un.map((c) => (c.month == null ? Infinity : c.month));
          ok(ms.every((m, i) => !i || m >= ms[i - 1]) && ms.some((m) => !isFinite(m)), tag + 'E-BA12B-3 Soonest bought: the not-affordable cards in buy-month order, never last: ' + ms.join(','));
        }
        const g = await geoOf(page);
        ok(g.over <= 0 && !g.small.length && !g.tap.length, tag + sort + ': all cards shown: no horizontal scroll, text >= 12px, taps >= 44px ' + JSON.stringify(g));
        if (process.env.SHOTS && sort === 'soonest') await page.screenshot({ path: path.join(process.env.SHOTS, 'ba12b-left-' + w + '.png'), fullPage: true });
      }
      /* a view where 10 or more fit and a few are left out: the section is closed until 'Show the N left out' */
      await open(page, base, plan(), { sort: 'networth', type: 'auto', price: 'lo', region: 'Atlanta GA', loan: 'auto' });
      const n = await leftCount(page), btn = page.locator('[data-testid=best-left-more]');
      ok(n > 0 && (await btn.count()) === 1 && (await btn.textContent()).trim() === 'Show the ' + n + ' left out' && (await page.locator('[data-testid=best-unaff] [data-testid=best-card]').count()) === 0, tag + 'Atlanta under $250K: ' + n + ' left out behind "Show the ' + n + ' left out" (button: ' + ((await btn.count()) ? await btn.innerText() : 'none') + ', section cards ' + (await page.locator('[data-testid=best-unaff] [data-testid=best-card]').count()) + ')');
      if (await btn.count()) {
        await btn.click(); await SETTLED(page);
        const un = await cards(page, '[data-testid=best-unaff]'), bad = oracleBad(un);
        ok(un.length === n && !bad.length && (await page.locator('[data-testid=best-left-more]').count()) === 0, tag + 'after the tap: ' + un.length + ' cards, each with its buy time ' + JSON.stringify(bad.slice(0, 2)));
        const g = await geoOf(page);
        ok(g.over <= 0 && !g.tap.length, tag + 'Atlanta: no overflow, taps >= 44 ' + JSON.stringify(g));
      }
    }
    /* INT5 (E-INT5-4): 'Show more' keeps the keyboard focus: while the buy months are worked out the focus stays on the button (never the page body), then it moves to the
       first new card's Add button. Sampled every animation frame from the tap until the list is drawn. */
    if (!ONLY || ONLY === 'focus') {
      await open(page, base, plan(), { sort: 'networth', type: 'commercial', price: 'hi', region: 'Phoenix AZ', loan: 'auto' });
      for (let k = 0; k < 2; k++) {
        const btn = page.locator('[data-testid=best-left-more]');
        if (!(await btn.count())) break;
        const from = await page.locator('[data-testid=best-unaff] [data-testid=best-add]').count();
        await btn.focus();
        await page.evaluate(() => {
          window.__fs = [];
          const d = () => { const a = document.activeElement, adds = [...document.querySelectorAll('[data-testid=best-unaff] [data-testid=best-add]')]; return !a || a === document.body ? 'BODY' : a.dataset && a.dataset.testid === 'best-left-more' ? 'btn' : adds.indexOf(a) >= 0 ? 'card' + adds.indexOf(a) : a.tagName + ':' + (a.dataset && a.dataset.testid); };
          const loop = () => { window.__fs.push(d()); if (window.__fs.length < 4000) window.__fsr = requestAnimationFrame(loop); };
          loop();
        });
        await page.keyboard.press('Enter');
        await SETTLED(page); await page.waitForTimeout(100);
        const fs2 = await page.evaluate(() => { cancelAnimationFrame(window.__fsr); return window.__fs; });
        const uniq = [...new Set(fs2)], okSet = uniq.every((x) => x === 'btn' || x === 'card' + from), last = fs2[fs2.length - 1];
        ok(okSet && last === 'card' + from, tag + 'E-INT5-4 Show more (tap ' + (k + 1) + '): focus stays on the button, then the first new card (card' + from + '); seen ' + JSON.stringify(uniq) + ' last ' + last);
      }
    }
    ok(!errs.length, tag + 'no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
