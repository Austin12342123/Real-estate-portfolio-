// Multi-family cards: duplexes to fourplexes (live-in and investor), packs of houses, and 5+ unit buildings.
// Like the original 7, these carry price and total rent; the engine fills tax and insurance per unit.
'use strict';
const C = require('./gen-common.js');
const { MARKETS } = require('./gen-house.js');

const SMALL = [
  { id: 'dupsbs', name: 'side-by-side duplex', units: 2, ppu: 160000, rf: 1.03 },
  { id: 'dupud', name: 'up-and-down duplex', units: 2, ppu: 145000, rf: 1.05, old: true },
  { id: 'dupnew', name: 'new-build duplex', units: 2, ppu: 190000, rf: 0.94, noDated: true },
  { id: 'tri', name: 'triplex', units: 3, ppu: 135000, rf: 1.05 },
  { id: 'trivic', name: 'triplex in a converted Victorian', units: 3, ppu: 120000, rf: 1.07, old: true },
  { id: 'quad', name: 'fourplex', units: 4, ppu: 125000, rf: 1.06 },
  { id: 'quadth', name: 'townhome-style fourplex', units: 4, ppu: 150000, rf: 0.99 },
  { id: 'quadbrick', name: '1960s brick fourplex', units: 4, ppu: 105000, rf: 1.1 },
  { id: 'dup2bed', name: 'brick duplex of two 2-beds', units: 2, ppu: 105000, rf: 1.12 },
  { id: 'dupgarage', name: 'house with a garage apartment', units: 2, ppu: 115000, rf: 1.1 },
  { id: 'tri70s', name: '1970s triplex of 2-beds', units: 3, ppu: 95000, rf: 1.12 },
  { id: 'quad80s', name: '1980s fourplex of 2-beds', units: 4, ppu: 92000, rf: 1.13 },
];
const LIVE_LOANS = { renovated: ['mfFha', 'mfConvOO', 'mfVa'], dated: ['mfK203', 'mfConvOO', 'mfFha'] };
const INV_LOANS = ['mfDscr', 'mfConvInv'];

const PACKS = [
  { id: 'packsfr', name: 'houses', ppu: 165000, rf: 1.0 },
  { id: 'packs8', name: 'Section 8 houses', ppu: 140000, rf: 1.13, sec8: true },
  { id: 'packbtr', name: 'new build-to-rent houses', ppu: 255000, rf: 0.9 },
  { id: 'packsmall', name: '2-bed starter houses', ppu: 120000, rf: 1.08 },
];
const PACK_N = [4, 5, 6, 8, 10, 12];

// Building markets. pm = price per unit vs baseline, adj = rent-to-price vs baseline. Estimates, late 2026.
const BMARKETS = [
  { id: 'marietta', name: 'Marietta and Smyrna, GA', pm: 1.25, adj: 0.95 },
  { id: 'macon', name: 'Macon, GA', pm: 0.7, adj: 1.12 },
  { id: 'augusta', name: 'Augusta, GA', pm: 0.75, adj: 1.1 },
  { id: 'savannahb', name: 'Savannah, GA', pm: 1.05, adj: 0.98 },
  { id: 'chatt', name: 'Chattanooga, TN', pm: 1.0, adj: 1.0 },
  { id: 'knox', name: 'Knoxville, TN', pm: 0.95, adj: 1.0 },
  { id: 'nash', name: 'Nashville suburbs, TN', pm: 1.35, adj: 0.9 },
  { id: 'memphis', name: 'Memphis, TN', pm: 0.65, adj: 1.15 },
  { id: 'bham', name: 'Birmingham, AL', pm: 0.75, adj: 1.1 },
  { id: 'hsv', name: 'Huntsville, AL', pm: 0.95, adj: 1.0 },
  { id: 'charlotte', name: 'Charlotte, NC', pm: 1.2, adj: 0.94 },
  { id: 'raleigh', name: 'Raleigh, NC', pm: 1.25, adj: 0.92 },
  { id: 'gville', name: 'Greenville, SC', pm: 0.95, adj: 1.0 },
  { id: 'jax', name: 'Jacksonville, FL', pm: 1.0, adj: 1.0 },
  { id: 'satx', name: 'San Antonio, TX', pm: 0.9, adj: 1.0 },
  { id: 'hou', name: 'Houston suburbs, TX', pm: 0.95, adj: 1.0 },
  { id: 'dfw', name: 'Dallas-Fort Worth suburbs, TX', pm: 1.15, adj: 0.95 },
  { id: 'indy', name: 'Indianapolis, IN', pm: 0.8, adj: 1.05 },
  { id: 'cbus', name: 'Columbus, OH', pm: 0.95, adj: 1.0 },
  { id: 'cle', name: 'Cleveland, OH', pm: 0.65, adj: 1.12 },
  { id: 'kc', name: 'Kansas City, MO', pm: 0.85, adj: 1.04 },
  { id: 'lou', name: 'Louisville, KY', pm: 0.8, adj: 1.05 },
  { id: 'tulsa', name: 'Tulsa, OK', pm: 0.65, adj: 1.12 },
  { id: 'lr', name: 'Little Rock, AR', pm: 0.65, adj: 1.1 },
  { id: 'wichita', name: 'Wichita, KS', pm: 0.65, adj: 1.1 },
];
const CLASSES = [
  { id: 'C', label: '1970s walk-up apartments', ppu: 80000, rr: 0.0130 },
  { id: 'B', label: '1990s garden apartments', ppu: 120000, rr: 0.0108 },
  { id: 'A', label: '2010s apartments', ppu: 170000, rr: 0.0090 },
];
const SPECIAL = [
  { id: 'student', label: 'student apartments by the bed', ppu: 115000, rr: 0.0118, mk: ['athens', 'tusc', 'statesboro', 'knox', 'cbus', 'gville'] },
  { id: 'senior', label: '55+ senior apartments', ppu: 125000, rr: 0.0104 },
  { id: 'sec8', label: 'Section 8 contract apartments', ppu: 75000, rr: 0.0138 },
  { id: 'rural', label: 'small-town apartments', ppu: 60000, rr: 0.0142, small: true },
];
const SIZES = [5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 60, 80, 100, 120, 150, 200, 250, 300];
function bLoans(n) {
  if (n <= 12) return ['mfBank5', 'mfBank10'];
  if (n < 50) return ['mfBank10', 'mfSbl', 'mfBank5'];
  return ['mfAgency', 'mfHud', 'mfCmbs', 'mfSbl'];
}
const LOAN_NAME = { mfFha: 'FHA', mfConvOO: 'conventional 5% down', mfVa: 'VA (no down payment)', mfK203: 'FHA 203(k) with the rehab inside the loan', mfDscr: 'DSCR loan', mfConvInv: 'conventional investor loan', mfBlanket: 'one blanket loan', mfBank5: 'bank loan, 5-year term', mfBank10: 'bank loan, 10-year term', mfSbl: 'agency small-balance loan', mfAgency: 'Fannie or Freddie loan', mfHud: 'HUD 223(f) loan', mfCmbs: 'CMBS loan' };

function build() {
  const out = [];
  let seq = 0;
  const allMarkets = MARKETS;
  // Small multi, live-in and investor.
  for (const a of SMALL) for (const m of allMarkets) {
    if (a.old && !m.old && !['cobb', 'augusta', 'macon', 'chatt', 'lou', 'kc'].includes(m.id)) continue;
    for (const strat of ['live', 'investor']) for (const cond of ['renovated', 'dated']) {
      if (a.noDated && cond === 'dated') continue;
      const pf = cond === 'dated' ? 0.88 : 1, rfc = cond === 'dated' ? 0.92 : 1;
      const price = C.r5k(a.units * a.ppu * m.pm * pf);
      const rent = C.r25(a.units * a.ppu * m.pm * m.rr * 1.05 * a.rf * rfc);
      const loans = strat === 'live' ? LIVE_LOANS[cond] : INV_LOANS;
      const rot = seq++ % loans.length; const order = loans.slice(rot).concat(loans.slice(0, rot));
      let card = null, e = null;
      for (const loanId of order) {
        const c = { id: '', cat: 'multi', tier: 1, name: '', loanId, units: a.units, pack: false, f: { price, rent } };
        if (['mfDscr', 'mfConvInv'].includes(loanId)) { e = C.fitDown(c, 25, 45, 5); if (e && c.f.dp === 25) delete c.f.dp; }
        else if (loanId === 'mfConvOO') { e = C.fitDown(c, 5, 25, 5); if (e && c.f.dp === 5) delete c.f.dp; }
        else { e = C.evalCard(c); if (!e.ok) e = null; }
        if (e) { card = c; break; }
      }
      const key = `${a.id}/${m.id}/${strat}/${cond}`;
      if (!card) { out.push({ dropped: true, why: key, cat: 'multi' }); continue; }
      const nm = a.name.charAt(0).toUpperCase() + a.name.slice(1);
      card.name = strat === 'live' ? `${cond === 'dated' ? 'Dated ' + a.name : nm}, live in one unit, ${m.short}` : `${cond === 'dated' ? 'Dated ' + a.name + ' with below-market rents' : 'Investor ' + a.name}, ${m.short}`;
      card.id = C.slug(`m-${a.id}-${m.id}-${strat}-${cond}`);
      card.tier = C.tierOf(e.cashIn, cond === 'dated' ? 1 : 0);
      card.tags = { kind: a.units + '-unit', strategy: strat === 'live' ? 'house-hack' : 'long-term', condition: cond, market: m.id, region: m.name, live: strat === 'live', work: strat === 'live' || cond === 'dated' ? 'hands-on' : 'some' };
      card.why = (strat === 'live'
        ? `You live in one of the ${a.units} units and the others pay most of the loan, on ${LOAN_NAME[card.loanId]}.`
        : `${a.units} rents under one roof in ${m.short} on a ${LOAN_NAME[card.loanId]}.`) +
        (cond === 'dated' ? ' Units are dated and rented about 8% under market, so updates as leases turn over lift rent.' : '') +
        (card.loanId === 'mfVa' ? ' Needs VA eligibility.' : '');
      card.basis = `Price about ${C.money(price / a.units)} a unit and rent about $${C.r25(rent / a.units).toLocaleString()} a unit, typical for this kind of building in ${m.name}, estimated for late 2026; the app fills tax and insurance per unit.` + (card.f.dp ? ` ${card.f.dp}% down so it meets the loan's test.` : '');
      card._e = e; card._group = 'small-' + strat; card._key = key;
      out.push(card);
    }
  }
  // Packs of houses on a blanket loan.
  for (const p of PACKS) for (const n of PACK_N) for (const m of allMarkets) {
    const price = C.r5k(n * p.ppu * m.pm);
    const rent = C.r25(n * p.ppu * m.pm * m.rr * p.rf);
    const c = { id: '', cat: 'multi', tier: 1, name: '', loanId: 'mfBlanket', units: n, pack: true, f: { price, rent } };
    const e = C.fitDown(c, 25, 45, 5);
    const key = `${p.id}/${n}/${m.id}`;
    if (!e) { out.push({ dropped: true, why: key, cat: 'multi' }); continue; }
    if (c.f.dp === 25) delete c.f.dp;
    c.name = `Pack of ${n} ${p.name}, ${m.short}`;
    c.id = C.slug(`m-pack-${p.id}-${n}-${m.id}`);
    c.tier = C.tierOf(e.cashIn);
    c.tags = { kind: 'pack', strategy: p.sec8 ? 'section8' : 'long-term', condition: p.id === 'packbtr' ? 'new' : 'renovated', market: m.id, region: m.name, live: false, work: n >= 8 ? 'hands-off' : 'some' };
    c.why = `${n} separate houses in ${m.short} bought together on one blanket loan, so one closing and one payment.` + (p.sec8 ? ' Housing vouchers pay most of each rent.' : '') + (p.id === 'packbtr' ? ' New builds keep repairs low for years.' : '');
    c.basis = `About ${C.money(price / n)} a house and $${C.r25(rent / n).toLocaleString()} rent each, typical in ${m.name}, estimated for late 2026.` + (c.f.dp ? ` ${c.f.dp}% down so it meets the blanket lender's 1.15 DSCR.` : '');
    c._e = e; c._group = 'pack'; c._key = key;
    out.push(c);
  }
  // 5+ unit buildings.
  const bldgTypes = CLASSES.map(k => ({ ...k, group: 'bldg-' + k.id })).concat(SPECIAL.map(k => ({ ...k, group: 'bldg-' + k.id })));
  const studentMarkets = MARKETS.filter(m => m.college).map(m => ({ id: m.id, name: m.name, pm: m.pm * 1.0, adj: 1.0 }));
  for (const k of bldgTypes) {
    const mks = k.id === 'student' ? studentMarkets.concat(BMARKETS.filter(b => k.mk.includes(b.id))) : BMARKETS;
    for (const m of mks) for (const n of SIZES) {
      if (k.small && n > 40) continue;
      if (k.id === 'senior' && n < 20) continue;
      const price = C.r5k(n * k.ppu * m.pm);
      const rent = C.r25(n * k.ppu * m.pm * k.rr * m.adj);
      const loans = bLoans(n); const rot = seq++ % loans.length; const order = loans.slice(rot).concat(loans.slice(0, rot));
      let card = null, e = null;
      for (const loanId of order) {
        const c = { id: '', cat: 'multi', tier: 1, name: '', loanId, units: n, pack: false, f: { price, rent } };
        e = C.fitDown(c, 25, 40, 5);
        if (e) { if (c.f.dp === 25) delete c.f.dp; card = c; break; }
      }
      const key = `${k.id}/${n}/${m.id}`;
      if (!card) { out.push({ dropped: true, why: key, cat: 'multi' }); continue; }
      card.name = `${n}-unit ${k.label}, ${m.name.replace(/, [A-Z]{2}$/, '')}`;
      card.id = C.slug(`m-${k.id}-${n}-${m.id}`);
      card.tier = C.tierOf(e.cashIn);
      card.tags = { kind: n < 50 ? 'small-building' : 'large-building', strategy: k.id === 'sec8' ? 'section8' : k.id === 'student' ? 'student' : k.id === 'senior' ? 'senior' : 'long-term', condition: k.id === 'A' ? 'newer' : k.id === 'C' || k.id === 'sec8' || k.id === 'rural' ? 'older' : 'renovated', class: ['A', 'B', 'C'].includes(k.id) ? k.id : null, market: m.id, region: m.name, live: false, work: n >= 50 ? 'hands-off' : 'some' };
      card.why = `${n} units in ${m.name} on a ${LOAN_NAME[card.loanId]}.` + {
        C: ' Older, simpler units rent at a higher share of price; expect more turnover and repairs.',
        B: ' Middle-of-the-market units with steady demand.',
        A: ' Newer units with lower repairs and higher-income renters, at a lower rent-to-price.',
        student: ' Leased by the bed for the school year, with parent guarantors.',
        senior: ' Residents 55 and up tend to stay longer, so turnover is low.',
        sec8: ' A housing contract pays most of each rent on time.',
        rural: ' Few competing buildings in a small town keep it full.',
      }[k.id];
      card.basis = `About ${C.money(price / n)} a unit and $${C.r25(rent / n).toLocaleString()} rent a unit, typical for this class in ${m.name}, estimated for late 2026; the app fills tax and insurance per unit.` + (card.f.dp ? ` ${card.f.dp}% down so it meets the lender's 1.25 DSCR.` : '') + (['mfAgency', 'mfSbl', 'mfHud', 'mfCmbs'].includes(card.loanId) ? ' The lender also checks your net worth and cash after closing.' : '');
      card._e = e; card._group = k.group; card._key = key;
      out.push(card);
    }
  }
  return out;
}
module.exports = { build };
