# va1 plan (VA1 value-add timing)
Goal (Austin, relayed): "Value add timing: let the user set when the value add happens. The plan should assume value-add money is spent when it can be afforded. If there is enough cash to buy and close on a home, the buy passes even with, say, $4,000 of value add not yet funded; that money is funded later from rent and job pay. Every timeline in the app should show when the home can be bought and when the renovations can happen. A renovation budget of $8,000 or more should be split into even amounts over time after the buy."
Interpretation + worked example: planned home, price 200k FHA, capex $12,000, capexMonths 4, no vaStart/vaMonths set. Cash to close = down + closing only (no $12,000). After the buy the plan pays 4 equal instalments of $3,000, one per month, each in the first month the trust cash + savings above the cushion cover it (never the credit line). ARV and rent lift start the month the work is done = max(first paid + capexMonths, last paid + 1). capex $4,000 = one amount. vaStart = k (user) = instalments on months buy+k, buy+k+1, ... paid on those dates even when short (shortfall from savings, like buyFix).
Likeliest misreadings: (1) value add funded from the credit line (no: "from rent and job pay" -> cash/savings only); (2) owned homes change (no: their budget stays paid today); (3) a financed 203(k) rehab is deferred (no: it is in the loan).
Fields (additive, optional, no DATA_V bump): h.vaStart (null = as soon as affordable), h.vaMonths (null = default: 1 under $8,000, else max(2, capexMonths)).
Files: src/engine/30-loans.js (helpers), 50-plan.js (funding loop + pl.va), 60-trust.js / 70-shortfall.js / 94-afford.js (cash to close excludes deferred work), 98-api.js (exports), app 60-asset-editor.js (fields + note), 50-planned.js (row line), 79-timeline.js (Lines/Boxes line), 89-best.js only reads pl.va if needed, info.js (INFO), style.css (inside design v10 block only if needed), grader logic-grade.js (invariants), tests/va1/*.
Checks: tests/va1/va1.test.js (RED first), tests/va1/va1.e2e.js (320/390 light+dark), logic-grade invariants VA1-*.
Budget: 4 slice runs max, no full run.
Rollback: revert the va1 commit on agent/va1.

## log
- engine: 30-loans (vaLater/vaSplit/vaStartOf/needClose, valAt cmV), 50-plan (openVA/payVA/vaGap, VADONE lift, pl.va, trust[id].va, CALLS excludes asap savings), 51-va.js timeLines, 60-trust/70-shortfall/94-afford need, 72-normalize fields, 98-api exports
- fixes found on the way: CALLS/FUT hoarding (removing the last asset moved 24 purchases; timeline guard), starvation (rent/job pay went to line paydown first: birch never funded), cash-out value timing (L13.9)
- unit: tests/va1 16/16 RED->green; e2e tests/va1/va1.e2e.js 81/81 (320/390 light+dark)
- slices: logic 20261217T175710-7420 (failing 11), logic 20261223T015443-1659 (failing 8 ids), design 20261223T015547-1995 VOID (my 590 s wrapper timeout killed the runner; orphan grader left to finish, safe-kill refused)
- commit BLOCKED: fin2 live claim covers prototype/v4/* and playbook docs; commit-owned.sh needs my claim
## self-audit
budget: 3 of 4 slices (1 void), 0 full. Would do differently: never wrap run-grader in a shorter shell timeout; ask about funding source (line room vs rent/job pay) before re-pinning goldens.

## option A (Austin DECIDED Dec 23, relayed): renovation money may also come from the room left on the credit line, with a plain warning
- engine: 50-plan payVA pays each amount from the trust's cash, then the line's room (drawn on that asset, cur[id]), then savings (asap: above the cushion; vaStart: even below). pl.va[id].line + paid[].line; snapshot refreshed after a draw (E-VA1-3)
- E-VA1-2 (L9.SB2 -$19,517): exits.cost/cashIn exclude unpaid work (exits.vaUnpaid)
- 51-va timeLines: .warn ('Warning: $X of the renovation money is borrowed on the credit line') and .box ('Reno Mar-Jul'); shown on Planned row (row-va-warn), asset page (va-note, reno-note, va-warn), Timeline pane (tl-va-warn), box tag + title
- default plan NW at 28 y (today's $): 129,548,973.86 (base 129,558,090.85; WIP 124,409,870.02)
- graders: logic/va1.js VA1.3 (+line), VA1.6 (cap 50 fixture), new VA1.9/VA1.10; ref.js trustSim pays the work after the buy; logic-grade L9.vh2/L9.jb1/L12.7/L12.15/L9.12 re-pinned; jobmoney GOLDEN re-pinned
- runs: logic 20261223T044257-23392 (failing L12.15, L12.7, L9.12 + pre-existing L4.B1)
