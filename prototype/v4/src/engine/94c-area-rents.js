  /* ---------- AS1: area rents. Pure (no DOM, no storage, no network); the data is AREA_RENT_RAW (94c-area-rents-data.js, generated).
     E.areaRent(where, beds) -> what an area rents for, at a bed count:
       where: a typed text ("30101", "Cobb County, GA", "4231 Wexford Downs Way, Acworth, GA 30101"), a parseArea result, or an asset (its address when that has a zip, else h.area, else the address; h.state when no state is named).
       beds:  0 to 5+ (a number or "5+"); missing -> 3 and bedsAssumed true.
       -> { ok, place: { kind, label, zip, county, countyLabel, fips, state, stateName, assumedState }, beds, bedsAssumed,
            hud: null | { year: 'FY2027', limit, limitFrom: 'zip'|'area', zipLow, zipHigh, zipAreas, fmr, fmrArea, fmrAreaShort },
            census: null | { years: '2020-2024', median, level: 'zip'|'county'|'state', label, topCoded },
            missing: why HUD or Census has nothing (plain words), '' when both are found }
     HUD: the Section 8 limit is the Small Area FMR (SAFMR) of the ZIP code when the ZIP is known (metro housing authorities may use it; the Atlanta metro must), else the county's
     area FMR. 5+ bedrooms: HUD adds 15% of the 4-bedroom rent for each bedroom past 4. A ZIP that lies in more than one HUD area gives the lowest limit and keeps the range.
     Census: median gross rent (rent plus utilities) from the American Community Survey 5-year table B25031, by bedrooms; ZIP code area first, then county, then state.
     Every state, DC and Puerto Rico: HUD by county (New England by town) and ZIP, Census by ZIP code area, county and state. ---------- */
  const AR_HUD_YEAR = 'FY2027', AR_ACS_YEARS = '2020-2024';
  let AR = null;
  /* a county's name without its kind, accents, spaces or dots, so "Cobb County" and "Cobb" meet, as do HUD's "La Salle" and the Census's "LaSalle"; "Baltimore city" stays apart from "Baltimore County" */
  const arCountyKey = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+(county|parish|borough|census area|city and borough|municipality|municipio)$/, '').replace(/[^a-z]/g, '');
  function arLoad() {
    if (AR) return AR;
    const rows = (t) => t.split('\n').filter(Boolean).map((r) => r.split('|'));
    const n = (x) => (x === '' || x == null ? null : +x);
    const memo = (fn) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, fn(k)); return m.get(k); }; };
    const fmrAreas = rows(AREA_RENT_RAW.fmrAreas).map((f) => ({ code: f[0], name: f[1], rent: f.slice(2, 7).map(n), states: {} }));
    const byCode = {};
    fmrAreas.forEach((a) => (byCode[a.code] = a));
    /* counties (New England: towns, several per county): state|fips|county|town|areaIdx|pop. A county whose towns sit in more than one HUD area takes the area most of its people live in. */
    const counties = {}, countyNames = {}, ckey = memo(arCountyKey);
    rows(AREA_RENT_RAW.fmrCounties).forEach((f) => {
      const st = f[0], fips = f[1].slice(0, 5), area = fmrAreas[+f[4]], pop = +f[5] || 0, ck = ckey(f[2]), key = st + '|' + ck;
      area.states[st] = 1;
      const c = counties[key] || (counties[key] = { st, fips, name: f[2], pops: {}, area: null });
      c.pops[f[4]] = (c.pops[f[4]] || 0) + pop;
      (countyNames[ck] = countyNames[ck] || {})[st] = 1;
    });
    Object.values(counties).forEach((c) => { const best = Object.keys(c.pops).sort((x, y) => c.pops[y] - c.pops[x])[0]; c.area = fmrAreas[+best]; c.areaCount = Object.keys(c.pops).length; });
    const safAreas = rows(AREA_RENT_RAW.safAreas).map((f) => byCode[f[1]]);
    /* ZIP rows are found by searching the text when a ZIP is asked for, never all parsed up front: 38,601 HUD and 33,772 Census ZIPs took about 0.3 s on the first asset page (a second or more on a phone).
       safEach(p, f): f(zip, line's "area|rents") for every HUD ZIP that starts with p, in file order. */
    const saf = '\n' + AREA_RENT_RAW.saf + '\n';
    const safEach = (p, f) => {
      for (let i = saf.indexOf(p); i >= 0; i = saf.indexOf(p, i + 1)) {
        const c = saf[i - 1];
        if (c !== ':' && c !== ' ') continue;
        const a0 = saf.lastIndexOf('\n', i) + 1;
        f(saf.substr(i, 5), saf.slice(a0, saf.indexOf(':', a0)));
      }
    };
    /* one search per 3-digit prefix, kept: { zip: [{ area, rent }] } */
    const zip3 = memo((k) => {
      const o = {};
      safEach(k, (z, head) => { const [ai, vals] = head.split('|'); (o[z] = o[z] || []).push({ area: safAreas[+ai], rent: vals.split(',').map((x) => +x * 10) }); });
      return o;
    });
    const zipRows = (z) => zip3(z.slice(0, 3))[z] || null;
    /* a ZIP's state: the one state its HUD areas share; for a ZIP in an area that spans states (Augusta GA-SC, Boston MA-NH), the area state that
       most single-state ZIPs with the same first three digits, else first two, belong to; where no single-state ZIP shares the prefix, the USPS prefix table (200xx -> DC, 019xx -> MA) */
    const zc = memo((k) => {
      const sts = {}, t = {};
      safEach(k, (z, head) => Object.assign((sts[z] = sts[z] || {}), safAreas[+head.split('|')[0]].states));
      Object.keys(sts).forEach((z) => { const all = Object.keys(sts[z]); if (all.length === 1) t[all[0]] = (t[all[0]] || 0) + 1; });
      return t;
    });
    /* USPS 3-digit ZIP prefixes that lie wholly in one state, for the prefixes where every HUD ZIP sits in a multi-state area (so the data alone can't tell) */
    const AR_ZIP3 = { '019': 'MA', '020': 'MA', '021': 'MA', '022': 'MA', '024': 'MA', '029': 'RI', '081': 'NJ', 189: 'PA', 190: 'PA', 191: 'PA', 193: 'PA', 194: 'PA', 197: 'DE', 198: 'DE', 200: 'DC', 201: 'VA', 202: 'DC', 203: 'DC', 204: 'DC', 205: 'DC', 208: 'MD', 209: 'MD', 219: 'MD', 220: 'VA', 221: 'VA', 222: 'VA', 223: 'VA', 235: 'VA', 236: 'VA', 237: 'VA', 257: 'WV', 260: 'WV', 282: 'NC', 309: 'GA', 319: 'GA', 374: 'TN', 381: 'TN', 402: 'KY', 450: 'OH', 452: 'OH', 459: 'OH', 511: 'IA', 528: 'IA', 551: 'MN', 554: 'MN', 558: 'MN', 581: 'ND', 631: 'MO', 641: 'MO', 645: 'MO', 649: 'MO', 661: 'KS', 662: 'KS', 681: 'NE', 888: 'DC', 972: 'OR', 994: 'WA' };
    const score = (z, st) => (AR_ZIP3[z.slice(0, 3)] === st ? 1e12 : 0) + (zc(z.slice(0, 3))[st] || 0) * 1e6 + (zc(z.slice(0, 2))[st] || 0);
    const zipState = memo((z) => {
      const zr = zipRows(z);
      if (!zr) { const t = zc(z.slice(0, 3)); return Object.keys(t).sort((x, y) => t[y] - t[x])[0]; } /* not a HUD ZIP: the state of most ZIPs with its first three digits */
      const all = Object.keys(Object.assign({}, ...zr.map((x) => x.area.states)));
      return all.length === 1 ? all[0] : all.sort((x, y) => score(z, y) - score(z, x))[0];
    });
    /* a Census row by its id (ZIP code area, county or state FIPS), again one search per 3-digit prefix; k = the row has a name before its rents */
    const acs = (text, k) => {
      const t = '\n' + text + '\n';
      const near = memo((p) => { const o = {}; for (let i = t.indexOf('\n' + p); i >= 0; i = t.indexOf('\n' + p, i + 1)) { const f = t.slice(i + 1, t.indexOf('\n', i + 1)).split('|'); o[f[0]] = { name: k ? f[1] : '', rent: f.slice(k ? 2 : 1).map(n) }; } return o; });
      return (id) => near(id.slice(0, 3))[id] || null;
    };
    AR = { fmrAreas, counties, countyNames, zipRows, zipState, acsStates: acs(AREA_RENT_RAW.acsStates, 1), acsCounties: acs(AREA_RENT_RAW.acsCounties, 1), acsZips: acs(AREA_RENT_RAW.acsZips, 0) };
    return AR;
  }
  const AR_FIPS = { AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', CT: '09', DE: '10', DC: '11', FL: '12', GA: '13', HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21', LA: '22', ME: '23', MD: '24', MA: '25', MI: '26', MN: '27', MS: '28', MO: '29', MT: '30', NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36', NC: '37', ND: '38', OH: '39', OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48', UT: '49', VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56', PR: '72' };
  const arBeds = (b) => {
    const v = typeof b === 'string' ? parseFloat(b) : b;
    return isFinite(v) && v >= 0 ? Math.min(8, Math.floor(v)) : null;
  };
  /* HUD rent for a bed count: 0-4 from the table; 5+ adds 15% of the 4-bedroom rent per extra bedroom (HUD's published rule), rounded to the dollar */
  const arHud = (rent, b) => (b <= 4 ? rent[b] : Math.round(rent[4] * (1 + 0.15 * (b - 4))));
  const arAcs = (rec, b) => (rec ? rec.rent[1 + Math.min(b, 5)] : null); /* rent[0] is all units; then 0, 1, 2, 3, 4, 5+ bedrooms */
  const arShortArea = (name) => String(name || '').replace(/ HUD Metro FMR Area$/, ' metro').replace(/ (MSA|HMFA)$/, ' metro').replace(/ HUD Nonmetro Area$/, ' nonmetro').replace(/, GA County$/, ' County, GA').replace(/-[^,]*?,/, ',').replace(/ metro metro$/, ' metro');
  function areaRent(where, beds) {
    const D = arLoad();
    let p, h = null;
    if (where && typeof where === 'object' && /^(empty|address|zip|county|city|state)$/.test(where.kind)) p = where; /* a parseArea result; an asset has a kind of its own (single, multi) */
    else if (where && typeof where === 'object') {
      /* an asset: its typed address when that names a zip, else the AS2 area it was added with (h.area), else the address as typed */
      h = where;
      const typed = parseArea(h.addr || ''), area = h.area && h.area.kind ? h.area : null;
      p = area && (h.addr === area.name || !typed.zip) ? area : typed;
    }
    else p = parseArea(where || '');
    let b = arBeds(beds);
    if (b === null && h && h.info) b = arBeds(h.info.beds);
    const bedsAssumed = b === null;
    if (bedsAssumed) b = 3;
    const place = { kind: p.kind, label: p.label || p.text || '', zip: p.zip || '', county: '', countyLabel: '', fips: '', state: p.state || '', stateName: p.stateName || '', assumedState: false };
    /* a street address names its state only after a comma ("..., Acworth, GA 30101"); "7 Maple Ct" is a court, not Connecticut */
    if (p.kind === 'address' && place.state && !/,/.test(p.text || '')) { place.state = ''; place.stateName = ''; }
    if (h && !place.state && h.state && US_STATES[h.state]) { place.state = h.state; place.stateName = US_STATES[h.state]; } /* the asset page's State box */
    if (place.zip && !place.state) { const zs = D.zipState(place.zip); if (zs && US_STATES[zs]) { place.state = zs; place.stateName = US_STATES[zs]; } }
    let ambiguous = false;
    if (p.kind === 'county') {
      const k = arCountyKey(p.county), sts = Object.keys(D.countyNames[k] || {});
      /* no state named: the one state with that county name; Georgia when Georgia is one of several (the app's home market); else ask for the state */
      const st = place.state || (sts.length === 1 ? sts[0] : sts.includes('GA') ? 'GA' : '');
      if (!place.state && sts.length > 1 && !sts.includes('GA')) ambiguous = sts.sort()[0];
      const c = st ? D.counties[st + '|' + k] : null;
      if (c) {
        if (!place.state) { place.state = st; place.stateName = US_STATES[st] || st; place.assumedState = true; }
        place.county = c.name; place.fips = c.fips; place.countyLabel = c.name + ', ' + st;
      }
    }
    /* HUD */
    let hud = null;
    const zr = place.zip ? D.zipRows(place.zip) : null, cty = place.countyLabel ? D.counties[place.state + '|' + arCountyKey(place.county)] : null;
    if (zr) {
      const lims = zr.map((x) => arHud(x.rent, b)), lo = Math.min(...lims), i = lims.indexOf(lo), area = zr[i].area;
      hud = { year: AR_HUD_YEAR, limit: lo, limitFrom: 'zip', zipLow: lo, zipHigh: Math.max(...lims), zipAreas: zr.length, fmr: arHud(area.rent, b), fmrArea: area.name, fmrAreaShort: arShortArea(area.name) };
    } else if (cty) {
      hud = { year: AR_HUD_YEAR, limit: arHud(cty.area.rent, b), limitFrom: 'area', zipLow: null, zipHigh: null, zipAreas: 0, fmr: arHud(cty.area.rent, b), fmrArea: cty.area.name, fmrAreaShort: arShortArea(cty.area.name) };
    }
    /* Census: zip -> county -> state, the first that has a number for this bed count */
    let census = null;
    const tryAcs = (rec, level, label) => { const v = arAcs(rec, b); if (!census && v != null) census = { years: AR_ACS_YEARS, median: v, level, label, topCoded: v >= 3501 }; };
    if (place.zip) tryAcs(D.acsZips(place.zip), 'zip', 'zip code ' + place.zip);
    if (place.fips) tryAcs(D.acsCounties(place.fips), 'county', place.countyLabel);
    if (place.state && AR_FIPS[place.state]) tryAcs(D.acsStates(AR_FIPS[place.state]), 'state', US_STATES[place.state]);
    const where0 = p.kind === 'empty' ? '' : place.label;
    const missing = !where0
      ? 'Type a zip code, county or state to see area rents.'
      : ambiguous
        ? 'More than one state has a ' + p.county + '. Add the state, like "' + p.county + ', ' + ambiguous + '".'
        : p.kind === 'county' && place.state && !place.fips && !hud
          ? 'HUD and the Census list no ' + p.county + ' in ' + (place.stateName || place.state) + '.'
          : !hud && !census
            ? 'No rent data for ' + where0 + ' yet.'
          : !hud
            ? place.zip && !place.fips
              ? 'HUD lists no Section 8 limit for zip code ' + place.zip + '.'
              : 'HUD Section 8 limits need a zip code or county.'
            : !census
              ? 'The Census has no rent for ' + (b >= 5 ? '5+' : b) + ' bedrooms here.'
              : '';
    return { ok: !!(hud || census), place, beds: b, bedsAssumed, hud, census, missing };
  }
