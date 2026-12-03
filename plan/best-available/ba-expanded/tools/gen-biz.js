// Business cards. Like the original 8: revenue a month, margin (owner profit before any owner's
// wage, as a percent of revenue), rent = owner profit a month, hours a week the business takes,
// and a starting manager fee (percent of revenue) = those hours at a manager's $30 an hour.
// Lenders test DSCR after that fee (BA1f).
'use strict';
const C = require('./gen-common.js');

// rev = monthly revenue of a typical mid-size one, m = owner-profit margin %, x = price as a
// multiple of yearly owner profit, h = hours a week, re = real estate usually comes with it
// ('opt' = could go either way, 'sp' = special-purpose building, 15% down on 504),
// fr = franchise version exists, sn = small enough for a seller note. All estimates, late 2026.
const IND = [
  { id: 'coffee', name: 'Coffee shop', rev: 42000, m: 16, x: 2.4, h: 30, fr: true, re: 'opt' },
  { id: 'comclean', name: 'Commercial cleaning company', rev: 60000, m: 20, x: 3.1, h: 30 },
  { id: 'maid', name: 'Home cleaning service', rev: 35000, m: 22, x: 2.3, h: 30, fr: true, sn: true },
  { id: 'plumb', name: 'Plumbing company', rev: 120000, m: 18, x: 3.0, h: 40, re: 'opt' },
  { id: 'hvac', name: 'HVAC service company', rev: 150000, m: 18, x: 3.2, h: 40, re: 'opt' },
  { id: 'elec', name: 'Electrical contractor', rev: 130000, m: 17, x: 2.9, h: 40 },
  { id: 'roof', name: 'Roofing company', rev: 180000, m: 15, x: 2.6, h: 40 },
  { id: 'lawn', name: 'Lawn care and landscaping', rev: 45000, m: 22, x: 2.4, h: 35, sn: true },
  { id: 'pest', name: 'Pest control company', rev: 50000, m: 25, x: 3.5, h: 30, fr: true },
  { id: 'pool', name: 'Pool service route', rev: 25000, m: 35, x: 2.2, h: 30, sn: true },
  { id: 'pwash', name: 'Pressure washing service', rev: 15000, m: 35, x: 1.6, h: 25, sn: true },
  { id: 'junk', name: 'Junk removal company', rev: 40000, m: 22, x: 2.3, h: 35, fr: true },
  { id: 'moving', name: 'Local moving company', rev: 80000, m: 14, x: 2.4, h: 40, fr: true },
  { id: 'autorepair', name: 'Auto repair shop', rev: 85000, m: 20, x: 2.6, h: 45, re: 'opt', fr: true },
  { id: 'collision', name: 'Collision repair shop', rev: 120000, m: 18, x: 2.8, h: 45, re: 'opt' },
  { id: 'washx', name: 'Express car wash', rev: 95000, m: 38, x: 5.5, h: 30, re: 'sp' },
  { id: 'washss', name: 'Self-serve car wash', rev: 22000, m: 45, x: 5.2, h: 15, re: 'sp' },
  { id: 'laundry', name: 'Laundromat', rev: 28000, m: 30, x: 4.0, h: 25, re: 'opt' },
  { id: 'dryclean', name: 'Dry cleaner', rev: 30000, m: 20, x: 2.3, h: 35, sn: true },
  { id: 'vending', name: 'Vending machine route', rev: 12000, m: 30, x: 2.2, h: 20, sn: true },
  { id: 'atm', name: 'ATM route', rev: 8000, m: 45, x: 2.8, h: 10, sn: true },
  { id: 'qsr', name: 'Fast-food restaurant', rev: 140000, m: 11, x: 3.0, h: 45, fr: true, frOnly: true, re: 'opt' },
  { id: 'pizza', name: 'Pizza restaurant', rev: 70000, m: 14, x: 2.3, h: 45, fr: true },
  { id: 'sandwich', name: 'Sandwich shop', rev: 55000, m: 14, x: 2.4, h: 40, fr: true, frOnly: true },
  { id: 'restaurant', name: 'Sit-down restaurant', rev: 120000, m: 10, x: 2.0, h: 50 },
  { id: 'bar', name: 'Neighborhood bar', rev: 70000, m: 18, x: 2.4, h: 45, re: 'opt' },
  { id: 'brewery', name: 'Brewery taproom', rev: 60000, m: 15, x: 2.6, h: 40 },
  { id: 'bakery', name: 'Bakery', rev: 40000, m: 15, x: 2.2, h: 40 },
  { id: 'icecream', name: 'Ice cream shop', rev: 35000, m: 18, x: 2.3, h: 35, fr: true },
  { id: 'daycare', name: 'Childcare center', rev: 110000, m: 17, x: 3.6, h: 45, re: 'opt', fr: true },
  { id: 'tutoring', name: 'Tutoring center', rev: 40000, m: 25, x: 2.6, h: 30, fr: true },
  { id: 'salon', name: 'Hair salon', rev: 35000, m: 18, x: 1.9, h: 35, sn: true },
  { id: 'barber', name: 'Barbershop', rev: 25000, m: 22, x: 1.9, h: 30, sn: true },
  { id: 'nails', name: 'Nail salon', rev: 30000, m: 20, x: 1.9, h: 35, sn: true },
  { id: 'gym', name: 'Gym', rev: 45000, m: 20, x: 2.5, h: 35, fr: true },
  { id: 'boutique', name: 'Boutique fitness studio', rev: 50000, m: 20, x: 2.7, h: 30, fr: true, frOnly: true },
  { id: 'martial', name: 'Martial arts studio', rev: 30000, m: 28, x: 2.4, h: 30 },
  { id: 'dance', name: 'Dance studio', rev: 25000, m: 25, x: 2.1, h: 30, sn: true },
  { id: 'groom', name: 'Pet grooming shop', rev: 30000, m: 22, x: 2.3, h: 35, sn: true },
  { id: 'dogcare', name: 'Dog daycare and boarding', rev: 60000, m: 22, x: 3.0, h: 40, re: 'opt', fr: true },
  { id: 'ecom', name: 'Online store', rev: 70000, m: 22, x: 3.2, h: 30 },
  { id: 'fba', name: 'Amazon brand (sold on Amazon)', rev: 90000, m: 18, x: 3.0, h: 25 },
  { id: 'content', name: 'Content website earning ad income', rev: 15000, m: 60, x: 3.2, h: 15 },
  { id: 'saas', name: 'Small software subscription business', rev: 40000, m: 40, x: 3.8, h: 30 },
  { id: 'agency', name: 'Digital marketing agency', rev: 60000, m: 22, x: 2.5, h: 40 },
  { id: 'staffing', name: 'Staffing agency', rev: 200000, m: 8, x: 3.0, h: 40, fr: true },
  { id: 'books', name: 'Bookkeeping practice', rev: 30000, m: 35, x: 2.8, h: 30, sn: true },
  { id: 'insagency', name: 'Insurance agency book', rev: 40000, m: 35, x: 3.2, h: 30 },
  { id: 'sign', name: 'Print and sign shop', rev: 50000, m: 20, x: 2.4, h: 40, fr: true },
  { id: 'machine', name: 'Machine shop', rev: 150000, m: 18, x: 3.2, h: 45, re: 'opt' },
  { id: 'foodtruck', name: 'Food truck', rev: 20000, m: 18, x: 1.6, h: 40, sn: true },
  { id: 'liquor', name: 'Liquor store', rev: 110000, m: 10, x: 2.6, h: 50, re: 'opt' },
  { id: 'cstore', name: 'Convenience store with fuel', rev: 180000, m: 8, x: 3.2, h: 60, re: 'sp' },
  { id: 'motel', name: 'Motel, 40 rooms', rev: 90000, m: 30, x: 5.0, h: 50, re: 'sp' },
  { id: 'rvbiz', name: 'Campground with cabins', rev: 40000, m: 40, x: 5.5, h: 35, re: 'sp' },
  { id: 'minigolf', name: 'Mini golf and arcade', rev: 50000, m: 30, x: 4.2, h: 40, re: 'sp' },
  { id: 'bowling', name: 'Bowling center', rev: 80000, m: 25, x: 4.5, h: 50, re: 'sp' },
  { id: 'venue', name: 'Event venue', rev: 40000, m: 40, x: 4.5, h: 30, re: 'sp' },
  { id: 'homecare', name: 'Non-medical home care agency', rev: 120000, m: 12, x: 2.8, h: 40, fr: true },
  { id: 'towing', name: 'Towing company', rev: 70000, m: 20, x: 2.6, h: 45, re: 'opt' },
  { id: 'routes', name: 'Package delivery routes (contractor)', rev: 100000, m: 20, x: 3.0, h: 25 },
  { id: 'rentals', name: 'Equipment rental yard', rev: 80000, m: 30, x: 3.0, h: 40, re: 'opt' },
  { id: 'wholesale', name: 'Wholesale distributor', rev: 300000, m: 8, x: 3.2, h: 45, re: 'opt' },
  { id: 'mfg', name: 'Small manufacturer', rev: 250000, m: 15, x: 3.5, h: 45, re: 'opt' },
  { id: 'paint', name: 'Painting contractor', rev: 60000, m: 20, x: 2.3, h: 40, fr: true },
  { id: 'garage', name: 'Garage door company', rev: 70000, m: 22, x: 2.8, h: 40 },
  { id: 'floor', name: 'Flooring store and installer', rev: 90000, m: 15, x: 2.4, h: 45 },
  { id: 'appliance', name: 'Appliance repair service', rev: 30000, m: 28, x: 2.2, h: 35, sn: true },
  { id: 'lock', name: 'Locksmith', rev: 25000, m: 30, x: 2.1, h: 35, sn: true },
  { id: 'tree', name: 'Tree service', rev: 70000, m: 22, x: 2.6, h: 45 },
  { id: 'septic', name: 'Septic service', rev: 60000, m: 28, x: 3.2, h: 40 },
  { id: 'window', name: 'Window cleaning company', rev: 20000, m: 35, x: 2.0, h: 30, sn: true },
  { id: 'carpet', name: 'Carpet cleaning company', rev: 25000, m: 32, x: 2.0, h: 30, sn: true, fr: true },
  { id: 'storagebiz', name: 'Portable storage container rentals', rev: 45000, m: 35, x: 3.4, h: 25 },
];
const SIZE = [
  { id: 'small', label: 'Small', rev: 0.5, m: 2, x: -0.3, h: 0.8 },
  { id: 'mid', label: '', rev: 1, m: 0, x: 0, h: 1 },
  { id: 'large', label: 'Large', rev: 2.4, m: -2, x: 0.5, h: 1.3 },
];
const MGR_HOURLY = 30, WEEKS_PER_MONTH = 4.33, RENT_SHARE = 7; // rent a leased business pays, % of revenue

function build() {
  const out = [];
  for (const a of IND) {
    const variants = [];
    if (!a.frOnly) variants.push({ id: 'indep', label: '', fr: false, re: false });
    if (a.fr) variants.push({ id: 'fran', label: 'franchise', fr: true, re: false });
    if (a.re === 'opt') variants.push({ id: 'indep-re', label: 'with its building', fr: false, re: true });
    if (a.re === 'sp') { variants.length = 0; variants.push({ id: 're', label: 'with its land and building', fr: false, re: true, sp: true }); }
    for (const v of variants) for (const s of SIZE) {
      if (v.re && s.id === 'small' && !v.sp) continue;
      let rev = a.rev * s.rev * (v.fr ? 1.25 : 1);
      let margin = a.m + s.m - (v.fr ? 6 : 0) + (v.re && !v.sp ? RENT_SHARE : 0);
      if (margin < 5) continue; // too thin to be a real deal (a franchise royalty can eat the whole margin)
      const hours = Math.min(60, Math.round(a.h * s.h));
      const profit = rev * margin / 100;
      let mult = a.x + s.x + (v.fr ? 0.4 : 0);
      let price = profit * 12 * mult;
      if (v.re && !v.sp) price += rev * RENT_SHARE / 100 * 12 / 0.08; // the building, valued at an 8% cap on the rent it saves
      rev = C.r1k(rev); price = price >= 1e6 ? C.r5k(price) : C.r1k(price);
      const rent = Math.round(rev * margin / 100);
      const mgr = Math.max(1, Math.min(25, Math.round(MGR_HOURLY * hours * WEEKS_PER_MONTH / rev * 100 * 2) / 2));
      // Loan: a building goes on SBA 504; small deals may go on a seller note; the rest SBA 7(a).
      const loans = v.re ? ['sba504'] : (a.sn && price <= 200000) ? ['sellerb', 'sba7a'] : ['sba7a'];
      let card = null, e = null;
      for (const loanId of loans) {
        const c = { id: '', cat: 'business', tier: 1, name: '', loanId, f: { price, revenue: rev, margin, rent }, hoursPerWeek: hours, managerPayPctOfRevenue: mgr };
        if (loanId === 'sellerb') e = C.fitDown(c, 30, 60, 5);
        else if (loanId === 'sba504') e = C.fitDown(c, v.sp ? 15 : 10, 35, 5);
        else e = C.fitDown(c, 10, 30, 5);
        if (e) {
          if (loanId === 'sba7a' && c.f.dp === 10) delete c.f.dp;
          if (loanId === 'sba504') c.f.rate = 6.85;
          card = c; break;
        }
      }
      const key = `${a.id}/${v.id}/${s.id}`;
      if (!card) { out.push({ dropped: true, why: key, cat: 'business' }); continue; }
      const nm = (s.label ? s.label + ' ' + a.name.charAt(0).toLowerCase() + a.name.slice(1) : a.name) + (v.label ? ', ' + v.label : '');
      card.name = nm;
      card.id = C.slug(`b-${a.id}-${v.id}-${s.id}`);
      card.tier = C.tierOf(e.cashIn, hours >= 45 ? 1 : 0);
      card.tags = { industry: a.id, size: s.id, ownership: v.fr ? 'franchise' : 'independent', realEstate: !!v.re, live: false, work: hours >= 40 ? 'hands-on' : hours >= 25 ? 'some' : 'light' };
      const yr = rev * 12;
      card.why = `About ${C.money(yr)} a year in sales with owner profit near ${margin}% of sales, priced at ${mult.toFixed(1)} times a year's profit.` +
        (v.fr ? ' A franchise brand and playbook, less about 6 points of sales in royalties.' : '') +
        (v.re ? (v.sp ? ' The land and building come with it, so it goes on an SBA 504 loan.' : ' You buy the building too, so there is no rent to pay and it goes on an SBA 504 loan.') : '') +
        (card.loanId === 'sellerb' ? ' The owner carries a 5-year note for the rest.' : '') +
        ` Takes about ${hours} hours a week.`;
      card.basis = `Sales, margin and price multiple are typical for this kind of business, estimated for late 2026, not a listing. Starting manager fee ${mgr}% of revenue = ${hours} hours a week at $${MGR_HOURLY} an hour.` +
        (card.f.dp && card.loanId !== 'sellerb' ? ` ${card.f.dp}% down so DSCR after the manager fee meets the lender's 1.25.` : card.loanId === 'sellerb' ? ` ${card.f.dp}% down to the seller.` : '');
      card._e = e; card._group = a.id; card._key = key;
      out.push(card);
    }
  }
  return out;
}
module.exports = { build };
