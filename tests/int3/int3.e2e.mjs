// INT3 browser checks for the independent grade (B) of v114 findings.
//  A  backup and restore carry the money ledger (MONEY1): export -> clear -> restore keeps every account and transfer; an old backup without money keeps the ledger on the device;
//     the account-delete backup file is the same backup text (acctBackupFile -> backupJson)
//  B  money page cross-tab sync under a storage prefix (Account 2: rep-acct2:rep-v4-money): a ledger saved in another tab shows here without a reload
//  C  service worker: a share-target URL (index.html?title=&text=&url=) is cached as ./index.html only (no shared text left in CacheStorage, one entry, not one per share)
//  D  share target explained: (i) entries for the area step, the Zillow box and share-in on the deck address card; plain words about iPhone and Android
//  E  Refinances: rate and term shows closing costs and break-even months equal to an independent recomputation; a business never cashes out above the Settings business cap
//  F  contrast: a disabled method button (.rfseg [aria-disabled=true]) keeps text contrast >= 4.5 in light and dark
// PW_DIR=$(npm root -g) node tests/int3/int3.e2e.mjs   (exit 1 on failure; INT3_ONLY=A,B to run some; INT3_ROOT=<another v4 copy> to show RED on old code)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || path.dirname(fileURLToPath(import.meta.url))) + '/');
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.INT3_ROOT || path.resolve(here, '../../prototype/v4');
const E = createRequire(import.meta.url)(path.join(root, 'engine.js'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); const ff = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f; if (!ff.startsWith(root) || !fs.existsSync(ff)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(ff)] || 'application/octet-stream' }); fs.createReadStream(ff).pipe(r); });
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
const URL0 = BASE + 'index.html';
const ONLY = process.env.INT3_ONLY ? process.env.INT3_ONLY.split(',') : null;
const want = (k) => !ONLY || ONLY.includes(k);
let bad = 0, n = 0;
const ok = (name, cond, info = '') => { n++; if (!cond) bad++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' ' + String(info).slice(0, 600))); };
const b = await chromium.launch();
async function mk(w, scheme, extra) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: w || 390, height: 844 }, colorScheme: scheme || 'light', serviceWorkers: 'block' }, extra || {}));
  await ctx.route((u) => /^https?:/.test(u.href) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  return { ctx, p, errs };
}
const settle = (p, ms) => p.waitForTimeout(ms || 250);
async function go(p, hash) { await p.goto(URL0 + (hash || '')); await settle(p, 700); }
async function nav(p, hash) { await p.evaluate((h) => { location.hash = h; }, hash); await settle(p, 300); }
async function toBackup(p) { await nav(p, '#assumptions'); const s = p.locator('[data-coll=backup]'); if ((await s.getAttribute('aria-expanded')) !== 'true') { await s.click(); await settle(p, 200); } }
const DATA_V = +(fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/const DATA_V = (\d+)/) || [0, 0])[1];
/* a ledger with two accounts and one transfer, written with the app's own ledger code through the page's localStorage (which may be a prefix shim) */
const SEED_LEDGER = () => {
  const MD = RepData.money, M = MD.fresh(), d = MD.today(new Date());
  const a = MD.addAccount(M, { name: 'Personal', kind: 'personal', opening: 5000, openedAt: '2026-01-02' }, d);
  const t = MD.addAccount(M, { name: 'Trust', kind: 'trust', opening: 0, openedAt: '2026-01-02' }, d);
  const ids = M.accounts.map((x) => x.id);
  const r = MD.addTransfer(M, { from: ids[0], to: ids[1], amount: 1234.5, date: '2026-02-03', memo: 'seed' }, d);
  return { ok: a.ok && t.ok && r.ok && MD.save(localStorage, M), M: JSON.parse(JSON.stringify(M)) };
};
const ledger = (p) => p.evaluate(() => { const M = RepData.money.load(localStorage); return { accounts: M.accounts.map((a) => a.name).sort(), transfers: M.transfers.map((t) => t.amount + ':' + t.memo) }; });

if (want('A')) {
  const { ctx, p, errs } = await mk();
  await go(p, '#');
  const seeded = await p.evaluate(SEED_LEDGER);
  ok('A0 a ledger with 2 accounts and 1 transfer is stored', seeded.ok && seeded.M.accounts.length === 2 && seeded.M.transfers.length === 1, JSON.stringify(seeded).slice(0, 300));
  await p.reload(); await settle(p, 700);
  await toBackup(p);
  await p.click('[data-export]'); await settle(p, 200);
  const txt = await p.locator('#bkout').inputValue();
  let bk = null; try { bk = JSON.parse(txt); } catch (e) {}
  ok('A1 the backup text carries the money ledger (2 accounts, 1 transfer)', !!bk && bk.money && Array.isArray(bk.money.accounts) && bk.money.accounts.length === 2 && bk.money.transfers.length === 1, txt.slice(-400));
  /* the account-delete backup file is the same text (acctBackupFile -> backupJson) */
  const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), fn = (src.match(/function acctBackupFile\(\)[\s\S]{0,300}/) || [''])[0];
  ok('A2 the account-delete backup file is written from backupJson (so it carries the ledger too)', /backupJson\(\)/.test(fn), fn.slice(0, 200));
  /* clear the device (a new phone), restore the backup text */
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await settle(p, 700);
  const empty = await ledger(p);
  await toBackup(p);
  await p.fill('#bkin', txt); await p.click('[data-restore-text]'); await settle(p, 200);
  await p.click('[data-import-yes]'); await settle(p, 400);
  const after = await ledger(p);
  ok('A3 backup -> clear -> restore keeps every account and transfer', empty.accounts.length === 0 && JSON.stringify(after) === JSON.stringify({ accounts: ['Personal', 'Trust'], transfers: ['1234.5:seed'] }), JSON.stringify({ empty, after }));
  await nav(p, '#money');
  const shown = await p.locator('[data-testid=mn-account]').count();
  ok('A4 the Money accounts page shows the restored accounts without a reload', shown === 2, 'shown ' + shown);
  await p.reload(); await settle(p, 700);
  ok('A5 the restored ledger survives a reload', JSON.stringify(await ledger(p)) === JSON.stringify(after));
  /* an old backup (no money field) restores the portfolio and leaves the device's ledger alone */
  const old = JSON.stringify(Object.assign({}, bk, { money: undefined }));
  await toBackup(p);
  await p.fill('#bkin', old); await p.click('[data-restore-text]'); await settle(p, 200);
  await p.click('[data-import-yes]'); await settle(p, 400);
  ok('A6 an old backup without money keeps the ledger already on the device', after.accounts.length === 2 && JSON.stringify(await ledger(p)) === JSON.stringify(after), JSON.stringify(await ledger(p)));
  /* EXPECTATION CHANGE (INT5, E-INT5-3; Austin, Dec 16: "keep the devices"): was 'a backup whose ledger differs replaces it, and the device's previous ledger is kept in
     rep-v4-money-prev'; now a backup's ledger never replaces a non-empty ledger on the device: the device's 2 accounts and 1 transfer stay, nothing goes to -prev,
     and the person is told the backup's money records were not restored (an empty device still takes them: A3, tests/int5 C4) */
  const other = JSON.parse(txt); other.money = other.money ? Object.assign({}, other.money, { accounts: other.money.accounts.slice(0, 1), transfers: [] }) : { v: 1, seq: 9, accounts: [{ id: 'acct-1', name: 'Personal', kind: 'personal', opening: 1, openedAt: '2026-01-02' }], transfers: [], picks: {} };
  await toBackup(p);
  await p.fill('#bkin', JSON.stringify(other)); await p.click('[data-restore-text]'); await settle(p, 200);
  await p.click('[data-import-yes]'); await settle(p, 400);
  const rep = await ledger(p), prev = await p.evaluate(() => localStorage.getItem('rep-v4-money-prev')), msg = await p.evaluate(() => { const n = document.querySelector('[data-testid=undo-banner]'); return n ? n.textContent : ''; });
  ok("A7 a backup with its own ledger keeps the device's ledger (2 accounts, 1 transfer) and says the backup's money records were not restored", JSON.stringify(rep) === JSON.stringify(after) && prev === null && /were kept/.test(msg) && /not restored/.test(msg), JSON.stringify({ rep, prev, msg }));
  ok('A8 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (want('B')) {
  /* Account 2 is active on this device: every app key is stored under rep-acct2: */
  const { ctx, p, errs } = await mk();
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('rep-accts')) localStorage.setItem('rep-accts', JSON.stringify({ active: 2, has2: true, names: ['Account 1', 'Account 2'] })); } catch (e) {} });
  await go(p, '#money');
  const p2 = await ctx.newPage();
  await p2.goto(URL0 + '#'); await settle(p2, 700);
  const before = await p.locator('[data-testid=mn-account]').count();
  const s2 = await p2.evaluate(SEED_LEDGER);
  await settle(p, 600);
  const after = await p.locator('[data-testid=mn-account]').count();
  ok('B1 under Account 2 a ledger saved in another tab shows on the open Money page (storage key rep-acct2:rep-v4-money)', s2.ok && before === 0 && after === 2, JSON.stringify({ s2: s2.ok, before, after }));
  ok('B2 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (want('C')) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route((u) => /^https?:/.test(u.href) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(URL0); await settle(p, 500);
  const ctl = await p.evaluate(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 8000))]); return !!r; });
  await p.reload(); await settle(p, 800);
  const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
  for (const s of ['secret-one', 'secret-two']) { await p.goto(URL0 + '?title=Home&text=' + s + '&url=' + encodeURIComponent('https://www.zillow.com/homedetails/1-Main-St-Acworth-GA-30101/1_zpid/')); await settle(p, 900); }
  const keys = await p.evaluate(async () => { const o = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) o.push(q.url); } return o; });
  const withQ = keys.filter((u) => /\?/.test(u));
  ok('C1 the service worker controls the page', ctl && controlled, JSON.stringify({ ctl, controlled }));
  ok('C2 no cache entry carries a query string (shared text is not kept in CacheStorage)', keys.length > 5 && withQ.length === 0, 'with ?: ' + withQ.join(' , '));
  ok('C3 index.html is cached once', keys.filter((u) => /index\.html/.test(u)).length === 1, keys.filter((u) => /index\.html/.test(u)).join(' , '));
  /* offline, a share URL still opens the app shell */
  await ctx.setOffline(true);
  let offOk = false; try { await p.goto(URL0 + '?text=offline-share'); await settle(p, 900); offOk = (await p.locator('#app').count()) === 1 && (await p.evaluate(() => !!window.__app)); } catch (e) { offOk = false; }
  ok('C4 offline, a share URL still opens the app from the cache', offOk);
  await ctx.setOffline(false);
  await ctx.close();
}

if (want('D')) {
  const { ctx, p, errs } = await mk();
  await go(p, '#add');
  await p.click('[data-testid=dk-open]'); await settle(p, 200);
  if (await p.locator('[data-dkpick="Single-family home"]').count()) { await p.click('[data-dkpick="Single-family home"]'); await settle(p, 400); }
  if (await p.locator('[data-dkpick="Planning to buy"]').count()) { await p.click('[data-dkpick="Planning to buy"]'); await settle(p, 400); }
  const keys = await p.evaluate(() => [...document.querySelectorAll('#dkcard button.info, #app button.info')].map((x) => x.dataset.info));
  const INFO = await p.evaluate(() => window.Info.INFO);
  for (const k of ['areaaddr', 'zillowbox', 'sharein']) ok('D1 the deck address card has an (i) for ' + k, keys.includes(k) && !!INFO[k], keys.join(','));
  const sh = INFO.sharein ? INFO.sharein.t + ' ' + INFO.sharein.b + ' ' + (INFO.sharein.e || '') : '';
  ok('D2 share-in says plainly: Android / Chrome installed app only; on iPhone paste the link into the address box', /android/i.test(sh) && /iphone/i.test(sh) && /install/i.test(sh) && /paste/i.test(sh) && /address/i.test(sh), sh);
  /* every new (i) opens */
  for (const k of ['areaaddr', 'zillowbox', 'sharein']) { const bt = p.locator(`button.info[data-info=${k}]`).first(); if (await bt.count()) { await bt.click(); await settle(p, 120); const t = await p.evaluate(() => { const s = document.querySelector('[data-testid=info-pop] h3'); return s ? s.textContent : ''; }); ok('D3 the (i) ' + k + ' opens with its title', t === INFO[k].t, t); await p.keyboard.press('Escape'); await settle(p, 80); } else ok('D3 the (i) ' + k + ' opens with its title', false, 'no button'); }
  ok('D4 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* E: a portfolio with loans that come due: the first three houses on 5-year interest-only loans, one more with a 7-year balloon at a high rate (so a refinance saves money) */
const dueS = () => {
  const s = E.normalize(E.seed());
  s.houses.slice(0, 2).forEach((h) => { h.io = true; h.term = 60; });
  return s;
};
if (want('E')) {
  const { ctx, p, errs } = await mk();
  const S = dueS();
  S.v = DATA_V;
  await ctx.addInitScript((js) => { try { if (!sessionStorage.getItem('int3-seeded')) { localStorage.setItem('rep-v4', js); sessionStorage.setItem('int3-seeded', '1'); } } catch (e) {} }, JSON.stringify(S));
  await go(p, '#refi');
  const R = await p.evaluate(() => JSON.parse(JSON.stringify(Engine.refiAll(window.__app.state, { planOf: Engine.planR }).events /* SEP1: was refiOverview of the one mixed list; each portfolio has its own plan */.filter((e) => e.kind === 'due')))).catch(() => null);
  const cards = await p.evaluate(() => [...document.querySelectorAll('[data-testid=rf-due]')].map((c) => ({ id: c.dataset.id, rows: [...c.querySelectorAll('.rfr')].map((r) => [r.querySelector('span').textContent.trim(), r.querySelector('b').textContent.trim()]) })));
  ok('E0 the page shows loans that come due', cards.length > 0 && !!R && R.length === cards.length, JSON.stringify({ cards: cards.length, R: R && R.length }));
  for (const c of cards.slice(0, 3)) {
    const e = R.find((x) => x.id === c.id), rt = e.options.rateterm, cost = Math.round(e.balance * 0.02);
    const rowCost = c.rows.find((r) => /^Closing costs/.test(r[0])), rowBe = c.rows.find((r) => /^Break-even/.test(r[0]));
    const saving = e.payBefore - rt.payAfter, beWant = saving > 0.005 ? Math.ceil(e.balance * 0.02 / saving - 1e-9) : null;
    ok('E1 ' + c.id + ': rate and term closing costs = 2% of the new loan (' + cost + ')', !!rowCost && Math.abs(+rowCost[1].replace(/[^0-9.]/g, '') - cost) <= 1 && Math.abs(rt.costs - e.balance * 0.02) < 0.01, JSON.stringify({ rowCost, costs: rt.costs, bal: e.balance }));
    ok('E2 ' + c.id + ': break-even months = costs / monthly saving, "never" with no saving', !!rowBe && rt.breakEven === beWant && (beWant === null ? /never/i.test(rowBe[1]) : new RegExp('^' + beWant + ' month').test(rowBe[1])), JSON.stringify({ rowBe, be: rt.breakEven, beWant, saving }));
  }
  /* the business debt cap: no cash-out of a business above Settings > Max loan vs value (business) */
  const ov = await p.evaluate(() => { const S = window.__app.state, R = Engine.refiAll(S); return { cap: Engine.capOf(S, S.houses.find((h) => h.type === 'business')), pulls: R.pulls.map((u) => ({ src: u.options.cashout.srcId, ltv: u.options.cashout.ltv, ok: u.options.cashout.ok })), biz: S.houses.filter((h) => h.type === 'business').map((h) => h.id) }; });
  const over = ov.pulls.filter((u) => ov.biz.includes(u.src) && u.ok && u.ltv > ov.cap + 1e-9);
  ok('E3 no purchase is funded by a business cash-out above the business cap (' + ov.cap + '%)', over.length === 0, JSON.stringify(over));
  const alts = await p.evaluate(async () => { const o = []; for (const t of document.querySelectorAll('[data-testid=rf-pull-toggle]')) { t.click(); await new Promise((r) => setTimeout(r, 60)); } document.querySelectorAll('[data-testid=rf-alt]').forEach((x) => o.push(x.textContent)); return o; });
  ok('E4 the page never offers Precision Auto Care at 75% of its value', !alts.some((t) => /Precision Auto Care at 75%/.test(t)), alts.filter((t) => /Precision/.test(t)).join(' | '));
  ok('E5 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (want('F')) {
  for (const sc of ['light', 'dark']) {
    const { ctx, p } = await mk(390, sc);
    await go(p, '#refi');
    const cr = await p.evaluate(() => {
      const host = document.querySelector('#app .card') || document.querySelector('#app');
      const d = document.createElement('div'); d.className = 'seg rfseg'; d.innerHTML = '<button type="button" role="radio" aria-checked="true" class="on">Rate and term</button><button type="button" role="radio" aria-checked="false" aria-disabled="true">Cash-out</button>';
      host.appendChild(d);
      const el = d.querySelector('[aria-disabled=true]');
      const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
      const px = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const q = cx.getImageData(0, 0, 1, 1).data; return [q[0], q[1], q[2], q[3] / 255]; };
      const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
      const L = []; for (let e = el; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3] > 0) { L.push(c); if (c[3] >= 0.999) break; } }
      let bg = dark ? [0, 0, 0] : [255, 255, 255]; if (L.length && L[L.length - 1][3] >= 0.999) bg = L.pop().slice(0, 3); while (L.length) bg = over(L.pop(), bg);
      const fg0 = px(getComputedStyle(el).color), fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg);
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const a = lum(fg), b = lum(bg);
      return { cr: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), op, fg, bg };
    });
    ok('F1 ' + sc + ': a disabled method button keeps text contrast >= 4.5 (' + cr.cr.toFixed(2) + ')', cr.cr >= 4.5, JSON.stringify(cr));
    ok('F2 ' + sc + ': it is not faded with opacity (a token colour instead)', cr.op === 1, 'opacity ' + cr.op);
    await ctx.close();
  }
}

await b.close();
srv.close();
console.log((bad ? 'FAILED ' : 'PASSED ') + (n - bad) + '/' + n);
process.exit(bad ? 1 : 0);
