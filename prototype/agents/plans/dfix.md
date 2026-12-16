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
- Grader: design 20261216T142208-15311 timeout at 900 s (K1-K37 all full marks; K38+ killed by the timeout); checks:K38..K58 20261216T145108-18266 timeout at 1725 s (the checks filter still re-ran K1-K36; K37+ killed); main 20261216T143733-16813 clean (tree 437ca70d6f26 = commit d83298d).
- Commit d83298d pushed to agent/dfix (E-DATE1-3..9).
- E-DATE1-10 (orchestrator relay, "Always buy on my date"): RED vitest 6 of 17 on d83298d; RED e2e review block 8 of 23 on d83298d; GREEN vitest date1 17/17, date1 e2e 641/0, d4a/d4b/timeline/unfunded/whatif/fold/refi/scroll/nwcf/vehicles ALL PASS, each-asset 3 pre-existing; full vitest 2 pre-existing fails only (SMP1 golden hashes kept by adding trust.fixed/short only on pinned assets).
- main 20261216T154300-2953 clean on tree 9a4de0ee8d1f (E-DATE1-10 tree). Slice budget 4/4 used.
