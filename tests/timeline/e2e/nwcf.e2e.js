/* D4-13 e2e: (1) the Timeline runs 10 years past the end of the plan; (2) hovering or dragging the net worth line (Timeline and Home) reads the cash flow a month at that point, the engine's own figure (E.nwAtMonth); (3) the chart words are 12px page text that never overlap or get cut off.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/timeline/e2e/nwcf.e2e.js   (V4=<dir> to test another build) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = process.env.V4 || path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const money = (n) => { const a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + Math.round(a).toLocaleString('en-US'); };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
  const basePl = E.planIn(S, 'today', 0), wide = E.planWide ? E.planWide(S, 'today', 0, basePl) : basePl;
  const planM = basePl.planM, lastBuy = Math.max(...S.houses.map((h) => basePl.purchase[h.id]).filter(isFinite));
  for (const [w, h] of [[320, 640], [393, 852], [1280, 900]]) {
    const tag = w + ': ';
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    const sweep = async (sel, pl, label) => {
      const sv = page.locator(sel + ' svg.nw').first();
      await sv.scrollIntoViewIfNeeded();
      const bb = await sv.boundingBox();
      const T = +(await sv.getAttribute('data-t'));
      const seen = [];
      for (const f of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        await page.mouse.move(bb.x + bb.width * f, bb.y + bb.height / 2);
        const tip = await page.locator('#nwtip').innerText();
        const cf = await page.locator('[data-testid=nw-tip-cf]').innerText().catch(() => '');
        const t = Math.max(0, Math.min(T, Math.round(((bb.width * f / (bb.width / 340)) / 340 * 340 - 10) / 320 * T)));
        const want = E.nwAtMonth(S, pl, t).cf;
        seen.push([t, cf, money(want)]);
        const num = /([+−])\$([\d,]+)\/mo/.exec(cf);
        const got = num ? (num[1] === '−' ? -1 : 1) * +num[2].replace(/,/g, '') : NaN;
        ok(num && Math.abs(got - Math.round(want)) <= Math.max(1500, Math.abs(want) * 0.02), tag + label + ' hover at ' + f + ' (month ~' + t + ') shows engine cash flow ' + money(want) + ' (tip: ' + cf + ')');
      }
      /* drag: press, move, the readout follows */
      await page.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height / 2); await page.mouse.down();
      await page.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height / 2, { steps: 4 });
      const t1 = await page.locator('#nwtip').innerText(); await page.mouse.up();
      ok(/Cash flow/.test(t1), tag + label + ' drag reads cash flow too');
      /* chart words */
      const words = await page.evaluate((s) => {
        const wrap = document.querySelector(s + ' .chartwrap'), wr = wrap.getBoundingClientRect();
        const sp = [...wrap.querySelectorAll('.axl span')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, t0: r.top, b: r.bottom, fs: parseFloat(getComputedStyle(e).fontSize) }; });
        return { n: sp.length, svgText: wrap.querySelectorAll('svg text').length, minFs: Math.min(...sp.map((q) => q.fs)), wl: wr.left, wr: wr.right, wt: wr.top, wb: wr.bottom, sp, vw: innerWidth };
      }, sel);
      ok(words.n >= 3 && words.svgText === 0, tag + label + ' chart words are page text (' + words.n + ' words, ' + words.svgText + ' svg texts)');
      ok(words.minFs >= 12, tag + label + ' chart words at least 12px (' + words.minFs + ')');
      let over = 0, cut = 0;
      words.sp.forEach((a, i) => { if (a.l < words.wl - 0.5 || a.r > words.wr + 0.5 || a.t0 < words.wt - 0.5 || a.b > words.wb + 0.5 || a.l < 0 || a.r > words.vw) cut++; words.sp.slice(i + 1).forEach((b) => { if (a.l < b.r && b.l < a.r && a.t0 < b.b && b.t0 < a.b) over++; }); });
      ok(over === 0, tag + label + ' chart words do not overlap (' + over + ')');
      ok(cut === 0, tag + label + ' chart words are not cut off (' + cut + ')');
      return T;
    };
    /* Timeline */
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=timeline-link]');
    await page.click('[data-testid=timeline-link]');
    await page.waitForSelector('[data-testid=timeline-page]');
    const clock = await page.evaluate(() => 0);
    const rows = await page.locator('[data-testid=tl-year]').evaluateAll((els) => els.map((e) => +e.getAttribute('data-tl-year')));
    const y0 = rows[0], lastYear = rows[rows.length - 1];
    const yearOfM = (m) => { const d = new Date(); return d.getFullYear() + Math.floor((d.getMonth() + m) / 12); };
    ok(lastYear >= yearOfM(Math.max(lastBuy, planM)) + 10, tag + 'Timeline last year ' + lastYear + ' is 10 years past the plan end and the last buy (' + (yearOfM(Math.max(lastBuy, planM)) + 10) + ')');
    const T = await sweep('[data-testid=tl-networth]', wide, 'Timeline');
    ok(T >= planM + 120, tag + 'Timeline chart runs ' + T + ' months, at least plan end ' + planM + ' + 120');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no sideways scroll on the Timeline');
    await page.screenshot({ path: '/tmp/nwcf-tl-' + w + '.png' });
    /* Home */
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('svg.nw');
    /* Home timeline bars: the axis runs 10 years past the longest bar */
    const ends = basePl.rows.filter((x) => x.ok).map((x) => x.end), maxEnd = Math.max(12, ...ends);
    const dots = await page.locator('[data-testid=timeline] .dot').evaluateAll((els) => els.map((e) => parseFloat(e.style.left)));
    const wantPct = (maxEnd / ((maxEnd + 120) * 1.06)) * 100;
    ok(dots.length > 0 && Math.abs(Math.max(...dots) - wantPct) < 0.2, tag + 'Home timeline: the longest line ends at ' + wantPct.toFixed(1) + '% so the axis has 10 years after it (dot at ' + Math.max(...dots).toFixed(1) + '%)');
    const T2 = await sweep('#app', basePl, 'Home');
    ok(T2 <= Math.max(12, Math.min(basePl.T, planM)), tag + 'Home chart is unchanged in length (' + T2 + ')');
    await page.screenshot({ path: '/tmp/nwcf-home-' + w + '.png' });
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(';'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
