Card BA1b Seasoning (Best available plan, Austin approved for the build Nov 25 2026)
Card BA1b Seasoning (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: An asset's borrowing room joins the trust pool 12 months after a financed buy, 6 months for commercial or a business bought with no loan, and at once for a 1 to 4 unit home bought with cash
Files: engine/50-plan.js (pool seasoning), tests/unit/seasoning.test.js
Done when: Seasoning tests pass; its changes are listed for you as in BA1
Waits on: BA1, AF1 merged (to push)
Budget: 30k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
