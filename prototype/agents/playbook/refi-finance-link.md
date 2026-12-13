# Refinances ↔ Finances (accounts) link: the record contract (REFI1)

The Refinances page (#refi) lists every money move a refinance or a line draw makes as a **transfer-shaped record** (`E.refiOverview(S).moves`).
The accounts feature (several separate money accounts, transfers between them, bank connection later) should **carry these records**, not recompute them.

## Record shape (planned, never stored today; derived from the plan on each render)
```
{ id: 'refi-<assetId>-<month>-<payoff|costs|cash>' | 'line-<buyId>-<month>',
  month,                // plan month (0 = today)
  kind,                 // 'refi-payoff' | 'refi-costs' | 'refi-cash' | 'line-draw'
  assetId,              // the property refinanced, or the purchase the draw pays for
  from: { kind, name }, // see the kinds listed below
  to:   { kind, name },
  amount,               // dollars in the page's money view
  status: 'planned',    // later: 'scheduled' | 'sent' | 'settled' when a real bank transfer exists
  account: null }       // later: the money account id the user picks for it
```

Endpoint kinds: `lender` (the new lender, the old loan's lender, or the credit line), `costs` (closing costs), `account` (today: your plan's cash; later the money account the user picks), `purchase` (a down payment).

## What the accounts feature does with them
- Show them in the account's transfer list (status planned) and let the user set `account` per record. Store only the user's choices keyed by `id`; the amounts stay derived so they follow plan edits.
- When bank connection arrives, a record with a real transfer gets `status` and a bank reference; the plan figures do not change.
- Today every move lands in "your plan's cash" (the trust's pooled cash), which is what the plan already models.

## Where the method choice is stored
- A loan that comes due: `h.cashOut` (cash-out) or nothing (rate and term, the plan's default). Rate/term edits: `h.refiRate`, `h.refiTerm`.
- A down payment: `src.cashOut.for = <purchase id>` on the property that is cashed out; no record = the plan's line.

## MONEY1 (built on top, branch claude/project-thread-1u78zd)
- The accounts feature is live in code: `#money`, ledger `data/money.js` (see playbook/money-accounts.md). `RepData.money.withPicks(M, moves)` sets `key`, `account`, `accountName` and `pickable` on copies of these records.
- Only `refi-cash` (account it goes into) and `line-draw` (account it goes through) take a pick; payoffs and closing costs go lender to lender.
- Picks are stored by `kind:assetId[:n]`, not by `id`: the id carries the month counted from today, so it changes every calendar month.
