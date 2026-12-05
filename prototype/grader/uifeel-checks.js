/* Group D (Austin's in-app bug report, part 2: how the app feels): JD1 tooltips stay open until dismissed, JD2 the Saved banner goes away by itself, JD3 the Planned / Real / Saved tabs stay in the layout and the left column is sticky,
   JD4 the scroll position survives a click-away commit and Duplicate, JD5 the built-in example plan says it is an example (and nothing leaves the device), JD6 Merge / Sell explain themselves and give feedback,
   JD7 an invalid pasted JSON keeps its text and shows where it is wrong; a listing can be pasted or dropped straight in, JD8 multi-unit assets use their own labels.
   Plugged in from ux-grade.js (require('./uifeel-checks.js').run(H)); standalone: J_ONLY=JD1,JD2 UX_ONLY=1 node grade.js (via tools/run-grader.sh --slice ux). Never modifies the app. */
const ADDFILL = require('./addfill.js');
exports.run = async function run(H) {
  const { jcheck, Parts, mkCtx, mkPage, base, E, DATA_V, KEY, BOOT, withV, clone } = H;
  const SKEY = 'rep-v4-saved';
  let seq = 0;
  const boot = (pg, S, hash, saved) => BOOT.boot(pg, { base: base(), tag: 'jd' + seq, S: S || null, DATA_V, hash, write: [([k, s, sk, sv]) => { try { localStorage.clear(); if (s) localStorage.setItem(k, JSON.stringify(s)); if (sv) localStorage.setItem(sk, JSON.stringify(sv)); } catch (e) {} }, [KEY, S || null, SKEY, saved || null]] });
  const open = async (pg, o) => { for (let i = 0; i < 40; i++) { const b = await pg.$(o || '#app [data-coll][aria-expanded=false]'); if (!b) break; await b.click(); await pg.waitForTimeout(30); } };
  const has = (pg, q) => pg.evaluate((s) => !!document.querySelector(s), q);
  const vis = (pg, q) => pg.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }, q);
  const sy = (pg) => pg.evaluate(() => Math.round(window.scrollY));
  const withCtx = async (o, fn) => { const c = await mkCtx(Object.assign({ autoExpand: false }, o || {})), pg = await mkPage(c, 'jd'); try { return await fn(pg); } finally { await c.close(); } };

  await jcheck('JD1', 'Tooltips stay open until dismissed: the net-worth chart readout and the (i) popover do not close on mouse-out or on scroll; a tap elsewhere or Escape closes them', 8, 'hover the chart, move the mouse off it, wheel-scroll; open an (i), move the mouse off, scroll', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      await boot(pg, withV(E.seedPlan()), '#'); await pg.click('[data-tab=show]'); await pg.waitForTimeout(150);
      const svg = pg.locator('svg.nw').first(); const n = await svg.count(); P.t(n === 1, 'the Planned page has the net-worth chart', 0.5, String(n));
      if (n) {
        await svg.scrollIntoViewIfNeeded(); const b = await svg.boundingBox(); await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await pg.mouse.move(b.x + b.width / 2 + 6, b.y + b.height / 2); await pg.waitForTimeout(120);
        P.t(await vis(pg, '#nwtip'), 'hovering the chart shows the readout', 1, '');
        await pg.mouse.move(3, 3); await pg.waitForTimeout(200);
        P.t(await vis(pg, '#nwtip'), 'moving the mouse off the chart does not close the readout', 2, '');
        await pg.mouse.wheel(0, 260); await pg.waitForTimeout(250);
        P.t(await vis(pg, '#nwtip'), 'scrolling the page does not close the readout', 1.5, '');
        await pg.keyboard.press('Escape'); await pg.waitForTimeout(120);
        P.t(!(await vis(pg, '#nwtip')), 'Escape closes the readout', 0.5, '');
      }
      await boot(pg, withV(E.seedPlan()), '#'); await open(pg);
      const ib = pg.locator('#app [data-info]:visible').first(); await ib.scrollIntoViewIfNeeded(); await ib.click(); await pg.waitForTimeout(120);
      P.t(await has(pg, '#infopop'), 'tapping an (i) opens its popover', 0.5, '');
      await pg.mouse.move(2, 2); await pg.waitForTimeout(200); P.t(await has(pg, '#infopop'), 'moving the mouse away does not close the (i) popover', 1, '');
      await pg.mouse.wheel(0, 300); await pg.waitForTimeout(250); P.t(await has(pg, '#infopop'), 'scrolling does not close the (i) popover', 1, '');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(100); P.t(!(await has(pg, '#infopop')), 'Escape closes the (i) popover', 0.5, '');
    });
    return P; });

  await jcheck('JD2', 'The Saved banner ("Duplicated ...", "Saved ...") goes away by itself after a few seconds', 4, 'Saved page: Duplicate a saved portfolio; wait', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      const S = withV(E.seedPlan()); await boot(pg, S, '#', [{ id: 's1', name: 'One', ts: 1700000000000, state: clone(S) }]);
      await pg.click('[data-testid=tab-saved]'); await pg.waitForSelector('[data-sid]'); await pg.click('[data-sid="s1"] [data-testid=saved-duplicate]'); await pg.waitForTimeout(250);
      P.t(await has(pg, '[data-testid=saved-msg]'), 'the banner appears after Duplicate', 1, '');
      await pg.waitForTimeout(1500); const still = await has(pg, '[data-testid=saved-msg]'); await pg.waitForTimeout(4200);
      P.t(!(await has(pg, '[data-testid=saved-msg]')), 'the banner is gone about 5 seconds later with no tap (' + (still ? 'was still up at 1.7 s' : 'was already gone at 1.7 s') + ')', 3, '');
    });
    return P; });

  await jcheck('JD3', 'The Planned / Real / Saved tabs stay in the layout on a tablet (not fixed, they scroll with the page and cover nothing) and the left column is sticky', 6, 'tablet 820 portrait and 1180 landscape: computed position of the tabs and of .side, scroll by 300', async () => {
    const P = new Parts();
    for (const [w, h] of [[820, 1180], [1180, 820]]) await withCtx({ viewport: { width: w, height: h } }, async (pg) => {
      await boot(pg, withV(E.seedPlan()), '#'); await open(pg, '#app [data-coll^=cat-][aria-expanded=false]'); await pg.waitForTimeout(100);
      await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(60);
      const m0 = await pg.evaluate(() => { const t = document.querySelector('[data-testid=page-tabs]'); return { pos: getComputedStyle(t).position, top: t.getBoundingClientRect().top, max: document.documentElement.scrollHeight - innerHeight }; });
      await pg.evaluate(() => window.scrollTo(0, 300)); await pg.waitForTimeout(80);
      const m1 = await pg.evaluate(() => { const t = document.querySelector('[data-testid=page-tabs]'), s = document.querySelector('.side'); return { top: t.getBoundingClientRect().top, y: Math.round(scrollY), side: s ? { pos: getComputedStyle(s).position, top: Math.round(s.getBoundingClientRect().top), tcss: parseFloat(getComputedStyle(s).top) } : null, sideH: s ? s.getBoundingClientRect().height : 0, vh: innerHeight }; });
      P.t(m0.pos !== 'fixed' && m0.pos !== 'sticky', w + 'x' + h + ': the tabs are in the layout (position ' + m0.pos + ', not fixed)', 1.5, JSON.stringify(m0));
      P.t(m1.y > 100 && m1.top <= m0.top - m1.y + 2, w + 'x' + h + ': after scrolling ' + m1.y + 'px the tabs moved up with the page (top ' + Math.round(m0.top) + ' -> ' + Math.round(m1.top) + ')', 1.5, JSON.stringify(m1));
      if (w >= 900) P.t(m1.side && m1.side.pos === 'sticky' && m1.side.tcss <= 40 && m1.side.top >= 0 && m1.side.top <= 40, w + 'x' + h + ': the left column (.side) is sticky and really pins near the top while the page scrolls (top ' + (m1.side && m1.side.top) + ')', 2, JSON.stringify(m1.side));
    });
    return P; });

  await jcheck('JD4', 'The scroll position is kept after a click-away commit and after Duplicate (asset page and Planned row panel)', 8, 'asset page scrolled down: type in a box, tap a button; Duplicate; Planned row panel: type in Extra, tap Duplicate', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      const S = withV(E.seedPlan()); const tapC = async (sel) => { const el = pg.locator(sel).first(); await el.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(80); const b = await el.boundingBox(); await pg.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await pg.waitForTimeout(500); };
      await boot(pg, S, '#house-maple'); await open(pg); const maxY = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      const box = pg.locator('#app input[data-p$=".tax"]:visible').first(); await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await box.tap(); await pg.keyboard.press('Control+A'); await pg.keyboard.insertText('321');
      const tg = pg.locator('#app [data-status=planned]').first(); await tg.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(80); const y0 = await sy(pg); const bb = await tg.boundingBox(); await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.waitForTimeout(600);
      const y1 = await sy(pg); P.t(maxY > 1500 && Math.abs(y1 - y0) <= 2, 'asset page: typing in a box then tapping a button keeps the scroll position (' + y0 + ' -> ' + y1 + ')', 2, '');
      await boot(pg, S, '#house-maple'); await open(pg); const d0t = pg.locator('[data-testid=h-duplicate]').first(); await d0t.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(80); const d0 = await sy(pg); const h0 = await pg.evaluate(() => location.hash);
      const db = await d0t.boundingBox(); await pg.touchscreen.tap(db.x + db.width / 2, db.y + db.height / 2); await pg.waitForTimeout(900); const d1 = await sy(pg), h1 = await pg.evaluate(() => location.hash);
      P.t(h1 !== h0 && d0 > 1000 && Math.abs(d1 - d0) <= 40, 'asset page Duplicate opens the copy at the same scroll position (' + d0 + ' -> ' + d1 + '), sections still open', 3, h0 + ' -> ' + h1);
      await boot(pg, S, '#'); await open(pg, '#app [data-coll="cat-house"][aria-expanded=false]'); await tapC('#app [data-panel]:visible');
      const inp = pg.locator('#app .panel input[data-p$=".extra"]').first(); await inp.evaluate((e) => e.scrollIntoView({ block: 'center' })); await inp.tap(); await pg.keyboard.press('Control+A'); await pg.keyboard.insertText('250');
      const dp = pg.locator('#app [data-dup]').first(); await dp.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(80); const p0 = await sy(pg); const pb = await dp.boundingBox(); await pg.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2); await pg.waitForTimeout(700); const p1 = await sy(pg);
      P.t(p0 > 300 && Math.abs(p1 - p0) <= 2, 'Planned row panel: commit the Extra box by tapping Duplicate keeps the scroll position (' + p0 + ' -> ' + p1 + ')', 3, '');
    });
    return P; });

  await jcheck('JD5', 'First load: a device with no saved portfolio shows the built-in example plan and says so; nothing is requested from any other origin; a stored portfolio never shows the example note', 6, 'empty storage -> Planned and Saved pages; stored portfolio -> no note', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      const reqs = []; pg.on('request', (r) => reqs.push(r.url()));
      await boot(pg, null, '#'); const nt = (await pg.locator('[data-testid=example-note]').first().textContent().catch(() => '')) || '';
      P.t(/example/i.test(nt) && /not your/i.test(nt), 'the Planned page of a new device says it is the built-in example plan, not your data', 2.5, nt.slice(0, 120));
      await pg.click('[data-testid=tab-saved]'); await pg.waitForTimeout(150); const sv = (await pg.locator('[data-testid=save-now]').first().textContent().catch(() => '')) || '';
      P.t(/example/i.test(sv), 'the Saved page calls the working portfolio the example plan', 1, sv.slice(0, 100));
      const foreign = reqs.filter((u) => u.indexOf(base()) !== 0 && !/^(data|blob):/.test(u)); P.t(foreign.length === 0, 'first load asks no other origin for anything (' + reqs.length + ' requests)', 1, foreign.slice(0, 3).join(' '));
      await boot(pg, withV(E.seedPlan()), '#'); P.t(!(await has(pg, '[data-testid=example-note]')), 'a device that has a stored portfolio never shows the example note', 1, '');
    });
    return P; });

  await jcheck('JD6', 'Merge and Sell: choosing one explains what it does and gives feedback (a note under the buttons, the section opens, a toast)', 6, 'asset page > Plan for this asset > Sell / Merge', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      await boot(pg, withV(E.seedPlan()), '#house-maple');
      for (const k of ['sell', 'merge']) {
        await pg.locator('#app [data-exit=' + k + ']').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.locator('#app [data-exit=' + k + ']').first().click(); await pg.waitForTimeout(300);
        const nt = (await pg.locator('[data-testid=exit-explain]').first().textContent().catch(() => '')) || '', toast = await has(pg, '[data-testid=tl-toast]'), sec = await has(pg, '[data-testid=exit-section]');
        P.t(nt.length > 60 && new RegExp(k, 'i').test(nt), k + ': an explanation under the buttons says what it does (' + nt.length + ' characters)', 1.5, nt.slice(0, 100));
        P.t(toast && sec, k + ': feedback (a toast) and the exit section opens (toast ' + toast + ', section ' + sec + ')', 1.5, '');
      }
    });
    return P; });

  await jcheck('JD7', 'Import JSON: an invalid pasted text stays in the box and the error says where; a listing JSON pasted or dropped straight into the page previews at once (no copy-prompt / save / upload round trip needed)', 10, 'Import from listing and the Assumptions backup box', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      await boot(pg, withV(E.seedPlan()), '#import-new');
      const bad = '{\n  "schema": "house-listing/1",\n  "price": { "value": abc }\n}';
      P.t(await vis(pg, '[data-listing-text]'), 'the paste box is on the page without first tapping "Or paste the file contents"', 1.5, '');
      if (await has(pg, '[data-listing-text]')) {
        await pg.fill('[data-listing-text]', bad); await pg.click('[data-read-listing]').catch(() => {}); await pg.waitForTimeout(250);
        const v = await pg.inputValue('[data-listing-text]').catch(() => null), er = (await pg.locator('[data-testid=import-error]').first().textContent().catch(() => '')) || '';
        P.t(v === bad, 'after an invalid paste the text is still in the box', 2.5, JSON.stringify(v));
        P.t(/line 3/i.test(er) && /column \d+/i.test(er), 'the error names the line and column (line 3)', 2.5, er.slice(0, 160));
        const good = JSON.stringify({ schema: 'house-listing/1', address: '1 Test St, Macon, GA 31201', price: { value: 210000, source: 'listing' }, rentMonthly: { value: 1700, source: 'estimate' }, taxAnnual: { value: 2400, source: 'listing' }, insuranceAnnual: { value: 1200, source: 'estimate' }, hoaMonthly: { value: 0, source: 'listing' }, info: { beds: 3, baths: 2, sqft: 1400 } });
        await pg.fill('[data-listing-text]', ''); await pg.evaluate((t) => { const ta = document.querySelector('[data-listing-text]'); ta.focus(); const dt = new DataTransfer(); dt.setData('text/plain', t); ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, good); await pg.waitForTimeout(400);
        P.t(await has(pg, '[data-testid=import-preview]'), 'pasting a valid listing JSON shows the preview at once', 2, '');
        await boot(pg, withV(E.seedPlan()), '#import-new');
        await pg.evaluate((t) => { const c = document.querySelector('#app .card'); const dt = new DataTransfer(); dt.items.add(new File([t], 'house.json', { type: 'application/json' })); c.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, good); await pg.waitForTimeout(500);
        P.t(await has(pg, '[data-testid=import-preview]'), 'dropping a listing file onto the page shows the preview', 1.5, '');
      }
      await boot(pg, withV(E.seedPlan()), '#assumptions'); await open(pg);
      if (await has(pg, '#bkin')) { await pg.fill('#bkin', '{"houses": [oops'); await pg.click('[data-restore-text]'); await pg.waitForTimeout(250); const v = await pg.inputValue('#bkin').catch(() => null), t = await pg.evaluate(() => document.getElementById('app').innerText); P.t(v === '{"houses": [oops' && /line 1/i.test(t), 'the backup paste box also keeps an invalid text and says where (line 1)', 1.5, JSON.stringify(v)); }
      else P.t(false, 'the backup paste box exists', 1.5, '');
    });
    return P; });

  await jcheck('JD8', 'Multi-unit assets use their own labels (building / pack, units, rent per unit), not the single-family ones', 6, 'add a multi-family asset and read the asset page', async () => {
    const P = new Parts();
    await withCtx({}, async (pg) => {
      await boot(pg, withV(E.seedPlan()), '#add'); await pg.click('[data-kind=multi]'); await pg.waitForTimeout(150); await ADDFILL.fill(pg) /* B3: Add needs typed Address, Price and Rent; fill types what the placeholders showed */; await pg.click('[data-confirm-add]'); await pg.waitForTimeout(700); await open(pg);
      const t = await pg.evaluate(() => ({ tag: ((document.querySelector('.top .tag') || {}).textContent || '') + ' ' + ((document.querySelector('.top .kick, .top') || {}).textContent || ''), secs: [...document.querySelectorAll('#app .sec')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), labels: [...document.querySelectorAll('#app .f .lb')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()) }));
      P.t(!/\bHome\b/.test(t.tag) && /multi|apartment|building|units/i.test(t.tag), 'the header names it as multi-family, not "Home"', 1.5, t.tag.slice(0, 80));
      P.t(t.secs.some((s) => /^Units (and|&) rent/i.test(s)), 'the section that holds the rent is called "Units & rent" (not just "Units")', 1.5, t.secs.filter((s) => /unit/i.test(s)).join(' | '));
      P.t(!t.secs.some((s) => /^Rent & expenses/i.test(s)), 'the costs section is not called "Rent & expenses" (rent lives under Units & rent)', 1.5, t.secs.filter((s) => /expens|cost/i.test(s)).join(' | '));
      P.t(t.labels.includes('Purchase price') && !t.labels.includes('Price') && !t.labels.includes('Appreciation / yr'), 'Price reads "Purchase price" and growth is "Value growth / yr"', 1.5, t.labels.filter((s) => /price|growth|apprec/i.test(s)).join(' | '));
    });
    return P; });
};
