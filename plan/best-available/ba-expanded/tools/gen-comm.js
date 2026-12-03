// Commercial cards: net-lease single tenants, multi-tenant retail, office, industrial, storage,
// mobile home and RV parks, mixed-use and other income property. All on the commercial bank
// 25-year loan, with the down payment that brings DSCR to the bank's 1.25, as the original 7 do.
'use strict';
const C = require('./gen-common.js');

// Markets. pm = price vs baseline, cap = cap-rate shift in points vs a secondary market. Estimates.
const CMK = [
  { id: 'kennesaw', name: 'Kennesaw, GA', pm: 1.1, cap: -0.25 },
  { id: 'atlsub', name: 'Atlanta suburbs (Gwinnett and Cherokee)', pm: 1.15, cap: -0.35 },
  { id: 'ruralga', name: 'a rural Georgia county seat', pm: 0.7, cap: 0.9 },
  { id: 'macon', name: 'Macon, GA', pm: 0.8, cap: 0.5 },
  { id: 'savannah', name: 'Savannah, GA', pm: 1.05, cap: -0.1 },
  { id: 'chatt', name: 'Chattanooga, TN', pm: 1.0, cap: 0 },
  { id: 'knox', name: 'Knoxville, TN', pm: 1.0, cap: 0 },
  { id: 'bham', name: 'Birmingham, AL', pm: 0.85, cap: 0.4 },
  { id: 'hsv', name: 'Huntsville, AL', pm: 1.0, cap: 0.1 },
  { id: 'gville', name: 'Greenville, SC', pm: 1.0, cap: 0 },
  { id: 'charlotte', name: 'Charlotte, NC', pm: 1.2, cap: -0.4 },
  { id: 'jax', name: 'Jacksonville, FL', pm: 1.05, cap: -0.1 },
  { id: 'satx', name: 'San Antonio, TX', pm: 1.0, cap: 0.1 },
  { id: 'cbus', name: 'Columbus, OH', pm: 0.95, cap: 0.1 },
  { id: 'indy', name: 'Indianapolis, IN', pm: 0.9, cap: 0.25 },
  { id: 'kc', name: 'Kansas City, MO', pm: 0.9, cap: 0.25 },
  { id: 'lou', name: 'Louisville, KY', pm: 0.85, cap: 0.35 },
  { id: 'tulsa', name: 'Tulsa, OK', pm: 0.8, cap: 0.5 },
  { id: 'memphis', name: 'Memphis, TN', pm: 0.8, cap: 0.6 },
  { id: 'smalltx', name: 'a small Texas town', pm: 0.7, cap: 0.9 },
];

// Net-lease single tenants (tenant pays tax, insurance and upkeep: nnn 100).
// cap = typical cap rate in a secondary market, late 2026 (estimate).
const NNN = [
  { id: 'dollar', name: 'Dollar store', base: 1600000, cap: 7.1 },
  { id: 'autoparts', name: 'Auto parts store', base: 1700000, cap: 6.8 },
  { id: 'qsr', name: 'Quick-service restaurant', base: 2000000, cap: 6.3 },
  { id: 'coffee', name: 'Drive-thru coffee', base: 1900000, cap: 6.1 },
  { id: 'pharmacy', name: 'Pharmacy', base: 4500000, cap: 6.8 },
  { id: 'tire', name: 'Tire and auto service', base: 1500000, cap: 7.3 },
  { id: 'dialysis', name: 'Dialysis clinic', base: 2800000, cap: 6.9 },
  { id: 'urgent', name: 'Urgent care clinic', base: 2600000, cap: 7.0 },
  { id: 'daycarebldg', name: 'Childcare building', base: 2200000, cap: 7.6 },
  { id: 'gym', name: 'Fitness gym building', base: 3200000, cap: 7.7 },
  { id: 'casual', name: 'Casual dining restaurant', base: 2400000, cap: 7.3 },
  { id: 'vet', name: 'Veterinary clinic', base: 1400000, cap: 7.2 },
  { id: 'cstore', name: 'Convenience store with fuel', base: 3000000, cap: 6.5 },
  { id: 'rental', name: 'Equipment rental branch', base: 2000000, cap: 7.5 },
  { id: 'bank', name: 'Bank branch', base: 2300000, cap: 6.3 },
  { id: 'carwashnl', name: 'Express car wash (leased to an operator)', base: 3500000, cap: 6.6 },
  { id: 'dental', name: 'Dental office', base: 1300000, cap: 7.2 },
  { id: 'paint', name: 'Paint store', base: 1350000, cap: 6.9 },
];
// Lease term left changes the price: a long lease sells at a lower cap rate.
const TERMS = [
  { id: 'long', label: '15 years left on the lease', cap: -0.35 },
  { id: 'mid', label: '8 years left on the lease', cap: 0 },
  { id: 'short', label: '3 years left on the lease', cap: 0.75 },
];

// Multi-tenant on net leases (nnn 100), cap as above.
const MT = [
  { id: 'retail2', name: 'Two-tenant retail building', base: 1100000, cap: 8.3 },
  { id: 'strip4', name: 'Four-unit strip center', base: 2200000, cap: 8.0 },
  { id: 'strip8', name: 'Eight-unit neighborhood strip center', base: 4200000, cap: 7.9 },
  { id: 'shadow', name: 'Strip center beside a grocery anchor', base: 6500000, cap: 7.6 },
  { id: 'medcondo', name: 'Medical office condo', base: 950000, cap: 7.8 },
  { id: 'medoffice', name: 'Two-story medical office building', base: 3400000, cap: 7.6 },
  { id: 'flex', name: 'Flex office-warehouse', base: 1800000, cap: 7.8 },
  { id: 'whse', name: 'Small warehouse', base: 1500000, cap: 7.5 },
  { id: 'bays', name: 'Contractor shop bays, 6 units', base: 1200000, cap: 8.4 },
  { id: 'lightind', name: 'Light industrial building', base: 3800000, cap: 7.2 },
  { id: 'cold', name: 'Cold storage building', base: 5000000, cap: 7.0 },
  { id: 'ios', name: 'Truck parking and outdoor storage yard', base: 2100000, cap: 7.4 },
  { id: 'indcondo', name: 'Industrial condo unit', base: 650000, cap: 7.6 },
  { id: 'proffice', name: 'Professional office building, 6 suites', base: 1600000, cap: 8.6 },
];
const OCC = [
  { id: 'full', label: 'fully leased', rf: 1, pf: 1 },
  { id: 'gap', label: 'one space vacant', rf: 0.85, pf: 0.87 },
];

// Gross income property: you pay tax, insurance and running costs (nnn 0). Shares of price a month.
const GROSS = [
  { id: 'storage', name: 'Self-storage, 300 units', base: 2400000, inc: 0.0125, tax: 0.00092, ins: 0.00025, other: 0.0027 },
  { id: 'storagecc', name: 'Climate-controlled self-storage', base: 4200000, inc: 0.0118, tax: 0.0009, ins: 0.00025, other: 0.0026 },
  { id: 'boatrv', name: 'Boat and RV storage lot', base: 1400000, inc: 0.0115, tax: 0.0007, ins: 0.0002, other: 0.0016 },
  { id: 'mhp40', name: 'Mobile home park, 40 lots', base: 1500000, inc: 0.012, tax: 0.0006, ins: 0.00027, other: 0.00287 },
  { id: 'mhp90', name: 'Mobile home park, 90 lots', base: 3600000, inc: 0.0116, tax: 0.0006, ins: 0.00027, other: 0.0027 },
  { id: 'mhp20', name: 'Mobile home park, 20 lots', base: 650000, inc: 0.0128, tax: 0.0006, ins: 0.0003, other: 0.0031 },
  { id: 'rvpark', name: 'RV park with monthly sites', base: 1800000, inc: 0.0122, tax: 0.0007, ins: 0.0003, other: 0.0031 },
  { id: 'mixed', name: 'Mixed-use, shops below apartments', base: 1200000, inc: 0.0096, tax: 0.00075, ins: 0.00029, other: 0.00092 },
  { id: 'salon', name: 'Salon suites, 20 rooms', base: 1300000, inc: 0.0135, tax: 0.0008, ins: 0.0003, other: 0.0032 },
  { id: 'execsuite', name: 'Executive office suites', base: 2000000, inc: 0.0122, tax: 0.0009, ins: 0.0003, other: 0.0028 },
  { id: 'oldoffice', name: 'Older office building on gross leases', base: 2500000, inc: 0.0112, tax: 0.001, ins: 0.0003, other: 0.0022 },
  { id: 'parking', name: 'Downtown surface parking lot', base: 1600000, inc: 0.0085, tax: 0.0009, ins: 0.0001, other: 0.0004 },
  { id: 'billboard', name: 'Land with billboard and cell tower leases', base: 900000, inc: 0.0086, tax: 0.0004, ins: 0.0001, other: 0.0001 },
  { id: 'church', name: 'Former church leased to a school', base: 1700000, inc: 0.0092, tax: 0.0003, ins: 0.0003, other: 0.0006 },
];

const SIZES = [
  { id: 's', label: 'Smaller', f: 0.6 },
  { id: 'm', label: '', f: 1 },
  { id: 'l', label: 'Larger', f: 1.8 },
];

function finish(c, e, why, basis, tags, group, key) {
  c.tier = C.tierOf(e.cashIn);
  c.tags = tags; c.why = why; c.basis = basis; c._e = e; c._group = group; c._key = key;
  return c;
}

function build() {
  const out = [];
  let mi = 0;
  const nextMarkets = k => { const r = []; for (let i = 0; i < k; i++) r.push(CMK[(mi++) % CMK.length]); return r; };
  for (const a of NNN) for (const t of TERMS) for (const s of SIZES) for (const m of nextMarkets(4)) {
    const cap = a.cap + t.cap + m.cap;
    const price = C.r5k(a.base * s.f * m.pm);
    const rent = C.r25(price * cap / 100 / 12);
    const c = { id: '', cat: 'commercial', tier: 1, name: '', loanId: 'comm25', f: { price, rent, tax: 0, ins: 0, hoa: 0, nnn: 100 } };
    const e = C.fitDown(c, 25, 60, 1);
    const key = `${a.id}/${t.id}/${s.id}/${m.id}`;
    if (!e) { out.push({ dropped: true, why: key, cat: 'commercial' }); continue; }
    if (c.f.dp === 25) delete c.f.dp;
    c.name = `${s.label ? s.label + ' ' + a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name}, net lease, ${t.label.split(' left')[0]} left, ${m.name.replace(/^a /, '')}`;
    c.id = C.slug(`c-${a.id}-${t.id}-${s.id}-${m.id}`);
    out.push(finish(c, e,
      `One tenant pays the rent plus tax, insurance and upkeep, with ${t.label}; listed at about a ${cap.toFixed(1)}% cap rate.` + (t.id === 'short' ? ' A renewal or a new tenant is the risk, so it sells cheaper.' : t.id === 'long' ? ' The long lease makes it steady but pricier.' : ''),
      `Price and rent are typical for this kind of tenant in ${m.name}, estimated for late 2026, not a listing.` + (c.f.dp ? ` ${c.f.dp}% down brings DSCR to the bank's 1.25.` : ''),
      { kind: 'net-lease', strategy: 'net-lease', condition: t.id + '-lease', size: s.id, market: m.id, region: m.name, live: false, work: 'hands-off' }, 'nnn-' + a.id, key));
  }
  for (const a of MT) for (const o of OCC) for (const s of SIZES) for (const m of nextMarkets(3)) {
    const cap = a.cap + m.cap;
    const price = C.r5k(a.base * s.f * m.pm * o.pf);
    const rent = C.r25(a.base * s.f * m.pm * cap / 100 / 12 * o.rf);
    const c = { id: '', cat: 'commercial', tier: 1, name: '', loanId: 'comm25', f: { price, rent, tax: 0, ins: 0, hoa: 0, nnn: 100 } };
    const e = C.fitDown(c, 25, 60, 1);
    const key = `${a.id}/${o.id}/${s.id}/${m.id}`;
    if (!e) { out.push({ dropped: true, why: key, cat: 'commercial' }); continue; }
    if (c.f.dp === 25) delete c.f.dp;
    c.name = `${s.label ? s.label + ' ' + a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name}, ${o.label}, ${m.name.replace(/^a /, '')}`;
    c.id = C.slug(`c-${a.id}-${o.id}-${s.id}-${m.id}`);
    out.push(finish(c, e,
      `Several tenants on net leases share the costs, so one leaving doesn't stop the income; about a ${cap.toFixed(1)}% cap rate when full.` + (o.id === 'gap' ? ' One space is empty, priced in, so leasing it lifts rent about 15%.' : ''),
      `Price and rents are typical for this kind of building in ${m.name}, estimated for late 2026.` + (c.f.dp ? ` ${c.f.dp}% down brings DSCR to the bank's 1.25.` : ''),
      { kind: 'multi-tenant', strategy: 'net-lease', condition: o.id === 'gap' ? 'lease-up' : 'stabilized', size: s.id, market: m.id, region: m.name, live: false, work: o.id === 'gap' ? 'some' : 'hands-off' }, 'mt-' + a.id, key));
  }
  for (const a of GROSS) for (const s of SIZES) for (const m of nextMarkets(5)) {
    const price = C.r5k(a.base * s.f * m.pm);
    const capAdj = 1 + m.cap / 8; // higher-cap markets earn more per dollar of price
    const rent = C.r25(price * a.inc * capAdj);
    const c = { id: '', cat: 'commercial', tier: 1, name: '', loanId: 'comm25', f: { price, rent, tax: C.r25(price * a.tax), ins: C.r25(price * a.ins), hoa: C.r25(price * a.other), nnn: 0 } };
    const e = C.fitDown(c, 25, 60, 1);
    const key = `${a.id}/${s.id}/${m.id}`;
    if (!e) { out.push({ dropped: true, why: key, cat: 'commercial' }); continue; }
    if (c.f.dp === 25) delete c.f.dp;
    c.name = `${s.label ? s.label + ' ' + a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name}, ${m.name.replace(/^a /, '')}`;
    c.id = C.slug(`c-${a.id}-${s.id}-${m.id}`);
    out.push(finish(c, e,
      `You collect the income and pay the running costs (about $${c.f.hoa.toLocaleString()} a month besides tax and insurance), so better management shows up straight in cash flow.`,
      `Income, tax, insurance and running costs are typical for this kind of property in ${m.name}, estimated for late 2026.` + (c.f.dp ? ` ${c.f.dp}% down brings DSCR to the bank's 1.25.` : ''),
      { kind: a.id.startsWith('mhp') || a.id === 'rvpark' ? 'park' : a.id.includes('storage') || a.id === 'boatrv' ? 'storage' : 'gross-lease', strategy: 'operate', condition: 'stabilized', size: s.id, market: m.id, region: m.name, live: false, work: 'some' }, 'gross-' + a.id, key));
  }
  return out;
}
module.exports = { build };
