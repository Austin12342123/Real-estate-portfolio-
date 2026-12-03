// Checks best-available-templates-expanded.json. Run: node check.js  (exit code 1 on any problem)
'use strict';
const path = require('path');
const { evalCard, LOANS } = require('./model.js');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'best-available-templates-expanded.json');
const d = require(file);
const orig = require(path.join(__dirname, '..', '..', 'best-available-templates.json'));

const problems = [];
const bad = (c, msg) => problems.push(`${c.id}: ${msg}`);
const NUM = ['price', 'rent', 'tax', 'ins', 'hoa', 'nnn', 'mgmtPct', 'dp', 'rate', 'capex', 'capexMonths', 'arv', 'revenue', 'margin'];
const NEED = { house: ['price', 'rent', 'tax', 'ins', 'hoa'], multi: ['price', 'rent'], commercial: ['price', 'rent', 'tax', 'ins', 'hoa', 'nnn'], business: ['price', 'revenue', 'margin', 'rent'] };
const LOAN_CAT = { house: /^(conv30|conv15|dscr|fha|k203)$/, multi: /^mf/, commercial: /^comm25$/, business: /^(sba7a|sba504|sellerb)$/ };

const seen = { id: new Map(), name: new Map(), sig: new Map(), key: new Map() };
const origIds = new Set(orig.templates.map(t => t.id));
const counts = {};
for (const c of d.templates) {
  counts[c.cat] = (counts[c.cat] || 0) + 1;
  // Fields
  if (!NEED[c.cat]) { bad(c, 'unknown cat'); continue; }
  for (const k of NEED[c.cat]) if (typeof c.f[k] !== 'number') bad(c, `missing f.${k}`);
  for (const [k, v] of Object.entries(c.f)) {
    if (!NUM.includes(k)) bad(c, `unknown field f.${k}`);
    if (typeof v !== 'number' || !isFinite(v) || v < 0) bad(c, `bad f.${k}=${v}`);
  }
  if (!LOANS[c.loanId] || !LOAN_CAT[c.cat].test(c.loanId)) bad(c, `loan ${c.loanId} not valid for ${c.cat}`);
  if (![1, 2, 3, 4].includes(c.tier)) bad(c, 'tier');
  if (!(c.f.price >= 20000) || !(c.f.rent > 0)) bad(c, 'price or income too small to be real');
  if (c.cat === 'business' && !(c.f.margin >= 5)) bad(c, 'margin under 5%');
  if (c.cat === 'multi' && (!Number.isInteger(c.units) || typeof c.pack !== 'boolean')) bad(c, 'units/pack');
  if (c.cat === 'business' && !(c.hoursPerWeek > 0 && c.managerPayPctOfRevenue >= 1 && c.managerPayPctOfRevenue <= 25)) bad(c, 'hours/manager pay');
  if (c.cat === 'business' && Math.abs(c.f.rent - c.f.revenue * c.f.margin / 100) > 1) bad(c, 'rent must equal revenue x margin');
  if (c.f.capex && !(c.f.arv > c.f.price)) bad(c, 'capex without arv above price');
  if (!c.why || c.why.length < 30 || !c.basis || c.basis.length < 30) bad(c, 'why/basis text');
  if (!c.tags || !c.tags.type || typeof c.tags.live !== 'boolean') bad(c, 'tags');
  if (origIds.has(c.id)) bad(c, 'id clashes with an original template');
  // Lender gates with margins (model.js)
  const e = evalCard(c);
  if (!e.ok) bad(c, 'fails gates: ' + e.fails.join('; '));
  // Uniqueness: id, name, the exact numbers, and the kind-specific category key
  const sig = c.cat + '|' + c.loanId + '|' + JSON.stringify(c.f) + '|' + (c.units || '');
  const t = c.tags;
  const key = [c.cat, t.type, t.market || t.industry, t.condition || '', t.strategy || '', t.size || '', t.ownership || '', t.realEstate === undefined ? '' : t.realEstate, c.units || '', t.lease || '', t.occupancy || ''].join('|');
  for (const [k, v] of [['id', c.id], ['name', c.name], ['sig', sig], ['key', key]]) {
    if (seen[k].has(v)) bad(c, `duplicate ${k} with ${seen[k].get(v)}`); else seen[k].set(v, c.id);
  }
}
for (const [k, n] of Object.entries(counts)) if (n < 200) problems.push(`${k}: only ${n} cards`);
console.log('cards', d.templates.length, JSON.stringify(counts));
console.log(problems.length ? problems.length + ' problems:\n' + problems.slice(0, 50).join('\n') : 'all checks pass: fields valid, every card passes the lender gates, ids, names, numbers and category keys are unique, each kind has 200+');
process.exit(problems.length ? 1 : 0);
