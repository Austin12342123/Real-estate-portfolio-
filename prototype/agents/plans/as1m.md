# AS1 merge onto v119 (owner as1m)
Goal: merge claude/project-thread-3jkyvi (250f307, area rents) into origin/main 3c0a587 and verify it in the merged app.
Steps: merge (stamp-only conflicts), rebuild, node checks, screen checks 320/390 light/dark, size and startup before/after, union vitest, slices main / ux / design (3 max), no full run (orchestrator).
Risks: 2.6 MB of data in engine.js (artifact limit 16 MiB, startup); asset objects vs typed areas; saved portfolios must not change (no stored field, no DATA_V change).
Rollback: revert the merge commit; nothing stored changes.
Log: merge 7dd53ab. main 20261223T203623-10598 TIMEOUT at 1500 s (D01-D03, D05-D08, E01-E06, E08-E10 not run); ux 20261223T210243-17079 clean; design 20261223T213233-22196 TIMEOUT at 2400 s (K37 asset@1280 screenshot failed, K45-K48 and K50-K58 not run). Slice budget (3) used; the unrun checks need a rerun on a quiet machine.
Self-audit: 3 slices, 0 full; most of the wall time was the graders on a slow, shared machine.
