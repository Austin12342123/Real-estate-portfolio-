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
    /* a county (or parish / borough / Connecticut planning region, which HUD and the Census use in place of its counties), with or without its state */
    const se = stateAtEnd(raw), body = se ? tidy(se.rest) : raw;
    m = /^([A-Za-z][A-Za-z .'-]*?)\s+(county|parish|borough|planning region)$/i.exec(body);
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
