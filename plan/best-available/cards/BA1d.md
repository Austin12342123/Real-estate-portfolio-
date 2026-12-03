Card BA1d New lender gates (Best available plan, Austin approved for the build Nov 25 2026)
Card BA1d New lender gates (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: FHA self-sufficiency on every unit, one FHA loan until paid off, Fannie reserves on hand, the CMBS debt yield, the agency sponsor test, the 10-property cap
Files: engine/60-trust.js, 90-examples-data.js (MINDSCR), tests/unit/lender-gates.test.js
Done when: A test per gate; its changes are listed for you as in BA1
Waits on: BA1, AF1 merged; publishes with BA1s
Budget: 40k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
