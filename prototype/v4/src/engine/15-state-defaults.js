  /* A7: default property tax and insurance from the state and the price.
     SOURCES (fetched 2026-12-03):
       taxPct = effective property tax rate on owner-occupied housing, percent of home value per year, all 50 states + DC. Tax Foundation, "Facts & Figures 2026: How Does Your State Compare?", Table 33 "Property Taxes Paid as a Percentage of Owner-Occupied Housing Value, Calendar Year 2024" (US Census Bureau, American Community Survey; Tax Foundation calculations; US 0.90 percent).
         https://taxfoundation.org/wp-content/uploads/2026/05/TaxFoundation_FactsFigures26-5-28.pdf
       insYear = average annual homeowners insurance premium for $300,000 of dwelling coverage (STATE_REF_PRICE), excluding flood. Bankrate, "National Average Cost of Home Insurance in the United States is $2,470" (True Cost of Home Insurance report, Quadrant Information Services data, 2025-08-25), the ten states that release publishes:
         https://www.bankrate.com/press-releases/national-average-cost-of-home-insurance-in-the-united-states-is-2470/
         Bankrate's full 50-state table is rendered by script and could not be read here, and the NAIC site is not reachable from this environment, so every other state is null: null = no published figure was read, and the national average above (NATIONAL_INS_YEAR, $2,470 a year for $300K) is used, scaled by price. Do not fill a null from memory; add the figure with its source.
     Entry: { taxPct, insYear } (insYear null = no state figure: the national average NATIONAL_INS_YEAR is used, scaled by price). stateDefaults() returns null for a state with no entry. */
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
  const NATIONAL_INS_YEAR = 2470; /* acc-audit: Bankrate 2025-08-25 press release above, US average for $300,000 of dwelling coverage; used for a state with no published figure (was: the flat $110 a month stayed) */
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
      ins: Math.round((((d.insYear == null ? NATIONAL_INS_YEAR : d.insYear) / 12) * Math.min(3, Math.max(0.5, +price / STATE_REF_PRICE))) / 5) * 5,
    };
  }
  /* put the state's tax and insurance on a home. Only the parts still on 'auto' (taxAuto / insAuto, set when the state is picked) follow the state and the price; a typed tax or insurance is never overwritten. */
  function applyStateDefaults(h) {
    if ((h.type || 'house') !== 'house') return h;
    const d = stateDefaults(h.state, h.price);
    if (!d) return h;
    if (h.taxAuto) h.tax = d.tax;
    if (h.insAuto && d.ins !== null) h.ins = d.ins; /* a state with no published premium uses the national average (acc-audit) */
    return h;
  }
