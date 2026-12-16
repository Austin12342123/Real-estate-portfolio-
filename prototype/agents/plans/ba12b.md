# ba12b plan
Goal (Austin): "make sure every Best available card shows when the plan can buy it, on every rank and filter, and the 9 that are left out too".
Misreadings: (a) only count the left-out -> must list them as cards; (b) 'Not yet' card with a buy date reads as bought -> reword; (c) perf fix must not change any number.
Files: src/app/89-best.js, src/engine/93-best.js, tests/best/ba12*.js, escaped-defects.md.
Steps: RED tests (tests/best/ba12b.test.js + ba12b.e2e.js) -> engine: one formatter, bestWhenLine, soonest month order for left-out, lazyMonths + leftOut -> page: one cached bestAvailable call, month phase in time slices, 'Show the N left out' + 'Show more' paging -> rebuild -> GREEN.
Checks: vitest tests/best, e2e ba12/ba12b/ba5 at 320/390/820, slices logic + main.
Budget: <=4 slices.
## log
- RED: vitest tests/best/ba12b.test.js 5/6 fail on 8149b16; ba12b.e2e 24 FAIL (left/when/order), freeze 341-454 ms draw task (old tree copy).
- GREEN: ba12b.test 6/6; ba12b.e2e ALL PASS (63); ba12.e2e ALL PASS (57); vitest tests/best 97/97 (+best.test 12/12 alone); ba5, ba10, ba9, best e2e pass; ba8 first-card 1.5 s marginal on old and new tree alike.
- Slices: logic 20261216T062207-20064 clean; main 20261216T062307-20209 clean (tree d0f5e6756bcc).
