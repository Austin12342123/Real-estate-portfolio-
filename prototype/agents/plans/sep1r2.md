# sep1r2 plan (SEP1 round 2; ships with round 1)
Scope: samples as plans, copy-on-buy, Load my Real homes into Planned, plan figures worded as estimates. Out: Real money table (round 3), full run (orchestrator).
1. Engine: samplePlan/sampleFor (82), 83-real-copies.js (twin link h.realId, buyCopy, dueCopies, planFromReal), realLoad counts a home that is on both pages once.
2. App: 57-real-copies.js, status switch, manage card row, wording in Finances / Planned / asset / Refinances / Money pages.
3. Tests first: tests/sep1/sep1b.test.js (RED on main 21/21), sep1b.e2e.js; smp1, int2 and graders re-pinned old -> new.
4. Slices: main, sync, ux, design (max 4).
Assumption: only a buy month the user pinned (buyFix + buyYm) can be 'reached'; a month the plan picks moves with today, so it never counts as bought.
