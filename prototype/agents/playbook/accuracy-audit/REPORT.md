# Accuracy audit: report for Austin (interim, round 2)

Status: PARTIAL. Everything below was run; anything not listed under "Done" was not covered. All edits after the last logic-slice runs are UNVERIFIED until a full grader run on the final tree.

## Short version
- The app's math is right. Every core formula was rebuilt independently (loans, FHA insurance, rent after costs, cash flow, DSCR, depreciation, income tax, sale tax, net worth, today's dollars, debt-to-income). The engine harness runs 77 scenarios with 8,276 checks: 0 fail. It covers every loan preset, and scenarios S01-S40 include 0-2 jobs.
- The calculator oracle ran 1,946 checks: 0 fail (for example $300K, 30 years, 6% = $1,798.65 a month).
- The Best available oracle ran 61,293 checks over all 15,701 entries (cash flow, cap rate, DSCR, down payment): 0 fail.
- Real bug fixed (E-ACC-2): the Real page showed an owned home with a future planned sale as already sold (0 assets, $0 loans). It is now owned until its sale month.
- Unrealistic values fixed: new-home default tax $300 -> $225 a month (Tax Foundation 2026 Table 33, 0.90%) and insurance $110 -> $205 a month (Bankrate 2025-08-25, $2,470 a year for $300K); Florida Best available insurance 1.42-1.70% -> at least 1.91% of value (631 entries); 77 Best available homes whose fixed costs were over half their rent now rent at 2x those costs; the State note wording for the 41 states with no published premium.

## Grades
| Section | Grade | Why |
|---|---|---|
| Overall | B+ | Math is at A level. Held down by 4 open money items, some figures sourced only from search results, and unchecked sections. |
| Finances | A- | 0 wrong. Tax estimate omits the 0.9% Additional Medicare tax (open item 3). Jobs summary line not checked. |
| Loans | B | 0 wrong. FHA (0.55% / 1.75%), SBA 7(a) and VA (2.15%) match sources. Held back by missing PMI, the unverified 2-4 unit investor down payment, and rates at the low end of the market (Freddie Mac 7.23% 30-yr, 6.51% 15-yr on 2026-12-10). |
| Asset pages | A- | 900 checks, 0 wrong. The 8% manager fee is the low end of the market. |
| Depreciation / sale tax | A- | 27.5/39 years, 25% recapture, 0/15/20% brackets and NIIT match IRS pages read at the source. Equipment uses 7-year straight line; IRS MACRS writes off more early (open item 4). |
| Timeline / net worth | A | 4% growth matches FHFA's 4.2% a year since 1991. |
| Real page | A- | Bug fixed with a regression check. |
| Debt-to-income | A- | 0 wrong. |
| Calculator | A | 0 wrong. |
| Best available | B | Math all correct. Insurance in 22 non-Florida regions is UNVERIFIED. Business multiples 3.1-3.6x vs BizBuySell median 2.7x (search result only). |
| Section 8 example | B+ | Rent $1,985 is 91% of the HUD Atlanta 3-bed FMR $2,182 (search result only). |
| Not graded | - | Vehicles, Can-I-buy-this verdicts, sample portfolios, Saved page, timeline tooltips, info texts and glossary. |

## Waiting for Austin's decision (money; nothing changed)
1. PMI on conventional loans under 20% down (A add a per-loan field default 0.5%/yr ending at 78% of the original value; B warning only; C leave). CFPB confirms PMI applies and ends at 78%; the cost range 0.46-1.5% a year is from search snippets only.
2. 'Conventional 2-4 units (investor)' defaults to 20% down; Fannie Mae appears to require 25% (75% LTV). Page returned 403: UNVERIFIED.
3. E-ACC-5: the 0.9% Additional Medicare tax on wages over $200K (IRS Topic 560, read at the source) is missing. Adding it changes 2 grader references (L7.1 R.taxPct2026 and info-grade.js:459).
4. Equipment depreciation: 7-year straight line vs MACRS 200% declining balance, half-year convention.
Also recommended: the default business is priced at 4.6x yearly profit against a BizBuySell median of 2.7x (search result only).

## Changed assertions (old -> new), none loosened (prototype/grader/logic/lender.js, check L7.B7)
- No-state defaults: 300/110 -> 225/205.
- Texas case: a four-way OR written as `t.tax !== d.tax || t.tax !== 465 || t.ins !== d.ins || t.ins !== 275` -> `!(t.tax === 465 && d.tax === 465 && t.ins === 275 && d.ins === 275)` (same strictness, written plainly).
- New pin: `E.stateDefaults('GA', 300000).ins === 205`.

## Not done
Vehicles; Can-I-buy-this verdicts; sample portfolios; Saved page; timeline tooltips; tracing every figure in info texts and glossary; commercial cap rates; HUD FMRs outside Atlanta (huduser.gov blocked here); insurance for the 22 non-Florida regions; rendered checks for E18-E37; screens at 320 and 390 px (only the E-ACC-2 test ran at 390); 2026 conforming and FHA loan limits (the app does not model them).

## Evidence
Logs: FINDINGS.md, LEDGER.md, ledger-engine.csv, ledger-calc.csv, ledger-render.csv, best-realism.csv in this folder. Tests: tests/audit/*. Escaped-defects rows E-ACC-1 to E-ACC-4. Logic slices 20261213T045600-6378 and 20261213T051325-10380 show only the known failures (L4.B1 also fails on origin/main).
