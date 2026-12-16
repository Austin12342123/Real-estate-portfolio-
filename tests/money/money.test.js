/* MONEY1 unit tests: separate money accounts and recorded transfers (data/money.js, global RepData.money).
   Austin (Dec 13): "multiple accounts that can be completely separate ... send funds from one account to another" ... "records only for now but this application needs
   to be able to represent real bank transfers in the future". Run: npx vitest run tests/money */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const MO = require('../../data/money.js');
const E = require(process.env.ENGINE_PATH || '../../prototype/v4/engine.js');
const NOW = new Date('2026-12-13T12:00:00');
const mkLS = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
/* Personal $5,000 and Trust $0, both from Dec 1 */
const two = () => {
  const M = MO.fresh();
  const p = MO.addAccount(M, { name: 'Personal', kind: 'personal', opening: 5000, openedAt: '2026-12-01' }, NOW);
  const t = MO.addAccount(M, { name: 'Trust', kind: 'trust', opening: 0, openedAt: '2026-12-01' }, NOW);
  return { M, p: p.id, t: t.id };
};

describe('accounts', () => {
  it('separate accounts keep separate balances', () => {
    const { M, p, t } = two();
    expect(MO.balanceOf(M, p)).toBe(5000);
    expect(MO.balanceOf(M, t)).toBe(0);
    expect(MO.summary(M).total).toBe(5000);
    expect(MO.summary(M).byKind).toEqual({ personal: 5000, trust: 0 });
  });
  it('names must be given and unique among open accounts; kinds fall back to Other', () => {
    const { M } = two();
    expect(MO.addAccount(M, { name: '  ' }, NOW).ok).toBe(false);
    expect(MO.addAccount(M, { name: 'personal' }, NOW).reason).toMatch(/already have/);
    const r = MO.addAccount(M, { name: 'Side LLC', kind: 'weird' }, NOW);
    expect(r.ok).toBe(true);
    expect(MO.acc(M, r.id).kind).toBe('other');
  });
  it('refuses a negative or future starting balance and changes nothing', () => {
    const { M } = two();
    const before = JSON.stringify(M);
    expect(MO.addAccount(M, { name: 'X', opening: -1 }, NOW).ok).toBe(false);
    expect(MO.addAccount(M, { name: 'X', openedAt: '2027-01-01' }, NOW).ok).toBe(false);
    expect(JSON.stringify(M)).toBe(before);
  });
});

describe('transfers (records)', () => {
  it('a transfer moves the amount from one account to the other and nowhere else', () => {
    const { M, p, t } = two();
    const r = MO.addTransfer(M, { from: p, to: t, amount: 1200.5, date: '2026-12-05', memo: 'down payment fund' }, NOW);
    expect(r.ok).toBe(true);
    expect(MO.balanceOf(M, p)).toBe(3799.5);
    expect(MO.balanceOf(M, t)).toBe(1200.5);
    expect(MO.summary(M).total).toBe(5000); /* moving money between your accounts does not change the total */
    const tr = M.transfers[0];
    expect(tr).toMatchObject({ source: 'manual', status: 'recorded', bankRef: null });
  });
  it('money from or to outside changes the total', () => {
    const { M, p } = two();
    expect(MO.addTransfer(M, { from: MO.OUTSIDE, to: p, amount: 3000, date: '2026-12-10' }, NOW).ok).toBe(true);
    expect(MO.summary(M).total).toBe(8000);
    expect(MO.addTransfer(M, { from: MO.OUTSIDE, to: MO.OUTSIDE, amount: 1 }, NOW).ok).toBe(false);
  });
  it('cannot overdraw an account, at any date in its history', () => {
    const { M, p, t } = two();
    expect(MO.addTransfer(M, { from: t, to: p, amount: 1, date: '2026-12-02' }, NOW).reason).toMatch(/below zero/);
    MO.addTransfer(M, { from: p, to: t, amount: 1000, date: '2026-12-10' }, NOW);
    /* back-dated spend from the trust before the money arrived */
    const r = MO.addTransfer(M, { from: t, to: MO.OUTSIDE, amount: 500, date: '2026-12-05' }, NOW);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Trust would go below zero/);
    expect(M.transfers.length).toBe(1);
  });
  it('removing an inflow that later spending relies on is refused', () => {
    const { M, p, t } = two();
    const a = MO.addTransfer(M, { from: p, to: t, amount: 1000, date: '2026-12-03' }, NOW);
    MO.addTransfer(M, { from: t, to: MO.OUTSIDE, amount: 800, date: '2026-12-04' }, NOW);
    expect(MO.removeTransfer(M, a.id).ok).toBe(false);
    expect(MO.balanceOf(M, t)).toBe(200);
  });
  it('rejects same account, zero, future dates, dates before the starting balance', () => {
    const { M, p, t } = two();
    expect(MO.addTransfer(M, { from: p, to: p, amount: 5 }, NOW).ok).toBe(false);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 0 }, NOW).ok).toBe(false);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 5, date: '2026-12-14' }, NOW).ok).toBe(false);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 5, date: '2026-11-30' }, NOW).reason).toMatch(/starting balance/);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 5, date: '2026-02-30' }, NOW).ok).toBe(false);
  });
  it('history is newest first with the running balance', () => {
    const { M, p, t } = two();
    MO.addTransfer(M, { from: p, to: t, amount: 100, date: '2026-12-02' }, NOW);
    MO.addTransfer(M, { from: t, to: p, amount: 40, date: '2026-12-03' }, NOW);
    const h = MO.history(M, t);
    expect(h.map((x) => [x.amount, x.after])).toEqual([
      [-40, 60],
      [100, 100],
    ]);
    expect(h[0].other).toBe('Personal');
  });
});

describe('closing and removing', () => {
  it('an unused account is removed; one with history closes only at $0 and keeps its records', () => {
    const { M, p, t } = two();
    const x = MO.addAccount(M, { name: 'Spare' }, NOW);
    expect(MO.removeAccount(M, x.id, NOW)).toMatchObject({ ok: true, removed: true });
    MO.addTransfer(M, { from: p, to: t, amount: 100, date: '2026-12-02' }, NOW);
    expect(MO.removeAccount(M, t, NOW).reason).toMatch(/still holds \$100/);
    MO.addTransfer(M, { from: t, to: p, amount: 100, date: '2026-12-03' }, NOW);
    expect(MO.removeAccount(M, t, NOW)).toMatchObject({ ok: true, closed: true });
    expect(MO.acc(M, t).closedAt).toBe('2026-12-13');
    expect(M.transfers.length).toBe(2);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 1, date: '2026-12-13' }, NOW).reason).toMatch(/closed/);
    expect(MO.reopenAccount(M, t).ok).toBe(true);
  });
  it('a starting balance change that would overdraw later history is refused', () => {
    const { M, p, t } = two();
    MO.addTransfer(M, { from: p, to: t, amount: 4000, date: '2026-12-02' }, NOW);
    expect(MO.editAccount(M, p, { opening: 1000 }, NOW).ok).toBe(false);
    expect(MO.editAccount(M, p, { opening: 4000 }, NOW).ok).toBe(true);
    expect(MO.balanceOf(M, p)).toBe(0);
    expect(MO.editAccount(M, p, { openedAt: '2026-12-05' }, NOW).reason).toMatch(/before that date/);
  });
});

describe('storage', () => {
  it('saves under its own key, outside any portfolio, and reads back the same', () => {
    const { M, p, t } = two();
    MO.addTransfer(M, { from: p, to: t, amount: 10, date: '2026-12-02' }, NOW);
    MO.setPick(M, 'refi-cash:a', t);
    const ls = mkLS();
    expect(MO.save(ls, M)).toBe(true);
    expect([...ls._m.keys()]).toEqual(['rep-v4-money']);
    const R = MO.load(ls);
    expect(R.accounts).toEqual(M.accounts);
    expect(R.transfers).toEqual(M.transfers);
    expect(R.picks).toEqual(M.picks);
    /* new ids never reuse an old one */
    const n = MO.addAccount(R, { name: 'Biz', kind: 'business' }, NOW);
    expect([p, t]).not.toContain(n.id);
  });
  it('a damaged or foreign value reads as an empty ledger; bad rows are left out, not invented', () => {
    const ls = mkLS();
    ls.setItem('rep-v4-money', '{oops');
    expect(MO.load(ls).accounts).toEqual([]);
    const M = MO.norm({ accounts: [{ id: 'acc-1', name: 'A' }, { id: 'acc-1', name: 'dup' }, { name: 'no id' }], transfers: [{ id: 'tr-1', from: 'acc-1', to: 'ghost', amount: 5, date: '2026-12-01' }, { id: 'tr-2', from: 'outside', to: 'acc-1', amount: -5, date: '2026-12-01' }], picks: { x: 'ghost' } });
    expect(M.accounts.map((a) => a.id)).toEqual(['acc-1']);
    expect(M.transfers).toEqual([]);
    expect(M.picks).toEqual({});
  });
});

describe('refinance moves (the Refinances page contract)', () => {
  const moves = [
    { id: 'refi-h1-30-cash', kind: 'refi-cash', assetId: 'h1', month: 30, amount: 20000, account: null },
    { id: 'refi-h1-30-payoff', kind: 'refi-payoff', assetId: 'h1', month: 30, amount: 90000, account: null },
    { id: 'line-h2-40', kind: 'line-draw', assetId: 'h2', month: 40, amount: 15000, account: null },
    { id: 'refi-h1-90-cash', kind: 'refi-cash', assetId: 'h1', month: 90, amount: 5000, account: null },
  ];
  it('cash-outs and line draws take an account pick; payoffs do not', () => {
    const { M, t } = two();
    const w0 = MO.withPicks(M, moves);
    expect(w0.map((m) => m.key)).toEqual(['refi-cash:h1', 'refi-payoff:h1', 'line-draw:h2', 'refi-cash:h1:2']);
    expect(MO.setPick(M, 'refi-cash:h1', t).ok).toBe(true);
    expect(MO.setPick(M, 'refi-payoff:h1', t).ok).toBe(true); /* stored, but not pickable, so ignored */
    const w = MO.withPicks(M, moves);
    expect(w.map((m) => [m.pickable, m.account])).toEqual([
      [true, t],
      [false, null],
      [true, null],
      [true, null],
    ]);
    expect(w[0].accountName).toBe('Trust');
    expect(moves[0].account).toBe(null); /* the plan's records are not changed */
  });
  it('a pick survives the month moving on (move ids carry months counted from today; the key does not)', () => {
    const { M, t } = two();
    MO.setPick(M, MO.withPicks(M, moves)[2].key, t);
    const next = moves.map((m) => Object.assign({}, m, { month: m.month - 1, id: m.id.replace(/\d+(?=(-cash|-payoff)?$)/, (x) => String(x - 1)) }));
    expect(next[2].id).toBe('line-h2-39');
    expect(MO.withPicks(M, next)[2].account).toBe(t);
  });
  it('a pick on a closed or removed account is dropped', () => {
    const { M, p } = two();
    const x = MO.addAccount(M, { name: 'Temp' }, NOW);
    MO.setPick(M, 'line-draw:h2', x.id);
    MO.removeAccount(M, x.id, NOW);
    expect(MO.withPicks(M, moves)[2].account).toBe(null);
    expect(MO.setPick(M, 'line-draw:h2', 'nope').ok).toBe(false);
    expect(MO.setPick(M, 'line-draw:h2', p).ok).toBe(true);
    expect(MO.setPick(M, 'line-draw:h2', '').ok).toBe(true);
    expect(M.picks['line-draw:h2']).toBe(undefined);
  });
  it('works on the real Refinances records of the seed plan', () => {
    const s = E.normalize(E.seed());
    const R = E.refiOverview(s);
    const { M, t } = two();
    const w = MO.withPicks(M, R.moves);
    expect(w.length).toBe(R.moves.length);
    const pk = w.filter((m) => m.pickable);
    expect(pk.length).toBeGreaterThan(0);
    expect(new Set(w.map((m) => m.key)).size).toBe(w.length); /* keys are unique */
    MO.setPick(M, pk[0].key, t);
    expect(MO.withPicks(M, R.moves).find((m) => m.key === pk[0].key).accountName).toBe('Trust');
  });
  it('the plan does not read the money ledger', () => {
    const s = E.normalize(E.seed());
    const a = JSON.stringify(E.finance(s));
    const { M } = two();
    MO.addTransfer(M, { from: MO.OUTSIDE, to: M.accounts[0].id, amount: 99999, date: '2026-12-05' }, NOW);
    expect(JSON.stringify(E.finance(E.normalize(E.seed())))).toBe(a);
    const fs = require('fs');
    const src = fs.readFileSync(require.resolve(process.env.ENGINE_PATH || '../../prototype/v4/engine.js'), 'utf8');
    expect(/rep-v4-money|RepData\.money/.test(src)).toBe(false);
  });
});

describe('ready for a bank', () => {
  it('nothing is connected today and the provider says so', async () => {
    expect(MO.bank.available).toBe(false);
    expect(MO.PROVIDER_API).toEqual(['connect', 'accounts', 'transactions', 'send']);
    for (const k of MO.PROVIDER_API) expect((await MO.bank[k]()).ok).toBe(false);
  });
  it('a linked account takes the bank balance; bank transactions become the same transfer records, once', () => {
    const { M, p, t } = two();
    expect(MO.linkBank(M, p, { provider: 'test', institution: 'First Bank', mask: '1234', externalId: 'ext-p', balance: 7000, balanceAt: '2026-12-12' }).ok).toBe(true);
    expect(MO.linkBank(M, t, { provider: 'test', externalId: 'ext-p' }).ok).toBe(false); /* one bank account, one link */
    MO.linkBank(M, t, { provider: 'test', externalId: 'ext-t', balance: 0, balanceAt: '2026-12-12' });
    expect(MO.balanceOf(M, p)).toBe(7000);
    const snapP = { balance: 6500, balanceAt: '2026-12-13', transactions: [{ ref: 'a1', date: '2026-12-13', amount: -500, memo: 'to trust', counterpartExternalId: 'ext-t', pending: true }, { ref: 'a2', date: '2026-12-11', amount: 250, memo: 'refund' }] };
    expect(MO.mergeBank(M, p, snapP)).toMatchObject({ ok: true, added: 2, updated: 0 });
    /* the trust's own snapshot reports the same move: matched, not doubled */
    expect(MO.mergeBank(M, t, { balance: 500, transactions: [{ ref: 'b1', date: '2026-12-13', amount: 500, counterpartExternalId: 'ext-p' }] })).toMatchObject({ added: 0, updated: 1 });
    expect(MO.mergeBank(M, p, snapP)).toMatchObject({ added: 0, updated: 2 });
    expect(M.transfers.length).toBe(2);
    const mv = M.transfers.find((x) => x.from === p && x.to === t);
    expect(mv).toMatchObject({ source: 'bank', amount: 500, status: 'posted' });
    expect(MO.balanceOf(M, p)).toBe(6500);
    expect(MO.removeTransfer(M, mv.id).ok).toBe(false);
    expect(MO.addTransfer(M, { from: p, to: t, amount: 1, date: '2026-12-13' }, NOW).reason).toMatch(/connected to your bank/);
    /* survives storage */
    const ls = mkLS();
    MO.save(ls, M);
    expect(MO.load(ls).accounts.find((a) => a.id === p).bank).toMatchObject({ institution: 'First Bank', mask: '1234', balance: 6500 });
  });
});
