# sep1 plan (SEP1 round 1)
Scope: Real and Planned own consistent plans (spec S0-S3); fix E-SEP1-1. Out: copy-on-buy, load Real into Planned, samples, charge wording, money table.
1. Engine: plannedOnly / realOnly copies; Real loans and rent carried to lender checks only (realLoad); E.plan on a mixed list unchanged.
2. App: each page and asset page runs on its own portfolio's copy.
3. Tests first (tests/sep1, RED on main 20/22 unit, 31 e2e), then graders re-pinned old -> new.
4. Slices: main, sync, design, logic (max 4). No full run (delegated scope).
Log: slices 20261223T203213-8537 (main, timeout), 20261223T212119-18625 (checks, timeout), 20261223T214741-23692 (sync, failing), 20261223T220227-24891 (sync, failing G7/G9).
