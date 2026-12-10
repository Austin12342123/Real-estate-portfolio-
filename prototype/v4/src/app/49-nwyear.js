  /* ---------- NW1: the year the Home net worth card shows. Pick any year in the plan; the default rule is saved on this device (never in the portfolio). ---------- */
  const NWK = 'rep-nw-year';
  const NWRULES = [
    ['now', 'This year (today)'],
    ['last', 'The year the last asset is bought'],
    ['after', 'Years after the last asset is bought'],
  ];
  let NWR = { rule: 'last', n: 5 },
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
  /* NW2: the year control is the card's own year label ("2031*"): a quiet menu (a transparent select over the label, 44px hit area, no visual weight). Which year the card opens on is a Settings row. */
  const nwSrc = (st) =>
    NWPICK != null && st.year !== st.dflt ? 'the year you picked on the card' : NWR.rule === 'now' ? 'this year' : NWR.rule === 'last' ? 'the year the last asset is bought' : NWR.n + (NWR.n === 1 ? ' year' : ' years') + ' after the last asset is bought';
  const nwPickHtml = (st, text) =>
    `<label class="nwyl">${text}<span class="nwcv" aria-hidden="true">▾</span><select class="nwysel" data-nwyear aria-label="Year the net worth is shown for" data-testid="nwyear-sel" data-year="${st.year}" data-min="${st.list[0]}" data-max="${st.list[st.list.length - 1]}">${st.list.map((y) => `<option value="${y}"${y === st.year ? ' selected' : ''}>${y}${y === st.dflt ? ' (opens here)' : ''}</option>`).join('')}</select></label>`;
  /* the (i) beside the label: its text always names the chosen year and where it comes from */
  const nwInfo = (st) => {
    const base = window.Info.INFO.units || { b: '' };
    window.Info.INFO.nwyr = {
      t: 'Net worth year',
      b: 'The net worth and cash flow on this card are for the end of ' + st.year + ' (' + nwSrc(st) + '). Change it with the year at the top of the card; change which year it opens on in Settings. ' + base.b,
    };
    return infoBtn('nwyr');
  };
  const nwSettingsHtml = () =>
    `<div class="sec">Net worth year on Home</div><section class="card" data-testid="nw-card"><div class="f stack"><span class="lb">Home opens on</span><select class="loansel" data-nwrule aria-label="Year the Home net worth opens on" data-testid="nwrule-sel">${NWRULES.map((x) => `<option value="${x[0]}"${NWR.rule === x[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</select></div>${NWR.rule === 'after' ? `<div class="f stack"><span class="lb">Years after the last purchase</span><input class="loansel" type="number" inputmode="numeric" min="0" max="99" step="1" value="${NWR.n}" data-nwn aria-label="Years after the last purchase" data-testid="nwn-input"></div>` : ''}<p class="note">Saved on this device. It follows the plan when assets or dates change. You can still pick any year on the Home card.</p></section>`;
