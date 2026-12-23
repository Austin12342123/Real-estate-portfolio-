# pin1 plan (PIN1: pinned buy dates stored as a calendar month)
Goal (Austin): "Yes" to storing pinned buy dates as a calendar month; a pinned month never drifts.
Interpretation: buyFix assets get h.buyYm 'YYYY-MM'; E.pinSync(S, todayIso, savedIso) sets buyIn = max(0, months from today's month to buyYm) before planning; buyYm < this month => buys this month, text 'Your date (Mon YYYY) passed; the plan buys it now.' (buyYm kept, not moved).
Example: pin Mar 2027 on 2026-12-17 (buyIn 3, buyYm 2027-03); ?today=2027-02-16 => buyIn 1, panel Mar 2027; ?today=2027-05-01 => buyIn 0, "passed".
Legacy: buyFix without buyYm -> buyYm = saved date (IDB updatedAt / Saved savedAt / backup savedAt) + buyIn, else today + buyIn. buyIn without buyFix: unchanged meaning. No DATA_V bump.
Misreadings: (1) changing 'not before' typed months to calendar (no: only buyFix); (2) moving passed dates (no: kept, says passed); (3) DATA_V migration (no: additive normalize).
Files: v4/src/engine/72-normalize.js, 98-api.js, v4/src/app/20-state.js, 79-timeline.js, 58-saved/85-edit-actions/90-clicks/82 (load sites), tests/pin1/*, logic-grade.js.
Checks: tests/pin1/pin1.test.js (unit), tests/pin1/pin1.e2e.js (playwright), logic-grade L-PIN1, slices main ux sync design (4 runs max).
Rollback: revert commit on agent/pin1.
## log
- RED: tests/pin1/pin1.e2e.js against HEAD 1af0523 (git archive copy): panel Apr/Jun/Aug 2027 instead of Mar 2027, no buyYm, then TypeError (E.ymAt missing); unit tests 3/9 fail before fix.
- GREEN: tests/pin1 unit 9/9, e2e 18/18; date1 e2e 641/0; rv7 e2e 22/0; vitest full: 3-4 failures that also fail on the 1af0523 baseline copy (BUY1 source regex, BA0 perf, deck MF1 DSCR null; BA5 perf intermittent under load).
- Engine: ymOk/ymAt/ymIndex/pinSync in 72-normalize (exported); normalize keeps buyYm only with buyFix; buyDateAuto drops it; buyDate(S,id,pl,todayIso) adds ym/passed.
- App: PLAN() runs pinSync(today); startup pinSync with the IDB save time; Saved/safety-copy/backup loads; tlPick/tlMove write buyYm; typed Not before drops it; passed wording in bd-mark/bd-say/buyin-note.
- logic-grade L12.23 added (new check, 1 pt).
