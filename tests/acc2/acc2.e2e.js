/* ACC2 e2e: two accounts (portfolios) on one device, switched from the header. Written FIRST (red on v100: no picture button).
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/acc2/acc2.e2e.js   (SHOTS=dir to save screenshots) */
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
const SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
/* a stored v100-shaped user: the shipped example plan with one asset removed and one rent edited, a Saved entry, a net-worth-year rule */
const userState = () => { const S = E.seedPlan(); S.v = DATA_V; S.houses = S.houses.slice(1); S.houses[0].rent += 111; return S; };
const T = (id) => '[data-testid=' + id + ']';
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const open = async (w, seed, scheme) => {
    const ctx = await browser.newContext({ viewport: { width: w || 390, height: 900 }, colorScheme: scheme || 'light' }), page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; });
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
    if (seed) await page.evaluate(([s, sv]) => { localStorage.clear(); localStorage.setItem('rep-v4', JSON.stringify(s)); localStorage.setItem('rep-v4-saved', JSON.stringify(sv)); localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); }, [seed, [{ id: 's1', name: 'My old plan', ts: 1e12, state: seed }]]);
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector(T('page-tabs'));
    return { ctx, page };
  };
  const reloadAfter = async (page, fn) => { await Promise.all([page.waitForNavigation({ timeout: 8000 }), fn()]); await page.waitForSelector(T('page-tabs') + ',' + T('acct-page')); };
  const st = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
  /* the stored portfolio and everything beside it, without the fields every boot rewrites by itself (revision, hash, save times): a plain reload changes those on v100 too */
  const idbDump = (page, name) => page.evaluate((n) => new Promise((res) => {
    const drop = { rev: 1, hash: 1, savedAt: 1, updatedAt: 1, walT: 1, ts: 1, at: 1, createdAt: 1 }, clean = (x) => Array.isArray(x) ? x.map(clean) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => !drop[k]).map((k) => [k, clean(x[k])])) : x;
    const q = indexedDB.open(n); q.onerror = () => res('ERR'); q.onsuccess = async () => { const db = q.result, o = {}; for (const s of Array.from(db.objectStoreNames)) o[s] = await new Promise((r2) => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => r2(g.result); g.onerror = () => r2('ERR'); }); db.close(); res(JSON.stringify(clean(o))); };
  }), name);
  /* PFP1: the picture button under the tabs is gone; accounts are managed on the Accounts page, opened with the round picture button in the header */
  const openAcct = async (page) => { if (!(await page.$(T('acct-menu')))) { await page.click(T('acct-avatar')); await page.waitForSelector(T('acct-menu')); } };
  const home = async (page) => { await page.evaluate(() => { location.hash = ''; }); await page.waitForSelector(T('page-tabs')); };
  const name = async (page) => { await openAcct(page); return (await page.locator(T('acct-cur-name')).innerText()).trim(); };
  const pick = async (page, id) => { await openAcct(page); await page.click(T(id)); };

  /* 1. first run: Account 1, the picture button is on Home, nothing extra is stored until it is used */
  { const { ctx, page } = await open(390);
    ok((await page.getAttribute(T('acct-avatar'), 'aria-label')) === 'Account: Account 1', 'first run: the header picture button names the active account "Account 1"');
    ok(await page.evaluate(() => localStorage.getItem('rep-accts') === null), 'first run: no account index is written until the picture button is used');
    await openAcct(page);
    ok(!!(await page.$(T('acct-opt-add'))) && !!(await page.$(T('acct-opt-rename'))), 'menu offers Add a second account and Rename');
    ok(!(await page.$(T('acct-opt-switch'))), 'menu does not offer Switch before a second account exists');
    await page.click(T('acct-opt-rename')); await page.waitForSelector(T('acct-rename'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    ok(!(await page.$(T('acct-rename'))), 'Escape closes the open panel');
    await ctx.close(); }

  /* 2. existing user: data untouched by boot, by adding account 2, switching there and back */
  { const seed = userState(); const { ctx, page } = await open(390, seed);
    await page.reload(); await page.waitForSelector(T('page-tabs')); /* the first boot imports the stored portfolio into IndexedDB; compare from the steady state after one plain reload */
    const s0 = await st(page), idb0 = await idbDump(page, 'rep-v4-store'), lsMain0 = await page.evaluate(() => localStorage.getItem('rep-v4')), saved0 = await page.evaluate(() => localStorage.getItem('rep-v4-saved')), nw0 = await page.evaluate(() => localStorage.getItem('rep-nw-year'));
    ok(s0.houses.length === seed.houses.length && s0.houses[0].rent === seed.houses[0].rent, 'existing user: their portfolio opens as Account 1, exactly as stored');
    ok((await name(page)) === 'Account 1', 'existing user: named Account 1');
    await home(page);
    await pick(page, 'acct-opt-add'); await page.waitForSelector(T('acct-add-example'));
    ok(/example plan/i.test(await page.locator(T('acct-add-example')).innerText()) && /empty/i.test(await page.locator(T('acct-add-empty')).innerText()), 'add second: asks Start from the example plan / Start empty');
    await reloadAfter(page, () => page.click(T('acct-add-empty')));
    ok((await name(page)) === 'Account 2', 'after adding: Account 2 is open');
    const s2 = await st(page); ok(s2.houses.length === 0, 'empty start: Account 2 has no assets');
    ok(await page.evaluate(() => !!localStorage.getItem('rep-v4-saved') === false || localStorage.getItem('rep-v4-saved') === '[]'), 'Account 2 starts with an empty Saved list (Account 1 Saved is not visible)');
    ok(await page.evaluate(() => localStorage.getItem('rep-nw-year') === null), 'Account 2 does not inherit the net-worth-year rule');
    /* edit in B (add a note-free change: remove nothing; set a setting through the plan import-free path: the Settings page) */
    await page.evaluate(() => { location.hash = '#assumptions'; }); await page.waitForSelector('#app input');
    await page.evaluate(() => { location.hash = ''; }); await page.waitForSelector(T('page-tabs'));
    await reloadAfter(page, async () => { await openAcct(page); await page.click(T('acct-opt-switch')); });
    ok((await name(page)) === 'Account 1', 'switch back: Account 1 is open');
    const s1 = await st(page); ok(JSON.stringify(s1) === JSON.stringify(s0), 'Account 1 state is identical after the round trip to Account 2');
    ok((await idbDump(page, 'rep-v4-store')) === idb0, 'Account 1 IndexedDB is identical (all stores, apart from the per-boot revision and save times) after adding and visiting Account 2');
    ok((await page.evaluate(() => localStorage.getItem('rep-v4'))) === lsMain0 && (await page.evaluate(() => localStorage.getItem('rep-v4-saved'))) === saved0 && (await page.evaluate(() => localStorage.getItem('rep-nw-year'))) === nw0, 'Account 1 localStorage keys byte-identical (rep-v4, saved, net-worth-year)');
    /* reload keeps the active account */
    await reloadAfter(page, () => pick(page, 'acct-opt-switch'));
    await reloadAfter(page, () => page.reload());
    ok((await name(page)) === 'Account 2', 'reload keeps the active account');
    await ctx.close(); }

  /* 3. no cross-contamination: edit in A does not appear in B (example start for B) and the reverse */
  { const { ctx, page } = await open(390, userState());
    await pick(page, 'acct-opt-add'); await reloadAfter(page, () => page.click(T('acct-add-example')));
    const n2 = (await st(page)).houses.length; ok(n2 >= 30, 'example start: Account 2 has the shipped example plan (' + n2 + ' assets)');
    await home(page); await page.click(T('clear-plan-btn')); await page.click(T('clear-plan-confirm')); await page.waitForTimeout(400); await page.evaluate(() => window.__app.whenSaved());
    ok((await st(page)).houses.length === 0, 'edit in Account 2: removed its planned assets');
    await reloadAfter(page, () => pick(page, 'acct-opt-switch'));
    const sa = await st(page); ok(sa.houses.length === userState().houses.length, 'edit in Account 2 did not touch Account 1 (' + sa.houses.length + ' assets)');
    await pick(page, 'acct-opt-rename'); await page.fill(T('acct-name-input'), 'Personal'); await page.click(T('acct-name-save'));
    ok((await name(page)) === 'Personal', 'rename: Account 1 is now Personal');
    await reloadAfter(page, () => pick(page, 'acct-opt-switch'));
    ok((await name(page)) === 'Account 2' && (await st(page)).houses.length === 0, 'Account 2 still has its own edit and default name');
    await reloadAfter(page, () => pick(page, 'acct-opt-switch'));
    ok((await name(page)) === 'Personal', 'the new name survives a reload');
    await pick(page, 'acct-opt-rename'); await page.fill(T('acct-name-input'), 'x'.repeat(40)); await page.click(T('acct-name-save'));
    ok((await name(page)).length <= 24, 'names are cut to 24 characters');
    await ctx.close(); }

  /* 4. delete account 2: confirm text, backup offer, account 1 byte-identical */
  { const { ctx, page } = await open(390, userState());
    await page.reload(); await page.waitForSelector(T('page-tabs'));
    const idb0 = await idbDump(page, 'rep-v4-store'), ls0 = await page.evaluate(() => [localStorage.getItem('rep-v4'), localStorage.getItem('rep-v4-saved'), localStorage.getItem('rep-nw-year')].join('|'));
    await pick(page, 'acct-opt-add'); await reloadAfter(page, () => page.click(T('acct-add-example')));
    await pick(page, 'acct-opt-delete'); await page.waitForSelector(T('acct-delete-yes'));
    const txt = await page.locator(T('acct-delete-box')).innerText();
    ok(/permanently delete/i.test(txt) && /Account 2/.test(txt), 'delete confirm says it permanently deletes this account\'s portfolio');
    ok(!!(await page.$(T('acct-delete-backup'))), 'delete confirm offers to save a backup file first');
    await page.click(T('acct-cancel')); ok(!(await page.$(T('acct-delete-yes'))), 'Cancel closes the confirm and deletes nothing');
    await pick(page, 'acct-opt-delete'); await reloadAfter(page, () => page.click(T('acct-delete-yes')));
    ok((await name(page)) === 'Account 1', 'after delete: back on Account 1');
    ok(await page.evaluate(() => !Object.keys(localStorage).some((k) => k.indexOf('rep-acct2:') === 0)), 'after delete: no account-2 keys remain');
    ok((await idbDump(page, 'rep-v4-store')) === idb0, 'after delete: Account 1 IndexedDB identical (apart from per-boot revision and save times)');
    ok((await page.evaluate(() => [localStorage.getItem('rep-v4'), localStorage.getItem('rep-v4-saved'), localStorage.getItem('rep-nw-year')].join('|'))) === ls0, 'after delete: Account 1 localStorage byte-identical');
    await openAcct(page); ok(!!(await page.$(T('acct-opt-add'))) && !(await page.$(T('acct-opt-switch'))), 'after delete: menu offers Add again, no Switch');
    await ctx.close(); }

  /* 5. a failed write refuses the switch and says so; nothing changes */
  { const { ctx, page } = await open(390, userState());
    await pick(page, 'acct-opt-add'); await reloadAfter(page, () => page.click(T('acct-add-example')));
    await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rep-accts') throw new DOMException('quota', 'QuotaExceededError'); return o.call(this, k, v); }; });
    await openAcct(page); await page.click(T('acct-opt-switch')); await page.waitForTimeout(500);
    ok(/did not switch/i.test(await page.locator(T('acct-msg')).innerText().catch(() => '')), 'index write fails: the switch is refused with a message');
    ok((await name(page)) === 'Account 2', 'refused switch: still on Account 2');
    await ctx.close(); }
  { const { ctx, page } = await open(390, userState());
    await pick(page, 'acct-opt-add'); await reloadAfter(page, () => page.click(T('acct-add-example')));
    await page.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('quota', 'QuotaExceededError'); }; });
    await home(page); await page.click(T('clear-plan-btn')); await page.click(T('clear-plan-confirm')); await page.waitForTimeout(600);
    await openAcct(page); await page.click(T('acct-opt-switch')); await page.waitForTimeout(1200);
    ok(/did not switch/i.test(await page.locator(T('acct-msg')).innerText().catch(() => '')), 'outgoing save fails: the switch is refused with a message');
    ok((await name(page)) === 'Account 2', 'refused switch (save failed): still on Account 2, edits still on screen');
    await ctx.close(); }

  /* 6. route is kept across a switch */
  { const { ctx, page } = await open(390, userState());
    await pick(page, 'acct-opt-add'); await reloadAfter(page, () => page.click(T('acct-add-example')));
    await openAcct(page);
    await page.evaluate(() => history.replaceState(null, '', '#finances')); /* the address says Finances while the menu is open */
    await Promise.all([page.waitForNavigation({ timeout: 8000 }), page.click(T('acct-opt-switch'))]); await page.waitForSelector('#app .mast, #app .top');
    ok(/#finances$/.test(page.url()), 'switching keeps the current route (#finances)');
    ok(/Account 1/.test(await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('rep-accts') || '{}').names))), 'route test: index written');
    await ctx.close(); }

  /* 7. layout, tap size, text size, contrast at 320/390/1280, all themes, screenshots */
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  for (const w of [320, 390, 1280]) for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open(w, userState(), scheme);
    const m = await page.evaluate(() => { const b = document.querySelector('[data-testid=acct-avatar]'), r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { h: r.height, w: r.width, fs: parseFloat(cs.fontSize), sw: document.documentElement.scrollWidth, iw: window.innerWidth, right: r.right }; });
    ok(m.h >= 44 && m.w >= 44, w + ' ' + scheme + ': picture button tap target >= 44px (' + Math.round(m.h) + 'x' + Math.round(m.w) + ')');
    ok(m.fs >= 12, w + ' ' + scheme + ': picture button text >= 12px (' + m.fs + ')');
    ok(m.sw <= m.iw && m.right <= m.iw, w + ' ' + scheme + ': picture button fits, no horizontal scroll');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'picture button-' + w + '-' + scheme + '.png') });
    await openAcct(page);
    const mm = await page.evaluate(() => [...document.querySelectorAll('[data-testid=acct-menu] button')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, fs: parseFloat(getComputedStyle(b).fontSize), right: r.right }; }));
    ok(mm.length >= 2 && mm.every((x) => x.h >= 44 && x.fs >= 12 && x.right <= w), w + ' ' + scheme + ': menu items >= 44px tall, text >= 12px, inside the screen');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'menu-' + w + '-' + scheme + '.png') });
    await ctx.close();
  }
  { const { ctx, page } = await open(320, userState());
    for (const th of ['oxford', 'clay', 'cottagecore', 'technoir', 'darkacademia', 'ember']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), th);
      const c = await page.evaluate(() => { const b = document.querySelector('[data-testid=acct-avatar] .av-init'); const cv = document.createElement('canvas').getContext('2d'); const rgb = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3]]; }; let bg = null, el = b; while (el) { const x = rgb(getComputedStyle(el).backgroundColor); if (x[3] > 250) { bg = x; break; } el = el.parentElement; } if (!bg) bg = rgb(getComputedStyle(document.body).backgroundColor); return { fg: rgb(getComputedStyle(b).color), bg }; });
      const L1 = lum(c.fg), L2 = lum(c.bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      ok(cr >= 4.5, 'theme ' + th + ': picture button contrast ' + cr.toFixed(2) + ' >= 4.5');
    }
    await ctx.close(); }

  await browser.close(); srv.close();
  console.log(fails ? 'ACC2 E2E FAILED: ' + fails : 'ACC2 E2E OK'); process.exit(fails ? 1 : 0);
})();
