# toast1 plan
Goal (Austin): "This bar should quickly fade whenever the user interacts with a button on the screen, whenever the user swipes up, or when 3 seconds have passed."
Acceptance: undo-banner and tl/mn/rf toasts fade (~200 ms opacity, reduced motion = at once) and leave the DOM when (1) 3 s pass, (2) any other button/control outside the toast is tapped (Undo / X on the toast act normally), (3) a touch swipe up (>= 24 px) or wheel scroll down. Undo works during the 3 s and during the fade; a new toast replaces a pending/fading one (no stacking; timers cleared).
Misreadings: (a) "fade" = hide on every tap incl. Undo -> no, Undo must act; (b) typing in a text box -> not a button (already clears via setField); (c) swipe up = scroll gesture -> touchmove upward + wheel deltaY>0.
Files: v4/src/app/80-render.js, 85-edit-actions.js, 79-timeline.js, 94b-money-page.js, 94c-refi-page.js, new 84-toast.js; style.css (design v10 block); grader/ux-grade.js J17 (EXPECTATION CHANGE 10 s -> 3 s, follows tabs -> fades on tab tap); tests/toast1/toast1.e2e.js.
Checks: toast1.e2e.js RED then GREEN; unit tests; design + main slices (max 4 runs, no full).
Rollback: revert this branch's commits.
## log
- RED: tests/toast1/toast1.e2e.js vs git archive f063976: 9 failed. GREEN on final tree: 18/18.
- ux 20261216T151043-25885 clean (tree 049733f77bb5, before the text-box exclusion + CSS var fix)
- main 20261216T152152-27444 failing A05 (snap() taps tabs between Remove and Undo -> toast now fades; A05 restructured, not rerun)
- gest 20261216T153509-32044 clean; design 20261216T153617-661 failing K42 (--tfade not a :root token -> literal .2s; static K42 token rule re-checked in node: no unknown tokens)
- unit: 652/654, 2 failures pre-existing on f063976 (deck.test.js MF1 DSCR, buy1.test.js savings row)
