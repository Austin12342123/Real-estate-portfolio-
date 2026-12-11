/* NW1 e2e: NODE_PATH=$(npm root -g) node tests/nw1/nw1.e2e.js   Home net worth year picker, default rules, breakdown labels. Never modifies the app. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const BOOT = require('../../prototype/grader/boot.js');
const V4 = path.resolve(__dirname, '../../prototype/v4'), E = require(path.join(V4, 'engine.js'));
const DATA_V = +((/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8')) || [0, 0])[1]);
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const num = (t) => { t = String(t || '').replace(/−/g, '-'); const m = /(-?)\$?([\d,]+(\.\d+)?)\s*([MBK]?)/.exec(t); if (!m) return NaN; const k = { M: 1e6, B: 1e9, K: 1e3 }[m[4]] || 1; return (m[1] ? -1 : 1) * +m[2].replace(/,/g, '') * k; };
(async () => {
  const srv = http.createServer((q, r) => { const p = path.join(V4, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', TY[path.extname(p)] || 'application/octet-stream'); r.end(d); } }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const S = Object.assign(JSON.parse(JSON.stringify(E.seedPlan())), { v: DATA_V });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.REP_TODAY = '2026-11-12'; });
  const page = await ctx.newPage(); page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; });
  const boot = () => BOOT.boot(page, { base, tag: 'nw', noPin: true, S, DATA_V, hash: '#', write: [BOOT.writeS, ['rep-v4', S]] });
  await boot();
  const pl = E.planIn(S, 'today'), b0 = { year: 2026, month: 10 }, list = E.nwYearList(pl, b0);
  const txt = async (id) => (await page.textContent('[data-testid=' + id + ']')) || '';
  t((await page.getAttribute('[data-testid=nwyear-sel]', 'data-min')) === String(list[0]) && (await page.getAttribute('[data-testid=nwyear-sel]', 'data-max')) === String(list[list.length - 1]), 'the year box spans the plan (' + list[0] + ' to ' + list[list.length - 1] + ')');
  t(+(await page.$eval('[data-testid=nwyear-sel]', (e) => e.dataset.year)) === E.nwDefaultYear(S, pl, b0, 'last', 5), 'a new install opens on the last purchase year');
  t(await page.evaluate(() => { const sd = document.querySelector('.side'), so = document.querySelector('[data-testid=cat-sold]'); return !!sd && (!so || sd.contains(so)) && !/' : ''/.test(sd.textContent); }), 'the year picker leaves the left column intact (Sold card inside .side, no stray markup text)');
  const nw0 = num(await txt('kpi-networth'));
  const pick = async (y) => { await page.selectOption('[data-testid=nwyear-sel]', String(y)); await page.waitForTimeout(150); };
  const lbl = async () => ((await txt('unit-label')).replace(/\s+/g, ' ').match(/(\d{4})\*/) || [])[1];
  const pop = async () => { await page.click('[data-testid=plan-target] [data-info]'); await page.waitForTimeout(100); const x = (await page.textContent('[data-testid=info-pop]')) || ''; await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await page.waitForTimeout(80); return x; };
  const dflt = E.nwDefaultYear(S, pl, b0, 'last', 5);
  t((await lbl()) === String(dflt), 'NW2: the 2026* label shows the default last-purchase year ' + dflt + ' (got ' + (await lbl()) + ')');
  t(/Plan end \(\d{4}\): \$/.test(await txt('nw-note')) && /year before the \*/.test(await pop()), 'NW2 (WA1 H1: the note no longer names the chosen year, the label does; was includes("end of " + year)): the note says "Plan end (YYYY): $..." and the (i) explains the year before the *');
  t(await page.evaluate(() => !document.querySelector('[data-testid=nwyear-row],[data-testid=nwdef-toggle],[data-nwstep]')), 'NW2: no year row, no Opens-on pill, no circled step buttons on the card');
  t(await page.evaluate(() => { const l = document.querySelector('[data-testid=unit-label]'); if (/opens here|▾/.test(l.textContent)) return false; const r = document.querySelector('[data-testid=nwyear-sel]').getBoundingClientRect(); return r.height >= 44; }), 'NW2: the year control hit area is >= 44px tall and no option text or chevron leaks into the label');
  for (const y of [list[3], list[list.length - 1]]) {
    await pick(y); const m = E.nwYearMonth(pl, b0, y), f = E.nwAtMonth(S, pl, m), shown = num(await txt('kpi-networth')), cf = num(await txt('kpi-cashflow'));
    t(Math.abs(shown - Math.round(f.nw)) <= Math.max(1, Math.abs(f.nw) * 0.001) && Math.abs(cf - Math.round(f.cf)) <= Math.max(1, Math.abs(f.cf) * 0.001), y + ': net worth ' + shown + ' and cash flow ' + cf + ' match the plan (' + Math.round(f.nw) + ', ' + Math.round(f.cf) + ')');
    t((await lbl()) === String(y), y + ': the 2026* label now shows ' + y + ' (got ' + (await lbl()) + ')');
    t(/Plan end \(\d{4}\): \$/.test(await txt('nw-note')) && (await page.getAttribute('[data-testid=nwyear-sel]', 'aria-label')).includes(String(y)), y + ': the note (plan end) and the menu name ' + y);
    t((await lbl()) === String(y) && (await page.locator('[data-testid=bd-unit]').count()) === 0, y + ': the label names the year (WA1 H9: the breakdown caption bd-unit is gone; was: nw-note and bd-unit named the year)');
    const yrs = await txt('bd-years'), sb = await page.locator('[data-testid=sav-breakdown]').count() ? await txt('sav-breakdown') : '';
    t(yrs.includes(String(y)) || m >= pl.planM && yrs.includes(String(list[list.length - 1])), 'breakdown column labels carry the year: "' + yrs.trim() + '"');
    if (sb) { const bf = E.nwAtMonth(S, pl, m); t(sb.includes(String(y)) && Math.abs(num((sb.match(/= \$([\d,]+)/) || [])[1]) - Math.round(bf.sav)) <= 1, 'savings line shows total ' + Math.round(bf.sav) + ': ' + sb.trim().slice(0, 160)); }
  }
  t(nw0 !== num(await txt('kpi-networth')), 'the year changed the number');
  /* default rules */
  for (const [rule, n] of [['last', 5], ['after', 5], ['after', 2]]) {
    await page.click('.mast [data-go=settings]'); await page.waitForSelector('[data-testid=nwrule-sel]');
    await page.selectOption('[data-testid=nwrule-sel]', rule); await page.waitForTimeout(150);
    if (rule === 'after') { await page.fill('[data-testid=nwn-input]', String(n)); await page.press('[data-testid=nwn-input]', 'Enter'); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(150); }
    await page.click('.top [data-go=""]'); await page.waitForSelector('[data-testid=nwyear-sel]');
    const want = E.nwDefaultYear(S, pl, b0, rule, n), got = +(await page.$eval('[data-testid=nwyear-sel]', (e) => e.dataset.year));
    t(got === want, rule + ' N=' + n + ': card opens on ' + got + ' (engine ' + want + ')');
    await page.reload(); await page.waitForSelector('[data-testid=nwyear-sel]'); t((await lbl()) === String(want), 'NW2: label shows ' + want + ' after the rule'); const g2 = +(await page.$eval('[data-testid=nwyear-sel]', (e) => e.dataset.year)); t(g2 === want, 'kept after a reload: ' + g2);
  }
  await browser.close(); srv.close(); console.log(fails ? 'NW1 e2e FAIL ' + fails : 'NW1 e2e PASS'); process.exit(fails ? 1 : 0);
})();
