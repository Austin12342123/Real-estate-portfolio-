# Money accounts (MONEY1): what exists, and what a real bank connection changes

Austin (Dec 13, his words as recorded in his main chat): "the user should be able to have multiple accounts that can be completely separate. The user should be able to send funds from one account to another" ... "secure, all in one, finance/banking overview system. The user should be able to connect their bank accounts" ... "wait on this part of the app until later. Integrate everything else that would need to be included to make this work. In the future I should be able to connect a bank and the application should only require minimal changes" ... "records only for now but this application needs to be able to represent real bank transfers in the future".

Not to be confused with: sign-in accounts (ACC1a, Supabase, paused) or ACC2's two portfolios on one device ("Account 1 / Account 2").

## Today (records only)
- Ledger: `data/money.js` (global `RepData.money`, bundled into app.js by build.py). Pure functions + load/save on the storage object passed in.
- Storage: ONE key, `rep-v4-money`, never inside a portfolio (same rule as vehicles, `rep-v4-vehicles`). Saved/Load, migrations and backup restores cannot replace it; ACC2 and sign-in give each account its own copy because the key starts with `rep-v4`. No DATA_V bump (nothing in the portfolio changed).
- The plan (engine.js) never reads the ledger: no plan number changes when an account or a transfer is recorded (test: tests/money "the plan does not read the money ledger").
- Page `#money` (src/app/94b-money-page.js), opened from Finances (both views) and from Refinances. Kinds: Personal, Trust, Business, Other.
- Rules (defaults chosen, not asked): an account can never go below $0 at any date (a real bank refuses that too); no future-dated records; an account with history is closed (kept) and only at $0, an unused one is removed; Outside = anyone who is not one of your accounts; "Start with Personal and Trust" copies the Finances savings into Personal once (a typed starting figure, editable).
- Refinances: every cash-out (`refi-cash`) and line draw (`line-draw`) move takes an account pick. Picks are keyed by `kind:assetId` (plus `:2`, `:3` for a second one on the same asset), NOT by the move id, because move ids carry the month counted from today and change every calendar month. The amounts stay the plan's.

## Record shapes (stable; the bank connection fills the null fields)
```
account  { id, name, kind: personal|trust|business|other, opening, openedAt, closedAt,
           source: 'manual'|'bank', bank: null | { provider, institution, mask, externalId, balance, balanceAt } }
transfer { id, date, from: accountId|'outside', to: accountId|'outside', amount (> 0), memo,
           source: 'manual'|'bank', status: 'recorded'|'pending'|'posted'|'failed', bankRef: null|'<provider>:<ref>', createdAt }
picks    { '<kind>:<assetId>[:n]': accountId }
```

## What connecting a real bank needs (the "minimal changes")
1. A provider file (for example data/bank-<name>.js) that implements `RepData.money.PROVIDER_API`: `connect()`, `accounts()`, `transactions(since)`, `send(transfer)`, each a Promise of `{ ok, ... }`, and replaces `RepData.money.bank` (today a stub that answers `available: false`). Server, keys, hosting and any paid service need Austin's yes first.
2. On connect: `linkBank(M, accountId, { provider, institution, mask, externalId, balance, balanceAt })` (already written and tested).
3. On each sync: `mergeBank(M, accountId, { balance, balanceAt, transactions: [{ ref, date, amount (+in/-out), memo, pending, failed, counterpartExternalId }] })` (already written and tested): upserts by bankRef, matches the two sides of a move between two connected accounts once, never sends a posted move back to pending, never touches manual records.
4. The page: show a Connect button in the "Bank connection" card when `bank.available`; a real transfer calls `bank.send` and records the answer with status pending. Balances of connected accounts already come from the bank (`balanceOf`), and bank records already cannot be edited or deleted.
