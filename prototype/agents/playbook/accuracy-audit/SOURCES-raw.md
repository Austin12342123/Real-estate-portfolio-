# SOURCES-raw: public real-world figures (supporter data, no verdicts)
Gathered 2026-12-13 by the supervisor/supporter agent. Status key:
- **V-data**: downloaded the machine-readable series myself (FRED CSV, fredgraph.csv?id=SERIES); the computed numbers are reproducible from the CSVs in /tmp/claude-0/s/028646912559/scratchpad/sup/*.csv
- **V-page**: read on the page itself (WebFetch)
- **S**: search-result summary/snippet only, NOT read on the primary page. Treat as unverified.
- **NF**: not found / blocked

Blocked hosts: huduser.gov (HTTP 202, empty body, bot wall), legacy.sba.gov (no DNS in this sandbox). So HUD FMR and SBA fee notice could not be read at the source.

| # | Figure | Value | Unit | As of | Source URL | Status |
|---|---|---|---|---|---|---|
| 1 | PMMS 30-yr fixed (FRED MORTGAGE30US) | 7.23 | % | week of 2026-12-10 | https://fred.stlouisfed.org/series/MORTGAGE30US | V-data |
| 1 | PMMS 30-yr, 12-mo range (2025-12-11..2026-12-10) | 5.98 to 7.40 | % | same | same | V-data |
| 1 | PMMS 15-yr fixed (MORTGAGE15US) | 6.51 | % | 2026-12-10 | https://fred.stlouisfed.org/series/MORTGAGE15US | V-data |
| 1 | PMMS 15-yr, 12-mo range | 5.35 to 6.73 | % | same | same | V-data |
| 7 | 2026 standard deduction single / MFJ / HOH | 16,100 / 32,200 / 24,150 | $ | Rev. Proc. 2025-32 (Oct 2025) | https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill | V-page |
| 7 | 2026 brackets single (start of 12/22/24/32/35/37%) | 12,400 / 50,400 / 105,700 / 201,775 / 256,225 / 640,600 | $ taxable income | same | same | V-page |
| 7 | 2026 brackets MFJ (same order) | 24,800 / 100,800 / 211,400 / 403,550 / 512,450 / 768,700 | $ | same | same | V-page |
| 7 | 2026 LTCG 0% top / 15% top, single | 49,450 / 545,500 | $ | Rev. Proc. 2025-32 | https://www.kiplinger.com/taxes/irs-updates-capital-gains-tax-thresholds ; https://experian.com/blogs/ask-experian/long-term-capital-gains-tax-rates | S |
| 7 | 2026 LTCG 0% top / 15% top, MFJ | 98,900 / 613,700 | $ | same | same | S |
| 7 | 2027 standard deduction single / MFJ / HOH | 16,600 / 33,200 / 24,925 | $ | Rev. Proc. 2026-35 (Nov 5 2026) | https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2027-taxpayers-continue-to-benefit-from-the-working-families-tax-cuts | S |
| 7 | 2027 LTCG 0% top single / 15% top MFJ | 51,050 / 633,600 | $ | Nov 2026 | https://www.morningstar.com/news/marketwatch/20261107124/here-are-the-2027-capital-gains-tax-rates-for-each-income-level | S |
| 7 | SS wage base 2026 / 2027 | 184,500 / 192,300 | $ | SSA 2026-10-14 | https://www.payroll.org/news-resources/news/news-detail/2026/10/14/social-security-wage-base-increases-to-$192-300-for-2027 ; https://www.journalofaccountancy.com/news/2026/oct/social-security-wage-base-and-cola-announced-for-2027/ | S |
| 7 | Residential rental recovery 27.5 yr; nonresidential 39 yr; unrecaptured 1250 max 25%; NIIT 3.8% at MAGI 200k single / 250k MFJ (not indexed) | statutory | - | - | IRC 168(c), 1(h)(1)(E), 1411; IRS Pub 527/946 | NOT fetched this round (statutory, from training knowledge; fetch if needed) |
| 4 | FHA annual MIP, term >15y, base loan <= 726,200: LTV <=95 / >95 | 0.50 / 0.55 | %/yr | ML 2023-05, eff. 2023-03-20 | https://archives.hud.gov/news/2024/2023-05hsgml.pdf ; https://www.fha.com/fha_requirements_mortgage_insurance | S |
| 4 | FHA annual MIP base loan > 726,200: LTV <=95 / >95 | 0.70 / 0.75 | %/yr | same | same | S |
| 4 | FHA MIP duration | LTV>90: life of loan; <=90: 11 yrs | - | same | same | S |
| 4 | FHA UFMIP | 1.75 | % of base loan | same | same | S |
| 4 | FHA min down (580+ FICO) | 3.5 | % | - | not fetched this round | NF |
| 4 | Search noted ML 2026-05 (2026-05-20) concerns large-loan threshold, not MIP; no MIP change found | - | - | - | https://www.hud.gov/sites/default/files/hudclips/documents/2026-05hsgml.pdf | S |
| 5 | 2026 conforming limit 1-unit baseline / high-cost ceiling | 832,750 / 1,249,125 | $ | FHFA Nov 2025 | https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-values-for-2026 | S |
| 5 | 2026 FHA floor / ceiling 1-unit | 541,287 (Zillow says 541,288) / 1,249,125 | $ | HUD Dec 2025 | https://www.inman.com/2025/12/12/fha-will-back-loans-up-to-1-249m-in-high-cost-markets-next-year/ | S |
| 5 | 2027 conforming baseline / ceiling | 855,400 / 1,283,100 | $ | FHFA 2026-11-24 | https://www.fhfa.gov/news/news-release/fhfa-announces-conforming-loan-limit-for-2027 | S |
| 5 | VA funding fee purchase <5% down: first / subsequent use | 2.15 / 3.30 | % | 2023 schedule, still in effect | https://www.va.gov/housing-assistance/home-loans/funding-fee-and-closing-costs/ | S |
| 5 | VA fee 5-<10% down / >=10% down (any use) | 1.50 / 1.25 | % | same | same | S |
| 5 | VA IRRRL | 0.50 | % | same | same | S |
| 6 | WSJ/bank prime (FRED DPRIME) | 7.00 | % | 2026-12-03 | https://fred.stlouisfed.org/series/DPRIME | V-data |
| 6 | SBA 7(a) max variable spread over prime: <=50k / 50-250k / 250-350k / >350k | +6.5 / +6.0 / +4.5 / +3.0 | pp | rule; ABR change eff 2026-03-01 | https://www.bankrate.com/loans/small-business/sba-loan-rates/ ; https://www.govinfo.gov/content/pkg/FR-2026-02-10/html/2026-02660.htm | S |
| 6 | SBA 7(a) FY2026 upfront guaranty fees | conflicting: NerdWallet says 0 for loans <= 950,000; tiers above not confirmed | - | FY2026 | https://www.sba.gov/document/information-notice-5000-872051-7a-fees-effective-october-1-2025-fiscal-year-2026 (redirects to legacy.sba.gov, blocked) | NF (unverified) |
| 6 | SBA 7(a) max term business / real estate | 10 / 25 | yr | - | not fetched this round | NF |
| 6 | SBA 504 25-yr effective rate, Oct 8 2026 sale | 6.97 | % | 2026-10 | https://www.crowdfundedwealth.com/articles/sba-504-loan-rates-2026 (low-reputation secondary) | S |
| 6 | SBA 504 25-yr, Dec 2025 (context) | 6.05 | % | 2025-12 | https://cdcnewengland.com/post/sba-504-rates-reach-12-month-low | S |
| 6 | SBA 504 structure 50/40/10 | - | - | - | not fetched this round | NF |
| 2 | CPI-U all items, 12-mo, NSA (CPIAUCNS Nov26/Nov25 = 336.040/324.122) | 3.68 | % | 2026-11 | https://fred.stlouisfed.org/series/CPIAUCNS | V-data |
| 2 | (SA series CPIAUCSL, for reference) | 3.73 | % | 2026-11 | https://fred.stlouisfed.org/series/CPIAUCSL | V-data |
| 2 | CPI rent of primary residence, 12-mo, NSA (CUUR0000SEHA 452.596/439.275) | 3.03 | % | 2026-11 | https://fred.stlouisfed.org/series/CUUR0000SEHA | V-data |
| 3 | FHFA all-transactions HPI US (USSTHPI) 12-mo, Q3 2026 vs Q3 2025 | 2.93 | % | 2026Q3 | https://fred.stlouisfed.org/series/USSTHPI | V-data |
| 3 | Same index annualised 1991Q1 (167.71) -> 2026Q3 (723.22), 35.5 yrs | 4.20 | %/yr nominal | 2026Q3 | same (my computation) | V-data |
| 3 | FHFA's 2026 conforming-limit rise = HPI change Q3'24-Q3'25 | 3.26 | % | Nov 2025 | https://sf.freddiemac.com/articles/news/loan-limit-values-for-2026 | S |
| 11 | Buyer closing costs, LodeStar national avg (excl. lender fees and commissions) | 4,528 (~1.04% of price) | $ | 2026 report | https://www.finder.com/mortgages/closing-costs ; https://www.hawaiinewsnow.com/bankrate-article/2026/11/02/mortgage-closing-costs-what-they-are-how-much-youll-pay/ | S |
| 11 | Buyer closing costs, common range (incl. lender fees) | 2 to 5 | % of price/loan | - | https://www.redfin.com/blog/closing-costs-when-buying-a-home/ ; https://www.lendingtree.com/home/mortgage/closing-costs/ | S |
| 11 | Seller: total commission typical 2026 | 5 to 5.5 (Opendoor, interested party); Redfin: 3-6 range; Redfin Aug 2025: commissions back to pre-settlement level | % | 2025-2026 | https://www.opendoor.com/w/blog/who-pays-real-estate-agent-commission ; https://www.redfin.com/blog/closing-costs/ | S |
| 11 | Seller non-commission closing costs | 1 to 3 | % | 2026 | https://www.homes.com/learn/how-much-does-it-cost-to-sell-a-home/ | S |
| 11 | No single published 2026 "total seller cost %" figure found (the search tool's 6-9% was its own synthesis, not a source) | - | - | - | - | NF |
| 12 | FDIC national avg savings rate (FRED SNDR) | 0.39 | % | 2026-11 | https://fred.stlouisfed.org/series/SNDR | V-data |
| 12 | High-yield savings avg (Curinos via Experian) | 1.68 | % APY | 2026-11 | https://experian.com/blogs/ask-experian/average-savings-account-rates/ | S |
| 12 | Fed funds target range (DFEDTARL/DFEDTARU) | 4.00 to 4.25 | % | 2026-12-12 | https://fred.stlouisfed.org/series/DFEDTARU | V-data |
| 8 | Homeowners ins. national avg, $300K dwelling (Bankrate) | 2,424 | $/yr | Apr 2026 page | https://www.bankrate.com/insurance/homeowners-insurance/homeowners-insurance-cost/ | S |
| 8 | Other 2026 national avgs (different methods) | NerdWallet 2,110; Insurify 2,808; Insurance.com 2,872 | $/yr | 2026 | nerdwallet.com/article/insurance/average-homeowners-insurance-cost ; insurify.com/homeowners-insurance/knowledge/average-cost-of-homeowners-insurance/ ; insurance.com (avg rates by state) | S |
| 8 | Bankrate state extremes $300K | DE 966, AK 1,035, NH 1,039, WV 1,047 ... KS 4,444 | $/yr | 2026 | https://www.bankrate.com/insurance/homeowners-insurance/states | S |
| 8 | 50-state table | not extracted | - | - | https://www.bankrate.com/insurance/homeowners-insurance/states | NF |
| 9 | Census HVS rental vacancy (FRED RRVRUSQ156N) | 7.6 | % | 2026Q3 | https://fred.stlouisfed.org/series/RRVRUSQ156N | V-data |
| 9 | Homeowner vacancy (RHVRUSQ156N) | 1.2 | % | 2026Q3 | https://fred.stlouisfed.org/series/RHVRUSQ156N | V-data |
| 10 | PM fee single-family typical | 8 to 12 (10 most common); avg 8.49 (iPropertyManagement, 2022 data); leasing fee 50-100% of 1 mo rent | % of collected rent | 2026 pages | https://ipropertymanagement.com/research/property-management-fees ; https://www.biggerpockets.com/blog/what-a-property-manager-really-costs-and-how-to-self-manage-for-less | S (no NARPM survey found) |
| 10 | BiggerPockets: yr-1 all-in PM cost on $1,800/mo rental (722 offices, 31 states) | 16.2 | % of rent | Sep 2026 | same BiggerPockets URL | S |
| 10 | Maintenance rule of thumb | 1% of value/yr (range 1-4%; older homes toward 4%); alt $1/sqft/yr | - | - | https://www.bobvila.com/articles/how-much-to-budget-for-home-maintenance/ ; https://www.fool.com/the-ascent/mortgages/articles/homeowners-are-told-to-budget-maintenance-at-1-to-4-of-their-homes-value-heres-how-to-know-which-side-of-the-spectrum-to-go-with/ | S (rule of thumb, no primary study) |
| 13 | Fed G.19 commercial bank new-car 60-mo rate (FRED RIFLPBCIANM60NM) | 7.54 | % | 2026-08 (quarterly) | https://fred.stlouisfed.org/series/RIFLPBCIANM60NM | V-data |
| 13 | G.19 new-car 48-mo (TERMCBAUTO48NS) | 7.47 | % | 2026-08 | https://fred.stlouisfed.org/series/TERMCBAUTO48NS | V-data |
| 13 | Used-car rate (Experian Q2 2026 avg) / new (Experian) | 11.19 / 6.35 | % | 2026Q2 | Experian State of the Automotive Finance Market (via search) | S (G.19 has no used-car series) |
| 13 | New-car depreciation yr 1 | Carfax 12.5; KBB ~20 | % | 2026 | https://www.kbb.com/car-depreciation ; https://www.experian.com/blogs/ask-experian/how-much-do-cars-depreciate-per-year/ | S |
| 13 | New-car depreciation 5 yr | KBB ~60; Carfax ~60 (worth 40%); iSeeCars 41.8 loss | % | 2026 | same + iSeeCars 2026 study | S (sources conflict) |
| 14 | CBRE H1 2026 all-property avg cap rate | ~6.6 (read off a chart in a secondary write-up) | % | H1 2026 | https://www.credaily.com/briefs/cbre-h1-2026-cap-rate-survey-finds-sentiment-split/ ; https://www.cbre.com/insights/reports/us-cap-rate-survey-h1-2026 (gated) | S |
| 14 | Per-type (MF/ind/retail/office) averages | not available without registration | - | - | - | NF |
| 14 | Commercial mortgage rate / LTV / DSCR 1.25 | not gathered this round | - | - | - | NF |
| 15 | BizBuySell Q3 2026 median sale price | 350,000 (+17% y/y per release; conflicts with Q3'25 320,044 => ~9%) | $ | 2026Q3 | https://finviz.com/news/404656/bizbuysell-releases-q3-2026-insight-report ; https://smallbiztrends.com/small-business-sales-fall-7-as-median-sale-prices-jump-17/ | S |
| 15 | Cash-flow multiple Q2 2026 (Q3 +2.6% change only) / revenue multiple Q2 2026 | 2.7 / 0.7 | x | 2026Q2 | https://www.bizbuysell.com/insight-report/ | S |
| 16 | HUD FY2026 FMR Atlanta-Sandy Springs-Roswell HMFA 0/1/2/3/4 BR | 1,585 / 1,660 / 1,820 / 2,182 / 2,605 | $/mo | FY2026 revised final (40th pct) | https://hud-rents.pages.dev/state/georgia/ (third-party mirror; HUD PDF https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY2026_FMR_Schedule.pdf not readable from sandbox) | S |
| 16 | Indianapolis (Marion Co) row on third-party page, columns unlabeled | 693 / 845 / 1023 / 1370 / 1586 (presumed 0-4 BR) | $/mo | FY2026 | https://rentsolve-site.pages.dev/blog/fair-market-rent-by-city | S (unlabeled, low confidence) |
| 16 | Houston 2BR (third-party) | 1,196 (?) | $/mo | FY2026 | same rentsolve page | S (low confidence) |
| 16 | Cleveland, Memphis, Kansas City | not found | - | - | HUD blocked | NF |
| 16 | Note: HUD issued REVISED FY2026 FMRs (FR 2026-04-21) | - | - | - | https://www.govinfo.gov/content/pkg/FR-2026-04-21/html/2026-07741.htm | S |
| 17 | HOA fee national median (Census ACS 2024, first year collected) | 135 (with mortgage 120; without 184); 21.6M of 86.6M owner households pay | $/mo | 2024 ACS, pub. Sep 2025 | https://www.census.gov/library/stories/2025/09/condo-hoa-fees.html | S |
| 17 | HOA mean (AHS 2023, per secondary) | 243 | $/mo | 2023 | https://www.thisoldhouse.com/moving/hoa-statistics | S |

Raw FRED CSVs: /tmp/claude-0/s/028646912559/scratchpad/sup/{MORTGAGE30US,MORTGAGE15US,CPIAUCNS,CPIAUCSL,CUUR0000SEHA,CUSR0000SEHA,USSTHPI,HPIall,DPRIME,DFEDTARU,DFEDTARL,RRVRUSQ156N,RHVRUSQ156N,TERMCBAUTO48NS,RIFLPBCIANM60NM,SNDR}.csv
