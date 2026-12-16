# dfix plan (owner dfix, worktree /home/user/.wt/dfix, branch agent/dfix from f063976)

Goal: fix 7 reviewed DATE1 defects (orchestrator list): vehicle years owned stale; current-month buy date reads as automatic; restore text omits vehicles/example edits; bdRow shows this month when plan cannot buy; select focus lost; '1th'; dateOk load order.
Misreadings avoided: (1) no change to what buyIn means in old saves (buyIn 0 without the new additive flag stays 'app picks'); (2) typed years owned is kept only when no Bought on date; (3) no migration, no DATA_V bump.
Files: v4/src/app/47-vehicles.js, 79-timeline.js, 75-settings.js, 85-edit-actions.js; v4/src/engine/68-vehicles.js, 72-normalize.js, 98-api.js; built v4 files; tests/date1/*; escaped-defects.md (E-DATE1-3..9).
Claim: tests/date1/*, plans/dfix.md (v4/* is held by fin1 in its own worktree; isolation by worktree per ORCHESTRATOR.md line 13).
Checks: vitest tests/date1 (RED then GREEN), date1.e2e.js new section (RED then GREEN), slices design + main (<=4 runs, no full).

## Log
- RED: vitest tests/date1 3 of 12 failed on f063976 (E-DATE1-3/4/9); DATE1_ONLY=review date1.e2e.js 12 of 17 failed (E-DATE1-3..8).
- GREEN: vitest tests/date1 12/12; date1.e2e.js 635 passed 0 failed (all views); vehicles, d4b, cal3, timeline e2e ALL PASS; each-asset.e2e 3 fails identical on base f063976 (pre-existing).
- Full vitest: 4 fail; 2 timing (pass alone), deck.test + buy1.test fail identically on base f063976 (pre-existing).
