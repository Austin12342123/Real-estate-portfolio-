# Accuracy audit ledger (acc-audit, started 2026-12-13)
Labels: ORACLE = independent recomputation in tests/audit/oracle.js (no engine code); RW-V = real-world figure read at the source (FRED CSV or the page itself); RW-S = real-world figure from a search snippet only (UNVERIFIED at source); UNVERIFIED = no source could be read.

## 1. Engine vs oracle (every scenario x every section) - `node tests/audit/run.js`
Full per-check rows: ledger-engine.csv (scenario, section, item, app, expected, tol, oracle, verdict). 60 scenarios (S01-S40 seeded mixes, E01-E20 edge cases; tests/audit/scenarios.js).
| run | sections | checks | pass | fail | note |
|---|---|---|---|---|---|
| R1 | A.loan A.income D.dep P.* T.* F.* | 6482 | 6295 | 187 | all 187 were HARNESS bugs (mine): NaN==NaN compare, $50 tax slices straddling bracket edges (0.23/mo), summing the plan's __savings/__cash pseudo-rows as assets, DTI oracle missing the trust line interest, oracle maturity month negative for loans already past term. Fixed in the oracle, not in the app. |
| R2 | same | 6482 | 6482 | 0 | |
| R3 | + X.sale (60 sale variants), T.job grid (20 incomes $5K-$1.5M) | 6760 | 6760 | 0 | corrected by the supervisor: the CSV holds 6,760 rows (P.value 614), not 6,762 / 615 |
| R4 | continuation: rng warm-up (S01-S40 now have 0-2 jobs; before: all 0) + E21-E37 (the 17 multi-family presets never reached) = 77 scenarios | 8276 | 8276 | 0 | A.loan 1575, A.income 900, D.dep 1125, P.ident 1155, P.value 762, P.debt 762, P.dti 355, P.real 385, T.job 35, T.port 385, X.sale 375, F.month 385, F.end 77. Job tax above $200K and 7-y equipment depreciation are ORACLE-ONLY (see FINDINGS) |
Per section (R3): A.loan 1365, A.income 780, D.dep 975, P.ident 900, P.value 615, P.debt 615, P.dti 270, P.real 300, T.job 22, T.port 300, X.sale 260, F.month 300, F.end 60.
What each oracle is: see the `oracle` column; sources: payment/balance = textbook amortization by month-by-month recurrence; MIP = 24 CFR 203.284; depreciation = IRS Pub 946/527 (27.5 y, 39 y, mid-month), Pub 535/Form 8594 (15 y sec. 197, 7 y equipment); tax = Rev. Proc. 2025-32 2026 single brackets/std 16,100/LTCG 49,450/545,500, SS base 184,500, IRC 1411 NIIT, 1(h)(1)(E) 25% unrecaptured 1250; DTI = Fannie Mae Selling Guide B3-3.1-08 (75% of gross rent less PITIA).

## 2. Rendered pages vs engine (Playwright dump, tests/audit/dump.js + render-check.js)
Dumped 57 of the 60 scenarios at 1280 px (Planned home, Finances, Real home, Real finances, Timeline, Settings, every asset page; all sections expanded). E18-E20 were not dumped (stopped at the context limit). Rows: ledger-render.csv.
| section | checks | pass | fail | note |
|---|---|---|---|---|
| R.errors (page errors) | 57 | 57 | 0 | |
| R.fin (take-home, living, left over, savings box) | 244 | 228 | 16 | all 16 = HARNESS: the 'N job · $X/mo' summary is hidden once the section is expanded (NaN); not an app error |
| R.real (total monthly payments, each owned row's cash flow) | 106 | 104 | 2 | E09 = APP BUG, see FINDINGS 'OPEN BUG E-ACC-2'; E17 = my oracle left out the $500/mo extra principal payment, which the app includes in 'Total monthly payments' (2,436 = 1,936 + 500): a definition difference, not an error |

## 3. Continuation runs (second main agent, 2026-12-13)
| what | command | checks | fail | note |
|---|---|---|---|---|
| E-ACC-2 regression (Real page, owned asset with a future sale) | node tests/audit/real-future-sale.e2e.js | 2 states x 3 asserts | RED 3 on 9c1dd9a -> GREEN on 624acae | Playwright, 390 px |
| Calculator | node tests/audit/calc-oracle.js (ledger-calc.csv) | 1946 | 0 | TVM 1800 + textbook 6, Loan 60, NPV 40, IRR 6, CAGR 2, % 2, interest 5, expressions 25 |
| Best available | node tests/audit/best-check.js (best-realism.csv) | 61293 | 0 | 15,701 entries: cash flow, cap rate, DSCR, down payment vs the oracle |
| E-ACC-3 regression | vitest tests/audit/defaults.test.js | 3 tests | RED on 624acae (631 Florida entries low) -> GREEN | |
| logic slice | tools/run-grader.sh --slice logic | run 20261213T045600-6378 | L4.B1 (weight 1, baseline on origin/main, not caused here), L3.8 (weight 0) | verdict printed 'clean' with L4.B1 failing (open tooling item) |
| vitest tests/best + tests/audit (after E-ACC-3) | npx vitest run tests/best tests/audit | 95 | 1 | BA0 'warm re-sort under 1 s' = 1,083 / 1,297 ms when run with the other files; alone twice: pass (both times). Load-dependent timing, not diagnosed further |
| vitest tests/audit tests/asset-flow tests/saved tests/nw1 (after E-ACC-2) | npx vitest run ... | 23 | 1 | deck.test.js DSCR line: same failure on base 7141897 (baseline, linked to L4.B1) |
