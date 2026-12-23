/* VA1 e2e (Austin, Dec 17: value-add timing). At 320 and 390 px, light and dark:
   1 a planned row with renovation work shows 'Can be bought: Mon YYYY · Renovations: Mon-Mon YYYY' = the engine's timeLines; 12 px or more; no overlap with the line above or the Extra button; no sideways scroll
   2 the asset page: 'Work starts (months after buy)' and 'Paid over (months)' next to the improvement fields, each (i) opens; the note says the work is paid after the buy; typing 2 / 6 saves vaStart / vaMonths and moves the schedule; blank goes back to 'as soon as affordable'
   3 the Timeline pane of the picked asset says when it can be bought and when the renovations happen; its box shows the renovation months (timeLines().box)
   4 option A (Austin DECIDED Dec 23): when the credit line pays part of the work, the plain warning timeLines().warn shows on the Planned row, the asset page and the Timeline pane
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/va1/va1.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end('nf');
  }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
let fails = 0,
  passes = 0;
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL ' + m);
    fails++;
  } else {
    passes++;
    if (process.env.VERBOSE) console.log('PASS ' + m);
  }
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  dtm = (m) => MON[(11 + m) % 12] + ' ' + (2026 + Math.floor((11 + m) / 12)); /* ?today=2026-12-17: month 0 = Dec 2026 */
const seed = () => {
  const S = E.seedPlan();
  if (!S.p) S.p = E.samplePersonal();
  S.v = DATA_V;
  return S;
};
const ovl = (a, b) => a && b && a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const BOOT = require(path.join(V4, '../grader/boot.js'));
  const open = async (S, vp, scheme, hash) => {
    const ctx = await browser.newContext({ viewport: { width: vp, height: 800 }, colorScheme: scheme }),
      page = await ctx.newPage();
    page.on('pageerror', (e) => ok(false, vp + ' ' + scheme + ' page error: ' + e.message));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate((s) => {
      localStorage.clear();
      localStorage.setItem('rep-v4', JSON.stringify(s));
    }, S);
    await page.goto(base + '/index.html?today=2026-12-17&tl_coach=0&y=' + Math.random() + '#' + (hash || ''));
    await page.waitForSelector('#app *');
    return { ctx, page };
  };
  const expand = async (page) => {
    for (let i = 0; i < 12; i++) {
      const b = await page.$('#app [data-testid=cat-header-house][aria-expanded=false]');
      if (!b) break;
      await b.click();
      await page.waitForTimeout(30);
    }
  };
  const noSide = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  try {
    const S0 = E.normalize(seed()),
      pl0 = E.plan(S0),
      id = S0.houses.find((h) => h.status !== 'owned' && h.capex > 0 && !h.finCapex).id,
      want0 = E.timeLines(S0, pl0, id, dtm);
    ok(/^Can be bought: [A-Z][a-z]{2} \d{4}$/.test(want0.buy) && /^Renovations: /.test(want0.reno), 'setup: ' + id + ' ' + JSON.stringify(want0));
    for (const vp of [320, 390])
      for (const scheme of ['light', 'dark']) {
        const tag = vp + ' ' + scheme;
        /* 1 the planned row */
        {
          const { ctx, page } = await open(seed(), vp, scheme);
          await expand(page);
          const row = page.locator(`[data-row="${id}"]`);
          await row.scrollIntoViewIfNeeded();
          const t = ((await row.locator('[data-testid=row-times]').textContent().catch(() => '')) || '').trim();
          ok(t === want0.buy + ' · ' + want0.reno, tag + ' row line = engine: "' + t + '"');
          const m = await row.locator('[data-testid=row-times]').evaluate((el) => {
            const cs = getComputedStyle(el),
              r = el.getBoundingClientRect(),
              rowR = el.closest('.row').getBoundingClientRect();
            return { fs: parseFloat(cs.fontSize), r: { x: r.x, y: r.y, width: r.width, height: r.height }, inRow: r.right <= rowR.right + 0.5 && r.left >= rowR.left - 0.5, color: cs.color, bg: getComputedStyle(document.body).backgroundColor };
          });
          ok(m.fs >= 12, tag + ' row line font ' + m.fs + 'px >= 12');
          ok(m.inRow, tag + ' row line inside the row');
          const dp = await row.locator('[data-testid=dp-line]').boundingBox().catch(() => null),
            xt = await row.locator('[data-testid=row-extra-toggle]').boundingBox().catch(() => null);
          ok(!ovl(m.r, dp) && !ovl(m.r, xt), tag + ' row line overlaps nothing (dp-line / Extra)');
          ok(/^Warning: \$[\d,]+ of the renovation money is borrowed on the credit line$/.test(want0.warn), 'setup: the default plan\'s first renovation uses the line: ' + want0.warn);
          const wt = ((await row.locator('[data-testid=row-va-warn]').textContent().catch(() => '')) || '').trim();
          ok(wt === want0.warn, tag + ' row credit-line warning = engine: "' + wt + '"');
          const wfs = await row.locator('[data-testid=row-va-warn]').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)).catch(() => 0);
          ok(wfs >= 12, tag + ' row warning font ' + wfs + 'px >= 12');
          ok(await noSide(page), tag + ' Planned page: no sideways scroll');
          if (vp === 320 && scheme === 'dark') await page.screenshot({ path: path.join(__dirname, 'va1-row-320-dark.png'), clip: Object.assign({}, await row.boundingBox(), { x: 0, width: vp }) });
          await ctx.close();
        }
        /* 2 the asset page */
        {
          const { ctx, page } = await open(seed(), vp, scheme, 'house-' + id);
          await page.waitForSelector('[data-coll=exit]'); /* DC1: sections start collapsed */
          if ((await page.locator('[data-coll=exit]').getAttribute('aria-expanded')) !== 'true') await page.click('[data-coll=exit]');
          await page.waitForSelector('[data-testid=exit-section]');
          const vs = page.locator('[data-p="h.' + id + '.vaStart"]'),
            vm = page.locator('[data-p="h.' + id + '.vaMonths"]');
          ok((await vs.count()) === 1 && (await vm.count()) === 1, tag + ' the two timing boxes are on the asset page');
          ok((await vs.getAttribute('placeholder')) === 'soonest' && (await vm.getAttribute('placeholder')) === 'auto', tag + ' blank boxes say "soonest" / "auto"');
          const note0 = ((await page.locator('[data-testid=va-note]').textContent().catch(() => '')) || '').trim();
          ok(/^Paid after the buy, not at closing: /.test(note0) && note0.includes(want0.buy) && note0.includes(want0.reno) && /as soon as it can be paid \(the trust's cash from rent and job pay first, then any room left on the credit line, then your savings above the cushion\)/ /* int8 E-INT8-9: was 'rent, job pay and savings first, then any room left on the credit line' (not the engine's order) */.test(note0) && (!want0.warn || note0.includes(want0.warn)), tag + ' va-note: "' + note0 + '"');
          for (const k of ['vastart', 'vamonths']) {
            const b = page.locator(`[data-testid=exit-section] [data-info=${k}]`);
            ok((await b.count()) === 1, tag + ' (i) for ' + k);
            if (await b.count()) {
              await b.scrollIntoViewIfNeeded();
              await b.click();
              await page.waitForTimeout(80);
              ok((await b.getAttribute('aria-expanded')) === 'true', tag + ' (i) ' + k + ' opens');
              const bb = await b.boundingBox();
              ok(bb && bb.width >= 24, tag + ' (i) ' + k + ' tap size ' + (bb && bb.width));
              await page.keyboard.press('Escape');
            }
          }
          const clip = await vs.evaluate((el) => { const c = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(el); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return { w: c.measureText(el.placeholder).width, box: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }; });
          ok(clip.w <= clip.box + 0.5, tag + ' the timing placeholder fits its box (design K30/K39): ' + Math.round(clip.w) + ' <= ' + Math.round(clip.box));
          const ir = await vs.boundingBox();
          ok(ir && ir.height >= 44 - 0.5, tag + ' timing box tap height ' + (ir && ir.height));
          ok(await noSide(page), tag + ' asset page: no sideways scroll');
          if (scheme === 'light' && vp === 390) {
            await vs.fill('2');
            await vs.press('Enter');
            await page.waitForTimeout(250);
            await vm.fill('6');
            await vm.press('Enter');
            await page.waitForTimeout(250);
            const st = await BOOT.stored(page),
              h = st.houses.find((x) => x.id === id);
            ok(h.vaStart === 2 && h.vaMonths === 6, 'typing saves vaStart 2 / vaMonths 6: ' + h.vaStart + ' / ' + h.vaMonths);
            const S2 = E.normalize(JSON.parse(JSON.stringify(st))),
              pl2 = E.plan(S2),
              v2 = pl2.va[id];
            ok(v2 && v2.n === 6 && v2.paid.length === 6 && v2.paid[0].t === pl2.purchase[id] + 2, 'the schedule follows: 6 amounts from 2 months after the buy');
            const note1 = ((await page.locator('[data-testid=va-note]').textContent().catch(() => '')) || '').trim();
            ok(/6 equal amounts of /.test(note1) && /from 2 months after the buy, even if cash is short/.test(note1) && note1.includes(E.timeLines(S2, pl2, id, dtm).reno), 'the note follows: "' + note1 + '"');
            await page.locator('[data-p="h.' + id + '.vaStart"]').fill('');
            await page.locator('[data-p="h.' + id + '.vaStart"]').press('Enter');
            await page.waitForTimeout(250);
            const h3 = (await BOOT.stored(page)).houses.find((x) => x.id === id);
            ok(h3.vaStart === null || h3.vaStart === undefined, 'blank goes back to as soon as affordable: ' + h3.vaStart);
          }
          await ctx.close();
        }
        /* 3 the Timeline pane */
        {
          const { ctx, page } = await open(seed(), vp, scheme, 'timeline');
          await page.waitForSelector('[data-testid=tl-board]');
          const box = page.locator(`[data-tl-sel="${id}"]`).first();
          await box.scrollIntoViewIfNeeded();
          await box.click();
          await page.waitForTimeout(150);
          const t = ((await page.locator('[data-testid=tl-times]').textContent().catch(() => '')) || '').trim();
          ok(t === want0.buy + ' · ' + want0.reno, tag + ' Timeline pane: "' + t + '"');
          const fs2 = await page.locator('[data-testid=tl-times]').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)).catch(() => 0);
          ok(fs2 >= 12, tag + ' Timeline line ' + fs2 + 'px');
          const tw = ((await page.locator('[data-testid=tl-va-warn]').textContent().catch(() => '')) || '').trim();
          ok(tw === want0.warn, tag + ' Timeline pane credit-line warning: "' + tw + '"');
          const bt = ((await box.locator('.tbt').textContent().catch(() => '')) || '').trim(),
            ti = (await box.getAttribute('title')) || '';
          ok(bt.endsWith(' · ' + want0.box + (want0.warn ? ' (credit line)' : '')) && /\d{4}/.test(bt), tag + ' Timeline box shows the renovation months: "' + bt + '"');
          ok(ti.includes(want0.reno) && ti.includes(want0.warn), tag + ' Timeline box title has the renovation line and the warning');
          ok(await noSide(page), tag + ' Timeline: no sideways scroll');
          await ctx.close();
        }
      }
  } catch (e) {
    ok(false, 'crash ' + (e && e.stack));
  }
  await browser.close();
  srv.close();
  console.log('VA1 e2e: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})();
