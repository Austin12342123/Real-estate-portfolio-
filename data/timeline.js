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
  /* TL1b: why a planned asset has no purchase month (display only, from the engine's own numbers: pl.trust[id].need / .best, pl.T). Nothing here changes the plan.
     kind 'first'  = nothing is owned or bought before it: the first purchase is paid from savings above the cash cushion (+ job money saved), have = the most that ever reached, need = the cash it takes;
          'trust'  = something is bought before it, but the trust (cash flow + borrowing room of what it holds) never reaches the need within `years` years.
     month = the engine's earliest month with enough cash (best.month) when it has enough but the buy still cannot be placed, else null. */
  function whyNot(S, pl, id) {
    const hs = S.houses || [],
      planned = hs.filter((h) => h.status !== 'owned'),
      idx = planned.findIndex((h) => h.id === id),
      h = planned[idx],
      tr = (pl.trust && pl.trust[id]) || {},
      best = tr.best || null,
      need = +tr.need || 0,
      have = best ? +best.avail || 0 : 0,
      years = Math.max(1, Math.round((pl.T || 0) / 12)),
      anyOwned = hs.some((q) => q.status === 'owned'),
      fundedBefore = planned.slice(0, Math.max(0, idx)).some((q) => isFinite(pl.purchase[q.id]));
    if (!h) return null;
    /* every unfunded asset is judged on its own cash (the engine tries each blocked asset independently), never "waiting on" the one above */
    const kind = !anyOwned && !fundedBefore ? 'first' : 'trust';
    return {
      kind,
      need,
      have,
      short: Math.max(0, need - have),
      month: best && have >= need - 1e-6 ? best.month : null,
      price: +h.price || 0,
      years,
    };
  }
  function model(S, pl, today, blocked, ex) {
    const c = clock(today),
      hs = S.houses || [],
      wide = ex || pl /* D4-13: ex = the same plan computed ten years longer (E.planWide); years, lines and cash flows run to its end, every other figure still comes from pl */,
      last = Math.max(0, Math.min(wide.T, wide.planM)),
      Y0 = c.ty,
      show = Math.max(Y0, c.yearOf(last));
    const years = [];
    for (let y = Y0; y <= show; y++) {
      const t = Math.min(wide.T, Math.max(0, c.endOf(y))),
        a = wide.at(t);
      years.push({ year: y, t, cfM: a.cf - (a.vcost || 0), nw: a.nw, cash: a.cash });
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
          termM: +h.term > 0 ? +h.term : null,
          /* the month the loan is due: the purchase month plus its term (payments run months p+1 .. p+term, so the last one is in month p+term, NOT p+term-1). An owned asset has no purchase month here, so its loan end month is used. */
          matMonth: ok && le !== 0 && isFinite(le) ? (owned ? le : +h.term > 0 ? p + Math.round(+h.term) : le) : null,
          offPlan: ok && !isFinite(le),
          readyMonth: tr && isFinite(tr.ready) ? tr.ready : null,
          held: !!(tr && tr.held),
          funded: ok,
          why: !owned && !ok ? whyNot(S, pl, h.id) : null, /* TL1b: every planned asset stays on the page; an unfunded one carries its reason */
          price: +h.price || 0,
          blocked: !!(blocked && blocked[h.id] && !owned), /* A5: the Plan marks this planned asset Not possible / lender rule not met: it stays on the Timeline, flagged */
          cfM: {},
        };
      assets[h.id] = r;
      if (ok) bought.push(r);
    });
    years.forEach((yr) => {
      wide.assetsAt(yr.t).forEach((a) => {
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
    const unfunded = hs.filter((h) => !assets[h.id].funded).map((h) => h.id),
      nPlanned = hs.filter((h) => h.status !== 'owned').length;
    /* none: planned assets exist and not one is affordable; firstBlocker = the first unfunded asset in list order */
    return { Y0, show, years, assets, order, units, compact, unfunded, none: nPlanned > 0 && unfunded.length === nPlanned, firstBlocker: unfunded[0] || null };
  }
  /* debt rows at the end of year y: loan left, rate, payment, due month; only assets bought by then */
  function debtRows(S, pl, M, y, today) {
    const c = clock(today),
      t = Math.max(0, c.endOf(y)); /* balAt clamps to the engine's own horizon */
    return (S.houses || [])
      .map((h) => {
        const r = M.assets[h.id];
        if (!r || !r.funded || r.buyYear > y || r.noLoan) return null;
        const left = pl.balAt(h.id, t),
          mm = r.matMonth;
        return { id: h.id, name: r.name, left, rate: +h.rate, pay: pl.V[h.id].P, matYear: mm === null ? null : c.yearOf(mm), matMo: mm === null ? null : c.monthOf(mm), paid: left <= 0.005 };
      })
      .filter(Boolean);
  }
  return { model, whyNot, debtRows, clock, partOf, partRange, partName, PARTS };
});
