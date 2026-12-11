/* D4-15 / D4-17 / D4-12 e2e (Austin Dec 4 list).
   D4-15 scroll jump on drop: after dropping an asset on the Timeline or in the Buy order, the page keeps its scroll position.
   D4-17 Back keeps state: Back from an asset page / sub-page returns with the same sections open/closed and the same scroll position.
   D4-12 drag re-flow: the dropped asset stays pinned where dropped (buyIn set), the others re-flow around it, boxes glide (short CSS transition, none under prefers-reduced-motion).
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/d4a/d4a.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(process.env.V4 || path.join(__dirname, '../../prototype/v4'));
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [390, 700], [1280, 900]]) {
    const t = w + ': ';
    const ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const seed = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; return S; };
    const open = async (hash) => { await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]); await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + (hash || '')); await page.waitForSelector('#app *'); };
    const sy = () => page.evaluate(() => Math.round(window.scrollY));
    /* ---- D4-15 Timeline drop keeps scroll ---- */
    await open('#timeline'); await page.waitForSelector('[data-testid=tl-box]');
    await page.evaluate((hh) => { const b = document.querySelectorAll('[data-testid=tl-box][data-tl-drag]')[3]; window.scrollTo(0, Math.max(0, Math.round(b.getBoundingClientRect().top + scrollY - hh * 0.4))); }, h); await sleep(250);
    const s0 = await sy();
    const boxes = page.locator('[data-testid=tl-box][data-tl-drag]'); let idx = -1;
    for (let i = 0; i < await boxes.count(); i++) { const b = await boxes.nth(i).boundingBox(); if (b && b.y > 60 && b.y + b.height < h - 60 && b.x >= 0 && b.x + b.width <= w && await boxes.nth(i).evaluate((el, [x, y]) => document.elementFromPoint(x, y) === el || el.contains(document.elementFromPoint(x, y)), [b.x + b.width / 2, b.y + b.height / 2])) { idx = i; break; } }
    ok((s0 > 100 || (await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)) < 120) && idx >= 0, t + 'timeline scrolled (' + s0 + ') with a box in view');
    const before = await page.evaluate(() => window.__app.state.houses.map((x) => x.buyIn || 0));
    const bb = await boxes.nth(idx).boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await sleep(250);
    const targetY = Math.min(h - 40, bb.y + bb.height / 2 + 110);
    for (let i = 1; i <= 8; i++) { await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + (targetY - bb.y - bb.height / 2) * i / 8); await sleep(25); }
    await page.mouse.up(); await sleep(60);
    const gliding = await page.evaluate(() => [...document.querySelectorAll('.tlp .box')].filter((b) => { const m = getComputedStyle(b).transform; return m && m !== 'none'; }).length);
    await sleep(700);
    const s1 = await sy();
    const toast = (await page.locator('[data-testid=tl-toast]').count()) ? await page.locator('[data-testid=tl-toast]').innerText() : '';
    ok(/moved to|cannot be bought/.test(toast), t + 'the drop was handled (' + toast.slice(0, 70) + ')');
    ok(Math.abs(s1 - s0) <= 2, t + 'D4-15 Timeline: scroll kept after the drop (' + s0 + ' -> ' + s1 + ')');
    /* D4-12 pinned + re-flow + glide */
    if (/moved to/.test(toast)) {
      const after = await page.evaluate(() => window.__app.state.houses.map((x) => x.buyIn || 0));
      ok(after.filter((v, i) => v !== before[i]).length === 1 && after.some((v, i) => v > 0 && before[i] !== v), t + 'D4-12 only the dropped asset got a date (pinned): ' + JSON.stringify(after.filter((v, i) => v !== before[i])));
    }
    if (/moved to/.test(toast)) ok(gliding > 0, t + 'D4-12 the re-flowing boxes are mid-glide right after the drop (' + gliding + ' boxes moving)');
    const tr = await page.evaluate(() => { const b = document.querySelector('[data-testid=tl-box]'); return getComputedStyle(b).transitionProperty + '|' + getComputedStyle(b).transitionDuration; });
    ok(/(top|all|transform)/.test(tr.split('|')[0]) && !/^0s/.test(tr.split('|')[1]), t + 'D4-12 boxes glide (CSS transition on position): ' + tr);
    await ctx.close();
    const rctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }), rp = await rctx.newPage();
    await rp.goto(base + '/manifest.webmanifest?x=' + Math.random()); await rp.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]); await rp.goto(base + '/index.html?tl_coach=0#timeline'); await rp.waitForSelector('[data-testid=tl-box]');
    const rtr = await rp.evaluate(() => { const cs = getComputedStyle(document.querySelector('[data-testid=tl-box]')); return cs.transitionDuration; });
    ok(/^0s(, 0s)*$/.test(rtr), t + 'D4-12 prefers-reduced-motion: no glide (' + rtr + ')'); await rctx.close();
    /* ---- D4-15 Buy order drop keeps scroll ---- */
    const c2 = await browser.newContext({ viewport: { width: w, height: h } }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(String(e)));
    await p2.goto(base + '/manifest.webmanifest?x=' + Math.random()); await p2.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]); await p2.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#order'); await p2.waitForSelector('[data-testid=order-row]');
    await p2.evaluate(() => window.scrollTo(0, 220)); await sleep(150);
    const o0 = await p2.evaluate(() => Math.round(window.scrollY));
    const rows = p2.locator('[data-testid=order-handle]'); let ri = -1;
    for (let i = 0; i < await rows.count(); i++) { const b = await rows.nth(i).boundingBox(); if (b && b.y > 80 && b.y + b.height + 40 < h) { ri = i; break; } }
    const nm0 = await p2.evaluate(() => [...document.querySelectorAll('[data-testid=order-name]')].map((e) => e.textContent.trim()));
    const rb = await rows.nth(ri).boundingBox();
    await p2.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2); await p2.mouse.down();
    for (let i = 1; i <= 10; i++) { await p2.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2 + i * 24); await sleep(25); }
    await p2.mouse.up(); await sleep(600);
    const o1 = await p2.evaluate(() => Math.round(window.scrollY)), nm1 = await p2.evaluate(() => [...document.querySelectorAll('[data-testid=order-name]')].map((e) => e.textContent.trim()));
    ok(o0 > 100 && JSON.stringify(nm0) !== JSON.stringify(nm1), t + 'Buy order: the row moved (scrolled ' + o0 + ')');
    ok(Math.abs(o1 - o0) <= 2, t + 'D4-15 Buy order: scroll kept after the drop (' + o0 + ' -> ' + o1 + ')');
    await c2.close();
    /* ---- D4-15 Planned list: a panel open above folds away while dragging; after the drop the dropped row is still under the finger (no jump) ---- */
    const c4 = await browser.newContext({ viewport: { width: w, height: h } }), p4 = await c4.newPage(); p4.on('pageerror', (e) => errs.push(String(e)));
    await p4.goto(base + '/manifest.webmanifest?x=' + Math.random()); await p4.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]); await p4.goto(base + '/index.html?tl_coach=0&y=' + Math.random()); await p4.waitForSelector('.cath[data-coll]'); await p4.locator('.cath[data-coll=cat-house]').click(); await sleep(300);
    const lr = p4.locator('[data-testid=ledger-row]');
    ok((await lr.count()) > 4, t + 'the Planned list shows its rows');
    if ((await lr.count()) > 4) {
      await p4.locator('[data-testid=ledger-row] [data-panel]').first().click(); await sleep(300);
      const panelOpen = await p4.evaluate(() => !!document.querySelector('#app .panel'));
      await p4.evaluate(() => { const r = document.querySelectorAll('[data-testid=ledger-row]')[2]; window.scrollTo(0, Math.max(0, r.getBoundingClientRect().top + scrollY - innerHeight * 0.5)); }); await sleep(250);
      const q = await lr.nth(2).boundingBox(), qid = await lr.nth(2).getAttribute('data-row');
      await p4.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p4.mouse.down(); await sleep(520);
      for (let i = 1; i <= 8; i++) { await p4.mouse.move(q.x + q.width / 2, q.y + q.height / 2 + i * 10); await sleep(30); }
      const fy = q.y + q.height / 2 + 80; await p4.mouse.up(); await sleep(500);
      const after = await p4.evaluate((id) => { const e = document.querySelector('[data-row="' + id + '"]'); const r = e && e.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; }, qid);
      ok(panelOpen && !!after && after.bottom > 0 && Math.abs((after.top + after.bottom) / 2 - fy) <= 100, t + 'D4-15 Planned list: after the drop the row is still where it was dropped (finger y ' + Math.round(fy) + ', row ' + (after ? Math.round(after.top) + '..' + Math.round(after.bottom) : 'gone') + ', panel was open ' + panelOpen + ')');
    }
    await c4.close();
    /* ---- D4-17 Back keeps open sections and scroll ---- */
    const c3 = await browser.newContext({ viewport: { width: w, height: h } }), p3 = await c3.newPage(); p3.on('pageerror', (e) => errs.push(String(e)));
    await p3.goto(base + '/manifest.webmanifest?x=' + Math.random()); await p3.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', seed()]);
    const id = seed().houses.find((x) => x.status !== 'owned').id;
    await p3.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#house-' + id); await p3.waitForSelector('[data-testid=plan-card-asset]');
    const secs = () => p3.evaluate(() => [...document.querySelectorAll('#app details, #app [aria-expanded]')].map((e) => e.tagName === 'DETAILS' ? (e.open ? 1 : 0) : e.getAttribute('aria-expanded') === 'true' ? 1 : 0).join(''));
    const toggles = p3.locator('#app [data-coll], #app summary'); const n = await toggles.count();
    for (const k of [0, 2]) { if (k < n) { await toggles.nth(k).scrollIntoViewIfNeeded().catch(() => {}); await toggles.nth(k).click().catch(() => {}); await sleep(120); } }
    await p3.evaluate(() => window.scrollTo(0, 400)); await sleep(200);
    const a0 = await secs(), y0 = await p3.evaluate(() => Math.round(window.scrollY));
    await p3.evaluate(() => { location.hash = '#settings'; }); await sleep(400);
    await p3.goBack(); await sleep(600);
    ok((await p3.evaluate(() => location.hash)) === '#house-' + id, t + 'Back returns to the asset page');
    const a1 = await secs(), y1 = await p3.evaluate(() => Math.round(window.scrollY));
    ok(a0 === a1, t + 'D4-17 Back: sections open/closed as left (' + a0 + ' -> ' + a1 + ')');
    ok(y0 > 100 && Math.abs(y1 - y0) <= 2, t + 'D4-17 Back: scroll position as left (' + y0 + ' -> ' + y1 + ')');
    await c3.close();
    ok(errs.length === 0, t + 'no page errors ' + errs.join('|'));
  }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
