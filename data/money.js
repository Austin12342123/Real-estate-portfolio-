/* Money accounts and transfers (card MONEY1). Browser global RepData.money, or require() in node.
   Austin (Dec 13, his words as recorded in his main chat): "the user should be able to have multiple accounts that can be completely separate. The user should be able to
   send funds from one account to another" ... "records only for now but this application needs to be able to represent real bank transfers in the future".

   WHAT THIS IS TODAY: a ledger of the person's own money accounts (Personal, Trust, Business, Other) and the transfers they record between them. Records only:
   nothing here moves real money, and nothing here is read by the plan (engine.js), so no plan number changes when an account or a transfer is added.
   WHERE IT LIVES: one storage key, 'rep-v4-money', never inside a portfolio. Loading a saved portfolio, a migration or a backup restore cannot replace it. The key starts
   with rep-v4, so the two-portfolio switcher (profiles.js) and sign-in (accounts.js) give each account its own copy.

   READY FOR A BANK (what a real connection changes, see prototype/agents/playbook/money-accounts.md):
     account.source 'manual' | 'bank', account.bank = null | { provider, institution, mask, externalId, balance, balanceAt }
     transfer.source 'manual' | 'bank', transfer.status 'recorded' (manual) | 'pending' | 'posted' | 'failed' (bank), transfer.bankRef = null | the bank's id
   A bank provider only has to implement PROVIDER_API (connect, accounts, transactions, send) in its own file; linkBank() and mergeBank() below already turn its answers
   into the same records the page shows. A bank-linked account's balance is the bank's balance; bank records cannot be edited or deleted here.

   Pure functions over a ledger object M; the only I/O is load/save on the storage object they are given. Every change returns { ok, reason } and leaves M untouched
   when ok is false. Dates are 'YYYY-MM-DD' strings; amounts are dollars rounded to cents. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepData = Object.assign(root.RepData || {}, { money: api });
})(typeof self !== 'undefined' ? self : this, function () {
  const KEY = 'rep-v4-money',
    V = 1,
    MAXNAME = 40,
    MAXMEMO = 120,
    MAXAMT = 1e10,
    OUTSIDE = 'outside'; /* a transfer end that is not one of your accounts (a paycheck in, a bill out, a lender) */
  const KINDS = {
    personal: { label: 'Personal', note: 'Your own checking or savings.' },
    trust: { label: 'Trust', note: 'The trust that buys and holds your properties.' },
    business: { label: 'Business', note: 'An LLC or business account.' },
    other: { label: 'Other', note: 'Any other account you keep apart.' },
  };
  const STATUS = { recorded: 'Recorded', pending: 'Pending at the bank', posted: 'Posted by the bank', failed: 'Failed at the bank' };
  /* the four calls a bank provider must answer (Promise-based). Nothing implements them yet; see bank below. */
  const PROVIDER_API = ['connect', 'accounts', 'transactions', 'send'];
  const bank = {
    available: false,
    reason: 'Bank connection is not set up yet. Your accounts and transfers are records you keep yourself.',
    connect: () => Promise.resolve({ ok: false, reason: bank.reason }),
    accounts: () => Promise.resolve({ ok: false, reason: bank.reason }),
    transactions: () => Promise.resolve({ ok: false, reason: bank.reason }),
    send: () => Promise.resolve({ ok: false, reason: bank.reason }),
  };

  const cents = (n) => Math.round(+n * 100) / 100;
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  const today = (d) => {
    const t = d instanceof Date ? d : new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  };
  const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n).trim();
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(cents(n)).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n % 1) > 0.004 ? 2 : 0, maximumFractionDigits: 2 });
  const fresh = () => ({ v: V, seq: 1, accounts: [], transfers: [], picks: {} });

  /* a stored ledger, made safe: unknown fields are dropped, bad rows are left out (never invented), ids kept */
  function norm(o) {
    const M = fresh();
    if (!o || typeof o !== 'object') return M;
    const ids = {};
    (Array.isArray(o.accounts) ? o.accounts : []).forEach((a) => {
      if (!a || typeof a.id !== 'string' || !a.id || ids[a.id] || a.id === OUTSIDE) return;
      const name = clean(a.name, MAXNAME);
      if (!name) return;
      ids[a.id] = 1;
      const b = a.bank && typeof a.bank === 'object' ? a.bank : null;
      M.accounts.push({
        id: a.id,
        name,
        kind: KINDS[a.kind] ? a.kind : 'other',
        opening: isFinite(+a.opening) ? cents(+a.opening) : 0,
        openedAt: isDate(a.openedAt) ? a.openedAt : '2000-01-01',
        closedAt: isDate(a.closedAt) ? a.closedAt : null,
        source: a.source === 'bank' && b ? 'bank' : 'manual',
        bank: b
          ? { provider: clean(b.provider, 40), institution: clean(b.institution, 60), mask: clean(b.mask, 8), externalId: clean(b.externalId, 120), balance: isFinite(+b.balance) && b.balance !== null ? cents(+b.balance) : null, balanceAt: isDate(b.balanceAt) ? b.balanceAt : null }
          : null,
      });
    });
    const tids = {};
    (Array.isArray(o.transfers) ? o.transfers : []).forEach((t) => {
      if (!t || typeof t.id !== 'string' || !t.id || tids[t.id]) return;
      const from = t.from === OUTSIDE || ids[t.from] ? t.from : null,
        to = t.to === OUTSIDE || ids[t.to] ? t.to : null;
      if (!from || !to || from === to || (from === OUTSIDE && to === OUTSIDE)) return;
      if (!isDate(t.date) || !(+t.amount > 0)) return;
      tids[t.id] = 1;
      M.transfers.push({
        id: t.id,
        date: t.date,
        from,
        to,
        amount: cents(+t.amount),
        memo: clean(t.memo, MAXMEMO),
        source: t.source === 'bank' ? 'bank' : 'manual',
        status: STATUS[t.status] ? t.status : 'recorded',
        bankRef: t.bankRef == null ? null : clean(t.bankRef, 120),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt.slice(0, 30) : '',
      });
    });
    if (o.picks && typeof o.picks === 'object')
      Object.keys(o.picks).forEach((k) => {
        if (typeof k === 'string' && k.length <= 120 && ids[o.picks[k]]) M.picks[k] = o.picks[k];
      });
    const n = Math.max(0, ...M.accounts.concat(M.transfers).map((x) => +(String(x.id).match(/-(\d+)$/) || [0, 0])[1] || 0));
    M.seq = Math.max(isFinite(+o.seq) ? Math.floor(+o.seq) : 1, n + 1);
    return M;
  }
  function load(ls) {
    try {
      const s = ls.getItem(KEY);
      return s ? norm(JSON.parse(s)) : fresh();
    } catch (e) {
      return fresh();
    }
  }
  /* writes and reads back: false when the write failed or did not stick */
  function save(ls, M) {
    try {
      const js = JSON.stringify(Object.assign({ v: V }, M));
      ls.setItem(KEY, js);
      return ls.getItem(KEY) === js;
    } catch (e) {
      return false;
    }
  }
  const copy = (M) => JSON.parse(JSON.stringify(M));
  const acc = (M, id) => M.accounts.find((a) => a.id === id) || null;
  const nameOf = (M, id) => (id === OUTSIDE ? 'Outside your accounts' : (acc(M, id) || { name: 'A removed account' }).name);
  const isBank = (a) => !!(a && a.source === 'bank' && a.bank && a.bank.balance !== null && isFinite(a.bank.balance));
  /* transfers that count toward a manual account's balance, oldest first (bank-linked accounts use the bank's balance) */
  const sorted = (M) => M.transfers.slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.createdAt || '') < (y.createdAt || '') ? -1 : 1));
  const counts = (t) => t.status !== 'failed';
  /* balance of one account on a date (default: everything recorded) */
  function balanceOf(M, id, asOf) {
    const a = acc(M, id);
    if (!a) return 0;
    if (isBank(a)) return a.bank.balance;
    if (asOf && asOf < a.openedAt) return 0;
    let b = a.opening;
    M.transfers.forEach((t) => {
      if (!counts(t) || (asOf && t.date > asOf)) return;
      if (t.from === id) b -= t.amount;
      if (t.to === id) b += t.amount;
    });
    return cents(b);
  }
  const balances = (M, asOf) => Object.fromEntries(M.accounts.map((a) => [a.id, balanceOf(M, a.id, asOf)]));
  /* the lowest running balance of each manual account across its history (a record that would make one go below zero is refused) */
  function lowest(M) {
    const run = {},
      low = {};
    M.accounts.forEach((a) => {
      if (isBank(a)) return;
      run[a.id] = a.opening;
      low[a.id] = { amount: a.opening, date: a.openedAt };
    });
    sorted(M).forEach((t) => {
      if (!counts(t)) return;
      [
        [t.from, -t.amount],
        [t.to, t.amount],
      ].forEach(([id, d]) => {
        if (!(id in run)) return;
        run[id] = cents(run[id] + d);
        if (run[id] < low[id].amount) low[id] = { amount: run[id], date: t.date };
      });
    });
    return low;
  }
  function overdrawn(M) {
    const low = lowest(M);
    const id = Object.keys(low).find((k) => low[k].amount < -0.004);
    return id ? { id, amount: low[id].amount, date: low[id].date } : null;
  }
  const odReason = (M, od) => nameOf(M, od.id) + ' would go below zero (' + money(od.amount) + ' on ' + od.date + '). Record the money coming in first, or use a smaller amount.';
  /* run a change on a copy; keep it only when nothing goes below zero */
  function commit(M, fn) {
    const C = copy(M);
    const r = fn(C);
    if (r && r.ok === false) return r;
    const od = overdrawn(C);
    if (od) return { ok: false, reason: odReason(C, od) };
    Object.keys(M).forEach((k) => delete M[k]);
    Object.assign(M, C);
    return Object.assign({ ok: true }, r || {});
  }
  const nextId = (M, p) => p + '-' + M.seq++;
  const amountErr = (n) => (!isFinite(n) || !(n > 0) ? 'Type an amount above $0.' : n > MAXAMT ? 'That amount is too large.' : '');
  function nameErr(M, name, except) {
    if (!name) return 'Give the account a name.';
    if (M.accounts.some((a) => a.id !== except && !a.closedAt && a.name.toLowerCase() === name.toLowerCase())) return 'You already have an open account called ' + name + '.';
    return '';
  }

  /* --- accounts --- */
  function addAccount(M, o, now) {
    o = o || {};
    const name = clean(o.name, MAXNAME),
      kind = KINDS[o.kind] ? o.kind : 'other',
      opening = o.opening === '' || o.opening == null ? 0 : +o.opening,
      openedAt = o.openedAt || today(now);
    const e = nameErr(M, name);
    if (e) return { ok: false, reason: e };
    if (!isFinite(opening) || opening < 0) return { ok: false, reason: 'The starting balance must be $0 or more.' };
    if (opening > MAXAMT) return { ok: false, reason: 'That starting balance is too large.' };
    if (!isDate(openedAt)) return { ok: false, reason: 'Pick the date the starting balance is from.' };
    if (openedAt > today(now)) return { ok: false, reason: 'The starting balance date cannot be in the future.' };
    return commit(M, (C) => {
      const a = { id: nextId(C, 'acc'), name, kind, opening: cents(opening), openedAt, closedAt: null, source: 'manual', bank: null };
      C.accounts.push(a);
      return { id: a.id };
    });
  }
  /* name, kind, starting balance or its date. A bank-linked account keeps its name from the bank only until renamed; its balance is the bank's. */
  function editAccount(M, id, o, now) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    o = o || {};
    return commit(M, (C) => {
      const b = acc(C, id);
      if ('name' in o) {
        const name = clean(o.name, MAXNAME),
          e = nameErr(C, name, id);
        if (e) return { ok: false, reason: e };
        b.name = name;
      }
      if ('kind' in o) b.kind = KINDS[o.kind] ? o.kind : b.kind;
      if ('opening' in o) {
        if (isBank(b)) return { ok: false, reason: 'This account’s balance comes from your bank.' };
        const v = o.opening === '' ? 0 : +o.opening;
        if (!isFinite(v) || v < 0) return { ok: false, reason: 'The starting balance must be $0 or more.' };
        if (v > MAXAMT) return { ok: false, reason: 'That starting balance is too large.' };
        b.opening = cents(v);
      }
      if ('openedAt' in o) {
        if (!isDate(o.openedAt)) return { ok: false, reason: 'Pick the date the starting balance is from.' };
        if (o.openedAt > today(now)) return { ok: false, reason: 'The starting balance date cannot be in the future.' };
        const first = C.transfers.filter((t) => t.from === id || t.to === id).map((t) => t.date).sort()[0];
        if (first && o.openedAt > first) return { ok: false, reason: 'A transfer on ' + first + ' is before that date. The starting balance has to come first.' };
        b.openedAt = o.openedAt;
      }
    });
  }
  /* an account with no transfers is removed; one with history is closed (kept for its records) and only when its balance is $0 */
  function removeAccount(M, id, now) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    const used = M.transfers.some((t) => t.from === id || t.to === id);
    if (!used)
      return commit(M, (C) => {
        C.accounts = C.accounts.filter((x) => x.id !== id);
        Object.keys(C.picks).forEach((k) => C.picks[k] === id && delete C.picks[k]);
        return { removed: true };
      });
    const bal = balanceOf(M, id);
    if (Math.abs(bal) > 0.004) return { ok: false, reason: a.name + ' still holds ' + money(bal) + '. Move it to another account first, then close it.' };
    return commit(M, (C) => {
      acc(C, id).closedAt = today(now);
      Object.keys(C.picks).forEach((k) => C.picks[k] === id && delete C.picks[k]);
      return { closed: true };
    });
  }
  function reopenAccount(M, id) {
    const a = acc(M, id);
    if (!a || !a.closedAt) return { ok: false, reason: 'That account is not closed.' };
    const e = nameErr(M, a.name, id);
    if (e) return { ok: false, reason: e };
    return commit(M, (C) => {
      acc(C, id).closedAt = null;
    });
  }

  /* --- transfers (manual records) --- */
  function addTransfer(M, o, now) {
    o = o || {};
    const from = o.from,
      to = o.to,
      amount = +o.amount,
      date = o.date || today(now),
      memo = clean(o.memo, MAXMEMO);
    const af = from === OUTSIDE ? null : acc(M, from),
      at = to === OUTSIDE ? null : acc(M, to);
    if (!(from === OUTSIDE || af) || !(to === OUTSIDE || at)) return { ok: false, reason: 'Pick where the money comes from and where it goes.' };
    if (from === to) return { ok: false, reason: 'Pick two different accounts.' };
    if (from === OUTSIDE && to === OUTSIDE) return { ok: false, reason: 'At least one side has to be one of your accounts.' };
    const ae = amountErr(amount);
    if (ae) return { ok: false, reason: ae };
    if (!isDate(date)) return { ok: false, reason: 'Pick the date of the transfer.' };
    if (date > today(now)) return { ok: false, reason: 'Records are for money already moved, so the date cannot be in the future.' };
    for (const a of [af, at])
      if (a) {
        if (a.closedAt) return { ok: false, reason: a.name + ' is closed. Reopen it first.' };
        if (date < a.openedAt) return { ok: false, reason: a.name + '’s starting balance is from ' + a.openedAt + '. Pick that date or later.' };
        if (isBank(a)) return { ok: false, reason: a.name + ' is connected to your bank, so its transfers come from the bank.' };
      }
    return commit(M, (C) => {
      const t = { id: nextId(C, 'tr'), date, from, to, amount: cents(amount), memo, source: 'manual', status: 'recorded', bankRef: null, createdAt: (now instanceof Date ? now : new Date()).toISOString() };
      C.transfers.push(t);
      return { id: t.id };
    });
  }
  function removeTransfer(M, id) {
    const t = M.transfers.find((x) => x.id === id);
    if (!t) return { ok: false, reason: 'That transfer is gone.' };
    if (t.source === 'bank') return { ok: false, reason: 'This transfer came from your bank, so it stays.' };
    return commit(M, (C) => {
      C.transfers = C.transfers.filter((x) => x.id !== id);
    });
  }
  /* one account's history, newest first, with the balance after each line */
  function history(M, id) {
    const a = acc(M, id);
    if (!a) return [];
    let b = a.opening;
    const rows = [];
    sorted(M).forEach((t) => {
      if (t.from !== id && t.to !== id) return;
      const d = t.to === id ? t.amount : -t.amount;
      if (counts(t)) b = cents(b + d);
      rows.push({ id: t.id, date: t.date, amount: d, other: nameOf(M, t.to === id ? t.from : t.to), otherId: t.to === id ? t.from : t.to, memo: t.memo, status: t.status, source: t.source, after: isBank(a) ? null : b });
    });
    return rows.reverse();
  }
  /* totals for the page: every open account, by kind */
  function summary(M) {
    const open = M.accounts.filter((a) => !a.closedAt),
      bal = balances(M),
      byKind = {};
    open.forEach((a) => (byKind[a.kind] = cents((byKind[a.kind] || 0) + bal[a.id])));
    return { total: cents(open.reduce((s, a) => s + bal[a.id], 0)), byKind, open: open.length, closed: M.accounts.length - open.length, transfers: M.transfers.length, bal };
  }

  /* --- the plan's planned transfers (Refinances' moves) --- a pick says which account a planned move goes into or passes through.
     Picks are kept by a stable key (pickKeys); the amounts and dates stay the plan's, so they follow every plan edit. A move whose account was closed or removed has no pick. */
  const PICKABLE = { 'refi-cash': 'into', 'line-draw': 'through' };
  function setPick(M, moveId, accountId) {
    /* moveId = the key withPicks gives a move */
    if (typeof moveId !== 'string' || !moveId || moveId.length > 120) return { ok: false, reason: 'That planned transfer is gone.' };
    if (accountId == null || accountId === '') {
      delete M.picks[moveId];
      return { ok: true };
    }
    const a = acc(M, accountId);
    if (!a || a.closedAt) return { ok: false, reason: 'Pick one of your open accounts.' };
    M.picks[moveId] = accountId;
    return { ok: true };
  }
  /* a pick's key: the move's kind and the asset it belongs to (plus a count when one asset has several of that kind), NOT the move id. A move id carries its month, which
     is counted from today, so it changes every calendar month and with every plan edit; the key stays put. */
  function pickKeys(moves) {
    const n = {};
    return (moves || []).map((m) => {
      const k = m.kind + ':' + m.assetId;
      n[k] = (n[k] || 0) + 1;
      return n[k] > 1 ? k + ':' + n[k] : k;
    });
  }
  /* the moves with .key, .account and .accountName set from the picks (copies; the moves passed in are not changed) */
  function withPicks(M, moves) {
    const keys = pickKeys(moves);
    return (moves || []).map((m, i) => {
      const id = PICKABLE[m.kind] ? M.picks[keys[i]] : null,
        a = id ? acc(M, id) : null;
      return Object.assign({}, m, { key: keys[i], account: a && !a.closedAt ? a.id : null, pickable: !!PICKABLE[m.kind], accountName: a && !a.closedAt ? a.name : '' });
    });
  }

  /* --- bank connection (later): pure merges of what a provider returns. Not used by the page until a provider exists. ---
     linkBank: mark an account as connected. info = { provider, institution, mask, externalId, balance, balanceAt } */
  function linkBank(M, id, info) {
    const a = acc(M, id);
    if (!a) return { ok: false, reason: 'That account is gone.' };
    if (!info || !info.provider || !info.externalId) return { ok: false, reason: 'The bank did not say which account this is.' };
    if (M.accounts.some((x) => x.id !== id && x.bank && x.bank.provider === info.provider && x.bank.externalId === info.externalId)) return { ok: false, reason: 'That bank account is already connected to another account here.' };
    a.source = 'bank';
    a.bank = { provider: clean(info.provider, 40), institution: clean(info.institution, 60), mask: clean(info.mask, 8), externalId: clean(info.externalId, 120), balance: isFinite(+info.balance) && info.balance !== null ? cents(+info.balance) : null, balanceAt: isDate(info.balanceAt) ? info.balanceAt : null };
    return { ok: true };
  }
  /* mergeBank: a provider snapshot for one connected account. snap = { balance, balanceAt, transactions: [{ ref, date, amount (+ in, - out), memo, pending, failed, counterpartExternalId }] }
     Each transaction becomes (or updates) one transfer keyed by bankRef. A counterpart that is another connected account of yours makes it a transfer between your accounts
     (recorded once, from either side); anything else is from or to Outside. Manual records are never touched. */
  function mergeBank(M, id, snap) {
    const a = acc(M, id);
    if (!a || a.source !== 'bank' || !a.bank) return { ok: false, reason: 'That account is not connected to a bank.' };
    if (!snap || typeof snap !== 'object') return { ok: false, reason: 'The bank sent nothing.' };
    let added = 0,
      updated = 0;
    if (isFinite(+snap.balance) && snap.balance !== null) a.bank.balance = cents(+snap.balance);
    if (isDate(snap.balanceAt)) a.bank.balanceAt = snap.balanceAt;
    (Array.isArray(snap.transactions) ? snap.transactions : []).forEach((x) => {
      if (!x || !x.ref || !isDate(x.date) || !isFinite(+x.amount) || +x.amount === 0) return;
      const ref = a.bank.provider + ':' + clean(x.ref, 100),
        other = x.counterpartExternalId ? M.accounts.find((y) => y.bank && y.bank.provider === a.bank.provider && y.bank.externalId === x.counterpartExternalId) : null,
        oid = other ? other.id : OUTSIDE,
        inflow = +x.amount > 0,
        status = x.failed ? 'failed' : x.pending ? 'pending' : 'posted';
      /* the other side of an internal move may already be in the ledger (from that account's own snapshot) */
      const t =
        M.transfers.find((y) => y.bankRef === ref) ||
        (other && M.transfers.find((y) => y.source === 'bank' && y.date === x.date && y.amount === cents(Math.abs(+x.amount)) && ((inflow && y.from === oid && y.to === id) || (!inflow && y.from === id && y.to === oid))));
      if (t) {
        if (!(status === 'pending' && t.status !== 'pending')) t.status = status; /* a posted or failed move never goes back to pending */
        updated++;
        return;
      }
      M.transfers.push({ id: nextId(M, 'tr'), date: x.date, from: inflow ? oid : id, to: inflow ? id : oid, amount: cents(Math.abs(+x.amount)), memo: clean(x.memo, MAXMEMO), source: 'bank', status, bankRef: ref, createdAt: new Date().toISOString() });
      added++;
    });
    return { ok: true, added, updated };
  }

  return {
    KEY, V, KINDS, STATUS, OUTSIDE, MAXNAME, MAXMEMO, PICKABLE, PROVIDER_API, bank,
    fresh, norm, load, save, today, isDate, money,
    acc, nameOf, balanceOf, balances, history, summary, overdrawn,
    addAccount, editAccount, removeAccount, reopenAccount, addTransfer, removeTransfer,
    setPick, withPicks, pickKeys, linkBank, mergeBank,
  };
});
