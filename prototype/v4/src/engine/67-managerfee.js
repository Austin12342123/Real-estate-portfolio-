  /* MF1 manager fee: every manager is paid a PERCENT of that asset's revenue (rent for a property, revenue for a business).
     Nothing here changes a stored number: h.mgmtPct (property) and h.managerPct (business) stay null until the user types a percent or accepts an inline suggestion, so a plan without one keeps the Assumptions rate / the flat Finances manager pay exactly as before.
     The suggestion comes from data/manager-fees.json (state average, else national average, else the midpoint of a published range, else nothing). The data is a default; setManagerFeeData() swaps in a newer file (the GitHub Action output) without touching any portfolio. */
  let MF_DATA = MF_DATA_DEFAULT;
  const setManagerFeeData = (d) => {
    if (d && typeof d === 'object' && d.types) MF_DATA = d;
    return MF_DATA;
  };
  const mfPct = (x) => (x && typeof x.pct === 'number' && isFinite(x.pct) && x.pct >= 0 ? x.pct : null);
  const mfMid = (x) =>
    x && Array.isArray(x.range) && x.range.length === 2 && isFinite(+x.range[0]) && isFinite(+x.range[1])
      ? (+x.range[0] + +x.range[1]) / 2
      : null;
  /* { pct, kind: 'state'|'national'|'estimate'|'none', label, source, state } for an asset: what to pre-fill when the user skips the question. A business never gets one (the user types the percent). */
  const managerFeeSuggest = (h, data) => {
    const D = data || MF_DATA,
      type = (h && h.type) || 'house';
    if (type === 'business')
      return { pct: null, kind: 'none', label: 'Type the percent you pay (no published average)', source: '', state: null };
    const cat = type === 'commercial' ? 'commercial' : h && h.kind === 'multi' ? 'multi' : 'home',
      T = (D.types || {})[cat] || {},
      st = MF_STATE.stateFromAddress(h && h.addr),
      sx = st && T.byState ? T.byState[st] : null;
    if (mfPct(sx))
      return { pct: sx.pct, kind: 'state', label: MF_STATE.STATES[st] + ' average', source: sx.source || '', state: st };
    if (mfPct(T.national))
      return { pct: T.national.pct, kind: 'national', label: 'national average', source: T.national.source || '', state: st };
    const m = mfMid(T.national);
    if (m != null)
      return {
        pct: m,
        kind: 'estimate',
        label:
          'estimate: midpoint of the published ' +
          T.national.range[0] +
          '-' +
          T.national.range[1] +
          '% range' +
          (cat === 'multi' ? ' (the source covers 2-4 units)' : ''),
        source: T.national.source || '',
        state: st,
      };
    return { pct: null, kind: 'none', label: 'no published average', source: '', state: st };
  };
  /* the manager percent this asset uses and where it came from: 'typed'/'area' (chosen) or 'default' (Assumptions rate / flat pay, nothing chosen yet) */
  const managerFeeOf = (S, h) =>
    (h.type || 'house') === 'business'
      ? h.managerPct != null
        ? { pct: +h.managerPct, src: h.mgmtSrc || 'typed' }
        : { pct: null, src: 'default' }
      : h.mgmtPct != null
        ? { pct: +h.mgmtPct, src: h.mgmtSrc || 'typed' }
        : { pct: mgmtOf(S, h), src: 'default' };
  /* the inline prompt cards: assets with no chosen percent that were not dismissed */
  const managerFeePrompts = (S) => {
    const out = [];
    (S.houses || []).forEach((h) => {
      if (h.mgmtDismissed) return;
      const biz = (h.type || 'house') === 'business';
      if ((biz ? h.managerPct : h.mgmtPct) != null) return;
      out.push({ id: h.id, addr: h.addr, biz, suggest: managerFeeSuggest(h) });
    });
    return out;
  };
  /* monthly manager pay for the businesses you do not run: the first p.operating live businesses (buy order) are run by you; every other one costs its own percent of revenue when set, else the flat p.gmMonthly. Same inflation factor as before. */
  const bizManagerPay = (pp, liveBiz, infl) =>
    liveBiz
      .slice(Math.max(0, pp.operating || 0))
      .reduce((a, h) => a + (h.managerPct != null ? (+h.managerPct / 100) * revOf(h) : pp.gmMonthly || 0) * infl, 0);
