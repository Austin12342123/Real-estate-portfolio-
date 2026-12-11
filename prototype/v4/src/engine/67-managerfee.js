  /* MF1 manager fee: every manager is paid a PERCENT of that asset's revenue (rent for a property, revenue for a business).
     Nothing here changes a stored number: h.mgmtPct (property) and h.managerPct (business) stay null until the user types a percent or accepts an inline suggestion, so a plan without one keeps the Settings rate / the flat Finances manager pay exactly as before.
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
  /* the manager percent this asset uses and where it came from: 'typed'/'area' (chosen) or 'default' (Settings rate / flat pay, nothing chosen yet) */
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
  /* MF2 size-aware default manager fee for a business. Real general-manager / management pay: the DOLLARS rise with the size of the business, the PERCENT of revenue usually falls (a tiny shop pays 10% for a part-time manager; a $10M company pays about 3.7% for a full-time GM).
     The rule is marginal (like tax brackets) so pay never drops when revenue grows: per YEAR of revenue 10% of the first $250k, 6% of $250k-$1M, 4.5% of $1M-$3M, 3% of $3M-$10M, 1% above $10M. Effective percent: $250k 10%, $1M 7.0%, $3M 5.3%, $10M 3.7%, $50M 1.5%.
     Evidence (indicative trade sources, not surveys): GM salary by revenue band under $5M $120-140k, $5-10M $140-170k, $10M+ $150-220k (LinkedIn post, linkedin.com/in/willsmithsf); owners/GMs take about 5% of revenue under $5M, about 3% at $10-15M, 2-3% above $15M (PCT Online "Pay Day", pctonline.com/article/pct1010-cover-payday); a management fee of 4-8% of revenue falling as the firm grows (Insurance Journal 2024-10, insurancejournal.com/magazines/mag-features/2024/10/07/795708.htm); a pizza operator pays GMs about 4% of store sales (searchfunder / pizzatoday). The size basis is revenue because a manager runs the revenue; price tracks revenue, so a bigger purchase price lands in a bigger band.
     Used for a business with no typed percent only when the Settings switch p.gmAuto is on (off by default, so no saved or sample plan changes; the 36-asset sample plan is calibrated on the flat pay). The asset page always shows what the rule says and offers it as that business's own percent (Use). Pure arithmetic, no randomness. */
  const MF_TIERS = [
    [250000, 0.1],
    [1000000, 0.06],
    [3000000, 0.045],
    [10000000, 0.03],
    [Infinity, 0.01],
  ];
  const managerFeeSizeFee = (revMonthly) => {
    const y = Math.max(0, +revMonthly || 0) * 12;
    let lo = 0,
      fee = 0;
    for (const [hi, r] of MF_TIERS) {
      if (y > lo) fee += (Math.min(y, hi) - lo) * r;
      lo = hi;
    }
    return fee / 12;
  };
  const managerFeeSizePct = (revMonthly) =>
    revMonthly > 0 ? Math.round((managerFeeSizeFee(revMonthly) / revMonthly) * 1000) / 10 : MF_TIERS[0][1] * 100;
  /* the manager percent a business pays: { pct, kind } where kind is 'typed' (h.managerPct), 'size' (the rule above) or 'flat' (pct null: the Settings flat pay) */
  const managerFeeBiz = (pp, h) => {
    if (h.managerPct != null) return { pct: +h.managerPct, kind: 'typed' };
    if (pp && pp.gmAuto === true && revOf(h) > 0)
      return { pct: managerFeeSizePct(revOf(h)), kind: 'size' };
    return { pct: null, kind: 'flat' };
  };
  /* monthly manager pay for the businesses you do not run: the first p.operating live businesses (buy order) are run by you; every other one costs its own percent of revenue (typed, else the size rule above), else the flat p.gmMonthly the user set. Same inflation factor as before. */
  const bizManagerPay = (pp, liveBiz, infl) =>
    liveBiz
      .slice(Math.max(0, pp.operating || 0))
      .reduce((a, h) => {
      const m = managerFeeBiz(pp, h);
      return a + (m.pct != null ? (m.pct / 100) * revOf(h) : pp.gmMonthly || 0) * infl;
    }, 0);
