# Best available: how the app scans every card (Dec 3 2026)

Austin's asks: "create a workflow the application can follow so the app can quickly find the best possible asset card. The app should be able to scan through every asset card then accurately and reliably produce the best asset card the user can buy", and "Every feature on the app needs to eventually function without use of claude."

So the scan is plain code that gives the same answer every time for the same inputs. The cards are static data inside the app. Nothing calls Claude or any other AI, now or later.

Prototype and timing: `tools/scan.js` (run `node scan.js`). Cards: `../best-available-templates-expanded.json` (997 cards).

## The short version

1. The app runs your plan once, the same base run as today.
2. Every card in every category is filtered, sized and quick-scored with plain arithmetic against that one base run. That takes about 4 ms for all 997 cards in Node, 24 ms at worst, and roughly 100 ms at worst at the 4x phone slowdown.
3. Each card also gets a ceiling: the highest score a full run could possibly give it.
4. Full engine runs go to the best few. They keep going in ceiling order until the best full score beats every remaining ceiling. At that point no unrun card can win.
5. If the run budget ends first, the app still shows the best card. It also says how close the call was: no other card can beat it by more than N points.

## Step by step

### 0. Load (once per app open)
- The cards ship inside the app as one data block:

  | Version | Size |
  |---|---|
  | Minified | 775 KB |
  | Gzipped | 65 KB |
  | Numbers and tags only (why and basis loaded when shown) | 374 KB |

  Parsing takes about 2 ms.
- Your saved edits to a card replace its fields by id.
- An index puts each card's numbers into flat typed arrays (price, rent, fixed costs, management, units, rehab, revenue, manager pay %, own down payment and rate) plus filter flags (category, live-in, hands-off). Building it takes about 3 ms for 997 cards. No objects are built during a scan, so the scan stays fast.
- Each card also carries its loan list: its own loan plus the standard loans that fit it, up to 8 (Best for me).

### 1. Base plan (1 full run)
- The base run gives trust cash for every month and a running "lowest cash from here to plan end" (suffix minimum).
- Checking that cash never runs out after a buy is then one lookup per candidate, not a loop over every month.
- The base run also gives:
  - the growth factor (plan-end monthly cash flow divided by first-year monthly cash flow)
  - your fair share of the gap to your goal
  - your emergency months
  - your monthly surplus

### 1b. Calibration runs (proposed, 2 full runs, only when the budget allows 9 or more)
Most of the gap between a quick score and a full score comes from the goal estimate. The proposal:
- run two probe buys of typical size against the base plan
- fit how much plan-end cash flow one dollar of first-year cash flow is worth, and what each dollar of cash in costs
- use that fit for every card's goal estimate

The prototype shows why this matters (see "Tested"): with the estimate within 5%, the app proves the best card in 398 of 400 cases. BA3 measures how close the real engine gets.

### 2. Filters (no arithmetic)
- Filters: category, Live-in, Work and VA eligibility.
- A loan you named on the Loan card means that loan alone.
- Owner-occupied loans appear only with Live-in Yes.
- A filtered-out card costs nothing.

### 3. Size every card with quick checks
- Each card is tried with each of its loans, inside its size band:

  | Kind | Band |
  |---|---|
  | Homes | 0.6x to 1.6x |
  | Commercial and businesses | 0.5x to 2x |
  | Duplex to fourplex | 2 to 4 units |
  | Packs | 4 to 12 |
  | Buildings | 5 to 40 or 40 to 300 units |

- A quick check is the lender math in closed form: loan, payment, NOI, DSCR, cash flow, cash in. It tests:
  - every hard fail of Can I buy this?
  - your Cash card
  - whether the trust can fund the buy within 6 months of your month without running out later
- Every gate gets stricter as size grows: rent tapers at the 0.85 power, and cash and loan size grow. So the app:
  - tests the top of the band
  - if that fails, halves the gap 7 times
  - handles a loan floor ($75k DSCR loans, $1M agency-type loans) by testing inside the band when the bottom fails
- Each passing card enters the list at its largest passing size and at 75% of it.
- At most about 12,300 quick checks per tap, across all four categories.

### 4. Quick score every candidate
The same 100 points as BA3:

| Part | Points | Source |
|---|---|---|
| Goal | 40 | First-year cash flow after your time × growth factor, against the mark (largest rise in the search, or your fair share if smaller) |
| Safety | 30 | DSCR, reserves and stress (rate +2 points; for rentals also rent −10%) |
| Cash return | 20 | Cash on cash |
| Timing | 10 | Months after the asked month |

The cautions apply as in BA3.

### 5. A ceiling for every candidate
- Only two parts can come out different in a full run: the goal part (the plan-end rise) and the safety part. Cash return and timing are the same arithmetic.
- BA3's tests measure the largest gaps the real engine shows:
  - eps: the largest relative change in the rise
  - sigma: the largest change in safety points
- The ceiling is: goal (rise × (1 + eps), capped at 40) + safety (+ sigma, capped at 30) + cash return + timing.
- The app widens eps and sigma, to 1.25 times the gap, whenever a full run in this tap shows a bigger gap than expected. A bad estimate makes the app run more cards. It never makes it skip the winner.

### 6. Full runs and the proof
- Run the best 4 cards at both sizes. This is the 8 finalist runs in the plan.
- Then go through the rest in ceiling order.
  - If a ceiling is below the leader's full score, stop: every card after it is lower too, so none can win.
  - If a ceiling could only tie the leader and that card needs as much cash or more, skip it, because a tie goes to less cash.
- The budget is the BA4 phone budget: 2,000 ms divided by the measured base run, at least 5, at most 20. Two runs stay in reserve for the other categories.
- A tie goes to less cash, then to card id, so the answer never depends on order.

### 7. Other categories
- The best of each other category gets a full run only if its ceiling is at least 10 points above the pick, the threshold for the better-category warning. Otherwise the warning can't be true, so no run is spent.

### 8. Nothing fits
- No candidate passes in your window. For each card and loan:
  - check the gates at the bottom and middle of the band
  - find the earliest month the trust covers cash in, by halving over the suffix minimum, which only rises with time
- The earliest month across all cards wins. Ties go to less cash.
- Gates that don't improve with time (DSCR, loan size, self-sufficiency) are counted. The most common one is named with its fix.
- Up to 4 full runs confirm the month, as in the plan.

### 9. The result
- The pick with its Fit score, and the next two by Fit.
- The better-category box when it applies.
- When the budget ran out before the proof (step 6), the Why this one row adds: "Other cards may score up to N points higher; this is the best of the ones checked in full." N comes straight from the ceiling, so it is a real bound, not a guess.

### Slices and cache (BA4)
- The scan runs in slices of about 100 cards, each under 10 ms at 4x slowdown, far below the 150 ms limit. Each full run is its own slice, so cancel and the progress count work as BA4 describes.
- Results are cached by portfolio, goal, answers and card-set version. Editing a card bumps the version.

## Why the answer is reliable
- Every candidate that can pass is scored. The filters drop only cards your answers rule out.
- No card is skipped unless its ceiling is below the full score of a card already run.
- The ceiling holds as long as eps and sigma really cover the gap between the quick and full scores. BA3 measures that gap on every fixture, and each tap widens it when it sees more.
- The scan is deterministic: the same inputs give the same pick, with no randomness and no AI.

## Tested (prototype, `node scan.js`)
- **Quick check vs. checker:** matches `model.js` on all 997 cards (same pass or fail, cash flow and DSCR).
- **Speed:** 400 random cases, varying cash ($10k to $9M), savings, cash dips, goal gap, growth, emergency months, Cash card, live-in, hands-off, VA and asked month:
  - scan of all 997 cards: about 4 ms on average in Node, 24 ms at worst
  - about 17 ms on average at the BA4 4x slowdown, about 95 ms at worst (under the 300 ms quick-check limit)
- **Correctness:** each case's pick was compared with brute force, a full run of every candidate. The full run is a stand-in that moves the rise and safety by a set amount, because the real engine isn't reachable from here.

| Stand-in error | Proven best | Budget ran out first | Pick in those cases | Wrong picks | Full runs per tap |
|---|---|---|---|---|---|
| Rise ±15%, safety ±3 (harsh) | 384 of 400 | 16 | the true best in 14; the other 2 at most 1.0 point short, inside the 1.9-point bound shown | 0 | 11.3 average, 20 most |
| Rise ±5%, safety ±1 (with calibration runs) | 398 of 400 | 2 | at most 0.1 point short | 0 | 9.8 average, 19 most |

- **Nothing fits:** 17 of 400 cases. The earliest month was found by lookup.

## Changes to BA3 and BA4

### BA3 (score and messages)
- Templates come from `best-available-templates-expanded.json` (997 cards) as well as the original 30.
- The engine table of size bands stays as planned.
- New in `engine/93-best.js`:
  - the ceiling (step 5)
  - the ceiling-order full-run loop with the stop rule (step 6)
  - the 10-point ceiling test before cross-category runs (step 7)
  - the "up to N points" line when the budget ends first (step 9)
- New in Done when:
  - on every fixture, measure eps and sigma between quick and full scores for every candidate the search runs, and save them as the engine's starting values
  - brute-force test on the 7 fixtures: full-run every candidate and check that the pick matches
- Optional: the two calibration runs (step 1b), kept only if they cut eps on the fixtures.

### BA4 (runner)
- Build the typed-array index once at app open, and keep it until a card is edited.
- Slice by about 100 cards. The base run sets the budget as planned.
- The cache key adds the card-set version.
- Done when adds: the scan of all 997 cards stays under 300 ms at 4x CPU on the 36-asset sample.

### BA2b (templates)
- Load the expanded file next to the 30.
- The Examples screen keeps its 16 tier cards. "More examples (N)" opens the full list with the tag filters (kind, strategy, condition, market or industry, size, live-in, work).

## Not yet known
- eps and sigma for the real engine. The prototype's stand-in errors are guesses, and BA3 measures the real values.
- The cards' numbers come from `tools/model.js`, matched to the plan's figures within $25. BA2b regenerates them from the engine and drops any card the engine fails.
