// INT2 browser checks for AS2 (add asset by area, Zillow link, share-in, copy for any AI) and MONEY1 / REFI1 (money accounts with recorded transfers, Refinances page).
// Those branches were written in containers with no browser; this file is the browser half they could not run.
// Runs file:// against prototype/v4/index.html, no network: every request that is not file:/data:/blob: is recorded and fails the run (Zillow is intercepted, never fetched).
//  A  sweep at 320 / 390 / 820 px, light and dark: deck address card (area + Zillow + copy for any AI open), Refinances (a pull open, How it works open),
//     Money accounts (empty; with accounts, history, add form, edit form): no sideways scroll, own text >= 12 px, controls >= 44 px tall (and icon buttons 44 wide),
//     at most one primary .btn (K34), text contrast >= 4.5 (3 for large text), no page errors
//  B  Zillow link: a tap opens a new tab at the exact search URL; the app page itself does not navigate; nothing is fetched from zillow.com
//  C  share-in: a shared Zillow link opens the deck on the address card filled in; nothing is saved until the user saves; the saved asset has the address + listing link
//  D  copy for any AI: the prompt carries only the asset's own details (no savings, income, other assets, account or money-account data)
//  E  Refinances: counts and figures equal Engine.refiOverview(S, planR) (the app's today's-dollars plan); a method choice writes h.cashOut and the plan moves like the engine says
//  F  Money accounts: create (starter + own), record a transfer, delete the record, close an account; balances equal RepData.money; everything survives a reload; the portfolio is untouched
// PW_DIR=$(npm root -g) node tests/int2/int2.e2e.mjs   (exit 1 on failure)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire((process.env.PW_DIR || path.dirname(fileURLToPath(import.meta.url))) + '/');
const { chromium } = require('playwright');
const root = process.env.INT2_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../prototype/v4'); /* INT2_ROOT = another copy of v4 (used to show a check RED on the code before a fix) */
/* served over a local http server (127.0.0.1 only), not file://: under file:// Chromium lost localStorage writes across a reload in 1-6 of 20 tries of this app (on main too), so a reload check there tests the browser, not the app. INT2_FILE=1 uses file:// anyway. */
import http from 'http';
import fs from 'fs';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const URL0 = process.env.INT2_FILE ? 'file://' + root + '/index.html' : 'http://127.0.0.1:' + srv.address().port + '/index.html';
const ONLY = process.env.INT2_ONLY ? process.env.INT2_ONLY.split(',') : null;
const want = (k) => !ONLY || ONLY.includes(k);
let bad = 0, n = 0;
const ok = (name, cond, info = '') => { n++; if (!cond) bad++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' ' + String(info).slice(0, 600))); };
const b = await chromium.launch();
const net = [];
async function mk(w, scheme, extra) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: 844 }, colorScheme: scheme || 'light', permissions: ['clipboard-read', 'clipboard-write'] }, extra || {}));
  await ctx.route((u) => /^https?:/.test(u.href) && u.hostname !== '127.0.0.1', (r) => { net.push(r.request().url()); return r.abort(); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  return { ctx, p, errs };
}
const settle = (p, ms) => p.waitForTimeout(ms || 250);
async function go(p, hash) { await p.goto(URL0 + (hash || '')); await settle(p, 700); }
async function nav(p, hash) { await p.evaluate((h) => { location.hash = h; }, hash); await settle(p, 300); }
async function toAddr(p) {
  await nav(p, '#add');
  await p.click('[data-testid=dk-open]'); await settle(p, 200);
  if (await p.locator('[data-dkpick="Single-family home"]').count()) { await p.click('[data-dkpick="Single-family home"]'); await settle(p, 400); }
  if (await p.locator('[data-dkpick="Planning to buy"]').count()) { await p.click('[data-dkpick="Planning to buy"]'); await settle(p, 400); }
  return p.locator('#dkcard').getAttribute('data-card');
}
const state = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));

/* the design grader's sweep (design-grade.js SWEEP_JS, K29-K34), plus own text >= 12 px and 44 px wide icon buttons */
const SWEEP = () => {
  const R = { ov: false, wide: [], small: [], low: [], tiny: [], narrow: [], prim: 0, primL: [], cut: [] };
  const mc = document.createElement('canvas').getContext('2d'), tw = (el, t) => { const c = getComputedStyle(el); mc.font = c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily; return mc.measureText(t).width; };
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const px = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const bgOf = (el) => { const L = []; for (let e = el; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3] > 0) { L.push(c); if (c[3] >= 0.999) break; } } let bg = dark ? [0, 0, 0] : [255, 255, 255]; if (L.length && L[L.length - 1][3] >= 0.999) bg = L.pop().slice(0, 3); while (L.length) bg = over(L.pop(), bg); return bg; };
  const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const de = document.documentElement; R.ov = de.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1;
  const seen = new Set(), name = (e) => (e.dataset && (e.dataset.testid || e.dataset.p) || (e.className && e.className.baseVal === undefined ? String(e.className).split(' ')[0] : '') || e.tagName);
  document.querySelectorAll('#app *').forEach((el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const inSvg = !!el.closest('svg'); if (r.right > innerWidth + 1 && cs.position !== 'fixed' && !inSvg && r.width > 0) R.wide.push(name(el));
    if (r.width < 1 || r.height < 1) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), isIn = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
    if (/^(BUTTON|SELECT|SUMMARY)$/.test(el.tagName) || (isIn && !/^(hidden|checkbox|radio|file|range)$/.test(el.type) && !el.readOnly) || el.getAttribute('role') === 'button') {
      if (r.height < 43.5 && !el.disabled && !el.hidden) R.small.push(name(el) + ':' + Math.round(r.height));
      if (el.tagName === 'BUTTON' && r.width < 43.5 && !el.disabled) R.narrow.push(name(el) + ':' + Math.round(r.width));
    }
    /* INT2: what a select shows, a date's year and a short chip's words must fit (the grader's clip check skips selects and dates) */
    if (el.tagName === 'SELECT' && el.selectedOptions[0]) { const c = getComputedStyle(el), av = el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 18; if (tw(el, el.selectedOptions[0].text) > av + 1) R.cut.push(name(el) + ' "' + el.selectedOptions[0].text.slice(0, 20) + '"'); }
    if (el.tagName === 'INPUT' && el.type === 'date') { const c = getComputedStyle(el), av = el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 22; if (tw(el, '12/31/2026') > av + 1) R.cut.push(name(el) + ' date ' + Math.round(av)); }
    if (el.classList.contains('chip') && el.textContent.trim().length <= 16) { const rg = document.createRange(); rg.selectNodeContents(el); const tops = new Set([...rg.getClientRects()].map((q) => Math.round(q.top))); if (tops.size > 1) R.cut.push(name(el) + ' "' + el.textContent.trim() + '" wraps'); }
    if (own && !inSvg && !(el.getAttribute('aria-hidden') === 'true' && el.closest('button.info')) /* the (i) glyph is an icon, not reading text */ && parseFloat(cs.fontSize) < 11.95) R.tiny.push(name(el) + ':' + cs.fontSize + ' "' + el.textContent.trim().slice(0, 16) + '"');
    if (own || (isIn && (el.value || el.placeholder))) {
      const fg = px(cs.color), bg = bgOf(el), f = fg[3] < 1 ? over(fg, bg) : fg.slice(0, 3), L1 = lum(f), L2 = lum(bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), key = el.tagName + String(el.className) + (el.textContent || el.value).trim().slice(0, 14);
      const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
      if (!seen.has(key)) { seen.add(key); if (cr < (big ? 3 : 4.5) && !(isIn && !el.value) && !el.closest('[aria-disabled=true],:disabled')) R.low.push(key + ' ' + cr.toFixed(2)); }
    }
    if (el.classList.contains('btn') && !el.classList.contains('plain') && !el.classList.contains('ghost') && !el.classList.contains('danger') && !el.classList.contains('danger-o') && !el.classList.contains('reorderbtn') && !el.classList.contains('chip')) { R.prim++; R.primL.push((el.textContent || '').trim().slice(0, 30)); }
  });
  return R;
};
async function sweep(p, label, errs) {
  const R = await p.evaluate(SWEEP);
  ok(label + ' no sideways scroll', !R.ov && !R.wide.length, R.wide.slice(0, 6).join(', '));
  ok(label + ' controls >= 44 px', !R.small.length && !R.narrow.length, R.small.concat(R.narrow.map((x) => 'w ' + x)).slice(0, 8).join(', '));
  ok(label + ' text >= 12 px', !R.tiny.length, R.tiny.slice(0, 6).join(', '));
  ok(label + ' at most one primary button (K34)', R.prim <= 1, R.primL.join(' | '));
  ok(label + ' contrast', !R.low.length, R.low.slice(0, 6).join(', '));
  ok(label + ' select text, dates and short chips are not cut off', !R.cut.length, R.cut.slice(0, 6).join(', '));
  if (errs) ok(label + ' no page errors', !errs.length, errs.join(' | '));
}

const optOf = (p, sel, name) => p.evaluate(([s, nm]) => { const o = [...document.querySelector(s).options].find((x) => x.text.startsWith(nm)); return o ? o.value : null; }, [sel, name]);
async function transfer(p, from, to, amount, memo) {
  await p.selectOption('[data-testid=mn-from]', await optOf(p, '[data-testid=mn-from]', from)); await p.selectOption('[data-testid=mn-to]', await optOf(p, '[data-testid=mn-to]', to));
  await p.fill('[data-testid=mn-amount]', amount); if (memo) await p.fill('[data-testid=mn-memo]', memo);
  await p.click('[data-testid=mn-record]'); await settle(p, 250);
}
/* the screens, each reached the way a user does */
const SCREENS = {
  'deck-addr': async (p) => { await go(p); await toAddr(p); await p.fill('[data-dkf="addr:0"]', 'Cobb County, GA'); await settle(p, 150); if (await p.locator('[data-testid=dk-ai-open]').count()) { await p.click('[data-testid=dk-ai-open]'); await settle(p, 150); } },
  'refi': async (p) => { await go(p, '#refi'); const t = p.locator('[data-testid=rf-pull-toggle]').first(); if (await t.count()) { await t.click(); await settle(p, 200); } await p.click('[data-rf-how]'); await settle(p, 150); },
  'money-empty': async (p) => { await go(p, '#money'); },
  'money-full': async (p) => {
    await go(p, '#money'); await p.click('[data-testid=mn-starter]'); await settle(p, 250);
    await transfer(p, 'Personal', 'Trust', '1200');
    await p.locator('[data-testid=mn-account-toggle]').first().click(); await settle(p, 150);
    await p.click('[data-testid=mn-add]'); await settle(p, 150);
  },
  'money-edit': async (p) => {
    await go(p, '#money'); await p.click('[data-testid=mn-starter]'); await settle(p, 250);
    await p.locator('[data-testid=mn-account-toggle]').first().click(); await settle(p, 150);
    await p.click('[data-testid=mn-edit]'); await settle(p, 150);
  },
};
if (want('A'))
  for (const scheme of ['light', 'dark'])
    for (const w of [320, 390, 820])
      for (const [nm, fn] of Object.entries(SCREENS)) {
        const { ctx, p, errs } = await mk(w, scheme);
        try { await fn(p); await sweep(p, 'A ' + nm + ' ' + w + ' ' + scheme, errs); } catch (e) { ok('A ' + nm + ' ' + w + ' ' + scheme + ' reachable', false, e.message.split('\n')[0]); }
        await ctx.close();
      }


/* B Zillow link: new tab at the exact URL, the app page stays, zillow.com is never fetched (the route aborts every http(s) request) */
if (want('B'))
  for (const w of [320, 390]) {
    const { ctx, p, errs } = await mk(w, 'light');
    await go(p); await toAddr(p);
    await p.fill('[data-dkf="addr:0"]', 'Cobb County, GA'); await settle(p, 150);
    const url0 = p.url(), n0 = net.length;
    const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null), p.click('[data-testid=dk-zillow]')]);
    await settle(p, 300);
    const asked = net.slice(n0);
    net.splice(n0); /* the new tab's own request to zillow.com was aborted by the route: it is the tab the user opened, not a fetch by the app */
    ok('B ' + w + ' Zillow opens in a new tab', !!tab);
    ok('B ' + w + ' the new tab asks for the exact search URL', asked.length === 1 && asked[0] === 'https://www.zillow.com/homes/Cobb-County,-GA_rb/', asked.join(' '));
    ok('B ' + w + ' the app page does not navigate', p.url() === url0 && (await p.locator('#dkcard').getAttribute('data-card')) === 'addr', p.url());
    ok('B ' + w + ' no page errors', !errs.length, errs.join(' | '));
    await ctx.close();
  }

/* C share-in: the shared link fills the address card; nothing is saved until the user saves */
if (want('C')) {
  const { ctx, p, errs } = await mk(390, 'light');
  await go(p);
  const ids0 = (await state(p)).houses.map((h) => h.id);
  const L = 'https://www.zillow.com/homedetails/12-Pine-Dr-Powder-Springs-GA-30127/3_zpid/';
  await p.goto(URL0 + '?title=Zillow&text=' + encodeURIComponent('Check out this home I found on Zillow.') + '&url=' + encodeURIComponent(L)); await settle(p, 800);
  ok('C share-in opens the address card filled in', (await p.locator('#dkcard').getAttribute('data-card')) === 'addr' && (await p.inputValue('[data-dkf="addr:0"]')) === '12 Pine Dr, Powder Springs, GA 30127');
  ok('C share-in shows the listing link', (await p.locator('[data-testid=dk-zillow]').getAttribute('href')) === L);
  ok('C nothing is saved before the user confirms', JSON.stringify((await state(p)).houses.map((h) => h.id)) === JSON.stringify(ids0));
  await p.reload(); await settle(p, 800);
  ok('C a reload does not share again (address bar cleaned)', !/text=|url=/.test(p.url()) && JSON.stringify((await state(p)).houses.map((h) => h.id)) === JSON.stringify(ids0), p.url());
  await p.goto(URL0 + '?url=' + encodeURIComponent(L)); await settle(p, 800);
  await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await settle(p, 80);
  for (let i = 0; i < 40 && !(await p.locator('[data-dksave]').count()); i++) { await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await settle(p, 60); }
  for (const [c, v] of [['price', '289000'], ['rent', '2150']]) { await p.click('[data-dkjump="' + c + '"]'); await settle(p, 120); await p.fill('[data-dkf="' + c + ':0"]', v); for (let i = 0; i < 40 && !(await p.locator('[data-dksave]').count()); i++) { await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await settle(p, 60); } }
  await p.click('[data-dksave]'); await settle(p, 400);
  const S1 = await state(p), a = S1.houses.slice(-1)[0];
  ok('C after Add: one new planned asset, last in the buy order, with the address and link', S1.houses.length === ids0.length + 1 && JSON.stringify(S1.houses.slice(0, -1).map((h) => h.id)) === JSON.stringify(ids0) && a.addr === '12 Pine Dr, Powder Springs, GA 30127' && a.listingUrl === L && a.status === 'planned' && a.price === 289000, JSON.stringify([a.addr, a.listingUrl, a.status, a.price]));
  ok('C no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

/* D copy for any AI: only the asset's own details */
if (want('D')) {
  const { ctx, p, errs } = await mk(390, 'light');
  await go(p);
  const S0 = await state(p);
  await toAddr(p);
  await p.fill('[data-dkf="addr:0"]', '30101'); await settle(p, 150);
  await p.click('[data-testid=dk-ai-copy]'); await settle(p, 250);
  const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const txt = clip || (await p.locator('[data-testid=dk-ai-text]').inputValue().catch(() => ''));
  ok('D the prompt was copied', /30101/.test(txt) && /house-listing\/1/.test(txt), txt.slice(0, 120));
  const fmt = (v) => [String(Math.round(v)), Math.round(v).toLocaleString('en-US')];
  const P = S0.p || {}, leaks = [];
  for (const [k, v] of Object.entries(P)) if (typeof v === 'number' && Math.abs(v) >= 1000 && fmt(v).some((f) => txt.includes(f))) leaks.push('S.p.' + k + '=' + v);
  for (const h of S0.houses) if (h.addr && h.addr.length > 4 && txt.includes(h.addr)) leaks.push('asset ' + h.addr);
  if (/@|password|token|supabase|income|salary|savings|net worth/i.test(txt)) leaks.push('personal word: ' + (txt.match(/@|password|token|supabase|income|salary|savings|net worth/i) || [])[0]);
  ok('D no personal data in the prompt (savings, income, other assets, account)', !leaks.length, leaks.join(', '));
  ok('D no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

/* E Refinances: the page shows the engine's numbers (today's dollars = Engine.planR) */
if (want('E')) {
  const { ctx, p, errs } = await mk(390, 'light');
  await go(p, '#refi');
  const X = await p.evaluate(() => { const R = Engine.refiOverview(window.__app.state, { planOf: Engine.planR }); return { sum: R.sum, pulls: R.pulls.map((u) => ({ id: u.id, name: u.name, amount: u.amount, ok: u.options.cashout.ok, cash: u.options.cashout.cash })), due: R.events.filter((e) => e.kind === 'due').length, moves: R.moves.length, ideas: R.ideas.length, line: R.line }; });
  const txt = async (s) => (await p.locator(s).first().innerText().catch(() => '')).trim();
  const num = (t) => +String(t).replace(/[^0-9.\-]/g, '');
  ok('E header: Refinances', (await txt('#app h2')) === 'Refinances');
  ok('E loans that come due = engine', num(await txt('[data-testid=rf-k-due]')) === X.sum.due && (await p.locator('[data-testid=rf-due]').count()) === X.due, [await txt('[data-testid=rf-k-due]'), X.sum.due]);
  ok('E purchases that borrow = engine', num(await txt('[data-testid=rf-k-pulls]')) === X.sum.pulls && (await p.locator('[data-testid=rf-pull]').count()) === Math.min(8, X.pulls.length), [await txt('[data-testid=rf-k-pulls]'), X.sum.pulls]);
  ok('E cash out planned = engine', Math.abs(num(await txt('[data-testid=rf-k-cash]')) - Math.round(X.sum.cash)) <= 1, [await txt('[data-testid=rf-k-cash]'), X.sum.cash]);
  const rows = await p.locator('[data-testid=rf-pull] .rfnm').allInnerTexts();
  ok('E each purchase row: name and amount borrowed = engine', rows.length && rows.every((t, i) => t.includes(X.pulls[i].name) && t.includes('$' + Math.round(X.pulls[i].amount).toLocaleString('en-US'))), rows[0] + ' vs ' + JSON.stringify(X.pulls[0]));
  ok('E credit line rate = engine', (await txt('[data-testid=rf-line]')).includes((Math.round(X.line.rate * 100) / 100) + '%'), X.line.rate);
  const mv = await p.locator('[data-testid=rf-moves] li').count();
  ok('E where the money goes lists the engine moves', mv === Math.min(10, X.moves), mv + ' vs ' + X.moves);
  const u = X.pulls.find((x) => x.ok);
  if (u) {
    const id0 = u.id, before = JSON.stringify((await state(p)).houses.map((h) => [h.id, h.price, h.rent]));
    await p.locator('[data-testid=rf-pull][data-id="' + id0 + '"] [data-testid=rf-pull-toggle]').click(); await settle(p, 200);
    await p.click('[data-testid="rf-pull-' + id0 + '-cashout"]'); await settle(p, 400);
    const after = await p.evaluate((id) => { const S = window.__app.state, R = Engine.refiOverview(S, { planOf: Engine.planR }); return { co: S.houses.filter((h) => h.cashOut).map((h) => h.cashOut.for), pco: R.sum.pullsCashOut, m: R.pulls.find((x) => x.id === id) }; }, id0);
    ok('E choosing Cash-out for a purchase writes one cash-out tagged with that purchase', after.co.length === 1 && after.co[0] === id0 && after.pco === 1, JSON.stringify(after.co));
    ok('E the page shows Cash-out chosen', (await p.locator('[data-testid="rf-pull-' + id0 + '-cashout"]').getAttribute('aria-checked')) === 'true');
    ok('E the assets themselves are unchanged (only h.cashOut)', JSON.stringify((await state(p)).houses.map((h) => [h.id, h.price, h.rent])) === before);
    await p.reload(); await settle(p, 900);
    ok('E the choice survives a reload', (await p.evaluate(() => window.__app.state.houses.filter((h) => h.cashOut).length)) === 1);
    await p.locator('[data-testid=rf-pull][data-id="' + id0 + '"] [data-testid=rf-pull-toggle]').click(); await settle(p, 200);
    await p.click('[data-testid="rf-pull-' + id0 + '-line"]'); await settle(p, 400);
    ok('E back to Line removes it', (await p.evaluate(() => window.__app.state.houses.filter((h) => h.cashOut).length)) === 0);
  } else ok('E a purchase that can cash out exists in the default plan', false, 'none');
  ok('E no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

/* F Money accounts: records only; create, transfer, delete, close; persistence; the portfolio is untouched */
if (want('F')) {
  const { ctx, p, errs } = await mk(390, 'light');
  await go(p, '#money');
  const port0 = JSON.stringify((await state(p)).houses), cash = await p.evaluate(() => Math.max(0, +window.__app.state.p.cash || 0));
  const led = () => p.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-money') || 'null'));
  const bal = (L, nm) => { const a = L.accounts.find((x) => x.name === nm); return a.opening + L.transfers.filter((t) => t.status !== 'failed' && t.to === a.id).reduce((s, t) => s + t.amount, 0) - L.transfers.filter((t) => t.status !== 'failed' && t.from === a.id).reduce((s, t) => s + t.amount, 0); };
  const shown = async (nm) => (await p.locator('[data-testid=mn-account]', { hasText: nm }).first().locator('[data-testid=mn-balance]').innerText()).trim();
  const $ = (v) => '$' + Math.round(v).toLocaleString('en-US');
  ok('F empty page says records only', /does not move real money/.test(await p.locator('[data-testid=mn-records]').innerText()));
  await p.click('[data-testid=mn-starter]'); await settle(p, 300);
  let L = await led();
  ok('F starter: Personal (your savings) and Trust ($0)', L && L.accounts.length === 2 && bal(L, 'Personal') === cash && bal(L, 'Trust') === 0, JSON.stringify(L && L.accounts));
  const pl = await p.locator('[data-testid=mn-planned] li b').first().innerText().catch(() => '');
  const pe = await p.evaluate(() => { const R = Engine.refiOverview(window.__app.state, { planOf: Engine.planR }), m = R.moves.find((x) => x.kind === 'line-draw' || x.kind === 'refi-cash'); return m ? Math.round(m.amount) : null; });
  ok('F planned transfers show whole dollars, as Refinances does', pe === null || pl.endsWith('$' + pe.toLocaleString('en-US')), pl + ' vs ' + pe);
  await p.click('[data-testid=mn-add]'); await settle(p, 150);
  await p.fill('[data-testid=mn-a-name]', 'Business'); await p.fill('[data-testid=mn-a-opening]', '500');
  await p.click('[data-testid=mn-add-save]'); await settle(p, 300);
  L = await led();
  ok('F add an account', L.accounts.length === 3 && bal(L, 'Business') === 500);
  await transfer(p, 'Personal', 'Trust', '1200', 'down payment fund');
  L = await led();
  ok('F record a transfer: one record, both balances move', L.transfers.length === 1 && bal(L, 'Trust') === 1200 && bal(L, 'Personal') === cash - 1200 && L.transfers[0].memo === 'down payment fund' && L.transfers[0].status === 'recorded', JSON.stringify(L.transfers));
  ok('F balances on the page = the ledger', (await shown('Trust')) === $(1200) && (await shown('Personal')) === $(cash - 1200), [await shown('Trust'), await shown('Personal')]);
  await transfer(p, 'Business', 'Trust', '900');
  ok('F a transfer that would take an account below $0 is refused and nothing is recorded', (await led()).transfers.length === 1 && /below zero/.test(await p.locator('[data-testid=mn-err]').innerText().catch(() => '')), await p.locator('[data-testid=mn-err]').innerText().catch(() => 'no message'));
  await p.locator('[data-testid=mn-account]', { hasText: 'Trust' }).locator('[data-testid=mn-account-toggle]').click(); await settle(p, 150);
  ok('F the account shows its history', (await p.locator('[data-testid=mn-history] li').count()) === 1);
  await p.reload(); await settle(p, 900);
  L = await led();
  ok('F after a reload: accounts, transfer and balances are all there', (await p.locator('[data-testid=mn-account]').count()) === 3 && (await shown('Trust')) === $(1200) && L.transfers.length === 1);
  await p.locator('[data-testid=mn-account]', { hasText: 'Trust' }).locator('[data-testid=mn-account-toggle]').click(); await settle(p, 150);
  await p.click('[data-testid=mn-del]'); await settle(p, 300);
  L = await led();
  ok('F delete the record: balances go back', L.transfers.length === 0 && bal(L, 'Trust') === 0 && bal(L, 'Personal') === cash);
  await p.locator('[data-testid=mn-account]', { hasText: 'Business' }).locator('[data-testid=mn-account-toggle]').click(); await settle(p, 150);
  await p.locator('[data-testid=mn-account]', { hasText: 'Business' }).locator('[data-testid=mn-close]').click(); await settle(p, 300);
  L = await led();
  ok('F an account with no history can be removed', L.accounts.length === 2 && !L.accounts.some((a) => a.name === 'Business'), JSON.stringify(L.accounts.map((a) => a.name)));
  await p.reload(); await settle(p, 900);
  ok('F after a second reload: 2 accounts, no transfers', (await p.locator('[data-testid=mn-account]').count()) === 2 && ((await led()) || { transfers: [1] }).transfers.length === 0, (await p.locator('[data-testid=mn-account]').count()) + ' ' + JSON.stringify(await led()) + ' ' + p.url() + ' ' + JSON.stringify(await p.evaluate(() => Object.keys(localStorage))));
  ok('F the portfolio is untouched by money accounts', JSON.stringify((await state(p)).houses) === port0);
  const keys = await p.evaluate(() => Object.keys(localStorage));
  ok('F the ledger is in its own key', keys.includes('rep-v4-money'));
  ok('F no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

/* G K46 header gutter (REFI1 added Refinances to the header): at every phone / split width the header buttons stay inside the --gpage gutter (20 px under 600, 32 px from 600) */
if (want('G')) {
  const { ctx, p, errs } = await mk(320, 'light', { isMobile: true, hasTouch: true });
  const bad = [];
  for (const scheme of ['light', 'dark']) for (const w of [320, 340, 359, 360, 375, 390, 414, 430, 440, 480, 507, 529, 530, 545, 560, 599, 600, 678]) {
    await p.emulateMedia({ colorScheme: scheme }); await p.setViewportSize({ width: w, height: 1024 }); await go(p, '#');
    const r = await p.evaluate(() => { const hb = document.querySelector('.mast .hb'); if (!hb) return null; const q = hb.getBoundingClientRect(); return { L: q.left, R: innerWidth - q.right }; });
    const need = w < 600 ? 20 : 32;
    if (!r || r.L < need - 1.5 || r.R < need - 1.5) bad.push(scheme[0] + w + ':' + (r ? Math.round(r.L) + '/' + Math.round(r.R) : 'no header'));
  }
  ok('G the header buttons keep the side gutter at 320-678 px', !bad.length, bad.join(' '));
  ok('G no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

console.log('requests to the network: ' + net.length + (net.length ? ' ' + [...new Set(net)].slice(0, 5).join(' ') : ''));
ok('nothing was fetched from the network', !net.length, [...new Set(net)].join(' '));
await b.close();
srv.close();
console.log(bad ? 'FAIL ' + bad + ' of ' + n : 'PASS INT2 e2e (' + n + ' checks)');
process.exit(bad ? 1 : 0);
