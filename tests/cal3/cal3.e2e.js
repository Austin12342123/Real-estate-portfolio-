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
    // FU1 (was: "a swipe that starts on the display input does not close"): a clearly fast swipe that starts on the display input now closes; a slow drag on it does not
    const ib = await pg.evaluate(() => { const r = document.querySelector('[data-calc-expr]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await swipe(ib.x, ib.y, ib.x - 100, ib.y, 10, 100); await sleep(150);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': a slow drag (1 s) that starts on the display input does not close');
    await swipe(ib.x, ib.y, ib.x - 120, ib.y); t(await gone(pg), w + ': a fast swipe that starts on the display input closes');
    await open();
    await pg.keyboard.press('Escape'); t(await gone(pg), w + ': Escape closes');
    await open(); await pg.click('[data-testid=calc-close]'); t(await gone(pg), w + ': the close button closes');
    // ---- FU1: Financial mode (it scrolls on a phone): inputs, scrolling, edges, one handler ----
    await open(); await pg.click('[data-testid=calc-mode-fin]'); await sleep(350);
    const fin = await pg.evaluate(() => { const p = document.getElementById('calcpanel'), i = [...p.querySelectorAll('input:not([data-calc-expr])')].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().top > 0 && e.getBoundingClientRect().bottom < innerHeight); const r = i.getBoundingClientRect(), h = p.querySelector('.calc-head').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, hx: h.left + 8, hy: h.top + h.height / 2, sh: p.scrollHeight, ch: p.clientHeight }; });
    const inp = await pg.evaluateHandle(() => [...document.querySelectorAll('#calcpanel input:not([data-calc-expr])')].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().top > 0 && e.getBoundingClientRect().bottom < innerHeight));
    await inp.asElement().fill('12345');
    await swipe(fin.x, fin.y, fin.x - 110, fin.y, 10, 100); await sleep(150);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': Financial: a slow drag on an input does not close');
    t(await inp.asElement().inputValue() === '12345' && await inp.asElement().evaluate((e) => e.selectionStart <= 5 && e.selectionEnd <= 5), w + ': the typed value and caret are intact after the slow drag');
    await pg.tap('[data-testid=calc-mode-fin]'); await sleep(50);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': a tap on a mode button still does not close');
    const scrolls = fin.sh > fin.ch + 1;
    if (scrolls) {
      await pg.evaluate(() => { const p = document.getElementById('calcpanel'); p.scrollTop = Math.floor((p.scrollHeight - p.clientHeight) / 2); });
      const mid = await pg.evaluate(() => document.getElementById('calcpanel').scrollTop);
      await swipe(fin.hx, 500, fin.hx, 330, 8, 20); await sleep(300);
      t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': a scrolling swipe mid-panel does not close (scrollTop ' + mid + ')');
      await pg.evaluate(() => { document.getElementById('calcpanel').scrollTop = 0; });
      await swipe(fin.hx, 300, fin.hx, 440, 8, 20); t(await gone(pg), w + ': a down-swipe at scrollTop 0 closes');
    } else {
      await swipe(fin.hx, 300, fin.hx, 440, 8, 20); t(await gone(pg), w + ': (panel does not scroll at this size) a vertical swipe closes');
    }
    await open(); await pg.click('[data-testid=calc-mode-fin]'); await sleep(350);
    if (scrolls) {
      await pg.evaluate(() => { const p = document.getElementById('calcpanel'); p.scrollTop = p.scrollHeight; });
      await swipe(fin.hx, 520, fin.hx, 340, 8, 20); t(await gone(pg), w + ': an up-swipe at the bottom of the panel closes');
      await open(); await pg.click('[data-testid=calc-mode-fin]'); await sleep(350);
    }
    const fin2 = await pg.evaluate(() => { const i = [...document.querySelectorAll('#calcpanel input:not([data-calc-expr])')].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().top > 0 && e.getBoundingClientRect().bottom < innerHeight), r = i.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await swipe(fin2.x, fin2.y, fin2.x - 120, fin2.y); t(await gone(pg), w + ': Financial: a fast swipe that starts on an input closes');
    // a second finger down cancels; text selected cancels
    await open(); await pg.click('[data-testid=calc-mode-fin]'); await sleep(350);
    await pg.evaluate(() => { const i = [...document.querySelectorAll('#calcpanel input:not([data-calc-expr])')].find((e) => e.getBoundingClientRect().width > 0); i.focus(); i.value = '98765'; i.setSelectionRange(0, 5); });
    await swipe(fin.hx, 400, fin.hx + 140, 400); await sleep(150);
    t(await pg.evaluate(() => !!document.getElementById('calcpanel')), w + ': with text selected, a swipe does not close');
    await pg.keyboard.press('Escape'); await gone(pg);
    // reopen: exactly one handler (one close, no re-open from a double toggle)
    for (let k = 0; k < 3; k++) { await open(); await pg.keyboard.press('Escape'); await gone(pg); }
    await open();
    await pg.evaluate(() => { window.__mut = { add: 0, rem: 0 }; new MutationObserver((ms) => ms.forEach((m) => { m.addedNodes.forEach((n) => n.id === 'calcpanel' && window.__mut.add++); m.removedNodes.forEach((n) => n.id === 'calcpanel' && window.__mut.rem++); })).observe(document.body, { childList: true }); });
    await swipe(Math.min(w - 20, 260), 400, Math.min(w - 20, 260) - 120, 400); t(await gone(pg), w + ': after 3 reopen cycles a swipe closes'); await sleep(500);
    const mu = await pg.evaluate(() => window.__mut);
    t(mu.rem === 1 && mu.add === 0 && !(await pg.evaluate(() => !!document.getElementById('calcpanel'))), w + ': it closed exactly once and did not toggle back open (removed ' + mu.rem + ', added ' + mu.add + ')');
    // contrast of the error text on the display gradient, every theme (>= 4.5)
    if (w === 390) {
      const res = await pg.evaluate(async () => {
        const px = (css) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1, 1); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        const cr = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
        const out = {};
        for (const th of ['oxford', 'technoir', 'clay', 'cottagecore', 'darkacademia', 'ember']) {
          document.documentElement.setAttribute('data-theme', th);
          document.querySelector('[data-testid=calc-btn]').click();
          await new Promise((r) => setTimeout(r, 450));
          document.querySelector('[data-testid=calc-mode-simple]').click(); await new Promise((r) => setTimeout(r, 400));
          const o = document.querySelector('#calcpanel .calc-disp .calc-out'); o.classList.add('err');
          const cs = getComputedStyle(o), col = px(cs.color), card = px(getComputedStyle(document.querySelector('#calcpanel .calc-disp')).getPropertyValue('--card') || '#fff');
          const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;left:0;top:0;background:var(--card)'; o.parentNode.appendChild(probe);
          const c0 = px(getComputedStyle(probe).backgroundColor); probe.style.background = 'color-mix(in srgb,var(--acc) 14%,var(--card))'; const c1 = px(getComputedStyle(probe).backgroundColor); probe.remove();
          out[th] = Math.min(cr(col, c0), cr(col, c1));
          document.querySelector('[data-testid=calc-close]').click();
          await new Promise((r) => setTimeout(r, 450));
        }
        document.documentElement.removeAttribute('data-theme');
        return out;
      });
      for (const [th, v] of Object.entries(res)) t(v >= 4.5, w + ': calculator error text contrast on the display gradient, theme ' + th + ' = ' + v.toFixed(2) + ' (>= 4.5)');
    }
    t(errs.length === 0, w + ': no page errors' + (errs.length ? ' ' + errs.join('|') : ''));
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
