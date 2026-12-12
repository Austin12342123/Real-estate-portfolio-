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
