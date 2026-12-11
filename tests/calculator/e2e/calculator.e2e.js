/* RN1 e2e: node tests/calculator/e2e/calculator.e2e.js <v4 dir>. Header tabs, Settings title, calculator (math, loan payment, Escape), at 320/390/768/1280. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.NODE_PATH.split(':')[0] + '/playwright');
const dir = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const p = path.join(dir, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', mime[path.extname(p)] || 'text/plain'); r.end(b); } }); });
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }); let fails = 0;
  const t = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
  for (const w of [320, 390, 768, 1280]) {
    const pg = await (await b.newContext({ viewport: { width: w, height: 800 } })).newPage();
    await pg.goto(base + '/index.html'); await pg.waitForSelector('[data-testid=page-tabs]');
    const inMast = await pg.evaluate(() => !!document.querySelector('.mast [data-testid=page-tabs]') && document.documentElement.scrollWidth <= innerWidth);
    t(inMast, w + ': page tabs are inside the header, no sideways scroll');
    t((await pg.textContent('[data-testid=finances-link]')).includes('Finances'), w + ': Finances button keeps its label');
    await pg.click('[data-testid=calc-btn]'); await pg.fill('[data-calc-expr]', '650*3');
    t(/1,950/.test(await pg.textContent('[data-testid=calc-out]')), w + ': 650*3 = 1,950');
    await pg.click('[data-calc-key="+"]'); await pg.click('[data-calc-key="5"]'); await pg.click('[data-calc-key="="]');
    t((await pg.inputValue('[data-calc-expr]')) === '1955', w + ': keypad + and = give 1955');
    const nav = await pg.evaluate(() => { location.hash = '#assumptions'; return 1; }); await pg.waitForTimeout(200);
    t(!!(await pg.$('#calcpanel')) && (await pg.inputValue('[data-calc-expr]')) === '1955', w + ': the calculator and its sum survive going to another page');
    t(/Settings/.test(await pg.textContent('.top h2')), w + ': the settings page is titled Settings');
    await pg.click('[data-testid=calc-mode-fin]'); await pg.click('[data-testid=calc-tool-lo]');
    const ins = pg.locator('[data-calc-lo]'); await ins.nth(0).fill('250000'); await ins.nth(1).fill('6.5'); await ins.nth(2).fill('30');
    t(/\$1,580 a month/.test(await pg.textContent('[data-testid=calc-out]')), w + ': loan payment $250,000 at 6.5% for 30 years = $1,580 a month');
    const tall = await pg.evaluate(() => [...document.querySelectorAll('#calcpanel button')].every((x) => x.getBoundingClientRect().height >= 43.5));
    t(tall, w + ': every calculator button is at least 44px tall');
    await pg.keyboard.press('Escape'); await pg.waitForSelector('#calcpanel', { state: 'detached', timeout: 2000 }).catch(() => {}); t(!(await pg.$('#calcpanel')), w + ': Escape closes the calculator');
  }
  await b.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
