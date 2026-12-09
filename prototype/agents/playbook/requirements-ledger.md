# Requirements ledger (the user's standing rules, each with a worked example)
Orchestrator pastes applicable rows into every delegation prompt. Add a row whenever the user states or corrects a rule; keep the user's own words and the timestamp. If a row is wrong, the user corrects it, not an agent. Quotes are verbatim from the session.

| id | rule | user words (time UTC) | worked example |
|---|---|---|---|
| R1 | Portfolio = accumulation of every asset in it; no "today vs 20 years" split | "The portfolio should represent the accumulation of every asset managed inside the portfolio" (11-08 20:44) | headline = sum of assets on that page now; no separate 20-year column unless asked |
| R2 | Funding by prior assets | "every asset in this portfolio needs to be funded by the total cash flow the assets previous in the list" (11-10 20:25) | assets 1,2,3 listed, add 4: 4's down payment comes from positive cash flow + extra payments of 1-3; credit-line wait = time until those accumulate enough |
| R3 | Purchase order is monotonic | "How can asset #4,5,6,7 be funded before the second asset can be purchased?" (11-12 01:47) | if #2 is bought at month 12, #3.. cannot be bought before month 12 |
| R4 | Real vs Planned portfolios | "I haven't bought any assets yet so in the 'real' portfolio it shouldn't show that I bought any" (11-12 02:27) | Real page empty until the user marks an asset bought; Planned assumes none bought |
| R5 | Three pages; totals unique per page | "On every page the total portfolio finances should be unique to that page" (11-12 04:29) | Planned page totals count only planned assets; Real page only bought assets |
| R6 | Saved portfolio default name | "portfolio n" where n = number of saved portfolios (11-12 04:29) | 2 saved -> next default name "portfolio 3" |
| R7 | Today's dollars | "shouldn't include inflation in its pricing ... show how much the portfolio would be worth in today's dollars" (11-14 02:09); cash flow per asset also in today's dollars (11-16 04:02); label "2026*" instead of "in today's dollars", remove "year 28 outlook" (11-16 03:57) | a $1M house in 2054 shown as ~$X in 2026 dollars with the "2026*" label; main-page asset cash flow = today's value |
| R8 | Add a house | "add the house ... ask me for any information you can't find online before you post it" ; default = planned portfolio, last in order (11-14 03:01); see CLAUDE.md | 3 assets exist -> new one is #4 |
| R9 | Never resurrect/replace user data | "when the new house was added the portfolio I removed came back" (11-14 03:45); CLAUDE.md ADDITIONS + DATA_V | user removed all planned assets, app updated -> still empty + the ONE new asset appended once |
| R10 | Property manager expense | "The number shown on the main page should be included, and reflect all the assets in its category. I should be able to change the money allocated to a property manager for every asset" (11-16 03:32) | main-page property-manager total = sum of per-asset editable amounts |
| R11 | Planned portfolio targets | planned portfolio reaches 125 million net worth and 1.3 a month (11-12 04:59) | invariants NW >= 125M; monthly 1.3M AFTER TAX in today's dollars at plan end (user clarified 11-16; L8.4c) |
| R12 | Publish only when graders pass | "Publish it to the Artifact when the graders pass" (11-12 04:59) | full ledger run clean on the tree being published |
| R13 | Time to credit line shown in months | "time till credit line opens should be in months not years and months" (11-08 20:06) | "14 months", not "1 year 2 months" |
| R14 | Number boxes never lose the keyboard | "Occasionally when typing a number, the keyboard will drop out and revert back to the letter keyboard. The keyboard system is buggy." (11-17) | while a number box is focused nothing replaces it or any DOM node it sits in (same node while typing, after a pause, and when tapping from box to box); values land on blur/Enter (or a pause) and dependents update in place; boxes that never need math use the numeric keyboard (inputmode decimal/numeric), money boxes keep text so 650*3 can be typed |
| R-D2 | Design stage 2: theme 4 Editorial made rounder; Manrope for everything (all-sans, bundled offline); every page uncluttered with detail behind (i), dropdowns or sub-pages; design grade >= 92 on ALL pages (K29-K37, 320/390/430/1280, light+dark); desktop >= 900px asset beside the list, mouse drag on Buy order, hover tooltips, focus rings, documented shortcuts | "professional, modern, sleek, much less cluttered" (stage-2 brief, 11-17) | Finances opens with the verdict and the month table; Your income / Your cash and expenses / Money going out / Money coming in are collapsed groups with a one-line summary |
| R-Z1 | LATER (final published app): browser zoom keys work | "In the real published finalized app, the user should be able to zoom in and out using the same keystrokes as in chrome." (12-04) | Ctrl/Cmd +, -, 0 and Ctrl+scroll zoom the page; today the viewport meta has no user-scalable=no / maximum-scale, and no keydown handler swallows these keys: keep it that way; revisit for any standalone/app wrapper (Electron/Capacitor/PWA window), where zoom must be enabled explicitly |
| R15 | "Who helps you qualify" defaults to $0 | "Default to $0" (12-07 12:51) | new installs/unset profiles g.p1=g.p2=0; stored profiles are never rewritten |
| R16 | Vehicles count in net worth, cash flow and the plan when the Vehicles setting is on | "Yes, count them" (12-07 12:51) | switch off or no vehicles = plan figures unchanged; never rental income |

## Audit 2026-12-09 (orchestrator): every ask -> card -> status (user asked: "Ensure everything I've asked for has been accounted for")
Status: LIVE = on main/published; DONE-UNMERGED = built+pushed on its branch, waiting for a clean FULL run + independent grade; IN-PROGRESS; QUEUED; NOT-IN-MY-RECORDS = named by the user but no card/branch/details in the orchestrator's context (needs the sending session's queue.md).
| # | Ask | Card | Status |
|---|---|---|---|
| 1-2 | What-if sliders track through a pause; sliders change Details rows live | SL1 (agent/sl1) | DONE-UNMERGED, full run in progress |
| 3,12 | Finances asks monthly job money; one savings source; remove "Job money saved up" | BUY2 (agent/buy2) | IN-PROGRESS |
| 4 | Earliest safe buy date auto-picked; "Not possible" only if never; find real root cause | BUY1 (agent/buy1) partial + BUY2 | BUY1 DONE-UNMERGED (partial), BUY2 IN-PROGRESS (root cause not yet found) |
| 5,7 | 4-month cushion editable per asset; Cash after closing = savings - cash to close, months of cushion | BUY1 | DONE-UNMERGED |
| 6 | Remove Apply button | BUY1 | DONE-UNMERGED |
| 8,11 | Home/red box/Health/buy card/Timeline agree; savings cash flow +job surplus; Home Cash flow/mo includes job surplus | BUY2 | IN-PROGRESS |
| 9,10 | Home net-worth year picker + default year rule (this year / last purchase / N years after, default 5, editable); breakdown labelled with year+source and follows picked year | NW1 (agent/nw1) | IN-PROGRESS |
| 13 | Saved: tap card = read-only snapshot; "Replace current portfolio" + confirmation + auto-save before replace + save date | SP1 | QUEUED |
| - | Months between purchases (cushion waiver, timeline extends) | AG1 | LIVE v89 |
| - | Storage always saves (closed IndexedDB), clipped text | BF1, CLIP1 | LIVE v88 |
| - | Timeline per-year collapse + no text selecting | TLY1+NS1 (agent/tly1) | DONE-UNMERGED |
| - | Settings rename, header Planned/Real/Saved tabs, calculator | RN1 (agent/rn1) | IN-PROGRESS (slices clean) |
| - | Salary allocation by asset | SAL1 | QUEUED (partly BUY2) |
| - | Two accounts; Best available (200+ cards, scan workflow) | ACC2, BA0-BA7 | QUEUED |
| - | Vehicle depreciation | VH3 | LIVE v87 |
| - | Multi-job date ranges | - | already exists in app (Finances job Starts/Ends); no card |
| - | Dec 4 items: ~$30K/mo drain bug root cause + shortfall auto-place rule; AF1 4th run; buy-date calendar; furthest-purchase year label; red cash flow jumps; trust-funds label; percent changes; months without paycheck; duplicate 40% warning; Your month step graph; drag re-flow + auto-place; timeline 10 yrs past longest line + blue-line hover cash flow; months to next buy; scroll jump on drop; next down payment detail; back button keeps state; full-card dropdown tap area; cash flow in net worth tooltip; wider hands-off examples + manager fee; typed % allowed | - | NOT-IN-MY-RECORDS: needs the sending session's queue.md (some may be live in v80-v87); orchestrator cannot confirm each |
