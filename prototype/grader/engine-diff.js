#!/usr/bin/env node
/* Differential test for the module split: runs the engine of an OLD revision against the CURRENT v4/engine.js on many seeded and varied
   portfolios and compares the JSON of plan(), finance(), feasible(), checkList(), todayTotals(), shortfall(), moveTo() byte for byte.
   Usage: node grader/engine-diff.js [OLD_REV=09eaacf]     (OLD_REV: any git rev, or a path to an old engine.js)
   Exit 0 = identical, 1 = difference (first difference is printed). Node only, no browser; takes a few seconds. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const REPO = path.resolve(__dirname, '../..');
const NEW = path.join(REPO, 'prototype/v4/engine.js');
/* NEW (card BA0): --portfolio <file> [--expected <file>] [--all] switch to "list every changed figure" mode (see listMode below). Without those flags the
   original behaviour below is untouched (the first argument is still the rev). */
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i < 0 ? null : (argv.splice(i, 1), true); };
const opt = (n) => { const i = argv.indexOf(n); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const portfolioArg = opt('--portfolio'), expectedArg = opt('--expected'), allFlag = flag('--all');
const listMode = !!(portfolioArg || expectedArg || allFlag);
const rev = argv[0] || '09eaacf';
let oldPath = rev;
if (!fs.existsSync(rev)) {
  oldPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'engdiff-')), 'engine.old.js');
  fs.writeFileSync(oldPath, cp.execFileSync('git', ['show', rev + ':prototype/v4/engine.js'], { cwd: REPO, maxBuffer: 1 << 28 }));
}
const load = (p) => { delete require.cache[require.resolve(p)]; return require(p); };
const Eo = load(oldPath), En = load(NEW);
const J = (x) => JSON.stringify(x, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'N:' + v : v === undefined ? 'U' : v));
const clone = (x) => JSON.parse(JSON.stringify(x));

function portfolios(E) {
  const out = [];
  const bases = { seedPlan: E.seedPlan, seed: E.seed, seedStretch: E.seedStretch, seedBig: E.seedBig, seedStradella: E.seedStradella };
  for (const [name, fn] of Object.entries(bases)) {
    if (typeof fn !== 'function') continue;
    const S = fn(); if (!S.p) S.p = E.samplePersonal();
    out.push([name, S]);
    for (const g of [{ planYears: 30 }, { hrate: 11, cap: 70 }, { appr: 3, haircut: 10, closing: 0 }, { vac: 12, refiRate: 6, refiTerm: 360 }, { capBiz: 30, cap: 60, planYears: 10 }]) {
      const T = clone(S); Object.assign(T.g, g); out.push([name + ' ' + J(g), T]);
    }
    const R = clone(S); if (R.houses.length > 2) { R.houses.splice(1, 1); E.normalize(R); out.push([name + ' removed#2', R]); }
    const M = clone(S); const pl = M.houses.filter((h) => h.status === 'planned');
    if (pl.length > 2 && E.moveTo) { try { E.moveTo(M, pl[pl.length - 1].id, 1); } catch (e) { /* same on both sides */ } out.push([name + ' moved-last-to-1', M]); }
  }
  return out;
}

function run(E) {
  const res = [];
  for (const [name, S0] of portfolios(E)) {
    const S = clone(S0), rec = { name };
    const t = (k, f) => { try { rec[k] = J(f()); } catch (e) { rec[k] = 'THROW ' + e.message; } };
    let pl, fin;
    t('plan', () => (pl = E.plan(S)));
    t('finance', () => (fin = E.finance(S, pl)));
    t('feasible', () => E.feasible(S, pl, fin));
    t('checkList', () => E.checkList(S, pl, fin));
    t('todayTotals', () => E.todayTotals(S, pl, S.houses.map((h) => h.id)));
    t('todayPlanned', () => E.todayTotals(S, pl, S.houses.filter((h) => h.status === 'planned').map((h) => h.id)));
    t('shortfall', () => S.houses.filter((h) => h.status === 'planned').slice(0, 4).map((h) => E.shortfall(S, pl, fin, h.id, { sim: true })));
    t('afford', () => E.afford && S.houses.slice(0, 3).map((h) => E.afford(S, h, pl, fin && fin.feas)));
    t('S-after', () => S);
    res.push(rec);
  }
  return res;
}

/* ---- list mode: every changed figure as "path: old -> new", checked against an expected-changes file ----
   Expected file = JSON { "fields": ["plan.houses[*].rent", "finance.**", ...], "note": "why" }, written from the card's spec BEFORE the run.
   Pattern: a path is "<portfolio>/<call>.<key>...[i]"; "*" = any text without . or /, "**" = anything. A pattern matches the full path or the part after "<portfolio>/". */
const flatten = (v, pre, out) => {
  if (Array.isArray(v)) { if (!v.length) out[pre] = '[]'; v.forEach((x, i) => flatten(x, pre + '[' + i + ']', out)); }
  else if (v && typeof v === 'object') { const ks = Object.keys(v); if (!ks.length) out[pre] = '{}'; ks.forEach((k) => flatten(v[k], pre ? pre + '.' + k : k, out)); }
  else out[pre] = typeof v === 'number' && !isFinite(v) ? 'N:' + v : v === undefined ? 'undefined' : JSON.stringify(v);
  return out;
};
const globRe = (g) => new RegExp('^' + g.replace(/\[\*\]/g, '\u0001').replace(/\*\*/g, '\u0000').replace(/\*/g, '\u0002').replace(/[.+?^${}()|\\[\]]/g, '\\$&').replace(/\u0001/g, '\\[\\d+\\]').replace(/\u0000/g, '.*').replace(/\u0002/g, '[^./]*') + '$');
const allowed = (path, res) => res.some((r) => r.test(path) || r.test(path.slice(path.indexOf('/') + 1)));
const loadExport = (file, E) => {
  let x = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (x && !x.houses && !x.assets) x = x.portfolio || x.data || x.state || x;
  if (x && x.assets && !x.houses) x = require(path.join(REPO, 'data/schema.js')).fromV22(x);
  if (!x || !Array.isArray(x.houses)) throw new Error(file + ': not a portfolio export (no houses/assets)');
  if (!x.p && E.samplePersonal) x.p = E.samplePersonal();
  try { E.normalize && E.normalize(x); } catch (e) { /* same on both sides */ }
  return x;
};
const rawRun = (E, name, S0) => {
  const S = clone(S0), rec = {};
  const t = (k, f) => { try { rec[k] = f(); } catch (e) { rec[k] = 'THROW ' + e.message; } };
  let pl, fin;
  t('plan', () => (pl = E.plan(S)));
  t('finance', () => (fin = E.finance(S, pl)));
  t('feasible', () => E.feasible(S, pl, fin));
  t('checkList', () => E.checkList(S, pl, fin));
  t('todayTotals', () => E.todayTotals(S, pl, S.houses.map((h) => h.id)));
  t('shortfall', () => S.houses.filter((h) => h.status === 'planned').slice(0, 4).map((h) => E.shortfall(S, pl, fin, h.id, { sim: true })));
  const out = {}; for (const k of Object.keys(rec)) flatten(JSON.parse(J(rec[k]) || 'null'), name + '/' + k, out);
  return out;
};
if (require.main !== module) { module.exports = { flatten, globRe, allowed }; return; }
if (listMode) {
  let sets;
  if (portfolioArg) sets = [[path.basename(portfolioArg), loadExport(portfolioArg, En), loadExport(portfolioArg, Eo)]];
  else sets = portfolios(En).map(([n, S]) => [n, S, S]);
  let exp = null;
  if (expectedArg) { exp = JSON.parse(fs.readFileSync(expectedArg, 'utf8')); if (!Array.isArray(exp.fields)) { console.error('expected file needs {"fields":[...]}'); process.exit(2); } }
  const res = exp ? exp.fields.map(globRe) : [];
  let changed = 0, outside = 0, figs = 0;
  for (const [name, Sn, So] of sets) {
    const o = rawRun(Eo, name, So), n = rawRun(En, name, Sn);
    for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) {
      figs++;
      if (o[k] === n[k]) continue;
      changed++; const ok = exp && allowed(k, res); if (!ok) outside++;
      console.log((ok ? 'expected ' : 'CHANGED  ') + k + ': ' + (o[k] === undefined ? '(absent)' : o[k]) + ' -> ' + (n[k] === undefined ? '(absent)' : n[k]));
    }
  }
  console.log(`engine-diff list: ${sets.length} portfolio(s), ${figs} figures, ${changed} changed (${changed - outside} expected, ${outside} outside expected list) vs ${rev}${exp ? '; expected-file note: ' + (exp.note || '') : ''}`);
  process.exit(outside ? 1 : 0);
}

const a = run(Eo), b = run(En);
let diffs = 0, cmp = 0, bytes = 0;
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  for (const k of Object.keys(a[i] || b[i])) {
    cmp++; bytes += (a[i][k] || '').length;
    if (!b[i] || a[i][k] !== b[i][k]) { diffs++; if (diffs <= 3) console.log('DIFF', a[i].name, k, '\n old', String(a[i][k]).slice(0, 200), '\n new', String(b[i] && b[i][k]).slice(0, 200)); }
  }
}
const keys = ['seedPlan', 'seed', 'seedStretch', 'seedBig', 'seedStradella', 'samplePersonal', 'applyAdditions', 'plan', 'finance', 'feasible', 'checkList', 'shortfall', 'moveTo', 'reorder', 'normalize', 'fromListing', 'Diag', 'jobMoney'];
const apiOld = Object.keys(Eo).sort().join(), apiNew = Object.keys(En).sort().join();
if (apiOld !== apiNew) { diffs++; console.log('DIFF exported API keys differ'); }
for (const k of ['GDEF', 'TYPES', 'LOANS', 'MFLOANS']) if (J(Eo[k]) !== J(En[k])) { diffs++; console.log('DIFF constant', k); }
if (J(Eo.ADDITIONS || null) !== J(En.ADDITIONS || null)) { diffs++; console.log('DIFF ADDITIONS'); }
console.log(`engine-diff: ${a.length} portfolios, ${cmp} comparisons (${bytes} bytes of JSON), ${diffs} differences vs ${rev}; API ${Object.keys(En).length} keys`);
process.exit(diffs ? 1 : 0);
