import { describe, it, expect, beforeEach } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const SCRIPT = path.resolve(__dirname, '../../prototype/grader/check-findings.js');
const ok = (n, r = 'Build 3') => ({ rubric: r, where: 'T' + n + ' sel#a file.js:' + n, observed: 'got ' + n, expected: 'want ' + n });
let dir, log;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gr1-')); log = path.join(dir, 'drop.log'); });
function run(content) {
  const f = path.join(dir, 'grader-findings.json');
  fs.writeFileSync(f, typeof content === 'string' ? content : JSON.stringify(content));
  const r = spawnSync('node', [SCRIPT, f], { env: { ...process.env, GRADER_DROP_LOG: log }, encoding: 'utf8' });
  const cp = path.join(dir, 'grader-findings.clean.json');
  return { status: r.status, clean: fs.existsSync(cp) ? JSON.parse(fs.readFileSync(cp, 'utf8')) : null, log: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' };
}
describe('GR1 check-findings', () => {
  it('drops a hedge word finding and logs it', () => {
    const r = run({ card: 'X1', grade: 'B', findings: [{ ...ok(1), observed: 'you could rename it' }, ok(2)] });
    expect(r.status).toBe(0);
    expect(r.clean.findings).toHaveLength(1);
    expect(r.log).toMatch(/X1\thedge word "could" in observed/);
    expect(r.log).toMatch(/^\d{4}-\d\d-\d\d\tX1\t/);
  });
  it('drops "may want" and is whole-word only (coulda-like words kept)', () => {
    const r = run({ card: 'X', findings: [{ ...ok(1), expected: 'you May Want this' }, { ...ok(2), observed: 'considerable delay' }] });
    expect(r.clean.findings).toHaveLength(1);
    expect(r.clean.findings[0].observed).toBe('considerable delay');
  });
  it('drops a finding with no/invalid rubric', () => {
    const r = run({ card: 'X', findings: [{ where: 'a', observed: 'b', expected: 'c' }, { ...ok(1), rubric: 'Build 6' }, { ...ok(2), rubric: 'Style 1' }] });
    expect(r.clean.findings).toEqual([]);
    expect(r.clean.grade).toBe('A');
    expect(r.log.trim().split('\n')).toHaveLength(3);
  });
  it('drops observed == expected and empty fields', () => {
    const r = run({ card: 'X', findings: [{ ...ok(1), observed: 'same', expected: 'same' }, { ...ok(2), where: ' ' }] });
    expect(r.clean.findings).toHaveLength(0);
    expect(r.log).toMatch(/observed equals expected/);
    expect(r.log).toMatch(/empty field: where/);
  });
  it('7 valid findings keep 5, drop 2 over cap', () => {
    const r = run({ card: 'X', findings: [1, 2, 3, 4, 5, 6, 7].map((n) => ok(n)) });
    expect(r.clean.findings.map((f) => f.where.split(' ')[0])).toEqual(['T1', 'T2', 'T3', 'T4', 'T5']);
    expect(r.log.match(/over cap/g)).toHaveLength(2);
  });
  it('[] = grade A, no log', () => {
    const r = run({ card: 'X', findings: [] });
    expect(r.clean).toEqual({ card: 'X', grade: 'A', findings: [] });
    expect(r.log).toBe('');
  });
  it('one Build 2 = C', () => { expect(run({ card: 'X', findings: [ok(1, 'Build 2')] }).clean.grade).toBe('C'); });
  it('one Build 3 = B', () => { expect(run({ card: 'X', findings: [ok(1, 'Build 3')] }).clean.grade).toBe('B'); });
  it('grade is recomputed, not trusted', () => { expect(run({ card: 'X', grade: 'A', findings: [ok(1, 'Build 1')] }).clean.grade).toBe('C'); });
  it('bad JSON exits 1 and writes no clean file', () => {
    const r = run('{not json');
    expect(r.status).toBe(1);
    expect(r.clean).toBeNull();
  });
});
