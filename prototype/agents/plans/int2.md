# int2 plan (implementer/tester, worktree /home/user/.wt/int2, branch agent/int2)
Goal: browser-test the merged AS2 + MONEY1 + REFI1 (their threads had no browser), fix defects root-cause, verify the merge, fix vitest collection of tests/as2/listing.test.mjs.
Misreadings to avoid: (1) changing plan numbers or user data (none: UI/CSS only); (2) weakening checks (none weakened); (3) building the AI search (stays OFF, not built).
Files: src/app/94b-money-page.js, style.css (inside design v10), tests/as2/*, tests/int2/int2.e2e.mjs, playbook/escaped-defects.md, plans/as2.md.
Checks: tests/int2/int2.e2e.mjs (256), tests/as2/as2.e2e.mjs (light+dark, 320/390/820), vitest; slices logic, info, ux, main (<=6, 1 worker).
## log
- RED: int2.e2e A on the pre-fix tree (HEAD src rebuilt): 40 of 211 fail (K34 x18, cut-off selects/dates/chips x22); F cents RED. GREEN: 256/256.
- Merge note: HEAD 44ddb04's committed app.js/engine.js were NOT rebuilt after the merge (#refi and #money fell back to the main page with them); the rebuild in the worktree fixes it and is committed here.
