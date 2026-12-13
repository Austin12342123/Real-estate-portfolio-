# Accuracy audit report for Austin (2026-12-13, PARTIAL: first pass, see "Not checked yet")

## Short version
- The app's arithmetic is right. I rebuilt every core formula myself without using the app's code: loan payments, balances, FHA insurance, rent after vacancy and costs, cash flow, DSCR, depreciation, income tax, tax when you sell, net worth, today's dollars and debt-to-income. Then I compared my results with the app's in 60 different portfolios (6,760 numbers). Every one matched.
- Two default numbers were unrealistic, and I fixed both. A new home started with $300 a month property tax, which is 1.2% of a $300,000 home; the US average is 0.9%, so it is now $225. It started with $110 a month insurance; the US average for a $300,000 home is about $2,470 a year, so it is now $205. States with no published premium now use that national average instead of $110. Homes you already entered are not changed.
- I found two realism gaps that change money, so I did not fix them. Both are waiting for your decision:
  1. A conventional loan with less than 20% down charges no private mortgage insurance (PMI). In real life it does: about 0.5% to 1.5% of the loan a year (from search results, not yet read at the source). The CFPB confirms that PMI applies below 20% down and ends automatically when the loan is scheduled to reach 78% of the original value.
  2. The "Conventional 2-4 units (investor)" loan starts at 20% down. Fannie Mae appears to require 25% down for this (search result only; their page blocked me).
- Interest rates in the loan list are close to today's market but at the low end. The Freddie Mac 30-year average was 7.23% on Dec 10, 2026; the app's investor 30-year is 7.5%, the 15-year 7.0% and VA 6.5%. They are realistic, but your real quote will usually be a little higher.

## Grades
| section | grade | why (numbers from LEDGER.md / ledger-engine.csv / ledger-render.csv) |
|---|---|---|
| Overall | B+ | All 6,760 engine numbers match my independent math (A), and 2 wrong defaults were fixed. The grade is held down by the 2 open money issues and by the sections not yet checked (list below). |
| Finances page | A- | 360 month-table checks and 322 tax checks, 0 wrong; the page shows the same numbers the engine computes (rendered checks, 0 wrong). Savings interest treats the rate as simple monthly interest: 3% earns 3.04% a year instead of 3%. That is too small to matter, so it was not changed. |
| Loans and loan presets | B | 1,365 loan checks and 615 balance-over-time checks, 0 wrong. Held back by the missing PMI and the investor 2-4 unit down payment (both waiting for your decision), and by rates at the low end of the market. |
| Asset pages (rent, costs, cash flow, cap rate, DSCR) | A- (was B before the fix) | 780 checks, 0 wrong. The tax and insurance defaults were fixed. The 8% property manager fee is the low end of the usual 8-12%. |
| Depreciation and selling taxes | A | 975 depreciation checks and 260 sale checks (price, selling costs, gain, the 25% depreciation recapture rate, 0/15/20% gains rates, the 3.8% investment tax), 0 wrong. The 6% selling cost is the low end of the real 6-8.5%. |
| Timeline, net worth, today's dollars | A | 1,815 checks, 0 wrong. The default 4%/yr price growth matches the long-run US average (FHFA, 4.2%/yr since 1991). |
| Debt-to-income | A- | 270 checks, 0 wrong, done the way Fannie Mae counts rent (75% of rent minus the full payment). Business profit is counted the same way as rent, which is a simplification. |
| Best available, calculator, examples, samples, info texts, vehicles | not graded | not checked yet |

## Sources (each real-world figure)
Freddie Mac 30-yr 7.23% / 15-yr 6.51% (FRED MORTGAGE30US/15US, 2026-12-10, read); prime 7.00% (FRED DPRIME, read); inflation 3.73% and rent inflation 3.03% (FRED CPIAUCSL, CUSR0000SEHA, Nov 2026, read); home prices +2.93% in the last year, 4.20%/yr since 1991 (FRED USSTHPI, read); rental vacancy 7.6% (FRED RRVRUSQ156N, Q3 2026, read); 2026 tax brackets (IRS Rev. Proc. 2025-32, read); PMI rules (consumerfinance.gov, read); property tax 0.90% (Tax Foundation 2026, cited by the app); insurance $2,470 (Bankrate 2025-08-25, cited by the app); PMI cost, manager fees, closing costs, selling costs, Fannie Mae down payment (search results only, NOT verified at the source). Full table: FINDINGS.md and SOURCES-raw.md.

## Not checked yet (honest list)
Best available catalog realism (15,500 generated and about 240 curated examples); calculator (Simple, Scientific and Financial modes and their mortgage formulas); Section 8 rents (the HUD site would not load here); business example price multiples against BizBuySell (the app's default is 4.6 times profit, while BizBuySell's median is 2.7); commercial cap rates (CBRE requires a login); vehicles; the "Can I buy this" verdicts; sample portfolios; info (i) texts that quote numbers; the glossary; the Saved page; timeline tooltips; on-screen checks of the asset detail pages beyond the Real page rows.
