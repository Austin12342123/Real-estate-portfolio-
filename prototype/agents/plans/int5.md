# int5 plan (v115 B+ findings)
Goal (orchestrator): fix 4 findings of the independent grade of v115 (silent business cash-out drop/clamp; refi test never exercises a business; malformed money backup wipes ledger; Best 'Show more' focus loss) + 2 minor.
Misreadings to avoid: (a) changing plan numbers (NO: display only, v115 plan semantics kept); (b) merging ledgers on restore (NO: replace + prev copy stays default; only empty/invalid backup ledger is skipped); (c) weakening refi assertions (only tighten).
Files: src/engine/58b-refi-overview.js + 98-api.js (coOverCapList), src/app/{50-planned,79-timeline,94c-refi-page,88-inputs,90-clicks,94b-money-page,75-settings,80-render,89-best}.js, tests/refi, tests/int5/int5.e2e.mjs, tests/best/ba12b.e2e.js, escaped-defects.md.
Checks: vitest refi/money/accounts/best ba12b/int3; node tests/int3/int3.e2e.mjs; tests/int5 e2e RED then GREEN; slices logic, info, main (<=5).
Rollback: git revert of the int5 commit.
## log
- RED: tests/refi INT5 (E.coOverCap missing) 2 fail on 7e0bf3b; int5-evidence/int5-e2e-RED-on-7e0bf3b.txt 7/22; ba12b-focus-RED-on-7e0bf3b.txt FAILED 6
- GREEN: int5 e2e 22/22, ba12b e2e ALL PASS (69), int3 e2e 35/35, vitest refi/money/accounts/ba12b/moneyview 76/76
- slices: logic 20261216T080813-4389 clean, info 20261216T081050-5492 clean, main 20261216T081135-5889 clean
