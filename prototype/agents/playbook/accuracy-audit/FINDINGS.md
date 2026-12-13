# Accuracy audit findings by section (acc-audit, 2026-12-13)
Source tags: RW-V = read at the source by me or the supervisor (FRED CSV / the page); RW-S = search snippet only (UNVERIFIED at the source); APP-CITED = the figure the app's own code comment cites (not re-read by me); MEM = from memory, UNVERIFIED.

## Real-world benchmarks used (see SOURCES-raw.md for every row)
| figure | value | as of | source | tag |
|---|---|---|---|---|
| Freddie Mac 30-yr fixed | 7.23% (12-mo range 5.98-7.40) | 2026-12-10 | fred.stlouisfed.org MORTGAGE30US | RW-V |
| Freddie Mac 15-yr fixed | 6.51% | 2026-12-10 | FRED MORTGAGE15US | RW-V |
| Prime rate | 7.00% | 2026-12-03 | FRED DPRIME | RW-V |
| CPI-U 12-month | 3.73% SA (Nov 2025 325.063 -> Nov 2026 337.196) | 2026-11 | FRED CPIAUCSL | RW-V |
| CPI rent of primary residence 12-month | 3.03% | 2026-11 | FRED CUSR0000SEHA | RW-V |
| FHFA HPI 12-month / 1991-2026 annualised | 2.93% / 4.20% a year | 2026Q3 | FRED USSTHPI | RW-V |
| Rental vacancy | 7.6% | 2026Q3 | FRED RRVRUSQ156N (Census HVS) | RW-V |
| FDIC national savings rate / high-yield average | 0.39% / 1.68% | 2026-11 | FRED SNDR / Experian (Curinos) | RW-V / RW-S |
| 2026 tax: std deduction 16,100, single brackets 12,400/50,400/105,700/201,775/256,225/640,600 | - | Rev. Proc. 2025-32 | irs.gov (supervisor read the page) | RW-V |
| FHA annual MIP 0.55% (LTV>95, base <= $726,200), UFMIP 1.75% | - | ML 2023-05 | hud.gov via search | RW-S |
| VA funding fee first use, <5% down | 2.15% | 2023 schedule | va.gov via search | RW-S |
| Homeowners insurance, $300K dwelling | $2,470/yr (Bankrate 2025-08-25, APP-CITED); $2,424 (Bankrate 2026 page, RW-S) | | bankrate.com (my own fetch was redirected, not read) | APP-CITED / RW-S |
| Effective property tax, US | 0.90% of value | CY2024 | Tax Foundation Facts & Figures 2026 Table 33 | APP-CITED |
| Property manager fee (single family) | 8-12% of collected rent, 10% most common | 2026 pages | ipropertymanagement.com, biggerpockets.com | RW-S |
| Buyer closing costs | 2-5% of price | 2026 | redfin.com, lendingtree.com | RW-S |
| Seller commission | 5-5.5% total + 1-3% other seller costs | 2025-26 | opendoor.com, redfin.com, homes.com | RW-S |
| BizBuySell cash-flow multiple | 2.7x (Q2 2026) | 2026 | bizbuysell.com/insight-report | RW-S |
| Fannie Mae max LTV, investment property 2-4 units | 75% (25% down) | matrix Dec 2025 (snippet) | singlefamily.fanniemae.com (403 to WebFetch) | RW-S |

## Section results
### Finances page (Settings/finances)
- Engine vs oracle: take-home, living, debts, left over (row identity), cash, plan-end after tax = before - tax: 360 checks over 60 scenarios, 0 fail (ledger-engine.csv F.*).
- Job tax estimate (blank tax box): 22 checks incl. a $5K-$1.5M grid vs a $1-slice walk of the 2026 brackets + FICA: 0 fail. Matches IRS 2026 (RW-V).
- Portfolio income tax: 300 checks (5 profit mixes x 60 scenarios incl. state 4.5/9.3%, NIIT): 0 fail.
- Defaults vs real world: cost increase 3% vs CPI 3.73% (RW-V) and long-run ~2.5-3%: plausible. Cash interest 3% vs FDIC 0.39% / HYSA avg 1.68%: high-yield level, plausible only for an online HYSA (note). Cash interest treats the typed rate as APR/12 (3% APY typed = 3.04% effective): 1.3% overstatement of interest, immaterial (NOT changed: money semantic).
### Loans and the loan presets
- Engine vs oracle: loan amount, P&I, MIP, down, closing, debt today, payoff month for every asset in 60 scenarios (all 22 + 22 multi-family presets reachable): 1365 checks, 0 fail. Plan balances incl. refinance at maturity and extra payments: 615 checks, 0 fail.
- Rates vs Freddie Mac 7.23%/6.51% (RW-V): conv30 investor 7.5% (+0.27 over owner-occupied; Fannie investor LLPAs imply roughly +0.4-0.75, MEM) = low end, kept; conv15 7.0 OK; FHA 6.9 OK; VA 6.5 (0.73 under PMMS, VA usually 0.25-0.5 under, MEM) = slightly low, kept; DSCR 7.75 OK; SBA 7(a) 9.75 = prime 7.00 + 2.75 (SBA max prime+3 for > $350K, MEM) OK; HELOC/credit line 8.5 vs prime 7.00 OK.
- OPEN (money semantic, reported to orchestrator, not changed): conventional loans with under 20% down carry NO private mortgage insurance (mfConvOO preset 10% down; any conv loan with a typed low down payment). Real loans pay PMI (roughly 0.3-1.0% a year of the loan until 78% LTV; MEM, UNVERIFIED).
- OPEN (preset rule, UNVERIFIED source): mfConvInv 'Conventional 2-4 units (investor)' defaults to 20% down; Fannie's matrix (snippet only) caps 2-4 unit investment purchases at 75% LTV (25% down). mfConvOO note says '10-25% for 3-4 units'; Fannie allowed 5% down on 2-4 unit principal residences from Nov 2023 (MEM). Not changed until read at the source.
### Asset pages (income, NOI, cash flow, cap rate, DSCR)
- 780 checks, 0 fail (NOI order: vacancy on rent + reimbursements, management on collected income, repairs % of price, reserves; DSCR lender basis rent / PITIA for homes, NOI / debt service otherwise).
- Defaults: vacancy 7% vs Census 7.6% (RW-V) OK; management 8% vs 8-12% (RW-S) = low end, kept; repairs 1%/yr (rule of thumb) kept; FIXED property tax and insurance defaults (E-ACC-1, below).
### Depreciation and taxes on sales
- 975 depreciation checks + 260 sale checks (price, net of selling costs, depreciation taken, taxable gain, tax incl. 25% unrecaptured 1250, 0/15/20 LTCG stacking, NIIT, state): 0 fail.
- Selling cost default home 6%: low end of 6-8.5% (RW-S), kept.
### Timeline / net worth / today's dollars
- Value growth, net worth identity, cash-flow identity, today's dollars (divide by (1+cost increase)^(t/12)) at 5 months per scenario: 1815 checks, 0 fail. Default growth 4%/yr vs FHFA 4.20%/yr 1991-2026 (RW-V) OK.
### Debt-to-income
- 270 checks vs Fannie B3-3.1-08 style (75% of gross rent less PITIA, credit-line interest as property debt): 0 fail.

## Changes made
| id | file | old -> new | source |
|---|---|---|---|
| E-ACC-1a | src/engine/20-asset.js DEFAULTS.house.tax | 300 -> 225 $/mo on $300K | Tax Foundation 0.90% (APP-CITED) |
| E-ACC-1b | src/engine/20-asset.js DEFAULTS.house.ins | 110 -> 205 $/mo | Bankrate $2,470/yr for $300K (APP-CITED) |
| E-ACC-1c | src/engine/15-state-defaults.js stateDefaults | state with no published premium: flat $110 kept -> national $2,470/yr scaled by price/300K (0.5x-3x) | same |

## Harness mistakes I made (and fixed in the harness, not the app)
NaN==NaN compare; $50 tax slices straddling bracket edges ($0.23/mo); summing the plan's __savings/__cash rows as assets; DTI oracle without the trust line interest; negative maturity month for loans already past term. Run R1 (187 harness fails) -> R2 (0).

## Grader / test edits (old -> new)
| file:line | old -> new | why |
|---|---|---|
| prototype/grader/logic/lender.js:67 (L7.B7) | `h0.tax !== 300 \|\| h0.ins !== 110` -> `h0.tax !== 225 \|\| h0.ins !== 205` | the check pinned the old flat defaults; E-ACC-1 replaced them with the sourced US averages (not a loosening: same exactness, new sourced values) |
| prototype/grader/logic/lender.js:72 (L7.B7) | `t.ins !== 110` (TX, $400K) -> `t.ins !== d.ins \|\| t.ins !== 275` | TX has no published premium: now the national $2,470/yr x 400/300 / 12 = 274.4 -> 275 |
| prototype/grader/logic/lender.js:65 (L7.B7 name) | "null = flat default ... no state keeps the flat $300 / $110" -> "null = the national average ... no state = the US averages $225 / $205" | wording follows the rule |
New check added: tests/audit/defaults.test.js (2 tests).

## Runs and failures seen
- Logic slice run 20261213T044903-3764 (before the grader edit): verdict printed "clean" but listed FAIL L4.B1 and FAIL L7.B7. L7.B7 was caused by E-ACC-1 (fixed by the grader edit above). Run 20261213T045026-4117 (after): L7.B7 passes; L4.B1 still FAIL; L3.8 FAIL with weight 0.
- L4.B1 ("DSCR line must contain the value"): fails on the BASE commit 7141897 too (node prototype/grader/logic/lender.js <base engine> -> 'L4.B1 FAIL line DSCR = rent $2,200 ÷ payment $2,022'). It is not caused by this audit; OPEN. The wrapper calling the run "clean" while a weight-1 check fails is a second OPEN item for the orchestrator.
- vitest full suite on this tree: 3 failed / 507 passed. tests/buy1/buy1.test.js (source regex) and tests/asset-flow/deck.test.js (DSCR line) fail identically on base 7141897 (temp worktree /tmp/claude-0/s/028646912559/scratchpad/accbase); tests/best/best.test.js perf ('under 15 s') failed while my 60-scenario Playwright dump was running at the same time: UNREPRODUCED alone (not rerun, context budget).

## OPEN BUG E-ACC-2 (found, NOT fixed: context budget) - Real page treats a FUTURE planned sale as already sold
Evidence: scenario E09 (owned home, bought 24 months ago, price $250K, 'sell' planned at month 60). Real page today shows "Net worth $50,000 · 0 bought assets · Total monthly payments $0 · Loans due today $0" and lists the home under "Sold ... sold for $283,784 in 60 months from today (Dec 2031)". Expected today: 1 bought asset, payments $1,758/mo (E.view: P&I + tax + insurance), net worth = $50,000 + equity (value $270,400 at 4%/yr growth over 24 months, minus the loan balance). Cause: src/app/50-planned.js:133 `isSold = (h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM)` is used on the Real page, so 'sold before the plan ends' counts as 'sold now'. Next step: write the failing check (Real page, owned asset with exit sell at month 60 -> must be counted as bought today), add an escaped-defects row, then limit 'sold' on the Real page to sales at month <= 0 (keep the Planned page behaviour).
