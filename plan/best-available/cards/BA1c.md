Card BA1c Your goal (Best available plan, Austin approved for the build Nov 25 2026)
Card BA1c Your goal (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: g.goalCf and g.goalNw in Settings beside Projection length, saved and normalized at $1.3M and $125M; CF_TARGET becomes a getter, cfTarget(g), that reads it (E.CF_TARGET stays as the $1.3M default); the Planned screen's fixed "$1.3M/mo" text and every goal figure read it and say "your goal"; the plan-end net worth line reads g.goalNw
Files: engine/98-api.js, 72-normalize.js, app/50-planned.js, app/75-settings.js, tests/unit/goal.test.js
Done when: A changed goal, either one, moves every figure that reads it; at the default BA0 shows 0 changed figures
Waits on: BA0, AF1 merged (to push)
Budget: 30k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
