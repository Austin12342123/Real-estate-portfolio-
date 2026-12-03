Card BA0 Diff tool (Best available plan, Austin approved for the build Nov 25 2026)
Card BA0 Diff tool (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Engine-diff learns to read an exported portfolio, list every changed figure instead of stopping at the first, and take an expected-changes file written from a card's spec before it runs (the fields the card is meant to move, such as the rate, payment and verdict of assets on a changed loan and every figure downstream of them), so a card meant to change figures passes the push gate only when nothing outside that list moves
Files: prototype/grader/engine-diff.js, tests/unit/engine-diff.test.js
Done when: A planted change is found; a change inside the expected fields passes and one outside them fails; every other push-gate check stays as it is
Waits on: AF1 merged (to push)
Budget: 30k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
