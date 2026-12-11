/* SP1b e2e: Replace current portfolio refusal paths + confirm dialog behaviour. Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/saved/saved-replace.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const mk = (mut) => { const S = E.seedPlan(); S.v = DATA_V; if (mut) mut(S); return S; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const open = async (S, saved, w) => {
    const ctx = await browser.newContext({ viewport: { width: w || 390, height: 900 } }), page = await ctx.newPage();
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(() => new Promise((r) => { try { const q = indexedDB.deleteDatabase('rep-v4-store'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }));
    await page.evaluate(([s, sv]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-saved', JSON.stringify(sv)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); }, [S, saved]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector('[data-testid=page-tabs]');
    await page.click('[data-tab=saved], [data-testid=tab-saved]').catch(async () => { await page.getByRole('tab', { name: /Saved/ }).click(); });
    await page.waitForSelector('[data-testid=save-card]');
    return { ctx, page };
  };
  const st = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
  const savedList = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-saved') || '[]'));
  const rec = (i, S) => ({ id: 'x' + i, name: 'Old ' + i, ts: 1e12 + i, savedAt: '2025-01-01T00:00:00.000Z', state: S });
  const replaceFirst = async (page) => { await page.locator('[data-testid=saved-open]').first().click(); await page.waitForSelector('[data-load-yes]'); };
  const target = mk((S) => { S.houses = S.houses.slice(0, 3); });

  /* 1. saved list full (40) refuses, replaces nothing */
  { const S = mk(); const list = Array.from({ length: 40 }, (_, i) => rec(i, target));
    const { ctx, page } = await open(S, list); const before = await st(page);
    await replaceFirst(page); await page.click('[data-load-yes]'); await page.waitForTimeout(150);
    const msg = await page.locator('[data-testid=saved-msg]').innerText().catch(() => '');
    ok(/Nothing was replaced/.test(msg) && /40/.test(msg), 'A24c full list: message says nothing was replaced (' + msg.slice(0, 60) + ')');
    ok(JSON.stringify((await st(page)).houses) === JSON.stringify(before.houses), 'A24c full list: working portfolio unchanged');
    ok((await savedList(page)).length === 40, 'A24c full list: saved list still 40');
    await ctx.close(); }

  /* 2. failing write refuses, replaces nothing */
  { const S = mk(); const { ctx, page } = await open(S, [rec(0, target)]); const before = await st(page);
    await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rep-v4-saved') throw new DOMException('quota', 'QuotaExceededError'); return o.call(this, k, v); }; });
    await replaceFirst(page); await page.click('[data-load-yes]'); await page.waitForTimeout(150);
    const msg = await page.locator('[data-testid=saved-msg]').innerText().catch(() => '');
    ok(/Nothing was replaced/.test(msg) && /could not be saved/.test(msg), 'A24c failing write: refuses with the message (' + msg.slice(0, 70) + ')');
    ok(JSON.stringify((await st(page)).houses) === JSON.stringify(before.houses), 'A24c failing write: working portfolio unchanged');
    ok((await savedList(page)).length === 1, 'A24c failing write: saved list unchanged');
    await ctx.close(); }

  /* 3. no assets but changed settings / personal data: saved first */
  for (const [nm, mut] of [['finance settings', (S) => { S.houses = []; S.g.cap = 71; }], ['personal data', (S) => { S.houses = []; S.p.cash = 12345; S.p.jobs = [{ id: 'jz', name: 'My job', kind: 'salary', gross: 99000, raise: 0, tax: 24, hours: 40, start: 0, end: null }]; }]]) {
    const S = mk(mut); const { ctx, page } = await open(S, [rec(0, target)]); const before = await st(page);
    await replaceFirst(page); await page.click('[data-load-yes]'); await page.waitForTimeout(200);
    const L = await savedList(page); const auto = L.find((x) => /saved before replacing/.test(x.name));
    ok(L.length === 2 && auto && JSON.stringify(auto.state.g) === JSON.stringify(before.g) && JSON.stringify(auto.state.p) === JSON.stringify(before.p), 'A24c empty assets, changed ' + nm + ': saved first, g and p intact');
    ok((await st(page)).houses.length === 3, 'A24c empty assets, changed ' + nm + ': then replaced');
    await ctx.close(); }

  /* 3b. untouched factory empty portfolio: not saved (nothing to lose) */
  { const S = mk((S) => { S.houses = []; }); const { ctx, page } = await open(S, [rec(0, target)]);
    await replaceFirst(page); await page.click('[data-load-yes]'); await page.waitForTimeout(200);
    const L = await savedList(page); console.log('INFO pristine-empty replace saved list length ' + L.length);
    ok(L.length === 1, 'A24c untouched empty portfolio: replaced without an extra save (list ' + L.length + ')'); await ctx.close(); }

  /* 4. long name keeps the unique suffix */
  { const S = mk(); const { ctx, page } = await open(S, []); const long = 'L'.repeat(70);
    for (let i = 0; i < 2; i++) { await page.click('[data-testid=save-current]'); await page.fill('[data-testid=save-name]', long); await page.click('[data-testid=save-confirm]'); await page.waitForTimeout(80); }
    const L = await savedList(page); const names = L.map((x) => x.name);
    ok(names.length === 2 && names[0] !== names[1] && names.every((n) => n.length <= 60) && names.some((n) => /\(2\)$/.test(n)), 'A24c unique suffix survives the 60 character cut (' + names.map((n) => n.length + ':' + n.slice(-5)).join(' ') + ')');
    await ctx.close(); }

  /* 5. dialog behaviour on 320/390/1280: focus, Escape, 44px, focus return; and the other confirms */
  for (const w of [320, 390, 1280]) {
    const { ctx, page } = await open(mk(), [rec(0, target)], w);
    const trig = page.locator('[data-testid=saved-open]').first();
    await trig.focus(); await trig.click(); await page.waitForSelector('.confirm[role=alertdialog]');
    const info = await page.evaluate(() => { const d = document.querySelector('.confirm[role=alertdialog]'); return { inside: d.contains(document.activeElement), hs: [...d.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)) }; });
    ok(info.inside, w + ' dialog: focus moved into the dialog');
    ok(info.hs.length >= 2 && info.hs.every((h) => h >= 44), w + ' dialog: buttons >= 44px (' + info.hs.join(',') + ')');
    const before = await st(page), nl = (await savedList(page)).length;
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    ok((await page.locator('.confirm[role=alertdialog]').count()) === 0 && JSON.stringify((await st(page)).houses) === JSON.stringify(before.houses) && (await savedList(page)).length === nl, w + ' dialog: Escape cancels, nothing changed');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-testid=saved-open]')), w + ' dialog: focus returned to the trigger');
    await ctx.close(); }

  /* 6. other users of the shared confirmBox keep working: delete saved, clear plan, delete asset, restore backup */
  { const { ctx, page } = await open(mk(), [rec(0, target)]);
    await page.click('[data-testid=saved-delete]'); await page.waitForSelector('[data-sdel-yes]');
    await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    ok((await page.locator('[data-sdel-yes]').count()) === 0 && (await savedList(page)).length === 1, 'delete saved: Escape cancels, kept');
    await page.click('[data-testid=saved-delete]'); await page.click('[data-sdel-yes]'); await page.waitForTimeout(100);
    ok((await savedList(page)).length === 0, 'delete saved: Yes still deletes');
    const dlgIn = () => page.evaluate(() => { const d = document.querySelector('.confirm'); return !!d && d.contains(document.activeElement); });
    await page.goto(base + '/index.html?tl_coach=0&j=1#house-maple'); await page.waitForSelector('#app > *'); await page.waitForSelector('[data-del]'); const n0 = (await st(page)).houses.length;
    await page.click('[data-del]'); await page.waitForSelector('[data-del-yes]'); ok(await dlgIn(), 'delete asset: focus inside the dialog');
    await page.keyboard.press('Escape'); await page.waitForTimeout(80); ok((await st(page)).houses.length === n0 && (await page.locator('[data-del-yes]').count()) === 0, 'delete asset: Escape keeps it');
    await page.click('[data-del]'); await page.click('[data-ask-cancel]'); ok((await st(page)).houses.length === n0, 'delete asset: Cancel keeps it');
    await page.click('[data-del]'); await page.click('[data-del-yes]'); await page.waitForTimeout(150); ok((await st(page)).houses.length === n0 - 1, 'delete asset: Yes removes one');
    await page.goto(base + '/index.html?tl_coach=0&j=2#settings'); await page.waitForSelector('#app > *'); await page.waitForSelector('[data-clear-ask]'); const n1 = (await st(page)).houses.length;
    await page.click('[data-clear-ask]'); await page.waitForSelector('[data-clear-yes]'); ok(await dlgIn(), 'clear plan: focus inside the dialog');
    await page.keyboard.press('Escape'); await page.waitForTimeout(80); ok((await st(page)).houses.length === n1, 'clear plan: Escape keeps everything');
    await page.click('[data-clear-ask]'); await page.click('[data-clear-yes]'); await page.waitForTimeout(150); ok((await st(page)).houses.length === 0, 'clear plan: Yes clears');
    /* restore backup: the confirm opens with focus inside, Escape keeps the working portfolio, Yes restores */
    await page.goto(base + '/index.html?tl_coach=0&j=3#assumptions'); await page.waitForSelector('[data-coll=backup]');
    const bk = JSON.stringify(mk((S) => { S.houses = S.houses.slice(0, 2); }));
    const ta = page.locator('#bkin'); await page.click('[data-coll=backup]'); await page.waitForTimeout(100);
    if (await ta.count()) {
      await ta.fill(bk); await page.click('[data-restore-text]'); await page.waitForSelector('[data-import-yes]'); const n2 = (await st(page)).houses.length;
      ok(await dlgIn(), 'restore backup: focus inside the dialog');
      await page.keyboard.press('Escape'); await page.waitForTimeout(80); ok((await page.locator('[data-import-yes]').count()) === 0 && (await st(page)).houses.length === n2, 'restore backup: Escape keeps the working portfolio');
      await ta.fill(bk); await page.click('[data-restore-text]'); await page.click('[data-import-yes]'); await page.waitForTimeout(200); ok((await st(page)).houses.length === 2, 'restore backup: Yes restores');
    } else ok(false, 'restore backup: the paste box was not found');
    await ctx.close(); }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
