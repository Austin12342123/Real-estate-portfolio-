/* Accuracy audit ORACLE: independent re-implementations from textbook / IRS / lender definitions. Imports NOTHING from engine.js.
   Money in dollars, rates in percent, time in months. Each function names its source. */
'use strict';
/* level payment found by iterating the balance month by month (bisection), not by the closed form */
function payIter(L, rPct, n) {
  if (!(L > 0)) return 0; const i = rPct / 1200; if (!i) return L / n;
  let lo = 0, hi = L; for (let k = 0; k < 120; k++) { const m = (lo + hi) / 2; let b = L; for (let j = 0; j < n; j++) b = b * (1 + i) - m; if (b > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/* balance after k months by recurrence; IO = payment equals interest */
function balIter(L, rPct, pay, k) { const i = rPct / 1200; let b = L; for (let j = 0; j < k; j++) { b = b * (1 + i) - pay; if (b < 0.005) return 0; } return b; }
/* loan as lenders size it: (price + financed rehab) x (1 - down%) ; FHA/VA upfront fee financed on top (HUD 4000.1; VA funding fee) */
function loanAmt(o) { const base = o.price + (o.finCapex ? Math.max(0, o.capex || 0) : 0); return Math.max(0, base * (1 - o.dp / 100)) * (1 + (o.mipUp || 0) / 100); }
/* FHA annual MIP: % of the base loan (no upfront) / 12 (24 CFR 203.284; ML 2023-05) */
/* PMI (CFPB / Homeowners Protection Act): conventional loan over 80% of the value pays pmi %/yr of the ORIGINAL loan until the balance B reaches 78% of the original value */
function pmiAt(o, B) { const V = o.price + (o.finCapex ? Math.max(0, o.capex || 0) : 0), L = loanAmt(o); return (o.pmi || 0) > 0 && !((o.mipAnn || 0) > 0) && L > 0.8 * V + 0.5 && B > 0.78 * V ? L * o.pmi / 100 / 12 : 0; }
function mipFirst(o, B) { return ((o.mipAnn || 0) > 0 ? (loanAmt(o) / (1 + (o.mipUp || 0) / 100)) * o.mipAnn / 100 / 12 : 0) + pmiAt(o, B == null ? loanAmt(o) : B); }
/* rental operating statement (IREM / appraisal-standard order): gross potential rent + reimbursements, less vacancy = EGI; less tax, insurance, HOA/CAM,
   repairs (% of price per year), management (% of EGI), multi-family reserves and other costs = NOI. Business: owner profit is the NOI. */
function noi(o, g) {
  if (o.type === 'business') return o.rent;
  const units = o.kind === 'multi' ? Math.max(2, Math.round(o.units || 2)) : 1;
  const live = o.liveUnits > 0 ? Math.min(units, o.liveUnits) : 0;
  const rent = o.rent - (o.rent * live) / units;
  const reimb = (o.nnn || 0) / 100 * (o.tax + o.ins + o.hoa);
  const egi = (rent + reimb) * (1 - g.vac / 100);
  const mg = o.mgmtPct != null ? o.mgmtPct : g.mgmt, mt = o.kind === 'multi' && o.maintPct != null ? o.maintPct : g.maint;
  const res = o.kind === 'multi' ? units * (o.mfRes || 0) / 12 + (o.mfOther || 0) : 0;
  return egi - o.tax - o.ins - o.hoa - o.price * mt / 100 / 12 - egi * mg / 100 - res;
}
/* lender DSCR for a 1-4 unit rental (DSCR-loan convention): gross rent / PITIA ; commercial/business: NOI / debt service */
function dscr(o, g, P, mip) {
  const pay = P + mip; if (pay <= 0.5) return null;
  if (o.type === 'house') { const reimb = (o.nnn || 0) / 100 * (o.tax + o.ins + o.hoa); const units = o.kind === 'multi' ? Math.max(2, Math.round(o.units || 2)) : 1; const live = o.liveUnits > 0 ? Math.min(units, o.liveUnits) : 0; return (o.rent - o.rent * live / units + reimb) / (pay + o.tax + o.ins + o.hoa); }
  return noi(o, g) / pay;
}
/* straight-line depreciation, mid-month convention (IRS Pub 946 / Pub 527): residential 27.5 y, nonresidential 39 y, land excluded;
   business purchase: goodwill (sec. 197) 15 y, equipment 7 y; walked month by month */
function depIter(o, landPct, bizIntPct, closePct, months) {
  const close = o.price * closePct / 100; let tot = 0;
  if (o.type === 'business') {
    const all = o.price + close, gw = all * bizIntPct / 100, eq = all - gw + (o.capex || 0);
    /* equipment: MACRS GDS 7-year, 200% DB, half-year convention (IRS Pub 946 (2025) Table A-1, read at irs.gov 2026-12-13): 14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46 %;
       each ownership year is treated as a tax year, its percent spread evenly over its 12 months (Austin's decision 2026-12-13) */
    const A1 = [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46];
    let a = 0, b = 0; for (let m = 1; m <= months; m++) { a = Math.min(gw, a + gw / 180); const y = Math.ceil(m / 12); b = Math.min(eq, b + (y <= 8 ? eq * A1[y - 1] / 100 / 12 : 0)); }
    return a + b;
  }
  const basis = (o.price + close + (o.capex || 0)) * (1 - landPct / 100), life = o.type === 'house' ? 27.5 : 39;
  for (let m = 1; m <= months; m++) tot = Math.min(basis, tot + basis / (life * 12) * (m === 1 ? 0.5 : 1));
  return tot;
}
/* 2026 federal tax, single (IRS Rev. Proc. 2025-32 / IR-2025-103): walked dollar slices */
const Y26 = { std: 16100, br: [[12400, 10], [50400, 12], [105700, 22], [201775, 24], [256225, 32], [640600, 35], [1e15, 37]], ssBase: 184500 };
function rateAt(x) { for (const [hi, r] of Y26.br) if (x < hi) return r; return 37; }
function fedOnTaxable(taxable) { let t = 0, x = 0; const st = 1; while (x < taxable) { const w = Math.min(st, taxable - x); t += w * rateAt(x + w / 2) / 100; x += w; } return t; } /* $1 slices: a slice never straddles a bracket edge by more than $1 */
function fedPlusFicaPct(gross) { if (!(gross > 0)) return 0; const fed = fedOnTaxable(Math.max(0, gross - Y26.std)); const fica = Math.min(gross, Y26.ssBase) * 0.062 + gross * 0.0145 + Math.max(0, gross - 200000) * 0.009; /* + 0.9% Additional Medicare Tax on wages over $200,000 (single; IRS Topic 560, read at irs.gov) */ return (fed + fica) / gross * 100; }
/* extra federal tax that R of yearly profit adds on top of wages W (+3.8% NIIT on the rental part above $200k MAGI, IRC 1411) + flat state % */
function portTaxMonthly(Wyear, reM, bizM, statePct) {
  const R = reM + bizM; if (!(R > 0)) return 0;
  const base = Math.max(0, Wyear - Y26.std), top = Math.max(0, Wyear + R * 12 - Y26.std);
  const fed = fedOnTaxable(top) - fedOnTaxable(base); const niit = 0.038 * Math.min(Math.max(0, reM * 12), Math.max(0, Wyear + R * 12 - 200000));
  return (fed + niit) / 12 + R * (statePct || 0) / 100;
}
/* tax on a sale (IRC 1(h), 1250, 1245, 1411; 2026 single): ordinary slice, then unrecaptured 1250 (rate capped at 25%), then long-term gain at 0/15/20 with 2026 breakpoints 49,450 / 545,500, all stacked on wages + yearly portfolio profit */
function slice(lo, hi, cap) { let t = 0; for (let x = Math.floor(lo); x < hi; x++) { const w = Math.min(1, hi - x) - Math.max(0, lo - x); if (w > 0) t += w * Math.min(rateAt(x + 0.5), cap || 100) / 100; } return t; }
function ltcgSlice(lo, hi) { let t = 0; for (let x = Math.floor(lo); x < hi; x++) { const w = Math.min(1, hi - x) - Math.max(0, lo - x); if (w > 0) { const m = x + 0.5; t += w * (m < 49450 ? 0 : m < 545500 ? 0.15 : 0.2); } } return t; }
function saleTax(o) { /* o = { W, R, gain, dep, biz, short, reYear, statePct } */
  if (!(o.gain > 0)) return 0;
  const base = Math.max(0, o.W + o.R - Y26.std), rec = Math.min(o.gain, o.dep);
  let ord = 0, u = 0, lt = 0; if (o.short) ord = o.gain; else if (o.biz) { ord = rec; lt = o.gain - rec; } else { u = rec; lt = o.gain - rec; }
  let t = slice(base, base + ord) + slice(base + ord, base + ord + u, 25) + ltcgSlice(base + ord + u, base + ord + u + lt);
  if (!o.biz) t += 0.038 * Math.min(o.gain + Math.max(0, o.reYear), Math.max(0, o.W + o.R + o.gain - 200000));
  return t + o.gain * (o.statePct || 0) / 100;
}
const grow = (v, gPct, months) => v * Math.pow(1 + gPct / 100, months / 12);
const realOf = (v, inflPct, months) => v / Math.pow(1 + inflPct / 100, months / 12);
module.exports = { saleTax, payIter, balIter, loanAmt, mipFirst, pmiAt, noi, dscr, depIter, fedPlusFicaPct, fedOnTaxable, portTaxMonthly, grow, realOf, Y26 };
