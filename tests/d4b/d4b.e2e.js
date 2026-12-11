/* D4-B e2e (run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/d4b/d4b.e2e.js)
   D4-4 buy-date calendar, D4-14 next-buy unit, D4-16 next down payment wording, D4-18 whole-header tap. At 320 / 390 / 1280. */
const { chromium } = require('playwright');
const { start, openApp, srv, E } = require('./lib.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const hs = () => E.seedPlan().houses;
const tag0 = { v: '' };
const tapHdr = async (page, rowSel, toggleSel, label) => {
  const row = page.locator(rowSel).first();
  await row.scrollIntoViewIfNeeded();
  const bb = await row.boundingBox();
  const before = await page.locator(toggleSel).first().getAttribute('aria-expanded');
  ok(bb.height >= 43.5, tag + 'D4-18 ' + label + ' header row is at least 44px tall (' + bb.height + ')');
  await page.mouse.click(bb.x + 6, bb.y + bb.height / 2);
  await page.waitForTimeout(200);
  const after = await page.locator(toggleSel).first().getAttribute('aria-expanded');
  ok(before !== after, tag + 'D4-18 ' + label + ': tapping the left of the header row toggles it (' + before + ' -> ' + after + ')');
  await page.mouse.click(bb.x + bb.width - 4, bb.y + bb.height / 2);
  await page.waitForTimeout(200);
  const after2 = await page.locator(toggleSel).first().getAttribute('aria-expanded');
  ok(after2 === before, tag + 'D4-18 ' + label + ': tapping the right of the header row toggles back');
};
let tag = '';
const MONI = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
(async () => {
  const base = await start();
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 700], [390, 800], [1280, 900]]) {
    tag = w + ': ';
    /* ---- D4-4 calendar ---- */
    try {
      const { page, ctx, errs } = await openApp(br, base, w, h, '#timeline');
      await page.waitForSelector('[data-testid=timeline-page]');
      if (w < 900) await page.click('[data-testid=tl-seg-details]');
      await page.locator('[data-testid=tl-when] > summary').click();
      const cal = page.locator('[data-testid=tl-cal]');
      ok((await cal.count()) === 1, tag + 'D4-4 the buy-date panel has a month calendar');
      const cells = page.locator('[data-testid=tl-cal] [data-tl-day]');
      const n = await cells.count();
      ok(n >= 28 && n <= 31, tag + 'D4-4 one cell per day of the month (' + n + ')');
      const sizes = await cells.evaluateAll((a) => a.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
      const minW = Math.min(...sizes.map((s) => s[0])), minH = Math.min(...sizes.map((s) => s[1]));
      ok(minW >= 43.5 && minH >= 43.5, tag + 'D4-4 day cells are at least 44px (' + minW.toFixed(1) + 'x' + minH.toFixed(1) + ')');
      const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      ok(noScroll, tag + 'D4-4 no sideways page scroll');
      /* the stored value of the selected asset, read from its own summary line (Buy date: Mon YYYY, part); a reload below proves it is saved */
      const read = async () => { const t = await page.locator('[data-testid=tl-when] > summary').first().innerText(); const m = /Buy date: (\w+) (\d+), (\w+)/.exec(t); return [[m[1] + m[2], MONI[m[1]] + 12 * +m[2], m[3]]]; };
      const before = JSON.stringify(await read());
      await page.locator('[data-testid=tl-cal] [data-tl-day="15"]').click();
      await page.waitForTimeout(250);
      let a = await read();
      ok(a.some((r) => r[2] === 'mid'), tag + 'D4-4 tapping the 15th stores part mid');
      ok(await page.locator('[data-testid=tl-when]').evaluate((d) => d.open), tag + 'D4-4 the panel stays open after a tap');
      await page.locator('[data-testid=tl-cal] [data-tl-day="25"]').click();
      await page.waitForTimeout(250);
      a = await read();
      ok(a.some((r) => r[2] === 'late'), tag + 'D4-4 the 25th stores part late');
      await page.locator('[data-testid=tl-cal] [data-tl-day="3"]').click();
      await page.waitForTimeout(250);
      a = await read();
      ok(a.some((r) => r[2] === 'early'), tag + 'D4-4 the 3rd stores part early');
      for (const [d, p] of [[10, 'early'], [11, 'mid'], [20, 'mid'], [21, 'late']]) {
        await page.locator('[data-testid=tl-cal] [data-tl-day="' + d + '"]').click();
        await page.waitForTimeout(150);
        a = await read();
        ok(a.some((r) => r[2] === p), tag + 'D4-4 day ' + d + ' is ' + p);
      }
      /* same stored value as the picker: pick mid via the button, compare */
      const viaCal = (await read()).map((r) => r.join(':')).join();
      await page.locator('[data-testid=tl-cal] [data-tl-day="15"]').click(); await page.waitForTimeout(150);
      const calMid = (await read()).map((r) => r.join(':')).join();
      await page.click('[data-testid=tl-part-late]'); await page.waitForTimeout(150);
      await page.click('[data-testid=tl-part-mid]'); await page.waitForTimeout(150);
      ok((await read()).map((r) => r.join(':')).join() === calMid, tag + 'D4-4 the calendar writes the same stored value as the part buttons');
      /* month change moves the real month (buyIn) */
      const b0 = (await read()).map((r) => r[1]);
      await page.click('[data-testid=tl-cal-next]'); await page.waitForTimeout(250);
      const b1 = (await read()).map((r) => r[1]);
      ok(b1.some((v, i) => v === b0[i] + 1), tag + 'D4-4 next month adds one month to the buy date');
      await page.click('[data-testid=tl-cal-prev]'); await page.waitForTimeout(250);
      ok(JSON.stringify((await read()).map((r) => r[1])) === JSON.stringify(b0), tag + 'D4-4 previous month goes back');
      /* keyboard */
      await page.locator('[data-testid=tl-cal] [data-tl-day="12"]').focus();
      await page.keyboard.press('ArrowRight');
      const f = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-tl-day'));
      ok(f === '13', tag + 'D4-4 arrow keys move between days (focus on ' + f + ')');
      await page.keyboard.press('ArrowDown');
      ok((await page.evaluate(() => document.activeElement.getAttribute('data-tl-day'))) === '20', tag + 'D4-4 arrow down moves a week');
      await page.keyboard.press('Enter'); await page.waitForTimeout(250);
      a = await read();
      ok(a.some((r) => r[2] === 'mid'), tag + 'D4-4 Enter on the 20th picks mid');
      ok((await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-tl-day'))) === '20', tag + 'D4-4 focus stays on the picked day');
      await page.reload(); await page.waitForSelector('[data-testid=timeline-page]'); if (w < 900) await page.click('[data-testid=tl-seg-details]');
      ok(/, mid$/.test(await page.locator('[data-testid=tl-when] > summary').first().innerText()), tag + 'D4-4 a calendar pick survives a reload');
      await page.locator('[data-testid=tl-when] > summary').click();
      const txt = await page.locator('[data-testid=tl-when-note]').innerText();
      ok(/Mid means the 11th to the 20th\. The plan can still buy it later if the money is not there yet\./.test(txt), tag + 'D4-4 panel text kept: ' + txt);
      ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
      await ctx.close();
    } catch (e) { ok(false, tag + 'D4-4 crashed: ' + String(e).split('\n')[0]); }
    /* ---- D4-14 unit ---- */
    try {
      const { page, ctx } = await openApp(br, base, w, h, '#timeline');
      await page.waitForSelector('[data-testid=timeline-page]');
      const sub = await page.locator('[data-testid=tl-sub]').innerText();
      ok(/Next buy: .+, (today|\d+ months? from today \([A-Z][a-z]{2} \d{4}\))\./.test(sub), tag + 'D4-14 timeline says "N months from today (Mon YYYY)": ' + sub.slice(0, 120));
      await ctx.close();
      const o = await openApp(br, base, w, h, '');
      for (const c of ['cat-house', 'cat-commercial', 'cat-business']) { const hd = o.page.locator('[data-testid=' + c + '] .cath'); if ((await hd.count()) && (await hd.getAttribute('aria-expanded')) !== 'true') await hd.click(); }
      await o.page.waitForTimeout(200);
      const cat = await o.page.locator('[data-testid^=cat-next-]').allInnerTexts();
      ok(cat.length > 0 && cat.every((t) => /^(today|\d+ months? from today \([A-Z][a-z]{2} \d{4}\)|not soon|-)$/.test(t.trim())), tag + 'D4-14 category Next buy uses the same unit: ' + cat.join(' / '));
      const pl = E.plan(E.seedPlan());
      const house = E.seedPlan().houses.filter((x) => x.status !== 'owned')[0];
      const m = pl.purchase[house.id];
      ok(isFinite(m), tag + 'engine: first planned asset month ' + m);
      await o.ctx.close();
    } catch (e) { ok(false, tag + 'D4-14 crashed: ' + String(e).split('\n')[0]); }
    /* ---- D4-16 wording ---- */
    try {
      const S0 = E.seedPlan(); const pl = E.plan(S0);
      const pooled = S0.houses.filter((x) => x.status !== 'owned' && pl.trust[x.id].ok && pl.trust[x.id].pooled);
      const t = pl.trust[pooled[0].id];
      const { page, ctx } = await openApp(br, base, w, h, '#house-' + pooled[0].id);
      await page.waitForSelector('[data-testid=plan-math-details]');
      await page.locator('[data-testid=plan-math-details] > summary').click();
      const txt = await page.locator('[data-testid=plan-math-details]').innerText();
      const re = new RegExp('pool of ' + t.n + ' assets?: borrowing room');
      ok(re.test(txt), tag + 'D4-16 pool wording counts assets (' + (/pool of [^:]*:/.exec(txt) || ['none'])[0] + ')');
      const money = (s) => Math.round(+s.replace(/[$,]/g, ''));
      const mm = /borrowing room \$([\d,]+) \+ cash \$([\d,]+) = \$([\d,]+)/.exec(txt);
      ok(mm && Math.abs(money(mm[1]) - Math.round(t.room)) <= 1 && Math.abs(money(mm[2]) - Math.round(t.heldCash)) <= 1 && Math.abs(money(mm[3]) - Math.round(t.have)) <= 1, tag + 'D4-16 shown room/cash/have equal the engine (' + (mm ? mm[0] : txt.slice(0, 80)) + ')');
      await ctx.close();
    } catch (e) { ok(false, tag + 'D4-16 crashed: ' + String(e).split('\n')[0]); }
    /* ---- D4-18 whole-header tap ---- */
    try {
      const { page, ctx } = await openApp(br, base, w, h, '');
      await tapHdr(page, '[data-testid=checks] .chkh', '[data-testid=checks] [data-coll=checks]', 'Health card');
      /* (i) must not toggle */
      const info = page.locator('[data-testid=checks] .chkh .info').first();
      if (await info.count()) {
        const b = await page.locator('[data-testid=checks] [data-coll=checks]').getAttribute('aria-expanded');
        await info.click(); await page.waitForTimeout(200);
        const b2 = await page.locator('[data-testid=checks] [data-coll=checks]').getAttribute('aria-expanded');
        ok(b === b2, tag + 'D4-18 the (i) in a header does not toggle it');
      }
      await ctx.close();
      const o = await openApp(br, base, w, h, '#house-' + E.seedPlan().houses.filter((x) => x.status !== 'owned')[0].id);
      await tapHdr(o.page, '[data-testid=scorecard] .chkh', '[data-testid=scorecard-details]', 'Can I buy this card');
      await o.ctx.close();
      const t = await openApp(br, base, w, h, '#timeline');
      await t.page.waitForSelector('[data-testid=timeline-page]');
      if (w < 900) await t.page.click('[data-testid=tl-seg-details]').catch(() => {});
      if (await t.page.locator('[data-testid=tl-brrrr-toggle]').count()) await tapHdr(t.page, '[data-testid=tl-brrrr] .tlbrh', '[data-testid=tl-brrrr-toggle]', 'Best returns card');
      await t.ctx.close();
      /* Saved card: tapping the name opens the details */
      const sv = await openApp(br, base, w, h, '');
      await sv.page.click('[data-testid=page-tabs] >> text=Saved');
      await sv.page.waitForTimeout(300);
      if (!(await sv.page.locator('[data-testid=saved-card]').count())) {
        await sv.page.click('[data-testid=save-current]');
        await sv.page.click('[data-testid=save-confirm]');
        await sv.page.waitForTimeout(400);
      }
      if (await sv.page.locator('[data-testid=saved-card]').count()) {
        const nmEl = sv.page.locator('[data-testid=saved-name]').first();
        const info = sv.page.locator('[data-testid=saved-info]').first();
        const bb = await nmEl.boundingBox();
        ok(bb.height >= 43.5, tag + 'D4-18 Saved card name row is at least 44px (' + bb.height + ')');
        const was = await info.getAttribute('aria-expanded');
        await sv.page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await sv.page.waitForTimeout(250);
        ok((await sv.page.locator('[data-testid=saved-info]').first().getAttribute('aria-expanded')) !== was, tag + 'D4-18 tapping the Saved card name opens its contents');
      } else ok(false, tag + 'D4-18 could not create a saved card in the test');
      await sv.ctx.close();
    } catch (e) { ok(false, tag + 'D4-18 crashed: ' + String(e).split('\n')[0]); }
  }
  await br.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
