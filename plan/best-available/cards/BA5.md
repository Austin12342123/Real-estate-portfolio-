Card BA5 Entry and cards (Best available plan, Austin approved for the build Nov 25 2026)
Card BA5 Entry and cards (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: The dropdown button and the 5 or 6 cards in AF1 style, the goal line's Change editor, the Cash card
Files: app/86-asset-flow.js, app/70-add-flow.js, tests/asset-flow/best-cards.test.js
Done when: Tap tests for each card path, Find it from the first card, a goal change saved to Settings
Waits on: AF1 merged, BA4
Budget: 60k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
