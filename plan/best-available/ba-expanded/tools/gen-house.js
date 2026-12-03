// House cards: single homes, condos, townhomes, room rentals, house hacks, mid-term and short-term rentals.
'use strict';
const C = require('./gen-common.js');

// Long-term rental markets. pm = price level vs an Atlanta-exurb baseline, rr = typical monthly rent
// as a share of price for a plain 3-bed, tax and ins = yearly share of price. All are estimates of
// late-2026 levels, not listings.
const MARKETS = [
  { id: 'cobb', name: 'Kennesaw and Cobb County, GA', short: 'Kennesaw GA', pm: 1.2, rr: 0.0079, tax: 0.0095, ins: 0.0045, college: 'Kennesaw State', medical: true },
  { id: 'paulding', name: 'Atlanta exurbs (Paulding and Bartow, GA)', short: 'Atlanta exurbs', pm: 1.0, rr: 0.0084, tax: 0.009, ins: 0.0045 },
  { id: 'macon', name: 'Macon and Warner Robins, GA', short: 'Macon GA', pm: 0.62, rr: 0.0105, tax: 0.0125, ins: 0.005, base: 'Robins Air Force Base', medical: true },
  { id: 'augusta', name: 'Augusta, GA', short: 'Augusta GA', pm: 0.66, rr: 0.0100, tax: 0.011, ins: 0.005, base: 'Fort Eisenhower', medical: true },
  { id: 'columbusga', name: 'Columbus, GA', short: 'Columbus GA', pm: 0.6, rr: 0.0105, tax: 0.012, ins: 0.005, base: 'Fort Moore' },
  { id: 'athens', name: 'Athens, GA', short: 'Athens GA', pm: 0.95, rr: 0.0088, tax: 0.0095, ins: 0.0045, college: 'UGA' },
  { id: 'statesboro', name: 'Statesboro, GA', short: 'Statesboro GA', pm: 0.7, rr: 0.0105, tax: 0.011, ins: 0.005, college: 'Georgia Southern' },
  { id: 'chatt', name: 'Chattanooga, TN', short: 'Chattanooga TN', pm: 0.92, rr: 0.0085, tax: 0.0075, ins: 0.0045, medical: true },
  { id: 'bham', name: 'Birmingham, AL', short: 'Birmingham AL', pm: 0.62, rr: 0.0105, tax: 0.006, ins: 0.006, medical: true, college: 'UAB' },
  { id: 'hsv', name: 'Huntsville, AL', short: 'Huntsville AL', pm: 0.88, rr: 0.0086, tax: 0.005, ins: 0.005, base: 'Redstone Arsenal' },
  { id: 'tusc', name: 'Tuscaloosa, AL', short: 'Tuscaloosa AL', pm: 0.8, rr: 0.0095, tax: 0.005, ins: 0.006, college: 'Alabama' },
  { id: 'memphis', name: 'Memphis, TN', short: 'Memphis TN', pm: 0.55, rr: 0.0115, tax: 0.013, ins: 0.006, medical: true },
  { id: 'indy', name: 'Indianapolis, IN', short: 'Indianapolis IN', pm: 0.72, rr: 0.0098, tax: 0.0095, ins: 0.004, medical: true },
  { id: 'cle', name: 'Cleveland suburbs, OH', short: 'Cleveland OH', pm: 0.6, rr: 0.0108, tax: 0.019, ins: 0.0035, medical: true },
  { id: 'kc', name: 'Kansas City, MO', short: 'Kansas City MO', pm: 0.78, rr: 0.0094, tax: 0.013, ins: 0.0055 },
  { id: 'satx', name: 'San Antonio, TX', short: 'San Antonio TX', pm: 0.82, rr: 0.0090, tax: 0.021, ins: 0.0075, base: 'Joint Base San Antonio', medical: true, warm: true },
  { id: 'jax', name: 'Jacksonville, FL', short: 'Jacksonville FL', pm: 0.98, rr: 0.0085, tax: 0.0105, ins: 0.010, base: 'NAS Jacksonville', warm: true },
  { id: 'cola', name: 'Columbia, SC', short: 'Columbia SC', pm: 0.76, rr: 0.0095, tax: 0.0065, ins: 0.0055, college: 'South Carolina', base: 'Fort Jackson' },
  { id: 'pgh', name: 'Pittsburgh, PA', short: 'Pittsburgh PA', pm: 0.68, rr: 0.0100, tax: 0.018, ins: 0.0035, medical: true, old: true },
  { id: 'det', name: 'Detroit suburbs, MI', short: 'Detroit suburbs', pm: 0.62, rr: 0.0105, tax: 0.016, ins: 0.0045, old: true },
  { id: 'tulsa', name: 'Tulsa, OK', short: 'Tulsa OK', pm: 0.62, rr: 0.0102, tax: 0.011, ins: 0.009 },
  { id: 'okc', name: 'Oklahoma City, OK', short: 'Oklahoma City', pm: 0.66, rr: 0.0098, tax: 0.0105, ins: 0.0085, base: 'Tinker Air Force Base' },
  { id: 'stl', name: 'St. Louis, MO', short: 'St. Louis MO', pm: 0.64, rr: 0.0102, tax: 0.014, ins: 0.005, old: true, medical: true },
  { id: 'lou', name: 'Louisville, KY', short: 'Louisville KY', pm: 0.74, rr: 0.0094, tax: 0.009, ins: 0.0045, medical: true },
];

// Short-term rental markets. br = average monthly booking income as a share of price at about
// 60% occupancy; other = cleaning, utilities and supplies as a share of booking income.
const STR_MARKETS = [
  { id: 'blueridge', name: 'Blue Ridge, GA mountains', short: 'Blue Ridge GA', pm: 1.0, br: 0.0132, tax: 0.0085, ins: 0.0062, other: 0.14 },
  { id: 'smokies', name: 'Gatlinburg and Pigeon Forge, TN', short: 'Smoky Mountains TN', pm: 1.05, br: 0.0138, tax: 0.0065, ins: 0.0065, other: 0.14 },
  { id: 'helen', name: 'Helen, GA', short: 'Helen GA', pm: 0.85, br: 0.0135, tax: 0.009, ins: 0.0062, other: 0.15 },
  { id: 'lanier', name: 'Lake Lanier, GA', short: 'Lake Lanier GA', pm: 1.25, br: 0.0120, tax: 0.009, ins: 0.0055, other: 0.13 },
  { id: 'pcb', name: 'Panama City Beach, FL', short: 'Panama City Beach', pm: 1.0, br: 0.0140, tax: 0.011, ins: 0.0115, other: 0.15 },
  { id: 'gulfshores', name: 'Gulf Shores and Orange Beach, AL', short: 'Gulf Shores AL', pm: 1.1, br: 0.0136, tax: 0.0045, ins: 0.0110, other: 0.15 },
  { id: 'myrtle', name: 'Myrtle Beach, SC', short: 'Myrtle Beach SC', pm: 0.9, br: 0.0134, tax: 0.006, ins: 0.0095, other: 0.15 },
  { id: 'brokenbow', name: 'Broken Bow, OK', short: 'Broken Bow OK', pm: 0.95, br: 0.0140, tax: 0.008, ins: 0.0080, other: 0.14 },
  { id: 'branson', name: 'Branson, MO', short: 'Branson MO', pm: 0.75, br: 0.0128, tax: 0.009, ins: 0.0060, other: 0.15 },
  { id: 'ozarks', name: 'Lake of the Ozarks, MO', short: 'Lake of the Ozarks', pm: 0.95, br: 0.0126, tax: 0.009, ins: 0.0060, other: 0.13 },
  { id: 'hocking', name: 'Hocking Hills, OH', short: 'Hocking Hills OH', pm: 0.85, br: 0.0142, tax: 0.0125, ins: 0.0045, other: 0.14 },
  { id: 'savannah', name: 'Savannah, GA historic district', short: 'Savannah GA', pm: 1.3, br: 0.0118, tax: 0.0105, ins: 0.0070, other: 0.13 },
];

// Archetypes. base = price at pm 1.0 turnkey; rf = rent vs the market's plain 3-bed ratio.
const LTR = [
  { id: 'condo1', name: '1-bed condo', kind: 'condo', base: 135000, rf: 1.05, hoa: 210, insF: 0.6, conds: ['turnkey', 'cosmetic'] },
  { id: 'condo2', name: '2-bed condo', kind: 'condo', base: 175000, rf: 1.0, hoa: 240, insF: 0.6, conds: ['turnkey', 'cosmetic'] },
  { id: 'town3', name: '3-bed townhome', kind: 'townhome', base: 245000, rf: 0.98, hoa: 140, insF: 0.8, conds: ['turnkey', 'cosmetic'] },
  { id: 'ranch3', name: '3-bed brick ranch', kind: 'single', base: 255000, rf: 1.0, conds: ['turnkey', 'cosmetic', 'fixer'] },
  { id: 'bung2', name: '2-bed bungalow', kind: 'single', base: 165000, rf: 1.06, insF: 1.15, conds: ['turnkey', 'cosmetic', 'fixer'] },
  { id: 'two4', name: '4-bed two-story', kind: 'single', base: 330000, rf: 0.94, hoa: 40, conds: ['turnkey', 'cosmetic'] },
  { id: 'split4', name: '4-bed split-level', kind: 'single', base: 285000, rf: 0.97, conds: ['turnkey', 'fixer'] },
  { id: 'new3', name: '3-bed new-build', kind: 'single', base: 300000, rf: 0.92, hoa: 55, insF: 0.85, conds: ['new'] },
  { id: 'cape3', name: '3-bed Cape Cod', kind: 'single', base: 230000, rf: 1.0, insF: 1.1, conds: ['turnkey', 'cosmetic'], only: m => m.old },
  { id: 'victorian', name: 'Historic 4-bed Victorian', kind: 'single', base: 260000, rf: 0.98, insF: 1.35, conds: ['turnkey', 'fixer'], only: m => m.old },
  { id: 'mfg3', name: '3-bed manufactured home on its own lot', kind: 'manufactured', base: 150000, rf: 1.12, insF: 1.3, conds: ['turnkey'], loans: ['conv30', 'conv15'] },
  { id: 'pool3', name: '3-bed ranch with a pool', kind: 'single', base: 290000, rf: 1.0, insF: 1.2, other: 120, conds: ['turnkey'], only: m => m.warm },
  { id: 'sec8a', name: '3-bed Section 8 rental', kind: 'single', base: 175000, rf: 1.15, insF: 1.1, mgmt: 10, conds: ['turnkey', 'cosmetic'], strategy: 'section8' },
  { id: 'sec8b', name: '4-bed Section 8 rental', kind: 'single', base: 215000, rf: 1.17, insF: 1.1, mgmt: 10, conds: ['turnkey', 'fixer'], strategy: 'section8' },
  { id: 'rooms5', name: '5-bed house rented by the room', kind: 'single', base: 300000, rf: 1.32, mgmt: 12, other: 150, conds: ['turnkey', 'cosmetic'], strategy: 'rooms', only: m => m.college || m.medical },
  { id: 'student4', name: '4-bed student rental near campus', kind: 'single', base: 260000, rf: 1.25, mgmt: 10, other: 120, conds: ['turnkey', 'cosmetic'], strategy: 'student', only: m => m.college },
  { id: 'adu', name: '3-bed home with a basement apartment', kind: 'single', base: 340000, rf: 1.08, conds: ['turnkey'], strategy: 'two-rents', loans: ['conv30', 'dscr'] },
  { id: 'cottage', name: '3-bed home with a backyard cottage', kind: 'single', base: 365000, rf: 1.07, conds: ['turnkey'], strategy: 'two-rents', loans: ['conv30', 'dscr'] },
  { id: 'mtr', name: 'Furnished mid-term rental near the hospitals', kind: 'single', base: 285000, rf: 1.33, mgmt: 12, other: 450, conds: ['turnkey'], strategy: 'mid-term', only: m => m.medical },
  { id: 'mtrmil', name: 'Furnished rental for military families', kind: 'single', base: 240000, rf: 1.25, mgmt: 10, other: 350, conds: ['turnkey'], strategy: 'mid-term', only: m => m.base },
  { id: 'exec4', name: '4-bed executive rental', kind: 'single', base: 420000, rf: 0.88, hoa: 60, conds: ['turnkey'] },
  // Live-in (owner-occupied, FHA). The rent is what the other rooms bring in.
  { id: 'hack4', name: 'House hack: live in one room, rent three', kind: 'single', base: 270000, rf: 1.12, live: true, conds: ['turnkey', 'cosmetic'], strategy: 'house-hack', loans: ['fha', 'k203'], only: m => m.college || m.medical || m.base },
  { id: 'hack5', name: 'House hack: live in one room, rent four', kind: 'single', base: 310000, rf: 1.25, live: true, other: 120, conds: ['turnkey', 'fixer'], strategy: 'house-hack', loans: ['fha', 'k203'], only: m => m.college || m.medical },
  { id: 'hackadu', name: 'Live in the basement apartment, rent the house', kind: 'single', base: 330000, rf: 0.95, live: true, conds: ['turnkey'], strategy: 'house-hack', loans: ['fha'] },
];

const STR = [
  { id: 'cabin2', name: '2-bed cabin with a hot tub', base: 330000, bf: 1.0, mgmt: 20, conds: ['turnkey', 'refresh'], only: m => !m.beach },
  { id: 'aframe', name: 'A-frame cabin', base: 290000, bf: 1.06, mgmt: 20, conds: ['turnkey'], only: m => !m.beach },
  { id: 'lodge4', name: '4-bed lodge for groups', base: 560000, bf: 0.98, mgmt: 22, conds: ['turnkey', 'refresh'] },
  { id: 'tiny', name: 'Tiny home getaway', base: 165000, bf: 1.08, mgmt: 25, conds: ['turnkey'] },
  { id: 'condo2', name: '2-bed vacation condo', base: 340000, bf: 0.96, mgmt: 20, hoa: 380, conds: ['turnkey', 'refresh'] },
  { id: 'lake3', name: '3-bed house near the water', base: 450000, bf: 0.97, mgmt: 20, conds: ['turnkey'] },
  { id: 'cottage3', name: '3-bed cottage in town', base: 380000, bf: 0.99, mgmt: 20, conds: ['turnkey', 'refresh'] },
];
const BEACH = new Set(['pcb', 'gulfshores', 'myrtle']);
STR_MARKETS.forEach(m => { m.beach = BEACH.has(m.id); });

const COND = {
  turnkey: { pf: 1, label: 'Move-in-ready', capex: 0 },
  new: { pf: 1, label: 'New', capex: 0 },
  cosmetic: { pf: 0.9, label: 'Dated', capex: 0.07, months: 2 },
  fixer: { pf: 0.72, label: 'Fixer', capex: 0.18, months: 5 },
  refresh: { pf: 0.92, label: 'Tired', capex: 0.06, months: 2 },
};

function strategyOf(a) { return a.strategy || 'long-term'; }

function whyLtr(a, m, cond, card) {
  const f = card.f; const pct = (f.rent / (f.arv || f.price) * 100).toFixed(2);
  const s = strategyOf(a);
  const lead = {
    'long-term': `A ${a.kind === 'condo' ? 'low-upkeep condo' : a.kind === 'townhome' ? 'townhome' : 'house'} on a yearly lease in ${m.short}, where this kind of home rents near ${pct}% of its price a month.`,
    section8: `A housing voucher pays most of the rent on time, near or a bit over market in ${m.short}.`,
    rooms: `Renting each bedroom separately near ${m.college || 'the hospitals'} brings in about 30% more than one lease.`,
    student: `Leased by the bedroom to ${m.college} students, with parents as guarantors.`,
    'two-rents': `Two rents from one lot: the main house and the second unit lease separately.`,
    'mid-term': a.id === 'mtrmil' ? `Furnished stays of 1 to 6 months for families moving to ${m.base}.` : `Furnished 1 to 3 month stays for traveling nurses and doctors in ${m.short}.`,
    'house-hack': a.id === 'hackadu' ? `You live in the small apartment and rent the main house, so FHA's 3.5% down works.` : `You live in one bedroom and rent the rest, so FHA's 3.5% down works.`,
  }[s];
  let tail = '';
  if (cond.capex && card.f.capex) tail = ` ${cond.label === 'Fixer' ? 'A full rehab' : 'Paint, floors and fixtures'} (about ${C.money(card.f.capex)}${card.loanId === 'k203' ? ', inside the 203(k) loan' : ''}) bring it to full rent; worth about ${C.money(card.f.arv)} after.`;
  if (cond === COND.new) tail = ' New roof, systems and builder warranty keep repairs low.';
  return lead + tail;
}

function build() {
  const cands = [];
  let seq = 0;
  for (const a of LTR) {
    for (const m of MARKETS) {
      if (a.only && !a.only(m)) continue;
      for (const ck of a.conds) {
        const cond = COND[ck];
        const turnkeyPrice = a.base * m.pm;
        const price = C.r5k(turnkeyPrice * cond.pf);
        const rent = C.r25(turnkeyPrice * m.rr * a.rf);
        const f = { price, rent, tax: C.r5(price * m.tax / 12), ins: C.r5(price * m.ins * (a.insF || 1) / 12), hoa: (a.hoa || 0) + (a.other || 0) };
        if (a.mgmt) f.mgmtPct = a.mgmt;
        if (cond.capex) { f.capex = C.r1k(turnkeyPrice * cond.capex); f.capexMonths = cond.months; f.arv = C.r5k(turnkeyPrice * 1.03); }
        // Loan order rotates so the set spreads across loans.
        let loans = a.loans || ['dscr', 'conv30', 'conv15'];
        if (a.live) loans = ck === 'turnkey' ? ['fha'] : ['k203', 'fha'].filter(l => (a.loans || []).includes(l));
        const rot = seq++ % loans.length;
        const order = loans.slice(rot).concat(loans.slice(0, rot));
        let card = null, e = null;
        for (const loanId of order) {
          const c = { id: '', cat: 'house', tier: 1, name: '', loanId, f: { ...f } };
          if (loanId === 'fha' && f.capex) continue; // FHA plain: buy turnkey only
          if (loanId === 'fha' || loanId === 'k203') { delete c.f.dp; e = C.evalCard(c); if (!e.ok) e = null; }
          else e = C.fitDown(c, 25, loanId === 'dscr' ? 40 : loanId === 'conv15' ? 55 : 50, 5);
          if (e) { card = c; break; }
        }
        if (!card) { cands.push({ dropped: true, why: `${a.id}/${m.id}/${ck}`, cat: 'house' }); continue; }
        if (card.loanId === 'dscr' && card.f.dp === 25) delete card.f.dp; // catalog default
        const label = cond.label === 'Move-in-ready' ? '' : cond.label + ' ';
        card.name = `${label}${label ? a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name}, ${m.short}`;
        card.id = C.slug(`h-${a.id}-${m.id}-${ck}`);
        card.tier = C.tierOf(e.cashIn, ck === 'fixer' || strategyOf(a) === 'mid-term' ? 1 : 0);
        card.tags = { kind: a.kind, strategy: strategyOf(a), condition: ck, market: m.id, region: m.name, live: !!a.live, work: a.live || ['rooms', 'student', 'mid-term'].includes(strategyOf(a)) || ck === 'fixer' ? 'hands-on' : 'hands-off' };
        card.why = whyLtr(a, m, cond, card);
        card.basis = `Price, rent, tax (${(m.tax * 100).toFixed(2)}% a year) and insurance are typical ${m.name} figures for this home, estimated for late 2026, not a listing.` +
          (a.mgmt ? ` Management ${a.mgmt}%.` : '') + (a.other ? ` Other costs $${a.other} a month for utilities${a.id === 'pool3' ? ' and pool service' : ''}.` : '') +
          (card.f.dp ? ` ${card.f.dp}% down so it pays its own way.` : '');
        card._e = e; card._group = a.id;
        cands.push(card);
      }
    }
  }
  for (const a of STR) {
    for (const m of STR_MARKETS) {
      if (a.only && !a.only(m)) continue;
      for (const ck of a.conds) {
        const cond = COND[ck];
        const turnkeyPrice = a.base * m.pm;
        const price = C.r5k(turnkeyPrice * cond.pf);
        const rent = C.r25(turnkeyPrice * m.br * a.bf);
        const f = { price, rent, tax: C.r5(price * m.tax / 12), ins: C.r5(price * m.ins / 12), hoa: C.r25(rent * m.other) + (a.hoa || 0), mgmtPct: a.mgmt };
        if (cond.capex) { f.capex = C.r1k(turnkeyPrice * cond.capex); f.capexMonths = cond.months; f.arv = C.r5k(turnkeyPrice * 1.02); }
        const loans = seq++ % 2 ? ['dscr', 'conv30'] : ['conv30', 'dscr'];
        let card = null, e = null;
        for (const loanId of loans) {
          const c = { id: '', cat: 'house', tier: 1, name: '', loanId, f: { ...f } };
          e = C.fitDown(c, 25, loanId === 'dscr' ? 40 : 50, 5);
          if (e) { card = c; break; }
        }
        if (!card) { cands.push({ dropped: true, why: `str-${a.id}/${m.id}/${ck}`, cat: 'house' }); continue; }
        if (card.loanId === 'dscr' && card.f.dp === 25) delete card.f.dp;
        card.name = `${ck === 'refresh' ? 'Tired ' + a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name}, ${m.short}`;
        card.id = C.slug(`h-str-${a.id}-${m.id}-${ck}`);
        card.tier = C.tierOf(e.cashIn, 1);
        card.tags = { kind: 'single', strategy: 'short-term', condition: ck, market: m.id, region: m.name, live: false, work: 'some' };
        card.why = `Nightly stays in ${m.short}; income is average bookings at about 60% occupancy, after ${a.mgmt}% management and cleaning.` +
          (f.capex ? ` New furniture and finishes (about ${C.money(f.capex)}) bring it to full booking rates.` : '');
        card.basis = `Price and booking income are typical ${m.name} figures for this kind of rental, estimated for late 2026; cleaning, utilities and supplies about ${Math.round(m.other * 100)}% of bookings${a.hoa ? ` plus $${a.hoa} HOA` : ''}.` +
          (card.f.dp ? ` ${card.f.dp}% down so it pays its own way.` : '') + ' Check the local short-term rental rules before buying.';
        card._e = e; card._group = 'str-' + a.id;
        cands.push(card);
      }
    }
  }
  return cands;
}

module.exports = { build, MARKETS };
