import { describe, it, expect } from 'vitest';
import fs from 'fs'; import os from 'os'; import path from 'path'; import cp from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, '../..');
const TOOL = path.join(ROOT, 'prototype/grader/engine-diff.js');
const ENGINE = path.join(ROOT, 'prototype/v4/engine.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ed-test-'));
const E = require(ENGINE);
const exportFile = path.join(tmp, 'export.json');
fs.writeFileSync(exportFile, JSON.stringify(E.seedPlan()));
/* an "old engine" whose todayTotals().cf is planted +1 (so the current engine differs from it by exactly that figure) */
const oldEngine = path.join(tmp, 'old-engine.js');
fs.writeFileSync(oldEngine, `const E=require(${JSON.stringify(ENGINE)});module.exports=Object.assign({},E,{todayTotals(...a){const t=E.todayTotals(...a);t.cf=(t.cf||0)+1;return t;}});`);
const run = (args) => { const r = cp.spawnSync('node', [TOOL, ...args], { encoding: 'utf8', cwd: ROOT, maxBuffer: 1 << 28 }); return { code: r.status, out: r.stdout + r.stderr }; };
let n = 0;
const exp = (fields) => { const f = path.join(tmp, 'exp' + (n++) + '.json'); fs.writeFileSync(f, JSON.stringify({ fields, note: 't' })); return f; };

describe('engine-diff list mode', () => {
  it('same engine on an exported portfolio: 0 changes, exit 0', () => {
    const r = run([ENGINE, '--portfolio', exportFile]);
    expect(r.code).toBe(0); expect(r.out).toMatch(/0 changed/);
  });
  it('a planted change is found and listed as path: old -> new', () => {
    const r = run([oldEngine, '--portfolio', exportFile]);
    expect(r.code).toBe(1); expect(r.out).toMatch(/CHANGED  export\.json\/todayTotals\.cf: .* -> /); expect(r.out).toMatch(/1 changed/);
  });
  it('a change inside the expected fields passes', () => {
    const r = run([oldEngine, '--portfolio', exportFile, '--expected', exp(['todayTotals.cf'])]);
    expect(r.code).toBe(0); expect(r.out).toMatch(/1 changed \(1 expected, 0 outside/);
  });
  it('a change outside the expected fields fails', () => {
    const r = run([oldEngine, '--portfolio', exportFile, '--expected', exp(['finance.**'])]);
    expect(r.code).toBe(1); expect(r.out).toMatch(/1 outside/);
  });
  it('glob patterns: ** and * work, a non-matching path fails', () => {
    expect(run([oldEngine, '--portfolio', exportFile, '--expected', exp(['todayTotals.**'])]).code).toBe(0);
    expect(run([oldEngine, '--portfolio', exportFile, '--expected', exp(['todayTotals.*'])]).code).toBe(0);
    expect(run([oldEngine, '--portfolio', exportFile, '--expected', exp(['plan.houses[*].rent'])]).code).toBe(1);
  });
  it('built-in fixtures with --all list every change (not only the first)', () => {
    const r = run([oldEngine, '--all']);
    expect(r.code).toBe(1); expect((r.out.match(/todayTotals\.cf/g) || []).length).toBeGreaterThan(3);
  });
});
