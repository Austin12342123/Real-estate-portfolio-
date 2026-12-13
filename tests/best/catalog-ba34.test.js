/* BA3 + BA4: the commercial and business catalog data (src/engine/91d-best-commercial.js, 91e-best-business.js).
   Run: npx vitest run tests/best */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const all = E.BEST_CATALOG, comm = all.filter((x) => x.cat === 'commercial'), biz = all.filter((x) => x.cat === 'business');
const band = (p) => (p < 500000 ? 0 : p < 1000000 ? 1 : p < 3000000 ? 2 : p < 10000000 ? 3 : 4);
const industry = (x) => x.id.replace(/^bc-biz-/, '').replace(/-[^-]+$/, '').replace(/-(kc|indy|boise|phoenix|dallas|tampa|columbus|atlanta|charlotte|denver|nashville|memphis|raleigh|slc|minneapolis|lasvegas|nash)$/, '');
describe('BA3 + BA4 catalog data', () => {
  it('has at least 50 commercial and 50 business entries (including the existing ones)', () => {
    expect(comm.length).toBeGreaterThanOrEqual(50);
    expect(biz.length).toBeGreaterThanOrEqual(50);
  });
  it('ids are unique across the whole catalog and the examples, start with bc-, and entries are marked not real with provenance', () => {
    const ids = new Set(E.EXAMPLES.map((x) => x.id));
    all.forEach((x) => {
      expect(x.id).toMatch(/^bc-[a-z0-9-]+$/); expect(ids.has(x.id)).toBe(false); ids.add(x.id);
      expect(x.prov.real).toBe(false); expect(['curated', 'scanned', 'generated']).toContain(x.prov.kind);
      expect(x.prov.source.length).toBeGreaterThan(10); expect(x.prov.date).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(x.note).toMatch(/typical, not a quote/i);
      if (x.prov.kind === 'scanned') expect(x.prov.source).toMatch(/https?:\/\/(www\.)?(bizbuysell|loopnet|crexi|gfdata|sba|cbre|bls|census|irs)\./);
    });
  });
  it('every new entry builds through the Add path with finite numbers', () => {
    comm.concat(biz).forEach((x) => {
      const m = E.exampleMetrics(E.seedPlan(), x);
      [m.price, m.rent, m.cash, m.cf, m.noi, m.pay, m.loan, m.cap].forEach((v) => expect(Number.isFinite(v)).toBe(true));
      expect(m.price).toBeGreaterThan(0); expect(m.cash).toBeGreaterThan(0);
      expect(E.loanById(x.loanId)).toBeTruthy();
      const S = E.seedPlan(), h = E.bestAsset(x); E.register(S, h); S.houses.push(h);
      expect(h.type).toBe(x.type); expect(h.status).not.toBe('owned');
      [h.price, h.rent, h.dp].forEach((v) => expect(Number.isFinite(+v)).toBe(true));
      expect(Number.isFinite(E.planR(S).horizon.nw)).toBe(true);
    });
  });
  it('commercial: >= 10 regions, >= 4 price bands, >= 3 loan types, the main property types, cap rates and lease shares plausible', () => {
    expect(new Set(comm.map((x) => x.region).filter(Boolean)).size).toBeGreaterThanOrEqual(10);
    expect(new Set(comm.map((x) => band(x.f.price))).size).toBeGreaterThanOrEqual(4);
    expect(new Set(comm.map((x) => x.loanId)).size).toBeGreaterThanOrEqual(3);
    const txt = comm.map((x) => x.name.toLowerCase()).join('|');
    ['office', 'strip', 'industrial|warehouse', 'storage', 'mixed', 'medical', 'single-tenant|nnn'].forEach((k) => expect(new RegExp(k).test(txt)).toBe(true));
    comm.forEach((x) => {
      const m = E.exampleMetrics(E.seedPlan(), x);
      expect(m.cap).toBeGreaterThan(4.5); expect(m.cap).toBeLessThan(11);
      expect(x.f.nnn).toBeGreaterThanOrEqual(0); expect(x.f.nnn).toBeLessThanOrEqual(100);
      if (x.capBand) { expect(m.cap).toBeGreaterThanOrEqual(x.capBand[0]); expect(m.cap).toBeLessThanOrEqual(x.capBand[1]); }
      if (x.loanId === 'sba504') expect(x.name + x.note).toMatch(/owner|operate/i); /* SBA 504 needs owner-occupancy */
    });
  });
  it('business: >= 15 industries, >= 4 price bands from $50k to $10M+, SBA 7(a) and seller note loans, hands-off and owner-operated', () => {
    const inds = new Set(biz.map(industry));
    expect(inds.size).toBeGreaterThanOrEqual(15);
    expect(new Set(biz.map((x) => band(x.f.price))).size).toBeGreaterThanOrEqual(4);
    expect(Math.min(...biz.map((x) => x.f.price))).toBeLessThanOrEqual(60000);
    expect(Math.max(...biz.map((x) => x.f.price))).toBeGreaterThanOrEqual(10000000);
    const loans = new Set(biz.map((x) => x.loanId));
    ['sba7a', 'sellerb'].forEach((l) => expect(loans.has(l)).toBe(true));
    expect(new Set(comm.concat(biz).map((x) => x.loanId)).size).toBeGreaterThanOrEqual(3);
    expect(biz.some((x) => x.handsOff)).toBe(true); expect(biz.some((x) => x.handsOff === false)).toBe(true);
  });
  it('business: multiples inside their band, manager percent only for hands-off entries and equal to the MF2 size rule, SBA 7(a) loans within the $5M cap', () => {
    biz.forEach((x) => {
      const m = E.exampleMetrics(E.seedPlan(), x);
      if (x.multRange) { expect(m.mult).toBeGreaterThanOrEqual(x.multRange[0]); expect(m.mult).toBeLessThanOrEqual(x.multRange[1]); }
      expect(m.margin).toBeGreaterThan(0); expect(m.margin).toBeLessThan(80);
      expect(Math.abs(x.f.rent - (x.f.revenue * x.f.margin) / 100)).toBeLessThan(Math.max(5, x.f.rent * 0.01)); /* rent = owner earnings (SDE) per month */
      if (x.handsOff === true) { expect(x.f.managerPct).toBe(E.managerFeeSizePct(x.f.revenue)); expect(x.f.mgmtSrc).toBe('size'); }
      if (x.handsOff === false) { expect(x.f.managerPct).toBeUndefined(); expect(x.f.mgmtSrc).toBeUndefined(); }
      if (x.loanId === 'sba7a') expect(m.loan).toBeLessThanOrEqual(5e6);
      if (x.f.managerPct != null) expect(x.f.managerPct / 100 * x.f.revenue).toBeLessThan(x.f.rent); /* manager pay stays below owner earnings */
    });
  });
});
