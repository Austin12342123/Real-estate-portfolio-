# Best available: plan for picking your next asset

Nov 25, 2026 · @Austin

## Summary

Best available picks the next asset that moves you furthest toward your own goal without failing a lender test. Your goal is a setting you own: monthly after-tax cash flow, adjusted for inflation like every money figure in the app, by the end of your plan (now $1.3M a month by 2046, 20 years), with a net worth goal beside it ($125M). It runs on the engine the app already has and the same lender rules as Can I buy this?, so it never picks a buy that screen says No to.

- **Where:** a Best available button in each category dropdown (Homes, Commercial, Businesses), under + Add an asset and View assets.
- **Your goal:** a new Goal setting in Settings, beside the projection length, drives every goal figure in the app, and the first Best available card shows it in one line with a Change link.
- **Inputs:** up to 6 short swipe cards, every one with a default: kind (with your goal shown on top), live-in (Homes only), when, loan, how hands-on, and how much of your cash it can use. Find it works from the first card, so the cards never get in your way.
- **Candidates:** 46 templates, the app's 16 plus 30 new ones, sized to what you can fund in the month you pick. Each result is a target to shop for, not a listing.
- **Scoring:** lender gates first (pass or out), then 100 points: goal 40, safety 30, cash return 20, timing 10. The buy that adds the most toward your goal earns the full 40 goal points. The app explains points wherever it shows them.
- **Newest lender rules everywhere:** every rate and rule in the loan catalog gets a checked Nov 2026 value or a stated reason it stays, and the new rules apply on every page and number: Can I buy this?, the plan, Finances, loan presets and templates. There is no switch.
- **On track:** every result shows how many buys like it would close the gap to your goal, against how many your plan has room for.
- **Better category:** it always checks the other categories too, and warns when one scores 10 or more points higher.
- **Nothing fits:** it says so, names the asset in the category that needs the least cash, what is missing, and the earliest month it fits.
- **Add to plan:** opens the new asset deck's review card with every answer filled, so you check it once and save.
- **Speed:** at most 20 full engine runs per tap, about half a second on a laptop and at most 2 seconds on a slow phone, and the screen never freezes.
- **Build:** 15 small cards, about 660k tokens.

## What you decided

Both earlier questions are settled, and nothing else waits on you.

1. **Score weights:** kept as they were: goal 40, safety 30, cash return 20, timing 10, with a 10-point gap for the better-category warning.
2. **Lender rules:** the newest rules apply on every page and number, with no switch. BA1's handback lists every verdict and figure that changes on your exported portfolio and the 5 sample portfolios, so you can see what moved. It then publishes under your push rule like any other passing card.

## What it builds on

Nearly everything Best available needs is already in the engine on the AF1 branch, so it adds a goal setting, 30 templates, a search and a score, not new money math.

| Already in the app | What Best available uses it for |
| --- | --- |
| 16 example templates: 4 tiers each of homes, multi-family, commercial and businesses, with your saved edits (90-examples-data.js) | The starting assets it sizes and tests, now joined by 30 more |
| newAsset, applyLoan, mfDefaults | Builds each candidate the same way the Add flow does |
| The plan's trust queue and each asset's "not before" month | When the candidate can be bought, after the assets before it |
| Plan-end after-tax cash flow against the cash-flow target (a fixed CF\_TARGET in src/engine/98-api.js, exported as E.CF\_TARGET; src/app/50-planned.js also prints "$1.3M/mo" as text) | How far each candidate moves you toward your goal, once the target reads your Goal setting |
| Projection length in Settings (20 years by default) | When your goal is due |
| Can I buy this? (60-trust.js): 14 tests: cash to close, lender DSCR, loan-to-value, loan size, debt-to-income, reserves, if the paycheck stops, carry, cash flow, cap rate, balloon, vacancy stress, rate stress, concentration | The pass-or-out gates (its hard fails) and most of the safety score |
| The shortfall panel ("Raise $X, about N months of cash flow") | The nothing-fits message |
| AF1 deck answers and its review card | Add to plan, prefilled |

Your finances feed it without new questions: savings, typed job money (counted as real cash), trust savings, emergency months, the debt-to-income limit in Settings, and the one inflation rate. Money shows in the money view you picked, as everywhere else. All new copy follows TD1: no "today" wording.

One full plan, finance and Can I buy this? run takes about 24 to 46 ms on the app's 36-asset sample plan (three measures in Node on this branch). So Best available runs the plan once for your portfolio, does its sizing with quick checks against that one plan, and spends full runs only on the finalists.

## Your goal

The goal stops being a fixed number in the code and becomes yours to set. Best available always aims at it, and so does every other goal figure in the app.

- **The setting:** Settings gets a Goal row, "After-tax cash flow I want each month by the end of my plan", inflation-adjusted, plus "Net worth I want by the end of my plan" ($125M), right beside Projection length (years), which already sets when the plan ends. It starts at $1.3M a month, $125M and 20 years, the targets the app's graders already hold the sample plan to, so nothing changes until you change it. Goal points score the monthly goal, since that is what each buy adds to; the net worth goal shows on every result and costs 2 safety points as a caution when a buy would pull a plan that meets it below it.
- **Where it shows:** the Planned screen's target line, the plan-end figure ("16% of your goal"), the On pace line and the goal part of the score all read this one setting.
- **On the first card:** a line above the Kind question, "Your goal: $1.3M a month after tax and $125M net worth by 2046 · Change". Change opens the fields in place. A change saves to Settings, so Best available and the rest of the app always agree. It is a line, not a card of its own, so a run costs no extra tap.
- **What "move you to your goal" means:** a candidate earns goal points for the after-tax cash flow it adds at plan end, after any manager pay or owner's wage it needs. The full 40 goes to the buy that adds the most of any option the search tried, or to any buy that adds its whole fair share of what is still missing, if that is less. The result's plan line, the On pace line and the goal points all use this same figure. So the pick always leans to the buy that moves you furthest toward your goal, and a goal that is nearly reached lets safety decide. A buy that pays well now but slows your later buys earns fewer goal points than one that funds them sooner, because the plan reinvests through the trust.
- **Already there:** when your plan already reaches the goal, any buy that keeps it there gets the full 40 goal points, and safety, cash return and timing pick the winner.

## Newest lender rules, on every page

BA1 updates the loan catalog and the lender tests from current lender pages, checked Nov 25, 2026, and the whole app uses them: Can I buy this?, the plan, Finances, loan presets, the templates and Best available. Every loan's (i) gains a "Rules as of Nov 2026" line with its source.

**Numbers that change**

| Item | Now in the app | New value | Source |
| --- | --- | --- | --- |
| Conventional 30-year rate | 7.5% | 7.9% | Freddie Mac survey 7.21% (Nov 25, 2026) plus a typical investor add-on of about 0.6 to 0.75 points (an estimate, not from the survey) |
| Conventional 15-year rate | 7.0% | 7.2% | Freddie Mac survey 6.54% plus the same add-on |
| DSCR investor loan rate | 7.75% | 8.25% | An estimate: about 1 point over the Freddie Mac survey and 0.35 over the conventional investor rate, since DSCR lenders price about 0.25 to 0.75 points over agency investor loans at the same 25% down and good credit. BA1 checks it against a current DSCR lender rate sheet and writes what it found in the (i) |
| FHA rate | 6.9% | 7.0% | Survey rate, FHA priced close to it |
| VA rate (2 to 4 units) | 6.5% | 6.9% | Survey rate, VA priced close to it |
| Conventional 2 to 4 units you live in | 10% down, 6.9% | 5% down, 7.4%, plus private mortgage insurance of about 0.6% a year (an estimate by credit score) until the loan falls to 78% of the price | Fannie Mae Eligibility Matrix (Apr 2026): 95% loan-to-value; 6 months of reserves |
| Conventional 2 to 4 unit investor | 20% down, 7.5% | 25% down, 7.9% | Fannie Mae Eligibility Matrix: 75% loan-to-value for 2 to 4 unit investment; the rate follows the conventional 30-year |
| SBA 7(a) DSCR to buy a business | 1.15 | 1.25, on past cash flow only, once BA1 confirms it in SBA's own SOP text; 1.15 until then | SOP 50 10 8.1, effective Oct 1, 2026, from a law-firm summary of Appendix 15 (see the SBA check below) |
| SBA 7(a) closing costs | 3% | The FY2027 guaranty fee on the guaranteed share (2% up to $150k, 3% to $700k, 3.5% to $1M and 3.75% above), plus 2% other costs | SBA Information Notice 5000-881797 (Sep 2026) |
| Refinance rate (Assumptions) | 7.5% | 8.25% for a cash-out refinance | The investor purchase rate of 7.9% plus the usual cash-out add-on of about 0.375 points (an estimate); BA1e checks it against the same rate sheet as the DSCR loan |
| Refinance of a single rental (BRRRR) | the trust's 85% | 75% of the new value for a one-unit home, 70% for 2 to 4 units, on the asset's own refinance only | Fannie Mae Eligibility Matrix and DSCR lenders' cash-out limits. The trust's own borrowing room (Max loan vs value, 85%) stays as it is: it is the app's pool against everything the trust owns and follows the banking agencies' 85% supervisory limit for improved property, not a single-loan cash-out rule |

**Rules added as tests**

| Rule | What lenders do (Nov 2026) | How the app uses it |
| --- | --- | --- |
| FHA 3 to 4 units | 75% of the expected rent of every unit, yours included, must cover the full payment (self-sufficiency test) | A new hard fail for FHA and 203(k) on 3 and 4 units |
| One FHA loan at a time | Exceptions for a job move over 100 miles, a growing family or divorce; the limit ends once that FHA loan is paid off | With an FHA loan in the plan, FHA templates drop out with a one-line note, and come back from the month a planned sale or refinance pays it off |
| Conventional investment cap | Fannie allows at most 10 financed 1 to 4 unit properties for investment and second homes, your own home counted in the total ([B2-2-03](https://selling-guide.fanniemae.com/sel/b2-2-03/multiple-financed-properties-same-borrower)) | A conventional investment loan is out once the count would pass 10. Live-in buys are exempt. DSCR loans still compete |
| Reserves | 2%, 4% or 6% of the balances on your other financed homes (1 to 4, 5 to 6 or 7 to 10 properties), plus 6 months of payment on an investment buy ([B3-4.1-01](https://selling-guide.fanniemae.com/sel/b3-4.1-01/minimum-reserve-requirements)) | For conventional loans, a cash-on-hand test: after closing the trust must still hold them. Reserves are kept, not spent, so cash in and cash-on-cash leave them out |
| Loan limits | Conforming one unit $832,750 in 2026, 2 units $1,066,250, 3 units $1,288,800, 4 units $1,601,750 ([FHFA](https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-values-for-2026)). FHA is 65% to 150% of those by county: one unit $541,287 to $1,249,125, 2 units $693,063 to $1,599,375, 3 units $837,720 to $1,933,200, 4 units $1,041,138 to $2,402,625 (HUD, Dec 2025). Both are announced for the next year in late November | BA1e uses the 2027 limits once they are out (2026 until then, said in the (i)), at the national figure unless you enter your county's limits in Settings, and reads HUD's own table for the FHA figures. For buys in later plan years the limits grow each year with the plan's home-price growth, so a far-off buy is not blocked by today's cap. Bigger loans move to DSCR or bank loans |
| Seasoning | A cash-out refinance needs the old loan 12 months old and 6 months on title; cash buyers can use delayed financing | An asset's borrowing room joins the trust pool 12 months after a financed buy, 6 months for commercial or a business bought with no loan, and at once for a 1 to 4 unit home bought with cash |
| Debt yield | CMBS conduit lenders size on a debt yield of about 8% to 10%; banks and the agencies size on DSCR | An 8% debt-yield test on the CMBS loan only. Bank and agency loans skip it, because their 1.25 DSCR already holds them tighter at today's rates |
| Qualifying on rent | DSCR, commercial and 5+ unit loans size on the property's income | Personal debt-to-income stops being a gate for those loans. Conventional, FHA, VA and SBA loans keep it |
| SBA 7(a) equity | 10% of the project, and seller debt can supply at most half of it, only on full standby | Keeps 10% down; the seller-note limit becomes a caution, since an asset carries one loan in the engine |
| SBA 504 down payment | 10%; 15% for a business 2 years old or less or a special-purpose building; 20% for both (13 CFR 120.910) | A question on the 504 loan's card picks the right share |
| VA funding fee | 2.15% first use, 3.3% for later use with under 5% down | A "Used VA before?" choice on the VA loan |
| Quality of Earnings | Lenders want one for business buys of $3M and up | A caution line |
| Owner-operator salary | SBA and bank lenders deduct a replacement salary for an owner who runs the business before testing DSCR | Each asset gets its own manager fee, a percent you set when you add it: of total revenue for a business, of rent collected for a home, building or commercial property. The add flow asks for it. If you skip it, it fills in the average manager fee for that kind of asset in the asset's area (its state, read from the address), marked "area average" until you type your own. There is no universal fee: the flat "Manager pay per other business" in Finances ($8,000 a month now) and the 8% "Management (of rent)" in Assumptions both go. A business with a manager pays its percent in the plan run. For a business you run yourself, the plan charges nothing, but the SBA 7(a) and bank term loan DSCR tests use cash flow after that same percent, as the lender's replacement salary. This changes Can I buy this? and the plan too, and BA1f lists what moves |
| Agency sponsor | Fannie and Freddie want the borrower's net worth at least equal to the loan, about 9 months of payments in cash after closing, and some experience | A hard fail for agency, small-balance agency, HUD and CMBS loans when the plan's net worth in the buy month is under the loan, or cash after closing is under 9 months of payment; an experience caution |
| Saved loans | A loan you already have keeps its real terms | Assets you own keep the rate saved on them. Planned assets on a catalog loan move to the new rates; a planned asset where you typed your own rate keeps it, and its (i) says the catalog rate. BA1e lists every asset that moves |

Kept as they are, because current rules match: FHA 3.5% down and its mortgage insurance (1.75% upfront, 0.55% a year), the limited 203(k) $75k cap, VA 0% down, the DSCR minimums (1.0 for the 1 to 4 unit DSCR loan, 1.1 for 2 to 4 units, 1.15 for blanket loans), 25% down on DSCR and commercial loans with a 1.25 DSCR on commercial, agency 5+ unit loans at 25% down and 1.25, the SBA 7(a) $5M cap and 9.75% rate (under SBA's tiered caps: prime plus 3, 10.00% now, above $350k, and prime plus 4.5 to 6.5 for smaller loans, so every template size fits), SBA 504 at 10% down, and your 43% debt-to-income limit (Fannie allows 36% to 45% manually and 50% through its automated system).

**The SBA check.** Both SBA DSCR lines come from secondary sources so far: 1.25 for 7(a) business buys from a law-firm summary of the new SOP, and 1.15 for 504 from the app's current catalog. They get the same treatment: BA1 reads SBA's own SOP text, uses what it says for both, and writes "confirmed from SBA's SOP" in each loan's (i). If SBA's text cannot be read, both stay at 1.15, and their (i) says "not yet confirmed from SBA's own text". The examples in this plan use 1.25; every business template passes either way. VA residual-income charts and Freddie Mac small-balance market tiers are left out for now, and the VA loan's (i) says so.

**Every catalog row.** So no number is left unexplained, all 37 loans in the catalog (the 36 today plus a new one-unit VA loan) and the credit line get a Nov 2026 value or a reason they stay:

| Loan | Now | Nov 2026 value | Why |
| --- | --- | --- | --- |
| Conventional 30-year, 15-year | 7.5%, 7.0% | 7.9%, 7.2% | In the table above |
| FHA 30-year, FHA 2 to 4 units | 6.9% | 7.0% | In the table above |
| VA 2 to 4 units | 6.5% | 6.9% | In the table above; only with VA eligible Yes |
| VA 30-year, one unit (new) | none | 6.9%, 0% down, with the funding fee above | Added so VA eligible Yes works on a single home you live in, not only on 2 to 4 units |
| Conventional 2 to 4 units, you live there or investor | 10% or 20% down | 5% or 25% down | In the table above |
| FHA 203(k), one unit and 2 to 4 units | 7.15% | 7.25% | Follows FHA's move, with 203(k)'s usual premium of about a quarter point |
| DSCR investor loan, 1 unit and 2 to 4 units | 7.75% | 8.25% | Same DSCR lenders and pricing; the estimate above |
| Blanket loan (packs of houses) | 7.9% | 8.5% | Portfolio lenders price blankets about a quarter point over a single DSCR loan (estimate) |
| SBA 504, commercial, mixed-use and a business bought with its land and building | 6.75% | 6.85% | A blend: half the price on the bank's first loan at the commercial bank's 7.25%, 40% on the debenture at about 6.35% with its fees (an estimate). 504 deals are two loans and the engine carries one, so it uses their weighted rate. BA1 reads the newest debenture rate and writes its month in the (i) |
| Commercial bank 25-year; bank 5-year and 10-year (5+ units) | 7.25%, 7.0%, 7.25% | kept | Banks price these off the 5-year Treasury; BA1 checks the Treasury plus the usual 2.25 to 2.75 point spread and changes a rate only if it falls outside that range |
| Agency, agency small-balance, CMBS (5+ units) | 6.4%, 6.75%, 6.75% | kept | They track the 10-year Treasury; BA1 checks them the same way |
| HUD 223(f) | 6.0% | kept | Follows HUD's published mortgage insurance and the 10-year Treasury; same check |
| Bridge loans (commercial, multi-family) | 9.5%, 9.75% | kept | Private lenders; quotes of 9% to 11% still hold, so they stay estimates and their (i) says so |
| SBA 7(a) | 9.75% | kept | Under SBA's tiered caps: prime plus 3 (10.00%) above $350k, prime plus 4.5 to 6.5 for smaller loans |
| Bank term loan (business) | 9.0% | kept | About prime plus 2, inside the usual range for bank business loans |
| Seller financing and seller notes (commercial, business, multi-family, interest-only) | 5.5% to 7% | kept | Set by each deal with the seller, not by a lender; their (i) says to replace them with the real terms |
| Assumable, subject-to, master lease, equity partner | as set | kept | Deal structures, not lender products. Best for me never picks them; they are used only when you name them |
| Cash purchase (homes, multi-family, business) | no loan | kept | Nothing to update |
| Credit line (Finances) | 8.5% | kept | Prime is 7.00% (the SBA cap for loans over $350k, prime plus 3, is 10.00%), and secured lines run about prime plus 0.5 to 1.5 points; BA1 writes the prime date in the (i) |

Investors then compare deals that pass by cash-on-cash return, how soon the cash comes back, and how much cushion is left. Those three become the cash return and safety parts of the score.

## Inputs

Best available asks only what the app cannot know, in the AF1 card style. Every card has a default, so one tap on Find it from the first card runs a full search.

| Card | Question | Choices | Default | Shown for |
| --- | --- | --- | --- | --- |
| Kind | What kind? | Homes: Any, Single-family, 2 to 4 units, 5+ units or a pack. Commercial: Any, Net lease, Shops and offices, Storage, parks and warehouses. Businesses: Any, Service company, Food and retail, Online, Franchise | Any | All |
| Live-in | Will you live there? ("in one unit" for 2 to 4 units) | No, Yes | Yes when your plan has no home you live in, otherwise No | Homes, when Kind is Any, Single-family or 2 to 4 units |
| When | How long after your last planned buy? | As soon as it can be funded, 3, 6, 12 or 24 months, Pick a month | As soon as it can be funded | All |
| Loan | Which loan? | Best for me, then the category's loans from the AF1 list | Best for me | All |
| Work | How much work will you take on? | Hands-off, Some work, Any | Any | All |
| Cash | How much of your cash can it use? | All the trust can spare, Keep at least 6 more months of expenses, Up to an amount | All the trust can spare | All |

That is 6 cards at most for Homes and 5 for Commercial and Businesses, with the goal line on the first. A progress row shows where you are, and each card fits one phone screen.

- When sets the candidate's "not before" month to the month your last planned asset is bought plus the months you pick. With nothing planned, it counts from now. A live line under the chips says it plainly: "Your last planned buy, \[its name\], is in \[month\], so this one is no sooner than \[month + 6\]." The trust still decides the real month, as for every asset.
- Best for me compares the standard lender loans on the AF1 list that fit each template with quick checks, up to 8 per template, and sends only the best one per template to the full runs, so it stays inside the 20-run cap. It leaves out the bridge loans and the creative loans (assumable, subject-to, master lease, equity partner, multi-family seller financing), which are used only when you name them on the Loan card. A named loan is used alone.
- Hands-off keeps move-in-ready homes, stabilized buildings, net-lease commercial and businesses that run with a manager. Some work adds light rehab and value-add. Any keeps all.
- For a business, the app's own manager model in Finances applies, so nothing is counted twice. You run up to your "businesses you run yourself" count (1 by default), and each business past the count pays a manager its own manager fee, a percent of revenue, which the plan run charges after BA1f, and the score uses that same charge. Hands-off always counts the new business as one with a manager. Your own time is never charged as money in the plan, but lenders deduct a replacement salary for an owner who runs the business, so the SBA and bank term loan DSCR tests in Can I buy this?, and every part of the score (goal rise, DSCR, stress and cash return), use the figures after the business's manager fee. That way a business never wins just because you would work in it unpaid. Because the fee is a percent, it scales with the business as Best available sizes it, and the result's (i) shows the percent and the dollars with a link to change it on the asset.
- Live-in unlocks owner-occupied loans: FHA, 203(k), the conventional live-in loan and the house hacks, plus VA when "VA eligible?" in Settings is Yes (No by default, since VA needs military service). FHA and conventional lenders ask you to live in the home for at least a year, so a live-in buy needs 12 months since your last live-in buy; earlier When choices drop the live-in loans, with a one-line note.
- Cash sets how much of the trust's spare cash a buy may use. Keep at least 6 more months of expenses raises the reserves floor for this search only; Up to an amount caps cash in.
- Swipe, auto-advance after a pick, and Back work as in AF1.

Nothing else is asked. Price, rent, taxes, insurance, rehab and the loan's rate and down payment come from the templates and the loan catalog, and you can change them on the review card before saving. Like the rest of the app, it assumes a credit score lenders accept (680 or higher covers most DSCR and conventional lenders), and the Loan card's popup says so.

## Candidates: 46 templates

Candidates are typical assets sized to your money, built from templates in the app, so nothing needs a paid data service or a new account.

The 16 templates the app has today stay as they are:

- **Homes:** Section 8 fixer, 3 bed; Cosmetic update, 3 bed; Move-in-ready rental; Executive home.
- **Multi-family:** Fourplex, live in one unit; Pack of 8 houses; 20-unit building; 50-unit building.
- **Commercial:** Small net-lease building; Neighborhood strip center; Industrial flex building; Office building.
- **Businesses:** Vending route; Laundromat; HVAC service company; Established company, SBA 7(a).

BA2b adds these 30. All figures are at the new Nov 2026 loan catalog, every catalog row included, at template size, from the app's own engine. Every home pays its own way (cash flow of 0 or more), every loan meets its lender's DSCR at template size, and the two FHA multi-family templates pass the new self-sufficiency test. Cash in is the down payment plus closing and any rehab you pay in cash; reserves stay on hand and are not in it. The two seller-note templates set their own 50% down. Commercial templates carry the down payment that brings DSCR to the bank's 1.25 at that rent (more down at a low cap rate, 52% for the net-lease restaurant), and the conventional homes 25 to 30% down so they pay their own way; the Down column shows it, and the review card's (i) says "Down payment set so the loan meets the lender's DSCR at this rent". Business cash flow is owner profit after the loan, before any owner's wage or manager pay. Cash in for the SBA 7(a) rows includes the new FY2027 guaranty fee plus 2% other costs. Each template carries a national starting manager fee, used only when the asset's area has no average: vending route 20%, laundromat 10%, HVAC company 4%, established company 1%, car wash 4%, cleaning company 6.5%, coffee shop 9%, plumbing company 2.5%, online store 5.5%, pressure washing 20%, fast-food franchise 4%, childcare center 5% (rentals keep the management they list, like the cabin's 20%). The business fees match the hours each takes at a manager's usual pay. When the address gives a state, that state's area average replaces the starting fee, and every template still meets its lender's DSCR at its starting fee; BA1f checks it. The short-term cabin's income is its average booking income at about 60% occupancy, with 20% management and $800 a month for cleaning, utilities and supplies; the mid-term rental has 12% management and $450 a month for utilities. The car wash is bought with its land and building on an SBA 504 loan at the 6.85% blend, at 15% down for a special-purpose building; its price is land, building and equipment at appraisal, since 504 cannot finance goodwill. A listing that asks more than appraisal for the business itself fails the 504 loan-to-value check, and Best for me then tries SBA 7(a) for the whole buy. The triplex's $40k rehab is inside the 203(k) loan, so it is not in cash in. These rows show the plan's math; BA2b regenerates them from the engine once BA1 ships.

| Template | Group | Usual loan | Price | Income per month | Cash flow/mo | DSCR | Down | Cash in |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Starter condo, 2 bed | Home | Conventional 30-year | $160k | $1,700 rent | $29 | 1.03 | $40k | $45k |
| Townhome, 3 bed | Home | DSCR investor loan | $240k | $2,400 rent | $41 | 1.03 | $60k | $70k |
| House hack, rent the rooms | Home | FHA (you live there) | $265k | $2,900 rent | $32 | 1.02 | $9k | $20k |
| 4-bed fixer to refinance | Home | DSCR investor loan | $210k | $2,600 rent | $496 | 1.42 | $53k | $106k |
| Furnished mid-term rental | Home | DSCR investor loan | $300k | $3,700 rent | $208 | 1.12 | $75k | $87k |
| Short-term rental cabin | Home | DSCR investor loan | $425k | $5,600 booking income | $98 | 1.04 | $106k | $123k |
| New-build rental, 3 bed | Home | Conventional 30-year | $285k | $2,520 rent | $24 | 1.02 | $86k | $94k |
| Home with a basement apartment | Home | Conventional 30-year | $350k | $3,150 rent | $153 | 1.09 | $105k | $116k |
| Duplex, live in one unit | Multi-family | FHA 2 to 4 units (you live there) | $300k | $3,400 rent | $82 | 1.04 | $11k | $23k |
| Investor duplex | Multi-family | Conventional 2 to 4 unit investor | $360k | $3,400 rent | $162 | 1.08 | $90k | $101k |
| Triplex fixer, live in one | Multi-family | FHA 203(k) (you live there) | $340k | $4,600 rent | $211 | 1.08 | $13k | $30k |
| Fourplex rental | Multi-family | DSCR 2 to 4 units | $600k | $6,400 rent | $625 | 1.18 | $150k | $174k |
| Pack of 4 houses | Multi-family | Blanket loan | $680k | $7,600 rent | $800 | 1.20 | $170k | $197k |
| 10-unit building | Multi-family | Bank 5+ unit loan, 5-year | $1M | $11,800 rent | $1,512 | 1.29 | $250k | $270k |
| 100-unit garden complex | Multi-family | Agency (Fannie or Freddie) loan | $13.5M | $135,000 rent | $16,690 | 1.26 | $3.38M | $3.71M |
| Single-tenant restaurant (net lease) | Commercial | Commercial bank 25-year | $1.9M | $11,800 rent | $1,921 | 1.29 | $988k | $1.05M |
| Self-storage facility | Commercial | Commercial bank 25-year | $2.4M | $30,000 rent | $3,092 | 1.27 | $840k | $912k |
| Medical office condo | Commercial | Commercial bank 25-year | $950k | $7,600 rent | $1,454 | 1.34 | $361k | $390k |
| Two-tenant retail building | Commercial | Commercial bank 25-year | $1.1M | $10,200 rent | $1,847 | 1.31 | $275k | $308k |
| Mixed-use, shops below apartments | Commercial | Commercial bank 25-year | $1.2M | $11,500 rent | $1,459 | 1.29 | $504k | $540k |
| Small warehouse | Commercial | Commercial bank 25-year | $1.5M | $10,500 rent | $1,771 | 1.30 | $675k | $720k |
| Mobile home park, 40 lots | Commercial | Commercial bank 25-year | $1.5M | $18,000 rent | $2,046 | 1.31 | $600k | $645k |
| Express car wash | Business | SBA 504 (land and building) | $2.4M | $95,000 revenue at 38% margin | $21,876 | 2.54 | $360k | $444k |
| Commercial cleaning company | Business | SBA 7(a) | $450k | $60,000 revenue at 20% margin | $6,704 | 2.27 | $45k | $63k |
| Coffee shop | Business | SBA 7(a) | $190k | $42,000 revenue at 16% margin | $4,484 | 3.01 | $19k | $27k |
| Plumbing company | Business | SBA 7(a) | $1.6M | $200,000 revenue at 17% margin | $15,169 | 1.81 | $160k | $230k |
| Online store | Business | SBA 7(a) | $600k | $70,000 revenue at 22% margin | $8,338 | 2.18 | $60k | $84k |
| Pressure washing service | Business | Seller note | $90k | $15,000 revenue at 35% margin | $4,359 | 5.89 | $45k | $46k |
| Fast-food franchise | Business | SBA 7(a) | $560k | $140,000 revenue at 11% margin | $8,809 | 2.34 | $56k | $79k |
| Childcare center | Business | SBA 7(a) | $800k | $110,000 revenue at 17% margin | $9,285 | 1.99 | $80k | $115k |

That makes 23 templates under Homes (12 homes, 11 multi-family), 11 under Commercial and 12 under Businesses. Thin cash flow on a few starter homes is real at today's rates, and the score shows it: those earn few cash-return points and win only when your cash is tight.

So 46 examples never crowd the Examples screen, it keeps showing the 16 today's tiers hold, with "More examples (N)" under each category.

**How a search runs**

1. **Start from the templates.** The chosen category's templates, with your saved edits, so tuning one to Kennesaw prices once fixes every later run.
2. **Filter by your answers.** Kind, Live-in, Work and the loan remove templates that do not fit. Owner-occupied loans only appear with Live-in Yes. Each template carries tags for kind and work, set in BA2b.
3. **Size each template with quick checks.** Price scales inside a band. Taxes, insurance, rehab and value after repair scale with price. Income tapers: for single homes, commercial and businesses, rent or owner profit grows with price to the 0.85 power, so a $490k home rents for about 1.8 times a $245k one, not 2 times, and the biggest size does not win just by being big. For 2 to 4 units, packs and buildings the size is the unit count, and price and rent per unit stay the template's. A quick check reads your one base plan (the trust's cash and borrowing room each month) and tests every hard fail of Can I buy this?, plus cash left after closing and your Cash card, with no new plan run. About 7 halvings find the largest size that passes.
4. **Run the finalists in full.** Each sized template gets a quick score: the same 100 points, with the goal part estimated as its first-year cash flow after your time multiplied by your base plan's growth factor (the base plan's plan-end monthly cash flow divided by its first-year monthly cash flow), and safety, cash return and timing read straight from the quick check. The 4 templates with the best quick score get full engine runs at their largest passing size and at 75% of it, so a smaller, safer buy can still win.
5. **Check the other categories.** The 2 best templates of each other category, sized the same way, get one full run each.

| Template group | Size band |
| --- | --- |
| Single homes and condos (12 templates) | 0.6x to 1.6x the template price, e.g. the $245k Move-in-ready rental runs from $147k to $392k |
| Duplex, triplex and fourplex (5 templates) | 2 to 4 units |
| Packs of houses (2 templates) | 4 to 12 houses |
| 10-unit and 20-unit buildings | 5 to 40 units |
| 50-unit and 100-unit buildings | 40 to 200 units |
| Commercial (11 templates) | 0.5x to 2x the template price |
| Businesses (12 templates) | 0.5x to 2x the template price, with the SBA 7(a) loan held to $5M |

The bands are starting values in one table in the engine, easy to tune.

Quick checks are plain arithmetic on the base plan, so more templates add almost no time: 23 Homes templates with up to 8 standard loans each and 7 halvings is under 1,300 quick checks, which BA4 times under 300 ms on a slow phone. Full runs stay capped, and the two paths never run together. When something fits: 1 base plan, 8 finalist runs (4 templates at two sizes) and 4 cross-category runs, 13 in all. When nothing fits: 1 base plan and up to 4 runs to confirm a later month, 5 in all. The hard cap is 20. At 24 to 46 ms a run, 13 runs take 0.3 to 0.6 s on a laptop. On the phone itself, BA4 times the base run and sets the run budget so the whole tap fits in 2 seconds: runs allowed = 2,000 ms divided by the measured base run, at least 5. With fewer than 13 it drops to 3 finalists at two sizes and the best template of each other category (9 runs), then to 2 finalists (7 runs). So a bigger real portfolio gets fewer runs, never a slower screen.

Each result is a target, not a listing: "Commercial cleaning company, about $450k." Its What to shop for box gives the limits a real listing must meet to score the same: highest price, lowest rent or owner profit, highest taxes and insurance, lowest cap rate, and the down payment.

## Scoring

A candidate must pass every gate; the ones that pass get 100 points, and the highest is Best available.

**Step 1, gates (any fail = out).** Each candidate is added as your last planned asset and run through the full plan.

- Every hard fail of Can I buy this?, as it is after BA1, with one line stricter: cash to close, Fannie reserves still on hand after closing for conventional loans, lender DSCR below the lender's minimum, after your time for a business you run (Can I buy this? shows up to 0.05 under as Tight, but Best available needs the full minimum, so it never picks a buy a lender would turn down), loan-to-value, CMBS debt yield, the agency sponsor test, loan size and the loan limits for the buy year, debt-to-income over your limit (not for loans that qualify on rent), FHA self-sufficiency, monthly carry, a home that loses money, and the plan-wide hard fails (cash running out in any month, the trust's combined loan-to-value, and funding later than the plan allows), each read from the candidate's full run or its quick check against the base plan. Its other fails, such as concentration over 60%, give Tight there and cost safety points here, so Best available never picks a buy that screen says No to.
- One more gate here: cash after closing below 0 ("Cash runs out around closing"), because a buy that empties your cash is never the best one. Can I buy this? still shows that buy as Tight, with the same line.
- Your Cash card: cash in over the amount you allowed is out.
- Timing: the trust must fund it no later than 6 months after the month you asked for, and before your plan ends.

**Step 2, points (100 in all).**

| Part | Points | How it is measured |
| --- | --- | --- |
| Goal | 40 | Rise in plan-end after-tax cash flow, in the money view you picked, less any manager pay or owner's wage the buy adds at plan end (the same figure the result's plan line and the On pace line show). It is measured against a mark: the largest rise any candidate in this search gives (its own category and the cross-category checks), or this buy's fair share of the gap to your goal (the gap divided by the room in your plan, see On pace) when that is smaller. Reaching the mark gets 40, half of it gets 20, no rise gets 0. If no candidate adds anything, every one gets 0 here |
| Safety: DSCR | 10 | 10 x (DSCR minus the lender minimum) / 0.35, between 0 and 10, on the DSCR after any owner's wage or manager pay; a buy with no loan and no line draw gets 10, and one funded by a line draw is tested on the draw's payment |
| Safety: reserves | 10 | Cash left after closing against your emergency months: 2x or more gets 10, exactly 1x gets 5, less scales to 0 |
| Safety: stress | 10 | Worse of the two stress tests, on the stressed monthly cash flow: still positive gets 10; negative but covered by your monthly surplus ("the pool covers it") gets 5; not covered gets 0. A business has only the rate test |
| Cash return | 20 | Year-1 cash-on-cash: cash flow after the credit-line interest charged to it, x 12, divided by cash in (down payment + closing + rehab, from trust cash or a line draw). 12% or more gets 20, scaled below |
| Timing | 10 | Funded in the month you asked gets 10, minus 1.5 for each month later (6 months late gets 1). With As soon as it can be funded, the asked month is the earliest month any candidate in the search can be funded, across every category checked, so a category that only fits later loses timing points |

Six cautions take 2 points off safety each: low cap rate, balloon, runway if the paycheck stops, concentration over 35%, the Quality of Earnings note, and pulling a plan that meets your net worth goal below it. A non-hard fail on one of those takes 5. Cautions and fails on DSCR, reserves and stress cost nothing extra, because the safety parts above already score them. Safety never goes below 0. A tie goes to the one that needs less cash.

**On pace.** The On pace line uses your goal directly, and it shares the fair-share count with the goal points, so a buy that is on pace always gets the full 40 goal points:

- Buys like this to reach your goal: the gap left at plan end without it, divided by this buy's rise in plan-end cash flow, rounded up.
- Room in your plan: months from this buy to plan end, divided by your spacing (the months on the When card, or your average spacing between planned buys when you pick As soon as it can be funded, at least 3), rounded down.

When the first count is no more than the second, the result says "On pace". Otherwise the plan line only says how far the plan gets ("16% of your goal"), and the count, for example "About 87 buys like this; your plan has room for 9", sits in Why this one, so a far-off goal does not repeat on every result. It is a rough gauge, since later buys grow from this one, and its popup says so.

## What points mean, in the app

Points are the app's own way to compare buys side by side. They are not a lender rating or a credit score, and the app says so wherever they show.

- **The Fit chip:** each result shows "Fit 83 of 100 (i)". The popup reads: "Fit is this buy's score out of 100 points. The buy with the most points is Best available. Points are this app's way to compare buys, not a lender rating." The split by part is not repeated there, because Why this one shows it.
- **The Deal label:** the first line of Why this one, "Deal on its own: Strong (i)", so only one score sits at the top. It rates the deal itself from the 60 points that do not depend on your goal (safety, cash return, timing), scaled to 100: Strong (80 and up), Good (65 to 79), Fair (50 to 64) or Weak (under 50). Its popup: "How good this deal is on its own, before your goal. Your goal shows in the On pace line." While your plan is far from the goal, every buy is behind pace, and that says more about the plan than about the deal.
- **Why this one:** one plain line per part, with what earned or cost the points. For example: "Goal 30 of 40: adds $12.8k a month at plan end after your time, 75% of the biggest rise any option here gives." "Safety 23 of 30: DSCR 1.65 once your time is counted, against the SBA's 1.25 (10), 0.6x your reserves (3), still positive after a 2-point rate rise (10)." "Cash return 20 of 20: 66% cash-on-cash after your time." "Timing 10 of 10: funded the month you asked."
- **Other options** show their Fit too, so you can see how far behind the next one is.

## When nothing fits, and when another category is better

Both messages tell you what to do next in one line, with a button for it; neither blocks you.

**Nothing fits.** This shows when no size of any template in the category passes the gates for your month. The app finds the earliest asked month that works with a quick-check halving search out to your plan's end, confirms it with up to 4 full runs, and checks the other categories in your month from the same runs. When the gate that fails cannot get better with time (loan size, or debt-to-income when your plan adds no new income), it skips the month search and the reason names that gate and its fix. The numbers below are an example of the wording.

- Headline: "No business fits by Aug 2027."
- Reason: "The one needing the least cash to close, a coffee shop sized to about $95k, needs about $12.9k to close (10% down plus the SBA fee and costs). The trust will have $9.8k then."
- Fixes, each a button: "Wait until Mar 2028, 7 months later" (Use Mar 2028). "Raise about $3.1k more cash" (opens Finances).
- The reason names the gate that failed first: cash to close, lender DSCR, loan-to-value, loan size, debt-to-income, monthly carry, a home that loses money, FHA self-sufficiency, reserves, or your Cash card ("Allow more cash" opens that card).
- If nothing fits in any category before the plan ends: "Nothing fits in any category before your plan ends, with the current numbers. The biggest gap is cash to close." The fixes then point at savings, job money, your goal and the debt-to-income limit in Finances and Settings.

**Another category is better.** This shows when the best asset in another category scores 10 or more points higher than the best in yours. A warn-colored box sits at the top of the result, never a popup.

- Title, for example when you asked for a home: "A business is a better next buy than a home."
- Why, with the deciding numbers: "The cleaning company scores 83, the Section 8 fixer 61. Both pass every lender test, but the company adds about five times as much toward your goal: about $3.5k a month after your time now ($12.8k at plan end), against $650 for the home." The box is about points, not a No.
- Buttons: See the business, Keep the home. Keep shrinks the box to one line: "You picked a home over a business (61 vs 83)."

**Works, but weak.** When the best asset passes but its Deal label is Weak, a note says why in one line: "This fits, but it's weak: cash-on-cash is 2% and a 10% vacancy jump makes it lose money."

## Screens and copy

Four screens, all in AF1's style and theme tokens, with the result laid out in the app's usual order: payment, cash flow and DSCR, then the plan, then Can I buy this?. The numbers in the copy are examples of the wording.

- **Category dropdown.** Under + Add an asset and View assets, a full-width outlined button: "Best available (i)". Its popup: "The app tries typical assets in this category, sized to what you can fund, and picks the one that moves you most toward your goal without failing a lender test."
- **Cards.** The 5 or 6 cards from Inputs, with a progress row and "Find it" in every footer.
- **Checking.** A progress line, "Checking 9 of 13...", over a blank result card. The work runs in small slices (each run's plan, then its checks), so taps and scrolling keep working; Back cancels it.
- **Result,** top to bottom:
  - The better-category box, when it applies.
  - Title "Best available business", the target name "Commercial cleaning company, about $450k", and the chip "Fit 83 of 100 (i)".
  - Payment, cash flow and DSCR, each with its (i), and "lender wants 1.25" beside the DSCR.
  - Plan: "Bought Aug 2027. Plan end, after tax and your time: $208.0k/mo, 16% of your goal (15% without this buy). Net worth $31M of your $125M." Its (i) gives $211.2k before your time, the figure on the Planned screen. Goal points and pace use the after-your-time figure; the On pace line shows here only when the buy is on pace.
  - One line, "Can I buy this? Yes ›". A tap opens the existing checklist, unchanged, so the result stays short on a phone.
  - Three rows that open in place and start closed, so a phone shows about five short rows before the footer: Why this one (the Deal line, the four point lines from What points mean and the pace count), What to shop for (highest price, lowest rent or owner profit, highest taxes and insurance, lowest cap rate, down payment) and Other options (the next two by Fit, each one line with Fit, cash flow and cash in; a tap makes it the shown result).
  - Footer: Add to plan (filled) and Change answers (outlined).

Add to plan opens AF1's review card with every answer filled: type, units, price, rent or revenue and margin, taxes, insurance, HOA, rehab, loan, rate, down payment, closing, and "Not before Aug 2027". The name reads "Best available: Commercial cleaning company" and can be changed. Save works as in AF1.

Every new term gets an (i): Best available, Fit, Deal label, on pace, your goal, VA eligible, seasoning, Fannie Mae reserves, debt yield, self-sufficiency, loan limit, equity injection, cash-on-cash and What to shop for. Popups that explain a term or number stay, per your rule, and none repeats what the screen already shows. Money shows in today's dollars and follows the money view toggle; scoring always uses today's dollars.

## Edge cases

Each case has one fixed behavior, and each becomes a test in the build cards.

| Case | What happens |
| --- | --- |
| Nothing owned or planned yet | First purchase: funded from savings above your cushion plus job money, by the same rules as today; When counts from now |
| Your last planned buy cannot be funded | The plan skips it and shows it as not funded, so When counts from your last funded buy, and the result says "\[its name\] isn't funded yet, so this counts from \[last funded buy\]" |
| The month you pick is after the plan ends | The card says "Pick a month before your plan ends" with the end month, and Find it waits |
| You change your goal from the first card's goal line | It saves to Settings, every goal figure in the app updates, and the search uses the new goal |
| Goal left blank or 0 | The Goal row keeps its last value and says "Set a goal above $0"; Best available uses that last value |
| Your plan already reaches your goal | Any buy that keeps it reached gets the full 40 goal points, the On pace line says "Your plan reaches your goal; this buy keeps it there", and safety, cash return and timing decide |
| Less than one buy of room left before the plan ends | Room counts as 1, so the fair share is the whole gap, and the On pace line says "This is the last buy your plan has room for" |
| A named loan fits nothing | Nothing-fits screen, plus the best loan that does fit: "Nothing fits with SBA 7(a). A bank term loan fits" (Use it) |
| Live-in Yes, but you already have an FHA loan | FHA templates drop out, with a one-line note |
| 10 financed 1 to 4 unit properties already | Conventional investment loans drop out, with a note; a live-in conventional loan stays; DSCR loans stay |
| A loan over the loan limit for its year | That loan drops out for the size, with a note; DSCR and bank loans can still carry it |
| FHA 3 or 4 units fails self-sufficiency | That size is out; a smaller size or a duplex can still pass. The test counts the rent of every unit, yours included |
| Your FHA loan is paid off by a planned sale or refinance | FHA templates come back from that month |
| A 5+ unit agency loan and a small net worth | The agency, HUD and CMBS loans drop out with "Agency lenders want a net worth at least equal to the loan"; bank loans still compete |
| No job income and no rent yet | Conventional, FHA, VA and SBA loans fail debt-to-income; DSCR, commercial and 5+ unit loans still compete because they qualify on rent. If none fits, the reason says so with a button to Finances |
| Your Cash card allows less than any buy needs | Nothing fits, with "Allow more cash" first among the fixes |
| An edited example has a bad number | That field uses the original example's value (the example check already does this) |
| You change the portfolio while a result is open | The result is marked out of date and runs again when you come back |
| A business that needs you to run it | A caution line: "SBA lenders look for management or industry experience." Not scored |
| A rehab template | The result repeats the existing note: rent counts from the buy month, so rehab months are not shown as vacancy |
| The same template is already planned | Allowed; the concentration test covers it |
| A very slow phone | The 20-run cap holds; each run is split into its plan and its checks across slices, the progress line keeps moving and Back cancels |
| Offline | Works fully; everything runs on the device |
| A planned asset saved on an old catalog rate | It moves to the new rate when BA1e ships; one you typed your own rate on keeps it, and its (i) shows the catalog rate beside it |
| You set a business's manager fee so high it fails its lender's DSCR | That size drops out like any other DSCR fail, and the nothing-fits reason names the fee: "At 12% manager fee, the lender's DSCR is 1.05 against 1.25" with a button to change it |
| Your last planned asset is one you plan to sell | When counts from your last planned buy, not from a sale; the sale's cash reaches the trust as it does today |
| A candidate pushes concentration past 60% | Tight in Can I buy this?, 5 points off safety; it can still win, and the result shows the concentration line |
| A template whose usual loan needs you to live there while Live-in is No | The template stays with its investor loans only, and the live-in loans drop out |
| VA eligible is No | VA loans never show; the VA (i) says where to change it |
| A live-in buy less than 12 months after your last one | Live-in loans drop out for that month, with "Live-in loans need a year in your last home, so the earliest is \[month\]" |
| No candidate adds any plan-end cash flow | Every candidate gets 0 goal points, and the result says "None of these moves you toward your goal yet"; safety, cash return and timing rank them |

## Build cards

Fifteen cards, each 70k tokens or less and small enough to test on its own. File names are the real ones on the AF1 branch: engine/ and app/ are under prototype/v4/src/, and tests/ is at the repo root. Add all fifteen to the plan's queue.md (portfolio-plan folder in the project files) after AF1 and ahead of N1, L1 and IF1b. BA0 to BA4 build on the af1 branch (it holds the split source tree and the tests) while AF1 is still open; each rebases onto main once AF1 merges, then pushes. BA5 to BA7 start once AF1 merges. Every card rebuilds engine.js and app.js with build.py and passes build.py --check before it pushes.

| Card | What it does | Files | Done when | Waits on | Budget |
| --- | --- | --- | --- | --- | --- |
| BA0 Diff tool | Engine-diff learns to read an exported portfolio, list every changed figure instead of stopping at the first, and take an expected-changes file written from a card's spec before it runs (the fields the card is meant to move, such as the rate, payment and verdict of assets on a changed loan and every figure downstream of them), so a card meant to change figures passes the push gate only when nothing outside that list moves | prototype/grader/engine-diff.js, tests/unit/engine-diff.test.js | A planted change is found; a change inside the expected fields passes and one outside them fails; every other push-gate check stays as it is | AF1 merged (to push) | 30k |
| BA1 Newest rates | Every rate, down payment and fee in the Numbers that change table and the every-catalog-row table, used by every page, including the new one-unit VA loan; "Rules as of Nov 2026" with sources in each loan's (i); PMI on the 5% live-in loan, ending when the loan falls to 78% of the price; the 504 blended rate; the SBA check on both DSCR lines; the same figures in the add flow's loan choices and every popup | engine/10-catalog.js, 30-loans.js (PMI), 90-examples-data.js (MINDSCR), 92-examples-api.js, prototype/v4/info.js (every rate, down payment and DSCR in its text), app/71-asset-cards.js (the loan choices' "20% down · about 7.5%" lines, built from the catalog instead of written in), tests/unit/lender-rates.test.js | A test per rate, plus a test that finds no rate, down payment or DSCR written as a literal in app/ or info.js outside the catalog; its expected-changes file is written from this spec before the run, and the handback lists every verdict and plan-end figure that changed on your exported portfolio, the 5 samples and the 40 test portfolios. It says what the SBA check found | BA0, AF1 merged; publishes with BA1s | 50k |
| BA1e Limits and saved loans | Loan limits by units and year (2027 once out, growing with home prices later), county loan-limit and VA eligible settings, the "Used VA before?" and 504 down-payment questions on those loans, the cash-out refinance rate and the 75% or 70% cap on a single rental's own refinance, and moving planned assets on catalog loans to the new rates while owned assets and typed rates keep theirs | engine/72-normalize.js, 10-catalog.js (limits), 50-plan.js (refinance cap), app/75-settings.js, app/60-asset-editor.js (the two loan questions), tests/unit/lender-limits.test.js | A test per limit, setting and question; a saved portfolio loads with owned rates unchanged and planned catalog rates moved; its changes are listed for you as in BA1 | BA1, AF1 merged; publishes with BA1s | 40k |
| BA1d New lender gates | FHA self-sufficiency on every unit, one FHA loan until paid off, Fannie reserves on hand, the CMBS debt yield, the agency sponsor test, the 10-property cap | engine/60-trust.js, 90-examples-data.js (MINDSCR), tests/unit/lender-gates.test.js | A test per gate; its changes are listed for you as in BA1 | BA1, AF1 merged; publishes with BA1s | 40k |
| BA1f Manager fee per asset | MF1 (already queued) adds the manager fee question to the add flow for homes, buildings and commercial (% of rent) and drops the universal rate from Assumptions; BA1f extends the same question to businesses (% of revenue). Skip fills in the area average for that kind of asset in the asset's state, marked "area average" with its source until you type your own; with no state in the address it uses the national average and says so. The area averages are a table bundled in the app, by state and kind (long-term rental, short-term rental, commercial, business): MF1's rental and commercial rows, plus business rows from the state's median pay for general and operations managers (BLS OEWS, the newest state release) at the template's hours as a percent of its revenue; each row carries its source and date, with no live lookup or paid service. The asset editor shows the fee and changes it. Best available uses the state of your newest asset and shows the fee on its review card to change. Saved portfolios follow MF1: an asset with no fee of its own gets its area average, a typed fee stays, and the engine-diff lists every figure that moves. Finances drops the flat figure and keeps "Businesses you run yourself"; Assumptions drops the universal management rate; the plan run charges each managed business its own percent; the owner-operator DSCR uses the same percent; SBA 504 for a business bought with its land and building | engine/12-area-fees.js (new, the area table), 30-loans.js (mgmtOf with no universal fallback), 50-plan.js (manager pay), 55-finance.js (the gm line), 40-taxes.js (gmMonthly retired), 10-catalog.js (g.mgmt retired, 504 for businesses), 72-normalize.js (saved portfolios), 60-trust.js (owner-operator DSCR), 90-examples-data.js (starting fees), app/86-asset-flow.js (the question and Skip), app/60-asset-editor.js, app/65-finances.js, app/75-settings.js, tests/unit/manager-pay.test.js | The add flow asks for the fee, and Skip fills the area average for the asset's state and says so, or the national average when the address has no state; no asset uses a universal figure; a changed percent on one asset moves only that asset and the figures downstream of it; the engine-diff over the saved portfolios lists every figure that moves on load; every business template meets its lender's DSCR after its starting fee at every size in its band; its changes are listed for you as in BA1 | BA1d, AF1 and MF1 merged; publishes with BA1s | 45k |
| BA1s Sample plan check | Re-runs the 36-asset sample plan under BA1, BA1e, BA1d and BA1f against the targets the graders hold it to ($1.3M a month after tax, $125M net worth, verdict Yes and no home losing money, in grade.js and logic-grade.js). If it misses one, it re-sizes or re-orders the sample's planned assets to meet it, keeping all 36 as single units as grade.js (line 414) requires; if it cannot, it stops and brings you the new figures to rule on. Those four cards build and pass their own tests first, then publish together with this one | engine/82-seeds-plan.js, 80-seeds-samples.js, tests/unit/sample-plan.test.js | grade.js and logic-grade.js pass on the sample plan under the new rules, or your ruling on new targets is in hand; the handback lists every sample asset it changed | BA1, BA1e, BA1d, BA1f (built on their branch), AF1 merged | 30k |
| BA1b Seasoning | An asset's borrowing room joins the trust pool 12 months after a financed buy, 6 months for commercial or a business bought with no loan, and at once for a 1 to 4 unit home bought with cash | engine/50-plan.js (pool seasoning), tests/unit/seasoning.test.js | Seasoning tests pass; its changes are listed for you as in BA1 | BA1, AF1 merged (to push) | 30k |
| BA1c Your goal | g.goalCf and g.goalNw in Settings beside Projection length, saved and normalized at $1.3M and $125M; CF\_TARGET becomes a getter, cfTarget(g), that reads it (E.CF\_TARGET stays as the $1.3M default); the Planned screen's fixed "$1.3M/mo" text and every goal figure read it and say "your goal"; the plan-end net worth line reads g.goalNw | engine/98-api.js, 72-normalize.js, app/50-planned.js, app/75-settings.js, tests/unit/goal.test.js | A changed goal, either one, moves every figure that reads it; at the default BA0 shows 0 changed figures | BA0, AF1 merged (to push) | 30k |
| BA2 Candidates | Templates, tags, filters, size bands, loan choice, quick checks against the base plan, the Cash card limit, "not before" month, all pure functions | engine/93-best.js (new; the build picks it up by name order), 98-api.js (exports), tests/unit/best-candidates.test.js | Each candidate builds through newAsset and applyLoan exactly like the Add flow; band, filter and quick-check tests pass; on every BA3 fixture the quick score's top 4 holds the full-run winner | BA1, BA1b, BA1d, BA1e, BA1f, BA1s built (it uses their gates, limits, manager fees and seasoning; it can build on their branch before they publish), BA2b (its tags), AF1 merged (to push) | 50k |
| BA2b 30 templates | The 30 templates above (the two-tenant retail building among them), with the inputs saved in portfolio-plan/best-available-templates.json (price, rent or revenue and margin, monthly tax, insurance and HOA or other costs, management, down payment, rehab, value after repair, rate where it differs, starting manager fee), each with its tier, kind and work tags, why text and basis note, and "More examples (N)" on the Examples screen; an Other monthly costs field for single homes (the short-term and mid-term rentals use it) | engine/90-examples-data.js, 30-loans.js (other costs on single homes), app/70-add-flow.js (the Examples screen), tests/unit/examples-30.test.js | Every new template passes its own Can I buy this? at template size under the rates BA1 shipped: homes at cash flow 0 or more, DSCR at its lender minimum after its manager fee, FHA 3 to 4 units self-sufficient. The test regenerates the table from the engine and the handback replaces this plan's table with it, so nothing is matched to estimates | BA1, BA1d, BA1f, AF1 merged (to push) | 50k |
| BA3 Score and messages | Gates read from Can I buy this?, the 100 points, on pace against your goal, ranking, better-category check, nothing-fits month search with fixes from the shortfall panel | engine/93-best.js, 98-api.js, tests/unit/best-score.test.js, tests/fixtures/money.js (adds a 15-door portfolio) | Golden results on 7 fixtures (empty, T1, T2, T4 and T5 from tests/fixtures/money.js, the 36-asset sample plan, the new 15-door portfolio), one per message path, plus a changed-goal case | BA1, BA1b, BA1c, BA1d, BA1e, BA1f, BA1s built, BA2, BA2b; publishes after BA1s | 70k |
| BA4 Runner | Main-screen runner in slices (each run's plan and its checks in separate slices), progress count, cancel, 20-run cap, cache keyed on the portfolio and goal. No background worker: the app ships as one file and the engine stays free of screen code | app/87-best-run.js (new), tests/best/best-run.test.js (answer and cancel), tests/best/e2e/best-speed.mjs (the 4x CPU timing, in the browser) | Under 2.5 s for a full Homes tap at 4x CPU slowdown on the 36-asset sample and on your exported portfolio, with the run budget set from the measured base run, quick checks under 300 ms, no slice over 150 ms, same answer as a direct engine call | BA3 | 40k |
| BA5 Entry and cards | The dropdown button and the 5 or 6 cards in AF1 style, the goal line's Change editor, the Cash card | app/86-asset-flow.js, app/70-add-flow.js, tests/asset-flow/best-cards.test.js | Tap tests for each card path, Find it from the first card, a goal change saved to Settings | AF1 merged, BA4 | 60k |
| BA6 Result | Result screen, Fit chip and points popup, Why this one lines, better-category box, nothing-fits screen, other options, Add to plan prefilling AF1's review, the new popups | app/86-asset-flow.js, prototype/v4/info.js, tests/asset-flow/best-result.test.js | Add to plan saves the same fields as a hand-built asset; every popup opens; the point lines add up to the Fit | BA5 | 70k |
| BA7 End to end | Phone flows (a home that wins, a business with the better-category warning, nothing fits, a changed goal); a grep of the new screens for "today" finds none, per TD1, 393 and 320 px in all six themes, small-text and tap-size checks, grader | tests/asset-flow/e2e/best-\*.mjs | Clean full grader run; Quality grade A or B | BA6 | 40k |

Every card follows your push rule: once graded, tested and passing, it merges and publishes on its own. A card that needs an unmerged one waits in the queue. BA1, BA1b, BA1d, BA1e and BA1f are the five cards that change money figures on purpose, their handbacks list every change for you, and BA1, BA1e, BA1d and BA1f publish together with BA1s, once the sample plan still meets your targets or you rule on new ones. Total budget is about 660k tokens, spread over the build windows after AF1.

## Grader score and notes

An independent grader agent scored this plan 84 out of 100 in round 14, above your bar of 83. Earlier rounds scored 85, 74, 80, 71, 63 and 76 as your revision added your own goal, the 30 new templates and the newest lender rules on every page, and each round's fixes went in.

Its main notes, still open:

- **Business pay (the biggest one):** settled by your call after this round. There is no universal manager pay any more: each asset has its own manager fee, a percent of its revenue (or rent), asked when you add it and filled with the area average for its state if you skip. BA1f builds it and checks every template's DSCR at its starting fee. A business-risk deduction off safety stays open for a later round.
- **Estimates left:** the DSCR, blanket and cash-out rates and PMI are estimates, and the SBA 7(a) DSCR stays 1.15 until SBA's own text confirms 1.25. The 2027 loan limits and HUD rent figures come out about now; BA1 should load them.
- **Speed:** the grader measured 58 to 90 ms a run, slower than the plan's 24 to 46 ms, so BA4 needs a 5 to 6 run setup and one 2.5 s target.
- **Goal year:** the sample plan runs 28 years, not 20, so the goal year follows each portfolio's projection length.
- **Smaller items:** FHA reserves on 3 to 4 units, a haircut on short-term rental income, SBA's franchise directory, and a shorter plan line on the result.

What it liked: every ask is covered, all 30 new template rows matched the engine exactly, the worked examples add up, and the named files exist.
