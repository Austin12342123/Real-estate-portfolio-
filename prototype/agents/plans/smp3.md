# smp3 plan (E-SMP3-1)
Goal (Austin): never lose user data; a sample asset the user BOUGHT (and edited) survives loading another sample with the user's values.
Acceptance: 16 ordered seed pairs (seed, seedBig, seedPlan, seedStretch): load A, buy first planned asset, rent 4321, load B -> exactly one asset at that id/address, owned, rent 4321. User-added asset with a sample address wins over the sample copy.
Misreadings: (1) keep both copies (no: exactly one); (2) edited-but-not-bought assets also kept (no: disclosed assumption, replaced); (3) sampleIds of B still listing the carried id (would lose it on the 3rd load) -> exclude carried ids.
Files: prototype/v4/src/engine/82-seeds-plan.js, tests/smp1/*, escaped-defects.md. Checks: vitest tests/smp1, smp1.e2e, <=2 slices (logic).
Rollback: revert 82-seeds-plan.js.
## log
- RED: vitest tests/smp1 on 83067e7 + new tests: 18 of 57 failed. GREEN after fix: 57/57. Mutation: BOUGHT test fails with sampleOwned deleted (old version passed).
- e2e tests/smp1/smp1.e2e.js ALL PASS (320/390/1280). logic slice run 20261213T060013-26155 clean.
