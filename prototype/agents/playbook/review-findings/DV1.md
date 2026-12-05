# DV1 independent review (grade B+, branch claude/dv1-default-view vs origin/main)
Feature: Planned page opens on Timeline by default; Settings "Planned page opens with" (Timeline / Net worth / Hide, with (i)), saved as UI.startView in rep-v4-ui. Review was read-only; graders were not run by the reviewer.

Does it do what Austin asked: yes. Default is Timeline for new devices and for old devices with no saved choice (UI.startView is validated and defaulted at 20-state.js:299-305, so a missing or junk value becomes 'timeline'; an old saved tab 'nw' is overwritten in memory by applyStartView, not on disk). Open/closed state is still never saved (OPENKEYS), so only startView is new on disk. No migration, no ADDITIONS, no DATA_V bump, no portfolio touched, no popup. A saved choice is never overwritten: only the Settings click (90-clicks.js:76-83) writes startView; the page toggle (90-clicks.js:241-244) writes UI.tab only.

Findings, by severity (none blocking):

1. (low-medium) 80-render.js:75 / 20-state.js:300-304. applyStartView runs on every route change, so a visit-only toggle is lost whenever the user opens an asset and comes back (not only when leaving the page). Scenario: default Timeline, user taps Net worth, opens an asset, presses Back: Timeline again. This matches the old "leaving a page folds everything" rule (DC1) and e2e line "a page toggle lasts the visit only" asserts it, but the Settings note says nothing; the info text says "only lasts until you leave the page", which is accurate. Acceptable, state it in the hand-back.

2. (low) 20-state.js:302-303. When startView is 'hide', applyStartView leaves UI.tab as whatever was saved (possibly 'nw'). Then Hide is lit, and tapping the plain chart toggle shows the old saved tab, not Timeline: e2e only checks the timeline-toggle button. Scenario: choice Hide, saved tab 'nw' from an old device; there is no way to get there from a reload with a tab button other than timeline-toggle, so low. Cheap fix: set UI.tab = 'timeline' when hiding.

3. (low) tests/unit/default-view.test.js. The unit test greps the built app.js with regexes (formatting-sensitive, e.g. `STARTVIEWS = \['timeline'...`; a prettier reflow breaks it, while a logic bug passes). It asserts no behaviour. The e2e file carries the real coverage. Also `['k', ` string checks pass for any file containing that text.

4. (low) tests/dv1/default-view.e2e.js `shown()` and ux-grade J70 `shown()` return 'hide' when neither the timeline nor svg.nw exists, so a render crash or an unloaded page reads as "hide". The 'hide' assertions (e2e "saved Hide survives"; J70 "choice hide ... opens on it", and "(Hide) is kept") can pass for the wrong reason. Add a positive check that the Hide button has class on / the section exists.

5. (low) ux-grade.js J70 adds 8 points; the grader normalises to 100, so every other check's weight shrinks slightly. Not a weakened assertion, but list it as a scoring change. No existing threshold or assertion was edited. info-grade.js H2 only ADDS a label to the map (`/^Planned page opens with/` -> ['startview']); not weakened. J70 does check 40px+ tap targets, aria-checked, three choices, reload persistence, and a seeded startView:'hide' with tab 'nw'.

6. (low, scope) 40-widgets.js:73 changes the Timeline footnote wording ("Assets are paid for in list order, never ahead of the ones above them"). It is unrelated to DV1 and no test asserts the new text; the change appears to be a leftover from another task. Mention it in the hand-back or drop it.

7. (low, a11y) 75-settings.js:238-249. The control uses role=radiogroup/role=radio but no arrow-key handling or roving tabindex (each radio is a separate tab stop), and the group label duplicates the visible heading. The existing "Open the app on" control uses the same pattern, so it is consistent, and the (i) is present. Tap target: .seg button min-height 44px, fine at 320 (3 buttons). Not a primary button; no new primary button on the page.

8. (info) app.js, artifact.html, sw.js, style.css, engine.js stamp changes are build artifacts; engine.js diff is stamp-only. Verify the full ledger run id is on the final tree before claiming green (not checked here).

Regression risk: the one behavioural change outside Settings is 80-render.js: on route change the chart now reopens on the default instead of closing. Any existing check that expects the chart closed after navigating (old DC1 fold checks) would see Timeline open. The author's branch presumably updated these; confirm in the full run that DC1-type checks pass untouched.
