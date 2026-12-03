Card BA7 End to end (Best available plan, Austin approved for the build Nov 25 2026)
Card BA7 End to end (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Phone flows (a home that wins, a business with the better-category warning, nothing fits, a changed goal); a grep of the new screens for "today" finds none, per TD1, 393 and 320 px in all six themes, small-text and tap-size checks, grader
Files: tests/asset-flow/e2e/best-*.mjs
Done when: Clean full grader run; Quality grade A or B
Waits on: BA6
Budget: 40k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
