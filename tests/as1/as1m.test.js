/* AS1 merged into v119: the branch's own node checks under vitest, plus the merge's changes (Connecticut planning regions can be typed; ZIP rows are searched on demand, not all parsed on the first asset page).
   npx vitest run tests/as1 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const root = path.resolve(__dirname, '../..');
const E = createRequire(__filename)(path.join(root, 'prototype/v4/engine.js'));
const raw = (f) => fs.readFileSync(path.join(root, 'prototype/area-rents/raw', f), 'utf8').replace(/\r/g, '').split('\n');

describe('AS1 area rents', () => {
  it("the branch's 53 checks pass", () => {
    expect(execFileSync('node', [path.join(root, 'tests/as1/area-rents.test.mjs')], { encoding: 'utf8' })).toMatch(/ok 53\/53/);
  }, 60000);

  it('Connecticut is counted by planning region: each of the nine can be typed and gives HUD and Census numbers', () => {
    const rows = raw('census-acs5-2024-b25031-us.txt').filter((l) => /^09\d{3}\|.*Planning Region\|/.test(l)).map((l) => l.split('|'));
    expect(rows.length).toBe(9);
    for (const f of rows) {
      for (const w of [f[1] + ', CT', f[1].toLowerCase() + ', connecticut', f[1]]) {
        const r = E.areaRent(w, 2);
        expect([w, r.place.fips, r.place.countyLabel, r.census.median, r.census.level, r.hud.limitFrom]).toEqual([w, f[0], f[1] + ', CT', +f[5], 'county', 'area']);
      }
    }
    expect(E.parseArea('Capitol Planning Region, CT')).toMatchObject({ kind: 'county', county: 'Capitol Planning Region', state: 'CT' });
  });

  it('a name with "planning region" inside an address stays an address', () => {
    expect(E.parseArea('12 Planning Region Rd, Hartford, CT 06103').kind).toBe('address');
  });

  it('every HUD ZIP gives the lowest limit of the lines it is on, and every Census ZIP its own median', () => {
    const lim = {};
    raw('hud-fy27-safmr.txt').filter((l) => /^\d+\|\d+(,\d+){4}:/.test(l)).forEach((l) => {
      const [h, z] = l.split(':'), v = +h.split('|')[1].split(',')[3] * 10;
      z.split(' ').forEach((k) => (lim[k] = Math.min(lim[k] || Infinity, v)));
    });
    const zips = Object.keys(lim);
    expect(zips.length).toBe(38601);
    const bad = zips.filter((_, i) => i % 37 === 0).filter((z) => { const r = E.areaRent({ kind: 'zip', zip: z, label: z, state: 'GA', stateName: 'Georgia' }, 3); return r.hud.limit !== lim[z]; });
    expect(bad).toEqual([]);
    const acs = raw('census-acs5-2024-b25031-us.txt').filter((l) => /^\d{5}\|\d*\|/.test(l)).filter((_, i) => i % 41 === 0).map((l) => l.split('|')).filter((f) => f[5]);
    expect(acs.length).toBeGreaterThan(300);
    expect(acs.filter((f) => { const c = E.areaRent({ kind: 'zip', zip: f[0], label: f[0], state: 'GA', stateName: 'Georgia' }, 3).census; return c.level !== 'zip' || c.median !== +f[5]; })).toEqual([]);
  }, 60000);

  it('a real asset (it carries its own kind: single / multi) is read by its address, not taken for a typed area (E-AS1M-1)', () => {
    const S = E.seedPlan(), h = S.houses.find((x) => x.id === 'lostcreek');
    expect(h.kind).toBe('single');
    const r = E.areaRent(h);
    expect([r.ok, r.place.zip, r.hud && r.hud.limitFrom, r.census && r.census.level]).toEqual([true, '30088', 'zip', 'zip']);
    const m = E.newAsset('house', 'mfDscr', Object.assign({ fresh: true, kind: 'multi', units: 4 }, E.mfDefaults(4, false)));
    m.addr = '10 Oak St, Macon, GA 31201';
    expect(E.areaRent(m, 2).place.zip).toBe('31201');
  });

  it('says the source and the year of both numbers', () => {
    const r = E.areaRent('30101', 3);
    expect([r.hud.year, r.census.years]).toEqual(['FY2027', '2020-2024']);
  });
});
