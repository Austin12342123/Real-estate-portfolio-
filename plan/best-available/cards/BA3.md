Card BA3 Score and messages (Best available plan, Austin approved for the build Nov 25 2026)
Card BA3 Score and messages (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Gates read from Can I buy this?, the 100 points, on pace against your goal, ranking, better-category check, nothing-fits month search with fixes from the shortfall panel
Files: engine/93-best.js, 98-api.js, tests/unit/best-score.test.js, tests/fixtures/money.js (adds a 15-door portfolio)
Done when: Golden results on 7 fixtures (empty, T1, T2, T4 and T5 from tests/fixtures/money.js, the 36-asset sample plan, the new 15-door portfolio), one per message path, plus a changed-goal case
Waits on: BA1, BA1b, BA1c, BA1d, BA1e, BA1f, BA1s built, BA2, BA2b; publishes after BA1s
Budget: 70k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
