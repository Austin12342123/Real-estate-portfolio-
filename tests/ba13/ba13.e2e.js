/* BA13 + BA11 e2e: every Best available card has a closed 'Finances behind this' disclosure (one 44px line); a tap opens the finances (To buy it, Value add, Every month, Loan terms) and the Timeline
   (dot strip + the same events as a list in 'N months from today (Mon YYYY)', refinance what-if with 2% closing costs, buying 3 months earlier / later). The figures agree with the engine (E.bestFinances) and,
   after 'Add to plan', with the asset page (Cash needed, Cash flow after the loan) and Can I buy this? (Cash to close needs $X, Cash flow after the loan). 320 and 390 px, light and dark: no sideways scroll,
   no overlapping lines, text >= 12 px, taps >= 44 px.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/ba13/ba13.e2e.js  (SHOTS=dir for screenshots) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const plan = () => { const S = E.seedPlan(); S.houses = S.houses.slice(0, 2); S.p.cash = 90000; S.v = DATA_V; return S; };
const SETTLED = (page) => page.waitForFunction(() => !document.querySelector('[data-testid=best-progress]') && document.querySelector('[data-testid=best-list],[data-testid=best-none]') && !document.querySelector('[data-testid=best-left-pending]'), null, { timeout: 180000 });
const money = (t) => { const m = /(−|-)?\$([\d,]+(?:\.\d+)?)/.exec(String(t)); return m ? (m[1] ? -1 : 1) * +m[2].replace(/,/g, '') : NaN; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ORACLE = (m) => MON[(10 + m) % 12] + ' ' + (2026 + Math.floor((10 + m) / 12)); /* today = 2026-11-15 */
const GEO = () => {
  const d = document.documentElement, small = [], tap = [], over = [];
  document.querySelectorAll('#app *').forEach((n) => {
    if (!n.offsetParent && getComputedStyle(n).position !== 'fixed') return;
    const c = getComputedStyle(n);
    if ([...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && parseFloat(c.fontSize) < 12) small.push((n.className || n.tagName) + ' ' + c.fontSize);
    if (/^(BUTTON|SELECT|SUMMARY)$/.test(n.tagName)) { const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) tap.push(n.tagName + ' ' + (n.dataset.testid || n.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
  });
  /* no overlap inside an open disclosure: label vs value of each line, and consecutive lines / events */
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  document.querySelectorAll('details.bfin[open]').forEach((D) => {
    const rows = [...D.querySelectorAll('.bfr, .bfev li')];
    rows.forEach((row, i) => {
      const dt = row.querySelector('dt'), dd = row.querySelector('dd');
      if (dt && dd && hit(dt.getBoundingClientRect(), dd.getBoundingClientRect())) over.push('label/value ' + row.dataset.k);
      if (i && rows[i - 1].parentNode === row.parentNode && hit(rows[i - 1].getBoundingClientRect(), row.getBoundingClientRect())) over.push('rows ' + (rows[i - 1].dataset.k || 'ev') + '/' + (row.dataset.k || 'ev'));
      const r = row.getBoundingClientRect(), b = D.getBoundingClientRect();
      if (r.right > b.right + 0.5 || r.left < b.left - 0.5) over.push('outside card ' + row.dataset.k);
    });
  });
  return { side: d.scrollWidth - d.clientWidth, small, tap, over };
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h, scheme] of [[320, 700, 'light'], [320, 700, 'dark'], [390, 900, 'light'], [390, 900, 'dark']]) {
    const tag = w + ' ' + scheme + ': ', ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('rep-v4-best-filters', JSON.stringify({ sort: 'networth', type: 'house', price: 'auto', region: 'auto', loan: 'auto' })); }, ['rep-v4', plan()]);
    await page.goto(base + '/index.html?tl_coach=0&today=2026-11-15&y=' + Math.random() + '#best');
    await page.waitForSelector('[data-testid=best-types]'); await SETTLED(page);
    const nCards = await page.locator('[data-testid=best-card]').count(), nFin = await page.locator('[data-testid=best-card] details[data-testid=best-fin]').count();
    ok(nCards > 0 && nFin === nCards, tag + 'every card (' + nCards + ') has a "Finances behind this" disclosure (' + nFin + ')');
    ok((await page.locator('details[data-testid=best-fin][open]').count()) === 0 && (await page.locator('[data-testid=best-fin-body]:visible').count()) === 0, tag + 'closed by default (nothing heavy on the phone until a tap)');
    const card = page.locator('[data-testid=best-list] [data-testid=best-card]').first(), cid = await card.getAttribute('data-bestid');
    const sum = card.locator('[data-testid=best-fin-toggle]');
    ok((await sum.innerText()).trim().startsWith('Finances behind this'), tag + 'the line reads "Finances behind this"');
    /* E-INT8-5 (info H2 orphan 'bafin'): the (i) for 'Finances behind this' is on the closed line, visible without opening it, 44 px, and tapping it opens the definition, not the disclosure */
    { const ib = card.locator('[data-info=bafin]'), n = await ib.count(), bb = n ? await ib.first().boundingBox() : null, sb = await sum.boundingBox();
      ok(n === 1 && bb && bb.width >= 44 && bb.height >= 44 && sb && Math.abs(bb.y + bb.height / 2 - (sb.y + sb.height / 2)) <= 4 && bb.x + bb.width <= (await card.boundingBox()).x + (await card.boundingBox()).width + 0.5, tag + 'closed card: the (i) for "Finances behind this" sits on its line, 44 px (' + JSON.stringify(bb) + ')');
      if (n) { await ib.first().click(); await page.waitForTimeout(120); const pop = ((await page.locator('[data-testid=info-pop]').textContent().catch(() => '')) || '');
        ok(/Finances behind this/.test(pop) && (await card.locator('details[data-testid=best-fin][open]').count()) === 0, tag + 'tapping it shows the definition and leaves the block closed: "' + pop.slice(0, 60) + '"');
        await ib.first().click(); await page.waitForTimeout(80); } }
    await sum.click(); await page.waitForSelector('[data-testid=best-card][data-bestid="' + cid + '"] [data-testid=bf-cash]');
    const got = await card.evaluate((c) => { const v = (k) => { const e = c.querySelector('[data-testid=bf-' + k + ']'); return e ? { t: e.textContent.trim(), v: e.dataset.v === undefined ? null : +e.dataset.v } : null; }; return { cash: v('cash'), cf: v('cf'), rent: v('rent'), valueAdd: v('valueAdd'), price: v('price'), down: v('down'), pay: v('pay'), cardCash: c.querySelector('[data-testid=best-cash]').textContent, cardCf: c.querySelector('[data-testid=best-cf]').textContent, groups: [...c.querySelectorAll('.bfh')].map((x) => x.textContent), ev: [...c.querySelectorAll('[data-testid=bf-ev]')].map((x) => ({ k: x.dataset.k, m: +x.dataset.m, t: x.textContent })), sens: [...c.querySelectorAll('[data-testid=bf-sens] .bfr')].map((x) => ({ k: x.dataset.k, m: x.dataset.m === undefined ? null : +x.dataset.m, t: x.textContent })), refi: v('refi-costs'), refiLoan: v('refi-loan'), refiCash: v('refi-cash') }; });
    ok(['To buy it', 'Value add', 'Every month', 'Loan terms', 'Timeline'].every((g) => got.groups.indexOf(g) >= 0), tag + 'groups: ' + got.groups.join(' | '));
    ok(got.cash && got.cf && got.rent && got.valueAdd && got.price && got.pay, tag + 'home shows total cash needed, value add, rent, price, loan payment, cash flow');
    /* the engine's own figures for this card */
    ok(Math.abs(got.cash.v - money(got.cash.t)) <= 1 && Math.abs(money(got.cardCash.replace('K', '')) * (/K/.test(got.cardCash) ? 1000 : 1) - got.cash.v) <= 500.01, tag + 'Total cash needed ' + got.cash.t + ' = the card\'s Cash needed ' + got.cardCash);
    ok(Math.abs(money(got.cardCf) - got.cf.v) <= 1, tag + 'Cash flow ' + got.cf.t + ' = the card\'s ' + got.cardCf);
    ok(got.ev.length >= 3 && got.ev[0].k === 'today' && got.ev.every((e, i) => !i || e.m >= got.ev[i - 1].m) && got.ev.every((e) => e.m <= 0 || (e.t.indexOf(e.m + ' month') >= 0 && e.t.indexOf(ORACLE(e.m)) >= 0)), tag + 'timeline events in month order, each "N months from today (Mon YYYY)" on the app calendar: ' + got.ev.map((e) => e.k + '@' + e.m).join(', '));
    ok(!got.refi || Math.abs(got.refi.v - 0.02 * got.refiLoan.v) <= 1, tag + 'refinance closing costs = 2% of the new loan (' + (got.refi && got.refi.t) + ' of ' + (got.refiLoan && got.refiLoan.t) + '), cash back ' + (got.refiCash && got.refiCash.t));
    const buy = got.ev.find((e) => e.k === 'buy');
    ok(got.sens.length === 3 && (!buy || got.sens.filter((s) => s.m !== null).every((s) => s.m === buy.m + (s.k === 'sens-early' ? -3 : s.k === 'sens-late' ? 3 : 0))), tag + '3 months earlier / when the app buys / 3 months later: ' + got.sens.map((s) => s.k + '@' + s.m).join(', '));
    const g1 = await page.evaluate(GEO);
    ok(g1.side <= 0, tag + 'no sideways scroll with it open (' + g1.side + ')');
    ok(!g1.small.length, tag + 'text >= 12px ' + g1.small.slice(0, 4).join(', '));
    ok(!g1.tap.length, tag + 'taps >= 44px ' + g1.tap.slice(0, 4).join(', '));
    ok(!g1.over.length, tag + 'no overlap ' + g1.over.slice(0, 4).join(', '));
    if (process.env.SHOTS) { await card.screenshot({ path: path.join(process.env.SHOTS, 'ba13-' + w + '-' + scheme + '.png') }); }
    /* the open state survives a redraw (rank change) */
    await page.click('[data-testid=best-sort-cashflow]'); await SETTLED(page);
    const still = await page.locator('[data-testid=best-card][data-bestid="' + cid + '"] details[open] [data-testid=bf-cash]').count(), present = await page.locator('[data-testid=best-card][data-bestid="' + cid + '"]').count();
    ok(!present || still === 1, tag + 'still open after a redraw');
    if (w === 390 && scheme === 'light') {
      /* agreement: Add to plan, then the asset page and Can I buy this? show the same Total cash needed and Cash flow */
      await page.click('[data-testid=best-sort-networth]'); await SETTLED(page);
      const c2 = page.locator('[data-testid=best-list] [data-testid=best-card]').first(), id2 = await c2.getAttribute('data-bestid');
      if (!(await c2.locator('details[open]').count())) await c2.locator('[data-testid=best-fin-toggle]').click();
      await page.waitForSelector('[data-testid=best-card][data-bestid="' + id2 + '"] [data-testid=bf-cf]');
      const f2 = await c2.evaluate((c) => ({ close: +(c.querySelector('[data-testid=bf-close]') || c.querySelector('[data-testid=bf-cash]')).dataset.v /* int8: VA1 Cash to close (down + closing) when the repairs come later */, cash: +c.querySelector('[data-testid=bf-cash]').dataset.v, cf: +c.querySelector('[data-testid=bf-cf]').dataset.v, pay: +c.querySelector('[data-testid=bf-pay]').dataset.v }));
      await c2.locator('[data-testid=best-add]').click();
      await page.waitForSelector('[data-testid=scorecard]', { timeout: 20000 });
      await page.evaluate(() => { for (let i = 0; i < 30; i++) { const b = [...document.querySelectorAll('#app [data-coll][aria-expanded=false]')].filter((e) => e.dataset.coll !== 'drivers' && e.dataset.coll !== 'tgt')[0]; if (!b) break; b.click(); } });
      await page.waitForSelector('[data-testid=rent-cf]', { state: 'attached', timeout: 20000 });
      const hid = await page.evaluate(() => { const m = /h\.([^.]+)\.need/.exec((document.querySelector('[data-p$=".need"]') || {}).dataset ? document.querySelector('[data-p$=".need"]').dataset.p : ''); return m ? m[1] : ''; });
      const ap = await page.evaluate((id) => { const n = document.querySelector('[data-p="h.' + id + '.need"]'); return { need: n ? n.value || n.textContent : '', cf: document.querySelector('[data-testid=rent-cf]').textContent, loan: (document.querySelector('[data-testid=rent-loan]') || {}).textContent || '' }; }, hid);
      ok(Math.abs(money(ap.need) - f2.cash) <= 1 || Math.abs(+String(ap.need).replace(/[^\d.]/g, '') - f2.cash) <= 1, tag + 'asset page Cash needed ' + ap.need + ' = Total cash needed ' + f2.cash);
      ok(Math.abs(money(ap.cf) - f2.cf) <= 1, tag + 'asset page Cash flow after the loan ' + ap.cf + ' = ' + f2.cf);
      ok(Math.abs(Math.abs(money(ap.loan)) - Math.abs(f2.pay)) <= 1 || (/no loan/.test(ap.loan) && Math.abs(f2.pay) < 0.5), tag + 'asset page Loan payment ' + ap.loan + ' = ' + f2.pay);
      const det = page.locator('[data-testid=scorecard-details]');
      if (await det.count()) {
        if ((await det.getAttribute('aria-expanded')) !== 'true') await det.click();
        await page.waitForSelector('[data-testid=scorecard-list]');
        const sc = await page.evaluate(() => ({ cf: (document.querySelector('[data-testid=sc-cashflow] .cv') || {}).textContent || '', fu: (document.querySelector('[data-testid=sc-funding]') || {}).textContent || '' }));
        ok(Math.abs(money(sc.cf) - f2.cf) <= 1, tag + 'Can I buy this? Cash flow after the loan ' + sc.cf + ' = ' + f2.cf);
        const nd = /needs (−|-)?\$[\d,]+/.exec(sc.fu);
        ok(!nd || Math.abs(money(nd[0]) - f2.close) <= 1, tag + 'Can I buy this? Cash to close ' + (nd ? nd[0] : '(timing line: ' + sc.fu.slice(0, 80) + ')') + ' = ' + f2.close); /* int8: was f2.cash */
      } else ok(false, tag + 'Can I buy this? card on the asset page');
    }
    ok(!errs.length, tag + 'no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'BA13 e2e: ' + fails + ' FAILED' : 'BA13 e2e: all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
