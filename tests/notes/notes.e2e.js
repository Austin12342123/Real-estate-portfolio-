/* N1 e2e: Notes on Home. Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/notes/notes.e2e.js
   At 320 / 393 / 1280: Notes button beside Settings, sheet closed on every open, add / edit / pin / delete, link to an asset (shown read only on the asset page),
   survives a reload, survives a backup round trip (show backup, wipe the device, restore from pasted text), 16px input, 44px targets, no sideways scroll. */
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
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [393, 852], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ': ';
    const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V;
    const asset = S.houses[0];
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
    const open = async (hash) => { await page.goto(base + '/index.html?y=' + Math.random() + (hash || '')); await page.waitForSelector('[data-testid=notes-link]'); };
    await open();
    const noOverflow = async (m) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), tag + 'no sideways scroll ' + m);
    ok((await page.locator('[data-testid=notes-sheet]').count()) === 0, tag + 'sheet closed on open');
    const nb = await page.locator('[data-testid=notes-link]').boundingBox(), sb = await page.locator('[data-testid=settings-link]').boundingBox();
    ok(nb.height >= 44 && nb.x >= 16 && nb.x + nb.width <= w - 16 && sb.x + sb.width <= w + 1, tag + 'Notes button on Home under the tabs, >= 44px, inside the gutters');
    await noOverflow('header');
    await page.click('[data-testid=notes-link]');
    await page.waitForSelector('[data-testid=notes-sheet]');
    const fs16 = await page.locator('[data-note-text]').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    ok(fs16 >= 16, tag + 'note input is 16px (' + fs16 + ')');
    await page.fill('[data-note-text]', 'Call the lender about rate lock');
    await page.click('[data-testid=note-save]');
    await page.fill('[data-note-text]', 'Roof quote for the first house');
    await page.selectOption('[data-testid=note-asset]', asset.id);
    await page.click('[data-testid=note-save]');
    ok((await page.locator('[data-testid=note-item]').count()) === 2, tag + 'two notes added');
    ok((await page.locator('[data-testid=note-item]').first().innerText()).includes('Roof quote'), tag + 'newest first');
    await page.locator('[data-testid=note-pin]').nth(1).click();
    ok((await page.locator('[data-testid=note-item]').first().innerText()).includes('rate lock'), tag + 'pinned note goes first');
    const sizes = await page.locator('[data-testid=notes-sheet] button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
    ok(sizes.every((s) => s >= 44), tag + 'sheet targets >= 44px');
    await noOverflow('sheet');
    await page.locator('[data-testid=note-edit]').nth(1).click();
    await page.fill('.nitem [data-note-text]', 'Roof quote: 14k');
    await page.click('.nitem [data-testid=note-save]');
    ok((await page.locator('[data-testid=notes-sheet]').innerText()).includes('Roof quote: 14k'), tag + 'edit saved');
    /* reload: survives, sheet closed again */
    await open();
    ok((await page.locator('[data-testid=notes-sheet]').count()) === 0, tag + 'closed after reload');
    await page.click('[data-testid=notes-link]');
    ok((await page.locator('[data-testid=note-item]').count()) === 2, tag + 'notes survive reload');
    /* linked note shows read only on the asset page */
    await open(); await page.evaluate((id) => { location.hash = '#house-' + id; }, asset.id);
    await page.waitForSelector('[data-testid=asset-notes]', { timeout: 5000 }).catch(async () => { console.log('DEBUG', page.url(), (await page.locator('#app').innerText()).slice(0, 200)); });
    ok((await page.locator('[data-testid=asset-notes]').innerText()).includes('Roof quote: 14k') && (await page.locator('[data-testid=asset-notes] textarea,[data-testid=asset-notes] input').count()) === 0, tag + 'asset page shows the linked note, read only');
    /* backup round trip */
    await page.goto(base + '/index.html?s=' + Math.random() + '#assumptions');
    await page.waitForSelector('[data-coll=backup]'); if (!(await page.$('[data-testid=export]'))) await page.click('[data-coll=backup]'); await page.waitForSelector('[data-testid=export]');
    await page.click('[data-testid=export]');
    const backup = await page.locator('[data-testid=backup-text]').inputValue();
    ok(JSON.parse(backup).notes.length === 2, tag + 'backup carries the notes');
    await page.evaluate(() => { localStorage.clear(); });
    await page.evaluate(() => new Promise((r) => { const q = indexedDB.databases ? indexedDB.databases() : Promise.resolve([]); q.then((l) => Promise.all(l.map((d) => new Promise((x) => { const q2 = indexedDB.deleteDatabase(d.name); q2.onsuccess = q2.onerror = q2.onblocked = x; })))).then(r); }));
    await page.goto(base + '/index.html?r=' + Math.random() + '#assumptions');
    await page.waitForSelector('[data-coll=backup]'); if (!(await page.$('#bkin'))) await page.click('[data-coll=backup]'); await page.waitForSelector('#bkin');
    await page.fill('#bkin', backup);
    await page.click('[data-restore-text]');
    await page.click('[data-import-yes]');
    await page.goto(base + '/index.html?r2=' + Math.random());
    await page.waitForSelector('[data-testid=notes-link]');
    await page.click('[data-testid=notes-link]');
    ok((await page.locator('[data-testid=note-item]').count()) === 2 && (await page.locator('[data-testid=notes-sheet]').innerText()).includes('rate lock'), tag + 'notes survive a backup round trip');
    /* delete needs a second tap */
    await page.locator('[data-testid=note-del]').first().click();
    ok((await page.locator('[data-testid=note-item]').count()) === 2, tag + 'first tap only asks');
    await page.locator('[data-testid=note-del-yes]').first().click();
    ok((await page.locator('[data-testid=note-item]').count()) === 1, tag + 'delete removes one');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
