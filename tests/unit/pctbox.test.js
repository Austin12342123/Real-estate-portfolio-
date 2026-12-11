import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E } = fx;
const ctx = { price: 300000, rent: 2400, units: 4, wage: 20 };
const cv = (p, t, c = ctx) => E.pctToDollars(p, t, c);
describe('D4-21 percent typed in a dollar box', () => {
  it('down payment 20% of a 300,000 price = 60,000, live text and note say so', () => {
    const r = cv('h.a.down', '20%');
    expect(r.ok).toBe(true); expect(r.v).toBe(60000);
    expect(r.live).toBe('20% of the price = $60,000');
    expect(r.note).toMatch(/Converted from 20% of the price \(\$300,000\)/);
    expect(r.note).toMatch(/fixed at today's price; it does not follow later price changes/);
  });
  it('closing, capex, repairs-like fields use the price; spaces, $ and commas are tolerated', () => {
    expect(cv('h.a.capex', ' 2.5 % ').v).toBe(7500);
    expect(cv('a.add.closing', '3%').v).toBe(9000);
    expect(cv('x.capex', '10%').v).toBe(30000);
    expect(cv('h.a.down', '1,0%').ok).toBe(true);
  });
  it('property tax and insurance are yearly rates of the price, stored per month', () => {
    const r = cv('h.a.tax', '1.2%'); expect(r.v).toBe(300); expect(r.live).toBe('1.2% of the price a year = $300 a month');
    expect(cv('h.a.ins', '0.5%').v).toBe(125);
  });
  it('other owner costs use the rent, the reserve uses the price per unit a year, tips use the wage, a.add.mgr the rent', () => {
    expect(cv('h.a.mfOther', '10%').v).toBe(240);
    expect(cv('h.a.mfRes', '1%').v).toBe(750);
    expect(cv('j.j1.tips', '15%').v).toBe(3);
    expect(cv('a.add.mgr', '8%').v).toBe(192);
  });
  it('a field with no base explains itself and converts nothing', () => {
    for (const p of ['p.cash', 'h.a.rent', 'h.a.price', 'o.x.amount', 'j.j1.gross']) {
      const r = cv(p, '20%'); expect(r.ok).toBe(false); expect(r.reason).toBe('nobase');
      expect(r.live).toBe('There is nothing to take a percent of here, type dollars');
    }
  });
  it('no price yet: asks for it, never stores 0', () => {
    const r = cv('h.a.down', '20%', { price: 0 }); expect(r.ok).toBe(false); expect(r.live).toMatch(/Set the price first/);
  });
  it('math or two percents are not a percent', () => {
    expect(cv('h.a.down', '10%+5%').ok).toBe(false); expect(cv('h.a.down', '-5%').ok).toBe(false);
  });
});
