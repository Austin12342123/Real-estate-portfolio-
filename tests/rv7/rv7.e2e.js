/* RV7 e2e (independent review of v117; rows E-RV7-1..6 in prototype/agents/playbook/escaped-defects.md).
   1 planned row of a pinned (buyFix) first purchase short of cash: 'uses $X saved cash' includes the shortfall and says 'Bought on your date, $Y short'
   2 toasts: the 3 s pause while the toast has focus or the mouse; a fresh short delay after; Escape dismisses; focus never stays on a gone toast
   4 a Timeline move (Alt+ArrowDown) says 'moved to Mon YYYY. The plan buys on this date.'
   5 the asset page buy note of a pinned asset says 'You set this date; the plan buys on it', never '0 = buy as soon as the money is there'
   6 Finances: section 'Right now' with a line naming what is owned today and what the plan buys this month
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/rv7/rv7.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
const seed = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; };
/* the first planned asset, price doubled, pinned to this month: bought on the date, short of cash (engine numbers) */
const pinnedS = () => { const S = seed(), h = S.houses.find((x) => x.status !== 'owned'); h.price *= 3 /* int8: was x2; VA1 took the work budget out of the cash to close, x2 is no longer short */; h.buyIn = 0; h.buyFix = true; return { S: E.normalize(S), id: h.id }; };
const BAN = '[data-testid=undo-banner]';
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const open = async (S, opts, hash) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, opts || {})), page = await ctx.newPage();
    page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#' + (hash || '')); await page.waitForSelector('#app *');
    return { ctx, page };
  };
  const BOOT = require(path.join(V4, '../grader/boot.js'));
  const store = (page) => BOOT.stored(page);
  const expand = async (page) => { for (let i = 0; i < 12; i++) { const b = await page.$('#app [data-testid=cat-header-house][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); } };
  const removeOne = async (page) => {
    await expand(page); await page.waitForSelector('[data-testid=ledger-row]');
    const id = await page.evaluate(() => document.querySelector('[data-testid=ledger-row]').dataset.row);
    await page.click(`[data-row="${id}"] [data-testid=row-extra-toggle]`); await page.click(`[data-del="${id}"]`); await page.click(`[data-del-yes="${id}"]`);
    await page.waitForSelector(BAN); return id;
  };
  const count = (page, sel) => page.locator(sel || BAN).count();
  try {
    /* E-RV7-1 / E-RV7-5 / E-RV7-6: the pinned first purchase */
    {
      const { S, id } = pinnedS(), pl = E.plan(S), tr = pl.trust[id];
      ok(tr.fixed && tr.short > 1 && !tr.pooled, 'setup: pinned first purchase short of cash (short ' + Math.round(tr.short) + ', saved ' + Math.round(tr.savings) + ')');
      const { ctx, page } = await open(S); await expand(page);
      const math = await page.locator(`[data-row="${id}"] [data-testid=plan-math]`).innerText(), sh = await page.locator(`[data-row="${id}"] [data-testid=plan-short]`).innerText().catch(() => '');
      const usedW = Math.min(tr.need, tr.cashAt), beyondW = Math.max(0, tr.need - tr.cashAt); /* E-RV7-10: at most the cash on that date */
      ok(math === 'uses ' + money(usedW) + ' saved cash' && usedW <= S.p.cash + 1, 'E-RV7-1/10 row cash = the saved cash used, never more than you have: "' + math + '" vs ' + money(usedW));
      ok(sh === (beyondW > 0.5 ? 'Bought on your date, ' + money(beyondW) + ' short' : 'Bought on your date, dips ' + money(tr.short) + ' into your cushion'), 'E-RV7-1/10 row says it is bought on your date and what it is short or dips into: "' + sh + '"');
      const fa = E.feasible(S, pl).assets[id];
      ok(!!fa.dateWarn && fa.dateWarn.text.startsWith(beyondW > 0.5 ? 'Bought on your date, but you are ' + money(beyondW) + ' short' : 'Bought on your date, but it dips ' + money(tr.short) + ' into your cushion'), 'E-RV7-12 the engine warning names the same split as the row: ' + (fa.dateWarn && fa.dateWarn.text)); /* was /short/.test(text) */
      /* asset page */
      await page.evaluate((h) => { location.hash = h; }, '#house-' + id); await page.waitForSelector('[data-testid=buyin-note]', { state: 'attached' });
      const note = ((await page.locator('[data-testid=buyin-note]').textContent()) || '').trim();
      ok(/^You set this date; the plan buys on it/.test(note) && !/0 = buy as soon as the money is there/.test(note) && !/ready today/.test(note), 'E-RV7-5 pinned buy note: "' + note + '"');
      /* Finances */
      await page.evaluate(() => { location.hash = '#finances'; }); await page.waitForSelector('[data-testid=fin-now-head]', { timeout: 8000 }).catch(() => null);
      const hd = await page.locator('[data-testid=fin-now-head]').textContent().catch(() => ''), sub = await page.locator('[data-testid=fin-now-sub]').innerText().catch(() => ''), addr = S.houses.find((h) => h.id === id).addr;
      ok(hd.trim() === 'Right now', 'E-RV7-6 heading is "Right now": "' + hd + '"');
      ok(/Bought this month in the plan, so also in this table: /.test(sub) && sub.split('Bought this month')[1].includes(addr) && !sub.split('Bought this month')[0].includes(addr), 'E-RV7-6 the line names the month-0 planned buy apart from what is owned: "' + sub + '"');
      await ctx.close();
    }
    /* E-RV7-10: price x6 (need about $73,300, cash $45,000): the row never claims more saved cash than you have */
    {
      const S = seed(), h = S.houses.find((x) => x.status !== 'owned'); h.price *= 6; h.buyIn = 0; h.buyFix = true; const SN = E.normalize(S), id = h.id, tr = E.plan(SN).trust[id];
      const { ctx, page } = await open(SN); await expand(page);
      const math = await page.locator(`[data-row="${id}"] [data-testid=plan-math]`).innerText(), sh = await page.locator(`[data-row="${id}"] [data-testid=plan-short]`).innerText().catch(() => '');
      ok(tr.need > SN.p.cash && math === 'uses ' + money(Math.min(tr.need, tr.cashAt)) + ' saved cash' && Math.min(tr.need, tr.cashAt) <= SN.p.cash + 1, 'E-RV7-10 x6 row uses at most the cash you have: "' + math + '" (cash ' + money(SN.p.cash) + ', need ' + money(tr.need) + ')');
      ok(sh === 'Bought on your date, ' + money(tr.need - tr.cashAt) + ' short', 'E-RV7-10 x6 row names the shortfall beyond your cash: "' + sh + '"');
      await ctx.close();
    }
    /* E-RV7-12: x6 and x3 (was x2 before VA1): every page shows the same split of a pinned shortfall: beyond = need - cashAt (short beyond all your cash), cushion = short - beyond (from your cushion); never more from savings than cashAt */
    for (const k of [6, 3]) {
      const S = seed(), h = S.houses.find((x) => x.status !== 'owned'); h.price *= k; h.buyIn = 0; h.buyFix = true; const SN = E.normalize(S), id = h.id, pl = E.plan(SN), tr = pl.trust[id];
      const beyond = Math.max(0, tr.need - tr.cashAt), cushion = tr.short - beyond, T = 'E-RV7-12 x' + k + ' ';
      ok(typeof tr.cashAt === 'number' && tr.short > 0.5 && (k === 6 ? beyond > 0.5 && cushion > 0.5 : beyond === 0), T + 'setup need ' + Math.round(tr.need) + ' cashAt ' + Math.round(tr.cashAt) + ' short ' + Math.round(tr.short));
      const rowW = beyond > 0.5 ? 'Bought on your date, ' + money(beyond) + ' short' : 'Bought on your date, dips ' + money(tr.short) + ' into your cushion';
      const noteW = beyond > 0.5 ? 'The cash to close is ' + money(beyond) + ' short on that date: all ' + money(tr.cashAt) + ' of your cash goes in, ' + money(cushion) + ' of it from your cushion.' : 'The cash to close dips ' + money(tr.short) + ' into your cushion on that date.';
      const warnW = beyond > 0.5 ? 'Bought on your date, but you are ' + money(beyond) + ' short (cash to close' : 'Bought on your date, but it dips ' + money(tr.short) + ' into your cushion (cash to close';
      const fundW = beyond > 0.5 ? 'all ' + money(tr.cashAt) + ' of your cash goes in (' + money(cushion) + ' of it from your cushion) and ' + money(beyond) + ' is not covered' : money(tr.short) + ' comes out of your cushion';
      const { ctx, page } = await open(SN); await expand(page);
      const sh = await page.locator(`[data-row="${id}"] [data-testid=plan-short]`).innerText().catch(() => '');
      ok(sh === rowW, T + 'row: "' + sh + '" want "' + rowW + '"');
      await page.evaluate((x) => { location.hash = x; }, '#house-' + id); await page.waitForSelector('[data-testid=buyin-note]', { state: 'attached' });
      const note = ((await page.locator('[data-testid=buyin-note]').textContent()) || '').replace(/\s+/g, ' ');
      ok(note.includes(noteW), T + 'asset note: "' + note + '" want "' + noteW + '"');
      const dw = ((await page.locator('[data-testid=date-warn]').first().textContent().catch(() => '')) || '').trim(), sw = ((await page.locator('[data-testid=sc-date-warn]').first().textContent().catch(() => '')) || '').trim();
      ok(dw.startsWith('⚠ ' + warnW) && sw.startsWith('⚠ ' + warnW), T + 'date warnings: "' + dw + '" | "' + sw + '" want "' + warnW + '"');
      if ((await page.locator('[data-testid=sc-funding]').count()) === 0) await page.click('[data-testid=scorecard-details]').catch(() => null);
      const fu = ((await page.locator('[data-testid=sc-funding]').textContent().catch(() => '')) || '').replace(/\s+/g, ' ');
      ok(fu.includes(fundW), T + 'Can I buy funding: "' + fu.slice(-260) + '" want "' + fundW + '"');
      await page.evaluate(() => { location.hash = '#finances'; }); await page.waitForSelector('[data-testid=fin-date-warn]', { timeout: 8000 }).catch(() => null);
      const fw = (await page.locator('[data-testid=fin-date-warn]').allTextContents()).map((x) => x.trim()).filter((x) => x.includes(h.addr));
      ok(fw.length === 1 && fw[0].includes(warnW), T + 'Finances warning: ' + JSON.stringify(fw));
      const all = [sh, note, dw, sw, fu].concat(fw).join(' | ');
      ok(k !== 6 || !all.includes(money(tr.short)), T + 'no page claims the ' + money(tr.short) + ' (more than your cash) comes from savings: ' + all.slice(0, 400));
      ok(!/you are \$[\d,]+ short/.test(all) || beyond > 0.5, T + 'no "you are $X short" when your cash covers the need');
      await ctx.close();
    }
    /* E-RV7-13: the Finances loans note names only the sources that pay the loans (engine series toLoans / toLoansJob over the note's first year) */
    for (const jobs of [true, false]) {
      const S = seed(); if (!jobs) { S.p.jobs = []; S.p.cash = 400000; } S.p.living = 300; const SN = E.normalize(S), f = E.finance(SN, E.planR(SN)), R = f.series, t1 = R.toLoans.findIndex((v) => v > 0.5);
      if (t1 < 0) { ok(false, 'E-RV7-13 setup jobs=' + jobs + ': no extra loan payments'); continue; }
      const { ctx, page } = await open(SN, null, 'finances'); await page.waitForSelector('[data-testid=fin-loans-note]', { timeout: 8000 }).catch(() => null);
      const n = ((await page.locator('[data-testid=fin-loans-note]').textContent().catch(() => '')) || '').trim(), m1 = +(await page.locator('[data-testid=fin-loans-note]').getAttribute('data-m').catch(() => -1));
      const end = Math.min(R.toLoans.length - 1, f.kpis.planEnd.month, m1 + 11); let jb = 0, rt = 0; for (let t = m1; t <= end; t++) { jb += (R.toLoansJob || [])[t] || 0; rt += R.toLoans[t] - ((R.toLoansJob || [])[t] || 0); }
      const want = jb > 0.5 && rt > 0.5 ? '(your job money and the rental profit)' : jb > 0.5 ? '(your job money)' : '(the rental profit)';
      ok(n.includes('the money left over each month ' + want), 'E-RV7-13 jobs=' + jobs + ' loans note names ' + want + ' (job ' + Math.round(jb) + ', rental ' + Math.round(rt) + '): "' + n.slice(0, 160) + '"');
      await ctx.close();
    }
    /* E-RV7-6: nothing bought this month: the line says only what is owned */
    {
      const S = seed(), pl = E.plan(S), n0 = S.houses.filter((h) => h.status !== 'owned' && pl.purchase[h.id] <= 0).length;
      const { ctx, page } = await open(S, null, 'finances'); await page.waitForSelector('[data-testid=fin-now-sub]', { timeout: 8000 }).catch(() => null);
      const sub = await page.locator('[data-testid=fin-now-sub]').innerText().catch(() => '');
      ok(/^(Owned today: |Nothing is owned today)/.test(sub) && (n0 === 0 ? !/Bought this month/.test(sub) : /Bought this month/.test(sub)), 'E-RV7-6 default plan line: "' + sub + '" (month-0 buys ' + n0 + ')');
      await ctx.close();
    }
    /* E-RV7-4: Timeline keyboard move */
    {
      const S = seed(), { ctx, page } = await open(S, null, 'timeline');
      const id = S.houses.filter((h) => h.status !== 'owned')[3].id;
      await page.waitForSelector(`[data-tl-drag][data-tl-sel="${id}"]`).catch(() => null);
      const b = await page.$(`[data-tl-drag][data-tl-sel="${id}"]`);
      if (!b) ok(false, 'E-RV7-4 timeline box for ' + id + ' not found');
      else {
        await b.focus(); await page.keyboard.press('Alt+ArrowDown'); await page.waitForSelector('[data-testid=tl-toast]');
        const t = await page.locator('[data-testid=tl-toast]').innerText(), st = (await store(page)).houses.find((h) => h.id === id);
        const mo = await page.evaluate((m) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getFullYear(); }, st.buyIn);
        ok(/ moved to [A-Z][a-z]{2} \d{4}\. The plan buys on this date\.$/.test(t) && !/not before/.test(t) && st.buyFix === true, 'E-RV7-4 move message: "' + t + '" (stored buyIn ' + st.buyIn + ', buyFix ' + st.buyFix + ', about ' + mo + ')');
        /* the mouse on the toast holds it past 3 s; leaving gives a fresh short delay */
        await page.hover('[data-testid=tl-toast]'); await page.mouse.move(195, 430); await page.hover('[data-testid=tl-toast]'); await page.waitForTimeout(4200);
        ok((await count(page, '[data-testid=tl-toast]')) === 1, 'E-RV7-2 the timeline note stays while the mouse is on it (4.2 s)');
        await page.mouse.move(5, 120); await page.waitForTimeout(2300);
        ok((await count(page, '[data-testid=tl-toast]:not(.toast-out)')) === 0, 'E-RV7-2 it goes about 1.5 s after the mouse leaves');
      }
      await ctx.close();
    }
    /* E-RV7-2: the Undo toast under keyboard focus, the mouse, and Escape */
    {
      const { ctx, page } = await open(seed(), { hasTouch: true });
      await removeOne(page); await page.focus(BAN + ' [data-undo]'); await page.waitForTimeout(4500);
      ok((await count(page)) === 1, 'E-RV7-2 the Undo toast stays while its Undo button has keyboard focus (4.5 s)');
      await page.keyboard.press('Tab'); await page.waitForTimeout(300);
      const inT = await page.evaluate(() => !!document.activeElement.closest('.toast'));
      ok(inT && (await count(page)) === 1, 'E-RV7-2 Tab to its X keeps focus inside and the toast stays');
      await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(500);
      ok((await count(page)) === 1, 'E-RV7-2 after focus leaves it is still there 0.5 s later (fresh short delay)');
      await page.waitForTimeout(1800);
      ok((await count(page)) === 0, 'E-RV7-2 and gone about 1.5 s after focus left');
      /* Escape with focus inside: the toast goes and focus is not left on the page body or a gone node */
      await removeOne(page); await page.focus(BAN + ' [data-undo]'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      const f = await page.evaluate(() => { const a = document.activeElement; return { tag: a ? a.tagName : '', id: a ? a.id : '', conn: a ? a.isConnected : false }; });
      ok((await count(page)) === 0, 'E-RV7-2 Escape dismisses the Undo toast');
      ok(f.conn && f.tag !== 'BODY', 'E-RV7-2 focus moves to a sensible place after the toast leaves: ' + JSON.stringify(f));
      /* E-RV7-11: when the page itself takes focus it draws no focus ring, and the tabindex it needed is gone once focus leaves */
      const fr = await page.evaluate(() => { const a = document.activeElement, app = document.getElementById('app'); return { onApp: a === app, outline: a === app ? getComputedStyle(app).outlineStyle : '' }; });
      ok(!fr.onApp || fr.outline === 'none', 'E-RV7-11 the page draws no focus ring when it takes focus after a toast: ' + JSON.stringify(fr));
      if (fr.onApp) { await page.keyboard.press('Tab'); await page.waitForTimeout(100); ok(!(await page.evaluate(() => document.getElementById('app').hasAttribute('tabindex'))), 'E-RV7-11 #app loses its tabindex after focus leaves'); }
      /* E-RV7-11: Escape with an open chart readout (focus not in the toast) closes the readout only; the toast stays */
      {
        await removeOne(page); await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
        const hasChart = await page.locator('svg.nw').first().count();
        if (hasChart) {
          await page.evaluate(() => document.querySelector('svg.nw').scrollIntoView({ block: 'center' }));
          const bb = await page.locator('svg.nw').first().boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(80);
          const tipOpen = await page.evaluate(() => { const t = document.getElementById('nwtip'); return !!t && !t.hidden; });
          await page.keyboard.press('Escape'); await page.waitForTimeout(300);
          const tipAfter = await page.evaluate(() => { const t = document.getElementById('nwtip'); return !!t && !t.hidden; });
          ok(!tipOpen || (!tipAfter && (await count(page)) === 1), 'E-RV7-11 Escape closes the chart readout only, the toast stays (readout open ' + tipOpen + ', after ' + tipAfter + ', toasts ' + (await count(page)) + ')');
        }
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
        ok((await count(page)) === 0, 'E-RV7-11 a second Escape then dismisses the toast');
      }
      /* Undo by keyboard (Enter): focus is not dropped on the page body */
      const n0 = (await store(page)).houses.length; await removeOne(page); await page.focus(BAN + ' [data-undo]'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
      const g = await page.evaluate(() => { const a = document.activeElement; return { tag: a ? a.tagName : '', conn: a ? a.isConnected : false }; });
      ok((await store(page)).houses.length === n0 && (await count(page)) === 0, 'Undo by keyboard still works');
      ok(g.conn && g.tag !== 'BODY', 'E-RV7-2 after Undo the focus is on a sensible place: ' + JSON.stringify(g));
      /* the mouse over the toast holds it */
      await removeOne(page); await page.hover(BAN + ' .tmsg'); await page.waitForTimeout(4000);
      ok((await count(page)) === 1, 'E-RV7-2 the Undo toast stays while the mouse is on it (4 s)');
      await page.mouse.move(5, 120); await page.waitForTimeout(2300);
      ok((await count(page)) === 0, 'E-RV7-2 and goes after the mouse leaves');
      /* no focus, no mouse: the 3 s default stands */
      await removeOne(page); const t0 = Date.now(); await page.waitForSelector(BAN, { state: 'detached', timeout: 6000 }).catch(() => null); const at = Date.now() - t0;
      ok(at >= 2700 && at <= 3900, 'E-RV7-2 untouched, it still leaves at about 3 s (' + at + ' ms)');
      await ctx.close();
    }
  } catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
  await browser.close(); srv.close();
  console.log(`rv7 e2e: ${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
