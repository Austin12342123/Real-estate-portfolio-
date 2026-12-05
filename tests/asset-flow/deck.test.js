// @vitest-environment node
// jsdom tap tests for the Add deck basics, against the real app (prototype/v4/index.html). The 162-test port is its own card.
import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM, ResourceLoader } from 'jsdom';
import path from 'path';
import fs from 'fs';
const idx = path.resolve(__dirname, '../../prototype/v4/index.html');
const dir = path.dirname(idx);
class Loader extends ResourceLoader { fetch(url) { const f = path.join(dir, new URL(url).pathname); return Promise.resolve(fs.existsSync(f) ? fs.readFileSync(f) : Buffer.from('')); } }
const html = () => fs.readFileSync(idx, 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let w, d;
const $ = (s) => d.querySelector(s);
const tap = async (s, ms = 30) => { const el = typeof s === 'string' ? $(s) : s; el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(ms); };
const count = () => $('[data-testid=dk-count]').textContent.replace(/\s+/g, ' ');
beforeEach(async () => {
  const dom = new JSDOM(html(), { runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'http://localhost/', beforeParse(win) { win.Element.prototype.scrollIntoView = () => {}; win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
  w = dom.window; d = w.document;
  await wait(700);
});
describe('Add deck (tap tests)', { timeout: 30000 }, () => { // long tap flows: the 5 s default times out when the machine is busy
  it('main page: category shows the summary, Add an asset and View assets above the asset rows (rows stay)', async () => {
    await tap('[data-coll="cat-house"]');
    expect($('[data-testid=dk-add-house]')).toBeTruthy();
    expect($('[data-testid=view-house]')).toBeTruthy();
    expect($('[data-testid=cat-sum-house]')).toBeTruthy();
    expect(d.querySelectorAll('[data-testid=cat-house] [data-testid=ledger-row]').length).toBeGreaterThan(0);
  });
  it('+ Add an asset opens the deck at card 1 and a pick auto-advances after 260 ms', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    expect(count()).toMatch(/^1 of /);
    await tap('[data-dkpick="Single-family home"]', 400);
    expect(count()).toMatch(/^2 of /);
  });
  it('commercial starts with the type fixed (no type card)', async () => {
    await tap('[data-coll="cat-commercial"]');
    await tap('[data-testid=dk-add-commercial]');
    expect($('#dkcard').dataset.card).toBe('status');
  });
  it('footer shows Skip while empty and Next once an input has a value', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    expect($('[data-testid=dk-ft] [data-dknav="1"]').textContent).toBe('Skip');
    const i = $('[data-dkf="addr:0"]');
    i.value = '1 Test St';
    i.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect($('[data-testid=dk-ft] [data-dknav="1"]').textContent).toMatch(/Next/);
  });
  it('live strip appears after the price card with an engine cash flow', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    await tap('[data-testid=dk-ft] [data-dknav="1"]');
    await tap('[data-testid=dk-ft] [data-dknav="1"]');
    expect($('[data-testid=dk-strip]').textContent).toMatch(/Cash flow/);
    const i = $('[data-dkf="price:0"]');
    i.value = '250000';
    i.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect($('[data-testid=dk-strip]').textContent).toMatch(/\/mo/);
  });
  it('Real page + Add owned opens the deck with status owned', async () => {
    await tap('[data-testid=tab-real]');
    await tap('[data-testid=add-owned]');
    await tap('[data-testid=dk-open]');
    await tap('[data-dkpick="Multi-family"]', 400);
    await tap('[data-dkpick="2 (duplex)"]', 400);
    for (let n = 0; n < 40 && !$('[data-dksave]'); n++) await tap('[data-testid=dk-ft] [data-dknav="1"]', 5);
    expect($('#dkcard').textContent).toMatch(/Yes, I own it/);
  });

  /* ---- AF1 vs main's newer systems ---- */
  const typeIn = (id, v) => { const i = $('[data-dkf="' + id + '"]'); i.value = v; i.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const toReview = async () => { for (let n = 0; n < 40 && !$('[data-dksave]'); n++) await tap('[data-testid=dk-ft] [data-dknav="1"]', 5); };
  it('Add is refused until address, price and rent are typed (E.addMissing), and says what is missing', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    await toReview();
    const before = w.location.hash;
    await tap('[data-dksave]');
    expect(w.location.hash).toBe(before);
    expect($('[data-testid=add-missing]').textContent).toMatch(/Address or name, Price, Rent \/ month/);
  });
  it('a percent out of range is shown and blocks Add (E.rangeCheck), never clamped', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    typeIn('addr:0', '1 Test St');
    for (let n = 0; n < 20 && !$('[data-dkf="dp:0"]'); n++) { if ($('[data-dkf="price:0"]')) typeIn('price:0', '250000'); if ($('[data-dkf="rent:0"]')) typeIn('rent:0', '2000'); await tap('[data-testid=dk-ft] [data-dknav="1"]', 5); }
    typeIn('dp:0', '150');
    expect($('[data-dklive]').textContent).toMatch(/Down payment is 0 to 100%/);
  });
  it('manager left blank is 0% and the asset page says so (MF1); DSCR in the deck is the engine one (E.dscrOf)', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    typeIn('addr:0', '2 Test St');
    for (let n = 0; n < 40 && !$('[data-dksave]'); n++) { if ($('[data-dkf="price:0"]')) typeIn('price:0', '250000'); if ($('[data-dkf="rent:0"]')) typeIn('rent:0', '2000'); await tap('[data-testid=dk-ft] [data-dknav="1"]', 5); }
    const m = /DSCR ([0-9.]+)/.exec($('#dkcard').textContent);
    expect($('#dkcard').textContent).toMatch(/Blank: 0% for now/);
    await tap('[data-dksave]', 300);
    expect(w.location.hash).toMatch(/^#house-/);
    await tap('[data-coll="rent"]'); /* the income section holds the manager-fee note */
    expect($('[data-testid=mf-blank]')).toBeTruthy();
    expect($('[data-testid=mf-blank]').textContent).toMatch(/Manager fee is 0% because you left it blank/);
    expect(m).toBeTruthy();
    const pg = /DSCR ([0-9.]+) = rent/.exec($('#app').textContent); /* the asset page prints E.dscrOf's own line */
    expect(pg && pg[1]).toBe(m[1]);
  });
  it('More loan types lists the engine loans beyond the short list', async () => {
    await tap('[data-coll="cat-house"]');
    await tap('[data-testid=dk-add-house]');
    await tap('[data-dkpick="Single-family home"]', 400);
    await tap('[data-dkpick="Planning to buy"]', 400);
    for (let n = 0; n < 20 && !$('[data-dkpick="Conventional 30-year"]'); n++) { if ($('[data-dkf="price:0"]')) typeIn('price:0', '250000'); await tap('[data-testid=dk-ft] [data-dknav="1"]', 5); }
    expect($('[data-dkpick="VA loan (you live there)"]')).toBeNull();
    await tap('[data-testid=dk-more-loans]');
    expect($('[data-dkpick="VA loan (you live there)"]')).toBeTruthy();
    expect($('[data-testid=dk-more-loans]')).toBeNull();
  });
});
