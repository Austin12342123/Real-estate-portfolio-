# fin1 plan (FIN-NOW1)
Goal (user): "Why is there no positive portfolio cash flow when the asset I have is plus 350" ; decision "2, skip for first loan".
a) Finances 'Your month' table = month 0, owned only -> heading 'Right now (homes you own today)' + line 'Your planned home starts paying in <month>, adding +$X/mo' (planned view, first planned buy, X = that asset's plan cash flow in its buy month, page's dollars). Omitted when nothing planned / Real view.
b) DTI ok reason: 'lenders should approve' -> says it checks monthly payments vs income (DTI) only, not total debt vs value. Same in Health DTI how-text.
c) p-cltv: a home's own first loan whose program allows more than the cap (FHA 3.5% down, VA 0%) is not held to the 85% cap: only the part of that loan above cap x value is left out; liens, credit-line draws, refinances and cash-outs still count in full. Bar on Planned page uses the same number.
Misreadings: (1) dropping the whole cap for FHA owners (no: later debt still capped); (2) changing o.cltv itself (no: new o.cltvCap, o.cltv stays raw); (3) relabeling the plan-end block (no: stays 'At plan end (YYYY)').
Files: src/engine/50-plan.js, 55-finance.js, 60-trust.js, 65-checks.js, src/app/50-planned.js, 65-finances.js; grader/logic-grade.js (new L12.21), grader/sync-grade.js (wording), escaped-defects.md.
Checks: RED L12.21 first (logic slice), then fix; design + main slices. Budget: 4 slices, no full.
## log
