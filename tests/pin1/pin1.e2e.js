/* PIN1 e2e (Austin 12-17: 'Yes' to storing pinned buy dates as a calendar month). A date set on the Buy date panel or by a Timeline move stays that calendar month
   when the clock moves (?today=YYYY-MM-DD mocks the device day), a passed month buys now and says so, a backup round trip keeps the month, a legacy save loads unchanged.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/pin1/pin1.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seed = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; };
const S0 = seed();
const PID = S0.houses.filter((h) => h.status !== 'owned')[3].id;
const T0 = '2026-12-17';
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const TREAL = iso(new Date()); /* the legacy save is copied into IndexedDB at the real time: its save date is today */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ymName = (ym) => MON[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
  const H = async (id) => (await st()).houses.find((h) => h.id === id);
  const go = async (today, hash) => { await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '&today=' + today + hash); await page.waitForSelector('#app *'); await sleep(200); };
  const fresh = async (S) => { await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S); await new Promise((r) => setTimeout(r, 50)); await page.evaluate(async () => { for (const d of (await indexedDB.databases()) || []) await new Promise((res) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => res(); }); }); };
  const panel = (id) => '[data-testid=tl-when][data-bd-id="' + id + '"]';
  const summary = (id) => page.locator(panel(id) + ' summary').innerText().catch(() => '');
  const mark = () => page.locator('[data-testid=bd-mark]').first().innerText().catch(() => '');
  /* 1. pin Mar 2027 on the Buy date panel on 2026-12-17, then move the clock 1 and 3 months (and past it) */
  await fresh(S0);
  await go(T0, '#house-' + PID);
  await page.locator(panel(PID) + ' summary').click(); await sleep(80);
  await page.locator(panel(PID) + ' [data-testid=tl-yearsel]').selectOption('2027'); await sleep(150);
  await page.locator(panel(PID) + ' [data-testid=tl-month]').selectOption('2'); await sleep(200);
  let h = await H(PID);
  ok(h.buyFix === true && h.buyIn === 3 && h.buyYm === '2027-03', 'pick Mar 2027 on ' + T0 + ': stored buyIn 3, buyFix, buyYm 2027-03 (' + [h.buyIn, h.buyFix, h.buyYm] + ')');
  for (const [today, n] of [['2027-01-17', 2], ['2027-03-16', 0]]) {
    await go(today, '#house-' + PID);
    h = await H(PID);
    const sm = await summary(PID), mk = await mark();
    ok(/Mar 2027/.test(sm) && h.buyYm === '2027-03' && h.buyIn === n, 'today ' + today + ': the panel still says Mar 2027 (' + sm + '), buyIn ' + h.buyIn + ' (want ' + n + ')');
    ok(/The plan buys on this date/.test(mk) && !/passed/.test(mk), 'today ' + today + ': set by you, buys on this date (' + mk + ')');
    const pl = E.plan(E.normalize(await st()));
    ok(pl.purchase[PID] === n, 'today ' + today + ': the stored portfolio plans the purchase in month ' + n + ' = Mar 2027 (' + pl.purchase[PID] + ')');
  }
  await go('2027-05-01', '#house-' + PID);
  h = await H(PID);
  const mk5 = await mark(), say5 = await page.locator(panel(PID) + ' [data-testid=bd-say]').textContent().catch(() => '');
  ok(h.buyYm === '2027-03' && h.buyIn === 0, 'today 2027-05-01: the month is kept (buyYm ' + h.buyYm + ') and the plan buys now (buyIn ' + h.buyIn + ')');
  ok(/Your date, Mar 2027, has passed, so the plan buys it now \(May 2027\)\./.test(mk5) && /has passed/.test(say5), 'passed date says so plainly (' + mk5 + ' | ' + say5 + ')');
  ok((await page.locator('[data-testid=bd-mark][data-bd-passed="1"]').count()) === 1, 'passed marker on the panel');
  /* 2. backup / restore round trip keeps the calendar month */
  await go('2027-02-16', '#assumptions');
  for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
  await page.click('[data-export]'); await sleep(120);
  const bk = await page.locator('[data-testid=backup-text]').inputValue();
  const bkH = JSON.parse(bk).houses.find((x) => x.id === PID);
  ok(bkH && bkH.buyYm === '2027-03' && bkH.buyFix === true, 'the backup carries buyYm 2027-03 (' + (bkH && bkH.buyYm) + ')');
  await fresh(seed());
  await go('2027-02-16', '#assumptions');
  for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
  await page.fill('#bkin', bk); await page.click('[data-restore-text]'); await sleep(150);
  await page.click('[data-import-yes]'); await sleep(250);
  await go('2027-02-16', '#house-' + PID);
  h = await H(PID);
  ok(h.buyYm === '2027-03' && h.buyIn === 1 && /Mar 2027/.test(await summary(PID)), 'restored on 2027-02-16: Mar 2027, buyIn 1 (' + [h.buyYm, h.buyIn] + ')');
  /* 3. Timeline move (keyboard drop) pins a calendar month; a month later it is the same month */
  {
    await fresh(S0);
    await go(T0, '#timeline');
    const id = S0.houses.filter((x) => x.status !== 'owned')[3].id;
    await page.waitForSelector(`[data-tl-drag][data-tl-sel="${id}"]`).catch(() => null);
    const b = await page.$(`[data-tl-drag][data-tl-sel="${id}"]`);
    if (!b) ok(false, 'timeline box for ' + id + ' not found');
    else {
      await b.focus(); await page.keyboard.press('Alt+ArrowDown'); await page.waitForSelector('[data-testid=tl-toast]');
      const t = await page.locator('[data-testid=tl-toast]').innerText(), s = (await st()).houses.find((x) => x.id === id);
      const ym = E.ymAt(T0, s.buyIn), mo = ymName(ym);
      ok(s.buyFix === true && s.buyYm === ym && t.indexOf('moved to ' + mo) >= 0, 'timeline move stores buyYm ' + ym + ' (' + s.buyYm + '), toast "' + t + '"');
      await go('2027-01-20', '#house-' + id);
      const s2 = await H(id);
      ok(s2.buyYm === ym && s2.buyIn === Math.max(0, s.buyIn - 1) && (await summary(id)).indexOf(mo) >= 0, 'a month later the moved asset is still ' + mo + ' (buyIn ' + s2.buyIn + ', summary ' + (await summary(id)) + ')');
    }
  }
  /* 4. legacy saves: no buyFix = unchanged; a legacy buyFix gets buyYm once (from the save date, here today) and keeps the month it showed */
  {
    const L = seed(), pl0 = E.plan(E.normalize(JSON.parse(JSON.stringify(L)))).purchase;
    await fresh(L);
    await go(T0, '#');
    const got = await st();
    ok(!got.houses.some((x) => 'buyYm' in x) && JSON.stringify(E.plan(E.normalize(got)).purchase) === JSON.stringify(pl0), 'a legacy save without pinned dates loads unchanged (no buyYm, same purchase months)');
    const L2 = seed(), a = L2.houses.find((x) => x.id === PID); a.buyIn = 4; a.buyFix = true;
    await fresh(L2);
    await go(TREAL, '#house-' + PID);
    const a2 = await H(PID), ym4 = E.ymAt(TREAL, 4);
    ok(a2.buyFix === true && a2.buyIn === 4 && a2.buyYm === ym4 && (await summary(PID)).indexOf(ymName(ym4)) >= 0, 'a legacy pinned date (buyIn 4, no buyYm) shows the month it showed before (' + ymName(ym4) + ') and gets buyYm ' + a2.buyYm);
    await page.locator(panel(PID) + ' summary').click(); await sleep(80);
    await page.locator(panel(PID) + ' [data-testid=tl-part-mid]').click(); await sleep(200); /* an edit saves it */
    const later = E.ymAt(TREAL, 2) + '-01';
    await go(later, '#house-' + PID);
    const a3 = await H(PID);
    ok(a3.buyYm === ym4 && a3.buyIn === 2, 'after saving, 2 months later (' + later + ') it is still ' + ymName(ym4) + ' (buyIn ' + a3.buyIn + ')');
  }
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 2).join(' | '));
  await browser.close(); srv.close();
  console.log((fails ? 'FAILED ' : 'OK ') + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
