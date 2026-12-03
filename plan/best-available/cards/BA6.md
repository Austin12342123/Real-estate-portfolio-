Card BA6 Result (Best available plan, Austin approved for the build Nov 25 2026)
Card BA6 Result (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Result screen, Fit chip and points popup, Why this one lines, better-category box, nothing-fits screen, other options, Add to plan prefilling AF1's review, the new popups
Files: app/86-asset-flow.js, prototype/v4/info.js, tests/asset-flow/best-result.test.js
Done when: Add to plan saves the same fields as a hand-built asset; every popup opens; the point lines add up to the Fit
Waits on: BA5
Budget: 70k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
