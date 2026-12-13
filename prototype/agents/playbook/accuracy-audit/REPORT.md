# Accuracy audit: report for Austin (round 3, 2026-12-13)

Status: PARTIAL. The full grader run on the final tree is still to come; nothing here is "green" until it is.

**Short version**
- The math is right. Each core formula was rebuilt separately and compared: 8,276 checks over 77 scenarios, 0 wrong. Calculator 1,946 checks, 0 wrong. Best available 61,293 checks, 0 wrong. Vehicles 5,207 checks, 0 wrong. "Can I buy this" 1,570 checks, 0 wrong (E-ACC-6 fixed after your decision). PMI 43 checks, 0 wrong. Jobs summary line 67 checks, 0 wrong.
- Every page was shown at 320 and 390 px for all 77 scenarios: 5,316 views. No page scrolled sideways. One text bug ("Infinity yr") was found and fixed.
- Fixed: Saved snapshot buy numbers (E-ACC-7), Best available "Infinity yr" (E-ACC-8), a wrong take-home example. With Austin's yes: PMI (E-ACC-9), MACRS for equipment (E-ACC-10), 0.9% Additional Medicare Tax (E-ACC-5).

## Grades

| section | grade | reason | A+ reached? |
|---|---|---|---|
| Overall | A- | | No: some benchmarks are snippets; investor 25% and the business multiple wait on readable sources |
| Finances | A | 0 wrong; Medicare added | No: single filer only |
| Loans | A- | 0 wrong; PMI added (with a field on the asset page); 2026 loan-limit warning added | No: investor 25% not verified at a source |
| Asset pages | A | 900 checks, 0 wrong | No: 8% manager fee is a snippet source |
| Depreciation / sale tax | A | read at irs.gov | Yes, with the stated simplification |
| Timeline | A | 1,815 checks, 0 wrong | No: tooltips not hover-tested |
| Real page | A | | Yes for what was tested |
| Can I buy this | A | 1,570 checks, 0 wrong; E-ACC-6 fixed: "Lower the price" and "Raise cash" are sized on the month the plan could buy the asset; a 2nd+ purchase (paid by the trust) no longer tells you to add savings | Yes for what was tested |
| Saved | A | | Almost |
| Vehicles | A- | | No: depreciation and used-car rate sources are snippets |
| Calculator | A | | Yes |
| Best available | B+ | | No: insurance in 22 regions, rents outside Atlanta, cap rates unverified; business multiple blocked (BizBuySell 403) |
| Info texts | A- | 151 figures; one fix | No: some figures from memory or snippets |
| Phone screens | A- | | No: vehicles, saved snapshots, samples not in the scan |

## Defaults changed
- PMI: none -> 0.5% a year on conventional loans under 20% down (per-loan field, ends at 78% of original value). Example: $300K at 10% down = $112.50/mo.
- Equipment depreciation: straight line -> IRS Pub 946 7-year MACRS (14.29/24.49/17.49/12.49/8.93/8.92/8.93/4.46%).
- Job tax: +0.9% over $200K. Not changed: business 4.6x (BizBuySell unreadable), investor 20% down (Fannie matrix unreadable; PENDING-VERIFICATION).

## Before / after
Plan-end net worth after MACRS: seedPlan $296,419,542 -> $301,276,949; seed $43,319,852 -> $43,325,276; seedStretch $550,693,692 -> $550,841,675; seedStradella $184,038,379 -> $185,092,644; seedBig $165,507,699 -> $166,274,550; S28 $7,399,471 -> $7,411,444; S30 -$523,976 -> -$527,242; E08 $55,808,919 -> $55,826,517.
Take-home/month: $250K $15,312 -> $15,271; $500K $28,583 -> $28,375; $1M $54,500 -> $53,917; $1.5M $80,125 -> $79,125. E16 ($600K) plan-end NW $16,336,681 -> $16,207,322. Sample jobs ($96K) unchanged.

## Assertions changed (old -> new; none loosened; tolerances unchanged)
- logic-grade.js L7.2/L7.4/L7.5: equipment reference `Math.min(q, q/84*max(0,a-0.5))` -> `macrs7(q, a)`.
- logic/ref.js taxPct2026 and info-grade.js H8 ref: added `max(0, g-200000)*0.009`.
- logic/jobmoney.js GOLDEN: seed [1436,207784,43319852,234677,100] -> [1437,207784,43325276,234677,100]; seedPlan [10818,1049970,316006481,3172440,269] -> [10782,1045051,320929304,3155385,268]; seedStretch [3220,451709,550693692,1091789,169] -> [3218,447952,550841675,1091868,169].
- logic-grade.js :465/:497, vehicles.test.js:110, jb1.test.js:82: seedPlan NW 296419541.676 -> 301276949.126. jb1.test.js:81 last purchase month 278 -> 277.
- smp1 GOLD hashes re-pinned (state: PMI field only; purchase/trust: MACRS); old values in a comment.
- hc1.test.js:120 expected DTI adds PMI loan*0.005/12.
- Earlier rounds: lender.js L7.B7 (300/110 -> 225/205 and Texas condition).

## Evidence and open items
Engine oracle tests/audit/run.js (77 scenarios, 8,276 checks, 0 fail); veh-check, verdict-check (1,570 checks, 0 fail; RED 2 on fd222ca), loan-limit.e2e (RED -> PASS at 320/390 px), pmi-check (RED 21 -> 0), fin-summary-check, saved-snapshot.e2e (RED -> PASS), scan.js (5,316 views). Logic slices: 20261213T054535-21982 and, after E-ACC-6 and the loan limits, 20261213T055625-23854: only L4.B1 (fails on base too) and L3.8 (weight 0). Info slice 20261213T055532-23660: clean (H1 plain wording, H2 every (i) reachable). Full vitest after MACRS/PMI: pre-existing deck.test and buy1 fail on base; best.test perf is load timing.
Harness mistake corrected: rounds 1-2 dump.js used `#h/<id>` (home page), so the earlier "every asset page dumped" claim was wrong; scan.js uses `#house-<id>`.

**Fixed after your decisions ("1, the months I'd buy it. 2, yes"):** E-ACC-6, as above (V06 example: "Lower the price to $4.34M" left the building unbuyable; now the suggested price is bought inside the plan). Loan limits: the asset page shows one line for every conventional or FHA loan on 1-4 units: inside the limit = a plain note; over it = a warning. Limits read at the source on 2026-12-13: FHFA 2026 conforming $832,750 for one home (high-cost ceiling $1,249,125); 2-4 units $1,066,250 / $1,288,800 / $1,601,750 (FHFA addendum, supervisor read); FHA floor $541,287 / $693,050 / $837,700 / $1,041,125 and ceiling $1,249,125 / $1,599,375 / $1,933,200 / $2,402,625 (HUD Mortgagee Letter 2025-23). FHA: warned when the loan is over the floor (it works only in higher-cost counties) or over the ceiling (FHA will not lend it). Warning only: no change to loan math. New (i) entries: "Mortgage insurance (PMI)" and "Loan limits". The PMI rate is now editable on the asset page.

**Open:** Investor 25% down and the business multiple wait on readable sources.

**Not covered:** timeline tooltips; every number of every sample plan; vehicles/saved/samples in the phone scan; 22 regions' insurance, HUD rents outside Atlanta, cap rates (unverified); SBA guaranty fee/equity injection. Info-text "4.3%" -> "4.2%" (FHFA) still to do.
