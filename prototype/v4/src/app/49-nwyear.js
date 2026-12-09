  /* ---------- NW1: the year the Home net worth card shows. Pick any year in the plan; the default rule is saved on this device (never in the portfolio). ---------- */
  const NWK = 'rep-nw-year';
  const NWRULES = [
    ['now', 'This year (today)'],
    ['last', 'The year the last asset is bought'],
    ['after', 'Years after the last asset is bought'],
  ];
  let NWR = { rule: 'now', n: 5 },
    NWPICK = null; /* NWPICK: a year picked on the card this visit (null = the default rule) */
  try {
    const q = JSON.parse(localStorage.getItem(NWK) || 'null');
    if (q && NWRULES.some((x) => x[0] === q.rule)) NWR = { rule: q.rule, n: Math.max(0, Math.min(99, Math.round(+q.n))) || (q.n === 0 ? 0 : 5) };
  } catch (e) {}
  const nwSaveRule = () => {
    try {
      localStorage.setItem(NWK, JSON.stringify(NWR));
    } catch (e) {}
  };
  const nwBase = () => ({ year: TODAY0.getFullYear(), month: TODAY0.getMonth() });
  /* the year shown (year, its month, whether the person chose it or a non-default rule does) */
  const nwState = (s, pl) => {
    const base = nwBase(),
      list = E.nwYearList(pl, base),
      dflt = E.nwDefaultYear(s, pl, base, NWR.rule, NWR.n),
      year = NWPICK != null && list.indexOf(NWPICK) >= 0 ? NWPICK : dflt;
    return { base, list, dflt, year, m: E.nwYearMonth(pl, base, year), explicit: NWPICK != null || NWR.rule !== 'now' };
  };
  const nwPickerHtml = (st, open) =>
    `<div class="nwyr" data-testid="nwyear-row"><label class="nwy">Year <select class="loansel" data-nwyear aria-label="Net worth year" data-testid="nwyear-sel">${st.list.map((y) => `<option value="${y}"${y === st.year ? ' selected' : ''}>${y === st.base.year ? y + ' (today)' : y}</option>`).join('')}</select></label><button type="button" class="chip link chkbtn" data-coll="nwdef" aria-expanded="${open}" data-testid="nwdef-toggle">Opens on ${open ? '▾' : '▸'}</button></div>${open ? '<div class="fold" data-testid="nwdef-body">' : ''}<div class="f stack"><span class="lb">Open on</span><select class="loansel" data-nwrule aria-label="Year the card opens on" data-testid="nwrule-sel">${NWRULES.map((x) => `<option value="${x[0]}"${NWR.rule === x[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</select></div>${NWR.rule === 'after' ? `<div class="f stack"><span class="lb">Years after the last purchase</span><input class="loansel" type="number" inputmode="numeric" min="0" max="99" step="1" value="${NWR.n}" data-nwn aria-label="Years after the last purchase" data-testid="nwn-input"></div>` : ''}<p class="note">Saved on this device. It follows the plan when assets or dates change.</p></div>' : ''}`;
