#!/usr/bin/env node
/* Sharded full grader run: the same checks as `node grade.js`, run as independent section processes on GRADER_WORKERS (default 2) parallel workers,
   then merged by `GRADE_MERGE=<dir> node grade.js` into the identical output.log / report.md / result.json / "Category scores" block / L-weighted FAIL lines.
   Sections: main (A-E + R), finance (F), sync (G), info (H), gest (I), ux (J), design (K), numbering (N), logic (L). Each is one `grade.js` process with its own
   Playwright browser, its own temp dirs and its own ephemeral port (grade.js listens on port 0); sections write distinct files only (report-<x>.md / result-<x>.json,
   grader/screens/<own prefixes>, shard dumps in the run's temp dir); report.md and result.json are written once, by the merge.
   GRADER_WORKERS=1 runs the plain sequential `node grade.js` (the reference). Pull-based scheduling, longest estimated section first (EST below = recent wall seconds, see agents/ledger). */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const SECTIONS = [ /* [name, env, estimated seconds] in the fixed merge order is handled by grade.js; this list is the scheduling order */
  ['main', { MAIN_ONLY: '1' }, 300], ['design', { DESIGN_ONLY: '1' }, 290], ['ux', { UX_ONLY: '1' }, 250], ['sync', { SYNC_ONLY: '1' }, 170],
  ['gest', { GEST_ONLY: '1' }, 55], ['finance', { FINANCE_ONLY: '1' }, 50], ['info', { INFO_ONLY: '1' }, 45], ['numbering', { NUM_ONLY: '1' }, 42], ['logic', { LOGIC_ONLY: '1' }, 18]];
const here = __dirname;
if (process.argv[2] === '--self-test') { selfTest(); return; }
const SKIP = (process.env.SHARD_SKIP_SECTIONS || '').split(',').filter(Boolean); /* self-test hook only */
const W = Math.max(1, Math.min(+process.env.GRADER_WORKERS || 2, SECTIONS.length));

if (W === 1 && !process.env.SHARD_FORCE) { const r = spawnSync(process.execPath, ['grade.js'], { cwd: here, stdio: 'inherit' }); process.exit(r.status == null ? 2 : r.status); }
const GRADE = process.env.SHARD_GRADE_JS || path.join(here, 'grade.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-shards-')); const t0 = Date.now(); const queue = SECTIONS.filter((s) => SKIP.indexOf(s[0]) < 0).slice(); const secs = {}; const codes = {};
function runOne(name, env) {
  return new Promise((res) => {
    const out = fs.openSync(path.join(dir, name + '.log'), 'w'); const t = Date.now();
    const c = spawn(process.execPath, [GRADE], { cwd: here, env: Object.assign({}, process.env, env, { SHARD_OUT: dir }), stdio: ['ignore', out, out] });
    c.on('exit', (code, sig) => { fs.closeSync(out); secs[name] = Math.round((Date.now() - t) / 1000); codes[name] = code == null ? 'signal ' + sig : code; res(); });
  });
}
async function worker() { for (;;) { const s = queue.shift(); if (!s) return; await runOne(s[0], s[1]); } }
(async () => {
  await Promise.all(Array.from({ length: W }, worker));
  fs.writeFileSync(path.join(dir, 'timing.json'), JSON.stringify({ workers: W, secs, codes, wall: Math.round((Date.now() - t0) / 1000) }));
  const m = spawnSync(process.execPath, [GRADE], { cwd: here, env: Object.assign({}, process.env, { GRADE_MERGE: dir, GRADE_T0: String(t0) }), stdio: 'inherit' });
  let ec = m.status == null ? 2 : m.status;
  for (const n of Object.keys(codes)) if (codes[n] !== 0 && ec === 0) { console.error('GRADER SECTION ' + n + ' exited ' + codes[n]); ec = typeof codes[n] === 'number' ? codes[n] : 2; }
  console.error('sharded run: ' + W + ' workers, wall ' + Math.round((Date.now() - t0) / 1000) + 's, section seconds ' + JSON.stringify(secs)); /* stderr line only (not part of the sequential output format) */
  if (!process.env.SHARD_KEEP) fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ec);
})().catch((e) => { console.error('GRADER CRASH (sharded)', e); process.exit(2); });

/* --self-test: (1) a fake grade.js proves scheduling, fixed merge order, exit codes; (2) the REAL grade.js merge mode on synthetic shards proves report.md / result.json / summary format. No browser. */
function selfTest() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'shard-selftest-')); let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad = 1; };
  const fake = path.join(T, 'fake-grade.js');
  fs.writeFileSync(fake, `const fs=require('fs'),path=require('path');const D=process.env.SHARD_OUT,M=process.env.GRADE_MERGE;
if(M){for(const n of ['main','finance','sync','info','gest','ux','design','numbering','logic']){try{process.stdout.write(fs.readFileSync(path.join(M,n+'.log'),'utf8'))}catch(e){}}process.exit(process.env.FAKE_MERGE_EXIT?+process.env.FAKE_MERGE_EXIT:0);}
const n=Object.keys(process.env).filter(k=>/_ONLY$/.test(k))[0].replace('_ONLY','').toLowerCase();console.log('section '+n+' pid-independent');
fs.writeFileSync(path.join(D,'shard-'+n+'.json'),'{}');process.exit(process.env.FAKE_FAIL===n?3:0);`);
  const run = (env) => spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { SHARD_GRADE_JS: fake, SHARD_FORCE: '1' }, env), encoding: 'utf8' });
  let r = run({ GRADER_WORKERS: '2' }); const secs = r.stdout.split('\n').filter((l) => /^section/.test(l)).length;
  ok(r.status === 0 && secs === 9, '2 workers: all 9 sections ran once, merge ran, exit 0 (got exit ' + r.status + ', ' + secs + ' sections)');
  ok(/workers|sharded run: 2 workers/.test(r.stderr), 'timing line printed on stderr');
  r = run({ GRADER_WORKERS: '3', FAKE_FAIL: 'sync' }); ok(r.status === 3, 'a failing section makes the sharded run fail (exit ' + r.status + ')');
  r = run({ GRADER_WORKERS: '2', FAKE_MERGE_EXIT: '4' }); ok(r.status === 4, 'the merge exit code (stamp error 4) is passed through');
  /* real merge on synthetic shards */
  const S = path.join(T, 'shards'), O = path.join(T, 'out'); fs.mkdirSync(S); fs.mkdirSync(O);
  const rec = (id, cat, pts, earn) => ({ id, category: cat, name: 'n ' + id, points: pts, rawPoints: pts, earned: earn, ratio: earn / pts, detail: 'd', repro: 'r' });
  const fin = { earned: 90, max: 90, checks: [{ id: 'F1', category: 'F', name: 'f', points: 90, earned: 90, ratio: 1, detail: 'ok', repro: 'r' }] };
  const mk = (k, mx) => ({ earned: mx - 1, max: mx, checks: [{ id: k + '1', category: k, name: 'x', points: mx, earned: mx - 1, ratio: (mx - 1) / mx, detail: 'one off', repro: 'r' }] });
  fs.writeFileSync(path.join(S, 'main.log'), 'Serving x on http://127.0.0.1:1\nB. Engine\n  [1.00/1] B01 fine\n'); fs.writeFileSync(path.join(S, 'shard-main.json'), JSON.stringify({ results: [rec('B01', 'B', 6, 6), rec('A01', 'A', 9, 9), rec('R01', 'R', 30, 15)] }));
  const secs2 = { finance: ['F. Personal finances', 'finance', fin], sync: ['G. Number sync', 'sync', mk('G', 100)], info: ['H. Help', 'info', mk('H', 100)], gest: ['I. Gestures', 'gest', mk('I', 100)], ux: ['J. Dates', 'ux', mk('J', 100)], design: ['K. Design', 'design', mk('K', 100)], numbering: ['N. Asset numbering', 'numb', mk('N', 100)] };
  for (const k of Object.keys(secs2)) { fs.writeFileSync(path.join(S, k + '.log'), 'Serving x on http://127.0.0.1:2\n' + secs2[k][0] + '\n'); fs.writeFileSync(path.join(S, 'shard-' + k + '.json'), JSON.stringify({ [secs2[k][1]]: secs2[k][2] })); }
  fs.writeFileSync(path.join(S, 'logic.log'), '\nLogic grade: 99 / 100\n  FAIL L1.1 (0.5) weighted\n'); fs.writeFileSync(path.join(S, 'shard-logic.json'), JSON.stringify({ total: 99.5, max: 100 }));
  const m = spawnSync(process.execPath, [path.join(here, 'grade.js')], { cwd: here, env: Object.assign({}, process.env, { GRADE_MERGE: S, GRADE_OUT_DIR: O, GRADE_T0: String(Date.now()) }), encoding: 'utf8' }); const o = m.stdout;
  const at = (x) => o.indexOf(x);
  ok(m.status === 0, 'real merge exits 0 on synthetic shards (' + m.status + ' ' + (m.stderr || '').slice(0, 120) + ')');
  ok((o.match(/^Serving /gm) || []).length === 1, 'exactly one Serving line (from main)');
  ok([at('B. Engine'), at('F. Personal finances'), at('G. Number sync'), at('H. Help'), at('I. Gestures'), at('J. Dates'), at('K. Design'), at('N. Asset numbering'), at('Category scores:'), at('TOTAL '), at('Logic grade: 99'), at('L Logic and math: 99.50/100')].every((v, i, a) => v >= 0 && (i === 0 || v > a[i - 1])), 'merged output keeps the sequential order: sections F..N, Category scores, TOTAL, logic block, L line');
  ok(/R  15\.00 \/ 30\.00/.test(o) && /TOTAL 45\.00 \/ 60/.test(o), 'Category scores and TOTAL computed from the shard (R 15/30, total ' + (/TOTAL [^\n]*/.exec(o) || [''])[0] + ')');
  ok(/^ +FAIL L1\.1 \(0\.5\)/m.test(o), 'weighted FAIL L line survives for run-grader.sh parsing');
  const res = JSON.parse(fs.readFileSync(path.join(O, 'result.json'), 'utf8')); ok(res.results.map((x) => x.id).join() === 'A01,B01,R01' && res.finance && res.sync && res.numb && res.design && res.ux && res.gest && res.info, 'result.json has sorted results and every section object');
  ok(/## N\. Asset numbering/.test(fs.readFileSync(path.join(O, 'report.md'), 'utf8')), 'report.md has the section blocks');
  fs.rmSync(T, { recursive: true, force: true }); console.log(bad ? 'grade-sharded self-test FAIL' : 'grade-sharded self-test PASS (no browser)'); process.exit(bad);
}
