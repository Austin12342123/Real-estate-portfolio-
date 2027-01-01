# HAND-BACK

Task: SEP1 round 2: samples are plans, copy-on-buy, Load my Real homes into Planned, estimate wording, A68/G9 slowness   Owner: sep1   Status: DONE-WITH-GAPS (tip UNVERIFIED by the grader: its last edit has no run behind it)

Branch agent/sep1, code tip d85e2fb (stamp 7eff7531), pushed. origin/main has not moved (3c0a587). Not merged. No DATA_V bump, no migration.

## What changed
- Samples: a sample adds planned assets only; the 3 homes it used to own are its first buys, from $150,000 savings. Real is untouched. Plan-end net worth, today's $: realistic 23.6M, stretch 275.4M, $120M 80.1M, $38.7M 86.0M; every buy is inside the plan, status "tight". Default plan unchanged (129.5M, floor 125M kept).
- Copy-on-buy: "Owned", or a pinned buy month that has come, puts one copy on Real; the planned asset stays. Undo; never twice.
- "Load my Real homes into Planned": preview, added after the last asset, Undo.
- A home on both pages counts once to a lender.
- Finances, Refinances, Money accounts: plan figures read as estimates; pickers and "still need an account" counters removed.
- Slow page, cause: opening a page ran about 49 plan/lender calculations, 4 of them distinct. Plans and lender results are now kept until something changes, and the example plan is no longer rebuilt for a portfolio with owned assets. Same machine, branch vs main: G9 portfolio first paint at 4x throttle 0.57-0.75 s vs 1.07-1.36 s; maple page 0.39-0.59 s vs 1.3-1.8 s. No wait was lengthened.
- Extra fix, bug also on main (E-SEP1-4): change the price, then type a down payment above it: the page said "kept" but stored another one (10.5% became 6.1%).

## Evidence of verification (ledger run ids)
- sync clean: 20270101T000413-21616. ux clean: 20270101T000804-22343. design clean: 20270101T001658-23393. All on 294af88, one commit before the tip.
- main on 294af88: 20261231T235552-19595, failing A27 and A62 only; fixed in d85e2fb. A68 and A24c pass there.
- On d85e2fb: 13 browser suites pass (sep1, sep1b, downpay, basis, smp1, int2, int3, int5, fin2, pr1 finances-toggle, date1, nw1, va1).
- vitest on d85e2fb: 763 of 766 pass; 3 fail (see Failures)
- RED first: sep1b.test 21 of 21 fail on main; downpay.e2e 14 of 16 tries fail on main; basis.e2e 12 of 12 fail on 294af88.

## NOT verified
- UNVERIFIED TAIL: d85e2fb (which lender result the Planned page shows) has no grader run. A27 and A62 are covered only by tests/sep1/basis.e2e.js, which compares the same figures. Please look at these two first in your full run.
- No full run by me. No real phone; Chromium only.
- The load box was re-viewed after its last style change at 320 light only; sep1b.e2e covers 320/390 light and dark.

## What could not be done
- A main slice on the tip: the slice budget was used.
- Regenerated grader screenshots and result files are still modified, uncommitted, in the worktree; a safety check stopped a command that included discarding them. Discard before merging.

- Postflight says evidence MISSING: no run on the tip, and it flags 20261231T235552-19595 and 20261224T000707-17421 because their verdicts are failing. I cite both as failing runs. Its scan of my own commands was not performed (no transcript).

## Assumptions
- Your resume message gave 4 more slices: 4 before the pause + 4 after = 8 for this task (cap 10).
- Only a buy month the user pinned counts as reached; the plan's own months move with today. [ask-user-if-wrong]
- Real homes load into Planned as new buys at the price paid. [ask-user-if-wrong]
- Homes an older version put on Real with a sample stay there; nothing is removed by itself. [ask-user-if-wrong]

## Questions for the user
none

## Failures seen (including "flaky")
- A27, A62 (20261231T235552-19595): my regression. The speed-up reused a lender result in future dollars, so the target line read 229% instead of 100%. Fixed, not rerun in the grader.
- A24c (20261223T232956-13410): a tap on Saved took over 4 s. Not rerun alone; passes in 20261231T235552-19595. Likely the slow redraw (own timing at 2x throttle: 0.6-0.9 s vs 0.8-2.2 s on main), not proven.
- G7, G9 (20261223T234835-14501): G7 fixture, G9 slowness; both pass in 20270101T000413-21616.
- J60, J62, J71 (20261224T000707-17421), K54 (20261224T002008-17992): J62 was the down payment bug; the others compared with the old mixed plan. J60, J62 and J71 pass in 20270101T000804-22343, K54 in 20270101T001658-23393.
- best.test re-sort speed: 1,105 ms vs the 1,000 ms limit at the end of a long batch; passes alone twice (vitest, no run id). It also failed on main in round 1. Cause OPEN, looks like load; limit unchanged.
- OPEN, also fail on main: L4.B1; vitest deck.test MF1 and buy1 savings row; each-asset.e2e, 3 checks (name and box fit).

## Grader edits (assertions/thresholds/tests changed)
No threshold lowered. Round 1's edits were listed in that hand-back. Round 2, please sign off:
- L9.SB1/SB2: seeds as written, mixed list -> samples as the app loads them, planned-only, with and without a home on Real; new blockers "sample put an asset on Real", "home on Real moved a planned buy".
- G7: types 10 years -> 11 (last buy moved from month 95 to 123; GAP2 extends a plan to its last buy). Assertions unchanged.
- G3/headline and funding-line wording: "from your own pocket" -> "of outside cash (estimate)"; "pocket:" -> "outside the trust:".
- G4, A71, N6: bought asset leaves Planned -> stays, its copy is on Real (A71 adds a part, weight 0.2).
- J60: amount from the mixed plan -> Real plan; warning on Finances -> Finances > Real.
- J71: total vs mixed plan -> planned-only plan. J13, J22: wording.
- K54: hero today = bought + savings -> savings; sentence /planned|bought/ -> exact "Last buy N months from today" or "Nothing bought yet · last buy ..." (stricter).
- smp1 tests: merge rules -> Real untouched, ids unique; withReal and sampleOwned tests replaced.
- int2 F: plan transfers listed -> none, no pickers. int3 E: refiOverview -> refiAll. int5 A/B: owned business -> planned one with $880,000 savings (was 0); new A5: an owned one's notice is on Real.
