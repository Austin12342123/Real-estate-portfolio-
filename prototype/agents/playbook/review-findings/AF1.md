# AF1 independent review (grade B-, 36a9600; full run 20261204T123052-7030 clean, tree 23cfec4bada2)
Publishable: the deck is opt-in; classic Add stays the default (AF_DECK_DEFAULT=false). Follow-up card AF1b.
1. (medium-high) Deck answers silently thrown away in afBuild (86-asset-flow.js): "What's it worth today?" (value) and "How much is left on the loan?" (bal) never set equity/net worth on owned assets; "Not before month X" (when/whenm) never sets buyIn; "Refinance later" exit is dropped (only Sell is applied). Wire them in or remove the cards; add a test that each asked question changes the saved asset.
2. Weak tests: deck tests mostly check a step is reachable; no test that typed values land on the saved asset (price, rent, tax per year vs month, dp chip, closing); none for double-tap Save, owned/commercial/business save, back from review, edit-then-return; 5-400 ms real sleeps are flaky under load.
3. (low) ARV not recomputed after price is set for 203(k) (inherited from classic): call E.autoArv at the end when arvAuto.
4. (low-med) Accessibility: focus lost on card change (activeElement BODY); pick buttons lack aria-pressed; progressbar has no name; aria-live strip re-announces each keystroke.
5. (low) afNum strips minus/exponent ("2e5" -> 25, "1.2.3" -> 1.2); negative input reads positive with no error.
6. syncDownPair fine; untested edges: down above price, price 0, empty box, "$"/commas typed.
7. Re-run full grader on merged tree (done: clean). Dark mode not exercised in the review.
