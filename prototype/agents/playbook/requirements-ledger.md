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
| R-BUY2 | Total cash flow includes the job; one savings series; no "Job money saved up" box (reverses the earlier typed-override rule: tests T2 and L12.15/16/20 were updated, see hand-back) | "1, yes it should include job surplus. 2, correct I didn't put any job money saved up. I'm not sure why there's a difference between job money and total saved money. You should try to remove this section." (12-09) | Home / Real / Planned Cash flow / mo, ledger total, breakdown total, saved summaries = rent cash flow + E.jobCfAt (job pay after living costs, debts, vehicles, extra payments), labelled by the cf-basis note; first-purchase cash = plan savings L (today's cash + job money each month); h.jobSavedOverride no longer exists (a nonzero stored value becomes one note on the asset, 0 is dropped) |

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
| - | Two accounts; Best available (200+ cards, scan workflow) | ACC2, BA0-BA7 | ACC2 QUEUED; BA0 DONE-UNMERGED (agent/ba0: spec playbook/best-available.md, E.bestAvailable, #best page, 12 catalog entries; no full grader run yet); BA1 DONE-UNMERGED (agent/ba12: 48 curated homes in src/engine/91b-best-homes.js, 55 house candidates with the existing ones; 18 regions, 4 price bands, 5 loan types; none scanned); BA2 DONE-UNMERGED (agent/ba12: 47 curated multi-family entries in 91c-best-multi.js, 54 candidates; 2 to 48 units, 19 regions); BA3-BA7 QUEUED (catalog growth, see spec s5) |
| - | Two accounts on one login (switch from the header; each its own portfolio, Saved list, settings; all on the device, no server): Austin chose "Switch between portfolios under one login" (12-11) | ACC2 (agent/acc2) | IN-REVIEW (DONE-UNMERGED): data/profiles.js + src/app/06-profiles.js; Account 1 storage untouched, Account 2 under prefix rep-acct2: and IndexedDB rep-v4-store-acct2; no DATA_V bump; waiting for a clean FULL run |
| - | Best available (200+ cards, scan workflow) | BA0-BA7 | BA6 DONE-UNMERGED (agent/ba6: E.bestScan sliced scan + E.bestPre prefilter [DSCR rule, LTV rule, cash ceiling], default maxScan 400, state fingerprint incl. S.g/S.p, property test prefiltered == full on 4 plans, 800-entry perf test); BA7 DONE-UNMERGED (agent/ba6: region + loan filters, saved under rep-v4-best-filters, active-filters line + Clear all, card region/beds/baths/sqft); BA1-BA5 other branches |
| - | BA8 Best available follow-up (review of v103) | BA8 | DONE-UNMERGED (agent/ba8: results render incrementally while scanning - E.bestScan partial(), 'Scanned N of M' line, best-so-far cards refreshed in place, cancel on leave; scan runs promising candidates first (order only); first card about 0.7-1.1 s, scan done still about 8.7 s (planner 36 ms x 203, not changed); hands-off managerPct pool-route 3 / landscaping 4 match E.managerFeeSizePct; Atlanta ranch names made unique; tests/best/ba8.test.js, ba8.e2e.js) |
| - | Best available (200+ cards, scan workflow) | BA0-BA7 | QUEUED |
| - | BA3 Best available catalog data: commercial to 50 | BA3 | DONE-UNMERGED (agent/ba34: 47 new curated entries in src/engine/91d-best-commercial.js, 16 regions, 7 property types, comm25/sba504/sellerc/bridge; none scanned; tests/best/catalog-ba34.test.js; open conflict: best.test.js limit-50 vs scan cap 60, see hand-back) |
| - | BA4 Best available catalog data: businesses to 50 | BA4 | DONE-UNMERGED (agent/ba34: 47 new curated entries in src/engine/91e-best-business.js, 30+ industries, $53K to $10.5M, sba7a/sellerb/bankbiz, hands-off entries use the MF2 size percent; none scanned) |
| - | Vehicle depreciation | VH3 | LIVE v87 |
| - | Multi-job date ranges | - | already exists in app (Finances job Starts/Ends); no card |
| - | Dec 4 items: ~$30K/mo drain bug root cause + shortfall auto-place rule; AF1 4th run; buy-date calendar; furthest-purchase year label; red cash flow jumps; trust-funds label; percent changes; months without paycheck; duplicate 40% warning; Your month step graph; drag re-flow + auto-place; timeline 10 yrs past longest line + blue-line hover cash flow; months to next buy; scroll jump on drop; next down payment detail; back button keeps state; full-card dropdown tap area; cash flow in net worth tooltip; wider hands-off examples + manager fee; typed % allowed | - | NOT-IN-MY-RECORDS: needs the sending session's queue.md (some may be live in v80-v87); orchestrator cannot confirm each |

## Dec 4 list audit 2026-12-09 (static code/git check on main d8e0d1b; NOT browser-verified; item meanings are the orchestrator's best reading of terse labels)
Counts of 21: LIVE 3 | PARTIAL 10 | NOT DONE 2 | UNCLEAR / needs user 5 | NOT-IN-REPO 1.
| # | Item | Status | Card |
|---|---|---|---|
| 1 | ~$30K/mo drain bug root cause | UNCLEAR: no repro portfolio, no recorded fix | D4-1 needs the user's portfolio/screenshot; BUY2 is reproducing "Not possible" meanwhile |
| 2 | Shortfall auto-place rule (first month cash flow not negative, savings not falling, trust can afford, cushion covers 8-9 months) | PARTIAL: AG1 gap rule (cushion setting default 4, waived if cushion covers it) only; no cash-flow/savings-trend test; cushion not 8-9 | D4-2 (changes numbers: goes first after BUY2). Question: is the 8-9 months the same as the gap cushion (default 4)? |
| 3 | AF1 4th run | NOT-IN-REPO (AF1 = add-asset deck, merged) | none unless the user says what it means |
| 4 | Buy-date calendar | PARTIAL: year/month + early/mid/late picker, no calendar | D4-4 |
| 5 | Furthest-purchase year label | UNCLEAR (no label found) | D4-5 |
| 6 | Red cash flow jumps | PARTIAL: red = negative only, no jump marker | D4-6 |
| 7 | Trust-funds label | LIVE ("Funded by the trust", "Next the trust funds") | - |
| 8 | Percent changes | UNCLEAR (no yoy % display found) | D4-8 |
| 9 | Months without paycheck | LIVE (Finances: months you could last if job income stops) | - |
| 10 | Duplicate 40% warning | UNCLEAR (no 40% warning in code) | D4-10 needs screenshot |
| 11 | "Your month" step graph | PARTIAL: card with picture, not inspected | D4-11 |
| 12 | Drag re-flow + auto-place | PARTIAL: drop pins asset, others re-flow, no animation | D4-12 |
| 13 | Timeline 10 yrs past longest line; blue-line hover cash flow | DONE (agent/d413, pending full grader) | D4-13 |
| 14 | Months to next buy | PARTIAL: "Next buy: X in Y", unit unchecked | D4-14 |
| 15 | Scroll jump on drop | PARTIAL: no test that scroll is kept after a Timeline drop | D4-15 |
| 16 | Next down payment detail | PARTIAL: exists (need, pool, room, cash, month), match unclear | D4-16 |
| 17 | Back button keeps state | PARTIAL: no test that sections/scroll survive Back | D4-17 |
| 18 | Full-card dropdown tap area | UNCLEAR (hit area unverified) | D4-18 |
| 19 | Cash flow in net worth tooltip | DONE (agent/d413, pending full grader) | D4-13 (with the hover) |
| 20 | Wider hands-off examples + manager fee | PARTIAL: manager fee MF1 live; hands-off example set not found | D4-20 |
| 21 | Typed % allowed in fields | DECIDED (Austin: "Yes accept it"), D4-21 built on agent/d421: a % typed in a $ box is converted to dollars with the field's natural base (E.pctToDollars, data-driven map PCT_RULES in src/engine/93-pctbox.js), a snapshot taken at typing (live hint '20% of the price = $60,000', blur note says it is fixed at today's value); no base (cash, rent, price, one-off amounts, gross pay) = 'There is nothing to take a percent of here, type dollars'. Percent boxes unchanged. Checks: tests/unit/pctbox.test.js, tests/d421/d421.e2e.js, ux-grade J14/J27 wording | D4-21 closed pending orchestrator full run |
Queue order: BUY2 (changes numbers), SP1, D4-2, then D4-13/19, D4-15/17/12 (test-first), the rest, then two accounts, Best available.

## Dec 4 clarifications from the user (relayed 2026-12-09, orchestrator updates)
- #1 ~$30K/mo drain: user fixed some numbers and it went away. CLOSED, not a bug, no card.
- #2 auto-place rule: its cushion is the SAME editable per-asset cushion as the buy-date cushion (default 4 months, editable on the asset screen); drop the separate 8-9 month figure. Card D4-2 uses h.cushion.
- #5 furthest-purchase year label: "When the user adds an additional asset, the year that determines this asset should reflect the net worth the user would have when the asset bought at the furthest date from the present." Covered by NW1 (Opens-on rule "the year the last asset is bought"); fold into NW1, no separate card. NW1 must make this the behaviour when the last asset changes.
- #8 percent changes = manager fee %: "The percent the person managing it should increase proportionally to the total cost of the business and how much revenue it generates. The manager fee should be reflective of what it would be in real life." Card MF2: per-business manager fee % follows real-world pay for its size/revenue (dollar pay rises with size, % of revenue usually falls); stays a % of revenue.
- #10 duplicate 40% warning: an error/warning message (the 40% one) appeared twice on the same screen; it must show once. Card D4-10: find the 40% message (not found by grep of src; may be built from a number), failing test first.
- #20 wider hands-off examples: more example businesses that run hands-off with a manager, added on Dec 4 with the manager-fee change. Card D4-20: check what landed (MF1 examples) and add the rest.

## SMP1 (Austin, 2026-12-11): samples follow the real portfolio
- Verbatim: "every sample portfolio in the app should update itself from the real portfolio. When an asset is added to the real portfolio, every sample that can be viewed or loaded should include that asset, placed in the proper buy order within the sample."
- SMP1 (agent/smp1): DONE-UNMERGED. Reading used: real = the user's owned assets; derived at load time (E.sampleFor/withReal), nothing stored but S.sampleIds, no DATA_V bump; owned assets sit oldest-first before planned ones; duplicates (same id or address) skipped; empty real = byte-identical samples (tests/smp1 golden hashes). OPEN QUESTION for Austin: "real portfolio" may instead mean the app's own default portfolio (ADDITIONS list); then every sample would also receive each ADDITIONS asset (this would move sample numbers).
