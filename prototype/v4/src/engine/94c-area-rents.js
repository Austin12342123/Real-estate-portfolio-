  /* ---------- AS1: area rents. Pure (no DOM, no storage, no network); the data is AREA_RENT_RAW (94c-area-rents-data.js, generated).
     E.areaRent(where, beds) -> what an area rents for, at a bed count:
       where: a typed text ("30101", "Cobb County, GA", "4231 Wexford Downs Way, Acworth, GA 30101"), a parseArea result, or an asset (its address when that has a zip, else h.area, else the address; h.state when no state is named).
       beds:  0 to 5+ (a number or "5+"); missing -> 3 and bedsAssumed true.
       -> { ok, place: { kind, label, zip, county, fips, state, stateName, assumedState }, beds, bedsAssumed,
            hud: null | { year: 'FY2027', limit, limitFrom: 'zip'|'area', zipLow, zipHigh, zipAreas, fmr, fmrArea, fmrAreaShort },
            census: null | { years: '2020-2024', median, level: 'zip'|'county'|'state', label, topCoded },
            missing: why HUD or Census has nothing (plain words), '' when both are found }
     HUD: the Section 8 limit is the Small Area FMR (SAFMR) of the ZIP code when the ZIP is known (Georgia's metro housing authorities use it; the Atlanta metro must), else the county's
     area FMR. 5+ bedrooms: HUD adds 15% of the 4-bedroom rent for each bedroom past 4. A ZIP that lies in more than one HUD area gives the lowest limit and keeps the range.
     Census: median gross rent (rent plus utilities) from the American Community Survey 5-year table B25031, by bedrooms; ZIP code area first, then county, then state.
     Only Georgia has HUD, county and ZIP data for now; any state has its Census state median. ---------- */
  const AR_HUD_YEAR = 'FY2027', AR_ACS_YEARS = '2020-2024';
  let AR = null;
  function arLoad() {
    if (AR) return AR;
    const rows = (t) => t.split('\n').filter(Boolean).map((r) => r.split('|'));
    const n = (x) => (x === '' || x == null ? null : +x);
    const fmrAreas = rows(AREA_RENT_RAW.fmrAreas).map((f) => ({ code: f[0], name: f[1], rent: f.slice(2, 7).map(n) }));
    const byCode = {};
    fmrAreas.forEach((a) => (byCode[a.code] = a));
    const counties = {}, countyByName = {};
    rows(AREA_RENT_RAW.fmrCounties).forEach((f) => { const c = { fips: f[0], name: f[1], area: fmrAreas[+f[2]] }; counties[f[0]] = c; countyByName[f[1].toLowerCase()] = c; });
    const safAreas = rows(AREA_RENT_RAW.safAreas).map((f) => byCode[f[1]]);
    const zips = {};
    AREA_RENT_RAW.saf.split('\n').filter(Boolean).forEach((line) => {
      const [head, list] = line.split(':'), [ai, vals] = head.split('|'), rent = vals.split(',').map((x) => +x * 10);
      list.split(' ').forEach((z) => (zips[z] = zips[z] || []).push({ area: safAreas[+ai], rent }));
    });
    const acs = (t, k) => { const o = {}; rows(t).forEach((f) => (o[f[0]] = { name: k ? f[1] : '', rent: f.slice(k ? 2 : 1).map(n) })); return o; };
    AR = { fmrAreas, counties, countyByName, zips, acsStates: acs(AREA_RENT_RAW.acsStates, 1), acsCounties: acs(AREA_RENT_RAW.acsCounties, 1), acsZips: acs(AREA_RENT_RAW.acsZips, 0) };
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
  const arShortArea = (name) => String(name || '').replace(/ HUD Metro FMR Area$/, ' metro').replace(/ (MSA|HMFA)$/, ' metro').replace(/, GA County$/, ' County, GA').replace(/-[^,]*?,/, ',').replace(/ metro metro$/, ' metro');
  function areaRent(where, beds) {
    const D = arLoad();
    let p, h = null;
    if (where && typeof where === 'object' && where.kind) p = where;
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
    const place = { kind: p.kind, label: p.label || p.text || '', zip: p.zip || '', county: '', fips: '', state: p.state || '', stateName: p.stateName || '', assumedState: false };
    /* a street address names its state only after a comma ("..., Acworth, GA 30101"); "7 Maple Ct" is a court, not Connecticut */
    if (p.kind === 'address' && place.state && !/,/.test(p.text || '')) { place.state = ''; place.stateName = ''; }
    if (h && !place.state && h.state && US_STATES[h.state]) { place.state = h.state; place.stateName = US_STATES[h.state]; } /* the asset page's State box */
    const gaZip = (z) => !!(D.acsZips[z] || (D.zips[z] && /^(30|31|398|399)/.test(z)));
    if (place.zip && !place.state && gaZip(place.zip)) { place.state = 'GA'; place.stateName = 'Georgia'; }
    if (p.kind === 'county') {
      const nm = String(p.county || '').replace(/ County$/i, '').toLowerCase(), c = D.countyByName[nm];
      if (c && (place.state === 'GA' || !place.state)) { if (!place.state) { place.state = 'GA'; place.stateName = 'Georgia'; place.assumedState = true; } place.county = c.name + ' County'; place.fips = c.fips; }
    }
    /* HUD */
    let hud = null;
    const zr = place.zip ? D.zips[place.zip] : null, cty = place.fips ? D.counties[place.fips] : null;
    if (zr) {
      const lims = zr.map((x) => arHud(x.rent, b)), lo = Math.min(...lims), i = lims.indexOf(lo), area = zr[i].area;
      hud = { year: AR_HUD_YEAR, limit: lo, limitFrom: 'zip', zipLow: lo, zipHigh: Math.max(...lims), zipAreas: zr.length, fmr: arHud(area.rent, b), fmrArea: area.name, fmrAreaShort: arShortArea(area.name) };
    } else if (cty) {
      hud = { year: AR_HUD_YEAR, limit: arHud(cty.area.rent, b), limitFrom: 'area', zipLow: null, zipHigh: null, zipAreas: 0, fmr: arHud(cty.area.rent, b), fmrArea: cty.area.name, fmrAreaShort: arShortArea(cty.area.name) };
    }
    /* Census: zip -> county -> state, the first that has a number for this bed count */
    let census = null;
    const tryAcs = (rec, level, label) => { const v = arAcs(rec, b); if (!census && v != null) census = { years: AR_ACS_YEARS, median: v, level, label, topCoded: v >= 3501 }; };
    if (place.zip) tryAcs(D.acsZips[place.zip], 'zip', 'zip code ' + place.zip);
    if (place.fips) tryAcs(D.acsCounties[place.fips], 'county', place.county + ', GA');
    if (place.state && AR_FIPS[place.state]) tryAcs(D.acsStates[AR_FIPS[place.state]], 'state', US_STATES[place.state]);
    const where0 = p.kind === 'empty' ? '' : place.label;
    const missing = !where0
      ? 'Type a zip code, county or state to see area rents.'
      : !hud && !census
        ? 'No rent data for ' + where0 + ' yet. HUD and Census rents are loaded for Georgia, and Census state rents for every state.'
        : !hud
          ? place.state && place.state !== 'GA'
            ? 'HUD Section 8 limits are loaded for Georgia only for now.'
            : 'HUD Section 8 limits need a Georgia zip code or county.'
          : !census
            ? 'The Census has no rent for ' + (b >= 5 ? '5+' : b) + ' bedrooms here.'
            : '';
    return { ok: !!(hud || census), place, beds: b, bedsAssumed, hud, census, missing };
  }
