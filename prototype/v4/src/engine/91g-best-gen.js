  /* ---------- BA5: GENERATED EXAMPLES. Austin: "create enough asset examples for each category so then the user can select any group of features and at least 10 assets should be available."
     Every filter combination the Best available page can make (Type x Price band x Region x Loan, 'Any' for each) must match at least 10 examples. Typing thousands of rows by hand is not possible, so this module EXPANDS a compact
     table into entries, deterministically (no clock, no Math.random: each entry is seeded by its own id, so the same entry comes out on every build and on every device).
     WHAT IS GENERATED: for every category, every loan that is valid for it, every price band the loan is valid in (BEST_GEN_GRID) and every region (BEST_GEN_REGIONS), exactly BEST_GEN_PER_CELL (10) entries.
       Ids 'bc-gen-<cat>-<region>-<band>-<loan>-<nn>' are never reused, renumbered or removed (a new region, loan or band only ADDS ids).
     HONEST BY CONSTRUCTION: every entry is a TYPICAL EXAMPLE from regional benchmark factors (BEST_GEN_REGIONS: rounded rule-of-thumb rent-to-price, property tax, insurance, cap rate and price-per-unit figures, NOT data copied from a source).
       real:false, prov.kind 'curated', no address (descriptive names only), note ends 'Typical, not a quote.'. Numbers are varied by a seeded jitter so no two entries are copies.
     The expansion is LAZY (bestGenAll(), first use by the Best available scan or facets), so loading the app costs nothing and the bundle holds only this compact table. The 28 hand-curated entries and the 200+ BA1-BA4 entries are unchanged;
     their older 'ST-City' region ids are shown as 'City ST' (one spelling per place, so Region = Atlanta GA matches homes AND commercial AND businesses: that mismatch was Austin's 'Nothing fits right now').
     Loan validity per price band (BEST_GEN_GRID) is the rule the filters follow: a loan is offered only for the types and price bands it is a real option in (FHA is for homes up to about $1M; CMBS needs 20+ units so it only exists over $1M; ...). */
  const BEST_GEN_PER_CELL = 10,
    BEST_GEN_DATE = '2026-12-12',
    BEST_GEN_SRC = 'generated typical example from regional benchmark factors; not a listing; no page read';
  /* region: [id, price per sq ft of a typical home $, monthly rent as % of price (mid band), property tax % of price a year, insurance % of price a year, commercial cap rate %, price per unit of a small apartment building $K] (rounded rules of thumb) */
  const BEST_GEN_REGIONS = [
    ['Memphis TN', 110, 0.95, 0.95, 0.55, 8.0, 85],
    ['Cleveland OH', 95, 1.05, 2.2, 0.55, 8.5, 55],
    ['Detroit MI', 90, 1.15, 3.0, 0.9, 8.8, 50],
    ['Birmingham AL', 120, 0.85, 0.8, 0.6, 7.8, 75],
    ['Kansas City MO', 135, 0.8, 1.3, 0.7, 7.5, 90],
    ['Pittsburgh PA', 140, 0.8, 1.9, 0.5, 7.8, 85],
    ['Indianapolis IN', 140, 0.8, 1.2, 0.6, 7.2, 95],
    ['Jacksonville FL', 170, 0.66, 1.1, 1.4, 7.0, 120],
    ['Columbus OH', 160, 0.68, 1.7, 0.5, 7.0, 110],
    ['Buffalo NY', 140, 0.85, 2.4, 0.55, 8.0, 70],
    ['Dallas TX', 190, 0.62, 2.0, 1.2, 6.6, 140],
    ['Houston TX', 150, 0.66, 2.1, 1.2, 7.0, 115],
    ['Atlanta GA', 190, 0.66, 1.0, 0.7, 6.6, 130],
    ['Charlotte NC', 210, 0.6, 0.8, 0.5, 6.5, 150],
    ['Tampa FL', 210, 0.58, 1.0, 1.7, 6.6, 165],
    ['Phoenix AZ', 220, 0.55, 0.6, 0.5, 6.4, 170],
    ['Spokane WA', 200, 0.55, 1.0, 0.45, 7.0, 150],
    ['Minneapolis MN', 190, 0.6, 1.2, 0.7, 7.2, 130],
    ['Denver CO', 280, 0.48, 0.55, 0.75, 6.5, 230],
    ['Sacramento CA', 290, 0.5, 1.1, 0.6, 6.3, 210],
    ['Boise ID', 250, 0.52, 0.6, 0.4, 6.6, 190],
    ['Nashville TN', 230, 0.58, 0.7, 0.5, 6.4, 170],
    ['Salt Lake City UT', 250, 0.52, 0.6, 0.4, 6.3, 190],
    ['Raleigh NC', 220, 0.6, 0.8, 0.5, 6.4, 160],
    ['Las Vegas NV', 230, 0.58, 0.7, 0.5, 6.5, 170],
  ];
  /* the older 'ST-City' region ids of the hand-curated entries -> the one spelling used everywhere ('City ST') */
  const BEST_REGION_CANON = {
    'TN-Memphis': 'Memphis TN', 'OH-Cleveland': 'Cleveland OH', 'MI-Detroit': 'Detroit MI', 'AL-Birmingham': 'Birmingham AL', 'MO-KansasCity': 'Kansas City MO', 'PA-Pittsburgh': 'Pittsburgh PA',
    'IN-Indianapolis': 'Indianapolis IN', 'FL-Jacksonville': 'Jacksonville FL', 'OH-Columbus': 'Columbus OH', 'NY-Buffalo': 'Buffalo NY', 'TX-Dallas': 'Dallas TX', 'TX-Houston': 'Houston TX', 'GA-Atlanta': 'Atlanta GA',
    'NC-Charlotte': 'Charlotte NC', 'FL-Tampa': 'Tampa FL', 'AZ-Phoenix': 'Phoenix AZ', 'WA-Spokane': 'Spokane WA', 'MN-Minneapolis': 'Minneapolis MN', 'CO-Denver': 'Denver CO', 'CA-Sacramento': 'Sacramento CA',
  };
  BEST_CATALOG.forEach((x) => {
    if (x.region && BEST_REGION_CANON[x.region]) x.region = BEST_REGION_CANON[x.region];
  });
  /* price bands exactly as the page defines them (Under $250K / $250K to $1M / Over $1M); generated prices stay strictly inside, never on a boundary. [low, high] per category */
  const BEST_GEN_BANDS = {
    house: { lo: [70000, 245000], mid: [260000, 980000], hi: [1050000, 3500000] },
    multi: { lo: [90000, 245000], mid: [260000, 980000], hi: [1050000, 14000000] },
    commercial: { lo: [120000, 245000], mid: [260000, 980000], hi: [1050000, 12000000] },
    business: { lo: [45000, 245000], mid: [260000, 980000], hi: [1050000, 4500000] },
  };
  /* the loan grid: category -> loan id -> the price bands that loan is a real option in. This IS the 'valid loans' rule of the Loan filter. */
  const BEST_GEN_GRID = {
    house: { dscr: 'lo mid hi', conv30: 'lo mid hi', cashh: 'lo mid hi', sellerh: 'lo mid hi', fha: 'lo mid' },
    multi: { mfConvInv: 'lo mid hi', mfFha: 'lo mid', mfDscr: 'lo mid hi', mfCash: 'lo mid hi', mfSeller: 'lo mid hi', mfBank5: 'lo mid hi', mfBank10: 'lo mid hi', mfSbl: 'mid hi', mfAgency: 'mid hi', mfCmbs: 'hi', mfBlanket: 'lo mid' },
    commercial: { comm25: 'lo mid hi', sba504: 'lo mid hi', bridge: 'lo mid hi', sellerc: 'lo mid hi' },
    business: { sba7a: 'lo mid hi', sellerb: 'lo mid hi', bankbiz: 'lo mid hi' },
  };
  const BEST_GEN_UNITS = { mfConvInv: [2, 4], mfFha: [2, 4], mfDscr: [2, 4], mfCash: [2, 8], mfSeller: [2, 10], mfBank5: [2, 40], mfBank10: [2, 40], mfSbl: [5, 50], mfAgency: [5, 80], mfCmbs: [20, 80], mfBlanket: [3, 8] };
  const BEST_GEN_LOANTXT = {
    dscr: 'bought with a DSCR investor loan', conv30: 'bought with a 30-year conventional loan, 25% down', cashh: 'bought with cash, no loan', sellerh: 'bought with seller financing and a balloon in 5 years', fha: 'bought with an FHA loan by an owner who lives in it',
    mfConvInv: 'bought with a conventional 2-4 unit investor loan', mfFha: 'bought with an FHA loan by an owner who lives in one unit', mfDscr: 'bought with a DSCR investor loan', mfCash: 'bought with cash, no loan', mfSeller: 'bought with a seller note and a balloon',
    mfBank5: 'bought with a bank loan, 5-year balloon', mfBank10: 'bought with a bank loan, 10-year fixed', mfSbl: 'bought with an agency small-balance loan', mfAgency: 'bought with an agency loan (Fannie Mae or Freddie Mac)', mfCmbs: 'bought with a CMBS conduit loan', mfBlanket: 'bought with one blanket loan',
    comm25: 'bought with a 25-year commercial bank loan', sba504: 'bought by the business that operates in it, with an SBA 504 loan', bridge: 'bought with an interest-only bridge loan', sellerc: 'bought with seller financing',
    sba7a: 'bought with an SBA 7(a) loan', sellerb: 'bought with a seller note', bankbiz: 'bought with a bank term loan',
  };
  const BEST_GEN_HOUSE_KINDS = { lo: ['ranch', 'bungalow', 'cottage', 'starter two-story', 'row house'], mid: ['ranch', 'two-story', 'colonial', 'split-level', 'townhome', 'traditional'], hi: ['executive two-story', 'custom ranch', 'estate-style home', 'modern two-story', 'luxury townhome'] };
  /* commercial kinds: [name, sq ft per $1M of price at a typical $/sq ft, NNN share of costs the tenants pay (min, max) %, cap-rate adjustment] */
  const BEST_GEN_COMM_KINDS = [
    ['Strip retail', 7000, 70, 90, 0], ['Small office building', 6000, 0, 40, 0.3], ['Industrial flex building', 12000, 70, 100, -0.2], ['Self-storage facility', 10000, 0, 20, -0.3], ['Mixed-use building', 5500, 20, 60, 0.4],
    ['Medical office building', 5000, 30, 70, -0.1], ['Single-tenant net-lease building', 8000, 100, 100, -0.5], ['Neighborhood retail center', 6500, 60, 90, 0.2], ['Warehouse', 14000, 80, 100, 0.1],
  ];
  /* businesses: [name, owner-earnings margin range % of revenue, price multiple range (x yearly owner earnings)] */
  const BEST_GEN_BIZ = [
    ['Pool service route', 25, 38, 2.5, 5], ['Landscaping company', 18, 30, 2.5, 5.5], ['Laundromat', 22, 38, 2.8, 4.8], ['Car wash', 22, 36, 3.5, 6], ['HVAC contractor', 12, 22, 2.2, 4.5], ['Commercial cleaning company', 10, 20, 2.2, 4.4],
    ['Vending route', 25, 40, 2, 3.8], ['Daycare center', 12, 24, 2.4, 4.2], ['Auto repair shop', 15, 28, 2.4, 4.2], ['Plumbing company', 14, 24, 2.4, 4.6], ['Pest control company', 22, 34, 3, 5.5], ['Senior home care agency', 10, 18, 2.6, 4.8],
    ['Print and sign shop', 15, 26, 2.2, 4], ['Mobile auto detailing', 25, 40, 1.8, 3.4], ['Roofing contractor', 10, 18, 1.8, 4], ['Self-serve gym', 18, 32, 2.4, 4.4], ['Trucking company', 8, 16, 1.6, 3.8], ['Online store', 14, 28, 2.4, 4],
  ];
  const BEST_GEN_SELLER_DP = [30, 40, 50];
  /* deterministic jitter: the generator of one entry is seeded from its own id (FNV-1a hash -> mulberry32), so an entry never depends on how many others exist */
  function bestGenRng(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const bestGenSlug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const bestGenRound = (n, step) => Math.round(n / step) * step;
  const bestGenWhy = (m, x) => [
    TYP + x.note,
    'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.',
  ];
  const bestGenMoneyShort = (n) => (n >= 1e6 ? '$' + +(n / 1e6).toFixed(2) + 'M' : '$' + Math.round(n / 1e3) + 'K');
  /* one entry from its cell (cat, loan, band, region) and its index k (0-9) */
  function bestGenEntry(cat, loan, band, reg, k) {
    const id = 'bc-gen-' + cat + '-' + bestGenSlug(reg[0]) + '-' + band + '-' + loan + '-' + (k < 9 ? '0' : '') + (k + 1),
      R = bestGenRng(id),
      [lo, hi] = BEST_GEN_BANDS[cat][band],
      rg = reg[0],
      /* a price inside the band: even spread below $1M, log spread above (a wide range) */
      pick = (a, b) => (b / a > 4 ? Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * R()) : a + (b - a) * R()),
      clampB = (p) => Math.min(hi, Math.max(lo, p)),
      stepOf = (p) => (p < 150000 ? 500 : p < 1e6 ? 1000 : p < 3e6 ? 5000 : 10000),
      jit = (a, b) => a + (b - a) * R(),
      e = { tier: 0, tierName: 'Catalog', best: true, id, cat, loanId: loan, region: rg, gen: true, why: bestGenWhy },
      f = {};
    e.f = f;
    e.prov = { kind: 'generated', source: BEST_GEN_SRC, date: BEST_GEN_DATE, real: false };
    /* acc-audit E-ACC-3: where the app cites a published state premium (15-state-defaults.js: Bankrate, e.g. Florida $5,735 for $300K), a home's insurance is never below it
       (Tampa and Jacksonville used 1.4-1.7% of value against Florida's 1.91%). Regions in states with no published figure keep their factor: the national average ($2,470) is not a fair floor for cheap states such as Idaho or Utah, so those stay UNVERIFIED. */
    const stIns = (STATE_DEFAULTS[rg.slice(-2)] || {}).insYear,
      insFloor = stIns == null ? 0 : (stIns / STATE_REF_PRICE) * 100;
    const costs = (price, taxPct, insPct, perMo) => {
      f.tax = Math.max(20, Math.round((price * taxPct * jit(0.9, 1.1)) / 1200));
      f.ins = Math.max(45, Math.round((price * Math.max(insPct, insFloor) * jit(0.9, 1.1)) / 1200));
    };
    if (cat === 'house') {
      const price = bestGenRound(clampB(pick(lo, hi)), stepOf(lo)),
        sqft = bestGenRound(Math.min(5200, Math.max(620, price / (reg[1] * jit(0.88, 1.12)))), 10),
        beds = Math.min(6, Math.max(2, Math.round(sqft / 430))),
        baths = Math.max(1, Math.min(beds, 1 + (beds - 2) * 0.5 + (R() < 0.4 ? 0.5 : 0))),
        year = Math.round(jit(1948, band === 'hi' ? 2021 : 2008)),
        kinds = BEST_GEN_HOUSE_KINDS[band],
        kind = kinds[Math.floor(R() * kinds.length)],
        ryBand = band === 'lo' ? 1.2 : band === 'mid' ? 1 : 0.98,
        /* BA10: a believable spread of rent-to-price: most examples near the market's typical rent (x0.74 to x1.5, a few strong-yield ones, none above 1.45% of price), so some leveraged homes cash flow and most do not in the cheaper-yield markets */
        rent = bestGenRound(Math.min(price * 0.0145, (price * reg[2] * ryBand * (0.74 + 0.76 * Math.pow(R(), 1.7))) / 100), 5);
      e.type = 'house';
      e.name = beds + ' bed / ' + baths + ' bath ' + kind + ', ' + sqft.toLocaleString('en-US') + ' sq ft, ' + rg;
      Object.assign(e, { beds, baths, sqft, yearBuilt: year });
      Object.assign(f, { price, rent });
      costs(price, reg[3], reg[4]);
      f.hoa = band !== 'lo' && R() < (band === 'hi' ? 0.45 : 0.25) ? bestGenRound(jit(25, band === 'hi' ? 260 : 95), 5) : 0;
      f.rent = Math.max(f.rent, bestGenRound(2 * (f.tax + f.ins + f.hoa), 5)); /* acc-audit E-ACC-3: a home whose tax, insurance and HOA alone take over half the rent does not rent that low (with Florida's cited premium a $438K Tampa home was left at $1,895, 0.43% of price); 77 of 6,000 homes move up, none down */
      if (loan === 'conv30') f.dp = 25;
      e.note = 'A typical ' + beds + ' bed / ' + baths + ' bath ' + kind + ' of about ' + sqft.toLocaleString('en-US') + ' sq ft (built about ' + year + ') in the ' + rg + ' area, ' + BEST_GEN_LOANTXT[loan] + '. Typical, not a quote.';
    } else if (cat === 'multi') {
      const [ua, ub] = BEST_GEN_UNITS[loan],
        ppu = reg[6] * 1000,
        pack = loan === 'mfBlanket';
      /* BA10: the unit count and the price must agree (a $980K cap used to clamp a 40-unit building to $25K a unit): draw the price in the band first, then the units it buys at a believable price per unit; a count outside the loan's range moves the price with it */
      const pu = () => ppu * (band === 'lo' ? 0.75 : 1) * jit(0.7, 1.35);
      let price = bestGenRound(clampB(pick(lo, hi)), stepOf(lo)),
        units = Math.min(ub, Math.max(ua, Math.round(price / pu())));
      units = Math.max(ua, Math.min(units, Math.floor(price / (ppu * 0.6)))); /* never a building or pack at under 60% of the region's price per unit just because the band is low */
      if (price / units < ppu * 0.5 || price / units > ppu * 1.6) {
        price = clampB(units * pu());
        price = bestGenRound(price, stepOf(price));
      }
      if (price >= hi - 1000) price = Math.max(lo, hi - bestGenRound(R() * hi * 0.2, 1000) - 1000); /* BA10: a price pinned at the band's top by the unit minimum is spread below it (copies would otherwise be bumped over the band) */
      const perUnit = price / units,
        qual = perUnit < ppu * 0.6 ? 'Older ' : perUnit > ppu * 1.35 ? 'Upgraded ' : '',
        year = Math.round(jit(1920, 2010)),
        ryBand = pack ? 1.1 : band === 'lo' ? 1.1 : band === 'mid' ? 1 : 0.95 /* a pack is single-family houses at house prices: the cheaper-house yield */,
        rent = bestGenRound(Math.min(price * 0.0155, (price * reg[2] * (pack ? 1 : 1.15) * ryBand * (0.84 + 0.56 * Math.pow(R(), 1.8))) / 100), 5),
        word = pack
          ? 'houses in a pack'
          : units === 2
            ? ['side-by-side duplex', 'up-down duplex'][Math.floor(R() * 2)]
            : units === 3
              ? 'triplex'
              : units === 4
                ? 'fourplex'
                : units < 9
                  ? 'small apartment building'
                  : units < 21
                    ? 'apartment building'
                    : 'apartment community';
      e.type = 'house';
      e.units = units;
      e.pack = pack;
      e.yearBuilt = year;
      e.name = pack ? qual + 'Pack of ' + units + ' houses, ' + rg : qual + (units > 4 ? units + '-unit ' : '') + word + ', built ' + year + ', ' + rg;
      Object.assign(f, { price, rent: pack ? Math.min(Math.max(rent, units * 450), bestGenRound(price * 0.012, 5)) : rent }); /* BA10: a pack of houses never rents above 1.2% of its price */
      costs(price, reg[3], reg[4]);
      /* BA10: an apartment building is priced on its income, so its rent is solved from a cap rate (net income / price) near the region's: +0.6 under 5 units, -0.2 over 20, +0.4 in the cheap band, a spread of -1.9 to +0.9 points. The engine's own net income (vacancy, management, repairs, the unit reserve) is linear in the rent, so two probes give the rent that hits the target. A pack of houses keeps the single-family rent-to-price above. */
      if (!pack) {
        const capT = Math.min(10, Math.max(5, reg[5] + (units < 5 ? 0.6 : units > 20 ? -0.2 : 0.2) + (band === 'lo' ? 0.4 : band === 'hi' ? -0.2 : 0) + jit(-1.9, 0.9))),
          S0 = { g: GDEF },
          probe = (r) => noiOf(S0, exampleAsset(Object.assign({}, e, { f: Object.assign({}, f, { rent: r }) }))),
          n1 = probe(1000),
          slope = (probe(2000) - n1) / 1000,
          need = (price * capT) / 1200;
        f.rent = bestGenRound(Math.min(price * 0.0135, Math.max(units * 450, (need - (n1 - slope * 1000)) / slope)), 5);
      }
      e.note = 'A typical ' + (pack ? 'pack of ' + units + ' rental houses' : units + '-unit ' + word + ' (built about ' + year + ')') + ' in the ' + rg + ' area, ' + BEST_GEN_LOANTXT[loan] + '. About ' + usd(f.rent / units) + ' a unit rent on a price of about ' + usd(price / units) + ' a unit. Typical, not a quote.';
    } else if (cat === 'commercial') {
      const kd = BEST_GEN_COMM_KINDS[Math.floor(R() * BEST_GEN_COMM_KINDS.length)],
        price = bestGenRound(clampB(pick(lo, hi)), stepOf(lo)),
        sqft = bestGenRound(Math.max(900, (price / 1e6) * kd[1] * jit(0.8, 1.25)), 100),
        cap = Math.round(Math.min(9.6, Math.max(5.4, reg[5] + kd[4] + jit(-0.4, 0.5) + (band === 'lo' ? 0.8 : band === 'hi' ? -0.2 : 0))) * 10) / 10,
        nnn = bestGenRound(jit(kd[2], kd[3]), 5),
        dp = { comm25: 40, sba504: 20, bridge: 30, sellerc: 20 }[loan];
      e.type = 'commercial';
      e.name = (loan === 'sba504' ? 'Owner-user ' + kd[0].toLowerCase() : kd[0]) + ', ' + rg + ', ' + sqft.toLocaleString('en-US') + ' sq ft';
      e.capTarget = cap;
      e.capBand = [Math.round((cap - 1.4) * 10) / 10, Math.round((cap + 1.4) * 10) / 10];
      f.price = price;
      f.tax = Math.max(40, Math.round((price * reg[3] * 0.9 * jit(0.9, 1.1)) / 1200));
      f.ins = Math.max(60, Math.round((price * 0.0035 * jit(0.9, 1.1)) / 12));
      f.hoa = band === 'lo' ? 0 : bestGenRound(price * 0.0003 * jit(0.5, 1.5), 50);
      /* the rent that makes the engine's own NOI (with the default vacancy, management and repairs of Settings) equal price x cap rate: NOI = (rent + nnn% x costs) x (1 - vac) x (1 - mgmt) - costs - repairs */
      const costsMo = f.tax + f.ins + f.hoa,
        a = (1 - GDEF.vac / 100) * (1 - GDEF.mgmt / 100) || 1,
        rentMo = ((price * cap) / 1200 + costsMo * (1 - 0) + (GDEF.maint / 100) * price / 12 - 0) / a - (nnn / 100) * costsMo;
      f.rent = bestGenRound(rentMo, 5);
      Object.assign(f, { nnn, dp });
      e.note =
        'A typical ' + kd[0].toLowerCase() + ' of about ' + sqft.toLocaleString('en-US') + ' sq ft in the ' + rg + ' area at about a ' + cap + '% cap rate, ' + BEST_GEN_LOANTXT[loan] + (loan === 'sba504' ? ' (the owner operates in it)' : '') + '. Typical, not a quote.';
    } else {
      const ind = BEST_GEN_BIZ[Math.floor(R() * BEST_GEN_BIZ.length)],
        price = bestGenRound(clampB(pick(lo, hi)), stepOf(lo)),
        mult = Math.round(jit(ind[3], ind[4]) * 10) / 10,
        margin = Math.round(jit(ind[1], ind[2]) * 10) / 10,
        rent = Math.round(price / mult / 12),
        revenue = Math.round(rent / (margin / 100)),
        big = price >= 400000 && R() < 0.5;
      e.type = 'business';
      e.multRange = [Math.round((mult - 0.6) * 10) / 10, Math.round((mult + 0.6) * 10) / 10];
      Object.assign(f, { price, rent, revenue, margin });
      let hands = false;
      if (big) {
        const pct = managerFeeSizePct(revenue);
        if ((pct / 100) * revenue < rent * 0.8) {
          hands = true;
          f.managerPct = pct;
          f.mgmtSrc = 'size';
        }
      }
      e.handsOff = hands;
      if (loan === 'sellerb') f.dp = BEST_GEN_SELLER_DP[Math.floor(R() * 3)];
      e.name = ind[0] + ', ' + rg + ', ' + bestGenMoneyShort(revenue * 12) + ' revenue';
      e.note =
        'A typical ' + ind[0].toLowerCase() + ' in the ' + rg + ' area (' + (hands ? 'hands-off: pays a manager the size-based percent of revenue' : 'owner-operated: the owner works in it, no manager pay') + '), about ' + mult + ' times yearly owner earnings, ' + BEST_GEN_LOANTXT[loan] + '. Typical, not a quote.';
    }
    return e;
  }
  let BEST_GEN_ALL = null;
  /* every generated entry, expanded once, in a fixed order; names and (type, price, rent, loan, region) tuples are made unique against the hand-curated catalog and each other (a bump of $1,000 on the price / ' - variant n' on the name, in order, so the result is deterministic) */
  function bestGenAll() {
    if (BEST_GEN_ALL) return BEST_GEN_ALL;
    const out = [],
      names = new Set(EXAMPLES.concat(BEST_CATALOG).map((x) => x.name)),
      tup = new Set(EXAMPLES.concat(BEST_CATALOG).map((x) => [x.type, x.f.price, x.f.rent, x.loanId, x.region].join('|')));
    Object.keys(BEST_GEN_GRID).forEach((cat) =>
      Object.keys(BEST_GEN_GRID[cat]).forEach((loan) =>
        BEST_GEN_GRID[cat][loan].split(' ').forEach((band) =>
          BEST_GEN_REGIONS.forEach((reg) => {
            for (let k = 0; k < BEST_GEN_PER_CELL; k++) {
              const e = bestGenEntry(cat, loan, band, reg, k);
              let n = 1;
              while (tup.has([e.type, e.f.price, e.f.rent, e.loanId, e.region].join('|'))) e.f.price += 1000;
              tup.add([e.type, e.f.price, e.f.rent, e.loanId, e.region].join('|'));
              const base = e.name;
              while (names.has(e.name)) e.name = base + ' - variant ' + ++n;
              names.add(e.name);
              out.push(e);
            }
          }),
        ),
      ),
    );
    return (BEST_GEN_ALL = out);
  }
  let BEST_GEN_ON = true; /* test hook: E.bestGenEnable(false) = the pool is the hand-curated catalog only (the older engine tests were written for that pool) */
  const bestGenEnable = (on) => ((BEST_GEN_ON = on !== false), BEST_GEN_ON);
