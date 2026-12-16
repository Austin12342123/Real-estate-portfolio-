# int3 plan (worktree /home/user/.wt/int3, branch agent/int3)
Goal: fix grade-B findings of v114: money ledger in backups (data loss), prefixed storage-event sync, SW share URL caching, share-target INFO, refi rate-and-term costs + break-even + business debt cap, rfseg disabled contrast.
Misreadings to avoid: (1) restore must not wipe a ledger when the backup has none; (2) rate-and-term costs must not silently change plan numbers (REFI1 default says the plan rolls over with no costs) -> shown as an estimate, plan unchanged, asked in hand-back; (3) cap applies to new cash-outs and skips stored over-cap ones (warn shown).
Files: data/money.js, data/accounts.js, data/profiles.js, src/app/20-state.js, 90-clicks.js, 94b-money-page.js, 82-bug-report.js, 95-gestures-boot.js, 86-asset-flow.js, 94c-refi-page.js, 85-edit-actions.js, src/engine/58*.js, 50-plan.js, sw.js, info.js, style.css, grader/info-grade.js, tests/int3/*, tests/refi/*.
Checks: RED first: tests/int3/int3.e2e.mjs (A backup, B prefix sync, C sw, D info, E refi UI, F contrast) + tests/refi vitest; then GREEN; unit suites; int2/as2 e2e; slices logic, info, ux, main (<=5).
Budget: 5 slice runs, no full run.
## log
- RED: tests/int3/int3.e2e.mjs on 8149b16 -> FAILED 11/35 (int3-evidence/int3-e2e-RED-on-8149b16.txt); tests/refi INT3 block on 8149b16 engine -> 6 failed.
- GREEN: int3 e2e 35/35; vitest refi 15/15 money etc 128/128; int2 e2e PASS 258; as2 e2e PASS.
- Slices: logic 20261216T060707-13872 failing L13.6/L13.9 (cap applied to houses) -> cap limited to businesses; logic 20261216T061056-16337 clean; info 20261216T061126-16561 failing H2 (deck visit too fast) -> waitForSelector; info 20261216T061337-17600 clean; main 20261216T061427-17962 clean (tree 5e2c54eeb38b).
