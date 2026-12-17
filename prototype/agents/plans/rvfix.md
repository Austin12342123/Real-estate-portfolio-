# rvfix plan (v117 review defects 1-8)
Goal: fix 8 independently reviewed defects (orchestrator prompt), each RED check -> E-RV7-n row -> fix.
Misreadings to avoid: (a) row "real cash used" = saved cash + trust.short (not the whole need incl. job money); (b) firstLoanOver stays a per-home "own first loan" allowance but only ONE live-in program first loan (FHA/203k/VA) gets it per month (you live in one home at a time); (c) toast keeps 3 s default, only pauses while focused/hovered/touched.
Files: v4/src/engine/50-plan.js, 60-trust.js, 65-checks.js; v4/src/app/50-planned.js, 60-asset-editor.js, 65-finances.js, 79-timeline.js, 84-toast.js, 85-edit-actions.js; tests/rv7/*; grader logic-grade.js, sync-grade.js, ux-grade.js, grade.js (main); playbook docs.
Checks: vitest tests/rv7 (engine), tests/rv7/rv7.e2e.js (UI), grader slices design/main/ux/sync (budget 4, no full).
Rollback: git revert of the branch commit.
## log
- RED engine: vitest tests/rv7 3 failed / 3 passed on 0eaf3a4 engine (0% FHA exempt 33,500 > 23,001; five FHA at 85%; S.p null 'out of your savings').
- RED UI: tests/rv7/rv7.e2e.js on a copy of 0eaf3a4: 8 failed (row $20,700 vs $41,100, no plan-short, buyin-note old text, no Right now head/sub, tlMove 'not before month 25', tl-toast not held).
- GREEN: vitest tests/rv7 6/6; rv7.e2e 22/0; date1.e2e 641/0; toast1.e2e 17/1 (reduced-motion 162-170 ms timing, same failure on the 0eaf3a4 copy).
- Pre-existing vitest failures (same on 0eaf3a4 copy): deck.test.js MF1 tap test, buy1.test.js savings-row source regex. BA0 timing test failed once under full parallel vitest, passed alone x2.
