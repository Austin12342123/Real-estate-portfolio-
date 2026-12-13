/* Austin's in-app bug report, part B (A3-A7: lender rules). Engine-level regression checks, each returning { pass, detail }.
   Used by logic-grade.js (L4.B1-B7) and runnable on its own against any engine copy:  node lender.js /abs/path/to/engine.js  (RED on an engine from before the fix).
   A3 one DSCR; no mortgage insurance on a custom loan. A4 FHA / owner-occupied. A5 lender rule vs plan affordability; Timeline. A6 Apply buttons. A7 state field. */
const clone = (o) => JSON.parse(JSON.stringify(o));
exports.checks = (E) => {
  const P = { rsvV: 1, cash: 5e6, living: 3000, emergencyMonths: 6, inflation: 3, jobs: [{ id: 'j', name: 'Job', kind: 'salary', gross: 200000, raise: 3, tax: 24, hours: 40, start: 0, end: null }] };
  const mk = (houses, g, p) => E.normalize({ g: Object.assign({}, E.GDEF, { closing: 0, autoPay: false }, g || {}), p: Object.assign({}, p || P), houses });
  const run = (S) => { const pl = E.plan(S), f = E.finance(S, pl); return { pl, f, F: f.feas }; };
  const crit = (F, id, c) => F.assets[id].criteria.find((x) => x.id === c);
  const elm = (o) => E.newAsset('house', 'dscr', Object.assign({ id: 'e1', addr: '412 Elm', price: 300000, rent: 2200, tax: 300, ins: 110, hoa: 0 }, o || {}));
  const mer = (o) => E.newAsset('house', 'mfFha', Object.assign({ id: 'm1', addr: '88 Meridian', kind: 'multi', units: 4, price: 500000, rent: 2900, tax: 500, ins: 250, hoa: 0 }, o || {}));
  return {
    'L4.B1': { name: 'A3 One DSCR: the asset page, the Can-I-buy-this test and the portfolio total give the SAME value for a home (rent / full payment incl. mortgage insurance, tax, insurance, HOA), a switch (S.g.dscrBasis = noi) gives income after costs / loan payment everywhere, a custom loan wants 1.25 (the default, unchanged), and every value comes with a one-line explanation', fn: () => {
      if (!E.dscrOf) return { pass: false, detail: 'E.dscrOf missing (each screen computes its own DSCR)' };
      const bad = [], S = mk([elm()]), { pl, F } = run(S), h = S.houses[0], d = E.dscrOf(S, h), pay = E.payment(h) + E.mipMonthly(h), want = 2200 / (pay + 410);
      if (Math.abs(d.value - want) > 1e-9) bad.push('lender basis ' + d.value + ' vs ' + want);
      if (crit(F, 'e1', 'dscr').measured !== d.value.toFixed(2)) bad.push('feasibility ' + crit(F, 'e1', 'dscr').measured + ' vs ' + d.value.toFixed(2));
      const tt = E.todayTotals(S, pl); if (Math.abs(tt.dscr - d.value) > 1e-9) bad.push('portfolio total ' + tt.dscr);
      if (!/\d\.\d\d/.test(d.line) || d.line.indexOf(d.value.toFixed(2)) < 0) bad.push('line ' + d.line);
      const S2 = clone(S); S2.g.dscrBasis = 'noi'; const n2 = E.normalize(S2), h2 = n2.houses[0], d2 = E.dscrOf(n2, h2), r2 = run(n2);
      if (Math.abs(d2.value - E.noiOf(n2, h2) / (E.payment(h2) + E.mipMonthly(h2))) > 1e-9) bad.push('noi basis ' + d2.value);
      if (crit(r2.F, 'e1', 'dscr').measured !== d2.value.toFixed(2) || Math.abs(E.todayTotals(n2, r2.pl).dscr - d2.value) > 1e-9) bad.push('noi basis differs between screens');
      const hc = elm({ loanId: 'custom', dp: 20, rate: 6.9 }); if (E.dscrMinOf(hc) !== 1.25) bad.push('custom min ' + E.dscrMinOf(hc));
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L4.B2': { name: 'A3 No mortgage insurance on a loan type that has none: a custom loan (typed down payment or rate, or an older save) has $0 mortgage insurance and is not owner-occupied; FHA keeps its 0.55% / 1.75%', fn: () => {
      const bad = [], h = mer(); if (!(E.mipMonthly(h) > 0)) bad.push('FHA lost its MI');
      const c = E.applyLoan(clone(h), 'custom'); if (E.mipMonthly(c) !== 0 || c.mipAnn !== 0 || c.mipUp !== 0 || c.ownerOcc) bad.push('custom after FHA: MI ' + E.mipMonthly(c));
      const old = clone(h); old.loanId = 'custom'; old.rate = 6.9; const S = mk([old]), n = S.houses[0]; if (E.mipMonthly(n) !== 0) bad.push('older save keeps MI ' + E.mipMonthly(n));
      const APP = require('fs').readFileSync(require('path').join(__dirname, '../../v4/app.js'), 'utf8'); if (/\.indexOf\(k\) >= 0\) h\.loanId = 'custom'/.test(APP)) bad.push('the app still sets loanId custom without clearing the program MI');
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L4.B3': { name: 'A4 FHA / owner-occupied: no DSCR test (an 88 Meridian fourplex on FHA 203(b) is not blocked at DSCR 0.73); the unit you live in is ASKED, never guessed (liveUnits stays blank/null after picking the loan, a live-units prompt row shows, nothing is left out until answered); an answer of 1 leaves that unit rent out of income; 0 changes nothing', fn: () => {
      if (!E.rentIn) return { pass: false, detail: 'E.rentIn missing' };
      const bad = [], S = mk([mer()]), h = S.houses[0], { F } = run(S), a = F.assets.m1, dd = crit(F, 'm1', 'dscr');
      if (dd.status !== 'ok' || a.verdict === 'no' && a.kind === 'nolender') bad.push('dscr ' + dd.status + ' verdict ' + a.verdict + '/' + a.kind + ' ' + a.reasons.map((r) => r.text));
      if (h.liveUnits !== null) bad.push('liveUnits guessed: ' + h.liveUnits); if (!crit(F, 'm1', 'live-units')) bad.push('no live-units prompt row');
      const S1 = clone(S); S1.houses[0].liveUnits = 1; const n1 = E.normalize(S1); if (crit(run(n1).F, 'm1', 'live-units')) bad.push('prompt still shown after answering');
      const S0 = clone(S); S0.houses[0].liveUnits = 0; const n0 = E.normalize(S0);
      if (Math.abs(E.noiOf(S, h) - E.noiOf(n0, n0.houses[0])) > 0.01) bad.push('blank answer changed income');
      if (Math.abs(E.noiOf(n1, n1.houses[0]) - E.noiOf(n0, n0.houses[0]) + (2900 / 4) * (1 - S.g.vac / 100) * (1 - S.g.mgmt / 100)) > 0.01) bad.push('rent of the unit you live in is not left out of income: ' + E.noiOf(n1, n1.houses[0]) + ' vs ' + E.noiOf(n0, n0.houses[0]));
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L4.B4': { name: 'A4 Negative cash flow on an owner-occupied home is a warning (caution, not a hard fail); more than one FHA owner-occupied loan held at once is warned (fha-one) on each; a single FHA loan has no such row', fn: () => {
      const bad = [], S = mk([mer()]), { F } = run(S), cf = crit(F, 'm1', 'cashflow');
      if (cf.hard || cf.status === 'fail') bad.push('owner-occupied negative cash flow blocks: ' + cf.status + ' hard ' + cf.hard);
      if (crit(F, 'm1', 'fha-one')) bad.push('one FHA loan has an fha-one row');
      const S2 = mk([mer(), mer({ id: 'm2', addr: 'Second FHA' })]), r2 = run(S2), w = (id) => crit(r2.F, id, 'fha-one');
      if (!w('m1') || !w('m2') || w('m1').status !== 'caution' || w('m1').hard) bad.push('two FHA loans: ' + (w('m1') && w('m1').status));
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L12.B5': { name: 'A5 The lender rule is shown apart from plan affordability: a DSCR fail with cash flow covered is kind nolender and its reason says "Lender rule", never "Not possible"; a cash shortfall still says "Not possible: needs ..."; the Timeline model keeps EVERY planned asset (a blocked one stays scheduled and carries blocked = true; unblocked carry false)', fn: () => {
      const bad = [], S = mk([elm({ rent: 900, dp: 20 })], null, Object.assign({}, P, { cash: 5e6 })), { pl, F } = run(S), a = F.assets.e1, d = crit(F, 'e1', 'dscr');
      if (d.status !== 'fail') return { pass: false, detail: 'fixture: dscr ' + d.status + ' ' + d.measured };
      if (a.verdict !== 'no' || a.kind !== 'nolender') bad.push('kind ' + a.kind); if (/Not possible/.test(d.text + d.short)) bad.push('lender text says Not possible: ' + d.text); if (!/Lender rule/.test(d.text)) bad.push('no Lender rule wording: ' + d.text);
      const lose = crit(F, 'e1', 'cashflow'); if (lose.hard && a.monthly.covered && /Not possible/.test(lose.text)) bad.push('Not possible beside cash flow covered: ' + lose.text);
      const TL = require('../../../data/timeline.js'), M = TL.model(S, pl, new Date(2026, 11, 2), { e1: 1 }); if (M.assets.e1.buyYear === null || M.unfunded.indexOf('e1') >= 0) bad.push('timeline dropped a blocked asset'); if (M.assets.e1.blocked !== true) bad.push('blocked asset is not flagged');
      const M0 = TL.model(S, pl, new Date(2026, 11, 2)); if (M0.assets.e1.buyYear === null || M0.assets.e1.blocked) bad.push('without a block set the asset is scheduled and unflagged');
      const SB = mk([E.newAsset('business', 'bankbiz', { id: 'b1', addr: 'Biz', price: 27e6, dp: 25, closingPct: 2, capex: 3.01e6, rent: 340000, growth: 4 })], null, { rsvV: 1, cash: 20000, living: 3600, emergencyMonths: 6, inflation: 3, jobs: [{ id: 'j', name: 'Job', kind: 'salary', gross: 96000, raise: 3, tax: 24, hours: 40, start: 0, end: null }] }), fb = run(SB).F.assets.b1; if (!/^Not possible: needs/.test(fb.reasons[0].text)) bad.push('cash shortfall wording ' + fb.reasons[0].text);
      const APP = require('fs').readFileSync(require('path').join(__dirname, '../../v4/app.js'), 'utf8'); if (!/tlBlocked/.test(APP) || !/tl-blocked/.test(APP) || !/Lender rule not met/.test(APP)) bad.push('app: Timeline / verdict wording not wired');
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L12.B6': { name: 'A6 "What needs to change" has one-click Apply data: rent, price and down-payment changes carry apply {key, value}; alternatives (a bigger down payment, switch loan) are offered for a DSCR fail; applying the rent or the down payment makes the DSCR reach the minimum; the app has NO Apply buttons (BUY1 removed them; was: has the Apply buttons)', fn: () => {
      const bad = [], S = mk([elm({ rent: 1500, dp: 20, price: 300000 })]), { pl, f } = run(S), sf = E.shortfall(S, pl, f, 'e1'), by = (id) => sf.changes.find((c) => c.id === id);
      if (!by('rent') || !by('rent').apply) bad.push('rent has no apply'); if (!by('dp') || !by('dp').apply) bad.push('no down-payment alternative'); if (!by('switchloan') && !by('loan')) bad.push('no switch-loan alternative');
      [['rent', (h, v) => { h.rent = v; }], ['dp', (h, v) => { h.dp = v; }]].forEach(([id, set]) => { const c = by(id); if (!c || !c.apply) return; const S2 = clone(S); set(S2.houses[0], c.apply.value); const n = E.normalize(S2), d = E.dscrOf(n, n.houses[0]); if (!(d.value >= d.min - 1e-9)) bad.push('applying ' + id + ' leaves DSCR ' + d.value + ' < ' + d.min); });
      const o = by('switchloan'); if (o && !o.options.every((x) => x.apply && x.apply.loan)) bad.push('switch options without apply');
      const APP = require('fs').readFileSync(require('path').join(__dirname, '../../v4/app.js'), 'utf8'); if (/data-apply=|sf-apply|\[data-apply\]/.test(APP)) bad.push('app: an Apply button is still wired'); /* BUY2 LOGGED REQUIREMENT CHANGE from BUY1 (user: the Apply button does nothing, remove it): old = the app must contain data-apply and sf-apply- ; new = the app must contain neither. The engine's apply data checks above are unchanged. */
      return { pass: !bad.length, detail: bad.join('; ') }; } },
    'L7.B7': { name: 'A7 State field per home: tax and insurance default from a cited table (Tax Foundation effective property-tax rate, all 50 states + DC; Bankrate premiums where published, null = the national average $2,470/yr scaled by price [acc-audit E-ACC-1]); they follow the state and price only while on auto, a typed value is never overwritten; no state = the US averages $225 tax / $205 insurance on $300K', fn: () => {
      if (!E.stateDefaults || !E.STATE_DEFAULTS) return { pass: false, detail: 'E.stateDefaults missing' };
      const bad = [], keys = Object.keys(E.STATE_DEFAULTS), h0 = E.newAsset('house', 'conv30', {}); if (h0.tax !== 225 || h0.ins !== 205 || h0.state !== '') bad.push('flat default / state field ' + h0.tax + '/' + h0.ins + '/' + h0.state);
      if (keys.length !== 51 || Object.keys(E.STATE_NAMES).some((k) => !E.STATE_DEFAULTS[k])) bad.push('table has ' + keys.length + ' entries, want 50 states + DC');
      keys.forEach((k) => { const d = E.STATE_DEFAULTS[k]; if (!(d.taxPct > 0.25 && d.taxPct < 2.5) || (d.insYear !== null && !(d.insYear > 500 && d.insYear < 8000))) bad.push(k + ' implausible'); });
      if (E.STATE_DEFAULTS.TX.taxPct !== 1.4 || E.STATE_DEFAULTS.NJ.taxPct !== 1.88 || E.STATE_DEFAULTS.HI.taxPct !== 0.29 || E.STATE_DEFAULTS.LA.insYear !== 6274) bad.push('spot values differ from the cited tables');
      const src = require('fs').readFileSync(require('path').join(__dirname, '../../v4/src/engine/15-state-defaults.js'), 'utf8'); if (!/taxfoundation\.org/.test(src) || !/bankrate\.com/.test(src) || !/Calendar Year 2024/.test(src)) bad.push('source / year not cited');
      const t = E.newAsset('house', 'conv30', { state: 'TX', price: 400000 }), d = E.stateDefaults('TX', 400000); if (!(t.tax === 465 && d.tax === 465 && t.ins === 275 && d.ins === 275)) bad.push('TX tax/ins ' + t.tax + '/' + t.ins + ' (table ' + d.tax + '/' + d.ins + '), want 465/275'); /* sourced: TX 1.40% x 400,000 / 12 = 466.7 -> 465 (nearest $5); TX has no published premium, so the Bankrate national $2,470/yr x 400/300 / 12 = 274.4 -> 275 */
      const ga = E.stateDefaults('GA', 300000); if (!ga || ga.ins !== 205) bad.push('national premium for a state with no figure at $300K ' + (ga && ga.ins) + ', want 205 = 2,470 / 12 -> nearest $5'); /* acc-audit: pins the Bankrate $2,470 directly */
      const la = E.newAsset('house', 'conv30', { state: 'LA', price: 300000 }); if (la.ins !== 525) bad.push('LA ins ' + la.ins);
      const ty = E.newAsset('house', 'conv30', { state: 'TX', price: 400000, tax: 123 }); if (ty.tax !== 123) bad.push('typed tax overwritten');
      const au = E.newAsset('house', 'conv30', { state: 'TX', price: 400000 }); au.price = 200000; E.applyStateDefaults(au); if (au.tax !== E.stateDefaults('TX', 200000).tax) bad.push('auto tax does not follow the price'); au.taxAuto = false; au.price = 800000; E.applyStateDefaults(au); if (au.tax === E.stateDefaults('TX', 800000).tax) bad.push('typed (non-auto) tax was overwritten');
      return { pass: !bad.length, detail: bad.join('; ') }; } },
  };
};
if (require.main === module) { const E = require(process.argv[2]); const c = exports.checks(E); Object.keys(c).forEach((k) => { let r; try { r = c[k].fn(); } catch (e) { r = { pass: false, detail: 'CRASH ' + e.message }; } console.log(k, r.pass ? 'PASS' : 'FAIL', r.detail); }); }
