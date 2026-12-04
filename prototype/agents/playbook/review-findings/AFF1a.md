# AFF1a independent review (Dec 4 2026): grade B, nothing blocking

Full grader run 20261204T023437-2928 clean on tree 3f609c071057 (1 worker). Findings to fix in AFF1b (the sheet) before the UI calls E.priceRange:

1. 94-afford.js alt search (binds==='dscr' && high===0) recurses into priceRange for every other loan; inner calls can start their own alt search. Worst case is factorial in the loan count and each call re-runs plan(). Guard with an `o._noAlt` flag or a non-recursive loop. Not tested.
2. afford.test.js DTI test: tolerance `0.1 + 0.05*1000/r.high*100` is mislabeled "within 0.1" (about 2.6 points at a 200k high). Tighten.
3. afford.test.js roundTrip: weak `not.toBe('no')` assertions; the "low end is Possible" claim is not asserted.
4. Untested: zero rate, no income, loans with min DSCR on commercial/business, months beyond the plan horizon, owner-occupied best fit, the cashflow and cap bind paths.
5. prTrial multi branch repeats the same rent/tax/ins/hoa overrides twice (dead code).
6. loansFor(...)[0] may be undefined when no loans exist for a type (would throw).
7. solve: 40-iteration bisection assumes monotone behaviour (DSCR may not be).
