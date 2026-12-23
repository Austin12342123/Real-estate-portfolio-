# Area rents (AS1)
Raw data the app's area rents come from, read in Austin's Chrome (the container cannot reach huduser.gov or data.census.gov):
- `raw/hud-fy27-fmr.txt`: HUD FY2027 Fair Market Rents, every county (New England: every town), 2,606 FMR areas, 4,764 rows, from huduser.gov `FY27_FMRs.xlsx` (read 2026-12-17).
- `raw/hud-fy27-safmr.txt`: HUD FY2027 Small Area FMRs, 38,601 ZIP codes in 2,600 areas, from `FY27_safmrs.xlsx` (values in tens of dollars; a ZIP can sit in more than one area).
- `raw/census-acs5-2024-b25031-us.txt`: Census ACS 2020-2024 5-year table B25031, median gross rent by bedrooms: 3,222 counties and 33,772 ZIP code areas (data.census.gov, read 2026-12-17).
- `raw/census-acs5-2024-b25031.txt`: the same table for the 50 states, DC and Puerto Rico (read 2026-12-16).

The three 12-17 files went into the repo as one upload from Austin's GitHub account (commit 5c16636, his yes); their SHA-256 matched what Chrome read. Georgia rows match the Georgia-only files read on 12-16 (removed).

`node prototype/area-rents/build-data.mjs` checks the files and writes `prototype/v4/src/engine/94c-area-rents-data.js` (about 2.6 MB); then `cd prototype/v4 && python3 build.py`. `--check` says whether the app copy is up to date.
