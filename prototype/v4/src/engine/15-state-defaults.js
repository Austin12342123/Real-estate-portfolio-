  /* A7: default property tax and insurance from the state and the price.
     SOURCE STATUS: NO FIGURES ARE LOADED YET. The table is empty on purpose: the build session had no network access to a published source and the rule is not to invent numbers.
     Planned source (to be filled by a person or an agent with access, then cited here with the data year and URL):
       tax: effective property-tax rate on owner-occupied housing by state, Tax Foundation "Property Taxes by State and County" (from US Census ACS data), as % of home value per year;
       insurance: average annual homeowners premium by state (NAIC "Homeowners Insurance Report" or Insurify / Bankrate state averages), for a stated dwelling coverage (insRef).
     Entry: STATE_DEFAULTS.TX = { name: 'Texas', taxPct: 1.58, insYear: 4400 }. Until the table has an entry for a state, stateDefaults() returns null and the flat DEFAULTS ($300 tax, $110 insurance a month) stay. */
  const STATE_DEFAULTS = {};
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
      ins: Math.round(((d.insYear / 12) * Math.min(3, Math.max(0.5, +price / STATE_REF_PRICE))) / 5) * 5,
    };
  }
  /* put the state's tax and insurance on a home. Only the parts still on 'auto' (taxAuto / insAuto, set when the state is picked) follow the state and the price; a typed tax or insurance is never overwritten. */
  function applyStateDefaults(h) {
    if ((h.type || 'house') !== 'house') return h;
    const d = stateDefaults(h.state, h.price);
    if (!d) return h;
    if (h.taxAuto) h.tax = d.tax;
    if (h.insAuto) h.ins = d.ins;
    return h;
  }
