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
- Job tax estimate (blank tax box): 22 checks incl. a $5K-$1.5M grid vs a $1-slice walk of the 2026 brackets + FICA: 0 fail. Brackets, standard deduction and Social Security base match IRS 2026 (RW-V); ORACLE-ONLY above $200K: neither the app nor my oracle has the 0.9% Additional Medicare Tax (IRS Topic 560, read 2026-12-13: 0.9% on wages over $200,000 for single filers) - see OPEN E-ACC-5.
- Portfolio income tax: 300 checks (5 profit mixes x 60 scenarios incl. state 4.5/9.3%, NIIT): 0 fail.
- Defaults vs real world: cost increase 3% vs CPI 3.73% (RW-V) and long-run ~2.5-3%: plausible. Cash interest 3% vs FDIC 0.39% / HYSA avg 1.68%: high-yield level, plausible only for an online HYSA (note). Cash interest treats the typed rate as APR/12 (3% APY typed = 3.04% effective): 1.3% overstatement of interest, immaterial (NOT changed: money semantic).
### Loans and the loan presets
- Engine vs oracle: loan amount, P&I, MIP, down, closing, debt today, payoff month for every asset in 60 scenarios (all 22 main presets; multi-family: only 6 of 22 presets in the first 60 scenarios (supervisor round 2) - E21-E37 added one owned building for each of the other 16 + mfDscr, see LEDGER R4): 1365 checks, 0 fail. Plan balances incl. refinance at maturity and extra payments: 615 checks, 0 fail.
- Rates vs Freddie Mac 7.23%/6.51% (RW-V): conv30 investor 7.5% (+0.27 over owner-occupied; Fannie investor LLPAs imply roughly +0.4-0.75, MEM) = low end, kept; conv15 7.0 OK; FHA 6.9 OK; VA 6.5 (0.73 under PMMS, VA usually 0.25-0.5 under, MEM) = slightly low, kept; DSCR 7.75 OK; SBA 7(a) 9.75 = prime 7.00 + 2.75 (SBA max prime+3 for > $350K, MEM) OK; HELOC/credit line 8.5 vs prime 7.00 OK.
- OPEN (money semantic, reported to orchestrator, not changed): conventional loans with under 20% down carry NO private mortgage insurance (mfConvOO preset 10% down; any conv loan with a typed low down payment). Real loans pay PMI (roughly 0.3-1.0% a year of the loan until 78% LTV; MEM, UNVERIFIED).
- OPEN (preset rule, UNVERIFIED source): mfConvInv 'Conventional 2-4 units (investor)' defaults to 20% down; Fannie's matrix (snippet only) caps 2-4 unit investment purchases at 75% LTV (25% down). mfConvOO note says '10-25% for 3-4 units'; Fannie allowed 5% down on 2-4 unit principal residences from Nov 2023 (MEM). Not changed until read at the source.
### Asset pages (income, NOI, cash flow, cap rate, DSCR)
- 780 checks, 0 fail (NOI order: vacancy on rent + reimbursements, management on collected income, repairs % of price, reserves; DSCR lender basis rent / PITIA for homes, NOI / debt service otherwise).
- Defaults: vacancy 7% vs Census 7.6% (RW-V) OK; management 8% vs 8-12% (RW-S) = low end, kept; repairs 1%/yr (rule of thumb) kept; FIXED property tax and insurance defaults (E-ACC-1, below).
### Depreciation and taxes on sales
- 975 depreciation checks (buildings 27.5/39 y mid-month = Pub 946/527, RW-V; business equipment 7-y straight line mid-month is ORACLE-ONLY: Pub 946 GDS for 7-year property is 200% declining balance, half-year convention, so the app's equipment depreciation is slower in the early years than real MACRS - OPEN, not changed) + 260 sale checks (price, net of selling costs, depreciation taken, taxable gain, tax incl. 25% unrecaptured 1250, 0/15/20 LTCG stacking, NIIT, state): 0 fail.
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

## E-ACC-2 FIXED (continuation agent, commit 624acae; was: found, not fixed) - Real page treats a FUTURE planned sale as already sold
Evidence: scenario E09 (owned home, bought 24 months ago, price $250K, 'sell' planned at month 60). Real page today shows "Net worth $50,000 · 0 bought assets · Total monthly payments $0 · Loans due today $0" and lists the home under "Sold ... sold for $283,784 in 60 months from today (Dec 2031)". Expected today: 1 bought asset, payments $1,758/mo (E.view: P&I + tax + insurance), net worth = $50,000 + equity (value $270,400 at 4%/yr growth over 24 months, minus the loan balance). Cause: src/app/50-planned.js:133 `isSold = (h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM)` is used on the Real page, so 'sold before the plan ends' counts as 'sold now'. Next step: write the failing check (Real page, owned asset with exit sell at month 60 -> must be counted as bought today), add an escaped-defects row, then limit 'sold' on the Real page to sales at month <= 0 (keep the Planned page behaviour).

## Continuation (second main agent, 2026-12-13)
### Supervisor round 2 corrections (accepted)
- Multi-family preset coverage was 6 of 22, not 22 (corrected above; E21-E37 added).
- S01-S40 had 0 jobs (seeded rng's first draw was tiny): rng now discards 8 draws; S01-S40 now have 0-2 jobs each (24 of 40 with 1, 8 with 2). LEDGER R4 is the rerun.
- E18 note said '12 units agency'; it is a seeded small building (note fixed). R3 counts: the CSV holds 6,760 rows and P.value 614, not 6,762 / 615 (LEDGER corrected).
- Job tax above $200K and 7-year equipment depreciation are oracle-only (labels fixed above).
- The 'N job · $X/mo' summary line was never checked (all 16 R.fin rows were NaN): NOT COVERED.
- E-ACC-1 side effects: (a) the State note said insurance follows the state average for the 41 states with no published premium; it now says 'insurance the US average (no published <state> figure)' (E-ACC-4, src/app/60-asset-editor.js). (b) An existing home whose insurance is still on automatic (never typed) in one of those states gets the national premium the next time its price or state is edited (85-edit-actions.js applyStateDefaults), where it used to keep $110. Typed insurance is never changed. So "homes you already entered are not changed" holds until an automatic home is edited.

### New fixes
| id | file | old -> new | source |
|---|---|---|---|
| E-ACC-2 | src/app/50-planned.js isSold; src/app/86-asset-flow.js afCatBody/assetsPage | Real page: an owned asset with a sale planned at month 60 was 'Sold' today (0 assets, $0 loans due, net worth = cash) -> it is owned until the sale month (1 asset, loans due $196,170, net worth $124,230 = $50,000 cash + $270,400 value - $196,170 loan) | engine semantics: the engine never sells an owned asset before month 1 |
| E-ACC-3 | src/engine/91g-best-gen.js | Best available homes/buildings in Florida (Tampa, Jacksonville) insured at 1.70% / 1.42% of value -> at least the Florida average 1.91% (631 entries moved); a home whose tax + insurance + HOA exceed half its rent gets rent = 2 x those costs (77 homes, e.g. Tampa $438K: $1,895 -> $2,350) | Bankrate Florida $5,735 for $300K (APP-CITED in 15-state-defaults.js) |
| E-ACC-4 | src/app/60-asset-editor.js | State note wording for the 41 states without a published premium | - |

### Calculator (ORACLE, tests/audit/calc-oracle.js, ledger-calc.csv): 1,946 checks, 0 fail
TVM: 200 random cases (1-52 payments a year, 0-15%, begin/end, with and without FV) x each of N, I/Y, PV, PMT, FV solved, then checked by simulating the account period by period (1,800 checks); 6 textbook values ($300K 30y 6% = $1,798.65; $250K 30y 6.5% = $1,580.17; $200K 15y 7% = $1,797.66; FV of $10K 5% 10y = $16,288.95; $100/mo 30y 7% = $121,997.10, annuity due $122,708.75). Loan tab: 60 loans, the balance after the last payment is 0. NPV 40 cases by definition; IRR: NPV at the IRR = 0, and [-1000,300,400,500] = 8.8963% (Excel). CAGR, % change, simple and compound interest (repeated multiplication). 25 expressions (precedence, right-assoc ^, unary minus, implicit multiply, 200+10% = 220, 50% = 0.5, factorial, logs, trig in degrees and radians).
Harness notes: when I/Y is solved with a true rate of 0 the solver returns about 0.000001% (shown as 0 at the 4 decimals of the box); tolerance set to the displayed precision.

### Best available (ORACLE + realism, tests/audit/best-check.js, best-realism.csv)
- ORACLE: all 15,701 entries (15,500 generated + 201 curated): card cash flow, cap rate, DSCR (14,190 with a loan) and down payment vs tests/audit/oracle.js: 61,293 checks, 0 fail. The DSCR basis (rent / PITIA for homes, NOI / debt service otherwise) and the cash flow basis (rent after vacancy minus every cost and the loan) are both computed as documented.
- Property tax by region (median % of price a year) vs the state owner-occupied rate the app cites (Tax Foundation, APP-CITED): every region is 1.1x to 2.5x the state owner rate (Detroit 2.97% vs 1.19%; Birmingham 0.81% vs 0.37%). Rentals lose homestead exemptions in most of these states, so 'above the owner rate' is the right direction; the exact local rentals rates are UNVERIFIED (MEM).
- Insurance: 22 of 25 regions use 0.40-0.75% of value, below the national 0.82% (Bankrate national, APP-CITED). The state averages for those 22 states were not readable (Bankrate redirected), and cheap states (Idaho, Utah, Washington) are genuinely below the national number, so these are UNVERIFIED and NOT changed. Florida was below its cited state figure and was fixed (E-ACC-3). Texas regions 1.19-1.22% (above national, plausible, UNVERIFIED).
- Rent-to-price (median monthly rent % of price): 0.49% Denver to 1.19% Detroit. The one benchmark read: HUD FY2026 FMR Atlanta 3-bed $2,182 (supervisor, search snippet only, RW-S); the app's Section 8 example rents at $1,985 = 91% of that FMR (realistic: voucher payment standards are 90-110% of FMR). Other FMRs: UNVERIFIED (huduser.gov blocked).
- Business price multiples: generated medians 3.1x-3.6x yearly owner earnings by region; the default new business is $1,000,000 for $18,000/mo = 4.6x. BizBuySell's median is 2.7x (Q2 2026, search snippet only, RW-S; bizbuysell.com blocked); larger businesses sell for higher multiples, so 3-4x is plausible for $1M+, 4.6x is high. NOT changed (source not read at the page) - OPEN recommendation.
### Lending and tax figures read at the source this session (supervisor, 2026-12-13)
| figure | real world | app | verdict |
|---|---|---|---|
| FHA annual MIP (>15 y, base <= $726,200, LTV > 95%) / upfront | 0.55% / 1.75% (HUD ML 2023-05, RW-V) | 0.55% / 1.75% | correct |
| VA funding fee first use, < 5% down | 2.15% (va.gov via search, RW-S) | 2.15% | correct (source snippet) |
| SBA 7(a) max rate over $350K | prime + 3.0% (sba.gov, RW-V) | 9.75% = prime 7.00% + 2.75% | inside the cap |
| SBA 7(a) term, business purchase | 10 years unless real estate (sba.gov, RW-V) | 120 months | correct |
| Residential / nonresidential depreciation | 27.5 / 39 years (Pub 946/527, RW-V) | 27.5 / 39 | correct |
| NIIT | 3.8% over $200K single (irs.gov, RW-V) | same | correct |
| 2026 0% / 15% capital gains breakpoints single | $49,450 / $545,500 (Rev. Proc. 2025-32, RW-V) | same | correct |
| Unrecaptured 1250 gain | 25% max (Topic 409, RW-V) | 25% | correct |
| Additional Medicare Tax | 0.9% of wages over $200K single (Topic 560, RW-V) | not applied | OPEN E-ACC-5 (money; not changed) |
| 2026 conforming limit 1 unit / FHA floor | $832,750 / $541,287 (FHFA, HUD ML 2025-23, RW-V) | the app has no loan-limit rule | NOT MODELLED (a loan above the limit is not flagged) |
| Fannie Mae max LTV, 2-4 unit investment purchase | not readable (403) | 20% down | PENDING-DECISION (b), UNVERIFIED |
