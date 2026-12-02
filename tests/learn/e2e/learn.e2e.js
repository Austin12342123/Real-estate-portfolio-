/* L1 Learn e2e. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/learn/e2e/learn.e2e.js [shotDir]
   Serves prototype/v4 (read-only). At 320, 393 and 1280 px, light and dark: Learn is reached from a Settings row (no tab, no Home card), sections start collapsed,
   one-question check marks a lesson done, progress survives a reload (IndexedDB meta.learn.done), tag filter, word search, links open in a new tab with rel=noopener,
   works offline, targets >= 44px, inputs 16px, no text under 12px, no sideways scroll, portfolio untouched. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const LEARN = require(path.resolve(__dirname, '../../../data/learn.json'));
const SHOTS = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const mod = LEARN.course.modules[0];
  for (const [w, h] of [[320, 640], [393, 852], [1280, 900]]) for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ' ' + scheme + ': ';
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    await page.goto(base + '/index.html?y=' + Math.random());
    await page.waitForSelector('[data-testid=lowest-cash], .kpi, #app > *');
    /* no main tab, no Home card */
    const homeText = (await page.locator('#app').innerText()).toLowerCase();
    ok(!/\blearn\b/.test(homeText) && (await page.locator('[data-testid=learn-row]').count()) === 0, tag + 'Home has no Learn tab or card');
    /* entry from Settings */
    await page.goto(base + '/index.html?y=' + Math.random() + '#assumptions');
    await page.waitForSelector('[data-testid=learn-row]');
    const row = await page.locator('[data-testid=learn-row]').boundingBox();
    ok(row.height >= 44, tag + 'Settings row is a 44px target');
    await page.click('[data-testid=learn-row]');
    await page.waitForSelector('[data-testid=learn-progress]');
    ok(page.url().endsWith('#learn'), tag + 'route is #learn');
    ok((await page.locator('[data-testid=learn-progress]').innerText()).startsWith('0 of ' + LEARN.course.modules.length), tag + 'starts at 0 done');
    const heads = await page.locator('.sec.cs[data-coll^=lrn-]').evaluateAll((b) => b.map((x) => x.getAttribute('aria-expanded')));
    ok(heads.length === LEARN.course.modules.length + 2 && heads.every((x) => x === 'false'), tag + 'every section starts collapsed (' + heads.length + ')');
    /* open lesson 1, wrong then right answer */
    await page.click('[data-coll="lrn-m-' + mod.id + '"]');
    ok((await page.locator('[data-testid=learn-module] li').count()) >= mod.keyPoints.length && (await page.locator('[data-testid=learn-module] .chip[data-lrn-term]').count()) === mod.vocab.length, tag + 'key points and word chips shown');
    const wrong = mod.check.choices.findIndex((_, i) => i !== mod.check.answer);
    await page.click('[data-lrn-ans="' + mod.id + ':' + wrong + '"]');
    ok((await page.locator('[data-testid=learn-result]').innerText()).startsWith('Not quite') && (await page.locator('[data-testid=learn-progress]').innerText()).startsWith('0 of'), tag + 'wrong answer: not done');
    await page.click('[data-lrn-ans="' + mod.id + ':' + mod.check.answer + '"]');
    ok((await page.locator('[data-testid=learn-progress]').innerText()).startsWith('1 of'), tag + 'right answer: 1 done');
    await page.click('[data-lrn-term="' + mod.vocab[0] + '"]');
    ok((await page.locator('[data-testid=learn-term]').count()) === 1, tag + 'word chip shows its meaning');
    /* resources */
    await page.click('[data-coll=lrn-res]');
    const all = await page.locator('#lrn-board [data-testid=learn-link]').count();
    await page.click('[data-lrn-tag=podcast]');
    const pod = await page.locator('#lrn-board [data-testid=learn-link]').count();
    ok(pod > 0 && pod < all && pod === LEARN.board.filter((b) => b.tags.includes('podcast')).length, tag + 'tag filter (' + pod + ' of ' + all + ')');
    const rels = await page.locator('[data-testid=learn-link]').evaluateAll((a) => a.map((x) => [x.target, x.rel, x.href.startsWith('https://')]));
    ok(rels.length > 0 && rels.every(([t, r, s]) => t === '_blank' && /noopener/.test(r) && s), tag + 'links: new tab, rel=noopener, https');
    /* words */
    await page.click('[data-coll=lrn-words]');
    const total = await page.locator('#lrn-words [data-testid=learn-term]').count();
    ok(total === LEARN.vocab.length, tag + 'all ' + total + ' words listed');
    await page.fill('#lrn-q', 'dscr');
    const hit = await page.locator('#lrn-words [data-testid=learn-term]').count();
    ok(hit >= 1 && hit < total && (await page.evaluate(() => document.activeElement.id)) === 'lrn-q', tag + 'search narrows and keeps focus (' + hit + ')');
    await page.fill('#lrn-q', 'zzzzqq');
    ok((await page.locator('[data-testid=learn-noterm]').count()) === 1, tag + 'no match message');
    await page.fill('#lrn-q', '');
    /* layout */
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), tag + 'no sideways scroll');
    const small = await page.evaluate(() => { const bad = []; document.querySelectorAll('#app button,#app input').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && r.height && r.height < 44 && !b.classList.contains('ic')) bad.push(b.className + ':' + Math.round(r.height)); }); return bad; });
    ok(small.length === 0, tag + 'buttons and inputs >= 44px ' + small.slice(0, 3).join(','));
    ok((await page.locator('#lrn-q').evaluate((i) => parseFloat(getComputedStyle(i).fontSize))) >= 16, tag + 'search input 16px');
    const tiny = await page.evaluate(() => { let n = 0; document.querySelectorAll('#app *').forEach((e) => { if (e.childNodes.length && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) n++; }); return n; });
    ok(tiny === 0, tag + 'no text under 12px');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/learn-${w}-${scheme}.png`, fullPage: true });
    /* progress survives reload and offline use */
    await page.evaluate(() => window.__app.whenSaved());
    await page.reload(); await page.waitForSelector('[data-testid=learn-progress]');
    ok((await page.locator('[data-testid=learn-progress]').innerText()).startsWith('1 of'), tag + 'progress survives reload');
    ok((await page.locator('.sec.cs[data-coll^=lrn-]').evaluateAll((b) => b.every((x) => x.getAttribute('aria-expanded') === 'false'))), tag + 'open state is not stored (collapsed again)');
    ok((await page.locator('[data-testid=learn-module][data-done=true]').count()) === 1 && (await page.locator('[data-testid=learn-module][data-done=true]').innerText()).includes('✓'), tag + 'lesson 1 shows done');
    await ctx.setOffline(true);
    await page.click('[data-coll="lrn-m-' + mod.id + '"]');
    ok((await page.locator('[data-testid=learn-q]').count()) === 1, tag + 'works offline');
    await ctx.setOffline(false);
    await page.click('[data-testid=learn-undone]');
    ok((await page.locator('[data-testid=learn-progress]').innerText()).startsWith('0 of'), tag + 'mark as not done');
    /* portfolio untouched; Back returns to Settings */
    const st = JSON.parse(await page.evaluate(() => localStorage.getItem('rep-v4')) || 'null');
    ok(!st || (st.houses.length === S.houses.length), tag + 'portfolio untouched');
    await page.click('.top .ic');
    await page.waitForSelector('[data-testid=learn-row]');
    ok(page.url().endsWith('#assumptions'), tag + 'Back returns to Settings');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
