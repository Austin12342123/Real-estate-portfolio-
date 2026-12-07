# hc1 plan/log (HC1: remove required cushion; job-stops runway counts all other income; verify Health math)
Goal (user): "Remove the required 6-month cash cushion as a condition for buying a home"; "If the paycheck stops must count ALL money coming in"; "I think the Health math is wrong".
Misreadings: (a) delete the reserve field (no: kept as the user's OWN optional reserve, default 0); (b) cash-runs-out is also a cushion (no: cash < 0 stays a hard fail); (c) runway 3-month amber is a cushion (kept; it is a separate Health row the user listed).
Files: v4/src/engine/{40-taxes,55-finance,60-trust,65-checks,70-shortfall,82-seeds-plan}.js, v4/src/app/{45,50,60,65,75,79}, v4/info.js, graders (finance/logic/sync/ux), tests/hc1.
Log: RED = vitest tests/hc1 (11 failed / 16) + e2e (before fix). Slices: logic 20261207T034222-3026 clean; finance 20261207T034256-3122 (F2 fail: P0 lacked rsvV marker), 20261207T034455-3367 clean.
