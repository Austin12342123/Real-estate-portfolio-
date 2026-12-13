# REFI1 plan: Refinances page (thread cmsg_01NeAS88vkxnsBRcyCSt4MQhVmHxM7u83XafJ6P6QUNaVv)
1. Engine: src/engine/58b-refi-overview.js, exported in 98-api.js; normalize keeps cashOut.for. DONE
2. Page: src/app/96-refi-page.js, route 'refi' in 80-render.js, header button in 50-planned.js, Finances link card in 65-finances.js, box edits coLtv/coRate/coTermY in 85-edit-actions.js, INFO keys refi* in info.js, .rf* styles in style.css. DONE
3. Checks here: node --check on bundles; fake-DOM render smoke (seed + loans-due scenario) OK; tests/refi/refi.test.js 8/8 under a node shim (vitest not installed); engine unit files money/timeline/buy2/d4c/nw1/afford/jb1/hc1/smp1/inflation/moneyview: same results as main. DONE
4. Left for the build session: vitest run, e2e/screen checks (header at 320px may wrap: one more button), full grader, artifact publish, merge.
