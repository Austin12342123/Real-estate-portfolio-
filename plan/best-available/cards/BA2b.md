Card BA2b 30 templates (Best available plan, Austin approved for the build Nov 25 2026)
Card BA2b 30 templates (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: The 30 templates above (the two-tenant retail building among them), with the inputs saved in portfolio-plan/best-available-templates.json (price, rent or revenue and margin, monthly tax, insurance and HOA or other costs, management, down payment, rehab, value after repair, rate where it differs, starting manager pay percent for a business), each with its tier, kind and work tags, why text and basis note, and "More examples (N)" on the Examples screen; an Other monthly costs field for single homes (the short-term and mid-term rentals use it)
Files: engine/90-examples-data.js, 30-loans.js (other costs on single homes), app/70-add-flow.js (the Examples screen), tests/unit/examples-30.test.js
Done when: Every new template passes its own Can I buy this? at template size under the rates BA1 shipped: homes at cash flow 0 or more, DSCR at its lender minimum after its manager pay, FHA 3 to 4 units self-sufficient. The test regenerates the table from the engine and the handback replaces this plan's table with it, so nothing is matched to estimates
Waits on: BA1, BA1d, BA1f, AF1 merged (to push)
Budget: 50k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
