  /* ---------- NW1: NET WORTH AT A CHOSEN YEAR ----------
     Pure (no DOM, no storage). Every figure comes from the plan's own monthly series (pl.at(m), pl.assetsAt(m), pl.jobs.surplus); nothing is recomputed here.
     pl is the plan in the money view being shown (today's dollars or future dollars), so a figure here is in the same dollars as the rest of the page.
     base = { year, month } of month 0 (today); a calendar year Y means the LAST month of Y (December), the first year (today's) means month 0, and no year goes past the plan end. */
  const nwYearOf = (base, m) => base.year + Math.floor((base.month + Math.max(0, Math.round(m))) / 12);
  const nwYearList = (pl, base) => {
    const out = [];
    for (let y = base.year; y <= nwYearOf(base, pl.planM); y++) out.push(y);
    return out;
  };
  const nwYearMonth = (pl, base, year) => {
    const y = Math.round(+year);
    if (!(y > base.year)) return 0;
    return Math.min(pl.planM, (y - base.year) * 12 + (11 - base.month));
  };
  /* the month the last planned asset is bought (null when nothing planned can be funded) */
  const nwLastBuyMonth = (S, pl) => {
    const ms = (S.houses || [])
      .filter((h) => h.status !== 'owned')
      .map((h) => pl.purchase[h.id])
      .filter(isFinite);
    return ms.length ? Math.max(...ms) : null;
  };
  /* the year the card opens on: rule 'now' (this year) | 'last' (the year the last asset is bought) | 'after' (n years after that); with no purchase the base is this year; kept inside the plan */
  const nwDefaultYear = (S, pl, base, rule, n) => {
    const lm = nwLastBuyMonth(S, pl),
      by = lm == null ? base.year : nwYearOf(base, lm),
      want = rule === 'last' ? by : rule === 'after' ? by + Math.max(0, Math.round(+n) || 0) : base.year,
      list = nwYearList(pl, base);
    return Math.max(list[0], Math.min(list[list.length - 1], want));
  };
  /* the Planned-page figures at the end of month m: bought assets are left out (they belong to the Real page), exactly as the plan-end figures are */
  const nwAtMonth = (S, pl, m) => {
    m = Math.max(0, Math.min(pl.T, Math.round(m)));
    const t = pl.at(m),
      list = pl.assetsAt(m),
      isOwn = (x) => (S.houses || []).some((q) => q.id === x.id && q.status === 'owned'),
      own = list.filter((x) => x.type !== 'cash' && isOwn(x)),
      sum = (k) => own.reduce((a, x) => a + (x[k] || 0), 0),
      sur = (pl.jobs && pl.jobs.surplus) || [];
    let job = 0;
    for (let i = 1; i <= m; i++) job += sur[i] || 0;
    return {
      month: m,
      nw: t.nw - sum('equity'),
      cf: t.cf - sum('cf') + (S.p ? (((m <= 0 && pl.raw ? pl.raw : pl).jobs || {}).net || [])[m] || 0 : -(t.vcost || 0)) /* BUY2: + job pay left after living costs (vehicles are inside it) */,
      sav: t.sav,
      cash: t.cash,
      startSav: S.p ? +S.p.cash || 0 : 0,
      jobSaved: job,
      assets: list.filter((x) => x.type !== 'cash' && !isOwn(x)),
    };
  };
