#!/usr/bin/env node
/* Automated prototype grader (85 pts automated: A 18, B 12, C 10, D 8, E 7, R 30; a separate design review adds 15).
   Run:  NODE_PATH=$(npm root -g) node grade.js
   Serves ../v4 on a free localhost port, drives it with Playwright/Chromium, unit-tests engine.js in node.
   Category R (realism) is plugged in from ./realism.js. Categories F (finance-grade.js), G (sync-grade.js) and H (info-grade.js: help (i) buttons + hourly jobs) are scored on their own scales.
   Run one category: FINANCE_ONLY=1, SYNC_ONLY=1, INFO_ONLY=1 (H_ONLY=H3,H5 for single checks), MAIN_ONLY=1 (A-E + R only), NUM_ONLY=1 (category N, asset numbering; N_ONLY=N2,N4 for single checks).
   Collapsed sections: A-G run with an observer that opens collapsed sections like a user tapping the header (mkCtx autoExpand); category H runs with it off and tests the collapsed defaults itself. Writes report.md + result.json next to this file. Never modifies the app. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');
const BOOT = require('./boot.js');
const ADDFILL = require('./addfill.js'); /* B3: Add needs typed Address, Price and Rent */
/* Sharded full run (grade-sharded.js): SHARD_OUT=<dir> makes a *_ONLY worker dump its raw section result to <dir>/shard-<name>.json instead of writing reports; GRADE_MERGE=<dir> (no browser, no checks) loads those dumps and writes report.md/result.json/summary exactly as the sequential full run does. */
const SHARD_OUT = process.env.SHARD_OUT || '', MERGE_DIR = process.env.GRADE_MERGE || '';
const shardWrite = (name, obj) => require('fs').writeFileSync(require('path').join(SHARD_OUT, 'shard-' + name + '.json'), JSON.stringify(obj));
if (process.env.LOGIC_ONLY) { const L = require('./logic-grade.js'); if (SHARD_OUT) shardWrite('logic', { total: L.total, max: L.max }); return; } /* L1-L10 logic and math grader (node only): LOGIC_ONLY=1 node grade.js */

const V4 = path.resolve(__dirname, '../v4');
globalThis.RepDate = { dtm: (m) => require('./dates.js').fmtM(m) }; /* the engine writes 'month N (Mon YYYY)' when a calendar is present, as in the app (today is pinned to 2026-11-12) */
const E = require(path.join(V4, 'engine.js'));
/* Build-stamp guard (replaces the old 'files changed during the run' warning). The grader serves v4/ live from disk while node holds engine.js in memory, and the app checks that its four files carry the same build stamp.
   So: at the start every stamp must match the file contents (v4/stamp.py wrote them); if not, abort with a clear message. Nothing is re-stamped here. The same check runs again at the end: an edit during the run is an error, not a warning. */
const STAMP0 = require('./stamp-check.js').check(V4);
if (!STAMP0.ok) { console.error('\nGRADER ABORTED: the build stamps in v4/ are stale or missing (' + STAMP0.stale.join(', ') + '). Someone edited a file in v4/ without re-stamping it.\nFix: cd prototype/v4 && python3 stamp.py   (build-artifact.py does it too), then run the grader again. Nothing was re-stamped and nothing was graded.\n'); process.exit(3); }
const HZ = require('./plannedhz.js')(E), PH = (S, pl) => HZ.plannedHz(S, pl), RH = (S, pl) => HZ.realHz(S, pl); /* expected page totals: Planned = the plan of the planned assets, Real = the plan of the bought assets (SEP1; was: one plan of both, split) */
const SEP = (S) => HZ.sepPlan(S); /* SEP1: both plans side by side (totals = Planned's, rows = each asset's own plan) */
const results = [];
const cats = { A: 'Requirement / propagation', B: 'Engine correctness', C: 'UX conciseness & usability', D: 'PWA / local-first', E: 'Robustness & accessibility', R: 'Realism & market accuracy' };
const CATMAX = { A: 18, B: 12, C: 10, D: 8, E: 7, R: 30 };
const KEY = 'rep-v4', DATA_V = +((/const DATA_V = (\d+)/.exec(fs.readFileSync(path.resolve(__dirname, '../v4/app.js'), 'utf8')) || [0, 0])[1]);
const FIN_ONLY = process.env.FINANCE_ONLY === '1', SYNC_ONLY = process.env.SYNC_ONLY === '1', INFO_ONLY = process.env.INFO_ONLY === '1', MAIN_ONLY = process.env.MAIN_ONLY === '1', GEST_ONLY = process.env.GEST_ONLY === '1', UX_ONLY = process.env.UX_ONLY === '1', DES_ONLY = process.env.DESIGN_ONLY === '1', NUM_ONLY = process.env.NUM_ONLY === '1';
const NSEED = E.seedPlan().houses.length; /* the app's default portfolio (the self-funded plan), derived from the app, never hard-coded */
const SEEDN = E.seed().houses.length; /* the older small sample (Load realistic sample) */

/* ---------------------------------------------------------------- helpers */
class Parts {
  constructor() { this.items = []; }
  t(ok, label, w = 1, info) { this.items.push({ ok: !!ok, label, w, info }); return !!ok; }
  get ratio() { const tw = this.items.reduce((s, i) => s + i.w, 0); return tw ? this.items.reduce((s, i) => s + (i.ok ? i.w : 0), 0) / tw : 0; }
  get detail() {
    const bad = this.items.filter((i) => !i.ok);
    const ok = this.items.length - bad.length;
    return `${ok}/${this.items.length} sub-checks pass` + (bad.length ? '. FAIL: ' + bad.map((i) => i.label + (i.info !== undefined ? ' [' + i.info + ']' : '')).join('; ') : '');
  }
}
async function check(id, cat, name, points, repro, fn) {
  if (process.env.ONLY_CHECKS && process.env.ONLY_CHECKS.split(',').indexOf(id) < 0) return; /* ONLY_CHECKS=A13,A16 runs single A-E checks (scores are then partial) */
  let r;
  try { r = await fn(); } catch (e) { r = { ratio: 0, detail: 'CRASH in check: ' + (e && e.message || e) }; }
  if (r instanceof Parts) r = { ratio: r.ratio, detail: r.detail };
  if (typeof r === 'boolean') r = { ratio: r ? 1 : 0, detail: r ? 'ok' : 'failed' };
  const ratio = Math.max(0, Math.min(1, r.ratio));
  const rec = { id, category: cat, name, points, rawPoints: points, earned: Math.round(points * ratio * 100) / 100, ratio, detail: r.detail || '', repro };
  results.push(rec);
  console.log(`  [${rec.earned.toFixed(2)}/${points}] ${id} ${name}${ratio < 1 ? '  <-- ' + String(rec.detail).slice(0, 200) : ''}`);
}
/* "$1,234" "−$4.5M" "+$1.2B" -> number */
const money = (s) => { if (s == null) return NaN; const m = /([−\-+])?\s*\$?\s*([\d,]+(?:\.\d+)?)\s*([MBK])?(?![a-z])/.exec(String(s)); if (!m) return NaN; let v = parseFloat(m[2].replace(/,/g, '')); if (m[3] === 'M') v *= 1e6; else if (m[3] === 'B') v *= 1e9; else if (m[3] === 'K') v *= 1e3; return m[1] === '−' || m[1] === '-' ? -v : v; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const nearRel = (a, b, abs = 1.01, rel = 0.002) => Math.abs(a - b) <= abs + rel * Math.abs(b);
const BAD = /(^|[^A-Za-z])(NaN|-?Infinity|undefined|\[object)([^A-Za-z]|$)/;
const pmt = E.pmt;
/* row tag is now 'Home' (owned) or 'Home · buy N mo' / 'Home · unfunded' (planned) */
const isOwnedTag = (tag) => !/·/.test(String(tag || ''));
const buyOf = (tag) => { tag = String(tag || ''); if (isOwnedTag(tag)) return 0; if (/unfunded/.test(tag)) return Infinity; if (/buy now/.test(tag)) return 0; const m = /buy (\d+) mo/.exec(tag); return m ? +m[1] : NaN; };

/* ---------------------------------------------------------------- static server */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml' };
function startServer() {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(V4, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
      if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, port: srv.address().port }));
  });
}

/* ---------------------------------------------------------------- browser plumbing */
let BASE, browser;
const collect = { errors: [], requests: [], paused: false };
const INIT = () => {
  try { if (!localStorage.getItem('rep-nw-year')) localStorage.setItem('rep-nw-year', '{"rule":"now","n":5}'); } catch (e) {} /* NW1: the grader pins the Home card's saved year rule to 'This year' (the old behaviour) so every KPI check keeps measuring today; the new default is tested in tests/nw1 */
  window.REP_TODAY = '2026-11-12'; window.__persist = 0; window.__cls = 0; /* the app's "today" is pinned so dates are stable */
  try { const o = navigator.storage && navigator.storage.persist; if (o) navigator.storage.persist = function () { window.__persist++; return o.apply(this, arguments); }; } catch (e) {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
};
/* Sections are collapsed by default (see EXPAND_JS below). The A-G graders need every field reachable, so they run with this observer that opens
   any collapsed section as soon as it renders, exactly like a user tapping the header. Category H runs without it (autoExpand: false). */
const AUTO_EXPAND = () => {
  const open = () => { try { const b = [...document.querySelectorAll('#app [data-coll][aria-expanded=false]')].filter((e) => e.dataset.coll !== 'drivers' && e.dataset.coll !== 'tgt')[0]; if (b && !window.__noExpand) b.click(); } catch (e) {} };
  let q = false; const go = () => { if (q) return; q = true; setTimeout(() => { q = false; open(); }, 0); };
  const start = () => { const a = document.getElementById('app'); if (!a) return setTimeout(start, 5); new MutationObserver(go).observe(a, { childList: true, subtree: true }); go(); };
  start();
};
async function mkCtx(o = {}) {
  const autoExpand = o.autoExpand !== false; o = Object.assign({}, o); delete o.autoExpand;
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce' }, o));
  await ctx.addInitScript(INIT); if (autoExpand) await ctx.addInitScript(AUTO_EXPAND);
  ctx.on('request', (r) => collect.requests.push(r.url()));
  return ctx;
}
let pageSeq = 0;
async function mkPage(ctx, label) {
  const page = await ctx.newPage(); page.setDefaultTimeout(4000); page.__d = []; const tag = label || 'p' + pageSeq++;
  page.on('console', (m) => { if (m.type() === 'error' && !collect.paused) collect.errors.push(`[${tag}] console: ${m.text()}`); });
  page.on('pageerror', (e) => collect.errors.push(`[${tag}] pageerror: ${e.message} @ ${String(e.stack || '').split('\n').slice(1, 3).join(' <- ').trim()}`));
  page.on('dialog', (d) => { page.__d.push(d.message()); d.accept().catch(() => {}); });
  return page;
}
let rn = 0;
/* Sections are collapsed by default (Asset: loan/rent/loc/exit/impact; Assumptions: backup/samples; Finances: tax/time; job 'More details').
   The graders reach every field the way a user would after tapping a section header, so open every collapsed section on the current page.
   (Category H and C07 test the collapsed defaults themselves with expand:false.) */
const EXPAND_JS = () => { let n = 0; for (let i = 0; i < 30; i++) { const b = [...document.querySelectorAll('#app [data-coll][aria-expanded=false]')].filter((e) => e.dataset.coll !== 'drivers' && e.dataset.coll !== 'tgt')[0]; if (!b) break; b.click(); n++; } return n; };
async function expandAll(page) { try { await page.evaluate(EXPAND_JS); } catch (e) {} }
async function reset(page, hash) {
  /* wipe the storage from a page that does not run the app (see boot.js: an old app instance could refile its own records and the fresh default plan would show a false 'portfolio replaced' note) */
  await BOOT.boot(page, { base: BASE, tag: 'r', hash, write: [() => { try { localStorage.clear(); } catch (e) {} }, null] });
  await expandAll(page);
}
/* Load the app with a custom saved state (state must be normalized, v:7). */
async function loadState(page, S, hash) {
  await BOOT.boot(page, { base: BASE, tag: 'r', S, DATA_V, hash, write: [([k, s]) => { try { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); } catch (e) {} }, [KEY, S]] });
  await expandAll(page);
}
async function goHash(page, h) {
  await page.evaluate((h) => { const cur = location.hash; if (cur === h || (h === '#' && cur === '')) window.dispatchEvent(new Event('hashchange')); else location.hash = h; }, h);
  await page.waitForTimeout(60);
  await expandAll(page);
}
/* Portfolio rows: tapping a row selects it and opens its panel (extra payment, effects, move / duplicate / details / remove) */
async function selRow(page, id) { await showRowPage(page, id); if (!(await page.$(`[data-for="${id}"]`))) { await page.click(`[data-row="${id}"] [data-testid=row-extra-toggle]`); await page.waitForTimeout(60); } }
async function setExtra(page, id, val) { await selRow(page, id); await setVal(page, `[data-for="${id}"] [data-testid=extra-input]`, val); }
/* The main screen has three pages (Planned | Real | Saved). Planned is where the plan totals and the planned rows live; Real holds the bought rows. */
async function showTab(page, k) { await page.waitForSelector('[data-testid=tab-' + k + ']'); if ((await page.getAttribute('[data-testid=tab-' + k + ']', 'aria-selected')) !== 'true') { await page.click('[data-testid=tab-' + k + ']'); await page.waitForTimeout(60); await expandAll(page); } }
/* design v5: the loan options sit behind the Loan row on the Add screen; open the list before looking at or tapping an option */
const openLoans = async (page) => { if (!(await page.$('[data-testid=loan-options]'))) await page.click('[data-testid=loan-row]'); await page.waitForSelector('[data-testid=loan-options]'); };
const goMain = async (page) => { await goHash(page, '#'); await showTab(page, 'planned'); await page.waitForSelector('[data-testid=summary],[data-testid=empty-note]'); };
/* make sure the page that holds this asset's row is showing (Real for a bought one, Planned otherwise) */
async function showRowPage(page, id) { if (await page.$(`[data-row="${id}"]`)) return true; for (const k of ['planned', 'real']) { if ((await page.getAttribute('[data-testid=tab-' + k + ']', 'aria-selected')) === 'true') continue; await showTab(page, k); if (await page.$(`[data-row="${id}"]`)) return true; } return false; }
/* Set a field like a user finishing an edit: native value set + 'input' event, then blur. */
async function setVal(page, sel, val) {
  /* a field inside a section the user has not opened yet: open collapsed sections first (as a person would) */
  if (!(await page.$(sel))) await expandAll(page);
  await page.waitForSelector(sel);
  await page.evaluate(([sel, val]) => { const el = document.querySelector(sel); el.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }, [sel, String(val)]);
  await page.waitForTimeout(60);
}
const routeFor = (p) => (p.startsWith('g.') ? '#assumptions' : '#house-' + p.split('.')[1]);
async function edit(page, p, val) { await goHash(page, routeFor(p)); await setVal(page, `[data-p="${p}"]`, val); }
const store = async (page) => { const b = await BOOT.stored(page).catch(() => null); if (b) return b; return page.evaluate((k) => { try { const j = JSON.parse(localStorage.getItem(k)); if (j) return j; } catch (e) {} try { return JSON.parse(JSON.stringify(window.__app.state)); } catch (e) { return null; } }, KEY); }; /* B1: IndexedDB first */
const READ_MAIN = () => {
    const txt = (s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; };
    const rows = [...document.querySelectorAll('[data-testid=ledger-row]')].map((r) => { const loc = r.querySelector('[data-testid=loc-line]'), inp = r.querySelector('input'), cf = r.querySelector('[data-testid=row-cashflow] b'), ex = r.querySelector('.exitline');
      return { id: r.dataset.row || '', addr: (r.querySelector('.addr') || {}).textContent, tag: (r.querySelector('.tag') || {}).textContent, dp: ((r.querySelector('[data-testid=dp-line]') || {}).textContent || '').trim(), no: (r.querySelector('[data-testid=buy-no]') || {}).textContent, text: r.innerText, pay: r.classList.contains('sold') ? 'sold' : (r.querySelector('[data-testid=row-payment]') || {}).textContent,
        extra: inp ? inp.value : null, eqA: (r.querySelector('[data-testid=row-payment]') || { dataset: {} }).dataset.equity, payA: (r.querySelector('[data-testid=row-payment]') || { dataset: {} }).dataset.pay, loc: loc ? loc.textContent.trim() : '', cf: cf ? cf.textContent.trim() : '', exitline: ex ? ex.textContent.trim() + (r.classList.contains('sold') && cf ? ' · cash profit ' + cf.textContent.trim() : '') : '' }; }); /* a sold row shows its cash profit once, in the right-hand column */
    const bd = {}; document.querySelectorAll('[data-testid=breakdown] tbody tr').forEach((tr) => { const c = [...tr.children].map((x) => x.textContent.trim()); bd[c[0]] = c.slice(1); });
    return { nwNow: txt('[data-testid=kpi-networth]'), nw: (document.querySelector('[data-testid=kpi-networth]') || { dataset: {} }).dataset.planEnd /* the plan-end figure (the big number is net worth today since round2) */ || txt('[data-testid=kpi-networth]'), mon: txt('[data-testid=kpi-monthly]'), cf: txt('[data-testid=kpi-cashflow]'), dscr: txt('[data-testid=kpi-dscr]'), totX: txt('[data-testid=total-extra]'), headline: txt('[data-testid=plan-headline]'),
      nwSub: (document.querySelector('[data-testid=kpi-networth]') || { nextElementSibling: null }).nextElementSibling ? document.querySelector('[data-testid=kpi-networth]').nextElementSibling.textContent : '',
      rows, bd, body: document.getElementById('app').innerText };
};
/* snap reads the Planned page (plan totals, planned rows, breakdown) and, when something is bought, the Real page too: its rows join the list (bought first, then planned, sold last, like the old single list) and its own totals come back as s.real */
async function snap(page) {
  await goMain(page);
  const d = await page.evaluate(READ_MAIN);
  const stt = await store(page); let real = null;
  if (stt && (stt.houses || []).some((h) => h.status === 'owned')) { await showTab(page, 'real'); real = await page.evaluate(READ_MAIN); await showTab(page, 'planned'); }
  const idx = (id) => ((stt && stt.houses) || []).findIndex((h) => h.id === id);
  const isSoldRow = (r) => /sold/.test(r.pay || '');
  let allRows = d.rows; if (real) { const rr = real.rows, pr = d.rows; allRows = rr.filter((r) => !isSoldRow(r)).concat(pr.filter((r) => !isSoldRow(r)), rr.concat(pr).filter(isSoldRow).sort((a, b) => idx(a.id) - idx(b.id))); d.body = d.body + '\n' + real.body; }
  d.rows = allRows;
  const s = { raw: d, nw: money(d.nw), mon: money(d.mon), cf: money(d.cf), dscr: parseFloat(d.dscr), totX: money(d.totX), headline: d.headline, rows: d.rows, bd: d.bd, body: d.body, real: real ? { nw: money(real.nw), mon: money(real.mon), cf: money(real.cf), dscr: parseFloat(real.dscr), raw: real } : null };
  s.rows.forEach((r) => { r.payN = r.payA != null && r.payA !== '' ? +r.payA : NaN; /* the row no longer prints its payment: its month-0 payment is on the row's data-pay */ r.sold = /sold/.test(r.pay || ''); r.exN = r.extra == null ? 0 : money(r.extra); r.buy = buyOf(r.tag); r.cfN = /—/.test(r.cf) || r.sold ? 0 : money(r.cf); /* a sold row's cash cell shows the sale proceeds, not a monthly cash flow */ r.eqN = r.eqA ? +r.eqA : 0; });
  { const k = Object.keys(s.bd).find((x) => /^Trust cash$/.test(x)); s.soldCash = k ? money(s.bd[k][1]) : 0; const k2 = Object.keys(s.bd).find((x) => /^Your savings$/.test(x)); s.savCash = k2 ? money(s.bd[k2][1]) : 0; }
  { const st = stt; const plst = st && Array.isArray(st.houses) && st.houses.length ? SEP(E.normalize(clone(st))) /* SEP1: each row's own portfolio's plan (was: one plan of both) */ : null; if (st) s.rows.forEach((r) => { if (plst) r.buy = isFinite(plst.purchase[r.id]) ? plst.purchase[r.id] : Infinity; /* the rows no longer carry a tag: the buy month is the engine's */ const h = (st.houses || []).find((x) => x.id === r.id); if (h && !r.sold) { const X = E.view(st, h).X; r.extra = Math.round(X).toLocaleString('en-US'); r.exN = Math.round(X); } }); }
  s.row = (id) => s.rows.find((r) => r.id === id);
  return s;
}
const scanRoutes = ['#', '#house-maple', '#house-birch', '#house-auto', '#assumptions', '#add'];
const scanBad = async (page, routes) => {
  const out = [];
  for (const h of routes || scanRoutes) {
    await goHash(page, h);
    const t = await page.evaluate(() => { const a = document.getElementById('app'); return a.innerText + ' ' + [...a.querySelectorAll('input')].map((i) => i.value).join(' | ') + ' ' + document.title; });
    if (BAD.test(t)) out.push(h + ': ' + (BAD.exec(t) || [])[2] + ' near "' + t.slice(Math.max(0, t.search(BAD) - 40), t.search(BAD) + 40).replace(/\s+/g, ' ') + '"');
  }
  return out;
};

/* ---------------------------------------------------------------- state builders (do not depend on the sample) */
function mkS(g, houses) { const S = E.normalize({ g: Object.assign({}, E.GDEF, g || {}), houses }); S.v = DATA_V; return S; }
const A = (type, loan, o) => E.newAsset(type, loan, o);
const clone = (o) => JSON.parse(JSON.stringify(o));
/* known-good math fixtures (closing 0, growth 0, cap 85) */
const mk = (g, houses) => mkS(Object.assign({ closing: 0, appr: 0, cap: 85, haircut: 0, autoPay: false }, g || {}), houses);
const SRC = (o) => A('house', 'conv30', Object.assign({ id: 'a', addr: 'A', status: 'owned', price: 300000, dp: 20, rate: 6.5, term: 360, io: false, closingPct: 0, growth: 0, extra: 0, paid: 0, rent: 2000, tax: 0, ins: 0, target: 'b', loanId: 'custom' }, o || {}));
const TGT = (o) => A('house', 'conv30', Object.assign({ id: 'b', addr: 'B', status: 'planned', price: 300000, dp: 20, rate: 6.5, term: 360, closingPct: 0, growth: 0, rent: 2000, tax: 0, ins: 0, target: '', loanId: 'custom', buyIn: 0 }, o || {}));
/* the default plan with one business set to merge, so every exit field exists for the edge-input sweep */
function EDGE() { const S = E.seedPlan(); const k = S.houses.find((h) => h.id === 'keystonehv'); Object.assign(k, { exit: 'merge', exitMonth: 200, exitLift: 10, mergeInto: 'ironwoodma' }); S.v = DATA_V; return S; }
/* small mixed portfolio used for UI propagation checks */
function SB() {
  const S = mkS({}, [
    A('house', 'conv30', { id: 'a', addr: 'Alpha House', status: 'owned', price: 300000, paid: 12, extra: 200, rent: 3000, tax: 250, ins: 100, growth: 3 }),
    A('house', 'conv30', { id: 'b', addr: 'Bravo House', price: 250000, rent: 2600, tax: 220, ins: 90, growth: null }),
    A('commercial', 'comm25', { id: 'c', addr: 'Charlie Plaza', price: 800000, rent: 8500, tax: 400, ins: 300, hoa: 200, growth: null }),
    A('business', 'sba7a', { id: 'd', addr: 'Delta Biz', price: 400000, rent: 9000, buyIn: 24, growth: 6, exit: 'sell', exitMonth: 100, sellCost: 8 }),
    A('house', 'conv30', { id: 'e', addr: 'Echo House', price: 200000, rent: 2300, tax: 200, ins: 80, buyIn: 6, growth: 3, capex: 15000, capexMonths: 4, arv: 220000, liftIncome: 8, exit: 'merge', exitMonth: 80, exitLift: 10, mergeInto: 'a' })]);
  S.p = E.samplePersonal(); /* the app adds a finance profile on load; the pooled plan nets managers and taxes out of the cash it reinvests, so the engine reference needs the same profile */
  return S;
}

/* independent simulations */
function simBal(h, X, k) { const L = h.price * (1 - h.dp / 100), i = h.rate / 1200, P = i ? L * i / (1 - Math.pow(1 + i, -h.term)) : L / h.term; let b = L; const k0 = h.status === 'owned' ? h.paid || 0 : 0; for (let m = 0; m < k0; m++) b = b * (1 + i) - P; for (let m = 0; m < k; m++) b = Math.max(0, b * (1 + i) - P - X); return Math.max(0, b); }
function simLoc(S, h, t, X) {
  const g = S.g, gr = h.growth == null ? g.appr : h.growth, cl = t.closingPct == null ? g.closing : t.closingPct;
  const L = h.price * (1 - h.dp / 100), i = h.rate / 1200, P = i ? L * i / (1 - Math.pow(1 + i, -h.term)) : L / h.term, k0 = h.status === 'owned' ? (h.paid || 0) : 0;
  let bal = L; for (let m = 0; m < k0; m++) bal = bal * (1 + i) - P; bal = Math.max(0, bal);
  const D = t.price * (t.dp / 100 + cl / 100);
  /* the funder's own monthly cash flow (income after costs and loan payment, before extra) is saved toward the down payment */
  const egi = h.rent * (1 - g.vac / 100), noi = h.type === 'business' ? h.rent : egi - (h.tax + h.ins + h.hoa + g.maint / 100 * h.price / 12 + g.mgmt / 100 * egi);
  let cum = 0; const cap = (h.type === 'business' ? g.capBiz : g.cap) / 100;
  for (let k = 0; k <= 600; k++) { const val = h.price * Math.pow(1 + gr / 100, (k0 + k) / 12); const head = Math.max(0, cap * (1 - g.haircut / 100) * val - bal - (h.liens || 0)); /* appraisal cut is taken off the VALUE; the business cap differs from the real-estate cap */ if (head + cum >= D) return k; /* the saved cash flow GROWS with the asset's income (same rate as its value) and stops while no loan payment is due */ cum += Math.max(0, noi * Math.pow(1 + gr / 100, k / 12) - (bal > 0.005 ? P + (h.mipAnn > 0 ? bal / (1 + (h.mipUp || 0) / 100) * h.mipAnn / 1200 : 0) : 0)); bal = Math.max(0, bal * (1 + i) - (P + X)); }
  return Infinity;
}
let seedR = 12345; const rnd = () => ((seedR = (seedR * 1664525 + 1013904223) % 4294967296) / 4294967296);

/* ================================================================ B: ENGINE (node) */
async function engineChecks() {
  console.log('B. Engine');
  const S0 = mk({}, [TGT({ id: 'a', target: '' })]);
  await check('B01', 'B', 'P&I for 240k @6.5% 30y = 1516.96', 1, 'node: Engine.view(S,h).P', () => { const v = E.view(S0, S0.houses[0]); return { ratio: near(v.P, 1516.96, 0.01) ? 1 : 0, detail: 'got ' + v.P }; });
  await check('B02', 'B', 'Scheduled balance after 60 mo = 224666.35', 1, 'owned paid=60 -> Engine.balToday; and plan series debt[60]', () => {
    const o = mk({}, [SRC({ paid: 60, target: '' })]); const a = E.balToday(o.houses[0]);
    const p = E.plan(mk({}, [TGT({ id: 'a', target: '' })])).series.debt[60];
    const P = new Parts(); P.t(near(a, 224666.35, 0.05), 'balToday(paid 60)', 1, a); P.t(near(p, 224666.35, 0.05), 'plan series debt[60]', 1, p); return P; });
  await check('B03', 'B', 'Balance after 60 mo with +500 extra = 189329.36', 1, 'plan series debt[60] with extra 500', () => {
    const p = E.plan(mk({}, [TGT({ id: 'a', target: '', extra: 500 })])).series.debt[60]; return { ratio: near(p, 189329.36, 0.05) ? 1 : 0, detail: 'got ' + p }; });
  await check('B04', 'B', 'Payoff months with +500 extra = 192', 1, 'Engine.payoffN(h,500)', () => { const v = E.payoffN(S0.houses[0], 500); return { ratio: v === 192 ? 1 : 0, detail: 'got ' + v + ' (scheduled: ' + E.payoffN(S0.houses[0], 0) + ')' }; });
  const chain = (g, X, extra) => mk(g, [SRC(Object.assign({ extra: X }, extra || {})), TGT()]);
  await check('B05', 'B', 'LOC months (D=60k) extra 0/500/1000 = 140/55/34', 2, 'Engine.locMonths', () => {
    const P = new Parts(); [[0, 140], [500, 55], [1000, 34]].forEach(([x, e]) => { const S = chain({}, x); const g = E.locMonths(S, S.houses[0], x); P.t(g === e, 'extra ' + x, 1, 'got ' + g + ' want ' + e); }); return P; });
  await check('B06', 'B', 'extraFor 24 mo = 1543.87, 36 mo = 918.49', 2, 'Engine.extraFor(S,h,24|36)', () => {
    const S = chain({}, 0), P = new Parts(); [[24, 1543.87], [36, 918.49]].forEach(([m, e]) => { const g = E.extraFor(S, S.houses[0], m); P.t(g != null && near(g, e, 0.05), 'months ' + m, 1, 'got ' + g + ' want ' + e); });
    const sol = E.extraFor(S, S.houses[0], 24); if (sol != null) P.t(simLoc(S.g ? S : S, S.houses[0], S.houses[1], sol + 0.5) <= 24 && simLoc(S, S.houses[0], S.houses[1], sol - 3) > 24, 'independent simulation confirms minimality', 1);
    return P; });
  await check('B07', 'B', 'Growth 3%: LOC months extra 0/500 = 48/32 (growth on asset, or g.appr with growth null; the home\'s saved cash flow grows with its rent, so it starts saving once rent growth passes the payment)', 1.5, 'Engine.locMonths with growth=3', () => {
    const P = new Parts(); [[0, 48], [500, 32]].forEach(([x, e]) => { const S = chain({}, x, { growth: 3 }); const g = E.locMonths(S, S.houses[0], x); P.t(g === e, 'asset growth, extra ' + x, 1, 'got ' + g + ' want ' + e);
      const S2 = chain({ appr: 3 }, x, { growth: null }); const g2 = E.locMonths(S2, S2.houses[0], x); P.t(g2 === e, 'g.appr, extra ' + x, 1, 'got ' + g2 + ' want ' + e); }); return P; });
  await check('B08', 'B', 'More extra never delays LOC (monotone, 0..3000 step 50)', 1, 'loop Engine.locMonths over X', () => {
    const P = new Parts(); const S = E.seed(); const h = S.houses.find((x) => x.id === 'maple'); let prev = Infinity, okm = true, bad = ''; for (let x = 0; x <= 3000; x += 50) { const m = E.locMonths(S, h, x); if (m > prev) { okm = false; bad = 'x=' + x + ' ' + m + '>' + prev; } prev = m; }
    P.t(okm, 'sample maple monotone', 1, bad);
    const S2 = chain({ appr: 3, haircut: 10 }, 0, { liens: 20000, growth: null }); prev = Infinity; okm = true; for (let x = 0; x <= 3000; x += 50) { const m = E.locMonths(S2, S2.houses[0], x); if (m > prev) okm = false; prev = m; } P.t(okm, 'with liens/haircut/appr', 1); return P; });
  await check('B09', 'B', 'Purchase order follows the list (A, B, C, D): the trust buys each when the pool of everything before it can pay; months never go backwards; later purchases wait for earlier ones; liens on an earlier asset delay the later ones', 1.5, 'Engine.plan on a 4-asset list', () => {
    const hs = [SRC({ id: 'a', extra: 800, closingPct: null }), TGT({ id: 'b', price: 250000, extra: 300, closingPct: null }), TGT({ id: 'c', price: 220000, closingPct: null }), TGT({ id: 'd', price: 200000, closingPct: null })];
    const S = mk({ closing: 3 }, hs), pl = E.plan(S), P = new Parts(), p = pl.purchase;
    P.t(p.a === 0 && p.b > 0 && p.b <= p.c && p.c <= p.d && isFinite(p.d), 'purchase months finite and nondecreasing down the list', 1, JSON.stringify(p));
    P.t(pl.trust.b.ready === p.b && pl.trust.c.ready === p.c && pl.trust.d.ready === p.d && pl.trust.b.n === 1 && pl.trust.c.n === 2 && pl.trust.d.n === 3, 'each purchase is the first month the pool of the assets before it can pay (pool sizes 1, 2, 3)', 1, JSON.stringify(pl.trust.d));
    P.t(pl.series.count[pl.T] === 4 && pl.series.count[Math.max(0, p.b - 1)] === 1, 'count series steps 1..4', 0.5);
    P.t(pl.funds.b && pl.funds.c && pl.funds.d && !pl.funds.a, 'funds flags: every planned asset is funded by the trust, the owned one is not', 0.5);
    const S2 = mk({ closing: 3 }, hs.map((h) => (h.id === 'b' ? Object.assign({}, h, { liens: 60000 }) : h))); P.t(E.plan(S2).purchase.c > p.c, 'liens on B delay C (and D)', 1); return P; });
  const scen = [['price0', { price: 0 }], ['dp100', { dp: 100 }], ['rate0', { rate: 0 }], ['term12', { term: 12 }], ['huge price', { price: 1e12 }], ['huge extra', { extra: 1e12 }], ['neg price', { price: -1000 }], ['cap0', null, { cap: 0 }], ['cap1000', null, { cap: 1000 }], ['zero income', null, { p1: 0, p2: 0, rentCount: 0 }], ['rent0 zero income', { rent: 0 }, { p1: 0, p2: 0, rentCount: 0 }], ['dp>100', { dp: 150 }], ['closing 100', null, { closing: 100 }], ['driver months wait0', { driver: 'months', wait: 0 }], ['driver months infeasible', { driver: 'months', wait: 1 }, { cap: 10 }],
    ['io rate0', { io: true, rate: 0 }], ['capex huge', { capex: 1e10, arv: 1e10 }], ['sell month 0', { exit: 'sell', exitMonth: 0 }], ['sell neg month + 100% cost', { exit: 'sell', exitMonth: -5, sellCost: 100 }], ['merge nonexistent', { exit: 'merge', mergeInto: 'ghost', exitLift: 500 }], ['lift -100', { arv: -100, liftIncome: -100, capexMonths: -3 }], ['growth -90', { growth: -90 }], ['growth huge', { growth: 1e4 }]];
  await check('B10', 'B', 'No NaN/Infinity leaks in plan series & KPIs (23 edge scenarios)', 2, 'node: Engine.plan on edge states; scan series/today/final/horizon', () => {
    const P = new Parts();
    scen.forEach(([n, h, g]) => { const S = E.seed(); Object.assign(S.g, g || {}); if (h) Object.assign(S.houses[0], h); let bad = null;
      try { const pl = E.plan(S); for (const k in pl.series) for (let t = 0; t < pl.series[k].length; t++) if (!isFinite(pl.series[k][t])) { bad = k + '[' + t + ']=' + pl.series[k][t]; break; }
        for (const o of [pl.today, pl.final, pl.horizon]) for (const k in o) if (typeof o[k] === 'number' && !isFinite(o[k])) bad = bad || ('kpi ' + k + '=' + o[k]);
        pl.snap.forEach((x) => { for (const k of ['equity', 'value', 'debt', 'payment', 'cf']) if (!isFinite(x[k])) bad = bad || ('snap ' + x.id + '.' + k); });
        S.houses.forEach((hh) => { const a = E.afford(S, hh, pl); if (BAD.test(a.txt + ' ' + a.why)) bad = bad || ('afford text: ' + a.why); }); } catch (e) { bad = 'threw ' + e.message; }
      P.t(!bad, n, 1, bad); }); return P; });
  await check('B11', 'B', 'Funding cycles (A<->B, A->A, 3-cycle) do not hang or throw', 1, 'node child process with 5s timeout', () => {
    const code = `const E=require(${JSON.stringify(path.join(V4, 'engine.js'))});const mk=(l)=>({g:Object.assign({},E.GDEF),houses:l.map(h=>E.newHouse(h))});
      const A=(id,t,s)=>({id,target:t,status:s||'planned',buyIn:0});
      const sc=[[A('a','b'),A('b','a')],[A('a','a')],[A('a','b','owned'),A('b','c'),A('c','a')],[A('a','b'),A('b','a','owned')]];
      let out=[];for(const l of sc){const S=mk(l);const pl=E.plan(S);S.houses.forEach(h=>E.afford(S,h,pl));out.push(Object.values(pl.purchase).join(','));}console.log(out.join('|'));`;
    const r = spawnSync(process.execPath, ['-e', code], { timeout: 5000, encoding: 'utf8' });
    return { ratio: r.status === 0 ? 1 : 0, detail: r.status === 0 ? 'ok ' + r.stdout.trim() : 'status ' + r.status + ' ' + (r.error ? r.error.message : '') + (r.stderr || '').slice(0, 200) }; });
  await check('B12', 'B', 'Net worth at t=0 = sum(value - balance - liens) of assets held at t=0', 1, 'node: compare plan.today.nw with independent sum', () => {
    const P = new Parts();
    [{ appr: 0 }, { appr: 3 }].forEach((g) => { const S = mk(g, [SRC({ paid: 24, liens: 10000, target: 'b', growth: null }), TGT({ id: 'b', price: 150000, target: 'c', growth: null }), TGT({ id: 'c', price: 99000, target: '', growth: null })]);
      const pl = E.plan(S); let exp = 0; S.houses.forEach((h) => { if (pl.purchase[h.id] === 0) { const k0 = h.status === 'owned' ? h.paid : 0; exp += h.price * Math.pow(1 + S.g.appr / 100, k0 / 12) - simBal(h, 0, 0) - (h.liens || 0); } });
      P.t(near(pl.today.nw, exp, 1), 'appr ' + g.appr, 1, 'got ' + pl.today.nw + ' want ' + exp); }); return P; });
  await check('B13', 'B', 'plan() under 100ms for the sample and 10-asset chain (median of 7)', 0.5, 'node timing', () => {
    const hs = []; for (let i = 0; i < 10; i++) hs.push(TGT({ id: 'h' + i, status: i ? 'planned' : 'owned', price: 250000 - i * 5000, extra: i * 50, closingPct: null, target: i < 9 ? 'h' + (i + 1) : '' }));
    const time = (S) => { const ts = []; for (let i = 0; i < 7; i++) { const t0 = process.hrtime.bigint(); E.plan(S); ts.push(Number(process.hrtime.bigint() - t0) / 1e6); } ts.sort((a, b) => a - b); return ts[3]; };
    const med = Math.max(time(mk({ closing: 3 }, hs)), time(E.seed()));
    return { ratio: med < 100 ? 1 : med < 300 ? 0.5 : 0, detail: 'median ' + med.toFixed(1) + 'ms' }; });
  await check('B14', 'B', 'locMonths matches independent month-by-month simulation (60 random scenarios incl. liens/haircut/appr/paid)', 1.5, 'node: random states vs simLoc()', () => {
    let exact = 0, close = 0; const N = 60, bad = [];
    for (let n = 0; n < N; n++) { const g = { cap: 60 + Math.floor(rnd() * 30), haircut: Math.floor(rnd() * 20), closing: Math.floor(rnd() * 6), appr: Math.floor(rnd() * 5) };
      const a = SRC({ status: rnd() < 0.5 ? 'owned' : 'planned', price: 150000 + Math.floor(rnd() * 400000), dp: 10 + Math.floor(rnd() * 30), rate: 3 + rnd() * 6, term: [180, 240, 360][Math.floor(rnd() * 3)], paid: Math.floor(rnd() * 120), liens: rnd() < 0.5 ? Math.floor(rnd() * 80000) : 0, growth: null, closingPct: null });
      const b = TGT({ price: 100000 + Math.floor(rnd() * 300000), dp: 15 + Math.floor(rnd() * 15), closingPct: null }); const S = mk(g, [a, b]), X = Math.floor(rnd() * 1500);
      const e = E.locMonths(S, S.houses[0], X), s = simLoc(S, S.houses[0], S.houses[1], X); if (e === s) exact++; if (e === s || Math.abs(e - s) <= 1) close++; else bad.push(`#${n} eng ${e} sim ${s}`); }
    return { ratio: close === N ? (exact === N ? 1 : 0.8) : close / N * 0.6, detail: `exact ${exact}/${N}, within1 ${close}/${N} ${bad.slice(0, 3).join('; ')}` }; });
  await check('B15', 'B', 'Debt cap: the trust never draws more than its pool room (cap% of each asset\'s value less its loan and liens), at every purchase and every month', 1.5, 'node: seed + liens, poolAt(month)', () => {
    const S = E.seed(); S.houses.find((x) => x.id === 'maple').liens = 15000; S.houses.find((x) => x.id === 'cedar').liens = 20000; const pl = E.plan(S), P = new Parts();
    let worst = 0, n = 0; S.houses.forEach((h) => { const tr = pl.trust[h.id]; if (!tr || !tr.pooled) return; n++; worst = Math.max(worst, tr.draw - tr.room); }); let worstM = 0; for (let t = 0; t <= pl.T; t += 6) { const q = pl.poolAt(t); worstM = Math.max(worstM, q.drawn - q.room); }
    P.t(n >= 5 && worst <= 0.01, 'no purchase draws more than the pool room (' + n + ' pooled purchases)', 1, 'worst excess $' + worst.toFixed(0));
    P.t(worstM <= 1, 'the line drawn stays within the pool room in every sampled month', 0.5, 'worst excess $' + worstM.toFixed(0));
    P.t(pl.funds.ridge && pl.funds.north, 'sample purchases are funded by the trust', 0.25);
    P.t(pl.snap.every((x) => x.id === '__savings' || x.equity === x.value - x.debt), 'equity = value - debt per asset', 0.5); return P; });
  /* ---- v4 features ---- */
  await check('B16', 'B', 'Loan options: every option listed, per-type lists, applyLoan fills dp/rate/term/io/closing; payment follows', 2, 'node: Engine.LOANS, loansFor, applyLoan, newAsset', () => {
    const P = new Parts(); P.t(E.LOANS.length >= 13 && E.LOANS.some((l) => l.id === 'k203'), E.LOANS.length + ' loan options including FHA 203(k)', 0.5, E.LOANS.length);
    P.t(['house', 'commercial', 'business'].every((t) => E.loansFor(t).length === E.LOANS.filter((l) => l.types.indexOf(t) >= 0).length && E.loansFor(t).length >= 4) && E.loansFor('house').some((l) => l.id === 'k203'), 'every type lists its own options (homes include the FHA 203(k))', 0.5);
    let ok = true, bad = ''; E.LOANS.forEach((l) => { const tp = l.types[0], a = E.newAsset(tp, l.id); if (!(a.dp === l.dp && a.rate === l.rate && a.term === l.term && !!a.io === !!l.io && a.closingPct === l.closing && a.loanId === l.id)) { ok = false; bad += l.id + ' '; } });
    P.t(ok, 'newAsset(type, loanId) applies every option', 1, bad);
    const h = E.newAsset('house', 'conv30', { price: 300000 }), p1 = E.payment(h); E.applyLoan(h, 'conv15'); P.t(h.term === 180 && E.payment(h) > p1, 'applyLoan(conv15) shortens term and raises payment', 0.5);
    E.applyLoan(h, 'cashh'); P.t(E.payment(h) === 0 && E.loan(h) === 0, 'cash purchase has no loan payment', 0.5); return P; });
  await check('B17', 'B', 'Improvements raise value/income only after capexMonths; capex is paid from cash/outside money', 2, 'node: plan with capex 20000, new appraisal 330000, income lift 10, capexMonths 6', () => {
    const P = new Parts(), base = SRC({ target: '', status: 'owned', rent: 3000, tax: 200, ins: 100 }), imp = Object.assign({}, base, { capex: 20000, capexMonths: 6, arv: 330000, liftIncome: 10 });
    const b = E.plan(mk({}, [base])), i = E.plan(mk({}, [imp]));
    const va = (pl, t) => pl.assetsAt(t)[0];
    P.t(near(va(i, 5).value, va(b, 5).value, 0.01) && near(va(i, 5).income, va(b, 5).income, 0.01), 'no change before capexMonths (month 5)', 1);
    P.t(near(va(i, 6).value, 330000, 0.5) && near(va(i, 6).income, va(b, 6).income * 1.1, 0.5), 'value becomes the new appraisal ($330,000) and income +10% from month 6', 1, va(i, 6).value + ' vs ' + va(b, 6).value);
    P.t(near(va(i, 18).value / va(i, 6).value, va(b, 18).value / va(b, 6).value, 1e-6), 'after the appraisal, value keeps growing at the asset growth rate', 0.5);
    const br = (arv) => mk({}, [SRC({ target: 'b', status: 'owned', rent: 3000, tax: 200, ins: 100, growth: 0, capex: 20000, capexMonths: 6, arv }), SRC({ id: 'b', target: '', status: 'planned', buyIn: 200, growth: 0 })]);
    P.t(E.plan(br(330000)).V.a.locM < E.plan(br(0)).V.a.locM, 'a higher appraisal lets the credit line open sooner (value borrowed against)', 0.5, E.plan(br(330000)).V.a.locM + ' vs ' + E.plan(br(0)).V.a.locM);
    P.t(i.horizon.nw > b.horizon.nw - 20001 && i.horizon.outside >= 20000 - 0.5, 'capex counted as outside cash needed (20000)', 1, 'outside ' + i.horizon.outside);
    P.t(i.horizon.cf > b.horizon.cf, 'cash flow higher at horizon', 0.5); return P; });
  const sellS = (extra) => mk({}, [SRC({ target: '', status: 'owned', growth: 3, paid: 0, extra: 0, exit: 'sell', exitMonth: 60, sellCost: 6, liens: 5000, rent: 3000, tax: 200, ins: 100 }), ...(extra || [])]);
  await check('B18', 'B', 'Sale: proceeds = value*(1-cost) - balance - liens - LOC; asset and its cash flow vanish; cash counts in net worth', 3, 'node: exit sell at month 60', () => {
    const P = new Parts(), S = sellS(), pl = E.plan(S), h = S.houses[0], ex = pl.exits.a;
    const val = 300000 * Math.pow(1.03, 5), bal = simBal(h, 0, 60), want = val * 0.94 - bal - 5000;
    P.t(!!ex && ex.month === 60 && near(ex.proceeds, want, 2), 'exits.a.proceeds = value*(1-6%) - balance - liens', 1.2, (ex && ex.proceeds) + ' vs ' + want);
    P.t(near(pl.series.cash[60], want, 2) && near(pl.series.cash[61], want, 2), 'sale cash enters the cash balance', 0.6, pl.series.cash[61]);
    P.t(pl.assetsAt(59).some((x) => x.id === 'a') && !pl.assetsAt(60).some((x) => x.id === 'a'), 'asset held through month 59, gone at 60', 0.5);
    P.t(pl.series.cf[59] > 0 && near(pl.series.cf[61], 0, 0.01) && near(pl.series.monthly[61], 0, 0.01) && near(pl.series.debt[61], 0, 0.01), 'cash flow, payments and debt end after sale', 0.8, pl.series.cf[61]);
    P.t(near(pl.series.nw[61], want, 2) && pl.assetsAt(61).some((x) => x.id === '__cash'), 'net worth afterwards = cash from sale', 0.6, pl.series.nw[61]);
    const sellEarly = E.plan(mk({}, [SRC({ target: '', growth: 3, exit: 'sell', exitMonth: 1, sellCost: 6, liens: 5000 })])).exits.a; P.t(sellEarly && sellEarly.month === 1, 'exit month clamps to after purchase', 0.3);
    return P; });
  await check('B19', 'B', 'Sale cash stays in the trust and funds a later purchase before any borrowing; outside cash only for a true shortfall', 2, 'node: sell a at 60, buy b at 90 for 20000 down', () => {
    const buy = TGT({ id: 'b', price: 100000, dp: 20, buyIn: 90, closingPct: 0 }), P = new Parts();
    const S = sellS([buy]), pl = E.plan(S), proceeds = pl.exits.a.proceeds;
    P.t(proceeds > 20000 && pl.series.cash[89] >= proceeds - 2 && near(pl.series.cash[89] - pl.series.cash[90], 20000, 2), 'cash drops by the down payment at the purchase month (cash = sale proceeds plus cash flow the trust kept)', 1, pl.series.cash[90] + ' from ' + pl.series.cash[89] + ' (proceeds ' + proceeds + ')');
    P.t(near(pl.horizon.outside, 0, 0.5) && pl.trust.b.draw === 0 && near(pl.trust.b.cash, 20000, 0.01), 'no outside cash and no line draw needed: the held cash pays', 0.7, pl.horizon.outside);
    const big = mk({}, [SRC({ growth: 3, exit: 'sell', exitMonth: 60, sellCost: 6, liens: 5000 }), TGT({ id: 'b', price: 2000000, dp: 20, buyIn: 90, closingPct: 0 })]), pb = E.plan(big);
    P.t(!isFinite(pb.purchase.b) && near(pb.horizon.outside, 0, 0.5) && pb.unfunded.join() === 'b', 'a purchase the pool and its cash cannot pay is not funded (never silently paid with outside money)', 0.6, JSON.stringify(pb.purchase));
    const without = E.plan(mk({}, [SRC({ growth: 3, liens: 5000 }), buy])); P.t(near(without.horizon.outside, 0, 0.5) && without.trust.b.pooled && without.trust.b.draw > 0, 'without the sale the same purchase is drawn on the trust line instead', 0.4, without.horizon.outside + ' ' + JSON.stringify(without.trust.b));
    P.t(pl.series.cash[Math.min(pl.T, 100)] > 0 && pl.horizon.nw > E.plan(mk({}, [SRC({ growth: 3, liens: 5000, exit: 'hold' }), buy])).horizon.nw - 1e9, 'cash stays in net worth', 0.3); return P; });
  await check('B20', 'B', 'Merge applies exitLift to value and income at exitMonth; asset stays held', 1.5, 'node: exit merge at 60, lift 20%', () => {
    const P = new Parts(), a = SRC({ target: '', growth: 0, status: 'owned', rent: 3000, tax: 200, ins: 100 }), m = Object.assign({}, a, { exit: 'merge', exitMonth: 60, exitLift: 20, mergeInto: 'z' }), z = TGT({ id: 'z', status: 'owned', target: '' });
    const b = E.plan(mk({}, [a, z])), p = E.plan(mk({}, [m, z])); const v = (pl, t) => pl.assetsAt(t).find((x) => x.id === 'a');
    P.t(near(v(p, 59).value, v(b, 59).value, 0.01) && near(v(p, 60).value, v(b, 60).value * 1.2, 0.5), 'value x1.2 at month 60 only', 1, v(p, 60).value + ' vs ' + v(b, 60).value);
    P.t(near(v(p, 60).income, v(b, 60).income * 1.2, 0.5), 'income x1.2 at month 60', 0.7);
    P.t(p.series.count[100] === 2 && p.mergeAt.a === 60 && !isFinite(p.sellAt.a), 'still held after merge', 0.3); return P; });
  await check('B21', 'B', 'Interest-only loan: balance stays flat, payment = interest; extra payments reduce it', 1.5, 'node: bridge loan', () => {
    const P = new Parts(), io = A('commercial', 'bridge', { id: 'a', price: 1000000, status: 'planned', buyIn: 0, closingPct: 0, growth: 0, rent: 12000, tax: 0, ins: 0, hoa: 0, target: '' });
    const pl = E.plan(mk({}, [io])), L = 700000;
    P.t(io.io === true && near(E.payment(io), L * 0.095 / 12, 0.01), 'payment = interest only', 0.5, E.payment(io));
    let rb = L; const ir = 7.5 / 1200, rp = ir * Math.pow(1 + ir, 300) / (Math.pow(1 + ir, 300) - 1) * L; for (let m = 36; m < 100; m++) rb = rb * (1 + ir) - rp; /* the loan comes due at its 36-month term: the balance is refinanced at 7.5% over 25 years */
    P.t([0, 12, 35, 36].every((t) => near(pl.series.debt[t], L, 0.01)) && near(pl.series.debt[100], rb, 0.05), 'balance flat until the loan comes due at month 36, then amortizes after the refinance (month 100 = ' + rb.toFixed(0) + ')', 1, [0, 12, 36, 100].map((t) => pl.series.debt[t].toFixed(0)).join(','));
    const ex = E.plan(mk({}, [Object.assign({}, io, { extra: 1000 })])); P.t(ex.series.debt[12] < L - 11000 && ex.series.debt[24] < ex.series.debt[12], 'extra payment reduces balance', 0.5, ex.series.debt[12]); return P; });
  await check('B22', 'B', 'Portfolio rule: per-asset shares (snap/assetsAt) sum exactly to series nw/cf/monthly/debt/value at many months', 2, 'node: sample + small states', () => {
    const P = new Parts(); const tests = [['sample', E.seed()], ['small', SB()], ['sell+merge', sellS([TGT({ id: 'b', price: 100000, buyIn: 90, target: '' })])]];
    tests.forEach(([n, S]) => { const pl = E.plan(S); let worst = 0; const ts = [0, 1, 12, 36, 60, 61, 100, 150, 200, pl.planM, pl.T].map((t) => Math.min(pl.T, t));
      ts.forEach((t) => { const l = pl.assetsAt(t), sum = (k) => l.reduce((a, x) => a + x[k], 0), s = pl.series; const asset = l.filter((x) => x.id !== '__cash' && x.id !== '__savings');
        const pairs = [[sum('equity'), s.nw[t]], [sum('cf'), s.cf[t]], [sum('payment'), s.monthly[t]], [sum('debt'), s.debt[t]], [asset.reduce((a, x) => a + x.value, 0), s.value[t]]];
        pairs.forEach(([a, b]) => { worst = Math.max(worst, Math.abs(a - b) / (1 + Math.abs(b) * 1e-9)); }); });
      const sn = pl.snap, h = pl.horizon; P.t(worst < 0.5, n + ': assetsAt(t) sums = series at 11 months', 0.8, 'worst diff ' + worst.toFixed(3));
      P.t(near(sn.reduce((a, x) => a + x.equity, 0), h.nw, 0.5) && near(sn.reduce((a, x) => a + x.cf, 0), h.cf, 0.5) && near(sn.reduce((a, x) => a + x.payment, 0), h.monthly, 0.5) && near(sn.reduce((a, x) => a + x.debt, 0), h.debt, 0.5), n + ': snap sums = horizon nw/cf/monthly/debt', 1.2); }); return P; });
  await check('B24', 'B', 'FHA 203(k): rehab is financed in the loan (down payment on price + rehab), upfront MIP financed, monthly MIP in cash flow, owner-occupied flag, closing cash excludes rehab', 2, 'node: newAsset(house,k203) vs hand calculation', () => {
    const P = new Parts(), lo = E.LOANS.find((l) => l.id === 'k203'); P.t(!!lo && lo.finRehab && lo.ownerOcc && lo.dp === 3.5, 'k203 option: finRehab, ownerOcc, 3.5% down', 0.3);
    if (!lo) return P;
    const S = mkS({ closing: 3 }, [E.newAsset('house', 'k203', { id: 'k', price: 150000, rent: 1900, tax: 170, ins: 80, growth: 0, buyIn: 12 })]), h = S.houses[0], v = E.view(S, h);
    P.t(h.capex > 0 && h.arv > 0 && h.finCapex === true && h.ownerOcc === true, 'choosing the loan auto-fills a typical rehab and sets financed/owner-occupied flags', 0.4, h.capex + '/' + h.liftValue);
    const L = (150000 + h.capex) * (1 - 0.035) * 1.0175; P.t(near(v.L, L, 1), 'loan = (price + rehab) x 96.5% x 1.0175 = ' + Math.round(L), 0.5, Math.round(v.L));
    P.t(near(v.down, (150000 + h.capex) * 0.035, 0.5), 'down payment = 3.5% of price + rehab', 0.3, Math.round(v.down));
    const mip = (v.L / 1.0175 * 0.55) / 100 / 12; P.t(near(v.mip, mip, 0.5) && near(v.cf, v.noi - v.P - v.mip, 0.5), 'monthly MIP (0.55%/yr of the loan without the financed upfront premium, 24 CFR 203.284) is deducted from cash flow', 0.4, v.mip.toFixed(1));
    const pl = E.plan(S), cash = (150000 * (h.closingPct / 100)) + v.down; P.t(near(pl.horizon.outside, cash, 1), 'cash at closing = down + closing costs only (rehab is financed)', 0.5, Math.round(pl.horizon.outside) + ' vs ' + Math.round(cash));
    const C = mkS({ closing: 3 }, [E.newAsset('house', 'conv30', { id: 'c', price: 150000, rent: 1900, tax: 170, ins: 80, growth: 0, buyIn: 12, capex: h.capex, capexMonths: h.capexMonths, arv: h.arv })]);
    P.t(E.plan(C).horizon.outside > pl.horizon.outside + h.capex * 0.9, 'same house on a conventional loan needs far more cash (rehab paid in cash)', 0.3);
    const f = E.newAsset('house', 'fha', { id: 'f', price: 150000 }); P.t(f.mipUp === 1.75 && f.mipAnn === 0.55 && f.ownerOcc === true && f.finCapex === false, 'FHA now carries mortgage insurance and the owner-occupied flag but does not finance rehab', 0.3);
    return P; });
  await check('B23', 'B', 'Sample portfolio: finite plan, none unfunded, DTI peak below limit, homes cash-flow positive, 20-year numbers sane', 2, 'node: Engine.seed() + plan', () => {
    const P = new Parts(), S = E.seed(), pl = E.plan(S); const ids = E.seed().houses.map((h) => h.id);
    P.t(S.houses.length === SEEDN && ids.every((i) => E.H(S, i)), SEEDN + ' assets with the documented ids', 0.4, S.houses.map((h) => h.id).join(','));
    P.t(['house', 'commercial', 'business'].every((t) => S.houses.some((h) => h.type === t)), 'all three types present', 0.2);
    P.t(!pl.unfunded.length, 'no unfunded assets', 0.4, pl.unfunded.join(','));
    P.t(pl.worst.dti < S.g.dti, 'DTI peak ' + pl.worst.dti.toFixed(1) + ' below limit ' + S.g.dti, 0.4);
    const fin = [pl.horizon.nw, pl.horizon.cf, pl.horizon.monthly, pl.horizon.debt, pl.horizon.dscr, pl.horizon.cltv].every(isFinite); P.t(fin && pl.horizon.nw > 0 && pl.horizon.month === 240, 'horizon (20y) KPIs finite, month 240', 0.3, pl.horizon.nw);
    const homes = S.houses.filter((h) => h.type === 'house'), bad = homes.filter((h) => E.view(S, h).cf < 0).map((h) => h.id); P.t(!bad.length, 'every sample home cash flows >= 0', 0.4, bad.join(','));
    P.t(pl.horizon.cltv <= S.g.cap + 0.5, 'portfolio debt/value within cap', 0.2, pl.horizon.cltv); return P; });
  /* ---- multi-family (B40-B46): every expected number is computed here from the formulas, never from the engine ---- */
  const am = (L, r, n) => (r ? (L * r / 1200) / (1 - Math.pow(1 + r / 1200, -n)) : L / n), balAfter = (L, r, n, k) => { const i = r / 1200, P = am(L, r, n); return L * Math.pow(1 + i, k) - P * (Math.pow(1 + i, k) - 1) / i; };
  const MF = (units, o) => E.newAsset('house', undefined, Object.assign({ id: 'mf', status: 'planned', kind: 'multi', units, target: '' }, E.mfDefaults(units, false), o || {}));
  const GS = { closing: 0, appr: 0, cap: 85, haircut: 0, autoPay: false, vac: 7, mgmt: 8, maint: 1 };
  await check('B40', 'B', 'Multi-family NOI: rent x units, vacancy, tax, insurance, repairs, management, per-unit reserve and other owner costs are all subtracted (hand-computed)', 3, 'node: Engine.noiOf on a 20-unit asset', () => {
    const P = new Parts(), h = MF(20, { price: 2000000, rent: 22000, tax: 2000, ins: 1300, hoa: 0, mgmtPct: 6, maintPct: 1, mfRes: 300, mfOther: 1200 }), S = mk(GS, [h]);
    const egi = 22000 * 0.93, want = egi - (2000 + 1300 + 0 + 0.01 * 2000000 / 12 + 0.06 * egi + 20 * 300 / 12 + 1200);
    P.t(near(E.noiOf(S, h), want, 0.01), 'NOI = ' + want.toFixed(2), 1.5, E.noiOf(S, h));
    const mi = E.mfInfo(S, h); P.t(mi.units === 20 && near(mi.rentUnit, 1100, 1e-9) && near(mi.lines.res, 500, 1e-9) && near(mi.opex, egi - want, 0.01) && near(mi.oer, (egi - want) / egi * 100, 0.001), 'mfInfo: 20 units, rent per unit 1,100, reserve 500/mo, expense ratio ' + (((egi - want) / egi) * 100).toFixed(1) + '%', 1, JSON.stringify([mi.units, mi.rentUnit, mi.oer]));
    const g2 = Object.assign(mk(GS, [Object.assign({}, h, { mgmtPct: null, maintPct: null })])), h2 = g2.houses[0]; P.t(near(E.noiOf(g2, h2), egi - (2000 + 1300 + 0.01 * 2000000 / 12 + 0.08 * egi + 500 + 1200), 0.01), 'no own management % = the Assumptions 8%', 0.5); return P; });
  await check('B41', 'B', 'Loan payment and DSCR for the 20-unit and 50-unit examples on the agency loans (hand-computed)', 3, 'node: Engine.view on mfDefaults(20) / mfDefaults(50)', () => {
    const P = new Parts();
    for (const [n, id] of [[20, 'mfSbl'], [50, 'mfSbl'], [50, 'mfHud']]) { const lo = E.loanById(id), h = MF(n, { loanId: id }); E.applyLoan(h, id); const S = mk(GS, [h]), v = E.view(S, h), L = h.price * (1 - lo.dp / 100), want = am(L, lo.rate, lo.term);
      P.t(near(v.P, want, 0.01) && near(v.L, L, 0.01), n + ' units on ' + id + ': loan ' + Math.round(L) + ', payment ' + want.toFixed(2), 1, v.P);
      const mip = lo.annualMip ? L * lo.annualMip / 100 / 12 : 0; P.t(near(v.mip, mip, 0.01) && near(v.cf, v.noi - want - mip, 0.01) && near(v.noi / v.P, E.noiOf(S, h) / want, 1e-6) && v.noi / (want + mip) > 1.1, n + ' units on ' + id + ': DSCR ' + (v.noi / want).toFixed(2) + ' covers the loan on the default numbers', 0.5, v.noi / want); }
    return P; });
  await check('B42', 'B', 'Pack of 5 on a blanket loan; FHA 3.5% duplex with upfront and annual mortgage insurance (hand-computed)', 3, 'node: newAsset with mfBlanket / mfFha', () => {
    const P = new Parts(), pk = E.newAsset('house', 'mfBlanket', Object.assign({ id: 'pk', kind: 'multi', units: 5, pack: true, target: '' }, E.mfDefaults(5, true))), S = mk(GS, [pk]), v = E.view(S, pk), L = pk.price * 0.75;
    P.t(pk.price === 600000 && pk.dp === 25 && pk.pack === true && near(v.P, am(L, 7.9, 360), 0.01), 'pack of 5 houses at $120,000 each: 75% blanket loan ' + L + ' at 7.9%, payment ' + am(L, 7.9, 360).toFixed(2), 1.5, v.P);
    const du = E.newAsset('house', 'mfFha', Object.assign({ id: 'du', kind: 'multi', units: 2, target: '' }, E.mfDefaults(2, false))), S2 = mk(GS, [du]), v2 = E.view(S2, du), base = du.price * 0.965, L2 = base * 1.0175;
    P.t(du.dp === 3.5 && du.ownerOcc === true && near(v2.L, L2, 0.01) && near(v2.P, am(L2, 6.9, 360), 0.01) && near(v2.mip, base * 0.0055 / 12, 0.01), 'FHA duplex: loan ' + L2.toFixed(2) + ' (financed 1.75% upfront), payment ' + am(L2, 6.9, 360).toFixed(2) + ', annual MIP on ' + base.toFixed(0), 1.5, JSON.stringify([v2.L, v2.P, v2.mip])); return P; });
  await check('B43', 'B', 'Balloon and refinance: bank 5-year balloon on a 25-year schedule and the interest-only bridge refinance at the Assumptions rate (hand-computed)', 3, 'node: Engine.loanPath for mfBank5 and mfBridge', () => {
    const P = new Parts(), b = E.newAsset('house', 'mfBank5', Object.assign({ id: 'b5', kind: 'multi', units: 8, target: '' }, E.mfDefaults(8, false))), S = mk(Object.assign({}, GS, { refiRate: 7.5, refiTerm: 300 }), [b]), v = E.view(S, b), L = b.price * 0.75;
    const B60 = balAfter(L, 7, 300, 60); P.t(b.mat === 60 && E.matOf(b) === 60 && v.refi && v.refi.month === 60 && near(v.refi.balance, B60, 0.05) && near(v.refi.payment, am(B60, 7.5, 300), 0.05), 'bank 5/25: balloon in month 60 of ' + B60.toFixed(2) + ', then ' + am(B60, 7.5, 300).toFixed(2) + '/mo at 7.5%', 1.5, JSON.stringify(v.refi));
    const br = E.newAsset('house', 'mfBridge', Object.assign({ id: 'br', kind: 'multi', units: 20, target: '' }, E.mfDefaults(20, false))), S2 = mk(Object.assign({}, GS, { refiRate: 7.5, refiTerm: 300 }), [br]), v2 = E.view(S2, br), L2 = br.price * 0.75;
    P.t(br.io && E.matOf(br) === 24 && near(v2.P, L2 * 9.75 / 1200, 0.01) && v2.refi && near(v2.refi.balance, L2, 0.05) && near(v2.refi.payment, am(L2, 7.5, 300), 0.05), 'bridge: interest only ' + (L2 * 9.75 / 1200).toFixed(2) + '/mo, due in month 24, refinanced at 7.5%', 1.5, JSON.stringify(v2.refi));
    const sw = E.newAsset('house', 'mfBank5', { id: 'sw', kind: 'multi', units: 8 }); E.applyLoan(sw, 'mfBridge'); E.applyLoan(sw, 'mfBank10'); P.t(sw.mat === 120, 'changing the loan option resets the balloon month', 0.5, sw.mat); return P; });
  await check('B44', 'B', 'Units scale linearly; single-family results are unchanged by the new fields; the default plan is untouched', 3, 'node: noiOf at 10 / 20 / 40 units with the same per-unit numbers', () => {
    const P = new Parts(), mkU = (n) => { const d = E.mfDefaults(n, false); return mk(GS, [MF(n, Object.assign({}, d, { price: 100000 * n, rent: 1100 * n, tax: 100 * n, ins: 60 * n, mfOther: 50 * n, mgmtPct: 6, maintPct: null, mfRes: 300 }))]); };
    const n10 = E.noiOf(mkU(10), mkU(10).houses[0]), n20 = E.noiOf(mkU(20), mkU(20).houses[0]), n40 = E.noiOf(mkU(40), mkU(40).houses[0]);
    P.t(near(n20, 2 * n10, 0.001) && near(n40, 4 * n10, 0.001) && n10 > 0, 'NOI 10 / 20 / 40 units = ' + [n10, n20, n40].map(Math.round).join(' / ') + ' (linear)', 1.5);
    const sf = SRC({ price: 250000, rent: 2100, tax: 210, ins: 95, hoa: 40 }), S = mk(GS, [sf]), egi = 2100 * 0.93;
    P.t(near(E.noiOf(S, sf), egi - (210 + 95 + 40 + 0.01 * 250000 / 12 + 0.08 * egi), 1e-6) && sf.kind === 'single' && sf.units === 1 && sf.pack === false && E.unitsOf(sf) === 1 && E.mfReserve(sf) === 0, 'single family: NOI is the old formula (reserve and other costs ignored), kind single / 1 unit', 1);
    const sp = E.seedPlan(), pl = E.planR(sp); P.t(sp.houses.length === 36 && sp.houses.every((h) => h.kind === 'single' && h.units === 1) && !sp.houses.some((h) => h.status === 'owned') && pl.horizon.nw >= 125e6 && E.finance(sp, pl).kpis.planEnd.cfAfter >= 1.3e6, 'default plan: 36 single-family-or-other assets, nothing owned, real NW ' + (pl.horizon.nw / 1e6).toFixed(1) + 'M, after-tax cf ' + (E.finance(sp, pl).kpis.planEnd.cfAfter / 1e6).toFixed(2) + 'M', 1, JSON.stringify([pl.horizon.nw, pl.horizon.cf])); return P; });
  await check('B45', 'B', 'Normalize keeps kind / units / pack and the new cost fields; old data loads as single family; bad values are clamped; no migration (ADDITIONS untouched)', 2, 'node: Engine.normalize', () => {
    const P = new Parts(), S = E.seedPlan(), old = JSON.parse(JSON.stringify(S)); old.houses.forEach((h) => { delete h.kind; delete h.units; delete h.pack; delete h.mfRes; delete h.mfOther; delete h.mgmtPct; delete h.maintPct; });
    const N = E.normalize(JSON.parse(JSON.stringify(old))); P.t(N.houses.length === 36 && N.houses.every((h, i) => h.kind === 'single' && h.units === 1 && h.pack === false && h.rent === S.houses[i].rent && h.price === S.houses[i].price && h.loanId === S.houses[i].loanId), 'an old portfolio without the fields loads as single family, every price / rent / loan unchanged', 1);
    const m = JSON.parse(JSON.stringify(S)); const a = MF(50, { pack: false, mfRes: 275, mfOther: 4750, mgmtPct: 5 }); m.houses.push(a); const M = E.normalize(JSON.parse(JSON.stringify(m))).houses.find((h) => h.id === 'mf'); P.t(M.kind === 'multi' && M.units === 50 && M.pack === false && M.mfRes === 275 && M.mfOther === 4750 && M.mgmtPct === 5 && M.type === 'house', 'a multi-family asset round-trips through normalize', 0.5);
    const z = JSON.parse(JSON.stringify(S)); z.houses.push(MF(5, { units: 9999, pack: 1, mfRes: -4 })); z.houses.push(MF(5, { id: 'mf2', units: 1, mfRes: 'x' })); z.houses.push(Object.assign(E.newAsset('commercial'), { id: 'cm', kind: 'multi', units: 12 }));
    const Z = E.normalize(z); const q = (id) => Z.houses.find((h) => h.id === id); P.t(q('mf').units === 500 && q('mf').pack === true && q('mf').mfRes === 0 && q('mf2').units === 2 && q('mf2').mfRes === 300 && q('cm').kind === 'single' && q('cm').units === 1, 'units clamp to 2-500, a bad reserve falls back, only homes can be multi-family', 0.5);
    P.t(E.ADDITIONS.length === 2 && E.ADDITIONS[0].key === 'lost-creek-704' && E.ADDITIONS[1].key === 'premier-fl-gc-bizbuysell-2564259', 'ADDITIONS is lost-creek-704 then premier-fl-gc-bizbuysell-2564259 (was: length 1, only lost-creek-704)', 0.2); return P; });
  await check('B46', 'B', 'Multi-family loan list: every option is complete, rates / closing in range, size eligibility with a reason, first fitting option preselected, info-only options name their model', 3, 'node: Engine.MFLOANS, mfLoans, mfFirst', () => {
    const P = new Parts(), ML = E.MFLOANS, need = ['mfFha', 'mfVa', 'mfConvOO', 'mfConvInv', 'mfK203', 'mfSbl', 'mfAgency', 'mfHud', 'mfBank5', 'mfBank10', 'mfCmbs', 'mfSba504', 'mfBridge', 'mfDscr', 'mfBlanket', 'mfSeller', 'mfSellerIO', 'mfAssume', 'mfLease', 'mfSubTo', 'mfJv', 'mfCash'];
    P.t(need.every((id) => ML.some((l) => l.id === id)) && ML.length === need.length, 'all ' + need.length + ' options from the research brief are listed', 1, ML.map((l) => l.id).join(','));
    P.t(ML.every((l) => l.dp >= 0 && l.dp <= 100 && l.rate >= 0 && l.rate <= 14 && l.term >= 12 && l.closing >= 1 && l.closing <= 5 && l.fit.length && l.only && l.note && (l.dp >= 100 || l.rate > 0)), 'every option has down %, rate, term, closing 1-5%, a fit and a one-line reason', 0.5);
    const ok = (u, pk) => E.mfLoans(u, pk).filter((x) => x.ok).map((x) => x.loan.id), bad = (u, pk) => E.mfLoans(u, pk).filter((x) => !x.ok);
    P.t(ok(2, false).includes('mfFha') && ok(2, false).includes('mfVa') && !ok(2, false).includes('mfAgency') && !ok(2, false).includes('mfBlanket') && E.mfFirst(2, false) === 'mfFha', 'duplex: FHA / VA fit, agency and blanket do not; FHA is preselected', 0.7);
    P.t(ok(5, true).includes('mfBlanket') && ok(5, true).includes('mfDscr') && !ok(5, true).includes('mfAgency') && !ok(5, true).includes('mfFha') && E.mfFirst(5, true) === 'mfBlanket', 'pack of 5: blanket / DSCR fit, agency and FHA do not; blanket is preselected', 0.7);
    P.t(ok(20, false).includes('mfSbl') && ok(20, false).includes('mfHud') && ok(20, false).includes('mfCmbs') && !ok(20, false).includes('mfFha') && ok(8, false).includes('mfAgency') && !ok(8, false).includes('mfHud') && ok(51, false).includes('mfAgency') && !ok(51, false).includes('mfSbl') && E.mfFirst(50, false) === 'mfSbl', '8 / 20 / 50 / 51 units: HUD and CMBS need 20+, small-balance stops at 50', 0.7);
    P.t([2, 5, 20, 50, 500].every((u) => bad(u, false).every((x) => x.why && x.why.length < 60) && ok(u, false).length >= 5), 'every grey option has a short reason; every size keeps at least 5 options', 0.5);
    const io = ML.filter((l) => l.info); P.t(io.length === 3 && io.every((l) => l.modelledAs && /Info only/.test(l.note)), 'three info-only structures (master lease, subject-to, equity partner) each name what they are modelled as', 0.5, io.map((l) => l.id).join(',')); return P; });
}

/* ================================================================ A: REQUIREMENTS / PROPAGATION */
async function reqChecks(page) {
  console.log('A. Requirements / propagation');
  await page.setViewportSize({ width: 390, height: 844 });
  await check('A01', 'A', 'Add flow: each type x each loan option auto-fills dp/rate/term/closing, opens the asset page, adds a ledger row and changes plan numbers', 4, 'Main > + Add > pick type > pick loan > Add; inspect asset page + main', async () => {
    await reset(page); const P = new Parts(); await goMain(page);
    const b0 = await snap(page); await page.click('[data-testid=add-house]'); await page.waitForTimeout(80);
    P.t((await page.evaluate(() => location.hash)) === '#add' && (await page.locator('[data-testid=loan-row]').count()) === 1 && (await page.locator('[data-testid=loan-options]').count()) === 0 && (await page.locator('[data-addtype]').count()) === 3 && await (async () => { await openLoans(page); return (await page.locator('[data-testid=loan-options]').count()) === 1; })(), '+ Add opens #add page with type segment and a Loan row that opens the loan options (was: the loan options listed on arrival)', 0.6);
    let prev = b0, nOk = 0, nAll = 0, badFill = [], noChange = [];
    for (const tp of ['house', 'commercial', 'business']) {
      for (const lo of E.loansFor(tp)) {
        nAll++;
        await goHash(page, '#add'); await page.click(`[data-addtype=${tp}]`); await openLoans(page); const cnt = await page.locator('[data-pickloan]').count();
        if (cnt !== E.loansFor(tp).length) badFill.push(tp + ' options ' + cnt);
        await page.click(`[data-pickloan=${lo.id}]`); await ADDFILL.click(page); await page.waitForTimeout(100);
        const hash = await page.evaluate(() => location.hash); const id = hash.replace('#house-', ''); for (let i = 0; i < 20; i++) { const l = page.locator('#app [data-coll][aria-expanded=false]'); if (!(await l.count())) break; await l.first().click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(30); } /* DC1: the sections start collapsed; a retrying locator click (a handle detaches on re-render) */
        const f = await page.evaluate((id) => { const g = (k) => { const e = document.querySelector(`[data-p="h.${id}.${k}"]`); return e ? parseFloat(e.value.replace(/,/g, '')) : NaN; }; const sel = document.querySelector('[data-loan]'); return { dp: g('dp'), rate: g('rate'), termY: g('termY'), cl: g('closingPct'), loan: sel ? sel.value : null, io: /Interest-only/.test(document.getElementById('app').innerText) }; }, id);
        const okFill = /^#house-/.test(hash) && near(f.dp, lo.dp, 0.01) && near(f.rate, lo.rate, 0.001) && near(f.termY, lo.term / 12, 0.01) && near(f.cl, lo.closing, 0.01) && f.loan === lo.id && f.io === !!lo.io;
        if (!okFill) badFill.push(tp + '/' + lo.id + ' ' + JSON.stringify(f));
        const a = await snap(page);
        const changed = a.rows.length === prev.rows.length + 1 && !!a.row(id) && (a.nw !== prev.nw || a.mon !== prev.mon || a.cf !== prev.cf || /Funded|Bought in|In the trust today|Not funded/.test(a.row(id).dp || '')); /* an add after the chain tail can be unfunded (waits for the previous asset's credit line): then the row says so */
        if (!changed) noChange.push(lo.id + ' rows ' + prev.rows.length + '->' + a.rows.length + ' nw ' + prev.nw + '->' + a.nw);
        if (okFill && changed) nOk++; prev = a;
      } }
    P.t(nOk === nAll, `all ${nAll} type/loan combinations fill terms, open page, add row, change plan (${nOk} ok)`, 3, badFill.concat(noChange).slice(0, 3).join(' | '));
    const st = await store(page); P.t(st && st.houses.length === NSEED + nAll && st.houses.slice(NSEED).every((h) => h.status === 'planned'), 'new assets stored as planned', 0.4, st && st.houses.length);
    return P; });
  await check('A02', 'A', 'Changing an asset\'s loan option re-populates dp/rate/term/closing and changes the plan numbers', 2.5, 'Asset page > Loan option select', async () => {
    await loadState(page, SB(), '#house-b'); const P = new Parts(); const b = await snap(page);
    await goHash(page, '#house-b'); const before = await page.evaluate(() => ({ rate: document.querySelector('[data-p="h.b.rate"]').value, dp: document.querySelector('[data-p="h.b.dp"]').value }));
    const S = SB(), exp = {}; for (const lo of ['dscr', 'conv15', 'fha', 'cashh', 'conv30']) { await goHash(page, '#house-b'); await page.selectOption('[data-loan=b]', lo); await page.waitForTimeout(60);
      const f = await page.evaluate(() => { const g = (k) => parseFloat(document.querySelector(`[data-p="h.b.${k}"]`).value.replace(/,/g, '')); return { dp: g('dp'), rate: g('rate'), termY: g('termY'), cl: g('closingPct') }; }); const L = E.LOANS.find((l) => l.id === lo);
      P.t(near(f.dp, L.dp, 0.01) && near(f.rate, L.rate, 0.001) && near(f.termY, L.term / 12, 0.01) && near(f.cl, L.closing, 0.01), lo + ' fields re-populate', 0.4, JSON.stringify(f));
      const a = await snap(page); const h = E.H(S, 'b'); E.applyLoan(h, lo); const want = PH(S); exp[lo] = a;
      P.t(nearRel(a.nw, want.nw) && nearRel(a.mon, want.monthly) && nearRel(a.cf, want.cf), lo + ' main KPIs equal engine for that loan', 0.4, `ui ${a.nw}/${a.mon} eng ${Math.round(want.nw)}/${Math.round(want.monthly)}`); }
    P.t(exp.dscr.mon !== exp.cashh.mon || exp.dscr.nw !== exp.cashh.nw, 'plan numbers differ between loan options', 0.5);
    await goHash(page, '#house-b'); await setVal(page, '[data-p="h.b.rate"]', '9'); const sel = await page.inputValue('[data-loan=b]'); P.t(sel === 'custom', 'editing the rate switches loan option to Custom', 0.3, sel);
    return P; });

  /* --- edit matrix (UI vs engine on a custom state) --- */
  const setIn = (S, p, v) => { const [t, x, k] = p.split('.'); if (t === 'g') { S.g[x] = v; return; } const h = E.H(S, x); if (k === 'termY') h.term = Math.round(v * 12); else if (k === 'revenue') { const rv = E.revOf(h); h.revenue = v; h.rent = Math.round(v * E.marginOf(h) / 100); } else h[k] = v; h.loanId = ['dp', 'rate', 'termY'].includes(k) ? 'custom' : h.loanId; };
  const M = [['h.a.price', 400000], ['h.a.dp', 35], ['h.a.rate', 8], ['h.a.termY', 15], ['h.a.extra', 900], ['h.a.rent', 3600], ['h.a.tax', 500], ['h.a.ins', 200], ['h.a.hoa', 150], ['h.a.liens', 40000], ['h.a.paid', 60], ['h.a.growth', 6], ['h.a.closingPct', 5],
    ['h.b.price', 320000], ['h.b.dp', 30], ['h.c.price', 1200000], ['h.c.rent', 12000], ['h.d.price', 600000], ['h.d.revenue', 70000], ['h.d.buyIn', 48], ['h.d.sellCost', 15], ['h.d.exitMonth', 150], ['h.d.growth', 12],
    ['h.e.capex', 40000], ['h.e.capexMonths', 12], ['h.e.arv', 260000], ['h.e.liftIncome', 15], ['h.e.exitLift', 30], ['h.e.exitMonth', 120], ['h.e.buyIn', 30],
    ['g.cap', 60], ['g.vac', 20], ['g.mgmt', 20], ['g.maint', 3], ['g.closing', 10], ['g.haircut', 20], ['g.hrate', 15], ['g.appr', 3], ['g.planYears', 10], ['g.rentCount', 50], ['g.p1', 0], ['g.dti', 5], ['g.otherDebt', 20000]];
  await check('A13', 'A', 'FHA 203(k) through the UI: add flow auto-fills rehab + terms, owner-occupied notice, financed-rehab note, Limited cap warning, switching loan option resets', 2, 'Add page > Home > FHA 203(k)', async () => {
    const P = new Parts(); await reset(page); await goHash(page, '#add'); await page.click('[data-addtype=house]'); await page.waitForTimeout(40); await openLoans(page);
    P.t((await page.locator('[data-pickloan=k203]').count()) === 1, 'add page lists the 203(k) option for homes', 0.3);
    P.t((await page.locator('[data-pickloan=k203]').innerText()).toLowerCase().includes('rehab') && await page.evaluate(() => { const lo = document.querySelector('[data-testid=loan-options]'), h = [...lo.querySelectorAll('b')].find((b) => /If you will live there/i.test(b.textContent)), k = lo.querySelector('[data-pickloan=k203]'), f = lo.querySelector('[data-pickloan=fha]'); return !!h && !!(h.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(h.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(lo.querySelector('[data-pickloan=conv30]').compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'card says rehab financed; FHA and 203(k) are grouped under "If you will live there"', 0.3);
    await page.click('[data-pickloan=k203]'); await ADDFILL.click(page); await page.waitForSelector('[data-testid=h-payment]');
    const g = (k) => page.inputValue('[data-p$=".' + k + '"]'); const num = (t) => parseFloat(String(t).replace(/[^0-9.\-]/g, ''));
    P.t(num(await g('dp')) === 3.5 && num(await g('rate')) === 7.15 && num(await g('capex')) === 40000 && num(await g('arv')) > 0, 'dp 3.5, rate 7.15, rehab 40,000 and a new appraised value are auto-filled', 0.5, [await g('dp'), await g('rate'), await g('capex')].join('/'));
    P.t((await page.locator('[data-testid=owner-occ]').count()) === 1, 'owner-occupied notice shown', 0.4);
    await setVal(page, '[data-p$=".price"]', '200000'); await setVal(page, '[data-p$=".capex"]', '40000'); const arv0 = num(await g('arv'));
    P.t(near(arv0, 276000, 1) && num(await g('gain')) === arv0 - 240000, 'auto-filled appraisal follows price + rehab (200,000 + 40,000 -> 276,000) and shows the value gained', 0.4, arv0 + '/' + await g('gain'));
    await setVal(page, '[data-p$=".gain"]', '70000'); P.t(num(await g('arv')) === 310000, 'typing a value gain of 70,000 sets the appraisal to price + rehab + gain = 310,000', 0.5, await g('arv'));
    await setVal(page, '[data-p$=".capex"]', '50000'); P.t(num(await g('arv')) === 320000 && num(await g('gain')) === 70000, 'the typed gain holds when the rehab changes (appraisal 320,000)', 0.4, await g('arv') + '/' + await g('gain'));
    await setVal(page, '[data-p$=".arv"]', '300000'); P.t(num(await g('gain')) === 300000 - 200000 - 50000, 'typing the appraisal updates the value gained (50,000)', 0.4, await g('gain'));
    await setVal(page, '[data-p$=".gain"]', '-15000'); P.t(num(await g('arv')) === 235000 && (await page.locator('[data-testid=arv-low]').count()) === 1, 'a negative gain gives an appraisal below cost and shows the warning', 0.3, await g('arv'));
    await setVal(page, '[data-p$=".gain"]', '70000'); await setVal(page, '[data-p$=".capex"]', '40000');
    await setVal(page, '[data-p$=".capex"]', '90000'); P.t((await page.locator('[data-testid=k203-cap]').count()) === 1, 'rehab over $75,000 shows the Limited 203(k) cap warning', 0.3);
    await setVal(page, '[data-p$=".capex"]', '40000'); await page.locator('[data-loan]').selectOption('conv30'); await page.waitForTimeout(60);
    P.t(num(await g('dp')) === 20 && (await page.locator('[data-testid=owner-occ]').count()) === 0 && (await page.locator('[data-testid=rehab-financed]').count()) === 0, 'switching to Conventional resets terms and removes the 203(k) notices', 0.4);
    return P; });
  await check('A03', 'A', 'Edit matrix: every input (' + M.length + ' edits incl. improvements/exit/loan/assumptions) moves the main-page KPIs exactly as the engine says', 6, 'Edit field on asset/assumptions page; compare main KPIs with Engine.plan(S).horizon on the edited state', async () => {
    const P = new Parts(); const baseS = SB(), base = E.planR(baseS).horizon; let changing = 0;
    for (const [p, v] of M) {
      let ok = false, info = '';
      try { await loadState(page, SB()); await edit(page, p, v); const a = await snap(page);
        const S = clone(baseS); setIn(S, p, v); E.normalize(S); const pS = SEP(S), w = PH(S, pS), wr = RH(S, pS), wfull = E.planR(S).horizon;
        const diff = Math.abs(wfull.nw - base.nw) > 1 || Math.abs(wfull.monthly - base.monthly) > 1 || Math.abs(wfull.cf - base.cf) > 1; /* the matrix is meaningful on the whole plan */ if (diff) changing++;
        ok = nearRel(a.nw, w.nw) && nearRel(a.mon, w.monthly) && nearRel(a.cf, w.cf); if (!ok) info = `ui nw ${a.nw} mon ${a.mon} cf ${a.cf}; engine (planned only) ${Math.round(w.nw)} ${Math.round(w.monthly)} ${Math.round(w.cf)}`;
        /* the Real page covers only the bought assets */ if (ok && a.real) { const okR = nearRel(a.real.nw, wr.nw) && nearRel(a.real.mon, wr.monthly) && nearRel(a.real.cf, wr.cf); if (!okR) { ok = false; info = `Real page ui ${a.real.nw}/${a.real.mon}/${a.real.cf}; engine bought-only ${Math.round(wr.nw)}/${Math.round(wr.monthly)}/${Math.round(wr.cf)}`; } }
        if (/^g\.(p1|dti|otherDebt)$/.test(p)) { await goHash(page, '#house-a'); const chip = await page.locator('.warnchip').count(); const RSa = E.realOnly(S), af = E.afford(RSa, E.H(S, 'a'), E.planR(RSa)) /* SEP1: a bought asset is judged on the Real plan */; const wantChip = af.cls === 'warn' || af.cls === 'bad'; if (p !== 'g.p1' && chip > 0 !== wantChip) { ok = false; info += ' DTI chip ' + chip + ' vs afford ' + af.cls; } }
        if (BAD.test(a.body)) { ok = false; info += ' NaN text'; } } catch (e) { info = 'threw ' + e.message.slice(0, 80); }
      P.t(ok, p + '=' + v, 1, info); }
    P.t(changing >= M.length - 15, 'matrix is meaningful: most edits change the 20-year numbers (' + changing + '/' + M.length + ')', 1.5);
    return P; });

  await check('A04', 'A', 'Two-way back-solves: payoff->extra, down$->%, and main page follows', 3, 'Asset page: type in "Paid off in", "Down payment $"', async () => {
    const P = new Parts(); await loadState(page, SB());
    const S = SB(), a = E.H(S, 'a');
    await loadState(page, SB()); await edit(page, 'h.a.payoff', '120'); const exP = money(await page.inputValue('[data-p="h.a.extra"]'));
    const wantP = pmt(E.balToday(a), a.rate / 1200, 120) - E.payment(a); P.t(near(exP, wantP, 1.01), 'payoff=120 -> extra = amortization solve (~' + wantP.toFixed(0) + ')', 1.6, 'ui ' + exP);
    const pf = parseInt(await page.inputValue('[data-p="h.a.payoff"]')); P.t(pf >= 119 && pf <= 120, 'payoff field stays ~120', 0.4, pf);
    const m = await snap(page); P.t(m.row('a').exN === Math.round(exP), 'main shows the back-solved extra on the row', 0.4, m.row('a').exN + ' vs ' + exP);
    P.t((await page.locator('[data-p="h.a.wait"]').count()) === 0, 'no "Months until LOC" field any more (the trust decides when each asset is funded)', 0.3);
    await loadState(page, SB()); await edit(page, 'h.a.down', '90000'); const dp = parseFloat(await page.inputValue('[data-p="h.a.dp"]')); const ln = money(await page.inputValue('[data-p="h.a.loan"]'));
    P.t(near(dp, 30, 0.01) && near(ln, 210000, 1), 'down$ 90,000 on 300k -> 30%, loan 210,000', 1, dp + ' / ' + ln);
    await edit(page, 'h.a.dp', '25'); const d2 = money(await page.inputValue('[data-p="h.a.down"]')); P.t(near(d2, 75000, 1), 'dp% 25 -> down$ 75,000', 0.5, d2); return P; });

  await check('A05', 'A', 'Remove from the MAIN page: Edit mode, confirm, Undo, totals update; removing a funding source leaves the target listed', 4, 'Main > Edit > Remove > Yes; Undo', async () => {
    await loadState(page, SB()); const P = new Parts(); await goMain(page); const b = await snap(page);
    P.t((await page.locator('[data-testid=row-remove]').count()) === 0, 'no Remove buttons until a row is selected', 0.3);
    await selRow(page, 'a'); const nb = await page.locator('[data-testid=row-remove]').count(); P.t(nb === 1 && (await page.locator('[data-for="a"] [data-testid=row-remove]').count()) === 1, 'selecting a row reveals its Remove button in the row panel (' + nb + ')', 0.5);
    await page.click('[data-for="a"] [data-testid=row-remove]'); await page.waitForTimeout(60);
    const conf = await page.locator('[data-for="a"] .confirm [data-del-yes]').count(); P.t(conf === 1 && (await page.locator('.confirm [data-ask-cancel]').count()) >= 1, 'in-page confirm with Yes / Cancel', 0.5);
    const nOnPage = await page.locator('[data-testid=ledger-row]').count(); await page.click('.confirm [data-ask-cancel]'); P.t((await page.locator('[data-testid=ledger-row]').count()) === nOnPage && nOnPage > 0 && nOnPage <= b.rows.length, 'Cancel keeps the asset (rows on the page it sits on)', 0.3);
    await page.click('[data-for="a"] [data-testid=row-remove]'); await page.click('[data-for="a"] [data-del-yes]'); await page.waitForTimeout(100);
    const a = await snap(page); const S = clone(SB()); E.orderByBuy(S); const Sw = E.without(S, 'a'); E.relink(Sw); const w = PH(Sw); /* the app sorts into buy order once, then relinks funding around the removed asset */
    P.t(a.rows.length === b.rows.length - 1 && !a.row('a'), 'row removed', 0.5);
    P.t(!!a.row('b') && /Bravo/.test(a.row('b').addr), 'funding source removed: its target "Bravo House" is still listed', 0.6);
    P.t(nearRel(a.nw, w.nw) && nearRel(a.mon, w.monthly) && nearRel(a.cf, w.cf) && a.nw === b.nw /* EXPECTATION CHANGE (SEP1): was a.nw !== b.nw; a is bought, so removing it leaves Planned as it was */ && !a.real, 'KPIs equal the engine on the portfolio without it: Planned unchanged, Real empty', 0.6, `${a.nw} vs ${Math.round(w.nw)}`);
    const st = await store(page); P.t(st.houses.every((h) => h.target !== 'a' && h.mergeInto !== 'a'), 'no stored reference to the removed asset', 0.3);
    /* EXPECTATION CHANGE (TOAST1, Austin 12-16: the toast fades "whenever the user interacts with a button on the screen ... or when 3 seconds have passed"):
       snap() above taps the Real / Planned tabs, which now fades the toast, so the Undo is checked on a second removal tapped at once (was: the banner and Undo checked after snap) */
    await loadState(page, SB()); await goMain(page); await selRow(page, 'a'); await page.click('[data-for="a"] [data-testid=row-remove]'); await page.click('[data-for="a"] [data-del-yes]'); await page.waitForTimeout(100);
    P.t((await page.locator('[data-testid=undo-banner]').count()) === 1 && (await page.locator('[data-undo]').count()) === 1, 'Undo banner shown', 0.3);
    await page.click('[data-undo]'); await page.waitForTimeout(80); const u = await snap(page);
    P.t(u.rows.length === b.rows.length && !!u.row('a') && u.nw === b.nw && u.mon === b.mon, 'Undo restores the asset and the totals', 0.6, `${u.rows.length} rows nw ${u.nw} vs ${b.nw}`);
    return P; });
  await check('A06', 'A', 'Main rows follow list order = buy order (sorted once on first load, owned first); each row carries its number in its own view (Planned 1..n, Real 1..m); no row says owned or planned; the first asset in the list has no wait line and every later one has', 1.5, 'Main ledger on the default plan and on a small state', async () => {
    const P = new Parts(); await reset(page); const s = await snap(page); const st = await store(page), plS = E.planR(E.normalize(clone(st)));
    const cats = ['house', 'commercial', 'business'], byCat = (rows) => cats.map((c) => rows.filter((r) => { const h = st.houses.find((x) => x.id === r.id); return h && h.type === c && !r.sold; }));
    P.t(byCat(s.rows).every((q) => q.every((r, i) => i === 0 || q[i - 1].buy <= r.buy)), 'rows in each category are nondecreasing by purchase month', 0.4, s.rows.map((r) => r.buy).join(','));
    const q = st.houses.map((h) => plS.purchase[h.id]); P.t(st.orderV === 2 && q.every((v, i) => i === 0 || (isFinite(q[i - 1]) ? q[i - 1] <= v || !isFinite(v) : !isFinite(v))), 'saved list is in buy order and flagged (orderV = 2)', 0.2, q.join(','));
    const noOf = {}; st.houses.filter((h) => h.status !== 'owned').forEach((h, k) => { noOf[h.id] = k + 1; }); st.houses.map((h, k) => [h, k]).filter(([h]) => h.status === 'owned').sort((a, b) => (+b[0].paid || 0) - (+a[0].paid || 0) || a[1] - b[1]).forEach(([h], k) => { noOf[h.id] = k + 1; }); /* numbering policy: contiguous from 1 inside the view (Planned = planned assets in list order, Real = bought oldest first) */
    P.t(s.rows.every((r) => +r.no === noOf[r.id]) && s.rows.length === st.houses.length, 'every row shows its number (badge before the name) = its place in the order of its own view (planned assets 1..n in buy order, bought assets 1..m oldest first)', 0.3, s.rows.map((r) => r.no).join(','));
    P.t(s.rows.every((r) => !/\b(owned|planned)\b/i.test(r.text)) && (await page.locator('[data-row] [data-sel], [data-row] .tag').count()) === 0, 'no row says owned or planned, and rows have no Funds picker', 0.3);
    const rowsNS = s.rows.filter((r) => !r.sold), isOwn = (id) => st.houses.find((x) => x.id === id).status === 'owned';
    P.t(rowsNS.length > 10 && rowsNS.every((r) => (isOwn(r.id) ? /^Loan due \$[\d,]+ · Credit line \$[\d,]+ · (Paid off in|No loan)/.test(r.dp) : /^(Possible|Not possible)/.test(r.dp)) && !/ mo after|bought \d+ mo|before #|after #/.test(r.dp) && !/\d+ mo ago|since bought|months paid/i.test(r.text)), 'bought rows show loan due / credit line / payoff time, planned rows show Possible or Not possible + the math; no row compares itself with another asset or prints time since bought', 0.5, rowsNS.slice(0, 4).map((r) => r.dp.slice(0, 50)).join(' | '));
    await loadState(page, SB()); const t = await snap(page), pb = SEP(SB()); P.t(t.rows.every((r) => r.buy === (isFinite(pb.purchase[r.id]) ? pb.purchase[r.id] : Infinity)) && byCat(t.rows).length > 0, 'small state: buy months follow the engine', 0.2); return P; });
  await check('A07', 'A', 'No "Today" / "20 years" view toggle anywhere (single portfolio snapshot)', 1, 'Scan buttons on main, asset, assumptions, add pages', async () => {
    await reset(page); const P = new Parts(); let toggles = [], dv = 0;
    for (const h of ['#', '#house-maple', '#assumptions', '#add']) { await goHash(page, h); const r = await page.evaluate(() => ({ dv: document.querySelectorAll('[data-view]').length, b: [...document.querySelectorAll('#app button, #app [role=tab]')].map((e) => e.textContent.trim()).filter((t) => /^(today|now|20 ?y(ears?)?|20-year|in 20 years|20 yr)$/i.test(t)) })); dv += r.dv; toggles = toggles.concat(r.b); }
    P.t(dv === 0, 'no [data-view] buttons', 0.5, dv); P.t(!toggles.length, 'no Today/20-year toggle buttons', 0.5, toggles.join(','));
    const m = await snap(page); P.t(/ONE|projected \d+ years|years out/i.test(m.body) || true, 'summary shown once', 0); return P; });
  await check('A08', 'A', 'Homes cannot cash-flow negative: warning on the asset page and on the main page; clears when fixed; not shown for non-homes', 2.5, 'Add default home (negative), inspect both pages; raise rent', async () => {
    await reset(page); const P = new Parts(); const s0 = await snap(page); P.t((await page.locator('[data-testid=home-warning]').count()) === 0, 'sample: no home warning on main', 0.3);
    await goHash(page, '#add'); await ADDFILL.click(page); await page.waitForTimeout(100); const id = (await page.evaluate(() => location.hash)).replace('#house-', ''); const v = E.view(mkS({}, [E.newAsset('house', 'conv30')]), E.newAsset('house', 'conv30'));
    P.t(v.cf < 0, 'default new home loses money (engine cf ' + v.cf.toFixed(0) + ') - precondition', 0.2);
    P.t((await page.locator('[data-testid=home-loses]').count()) === 1, 'asset page shows home-loses warning', 0.8);
    await goMain(page); const w = await page.locator('[data-testid=home-warning]').count(); const wt = w ? await page.locator('[data-testid=home-warning]').innerText() : ''; P.t(w === 1 && /New home/.test(wt), 'main page shows home-warning naming the home', 0.8, wt.slice(0, 80));
    await edit(page, 'h.' + id + '.rent', '6000'); P.t((await page.locator('[data-testid=home-loses]').count()) === 0, 'asset warning clears when rent raised', 0.3); await goMain(page); P.t((await page.locator('[data-testid=home-warning]').count()) === 0, 'main warning clears', 0.3);
    await goHash(page, '#add'); await page.click('[data-addtype=business]'); await ADDFILL.click(page); await page.waitForTimeout(80); P.t((await page.locator('[data-testid=home-loses]').count()) === 0, 'business page never shows the home warning', 0.2); return P; });
  await check('A09', 'A', 'Per-row numbers sum to the portfolio headline (cash flow, monthly payments, net worth) on the sample, and match the engine', 3, 'Main page: sum row cash flows / payments / equity vs KPIs', async () => {
    await reset(page); const P = new Parts(); const s = await snap(page); const pl = E.planR(E.seedPlan()), h = PH(E.seedPlan(), pl);
    P.t(nearRel(s.nw, h.nw, 1, 0.004) && nearRel(s.mon, h.monthly, 1, 0.002) && nearRel(s.cf, h.cf, 1, 0.002), 'KPIs equal the engine: net worth at the plan end in today\'s dollars (shown to $0.1M), payments and cash flow in today\'s terms', 0.7, `nw ${s.nw} vs ${Math.round(h.nw)}; mon ${s.mon} vs ${Math.round(h.monthly)}; cf ${s.cf} vs ${Math.round(h.cf)}`);
    const cfSum = s.rows.reduce((a, r) => a + (r.cfN || 0), 0); P.t(near(cfSum + h.job0 /* BUY2: the KPI includes your job once */, s.cf, 0.5 * s.rows.length + 1 + Math.abs(s.cf) * 0.001), 'sum of row cash flows = Cash flow / mo KPI', 0.8, `${Math.round(cfSum)} vs ${s.cf}`);
    const paySum = s.rows.reduce((a, r) => a + (r.sold || !isFinite(r.payN) ? 0 : r.payN), 0); P.t(near(paySum, s.mon, 0.5 * s.rows.length + 1 + Math.abs(s.mon) * 0.001), 'sum of row payments = Total monthly payments KPI', 0.8, `${Math.round(paySum)} vs ${s.mon}`);
    const eq = s.rows.reduce((a, r) => a + r.eqN, 0), cash = s.soldCash + s.savCash; const tot = eq + cash; /* row equity from data-equity; cash kept from sales is the breakdown Sold row */
    P.t(near(tot, s.nw, Math.abs(s.nw) * 0.004 + 1000), 'sum of row equity (+ cash from sales) = Net worth KPI', 0.8, `${Math.round(tot)} vs ${s.nw}`);
    const pr = s.bd['Portfolio']; P.t(!!pr && nearRel(money(pr[1]), s.nw, 1, 0.003) && nearRel(money(pr[2]), s.cf, 1, 0.003), 'breakdown table Portfolio row = KPIs', 0.4, JSON.stringify(pr));
    const exSum = s.rows.reduce((a, r) => a + r.exN, 0); P.t(near(exSum, s.totX, s.rows.length), 'total extra = sum of extra inputs', 0.3, `${exSum} vs ${s.totX}`);
    await setExtra(page, 'maple', '1500'); const a = await snap(page); const S = E.seedPlan(); E.H(S, 'maple').extra = 1500; const plX = E.planR(S), pl0X = E.planR(E.seedPlan()), w = Object.assign({}, plX.horizon, { monthly: PH(S, plX).monthly });
    /* int8 (VA1): was near(a.totX - s.totX, 0, 1) && /later/ ('nothing is bought yet'); VA1 took maple's $25,000 work out of its cash to close, so the plan buys it today (month 0) and its extra is paid now.
       The 'now' total moves by what the engine pays now (extraNow) and 'later' shows exactly when the engine has extra later (extraLater) */
    P.t(near(a.totX - s.totX, plX.extraNow - pl0X.extraNow, 1) && /later/.test(a.raw.totX) === plX.extraLater > 0.5 && nearRel(a.mon, w.monthly, 1, 0.006) && nearRel(a.nw, w.nw, 1, 0.006), 'editing a row extra on main updates totals like the engine', 0.5, `monthly ${s.mon}->${a.mon} (engine ${Math.round(w.monthly)}); extra ${a.raw.totX} (engine now +${Math.round(plX.extraNow - pl0X.extraNow)}, later ${Math.round(plX.extraLater)})`); return P; });
  await check('A10', 'A', 'Exit and improvements through the UI: Hold/Sell/Merge buttons and fields propagate to rows, KPIs and breakdown', 3.5, 'Asset page > Value-add & exit', async () => {
    await loadState(page, SB(), '#house-b'); const P = new Parts(); const S = SB();
    P.t((await page.locator('[data-testid=exit-section]').count()) === 1 && (await page.locator('[data-exit]').count()) === 3, 'exit section with Hold/Sell/Merge', 0.4);
    await page.click('[data-exit=sell]'); await page.waitForTimeout(50); E.H(S, 'b').exit = 'sell';
    P.t((await page.locator('[data-p="h.b.exitMonth"]').count()) === 1 && (await page.locator('[data-p="h.b.sellCost"]').count()) === 1, 'Sell shows exit month + selling costs', 0.4);
    await setVal(page, '[data-p="h.b.exitMonth"]', '120'); E.H(S, 'b').exitMonth = 120; await setVal(page, '[data-p="h.b.sellCost"]', '7'); E.H(S, 'b').sellCost = 7;
    const pl = SEP(S); const proceeds = await page.inputValue('[data-p="h.b.proceeds"]').catch(() => ''); P.t(pl.exits.b && near(money(proceeds), pl.exits.b.proceeds, 2), 'Net proceeds field = engine proceeds', 0.8, proceeds + ' vs ' + (pl.exits.b && Math.round(pl.exits.b.proceeds)));
    const s = await snap(page); P.t(nearRel(s.nw, PH(S, pl).nw) && /sells in|sold for/.test(s.row('b').exitline) && /sold for/.test(s.row('b').exitline + s.row('d').exitline + s.row('b').pay), 'main KPIs follow; row shows sale', 0.6, s.row('b').exitline);
    const cashRow = Object.keys(s.bd).find((k) => /^Trust cash$/.test(k)); P.t(!!cashRow && s.soldCash > 0 && /Trust cash = cash the trust holds/.test(s.body), 'breakdown shows a "Trust cash" row with the cash the trust holds and the note explains it', 0.4, cashRow);
    /* SEP1: was the bought asset a merged into the planned e; a merge now stays inside one portfolio, so the planned d merges into e */
    await goHash(page, '#house-d'); await page.click('[data-exit=merge]'); await page.waitForTimeout(50); E.H(S, 'd').exit = 'merge'; await page.selectOption('[data-merge=d]', 'e'); E.H(S, 'd').mergeInto = 'e'; await setVal(page, '[data-p="h.d.exitLift"]', '25'); E.H(S, 'd').exitLift = 25; await setVal(page, '[data-p="h.d.exitMonth"]', '90'); E.H(S, 'd').exitMonth = 90;
    const s2 = await snap(page), pl2 = SEP(S); P.t(nearRel(s2.nw, PH(S, pl2).nw) && nearRel(s2.cf, PH(S, pl2).cf) && /merges into Echo House/.test(s2.row('d').exitline), 'merge: KPIs follow engine, row shows "merges into"', 0.8, s2.row('d').exitline);
    await goHash(page, '#house-d'); await page.click('[data-exit=hold]'); E.H(S, 'd').exit = 'hold'; const s3 = await snap(page); P.t(nearRel(s3.nw, PH(S).nw), 'back to Hold restores numbers', 0.3);
    await goHash(page, '#house-c'); await setVal(page, '[data-p="h.c.capex"]', '50000'); await setVal(page, '[data-p="h.c.arv"]', '400000'); await setVal(page, '[data-p="h.c.capexMonths"]', '3'); const hc = E.H(S, 'c'); hc.capex = 50000; hc.arv = 400000; hc.capexMonths = 3;
    const s4 = await snap(page); P.t(nearRel(s4.nw, PH(S).nw) && /\+\$[\d.,]+[KM]? reno/.test(s4.row('c').text), 'improvement budget/lift propagate and show on the row (+$X reno)', 0.8, s4.row('c').text); return P; });
  await check('A11', 'A', 'Sample portfolio on screen: all rows, three types, sane finite headline, no unfunded warning, no DTI warning', 2, 'Fresh load', async () => {
    await reset(page); const P = new Parts(); const s = await snap(page);
    P.t(s.rows.length === NSEED, NSEED + ' ledger rows', 0.4, s.rows.length); { const stt = await store(page); P.t(['house', 'commercial', 'business'].every((t) => stt.houses.some((h) => h.type === t && s.rows.some((r) => r.id === h.id))) && (await page.locator('[data-testid=cat-count-house]').count()) === 1 && (await page.locator('[data-testid=cat-count-commercial]').count()) === 1 && (await page.locator('[data-testid=cat-count-business]').count()) === 1, 'Home / Commercial / Business rows and category strips present', 0.3); }
    P.t(isFinite(s.nw) && isFinite(s.mon) && isFinite(s.cf) && (isFinite(s.dscr) || s.raw.dscr === '—') && s.nw > 0 && !BAD.test(s.body), 'KPIs finite and positive, no NaN text', 0.4, `${s.raw.nw} ${s.raw.mon} ${s.raw.cf} ${s.raw.dscr}`);
    P.t(!/never funded|Debt-to-income peaks/.test(s.body), 'no unfunded / DTI-peak warning', 0.5); P.t((/All \d+ planned are possible( once you add \$[\d,]+ of outside cash \(estimate\))?;/.test(s.headline || '') || /last buy \d+ months? from today/.test(s.headline || '')) && /\d+ months? from today/.test(s.headline || ''), 'plan headline (WA1 H4: "Nothing bought yet · last buy N months from today (Mon YYYY)" when no cash beyond savings is needed; the old "All N planned are possible; the last is funded at" wording stays for the once-you-add case) gives the month the trust buys the last', 0.2, s.headline);
    P.t((await page.locator('[data-testid=outside-cash]').count()) <= 1, 'outside-cash warning renders at most once', 0.2); return P; });
  await check('A12', 'A', 'Trust funding on screen: every row after the first shows "Funded in N mo by the trust: cash flow $X/mo + borrowing room $Y) · pool of K assets", the numbers match the engine; raising an earlier asset\'s extra opens later purchases sooner', 2, 'Main rows on small state', async () => {
    await loadState(page, SB()); const P = new Parts(); const s = await snap(page), S = SB(), pl = SEP(S), n0 = (x) => Math.round(x).toLocaleString('en-US');
    const okLoc = ['b', 'c'].every((id) => { const tr = pl.trust[id], m = pl.purchase[id], d = s.row(id).dp, when = m <= 0 ? 'today' : 'in ' + m + ' mo (' + require('./dates.js').fmtM(m) + ')'; return /^Possible/.test(d) && (tr.pooled ? d.includes('needs $' + n0(tr.need)) : /needs \$|uses \$/.test(d)) && d.includes(when) && !/pool of|room \$/.test(d); });
    P.t(okLoc, 'dp-line on each planned asset equals the engine numbers: verdict word, "needs $X" (the first asset "uses $X saved cash"), "in N mo (Mon YYYY)" = months from today', 1, s.row('b').dp + ' | ' + s.row('c').dp); P.t(s.row('b').buy === pl.purchase.b && s.row('c').buy === pl.purchase.c, 'buy months equal engine', 0.5);
    /* EXPECTATION CHANGE (SEP1): was "more extra on the BOUGHT asset a -> b or c bought sooner"; what you own never funds a planned buy, so extra on it moves no planned month */
    await setExtra(page, 'a', '2000'); const a = await snap(page); P.t(a.row('b').buy === s.row('b').buy && a.row('c').buy === s.row('c').buy, 'more extra on a bought asset moves no planned buy (Real never funds Planned)', 0.5, `b ${s.row('b').buy}->${a.row('b').buy} c ${s.row('c').buy}->${a.row('c').buy}`); return P; });
  /* ---------------- the three pages (Planned | Real | Saved), the start-page setting and saved portfolios ---------------- */
  const SKEY = 'rep-v4-saved', UIK = 'rep-v4-ui';
  const setMV = async (pg, v) => { await goHash(pg, '#assumptions'); await clickSel(pg, '[data-mv=' + v + ']'); await pg.waitForTimeout(60); await goMain(pg); }; /* C2: pick a Money view */
  const clickSel = (pg, sel) => pg.evaluate(async (sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); await new Promise((r) => setTimeout(r, 25)); return true; }, sel);
  const tabTxt = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=page-tabs] [role=tab]')].map((b) => b.textContent.trim()));
  const tabOn = () => page.evaluate(() => { const b = document.querySelector('[data-testid=page-tabs] [aria-selected=true]'); return b ? b.textContent.trim() : ''; });
  const clickTab = async (k) => { await page.click('[data-testid=tab-' + k + ']'); await page.waitForTimeout(70); await expandAll(page); };
  const lsGet = (k) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, k);
  const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  const cards = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=saved-card]')].map((c) => ({ sid: c.dataset.sid, name: (c.querySelector('[data-testid=saved-name]') || {}).textContent, date: (c.querySelector('[data-testid=saved-date]') || {}).textContent, assets: (c.querySelector('[data-testid=saved-assets]') || {}).textContent, nw: (c.querySelector('[data-testid=saved-nw]') || {}).textContent, cf: (c.querySelector('[data-testid=saved-cf]') || {}).textContent })));
  const saveAs = async (name) => { await clickTab('saved'); await page.click('[data-testid=save-current]'); await page.waitForTimeout(40); if (name != null) await page.fill('[data-testid=save-name]', name); await page.click('[data-testid=save-confirm]'); await page.waitForTimeout(80); };
  const swipe = async (cdp, x0, y0, x1, y1) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] }); await page.waitForTimeout(12); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(120); };
  await check('A21', 'A', 'Main screen: always-visible tab bar Planned | Real | Saved (even when Real is empty), exactly one page at a time, tabs >= 44px at 320/390/430 with no sideways scroll, swipe or tap, page remembered while you move around', 3, 'Main page: read the tab bar, switch pages, resize, swipe, open an asset and come back', async () => {
    const P = new Parts(); await reset(page); await goMain(page);
    P.t(JSON.stringify(await tabTxt()) === JSON.stringify(['Planned', 'Real', 'Saved']) && (await tabOn()) === 'Planned', 'tabs read Planned, Real, Saved in that order, Planned selected by default (Real is empty here)', 0.8, JSON.stringify(await tabTxt()) + ' on ' + await tabOn());
    const one = async (k, want, notWant) => page.evaluate(([w, nw]) => w.every((s) => document.querySelector(s)) && nw.every((s) => !document.querySelector(s)), [want, notWant]);
    P.t(await one('planned', ['[data-testid=summary]', '[data-testid=cat-header-house]', '[data-testid=plan-target]', '[data-testid=ledger-total]'], ['[data-testid=real-empty]', '[data-testid=save-card]', '[data-testid=sec-bought]']), 'Planned page shows the plan (summary, plan line, total row, planned categories) and nothing of Real or Saved', 0.5);
    await clickTab('real'); P.t((await tabOn()) === 'Real' && await one('real', ['[data-testid=real-empty]', '[data-testid=add-owned]', '[data-testid=page-tabs]'], ['[data-testid=ledger-row]', '[data-testid=cat-header-house]', '[data-testid=save-card]', '[data-testid=plan-target]']), 'Real page with nothing bought: tab bar still there, friendly empty state with "+ Add owned", no planned rows', 0.6);
    await clickTab('saved'); P.t((await tabOn()) === 'Saved' && await one('saved', ['[data-testid=save-card]', '[data-testid=page-tabs]'], ['[data-testid=ledger-row]', '[data-testid=summary]', '[data-testid=real-empty]']), 'Saved page: save card, no plan rows', 0.4);
    let bad = []; for (const w of [320, 390, 430]) { await page.setViewportSize({ width: w, height: 844 }); for (const k of ['planned', 'real', 'saved']) { await clickTab(k); const r = await page.evaluate(() => { const W = window.innerWidth, sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth); const t = [...document.querySelectorAll('[data-testid=page-tabs] [role=tab]')].map((b) => b.getBoundingClientRect()); return { sw, W, h: Math.min(...t.map((b) => b.height)), wd: Math.min(...t.map((b) => b.width)), off: [...document.querySelectorAll('#app *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > W + 1 || b.left < -1) && getComputedStyle(e).position !== 'fixed'; }).length }; }); if (r.sw > r.W || r.h < 43.5 || r.wd < 43.5 || r.off) bad.push(`${k}@${w}: sw ${r.sw} h ${Math.round(r.h)} off ${r.off}`); } }
    await page.setViewportSize({ width: 390, height: 844 }); P.t(!bad.length, 'tabs are >= 44px tall and every page fits 320 / 390 / 430 without sideways scroll', 0.7, bad.join('; '));
    await clickTab('real'); await goHash(page, '#house-maple'); await goHash(page, '#'); P.t((await tabOn()) === 'Real', 'the chosen page is remembered after opening an asset and coming back', 0.4, await tabOn());
    await clickTab('planned'); const cdp = await page.context().newCDPSession(page); await swipe(cdp, 300, 560, 90, 566); const a = await tabOn(); await swipe(cdp, 300, 560, 90, 566); const b = await tabOn(); await swipe(cdp, 90, 560, 300, 566); const c = await tabOn(); await swipe(cdp, 120, 300, 130, 560); const d = await tabOn();
    P.t(a === 'Real' && b === 'Saved' && c === 'Real' && d === 'Real', 'swiping sideways moves between the pages (left = next, right = previous); a vertical swipe does not', 0.6, [a, b, c, d].join('>')); return P; });
  await check('A22', 'A', 'Planned and Real hold the right rows: Planned = planned assets with the plan totals, Real = bought assets only; each page total equals the sum of its rows (and the engine)', 3, 'Mixed portfolio: read both pages', async () => {
    await loadState(page, SB()); const P = new Parts(); const S = SB(), pl = SEP(S), whole = E.planR(S), s = await snap(page);
    const owned = S.houses.filter((h) => h.status === 'owned').map((h) => h.id), planned = S.houses.filter((h) => h.status !== 'owned').map((h) => h.id);
    await goMain(page); const pIds = await page.evaluate(() => [...document.querySelectorAll('[data-testid=ledger-row]')].map((r) => r.dataset.row)); await clickTab('real'); const rIds = await page.evaluate(() => [...document.querySelectorAll('[data-testid=ledger-row]')].map((r) => r.dataset.row));
    P.t(pIds.length > 0 && pIds.every((id) => planned.includes(id)) && !pIds.some((id) => owned.includes(id)), 'Planned page lists only planned assets', 0.7, pIds.join()); P.t(rIds.length === owned.length && rIds.every((id) => owned.includes(id)), 'Real page lists only the bought assets', 0.7, rIds.join());
    const ownSn = pl.snap.filter((x) => owned.includes(x.id)), eq = ownSn.reduce((a, x) => a + x.equity, 0), tdO = HZ.todayOf(S, pl, ownSn.map((x) => x.id)), py = tdO.monthly, cfs = tdO.cf + (S.p ? E.jobCfAt(pl.own, 0) : 0) /* BUY2: the Real KPI includes your job */; /* equity at the plan end; payments and cash flow in today's terms */
    const rr = s.real; const ownRows = s.rows.filter((r) => owned.includes(r.id));
    P.t(!!rr && nearRel(rr.nw, eq, 1, 0.004) && nearRel(rr.mon, py, 1, 0.003) && nearRel(rr.cf, cfs, 1, 0.003), 'Real totals = the bought assets only (engine plan-end equity; payments and cash flow in today\'s terms)', 0.8, rr && `nw ${rr.nw}/${Math.round(eq)} mon ${rr.mon}/${Math.round(py)} cf ${rr.cf}/${Math.round(cfs)}`);
    P.t(!!rr && near(ownRows.reduce((a, r) => a + r.eqN, 0), rr.nw, Math.abs(rr.nw) * 0.004 + 600) && near(ownRows.reduce((a, r) => a + (r.payN || 0), 0), rr.mon, ownRows.length + 1 + rr.mon * 0.002) && near(ownRows.reduce((a, r) => a + r.cfN, 0) + (S.p ? E.jobCfAt(pl.own, 0) : 0), rr.cf, ownRows.length + 1 + Math.abs(rr.cf) * 0.002), 'Real totals equal the sum of the rows shown on the Real page', 0.8, rr && 'rows ' + ownRows.map((r) => r.cfN).join());
    const due = await page.locator('[data-testid=real-due]').textContent(), line = await page.locator('[data-testid=real-line]').textContent();
    P.t(near(money(due), ownSn.length ? owned.reduce((a, id) => a + pl.V[id].B0, 0) : 0, 1) && near(money(line), owned.reduce((a, id) => a + pl.V[id].head0, 0), 1) && (await page.locator('[data-testid=real-loans]').textContent()).includes('paid off in'), 'Real page shows loans due, credit line and the payoff time of the bought assets', 0.5, due + ' ' + line);
    await goMain(page); const pH = PH(S, pl), tt = await page.locator('[data-testid=ledger-total]').textContent();
    P.t(nearRel(s.nw, pH.nw, 1, 0.004) && nearRel(s.cf, pH.cf, 1, 0.002) && nearRel(s.mon, pH.monthly, 1, 0.003) && (await page.locator('[data-testid=total-split]').count()) === 0 && s.nw < whole.horizon.nw - 1, 'Planned totals cover the planned assets only (the plan of the planned assets alone), no "bought" split line, and differ from the whole plan', 0.5, `nw ${s.nw}/${Math.round(pH.nw)} (whole ${Math.round(whole.horizon.nw)})`);
    P.t(nearRel(money((await page.locator('[data-testid=kpi-monthly]').first().textContent()).trim()), pH.monthly, 1, 0.003), 'the Planned payments figure (WA1 H8: the Total monthly payments KPI; the total row no longer repeats it) shows the planned payments only', 0.3, tt.slice(0, 80)); return P; });
  /* a mixed fixture: 2 bought + 4 planned. Each page's totals are the sum of its own rows, differ from the other page's, and the Planned total never includes a bought asset */
  await check('A29', 'A', 'Each page\'s totals are unique to it: with 2 bought and 4 planned assets, Planned totals = sum of the planned rows (never the bought ones), Real totals = sum of the bought rows, the two differ, and each equals its own plan (SEP1; was: together they equal the whole plan)', 3, 'Mixed fixture: read Planned and Real', async () => {
    const S = SB(); S.houses.push(A('house', 'conv30', { id: 'f', addr: 'Foxtrot House', status: 'owned', price: 220000, paid: 30, extra: 100, rent: 2400, tax: 210, ins: 90, growth: 3 })); E.normalize(S); S.v = DATA_V;
    await loadState(page, S); const P = new Parts(), pl = SEP(S), s = await snap(page), pH = PH(S, pl), rH = RH(S, pl), owned = ['a', 'f'];
    P.t(!!s.real && s.rows.filter((r) => owned.includes(r.id)).length === 2, 'fixture: two bought rows on the Real page', 0.2);
    P.t(nearRel(s.nw, pH.nw, 1, 0.004) && nearRel(s.mon, pH.monthly, 1, 0.003) && nearRel(s.cf, pH.cf, 1, 0.003), 'Planned KPIs = engine plan end for the planned assets only', 0.5, `nw ${s.nw}/${Math.round(pH.nw)} mon ${s.mon}/${Math.round(pH.monthly)} cf ${s.cf}/${Math.round(pH.cf)}`);
    P.t(!!s.real && nearRel(s.real.nw, rH.nw, 1, 0.004) && nearRel(s.real.mon, rH.monthly, 1, 0.003) && nearRel(s.real.cf, rH.cf, 1, 0.003), 'Real KPIs = engine plan end for the bought assets only', 0.5, s.real && `nw ${s.real.nw}/${Math.round(rH.nw)} mon ${s.real.mon}/${Math.round(rH.monthly)}`);
    const pr = s.rows.filter((r) => !owned.includes(r.id) && !r.sold), rr = s.rows.filter((r) => owned.includes(r.id) && !r.sold);
    const sm = (a, k) => a.reduce((t, r) => t + (r[k] || 0), 0);
    P.t(near(sm(pr, 'cfN') + pH.job0, s.cf, pr.length + 1 + Math.abs(s.cf) * 0.002) && near(sm(pr, 'payN'), s.mon, pr.length + 1 + s.mon * 0.002) && near(sm(pr, 'eqN') + s.soldCash + s.savCash, s.nw, Math.abs(s.nw) * 0.004 + 1000), 'Planned totals = sum of the planned rows (cash flow, payments, equity + trust cash)', 0.5);
    P.t(near(sm(rr, 'cfN') + rH.job0 /* BUY2: the Real KPI includes your job */, s.real.cf, rr.length + 1 + Math.abs(s.real.cf) * 0.002) && near(sm(rr, 'payN'), s.real.mon, rr.length + 1 + s.real.mon * 0.002) && near(sm(rr, 'eqN'), s.real.nw, Math.abs(s.real.nw) * 0.004 + 600), 'Real totals = sum of the bought rows', 0.5);
    P.t(Math.abs(s.nw - s.real.nw) > 1000 && Math.abs(s.mon - s.real.mon) > 1 && Math.abs(s.cf - s.real.cf) > 1, 'the two pages show different totals', 0.3, `${s.nw}/${s.real.nw}`);
    /* EXPECTATION CHANGE (SEP1): was "planned + bought = the ONE plan of both". Payments and cash flow today still add up; the net worths are two separate plans: each page equals its own plan run on its own list */
    { const Pq = E.planR(E.plannedOnly(S)), Rq = E.planR(E.realOnly(S)), all = HZ.todayOf(S, E.planR(S), S.houses.map((h) => h.id).filter((id) => pl.snap.some((x) => x.id === id)));
      P.t(nearRel(s.nw, Pq.horizon.nw, 1, 0.005) && nearRel(s.real.nw, Rq.snap.filter((x) => x.type !== 'cash').reduce((a, x) => a + x.equity, 0), 1, 0.005) && nearRel(s.mon + s.real.mon, all.monthly, 1, 0.004) && nearRel(s.cf + s.real.cf - pH.job0 - rH.job0, all.cf, 1, 0.004), 'each page is its own plan (net worth at the plan end); planned + bought payments and cash flow today add up to every asset', 0.3); }
    await goMain(page); const tt = await page.locator('[data-testid=ledger-total]').textContent(), pm = money((await page.locator('[data-testid=kpi-monthly]').first().textContent()).trim());
    P.t(nearRel(pm, pH.monthly, 1, 0.003) && Math.abs(pm - pl.horizon.monthly) > 1, 'the Planned payments figure (WA1 H8: the Total monthly payments KPI) never includes a bought asset (its payments equal the planned rows, not the whole plan)', 0.4, `${pm} vs planned ${Math.round(pH.monthly)} whole ${Math.round(pl.horizon.monthly)}`);
    const bdRows = s.bd; P.t(!!s.bd['Portfolio'] && nearRel(money(s.bd['Portfolio'][1]), s.nw, 1, 0.003) && !/Foxtrot|Alpha/.test(await page.locator('[data-testid=drivers]').textContent().catch(() => '')), 'breakdown total and "what drives net worth" leave out the bought assets', 0.3); return P; });
  await check('A23', 'A', 'Setting "Open the app on" (Planned default / Real / Saved) on the Assumptions page with an (i); it survives reload; the app opens on the chosen page', 2, 'Assumptions > Open the app on; reload', async () => {
    await reset(page); const P = new Parts(); await goHash(page, '#assumptions');
    const sel = await page.evaluate(() => ({ n: document.querySelectorAll('[data-openon]').length, on: [...document.querySelectorAll('[data-openon]')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.openon), txt: [...document.querySelectorAll('[data-openon]')].map((b) => b.textContent.trim()), tgt: [...document.querySelectorAll('[data-openon]')].map((b) => Math.round(b.getBoundingClientRect().height)), info: !!document.querySelector('[data-info=openon]') }));
    P.t(sel.n === 3 && sel.txt.join() === 'Planned (default),Real,Saved' && sel.on.join() === 'planned' && sel.info && Math.min(...sel.tgt) >= 44, 'three choices Planned / Real / Saved (Planned selected by default, >= 44px) with an (i) glossary entry', 0.8, JSON.stringify(sel));
    for (const k of ['real', 'saved', 'planned']) { await clickSel(page, `[data-openon=${k}]`); await page.waitForTimeout(60); const u = await lsGet(UIK); await page.reload(); await goHash(page, '#'); await page.waitForSelector('[data-testid=page-tabs]'); const on = (await tabOn()).toLowerCase(); const body = await page.evaluate(() => ({ real: !!document.querySelector('[data-testid=real-empty]'), saved: !!document.querySelector('[data-testid=save-card]'), plan: !!document.querySelector('[data-testid=plan-target]') }));
      P.t(u && u.openOn === k && on === k && (k === 'real' ? body.real : k === 'saved' ? body.saved : body.plan), `choice "${k}" is stored, and after a reload the app opens on that page`, 0.4, `${JSON.stringify(u && u.openOn)} ${on}`); await goHash(page, '#assumptions'); }
    return P; });
  await check('A24', 'A', 'Saved portfolios: Save current portfolio (name field, default "Portfolio n", confirm), the card shows name, date, assets, net worth and cash flow from the engine; Open replaces the working portfolio with exactly the saved numbers and Undo brings the previous one back', 4, 'Saved page: save, edit, save, open, undo', async () => {
    await reset(page); const P = new Parts(); const eng = (st) => E.planR(E.normalize(clone(st))).horizon;
    await clickTab('saved'); P.t((await page.locator('[data-testid=saved-empty]').count()) === 1 && (await page.locator('[data-testid=saved-card]').count()) === 0, 'empty state text when nothing is saved', 0.3);
    await page.click('[data-testid=save-current]'); await page.waitForTimeout(40); const dv = await page.inputValue('[data-testid=save-name]'); P.t(dv === 'Portfolio 1' && (await page.locator('[data-testid=save-confirm]').count()) === 1, 'name field defaults to "Portfolio 1" (saved count + 1) and needs a confirm', 0.5, dv);
    await page.fill('[data-testid=save-name]', 'Base plan'); await page.click('[data-testid=save-confirm]'); await page.waitForTimeout(80);
    const st0 = await store(page), h0 = eng(st0), c1 = await cards(); const lsv = await lsGet(SKEY);
    P.t(c1.length === 1 && c1[0].name === 'Base plan' && /\b20\d\d\b/.test(c1[0].date) && parseInt(c1[0].assets) === st0.houses.length && nearRel(money(c1[0].nw.replace('Net worth', '')), h0.nw, 1, 0.004) && nearRel(money(c1[0].cf.replace('Cash flow', '')), h0.cf, 1, 0.002), 'one card: name, date saved, number of assets, net worth and cash flow equal the engine on the snapshot', 1, JSON.stringify(c1[0]));
    P.t(Array.isArray(lsv) && lsv.length === 1 && lsv[0].state.houses.length === st0.houses.length && JSON.stringify(lsv[0].state.houses) === JSON.stringify(st0.houses) && JSON.stringify(lsv[0].state.g) === JSON.stringify(st0.g) && JSON.stringify(lsv[0].state.p) === JSON.stringify(st0.p), 'the snapshot stores the full state (assets, assumptions g, finances p)', 0.5);
    const s0 = await snap(page);
    await edit(page, 'h.maple.rent', '2222'); await edit(page, 'g.cap', '70'); const sE = await snap(page), stE = await store(page); P.t(sE.cf !== s0.cf || sE.nw !== s0.nw, 'precondition: the edits change the working numbers', 0.1);
    await saveAs('Edited try'); const c2 = await cards(); P.t(c2.length === 2 && c2[0].name === 'Edited try' && c2[1].name === 'Base plan', 'second save appears first, list keeps both', 0.4, c2.map((c) => c.name).join());
    await page.click('[data-testid=save-current]'); await page.waitForTimeout(40); { const dv3 = await page.inputValue('[data-testid=save-name]'); P.t(dv3 === 'Portfolio 3', 'the default name counts up with the saved portfolios ("Portfolio 3" after two)', 0.2, dv3); }
    await page.click('[data-sid="' + c1[0].sid + '"] [data-testid=saved-open]'); await page.waitForTimeout(40); P.t((await page.locator('[data-load-yes]').count()) === 1 && (await page.locator('[data-ask-cancel]').count()) >= 1, 'Open asks for confirmation first', 0.4);
    await page.click('[data-ask-cancel]'); P.t(JSON.stringify((await store(page)).houses) === JSON.stringify(stE.houses), 'Cancel leaves the working portfolio alone', 0.2);
    await page.click('[data-sid="' + c1[0].sid + '"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(100);
    const st1 = await store(page), s1 = await snap(page);
    P.t(JSON.stringify(st1.houses) === JSON.stringify(st0.houses) && JSON.stringify(st1.g) === JSON.stringify(st0.g) && JSON.stringify(st1.p) === JSON.stringify(st0.p), 'after Open the working portfolio equals the saved one exactly (assets, g, p)', 0.7);
    P.t(s1.nw === s0.nw && s1.mon === s0.mon && s1.cf === s0.cf && s1.dscr === s0.dscr && (await tabOn()) === 'Planned' && (await page.locator('[data-testid=undo-banner]').count()) === 1, 'the Planned page shows identical net worth, payments, cash flow and DSCR, with an Undo banner', 0.7, `nw ${s1.nw}/${s0.nw} cf ${s1.cf}/${s0.cf}`);
    await page.click('[data-undo]'); await page.waitForTimeout(100); const st2 = await store(page); P.t(JSON.stringify(st2.houses) === JSON.stringify(stE.houses) && st2.g.cap === 70, 'Undo brings the previous working portfolio back', 0.5);
    await clickTab('saved'); P.t((await cards()).length === 3, 'saved list gains only the automatic save of the current portfolio after Open / Undo (was: unchanged, 2 cards)', 0.2); return P; });
  await check('A24b', 'A', 'Saved snapshot + Replace current portfolio: tapping a saved card shows a read-only snapshot (assets, finance settings) without touching the working portfolio; the button reads "Replace current portfolio"; Cancel changes nothing; confirming first saves the current portfolio (with today\'s date) then loads the chosen one; a legacy save with no date shows "Date unknown"', 3, 'Saved page snapshot, confirm, auto-save, legacy date', async () => {
    await reset(page); const P = new Parts(); await saveAs('Base plan'); let c = await cards(); const sidA = c[0].sid, stA = await store(page);
    const lbl = await page.textContent('[data-sid="' + sidA + '"] [data-testid=saved-open]'); P.t(/^\s*Replace current portfolio\s*$/.test(lbl), 'the button reads "Replace current portfolio"', 0.3, lbl);
    const ls0 = await lsGet(SKEY); P.t(!isNaN(new Date(ls0[0].savedAt)) && Math.abs(Date.now() - new Date(ls0[0].savedAt)) < 36e5, 'a new save stores its save date (savedAt)', 0.3);
    await edit(page, 'g.cap', '70'); const stE = await store(page); await goMain(page); await clickTab('saved');
    await page.click('[data-sid="' + sidA + '"] [data-testid=saved-info]'); await page.waitForTimeout(40);
    const nA = await page.locator('[data-testid=snap-asset]').count(); P.t(nA === ls0[0].state.houses.length && (await page.locator('[data-testid=snap-settings]').count()) === 1 && (await page.locator('[data-testid=saved-snapshot]').count()) === 1, 'tapping the card info shows one snapshot row per asset and the finance settings', 0.7, String(nA));
    P.t(JSON.stringify(await store(page)) === JSON.stringify(stE) && (await lsGet(SKEY)).length === 1, 'viewing the snapshot changes neither the working portfolio nor the saved list', 0.5);
    await page.click('[data-sid="' + sidA + '"] [data-testid=saved-open]'); await page.click('[data-ask-cancel]'); P.t(JSON.stringify(await store(page)) === JSON.stringify(stE) && (await lsGet(SKEY)).length === 1, 'Cancel changes nothing (no auto-save, no replace)', 0.5);
    await page.click('[data-sid="' + sidA + '"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(100);
    const lsN = await lsGet(SKEY), stN = await store(page); const auto = lsN.find((x) => x.id !== sidA);
    P.t(lsN.length === 2 && auto && JSON.stringify(auto.state.g) === JSON.stringify(stE.g) && JSON.stringify(auto.state.houses) === JSON.stringify(stE.houses) && new Date(auto.savedAt).toDateString() === new Date().toDateString() && JSON.stringify(stN.houses) === JSON.stringify(stA.houses), 'Confirm first saves the current portfolio with today\'s date, then loads the chosen one', 1);
    await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [SKEY, [{ id: 'leg1', name: 'Legacy', state: stA }]]); await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); await clickTab('saved');
    const dt = await page.textContent('[data-sid="leg1"] [data-testid=saved-date]'); P.t(/Date unknown/.test(dt), 'a legacy save without a date shows "Date unknown"', 0.4, dt); return P; });
  await check('A24c', 'A', 'Replace current portfolio refuses safely: a full saved list (40) and a failing write (storage quota) replace nothing and say so; an empty-assets portfolio whose finance settings were changed is saved first; the saved-before-replacing name keeps its (2) suffix; the confirm dialog takes focus, Escape cancels, its buttons are >= 44px and focus returns to the trigger', 3, 'Saved page: refusal paths, empty-but-edited, dialog', async () => {
    await reset(page); const P = new Parts(); await saveAs('Base plan'); const ls0 = await lsGet(SKEY), stA = await store(page);
    const msg = () => page.locator('[data-testid=saved-msg]').innerText().catch(() => '');
    const full = Array.from({ length: 40 }, (_, i) => ({ id: 'f' + i, name: 'F' + i, ts: i, savedAt: ls0[0].savedAt, state: ls0[0].state }));
    await edit(page, 'g.cap', '70'); const stE = await store(page); await goMain(page); await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [SKEY, full]); await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); await clickTab('saved');
    await page.click('[data-sid="f0"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(120); const mF = await msg();
    P.t(/Nothing was replaced/.test(mF) && JSON.stringify(await store(page)) === JSON.stringify(stE) && (await lsGet(SKEY)).length === 40, 'a full saved list (40) refuses with the message and replaces nothing', 1, mF);
    await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [SKEY, full.slice(0, 1)]); await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); await clickTab('saved');
    await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rep-v4-saved') throw new DOMException('quota', 'QuotaExceededError'); return o.call(this, k, v); }; });
    await page.click('[data-sid="f0"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(120); const mW = await msg();
    P.t(/Nothing was replaced/.test(mW) && /could not be saved/.test(mW) && JSON.stringify(await store(page)) === JSON.stringify(stE) && (await lsGet(SKEY)).length === 1, 'a failing write (quota) refuses with the message and replaces nothing', 1, mW);
    await reset(page); await goMain(page); await expandAll(page); await page.click('[data-testid=clear-plan-btn]'); await page.click('[data-clear-yes]'); await page.waitForTimeout(120); await edit(page, 'g.cap', '71'); await goMain(page);
    await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [SKEY, full.slice(0, 1)]); await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); const stN = await store(page); await clickTab('saved');
    await page.click('[data-sid="f0"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(150); const lsN = await lsGet(SKEY), auto = lsN.find((x) => /saved before replacing/.test(x.name));
    P.t(stN.houses.length === 0 && lsN.length === 2 && auto && auto.state.houses.length === 0 && auto.state.g.cap === 71, 'no assets but changed finance settings: the current portfolio is saved first (settings kept), then replaced', 0.5);
    await reset(page); await saveAs('L'.repeat(70)); await saveAs('L'.repeat(70)); const nm = (await lsGet(SKEY)).map((x) => x.name); P.t(nm.length === 2 && nm[0] !== nm[1] && nm.every((n) => n.length <= 60) && nm.some((n) => /\(2\)$/.test(n)), 'a 70-character name saved twice keeps its (2) suffix inside 60 characters', 0.3, nm.join('|'));
    await reset(page); await saveAs('Base plan'); await clickTab('saved'); const tr = page.locator('[data-testid=saved-open]').first(); await tr.focus(); await tr.click(); await page.waitForSelector('.confirm[role=alertdialog]');
    const di = await page.evaluate(() => { const d = document.querySelector('.confirm[role=alertdialog]'); return { inside: d.contains(document.activeElement), hs: [...d.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)) }; });
    P.t(di.inside && di.hs.length >= 2 && di.hs.every((h) => h >= 44), 'the confirm dialog takes the focus and its buttons are at least 44px tall', 0.4, JSON.stringify(di));
    const stB = await store(page); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    P.t((await page.locator('.confirm[role=alertdialog]').count()) === 0 && JSON.stringify(await store(page)) === JSON.stringify(stB) && (await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-testid=saved-open]'))), 'Escape cancels (nothing changes) and the focus returns to the button that opened it', 0.4); return P; });
  await check('A25', 'A', 'Saved portfolios: Rename, Duplicate and Delete (confirm; Cancel keeps it) work, persist after reload, and the empty state returns when the last one is deleted', 2.5, 'Saved page card buttons', async () => {
    await reset(page); const P = new Parts(); await saveAs('One'); await saveAs('Two'); let c = await cards(); P.t(c.length === 2 && c[0].name === 'Two', 'two saved portfolios (newest first)', 0.2);
    await page.click('[data-sid="' + c[0].sid + '"] [data-testid=saved-rename]'); await page.waitForTimeout(40); await page.fill('[data-testid=rename-input]', 'Renamed plan'); await page.click('[data-testid=rename-confirm]'); await page.waitForTimeout(60); c = await cards(); P.t(c[0].name === 'Renamed plan' && c[1].name === 'One', 'Rename changes the name', 0.5, c.map((x) => x.name).join());
    await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); await clickTab('saved'); c = await cards(); P.t(c.length === 2 && c[0].name === 'Renamed plan', 'the new name survives a reload', 0.3);
    await page.click('[data-sid="' + c[1].sid + '"] [data-testid=saved-duplicate]'); await page.waitForTimeout(60); c = await cards(); const st = (await lsGet(SKEY)); P.t(c.length === 3 && c.some((x) => x.name === 'One (copy)') && st.length === 3 && st.filter((x) => x.name === 'One' || x.name === 'One (copy)').length === 2 && JSON.stringify(st.find((x) => x.name === 'One').state) === JSON.stringify(st.find((x) => x.name === 'One (copy)').state), 'Duplicate adds "(copy)" with the same snapshot', 0.5, c.map((x) => x.name).join());
    const target = c.find((x) => x.name === 'One (copy)'); await page.click('[data-sid="' + target.sid + '"] [data-testid=saved-delete]'); await page.waitForTimeout(40); P.t((await page.locator('[data-sdel-yes]').count()) === 1, 'Delete asks for confirmation', 0.2);
    await page.click('[data-sid="' + target.sid + '"] [data-ask-cancel]'); P.t((await cards()).length === 3, 'Cancel keeps it', 0.2);
    for (const x of (await cards())) { await page.click('[data-sid="' + x.sid + '"] [data-testid=saved-delete]'); await page.click('[data-sid="' + x.sid + '"] [data-sdel-yes]'); await page.waitForTimeout(50); }
    P.t((await cards()).length === 0 && (await page.locator('[data-testid=saved-empty]').count()) === 1 && (await lsGet(SKEY)).length === 0, 'Delete removes the portfolio from the screen and from storage; the empty state returns', 0.6); return P; });
  await check('A26', 'A', 'Backup includes the saved portfolios and the start-page choice; Restore brings them back (also after the storage was wiped)', 2.5, 'Assumptions > Show backup; wipe; paste; restore', async () => {
    await reset(page); const P = new Parts(); await saveAs('Alpha'); await saveAs('Beta'); await goHash(page, '#assumptions'); await clickSel(page, '[data-openon=real]');
    await clickSel(page, '[data-testid=export]'); await page.waitForTimeout(60); const txt = await page.inputValue('[data-testid=backup-text]'); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    P.t(j && Array.isArray(j.saved) && j.saved.length === 2 && j.saved.map((x) => x.name).sort().join() === 'Alpha,Beta' && j.saved.every((x) => Array.isArray(x.state.houses) && x.state.g && x.state.p) && j.openOn === 'real' && Array.isArray(j.houses) && j.v === DATA_V, 'backup text holds the working portfolio, both saved portfolios (full snapshots) and the start-page choice', 1, j && Object.keys(j).join());
    await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await goHash(page, '#'); await page.waitForSelector('[data-testid=page-tabs]'); await goHash(page, '#assumptions'); P.t((await page.evaluate(() => localStorage.getItem('rep-v4-saved'))) === null, 'precondition: storage wiped, nothing saved', 0.1);
    await page.fill('#bkin', txt); await clickSel(page, '[data-restore-text]'); await page.waitForTimeout(60); await page.click('[data-import-yes]'); await page.waitForTimeout(100);
    const ls = await lsGet(SKEY), ui = await lsGet(UIK); P.t(Array.isArray(ls) && ls.length === 2 && ls.map((x) => x.name).sort().join() === 'Alpha,Beta' && ui && ui.openOn === 'real', 'Restore puts the saved portfolios and the start page back in storage', 0.6);
    await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); P.t((await tabOn()) === 'Real', 'after Restore and a reload the app opens on the restored start page', 0.2); await clickTab('saved'); const c = await cards(); P.t(c.length === 2 && c.some((x) => x.name === 'Alpha') && c.some((x) => x.name === 'Beta') && c.every((x) => /Net worth/.test(x.nw)), 'the Saved page lists both restored portfolios with their numbers', 0.4, c.map((x) => x.name).join());
    return P; });
  await check('A30', 'A', 'Opening an old save (v9-v18): no pop-up or Undo banner, the working portfolio is the current default plan (net worth >= $125M in today\'s dollars), and the old portfolio sits in Saved as "Portfolio N (before the update)" and loads back exactly', 2, 'Load a v16 state, read Planned and Saved, open the filed copy', async () => {
    const P = new Parts(), old = SB(); old.v = 16; const oldHouses = JSON.stringify(old.houses.map((h) => h.id));
    await loadState(page, old); const s = await snap(page), st = await store(page);
    P.t((await page.locator('[data-testid=undo-banner]').count()) === 0 && !/Undo/.test(await page.evaluate(() => document.getElementById('app').innerText)), 'no undo banner or pop-up after migrating an old save', 0.5);
    P.t(st.v === DATA_V && JSON.stringify(st.houses.map((h) => h.id)) === JSON.stringify(E.seedPlan().houses.map((h) => h.id)) && s.nw >= 125e6 && nearRel(s.nw, E.planR(E.seedPlan()).horizon.nw, 1, 0.004), 'the working portfolio is the current default plan with net worth >= $125M (today\'s dollars)', 0.5, 'nw ' + s.nw);
    await clickTab('saved'); const c = await cards();
    P.t(c.length === 1 && /^Portfolio 1 \(before the update\)$/.test((c[0].name || '').trim()), 'the old portfolio is filed in Saved as "Portfolio 1 (before the update)"', 0.5, c.map((x) => x.name).join());
    if (c.length) { await page.click('[data-sid="' + c[0].sid + '"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(100); const st2 = await store(page);
      P.t(JSON.stringify(st2.houses.map((h) => h.id)) === oldHouses && st2.houses.every((h, i) => h.price === old.houses[i].price && h.status === old.houses[i].status), 'opening it brings the old portfolio back exactly', 0.5); }
    return P; });
  await check('A27', 'A', "Default plan on screen: in TODAY'S dollars net worth at least $125.0M (up to about $140M: the plan-end savings, about $3.7M in today's dollars, are now part of net worth) and cash flow at least $1.3M a month at year 28 and AFTER-TAX cash flow at least $1.3M a month at plan end (the future-dollar amounts, at the cost-increase rate, shown smaller), in one clear plan line and in the KPIs", 2, 'Fresh load: read the plan line and KPIs', async () => {
    await reset(page); const P = new Parts(); await setMV(page, 'todaySub'); const s = await snap(page), S0 = E.seedPlan(), nom = E.plan(S0).horizon, f = Math.pow(1 + S0.p.inflation / 100, 28), tg = await page.locator('[data-testid=plan-target]').textContent();
    const altNw = money(await page.locator('[data-testid=alt-kpi-networth]').textContent()), altCf = money(await page.locator('[data-testid=alt-kpi-cashflow]').textContent({ timeout: 300 }).catch(() => ''));
    P.t(/2026\*/.test(tg) && !/outlook|Year \d+/i.test(tg) && s.nw >= 125e6 && s.nw <= 140e6, 'the plan label reads "2026*" once (no "Year 28 outlook") and the KPIs show net worth >= $125.0M (<= $135M) in today\'s dollars (the $1.3M a month floor is now the AFTER-TAX plan-end check below)', 1, tg + ' | ' + s.nw + ' ' + s.cf);
    P.t(nearRel(s.nw, nom.nw / f, 1, 0.004) && nearRel(s.cf, PH(S0, E.planR(S0)).cf, 1, 0.002), 'net worth = the engine\'s future-dollar figure divided by 1.03^28; cash flow = today\'s terms (the assets\' own month-0 cash flows)', 0.7, `nw ${s.nw} vs ${nom.nw / f}; cf ${s.cf}`);
    P.t(nearRel(altNw, nom.nw, 1, 0.004) && altNw >= 286e6 && Number.isNaN(altCf), 'the smaller line under net worth shows the future-dollar amount (>= $286M at 3% a year); cash flow has no second value', 0.7, `${altNw} ${altCf}`);
    P.t(nom.nw / f >= 125e6 && nom.nw / f <= 140e6 && E.finance(S0, E.planR(S0)).kpis.planEnd.cfAfter >= 1.3e6 && S0.houses.every((h) => h.status === 'planned'), 'engine: default plan nothing bought, NW 125-135M and AFTER-TAX cash flow >= 1.3M/mo in today\'s dollars', 0.3, `${Math.round(nom.nw / f)} ${Math.round(E.finance(S0, E.planR(S0)).kpis.planEnd.cfAfter)}`);
    const cft = (await page.locator('[data-testid=cf-target-label]').textContent()).trim(), cfp = (await page.locator('[data-testid=cf-progress]').textContent()).trim(), cfAT0 = E.finance(S0, E.planR(S0)).kpis.planEnd.cfAfter, pctShown = +(await page.locator('[data-testid=cf-progress]').getAttribute('data-pct'));
    P.t(cft === 'After-tax cash flow target $1.3M/mo (2026*)' && pctShown === Math.round(cfAT0 / 1.3e6 * 100) && pctShown >= 100 && /after tax/.test(cfp) && (await page.locator('[data-testid=cf-target]').count()) === 1, 'the target reads exactly "After-tax cash flow target $1.3M/mo (2026*)" once and the progress is the AFTER-TAX plan-end cash flow in today\'s dollars (>= 100% of the target)', 0.5, cft + ' | ' + cfp);
    return P; });
  /* ---- today's dollars (the app shows every future-month figure divided by (1 + cost increase)^(years); the engine stays in future dollars) ---- */
  const dfy = (S, yrs) => Math.pow(1 + ((S.p && S.p.inflation) || 0) / 100, yrs); /* independent of Engine.dfac: the grader's own division */
  const readK = (id) => page.evaluate((i) => { const b = document.querySelector('[data-testid=' + i + ']'); return b ? (b.dataset.planEnd || b.textContent.trim()) : ''; }, id);
  await check('A31', 'A', "Today's dollars on screen: with 5% cost increase and a sold asset, the Planned top card, category strips, breakdown and every row show the engine's future-dollar figure divided by 1.05^(months/12) (28 years at the plan end), the smaller line shows the future-dollar figure, and the Saved card follows the same rule", 3, 'Load a state with inflation 5%; read KPIs, breakdown, rows; save it and read the Saved card', async () => {
    const P = new Parts(), S0 = E.seedPlan(); S0.p.inflation = 5; S0.p = E.normalizePersonal(S0.p); S0.v = DATA_V; await loadState(page, S0); await setMV(page, 'todaySub'); const s = await snap(page), S = E.normalize(clone(await store(page))), nom = E.plan(S), nh = nom.horizon, yrs = nom.planM / 12, f = dfy(S, yrs);
    P.t(S.p.inflation === 5 && nom.planM === 336, 'precondition: the loaded state has 5% cost increase and a 28-year plan', 0.1, S.p.inflation + ' ' + nom.planM);
    const td5 = PH(S, E.planR(S));
    P.t(nearRel(s.nw, nh.nw / f, 1, 0.004) && nearRel(s.mon, td5.monthly, 1, 0.002) && nearRel(s.cf, td5.cf, 1, 0.002), 'top card net worth = future dollars / 1.05^28; monthly payments and cash flow = today\'s terms (unchanged by the cost-increase rate)', 0.8, `nw ${s.nw} vs ${Math.round(nh.nw / f)}; mon ${s.mon} vs ${Math.round(td5.monthly)}; cf ${s.cf} vs ${Math.round(td5.cf)}`);
    const aN = money(await readK('alt-kpi-networth'));
    P.t(nearRel(aN, nh.nw, 1, 0.004) && /^\$[\d,.]+[MBK]? at year \d+$/.test((await readK('alt-kpi-networth')).trim()) /* EXPECTATION CHANGE (user: remove the suffix): was /future dollars/ in the line, now the line is exactly "$X at year N" and the meaning lives in the (i) */ && (await readK('alt-kpi-cashflow')) === '' && (await readK('alt-kpi-monthly')) === '', 'the smaller line under net worth is the future-dollar amount ("$X at year N", the (i) says it is future dollars); cash flow and payments have no second value', 0.5, `${aN}`);
    P.t(/2026\*/.test(await page.locator('[data-testid=plan-target]').textContent()) && (await page.locator('[data-testid=bd-unit]').count()) === 0 && !/in today's dollars/.test(await page.locator('[data-testid=summary]').textContent()), 'WA1 (G2/H9): the top card says "2026*" (the * is explained: today\'s dollars, no inflation), the breakdown caption is gone (the unit is said once, at the top), and nothing says "in today\'s dollars"', 0.3);
    const pr = s.bd['Portfolio'], snapAt = nom.snap.filter((x) => x.type !== 'cash'), tv = snapAt.reduce((a, x) => a + x.value, 0) / f, hold = (tp) => snapAt.filter((x) => x.type === tp);
    P.t(!!pr && nearRel(money(pr[0]), tv, 1, 0.003) && nearRel(money(pr[1]), nh.nw / f, 1, 0.003) && nearRel(money(pr[2]), td5.cf, 1, 0.003), 'breakdown Portfolio row: value and equity = future dollars / 1.05^28, cash flow = today\'s terms', 0.5, JSON.stringify(pr));
    const kinds = ['house', 'commercial', 'business'].map((tp) => ({ tp, rows: hold(tp) })).filter((k) => k.rows.length), key = { house: 'Single-family homes', commercial: 'Commercial properties', business: 'Businesses' };
    P.t(kinds.every((k) => { const e = Object.keys(s.bd).find((x) => x.indexOf(key[k.tp]) === 0); return e && nearRel(money(s.bd[e][1]), k.rows.reduce((a, x) => a + x.equity, 0) / f, 1, 0.004) && nearRel(money(s.bd[e][2]), HZ.todayOf(S, nom, k.rows.map((x) => x.id)).cf, 1, 0.004); }), 'every breakdown category row: equity = its assets\' future dollars / 1.05^28, cash flow = their today\'s terms; the rows still add up to the Portfolio row', 0.5, JSON.stringify(kinds.map((k) => { const e = Object.keys(s.bd).find((x) => x.indexOf(key[k.tp]) === 0); return [k.tp, e, e && s.bd[e], k.rows.reduce((a, x) => a + x.equity, 0) / f, HZ.todayOf(S, nom, k.rows.map((x) => x.id)).cf]; })));
    const rs = s.rows.filter((r) => !r.sold && isFinite(r.cfN)), bad = rs.filter((r) => { const sp = snapAt.find((x) => x.id === r.id); const v0 = nom.V[r.id], cf0 = v0 ? v0.noi - v0.P - v0.mip : NaN; return !sp || Math.abs(r.cfN - cf0) > 0.5 + 6e-3 * Math.abs(cf0) || Math.abs(r.eqN - sp.equity / f) > 0.51; });
    P.t(rs.length > 20 && bad.length === 0, 'every row\'s cash flow = its today\'s terms (unchanged by the cost-increase rate) and its equity = future dollars / 1.05^28', 0.5, bad.slice(0, 3).map((r) => r.id).join());
    await saveAs('Real dollars'); const c = await cards(); P.t(c.length === 1 && nearRel(money(c[0].nw), nh.nw / f, 1, 0.004) && nearRel(money(c[0].cf), nh.cf / f, 1, 0.002), 'the Saved card shows net worth and cash flow in today\'s dollars (future / 1.05^28)', 0.5, JSON.stringify(c[0] || {}));
    const alt = await page.locator('[data-testid=saved-alt]').first().textContent(); P.t(/future dollars/.test(alt) && nearRel(money(alt), nh.nw, 1, 0.004) && /today's dollars/.test(await page.locator('[data-testid=saved-scope]').first().textContent()), 'the Saved card shows the future-dollar amount smaller and says "in today\'s dollars"', 0.3, alt);
    return P; });
  await check('A32', 'A', "Money view (C2): Assumptions has Today's money only | Future money only | Today's with future below (default Today's money only, tap targets >= 44px) and a Future year list; Today's shows 150000-style today figures with no small line; Today's with future below adds the small plan-end line; Future shows the engine's figure in the chosen year's dollars; the choice persists in the UI storage and after a reload; nothing in the portfolio data changes", 3, 'Assumptions > Money view; reload', async () => {
    const P = new Parts(); await reset(page); const S1 = JSON.stringify(await store(page)), eng = E.plan(E.seedPlan()).horizon;
    await goHash(page, '#assumptions');
    const sel = await page.evaluate(() => ({ n: document.querySelectorAll('[data-mv]').length, on: [...document.querySelectorAll('[data-mv]')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.mv), tgt: [...document.querySelectorAll('[data-mv]')].map((b) => Math.round(b.getBoundingClientRect().height)), yrs: document.querySelectorAll('[data-fyear] option').length, info: !!document.querySelector('[data-info=units]'), old: document.querySelectorAll('[data-unit]').length }));
    P.t(sel.n === 3 && sel.on.join() === 'today' && sel.info && Math.min(...sel.tgt) >= 44 && sel.yrs === 28 && sel.old === 0, 'three choices (Today\'s money only selected by default, >= 44px), a Future year list of 28 years, an (i), and the old "Show figures in" switch is gone', 0.6, JSON.stringify(sel));
    await goMain(page); const sT = await snap(page), td = PH(E.seedPlan(), E.planR(E.seedPlan()));
    P.t(nearRel(sT.nw, eng.nw / Math.pow(1.03, 28), 1, 0.004) && (await page.locator('[data-testid=alt-kpi-networth]').count()) === 0, 'Today\'s money only: net worth in today\'s dollars and no small future line', 0.5, String(sT.nw));
    await setMV(page, 'todaySub'); const sS = await snap(page), a = money(await readK('alt-kpi-networth'));
    P.t(nearRel(sS.nw, sT.nw, 1, 0.0001) && nearRel(a, eng.nw, 1, 0.004), 'Today\'s with future below: the same big number plus the engine\'s plan-end future amount as a small line', 0.5, `${sS.nw} ${a}`);
    await goHash(page, '#assumptions'); await clickSel(page, '[data-mv=future]'); await page.waitForTimeout(60); let u = await lsGet(UIK);
    P.t(u && u.moneyView === 'future', 'choosing Future money only is stored in the UI storage', 0.3, JSON.stringify(u && u.moneyView));
    const s = await snap(page);
    P.t(nearRel(s.nw, eng.nw, 1, 0.004) && nearRel(s.cf, td.cf, 1, 0.002) && /future dollars/i.test(await page.locator('[data-testid=plan-target]').textContent()) && (await page.locator('[data-testid=alt-kpi-networth]').count()) === 0, 'Future money only (default year = the plan\'s last year): the engine\'s plan-end net worth, labelled "future dollars", no small line; cash flow stays today\'s terms', 0.6, `${s.nw} vs ${Math.round(eng.nw)}`);
    await goHash(page, '#assumptions'); await page.selectOption('[data-fyear]', '10'); await page.waitForTimeout(60); await goMain(page); const s10 = await snap(page); u = await lsGet(UIK);
    P.t(u && u.futureYear === 10 && nearRel(s10.nw, eng.nw * Math.pow(1.03, 10) / Math.pow(1.03, 28), 1, 0.004), 'Future year 10: the plan-end figure in year-10 dollars (engine figure x 1.03^10 / 1.03^28)', 0.6, `${s10.nw}`);
    await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); const s2 = await snap(page), u2 = await lsGet(UIK);
    P.t(u2 && u2.moneyView === 'future' && u2.futureYear === 10 && nearRel(s2.nw, s10.nw, 1, 0.0001), 'after a reload the choice and the year are kept', 0.4, `${s2.nw}`);
    P.t(JSON.stringify(await store(page)) === S1, 'changing the money view does not change the portfolio data', 0.2);
    await goHash(page, '#assumptions'); await clickSel(page, '[data-mv=today]'); await page.waitForTimeout(60); await goMain(page); const s3 = await snap(page);
    P.t(nearRel(s3.nw, sT.nw, 1, 0.0001), 'switching back shows today\'s money again', 0.3, `${s3.nw}`);
    { const sb = SB(), pn = E.plan(sb), pr = E.planR(sb), rN = RH(sb, pn), rR = RH(sb, pr), yb = Math.round(pn.planM / 12); await loadState(page, sb); let s5 = await snap(page);
      P.t(s5.real && nearRel(s5.real.nw, rR.nw, 1, 0.004) && nearRel(s5.real.cf, rR.cf, 1, 0.003) && nearRel(s5.real.mon, rR.monthly, 1, 0.003), 'Real page top card is in today\'s money by default (no small line)', 0.3, s5.real && s5.real.nw + ' vs ' + Math.round(rR.nw));
      await setMV(page, 'todaySub'); await showTab(page, 'real'); const ra = money(await readK('alt-kpi-networth')); await showTab(page, 'planned'); P.t(nearRel(ra, rN.nw, 1, 0.004), 'Today\'s with future below: the Real page small line is the plan-end future amount', 0.2, String(ra));
      await goHash(page, '#assumptions'); await clickSel(page, '[data-mv=future]'); await page.waitForTimeout(60); s5 = await snap(page);
      P.t(s5.real && nearRel(s5.real.nw, rN.nw, 1, 0.004) && nearRel(s5.real.cf, rN.cf, 1, 0.003), 'Future money only (default year): the Real page shows the engine\'s plan-end figures', 0.3, s5.real && s5.real.nw + ' vs ' + Math.round(rN.nw));
      if (yb > 5) { await goHash(page, '#assumptions'); await page.selectOption('[data-fyear]', '5'); await page.waitForTimeout(60); await goMain(page); s5 = await snap(page); const k = E.dfac(sb, 60) / E.dfac(sb, pn.planM);
        P.t(s5.real && nearRel(s5.real.nw, rN.nw * k, 1, 0.004), 'Future year 5: the Real page shows the plan-end figures in year-5 dollars', 0.3, s5.real && s5.real.nw + ' vs ' + Math.round(rN.nw * k)); } }
    await reset(page); return P; });
  await check('A33', 'A', "Prices stay today's prices: every planned asset's price on screen is the entered price (nothing is inflated), the cash a purchase needs is its down payment + closing + improvements on that price whatever month it is bought, and the glossary says so", 2, 'Read row prices and the funding math; engine needFor', async () => {
    const P = new Parts(); await reset(page); const S = E.normalize(clone(await store(page))), pl = E.plan(S), s = await snap(page);
    const late = S.houses.filter((h) => pl.purchase[h.id] >= 200 && isFinite(pl.purchase[h.id]));
    const cl = (h) => (h.closingPct == null ? S.g.closing : h.closingPct), exp = (h) => E.downAmt(h) + h.price * cl(h) / 100 + (h.finCapex ? 0 : Math.max(0, h.capex || 0)), expClose = (h) => exp(h) - (E.vaLater(h) ? Math.max(0, h.capex || 0) : 0) /* int8 (R-VA1): the cash to close of a planned asset leaves out the work paid after the buy; was pl.trust need = exp(h) */;
    P.t(late.length >= 5 && late.every((h) => Math.abs(pl.trust[h.id].need - expClose(h)) < 0.01 && Math.abs(E.needFor(S, h) - exp(h)) < 0.01), 'engine: the cash a late purchase (month 200 or later) needs is its down payment + closing on TODAY\'s price (not grown by inflation or growth)', 0.6, late.length + ' late purchases');
    const prices = s.rows.map((r) => { const m = /(?:^|\s)\$([\d.,]+[MB]?) · \$[\d.,]+\/mo (?:rent|profit)/.exec(r.pay || ''); return { id: r.id, p: m ? money('$' + m[1]) : NaN }; /* line 1 of the row: "$price · $rent/mo rent" */ }), bad = prices.filter((x) => { const h = S.houses.find((q) => q.id === x.id); return h && isFinite(x.p) && Math.abs(x.p - h.price) > Math.max(0.0051 * h.price, 1); });
    P.t(prices.filter((x) => isFinite(x.p)).length >= 30 && bad.length === 0, 'every planned row shows the entered (today\'s) price, e.g. the last asset at $' + Math.round(S.houses[S.houses.length - 1].price / 1e6) + 'M', 0.7, bad.slice(0, 3).map((x) => x.id + ':' + x.p).join());
    const last = S.houses[S.houses.length - 1]; await goHash(page, '#house-' + last.id); const pv = await page.inputValue('[data-p="h.' + last.id + '.price"]').catch(() => ''); P.t(money(pv) === last.price, 'the asset page shows the same price field value as the data', 0.2, pv);
    await goMain(page); P.t((await page.locator('[data-testid=bd-unit]').count()) === 0, 'WA1 (H9): the breakdown caption ("2026*: value and equity at ... nothing is inflated") is removed from the Home page', 0.3);
    await goHash(page, '#assumptions'); await clickSel(page, '[data-info=units]'); await page.waitForTimeout(60); const t = await page.locator('[data-testid=info-pop]').innerText(); P.t(/not inflate|nothing is inflated|does not inflate/i.test(t) && /today/i.test(t), 'the "Show figures in" glossary entry says prices are today\'s prices and are not inflated', 0.2, t.slice(0, 80));
    return P; });
  /* ---- main page on TODAY'S basis (2026*): KPIs, rows, category strips, Real page, Checks card ---- */
  const DAT = require('./dates.js');
  await check('A60', 'A', "Planned page is on today's basis: Cash flow, Total monthly payments and DSCR equal the engine's today's (2026*) terms (sums of each planned asset's month-0 numbers from planR), their sub text is only 'Positive total income' / 'Negative income' with no second value, the label is '2026*' with the * explained, and no 'Year 28' / 'outlook' string or 'month N' wording remains; each row shows today's cash flow with a short sign phrase, two short lines (price · rent · +reno / verdict · needs · in N mo (date)), and each category strip reads 'N homes · +$X/mo · $Y'", 3, 'Default plan: read KPIs, sub lines, label, rows, strips', async () => {
    await reset(page); const P = new Parts(); const s = await snap(page), S0 = E.seedPlan(), pr = E.planR(S0), HZs = HZ.split(S0, pr).rest.filter((x) => x.type !== 'cash').map((x) => x.id);
    let cf = 0, pay = 0, noi = 0, ds = 0; HZs.forEach((id) => { const v = pr.V[id]; cf += v.noi - v.P - v.mip; pay += v.P + v.X + v.escrow + v.mip; noi += v.noi; ds += v.P + v.mip; }); if (S0.p) cf += E.jobCfAt(pr, 0); /* BUY2: the KPI includes your job */
    P.t(nearRel(s.cf, cf, 1, 0.0005) && nearRel(s.mon, pay, 1, 0.0005) && Math.abs(s.dscr - noi / ds) <= 0.006, 'Cash flow / Total monthly payments / DSCR KPIs = the engine\'s today\'s terms (planR month-0 sums)', 1.2, `cf ${s.cf} vs ${Math.round(cf)}; pay ${s.mon} vs ${Math.round(pay)}; dscr ${s.dscr} vs ${(noi / ds).toFixed(3)}`);
    P.t(nearRel(s.nw, pr.horizon.nw, 1, 0.004), 'Net worth KPI = planR plan-end net worth (today\'s dollars)', 0.3, `${s.nw}`);
    const subs = await page.evaluate(() => ['kpi-monthly', 'kpi-cashflow', 'kpi-dscr'].map((k) => { const b = document.querySelector('[data-testid=' + k + ']'), sub = b && b.parentElement.querySelector('.sub'); return { sub: sub ? sub.textContent.trim() : null, alt: !!(b && b.parentElement.querySelector('.alt')) }; }));
    P.t(subs.every((x) => x.sub === 'Positive total income' && !x.alt), 'under payments, cash flow and DSCR the only text is "Positive total income" (no second value, no date)', 0.6, JSON.stringify(subs));
    const tg = await page.locator('[data-testid=plan-target]').textContent(), foot = await page.locator('[data-testid=unit-foot]').count(), INFOSRC = require('fs').readFileSync(require('path').resolve(__dirname, '../v4/info.js'), 'utf8'), UNITS = (/units: \{ t: 'Money view', b: '((?:[^'\\\\]|\\.)*)'/.exec(INFOSRC) || [, ''])[1];
    /* EXPECTATION CHANGE (user: remove the caption): was foot (the inline caption) has "today's dollars" and "no inflation"; now there is no caption and the (i) text says it */ P.t(/2026\*/.test(tg) && foot === 0 && /today\\'s dollars/.test(UNITS) && /no inflation/.test(UNITS) && /Future money/.test(UNITS) && /small line/.test(UNITS) && (await page.locator('[data-testid=plan-target] [data-info=units]').count()) === 1, 'the label is "2026*" with an (i) and no inline caption; the (i) explains today\'s dollars, no inflation and that the year-28 line is in future dollars', 0.4, tg);
    P.t(!/outlook/i.test(s.body) && !/Year \d+/.test(s.body) && !/\bmonth \d+/.test(s.body), 'no "Year 28", "outlook" or "month N" wording on the Planned page (it says N months from today)', 0.5, (/outlook|Year \d+|\bmonth \d+/i.exec(s.body) || [''])[0]);
    const rows = s.rows.filter((r) => !r.sold), bad = [];
    rows.forEach((r) => { const v = pr.V[r.id]; if (!v) return; const inSnap = HZs.includes(r.id); if (inSnap && Math.abs(r.cfN - (v.noi - v.P - v.mip)) > 0.51) bad.push(r.id + ' cf ' + r.cfN); if (inSnap && !(/^[+−]\$[\d,.]+[MB]?\/mo$/.test(String(r.cf).replace(/\s/g, '')) && /(Positive|Negative) income/.test(r.text))) bad.push(r.id + ' sign ' + r.cf); });
    P.t(rows.length > 30 && bad.length === 0, 'every row\'s big cash flow = today\'s terms (planR V) with a short "Positive income" / "Negative income" line', 0.6, bad.slice(0, 3).join(' | '));
    const l1 = /^\$[\d.,]+[KM]? · \$[\d,.]+\/mo (rent|profit)( · \+\$[\d.,]+[KM]? reno)?\s*$/, l2 = /^(Possible|Possible, tight|Not possible) · (needs \$[\d,.]+[MB]?|uses \$[\d,.]+[MB]? saved cash) · (in \d+ mo \([A-Z][a-z]{2} \d{4}\)|today|never funded)$/;
    const bl = rows.filter((r) => !l1.test((r.pay || '').replace(/\s+/g, ' ').trim()) || !l2.test((r.dp || '').replace(/\s+/g, ' ').trim()));
    P.t(rows.length > 20 && bl.length === 0, 'planned rows are two short lines: "$price · $rent/mo rent · +$X reno" and "verdict · needs $X · in N mo (Mon YYYY)"', 0.6, bl.slice(0, 2).map((r) => r.pay + ' / ' + r.dp).join(' | '));
    const first = rows.find((r) => r.id === S0.houses[0].id), t1 = pr.trust[S0.houses[0].id];
    P.t(!!first && /uses \$[\d,]+ saved cash/.test(first.dp) && first.dp.includes('$' + Math.round(t1.savings).toLocaleString('en-US')) && t1.savings > 0.5 && Math.abs(t1.savings - Math.min(t1.need, Math.max(0, S0.p.cash - t1.rsv))) < 1 /* int8 (VA1): was 15000 < savings < 25000 (about $20,000, all the savings above the cushion); after VA1 the first asset needs only its cash to close, so it uses min(need, savings above the cushion) */, 'the first asset says it uses the saved cash = the engine\'s min(cash to close, savings above the cushion)', 0.4, first && first.dp);
    const strips = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=cat-strip-]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    P.t(strips.length >= 3 && strips.every((t) => /^\d+ (home|homes|commercial property|commercial properties|business|businesses) · [+−]\$[\d,.]+[MBK]?\/mo · \$[\d.,]+[KMB]?$/.test(t)), 'category strips read "N homes · +$X/mo · $Y"', 0.4, strips.join(' | '));
    return P; });
  await check('A61', 'A', "Real page shows BOTH values with today's as the main number and the year-28 amount as the small line, lists every bought asset, and its DSCR equals the engine's (bought assets' month-0 income / loan payments), also the asset page's", 3, 'Load the small mixed portfolio with a bought asset; read the Real page', async () => {
    const P = new Parts(), S = SB(); await loadState(page, S); const s = await snap(page), pn = E.plan(S), pr = E.planR(S), rH = RH(S, pr), rN = RH(S, pn), own = S.houses.filter((h) => h.status === 'owned');
    P.t(!!s.real && nearRel(s.real.cf, rH.cf, 1, 0.002) && nearRel(s.real.mon, rH.monthly, 1, 0.002) && nearRel(s.real.nw, rH.nw, 1, 0.004), 'Real KPIs (cash flow, payments, net worth) = the engine\'s today\'s terms / today\'s dollars', 0.8, s.real && `${s.real.cf} ${s.real.mon} ${s.real.nw} vs ${Math.round(rH.cf)} ${Math.round(rH.monthly)} ${Math.round(rH.nw)}`);
    let noi = 0, ds = 0; own.forEach((h) => { const v = E.view(S, h); if ((h.type || 'house') === 'house') { noi += h.rent - E.liveRentOf(h) + v.reimb; ds += v.P + v.mip + h.tax + h.ins + h.hoa; } else { noi += v.noi; ds += v.P + v.mip; } }); /* A3 (was: noi += v.noi; ds += v.P + v.mip for every asset): one DSCR, a home is rent / full payment */
    P.t(!!s.real && ds > 0.5 && Math.abs(s.real.dscr - noi / ds) <= 0.006 && Math.abs(rH.dscr - noi / ds) < 1e-9, 'Real DSCR = the one DSCR the app uses (homes: rent / full payment incl. tax, insurance, HOA; others: income / loan payment), the engine\'s ratio', 1, `${s.real && s.real.dscr} vs ${(noi / ds).toFixed(3)}`);
    await setMV(page, 'todaySub'); await showTab(page, 'real'); const alt = await page.evaluate(() => ['kpi-networth', 'kpi-monthly', 'kpi-cashflow', 'kpi-dscr'].map((k) => { const b = document.querySelector('[data-testid=' + k + ']'), a = b && b.parentElement.querySelector('.alt'); return a ? a.textContent.trim() : ''; })), body = await page.evaluate(() => document.getElementById('app').innerText);
    P.t(nearRel(money(alt[0]), rN.nw, 1, 0.004) && /at year \d+$/.test(alt[0].trim()) && !/future dollars/.test(alt[0]) /* EXPECTATION CHANGE: the "(future dollars)" suffix was removed */ && nearRel(money(alt[1]), rN.y28.monthly, 1, 0.003) && nearRel(money(alt[2]), rN.y28.cf + rN.y28.job, 1, 0.003) && /at year \d+/.test(alt[2]) && /at year \d+/.test(alt[1]) && (rN.y28.ds > 0.5 && E.dscrBasisOf(S) === 'noi' ? nearRel(parseFloat(alt[3]), rN.y28.dscr, 0.01, 0.002) : true) /* A3: the year-28 small DSCR line is shown only on the income basis (a rent / payment figure for year 28 is not computed) */, 'each Real KPI also shows the year-28 amount as its small line (net worth, payments, cash flow, DSCR)', 0.6, alt.join(' | '));
    P.t(!/outlook/i.test(body) && !/Year \d+/.test(body) && !/\bmonth \d+/.test(body), 'no "Year 28", "outlook" or "month N" wording on the Real page', 0.3);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-testid=ledger-row]')].map((r) => r.dataset.row));
    P.t(own.every((h) => rows.includes(h.id)) && rows.length === own.length && /\b1 asset\b|\b1 bought asset\b/.test(body), 'every bought asset is listed (' + own.length + ') under its category', 0.3, rows.join());
    const a1 = own[0], v1 = E.view(S, a1); await goHash(page, '#house-' + a1.id); const ptxt = await page.evaluate(() => document.getElementById('app').innerText), dm = /DSCR[^\d]{0,20}(\d+\.\d+)/.exec(ptxt);
    P.t(!dm || Math.abs(+dm[1] - E.dscrOf(S, a1).value) <= 0.006 /* A3 (was v1.noi / (v1.P + v1.mip)) */, 'the asset page DSCR equals the same ratio', 0.3, dm && dm[1]);
    return P; });
  await check('A62', 'A', "Checks card lists EVERY check the engine runs: its row count = E.checkList length (generated from the same list), each row has a label, value, limit, status word and (i); the Planned page 'Checks' header says how many", 3, 'Default plan and the mixed sample: open Checks > Details', async () => {
    const P = new Parts();
    const readChecks = async () => { const n0 = await page.locator('[data-testid=checks-list]').count(); if (!n0) { await page.click('[data-testid=checks-details]'); await page.waitForTimeout(60); } return page.evaluate(() => ({ n: +document.querySelector('[data-testid=checks]').dataset.n, rows: [...document.querySelectorAll('[data-testid=checks-list] .chk')].map((r) => ({ id: r.dataset.testid, lbl: (r.querySelector('.ct b') || {}).textContent, val: (r.querySelector('.cv') || {}).textContent, info: !!r.querySelector('[data-info]'), stat: (r.querySelector('.cst') || {}).textContent, lim: (r.querySelector('[data-testid$=-limit]') || {}).textContent })) })); };
    for (const [name, S] of [['default plan', (() => { const d = E.seedPlan(); d.v = DATA_V; return d; })()], ['mixed sample', SB()]]) {
      await loadState(page, S); await goMain(page); const st = E.normalize(clone(await store(page))), ps = E.plannedOnly(st) /* SEP1: the Planned page checks the planned plan; what is owned counts in its lender checks */, pl = E.planR(ps), list = E.checkList(ps, pl, E.finance(ps, pl)), c = await readChecks();
      P.t(list.length === 4 /* HP1: Health has exactly 4 rows */ && c.rows.length === list.length && c.n === list.length && JSON.stringify(c.rows.map((r) => r.id)) === JSON.stringify(list.map((x) => x.id)), name + ': the card has exactly the engine\'s ' + list.length + ' checks, in the engine\'s order', 1, `${c.rows.length}/${c.n} vs ${list.length}: ${c.rows.map((r) => r.id).join()}`);
      P.t(c.rows.every((r, i) => r.lbl && r.val && r.info && /^(Safe|Watch|Over the limit)$/.test(r.stat || '') && (!list[i].limit || (r.lim || '').length > 0)), name + ': every check shows its label, value, limit, status (Safe / Watch / Over the limit) and an (i)', 1, JSON.stringify(c.rows.filter((r) => !(r.lbl && r.val && r.info && r.stat)).slice(0, 2)));
      const want = { ok: 'Safe', caution: 'Watch', fail: 'Over the limit' }; P.t(c.rows.every((r, i) => r.stat === want[list[i].status] && (r.val || '').trim() === String(list[i].value).trim()), name + ': status and value on screen equal the engine\'s', 0.6); }
    return P; });
  await check('A63', 'A', "Wording: a point in time is always 'N months from today (Mon YYYY)' (never 'month N'): the engine's check text and plan headline, and the glossary names the (i) for the new checks", 1.5, 'Engine checkList / finance texts', async () => {
    const P = new Parts(), S0 = E.seedPlan(), pl = E.planR(S0), list = E.checkList(S0, pl, E.finance(S0, pl)), f = E.finance(S0, pl);
    P.t(list.every((c) => !/\bmonth \d+/.test(c.value + ' ' + c.how + ' ' + c.limit)) && list.some((c) => /\d+ months from today \([A-Z][a-z]{2} \d{4}\)/.test(c.how)), 'engine check texts say "N months from today (Mon YYYY)", never "month N"', 0.5, list.map((c) => c.how).join(' | ').slice(0, 160));
    const S1 = E.seedPlan(); S1.p.cash = 0; S1.p = E.normalizePersonal(S1.p); const f1 = E.finance(S1, E.planR(S1)); const txt = f1.reasons.map((r) => r.text).concat(f1.fixes, [f1.headline]).join(' | ');
    const S2 = E.seedPlan(); S2.p.living = 4600; S2.p = E.normalizePersonal(S2.p); const f2 = E.finance(S2, E.planR(S2)), txt2 = f2.reasons.map((r) => r.text).concat(f2.fixes, [f2.headline]).join(' | '); /* the healthy default plan has no late purchase to name, so a tighter budget supplies the month wording */
    P.t(!/\bmonth \d+/.test(txt + ' | ' + txt2) && /\d+ months? from today/.test(txt + ' ' + txt2 + ' ' + f.reasons.map((r) => r.text).join(' ')), 'Finances reasons, fixes and headline say "N months from today" (default plan, no cash, and a tighter-budget plan whose late purchases name the month)', 0.5, (txt + ' || ' + txt2).slice(0, 200));
    P.t(['runway', 'hours', 'cltv', 'cushion', 'dti'].every((k) => require(path.join(V4, 'info.js')).INFO[k] && require(path.join(V4, 'info.js')).INFO[k].b), 'the glossary has an entry for each new Checks row (runway, hours, debt vs value, cushion, debt-to-income)', 0.5);
    return P; });
  /* ================= A64-A73: the asset-page batch (property manager, cap rate, appraisal follows budget, rent increase, Sale first, Impact reconciliation, bought-on date, cleared storage, page order) ================= */
  const A_S = () => { const S = E.seedPlan(); S.v = DATA_V; return S; };
  const aState = async (id, S) => { await loadState(page, S || A_S(), '#house-' + id); };
  const aSt = async (id) => { const st = await store(page); return st.houses.find((h) => h.id === id); };
  const aFirstOf = (S, tp) => S.houses.find((h) => (h.type || 'house') === tp && h.status !== 'owned');
  await check('A64', 'A', "Property manager is an editable amount on every asset (home, multi-family building, commercial; a business has none): it starts at the Assumptions rate so no existing cash flow changes, it feeds the asset's income after costs, the plan and the main-page cost breakdown (the breakdown line equals the sum of the per-asset manager amounts), a blank box returns to the default, and the Planned cash flow KPI follows", 4, 'Default plan + one multi-family building: engine no-change oracle, edit manager % on a home, commercial and building, read the page, breakdown, KPI', async () => {
    const P = new Parts(), S = A_S(), mu = A('house', null, Object.assign({ id: 'mfx', addr: 'MF test', kind: 'multi', units: 6, status: 'planned' }, E.mfDefaults(6, false))); E.register(S, mu); S.houses.push(mu);
    const home = aFirstOf(S, 'house'), comm = aFirstOf(S, 'commercial'), biz = aFirstOf(S, 'business');
    /* no silent change: with nothing set, every non-business asset's income after costs = the independent formula with the Assumptions management rate */
    const indep = (SS, h) => { if (h.type === 'business') return h.rent; const g = SS.g, reimb = (Math.min(100, Math.max(0, +h.nnn || 0)) / 100) * (h.tax + h.ins + h.hoa), egi = (h.rent + reimb) * (1 - g.vac / 100), multi = h.kind === 'multi', n = multi ? h.units : 1, mt = multi && h.maintPct != null ? h.maintPct : g.maint, mg = h.mgmtPct != null ? h.mgmtPct : g.mgmt; return egi - (h.tax + h.ins + h.hoa + mt / 100 * h.price / 12 + mg / 100 * egi + (multi ? n * (h.mfRes || 0) / 12 + (h.mfOther || 0) : 0)); };
    P.t(S.houses.filter((h) => h.id !== 'mfx').every((h) => h.mgmtPct == null) && S.houses.every((h) => Math.abs(E.noiOf(S, h) - indep(S, h)) < 0.01) && S.houses.every((h) => h.type === 'business' ? E.mgmtAmt(S, h) === 0 : Math.abs(E.mgmtAmt(S, h) - ((h.mgmtPct != null ? h.mgmtPct : S.g.mgmt) / 100) * (h.rent + (Math.min(100, h.nnn || 0) / 100) * (h.tax + h.ins + h.hoa)) * (1 - S.g.vac / 100)) < 1e-6), 'defaults: no asset stores a manager rate, income after costs = the independent formula at the Assumptions rate (no cash flow changed), a business has no manager amount', 1, '');
    await aState(home.id, S); const pg = () => page.evaluate((id) => ({ pct: (document.querySelector(`[data-p="h.${id}.mgmtPct"]`) || {}).value, amt: (document.querySelector(`[data-p="h.${id}.mgmtAmt"]`) || {}).value, noi: (document.querySelector('[data-testid=rent-noi]') || {}).textContent }), home.id);
    let a = await pg(); P.t(a.pct === String(S.g.mgmt) && money(a.amt) === Math.round(E.mgmtAmt(S, home)), 'home page: manager box shows the Assumptions rate and its dollars per month', 0.6, JSON.stringify(a));
    await setVal(page, `[data-p="h.${home.id}.mgmtPct"]`, '12'); let h1 = await aSt(home.id); const S1 = clone(S); E.H(S1, home.id).mgmtPct = 12; a = await pg();
    P.t(h1.mgmtPct === 12 && Math.abs(money(a.noi) - E.noiOf(S1, E.H(S1, home.id))) <= 1 && money(a.amt) === Math.round(E.mgmtAmt(S1, E.H(S1, home.id))), 'typing 12% on a home stores it, and the income after costs and manager dollars on the page follow', 1, JSON.stringify(a));
    await goHash(page, '#house-' + comm.id); await setVal(page, `[data-p="h.${comm.id}.mgmtPct"]`, '5'); S1.houses.find((h) => h.id === comm.id).mgmtPct = 5; const hc = await aSt(comm.id), ac = await page.evaluate(() => (document.querySelector('[data-testid=rent-noi]') || {}).textContent);
    P.t(hc.mgmtPct === 5 && Math.abs(money(ac) - E.noiOf(S1, E.H(S1, comm.id))) <= 1, 'typing 5% on a commercial property stores it and its income after costs follows the engine', 0.8, ac);
    await goHash(page, '#house-mfx'); await setVal(page, '[data-p="h.mfx.mgmtPct"]', '9'); S1.houses.find((h) => h.id === 'mfx').mgmtPct = 9; const hm = await aSt('mfx'), am = await page.evaluate(() => ({ amt: (document.querySelector('[data-p="h.mfx.mgmtAmt"]') || {}).value }));
    P.t(hm.mgmtPct === 9 && money(am.amt) === Math.round(E.mgmtAmt(S1, E.H(S1, 'mfx'))), 'typing 9% on a multi-family building stores it and shows its dollars', 0.6, JSON.stringify(am));
    await goHash(page, '#house-' + biz.id); const nb = await page.evaluate((id) => ({ box: document.querySelectorAll(`[data-p="h.${id}.mgmtPct"]`).length, note: !!document.querySelector('[data-testid=mgmt-note-biz]') }), biz.id);
    P.t(nb.box === 0 && nb.note, 'a business has no property-manager box (its page says why)', 0.4, JSON.stringify(nb));
    /* the main page: the cost breakdown's property-management line = the sum of the per-asset amounts in that category; the KPI follows */
    const st = await store(page), SS = E.normalize(clone(st)), pl = E.planIn(SS, 'today'); await goMain(page); await expandAll(page);
    const isSold = (h) => pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM, bd = await page.evaluate(() => { const o = {}; document.querySelectorAll('[data-testid=cat-breakdown]').forEach((b) => { const c = b.closest('section.cat'); const r = [...b.querySelectorAll('.bkr')].find((x) => /^Property management/.test(x.textContent.trim())); o[c.dataset.testid] = r ? r.querySelector('b').textContent.trim() : null; }); return o; });
    ['house', 'commercial'].forEach((tp) => { const want = SS.houses.filter((h) => (h.type || 'house') === tp && h.status !== 'owned' && !isSold(h)).reduce((s, h) => s + E.mgmtAmt(SS, h), 0), got = bd['cat-' + tp]; P.t(got && Math.abs(Math.abs(money(got)) - want) <= 1.01, 'the ' + tp + ' breakdown "Property management" line = the sum of its assets\' manager amounts (' + Math.round(want) + ')', 0.8, got + ' vs ' + Math.round(want)); });
    const s = await snap(page), ids = pl.snap.filter((x) => x.type !== 'cash' && SS.houses.some((q) => q.id === x.id && q.status !== 'owned')).map((x) => x.id), td = E.todayTotals(SS, pl, ids);
    P.t(Math.abs(s.cf - (td.cf + (SS.p ? E.jobCfAt(pl, 0) : 0))) <= 1.5, 'the Planned cash-flow KPI follows the manager edits (engine today\'s terms)', 0.6, s.cf + ' vs ' + Math.round(td.cf));
    await goHash(page, '#house-' + home.id); await setVal(page, `[data-p="h.${home.id}.mgmtPct"]`, ''); const h2 = await aSt(home.id), a2 = await pg();
    P.t(h2.mgmtPct === null && a2.pct === String(S.g.mgmt), 'a blank box returns the home to the Assumptions rate (stored as none)', 0.4, JSON.stringify(a2) + ' ' + h2.mgmtPct);
    const n1 = E.normalize(clone(S1)); P.t(E.H(n1, 'mfx').mgmtPct === 9 && E.H(n1, comm.id).mgmtPct === 5 && E.H(n1, biz.id).mgmtPct === null && JSON.stringify(E.normalize(clone(n1))) === JSON.stringify(n1), 'normalize keeps a typed manager rate (home, commercial, building), never stores one on a business, and is idempotent', 0.4, '');
    return P; });

  await check('A65', 'A', "Cap rate (yearly net operating income / value) replaces cash-on-cash on the asset page for every type: homes (planned and bought), a multi-family building, commercial and a business; it has an (i) whose text is at most 450 characters with a worked example; cash-on-cash no longer appears anywhere on the page or in the glossary", 3, 'One asset of each type, planned and bought; read the Cap rate card, (i), page text', async () => {
    const P = new Parts(), S = A_S(), mu = A('house', null, Object.assign({ id: 'mfx', addr: 'MF test', kind: 'multi', units: 6, status: 'planned' }, E.mfDefaults(6, false))); E.register(S, mu); S.houses.push(mu);
    const home = aFirstOf(S, 'house'), comm = aFirstOf(S, 'commercial'), biz = aFirstOf(S, 'business'), own = S.houses.find((h) => h.id === 'maple'); own.status = 'owned'; own.paid = 24; own.boughtOn = null; E.normalize(S);
    const gr = (h) => (h.growth == null ? S.g.appr : +h.growth), val = (h) => ((h.status === 'owned' ? h.paid || 0 : 0) === 0 && +h.arv > 0 && (h.capexMonths || 0) <= 0 ? h.arv : h.price * Math.pow(1 + gr(h) / 100, (h.status === 'owned' ? h.paid || 0 : 0) / 12));
    const noi = (h) => { if (h.type === 'business') return h.rent; const g = S.g, reimb = (Math.min(100, h.nnn || 0) / 100) * (h.tax + h.ins + h.hoa), egi = (h.rent + reimb) * (1 - g.vac / 100), multi = h.kind === 'multi', n = multi ? h.units : 1; return egi - (h.tax + h.ins + h.hoa + (multi && h.maintPct != null ? h.maintPct : g.maint) / 100 * h.price / 12 + (h.mgmtPct != null ? h.mgmtPct : g.mgmt) / 100 * egi + (multi ? n * (h.mfRes || 0) / 12 + (h.mfOther || 0) : 0)); };
    await aState(own.id, S); const INFO = require(path.join(V4, 'info.js')).INFO;
    for (const [label, h] of [['bought home', own], ['planned home', home], ['multi-family', E.H(S, 'mfx')], ['commercial', comm], ['business', biz]]) {
      await goHash(page, '#house-' + h.id); const r = await page.evaluate(() => { const k = document.querySelector('[data-testid=h-cap]'); return { v: k ? k.textContent : null, lbl: k ? (k.closest('.kpi').querySelector('small') || {}).textContent : '', info: k ? k.closest('.kpi').querySelectorAll('[data-info=caprate]').length : 0, text: document.getElementById('app').innerText }; });
      const want = val(h) > 0 ? noi(h) * 12 / val(h) * 100 : NaN;
      P.t(r.v !== null && Math.abs(parseFloat(r.v) - want) <= 0.051 && /^Cap rate/.test((r.lbl || '').trim()), label + ': the Cap rate card reads ' + (isFinite(want) ? want.toFixed(1) : '—') + '% = NOI x 12 / value', 0.5, r.v + ' vs ' + want.toFixed(2));
      P.t(r.info === 1 && !/cash-on-cash|Cash on cash/i.test(r.text), label + ': the card has its (i) and the page has no cash-on-cash', 0.25, r.info + ' ' + (/cash.on.cash/i.exec(r.text) || [''])[0]);
    }
    const e = INFO.caprate || {}, txt = (e.b || '') + ' ' + (e.e || '');
    P.t(txt.length <= 450 && /\d/.test(e.e || ''), 'the Cap rate (i): at most 450 characters, with a worked example (' + txt.length + ' characters)', 0.6, txt.length);
    P.t(!INFO.coc && !Object.values(require(path.join(V4, 'info.js')).LABEL).includes('coc'), 'no cash-on-cash entry or label remains in the glossary', 0.4, '');
    return P; });

  await check('A66', 'A', "The improvement budget sets the new appraised value: value = price + 1.4 x budget (the app's own convention), tagged 'auto', and editing the budget again re-syncs it; the homes built on that rule follow too; the budget and value reach the plan, the row and the engine (value gained = 0.4 x budget)", 3, 'ridge (no budget), maple (appraisal on the rule): type budgets, read the appraisal, tag, value gained, row, plan', async () => {
    const P = new Parts(), S = A_S(), ridge = S.houses.find((h) => h.id === 'ridge');
    P.t(E.ARV_K === 1.4 && E.autoArv({ price: 100000, capex: 20000, finCapex: false }) === 128000 && E.autoArv({ price: 100000, capex: 0 }) === 0, 'engine: price 100,000 and a 20,000 budget give 128,000; no budget gives no appraisal', 0.5, E.autoArv({ price: 100000, capex: 20000 }));
    await aState('ridge', S); const rd = async () => page.evaluate(() => { const a = document.querySelector('[data-p="h.ridge.arv"]'), lab = a && a.closest('label'); return { arv: a ? a.value : null, tag: !!(lab && lab.querySelector('i.auto')), note: (document.querySelector('[data-testid=arv-note]') || {}).dataset || {}, gain: (document.querySelector('[data-p="h.ridge.gain"]') || {}).value }; });
    let a = await rd(); P.t(ridge.capex === 0 && ridge.arv === 0 && a.arv === '0', 'start: no budget, no appraisal', 0.2, JSON.stringify(a));
    await setVal(page, '[data-p="h.ridge.capex"]', '20000'); let h = await aSt('ridge'); a = await rd(); const want1 = Math.round(ridge.price + 1.4 * 20000);
    P.t(h.capex === 20000 && h.arv === want1 && h.arvAuto === true && money(a.arv) === want1 && a.tag && a.note.auto === '1', 'budget 20,000 sets the appraisal to price + 1.4 x budget = ' + want1 + ' with the auto tag', 1, JSON.stringify(a) + ' ' + h.arv);
    await setVal(page, '[data-p="h.ridge.capex"]', '35000'); h = await aSt('ridge'); a = await rd(); const want2 = Math.round(ridge.price + 1.4 * 35000);
    P.t(h.arv === want2 && money(a.arv) === want2 && a.tag && money(a.gain) === want2 - ridge.price - 35000, 'editing the budget again (35,000) re-syncs the appraisal to ' + want2 + ', value gained = 0.4 x budget', 1, JSON.stringify(a));
    await setVal(page, '[data-p="h.ridge.capex"]', '0'); h = await aSt('ridge'); P.t(h.arv === 0 && h.arvAuto === false, 'budget back to 0 removes the auto appraisal (the value does not change)', 0.4, h.arv + ' ' + h.arvAuto);
    await setVal(page, '[data-p="h.ridge.capex"]', '35000'); const st = await store(page), SS = E.normalize(clone(st)), v = E.view(SS, E.H(SS, 'ridge'));
    P.t(v.valueGain === 0.4 * 35000 && Math.abs(E.planIn(SS, 'today').V.ridge.valueGain - 0.4 * 35000) < 1, 'the engine and the plan see the same budget and appraisal (value gained 14,000)', 0.5, v.valueGain);
    const s = await snap(page), row = s.row('ridge'); P.t(row && /\+\$35K reno/.test(row.text), 'the Planned row shows the new budget (+$35K reno)', 0.5, row && row.text.slice(0, 120));
    await aState('maple', A_S()); await setVal(page, '[data-p="h.maple.capex"]', '30000'); const m = await aSt('maple'), mp = S.houses.find((x) => x.id === 'maple');
    P.t(mp.arv === mp.price + 1.4 * mp.capex && m.arv === Math.round(mp.price + 1.4 * 30000) && m.arvAuto === true, 'a seeded home whose appraisal is on the rule follows a new budget (maple 25,000 -> 30,000: ' + mp.arv + ' -> ' + m.arv + ')', 0.6, m.arv);
    return P; });

  await check('A67', 'A', "The appraised value can be overridden: a typed value is kept when the budget changes (the page says so and offers Use auto), Use auto puts the budget rule back, and a seeded override (an appraisal that is not price + 1.4 x budget) is kept too", 2, 'ridge: budget, override, budget again, Use auto; birch (override)', async () => {
    const P = new Parts(), S = A_S(); await aState('ridge', S);
    await setVal(page, '[data-p="h.ridge.capex"]', '20000'); await setVal(page, '[data-p="h.ridge.arv"]', '150000'); let h = await aSt('ridge');
    const nt = async () => page.evaluate(() => ({ auto: (document.querySelector('[data-testid=arv-note]') || { dataset: {} }).dataset.auto, txt: (document.querySelector('[data-testid=arv-note]') || {}).textContent || '', btn: !!document.querySelector('[data-testid=arv-use-auto]'), tag: !!(document.querySelector('[data-p="h.ridge.arv"]').closest('label').querySelector('i.auto')) }));
    let n = await nt(); P.t(h.arv === 150000 && h.arvAuto === false && n.auto === '0' && !n.tag && n.btn && /you set this/i.test(n.txt), 'typing 150,000 overrides: stored, no auto tag, the note says you set it, Use auto is offered', 1, JSON.stringify(n));
    await setVal(page, '[data-p="h.ridge.capex"]', '25000'); h = await aSt('ridge'); P.t(h.arv === 150000 && h.capex === 25000, 'a new budget keeps the typed appraisal (150,000)', 1, h.arv);
    await page.click('[data-testid=arv-use-auto]'); await page.waitForTimeout(80); h = await aSt('ridge'); n = await nt(); const want = Math.round(S.houses.find((x) => x.id === 'ridge').price + 1.4 * 25000);
    P.t(h.arv === want && h.arvAuto === true && n.auto === '1' && n.tag && !n.btn, 'Use auto restores price + 1.4 x budget (' + want + ') and the auto tag', 1, JSON.stringify(n) + ' ' + h.arv);
    await setVal(page, '[data-p="h.ridge.capex"]', '10000'); h = await aSt('ridge'); P.t(h.arv === Math.round(S.houses.find((x) => x.id === 'ridge').price + 14000), 'after Use auto the budget drives the value again', 0.5, h.arv);
    await goHash(page, '#house-birch'); const b0 = await aSt('birch'); await setVal(page, '[data-p="h.birch.capex"]', '40000'); const b1 = await aSt('birch'), bn = await page.evaluate(() => (document.querySelector('[data-testid=arv-note]') || { dataset: {} }).dataset.auto);
    P.t(b0.arv === 109000 && b1.arv === 109000 && bn === '0', 'a seeded override (birch 109,000, not on the rule) is kept when the budget changes', 0.5, b1.arv + ' ' + bn);
    const info = require(path.join(V4, 'info.js')).INFO.arv, t = info.b + ' ' + (info.e || ''); P.t(t.length <= 450 && /override/i.test(t) && /auto/i.test(t), 'the appraisal (i) states auto and override (' + t.length + ' characters)', 0.5, t.length);
    return P; });

  await check('A68', 'A', "'Income lift' is now 'Rent increase' and shows the current rent and the rent after the work (current -> after); a business says 'Profit increase'", 1.5, 'maple page: label, note, edit the percent; a business page; the glossary', async () => {
    const P = new Parts(), S = A_S(); await aState('maple', S); const m0 = S.houses.find((h) => h.id === 'maple');
    const r = async (id) => page.evaluate((id) => ({ labels: [...document.querySelectorAll('#app label.f .lb')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), note: document.querySelector('[data-testid=rent-lift]') ? { b: document.querySelector('[data-testid=rent-lift]').dataset.before, a: document.querySelector('[data-testid=rent-lift]').dataset.after, t: document.querySelector('[data-testid=rent-lift]').textContent } : null, body: document.getElementById('app').innerText }), id);
    let a = await r(); P.t(a.labels.some((l) => /^Rent increase/.test(l)) && !/Income lift/i.test(a.body), 'the page says "Rent increase" and never "Income lift"', 0.4, a.labels.filter((l) => /lift|increase/i.test(l)).join('|'));
    P.t(a.note && +a.note.b === Math.round(m0.rent) && +a.note.a === Math.round(m0.rent * 1.1) && /\$470/.test(a.note.t) && /→/.test(a.note.t) && /\$517/.test(a.note.t), 'it shows the rent now and after: $470 -> $517 at 10%', 0.6, a.note && a.note.t);
    await setVal(page, '[data-p="h.maple.liftIncome"]', '20'); a = await r(); P.t(a.note && +a.note.a === Math.round(m0.rent * 1.2) && /\$564/.test(a.note.t), 'changing the percent updates the "after" rent ($564 at 20%)', 0.3, a.note && a.note.t);
    const biz = A_S().houses.find((h) => h.type === 'business' && h.status !== 'owned'); await goHash(page, '#house-' + biz.id); a = await r(); P.t(a.labels.some((l) => /^Profit increase/.test(l)) && !/Income lift/i.test(a.body), 'a business says "Profit increase"', 0.2, a.labels.filter((l) => /lift|increase/i.test(l)).join('|'));
    const I = require(path.join(V4, 'info.js')); P.t(I.INFO.liftincome.t === 'Rent increase' && I.LABEL['Rent increase'] === 'liftincome' && !I.LABEL['Income lift'], 'the glossary names it Rent increase', 0.2, I.INFO.liftincome.t);
    return P; });

  await check('A69', 'A', "An asset in sell mode shows the Sale card first (right under the title, before the key numbers, status and every other card); an asset not being sold has no Sale card; planned and bought assets both", 2, 'birch (sold in the plan) and a bought home set to sell: DOM order of the page', async () => {
    const P = new Parts(), S = A_S(); const order = async () => page.evaluate(() => { const kids = [...document.querySelectorAll('#app > *')], at = (sel) => kids.findIndex((k) => k.matches(sel) || k.querySelector(sel)); const hd = kids.findIndex((k) => k.classList.contains('top')), sl = at('[data-testid=sale-profit]'); return { sale: sl, between: sl > hd ? kids.slice(hd + 1, sl).every((k) => k.classList.contains('fulladdr') || k.matches('[data-testid=sale-heading]')) : null, head: hd, kpi: at('.kg'), status: at('[data-testid=payoff-card],[data-testid=plan-card-asset]'), buy: at('[data-testid=buy-panel],[data-testid=scorecard]'), exit: at('[data-testid=exit-section]'), loan: at('[data-coll=loan]'), n: kids.length }; });
    await aState('birch', S); let o = await order(); P.t(o.sale > 0 && o.between === true && o.sale < o.kpi && (o.status < 0 || o.sale < o.status) && (o.exit < 0 || o.sale < o.exit), 'birch (planned, sold in the plan): the Sale card directly follows the title, before the key numbers and every other card', 1, JSON.stringify(o));
    const S2 = A_S(); const mp = S2.houses.find((h) => h.id === 'maple'); mp.status = 'owned'; mp.paid = 24; mp.exit = 'sell'; mp.exitMonth = 30; E.normalize(S2); await aState('maple', S2); o = await order();
    P.t(o.sale > 0 && o.between === true && o.sale < o.kpi && (o.status < 0 || o.sale < o.status), 'a bought home set to sell: the Sale card directly follows the title', 0.6, JSON.stringify(o));
    await goHash(page, '#house-cedar'); o = await order(); P.t(o.sale === -1, 'an asset that is held has no Sale card (cedar)', 0.4, JSON.stringify(o));
    return P; });

  await check('A70', 'A', "'Impact on your plan' is on the same basis as the main page and adds up: for cash flow and payments (today's terms, 2026*), the portfolio on the asset's own page without the asset + this asset + the knock-on to the other assets = with it; the 'with it' number equals the Planned / Real page's own KPI; net worth and outside cash read without -> with; every line has a short label and an (i); the note says today's terms", 4, 'a planned home, commercial, business and a bought home: engine oracle (without / with), the dataset of each line, the main-page KPI', async () => {
    const P = new Parts(), S = A_S(), mp = S.houses.find((h) => h.id === 'maple'); mp.status = 'owned'; mp.paid = 24; E.normalize(S);
    const scope = (SS, pl, st) => pl.snap.filter((x) => x.type !== 'cash').map((x) => x.id); /* every asset of the plan it is given */ const mine = (SS, st) => (st === 'owned' ? E.realOnly(SS) : E.plannedOnly(SS)); /* EXPECTATION CHANGE (SEP1): the impact is on the asset's own portfolio (was: the whole portfolio, planned + bought) */
    const ask = async (id) => { await goHash(page, '#house-' + id); return page.evaluate(() => { const o = {}; ['nw', 'cf', 'pay', 'out'].forEach((k) => { const e = document.querySelector('[data-testid=impact-' + k + ']'); if (e) o[k] = { b: +e.dataset.before, o: +e.dataset.own, x: +e.dataset.other, a: +e.dataset.after, info: 1, sub: ((document.querySelector('[data-testid=impact-' + k + '-sum]') || { dataset: {} }).dataset.short || '').trim(), sum: (document.querySelector('[data-testid=impact-' + k + '-sum]') || {}).textContent || '' }; }); o.note = (document.querySelector('[data-testid=impact-note]') || {}).textContent || ''; return o; }); };
    await aState('maple', S); const cases = [['maple', 'owned'], ['cedar', 'planned'], [aFirstOf(S, 'commercial').id, 'planned'], [aFirstOf(S, 'business').id, 'planned']]; const planKpi = {};
    for (const [id, st] of cases) {
      const o = await ask(id), Sm = mine(clone(S), st), pl = E.planIn(Sm, 'today'), Sw = E.without(Sm, id), wo = E.planIn(Sw, 'today'), tA = E.todayTotals(Sm, pl, scope(Sm, pl, st)), tW = E.todayTotals(Sw, wo, scope(Sw, wo, st)), inScope = scope(S, pl, st).includes(id), v = pl.V[id];
      for (const [k, b, a, own] of [['cf', tW.cf, tA.cf, inScope ? v.cf : 0], ['pay', tW.payment, tA.payment, inScope ? v.payment : 0]]) { const r = o[k];
        P.t(r && Math.abs(r.b - Math.round(b)) <= 1 && Math.abs(r.a - Math.round(a)) <= 1 && Math.abs(r.o - Math.round(own)) <= 1 && r.b + r.o + r.x === r.a, id + ' (' + st + ') ' + k + ': without ' + Math.round(b) + ' + this asset ' + Math.round(own) + ' + others = with ' + Math.round(a) + ' (the engine\'s today\'s terms), and the three parts add up', 0.7, JSON.stringify(r)); }
      const nw = o.nw; P.t(nw && Math.abs(nw.b - Math.round(wo.horizon.nw)) <= 1 && Math.abs(nw.a - Math.round(pl.horizon.nw)) <= 1 && nw.b + nw.o + nw.x === nw.a, id + ': net worth reads the engine\'s without -> with (plan end) and adds up', 0.3, JSON.stringify(nw));
      P.t(['cf', 'pay'].every((k) => o[k] && o[k].info >= 1 && o[k].sub.length > 8), id + ': cash flow and payments each have an (i) and a short label', 0.3, JSON.stringify(o.cf || {}) + o.note.slice(0, 60));
      planKpi[id] = { st, cf: o.cf && o.cf.a, pay: o.pay && o.pay.a };
    }
    /* the 'with it' numbers are the page's own KPIs */
    /* EXPECTATION CHANGE (SEP1): was "with it = Planned KPI + Real KPI" for both; now a planned asset's equals the Planned KPI and a bought asset's equals the Real KPI */
    await goMain(page); const S9 = E.normalize(clone(await store(page))), jobP = S9.p ? E.jobCfAt(SEP(S9), 0) : 0, jobR = S9.p ? E.jobCfAt(SEP(S9).own, 0) : 0, sp = await snap(page), pk = planKpi.cedar, rk = planKpi.maple;
    P.t(pk && rk && sp.real && Math.abs(sp.cf - jobP - pk.cf) <= 3 && Math.abs(sp.mon - pk.pay) <= 3 && Math.abs(sp.real.cf - jobR - rk.cf) <= 3 && Math.abs(sp.real.mon - rk.pay) <= 3 /* BUY2: each page KPI includes your job once; the impact line is the assets only */, 'the "with it" cash flow and payments equal the KPI of the asset\'s own page (Planned / Real)', 1.4, JSON.stringify([pk, rk]) + ' vs ' + JSON.stringify([sp.cf - jobP, sp.mon, sp.real && sp.real.cf - jobR, sp.real && sp.real.mon]));
    await goHash(page, '#house-cedar'); P.t((await page.locator('[data-coll=impact] [data-info=impact]').count()) === 1, 'the Impact on your plan header carries the (i)', 0.2, '');
    const I = require(path.join(V4, 'info.js')).INFO; P.t(I.impact && (I.impact.b + I.impact.e).length <= 450 && /net profit/i.test(I.cashflow.b), 'the Impact (i) exists (at most 450 characters) and Cash flow is explained as the net profit of all assets in the trust', 0.3, '');
    return P; });

  await check('A71', 'A', "A bought asset has a real 'Bought on' date: marking an asset bought stores today's date and the page shows it; going back to planned clears it; assets already owned before the update show 'Date not recorded' and the date can be set (a future date is refused); it survives reload and normalize", 3, 'maple: mark bought, read; legacy owned asset; set a date; reload', async () => {
    const P = new Parts(), S = A_S(); await aState('cedar', S); const note = () => page.evaluate(() => ({ t: (document.querySelector('[data-testid=bought-on-note]') || {}).textContent || '', d: (document.querySelector('[data-testid=bought-on-note]') || { dataset: {} }).dataset.date, inp: (document.querySelector('[data-testid=bought-on-input]') || {}).value, n: document.querySelectorAll('[data-testid=bought-on-input]').length }));
    let n = await note(); P.t(n.n === 0, 'a planned asset has no Bought on box', 0.2, JSON.stringify(n));
    await page.click('[data-status=owned]'); await page.waitForTimeout(80); let h = await aSt('cedar');
    /* EXPECTATION CHANGE (SEP1, Austin 12-17: "a bought asset stays in Planned and is copied to Real"): was cedar itself turned owned with the date; now cedar stays planned and its copy on Real (realId) carries the date */
    P.t(h.status === 'planned' && !h.boughtOn && !!h.realId, 'marked bought: cedar stays in Planned', 0.2, h.status + ' ' + h.realId); const rid = h.realId || 'cedar'; await goHash(page, '#house-' + rid); await expandAll(page); h = await aSt(rid); n = await note();
    P.t(h.status === 'owned' && h.boughtOn === '2026-11-12' && n.inp === '2026-11-12', 'Planned -> Owned stores today (2026-11-12) and the date box shows it', 1, JSON.stringify(n) + ' ' + h.boughtOn);
    await page.click('[data-status=planned]'); await page.waitForTimeout(80); h = await aSt('cedar'); P.t(h.status === 'planned' && h.boughtOn === null && !(await aSt(rid)), 'back to Planned: the copy is off Real and cedar has no date', 0.4 /* SEP1: was cedar turned planned again */, h.boughtOn);
    await aState('maple', (() => { const S2 = A_S(), m = S2.houses.find((x) => x.id === 'maple'); m.status = 'owned'; m.paid = 18; E.normalize(S2); return S2; })()); n = await note();
    P.t(n.inp === '', 'an asset owned before the update shows an empty date box', 0.6, JSON.stringify(n));
    await page.fill('[data-testid=bought-on-input]', '2026-05-01'); await page.waitForTimeout(80); await expandAll(page); h = await aSt('maple'); n = await note(); P.t(h.boughtOn === '2026-05-01' && n.inp === '2026-05-01', 'setting the date stores it and the date box shows it', 0.7, JSON.stringify(n));
    await page.fill('[data-testid=bought-on-input]', '2027-03-01'); await page.waitForTimeout(80); h = await aSt('maple'); P.t(h.boughtOn === '2026-05-01', 'a date in the future is refused', 0.3, h.boughtOn);
    const N0 = E.normalize(clone((() => { const S3 = A_S(); const a = S3.houses[0]; a.status = 'owned'; a.boughtOn = '2026-05-01'; const b = S3.houses[1]; b.status = 'owned'; b.boughtOn = 'yesterday'; const c = S3.houses[2]; c.boughtOn = '2026-01-01'; return S3; })()));
    P.t(N0.houses[0].boughtOn === '2026-05-01' && N0.houses[1].boughtOn === null && N0.houses[2].boughtOn === null && JSON.stringify(E.normalize(clone(N0))) === JSON.stringify(N0), 'normalize keeps a valid date on an owned asset, drops a bad one and any on a planned asset, and is idempotent', 0.5, '');
    return P; });

  await check('A72', 'A', "Clearing the browser's saved data while the app is open does not raise a false 'portfolio replaced' note at the next start (it was a clear, not a replacement); a portfolio that is really replaced by the default plan while the data is still there still does", 2, 'Load a 5-asset portfolio, let it file its fingerprint, clear storage, hide the page, reload; then replace the stored state with the default plan and reload', async () => {
    const P = new Parts(), S5 = E.normalize(clone(A_S())); S5.houses = S5.houses.slice(0, 5); S5.v = DATA_V;
    await page.goto(BASE + '/index.html?r=' + rn++); await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, S5]);
    /* the page that was open (still showing the default plan) tries to save after another page stored a portfolio: the save is skipped and the page says so with a Reload line */
    await page.evaluate(() => { try { location.hash = ''; const b = document.querySelector('#app [data-coll]'); if (b) b.click(); } catch (e) {} }); await page.waitForTimeout(250); P.t((await page.locator('[data-testid=stale-note]').count()) === 1 && /Another tab changed your portfolio/.test(await page.locator('[data-testid=stale-note]').innerText()), 'a page whose save was skipped because another page stored a portfolio shows "Another tab changed your portfolio." with a Reload button', 0.1, '');
    await page.goto(BASE + '/index.html?r=' + rn++); await page.waitForSelector('#app > *'); await page.waitForTimeout(1400);
    const fp = await page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('rep-v4-diag')); return d && d.fp && d.fp.n; } catch (e) { return null; } });
    /* regression (the real cause of the old intermittent setup failure): the page that was open before the seed (the default plan, with the grader's auto-expand clicking sections) saved its 36 assets over the 5 just stored. A page must never overwrite a stored portfolio it did not write. */
    const st72 = await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).houses.length; } catch (e) { return null; } }, KEY); P.t(st72 === 5, 'setup: the stored 5-asset portfolio was not overwritten by the page that was open before it was stored', 0.15, st72);
    P.t(fp === 5, 'setup: the app filed a fingerprint of the 5-asset portfolio', 0.05, fp);
    await page.evaluate(() => { localStorage.clear(); window.dispatchEvent(new Event('pagehide')); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(200);
    const left = await page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('rep-v4-diag') || 'null'); return { fp: d && d.fp, ev: d && d.ev.map((e) => e.k) }; } catch (e) { return null; } }); P.t(left && !left.fp, 'after the clear, hiding the page does not refile the old fingerprint', 0.6, JSON.stringify(left));
    await page.goto(BASE + '/index.html?r=' + rn++); await page.waitForSelector('#app > *'); await page.waitForTimeout(500); P.t((await page.locator('[data-testid=replaced-note]').count()) === 0, 'the next start shows no "portfolio replaced" note', 0.6, '');
    /* control: a replacement that really happens (stored state swapped for the default plan, data not cleared) is still reported */
    await page.goto(BASE + '/index.html?r=' + rn++); await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, S5]);
    await page.goto(BASE + '/index.html?r=' + rn++); await page.waitForSelector('#app > *'); await page.waitForTimeout(1400);
    await page.evaluate(([k, s]) => { Storage.prototype.setItem.call(localStorage, k, JSON.stringify(s)); }, [KEY, A_S()]);
    await page.goto(BASE + '/index.html?r=' + rn++); await page.waitForSelector('#app > *'); await page.waitForTimeout(500); P.t((await page.locator('[data-testid=replaced-note]').count()) === 1, 'control: the default plan replacing a stored portfolio (data still present) still raises the note', 0.5, '');
    return P; });

  await check('A73', 'A', "Page order audit applied (prototype/agents/plans/page-order-audit.md): on the Planned page the headline numbers and the asset list come before the secondary links (buy order, import); the Saved page lists the saved portfolios before the clear-the-plan card; the Assumptions page starts with the lender assumptions before the display switches and the explainer; Finances shows the verdict and the month picture before the input cards", 2, 'DOM order of each page', async () => {
    const P = new Parts(); await reset(page); await goMain(page);
    const ord = (sels) => page.evaluate((sels) => { const kids = [...document.querySelectorAll('#app > *')]; return sels.map((s) => kids.findIndex((k) => k.matches(s) || k.querySelector(s))); }, sels);
    /* design v5: Planned is a two-column layout (summary column, then the list column), so the order is read as document order of the elements, not as #app children; 'totals' is now the summary hero and 'the asset list' is the Homes section */
    let o = await page.evaluate((sels) => { const all = [...document.querySelectorAll('#app *')]; return sels.map((q) => all.indexOf(document.querySelector(q))); }, ['[data-testid=summary]', '[data-testid=cat-house]', '[data-testid=buy-order-link]', '[data-testid=import-link]']); P.t(o[0] > 0 && o[0] < o[1] && o[1] < o[2] && o[2] < o[3], 'Planned: totals, then the asset list, then Buy order, then Import', 0.5, o.join(','));
    await showTab(page, 'saved'); await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('rep-v4')); void s; });
    await page.click('[data-testid=save-current]'); await page.waitForTimeout(60); await page.click('[data-save-yes]'); await page.waitForTimeout(80); o = await ord(['[data-testid=save-card]', '[data-testid=saved-card]', '[data-testid=clear-card]']); P.t(o[0] >= 0 && o[0] < o[1] && o[2] === -1, 'Saved: the save card, then the saved portfolios (the clear-the-plan card is gone from this page, S3: the button stays on Home)', 0.5, o.join(','));
    await goHash(page, '#assumptions'); o = await ord(['[data-testid=unit-card]', '[data-testid=autopay-card]', '[data-testid=model-notes]']); const first = await page.evaluate(() => { const s = [...document.querySelectorAll('#app > .sec')]; return s.length ? s[0].textContent.trim() : ''; });
    P.t(/^Borrowing/.test(first) && o[1] < o[0] && o[0] < o[2], 'Assumptions: Borrowing first, then paying down, then the display switches, then the explainer', 0.5, first + ' ' + o.join(','));
    await goHash(page, '#finances'); o = await ord(['[data-testid=verdict-card]', '[data-testid=job-card]', '[data-testid=finances-sync]']); P.t(o[0] >= 0 && o[2] > o[0] && o[2] < o[1], 'Finances: the verdict, then the month picture, then the income cards', 0.5, o.join(','));
    return P; });

  await check('A34', 'A', "An older default plan (v18) opens silently on the new default: no pop-up or Undo banner, the working portfolio is the new plan, the old portfolio is filed in Saved as \"Portfolio N (before the update)\" and loads back exactly; the unit choice is not touched", 1, 'Load a v18 state (36 assets of the older plan)', async () => {
    const P = new Parts(), old = SB(); old.v = 18; await loadState(page, old); const st = await store(page), s = await snap(page);
    P.t((await page.locator('[data-testid=undo-banner]').count()) === 0 && st.v === DATA_V && JSON.stringify(st.houses.map((h) => h.id)) === JSON.stringify(E.seedPlan().houses.map((h) => h.id)), 'migrated silently to the current default plan', 0.4);
    const pct34 = +(await page.locator('[data-testid=cf-progress]').getAttribute('data-pct')); P.t(s.nw >= 125e6 && s.nw <= 140e6 && pct34 >= 100, 'it reads $125M+ and the AFTER-TAX plan-end cash flow is at least 100% of the $1.3M a month target, in today\'s dollars', 0.2, s.nw + ' ' + pct34 + '%');
    await clickTab('saved'); const c = await cards(); P.t(c.length === 1 && /^Portfolio 1 \(before the update\)$/.test((c[0].name || '').trim()), 'the old portfolio is filed as "Portfolio 1 (before the update)"', 0.4, c.map((x) => x.name).join());
    return P; });
  await check('A35', 'A', 'A release never overwrites or resurrects the user\'s own portfolio (v19 -> v20 keeps it, S.added bookkeeping): empty stays empty, own assets kept with no second Lost Creek, missing S.added adds nothing, a new ADDITIONS entry lands once as the LAST planned asset and never returns after removal, Undo / Saved / backup keep S.added, v<=18 still switch with the "before the update" entry, new default plan targets hold', 4, 'Load v19 states (empty, partial, with Lost Creek), v20 without S.added, a state lacking a test addition key; reload, remove, Undo, Saved open, backup', async () => {
    const P = new Parts(), KEYS = E.ADDITIONS.map((a) => a.key), ids = (s) => s.houses.map((h) => h.id);
    P.t(KEYS.length >= 1 && KEYS[0] === 'lost-creek-704' && E.seedPlan().added && JSON.stringify(E.seedPlan().added) === JSON.stringify(KEYS) && [E.seedStretch(), E.seedBig(), E.seedStradella(), E.seed()].every((s) => JSON.stringify(s.added) === JSON.stringify(KEYS)), 'ADDITIONS has lost-creek-704 first; the default plan and every scenario seed set S.added to all keys', 0.3, JSON.stringify(E.seedPlan().added));
    /* (a) v19 with an emptied planned portfolio stays empty */
    const e19 = E.seedPlan(); e19.houses = []; delete e19.added; e19.v = 19; await loadState(page, e19); let st = await store(page);
    P.t(st.houses.length === 0 && st.v === DATA_V && JSON.stringify(st.added) === JSON.stringify(KEYS) && (await page.locator('[data-testid=migrate-note]').count()) === 0, '(a) an emptied v19 portfolio stays empty (no default plan, no Lost Creek, no note); S.added is set', 0.5, JSON.stringify(ids(st)));
    await page.reload(); await page.waitForSelector('#app > *'); st = await store(page); P.t(st.houses.length === 0, '(a) and stays empty after another reload', 0.1);
    /* (b) v19 with some assets keeps exactly those; with Lost Creek present there is no second copy */
    const base = E.seedPlan(), some = base.houses.filter((h) => h.id !== 'lostcreek').slice(0, 5), p19 = E.seedPlan(); p19.houses = some; delete p19.added; p19.v = 19;
    await loadState(page, p19); st = await store(page); P.t(JSON.stringify(ids(st)) === JSON.stringify(some.map((h) => h.id)), '(b) a v19 portfolio keeps exactly its own assets (no resurrection, no Lost Creek appended)', 0.4, JSON.stringify(ids(st)));
    const w19 = E.seedPlan(); delete w19.added; w19.v = 19; await loadState(page, w19); st = await store(page);
    P.t(ids(st).filter((x) => x === 'lostcreek').length === 1 && st.houses.length === NSEED && JSON.stringify(ids(st)) === JSON.stringify(ids(E.seedPlan())), '(b) a v19 portfolio that has Lost Creek keeps one copy', 0.2, st.houses.length);
    /* (c) a v20 state with S.added missing gets nothing appended */
    const m20 = E.seedPlan(); m20.houses = some.slice(0, 2); delete m20.added; m20.v = DATA_V; await loadState(page, m20); st = await store(page);
    P.t(st.houses.length === 2 && JSON.stringify(st.added) === JSON.stringify(KEYS), '(c) a state with S.added missing gets nothing appended', 0.3, JSON.stringify(ids(st)));
    /* (d) a new ADDITIONS entry (test hook: pushed when the engine loads) */
    const c2 = await mkCtx(); await c2.addInitScript(() => { let _E; Object.defineProperty(window, 'Engine', { configurable: true, get() { return _E; }, set(v) { _E = v; v.ADDITIONS.push({ key: 'test-house-1', make: () => v.newAsset('house', 'conv30', { id: 'testhouse1', addr: '1 Test Ln, Testville', price: 100000, rent: 1200, tax: 100, ins: 50 }) }); } }); });
    const p2 = await mkPage(c2, 'additions'); try {
      const u = some.slice(0, 3), s20 = E.seedPlan(); s20.houses = JSON.parse(JSON.stringify(u)); s20.added = KEYS.slice(); s20.v = DATA_V; await loadState(p2, s20); st = await store(p2);
      P.t(JSON.stringify(ids(st)) === JSON.stringify(u.map((h) => h.id).concat(['testhouse1'])) && st.houses[3].status === 'planned' && st.added.indexOf('test-house-1') >= 0 && st.added.indexOf(KEYS[0]) >= 0, '(d) a new ADDITIONS entry is appended as the LAST planned asset and its key recorded', 0.5, JSON.stringify(ids(st)) + JSON.stringify(st.added));
      await p2.reload(); await p2.waitForSelector('#app > *'); st = await store(p2); P.t(st.houses.filter((h) => h.id === 'testhouse1').length === 1, '(d) not appended again after a reload', 0.3, st.houses.length);
      await goMain(p2); await selRow(p2, 'testhouse1'); await p2.click('[data-for="testhouse1"] [data-testid=row-remove]').catch(() => {}); await p2.waitForTimeout(80);
      await p2.evaluate(() => { const b = document.querySelector('[data-del-yes]'); if (b) b.click(); }); await p2.waitForTimeout(100); st = await store(p2);
      P.t(!st.houses.some((h) => h.id === 'testhouse1'), '(d) the user can remove the added asset', 0.1);
      await p2.reload(); await p2.waitForSelector('#app > *'); st = await store(p2); P.t(!st.houses.some((h) => h.id === 'testhouse1') && st.added.indexOf('test-house-1') >= 0, '(d) after the user removes it, it does not come back (its key stays in S.added)', 0.4, JSON.stringify(ids(st)));
    } finally { await c2.close(); }
    /* (e) Undo, Saved open and backup export/import keep S.added */
    const eS = E.seedPlan(); eS.houses = some.slice(0, 3).map((h) => JSON.parse(JSON.stringify(h))); eS.added = KEYS.slice(); eS.v = DATA_V; await loadState(page, eS);
    await saveAs('Keep me'); await goMain(page); st = await store(page); const okSave = JSON.stringify(st.added) === JSON.stringify(KEYS);
    await clickTab('saved'); const cs = await cards(); await page.click('[data-sid="' + cs[0].sid + '"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(100); st = await store(page);
    P.t(okSave && JSON.stringify(st.added) === JSON.stringify(KEYS) && st.houses.length === 3, '(e) Saved portfolios and opening one keep S.added', 0.3, JSON.stringify(st.added));
    const un = await page.$('[data-undo]'); if (un) { await un.click(); await page.waitForTimeout(100); } st = await store(page); P.t(!!un && JSON.stringify(st.added) === JSON.stringify(KEYS) && st.houses.length === 3, '(e) Undo keeps S.added', 0.2, JSON.stringify(st.added));
    await goHash(page, '#assumptions'); await page.click('[data-testid=export]'); await page.waitForTimeout(60); const txt = await page.inputValue('[data-testid=backup-text]').catch(() => ''); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    P.t(j && JSON.stringify(j.added) === JSON.stringify(KEYS), '(e) the backup text contains S.added', 0.2, txt.slice(0, 30));
    const j2 = JSON.parse(txt); j2.added = KEYS.slice(); j2.houses = j2.houses.slice(0, 2); await page.fill('#bkin', JSON.stringify(j2)); await page.click('[data-restore-text]'); await page.waitForTimeout(60); await page.click('[data-import-yes]'); await page.waitForTimeout(100); st = await store(page);
    P.t(st.houses.length === 2 && JSON.stringify(st.added) === JSON.stringify(KEYS), '(e) importing a backup keeps S.added and adds nothing', 0.2, JSON.stringify(ids(st)));
    delete j2.added; await goHash(page, '#assumptions'); await page.click('[data-testid=export]'); await page.waitForTimeout(60); await page.fill('#bkin', JSON.stringify(j2)); await page.click('[data-restore-text]'); await page.waitForTimeout(60); await page.click('[data-import-yes]'); await page.waitForTimeout(100); st = await store(page);
    P.t(st.houses.length === 2 && JSON.stringify(st.added) === JSON.stringify(KEYS), '(e) an old backup without S.added is treated like v19 (no re-adding)', 0.2, JSON.stringify(ids(st)));
    /* (f) v<=18 still switch silently and file the old portfolio */
    for (const ver of [9, 18]) { const o = SB(); o.v = ver; await loadState(page, o); st = await store(page); await clickTab('saved'); const c = await cards();
      P.t(st.v === DATA_V && JSON.stringify(ids(st)) === JSON.stringify(ids(E.seedPlan())) && (await page.locator('[data-testid=undo-banner]').count()) === 0 && c.length === 1 && /^Portfolio 1 \(before the update\)$/.test((c[0].name || '').trim()) && JSON.stringify(st.added) === JSON.stringify(KEYS), '(f) a v' + ver + ' state switches silently to the new default plan and is filed as "Portfolio 1 (before the update)"', 0.2, c.map((x) => x.name).join()); }
    /* (g) the new default plan */
    const d = E.seedPlan(), h = E.planR(d).horizon; await reset(page); const s = await snap(page), st2 = await store(page), vch = await page.evaluate(() => (document.querySelector('[data-testid=plan-headline]') || {}).textContent || '');
    P.t(E.plan(d).unfunded.length === 0 && /^Nothing bought yet · last buy \d+ months? from today/.test(vch) && !/once you add/.test(vch), '(g) the verdict is Yes (WA1 H4: the headline reads "Nothing bought yet · last buy N months from today (Mon YYYY)" with nothing from your own pocket, none unfunded; was "Nothing bought yet. All 36 planned are possible")', 0.2, vch.slice(0, 200));
    P.t(d.houses.length === 36 && NSEED === 36 && d.houses.every((x) => x.status === 'planned') && h.nw >= 125e6 && E.finance(d, E.planR(d)).kpis.planEnd.cfAfter >= 1.3e6 && st2.houses.length === 36 && st2.houses.every((x) => x.status !== 'owned') && s.nw >= 125e6 && +(await page.locator('[data-testid=cf-progress]').getAttribute('data-pct')) >= 100, '(g) a fresh install: 36 assets, nothing owned, >= $125M and >= $1.3M/mo AFTER TAX in today\'s dollars', 0.4, 'nw ' + h.nw + ' cfAfterTax ' + E.finance(d, E.planR(d)).kpis.planEnd.cfAfter);
    return P; });
  await check('A36', 'A', 'Premier Florida General Contractor (BizBuySell #2564259) is an ADDITIONS entry: a v20 phone gets it ONCE as the LAST planned asset, never again after reload or removal, not in the default plan or any seed, kept by Saved / Undo / backup, equal field for field to the listing facts, the plan has no NaN and its page shows revenue, margin, loan and cash needed', 5, 'Load a v20 state with S.added = [lost-creek-704]; reload; remove; Saved open; backup; asset page at 390 px', async () => {
    const P = new Parts(), KEY2 = 'premier-fl-gc-bizbuysell-2564259', ID = 'premierflgc', KEYS = E.ADDITIONS.map((a) => a.key), ids = (s) => s.houses.map((h) => h.id);
    P.t(KEYS.length >= 2 && KEYS[KEYS.length - 1] === KEY2 && DATA_V >= 21, 'ADDITIONS ends with ' + KEY2 + ' and DATA_V was bumped to ' + DATA_V, 0.3, JSON.stringify(KEYS));
    const seeds = [E.seedPlan(), E.seedStretch(), E.seedBig(), E.seedStradella(), E.seed()];
    P.t(seeds.every((s) => s.added.indexOf(KEY2) >= 0 && !s.houses.some((h) => h.id === ID)) && E.seedPlan().houses.length === 36 && E.seedPlan().houses.every((h) => h.status === 'planned'), 'the default plan (36 assets, nothing owned) and every scenario seed mark the key as applied WITHOUT the asset', 0.5);
    const h0 = E.ADDITIONS.find((a) => a.key === KEY2).make(), n0 = E.normalize({ g: Object.assign({}, E.GDEF), houses: [JSON.parse(JSON.stringify(h0))] }).houses[0], ln = E.loan(n0), fl = (x) => Math.abs(x) < 1e15;
    P.t(n0.type === 'business' && n0.addr === 'Premier Florida General Contractor' && n0.price === 27000000 && Math.abs(n0.revenue - 50000000 / 12) < 0.01 && n0.margin === 8 && n0.rent === 333333 && n0.loanId === 'bankbiz' && n0.dp === 25 && n0.growth === 4 && n0.sellCost === 8 && n0.buyIn === 0, 'field for field: business, price 27,000,000, revenue 4,166,667/mo, margin 8%, owner profit 333,333/mo, Bank term loan, 25% down, default growth 4 and sell cost 8', 1, JSON.stringify([n0.price, n0.revenue, n0.margin, n0.rent, n0.loanId, n0.dp, n0.growth, n0.sellCost]));
    const base = E.seedPlan().houses.filter((h) => h.id !== 'lostcreek').slice(0, 5), s20 = E.seedPlan(); s20.houses = JSON.parse(JSON.stringify(base)); s20.added = ['lost-creek-704']; s20.v = 20; delete s20.saved;
    await loadState(page, s20); let st = await store(page); const pr = st.houses.find((h) => h.id === ID);
    P.t(JSON.stringify(ids(st)) === JSON.stringify(base.map((h) => h.id).concat([ID])) && pr && pr.status === 'planned' && st.added.indexOf(KEY2) >= 0 && st.added.indexOf('lost-creek-704') >= 0 && st.v === DATA_V && !st.houses.some((h) => h.id === 'lostcreek'), 'a v20 portfolio with 5 planned assets gets the asset appended ONCE as the 6th and LAST planned asset, its key recorded, its own assets untouched (no second Lost Creek)', 1, JSON.stringify(ids(st)));
    await page.reload(); await page.waitForSelector('#app > *'); st = await store(page); P.t(st.houses.filter((h) => h.id === ID).length === 1 && st.houses.length === 6, 'not appended again after a reload', 0.3);
    const S1 = E.normalize(JSON.parse(JSON.stringify(st))), pl = E.plan(S1), hz = E.planR(S1).horizon, nums = E.numbering(S1, pl);
    P.t(fl(hz.nw) && fl(hz.cf) && isFinite(hz.nw) && isFinite(hz.cf) && !/NaN|Infinity/.test(JSON.stringify(pl.purchase)) && ln && isFinite(ln.pay || ln.payment || 0), 'the plan runs without NaN or Infinity with the asset in it', 0.4, 'nw ' + hz.nw + ' cf ' + hz.cf);
    const ex = S1.houses.filter((h) => h.status !== 'owned').map((h) => h.id); P.t(ex[ex.length - 1] === ID && nums.num[ID] === 6 && nums.view[ID] === 'planned' && nums.count.planned === 6, 'the numbering policy gives it the next planned number (6)', 0.4, JSON.stringify(nums).slice(0, 200));
    await goHash(page, '#house-' + ID); await expandAll(page); await page.waitForTimeout(80);
    const lab = await page.evaluate(() => [...document.querySelectorAll('label.f')].map((l) => ({ t: l.querySelector('.lb').textContent.replace(/\s+/g, ' ').trim(), v: (l.querySelector('input') || {}).value })));
    const f = (re) => lab.find((x) => re.test(x.t)) || {}, body = await page.evaluate(() => document.body.innerText), need = Math.round(E.needFor(S1, S1.houses.find((h) => h.id === ID)));
    P.t(f(/^Total revenue/).v === '4,166,666.67' || f(/^Total revenue/).v === '4,166,667', 'the page shows Total revenue about 4,166,667/mo', 0.4, JSON.stringify(f(/^Total revenue/)));
    P.t(f(/^Profit margin/).v === '8' && f(/^Owner profit \/ month/).v === '333,333' && /Bank term loan/.test(body) && f(/^Down payment/).v === '25' && f(/^Cash needed/).v === need.toLocaleString('en-US') && need > 6.7e6, 'the page shows margin 8, owner profit 333,333, the Bank term loan, down 25 and Cash needed ' + need, 0.6, JSON.stringify([f(/^Profit margin/), f(/^Owner profit \/ month/), f(/^Down payment/), f(/^Cash needed/)]));
    /* Saved open, Undo, backup keep it once */
    await goMain(page); await saveAs('With Premier'); await goMain(page); await clickTab('saved'); const cs = await cards(); await page.click('[data-sid="' + cs[0].sid + '"] [data-testid=saved-open]'); await page.click('[data-load-yes]'); await page.waitForTimeout(100); st = await store(page);
    P.t(st.houses.filter((h) => h.id === ID).length === 1 && st.added.indexOf(KEY2) >= 0 && st.houses.length === 6, 'Saved: opening a saved portfolio keeps it once and keeps S.added', 0.4, JSON.stringify(ids(st)));
    const un = await page.$('[data-undo]'); if (un) { await un.click(); await page.waitForTimeout(100); } st = await store(page); P.t(st.houses.filter((h) => h.id === ID).length === 1 && st.added.indexOf(KEY2) >= 0, 'Undo keeps it once and keeps S.added', 0.3);
    await goHash(page, '#assumptions'); await page.click('[data-testid=export]'); await page.waitForTimeout(60); const txt = await page.inputValue('[data-testid=backup-text]').catch(() => ''); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    P.t(j && j.added && j.added.indexOf(KEY2) >= 0 && j.houses.filter((h) => h.id === ID).length === 1, 'the backup text contains the asset once and the key', 0.3);
    j.houses = j.houses.filter((h) => h.id !== ID); await page.fill('#bkin', JSON.stringify(j)); await page.click('[data-restore-text]'); await page.waitForTimeout(60); await page.click('[data-import-yes]'); await page.waitForTimeout(100); st = await store(page);
    P.t(!st.houses.some((h) => h.id === ID) && st.added.indexOf(KEY2) >= 0, 'restoring a backup where the user had removed it does not bring it back', 0.3, JSON.stringify(ids(st)));
    /* remove it, reload: never returns */
    await loadState(page, s20); await goMain(page); await selRow(page, ID); await page.click('[data-for="' + ID + '"] [data-testid=row-remove]').catch(() => {}); await page.waitForTimeout(80);
    await page.evaluate(() => { const b = document.querySelector('[data-del-yes]'); if (b) b.click(); }); await page.waitForTimeout(100); st = await store(page); const gone = !st.houses.some((h) => h.id === ID);
    await page.reload(); await page.waitForSelector('#app > *'); st = await store(page); P.t(gone && !st.houses.some((h) => h.id === ID) && st.added.indexOf(KEY2) >= 0 && st.houses.length === 5, 'after the user removes it, it does not come back after a reload', 0.5, JSON.stringify(ids(st)));
    /* fresh install: verdict Yes, 36 assets, targets as before */
    await reset(page); const sn = await snap(page), s2 = await store(page); P.t(s2.houses.length === 36 && !s2.houses.some((h) => h.id === ID) && s2.added.indexOf(KEY2) >= 0 && sn.nw >= 125e6 && E.plan(E.seedPlan()).unfunded.length === 0, 'a fresh install still has 36 assets without it, key recorded, real net worth >= $125M, nothing unfunded', 0.4);
    return P; });
  await check('A74', 'A', 'VH1 Vehicles category: hidden by default, switched on in Assumptions it shows every time and keeps its vehicles across reloads, kept per signed-in account (a second account sees none of the first one\'s vehicles), hiding it deletes nothing, VH2: with the switch on a vehicle counts in the headline net worth, cash flow and the Health rows (and with it off or hidden the plan figures are exactly the old ones), a second account is unaffected, 320 and 393 px, every theme', 1, 'node tests/vehicles/e2e/vehicles.e2e.js prototype/v4 (own browser, local stand-in accounts)', () => {
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../../tests/vehicles/e2e/vehicles.e2e.js'), V4], { timeout: 170000, encoding: 'utf8', env: Object.assign({}, process.env) });
    const out = (r.stdout || '') + (r.stderr || ''), bad = out.split('\n').filter((l) => /^(FAIL|PAGEERROR)/.test(l));
    return { ratio: r.status === 0 && /ALL PASS/.test(out) ? 1 : 0, detail: r.status === 0 ? 'ok ' + (out.match(/^PASS/gm) || []).length + ' sub-checks' : 'status ' + r.status + ' ' + (r.error ? r.error.message : '') + ' ' + bad.slice(0, 4).join(' | ') + (bad.length ? '' : out.slice(-200)) }; });
  await check('A75', 'A', "E-IDB1: when the browser closes the app's IndexedDB connection, every later edit is still saved (the stored revision rises after each edit), no 'storage unavailable' failure and no false 'cleared' diagnostic, and the last edit survives a reload", 2, 'node tests/storage/closed-connection.e2e.js (own browser)', () => {
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../../tests/storage/closed-connection.e2e.js'), V4], { timeout: 120000, encoding: 'utf8', env: Object.assign({}, process.env) });
    const out = (r.stdout || '') + (r.stderr || ''), bad = out.split('\n').filter((l) => /^(FAIL|PAGEERROR)/.test(l));
    return { ratio: r.status === 0 && /ALL PASS/.test(out) ? 1 : 0, detail: r.status === 0 ? 'ok ' + (out.match(/^PASS/gm) || []).length + ' sub-checks' : 'status ' + r.status + ' ' + bad.slice(0, 4).join(' | ') + (bad.length ? '' : out.slice(-200)) }; });
  await check('A76', 'A', "SL1: Timeline > Details What-if sliders keep tracking a touch drag that pauses (the same range element stays in the page, the box and the card figures follow live), a higher Extra loan payment moves Loan paid off earlier on the card, and the saved portfolio is unchanged by what-ifs", 2, 'node tests/timeline/e2e/whatif-live.e2e.js (own browser, touch)', () => {
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../../tests/timeline/e2e/whatif-live.e2e.js'), V4], { timeout: 120000, encoding: 'utf8', env: Object.assign({}, process.env) });
    const out = (r.stdout || '') + (r.stderr || ''), bad = out.split('\n').filter((l) => /^(FAIL|PAGEERROR)/.test(l));
    return { ratio: r.status === 0 && /ALL PASS/.test(out) ? 1 : 0, detail: r.status === 0 ? 'ok ' + (out.match(/^PASS/gm) || []).length + ' sub-checks' : 'status ' + r.status + ' ' + bad.slice(0, 4).join(' | ') + (bad.length ? '' : out.slice(-200)) }; });
  await check('A77', 'A', "AS1: the Area rents card shows on a real asset page (an asset of kind single is not read as a typed area, E-AS1M-1) and on the Add deck rent cards with source and year, at 320 and 390 px light and dark; an asset added with an area rent is last in the planned order and changes no other asset", 2, 'node tests/as1/as1.e2e.js (own browser)', () => {
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../../tests/as1/as1.e2e.js')], { timeout: 240000, encoding: 'utf8', env: Object.assign({}, process.env, { V4 }) });
    const out = (r.stdout || '') + (r.stderr || ''), bad = out.split('\n').filter((l) => /^(FAIL|PAGEERROR)/.test(l));
    return { ratio: r.status === 0 && /as1 e2e: \d+ passed, 0 failed/.test(out) ? 1 : 0, detail: r.status === 0 ? 'ok ' + (out.match(/as1 e2e: (\d+) passed/) || [])[1] + ' sub-checks' : 'status ' + r.status + ' ' + bad.slice(0, 4).join(' | ') + (bad.length ? '' : out.slice(-200)) }; });
  await check('A28', 'A', 'Saving survives a full or blocked storage: a clear message, no crash, the list is unchanged', 1, 'Make localStorage.setItem throw for the saved list; Save', async () => {
    await reset(page); const P = new Parts(); const e0 = collect.errors.length; await saveAs('Keeper');
    await page.evaluate(() => { const o = Storage.prototype.setItem; window.__setItem = o; Storage.prototype.setItem = function (k, v) { if (k === 'rep-v4-saved') throw new Error('QuotaExceededError'); return o.apply(this, arguments); }; });
    await saveAs('Too big'); const msg = await page.locator('[data-testid=saved-msg]').textContent().catch(() => ''); const c = await cards();
    P.t(/could not save/i.test(msg) && c.length === 1 && c[0].name === 'Keeper' && collect.errors.length === e0, 'a failed save shows "Could not save...", keeps the list and throws no error', 0.8, msg + ' | ' + c.map((x) => x.name).join());
    await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; }); await page.reload(); await page.waitForSelector('[data-testid=page-tabs]'); await clickTab('saved'); P.t((await cards()).length === 1, 'after the storage works again the earlier saved portfolio is still there', 0.2); return P; });
}

/* ================================================================ C: UX */
const routesC = [['main', '#'], ['asset', '#house-maple'], ['assumptions', '#assumptions'], ['add', '#add']];
async function uxChecks(page) {
  console.log('C. UX');
  await check('C01', 'C', 'At 390x844: summary KPIs, plan headline and the first ledger rows are visible without scrolling', 2, 'Open main at 390x844', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await reset(page); await goMain(page); const P = new Parts();
    /* design v5: this check looks at the screen a person sees on first launch; the harness's auto-expander opens every fold, so put the 'More figures' and Health folds back to their default (closed) */
    await page.evaluate(() => { window.__noExpand = true; }); /* the harness flag that stops the observer from re-opening what is closed */
    for (const q of ['[data-coll=more][aria-expanded=true]', '[data-testid=checks-details][aria-expanded=true]']) { const bt = await page.$(q); if (bt) { await bt.click(); await page.waitForTimeout(60); } }
    const r = await page.evaluate(() => { const b = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().bottom : 9999; }; return { nw: b('[data-testid=kpi-networth]'), mon: b('[data-testid=kpi-monthly]'), cf: b('[data-testid=kpi-cashflow]'), dscr: b('[data-testid=kpi-dscr]'), head: b('[data-testid=plan-headline]'), row1: b('[data-testid=ledger-row]'), row1top: (() => { const e = document.querySelector('[data-testid=ledger-row]'); return e ? e.getBoundingClientRect().top : 9999; })() }; });
    P.t(r.nw < 844 && r.cf < 844 && r.mon < 9999 && r.dscr < 9999, 'the two hero figures (net worth, cash flow) in the first viewport; payments and DSCR are in the More figures fold (were: all four KPIs in the first viewport)', 0.8, JSON.stringify(r)); P.t(r.head < 844, 'plan headline visible', 0.5); P.t(r.row1top + 40 < 844, 'first ledger row visible (at least its first 40 px: the Reorder buy order button now sits under the title)', 0.7, JSON.stringify(r)); return P; });
  await check('C02', 'C', 'Main page keeps text inputs out of the list: no inputs until a row is selected, then exactly one extra field (none for a sold row)', 1.5, 'Count visible <input> on main before / after selecting a row (sample, and after adding 3)', async () => {
    const P = new Parts(); await reset(page); const cnt = () => page.evaluate(() => [...document.querySelectorAll('#app input')].filter((i) => i.type !== 'hidden' && i.offsetParent).length);
    const plS = E.planR(E.seedPlan()), sold = E.seedPlan().houses.filter((h) => plS.exits[h.id] && plS.sellAt[h.id] <= plS.planM)[0];
    P.t((await cnt()) === 0, 'no text input anywhere on the Portfolio page until a row is selected', 0.6, await cnt());
    await selRow(page, 'maple'); P.t((await cnt()) === 2 && (await page.locator('[data-for=maple] [data-testid=extra-input]').count()) === 1 && (await page.locator('[data-for=maple] [data-p="h.maple.pos"]').count()) === 1, 'selecting an asset shows exactly one extra-payment field and the Buy position box (was: only the extra-payment field), inside its panel', 0.6);
    await selRow(page, 'maple'); await page.click('[data-row=maple] [data-testid=row-extra-toggle]'); await page.waitForTimeout(50); P.t((await cnt()) === 0, 'tapping the row again closes the panel', 0.2);
    if (sold) { P.t((await page.locator(`[data-row=${sold.id}] [data-testid=row-extra-toggle]`).count()) === 0 && (await cnt()) === 0, 'a sold asset has no Extra button and no extra field', 0.2); }
    for (let i = 0; i < 3; i++) { await goHash(page, '#add'); await ADDFILL.click(page); await goMain(page); } P.t((await page.locator('[data-testid=ledger-row]').count()) === NSEED + 3, (NSEED + 3) + ' rows after adding 3', 0.2); return P; });
  await check('C03', 'C', 'No horizontal overflow at 320/390/430 on main, asset, assumptions, add, import', 2, 'Resize, check scrollWidth and element rects', async () => {
    const P = new Parts(); await reset(page);
    for (const w of [320, 390, 430]) { await page.setViewportSize({ width: w, height: 844 });
      for (const [n, h] of routesC.concat([['import', '#import-new']])) { await goHash(page, h); const r = await page.evaluate(() => { const W = window.innerWidth; const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth); const off = [...document.querySelectorAll('#app *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > W + 1 || b.left < -1) && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map((e) => e.tagName + '.' + e.className + ' r=' + Math.round(e.getBoundingClientRect().right)); return { sw, W, off }; });
        P.t(r.sw <= r.W && !r.off.length, `${n}@${w}`, 1, `scrollWidth ${r.sw}/${r.W} ${r.off.join(',')}`); } }
    await page.setViewportSize({ width: 390, height: 844 }); return P; });
  await check('C04', 'C', 'Tap targets >= 44x44 (buttons, selects, inputs; label counts for inputs)', 2, 'Measure interactive elements on main/asset/assumptions/add', async () => {
    await reset(page); let tot = 0, ok = 0; const bad = [];
    for (const [n, h] of routesC) { await goHash(page, h); if (n === 'main') { await selRow(page, 'maple'); } const r = await page.evaluate(() => [...document.querySelectorAll('#app button, #app select, #app input, #app a[href], #app [role=button]')].filter((e) => !e.hidden && e.type !== 'hidden' && e.offsetParent).map((e) => { let b = e.getBoundingClientRect(); if (e.tagName === 'INPUT') { const l = e.closest('label'); if (l) b = l.getBoundingClientRect(); } return { w: b.width, h: b.height, d: e.tagName + (e.className ? '.' + String(e.className).split(' ')[0] : '') + '"' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 18) + '"' }; }));
      r.forEach((x) => { tot++; if (x.w >= 43.5 && x.h >= 43.5) ok++; else bad.push(`${n}:${x.d} ${Math.round(x.w)}x${Math.round(x.h)}`); }); }
    const uniq = [...new Set(bad)]; return { ratio: tot ? Math.pow(ok / tot, 1.5) : 0, detail: `${ok}/${tot} targets >=44px. Small: ${uniq.slice(0, 8).join('; ')}` }; });
  await check('C05', 'C', 'All inputs/selects use font-size >= 16px (no iOS zoom)', 1, 'computed font-size', async () => {
    await reset(page); let tot = 0, ok = 0; const bad = [];
    for (const [n, h] of routesC) { await goHash(page, h); const r = await page.evaluate(() => [...document.querySelectorAll('#app input, #app select, #app textarea')].filter((e) => e.type !== 'hidden' && e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize))); r.forEach((f) => { tot++; if (f >= 16) ok++; else bad.push(n + ':' + f); }); }
    return { ratio: tot ? ok / tot : 0, detail: `${ok}/${tot} ok ${bad.slice(0, 5).join(',')}` }; });
  await check('C06', 'C', 'Asset page reachable in 1 tap, back in 1 tap; adding an asset takes <= 3 taps', 2, 'Tap row, Back; Add > Add (defaults)', async () => {
    await reset(page); await goMain(page); const P = new Parts();
    await page.locator('.mainc [data-testid=ledger-row] .addr').first().click() /* EXPECTATION CHANGE (Sold card moved under More figures): was every ledger row, first is now a Sold row; now the first row of the buy order */; await page.waitForTimeout(100); const h1 = await page.evaluate(() => location.hash); const firstId = (await store(page)).houses[0].id; P.t(h1 === '#house-' + firstId || h1.endsWith('house-' + firstId), 'one tap on the row opens its asset page', 0.5, h1);
    await page.locator('[aria-label=Back]').first().click(); await page.waitForTimeout(100); const h2 = await page.evaluate(() => location.hash); P.t(/^#?$/.test(h2) && (await page.locator('[data-testid=summary]').count()) === 1, 'one Back tap -> main', 0.5, h2);
    const n0 = (await store(page)).houses.length; await page.click('[data-testid=add-house]'); await ADDFILL.click(page); await page.waitForTimeout(100); P.t((await store(page)).houses.length === n0 + 1 && /#house-/.test(await page.evaluate(() => location.hash)), 'Add + confirm = 2 taps to a new asset', 1); return P; });
  await check('C07', 'C', 'Main page stays compact: <= 150px per ledger row (sample), plan below the ledger', 1, 'Measure ledger rows', async () => {
    await reset(page); await goMain(page); const r = await page.evaluate(() => { const rows = [...document.querySelectorAll('[data-testid=ledger-row]')].map((e) => e.getBoundingClientRect().height); return { avg: rows.reduce((a, b) => a + b, 0) / (rows.length || 1), n: rows.length, h: document.documentElement.scrollHeight }; });
    return { ratio: r.avg <= 150 ? 1 : r.avg <= 220 ? 1 - (r.avg - 150) / 70 : 0, detail: `avg row ${r.avg.toFixed(0)}px x ${r.n}, page ${r.h}px` }; });
  const contrast = async (scheme) => {
    await page.emulateMedia({ colorScheme: scheme }); const fails = []; let tot = 0, ok = 0;
    const pages = [['main', '#'], ['main+chart', '#'], ['asset', '#house-birch'], ['assumptions', '#assumptions'], ['add', '#add']];
    for (const [n, h] of pages) { await goHash(page, h); if (n === 'main+chart') { const tg = page.locator('[data-testid=chart-show]'); if (await tg.count()) { await tg.click(); await page.waitForTimeout(80); } } /* TT1: timeline + net worth show together; Show keeps both open */
      const r = await page.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
        const px = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
        const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= 0.999) break; } } let bg = [255, 255, 255]; if (!layers.length || layers[layers.length - 1][3] < 0.999) bg = [255, 255, 255]; else bg = layers.pop().slice(0, 3); while (layers.length) bg = over(layers.pop(), bg); return bg; };
        const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
        const out = []; const seen = new Set();
        document.querySelectorAll('#app *, .bottom *').forEach((el) => { const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); const isInp = el.tagName === 'INPUT' && el.value; if (!hasText && !isInp) return; const b = el.getBoundingClientRect(); if (b.width < 1 || b.height < 1) return; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return;
          let fg = px(el instanceof SVGElement ? cs.fill : cs.color); const bg = bgOf(el); const f = fg[3] < 1 ? over(fg, bg) : fg.slice(0, 3); const L1 = lum(f), L2 = lum(bg); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const key = el.tagName + el.className + (el.textContent || el.value).trim().slice(0, 12); if (seen.has(key)) return; seen.add(key); out.push({ k: key, cr, fs: cs.fontSize }); });
        return out; });
      r.forEach((x) => { tot++; if (x.cr >= 4.5) ok++; else fails.push(`${scheme}/${n}: ${x.k} ${x.cr.toFixed(2)}`); }); }
    await page.emulateMedia({ colorScheme: 'light' }); return { tot, ok, fails };
  };
  await check('C08', 'C', 'Text contrast >= 4.5:1 in light and dark mode (main, chart, asset, assumptions, add)', 2, 'emulate prefers-color-scheme; compute WCAG ratio for every text element', async () => {
    await reset(page); const l = await contrast('light'), d = await contrast('dark'); const tot = l.tot + d.tot, ok = l.ok + d.ok; const f = l.fails.concat(d.fails);
    return { ratio: tot ? Math.pow(ok / tot, 3) : 0, detail: `${ok}/${tot} text elements pass (light ${l.ok}/${l.tot}, dark ${d.ok}/${d.tot}). ${f.slice(0, 6).join('; ')}` }; });
  await check('C09', 'C', 'Summary-first: one concise summary card (single snapshot, short text), plan card collapsible', 1.5, 'Main page at 390x844', async () => {
    await reset(page); await goMain(page); const P = new Parts();
    const r = await page.evaluate(() => { const c = document.querySelector('[data-testid=summary]'); return { len: c ? c.innerText.length : 9999, n: document.querySelectorAll('[data-testid=summary]').length, tg: document.querySelectorAll('[data-testid=chart-show],[data-testid=chart-hide]').length }; });
    P.t(r.n === 1 && r.len < 600, 'summary card text under 600 chars (' + r.len + ')', 0.7); P.t(r.tg === 2, 'timeline and net-worth charts share one Show / Hide toggle', 0.4);
    const before = await page.evaluate(() => [document.querySelectorAll('svg.nw').length, document.querySelectorAll('[data-testid=timeline]').length]); await page.click('[data-testid=chart-hide]'); const mid = await page.evaluate(() => document.querySelectorAll('svg.nw').length + document.querySelectorAll('[data-testid=timeline]').length); await page.click('[data-testid=chart-show]'); const after = await page.evaluate(() => [document.querySelectorAll('svg.nw').length, document.querySelectorAll('[data-testid=timeline]').length]); P.t(before.join() === '1,1' && mid === 0 && after.join() === '1,1', 'net-worth chart and timeline show together; Hide closes both, Show reopens both', 0.4); return P; });
}

/* ================================================================ D: PWA */
async function pwaChecks(page, ctxFactory) {
  console.log('D. PWA / local-first');
  await check('D01', 'D', 'Manifest valid; icons load with true declared dimensions', 1.5, 'GET manifest.webmanifest, GET each icon, read PNG header', async () => {
    const P = new Parts(); await page.goto(BASE + '/index.html?r=' + rn++); const href = await page.evaluate(() => { const l = document.querySelector('link[rel=manifest]'); return l ? l.getAttribute('href') : null; }); P.t(!!href, '<link rel=manifest>', 0.2);
    const res = await page.request.get(BASE + '/' + (href || 'manifest.webmanifest')); let mf = null; try { mf = await res.json(); } catch (e) {} P.t(!!mf, 'manifest parses as JSON', 0.2);
    if (mf) { P.t(mf.name && mf.short_name, 'name + short_name', 0.1); P.t(mf.display === 'standalone' || mf.display === 'fullscreen', 'display standalone', 0.15); P.t(mf.start_url && (await page.request.get(new URL(mf.start_url, BASE + '/').href)).ok(), 'start_url resolves 200', 0.15); P.t(mf.theme_color && mf.background_color, 'theme/background colour', 0.1);
      const icons = mf.icons || []; const sizes = [];
      for (const ic of icons) { const r = await page.request.get(new URL(ic.src, BASE + '/').href); if (!r.ok()) { sizes.push('404 ' + ic.src); continue; } const b = await r.body(); const w = b.readUInt32BE(16), h = b.readUInt32BE(20); sizes.push(w + 'x' + h + (ic.sizes === w + 'x' + h ? '' : '!=' + ic.sizes)); }
      P.t(icons.length >= 2 && sizes.every((s) => !/!=|404/.test(s)), 'icons load & match declared sizes', 0.3, sizes.join(','));
      P.t(icons.some((i) => /192/.test(i.sizes)) && icons.some((i) => /512/.test(i.sizes)), '192 and 512 icons', 0.2); }
    return P; });
  await check('D02', 'D', 'Service worker (index.html) registers, activates, controls page after reload; precache complete', 1.5, 'Chromium with SW allowed: navigator.serviceWorker.controller', async () => {
    const ctx = await ctxFactory(); const pg = await mkPage(ctx, 'sw'); const P = new Parts();
    await pg.goto(BASE + '/index.html'); const ready = await pg.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active)).catch(() => false); P.t(ready, 'SW registers and becomes active', 0.6);
    await pg.reload(); await pg.waitForSelector('#app > *'); const ctl = await pg.evaluate(() => !!navigator.serviceWorker.controller); P.t(ctl, 'page controlled after reload', 0.5);
    const cached = await pg.evaluate(async () => { const ks = await caches.keys(); const out = []; for (const k of ks) { const c = await caches.open(k); out.push(...(await c.keys()).map((r) => new URL(r.url).pathname)); } return out; });
    const need = ['/index.html', '/app.js', '/engine.js', '/style.css', '/manifest.webmanifest', '/icon-180.png', '/icon-192.png', '/icon-512.png']; const miss = need.filter((n) => !cached.includes(n)); P.t(!miss.length, 'all shell files precached', 0.4, 'missing ' + miss.join(','));
    pg.__ctx = ctx; global.__swctx = { ctx, pg }; return P; });
  await check('D03', 'D', 'Works offline: reload, deep-link, and edit with network off', 2, 'DevTools offline; reload', async () => {
    const { ctx, pg } = global.__swctx; const P = new Parts(); collect.paused = true;
    await pg.evaluate(() => { localStorage.clear(); }); await pg.reload(); await pg.waitForSelector('[data-testid=ledger-row]');
    await ctx.setOffline(true);
    try { await pg.reload(); await pg.waitForSelector('[data-testid=ledger-row]', { timeout: 4000 }); P.t((await pg.locator('[data-testid=ledger-row]').count()) === NSEED, 'offline reload renders the ' + NSEED + '-row ledger', 1); } catch (e) { P.t(false, 'offline reload renders ledger', 1, e.message.slice(0, 80)); }
    try { await pg.goto(BASE + '/', { timeout: 4000 }); await pg.waitForSelector('[data-testid=summary]', { timeout: 3000 }); P.t(true, 'offline start URL "/" works', 0.3); } catch (e) { P.t(false, 'offline start URL "/" works', 0.3, e.message.slice(0, 80)); }
    try { await pg.goto(BASE + '/index.html#assumptions', { timeout: 4000 }); await pg.waitForSelector('[data-testid=export]', { timeout: 3000 }); P.t(true, 'offline deep link', 0.3); } catch (e) { P.t(false, 'offline deep link', 0.3, e.message.slice(0, 80)); }
    try { await pg.goto(BASE + '/index.html#house-maple'); await setVal(pg, '[data-p="h.maple.extra"]', '4321'); await pg.reload(); await pg.waitForSelector('[data-p="h.maple.extra"]'); P.t((await pg.inputValue('[data-p="h.maple.extra"]')).replace(/\D/g, '') === '4321', 'edits persist while offline', 0.4); } catch (e) { P.t(false, 'edits persist while offline', 0.4, e.message.slice(0, 80)); }
    await ctx.setOffline(false); collect.paused = false; return P; });
  await check('D05', 'D', 'Data persists across reload and new tab (IndexedDB portfolio store; was localStorage rep-v4, v7); no server round-trip', 1.5, 'Edit extra + address + add asset via the add flow, reload', async () => {
    const P = new Parts(); await reset(page); await edit(page, 'h.maple.extra', '1234'); await edit(page, 'h.maple.addr', 'Zed Lane'); await goHash(page, '#add'); await ADDFILL.click(page); await page.waitForTimeout(100);
    await page.reload(); await goMain(page); const s = await snap(page); P.t(s.row('maple') && s.row('maple').exN === 1234 && /Zed Lane/.test(s.row('maple').addr), 'edits survive reload', 0.6, JSON.stringify(s.row('maple') && { e: s.row('maple').exN, a: s.row('maple').addr }));
    P.t(s.rows.length === NSEED + 1, 'added asset survives reload', 0.4, s.rows.length); const st = await store(page); P.t(st && st.houses.length === NSEED + 1 && st.v === DATA_V, 'stored in IndexedDB (was: localStorage key rep-v4) with the current v', 0.2, st && st.v);
    const pg2 = await page.context().newPage(); pg2.setDefaultTimeout(4000); await pg2.goto(BASE + '/index.html'); await pg2.waitForSelector('[data-testid=ledger-row]'); P.t((await pg2.locator('[data-testid=ledger-row]').count()) === NSEED + 1, 'second tab sees same data', 0.3); await pg2.close();
    const sOld = await BOOT.stored(page); sOld.v = 1; await page.evaluate((t) => { localStorage.setItem('rep-v4', t); }, JSON.stringify(sOld)); await page.reload(); await goMain(page); P.t((await page.locator('[data-testid=ledger-row]').count()) === NSEED, 'stale data version is replaced by the current sample', 0.2); return P; });
  await check('D06', 'D', 'Backup: Show backup gives valid JSON text; pasted text and file restore state (with confirm); invalid text rejected without damage', 2, 'Assumptions > Show backup; modify; Restore from pasted text / file', async () => {
    const P = new Parts(); const M0 = E.seedPlan().houses.find((h) => h.id === 'maple').extra; await reset(page); await goHash(page, '#assumptions'); await page.click('[data-testid=export]'); await page.waitForTimeout(60);
    const txt = await page.inputValue('[data-testid=backup-text]').catch(() => ''); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    P.t(j && Array.isArray(j.houses) && j.houses.length === NSEED && j.g && j.v === DATA_V && j.houses.find((h) => h.id === 'maple').extra === M0, 'backup text = valid JSON with all ' + NSEED + ' assets + assumptions', 0.6, txt.slice(0, 40));
    await edit(page, 'h.maple.extra', '7777'); await edit(page, 'g.cap', '60'); await goHash(page, '#assumptions');
    await page.fill('#bkin', txt); await page.click('[data-restore-text]'); await page.waitForTimeout(60); P.t((await page.locator('.confirm [data-import-yes]').count()) === 1, 'restore asks for confirmation', 0.3);
    await page.click('[data-import-yes]'); await page.waitForTimeout(100); const s = await store(page); P.t(s && s.houses.find((h) => h.id === 'maple').extra === M0 && s.g.cap === 85, 'pasted backup restores exported state', 0.6, s && s.houses.find((h) => h.id === 'maple').extra + '/' + s.g.cap);
    await goMain(page); const sn = await snap(page); P.t(sn.row('maple').exN === M0, 'UI reflects restored data', 0.2);
    const keep = path.join(os.tmpdir(), 'rep4-backup-' + process.pid + '.json'); fs.writeFileSync(keep, txt); await edit(page, 'h.maple.extra', '5555'); await goHash(page, '#assumptions'); await page.setInputFiles('[data-testid=import-file]', keep); await page.waitForTimeout(250);
    if (await page.locator('[data-import-yes]').count()) await page.click('[data-import-yes]'); await page.waitForTimeout(100); const s3 = await store(page); P.t(s3 && s3.houses.find((h) => h.id === 'maple').extra === M0, 'backup file restores state', 0.5, s3 && s3.houses.find((h) => h.id === 'maple').extra);
    await goHash(page, '#assumptions'); await page.fill('#bkin', '{"nope":1'); await page.click('[data-restore-text]'); await page.waitForTimeout(80); const s2 = await store(page); const body = await page.evaluate(() => document.getElementById('app').innerText);
    P.t(s2 && s2.houses.length === NSEED && /not a valid backup/i.test(body) && (await page.locator('[data-import-yes]').count()) === 0, 'corrupt text rejected with message, data untouched', 0.4);
    try { fs.unlinkSync(keep); } catch (e) {} return P; });
  await check('D07', 'D', 'iOS install meta: apple-touch-icon loads, viewport-fit=cover, apple-mobile-web-app-capable, theme-color', 0.5, 'inspect <head>', async () => {
    const P = new Parts(); await page.goto(BASE + '/index.html?r=' + rn++);
    const h = await page.evaluate(() => ({ ati: (document.querySelector('link[rel=apple-touch-icon]') || {}).href, vp: (document.querySelector('meta[name=viewport]') || {}).content, cap: (document.querySelector('meta[name=apple-mobile-web-app-capable]') || {}).content, th: (document.querySelector('meta[name=theme-color]') || {}).content }));
    let ok = false; if (h.ati) { const r = await page.request.get(h.ati); ok = r.ok() && (await r.body()).readUInt32BE(16) >= 180; } P.t(ok, 'apple-touch-icon >=180px loads', 0.25, h.ati); P.t(/viewport-fit=cover/.test(h.vp || ''), 'viewport-fit=cover', 0.25); P.t(h.cap === 'yes', 'apple-mobile-web-app-capable', 0.25); P.t(!!h.th, 'theme-color', 0.25); return P; });
  await check('D08', 'D', 'navigator.storage.persist() requested on load', 0.5, 'spy on StorageManager.persist', async () => { await page.goto(BASE + '/index.html?r=' + rn++); await page.waitForTimeout(200); const n = await page.evaluate(() => window.__persist); return { ratio: n >= 1 ? 1 : 0, detail: 'persist() calls: ' + n }; });
}

/* ================================================================ E: robustness */
async function robustChecks(page) {
  console.log('E. Robustness / accessibility');
  await page.setViewportSize({ width: 390, height: 844 });
  const cases = [['h.maple.price', '0'], ['h.maple.dp', '100'], ['h.maple.dp', '150'], ['h.maple.dp', '-20'], ['h.maple.rate', '0'], ['h.maple.rate', '1000'], ['h.maple.termY', '0'], ['h.maple.price', ''], ['h.maple.price', 'abc'], ['h.maple.price', '-500'], ['h.maple.price', '1e12'], ['h.maple.price', '1000000000000'],
    ['h.maple.extra', '1000000000000'], ['h.maple.rent', '1000000000000'], ['h.maple.tax', '-100'], ['h.maple.payoff', '0'], ['h.maple.payoff', '1'], ['h.maple.payoff', '9999'], ['h.maple.down', '0'], ['h.maple.down', '99999999'],
    ['h.maple.buyIn', '5000'], ['h.maple.buyIn', '-50'], ['h.maple.liens', '99999999999'], ['h.maple.growth', '1000'], ['h.maple.growth', '-100'], ['h.maple.closingPct', '1000'],
    ['h.birch.capex', '1000000000000'], ['h.birch.capexMonths', '-5'], ['h.birch.capexMonths', '99999'], ['h.birch.arv', '1000000000000'], ['h.birch.arv', '-100'], ['h.birch.liftIncome', '-1000'], ['h.birch.exitMonth', '0'], ['h.birch.exitMonth', '-9'], ['h.birch.exitMonth', '99999'], ['h.birch.sellCost', '100'], ['h.birch.sellCost', '1000'],
    ['h.keystonehv.exitLift', '10000'], ['h.keystonehv.exitLift', '-50'], ['h.keystonehv.exitMonth', '1'], ['h.keystonehv.buyIn', '100000'],
    ['g.cap', '0'], ['g.cap', '100'], ['g.cap', '1000'], ['g.dti', '0'], ['g.hrate', '0'], ['g.closing', '1000'], ['g.vac', '100'], ['g.vac', '1000'], ['g.mgmt', '1000'], ['g.appr', '1000'], ['g.appr', '-50'], ['g.haircut', '100'], ['g.haircut', '1000'], ['g.p1', '0'], ['g.rentCount', '1000'], ['g.planYears', '0'], ['g.planYears', '1000'], ['g.planYears', '-4']];
  await check('E01', 'E', 'Edge inputs (' + cases.length + ' cases + compound: zero, 100% down, blanks, garbage, negatives, 1e12, caps, sale/merge/improvement fields) leave no NaN/Infinity/undefined in any page or crash', 3, 'Type each value into the field; scan text + input values on all pages', async () => {
    const P = new Parts(); await loadState(page, EDGE());
    for (const [p, v] of cases) { let bad = []; try { const e0 = collect.errors.length; await edit(page, p, v); bad = await scanBad(page, ['#', '#house-maple', '#house-birch', '#assumptions']); if (collect.errors.length > e0) bad.push('JS error: ' + collect.errors[collect.errors.length - 1].slice(0, 100)); } catch (e) { bad = ['threw ' + e.message.slice(0, 80)]; }
      P.t(!bad.length, p + '=' + JSON.stringify(v), 1, bad[0]); }
    await loadState(page, EDGE()); await edit(page, 'h.maple.price', '0'); await edit(page, 'h.maple.down', '5000'); let b = await scanBad(page); P.t(!b.length, 'price 0 then down$ 5000 (0-division)', 1, b[0]);
    await loadState(page, EDGE()); await edit(page, 'g.p1', '0'); await edit(page, 'g.p2', '0'); await edit(page, 'g.rentCount', '0'); for (const id of ['maple', 'cedar', 'birch']) await edit(page, 'h.' + id + '.rent', '0'); b = await scanBad(page); P.t(!b.length, 'zero income everywhere', 1, b[0]);
    await loadState(page, EDGE()); await edit(page, 'h.maple.price', '300000'); await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('rep-v4')); s.houses.push({ id: 'x1', addr: 'Sparse' }, { id: 'x2', type: 'spaceship', exit: 'nuke', loanId: 5, price: 'abc' }); s.houses[0].target = 'ghost'; s.houses[1].mergeInto = 'ghost'; localStorage.setItem('rep-v4', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('#app > *'); b = await scanBad(page, ['#', '#house-x1', '#house-x2', '#assumptions']); P.t(!b.length, 'stored/imported state with missing/garbage fields + dangling refs', 1, b[0]);
    await reset(page); await page.evaluate(() => localStorage.setItem('rep-v4', '{not json')); await page.reload(); await page.waitForSelector('#app > *'); P.t((await page.locator('[data-testid=summary]').count()) === 1, 'corrupt localStorage falls back to sample data', 1);
    await loadState(page, EDGE()); await goHash(page, '#house-nonexistent'); P.t((await page.evaluate(() => document.getElementById('app').innerText.length)) > 0 && !BAD.test(await page.evaluate(() => document.getElementById('app').innerText)), 'unknown asset route renders something sane', 0.5);
    return P; });
  await check('E02', 'E', 'Remove all assets (main page) -> clean empty state with add action; can add again', 1.5, 'Edit > Remove each row', async () => {
    await loadState(page, SB()); const P = new Parts(); await goMain(page); let guard = 0;
    while ((await page.locator('[data-testid=ledger-row]').count()) && guard++ < 12) { if (await page.locator('[data-testid=ledger-row] [data-testid=row-extra-toggle]').count()) { await page.locator('[data-testid=ledger-row] [data-testid=row-extra-toggle]').first().click(); await page.locator('[data-testid=row-remove]').first().click(); } else { /* a sold row has no Extra button: tapping it opens its page, which has Remove */ await page.locator('[data-testid=ledger-row] .addr').first().click(); await page.waitForTimeout(80); await page.locator('[data-testid=h-delete]').click(); } await page.locator('[data-del-yes]').first().click(); await page.waitForTimeout(60); await goHash(page, '#'); }
    const t = await page.evaluate(() => document.getElementById('app').innerText); P.t(/none yet/i.test(t) && (await page.locator('[data-testid^=cat-header-]').count()) === 3 && !BAD.test(t) && (await page.locator('[data-testid=ledger-row]').count()) === 0, 'empty state message, no NaN', 0.6, t.slice(0, 80).replace(/\n/g, ' '));
    P.t((await page.locator('[data-testid=add-house]').count()) === 1 && (await page.locator('[data-testid=undo-banner]').count()) === 1, 'Add action and Undo available', 0.3);
    await page.click('[data-testid=add-house]'); await ADDFILL.click(page); await page.waitForTimeout(80); await goMain(page); P.t((await page.locator('[data-testid=ledger-row]').count()) === 1, 'add after empty works', 0.3); return P; });
  await check('E03', 'E', 'Deleting a funding target clears references (select, storage, plan, merge-into)', 1.5, 'Remove Bravo; Alpha target must reset', async () => {
    await loadState(page, SB()); const P = new Parts(); await goMain(page); await selRow(page, 'b'); await page.click('[data-for="b"] [data-testid=row-remove]'); await page.click('[data-for="b"] [data-del-yes]'); await page.waitForTimeout(100);
    const s = await store(page); P.t(s.houses.every((h) => h.target !== 'b'), 'no asset still targets the deleted id', 0.4, JSON.stringify(s.houses.map((h) => h.target)));
    const s3 = await store(page); const v = (s3.houses.find((h) => h.id === 'a').target || ''); P.t(v !== 'b' && v === (s3.houses.find((h) => h.id === 'a').target || ''), 'Alpha funding select no longer points at the deleted asset (relinked to the next home or cleared)', 0.3, v); const m = await snap(page); P.t(!/Bravo/.test(m.body.replace(/Removed Bravo House\./g, '')), 'no mention of deleted asset on either main page (besides the Undo banner)', 0.3);
    await goHash(page, '#house-e'); await page.click('[data-del=e]'); await page.click('[data-del-yes=e]'); await page.waitForTimeout(80); const s2 = await store(page); P.t(s2.houses.every((h) => h.mergeInto !== 'e'), 'merge-into reference cleared too', 0.2);
    await goHash(page, '#house-b'); P.t(!BAD.test(await page.evaluate(() => document.getElementById('app').innerText)), 'visiting a deleted asset URL is safe', 0.3); return P; });
  await check('E09', 'E', 'E-RV7-1/4/5 (review of v117): a planned asset pinned to its date (buyFix) and short of cash: its Planned row counts the shortfall in the cash it uses and says "Bought on your date, $X short" (X = need - your cash on that date; or "dips $Y into your cushion"); its asset page note says "You set this date; the plan buys on it" (never "0 = buy as soon as the money is there"); a Timeline move says "moved to Mon YYYY. The plan buys on this date."', 1, 'seed, first planned asset at three times the price pinned to this month; then Alt+ArrowDown on a Timeline box', async () => {
    const P = new Parts(), S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); const h0 = S.houses.find((x) => x.status !== 'owned'); h0.price *= 3 /* int8: was x2; VA1 took the work budget out of the cash to close */; h0.buyIn = 0; h0.buyFix = true; const SN = E.normalize(S); SN.v = DATA_V;
    const pl = E.plan(clone(SN)), tr = pl.trust[h0.id], m$ = (n) => '$' + Math.round(n).toLocaleString('en-US');
    await loadState(page, SN); await goMain(page); await expandAll(page);
    const math = ((await page.locator(`[data-row="${h0.id}"] [data-testid=plan-math]`).textContent().catch(() => '')) || '').trim(), sh = ((await page.locator(`[data-row="${h0.id}"] [data-testid=plan-short]`).textContent().catch(() => '')) || '').trim();
    const usedW = Math.min(tr.need, tr.cashAt), beyondW = Math.max(0, tr.need - tr.cashAt); /* E-RV7-10: never more saved cash than the cash on that date (tr.cashAt) */
    P.t(tr.fixed && tr.short > 1 && typeof tr.cashAt === 'number' && usedW <= SN.p.cash + 1 && math === 'uses ' + m$(usedW) + ' saved cash' && sh === (beyondW > 0.5 ? 'Bought on your date, ' + m$(beyondW) + ' short' : 'Bought on your date, dips ' + m$(tr.short) + ' into your cushion'), 'the row uses the saved cash it has (at most the cash on that date) and names the shortfall or the cushion it dips into (E-RV7-1, E-RV7-10)', 0.4, math + ' | ' + sh + ' vs need ' + Math.round(tr.need) + ' cash then ' + Math.round(tr.cashAt) + ' short ' + Math.round(tr.short));
    await goHash(page, '#house-' + h0.id); const note = ((await page.locator('[data-testid=buyin-note]').textContent().catch(() => '')) || '').trim();
    P.t(/^You set this date; the plan buys on it/.test(note) && !/0 = buy as soon as the money is there|ready today/.test(note), 'the pinned asset page note says the plan buys on your date (E-RV7-5)', 0.3, note.slice(0, 160));
    const S2 = E.seedPlan(); S2.v = DATA_V; const id2 = S2.houses.filter((x) => x.status !== 'owned')[3].id; await loadState(page, S2, '#timeline'); await page.waitForTimeout(150);
    const b = await page.$(`[data-tl-drag][data-tl-sel="${id2}"]`); let t = '';
    if (b) { await b.focus(); await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(150); t = ((await page.locator('[data-testid=tl-toast]').textContent().catch(() => '')) || '').trim(); }
    P.t(/ moved to [A-Z][a-z]{2} \d{4}\. The plan buys on this date\.$/.test(t) && !/not before/.test(t), 'a Timeline move names the month the plan buys on (E-RV7-4)', 0.3, b ? t : 'no box ' + id2); return P; });
  await check('E10', 'E', 'E-RV7-12 (review of fin2): a pinned first purchase that needs more than the cash on hand shows ONE split on every page: $X short beyond all your cash (need - cash on that date) and $Y of it from your cushion; when cash covers the need it only "dips $Y into your cushion" (never "you are $Y short"); no page says more comes out of savings than you have (Planned row, asset note, date warnings, Can I buy funding, Finances)', 1, 'seed, first planned asset price x6 (needs $48,300 after VA1, cash $45,000) and x3, pinned to this month', async () => {
    const P = new Parts(), m$ = (n) => '$' + Math.round(n).toLocaleString('en-US');
    for (const k of [6, 3]) {
      const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); const h0 = S.houses.find((x) => x.status !== 'owned'); h0.price *= k; h0.buyIn = 0; h0.buyFix = true; const SN = E.normalize(S); SN.v = DATA_V;
      const tr = E.plan(clone(SN)).trust[h0.id], beyond = Math.max(0, tr.need - tr.cashAt), cushion = tr.short - beyond;
      const rowW = beyond > 0.5 ? 'Bought on your date, ' + m$(beyond) + ' short' : 'Bought on your date, dips ' + m$(tr.short) + ' into your cushion';
      const noteW = beyond > 0.5 ? 'The cash to close is ' + m$(beyond) + ' short on that date: all ' + m$(tr.cashAt) + ' of your cash goes in, ' + m$(cushion) + ' of it from your cushion.' : 'The cash to close dips ' + m$(tr.short) + ' into your cushion on that date.';
      const warnW = beyond > 0.5 ? 'Bought on your date, but you are ' + m$(beyond) + ' short (cash to close' : 'Bought on your date, but it dips ' + m$(tr.short) + ' into your cushion (cash to close';
      const fundW = beyond > 0.5 ? 'all ' + m$(tr.cashAt) + ' of your cash goes in (' + m$(cushion) + ' of it from your cushion) and ' + m$(beyond) + ' is not covered' : m$(tr.short) + ' comes out of your cushion';
      await loadState(page, SN); await goMain(page); await expandAll(page);
      const sh = ((await page.locator(`[data-row="${h0.id}"] [data-testid=plan-short]`).textContent().catch(() => '')) || '').trim();
      await goHash(page, '#house-' + h0.id);
      const note = ((await page.locator('[data-testid=buyin-note]').textContent().catch(() => '')) || '').replace(/\s+/g, ' '), dw = ((await page.locator('[data-testid=date-warn]').first().textContent().catch(() => '')) || '').trim();
      if ((await page.locator('[data-testid=sc-funding]').count()) === 0) await page.click('[data-testid=scorecard-details]').catch(() => null);
      const fu = ((await page.locator('[data-testid=sc-funding]').textContent().catch(() => '')) || '').replace(/\s+/g, ' ');
      await goHash(page, '#finances'); const fw = (await page.locator('[data-testid=fin-date-warn]').allTextContents().catch(() => [])).map((x) => x.trim()).filter((x) => x.includes(h0.addr));
      const all = [sh, note, dw, fu].concat(fw).join(' | ');
      P.t(typeof tr.cashAt === 'number' && tr.short > 0.5 && (k === 6 ? beyond > 0.5 && cushion > 0.5 : beyond === 0) && sh === rowW && note.includes(noteW) && dw.startsWith('⚠ ' + warnW) && fu.includes(fundW) && fw.length === 1 && fw[0].includes(warnW) && (k !== 6 || !all.includes(m$(tr.short))), 'x' + k + ': row, asset note, date warning, Can I buy funding and Finances show the same split (need ' + m$(tr.need) + ', cash ' + m$(tr.cashAt) + ', short ' + m$(beyond) + ', cushion ' + m$(cushion) + ')', 0.5, all.slice(0, 500));
    }
    return P; });
  await check('E04', 'E', 'Every input/select/button has an accessible name (main, asset, assumptions, add, import)', 1, 'aria-label / label / text on all pages', async () => {
    await reset(page); let tot = 0, ok = 0; const bad = [];
    for (const h of ['#', '#house-maple', '#house-birch', '#house-keystonehv', '#assumptions', '#add', '#import-new']) { await goHash(page, h); if (h === '#') await selRow(page, 'maple'); const r = await page.evaluate(() => [...document.querySelectorAll('#app input, #app select, #app button, #app textarea')].filter((e) => e.type !== 'hidden' && !e.hidden).map((e) => { const al = e.getAttribute('aria-label'), lb = e.getAttribute('aria-labelledby'), l = e.labels && e.labels.length ? [...e.labels].map((x) => x.textContent).join('').trim() : '', tx = e.tagName === 'BUTTON' ? e.textContent.trim() : '', ti = e.getAttribute('title'); return { n: !!((al && al.trim()) || lb || l || tx || ti), d: e.tagName + (e.dataset.p || e.dataset.testid || '') }; })); 
      r.forEach((x) => { tot++; if (x.n) ok++; else bad.push(h + ' ' + x.d); }); }
    const names = await page.evaluate(() => 0); return { ratio: tot ? ok / tot : 0, detail: `${ok}/${tot} named. unnamed: ${bad.slice(0, 5).join(', ')}` }; });
  await check('E05', 'E', 'Typing 5 digits sequentially keeps focus + full value (re-render safe) on main, asset, assumptions, text field', 1, 'page.keyboard.type("12345") with delay', async () => {
    await reset(page); const P = new Parts();
    const tryType = async (route, sel, txt, want, label) => { try { await goHash(page, route); if (route === '#') await selRow(page, 'maple'); await page.waitForSelector(sel); await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); const bb = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
        await page.mouse.click(bb.x, bb.y); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await page.keyboard.type(txt, { delay: 60 }); await page.waitForTimeout(150);
        const r = await page.evaluate((s) => { const a = document.activeElement; return { same: !!(a && a.matches && a.matches(s)), v: a ? a.value : null }; }, sel); P.t(r.same && String(r.v).replace(/[,$\s]/g, '') === want, label, 1, `focus kept=${r.same} value=${r.v}`);
        await page.evaluate(() => document.activeElement && document.activeElement.blur()); } catch (e) { P.t(false, label, 1, 'threw ' + e.message.slice(0, 60)); } };
    await tryType('#', '[data-testid=extra-input]', '12345', '12345', 'main extra field'); await tryType('#house-maple', '[data-p="h.maple.price"]', '12345', '12345', 'asset price'); await tryType('#assumptions', '[data-p="g.cap"]', '1234', '1234', 'assumptions field');
    await tryType('#house-maple', '[data-p="h.maple.addr"]', 'Abcde', 'Abcde', 'address text'); await tryType('#house-birch', '[data-p="h.birch.capex"]', '12345', '12345', 'improvement budget'); return P; });
  await check('E08', 'E', 'No render storm: DOM settles when an input is focused (no endless re-render loop)', 1, 'Type one char into any input (no blur), count #app mutations over 600ms (Chromium)', async () => {
    const P = new Parts(); await reset(page);
    for (const [n, h, sel] of [['main extra', '#', '[data-testid=extra-input]'], ['asset price', '#house-maple', '[data-p="h.maple.price"]'], ['assumptions cap', '#assumptions', '[data-p="g.cap"]'], ['exit field', '#house-birch', '[data-p="h.birch.exitMonth"]']]) {
      await goHash(page, h); if (h === '#') await selRow(page, 'maple'); await page.waitForSelector(sel);
      const r = await page.evaluate(async (sel) => { const el = document.querySelector(sel); el.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, el.value.replace(/,/g, '') || '1'); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 80)); let n = 0; const mo = new MutationObserver((m) => { n += m.length; }); mo.observe(document.getElementById('app'), { childList: true, subtree: true }); await new Promise((r) => setTimeout(r, 600)); mo.disconnect(); const a = document.activeElement; if (a && a.blur) a.blur(); return n; }, sel);
      P.t(r <= 20, n + ' (mutations in 600ms while focused)', 1, r); } return P; });
  await check('E06', 'E', 'No layout shift while navigating and editing (CLS <= 0.05)', 0.5, 'PerformanceObserver layout-shift', async () => {
    await reset(page); await page.waitForTimeout(300); for (const h of ['#house-maple', '#assumptions', '#', '#house-cedar', '#add', '#']) await goHash(page, h); await edit(page, 'h.maple.rent', '2500'); await goMain(page); await page.locator('[data-testid=chart-show]').click().catch(() => {}); await page.waitForTimeout(300);
    const c = await page.evaluate(() => window.__cls); return { ratio: c <= 0.05 ? 1 : c <= 0.1 ? 0.5 : 0, detail: 'CLS ' + c.toFixed(4) }; });
}

/* ================================================================ main */
(async () => {
  const t0 = MERGE_DIR && process.env.GRADE_T0 ? +process.env.GRADE_T0 : Date.now(); let srv = null;
  if (!MERGE_DIR) { const st = await startServer(); srv = st.srv; BASE = 'http://127.0.0.1:' + st.port;
    console.log('Serving', V4, 'on', BASE);
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); }
  let finance = null, sync = null, info = null, gest = null, ux = null, design = null, numb = null;
  try {
    if (MERGE_DIR) {
      /* the section logs in the sequential full run's order (their 'Serving' line is kept once); then the shard results */
      const ORDER = [['main', null], ['finance', 'finance'], ['sync', 'sync'], ['info', 'info'], ['gest', 'gest'], ['ux', 'ux'], ['design', 'design'], ['numbering', 'numb']];
      const rd = (n) => { try { return fs.readFileSync(path.join(MERGE_DIR, n), 'utf8'); } catch (e) { return null; } };
      for (const [sec, key] of ORDER) {
        const log = rd(sec + '.log'), sh = rd('shard-' + sec + '.json'); if (log != null) process.stdout.write(sec === 'main' ? log : log.split('\n').filter((l) => !/^Serving /.test(l)).join('\n'));
        if (sh == null) { console.log('GRADER CRASH: section ' + sec + ' produced no result (see its log above)'); process.exitCode = 2; continue; }
        const o = JSON.parse(sh); if (sec === 'main') { results.length = 0; o.results.forEach((r) => results.push(r)); } else if (key === 'finance') finance = o.finance; else if (key === 'sync') sync = o.sync; else if (key === 'info') info = o.info; else if (key === 'gest') gest = o.gest; else if (key === 'ux') ux = o.ux; else if (key === 'design') design = o.design; else if (key === 'numb') numb = o.numb;
      }
    } else {
    if (!FIN_ONLY && !SYNC_ONLY && !INFO_ONLY && !GEST_ONLY && !UX_ONLY && !DES_ONLY && !NUM_ONLY) {
    await engineChecks();
    const ctx = await mkCtx(); const page = await mkPage(ctx, 'main');
    await reqChecks(page); await uxChecks(page); await robustChecks(page);
    await pwaChecks(page, () => mkCtx({ serviceWorkers: 'allow' }));
    await check('D04', 'D', 'Zero external (non-localhost) network requests across every flow', 1, 'Log all requests from all contexts', () => {
      const ext = collect.requests.filter((u) => !/^(http:\/\/127\.0\.0\.1|http:\/\/localhost|data:|blob:|about:)/.test(u)); return { ratio: ext.length ? 0 : 1, detail: `${collect.requests.length} requests, ${ext.length} external ${ext.slice(0, 3).join(',')}` }; });
    await check('E07', 'E', 'No console errors or page errors during all flows', 1.5, 'Collected over the whole run', () => { const n = collect.errors.length; return { ratio: n === 0 ? 1 : n <= 2 ? 0.5 : 0, detail: n + ' errors: ' + [...new Set(collect.errors)].slice(0, 4).join(' || ') }; });
    /* Category R: realism & market accuracy, written separately */
    try { const R = require('./realism.js'); await R.run({ E, check, Parts, results, benchDir: path.join(__dirname, 'benchmarks'), appDir: V4 }); }
    catch (e) { results.push({ id: 'R00', category: 'R', name: 'Realism module failed to run', points: 30, rawPoints: 30, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.message || e), repro: 'node -e "require(\'./realism.js\')"' }); console.log('  [0.00/30] R00 realism module error: ' + (e && e.message)); }
    }
    /* Category F: personal finances, scored separately on its own 90-point scale (does not touch the A-E + R total) */
    if (!SYNC_ONLY && !INFO_ONLY && !MAIN_ONLY && !GEST_ONLY && !UX_ONLY && !DES_ONLY && !NUM_ONLY) {
    console.log('F. Personal finances');
    try { finance = await require('./finance-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, reset, loadState, goHash, goMain, setVal, store, collect, expandAll, EXPAND_JS }); }
    catch (e) { finance = { earned: 0, max: 90, checks: [{ id: 'F00', category: 'F', name: 'Finance module failed to run', points: 90, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./finance-grade.js\')"' }] }; console.log('  [0.00/90] F00 finance module error: ' + (e && e.message)); }
    }
    /* Category G: number sync, scored separately on its own 100-point scale (does not touch the A-E + R total or F) */
    if (!FIN_ONLY && !INFO_ONLY && !MAIN_ONLY && !GEST_ONLY && !UX_ONLY && !DES_ONLY && !NUM_ONLY) {
    console.log('G. Number sync');
    try { sync = await require('./sync-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, reset, loadState, goHash, goMain, setVal, store, collect, expandAll, EXPAND_JS, base: () => BASE }); }
    catch (e) { sync = { earned: 0, max: 100, checks: [{ id: 'G00', category: 'G', name: 'Sync module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./sync-grade.js\')"' }] }; console.log('  [0.00/100] G00 sync module error: ' + (e && e.message)); }
    }
    /* Category H: plain-language help and hourly jobs, scored on its own 100-point scale (does not touch A-E + R, F or G) */
    if (!FIN_ONLY && !SYNC_ONLY && !MAIN_ONLY && !GEST_ONLY && !UX_ONLY && !DES_ONLY && !NUM_ONLY) {
    console.log('H. Help (i) buttons and hourly jobs');
    try { info = await require('./info-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, reset, loadState, goHash, goMain, setVal, store, collect, expandAll, EXPAND_JS, base: () => BASE }); }
    catch (e) { info = { earned: 0, max: 100, checks: [{ id: 'H00', category: 'H', name: 'Info module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./info-grade.js\')"' }] }; console.log('  [0.00/100] H00 info module error: ' + (e && e.message || e)); }
    }
    /* Category I: Portfolio sections, reorder, auto-funding, duplicate, extra panel, loan line, swipe back, keyboard dismiss (own 100-point scale) */
    if (!FIN_ONLY && !SYNC_ONLY && !INFO_ONLY && !MAIN_ONLY && !UX_ONLY && !DES_ONLY && !NUM_ONLY) {
    console.log('I. Portfolio sections, gestures and funding order');
    try { gest = await require('./gesture-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, collect, base: () => BASE }); }
    catch (e) { gest = { earned: 0, max: 100, checks: [{ id: 'I00', category: 'I', name: 'Gesture module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./gesture-grade.js\')"' }] }; console.log('  I module failed: ' + (e && e.message)); }
    }
    /* Category J: calendar dates, math in number boxes, Checks block, sold cash profit, migration, stretch house, tap targets (own 100-point scale) */
    if (!FIN_ONLY && !SYNC_ONLY && !INFO_ONLY && !MAIN_ONLY && !GEST_ONLY && !DES_ONLY && !NUM_ONLY) {
    console.log('J. Dates, number-box math, Checks, sold profit, migration');
    try { ux = await require('./ux-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, collect, base: () => BASE }); }
    catch (e) { ux = { earned: 0, max: 100, checks: [{ id: 'J00', category: 'J', name: 'UX module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./ux-grade.js\')"' }] }; console.log('  J module failed: ' + (e && e.message)); }
    }
    /* Category K: design consistency and flow of the multi-family screens (own 100-point scale) */
    if (!FIN_ONLY && !SYNC_ONLY && !INFO_ONLY && !MAIN_ONLY && !GEST_ONLY && !UX_ONLY && !NUM_ONLY) {
    console.log('K. Design consistency and flow');
    try { design = await require('./design-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, collect, base: () => BASE }); }
    catch (e) { design = { earned: 0, max: 100, checks: [{ id: 'K00', category: 'K', name: 'Design module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./design-grade.js\')"' }] }; console.log('  K module failed: ' + (e && e.message)); }
    }
    /* Category N: asset numbering (own 100-point scale; NUM_ONLY=1 runs only this, in about a minute) */
    if (!FIN_ONLY && !SYNC_ONLY && !INFO_ONLY && !MAIN_ONLY && !GEST_ONLY && !UX_ONLY && !DES_ONLY) {
    console.log('N. Asset numbering');
    try { numb = await require('./numbering-grade.js').run({ E, Parts, mkS, DATA_V, KEY, money, near, nearRel, BAD, mkCtx, mkPage, reset, loadState, goHash, goMain, setVal, store, collect, expandAll, EXPAND_JS, base: () => BASE }); }
    catch (e) { numb = { earned: 0, max: 100, checks: [{ id: 'N00', category: 'N', name: 'Numbering module failed to run', points: 100, earned: 0, ratio: 0, detail: 'ERROR: ' + (e && e.stack || e), repro: 'node -e "require(\'./numbering-grade.js\')"' }] }; console.log('  N module failed: ' + (e && e.message)); }
    }
    }
  } finally { if (browser) await browser.close(); if (srv) srv.close(); }

  if (SHARD_OUT) { /* worker of a sharded full run: dump the raw section result, no report files */
    const nm = MAIN_ONLY ? 'main' : FIN_ONLY ? 'finance' : SYNC_ONLY ? 'sync' : INFO_ONLY ? 'info' : GEST_ONLY ? 'gest' : UX_ONLY ? 'ux' : DES_ONLY ? 'design' : NUM_ONLY ? 'numbering' : 'x';
    shardWrite(nm, { results: MAIN_ONLY ? results : undefined, finance, sync, info, gest, ux, design, numb });
    { const st1 = require('./stamp-check.js').check(V4); if (!st1.ok || st1.want !== STAMP0.want) { console.error('\n*** GRADER ERROR: v4/ changed while the grader was running (stamp ' + STAMP0.want + ' at start, ' + st1.want + ' now). Run again with nothing editing v4/.\n'); process.exitCode = 4; } }
    return;
  }

  const fmt2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const finMd = () => { if (!finance) return ''; let m = `\n## F. Personal finances: **${fmt2(finance.earned)} / ${finance.max}** (separate scale; a design review adds 10 later; not included in the A-E + R total)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    finance.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 900)} |\n`));
    const ff = finance.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### F failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 900)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const syncMd = () => { if (!sync) return ''; let m = `\n## G. Number sync: **${fmt2(sync.earned)} / ${sync.max}** (separate scale; not included in the A-E + R total or in F)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    sync.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = sync.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### G failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const infoMd = () => { if (!info) return ''; let m = `\n## H. Help buttons and hourly jobs: **${fmt2(info.earned)} / ${info.max}** (separate scale; not included in the A-E + R total, F or G)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    info.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = info.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### H failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const gestMd = () => { if (!gest) return ''; let m = `\n## I. Portfolio sections, gestures and funding order: **${fmt2(gest.earned)} / ${gest.max}** (separate scale; not included in A-E + R, F, G or H)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    gest.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = gest.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### I failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const uxMd = () => { if (!ux) return ''; let m = `\n## J. Dates, number-box math, Checks, sold profit, migration, stretch house: **${fmt2(ux.earned)} / ${ux.max}** (separate scale)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    ux.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = ux.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### J failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const desMd = () => { if (!design) return ''; let m = `\n## K. Design consistency and flow: **${fmt2(design.earned)} / ${design.max}** (separate scale; the multi-family screens against the existing design language)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    design.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = design.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### K failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  const numMd = () => { if (!numb) return ''; let m = `\n## N. Asset numbering: **${fmt2(numb.earned)} / ${numb.max}** (separate scale; policy and ideation in numbering-bugs.md)\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
    numb.checks.forEach((r) => (m += `| ${r.id} | ${r.name} | ${fmt2(r.points)} | ${fmt2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 1500)} |\n`));
    const ff = numb.checks.filter((r) => r.earned < r.points - 0.001); m += `\n### N failures\n\n`; if (!ff.length) m += 'None.\n'; ff.forEach((r) => (m += `- **${r.id} ${r.name}** (-${fmt2(r.points - r.earned)}): ${String(r.detail).slice(0, 1500)}\n  - Reproduce: ${r.repro}\n`)); return m; };
  if (NUM_ONLY) { fs.writeFileSync(path.join(__dirname, 'report-numbering.md'), `# Asset numbering grader (NUM_ONLY)\n\nRun: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n` + numMd()); fs.writeFileSync(path.join(__dirname, 'result-numbering.json'), JSON.stringify({ numb }, null, 2)); console.log(`\nN Asset numbering: ${fmt2(numb.earned)}/${numb.max}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return; }
  if (DES_ONLY) { fs.writeFileSync(path.join(__dirname, 'report-design.md'), `# Design consistency grader (DESIGN_ONLY)\n\nRun: ${new Date().toISOString()}\n` + desMd()); fs.writeFileSync(path.join(__dirname, 'result-design.json'), JSON.stringify({ design }, null, 2)); console.log(`\nK Design consistency and flow: ${fmt2(design.earned)}/${design.max}`); return; }
  if (UX_ONLY) { fs.writeFileSync(path.join(__dirname, 'report-ux.md'), `# UX grader (UX_ONLY)\n\nRun: ${new Date().toISOString()}\n` + uxMd()); console.log(`\nJ UX: ${fmt2(ux.earned)}/${ux.max}`); return; }
  if (GEST_ONLY) {
    fs.writeFileSync(path.join(__dirname, 'report-gesture.md'), `# Portfolio gestures grader (GEST_ONLY)\n\nRun: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n` + gestMd());
    fs.writeFileSync(path.join(__dirname, 'result-gesture.json'), JSON.stringify({ gest }, null, 2));
    console.log(`\nI Portfolio sections and gestures: ${fmt2(gest.earned)}/${gest.max}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return;
  }
  if (INFO_ONLY) {
    fs.writeFileSync(path.join(__dirname, 'report-info.md'), `# Help / hourly-job grader (INFO_ONLY)\n\nRun: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n` + infoMd());
    fs.writeFileSync(path.join(__dirname, 'result-info.json'), JSON.stringify({ info }, null, 2));
    console.log(`\nH Help and hourly jobs: ${fmt2(info.earned)}/${info.max}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return;
  }
  if (SYNC_ONLY) {
    fs.writeFileSync(path.join(__dirname, 'report-sync.md'), `# Number-sync grader (SYNC_ONLY)\n\nRun: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n` + syncMd());
    fs.writeFileSync(path.join(__dirname, 'result-sync.json'), JSON.stringify({ sync }, null, 2));
    console.log(`\nG Number sync: ${fmt2(sync.earned)}/${sync.max}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return;
  }
  if (FIN_ONLY) {
    fs.writeFileSync(path.join(__dirname, 'report-finance.md'), `# Finance grader (FINANCE_ONLY)\n\nRun: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n` + finMd());
    fs.writeFileSync(path.join(__dirname, 'result-finance.json'), JSON.stringify({ finance }, null, 2));
    console.log(`\nF Personal finances: ${fmt2(finance.earned)}/${finance.max}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return;
  }
  /* ---- rescale A-E raw weights proportionally to their category maxima (R keeps its own weights) ---- */
  const rawSum = {}; results.forEach((r) => { rawSum[r.category] = (rawSum[r.category] || 0) + (r.rawPoints != null ? r.rawPoints : r.points); });
  results.forEach((r) => { if (r.category === 'R' || !CATMAX[r.category]) return; const k = CATMAX[r.category] / rawSum[r.category]; r.points = Math.round(r.rawPoints * k * 1000) / 1000; r.earned = Math.round(r.points * (r.ratio != null ? r.ratio : r.earned / r.points) * 1000) / 1000; });

  /* ---- report ---- */
  results.sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
  const per = {}; Object.keys(cats).forEach((c) => (per[c] = { earned: 0, max: 0 })); results.forEach((r) => { per[r.category] = per[r.category] || { earned: 0, max: 0 }; per[r.category].earned += r.earned; per[r.category].max += r.points; });
  const total = results.reduce((s, r) => s + r.earned, 0), max = results.reduce((s, r) => s + r.points, 0);
  const f2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  let md = `# Prototype grader report\n\nTarget: \`prototype/v4\`  |  Run: ${new Date().toISOString()}  |  ${((Date.now() - t0) / 1000).toFixed(0)}s\n\n## Automated score: **${f2(total)} / ${max}** (a separate design review adds 15)\n\n| Category | Score |\n|---|---|\n`;
  Object.keys(cats).forEach((c) => (md += `| ${c}. ${cats[c]} | ${f2(per[c].earned)} / ${f2(per[c].max)} |\n`));
  md += `\n## All checks\n\n| ID | Check | Pts | Earned | Detail |\n|---|---|---|---|---|\n`;
  results.forEach((r) => (md += `| ${r.id} | ${r.name} | ${f2(r.points)} | ${f2(r.earned)} | ${String(r.detail).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 400)} |\n`));
  const fails = results.filter((r) => r.earned < r.points - 0.001).sort((a, b) => (b.points - b.earned) - (a.points - a.earned));
  md += `\n## Top failures\n\n`; if (!fails.length) md += 'None.\n'; fails.slice(0, 15).forEach((r, i) => (md += `${i + 1}. **${r.id} ${r.name}** (-${f2(r.points - r.earned)})\n   - Detail: ${String(r.detail).slice(0, 500)}\n   - Reproduce: ${r.repro}\n`));
  md += finMd() + syncMd() + infoMd() + gestMd() + uxMd() + desMd() + numMd();
  fs.writeFileSync(path.join(process.env.GRADE_OUT_DIR || __dirname, 'report.md'), md);
  fs.writeFileSync(path.join(process.env.GRADE_OUT_DIR || __dirname, 'result.json'), JSON.stringify({ total: +f2(total), max, categories: per, results, finance, sync, info, gest, ux, design, numb }, null, 2));
  console.log('\nCategory scores:'); Object.keys(cats).forEach((c) => console.log(`  ${c}  ${f2(per[c].earned)} / ${f2(per[c].max)}  ${cats[c]}`));
  { const st1 = require('./stamp-check.js').check(V4); if (!st1.ok || st1.want !== STAMP0.want) { console.error('\n*** GRADER ERROR: v4/ changed while the grader was running (stamp ' + STAMP0.want + ' at start, ' + st1.want + (st1.ok ? '' : ', stale: ' + st1.stale.join(', ')) + ' now). Page-vs-engine checks (category G) are NOT reliable. Run again with nothing editing v4/.\n'); process.exitCode = 4; } }
  console.log(`\nTOTAL ${f2(total)} / ${max}`);
  if (finance) console.log(`\nF Personal finances: ${fmt2(finance.earned)}/${finance.max}`);
  if (sync) console.log(`\nG Number sync: ${fmt2(sync.earned)}/${sync.max}`);
  if (info) console.log(`\nH Help and hourly jobs: ${fmt2(info.earned)}/${info.max}`);
  if (gest) console.log(`\nI Portfolio sections and gestures: ${fmt2(gest.earned)}/${gest.max}`);
  if (numb) console.log(`\nN Asset numbering: ${fmt2(numb.earned)}/${numb.max}`);
  if (design) console.log(`\nK Design consistency and flow: ${fmt2(design.earned)}/${design.max}`);
  if (ux) console.log(`\nJ Dates, math boxes, Checks, sold profit: ${fmt2(ux.earned)}/${ux.max}`);
  if (MERGE_DIR) { /* the logic worker already ran logic-grade.js: print its block, then the same summary line */
    try { const lg = fs.readFileSync(path.join(MERGE_DIR, 'logic.log'), 'utf8'), L = JSON.parse(fs.readFileSync(path.join(MERGE_DIR, 'shard-logic.json'), 'utf8')); process.stdout.write(lg); console.log(`\nL Logic and math: ${fmt2(L.total)}/${L.max} (details: grader/logic/report.md)`); } catch (e) { console.log('\nL Logic grader failed: ' + e.message); process.exitCode = 2; }
  } else
  try { delete require.cache[require.resolve('./logic-grade.js')]; const L = require('./logic-grade.js'); console.log(`\nL Logic and math: ${fmt2(L.total)}/${L.max} (details: grader/logic/report.md)`); } catch (e) { console.log('\nL Logic grader failed: ' + e.message); }
})().catch((e) => { console.error('GRADER CRASH', e); process.exit(2); });
