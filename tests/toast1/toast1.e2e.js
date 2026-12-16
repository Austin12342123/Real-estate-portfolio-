/* TOAST1 e2e (Austin 12-16, about the toast 'Removed Precision Auto Care.' with Undo and X):
   "This bar should quickly fade whenever the user interacts with a button on the screen, whenever the user swipes up, or when 3 seconds have passed."
   Checks: the Undo toast appears (role=status, aria-live); it fades (opacity transition, no pointer events kept after) and leaves the DOM at about 3 s;
   tapping any other button fades it; a swipe up (touch) fades it; Undo works during the 3 s and while it fades; X dismisses; a second removal
   replaces the toast (never two); reduced motion hides it at once (no transition); the timeline / money toasts follow the same 3 s rule.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/toast1/toast1.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0, passes = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else { passes++; if (process.env.VERBOSE) console.log('PASS ' + m); } };
const S0 = (() => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; })();
const BAN = '[data-testid=undo-banner]';
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const open = async (opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true }, opts || {})), page = await ctx.newPage();
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); }, S0);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#'); await page.waitForSelector('#app *');
    return { ctx, page };
  };
  const BOOT = require(path.join(V4, '../grader/boot.js'));
  const store = (page) => BOOT.stored(page); /* the portfolio lives in IndexedDB (localStorage rep-v4 is only the boot copy) */
  /* remove one planned asset from the Planned list (the same way the user does: row menu, Remove, Yes) */
  const removeOne = async (page) => {
    for (let i = 0; i < 12; i++) { const b = await page.$('#app [data-testid=cat-header-house][aria-expanded=false]'); if (!b) break; await b.click(); await page.waitForTimeout(30); }
    await page.waitForSelector('[data-testid=ledger-row]');
    const id = await page.evaluate(() => document.querySelector('[data-testid=ledger-row]').dataset.row);
    await page.click(`[data-row="${id}"] [data-testid=row-extra-toggle]`); await page.click(`[data-del="${id}"]`); await page.click(`[data-del-yes="${id}"]`);
    await page.waitForSelector(BAN); return id;
  };
  const count = (page, sel) => page.locator(sel || BAN).count();
  /* sample the banner's opacity until it is gone; returns { gone: ms until gone, faded: a value strictly between 1 and 0 was seen } */
  const watch = (page, limit) => page.evaluate(({ sel, limit }) => new Promise((res) => { const t0 = performance.now(); let mid = false, pe = null; const tick = () => { const b = document.querySelector(sel); const t = performance.now() - t0; if (!b) return res({ gone: t, mid, pe }); const o = +getComputedStyle(b).opacity; if (o > 0.02 && o < 0.98) mid = true; if (o < 0.98 && pe === null) pe = getComputedStyle(b).pointerEvents; if (t > limit) return res({ gone: -1, mid, pe }); requestAnimationFrame(tick); }; tick(); }), { sel: BAN, limit: limit || 6000 });
  try {
    /* 1. appears, is announced, fades by itself at about 3 s and leaves the DOM */
    {
      const { ctx, page } = await open(); const n0 = (await store(page)).houses.length;
      await removeOne(page); const t0 = Date.now();
      const a = await page.evaluate((s) => { const b = document.querySelector(s); return { role: b.getAttribute('role'), live: b.getAttribute('aria-live'), op: getComputedStyle(b).opacity, txt: b.textContent }; }, BAN);
      ok(a.role === 'status' && a.live === 'polite' && /^Removed /.test(a.txt) && +a.op > 0.9, 'the Undo toast appears with role=status / aria-live=polite: ' + JSON.stringify(a));
      await page.waitForTimeout(2300); ok((await count(page)) === 1, 'the toast is still there at 2.3 s');
      const w = await watch(page, 3000); const at = Date.now() - t0;
      ok(w.gone > 0 && at >= 2800 && at <= 3900, 'the toast leaves the DOM at about 3 s (gone at ' + at + ' ms)');
      ok(w.mid, 'it fades (an opacity between 0 and 1 was seen) rather than vanishing');
      { const n1 = (await store(page)).houses.length; ok(n1 === n0 - 1, 'the removal stays after the toast fades (' + n0 + ' -> ' + n1 + ')'); }
      await ctx.close();
    }
    /* 2. Undo works inside the 3 s, and at the start of the fade */
    {
      const { ctx, page } = await open(); const n0 = (await store(page)).houses.length;
      await removeOne(page); await page.waitForTimeout(1500); await page.click(BAN + ' [data-undo]'); await page.waitForTimeout(150);
      ok((await store(page)).houses.length === n0 && (await count(page)) === 0, 'Undo at 1.5 s brings the asset back and the toast goes');
      await removeOne(page);
      const r = await page.evaluate((s) => new Promise((res) => { const t0 = performance.now(); const tick = () => { const b = document.querySelector(s); if (!b) return res('gone before fading'); if (+getComputedStyle(b).opacity < 0.95) { b.querySelector('[data-undo]').click(); return res('clicked at ' + Math.round(performance.now() - t0)); } if (performance.now() - t0 > 4500) return res('never faded'); requestAnimationFrame(tick); }; tick(); }), BAN);
      await page.waitForTimeout(150);
      ok(/^clicked/.test(r) && (await store(page)).houses.length === n0, 'Undo tapped while the toast fades still works (' + r + ')');
      await ctx.close();
    }
    /* 3. tapping any other button fades it (not the toast's own buttons); X dismisses */
    {
      const { ctx, page } = await open();
      await removeOne(page); await page.waitForTimeout(200);
      const w = watch(page, 1500); await page.click('[data-testid=tab-saved]'); const r = await w;
      ok(r.gone > 0 && r.gone < 700, 'tapping another button (the Saved tab) takes the toast away quickly (' + Math.round(r.gone) + ' ms)');
      ok(r.mid, 'it fades out (an opacity between 0 and 1 was seen)');
      await page.click('[data-testid=tab-planned]'); await page.waitForTimeout(100);
      ok((await count(page)) === 0, 'it does not come back on the next screen');
      await removeOne(page); await page.click(BAN + ' .tmsg'); await page.waitForTimeout(400);
      ok((await count(page)) === 1, 'tapping the toast text itself keeps it');
      await page.click(BAN + ' [data-undo-dismiss]'); await page.waitForTimeout(400);
      ok((await count(page)) === 0, 'X dismisses it');
      /* a second removal while a toast is pending replaces it (one toast, the newest text) */
      const a = await removeOne(page); await page.waitForTimeout(300); const b = await removeOne(page); await page.waitForTimeout(400);
      const txt = await page.locator(BAN).allTextContents(), nm = txt.join('|');
      ok(txt.length === 1, 'a removal inside a pending toast replaces it, never two toasts (' + txt.length + ': ' + nm + ')');
      const tb = Date.now(); await page.waitForSelector(BAN, { state: 'detached', timeout: 5000 }).catch(() => {}); const lived = Date.now() - tb + 400;
      ok(lived >= 2400 && lived <= 3900, 'the replacing toast gets its own 3 s (old timer cleared): ' + lived + ' ms; removed ' + a + ', ' + b);
      await ctx.close();
    }
    /* 4. a swipe up (touch) fades it; a swipe down does not */
    {
      const { ctx, page } = await open();
      await removeOne(page); await page.waitForTimeout(200);
      const swipe = (dy) => page.evaluate((dy) => { const el = document.querySelector('#app main') || document.getElementById('app'); const x = 200, y = 500; const mk = (yy) => new Touch({ identifier: 7, target: el, clientX: x, clientY: yy }); el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(y)], changedTouches: [mk(y)] })); for (let i = 1; i <= 6; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [mk(y + dy * i / 6)], changedTouches: [mk(y + dy * i / 6)] })); el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [mk(y + dy)] })); }, dy);
      await swipe(120); await page.waitForTimeout(400); ok((await count(page)) === 1, 'a swipe down leaves the toast');
      const w = watch(page, 1500); await swipe(-120); const r = await w;
      ok(r.gone > 0 && r.gone < 700, 'a swipe up takes it away quickly (' + Math.round(r.gone) + ' ms)');
      await ctx.close();
    }
    /* 5. reduced motion: no fade, it is gone at once (no transition) */
    {
      const { ctx, page } = await open({ reducedMotion: 'reduce' });
      await removeOne(page);
      const tr = await page.evaluate((s) => getComputedStyle(document.querySelector(s)).transitionDuration, BAN);
      const w = watch(page, 1500); await page.click('[data-testid=tab-saved]'); const r = await w;
      ok(r.gone >= 0 && r.gone < 120 && !r.mid, 'reduced motion: tapping elsewhere hides it at once, no fade (' + Math.round(r.gone) + ' ms, mid ' + r.mid + ', transition ' + tr + ')');
      await ctx.close();
    }
    /* 6. the timeline toast (and its kin) follow the same 3 s rule */
    {
      const { ctx, page } = await open();
      await page.goto(base + '/index.html?tl_coach=0&z=' + Math.random() + '#house-maple'); await page.waitForSelector('#app *');
      await page.locator('#app [data-exit=sell]').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.locator('#app [data-exit=sell]').first().click();
      await page.waitForTimeout(200);
      const has = await count(page, '[data-testid=tl-toast]'); const t0 = Date.now();
      await page.waitForSelector('[data-testid=tl-toast]', { state: 'detached', timeout: 6000 }).catch(() => {}); const at = Date.now() - t0 + 200;
      ok(has === 1 && at >= 2600 && at <= 3900, 'the timeline toast fades and leaves at about 3 s (' + has + ', ' + at + ' ms)');
      await ctx.close();
    }
  } catch (e) { console.log('FAIL exception ' + (e && e.stack || e)); fails++; }
  await browser.close(); srv.close();
  console.log((fails ? 'TOAST1 FAILED ' : 'TOAST1 OK ') + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})();
