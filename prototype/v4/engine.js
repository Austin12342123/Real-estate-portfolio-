/*STAMP*/globalThis.__BUILD=Object.assign(globalThis.__BUILD||{},{engine:'60830b8f'});/*ENDSTAMP*/
/* Portfolio finance engine v4 — pure functions, no DOM. Browser: window.Engine. Node: module.exports.
   Asset = { id, addr, type:'house'|'commercial'|'business', status:'owned'|'planned', price, dp, rate, term(months), io, closingPct, loanId,
   extra, driver, wait, rent (monthly base rent, or monthly owner profit for a business = revenue x margin/100), revenue (business only: monthly revenue, or null = rent / margin) and margin (business only: owner profit % of revenue, or null = 20), tax, ins, hoa (gross costs), nnn (% of tax+ins+hoa tenants repay), mat (months until the loan is due, 0 = none; io loans are due at their term), refiRate/refiTerm (null = Settings), liens, paid, buyIn (the earliest month it may be bought; the trust decides the real month), growth(%/yr or null), target (old links; ignored: every asset is funded by the trust of all assets before it) }.
   Percentages are plain numbers (85 = 85%). Money is dollars. Time is months. */
(function (root) {
  const GDEF = {
    cap: 85,
    capBiz: 50,
    haircut: 0,
    closing: 3,
    vac: 7,
    refiRate: 7.5,
    refiTerm: 300,
    mgmt: 8,
    maint: 1,
    appr: 0,
    hrate: 8.5,
    dti: 43,
    p1: 0,
    p2: 0,
    rentCount: 75,
    otherDebt: 0,
    horizon: 480,
    planYears: 20,
    autoPay: true,
    gap: 4,
  };
  const TYPES = {
    house: { label: 'Single-family home', short: 'Home' },
    commercial: { label: 'Commercial property', short: 'Commercial' },
    business: { label: 'Business', short: 'Business' },
  };
  /* Loan options. term is in months. io = interest-only: the balance left at the end of the term is refinanced into a level-payment loan at the Settings refinance rate and term (loanPath). */
  const LOANS = [
    {
      id: 'conv30',
      types: ['house'],
      name: 'Conventional 30-year',
      dp: 20,
      rate: 7.5,
      term: 360,
      io: false,
      closing: 3,
      note: 'Standard investor mortgage. Rate is a little higher than for a home you live in.',
    },
    {
      id: 'conv15',
      types: ['house'],
      name: 'Conventional 15-year',
      dp: 20,
      rate: 7.0,
      term: 180,
      io: false,
      closing: 3,
      note: 'Higher payment, builds equity fast.',
    },
    {
      id: 'fha',
      types: ['house'],
      name: 'FHA 30-year (you live there)',
      dp: 3.5,
      rate: 6.9,
      term: 360,
      io: false,
      closing: 4,
      upfrontMip: 1.75,
      annualMip: 0.55,
      ownerOcc: true,
      note: 'Low down payment; adds mortgage insurance. Owner-occupied only.',
    },
    {
      id: 'k203',
      types: ['house'],
      name: 'FHA 203(k) rehab loan (you live there)',
      dp: 3.5,
      rate: 7.15,
      term: 360,
      io: false,
      closing: 5,
      upfrontMip: 1.75,
      annualMip: 0.55,
      ownerOcc: true,
      finRehab: true,
      rehabDefaults: { capex: 40000, capexMonths: 6, liftIncome: 8 },
      note: 'Buy and renovate with one loan. The rehab budget is financed with the purchase (3.5% down on price + rehab). Limited 203(k): rehab up to $75,000, no consultant. Larger rehabs need a Standard 203(k) with a HUD consultant. You must live in it.',
    },
    {
      id: 'dscr',
      types: ['house'],
      name: 'DSCR investor loan',
      dp: 25,
      rate: 7.75,
      term: 360,
      io: false,
      closing: 4,
      note: 'Qualifies on the rent, not your income.',
    },
    {
      id: 'cashh',
      types: ['house'],
      name: 'Cash purchase',
      dp: 100,
      rate: 0,
      term: 360,
      io: false,
      closing: 2,
      note: 'No loan.',
    },
    {
      id: 'comm25',
      types: ['commercial'],
      name: 'Commercial bank, 25-year',
      dp: 25,
      rate: 7.25,
      term: 300,
      io: false,
      closing: 3,
      note: 'Typical bank loan on income property.',
    },
    {
      id: 'sba504',
      types: ['commercial'],
      name: 'SBA 504 (you operate in it)',
      dp: 10,
      rate: 6.75,
      term: 300,
      io: false,
      closing: 3.5,
      note: 'Low down payment. Needs owner-occupancy.',
    },
    {
      id: 'bridge',
      types: ['commercial'],
      name: 'Bridge loan, interest-only',
      dp: 30,
      rate: 9.5,
      term: 36,
      io: true,
      closing: 3,
      note: 'Payment covers interest only. At maturity the balance is refinanced at the Settings rate and term.',
    },
    {
      id: 'sellerc',
      types: ['commercial'],
      name: 'Seller financing',
      dp: 10,
      rate: 6.0,
      term: 240,
      io: false,
      closing: 2,
      note: 'Seller carries the loan. Terms vary, and sellers usually carry only part of the price.',
    },
    {
      id: 'sba7a',
      types: ['business'],
      name: 'SBA 7(a) loan (up to $5M)',
      dp: 10,
      rate: 9.75,
      term: 120,
      io: false,
      closing: 3,
      note: 'Common for buying a business. SBA caps 7(a) at $5M.',
    },
    {
      id: 'bankbiz',
      types: ['business'],
      name: 'Bank term loan',
      dp: 25,
      rate: 9.0,
      term: 84,
      io: false,
      closing: 2,
      note: 'Shorter term, bigger payment.',
    },
    {
      id: 'sellerb',
      types: ['business'],
      name: 'Seller note',
      dp: 20,
      rate: 7.0,
      term: 60,
      io: false,
      closing: 1.5,
      note: 'The seller finances part of the price. This preset has the seller carry 80%, which is aggressive; sellers usually carry 10% to 50%.',
    },
    {
      id: 'cashb',
      types: ['business'],
      name: 'Cash purchase',
      dp: 100,
      rate: 0,
      term: 360,
      io: false,
      closing: 1.5,
      note: 'No loan.',
    },
  ];
  /* Multi-family loan options (2+ units). Same fields as LOANS (dp, rate, term in months, io, closing, mat = balloon month, upfrontMip / annualMip, ownerOcc) and read by applyLoan, loan() and loanPath() the same way.
     They live in their own list so the single-family, commercial and business lists stay exactly as they were. Rates and terms are TYPICAL (mid-2026 lender pages), not a quote.
     fit = size groups it suits: 'small' (2-4 units, residential loans), 'big' (5+ units, commercial / agency loans), 'pack' (a pack of houses bought together). minU / maxU = unit limits, only = the one-line reason shown when it does not fit.
     group = how the Add screen lists it. info = true for a structure the model cannot show faithfully: modelledAs names the closest modelled equivalent (said in its (i) text too). dscr = the DSCR a lender usually wants. */
  const MFLOANS = [
    {
      id: 'mfFha',
      types: ['multi'],
      group: 'live',
      name: 'FHA 203(b), 2-4 units (you live there)',
      dp: 3.5,
      rate: 6.9,
      term: 360,
      io: false,
      closing: 4,
      upfrontMip: 1.75,
      annualMip: 0.55,
      ownerOcc: true,
      fit: ['small'],
      only: 'Only for 2-4 units you live in',
      dscr: 1,
      note: 'House hack: live in one unit, rent the rest. Adds mortgage insurance.',
    },
    {
      id: 'mfVa',
      types: ['multi'],
      group: 'live',
      name: 'VA loan, 2-4 units (you live there)',
      dp: 0,
      rate: 6.5,
      term: 360,
      io: false,
      closing: 3,
      upfrontMip: 2.15,
      feeMax: 3.3 /* E-RV7-9: VA funding fee, subsequent use with under 5% down (va.gov funding fee table) */,
      annualMip: 0,
      ownerOcc: true,
      fit: ['small'],
      only: 'Only for 2-4 units you live in',
      dscr: 1,
      note: 'For eligible veterans. No down payment. The VA funding fee is financed.',
    },
    {
      id: 'mfConvOO',
      types: ['multi'],
      group: 'live',
      name: 'Conventional 2-4 units (you live there)',
      dp: 10,
      rate: 6.9,
      term: 360,
      io: false,
      closing: 3,
      ownerOcc: true,
      fit: ['small'],
      only: 'Only for 2-4 units you live in',
      dscr: 1,
      note: 'Low down payment if you live in one unit: about 5% for 2 units, 10-25% for 3-4.',
    },
    {
      id: 'mfK203',
      types: ['multi'],
      group: 'live',
      name: 'FHA 203(k) rehab, 2-4 units (you live there)',
      dp: 3.5,
      rate: 7.15,
      term: 360,
      io: false,
      closing: 5,
      upfrontMip: 1.75,
      annualMip: 0.55,
      ownerOcc: true,
      finRehab: true,
      rehabDefaults: { capex: 40000, capexMonths: 6, liftIncome: 8 },
      fit: ['small'],
      only: 'Only for 2-4 units you live in',
      dscr: 1,
      note: 'Buy and renovate with one loan. You must live in one unit.',
    },
    {
      id: 'mfConvInv',
      types: ['multi'],
      group: 'invest',
      name: 'Conventional 2-4 units (investor)',
      dp: 20,
      rate: 7.5,
      term: 360,
      io: false,
      closing: 3,
      fit: ['small'],
      only: 'Only for 2-4 units',
      dscr: 1,
      note: 'Standard investor mortgage on a duplex to fourplex: 15-25% down.',
    },
    {
      id: 'mfBlanket',
      types: ['multi'],
      group: 'invest',
      name: 'Blanket loan, pack of houses',
      dp: 25,
      rate: 7.9,
      term: 360,
      io: false,
      closing: 4,
      fit: ['pack'],
      only: 'Only for a pack of houses',
      dscr: 1.15,
      note: 'One loan over all the houses. Ask for release clauses to sell one house.',
    },
    {
      id: 'mfDscr',
      types: ['multi'],
      group: 'invest',
      name: 'DSCR investor loan, 1-4 units or a pack',
      dp: 25,
      rate: 7.75,
      term: 360,
      io: false,
      closing: 4,
      fit: ['small', 'pack'],
      only: 'For 2-4 units or a pack of houses',
      dscr: 1.1,
      note: 'Qualifies on the rent, not your income. Many lenders accept Section 8.',
    },
    {
      id: 'mfSbl',
      types: ['multi'],
      group: 'invest',
      name: 'Agency small-balance loan (5-50 units)',
      dp: 25,
      rate: 6.75,
      term: 360,
      mat: 120,
      io: false,
      closing: 2.5,
      fit: ['big'],
      minU: 5,
      maxU: 50,
      only: 'For buildings of 5 to 50 units',
      dscr: 1.25,
      note: '10-year term, 30-year schedule, usually no personal guarantee.',
    },
    {
      id: 'mfAgency',
      types: ['multi'],
      group: 'invest',
      name: 'Agency loan, Fannie Mae / Freddie Mac (5+ units)',
      dp: 25,
      rate: 6.4,
      term: 360,
      mat: 120,
      io: false,
      closing: 2.5,
      fit: ['big'],
      minU: 5,
      only: 'Only for 5+ unit buildings',
      dscr: 1.25,
      note: 'Best rates for stable buildings. 10-year term, 30-year schedule.',
    },
    {
      id: 'mfHud',
      types: ['multi'],
      group: 'invest',
      name: 'HUD / FHA 223(f), 35-year (20+ units)',
      dp: 15,
      rate: 6.0,
      term: 420,
      io: false,
      closing: 4.5,
      annualMip: 0.25,
      fit: ['big'],
      minU: 20,
      only: 'Needs about 20+ units ($2M+ loan)',
      dscr: 1.18,
      note: 'Longest term, highest loan share, fixed rate. Slow and paperwork heavy.',
    },
    {
      id: 'mfBank5',
      types: ['multi'],
      group: 'invest',
      name: 'Bank loan, 5-year balloon, 25-year schedule',
      dp: 25,
      rate: 7.0,
      term: 300,
      mat: 60,
      io: false,
      closing: 2,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1.25,
      note: 'Fast and flexible. The balance is due in year 5 and refinanced.',
    },
    {
      id: 'mfBank10',
      types: ['multi'],
      group: 'invest',
      name: 'Bank loan, 10-year fixed, 25-year schedule',
      dp: 25,
      rate: 7.25,
      term: 300,
      mat: 120,
      io: false,
      closing: 2,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1.25,
      note: 'Bank or credit-union portfolio loan. Often a full personal guarantee.',
    },
    {
      id: 'mfCmbs',
      types: ['multi'],
      group: 'invest',
      name: 'CMBS conduit loan (20+ units)',
      dp: 30,
      rate: 6.75,
      term: 360,
      mat: 120,
      io: false,
      closing: 4,
      fit: ['big'],
      minU: 20,
      only: 'Needs about 20+ units ($2M+ loan)',
      dscr: 1.25,
      note: 'Non-recourse, 10-year term. Costly to pay off early.',
    },
    {
      id: 'mfSba504',
      types: ['multi'],
      group: 'invest',
      name: 'SBA 504, mixed-use (you run a business there)',
      dp: 10,
      rate: 6.75,
      term: 300,
      io: false,
      closing: 3.5,
      fit: ['small', 'big'],
      only: 'Not for a pack of houses',
      dscr: 1.15,
      note: 'Only if your business uses 51%+ of the building. Not for pure rentals.',
    },
    {
      id: 'mfBridge',
      types: ['multi'],
      group: 'invest',
      name: 'Bridge loan, interest-only (value-add)',
      dp: 25,
      rate: 9.75,
      term: 24,
      io: true,
      closing: 4,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1,
      note: 'Renovate and fill the building, then refinance into an agency or HUD loan.',
    },
    {
      id: 'mfSeller',
      types: ['multi'],
      group: 'creative',
      name: 'Seller note with balloon',
      dp: 20,
      rate: 6.0,
      term: 300,
      mat: 60,
      io: false,
      closing: 2,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1,
      note: 'The seller carries the loan: 10-30% down, due in 3-10 years.',
    },
    {
      id: 'mfSellerIO',
      types: ['multi'],
      group: 'creative',
      name: 'Seller financing, interest-only',
      dp: 25,
      rate: 5.5,
      term: 60,
      io: true,
      closing: 1.5,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1,
      note: 'Seller carries the loan and you pay interest only for about 5 years.',
    },
    {
      id: 'mfAssume',
      types: ['multi'],
      group: 'creative',
      name: "Assumable loan (take over the seller's loan)",
      dp: 35,
      rate: 4.5,
      term: 300,
      io: false,
      closing: 1.5,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1.2,
      note: "Keep the seller's older, lower rate. You pay the gap in cash.",
    },
    {
      id: 'mfLease',
      types: ['multi'],
      group: 'creative',
      name: 'Master lease with option to buy',
      info: true,
      modelledAs: 'a 5-year interest-only seller loan with a 3% option fee',
      dp: 3,
      rate: 6.5,
      term: 60,
      io: true,
      closing: 1,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1,
      note: 'Info only. Modelled as a 5-year interest-only seller loan: option fee down, rent as payment.',
    },
    {
      id: 'mfSubTo',
      types: ['multi'],
      group: 'creative',
      name: "Subject-to (seller's loan stays in place)",
      info: true,
      modelledAs: "taking over the seller's loan, with the gap paid in cash",
      dp: 15,
      rate: 4.0,
      term: 300,
      io: false,
      closing: 1.5,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 1,
      note: "Info only. Modelled as taking over the seller's loan. The lender can call it due.",
    },
    {
      id: 'mfJv',
      types: ['multi'],
      group: 'creative',
      name: 'Equity partner / joint venture',
      info: true,
      modelledAs: 'a 75% bank loan with the partner funding the down payment',
      dp: 25,
      rate: 7.25,
      term: 300,
      mat: 120,
      io: false,
      closing: 2.5,
      fit: ['big', 'pack'],
      minU: 5,
      only: 'Best for 5+ units or a pack',
      dscr: 1.25,
      note: 'Info only. Modelled as a 75% bank loan. Record partner money under Finances.',
    },
    {
      id: 'mfCash',
      types: ['multi'],
      group: 'invest',
      name: 'Cash purchase',
      dp: 100,
      rate: 0,
      term: 360,
      io: false,
      closing: 2,
      fit: ['small', 'big', 'pack'],
      only: 'Only for 2+ units',
      dscr: 0,
      note: 'No loan.',
    },
  ];
  MFLOANS.forEach((l) => {
    l.multi = true;
  });
  const loanById = (id) => LOANS.find((l) => l.id === id) || MFLOANS.find((l) => l.id === id);
  const loansFor = (type, h) =>
    type === 'house' && h && h.kind === 'multi' ? MFLOANS : LOANS.filter((l) => l.types.indexOf(type) >= 0);
  /* size group of a multi-family purchase: 2-4 units = residential loans, 5+ = commercial / agency loans, a pack of houses = portfolio (blanket) loans */
  const mfCat = (units, pack) => (pack ? 'pack' : units <= 4 ? 'small' : 'big');
  const mfFit = (l, units, pack) => {
    const c = mfCat(units, pack);
    if (
      l.fit.indexOf(c) < 0 ||
      (l.minU && units < l.minU && !(pack && l.fit.indexOf('pack') >= 0)) ||
      (l.maxU && units > l.maxU && !pack)
    )
      return { ok: false, why: l.only };
    return { ok: true, why: '' };
  };
  const mfLoans = (units, pack) => MFLOANS.map((l) => Object.assign({ loan: l }, mfFit(l, units, pack)));
  const mfFirst = (units, pack) => (mfLoans(units, pack).find((x) => x.ok) || { loan: MFLOANS[0] }).loan.id;
  /* B2: more home loan types, in their own piece so the original LOANS list above stays exactly as it was. They are APPENDED to LOANS, so the existing ids, their order and every number are unchanged
     and loansFor('house')[0] is still the first original loan. Fields as LOANS (dp %, rate %, term in months, io, closing %, upfrontMip / annualMip, ownerOcc, mat = balloon month).
     source = where the default comes from, with the publisher and the date of the figure. Defaults are CURRENT published figures (Nov 2026) wherever a survey or rate table exists; they are typical, not a quote, and every box is editable once the loan is picked (Custom stays available).
     Still a labelled TEMPLATE (note starts with "Template:"): private money (no published survey, only lender-blog ranges) and subject-to (no lender product: the rate is the seller's own loan). Same-day benchmarks used below: prime 7.00% (WSJ / Fed H.15, unchanged since 2026-09-16);
     Freddie Mac 30-year 7.18% (2026-11-05); this app's investor 30-year preset 7.5%. Sources were read through web search result summaries on 2026-12-02/03 (va.gov and bankrate.com could not be opened from the build session: those figures are quoted from the search summaries). */
  const MORE_LOANS = [
    {
      id: 'va',
      types: ['house'],
      name: 'VA loan (you live there)',
      dp: 0,
      rate: 6.5,
      term: 360,
      io: false,
      closing: 3,
      upfrontMip: 2.15,
      feeMax: 3.3 /* E-RV7-9: VA funding fee, subsequent use with under 5% down (va.gov funding fee table) */,
      annualMip: 0,
      ownerOcc: true,
      source: 'VA funding fee table (va.gov, home loan funding fee, current since April 2023, rechecked from search summaries 2026-12): 2.15% of the loan for first use with no down payment. Rate is typical and equals the 2-4 unit VA preset.',
      note: 'For eligible veterans and service members. No down payment, no monthly mortgage insurance, a one-time funding fee of 2.15% (first use) added to the loan. You must live in it.',
    },
    {
      id: 'sellerh',
      types: ['house'],
      name: 'Seller financing, 5-year balloon',
      dp: 15,
      rate: 7.5,
      term: 360,
      mat: 60,
      io: false,
      closing: 2,
      source: 'Seller financing guide 2026 (mortgage-info.com, 2026): fixed rates 6.5% to 9.0%, down payment 10% to 20%, balloon due in 3 to 10 years on a 20 to 30 year schedule; Bankrate owner-financing page: rates close to conventional. 7.5% = the app investor 30-year rate; 15% down = middle of 10% to 20%; 5-year balloon.',
      note: 'Terms are negotiated, so edit them to your deal. The seller carries the loan on a 30-year schedule and the balance is due in 5 years, when it is refinanced at the Settings rate and term.',
    },
    {
      id: 'hardm',
      types: ['house'],
      name: 'Hard money loan, 12 months',
      dp: 25,
      rate: 10.4,
      term: 12,
      io: true,
      closing: 3,
      source: 'HardMoneyLenders.io survey July 2026: national average 10.36%; Lightning Docs September 2026: bridge loan average 10.03%; Analytics Logics Q3 2025: average 2.13 origination points; Rocket Mortgage, LendingTree, Crestmont Capital 2026: terms 6 to 24 months, 65% to 75% of value. Closing 3% = about 2.1 points plus fees.',
      note: 'Short, interest-only, paid back by a refinance or a sale. Closing is the points plus fees. Rates run about 8% to 15% by lender: edit the rate and points to your quote.',
    },
    {
      id: 'heloc',
      types: ['house'],
      name: 'HELOC on another property, interest-only',
      dp: 20,
      rate: 7.5,
      term: 120,
      io: true,
      closing: 2,
      source: 'Bankrate national average HELOC rate 7.49% on 2026-11-04 (survey of the largest lenders); prime 7.00% (WSJ, unchanged since 2026-09-16); 10-year draw with interest-only payments (PenFed, Opendoor); total borrowing capped at 80% to 85% of the other property value.',
      note: 'You borrow the down payment against a property you already own. The rate is variable (prime plus a margin), so it moves when prime moves. After the 10-year draw period the balance is refinanced at the Settings rate and term.',
    },
    {
      id: 'iohome',
      types: ['house'],
      name: 'Investor loan, 10 years of interest only',
      dp: 25,
      rate: 8.0,
      term: 120,
      io: true,
      closing: 4,
      source: 'DSCR investor lenders 2026 (The Mortgage Reports, Nov 2026 guide; May 2026 rate table): interest-only runs 0.25 to 0.5 point above amortizing, 10-year interest-only is the common option, range 7.00% to 9.25%. 8.0% = this app DSCR preset 7.75% + 0.25.',
      note: 'You pay interest only for 10 years, then the balance is refinanced at the Settings rate and term. Lower payment, no principal paid down. Rates depend on credit, DSCR and loan size.',
    },
    {
      id: 'subto',
      types: ['house'],
      name: "Subject-to (seller's loan stays in place)",
      info: true,
      modelledAs: "taking over the seller's loan, with the gap paid in cash",
      dp: 15,
      rate: 4.0,
      term: 300,
      io: false,
      closing: 2,
      source: "Not a lender product, so there is no published rate. The default uses the share of mortgages still under 4%: 49.1% of outstanding mortgages (Realtor.com Q2 2026 data), so 4.0% is a typical seller rate; 15% paid in cash is this app 2+ unit subject-to preset.",
      note: "Template: type the seller's real balance, rate and years left. The lender can call the loan due when the title changes (due-on-sale clause).",
    },
    {
      id: 'private',
      types: ['house'],
      name: 'Private money loan, 3 years',
      dp: 20,
      rate: 9.0,
      term: 36,
      io: true,
      closing: 2,
      source: 'No published survey. Private lender guides and 2026 market commentary quote 8% to 15% (9% to 12% for experienced investors), 1 to 4 points, 6 to 36 months; the low end of the experienced range is used.',
      note: 'Template: a loan from a private individual. Interest only, due in 3 years, then refinanced at the Settings rate and term. Edit every number to the agreement you make.',
    },
    {
      id: 'conv40',
      types: ['house'],
      name: '40-year fixed (extended term)',
      dp: 25,
      rate: 8.0,
      term: 480,
      io: false,
      closing: 3,
      source: 'Bankrate 2026-08-11: 40-year loan 7.28% vs 30-year 6.78% (0.5 point more); non-QM only, since Fannie Mae and Freddie Mac offer 40 years only as a modification. 8.0% = this app investor 30-year 7.5% + 0.5.',
      note: 'Lower payment than 30 years, much more total interest, slow equity build-up. Few lenders offer it for investment homes (credit score about 660 or more).',
    },
  ];
  MORE_LOANS.forEach((l) => LOANS.push(l));
  /* A7: default property tax and insurance from the state and the price.
     SOURCES (fetched 2026-12-03):
       taxPct = effective property tax rate on owner-occupied housing, percent of home value per year, all 50 states + DC. Tax Foundation, "Facts & Figures 2026: How Does Your State Compare?", Table 33 "Property Taxes Paid as a Percentage of Owner-Occupied Housing Value, Calendar Year 2024" (US Census Bureau, American Community Survey; Tax Foundation calculations; US 0.90 percent).
         https://taxfoundation.org/wp-content/uploads/2026/05/TaxFoundation_FactsFigures26-5-28.pdf
       insYear = average annual homeowners insurance premium for $300,000 of dwelling coverage (STATE_REF_PRICE), excluding flood. Bankrate, "National Average Cost of Home Insurance in the United States is $2,470" (True Cost of Home Insurance report, Quadrant Information Services data, 2025-08-25), the ten states that release publishes:
         https://www.bankrate.com/press-releases/national-average-cost-of-home-insurance-in-the-united-states-is-2470/
         Bankrate's full 50-state table is rendered by script and could not be read here, and the NAIC site is not reachable from this environment, so every other state is null: null = no published figure was read, the flat default ($110 a month) stays. Do not fill a null from memory; add the figure with its source.
     Entry: { taxPct, insYear } (insYear null = keep the flat insurance default). stateDefaults() returns null for a state with no entry. */
  const STATE_DEFAULTS = {
    AK: { taxPct: 0.94, insYear: 942 },
    AL: { taxPct: 0.37, insYear: null },
    AR: { taxPct: 0.56, insYear: null },
    AZ: { taxPct: 0.48, insYear: null },
    CA: { taxPct: 0.7, insYear: null },
    CO: { taxPct: 0.5, insYear: null },
    CT: { taxPct: 1.54, insYear: null },
    DC: { taxPct: 0.6, insYear: null },
    DE: { taxPct: 0.54, insYear: 964 },
    FL: { taxPct: 0.78, insYear: 5735 },
    GA: { taxPct: 0.79, insYear: null },
    HI: { taxPct: 0.29, insYear: null },
    IA: { taxPct: 1.33, insYear: null },
    ID: { taxPct: 0.5, insYear: null },
    IL: { taxPct: 1.88, insYear: null },
    IN: { taxPct: 0.76, insYear: null },
    KS: { taxPct: 1.21, insYear: null },
    KY: { taxPct: 0.74, insYear: null },
    LA: { taxPct: 0.55, insYear: 6274 },
    MA: { taxPct: 1.0, insYear: null },
    MD: { taxPct: 0.92, insYear: null },
    ME: { taxPct: 0.98, insYear: null },
    MI: { taxPct: 1.19, insYear: null },
    MN: { taxPct: 1.0, insYear: null },
    MO: { taxPct: 0.89, insYear: null },
    MS: { taxPct: 0.58, insYear: 3468 },
    MT: { taxPct: 0.61, insYear: null },
    NC: { taxPct: 0.66, insYear: null },
    ND: { taxPct: 0.92, insYear: null },
    NE: { taxPct: 1.44, insYear: 6425 },
    NH: { taxPct: 1.5, insYear: 1036 },
    NJ: { taxPct: 1.88, insYear: 1206 },
    NM: { taxPct: 0.63, insYear: null },
    NV: { taxPct: 0.5, insYear: null },
    NY: { taxPct: 1.3, insYear: null },
    OH: { taxPct: 1.36, insYear: null },
    OK: { taxPct: 0.79, insYear: 4623 },
    OR: { taxPct: 0.81, insYear: null },
    PA: { taxPct: 1.26, insYear: null },
    RI: { taxPct: 1.12, insYear: null },
    SC: { taxPct: 0.49, insYear: null },
    SD: { taxPct: 1.0, insYear: null },
    TN: { taxPct: 0.52, insYear: null },
    TX: { taxPct: 1.4, insYear: null },
    UT: { taxPct: 0.48, insYear: null },
    VA: { taxPct: 0.78, insYear: null },
    VT: { taxPct: 1.51, insYear: 834 },
    WA: { taxPct: 0.75, insYear: null },
    WI: { taxPct: 1.32, insYear: null },
    WV: { taxPct: 0.51, insYear: null },
    WY: { taxPct: 0.53, insYear: null },
  };
  const STATE_REF_PRICE = 300000; /* the home value the average premium is quoted for; the premium is scaled by price / this, within 0.5x to 3x */
  const STATE_NAMES = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  };
  /* monthly { tax, ins } for a home in a state at a price, or null when the table has no entry (then nothing changes) */
  function stateDefaults(state, price) {
    const d = STATE_DEFAULTS[String(state || '').toUpperCase()];
    if (!d || !(+price > 0)) return null;
    return {
      tax: Math.round(((+price * d.taxPct) / 100 / 12) / 5) * 5,
      ins:
        d.insYear == null
          ? null
          : Math.round(((d.insYear / 12) * Math.min(3, Math.max(0.5, +price / STATE_REF_PRICE))) / 5) * 5,
    };
  }
  /* put the state's tax and insurance on a home. Only the parts still on 'auto' (taxAuto / insAuto, set when the state is picked) follow the state and the price; a typed tax or insurance is never overwritten. */
  function applyStateDefaults(h) {
    if ((h.type || 'house') !== 'house') return h;
    const d = stateDefaults(h.state, h.price);
    if (!d) return h;
    if (h.taxAuto) h.tax = d.tax;
    if (h.insAuto && d.ins !== null) h.ins = d.ins; /* no published premium for the state: the flat default stays */
    return h;
  }
  /* typical starting numbers by size (the research brief, typical not a quote): price, rent, tax and insurance per unit, management %, repairs %, reserve per unit per year, other owner-paid costs per month (utilities, payroll).
     Packs: single houses bought together (10% management, older houses so 1.2% repairs). 5-19 units: 8%. 20-49: 6% plus a part-time maintenance tech. 50+: 5% plus an on-site manager. All editable. */
  function mfDefaults(units, pack) {
    units = Math.max(2, Math.min(500, Math.round(+units || 2)));
    const c = mfCat(units, pack),
      r5 = (x) => Math.round(x / 5) * 5,
      u = units;
    const t = pack
      ? { p: 120000, rent: 1400, tx: 1.1, ins: 105, mg: 10, mt: 1.2, oth: 0 }
      : c === 'small'
        ? { p: 150000, rent: 1700, tx: 1.1, ins: 80, mg: 8, mt: null, oth: 0 }
        : u < 20
          ? { p: 110000, rent: 1250, tx: 1.2, ins: 75, mg: 8, mt: null, oth: 35 }
          : u < 50
            ? { p: 100000, rent: 1100, tx: 1.2, ins: 65, mg: 6, mt: null, oth: 60 }
            : { p: 100000, rent: 1150, tx: 1.2, ins: 60, mg: 5, mt: null, oth: 95 };
    const price = Math.round((t.p * u) / 1000) * 1000;
    return {
      price,
      rent: r5(t.rent * u),
      tax: Math.round((price * t.tx) / 100 / 12),
      ins: r5(t.ins * u),
      hoa: 0,
      mgmtPct: t.mg,
      maintPct: t.mt,
      mfRes: 300,
      mfOther: r5(t.oth * u),
      addr: pack
        ? 'New pack of ' + u + ' houses'
        : u === 2
          ? 'New duplex'
          : u === 3
            ? 'New triplex'
            : u === 4
              ? 'New fourplex'
              : 'New ' + u + '-unit building',
    };
  }
  /* ONE net-worth formula (today's page and every plan month): equity in the assets + your own savings + the cash the trust holds. */
  const netWorth = (equity, savings, trust) => (+equity || 0) + (+savings || 0) + (+trust || 0);
  let uid = 0;
  const DEFAULTS = {
    house: {
      addr: 'New home',
      price: 300000,
      rent: 2200,
      tax: 300,
      ins: 110,
      hoa: 0,
      nnn: 0,
      growth: 4,
      sellCost: 6,
    },
    commercial: {
      addr: 'New commercial property',
      price: 1500000,
      rent: 12500,
      tax: 940,
      ins: 375,
      hoa: 375,
      nnn: 85,
      growth: 4,
      sellCost: 5,
    },
    business: {
      addr: 'New business',
      price: 1000000,
      rent: 18000,
      revenue: 90000,
      margin: 20,
      tax: 0,
      ins: 0,
      hoa: 0,
      nnn: 0,
      growth: 4,
      sellCost: 8,
    },
  };
  function applyLoan(h, id) {
    const lo = loanById(id);
    if (!lo) {
      h.loanId = 'custom';
      h.mipUp = 0; /* A3: a custom loan has no mortgage insurance and is not an owner-occupied program */
      h.mipAnn = 0;
      h.ownerOcc = false;
      h.liveUnits = 0;
      return h;
    }
    const wasAuto =
      (+h.capex > 0 || +h.comp > 0) &&
      arvIsAuto(
        h,
      ); /* E25: an auto appraisal depends on the loan type (203(k): +15% of price + rehab; others: price + 1.4 x budget), so it is re-derived below; a typed appraisal is never touched */
    const prevLo = loanById(h.loanId);
    if (!lo.multi && ((lo.mat > 0) || (prevLo && prevLo.mat > 0))) h.mat = lo.mat || 0; /* B2: a home loan with a balloon (seller financing) sets it; switching away clears it. Loans without a balloon never touch mat */
    if (lo.multi)
      h.mat =
        lo.mat ||
        0; /* a multi-family loan sets its own balloon month (0 = none; an interest-only loan is due at its term anyway) */
    h.dp = lo.dp;
    h.rate = lo.rate;
    h.term = lo.term;
    h.io = !!lo.io;
    h.closingPct = lo.closing;
    h.loanId = lo.id;
    h.finCapex = !!lo.finRehab;
    h.mipUp = lo.upfrontMip || 0;
    h.mipAnn = lo.annualMip || 0;
    h.ownerOcc = !!lo.ownerOcc;
    h.liveUnits = lo.ownerOcc && h.kind === 'multi' ? null : 0; /* A4: picking a loan you live in does NOT guess: null = the user is asked how many units they live in (nothing is left out until they answer) */
    if (wasAuto) {
      h.arv = autoArv(h);
      h.arvAuto = true;
      h.gain = null;
    }
    if (lo.finRehab && lo.rehabDefaults && !(+h.capex > 0)) {
      Object.assign(h, lo.rehabDefaults);
      if (!(+h.arv > 0)) {
        h.arv = Math.round(((h.price + h.capex) * 1.15) / 1000) * 1000;
        h.arvAuto = true;
      }
    } /* auto-fill a typical rehab and a new appraisal 15% above total cost, only if none is set */
    return h;
  }
  function newAsset(type, loanId, o) {
    type = TYPES[type] ? type : 'house';
    const h = Object.assign(
      {
        id: 'h' + Date.now().toString(36) + uid++,
        type,
        status: 'planned',
        extra: 0,
        driver: 'extra',
        wait: 24,
        liens: 0,
        paid: 0,
        buyIn: 0,
        target: '',
        growth: null,
        io: false,
        closingPct: null,
        loanId: '',
        dp: 20,
        rate: 6.75,
        term: 360,
        mat: 0,
        refiRate: null,
        refiTerm: null,
        capex: 0,
        capexMonths: 6,
        arv: 0,
        arvAuto: false,
        gain: null,
        liftIncome: 0,
        exit: 'hold',
        exitMonth: 60,
        exitLift: 0,
        mergeInto: '',
        finCapex: false,
        mipUp: 0,
        mipAnn: 0,
        ownerOcc: false,
        liveUnits: null,
        state: '',
        taxAuto: false,
        insAuto: false,
        kind: 'single',
        units: 1,
        pack: false,
        mfRes: 300,
        mfOther: 0,
        mgmtPct: null,
        maintPct: null,
        boughtOn: null,
        jobPay: null,
        cushion: null,
        comp: null,
      },
      DEFAULTS[type],
    ); /* kind 'multi' = a building or pack of houses with units >= 2 (still type 'house'); mfRes = replacement reserve per unit per year, mfOther = other owner-paid costs per month, mgmtPct / maintPct = this asset's own management / repairs % (null = the Settings rate) */
    applyLoan(
      h,
      loanId || (o && o.kind === 'multi' ? mfFirst(+o.units || 2, !!o.pack) : loansFor(type)[0].id),
    );
    Object.assign(h, o || {});
    if (h.ownerOcc && h.kind === 'multi' && !(o && o.liveUnits !== undefined)) h.liveUnits = null; /* A4: asked, never guessed */
    if (type === 'house' && h.state && !(o && (o.tax !== undefined || o.ins !== undefined))) {
      h.taxAuto = true;
      h.insAuto = true;
      applyStateDefaults(h); /* A7: a home made with a state starts from that state's tax and insurance (when the table has it) */
    }
    if (type === 'business' && o && o.rent !== undefined) {
      if (o.revenue === undefined) h.revenue = null;
      if (o.margin === undefined) h.margin = null;
    } /* a business made from its owner profit (the seeded ones) has no revenue of its own: the page shows rent / margin */
    if (h.finCapex && !(o && +o.arv > 0)) {
      h.arv = Math.round(((h.price + h.capex) * 1.15) / 1000) * 1000;
      h.arvAuto = true;
    } /* default appraisal from the FINAL price + rehab; it follows price/rehab until you type your own appraisal or gain */
    return h;
  }
  /* a business's owner profit per month (h.rent) = revenue per month x margin. revOf / marginOf give the revenue and margin the page shows: stored ones, else the margin default (20%) and the revenue it implies */
  const marginOf = (h) => (isFinite(+h.margin) && h.margin !== null && h.margin !== '' ? +h.margin : 20);
  const revOf = (h) => {
    if (isFinite(+h.revenue) && h.revenue !== null && h.revenue !== '') return +h.revenue;
    const m = marginOf(h);
    return m > 0 ? (+h.rent || 0) / (m / 100) : 0;
  };
  /* the new appraised value that follows the improvement budget: price + 1.4 x budget (the app's own convention: the first four homes are built on it). A 203(k) loan keeps its own older rule (15% above price + rehab). No budget = no new appraisal (0: the value does not change). */
  const ARV_K = 1.4;
  const costBasisArv = (h) => {
    const c = Math.max(0, +h.capex || 0);
    if (!(c > 0)) return 0;
    return h.finCapex ? Math.round(((h.price + c) * 1.15) / 1000) * 1000 : Math.round(h.price + ARV_K * c);
  };
  /* E.appraisalAuto: the ONE function for the automatic new appraised value. Without an average comp value it is the cost basis (price + rehab rule, above). With one it is the middle of what was paid in and what the neighbours sell for: round((cost basis + comp) / 2), where the cost basis is the price when there is no budget. No budget and no comp = no appraisal. */
  const appraisalAuto = (h) => {
    const cb = costBasisArv(h),
      cp = +h.comp;
    return cp > 0 ? Math.round(((cb > 0 ? cb : Math.max(0, +h.price || 0)) + cp) / 2) : cb;
  };
  const autoArv = appraisalAuto;
  /* is the appraisal 'auto' (follows the budget) rather than typed by the user? true when the flag says so, when there is no appraisal and no budget, or when it is exactly what the rule gives (so the seeded homes, built on 1.4x, follow too). */
  const arvIsAuto = (h) =>
    !!h.arvAuto ||
    (!(+h.arv > 0) && !(+h.capex > 0)) ||
    (+h.arv > 0 && +h.arv === autoArv(h) && !(h.gain !== null && h.gain !== undefined && isFinite(+h.gain)));
  const newHouse = (o) => newAsset((o && o.type) || 'house', o && o.loanId, o);

  const H = (S, id) => S.houses.find((h) => h.id === id);
  const mi = (h) => h.rate / 1200;
  const baseAmt = (h) =>
    h.price +
    (h.finCapex ? Math.max(0, h.capex || 0) : 0); /* price + a rehab financed in the same loan (203(k)) */
  const downAmt = (h) => (baseAmt(h) * h.dp) / 100;
  const loan = (h) =>
    Math.max(0, baseAmt(h) - downAmt(h)) *
    (1 + (h.mipUp || 0) / 100); /* upfront mortgage insurance is financed */
  const mipMonthly = (h) =>
    (h.mipAnn || 0) > 0
      ? ((loan(h) / (1 + (h.mipUp || 0) / 100)) * h.mipAnn) / 100 / 12
      : 0; /* annual MIP is on the loan WITHOUT the financed upfront premium (24 CFR 203.284) */
  const amort = (L, i, n) => (L <= 0 ? 0 : i ? (L * i) / (1 - Math.pow(1 + i, -n)) : L / n);
  const pmt = amort; /* kept for callers that back-solve a payoff */
  const payment = (h) => {
    const L = loan(h),
      i = mi(h);
    return L <= 0 ? 0 : h.io ? L * i : amort(L, i, h.term);
  };
  const age0 = (h) => (h.status === 'owned' ? Math.max(0, h.paid || 0) : 0);
  const gr = (S, h) => {
    const v = h.growth == null || !isFinite(+h.growth) ? S.g.appr : +h.growth;
    return Math.max(-90, v);
  };
  const clPct = (S, h) => (h.closingPct == null || !isFinite(+h.closingPct) ? S.g.closing : +h.closingPct);
  function balToday(h) {
    const L = loan(h),
      i = mi(h),
      P = payment(h),
      k = age0(h);
    if (!k || h.io) return L;
    return Math.max(0, i ? L * Math.pow(1 + i, k) - (P * (Math.pow(1 + i, k) - 1)) / i : L - P * k);
  }
  const balK = (B0, i, A, k) =>
    Math.max(0, i ? B0 * Math.pow(1 + i, k) - (A * (Math.pow(1 + i, k) - 1)) / i : B0 - A * k);
  const valK = (S, h, k) => h.price * Math.pow(1 + gr(S, h) / 100, (age0(h) + k) / 12);
  /* value k months after the asset's start. After the improvement finishes, the value IS the new appraisal (arv), then it keeps growing from there. */
  const valAt = (S, h, k, cmV) => {
    const cm = cmV === undefined ? Math.max(0, h.capexMonths || 0) : cmV; /* VA1: cmV = the plan's month (since the buy) the work is done; Infinity = not done */
    return +h.arv > 0 && k >= cm ? h.arv * Math.pow(1 + gr(S, h) / 100, (k - cm) / 12) : valK(S, h, k);
  };
  /* value for the DEBT-VS-VALUE test only: a financed rehab (203(k)/FHA) puts the rehab in the loan from day one, so the value is the finished (appraised) value from purchase, not the as-is price until the work ends. An appraisal below the price is a bad input: it is not used here (the as-is value stays) and the test flags it instead. */
  const arvBad = (h) => !!(h.finCapex && (+h.capex || 0) > 0 && (+h.arv || 0) > 0 && +h.arv < (+h.price || 0));
  const valCltv = (S, h, k, cmV) => {
    const cm = Math.max(0, h.capexMonths || 0);
    if (!(h.finCapex && (+h.capex || 0) > 0) || k >= cm || arvBad(h)) return valAt(S, h, k, cmV);
    const a = +h.arv > 0 ? +h.arv : autoArv(h);
    return a > 0 ? a : valAt(S, h, k);
  };
  /* all the cash an asset takes: down payment + closing costs + improvements paid in cash (a financed rehab is part of the loan). VA1: for a planned asset the improvement part is paid after the buy (needClose is the cash to close) */
  const needFor = (S, h) =>
    downAmt(h) + (h.price * clPct(S, h)) / 100 + (h.finCapex ? 0 : Math.max(0, h.capex || 0));
  /* VA1 (Austin, Dec 17: 'value-add money is spent when it can be afforded'): a PLANNED asset's improvement budget paid in cash is not part of the cash to close; the plan pays it after the buy
     (pl.va). Owned assets (paid today) and a rehab financed in the loan (203(k)) are unchanged. vaSplit: the budget in equal amounts that add up to it exactly: under $8,000 one amount
     (h.vaMonths can split it), $8,000 or more at least 2 (default one per month of 'Months to finish'). h.vaStart null = as soon as affordable; a number = months after the buy. */
  const VA_SPLIT = 8000;
  const vaLater = (h) => !!h && h.status !== 'owned' && !h.finCapex && (+h.capex || 0) > 0;
  const vaSplit = (h) => {
    const b = Math.max(0, +h.capex || 0),
      um = h.vaMonths === null || h.vaMonths === undefined || !isFinite(+h.vaMonths) ? 0 : Math.round(+h.vaMonths),
      n0 = um > 0 ? um : b >= VA_SPLIT ? Math.round(+h.capexMonths || 0) : 1,
      n = Math.max(b >= VA_SPLIT ? 2 : 1, Math.min(60, n0 || 1)),
      cents = Math.round(b * 100),
      base = Math.floor(cents / n),
      amts = new Array(n).fill(0).map((_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100); /* equal to the cent; the odd cents go to the first amounts */
    return { budget: b, n, amts };
  };
  const vaStartOf = (h) => (h.vaStart === null || h.vaStart === undefined || h.vaStart === '' || !isFinite(+h.vaStart) ? null : Math.max(0, Math.round(+h.vaStart)));
  /* cash to close a planned asset: down payment + closing costs (+ an improvement paid at closing, which VA1 leaves only to owned assets) */
  const needClose = (S, h) => downAmt(h) + (h.price * clPct(S, h)) / 100 + (h.finCapex || vaLater(h) ? 0 : Math.max(0, h.capex || 0));
  const need = (S, h) => {
    const t = H(S, h.target);
    return t ? downAmt(t) + (t.price * clPct(S, t)) / 100 : 0;
  };
  /* operating income per month (rent or owner profit minus operating costs), before any loan payment */
  /* A4: the rent of the unit(s) the owner lives in is not income. h.liveUnits = how many units you live in (null or 0 = none counted, never guessed; the FHA / owner-occupied multi-family options set 1 when they are picked); that share of the rent (units you live in / units) is left out of every income figure. */
  const liveUnitsOf = (h) =>
    h && h.ownerOcc && (h.type || 'house') === 'house' && h.kind === 'multi'
      ? Math.max(0, Math.min(Math.round(+h.liveUnits || 0), Math.max(2, Math.round(+h.units || 2)) ))
      : 0;
  const liveRentOf = (h) =>
    liveUnitsOf(h) > 0 ? ((+h.rent || 0) * liveUnitsOf(h)) / Math.max(2, Math.round(+h.units || 2)) : 0;
  const rentIn = (h) => (+h.rent || 0) - liveRentOf(h); /* the rent that counts as income */
  const reimbOf = (h) =>
    (h.type || 'house') === 'business'
      ? 0
      : (Math.min(100, Math.max(0, +h.nnn || 0)) / 100) *
        ((+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0)); /* costs the tenants pay back (NNN leases) */
  /* multi-family costs: units, the replacement reserve (per unit per year) and other owner-paid costs (utilities, payroll) per month, and this asset's own management / repairs % when set */
  const isMulti = (h) => (h.type || 'house') === 'house' && h.kind === 'multi';
  const unitsOf = (h) => (isMulti(h) ? Math.max(2, Math.round(+h.units || 2)) : 1);
  const mfReserve = (h) => (isMulti(h) ? (unitsOf(h) * Math.max(0, +h.mfRes || 0)) / 12 : 0);
  const mfOther = (h) => (isMulti(h) ? Math.max(0, +h.mfOther || 0) : 0);
  const mgmtOf = (S, h) =>
    (h.type || 'house') !== 'business' && h.mgmtPct != null && h.mgmtPct !== '' && isFinite(+h.mgmtPct)
      ? +h.mgmtPct
      : S.g
          .mgmt; /* the property manager's % of rent collected: this asset's own (any home, building or commercial property; null = the Settings rate, which is what every asset used before). A business has no property manager: its owner profit is already after the people who run it, and a manager you pay when you do not run it is set in Finances. */
  const mgmtAmt = (S, h) =>
    (h.type || 'house') === 'business'
      ? 0
      : (mgmtOf(S, h) / 100) *
        (rentIn(h) + reimbOf(h)) *
        (1 - S.g.vac / 100); /* the property manager per month in dollars */
  const maintOf = (S, h) =>
    isMulti(h) && h.maintPct != null && h.maintPct !== '' && isFinite(+h.maintPct) ? +h.maintPct : S.g.maint;
  const noiOf = (S, h) => {
    const g = S.g;
    if ((h.type || 'house') === 'business') return h.rent;
    const egi = (rentIn(h) + reimbOf(h)) * (1 - g.vac / 100);
    return (
      egi -
      (h.tax +
        h.ins +
        h.hoa +
        ((maintOf(S, h) / 100) * h.price) / 12 +
        (mgmtOf(S, h) / 100) * egi +
        mfReserve(h) +
        mfOther(h))
    );
  };
  /* the multi-family money picture per month: every line, per unit, and the operating-expense ratio (costs before the loan / income after vacancy) */
  function mfInfo(S, h) {
    const g = S.g,
      n = unitsOf(h),
      egi = (rentIn(h) + reimbOf(h)) * (1 - g.vac / 100),
      gross = rentIn(h) + reimbOf(h);
    const L = {
      vac: gross - egi,
      tax: h.tax,
      ins: h.ins,
      hoa: h.hoa,
      maint: ((maintOf(S, h) / 100) * h.price) / 12,
      mgmt: (mgmtOf(S, h) / 100) * egi,
      res: mfReserve(h),
      other: mfOther(h),
    };
    const opex = L.tax + L.ins + L.hoa + L.maint + L.mgmt + L.res + L.other,
      noi = noiOf(S, h),
      per = {};
    Object.keys(L).forEach((k) => {
      per[k] = L[k] / n;
    });
    return {
      units: n,
      lines: L,
      perUnit: per,
      rentUnit: h.rent / n,
      egi,
      opex,
      noi,
      oer: egi > 0 ? (opex / egi) * 100 : NaN,
      cat: mfCat(n, !!h.pack),
    };
  }
  /* INT3 (E-INT3-5): the most a cash-out refinance may lend against this asset, % of its value. A business: Settings > Max loan vs value (business) (default 50%), the
     plan's lender rule for a loan not backed by real estate. Real estate: no extra limit here (the Timeline allows up to 95%; Max loan vs value keeps capping the line). */
  const coCapOf = (S, h) => ((h.type || 'house') === 'business' ? capOf(S, h) : Infinity);
  const capOf = (S, h) =>
    (h.type || 'house') === 'business'
      ? isFinite(+S.g.capBiz)
        ? +S.g.capBiz
        : GDEF.capBiz
      : S.g.cap; /* a credit line against a business is not backed by real estate: separate, lower cap */
  /* The home's own monthly cash flow (income minus costs, loan payment and mortgage insurance, before any extra payment) is saved toward the next down payment while it waits. Only a positive cash flow adds money. */
  const cfSaved = (S, h) => Math.max(0, noiOf(S, h) - payment(h) - mipMonthly(h));

  const refiRateOf = (S, h) =>
    h.refiRate == null || h.refiRate === '' || !isFinite(+h.refiRate)
      ? isFinite(+S.g.refiRate)
        ? +S.g.refiRate
        : GDEF.refiRate
      : +h.refiRate;
  const refiTermOf = (S, h) =>
    h.refiTerm == null || h.refiTerm === '' || !isFinite(+h.refiTerm) || +h.refiTerm < 1
      ? isFinite(+S.g.refiTerm)
        ? +S.g.refiTerm
        : GDEF.refiTerm
      : +h.refiTerm;
  /* months from the purchase until the loan is due: an interest-only loan is due at the end of its term; any loan can also carry a balloon (mat > 0). 0 = fully amortizing. */
  const matOf = (h) => (+h.mat > 0 ? +h.mat : h.io ? h.term : 0);
  /* The balance and scheduled payment k months after the asset's start (today for an owned asset, the purchase for a planned one). When the loan comes due with a balance left,
     that balance is refinanced into an amortizing loan at the refinance rate and term, so the debt, payment and DSCR stay right after maturity. */
  function loanPath(S, h, X) {
    const B0 = balToday(h),
      i = mi(h),
      P = payment(h),
      m0 = matOf(h),
      m = m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : Infinity;
    const o = { B0, i, P, X, m, Bm: B0, ir: i, Pr: 0, refi: null };
    if (isFinite(m)) {
      o.Bm = balK(B0, i, P + X, m);
      o.ir = refiRateOf(S, h) / 1200;
      o.Pr = amort(o.Bm, o.ir, refiTermOf(S, h));
      if (o.Bm > 0.005)
        o.refi = {
          month: m,
          balance: o.Bm,
          rate: refiRateOf(S, h),
          termMonths: refiTermOf(S, h),
          payment: o.Pr,
        };
    }
    o.bal = (k) => (k < m ? balK(B0, i, P + X, k) : balK(o.Bm, o.ir, o.Pr + X, k - m));
    o.rate = (k) => (k < m ? i : o.ir);
    o.pay = (k) => (k < m ? P : o.Pr);
    return o;
  }
  function payoffN(h, X, S) {
    const B0 = balToday(h),
      i = mi(h),
      A = payment(h) + X;
    if (B0 <= 0.005) return 0;
    const pth = loanPath(S || { g: GDEF }, h, X || 0),
      m = pth.m;
    const n1 =
      A <= i * B0 + 1e-9
        ? Infinity
        : Math.ceil((i ? -Math.log(1 - (i * B0) / A) / Math.log(1 + i) : B0 / A) - 1e-7);
    if (n1 <= m) return n1;
    if (pth.Bm <= 0.005) return m;
    const A2 = pth.Pr + X,
      i2 = pth.ir;
    if (A2 <= i2 * pth.Bm + 1e-9) return Infinity;
    return m + Math.ceil((i2 ? -Math.log(1 - (i2 * pth.Bm) / A2) / Math.log(1 + i2) : pth.Bm / A2) - 1e-7);
  }
  /* growth of rent and costs k months from today (rent and costs grow with the value) */
  const gfAt = (S, h, k) => (h.price > 0 ? valK(S, h, k) / valK(S, h, 0) : 1);
  /* cash flow this asset can save in month k (grows with the asset's income; only a positive amount is saved) */
  const mipAt = (h, B) =>
    (h.mipAnn || 0) > 0 ? ((B / (1 + (h.mipUp || 0) / 100)) * h.mipAnn) / 100 / 12 : 0;
  const cfAt = (S, h, pth, k) => {
    const B = pth.bal(k);
    return Math.max(
      0,
      noiOf(S, h) * gfAt(S, h, k) - (B > 0.005 ? pth.pay(k) : 0) - (B > 0.005 ? mipAt(h, B) : 0),
    );
  };
  /* total cash flow saved in the first k months (a down payment only needs the need, so view() caps it) */
  const savedBy = (S, h, X, k) => {
    const pth = loanPath(S, h, X);
    let c = 0;
    for (let j = 0; j < k; j++) c += cfAt(S, h, pth, j);
    return c;
  };
  /* months (from the asset's own start) until the cash for its target is there: borrowing room (cap * value * (1 - appraisal cut) - balance - other liens)
     plus the cash flow this asset has saved up (it grows with the asset's income) reaches the cash needed. o.noCash leaves the saved cash flow out. */
  function locMonths(S, h, X, o) {
    if (!H(S, h.target)) return Infinity;
    const D = need(S, h),
      g = S.g,
      pth = loanPath(S, h, X),
      noCash = !!(o && o.noCash),
      cap = capOf(S, h);
    let cum = 0;
    for (let k = 0; k <= 600; k++) {
      const head =
        (cap / 100) * (1 - g.haircut / 100) * valAt(S, h, k) -
        pth.bal(k) -
        (h.liens ||
          0); /* the lender counts only (1 - cut) of the appraised value, then caps total debt at cap% of that */
      if (Math.max(0, head) + cum >= D) return k;
      if (!noCash) cum += cfAt(S, h, pth, k);
    }
    return Infinity;
  }
  function extraFor(S, h, m) {
    if (locMonths(S, h, 0) <= m) return 0;
    let lo = 0,
      hi = balToday(h) + 1;
    if (locMonths(S, h, hi) > m) return null;
    for (let j = 0; j < 50; j++) {
      const mid = (lo + hi) / 2;
      locMonths(S, h, mid) <= m ? (hi = mid) : (lo = mid);
    }
    return hi;
  }
  function view(S, h) {
    const g = S.g,
      L = loan(h),
      P = payment(h),
      B0 = balToday(h),
      type = h.type || 'house';
    let X = h.extra,
      infeasible = false;
    if (h.driver === 'months' && H(S, h.target)) {
      const x = extraFor(S, h, h.wait);
      if (x == null) infeasible = true;
      else X = x;
    }
    let egi, escrow;
    const noi = noiOf(S, h),
      reimb = reimbOf(h);
    if (type === 'business') {
      egi = h.rent;
      escrow = 0;
    } else {
      egi = (rentIn(h) + reimb) * (1 - g.vac / 100);
      escrow = h.tax + h.ins + h.hoa;
    }
    const pth = loanPath(S, h, X),
      lm = locMonths(S, h, X),
      A = P + X,
      Dn = need(S, h),
      cashDP = H(S, h.target) && isFinite(lm) ? Math.min(Dn, savedBy(S, h, X, lm)) : 0,
      draw = Dn - cashDP;
    const cltvAtLoc =
      H(S, h.target) && isFinite(lm) ? ((pth.bal(lm) + (h.liens || 0) + draw) / valAt(S, h, lm)) * 100 : null;
    const down = downAmt(h),
      closingCost = (h.price * clPct(S, h)) / 100,
      mip = mipMonthly(h),
      cap = capOf(S, h);
    return {
      cltvAtLoc,
      L,
      B0,
      P,
      mip,
      X,
      infeasible,
      egi,
      noi,
      reimb,
      cap,
      refi: pth.refi,
      cf: noi - P - mip,
      escrow,
      pitia: P + escrow + mip,
      path: pth,
      payment: P + X + escrow + mip,
      D: Dn,
      cashDP,
      draw,
      cfSaved: cfSaved(S, h),
      down,
      closingCost,
      invested: down + closingCost,
      payoff: payoffN(h, X, S),
      locM: lm,
      head0: Math.max(0, (cap / 100) * (1 - g.haircut / 100) * valAt(S, h, 0) - B0 - (h.liens || 0)),
      debtNow: B0 + (h.liens || 0),
      valueNow: valAt(S, h, 0),
      valueGain: +h.arv > 0 ? h.arv - h.price - (h.capex || 0) : 0,
      capRate: h.price > 0 ? ((noi * 12) / h.price) * 100 : NaN,
      capNow: valAt(S, h, 0) > 0 ? ((noi * 12) / valAt(S, h, 0)) * 100 : NaN,
      mgmtAmt: mgmtAmt(S, h),
      multiple: noi > 0 ? h.price / (noi * 12) : NaN,
      growth: gr(S, h),
    };
  }

  /* ---------- personal finances: your jobs, savings and expenses ---------- */
  const samplePersonal = () => ({
    cash: 45000,
    cashApy: 3,
    living: 3600,
    inflation: 3,
    emergencyMonths: 0 /* HC1: no required cash cushion; this is the user's OWN optional reserve (months of costs to keep), 0 = none */,
    rsvV: 2 /* marks a profile that has seen the cushion changes: HC1 moved the old default of 6 months to 0; BUY1 moves a stored 0 to the 4-month cushion once (samples and test fixtures start at 2 and keep what they say) */,
    portfolioTaxPct: null,
    salesTaxPct: null,
    statePct: 0,
    landPct: 20,
    bizIntPct: 70,
    housing: 1400,
    operating: 1,
    gmMonthly: 8000,
    gmAuto: false /* MF2: true = a business with no typed manager percent pays the size-based percent of its revenue (managerFeeSizePct) instead of the flat gmMonthly */,
    bizHours: 20,
    jobs: [
      {
        id: 'job1',
        name: 'Day job (salary)',
        kind: 'salary',
        gross: 96000,
        raise: 3,
        tax: 24,
        hours: 40,
        start: 0,
        end: null,
      },
    ],
    planned: [],
    capital: [],
  });
  /* Rough U.S. single-filer estimate, tax year 2026 (IRS Rev. Proc. 2025-32: standard deduction $16,100, brackets below; IRS Pub. 15: Social Security 6.2% up to $184,500, Medicare 1.45%). No state tax, no 0.9% additional Medicare tax. It is only a starting point; the person can type their own rate. */
  const TAXY = {
    std: 16100,
    br: [
      [12400, 0.1],
      [50400, 0.12],
      [105700, 0.22],
      [201775, 0.24],
      [256225, 0.32],
      [640600, 0.35],
      [Infinity, 0.37],
    ],
    ltcg0: 49450,
    ltcg15: 545500,
    niitMagi: 200000,
    niit: 0.038,
    rec1250: 0.25,
  };
  /* federal income tax on taxable income between lo and hi (single filer, 2026 brackets); cap limits the rate (the 25% ceiling on unrecaptured section 1250 gain) */
  function bracketTax(lo, hi, cap) {
    let t = 0,
      a = 0;
    for (const [b, r] of TAXY.br) {
      const x = Math.min(hi, b) - Math.max(lo, a);
      if (x > 0) t += x * Math.min(r, cap === undefined ? 1 : cap);
      a = b;
    }
    return t;
  }
  /* long-term capital gain tax on the slice of taxable income from lo to hi: 0% up to $49,450, 15% up to $545,500, 20% above (single, 2026, Rev. Proc. 2025-32) */
  function ltcgTax(lo, hi) {
    const z = Math.max(0, Math.min(hi, TAXY.ltcg0) - lo),
      f = Math.max(0, Math.min(hi, TAXY.ltcg15) - Math.max(lo, TAXY.ltcg0)),
      t = Math.max(0, hi - Math.max(lo, TAXY.ltcg15));
    return f * 0.15 + t * 0.2 + z * 0;
  }
  function estTaxPct(gross) {
    if (!(gross > 0)) return 0;
    const taxable = Math.max(0, gross - TAXY.std),
      fed = bracketTax(0, taxable);
    const fica = Math.min(gross, 184500) * 0.062 + gross * 0.0145;
    return Math.round(((fed + fica) / gross) * 1000) / 10;
  }
  const num0 = (v, d) => (isFinite(+v) && v !== '' && v !== null ? +v : d);
  /* BUY1: the cash cushion (months of outflow) a purchase must leave: this asset's own typed number (h.cushion), else the Finances cushion */
  const cushionMonthsOf = (pp, h) => (h && h.cushion !== null && h.cushion !== undefined && isFinite(+h.cushion) ? Math.max(0, +h.cushion) : (pp && +pp.emergencyMonths) || 0);
  function normalizePersonal(p) {
    const d = samplePersonal(),
      legacyRsv = !!p && typeof p === 'object' && !p.rsvV; /* HC1: a stored profile from before the cushion change */
    p = Object.assign({}, d, p || {});
    if (legacyRsv) {
      if (+p.emergencyMonths === 6) p.emergencyMonths = 0; /* the old default is no longer required; any other value was typed by the user and is kept */
      p.rsvV = 1;
    }
    if (+p.rsvV === 1) {
      if (+p.emergencyMonths === 0) p.emergencyMonths = 4; /* BUY1: the user wants a 4-month cash cushion after buying; a typed value (anything but 0) is kept, and it stays editable in Finances and per asset */
      p.rsvV = 2;
    }
    [
      'cash',
      'cashApy',
      'living',
      'inflation',
      'emergencyMonths',
      'statePct',
      'landPct',
      'bizIntPct',
      'housing',
      'operating',
      'gmMonthly',
      'bizHours',
    ].forEach((k) => {
      p[k] = Math.max(0, num0(p[k], d[k]));
    });
    p.gmAuto = p.gmAuto === true;
    ['portfolioTaxPct', 'salesTaxPct'].forEach((k) => {
      p[k] =
        p[k] === null || p[k] === '' || p[k] === undefined || !isFinite(+p[k])
          ? null
          : Math.min(70, Math.max(0, +p[k]));
    }); /* null = worked out from your income and the tax rules */
    p.statePct = Math.min(20, p.statePct);
    p.landPct = Math.min(100, p.landPct);
    p.bizIntPct = Math.min(100, p.bizIntPct);
    p.operating = Math.round(p.operating);
    p.bizHours = Math.min(168, p.bizHours);
    p.cashApy = Math.min(30, p.cashApy);
    let n = 0;
    const id = (x, pre) => (typeof x === 'string' && x ? x : pre + Date.now().toString(36) + n++);
    p.jobs = (Array.isArray(p.jobs) ? p.jobs : [])
      .filter((j) => j && typeof j === 'object')
      .map((j) => {
        const kind = j.kind === 'hourly' ? 'hourly' : 'salary',
          hours = Math.min(168, Math.max(0, num0(j.hours, 40))),
          wage = Math.max(0, num0(j.wage, 0)),
          tips = Math.max(0, num0(j.tips, 0)),
          weeks = Math.min(52, Math.max(0, num0(j.weeks, 50)));
        return {
          id: id(j.id, 'job'),
          name: typeof j.name === 'string' ? j.name : 'Job',
          kind,
          wage,
          tips,
          weeks,
          gross:
            kind === 'hourly' ? Math.round((wage + tips) * hours * weeks) : Math.max(0, num0(j.gross, 0)),
          raise: Math.min(50, Math.max(-50, num0(j.raise, 0))),
          tax:
            j.tax === null || j.tax === '' || j.tax === undefined || !isFinite(+j.tax)
              ? null
              : Math.min(70, Math.max(0, +j.tax)),
          hours,
          start: Math.max(0, Math.round(num0(j.start, 0))),
          end:
            j.end === null || j.end === '' || j.end === undefined || !isFinite(+j.end)
              ? null
              : Math.max(0, Math.round(+j.end)),
        };
      });
    ['planned', 'capital'].forEach((k) => {
      p[k] = (Array.isArray(p[k]) ? p[k] : [])
        .filter((x) => x && typeof x === 'object')
        .map((x) => ({
          id: id(x.id, k === 'planned' ? 'pl' : 'cap'),
          name: typeof x.name === 'string' ? x.name : '',
          amount: Math.max(0, num0(x.amount, 0)),
          month: Math.max(0, Math.round(num0(x.month, 0))),
        }));
    });
    return p;
  }
  const jobMonthly = (j, t) =>
    t < (j.start || 0) || (j.end !== null && j.end !== undefined && t >= j.end)
      ? 0
      : (j.gross / 12) * Math.pow(1 + (j.raise || 0) / 100, Math.floor(Math.max(0, t - (j.start || 0)) / 12));
  const jobsGross = (S, t) => (S.p ? S.p.jobs.reduce((a, j) => a + jobMonthly(j, t), 0) : 0);
  const taxPctFor = (j) => (j.tax === null || j.tax === undefined ? estTaxPct(j.gross) : j.tax);
  const jobsNet = (S, t) =>
    S.p ? S.p.jobs.reduce((a, j) => a + jobMonthly(j, t) * (1 - taxPctFor(j) / 100), 0) : 0;

  const taxP = (S) => S.p || samplePersonal();
  /* your own rent or mortgage payment counts as a debt for lenders; it rises with the cost-increase rate like rent does */
  const housingAt = (S, t) =>
    S.p ? (S.p.housing || 0) * Math.pow(1 + (S.p.inflation || 0) / 100, t / 12) : 0;
  /* Depreciation taken after a months of ownership (a counts the months already owned). Homes and commercial buildings: straight line over 27.5 / 39 years on the building share of price + closing costs + improvements, first month half (mid-month convention); land is not depreciated (IRS Pub. 946, 551, 527).
     Businesses: the price is split into goodwill and other intangibles amortized over 15 years (section 197) and equipment over 7 years (IRS Pub. 535, 946, Form 8594). No bonus depreciation is assumed. */
  function depCum(S, h, a) {
    if (!(a > 0)) return 0;
    const p = taxP(S),
      closing = (h.price * clPct(S, h)) / 100;
    if ((h.type || 'house') === 'business') {
      const tot = h.price + closing,
        intang = (tot * p.bizIntPct) / 100,
        eq = tot - intang + (h.capex || 0);
      return Math.min(intang, (intang / 180) * a) + Math.min(eq, (eq / 84) * Math.max(0, a - 0.5));
    }
    const base = (h.price + closing + (h.capex || 0)) * (1 - p.landPct / 100),
      n = (h.type || 'house') === 'house' ? 330 : 468;
    return Math.min(base, (base / n) * Math.max(0, a - 0.5));
  }
  const costBasis = (S, h) => h.price + (h.price * clPct(S, h)) / 100 + (h.capex || 0);
  /* Monthly income tax on portfolio profit: re / biz = this month's taxable profit (operating income - loan interest - depreciation) of real estate / businesses. Auto: the extra federal tax your wages + this profit owe over your wages alone (2026 brackets),
     3.8% net investment income tax on rental profit above $200,000 of total income, plus your state rate. A loss pays no tax (passive-loss carry-forward is not used). Override: your own flat rate on the profit. */
  function portTaxAt(S, t, re, biz) {
    const p = taxP(S),
      R = re + biz;
    if (!(R > 0)) return 0;
    if (p.portfolioTaxPct !== null && p.portfolioTaxPct !== undefined) return (R * p.portfolioTaxPct) / 100;
    const W = jobsGross(S, t) * 12,
      wt = Math.max(0, W - TAXY.std),
      fed = bracketTax(wt, Math.max(0, W + R * 12 - TAXY.std)),
      niit = TAXY.niit * Math.min(Math.max(0, re * 12), Math.max(0, W + R * 12 - TAXY.niitMagi));
    return (fed + niit) / 12 + (R * (p.statePct || 0)) / 100;
  }
  /* Tax on selling one asset (pl.exits[id]): gain = sale price less selling costs less (price + closing + improvements - depreciation taken). Held under a year: ordinary rates. Otherwise the depreciation part of a building's gain is unrecaptured section 1250 gain (rate up to 25%),
     the rest is long-term gain at 0/15/20% stacked on your other income, plus 3.8% NIIT on rental-property gains above $200,000 total income. A business's depreciation and amortization is ordinary income (section 1245). Override: your flat rate on the gain. */
  function saleTax(S, pl, h) {
    if (pl.raw) {
      const o = saleTax(S, pl.raw, h);
      return (
        o &&
        scaleKeys(
          o,
          ['gain', 'dep', 'tax', 'ltcg', 'rec1250', 'ordinary', 'niit', 'state'],
          dfac(S, pl.raw.exits[h.id].month),
        )
      );
    } /* a plan in today's dollars: work it out in future dollars, show it in today's */
    const ex = pl.exits[h.id];
    if (!ex) return null;
    const p = taxP(S),
      t = Math.min(pl.T, ex.month),
      s = pl.series,
      biz = (h.type || 'house') === 'business';
    const gain = ex.net - (ex.cost - ex.dep),
      out = {
        gain,
        dep: ex.dep,
        tax: 0,
        ltcg: 0,
        rec1250: 0,
        ordinary: 0,
        niit: 0,
        state: 0,
        short: ex.age < 12,
        rate: 0,
      };
    if (!(gain > 0)) return out;
    if (p.salesTaxPct !== null && p.salesTaxPct !== undefined) {
      out.tax = (gain * p.salesTaxPct) / 100;
      out.rate = p.salesTaxPct;
      return out;
    }
    const W = jobsGross(S, t) * 12,
      R = Math.max(0, (s.txRE[t] + s.txBiz[t]) * 12),
      base = Math.max(0, W + R - TAXY.std),
      rec = Math.min(gain, ex.dep);
    let ord = 0,
      u = 0,
      lt = 0;
    if (out.short) ord = gain;
    else if (biz) {
      ord = rec;
      lt = gain - rec;
    } else {
      u = rec;
      lt = gain - rec;
    }
    let tx = bracketTax(base, base + ord);
    out.ordinary = tx;
    const u1 = bracketTax(base + ord, base + ord + u, TAXY.rec1250);
    out.rec1250 = u1;
    tx += u1;
    out.ltcg = ltcgTax(base + ord + u, base + ord + u + lt);
    tx += out.ltcg;
    if (!biz) {
      const nii = gain + Math.max(0, s.txRE[t] * 12);
      out.niit = TAXY.niit * Math.min(nii, Math.max(0, W + R + gain - TAXY.niitMagi));
      tx += out.niit;
    }
    out.state = (gain * (p.statePct || 0)) / 100;
    tx += out.state;
    out.tax = tx;
    out.rate = (tx / gain) * 100;
    return out;
  }

  /* FHA annual mortgage insurance is charged on the outstanding balance (HUD Handbook 4000.1: annual MIP on the average outstanding balance), so the monthly amount falls as the loan is paid down. The first-month figure (view().mip) is on the starting loan. */
  const mipNow = (h, a) =>
    (h.mipAnn || 0) > 0 ? ((a.B / (1 + (h.mipUp || 0) / 100)) * h.mipAnn) / 100 / 12 : 0;
  /* The whole-portfolio plan: purchase months, sales, cash, month-by-month series, plan-level KPIs.
     THE TRUST MODEL. Every asset sits in one trust and the trust borrows against all of it. Walking the list in order, a planned asset is bought the first month the POOL of
     everything before it (assets owned today plus the planned assets above it that are already bought) can pay its cash need (down payment + closing + improvements):
       pool room   = sum over pool assets of max(0, cap% x (1 - appraisal cut) x value - loan balance - liens), minus what the trust has drawn on its line so far
       cash        = cash the trust is holding: the pool's cash flow reinvested (after the line is paid off) and sale proceeds
       bought when   max(0, room) + cash >= need   (and not before the asset's own "not before" month, buyIn)
     The purchase uses held cash first and draws the rest on the line (the draw is charged to the new asset, at the Settings line rate). Each month the pool's total cash flow (income minus costs,
     loan payments, insurance and line interest; only a positive total) is swept first into paying the line down, which raises the room, then into cash. Extra payments (owner money) only speed up loan principal.
     The first asset of the whole list, with nothing before it, is bought on its own month with outside cash. An asset the trust can never fund (within 50 years) is skipped and shows as not funded. */
  function plan(S) {
    const hs = S.houses,
      g = S.g,
      V = {};
    hs.forEach((h) => (V[h.id] = view(S, h)));
    const planM = Math.round(Math.max(1, g.planYears || 20) * 12),
      hz = isFinite(+g.horizon) ? +g.horizon : GDEF.horizon,
      TS = Math.max(600, Math.min(2400, Math.round(hz)));
    /* VH2: the ONE input for vehicles: S.veh (a clean vehicle list, set by the app only while the Vehicles switch is on). VS = their month-by-month net worth, loan payments and monthly cost; null = no vehicle, and then nothing below changes. A vehicle is never an asset of the plan: it has no purchase month and never touches the buy order or the rent. */
    const VS = S.veh && S.veh.length ? vehSeries(S.veh, TS + 1) : null,
      vcost = (t) => (VS ? VS.cost[Math.min(t, TS + 1)] : 0);
    const RX = realLoad(S, (id) => P0[id]); /* SEP1: the owned assets' loans and rent, for the lender checks only (null on any list that is not a planned-only copy with owned assets) */
    const queue0 = hs.filter((h) => h.status !== 'owned'),
      skipped = {},
      hel = isFinite(+g.hrate) ? +g.hrate : GDEF.hrate;
    let P0,
      sellAt,
      mergeAt,
      dr,
      cur,
      exits,
      fund,
      readyAt,
      cashA,
      outsideA,
      reinv,
      bought,
      blocked,
      gateHeld,
      gateWaived,
      BAL,
      PAY,
      RAT,
      LS,
      AUTO,
      JOBX,
      CALLS,
      FUT = null,
      JS,
      JN,
      JU,
      JLN,
      JC,
      JLO,
      JSH,
      JAV,
      JNA,
      JAL,
      JCF,
      JCR,
      LQ,
      SALET,
      COUT,
      VAL,
      VADONE,
      best;
    const exitTimes = (h) => {
      const p = P0[h.id];
      sellAt[h.id] = Infinity;
      mergeAt[h.id] = Infinity;
      if (!isFinite(p)) return;
      const m = Math.max(Math.round(h.exitMonth || 0), p + 1);
      if (h.exit === 'sell') sellAt[h.id] = m;
      else if (h.exit === 'merge') mergeAt[h.id] = m;
    };
    /* state of an asset at month t, ignoring whether it has been sold (hl = its line draw this month) */
    function st(h, t, hl) {
      const p = P0[h.id];
      if (!isFinite(p) || t < p) return null;
      const v = V[h.id],
        age = t - p,
        B = BAL[h.id][t] || 0,
        live =
          B >
          0.005; /* the balance is simulated month by month (scheduled payments, your extra, the profit and job money that go to the loan) */
      const cmV = VADONE[h.id] === undefined ? undefined : VADONE[h.id] - p; /* VA1: a planned asset's work is done the month the plan says (Infinity until it is paid for) */
      const improved = (+h.arv > 0 || h.liftIncome) && age >= (cmV === undefined ? Math.max(0, h.capexMonths || 0) : cmV),
        merged = t >= mergeAt[h.id];
      const fv = merged ? 1 + (h.exitLift || 0) / 100 : 1;
      const fi = (improved ? 1 + (h.liftIncome || 0) / 100 : 1) * (merged ? 1 + (h.exitLift || 0) / 100 : 1);
      const val = valAt(S, h, age, cmV) * fv,
        heloc = hl === undefined ? (dr[h.id] ? dr[h.id][Math.min(t, TS)] : 0) : hl;
      return {
        v,
        age,
        live,
        B,
        val,
        valC: valCltv(S, h, age, cmV) * fv,
        heloc,
        depAge: age0(h) + age,
        gfi: (h.price > 0 ? valK(S, h, age) / valK(S, h, 0) : 1) * fi,
      }; /* income and costs grow from TODAY's entered rent: growth since the purchase (paid months) is already in today's rent */
    }
    const held = (h, t) => t < sellAt[h.id];
    /* FIN-NOW1 (Austin, Dec 16: "skip for first loan"): the Debt vs value cap (Settings > Max loan vs value, g.cap) is not applied to a home's own FIRST loan when its loan program lends more than the cap (FHA / 203(k) 3.5% down, VA 0% down). Returns the part of that first loan above cap x value, which the cap test leaves out. Everything else still counts in full: other liens, credit-line draws, a refinance when the loan comes due and an applied cash-out refinance. Homes only (not businesses); a custom loan with no program gets no allowance. */
    const firstLoanOver = (h, a) => {
      if ((h.type || 'house') !== 'house' || !(a.B > 0.005)) return 0;
      const pre = loanById(h.loanId),
        L = LS[h.id];
      if (!pre || !(pre.dp < 100) || !(100 - pre.dp > g.cap) || !L) return 0;
      if (a.age >= (L.m0 === undefined ? Infinity : L.m0) || (L.coAge !== undefined && a.age >= L.coAge)) return 0;
      /* E-RV7-3: bounded by the program's own maximum loan (100% - its minimum down payment, plus the program's upfront mortgage insurance that is financed: FHA 3.5% down = 96.5% x 1.0175 of value) and by the loan actually taken; a lower down payment typed on the asset (FHA at 0%) is never exempt beyond the program maximum */
      /* E-RV7-9: on the amount the program lends on for THIS purchase (price, or for a 203(k) price + the financed rehab, at most 110% of the after-repair value), not the value; the financed upfront fee is the program's, or the asset's own up to the program's maximum (VA subsequent use 3.3%) */
      const lendOn = pre.finRehab && h.finCapex && +h.arv > 0 ? Math.min(baseAmt(h), 1.1 * h.arv) : baseAmt(h),
        fee = Math.min(Math.max(pre.upfrontMip || 0, +h.mipUp || 0), pre.feeMax || pre.upfrontMip || 0),
        maxL = ((100 - pre.dp) / 100) * (1 + fee / 100) * lendOn;
      return Math.max(0, Math.min(a.B, maxL) - (g.cap / 100) * a.valC);
    };
    /* what the pool of held assets looks like at month t (draws are the trust's line balances, charged to the assets they bought) */
    function snapOf(t) {
      const out = [];
      for (const h of bought) {
        if (!held(h, t)) continue;
        const a = st(h, t, cur[h.id]);
        if (!a) continue;
        const v = a.v,
          hi = (cur[h.id] * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0;
        const intr = (a.live ? a.B * RAT[h.id][t] : 0) + hi,
          dep = depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge),
          biz = (h.type || 'house') === 'business';
        out.push({
          h,
          a,
          tx: v.noi * a.gfi - intr - dep,
          biz,
          live: t < mergeAt[h.id],
          inc: v.noi * a.gfi,
          sched,
          hi,
          draw: cur[h.id],
          room: Math.max(0, (capOf(S, h) / 100) * (1 - g.haircut / 100) * a.val - a.B - (h.liens || 0)),
        });
      }
      return out;
    }
    /* pooled numbers for a snapshot at month t: room, line drawn, cash flow (income minus costs, loan payments and line interest), and the part of it the trust can reinvest: the trust pays the managers of businesses you do not run and the income tax on the portfolio's profit first (only when there is a personal profile) */
    const pp = S.p || null;
    const sumSnap = (sn, t) => {
      let room = 0,
        draw = 0,
        cf = 0,
        re = 0,
        bz = 0,
        nb = 0;
      const liveBiz = [];
      sn.forEach((x) => {
        room += x.room;
        draw += x.draw;
        cf += x.inc - x.sched - x.hi;
        if (x.biz) {
          bz += x.tx;
          if (x.live) {
            nb++;
            liveBiz.push(x.h);
          }
        } else re += x.tx;
      });
      const tax = pp ? portTaxAt(S, t, re, bz) : 0,
        gm = pp
          ? bizManagerPay(pp, liveBiz, Math.pow(1 + (pp.inflation || 0) / 100, t / 12))
          : 0;
      return {
        n: sn.length,
        room,
        draw,
        head: room - draw,
        cf,
        tax,
        gm,
        re,
        bz,
        sweep: Math.max(0, cf - tax - gm),
      };
    };
    /* equal (or weighted) split of x over loans, each limited to what is still owed; what no loan can take comes back */
    function spread(x, items) {
      const got = {};
      let rem = x,
        act = items.filter((i) => i.cap > 0.005 && i.w > 0);
      for (let g2 = 0; g2 < 8 && rem > 0.005 && act.length; g2++) {
        const W = act.reduce((a2, i) => a2 + i.w, 0),
          nxt = [];
        let used = 0;
        act.forEach((i) => {
          const give = Math.min(i.cap - (got[i.id] || 0), (rem * i.w) / W);
          got[i.id] = (got[i.id] || 0) + give;
          used += give;
          if (i.cap - got[i.id] > 0.005) nxt.push(i);
        });
        rem -= used;
        act = nxt;
      }
      return { got, left: Math.max(0, rem) };
    }
    /* the loan of asset h at month t starts from balance B (and refinances when it comes due) */
    function setMonth(h, t, B) {
      const id = h.id,
        L = LS[id],
        age = t - P0[id];
      if (L.m === age && !L.refi && B > 0.005) {
        L.refi = true;
        L.ir = refiRateOf(S, h) / 1200;
        L.Pr = amort(B, L.ir, refiTermOf(S, h));
      }
      /* B1: an APPLIED cash-out refinance (h.cashOut = { after, ltv, rate, term, costPct }; after = months since the asset's start) replaces this loan in month `after`: new loan = ltv % of the value then, the old balance is paid off, the costs are paid, and what is left goes to the trust's cash (COUT, added in step 1). No cashOut = this branch never runs. */
      const co = h.cashOut;
      if (co && age === Math.round(co.after) && age >= 1 && B > 0.005 && !L.co && !(+co.ltv > coCapOf(S, h) + 1e-9)) {
        /* INT3 (E-INT3-5): a business record above Settings > Max loan vs value (business) is skipped, like one that brings no cash; the Refinances page says so */
        const nl = (co.ltv / 100) * valAt(S, h, age, VADONE[id] === undefined ? undefined : VADONE[id] - P0[id]) /* VA1: the same value the plan shows (the lift once the work is done) */,
          cash = nl - B - (co.costPct / 100) * nl;
        if (nl > B && cash > 0) {
          L.co = true;
          L.P = amort(nl, co.rate / 1200, Math.max(1, Math.round(co.term)));
          L.i = co.rate / 1200;
          L.m = Infinity;
          L.refi = false;
          COUT[id] = { t, cash };
          L.coAge = age; /* FIN-NOW1: from here the asset's loan is a cash-out loan, no longer its first loan */
          B = nl;
        }
      }
      BAL[id][t] = B;
      PAY[id][t] = B > 0.005 ? (L.refi ? L.Pr : L.P) : 0;
      RAT[id][t] = L.refi ? L.ir : L.i;
    }
    const startLoan = (h, t) => {
      const B0 = balToday(h),
        m0 = matOf(h);
      LS[h.id] = {
        P: payment(h),
        i: mi(h),
        m: m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : Infinity,
        m0: m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : Infinity /* FIN-NOW1: the month (since the start) the first loan comes due and is refinanced */,
        refi: false,
        ir: 0,
        Pr: 0,
      };
      BAL[h.id] = new Array(TS + 2).fill(0);
      PAY[h.id] = new Array(TS + 2).fill(0);
      RAT[h.id] = new Array(TS + 2).fill(0);
      AUTO[h.id] = new Array(TS + 2).fill(0);
      JOBX[h.id] = new Array(TS + 2).fill(0);
      setMonth(h, t, B0);
    };
    /* balance after month t's scheduled payment and the owner's extra payment (before any automatic extra) */
    const nextBal = (h, t) => {
      const B = BAL[h.id][t];
      return B > 0.005 ? Math.max(0, B * (1 + RAT[h.id][t]) - PAY[h.id][t] - V[h.id].X) : 0;
    };
    function run() {
      P0 = {};
      sellAt = {};
      mergeAt = {};
      dr = {};
      cur = {};
      exits = {};
      fund = {};
      readyAt = {};
      bought = [];
      blocked = null;
      gateHeld = {};
      gateWaived = {};
      best = {};
      BAL = {};
      PAY = {};
      RAT = {};
      LS = {};
      COUT = {};
      VAL = [];
      VADONE = {};
      AUTO = {};
      JOBX = {};
      CALLS = new Array(TS + 1).fill(0);
      cashA = new Array(TS + 1).fill(0);
      outsideA = new Array(TS + 1).fill(0);
      reinv = new Array(TS + 1).fill(0);
      JS = new Array(TS + 1).fill(0);
      JN = new Array(TS + 1).fill(0);
      JU = new Array(TS + 1).fill(0);
      JLN = new Array(TS + 1).fill(0);
      JC = new Array(TS + 1).fill(0);
      JLO = new Array(TS + 1).fill(0);
      JSH = new Array(TS + 1).fill(0);
      JAV = new Array(TS + 1).fill(0);
      JNA = {};
      JAL = {};
      JCF = {};
      JCR = new Array(TS + 1).fill(0);
      LQ = new Array(TS + 1).fill(0);
      SALET = new Array(TS + 1).fill(0);
      hs.forEach((h) => {
        cur[h.id] = 0;
        P0[h.id] = h.status === 'owned' ? 0 : Infinity;
        exitTimes(h);
        if (h.status === 'owned') {
          bought.push(h);
          dr[h.id] = new Array(TS + 1).fill(0);
          startLoan(h, 0);
        }
      });
      const queue = queue0.filter((h) => !skipped[h.id]);
      let C = 0,
        out = 0,
        qi = 0,
        L = pp ? +pp.cash || 0 : 0,
        outPrev = 0;
      const autoPay = g.autoPay !== false,
        infl = pp ? (pp.inflation || 0) / 100 : 0,
        apy = pp ? (pp.cashApy || 0) / 1200 : 0;
      /* VA1: a planned asset's improvement budget (paid in cash) is paid AFTER the buy, in the equal amounts of vaSplit, at most one a month:
         as soon as affordable (h.vaStart null) = the first month the trust's cash, the room left on the credit line and your savings above the cushion cover the amount (rent and job pay
         fill them; option A, Austin Dec 23: the line may pay, and the app then shows a plain warning); a set start (h.vaStart = k months after the buy) = on that month and the next ones,
         the trust's cash first, then the line up to its room, and the rest out of your savings even below the cushion (short says by how much). Same order as a purchase (cash, line, savings).
         The work is done (the new appraisal and the rent increase start) at max(first amount paid + Months to finish, last amount paid + 1). */
      const openVA = (N, t) => {
        if (!vaLater(N)) return;
        const sp = vaSplit(N),
          k = vaStartOf(N);
        VAL.push({ h: N, id: N.id, budget: sp.budget, n: sp.n, amts: sp.amts, fixed: k !== null, start: t + (k || 0), buy: t, i: 0, paid: [], lastT: -1 });
        VADONE[N.id] = Infinity;
      };
      /* VA1 (E-VA1-2, L9.SB2): what a planned asset's work budget still has unpaid now (0 for owned / financed / no budget). A home sold before its work is paid never pays the rest. */
      const vaUnpaid = (id) => {
        const r = VAL.find((x) => x.id === id);
        return r ? Math.max(0, r.budget - r.paid.reduce((a, p) => a + p.amt, 0)) : 0;
      };
      let vaSav = 0; /* this month's as-soon-as-affordable amounts paid from savings: not a cost known in advance, so not in CALLS (the second pass would hold back cash for them) */
      const payVA = (t) => {
        let wait = false,
          drew = false,
          room = null; /* VA1 option A (Austin, Dec 23): the room left on the credit line also pays for the work; computed once per call, lowered by each draw */
        const o0 = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) + (g.otherDebt || 0) + vcost(t) : 0,
          roomNow = () => (room === null ? (room = bought.length ? Math.max(0, sumSnap(snapOf(t), t).head) : 0) : room);
        for (const r of VAL) {
          if (r.i >= r.n || t < r.start + (r.fixed ? r.i : 0) || r.lastT === t || !held(r.h, t)) continue;
          if (!r.fixed && wait) continue; /* one asset's amount waiting keeps the ones bought after it waiting too */
          const amt = r.amts[r.i],
            sav = pp ? Math.max(0, L - (out - outPrev) - cushionMonthsOf(pp, r.h) * o0) : Infinity,
            c = Math.min(Math.max(0, C), amt),
            d = Math.min(roomNow(), amt - c);
          if (!r.fixed && c + d + sav < amt - 1e-6) {
            wait = true;
            continue;
          }
          const rest = Math.max(0, amt - c - d);
          C -= c;
          if (d > 0) {
            drew = true;
            cur[r.id] = (cur[r.id] || 0) + d; /* the draw is charged to the asset the work is on, at the Settings line rate, like a purchase draw */
            room -= d;
          }
          out += rest;
          if (!r.fixed) vaSav += rest;
          r.paid.push({ t, amt, cash: c, line: d, savings: rest, short: pp && r.fixed ? Math.max(0, rest - sav) : 0 });
          r.i++;
          r.lastT = t;
          if (r.i >= r.n) VADONE[r.id] = Math.max(r.paid[0].t + Math.max(0, Math.round(+r.h.capexMonths || 0)), t + 1);
        }
        return room !== null && drew;
      };
      /* what next month's amounts still need beyond the trust's cash: the month's rent and job pay go there BEFORE paying the line down ('funded later from rent and job pay') */
      const vaGap = (t) => {
        let due = 0;
        for (const r of VAL) if (r.i < r.n && held(r.h, t) && t + 1 >= r.start + (r.fixed ? r.i : 0)) due += r.amts[r.i];
        return Math.max(0, due - Math.max(0, C));
      };
      for (let t = 0; t <= TS; t++) {
        if (t === 0)
          hs.forEach((h) => {
            if (h.status === 'owned' && !h.finCapex && h.capex > 0) out += h.capex;
          }); /* improvements on assets owned today are paid with outside money */
        for (const h of bought) if (COUT[h.id] && COUT[h.id].t === t && held(h, t)) C += COUT[h.id].cash; /* cash from an applied cash-out refinance goes to the trust's cash */
        /* 1) sales put net proceeds (after the sold asset's own line draw) in the trust's cash */
        for (const h of bought)
          if (sellAt[h.id] === t) {
            const a = st(h, t, cur[h.id]);
            if (!a) continue;
            const proceeds = a.val * (1 - (h.sellCost || 0) / 100) - a.B - (h.liens || 0);
            exits[h.id] = {
              month: t,
              proceeds,
              price: a.val,
              net: a.val * (1 - (h.sellCost || 0) / 100),
              age: a.depAge,
              dep: depCum(S, h, a.depAge),
              cost: costBasis(S, h),
            };
            const vaU = vaUnpaid(h.id); /* VA1 (E-VA1-2): work not paid for by the sale is neither in the cost basis nor in the cash put in */
            if (vaU > 0.005) {
              exits[h.id].cost -= vaU;
              exits[h.id].vaUnpaid = vaU;
            }
            let taxNow = 0;
            if (pp) {
              const m0 = sumSnap(snapOf(t), t);
              taxNow =
                (
                  saleTax(S, { exits, T: TS, series: { txRE: { [t]: m0.re }, txBiz: { [t]: m0.bz } } }, h) || {
                    tax: 0,
                  }
                ).tax || 0;
              SALET[t] += taxNow;
            } /* the tax on the sale is paid out of the sale proceeds (below); only what the proceeds cannot cover comes out of your savings */
            /* the proceeds (after the sold asset's own loan) go to the trust's cash; the sold asset's own line draw stays with the trust and moves to the oldest asset still held (with nothing left, cash pays it) */
            let x = proceeds;
            if (x < 0) {
              out += -x;
              x = 0;
            }
            const own = cur[h.id];
            cur[h.id] = 0;
            if (own > 0.005) {
              const o = bought.find((q) => q !== h && held(q, t));
              if (o) cur[o.id] += own;
              else {
                const p0 = Math.min(own, x);
                x -= p0;
                out += own - p0;
              }
            }
            if (taxNow > 0 && x > 0) {
              const fromSale = Math.min(taxNow, x);
              x -= fromSale;
              SALET[t] -= fromSale;
            }
            C += x;
          }
        vaSav = 0;
        payVA(t); /* VA1: work on assets bought before this month comes first */
        /* 2) the next planned asset in the list is bought when the pool can pay for it. Nothing is ever bought before an asset above it in the list: the queue is walked in list order and stops at the first one that is not ready. */
        let snap = snapOf(t);
        const out0 = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) + (g.otherDebt || 0) + vcost(t) : 0; /* BUY1: one month of your outflow: living costs, other debts, vehicles (the new asset yields no income in this test, your job continues) */
        let rsv0 = pp ? (pp.emergencyMonths || 0) * out0 : 0; /* the cash cushion stays in your savings */
        /* E-DATE1-10 ('Always buy on my date'): a planned asset whose date the user set (buyFix) is bought IN its month, wherever it is in the list and whether or not the money is there:
           the trust's cash first, then the line up to its room, and whatever is still missing comes out of your savings (they can go below the cushion or below zero; fund.short says how much). */
        for (let k = qi; k < queue.length; k++) {
          const N = queue[k];
          if (N.buyFix !== true || isFinite(P0[N.id]) || Math.max(0, Math.round(N.buyIn || 0)) > t) continue;
          const pool = bought.length > 0,
            needAmt = needClose(S, N) /* VA1: the work is paid after the buy */,
            sm = sumSnap(snap, t),
            room = Math.max(0, sm.head);
          rsv0 = pp ? cushionMonthsOf(pp, N) * out0 : 0;
          P0[N.id] = t;
          exitTimes(N);
          dr[N.id] = new Array(TS + 1).fill(0);
          startLoan(N, t);
          if (pool) {
            const C0 = C,
              useC = Math.min(C, needAmt),
              draw = Math.min(needAmt - useC, room),
              short = Math.max(0, needAmt - useC - draw);
            C -= useC;
            cur[N.id] = draw;
            out += short;
            fund[N.id] = { pool: true, n: sm.n, room, heldCash: C0, have: room + C0, cf: sm.sweep, gross: sm.cf, cash: useC, draw, need: needAmt, fixed: true, short };
          } else {
            const own = pp ? Math.max(0, L - rsv0) : needAmt;
            out += needAmt;
            fund[N.id] = { pool: false, n: 0, room: 0, cf: 0, cash: 0, draw: 0, need: needAmt, have: own, savings: pp ? Math.min(needAmt, Math.max(0, (+pp.cash || 0) - rsv0)) : needAmt, rsv: rsv0, fixed: true, short: Math.max(0, needAmt - own), cashAt: pp ? Math.max(0, L) : needAmt /* E-RV7-10: your cash on that date (savings + job money saved by then); the row never claims more */ };
          }
          bought.push(N);
          openVA(N, t);
          snap = snapOf(t);
        }
        while (qi < queue.length) {
          const N = queue[qi],
            pool = bought.length > 0;
          if (isFinite(P0[N.id])) {
            qi++; /* E-DATE1-10: bought on the user's date above */
            continue;
          }
          rsv0 = pp ? cushionMonthsOf(pp, N) * out0 : 0; /* BUY1: this asset's own cushion (months of outflow left after closing), else the Finances cushion */
          const
            bi = Math.max(0, Math.round(N.buyIn || 0)),
            base = downAmt(N) + (N.price * clPct(S, N)) / 100;
          const cap0 = N.finCapex || vaLater(N) ? 0 : Math.max(0, N.capex || 0) /* VA1: a planned asset's work is paid after the buy, not at closing */,
            needAmt = base + cap0,
            sm = sumSnap(snap, t),
            avail = Math.max(0, sm.head) + C;
          const own = pp ? Math.max(0, L - rsv0) : Infinity; /* BUY2: nothing is owned yet: the first purchase is paid from your savings above the cushion; L is the ONE savings series (today's cash plus the job money saved each month), the same one Finances and the Home breakdown show */
          if (pool && (!best[N.id] || avail > best[N.id].avail)) best[N.id] = { avail, month: t };
          if (!pool && pp && (!best[N.id] || own > best[N.id].avail)) best[N.id] = { avail: own, month: t };
          if (pool && readyAt[N.id] === undefined && avail >= needAmt - 1e-6) readyAt[N.id] = t;
          /* months between purchases (GAP2): an asset whose date the user did not set (buyIn 0) is not bought before the asset above it plus g.gap, UNLESS the plan already has the cushion: after buying, your cash (savings + the trust's cash) still covers g.gap months of the whole portfolio's carrying outflow (loan payments, line interest, property tax, insurance, HOA, upkeep and management, all before any rent). Several assets can then buy in the same month. A dated asset stays where it is. */
          const gp = Math.max(0, Math.min(36, Math.round(isFinite(+g.gap) ? +g.gap : GDEF.gap))),
            gateM = bi <= 0 && qi > 0 && isFinite(P0[queue[qi - 1].id]) ? P0[queue[qi - 1].id] + gp : 0;
          let gateOn = t < gateM;
          if (gateOn && t >= bi && pool && readyAt[N.id] !== undefined && avail >= needAmt - 1e-6) {
            const useC0 = Math.min(C, needAmt),
              vN = V[N.id];
            let outflow = ((needAmt - useC0) * hel) / 1200 + vN.P + vN.mip + Math.max(0, vN.egi - vN.noi);
            snap.forEach((x2) => {
              outflow += x2.sched + x2.hi + Math.max(0, x2.a.v.egi - x2.a.v.noi) * x2.a.gfi;
            });
            const reserve = (pp ? Math.max(0, L) : 0) + C - useC0,
              cush = pp ? cushionMonthsOf(pp, N) : gp; /* D4-2: the waiver uses the asset's OWN editable cushion (default 4 months), not the gap */
            /* D4-2: buying sooner than the gap must also keep the monthly cash flow at or above 0 and your savings not falling. Cash flow is on the same basis as the Planned page (BUY2): the whole portfolio's rent minus loans, line interest and costs, with this asset, plus the job money left after living costs and debts. Savings move by exactly that amount each month, so one number answers both. */
            const sm0 = sumSnap(snap, t),
              assetCf = sm0.cf + vN.noi - vN.P - vN.mip - ((needAmt - useC0) * hel) / 1200,
              jobCf = pp ? jobsNet(S, t) - (pp.living || 0) * Math.pow(1 + infl, t / 12) - (g.otherDebt || 0) - vcost(t) : 0,
              cfAfter = assetCf + jobCf,
              saveDelta = cfAfter,
              cu = { month: t, reserve, outflow, months: outflow > 0.005 ? reserve / outflow : Infinity, gap: gp, cushion: cush, cfAfter, saveDelta };
            if (reserve >= cush * outflow - 1e-6 && cfAfter >= -1e-6 && saveDelta >= -1e-6) {
              gateOn = false;
              gateWaived[N.id] = cu;
            } else if (!gateHeld[N.id]) gateHeld[N.id] = cu;
          }
          if (t < bi || gateOn || (pool && readyAt[N.id] === undefined)) break;
          if (pool && avail < needAmt - 1e-6) break;
          if (!pool && pp && own < needAmt - 1e-6) break;
          P0[N.id] = t;
          exitTimes(N);
          dr[N.id] = new Array(TS + 1).fill(0);
          startLoan(N, t);
          if (pool) {
            const C0 = C,
              useC = Math.min(C, needAmt);
            C -= useC;
            cur[N.id] = needAmt - useC;
            fund[N.id] = {
              pool: true,
              n: sm.n,
              room: Math.max(0, sm.head),
              heldCash: C0,
              have: avail,
              cf: sm.sweep,
              gross: sm.cf,
              cash: useC,
              draw: needAmt - useC,
              need: needAmt,
            };
          } else {
            const nd = base + cap0;
            out += nd;
fund[N.id] = {
              pool: false,
              n: 0,
              room: 0,
              cf: 0,
              cash: 0,
              draw: 0,
              need: nd,
              have: pp ? own : nd,
              savings: pp ? Math.min(nd, Math.max(0, (+pp.cash || 0) - rsv0)) : nd,
              rsv: rsv0,
            };
          }
          bought.push(N);
          openVA(N, t);
          qi++;
          snap = snapOf(t);
        }
        if (payVA(t)) snap = snapOf(t); /* VA1: the first amount of an asset bought this month, from what is left after closing; a line draw is in this month's interest and room, like a purchase draw */
        /* 3) record the state and sweep the month's pooled cash flow. Order of use: (a) pay the trust's line down (oldest draw first); (b) while a planned asset is still waiting, hold the rest as cash for it; (c) once nothing is left to buy, the rest goes to each
           asset's own loan as an automatic extra payment, in proportion to the cash flow each asset earned. Your job money left after living costs and your cash cushion follows the same order, but is split equally across the loans. */
        snap.forEach((x) => {
          dr[x.h.id][t] = cur[x.h.id];
        });
        cashA[t] = C;
        outsideA[t] = out;
        const sm1 = sumSnap(snap, t),
          cf = sm1.sweep,
          pending = qi < queue.length || VAL.some((r) => r.i < r.n && held(r.h, t)) /* VA1: work still to pay keeps the month's money as cash for it */,
          cap = {};
        let anyLoan = false;
        snap.forEach((x) => {
          const b = nextBal(x.h, t);
          if (b > 0.005) {
            cap[x.h.id] = b;
            anyLoan = true;
          }
        });
        const payLine = (amt) => {
          let y = amt;
          for (const h of bought) {
            if (y <= 0) break;
            if (!held(h, t) || !(cur[h.id] > 0)) continue;
            const pay = Math.min(cur[h.id], y);
            cur[h.id] -= pay;
            y -= pay;
          }
          return y;
        };
        const toVA = cf > 0 && VAL.length ? Math.min(cf, vaGap(t)) : 0; /* VA1 */
        C += toVA;
        let x = cf > 0 ? payLine(cf - toVA) : 0;
        if (cf > 0 && pending) {
          C += x;
          x = 0;
        } /* x = the part of the pooled cash flow left once the line is paid and nothing is waiting: it is yours unless it can go to a loan */
        let Xu = 0;
        snap.forEach((x2) => {
          if (x2.a.live) Xu += x2.a.v.X;
        });
        const liv = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) : 0,
          dbt = pp ? (g.otherDebt || 0) + vcost(t) : 0,
          inc = jobsNet(S, t),
          port = sm1.cf - sm1.tax - sm1.gm;
        let intr = 0,
          cI = 0,
          oT = 0,
          pCand = x,
          jCand = 0,
          scale = autoPay ? 1 : 0;
        if (pp) {
          /* Your own month first: take-home pay minus living costs, other debts and your extra payments (a portfolio loss comes out of it too). If that is not enough to live on, the portfolio profit left over pays for living first. What is left after that
             goes to the loans (profit in proportion to what each asset earned, job money equally), as long as your cash stays at or above the emergency cushion. */
          intr = t > 0 ? Math.max(0, L + cashA[t - 1]) * apy : 0;
          cI = pp.capital.reduce((a2, c) => a2 + (c.month === t ? c.amount : 0), 0);
          oT = pp.planned.reduce((a2, c) => a2 + (c.month === t ? c.amount : 0), 0);
          const calls = out - outPrev + oT + SALET[t] - cI - intr,
            G = inc - liv - dbt - Xu + Math.min(0, port),
            rsv = (pp.emergencyMonths || 0) * (liv + dbt);
          CALLS[t] = Math.max(0, out - outPrev - vaSav + oT + SALET[t]); /* one-time costs this month (VA1: not the work paid when affordable) */
          const cand = pending ? (bought.length ? Math.max(0, G) : 0) : Math.max(0, G + x);
          /* with nothing owned yet there is no trust to send job money to: it stays in your cash for the first purchase */ pCand =
            pending ? 0 : Math.min(x, cand);
          jCand = cand - pCand;
          const flow =
            inc -
            liv -
            dbt -
            Xu +
            port -
            (t > 0 ? reinv[t - 1] : 0) +
            intr +
            cI -
            oT -
            (out - outPrev) -
            SALET[
              t
            ]; /* what your cash does this month before the loan money; your cash after = L + flow - what moves, and the trust's cash (cashA[t]) counts in the cushion */
          scale =
            autoPay && cand > 0
              ? Math.min(cand, Math.max(0, L + cashA[t] + flow - rsv - (FUT ? FUT[t] : 0))) / cand
              : 0;
          JN[t] = inc - liv - dbt - Xu;
          /* FUT = costs still to come (one-time expenses, sale taxes, outside cash for purchases): that money stays in your cash */ JS[
            t
          ] = Math.max(0, G);
        }
        let pSpent = 0;
        if (!pending && pCand > 0.005 && scale > 0 && anyLoan) {
          const r = spread(
            pCand * scale,
            snap.map((x2) => ({
              id: x2.h.id,
              w: Math.max(0, x2.inc - x2.sched - x2.hi),
              cap: cap[x2.h.id] || 0,
            })),
          );
          Object.keys(r.got).forEach((id) => {
            AUTO[id][t] = r.got[id];
            cap[id] -= r.got[id];
            pSpent += r.got[id];
          });
        }
        if (cf > 0) reinv[t] = cf - (x - pSpent);
        if (pp && autoPay) {
          const J0 = Math.max(0, jCand * scale);
          let J = J0,
            want = 0;
          /* your own amount for a home (jobPay, set on its page) is paid to that loan first, never more than the loan, never more than the job money there is; what it could not get is recorded (JSH) so the page can warn */
          const jfac = Math.pow(
            1 + infl,
            t / 12,
          ); /* the amount is in today's dollars (2026*), like everything the page shows; the plan works in future dollars, so it grows with the cost increase */
          /* AL1: each owned asset gets its own amount: what you typed (jobPay), or with nothing typed (Auto) just enough to cash-flow +$50/mo today (recomputed every month as costs rise). Filled in buy order from the job money there is. The part that covers the asset's own negative cash flow is already paid by the pool, so it is counted but stays in the leftover; the rest pays this loan down. */
          JAV[t] = J0;
          let R = J0,
            need = 0,
            took = 0;
          snap.forEach((x2) => {
            const cfa = x2.inc - x2.sched - x2.hi,
              jp0 = x2.h.jobPay,
              jp = jp0 === null || jp0 === undefined ? Math.max(0, 50 * jfac - cfa) : jp0 * jfac,
              take = Math.min(jp, R),
              cov = Math.min(take, Math.max(0, -cfa)),
              give = Math.min(take - cov, cap[x2.h.id] || 0);
            JNA[x2.h.id] = JNA[x2.h.id] || new Array(TS + 1).fill(0);
            JAL[x2.h.id] = JAL[x2.h.id] || new Array(TS + 1).fill(0);
            JCF[x2.h.id] = JCF[x2.h.id] || new Array(TS + 1).fill(0);
            JCF[x2.h.id][t] = cfa;
            JNA[x2.h.id][t] = jp;
            JAL[x2.h.id][t] = take;
            need += jp;
            R -= take;
            took += take;
            if (give > 0.005) {
              JOBX[x2.h.id][t] += give;
              cap[x2.h.id] -= give;
              JLO[t] += give;
              J -= give;
            }
          });
          JSH[t] = Math.max(0, need - took);
          const toVA2 = J > 0 && VAL.length ? Math.min(J, vaGap(t)) : 0; /* VA1: job pay for the work comes before paying the line down */
          C += toVA2;
          JC[t] += toVA2;
          let y = payLine(J - toVA2);
          JLN[t] = J - toVA2 - y;
          if (pending) {
            C += y;
            JC[t] = y + toVA2; /* E-INT8-8: the job pay sent to cash for the renovation (toVA2) stays in the cash figure */
            y = 0;
          } else if (y > 0.005 && anyLoan) {
            const r = spread(
              y,
              snap.map((x2) => ({
                id: x2.h.id,
                w: x2.h.jobPay === null || x2.h.jobPay === undefined ? 1 : 0 /* a home with its own typed amount (even 0) is out of the equal split */,
                cap: cap[x2.h.id] || 0,
              })),
            );
            Object.keys(r.got).forEach((id) => {
              JOBX[id][t] += r.got[id];
              cap[id] -= r.got[id];
              JLO[t] += r.got[id];
            });
            y = r.left;
          }
          JU[t] = J0 - y;
        }
        if (pp) {
          L +=
            inc -
            liv -
            dbt -
            Xu +
            port -
            (t > 0 ? reinv[t - 1] : 0) -
            JU[t] +
            intr +
            cI -
            oT -
            (out - outPrev) -
            SALET[t];
          LQ[t] = L;
        }
        outPrev = out;
        /* 4) next month's loan balances: the scheduled payment, your extra, and the automatic extra from the asset's own profit and from your job */
        for (const h of bought) {
          if (!held(h, t) || !(BAL[h.id][t] > 0.005) || t + 1 > TS) continue;
          /* a loan keeps running through the month an asset is sold: the sale pays off its balance */ setMonth(
            h,
            t + 1,
            Math.max(0, nextBal(h, t) - (AUTO[h.id][t] || 0) - (JOBX[h.id][t] || 0)),
          );
        }
      }
      blocked = qi < queue.length ? queue[qi] : null;
    }
    const keepBest =
      {}; /* the closest an unfunded asset got to its cash (recorded in the run where it blocked the queue; the final run leaves it out) */
    const settle = () => {
      for (let i = 0; i <= queue0.length + 1; i++) {
        run();
        if (!blocked) break;
        if (best[blocked.id]) keepBest[blocked.id] = best[blocked.id];
        skipped[blocked.id] = 1;
      }
    };
    settle();
    if (pp && g.autoPay !== false && CALLS.some((c) => c > 0.5)) {
      /* second pass: now the costs still to come are known, so loan payments never use up the cash they need */
      FUT = new Array(TS + 2).fill(0);
      for (let t = TS - 1; t >= 0; t--) FUT[t] = FUT[t + 1] + CALLS[t + 1];
      settle();
    }
    const sellKeys = hs.map((h) => (isFinite(sellAt[h.id]) ? sellAt[h.id] : 0)),
      mergeKeys = hs.map((h) => (isFinite(mergeAt[h.id]) ? mergeAt[h.id] : 0));
    const finiteBuys = hs.map((h) => P0[h.id]).filter(isFinite);
    const lastEvent = Math.max(0, ...finiteBuys, ...sellKeys, ...mergeKeys);
    const lastBuy = finiteBuys.length ? Math.max.apply(null, finiteBuys) : 0;
    const planEnd = Math.max(planM, lastBuy); /* GAP2: if the last purchase lands after the plan's end, the plan is extended to include it */
    const T = Math.min(TS, g.horizon, Math.max(120, lastEvent + 60, planEnd));
    const keys = [
      'nw',
      'monthly',
      'extra',
      'noi',
      'ds',
      'cf',
      'cfx',
      'debt',
      'value',
      'valueC',
      'rent',
      'dsti',
      'dti',
      'dtiInc',
      'dtiDebt',
      'count',
      'outside',
      'sav',
      'cash',
      'intr',
      'dep',
      'txRE',
      'txBiz',
      'debtX',
      'debtXn',
    ];
    const s = {};
    keys.forEach((k) => (s[k] = new Array(T + 1).fill(0)));
    const dpCash = new Array(T + 1).fill(0),
      savA = new Array(T + 1).fill(0);
    for (let t = 1; t <= T; t++)
      dpCash[t] =
        reinv[
          Math.min(TS, t - 1)
        ]; /* pooled cash flow that moved into the trust (line paydown or cash) is no longer yours to spend */
    for (let t = 0; t <= T; t++) {
      let incAdd = 0,
        debtAdd = 0;
      const xs = []; /* E-RV7-3: the first loans that would get the FIN-NOW1 allowance this month */
      for (const h of hs) {
        if (!held(h, t)) continue;
        const a = st(h, t);
        if (!a) continue;
        const { v } = a,
          hi = (a.heloc * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0,
          ex = a.live ? v.X : 0,
          rentG = rentIn(h) * a.gfi,
          reimbG = v.reimb * a.gfi;
        const intr = (a.live ? a.B * RAT[h.id][t] : 0) + hi,
          dep = depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge),
          tx = v.noi * a.gfi - intr - dep;
        s.intr[t] += intr;
        s.dep[t] += dep;
        if ((h.type || 'house') === 'business') s.txBiz[t] += tx;
        else s.txRE[t] += tx;
        s.count[t]++;
        s.value[t] += a.val;
        s.valueC[t] += a.valC;
        s.debt[t] += a.B + (h.liens || 0) + a.heloc;
        const fx = firstLoanOver(h, a);
        if (fx > 0) xs.push({ fx, p: isFinite(P0[h.id]) ? P0[h.id] : -Infinity });
        s.nw[t] += a.val - a.B - (h.liens || 0) - a.heloc;
        s.noi[t] += v.noi * a.gfi;
        s.ds[t] += sched + hi;
        s.extra[t] += ex;
        s.rent[t] += rentG;
        s.monthly[t] += sched + ex + v.escrow + hi;
        s.dsti[t] += sched + v.escrow + hi;
        const net = (g.rentCount / 100) * (rentG + reimbG) - (sched + v.escrow + hi);
        if (net >= 0) incAdd += net;
        else debtAdd += -net;
      }
      /* E-RV7-3: the programs that lend above the cap (FHA, 203(k), VA) are for the home you live in, and you live in one home at a time: only ONE first loan gets the allowance in a month (the one bought first, list order on a tie); every other such first loan counts in full (debtXn says how many) */
      const rxf = RX ? RX.fx(t) : 0; /* SEP1: a home you already live in on such a loan has the allowance first */
      if (rxf > 0) xs.push({ fx: rxf, p: -Infinity, real: true });
      if (xs.length) {
        xs.sort((x, y) => (y.real ? 1 : 0) - (x.real ? 1 : 0) || x.p - y.p);
        s.debtX[t] = xs[0].fx;
        s.debtXn[t] = xs.length - 1 + (RX ? RX.fxn(t) : 0);
      }
      savA[t] = pp ? (t === 0 ? (+pp.cash || 0) - outsideA[0] : LQ[t]) : 0;
      s.nw[t] = netWorth(
        s.nw[t],
        savA[t],
        cashA[t],
      ); /* plan net worth = equity + your savings + the trust's cash, the same formula as today's (todayTotals). Month 0 = today's savings less what is paid out of them that month; later months = the plan's savings after every cost, so a purchase month drops net worth only by its closing costs */
      if (VS) s.nw[t] += VS.nw[Math.min(t, TS + 1)]; /* VH2: vehicles' worth minus their loans */
      s.sav[t] = savA[t];
      s.cash[t] = cashA[t];
      s.outside[t] = outsideA[t];
      s.cf[t] = s.noi[t] - s.ds[t];
      s.cfx[t] = s.cf[t] - s.extra[t];
      const inc = (g.p1 + g.p2) / 12 + jobsGross(S, t) + incAdd + (RX ? RX.inc(t) : 0) /* SEP1: lenders count the homes you already own: their rent and their loans */,
        debts = g.otherDebt + housingAt(S, t) + debtAdd + (RX ? RX.debt(t) : 0) + (VS ? VS.pay[Math.min(t, TS + 1)] : 0); /* VH2: vehicle loan payments are debt */
      s.dtiInc[t] = inc;
      s.dtiDebt[t] = debts;
      s.dti[t] = inc > 0 ? Math.min(999, (debts / inc) * 100) : debts > 0 ? 999 : 0;
    }
    const at = (t) => {
      t = Math.max(0, Math.min(T, Math.round(t)));
      const o = { month: t };
      keys.forEach((k) => (o[k] = s[k][t]));
      if (VS) o.vcost = VS.cost[Math.min(t, TS + 1)]; /* VH2: this month's vehicle loans, insurance and upkeep (the year column of the Timeline takes them off the cash flow) */
      o.cltv = o.valueC ? (o.debt / o.valueC) * 100 : 0;
      if (RX) {
        o.xDebt = RX.bal(t);
        o.xValueC = RX.valC(t);
      } /* SEP1: the loans and value of what you own today, counted in the cap test below and nowhere else */
      const cD = o.debt + (o.xDebt || 0),
        cV = o.valueC + (o.xValueC || 0);
      o.cltvCap = cV ? (Math.max(0, cD - o.debtX) / cV) * 100 : 0; /* FIN-NOW1: the debt the Debt vs value cap is tested on (first loans their program lets go above the cap are counted only up to the cap) */
      o.dscr = o.ds ? o.noi / o.ds : 0;
      return o;
    };
    /* every asset's contribution to the portfolio totals at month t; the entries sum exactly to the series values */
    const assetsAt = (t) => {
      t = Math.min(T, Math.round(t));
      const list = hs
        .map((h) => {
          if (!held(h, t)) return null;
          const a = st(h, t);
          if (!a) return null;
          const v = a.v,
            hi = (a.heloc * hel) / 1200,
            sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0,
            ex = a.live ? v.X : 0,
            inc = v.noi * a.gfi;
          return {
            id: h.id,
            addr: h.addr,
            type: h.type || 'house',
            equity: a.val - a.B - (h.liens || 0) - a.heloc,
            value: a.val,
            debt: a.B + (h.liens || 0) + a.heloc,
            payment: sched + ex + v.escrow + hi,
            cf: inc - sched - hi,
            income: inc,
            extra: ex,
          };
        })
        .filter(Boolean);
      if (Math.abs(savA[t]) > 0.5)
        list.push({
          id: '__savings',
          addr: 'Your savings',
          type: 'cash',
          equity: savA[t],
          value: 0,
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      if (VS && Math.abs(VS.nw[Math.min(t, TS + 1)]) > 0.5)
        list.push({
          id: '__vehicles',
          addr: 'Your vehicles',
          type: 'cash',
          equity: VS.nw[Math.min(t, TS + 1)],
          value: 0,
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      if (s.cash[t] > 0.5)
        list.push({
          id: '__cash',
          addr: 'Cash in the trust',
          type: 'cash',
          equity: s.cash[t],
          value: s.cash[t],
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      return list;
    };
    /* the pool at the END of month t: how many assets, borrowing room, line drawn, room left, pooled monthly cash flow, cash held */
    const poolAt = (t) => {
      t = Math.max(0, Math.min(TS, Math.round(t)));
      const sn = [];
      for (const h of bought) {
        if (!held(h, t)) continue;
        const a = st(h, t);
        if (!a) continue;
        const v = a.v,
          hi = (a.heloc * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0;
        sn.push({
          h,
          inc: v.noi * a.gfi,
          sched,
          hi,
          draw: a.heloc,
          biz: (h.type || 'house') === 'business',
          live: t < mergeAt[h.id],
          tx:
            v.noi * a.gfi -
            ((a.live ? a.B * RAT[h.id][t] : 0) + hi) -
            (depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge)),
          room: Math.max(0, (capOf(S, h) / 100) * (1 - g.haircut / 100) * a.val - a.B - (h.liens || 0)),
        });
      }
      const m = sumSnap(sn, t);
      return {
        month: t,
        n: m.n,
        room: m.room,
        drawn: m.draw,
        head: Math.max(0, m.head),
        cf: m.cf,
        tax: m.tax,
        gm: m.gm,
        sweep: m.sweep,
        cash: cashA[t],
      };
    };
    const order = queue0.filter((h) => !skipped[h.id]).concat(queue0.filter((h) => skipped[h.id]));
    const funds = {};
    hs.forEach((h) => {
      funds[h.id] = !!(fund[h.id] && fund[h.id].pool);
    });
    const trust = {};
    let prevM = 0,
      tPrev = null; /* tPrev = purchase month of the planned asset above (null for the first) */
    hs.forEach((h) => {
      if (h.status === 'owned') return;
      const m = P0[h.id],
        f = fund[h.id] || null,
        bi = Math.max(0, Math.round(h.buyIn || 0)),
        gp0 = Math.max(0, Math.min(36, Math.round(isFinite(+g.gap) ? +g.gap : GDEF.gap))),
        rd = readyAt[h.id] === undefined ? Infinity : readyAt[h.id];
      /* month = the one clock everywhere: months from today. ready = the first month the pool could pay (room + cash >= need); month = ready, or the 'not before' month if that is later (held = true). */
      trust[h.id] = {
        month: m,
        ready: rd,
        held: isFinite(m) && isFinite(rd) && m > rd && bi > 0 && !(f && f.fixed),
        gated: isFinite(m) && isFinite(rd) && m > rd && bi <= 0 && gp0 > 0 && tPrev !== null && !!gateHeld[h.id],
        gapWaived: isFinite(m) && !!gateWaived[h.id] && gateWaived[h.id].month === m ? gateWaived[h.id] : null,
        gapHeld: gateHeld[h.id] || null,
        gap: gp0,
        gateFrom: tPrev,
        buyIn: bi,
        ok: isFinite(m),
        pooled: funds[h.id],
        n: f ? f.n : 0,
        room: f ? f.room : 0,
        cf: f ? f.cf : 0,
        cash: f ? f.cash : 0,
        draw: f ? f.draw : 0,
        heldCash: f ? f.heldCash : 0,
        have: f ? f.have : 0,
        need: f ? f.need : needClose(S, h),
        savings: f ? f.savings || 0 : 0,
        rsv: f ? f.rsv || 0 : 0,
        gross: f ? f.gross : 0,
        best: best[h.id] || keepBest[h.id] || null,
      };
      if (f && f.fixed) Object.assign(trust[h.id], { fixed: true /* E-DATE1-10: bought on the user's date (buyFix) */, short: f.short || 0 /* what was missing of the cash to close on that date (came out of your savings) */ }, f.cashAt !== undefined ? { cashAt: f.cashAt } : {}); /* only on such an asset, so every other plan record is exactly what it was */
      if (isFinite(m)) tPrev = m;
    });
    /* loans: balance at any month, and the month each loan is paid off (with the extra from your own profit and your job); 0 = no loan, Infinity = not within the plan horizon */
    const loanEnd = {},
      balAt = (id, t) => (BAL[id] ? BAL[id][Math.max(0, Math.min(TS, Math.round(t)))] || 0 : 0);
    hs.forEach((h) => {
      const p = P0[h.id];
      if (!isFinite(p)) {
        loanEnd[h.id] = Infinity;
        return;
      }
      let e = Infinity;
      for (let t = p; t <= TS; t++)
        if (!(BAL[h.id][t] > 0.005)) {
          e = t;
          break;
        }
      loanEnd[h.id] = e;
    });
    const shareAt = (A) => (id, t) => (A[id] ? A[id][Math.max(0, Math.min(TS, Math.round(t)))] || 0 : 0);
    const firstPos = (A) => (id) => {
      const a = A[id];
      if (!a) return -1;
      for (let t = 0; t <= TS; t++) if (a[t] > 0.005) return t;
      return -1;
    };
    const jobs = {
      short: JSH.slice(0, T + 1),
      surplus: JS.slice(0, T + 1),
      net: JN.slice(0, T + 1) /* BUY2: your job's monthly cash flow, signed: take-home pay minus living costs, other debts, vehicles and extra payments (the part of the total cash flow that is not rent) */,
      avail: JAV.slice(0, T + 1),
      used: JU.slice(0, T + 1),
      line: JLN.slice(0, T + 1),
      cash: JC.slice(0, T + 1),
      loans: JLO.slice(0, T + 1),
      credit: JCR.slice(0, T + 1),
      liquid: LQ.slice(0, T + 1),
    };
    const rows = queue0.map((h) => {
      const m = P0[h.id],
        r = {
          id: h.id,
          target: h.id,
          start: prevM,
          locM: isFinite(m) ? Math.max(0, m - prevM) : Infinity,
          end: m,
          ok: isFinite(m),
          funds: funds[h.id],
          ready: trust[h.id].ready,
        };
      if (isFinite(m)) prevM = Math.max(prevM, m);
      return r;
    });
    let worst = { dti: 0, month: 0 };
    for (let t = 0; t <= T; t++) if (s.dti[t] > worst.dti) worst = { dti: s.dti[t], month: t };
    let extraLater = 0;
    hs.forEach((h) => {
      const v = V[h.id];
      if (isFinite(P0[h.id]) && P0[h.id] > 0 && v.L > 0 && v.payoff > 0) extraLater += v.X;
    });
    const res = {
      dpCash,
      jobUsed: jobs.used,
      outsideTotal: s.outside[T],
      extraNow: s.extra[0],
      extraLater,
      purchase: P0,
      sellAt,
      mergeAt,
      exits,
      series: s,
      T,
      lastBuy,
      lastEvent,
      planM: Math.min(T, planEnd),
      planMSet: Math.min(T, planM) /* the plan years the user set; planM above is that or, when the last purchase lands later, the extended end that includes it */,
      today: at(0),
      final: at(Math.min(T, lastEvent)),
      horizon: at(Math.min(T, planEnd)),
      saleTaxPersonal: SALET.slice(0, T + 1) /* sale tax the proceeds could not cover (comes out of savings) */,
      at,
      assetsAt,
      poolAt,
      snap: assetsAt(Math.min(T, planEnd)),
      rows,
      jobs,
      loanEnd,
      balAt,
      autoAt: shareAt(AUTO),
      jobAt: shareAt(JOBX),
      jobWantAt: (id, t) => (JNA[id] ? JNA[id][t] || 0 : 0),
      jobCfAt: (id, t) => (JCF[id] ? JCF[id][t] || 0 : 0),
      jobGivenAt: (id, t) => (JAL[id] ? JAL[id][t] || 0 : 0),
      autoFrom: firstPos(AUTO),
      jobFrom: firstPos(JOBX),
      jobWantFrom: firstPos(JNA),
      funds,
      fundedByLOC: funds,
      trust,
      V,
      worst,
      unfunded: hs.filter((h) => !isFinite(P0[h.id])).map((h) => h.id),
      skipped: Object.keys(skipped),
      queue: order.map((h) => h.id),
    };
    /* VA1: the value-add schedule of each planned asset (none = no budget, owned, or financed in the loan): budget, the equal amounts, when each was paid (cash = trust's cash, savings = your savings), first / last month paid, done = the month the lift starts (Infinity = not paid for within the plan), left = not paid for */
    res.va = {};
    VAL.forEach((r) => {
      const ps = r.paid;
      res.va[r.id] = {
        budget: r.budget,
        n: r.n,
        amts: r.amts.slice(),
        fixed: r.fixed,
        buy: r.buy,
        start: r.start,
        paid: ps.map((p) => Object.assign({}, p)),
        first: ps.length ? ps[0].t : Infinity,
        last: ps.length ? ps[ps.length - 1].t : Infinity,
        done: VADONE[r.id],
        left: Math.max(0, Math.round((r.budget - ps.reduce((a, p) => a + p.amt, 0)) * 100) / 100),
        atBuy: Math.max(0, Math.round((r.budget - ps.filter((p) => p.t === r.buy).reduce((a, p) => a + p.amt, 0)) * 100) / 100) /* still to fund after the buy month */,
        short: ps.reduce((a, p) => a + p.short, 0),
        line: Math.round(ps.reduce((a, p) => a + (p.line || 0), 0) * 100) / 100 /* VA1 option A: how much of the work the credit line paid (the app warns when > 0) */,
      };
      if (trust[r.id]) trust[r.id].va = res.va[r.id];
    });
    if (RX) res.realLoad = RX; /* SEP1: only on a planned-only copy with owned assets */
    if (VS) res.veh = VS; /* VH2: only present when vehicles are fed in, so a plan without them is byte-identical to before */
    /* CASH PROFIT of a sold asset = what the sale leaves in cash (sale price - selling costs - the loan and liens paid off) - the tax on the sale - the cash you put in (down payment + closing costs + improvements paid in cash, only the part paid before the sale: VA1). exits[id].profit; a loss is negative. */
    hs.forEach((h) => {
      const ex = exits[h.id];
      if (!ex) return;
      const sx = saleTax(S, res, h);
      ex.tax = sx ? sx.tax : 0;
      ex.cashIn = needFor(S, h) - (ex.vaUnpaid || 0); /* VA1 (E-VA1-2): only the work paid before the sale */
      ex.profit = ex.proceeds - ex.tax - ex.cashIn;
    });
    return res;
  }

  /* VA1 (Austin, Dec 17): 'Every timeline in the app should show when the home can be bought and when the renovations can happen.' The ONE wording for those lines, read by the
     Timeline, the Planned list, the asset page and the Best available cards: timeLines(S, pl, id, dtm) = { buy, reno, todo } ('' when it does not apply).
       buy  'Can be bought: Mar 2027' (a planned asset; 'Can be bought: not within the plan' when the plan never funds it)
       reno 'Renovations: Mar-Jul 2027' (first amount paid to the month the work is done; pl.va), 'Renovations: finish Mar 2027' (an owned asset: paid today, done Months to finish from today),
            'Renovations: not paid for within the plan' when the plan never pays it all
       todo '$4,000 of work still to fund, planned for Mar-Jun 2027' (what the buy month leaves unpaid and the months the plan pays it)
       warn 'Warning: $5,000 of the renovation money is borrowed on the credit line' (option A, Austin Dec 23: the line may pay for the work when cash and savings do not; pl.va[id].line > 0)
       box  'Reno Mar-Jul' (the short form for a Timeline box: months only, with 2-digit years when the work crosses a year end; '' when there is no schedule)
     dtm(m) = the calendar month of month m ('Mar 2027'); the app passes RepDate.dtm. Month numbers are months from today, as everywhere. */
  const vaRange = (a, b, dtm) => {
    const A = dtm(a),
      B = dtm(b);
    if (a === b || A === B) return A;
    const ya = A.slice(-4),
      yb = B.slice(-4);
    return ya === yb ? A.slice(0, -5) + '-' + B : A + '-' + B;
  };
  const vaBox = (a, b, dtm) => {
    const A = dtm(a),
      B = dtm(b);
    if (!/^[A-Z][a-z]{2} \d{4}$/.test(A) || !/^[A-Z][a-z]{2} \d{4}$/.test(B)) return '';
    return 'Reno ' + (A === B ? A.slice(0, 3) : A.slice(-4) === B.slice(-4) ? A.slice(0, 3) + '-' + B.slice(0, 3) : A.slice(0, 3) + ' ' + A.slice(-2) + '-' + B.slice(0, 3) + ' ' + B.slice(-2));
  };
  const vaUsd = (n) => '$' + Math.round(n).toLocaleString('en-US');
  function timeLines(S, pl, id, dtm) {
    dtm = dtm || (root.RepDate && root.RepDate.dtm) || ((m) => 'month ' + m);
    const h = (S.houses || []).find((x) => x.id === id),
      out = { buy: '', reno: '', todo: '', warn: '', box: '' };
    if (!h || !pl) return out;
    const cap = (+h.capex || 0) > 0,
      cm = Math.max(0, Math.round(+h.capexMonths || 0));
    if (h.status === 'owned') {
      if (cap && cm > 0) out.reno = 'Renovations: finish ' + dtm(cm);
      return out;
    }
    const m = pl.purchase ? pl.purchase[id] : Infinity;
    if (!isFinite(m)) {
      out.buy = 'Can be bought: not within the plan';
      return out;
    }
    out.buy = 'Can be bought: ' + dtm(m);
    if (!cap) return out;
    const va = pl.va && pl.va[id];
    if (!va) {
      out.reno = 'Renovations: ' + vaRange(m, m + cm, dtm); /* a rehab financed in the loan starts at the buy */
      out.box = vaBox(m, m + cm, dtm);
      return out;
    }
    out.reno = isFinite(va.done) ? 'Renovations: ' + vaRange(va.first, va.done, dtm) : 'Renovations: not paid for within the plan';
    if (isFinite(va.done)) out.box = vaBox(va.first, va.done, dtm);
    if ((va.line || 0) > 0.5) out.warn = 'Warning: ' + vaUsd(va.line) + ' of the renovation money is borrowed on the credit line';
    if (va.atBuy > 0.5) {
      const later = va.paid.filter((p) => p.t > va.buy);
      out.todo = vaUsd(va.atBuy) + ' of work still to fund, ' + (later.length && va.left < 0.5 ? 'planned for ' + vaRange(later[0].t, later[later.length - 1].t, dtm) : 'not paid for within the plan');
    }
    return out;
  }
  /* ---------- TODAY'S DOLLARS ----------
     The engine always works in future (nominal) dollars: rents, values and living costs grow, loan payments are fixed, and a planned asset's price is TODAY'S price (nothing is inflated).
     For display, every figure that belongs to a future month is divided by (1 + cost-increase rate)^(months / 12), the same rate living costs rise at (Finances, "Cost increase"). Figures for month 0 are unchanged.
     realPlan() returns the plan with every dollar figure of a future month converted that way (totals and rows are converted with the same factor, so a total is still the sum of its rows). The plan itself stays in pl.raw. */
  const dfac = (S, m) => Math.pow(1 + ((S && S.p && S.p.inflation) || 0) / 100, Math.max(0, +m || 0) / 12);
  const PL_K = [
    'nw',
    'monthly',
    'extra',
    'noi',
    'ds',
    'cf',
    'cfx',
    'debt',
    'value',
    'valueC',
    'rent',
    'dsti',
    'outside',
    'cash',
    'sav',
    'intr',
    'dep',
    'txRE',
    'txBiz',
    'debtX',
  ];
  const AS_K = ['equity', 'value', 'debt', 'payment', 'cf', 'income', 'extra'],
    PO_K = ['room', 'drawn', 'head', 'cf', 'tax', 'gm', 'sweep', 'cash'],
    EX_K = ['proceeds', 'price', 'net', 'dep', 'cost', 'tax', 'cashIn', 'profit'],
    JB_K = ['short', 'surplus', 'net', 'used', 'line', 'cash', 'loans', 'liquid'];
  const scaleKeys = (o, ks, f) => {
    const c = Object.assign({}, o);
    ks.forEach((k) => {
      if (typeof c[k] === 'number') c[k] = c[k] / f;
    });
    return c;
  };
  function realPlan(S, pl, baseM) {
    if (!pl) pl = plan(S);
    if (pl.raw) return pl;
    const T = pl.T,
      fb = baseM > 0 ? dfac(S, baseM) : 1 /* C2: baseM = the month whose dollars to show (Future money, chosen year); none = today's dollars */,
      f = (m) => dfac(S, m) / fb,
      r = Object.assign({}, pl, { raw: pl, real: true });
    r.series = Object.assign({}, pl.series);
    PL_K.forEach((k) => {
      r.series[k] = pl.series[k].map((v, t) => v / f(t));
    });
    r.at = (t) => {
      const o = scaleKeys(pl.at(t), PL_K, f(Math.max(0, Math.min(T, Math.round(t)))));
      ['vcost', 'xDebt', 'xValueC'].forEach((k) => {
        if (o[k] !== undefined) o[k] /= f(Math.max(0, Math.min(T, Math.round(t))));
      });
      return o;
    };
    r.today = r.at(0);
    r.final = r.at(Math.min(T, pl.lastEvent));
    r.horizon = r.at(Math.min(T, pl.planM));
    r.assetsAt = (t) => {
      const k = f(Math.max(0, Math.min(T, Math.round(t))));
      return pl.assetsAt(t).map((x) => scaleKeys(x, AS_K, k));
    };
    r.snap = r.assetsAt(Math.min(T, pl.planM));
    r.poolAt = (t) => scaleKeys(pl.poolAt(t), PO_K, f(Math.max(0, Math.min(T, Math.round(t)))));
    r.exits = {};
    Object.keys(pl.exits).forEach((id) => {
      r.exits[id] = scaleKeys(pl.exits[id], EX_K, f(pl.exits[id].month));
    });
    r.outsideTotal = pl.outsideTotal / f(T);
    r.balAt = (id, t) => pl.balAt(id, t) / f(t);
    r.autoAt = (id, t) => pl.autoAt(id, t) / f(t);
    r.jobAt = (id, t) => pl.jobAt(id, t) / f(t);
    r.jobs = Object.assign({}, pl.jobs);
    JB_K.forEach((k) => {
      if (pl.jobs[k]) r.jobs[k] = pl.jobs[k].map((v, t) => v / f(t));
    });
    return r;
  }
  const planR = (S) => realPlan(S, plan(S));
  /* the same plan in future dollars or today's dollars: u = 'today' (default) | 'future' */
  const planIn = (S, u, baseM) => (u === 'future' ? realPlan(S, plan(S), baseM > 0 ? baseM : plan(S).planM) : planR(S));
  /* D4-13: the same plan, computed ten years further than its end, for the Timeline and its net worth chart ONLY (nothing else reads it: the Plan checks, the cards and the KPIs keep the plan above, so none of their numbers move). It is the same plan on a longer clock: every month the two share has the same figures. */
  const EXT_M = 120;
  const planWide = (S, u, baseM, pl0) => {
    const base = pl0 ? pl0.raw || pl0 : plan(S),
      want = base.planM + EXT_M,
      C = cloneS(S);
    C.g.planYears = Math.ceil(want / 12);
    C.g.horizon = Math.max(+C.g.horizon || 0, want);
    const w = plan(C),
      fb = baseM > 0 ? baseM : base.planM;
    return u === 'future' ? realPlan(C, w, fb) : realPlan(C, w);
  };

  /* "Lasts" stress test for one category (rows = plan-end snapshot rows of that category): if about 45% of the assets (the biggest earners) stop earning, rent/profit is gone but the
     fixed costs (tax, insurance, HOA) and the loan payments are still due. Everything is at plan-end values: the fixed costs grow with the asset exactly as its income does (income / today's NOI). */
  function stress(S, pl, rows, cash) {
    const income = rows.reduce((a, x) => a + x.income, 0),
      cf = rows.reduce((a, x) => a + x.cf, 0),
      worth = rows.reduce((a, x) => a + x.value, 0),
      ds = income - cf;
    const costOf = (x) => {
      const h = H(S, x.id),
        v = pl.V[x.id];
      if (!h || !v) return 0;
      const g = Math.abs(v.noi) > 1e-9 ? x.income / v.noi : 1;
      return ((+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0)) * g;
    };
    const k = Math.max(1, Math.round(rows.length * 0.45)),
      lostOf = (x) => x.income + costOf(x),
      byLoss = rows.slice().sort((a, b) => lostOf(b) - lostOf(a));
    const partial = cf - byLoss.slice(0, k).reduce((a, x) => a + lostOf(x), 0),
      allFail = -(ds + rows.reduce((a, x) => a + costOf(x), 0));
    const useAll = partial >= 0,
      burn = useAll ? allFail : partial,
      c = Math.max(0, cash || 0);
    return {
      income,
      cf,
      worth,
      ds,
      dscr: ds > 0.5 ? income / ds : null,
      k,
      partial,
      allFail,
      useAll,
      burn,
      months: burn >= -0.5 ? Infinity : c <= 0 ? 0 : c / -burn,
    };
  }

  /* Can you afford the plan? Rolls your personal cash forward month by month on top of the portfolio plan. */
  /* month N is written 'month N (Mon YYYY)' in the browser (the app supplies the calendar through window.RepDate); month 0 is always 'today' */
  const mAt = (m) =>
      m <= 0
        ? 'today'
        : m +
          (m === 1 ? ' month' : ' months') +
          ' from today' +
          (root.RepDate && root.RepDate.dtm ? ' (' + root.RepDate.dtm(m) + ')' : ''),
    inM = (m) => mAt(m),
    aroundM = (m) => (m <= 0 ? 'today' : 'around ' + mAt(m));
  function finance(S, pl) {
    const p = S.p;
    if (!p) return null;
    pl = pl || plan(S);
    const real = !!pl.raw;
    if (real)
      pl =
        pl.raw; /* a plan in today's dollars: work it all out in future dollars, then show every figure in today's (see the end of this function) */
    const g = S.g,
      s = pl.series,
      T = pl.T,
      RX = pl.realLoad || null,
      infl = (p.inflation || 0) / 100,
      apy = (p.cashApy || 0) / 1200;
    const N = (n) => new Array(n + 1).fill(0);
    const R = {
      dep: N(T),
      taxable: N(T),
      gm: N(T),
      hours: N(T),
      nBiz: N(T),
      income: N(T),
      portfolio: N(T),
      portTax: N(T),
      extra: N(T),
      living: N(T),
      debts: N(T),
      veh: N(T),
      oneTime: N(T),
      capitalIn: N(T),
      jobSplit: N(T),
      jobSurplus: N(T),
      outsideCall: N(T),
      saleTax: N(T),
      interest: N(T),
      net: N(T),
      liquid: N(T),
      total: N(T),
      reserve: N(T),
      burn: N(T),
      runway: N(T),
      toLoans: N(T),
      toLoansJob: N(T),
      ahead: N(T),
    };
    const saleInfo = {};
    S.houses.forEach((h) => {
      const ex = pl.exits[h.id];
      if (ex && ex.month <= T) {
        const st0 = saleTax(S, pl, h);
        saleInfo[h.id] = st0;
        R.saleTax[ex.month] += st0.tax;
      }
    });
    p.planned.forEach((x) => {
      if (x.month <= T) R.oneTime[x.month] += x.amount;
    });
    p.capital.forEach((x) => {
      if (x.month <= T) R.capitalIn[x.month] += x.amount;
    });
    const bizLive = [];
    S.houses
      .filter((h) => h.type === 'business')
      .forEach((h) => {
        const a = pl.purchase[h.id],
          b = Math.min(T + 1, pl.sellAt[h.id], pl.mergeAt[h.id]);
        if (isFinite(a))
          for (let t = a; t < b && t <= T; t++) {
            R.nBiz[t]++;
            (bizLive[t] = bizLive[t] || []).push(h);
          }
      }); /* a business merged into another is one business afterwards: no second manager and no second set of hours */
    let liq = p.cash || 0,
      paidIn = 0;
    for (let t = 0; t <= T; t++) {
      R.gm[t] = bizManagerPay(p, bizLive[t] || [], Math.pow(1 + infl, t / 12));
      R.hours[t] =
        p.jobs.reduce((a, j) => a + (jobMonthly(j, t) > 0 ? j.hours || 0 : 0), 0) +
        Math.min(p.operating || 0, R.nBiz[t]) * (p.bizHours || 0);
      R.income[t] = jobsNet(S, t);
      R.portfolio[t] = s.cf[t];
      R.dep[t] = s.dep[t];
      R.taxable[t] = s.txRE[t] + s.txBiz[t];
      R.portTax[t] = portTaxAt(S, t, s.txRE[t], s.txBiz[t]);
      R.extra[t] = s.extra[t];
      R.living[t] = (p.living || 0) * Math.pow(1 + infl, t / 12);
      R.debts[t] = g.otherDebt || 0;
      R.veh[t] = pl.veh ? pl.veh.cost[Math.min(t, pl.veh.cost.length - 1)] : 0; /* VH2: vehicle loans, insurance and upkeep, a monthly cost like other debts */
      R.outsideCall[t] = t === 0 ? s.outside[0] : s.outside[t] - s.outside[t - 1];
      R.net[t] =
        R.income[t] + R.portfolio[t] - R.portTax[t] - R.gm[t] - R.extra[t] - R.living[t] - R.debts[t] - R.veh[t];
      R.interest[t] = t > 0 ? Math.max(0, liq + s.cash[t - 1]) * apy : 0;
      R.jobSplit[t] = (pl.jobUsed && pl.jobUsed[t]) || 0;
      R.jobSurplus[t] =
        (pl.jobs && pl.jobs.surplus[t]) ||
        0; /* job money that moved into the trust or the loans (never below your cash cushion) */
      liq +=
        (pl.jobs && pl.jobs.credit ? pl.jobs.credit[t] || 0 : 0) +
        R.net[t] +
        R.interest[t] +
        R.capitalIn[t] -
        R.outsideCall[t] -
        R.oneTime[t] -
        (pl.saleTaxPersonal ? pl.saleTaxPersonal[t] || 0 : R.saleTax[t]) -
        (pl.dpCash[t] || 0) -
        R.jobSplit[t];
      R.liquid[t] = liq;
      R.total[t] = liq + s.cash[t];
      R.reserve[t] = (p.emergencyMonths || 0) * (R.living[t] + R.debts[t] + R.veh[t]);
      /* E-FIN2-2: the job money and rental profit the plan pays onto the loans this month as extra payments (Settings, Paying loans down). It leaves your cash, so the cash line stays flat while the debt falls; ahead = your cash plus every such payment so far (display only, it moves no other figure) */
      R.toLoans[t] = S.houses.reduce((a, h) => a + (pl.autoAt ? pl.autoAt(h.id, t) : 0) + (pl.jobAt ? pl.jobAt(h.id, t) : 0), 0);
      R.toLoansJob[t] = S.houses.reduce((a, h) => a + (pl.jobAt ? pl.jobAt(h.id, t) : 0), 0); /* E-RV7-13: the job-money part of toLoans (the rest is rental profit), so the Finances note names only the sources that pay */
      paidIn += R.toLoans[t];
      R.ahead[t] = R.total[t] + paidIn;
      /* HC1: 'if your job income stops' = the months your cash on hand lasts when every job pays 0 but ALL other money coming in continues: rent and business cash flow (after loan payments and tax) and the interest on your cash. A rental or business that loses money adds to the burn (the old formula ignored a negative one). Formula: runway = max(0, cash on hand) / (living + other debts + extra payments + manager pay - (portfolio cash flow after tax + cash interest)); no net burn = covered (Infinity). */
      R.burn[t] =
        R.living[t] + R.debts[t] + R.veh[t] + R.extra[t] + R.gm[t] - (R.portfolio[t] - R.portTax[t] + R.interest[t]);
      if (RX) {
        /* SEP1: without the job, the loans on what you own are still due and its rent still comes in, so they count here (they never pay for a planned buy) */
        const inflT = Math.pow(1 + infl, t / 12),
          live = bizLive[t] || [];
        R.burn[t] += bizManagerPay(p, live.concat(RX.biz(t)), inflT) - R.gm[t] - RX.cf(t);
      }
      R.runway[t] = R.burn[t] > 0.5 ? Math.max(0, R.total[t]) / R.burn[t] : Infinity;
    }
    let minT = Infinity,
      minM = 0,
      gapM = -Infinity,
      gapAt = 0,
      minRun = Infinity,
      minRunM = 0,
      firstShort = -1;
    const dv = (v, t) =>
      real
        ? v / dfac(S, t)
        : v; /* in today's dollars the lowest cash is the lowest of the series as shown (each month in its own dollars) */
    for (let t = 0; t <= T; t++) {
      const tt = dv(R.total[t], t);
      if (tt < minT) {
        minT = tt;
        minM = t;
      }
      const gp = dv(R.reserve[t] - R.total[t], t);
      if (gp > gapM) {
        gapM = gp;
        gapAt = t;
      }
      if (R.runway[t] < minRun) {
        minRun = R.runway[t];
        minRunM = t;
      }
      if (firstShort < 0 && R.total[t] < 0) firstShort = t;
    }
    const worstNet = Math.min.apply(null, R.net),
      callsAll = [];
    for (let t = 0; t <= T; t++)
      if (R.outsideCall[t] > 0.5)
        callsAll.push({
          month: t,
          amount: R.outsideCall[t],
          assets: S.houses
            .filter((h) => pl.purchase[h.id] === t || (h.capex > 0 && h.status === 'owned' && t === 0))
            .map((h) => h.addr),
        });
    const pe = Math.min(T, pl.planM),
      reasons = [],
      fixes = [],
      money = (n, t) =>
        '$' +
        Math.round(Math.abs(n) / (real && t > 0 ? dfac(S, t) : 1)).toLocaleString(
          'en-US',
        ); /* t = the month the amount belongs to (today's dollars divide by that month's factor) */
    let status = 'yes';
    const short = Math.max(0, -minT);
    if (short > 0.5) {
      status = 'no';
      const c = callsAll.filter((x) => x.month <= firstShort).slice(-1)[0];
      reasons.push({
        sev: 'bad',
        text:
          'You run out of cash ' +
          inM(firstShort) +
          ' and would be about ' +
          money(short) +
          ' short at the lowest point, ' +
          mAt(minM) +
          '.',
      });
      fixes.push(
        'Line up at least ' +
          money(short) +
          ' more (partners, investors, family) before ' +
          mAt(firstShort) +
          (c && c.assets.length ? ', when ' + c.assets.join(' and ') + ' closes' : '') +
          ', or push those purchases later.',
      );
    }
    if (R.net[0] < -0.5) {
      if (status === 'yes') status = 'tight';
      /* E-FIN2-1: name the parts, so a living cost the user never typed (the sample $3,600) is visible in the verdict */
      const parts = [['take-home pay', R.income[0], 1], ['portfolio cash flow after tax', R.portfolio[0] - R.portTax[0], 0], ['managers', -R.gm[0], 0], ['extra payments', -R.extra[0], 0], ['living costs', -R.living[0], 1], ['other debts', -R.debts[0], 0], ['vehicles', -R.veh[0], 0]]
        .filter((x) => x[2] || Math.abs(x[1]) > 0.5)
        .map((x, i) => (i === 0 ? '' : x[1] < 0 ? ' - ' : ' + ') + x[0] + ' ' + money(x[1]))
        .join('');
      reasons.push({
        sev: 'warn',
        text: 'You spend ' + money(-R.net[0]) + ' a month more than you bring in right now (' + parts + ').',
      });
      reasons[reasons.length - 1].short = 'You spend more than you earn each month.';
      fixes.push(
        'Close the ' +
          money(-R.net[0]) +
          '/mo gap: raise income, cut living costs, or trim extra payments (' +
          money(R.extra[0]) +
          '/mo now).',
      );
    } else
      reasons.push({
        sev: 'ok',
        short: 'saving ' + money(R.net[0]) + ' a month right now',
        text: 'You save about ' + money(R.net[0]) + ' a month after living costs, debts and extra payments.',
      });
    let peakH = 0,
      peakHM = 0;
    for (let t = 0; t <= T; t++)
      if (R.hours[t] > peakH) {
        peakH = R.hours[t];
        peakHM = t;
      }
    const peakBiz = Math.max.apply(null, R.nBiz),
      gmMax = Math.max.apply(null, R.gm),
      gmMaxM = Math.max(0, R.gm.indexOf(gmMax));
    if (peakH > 70) {
      if (status === 'yes') status = 'tight';
      reasons.push({
        sev: 'warn',
        short: 'The hours do not fit in a week ' + aroundM(peakHM) + '.',
        text:
          'At the busiest point, ' +
          mAt(peakHM) +
          ', you would work about ' +
          Math.round(peakH) +
          ' hours a week between your job and running ' +
          Math.min(p.operating, peakBiz) +
          ' business(es) yourself.',
      });
      fixes.push(
        'Hire a general manager for a business, drop a job, or sell a business sooner. Each manager costs about ' +
          money(p.gmMonthly) +
          '/mo.',
      );
    } else if (peakBiz > 0)
      reasons.push({
        sev: 'ok',
        short: 'about ' + Math.round(peakH) + ' hours a week',
        text:
          'About ' +
          Math.round(peakH) +
          ' hours a week at the busiest point' +
          (gmMax > 0
            ? ', with ' + money(gmMax, gmMaxM) + '/mo of manager pay for businesses you do not run'
            : '') +
          '.',
      });
    const reserveGap = Math.max(0, gapM);
    if (short <= 0.5 && reserveGap > 0.5 && (p.emergencyMonths || 0) > 0) {
      if (status === 'yes') status = 'tight';
      reasons.push({
        sev: 'warn',
        short: 'Your cash dips below your own cash reserve ' + inM(gapAt) + '.',
        text:
          'Your cash falls ' +
          money(reserveGap) +
          ' below a ' +
          p.emergencyMonths +
          '-month cash reserve you chose, ' +
          mAt(gapAt) +
          '.',
      });
      fixes.push(
        'Hold about ' +
          money(reserveGap) +
          ' more cash to keep ' +
          p.emergencyMonths +
          ' months of expenses at all times.',
      );
    } else if (short <= 0.5)
      reasons.push({
        sev: 'ok',
        short: (p.emergencyMonths || 0) > 0 ? 'reserve covered' : 'cash never runs out',
        text:
          (p.emergencyMonths || 0) > 0
            ? 'Your cash never drops below the ' + p.emergencyMonths + '-month cash reserve you chose.'
            : 'Your cash never runs out.',
      });
    if (pl.worst.dti > g.dti) {
      if (status === 'yes') status = 'tight';
      reasons.push({
        sev: 'warn',
        short: 'Lenders may decline a loan ' + aroundM(pl.worst.month) + '.',
        text:
          'Lenders may decline: your debt payments reach ' +
          Math.round(pl.worst.dti) +
          '% of qualifying income ' +
          inM(pl.worst.month) +
          ' (limit ' +
          g.dti +
          '%).',
      });
      fixes.push(
        'Raise qualifying income, add a co-signer, or lower the loan sizes that close ' +
          aroundM(pl.worst.month) +
          '.',
      );
    } else
      reasons.push({
        sev: 'ok',
        short: 'monthly payments fit your income (debt-to-income only)',
        text:
          'Monthly payments fit your income: debt payments peak at ' +
          Math.round(pl.worst.dti) +
          '% of qualifying income (limit ' +
          g.dti +
          '%). This checks payments vs income only, not total debt vs value.',
      });
    if (isFinite(minRun) && minRun < 3 && short <= 0.5) {
      if (status === 'yes') status = 'tight';
      reasons.push({
        sev: 'warn',
        short: 'Your cash would not last long if your job income stopped.',
        text:
          'If your job income stopped ' +
          inM(minRunM) +
          ', your cash would last only ' +
          minRun.toFixed(1) +
          ' months.',
      });
      fixes.push('Build cash or portfolio income so you could last at least 3 months if your job income stopped.');
    }
    if (pl.lastBuy > pl.planMSet) {
      if (status === 'yes') status = 'tight';
      reasons.push({
        sev: 'warn',
        short:
          'The plan runs past its ' +
          Math.round(pl.planMSet / 12) +
          (Math.round(pl.planMSet / 12) === 1 ? ' year' : ' years') +
          ': the last purchase is ' +
          inM(pl.lastBuy) +
          '.',
        text:
          'The last purchase comes ' +
          inM(pl.lastBuy) +
          ', after the ' +
          Math.round(pl.planMSet / 12) +
          '-year plan ends, ' +
          mAt(pl.planMSet) +
          ', so the timeline is extended to ' + mAt(pl.planM) + ' to include it. Your job money left over after living costs is ' +
          money(R.jobSurplus[0]) +
          '/mo; the default plan assumes about $2,000.',
      });
      fixes.push(
        'Raise the job money left after living costs, or lower the sizes of the early purchases, so the last one closes inside the plan.',
      );
    }
    const firstWarn = reasons.find((x) => x.sev === 'warn');
    const headline =
      status === 'yes'
        ? 'Yes. You can carry this plan.'
        : status === 'tight'
          ? 'Tight. ' + (firstWarn ? firstWarn.short || firstWarn.text : 'It works, but with thin margins.')
          : 'Not yet. You run short of cash ' + inM(firstShort) + '.';
    const totalOutside = s.outside[T],
      capitalTotal = p.capital.reduce((a, x) => a + x.amount, 0);
    const out = {
      series: R,
      T,
      status,
      headline,
      saleInfo,
      reasons,
      fixes,
      calls: callsAll,
      kpis: {
        planEnd: {
          month: pe,
          cfBefore: R.portfolio[pe],
          tax: R.portTax[pe],
          cfAfter: R.portfolio[pe] - R.portTax[pe],
          net: R.net[pe],
        },
        peakHours: peakH,
        peakHoursMonth: peakHM,
        managerCost0: R.gm[0],
        managerCostMax: gmMax,
        peakBusinesses: peakBiz,
        takeHome: R.income[0],
        portfolioAfterTax: R.portfolio[0] - R.portTax[0],
        extra: R.extra[0],
        living: R.living[0],
        debts: R.debts[0],
        vehicles: R.veh[0],
        net0: R.net[0],
        worstNet,
        cash0: p.cash,
        reserveMonths0: R.living[0] + R.debts[0] + R.veh[0] > 0 ? p.cash / (R.living[0] + R.debts[0] + R.veh[0]) : Infinity,
        jobSurplus0: R.jobSurplus[0],
        jobSplit0: R.jobSplit[0],
        jobSurplusMax: Math.max.apply(null, R.jobSurplus),
        minLiquid: minT,
        minLiquidMonth: minM,
        shortAmount: short,
        firstShortMonth: firstShort,
        reserveTarget0: R.reserve[0],
        reserveGap,
        runway0: R.runway[0],
        minRunway: minRun,
        totalOutside,
        capitalTotal,
        savingsUsed: Math.min(p.cash, totalOutside),
        gap: Math.max(0, totalOutside - p.cash - capitalTotal),
        dtiPeak: pl.worst.dti,
        reserveGapMonth: gapAt,
      },
    };
    /* can-I-buy-this: the portfolio verdict is the worst of this one and the feasibility tests (a planned asset that cannot be funded or financed is 'no', never 'tight') */
    const feas = feasible(S, pl, out, true);
    out.feas = feas;
    const RK = { yes: 0, tight: 1, no: 2 };
    if (RK[feas.verdict] > RK[out.status]) {
      const wasNo = out.status === 'no';
      out.status = feas.verdict;
      if (!wasNo) out.headline = feas.headline;
    }
    const lead = feas.reasons
      .filter((x) => x.asset || /^p-(funding|cltv|concentration|earners)$/.test(x.id))
      .map((x) => ({ sev: x.sev, text: x.text, short: x.short }));
    /* D4-10: the debt-to-income limit is ONE message. The portfolio row ('Lenders may decline ... (limit N%)') and each planned asset's 'debt-to-income reaches N% with this loan (limit N%)' row are the same root cause, so they merge into one row that names the assets (Austin: the 40% message showed twice on one screen). */
    const dtiAsset = /debt-to-income reaches \d+% with this loan \(limit \d+%\)/,
      dtiRows = lead.filter((x) => dtiAsset.test(x.text)),
      lead2 = lead.filter((x) => !dtiAsset.test(x.text));
    if (dtiRows.length) {
      const names = dtiRows.map((x) => x.text.split(' - ')[0]),
        namesTxt = names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : ''),
        anyBad = dtiRows.some((x) => x.sev === 'bad'),
        gi = out.reasons.findIndex((x) => /^Lenders may decline/.test(x.text));
      if (gi >= 0) {
        out.reasons[gi] = Object.assign({}, out.reasons[gi], {
          sev: anyBad ? 'bad' : out.reasons[gi].sev,
          text: out.reasons[gi].text.replace(/\.$/, '') + '. Loans that close over it: ' + namesTxt + '.',
        });
      } else {
        const peak = Math.max.apply(null, dtiRows.map((x) => +/reaches (\d+)%/.exec(x.text)[1])),
          lim = /\(limit (\d+)%\)/.exec(dtiRows[0].text)[1];
        lead2.push({
          sev: anyBad ? 'bad' : dtiRows[0].sev,
          text: 'Debt-to-income reaches ' + peak + '% with ' + (names.length === 1 ? 'this loan' : 'these loans') + ' (limit ' + lim + '%): ' + namesTxt + '.',
          short: dtiRows[0].short,
        });
      }
    }
    out.reasons = lead2.concat(out.reasons);
    const topAsset =
      feas.reasons.find((x) => x.asset && x.sev === 'bad') || feas.reasons.find((x) => x.asset);
    if (topAsset) {
      const sf = shortfall(S, pl, out, topAsset.asset);
      if (sf) sf.changes.slice(0, 2).forEach((c) => out.fixes.push(c.text + '.'));
    }
    return real ? finToday(S, out, pl) : out;
  }
  /* a finance result in today's dollars: every money series is divided by the factor of its own month; an amount that belongs to one month (lowest cash, cash needed, ...) by that month's factor */
  const FN_K = [
    'dep',
    'taxable',
    'gm',
    'income',
    'portfolio',
    'portTax',
    'extra',
    'living',
    'debts',
    'veh',
    'oneTime',
    'capitalIn',
    'jobSplit',
    'jobSurplus',
    'outsideCall',
    'saleTax',
    'interest',
    'net',
    'liquid',
    'total',
    'reserve',
    'burn',
    'toLoans',
    'toLoansJob',
    'ahead',
  ];
  function finToday(S, f, pl) {
    const T = f.T,
      d = (m) => dfac(S, Math.min(T, m)),
      k = f.kpis,
      pe = k.planEnd.month,
      p = S.p;
    FN_K.forEach((n) => {
      f.series[n] = f.series[n].map((v, t) => v / d(t));
    });
    f.calls = f.calls.map((c) => Object.assign({}, c, { amount: c.amount / d(c.month) }));
    Object.keys(f.saleInfo).forEach((id) => {
      f.saleInfo[id] = scaleKeys(
        f.saleInfo[id],
        ['gain', 'dep', 'tax', 'ltcg', 'rec1250', 'ordinary', 'niit', 'state'],
        d(pl.exits[id].month),
      );
    });
    const R = f.series,
      cap = p.capital.reduce((a, x) => a + x.amount / d(x.month), 0),
      tot = k.totalOutside / d(T);
    Object.assign(k, {
      planEnd: {
        month: pe,
        cfBefore: R.portfolio[pe],
        tax: R.portTax[pe],
        cfAfter: R.portfolio[pe] - R.portTax[pe],
        net: R.net[pe],
      },
      managerCost0: R.gm[0],
      managerCostMax: Math.max.apply(null, R.gm),
      takeHome: R.income[0],
      portfolioAfterTax: R.portfolio[0] - R.portTax[0],
      extra: R.extra[0],
      living: R.living[0],
      debts: R.debts[0],
      vehicles: R.veh[0],
      net0: R.net[0],
      worstNet: Math.min.apply(null, R.net),
      jobSurplus0: R.jobSurplus[0],
      jobSplit0: R.jobSplit[0],
      jobSurplusMax: Math.max.apply(null, R.jobSurplus),
      reserveTarget0: R.reserve[0],
      totalOutside: tot,
      capitalTotal: cap,
      savingsUsed: Math.min(p.cash, tot),
      gap: Math.max(0, tot - p.cash - cap),
    });
    return f;
  }

  /* Can the lenders carry this purchase? Debt-to-income (including your own rent or mortgage) in the month the trust buys the asset. Assets owned today have nothing to afford. */
  function afford(S, h, pl, fe) {
    pl = pl || plan(S);
    if (fe && h && fe.assets && fe.assets[h.id]) {
      const A =
        fe.assets[
          h.id
        ]; /* the full can-I-buy-this result: the verdict, its kind (nofund / nolender / nocashflow) and the one short clause */
      const cls = A.verdict === 'no' ? 'bad' : A.verdict === 'tight' ? 'warn' : 'ok',
        b = afford(S, h, pl);
      return Object.assign({}, b, {
        cls,
        verdict: A.verdict,
        kind: A.kind,
        short: A.short,
        criteria: A.criteria,
        txt: cls === 'ok' ? '✓ Afford' : cls === 'warn' ? '△ Tight' : '✗ Short',
        why: A.top ? A.top.text : b.why,
      });
    }
    if (!h || h.status === 'owned') return { cls: 'na', txt: 'Owned', why: 'You already own this one.' };
    const m = pl.purchase[h.id];
    if (!isFinite(m))
      return {
        cls: 'bad',
        txt: '✗ Not reachable',
        why: 'The trust (all the assets before it) cannot fund this within 50 years.',
      };
    const dti = pl.series.dti[Math.min(pl.T, m)],
      lim = S.g.dti;
    if (dti >= 999)
      return { cls: 'bad', dti, txt: '✗ Short', why: 'No qualifying income is set (see Settings).' };
    const cls = dti <= lim * 0.8 ? 'ok' : dti <= lim ? 'warn' : 'bad';
    return {
      cls,
      dti,
      txt: cls === 'ok' ? '✓ Afford' : cls === 'warn' ? '△ Tight' : '✗ Short',
      why:
        'Debt-to-income ' +
        dti.toFixed(0) +
        '% (including your own rent or mortgage) vs ' +
        lim +
        '% limit when ' +
        h.addr +
        ' closes.',
    };
  }
  /* ---------- D4-6: red cash flow jumps. A JUMP is a month where the monthly left-over cash flow (finance series 'net', the number the Finances 'Your month' card shows) drops from the month before by at least JUMP.pct percent of that month's size AND at least JUMP.min dollars. Chosen from the sample plan: the typical month-to-month dip is about $250, the ones that matter (a purchase's new payment, a sale, a job ending) are 13% to 22% of that month's cash flow and $290 and up; growth-driven dips of a few thousand dollars on a multi-million cash flow (0.6% or less) are not jumps. Adjacent flagged months merge into one jump. Only differences of existing series: no new money math. The reason names the series that fell the most (and the asset bought or sold that month when there is one). ---------- */
  const JUMP = { pct: 10, min: 200, max: 6 };
  function cashFlowJumps(S, pl, f) {
    const R = f && f.series;
    if (!R || !R.net) return [];
    const T = Math.min(f.T, R.net.length - 1),
      comp = (t) => ({
        income: R.income[t],
        port: R.portfolio[t] - R.portTax[t],
        mgr: -R.gm[t],
        extra: -R.extra[t],
        living: -R.living[t],
        debts: -R.debts[t] - (R.veh ? R.veh[t] : 0),
      }),
      out = [];
    const raw = [];
    for (let t = 1; t <= T; t++) {
      const drop = R.net[t - 1] - R.net[t];
      if (drop >= JUMP.min && drop >= (JUMP.pct / 100) * Math.max(Math.abs(R.net[t - 1]), 1)) raw.push(t);
    }
    for (let i = 0; i < raw.length; ) {
      let j = i;
      while (j + 1 < raw.length && raw[j + 1] === raw[j] + 1) j++;
      const t0 = raw[i],
        t1 = raw[j],
        a = comp(t0 - 1),
        b = comp(t1),
        d = {};
      Object.keys(a).forEach((k) => (d[k] = b[k] - a[k]));
      const worst = Object.keys(d).reduce((x, k) => (d[k] < d[x] ? k : x), 'income'),
        bought = (S.houses || []).filter((h) => pl.purchase && pl.purchase[h.id] >= t0 && pl.purchase[h.id] <= t1).map((h) => h.addr || 'a planned asset'),
        sold = (S.houses || []).filter((h) => pl.exits && pl.exits[h.id] && pl.exits[h.id].month >= t0 && pl.exits[h.id].month <= t1).map((h) => h.addr || 'an asset');
      const why =
        worst === 'port'
          ? bought.length
            ? 'you buy ' + bought.slice(0, 2).join(' and ') + ' and its loan payment starts'
            : sold.length
              ? sold.slice(0, 2).join(' and ') + ' is sold, so its rent stops'
              : 'rent or loan payments change (a rent step, a loan payment or a refinance)'
          : worst === 'income'
            ? 'your job pay drops or a job ends'
            : worst === 'mgr'
              ? 'manager pay goes up'
              : worst === 'extra'
                ? 'your extra loan payments go up'
                : worst === 'living'
                  ? 'your living costs go up'
                  : 'your debt or vehicle payments go up';
      out.push({ month: t0, last: t1, from: R.net[t0 - 1], to: R.net[t1], drop: R.net[t0 - 1] - R.net[t1], pct: (100 * (R.net[t0 - 1] - R.net[t1])) / Math.max(Math.abs(R.net[t0 - 1]), 1), cause: worst, why });
      i = j + 1;
    }
    return out;
  }
  /* B1: cash-out refinance what-if (the Timeline page). PURE: it reads the plan the engine built and never changes the portfolio or the plan.
     cashOutRefi(S, id, o): month (months from today; default = purchase month + 6 'seasoning', or 6 for an owned asset), ltv % of the value at that month (75), rate % (Settings refinance rate), term months (Settings refinance term), costPct % of the new loan (2), reinvest (true = the cash goes into the next planned purchase's down payment).
     proceeds = new loan - payoff - costs. The monthly payment after is the level payment on the new loan. The cash flow change is the asset's own cash flow (income - loan payment - interest-only HELOC interest - mortgage insurance), before and after.
     next = the next planned purchase after the refinance month: its month in the plan (monthBefore) and its month after (monthAfter), from a REAL re-run of plan() on a copy with the refinance applied (the same record Apply writes); 'later' = it would slip. Without reinvesting, or for a loan with mortgage insurance, the next purchase is shown unchanged (estimated true).
     unlocked = the extra money for the next purchase: the plan funds purchases from borrowing room (cap% x (1 - appraisal cut) x value - debt, per asset) plus cash, and a refinance turns room into cash and costs money, so it only adds money above what the line already allowed. */
  function cashOutRefi(S, id, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id),
      pl = o._pl || plan(S);
    if (!h) return { ok: false, reason: 'No such asset.' };
    if (h.cashOut) return { ok: false, applied: true, reason: 'A cash-out refinance is already applied to this asset. Undo it first to try another.' };
    const owned = h.status === 'owned',
      p0 = owned ? 0 : pl.purchase[id];
    if (!isFinite(p0)) return { ok: false, reason: 'This asset is not bought in the plan, so there is nothing to refinance yet.' };
    const month = Math.max(0, Math.round(o.month != null && isFinite(+o.month) ? +o.month : p0 + 6)),
      num = (v, d) => (v != null && v !== '' && isFinite(+v) ? +v : d),
      cap = coCapOf(S, h) /* INT3 (E-INT3-5): a business may not cash out above Settings > Max loan vs value (business); Infinity for real estate */,
      ltv = num(o.ltv, Math.min(75, cap)),
      rate = num(o.rate, refiRateOf(S, h)),
      term = Math.max(1, Math.round(num(o.term, refiTermOf(S, h)))),
      costPct = num(o.costPct, 2),
      reinvest = o.reinvest !== false;
    if (month < p0 || month > pl.T) return { ok: false, reason: 'The refinance month is outside the time this asset is owned in the plan.', month };
    const a = pl.assetsAt(month).find((x) => x.id === id);
    if (!a) return { ok: false, reason: 'This asset is not owned in that month (sold or merged).', month };
    const value = a.value,
      payoff = pl.balAt(id, month),
      newLoan = (ltv / 100) * value,
      costs = (costPct / 100) * newLoan,
      proceeds = newLoan - payoff - costs,
      i = rate / 1200,
      newPay = amort(newLoan, i, term),
      cfBefore = a.cf,
      oldPay = a.income - a.cf, /* the loan payment and interest-only line interest the plan charges this asset this month */
      cfAfter = cfBefore + oldPay - newPay,
      overCap = ltv > cap + 1e-9,
      r = { ok: proceeds > 0 && !overCap, id, month, ltv, cap: isFinite(cap) ? cap : null, overCap, rate, term, costPct, reinvest, value, payoff, newLoan, costs, proceeds, oldPay, newPay, cfBefore, cfAfter, cfDelta: cfAfter - cfBefore, next: null };
    if (overCap) {
      r.reason = 'A new loan of ' + ltv + '% of the value is more than your limit of ' + cap + '% for a business (Settings: Max loan vs value (business)).';
    } else if (!(proceeds > 0)) {
      r.reason = 'At ' + ltv + '% of the value the new loan (' + Math.round(newLoan) + ') does not repay the old loan (' + Math.round(payoff) + ') and the costs, so no cash comes out.';
    }
    /* The plan funds each purchase from the pool: borrowing room (cap% x (1 - appraisal cut) x value - debt, per asset, never below 0) plus cash. A cash-out refinance turns room into cash (the debt goes up by the same amount) and costs money,
       so it only adds money for the next purchase when the new loan is above what the line already allowed: unlocked = cash kept for the next purchase + (room after - room before). Room after is floored at 0 like the plan's. */
    const capLine = (capOf(S, h) / 100) * (1 - S.g.haircut / 100) * value - (h.liens || 0),
      roomBefore = Math.max(0, capLine - payoff),
      roomAfter = Math.max(0, capLine - newLoan);
    r.roomBefore = roomBefore;
    r.roomAfter = roomAfter;
    r.unlocked = (r.ok && reinvest ? proceeds : 0) + roomAfter - roomBefore;
    /* the next planned purchase after the refinance month, in the plan's buy order */
    let nx = null;
    S.houses.forEach((x) => {
      const p = x.status === 'owned' ? -1 : pl.purchase[x.id];
      if (x.id !== id && isFinite(p) && p > month && (!nx || p < pl.purchase[nx.id])) nx = x;
    });
    if (nx && !o.light) {
      const before = pl.purchase[nx.id],
        tr = pl.trust && pl.trust[nx.id],
        D = tr && isFinite(tr.need) ? tr.need : need(S, nx);
      let after = before;
      /* the REAL effect: the plan is re-run on a COPY with the refinance applied (the same record Apply writes). Only when the cash is reinvested and the refinance can be applied; otherwise the next purchase is unchanged. */
      r.estimated = false;
      if (r.ok && reinvest && !((h.mipAnn || 0) > 0) && month - p0 >= 1) {
        const C = cloneS(S);
        C.houses.find((x) => x.id === id).cashOut = { after: month - p0, ltv, rate, term, costPct };
        const q = plan(C);
        if (isFinite(q.purchase[nx.id])) after = q.purchase[nx.id];
        else r.next = { id: nx.id, name: nx.addr || 'Next asset', monthBefore: before, monthAfter: before, monthsEarlier: 0, later: true, notBought: true, cashNeeded: D };
      } else r.estimated = true;
      if (!r.next) r.next = { id: nx.id, name: nx.addr || 'Next asset', monthBefore: before, monthAfter: after, monthsEarlier: before - after, later: after > before, cashNeeded: D };
    }
    return r;
  }
  /* BRRRR ranking: for every asset the plan buys, a cash-out refinance at its own refinance month (purchase + seasoning, default 6) and the return on the cash that stays in the deal.
     invested = cash put in (down payment + closing costs + rehab not in the loan); cashLeft = max(0, invested - proceeds); coc = annual cash flow after the refinance / cashLeft (Infinity when no cash is left in: all of it came back).
     Sorted best first: all-cash-back deals first (more cash out first), then by return; assets that cannot cash out come last. */
  function rankRefi(S, o) {
    o = o || {};
    const pl = o._pl || plan(S),
      season = o.seasoning != null && isFinite(+o.seasoning) ? Math.max(0, Math.round(+o.seasoning)) : 6,
      rows = [];
    S.houses.forEach((h) => {
      const owned = h.status === 'owned',
        p0 = owned ? 0 : pl.purchase[h.id];
      if (!isFinite(p0)) return;
      const month = owned ? Math.max(0, o.month != null && isFinite(+o.month) ? +o.month : 0) : p0 + season,
        r = cashOutRefi(S, h.id, Object.assign({}, o, { month, _pl: pl, light: true })),
        v = view(S, h),
        invested = v.invested + (h.finCapex ? 0 : +h.capex || 0),
        row = { id: h.id, name: h.addr || 'Untitled asset', month, ltv: r.ltv, ok: !!r.ok, invested, proceeds: r.proceeds, cashLeft: null, coc: -Infinity, cfAfter: r.cfAfter, reason: r.reason || '' };
      if (r.ok) {
        row.cashLeft = Math.max(0, invested - r.proceeds);
        row.coc = row.cashLeft > 0.005 ? ((r.cfAfter * 12) / row.cashLeft) * 100 : Infinity;
      }
      rows.push(row);
    });
    rows.sort((x, y) => (x.ok !== y.ok ? (x.ok ? -1 : 1) : x.coc === y.coc ? y.proceeds - x.proceeds : y.coc - x.coc));
    rows.forEach((x, i) => (x.rank = i + 1));
    return rows;
  }
  /* APPLY: the record that goes on the asset (h.cashOut), checked, plus what the plan really does with it. PURE: it runs plan() on a COPY with the record set and compares the two plans; the caller writes `cashOut` onto the asset (and removes it again to undo).
     before / after = the real plan's next purchase month, the asset's loan payment and cash flow in the refinance month, planned net worth at the plan's end and the number of bought assets. Not allowed (ok false, reason): no cash comes out; the loan has mortgage insurance (FHA / VA fees are not modelled after a refinance); the cash is not reinvested (the plan has no place to keep it); already applied. */
  function applyCashOut(S, id, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id),
      r = cashOutRefi(S, id, o);
    if (!h) return { ok: false, reason: 'No such asset.' };
    if (r.applied) return r;
    if (!r.ok) return { ok: false, reason: r.reason || 'No cash comes out.', what: r };
    if (r.reinvest === false) return { ok: false, reason: 'Switch on "Cash goes to the next down payment": the plan has no other place to keep the cash.', what: r };
    if ((h.mipAnn || 0) > 0) return { ok: false, reason: 'This loan carries mortgage insurance (FHA). The plan does not model a cash-out refinance of it.', what: r };
    const pl = plan(S),
      start = h.status === 'owned' ? 0 : pl.purchase[id],
      cashOut = { after: r.month - start, ltv: r.ltv, rate: r.rate, term: r.term, costPct: r.costPct };
    if (!(cashOut.after >= 1)) return { ok: false, reason: 'Refinance at least 1 month after the purchase.', what: r };
    const C = cloneS(S);
    C.houses.find((x) => x.id === id).cashOut = cashOut;
    const q = plan(C),
      at = (p, m) => p.assetsAt(m).find((x) => x.id === id) || { cf: NaN, payment: NaN },
      nxt = r.next ? r.next.id : null,
      sum = (p) => ({ nextMonth: nxt ? p.purchase[nxt] : null, cf: at(p, r.month).cf, nw: p.series.nw[p.planM], bought: S.houses.filter((x) => isFinite(p.purchase[x.id]) || x.status === 'owned').length });
    return { ok: true, cashOut, what: r, before: sum(pl), after: sum(q) };
  }
  /* REFI1 (Austin, 2026-12-13): the Refinances page. "an overview of the refinances that they'll need to perform throughout the plan ... an explanation as to how the refinance would work, ... allow them to choose the refinance method ...
     closely linked to the upcoming finance feature."
     refiOverview(S, o) is PURE: it reads the plan and never changes S. o.planOf(S) = the plan function to use (the app passes its own, so figures are in the unit the app shows); default plan.
       events  every refinance the plan does, in month order.
               kind 'due'     = a loan that comes due with a balance left (an interest-only period, a balloon or a line's draw period ends). The plan must refinance it in that month.
                                method 'rateterm' (the default, what the plan has always done: the balance rolls into a new level-payment loan at the asset's refinance rate and term, no cash out)
                                or 'cashout' (h.cashOut is set for that same month: a new loan at ltv % of the value pays the old one off, costs are paid and the rest goes to the plan's cash).
                                options.rateterm / options.cashout = what each method does in that month, with ok false and a reason when it is not possible.
               kind 'cashout' = an optional cash-out refinance the user planned (here or on the Timeline) in a month the loan is not due.
       later   loans that come due after the plan ends (or after the asset is sold): listed, not refinanced in the plan.
       pulls   every purchase the plan pays for partly by borrowing against the properties it already holds (the trust's line). method 'line' (the default, what the plan has
               always done: a draw on the line at the Settings line rate) or 'cashout' (a cash-out refinance of one property it holds, h.cashOut with for = the purchase's id, in the
               purchase month: the cash goes to the plan's cash and the purchase uses it before it draws on the line). options.line / options.cashout, measured on the plan
               without any of these funding refinances (so the row stays put when one is chosen).
       ideas   assets that could cash out and have no refinance planned (rankRefi, best return on the cash left in first).
       line    the plan's borrowing against its properties for down payments (the credit line): rate, balance now, highest balance and when.
       moves   every money movement of every refinance as a planned transfer record { id, month, from, to, amount, kind, assetId, status: 'planned', account } in the
               shape the money accounts (finance) feature uses for a transfer; account null = the plan's cash. See prototype/agents/playbook/refi-finance-link.md.
       sum     counts and totals. */
  const REFI_LTV = 75, /* the default new loan for a cash-out refinance, % of the value (same as the Timeline what-if) */
    REFI_COST = 2, /* its closing costs, % of the new loan (same as the Timeline what-if) */
    REFI_SEASON = 6; /* months a property is held before a lender does a cash-out refinance on it (conventional: 6 months on title; the Timeline default) */
  const REFI_METHODS = {
    rateterm: { id: 'rateterm', name: 'Rate and term', short: 'Keep the same balance, get a new rate and term. No cash comes out.' },
    cashout: { id: 'cashout', name: 'Cash-out', short: 'Borrow more than you owe. The new loan pays off the old one and the rest comes to you as cash.' },
    line: { id: 'line', name: 'Line of credit', short: 'Draw what you need from a line secured by your properties. You pay interest on what you drew and pay it down when cash comes in.' },
  };
  /* INT3 (E-INT3-5): the default new loan of a cash-out: REFI_LTV, but never above a business's lender cap (Settings: Max loan vs value (business), default 50%) */
  const refiLtvOf = (S, h) => Math.min(REFI_LTV, coCapOf(S, h));
  /* INT5 (E-INT5-1): the stored cash-out records the plan skips because they ask for more than the business limit (the same test as the plan, 50-plan.js B1), so every page
     that shows the plan can name them: [{ id, name, ltv (asked), cap (the limit used) }]. Read only; the plan numbers do not change. */
  const coOverCap = (S) =>
    (S.houses || [])
      .filter((h) => h.cashOut && +h.cashOut.ltv > coCapOf(S, h) + 1e-9)
      .map((h) => ({ id: h.id, name: h.addr || 'Untitled asset', ltv: +h.cashOut.ltv, cap: coCapOf(S, h) }));
  /* months of payment savings that pay back the closing costs; null = never (the payment does not go down) */
  const refiBreakEven = (costs, saving) => (isFinite(saving) && saving > 0.005 && isFinite(costs) ? Math.max(0, Math.ceil(costs / saving - 1e-9)) : null);
  /* why a loan comes due: a line of credit's draw period ends, an interest-only period ends, or a balloon is due */
  const refiWhy = (h) => (h.loanId === 'heloc' ? 'draw' : h.io ? 'io' : 'balloon');
  const REFI_WHY = { draw: 'The draw period of the line ends', io: 'The interest-only period ends', balloon: 'The balloon payment comes due' };
  function refiOverview(S, o) {
    o = o || {};
    const planOf = typeof o.planOf === 'function' ? o.planOf : plan,
      pl = o._pl || planOf(S),
      at = (p, id, t) => (t >= 0 && t <= p.T ? p.assetsAt(t).find((x) => x.id === id) : null) || null,
      events = [],
      later = [],
      moves = [];
    /* the plan without one asset's cash-out record (so both methods are measured from the same starting point); memoised per asset */
    const without = {};
    const noCo = (id) => {
      if (!without[id]) {
        const C = cloneS(S);
        delete C.houses.find((x) => x.id === id).cashOut;
        without[id] = { S: C, pl: planOf(C) };
      }
      return without[id];
    };
    const startOf = (h) => (h.status === 'owned' ? 0 : pl.purchase[h.id]);
    S.houses.forEach((h) => {
      const p0 = startOf(h);
      if (!isFinite(p0)) return; /* not bought in the plan: nothing to refinance */
      const name = h.addr || 'Untitled asset',
        co = h.cashOut && isFinite(+h.cashOut.after) ? h.cashOut : null,
        coAge = co ? Math.round(+co.after) : null,
        B0 = balToday(h),
        m0 = matOf(h),
        dueAge = m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : null,
        coDue = co && dueAge !== null && coAge === dueAge;
      /* 1. the loan comes due (and was not already replaced by an earlier cash-out) */
      if (dueAge !== null && !(co && coAge < dueAge)) {
        const t = p0 + dueAge,
          ends = [pl.sellAt && pl.sellAt[h.id], pl.mergeAt && pl.mergeAt[h.id]].filter((x) => isFinite(x)),
          exit = ends.length ? Math.min(...ends) : null; /* sold or merged before the loan comes due: no refinance */
        if (t > pl.T || (exit !== null && exit <= t)) later.push({ id: h.id, name, month: t, why: refiWhy(h), sold: exit !== null && exit <= t });
        else {
          const B = co ? noCo(h.id) : { S, pl },
            a = at(B.pl, h.id, t),
            prev = at(B.pl, h.id, t - 1),
            balance = B.pl.balAt(h.id, t);
          if (a && balance > 0.005) {
            const rate = refiRateOf(S, h),
              term = refiTermOf(S, h),
              payBefore = prev ? prev.income - prev.cf : NaN,
              payRT = a.income - a.cf,
              /* INT3 (E-INT3-5): rate and term now shows its closing costs (REFI_COST % of the new loan, the same estimate as a cash-out) and the months to earn them back.
                 The plan still rolls the balance over with no costs (REFI1 default), so these costs are an estimate shown on the page (inPlan false), not charged in the plan. */
              rtCosts = (REFI_COST / 100) * balance,
              rt = { method: 'rateterm', ok: true, newLoan: balance, costs: rtCosts, costPct: REFI_COST, inPlan: false, cash: 0, rate, term, newPay: amort(balance, rate / 1200, term), payAfter: payRT, cfAfter: a.cf, saving: payBefore - payRT, breakEven: refiBreakEven(rtCosts, payBefore - payRT) },
              ltv = coDue ? +co.ltv : refiLtvOf(S, h),
              cr = cashOutRefi(B.S, h.id, { month: t, ltv, rate: coDue ? +co.rate : rate, term: coDue ? +co.term : term, costPct: coDue ? +co.costPct : REFI_COST, _pl: B.pl, light: true }),
              cx = { method: 'cashout', ok: !!cr.ok, ltv, newLoan: cr.newLoan, costs: cr.costs, cash: cr.ok ? cr.proceeds : 0, rate: cr.rate, term: cr.term, newPay: cr.newPay, payAfter: cr.ok ? payRT - cr.oldPay + cr.newPay : NaN, cfAfter: cr.ok ? cr.cfAfter : NaN, reason: cr.reason || '' };
            cx.saving = cx.ok ? payBefore - cx.payAfter : NaN;
            cx.breakEven = cx.ok ? refiBreakEven(cx.costs, cx.saving) : null;
            if (cx.ok && (h.mipAnn || 0) > 0) Object.assign(cx, { ok: false, reason: 'This loan carries mortgage insurance (FHA). The plan does not model a cash-out refinance of it.' });
            if (cx.ok && dueAge < 1) Object.assign(cx, { ok: false, reason: 'The loan comes due this month, too soon to plan a cash-out refinance here.' });
            const method = coDue ? 'cashout' : 'rateterm',
              ev = {
                kind: 'due',
                id: h.id,
                name,
                type: h.type || 'house',
                month: t,
                age: dueAge,
                why: refiWhy(h),
                whyText: REFI_WHY[refiWhy(h)],
                loanName: (loanById(h.loanId) || {}).name || (h.io ? 'Interest-only loan' : 'Loan with a balloon'),
                rateBefore: +h.rate || 0,
                balance,
                value: a.value,
                ltvNow: a.value > 0 ? (balance / a.value) * 100 : NaN,
                payBefore,
                cfBefore: prev ? prev.cf : NaN,
                method,
                options: { rateterm: rt, cashout: cx },
                laterCashOut: co && coAge > dueAge ? p0 + coAge : null /* a cash-out planned after this month stays planned */,
              };
            ev.chosen = ev.options[method];
            events.push(ev);
          }
        }
      }
      /* 2. an optional cash-out refinance in a month the loan is not due */
      if (co && !coDue) {
        const t = p0 + coAge,
          B = noCo(h.id),
          cr = cashOutRefi(B.S, h.id, { month: t, ltv: +co.ltv, rate: +co.rate, term: +co.term, costPct: +co.costPct, _pl: B.pl, light: true });
        events.push({
          kind: 'cashout',
          id: h.id,
          name,
          type: h.type || 'house',
          month: t,
          age: coAge,
          ltv: +co.ltv,
          rate: +co.rate,
          term: +co.term,
          costPct: +co.costPct,
          ok: !!cr.ok,
          value: cr.value,
          balance: cr.payoff,
          newLoan: cr.newLoan,
          costs: cr.costs,
          cash: cr.ok ? cr.proceeds : 0,
          payBefore: cr.oldPay,
          newPay: cr.newPay,
          cfBefore: cr.cfBefore,
          cfAfter: cr.cfAfter,
          reason: cr.reason || '',
          overCap: !!cr.overCap /* INT5: refused for the business limit (the page links to Settings) */,
          method: 'cashout',
          replacesDue: dueAge !== null && coAge < dueAge ? p0 + dueAge : null /* the loan would have come due later; the cash-out replaces it first */,
          for: typeof co.for === 'string' && co.for ? co.for : null /* a cash-out that pays for a purchase (chosen in pulls) */,
          forName: typeof co.for === 'string' && co.for ? ((S.houses.find((x) => x.id === co.for) || {}).addr || 'a planned asset') : null,
        });
      }
    });
    events.sort((x, y) => x.month - y.month || (x.name < y.name ? -1 : 1));
    later.sort((x, y) => x.month - y.month);
    /* money movements as planned transfer records (one place for the money accounts feature to read them) */
    events.forEach((e, i) => {
      const c = e.kind === 'due' ? e.chosen : e,
        base = 'refi-' + e.id + '-' + e.month,
        lender = 'Lender of ' + e.name;
      if (!(c.newLoan > 0)) return;
      moves.push({ id: base + '-payoff', month: e.month, kind: 'refi-payoff', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'lender', name: lender }, amount: e.balance, status: 'planned', account: null });
      if (c.costs > 0.5 && c.inPlan !== false) moves.push({ id: base + '-costs', month: e.month, kind: 'refi-costs', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'costs', name: 'Closing costs' }, amount: c.costs, status: 'planned', account: null });
      if (c.cash > 0.5) moves.push({ id: base + '-cash', month: e.month, kind: 'refi-cash', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'account', name: "Your plan's cash" }, amount: c.cash, status: 'planned', account: null });
    });
    const pulls = refiPulls(S, pl, planOf);
    pulls.forEach((u) => {
      if (u.method === 'line' && u.options.line.amount > 0.5)
        moves.push({ id: 'line-' + u.id + '-' + u.month, month: u.month, kind: 'line-draw', assetId: u.id, from: { kind: 'lender', name: 'Your credit line' }, to: { kind: 'purchase', name: 'Down payment for ' + u.name }, amount: u.options.line.amount, status: 'planned', account: null });
    });
    moves.sort((x, y) => x.month - y.month);
    /* ideas: assets that could cash out, best return on the cash left in first; none with a refinance already planned, none with mortgage insurance */
    const ideas = o.ideas === false
      ? []
      : rankRefi(S, { _pl: pl }) /* INT3: each asset at REFI_LTV or its lender cap, whichever is lower */
          .filter((x) => x.ok && !(S.houses.find((h) => h.id === x.id) || {}).cashOut && !((S.houses.find((h) => h.id === x.id) || {}).mipAnn > 0))
          .slice(0, o.ideaN || 5);
    /* the credit line: the plan borrows against its properties for down payments (the part of each asset's debt that is not its own loan or liens) */
    const T = Math.min(pl.T, pl.planM),
      lineAt = (t) =>
        pl.assetsAt(t).reduce((s, a) => {
          if (/^__/.test(a.id)) return s;
          const h = S.houses.find((x) => x.id === a.id);
          return s + Math.max(0, (a.debt || 0) - pl.balAt(a.id, t) - ((h && h.liens) || 0));
        }, 0);
    let peak = 0,
      peakM = 0;
    const step = Math.max(1, Math.ceil(T / 240));
    for (let t = 0; t <= T; t += step) {
      const v = lineAt(t);
      if (v > peak + 0.5) {
        peak = v;
        peakM = t;
      }
    }
    const line = { rate: isFinite(+S.g.hrate) ? +S.g.hrate : GDEF.hrate, now: lineAt(0), peak, peakMonth: peakM, end: lineAt(T), cap: +S.g.cap, step };
    const due = events.filter((e) => e.kind === 'due'),
      sum = {
        count: events.length,
        due: due.length,
        cashOuts: events.filter((e) => e.method === 'cashout').length,
        pulls: pulls.length,
        pulled: pulls.reduce((a, u) => a + u.amount, 0),
        pullsCashOut: pulls.filter((u) => u.method === 'cashout').length,
        later: later.length,
        refinanced: events.reduce((s, e) => s + (e.balance || 0), 0),
        cash: events.reduce((s, e) => s + ((e.kind === 'due' ? e.chosen.cash : e.cash) || 0), 0),
        costs: events.reduce((s, e) => s + ((e.kind === 'due' ? (e.chosen.inPlan === false ? 0 : e.chosen.costs) : e.costs) || 0), 0) /* costs the plan pays (a rate and term estimate is not in it) */,
        next: events.find((e) => e.month >= 0) || null,
      };
    return { events, later, pulls, ideas, line, moves, sum, methods: REFI_METHODS, ltv: REFI_LTV, costPct: REFI_COST, seasoning: REFI_SEASON, T: pl.T, planM: pl.planM };
  }
  /* SEP1: the Refinances page over both portfolios, each measured on its own plan. The purchases that borrow, the credit line and its moves are the planned portfolio's only; the loans you already have (due, planned cash-outs, ideas) are listed beside them, each with own = true. What you own is never a source for a planned buy. With nothing owned this is refiOverview of the planned assets. */
  function refiAll(S, o) {
    o = o || {};
    const P = refiOverview(plannedOnly(S), o),
      Sr = realOnly(S);
    if (!Sr.houses.length) return P;
    const R = refiOverview(Sr, o),
      mine = (x) => Object.assign({}, x, { own: true }),
      byMonth = (a, b) => a.month - b.month,
      events = P.events.concat(R.events.map(mine)).sort(byMonth),
      due = events.filter((e) => e.kind === 'due'),
      sum = Object.assign({}, P.sum, { count: events.length, due: due.length, next: events.find((e) => e.month >= 0) || null });
    ['cashOuts', 'later', 'refinanced', 'cash', 'costs'].forEach((k) => (sum[k] = P.sum[k] + R.sum[k]));
    return Object.assign({}, P, {
      events,
      later: P.later.concat(R.later.map(mine)).sort(byMonth),
      ideas: P.ideas.concat(R.ideas.map(mine)).sort((x, y) => (x.coc === y.coc ? y.proceeds - x.proceeds : y.coc - x.coc)).slice(0, o.ideaN || 5),
      moves: P.moves.concat(R.moves.map(mine)).sort(byMonth),
      sum,
    });
  }
  /* REFI1: the record that sets a loan that comes due to a method. PURE: returns { ok, cashOut } (cashOut undefined = remove the record) or { ok: false, reason }; the caller writes it on the asset.
     'rateterm' removes a cash-out record that sits in the due month (the plan then rolls the balance over at the asset's refinance rate and term).
     'cashout' writes h.cashOut for the due month (ltv, rate, term, costPct; defaults 75%, the asset's refinance rate and term, 2%), checked with applyCashOut on a copy without the old record. */
  function refiSetMethod(S, id, method, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id);
    if (!h) return { ok: false, reason: 'No such asset.' };
    const B0 = balToday(h),
      m0 = matOf(h),
      dueAge = m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : null;
    if (dueAge === null) return { ok: false, reason: 'This loan does not come due, so there is no refinance to choose a method for.' };
    const coDue = h.cashOut && Math.round(+h.cashOut.after) === dueAge;
    if (method === 'rateterm') return { ok: true, cashOut: coDue ? undefined : h.cashOut, changed: !!coDue };
    if (method !== 'cashout') return { ok: false, reason: 'Unknown refinance method.' };
    const C = cloneS(S);
    delete C.houses.find((x) => x.id === id).cashOut;
    const hc = C.houses.find((x) => x.id === id),
      pl = plan(C),
      p0 = h.status === 'owned' ? 0 : pl.purchase[id];
    if (!isFinite(p0)) return { ok: false, reason: 'This asset is not bought in the plan.' };
    const a = applyCashOut(C, id, {
      month: p0 + dueAge,
      ltv: o.ltv != null && isFinite(+o.ltv) ? +o.ltv : refiLtvOf(C, hc),
      rate: o.rate != null && isFinite(+o.rate) ? +o.rate : refiRateOf(C, hc),
      term: o.term != null && isFinite(+o.term) ? +o.term : refiTermOf(C, hc),
      costPct: o.costPct != null && isFinite(+o.costPct) ? +o.costPct : REFI_COST,
    });
    if (!a.ok) return { ok: false, reason: a.reason };
    return { ok: true, cashOut: a.cashOut, changed: true, replaced: h.cashOut && !coDue ? h.cashOut : null, what: a };
  }
  /* REFI1: the purchases the plan pays for partly by borrowing against what it holds, and the cash-out refinance that could pay for each instead.
     Measured on the plan WITHOUT funding refinances (cash-outs with a `for`), so a row keeps its numbers when its method is switched. The best source is the held property
     (held REFI_SEASON months or more, no refinance planned on it, no mortgage insurance) whose cash-out at REFI_LTV covers the draw with the smallest drop in its cash flow;
     when none covers it, the one that brings in the most cash (the line pays the rest). */
  function refiPulls(S, pl, planOf) {
    planOf = planOf || plan;
    const fundRec = (buyId) => S.houses.find((x) => x.cashOut && x.cashOut.for === buyId) || null,
      anyFor = S.houses.some((x) => x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for);
    let Sb = S,
      pb = pl;
    if (anyFor) {
      Sb = cloneS(S);
      Sb.houses.forEach((x) => {
        if (x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for) delete x.cashOut;
      });
      pb = planOf(Sb);
    }
    const startB = (h) => (h.status === 'owned' ? 0 : pb.purchase[h.id]),
      rate = isFinite(+S.g.hrate) ? +S.g.hrate : GDEF.hrate,
      out = [];
    Sb.houses.forEach((h) => {
      if (h.status === 'owned') return;
      const t = pb.purchase[h.id],
        tr = pb.trust && pb.trust[h.id];
      if (!isFinite(t) || !tr || !(tr.draw > 0.5)) return;
      const D = tr.draw,
        cands = [];
      Sb.houses.forEach((x) => {
        const s0 = startB(x);
        if (x.id === h.id || !isFinite(s0) || t - s0 < REFI_SEASON || x.cashOut || (x.mipAnn || 0) > 0) return;
        if (!pb.assetsAt(t).some((a) => a.id === x.id)) return; /* sold or merged by then */
        const r = cashOutRefi(Sb, x.id, { month: t, ltv: refiLtvOf(Sb, x), costPct: REFI_COST, _pl: pb, light: true });
        if (r.ok) cands.push({ id: x.id, name: x.addr || 'Untitled asset', r });
      });
      const cover = cands.filter((c) => c.r.proceeds >= D - 0.5).sort((a, b) => b.r.cfDelta - a.r.cfDelta),
        best = cover[0] || cands.sort((a, b) => b.r.proceeds - a.r.proceeds)[0] || null,
        rec = fundRec(h.id),
        src = rec ? Sb.houses.find((x) => x.id === rec.id) : null;
      /* the chosen source (when one is set) measured with its own record; else the best source */
      let pick = best;
      if (rec) {
        const r = cashOutRefi(Sb, rec.id, { month: startB(src) + Math.round(rec.cashOut.after), ltv: rec.cashOut.ltv, rate: rec.cashOut.rate, term: rec.cashOut.term, costPct: rec.cashOut.costPct, _pl: pb, light: true });
        pick = { id: rec.id, name: rec.addr || 'Untitled asset', r };
      }
      const co = pick
        ? {
            method: 'cashout',
            ok: !!pick.r.ok,
            srcId: pick.id,
            srcName: pick.name,
            month: pick.r.month,
            ltv: pick.r.ltv,
            rate: pick.r.rate,
            term: pick.r.term,
            value: pick.r.value,
            payoff: pick.r.payoff,
            newLoan: pick.r.newLoan,
            costs: pick.r.costs,
            cash: pick.r.ok ? pick.r.proceeds : 0,
            covers: pick.r.ok ? Math.min(D, pick.r.proceeds) : 0,
            full: pick.r.ok && pick.r.proceeds >= D - 0.5,
            payBefore: pick.r.oldPay,
            newPay: pick.r.newPay,
            cfBefore: pick.r.cfBefore,
            cfAfter: pick.r.cfAfter,
            cands: cands.length,
            reason: pick.r.reason || '',
          }
        : { method: 'cashout', ok: false, cands: 0, reason: 'No property the plan holds by then can cash out: each needs to be held ' + REFI_SEASON + ' months, have no other refinance planned and no mortgage insurance, and be worth enough more than it owes.' };
      out.push({
        kind: 'pull',
        id: h.id,
        name: h.addr || 'Untitled asset',
        month: t,
        need: tr.need,
        amount: D,
        cashUsed: Math.max(0, (tr.need || 0) - D),
        method: rec ? 'cashout' : 'line',
        options: { line: { method: 'line', ok: true, amount: D, rate, interest: (D * rate) / 1200 }, cashout: co },
      });
    });
    out.sort((a, b) => a.month - b.month);
    return out;
  }
  /* REFI1: choose how a purchase's borrowed money is raised. PURE: returns { ok, set: [{ id, cashOut }] } (cashOut undefined = remove that asset's record); the caller writes each.
     'line' removes the funding cash-out for this purchase. 'cashout' writes a cash-out on o.src (default: the best source refiPulls picks) in the purchase month, for = the purchase's id. */
  function refiSetPull(S, buyId, method, o) {
    o = o || {};
    const old = S.houses.find((x) => x.cashOut && x.cashOut.for === buyId) || null;
    if (method === 'line') return { ok: true, set: old ? [{ id: old.id, cashOut: undefined }] : [] };
    if (method !== 'cashout') return { ok: false, reason: 'Unknown method.' };
    const u = refiPulls(S, plan(S)).find((x) => x.id === buyId);
    if (!u) return { ok: false, reason: 'This purchase does not borrow against your properties in the plan.' };
    const C = cloneS(S);
    C.houses.forEach((x) => {
      if (x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for) delete x.cashOut;
    });
    const srcId = o.src || (u.options.cashout.ok ? u.options.cashout.srcId : null),
      src = srcId && C.houses.find((x) => x.id === srcId);
    if (!src) return { ok: false, reason: u.options.cashout.reason || 'No property can cash out for this purchase.' };
    if (src.cashOut) return { ok: false, reason: (src.addr || 'That property') + ' already has a refinance planned. Undo it first.' };
    const a = applyCashOut(C, srcId, { month: u.month, ltv: o.ltv != null && isFinite(+o.ltv) ? +o.ltv : refiLtvOf(C, src), costPct: REFI_COST, rate: o.rate, term: o.term });
    if (!a.ok) return { ok: false, reason: a.reason };
    const rec = Object.assign({}, a.cashOut, { for: buyId }),
      set = [];
    if (old && old.id !== srcId) set.push({ id: old.id, cashOut: undefined });
    set.push({ id: srcId, cashOut: rec });
    return { ok: true, set, what: a };
  }
  /* ---------- CAN I BUY THIS? One test list per planned asset and one for the whole portfolio ----------
     Every criterion is { id, label, status: 'ok' | 'caution' | 'fail', measured, limit, how, hard, kind, text, short }.
     hard = a fail that makes the verdict 'no' (cannot be funded in the plan, a lender test fails, the monthly money does not carry it, a home loses money). Any other caution or fail makes it 'tight'.
     Money for the funding test is exactly what the plan uses (pl.trust: the pool's borrowing room + the cash it holds, or your savings above the cushion for the first purchase), at the month the plan buys it;
     monthly figures are in today's dollars. Nothing here is stored: it is worked out again from the live state each time it is asked for. */
  /* Cap-rate rules of thumb, ONE table (rough guides, not advice; edit here). Below low = Low, at or above good = Good, between = Okay. A business is valued on earnings, so its cap rate is 1 / the price multiple. */
  const CAP_RANGES = {
    house: { low: 5, good: 7 },
    multi: { low: 5.5, good: 7 },
    commercial: { low: 6, good: 8 },
    business: { low: 15, good: 25 },
  };
  const capKind = (h) => (h && h.type === 'house' && h.kind === 'multi' ? 'multi' : h && h.type);
  const capVerdict = (kind, cap) => {
    const r = CAP_RANGES[kind];
    if (!r || typeof cap !== 'number' || !isFinite(cap)) return null;
    return cap >= r.good ? 'good' : cap < r.low ? 'low' : 'ok';
  };
  const FEAS = {
    concCaution: 35,
    concFail: 60,
    concMin: 3,
    capMin: 4,
    vacPts: 10,
    ratePts: 2,
    dscrDefault: 1.25,
    dscrNear: 0.05,
    runCaution: 3,
    runFail: 1,
    dtiCaution: 0.85,
    pace: 0.9,
    lastsCaution: 3,
    lastsFail: 1,
    loanMax: { sba7a: 5000000 },
  };
  const fm = (n) => {
    const a = Math.abs(+n || 0);
    return '$' + (a >= 1e6 ? String(+(a / 1e6).toFixed(2)) + 'M' : Math.round(a).toLocaleString('en-US'));
  };
  const sgn = (n) => (n < -0.5 ? '−' : '') + fm(n);
  /* A3: ONE minimum DSCR per loan (a custom loan with no program uses FEAS.dscrDefault 1.25). A4: a loan you live in (FHA, VA, owner-occupied conventional) has no DSCR test at all (min 0). */
  const isFhaLoan = (id) => id === 'fha' || id === 'k203' || id === 'mfFha' || id === 'mfK203';
  const dscrMinOf = (h) => {
    if (h && h.ownerOcc) return 0;
    const l = loanById(h.loanId);
    return l || MINDSCR[h.loanId] != null ? minDscrOf(h.loanId) : FEAS.dscrDefault;
  };
  /* A3: ONE DSCR for every screen. Basis 'lender' (the default, S.g.dscrBasis): for a home or building, what a DSCR lender uses = gross monthly rent / the full payment (loan principal + interest + mortgage insurance + tax + insurance + HOA). Commercial and business assets, and basis 'noi', use income after costs / loan payment (P&I + mortgage insurance). Returns the value, the two parts, the minimum, whether it is tested, the basis and a one-line explanation. */
  const dscrBasisOf = (S) => (S && S.g && S.g.dscrBasis === 'noi' ? 'noi' : 'lender');
  /* E-RV7-12: ONE split of a pinned (buyFix) purchase's shortfall, used by every page: tr.short = need - savings above the cushion; with tr.cashAt (your cash on that date, first purchase)
     beyond = need - cashAt (short of ALL your cash), cushion = the rest (savings below your cushion), used = the cash that goes in (at most cashAt). No cashAt (pooled later asset): all of it is beyond, as before. */
  function shortSplit(tr) {
    const sh = tr && tr.fixed && tr.short > 0.5 ? tr.short : 0,
      ca = sh && typeof tr.cashAt === 'number' ? tr.cashAt : null,
      beyond = ca === null ? sh : Math.max(0, (tr.need || 0) - ca);
    return { short: sh, beyond, cushion: Math.max(0, sh - beyond), used: ca === null ? (tr && tr.savings ? tr.savings : 0) + sh : Math.min(tr.need || 0, ca), cashAt: ca };
  }
  function dscrOf(S, h) {
    const type = h.type || 'house',
      pay = payment(h) + mipMonthly(h),
      lender = dscrBasisOf(S) === 'lender' && type === 'house',
      carry = (+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0),
      num = lender ? rentIn(h) + reimbOf(h) : noiOf(S, h),
      den = lender ? pay + carry : pay,
      has = pay > 0.5,
      min = dscrMinOf(h);
    const value = has ? num / den : null;
    return {
      value,
      num,
      den,
      pay,
      min,
      tested: has && min > 0,
      basis: lender ? 'lender' : 'noi',
      line: !has
        ? 'No loan payment, so no DSCR.'
        : lender
          ? 'DSCR = rent ' + fm(num) + ' ÷ payment ' + fm(den)
          : 'DSCR = income after costs ' + fm(num) + ' ÷ payment ' + fm(den),
    };
  }
  const mkC = (id, label, status, measured, limit, how, o) =>
    Object.assign(
      { id, label, status, measured, limit, how, hard: false, kind: '', text: '', short: '' },
      o || {},
    );
  const worstOf = (cs) =>
    cs.reduce(
      (a, c) => (c.status === 'fail' ? 'fail' : c.status === 'caution' && a !== 'fail' ? 'caution' : a),
      'ok',
    );
  const FRANK = { fail: 0, caution: 1, ok: 2 },
    KRANK = { nofund: 0, nolender: 1, nocashflow: 2, '': 3 };
  const sortC = (cs) =>
    cs
      .slice()
      .sort(
        (a, b) =>
          FRANK[a.status] - FRANK[b.status] ||
          (b.hard ? 1 : 0) - (a.hard ? 1 : 0) ||
          KRANK[a.kind || ''] - KRANK[b.kind || ''],
      );
  function feasAsset(S, pl, fin, h, ctx) {
    const g = S.g,
      v = pl.V[h.id],
      tr = pl.trust[h.id],
      T = pl.T,
      planM = pl.planM,
      type = h.type || 'house',
      ok = tr.ok,
      m0 = ok ? tr.month : Infinity;
    const L = loan(h),
      pay = payment(h) + mipMonthly(h),
      noi = v.noi,
      need = tr.need,
      price = h.price,
      yrs = Math.round(planM / 12);
    const bm = ok ? m0 : tr.best ? tr.best.month : 0,
      mi2 = Math.max(0, Math.min(T, bm)),
      dfm = dfac(S, mi2),
      pa = pl.poolAt(mi2);
    let have = 0,
      room = 0,
      tcash = 0,
      sav = 0;
    const pooled = ok ? !!tr.pooled : pa.n > 0;
    if (ok) {
      have = tr.have;
      if (pooled) {
        room = tr.room;
        tcash = tr.heldCash || 0;
      } else sav = tr.have;
    } else if (tr.best) {
      have = tr.best.avail;
      if (pooled) {
        tcash = Math.min(pa.cash, have);
        room = have - tcash;
      } else sav = have;
    }
    const cashShort = Math.max(0, need - have),
      uncovered = cashShort /* what is still missing of the cash to close (not of the full price) */,
      down = downAmt(h),
      closing = (price * clPct(S, h)) / 100,
      rehab = h.finCapex || vaLater(h) ? 0 : Math.max(0, h.capex || 0) /* VA1: a planned asset's work is paid after the buy, not in the cash to close */;
    const poolCf = Math.max(0, pa.cf) / dfm,
      personal = !pooled && fin ? Math.max(0, fin.kpis.net0 || 0) : 0,
      avail = poolCf + noi + personal,
      absorb = fin
        ? Math.max(0, fin.series.net[mi2] / dfm, poolCf + personal)
        : poolCf +
          personal; /* what you can absorb if the asset earns less: your whole monthly surplus (job + portfolio - living costs, extra payments) */
    const cs = [],
      add = (c) => {
        cs.push(c);
        return c;
      };
    /* 1) funding */
    let sp = null; /* E-RV7-12: shortSplit of a pinned purchase short of cash */
    const pc = Math.round(planM * FEAS.pace);
    const how1 =
      'needs ' +
      fm(need) +
      ' (down ' +
      fm(down) +
      ' + closing ' +
      fm(closing) +
      ' (' +
      +clPct(S, h).toFixed(2) +
      '% of ' +
      fm(price) +
      ')' +
      (rehab > 0 ? ' + rehab ' + fm(rehab) : '') +
      '); can pull out ' +
      fm(have) +
      ' (' +
      (pooled ? 'room ' + fm(room) + ' + trust cash ' + fm(tcash) : 'savings above the cushion ' + fm(sav)) +
      ')' +
      (ok && m0 > 0 ? ' by ' + mAt(m0) : '') +
      (ok && tr.va && tr.va.atBuy > 0.5 ? '. Not in the cash to close: ' + timeLines(S, pl, h.id).todo : '');
    if (!ok)
      add(
        mkC(
          'funding',
          'Cash to close',
          'fail',
          fm(have) + ' of ' + fm(need),
          'needs ' + fm(need),
          how1 + ' - the plan never reaches it',
          {
            hard: true,
            kind: 'nofund',
            text: 'Not possible: needs ' + fm(need) + ', the plan never reaches it',
            short: 'Not possible - short ' + fm(cashShort),
          },
        ),
      );
    else if (m0 > planM)
      add(
        mkC('funding', 'Cash to close', 'fail', mAt(m0), 'by ' + mAt(planM), how1, {
          hard: true,
          kind: 'nofund',
          text: 'Not possible: funded only ' + inM(m0) + ', after the ' + yrs + '-year plan ends',
          short: 'Not possible - funded only ' + inM(m0),
        }),
      );
    else if (m0 > pc)
      add(
        mkC('funding', 'Cash to close', 'caution', mAt(m0), 'by ' + mAt(pc), how1, {
          kind: 'nofund',
          text: 'Late: funded only ' + inM(m0) + ', near the end of the ' + yrs + '-year plan',
          short: 'Late - funded ' + inM(m0),
        }),
      );
    else if (tr.fixed && tr.short > 0.5 && (sp = shortSplit(tr)))
      add(
        mkC('funding', 'Cash to close', 'fail', fm(have) + ' of ' + fm(need), 'needs ' + fm(need), how1 + ' - bought on your date anyway; ' + (!S.p ? fm(tr.short) + ' is not covered (add your savings in Finances to see where it would come from)' /* E-RV7-7: no Finances profile = no savings to take it from */ : sp.cashAt === null ? fm(tr.short) + ' comes out of your savings' : sp.beyond > 0.5 ? 'all ' + fm(sp.used) + ' of your cash goes in' + (sp.cushion > 0.5 ? ' (' + fm(sp.cushion) + ' of it from your cushion)' : '') + ' and ' + fm(sp.beyond) + ' is not covered by any cash you have' : fm(sp.cushion) + ' comes out of your cushion' /* E-RV7-12: never more out of savings than your cash on that date */), {
          kind: 'nofund',
          text: sp.beyond > 0.5 ? 'Bought on your date, but you are ' + fm(sp.beyond) + ' short of the cash to close' : 'Bought on your date, dipping ' + fm(sp.cushion) + ' into your cushion for the cash to close',
          short: sp.beyond > 0.5 ? 'Short ' + fm(sp.beyond) + ' on your date' : 'Dips ' + fm(sp.cushion) + ' into your cushion on your date',
        }),
      ); /* E-DATE1-10: a user-set date is kept even when the money is not there */
    else add(mkC('funding', 'Cash to close', 'ok', fm(have) + ' of ' + fm(need), 'needs ' + fm(need), how1));
    /* 2) lender tests */
    const ds = dscrOf(S, h),
      dmin = ds.min,
      hasLoan = L > 0.5 && pay > 0.5,
      dscr = hasLoan && ds.value !== null ? ds.value : Infinity;
    if (!hasLoan)
      add(mkC('dscr', 'Loan DSCR', 'ok', 'no loan', '', 'No loan on this asset, so no lender test.'));
    else if (!ds.tested)
      add(
        mkC(
          'dscr',
          'Loan DSCR',
          'ok',
          dscr.toFixed(2),
          h.ownerOcc ? 'not tested' : 'none',
          (h.ownerOcc
            ? 'You live here, so the lender qualifies you on your own income (debt-to-income), not on this asset\'s DSCR. '
            : 'This loan has no DSCR minimum. ') + ds.line,
        ),
      );
    else
      add(
        mkC(
          'dscr',
          'Loan DSCR',
          dscr < dmin - FEAS.dscrNear ? 'fail' : dscr < dmin + FEAS.dscrNear ? 'caution' : 'ok',
          dscr.toFixed(2),
          'min ' + dmin,
          ds.line + ' The ' + dmin + ' is what this loan wants.',
          {
            hard: dscr < dmin - FEAS.dscrNear,
            kind: 'nolender',
            text:
              (dscr < dmin - FEAS.dscrNear ? 'Lender rule: ' : '') +
              "the loan's DSCR is " +
              dscr.toFixed(2) +
              (dscr < dmin ? ', under the ' : ', close to the ') +
              dmin +
              ' the lender wants',
            short:
              (dscr < dmin - FEAS.dscrNear ? 'Lender rule - ' : 'Tight - ') +
              'DSCR ' +
              dscr.toFixed(2) +
              ' vs ' +
              dmin,
          },
        ),
      );
    const pre = loanById(h.loanId),
      ltv = baseAmt(h) > 0 && hasLoan ? (L / (1 + (h.mipUp || 0) / 100) / baseAmt(h)) * 100 : 0,
      ltvMax = pre && pre.dp < 100 ? 100 - pre.dp : null;
    if (ltvMax === null || !hasLoan)
      add(
        mkC(
          'ltv',
          'Loan-to-value',
          'ok',
          hasLoan ? ltv.toFixed(1) + '%' : 'no loan',
          '',
          hasLoan ? 'Custom loan: no program limit to test.' : 'No loan on this asset.',
        ),
      );
    else
      add(
        mkC(
          'ltv',
          'Loan-to-value',
          ltv > ltvMax + 0.01 ? 'fail' : 'ok',
          ltv.toFixed(1) + '%',
          'max ' + ltvMax + '%',
          'loan ' +
            fm(L) +
            ' / price ' +
            fm(baseAmt(h)) +
            ' = ' +
            ltv.toFixed(1) +
            '% vs the ' +
            ltvMax +
            '% the ' +
            pre.name +
            ' lends',
          {
            hard: ltv > ltvMax + 0.01,
            kind: 'nolender',
            text:
              'Lender rule: the loan is ' +
              ltv.toFixed(1) +
              '% of the price, over the ' +
              ltvMax +
              '% this loan lends',
            short: 'Lender rule - LTV ' + ltv.toFixed(1) + '% over ' + ltvMax + '%',
          },
        ),
      );
    if (h.ownerOcc && isMulti(h) && (h.liveUnits === null || h.liveUnits === undefined))
      add(
        mkC('live-units', 'Units you live in', 'caution', 'not set', 'tell us', 'An owner-occupied loan needs to know how many units you live in; the rent of those units is not income. Nothing is left out until you say.', {
          kind: '',
          text: 'Say how many units you live in: their rent is left out of income',
          short: 'Tight - say how many units you live in',
        }),
      );
    /* A4: FHA is for ONE home you live in at a time (HUD 4000.1: a borrower may generally hold only one FHA-insured owner-occupied loan). A warning, never a block. */
    if (isFhaLoan(h.loanId)) {
      const span = (q) => {
          const st = q.status === 'owned' ? 0 : pl.purchase[q.id];
          return isFinite(st) ? [st, q.exit === 'sell' && +q.exitMonth > 0 ? st + Math.round(+q.exitMonth) : Infinity] : null;
        },
        me = span(h),
        other = me
          ? S.houses.concat(S.realx || []).filter((q) => {
              if (q.id === h.id || !isFhaLoan(q.loanId)) return false;
              if (q.status === 'owned' && S.houses.some((x) => x.status !== 'owned' && isTwin(x, q))) return false; /* SEP1: the same home, already on this list as a planned asset */
              const o = span(q);
              return o && o[0] < me[1] && me[0] < o[1];
            })
          : [];
      if (other.length)
        add(
          mkC(
            'fha-one',
            'One FHA loan at a time',
            'caution',
            other.length + 1 + ' at once',
            'one',
            'FHA lends for one home you live in at a time; you would hold ' + (other.length + 1) + ' FHA loans together (' + other.map((q) => q.addr || 'another asset').join(', ') + ').',
            {
              kind: 'nolender',
              text: 'Warning: FHA allows one owner-occupied loan at a time and you would hold ' + (other.length + 1) + ' together',
              short: 'Tight - more than one FHA loan at once',
            },
          ),
        );
    }
    const cap = FEAS.loanMax[h.loanId];
    add(
      cap
        ? mkC(
            'loanmax',
            'Loan size limit',
            L > cap ? 'fail' : 'ok',
            fm(L),
            'max ' + fm(cap),
            'loan ' + fm(L) + ' vs the ' + fm(cap) + ' this program stops at',
            {
              hard: L > cap,
              kind: 'nolender',
              text: 'Lender rule: the loan is ' + fm(L) + ', over the ' + fm(cap) + ' limit of this program',
              short: 'Lender rule - loan over ' + fm(cap),
            },
          )
        : mkC(
            'loanmax',
            'Loan size limit',
            'ok',
            hasLoan ? fm(L) : 'no loan',
            'none',
            'This loan has no program size limit in the app.',
          ),
    );
    const dti = pl.series.dti[mi2],
      dl = g.dti;
    add(
      mkC(
        'dti',
        'Total debt-to-income',
        dti >= 999 ? 'fail' : dti > dl ? 'fail' : dti > FEAS.dtiCaution * dl ? 'caution' : 'ok',
        dti >= 999 ? 'no income' : dti.toFixed(0) + '%',
        'max ' + dl + '%',
        'all debt payments incl. this loan and your own housing / qualifying income = ' +
          (dti >= 999 ? 'no qualifying income set' : dti.toFixed(0) + '%') +
          ' ' +
          (ok ? 'when it closes' : 'at the closest month') +
          ' vs ' +
          dl +
          '%',
        {
          hard: dti > dl,
          kind: 'nolender',
          text:
            dti >= 999
              ? 'Lender rule: no qualifying income is set'
              : (dti > dl ? 'Lender rule: ' : '') +
                'debt-to-income reaches ' +
                dti.toFixed(0) +
                '% with this loan (limit ' +
                dl +
                '%)',
          short:
            dti >= 999
              ? 'Lender rule - no income set'
              : (dti > dl ? 'Lender rule - ' : 'Tight - ') + 'debt-to-income ' + dti.toFixed(0) + '%',
        },
      ),
    );
    /* 3) reserves after closing, 4) income fit */
    if (fin) {
      const tot = fin.series.total[mi2],
        rsv = fin.series.reserve[mi2],
        runw = fin.series.runway[mi2];
      /* BUY1: cash after closing, worked out the way the plan tests the purchase: savings at the buy month (cash on hand + job money saved by then) - cash to close = what is left; that left over in months of your outflow, tested against the cushion (this asset's own, else Finances) */
      const cm = cushionMonthsOf(S.p, h),
        sr = fin.series,
        outf = (sr.living[mi2] || 0) + (sr.debts[mi2] || 0) + (sr.veh ? sr.veh[mi2] || 0 : 0),
        rsvN = cm * outf,
        have0 = pooled ? null : have + (ok ? tr.rsv || 0 : rsvN),
        left = pooled || have0 === null ? tot : have0 - need,
        leftM = outf > 0.5 ? left / outf : Infinity,
        rs = left < 0 ? 'fail' : cm > 0 && left < rsvN - 0.5 ? 'caution' : 'ok';
      add(
        mkC(
          'reserve',
          'Cash after closing',
          rs,
          fm(left / dfm) + (isFinite(leftM) ? ' (' + (Math.round(leftM * 10) / 10) + ' mo of cushion)' : ''),
          cm > 0 ? 'keep ' + cm + ' mo (' + fm(rsvN / dfm) + ')' : 'not below $0',
          (pooled
            ? 'cash after closing ' + fm(left / dfm) + ' (the trust pays the purchase; your cash after it)'
            : 'savings ' + (ok ? 'at the buy month' : 'at the closest month') + ' ' + fm(have0 / dfm) + ' (cash on hand + job money saved by then) - cash to close ' + fm(need / dfm) + ' (down ' + fm(down / dfm) + ' + closing ' + fm(closing / dfm) + (rehab > 0 ? ' + rehab ' + fm(rehab / dfm) : '') + ') = ' + fm(left / dfm) + ' left') +
            '. One month of your outflow is ' + fm(outf / dfm) + ' (living costs, other debts, vehicles), so that is ' + (isFinite(leftM) ? (Math.round(leftM * 10) / 10) + ' months' : 'no limit') + ' of cushion. ' +
            (cm > 0 ? 'Your cushion is ' + cm + ' months = ' + fm(rsvN / dfm) + (rs === 'ok' ? ': covered.' : left < 0 ? ': you cannot even close.' : ': not covered.') : 'No cushion is set; it only has to stay above $0.') +
            ' The job continues and the new asset is assumed to earn nothing for this test.',
          {
            num: left / dfm,
            mo: isFinite(leftM) ? Math.round(leftM * 10) / 10 : null,
            cm,
            /* SFT1: the parts of the sum above, for the buy card's short how-line (display only; nothing here is worked out again) */
            outf: outf / dfm,
            pooled: !!pooled,
            have: pooled || have0 === null ? null : have0 / dfm,
            need: need / dfm,
            kind: 'nocashflow',
            text:
              left < 0
                ? 'Cash runs out around closing'
                : 'Cash after closing is ' + (Math.round(leftM * 10) / 10) + ' months of cushion, below the ' + cm + ' months you set',
            short: left < 0 ? 'Not possible - cash runs out at closing' : 'Tight - cash below your ' + cm + '-month cushion',
          },
        ),
      );
      add(
        mkC(
          'runway',
          'If your job income stops',
          runw < FEAS.runFail ? 'fail' : runw < FEAS.runCaution ? 'caution' : 'ok',
          isFinite(runw) ? runw.toFixed(1) + ' mo' : 'covered',
          'at least ' + FEAS.runCaution + ' mo',
          isFinite(runw)
            ? 'cash ' +
                fm(tot / dfm) +
                ' / monthly costs not covered by other income (job pay not counted) = ' +
                runw.toFixed(1) +
                ' months of runway'
            : 'rent, business and other income cover your bills without the job',
          {
            kind: 'nocashflow',
            text:
              'If your job income stopped, cash would last only ' +
              (isFinite(runw) ? runw.toFixed(1) : '0') +
              ' months',
            short: 'Tight - thin runway',
          },
        ),
      );
    }
    add(
      mkC(
        'carry',
        'Monthly: carry the payment',
        hasLoan && avail < pay - 0.5 ? 'fail' : 'ok',
        fm(avail) + '/mo',
        'needs ' + fm(pay) + '/mo',
        'payment ' +
          fm(pay) +
          '/mo; available ' +
          fm(avail) +
          '/mo = asset income ' +
          fm(noi) +
          ' + pool cash flow ' +
          fm(poolCf) +
          (personal > 0 ? ' + your monthly surplus ' + fm(personal) : ''),
        {
          hard: hasLoan && avail < pay - 0.5,
          kind: 'nocashflow',
          text:
            'Not possible: the loan payment is ' +
            fm(pay) +
            '/mo but only ' +
            fm(avail) +
            '/mo is available to carry it',
          short: 'Not possible - short ' + fm(pay - avail) + '/mo',
        },
      ),
    );
    /* 5) deal quality */
    const lose = v.cf < -0.5,
      absorbed = -v.cf <= absorb + 0.5;
    if (type === 'house' && lose && h.ownerOcc)
      add(
        mkC(
          'cashflow',
          'Cash flow after the loan',
          'caution',
          sgn(v.cf) + '/mo',
          'a warning, not a block',
          'income ' + fm(noi) + ' - payment ' + fm(pay) + ' = ' + sgn(v.cf) + '/mo. You live here, so this is your housing cost.',
          {
            kind: 'nocashflow',
            text: 'Warning: you live here and it costs ' + fm(-v.cf) + '/mo after the loan (your housing cost, not a block)',
            short: 'Tight - you pay ' + fm(-v.cf) + '/mo to live here',
          },
        ),
      );
    else if (type === 'house' && lose)
      add(
        mkC(
          'cashflow',
          'Cash flow after the loan',
          'fail',
          sgn(v.cf) + '/mo',
          'not below $0',
          'income ' + fm(noi) + ' - payment ' + fm(pay) + ' = ' + sgn(v.cf) + '/mo',
          {
            hard: true,
            kind: 'nocashflow',
            text:
              'Plan rule: a home must never lose money, and this one is ' +
              sgn(v.cf) +
              '/mo after the loan',
            short: 'Plan rule - loses ' + fm(-v.cf) + '/mo',
          },
        ),
      );
    else
      add(
        mkC(
          'cashflow',
          'Cash flow after the loan',
          lose && !absorbed ? 'caution' : 'ok',
          sgn(v.cf) + '/mo',
          type === 'house' ? 'not below $0' : 'covered by the pool',
          'income ' +
            fm(noi) +
            ' - payment ' +
            fm(pay) +
            ' = ' +
            sgn(v.cf) +
            '/mo' +
            (lose
              ? '; the pool (' + fm(absorb) + '/mo) ' + (absorbed ? 'covers it' : 'cannot cover it')
              : ''),
          {
            kind: 'nocashflow',
            text: 'The asset loses ' + fm(-v.cf) + '/mo after its loan and the pool cannot cover it',
            short: 'Tight - loses ' + fm(-v.cf) + '/mo',
          },
        ),
      );
    const capR = v.capRate;
    add(
      mkC(
        'cap',
        'Cap rate vs price',
        price > 0 && !(capR >= FEAS.capMin) ? 'caution' : 'ok',
        isFinite(capR) ? capR.toFixed(1) + '%' : '-',
        'at least ' + FEAS.capMin + '%',
        'income ' +
          fm(noi * 12) +
          '/yr / price ' +
          fm(price) +
          ' = ' +
          (isFinite(capR) ? capR.toFixed(1) : '0') +
          '% yield',
        {
          kind: 'nocashflow',
          text:
            'The price is rich: it earns only ' +
            (isFinite(capR) ? capR.toFixed(1) : '0') +
            '% a year on its price',
          short: 'Tight - low yield',
        },
      ),
    );
    const mat = matOf(h),
      rf = v.refi;
    add(
      mat > 0 && hasLoan
        ? mkC(
            'balloon',
            'Balloon / refinance',
            rf && noi < rf.payment ? 'caution' : 'ok',
            rf ? fm(rf.payment) + '/mo refi' : 'paid off',
            'income covers it',
            'due in ' +
              mat +
              ' months' +
              (rf
                ? '; the ' +
                  fm(rf.balance) +
                  ' left is refinanced at ' +
                  rf.rate +
                  '%: payment ' +
                  fm(rf.payment) +
                  '/mo vs income ' +
                  fm(noi) +
                  '/mo'
                : '; nothing is left to refinance'),
            {
              kind: 'nocashflow',
              text: 'After the loan comes due, the refinance payment is more than the income',
              short: 'Tight - refinance risk',
            },
          )
        : mkC(
            'balloon',
            'Balloon / refinance',
            'ok',
            'none',
            '',
            'No balloon: the loan pays off on schedule.',
          ),
    );
    /* 6) stress tests */
    const lossV =
        type === 'business' ? 0 : (FEAS.vacPts / 100) * (rentIn(h) + reimbOf(h)) * (1 - mgmtOf(S, h) / 100),
      cfV = v.cf - lossV,
      okV = cfV >= -0.5 || -cfV <= absorb + 0.5;
    add(
      mkC(
        'stress-vac',
        'Stress: vacancy +' + FEAS.vacPts + ' pts',
        okV ? 'ok' : 'caution',
        type === 'business' ? 'n/a' : sgn(cfV) + '/mo',
        'not below what the pool covers',
        type === 'business'
          ? 'Owner profit already is the net; no vacancy test.'
          : 'cash flow ' +
              sgn(v.cf) +
              ' - ' +
              FEAS.vacPts +
              ' pts of income ' +
              fm(lossV) +
              ' = ' +
              sgn(cfV) +
              '/mo',
        {
          kind: 'nocashflow',
          text: 'With ' + FEAS.vacPts + ' more points of vacancy it loses ' + fm(-cfV) + '/mo',
          short: 'Tight - weak if vacancy rises',
        },
      ),
    );
    const payR = hasLoan
        ? (h.io ? (L * (h.rate + FEAS.ratePts)) / 1200 : amort(L, (h.rate + FEAS.ratePts) / 1200, h.term)) +
          mipMonthly(h)
        : 0,
      cfR = noi - payR,
      okR = cfR >= -0.5 || -cfR <= absorb + 0.5;
    add(
      mkC(
        'stress-rate',
        'Stress: rate +' + FEAS.ratePts + ' pts',
        okR ? 'ok' : 'caution',
        hasLoan ? sgn(cfR) + '/mo' : 'no loan',
        'not below what the pool covers',
        hasLoan
          ? 'income ' +
              fm(noi) +
              ' - payment at ' +
              (h.rate + FEAS.ratePts) +
              '% ' +
              fm(payR) +
              ' = ' +
              sgn(cfR) +
              '/mo'
          : 'No loan, so a higher rate changes nothing.',
        {
          kind: 'nocashflow',
          text: 'If the rate were ' + FEAS.ratePts + ' points higher it would lose ' + fm(-cfR) + '/mo',
          short: 'Tight - weak if rates rise',
        },
      ),
    );
    /* 7) concentration */
    const totP = S.houses.reduce((a, q) => a + (+q.price || 0), 0),
      share = totP > 0 ? (price / totP) * 100 : 0,
      nA = S.houses.length;
    add(
      mkC(
        'concentration',
        'Concentration',
        nA >= FEAS.concMin && share > FEAS.concFail
          ? 'fail'
          : nA >= FEAS.concMin && share > FEAS.concCaution
            ? 'caution'
            : 'ok',
        share.toFixed(0) + '% of value',
        'under ' + FEAS.concCaution + '%',
        'price ' +
          fm(price) +
          ' / all assets ' +
          fm(totP) +
          ' = ' +
          share.toFixed(0) +
          '%' +
          (nA < FEAS.concMin ? ' (not tested with fewer than ' + FEAS.concMin + ' assets)' : ''),
        {
          kind: 'nocashflow',
          text: 'One asset is ' + share.toFixed(0) + '% of the portfolio by value',
          short: 'Tight - ' + share.toFixed(0) + '% of the portfolio',
        },
      ),
    );
    const hard = cs.filter((c) => c.hard && c.status === 'fail'),
      bad = sortC(cs).filter((c) => c.status !== 'ok'),
      top = bad[0] || null;
    /* E-DATE1-10: the plain warning for an asset bought on the user's date while cash or a lender rule is not there */
    const sp0 = shortSplit(tr),
      miss = tr.fixed ? (tr.short > 0.5 ? ['cash to close'] : []).concat(cs.filter((c) => c.status === 'fail' && c.kind === 'nolender').map((c) => c.label)) : [],
      dateWarn = miss.length
        ? { short: tr.short > 0.5 ? tr.short : 0, beyond: sp0.beyond, cushion: sp0.cushion, missing: miss, text: tr.short > 0.5 ? (sp0.beyond > 0.5 ? 'Bought on your date, but you are ' + fm(sp0.beyond) + ' short (' : 'Bought on your date, but it dips ' + fm(sp0.cushion) + ' into your cushion (') + miss.join(', ') + ').' : 'Bought on your date, but it does not meet: ' + miss.join(', ') + '.' } /* E-RV7-12: the same split as the Planned row and the funding check */
        : null;
    const verdict = hard.length ? 'no' : bad.length ? 'tight' : 'yes',
      kind = hard.length ? sortC(hard)[0].kind : '';
    const reasons = bad.map((c) => ({
      id: c.id,
      sev: c.status === 'fail' ? 'bad' : 'warn',
      text: c.text,
      short: c.short,
    }));
    return {
      id: h.id,
      addr: h.addr,
      verdict,
      kind,
      criteria: cs,
      reasons,
      dateWarn,
      top: top,
      short: top ? top.short : '',
      month: m0,
      cash: {
        need,
        down,
        closing,
        rehab,
        have,
        savings: sav,
        trustCash: tcash,
        room,
        pooled,
        short: cashShort,
        uncovered,
        month: ok ? m0 : bm,
        closest: !ok,
        price,
      },
      monthly: {
        payment: pay,
        poolCf,
        asset: noi,
        personal,
        available: avail,
        short: avail - pay,
        covered: avail >= pay - 0.5,
      },
    };
  }
  function feasible(S, pl, fin, inner) {
    if (!inner) {
      if (pl && pl.raw) pl = pl.raw;
      pl = pl || plan(S);
      fin = fin || finance(S, pl);
      if (fin && fin.feas) return fin.feas;
    }
    const planned = S.houses.filter((h) => h.status !== 'owned'),
      assets = {},
      g = S.g,
      T = pl.T,
      pe = Math.min(T, pl.planM),
      cs = [];
    planned.forEach((h) => {
      assets[h.id] = feasAsset(S, pl, fin, h);
    });
    const add = (c) => {
        cs.push(c);
        return c;
      },
      nPl = planned.length,
      nUn = pl.unfunded.length,
      late = pl.lastBuy > pl.planMSet;
    if (nPl)
      add(
        nUn
          ? mkC(
              'p-funding',
              'Every planned asset can be funded',
              'fail',
              nUn + ' of ' + nPl + ' cannot',
              'all funded',
              nUn +
                ' planned asset' +
                (nUn === 1 ? '' : 's') +
                ' never reach the cash they need within the plan',
              {
                hard: true,
                kind: 'nofund',
                text:
                  nUn +
                  ' of ' +
                  nPl +
                  ' planned asset' +
                  (nUn === 1 ? '' : 's') +
                  ' cannot be funded in the plan',
                short: nUn + ' cannot be funded',
              },
            )
          : mkC(
              'p-funding',
              'Every planned asset can be funded',
              late ? 'fail' : pl.lastBuy > FEAS.pace * pl.planMSet ? 'caution' : 'ok',
              nPl ? 'last ' + inM(pl.lastBuy) : 'none planned',
              'by ' + mAt(pl.planMSet),
              'the last purchase is ' + inM(pl.lastBuy) + '; the plan runs ' + pl.planMSet + ' months',
              {
                hard: late,
                kind: 'nofund',
                text: late
                  ? 'The last purchase comes ' + inM(pl.lastBuy) + ', after the plan ends'
                  : 'The last purchase comes late in the plan, ' + inM(pl.lastBuy),
                short: late ? 'Not possible - last purchase after the plan' : 'Late purchases',
              },
            ),
      );
    add(
      mkC(
        'p-dti',
        'Debt-to-income peak',
        pl.worst.dti > g.dti ? 'fail' : pl.worst.dti > FEAS.dtiCaution * g.dti ? 'caution' : 'ok',
        pl.worst.dti.toFixed(0) + '%',
        'max ' + g.dti + '%',
        'highest debt payments / qualifying income' + (pl.realLoad ? ' (the loans and rent of what you own count too)' : '') + ' = ' + pl.worst.dti.toFixed(0) + '% ' + inM(pl.worst.month),
        {
          hard: false,
          kind: 'nolender',
          text:
            'Lenders may decline: debt payments reach ' +
            pl.worst.dti.toFixed(0) +
            '% of income ' +
            inM(pl.worst.month) +
            ' (limit ' +
            g.dti +
            '%)',
          short: 'Lenders may decline',
        },
      ),
    );
    const clM = Math.min(T, pl.lastBuy),
      clQ = pl.at(clM),
      cl = clQ.cltvCap !== undefined ? clQ.cltvCap : clQ.cltv /* FIN-NOW1: a home's first loan its program lets go above the cap counts only up to the cap */,
      clX = clQ.debtX || 0,
      badArv = planned.filter(arvBad);
    if (nPl)
      add(
        Object.assign(
          mkC(
            'p-cltv',
            'Debt vs value',
            badArv.length ? 'caution' : cl > g.cap + 0.5 ? 'fail' : 'ok',
            cl.toFixed(0) + '%',
            'max ' + g.cap + '%',
            'all debt / all value ' + (pl.realLoad ? '(what you own counts too) ' : '') + 'when the last asset is bought = ' + cl.toFixed(0) + '% vs the ' + g.cap + '% cap' + (clX > 0.5 ? ' (a first loan its program allows above the cap counts only up to the cap' + ((clQ.debtXn || 0) > 0 ? '; these programs are for one home you live in at a time, so only one first loan gets this and the other ' + clQ.debtXn + ' count in full' : '') + ')' : ''),
            badArv.length
              ? {
                  hard: false,
                  kind: 'nolender',
                  text:
                    'Check the new appraised value of ' +
                    (badArv[0].addr || 'an asset') +
                    ': it is below the price, so debt vs value is not reliable',
                  short: 'Check the appraised value',
                }
              : {
                  hard: cl > g.cap + 0.5,
                  kind: 'nolender',
                  text: 'Total debt is ' + cl.toFixed(0) + '% of value, over the ' + g.cap + '% cap',
                  short: 'Debt over the cap',
                },
          ),
          { cltvMonth: clM, badInput: badArv.length > 0, firstOver: clX },
        ),
      );
    if (fin) {
      const k = fin.kpis;
      add(
        mkC(
          'p-cash',
          'Cash never runs out',
          k.minLiquid < 0 ? 'fail' : k.reserveGap > 0.5 && ((S.p && S.p.emergencyMonths) || 0) > 0 ? 'caution' : 'ok',
          k.minLiquid < 0 ? 'short ' + fm(-k.minLiquid) : 'lowest ' + fm(Math.max(0, k.minLiquid)),
          ((S.p && S.p.emergencyMonths) || 0) > 0 ? 'above your reserve' : 'not below $0',
          k.minLiquid < 0
            ? 'your cash is about ' +
                fm(-k.minLiquid) +
                ' short at its lowest point, ' +
                mAt(k.minLiquidMonth)
            : 'lowest cash ' + fm(k.minLiquid) + (((S.p && S.p.emergencyMonths) || 0) > 0 ? '; gap to your reserve ' + fm(k.reserveGap) : ''),
          {
            hard: k.minLiquid < 0,
            kind: 'nocashflow',
            text:
              k.minLiquid < 0
                ? 'You run out of cash ' + inM(k.firstShortMonth)
                : 'Your cash dips below the reserve you chose',
            short: k.minLiquid < 0 ? 'Cash runs out' : 'Cash below your reserve',
          },
        ),
      );
      add(
        mkC(
          'p-runway',
          'If your job income stops',
          k.minRunway < FEAS.runFail ? 'fail' : k.minRunway < FEAS.runCaution ? 'caution' : 'ok',
          isFinite(k.minRunway) ? k.minRunway.toFixed(1) + ' mo' : 'covered',
          'at least ' + FEAS.runCaution + ' mo',
          'lowest runway over the plan, counting rent, business income and interest',
          { kind: 'nocashflow', text: 'Your cash would not last long if your job income stopped', short: 'Thin runway' },
        ),
      );
      add(
        mkC(
          'p-hours',
          'Hours in a week',
          k.peakHours > 70 ? 'caution' : 'ok',
          Math.round(k.peakHours) + ' h',
          'under 70 h',
          'job + businesses you run at the busiest month',
          {
            kind: 'nocashflow',
            text: 'The hours do not fit in a week around ' + mAt(k.peakHoursMonth),
            short: 'Too many hours',
          },
        ),
      );
    }
    const cats = ['house', 'commercial', 'business'],
      lasts = [];
    cats.forEach((tp) => {
      const rows = pl.snap.filter(
        (x) => x.type === tp && S.houses.some((q) => q.id === x.id && q.status !== 'owned'),
      );
      if (!rows.length) return;
      const cash = fin ? Math.max(0, fin.series.total[pe] || 0) : 0,
        st = stress(S, pl, rows, cash);
      lasts.push({ tp, months: st.burn >= -0.5 ? Infinity : st.months });
    });
    const w = lasts.sort((a, b) => a.months - b.months)[0];
    if (w)
      add(
        mkC(
          'p-earners',
          'Stress: biggest earners lost',
          w.months < FEAS.lastsFail ? 'fail' : w.months < FEAS.lastsCaution ? 'caution' : 'ok',
          isFinite(w.months) ? w.months.toFixed(1) + ' mo' : 'covered',
          'at least ' + FEAS.lastsCaution + ' mo',
          'cash lasts this long if about 45% of the biggest ' + w.tp + ' earners stop paying',
          {
            kind: 'nocashflow',
            text:
              'If your biggest earners stopped, cash would last ' +
              (isFinite(w.months) ? w.months.toFixed(1) : 0) +
              ' months',
            short: 'Weak if big earners stop',
          },
        ),
      );
    const totP = S.houses.reduce((a, q) => a + (+q.price || 0), 0),
      big = S.houses.slice().sort((a, b) => b.price - a.price)[0],
      sh = big && totP > 0 ? (big.price / totP) * 100 : 0;
    if (nPl)
      add(
        mkC(
          'p-concentration',
          'Concentration',
          S.houses.length >= FEAS.concMin && sh > FEAS.concFail
            ? 'fail'
            : S.houses.length >= FEAS.concMin && sh > FEAS.concCaution
              ? 'caution'
              : 'ok',
          sh.toFixed(0) + '% in one',
          'under ' + FEAS.concCaution + '%',
          big
            ? 'biggest asset ' + fm(big.price) + ' / all assets ' + fm(totP) + ' = ' + sh.toFixed(0) + '%'
            : 'no assets',
          {
            kind: 'nocashflow',
            text: (big ? big.addr : 'One asset') + ' is ' + sh.toFixed(0) + '% of the portfolio by value',
            short: 'Concentrated',
          },
        ),
      );
    const aList = planned.map((h) => assets[h.id]),
      rank = { yes: 0, tight: 1, no: 2 };
    const pHard = cs.filter((c) => c.hard && c.status === 'fail'),
      pBad = sortC(cs).filter((c) => c.status !== 'ok');
    let verdict = !nPl ? 'yes' : pHard.length ? 'no' : pBad.length ? 'tight' : 'yes';
    /* nothing planned = nothing to grade: owned assets are judged on Real, never 'Not yet' */ aList.forEach(
      (a) => {
        if (rank[a.verdict] > rank[verdict]) verdict = a.verdict;
      },
    );
    /* reasons: the most important first. A planned asset that cannot be funded or financed leads, in buy order, then the portfolio checks, then the assets that are only tight */
    const reasons = [],
      seen = {},
      push = (r) => {
        const k = r.text;
        if (!seen[k]) {
          seen[k] = 1;
          reasons.push(r);
        }
      };
    aList
      .filter((a) => a.verdict === 'no')
      .sort((a, b) => KRANK[a.kind] - KRANK[b.kind])
      .forEach((a) => {
        const c = sortC(a.criteria).find((x) => x.hard && x.status === 'fail');
        push({
          sev: 'bad',
          id: c.id,
          asset: a.id,
          text: (a.addr ? a.addr + ' - ' : '') + c.text,
          short: c.short,
          kind: a.kind,
        });
      });
    pBad
      .filter((c) => c.status === 'fail')
      .forEach((c) => push({ sev: 'bad', id: c.id, text: c.text, short: c.short, kind: c.kind }));
    aList
      .filter((a) => a.verdict === 'tight')
      .forEach((a) => {
        const c = a.top;
        if (c)
          push({
            sev: 'warn',
            id: c.id,
            asset: a.id,
            text: (a.addr ? a.addr + ' - ' : '') + c.text,
            short: c.short,
            kind: c.kind,
          });
      });
    pBad
      .filter((c) => c.status === 'caution')
      .forEach((c) => push({ sev: 'warn', id: c.id, text: c.text, short: c.short, kind: c.kind }));
    if (!nPl) reasons.length = 0;
    const first = reasons[0] || null,
      nNo = aList.filter((a) => a.verdict === 'no').length;
    const headline = !nPl
      ? 'Nothing planned yet.'
      : verdict === 'yes'
        ? 'Yes. You can carry this plan.'
        : verdict === 'no'
          ? 'Not yet. ' +
            (first
              ? first.text + (nNo > 1 ? ' (' + nNo + ' planned assets are not possible)' : '') + '.'
              : 'The plan does not work yet.')
          : 'Tight. ' +
            (first
              ? (first.short || first.text).replace(/^Tight - /, '').replace(/^./, (c) => c.toUpperCase()) +
                '.'
              : 'It works, but with thin margins.');
    return {
      verdict,
      none: !nPl,
      headline,
      reasons,
      criteria: sortC(cs),
      assets,
      planned: planned.map((h) => h.id),
      unfunded: pl.unfunded.slice(),
      nNo,
      top: first,
    };
  }

  /* ---------- TODAY'S TERMS for the main page: the assets' own numbers at month 0 (2026*: today's dollars, no inflation, nothing grown). One function feeds the Planned and Real pages; ids = the assets to add up. ---------- */
  function todayTotals(S, pl, ids) {
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    const o = { n: 0, cf: 0, payment: 0, noi: 0, ds: 0, price: 0, rent: 0, dscr: null };
    let dn = 0,
      dm = 0;
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const v = pl.V[id],
        h = H(S, id);
      if (!v || !h) return;
      o.n++;
      o.cf += v.cf;
      o.payment += v.payment;
      o.noi += v.noi;
      o.ds += v.P + v.mip;
      const dd = dscrOf(S, h); /* A3: the same DSCR basis as the asset page: totals of the numerators and denominators, so the portfolio figure matches its assets */
      const lend = dd.basis === 'lender';
      dn += lend ? rentIn(h) + reimbOf(h) : v.noi;
      dm += lend ? v.P + v.mip + (+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0) : v.P + v.mip;
      o.price += +h.price || 0;
      o.rent += +h.rent || 0;
    });
    /* net worth NOW (this month, today's dollars): for the BOUGHT assets among ids, value - loan - liens - credit line drawn (engine month 0, the same terms as series.nw), plus the savings you hold today, plus the cash the trust holds today (o.trust). Planned assets are not owned yet, so they add nothing. */
    const ask = {};
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const h = H(S, id);
      if (h && h.status === 'owned') ask[id] = 1;
    });
    o.eq = 0;
    if (pl.assetsAt)
      pl.assetsAt(0).forEach((x) => {
        if (ask[x.id]) o.eq += x.equity;
      });
    o.cash = S.p ? Math.max(0, +S.p.cash || 0) : 0;
    o.trust = Math.max(0, (pl.series && pl.series.cash && pl.series.cash[0]) || 0);
    o.nw = netWorth(o.eq, o.cash, o.trust); /* NET WORTH TODAY = bought assets (value - loan - liens - credit line) + your savings + the cash the trust holds today (the engine's month-0 trust cash, separate from your savings, so nothing is counted twice) */
    o.dscr = o.ds > 0.5 ? dn / dm : null; /* DSCR on the one basis the app uses everywhere (E.dscrOf): rent / full payment for homes, income / loan payment for commercial and business */
    o.dscrBasis = dscrBasisOf(S);
    return o;
  }

  /* ---------- THE CHECKS CARD: every check the app runs, in one list. The card on the main page is generated from this list, so it cannot drift: the portfolio tests of E.feasible, plus the two roll-ups (assets you can buy, cash beyond savings).
     Each item: { id (the row's test id), key, label, status: 'ok' | 'caution' | 'fail', value, limit, how, info (glossary key) }. fin = the finance result the page already has (or null without a personal profile). ---------- */
  const CHK_ORDER = ['p-cash', 'p-runway', 'p-dti', 'p-cltv'];
  const CHK_ID = { 'p-cash': 'check-cushion', 'p-runway': 'check-runway', 'p-dti': 'check-dti', 'p-cltv': 'check-cltv' };
  const CHK_INFO = { 'p-cash': 'cushion', 'p-runway': 'runway', 'p-dti': 'dti', 'p-cltv': 'cltv' };
  const CHK_LABEL = {
    'p-cash': 'Cash on hand',
    'p-runway': 'If job income stops',
    'p-dti': 'Debt-to-income peak',
    'p-cltv': 'Debt vs value',
  }; /* short labels: a row label never wraps at 320px */
  function checkList(S, pl, fin) {
    const real = !!(pl && pl.raw),
      plIn =
        pl; /* plIn = the plan as the page shows it (today's dollars or future): money totals come from it */
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    if (fin === undefined) fin = S.p ? finance(S, pl) : null;
    const fe = feasible(S, pl, fin),
      out = [],
      planned = fe.planned.map((id) => fe.assets[id]),
      nPl = planned.length,
      noStart = nPl > 0 && pl.unfunded.length === nPl,
      anyOwned = !!pl.realLoad || S.houses.some((h) => h.status === 'owned'),
      ownTxt = pl.realLoad ? ' The loans and rent of what you own (Real) count here too.' : '' /* SEP1 */,
      kp = fin ? fin.kpis : null,
      g = S.g;
    CHK_ORDER.forEach((k) => {
      const c = fe.criteria.find((x) => x.id === k);
      if (!c) return;
      if (!nPl && k === 'p-cltv') return; /* plan-only test: nothing is planned */
      if (k === 'p-dti' && noStart && !anyOwned)
        return; /* nothing can be funded: there is no debt peak to measure */
      let value = c.measured,
        how = c.how,
        limit = c.limit;
      if (k === 'p-cltv') {
        const q = plIn.at(c.cltvMonth),
          when = root.RepDate && root.RepDate.dtm ? root.RepDate.dtm(c.cltvMonth) : inM(c.cltvMonth); /* the dollars in the money view the page shows (today's or future) */
        how = c.badInput ? 'An asset with a financed rehab has a new appraised value below its price: check that number. ' : '';
        const qx = q.debtX || 0,
          qD = q.debt + (q.xDebt || 0),
          qV = q.valueC + (q.xValueC || 0);
        how +=
          qx > 0.5
            ? fm(qD) + ' debt, less ' + fm(qx) + ' of a first loan that FHA, VA or a similar program lends above the cap, so ' + fm(Math.max(0, qD - qx)) + ' / ' + fm(qV) + ' value = ' + c.measured + ' when the last asset is bought (' + when + '), cap ' + g.cap + '%. The cap still counts other liens, credit-line draws and refinances in full.' + ((q.debtXn || 0) > 0 ? ' These programs are for one home you live in at a time, so only one first loan gets this; the other ' + q.debtXn + ' count in full.' : '')
            : fm(qD) + ' debt / ' + fm(qV) + ' value = ' + c.measured + ' when the last asset is bought (' + when + '), cap ' + g.cap + '%.';
        how += ownTxt;
      }
      if (k === 'p-cash' && kp) {
        const cash0 = +S.p.cash || 0,
          low = Math.min(kp.minLiquid, cash0),
          lowM = kp.minLiquid > cash0 ? 0 : kp.minLiquidMonth,
          rsvLow = fin.series.reserve[Math.min(fin.T, kp.minLiquidMonth)] || kp.reserveTarget0,
          short = Math.max(0, -kp.minLiquid); /* the lowest cash is never above the cash you have today */
        value = kp.minLiquid < 0 ? 'short ' + fm(short) : 'lowest ' + fm(low);
        const mine = (S.p.emergencyMonths || 0) > 0; /* HC1: no required cushion; this part only shows when the user typed their own cash reserve */
        how =
          kp.minLiquid < 0
            ? 'Your cash runs out ' +
              inM(kp.firstShortMonth) +
              (kp.minLiquidMonth >= fin.T
                ? ' and keeps falling every month after: about ' + fm(short) + ' short at the end of the plan, ' + mAt(kp.minLiquidMonth) + '.'
                : ' and would be about ' + fm(short) + ' short at the lowest point, ' + mAt(kp.minLiquidMonth) + '.')
            : 'Lowest cash is ' +
              fm(low) +
              (lowM <= 0
                ? ' today' + (root.RepDate && root.RepDate.dt ? ' (' + root.RepDate.dt(0) + ')' : '')
                : ', ' + mAt(lowM)) +
              (mine
                ? '; the ' + (S.p.emergencyMonths || 0) + '-month reserve you chose at that point is ' + fm(rsvLow) + (real ? " (both in today's dollars)" : ' (it grows with inflation)')
                : '; it never runs out' + (real ? " (in today's dollars)" : ' (dollars of that month)')) +
              '.';
        limit = mine ? 'above your ' + (S.p.emergencyMonths || 0) + '-month reserve' : 'never below $0';
      }
      if (k === 'p-dti')
        how =
          c.status === 'fail'
            ? 'Peaks at ' +
              pl.worst.dti.toFixed(0) +
              '% of qualifying income ' +
              inM(pl.worst.month) +
              ', over the ' +
              g.dti +
              '% limit: a lender may decline a loan then.' + ownTxt
            : 'Highest debt payments are ' +
              pl.worst.dti.toFixed(0) +
              '% of qualifying income, ' +
              inM(pl.worst.month) +
              ' (limit ' +
              g.dti +
              '%), so the monthly payments fit your income. This checks payments vs income only, not total debt vs value.' + ownTxt;
      out.push({
        id: CHK_ID[k],
        key: k,
        label: CHK_LABEL[k],
        status: c.status,
        value,
        limit,
        how,
        info: CHK_INFO[k],
      });
    });
    return out;
  }

/* GENERATED by scripts/manager-fees/embed.js from data/manager-fees.json + scripts/manager-fees/state.js. Do not edit by hand. */
const MF_STATE = (function () { var module = { exports: {} }; var self; /* Pure helper: derive a US state code from a free-text address. CommonJS + browser global. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MFState = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var N = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  var byName = {};
  Object.keys(N).forEach(function (k) { byName[N[k].toLowerCase()] = k; });
  // Longest names first so "west virginia" wins over "virginia".
  var names = Object.keys(byName).sort(function (a, b) { return b.length - a.length; });
  function stateFromAddress(addr) {
    if (typeof addr !== 'string') return null;
    var s = addr.replace(/[. ]/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/[\s,]*(USA|US|United States)$/i, '').trim();
    s = s.replace(/[\s,]*\d{5}(-\d{4})?$/, '').trim(); // drop trailing ZIP
    s = s.replace(/[\s,]+$/, '');
    var m = s.match(/(?:^|[\s,])([A-Za-z]{2})$/);
    if (m) { var c = m[1].toUpperCase(); if (N[c]) return c; }
    var low = s.toLowerCase();
    for (var i = 0; i < names.length; i++) {
      var n = names[i];
      if (low === n || low.slice(-(n.length + 1)) === ' ' + n || low.slice(-(n.length + 1)) === ',' + n) return byName[n];
    }
    return null;
  }
  return { stateFromAddress: stateFromAddress, STATES: N };
});

 return module.exports; })();
const MF_DATA_DEFAULT = {"generatedAt":"2026-11-26","units":"percent of revenue","quality":"LOW. Only search-result snippets were reachable (WebFetch hosts baselane.com, ipropertymanagement.com, bls.gov were blocked by the session network). Every figure is third-party marketing or aggregator content, not a survey table. pct:null means no single defensible number is published; use range if present, else the app must choose and label it.","types":{"home":{"national":{"pct":8.49,"range":[8,12],"source":"https://www.baselane.com/resources/property-management-fee-statistics","asOf":"2022 (iPropertyManagement research as cited by Baselane/VantaInsights; page date not verified)","note":"Average % of collected rent; range 3.75-14 across locations/types. Range 8-12 for single-family: https://www.apartmentlist.com/rental-management/average-property-management-fees"},"byState":{"CA":{"pct":7.44,"source":"https://www.baselane.com/resources/property-management-fee-statistics","asOf":"undated snippet (not verified)","note":"Baselane average of collected rent; flat-fee alternative $111.61"},"FL":{"pct":9.04,"source":"https://www.baselane.com/resources/property-management-fee-statistics","asOf":"undated snippet (not verified)","note":"Baselane average of collected rent"}}},"multi":{"national":{"pct":null,"range":[10,15],"source":"https://www.apartmentlist.com/rental-management/average-property-management-fees","asOf":"2024 (page title)","note":"Published range for 2-4 unit multi-family. Larger multifamily not found. No point average published; app should label any chosen point (e.g. midpoint 12.5) as derived."},"byState":{}},"commercial":{"national":{"pct":null,"range":[4,12],"source":"https://www.commercialrealestate.loans/commercial-real-estate-glossary/commercial-property-management-fees","asOf":"undated","note":"Broad glossary range. Other snippets: 3-8% (a manager's fee page), 3-4% NNN (BiggerPockets forum posts, anecdotal). No survey average found."},"byState":{}},"business":{"national":{"pct":null,"source":"https://www.bls.gov/oes/current/featured_data.htm","asOf":"May 2024","note":"BLS OEWS general and operations managers national mean annual wage $133,120 (median $102,950), employment 3,584,420. No published manager-pay-as-percent-of-revenue exists; would need a revenue benchmark (SBA/BizBuySell/IBISWorld) not reached. Not invented."},"byState":{}}},"notes":["Property management % is of collected rent. Leasing/tenant-placement and other extras were not found as part of any published average and are NOT included.","Arizona 6-10% (https://www.turbotenant.com/property-management/fees-arizona/) and Ohio 6-10% (snippet) are ranges only; not entered as points.","Phoenix city 8.7% (iPropertyManagement, single-home owners) is city-level, not state."],"gaps":["home: 48 states + DC have no point figure (all except CA, FL); AZ and OH range-only","multi: no state or point national figure","commercial: no state figure, no point national figure","business: no percent of revenue at any level; BLS state wages (not reached) are the only possible basis"]};
  /* ---------- CONSISTENCY AND VALIDATION (bug report part 2, group C + B3) ----------
     kindOf / kindGroups: what an asset really is, so every summary counts a fourplex, a duplex and a pack of houses as what they are (never as 'single-family homes').
     rangeCheck: the one table of allowed ranges for typed numbers (percent boxes 0-100, rates not negative, a job ends after it starts); null = fine, else the message the box shows.
     assumptionIssues: the same rules applied to what is STORED (an old or imported portfolio), so a bad value is shown, never silently turned into $0 or clamped.
     addMissing: what the Add screen still needs before it makes an asset (no silent default price). */
  const KIND_ORDER = ['single', 'multi', 'pack', 'commercial', 'business'];
  const KIND_LABEL = {
    single: 'Single-family homes',
    multi: 'Multi-family buildings',
    pack: 'Packs of houses',
    commercial: 'Commercial properties',
    business: 'Businesses',
  };
  const kindOf = (h) => {
    const t = h.type || 'house';
    if (t === 'commercial' || t === 'business') return t;
    return isMulti(h) ? (h.pack ? 'pack' : 'multi') : 'single';
  };
  function kindGroups(S, ids) {
    const by = {};
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const h = H(S, id);
      if (!h) return;
      const k = kindOf(h);
      (by[k] = by[k] || { key: k, label: KIND_LABEL[k], n: 0, ids: [] }).n++;
      by[k].ids.push(id);
    });
    return KIND_ORDER.filter((k) => by[k]).map((k) => by[k]);
  }
  const RANGE_G = {
    cap: 'Max loan vs value',
    capBiz: 'Max loan vs value (business)',
    haircut: 'Appraisal cut',
    closing: 'Closing costs',
    vac: 'Vacancy',
    dti: 'Debt-to-income limit',
    rentCount: 'Rent counted',
  };
  const RATE_G = { hrate: 'Line of credit rate', refiRate: 'Refinance rate', mgmt: 'Management', maint: 'Repairs' };
  function rangeCheck(S, p, v) {
    v = +v;
    if (!isFinite(v)) return null;
    const pct = (label) => (v < 0 || v > 100 ? label + ' is 0 to 100%' : null),
      rate = (label) => (v < 0 ? "Can't be negative" : v > 100 ? label + ' is 0 to 100%' : null);
    const [t, x, k] = String(p).split('.');
    if (t === 'g' && RANGE_G[x]) return pct(RANGE_G[x]);
    if (t === 'g' && x === 'gap') return v < 0 || v > 36 ? 'Months between purchases is 0 to 36' : null;
    if (t === 'g' && RATE_G[x]) return rate(RATE_G[x]);
    if (t === 'a' && x === 'add' && k === 'dp') return pct('Down payment');
    if (t === 'h' && k === 'dp') return pct('Down payment');
    if (t === 'h' && k === 'rate') return rate('Interest rate');
    if (t === 'j' && (k === 'end' || k === 'start')) {
      const j = ((S.p && S.p.jobs) || []).find((q) => q.id === x);
      if (!j) return null;
      if (k === 'end' && v < (+j.start || 0))
        return 'A job must end after it starts (it starts in month ' + Math.round(+j.start || 0) + ')';
      if (k === 'start' && j.end !== null && j.end !== undefined && v > +j.end)
        return 'A job must start before it ends (it ends in month ' + Math.round(+j.end) + ')';
    }
    return null;
  }
  function assumptionIssues(S) {
    const out = [],
      g = S.g || {};
    Object.keys(RANGE_G).forEach((k) => {
      const m = isFinite(+g[k]) ? rangeCheck(S, 'g.' + k, g[k]) : null;
      if (m) out.push({ id: 'g.' + k, msg: RANGE_G[k] + ' is ' + g[k] + '%: it must be 0 to 100%.' });
    });
    Object.keys(RATE_G).forEach((k) => {
      if (isFinite(+g[k]) && +g[k] < 0) out.push({ id: 'g.' + k, msg: RATE_G[k] + ' is ' + g[k] + '%: a rate cannot be negative.' });
    });
    ((S.p && S.p.jobs) || []).forEach((j) => {
      if (j.end !== null && j.end !== undefined && +j.end < (+j.start || 0))
        out.push({
          id: 'job:' + j.id,
          msg:
            (j.name || 'A job') +
            ' ends in month ' +
            Math.round(+j.end) +
            ' but starts in month ' +
            Math.round(+j.start || 0) +
            ', so it adds no income. Change the months.',
        });
    });
    return out;
  }
  function addMissing(tp, f, hasExample) {
    if (hasExample) return [];
    f = f || {};
    const out = [];
    if (!String(f.addr || '').trim()) out.push(tp === 'business' ? 'Business name' : 'Address or name');
    if (!(+f.price > 0)) out.push('Price');
    if (!(+f.rent > 0)) out.push(tp === 'business' ? 'Owner profit / month' : 'Rent / month');
    return out;
  }
  /* MF1 manager fee: every manager is paid a PERCENT of that asset's revenue (rent for a property, revenue for a business).
     Nothing here changes a stored number: h.mgmtPct (property) and h.managerPct (business) stay null until the user types a percent or accepts an inline suggestion, so a plan without one keeps the Settings rate / the flat Finances manager pay exactly as before.
     The suggestion comes from data/manager-fees.json (state average, else national average, else the midpoint of a published range, else nothing). The data is a default; setManagerFeeData() swaps in a newer file (the GitHub Action output) without touching any portfolio. */
  let MF_DATA = MF_DATA_DEFAULT;
  const setManagerFeeData = (d) => {
    if (d && typeof d === 'object' && d.types) MF_DATA = d;
    return MF_DATA;
  };
  const mfPct = (x) => (x && typeof x.pct === 'number' && isFinite(x.pct) && x.pct >= 0 ? x.pct : null);
  const mfMid = (x) =>
    x && Array.isArray(x.range) && x.range.length === 2 && isFinite(+x.range[0]) && isFinite(+x.range[1])
      ? (+x.range[0] + +x.range[1]) / 2
      : null;
  /* { pct, kind: 'state'|'national'|'estimate'|'none', label, source, state } for an asset: what to pre-fill when the user skips the question. A business never gets one (the user types the percent). */
  const managerFeeSuggest = (h, data) => {
    const D = data || MF_DATA,
      type = (h && h.type) || 'house';
    if (type === 'business')
      return { pct: null, kind: 'none', label: 'Type the percent you pay (no published average)', source: '', state: null };
    const cat = type === 'commercial' ? 'commercial' : h && h.kind === 'multi' ? 'multi' : 'home',
      T = (D.types || {})[cat] || {},
      st = MF_STATE.stateFromAddress(h && h.addr),
      sx = st && T.byState ? T.byState[st] : null;
    if (mfPct(sx))
      return { pct: sx.pct, kind: 'state', label: MF_STATE.STATES[st] + ' average', source: sx.source || '', state: st };
    if (mfPct(T.national))
      return { pct: T.national.pct, kind: 'national', label: 'national average', source: T.national.source || '', state: st };
    const m = mfMid(T.national);
    if (m != null)
      return {
        pct: m,
        kind: 'estimate',
        label:
          'estimate: midpoint of the published ' +
          T.national.range[0] +
          '-' +
          T.national.range[1] +
          '% range' +
          (cat === 'multi' ? ' (the source covers 2-4 units)' : ''),
        source: T.national.source || '',
        state: st,
      };
    return { pct: null, kind: 'none', label: 'no published average', source: '', state: st };
  };
  /* the manager percent this asset uses and where it came from: 'typed'/'area' (chosen) or 'default' (Settings rate / flat pay, nothing chosen yet) */
  const managerFeeOf = (S, h) =>
    (h.type || 'house') === 'business'
      ? h.managerPct != null
        ? { pct: +h.managerPct, src: h.mgmtSrc || 'typed' }
        : { pct: null, src: 'default' }
      : h.mgmtPct != null
        ? { pct: +h.mgmtPct, src: h.mgmtSrc || 'typed' }
        : { pct: mgmtOf(S, h), src: 'default' };
  /* the inline prompt cards: assets with no chosen percent that were not dismissed */
  const managerFeePrompts = (S) => {
    const out = [];
    (S.houses || []).forEach((h) => {
      if (h.mgmtDismissed) return;
      const biz = (h.type || 'house') === 'business';
      if ((biz ? h.managerPct : h.mgmtPct) != null) return;
      out.push({ id: h.id, addr: h.addr, biz, suggest: managerFeeSuggest(h) });
    });
    return out;
  };
  /* MF2 size-aware default manager fee for a business. Austin's rule (Dec 4, confirmed Dec 11): the PERCENT of revenue rises as the business gets bigger (a bigger business needs a more senior manager), and so do the dollars.
     The rule is marginal (like tax brackets) so pay never drops when revenue grows: per YEAR of revenue 3% of the first $250k, 5% of $250k-$1M, 7% of $1M-$3M, 9% of $3M-$10M, 10% above $10M. Effective percent rises from 3% toward 10%.
     Used for a business with no typed percent only when the Settings switch p.gmAuto is on (off by default, so no saved or sample plan changes; the 36-asset sample plan is calibrated on the flat pay). The asset page always shows what the rule says and offers "Use X%". */
  const MF_TIERS = [
    [250000, 0.03],
    [1000000, 0.05],
    [3000000, 0.07],
    [10000000, 0.09],
    [Infinity, 0.1],
  ];
  const managerFeeSizeFee = (revMonthly) => {
    const y = Math.max(0, +revMonthly || 0) * 12;
    let lo = 0,
      fee = 0;
    for (const [hi, r] of MF_TIERS) {
      if (y > lo) fee += (Math.min(y, hi) - lo) * r;
      lo = hi;
    }
    return fee / 12;
  };
  const managerFeeSizePct = (revMonthly) =>
    revMonthly > 0 ? Math.round((managerFeeSizeFee(revMonthly) / revMonthly) * 1000) / 10 : MF_TIERS[0][1] * 100;
  /* the manager percent a business pays: { pct, kind } where kind is 'typed' (h.managerPct), 'size' (the rule above) or 'flat' (pct null: the Settings flat pay) */
  const managerFeeBiz = (pp, h) => {
    if (h.managerPct != null) return { pct: +h.managerPct, kind: 'typed' };
    if (pp && pp.gmAuto === true && revOf(h) > 0)
      return { pct: managerFeeSizePct(revOf(h)), kind: 'size' };
    return { pct: null, kind: 'flat' };
  };
  /* monthly manager pay for the businesses you do not run: the first p.operating live businesses (buy order) are run by you; every other one costs its own percent of revenue (typed, else the size rule above), else the flat p.gmMonthly the user set. Same inflation factor as before. */
  const bizManagerPay = (pp, liveBiz, infl) =>
    liveBiz
      .slice(Math.max(0, pp.operating || 0))
      .reduce((a, h) => {
      const m = managerFeeBiz(pp, h);
      return a + (m.pct != null ? (m.pct / 100) * revOf(h) : pp.gmMonthly || 0) * infl;
    }, 0);
  /* ---------- VH1: the Vehicles category (cars, trucks, boats ...). Pure maths on a vehicle list kept OUTSIDE the plan: the plan, its verdict, lender and DTI numbers never see a vehicle. ---------- */
  /* VH3: dep0 = the old flat default (%/yr) of VH1/VH2 saves: a saved vehicle whose number equals it never had a typed value and now follows the automatic rate; kinds = the small sub-choice a type needs (first = default). */
  const VEH_TYPES = [
    { k: 'car', label: 'Car', price: 35000, dep0: 15, term: 5, ins: 150, upkeep: 150, kinds: [['gas', 'Gas'], ['hybrid', 'Hybrid'], ['ev', 'Electric'], ['sports', 'Sports']] },
    { k: 'truck', label: 'Truck', price: 50000, dep0: 14, term: 6, ins: 180, upkeep: 200 },
    { k: 'motorcycle', label: 'Motorcycle', price: 15000, dep0: 12, term: 4, ins: 80, upkeep: 60 },
    { k: 'rv', label: 'RV', price: 90000, dep0: 10, term: 10, ins: 150, upkeep: 250, kinds: [['C', 'Class C'], ['A', 'Class A'], ['B', 'Class B']] },
    { k: 'boat', label: 'Boat', price: 60000, dep0: 8, term: 10, ins: 120, upkeep: 400, kinds: [['power', 'Power'], ['sail', 'Sail']] },
    { k: 'jetski', label: 'Jet ski', price: 12000, dep0: 12, term: 5, ins: 60, upkeep: 80 },
    { k: 'atv', label: 'ATV, UTV or snowmobile', price: 12000, dep0: 12, term: 5, ins: 60, upkeep: 60 },
    { k: 'trailer', label: 'Trailer', price: 8000, dep0: 8, term: 4, ins: 30, upkeep: 20, kinds: [['travel', 'Travel or pop-up'], ['fifth', 'Fifth wheel']] },
    { k: 'other', label: 'Other vehicle', price: 20000, dep0: 10, term: 5, ins: 80, upkeep: 100 },
  ];
  const vehType = (k) => VEH_TYPES.find((t) => t.k === k) || VEH_TYPES[VEH_TYPES.length - 1];
  const vnum = (v, lo, hi, d) => {
    const n = parseFloat(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  /* a clean vehicle from anything stored: strings cut, numbers clamped, an unknown type becomes Other vehicle. dep = null means "automatic". A vehicle saved before VH3 (no ver) whose number is its old flat default never had a typed value: it becomes automatic; any other saved number is kept as typed. */
  const vehClean = (o) => {
    o = o && typeof o === 'object' ? o : {};
    const t = vehType(o.type),
      kinds = (t.kinds || []).map((x) => x[0]),
      blank = (x) => x === undefined || x === null || (typeof x === 'string' && x.trim() === ''),
      dp = blank(o.dep) ? null : vnum(o.dep, -50, 100, null);
    return {
      id: String(o.id || 'v' + Math.random().toString(36).slice(2, 9)).slice(0, 24),
      name: String(o.name == null ? t.label : o.name).slice(0, 80),
      type: t.k,
      price: vnum(o.price, 0, 1e9, t.price),
      down: vnum(o.down, 0, 1e9, 0),
      rate: vnum(o.rate, 0, 100, 7.5),
      termY: vnum(o.termY, 1, 40, t.term),
      ins: vnum(o.ins, 0, 1e7, t.ins),
      upkeep: vnum(o.upkeep, 0, 1e7, t.upkeep),
      dep: o.ver !== 2 && dp !== null && dp === t.dep0 ? null : dp,
      owned: vnum(o.owned, 0, 80, 0),
      age: vnum(o.age, 0, 80, 0),
      kind: kinds.indexOf(o.kind) >= 0 ? o.kind : kinds[0] || '',
      coll: o.coll === true,
      miles: blank(o.miles) ? null : vnum(o.miles, 0, 1e6, null),
      boughtOn: dateOk(o.boughtOn) ? o.boughtOn : null /* DATE1: the day it was bought (sets 'Years you have owned it'); additive, old saves have none */,
      ver: 2,
    };
  };
  /* E-DATE1-3: years owned today. With a Bought on date it is counted from that date on every day (whole months / 12, 2 decimals), so it never goes stale; with no date the typed number is kept. */
  const vehOwnedNow = (v, todayIso) => (v && v.boughtOn && todayIso && dateOk(v.boughtOn) ? Math.round((monthsSince(v.boughtOn, todayIso) / 12) * 100) / 100 : v ? v.owned : 0);
  const vehList = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object').slice(0, 200).map(vehClean) : []);
  const vehNew = (type, id) => vehClean({ id, type, name: vehType(type).label });
  /* VH3: automatic value loss. Yearly rates in % [year 1..5, each of years 6-10, each of year 11 on] and the lowest worth as % of the NEW price. Researched table; no network, no AI at runtime. */
  const VR = {
    car: [18, 12, 11, 10, 8, 8, 6],
    moto: [13, 10, 8, 8, 8, 6, 4],
    boatS: [15, 10, 7, 6, 5, 4, 3],
    boatM: [16, 10, 7, 6, 5, 4.5, 3],
    boatL: [18, 12, 11, 10, 10, 6, 4],
    atv: [13, 10, 10, 7, 7, 4, 3],
    rvA: [20, 7, 6, 6, 6, 5, 4],
    rvB: [15, 6, 6, 6, 6, 5, 4],
    rvC: [18, 6.5, 6.5, 6.5, 6.5, 5, 4],
    trav: [20, 6.5, 6.5, 6.5, 6.5, 6, 5],
    fifth: [20, 9, 9, 9, 9, 12, 6],
  };
  const CAR_M = [[25e3, 0.9], [45e3, 1], [80e3, 1.25], [150e3, 1.4], [3e5, 0.9], [1e6, 0.5], [2e6, 0.2]],
    CAR_F = [[150e3, 8], [3e5, 30], [1e6, 45], [2e6, 60]],
    CAR_K = { gas: 1, hybrid: 0.9, ev: 1.3, sports: 0.5 },
    CAR_CAP = 40;
  /* linear in ln(price) between the points, flat beyond both ends */
  const lnLerp = (pts, P) => {
    const x = Math.log(Math.max(P, 1));
    if (x <= Math.log(pts[0][0])) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const x1 = Math.log(pts[i][0]);
      if (x <= x1) {
        const x0 = Math.log(pts[i - 1][0]);
        return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  };
  const rateIdx = (y) => (y <= 5 ? y - 1 : y <= 10 ? 5 : 6);
  const kfmt = (P) => (P >= 1e6 ? '$' + +(P / 1e6).toFixed(P >= 1e7 ? 0 : 2) + 'M' : '$' + Math.round(P / 1000) + 'k');
  /* the rate table for a vehicle, given its new price P: { rates (%/yr, 7 numbers), floor (% of new price), k, m, cap, tier } */
  const vehTable = (v, P) => {
    const ty = v.type,
      sc = (a, f) => a.map((x) => x * f);
    let rates, floor, tier, k = 1, m = 1, cap = 100;
    if (ty === 'car' || ty === 'truck') {
      k = ty === 'truck' ? 0.85 : CAR_K[v.kind] || 1;
      m = lnLerp(CAR_M, P);
      floor = lnLerp(CAR_F, P);
      cap = CAR_CAP;
      rates = sc(VR.car, m * k);
      tier = (ty === 'truck' ? 'Truck' : 'Car, ' + (vehKindLabel(v) || 'gas').toLowerCase()) + ', ' + kfmt(P) + ' new';
    } else if (ty === 'other') {
      rates = VR.car.slice();
      floor = 8;
      cap = CAR_CAP;
      tier = 'Other vehicle, car rates';
    } else if (ty === 'motorcycle') {
      rates = VR.moto;
      floor = 15;
      tier = 'Motorcycle';
    } else if (ty === 'boat') {
      const big = P >= 1.5e6, mid = P >= 150e3;
      rates = big ? VR.boatL : mid ? VR.boatM : VR.boatS;
      floor = big ? 20 : 30;
      if (v.kind === 'sail') rates = sc(rates, 0.85);
      tier = (v.kind === 'sail' ? 'Sailboat, ' : 'Boat, ') + (big ? '$1.5M and up' : mid ? '$150k to $1.5M' : 'under $150k');
    } else if (ty === 'jetski' || ty === 'atv') {
      rates = VR.atv;
      floor = 25;
      tier = ty === 'jetski' ? 'Jet ski' : 'ATV, UTV or snowmobile';
    } else if (ty === 'rv') {
      rates = v.kind === 'A' ? VR.rvA : v.kind === 'B' ? VR.rvB : VR.rvC;
      floor = v.kind === 'B' ? 20 : 15;
      tier = 'RV, class ' + (v.kind || 'C');
    } else {
      rates = v.kind === 'fifth' ? VR.fifth : VR.trav;
      floor = 10;
      tier = v.kind === 'fifth' ? 'Fifth wheel' : 'Travel trailer or pop-up';
    }
    /* optional miles a year: +1 point per 5,000 over 12,000, -1 per 5,000 under (never below 0), cars, trucks, motorcycles and other vehicles */
    const pts = v.miles != null && ['car', 'truck', 'motorcycle', 'other'].indexOf(ty) >= 0 ? (v.miles - 12000) / 5000 : 0;
    return { rates: rates.map((x) => Math.min(cap, Math.max(0, x + pts))), floor, k, m, cap, tier };
  };
  const vehKindLabel = (v) => {
    const kd = (vehType(v.type).kinds || []).find((x) => x[0] === v.kind);
    return kd ? kd[1] : '';
  };
  /* R(n): what is left of the new price after n years (n may have months): the product of (1 - rate) over the years, never below the floor */
  const vehR = (tb, n) => {
    let r = 1;
    const w = Math.floor(n + 1e-9);
    for (let y = 1; y <= w; y++) r *= 1 - tb.rates[rateIdx(y)] / 100;
    if (n - w > 1e-9) r *= Math.pow(1 - tb.rates[rateIdx(w + 1)] / 100, n - w);
    return Math.max(r, tb.floor / 100);
  };
  /* the model of one vehicle: its table and its new price P (for a used one, P = price paid / what the base rates leave after its age) */
  const vehModel = (v) => {
    const age = v.age || 0;
    let P = v.price;
    if (age > 0) {
      const base = (p) => {
        const b = Object.assign({}, v, { kind: v.type === 'car' ? 'gas' : v.kind, miles: null, type: v.type === 'truck' ? 'car' : v.type }),
          tb = vehTable(b, p);
        if (v.type === 'car' || v.type === 'truck') tb.rates = VR.car.slice();
        return vehR(tb, age);
      };
      P = v.price / base(v.price);
      P = v.price / base(P); /* one more pass: tier / floor follow the new price */
    }
    const tb = vehTable(v, P);
    return { tb, P, age };
  };
  /* worth of one vehicle e years after it was bought (e = years owned + years from today). A typed %/yr wins (flat, a negative number is a gain); else a collector flag is 0%/yr; else the automatic table. */
  const vehValueAt = (v, e) => {
    if (v.dep != null) return v.price * Math.pow(1 - v.dep / 100, e);
    if (v.coll) return v.price;
    const md = vehModel(v);
    return (v.price * vehR(md.tb, md.age + e)) / vehR(md.tb, md.age);
  };
  /* the automatic rate for display: average %/yr over the next 5 years and the words naming the kind and tier */
  const vehAuto = (v) => {
    if (v.coll) return { avg: 0, tier: 'Collector, no loss' };
    const md = vehModel(v),
      a = vehValueAt(Object.assign({}, v, { dep: null }), v.owned),
      b = vehValueAt(Object.assign({}, v, { dep: null }), v.owned + 5);
    return { avg: a > 0 ? 100 * (1 - Math.pow(b / a, 0.2)) : 0, tier: md.tb.tier + (v.age > 0 ? ', ' + v.age + ' yr old' : '') };
  };
  /* worth, loan and monthly money for one vehicle, today and `y` years from today. Loan = price - down payment, level payments; costs = insurance + fuel/upkeep. */
  const vehCalc = (v, y) => {
    y = y || 0;
    const L = Math.max(0, v.price - v.down),
      i = v.rate / 1200,
      n = Math.round(v.termY * 12),
      pay = L <= 0 ? 0 : i ? (L * i) / (1 - Math.pow(1 + i, -n)) : L / n,
      bal = (k) => (L <= 0 || k >= n ? 0 : i ? Math.max(0, L * Math.pow(1 + i, k) - (pay * (Math.pow(1 + i, k) - 1)) / i) : L * (1 - k / n)),
      at = (t) => {
        const k = Math.round((v.owned + t) * 12),
          value = vehValueAt(v, v.owned + t),
          debt = bal(k),
          payNow = k < n ? pay : 0;
        return { value, debt, nw: value - debt, payment: payNow, cost: payNow + v.ins + v.upkeep };
      };
    return Object.assign({ loan: L, term: n }, at(y));
  };
  const vehTotals = (list) =>
    (list || []).reduce(
      (a, v) => {
        const c = vehCalc(v, 0);
        return { n: a.n + 1, value: a.value + c.value, debt: a.debt + c.debt, nw: a.nw + c.nw, cost: a.cost + c.cost, payment: a.payment + c.payment };
      },
      { n: 0, value: 0, debt: 0, nw: 0, cost: 0, payment: 0 },
    );
  /* VH2: month-by-month vehicle series for the plan, t = 0..T: nw = worth minus loans, pay = loan payments, cost = loan payments + insurance + upkeep (flat dollars, like the card; worth falls by its yearly value loss, the loan by its amortisation). Memoised per list object. */
  const VSER = new WeakMap();
  const vehSeries = (list, T) => {
    const hit = VSER.get(list);
    if (hit && hit.T === T) return hit.s;
    const r = { nw: new Array(T + 1).fill(0), pay: new Array(T + 1).fill(0), cost: new Array(T + 1).fill(0) };
    (list || []).forEach((v) => {
      for (let t = 0; t <= T; t++) {
        const c = vehCalc(v, t / 12);
        r.nw[t] += c.nw;
        r.pay[t] += c.payment;
        r.cost[t] += c.cost;
      }
    });
    if (list && typeof list === 'object') VSER.set(list, { T, s: r });
    return r;
  };
  /* attach the vehicle list to a portfolio as the plan's one extra input (non-enumerable: never saved, never in a backup). The list must already be clean (E.vehList). Pass null/[] to remove it. Returns S. */
  const withVeh = (S, list) => {
    if (S && typeof S === 'object') Object.defineProperty(S, 'veh', { value: list && list.length ? list : undefined, writable: true, configurable: true, enumerable: false });
    return S;
  };
  /* today's vehicle figures a page adds to its headline: worth minus loans, monthly cost (loan + insurance + upkeep), loan payments. Zeros when no vehicle is fed in. One source for the card, the net worth note and the headline. */
  const vehNow = (S) => {
    const t = vehTotals(S && S.veh ? S.veh : []);
    return { n: t.n, nw: t.nw, cost: t.cost, pay: t.payment };
  };
  /* SEP1 (Austin 12-17): Real and Planned are two separate plans. Homes you own do NOT fund or reorder a planned buy, but their loans and rent COUNT in every lender check.
     S.realx = the owned assets a planned-only copy carries for those checks only (non-enumerable like S.veh: never saved, never in a backup). plan() never buys with them, borrows against them, or adds them to a total. */
  const withRealx = (S, list) => {
    if (S && typeof S === 'object' && ((list && list.length) || S.realx)) Object.defineProperty(S, 'realx', { value: list && list.length ? list : undefined, writable: true, configurable: true, enumerable: false });
    return S;
  };
  /* a deep copy of a portfolio that keeps its vehicle input (and the owned assets a planned-only copy counts in its lender checks) */
  const cloneS = (S) => withRealx(withVeh(JSON.parse(JSON.stringify(S)), S && S.veh), S && S.realx);
  const ownedOf = (S) => {
    const l = ((S && S.houses) || []).filter((h) => h.status === 'owned');
    return l.length ? l : (S && S.realx) || [];
  };
  /* the two portfolios as plans of their own. realOnly: only what you own, as if nothing else is bought. plannedOnly: only the planned assets. Both share the house objects, savings, job pay and settings with S; S is not changed, and each may be applied twice. */
  const realOnly = (S) => withVeh(Object.assign({}, S, { houses: ownedOf(S) }), S.veh);
  const plannedOnly = (S) => withRealx(withVeh(Object.assign({}, S, { houses: (S.houses || []).filter((h) => h.status !== 'owned') }), S.veh), ownedOf(S));
  /* what the owned assets add to a lender's view at month t, from the Real plan's own series (null = nothing owned): inc / debt = the debt-to-income parts (the counted rent less payments when positive, the shortfall when negative, asset by asset);
     bal / valC / fx / fxn = loans, value, the one first loan allowed above the cap, and the others; cf = cash flow after loan payments, extra payments and tax; biz = the businesses held. After the Real plan's last month the last figures hold. Memoised on everything it reads. */
  const REALLOAD = new Map();
  function realLoadOf(S, list) {
    if (!list || !list.length) return null;
    const key = JSON.stringify([list, S.g, S.p, S.veh || null]);
    let r = REALLOAD.get(key);
    if (r) return r;
    const q = plan(withVeh(Object.assign({}, S, { houses: list }), S.veh)),
      s = q.series,
      T = q.T,
      at = (t) => Math.max(0, Math.min(T, Math.round(t))),
      VS = q.veh || null,
      base = (t) => ((+S.g.p1 || 0) + (+S.g.p2 || 0)) / 12 + jobsGross(S, t),
      owed = (t) => (+S.g.otherDebt || 0) + housingAt(S, t) + (VS ? VS.pay[Math.min(t, VS.pay.length - 1)] : 0),
      inc = [],
      debt = [],
      cf = [];
    for (let t = 0; t <= T; t++) {
      inc.push(Math.max(0, s.dtiInc[t] - base(t)));
      debt.push(Math.max(0, s.dtiDebt[t] - owed(t)));
      cf.push(s.cf[t] - s.extra[t] - portTaxAt(S, t, s.txRE[t], s.txBiz[t]));
    }
    const of = (a) => (t) => a[at(t)] || 0;
    r = {
      n: list.length,
      T,
      inc: of(inc),
      debt: of(debt),
      cf: of(cf),
      bal: of(s.debt),
      valC: of(s.valueC),
      fx: of(s.debtX),
      fxn: of(s.debtXn),
      biz: (t) => list.filter((h) => h.type === 'business' && at(t) < Math.min(q.sellAt[h.id], q.mergeAt[h.id])),
    };
    if (REALLOAD.size >= 6) REALLOAD.delete(REALLOAD.keys().next().value);
    REALLOAD.set(key, r);
    return r;
  }
  /* SEP1 round 2: a home can be on Real AND be a planned asset (a bought asset is copied to Real; Real homes can be copied into Planned). It is one home with one loan, so a lender sees it once:
     its Real loan and rent count until the plan buys its planned twin, and from that month the planned one counts instead. buyAt(id) = the month the plan buys planned asset id. */
  function realLoad(S, buyAt) {
    const list = S.realx,
      all = realLoadOf(S, list);
    if (!all) return null;
    const pairs = [];
    list.forEach((r) => (S.houses || []).forEach((h) => h.status !== 'owned' && isTwin(h, r) && pairs.push([r.id, h.id])));
    if (!pairs.length) return all;
    const memo = {},
      none = { inc: () => 0, debt: () => 0, cf: () => 0, bal: () => 0, valC: () => 0, fx: () => 0, fxn: () => 0, biz: () => [] },
      pick = (t) => {
        const out = pairs.filter((x) => buyAt(x[1]) <= t).map((x) => x[0]),
          k = out.join('|');
        if (!(k in memo)) memo[k] = out.length ? realLoadOf(S, list.filter((r) => out.indexOf(r.id) < 0)) || none : all;
        return memo[k];
      };
    const o = { n: all.n, T: all.T };
    Object.keys(none).forEach((f) => (o[f] = (t) => pick(t)[f](t)));
    return o;
  }
  /* The shortfall panel for one planned asset: the cash lines, the monthly lines and what would have to change, every number from the live plan. opts.sim = also try the plan with the asset moved to the end of the buy order (one extra plan run). */
  function shortfall(S, pl, fin, id, opts) {
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    fin = fin || finance(S, pl);
    const h = H(S, id);
    if (!h || h.status === 'owned') return null;
    const F = fin && fin.feas ? fin.feas : feasible(S, pl, fin),
      A = F.assets[id];
    if (!A) return null;
    const c = A.cash,
      mo = A.monthly,
      v = pl.V[id],
      tr = pl.trust[id],
      g = S.g,
      type = h.type || 'house',
      ch = [];
    const cfNow =
        tr && tr.ok && tr.pooled ? Math.max(0, tr.cf || 0) / dfac(S, tr.month) : mo.poolCf + mo.personal,
      perMo = cfNow > 0.5 ? cfNow : 0;
    const fund = A.criteria.find((x) => x.id === 'funding'),
      dsc = A.criteria.find((x) => x.id === 'dscr'),
      car = A.criteria.find((x) => x.id === 'carry');
    const needAt = (price) => needFor(S, Object.assign({}, h, { price }));
    if (c.short > 0.5) {
      ch.push({
        id: 'cash',
        text:
          'Raise ' +
          fm(c.short) +
          ' more cash' +
          (perMo > 0
            ? ' (about ' + Math.ceil(c.short / perMo) + ' months at ' + fm(perMo) + '/mo of cash flow)'
            : ' (the portfolio has no spare monthly cash flow to build it)'),
        amount: c.short,
        months: perMo > 0 ? Math.ceil(c.short / perMo) : null,
      });
      const n1 = needAt(1e6),
        n0 = needAt(0),
        slope = (n1 - n0) / 1e6;
      if (slope > 0 && c.have > n0) {
        const P = Math.floor((c.have - n0) / slope);
        if (P > 0 && P < h.price)
          ch.push({
            id: 'price',
            text: 'Lower the price to ' + fm(P) + ' or less (now ' + fm(h.price) + ')',
            price: P,
            apply: { key: 'price', value: P },
          });
      }
      const fits = loansFor(type, h)
        .filter(
          (l) =>
            l.id !== h.loanId &&
            !l.ownerOcc &&
            !l.finRehab &&
            !l.info &&
            (type !== 'house' || !h.kind || h.kind !== 'multi' || mfFit(l, unitsOf(h), !!h.pack).ok),
        )
        .filter((l) => !FEAS.loanMax[l.id] || (h.price * (100 - l.dp)) / 100 <= FEAS.loanMax[l.id])
        .map((l) => ({
          id: l.id,
          name: l.name,
          need: (h.price * (l.dp + l.closing)) / 100 + (h.finCapex || vaLater(h) ? 0 : Math.max(0, h.capex || 0)) /* VA1 */,
          dp: l.dp,
        }))
        .sort((a, b) => a.need - b.need);
      const ok2 = fits.filter((l) => l.need <= c.have + 0.5);
      if (ok2.length)
        ch.push({
          id: 'loan',
          text:
            'Pick a loan that needs less down: ' +
            ok2
              .slice(0, 3)
              .map((l) => l.name + ' (' + fm(l.need) + ' to close)')
              .join('; '),
          loans: ok2.slice(0, 3),
          options: ok2.slice(0, 3).map((l) => ({ label: l.name, apply: { loan: l.id } })),
        });
      else if (fits.length && fits[0].need < c.need - 0.5)
        ch.push({
          id: 'loan',
          text:
            'No loan in the app fits what you can pull out; the lowest is ' +
            fits[0].name +
            ', ' +
            fm(fits[0].need) +
            ' to close',
          loans: fits.slice(0, 1),
        });
    }
    if (!mo.covered) {
      const need2 = -mo.short;
      ch.push({
        id: 'cashflow',
        text: 'Add ' + fm(need2) + '/mo of cash flow to carry the payment',
        amount: need2,
      });
    }
    if (tr && tr.ok && fund.status !== 'ok' && fund.status !== 'fail')
      ch.push({ id: 'wait', text: 'Wait: the plan funds it ' + inM(tr.month), month: tr.month });
    if (dsc && dsc.status === 'fail') {
      const dd = dscrOf(S, h),
        min = dd.min,
        k = type === 'business' ? 1 : (1 - g.vac / 100) * (1 - mgmtOf(S, h) / 100),
        want = dd.basis === 'lender' ? min * dd.den - dd.num : (min * dd.den - dd.num) / k;
      if (want > 0)
        ch.push({
          id: 'rent',
          text:
            'Raise ' +
            (type === 'business' ? 'profit' : 'rent') +
            ' by ' +
            fm(want) +
            '/mo so the loan reaches DSCR ' +
            min,
          amount: want,
          apply: { key: 'rent', value: Math.ceil((+h.rent || 0) + want) },
        });
      /* A6 alternatives: a bigger down payment, or another loan that this asset passes */
      const loanL = loan(h);
      if (loanL > 0 && dd.pay > 0.5) {
        const target = dd.basis === 'lender' ? dd.num / min - ((+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0)) : dd.num / min;
        if (target > 0) {
          const dp2 = Math.min(100, Math.ceil((100 - (100 - h.dp) * (target / dd.pay)) * 10) / 10);
          if (dp2 > h.dp && dp2 < 100)
            ch.push({
              id: 'dp',
              text: 'Raise the down payment to ' + dp2 + '% (now ' + h.dp + '%) so the loan reaches DSCR ' + min,
              dp: dp2,
              apply: { key: 'dp', value: dp2 },
            });
        }
      }
      const alt = loansFor(type, h)
        .filter(
          (l) =>
            l.id !== h.loanId &&
            !l.finRehab &&
            !l.info &&
            (type !== 'house' || !h.kind || h.kind !== 'multi' || mfFit(l, unitsOf(h), !!h.pack).ok) &&
            (!FEAS.loanMax[l.id] || (h.price * (100 - l.dp)) / 100 <= FEAS.loanMax[l.id]),
        )
        .map((l) => {
          const h2 = applyLoan(Object.assign({}, h), l.id),
            d2 = dscrOf(S, h2);
          return { id: l.id, name: l.name, dscr: d2.value, min: d2.min, ok: d2.value === null || d2.value >= d2.min - 1e-9 };
        })
        .filter((x) => x.ok && x.dscr !== null);
      if (alt.length)
        ch.push({
          id: 'switchloan',
          text: 'Switch to a loan this asset passes: ' + alt.slice(0, 3).map((x) => x.name + ' (DSCR ' + x.dscr.toFixed(2) + ')').join('; '),
          loans: alt.slice(0, 3),
          options: alt.slice(0, 3).map((x) => ({ label: x.name, apply: { loan: x.id } })),
        });
    } else if (!mo.covered) {
      const k = type === 'business' ? 1 : (1 - g.vac / 100) * (1 - mgmtOf(S, h) / 100);
      ch.push({
        id: 'rent',
        text: 'Raise ' + (type === 'business' ? 'profit' : 'rent') + ' by ' + fm(-mo.short / k) + '/mo',
        amount: -mo.short / k,
        apply: { key: 'rent', value: Math.ceil((+h.rent || 0) + -mo.short / k) },
      });
    }
    const after = S.houses
        .slice(S.houses.indexOf(h) + 1)
        .filter((q) => q.status !== 'owned' && pl.trust[q.id] && pl.trust[q.id].ok && pl.V[q.id].cf > 0),
      z = after.reduce((a, q) => a + pl.V[q.id].cf, 0);
    if (c.short > 0.5 && after.length && z > 0.5) {
      const o = {
        id: 'earlier',
        text:
          'Buy the ' +
          after.length +
          ' assets after it first (they add ' +
          fm(z) +
          '/mo of cash flow) by moving it down the buy order',
        amount: z,
        n: after.length,
      };
      if (opts && opts.sim) {
        const S2 = cloneS(S),
          ids = S2.houses
            .filter((q) => q.status !== 'owned')
            .map((q) => q.id)
            .filter((q) => q !== id)
            .concat([id]);
        reorder(S2, ids);
        const p2 = plan(S2),
          m2 = p2.purchase[id];
        o.simMonth = isFinite(m2) ? m2 : null;
        o.text += isFinite(m2) ? ': then it is bought ' + inM(m2) : ': it still cannot be funded in the plan';
      }
      ch.push(o);
    }
    const res = {
      id,
      verdict: A.verdict,
      cash: c,
      monthly: mo,
      changes: ch,
      lines: {
        cashNeeded: {
          label: 'Cash needed to close',
          value: c.need,
          how:
            'down ' +
            fm(c.down) +
            ' + closing ' +
            fm(c.closing) +
            (c.rehab > 0 ? ' + cash rehab ' + fm(c.rehab) : '') +
            ' = ' +
            fm(c.need),
        },
        savings: {
          label: S.p && (S.p.emergencyMonths || 0) > 0 ? 'Your savings above the cushion' : 'Your savings',
          value: c.savings,
          how: c.pooled
            ? 'savings pay for the first purchase only; the trust pays for later ones'
            : S.p && (S.p.emergencyMonths || 0) > 0
              ? 'cash on hand above the ' + S.p.emergencyMonths + '-month cushion you set, plus job money saved by then'
              : 'cash on hand, plus job money saved by then',
        },
        afterClose: (() => {
          const rc = A.criteria.find((x) => x.id === 'reserve');
          return rc && rc.num !== undefined
            ? {
                label: 'Cash after closing',
                value: rc.num,
                /* SFT1: a short how-line for the buy card (the full sentence stays on the Can I buy this? check, rc.how) */
                how:
                  (rc.have !== null && rc.have !== undefined
                    ? 'savings by then ' + fm(rc.have) + ' - cash to close ' + fm(rc.need) + ' = ' + fm(rc.num)
                    : 'left after the trust pays to close') +
                  (rc.outf > 0.5 ? '. A month of your costs (living, other debts, vehicles) is ' + fm(rc.outf) : '') +
                  '. Assumes your job continues and this asset earns nothing yet',
                suf: rc.mo === null ? '' : (rc.num < 0 ? 'cash runs out at closing' : rc.mo + ' months of cushion') + (rc.cm > 0 ? ' (you want ' + rc.cm + (rc.num < 0 ? ' months left' : '') + ')' : ''),
              }
            : null;
        })(),
        trustCash: {
          label: 'Cash the trust holds',
          value: c.trustCash,
          how:
            'cash held by the assets above it' +
            (c.closest ? ' at the closest month' : ''),
        },
        room: {
          label: 'Borrowing room',
          value: c.room,
          how:
            g.cap +
            "% of the assets' value (a business " +
            g.capBiz +
            '%) less their loans and what is already drawn',
        },
        pull: {
          label: 'Cash you can pull out then',
          value: c.have,
          how: fm(c.savings) + ' + ' + fm(c.trustCash) + ' + ' + fm(c.room) + ' = ' + fm(c.have),
        },
        room: {
          label: 'Borrowing room',
          value: c.room,
          how:
            g.cap +
            "% of the assets' value (a business " +
            g.capBiz +
            '%) less their loans and what is already drawn',
        },
        pull: {
          label: 'Cash you can pull out then',
          value: c.have,
          how: fm(c.savings) + ' + ' + fm(c.trustCash) + ' + ' + fm(c.room) + ' = ' + fm(c.have),
        },
        downShort:
          c.short > 0.5
            ? {
                label: 'Down payment short',
                value: -c.short,
                how:
                  (() => {
                    const pt = [
                      ['savings', c.savings],
                      ['trust cash', c.trustCash],
                      ['borrowing room', c.room],
                    ]
                      .filter((x) => x[1] > 0.5)
                      .map((x) => x[0] + ' ' + fm(x[1]));
                    return pt.length ? pt.join(' + ') : fm(0);
                  })() +
                  ' - ' +
                  fm(c.need) +
                  ' needed = ' +
                  sgn(c.have - c.need) +
                  (() => {
                    const sp = shortSplit(tr); /* E-RV7-12: a pinned buy names the same split as every other page */
                    if (sp.cashAt === null || Math.abs(sp.short - c.short) > 1) return '';
                    return sp.beyond > 0.5 ? '; on your date ' + (sp.cushion > 0.5 ? fm(sp.cushion) + ' of it comes from your cushion and ' : '') + fm(sp.beyond) + ' is beyond all your cash' : '; on your date it comes from your cushion';
                  })(),
              }
            : {
                label: 'Down payment covered',
                value: c.have - c.need,
                how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' needed = ' + fm(c.have - c.need) + ' to spare',
                suf: ' to spare',
              },
        uncovered: {
          label: 'Money still uncovered',
          value: c.uncovered > 0 ? -c.uncovered : 0,
          how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' cash to close = ' + sgn(c.have - c.need),
        },
        uncovered: {
          label: 'Money still uncovered',
          value: c.uncovered > 0 ? -c.uncovered : 0,
          how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' cash to close = ' + sgn(c.have - c.need),
        },
        payment: {
          label: 'New loan payment',
          value: mo.payment,
          how:
            'principal + interest' +
            (mipMonthly(h) > 0 ? ' + mortgage insurance ' + fm(mipMonthly(h)) : '') +
            ' on ' +
            fm(loan(h)) +
            ' at ' +
            h.rate +
            '%' +
            (type !== 'business' && (h.tax || h.ins || h.hoa) ? '; tax, insurance and HOA not included' : ''),
        },
        available: {
          label: 'Cash flow available to carry it',
          value: mo.available,
          how:
            'asset income ' +
            fm(mo.asset) +
            ' + pool ' +
            fm(mo.poolCf) +
            (mo.personal > 0 ? ' + your surplus ' + fm(mo.personal) : '') +
            " per month",
        },
        monthShort: {
          label: mo.covered ? 'Monthly cash flow covered' : 'Monthly cash flow short',
          value: mo.short,
          how: fm(mo.available) + ' available - ' + fm(mo.payment) + ' payment = ' + sgn(mo.short) + '/mo',
        },
      },
    };
    return res;
  }

  function normalize(S) {
    S.g = Object.assign({}, GDEF, S.g || {});
    S.g.autoPay = S.g.autoPay !== false;
    S.g.gap = isFinite(+S.g.gap) ? Math.max(0, Math.min(36, Math.round(+S.g.gap))) : GDEF.gap; /* months between purchases (additive: an old portfolio gets the default) */
    ['cap', 'capBiz', 'vac', 'refiRate', 'refiTerm'].forEach((k) => {
      if (!isFinite(+S.g[k])) S.g[k] = GDEF[k];
    });
    if (S.p) S.p = normalizePersonal(S.p);
    if (Array.isArray(S.added))
      S.added = S.added.filter((k, i, a) => typeof k === 'string' && a.indexOf(k) === i);
    else delete S.added; /* keys of ADDITIONS already applied to this portfolio */
    S.houses = (S.houses || [])
      .filter((h) => h && h.id)
      .map((h) => {
        const type = TYPES[h.type] ? h.type : 'house';
        const b = Object.assign(newAsset(type, undefined, { id: h.id }), h, { type });
        if (type === 'business') {
          if (!('revenue' in h)) b.revenue = null;
          if (!('margin' in h)) b.margin = null;
        }
        return b;
      }); /* an old business without revenue / margin keeps them empty (its revenue is shown as owner profit / margin; nothing is rewritten) */
    S.houses.forEach((h) => {
      [
        'price',
        'dp',
        'rate',
        'term',
        'extra',
        'rent',
        'tax',
        'ins',
        'hoa',
        'liens',
        'paid',
        'buyIn',
        'wait',
        'capex',
        'capexMonths',
        'arv',
        'liftIncome',
        'exitMonth',
        'exitLift',
        'sellCost',
        'mat',
        'nnn',
      ].forEach((k) => {
        if (!isFinite(+h[k])) h[k] = newAsset(h.type, undefined)[k];
        else h[k] = +h[k];
      });
      ['revenue', 'margin'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      if (h.margin !== null) h.margin = Math.min(100, h.margin);
      if (h.type !== 'business') {
        h.revenue = null;
        h.margin = null;
      }
      if (+h.liftValue > 0 && !(+h.arv > 0)) {
        /* old data stored a % lift: convert it to a dollar appraisal at completion */
        const gv = h.growth == null || !isFinite(+h.growth) ? S.g.appr : +h.growth;
        h.arv = Math.round(
          h.price * Math.pow(1 + gv / 100, (h.capexMonths || 0) / 12) * (1 + h.liftValue / 100),
        );
      }
      delete h.liftValue;
      if (!(h.arv > 0)) h.arv = 0;
      h.arvAuto = !!h.arvAuto && +h.arv > 0;
      h.gain =
        h.gain !== null && h.gain !== '' && h.gain !== undefined && isFinite(+h.gain)
          ? +h.gain
          : null; /* if set, the appraisal follows price + rehab + gain */
      h.kind = h.type === 'house' && h.kind === 'multi' ? 'multi' : 'single';
      h.units = h.kind === 'multi' ? Math.min(500, Math.max(2, Math.round(+h.units || 2))) : 1;
      h.pack = h.kind === 'multi' && !!h.pack;
      h.mfRes = isFinite(+h.mfRes) && h.mfRes !== null && h.mfRes !== '' ? Math.max(0, +h.mfRes) : 300;
      h.mfOther =
        isFinite(+h.mfOther) && h.mfOther !== null && h.mfOther !== '' ? Math.max(0, +h.mfOther) : 0;
      ['mgmtPct', 'maintPct'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      h.boughtOn =
        h.status === 'owned' &&
        dateOk(h.boughtOn) /* DATE1: 1900-01-01 or later, a real day */
          ? h.boughtOn
          : null; /* the day the user marked it bought (YYYY-MM-DD); old owned assets have none: the page says 'date not recorded' */
      if (!(h.buyFix === true && h.status !== 'owned')) delete h.buyFix;
      if (h.buyFix !== true || !ymOk(h.buyYm)) delete h.buyYm; /* PIN1: buyYm = the calendar month ('YYYY-MM') of a user-set (buyFix) buy date; additive: a legacy buyFix without it gets one from E.pinSync (its save date + buyIn), once */ /* E-DATE1-4/10: buyFix = the user set this buy date on the Buy date panel or by a Timeline drag: the plan buys ON it (additive; old saves have none, so their buyIn stays 'not before') */
      /* BUY2: the "Job money saved up" box is gone (it replaced the plan's own savings and froze them). A stored value is never lost: a nonzero one becomes ONE note on the asset (fixed id, so it is added once); 0 or empty carries no information and is dropped. */
      if ('jobSavedOverride' in h) {
        const jv = +h.jobSavedOverride;
        if (isFinite(jv) && jv > 0) {
          if (!Array.isArray(S.notes)) S.notes = [];
          const nid = 'jsv-' + h.id;
          if (!S.notes.some((q) => q && q.id === nid))
            S.notes.push({ id: nid, text: 'Job money saved up (an old box on this asset page, now removed; the plan counts your savings and job pay itself): ' + Math.round(jv).toLocaleString('en-US') + ' dollars.', pinned: false, assetId: h.id, createdAt: Date.now(), updatedAt: Date.now() });
        }
        delete h.jobSavedOverride;
      }
      h.cushion = h.cushion === null || h.cushion === '' || h.cushion === undefined || !isFinite(+h.cushion) ? null : Math.min(36, Math.max(0, +h.cushion)); /* BUY1: months of outflow this asset's purchase must leave in cash; null = the Finances cushion */
      ['vaStart', 'vaMonths'].forEach((k) => {
        if (h[k] === null || h[k] === undefined) return;
        h[k] = h[k] === '' || !isFinite(+h[k]) ? null : Math.max(k === 'vaMonths' ? 1 : 0, Math.min(k === 'vaMonths' ? 60 : 600, Math.round(+h[k])));
      }); /* VA1: optional; null = as soon as affordable / the default split (no field added to older saves) */
      h.comp =
        h.comp === null || h.comp === '' || h.comp === undefined || !isFinite(+h.comp) || +h.comp <= 0
          ? null
          : +h.comp; /* average value of nearby comparable homes; null = not used */
      h.jobPay =
        h.jobPay === null || h.jobPay === '' || h.jobPay === undefined || !isFinite(+h.jobPay)
          ? null
          : Math.max(
              0,
              +h.jobPay,
            ); /* your job money sent to this home's loan each month; null = the plan's own split (default) */
      if (h.type === 'business') h.mgmtPct = null;
      h.managerPct =
        h.type === 'business' && h.managerPct !== null && h.managerPct !== '' && isFinite(+h.managerPct)
          ? Math.min(100, Math.max(0, +h.managerPct))
          : null; /* MF1: a business's manager pay as a % of its revenue; null = the flat Finances manager pay (unchanged until the user accepts a percent) */
      h.mgmtSrc = h.mgmtSrc === 'area' || h.mgmtSrc === 'typed' || h.mgmtSrc === 'blank' || h.mgmtSrc === 'size' ? h.mgmtSrc : null; /* where the chosen manager % came from */
      h.mgmtDismissed = !!h.mgmtDismissed; /* the inline manager-fee card was dismissed for this asset */
      ['mipUp', 'mipAnn'].forEach((k) => {
        h[k] = isFinite(+h[k]) ? Math.max(0, +h[k]) : 0;
      });
      h.finCapex = !!h.finCapex;
      h.ownerOcc = !!h.ownerOcc;
      if (h.loanId === 'custom') {
        h.mipUp = 0; /* A3: a custom loan carries no mortgage insurance (an older save may still hold the last program's) */
        h.mipAnn = 0;
        h.ownerOcc = false;
      }
      h.liveUnits = h.liveUnits === null || h.liveUnits === '' || h.liveUnits === undefined || !isFinite(+h.liveUnits) ? null : Math.max(0, Math.round(+h.liveUnits)); /* null = not answered yet (asked on the asset page; counts as none) */
      h.state = typeof h.state === 'string' ? h.state.toUpperCase().slice(0, 2) : '';
      h.taxAuto = !!h.taxAuto;
      h.insAuto = !!h.insAuto;
      if (h.term < 12 && !h.io) h.term = 360;
      h.io = !!h.io;
      if (h.growth != null && !isFinite(+h.growth)) h.growth = null;
      h.mat = Math.max(0, Math.round(h.mat || 0));
      h.nnn = Math.min(100, Math.max(0, h.nnn || 0));
      ['refiRate', 'refiTerm'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      if (h.cashOut !== undefined) { /* an applied cash-out refinance (Timeline): a complete record or removed; assets without one are left exactly as they were */
        const c = h.cashOut,
          n = (v) => v !== null && v !== '' && isFinite(+v);
        const ok =
          c && typeof c === 'object' && n(c.after) && +c.after >= 1 && n(c.ltv) && +c.ltv > 0 && +c.ltv <= 100 && n(c.rate) && +c.rate >= 0 && n(c.term) && +c.term >= 12
            ? Object.assign({ after: Math.round(+c.after), ltv: +c.ltv, rate: +c.rate, term: Math.round(+c.term), costPct: n(c.costPct) ? Math.max(0, +c.costPct) : 2 }, typeof c.for === 'string' && c.for ? { for: c.for } : {}) /* REFI1: for = the purchase this cash-out pays for (Refinances page); the plan itself does not read it */
            : null;
        if (ok) h.cashOut = ok;
        else delete h.cashOut;
      }
      if (h.closingPct != null && !isFinite(+h.closingPct)) h.closingPct = null;
      if (typeof h.loanId !== 'string') h.loanId = '';
      if (['hold', 'sell', 'merge'].indexOf(h.exit) < 0) h.exit = 'hold';
      if (typeof h.mergeInto !== 'string') h.mergeInto = '';
    });
    return S;
  }
  function fromListing(o) {
    const err = (m) => ({ ok: false, error: m });
    if (!o || typeof o !== 'object') return err('That file is not a listing file.');
    if (o.schema !== 'house-listing/1') return err('Unrecognized file. Expected schema "house-listing/1".');
    const val = (f) =>
      f && typeof f === 'object' && f.value !== null && isFinite(+f.value) && +f.value >= 0 ? +f.value : null;
    const src = (f, v) =>
      v === null ? 'missing' : f && ['listing', 'estimate'].includes(f.source) ? f.source : 'estimate';
    const price = val(o.price);
    if (!price) return err('The file has no purchase price.');
    const rent = val(o.rentMonthly),
      taxA = val(o.taxAnnual),
      insA = val(o.insuranceAnnual),
      hoa = val(o.hoaMonthly);
    const patch = {
      price,
      addr:
        typeof o.address === 'string' && o.address.trim() ? o.address.trim().slice(0, 80) : 'Imported house',
    };
    if (rent !== null) patch.rent = rent;
    if (taxA !== null) patch.tax = Math.round(taxA / 12);
    if (insA !== null) patch.ins = Math.round(insA / 12);
    if (hoa !== null) patch.hoa = hoa;
    const rows = [
      ['Address', patch.addr, 'listing'],
      ['Price', '$' + price.toLocaleString('en-US'), src(o.price, price)],
      [
        'Monthly rent',
        rent === null
          ? 'default $' + DEFAULTS.house.rent.toLocaleString('en-US')
          : '$' + rent.toLocaleString('en-US'),
        src(o.rentMonthly, rent),
      ],
      [
        'Property tax / mo',
        taxA === null
          ? 'default $' + DEFAULTS.house.tax.toLocaleString('en-US')
          : '$' + Math.round(taxA / 12).toLocaleString('en-US'),
        src(o.taxAnnual, taxA),
      ],
      [
        'Insurance / mo',
        insA === null
          ? 'default $' + DEFAULTS.house.ins.toLocaleString('en-US')
          : '$' + Math.round(insA / 12).toLocaleString('en-US'),
        src(o.insuranceAnnual, insA),
      ],
      [
        'HOA / mo',
        hoa === null
          ? 'default $' + DEFAULTS.house.hoa.toLocaleString('en-US')
          : '$' + hoa.toLocaleString('en-US'),
        src(o.hoaMonthly, hoa),
      ],
    ];
    const info = o.info && typeof o.info === 'object' ? o.info : {};
    return { ok: true, patch, rows, info, url: typeof o.listingUrl === 'string' ? o.listingUrl : '' };
  }
  function without(S, id) {
    const c = cloneS(S);
    c.houses = c.houses.filter((h) => h.id !== id);
    c.houses.forEach((h) => {
      if (h.target === id) h.target = '';
      if (h.mergeInto === id) h.mergeInto = '';
    });
    return c;
  }
  /* STRETCH scenario (listed in the order the assets are bought; the trust decides every purchase month): about $540M of net worth and +$1.5M/mo of cash flow after 20 years, and it buys 607 Siena Way, Bel Air, Los Angeles CA 90077 ("Villa Siena", about 35,000 sq ft; relisted at about $135,000,000 in December 2025, price may have changed) outright in month 170 (14 years in): $137.7M of cash (price plus 2% closing) = about $54M of cash the trust holds (sale proceeds and reinvested cash flow) + about $83M drawn on its line of credit against the other assets. Its rent is the amount the house would rent for ($520,000/mo), so the carry (tax $135,000, insurance $40,000, upkeep 1% of value a year) shows and the house never cash-flows negative; the line interest is paid from the portfolio's cash flow, which is still about $1.9M/mo after the purchase. It leans on two large business exits at 21-25%/yr growth. Not a forecast. */
  /* The older samples and scenarios list commercial costs net of what tenants repay, so their tenants repay 0% (their numbers are unchanged by the NNN field). */
  const netCosts = (S) => {
    S.houses.forEach((h) => {
      if (h.type === 'commercial') h.nnn = 0;
    });
    return S;
  };
  /* DATE1: the date controls on every asset. A bought-on day is a YYYY-MM-DD from 1900-01-01 to today (todayIso, the device's day). */
  /* E-DATE1-9: function declarations (hoisted), because vehClean in 68-vehicles uses them and sits earlier in the bundle */
  function dateOk(s, todayIso) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < '1900-01-01' || (todayIso && s > todayIso)) return false;
    const [y, m, d] = s.split('-').map(Number),
      t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  }
  /* whole months from a bought-on day to today (a month counts once its day of the month is reached; the 31st counts on the last day of a shorter month) */
  function monthsSince(iso, todayIso) {
    const [y0, m0, d0] = iso.split('-').map(Number),
      [y1, m1, d1] = todayIso.split('-').map(Number),
      last1 = new Date(Date.UTC(y1, m1, 0)).getUTCDate();
    let n = (y1 - y0) * 12 + (m1 - m0);
    if (d1 < Math.min(d0, last1)) n--;
    return Math.max(0, n);
  }
  /* a planned asset's buy date. buyIn > 0 = the user's date (set on the asset page, in the Timeline Buy date panel or by a Timeline drag): the plan never moves it and buys no sooner; when the money is not there by then it buys later and the date is kept (met = false). buyIn 0 = the app picks (as soon as the money is there), unless buyFix is true. E-DATE1-10 ('Always buy on my date'): buyFix = set on the Buy date panel or by a Timeline drag: the plan buys IN that month even when the money or a lender rule is not there (fixed; the shortfall is reported); buyIn > 0 without the flag (older saves, the typed Not before box) keeps 'no sooner than'. */
  const buyDate = (S, id, pl, todayIso) => {
    const h = (S.houses || []).find((x) => x.id === id);
    if (!h) return null;
    const want = Math.max(0, Math.round(+h.buyIn || 0)),
      m = pl && pl.purchase ? pl.purchase[id] : undefined,
      month = isFinite(m) ? m : null;
    const fixed = h.buyFix === true,
      userSet = want > 0 || fixed,
      ym = fixed && ymOk(h.buyYm) ? h.buyYm : null,
      passed = !!(ym && todayIso && ymIndex(todayIso, ym) < 0); /* PIN1: the pinned month is already behind this month: the plan buys it now (month 0) and the month is kept, not moved */
    return { userSet, fixed, want, month, ym, passed, met: !userSet || (month !== null && (fixed ? month === want : month <= want)) };
  };
  /* 'Let the app pick': back to automatic */
  const buyDateAuto = (S, id) => {
    const h = (S.houses || []).find((x) => x.id === id);
    if (!h || h.status === 'owned') return false;
    h.buyIn = 0;
    delete h.buyPart;
    delete h.buyFix;
    delete h.buyYm;
    return true;
  };
  /* PIN1 (Austin 12-17, 'Yes' to storing pinned buy dates as a calendar month): a buy date the user SET (buyFix) is kept as its calendar month h.buyYm ('YYYY-MM'), so it never drifts as the months go by; buyIn (months from today) is derived from it.
     ymOk: a 'YYYY-MM' from 1900-01 to 2999-12. ymAt(iso, n): the month n months after the month of iso. ymIndex(todayIso, ym): months from today's month to ym (negative = already passed). */
  function ymOk(s) {
    return typeof s === 'string' && /^(19|2\d)\d{2}-(0[1-9]|1[0-2])$/.test(s);
  }
  function ymAt(iso, n) {
    const y = +String(iso).slice(0, 4),
      m = +String(iso).slice(5, 7) - 1 + Math.round(+n || 0),
      yy = y + Math.floor(m / 12),
      mm = ((m % 12) + 12) % 12;
    return yy + '-' + String(mm + 1).padStart(2, '0');
  }
  function ymIndex(todayIso, ym) {
    return (+ym.slice(0, 4) - +String(todayIso).slice(0, 4)) * 12 + (+ym.slice(5, 7) - +String(todayIso).slice(5, 7));
  }
  /* pinSync(S, todayIso, savedIso): for each planned buyFix asset, buyIn = max(0, months from today's month to buyYm); a date whose month has passed buys this month (buyIn 0) and keeps its buyYm.
     A legacy buyFix without buyYm (saved before PIN1) gets buyYm ONCE from the save's own date (savedIso, a YYYY-MM-DD or ISO time string) plus its buyIn, or today when the save has no date. Assets without buyFix are not touched (their buyIn keeps its meaning: months from today, 'not before'). Returns the number of assets changed. */
  function pinSync(S, todayIso, savedIso) {
    if (!S || !Array.isArray(S.houses) || typeof todayIso !== 'string' || !/^\d{4}-\d{2}/.test(todayIso)) return 0;
    const base = typeof savedIso === 'string' && /^\d{4}-\d{2}/.test(savedIso) && savedIso.slice(0, 7) <= todayIso.slice(0, 7) ? savedIso : todayIso;
    let n = 0;
    S.houses.forEach((h) => {
      if (!h || h.buyFix !== true || h.status === 'owned') return;
      if (!ymOk(h.buyYm)) h.buyYm = ymAt(base, Math.max(0, Math.round(+h.buyIn || 0)));
      const b = Math.max(0, ymIndex(todayIso, h.buyYm));
      if (h.buyIn !== b) {
        h.buyIn = b;
        n++;
      }
    });
    return n;
  }
  const seedStretch = () => {
    const A = newAsset;
    return netCosts(
      normalize({
        added: ak(),
        g: Object.assign({}, GDEF, { otherDebt: 450 }),
        p: samplePersonal(),
        houses: [
          A('house', 'conv30', {
            id: 'maple',
            addr: '1412 Maple Ridge Dr',
            status: 'owned',
            price: 185000,
            rate: 6.5,
            paid: 18,
            extra: 600,
            rent: 1900,
            tax: 215,
            ins: 90,
            growth: 4,
          }),
          A('house', 'conv30', {
            id: 'cedar',
            addr: '2207 Cedar Hollow Ln',
            status: 'owned',
            price: 165000,
            rate: 6.75,
            paid: 30,
            extra: 400,
            rent: 1750,
            tax: 180,
            ins: 85,
            growth: 4,
          }),
          A('business', 'sba7a', {
            id: 'auto',
            addr: 'Precision Auto Care',
            status: 'owned',
            price: 1100000,
            paid: 12,
            rent: 34000,
            growth: 9,
          }),
          A('house', 'conv30', {
            id: 'ridge',
            addr: '5521 Ridgeview Ct',
            price: 140000,
            buyIn: 12,
            rent: 1525,
            tax: 160,
            ins: 75,
            growth: 4,
            capex: 28000,
            capexMonths: 4,
            liftValue: 30,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 42,
          }),
          A('commercial', 'comm25', {
            id: 'north',
            addr: 'Northgate Retail Strip',
            price: 1900000,
            rent: 19200,
            tax: 900,
            ins: 700,
            hoa: 500,
            growth: 5,
            buyIn: 18,
            dp: 30,
          }),
          A('house', 'conv30', {
            id: 'birch',
            addr: '908 Birchwood Ct',
            price: 195000,
            rent: 2000,
            tax: 220,
            ins: 90,
            growth: 4,
            capex: 30000,
            capexMonths: 4,
            liftValue: 25,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 56,
          }),
          A('business', 'sba7a', {
            id: 'bridgeway',
            addr: 'Bridgeway Software',
            price: 5550000,
            rent: 120000,
            growth: 24.78,
            buyIn: 24,
            exit: 'sell',
            exitMonth: 228,
            dp: 10,
          }),
          A('business', 'bankbiz', {
            id: 'freight',
            addr: 'Summit Freight & Logistics',
            price: 5200000,
            rent: 95000,
            growth: 6.33,
            buyIn: 30,
          }),
          A('house', 'dscr', {
            id: 'willow',
            addr: '3350 Willow Bend Rd',
            price: 210000,
            rent: 2125,
            tax: 235,
            ins: 95,
            growth: 4,
          }),
          A('commercial', 'comm25', {
            id: 'harbor',
            addr: 'Harbor St Self-Storage',
            price: 4200000,
            rent: 41900,
            tax: 1800,
            ins: 1500,
            hoa: 900,
            growth: 5,
            buyIn: 36,
            dp: 30,
          }),
          A('business', 'sba7a', {
            id: 'keystone',
            addr: 'Keystone HVAC Services',
            price: 2200000,
            rent: 46000,
            growth: 10,
            buyIn: 36,
            exit: 'merge',
            exitMonth: 72,
            exitLift: 15,
            mergeInto: 'auto',
          }),
          A('house', 'conv30', {
            id: 'syc',
            addr: '7702 Sycamore Dr',
            price: 150000,
            buyIn: 40,
            rent: 1625,
            tax: 170,
            ins: 80,
            growth: 4,
            capex: 25000,
            capexMonths: 3,
            liftValue: 30,
            liftIncome: 9,
            exit: 'sell',
            exitMonth: 100,
          }),
          A('business', 'sba7a', {
            id: 'apex',
            addr: 'Apex Property Services',
            price: 2800000,
            rent: 58000,
            growth: 12,
            buyIn: 48,
            exit: 'merge',
            exitMonth: 84,
            exitLift: 20,
            mergeInto: 'freight',
          }),
          A('commercial', 'comm25', {
            id: 'lake',
            addr: 'Lakeview Medical Office',
            price: 8500000,
            rent: 83800,
            tax: 3200,
            ins: 2600,
            hoa: 1800,
            growth: 5,
            buyIn: 60,
            dp: 30,
          }),
          A('business', 'bankbiz', {
            id: 'meridian',
            addr: 'Meridian Staffing Group',
            price: 6500000,
            rent: 105000,
            growth: 20.78,
            buyIn: 60,
            capex: 300000,
            capexMonths: 9,
            liftValue: 25,
            liftIncome: 15,
            exit: 'sell',
            exitMonth: 204,
          }),
          A('commercial', 'comm25', {
            id: 'east',
            addr: 'Eastgate Shopping Plaza',
            price: 6200000,
            rent: 62000,
            tax: 2600,
            ins: 2100,
            hoa: 1400,
            growth: 5,
            buyIn: 80,
            capex: 800000,
            capexMonths: 12,
            liftValue: 20,
            liftIncome: 14,
            exit: 'sell',
            exitMonth: 150,
            dp: 30,
          }),
          A('house', 'conv30', {
            id: 'linden',
            addr: '2914 Linden Way',
            price: 175000,
            buyIn: 90,
            rent: 1825,
            tax: 195,
            ins: 85,
            growth: 4,
          }),
          A('commercial', 'bridge', {
            id: 'river',
            addr: 'Riverside Flex Industrial',
            price: 16000000,
            rent: 161800,
            tax: 5800,
            ins: 4500,
            hoa: 2500,
            growth: 5,
            buyIn: 96,
            capex: 1200000,
            capexMonths: 12,
            liftValue: 18,
            liftIncome: 12,
            exit: 'sell',
            exitMonth: 160,
          }),
          A('commercial', 'comm25', {
            id: 'west',
            addr: 'Westfield Office Park',
            price: 11000000,
            rent: 112000,
            tax: 4200,
            ins: 3300,
            hoa: 2400,
            growth: 5,
            buyIn: 120,
            dp: 30,
          }),
          A('house', 'cashh', {
            id: 'siena',
            addr: '607 Siena Way, Los Angeles CA 90077',
            price: 135000000,
            rent: 520000,
            tax: 135000,
            ins: 40000,
            growth: 3.5,
            buyIn: 0,
          }),
        ],
      }),
    );
  };
  /* $120M scenario: net worth about $120M at the end of the plan (it was tuned for $130M under the old per-asset funding chains), and the trust's own cash (sale proceeds and cash flow) buys a $35M waterfront estate in month 200. Business growth is capped at 8%/yr; partner capital is listed but the trust no longer needs it for purchases. */
  const seedBig = () => {
    const A = newAsset;
    const p = samplePersonal();
    p.capital = [
      { id: 'cap0', name: 'Family and friends', month: 11, amount: 100000 },
      { id: 'cap1', name: 'Seed partners', month: 17, amount: 2850000 },
      { id: 'cap2', name: 'Growth partners', month: 47, amount: 2910000 },
      { id: 'cap3', name: 'Institutional partner', month: 79, amount: 6260000 },
      { id: 'cap4', name: 'Follow-on partner', month: 119, amount: 1880000 },
    ];
    return netCosts(
      normalize({
        added: ak(),
        g: Object.assign({}, GDEF, { otherDebt: 450 }),
        p,
        houses: [
          A('house', 'conv30', {
            id: 'maple',
            addr: '1412 Maple Ridge Dr',
            status: 'owned',
            price: 185000,
            rate: 6.5,
            paid: 18,
            extra: 600,
            rent: 1900,
            tax: 215,
            ins: 90,
            growth: 4,
          }),
          A('house', 'conv30', {
            id: 'cedar',
            addr: '2207 Cedar Hollow Ln',
            status: 'owned',
            price: 165000,
            rate: 6.75,
            paid: 30,
            extra: 400,
            rent: 1750,
            tax: 180,
            ins: 85,
            growth: 4,
          }),
          A('business', 'sba7a', {
            id: 'auto',
            addr: 'Precision Auto Care',
            status: 'owned',
            price: 1100000,
            paid: 12,
            rent: 34000,
            growth: 9,
          }),
          A('house', 'conv30', {
            id: 'ridge',
            addr: '5521 Ridgeview Ct',
            price: 140000,
            buyIn: 12,
            rent: 1525,
            tax: 160,
            ins: 75,
            growth: 4,
            capex: 28000,
            capexMonths: 4,
            liftValue: 30,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 42,
          }),
          A('commercial', 'comm25', {
            id: 'north',
            addr: 'Northgate Retail Strip',
            price: 1159000,
            rent: 11712,
            tax: 549,
            ins: 427,
            hoa: 305,
            growth: 5,
            buyIn: 18,
            dp: 30,
          }),
          A('house', 'conv30', {
            id: 'birch',
            addr: '908 Birchwood Ct',
            price: 195000,
            rent: 2000,
            tax: 220,
            ins: 90,
            growth: 4,
            capex: 30000,
            capexMonths: 4,
            liftValue: 25,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 56,
          }),
          A('business', 'sba7a', {
            id: 'bridgeway',
            addr: 'Bridgeway Software',
            price: 5490000,
            rent: 73200,
            growth: 8,
            buyIn: 24,
            exit: 'sell',
            exitMonth: 228,
            dp: 25,
          }),
          A('business', 'bankbiz', {
            id: 'freight',
            addr: 'Summit Freight & Logistics',
            price: 3172000,
            rent: 57950,
            growth: 6.33,
            buyIn: 30,
          }),
          A('house', 'dscr', {
            id: 'willow',
            addr: '3350 Willow Bend Rd',
            price: 210000,
            rent: 2125,
            tax: 235,
            ins: 95,
            growth: 4,
          }),
          A('commercial', 'comm25', {
            id: 'harbor',
            addr: 'Harbor St Self-Storage',
            price: 2562000,
            rent: 25559,
            tax: 1098,
            ins: 915,
            hoa: 549,
            growth: 5,
            buyIn: 36,
            dp: 30,
          }),
          A('business', 'sba7a', {
            id: 'keystone',
            addr: 'Keystone HVAC Services',
            price: 1342000,
            rent: 28060,
            growth: 10,
            buyIn: 36,
            exit: 'merge',
            exitMonth: 72,
            exitLift: 15,
            mergeInto: 'auto',
          }),
          A('house', 'conv30', {
            id: 'syc',
            addr: '7702 Sycamore Dr',
            price: 150000,
            buyIn: 40,
            rent: 1625,
            tax: 170,
            ins: 80,
            growth: 4,
            capex: 25000,
            capexMonths: 3,
            liftValue: 30,
            liftIncome: 9,
            exit: 'sell',
            exitMonth: 112,
          }),
          A('business', 'sba7a', {
            id: 'apex',
            addr: 'Apex Property Services',
            price: 1708000,
            rent: 35380,
            growth: 12,
            buyIn: 48,
            exit: 'merge',
            exitMonth: 84,
            exitLift: 20,
            mergeInto: 'freight',
          }),
          A('commercial', 'comm25', {
            id: 'lake',
            addr: 'Lakeview Medical Office',
            price: 5185000,
            rent: 51118,
            tax: 1952,
            ins: 1586,
            hoa: 1098,
            growth: 5,
            buyIn: 60,
            dp: 30,
          }),
          A('business', 'bankbiz', {
            id: 'meridian',
            addr: 'Meridian Staffing Group',
            price: 3965000,
            rent: 64050,
            growth: 8,
            buyIn: 60,
            capex: 300000,
            capexMonths: 9,
            liftValue: 25,
            liftIncome: 15,
            exit: 'sell',
            exitMonth: 204,
          }),
          A('commercial', 'comm25', {
            id: 'east',
            addr: 'Eastgate Shopping Plaza',
            price: 3782000,
            rent: 37820,
            tax: 1586,
            ins: 1281,
            hoa: 854,
            growth: 5,
            buyIn: 80,
            capex: 800000,
            capexMonths: 12,
            liftValue: 20,
            liftIncome: 14,
            exit: 'sell',
            exitMonth: 150,
            dp: 30,
          }),
          A('house', 'conv30', {
            id: 'linden',
            addr: '2914 Linden Way',
            price: 175000,
            buyIn: 90,
            rent: 1825,
            tax: 195,
            ins: 85,
            growth: 4,
          }),
          A('commercial', 'bridge', {
            id: 'river',
            addr: 'Riverside Flex Industrial',
            price: 9760000,
            rent: 98698,
            tax: 3538,
            ins: 2745,
            hoa: 1525,
            growth: 5,
            buyIn: 96,
            capex: 1200000,
            capexMonths: 12,
            liftValue: 18,
            liftIncome: 12,
            exit: 'sell',
            exitMonth: 160,
          }),
          A('commercial', 'comm25', {
            id: 'west',
            addr: 'Westfield Office Park',
            price: 6710000,
            rent: 68320,
            tax: 2562,
            ins: 2013,
            hoa: 1464,
            growth: 5,
            buyIn: 120,
            dp: 30,
          }),
          A('house', 'cashh', {
            id: 'estate',
            addr: 'Lakeshore Waterfront Estate',
            price: 35000000,
            rent: 130000,
            tax: 32000,
            ins: 12000,
            growth: 3.5,
            buyIn: 200,
          }),
        ],
      }),
    );
  };
  /* $38.7M residence scenario (900 Stradella Rd, Los Angeles; Zestimate $38,731,700). Creative financing: seller financing, SBA 504 and 7(a), bridge loan, DSCR, bank term loans, seller notes, the trust's pooled line of credit, partner capital (listed, not needed for purchases). The portfolio's own cash buys the house outright; its rent is the amount the house would rent for, so the carry (tax, insurance, upkeep) is visible and the house never cash-flows negative. */
  const seedStradella = () => {
    const A = newAsset;
    const p = samplePersonal();
    p.capital = [
      { id: 'cap0', name: 'Family and friends', month: 11, amount: 100000 },
      { id: 'cap1', name: 'Seed partners', month: 17, amount: 4400000 },
      { id: 'cap2', name: 'Growth partners', month: 47, amount: 4170000 },
      { id: 'cap3', name: 'Institutional partner', month: 79, amount: 7490000 },
      { id: 'cap4', name: 'Follow-on partner', month: 119, amount: 2820000 },
    ];
    return netCosts(
      normalize({
        added: ak(),
        g: Object.assign({}, GDEF, { otherDebt: 450 }),
        p,
        houses: [
          A('house', 'conv30', {
            id: 'maple',
            addr: '1412 Maple Ridge Dr',
            status: 'owned',
            price: 185000,
            rate: 6.5,
            paid: 18,
            extra: 600,
            rent: 1900,
            tax: 215,
            ins: 90,
            growth: 4,
          }),
          A('house', 'conv30', {
            id: 'cedar',
            addr: '2207 Cedar Hollow Ln',
            status: 'owned',
            price: 165000,
            rate: 6.75,
            paid: 30,
            extra: 400,
            rent: 1750,
            tax: 180,
            ins: 85,
            growth: 4,
          }),
          A('business', 'sba7a', {
            id: 'auto',
            addr: 'Precision Auto Care',
            status: 'owned',
            price: 1100000,
            paid: 12,
            rent: 34000,
            growth: 9,
          }),
          A('house', 'conv30', {
            id: 'ridge',
            addr: '5521 Ridgeview Ct',
            price: 140000,
            buyIn: 12,
            rent: 1525,
            tax: 160,
            ins: 75,
            growth: 4,
            capex: 28000,
            capexMonths: 4,
            liftValue: 30,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 42,
          }),
          A('commercial', 'sellerc', {
            id: 'north',
            addr: 'Northgate Retail Strip',
            price: 1159000,
            rent: 11712,
            tax: 549,
            ins: 427,
            hoa: 305,
            growth: 5,
            buyIn: 18,
          }),
          A('house', 'conv30', {
            id: 'birch',
            addr: '908 Birchwood Ct',
            price: 195000,
            rent: 2000,
            tax: 220,
            ins: 90,
            growth: 4,
            capex: 30000,
            capexMonths: 4,
            liftValue: 25,
            liftIncome: 8,
            exit: 'sell',
            exitMonth: 56,
          }),
          A('business', 'bankbiz', {
            id: 'bridgeway',
            addr: 'Bridgeway Software',
            price: 8235000,
            rent: 109800,
            growth: 8,
            buyIn: 24,
            exit: 'sell',
            exitMonth: 228,
            dp: 40,
          }),
          A('business', 'bankbiz', {
            id: 'freight',
            addr: 'Summit Freight & Logistics',
            price: 4758000,
            rent: 86925,
            growth: 6.33,
            buyIn: 30,
          }),
          A('house', 'dscr', {
            id: 'willow',
            addr: '3350 Willow Bend Rd',
            price: 210000,
            rent: 2125,
            tax: 235,
            ins: 95,
            growth: 4,
          }),
          A('commercial', 'sba504', {
            id: 'harbor',
            addr: 'Harbor St Self-Storage',
            price: 3843000,
            rent: 38338,
            tax: 1647,
            ins: 1372,
            hoa: 824,
            growth: 5,
            buyIn: 36,
            dp: 20,
          }),
          A('business', 'sba7a', {
            id: 'keystone',
            addr: 'Keystone HVAC Services',
            price: 1342000,
            rent: 28060,
            growth: 10,
            buyIn: 36,
            exit: 'merge',
            exitMonth: 72,
            exitLift: 15,
            mergeInto: 'auto',
          }),
          A('house', 'conv30', {
            id: 'syc',
            addr: '7702 Sycamore Dr',
            price: 150000,
            buyIn: 40,
            rent: 1625,
            tax: 170,
            ins: 80,
            growth: 4,
            capex: 25000,
            capexMonths: 3,
            liftValue: 30,
            liftIncome: 9,
            exit: 'sell',
            exitMonth: 140,
          }),
          A('business', 'sellerb', {
            id: 'apex',
            addr: 'Apex Property Services',
            price: 2562000,
            rent: 53070,
            growth: 12,
            buyIn: 48,
            exit: 'merge',
            exitMonth: 84,
            exitLift: 20,
            mergeInto: 'freight',
          }),
          A('commercial', 'comm25', {
            id: 'lake',
            addr: 'Lakeview Medical Office',
            price: 7778000,
            rent: 76677,
            tax: 2928,
            ins: 2379,
            hoa: 1647,
            growth: 5,
            buyIn: 60,
            dp: 30,
          }),
          A('business', 'sellerb', {
            id: 'meridian',
            addr: 'Meridian Staffing Group',
            price: 5948000,
            rent: 96075,
            growth: 8,
            buyIn: 60,
            capex: 300000,
            capexMonths: 9,
            liftValue: 25,
            liftIncome: 15,
            exit: 'sell',
            exitMonth: 204,
          }),
          A('commercial', 'sellerc', {
            id: 'east',
            addr: 'Eastgate Shopping Plaza',
            price: 5673000,
            rent: 56730,
            tax: 2379,
            ins: 1922,
            hoa: 1281,
            growth: 5,
            buyIn: 80,
            capex: 800000,
            capexMonths: 12,
            liftValue: 20,
            liftIncome: 14,
            exit: 'sell',
            exitMonth: 150,
          }),
          A('house', 'conv30', {
            id: 'linden',
            addr: '2914 Linden Way',
            price: 175000,
            buyIn: 90,
            rent: 1825,
            tax: 195,
            ins: 85,
            growth: 4,
          }),
          A('commercial', 'bridge', {
            id: 'river',
            addr: 'Riverside Flex Industrial',
            price: 14640000,
            rent: 148047,
            tax: 5307,
            ins: 4118,
            hoa: 2288,
            growth: 5,
            buyIn: 96,
            capex: 1200000,
            capexMonths: 12,
            liftValue: 18,
            liftIncome: 12,
            exit: 'sell',
            exitMonth: 160,
          }),
          A('commercial', 'comm25', {
            id: 'west',
            addr: 'Westfield Office Park',
            price: 10065000,
            rent: 102480,
            tax: 3843,
            ins: 3020,
            hoa: 2196,
            growth: 5,
            buyIn: 120,
            dp: 30,
          }),
          A('house', 'cashh', {
            id: 'stradella',
            addr: '900 Stradella Rd residence',
            price: 38731700,
            rent: 150000,
            tax: 35500,
            ins: 11000,
            growth: 3.5,
            buyIn: 200,
          }),
        ],
      }),
    );
  };
  /* Default portfolio: NOTHING IS OWNED YET (every asset is planned; the Real page starts empty). Smooth growth (each purchase about 23% larger than the one before). TARGETS ARE IN TODAY'S DOLLARS: $125M of net worth and $1.3M a month of cash flow AFTER TAX (the user's target) at the end of the 28 years, i.e. about $286M and $2.98M a month after tax in future dollars at 3% a year of cost increase. This plan reaches about $131.7M of net worth and $1.38M a month AFTER TAX ($1.95M before tax) in today's dollars with 36 assets (the 35 generated ones plus 704 Lost Creek Cir; the last purchase is bought in month 271). Prices here are TODAY'S prices (nothing is inflated). Built by grader/logic/gen-plan.js: SBAMAX=2.2e6 BIZMOD=4 CFMIN=60 RENO=25000,30000,15000,10000 TX=0.0017 INSF=35 HY=0.0108 CAP0=7.0 DSCRX=0.25 MULTS=2.9,3.4,3.9,4.7,5.1 BASE=35000 STEP=1.23 OUT=1 node gen-plan.js 35 (BIZMOD=4: one in four of the big purchases is a business, the rest are commercial buildings, which carry more cash flow per dollar of net worth). The first asset has no trust to borrow from, so it is paid from your savings above the cash cushion plus the job money saved since; every later asset is paid by the trust (the borrowing room and reinvested cash flow of everything bought before it) plus your job money. The first four homes get a renovation paid from that cash (not financed): the new appraisal adds 1.4x the rehab cost to the price and rent lifts 10%. Homes cash flow positive. Commercial and business loans carry a lender DSCR at least 0.25 above the minimum. Businesses are priced at 2.9x to 5.1x of yearly owner profit; the SBA 7(a) loans never pass $5M outstanding at once. The trust decides every purchase month (each row's buyIn is 0 = as soon as the money is there). Commercial rows carry realistic gross tax, insurance and CAM that tenants repay under NNN leases (85%), at cap rates of 7 to 8%. Growth is 4%/yr for everything. No partner or investor money. It needs about $2,000 a month of job money left over after living costs; with much less, the early purchases come later and the plan ends well short (see the Checks block). (The last business, Lighthouse Security, is hand-set to $655,500/mo of owner profit, 5.07x, instead of the generator's $651,800.) Existing devices keep their own saved portfolio: this default is only for a fresh install or a reset. */
  /* 704 Lost Creek Cir, Stone Mountain GA (prototype/listing-import/704-lost-creek-cir.house.json): built with fromListing, the same helper the importer uses, plus the user's own renovation ($17,000, after-repair value $245,000) */
  const lostCreek = () => {
    const L = fromListing({
      schema: 'house-listing/1',
      address: '704 Lost Creek Cir, Stone Mountain, GA 30088',
      price: { value: 140000 },
      rentMonthly: { value: 1887 },
      taxAnnual: { value: 2070 },
      insuranceAnnual: { value: 2400 },
      hoaMonthly: { value: null },
    });
    return newAsset(
      'house',
      'conv30',
      Object.assign({ id: 'lostcreek' }, L.patch, {
        growth: 4,
        buyIn: 0,
        capex: 17000,
        capexMonths: 3,
        arv: 245000,
      }),
    );
  };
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
  /* SEP1 (replaces SMP1): a loaded sample is a PLAN. It brings planned assets only and leaves what you own on Real exactly as it is.
     The small samples (80-seeds-samples.js and seed below) were written with 3 assets already owned. samplePlan turns those into the plan's first buys: the auto repair shop first (its income pays for the rest), then the two homes, from $150,000 of savings. Every later asset, loan and price stays as written. */
  const SAMPLE_CASH = 150000;
  function samplePlan(S) {
    const own = S.houses.filter((h) => h.status === 'owned');
    if (!own.length) return S;
    own.forEach((h) => {
      h.status = 'planned';
      h.paid = 0;
      h.buyIn = 0;
      h.boughtOn = null;
    });
    const first = (h) => (h.type === 'business' ? 0 : 1);
    S.houses = own.sort((a, b) => first(a) - first(b)).concat(S.houses.filter((h) => own.indexOf(h) < 0));
    if (S.p) S.p.cash = Math.max(SAMPLE_CASH, +S.p.cash || 0);
    return S;
  }
  /* SMP2: what the person did inside a loaded sample is theirs: an asset they added (its id is not in S.sampleIds) and have not bought is carried to the next sample too, as planned, after everything else. It replaces the sample's own copy of the same home. */
  const addedPlannedOf = (S) => {
    const ids = S && Array.isArray(S.sampleIds) ? S.sampleIds : null;
    return ids ? ((S && S.houses) || []).filter((h) => h && h.status !== 'owned' && ids.indexOf(h.id) < 0) : [];
  };
  /* the portfolio after loading a sample: the sample's plan, then the planned assets the person added to the last one, with every owned asset of the current portfolio in front, untouched. S.sampleIds lists what the sample itself brought. */
  function sampleFor(seed, current) {
    const S = samplePlan(seed()),
      real = ((current && current.houses) || []).filter((h) => h && h.status === 'owned').map((h) => JSON.parse(JSON.stringify(h)));
    addedPlannedOf(current).forEach((r) => {
      const k = addrKey(r);
      S.houses = S.houses.filter((x) => !(x.id === r.id || (k && addrKey(x) === k)));
      const h = JSON.parse(JSON.stringify(r));
      S.houses.push(h);
      register(S, h);
      h.mine = 1;
    });
    /* an id names one asset: a sample asset whose id is already used on Real gets another one */
    const used = new Set(real.map((h) => h.id));
    S.houses.forEach((h) => {
      if (!used.has(h.id)) return;
      const was = h.id;
      h.id = freeId(S.houses.concat(real), was + '-p');
      S.houses.forEach((x) => {
        if (x.mergeInto === was) x.mergeInto = h.id;
      });
    });
    S.sampleIds = S.houses.filter((h) => !h.mine).map((h) => h.id);
    S.houses.forEach((h) => delete h.mine);
    if (current && Array.isArray(current.sampleOwned)) S.sampleOwned = current.sampleOwned.filter((id) => used.has(id)); /* which owned assets came from a sample loaded before SEP1: kept as it was */
    S.houses = real.concat(S.houses);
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
  /* SEP1 round 2: the same home on both pages. Real and Planned are two separate portfolios, so a home that is on both is two assets, one in each:
     - a planned asset you buy STAYS in Planned and a copy of it goes on Real (buyCopy);
     - 'Load my Real homes into Planned' puts a planned copy of each Real home at the end of the plan (planFromReal).
     The planned one keeps h.realId = the id of its Real twin (additive; it also stays after the Real one is deleted, so the app never adds it again by itself). Two assets with the same address are twins too. */
  const NAMELESS = /^(untitled|new (home|commercial property|business)\b)/;
  function addrKey(h) {
    const a = String((h && h.addr) || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return !a || (h && h.area) || NAMELESS.test(a) ? '' : a; /* a default name or an area-only name ('Home in 30101') does not say which home it is */
  }
  function isTwin(planned, real) {
    if (planned.realId && planned.realId === real.id) return true;
    const k = addrKey(planned);
    return !!k && k === addrKey(real);
  }
  const realTwin = (S, h) => (S.houses || []).find((r) => r.status === 'owned' && r.id === h.realId) || (S.houses || []).find((r) => r.status === 'owned' && isTwin(h, r)) || null;
  const planTwin = (S, r) => (S.houses || []).find((h) => h.status !== 'owned' && h.realId === r.id) || (S.houses || []).find((h) => h.status !== 'owned' && isTwin(h, r)) || null;
  function freeId(list, want) {
    let id = want,
      n = 2;
    while (list.some((h) => h.id === id)) id = want + n++;
    return id;
  }
  /* a planned asset was bought: it stays in Planned, and Real gets one copy. A home that is already on Real is only linked: nothing there is changed or added. o = { on: 'YYYY-MM-DD' the day it was bought, paid: months since }. Returns { id, added } (null: no such planned asset). */
  function buyCopy(S, id, o) {
    const h = S.houses.find((x) => x.id === id && x.status !== 'owned');
    if (!h) return null;
    const have = realTwin(S, h);
    if (have) {
      h.realId = have.id;
      return { id: have.id, added: false };
    }
    const c = JSON.parse(JSON.stringify(h));
    c.id = freeId(S.houses, id + '-r');
    ['realId', 'buyFix', 'buyYm'].forEach((k) => delete c[k]);
    Object.assign(c, { status: 'owned', buyIn: 0, target: '', paid: Math.max(0, Math.round((o && +o.paid) || 0)), boughtOn: (o && o.on) || null });
    const into = c.mergeInto && S.houses.find((x) => x.id === c.mergeInto),
      twin = into && into.status !== 'owned' && realTwin(S, into);
    if (twin) c.mergeInto = twin.id;
    S.houses.push(c);
    register(S, c);
    h.realId = c.id;
    return { id: c.id, added: true };
  }
  /* planned assets whose own pinned buy month (h.buyYm, set by the user) has come and that were never copied to Real. A date the plan picks itself moves with the plan, so it never counts as bought. */
  const dueCopies = (S, todayIso) => (S.houses || []).filter((h) => h.status !== 'owned' && h.buyFix === true && !h.realId && ymOk(h.buyYm) && ymIndex(todayIso, h.buyYm) <= 0);
  /* the owned assets that have no planned twin yet, in Real's order */
  const realToPlan = (S) => (S.houses || []).filter((r) => r.status === 'owned' && !planTwin(S, r));
  /* one tap: a planned copy of each of them after everything already planned. Nothing on Real changes and nothing planned is replaced or moved. Returns the new ids. */
  function planFromReal(S) {
    const map = {},
      made = realToPlan(S).map((r) => {
        const c = JSON.parse(JSON.stringify(r));
        c.id = map[r.id] = freeId(S.houses, r.id + '-p');
        Object.assign(c, { status: 'planned', paid: 0, buyIn: 0, boughtOn: null, target: '', realId: r.id });
        S.houses.push(c);
        register(S, c);
        return c;
      });
    made.forEach((c) => {
      if (map[c.mergeInto]) c.mergeInto = map[c.mergeInto];
    });
    return made.map((c) => c.id);
  }
  /* ---------- list order = buy order; the trust (everything earlier in the list) funds each purchase ---------- */
  const catOf = (h) => h.type || 'house';
  /* Sort the list once into purchase order (owned first; ties keep their order). S.orderV marks it done so a saved order is never re-sorted. */
  /* Sort key of purchase order: an owned asset was bought 'paid' months ago, so the oldest comes first; a planned one goes by its purchase month (unfunded last). */
  const buyKey = (h, pl) =>
    h.status === 'owned' ? -(+h.paid || 0) : isFinite(pl.purchase[h.id]) ? pl.purchase[h.id] : 1e9;
  /* THE numbering policy, the one source of truth for every '#N' and buy-number badge. Numbers are contiguous from 1 in purchase order inside the portfolio view an asset belongs to:
     Planned view = every asset that is not owned (sold-in-plan ones keep their place), counted in list order, because the trust buys in list order and an asset is never bought before one above it
     (so list order IS purchase order; an unfunded asset keeps its list place instead of jumping to the end). Real view = every owned asset, oldest first (ties keep list order).
     Nothing is stored on the asset; numbers are recomputed from the list on every render, so removing an asset shifts every later number down by one at once.
     Returns { num: {id: n}, view: {id: 'planned' | 'owned'}, count: {planned, owned} }. pl is the plan (kept as a parameter so a future rule can use purchase months). */
  function numbering(S, pl) {
    const num = {},
      view = {},
      count = { planned: 0, owned: 0 };
    ['planned', 'owned'].forEach((v) => {
      const own = v === 'owned',
        list = S.houses.map((h, i) => [h, i]).filter(([h]) => (h.status === 'owned') === own);
      if (own) list.sort((a, b) => buyKey(a[0], pl) - buyKey(b[0], pl) || a[1] - b[1]);
      list.forEach(([h], k) => {
        num[h.id] = k + 1;
        view[h.id] = v;
      });
      count[v] = list.length;
    });
    return { num, view, count };
  }
  function orderByBuy(S) {
    const pl = plan(plannedOnly(S)) /* SEP1: what you own does not reorder the planned buys (an owned asset sorts by its own bought date) */,
      rk = (h) => buyKey(h, pl);
    S.houses = S.houses
      .map((h, i) => [h, i])
      .sort((a, b) => rk(a[0]) - rk(b[0]) || a[1] - b[1])
      .map((x) => x[0]);
    S.orderV = 2;
    return S;
  }
  /* Funding no longer uses per-asset links: the trust (everything earlier in the list plus what is owned today) funds each purchase, so the list order IS the funding order and nothing needs relinking.
     The old h.target field is kept only so old saves load; it is ignored by plan(). relink() just clears it. */
  function relink(S) {
    S.houses.forEach((h) => {
      h.target = '';
    });
    return S;
  }
  /* creation sequence: the latest asset added in a category is the one with the highest seq (assets from before this feature have none: list position decides) */
  function register(S, h) {
    S.seq = (+S.seq || 0) + 1;
    h.seq = S.seq;
    h.created = Date.now();
    return h;
  }
  function latestOf(list) {
    let best = null,
      bs = -Infinity;
    list.forEach((h) => {
      const q = h.seq != null && isFinite(+h.seq) ? +h.seq : -1;
      if (q >= bs) {
        bs = q;
        best = h;
      }
    });
    return best;
  }
  /* copy names: "<base> (copy)", "<base> (copy1)", "<base> (copy2)" ...; <base> is the name without a trailing (copy) / (copyN); the first suffix no asset uses is taken; the whole suffix survives the 80-character limit */
  function copyName(S, name) {
    const base = String(name == null ? '' : name)
        .replace(/\s*\(copy\d*\)\s*$/, '')
        .replace(/\s+$/, ''),
      used = new Set(S.houses.map((h) => h.addr));
    for (let n = 0; ; n++) {
      const suf = ' (copy' + (n ? n : '') + ')',
        nm = base.slice(0, Math.max(0, 80 - suf.length)).replace(/\s+$/, '') + suf;
      if (!used.has(nm)) return nm;
    }
  }
  function duplicate(S, id) {
    const i = S.houses.findIndex((h) => h.id === id);
    if (i < 0) return null;
    const o = S.houses[i],
      c = JSON.parse(JSON.stringify(o));
    c.id = 'h' + Date.now().toString(36) + uid++;
    c.addr = copyName(S, o.addr);
    c.status = 'planned';
    c.paid = 0;
    c.target = '';
    c.fresh = false;
    c.listingUrl = '';
    delete c.realId; /* SEP1: a duplicate is another home, not the one on Real */
    register(S, c);
    S.houses.splice(i + 1, 0, c);
    return c;
  }
  /* move an asset one step inside its category (visible = ids shown in the category, in order); returns true if the order changed */
  function reorder(S, ids) {
    const set = new Set(ids),
      slots = [];
    S.houses.forEach((h, i) => {
      if (set.has(h.id)) slots.push(i);
    });
    const cur = slots.map((i) => S.houses[i].id);
    if (cur.join() === ids.join()) return false;
    const by = {};
    S.houses.forEach((h) => {
      by[h.id] = h;
    });
    ids.forEach((id, k) => {
      S.houses[slots[k]] = by[id];
    });
    return true;
  }
  /* the buy order = the list order of the planned (not owned) assets, across categories. moveTo puts asset id at position n (1 = first), clamping to 1..count; returns { changed, pos, clamped, ids }. */
  const plannedIds = (S) => S.houses.filter((h) => h.status !== 'owned').map((h) => h.id);
  function moveTo(S, id, n) {
    const ids = plannedIds(S),
      i = ids.indexOf(id);
    if (i < 0) return { changed: false, pos: 0, clamped: false, ids };
    const want = Math.round(+n),
      bad = !isFinite(want),
      pos = bad ? i + 1 : Math.max(1, Math.min(ids.length, want)),
      clamped = bad || pos !== want;
    ids.splice(i, 1);
    ids.splice(pos - 1, 0, id);
    const changed = reorder(S, ids);
    return { changed, pos, clamped, ids };
  }
  /* ---------- purchase EXAMPLES: four typical purchases in each category, one per cost and quality tier (typical, not a quote; research brief in grader/multifamily-research.md).
     One table. To add an example, append one entry: { id, cat: 'house'|'multi'|'commercial'|'business', tier 1-4, tierName, name, type, loanId, units/pack (multi only), f: fields that go on the new asset, why(m) -> [basis text, arithmetic text] }.
     An example is applied through the SAME path as the Add screen (newAsset + applyLoan, plus mfDefaults for multi-family), so the asset it makes is a normal asset the user edits afterwards. */
  const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const pc = (n, d = 1) => String(+(+n).toFixed(d)) + '%';
  const MINDSCR = {
    comm25: 1.25,
    bankbiz: 1.25,
    sba504: 1.15,
    sba7a: 1.15,
    bridge: 1,
    sellerc: 1,
    sellerb: 1,
    dscr: 1,
    conv30: 1,
    conv15: 1,
    cashh: 0,
    cashb: 0,
  }; /* the DSCR a lender usually wants for each single-asset loan (multi-family loans carry their own in MFLOANS) */
  const minDscrOf = (id) => {
    const l = loanById(id);
    return l && l.multi ? l.dscr : MINDSCR[id] != null ? MINDSCR[id] : 1;
  };
  const TYP = 'All figures are typical, not a quote. ';
  const EXAMPLES = [
    {
      id: 'home-s8',
      cat: 'house',
      tier: 1,
      tierName: 'Budget',
      name: 'Section 8 fixer, 3 bed',
      type: 'house',
      loanId: 'dscr',
      arvRule: 70,
      scope: 21000,
      cont: 15,
      fmr: 2182,
      f: {
        price: 110000,
        rent: 1985,
        tax: 192,
        ins: 150,
        hoa: 0,
        capex: Math.round(21000 * 1.15),
        capexMonths: 4,
        arv: 192000,
      },
      why: (m, x) => [
        TYP +
          "A dated 3-bedroom bought well below its repaired value, fixed up, rented to a Section 8 voucher holder and refinanced on the new value. The buy price follows the 70% rule (most you should pay = repaired value x 70% less the rehab). The rehab is a typical scope plus a 15% contingency. Rent sits under the HUD Fair Market Rent that caps a voucher. A DSCR investor loan qualifies on the rent and many lenders accept vouchers. Tax, insurance and the rehab scope are the app's own assumptions. The app counts rent from the purchase month, so the rehab months are not shown as vacancy.",
        '70% rule: ' +
          usd(m.arv) +
          ' x 70% = ' +
          usd(m.arv * 0.7) +
          ' less rehab ' +
          usd(m.capex) +
          ' = ' +
          usd(m.arv * 0.7 - m.capex) +
          ' most to pay; the price is ' +
          usd(m.price) +
          ' (' +
          pc((m.price / m.arv) * 100, 0) +
          ' of repaired value). Rehab ' +
          usd(x.scope) +
          ' x 1.15 = ' +
          usd(m.capex) +
          '. All in ' +
          usd(m.price + m.capex) +
          ' = ' +
          pc(((m.price + m.capex) / m.arv) * 100, 0) +
          ' of repaired value. Rent ' +
          usd(m.rent) +
          ' is ' +
          pc((m.rent / x.fmr) * 100, 0) +
          ' of the Atlanta FY2026 3-bed Fair Market Rent ' +
          usd(x.fmr) +
          '. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing + ' +
          usd(m.capex) +
          ' rehab = ' +
          usd(m.cash) +
          '. Cash flow after the loan ' +
          usd(m.cf) +
          '/mo.',
      ],
    },
    {
      id: 'home-va',
      cat: 'house',
      tier: 2,
      tierName: 'Value-add',
      name: 'Cosmetic update, 3 bed',
      type: 'house',
      loanId: 'dscr',
      scope: 18000,
      cont: 15,
      f: {
        price: 232000,
        rent: 2300,
        tax: 242,
        ins: 142,
        hoa: 0,
        capex: Math.round(18000 * 1.15),
        capexMonths: 3,
        arv: 262000,
        liftIncome: 6,
      },
      why: (m, x) => [
        TYP +
          "A mid-priced house in a steady market (the national median single-family price is about $360,000; affordable and Midwest medians run $150,000-$280,000). A light cosmetic update (floors, paint, kitchen and bath refresh) lifts the appraisal and the rent. No 70% rule here: the deal is the gap between the cost of the work and the value it adds. A DSCR investor loan with 25% down. Scope, tax and insurance are the app's own assumptions.",
        'Rehab ' +
          usd(x.scope) +
          ' x 1.15 = ' +
          usd(m.capex) +
          '. New appraisal ' +
          usd(m.arv) +
          ' = price ' +
          usd(m.price) +
          ' + ' +
          usd(m.arv - m.price) +
          ' (' +
          Math.round(((m.arv - m.price) / m.capex) * 100) / 100 +
          ' x the rehab). Rent ' +
          usd(m.rent) +
          ' rises ' +
          pc(m.lift, 0) +
          ' to ' +
          usd(m.rentAfter) +
          ' after the work. DSCR ' +
          m.dscr.toFixed(2) +
          " on today's rent, " +
          m.dscrAfter.toFixed(2) +
          ' after the lift. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing + ' +
          usd(m.capex) +
          ' rehab = ' +
          usd(m.cash) +
          '. Cash flow after the loan ' +
          usd(m.cf) +
          '/mo.',
      ],
    },
    {
      id: 'home-turnkey',
      cat: 'house',
      tier: 3,
      tierName: 'Turnkey',
      name: 'Move-in-ready rental',
      type: 'house',
      loanId: 'conv30',
      alt: 20,
      f: { price: 245000, rent: 2300, tax: 245, ins: 125, hoa: 0, dp: 30 },
      why: (m, x) => [
        TYP +
          "A near move-in-ready house in a solid neighborhood with a tenant ready to go. You pay close to full market price, so there is no repair margin and no 70% rule: you are buying steady rent and slow growth. At about 7.5% a loan with only 20% down leaves almost nothing, so the example puts 30% down for a safer margin. Tax and insurance are the app's own assumptions.",
        'Rent ' +
          usd(m.rent) +
          ' is ' +
          pc((m.rent / m.price) * 100, 2) +
          ' of the price. Income after vacancy, tax, insurance, repairs and management ' +
          usd(m.noi) +
          '/mo. Loan ' +
          usd(m.loan) +
          ' at 7.5% = ' +
          usd(m.pay) +
          '/mo, so cash flow ' +
          usd(m.cf) +
          '/mo (DSCR ' +
          m.dscr.toFixed(2) +
          '). With 20% down it would be ' +
          usd(m.altCf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'home-exec',
      cat: 'house',
      tier: 4,
      tierName: 'Premium',
      name: 'Executive home',
      type: 'house',
      loanId: 'cashh',
      f: { price: 620000, rent: 4300, tax: 568, ins: 250, hoa: 120 },
      why: (m, x) => [
        TYP +
          "A higher-end house in a strong school district rented to a long-stay tenant. Rent is a small share of the price, so the yield is low and most of the return is value growth. At today's rates a loan would cost more than the house earns, so the example is bought with cash and the trust can borrow against it later. Tax, insurance and HOA are the app's own assumptions; the research found no reliable luxury-rental data.",
        'Rent ' +
          usd(m.rent) +
          ' is ' +
          pc((m.rent / m.price) * 100, 2) +
          ' of the price. Income after vacancy, tax, insurance, HOA, repairs and management ' +
          usd(m.noi) +
          '/mo = ' +
          pc(m.cap, 1) +
          ' a year on the price. A 20%-down loan would cost ' +
          usd(m.altPay) +
          '/mo, more than the income, so cash flow would be ' +
          usd(m.altCf) +
          '/mo. Cash needed ' +
          usd(m.price) +
          ' + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },

    {
      id: 'multi-hack',
      cat: 'multi',
      tier: 1,
      tierName: 'House hack',
      name: 'Fourplex, live in one unit',
      type: 'house',
      loanId: 'mfFha',
      units: 4,
      pack: false,
      f: { price: 520000, rent: 6200, },
      why: (m, x) => [
        TYP +
          "A fourplex where you live in one unit and rent the other three. FHA allows 3.5% down on 2-4 units you live in (580+ score, move in within about 60 days, stay a year) and adds mortgage insurance. The unit you live in is counted at market rent, because it replaces the rent you would pay elsewhere. Tax, insurance, management, repairs and reserves are the app's per-unit multi-family defaults.",
        m.units +
          ' units x ' +
          usd(m.rent / m.units) +
          ' = ' +
          usd(m.rent) +
          '/mo; price ' +
          usd(m.price) +
          ' = ' +
          usd(m.price / m.units) +
          ' a unit. Income after vacancy and costs ' +
          usd(m.noi) +
          '/mo. Loan ' +
          usd(m.loan) +
          ' (3.5% down, 1.75% mortgage insurance financed) plus insurance = ' +
          usd(m.pay) +
          '/mo, so cash flow ' +
          usd(m.cf) +
          '/mo (DSCR ' +
          m.dscr.toFixed(2) +
          ', FHA looks for 1.0). Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'multi-s8pack',
      cat: 'multi',
      tier: 2,
      tierName: 'Section 8 pack',
      name: 'Pack of 8 houses',
      type: 'house',
      loanId: 'mfBlanket',
      units: 8,
      pack: true,
      f: { price: 944000, rent: 12000 },
      why: (m, x) => [
        TYP +
          "Eight older single-family houses bought together and financed on one blanket (portfolio) loan, rented to voucher holders. Rent is set well under the Atlanta FY2026 3-bedroom Fair Market Rent of $2,182 because the houses are older and in a lower-cost area. Management is 10% (scattered houses and voucher paperwork cost more). Tax, insurance and repairs are the app's per-house pack defaults. Ask for release clauses so you can sell one house at a time.",
        m.units +
          ' houses x ' +
          usd(m.price / m.units) +
          ' = ' +
          usd(m.price) +
          '; rent ' +
          usd(m.rent / m.units) +
          ' each = ' +
          pc((m.rent / m.units / 2182) * 100, 0) +
          ' of $2,182. Income after vacancy and costs ' +
          usd(m.noi) +
          '/mo. Blanket loan ' +
          usd(m.loan) +
          ' (75%) = ' +
          usd(m.pay) +
          '/mo, so cash flow ' +
          usd(m.cf) +
          '/mo (DSCR ' +
          m.dscr.toFixed(2) +
          ', needs 1.15). Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'multi-20va',
      cat: 'multi',
      tier: 3,
      tierName: 'Value-add',
      name: '20-unit building',
      type: 'house',
      loanId: 'mfBank5',
      units: 20,
      pack: false,
      perUnitWork: 6000,
      cont: 15,
      capRate: 7,
      f: {
        price: 1960000,
        rent: 22000,
        capex: Math.round(20 * 6000 * 1.15),
        capexMonths: 9,
        arv: 2520000,
        liftIncome: 11,
        dp: 30,
      },
      why: (m, x) => [
        TYP +
          "A tired 20-unit building with below-market rents. You renovate units as they turn over, raise rents and later refinance into an agency or HUD loan. A bank loan fits the work period: 5-year balloon, 25-year schedule. Banks size it to a 1.25 DSCR on today's rent, so it lends 70% rather than 75%. Per-unit costs are the app's multi-family defaults for 20-49 units (6% management, a part-time maintenance tech).",
        'Work ' +
          usd(x.perUnitWork) +
          ' a unit x 20 x 1.15 = ' +
          usd(m.capex) +
          '. Rent today ' +
          usd(m.rent) +
          ' (' +
          usd(m.rent / m.units) +
          ' a unit) rises ' +
          pc(m.lift, 0) +
          ' to ' +
          usd(m.rentAfter) +
          '. Income ' +
          usd(m.noi) +
          '/mo today, ' +
          usd(m.noiAfter) +
          ' after. New value = ' +
          usd(m.noiAfter) +
          ' x 12 / ' +
          x.capRate +
          '% cap = ' +
          usd((m.noiAfter * 12) / (x.capRate / 100)) +
          ', stated ' +
          usd(m.arv) +
          '. Loan ' +
          usd(m.loan) +
          ' (70%) = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' today, ' +
          m.dscrAfter.toFixed(2) +
          ' after (needs 1.25). Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing + ' +
          usd(m.capex) +
          ' work = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'multi-50',
      cat: 'multi',
      tier: 4,
      tierName: 'Stabilized',
      name: '50-unit building',
      type: 'house',
      loanId: 'mfAgency',
      units: 50,
      pack: false,
      f: { price: 6000000, rent: 63750 },
      why: (m, x) => [
        TYP +
          "A full, well-run 50-unit building financed with a Fannie Mae / Freddie Mac loan: about 75% of the price, 10-year term, 30-year schedule, usually no personal guarantee, DSCR of about 1.25. At this size it needs professional management (5% fee plus an on-site manager in other costs). Per-unit tax, insurance, reserves and other costs are the app's multi-family defaults for 50+ units.",
        m.units +
          ' units x ' +
          usd(m.rent / m.units) +
          ' = ' +
          usd(m.rent) +
          '/mo; price ' +
          usd(m.price) +
          ' = ' +
          usd(m.price / m.units) +
          ' a unit. Income after vacancy and costs ' +
          usd(m.noi) +
          '/mo = ' +
          pc(m.cap, 1) +
          ' cap rate. Loan ' +
          usd(m.loan) +
          ' at 6.4% = ' +
          usd(m.pay) +
          '/mo, so cash flow ' +
          usd(m.cf) +
          '/mo (DSCR ' +
          m.dscr.toFixed(2) +
          ', needs 1.25). Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },

    {
      id: 'comm-nnn',
      cat: 'commercial',
      tier: 1,
      tierName: 'Net lease',
      name: 'Small net-lease building',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.8,
      capBand: [6, 9],
      f: { price: 1650000, rent: 12775, tax: 1100, ins: 350, hoa: 0, nnn: 100, dp: 40 },
      why: (m, x) => [
        TYP +
          "A small single-tenant building (a quick-service or pharmacy-type pad) on a long triple-net lease: the tenant repays all tax and insurance. CBRE's H1 2026 survey puts single-tenant net lease cap rates near 6.8%. The price comes from income / cap rate. The app deducts its own 7% vacancy, 8% management and 1% yearly repairs, so the cap rate it shows (" +
          pc(m.cap, 1) +
          ') is after those. Banks size to a 1.25 DSCR, so the loan is 60% and you put 40% down.',
        "Income after the app's costs " +
          usd(m.noi) +
          '/mo x 12 = ' +
          usd(m.noi * 12) +
          ' / price ' +
          usd(m.price) +
          ' = ' +
          pc(m.cap, 2) +
          ' cap. Loan ' +
          usd(m.loan) +
          ' at 7.25% over 25 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (bank wants 1.25), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'comm-strip',
      cat: 'commercial',
      tier: 2,
      tierName: 'Strip center',
      name: 'Neighborhood strip center',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.6,
      capBand: [6, 9],
      f: { price: 3800000, rent: 29400, tax: 2500, ins: 800, hoa: 1400, nnn: 90, dp: 40 },
      why: (m, x) => [
        TYP +
          "A small neighborhood strip center with several tenants (services, food, a convenience anchor). Leases are mostly triple net: tenants repay 90% of tax, insurance and common-area costs. CBRE's H1 2026 survey shows small strip centers at about 6.4-6.6%. Price = income / cap rate, using the app's own cap rate after vacancy, management and repairs. A bank loan at 60% to meet a 1.25 DSCR.",
        "Income after the app's costs " +
          usd(m.noi) +
          '/mo x 12 = ' +
          usd(m.noi * 12) +
          ' / price ' +
          usd(m.price) +
          ' = ' +
          pc(m.cap, 2) +
          ' cap. Loan ' +
          usd(m.loan) +
          ' at 7.25% over 25 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (bank wants 1.25), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'comm-flex',
      cat: 'commercial',
      tier: 3,
      tierName: 'Industrial',
      name: 'Industrial flex building',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.2,
      capBand: [5, 8],
      f: { price: 6000000, rent: 44475, tax: 3500, ins: 1200, hoa: 1800, nnn: 80, dp: 45 },
      why: (m, x) => [
        TYP +
          "A multi-tenant light-industrial / flex building (small bays with an office front) in a secondary market. CBRE's H1 2026 survey shows industrial at about 5.2% nationally; this example uses a wider 6.2% (the app's own assumption) for a smaller secondary-market building. Tenants repay 80% of tax, insurance and common-area costs. A bank loan at 55% to meet a 1.25 DSCR.",
        "Income after the app's costs " +
          usd(m.noi) +
          '/mo x 12 = ' +
          usd(m.noi * 12) +
          ' / price ' +
          usd(m.price) +
          ' = ' +
          pc(m.cap, 2) +
          ' cap. Loan ' +
          usd(m.loan) +
          ' at 7.25% over 25 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (bank wants 1.25), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'comm-office',
      cat: 'commercial',
      tier: 4,
      tierName: 'Office',
      name: 'Office building',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.9,
      capBand: [7, 10],
      f: { price: 8800000, rent: 82650, tax: 6000, ins: 1800, hoa: 3400, nnn: 60, dp: 30 },
      why: (m, x) => [
        TYP +
          "A larger multi-tenant office building. CBRE's H1 2026 survey shows office at about 7.9% (Class A about 6.0%), so the buyer is paid more income for more leasing risk. Tenants repay 60% of tax, insurance and common-area costs (gross-style leases repay less). Price = income / cap rate, using the app's own cap rate after vacancy, management and repairs. A bank loan at 70% meets a 1.25 DSCR at this higher cap rate.",
        "Income after the app's costs " +
          usd(m.noi) +
          '/mo x 12 = ' +
          usd(m.noi * 12) +
          ' / price ' +
          usd(m.price) +
          ' = ' +
          pc(m.cap, 2) +
          ' cap. Loan ' +
          usd(m.loan) +
          ' at 7.25% over 25 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (bank wants 1.25), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },

    {
      id: 'biz-vend',
      cat: 'business',
      tier: 1,
      tierName: 'Route',
      name: 'Vending route',
      type: 'business',
      loanId: 'sellerb',
      multRange: [2, 3],
      f: { price: 58000, rent: 2000, revenue: 4000, margin: 50, dp: 50, managerPct: 3, mgmtSrc: 'size' },
      why: (m, x) => [
        TYP +
          "A small route of vending machines, mostly run by one owner. Small vending businesses sell for about 1.2 times yearly revenue and 2.3-2.5 times the owner's earnings (the median sale is about $47,500). The owner profit here is before any pay to yourself, as in broker listings (SDE). The seller carries half the price on a note, which is common for a business this size (sellers usually carry 10-50%).",
        'Revenue ' +
          usd(m.revenue) +
          '/mo x 12 = ' +
          usd(m.revenue * 12) +
          ' a year; margin ' +
          m.margin +
          '% gives owner profit ' +
          usd(m.rent) +
          '/mo = ' +
          usd(m.rent * 12) +
          ' a year. Price ' +
          usd(m.price) +
          ' = ' +
          m.mult.toFixed(1) +
          ' x profit and ' +
          (m.price / (m.revenue * 12)).toFixed(1) +
          ' x revenue. Seller note ' +
          usd(m.loan) +
          ' at 7% over 5 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(1) +
          ', cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'biz-laundry',
      cat: 'business',
      tier: 2,
      tierName: 'Laundromat',
      name: 'Laundromat',
      type: 'business',
      loanId: 'sba7a',
      multRange: [3, 5],
      f: { price: 335000, rent: 7000, revenue: 20000, margin: 35, managerPct: 3, mgmtSrc: 'size' },
      why: (m, x) => [
        TYP +
          'A single-store laundromat with newer machines and a long lease. Laundromats usually sell for 3-5 times yearly owner profit (2-3 times when the machines are old or the lease is short). Buyers often use an SBA 7(a) loan: 10% down, about 10 years. SBA lenders also look at what you pay yourself, so treat the DSCR below as a rough check.',
        'Revenue ' +
          usd(m.revenue) +
          '/mo x 35% margin = owner profit ' +
          usd(m.rent) +
          '/mo = ' +
          usd(m.rent * 12) +
          ' a year. Price ' +
          usd(m.price) +
          ' = ' +
          m.mult.toFixed(1) +
          ' x profit and ' +
          (m.price / (m.revenue * 12)).toFixed(2) +
          ' x revenue. Loan ' +
          usd(m.loan) +
          ' at 9.75% over 10 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (SBA wants 1.15), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'biz-hvac',
      cat: 'business',
      tier: 3,
      tierName: 'Services',
      name: 'HVAC service company',
      type: 'business',
      loanId: 'sba7a',
      multRange: [2.5, 5],
      f: { price: 1075000, rent: 27930, revenue: 133000, margin: 21, managerPct: 5.4, mgmtSrc: 'size' },
      why: (m, x) => [
        TYP +
          'A home-services company (heating and air) with a crew of technicians, a customer list and a service-agreement base. Home-services businesses with under $1 million of owner profit sell for about 2.5-5 times that profit. Buyers often use an SBA 7(a) loan. The seller usually stays a few months to hand over the customers. SBA lenders also look at what you pay yourself, so treat the DSCR below as a rough check.',
        'Revenue ' +
          usd(m.revenue) +
          '/mo x 21% margin = owner profit ' +
          usd(m.rent) +
          '/mo = ' +
          usd(m.rent * 12) +
          ' a year. Price ' +
          usd(m.price) +
          ' = ' +
          m.mult.toFixed(1) +
          ' x profit and ' +
          (m.price / (m.revenue * 12)).toFixed(2) +
          ' x revenue. Loan ' +
          usd(m.loan) +
          ' at 9.75% over 10 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (SBA wants 1.15), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
    {
      id: 'biz-sba',
      cat: 'business',
      tier: 4,
      tierName: 'Established',
      name: 'Established company, SBA 7(a)',
      type: 'business',
      loanId: 'sba7a',
      multRange: [4, 7],
      f: { price: 5250000, rent: 105000, revenue: 750000, margin: 14, managerPct: 8.1, mgmtSrc: 'size' },
      why: (m, x) => [
        TYP +
          'A larger established company (about $9 million of yearly revenue, a management team under the owner) bought with an SBA 7(a) loan. Businesses above $1 million of owner profit sell for about 4-7 times that profit (EBITDA). The SBA 7(a) loan caps at $5 million, so the price is set so the loan stays under it. SBA lenders also look at what you pay yourself, so treat the DSCR below as a rough check.',
        'Revenue ' +
          usd(m.revenue) +
          '/mo x 14% margin = owner profit ' +
          usd(m.rent) +
          '/mo = ' +
          usd(m.rent * 12) +
          ' a year. Price ' +
          usd(m.price) +
          ' = ' +
          m.mult.toFixed(1) +
          ' x profit and ' +
          (m.price / (m.revenue * 12)).toFixed(2) +
          ' x revenue. Loan ' +
          usd(m.loan) +
          ' (90%, under the $5,000,000 cap) at 9.75% over 10 years = ' +
          usd(m.pay) +
          '/mo: DSCR ' +
          m.dscr.toFixed(2) +
          ' (SBA wants 1.15), cash flow ' +
          usd(m.cf) +
          '/mo. Cash needed ' +
          usd(m.down) +
          ' down + ' +
          usd(m.closing) +
          ' closing = ' +
          usd(m.cash) +
          '.',
      ],
    },
  ];
  /* ---------- BEST AVAILABLE CATALOG (BA0): extra example assets the 'Best available' scan can pick from, on top of the 16 purchase EXAMPLES above (which stay fixed: L11.1).
     DATA ONLY. Each entry is { id, cat: 'house'|'multi'|'commercial'|'business', name, type, loanId, units/pack (multi only), f: the fields that go on the new asset, note, prov }.
     prov = { kind: 'curated' | 'scanned', source: where the figures came from (a market benchmark or an allowed listing page, in words), date: 'YYYY-MM-DD' the figures were read, real: false }.
     real is ALWAYS false: these are typical examples, not live listings and not an offer. Nothing is scraped by the app; entries are typed in by a person (or by an agent from a page the user allowed) with prototype/best-catalog/add-entry.js,
     which checks the schema and appends the entry just before the closing marker below. Procedure and growth plan: agents/playbook/best-available.md. The ids start with 'bc-' and are never reused or renumbered. */
  const BEST_PROV_CURATED = (src) => ({ kind: 'curated', source: src, date: '2026-12-11', real: false });
  const BEST_CATALOG_DATA = [
    {
      id: 'bc-house-midwest-sfr',
      cat: 'house',
      name: 'Midwest single-family rental',
      type: 'house',
      loanId: 'dscr',
      f: { price: 165000, rent: 1550, tax: 230, ins: 115, hoa: 0 },
      note: 'A typical 3-bed rental in a Midwest metro, bought with a DSCR investor loan. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical Midwest single-family figures (price, rent, tax, insurance); not a listing'),
    },
    {
      id: 'bc-house-sunbelt-turnkey',
      cat: 'house',
      name: 'Sun Belt turnkey 4 bed',
      type: 'house',
      loanId: 'conv30',
      f: { price: 330000, rent: 2450, tax: 420, ins: 210, hoa: 40, dp: 25 },
      note: 'A move-in-ready 4-bed in a Sun Belt suburb, 25% down on a 30-year loan. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical Sun Belt single-family figures; not a listing'),
    },
    {
      id: 'bc-house-cash-cheap',
      cat: 'house',
      name: 'Low-price rental, paid in cash',
      type: 'house',
      loanId: 'cashh',
      f: { price: 85000, rent: 1050, tax: 120, ins: 90, hoa: 0 },
      note: 'A low-price 2-bed rental bought with cash, no loan. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical low-price single-family figures; not a listing'),
    },
    {
      id: 'bc-multi-duplex',
      cat: 'multi',
      name: 'Duplex, investor loan',
      type: 'house',
      loanId: 'mfConvInv',
      units: 2,
      pack: false,
      f: { price: 310000, rent: 2900 },
      note: 'A side-by-side duplex bought as an investment (20% down). Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical duplex figures; not a listing'),
    },
    {
      id: 'bc-multi-8unit',
      cat: 'multi',
      name: '8-unit apartment building',
      type: 'house',
      loanId: 'mfBank5',
      units: 8,
      pack: false,
      f: { price: 1100000, rent: 9800 },
      note: 'A small apartment building on a 5-year bank loan. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical small apartment building figures; not a listing'),
    },
    {
      id: 'bc-multi-12unit',
      cat: 'multi',
      name: '12-unit apartment building',
      type: 'house',
      loanId: 'mfSbl',
      units: 12,
      pack: false,
      f: { price: 1650000, rent: 14400 },
      note: 'A 12-unit building on a small-balance loan. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical 12-unit building figures; not a listing'),
    },
    {
      id: 'bc-comm-net-lease',
      cat: 'commercial',
      name: 'Single-tenant net-lease store',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.2,
      capBand: [6, 9],
      f: { price: 2400000, rent: 17500, tax: 1500, ins: 450, hoa: 0, nnn: 100, dp: 40 },
      note: 'One national tenant on a long triple-net lease. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical single-tenant net-lease figures; not a listing'),
    },
    {
      id: 'bc-comm-self-storage',
      cat: 'commercial',
      name: 'Self-storage facility',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.6,
      capBand: [5.5, 9],
      f: { price: 3200000, rent: 24500, tax: 2200, ins: 700, hoa: 0, nnn: 70, dp: 40 },
      note: 'A small self-storage property with a manager on site. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical self-storage figures; not a listing'),
    },
    {
      id: 'bc-comm-medical-office',
      cat: 'commercial',
      name: 'Small medical office',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.0,
      capBand: [6, 9],
      f: { price: 1400000, rent: 11000, tax: 950, ins: 300, hoa: 0, nnn: 100, dp: 35 },
      note: 'A small medical office with two long-term tenants. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical small medical office figures; not a listing'),
    },
    {
      id: 'bc-biz-pool-route',
      cat: 'business',
      name: 'Pool service route',
      type: 'business',
      loanId: 'sba7a',
      multRange: [2.5, 5],
      f: { price: 240000, rent: 4200, revenue: 14000, margin: 30, managerPct: 3, mgmtSrc: 'size' },
      note: 'A route of about 120 weekly pool customers run by a crew. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical route-business figures; not a listing'),
    },
    {
      id: 'bc-biz-car-wash',
      cat: 'business',
      name: 'Hands-off car wash',
      type: 'business',
      loanId: 'sba7a',
      multRange: [3.5, 6],
      f: { price: 1000000, rent: 16687, revenue: 59167, margin: 28.2, managerPct: 4.3, mgmtSrc: 'size' },
      note: 'A car wash run by a general manager, owned absentee (see listing-import/example-hands-off-car-wash.business.json). Typical, not a quote.',
      prov: BEST_PROV_CURATED('BizBuySell car wash benchmarks as recorded in listing-import/example-hands-off-car-wash.business.json; not a listing'),
    },
    {
      id: 'bc-biz-landscaping',
      cat: 'business',
      name: 'Hands-off landscaping company',
      type: 'business',
      loanId: 'sba7a',
      multRange: [2.5, 5.5],
      f: { price: 620000, rent: 10250, revenue: 41000, margin: 25, managerPct: 4, mgmtSrc: 'size' },
      note: 'A landscaping company run by a general manager and crews. Typical, not a quote.',
      prov: BEST_PROV_CURATED('hand-entered typical landscaping-company figures; not a listing'),
    },
    /* BEST-CATALOG-APPEND-MARKER: add-entry.js inserts new entries above this line; do not remove it */
  ];
  /* each catalog entry becomes a normal example (tier 0 = not one of the four tiers, so examplesFor and the Add screen never list it), with a plain 'why' for its (i) text */
  const BEST_CATALOG = BEST_CATALOG_DATA.map((x) =>
    Object.assign({ tier: 0, tierName: 'Catalog', best: true }, x, {
      why: (m) => [TYP + x.note, 'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.'],
    }),
  );
  /* ---------- BEST AVAILABLE CATALOG (BA1): single-family homes, 50 candidates with the existing ones.
     DATA ONLY, same entry schema as 91-best-catalog.js, plus the optional display fields region, beds, baths, sqft, yearBuilt (absent stays valid). Every entry is a TYPICAL example for a region, price band and loan type:
     real: false, prov.kind 'curated' (figures set by market rules of thumb and state average tax and insurance rates; no listing page was read for these, so none is marked 'scanned'). Ids start with 'bc-' and are never reused or renumbered.
     Appended to BEST_CATALOG with the same mapping as 91-best-catalog.js. Append new entries above the marker. */
  const BEST_HOMES_DATA = [
    {
      id: 'bc-house-starter-ranch',
      cat: 'house',
      name: '3 bed / 1 bath ranch, Memphis TN',
      type: 'house',
      loanId: 'cashh',
      region: 'TN-Memphis',
      beds: 3,
      baths: 1,
      sqft: 1050,
      yearBuilt: 1962,
      f: { price: 78000, rent: 1025, tax: 72, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath ranch of about 1,050 sq ft (built about 1962) in the Memphis TN area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-bungalow',
      cat: 'house',
      name: '3 bed / 1 bath bungalow, Cleveland OH',
      type: 'house',
      loanId: 'dscr',
      region: 'OH-Cleveland',
      beds: 3,
      baths: 1,
      sqft: 1150,
      yearBuilt: 1938,
      f: { price: 72000, rent: 1050, tax: 126, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath bungalow of about 1,150 sq ft (built about 1938) in the Cleveland OH area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Cleveland OH single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-duplex-house',
      cat: 'house',
      name: '3 bed / 1 bath bungalow, Detroit MI',
      type: 'house',
      loanId: 'cashh',
      region: 'MI-Detroit',
      beds: 3,
      baths: 1,
      sqft: 1000,
      yearBuilt: 1951,
      f: { price: 64000, rent: 950, tax: 128, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath bungalow of about 1,000 sq ft (built about 1951) in the Detroit MI area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Detroit MI single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-ranch-bhm',
      cat: 'house',
      name: '3 bed / 1.5 bath ranch, Birmingham AL',
      type: 'house',
      loanId: 'dscr',
      region: 'AL-Birmingham',
      beds: 3,
      baths: 1.5,
      sqft: 1200,
      yearBuilt: 1971,
      f: { price: 98000, rent: 1150, tax: 37, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1.5 bath ranch of about 1,200 sq ft (built about 1971) in the Birmingham AL area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Birmingham AL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-kc',
      cat: 'house',
      name: '2 bed / 1 bath cottage, Kansas City MO',
      type: 'house',
      loanId: 'sellerh',
      region: 'MO-KansasCity',
      beds: 2,
      baths: 1,
      sqft: 900,
      yearBuilt: 1948,
      f: { price: 89000, rent: 1125, tax: 82, ins: 65, hoa: 0 },
      note: 'A typical 2 bed / 1 bath cottage of about 900 sq ft (built about 1948) in the Kansas City MO area, bought with seller financing (5-year balloon). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Kansas City MO single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-pgh',
      cat: 'house',
      name: '3 bed / 1 bath row-style house, Pittsburgh PA',
      type: 'house',
      loanId: 'conv30',
      region: 'PA-Pittsburgh',
      beds: 3,
      baths: 1,
      sqft: 1100,
      yearBuilt: 1930,
      f: { price: 95000, rent: 1150, tax: 135, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath row-style house of about 1,100 sq ft (built about 1930) in the Pittsburgh PA area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Pittsburgh PA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-indy',
      cat: 'house',
      name: '3 bed / 1 bath ranch, Indianapolis IN',
      type: 'house',
      loanId: 'fha',
      region: 'IN-Indianapolis',
      beds: 3,
      baths: 1,
      sqft: 1080,
      yearBuilt: 1955,
      f: { price: 118000, rent: 1300, tax: 89, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath ranch of about 1,080 sq ft (built about 1955) in the Indianapolis IN area, bought with an FHA loan (low down payment, live in it first). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-jax',
      cat: 'house',
      name: '3 bed / 1 bath block ranch, Jacksonville FL',
      type: 'house',
      loanId: 'dscr',
      region: 'FL-Jacksonville',
      beds: 3,
      baths: 1,
      sqft: 1100,
      yearBuilt: 1968,
      f: { price: 138000, rent: 1350, tax: 109, ins: 161, hoa: 0 },
      note: 'A typical 3 bed / 1 bath block ranch of about 1,100 sq ft (built about 1968) in the Jacksonville FL area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Jacksonville FL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-col',
      cat: 'house',
      name: '2 bed / 1 bath cottage, Columbus OH',
      type: 'house',
      loanId: 'conv30',
      region: 'OH-Columbus',
      beds: 2,
      baths: 1,
      sqft: 950,
      yearBuilt: 1950,
      f: { price: 112000, rent: 1250, tax: 140, ins: 65, hoa: 0 },
      note: 'A typical 2 bed / 1 bath cottage of about 950 sq ft (built about 1950) in the Columbus OH area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-starter-buf',
      cat: 'house',
      name: '3 bed / 1 bath two-story, Buffalo NY',
      type: 'house',
      loanId: 'dscr',
      region: 'NY-Buffalo',
      beds: 3,
      baths: 1,
      sqft: 1250,
      yearBuilt: 1925,
      f: { price: 105000, rent: 1375, tax: 210, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1 bath two-story of about 1,250 sq ft (built about 1925) in the Buffalo NY area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Buffalo NY single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-col-ranch',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Columbus OH',
      type: 'house',
      loanId: 'conv30',
      region: 'OH-Columbus',
      beds: 3,
      baths: 2,
      sqft: 1400,
      yearBuilt: 1978,
      f: { price: 185000, rent: 1750, tax: 231, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,400 sq ft (built about 1978) in the Columbus OH area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-indy-2story',
      cat: 'house',
      name: '3 bed / 2 bath two-story, Indianapolis IN',
      type: 'house',
      loanId: 'dscr',
      region: 'IN-Indianapolis',
      beds: 3,
      baths: 2,
      sqft: 1500,
      yearBuilt: 1995,
      f: { price: 205000, rent: 1800, tax: 154, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 2 bath two-story of about 1,500 sq ft (built about 1995) in the Indianapolis IN area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-kc-ranch',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Kansas City MO',
      type: 'house',
      loanId: 'fha',
      region: 'MO-KansasCity',
      beds: 3,
      baths: 2,
      sqft: 1350,
      yearBuilt: 1980,
      f: { price: 168000, rent: 1600, tax: 154, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,350 sq ft (built about 1980) in the Kansas City MO area, bought with an FHA loan (low down payment, live in it first). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Kansas City MO single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-dal-ranch',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Dallas TX',
      type: 'house',
      loanId: 'conv30',
      region: 'TX-Dallas',
      beds: 3,
      baths: 2,
      sqft: 1450,
      yearBuilt: 1985,
      f: { price: 255000, rent: 2000, tax: 383, ins: 255, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,450 sq ft (built about 1985) in the Dallas TX area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-hou-2story',
      cat: 'house',
      name: '4 bed / 2.5 bath two-story, Houston TX',
      type: 'house',
      loanId: 'dscr',
      region: 'TX-Houston',
      beds: 4,
      baths: 2.5,
      sqft: 1900,
      yearBuilt: 2004,
      f: { price: 285000, rent: 2100, tax: 451, ins: 285, hoa: 45 },
      note: 'A typical 4 bed / 2.5 bath two-story of about 1,900 sq ft (built about 2004) in the Houston TX area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Houston TX single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-atl-ranch',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Atlanta, 30-yr loan',
      type: 'house',
      loanId: 'conv30',
      region: 'GA-Atlanta',
      beds: 3,
      baths: 2,
      sqft: 1350,
      yearBuilt: 1987,
      f: { price: 235000, rent: 1875, tax: 196, ins: 80, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,350 sq ft (built about 1987) in the Atlanta GA area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-atl-fha',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Atlanta, FHA loan',
      type: 'house',
      loanId: 'fha',
      region: 'GA-Atlanta',
      beds: 3,
      baths: 2,
      sqft: 1300,
      yearBuilt: 1990,
      f: { price: 215000, rent: 1800, tax: 179, ins: 70, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,300 sq ft (built about 1990) in the Atlanta GA area, bought with an FHA loan (low down payment, live in it first). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-clt-townhome',
      cat: 'house',
      name: '3 bed / 2.5 bath townhome, Charlotte NC',
      type: 'house',
      loanId: 'dscr',
      region: 'NC-Charlotte',
      beds: 3,
      baths: 2.5,
      sqft: 1500,
      yearBuilt: 2008,
      f: { price: 285000, rent: 2050, tax: 190, ins: 70, hoa: 185 },
      note: 'A typical 3 bed / 2.5 bath townhome of about 1,500 sq ft (built about 2008) in the Charlotte NC area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Charlotte NC single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-tpa-block',
      cat: 'house',
      name: '3 bed / 2 bath block ranch, Tampa FL',
      type: 'house',
      loanId: 'conv30',
      region: 'FL-Tampa',
      beds: 3,
      baths: 2,
      sqft: 1300,
      yearBuilt: 1972,
      f: { price: 295000, rent: 2075, tax: 246, ins: 418, hoa: 0 },
      note: 'A typical 3 bed / 2 bath block ranch of about 1,300 sq ft (built about 1972) in the Tampa FL area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Tampa FL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-jax-newer',
      cat: 'house',
      name: '4 bed / 2 bath two-story, Jacksonville FL',
      type: 'house',
      loanId: 'dscr',
      region: 'FL-Jacksonville',
      beds: 4,
      baths: 2,
      sqft: 1700,
      yearBuilt: 2012,
      f: { price: 265000, rent: 2075, tax: 210, ins: 309, hoa: 35 },
      note: 'A typical 4 bed / 2 bath two-story of about 1,700 sq ft (built about 2012) in the Jacksonville FL area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Jacksonville FL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-phx-ranch',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Phoenix AZ',
      type: 'house',
      loanId: 'conv30',
      region: 'AZ-Phoenix',
      beds: 3,
      baths: 2,
      sqft: 1250,
      yearBuilt: 1984,
      f: { price: 330000, rent: 2100, tax: 165, ins: 85, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,250 sq ft (built about 1984) in the Phoenix AZ area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Phoenix AZ single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-spk',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Spokane WA',
      type: 'house',
      loanId: 'conv30',
      region: 'WA-Spokane',
      beds: 3,
      baths: 2,
      sqft: 1300,
      yearBuilt: 1975,
      f: { price: 345000, rent: 2150, tax: 288, ins: 85, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,300 sq ft (built about 1975) in the Spokane WA area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Spokane WA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-mem-cash',
      cat: 'house',
      name: '4 bed / 2 bath two-story, Memphis TN',
      type: 'house',
      loanId: 'cashh',
      region: 'TN-Memphis',
      beds: 4,
      baths: 2,
      sqft: 1650,
      yearBuilt: 1998,
      f: { price: 185000, rent: 1750, tax: 170, ins: 65, hoa: 0 },
      note: 'A typical 4 bed / 2 bath two-story of about 1,650 sq ft (built about 1998) in the Memphis TN area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-pgh-2story',
      cat: 'house',
      name: '3 bed / 1.5 bath two-story, Pittsburgh PA',
      type: 'house',
      loanId: 'dscr',
      region: 'PA-Pittsburgh',
      beds: 3,
      baths: 1.5,
      sqft: 1500,
      yearBuilt: 1948,
      f: { price: 155000, rent: 1475, tax: 220, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1.5 bath two-story of about 1,500 sq ft (built about 1948) in the Pittsburgh PA area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Pittsburgh PA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-det-seller',
      cat: 'house',
      name: '3 bed / 1.5 bath colonial, Detroit MI',
      type: 'house',
      loanId: 'sellerh',
      region: 'MI-Detroit',
      beds: 3,
      baths: 1.5,
      sqft: 1350,
      yearBuilt: 1956,
      f: { price: 120000, rent: 1375, tax: 240, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 1.5 bath colonial of about 1,350 sq ft (built about 1956) in the Detroit MI area, bought with seller financing (5-year balloon). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Detroit MI single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-bhm-fha',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Birmingham AL',
      type: 'house',
      loanId: 'fha',
      region: 'AL-Birmingham',
      beds: 3,
      baths: 2,
      sqft: 1450,
      yearBuilt: 1985,
      f: { price: 170000, rent: 1450, tax: 64, ins: 65, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,450 sq ft (built about 1985) in the Birmingham AL area, bought with an FHA loan (low down payment, live in it first). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Birmingham AL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-min',
      cat: 'house',
      name: '3 bed / 1.5 bath rambler, Minneapolis MN',
      type: 'house',
      loanId: 'conv30',
      region: 'MN-Minneapolis',
      beds: 3,
      baths: 1.5,
      sqft: 1300,
      yearBuilt: 1955,
      f: { price: 290000, rent: 2025, tax: 290, ins: 85, hoa: 0 },
      note: 'A typical 3 bed / 1.5 bath rambler of about 1,300 sq ft (built about 1955) in the Minneapolis MN area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Minneapolis MN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-mid-buf-seller',
      cat: 'house',
      name: '4 bed / 2 bath two-family-style house, Buffalo N',
      type: 'house',
      loanId: 'sellerh',
      region: 'NY-Buffalo',
      beds: 4,
      baths: 2,
      sqft: 1700,
      yearBuilt: 1930,
      f: { price: 175000, rent: 1575, tax: 350, ins: 65, hoa: 0 },
      note: 'A typical 4 bed / 2 bath two-family-style house of about 1,700 sq ft (built about 1930) in the Buffalo NY area, bought with seller financing (5-year balloon). Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Buffalo NY single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-dal-4bed',
      cat: 'house',
      name: '4 bed / 3 bath two-story, Dallas TX',
      type: 'house',
      loanId: 'conv30',
      region: 'TX-Dallas',
      beds: 4,
      baths: 3,
      sqft: 2400,
      yearBuilt: 2010,
      f: { price: 420000, rent: 2600, tax: 630, ins: 420, hoa: 55 },
      note: 'A typical 4 bed / 3 bath two-story of about 2,400 sq ft (built about 2010) in the Dallas TX area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-atl-4bed',
      cat: 'house',
      name: '4 bed / 3 bath two-story, Atlanta GA',
      type: 'house',
      loanId: 'dscr',
      region: 'GA-Atlanta',
      beds: 4,
      baths: 3,
      sqft: 2600,
      yearBuilt: 2006,
      f: { price: 455000, rent: 2650, tax: 379, ins: 150, hoa: 60 },
      note: 'A typical 4 bed / 3 bath two-story of about 2,600 sq ft (built about 2006) in the Atlanta GA area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-clt-4bed',
      cat: 'house',
      name: '4 bed / 2.5 bath two-story, Charlotte NC',
      type: 'house',
      loanId: 'conv30',
      region: 'NC-Charlotte',
      beds: 4,
      baths: 2.5,
      sqft: 2300,
      yearBuilt: 2015,
      f: { price: 430000, rent: 2575, tax: 287, ins: 110, hoa: 65 },
      note: 'A typical 4 bed / 2.5 bath two-story of about 2,300 sq ft (built about 2015) in the Charlotte NC area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Charlotte NC single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-tpa-pool',
      cat: 'house',
      name: '4 bed / 3 bath pool home, Tampa FL',
      type: 'house',
      loanId: 'dscr',
      region: 'FL-Tampa',
      beds: 4,
      baths: 3,
      sqft: 2200,
      yearBuilt: 2003,
      f: { price: 520000, rent: 2850, tax: 433, ins: 737, hoa: 0 },
      note: 'A typical 4 bed / 3 bath pool home of about 2,200 sq ft (built about 2003) in the Tampa FL area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Tampa FL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-phx-pool',
      cat: 'house',
      name: '4 bed / 2.5 bath pool home, Phoenix AZ',
      type: 'house',
      loanId: 'conv30',
      region: 'AZ-Phoenix',
      beds: 4,
      baths: 2.5,
      sqft: 2100,
      yearBuilt: 2005,
      f: { price: 495000, rent: 2725, tax: 248, ins: 125, hoa: 0 },
      note: 'A typical 4 bed / 2.5 bath pool home of about 2,100 sq ft (built about 2005) in the Phoenix AZ area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Phoenix AZ single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-den',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Denver CO',
      type: 'house',
      loanId: 'conv30',
      region: 'CO-Denver',
      beds: 3,
      baths: 2,
      sqft: 1600,
      yearBuilt: 1965,
      f: { price: 545000, rent: 2825, tax: 227, ins: 180, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,600 sq ft (built about 1965) in the Denver CO area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Denver CO single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-sac',
      cat: 'house',
      name: '3 bed / 2 bath ranch, Sacramento CA',
      type: 'house',
      loanId: 'conv30',
      region: 'CA-Sacramento',
      beds: 3,
      baths: 2,
      sqft: 1550,
      yearBuilt: 1978,
      f: { price: 510000, rent: 2850, tax: 361, ins: 130, hoa: 0 },
      note: 'A typical 3 bed / 2 bath ranch of about 1,550 sq ft (built about 1978) in the Sacramento CA area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-sac-dscr',
      cat: 'house',
      name: '4 bed / 2 bath two-story, Sacramento CA',
      type: 'house',
      loanId: 'dscr',
      region: 'CA-Sacramento',
      beds: 4,
      baths: 2,
      sqft: 1900,
      yearBuilt: 1990,
      f: { price: 560000, rent: 2900, tax: 397, ins: 140, hoa: 0 },
      note: 'A typical 4 bed / 2 bath two-story of about 1,900 sq ft (built about 1990) in the Sacramento CA area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-upper-min-cash',
      cat: 'house',
      name: '4 bed / 2.5 bath two-story, Minneapolis MN',
      type: 'house',
      loanId: 'cashh',
      region: 'MN-Minneapolis',
      beds: 4,
      baths: 2.5,
      sqft: 2200,
      yearBuilt: 1998,
      f: { price: 430000, rent: 2500, tax: 430, ins: 125, hoa: 0 },
      note: 'A typical 4 bed / 2.5 bath two-story of about 2,200 sq ft (built about 1998) in the Minneapolis MN area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Minneapolis MN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-den-cash',
      cat: 'house',
      name: '4 bed / 3 bath two-story, Denver CO',
      type: 'house',
      loanId: 'cashh',
      region: 'CO-Denver',
      beds: 4,
      baths: 3,
      sqft: 2800,
      yearBuilt: 2012,
      f: { price: 780000, rent: 3275, tax: 325, ins: 260, hoa: 90 },
      note: 'A typical 4 bed / 3 bath two-story of about 2,800 sq ft (built about 2012) in the Denver CO area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Denver CO single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-sac',
      cat: 'house',
      name: '5 bed / 3 bath two-story, Sacramento CA',
      type: 'house',
      loanId: 'dscr',
      region: 'CA-Sacramento',
      beds: 5,
      baths: 3,
      sqft: 3000,
      yearBuilt: 2008,
      f: { price: 720000, rent: 3250, tax: 510, ins: 180, hoa: 0 },
      note: 'A typical 5 bed / 3 bath two-story of about 3,000 sq ft (built about 2008) in the Sacramento CA area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-clt',
      cat: 'house',
      name: '5 bed / 4 bath two-story, Charlotte NC',
      type: 'house',
      loanId: 'conv30',
      region: 'NC-Charlotte',
      beds: 5,
      baths: 4,
      sqft: 3400,
      yearBuilt: 2018,
      f: { price: 820000, rent: 3275, tax: 547, ins: 205, hoa: 110 },
      note: 'A typical 5 bed / 4 bath two-story of about 3,400 sq ft (built about 2018) in the Charlotte NC area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Charlotte NC single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-tpa-waterfront',
      cat: 'house',
      name: '4 bed / 3 bath canal home, Tampa FL',
      type: 'house',
      loanId: 'dscr',
      region: 'FL-Tampa',
      beds: 4,
      baths: 3,
      sqft: 2600,
      yearBuilt: 2001,
      f: { price: 950000, rent: 3600, tax: 792, ins: 1346, hoa: 0 },
      note: 'A typical 4 bed / 3 bath canal home of about 2,600 sq ft (built about 2001) in the Tampa FL area, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Tampa FL single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-dal',
      cat: 'house',
      name: '5 bed / 4 bath two-story, Dallas TX',
      type: 'house',
      loanId: 'conv30',
      region: 'TX-Dallas',
      beds: 5,
      baths: 4,
      sqft: 3600,
      yearBuilt: 2016,
      f: { price: 880000, rent: 3700, tax: 1320, ins: 880, hoa: 120 },
      note: 'A typical 5 bed / 4 bath two-story of about 3,600 sq ft (built about 2016) in the Dallas TX area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-atl-intown',
      cat: 'house',
      name: '4 bed / 3.5 bath in-town two-story, Atlanta GA',
      type: 'house',
      loanId: 'conv30',
      region: 'GA-Atlanta',
      beds: 4,
      baths: 3.5,
      sqft: 3100,
      yearBuilt: 2019,
      f: { price: 980000, rent: 3925, tax: 817, ins: 325, hoa: 0 },
      note: 'A typical 4 bed / 3.5 bath in-town two-story of about 3,100 sq ft (built about 2019) in the Atlanta GA area, bought with a 30-year conventional loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-high-phx-cash',
      cat: 'house',
      name: '5 bed / 3.5 bath two-story, Phoenix AZ',
      type: 'house',
      loanId: 'cashh',
      region: 'AZ-Phoenix',
      beds: 5,
      baths: 3.5,
      sqft: 3300,
      yearBuilt: 2014,
      f: { price: 860000, rent: 3450, tax: 430, ins: 215, hoa: 70 },
      note: 'A typical 5 bed / 3.5 bath two-story of about 3,300 sq ft (built about 2014) in the Phoenix AZ area, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Phoenix AZ single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-fixer-mem',
      cat: 'house',
      name: '3 bed / 1 bath fixer, Memphis TN',
      type: 'house',
      loanId: 'dscr',
      region: 'TN-Memphis',
      beds: 3,
      baths: 1,
      sqft: 1100,
      yearBuilt: 1958,
      f: { price: 62000, rent: 1150, tax: 117, ins: 65, hoa: 0, capex: 24000, capexMonths: 3, arv: 128000 },
      note: 'A typical 3 bed / 1 bath fixer of about 1,100 sq ft (built about 1958) in the Memphis TN area, bought below repaired value, fixed up, then rented, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-fixer-col',
      cat: 'house',
      name: '3 bed / 1.5 bath fixer, Columbus OH',
      type: 'house',
      loanId: 'dscr',
      region: 'OH-Columbus',
      beds: 3,
      baths: 1.5,
      sqft: 1250,
      yearBuilt: 1962,
      f: { price: 98000, rent: 1550, tax: 238, ins: 65, hoa: 0, capex: 32000, capexMonths: 3, arv: 190000 },
      note: 'A typical 3 bed / 1.5 bath fixer of about 1,250 sq ft (built about 1962) in the Columbus OH area, bought below repaired value, fixed up, then rented, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-fixer-hou',
      cat: 'house',
      name: '3 bed / 2 bath fixer, Houston TX',
      type: 'house',
      loanId: 'dscr',
      region: 'TX-Houston',
      beds: 3,
      baths: 2,
      sqft: 1400,
      yearBuilt: 1976,
      f: { price: 150000, rent: 2000, tax: 404, ins: 255, hoa: 0, capex: 38000, capexMonths: 3, arv: 255000 },
      note: 'A typical 3 bed / 2 bath fixer of about 1,400 sq ft (built about 1976) in the Houston TX area, bought below repaired value, fixed up, then rented, bought with a DSCR investor loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Houston TX single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-house-fixer-ind',
      cat: 'house',
      name: '3 bed / 1 bath fixer, Indianapolis IN',
      type: 'house',
      loanId: 'cashh',
      region: 'IN-Indianapolis',
      beds: 3,
      baths: 1,
      sqft: 1050,
      yearBuilt: 1952,
      f: { price: 76000, rent: 1300, tax: 113, ins: 65, hoa: 0, capex: 26000, capexMonths: 3, arv: 150000 },
      note: 'A typical 3 bed / 1 bath fixer of about 1,050 sq ft (built about 1952) in the Indianapolis IN area, bought below repaired value, fixed up, then rented, bought with cash, no loan. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN single-family rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    /* BEST-CATALOG-APPEND-MARKER-homes: add-entry.js --file homes inserts new entries above this line; do not remove it */
  ];
  BEST_HOMES_DATA.forEach((x) =>
    BEST_CATALOG.push(
      Object.assign({ tier: 0, tierName: 'Catalog', best: true }, x, {
        why: (m) => [TYP + x.note, 'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.'],
      }),
    ),
  );
  /* ---------- BEST AVAILABLE CATALOG (BA2): multi-family, 50 candidates with the existing ones.
     DATA ONLY, same entry schema as 91-best-catalog.js, plus the optional display fields region, beds, baths, sqft, yearBuilt (absent stays valid). Every entry is a TYPICAL example for a region, price band and loan type:
     real: false, prov.kind 'curated' (figures set by market rules of thumb and state average tax and insurance rates; no listing page was read for these, so none is marked 'scanned'). Ids start with 'bc-' and are never reused or renumbered.
     Appended to BEST_CATALOG with the same mapping as 91-best-catalog.js. Append new entries above the marker. */
  const BEST_MULTI_DATA = [
    {
      id: 'bc-multi-ohcleveland-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Cleveland OH',
      type: 'house',
      loanId: 'mfConvInv',
      units: 2,
      pack: false,
      region: 'OH-Cleveland',
      yearBuilt: 1925,
      f: { price: 124000, rent: 1700, tax: 217, ins: 60 },
      note: 'A typical 2-unit side-by-side duplex (built about 1925) in the Cleveland OH area, 20% down investor loan. About $850 a unit rent on a price of about $62,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Cleveland OH 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-midetroit-duplex',
      cat: 'multi',
      name: 'Up-down duplex, Detroit MI',
      type: 'house',
      loanId: 'mfCash',
      units: 2,
      pack: false,
      region: 'MI-Detroit',
      yearBuilt: 1948,
      f: { price: 110000, rent: 1640, tax: 220, ins: 60 },
      note: 'A typical 2-unit up-down duplex (built about 1948) in the Detroit MI area, bought with cash, no loan. About $820 a unit rent on a price of about $55,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Detroit MI 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-tnmemphis-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Memphis TN',
      type: 'house',
      loanId: 'mfDscr',
      units: 2,
      pack: false,
      region: 'TN-Memphis',
      yearBuilt: 1968,
      f: { price: 140000, rent: 1800, tax: 128, ins: 60 },
      note: 'A typical 2-unit side-by-side duplex (built about 1968) in the Memphis TN area, DSCR investor loan. About $900 a unit rent on a price of about $70,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-inindianapolis-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Indianapolis IN',
      type: 'house',
      loanId: 'mfConvInv',
      units: 2,
      pack: false,
      region: 'IN-Indianapolis',
      yearBuilt: 1955,
      f: { price: 210000, rent: 2100, tax: 158, ins: 60 },
      note: 'A typical 2-unit side-by-side duplex (built about 1955) in the Indianapolis IN area, 20% down investor loan. About $1,050 a unit rent on a price of about $105,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-ohcolumbus-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Columbus OH',
      type: 'house',
      loanId: 'mfDscr',
      units: 2,
      pack: false,
      region: 'OH-Columbus',
      yearBuilt: 1972,
      f: { price: 270000, rent: 2400, tax: 338, ins: 70 },
      note: 'A typical 2-unit side-by-side duplex (built about 1972) in the Columbus OH area, DSCR investor loan. About $1,200 a unit rent on a price of about $135,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-txdallas-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Dallas TX',
      type: 'house',
      loanId: 'mfConvInv',
      units: 2,
      pack: false,
      region: 'TX-Dallas',
      yearBuilt: 1984,
      f: { price: 380000, rent: 3100, tax: 570, ins: 380 },
      note: 'A typical 2-unit side-by-side duplex (built about 1984) in the Dallas TX area, 20% down investor loan. About $1,550 a unit rent on a price of about $190,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-gaatlanta-duplex',
      cat: 'multi',
      name: 'Side-by-side duplex, Atlanta GA',
      type: 'house',
      loanId: 'mfSeller',
      units: 2,
      pack: false,
      region: 'GA-Atlanta',
      yearBuilt: 1978,
      f: { price: 330000, rent: 2900, tax: 275, ins: 110 },
      note: 'A typical 2-unit side-by-side duplex (built about 1978) in the Atlanta GA area, seller note with a balloon. About $1,450 a unit rent on a price of about $165,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-casacramento-duplex',
      cat: 'multi',
      name: 'Duplex, Sacramento CA',
      type: 'house',
      loanId: 'mfConvInv',
      units: 2,
      pack: false,
      region: 'CA-Sacramento',
      yearBuilt: 1962,
      f: { price: 660000, rent: 4200, tax: 468, ins: 165 },
      note: 'A typical 2-unit duplex (built about 1962) in the Sacramento CA area, 20% down investor loan. About $2,100 a unit rent on a price of about $330,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA 2-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-papittsburgh-triplex',
      cat: 'multi',
      name: 'Brick triplex, Pittsburgh PA',
      type: 'house',
      loanId: 'mfConvInv',
      units: 3,
      pack: false,
      region: 'PA-Pittsburgh',
      yearBuilt: 1920,
      f: { price: 225000, rent: 2700, tax: 319, ins: 60 },
      note: 'A typical 3-unit brick triplex (built about 1920) in the Pittsburgh PA area, 20% down investor loan. About $900 a unit rent on a price of about $75,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Pittsburgh PA 3-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-mokansascity-triplex',
      cat: 'multi',
      name: 'Triplex, Kansas City MO',
      type: 'house',
      loanId: 'mfDscr',
      units: 3,
      pack: false,
      region: 'MO-KansasCity',
      yearBuilt: 1930,
      f: { price: 240000, rent: 2850, tax: 220, ins: 140 },
      note: 'A typical 3-unit triplex (built about 1930) in the Kansas City MO area, DSCR investor loan. About $950 a unit rent on a price of about $80,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Kansas City MO 3-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-nybuffalo-triplex',
      cat: 'multi',
      name: 'Three-family, Buffalo NY',
      type: 'house',
      loanId: 'mfCash',
      units: 3,
      pack: false,
      region: 'NY-Buffalo',
      yearBuilt: 1915,
      f: { price: 216000, rent: 2775, tax: 432, ins: 65 },
      note: 'A typical 3-unit three-family (built about 1915) in the Buffalo NY area, bought with cash, no loan. About $925 a unit rent on a price of about $72,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Buffalo NY 3-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-mnminneapolis-triplex',
      cat: 'multi',
      name: 'Triplex, Minneapolis MN',
      type: 'house',
      loanId: 'mfConvInv',
      units: 3,
      pack: false,
      region: 'MN-Minneapolis',
      yearBuilt: 1958,
      f: { price: 390000, rent: 3750, tax: 390, ins: 115 },
      note: 'A typical 3-unit triplex (built about 1958) in the Minneapolis MN area, 20% down investor loan. About $1,250 a unit rent on a price of about $130,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Minneapolis MN 3-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-fljacksonville-triplex',
      cat: 'multi',
      name: '3-unit block triplex, Jacksonville FL',
      type: 'house',
      loanId: 'mfDscr',
      units: 3,
      pack: false,
      region: 'FL-Jacksonville',
      yearBuilt: 1974,
      f: { price: 360000, rent: 3525, tax: 285, ins: 420 },
      note: 'A typical 3-unit block triplex (built about 1974) in the Jacksonville FL area, DSCR investor loan. About $1,175 a unit rent on a price of about $120,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Jacksonville FL 3-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-albirmingham-fourplex',
      cat: 'multi',
      name: 'Fourplex, Birmingham AL',
      type: 'house',
      loanId: 'mfDscr',
      units: 4,
      pack: false,
      region: 'AL-Birmingham',
      yearBuilt: 1972,
      f: { price: 240000, rent: 3100, tax: 90, ins: 80 },
      note: 'A typical 4-unit fourplex (built about 1972) in the Birmingham AL area, DSCR investor loan. About $775 a unit rent on a price of about $60,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Birmingham AL 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-txhouston-fourplex',
      cat: 'multi',
      name: 'Fourplex, Houston TX',
      type: 'house',
      loanId: 'mfConvInv',
      units: 4,
      pack: false,
      region: 'TX-Houston',
      yearBuilt: 1982,
      f: { price: 380000, rent: 4400, tax: 602, ins: 380 },
      note: 'A typical 4-unit fourplex (built about 1982) in the Houston TX area, 20% down investor loan. About $1,100 a unit rent on a price of about $95,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Houston TX 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-codenver-fourplex',
      cat: 'multi',
      name: 'Fourplex, live in one unit, Denver CO',
      type: 'house',
      loanId: 'mfFha',
      units: 4,
      pack: false,
      region: 'CO-Denver',
      yearBuilt: 1967,
      f: { price: 840000, rent: 6800, tax: 350, ins: 280 },
      note: 'A typical 4-unit fourplex, live in one unit (built about 1967) in the Denver CO area, FHA loan with the owner living in one unit. About $1,700 a unit rent on a price of about $210,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Denver CO 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-waspokane-fourplex',
      cat: 'multi',
      name: 'Fourplex, Spokane WA',
      type: 'house',
      loanId: 'mfConvInv',
      units: 4,
      pack: false,
      region: 'WA-Spokane',
      yearBuilt: 1979,
      f: { price: 600000, rent: 5000, tax: 500, ins: 150 },
      note: 'A typical 4-unit fourplex (built about 1979) in the Spokane WA area, 20% down investor loan. About $1,250 a unit rent on a price of about $150,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Spokane WA 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-nccharlotte-fourplex',
      cat: 'multi',
      name: 'Fourplex, Charlotte NC',
      type: 'house',
      loanId: 'mfSeller',
      units: 4,
      pack: false,
      region: 'NC-Charlotte',
      yearBuilt: 1985,
      f: { price: 560000, rent: 5100, tax: 373, ins: 140 },
      note: 'A typical 4-unit fourplex (built about 1985) in the Charlotte NC area, seller note with a balloon. About $1,275 a unit rent on a price of about $140,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Charlotte NC 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-casacramento-fourplex',
      cat: 'multi',
      name: 'Fourplex, live in one unit, Sacramento CA',
      type: 'house',
      loanId: 'mfFha',
      units: 4,
      pack: false,
      region: 'CA-Sacramento',
      yearBuilt: 1969,
      f: { price: 880000, rent: 7000, tax: 623, ins: 220 },
      note: 'A typical 4-unit fourplex, live in one unit (built about 1969) in the Sacramento CA area, FHA loan with the owner living in one unit. About $1,750 a unit rent on a price of about $220,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA 4-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-inindianapolis-5unit',
      cat: 'multi',
      name: '5-unit small apartment building, Indianapolis IN',
      type: 'house',
      loanId: 'mfSbl',
      units: 5,
      pack: false,
      region: 'IN-Indianapolis',
      yearBuilt: 1962,
      f: { price: 350000, rent: 4125, tax: 263, ins: 95 },
      note: 'A typical 5-unit small apartment building (built about 1962) in the Indianapolis IN area, small-balance bank loan. About $825 a unit rent on a price of about $70,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN 5-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-tnmemphis-6unit',
      cat: 'multi',
      name: '6-unit small apartment building, Memphis TN',
      type: 'house',
      loanId: 'mfBank5',
      units: 6,
      pack: false,
      region: 'TN-Memphis',
      yearBuilt: 1971,
      f: { price: 330000, rent: 4650, tax: 303, ins: 110 },
      note: 'A typical 6-unit small apartment building (built about 1971) in the Memphis TN area, 5-year bank loan. About $775 a unit rent on a price of about $55,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN 6-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-ohcolumbus-8unit',
      cat: 'multi',
      name: '8-unit garden apartments, Columbus OH',
      type: 'house',
      loanId: 'mfSbl',
      units: 8,
      pack: false,
      region: 'OH-Columbus',
      yearBuilt: 1968,
      f: { price: 680000, rent: 7800, tax: 850, ins: 170 },
      note: 'A typical 8-unit garden apartments (built about 1968) in the Columbus OH area, small-balance bank loan. About $975 a unit rent on a price of about $85,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH 8-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-mokansascity-8unit',
      cat: 'multi',
      name: '8-unit brick apartments, Kansas City MO',
      type: 'house',
      loanId: 'mfSeller',
      units: 8,
      pack: false,
      region: 'MO-KansasCity',
      yearBuilt: 1960,
      f: { price: 576000, rent: 7200, tax: 528, ins: 336 },
      note: 'A typical 8-unit brick apartments (built about 1960) in the Kansas City MO area, seller note with a balloon. About $900 a unit rent on a price of about $72,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Kansas City MO 8-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-gaatlanta-8unit',
      cat: 'multi',
      name: '8-unit garden apartments, Atlanta GA',
      type: 'house',
      loanId: 'mfBank5',
      units: 8,
      pack: false,
      region: 'GA-Atlanta',
      yearBuilt: 1975,
      f: { price: 760000, rent: 8600, tax: 633, ins: 255 },
      note: 'A typical 8-unit garden apartments (built about 1975) in the Atlanta GA area, 5-year bank loan. About $1,075 a unit rent on a price of about $95,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA 8-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-fltampa-10unit',
      cat: 'multi',
      name: '10-unit apartment building, Tampa FL',
      type: 'house',
      loanId: 'mfSbl',
      units: 10,
      pack: false,
      region: 'FL-Tampa',
      yearBuilt: 1980,
      f: { price: 1150000, rent: 12250, tax: 958, ins: 1629 },
      note: 'A typical 10-unit apartment building (built about 1980) in the Tampa FL area, small-balance bank loan. About $1,225 a unit rent on a price of about $115,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Tampa FL 10-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-albirmingham-10unit',
      cat: 'multi',
      name: '10-unit apartment building, Birmingham AL',
      type: 'house',
      loanId: 'mfCash',
      units: 10,
      pack: false,
      region: 'AL-Birmingham',
      yearBuilt: 1966,
      f: { price: 580000, rent: 7750, tax: 218, ins: 195 },
      note: 'A typical 10-unit apartment building (built about 1966) in the Birmingham AL area, bought with cash, no loan. About $775 a unit rent on a price of about $58,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Birmingham AL 10-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-txdallas-12unit',
      cat: 'multi',
      name: '12-unit garden apartments, Dallas TX',
      type: 'house',
      loanId: 'mfAgency',
      units: 12,
      pack: false,
      region: 'TX-Dallas',
      yearBuilt: 1984,
      f: { price: 1056000, rent: 12000, tax: 1584, ins: 1056 },
      note: 'A typical 12-unit garden apartments (built about 1984) in the Dallas TX area, agency (Fannie / Freddie) loan. About $1,000 a unit rent on a price of about $88,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX 12-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-papittsburgh-12unit',
      cat: 'multi',
      name: '12-unit brick apartment building, Pittsburgh PA',
      type: 'house',
      loanId: 'mfBank10',
      units: 12,
      pack: false,
      region: 'PA-Pittsburgh',
      yearBuilt: 1955,
      f: { price: 780000, rent: 9900, tax: 1105, ins: 195 },
      note: 'A typical 12-unit brick apartment building (built about 1955) in the Pittsburgh PA area, 10-year bank loan. About $825 a unit rent on a price of about $65,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Pittsburgh PA 12-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-midetroit-16unit',
      cat: 'multi',
      name: '16-unit apartment building, Detroit MI',
      type: 'house',
      loanId: 'mfSbl',
      units: 16,
      pack: false,
      region: 'MI-Detroit',
      yearBuilt: 1964,
      f: { price: 672000, rent: 10200, tax: 1344, ins: 504 },
      note: 'A typical 16-unit apartment building (built about 1964) in the Detroit MI area, small-balance bank loan. About $637 a unit rent on a price of about $42,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Detroit MI 16-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-azphoenix-16unit',
      cat: 'multi',
      name: '16-unit apartment community, Phoenix AZ',
      type: 'house',
      loanId: 'mfAgency',
      units: 16,
      pack: false,
      region: 'AZ-Phoenix',
      yearBuilt: 1988,
      f: { price: 2000000, rent: 20800, tax: 1000, ins: 500 },
      note: 'A typical 16-unit apartment community (built about 1988) in the Phoenix AZ area, agency (Fannie / Freddie) loan. About $1,300 a unit rent on a price of about $125,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Phoenix AZ 16-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-ohcleveland-20unit',
      cat: 'multi',
      name: '20-unit apartment building, Cleveland OH',
      type: 'house',
      loanId: 'mfSbl',
      units: 20,
      pack: false,
      region: 'OH-Cleveland',
      yearBuilt: 1958,
      f: { price: 1000000, rent: 15500, tax: 1750, ins: 290 },
      note: 'A typical 20-unit apartment building (built about 1958) in the Cleveland OH area, small-balance bank loan. About $775 a unit rent on a price of about $50,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Cleveland OH 20-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-nccharlotte-20unit',
      cat: 'multi',
      name: '20-unit apartment community, Charlotte NC',
      type: 'house',
      loanId: 'mfAgency',
      units: 20,
      pack: false,
      region: 'NC-Charlotte',
      yearBuilt: 1990,
      f: { price: 2300000, rent: 25000, tax: 1533, ins: 575 },
      note: 'A typical 20-unit apartment community (built about 1990) in the Charlotte NC area, agency (Fannie / Freddie) loan. About $1,250 a unit rent on a price of about $115,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Charlotte NC 20-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-txhouston-24unit',
      cat: 'multi',
      name: '24-unit apartment community, Houston TX',
      type: 'house',
      loanId: 'mfBank10',
      units: 24,
      pack: false,
      region: 'TX-Houston',
      yearBuilt: 1979,
      f: { price: 1920000, rent: 23400, tax: 3040, ins: 1920 },
      note: 'A typical 24-unit apartment community (built about 1979) in the Houston TX area, 10-year bank loan. About $975 a unit rent on a price of about $80,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Houston TX 24-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-inindianapolis-24unit',
      cat: 'multi',
      name: '24-unit apartment community, Indianapolis IN',
      type: 'house',
      loanId: 'mfAgency',
      units: 24,
      pack: false,
      region: 'IN-Indianapolis',
      yearBuilt: 1973,
      f: { price: 1728000, rent: 22200, tax: 1296, ins: 864 },
      note: 'A typical 24-unit apartment community (built about 1973) in the Indianapolis IN area, agency (Fannie / Freddie) loan. About $925 a unit rent on a price of about $72,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Indianapolis IN 24-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-gaatlanta-30unit',
      cat: 'multi',
      name: '30-unit apartment community, Atlanta GA',
      type: 'house',
      loanId: 'mfAgency',
      units: 30,
      pack: false,
      region: 'GA-Atlanta',
      yearBuilt: 1986,
      f: { price: 2460000, rent: 30750, tax: 2050, ins: 820 },
      note: 'A typical 30-unit apartment community (built about 1986) in the Atlanta GA area, agency (Fannie / Freddie) loan. About $1,025 a unit rent on a price of about $82,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Atlanta GA 30-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-fljacksonville-32unit',
      cat: 'multi',
      name: '32-unit apartment community, Jacksonville FL',
      type: 'house',
      loanId: 'mfAgency',
      units: 32,
      pack: false,
      region: 'FL-Jacksonville',
      yearBuilt: 1989,
      f: { price: 3040000, rent: 36800, tax: 2407, ins: 3547 },
      note: 'A typical 32-unit apartment community (built about 1989) in the Jacksonville FL area, agency (Fannie / Freddie) loan. About $1,150 a unit rent on a price of about $95,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Jacksonville FL 32-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-tnmemphis-36unit',
      cat: 'multi',
      name: '36-unit apartment community, Memphis TN',
      type: 'house',
      loanId: 'mfCmbs',
      units: 36,
      pack: false,
      region: 'TN-Memphis',
      yearBuilt: 1969,
      f: { price: 2088000, rent: 29700, tax: 1914, ins: 695 },
      note: 'A typical 36-unit apartment community (built about 1969) in the Memphis TN area, CMBS loan. About $825 a unit rent on a price of about $58,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Memphis TN 36-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-azphoenix-40unit',
      cat: 'multi',
      name: '40-unit apartment community, Phoenix AZ',
      type: 'house',
      loanId: 'mfAgency',
      units: 40,
      pack: false,
      region: 'AZ-Phoenix',
      yearBuilt: 1992,
      f: { price: 4400000, rent: 50000, tax: 2200, ins: 1100 },
      note: 'A typical 40-unit apartment community (built about 1992) in the Phoenix AZ area, agency (Fannie / Freddie) loan. About $1,250 a unit rent on a price of about $110,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Phoenix AZ 40-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-mnminneapolis-40unit',
      cat: 'multi',
      name: '40-unit apartment building, Minneapolis MN',
      type: 'house',
      loanId: 'mfBank10',
      units: 40,
      pack: false,
      region: 'MN-Minneapolis',
      yearBuilt: 1972,
      f: { price: 4200000, rent: 49000, tax: 4200, ins: 1225 },
      note: 'A typical 40-unit apartment building (built about 1972) in the Minneapolis MN area, 10-year bank loan. About $1,225 a unit rent on a price of about $105,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Minneapolis MN 40-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-codenver-48unit',
      cat: 'multi',
      name: '48-unit apartment community, Denver CO',
      type: 'house',
      loanId: 'mfAgency',
      units: 48,
      pack: false,
      region: 'CO-Denver',
      yearBuilt: 1995,
      f: { price: 7440000, rent: 76800, tax: 3100, ins: 2480 },
      note: 'A typical 48-unit apartment community (built about 1995) in the Denver CO area, agency (Fannie / Freddie) loan. About $1,600 a unit rent on a price of about $155,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Denver CO 48-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-txdallas-48unit',
      cat: 'multi',
      name: '48-unit apartment community, Dallas TX',
      type: 'house',
      loanId: 'mfCmbs',
      units: 48,
      pack: false,
      region: 'TX-Dallas',
      yearBuilt: 1983,
      f: { price: 4800000, rent: 55200, tax: 7200, ins: 4800 },
      note: 'A typical 48-unit apartment community (built about 1983) in the Dallas TX area, CMBS loan. About $1,150 a unit rent on a price of about $100,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Dallas TX 48-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-waspokane-6unit',
      cat: 'multi',
      name: '6-unit apartment building, Spokane WA',
      type: 'house',
      loanId: 'mfBank5',
      units: 6,
      pack: false,
      region: 'WA-Spokane',
      yearBuilt: 1975,
      f: { price: 690000, rent: 6300, tax: 575, ins: 175 },
      note: 'A typical 6-unit apartment building (built about 1975) in the Spokane WA area, 5-year bank loan. About $1,050 a unit rent on a price of about $115,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Spokane WA 6-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-casacramento-5unit',
      cat: 'multi',
      name: '5-unit small apartment building, Sacramento CA',
      type: 'house',
      loanId: 'mfSbl',
      units: 5,
      pack: false,
      region: 'CA-Sacramento',
      yearBuilt: 1964,
      f: { price: 1050000, rent: 8750, tax: 744, ins: 265 },
      note: 'A typical 5-unit small apartment building (built about 1964) in the Sacramento CA area, small-balance bank loan. About $1,750 a unit rent on a price of about $210,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Sacramento CA 5-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-nybuffalo-9unit',
      cat: 'multi',
      name: '9-unit brick apartment building, Buffalo NY',
      type: 'house',
      loanId: 'mfSbl',
      units: 9,
      pack: false,
      region: 'NY-Buffalo',
      yearBuilt: 1927,
      f: { price: 612000, rent: 7875, tax: 1224, ins: 180 },
      note: 'A typical 9-unit brick apartment building (built about 1927) in the Buffalo NY area, small-balance bank loan. About $875 a unit rent on a price of about $68,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Buffalo NY 9-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-ohcolumbus-14unit',
      cat: 'multi',
      name: '14-unit garden apartments, Columbus OH',
      type: 'house',
      loanId: 'mfBank10',
      units: 14,
      pack: false,
      region: 'OH-Columbus',
      yearBuilt: 1976,
      f: { price: 1330000, rent: 15050, tax: 1663, ins: 335 },
      note: 'A typical 14-unit garden apartments (built about 1976) in the Columbus OH area, 10-year bank loan. About $1,075 a unit rent on a price of about $95,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Columbus OH 14-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-mokansascity-18unit',
      cat: 'multi',
      name: '18-unit apartment building, Kansas City MO',
      type: 'house',
      loanId: 'mfBank10',
      units: 18,
      pack: false,
      region: 'MO-KansasCity',
      yearBuilt: 1969,
      f: { price: 1224000, rent: 15750, tax: 1122, ins: 714 },
      note: 'A typical 18-unit apartment building (built about 1969) in the Kansas City MO area, 10-year bank loan. About $875 a unit rent on a price of about $68,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Kansas City MO 18-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    {
      id: 'bc-multi-albirmingham-28unit',
      cat: 'multi',
      name: '28-unit apartment community, Birmingham AL',
      type: 'house',
      loanId: 'mfAgency',
      units: 28,
      pack: false,
      region: 'AL-Birmingham',
      yearBuilt: 1981,
      f: { price: 1736000, rent: 23800, tax: 651, ins: 580 },
      note: 'A typical 28-unit apartment community (built about 1981) in the Birmingham AL area, agency (Fannie / Freddie) loan. About $850 a unit rent on a price of about $62,000 a unit. Typical, not a quote.',
      prov: { kind: 'curated', source: 'typical Birmingham AL 28-unit rental: market rent-to-price rule of thumb, state average tax and insurance; no page read, not a listing', date: '2026-12-12', real: false },
    },
    /* BEST-CATALOG-APPEND-MARKER-multi: add-entry.js --file multi inserts new entries above this line; do not remove it */
  ];
  BEST_MULTI_DATA.forEach((x) =>
    BEST_CATALOG.push(
      Object.assign({ tier: 0, tierName: 'Catalog', best: true }, x, {
        why: (m) => [TYP + x.note, 'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.'],
      }),
    ),
  );
  /* ---------- BEST AVAILABLE CATALOG (BA3): commercial real estate examples (50 in all with the three in 91-best-catalog.js).
     DATA ONLY, same entry schema and rules as 91-best-catalog.js (real:false, provenance, ids start with 'bc-' and are never reused). Appended with: node prototype/best-catalog/add-entry.js entry.json --file commercial.
     Wired in by append: the entries are mapped exactly like the ones in 91-best-catalog.js and pushed onto BEST_CATALOG (this file sorts right after 91-best-catalog.js in the bundle). */
  const BEST_COMMERCIAL_DATA = [
    {
      id: 'bc-comm-strip-phoenix',
      cat: 'commercial',
      name: 'Strip retail, Phoenix AZ, 12,000 sq ft, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.9,
      capBand: [
        5.4,
        8.9
      ],
      region: 'Phoenix AZ',
      sqft: 12000,
      f: {
        price: 1900000,
        rent: 15230,
        tax: 1580,
        ins: 710,
        hoa: 0,
        nnn: 90,
        dp: 40
      },
      note: 'A multi-tenant retail strip with service and food tenants in Phoenix AZ, 12,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Phoenix AZ: price, rent and costs chosen so the app cap rate is near 6.9% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-strip-dallas',
      cat: 'commercial',
      name: 'Strip retail, Dallas TX, 18,000 sq ft, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.6,
      capBand: [
        5.1,
        8.6
      ],
      region: 'Dallas TX',
      sqft: 18000,
      f: {
        price: 3600000,
        rent: 28870,
        tax: 5700,
        ins: 1650,
        hoa: 900,
        nnn: 90,
        dp: 40
      },
      note: 'A neighborhood retail strip with a small grocer and services in Dallas TX, 18,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Dallas TX: price, rent and costs chosen so the app cap rate is near 6.6% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-strip-tampa',
      cat: 'commercial',
      name: 'Strip retail, Tampa FL, 9,000 sq ft, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.1,
      capBand: [
        5.6,
        9.1
      ],
      region: 'Tampa FL',
      sqft: 9000,
      f: {
        price: 1650000,
        rent: 14330,
        tax: 2200,
        ins: 1510,
        hoa: 400,
        nnn: 85,
        dp: 35
      },
      note: 'A small retail strip near a residential area (insurance is high in Florida) in Tampa FL, 9,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Tampa FL: price, rent and costs chosen so the app cap rate is near 7.1% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-strip-columbus',
      cat: 'commercial',
      name: 'Strip retail, Columbus OH, 22,000 sq ft',
      type: 'commercial',
      loanId: 'sellerc',
      capTarget: 8,
      capBand: [
        6.5,
        10
      ],
      region: 'Columbus OH',
      sqft: 22000,
      f: {
        price: 2700000,
        rent: 25670,
        tax: 3830,
        ins: 900,
        hoa: 700,
        nnn: 80,
        dp: 20
      },
      note: 'A secondary-market strip center with a local anchor in Columbus OH, 22,000 sq ft, mostly triple-net leases, on a seller-financed loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Columbus OH: price, rent and costs chosen so the app cap rate is near 8% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-strip-memphis',
      cat: 'commercial',
      name: 'Strip retail, Memphis TN',
      type: 'commercial',
      loanId: 'bridge',
      capTarget: 8.8,
      capBand: [
        7.3,
        10.8
      ],
      region: 'Memphis TN',
      sqft: 14000,
      f: {
        price: 1250000,
        rent: 12970,
        tax: 1350,
        ins: 520,
        hoa: 350,
        nnn: 70,
        dp: 30
      },
      note: 'A half-leased retail strip bought to lease up, on a short bridge loan in Memphis TN, 14,000 sq ft, modified-gross leases (tenants repay about 70% of costs), on a interest-only bridge loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Memphis TN: price, rent and costs chosen so the app cap rate is near 8.8% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-pharmacy-atl',
      cat: 'commercial',
      name: 'Single-tenant pharmacy, Atlanta GA, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.3,
      capBand: [
        4.8,
        8.3
      ],
      region: 'Atlanta GA',
      sqft: 13000,
      f: {
        price: 5200000,
        rent: 37960,
        tax: 4770,
        ins: 1080,
        hoa: 0,
        nnn: 100,
        dp: 45
      },
      note: 'A drugstore on a long absolute-net lease with rent steps in Atlanta GA, 13,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Atlanta GA: price, rent and costs chosen so the app cap rate is near 6.3% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-qsr-charlotte',
      cat: 'commercial',
      name: 'Fast-food restaurant, Charlotte NC',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 5.9,
      capBand: [
        4.4,
        7.9
      ],
      region: 'Charlotte NC',
      sqft: 3000,
      f: {
        price: 1350000,
        rent: 9300,
        tax: 1130,
        ins: 230,
        hoa: 0,
        nnn: 100,
        dp: 50
      },
      note: 'A drive-thru restaurant on a corporate triple-net lease in Charlotte NC, 3,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Charlotte NC: price, rent and costs chosen so the app cap rate is near 5.9% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-dollar-indy',
      cat: 'commercial',
      name: 'Dollar store, Indianapolis IN, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.4,
      capBand: [
        5.9,
        9.4
      ],
      region: 'Indianapolis IN',
      sqft: 10500,
      f: {
        price: 1150000,
        rent: 9640,
        tax: 1150,
        ins: 240,
        hoa: 0,
        nnn: 100,
        dp: 35
      },
      note: 'A small-box discount store on a 10-year triple-net lease in Indianapolis IN, 10,500 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Indianapolis IN: price, rent and costs chosen so the app cap rate is near 7.4% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-autoparts-kc',
      cat: 'commercial',
      name: 'Auto parts store, Kansas City MO, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.8,
      capBand: [
        5.3,
        8.8
      ],
      region: 'Kansas City MO',
      sqft: 7500,
      f: {
        price: 1750000,
        rent: 13680,
        tax: 1900,
        ins: 360,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A national auto-parts tenant on a 15-year triple-net lease in Kansas City MO, 7,500 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Kansas City MO: price, rent and costs chosen so the app cap rate is near 6.8% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-bank-denver',
      cat: 'commercial',
      name: 'Bank branch, Denver CO, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.5,
      capBand: [
        5,
        8.5
      ],
      region: 'Denver CO',
      sqft: 4200,
      f: {
        price: 2250000,
        rent: 16820,
        tax: 1880,
        ins: 380,
        hoa: 0,
        nnn: 100,
        dp: 45
      },
      note: 'A bank branch with a drive-thru on a long net lease in Denver CO, 4,200 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Denver CO: price, rent and costs chosen so the app cap rate is near 6.5% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-urgentcare-nash',
      cat: 'commercial',
      name: 'Urgent care clinic, Nashville TN, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.7,
      capBand: [
        5.2,
        8.7
      ],
      region: 'Nashville TN',
      sqft: 5000,
      f: {
        price: 2900000,
        rent: 22300,
        tax: 2660,
        ins: 600,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A single-tenant urgent care on a 12-year net lease in Nashville TN, 5,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Nashville TN: price, rent and costs chosen so the app cap rate is near 6.7% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-carwash-boise',
      cat: 'commercial',
      name: 'Express car wash site, Boise ID, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.6,
      capBand: [
        5.1,
        8.6
      ],
      region: 'Boise ID',
      sqft: 4500,
      f: {
        price: 3100000,
        rent: 23410,
        tax: 2070,
        ins: 650,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'An express tunnel car wash site leased to an operator on a triple-net lease in Boise ID, 4,500 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Boise ID: price, rent and costs chosen so the app cap rate is near 6.6% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-minn',
      cat: 'commercial',
      name: 'Suburban office, Minneapolis MN, 15,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 8.6,
      capBand: [
        7.1,
        10.6
      ],
      region: 'Minneapolis MN',
      sqft: 15000,
      f: {
        price: 2200000,
        rent: 24720,
        tax: 3480,
        ins: 1100,
        hoa: 1200,
        nnn: 45,
        dp: 35
      },
      note: 'A multi-tenant suburban office building with modified-gross leases in Minneapolis MN, 15,000 sq ft, modified-gross leases (tenants repay about 45% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Minneapolis MN: price, rent and costs chosen so the app cap rate is near 8.6% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-denver-small',
      cat: 'commercial',
      name: 'Small office building, Denver CO, 6,500 sq ft',
      type: 'commercial',
      loanId: 'sba504',
      capTarget: 8,
      capBand: [
        6.5,
        10
      ],
      region: 'Denver CO',
      sqft: 6500,
      f: {
        price: 1150000,
        rent: 10960,
        tax: 960,
        ins: 380,
        hoa: 200,
        nnn: 60,
        dp: 20
      },
      note: 'A small professional office with owner-user potential on an SBA 504 loan in Denver CO, 6,500 sq ft, modified-gross leases (tenants repay about 60% of costs), on a SBA 504 loan, owner-occupied (you operate in it). Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Denver CO: price, rent and costs chosen so the app cap rate is near 8% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-slc',
      cat: 'commercial',
      name: 'Office/flex, Salt Lake City UT, 28,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 8.2,
      capBand: [
        6.7,
        10.2
      ],
      region: 'Salt Lake City UT',
      sqft: 28000,
      f: {
        price: 4300000,
        rent: 42780,
        tax: 3580,
        ins: 1790,
        hoa: 1500,
        nnn: 55,
        dp: 40
      },
      note: 'An office-flex building with five tenants in Salt Lake City UT, 28,000 sq ft, modified-gross leases (tenants repay about 55% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Salt Lake City UT: price, rent and costs chosen so the app cap rate is near 8.2% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-dallas-class-b',
      cat: 'commercial',
      name: 'Class B office, Dallas TX, 45,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 9.4,
      capBand: [
        7.9,
        11.4
      ],
      region: 'Dallas TX',
      sqft: 45000,
      f: {
        price: 5600000,
        rent: 66510,
        tax: 9330,
        ins: 2800,
        hoa: 2500,
        nnn: 50,
        dp: 40
      },
      note: 'A Class B office with mixed lease terms and some vacancy risk in Dallas TX, 45,000 sq ft, modified-gross leases (tenants repay about 50% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Dallas TX: price, rent and costs chosen so the app cap rate is near 9.4% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-raleigh',
      cat: 'commercial',
      name: 'Professional office, Raleigh NC, 9,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.5,
      capBand: [
        6,
        9.5
      ],
      region: 'Raleigh NC',
      sqft: 9000,
      f: {
        price: 1850000,
        rent: 16470,
        tax: 1540,
        ins: 620,
        hoa: 300,
        nnn: 70,
        dp: 35
      },
      note: 'A medical-adjacent professional office with long-term tenants in Raleigh NC, 9,000 sq ft, modified-gross leases (tenants repay about 70% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Raleigh NC: price, rent and costs chosen so the app cap rate is near 7.5% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-warehouse-ind',
      cat: 'commercial',
      name: 'Warehouse, Indianapolis IN, 60,000 sq ft, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.4,
      capBand: [
        4.9,
        8.4
      ],
      region: 'Indianapolis IN',
      sqft: 60000,
      f: {
        price: 5400000,
        rent: 40140,
        tax: 5850,
        ins: 1350,
        hoa: 0,
        nnn: 100,
        dp: 45
      },
      note: 'A distribution warehouse with one logistics tenant on a 7-year lease in Indianapolis IN, 60,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Indianapolis IN: price, rent and costs chosen so the app cap rate is near 6.4% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-flex-phoenix',
      cat: 'commercial',
      name: 'Industrial flex, Phoenix AZ, 20,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.1,
      capBand: [
        4.6,
        8.1
      ],
      region: 'Phoenix AZ',
      sqft: 20000,
      f: {
        price: 3300000,
        rent: 23860,
        tax: 2480,
        ins: 1100,
        hoa: 300,
        nnn: 90,
        dp: 45
      },
      note: 'A multi-tenant industrial flex building with small trades in Phoenix AZ, 20,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Phoenix AZ: price, rent and costs chosen so the app cap rate is near 6.1% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-owner-boise',
      cat: 'commercial',
      name: 'Owner-user warehouse, Boise ID, 14,000 sq ft',
      type: 'commercial',
      loanId: 'sba504',
      capTarget: 7.6,
      capBand: [
        6.1,
        9.6
      ],
      region: 'Boise ID',
      sqft: 14000,
      f: {
        price: 1450000,
        rent: 12400,
        tax: 1090,
        ins: 420,
        hoa: 0,
        nnn: 100,
        dp: 25
      },
      note: 'A warehouse bought by the business that operates in it, on an SBA 504 loan in Boise ID, 14,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a SBA 504 loan, owner-occupied (you operate in it). Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Boise ID: price, rent and costs chosen so the app cap rate is near 7.6% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-ownerocc-columbus',
      cat: 'commercial',
      name: 'Owner-user light industrial, Columbus OH',
      type: 'commercial',
      loanId: 'sba504',
      capTarget: 7.8,
      capBand: [
        6.3,
        9.8
      ],
      region: 'Columbus OH',
      sqft: 25000,
      f: {
        price: 2050000,
        rent: 18130,
        tax: 2730,
        ins: 600,
        hoa: 0,
        nnn: 100,
        dp: 20
      },
      note: 'A light-industrial building you operate your own business in (SBA 504) in Columbus OH, 25,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a SBA 504 loan, owner-occupied (you operate in it). Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Columbus OH: price, rent and costs chosen so the app cap rate is near 7.8% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-cold-atl',
      cat: 'commercial',
      name: 'Cold storage warehouse, Atlanta GA, 90,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.2,
      capBand: [
        4.7,
        8.2
      ],
      region: 'Atlanta GA',
      sqft: 90000,
      f: {
        price: 11800000,
        rent: 85070,
        tax: 10820,
        ins: 2950,
        hoa: 0,
        nnn: 100,
        dp: 45
      },
      note: 'A refrigerated warehouse with a long-term food distributor in Atlanta GA, 90,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Atlanta GA: price, rent and costs chosen so the app cap rate is near 6.2% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-outdoor-lv',
      cat: 'commercial',
      name: 'Contractor yard with shop, Las Vegas NV',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.9,
      capBand: [
        5.4,
        8.9
      ],
      region: 'Las Vegas NV',
      sqft: 8000,
      f: {
        price: 1050000,
        rent: 8260,
        tax: 700,
        ins: 350,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A fenced yard and shop leased to trades in Las Vegas NV, 8,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Las Vegas NV: price, rent and costs chosen so the app cap rate is near 6.9% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-seller-kc',
      cat: 'commercial',
      name: 'Industrial building, Kansas City MO',
      type: 'commercial',
      loanId: 'sellerc',
      capTarget: 8.6,
      capBand: [
        7.1,
        10.6
      ],
      region: 'Kansas City MO',
      sqft: 32000,
      f: {
        price: 1650000,
        rent: 16010,
        tax: 2060,
        ins: 620,
        hoa: 0,
        nnn: 95,
        dp: 10
      },
      note: 'An older industrial building with the seller carrying the loan in Kansas City MO, 32,000 sq ft, mostly triple-net leases, on a seller-financed loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Kansas City MO: price, rent and costs chosen so the app cap rate is near 8.6% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-stor-tampa',
      cat: 'commercial',
      name: 'Self-storage, Tampa FL, 450 units',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6,
      capBand: [
        4.5,
        8
      ],
      region: 'Tampa FL',
      sqft: 55000,
      f: {
        price: 5600000,
        rent: 50180,
        tax: 6070,
        ins: 4200,
        hoa: 0,
        nnn: 0,
        dp: 45
      },
      note: 'A climate-and-drive-up self-storage with an on-site manager in Tampa FL, 55,000 sq ft, gross-style leases (owner pays operating costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical self-storage figures for Tampa FL: price, rent and costs chosen so the app cap rate is near 6% (the typical self-storage cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-stor-columbus-small',
      cat: 'commercial',
      name: 'Self-storage, Columbus OH, 120 units',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.3,
      capBand: [
        5.8,
        9.3
      ],
      region: 'Columbus OH',
      sqft: 16000,
      f: {
        price: 1000000,
        rent: 9740,
        tax: 1000,
        ins: 420,
        hoa: 0,
        nnn: 0,
        dp: 35
      },
      note: 'A small rural self-storage with room to raise rents in Columbus OH, 16,000 sq ft, gross-style leases (owner pays operating costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical self-storage figures for Columbus OH: price, rent and costs chosen so the app cap rate is near 7.3% (the typical self-storage cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-stor-boise-leaseup',
      cat: 'commercial',
      name: 'Self-storage in lease-up, Boise ID, 300 units',
      type: 'commercial',
      loanId: 'bridge',
      capTarget: 6.4,
      capBand: [
        4.9,
        8.4
      ],
      region: 'Boise ID',
      sqft: 38000,
      f: {
        price: 4900000,
        rent: 41520,
        tax: 2860,
        ins: 2450,
        hoa: 0,
        nnn: 0,
        dp: 35
      },
      note: 'A newly built self-storage still filling up, on a short bridge loan in Boise ID, 38,000 sq ft, gross-style leases (owner pays operating costs), on a interest-only bridge loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical self-storage figures for Boise ID: price, rent and costs chosen so the app cap rate is near 6.4% (the typical self-storage cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-stor-nash',
      cat: 'commercial',
      name: 'Self-storage, Nashville TN, 600 units',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 5.7,
      capBand: [
        4.2,
        7.7
      ],
      region: 'Nashville TN',
      sqft: 72000,
      f: {
        price: 9200000,
        rent: 74380,
        tax: 7670,
        ins: 4600,
        hoa: 0,
        nnn: 0,
        dp: 50
      },
      note: 'A well-run 600-unit storage facility with a manager in Nashville TN, 72,000 sq ft, gross-style leases (owner pays operating costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical self-storage figures for Nashville TN: price, rent and costs chosen so the app cap rate is near 5.7% (the typical self-storage cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-mixed-minn',
      cat: 'commercial',
      name: 'Mixed use, Minneapolis MN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7,
      capBand: [
        5.5,
        9
      ],
      region: 'Minneapolis MN',
      sqft: 7500,
      f: {
        price: 1250000,
        rent: 11580,
        tax: 1770,
        ins: 630,
        hoa: 0,
        nnn: 40,
        dp: 40
      },
      note: 'Ground-floor shops with four apartments above in Minneapolis MN, 7,500 sq ft, modified-gross leases (tenants repay about 40% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical mixed-use figures for Minneapolis MN: price, rent and costs chosen so the app cap rate is near 7% (the typical mixed-use cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-mixed-charlotte',
      cat: 'commercial',
      name: 'Mixed use, Charlotte NC, 8 apartments + 3 shops',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.4,
      capBand: [
        4.9,
        8.4
      ],
      region: 'Charlotte NC',
      sqft: 14000,
      f: {
        price: 3050000,
        rent: 25290,
        tax: 2540,
        ins: 1270,
        hoa: 0,
        nnn: 30,
        dp: 45
      },
      note: 'A downtown-edge building with 3 shops and 8 apartments in Charlotte NC, 14,000 sq ft, modified-gross leases (tenants repay about 30% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical mixed-use figures for Charlotte NC: price, rent and costs chosen so the app cap rate is near 6.4% (the typical mixed-use cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-mixed-memphis',
      cat: 'commercial',
      name: 'Mixed use, Memphis TN, corner building',
      type: 'commercial',
      loanId: 'sellerc',
      capTarget: 9,
      capBand: [
        7.5,
        11
      ],
      region: 'Memphis TN',
      sqft: 3800,
      f: {
        price: 520000,
        rent: 5800,
        tax: 650,
        ins: 300,
        hoa: 0,
        nnn: 40,
        dp: 15
      },
      note: 'A small corner building, shop below and 2 apartments above in Memphis TN, 3,800 sq ft, modified-gross leases (tenants repay about 40% of costs), on a seller-financed loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical mixed-use figures for Memphis TN: price, rent and costs chosen so the app cap rate is near 9% (the typical mixed-use cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-mixed-tampa',
      cat: 'commercial',
      name: 'Mixed use, Tampa FL, 12 apartments + restaurant',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.7,
      capBand: [
        5.2,
        8.7
      ],
      region: 'Tampa FL',
      sqft: 17000,
      f: {
        price: 4700000,
        rent: 44610,
        tax: 5880,
        ins: 4310,
        hoa: 0,
        nnn: 25,
        dp: 40
      },
      note: 'A mid-size mixed-use building with a restaurant on the ground floor in Tampa FL, 17,000 sq ft, modified-gross leases (tenants repay about 25% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical mixed-use figures for Tampa FL: price, rent and costs chosen so the app cap rate is near 6.7% (the typical mixed-use cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-med-dallas',
      cat: 'commercial',
      name: 'Medical office, Dallas TX, 8,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7,
      capBand: [
        5.5,
        9
      ],
      region: 'Dallas TX',
      sqft: 8000,
      f: {
        price: 2450000,
        rent: 19850,
        tax: 3680,
        ins: 820,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A medical office for two physician practices in Dallas TX, 8,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Dallas TX: price, rent and costs chosen so the app cap rate is near 7% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-med-ownerocc-raleigh',
      cat: 'commercial',
      name: 'Dental or clinic building, Raleigh NC',
      type: 'commercial',
      loanId: 'sba504',
      capTarget: 7.6,
      capBand: [
        6.1,
        9.6
      ],
      region: 'Raleigh NC',
      sqft: 4500,
      f: {
        price: 1250000,
        rent: 10690,
        tax: 940,
        ins: 360,
        hoa: 0,
        nnn: 100,
        dp: 25
      },
      note: 'A small clinic building bought by the practice that uses it (SBA 504) in Raleigh NC, 4,500 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a SBA 504 loan, owner-occupied (you operate in it). Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Raleigh NC: price, rent and costs chosen so the app cap rate is near 7.6% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-med-slc',
      cat: 'commercial',
      name: 'Medical office condo, Salt Lake City UT',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7,
      capBand: [
        5.5,
        9
      ],
      region: 'Salt Lake City UT',
      sqft: 3000,
      f: {
        price: 780000,
        rent: 6230,
        tax: 460,
        ins: 200,
        hoa: 250,
        nnn: 100,
        dp: 40
      },
      note: 'A single medical condo suite leased to a specialist group in Salt Lake City UT, 3,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Salt Lake City UT: price, rent and costs chosen so the app cap rate is near 7% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-med-columbus-large',
      cat: 'commercial',
      name: 'Medical office building, Columbus OH',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.1,
      capBand: [
        5.6,
        9.1
      ],
      region: 'Columbus OH',
      sqft: 38000,
      f: {
        price: 9800000,
        rent: 81970,
        tax: 12250,
        ins: 3270,
        hoa: 1800,
        nnn: 90,
        dp: 40
      },
      note: 'A multi-tenant medical building near a hospital campus in Columbus OH, 38,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Columbus OH: price, rent and costs chosen so the app cap rate is near 7.1% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-med-vet-atl',
      cat: 'commercial',
      name: 'Veterinary clinic building, Atlanta GA, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.9,
      capBand: [
        5.4,
        8.9
      ],
      region: 'Atlanta GA',
      sqft: 6000,
      f: {
        price: 2050000,
        rent: 16150,
        tax: 1710,
        ins: 510,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A freestanding vet clinic leased to a regional operator in Atlanta GA, 6,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical medical figures for Atlanta GA: price, rent and costs chosen so the app cap rate is near 6.9% (the typical medical cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-daycare-denver',
      cat: 'commercial',
      name: 'Daycare center, Denver CO, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7,
      capBand: [
        5.5,
        9
      ],
      region: 'Denver CO',
      sqft: 9000,
      f: {
        price: 2650000,
        rent: 20980,
        tax: 1330,
        ins: 660,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A purpose-built child care center leased to a chain in Denver CO, 9,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Denver CO: price, rent and costs chosen so the app cap rate is near 7% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-gym-nash',
      cat: 'commercial',
      name: 'Fitness club building, Nashville TN, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.3,
      capBand: [
        5.8,
        9.3
      ],
      region: 'Nashville TN',
      sqft: 24000,
      f: {
        price: 4150000,
        rent: 34250,
        tax: 3110,
        ins: 1040,
        hoa: 0,
        nnn: 100,
        dp: 35
      },
      note: 'A freestanding gym leased to a regional operator in Nashville TN, 24,000 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Nashville TN: price, rent and costs chosen so the app cap rate is near 7.3% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-retail-lv-bigbox',
      cat: 'commercial',
      name: 'Big-box retail, Las Vegas NV, 40,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7.6,
      capBand: [
        6.1,
        9.6
      ],
      region: 'Las Vegas NV',
      sqft: 40000,
      f: {
        price: 4800000,
        rent: 41260,
        tax: 3200,
        ins: 1600,
        hoa: 0,
        nnn: 95,
        dp: 40
      },
      note: 'A former big-box store re-leased to a discount tenant in Las Vegas NV, 40,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Las Vegas NV: price, rent and costs chosen so the app cap rate is near 7.6% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-retail-minn-main',
      cat: 'commercial',
      name: 'Main street retail row, Minneapolis MN, 6 shops',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 7,
      capBand: [
        5.5,
        9
      ],
      region: 'Minneapolis MN',
      sqft: 11000,
      f: {
        price: 2150000,
        rent: 18600,
        tax: 3050,
        ins: 900,
        hoa: 0,
        nnn: 70,
        dp: 40
      },
      note: 'Six small shops on a walkable main street in Minneapolis MN, 11,000 sq ft, modified-gross leases (tenants repay about 70% of costs), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Minneapolis MN: price, rent and costs chosen so the app cap rate is near 7% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-indust-large-phoenix',
      cat: 'commercial',
      name: 'Industrial portfolio, Phoenix AZ',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 5.9,
      capBand: [
        4.4,
        7.9
      ],
      region: 'Phoenix AZ',
      sqft: 120000,
      f: {
        price: 13500000,
        rent: 93800,
        tax: 10130,
        ins: 3940,
        hoa: 0,
        nnn: 95,
        dp: 50
      },
      note: 'Three small-bay industrial buildings with 30 tenants in Phoenix AZ, 120,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Phoenix AZ: price, rent and costs chosen so the app cap rate is near 5.9% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-retail-atl-bigstrip',
      cat: 'commercial',
      name: 'Grocery-anchored center, Atlanta GA',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.5,
      capBand: [
        5,
        8.5
      ],
      region: 'Atlanta GA',
      sqft: 85000,
      f: {
        price: 16500000,
        rent: 127010,
        tax: 15130,
        ins: 5500,
        hoa: 3500,
        nnn: 90,
        dp: 45
      },
      note: 'A grocery-anchored shopping center with in-line shops in Atlanta GA, 85,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Atlanta GA: price, rent and costs chosen so the app cap rate is near 6.5% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-nnn-tire-raleigh',
      cat: 'commercial',
      name: 'Tire and auto service, Raleigh NC, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.9,
      capBand: [
        5.4,
        8.9
      ],
      region: 'Raleigh NC',
      sqft: 6200,
      f: {
        price: 1450000,
        rent: 11390,
        tax: 1090,
        ins: 300,
        hoa: 0,
        nnn: 100,
        dp: 40
      },
      note: 'A service-center building on a 15-year net lease in Raleigh NC, 6,200 sq ft, triple-net (tenants pay tax, insurance and upkeep), on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical single-tenant net lease figures for Raleigh NC: price, rent and costs chosen so the app cap rate is near 6.9% (the typical single-tenant net lease cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-office-bridge-kc',
      cat: 'commercial',
      name: 'Office conversion, Kansas City MO, bridge loan',
      type: 'commercial',
      loanId: 'bridge',
      capTarget: 9.5,
      capBand: [
        8,
        11.5
      ],
      region: 'Kansas City MO',
      sqft: 30000,
      f: {
        price: 2350000,
        rent: 27650,
        tax: 3330,
        ins: 1180,
        hoa: 900,
        nnn: 50,
        dp: 30
      },
      note: 'A half-empty office bought below replacement cost, bridge financed in Kansas City MO, 30,000 sq ft, modified-gross leases (tenants repay about 50% of costs), on a interest-only bridge loan. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical office figures for Kansas City MO: price, rent and costs chosen so the app cap rate is near 9.5% (the typical office cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-strip-denver',
      cat: 'commercial',
      name: 'Strip retail, Denver CO, 28,000 sq ft, NNN',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.4,
      capBand: [
        4.9,
        8.4
      ],
      region: 'Denver CO',
      sqft: 28000,
      f: {
        price: 6200000,
        rent: 47470,
        tax: 5170,
        ins: 2070,
        hoa: 1500,
        nnn: 85,
        dp: 45
      },
      note: 'A well-leased retail center with a restaurant row in Denver CO, 28,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical retail figures for Denver CO: price, rent and costs chosen so the app cap rate is near 6.4% (the typical retail cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-comm-ind-smallbay-lv',
      cat: 'commercial',
      name: 'Small-bay industrial, Las Vegas NV, 15,000 sq ft',
      type: 'commercial',
      loanId: 'comm25',
      capTarget: 6.5,
      capBand: [
        5,
        8.5
      ],
      region: 'Las Vegas NV',
      sqft: 15000,
      f: {
        price: 2300000,
        rent: 17300,
        tax: 1530,
        ins: 770,
        hoa: 0,
        nnn: 95,
        dp: 45
      },
      note: 'A five-unit small-bay industrial building with local tenants in Las Vegas NV, 15,000 sq ft, mostly triple-net leases, on a bank loan, 25 years. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical industrial figures for Las Vegas NV: price, rent and costs chosen so the app cap rate is near 6.5% (the typical industrial cap-rate band published in brokerage surveys such as CBRE and LoopNet market reports; no page was fetched or read for this entry); not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    /* BEST-CATALOG-APPEND-MARKER: add-entry.js inserts new entries above this line; do not remove it */
  ];
  BEST_CATALOG.push(
    ...BEST_COMMERCIAL_DATA.map((x) =>
      Object.assign({ tier: 0, tierName: 'Catalog', best: true }, x, {
        why: (m) => [TYP + x.note, 'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.'],
      }),
    ),
  );
  /* ---------- BEST AVAILABLE CATALOG (BA4): operating-business examples (50 in all with the three in 91-best-catalog.js).
     DATA ONLY, same entry schema and rules as 91-best-catalog.js (real:false, provenance, ids start with 'bc-' and are never reused). Appended with: node prototype/best-catalog/add-entry.js entry.json --file business.
     Wired in by append: the entries are mapped exactly like the ones in 91-best-catalog.js and pushed onto BEST_CATALOG (this file sorts right after 91-best-catalog.js in the bundle). */
  const BEST_BUSINESS_DATA = [
    {
      id: 'bc-biz-atm-route-kc',
      cat: 'business',
      name: 'ATM route, 25 machines',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        0.8,
        3.3
      ],
      region: 'Kansas City MO',
      handsOff: false,
      f: {
        price: 53000,
        rent: 2475,
        revenue: 4500,
        margin: 55,
        dp: 50
      },
      note: 'A route of 25 cash machines in stores and bars, run by one owner (owner-operated: the owner works in it, no manager pay), about 1.8 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical atm route figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-detailing-boise',
      cat: 'business',
      name: 'Mobile auto detailing',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        0.8,
        3.3
      ],
      region: 'Boise ID',
      handsOff: false,
      f: {
        price: 109000,
        rent: 5067,
        revenue: 15833,
        margin: 32,
        dp: 40
      },
      note: 'A mobile detailing business with two vans and repeat fleet customers (owner-operated: the owner works in it, no manager pay), about 1.8 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical mobile auto detailing figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-vending-phoenix',
      cat: 'business',
      name: 'Vending route, 60 machines',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        1.2,
        3.7
      ],
      region: 'Phoenix AZ',
      handsOff: false,
      f: {
        price: 157000,
        rent: 5950,
        revenue: 17500,
        margin: 34,
        dp: 50
      },
      note: 'A snack and drink route in offices and gyms, run by one owner (owner-operated: the owner works in it, no manager pay), about 2.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical vending route figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-laundromat-dallas',
      cat: 'business',
      name: 'Laundromat, 40 machines',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.2,
        4.7
      ],
      region: 'Dallas TX',
      handsOff: false,
      f: {
        price: 365000,
        rent: 9500,
        revenue: 31667,
        margin: 30
      },
      note: 'A coin and card laundromat with wash-dry-fold, attended by the owner (owner-operated: the owner works in it, no manager pay), about 3.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical laundromat figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-laundromat-columbus',
      cat: 'business',
      name: 'Laundromat, 90 machines, attendants',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.6,
        5.1
      ],
      region: 'Columbus OH',
      handsOff: true,
      f: {
        price: 875000,
        rent: 20250,
        revenue: 75000,
        margin: 27,
        managerPct: 4.4,
        mgmtSrc: 'size'
      },
      note: 'A large laundromat run by a manager and attendants, owned absentee (hands-off: pays a manager the size-based percent of revenue), about 3.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical laundromat figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-cleaning-atlanta',
      cat: 'business',
      name: 'Commercial cleaning company',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        1.4,
        3.9
      ],
      region: 'Atlanta GA',
      handsOff: false,
      f: {
        price: 312000,
        rent: 10833,
        revenue: 54167,
        margin: 20,
        dp: 40
      },
      note: 'An office-cleaning company with 25 contract customers, owner-managed (owner-operated: the owner works in it, no manager pay), about 2.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical commercial cleaning company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-cleaning-tampa',
      cat: 'business',
      name: 'Janitorial company, 60 staff',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.2,
        4.7
      ],
      region: 'Tampa FL',
      handsOff: true,
      f: {
        price: 986000,
        rent: 25667,
        revenue: 183333,
        margin: 14,
        managerPct: 5.9,
        mgmtSrc: 'size'
      },
      note: 'A large janitorial company with a general manager and crew leads (hands-off: pays a manager the size-based percent of revenue), about 3.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical janitorial company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-landscape-denver',
      cat: 'business',
      name: 'Landscaping company, GM-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.8,
        4.3
      ],
      region: 'Denver CO',
      handsOff: true,
      f: {
        price: 706000,
        rent: 21000,
        revenue: 116667,
        margin: 18,
        managerPct: 5.2,
        mgmtSrc: 'size'
      },
      note: 'A landscaping and snow company run by a general manager and crews (hands-off: pays a manager the size-based percent of revenue), about 2.8 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical landscaping company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-landscape-indy',
      cat: 'business',
      name: 'Lawn care company, owner-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1,
        3.5
      ],
      region: 'Indianapolis IN',
      handsOff: false,
      f: {
        price: 179000,
        rent: 7467,
        revenue: 26667,
        margin: 28
      },
      note: 'A lawn-care route with 350 weekly customers, run by the owner (owner-operated: the owner works in it, no manager pay), about 2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical lawn care company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-hvac-phoenix',
      cat: 'business',
      name: 'HVAC company, service and install',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Phoenix AZ',
      handsOff: true,
      f: {
        price: 1080000,
        rent: 30000,
        revenue: 200000,
        margin: 15,
        managerPct: 6,
        mgmtSrc: 'size'
      },
      note: 'An HVAC company with 15 technicians and a service-plan base, GM-run (hands-off: pays a manager the size-based percent of revenue), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical hvac company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-hvac-columbus',
      cat: 'business',
      name: 'HVAC service company, owner-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.4,
        3.9
      ],
      region: 'Columbus OH',
      handsOff: false,
      f: {
        price: 412000,
        rent: 14300,
        revenue: 65000,
        margin: 22
      },
      note: 'A small HVAC service company where the owner also works as a technician (owner-operated: the owner works in it, no manager pay), about 2.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical hvac service company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-plumbing-dallas',
      cat: 'business',
      name: 'Plumbing company, GM-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Dallas TX',
      handsOff: true,
      f: {
        price: 816000,
        rent: 22667,
        revenue: 133333,
        margin: 17,
        managerPct: 5.4,
        mgmtSrc: 'size'
      },
      note: 'A residential plumbing company with 10 trucks and a service manager (hands-off: pays a manager the size-based percent of revenue), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical plumbing company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-roofing-tampa',
      cat: 'business',
      name: 'Roofing contractor',
      type: 'business',
      loanId: 'bankbiz',
      multRange: [
        1.6,
        4.1
      ],
      region: 'Tampa FL',
      handsOff: true,
      f: {
        price: 998000,
        rent: 32000,
        revenue: 266667,
        margin: 12,
        managerPct: 6.3,
        mgmtSrc: 'size'
      },
      note: 'A roofing contractor with a sales team and crews, run by a manager (hands-off: pays a manager the size-based percent of revenue), about 2.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical roofing contractor figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-pest-charlotte',
      cat: 'business',
      name: 'Pest control company, recurring routes',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.4,
        4.9
      ],
      region: 'Charlotte NC',
      handsOff: true,
      f: {
        price: 898000,
        rent: 22000,
        revenue: 91667,
        margin: 24,
        managerPct: 4.7,
        mgmtSrc: 'size'
      },
      note: 'A pest-control company with recurring route revenue and a branch manager (hands-off: pays a manager the size-based percent of revenue), about 3.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical pest control company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-convenience-memphis',
      cat: 'business',
      name: 'Convenience store with fuel',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Memphis TN',
      handsOff: false,
      f: {
        price: 612000,
        rent: 17000,
        revenue: 283333,
        margin: 6
      },
      note: 'A gas station and store; revenue is mostly low-margin fuel, owner-run (owner-operated: the owner works in it, no manager pay), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical convenience store with fuel figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-convenience-kc',
      cat: 'business',
      name: 'Neighborhood convenience store, no fuel',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        1.4,
        3.9
      ],
      region: 'Kansas City MO',
      handsOff: false,
      f: {
        price: 294000,
        rent: 10200,
        revenue: 60000,
        margin: 17,
        dp: 40
      },
      note: 'A beer, snacks and lottery store, family-run (owner-operated: the owner works in it, no manager pay), about 2.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical neighborhood convenience store figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-restaurant-nashville',
      cat: 'business',
      name: 'Full-service restaurant',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1,
        3.5
      ],
      region: 'Nashville TN',
      handsOff: false,
      f: {
        price: 312000,
        rent: 13000,
        revenue: 108333,
        margin: 12
      },
      note: 'A 90-seat restaurant with a loyal local base, owner-chef run (owner-operated: the owner works in it, no manager pay), about 2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical full-service restaurant figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-restaurant-slc',
      cat: 'business',
      name: 'Franchise fast-casual restaurant',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Salt Lake City UT',
      handsOff: true,
      f: {
        price: 720000,
        rent: 20000,
        revenue: 133333,
        margin: 15,
        managerPct: 5.4,
        mgmtSrc: 'size'
      },
      note: 'A franchised fast-casual store with a general manager (hands-off: pays a manager the size-based percent of revenue), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical franchise fast-casual restaurant figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-coffee-minneapolis',
      cat: 'business',
      name: 'Coffee shop, drive-thru',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.1,
        3.6
      ],
      region: 'Minneapolis MN',
      handsOff: false,
      f: {
        price: 218000,
        rent: 8667,
        revenue: 43333,
        margin: 20
      },
      note: 'A coffee shop with a drive-thru lane, owner-operated (owner-operated: the owner works in it, no manager pay), about 2.1 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical coffee shop figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-bakery-raleigh',
      cat: 'business',
      name: 'Bakery and cafe',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        0.9,
        3.4
      ],
      region: 'Raleigh NC',
      handsOff: false,
      f: {
        price: 171000,
        rent: 7500,
        revenue: 50000,
        margin: 15,
        dp: 40
      },
      note: 'A bakery and cafe with wholesale accounts, owner-baker run (owner-operated: the owner works in it, no manager pay), about 1.9 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical bakery and cafe figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-daycare-boise',
      cat: 'business',
      name: 'Daycare center, 90 children',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.1,
        4.6
      ],
      region: 'Boise ID',
      handsOff: true,
      f: {
        price: 595000,
        rent: 16000,
        revenue: 100000,
        margin: 16,
        managerPct: 4.9,
        mgmtSrc: 'size'
      },
      note: 'A licensed child-care center with a director, owned absentee (hands-off: pays a manager the size-based percent of revenue), about 3.1 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical daycare center figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-daycare-indy',
      cat: 'business',
      name: 'Home-based child care, 30 children',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.6,
        4.1
      ],
      region: 'Indianapolis IN',
      handsOff: false,
      f: {
        price: 270000,
        rent: 8667,
        revenue: 43333,
        margin: 20
      },
      note: 'A small licensed child-care center run by the owner (owner-operated: the owner works in it, no manager pay), about 2.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical home-based child care figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-gym-denver',
      cat: 'business',
      name: 'Fitness gym, 900 members',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.5,
        4
      ],
      region: 'Denver CO',
      handsOff: true,
      f: {
        price: 484000,
        rent: 16133,
        revenue: 73333,
        margin: 22,
        managerPct: 4.4,
        mgmtSrc: 'size'
      },
      note: 'A neighborhood gym with recurring dues and a general manager (hands-off: pays a manager the size-based percent of revenue), about 2.5 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical fitness gym figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-gym-lasvegas',
      cat: 'business',
      name: 'Franchise fitness club',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Las Vegas NV',
      handsOff: true,
      f: {
        price: 840000,
        rent: 23333,
        revenue: 116667,
        margin: 20,
        managerPct: 5.2,
        mgmtSrc: 'size'
      },
      note: 'A franchise fitness club with 2,000 members and a club manager (hands-off: pays a manager the size-based percent of revenue), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical franchise fitness club figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-trucking-dallas',
      cat: 'business',
      name: 'Trucking company, 12 trucks',
      type: 'business',
      loanId: 'bankbiz',
      multRange: [
        1.4,
        3.9
      ],
      region: 'Dallas TX',
      handsOff: false,
      f: {
        price: 941000,
        rent: 32667,
        revenue: 233333,
        margin: 14
      },
      note: 'A regional trucking company; the owner dispatches and sometimes drives (owner-operated: the owner works in it, no manager pay), about 2.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical trucking company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-trucking-atlanta',
      cat: 'business',
      name: 'Trucking fleet, 40 trucks',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Atlanta GA',
      handsOff: true,
      f: {
        price: 2340000,
        rent: 65000,
        revenue: 541667,
        margin: 12,
        dp: 20,
        managerPct: 7.7,
        mgmtSrc: 'size'
      },
      note: 'A freight fleet with a terminal manager and dispatch team (hands-off: pays a manager the size-based percent of revenue), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical trucking fleet figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-ecommerce-boise',
      cat: 'business',
      name: 'E-commerce store, owner-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Boise ID',
      handsOff: false,
      f: {
        price: 594000,
        rent: 16500,
        revenue: 75000,
        margin: 22
      },
      note: 'An online store selling home goods through its own site and Amazon (owner-operated: the owner works in it, no manager pay), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical e-commerce store figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-ecommerce-phoenix',
      cat: 'business',
      name: 'E-commerce brand, team-run',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.4,
        4.9
      ],
      region: 'Phoenix AZ',
      handsOff: true,
      f: {
        price: 2067000,
        rent: 50667,
        revenue: 316667,
        margin: 16,
        managerPct: 6.8,
        mgmtSrc: 'size'
      },
      note: 'A consumer brand sold online with a small team and a warehouse partner (hands-off: pays a manager the size-based percent of revenue), about 3.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical e-commerce brand figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-autorepair-kc',
      cat: 'business',
      name: 'Auto repair shop, 6 bays',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.4,
        3.9
      ],
      region: 'Kansas City MO',
      handsOff: false,
      f: {
        price: 449000,
        rent: 15600,
        revenue: 65000,
        margin: 24
      },
      note: 'A general repair shop with a service writer, owner is the head mechanic (owner-operated: the owner works in it, no manager pay), about 2.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical auto repair shop figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-autorepair-charlotte',
      cat: 'business',
      name: 'Auto repair, 4 locations',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.2,
        4.7
      ],
      region: 'Charlotte NC',
      handsOff: true,
      f: {
        price: 1331000,
        rent: 34667,
        revenue: 216667,
        margin: 16,
        managerPct: 6,
        mgmtSrc: 'size'
      },
      note: 'Four repair shops with a manager at each and an operations lead (hands-off: pays a manager the size-based percent of revenue), about 3.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical auto repair figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-dental-raleigh',
      cat: 'business',
      name: 'Dental practice, owner-dentist',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.5,
        4
      ],
      region: 'Raleigh NC',
      handsOff: false,
      f: {
        price: 825000,
        rent: 27500,
        revenue: 91667,
        margin: 30
      },
      note: 'A general dental practice; the owner treats patients (price near 75% of collections) (owner-operated: the owner works in it, no manager pay), about 2.5 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical dental practice figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-dental-dallas',
      cat: 'business',
      name: 'Dental group, 4 offices',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.6,
        5.1
      ],
      region: 'Dallas TX',
      handsOff: false,
      f: {
        price: 2938000,
        rent: 68000,
        revenue: 283333,
        margin: 24
      },
      note: 'A four-office dental group with associate dentists (needs a clinician owner) (owner-operated: the owner works in it, no manager pay), about 3.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical dental group figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-vet-nashville',
      cat: 'business',
      name: 'Veterinary clinic',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        3,
        5.5
      ],
      region: 'Nashville TN',
      handsOff: false,
      f: {
        price: 1584000,
        rent: 33000,
        revenue: 150000,
        margin: 22
      },
      note: 'A small-animal clinic with two vets; the owner is one of them (owner-operated: the owner works in it, no manager pay), about 4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical veterinary clinic figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-pool-phoenix',
      cat: 'business',
      name: 'Pool service route, 200 pools',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.6,
        4.1
      ],
      region: 'Phoenix AZ',
      handsOff: false,
      f: {
        price: 349000,
        rent: 11200,
        revenue: 35000,
        margin: 32
      },
      note: 'A weekly pool-service route, owner and two technicians (owner-operated: the owner works in it, no manager pay), about 2.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical pool service route figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-salon-slc',
      cat: 'business',
      name: 'Hair salon, 8 chairs',
      type: 'business',
      loanId: 'sellerb',
      multRange: [
        0.6,
        3.1
      ],
      region: 'Salt Lake City UT',
      handsOff: false,
      f: {
        price: 131000,
        rent: 6800,
        revenue: 40000,
        margin: 17,
        dp: 40
      },
      note: 'A salon with booth renters and a loyal client base, owner-stylist (owner-operated: the owner works in it, no manager pay), about 1.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical hair salon figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-pharmacy-memphis',
      cat: 'business',
      name: 'Independent pharmacy',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2,
        4.5
      ],
      region: 'Memphis TN',
      handsOff: false,
      f: {
        price: 744000,
        rent: 20667,
        revenue: 258333,
        margin: 8
      },
      note: 'An independent pharmacy; the owner is the pharmacist in charge (owner-operated: the owner works in it, no manager pay), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical independent pharmacy figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-insurance-atlanta',
      cat: 'business',
      name: 'Insurance agency, book of business',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        4.2,
        6.7
      ],
      region: 'Atlanta GA',
      handsOff: true,
      f: {
        price: 1638000,
        rent: 26250,
        revenue: 75000,
        margin: 35,
        managerPct: 4.4,
        mgmtSrc: 'size'
      },
      note: 'A property-casualty agency with producers and service staff, owned absentee (hands-off: pays a manager the size-based percent of revenue), about 5.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical insurance agency figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-printing-columbus',
      cat: 'business',
      name: 'Commercial printing shop',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.6,
        4.1
      ],
      region: 'Columbus OH',
      handsOff: false,
      f: {
        price: 429000,
        rent: 13750,
        revenue: 125000,
        margin: 11
      },
      note: 'A print shop with digital and wide-format presses, owner-managed (owner-operated: the owner works in it, no manager pay), about 2.6 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical commercial printing shop figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-homecare-tampa',
      cat: 'business',
      name: 'Home care agency, 120 caregivers',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        2.4,
        4.9
      ],
      region: 'Tampa FL',
      handsOff: true,
      f: {
        price: 952000,
        rent: 23333,
        revenue: 166667,
        margin: 14,
        managerPct: 5.8,
        mgmtSrc: 'size'
      },
      note: 'A non-medical home-care agency with a director and schedulers (hands-off: pays a manager the size-based percent of revenue), about 3.4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical home care agency figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-staffing-charlotte',
      cat: 'business',
      name: 'Light-industrial staffing agency',
      type: 'business',
      loanId: 'bankbiz',
      multRange: [
        2,
        4.5
      ],
      region: 'Charlotte NC',
      handsOff: false,
      f: {
        price: 990000,
        rent: 27500,
        revenue: 458333,
        margin: 6
      },
      note: 'A staffing agency; low margin, owner sells and manages clients (owner-operated: the owner works in it, no manager pay), about 3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical light-industrial staffing agency figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-msp-denver',
      cat: 'business',
      name: 'IT managed services provider',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        3.2,
        5.7
      ],
      region: 'Denver CO',
      handsOff: true,
      f: {
        price: 1882000,
        rent: 37333,
        revenue: 133333,
        margin: 28,
        managerPct: 5.4,
        mgmtSrc: 'size'
      },
      note: 'A managed-IT firm with monthly contracts and a service manager (hands-off: pays a manager the size-based percent of revenue), about 4.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical it managed services provider figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-towing-lasvegas',
      cat: 'business',
      name: 'Towing and recovery company',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.5,
        4
      ],
      region: 'Las Vegas NV',
      handsOff: false,
      f: {
        price: 650000,
        rent: 21667,
        revenue: 83333,
        margin: 26
      },
      note: 'A towing company with city rotation contracts, owner-run (owner-operated: the owner works in it, no manager pay), about 2.5 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical towing and recovery company figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-signs-boise',
      cat: 'business',
      name: 'Sign and graphics shop',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        1.3,
        3.8
      ],
      region: 'Boise ID',
      handsOff: false,
      f: {
        price: 354000,
        rent: 12833,
        revenue: 58333,
        margin: 22
      },
      note: 'A sign shop with a wide-format printer and install crew, owner-run (owner-operated: the owner works in it, no manager pay), about 2.3 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical sign and graphics shop figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-carwash-phoenix',
      cat: 'business',
      name: 'Express tunnel car wash',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        4,
        6.5
      ],
      region: 'Phoenix AZ',
      handsOff: true,
      f: {
        price: 3150000,
        rent: 52500,
        revenue: 150000,
        margin: 35,
        managerPct: 5.6,
        mgmtSrc: 'size'
      },
      note: 'An express tunnel car wash with a membership base, run by a manager (hands-off: pays a manager the size-based percent of revenue), about 5 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical express tunnel car wash figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-carwash-tampa',
      cat: 'business',
      name: 'Car wash, 3 sites',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        4.2,
        6.7
      ],
      region: 'Tampa FL',
      handsOff: true,
      f: {
        price: 6989000,
        rent: 112000,
        revenue: 350000,
        margin: 32,
        dp: 30,
        managerPct: 7,
        mgmtSrc: 'size'
      },
      note: 'Three tunnel car washes with membership revenue and a general manager (loan sized under the SBA 7(a) $5M cap) (hands-off: pays a manager the size-based percent of revenue), about 5.2 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical car wash figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-manufacturer-indy',
      cat: 'business',
      name: 'Light manufacturer, 60 employees',
      type: 'business',
      loanId: 'bankbiz',
      multRange: [
        3.7,
        6.2
      ],
      region: 'Indianapolis IN',
      handsOff: true,
      f: {
        price: 10528000,
        rent: 186667,
        revenue: 1166667,
        margin: 16,
        dp: 30,
        managerPct: 8.7,
        mgmtSrc: 'size'
      },
      note: 'A contract metal-parts manufacturer with a plant manager (GF Data lower-middle-market size) (hands-off: pays a manager the size-based percent of revenue), about 4.7 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical light manufacturer figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    {
      id: 'bc-biz-franchise-group-nash',
      cat: 'business',
      name: 'Franchise restaurant group, 4 units',
      type: 'business',
      loanId: 'sba7a',
      multRange: [
        3,
        5.5
      ],
      region: 'Nashville TN',
      handsOff: true,
      f: {
        price: 3960000,
        rent: 82500,
        revenue: 750000,
        margin: 11,
        dp: 20,
        managerPct: 8.1,
        mgmtSrc: 'size'
      },
      note: 'Four franchised restaurants with unit managers and an area manager (hands-off: pays a manager the size-based percent of revenue), about 4 times yearly owner earnings. Typical, not a quote.',
      prov: {
        kind: 'curated',
        source: 'hand-entered typical franchise restaurant group figures: revenue, owner earnings (SDE) and price multiple chosen inside the range commonly published by BizBuySell (small business) and GF Data (larger deals) for this industry and size; no page was fetched or read for this entry; not a listing',
        date: '2026-12-12',
        real: false
      }
    },
    /* BEST-CATALOG-APPEND-MARKER: add-entry.js inserts new entries above this line; do not remove it */
  ];
  BEST_CATALOG.push(
    ...BEST_BUSINESS_DATA.map((x) =>
      Object.assign({ tier: 0, tierName: 'Catalog', best: true }, x, {
        why: (m) => [TYP + x.note, 'Price ' + usd(m.price) + ', rent ' + usd(m.rent) + '/mo, cash needed ' + usd(m.cash) + ' = ' + usd(m.down) + ' down + ' + usd(m.closing) + ' closing.'],
      }),
    ),
  );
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
    const costs = (price, taxPct, insPct, perMo) => {
      f.tax = Math.max(20, Math.round((price * taxPct * jit(0.9, 1.1)) / 1200));
      f.ins = Math.max(45, Math.round((price * insPct * jit(0.9, 1.1)) / 1200));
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
  const exCat = (type, multi) => (type === 'house' ? (multi ? 'multi' : 'house') : type);
  /* ---------- editable examples. EXAMPLES above is the shipped table and is never changed. The user's own edits are a separate map of overrides { <example id>: { field: value } } (EXOV below, kept in localStorage 'rep-v4-examples' by the app).
     EVERY consumer reads an example through exEff(): shipped fields merged with the overrides. A field the user never edited follows the shipped value; an edited field wins. Overrides are not part of any portfolio, Saved portfolio or Undo snapshot. ---------- */
  const EXKEY = 'rep-v4-examples',
    EXV = 1;
  const ALLC = ['house', 'multi', 'commercial', 'business'],
    RECATS = ['house', 'multi'],
    PROPC = ['house', 'multi', 'commercial'];
  /* the editable fields: kind usd / pct / int, the allowed range, and the categories that have the field */
  const EXF = {
    price: { kind: 'usd', min: 1, max: 1e10, cats: ALLC },
    rent: { kind: 'usd', min: 0, max: 1e9, cats: PROPC },
    revenue: { kind: 'usd', min: 0, max: 1e10, cats: ['business'] },
    margin: { kind: 'pct', min: 0, max: 100, cats: ['business'] },
    tax: { kind: 'usd', min: 0, max: 1e9, cats: PROPC },
    ins: { kind: 'usd', min: 0, max: 1e9, cats: PROPC },
    hoa: { kind: 'usd', min: 0, max: 1e9, cats: PROPC },
    nnn: { kind: 'pct', min: 0, max: 100, cats: ['commercial'] },
    capex: { kind: 'usd', min: 0, max: 1e10, cats: RECATS },
    arv: { kind: 'usd', min: 0, max: 1e10, cats: RECATS },
    capexMonths: { kind: 'int', min: 0, max: 120, cats: RECATS },
    growth: { kind: 'pct', min: -50, max: 100, cats: ALLC },
    sellCost: { kind: 'pct', min: 0, max: 50, cats: ALLC },
    dp: { kind: 'pct', min: 0, max: 100, cats: ALLC },
    units: { kind: 'int', min: 2, max: 500, cats: ['multi'] },
  };
  const EXORDER = {
    house: ['price', 'capex', 'arv', 'capexMonths', 'rent', 'tax', 'ins', 'hoa', 'growth', 'sellCost', 'dp'],
    multi: [
      'units',
      'price',
      'capex',
      'arv',
      'capexMonths',
      'rent',
      'tax',
      'ins',
      'hoa',
      'growth',
      'sellCost',
      'dp',
    ],
    commercial: ['price', 'rent', 'tax', 'ins', 'hoa', 'nnn', 'growth', 'sellCost', 'dp'],
    business: ['price', 'revenue', 'margin', 'growth', 'sellCost', 'dp'],
  };
  const exFields = (cat) => (EXORDER[cat] || []).slice();
  const EXLBL = {
    price: 'Price',
    rent: 'Monthly rent',
    revenue: 'Total revenue',
    margin: 'Profit margin',
    tax: 'Property tax / mo',
    ins: 'Insurance / mo',
    hoa: 'HOA / mo',
    nnn: 'Tenants pay costs (NNN)',
    capex: 'Improvement budget',
    arv: 'New appraised value',
    capexMonths: 'Months to finish',
    growth: 'Growth / yr',
    sellCost: 'Selling costs',
    dp: 'Down payment',
    units: 'Number of units',
    loanId: 'Loan',
  };
  const exLabel = (k, cat) =>
    k === 'price' && (cat === 'commercial' || cat === 'business')
      ? 'Purchase price'
      : k === 'rent' && cat === 'multi'
        ? 'Total rent / mo'
        : k === 'rent' && cat === 'commercial'
          ? 'Monthly rent (all tenants)'
          : k === 'hoa' && cat === 'commercial'
            ? 'CAM & operating / mo'
            : k === 'growth'
              ? cat === 'house' || cat === 'multi'
                ? 'Value growth / yr'
                : cat === 'commercial'
                  ? 'Value growth / yr'
                  : 'Business growth / yr'
              : EXLBL[k] || k;
  const exLoanOk = (cat, type, id) =>
    typeof id === 'string' &&
    (cat === 'multi'
      ? MFLOANS.some((l) => l.id === id)
      : LOANS.some((l) => l.id === id && l.types.indexOf(type) >= 0));
  /* the ONE validation function: a value the user typed (number or text) for one field -> { ok, v } or { ok:false, msg }. Blocking only for impossible values (not a number, negative, out of range); the last good value is kept by the caller. */
  function exCheck(cat, k, raw) {
    const sp = EXF[k];
    if (!sp || sp.cats.indexOf(cat) < 0) return { ok: false, msg: 'Not an editable number' };
    let v = raw;
    if (typeof v === 'string') {
      const t = v.replace(/[,\s$]/g, '');
      if (t === '') return { ok: false, msg: "Can't be blank" };
      v = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
    } else if (typeof v !== 'number') return { ok: false, msg: 'Enter a number' };
    if (!isFinite(v)) return { ok: false, msg: 'Enter a number' };
    if (k === 'units') {
      if (v !== Math.round(v) || v < 2 || v > 500) return { ok: false, msg: 'Use a whole number, 2 to 500' };
      return { ok: true, v };
    }
    if (v < 0 && sp.min >= 0) return { ok: false, msg: "Can't be negative" };
    if (v < sp.min)
      return {
        ok: false,
        msg: sp.min > 0 && sp.min < 2 ? 'Must be more than 0' : 'At least ' + sp.min + '%',
      };
    if (v > sp.max) return { ok: false, msg: sp.kind === 'pct' ? 'At most ' + sp.max + '%' : 'Too large' };
    v =
      sp.kind === 'int'
        ? Math.round(v)
        : sp.kind === 'usd'
          ? Math.round(v * 100) / 100
          : Math.round(v * 1e4) / 1e4;
    return { ok: true, v };
  }
  /* shipped fields merged with the overrides -> the effective example every consumer uses (a new object; the shipped one is never touched). A different loan drops the shipped down payment, so the loan's own terms apply unless the user typed one. */
  function exEff(ex, ov) {
    ov = ov || {};
    const f = Object.assign({}, ex.f),
      cat = ex.cat;
    [
      'price',
      'rent',
      'tax',
      'ins',
      'hoa',
      'nnn',
      'capex',
      'arv',
      'capexMonths',
      'growth',
      'sellCost',
      'dp',
    ].forEach((k) => {
      if (ov[k] !== undefined && EXF[k].cats.indexOf(cat) >= 0) f[k] = ov[k];
    });
    const loanId = ov.loanId !== undefined && exLoanOk(cat, ex.type, ov.loanId) ? ov.loanId : ex.loanId;
    if (loanId !== ex.loanId && ov.dp === undefined) delete f.dp;
    if (cat === 'business' && (ov.revenue !== undefined || ov.margin !== undefined)) {
      const rv = ov.revenue !== undefined ? ov.revenue : f.revenue,
        mg = ov.margin !== undefined ? ov.margin : f.margin;
      f.revenue = rv;
      f.margin = mg;
      f.rent = Math.round((rv * mg) / 100);
    } /* owner profit = revenue x margin */
    const units = cat === 'multi' && ov.units !== undefined ? ov.units : ex.units;
    return Object.assign({}, ex, {
      f,
      loanId,
      units,
      shipped: ex.shipped || ex,
      edited: Object.keys(ov).filter(
        (k) => ov[k] !== undefined && (k === 'loanId' || (EXF[k] && EXF[k].cats.indexOf(cat) >= 0)),
      ),
      ov: Object.assign({}, ov),
    });
  }
  /* what a field holds on the asset an example makes (the value the editor shows) */
  const exVal = (ex, k) => {
    const h = exampleAsset(ex);
    return k === 'units' ? unitsOf(h) : k === 'loanId' ? ex.loanId : h[k];
  };
  /* drop overrides that equal what the example would have anyway, so 'Edited' means different from the shipped example and a later shipped change flows through */
  function exPrune(ex, ov) {
    const sh = ex.shipped || ex,
      o = Object.assign({}, ov);
    if (o.loanId !== undefined && (o.loanId === sh.loanId || !exLoanOk(sh.cat, sh.type, o.loanId)))
      delete o.loanId;
    Object.keys(o).forEach((k) => {
      if (o[k] === undefined) {
        delete o[k];
        return;
      }
      if (k === 'loanId') return;
      const t = Object.assign({}, o);
      delete t[k];
      if (exVal(exEff(sh, t), k) === o[k]) delete o[k];
    });
    return o;
  }
  /* cleaning stored overrides: unknown ids and fields dropped, bad types ignored, numbers clamped */
  function exClean(raw) {
    const out = { v: EXV, ov: {} };
    if (
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      !raw.ov ||
      typeof raw.ov !== 'object' ||
      Array.isArray(raw.ov)
    )
      return out;
    Object.keys(raw.ov).forEach((id) => {
      const ex = EXAMPLES.find((x) => x.id === id),
        src = raw.ov[id];
      if (!ex || !src || typeof src !== 'object' || Array.isArray(src)) return;
      const o = {};
      Object.keys(src).forEach((k) => {
        const x = src[k];
        if (k === 'loanId') {
          if (exLoanOk(ex.cat, ex.type, x)) o.loanId = x;
          return;
        }
        const sp = EXF[k];
        if (!sp || sp.cats.indexOf(ex.cat) < 0 || typeof x !== 'number' || !isFinite(x)) return;
        let v = Math.min(sp.max, Math.max(sp.min, x));
        v =
          sp.kind === 'int'
            ? Math.round(v)
            : sp.kind === 'usd'
              ? Math.round(v * 100) / 100
              : Math.round(v * 1e4) / 1e4;
        o[k] = v;
      });
      const p = exPrune(ex, o);
      if (Object.keys(p).length) out.ov[id] = p;
    });
    return out;
  }
  let EXOV = {};
  const exOverrides = () => EXOV;
  const exSet = (map) => {
    EXOV = exClean({ v: EXV, ov: map }).ov;
    return EXOV;
  };
  const exEffective = (id, ov) => {
    const ex = EXAMPLES.find((x) => x.id === id);
    return ex ? exEff(ex, ov !== undefined ? ov : EXOV[id]) : null;
  };
  const examplesFor = (type, multi) =>
    EXAMPLES.filter((x) => x.cat === exCat(type, multi))
      .sort((a, b) => a.tier - b.tier)
      .map((x) => exEff(x, EXOV[x.id]));
  const exampleById = (id) => exEffective(id);
  const exampleShipped = (id) => EXAMPLES.find((x) => x.id === id) || null;
  /* storage helpers: storage = anything with getItem / setItem (the app passes localStorage; tests pass a stub). Every call is wrapped; failure keeps the overrides in memory. */
  function exRead(storage) {
    try {
      const t = storage.getItem(EXKEY);
      if (t == null) return { ok: true, ov: {} };
      let j;
      try {
        j = JSON.parse(t);
      } catch (e) {
        return { ok: true, ov: {}, bad: true };
      }
      return { ok: true, ov: exClean(j).ov };
    } catch (e) {
      return { ok: false, ov: null };
    }
  }
  function exWrite(storage) {
    try {
      storage.setItem(EXKEY, JSON.stringify({ v: EXV, ov: EXOV }));
      return true;
    } catch (e) {
      return false;
    }
  }
  function exLoad(storage) {
    const r = exRead(storage);
    if (r.ov) EXOV = r.ov;
    return r.ok;
  }
  /* save ONE example's overrides (empty = reset it). Re-reads the stored map first so another tab's edits to other examples are kept. Returns true when it reached storage. */
  function exCommit(storage, id, ov) {
    const ex = EXAMPLES.find((x) => x.id === id);
    if (!ex) return false;
    const r = exRead(storage),
      base = r.ov || EXOV,
      next = Object.assign({}, base),
      p = exPrune(ex, exClean({ v: EXV, ov: { [id]: ov || {} } }).ov[id] || {});
    if (Object.keys(p).length) next[id] = p;
    else delete next[id];
    EXOV = next;
    return exWrite(storage);
  }
  const exExport = () => ({ v: EXV, ov: JSON.parse(JSON.stringify(EXOV)) });
  function exImport(obj, storage) {
    EXOV = exClean(obj).ov;
    return exWrite(storage);
  }
  const exClearAll = (storage) => {
    EXOV = {};
    try {
      storage.removeItem(EXKEY);
      return true;
    } catch (e) {
      return false;
    }
  };
  /* editing a draft (a plain overrides object). Returns { ok, draft } or { ok:false, msg }; a draft is never stored until exCommit. Units rescale the money fields like the asset page does, so the per-unit figures stay the same. */
  function exDraftSet(ex0, draft, k, raw) {
    const sh = ex0.shipped || ex0,
      cat = sh.cat,
      d = Object.assign({}, draft);
    if (k === 'loanId') {
      if (!exLoanOk(cat, sh.type, raw)) return { ok: false, msg: 'Pick a loan from the list' };
      d.loanId = raw;
      delete d.dp;
      return { ok: true, draft: d };
    }
    const c = exCheck(cat, k, raw);
    if (!c.ok) return c;
    if (k === 'units') {
      const cur = exEff(sh, d),
        a0 = exampleAsset(cur),
        f = c.v / unitsOf(a0);
      ['price', 'rent', 'capex', 'arv'].forEach((q) => {
        if (q === 'price' || q === 'rent' || a0[q] > 0)
          d[q] = Math.max(EXF[q].min, Math.min(EXF[q].max, Math.round(a0[q] * f)));
      });
      ['tax', 'ins', 'hoa'].forEach((q) => {
        if (d[q] !== undefined) d[q] = Math.max(0, Math.min(EXF[q].max, Math.round(d[q] * f)));
      });
    }
    d[k] = c.v;
    return { ok: true, draft: d };
  }
  const exDirty = (ex0, a, b) =>
    JSON.stringify(sortKeys(exPrune(ex0.shipped || ex0, a || {}))) !==
    JSON.stringify(sortKeys(exPrune(ex0.shipped || ex0, b || {})));
  const sortKeys = (o) =>
    Object.keys(o)
      .sort()
      .reduce((q, k) => {
        q[k] = o[k];
        return q;
      }, {});
  /* the example's own sanity rules; each fires exactly when its rule is broken. Non-blocking: the app shows them as warnings. m = exampleMetrics(S, ex). */
  function exWarnings(S, ex, m) {
    m = m || exampleMetrics(S, ex);
    const w = [],
      l = loanById(ex.loanId);
    if (m.cf < 0)
      w.push({ id: 'cf', text: 'Cash flow is negative: ' + usd(m.cf).replace('$-', '-$') + ' a month.' });
    if (m.pay > 0.5 && m.minDscr > 0 && m.dscr < m.minDscr)
      w.push({
        id: 'dscr',
        text: 'DSCR ' + m.dscr.toFixed(2) + ' is below the ' + m.minDscr + ' this loan usually wants.',
      });
    if (ex.cat === 'multi' && l && !mfFit(l, ex.units, !!ex.pack).ok)
      w.push({
        id: 'elig',
        text:
          'This loan is not for ' +
          ex.units +
          (ex.pack ? ' houses' : ' units') +
          ': ' +
          l.only.charAt(0).toLowerCase() +
          l.only.slice(1) +
          '.',
      });
    if (ex.loanId === 'sba7a' && m.loan > 5e6)
      w.push({
        id: 'sba',
        text: 'An SBA 7(a) loan tops out at $5,000,000; this one is ' + usd(m.loan) + '.',
      });
    if (ex.multRange && (m.mult < ex.multRange[0] || m.mult > ex.multRange[1]))
      w.push({
        id: 'mult',
        text:
          'Price is ' +
          m.mult.toFixed(1) +
          '× yearly profit; typical is ' +
          ex.multRange[0] +
          ' to ' +
          ex.multRange[1] +
          '×.',
      });
    if (ex.capBand && (m.cap < ex.capBand[0] || m.cap > ex.capBand[1]))
      w.push({
        id: 'cap',
        text:
          'Cap rate ' +
          m.cap.toFixed(1) +
          '% is outside the typical ' +
          ex.capBand[0] +
          ' to ' +
          ex.capBand[1] +
          '%.',
      });
    if (ex.arvRule && m.price > (m.arv * ex.arvRule) / 100 - m.capex)
      w.push({
        id: 'rule',
        text:
          'Price is above the ' +
          ex.arvRule +
          '% rule (most to pay ' +
          usd((m.arv * ex.arvRule) / 100 - m.capex) +
          ').',
      });
    return w;
  }
  const exFmt = (k, v) =>
    k === 'loanId'
      ? (loanById(v) || { name: String(v) }).name
      : EXF[k].kind === 'usd'
        ? usd(v)
        : EXF[k].kind === 'pct'
          ? pc(v, 2)
          : k === 'capexMonths'
            ? v + ' mo'
            : String(v);
  /* the options the Add screen passes to newAsset for an example (multi-family: the per-unit defaults for that size first, then the example's own numbers) */
  const exampleOpts = (ex) =>
    Object.assign(
      { addr: ex.name },
      ex.cat === 'multi'
        ? Object.assign({ kind: 'multi', units: ex.units, pack: !!ex.pack }, mfDefaults(ex.units, !!ex.pack))
        : {},
      { addr: ex.name },
      ex.f,
    );
  const exampleAsset = (ex) => newAsset(ex.type, ex.loanId, Object.assign({ fresh: true }, exampleOpts(ex)));
  /* what the example makes, in numbers (S = the user's assumptions for vacancy, management, repairs and closing): used for the one-line summary, the preview and the tests */
  function exampleMetrics(S, ex) {
    S = S || { g: GDEF };
    const h = exampleAsset(ex),
      noi = noiOf(S, h),
      pay = payment(h) + mipMonthly(h),
      lift = +h.liftIncome || 0,
      h2 = Object.assign({}, h, { rent: h.rent * (1 + lift / 100) }),
      noi2 = noiOf(S, h2);
    const m = {
      h,
      type: h.type,
      price: h.price,
      capex: h.capex || 0,
      arv: +h.arv || 0,
      rent: h.rent,
      lift,
      rentAfter: h2.rent,
      revenue: h.type === 'business' ? revOf(h) : 0,
      margin: h.type === 'business' ? marginOf(h) : 0,
      units: unitsOf(h),
      dp: h.dp,
      down: downAmt(h),
      closing: (h.price * clPct(S, h)) / 100,
      loan: loan(h),
      pay,
      noi,
      noiAfter: noi2,
      cf: noi - pay,
      cfAfter: noi2 - pay,
      dscr: pay > 0.5 ? dscrOf(S, h).value : Infinity /* A3: the one DSCR (E.dscrOf) */,
      dscrAfter: pay > 0.5 ? dscrOf(S, h2).value : Infinity,
      minDscr: dscrMinOf(h),
      cash: needFor(S, h),
      cap: ((noi * 12) / h.price) * 100,
      mult: h.rent > 0 ? h.price / (h.rent * 12) : 0,
      loanId: h.loanId,
    };
    if (ex.alt) {
      const a = newAsset(ex.type, ex.loanId, Object.assign({ fresh: true }, exampleOpts(ex), { dp: ex.alt }));
      m.altCf = noiOf(S, a) - payment(a) - mipMonthly(a);
    }
    if (ex.id === 'home-exec') {
      const a = newAsset('house', 'conv30', Object.assign({ fresh: true }, exampleOpts(ex)));
      m.altPay = payment(a);
      m.altCf = noiOf(S, a) - payment(a);
    }
    return m;
  }
  /* the (i) text: the shipped example's own research basis and derivation, always worked out on the SHIPPED numbers so it stays true; when the user changed fields it starts with 'Original / Yours' for each one and shows the numbers the edited example makes */
  function exampleInfo(S, ex) {
    const sh = ex.shipped || ex,
      m0 = exampleMetrics(S, sh),
      w = sh.why(m0, sh),
      ed = ex.edited || [];
    let b = w[0],
      e = w[1];
    if (ed.length) {
      const a0 = exampleAsset(sh),
        a1 = exampleAsset(ex),
        m = exampleMetrics(S, ex),
        lines = ed.map(
          (k) =>
            exLabel(k, sh.cat) +
            ': Original ' +
            exFmt(k, exVal(sh, k)) +
            ' / Yours ' +
            exFmt(k, exVal(ex, k)),
        );
      b =
        'You changed this example. ' +
        lines.join('. ') +
        '. With your numbers: cash needed ' +
        usd(m.cash) +
        ', cash flow ' +
        usd(m.cf).replace('$-', '-$') +
        ' a month' +
        (m.pay > 0.5 ? ', DSCR ' + m.dscr.toFixed(2) : '') +
        ' (original: ' +
        usd(m0.cash) +
        ', ' +
        usd(m0.cf).replace('$-', '-$') +
        ' a month). Original: ' +
        w[0];
      e = 'Original derivation: ' + w[1];
      void a0;
      void a1;
    }
    return { t: sh.tierName + ': ' + sh.name + (ed.length ? ' (edited)' : ''), b, e };
  }
  /* ---------- BA0: BEST AVAILABLE. E.bestAvailable(S, opts) picks the best asset to buy next from the example catalog (the 16 purchase examples, with the user's own edits, plus BEST_CATALOG).
     Pure: never changes S, no DOM, no storage, no clock, no random. For every candidate the existing planner runs on the user's state with the candidate appended as the LAST planned asset (exactly what the Add button does),
     so every number comes from existing engine math: plan-end net worth = planR(S').horizon.nw (today's dollars, the app default), cash flow / cash needed / DSCR = exampleMetrics, feasibility = E.feasible's verdict for that asset.
     opts: { sort: 'networth' (default) | 'cashflow' | 'coc' | 'dscr' | 'cash', types: ['house','multi','commercial','business'] (default all), minPrice, maxPrice, limit (default 10), maxScan (default 60), includeInfeasible (default false) }.
     Ranking: an asset the plan can buy (verdict ok or tight) always ranks above one it cannot (verdict no / never funded / bought after the plan ends); among the buyable ones by the chosen sort; ties by plan-end net worth, then id.
     Spec and growth plan: agents/playbook/best-available.md. */
  const BEST_TYPES = ['house', 'multi', 'commercial', 'business'],
    BEST_SORTS = ['networth', 'cashflow', 'coc', 'dscr', 'cash', 'soonest'] /* BA12: 'soonest' = the earliest month the plan can buy it (the planner's purchase month, the same as Can I buy this? and auto-place) */,
    BEST_MAX_SCAN = 120 /* BA5: the most candidates one scan evaluates. With the generated catalog (15,000+ examples) a filter can match thousands; the best 120 by the cheap proxy are evaluated and the page says so (was 400 before BA5, 60 before the prefilter) */,
    BEST_MAX_SCAN_NOPRE = 60 /* the cap when the prefilter is switched off (opts.prefilter === false): the full scan costs 25-60 ms per candidate */,
    BEST_CEIL_SLACK = 1.25; /* the cash ceiling of the prefilter is the most money the base plan ever has (cash + savings + borrowing room) times this slack */
  /* the cheap proxy of a sort (exampleMetrics only, no planner): it chooses which candidates the planner runs first / at all when a filter matches more than the cap. BA12: 'soonest' uses the least cash to close (less cash = the plan has it sooner). */
  const bestProxy = (sortId, m) => {
    const y = m.cash > 0 ? (m.cf * 12) / m.cash : m.cf > 0 ? 1e9 : -1e9;
    return sortId === 'cash' || sortId === 'soonest' ? -m.cash : sortId === 'dscr' ? (m.pay > 0.5 && isFinite(m.dscr) ? m.dscr : 1e9) : sortId === 'cashflow' ? m.cf : sortId === 'coc' ? y : y + m.cf / 1e4;
  };
  const bestMoney = (n) => {
    const a = Math.abs(+n || 0),
      s = n < -0.5 ? '-' : '';
    return s + '$' + (a >= 1e6 ? String(+(a / 1e6).toFixed(2)) + 'M' : a >= 1e4 ? Math.round(a / 1e3) + 'K' : Math.round(a).toLocaleString('en-US'));
  };
  /* every candidate: the four tiers of each category as the user sees them (their edits applied) then the catalog; { ex, src, key } */
  function bestPool() {
    const out = [];
    BEST_TYPES.forEach((c) =>
      examplesFor(c === 'multi' ? 'house' : c, c === 'multi').forEach((ex) => out.push({ ex, src: 'example', key: ex.id })),
    );
    BEST_CATALOG.forEach((ex) => out.push({ ex, src: 'catalog', key: ex.id }));
    if (BEST_GEN_ON) bestGenAll().forEach((ex) => out.push({ ex, src: 'catalog', key: ex.id })); /* BA5: the generated examples (91g-best-gen.js) */
    return out;
  }
  /* the asset the candidate would become: the Add path (exampleAsset), named after the example. id = null gives the normal fresh id (what the app adds); evaluation uses a fixed id so results are repeatable. */
  function bestAsset(ex, id) {
    const h = exampleAsset(ex);
    if (id) h.id = id;
    h.addr = ex.name;
    return h;
  }
  /* BA10: the cap selection of 'Let the app pick' (opts.autoPick). Same cheap numbers as the plain cap (exampleMetrics only, no planner) but built for 'the best assets they can afford':
     (1) a candidate the user's money can plausibly reach ranks first (cash to close within what the base plan holds in its first 3 years = tier 2, within what it ever holds = tier 1, beyond or ruled out by the cheap lender rules = tier 0);
     (2) inside a tier the ones that cash flow (above $0 a month) come before the ones that lose money (the plan blocks a home that loses money anyway);
     (3) then the chosen sort's proxy. The scan is spread over the types in view (homes get the biggest share) and over regions and loans (a cell of type x region x loan gives at most a few), so 120 slots are not all one kind.
     Pure, deterministic (ties by catalog order). */
  const BEST_TYPE_SHARE = { house: 0.4, multi: 0.25, commercial: 0.2, business: 0.15 };
  function bestAutoSelect(S, all, sortId, cap) {
    const base = bestBase(S);
    const sc = all.map((c, j) => {
      const m = exampleMetrics(S, c.ex),
        prox = bestProxy(sortId, m),
        tier = m.cash > base.ceil ? 0 : m.cash <= base.soon * 1.05 ? 2 : 1; /* the lender-rule rejects are checked lazily below, only on the ones about to be picked (the cheap cash tiers sort the whole pool) */
      return { c, m, j, tier, pos: m.cf > 0 ? 1 : 0, prox, cell: c.ex.cat + '|' + (c.ex.region || '') + '|' + c.ex.loanId };
    });
    sc.sort((a, b) => b.tier - a.tier || b.pos - a.pos || b.prox - a.prox || a.j - b.j);
    const cats = [...new Set(sc.map((x) => x.c.ex.cat))],
      wsum = cats.reduce((a, k) => a + (BEST_TYPE_SHARE[k] || 0.1), 0),
      quota = {};
    cats.forEach((k) => (quota[k] = Math.max(8, Math.round((cap * (BEST_TYPE_SHARE[k] || 0.1)) / wsum))));
    const cellN = {},
      catN = {},
      out = [],
      rest = [];
    sc.forEach((x) => {
      const k = x.c.ex.cat;
      if (out.length >= cap) {
        rest.push(x);
        return;
      }
      if ((catN[k] || 0) < quota[k] && (cellN[x.cell] || 0) < 3 && !(x.tier && bestPrefilter(S, x.c.ex, x.m, base))) {
        out.push(x);
        catN[k] = (catN[k] || 0) + 1;
        cellN[x.cell] = (cellN[x.cell] || 0) + 1;
      } else rest.push(x);
    });
    for (let i = 0; out.length < cap && i < rest.length; i++) if (rest[i].tier === 0 || !bestPrefilter(S, rest[i].c.ex, rest[i].m, base)) out.push(rest[i]);
    for (let i = 0; out.length < cap && i < rest.length; i++) if (out.indexOf(rest[i]) < 0) out.push(rest[i]); /* too few survivors: fill with the rest so the page has something to show */
    return out.slice(0, cap).map((x) => x.c);
  }
  /* the candidates a call will scan: filtered by type and price, in catalog order, capped at maxScan */
  function bestCandidates(S, opts) {
    opts = opts || {};
    const types = Array.isArray(opts.types) && opts.types.length ? opts.types : BEST_TYPES,
      lo = +opts.minPrice > 0 ? +opts.minPrice : 0,
      hi = +opts.maxPrice > 0 ? +opts.maxPrice : Infinity,
      pre = opts.prefilter !== false,
      cap = Math.max(1, Math.min(2000, Math.round(+opts.maxScan) || (pre ? BEST_MAX_SCAN : BEST_MAX_SCAN_NOPRE))),
      want = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean),
      rg = want(opts.regions || opts.region),
      ln = want(opts.loanIds || opts.loanId);
    /* BA7: region and loan filters; an entry without a region never matches a region filter (absent = unknown), every entry has a loan */
    const all = bestPool().filter(
      (c) =>
        types.indexOf(c.ex.cat) >= 0 &&
        c.ex.f.price >= lo &&
        c.ex.f.price <= hi &&
        (!rg.length || (c.ex.region && rg.indexOf(c.ex.region) >= 0)) &&
        (!ln.length || ln.indexOf(c.ex.loanId) >= 0),
    );
    if (all.length <= cap) return { list: all, pool: all.length, capped: false };
    /* BA5: more matches than the cap = evaluate the best 'cap' by the cheap proxy of the chosen sort (exampleMetrics only, no planner), ties by catalog order; the result is memoised per state and filter */
    const memo = bestMemoFor(S),
      ck = 'cap|' + JSON.stringify([opts.sort || 'networth', types, lo, hi, rg, ln, cap, BEST_GEN_ON, !!opts.autoPick]);
    memo.caps = memo.caps || new Map();
    let top = memo.caps.get(ck);
    if (!top) {
      const sortId = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
        kk = opts.autoPick
          ? null /* BA10: the auto pick has its own scoring (bestAutoSelect) */
          : new Map(
          all.map((c, j) => {
            return [c, [bestProxy(sortId, exampleMetrics(S, c.ex)), j]];
          }),
        );
      top = opts.autoPick ? bestAutoSelect(S, all, sortId, cap) : all.slice().sort((a, b) => kk.get(b)[0] - kk.get(a)[0] || kk.get(a)[1] - kk.get(b)[1]).slice(0, cap);
      memo.caps.set(ck, top);
    }
    return { list: top, pool: all.length, capped: true };
  }
  const BEST_MEMO = new Map(); /* fingerprint of the state -> { candidate fingerprint -> result }; at most 4 states are kept */
  const bestClearMemo = () => BEST_MEMO.clear(); /* BA9: tests (and the page, if it ever needs a cold scan) */
  const bestFp = (S) => JSON.stringify([S.g, S.p, (S.houses || []).filter((h) => h.status !== 'owned'), S.veh || null, S.orderV || 0].concat(ownedOf(S).length ? [ownedOf(S)] : [])); /* SEP1: the planned list is the plan; what you own is in the key only because its loans and rent count in the lender checks */ /* BA6: the whole user state the scan depends on (Finances = S.p, Settings = S.g, the assets, vehicles) */
  const bestCandFp = (c) => JSON.stringify([c.ex.id, c.ex.f, c.ex.loanId, c.ex.units || 0, !!c.ex.pack, c.ex.type]);
  function bestMemoFor(S) {
    const fp = bestFp(S);
    let m = BEST_MEMO.get(fp);
    if (!m) {
      if (BEST_MEMO.size >= 4) BEST_MEMO.delete(BEST_MEMO.keys().next().value);
      m = new Map();
      BEST_MEMO.set(fp, m);
    }
    return m;
  }
  /* SEP1: Best available always runs on the planned portfolio alone; what you own never pays for a candidate */
  const bestStateWith = (S, h) => {
    const P = plannedOnly(S);
    P.houses.push(h);
    return P;
  };
  /* the plan without any candidate: plan-end net worth to compare with, and the cash ceiling for the prefilter (memoised per state) */
  function bestBase(S) {
    const memo = bestMemoFor(S);
    if (memo.base) return memo.base;
    const pl = planR(plannedOnly(S)),
      raw = pl.raw || pl;
    /* BA6 cash ceiling: the candidate is the LAST planned asset, so before its own purchase the plan is the base plan; the most cash it can ever find = the most (cash + savings + borrowing room) the base plan holds in any month of the horizon. Slack 1.25 on top. */
    let top = 0,
      soon = 0;
    try {
      for (let t = 0; t <= raw.T; t++) {
        const a = raw.at(t),
          p = raw.poolAt(t),
          have = (+a.cash || 0) + (+a.sav || 0) + (+p.room || 0) + (+p.cash || 0);
        top = Math.max(top, have);
        if (t <= 36) soon = Math.max(soon, have); /* BA10: the most money in the first 3 years: the 'can afford soon' proxy of the auto pick */
      }
    } catch (e) {
      top = Infinity; /* never reject on a cash ceiling we could not compute */
      soon = Infinity;
    }
    /* the planner may buy later than the base plan's own horizon T (up to the simulation length TS, at least 600 months; the property test found a purchase at month 476 with T = 336), so the ceiling is scaled by TS / T: money builds up about in proportion to time */
    const TS = Math.max(600, Math.min(2400, Math.round(isFinite(+S.g.horizon) ? +S.g.horizon : GDEF.horizon)));
    return (memo.base = { nw: pl.horizon.nw, planM: pl.planM, cf: pl.horizon.cf, soon, simYears: Math.round(TS / 12) /* BA12: the planner looks this many years ahead; a candidate it never buys is 'cannot buy within N years' */, ceil: top * BEST_CEIL_SLACK * Math.max(1, TS / Math.max(1, raw.T)) });
  }
  /* BA6: the cheap rejects. Each rule below is a test the full run (E.feasible) ALSO applies and that depends only on the candidate (or on a ceiling the plan can never exceed), so a candidate rejected here would have been
     not buyable anyway (verdict 'no', 'never' or 'late'): (1) the lender's DSCR rule, same condition as feasAsset (tested loan, DSCR under the minimum less FEAS.dscrNear); (2) the loan-to-value rule; (3) cash to close above the ceiling.
     Returns '' (survives) or the plain reason. No new money semantics: m = exampleMetrics, dscrOf, FEAS, loanById are the existing ones. */
  function bestPrefilter(S, ex, m, base) {
    const h = m.h,
      hasLoan = loan(h) > 0.5 && m.pay > 0.5;
    if (hasLoan) {
      const ds = dscrOf(S, h);
      if (ds.tested && ds.value !== null && ds.value < ds.min - FEAS.dscrNear) return 'Lender rule - DSCR ' + ds.value.toFixed(2) + ' vs ' + ds.min;
      const pre = loanById(h.loanId),
        ltvMax = pre && pre.dp < 100 ? 100 - pre.dp : null;
      if (ltvMax !== null && baseAmt(h) > 0 && (loan(h) / (1 + (h.mipUp || 0) / 100) / baseAmt(h)) * 100 > ltvMax + 0.01) return 'Lender rule - loan over ' + ltvMax + '% of the price';
    }
    if (base && isFinite(base.ceil) && m.cash > base.ceil) return 'Not possible - needs ' + bestMoney(m.cash) + ', more than your plan ever holds';
    return '';
  }
  /* the base result record of a candidate (no plan run yet) */
  function bestRec(S, cand, m) {
    const ex = cand.ex;
    return {
      id: ex.id,
      src: cand.src,
      ex,
      name: ex.name,
      cat: ex.cat,
      tierName: ex.tierName || '',
      price: m.price,
      verdict: 'never',
      feasible: false,
      month: Infinity,
      nwEnd: 0,
      nwGain: 0,
      cf: m.cf,
      cash: m.cash,
      dscr: m.pay > 0.5 && isFinite(m.dscr) ? m.dscr : null,
      coc: m.cash > 0 ? ((m.cf * 12) / m.cash) * 100 : null,
      short: '',
      pre: false,
    };
  }
  /* BA6 step 1 (cheap, no planner): the record when the prefilter rejects the candidate, else null. Memoised like a full result. */
  function bestPre(S, cand, base) {
    const memo = bestMemoFor(S),
      ck = bestCandFp(cand),
      hit = memo.get(ck);
    if (hit) return hit.pre ? hit : null;
    base = base || bestBase(S);
    const m = exampleMetrics(S, cand.ex),
      why = bestPrefilter(S, cand.ex, m, base);
    if (!why) return null;
    const r = bestRec(S, cand, m);
    r.verdict = 'no';
    r.short = why;
    r.pre = true;
    memo.set(ck, r);
    return r;
  }
  /* one candidate through the planner: { id, key, ex, src, name, cat, price, verdict: 'ok'|'tight'|'no'|'never'|'late', feasible, month, nwEnd, nwGain, cf, cash, dscr, coc, short, pre } ; pre = true when the prefilter rejected it without running the planner.
     usePre = false runs the planner on everything (the full scan the property test compares with). */
  function bestEvaluate(S, cand, base, usePre) {
    usePre = usePre !== false;
    const memo = bestMemoFor(S),
      ck = (usePre ? '' : 'F|') + bestCandFp(cand),
      hit = memo.get(ck);
    if (hit) return hit;
    base = base || bestBase(S);
    if (usePre) {
      const p = bestPre(S, cand, base);
      if (p) return p;
    }
    const ex = cand.ex,
      h = bestAsset(ex, 'ba-' + ex.id),
      r = bestRec(S, cand, exampleMetrics(S, ex));
    const S2 = bestStateWith(S, h),
      pl = planR(S2),
      month = pl.purchase[h.id];
    r.month = month;
    if (!isFinite(month)) {
      r.short = 'Your plan never has enough cash and borrowing room to buy it';
    } else if (month > pl.planM) {
      r.verdict = 'late';
      r.short = 'It could only be bought after your plan ends';
    } else {
      const A = feasible(S2, pl.raw || pl).assets[h.id];
      r.verdict = A ? (A.verdict === 'yes' ? 'ok' : A.verdict) : 'ok'; /* E.feasible says yes / tight / no */
      r.short = A ? (A.top && A.top.text) || (A.short || '').replace(/^(Not possible|Lender rule|Plan rule|Tight|Late) - /, '') : '';
      r.feasible = r.verdict !== 'no';
      r.nwEnd = pl.horizon.nw;
      r.nwGain = pl.horizon.nw - base.nw;
    }
    memo.set(ck, r);
    return r;
  }
  /* BA6: the scan in slices. s = bestScan(S, opts); s.step(ms) evaluates survivors until ms (wall clock, opts.now or Date.now) are used and returns progress; s.cancel() stops it; s.progress() is { done, total, prefiltered, scanned, finished, cancelled }.
     The cheap prefilter runs on every candidate first (it is cheap); the planner runs only on the survivors. The result of a finished scan is exactly E.bestAvailable(S, opts) (served from the memo). */
  function bestScan(S, opts) {
    opts = opts || {};
    const sc = bestCandidates(S, opts),
      usePre = opts.prefilter !== false,
      base = bestBase(S),
      now = opts.now || Date.now,
      todo = [];
    let pf = 0,
      i = 0,
      cancelled = false;
    sc.list.forEach((c) => {
      if (usePre && bestPre(S, c, base)) pf++;
      else if (!bestMemoFor(S).has((usePre ? '' : 'F|') + bestCandFp(c))) todo.push(c);
    });
    /* BA8: the planner runs the most promising candidates first (a cheap proxy of the chosen sort, from exampleMetrics only), so the best-so-far list the page shows while scanning fills with likely winners early.
       Order only: every candidate is still run, results are memoised per candidate, so the finished scan is exactly E.bestAvailable(S, opts). Stable on the catalog order. */
    const sortId = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      prox = (c) => bestProxy(sortId, exampleMetrics(S, c.ex));
    if (opts.order !== false && todo.length > 1) {
      /* BA10: with 'Let the app pick' the likeliest-to-fit run first (money reachable soon, cash flowing, then the sort's proxy), so the first card the page shows is an affordable one */
      const lead = (c) => {
        if (!opts.autoPick) return 0;
        const m = exampleMetrics(S, c.ex);
        return (m.cash <= base.soon * 1.05 ? 2 : 1) * 2 + (m.cf > 0 ? 1 : 0);
      };
      const kk = new Map(todo.map((c, j) => [c, [lead(c), prox(c), j]]));
      todo.sort((a, b) => kk.get(b)[0] - kk.get(a)[0] || kk.get(b)[1] - kk.get(a)[1] || kk.get(a)[2] - kk.get(b)[2]);
    }
    /* BA9: every survivor has a state: 0 waiting, 1 handed to a worker, 2 done. The in-thread step() runs the waiting ones; a worker pool (bestParallel) takes chunks with next(k) and returns them with accept(j, rec). Same evaluation, same memo, so the finished list is identical either way. */
    const st = new Array(todo.length).fill(0),
      keyOf = (c) => (usePre ? '' : 'F|') + bestCandFp(c);
    let done = 0,
      hand = 0;
    const progress = () => ({ done, total: todo.length, prefiltered: pf, scanned: sc.list.length, checked: sc.list.length - todo.length + done, pool: sc.pool, finished: done >= todo.length && !cancelled, cancelled });
    return {
      step(ms) {
        const t0 = now();
        let ran = 0;
        while (!cancelled && done < todo.length && i < todo.length && (ran === 0 || now() - t0 < (ms == null ? 40 : ms))) {
          const j = i++;
          if (st[j] !== 0) continue;
          bestEvaluate(S, todo[j], base, usePre);
          st[j] = 2;
          done++;
          ran++;
        }
        return progress();
      },
      /* BA9: the next k waiting candidates, marked as handed out: [{ j, cand }] */
      next(k) {
        const out = [];
        while (!cancelled && out.length < k && hand < todo.length) {
          const j = hand++;
          if (st[j] === 0) {
            st[j] = 1;
            out.push({ j, cand: todo[j] });
          }
        }
        return out;
      },
      /* BA9: a worker's record for todo[j] (without ex: the page's own example object is attached) goes into the memo like an in-thread result */
      accept(j, rec) {
        if (st[j] === 2 || !rec) return;
        const r = Object.assign({}, rec, { ex: todo[j].ex });
        bestMemoFor(S).set(keyOf(todo[j]), r);
        st[j] = 2;
        done++;
      },
      /* BA9: take back what was handed out and not returned (a worker died): the in-thread step runs it */
      release() {
        for (let j = 0; j < st.length; j++) if (st[j] === 1) st[j] = 0;
        hand = 0;
        i = 0;
      },
      cancel() {
        cancelled = true;
      },
      progress,
      /* BA8: the ranked list of everything checked so far (same fields as E.bestAvailable, same ranking code, but only over the candidates already evaluated; the memo is read, nothing is run) */
      partial(o) {
        const memo = bestMemoFor(S),
          got = [];
        sc.list.forEach((c) => {
          const r = memo.get((usePre ? '' : 'F|') + bestCandFp(c));
          if (r) got.push(r);
        });
        return bestAssemble(Object.assign({}, opts, o || {}), sc, base, got, S);
      },
    };
  }
  /* ---------- BA9: the worker pool. The scan's planner runs (about 35 ms each) are independent of each other, so they can run in Web Workers. Nothing here changes any number: a worker runs the same E.bestEvaluate on a copy of the state
     and sends the record back; the page puts it into the same memo (scan.accept), so the finished list equals the in-thread one. bestWorkerInit(scope) is the worker's whole program (the page builds the worker from the engine source plus this function's text).
     Protocol: page -> { t:'init', sid, S } -> worker answers { t:'ready', sid }; page -> { t:'run', id, sid, usePre, cands } -> worker answers { t:'res', id, sid, recs } (records without ex) or { t:'err', id, sid, msg }. */
  function bestWorkerInit(scope) {
    const En = scope.Engine;
    let St = null,
      sid = 0;
    scope.onmessage = (e) => {
      const m = e.data || {};
      try {
        if (m.t === 'init') {
          St = m.S;
          sid = m.sid;
          scope.postMessage({ t: 'ready', sid });
        } else if (m.t === 'run') {
          const recs = m.cands.map((c) => {
            const r = Object.assign({}, En.bestEvaluate(St, c, undefined, m.usePre));
            delete r.ex;
            return r;
          });
          scope.postMessage({ t: 'res', id: m.id, sid: m.sid, recs });
        }
      } catch (err) {
        scope.postMessage({ t: 'err', id: m.id, sid: m.sid, msg: String((err && err.message) || err) });
      }
    };
  }
  let BEST_JOB = 0;
  /* a candidate as plain data for postMessage: the purchase examples carry display functions (note, shipped.why, at any depth) that the planner never calls; they are left out (the page keeps its own ex object for the card) */
  const bestStrip = (v) => (Array.isArray(v) ? v.map(bestStrip) : v && typeof v === 'object' ? Object.keys(v).reduce((o, k) => (typeof v[k] === 'function' ? o : ((o[k] = bestStrip(v[k])), o)), {}) : v);
  const bestPlain = (c) => ({ src: c.src, key: c.key, ex: bestStrip(c.ex) });
  /* drives a scan with workers (objects with postMessage, terminate and settable onmessage / onerror, like Web Workers). o: { chunk (default 3), usePre, onTick(), onFail(why) }. Returns { cancel(), failed(), ready() }.
     Any worker error, or a message the page cannot clone, takes the handed-out candidates back (scan.release) and calls onFail once: the caller then finishes the scan in-thread. */
  function bestParallel(sc, workers, S, o) {
    o = o || {};
    const sid = ++BEST_JOB,
      chunk = Math.max(1, Math.round(+o.chunk) || 3),
      inflight = new Map();
    let dead = false,
      nReady = 0;
    const fail = (why) => {
      if (dead) return;
      dead = true;
      sc.release();
      if (o.onFail) o.onFail(String(why || 'worker failed'));
    };
    const feed = (w) => {
      if (dead) return;
      const items = sc.next(chunk);
      if (!items.length) return;
      const id = ++BEST_JOB;
      inflight.set(id, items);
      try {
        w.postMessage({ t: 'run', id, sid, usePre: o.usePre !== false, cands: items.map((x) => bestPlain(x.cand)) });
      } catch (e) {
        fail(e);
      }
    };
    workers.forEach((w) => {
      w.onmessage = (e) => {
        const m = e.data || {};
        if (dead || m.sid !== sid) return;
        if (m.t === 'ready') {
          nReady++;
          feed(w);
        } else if (m.t === 'res') {
          const items = inflight.get(m.id);
          if (!items) return;
          inflight.delete(m.id);
          items.forEach((it, k) => sc.accept(it.j, m.recs[k]));
          if (o.onTick) o.onTick();
          feed(w);
        } else if (m.t === 'err') fail(m.msg);
      };
      w.onerror = (e) => fail((e && e.message) || 'worker error');
      try {
        w.postMessage({ t: 'init', sid, S });
      } catch (e) {
        fail(e);
      }
    });
    return {
      cancel() {
        dead = true;
        sc.cancel();
      },
      abort: fail /* the page gives up on the pool (no worker answered in time): the in-thread step finishes the scan */,
      failed: () => dead,
      ready: () => nReady,
    };
  }
  const BEST_KEY = {
    networth: (r) => r.nwEnd,
    cashflow: (r) => r.cf,
    coc: (r) => (r.coc == null ? -Infinity : r.coc),
    dscr: (r) => (r.dscr == null ? Infinity : r.dscr) /* no loan = nothing to cover = best */,
    cash: (r) => -r.cash,
    soonest: (r) => (isFinite(r.month) ? -r.month : -Infinity) /* BA12: earlier month = better */,
  };
  /* the one plain-language line for a ranked result */
  function bestWhy(r, sort) {
    if (!r.feasible) return r.short.replace(/\.$/, '') + ' (price ' + bestMoney(r.price) + ', ' + bestMoney(r.cash) + ' cash needed).';
    const nw = (r.nwGain >= 0 ? 'Adds ' : 'Costs ') + bestMoney(Math.abs(r.nwGain)) + ' of net worth by plan end',
      cf = 'cash flow ' + bestMoney(r.cf) + '/mo',
      cash = bestMoney(r.cash) + ' cash needed',
      when = 'bought ' + bestWhenText(r.month);
    const line =
      sort === 'cashflow'
        ? 'Highest cash flow: ' + bestMoney(r.cf) + '/mo; ' + cash + '; ' + when
        : sort === 'coc'
          ? 'Best return on your cash: ' + (r.coc == null ? 'n/a' : Math.round(r.coc * 10) / 10 + '% a year') + ' (' + cf + ' on ' + cash + '); ' + when
          : sort === 'dscr'
            ? 'Safest to pay: ' + (r.dscr == null ? 'no loan to pay' : 'DSCR ' + r.dscr.toFixed(2)) + '; ' + cf + '; ' + when
            : sort === 'cash'
              ? 'Least cash to start: ' + cash + '; ' + cf + '; ' + when
              : sort === 'soonest'
                ? 'Bought soonest: ' + bestWhenText(r.month) + '; ' + cf + '; ' + cash
              : nw + ' (' + cf + '); ' + cash + '; ' + when;
    return line + (r.verdict === 'tight' && r.short ? '. Tight: ' + r.short : '') + '.';
  }
  function bestRank(results, opts) {
    opts = opts || {};
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      key = BEST_KEY[sort];
    const cff = !!opts.cfFirst && sort !== 'soonest'; /* BA12: 'Soonest bought' ranks the buyable ones by buy month only (ties: net worth, then id), so the money-making step is skipped for it. */
    const cfx = !!opts.cfFirst; /* BA10: money-making examples lead among the ones the plan can buy; the ones it cannot buy yet go below, the cheapest to start first (closest to affordable) */
    const sm = (r) => (isFinite(r.month) ? r.month : Infinity),
      soonX = sort === 'soonest'; /* BA12b (E-BA12B-3): under Soonest bought the ones the plan cannot buy go by buy month too (never last) */
    const sorted = results.slice().sort((a, b) => {
      const ka = key(a),
        kb = key(b);
      return (
        (b.feasible ? 1 : 0) - (a.feasible ? 1 : 0) ||
        (cff && a.feasible && b.feasible ? (b.cf > 0 ? 1 : 0) - (a.cf > 0 ? 1 : 0) : 0) ||
        (soonX && !a.feasible && !b.feasible && sm(a) !== sm(b) ? (sm(a) < sm(b) ? -1 : 1) : 0) ||
        (cfx && !a.feasible && !b.feasible && a.cash !== b.cash ? a.cash - b.cash : 0) ||
        (a.feasible && ka !== kb ? (kb > ka ? 1 : -1) : 0) ||
        b.nwEnd - a.nwEnd ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
    });
    return sorted.map((r, i) => Object.assign({}, r, { rank: i + 1, why: bestWhy(r, sort) }));
  }
  /* BA7: the filter choices that exist in the catalog: regions (from entries that carry one) and loans, each with a count over the whole pool (unfiltered, so the choices stay stable) */
  /* BA5: opts { types, minPrice, maxPrice } = the Type and Price the user has chosen: the Region and Loan choices are then only the ones valid for that type and price band (a loan is a real option only for some types and bands: BEST_GEN_GRID),
     with counts over the matching examples, and only those with at least BEST_MIN_SHOW (10) matches are offered, so every choice the page lists shows 10 or more examples. No opts = the whole pool (the older call). */
  const BEST_MIN_SHOW = 10;
  function bestFacets(o) {
    o = o || {};
    const types = Array.isArray(o.types) && o.types.length ? o.types : null,
      lo = +o.minPrice > 0 ? +o.minPrice : 0,
      hi = +o.maxPrice > 0 ? +o.maxPrice : Infinity,
      narrow = !!(types || lo || hi < Infinity),
      rg = {},
      ln = {};
    bestPool().forEach((c) => {
      const ex = c.ex;
      if (types && types.indexOf(ex.cat) < 0) return;
      if (ex.f.price < lo || ex.f.price > hi) return;
      if (ex.region) rg[ex.region] = (rg[ex.region] || 0) + 1;
      if (ex.loanId) ln[ex.loanId] = (ln[ex.loanId] || 0) + 1;
    });
    const keep = (n) => !narrow || n >= BEST_MIN_SHOW;
    return {
      regions: Object.keys(rg).filter((id) => keep(rg[id])).sort().map((id) => ({ id, n: rg[id] })),
      loans: Object.keys(ln).filter((id) => keep(ln[id])).sort().map((id) => ({ id, n: ln[id], name: (loanById(id) || {}).name || id })),
    };
  }
  /* BA10: the page's floor on a shown list (Austin: at least 5 homes cash flowing, at least 3 assets over $400 a month). Among the ones the plan can buy, the first f.homesPos single-family homes with cash flow above $0 and the first f.over assets
     above f.overAt ($400 a month) in rank order are kept in the list when they exist and fit the plan; the rest of the list is the top of the ranking. The list stays in rank order. No example is changed, nothing is invented: a floor that cannot be met
     (not enough such examples can be bought) is simply not met, and the page says so. */
  function bestFloors(ranked, limit, f) {
    const need = { homesPos: Math.max(0, +f.homesPos || 0), over: Math.max(0, +f.over || 0), overAt: f.overAt == null ? 400 : +f.overAt },
      must = new Set();
    const pick = (pred, n) => {
      let c = 0;
      for (let i = 0; i < ranked.length && c < n; i++) if (ranked[i].feasible && pred(ranked[i])) (must.add(ranked[i]), c++);
    };
    pick((r) => r.cat === 'house' && r.cf > 0, need.homesPos);
    pick((r) => r.cf > need.overAt, need.over);
    const out = new Set(must);
    for (let i = 0; i < ranked.length && out.size < limit; i++) out.add(ranked[i]);
    return ranked.filter((r) => out.has(r)).slice(0, limit).map((r, i) => Object.assign({}, r, { rank: i + 1 }));
  }
  function bestAvailable(S, opts) {
    opts = opts || {};
    const sc = bestCandidates(S, opts),
      base = bestBase(S);
    return bestAssemble(
      opts,
      sc,
      base,
      sc.list.map((c) => bestEvaluate(S, c, base, opts.prefilter !== false)),
      S,
    );
  }
  /* BA10: 'Let the app pick'. E.bestAutoPick(S, pinned, sort, o): pinned = the filters the user set ({ types, minPrice, maxPrice, region(s), loanId(s) }); every filter left out is unpinned and the app chooses it.
     The search covers the unpinned filter space over the whole pool (all regions, types, loans and prices that match the pinned ones): the cheap proxy (see bestAutoSelect: affordable first, cash flowing first, then the chosen sort, spread over types, regions and loans) chooses
     which BEST_MAX_SCAN candidates go through the real planner scan (the same E.bestScan / workers machinery the page uses), and the answer is ranked best-first across them: what the plan can buy first, the ones that make money first, then the sort.
     Pinned filters are strictly respected (they are ordinary filters of the scan). Returns the bestAvailable answer plus { pinned, auto, words, picked: { types, regions, loans } } (counts over the shown list). Pure, deterministic. */
  const BEST_DIM_NAME = { types: 'type', price: 'price range', region: 'region', loan: 'loan type' };
  function bestAutoOpts(pinned, sort, o) {
    return Object.assign({}, pinned || {}, o || {}, { sort: sort || (pinned && pinned.sort) || 'networth', autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } });
  }
  function bestPinnedDims(pinned) {
    pinned = pinned || {};
    const want = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean),
      d = [];
    if (want(pinned.types).length) d.push('types');
    if (+pinned.minPrice > 0 || +pinned.maxPrice > 0) d.push('price');
    if (want(pinned.regions || pinned.region).length) d.push('region');
    if (want(pinned.loanIds || pinned.loanId).length) d.push('loan');
    return d;
  }
  const bestJoin = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  function bestPickedWords(pinned) {
    const pd = bestPinnedDims(pinned),
      auto = ['region', 'types', 'loan', 'price'].filter((k) => pd.indexOf(k) < 0),
      plural = { region: 'regions', types: 'types', loan: 'loan types', price: 'price ranges' };
    if (!auto.length) return 'You chose every filter, so these are the best examples that match them.';
    return (
      (pd.length ? 'You chose the ' + bestJoin(pd.map((k) => BEST_DIM_NAME[k])) + '. ' : '') +
      'The app looked at all ' + bestJoin(auto.map((k) => plural[k])) + ' and picked these' + (pd.length ? ' for you.' : '.')
    );
  }
  function bestPickedOf(list) {
    const tally = (f) => {
      const m = {};
      list.forEach((r) => {
        const k = f(r);
        if (k) m[k] = (m[k] || 0) + 1;
      });
      return Object.keys(m).sort((a, b) => m[b] - m[a] || (a < b ? -1 : 1)).map((id) => ({ id, n: m[id] }));
    };
    return { types: tally((r) => r.cat), regions: tally((r) => r.ex.region), loans: tally((r) => r.ex.loanId) };
  }
  function bestAutoPick(S, pinned, sort, o) {
    const opts = bestAutoOpts(pinned, sort, o),
      R = bestAvailable(S, opts),
      pd = bestPinnedDims(pinned);
    return Object.assign(R, { pinned: pd, auto: ['types', 'price', 'region', 'loan'].filter((k) => pd.indexOf(k) < 0), words: bestPickedWords(pinned), picked: bestPickedOf(R.list) });
  }
  /* the ranked answer over the evaluated results in 'all' (the whole scan list for bestAvailable, the part done so far for a scan's partial()) */
  /* BA12: the buy month of a candidate the prefilter ruled out (it skipped the planner): the same planner run bestEvaluate makes (candidate appended as the LAST planned asset), memoised. Run only for the cards on screen. */
  function bestMonthOf(S, r) {
    if (!r.pre) return r.month;
    const memo = bestMemoFor(S),
      ck = 'M|' + bestCandFp({ ex: r.ex });
    if (memo.has(ck)) return memo.get(ck);
    const h = bestAsset(r.ex, 'ba-' + r.ex.id),
      m = planR(bestStateWith(S, h)).purchase[h.id];
    const v = isFinite(m) ? m : Infinity;
    memo.set(ck, v);
    return v;
  }
  /* BA12: the buy-time words of a card: 'now · Dec 2026', 'in 7 mo · Jul 2027', 'in 7.3 yr · Mar 2034', or 'Your plan cannot buy this within 50 years'. dtm(m) = the app's month-year of month m (window.RepDate.dtm); without it the words stop at the time.
     BA12b (E-BA12B-5): the one buy-time formatter (the 'why' line uses it too). */
  function bestWhenText(month, years, dtm) {
    if (month == null || !isFinite(month)) return 'Your plan cannot buy this within ' + (Math.round(+years) || 50) + ' years';
    const m = Math.max(0, Math.round(month)),
      t = m <= 0 ? 'now' : m < 12 ? 'in ' + m + ' mo' : 'in ' + Math.round((m / 12) * 10) / 10 + ' yr';
    return typeof dtm === 'function' ? t + ' · ' + dtm(m) : t;
  }
  /* BA12b (E-BA12B-2): the buy-time line of a card as { label, text }. 'Bought' only for a card the plan can buy; a card it cannot buy says what happens in words, so 'Not yet' never sits next to 'Bought: in 2 yr':
     a rule blocks it ('Your plan has the money in 2 yr · Dec 2028, but a lender rule blocks it.'), after the plan ends, or never ('Your plan cannot buy this within 50 years'). */
  function bestWhenLine(r, years, dtm) {
    const t = bestWhenText(r.month, years, dtm);
    if (r.feasible) return { label: 'Bought', text: t };
    if (r.month == null || !isFinite(r.month)) return { label: 'When', text: t };
    if (r.verdict === 'late') return { label: 'When', text: 'Your plan could buy it ' + t + ', after your plan ends.' };
    const why = /^Lender rule/.test(r.short || '') ? 'a lender rule blocks it' : /^Plan rule/.test(r.short || '') ? 'one of your plan rules blocks it' : 'the reason below blocks it';
    return { label: 'When', text: 'Your plan has the money ' + t + ', but ' + why + '.' };
  }
  /* BA12b: a ruled-out card's buy month if it is already known (memo), else undefined; never runs the planner */
  function bestMonthPeek(S, r) {
    if (!r.pre) return r.month;
    return bestMemoFor(S).get('M|' + bestCandFp({ ex: r.ex }));
  }
  /* BA12 (E-BA12-1): the 'They cover ...' parts of the summary, each list de-duplicated by the words shown (three loans are all named 'Cash purchase': cashh, mfCash, cashb). typeName / loanName turn ids into words. */
  function bestCoverParts(list, typeName, loanName) {
    const pk = bestPickedOf(list || []),
      uniq = (a) => a.filter((x, i) => x && a.indexOf(x) === i),
      tn = typeName || ((x) => x),
      ln = loanName || ((x) => x),
      types = uniq(pk.types.map((t) => tn(t.id))),
      loans = uniq(pk.loans.map((l) => ln(l.id))).slice(0, 3),
      nr = uniq(pk.regions.map((r) => r.id)).length;
    return [nr ? nr + (nr === 1 ? ' region' : ' regions') : '', types.join(', '), loans.join(', ')].filter(Boolean);
  }
  function bestAssemble(opts, sc, base, all, S) {
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth';
    const ok = all.filter((r) => r.feasible),
      bad = all.filter((r) => !r.feasible);
    /* BA12b: the buy month of a prefilter-ruled-out card needs a planner run. opts.lazyMonths (the page): never run it here; a month not known yet is left as Infinity with monthPending = true, the page works the
       missing ones out in small steps (E.bestMonthOf) and assembles again. Otherwise the months of the cards shown are worked out here, and under Soonest bought with includeInfeasible all of the left-out ones (their order needs them). */
    const lazy = !!opts.lazyMonths,
      monthOf = (r, eager) => (!S || !r.pre ? r.month : eager && !lazy ? bestMonthOf(S, r) : bestMonthPeek(S, r)),
      withMonth = (r, eager) => {
        if (!S || !r.pre) return r;
        const m = monthOf(r, eager);
        return Object.assign({}, r, m === undefined ? { month: Infinity, monthPending: true } : { month: m, monthPending: false });
      },
      bad2 = bad.map((r) => withMonth(r, sort === 'soonest' && !!opts.includeInfeasible));
    const ranked = bestRank(opts.includeInfeasible ? ok.concat(bad2) : ok, Object.assign({}, opts, { sort })),
      limit = Math.max(1, Math.round(+opts.limit) || 10);
    let none = '';
    if (!sc.list.length) none = 'No example matches these filters. Clear a filter, try another type, or a wider price range.';
    else if (!ok.length && bad.length) {
      /* BA10: the reasons are grouped without their dollar figures, so the header never quotes one example's number as if it were every example's ('-$113/mo' above cards that say -$85) */
      const grp = (t) =>
          /^Plan rule - loses/.test(t)
            ? 'a home must never lose money each month after the loan, tax, insurance and upkeep'
            : /^Not possible - (short \$|funded only|cash runs out)|never has enough/.test(t)
              ? 'your plan does not have the cash in time'
              : t.charAt(0).toLowerCase() + t.slice(1),
        why = {};
      bad.forEach((r) => (why[grp(r.short)] = (why[grp(r.short)] || 0) + 1));
      const top = Object.keys(why).sort((a, b) => why[b] - why[a] || (a < b ? -1 : 1))[0];
      none = 'None of the ' + bad.length + ' examples can be bought next with your plan as it is. Most common reason: ' + top + '. More savings, more income or a later plan end can change that.';
    }
    const shown = opts.floors ? bestFloors(ranked, limit, opts.floors) : ranked.slice(0, limit);
    if (S)
      shown.forEach((r) => {
        if (!r.pre) return;
        const m = monthOf(r, true); /* BA12: every card shows when the plan can buy it, including the ones the prefilter ruled out */
        if (m === undefined) Object.assign(r, { month: Infinity, monthPending: true });
        else Object.assign(r, { month: m, monthPending: false });
      });
    /* BA12b (E-BA12B-1): every example the plan cannot buy next, ranked like the list (the page lists them 10 at a time); months the memo does not have yet are pending */
    const leftOut = bestRank(bad2, Object.assign({}, opts, { sort })).map((r) => (r.pre && r.monthPending ? withMonth(r, false) : r));
    return {
      sort,
      list: shown,
      total: ranked.length,
      feasibleCount: ok.length,
      rejected: bad.map((r) => ({ id: r.id, name: r.name, verdict: r.verdict, short: r.short })),
      leftOut,
      scanned: sc.list.length,
      pool: sc.pool,
      capped: sc.capped,
      base,
      none,
    };
  }
  /* ---------- BA13 + BA11: THE FINANCES BEHIND A BEST AVAILABLE CARD. E.bestFinances(S, r) -> { kind, month, groups[{ id, title, lines[{ id, label, v, f, text }] }], nums, timeline }.
     Austin (BA13): "Every best available example should instead show the finances behind each asset. For a home it would show the total cash needed, value add, rent, etc". BA11: the card's buy timeline (loan terms, the refinance:
     when, cash back, 2% closing costs; what buying 3 months earlier or later does; a small timeline in months from today).
     No new money math: the candidate is appended as the LAST planned asset exactly as Add to plan does (bestAsset + bestStateWith, the fixed id 'ba-<example id>'), the plan runs once (planR, today's dollars), and every figure is read
     from what the asset page and Can I buy this? read: pl.V[id] (income after costs, loan payment, mortgage insurance, cash flow, value added), needFor (cash to close), pl.trust[id] (cash needed / short), pl.loanEnd, pl.purchase,
     E.cashOutRefi (the Timeline's refinance what-if, default 6 months after buying, 75% of the value capped by Settings, closing costs REFI_COST = 2% of the new loan). Timing: the same plan re-run with the candidate's date pinned
     (buyIn = month -/+ 3, buyFix = true: a user-pinned date is the real buy date). f = how the page writes v: '$' money, '$mo' money a month (signed), '%' percent, 'mo' months, 'n' a count, 't' words in text only.
     Pure (no DOM, storage, clock or random), never changes S, memoised per state like the scan. */
  const BEST_FIN_SHIFT = 3; /* BA11: the timing what-if moves the buy date this many months earlier and later */
  function bestFinances(S, r) {
    const ex = r && r.ex ? r.ex : r;
    if (!ex || !ex.f) return null;
    const memo = bestMemoFor(S),
      ck = 'FIN|' + bestCandFp({ ex });
    if (memo.has(ck)) return memo.get(ck);
    const id = 'ba-' + ex.id,
      h = bestAsset(ex, id),
      S2 = bestStateWith(S, h),
      pl = planR(S2),
      v = pl.V[id],
      tr = pl.trust[id] || {},
      month = pl.purchase[id],
      type = h.type || 'house',
      multi = isMulti(h),
      kind = type === 'business' ? 'business' : type === 'commercial' ? 'commercial' : multi ? 'multi' : 'home',
      lo = loanById(h.loanId),
      L = loan(h),
      hasLoan = L > 0.5,
      down = downAmt(h),
      closing = (h.price * clPct(S2, h)) / 100,
      capex = Math.max(0, +h.capex || 0),
      cash = needFor(S2, h) /* the card's and the asset page's Cash needed: down + closing + repairs paid in cash */,
      later = vaLater(h) /* VA1 (int8): a planned asset's cash repairs are paid after the buy, in equal amounts, so they are not in the cash to close */,
      close = needClose(S2, h) /* VA1: Can I buy this? 'Cash to close' and pl.trust[id].need: down + closing only when the repairs come later */,
      pmiIn = isFinite(+h.pmi) && +h.pmi > 0 ? +h.pmi : 0 /* BA11: an h.pmi on the asset (none of the catalog has one today) is read when the loan itself has no mortgage insurance */,
      mi = v.mip > 0 ? v.mip : pmiIn,
      gross = type === 'business' ? h.rent : rentIn(h) + v.reimb,
      lift = +h.liftIncome || 0,
      ds = hasLoan ? dscrOf(S2, h) : null,
      s8 = /section 8/i.test((ex.name || '') + ' ' + (ex.tierName || '') + ' ' + (ex.type || '')),
      rent8 = isFinite(+ex.s8rent) && +ex.s8rent > 0 ? +ex.s8rent : isFinite(+(ex.f || {}).s8rent) && +ex.f.s8rent > 0 ? +ex.f.s8rent : 0;
    const ln = (gid, lid, label, val, f, text) => ({ id: lid, label, v: val, f, text, g: gid });
    const buy = [ln('buy', 'price', 'Price', h.price, '$', type === 'business' ? 'What you pay the seller for the business.' : 'What you pay the seller.')];
    if (hasLoan) buy.push(ln('buy', 'down', 'Down payment (' + +(+h.dp).toFixed(2) + '% of the price)', down, '$', 'Your own cash toward the price. The loan pays the rest.'));
    else buy.push(ln('buy', 'down', 'Paid in cash', down, '$', 'No loan: you pay the whole price yourself.'));
    buy.push(ln('buy', 'closing', 'Closing costs (' + +(+clPct(S2, h)).toFixed(2) + '% of the price)', closing, '$', 'Lender, title and other fees paid on the day you buy.'));
    if (later) buy.push(ln('buy', 'close', 'Cash to close', close, '$', 'Down payment and closing costs: the cash you need on the day you buy. The same figure as Cash to close on Can I buy this?'));
    if (capex > 0.5) {
      const nA = later ? vaSplit(h).n : 0;
      buy.push(h.finCapex ? ln('buy', 'repairs', 'Repairs paid by the loan', capex, '$', 'The repair work is part of the loan, so it is not in the cash below.') : later ? ln('buy', 'repairs', 'Repairs paid in cash', capex, '$', 'Paid after you buy, ' + (nA > 1 ? 'in ' + nA + ' equal amounts' : 'in one amount') + ": the trust's cash first, then any room left on the credit line, then your savings. Not part of the cash to close." /* E-INT8-7: the order payVA pays in */) : ln('buy', 'repairs', 'Repairs paid in cash', capex, '$', 'Work done after you buy, paid from your own cash.'));
    }
    buy.push(ln('buy', 'cash', 'Total cash needed', cash, '$', later ? 'Cash to close plus the repairs paid after you buy. The same figure as Cash needed on the card and the asset page.' : 'Down payment, closing costs and cash repairs together. The same figure as Cash to close on Can I buy this?'));
    const val = [];
    if (+h.arv > 0) {
      val.push(ln('value', 'arv', type === 'business' ? 'Value after the changes' : 'Value after repairs', +h.arv, '$', 'What it should be worth once the planned work is done.'));
      val.push(ln('value', 'valueAdd', 'Value added', v.valueGain, '$', 'Value after repairs, less the price and the repairs. Equity you create, not cash in hand.'));
    } else val.push(ln('value', 'valueAdd', 'Value added', 0, '$', 'No repair or upgrade plan in this example, so the value starts at the price.'));
    if (lift > 0) val.push(ln('value', 'lift', 'Income after the upgrade (+' + +lift.toFixed(2) + '%)', h.rent * (1 + lift / 100), '$mo', 'What the asset should bring in each month once the upgrade is done.'));
    const mon = [];
    if (kind === 'business') {
      mon.push(ln('month', 'revenue', 'Revenue', revOf(h), '$mo', 'All the money the business takes in each month.'));
      mon.push(ln('month', 'margin', 'Profit margin', marginOf(h), '%', 'The share of revenue left after the business pays its own costs.'));
      mon.push(ln('month', 'rent', 'Owner profit', h.rent, '$mo', 'Revenue times the margin: what the business pays you before the loan.'));
    } else {
      if (kind === 'multi') mon.push(ln('month', 'units', 'Units', unitsOf(h), 'n', 'Homes or apartments that pay rent.'));
      mon.push(ln('month', 'rent', kind === 'multi' ? 'Total rent, all units' : kind === 'commercial' ? 'Rent, all tenants' : 'Rent', h.rent, '$mo', kind === 'multi' ? 'About ' + bestMoney(h.rent / unitsOf(h)) + ' a unit each month.' : 'What the tenant pays each month.'));
      if (rent8 > 0) mon.push(ln('month', 's8', 'Section 8 rent', rent8, '$mo', 'The rent a housing voucher would pay.'));
      else if (s8) mon.push(ln('month', 's8', 'Section 8', null, 't', 'The rent above is a Section 8 voucher rent. It sits under the government cap for the area.'));
      if (v.reimb > 0.5) mon.push(ln('month', 'reimb', 'Tenants repay costs (' + +(+h.nnn || 0).toFixed(0) + '% NNN)', v.reimb, '$mo', 'Tenants pay back this share of tax, insurance and upkeep, on top of rent.'));
      mon.push(ln('month', 'costs', 'Running costs', -(gross - v.noi), '$mo', 'Empty months, tax, insurance, ' + (kind === 'commercial' ? 'CAM' : 'HOA') + ', repairs and management.'));
    }
    mon.push(ln('month', 'noi', type === 'business' ? 'Income before the loan' : 'Income after running costs', v.noi, '$mo', 'What is left before the loan payment.'));
    mon.push(ln('month', 'pay', 'Loan payment', -(v.P + v.mip), '$mo', hasLoan ? (h.io ? 'Interest only' : 'Principal and interest') + (v.mip > 0 ? ', plus mortgage insurance.' : '.') : 'No loan, so no payment.'));
    if (mi > 0.005) mon.push(ln('month', 'mi', v.mip > 0 ? 'Mortgage insurance (in the payment)' : 'Mortgage insurance (PMI) on the asset', -mi, '$mo', v.mip > 0 ? 'Part of the loan payment above, charged by the lender.' : 'Typed on the asset; the plan payment above does not include it.'));
    mon.push(ln('month', 'cf', 'Cash flow', v.cf, '$mo', 'What you keep each month after running costs and the loan. The same as Cash flow on the card and the asset page.'));
    const lt = [];
    if (hasLoan) {
      lt.push(ln('loan', 'loanName', 'Loan', null, 't', lo ? lo.name : 'Custom loan'));
      lt.push(ln('loan', 'loanAmt', 'Loan amount', L, '$', 'What you borrow' + ((h.mipUp || 0) > 0 ? ', with the upfront insurance added in.' : h.finCapex && capex > 0 ? ', with the repairs included.' : '.')));
      lt.push(ln('loan', 'rate', 'Interest rate', +h.rate, '%', 'Yearly rate on the loan.'));
      lt.push(ln('loan', 'term', 'Term', Math.round(h.term), 'mo', h.io ? 'Interest only: the balance is not paid down.' : 'Months to pay it off with the regular payment.'));
      if (ds && ds.value !== null) lt.push(ln('loan', 'dscr', 'DSCR', ds.value, 'x', ds.tested ? 'Income divided by the payment. This lender wants ' + ds.min + ' or more.' : 'Income divided by the payment. This loan is approved on your income, not on this ratio.'));
    } else lt.push(ln('loan', 'loanName', 'Loan', null, 't', 'No loan: bought with cash.'));
    /* BA11: the timeline. Every month is months from today (month 0 = today); the page writes it with the app's calendar. */
    const planEnd = pl.planM,
      paid = pl.loanEnd ? pl.loanEnd[id] : Infinity,
      due = v.refi && isFinite(month) ? month + v.refi.month : null;
    let refi = null;
    if (isFinite(month)) {
      const c = cashOutRefi(S2, id, { _pl: pl, light: true });
      refi = { ok: !!c.ok, month: c.month, value: c.value, newLoan: c.newLoan, ltv: c.ltv, costs: c.costs, costPct: c.costPct, payoff: c.payoff, proceeds: c.proceeds, cfBefore: c.cfBefore, cfAfter: c.cfAfter, newPay: c.newPay, reason: c.reason || '' };
    }
    const firstCf = (P, m) => {
      if (!isFinite(m)) return null;
      const a = P.assetsAt(Math.max(0, Math.round(m))).find((x) => x.id === id);
      return a ? a.cf : null;
    };
    const sens = [];
    if (isFinite(month)) {
      const m0 = Math.max(0, Math.round(month));
      [-BEST_FIN_SHIFT, 0, BEST_FIN_SHIFT].forEach((d) => {
        if (!d) return void sens.push({ d: 0, want: m0, month: m0, short: Math.max(0, +tr.short || 0), need: tr.need, cf: firstCf(pl, m0), nwEnd: pl.horizon.nw, nwDelta: 0 });
        const want = m0 + d;
        if (want < 0) return void sens.push({ d, want, before: true });
        const h3 = Object.assign({}, h, { buyIn: want, buyFix: true }),
          P3 = planR(bestStateWith(S, h3)),
          m3 = P3.purchase[id],
          t3 = P3.trust[id] || {};
        sens.push({ d, want, month: isFinite(m3) ? m3 : null, short: Math.max(0, +t3.short || 0), need: t3.need, cf: firstCf(P3, m3), nwEnd: P3.horizon.nw, nwDelta: P3.horizon.nw - pl.horizon.nw });
      });
    }
    const vaR = later && pl.va ? pl.va[id] : null,
      vaWarn = vaR && isFinite(month) ? timeLines(S2, pl, id).warn || '' : '' /* E-INT8-7: the asset page's warning when the credit line pays part of the work */;
    const events = [{ k: 'today', m: 0, label: 'Today' }];
    if (isFinite(month)) events.push({ k: 'buy', m: Math.max(0, Math.round(month)), label: 'Bought' });
    if (vaR && isFinite(vaR.first)) events.push({ k: 'reno', m: vaR.first, label: 'Renovations start' });
    if (refi && refi.ok) events.push({ k: 'refi', m: refi.month, label: 'Refinance (what-if)' });
    if (due !== null) events.push({ k: 'due', m: due, label: 'Loan comes due, refinanced' });
    if (isFinite(month) && hasLoan && isFinite(paid) && paid > 0) events.push({ k: 'paid', m: paid, label: 'Loan paid off' });
    events.push({ k: 'end', m: planEnd, label: 'Plan end' });
    events.sort((a, b) => a.m - b.m);
    const span = Math.max(12, ...events.map((e) => e.m));
    const out = {
      id,
      kind,
      vaWarn,
      month: isFinite(month) ? month : Infinity,
      groups: [
        { id: 'buy', title: 'To buy it', lines: buy },
        { id: 'value', title: 'Value add', lines: val },
        { id: 'month', title: 'Every month', lines: mon },
        { id: 'loan', title: 'Loan terms', lines: lt },
      ],
      nums: { price: h.price, down, closing, capex, cash, close, later, arv: +h.arv || 0, valueAdd: v.valueGain, rent: h.rent, noi: v.noi, pay: v.P + v.mip, mi, cf: v.cf, loan: L, rate: +h.rate, term: h.term, io: !!h.io, dscr: ds ? ds.value : null, need: tr.need },
      timeline: { month: isFinite(month) ? month : null, planEnd, paid: isFinite(paid) ? paid : null, due, refi, sens, shift: BEST_FIN_SHIFT, events, span, mi, miFrom: v.mip > 0 ? 'loan' : pmiIn > 0 ? 'pmi' : '' },
    };
    memo.set(ck, out);
    return out;
  }
  /* ---------- D4-21: A PERCENT TYPED IN A DOLLAR BOX. E.pctToDollars(path, text, ctx) -> { ok, v, live, note } | { ok:false, reason, live, end }
     Pure (no DOM, no storage). Austin's decision: "Yes accept it". The percent is turned into dollars with that field's NATURAL BASE, at the moment of typing:
     a SNAPSHOT, never a live link (the dollars are stored; nothing remembers the percent). ctx = { price, rent, units, wage } = what the form holds right now.
     PCT_RULES is the data-driven map: field path -> base. A path with no rule has no meaningful base (default: nothing to take a percent of, so it is explained, not guessed).
       price   the purchase price: down payment, closing, rehab / improvement budget, new appraised value, comp value, other liens, a vehicle's down payment
       price/yr  a yearly rate of the price, shown as dollars a MONTH (property tax, insurance: 1.2% of the price a year = price x 1.2% / 12)  [CONVENTION: tax and insurance are quoted a year]
       rent    the asset's rent (revenue for a business) a month: other owner-paid costs
       priceUnit  the price of ONE unit, a year: the multifamily replacement reserve per unit per year  [CONVENTION]
       wage    the hourly wage on the same form: tips per hour */
  const PCT_BASES = {
    price: { word: 'the price', get: (c) => +c.price },
    rent: { word: 'the rent', get: (c) => +c.rent },
    priceUnit: { word: 'the price per unit', get: (c) => (+c.price || 0) / Math.max(1, +c.units || 1) },
    wage: { word: 'the hourly wage', get: (c) => +c.wage },
  };
  const PCT_RULES = [
    [/^h\.[^.]+\.(down|capex|arv|comp|liens)$/, 'price', 1, ''],
    [/^h\.[^.]+\.(tax|ins)$/, 'price', 12, 'a year'],
    [/^h\.[^.]+\.mfOther$/, 'rent', 1, ''],
    [/^h\.[^.]+\.mfRes$/, 'priceUnit', 1, 'a year'],
    [/^a\.add\.(closing|rehab)$/, 'price', 1, ''],
    [/^a\.add\.mgr$/, 'rent', 1, ''],
    [/^x\.(capex|arv)$/, 'price', 1, ''],
    [/^x\.(tax|ins)$/, 'price', 12, 'a year'],
    [/^v\.[^.]+\.down$/, 'price', 1, ''],
    [/^j\.[^.]+\.tips$/, 'wage', 1, ''],
  ];
  const pctRule = (p) => {
    for (const r of PCT_RULES) if (r[0].test(p || '')) return { base: r[1], div: r[2], per: r[3] };
    return null;
  };
  const pctUsd = (x) => '$' + (Math.round(x * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const pctToDollars = (p, text, ctx) => {
    const m = /^\s*\$?\s*(\d[\d,]*\.?\d*|\.\d+)\s*%\s*$/.exec(String(text == null ? '' : text)),
      rule = pctRule(p);
    if (!rule)
      return { ok: false, reason: 'nobase', live: 'There is nothing to take a percent of here, type dollars', end: 'Nothing to take a percent of here, kept' };
    if (!m)
      return { ok: false, reason: 'form', live: 'Type one percent, like 20%', end: 'Type one percent like 20%, kept' };
    const B = PCT_BASES[rule.base],
      b = B.get(ctx || {}),
      pct = parseFloat(m[1].replace(/,/g, ''));
    if (!isFinite(pct)) return { ok: false, reason: 'form', live: 'Type one percent, like 20%', end: 'Type one percent like 20%, kept' };
    if (!(b > 0))
      return { ok: false, reason: 'nobase', live: 'Set ' + B.word + ' first, then a percent can use it', end: 'Set ' + B.word + ' first, kept' };
    const v = Math.round(((b * pct) / 100 / rule.div) * 100) / 100,
      ps = pct.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '%',
      per = rule.div === 12 ? ' a month' : '';
    return {
      ok: true,
      v,
      pct,
      base: b,
      live: ps + ' of ' + B.word + (rule.per ? ' ' + rule.per : '') + ' = ' + pctUsd(v) + per,
      note:
        'Converted from ' + ps + ' of ' + B.word + (rule.per ? ' ' + rule.per : '') + ' (' + pctUsd(b) + "), fixed at today's " + B.word.replace(/^the /, '') + '; it does not follow later ' + B.word.replace(/^the /, '') + ' changes.',
    };
  };
  /* ---------- AFF1a: WHAT PRICE CAN I REACH? E.priceRange(S, { type, multi, units, pack, loanId, saved, monthly, months }) ----------
     Pure (no DOM, no storage). Cash at the buy month C = saved + monthly x months (no interest, no planned purchases). A trial asset is built with newAsset (so the down payment, closing %, MIP, a financed 203(k) rehab and the loan
     defaults all come from the engine) at price P with rent / tax / insurance as a share of the price (the median of YOUR planned assets of that type, else of the catalog examples). high = the lender's maximum (largest P where
     cash, DTI (loans qualified on your income), DSCR (loans qualified on the property) and the loan size limit all hold); low = the comfortable price (cash also pays 3 months of the new payment, DTI under FEAS.dtiCaution x the limit,
     investor loans carry positive cash flow). Only existing limits are used (g.dti, g.rentCount, FEAS, minDscrOf, the catalog); no new literal for a rate, a down payment or a DSCR. */
  const PR_INCOME_LOANS = ['conv30', 'conv15', 'mfConvInv', 'mfConvOO'];
  const prMedian = (a) => {
    const s = a.filter((x) => isFinite(x)).sort((x, y) => x - y);
    return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
  };
  const prIncomeLoan = (h) => !!h.ownerOcc || PR_INCOME_LOANS.indexOf(h.loanId) >= 0;
  const prBand = (h) => (isMulti(h) ? mfCat(unitsOf(h), !!h.pack) : '');
  function prRatios(S, o) {
    const mine = (S.houses || []).filter(
      (q) =>
        q.status !== 'owned' &&
        (q.type || 'house') === o.type &&
        isMulti(q) === !!o.multi &&
        (!o.multi || prBand(q) === mfCat(o.units, o.pack)) &&
        q.price > 0,
    );
    const src = mine.length
      ? mine
      : examplesFor(o.type, o.multi).map((x) => Object.assign({ type: o.type }, x.f));
    const r = (k) => prMedian(src.map((q) => (+q[k] || 0) / q.price));
    return {
      rho: r('rent') || 0,
      tau: r('tax') || 0,
      iota: r('ins') || 0,
      revenue: o.type === 'business' ? r('revenue') || 0 : 0,
      margin: o.type === 'business' ? prMedian(src.map((q) => +q.margin).filter((x) => x > 0)) : null,
      hoa: mine.length ? prMedian(mine.map((q) => +q.hoa || 0)) || 0 : 0,
      own: mine.length > 0,
    };
  }
  function prTrial(S, o, R, P) {
    const f = { fresh: true, price: P, rent: R.rho * P, tax: R.tau * P, ins: R.iota * P, hoa: R.hoa };
    if (o.type === 'business') {
      f.revenue = R.revenue * P;
      if (R.margin) f.margin = R.margin;
    }
    if (o.multi) Object.assign(f, { kind: 'multi', units: o.units, pack: !!o.pack }, mfDefaults(o.units, !!o.pack));
    return newAsset(o.type, o.loanId, Object.assign(f, o.multi ? { rent: R.rho * P, tax: R.tau * P, ins: R.iota * P, hoa: R.hoa } : {}));
  }
  /* the numbers for one trial asset */
  function prMeasure(S, h, inc0, debts0) {
    const pay = payment(h) + mipMonthly(h),
      noi = noiOf(S, h),
      esc = (h.type || 'house') === 'business' ? 0 : h.tax + h.ins + h.hoa,
      X = pay + esc - (S.g.rentCount / 100) * (h.rent + reimbOf(h)),
      den = inc0 + Math.max(0, -X),
      dti = den > 0 ? ((debts0 + Math.max(0, X)) / den) * 100 : 999;
    const d = dscrOf(S, h); /* the one DSCR (E.dscrOf): lender basis for homes, income after costs for commercial and business */
    return { pay, noi, esc, dti, need: needClose(S, h) /* VA1: cash to close */, L: loan(h), cf: noi - pay, dscr: d.value == null ? Infinity : d.value, dscrMin: d.min };
  }
  /* what stops this asset: '' = nothing; else cash | dti | dscr | cap. comfy = the stricter 'comfortable' tests */
  function prFail(S, h, m, C, comfy) {
    const g = S.g;
    if (m.need + (comfy ? FEAS.runCaution * (m.pay + m.esc) : 0) > C + 1e-6) return 'cash';
    if (prIncomeLoan(h) && m.dti > (comfy ? FEAS.dtiCaution * g.dti : g.dti)) return 'dti';
    if (!prIncomeLoan(h) && m.dscr < m.dscrMin) return 'dscr';
    if (FEAS.loanMax[h.loanId] && m.L > FEAS.loanMax[h.loanId]) return 'cap';
    if (comfy && !h.ownerOcc && m.cf < 0) return 'cashflow';
    return '';
  }
  function priceRange(S, o) {
    o = Object.assign({ type: 'house', multi: false, units: 2, pack: false, loanId: '', saved: 0, monthly: 0, months: 0 }, o || {});
    const months = Math.max(0, Math.round(+o.months || 0)),
      C = (+o.saved || 0) + (+o.monthly || 0) * months,
      when = months <= 0 ? 'Now' : root.RepDate && root.RepDate.dtm ? root.RepDate.dtm(months) : 'month ' + months;
    const out = { low: 0, high: 0, binds: 'cash', month: months, cash: { C, need: 0, down: 0, closing: 0, rehab: 0 }, how: '', best: null };
    if (!(C > 0)) {
      out.how = "Type what you've saved to see a range";
      return out;
    }
    const lo0 = loanById(o.loanId);
    if (!lo0) {
      o.loanId = loansFor(o.type, o.multi ? { kind: 'multi' } : null)[0].id;
    }
    const R = Object.assign(prRatios(S, o), o.ratios || {}),
      pl0 = plan(realOnly(S)),
      t0 = Math.min(pl0.T, months),
      inc0 = pl0.series.dtiInc[t0],
      debts0 = pl0.series.dtiDebt[t0];
    const at = (P, comfy) => {
      const h = prTrial(S, o, R, P),
        m = prMeasure(S, h, inc0, debts0);
      return { h, m, f: prFail(S, h, m, C, comfy) };
    };
    const solve = (comfy) => {
      let a = 0,
        b = 50 * C;
      if (!at(b, comfy).f) return { P: b, capped: true };
      for (let i = 0; i < 40; i++) {
        const mid = (a + b) / 2;
        if (at(mid, comfy).f) b = mid;
        else a = mid;
      }
      return { P: a, capped: false };
    };
    const e1 = at(1000, false);
    const hi = e1.f ? { P: 0 } : solve(false),
      lw = at(1000, true).f ? { P: 0 } : solve(true),
      fl = (P) => Math.floor(P / 1000) * 1000;
    out.high = fl(hi.P);
    out.low = Math.min(out.high, fl(lw.P));
    const lo = loanById(o.loanId);
    if (e1.f === 'dscr' || (e1.f && e1.f !== 'cash' && e1.f !== 'dti' && hi.P === 0)) out.binds = e1.f || 'cash';
    else if (hi.capped) out.binds = 'cap';
    else out.binds = at(hi.P * 1.01 + 1, false).f || 'cap';
    if (out.high > 0) {
      const hh = at(hi.P, false);
      Object.assign(out.cash, { need: hh.m.need, down: downAmt(hh.h), closing: (hh.h.price * clPct(S, hh.h)) / 100, rehab: hh.h.finCapex || vaLater(hh.h) ? 0 : Math.max(0, hh.h.capex || 0) });
    }
    const usd0 = (n) => '$' + Math.round(n).toLocaleString('en-US');
    const lim = { cash: 'cash', dti: 'debt-to-income ' + S.g.dti + '%', dscr: 'DSCR', cap: 'the loan size limit', cashflow: 'cash flow' }[out.binds];
    if (out.binds === 'dscr' && out.high === 0) {
      const alt = LOANS.concat(MFLOANS).filter((l) => l.id !== o.loanId && exLoanOk(o.multi ? 'multi' : o.type, o.type, l.id)).find(
        (l) => priceRange(S, Object.assign({}, o, { loanId: l.id })).high > 0 && !l.info,
      );
      out.how = "At typical rents this loan doesn't qualify" + (alt ? '; ' + alt.name + ' gives a range' : '');
      out.alt = alt ? alt.id : null;
    } else if (out.binds === 'cash')
      out.how =
        'Limit: cash. ' + usd0(C) + (months > 0 ? ' by ' + when : '') + (o.monthly > 0 && months > 0 ? ' (' + usd0(o.saved) + ' + ' + usd0(o.monthly) + '/mo x ' + months + ')' : '') +
        ' covers ' + (lo ? +lo.dp + '% down + ' + +lo.closing + '% closing' : 'the cash to close') + '.';
    else out.how = 'Limit: ' + lim + (out.binds === 'dti' ? '.' : '.');
    if (out.low === 0 && out.high > 0) out.comfort = 'none with positive cash flow';
    /* best fit among the catalog examples of this type, each rebuilt on the chosen loan */
    const cands = EXAMPLES.filter((x) => x.cat === exCat(o.type, o.multi))
      .map((x) => exEff(x, Object.assign({}, EXOV[x.id], { loanId: o.loanId })))
      .map((x) => {
        const m = exampleMetrics(S, x),
          mm = prMeasure(S, m.h, inc0, debts0);
        return { x, m, mm, f: prFail(S, m.h, mm, C, false) };
      })
      .filter((c) => !c.f && c.m.price <= out.high);
    const owner = lo && lo.ownerOcc;
    cands.forEach((c) => {
      c.score = owner ? -(c.mm.pay + c.mm.esc) : c.m.h.finCapex || c.m.h.capex > 0 ? c.m.cfAfter : c.m.cf;
    });
    cands.sort((a, b) => b.score - a.score);
    if (cands.length) {
      const c = cands[0];
      out.best = { id: c.x.id, name: c.x.name, price: c.m.price, monthly: owner ? c.mm.pay + c.mm.esc : c.score, why: owner ? 'Lowest monthly cost that fits' : 'Highest monthly cash flow that fits' };
    }
    return out;
  }
  /* ---------- AS2: area-only address, Zillow links, sharing a listing in, and "copy for any AI". Pure (no DOM, no storage, no network): the app builds a link or a text, the person opens or pastes it themselves.
     E.parseArea(text)        -> { kind: 'empty'|'address'|'zip'|'county'|'city'|'state', text, zip, county, city, state (2 letters), stateName, label, short }
                                 "30101" zip · "Cobb County, GA" / "Cobb County Georgia" county · "Acworth, GA" city · "GA" / "georgia" state · anything else an address or a name.
     E.isAreaOnly(p)          -> true for zip / county / city / state (no street address).
     E.areaAssetName(p, kind) -> the asset's name when only an area is known ("Home in Cobb County, GA"); never a made-up street.
     E.parseListingLink(text) -> null | { url, site, zpid, addr, zip, state }: a Zillow (or other listing) link found in pasted or shared text; the address is read from a Zillow homedetails link's own words.
     E.zillowUrl(q)           -> a Zillow search link for an address or an area (https://www.zillow.com/homes/<words>_rb/), or the listing itself when q.url is a Zillow link. Location only: no price or bed filters (Zillow's filter format is not a public, stable format).
     E.listingPrompt()        -> the prompt the Import screen copies (one place for the house-listing/1 format).
     E.aiPrompt(d)            -> the "Copy for any AI" text: what is known about the asset, ask the AI to find it (or the likeliest U.S. area for it) on Zillow, reply in the house-listing/1 format.
     E.extractJson(text)      -> the JSON object text inside an AI reply (``` fences or a sentence around it are dropped), or null. */
  const US_STATES = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico',
  };
  const ST_BY_NAME = Object.keys(US_STATES).reduce((a, k) => ((a[US_STATES[k].toLowerCase()] = k), a), {});
  /* 'GA', 'ga', 'Georgia', 'georgia', 'Ga.' -> 'GA'; anything else -> '' */
  const stateCode = (s) => {
    const t = String(s || '').trim().replace(/\.$/, '').replace(/\s+/g, ' ');
    if (/^[A-Za-z]{2}$/.test(t) && US_STATES[t.toUpperCase()]) return t.toUpperCase();
    return ST_BY_NAME[t.toLowerCase()] || '';
  };
  /* the state at the end of a text: "..., GA" / "... Georgia" / "... New York" (longest name first) -> { code, rest } */
  const stateAtEnd = (t) => {
    const m2 = /^(.*?[\s,]+)([A-Za-z]{2})\.?$/.exec(t); /* rest keeps its comma: the city rule needs it */
    if (m2 && US_STATES[m2[2].toUpperCase()]) return { code: m2[2].toUpperCase(), rest: m2[1] };
    const low = t.toLowerCase();
    const names = Object.keys(ST_BY_NAME).sort((a, b) => b.length - a.length);
    for (const n of names) if (low.endsWith(n) && (low.length === n.length || /[\s,]/.test(low[low.length - n.length - 1]))) return { code: ST_BY_NAME[n], rest: t.slice(0, t.length - n.length) };
    return null;
  };
  const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').replace(/^[\s,]+/, '').trim();
  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  function parseArea(text) {
    const raw = tidy(text);
    const out = { kind: 'empty', text: raw, zip: '', county: '', city: '', state: '', stateName: '', label: '', short: '' };
    if (!raw) return out;
    const fin = (o) => {
      Object.assign(out, o);
      out.stateName = out.state ? US_STATES[out.state] : '';
      if (out.kind === 'zip') { out.label = 'zip code ' + out.zip; out.short = out.zip; }
      if (out.kind === 'state') { out.label = out.stateName; out.short = out.stateName; }
      if (out.kind === 'county') { out.label = out.county + (out.state ? ', ' + out.stateName : ''); out.short = out.county + (out.state ? ', ' + out.state : ''); }
      if (out.kind === 'city') { out.label = out.city + ', ' + out.stateName; out.short = out.city + ', ' + out.state; }
      if (out.kind === 'address') { out.label = raw; out.short = raw; }
      return out;
    };
    /* a zip code alone ("30101", "30101-1234", "zip 30101", "zip code 30101") */
    let m = /^(?:zip(?:\s*code)?[:\s]*)?(\d{5})(?:-\d{4})?$/i.exec(raw);
    if (m) return fin({ kind: 'zip', zip: m[1] });
    /* a state alone */
    const sc = stateCode(raw);
    if (sc) return fin({ kind: 'state', state: sc });
    /* a county (or parish / borough), with or without its state */
    const se = stateAtEnd(raw), body = se ? tidy(se.rest) : raw;
    m = /^([A-Za-z][A-Za-z .'-]*?)\s+(county|parish|borough)$/i.exec(body);
    if (m && !/\d/.test(body)) return fin({ kind: 'county', county: titleCase(tidy(m[1])) + ' ' + titleCase(m[2]), state: se ? se.code : '' });
    /* "City, ST" or "City, Georgia": letters only, a comma, then a state (without the comma it stays a name: "Corner store PA") */
    if (se && /,\s*$/.test(se.rest) && body && !/\d/.test(body) && /^[A-Za-z .'-]+$/.test(body) && body.split(' ').length <= 4) return fin({ kind: 'city', city: titleCase(body), state: se.code });
    /* anything else is an address or a name; a zip / state at its end is kept for the Zillow link */
    const z = /\b(\d{5})(?:-\d{4})?$/.exec(raw);
    const st = stateAtEnd(z ? tidy(raw.slice(0, z.index)) : raw);
    return fin({ kind: 'address', zip: z ? z[1] : '', state: st && /\d/.test(raw) ? st.code : '' });
  }
  const isAreaOnly = (p) => !!p && (p.kind === 'zip' || p.kind === 'county' || p.kind === 'city' || p.kind === 'state');
  const AREA_NOUN = { single: 'Home', house: 'Home', multi: 'Multi-family', pack: 'Houses', commercial: 'Commercial property', business: 'Business' };
  const areaAssetName = (p, kind) => (isAreaOnly(p) ? (AREA_NOUN[kind] || 'Home') + ' in ' + p.short : '');
  /* street words that end the street part of a Zillow address slug: "4231-Wexford-Downs-Way-Acworth-GA-30101" -> "4231 Wexford Downs Way" + "Acworth" */
  const STREET_END = /^(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|cir|circle|blvd|boulevard|way|pl|place|ter|terrace|trl|trail|pkwy|parkway|hwy|highway|loop|run|xing|crossing|cv|cove|pt|point|sq|square|walk|row|path|pike|bnd|bend|holw|hollow|vw|view|rdg|ridge|crk|creek|pass|trce|trace|aly|alley|hl|hill|hts|heights|lndg|landing|mdw|meadow|mdws|meadows|park|plz|plaza|cres|crescent|grv|grove|xrd|ests|estates|vis|vista|knl|knoll|gln|glen)$/i;
  const UNIT_WORD = /^(apt|unit|ste|suite|#|lot|bldg)$/i;
  function slugToAddr(slug) {
    const w = decodeURIComponent(String(slug || '')).split('-').filter(Boolean);
    if (w.length < 3) return null;
    let zip = '', st = '';
    if (/^\d{5}$/.test(w[w.length - 1])) zip = w.pop();
    if (w.length && US_STATES[(w[w.length - 1] || '').toUpperCase()] && w[w.length - 1].length === 2) st = w.pop().toUpperCase();
    if (!w.length) return null;
    /* the street ends at the LAST street word that has a word after it (the city); a unit (APT 4) stays with the street */
    let cut = -1;
    for (let i = w.length - 2; i >= 1; i--) if (STREET_END.test(w[i])) { cut = i; break; }
    if (cut >= 0 && UNIT_WORD.test(w[cut + 1] || '') && cut + 2 < w.length - 1) cut += 2;
    const street = cut >= 0 ? w.slice(0, cut + 1).join(' ') : '', city = cut >= 0 ? w.slice(cut + 1).join(' ') : '';
    const tail = [st, zip].filter(Boolean).join(' ');
    const addr = street && city ? street + ', ' + city + (tail ? ', ' + tail : '') : w.join(' ') + (tail ? ', ' + tail : '');
    return { addr, zip, state: st };
  }
  function parseListingLink(text) {
    const m = /https?:\/\/[^\s<>"']+/i.exec(String(text || ''));
    if (!m) return null;
    let u;
    try { u = new URL(m[0].replace(/[).,;]+$/, '')); } catch (e) { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const site = /(^|\.)zillow\.com$/.test(host) ? 'zillow' : /(^|\.)redfin\.com$/.test(host) ? 'redfin' : /(^|\.)realtor\.com$/.test(host) ? 'realtor' : 'other';
    const out = { url: 'https://' + u.hostname.toLowerCase() + u.pathname, site, zpid: '', addr: '', zip: '', state: '' };
    if (site === 'zillow') {
      const hd = /\/homedetails\/([^/]+)\/(\d+)_zpid/i.exec(u.pathname);
      if (hd) {
        out.zpid = hd[2];
        const a = slugToAddr(hd[1]);
        if (a) Object.assign(out, a);
      } else {
        const z = /\/(\d+)_zpid/i.exec(u.pathname);
        if (z) out.zpid = z[1];
      }
    }
    return out;
  }
  /* Zillow's search page takes free text before "_rb": the same words a person would type in its search box */
  const zillowWords = (s) => encodeURIComponent(tidy(s).replace(/[#?/\\]/g, ' ').replace(/\s+/g, '-')).replace(/%2C/gi, ',');
  function zillowUrl(q) {
    q = q || {};
    if (q.url && /^https:\/\/(www\.)?zillow\.com\//i.test(q.url)) return q.url;
    const p = q.area || parseArea(q.text || ''), rent = q.rent ? 'for_rent/' : '';
    const words = p.kind === 'zip' ? p.zip : p.kind === 'state' ? p.stateName : p.kind === 'county' ? p.county + (p.state ? ', ' + p.state : '') : p.kind === 'city' ? p.city + ', ' + p.state : p.kind === 'address' ? p.text : '';
    return 'https://www.zillow.com/homes/' + rent + (words ? zillowWords(words) + '_rb/' : '');
  }
  const LISTING_FORMAT = `{
  "schema": "house-listing/1",
  "listingUrl": "<url or null>",
  "capturedOn": "YYYY-MM-DD",
  "address": "street, city, state zip",
  "price":       { "value": 0, "source": "listing" },
  "rentMonthly": { "value": 0, "source": "listing|estimate|missing", "note": "" },
  "taxAnnual":   { "value": 0, "source": "listing|estimate|missing" },
  "insuranceAnnual": { "value": 0, "source": "listing|estimate|missing" },
  "hoaMonthly":  { "value": 0, "source": "listing|missing" },
  "info": { "beds": 0, "baths": 0, "sqft": 0, "yearBuilt": 0, "propertyType": "" }
}`;
  const LISTING_UNITS = 'Money is US dollars as plain numbers. taxAnnual and insuranceAnnual are per YEAR; rentMonthly and hoaMonthly are per MONTH. Do not include interest rate or down payment.';
  const listingPrompt = () => `Here is a Zillow listing: <PASTE THE LINK HERE, or paste the listing text / attach screenshots>

Create a file named house.json for my real estate portfolio app. Use only facts you can actually read from the listing. Do not guess. If a value is not shown, set it to null and mark its source "missing". If you can only estimate a value (for example insurance), mark its source "estimate" and say how in "note".

Reply with JSON only, in exactly this format:

${LISTING_FORMAT}

${LISTING_UNITS}`;
  const money = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const KIND_TXT = { single: 'Single-family home', multi: 'Multi-family building', pack: 'A pack of houses bought together', commercial: 'Commercial property', business: 'Business' };
  /* d = { kind, units, owned, addr, url, beds, baths, sqft, yearBuilt, price, rent, tax, ins, hoa } (only what the person typed; blanks are left out, never filled with the app's example numbers) */
  function aiPrompt(d) {
    d = d || {};
    const p = parseArea(d.addr || ''), area = isAreaOnly(p), lines = [];
    lines.push('- Kind: ' + (KIND_TXT[d.kind] || KIND_TXT.single) + (d.units > 1 && d.kind !== 'single' ? ', ' + d.units + (d.kind === 'pack' ? ' houses' : ' units') : ''));
    if (d.url) lines.push('- Listing link: ' + d.url);
    if (p.kind === 'address') lines.push('- Address: ' + p.text);
    else if (area) lines.push('- Area: ' + p.label + ' (' + (p.kind === 'zip' ? 'zip code' : p.kind) + '). Any home in this area.');
    else lines.push('- Location: not picked yet. Anywhere in the U.S.');
    const n = (v) => v !== undefined && v !== null && v !== '' && isFinite(+v) && +v > 0;
    if (n(d.beds) || n(d.baths)) lines.push('- ' + [n(d.beds) ? d.beds + ' beds' : '', n(d.baths) ? d.baths + ' baths' : ''].filter(Boolean).join(', '));
    if (n(d.sqft)) lines.push('- About ' + Math.round(d.sqft).toLocaleString('en-US') + ' square feet');
    if (n(d.yearBuilt)) lines.push('- Built in ' + Math.round(d.yearBuilt));
    if (n(d.price)) lines.push('- Price: about ' + money(d.price));
    if (n(d.rent)) lines.push('- Rent: about ' + money(d.rent) + ' a month');
    if (n(d.tax)) lines.push('- Property tax: about ' + money(d.tax) + ' a month');
    if (n(d.ins)) lines.push('- Insurance: about ' + money(d.ins) + ' a month');
    if (d.hoa === 0) lines.push('- No HOA');
    else if (n(d.hoa)) lines.push('- HOA: about ' + money(d.hoa) + ' a month');
    const find = d.url
      ? '1. Open the listing link above and read that home.'
      : p.kind === 'address'
        ? '1. Find this exact home on Zillow (zillow.com). If you cannot find it, find the closest match nearby and say so in "note".'
        : '1. Find a home on Zillow (zillow.com) that matches what I know' + (area ? ' in ' + p.label : '') + '. ' + (area ? 'If none fits there, pick the closest match nearby.' : 'If nothing points to one place, pick the area in the U.S. most likely to have a home like this, and one real listing there.') + ' Say in "note" why you picked it.';
    return `I'm adding a ${d.owned ? 'property I own' : 'property I plan to buy'} to my real estate portfolio app. Please use a web browser to look it up on Zillow.

What I know so far:
${lines.join('\n')}

${find}
2. Use only facts you can read on the listing page. Do not guess. If a value is not shown, set it to null and mark its source "missing". If you can only estimate a value (for example insurance or rent), mark its source "estimate" and say how in "note".
3. Reply with JSON only, in exactly this format, so I can paste it into the app:

${LISTING_FORMAT}

${LISTING_UNITS}

If you cannot open web pages, say so in one line and give me this Zillow search link to open myself: ${zillowUrl({ url: d.url, area: p })}`;
  }
  /* the JSON object inside an AI reply: ```json fences, "Here is the file:" before it or a sentence after it are dropped; null when there is no {...} that parses */
  function extractJson(text) {
    const t = String(text || '');
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
    const cands = [];
    if (fence) cands.push(fence[1].trim());
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) cands.push(t.slice(a, b + 1));
    for (const c of cands) {
      try {
        const o = JSON.parse(c);
        if (o && typeof o === 'object') return c;
      } catch (e) {}
    }
    return null;
  }
  /* ---------- diagnostics: safety copies, anomaly checks and the bug report. All of it stays on this device; nothing here sends anything anywhere. ---------- */
  const Diag = (function () {
    const SAFEKEY = 'rep-v4-safety',
      DIAGKEY = 'rep-v4-diag',
      SAFE_MAX = 3,
      SAFE_BYTES = 700000,
      EV_MAX = 60,
      ACT_MAX = 10,
      DIAG_BYTES = 30000,
      REPORT_MAX = 8000,
      URL_MAX = 7400;
    const ISSUE = 'https://github.com/Austin12342123/Real-estate-portfolio-/issues/new';
    const hash = (s) => {
      s = String(s);
      let x = 0x811c9dc5;
      for (let i = 0; i < s.length; i++) {
        x ^= s.charCodeAt(i);
        x = Math.imul(x, 0x01000193) >>> 0;
      }
      return ('0000000' + x.toString(16)).slice(-8);
    }; /* FNV-1a, 8 hex: a stable short fingerprint of a text (ids are hashed this way in reports) */
    const okState = (s) =>
      !!(s && typeof s === 'object' && Array.isArray(s.houses) && s.g && typeof s.g === 'object');
    const idsHash = (S) => hash(((S && S.houses) || []).map((h) => h.id).join('|'));
    const fingerprint = (S, now) => {
      const hs = (S && S.houses) || [];
      return {
        ids: idsHash(S),
        n: hs.length,
        own: hs.filter((h) => h.status === 'owned').length,
        ts: now || Date.now(),
        v: S ? S.v : null,
      };
    };
    /* ----- safety copies: a ring of the last SAFE_MAX snapshots under their own key { v:1, items:[{ ts, reason, build, state }] }, newest first. storage = anything with getItem / setItem. Nothing here throws. ----- */
    function safeRead(st) {
      try {
        const j = JSON.parse(st.getItem(SAFEKEY));
        if (!j || j.v !== 1 || !Array.isArray(j.items)) return [];
        return j.items
          .filter(
            (x) =>
              x &&
              isFinite(+x.ts) &&
              typeof x.reason === 'string' &&
              (okState(x.state) || typeof x.raw === 'string'),
          )
          .slice(0, SAFE_MAX)
          .map((x) => {
            const o = {
              ts: +x.ts,
              reason: x.reason.slice(0, 80),
              build: String(x.build || '').slice(0, 16),
              state: okState(x.state) ? x.state : null,
            };
            if (typeof x.raw === 'string') o.raw = x.raw;
            return o;
          });
      } catch (e) {
        return [];
      }
    }
    /* write the ring: too big or over quota drops the OLDEST copy and tries again; returns the items kept, or false when nothing could be stored */
    function safeWrite(st, items) {
      let it = items.slice(0, SAFE_MAX);
      for (let guard = 0; guard < 12 && it.length; guard++) {
        let txt;
        try {
          txt = JSON.stringify({ v: 1, items: it });
        } catch (e) {
          return false;
        }
        if (txt.length > SAFE_BYTES) {
          if (it.length <= 1) return false;
          it = it.slice(0, -1);
          continue;
        }
        try {
          st.setItem(SAFEKEY, txt);
          return it;
        } catch (e) {
          if (it.length <= 1) return false;
          it = it.slice(0, -1);
        }
      }
      return false;
    }
    function safeAdd(st, state, reason, build, now, raw) {
      try {
        const item = {
          ts: now || Date.now(),
          reason: String(reason).slice(0, 80),
          build: String(build || '').slice(0, 16),
        };
        if (okState(state)) item.state = JSON.parse(JSON.stringify(state));
        else if (typeof raw === 'string' && raw) {
          item.state = null;
          item.raw = raw.slice(0, 200000);
        } else return false;
        return safeWrite(st, [item].concat(safeRead(st)));
      } catch (e) {
        return false;
      }
    }
    const dayOf = (t) => {
      const d = new Date(t);
      return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
    };
    /* at most one copy a day: only when nothing else took one today and the newest copy is not already the same portfolio */
    function safeDaily(st, state, build, now) {
      try {
        now = now || Date.now();
        const it = safeRead(st);
        if (it.some((x) => dayOf(x.ts) === dayOf(now))) return null;
        if (it.length && it[0].state && JSON.stringify(it[0].state) === JSON.stringify(state)) return null;
        return safeAdd(st, state, 'daily copy', build, now);
      } catch (e) {
        return null;
      }
    }
    const safeInfo = (s) => {
      const hs = (s && s.houses) || [];
      return {
        n: hs.length,
        own: hs.filter((h) => h.status === 'owned').length,
        planned: hs.filter((h) => h.status !== 'owned').length,
      };
    };
    /* ----- 'portfolio replaced' detection: the stored last-known fingerprint against this start. Flags only when the portfolio now is the shipped default plan, it is a different set of assets than before, and no logged migration, sample, restore, import or open explains it. ----- */
    const EXPLAIN = [
      'migration',
      'scenario',
      'restore',
      'import',
      'open-saved',
      'clear-planned',
      'undo',
      'removed',
    ];
    function replacedCheck(S, fp, events) {
      try {
        if (!fp || !fp.ids || !okState(S)) return false;
        const cur = idsHash(S);
        if (cur === fp.ids) return false;
        if (cur !== idsHash(E.seedPlan())) return false;
        return !(events || []).some((e) => e && EXPLAIN.indexOf(e.k) >= 0 && +e.t >= (fp.ts || 0) - 2000);
      } catch (e) {
        return false;
      }
    }
    /* the newest safety copy that is a different portfolio from the one on screen */
    const restoreCandidate = (items, S) => {
      const cur = idsHash(S);
      return (items || []).find((x) => x.state && idsHash(x.state) !== cur) || null;
    };
    /* ----- invariants: each returns { code, ok, m (measured, no dollar amounts), n (the same with amounts, shown only when numbers are included) } ----- */
    const BADRE = /(^|[^A-Za-z])(NaN|-?Infinity|undefined|\[object)([^A-Za-z]|$)/;
    const plannedParts = (S, pl) => {
      const own = {};
      S.houses.forEach((h) => {
        if (h.status === 'owned') own[h.id] = 1;
      });
      const sn = pl.snap.filter((x) => x.type !== 'cash'),
        sum = (a) => a.reduce((s, x) => s + (+x.cf || 0), 0);
      return {
        top: pl.horizon.cf - sum(sn.filter((x) => own[x.id])),
        rows: sum(sn.filter((x) => !own[x.id])),
        today: E.todayTotals(
          S,
          pl,
          sn.filter((x) => !own[x.id]).map((x) => x.id),
        ).cf + (S.p ? ((((pl.raw || pl).jobs || {}).net || [])[0] || 0) : 0) /* BUY2: the total on screen includes your job pay left after living costs (month 0 = today's money) */,
      };
    }; /* top / rows: the plan-end total and the sum of its rows (engine consistency); today: the Planned total shown on screen is in today's terms (2026*) */
    function checks(c) {
      const out = [],
        add = (code, ok, m, n) =>
          out.push({ code, ok: !!ok, m: String(m), n: n === undefined ? '' : String(n) }),
        S = c.S;
      try {
        const a = JSON.parse(JSON.stringify(S));
        E.normalize(a);
        const ja = JSON.stringify(a),
          b = JSON.parse(ja);
        E.normalize(b);
        const idem = JSON.stringify(b) === ja;
        add(
          'state-shape',
          okState(S) && idem && S.v === c.dataV,
          'S.v ' +
            S.v +
            ' of DATA_V ' +
            c.dataV +
            ', ' +
            S.houses.length +
            ' assets, normalize ' +
            (idem ? 'idempotent' : 'NOT idempotent'),
        );
      } catch (e) {
        add('state-shape', false, 'threw: ' + String(e && e.message).slice(0, 80));
      }
      try {
        const pl = c.pl,
          bad = [];
        if (pl && pl.horizon)
          ['nw', 'monthly', 'cf', 'noi', 'debt', 'value'].forEach((k) => {
            if (typeof pl.horizon[k] !== 'number' || !isFinite(pl.horizon[k])) bad.push(k);
          });
        (c.kpiTexts || []).forEach((t, i) => {
          if (BADRE.test(t)) bad.push('kpi text ' + (i + 1));
        });
        add(
          'kpi-finite',
          !bad.length,
          !pl && !(c.kpiTexts || []).length
            ? 'skipped: the plan is not on screen'
            : bad.length
              ? 'not finite or unreadable: ' + bad.join(', ')
              : 'plan fields finite' +
                (c.kpiTexts && c.kpiTexts.length ? ', ' + c.kpiTexts.length + ' KPI texts clean' : ''),
        );
      } catch (e) {
        add('kpi-finite', false, 'threw: ' + String(e && e.message).slice(0, 80));
      }
      try {
        if (!c.pl) add('total-equals-rows', true, 'skipped: the plan is not on screen');
        else {
          const p = plannedParts(S, c.pl),
            tol = 1 + 0.002 * Math.abs(p.rows),
            d1 = Math.abs(p.top - p.rows);
          let ok = d1 <= tol,
            m =
              'Planned total matches the sum of its rows (diff ' +
              (Math.abs(p.rows) > 1 ? ((d1 / Math.abs(p.rows)) * 100).toFixed(3) : '0') +
              '%)';
          if (isFinite(c.domCf)) {
            const d2 = Math.abs(c.domCf - p.today),
              t2 = 1 + 0.003 * Math.abs(p.today);
            if (d2 > t2) {
              ok = false;
              m =
                'the total shown on screen differs from the engine (diff ' +
                (Math.abs(p.today) > 1 ? ((d2 / Math.abs(p.today)) * 100).toFixed(2) : '0') +
                '%)';
            }
          }
          if (!ok && d1 > tol)
            m =
              'Planned total differs from the sum of its rows (diff ' +
              (Math.abs(p.rows) > 1 ? ((d1 / Math.abs(p.rows)) * 100).toFixed(2) : '0') +
              '%)';
          add(
            'total-equals-rows',
            ok,
            m,
            'top ' +
              Math.round(p.top) +
              ', rows ' +
              Math.round(p.rows) +
              (isFinite(c.domCf) ? ', today ' + Math.round(p.today) + ', shown ' + Math.round(c.domCf) : ''),
          );
        }
      } catch (e) {
        add('total-equals-rows', false, 'threw: ' + String(e && e.message).slice(0, 80));
      }
      {
        const rw = c.rw;
        add(
          'storage-readback',
          !rw || rw.ok !== false,
          !rw || rw.ok === null
            ? 'no write yet this session'
            : rw.ok
              ? 'last save read back equal (' + rw.chars + ' chars)'
              : 'last save did NOT read back equal' + (rw.err ? ': ' + String(rw.err).slice(0, 60) : ''),
        );
      }
      {
        const s = c.stamps || {},
          v = [s.engine, s.info, s.app, s.css],
          agree = !!s.app && v.every((x) => x === s.app),
          cn = c.swCaches || [],
          swOk = !cn.length || cn.some((n) => String(n).slice(-8) === s.app);
        add(
          'build-stamps',
          agree && swOk,
          'engine ' +
            (s.engine || 'none') +
            ', info ' +
            (s.info || 'none') +
            ', app ' +
            (s.app || 'none') +
            ', css ' +
            (s.css || 'none') +
            (cn.length ? ', cache ' + cn.map((n) => String(n).slice(-8)).join('/') : '') +
            (agree && swOk ? ': all agree' : ': MISMATCH'),
        );
      }
      add(
        'portfolio-not-replaced',
        !c.replaced,
        c.replaced
          ? 'now the default plan with different assets than the last known portfolio, and no logged migration, sample, restore or import explains it'
          : 'matches the last known portfolio or has an explanation',
      );
      {
        const n = c.errCount || 0;
        add(
          'no-runtime-errors',
          n === 0,
          n + ' error / rejection / service-worker / storage event(s) captured this session',
        );
      }
      return out;
    }
    const CODE = {
      'state-shape': 'state-shape',
      'kpi-finite': 'kpi-nonfinite',
      'total-equals-rows': 'total-mismatch',
      'storage-readback': 'storage-readback',
      'build-stamps': 'build-mismatch',
      'portfolio-not-replaced': 'state-replaced',
      'no-runtime-errors': 'runtime-error',
    };
    const anomalies = (cs) => cs.filter((x) => !x.ok).map((x) => CODE[x.code] || x.code);
    /* ----- the bug report ----- */
    const scrub = (s, names) => {
      s = String(s == null ? '' : s);
      (names || []).forEach((n) => {
        if (n && String(n).length >= 3) s = s.split(String(n)).join('[address]');
      });
      return s.replace(/[−-]?\$\s?\d[\d,]*(?:\.\d+)?\s?[KkMmBb]?\b/g, '$#');
    };
    const one = (s) =>
      String(s == null ? '' : s)
        .replace(/\s*[\r\n]+\s*/g, ' / ')
        .trim();
    const iso = (t) => {
      try {
        return new Date(t).toISOString().slice(0, 19) + 'Z';
      } catch (e) {
        return String(t);
      }
    };
    function stateLines(S, o) {
      const hs = S.houses || [],
        L = [],
        pc = hs.filter((h) => h.status !== 'owned').length;
      L.push(['assets_total', hs.length], ['planned', pc], ['owned', hs.length - pc]);
      ['house', 'commercial', 'business'].forEach((t) => {
        const a = hs.filter((h) => (h.type || 'house') === t);
        L.push(
          [t + '_planned', a.filter((h) => h.status !== 'owned').length],
          [t + '_owned', a.filter((h) => h.status === 'owned').length],
        );
      });
      const mf = hs.filter(isMulti);
      L.push(
        ['multifamily_assets', mf.length],
        ['multifamily_units_total', mf.reduce((a, h) => a + unitsOf(h), 0)],
        ['sold_in_plan', o.sold == null ? 'n/a' : o.sold],
      );
      const ad = Array.isArray(S.added) ? S.added : [];
      L.push(
        ['added_keys', ad.length + (ad.length ? ' (' + ad.map((k) => 'h:' + hash(k)).join(', ') + ')' : '')],
        ['additions_shipped', ADDITIONS.length],
        ['saved_portfolios', o.saved],
        ['example_overrides', o.exov],
        ['unit_setting', o.unit],
        ['page', o.page],
        ['asset_ids_hash', idsHash(S)],
      );
      if (o.numbers) {
        if (o.nw != null)
          L.push(
            ['net_worth_plan_end', Math.round(o.nw)],
            ['cash_flow_per_month_plan_end', Math.round(o.cf)],
          );
        hs.forEach((h, i) =>
          L.push([
            'asset_' + (i + 1),
            (h.type || 'house') +
              ' ' +
              (h.status === 'owned' ? 'owned' : 'planned') +
              ' price=' +
              Math.round(+h.price || 0) +
              ' rent=' +
              Math.round(+h.rent || 0),
          ]),
        );
      }
      return L;
    }
    const FORCLAUDE =
      "Paste this whole report into the Claude chat for the Real-estate-portfolio- repo. Claude: (1) read section 2: the four stamps must be equal (if not, the phone ran mixed files; the app heals itself once, so look at the events), then section 4 (failed invariants) and sections 5-7 (events, errors, last actions); (2) reproduce it with Playwright against prototype/v4 with the state described in section 3 (graders in prototype/grader show how to load a state); (3) fix the root cause in v4/engine.js, app.js, info.js or style.css and run python3 prototype/v4/stamp.py; (4) add a regression check to the graders (ux-grade.js J, design-grade.js K); (5) follow CLAUDE.md: never replace a user's portfolio in a migration, run the full grader, push to main and publish the Artifact as usual. Ids are shown as h:xxxxxxxx = Engine.Diag.hash(text). The app cannot send this report by itself: the person copies it and pastes it into the chat.";
    function report(inp) {
      const nums = !!inp.numbers,
        names = nums ? [] : inp.names || [],
        sc = (s) => (nums ? String(s == null ? '' : s) : scrub(s, names)),
        kv = (k, v) => '- ' + k + ': ' + one(v);
      const b = inp.build || {},
        st = b.stamps || {},
        cs = inp.checks || [],
        an = inp.anomalies || [],
        strip = (s) => String(s || '').replace(/https?:\/\/[^\s)]*\//g, '');
      const sec = (n, t, lines) => '## ' + n + '. ' + t + '\n' + lines.join('\n') + '\n';
      const build = (nEv, nErr, nAct, stackLines) => {
        const evs = (inp.events || []).slice(-nEv),
          errs = (inp.events || [])
            .filter((e) => ['error', 'unhandledrejection', 'sw', 'storage'].indexOf(e.k) >= 0)
            .slice(-nErr),
          acts = (inp.actions || []).slice(-nAct);
        return (
          '<!-- rep-bug-report v1 | generated ' +
          iso(inp.now || Date.now()) +
          ' -->\n# Portfolio app bug report\n\n' +
          sec(1, 'Summary', [
            kv('anomalies', an.length ? an.join(', ') : 'none detected'),
            kv('description', inp.desc ? sc(inp.desc).slice(0, 500) : '(none)'),
            kv('numbers_included', nums ? 'yes' : 'no (counts and hashes only)'),
          ]) +
          '\n' +
          sec(
            2,
            'Build',
            [
              kv('stamp_engine', st.engine || 'none'),
              kv('stamp_info', st.info || 'none'),
              kv('stamp_app', st.app || 'none'),
              kv('stamp_css', st.css || 'none'),
              kv(
                'stamps_agree',
                st.app && [st.engine, st.info, st.css].every((x) => x === st.app) ? 'yes' : 'NO',
              ),
              kv('data_v', b.dataV),
              kv('state_v', b.stateV),
              kv('sw_cache', b.swCaches && b.swCaches.length ? b.swCaches.join(', ') : 'none'),
              kv('sw_controller', b.swCtl ? 'yes' : 'no'),
              kv('display_mode', b.mode),
              kv('route', nums ? b.route : b.routeSafe),
              kv('user_agent', b.ua),
              kv('viewport', b.vw + 'x' + b.vh),
              kv('dpr', b.dpr),
              kv('language', b.lang),
              kv('timezone', b.tz),
              kv('online', b.online ? 'yes' : 'no'),
              kv('storage_local', b.ls ? 'ok' : 'unavailable'),
              kv('storage_session', b.ss ? 'ok' : 'unavailable'),
            ].concat((b.keys || []).map((x) => kv('bytes_' + x[0], x[1]))),
          ) +
          '\n' +
          sec(
            3,
            'State summary',
            stateLines(inp.S, inp.sum || {}).map((x) => kv(x[0], x[1])),
          ) +
          '\n' +
          sec(
            4,
            'Invariants',
            cs.map(
              (x) =>
                '- [' +
                (x.ok ? 'PASS' : 'FAIL') +
                '] ' +
                x.code +
                ': ' +
                one(x.m) +
                (nums && x.n ? ' (' + one(x.n) + ')' : ''),
            ),
          ) +
          '\n' +
          sec(
            5,
            'Events (last ' + evs.length + ')',
            evs.length ? evs.map((e) => '- ' + iso(e.t) + ' ' + e.k + ': ' + sc(strip(e.m))) : ['- none'],
          ) +
          '\n' +
          sec(
            6,
            'Errors',
            errs.length
              ? errs.map(
                  (e) =>
                    '- ' +
                    iso(e.t) +
                    ' ' +
                    e.k +
                    ': ' +
                    sc(strip(e.m)) +
                    (e.s && stackLines
                      ? '\n' +
                        String(e.s)
                          .split('\n')
                          .slice(0, stackLines)
                          .map((l) => '    ' + sc(strip(l)).slice(0, 140))
                          .join('\n')
                      : ''),
                )
              : ['- none'],
          ) +
          '\n' +
          sec(
            7,
            'Last user actions (oldest first; button ids and routes only, never typed text)',
            acts.length ? acts.map((a) => '- ' + iso(a.t).slice(11) + ' ' + one(a.a)) : ['- none'],
          ) +
          '\n' +
          sec(8, 'For Claude', [FORCLAUDE])
        );
      };
      let nEv = 30,
        nErr = 6,
        nAct = 10,
        sl = 4,
        txt = build(nEv, nErr, nAct, sl);
      while (txt.length > REPORT_MAX && nEv > 4) {
        nEv -= 4;
        txt = build(nEv, nErr, nAct, sl);
      } /* events are trimmed first, then error stacks, then actions */
      while (txt.length > REPORT_MAX && sl > 0) {
        sl--;
        txt = build(nEv, nErr, nAct, sl);
      }
      while (txt.length > REPORT_MAX && nAct > 3) {
        nAct--;
        txt = build(nEv, nErr, nAct, sl);
      }
      if (txt.length > REPORT_MAX)
        txt = txt.slice(0, REPORT_MAX - 60) + '\n[trimmed to fit ' + REPORT_MAX + ' characters]\n';
      return txt;
    }
    /* turn a report back into { sections: { 1: { title, lines, kv } ... } } (the format is stable so Claude and the graders can parse it) */
    function parseReport(t) {
      const out = { version: null, sections: {} },
        m = /<!-- rep-bug-report v(\d+)/.exec(t);
      out.version = m ? +m[1] : null;
      let cur = null;
      String(t)
        .split('\n')
        .forEach((l) => {
          const h = /^## (\d+)\. (.*)$/.exec(l);
          if (h) {
            cur = out.sections[+h[1]] = { title: h[2], lines: [], kv: {} };
            return;
          }
          if (!cur || !l.trim()) return;
          cur.lines.push(l);
          const k = /^- ([A-Za-z0-9_\-]+): (.*)$/.exec(l);
          if (k) cur.kv[k[1]] = k[2];
        });
      return out;
    }
    /* the prefilled GitHub issue link: the body is cut so the whole address stays under URL_MAX characters */
    function issueUrl(title, body) {
      const foot = '\n\nFull report was copied to the clipboard.',
        t = String(title || 'In-app bug report').slice(0, 100),
        mk = (x) => ISSUE + '?title=' + encodeURIComponent(t) + '&body=' + encodeURIComponent(x + foot);
      let b = String(body || ''),
        trimmed = false,
        u = mk(b);
      for (let i = 0; i < 60 && u.length > URL_MAX && b.length > 100; i++) {
        b = b.slice(0, Math.max(100, b.length - Math.ceil((u.length - URL_MAX) / 3) - 20));
        if (/[\ud800-\udbff]$/.test(b)) b = b.slice(0, -1);
        trimmed = true;
        u = mk(b + '\n[trimmed]');
      }
      if (u.length > URL_MAX) u = mk('');
      return { url: u, trimmed };
    }
    return {
      SAFEKEY,
      DIAGKEY,
      SAFE_MAX,
      SAFE_BYTES,
      EV_MAX,
      ACT_MAX,
      DIAG_BYTES,
      REPORT_MAX,
      URL_MAX,
      ISSUE,
      hash,
      idsHash,
      fingerprint,
      okState,
      safeRead,
      safeWrite,
      safeAdd,
      safeDaily,
      safeInfo,
      replacedCheck,
      restoreCandidate,
      EXPLAIN,
      checks,
      anomalies,
      plannedParts,
      scrub,
      report,
      parseReport,
      issueUrl,
      CODE,
    };
  })();
  /* ---------- NW1: NET WORTH AT A CHOSEN YEAR ----------
     Pure (no DOM, no storage). Every figure comes from the plan's own monthly series (pl.at(m), pl.assetsAt(m), pl.jobs.surplus); nothing is recomputed here.
     pl is the plan in the money view being shown (today's dollars or future dollars), so a figure here is in the same dollars as the rest of the page.
     base = { year, month } of month 0 (today); a calendar year Y means the LAST month of Y (December), the first year (today's) means month 0, and no year goes past the plan end. */
  const nwYearOf = (base, m) => base.year + Math.floor((base.month + Math.max(0, Math.round(m))) / 12);
  const nwYearList = (pl, base) => {
    const out = [];
    for (let y = base.year; y <= nwYearOf(base, pl.planM); y++) out.push(y);
    return out;
  };
  const nwYearMonth = (pl, base, year) => {
    const y = Math.round(+year);
    if (!(y > base.year)) return 0;
    return Math.min(pl.planM, (y - base.year) * 12 + (11 - base.month));
  };
  /* the month the last planned asset is bought (null when nothing planned can be funded) */
  const nwLastBuyMonth = (S, pl) => {
    const ms = (S.houses || [])
      .filter((h) => h.status !== 'owned')
      .map((h) => pl.purchase[h.id])
      .filter(isFinite);
    return ms.length ? Math.max(...ms) : null;
  };
  /* the year the card opens on: rule 'now' (this year) | 'last' (the year the last asset is bought) | 'after' (n years after that); with no purchase the base is this year; kept inside the plan */
  const nwDefaultYear = (S, pl, base, rule, n) => {
    const lm = nwLastBuyMonth(S, pl),
      by = lm == null ? base.year : nwYearOf(base, lm),
      want = rule === 'last' ? by : rule === 'after' ? by + Math.max(0, Math.round(+n) || 0) : base.year,
      list = nwYearList(pl, base);
    return Math.max(list[0], Math.min(list[list.length - 1], want));
  };
  /* the Planned-page figures at the end of month m: bought assets are left out (they belong to the Real page), exactly as the plan-end figures are */
  const nwAtMonth = (S, pl, m) => {
    m = Math.max(0, Math.min(pl.T, Math.round(m)));
    const t = pl.at(m),
      list = pl.assetsAt(m),
      isOwn = (x) => (S.houses || []).some((q) => q.id === x.id && q.status === 'owned'),
      own = list.filter((x) => x.type !== 'cash' && isOwn(x)),
      sum = (k) => own.reduce((a, x) => a + (x[k] || 0), 0),
      sur = (pl.jobs && pl.jobs.surplus) || [];
    let job = 0;
    for (let i = 1; i <= m; i++) job += sur[i] || 0;
    return {
      month: m,
      nw: t.nw - sum('equity'),
      cf: t.cf - sum('cf') + (S.p ? (((m <= 0 && pl.raw ? pl.raw : pl).jobs || {}).net || [])[m] || 0 : -(t.vcost || 0)) /* BUY2: + job pay left after living costs (vehicles are inside it) */,
      sav: t.sav,
      cash: t.cash,
      startSav: S.p ? +S.p.cash || 0 : 0,
      jobSaved: job,
      assets: list.filter((x) => x.type !== 'cash' && !isOwn(x)),
    };
  };
  /* ---------- CAL2: calculator maths, pure (no DOM, no storage). E.calc = { evalExpr, fmt, round, tvm, npv, irr, cagr, pctChange, simpleInterest, compoundInterest }.
     evalExpr: a small hand-written parser (never eval / Function). Precedence low to high: + -, * /, unary minus, ^ (right to left), postfix ! and %. A missing ")" at the end is closed for you; "2pi", "2(3)" multiply; "200+10%" is 220 (a percent after + or - is a share of the number before it), "50%" alone is 0.5.
     Results are rounded to 12 significant digits, so 0.1+0.2 is 0.3 and sin(180 degrees) is 0. Errors: { ok:false, err } where err is 'incomplete' (ends half-typed: show nothing) or a short plain sentence.
     tvm: time value of money, HP 12C / TI BA II Plus style. 0 = pv(1+i)^n + pmt(1+i*b)((1+i)^n-1)/i + fv, i = I/Y / 100 / P/Y, b = 1 for payments at the start of a period. Money you receive is positive, money you pay is negative. ---------- */
  const CalcE = (() => {
    const sig = (v, d) => (isFinite(v) ? Number(v.toPrecision(d || 12)) : v);
    const FUN = { sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, ln: 1, log: 1, exp: 1, sqrt: 1, abs: 1, fact: 1 };
    const err = (m) => {
      const e = new Error(m);
      e.calc = true;
      return e;
    };
    function evalExpr(raw, o) {
      o = o || {};
      const deg = o.angle !== 'rad';
      const s = String(raw == null ? '' : raw)
        .toLowerCase()
        .replace(/[\s,$]/g, '')
        .replace(/[−–]/g, '-')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/π/g, 'pi')
        .replace(/√/g, 'sqrt');
      if (!s) return { ok: false, err: 'incomplete' };
      if (s.length > 200) return { ok: false, err: 'Too long' };
      let i = 0;
      const peek = () => s[i];
      const end = () => i >= s.length;
      function num() {
        const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
        if (!m) throw err(end() ? 'incomplete' : 'Check the math');
        i += m[0].length;
        return parseFloat(m[0]);
      }
      const trig = (f, v) => {
        let r;
        if (deg) {
          const a = ((v % 360) + 360) % 360;
          if (f === 'tan' && (a === 90 || a === 270)) throw err('Undefined');
          const rad = (a * Math.PI) / 180;
          r = f === 'sin' ? (a % 180 === 0 ? 0 : a === 90 ? 1 : a === 270 ? -1 : Math.sin(rad)) : f === 'cos' ? (a === 90 || a === 270 ? 0 : a === 0 ? 1 : a === 180 ? -1 : Math.cos(rad)) : a % 180 === 0 ? 0 : Math.tan(rad);
        } else {
          r = Math[f](v);
          if (f === 'tan' && Math.abs(Math.cos(v)) < 1e-12) throw err('Undefined');
          if (Math.abs(r) < 1e-12 && f !== 'tan') r = 0;
        }
        return r;
      };
      const fn = (f, v) => {
        switch (f) {
          case 'sin':
          case 'cos':
          case 'tan':
            return trig(f, v);
          case 'asin':
          case 'acos':
            if (v < -1 || v > 1) throw err('Out of range');
            return (deg ? 180 / Math.PI : 1) * Math[f](v);
          case 'atan':
            return (deg ? 180 / Math.PI : 1) * Math.atan(v);
          case 'ln':
            if (v <= 0) throw err('Out of range');
            return Math.log(v);
          case 'log':
            if (v <= 0) throw err('Out of range');
            return Math.log10(v);
          case 'exp':
            return Math.exp(v);
          case 'sqrt':
            if (v < 0) throw err('Out of range');
            return Math.sqrt(v);
          case 'abs':
            return Math.abs(v);
          default:
            return fact(v);
        }
      };
      function fact(v) {
        if (!(v >= 0) || v !== Math.floor(v)) throw err('Whole numbers from 0 to 170 only');
        if (v > 170) throw err('Too large (170! is the limit)');
        let r = 1;
        for (let k = 2; k <= v; k++) r *= k;
        return r;
      }
      function prim() {
        const c = peek();
        if (c === '(') {
          i++;
          const v = add().v;
          if (peek() === ')') i++;
          else if (!end()) throw err('Check the math');
          return v;
        }
        const m = /^[a-z]+/.exec(s.slice(i));
        if (m) {
          let w = m[0];
          if (w === 'pi') return (i += 2), Math.PI;
          if (w === 'ans') return (i += 3), o.ans || 0;
          if (w === 'e') return i++, Math.E;
          if (!FUN[w]) throw err('Check the math');
          i += w.length;
          if (peek() === '(') {
            i++;
            const v = add().v;
            if (peek() === ')') i++;
            else if (!end()) throw err('Check the math');
            return fn(w, v);
          }
          if (end()) throw err('incomplete');
          return fn(w, unary());
        }
        return num();
      }
      function post() {
        let v = prim(),
          pct = false;
        for (;;) {
          if (peek() === '!') (i++, (v = fact(v)), (pct = false));
          else if (peek() === '%') (i++, (v = v / 100), (pct = true));
          else break;
        }
        return { v, pct };
      }
      function pow() {
        const b = post();
        if (peek() === '^') {
          i++;
          const e = unary();
          if (b.v === 0 && e < 0) throw err('Cannot divide by zero');
          const r = Math.pow(b.v, e);
          if (!isFinite(r) || isNaN(r)) throw err(isNaN(r) ? 'Out of range' : 'Too large');
          return { v: r, pct: false };
        }
        return b;
      }
      function unary() {
        return unaryN().v;
      }
      function unaryN() {
        if (peek() === '-') return (i++, { v: -unaryN().v, pct: false });
        if (peek() === '+') return (i++, unaryN());
        return pow();
      }
      function term() {
        let a = unaryN();
        for (;;) {
          const c = peek();
          if (c === '*' || c === '/') {
            i++;
            const b = unaryN();
            if (c === '/' && b.v === 0) throw err('Cannot divide by zero');
            a = { v: c === '*' ? a.v * b.v : a.v / b.v, pct: false };
          } else if (c === '(' || (c && /[a-z\d.]/.test(c) && !end())) {
            const b = unaryN();
            a = { v: a.v * b.v, pct: false };
          } else break;
          if (!isFinite(a.v)) throw err('Too large');
        }
        return a;
      }
      function add() {
        let a = term();
        for (;;) {
          const c = peek();
          if (c !== '+' && c !== '-') break;
          i++;
          const b = term();
          const rhs = b.pct ? (a.v * b.v) : b.v;
          a = { v: sig(c === '+' ? a.v + rhs : a.v - rhs, 15), pct: false };
        }
        return a;
      }
      try {
        const r = add();
        if (!end()) throw err('Check the math');
        if (!isFinite(r.v)) throw err('Too large');
        return { ok: true, v: sig(r.v) === 0 ? 0 : sig(r.v) };
      } catch (e) {
        if (!e.calc) throw e;
        return { ok: false, err: e.message };
      }
    }
    /* Display text: 12 significant digits at most, no trailing zeros, e-notation for huge or tiny numbers, thousands commas on request. */
    function fmt(v, opt) {
      if (typeof v !== 'number' || !isFinite(v)) return '';
      let r = sig(v);
      if (r === 0) return '0';
      const a = Math.abs(r);
      if (a >= 1e15 || a < 1e-7) return r.toExponential().replace(/\.?0+e/, 'e');
      let t = String(r);
      if (/e/.test(t)) t = r.toFixed(12).replace(/\.?0+$/, '');
      if (opt && opt.group) {
        const p = t.split('.'),
          neg = p[0][0] === '-';
        const g = (neg ? p[0].slice(1) : p[0]).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        t = (neg ? '-' : '') + g + (p[1] != null ? '.' + p[1] : '');
      }
      return t;
    }
    /* ---- time value of money ---- */
    const pw = (i, n) => Math.pow(1 + i, n);
    const resid = (v, i) => {
      const b = v.begin ? 1 : 0;
      return i === 0 ? v.pv + v.pmt * v.n + v.fv : v.pv * pw(i, v.n) + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i + v.fv;
    };
    function solveRate(v, ppy) {
      const f = (i) => resid(v, i);
      const lo0 = -0.95,
        hi0 = 10;
      let prev = null,
        pf = null,
        a = null,
        b = null;
      const N = 4000;
      for (let k = 0; k <= N; k++) {
        const x2 = lo0 + (hi0 - lo0) * Math.pow(k / N, 3); /* denser near the low end, where real rates live */
        const y = f(x2);
        if (isFinite(y)) {
          if (pf != null && ((pf <= 0 && y >= 0) || (pf >= 0 && y <= 0))) {
            if (a == null || Math.abs(x2) < Math.abs(a)) (a = prev), (b = x2);
          }
          prev = x2;
          pf = y;
        }
      }
      if (a == null) return null;
      let l = a,
        h = b,
        fl = f(l);
      for (let k = 0; k < 200; k++) {
        const m = (l + h) / 2,
          fm = f(m);
        if ((fl <= 0 && fm <= 0) || (fl >= 0 && fm >= 0)) ((l = m), (fl = fm));
        else h = m;
      }
      return ((l + h) / 2) * ppy * 100;
    }
    /* which: 'n' | 'iy' | 'pv' | 'pmt' | 'fv'. v: { n, iy, pv, pmt, fv, ppy, begin } numbers (the one asked for is ignored). */
    function tvm(which, v) {
      const ppy = v.ppy > 0 ? v.ppy : 1,
        b = v.begin ? 1 : 0;
      for (const k of ['n', 'iy', 'pv', 'pmt', 'fv'])
        if (k !== which && !isFinite(v[k])) return { ok: false, err: 'Fill in the other four boxes' };
      const i = (v.iy || 0) / 100 / ppy;
      const w = Object.assign({}, v, { iy: v.iy || 0 });
      if (which !== 'n' && !(v.n > 0 && isFinite(v.n))) return { ok: false, err: 'N must be above 0' };
      let r;
      if (which === 'fv') r = i === 0 ? -(v.pv + v.pmt * v.n) : -(v.pv * pw(i, v.n) + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i);
      else if (which === 'pv') r = i === 0 ? -(v.fv + v.pmt * v.n) : -(v.fv + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i) / pw(i, v.n);
      else if (which === 'pmt') r = i === 0 ? -(v.pv + v.fv) / v.n : (-(v.pv * pw(i, v.n) + v.fv) * i) / ((1 + i * b) * (pw(i, v.n) - 1));
      else if (which === 'n') {
        if (i === 0) {
          if (v.pmt === 0) return { ok: false, err: 'No answer: PMT cannot be 0 at a 0% rate' };
          r = -(v.pv + v.fv) / v.pmt;
        } else {
          const A = (v.pmt * (1 + i * b)) / i,
            q = (A - v.fv) / (A + v.pv);
          if (!(q > 0) || !isFinite(q)) return { ok: false, err: 'No answer with these numbers' };
          r = Math.log(q) / Math.log(1 + i);
        }
        if (!(r >= 0)) return { ok: false, err: 'No answer with these numbers' };
      } else if (which === 'iy') {
        r = solveRate(w, ppy);
        if (r == null) return { ok: false, err: 'No rate solves these numbers' };
      } else return { ok: false, err: 'Unknown key' };
      if (!isFinite(r)) return { ok: false, err: 'No answer with these numbers' };
      return { ok: true, v: r };
    }
    /* ---- cash flows: flows[0] is today (period 0), rate is a percent per period ---- */
    const npv = (ratePct, flows) => {
      const r = ratePct / 100;
      return flows.reduce((s, c, t) => s + c / pw(r, t), 0);
    };
    function irr(flows) {
      if (!flows.some((c) => c > 0) || !flows.some((c) => c < 0)) return null;
      const f = (r) => flows.reduce((s, c, t) => s + c / pw(r, t), 0);
      let prev = -0.99,
        pf = f(prev),
        best = null;
      for (let k = 1; k <= 6000; k++) {
        const x = -0.99 + 1000 * Math.pow(k / 6000, 4);
        const y = f(x);
        if (isFinite(y) && isFinite(pf) && ((pf <= 0 && y >= 0) || (pf >= 0 && y <= 0))) {
          let l = prev,
            h = x,
            fl = pf;
          for (let j = 0; j < 200; j++) {
            const m = (l + h) / 2,
              fm = f(m);
            if ((fl <= 0 && fm <= 0) || (fl >= 0 && fm >= 0)) ((l = m), (fl = fm));
            else h = m;
          }
          const root = (l + h) / 2;
          if (best == null || Math.abs(root) < Math.abs(best)) best = root;
          if (best != null && x > 0.5) break;
        }
        prev = x;
        pf = y;
      }
      return best == null ? null : best * 100;
    }
    const cagr = (a, b, years) => (a > 0 && b > 0 && years > 0 ? (Math.pow(b / a, 1 / years) - 1) * 100 : null);
    const pctChange = (a, b) => (a === 0 || !isFinite(a + b) ? null : ((b - a) / Math.abs(a)) * 100);
    const simpleInterest = (p, ratePct, years) => p * (ratePct / 100) * years;
    const compoundInterest = (p, ratePct, years, perYear) => {
      const m = perYear > 0 ? perYear : 1;
      return p * Math.pow(1 + ratePct / 100 / m, m * years) - p;
    };
    return { evalExpr, fmt, round: sig, tvm, npv, irr, cagr, pctChange, simpleInterest, compoundInterest };
  })();
  const CF_TARGET = 1300000; /* the user's cash-flow target: $1.3M a month AFTER TAX, in today's dollars (2026*), at the plan end */
  /* Your job money in the trust: the amounts you set per home (h.jobPay) against the job pay left after living costs. null = the plan's own split (the default). Never cuts anything silently: 'over' says the amounts add up to more than there is. */
  const jobDefault = (S, id, pl) => {
    const h0 = (S.houses || []).find((q) => q.id === id);
    if (!h0) return { amount: 0, from: -1 };
    S = h0.status === 'owned' ? realOnly(S) : plannedOnly(S); /* SEP1: the asset's own portfolio */
    let q = plan(S);
    /* the raw plan (future dollars), whatever plan the caller holds */ if (
      (S.houses || []).some((x) => x.jobPay !== null && x.jobPay !== undefined)
    ) {
      const S2 = cloneS(S);
      S2.houses.forEach((x) => {
        x.jobPay = null;
      });
      q = plan(S2);
    }
    /* AL1: the default (Auto) is the amount that takes this home to +$50/mo cash flow, from the first month it needs any */
    const f = q.jobWantFrom(id);
    return { amount: f >= 0 ? q.jobWantAt(id, f) / dfac(S, f) : 0, from: f };
  }; /* today's dollars (2026*), the unit the box takes */
  const jobMoney = (S, pl) => {
    const surplus0 = (pl.jobs && pl.jobs.surplus[0]) || 0,
      set = (S.houses || []).filter((h) => h.jobPay !== null && h.jobPay !== undefined),
      assigned = set.reduce((a, h) => a + h.jobPay, 0),
      sh = (pl.jobs && pl.jobs.short) || [],
      shortMonths = sh.filter((v) => v > 0.5).length;
    return {
      surplus0,
      assigned,
      count: set.length,
      over: assigned > surplus0 + 0.5,
      shortMonths,
      firstShort: sh.findIndex((v) => v > 0.5),
      short0: sh[0] || 0,
    };
  };
  /* BUY2: your job's cash flow at month t (take-home pay minus living costs, other debts, vehicles and extra payments; signed). Total cash flow shown anywhere = the portfolio's cash flow + this, from the plan's one series. Works on a future-dollar plan and on a realPlan (today's dollars). */
  const jobCfAt = (pl, t) => {
    const src = pl && Math.round(t || 0) <= 0 && pl.raw ? pl.raw : pl /* month 0 is today's money in every money view (the rent figures beside it are today's terms) */,
      a = src && src.jobs && src.jobs.net;
    return a && a.length ? a[Math.max(0, Math.min(a.length - 1, Math.round(t || 0)))] || 0 : 0;
  };
  /* E-PT1: the Planned page's total in today's terms (2026*): the planned assets the plan still holds at its end (the rows that show a monthly cash flow; a row sold during the plan shows its cash profit instead, a bought asset belongs to the Real page), plus today's job pay. It never follows the year the Home card shows: that year only moves the net worth card and its breakdown. */
  const plannedToday = (S, pl) => {
    const own = {};
    S.houses.forEach((h) => {
      if (h.status === 'owned') own[h.id] = 1;
    });
    const ids = (pl.snap || []).filter((x) => x.type !== 'cash' && !own[x.id]).map((x) => x.id),
      o = todayTotals(S, pl, ids);
    o.ids = ids;
    o.total = o.cf + (S.p ? jobCfAt(pl, 0) : 0);
    return o;
  };
  const E = {
    plannedToday,
    appraisalAuto,
    costBasisArv,
    CAP_RANGES,
    capVerdict,
    capKind,
    jobMoney,
    jobCfAt,
    nwYearOf,
    nwYearList,
    nwYearMonth,
    nwLastBuyMonth,
    nwDefaultYear,
    nwAtMonth,
    jobDefault,
    CF_TARGET,
    Diag,
    FEAS,
    feasible,
    shortSplit,
    todayTotals,
    kindOf,
    kindGroups,
    KIND_LABEL,
    rangeCheck,
    assumptionIssues,
    addMissing,
    netWorth,
    checkList,
    cashFlowJumps,
    CF_JUMP: JUMP,
    shortfall,
    moveTo,
    plannedIds,
    numbering,
    buyKey,
    EXAMPLES,
    EXKEY,
    EXV,
    EXF,
    exFields,
    exLabel,
    exLoanOk,
    exCheck,
    exEff,
    exEffective,
    exVal,
    exPrune,
    exClean,
    exOverrides,
    exSet,
    exRead,
    exWrite,
    exLoad,
    exCommit,
    exExport,
    exImport,
    exClearAll,
    exDraftSet,
    exDirty,
    exWarnings,
    exFmt,
    exampleShipped,
    MINDSCR,
    minDscrOf,
    dscrOf,
    STATE_DEFAULTS,
    STATE_NAMES,
    stateDefaults,
    applyStateDefaults,
    dscrMinOf,
    dscrBasisOf,
    rentIn,
    liveRentOf,
    liveUnitsOf,
    isFhaLoan,
    exCat,
    examplesFor,
    exampleById,
    exampleOpts,
    exampleAsset,
    exampleMetrics,
    exampleInfo,
    BEST_CATALOG,
    bestGenAll,
    bestGenEnable,
    BEST_GEN_REGIONS,
    BEST_GEN_GRID,
    BEST_GEN_BANDS,
    BEST_GEN_PER_CELL,
    BEST_MIN_SHOW,
    BEST_TYPES,
    BEST_SORTS,
    bestAvailable,
    bestAutoPick,
    bestAutoOpts,
    bestPickedWords,
    bestPickedOf,
    bestFloors,
    bestCandidates,
    bestEvaluate,
    bestBase,
    bestScan,
    bestParallel,
    bestPlain,
    bestClearMemo,
    bestWorkerInit,
    bestPre,
    bestPrefilter,
    bestFacets,
    bestFp,
    bestRank,
    bestWhenText,
    bestWhenLine,
    bestMonthPeek,
    bestCoverParts,
    bestMonthOf,
    bestAsset,
    bestFinances,
    BEST_FIN_SHIFT,
    ADDITIONS,
    managerFeeSuggest,
    managerFeeOf,
    managerFeePrompts,
    setManagerFeeData,
    bizManagerPay,
    managerFeeSizeFee,
    managerFeeSizePct,
    managerFeeBiz,
    applyAdditions,
    dfac,
    realPlan,
    planR,
    planIn,
    planWide,
    realOnly,
    plannedOnly,
    depCum,
    costBasis,
    saleTax,
    portTaxAt,
    bracketTax,
    TAXY,
    loanPath,
    capOf,
    coCapOf,
    revOf,
    marginOf,
    reimbOf,
    matOf,
    savedBy,
    needFor,
    needClose,
    vaSplit,
    vaLater,
    VA_SPLIT,
    timeLines,
    housingAt,
    stress,
    seedPlan,
    samplePlan,
    sampleFor,
    addrKey,
    realTwin,
    planTwin,
    buyCopy,
    dueCopies,
    realToPlan,
    planFromReal,
    seedStradella,
    seedBig,
    orderByBuy,
    relink,
    register,
    latestOf,
    duplicate,
    reorder,
    catOf,
    noiOf,
    cfSaved,
    estTaxPct,
    taxPctFor,
    finance,
    samplePersonal,
    normalizePersonal,
    jobsGross,
    jobsNet,
    jobMonthly,
    GDEF,
    TYPES,
    LOANS,
    MFLOANS,
    cashOutRefi,
    applyCashOut,
    rankRefi,
    refiOverview,
    refiAll,
    coOverCap,
    refiSetMethod,
    refiSetPull,
    refiPulls,
    REFI_METHODS,
    loanById,
    mfCat,
    mfFit,
    mfLoans,
    mfFirst,
    mfDefaults,
    mfInfo,
    unitsOf,
    isMulti,
    mgmtOf,
    mgmtAmt,
    ARV_K,
    autoArv,
    arvIsAuto,
    maintOf,
    mfReserve,
    mfOther,
    downAmt,
    mipMonthly,
    loansFor,
    applyLoan,
    newAsset,
    newHouse,
    normalize,
    fromListing,
    seed,
    seedStretch,
    view,
    plan,
    afford,
    pctToDollars,
    parseArea,
    isAreaOnly,
    areaAssetName,
    parseListingLink,
    zillowUrl,
    listingPrompt,
    aiPrompt,
    extractJson,
    US_STATES,
    pctRule,
    priceRange,
    without,
    extraFor,
    locMonths,
    payoffN,
    pmt,
    calc: CalcE,
    VEH_TYPES,
    vehType,
    vehClean,
    vehOwnedNow,
    dateOk,
    monthsSince,
    buyDate,
    buyDateAuto,
    ymOk,
    ymAt,
    ymIndex,
    pinSync,
    vehList,
    vehNew,
    vehCalc,
    vehValueAt,
    vehAuto,
    vehModel,
    vehTotals,
    vehSeries,
    vehNow,
    withVeh,
    cloneS,
    payment,
    loan,
    balToday,
    need,
    H,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
  else root.Engine = E;
})(typeof window !== 'undefined' ? window : globalThis);
