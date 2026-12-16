# DATE1 plan (owner date1, worktree /home/user/.wt/date1, branch agent/date1 from 7e0bf3b v115)

Goal (Austin): "On every asset there should be a way to change the date the asset it bought."
Acceptance: every asset kind (home, multi-family home, commercial, business, vehicle) in each state has a date control on its own page;
planned = the Buy date panel (same calendar as the Timeline), user-set date marked "Your date", one tap "Let the app pick" back to automatic (buyIn 0);
owned = "Bought on" (1900..today), shows what changes and offers (never silently) to match "Months already paid"; vehicles = "Bought on" that sets "Years you have owned it".
Worked example: planned asset, today Dec 2026, pick Mar 2028 -> buyIn 15, plan buys it Mar 2028 or later (never earlier), buyIn stays 15 after reload; "Let the app pick" -> buyIn 0.
Misreadings avoided: (1) "change the date" is NOT a new date model: planned keeps buyIn (whole months, "not before"), owned keeps boughtOn; (2) changing Bought on never moves money by itself; (3) no migration, no DATA_V bump (additive fields only).
Files: v4/src/app/79-timeline.js, 79c-buydate-cal.js, 60-asset-editor.js, 88-inputs.js, 90-clicks.js, 47-vehicles.js, v4/src/engine/20-asset.js(+api), 68-vehicles.js, 72-normalize.js, v4/info.js, v4/style.css (latest design block only if needed); tests/date1/*.
Checks: tests/date1/date1.test.js (vitest, engine rules), tests/date1/date1.e2e.js (Playwright, every kind x state, 320/390/820 light/dark); slices logic, info, ux, main (<=5).
Budget: 5 slice runs, 0 full runs (orchestrator runs full). Rollback: revert branch commits.

## Step 1 audit (v115, before this work)

| kind | state | where the date can be changed today | gap |
|---|---|---|---|
| home (single), multi-family home, commercial, business | planned (asset page) | "Not before (months)" number box (months from today) with a date hint | no calendar, no "your date" mark, no one-tap back to automatic (type 0) |
| same | planned (Timeline) | Buy date panel: Month/Year selects, calendar (79c), Early/Mid/Late; drag a box pins it (buyIn) | no "your date" mark, no "Let the app pick" |
| same | planned, sold later in the plan | "Not before (months)" box + "Bought X, then sold Y" | as planned (no calendar) |
| same | owned (Real) | asset page "Bought on" date input (payoff card, 60-asset-editor) | no lower bound (accepted year 0001), says only "a record"; does not show what it changes; Months already paid not offered |
| same | owned, sold in the plan | "Bought on" stays (the plan sells it later; the bought date is still true) | as owned |
| vehicle (Settings > Vehicles on; always owned) | owned | "Years you have owned it" number box only | NO date control |
| equipment | - | no such kind in the app (catalog TYPES = house, commercial, business; vehicles separate) | n/a |
| any | Add flow, owned | "Bought / move-in date" (data-addmovein) | ok |
| any | Add flow / Best available "Add to plan", planned | no date at add time (added as automatic, buyIn 0) | date is set on the asset page after adding (assumption: no change to the Add flow) |
| any | Saved snapshot | read-only list shows "Bought <date>" / "Planned (buy #n)" | snapshot keeps buyIn/buyPart/boughtOn (whole portfolio JSON) |
| "sold" status | - | the app has no sold record status (only owned/planned); a plan sale keeps the buy date editable | nothing to disable |

## Log
- RED: vitest tests/date1 on v115 engine: 7 of 9 failed (E.dateOk/monthsSince/buyDate/buyDateAuto missing, vehicle boughtOn dropped, before-1900 boughtOn kept).
- GREEN: vitest tests/date1 9/9; tests/date1/date1.e2e.js 594 passed 0 failed (320/390/820 x light/dark); d4b, timeline, vehicles e2e ALL PASS.
- Slices: logic 20261216T100403-25437 clean; info 20261216T100431-25536 failing H4 (cut-list pins boughton's ending; fixed the text, sub-check verified locally); ux 20261216T100515-25711 timeout at 600 s and tree changed during it (void).
