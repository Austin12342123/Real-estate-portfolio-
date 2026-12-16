# Area rents (AS1)
Raw data the app's area rents come from, as read on 2026-12-16 in Chrome:
- `raw/hud-fy27-fmr-ga.txt`: HUD FY2027 Fair Market Rents, Georgia (112 FMR areas, 159 counties), from huduser.gov `FY27_FMRs.xlsx`.
- `raw/hud-fy27-safmr-ga.txt`: HUD FY2027 Small Area FMRs for the ZIP codes in FMR areas that include Georgia, from `FY27_safmrs.xlsx` (values in tens of dollars).
- `raw/census-acs5-2024-b25031.txt`: Census ACS 2020-2024 5-year table B25031, median gross rent by bedrooms: all states, Georgia counties, Georgia ZIP code areas (data.census.gov).

`node prototype/area-rents/build-data.mjs` checks the files and writes `prototype/v4/src/engine/94c-area-rents-data.js`; then `cd prototype/v4 && python3 build.py`. `--check` says whether the app copy is up to date. To add a state, append its rows in the same formats (HUD xlsx rows, Census `api/access/data/table?id=ACSDT5Y2024.B25031`) and rerun.
