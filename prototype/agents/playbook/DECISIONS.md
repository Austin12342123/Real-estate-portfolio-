# User decisions on the playbook (2026-11-16)
1. Commit hook: the user chose "only commit when no agent is working". STATUS: the hook is configured outside this repository (not found in repo or user settings files visible to the session), so it could NOT be changed from here. Until the user changes it in their Claude Code settings, the orchestrator satisfies it by committing WIP snapshots to the dev branch only (never main), and agents use tools/commit-owned.sh for their own commits.
2. Parallel work: the user chose "parallel in separate copies" (git worktrees via tools/worktree.sh). The orchestrator merges, then runs ONE full grader run on the merged tree before pushing main.
3. Questions: the user chose "rarely, just proceed": agents state assumptions in the report; ask only for data loss / silent money-or-time-basis changes / irreversible actions. (This overrides the playbook's earlier 'ask early' default.)
4. Adoption: yes. CLAUDE.md now carries the agent-workflow section.

- 2026-11-19 (user): ACCEPTED the loosened sync-grade basis-label check (/portfolio row/) after the asset-note text was cut at the user's request.

- 2026-11-25 (user): MERGE the module-split lineage to main ("Merge the new version"). Done: main = ac12b16 (full run 20261123T055744-18571 clean), Artifact v54.
- 2026-11-25 (user): STANDING RULE: publish every resolved card to the live app right away, one by one (see AUTOPUSH.md). Server sync, hosting changes and paid services still need his yes.

## Nov 29 - five workflow fixes (Austin, via his Allow card)
1. Rerun only failing checks while fixing; one full run at the end before push; ux tests open collapsed sections first.
2. Keep Austin's score targets; two rounds in a row < 2 points flags a stalled design to him, does not stop work; fixed rubric between rounds; two graders only on the final round.
3. Skip the uncommitted-changes check while a card is being worked on.
4. Cards go into the repo; one short pointer message instead of multi-part sends.
5. Trim queue.md to a short "order now" list, archive the rest (queue.md is not in this repo/session: owner of that file does it).

## Nov 29 - redesign design reference
Briefing final mockups (12 screens desktop+phone, generator gen2-v9.py.txt, render2.js.txt, grader-1/2.md round 9: 92 and 94): https://claude.ai/artifact/Sg4fkTFBijdzxJh6dt3hBy . Read with the Artifact tool (action read, path per file). Use instead of docs/redesign/briefing-v9/ paths in RD-BRIEFING.md, PE1.md, SC1.md. Colors, fonts, corners come from theme tokens; every figure from the engine.

## Nov 29 - second grader slot (Austin: "Yes, add it")
The grader lock, ledger and reports are per worktree (tools/lib.sh derives ROOT from the worktree that holds the tools), and the grader's test server listens on an ephemeral port (listen 0), so two graders in two worktrees already do not collide. Slot A = the main checkout, slot B = a second worktree of the same tree (tools/worktree.sh). Rules: one run per slot at a time; cite the run id AND the slot's worktree path; a result is valid only for that worktree's exact tree hash; copy the worktree's ledger line into the evidence in the hand-back. Machine has 4 CPUs/15 GB: if a timing-sensitive check fails while both slots run, rerun it alone (rule: never "flaky") and record the load.

## Nov 29 - Austin's answers (relayed with his words)
- HP1: "yes cut it to 4": Health shows exactly cushion, runway, debt-to-income, combined loan-to-value; no other home for outside cash (drop unless already shown elsewhere).
- K53 (accent colour): loosen to "accent is not red/orange and not the bad color"; palette colors only need to be commonly known to go well together; matters less than functionality, must not hold up a card.
- MF1 manager fee: keep the four defaults (GitHub Action fetches state averages; labelled national fallback; midpoint for multi/commercial; no autofill for business).
- Gain/loss sign + arrow: already approved with Themes v2 (Nov 25).
- Accounts: ACC0 is live; the Send Email hook was set up Nov 26 and tested; check the function secrets are in place before asking him.
