# Plan: bug-loan-types (B1 timeline cash-out refi what-if, B2 loan types)
Goal (user): B2 add VA, seller financing, hard money, HELOC, interest-only, subject-to, private money, 40-year; Custom stays. B1 Timeline what-if: cash-out refinance, reinvest proceeds into next down payment, rank strategies by return (BRRRR).
Misreadings to avoid: (1) changing existing loan numbers/golden plan; (2) what-if mutating the real plan; (3) inventing lender rates silently.
Work in worktree /home/user/.wt/bug-loan-types (branch claude/bug-loan-types). Claim refused (mf1fix holds v4/* in MAIN); worktree is isolated, grader runs in a worktree are not claim-blocked.
Files: v4/src/engine/12-loan-types.js (NEW, appended to LOANS, existing ids/order untouched), 20-asset.js (balloon reset only), v4/info.js (new INFO + LOAN map), v4/src/engine/58-cashout-refi.js (NEW: E.cashOutRefi, E.rankRefi, pure, never mutates S), 98-api.js (export), v4/src/app/79-timeline.js (minimal UI), grader/logic-grade.js (L13 checks).
Steps: 1 RED checks (L13) 2 loan types 3 engine refi + rank 4 minimal Timeline UI (what-if only, Apply not in scope) 5 build+stamp 6 logic slice, then info/design/ux slices as touched.
Budget: <=10 slice runs, no full run (orchestrator runs it). Golden plan unchanged: new loans are appended, no asset uses them; engine-diff style check in L13.
Honesty: VA fee 2.15% from VA funding-fee table (va.gov unreachable from this session; 2.15% is the figure the repo already uses for mfVa/S sources). Others are labelled templates (hard money from lender surveys 8-15%, 1-4 points, 65-75% LTV; HELOC prime+margin with prime 7.00% per grader S14).

## Round 2 (Austin: real numbers + Apply to plan)
- 12-loan-types.js: defaults replaced with sourced Nov 2026 figures (hard money 10.4%, HELOC 7.5%, interest-only 8.0%, 40-year 8.0%, seller 7.5%/15% down/5-yr balloon); source comments carry publisher + date. Only private money and subject-to remain labelled Template (no published survey / not a lender product). Blocked hosts: www.va.gov, www.bankrate.com (figures taken from search summaries).
- Plan engine: optional per-asset record h.cashOut = {after, ltv, rate, term, costPct}. setMonth() replaces the loan in that month, cash goes to the trust (COUT, step 1). No record = branch never runs (golden plan unchanged). normalize keeps a valid record, drops a broken one, adds no field to other assets.
- E.cashOutRefi next purchase = real plan re-run on a copy (was an estimate); E.applyCashOut = pure check + real before/after; app writes/removes h.cashOut (Apply / Undo refinance in the Timeline pane, safeCopy first).
- Checks: L13.2 (rewritten), L13.6 (rewritten), L13.9 apply+undo engine, L13.10 refusals + normalize/round trip; tests/timeline/e2e/refi.e2e.js (UI: read-only until Apply, Apply, Undo, stored portfolio equal).
- Slices planned (<=10): logic, info, design K3/K16/K21/K33/K42 (separate slices; mixed checks: runs whole J suite).
