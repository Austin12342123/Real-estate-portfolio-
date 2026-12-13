# HAND-BACK (send exactly once; lint with tools/handback.sh --owner ID --report FILE --final)

Task: Refinances page nested in the main header (overview, how each refinance works, choose the method, linked to finance)   Owner: REFI1   Status: BLOCKED

## What changed
- New engine piece /home/user/real-estate-portfolio-/prototype/v4/src/engine/58b-refi-overview.js (refiOverview, refiSetMethod, refiSetPull, refiPulls), exported in 98-api.js; 72-normalize.js keeps cashOut.for.
- New page /home/user/real-estate-portfolio-/prototype/v4/src/app/96-refi-page.js, route 'refi' (80-render.js), header button "Refinances" next to Finances (50-planned.js), link card on Finances (65-finances.js), cash-out boxes coLtv/coRate/coTermY (85-edit-actions.js), INFO keys refi* (info.js), .rf* styles (style.css). Bundles, artifact.html and sw.js rebuilt (stamp 1e608e3b).
- Contract for the accounts feature: /home/user/real-estate-portfolio-/prototype/agents/playbook/refi-finance-link.md. Ledger row REFI1. Tests /home/user/real-estate-portfolio-/tests/refi/refi.test.js.

## Evidence of verification (ledger run ids)
- No grader run: the channel workspace has browser downloads off, so no ledger run id exists for this branch.
- node --check engine.js and app.js: OK.
- Fake-DOM render of #refi (seed plan, and seed with 3 loans set to 5-year interest-only): renders, no exceptions; Finances shows the link card. Scratch harness outside the repo.
- tests/refi/refi.test.js: 8/8 under a node shim (vitest not installed here). Engine unit files money, timeline, wide, buy2, d4c, nw1, afford, jb1, hc1, smp1, inflation, moneyview: same results on this branch as on origin/main under the same shim.

## NOT verified
- Everything in a real browser: taps on the method switches, Plan it, Remove, Show all, the boxes, toasts, the 320px header with one more button, all themes, dark mode, screen checks, full grader, vitest itself.

## What could not be done
- Screen tests and the full grader (browser downloads off in this workspace). The build session grades, tests and merges.

## Assumptions
- Methods offered: rate and term (default for a loan that comes due, as the plan always did), cash-out (75% of value, 2% costs, Settings refinance rate/term), line of credit (default for down payments). [ask-user-if-wrong]
- A cash-out source must be held 6 months, have no other refinance planned and no FHA mortgage insurance. [ask-user-if-wrong]
- "Linked to the finance feature" = money moves shaped as transfer records with account null, plus links both ways between Refinances and Finances. [ask-user-if-wrong]

## Questions for the user
none

## Failures seen (including "flaky")
- tests/buy1/buy1.test.js 6/7 under the node shim, identical on origin/main: a shim gap, OPEN until vitest runs it.

## Grader edits (assertions/thresholds/tests changed)
none (new file tests/refi/refi.test.js only)
