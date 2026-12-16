// AS2 engine checks: area-only address, Zillow link, listing link (share-in), copy for any AI, AI reply extraction.
// node tests/as2/listing.test.mjs   (no installs; exit 1 on failure)
// npx vitest run tests/as2   (each check is one vitest test; INT2: before this the file had no suite and vitest reported it as failing)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const E = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../prototype/v4/engine.js'));
let bad = 0, n = 0;
const R = [];
const eq = (name, got, want) => { n++; R.push([name, got, want]); const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log('FAIL ' + name + ': ' + JSON.stringify(got) + ' (wanted ' + JSON.stringify(want) + ')'); } };
const pa = (t) => { const p = E.parseArea(t); return [p.kind, p.zip, p.county, p.city, p.state, p.short]; };
// worked examples from the plan
eq('zip', pa('30101'), ['zip', '30101', '', '', '', '30101']);
eq('zip+4', pa(' 30101-1234 '), ['zip', '30101', '', '', '', '30101']);
eq('zip words', pa('zip code 30144'), ['zip', '30144', '', '', '', '30144']);
eq('state code', pa('GA'), ['state', '', '', '', 'GA', 'Georgia']);
eq('state lower', pa('georgia'), ['state', '', '', '', 'GA', 'Georgia']);
eq('state two words', pa('new york'), ['state', '', '', '', 'NY', 'New York']);
eq('county code', pa('Cobb County, GA'), ['county', '', 'Cobb County', '', 'GA', 'Cobb County, GA']);
eq('county name', pa('cobb county georgia'), ['county', '', 'Cobb County', '', 'GA', 'Cobb County, GA']);
eq('county alone', pa('Cobb County'), ['county', '', 'Cobb County', '', '', 'Cobb County']);
eq('parish', pa('Orleans Parish, LA'), ['county', '', 'Orleans Parish', '', 'LA', 'Orleans Parish, LA']);
eq('city', pa('Acworth, GA'), ['city', '', '', 'Acworth', 'GA', 'Acworth, GA']);
eq('city two words', pa('kansas city, missouri'), ['city', '', '', 'Kansas City', 'MO', 'Kansas City, MO']);
// addresses and names stay as typed (existing behaviour)
eq('street', pa('7 Maple Ct, Acworth'), ['address', '', '', '', '', '7 Maple Ct, Acworth']);
eq('full address', pa('4231 Wexford Downs Way, Acworth, GA 30101'), ['address', '30101', '', '', 'GA', '4231 Wexford Downs Way, Acworth, GA 30101']);
eq('name', pa('Oak duplex'), ['address', '', '', '', '', 'Oak duplex']);
eq('name ending in a state code (no comma)', pa('Corner store PA'), ['address', '', '', '', '', 'Corner store PA']);
eq('empty', E.parseArea('  ').kind, 'empty');
eq('isAreaOnly', ['30101', 'GA', 'Cobb County', 'Acworth, GA', '7 Maple Ct', ''].map((t) => E.isAreaOnly(E.parseArea(t))), [true, true, true, true, false, false]);
eq('asset name zip', E.areaAssetName(E.parseArea('30101'), 'single'), 'Home in 30101');
eq('asset name county multi', E.areaAssetName(E.parseArea('Cobb County, GA'), 'multi'), 'Multi-family in Cobb County, GA');
eq('asset name business', E.areaAssetName(E.parseArea('texas'), 'business'), 'Business in Texas');
eq('asset name for an address is empty', E.areaAssetName(E.parseArea('7 Maple Ct'), 'single'), '');
// Zillow search links (location only)
eq('zillow county', E.zillowUrl({ text: 'Cobb County, GA' }), 'https://www.zillow.com/homes/Cobb-County,-GA_rb/');
eq('zillow zip', E.zillowUrl({ text: '30101' }), 'https://www.zillow.com/homes/30101_rb/');
eq('zillow state', E.zillowUrl({ text: 'ga' }), 'https://www.zillow.com/homes/Georgia_rb/');
eq('zillow address', E.zillowUrl({ text: '4231 Wexford Downs Way, Acworth, GA 30101' }), 'https://www.zillow.com/homes/4231-Wexford-Downs-Way,-Acworth,-GA-30101_rb/');
eq('zillow nothing', E.zillowUrl({ text: '' }), 'https://www.zillow.com/homes/');
eq('zillow rentals', E.zillowUrl({ text: '30101', rent: true }), 'https://www.zillow.com/homes/for_rent/30101_rb/');
eq('zillow escapes', E.zillowUrl({ text: 'A&B "St" #4?x' }), 'https://www.zillow.com/homes/A%26B-%22St%22-4-x_rb/');
eq('zillow listing kept', E.zillowUrl({ url: 'https://www.zillow.com/homedetails/x/1_zpid/', text: '30101' }), 'https://www.zillow.com/homedetails/x/1_zpid/');
eq('zillow never a non-zillow url', E.zillowUrl({ url: 'https://evil.example/zillow.com/', text: '30101' }), 'https://www.zillow.com/homes/30101_rb/');
// listing links pasted or shared in
const L = E.parseListingLink('Check out this home I found on Zillow. https://www.zillow.com/homedetails/4231-Wexford-Downs-Way-Acworth-GA-30101/14456789_zpid/?utm_source=share');
eq('zillow link addr', [L.site, L.zpid, L.addr, L.zip, L.state, L.url], ['zillow', '14456789', '4231 Wexford Downs Way, Acworth, GA 30101', '30101', 'GA', 'https://www.zillow.com/homedetails/4231-Wexford-Downs-Way-Acworth-GA-30101/14456789_zpid/']);
eq('zillow unit', E.parseListingLink('https://www.zillow.com/homedetails/55-Oak-St-APT-4-Marietta-GA-30060/2_zpid/').addr, '55 Oak St APT 4, Marietta, GA 30060');
eq('zillow two-word city', E.parseListingLink('https://zillow.com/homedetails/12-Pine-Dr-Powder-Springs-GA-30127/3_zpid').addr, '12 Pine Dr, Powder Springs, GA 30127');
eq('zillow no street word', E.parseListingLink('https://www.zillow.com/homedetails/100-Broadway-Nashville-TN-37201/4_zpid/').addr, '100 Broadway Nashville, TN 37201');
eq('redfin link', [E.parseListingLink('see https://www.redfin.com/GA/Acworth/1-A-St-30101/home/5).').site, E.parseListingLink('https://www.redfin.com/GA/Acworth/1-A-St-30101/home/5').addr], ['redfin', '']);
eq('no link', E.parseListingLink('4231 Wexford Downs Way'), null);
eq('javascript: is not a link', E.parseListingLink('javascript:alert(1)'), null);
// copy for any AI
const P = E.aiPrompt({ kind: 'single', addr: 'Cobb County, GA', beds: 4, baths: 2, price: 239000, rent: 2250, hoa: 0 });
eq('ai area line', /- Area: Cobb County, Georgia \(county\)/.test(P), true);
eq('ai facts', [/4 beds, 2 baths/.test(P), /Price: about \$239,000/.test(P), /Rent: about \$2,250 a month/.test(P), /No HOA/.test(P)], [true, true, true, true]);
eq('ai format', P.includes('"schema": "house-listing/1"') && P.includes('taxAnnual and insuranceAnnual are per YEAR'), true);
eq('ai fallback link', P.includes('https://www.zillow.com/homes/Cobb-County,-GA_rb/'), true);
eq('ai leaves blanks out', /Square feet|Built in|Insurance|Property tax/.test(P), false);
const P2 = E.aiPrompt({ kind: 'multi', units: 4 });
eq('ai nothing known', [/Multi-family building, 4 units/.test(P2), /Location: not picked yet/.test(P2), /area in the U\.S\. most likely/.test(P2)], [true, true, true]);
eq('ai listing link', E.aiPrompt({ url: 'https://www.zillow.com/homedetails/a/1_zpid/' }).includes('Open the listing link above'), true);
eq('ai not Claude-only', /Claude/.test(P + P2), false);
eq('import prompt unchanged start', E.listingPrompt().startsWith('Here is a Zillow listing: <PASTE THE LINK HERE'), true);
// AI replies
const J = '{"schema":"house-listing/1","address":"1 A St","price":{"value":200000}}';
eq('json bare', E.extractJson(J), J);
eq('json fenced', E.extractJson('Here you go:\n```json\n' + J + '\n```\nLet me know!'), J);
eq('json prose', E.extractJson('Sure! ' + J + ' Hope that helps.'), J);
eq('json broken', E.extractJson('{ "price": { "value": abc } }'), null);
eq('json none', E.extractJson('I cannot browse the web.'), null);
eq('fromListing on extracted', E.fromListing(JSON.parse(E.extractJson('```\n' + J + '\n```'))).ok, true);
if (process.env.VITEST) {
  const { describe, it, expect } = await import('vitest');
  describe('AS2 engine: area address, Zillow link, listing link, copy for any AI, AI reply', () => {
    it('has all ' + n + ' checks', () => expect(R.length).toBe(53));
    for (const [name, got, want] of R) it(name, () => expect(JSON.stringify(got)).toBe(JSON.stringify(want)));
  });
} else {
  console.log((bad ? 'FAIL ' : 'PASS ') + (n - bad) + '/' + n + ' AS2 engine checks');
  process.exit(bad ? 1 : 0);
}
