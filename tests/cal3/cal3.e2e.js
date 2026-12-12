/* CAL3 e2e: node tests/cal3/cal3.e2e.js <v4 dir> [shotdir]. The calculator covers the app header; a swipe anywhere closes it; taps still type. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.NODE_PATH.split(':')[0] + '/playwright');
const dir = path.resolve(process.argv[2] || 'prototype/v4'), shots = process.argv[3];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const p = path.join(dir, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', mime[path.extname(p)] || 'text/plain'); r.end(b); } }); });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const settled = (pg) => pg.waitForFunction(() => { const e = document.getElementById('calcpanel'); return e && e.getAnimations().length === 0; });
  const gone = (pg) => pg.waitForSelector('#calcpanel', { state: 'detached', timeout: 3000 }).then(() => true, () => false);
  for (const w of [320, 390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 760 }, hasTouch: true, isMobile: w < 800 });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pg.goto(base + '/index.html?tl_coach=0'); await pg.waitForSelector('[data-testid=calc-btn]');
    const cdp = await ctx.newCDPSession(pg);
    const swipe = async (x0, y0, x1, y1, steps = 6, gap = 12) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let i = 1; i <= steps; i++) { await sleep(gap); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const open = async () => { await pg.click('[data-testid=calc-btn]'); await pg.waitForSelector('#calcpanel'); await settled(pg); };
    const appHdr = await pg.evaluate(() => { const r = document.querySelector('.mast').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; });
    await open();
    const g = await pg.evaluate(() => { const p = document.getElementById('calcpanel'), r = p.getBoundingClientRect(); const e = document.elementFromPoint(innerWidth / 2, 20); const tabs = document.querySelector('.pagetabs'); const tr = tabs && tabs.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, iw: innerWidth, ih: innerHeight, hit: !!(e && e.closest('#calcpanel')), tabHit: tr ? !!document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2).closest('#calcpanel') : true }; });
    t(g.top === 0 && g.left === 0 && g.right === g.iw && g.bottom === g.ih, w + ': calculator top is 0 and fills the screen');
    t(g.top <= appHdr.t && g.bottom >= appHdr.b && g.left <= appHdr.l && g.right >= appHdr.r, w + ': it covers the app header box');
    t(g.hit && g.tabHit, w + ': nothing of the app header or Planned/Real/Saved tabs is on top of it');
    t(await pg.evaluate(() => { const h = document.querySelector('.calc-head').getBoundingClientRect(); return h.top === 0; }), w + ': the calculator header starts at the top edge');
    if (shots && w === 390) {
      fs.mkdirSync(shots, { recursive: true });
      for (const m of ['simple', 'sci', 'fin']) { await pg.click('[data-testid=calc-mode-' + m + ']'); await sleep(350); await pg.screenshot({ path: path.join(shots, 'cal3-390-' + m + '.png') }); }
      await pg.click('[data-testid=calc-mode-simple]'); await sleep(350);
    }
    // a tap on a key still types
    await pg.tap('[data-calc-key="7"]'); await pg.tap('[data-calc-key="+"]'); await pg.tap('[data-calc-key="8"]');
    t((await pg.inputValue('[data-calc-expr]')) === '7+8'.replace('+', '+'), w + ': taps on keys still type (7+8)');
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': taps do not close it');
    // swipe starting on a key closes without typing
    const kb = await pg.evaluate(() => { const r = document.querySelector('[data-calc-key="5"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await pg.evaluate(() => { window.__typed = []; document.addEventListener('click', (e) => { const k = e.target.closest('[data-calc-key]'); if (k) window.__typed.push(k.dataset.calcKey); }, true); });
    await swipe(kb.x, kb.y, kb.x, kb.y - 140);
    t(await gone(pg), w + ': a swipe starting on a key closes the calculator');
    t((await pg.evaluate(() => window.__typed)).length === 0, w + ': that swipe typed nothing');
    t(await pg.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden' && getComputedStyle(document.body).overflow !== 'hidden'), w + ': scrolling unlocked after closing');
    // four directions
    const H = 760, cx = Math.min(w / 2, 160);
    const dirs = { up: [cx, 400, cx, 280], down: [cx, 300, cx, 440], left: [Math.min(w - 20, 260), 400, Math.min(w - 20, 260) - 120, 400], right: [30, 400, 150, 400] };
    for (const [n, a] of Object.entries(dirs)) { await open(); await swipe(...a); t(await gone(pg), w + ': swipe ' + n + ' closes'); }
    // short or slow movement does not close
    await open(); await swipe(cx, 400, cx, 370); await sleep(150);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': a short drag (30px) does not close');
    // swipe starting on the display input does not close
    const ib = await pg.evaluate(() => { const r = document.querySelector('[data-calc-expr]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await swipe(ib.x, ib.y, ib.x - 120, ib.y); await sleep(150);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': a swipe that starts on the display input does not close');
    await pg.keyboard.press('Escape'); t(await gone(pg), w + ': Escape closes');
    await open(); await pg.click('[data-testid=calc-close]'); t(await gone(pg), w + ': the close button closes');
    t(errs.length === 0, w + ': no page errors' + (errs.length ? ' ' + errs.join('|') : ''));
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
