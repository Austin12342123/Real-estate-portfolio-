// AS1 checks: E.areaRent (HUD FY2027 FMR / Small Area FMR, Census ACS 2020-2024 median gross rent) and the two pieces of screen text built from it
// (the asset page's Area rents card, the Add deck's rent box). No browser here: the two app functions are read out of src/app and run with the real engine.
// node tests/as1/area-rents.test.mjs   (no installs; exit 1 on failure)
// The screen checks for the build session (Playwright) are listed at the end of this file.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const E = require(path.join(root, 'prototype/v4/engine.js'));
let bad = 0, n = 0;
const eq = (name, got, want) => { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log('FAIL ' + name + ': ' + JSON.stringify(got) + ' (wanted ' + JSON.stringify(want) + ')'); } };
const yes = (name, cond, info = '') => { n++; if (!cond) { bad++; console.log('FAIL ' + name + ' ' + info); } };
const pick = (r) => [r.place.state, r.beds, r.hud && r.hud.limit, r.hud && r.hud.limitFrom, r.hud && r.hud.fmr, r.census && r.census.median, r.census && r.census.level];

// the data module is what the raw files build (and the raw files are the ones read from HUD and the Census)
yes('data module matches raw files', (() => { try { execFileSync('node', [path.join(root, 'prototype/area-rents/build-data.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch (e) { return false; } })());

// worked example (plan): 4231 Wexford Downs Way, 4 beds. SAFMR zip 30101 4BR $2,660; Atlanta metro FMR 4BR $2,493; ACS zip 30101 4BR $2,181
eq('wexford 4 beds', pick(E.areaRent('4231 Wexford Downs Way, Acworth, GA 30101', 4)), ['GA', 4, 2660, 'zip', 2493, 2181, 'zip']);
eq('zip 30101, beds missing -> 3 assumed', [pick(E.areaRent('30101')), E.areaRent('30101').bedsAssumed], [['GA', 3, 2240, 'zip', 2099, 2038, 'zip'], true]);
eq('zip+4 and "zip code" words', pick(E.areaRent('zip code 30101-1234', 3)), ['GA', 3, 2240, 'zip', 2099, 2038, 'zip']);
// every bed count, zip 30101: HUD 0-4 from the table (166,173,188,224,266 tens), 5 and 6 add 15% of 4BR per bedroom; ACS 5+ column for 5 and up
eq('beds 0..6 HUD', [0, 1, 2, 3, 4, 5, 6].map((b) => E.areaRent('30101', b).hud.limit), [1660, 1730, 1880, 2240, 2660, 3059, 3458]);
eq('beds 0..6 Census', [0, 1, 2, 3, 4, 5, 6].map((b) => E.areaRent('30101', b).census.median), [1459, 1237, 1475, 2038, 2181, 2398, 2398]);
eq('beds "5+" chip', E.areaRent('30101', '5+').beds, 5);
// county: area FMR (Cobb is in the Atlanta metro FMR area: 1554,1619,1762,2099,2493), Census county
eq('Cobb County, GA 2 beds', pick(E.areaRent('Cobb County, GA', 2)), ['GA', 2, 1762, 'area', 1762, 1712, 'county']);
eq('Cobb County alone -> Georgia assumed', [pick(E.areaRent('Cobb County', 3)), E.areaRent('Cobb County', 3).place.assumedState], [['GA', 3, 2099, 'area', 2099, 1919, 'county'], true]);
eq('rural county (Appling) non-metro FMR', pick(E.areaRent('Appling County, GA', 3)), ['GA', 3, 1387, 'area', 1387, 943, 'county']);
eq('county with no Census number for the beds falls back to Georgia', pick(E.areaRent('Quitman County, GA', 2)), ['GA', 2, E.areaRent('Quitman County, GA', 2).hud.limit, 'area', E.areaRent('Quitman County, GA', 2).hud.limit, 1326, 'state']);
eq('Cobb County, Texas is not Georgia data', [pick(E.areaRent('Cobb County, TX', 3)), E.areaRent('Cobb County, TX', 3).missing], [['TX', 3, null, null, null, 1650, 'state'], 'HUD and the Census list no Cobb County in Texas.']);
// zip with no Census rent for the beds: county is unknown from a zip, so Georgia
eq('zip with blank Census -> state', pick(E.areaRent('30018', 3)).slice(5), [1419, 'state']);
// top code: 3,500+ is flagged
eq('top-coded Census', [E.areaRent('30005', 5).census.median, E.areaRent('30005', 5).census.topCoded], [3501, true]);
// states: Census only; Georgia says HUD needs a zip or county; others say Georgia only
eq('state GA', [pick(E.areaRent('GA', 3)), E.areaRent('GA', 3).missing], [['GA', 3, null, null, null, 1419, 'state'], 'HUD Section 8 limits need a zip code or county.']);
eq('state Texas', [pick(E.areaRent('texas', 2)), E.areaRent('texas', 2).missing], [['TX', 2, null, null, null, 1395, 'state'], 'HUD Section 8 limits need a zip code or county.']);
eq('city -> its state', pick(E.areaRent('Acworth, GA', 3)), ['GA', 3, null, null, null, 1419, 'state']);
// addresses: a state only after a comma ("7 Maple Ct" is a court, not Connecticut)
eq('7 Maple Ct has no area', [E.areaRent('7 Maple Ct').ok, E.areaRent('7 Maple Ct').place.state], [false, '']);
eq('address with state name', pick(E.areaRent('12 Oak St, Macon, Georgia', 3)), ['GA', 3, null, null, null, 1419, 'state']);
eq('empty', [E.areaRent('').ok, E.areaRent('').missing], [false, 'Type a zip code, county or state to see area rents.']);
// every state (national HUD FY2027 and Census files). Values read from the raw files: FY27_FMRs.xlsx, FY27_safmrs.xlsx, ACS B25031 (checked by hand against the rows)
const raw = (f) => fs.readFileSync(path.join(root, 'prototype/area-rents/raw', f), 'utf8');
const rawLine = (f, re) => raw(f).split('\n').find((l) => re.test(l)) || '';
const travisArea = rawLine('hud-fy27-fmr.txt', /^TX\|48453\|/).split('|')[4], travisFmr = raw('hud-fy27-fmr.txt').split('\n').filter((l) => /^METRO|^NCNTY/.test(l))[+travisArea].split('|');
const travisAcs = rawLine('census-acs5-2024-b25031-us.txt', /^48453\|/).split('|');
eq('Travis County, TX: area FMR and county Census', pick(E.areaRent('Travis County, TX', 3)), ['TX', 3, +travisFmr[5], 'area', +travisFmr[5], +travisAcs[6], 'county']);
eq('Travis County label', E.areaRent('Travis County, TX', 3).place.countyLabel, 'Travis County, TX');
const z78701 = rawLine('hud-fy27-safmr.txt', /[: ]78701( |$)/), z78701Acs = rawLine('census-acs5-2024-b25031-us.txt', /^78701\|/).split('|');
eq('zip 78701 (Austin, TX): state from HUD areas, SAFMR, ZIP Census', pick(E.areaRent('78701', 2)), ['TX', 2, +z78701.split('|')[1].split(':')[0].split(',')[2] * 10, 'zip', E.areaRent('78701', 2).hud.fmr, +z78701Acs[4], 'zip']);
eq('ZIPs in HUD areas that span states', ['20001', '22030', '20850', '30903', '29841', '01901', '03060', '19103', '19801', '97201', '98660', '63101', '62201', '66101', '64101'].map((z) => E.areaRent(z, 2).place.state), ['DC', 'VA', 'MD', 'GA', 'SC', 'MA', 'NH', 'PA', 'DE', 'OR', 'WA', 'MO', 'IL', 'KS', 'MO']);
eq('zip 90210 is California, 10001 New York, 00601 Puerto Rico, 96813 Hawaii', ['90210', '10001', '00601', '96813'].map((z) => E.areaRent(z, 2).place.state), ['CA', 'NY', 'PR', 'HI']);
eq('Orleans Parish, LA and Kenai Peninsula Borough, AK', ['Orleans Parish, LA', 'Kenai Peninsula Borough, AK'].map((w) => [E.areaRent(w, 2).place.countyLabel, E.areaRent(w, 2).hud.limitFrom, E.areaRent(w, 2).census.level]), [['Orleans Parish, LA', 'area', 'county'], ['Kenai Peninsula Borough, AK', 'area', 'county']]);
eq('New England county from its towns (Middlesex County, MA -> Boston metro)', [E.areaRent('Middlesex County, MA', 2).hud.fmrAreaShort, E.areaRent('Middlesex County, MA', 2).census.level], ['Boston, MA-NH metro', 'county']);
eq('county name in several states, none Georgia: asks for the state', [E.areaRent('Middlesex County', 2).ok, E.areaRent('Middlesex County', 2).missing], [false, 'More than one state has a Middlesex County. Add the state, like "Middlesex County, MA".']);
eq('county name in several states including Georgia: Georgia assumed', [E.areaRent('Washington County', 3).place.countyLabel, E.areaRent('Washington County', 3).place.assumedState], ['Washington County, GA', true]);
eq('Connecticut counties are planning regions now', E.areaRent('Hartford County, CT', 2).missing, 'HUD and the Census list no Hartford County in Connecticut.');
yes('every HUD ZIP gets a state', (() => { const s = raw('hud-fy27-safmr.txt'); const zs = [...new Set(s.split('\n').filter((l) => /^\d+\|\d+,/.test(l)).flatMap((l) => l.split(':')[1].split(' ')))]; const miss = zs.filter((z) => !E.areaRent(z, 2).place.state); return zs.length > 38000 && miss.length === 0; })());
yes('every Census county row is reachable by its name and state', (() => { const st = Object.fromEntries(Object.entries({ AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', DE: '10', DC: '11', FL: '12', GA: '13', HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21', LA: '22', ME: '23', MD: '24', MA: '25', MI: '26', MN: '27', MS: '28', MO: '29', MT: '30', NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36', NC: '37', ND: '38', OH: '39', OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48', UT: '49', VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56' }).map(([k, v]) => [v, k])); const rows = raw('census-acs5-2024-b25031-us.txt').split('\n').filter((l) => /^\d{5}\|.* (County|Parish|Borough)\|/.test(l) && st[l.slice(0, 2)]); const miss = rows.filter((l) => { const f = l.split('|'); return E.areaRent(f[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ', ' + st[f[0].slice(0, 2)], 2).place.fips !== f[0]; }); if (miss.length) console.log(miss.slice(0, 5)); return rows.length > 2900 && miss.length === 0; })());
// assets: area-only (AS2 h.area), typed street with a zip, the State box, beds from h.info
const area = E.parseArea('31405'), a1 = { addr: E.areaAssetName(area, 'single'), area: Object.assign({}, area, { name: E.areaAssetName(area, 'single') }), info: { beds: 3 } };
eq('area-only asset', pick(E.areaRent(a1)), ['GA', 3, 2110, 'zip', 2185, 1710, 'zip']);
eq('street typed later wins when it has a zip', pick(E.areaRent(Object.assign({}, a1, { addr: '1 Bay St, Savannah, GA 31401' }))).slice(0, 3), ['GA', 3, E.areaRent('31401', 3).hud.limit]);
eq('street without a zip keeps the area', pick(E.areaRent(Object.assign({}, a1, { addr: '1 Bay St' }))), pick(E.areaRent(a1)));
eq('State box used when nothing names a state', pick(E.areaRent({ addr: 'Oak duplex', state: 'FL', info: {} }, 2)), ['FL', 2, null, null, null, 1664, 'state']);
eq('asset beds from info, and a passed bed count wins', [E.areaRent({ addr: '30101', info: { beds: 2 } }).beds, E.areaRent({ addr: '30101', info: { beds: 2 } }, 4).beds], [2, 4]);
// a zip that HUD lists in two areas gives the lowest limit and the range
const two = Array.from({ length: 2000 }, (_, i) => String(30000 + i)).map((z) => E.areaRent(z, 3)).filter((r) => r.hud && r.hud.zipAreas > 1);
yes('zips in two HUD areas exist and limit = lowest', two.length > 0 && two.every((r) => r.hud.limit === r.hud.zipLow && r.hud.zipLow <= r.hud.zipHigh), String(two.length));
// pure: no stored field, the asset is not changed
const h0 = { addr: 'Home in 30101', area: Object.assign({}, E.parseArea('30101'), { name: 'Home in 30101' }), info: { beds: 3 }, rent: 2250 }, before = JSON.stringify(h0);
E.areaRent(h0);
eq('areaRent does not change the asset', JSON.stringify(h0), before);

// ---- screen text, built by the real app functions with the real engine ----
const src = (f) => fs.readFileSync(path.join(root, 'prototype/v4/src/app', f), 'utf8');
const fnText = (text, name) => { const i = text.indexOf('  function ' + name + '('); const j = text.indexOf('\n  }\n', i); if (i < 0 || j < 0) throw new Error('no ' + name); return text.slice(i, j + 4); };
const fmt = fnText(src('25-format.js').replace('  /* ---------- formatting ---------- */\n', '  function __fmt() {\n') + '\n  }\n', '__fmt'); // not used; $f is defined below exactly as 25-format.js has it
const $fSrc = /  const num = [\s\S]*?\n  const \$s/.exec(src('25-format.js'))[0].replace(/\n  const \$s$/, '');
const escSrc = /  const esc = \([\s\S]*?;\n/.exec(src('35-info-popover.js'))[0];
const card = new Function('E', $fSrc + escSrc + fnText(src('60-asset-editor.js'), 'areaRentsCard') + 'return areaRentsCard;')(E);
const deckSrc = fnText(src('86-asset-flow.js'), 'afRentBox');
const deck = (inp, chip, kind) => new Function('E', 'AF', 'afKind', $fSrc + escSrc + deckSrc + 'return afRentBox;')(E, { inp, chip }, () => kind);
void fmt;
// asset page card
const c1 = card({ addr: '4231 Wexford Downs Way, Acworth, GA 30101', info: { beds: 4 }, rent: 2250 }, false, null);
yes('card: title', c1.includes('Area rents, 4 beds in zip code 30101'), c1);
yes('card: Section 8 limit', c1.includes('Section 8 limit (HUD FY2027)</span><b data-testid="arent-hud">$2,660/mo'), c1);
yes('card: metro FMR row', c1.includes('HUD rent for the Atlanta, GA metro area</span><b data-testid="arent-fmr">$2,493/mo'), c1);
yes('card: Census row', c1.includes('Census median rent, zip code 30101</span><b data-testid="arent-acs">$2,181/mo'), c1);
yes('card: comparison below', c1.includes('Your rent of $2,250 is $410 below the Section 8 limit.'), c1);
const c2 = card({ addr: 'Home in 30101', area: Object.assign({}, E.parseArea('30101'), { name: 'Home in 30101' }), rent: 2400 }, false, null);
yes('card: beds not set note + above comparison', c2.includes('Shown for 3 beds: the beds are not set on this home.') && c2.includes('$160 above the Section 8 limit, so a voucher would not cover all of it'), c2);
const c3 = card({ addr: 'Duplex', state: 'TX', rent: 3000 }, true, { rentUnit: 1500 });
yes('card: multi per unit, Texas state median only', c3.includes('Area rents, 2 beds per unit in Texas') && c3.includes('Shown for a 2-bed unit.') && c3.includes('$1,395/mo') && !c3.includes('arent-hud') && c3.includes('HUD Section 8 limits need a zip code or county.'), c3);
eq('card: nothing for an address with no area', card({ addr: '7 Maple Ct', rent: 2000 }, false, null), '');
// Add deck rent box
const d1 = deck({ 'addr:0': '30101' }, {}, 'single')({ id: 'rent' });
yes('deck: 4 beds default, both chips fill rent:0', d1.includes('Area rents for 4 beds in zip code 30101: Census median $2,181, 2020-2024; Section 8 limit $2,660, HUD FY2027.') && d1.includes('data-dkuse="rent:0" data-v="2181"') && d1.includes('data-dkuse="rent:0" data-v="2660"'), d1);
const d2 = deck({ 'addr:0': 'Cobb County, GA' }, { home0: '2' }, 'single')({ id: 'rent' });
yes('deck: county, 2 beds chip', d2.includes('Area rents for 2 beds in Cobb County, GA: Census median $1,712, 2020-2024; Section 8 limit $1,762, HUD FY2027.'), d2);
const d3 = deck({ 'addr:0': 'Georgia' }, {}, 'multi')({ id: 'unitmix' });
yes('deck: multi unit rent, state', d3.includes('(per unit, shown for 2 beds) in Georgia: Census median $1,326, 2020-2024.') && d3.includes('data-dkuse="unitmix:0" data-v="1326"') && !d3.includes('dk-arent-hud'), d3);
const d4 = deck({ 'addr:0': '30260' }, {}, 'single')({ id: 'rent' });
yes('deck: Census from a fallback level says which', /Census median \$[\d,]+ \((zip code 30260|Georgia)\)|Census median \$[\d,]+, 2020/.test(d4), d4);
eq('deck: not on other cards or kinds', [deck({ 'addr:0': '30101' }, {}, 'single')({ id: 'price' }), deck({ 'addr:0': '30101' }, {}, 'commercial')({ id: 'rent' }), deck({ 'addr:0': '7 Maple Ct' }, {}, 'single')({ id: 'rent' })], ['', '', '']);
// the click that fills the box is wired
yes('deck: data-dkuse click handler', /t\.closest\('\[data-dkuse\]'\)\)\) \{ AF\.inp\[n\.dataset\.dkuse\] = n\.dataset\.v; render\(\); return; \}/.test(src('86-asset-flow.js')));

console.log((bad ? 'FAIL ' : 'ok ') + (n - bad) + '/' + n + ' AS1 area rent checks');
process.exit(bad ? 1 : 0);

// Screen checks for the build session (Playwright, file:// prototype/v4/index.html, 320 and 390 px, light and dark):
//  1 Add deck, single home, address "30101", Beds 4 -> the rent card shows "Area rents for 4 beds in zip code 30101" and two chips; tapping "Use the Census median, $2,181" puts 2181 in Monthly rent; Add saves rent 2181.
//  2 Add deck, multi-family 2 units, address "Cobb County, GA" -> the rent-per-unit card shows the box; the Section 8 chip fills the unit rent.
//  3 Asset page of the planned asset "4231 Wexford Downs Way, Acworth, GA 30101" -> card data-testid=asset-area-rents with arent-hud $2,660, arent-fmr $2,493, arent-acs $2,181 (beds 4) and the comparison line.
//  4 Asset page of "7 Maple Ct" (no area) -> no asset-area-rents card; no page errors; the card fits at 320 px without sideways scroll.
