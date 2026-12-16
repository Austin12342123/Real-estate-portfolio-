# AS1 plan: area rents (HUD Fair Market Rents + Census median rents)
Goal (his words, Dec 16): "You can open a chrome tab and find all of the rent data you need now". Build order (Dec 13): "Census area rents"; the HUD FMR + Small Area FMR files were the open ask.
Interpretation: when an asset has a zip, county or state (typed address or AS2 area), show what the area rents for at its bed count: the HUD FY2027 Section 8 limit (Small Area FMR for the zip, else the area FMR) and the Census median gross rent (ACS 2020-2024 5-year, zip -> county -> state). Offer to fill the rent boxes on the Add deck; never change a saved asset's rent by itself.
Worked example: "4231 Wexford Downs Way, Acworth, GA 30101", 4 beds -> Section 8 limit $2,660 (SAFMR zip 30101, Atlanta metro), area FMR $2,493, Census median $2,181 (zip 30101, 4 beds).
Likely misreadings: (1) HUD numbers are not market rent: they are what a voucher can pay, labelled "Section 8 limit". (2) Census gross rent includes utilities and is a 5-year average, labelled as such. (3) Only Georgia has HUD and county/zip Census data; other states get the Census state median only, and say so.
Files: prototype/area-rents/ (raw files, build-data.mjs, README.md), v4/src/engine/94c-area-rents-data.js (generated), v4/src/engine/94c-area-rents.js, 98-api.js export, v4/src/app/60-asset-editor.js (Area rents card), v4/src/app/86-asset-flow.js (rent / unit rent card note + Use chips), tests/as1/area-rents.test.mjs.
Data safety: no DATA_V change, no migration, no stored field added; the card reads h.addr / h.area / h.info.beds.
Checks here: node tests/as1/area-rents.test.mjs; node tests/as2/listing.test.mjs (unchanged behaviour); python3 build.py --check. No browser in this container: screen checks and the full grader are for the build session.
Budget: grader slices only if they run without a browser (they do not here); 0 full runs.
Rollback: revert the AS1 commit; nothing stored changes.
