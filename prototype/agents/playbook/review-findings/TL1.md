# TL1 independent review (grade B-, d2b7c13; full run 20261204T134744-25015 clean, tree 9db1852d6fc7)
Display-only fix: unaffordable planned assets always show on Timeline/Planned with a reason. Engine src unchanged (stamp only).
1. (medium, TL1b follow-up) The 'wait' reason ("waiting on <previous>, not affordable yet") is chosen by list position only (data/timeline.js whyNot) but the engine's settle() (50-plan.js ~615) tries each blocked asset independently; every unfunded asset has its own need/have/short. Show the own-cash reason for all, drop or demote "waiting on". unfunded.e2e.js and timeline.test.js TL1b currently assert the 'wait' wording and must change with it.
2. (low) "savings above your cushion reach X": the engine figure (best.avail) also includes job money saved; say "savings above your cushion plus job savings".
3. (low) The 'month' branch (cash is there, buy cannot be placed, check Not before) is untested.
4. (low) The guard test (E.without last asset keeps purchase months) exercises existing engine behaviour only.
5. Stale test: tests/timeline/e2e/timeline.e2e.js '320: what-if section starts collapsed' asserts .tlwi count === 1 but the refi what-if added a second .tlwi; select [data-testid=tl-whatif]. Related latent bug: 79-timeline.js ~522/525 use document.querySelector('.tlwi') and may pick the refi block when preserving open state.
Root cause of the user's report: his day job was set to end after month 9 (intentional), so savings never reached the first home's need (about 3,700 short); the engine result was right, the display hid it.
