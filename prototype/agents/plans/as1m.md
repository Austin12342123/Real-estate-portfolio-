# AS1 merge onto v119 (owner as1m)
Goal: merge claude/project-thread-3jkyvi (250f307, area rents) into origin/main 3c0a587 and verify it in the merged app.
Steps: merge (stamp-only conflicts), rebuild, node checks, screen checks 320/390 light/dark, size and startup before/after, union vitest, slices main / ux / design (3 max), no full run (orchestrator).
Risks: 2.6 MB of data in engine.js (artifact limit 16 MiB, startup); asset objects vs typed areas; saved portfolios must not change (no stored field, no DATA_V change).
Rollback: revert the merge commit; nothing stored changes.
