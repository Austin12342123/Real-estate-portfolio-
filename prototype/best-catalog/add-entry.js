#!/usr/bin/env node
/* Adds one hand-entered / curated entry to the Best available catalog (prototype/v4/src/engine/91-best-catalog.js).
   Usage: node prototype/best-catalog/add-entry.js entry.json [--dry] [--file homes|multi|commercial|business]     |     node prototype/best-catalog/add-entry.js --check   (validates the whole catalog)
   It does NOT fetch anything: the JSON is typed by a person (or by an agent from a page the user allowed). Then run: cd prototype/v4 && python3 build.py. Procedure: prototype/agents/playbook/best-available.md */
const fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '../v4/src/engine');
/* data files: default 91-best-catalog.js; --file homes|multi|commercial|business appends to that file instead (ids are checked against ALL of them) */
const DATA = { homes: '91b-best-homes.js', multi: '91c-best-multi.js', commercial: '91d-best-commercial.js', business: '91e-best-business.js' };
const fi = process.argv.indexOf('--file'), FSEL = fi > 0 ? process.argv[fi + 1] : null;
if (FSEL && !DATA[FSEL]) { console.error('--file must be one of ' + Object.keys(DATA)); process.exit(2); }
const FILE = path.join(DIR, FSEL ? DATA[FSEL] : '91-best-catalog.js'), MARK = '    /* BEST-CATALOG-APPEND-MARKER';
const ALL = [path.join(DIR, '91-best-catalog.js')].concat(Object.values(DATA).map((n) => path.join(DIR, n))).filter((f) => fs.existsSync(f));
const CATS = ['house', 'multi', 'commercial', 'business'], KINDS = ['curated', 'scanned'];
const F = { house: ['price', 'rent', 'tax', 'ins'], multi: ['price', 'rent'], commercial: ['price', 'rent', 'tax', 'ins', 'nnn'], business: ['price', 'rent', 'revenue', 'margin'] };
function validate(x, ids) {
  const e = [], req = (c, m) => { if (!c) e.push(m); };
  req(x && typeof x === 'object', 'entry must be an object'); if (e.length) return e;
  req(/^bc-[a-z0-9-]+$/.test(x.id || ''), 'id must look like bc-something-lowercase');
  req(!ids.has(x.id), 'id already used (ids are never reused): ' + x.id);
  req(CATS.includes(x.cat), 'cat must be one of ' + CATS);
  req(typeof x.name === 'string' && x.name.length >= 3 && x.name.length <= 48, 'name 3-48 characters');
  req(x.type === (x.cat === 'multi' ? 'house' : x.cat), 'type must be ' + (x.cat === 'multi' ? 'house' : x.cat));
  req(typeof x.loanId === 'string' && x.loanId, 'loanId required (an id from E.LOANS / E.MFLOANS)');
  if (x.cat === 'multi') req(Number.isInteger(x.units) && x.units >= 2 && typeof x.pack === 'boolean', 'multi needs integer units >= 2 and pack true/false');
  req(x.f && typeof x.f === 'object', 'f (the asset fields) required');
  ((F[x.cat]) || []).forEach((k) => req(x.f && Number.isFinite(x.f[k]) && x.f[k] >= 0 && (k !== 'price' || x.f[k] > 0), 'f.' + k + ' must be a number' + (k === 'price' ? ' > 0' : ' >= 0')));
  req(typeof x.note === 'string' && /typical, not a quote/i.test(x.note), 'note required and must say "Typical, not a quote."');
  req(!JSON.stringify(x).includes("'"), "no apostrophes in any text (they break the generated file); rephrase");
  /* BA5/BA7 optional display and filter fields: absent is fine, present must be sane */
  if (x.region !== undefined) req(typeof x.region === 'string' && /^[A-Za-z][A-Za-z0-9 \/-]{2,30}$/.test(x.region), 'region (optional) = 3-31 plain characters, e.g. Midwest');
  ['beds', 'baths', 'sqft'].forEach((k) => { if (x[k] !== undefined) req(Number.isFinite(x[k]) && x[k] > 0 && x[k] < (k === 'sqft' ? 1e6 : 100), k + ' (optional) must be a positive number'); });
  const p = x.prov;
  req(p && KINDS.includes(p.kind) && typeof p.source === 'string' && p.source.length >= 10 && /^\d{4}-\d\d-\d\d$/.test(p.date || '') && p.real === false, 'prov = { kind: curated|scanned, source: words (page / benchmark), date: YYYY-MM-DD, real: false } (these are examples, never live listings)');
  return e;
}
const src = fs.readFileSync(FILE, 'utf8');
const all = ALL.map((p) => fs.readFileSync(p, 'utf8')).join('\n'), idList = [...all.matchAll(/^\s{6}id: '(bc-[^']+)'/gm)].map((m) => m[1]), ids = new Set(idList);
if (process.argv.includes('--check')) { console.log(ids.size + ' catalog entries, ids ' + (ids.size === idList.length ? 'unique' : 'DUPLICATED')); process.exit(ids.size === idList.length ? 0 : 1); }
const arg = process.argv[2]; if (!arg) { console.error('usage: add-entry.js entry.json [--dry] | --check'); process.exit(2); }
const x = JSON.parse(fs.readFileSync(arg, 'utf8')), errs = validate(x, ids);
if (errs.length) { console.error('REFUSED:\n- ' + errs.join('\n- ')); process.exit(1); }
const body = JSON.stringify(x, null, 2).split('\n').map((l) => '    ' + l).join('\n').replace(/"([a-zA-Z0-9_]+)":/g, '$1:').replace(/"/g, "'") + ',\n';
const i = src.indexOf(MARK); if (i < 0) { console.error('append marker missing in ' + FILE); process.exit(1); }
if (process.argv.includes('--dry')) { console.log(body); process.exit(0); }
fs.writeFileSync(FILE, src.slice(0, i) + body + src.slice(i)); console.log('added ' + x.id + '; now run: cd prototype/v4 && python3 build.py');
