/* TL1: the Timeline page's pure model (no DOM, no money math of its own). Every figure comes from the plan the engine built (E.plan / E.planIn):
   purchase month, loan end month, trust 'ready' month, series.nw, series.cf, assetsAt(t).cf. This file only turns months-from-today into calendar years and lanes.
   model(S, pl, today) -> { Y0, show, years:[{year,cfM,nw,cash}], assets:{id:{...}}, order:[ids by buy time], units:[{year,ids}], compact }
   Purchase date rule: a MONTH, then part = 'early' (1st to 10th), 'mid' (11th to 20th) or 'late' (21st to the end of the month) inside it. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepTimeline = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PARTS = ['early', 'mid', 'late'];
  const PART_DAYS = { early: [1, 10], mid: [11, 20], late: [21, 31] };
  const partOf = (day) => (day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late');
  const partName = (p) => ({ early: 'early', mid: 'mid', late: 'late' })[p] || 'early';
  const partRange = (p, y, m) => {
    const last = new Date(y, m + 1, 0).getDate(),
      r = PART_DAYS[p] || PART_DAYS.early;
    return [r[0], Math.min(r[1], last)];
  };
  /* calendar helpers against a fixed 'today' (month 0 = the month of today) */
  const clock = (today) => {
    const ty = today.getFullYear(),
      tm = today.getMonth();
    return {
      ty,
      tm,
      yearOf: (m) => ty + Math.floor((tm + Math.max(0, m)) / 12),
      monthOf: (m) => (tm + Math.max(0, m)) % 12,
      endOf: (y) => (y - ty) * 12 + 11 - tm /* month index of December of year y */,
      indexOf: (y, mo) => (y - ty) * 12 + mo - tm /* months from today of month mo (0-11) of year y */,
    };
  };
  function model(S, pl, today) {
    const c = clock(today),
      hs = S.houses || [],
      last = Math.max(0, Math.min(pl.T, pl.planM)),
      Y0 = c.ty,
      show = Math.max(Y0, c.yearOf(last));
    const years = [];
    for (let y = Y0; y <= show; y++) {
      const t = Math.min(pl.T, Math.max(0, c.endOf(y))),
        a = pl.at(t);
      years.push({ year: y, t, cfM: a.cf, nw: a.nw, cash: a.cash });
    }
    const assets = {},
      bought = [];
    hs.forEach((h) => {
      const owned = h.status === 'owned',
        p = owned ? 0 : pl.purchase[h.id],
        ok = isFinite(p),
        le = pl.loanEnd[h.id],
        tr = pl.trust && pl.trust[h.id],
        r = {
          id: h.id,
          name: h.addr || 'Untitled asset',
          owned,
          buyMonth: ok ? p : null,
          buyYear: ok ? (owned ? Y0 : c.yearOf(p)) : null,
          buyMo: ok && !owned ? c.monthOf(p) : null,
          part: h.buyPart && PARTS.indexOf(h.buyPart) >= 0 ? h.buyPart : 'early',
          loanEndMonth: ok && isFinite(le) && le > 0 ? le : null,
          payoffYear: ok && isFinite(le) && le > 0 ? c.yearOf(le) : null,
          noLoan: ok && le === 0,
          offPlan: ok && !isFinite(le),
          readyMonth: tr && isFinite(tr.ready) ? tr.ready : null,
          held: !!(tr && tr.held),
          funded: ok,
          cfM: {},
        };
      assets[h.id] = r;
      if (ok) bought.push(r);
    });
    years.forEach((yr) => {
      pl.assetsAt(yr.t).forEach((a) => {
        if (assets[a.id]) assets[a.id].cfM[yr.year] = a.cf;
      });
    });
    bought.sort((a, b) => a.buyMonth - b.buyMonth);
    bought.forEach((r, i) => {
      let nx = null;
      for (let j = i + 1; j < bought.length; j++)
        if (bought[j].buyMonth > r.buyMonth) {
          nx = bought[j];
          break;
        }
      r.nextId = nx ? nx.id : null;
      r.nextYear = nx ? Math.max(r.buyYear, nx.readyMonth !== null ? c.yearOf(nx.readyMonth) : nx.buyYear) : null;
    });
    const order = bought.map((r) => r.id),
      list = bought.slice(),
      compact = list.length > 8,
      units = [];
    list.forEach((r) => {
      const u = units[units.length - 1];
      if (compact && u && u.year === r.buyYear) u.ids.push(r.id);
      else units.push({ year: r.buyYear, ids: [r.id] });
    });
    return { Y0, show, years, assets, order, units, compact, unfunded: hs.filter((h) => !assets[h.id].funded).map((h) => h.id) };
  }
  return { model, clock, partOf, partRange, partName, PARTS };
});
