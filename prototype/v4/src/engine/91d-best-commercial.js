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
