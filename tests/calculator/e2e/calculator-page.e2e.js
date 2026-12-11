/* CAL2 e2e: node tests/calculator/e2e/calculator-page.e2e.js <v4 dir>. The calculator as its own page: opens out of the header button, covers everything under the header, three modes, keyboard, focus, reduced motion, 320px. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.NODE_PATH.split(':')[0] + '/playwright');
const dir = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const p = path.join(dir, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', mime[path.extname(p)] || 'text/plain'); r.end(b); } }); });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  const open = async (opt, w) => { const ctx = await b.newContext(Object.assign({ viewport: { width: w || 390, height: 760 } }, opt)); const pg = await ctx.newPage(); await pg.goto(base + '/index.html?tl_coach=0'); await pg.waitForSelector('[data-testid=calc-btn]'); return pg; };
  const out = (pg) => pg.textContent('[data-testid=calc-out]');
  const settled = (pg) => pg.waitForFunction(() => { const e = document.getElementById('calcpanel'); return e && e.getAnimations().length === 0; });
  for (const w of [320, 390, 1280]) {
    const pg = await open({}, w);
    t(await pg.evaluate(() => { const s = document.querySelector('[data-testid=calc-btn] svg'); return !!s && s.querySelectorAll('rect').length >= 2 && !document.querySelector('[data-testid=calc-btn]').textContent.trim(); }), w + ': the header button is a calculator icon (svg, no "=" text)');
    t(await pg.evaluate(() => { const r = document.querySelector('[data-testid=calc-btn]').getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5 && document.querySelector('[data-testid=calc-btn]').getAttribute('aria-label') === 'Calculator'; }), w + ': button is 44px+ with an aria-label');
    await pg.click('[data-testid=calc-btn]');
    t(await pg.evaluate(() => document.getElementById('calcpanel').getAnimations().length > 0), w + ': opening animates (clip-path/transform)');
    await settled(pg);
    const g = await pg.evaluate(() => { const p = document.getElementById('calcpanel').getBoundingClientRect(), h = document.querySelector('.mast').getBoundingClientRect(), cs = getComputedStyle(document.getElementById('calcpanel')); return { top: p.top, hb: h.bottom, left: p.left, right: p.right, bottom: p.bottom, iw: innerWidth, ih: innerHeight, clip: cs.clipPath, op: cs.opacity, tr: cs.transform, lock: getComputedStyle(document.body).overflow, exp: document.querySelector('[data-testid=calc-btn]').getAttribute('aria-expanded') }; });
    t(Math.abs(g.top - g.hb) <= 1 && g.left === 0 && g.right === g.iw && g.bottom === g.ih, w + ': after opening it covers the whole screen under the header (top ' + g.top + ' = header bottom ' + g.hb + ')');
    t(g.clip === 'none' && g.op === '1' && (g.tr === 'none' || g.tr === 'matrix(1, 0, 0, 1, 0, 0)'), w + ': animation end state is clean (no clip, opacity 1, no transform)');
    t(g.lock === 'hidden' && g.exp === 'true', w + ': background scroll locked, button aria-expanded=true');
    t(await pg.evaluate(() => document.activeElement && document.activeElement.closest('#calcpanel') !== null), w + ': focus moved into the calculator');
    t(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('calcpanel').scrollWidth <= innerWidth), w + ': no sideways scroll');
    t(await pg.evaluate(() => [...document.querySelectorAll('#calcpanel button,#calcpanel input')].every((x) => x.getBoundingClientRect().height >= 43.5)), w + ': every control 44px+ (simple)');
    await pg.click('[data-testid=calc-close]'); await pg.waitForSelector('#calcpanel', { state: 'detached' });
    t(await pg.evaluate(() => document.activeElement === document.querySelector('[data-testid=calc-btn]') && getComputedStyle(document.body).overflow !== 'hidden'), w + ': Close returns focus to the button and unlocks scrolling');
    await pg.close();
  }
  { /* simple + keyboard */
    const pg = await open({}); await pg.click('[data-testid=calc-btn]'); await settled(pg);
    await pg.fill('[data-calc-expr]', '0.1+0.2'); t((await out(pg)).includes('0.3') && !/0\.30/.test(await out(pg)), 'simple: 0.1+0.2 shows 0.3 (' + (await out(pg)) + ')');
    await pg.click('[data-calc-key="C"]');
    await pg.keyboard.type('2+3*4'); await pg.keyboard.press('Enter');
    t((await pg.inputValue('[data-calc-expr]')) === '14' && /2\+3×4 =/.test(await pg.textContent('[data-calc-hist]')), 'keyboard: 2+3*4 Enter gives 14 and the history line');
    await pg.keyboard.press('Backspace'); t((await pg.inputValue('[data-calc-expr]')) === '1', 'keyboard: Backspace deletes a digit');
    await pg.click('[data-calc-key="C"]'); for (const k of ['5', '/', '0', '=']) await pg.click(`[data-calc-key="${k}"]`);
    t(/divide by zero/i.test(await out(pg)), 'simple: 5/0 shows "Cannot divide by zero" (' + (await out(pg)) + ')');
    await pg.click('[data-calc-key="C"]'); for (const k of ['2', '0', '0', '+', '1', '0', '%']) await pg.click(`[data-calc-key="${k}"]`); t(/220/.test(await out(pg)), 'simple: 200+10% = 220');
    await pg.click('[data-calc-key="C"]'); await pg.click('[data-calc-key="7"]'); await pg.click('[data-calc-key="S"]'); t((await pg.inputValue('[data-calc-expr]')) === '−7', 'simple: ± makes -7');
    await pg.focus('[data-testid=calc-close]'); await pg.keyboard.press('Escape'); await pg.waitForSelector('#calcpanel', { state: 'detached' });
    t(await pg.evaluate(() => document.activeElement === document.querySelector('[data-testid=calc-btn]')), 'Escape closes and focus is back on the button');
    await pg.close();
  }
  { /* scientific */
    const pg = await open({}); await pg.click('[data-testid=calc-btn]'); await settled(pg); await pg.click('[data-testid=calc-mode-sci]');
    const ev = async (x, want, label) => { await pg.click('[data-calc-key="C"]'); await pg.fill('[data-calc-expr]', x); await pg.click('[data-calc-key="="]'); const v = await pg.inputValue('[data-calc-expr]'); t(v === want, 'scientific: ' + (label || x) + ' = ' + want + ' (got ' + v + ')'); };
    await ev('2+3*4^2', '50'); await ev('(1+2)*3', '9'); await ev('sqrt(16)', '4'); await ev('5!', '120'); await ev('sin(30)', '0.5'); await ev('log(1000)', '3');
    await pg.click('[data-calc-key="DEG"]'); await ev('cos(pi)', '-1', 'cos(pi) in radians');
    await pg.click('[data-calc-key="C"]'); for (const k of ['sqrt(', '9', ')']) await pg.click(`[data-calc-key="${k}"]`); t(/3/.test(await out(pg)), 'scientific: the √ key builds sqrt(9) = 3');
    await pg.click('[data-calc-key="="]'); await pg.click('[data-calc-key="M+"]'); await pg.click('[data-calc-key="C"]'); await pg.click('[data-calc-key="MR"]'); t((await pg.inputValue('[data-calc-expr]')) === '3', 'scientific: M+ then MR recalls 3');
    await pg.click('[data-calc-key="MC"]'); t(!/M/.test(await pg.textContent('[data-calc-ind]')), 'scientific: MC clears the memory flag');
    t(await pg.evaluate(() => [...document.querySelectorAll('#calcpanel button,#calcpanel input')].every((x) => x.getBoundingClientRect().height >= 43.5) && document.documentElement.scrollWidth <= innerWidth), 'scientific at 390: controls 44px+, no sideways scroll');
    await pg.close();
  }
  { /* financial + remembered mode */
    const pg = await open({}, 320); await pg.click('[data-testid=calc-btn]'); await settled(pg); await pg.click('[data-testid=calc-mode-fin]');
    await pg.fill('[data-calc-tvm=n]', '360'); await pg.fill('[data-calc-tvm=iy]', '6'); await pg.fill('[data-calc-tvm=pv]', '300000'); await pg.fill('[data-calc-tvm=fv]', '0'); await pg.click('[data-testid=calc-cpt-pmt]');
    t(/1,798\.65/.test(await out(pg)) && (await pg.inputValue('[data-calc-tvm=pmt]')) === '-1798.65', 'financial: 30 years, 6%, $300,000 gives PMT -1,798.65 (' + (await out(pg)) + ')');
    await pg.click('[data-testid=calc-cpt-pv]'); t(/300,000\.00/.test(await out(pg)) || /299,99/.test(await out(pg)), 'financial: PV computed back from that payment is about $300,000');
    for (const [k, v] of [['n', '10'], ['iy', '5'], ['pv', '-1000'], ['pmt', '0']]) await pg.fill(`[data-calc-tvm=${k}]`, v); await pg.fill('[data-calc-tvm=ppy]', '1'); await pg.click('[data-testid=calc-cpt-fv]');
    t(/1,628\.89/.test(await out(pg)), 'financial: $1000 at 5% for 10 years grows to 1,628.89 (' + (await out(pg)) + ')');
    await pg.click('[data-testid=calc-tool-cf]'); const ins = pg.locator('[data-calc-cf]'); await ins.nth(0).fill('-1000'); await ins.nth(1).fill('300'); await ins.nth(2).fill('400'); await pg.click('[data-testid=calc-cf-add]'); await pg.keyboard.type('500'); await pg.fill('[data-calc-cfr]', '8');
    t(/17\.63/.test(await out(pg)) && /IRR: 8\.8963%/.test(await out(pg)), 'financial: NPV at 8% = $17.63 and IRR = 8.8963% (' + (await out(pg)).replace(/\s+/g, ' ') + ')');
    await pg.click('[data-calc-cfdel="3"]'); t((await pg.locator('[data-calc-cf]').count()) === 3, 'financial: a cash-flow row can be removed');
    await pg.click('[data-testid=calc-tool-gr]'); await pg.fill('[data-calc-gr=a]', '100'); await pg.fill('[data-calc-gr=b]', '200'); await pg.fill('[data-calc-gr=y]', '5'); await pg.fill('[data-calc-gr=c]', '80'); await pg.fill('[data-calc-gr=d]', '100');
    t(/14\.8698%/.test(await out(pg)) && /\+25%/.test(await pg.textContent('[data-testid=calc-out-2]')), 'financial: CAGR 14.8698% and percent change +25%');
    await pg.click('[data-testid=calc-tool-ii]'); await pg.fill('[data-calc-ii=p]', '1000'); await pg.fill('[data-calc-ii=r]', '5'); await pg.fill('[data-calc-ii=y]', '10');
    t(/Simple interest: \$500\.00/.test(await out(pg)) && /Compound interest: \$628\.89/.test(await out(pg)), 'financial: simple $500.00 and compound $628.89 interest');
    t(await pg.evaluate(() => [...document.querySelectorAll('#calcpanel button,#calcpanel input')].filter((x) => !x.disabled).every((x) => x.getBoundingClientRect().height >= 43.5) && document.documentElement.scrollWidth <= innerWidth && document.getElementById('calcpanel').scrollWidth <= innerWidth), 'financial at 320: controls 44px+, no sideways scroll');
    await pg.click('[data-testid=calc-close]'); await pg.waitForSelector('#calcpanel', { state: 'detached' }); await pg.click('[data-testid=calc-btn]'); await settled(pg);
    t(await pg.evaluate(() => document.querySelector('[data-calc-mode=fin]').getAttribute('aria-selected') === 'true'), 'the last mode (Financial) is remembered');
    await pg.close();
  }
  { /* reduced motion: a plain short fade, same end state */
    const pg = await open({ reducedMotion: 'reduce' }); await pg.click('[data-testid=calc-btn]');
    const a = await pg.evaluate(() => { const an = document.getElementById('calcpanel').getAnimations()[0]; const k = an ? an.effect.getKeyframes() : []; return { n: k.length, clip: k.some((f) => f.clipPath && f.clipPath !== 'auto'), tr: k.some((f) => f.transform && f.transform !== 'none'), d: an ? an.effect.getTiming().duration : 0 }; });
    t(a.n === 2 && !a.clip && !a.tr && a.d <= 150, 'reduced motion: opening is only a short fade (' + JSON.stringify(a) + ')');
    await settled(pg); t(await pg.evaluate(() => getComputedStyle(document.getElementById('calcpanel')).opacity === '1'), 'reduced motion: ends fully visible');
    await pg.keyboard.press('Escape'); await pg.waitForSelector('#calcpanel', { state: 'detached' }); await pg.close();
  }
  await b.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
