  /* ADDITIONS: assets a release adds to EVERY device's own planned portfolio, once (never replacing it). S.added lists the keys already applied (or deliberately excluded, as in the seeds), so a removed asset never comes back.
     To add an asset: append { key, make } here and bump DATA_V in app.js. NEVER replace users' portfolios in a migration. */
  /* Premier Florida General Contractor (BizBuySell #2564259; prototype/listing-import/premier-florida-general-contractor.business.json). Asking price was supplied by the user (not visible in the listing screenshots). Revenue about $50M/yr and EBITDA about $4M/yr (8%) come from the listing: owner profit = revenue x margin. Bank term loan with 25% down. Real estate is leased from the seller's entity, not included. */
  const premierGC = () =>
    newAsset('business', 'bankbiz', {
      id: 'premierflgc',
      addr: 'Premier Florida General Contractor',
      price: 27000000,
      revenue: 50000000 / 12,
      margin: 8,
      rent: Math.round((50000000 / 12) * 0.08),
      dp: 25,
      buyIn: 0,
    });
  const ADDITIONS = [
    { key: 'lost-creek-704', make: lostCreek },
    { key: 'premier-fl-gc-bizbuysell-2564259', make: premierGC },
  ];
  const ak = () => ADDITIONS.map((a) => a.key);
  function applyAdditions(S) {
    if (!Array.isArray(S.added)) {
      S.added = ak();
      return S;
    } /* a state without S.added (v19 or an old backup) already has whatever it wants: add nothing */
    ADDITIONS.forEach((a) => {
      if (S.added.indexOf(a.key) >= 0) return;
      const h = a.make(),
        norm = (s) =>
          String(s || '')
            .trim()
            .toLowerCase();
      if (!S.houses.some((x) => x.id === h.id || norm(x.addr) === norm(h.addr))) {
        h.status = 'planned';
        S.houses.push(h);
        register(S, h);
        relink(S);
      }
      S.added.push(a.key);
    });
    return S;
  }
  /* SMP1: every sample portfolio includes the user's REAL assets (the ones they own). Derived at view/load time on a fresh copy of the sample: the user's own portfolio and Saved snapshots are never touched, nothing is stored.
     A real asset already in the sample (same id or same address) replaces the sample's copy (E-SMP3-1: the person's values win; it is put at its own buy-order place). Each other real asset goes in at its place in the buy order: owned assets come first, oldest purchase first (h.paid = months since bought; a tie goes after the sample's own); the sample's planned assets keep their order after them.
     With no real assets the sample is returned unchanged (same object, no number moves). The sample's own cash, jobs and settings are kept; only assets are added. */
  const realAssetsOf = (S) => {
    /* S.sampleIds: the ids a loaded sample brought itself (set when a sample is loaded); S.sampleOwned: those of them that were already OWNED in the sample.
       SMP2: what the person did inside a loaded sample is theirs: an asset they added (id not in sampleIds) and a sample asset they BOUGHT (planned in the sample, owned now) both count as theirs. Older saves have no sampleOwned: all of sampleIds is the sample's. */
    const ids = (S && Array.isArray(S.sampleIds) && S.sampleIds) || [],
      owned = Array.isArray(S && S.sampleOwned) ? S.sampleOwned : ids;
    return ((S && S.houses) || []).filter((h) => h && h.status === 'owned' && owned.indexOf(h.id) < 0);
  };
  /* assets the person added to a LOADED sample and has not bought yet: carried to the next sample too, as planned, after everything else */
  const addedPlannedOf = (S) => {
    const ids = S && Array.isArray(S.sampleIds) ? S.sampleIds : null;
    return ids ? ((S && S.houses) || []).filter((h) => h && h.status !== 'owned' && ids.indexOf(h.id) < 0) : [];
  };
  function withReal(sample, real) {
    const list = Array.isArray(real) ? real : realAssetsOf(real).concat(addedPlannedOf(real));
    if (!list.length || !sample || !Array.isArray(sample.houses)) return sample;
    const norm = (s) =>
      String(s || '')
        .trim()
        .toLowerCase();
    list.forEach((r) => {
      /* E-SMP3-1: the samples share ids and addresses (maple, cedar, ridge...). The person's copy is theirs (bought, edited, or added with that address): it REPLACES the sample's same-id / same-address copy, never the other way round. */
      sample.houses = sample.houses.filter((x) => !(x.id === r.id || (norm(r.addr) && norm(x.addr) === norm(r.addr))));
      const h = JSON.parse(JSON.stringify(r));
      while (sample.houses.some((x) => x.id === h.id)) h.id += '-r';
      const keepPlanned = r.status !== 'owned'; /* SMP2: an asset the person added to a loaded sample and has not bought yet stays planned, at the end */
      if (!keepPlanned) {
        h.status = 'owned';
        h.target = '';
      }
      let at = sample.houses.length;
      for (let i = 0; i < sample.houses.length && !keepPlanned; i++) {
        const x = sample.houses[i];
        if (x.status !== 'owned' || (+x.paid || 0) < (+h.paid || 0)) {
          at = i;
          break;
        }
      }
      sample.houses.splice(at, 0, h);
      register(sample, h);
    });
    if (sample.orderV !== 2) orderByBuy(sample); /* an unsorted sample is sorted into buy order when it loads anyway; do it now so the real asset lands in its place */
    return sample;
  }
  /* the sample a person loads: the seed plus their real assets; S.sampleIds lists what the sample itself brought */
  function sampleFor(seed, current) {
    const S = seed(),
      mine = S.houses.map((h) => h.id),
      mineOwned = S.houses.filter((h) => h.status === 'owned').map((h) => h.id);
    withReal(S, current);
    const kept = new Set(S.houses.map((h) => h.id)); /* E-SMP3-1: a sample asset replaced by the person's copy is no longer the sample's: not listed, so the next load keeps it as theirs */
    const carried = new Set(Array.isArray(current) ? current.map((h) => h && h.id) : realAssetsOf(current).concat(addedPlannedOf(current)).map((h) => h.id));
    S.sampleIds = mine.filter((id) => kept.has(id) && !carried.has(id));
    S.sampleOwned = mineOwned.filter((id) => kept.has(id) && !carried.has(id));
    return S;
  }
  const seedPlan = () => {
    const A = newAsset;
    const p = samplePersonal();
    p.emergencyMonths = 6; /* HC1: no cushion is REQUIRED any more (samplePersonal is 0); the 36-asset sample plan was calibrated with its owner keeping 6 months of costs aside as their OWN optional reserve, so it keeps that (editable) setting: first buy month 6, net worth $316M future / ~$137M today's dollars, verdict yes. Existing users' own profiles are never touched. */
    p.capital = [];
    return orderByBuy(
      normalize({
        added: ak(),
        g: Object.assign({}, GDEF, { otherDebt: 450, planYears: 28 }),
        p,
        houses: [
          A('house', 'conv30', {
            id: 'maple',
            addr: '1412 Maple Ridge Dr',
            price: 35000,
            rent: 470,
            tax: 60,
            ins: 53,
            growth: 4,
            buyIn: 0,
            capex: 25000,
            capexMonths: 3,
            arv: 70000,
            liftIncome: 10,
          }),
          A('house', 'conv30', {
            id: 'cedar',
            addr: '2207 Cedar Hollow Ln',
            price: 45000,
            rent: 570,
            tax: 77,
            ins: 58,
            growth: 4,
            buyIn: 0,
            capex: 30000,
            capexMonths: 3,
            arv: 87000,
            liftIncome: 10,
          }),
          A('house', 'dscr', {
            id: 'birch',
            addr: '908 Birchwood Ct',
            price: 55000,
            rent: 660,
            tax: 94,
            ins: 63,
            growth: 4,
            buyIn: 0,
            capex: 30000,
            capexMonths: 4,
            arv: 109000,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 57,
          }),
          A('house', 'conv30', {
            id: 'willow',
            addr: '3350 Willow Bend Rd',
            price: 65000,
            rent: 770,
            tax: 111,
            ins: 68,
            growth: 4,
            buyIn: 0,
            capex: 15000,
            capexMonths: 3,
            arv: 86000,
            liftIncome: 10,
          }),
          A('house', 'conv30', {
            id: 'linden',
            addr: '2914 Linden Way',
            price: 80000,
            rent: 920,
            tax: 136,
            ins: 75,
            growth: 4,
            buyIn: 0,
            capex: 10000,
            capexMonths: 3,
            arv: 94000,
            liftIncome: 10,
          }),
          A('house', 'dscr', {
            id: 'ridge',
            addr: '5521 Ridgeview Ct',
            price: 100000,
            rent: 1170,
            tax: 170,
            ins: 85,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'conv30', {
            id: 'sycamore',
            addr: '7702 Sycamore Dr',
            price: 120000,
            rent: 1330,
            tax: 204,
            ins: 95,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'conv30', {
            id: 'elm',
            addr: '418 Elm Street',
            price: 150000,
            rent: 1630,
            tax: 255,
            ins: 110,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'dscr', {
            id: 'maplex',
            addr: '1412 Maple Ridge Dr #2',
            price: 185000,
            rent: 2120,
            tax: 315,
            ins: 128,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'conv30', {
            id: 'cedarx',
            addr: '2207 Cedar Hollow Ln #2',
            price: 225000,
            rent: 2430,
            tax: 383,
            ins: 148,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'conv30', {
            id: 'birchx',
            addr: '908 Birchwood Ct #2',
            price: 275000,
            rent: 2970,
            tax: 468,
            ins: 173,
            growth: 4,
            buyIn: 0,
          }),
          A('house', 'dscr', {
            id: 'willowx',
            addr: '3350 Willow Bend Rd #2',
            price: 340000,
            rent: 3860,
            tax: 578,
            ins: 205,
            growth: 4,
            buyIn: 0,
          }),
          A('commercial', 'comm25', {
            id: 'northgater',
            addr: 'Northgate Retail Strip',
            price: 420000,
            growth: 4,
            dp: 50,
            rent: 3420,
            tax: 263,
            ins: 105,
            hoa: 105,
            nnn: 85,
            buyIn: 0,
          }),
          A('commercial', 'comm25', {
            id: 'harborstse',
            addr: 'Harbor St Self-Storage',
            price: 515000,
            growth: 4,
            dp: 45,
            rent: 4450,
            tax: 322,
            ins: 129,
            hoa: 129,
            nnn: 85,
            buyIn: 0,
          }),
          A('commercial', 'comm25', {
            id: 'lakeviewme',
            addr: 'Lakeview Medical Office',
            price: 635000,
            growth: 4,
            dp: 40,
            rent: 5790,
            tax: 397,
            ins: 159,
            hoa: 159,
            nnn: 85,
            buyIn: 0,
          }),
          A('commercial', 'comm25', {
            id: 'westfieldo',
            addr: 'Westfield Office Park',
            price: 780000,
            growth: 4,
            dp: 50,
            rent: 6360,
            tax: 488,
            ins: 195,
            hoa: 195,
            nnn: 85,
            buyIn: 0,
          }),
          A('commercial', 'comm25', {
            id: 'eastgatesh',
            addr: 'Eastgate Shopping Plaza',
            price: 960000,
            growth: 4,
            dp: 45,
            rent: 8290,
            tax: 600,
            ins: 240,
            hoa: 240,
            nnn: 85,
            buyIn: 0,
          }),
          A('business', 'sba7a', {
            id: 'cornerston',
            addr: 'Cornerstone Plumbing Co',
            price: 1180000,
            rent: 33910,
            growth: 4,
            buyIn: 0,
            dp: 10,
          }),
          A('business', 'sba7a', {
            id: 'summitfrei',
            addr: 'Summit Freight & Logistics',
            price: 1455000,
            rent: 41810,
            growth: 4,
            buyIn: 0,
            dp: 10,
          }),
          A('business', 'sba7a', {
            id: 'keystonehv',
            addr: 'Keystone HVAC Services',
            price: 1790000,
            rent: 51440,
            growth: 4,
            buyIn: 0,
            dp: 10,
          }),
          A('commercial', 'comm25', {
            id: 'redwoodlog',
            addr: 'Redwood Logistics Center',
            price: 2200000,
            growth: 4,
            dp: 40,
            rent: 20070,
            tax: 1375,
            ins: 550,
            hoa: 550,
            nnn: 85,
            buyIn: 0,
          }),
          A('business', 'bankbiz', {
            id: 'apexproper',
            addr: 'Apex Property Services',
            price: 2705000,
            rent: 66300,
            growth: 4,
            buyIn: 0,
            dp: 25,
          }),
          A('business', 'bankbiz', {
            id: 'meridianst',
            addr: 'Meridian Staffing Group',
            price: 3325000,
            rent: 81500,
            growth: 4,
            buyIn: 0,
            dp: 25,
          }),
          A('business', 'bankbiz', {
            id: 'ironwoodma',
            addr: 'Ironwood Manufacturing',
            price: 4090000,
            rent: 87390,
            growth: 4,
            buyIn: 0,
            dp: 25,
          }),
          A('commercial', 'comm25', {
            id: 'bayviewmed',
            addr: 'Bayview Medical Plaza',
            price: 5035000,
            growth: 4,
            dp: 50,
            rent: 41040,
            tax: 3147,
            ins: 1259,
            hoa: 1259,
            nnn: 85,
            buyIn: 0,
          }),
          A('business', 'bankbiz', {
            id: 'graniteind',
            addr: 'Granite Industrial Supply',
            price: 6190000,
            rent: 109750,
            growth: 4,
            buyIn: 0,
            dp: 30,
          }),
          A('business', 'bankbiz', {
            id: 'bayviewden',
            addr: 'Bayview Dental Group',
            price: 7615000,
            rent: 135020,
            growth: 4,
            buyIn: 0,
            dp: 30,
          }),
          A('business', 'bankbiz', {
            id: 'pioneerhea',
            addr: 'Pioneer Healthcare Staffing',
            price: 9365000,
            rent: 166050,
            growth: 4,
            buyIn: 0,
            dp: 30,
          }),
          A('commercial', 'comm25', {
            id: 'summitbusi',
            addr: 'Summit Business Park',
            price: 11520000,
            growth: 4,
            dp: 45,
            rent: 99500,
            tax: 7200,
            ins: 2880,
            hoa: 2880,
            nnn: 85,
            buyIn: 0,
          }),
          A('business', 'bankbiz', {
            id: 'atlasdistr',
            addr: 'Atlas Distribution Group',
            price: 14170000,
            rent: 231540,
            growth: 4,
            buyIn: 0,
            dp: 35,
          }),
          A('business', 'bankbiz', {
            id: 'beaconengi',
            addr: 'Beacon Engineering Services',
            price: 17425000,
            rent: 284720,
            growth: 4,
            buyIn: 0,
            dp: 35,
          }),
          A('business', 'bankbiz', {
            id: 'northstarp',
            addr: 'Northstar Packaging',
            price: 21435000,
            rent: 350250,
            growth: 4,
            buyIn: 0,
            dp: 35,
          }),
          A('commercial', 'comm25', {
            id: 'crossroads',
            addr: 'Crossroads Retail Center',
            price: 26365000,
            growth: 4,
            dp: 40,
            rent: 240560,
            tax: 16478,
            ins: 6591,
            hoa: 6591,
            nnn: 85,
            buyIn: 0,
          }),
          A('business', 'bankbiz', {
            id: 'harvestfoo',
            addr: 'Harvest Foods Wholesale',
            price: 32430000,
            rent: 529900,
            growth: 4,
            buyIn: 0,
            dp: 35,
          }),
          A('business', 'bankbiz', {
            id: 'lighthouse',
            addr: 'Lighthouse Security Services',
            price: 39890000,
            rent: 655500,
            growth: 4,
            buyIn: 0,
            dp: 35,
          }),
          lostCreek(),
        ],
      }),
    );
  };
  /* LEGACY small sample (the Load realistic sample button; the app's default is seedPlan above; listed in the order the assets are bought). Every loan, price, cap rate, multiple and growth rate is checked against
     the grader's benchmark file (prototype/grader). Homes cash flow positive. Recycles sale cash; needs about $1.3M of outside cash. */
  const seed = () => {
    const A = newAsset;
    return netCosts(
      normalize({
        added: ak(),
        g: Object.assign({}, GDEF, { otherDebt: 450 }),
        p: Object.assign(samplePersonal(), { cash: 100000 }),
        houses: [
          A('house', undefined, {
            id: 'maple',
            status: 'owned',
            extra: 600,
            paid: 18,
            growth: 3.5,
            loanId: 'custom',
            rate: 6.5,
            addr: '1412 Maple Ridge Dr',
            price: 185000,
            rent: 1900,
            tax: 215,
            ins: 90,
          }),
          A('house', undefined, {
            id: 'cedar',
            status: 'owned',
            extra: 400,
            paid: 30,
            growth: 3.5,
            loanId: 'custom',
            rate: 6.75,
            addr: '2207 Cedar Hollow Ln',
            price: 165000,
            rent: 1750,
            tax: 180,
            ins: 85,
          }),
          A('business', undefined, {
            id: 'auto',
            status: 'owned',
            paid: 12,
            growth: 5,
            loanId: 'custom',
            rate: 9.5,
            addr: 'Precision Auto Care',
            price: 1100000,
            rent: 33950,
          }),
          A('house', 'cashh', {
            id: 'ridge',
            buyIn: 8,
            growth: 3.5,
            capex: 35000,
            capexMonths: 4,
            liftValue: 45,
            exit: 'sell',
            exitMonth: 20,
            addr: '5521 Ridgeview Ct',
            price: 130000,
            rent: 1300,
            tax: 150,
            ins: 70,
          }),
          A('commercial', 'comm25', {
            id: 'north',
            buyIn: 18,
            capex: 70000,
            capexMonths: 8,
            liftValue: 16,
            liftIncome: 12,
            exit: 'sell',
            exitMonth: 96,
            addr: 'Northgate Retail Strip',
            price: 750000,
            rent: 8300,
            tax: 500,
            ins: 380,
            hoa: 250,
            sellCost: 4,
          }),
          A('house', 'cashh', {
            id: 'syc',
            buyIn: 26,
            growth: 3.5,
            capex: 32000,
            capexMonths: 4,
            liftValue: 42,
            exit: 'sell',
            exitMonth: 44,
            addr: '7702 Sycamore Dr',
            price: 140000,
            rent: 1400,
            tax: 160,
            ins: 75,
          }),
          A('house', 'dscr', {
            id: 'birch',
            growth: 3.5,
            addr: '908 Birchwood Ct',
            price: 195000,
            rent: 2050,
            tax: 220,
            ins: 90,
          }),
          A('business', 'sba7a', {
            id: 'keystone',
            buyIn: 32,
            growth: 7,
            exit: 'merge',
            exitMonth: 68,
            exitLift: 10,
            mergeInto: 'auto',
            addr: 'Keystone HVAC Services',
            rent: 27800,
          }),
          A('house', 'dscr', {
            id: 'willow',
            growth: 3.5,
            addr: '3350 Willow Bend Rd',
            price: 210000,
            rent: 2175,
            tax: 235,
            ins: 95,
          }),
          A('house', 'cashh', {
            id: 'elm',
            buyIn: 46,
            growth: 3.5,
            capex: 38000,
            capexMonths: 5,
            liftValue: 44,
            exit: 'sell',
            exitMonth: 66,
            addr: '418 Elm Street',
            price: 150000,
            rent: 1500,
            tax: 170,
            ins: 80,
          }),
          A('commercial', undefined, {
            id: 'harbor',
            buyIn: 56,
            loanId: 'custom',
            dp: 35,
            addr: 'Harbor St Self-Storage',
            price: 1400000,
            rent: 13650,
            ins: 650,
          }),
          A('business', 'sba7a', {
            id: 'freight',
            buyIn: 62,
            growth: 8,
            addr: 'Summit Freight & Logistics',
            price: 1800000,
            rent: 41650,
          }),
          A('house', 'dscr', {
            id: 'linden',
            buyIn: 84,
            growth: 3.5,
            addr: '2914 Linden Way',
            price: 175000,
            rent: 1850,
            tax: 195,
            ins: 85,
          }),
          A('commercial', undefined, {
            id: 'lake',
            buyIn: 100,
            loanId: 'custom',
            dp: 35,
            addr: 'Lakeview Medical Office',
            price: 1800000,
            rent: 17450,
            tax: 1000,
            ins: 800,
            hoa: 500,
          }),
        ],
      }),
    );
  };
