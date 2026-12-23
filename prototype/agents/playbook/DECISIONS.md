# User decisions on the playbook (2026-11-16)
1. Commit hook: the user chose "only commit when no agent is working". STATUS: the hook is configured outside this repository (not found in repo or user settings files visible to the session), so it could NOT be changed from here. Until the user changes it in their Claude Code settings, the orchestrator satisfies it by committing WIP snapshots to the dev branch only (never main), and agents use tools/commit-owned.sh for their own commits.
2. Parallel work: the user chose "parallel in separate copies" (git worktrees via tools/worktree.sh). The orchestrator merges, then runs ONE full grader run on the merged tree before pushing main.
3. Questions: the user chose "rarely, just proceed": agents state assumptions in the report; ask only for data loss / silent money-or-time-basis changes / irreversible actions. (This overrides the playbook's earlier 'ask early' default.)
4. Adoption: yes. CLAUDE.md now carries the agent-workflow section.

- 2026-11-19 (user): ACCEPTED the loosened sync-grade basis-label check (/portfolio row/) after the asset-note text was cut at the user's request.

- 2026-12-05 (Austin): When a test run fails for a reason outside the feature (timeout, worker count, load, lost process), change only the run's parameters (for example the timeout, one worker, nothing else running, tracked background launch) and run it again. A changed parameter must never affect the feature's score: never loosen a check, threshold or grade to get a pass.

- 2026-12-23 (Austin, relayed by the orchestrator to va1): VA1 funding OPTION A: renovation money (value-add amounts paid after the buy) may be paid from rent, job pay, savings and cash, PLUS any room left on the credit line, with a plain warning wherever the plan, the asset or the timeline shows the renovations whenever the credit line pays for work.
