# bug-lender-rules plan (A3-A7)
Goal: one DSCR value + explanation on every screen; no MI on custom; FHA/owner-occupied no DSCR block + live unit; lender rule vs plan wording; Timeline skips blocked homes; Apply buttons; state field.
Misreadings: (1) default basis lender vs NOI (chose lender for homes, NOI for commercial/business, switch in Assumptions); (2) FHA ids = fha,k203,mfFha,mfK203; (3) A7 table cannot be filled without network -> empty, flat default stays.
Files: v4/src/engine/{20,30,50,60,65,70,72,92,98,15-state}, v4/src/app/{45,50,60,75,79,85,88,90}, data/timeline.js, grader/logic/lender.js, grader/logic-grade.js.
Checks: L4.B1-B4, L12.B5-B6, L7.B7 in grader/logic/lender.js. Budget: 10 slices, no full.
