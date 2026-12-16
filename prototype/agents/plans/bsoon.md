# bsoon (BA12) plan
Goal: (1) "Soonest bought" rank chip (earliest plan buy month; ties nw then id; unbuyable last); (2) E-BA12-1 dedupe "They cover" labels; (3) coordinator add-on: every card shows buy time "in X yr · Mon YYYY" or "Your plan cannot buy this within N years".
Misreadings: cfFirst would break month order -> soonest ranks purely by month among buyable; left-out examples are not newly listed as cards (only the cards shown get the line); N years = simulation length (TS/12, 50 by default).
Files: src/engine/93-best.js, src/app/89-best.js, tests/best/ba12*.js, best.test.js/ba10.test.js (sort list), escaped-defects.md, best-available.md.
Checks: vitest tests/best (RED first), ba12.e2e (RED on old build for dedupe), <=2 slices.
## log
- RED: ba12.e2e.js on old build (ONLY_DEDUPE): 3 FAIL 'Cash purchase, Cash purchase' at 320/390/820; full e2e on old build FAILED 24 (chip missing, no month-year)
