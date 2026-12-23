# FIN2b plan (owner fin2b, worktree /home/user/.wt/fin2, branch agent/fin2 from 05311c9)
Goal (orchestrator, independent review blocker): a pinned first purchase that needs more than the cash on hand must show ONE split everywhere: beyond = need - cashAt (real shortfall), cushion = tr.short - beyond (taken from savings below the cushion); never more from savings than cashAt.
Worked examples (seed, first planned price, pinned month 0, savings $45,000, cushion $24,300): x6 need $73,300 cashAt $45,000 short $52,600 -> $28,300 short, $24,300 of cushion, all $45,000 used; x2 need $41,100 short $20,400 -> beyond 0, dips $20,400 into the cushion (no 'you are short').
Misreadings: (1) change the engine's short/money semantics (NO: display text only; check statuses unchanged); (2) change the pooled (later asset) wording (NO: no cashAt there, kept); (3) drop the 'Down payment short' panel figure (NO: it measures savings above the cushion; its how-line gains the split).
Files: engine/60-trust.js (E.shortSplit helper, funding check text/how/short, dateWarn), engine/55-finance.js (series.toLoansJob), app/60-asset-editor.js (buy note), app/50-planned.js (row uses helper), app/65-finances.js (loans note sources), engine/70-shortfall.js (downShort how), grader/grade.js (E09 title, new E10), tests/rv7 (unit + e2e), playbook rows.
Checks: tests/rv7 unit RED->GREEN, rv7.e2e RED->GREEN, grade.js E10 (main slice), finance slice, design slice. Budget: 3 slices, no full.
## log
- RED: vitest tests/rv7 3 failed (E-RV7-12 x6, x2; E-RV7-13); rv7.e2e 11 failed (E-RV7-12 x6/x2 on every page + E-RV7-13 threw). grade.js E10 added before the fix (RED not run in the ledger: slice budget 3).
- Fix: E.shortSplit in 60-trust.js; funding check / dateWarn / asset note / row / shortfall how use it; series.toLoansJob + loans note sources.
- GREEN: rv7.e2e 46/0, date1.e2e 641/0, fin2.e2e 22/0; vitest 684 pass / 3 fail (2 pre-existing on HEAD 05311c9, 1 perf timing passed alone x2).
- Ledger: main 20261223T035752-13657 timeout (600s default, browser killed at E01; void), main 20261223T040857-14899 clean (E09/E10 1/1), finance 20261223T042546-16203 clean. Design not run (budget).
