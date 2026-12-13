# HAND-BACK (send exactly once; lint with tools/handback.sh --owner ID --report FILE --final)

Task: separate money accounts (personal, trust, business) with recorded transfers, ready for a real bank later   Owner: MONEY1   Status: BLOCKED

## What changed
- /home/user/real-estate-portfolio-/data/money.js (new): ledger in its own key rep-v4-money (never in a portfolio; the plan never reads it); accounts, transfers, no-overdraft and no-future-date rules, close/reopen, refinance account picks keyed kind:assetId, bank-ready shapes + linkBank/mergeBank + provider stub.
- /home/user/real-estate-portfolio-/prototype/v4/src/app/94b-money-page.js (new): page #money (start with Personal and Trust, add/edit/close accounts, record and delete transfers, history, planned transfers from the plan with account pickers, bank card "not connected yet").
- /home/user/real-estate-portfolio-/prototype/v4/src/app/94c-refi-page.js (renamed from 96-refi-page.js): account picker on each cash-out and line draw in "Where the money goes"; module now runs before the first render.
- /home/user/real-estate-portfolio-/prototype/v4/src/app/20-state.js: routes #refi (was unreachable, REFI1 bug) and #money. 80-render.js: money route. 65-finances.js: Money accounts link card on both views.
- /home/user/real-estate-portfolio-/prototype/v4/build.py (data/money.js bundled last), info.js (5 explainers: money, moneyrec, moneyout, moneystart, moneyplan), style.css; rebuilt app.js, engine.js (stamp only), artifact.html, sw.js (stamp 3c52d5ef).
- /home/user/real-estate-portfolio-/tests/money/money.test.js (new, 20 checks). Docs: playbook/money-accounts.md (new), refi-finance-link.md, requirements-ledger.md, MODULES.md.

## Evidence of verification (ledger run ids)
- Logic grader slice clean: run 20261213T234804-1851 (on 5f26ec3 before my edits; supports only the engine logic slice).
- tests/money 20/20 and all other tests/ files identical to baseline 5f26ec3, under a local vitest-subset shim (vitest not installed; not installing what package.json lists without the user's yes). Output: /tmp/smoke/tests-mine.txt vs /tmp/smoke/tests-base.txt.
- Simulated-DOM boot of info.js/engine.js/app.js: #money, #refi, #finances, main render with no errors; synthetic click flow 11/11 ok (/tmp/smoke/flow.js).
- python3 build.py --check, stamp.py --check, node --check app.js engine.js: ok.

## NOT verified
- Every screen in a real browser (phone and desktop), all e2e/screen tests, design/info graders H2-H10, the full grader: browser downloads are off in this workspace. Whole tree after run 20261213T234804-1851 is UNVERIFIED TAIL.

## What could not be done
- Full grader and browser tests (no browser here). The build session (resumes Tue Dec 15 3 AM ET) should grade, test and merge this branch.

## Assumptions
- Records only: no plan number changes from accounts or transfers [ask-user-if-wrong].
- No account below $0 at any date; no future-dated records [ask-user-if-wrong].
- An account with history closes (kept) and only at $0; an unused one is removed [ask-user-if-wrong].
- "Start with Personal and Trust" copies the Finances savings into Personal once [ask-user-if-wrong].

## Questions for the user
none

## Failures seen (including "flaky")
- tests/best/best.test.js "is fast enough" timing check under the shim: mine 6/12 then 5/12, baseline 5/12; the other failures are identical on both trees (shim gaps). Diagnosis: timing noise of the shim run, not a code difference; recheck under real vitest in the build session.

## Grader edits (assertions/thresholds/tests changed)
none (one new test file added)
