#!/usr/bin/env node
/* Lean-grading filter (card GR1). No deps, no network, no model.
   Usage: node prototype/grader/check-findings.js <path/to/grader-findings.json>
   Writes <same dir>/grader-findings.clean.json (only this goes to the builder) and appends drops to
   prototype/grader/dropped-findings.log (override with env GRADER_DROP_LOG). Exit 1 only on bad JSON / unreadable file. */
'use strict';
const fs = require('fs');
const path = require('path');
const FIELDS = ['rubric', 'where', 'observed', 'expected'];
const HEDGE = /\b(could|might|consider|may want|maybe|possibly|perhaps|potentially|nitpick)\b/i;
const RUBRIC = /^(build|docs)\s*[1-5]$/i;
const CAP = 5;

function reason(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return 'not an object';
  const rub = typeof f.rubric === 'string' ? f.rubric.trim() : '';
  if (!RUBRIC.test(rub)) return 'rubric not Build/Docs 1-5';
  for (const k of FIELDS) if (typeof f[k] !== 'string' || !f[k].trim()) return 'empty field: ' + k;
  if (f.observed.trim() === f.expected.trim()) return 'observed equals expected';
  for (const k of FIELDS) { const m = f[k].match(HEDGE); if (m) return 'hedge word "' + m[1].toLowerCase() + '" in ' + k; }
  return null;
}
/* A: 0 findings. C: any on rubric line 1, 2 or 4 (Build or Docs). Else B. */
function grade(findings) {
  if (!findings.length) return 'A';
  return findings.some((f) => /[124]$/.test(f.rubric.trim())) ? 'C' : 'B';
}
function filter(input) {
  const list = Array.isArray(input) ? input : (input && Array.isArray(input.findings) ? input.findings : null);
  if (!list) throw new Error('findings must be an array or {findings:[...]}');
  const kept = []; const dropped = [];
  for (const f of list) {
    const r = reason(f);
    if (r) dropped.push({ reason: r, finding: f });
    else if (kept.length >= CAP) dropped.push({ reason: 'over cap', finding: f });
    else kept.push(f);
  }
  return { kept, dropped };
}
module.exports = { filter, grade, reason };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('usage: check-findings.js <grader-findings.json>'); process.exit(1); }
  let input;
  try { input = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('bad JSON: ' + e.message); process.exit(1); }
  let res;
  try { res = filter(input); } catch (e) { console.error('bad JSON shape: ' + e.message); process.exit(1); }
  const card = input && !Array.isArray(input) && input.card ? input.card : '';
  const clean = { card, grade: grade(res.kept), findings: res.kept };
  fs.writeFileSync(path.join(path.dirname(file), 'grader-findings.clean.json'), JSON.stringify(clean, null, 2) + '\n');
  if (res.dropped.length) {
    const log = process.env.GRADER_DROP_LOG || path.join(__dirname, 'dropped-findings.log');
    const date = new Date().toISOString().slice(0, 10);
    fs.appendFileSync(log, res.dropped.map((d) => [date, card, d.reason, JSON.stringify(d.finding)].join('\t')).join('\n') + '\n');
  }
  console.log('grade ' + clean.grade + ': kept ' + res.kept.length + ', dropped ' + res.dropped.length);
}
