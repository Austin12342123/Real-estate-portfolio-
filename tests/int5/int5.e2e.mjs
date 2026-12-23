// INT5 browser checks for the independent grade (B+) of v115 findings.
//  A  E-INT5-1: a stored business cash-out above the business limit (Settings: Max loan vs value (business)) is skipped by the plan; the dashboard (next to Health),
//     the Timeline and the Refinances page each say so in plain words, naming the asset, the % asked, the limit used and where to change it (Settings)
//  B  E-INT5-1: typing 75 in a business's 'New loan vs value' box shows the value really used (50) and says why; the 'Could cash out' list shows the % each idea uses
//  C  E-INT5-3: restoring a backup never loses the device's money ledger: an empty or malformed money section ({}, [], {accounts:'x'}) changes nothing; a valid ledger in the
//     backup does not replace a non-empty device ledger (Austin: "keep the devices"); the person is told plainly; an empty device takes the backup's ledger
//     (a raw stored ledger the app cannot read is kept in rep-v4-money-prev first); the restore prompt says the money records on the device are kept
// PW_DIR=$(npm root -g) node tests/int5/int5.e2e.mjs   (exit 1 on failure; INT5_ONLY=A,B to run some; INT5_ROOT=<another v4 copy> to show RED on old code)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || path.dirname(fileURLToPath(import.meta.url))) + '/');
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.INT5_ROOT || path.resolve(here, '../../prototype/v4');
const E = createRequire(import.meta.url)(path.join(root, 'engine.js'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); const ff = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f; if (!ff.startsWith(root) || !fs.existsSync(ff)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(ff)] || 'application/octet-stream' }); fs.createReadStream(ff).pipe(r); });
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const URL0 = 'http://127.0.0.1:' + srv.address().port + '/index.html';
const ONLY = process.env.INT5_ONLY ? process.env.INT5_ONLY.split(',') : null;
const want = (k) => !ONLY || ONLY.includes(k);
let bad = 0, n = 0;
const ok = (name, cond, info = '') => { n++; if (!cond) bad++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' ' + String(info).slice(0, 700))); };
const b = await chromium.launch();
const DATA_V = +(fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/const DATA_V = (\d+)/) || [0, 0])[1];
const settle = (p, ms) => p.waitForTimeout(ms || 250);
/* a page whose stored portfolio is S (written once per context, before the app boots) */
async function mk(S, w) {
  const ctx = await b.newContext({ viewport: { width: w || 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:/.test(u.href) && u.hostname !== '127.0.0.1', (r) => r.abort());
  if (S) await ctx.addInitScript((js) => { try { if (!sessionStorage.getItem('int5-seeded')) { localStorage.setItem('rep-v4', js); sessionStorage.setItem('int5-seeded', '1'); } } catch (e) {} }, JSON.stringify(Object.assign({}, S, { v: DATA_V })));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  return { ctx, p, errs };
}
async function nav(p, hash) { await p.evaluate((h) => { location.hash = h; }, hash); await settle(p, 400); }
const seed = () => E.normalize(E.seed());
/* the plan where the owned business can cash out (tests/refi bizSource) */
const bizSource = () => {
  const s = seed();
  s.houses = s.houses.filter((h) => ['auto', 'birch', 'linden'].includes(h.id));
  /* EXPECTATION CHANGE (SEP1): the business was owned and paid for the planned home; an owned asset never does now, so it is the plan's first buy (from savings) and still the source */
  Object.assign(s.houses.find((h) => h.id === 'auto'), { dp: 75, status: 'planned', paid: 0, buyIn: 0 });
  s.houses.sort((x, y) => (x.id === 'auto' ? 0 : 1) - (y.id === 'auto' ? 0 : 1));
  Object.assign(s.houses.find((h) => h.id === 'birch'), { buyIn: 12, price: 1200000, rent: 10800 });
  s.p.cash = 880000; /* was 0 */
  return s;
};
const txt = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((n) => n.textContent.replace(/\s+/g, ' ').trim()).join(' | '), sel);

if (want('A')) {
  const S = seed();
  /* EXPECTATION CHANGE (SEP1): the business was owned and its notice stood on every page; Planned pages now speak of planned assets only, so A uses a planned business, and A5 checks that an owned one's notice is on Real */
  Object.assign(S.houses.find((h) => h.id === 'auto'), { status: 'planned', paid: 0, buyIn: 0 });
  S.houses.find((h) => h.id === 'auto').cashOut = { after: 6, ltv: 75, rate: 7.5, term: 300, costPct: 2 };
  const { ctx, p, errs } = await mk(S);
  await p.goto(URL0 + '#'); await settle(p, 900);
  const words = (t) => /Precision Auto Care/.test(t) && /75%/.test(t) && /50%/.test(t) && /Max loan vs value \(business\)/.test(t) && /Settings/.test(t);
  for (const [k, hash] of [['dashboard', '#'], ['Timeline', '#timeline'], ['Refinances', '#refi']]) {
    await nav(p, hash);
    const t = await txt(p, '[data-testid=co-cap-note]');
    const go = await p.locator('[data-testid=co-cap-note] [data-go=settings]').count();
    ok('A1 ' + k + ': a notice names the skipped business cash-out, the % asked, the limit used and the Settings box to change', words(t) && go > 0, JSON.stringify({ t, go }));
  }
  await nav(p, '#');
  const order = await p.evaluate(() => { const a = document.querySelector('[data-testid=co-cap-note]'), h = document.querySelector('[data-testid=checks]'); return !!(a && h && a.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok('A2 dashboard: the notice sits right above Health', order);
  /* a business record within the limit: no notice anywhere */
  await p.evaluate((dv) => { const s = JSON.parse(localStorage.getItem('rep-v4')); s.houses.find((h) => h.id === 'auto').cashOut.ltv = 40; localStorage.setItem('rep-v4', JSON.stringify(s)); }, DATA_V);
  await p.reload(); await settle(p, 800);
  let none = 0;
  for (const hash of ['#', '#timeline', '#refi']) { await nav(p, hash); none += await p.locator('[data-testid=co-cap-note]').count(); }
  ok('A3 a business cash-out within the limit shows no notice', none === 0, 'notices ' + none);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('rep-v4')), h = s.houses.find((x) => x.id === 'auto'); h.status = 'owned'; h.paid = 12; h.cashOut.ltv = 75; localStorage.setItem('rep-v4', JSON.stringify(s)); });
  await p.reload(); await settle(p, 800); await nav(p, '#');
  const onPlanned = await p.locator('[data-testid=co-cap-note]').count();
  await p.click('[data-testid=tab-real]'); await settle(p, 400);
  ok('A5 the notice of an owned business is on Real, not on Planned', onPlanned === 0 && words(await txt(p, '[data-testid=co-cap-note]')), 'planned ' + onPlanned);
  ok('A4 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (want('B')) {
  const S = bizSource(), u = E.refiOverview(S).pulls.find((x) => x.options.cashout.srcId === 'auto');
  const r = E.refiSetPull(S, u.id, 'cashout');
  r.set.forEach((x) => (S.houses.find((h) => h.id === x.id).cashOut = x.cashOut));
  const { ctx, p, errs } = await mk(S);
  await p.goto(URL0 + '#refi'); await settle(p, 900);
  await p.click('[data-rf-open="' + u.id + '"]'); await settle(p, 300);
  const box = p.locator('input[data-p="h.auto.coLtv"]');
  ok('B0 the business cash-out record is at the limit (50)', (await box.count()) === 1 && (await box.inputValue()) === '50', await box.count());
  await box.fill('75');
  await box.press('Tab'); await settle(p, 200);
  const shown = await p.locator('input[data-p="h.auto.coLtv"]').inputValue(), hint = await txt(p, '#app .chint');
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('rep-v4')).houses.find((h) => h.id === 'auto').cashOut.ltv);
  ok('B1 typing 75 for a business: the box shows 50, the value used', shown === '50' && stored === 50, JSON.stringify({ shown, stored }));
  ok('B2 and a note says why (the business limit, 50%, in Settings)', /50%/.test(hint) && /business/i.test(hint) && /Settings/.test(hint), hint);
  const help = await txt(p, '[data-testid=rf-co-cap-help]');
  ok('B3 a lasting line under the business boxes says the limit and where to change it', /50%/.test(help) && /Max loan vs value \(business\)/.test(help), help);
  /* the ideas list: the business idea is at 50%, and the note does not claim 75% for it */
  const S2 = bizSource();
  await p.evaluate((js) => { localStorage.setItem('rep-v4', js); }, JSON.stringify(Object.assign({}, S2, { v: DATA_V })));
  await p.reload(); await settle(p, 900);
  const R2 = E.refiOverview(S2), idea = R2.ideas.find((x) => x.id === 'auto');
  const li = await txt(p, '[data-testid=rf-ideas] li:has([data-rf-plan=auto])'), note = await txt(p, '[data-testid=rf-ideas] > p.note'), dl = await p.locator('[data-rf-plan=auto]').getAttribute('data-ltv');
  ok('B4 Could cash out: the business idea says 50% and plans at 50 (engine ' + (idea && idea.ltv) + ')', !!idea && idea.ltv === 50 && /50%/.test(li) && dl === '50', JSON.stringify({ li, dl }));
  ok('B5 Could cash out: the note names both loan sizes it uses (75% real estate, 50% business)', /75%/.test(note) && /50%/.test(note), note);
  ok('B6 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (want('C')) {
  const { ctx, p, errs } = await mk(null);
  await p.goto(URL0 + '#'); await settle(p, 700);
  const SEED_LEDGER = () => {
    const MD = RepData.money, M = MD.fresh(), d = MD.today(new Date());
    MD.addAccount(M, { name: 'Personal', kind: 'personal', opening: 5000, openedAt: '2026-01-02' }, d);
    MD.addAccount(M, { name: 'Trust', kind: 'trust', opening: 0, openedAt: '2026-01-02' }, d);
    const ids = M.accounts.map((x) => x.id);
    MD.addTransfer(M, { from: ids[0], to: ids[1], amount: 1234.5, date: '2026-02-03', memo: 'seed' }, d);
    return MD.save(localStorage, M);
  };
  const ledger = () => p.evaluate(() => { const M = RepData.money.load(localStorage); return { accounts: M.accounts.map((a) => a.name).sort(), transfers: M.transfers.map((t) => t.amount + ':' + t.memo) }; });
  const toBackup = async () => { await nav(p, '#assumptions'); const s = p.locator('[data-coll=backup]'); if ((await s.getAttribute('aria-expanded')) !== 'true') { await s.click(); await settle(p, 200); } };
  const restore = async (text, checkPrompt) => {
    await toBackup(p);
    await p.fill('#bkin', text); await p.click('[data-restore-text]'); await settle(p, 200);
    const prompt = checkPrompt ? await txt(p, '[data-import-yes]') + ' || ' + (await p.evaluate(() => { const y = document.querySelector('[data-import-yes]'); const c = y && (y.closest('.confirm,.card,section,div')); return c ? c.textContent.replace(/\s+/g, ' ') : ''; })) : '';
    await p.click('[data-import-yes]'); await settle(p, 400);
    return prompt;
  };
  ok('C0 a ledger with 2 accounts and 1 transfer is stored', await p.evaluate(SEED_LEDGER));
  await p.reload(); await settle(p, 700);
  const dev = await ledger();
  await toBackup(p);
  await p.click('[data-export]'); await settle(p, 200);
  const bk = JSON.parse(await p.locator('#bkout').inputValue());
  const prompt = await restore(JSON.stringify(Object.assign({}, bk, { money: undefined })), true);
  ok('C1 the restore prompt says the accounts and money records on this device are kept', /money records/i.test(prompt) && /kept/i.test(prompt), prompt);
  for (const [k, m] of [['{}', {}], ['[]', []], ["{accounts:'x'}", { accounts: 'x' }], ['{accounts:[], transfers:[]}', { v: 1, accounts: [], transfers: [], picks: {} }]]) {
    await restore(JSON.stringify(Object.assign({}, bk, { money: m })));
    const l = await ledger(), msg = await txt(p, '[data-testid=undo-banner]');
    ok('C2 a backup with money: ' + k + ' keeps the device ledger (2 accounts, 1 transfer) and says so', JSON.stringify(l) === JSON.stringify(dev) && /kept/i.test(msg), JSON.stringify({ l, msg }));
  }
  /* a valid ledger in the backup that differs: the device's non-empty ledger stays (Austin, Dec 16: "keep the devices") */
  const other = Object.assign({}, bk, { money: Object.assign({}, bk.money, { accounts: bk.money.accounts.slice(0, 1), transfers: [] }) });
  await restore(JSON.stringify(other));
  const l3 = await ledger(), msg3 = await txt(p, '[data-testid=undo-banner]');
  ok("C3 a backup with its own ledger does not replace the device's ledger; the person is told the backup's money records were not restored", JSON.stringify(l3) === JSON.stringify(dev) && /were kept/.test(msg3) && /not restored/.test(msg3), JSON.stringify({ l3, msg3 }));
  /* an empty device takes the backup's ledger; a raw stored ledger the app cannot read (picks without accounts) is kept in rep-v4-money-prev first */
  const raw = '{"v":1,"seq":3,"accounts":[],"transfers":[],"picks":{"refi-1":"acct-9"}}';
  await p.evaluate((raw) => localStorage.setItem('rep-v4-money', raw), raw);
  await restore(JSON.stringify(other));
  const l4 = await ledger(), prev = await p.evaluate(() => localStorage.getItem('rep-v4-money-prev'));
  ok("C4 an empty device ledger takes the backup's (1 account); what was stored is kept in rep-v4-money-prev", JSON.stringify(l4.accounts) === '["Personal"]' && prev === raw, JSON.stringify({ l4, prev }));
  ok('C5 no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
srv.close();
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
