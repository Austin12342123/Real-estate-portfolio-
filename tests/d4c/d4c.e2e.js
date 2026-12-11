/* D4-C e2e: D4-10 the debt-to-income limit message shows once per page; D4-11 Your month step graph (320/390/1280, text >= 12px, no sideways scroll, text alternative, contrast); D4-6 red cash flow drops card.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/d4c/d4c.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const dupPlan = () => { const rnd = lcg(7); let S; for (let i = 0; i < 40; i++) { const f = 0.2 + rnd() * 4; S = E.seedPlan(); S.houses.forEach((h) => { if (rnd() < 0.5) h.price *= f; }); S.g.dti = [30, 35, 40, 43, 50][i % 5]; S.g.cap = [40, 50, 60, 85][i % 4]; if (i % 3 === 0) S.p.cash *= rnd(); if (i === 2) return S; } return S; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const load = async (page, S) => { S.v = DATA_V; await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]); await page.goto(base + '/index.html?tl_coach=0#finances'); await page.waitForSelector('[data-testid=monthly-picture]'); };
  for (const [w, h, scheme] of [[320, 700, 'light'], [390, 852, 'dark'], [1280, 800, 'light']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await load(page, E.seedPlan());
    const g = await page.evaluate(() => { const el = document.querySelector('[data-testid=ym-steps]'); if (!el) return null; const rows = [...el.querySelectorAll('[data-testid=ym-step]')]; const txt = [...el.querySelectorAll('.ymh span, .ymh b')].map((x) => parseFloat(getComputedStyle(x).fontSize)); const tr = el.querySelector('.ymtr').getBoundingClientRect(); const card = el.closest('.card').getBoundingClientRect(); return { n: rows.length, label: el.getAttribute('aria-label'), role: el.getAttribute('role'), minFont: Math.min(...txt), trW: tr.width, cardW: card.width, vals: rows.map((r) => +r.dataset.v), scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, bars: [...el.querySelectorAll('.ymb')].map((b) => b.getBoundingClientRect().width) }; });
    ok(!!g, w + ' ' + scheme + ': Your month shows a step graph'); if (!g) { await ctx.close(); continue; }
    ok(g.n >= 7 && g.role === 'img' && /Your month as steps/.test(g.label) && /left over each month/.test(g.label), w + ': 7+ steps, role=img with a text alternative (' + g.n + ' steps)');
    ok(g.minFont >= 12, w + ': step text >= 12px (' + g.minFont + ')');
    ok(g.scrollW <= g.innerW + 1 && g.trW > 150 * (w < 400 ? 1 : 1), w + ': no sideways scroll, bars fit (track ' + Math.round(g.trW) + 'px)');
    const E0 = E.finance(E.seedPlan(), E.plan(E.seedPlan())).kpis;
    ok(Math.abs(g.vals[g.vals.length - 1] - Math.round(E0.net0)) <= 1 && Math.abs(g.vals.slice(0, -1).reduce((a, b) => a + b, 0) - E0.net0) < 7, w + ': the steps add up to the engine left-over (' + g.vals[g.vals.length - 1] + ' = ' + Math.round(E0.net0) + ')');
    const col = await page.evaluate(() => { const px = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m; }; const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }; const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); }; const bg = px(getComputedStyle(document.querySelector('[data-testid=cf-jumps]')).backgroundColor); const bad = document.querySelector('[data-testid=cf-jump] b.bad'); const mut = document.querySelector('[data-testid=ym-steps] .ymh span'); return { n: document.querySelectorAll('[data-testid=cf-jump]').length, bad: bad ? cr(px(getComputedStyle(bad).color), bg) : 0, mut: cr(px(getComputedStyle(mut).color), bg), badFont: bad ? parseFloat(getComputedStyle(bad).fontSize) : 0 }; });
    ok(col.n >= 5, w + ': the sample plan lists red cash flow drops (' + col.n + ')');
    ok(col.bad >= 4.5 && col.mut >= 4.5, w + ' ' + scheme + ': contrast red drop ' + col.bad.toFixed(2) + ', step label ' + col.mut.toFixed(2) + ' >= 4.5');
    const j = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cf-jump]')].map((x) => x.textContent));
    ok(j.every((t) => /you buy|sold|rent or loan|job|manager|extra|living|debt/i.test(t) && /\d+%/.test(t)), w + ': every drop carries a plain reason and its percent');
    ok(errs.length === 0, w + ': no page errors ' + errs.join('|'));
    if (w === 320) await page.locator('[data-testid=ym-steps]').screenshot({ path: '/tmp/claude-0/s/028646912559/scratchpad/ym-' + scheme + '.png' });
    await ctx.close();
  }
  /* D4-10: the debt-to-income limit shows once on every page that carries it */
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 852 } }), page = await ctx.newPage(), S = dupPlan();
    await load(page, S);
    const c = await page.evaluate(() => [...document.querySelectorAll('#app .rsn, #app .warnbox, #app .note, #app .fixes li')].filter((e) => !e.querySelector('.rsn,.warnbox,.note')).map((e) => e.textContent.trim()).filter((t) => /debt-to-income|debt payments reach/i.test(t) && /\(limit \d+%\)/.test(t)));
    ok(c.length === 1, 'D4-10: the debt-to-income limit message shows once on Finances (' + c.length + ')'); if (c.length !== 1) console.log(c);
    const dup = await page.evaluate(() => { const m = {}; document.querySelectorAll('#app .rsn, #app .warnbox').forEach((e) => { const t = e.textContent.trim(); m[t] = (m[t] || 0) + 1; }); return Object.entries(m).filter(([, n]) => n > 1); });
    ok(dup.length === 0, 'D4-10: no identical warning appears twice on Finances');
    for (const rt of ['', 'order', 'settings']) { await page.goto(base + '/index.html?tl_coach=0#' + rt); await page.reload(); await page.waitForTimeout(500); const d = await page.evaluate(() => { const m = {}; document.querySelectorAll('#app .warnbox, #app .rsn, #app .chkflag').forEach((e) => { if (!e.getClientRects().length) return; const t = e.textContent.trim(); m[t] = (m[t] || 0) + 1; }); return Object.entries(m).filter(([, n]) => n > 1).map(([t]) => t.slice(0, 80)); }); ok(d.length === 0, 'D4-10: no identical warning twice on #' + rt + (d.length ? ' ' + d.join(' | ') : '')); }
    await ctx.close(); }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
