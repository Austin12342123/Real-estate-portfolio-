# MONEY1 plan: separate money accounts with recorded transfers (thread cmsg_01NeAS88vkxnsBRcyCSt4MQhGdB2B9FdtXoyoXpLKpaqo3)
Goal (Austin, via main chat memory): "multiple accounts that can be completely separate ... send funds from one account to another" ... "records only for now but this application needs to be able to represent real bank transfers in the future".
Misreadings to avoid: (1) not the sign-in accounts (Supabase/ACC1a) and not ACC2's two portfolios; (2) records must NOT change plan numbers silently; (3) not a bank connection now (no Plaid, no server, no paid service).
Design: data/money.js (RepData.money, pure + storage on key rep-v4-money, never inside a portfolio, so Saved/Load/migrations cannot replace it; bank provider interface + mergeBank ready); app page #money (src/app/97-money-page.js); Finances link card; Refinances "Where the money goes" gets an account picker for cash-out and line-draw moves (picks keyed by move id).
Checks: tests/money/money.test.js (node shim), node --check bundles, fake-DOM render smoke; engine untouched (no engine diff).
Budget: no grader runs possible here (browser downloads off). Build session grades.
