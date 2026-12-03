Card BA4 Runner (Best available plan, Austin approved for the build Nov 25 2026)
Card BA4 Runner (Best available plan, Austin approved for the build Nov 25 2026)
Spec: the plan doc "Best available: plan for picking your next asset" (Claude Doc, graded 84 by an outside grader; weights 40 goal / 30 safety / 20 cash return / 10 timing, newest lender rules everywhere, no switch). Template inputs: portfolio-plan/best-available-templates.json.
What it does: Main-screen runner in slices (each run's plan and its checks in separate slices), progress count, cancel, 20-run cap, cache keyed on the portfolio and goal. No background worker: the app ships as one file and the engine stays free of screen code
Files: app/87-best-run.js (new), tests/best/best-run.test.js (answer and cancel), tests/best/e2e/best-speed.mjs (the 4x CPU timing, in the browser)
Done when: Under 2.5 s for a full Homes tap at 4x CPU slowdown on the 36-asset sample and on your exported portfolio, with the run budget set from the measured base run, quick checks under 300 ms, no slice over 150 ms, same answer as a direct engine call
Waits on: BA3
Budget: 40k
Every card: run T1-T5 money tests, the grader and engine-diff; if a needed change falls outside its files, stop and hand back. Push rule applies (cards/AUTOPUSH.md).
