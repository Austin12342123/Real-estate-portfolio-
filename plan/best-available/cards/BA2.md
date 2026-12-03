Card BA2 Candidates (Best available plan, Austin approved for the build Nov 25 2026)
Card BA2 Candidates (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Templates, tags, filters, size bands, loan choice, quick checks against the base plan, the Cash card limit, "not before" month, all pure functions
Files: engine/93-best.js (new; the build picks it up by name order), 98-api.js (exports), tests/unit/best-candidates.test.js
Done when: Each candidate builds through newAsset and applyLoan exactly like the Add flow; band, filter and quick-check tests pass; on every BA3 fixture the quick score's top 4 holds the full-run winner
Waits on: BA1, BA1b, BA1d, BA1e, BA1f, BA1s built (it uses their gates, limits, manager pay and seasoning; it can build on their branch before they publish), BA2b (its tags), AF1 merged (to push)
Budget: 50k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
