# SOURCES-round3: public data batch for main agent #3 (supporter, no verdicts)
Read on 2026-12-13. Tags: READ = read at the source by me (FRED CSV, or the PDF/HTML text I downloaded); SNIPPET = search-result summary only, UNVERIFIED; NF = not found or blocked.
Blocked from this sandbox (the proxy refuses them, or the site returns 403): huduser.gov (empty 202), hud-rents.pages.dev, pasadenatx.gov, va.gov, archives.hud.gov, legacy.sba.gov, bizbuysell.com (403), singlefamily.fanniemae.com (403). Bankrate's state table is drawn by script, so it is not in the fetched page text.

| # | figure | value | as of | URL | tag |
|---|---|---|---|---|---|
| 1 | G.19 new-car 60-mo, commercial banks (RIFLPBCIANM60NM) | 7.54% | 2026-08 (quarterly; latest obs) | https://fred.stlouisfed.org/series/RIFLPBCIANM60NM | READ |
| 1 | G.19 new-car 48-mo (FRED id TERMCBAUTO48NS; RIFLPBCIANM48NM is not a valid FRED id, it returned HTML) | 7.47% | 2026-08 | https://fred.stlouisfed.org/series/TERMCBAUTO48NS | READ |
| 1 | Used-car avg loan rate / new-car avg (Experian State of Automotive Finance) | 11.19% / 6.35% | 2026Q2 | experian.com (via search; Q3 not found) | SNIPPET |
| 2 | New-car depreciation yr 1 | Carfax ~12.5% (then ~5%/yr for 4 yrs); KBB ~20% | 2026 pages | https://www.kbb.com/car-depreciation ; https://www.experian.com/blogs/ask-experian/how-much-do-cars-depreciate-per-year/ | SNIPPET |
| 2 | Yr 3 | no source gave a yr-3 figure; implied by Carfax curve ~22% (12.5 + 2x5; this is my arithmetic, not a published figure) | - | - | NF |
| 2 | Yr 5 | KBB ~60%; Carfax ~60% (worth 40%); iSeeCars 2026 study 41.8% average 5-yr loss | 2026 | same + iSeeCars | SNIPPET (sources conflict) |
| 3 | Bankrate homeowners ins. by state, $300K dwelling, full table | not readable (script-rendered). Partial: US 2,424 (Apr 2026 page); DE 966, AK 1,035, NH 1,039, WV 1,047, KS 4,444 | 2026 | https://www.bankrate.com/insurance/homeowners-insurance/states/ | SNIPPET (partial) |
| 3 | Bankrate national $2,470, $300K dwelling, Quadrant data | 2,470 | 2025-08-25 | https://www.bankrate.com/press-releases/national-average-cost-of-home-insurance-in-the-united-states-is-2470/ | READ |
| 4 | HUD FY2026 FMR 2BR/3BR Atlanta HMFA | 1,820 / 2,182 | FY2026 revised | third-party mirror (blocked) via search | SNIPPET |
| 4 | Houston (SAFMR by ZIP applies to the Houston HMFA vouchers): ZIP 77034/77036 2BR 1,380 3BR 1,860; ZIP 77501 1,540 / 2,070; Harris Co. (third-party blog) 1,196 / 1,606 | - | FY2026 eff. 2025-11-01 | https://pasadenatx.gov/DocumentCenter/View/10575/FY-2026-FAIR-MARKET-RENTS-PDF (blocked); https://rentsolve-site.pages.dev/blog/fair-market-rent-by-city | SNIPPET |
| 4 | Dallas County (third-party blog) | 1,217 / 1,632 | FY2026 | rentsolve-site.pages.dev (above) | SNIPPET, source unclear |
| 4 | Phoenix, Cleveland, Tampa, Memphis, Indianapolis | not found reliably (Cleveland 2BR 1,274 in a LendingTree study may be FY2027) | - | https://www.lendingtree.com/home/mortgage/fair-market-rents-study/ | NF |
| 4 | NOTE: search results say FY2027 FMRs took effect 2026-10-01 (not confirmed at HUD). If so, FY2026 is no longer current | - | - | - | SNIPPET |
| 5 | 2026 conforming 1-unit baseline / ceiling | 832,750 / 1,249,125 | FHFA 2025-11-25 | https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-values-for-2026 | READ |
| 5 | 2026 baseline 2/3/4 units | 1,066,250 / 1,288,800 / 1,601,750 | same | https://www.fhfa.gov/document/fhfa-cll-addendum-cy2026.pdf | READ |
| 5 | FHA 2026 floor 1-unit / ceiling 1-unit | 541,287 / 1,249,125 (2-unit 693,050 / 1,599,375; 4-unit 1,041,125 / 2,402,625) | ML 2025-23, 2025-12-11 | https://www.hud.gov/sites/dfiles/hudclips/documents/2025-23hsgml.pdf | READ |
| 5 | 2027 conforming baseline 855,400; FHA CY2027 limits issued (FHA INFO 2026-29, 2026-12-02) | - | Nov/Dec 2026 | https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-for-2027 | SNIPPET |
| 6 | SBA 7(a) max loan | $5 million | page read 2026-12-13 | https://www.sba.gov/partners/lenders/7a-loan-program/terms-conditions-eligibility | READ |
| 6 | 7(a) max variable rate | base + 6.5% (<= 50K), +6.0% (50,001-250K), +4.5% (250,001-350K), +3.0% (> 350K) | same | same | READ |
| 6 | 7(a) maturity | "10 years or less, unless financing or refinancing real estate or equipment with a useful life exceeding 10 years"; "25 years including extensions for real estate". Separate working-capital term not stated on that page | same | same | READ |
| 6 | 7(a) guaranty (upfront) fee FY2026 | sources conflict (NerdWallet: 0 for loans <= $950K); SBA notice 5000-872051 not readable (legacy.sba.gov blocked) | FY2026 | https://www.sba.gov/document/information-notice-5000-872051-7a-fees-effective-october-1-2025-fiscal-year-2026 | NF |
| 6 | Minimum equity injection | not read | - | - | NF |
| 7 | BizBuySell median sale price | $350,000 (Q3 2026, +17% y/y per release) | 2026Q3 | https://finviz.com/news/404656/bizbuysell-releases-q3-2026-insight-report | SNIPPET |
| 7 | Cash-flow (SDE) multiple / revenue multiple | 2.7 / 0.7 (Q2 2026 levels; Q3 release gives only "+2.6%" for the cash-flow multiple) | 2026Q2 | https://www.bizbuysell.com/insight-report/ (403) | SNIPPET |
| 8 | CBRE H1 2026 all-property avg cap rate | ~6.6% (read off a chart in a secondary write-up); per-type tables gated | H1 2026 | https://www.cbre.com/insights/reports/us-cap-rate-survey-h1-2026 ; https://www.credaily.com/briefs/cbre-h1-2026-cap-rate-survey-finds-sentiment-split/ | SNIPPET |
| 8 | 2026 CMBS collateral weighted cap rates: garden multifamily 5.51%, anchored retail 6.48%, super-regional mall 8.94%, overall range 5.41-8.02% (securitised sample, not a market average) | - | 2026 | https://commercialobserver.com/2026/06/2026-cmbs-cap-rates/ | SNIPPET |
| 8 | NYC stabilised multifamily 5-5.5%; Chicago suburban Class A office 10-12.5% (CBRE H1 2026 examples) | - | H1 2026 | credaily write-up above | SNIPPET |
| 8 | Industrial, self-storage, national office by type | not found in readable sources | - | - | NF |
| 9 | PM fee single-family | 8-12% of collected rent, 10% most common; avg 8.49% (iPropertyManagement, 2022 data); leasing fee 50-100% of 1 month; BiggerPockets 722 offices: yr-1 all-in 16.2% of rent on $1,800/mo | 2026 pages | https://ipropertymanagement.com/research/property-management-fees ; https://www.biggerpockets.com/blog/what-a-property-manager-really-costs-and-how-to-self-manage-for-less | SNIPPET (no NARPM survey found) |
| 9 | Seller costs | Redfin: commission 3-6%; Redfin Aug 2025: commissions back to pre-settlement level; Opendoor (interested party): 5-5.5% combined 2026; Homes.com: other seller closing costs 1-3%; Zillow (older): 8-10% total incl. commission | 2025-26 | https://www.redfin.com/blog/closing-costs/ ; https://www.opendoor.com/w/blog/who-pays-real-estate-agent-commission ; https://www.homes.com/learn/how-much-does-it-cost-to-sell-a-home/ | SNIPPET |
| 10 | Freddie Mac PMMS 30y / 15y | 7.23% / 6.51% (no newer obs; next release 2026-12-17) | 2026-12-10 | https://fred.stlouisfed.org/series/MORTGAGE30US | READ |
