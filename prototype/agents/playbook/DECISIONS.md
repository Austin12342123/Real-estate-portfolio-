# User decisions on the playbook (2026-11-16)
1. Commit hook: the user chose "only commit when no agent is working". STATUS: the hook is configured outside this repository (not found in repo or user settings files visible to the session), so it could NOT be changed from here. Until the user changes it in their Claude Code settings, the orchestrator satisfies it by committing WIP snapshots to the dev branch only (never main), and agents use tools/commit-owned.sh for their own commits.
2. Parallel work: the user chose "parallel in separate copies" (git worktrees via tools/worktree.sh). The orchestrator merges, then runs ONE full grader run on the merged tree before pushing main.
3. Questions: the user chose "rarely, just proceed": agents state assumptions in the report; ask only for data loss / silent money-or-time-basis changes / irreversible actions. (This overrides the playbook's earlier 'ask early' default.)
4. Adoption: yes. CLAUDE.md now carries the agent-workflow section.

- 2026-11-19 (user): ACCEPTED the loosened sync-grade basis-label check (/portfolio row/) after the asset-note text was cut at the user's request.

- 2026-12-05 (Austin): When a test run fails for a reason outside the feature (timeout, worker count, load, lost process), change only the run's parameters (for example the timeout, one worker, nothing else running, tracked background launch) and run it again. A changed parameter must never affect the feature's score: never loosen a check, threshold or grade to get a pass.

- 2026-12-13 (Austin, relayed by the orchestrator; accuracy audit): PMI "1, A": conventional loans under 20% down pay PMI, a per-loan field, default 0.5% of the loan a year, ending when the balance reaches 78% of the ORIGINAL value (CFPB). Applied in agent/acc-audit (E-ACC-9); stored conventional loans without the field take 0.5 on load (it only costs anything under 20% down).
- 2026-12-13 (Austin): investor 2-4 unit "2, A": 'Conventional 2-4 units (investor)' goes from 20% to 25% down ONLY once the Fannie Mae 75% LTV is read at a source; until then 20% stays. Status: PENDING-VERIFICATION (Selling Guide B2-1.1-01 / B2-1.2-01 defer to the Eligibility Matrix; matrix 403; Freddie guide blocked).
- 2026-12-13 (Austin): Additional Medicare tax "(a) yes": 0.9% on wages over $200,000 (single filer, IRS Topic 560). Applied (E-ACC-5).
- 2026-12-13 (Austin): equipment depreciation MACRS 7-year "yes" (200% DB, half-year, Pub 946 Table A-1). Applied (E-ACC-10).
- 2026-12-13 (Austin): business price "follow the biz buy sell": set the default multiple from BizBuySell's OWN published source. bizbuysell.com returns 403 (only a search snippet 2.7x, Q2 2026), so the 4.6x default is NOT changed: blocked on source.
- 2026-12-13 (accuracy audit, disclosed default change E-ACC-1): states with no published insurance premium use the national average ($2,470/yr for $300K, Bankrate), scaled by price; default home tax $225 and insurance $205 a month.
