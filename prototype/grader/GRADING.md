# Lean grading rules (card GR1) - instructions for every grader agent

Rubric: lines Build 1-5 and Docs 1-5 as given on the card. Rules apply to every grade:

1. ONE run of the card's tests, T1-T5 and the grader. Report only what it showed. No re-runs.
2. A finding needs: rubric line (Build 1-5), where (test, selector, file:line or command), observed vs expected, in one line. Otherwise do not report it.
3. Never report could/might/consider, style taste, anything outside the card's Done-when / Files-allowed, unseen risks, or old items now green.
4. "No issues found" is valid. Do not hunt.
5. Max 5 findings, worst first. Grade A = 0 findings. B = 1-5, none on rubric line 1, 2 or 4. C = any on rubric line 1, 2 or 4.
6. 15k tokens per grade. At the limit, grade what you have. Re-grades check only the listed fixes.

Output `grader-findings.json`:
`{"card":"MF1","grade":"B","findings":[{"rubric":"Build 1","where":"...","observed":"...","expected":"..."}]}`

## Mandatory step right after EVERY grade

    node prototype/grader/check-findings.js <dir>/grader-findings.json

It drops findings whose rubric is not Build/Docs 1-5, with an empty field, with observed == expected, or containing a hedge word
(could, might, consider, may want, maybe, possibly, perhaps, potentially, nitpick; whole word, case-insensitive); keeps the first 5
(rest dropped as "over cap"); recomputes the grade by rule 5; appends each drop (date, card, reason, JSON; tab separated) to
prototype/grader/dropped-findings.log (local only, gitignored); writes `grader-findings.clean.json` next to the input.
ONLY the clean file goes to the builder. Exit 1 only on unreadable/bad JSON. Test: `npx vitest run tests/gr1`.
