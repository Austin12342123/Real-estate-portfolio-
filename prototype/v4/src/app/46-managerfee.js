  /* MF1 manager fee: inline cards (never a modal). A card shows while an asset has no chosen manager percent and was not dismissed. Nothing changes until the user taps Use. */
  const mfCard = (h) => {
    const id = h.id,
      biz = (h.type || 'house') === 'business',
      chosen = biz ? h.managerPct : h.mgmtPct;
    if (chosen != null && !biz && h.mgmtSrc === 'blank') {
      const sg0 = E.managerFeeSuggest(h);
      return `<div class="note" data-testid="mf-blank"><p>Manager fee is 0% because you left it blank. Please fill in what you pay your manager (percent of rent)${sg0.pct != null ? `, or use the area average of <b>${r(sg0.pct, 2)}%</b> (${esc(sg0.label)})` : ''}.</p>${sg0.pct != null ? `<button type="button" class="btn" data-mf-accept="${id}" data-testid="mf-accept">Use ${r(sg0.pct, 2)}%</button>` : ''}</div>`;
    }
    if (chosen != null) {
      return `<p class="note" data-testid="mf-src" data-src="${h.mgmtSrc || 'typed'}">Manager pay: ${r(chosen, 2)}% of ${biz ? 'revenue' : 'rent'} (${h.mgmtSrc === 'area' ? 'area average, accepted by you' : h.mgmtSrc === 'size' ? 'the usual share for this size of business, from the example' : 'set by you'}). <button type="button" class="btn plain" data-mf-reset="${id}" data-testid="mf-reset">Reset to auto</button></p>`;
    }
    if (h.mgmtDismissed) return '';
    if (biz && (S.p || {}).gmMonthly > 0 && E.revOf(h) > 0) {
      const eq = Math.round(((S.p || {}).gmMonthly / E.revOf(h)) * 10000) / 100;
      return `<div class="note" data-testid="mf-card" data-mfkind="legacy"><p>${$f((S.p || {}).gmMonthly)} a month is about <b>${r(eq, 2)}%</b> of this business's revenue. Your money stays exactly as it is until you use it.</p><button type="button" class="btn plain" data-mf-usebiz="${id}" data-pct="${eq}" data-testid="mf-use-legacy">Use ${r(eq, 2)}%</button> <button type="button" class="btn plain" data-mf-dismiss="${id}" data-testid="mf-dismiss">Keep as is</button></div>`;
    }
    const sg = E.managerFeeSuggest(h);
    const ask = biz
      ? 'Type what you pay your manager as a percent of this business\'s revenue. There is no published average.'
      : sg.pct == null
        ? 'No published manager fee for this kind of asset yet. Type the percent you pay.'
        : `Suggested manager fee: <b>${r(sg.pct, 2)}%</b> of rent (${esc(sg.label)}). Until you accept it the plan uses the Settings rate (${r(S.g.mgmt, 1)}%).`;
    return `<div class="note" data-testid="mf-card" data-mfkind="${sg.kind}"><p>${ask}</p>${!biz && sg.pct != null ? `<button type="button" class="btn" data-mf-accept="${id}" data-testid="mf-accept">Use ${r(sg.pct, 2)}%</button> ` : ''}<button type="button" class="btn plain" data-mf-dismiss="${id}" data-testid="mf-dismiss">Not now</button></div>`;
  };
  /* MF2: how the manager fee of a business is sized, shown on its page: the size rule in plain words and the percent it gives for this revenue */
  const mfSizeNote = (h) => {
    const rev = E.revOf(h);
    if (!(rev > 0)) return '';
    const pct = E.managerFeeSizePct(rev),
      yr = Math.round((rev * 12) / 1000) * 1000,
      cur = h.managerPct != null ? +h.managerPct : null,
      on = (S.p || {}).gmAuto === true;
    return `<div class="note" data-testid="mf-size" data-pct="${pct}"><p>Manager fee ${r(pct, 1)}% of revenue: businesses with ${$f(yr)} a year in revenue usually pay about this.${infoBtn('mgrsize')} ${cur != null && Math.abs(cur - pct) < 0.005 ? 'This is the percent you use.' : cur != null ? `You use ${r(cur, 2)}%.` : on ? 'The plan uses it, because Finances has size-based manager pay on.' : `The plan uses the flat Finances pay until you use this.`}</p>${cur != null && Math.abs(cur - pct) < 0.005 ? '' : `<button type="button" class="btn plain" data-mf-usebiz="${h.id}" data-pct="${pct}" data-testid="mf-use-size">Use ${r(pct, 1)}%</button>`}</div>`;
  };
  /* the dismissed cards come back only at named moments: once per device after this update, and whenever an asset is added */
  const mfRearm = () => S.houses.forEach((h) => (h.mgmtDismissed = false));
  try {
    if (localStorage.getItem('mf1.prompted') !== '1') {
      mfRearm();
      localStorage.setItem('mf1.prompted', '1');
    }
  } catch (e) {}
  /* Finances: one inline card counting assets still without a chosen percent, with the legacy flat pay called out */
  const mfFinCard = () => {
    const ps = E.managerFeePrompts(S);
    if (!ps.length) return '';
    const nSug = ps.filter((x) => x.suggest.pct != null).length,
      nBiz = ps.filter((x) => x.biz).length;
    return `<div class="note" data-testid="mf-fin-card"><p>${ps.length} asset${ps.length === 1 ? '' : 's'} still use the old manager setting${nBiz ? ' (' + nBiz + ' business' + (nBiz === 1 ? '' : 'es') + ' on the flat pay above)' : ''}. Manager pay is a percent of each asset's revenue: open an asset to set it.${nSug ? ` <button type="button" class="btn" data-mf-acceptall="1" data-testid="mf-accept-all">Use area averages for ${nSug} propert${nSug === 1 ? 'y' : 'ies'}</button>` : ''}</p></div>`;
  };
