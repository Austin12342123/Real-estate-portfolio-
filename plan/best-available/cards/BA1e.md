Card BA1e Limits and saved loans (Best available plan, Austin approved for the build Nov 25 2026)
Card BA1e Limits and saved loans (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Loan limits by units and year (2027 once out, growing with home prices later), county loan-limit and VA eligible settings, the "Used VA before?" and 504 down-payment questions on those loans, the cash-out refinance rate and the 75% or 70% cap on a single rental's own refinance, and moving planned assets on catalog loans to the new rates while owned assets and typed rates keep theirs
Files: engine/72-normalize.js, 10-catalog.js (limits), 50-plan.js (refinance cap), app/75-settings.js, app/60-asset-editor.js (the two loan questions), tests/unit/lender-limits.test.js
Done when: A test per limit, setting and question; a saved portfolio loads with owned rates unchanged and planned catalog rates moved; its changes are listed for you as in BA1
Waits on: BA1, AF1 merged; publishes with BA1s
Budget: 40k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
