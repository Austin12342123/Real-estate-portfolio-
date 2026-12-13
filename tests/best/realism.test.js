/* BA10 realism audit (Austin: "You need to ensure every example asset is realistic."). Data-driven: explicit bands per region and category for the whole pool
   (the 16 purchase examples, the hand-curated catalog 91*-best-*.js and the generated pool 91g-best-gen.js). Every band is a believable real-world range for that market in 2026
   (rounded rules of thumb: effective property tax % of price a year, landlord insurance % of price a year, monthly rent as % of price, cap rates, business price multiples);
   the bands are deliberately wider than the generator's own table, so a number outside one is an outlier, not noise. Also checks the MIX of outcomes (some cash flowing, some losing money).
   Run: npx vitest run tests/best/realism.test.js */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const S = E.seedPlan();
const ALL = E.EXAMPLES.concat(E.BEST_CATALOG, E.bestGenAll());
/* region: [tax % of price/yr lo, hi, insurance % of price/yr lo, hi, monthly rent % of price lo, hi (single-family and small multi, price under $1M)] */
const REG = {
  'Memphis TN': [0.7, 1.9, 0.4, 1.2, 0.6, 1.6], 'Cleveland OH': [1.6, 3.3, 0.4, 1.1, 0.7, 1.6], 'Detroit MI': [1.8, 4.0, 0.6, 1.6, 0.8, 1.6], 'Birmingham AL': [0.5, 1.4, 0.4, 1.2, 0.55, 1.5],
  'Kansas City MO': [0.9, 1.9, 0.5, 1.2, 0.5, 1.5], 'Pittsburgh PA': [1.3, 2.9, 0.35, 1.0, 0.5, 1.4], 'Indianapolis IN': [0.8, 1.9, 0.4, 1.1, 0.5, 1.5], 'Jacksonville FL': [0.7, 1.7, 0.8, 2.2, 0.45, 1.3],
  'Columbus OH': [1.2, 2.5, 0.35, 1.0, 0.45, 1.3], 'Buffalo NY': [1.6, 3.5, 0.4, 1.1, 0.55, 1.5], 'Dallas TX': [1.5, 2.8, 0.7, 1.8, 0.4, 1.2], 'Houston TX': [1.5, 2.9, 0.7, 1.8, 0.4, 1.3],
  'Atlanta GA': [0.7, 1.6, 0.4, 1.2, 0.4, 1.3], 'Charlotte NC': [0.6, 1.3, 0.35, 1.0, 0.4, 1.2], 'Tampa FL': [0.7, 1.6, 0.9, 2.3, 0.4, 1.1], 'Phoenix AZ': [0.4, 1.1, 0.35, 1.0, 0.4, 1.1],
  'Spokane WA': [0.7, 1.5, 0.3, 0.9, 0.35, 1.05], 'Minneapolis MN': [0.9, 1.8, 0.4, 1.1, 0.4, 1.2], 'Denver CO': [0.35, 1.0, 0.4, 1.3, 0.3, 1.0], 'Sacramento CA': [0.8, 1.6, 0.3, 1.0, 0.3, 1.05],
  'Boise ID': [0.4, 1.0, 0.25, 0.8, 0.3, 1.0], 'Nashville TN': [0.5, 1.1, 0.3, 0.9, 0.4, 1.1], 'Salt Lake City UT': [0.4, 1.0, 0.25, 0.8, 0.3, 1.0], 'Raleigh NC': [0.6, 1.3, 0.3, 1.0, 0.4, 1.1], 'Las Vegas NV': [0.4, 1.0, 0.3, 1.0, 0.4, 1.1],
};
const NAT = [0.3, 3.6, 0.2, 2.4, 0.3, 1.6]; /* an entry without a region (the 28 hand-written ones): the widest national band */
const flagged = (x) => (+x.f.arv || 0) > 0 || (+x.f.capex || 0) > 0 || /fixer|rehab|section 8|brrrr|pack/i.test(x.name + ' ' + (x.tierName || '')); /* bought below value and repaired: its rent is on the repaired value, so rent / buy price may be high */
const band = (p) => (p < 250000 ? 'lo' : p <= 1e6 ? 'mid' : 'hi');
const rows = ALL.map((x) => ({ x, m: E.exampleMetrics(S, x), f: x.f }));
const bad = (list, what) => expect(list.slice(0, 80), what + ' (' + list.length + ' outliers)').toEqual([]);
describe('BA10 realism: every example is in a real-world range for its region', () => {
  it('basic sanity for all examples: positive price and rent, finite numbers, no loss-making-from-nothing, unique ids', () => {
    const o = [];
    rows.forEach(({ x, m, f }) => {
      if (!(f.price > 0) || !(f.rent > 0) || !isFinite(m.cf) || !isFinite(m.cash) || m.cash <= 0 || m.cash > (f.price + (+f.capex || 0)) * 1.3 + 1) o.push(x.id);
    });
    bad(o, 'bad basics');
    expect(new Set(ALL.map((x) => x.id)).size).toBe(ALL.length);
  });
  it('homes and small multi-family: property tax, insurance and rent-to-price are inside the region band (rent over 1.6% of price only when flagged as bought-below-value)', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'house' || r.x.cat === 'multi').forEach(({ x, f }) => {
      const B = REG[x.region] || NAT,
        basis = flagged(x) ? Math.max(f.price, +f.arv || 0) : f.price /* a repaired-value assessment: tax and insurance follow the value after repairs */,
        tax = (f.tax * 12 * 100) / basis,
        ins = (f.ins * 12 * 100) / basis,
        rr = (f.rent * 100) / f.price,
        hi = band(f.price) === 'hi',
        lowRr = (hi || f.price >= 600000 ? 0.65 : 1) * B[4] * (x.cat === 'multi' ? 0.85 : 1) - 0.0001,
        upRr = flagged(x) ? 2.6 : Math.min(x.cat === 'multi' ? 1.75 : 1.6, B[5] * (x.cat === 'multi' ? 1.3 : 1));
      if (tax < B[0] - 0.12 || tax > B[1] + 0.12 || ins < B[2] - 0.08 || ins > B[3] + 0.08 || rr < lowRr || rr > upRr) o.push([x.id, 'tax ' + tax.toFixed(2), 'ins ' + ins.toFixed(2), 'rent ' + rr.toFixed(2)].join(' '));
    });
    bad(o, 'home/multi outside the regional band');
  });
  it('homes: size, beds, baths, year and price per sq ft are believable; no home rents above 1.6% of price unless flagged', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'house' && r.x.sqft).forEach(({ x, f }) => {
      const psf = f.price / x.sqft;
      if (x.sqft < 500 || x.sqft > 6000 || x.beds < 1 || x.beds > 7 || x.baths < 1 || x.baths > x.beds + 1 || x.yearBuilt < 1890 || x.yearBuilt > 2026 || psf < 35 || psf > 700) o.push(x.id + ' psf ' + psf.toFixed(0));
    });
    bad(o, 'home facts');
    bad(rows.filter((r) => r.x.cat === 'house' && r.f.rent / r.f.price > 0.016 && !flagged(r.x)).map((r) => r.x.id), 'rent over 1.6% of price, not flagged');
    expect(rows.filter((r) => r.x.cat === 'house').length).toBeGreaterThan(3000);
  });
  it('homes: operating costs (vacancy, management, repairs, tax, insurance, HOA) take 20% to 92% of rent after vacancy (to 97% for homes over $500K); HOA is a believable $0 to $600', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'house' || r.x.cat === 'multi').forEach(({ x, m, f }) => {
      const egi = f.rent * (1 - S.g.vac / 100),
        ratio = (egi - m.noi) / egi,
        top = x.cat === 'multi' && !x.pack ? 0.8 : x.pack ? 0.9 : f.price >= 500000 ? 0.97 : 0.92;
      if (ratio < 0.2 || ratio > top || (f.hoa || 0) < 0 || (f.hoa || 0) > 600) o.push(x.id + ' opex ' + ratio.toFixed(2));
    });
    bad(o, 'cost ratio');
  });
  it('multi-family: price per unit, rent per unit and the net cap rate are believable; the net income is positive', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'multi').forEach(({ x, m, f }) => {
      const u = x.units || 2,
        ppu = f.price / u,
        rpu = f.rent / u;
      if (ppu < 18000 || ppu > 700000 || rpu < 330 || rpu > 5200 || m.cap < 0.8 || m.cap > 12 || m.noi <= 0) o.push([x.id, 'units ' + u, 'ppu ' + Math.round(ppu), 'rpu ' + Math.round(rpu), 'cap ' + m.cap.toFixed(1)].join(' '));
    });
    bad(o, 'multi-family outliers');
  });
  it('commercial: cap rate 4.5% to 10.5%, rent 0.5% to 1.5% of price a month, tax and insurance in range, net income positive', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'commercial').forEach(({ x, m, f }) => {
      const rr = (f.rent * 100) / f.price,
        tax = (f.tax * 1200) / f.price,
        ins = (f.ins * 1200) / f.price;
      if (m.cap < 4.5 || m.cap > 10.5 || rr < 0.45 || rr > 1.5 || tax < 0.3 || tax > 3.6 || ins < 0.15 || ins > 1.6 || m.noi <= 0) o.push([x.id, 'cap ' + m.cap.toFixed(1), 'rent ' + rr.toFixed(2)].join(' '));
    });
    bad(o, 'commercial outliers');
  });
  it('businesses: price is 1.4 to 6.5 times yearly owner earnings, margin 5% to 55% where stated, price positive', () => {
    const o = [];
    rows.filter((r) => r.x.cat === 'business').forEach(({ x, f }) => {
      const mult = f.price / (f.rent * 12);
      if (mult < 1.4 || mult > 6.5 || (f.margin != null && (f.margin < 5 || f.margin > 55))) o.push(x.id + ' x' + mult.toFixed(2));
    });
    bad(o, 'business outliers');
  });
});
describe('BA10 realism: the mix of outcomes is believable', () => {
  const lev = (x) => x.loanId !== 'cashh' && x.loanId !== 'mfCash';
  const share = (list) => list.filter((r) => r.m.cf > 0).length / Math.max(1, list.length);
  it('a loan-financed home or small building mostly does not cash flow (rates are high) but a real minority does; cash purchases almost always do', () => {
    const homes = rows.filter((r) => r.x.cat === 'house' && lev(r.x)),
      multi = rows.filter((r) => r.x.cat === 'multi' && lev(r.x)),
      cash = rows.filter((r) => (r.x.cat === 'house' || r.x.cat === 'multi') && !lev(r.x));
    console.log('BA10 leveraged cash-flow-positive share: homes ' + (share(homes) * 100).toFixed(0) + '%, multi ' + (share(multi) * 100).toFixed(0) + '%, cash buys ' + (share(cash) * 100).toFixed(0) + '%');
    expect(share(homes)).toBeGreaterThanOrEqual(0.15);
    expect(share(homes)).toBeLessThanOrEqual(0.45);
    expect(share(multi)).toBeGreaterThanOrEqual(0.15);
    expect(share(multi)).toBeLessThanOrEqual(0.7);
    expect(share(cash)).toBeGreaterThanOrEqual(0.97);
  });
  it('every Type x Price x Region x Loan cell of homes with 10 or more examples: never more than 95% positive when financed (except the highest-yield markets); cells with no positive example are only the expensive, low-yield markets (listed)', () => {
    const cells = {};
    rows.filter((r) => r.x.cat === 'house' && r.x.region).forEach((r) => {
      const k = [band(r.f.price), r.x.region, r.x.loanId].join('|');
      (cells[k] = cells[k] || []).push(r);
    });
    const none = [], over = [];
    Object.keys(cells).forEach((k) => {
      const c = cells[k];
      if (c.length < 10 || !lev(c[0].x)) return;
      const sh = share(c);
      const rg = E.BEST_GEN_REGIONS.find((g) => g[0] === k.split('|')[1]);
      if (sh > 0.95 && !(rg && rg[2] >= 0.95)) over.push(k + ' ' + (sh * 100).toFixed(0) + '%'); /* only the highest-yield markets (Memphis, Cleveland, Detroit) may have a cheap-home cell where every financed example cash flows */
      if (sh === 0) none.push(k);
    });
    console.log('BA10 financed home cells with no cash-flowing example (' + none.length + ' of ' + Object.keys(cells).length + '): they are priced at a rent-to-price too low for 7%+ loans, e.g. ' + none.slice(0, 4).join(', '));
    expect(over).toEqual([]);
    /* infeasible by market maths: at a monthly rent of 0.65% of price or less a 25%-down loan at about 7.75% cannot cash flow after tax, insurance and upkeep, so those cells legitimately have none */
    none.forEach((k) => {
      const reg = k.split('|')[1],
        r = E.BEST_GEN_REGIONS.find((g) => g[0] === reg);
      expect(r ? r[2] * (k.startsWith('lo') ? 1.2 : k.startsWith('mid') ? 1 : 0.98) : 0, 'no positives in ' + k).toBeLessThan(k.endsWith('fha') ? 0.9 : 0.8);
    });
  });
  it('there are plenty of cash-flowing homes and plenty over $400 a month in the pool, across regions', () => {
    const pos = rows.filter((r) => r.x.cat === 'house' && r.m.cf > 0),
      big = rows.filter((r) => r.m.cf > 400);
    expect(pos.length).toBeGreaterThan(900);
    expect(new Set(pos.map((r) => r.x.region)).size).toBeGreaterThanOrEqual(20);
    expect(big.length).toBeGreaterThan(3000);
  });
});
