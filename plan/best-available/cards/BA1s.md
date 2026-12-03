Card BA1s Sample plan check (Best available plan, Austin approved for the build Nov 25 2026)
Card BA1s Sample plan check (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Re-runs the 36-asset sample plan under BA1, BA1e, BA1d and BA1f against the targets the graders hold it to ($1.3M a month after tax, $125M net worth, verdict Yes and no home losing money, in grade.js and logic-grade.js). If it misses one, it re-sizes or re-orders the sample's planned assets to meet it, keeping all 36 as single units as grade.js (line 414) requires; if it cannot, it stops and brings you the new figures to rule on. Those four cards build and pass their own tests first, then publish together with this one
Files: engine/82-seeds-plan.js, 80-seeds-samples.js, tests/unit/sample-plan.test.js
Done when: grade.js and logic-grade.js pass on the sample plan under the new rules, or your ruling on new targets is in hand; the handback lists every sample asset it changed
Waits on: BA1, BA1e, BA1d, BA1f (built on their branch), AF1 merged
Budget: 30k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
