/* DATE1 e2e (Austin 12-16): "On every asset there should be a way to change the date the asset it bought."
   For every asset kind and state of the audit (prototype/agents/plans/date1.md): find the date control, change the date, reload, check the
   new date and its effect on the plan (independent oracle: months counted here from the picked month/year, compared with E.plan run in node
   on the stored portfolio), at 320/390/820 px, light and dark, no sideways scroll, new buttons >= 44 px tall.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/date1/date1.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW = new Date(), TY = NOW.getFullYear(), TM = NOW.getMonth();
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const TODAY = iso(NOW);
/* independent month oracle: whole months from y-m-d to today, by plain date stepping */
const oracleMonths = (s) => { const [y, m, d] = s.split('-').map(Number); let n = 0; for (;;) { const t = new Date(y, m - 1 + n + 1, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(d, last)); if (iso(t) > TODAY) return n; n++; } };
/* the portfolio: every kind (home, multi-family home, commercial, business) planned and owned, one planned home sold later in the plan */
const seed = () => {
  const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
  const hs = S.houses, byType = (t, k) => hs.filter((h) => h.type === t)[k];
  const own = [byType('house', 0), byType('commercial', 0), byType('business', 0)];
  own.forEach((h) => { h.status = 'owned'; h.paid = 0; h.boughtOn = null; });
  byType('house', 2).kind = 'multi';
  const sold = byType('house', 4); sold.exit = 'sell'; sold.exitMonth = 200;
  return S;
};
const S0 = seed();
const ids = (() => { const hs = S0.houses, by = (t, k) => hs.filter((h) => h.type === t)[k].id; return {
  planned: { home: by('house', 3), multi: by('house', 2), commercial: by('commercial', 2), business: by('business', 2), 'home sold later': by('house', 4) },
  owned: { home: by('house', 0), commercial: by('commercial', 0), business: by('business', 0) } }; })();
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const views = (process.env.DATE1_VIEWS || '320,390,820').split(',').map(Number);
  /* ---- K5 / K13 / K46 regression (int6 full run 20261216T104323-29831): the closed Buy date panel on an asset page must not lay out its
     calendar over the text below it, and must not reach the screen edge in a split view. Same method as design-grade K5 (Range client rects of every text node) and K46 (min left / max right). ---- */
  if (process.env.DATE1_ONLY !== 'review') {
    const mf = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; S.houses.push(E.newAsset('house', 'mfSbl', Object.assign({ id: 'mfx', addr: 'Fifty Unit Building', status: 'planned', fresh: false, kind: 'multi', units: 50 }, E.mfDefaults(50, false))), E.newAsset('house', 'mfBlanket', Object.assign({ id: 'mfy', addr: 'Pack Of Five', status: 'planned', fresh: false, kind: 'multi', units: 5, pack: true }, E.mfDefaults(5, true)))); return S; };
    const overlaps = () => { const rects = []; const wk = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT); let n; while ((n = wk.nextNode())) { if (!n.textContent.trim() || !n.parentElement || n.parentElement.closest('svg,.chint')) continue; const cs = getComputedStyle(n.parentElement); if (cs.visibility === 'hidden' || cs.display === 'none') continue; let clip = null; for (let e = n.parentElement; e && e.id !== 'app'; e = e.parentElement) { if (getComputedStyle(e).overflowY !== 'visible') { clip = e.getBoundingClientRect(); break; } } const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 4 && (!clip || q.bottom <= clip.bottom + 1)) rects.push({ l: q.left, t: q.top, r: q.right, b: q.bottom, s: n.textContent.trim().slice(0, 18), p: n.parentElement }); }
      const bad = []; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.p === b.p) continue; const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > 2 && oy > 3) bad.push(a.s + ' x ' + b.s); } return bad.slice(0, 4); };
    const edges = () => { let l = 1e9, r = -1e9; document.querySelectorAll('[data-testid=bd-mark], [data-testid=tl-when], [data-testid=tl-when] *').forEach((e) => /* the panel only: a pre-existing 'Not yet' tag (asset-buy-no) sits 11 px from the right edge on int5 too */ { const cs = getComputedStyle(e); if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return; const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1) return; l = Math.min(l, q.left); r = Math.max(r, q.right); }); return { l, r: innerWidth - r }; };
    for (const [w, hgt] of [[320, 844], [390, 844], [430, 844], [320, 1024]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt } }), page = await ctx.newPage();
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, mf());
      for (const id of ['mfx', 'mfy']) {
        await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#house-' + id); await page.waitForSelector('#app *');
        for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
        ok(await page.locator('[data-testid=tl-when]').count() === 1, w + 'x' + hgt + ' ' + id + ': the Buy date panel is on the page');
        const bad = await page.evaluate(overlaps);
        ok(!bad.length, w + 'x' + hgt + ' ' + id + ': closed Buy date panel: no two lines of text overlap (K5) ' + bad.join(' | '));
        const g = await page.evaluate(edges);
        ok(g.l >= 18.5 && g.r >= 18.5, w + 'x' + hgt + ' ' + id + ': the Buy date panel touches no screen edge (K46): ' + Math.round(g.l) + '/' + Math.round(g.r));
      }
      await ctx.close();
    }
  }
  /* ---- Review fixes E-DATE1-3 .. E-DATE1-8 (independent reviewer of DATE1, 12-16). Each check failed on f063976. ---- */
  {
    const t = 'review: ';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const H = async (id) => (await st()).houses.find((h) => h.id === id);
    const go = async (q, hash) => { await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + q + hash); await page.waitForSelector('#app *'); await sleep(150); };
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    /* E-DATE1-3: years owned follows Bought on as the days pass (mocked clock moved forward two months) */
    const car = E.vehClean({ id: 'car1', type: 'car', name: 'Family car', price: 30000, owned: 4.5, boughtOn: '2022-06-01' });
    await page.evaluate(([s, v]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-vehicles', JSON.stringify({ v: 1, on: true, items: [v] })); }, [S0, car]);
    const openVeh = async () => { await page.waitForSelector('[data-testid=cat-vehicles]'); if ((await page.locator('[data-testid=cat-header-vehicles]').getAttribute('aria-expanded')) === 'false') await page.locator('[data-testid=cat-header-vehicles]').click(); await page.locator('[data-testid=veh-toggle]').first().click(); await sleep(150); };
    await go('&today=2027-02-16', '#'); await openVeh();
    const say = (await page.locator('[data-testid=veh-bought-say]').innerText().catch(() => '')) || '';
    ok(!/typed/.test(say) && /4\.67/.test(say), t + 'vehicle bought 2022-06-01, today 2027-02-16: years owned is counted from the date (4.67), not the frozen 4.5 (' + say + ')');
    ok((await page.locator('[data-p="v.car1.owned"]').inputValue().catch(() => '')) === '4.67', t + 'vehicle: the Years you have owned it box shows 4.67');
    const worth = +((await page.locator('[data-testid=veh-sum] .bkr').first().innerText().catch(() => '')).replace(/[^0-9]/g, '')), want = E.vehCalc(Object.assign({}, car, { owned: Math.round((56 / 12) * 100) / 100 }), 0).value; /* whole months / 12, 2 decimals (the box's number) */
    ok(Math.abs(worth - want) < 2, t + 'vehicle: worth today uses 4.67 years owned (' + worth + ' vs engine ' + Math.round(want) + ')');
    await page.locator('[data-p="v.car1.owned"]').fill('2'); await page.locator('[data-p="v.car1.owned"]').press('Enter'); await sleep(200);
    const v2 = JSON.parse(await page.evaluate(() => localStorage.getItem('rep-v4-vehicles'))).items[0];
    ok(v2.owned === 2 && v2.boughtOn === null, t + 'vehicle: typing Years you have owned it clears the date, the typed number is kept (owned ' + v2.owned + ', boughtOn ' + v2.boughtOn + ')');
    /* E-DATE1-4/6/7: the current month on the Buy date panel is the user's date; focus stays on the box; 1st not 1th */
    const pid = ids.planned.home, sel = (x) => '[data-testid=tl-when][data-bd-id="' + pid + '"] [data-testid=' + x + ']';
    await go('', '#house-' + pid);
    await page.locator('[data-testid=tl-when][data-bd-id="' + pid + '"] summary').click(); await sleep(80);
    await page.locator(sel('tl-yearsel')).selectOption(String(TY + 1)); await sleep(150);
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'tl-yr', t + 'after a Year change the focus stays on the Year box (E-DATE1-7)');
    await page.locator(sel('tl-yearsel')).selectOption(String(TY)); await sleep(150);
    await page.locator(sel('tl-month')).selectOption(String(TM)); await sleep(150);
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'tl-mo', t + 'after a Month change the focus stays on the Month box (E-DATE1-7)');
    let h = await H(pid);
    ok(h.buyIn === 0 && h.buyFix === true, t + 'picking this month (' + MON[TM] + ' ' + TY + ') is stored as the user\'s date (buyIn ' + h.buyIn + ', buyFix ' + h.buyFix + ')');
    ok(/set by you/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + 'picking this month: the panel says set by you, not picked by the app');
    await page.locator(sel('tl-part-late')).click(); await sleep(150);
    h = await H(pid);
    const sum1 = await page.locator('[data-testid=tl-when][data-bd-id="' + pid + '"] summary').innerText();
    ok(h.buyIn === 0 && h.buyPart === 'late' && sum1.indexOf(MON[TM] + ' ' + TY) >= 0, t + 'the next pick (Late) stays in ' + MON[TM] + ' ' + TY + ' (' + sum1 + ', buyIn ' + h.buyIn + ')');
    await page.locator(sel('tl-day-1')).click(); await sleep(150);
    const ub = await page.locator('[data-testid=undo-banner]').innerText().catch(() => '');
    ok(/1st to 10th/.test(ub) && !/\b1th\b/.test(ub), t + 'the message says 1st to 10th, never 1th (E-DATE1-8): ' + ub.slice(0, 120));
    await go('', '#house-' + pid);
    ok((await H(pid)).buyFix === true && /set by you/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + 'this month as the user\'s date survives a reload');
    await page.locator('[data-testid=tl-when][data-bd-id="' + pid + '"] summary').click(); await sleep(80);
    await page.locator(sel('bd-auto')).click(); await sleep(150);
    h = await H(pid);
    ok(h.buyIn === 0 && !('buyFix' in h) && /picked by the app/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + 'Let the app pick clears it (automatic again)');
    /* E-DATE1-6: a planned asset the plan cannot buy at all shows 'not within the plan', not this month */
    const S2 = JSON.parse(JSON.stringify(S0)), last = S2.houses.filter((x) => x.status === 'planned').slice(-1)[0];
    last.price = 9e11; last.buyIn = 0;
    ok(!isFinite(E.plan(E.normalize(JSON.parse(JSON.stringify(S2)))).purchase[last.id]), t + 'oracle: the plan cannot buy the 900-billion asset');
    await page.evaluate((s) => localStorage.setItem('rep-v4', JSON.stringify(s)), S2);
    await go('', '#house-' + last.id);
    const sum2 = await page.locator('[data-testid=tl-when][data-bd-id="' + last.id + '"] summary').innerText().catch(() => '');
    ok(/not within the plan/i.test(sum2) && !/\b(19|20)\d\d\b/.test(sum2), t + 'an asset the plan cannot buy says not within the plan, not a date (' + sum2 + ')');
    /* E-DATE1-10 ('Always buy on my date'): an early user date is the buy month; the warning is on the asset page, Can I buy this?, Timeline and Finances */
    {
      await page.evaluate((s) => localStorage.setItem('rep-v4', JSON.stringify(s)), S0);
      const bid = ids.planned.business, bsel = (x) => '[data-testid=tl-when][data-bd-id="' + bid + '"] [data-testid=' + x + ']';
      const auto = E.plan(E.normalize(JSON.parse(JSON.stringify(S0)))).purchase[bid];
      await go('', '#house-' + bid);
      await page.locator('[data-testid=tl-when][data-bd-id="' + bid + '"] summary').click(); await sleep(80);
      await page.locator(bsel('tl-yearsel')).selectOption(String(TY + Math.floor((TM + 1) / 12))); await sleep(150);
      await page.locator(bsel('tl-month')).selectOption(String((TM + 1) % 12)); await sleep(200);
      const hb = await H(bid), pb = E.plan(await st());
      ok(auto > 1 && hb.buyIn === 1 && hb.buyFix === true && pb.purchase[bid] === 1, t + 'an early date (auto month ' + auto + ') is the buy month: plan ' + pb.purchase[bid]);
      const sh = pb.trust[bid].short, want = E.shortSplit(pb.trust[bid]).beyond > 0.5 ? /^⚠ Bought on your date, but you are \$[\d,.]+[KM]? short \(cash to close/ : /^⚠ Bought on your date, but it dips \$[\d,.]+[KM]? into your cushion \(cash to close/; /* E-RV7-12: the one shortfall split */
      ok(sh > 0 && want.test(await page.locator('[data-testid=date-warn]').innerText().catch(() => '')), t + 'asset page: Bought on your date, but you are $X short (short ' + Math.round(sh) + ')');
      ok(/The plan buys on this date/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + 'asset page: Buy date set by you. The plan buys on this date.');
      ok(want.test(await page.locator('[data-testid=sc-date-warn]').innerText().catch(() => '')), t + 'Can I buy this? shows the same warning');
      await go('', '#finances');
      const fw = await page.locator('[data-testid=fin-date-warn]').allInnerTexts().catch(() => []);
      ok(fw.length === 1 && /Bought on your date, but (you are \$|it dips \$)/.test(fw[0]), t + 'Finances shows the warning (' + (fw[0] || 'none') + ')');
      await go('', '#timeline'); await page.waitForSelector('[data-testid=tl-box]');
      if (await page.locator('[data-testid=tl-seg-details]').count()) await page.click('[data-testid=tl-seg-details]');
      await page.evaluate((id) => { const b = document.querySelector('[data-testid=tl-box][data-tl-sel="' + id + '"]'); if (b) b.click(); }, bid); await sleep(200);
      ok(want.test(await page.locator('[data-testid=tl-pane] [data-testid=date-warn]').innerText().catch(() => '')), t + 'Timeline pane shows the warning');
    }
    /* E-DATE1-5: the restore question names everything the backup replaces */
    await page.evaluate((s) => localStorage.setItem('rep-v4', JSON.stringify(s)), S0);
    await go('', '#assumptions');
    for (let i = 0; i < 30; i++) { const b = await page.$('#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
    const bk = Object.assign({}, S0, { vehicles: [car], exOv: { v: 1, ov: {} } });
    await page.fill('#bkin', JSON.stringify(bk)); await page.click('[data-restore-text]'); await sleep(150);
    const q = await page.evaluate(() => { const b = document.querySelector('[data-import-yes]'); let e = b; for (let i = 0; i < 4 && e && !/Replace/.test(e.innerText); i++) e = e.parentElement; return e ? e.innerText : ''; });
    ok(/vehicles/.test(q) && /example edits/.test(q) && /accounts and money records already on this device are kept/.test(q), t + 'restore asks to replace the vehicles and example edits too, and keeps accounts and money records (' + q.replace(/\s+/g, ' ').slice(0, 200) + ')');
    const bk2 = Object.assign({}, S0); await page.click('[data-ask-cancel]').catch(() => {}); await sleep(80);
    await page.fill('#bkin', JSON.stringify(bk2)); await page.click('[data-restore-text]'); await sleep(150);
    const q2 = await page.evaluate(() => { const b = document.querySelector('[data-import-yes]'); let e = b; for (let i = 0; i < 4 && e && !/Replace/.test(e.innerText); i++) e = e.parentElement; return e ? e.innerText : ''; });
    ok(!/vehicles/.test(q2) && !/example edits/.test(q2), t + 'an old backup without vehicles or example edits does not say it replaces them (they stay on this device)');
    ok(errs.length === 0, t + 'no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  if (process.env.DATE1_ONLY === 'review') { await browser.close(); srv.close(); console.log((fails ? 'DATE1 e2e FAIL ' : 'DATE1 e2e OK ') + passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0); }
  for (const w of views) for (const scheme of ['light', 'dark']) {
    const t = w + ' ' + scheme + ': ';
    const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, colorScheme: scheme }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([s, v]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-vehicles', JSON.stringify({ v: 1, on: true, items: [v] })); }, [S0, E.vehClean({ id: 'car1', type: 'car', name: 'Family car', price: 30000, owned: 0 })]);
    const load = async (hash) => { await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + (hash || '')); await page.waitForSelector('#app *'); await page.evaluate((th) => document.documentElement.setAttribute('data-theme', th), scheme); await sleep(150); };
    const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const H = async (id) => (await st()).houses.find((h) => h.id === id);
    const layout = async (label, sel) => {
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), t + label + ': no sideways scroll');
      const small = await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44 - 0.5).length, sel);
      ok(small === 0, t + label + ': every new button / date box is at least 44 px tall (' + small + ' smaller)');
    };
    /* ---- planned: the Buy date panel on the asset page ---- */
    for (const [kind, id] of Object.entries(ids.planned)) {
      const L = 'planned ' + kind;
      await load('#house-' + id);
      const panel = page.locator('[data-testid=tl-when][data-bd-id="' + id + '"]');
      ok(await panel.count() === 1, t + L + ': the asset page has the Buy date panel');
      if (!(await panel.count())) continue;
      await panel.locator('summary').click(); await sleep(80);
      ok(/picked by the app/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + L + ': marked as picked by the app before any change');
      const auto = E.plan(await st()).purchase[id];
      /* a date 9 months after the plan's own month: the money is there, so the plan buys it exactly then */
      const tgt = auto + 9, y = TY + Math.floor((TM + tgt) / 12), m = (TM + tgt) % 12;
      await panel.locator('[data-testid=tl-yearsel]').selectOption(String(y)); await sleep(120);
      await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] [data-testid=tl-month]').selectOption(String(m)); await sleep(120);
      await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] [data-testid=tl-day-15]').click(); await sleep(120);
      let h = await H(id);
      const want = (y - TY) * 12 + (m - TM);
      ok(h.buyIn === want && h.buyPart === 'mid', t + L + ': picked ' + MON[m] + ' ' + y + ' day 15 -> buyIn ' + h.buyIn + ' (oracle ' + want + '), part ' + h.buyPart);
      ok(await page.locator('[data-testid=undo-banner]').count() === 1, t + L + ': the pick can be undone');
      await load('#house-' + id);
      h = await H(id);
      const pl = E.plan(await st());
      ok(h.buyIn === want && h.buyPart === 'mid', t + L + ': the date survives a reload');
      ok(pl.purchase[id] === want, t + L + ': the plan buys it in the picked month (plan ' + pl.purchase[id] + ', picked ' + want + ')');
      const sum = await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] summary').innerText();
      ok(sum.indexOf(MON[m] + ' ' + y) >= 0 && /set by you/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + L + ': marked as your date, ' + MON[m] + ' ' + y + ' (' + sum + ')');
      await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] summary').click(); await sleep(80);
      await layout(L, '[data-testid=bd-auto], [data-testid=tl-when] summary, [data-testid=tl-month], [data-testid=tl-yearsel]');
      /* an early date the money cannot meet: kept, and the page says so */
      if (kind === 'business' && auto > 2) {
        await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] [data-testid=tl-yearsel]').selectOption(String(TY + Math.floor((TM + 1) / 12))); await sleep(100);
        await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] [data-testid=tl-month]').selectOption(String((TM + 1) % 12)); await sleep(120);
        const h1 = await H(id), p1 = E.plan(await st()).purchase[id];
        /* E-DATE1-10 ('Always buy on my date'): was 'kept, and the plan buys when the money is there (p1 > 1)'; now the plan buys ON the user's date and says what is short */
        ok(h1.buyIn === 1 && h1.buyFix === true && p1 === 1, t + L + ': an early date is the buy month (buyIn ' + h1.buyIn + ', plan ' + p1 + ')');
        ok((E.shortSplit(E.plan(await st()).trust[id]).beyond > 0.5 ? /^⚠ Bought on your date, but you are \$[\d,.]+[KM]? short \(cash to close/ : /^⚠ Bought on your date, but it dips \$[\d,.]+[KM]? into your cushion \(cash to close/).test(await page.locator('[data-testid=date-warn]').innerText().catch(() => '')), t + L + ': the page says it is bought on the date and how much is short');
      }
      /* Let the app pick, Undo, then pick again */
      await page.locator('[data-testid=tl-when][data-bd-id="' + id + '"] [data-testid=bd-auto]').click(); await sleep(120);
      h = await H(id);
      ok(h.buyIn === 0 && !('buyPart' in h), t + L + ': Let the app pick -> automatic again');
      ok(E.plan(await st()).purchase[id] === auto, t + L + ': the plan picks its own month again (' + auto + ')');
      await page.locator('[data-testid=undo-banner] [data-undo]').click(); await sleep(150);
      ok((await H(id)).buyIn > 0, t + L + ': Undo brings the user date back');
    }
    /* ---- owned (Real): Bought on ---- */
    for (const [kind, id] of Object.entries(ids.owned)) {
      const L = 'owned ' + kind;
      await load('#house-' + id);
      const inp = page.locator('[data-testid=bought-on-input]');
      ok(await inp.count() === 1, t + L + ': the asset page has Bought on');
      if (!(await inp.count())) continue;
      const d = '2019-03-10';
      await inp.fill(d); await inp.dispatchEvent('change'); await sleep(150);
      ok((await H(id)).boughtOn === d, t + L + ': Bought on saved');
      const say = page.locator('[data-testid=bought-on-say]');
      ok(+(await say.getAttribute('data-months')) === oracleMonths(d), t + L + ': owned months shown = oracle ' + oracleMonths(d));
      ok(/moves no money/.test(await say.innerText()) && (await H(id)).paid === 0, t + L + ': changing the date moves no money (Months already paid still 0)');
      await layout(L, '[data-testid=bought-on-paid], [data-testid=bought-on-input]');
      await page.locator('[data-testid=bought-on-paid]').click(); await sleep(150);
      ok((await H(id)).paid === oracleMonths(d), t + L + ': one tap sets Months already paid to ' + oracleMonths(d));
      await load('#house-' + id);
      ok((await H(id)).boughtOn === d && (await page.locator('[data-testid=bought-on-input]').inputValue()) === d, t + L + ': the date survives a reload');
      await page.evaluate(() => { const i = document.querySelector('[data-testid=bought-on-input]'); i.min = ''; i.value = '1899-05-01'; i.dispatchEvent(new Event('change', { bubbles: true })); }); /* the native picker refuses it; a typed or pasted value can still arrive */ await sleep(150);
      ok((await H(id)).boughtOn === d && (await page.locator('[data-testid=bought-on-bad]').count()) === 1, t + L + ': a date before 1900 is not saved and the page says so');
    }
    /* ---- vehicle: Bought on sets Years you have owned it ---- */
    await load('#');
    await page.waitForSelector('[data-testid=cat-vehicles]');
    if ((await page.locator('[data-testid=cat-header-vehicles]').getAttribute('aria-expanded')) === 'false') await page.locator('[data-testid=cat-header-vehicles]').click();
    await page.locator('[data-testid=veh-toggle]').first().click(); await sleep(150);
    const vin = page.locator('[data-testid=veh-bought-input]');
    ok(await vin.count() === 1, t + 'vehicle: the editor has Bought on');
    if (await vin.count()) {
      const d = '2022-06-01';
      await vin.fill(d); await vin.dispatchEvent('change'); await sleep(150);
      const v = JSON.parse(await page.evaluate(() => localStorage.getItem('rep-v4-vehicles'))).items[0];
      ok(v.boughtOn === d && Math.abs(v.owned - Math.round(oracleMonths(d) / 12 * 100) / 100) < 1e-9, t + 'vehicle: date saved, years owned ' + v.owned + ' (oracle ' + (oracleMonths(d) / 12).toFixed(2) + ')');
      await layout('vehicle', '[data-testid=veh-bought-input]');
      await load('#');
      const v2 = JSON.parse(await page.evaluate(() => localStorage.getItem('rep-v4-vehicles'))).items[0];
      ok(v2.boughtOn === d, t + 'vehicle: the date survives a reload');
    }
    /* ---- Timeline: the same panel, with the mark ---- */
    const pid = ids.planned.home;
    await load('#timeline'); await page.waitForSelector('[data-testid=tl-box]');
    if (w < 900 && (await page.locator('[data-testid=tl-seg-details]').count())) await page.click('[data-testid=tl-seg-details]');
    await page.evaluate((id) => { const b = document.querySelector('[data-testid=tl-box][data-tl-sel="' + id + '"]'); if (b) b.click(); }, pid); await sleep(200);
    const tw = page.locator('[data-testid=tl-when]');
    if (await tw.count()) {
      ok(/set by you/.test(await page.locator('[data-testid=bd-mark]').innerText()), t + 'timeline: the Buy date panel says the date is the user\'s (set on the asset page)');
      await tw.locator('summary').click(); await sleep(80);
      ok(await page.locator('[data-testid=bd-say]').count() === 1, t + 'timeline: the plain sentence is in the panel');
      await layout('timeline', '[data-testid=bd-auto], [data-testid=tl-when] summary');
    } else ok(false, t + 'timeline: Buy date panel found');
    ok(errs.length === 0, t + 'no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log((fails ? 'DATE1 e2e FAIL ' : 'DATE1 e2e OK ') + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
