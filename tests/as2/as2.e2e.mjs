// AS2 e2e (Playwright, file:// against prototype/v4/index.html) at 320 and 390 px:
//  1 the deck's address card takes "Cobb County, GA" -> saved as "Home in Cobb County, GA" with h.area; asset page shows the Zillow card
//  2 a pasted Zillow link becomes the address (same input node, focus kept) and the link is saved as listingUrl
//  3 Copy for any AI puts the typed facts on the clipboard; a fenced AI reply pasted back fills price/rent/tax/beds
//  4 a shared listing (index.html?text=...&url=...) opens the deck on the address card with the address filled
//  5 the classic form takes a zip code alone -> "Home in 30101"
//  6 Import screen reads a fenced AI reply; an invalid text still says where it is wrong (JD7 behaviour kept)
// PW_DIR=$(npm root -g) node tests/as2/as2.e2e.mjs   (exit 1 on failure; AS2_SCHEME=dark for dark mode)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire((process.env.PW_DIR || path.dirname(fileURLToPath(import.meta.url))) + '/');
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../prototype/v4');
const URL0 = 'file://' + root + '/index.html';
let bad = 0;
const ok = (name, cond, info = '') => { if (!cond) bad++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' ' + info)); };
const b = await chromium.launch();
const store = (p) => p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); try { const v = JSON.parse(localStorage.getItem(k)); if (v && Array.isArray(v.houses)) return v; } catch (e) {} } return window.__app && window.__app.state; }); // the portfolio lives in IndexedDB; the app's live state is the saved state
async function fresh(w) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, colorScheme: process.env.AS2_SCHEME || 'light' /* INT2: AS2_SCHEME=dark */, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL0);
  await p.waitForTimeout(600);
  return { p, ctx, errs };
}
async function toAddr(p) {
  await p.evaluate(() => { location.hash = '#add'; });
  await p.waitForTimeout(250);
  await p.click('[data-testid=dk-open]');
  await p.waitForTimeout(200);
  if (await p.locator('[data-dkpick="Single-family home"]').count()) { await p.click('[data-dkpick="Single-family home"]'); await p.waitForTimeout(400); }
  if (await p.locator('[data-dkpick="Planning to buy"]').count()) { await p.click('[data-dkpick="Planning to buy"]'); await p.waitForTimeout(400); }
  return p.locator('#dkcard').getAttribute('data-card');
}
async function toReview(p) { for (let n = 0; n < 40 && !(await p.locator('[data-dksave]').count()); n++) { await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await p.waitForTimeout(60); } }
for (const w of [320, 390, 820]) { /* INT2: 820 (tablet) added */
  // 1 area only
  { const { p, ctx, errs } = await fresh(w);
    ok(w + ' deck reaches the address card', (await toAddr(p)) === 'addr');
    await p.fill('[data-dkf="addr:0"]', 'Cobb County, GA');
    await p.waitForTimeout(100);
    const note = await p.locator('[data-testid=dk-area-note]').innerText().catch(() => '');
    ok(w + ' area note', /Area only: Cobb County, Georgia/.test(note) && /Home in Cobb County, GA/.test(note), note);
    const href = await p.locator('[data-testid=dk-zillow]').getAttribute('href');
    ok(w + ' zillow link', href === 'https://www.zillow.com/homes/Cobb-County,-GA_rb/', href);
    ok(w + ' zillow link opens a new tab safely', (await p.locator('[data-testid=dk-zillow]').getAttribute('target')) === '_blank' && /noopener/.test(await p.locator('[data-testid=dk-zillow]').getAttribute('rel')));
    await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await p.waitForTimeout(80);
    await toReview(p);
    for (const [c, v] of [['price', '250000'], ['rent', '2100']]) { await p.click('[data-dkjump="' + c + '"]'); await p.waitForTimeout(120); await p.fill('[data-dkf="' + c + ':0"]', v); await toReview(p); }
    ok(w + ' review title', /Home in Cobb County, GA is ready/.test(await p.locator('#dkcard h3').first().innerText()));
    await p.click('[data-dksave]'); await p.waitForTimeout(300);
    const a = (await store(p)).houses.slice(-1)[0];
    ok(w + ' saved name + area', a.addr === 'Home in Cobb County, GA' && a.area && a.area.kind === 'county' && a.area.state === 'GA' && a.price === 250000 && a.rent === 2100, JSON.stringify([a.addr, a.area, a.price, a.rent]));
    const zc = await p.locator('[data-testid=asset-zillow-link]').getAttribute('href').catch(() => null);
    ok(w + ' asset page Zillow card', zc === 'https://www.zillow.com/homes/Cobb-County,-GA_rb/', zc);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    ok(w + ' no sideways scroll on the asset page', sw);
    ok(w + ' no page errors (1)', !errs.length, errs.join(' | '));
    await ctx.close(); }
  // 2 + 3 link, copy for any AI, reply
  { const { p, ctx, errs } = await fresh(w);
    await toAddr(p);
    const inp = p.locator('[data-dkf="addr:0"]');
    await inp.click();
    const h0 = await inp.elementHandle();
    await p.keyboard.insertText('Check out this home I found on Zillow. https://www.zillow.com/homedetails/4231-Wexford-Downs-Way-Acworth-GA-30101/14456789_zpid/?utm_source=share');
    await p.waitForTimeout(100);
    ok(w + ' link -> address', (await inp.inputValue()) === '4231 Wexford Downs Way, Acworth, GA 30101', await inp.inputValue());
    ok(w + ' same input node keeps focus', await p.evaluate((el) => el.isConnected && document.activeElement === el, h0));
    ok(w + ' listing link button', (await p.locator('[data-testid=dk-zillow]').getAttribute('href')) === 'https://www.zillow.com/homedetails/4231-Wexford-Downs-Way-Acworth-GA-30101/14456789_zpid/');
    await p.click('[data-testid=dk-ai-copy]'); await p.waitForTimeout(200);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    const shown = await p.locator('[data-testid=dk-ai-text]').inputValue().catch(() => '');
    const txt = clip || shown;
    ok(w + ' copy for any AI', /Listing link: https:\/\/www\.zillow\.com\/homedetails\/4231/.test(txt) && /house-listing\/1/.test(txt), (await p.locator('[data-testid=dk-ai-msg]').innerText().catch(() => '')) + ' ' + txt.slice(0, 80));
    await p.click('[data-testid=dk-reply-open]'); await p.waitForTimeout(100);
    const reply = 'Here is the file:\n```json\n' + JSON.stringify({ schema: 'house-listing/1', listingUrl: 'https://www.zillow.com/homedetails/4231-Wexford-Downs-Way-Acworth-GA-30101/14456789_zpid/', address: '4231 Wexford Downs Way, Acworth, GA 30101', price: { value: 315000, source: 'listing' }, rentMonthly: { value: 2400, source: 'estimate', note: 'Zestimate' }, taxAnnual: { value: 3600, source: 'listing' }, insuranceAnnual: { value: null, source: 'missing' }, hoaMonthly: { value: 0, source: 'listing' }, info: { beds: 4, baths: 2.5, sqft: 2100, yearBuilt: 1999 } }, null, 2) + '\n```\nAnything else?';
    await p.fill('[data-testid=dk-reply]', reply);
    await p.click('[data-testid=dk-reply-read]'); await p.waitForTimeout(150);
    const msg = await p.locator('[data-testid=dk-reply-msg]').innerText().catch(() => '');
    ok(w + ' reply filled', /price/.test(msg) && /rent/.test(msg) && /estimated monthly rent/.test(msg), msg);
    await p.click('[data-testid=dk-ft] [data-dknav="1"]'); await p.waitForTimeout(80);
    await toReview(p);
    await p.click('[data-dksave]'); await p.waitForTimeout(300);
    const a = (await store(p)).houses.slice(-1)[0];
    ok(w + ' saved from reply', a.addr === '4231 Wexford Downs Way, Acworth, GA 30101' && a.price === 315000 && a.rent === 2400 && a.tax === 300 && a.hoa === 0 && a.info.beds === 4 && a.info.baths === 2.5 && a.info.sqft === 2100 && /14456789_zpid/.test(a.listingUrl) && !a.area, JSON.stringify([a.addr, a.price, a.rent, a.tax, a.hoa, a.info, a.listingUrl]));
    ok(w + ' no page errors (2)', !errs.length, errs.join(' | '));
    await ctx.close(); }
}
// 4 share target
{ const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL0 + '?title=Zillow&text=' + encodeURIComponent('Check out this home I found on Zillow.') + '&url=' + encodeURIComponent('https://www.zillow.com/homedetails/12-Pine-Dr-Powder-Springs-GA-30127/3_zpid/'));
  await p.waitForTimeout(700);
  ok('share-in opens the address card', (await p.locator('#dkcard').getAttribute('data-card').catch(() => '')) === 'addr');
  ok('share-in address', (await p.locator('[data-dkf="addr:0"]').inputValue().catch(() => '')) === '12 Pine Dr, Powder Springs, GA 30127');
  ok('share-in cleans the address bar', !/text=/.test(p.url()) && /#add$/.test(p.url()), p.url());
  await p.goto(URL0 + '#share?text=' + encodeURIComponent('30144'));
  await p.reload(); await p.waitForTimeout(700);
  ok('#share link with an area', /Home in 30144/.test(await p.locator('[data-testid=dk-area-note]').innerText().catch(() => '')));
  ok('no page errors (share)', !errs.length, errs.join(' | '));
  await ctx.close(); }
// 5 classic form + 6 import
{ const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL0); await p.waitForTimeout(600);
  await p.evaluate(() => { location.hash = '#add'; }); await p.waitForTimeout(250);
  const typeIn = async (s, v) => { await p.click(s); await p.keyboard.press('Control+A'); await p.keyboard.insertText(v); };
  await typeIn('[data-testid=add-name]', '30101'); await typeIn('[data-testid=add-price]', '240000'); await typeIn('[data-testid=add-rent]', '2000');
  await p.keyboard.press('Tab'); await p.waitForTimeout(100);
  await p.click('[data-testid=confirm-add]'); await p.waitForTimeout(300);
  const a = (await store(p)).houses.slice(-1)[0];
  ok('classic form zip only', a.addr === 'Home in 30101' && a.area && a.area.zip === '30101' && a.price === 240000, JSON.stringify([a.addr, a.area, a.price]));
  await p.evaluate(() => { location.hash = '#import-new'; }); await p.waitForTimeout(250);
  await p.fill('[data-listing-text]', 'Sure!\n```json\n{"schema":"house-listing/1","address":"9 Elm St, Macon, GA 31201","price":{"value":180000,"source":"listing"}}\n```');
  await p.click('[data-read-listing]'); await p.waitForTimeout(150);
  ok('import reads a fenced reply', await p.locator('[data-testid=import-preview]').count() === 1);
  await p.fill('[data-listing-text]', '{\n  "schema": "house-listing/1",\n  "price": { "value": abc }\n}');
  await p.click('[data-read-listing]'); await p.waitForTimeout(150);
  ok('import still says where invalid JSON is wrong', /Line 3/.test(await p.locator('[data-testid=import-error]').innerText().catch(() => '')));
  ok('no page errors (classic/import)', !errs.length, errs.join(' | '));
  await ctx.close(); }
await b.close();
console.log(bad ? 'FAIL ' + bad : 'PASS AS2 e2e');
process.exit(bad ? 1 : 0);
