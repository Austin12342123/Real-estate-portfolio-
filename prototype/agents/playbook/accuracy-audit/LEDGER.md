# Accuracy audit ledger (acc-audit, started 2026-12-13)
Labels: ORACLE = independent recomputation in tests/audit/oracle.js (no engine code); RW-V = real-world figure read at the source (FRED CSV or the page itself); RW-S = real-world figure from a search snippet only (UNVERIFIED at source); UNVERIFIED = no source could be read.

## 1. Engine vs oracle (every scenario x every section) - `node tests/audit/run.js`
Full per-check rows: ledger-engine.csv (scenario, section, item, app, expected, tol, oracle, verdict). 60 scenarios (S01-S40 seeded mixes, E01-E20 edge cases; tests/audit/scenarios.js).
| run | sections | checks | pass | fail | note |
|---|---|---|---|---|---|
| R1 | A.loan A.income D.dep P.* T.* F.* | 6482 | 6295 | 187 | all 187 were HARNESS bugs (mine): NaN==NaN compare, $50 tax slices straddling bracket edges (0.23/mo), summing the plan's __savings/__cash pseudo-rows as assets, DTI oracle missing the trust line interest, oracle maturity month negative for loans already past term. Fixed in the oracle, not in the app. |
| R2 | same | 6482 | 6482 | 0 | |
| R3 | + X.sale (60 sale variants), T.job grid (20 incomes $5K-$1.5M) | 6762 | 6762 | 0 | |
Per section (R3): A.loan 1365, A.income 780, D.dep 975, P.ident 900, P.value 615, P.debt 615, P.dti 270, P.real 300, T.job 22, T.port 300, X.sale 260, F.month 300, F.end 60.
What each oracle is: see the `oracle` column; sources: payment/balance = textbook amortization by month-by-month recurrence; MIP = 24 CFR 203.284; depreciation = IRS Pub 946/527 (27.5 y, 39 y, mid-month), Pub 535/Form 8594 (15 y sec. 197, 7 y equipment); tax = Rev. Proc. 2025-32 2026 single brackets/std 16,100/LTCG 49,450/545,500, SS base 184,500, IRC 1411 NIIT, 1(h)(1)(E) 25% unrecaptured 1250; DTI = Fannie Mae Selling Guide B3-3.1-08 (75% of gross rent less PITIA).

## 2. Rendered pages vs engine (Playwright dump, tests/audit/dump.js + render-check.js)
Dumped 57 of the 60 scenarios at 1280 px (Planned home, Finances, Real home, Real finances, Timeline, Settings, every asset page; all sections expanded). E18-E20 were not dumped (stopped at the context limit). Rows: ledger-render.csv.
| section | checks | pass | fail | note |
|---|---|---|---|---|
| R.errors (page errors) | 57 | 57 | 0 | |
| R.fin (take-home, living, left over, savings box) | 244 | 228 | 16 | all 16 = HARNESS: the 'N job · $X/mo' summary is hidden once the section is expanded (NaN); not an app error |
| R.real (total monthly payments, each owned row's cash flow) | 106 | 104 | 2 | E09 = APP BUG, see FINDINGS 'OPEN BUG E-ACC-2'; E17 = my oracle left out the $500/mo extra principal payment, which the app includes in 'Total monthly payments' (2,436 = 1,936 + 500): a definition difference, not an error |
