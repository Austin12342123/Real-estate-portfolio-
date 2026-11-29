  /* MF1 manager fee: inline cards (never a modal). A card shows while an asset has no chosen manager percent and was not dismissed. Nothing changes until the user taps Use. */
  const mfCard = (h) => {
    const id = h.id,
      biz = (h.type || 'house') === 'business',
      chosen = biz ? h.managerPct : h.mgmtPct;
    if (chosen != null) {
      return `<p class="note" data-testid="mf-src" data-src="${h.mgmtSrc || 'typed'}">Manager pay: ${r(chosen, 2)}% of ${biz ? 'revenue' : 'rent'} (${h.mgmtSrc === 'area' ? 'area average, accepted by you' : 'set by you'}). <button type="button" class="btn plain" data-mf-reset="${id}" data-testid="mf-reset">Reset to auto</button></p>`;
    }
    if (h.mgmtDismissed) return '';
    const sg = E.managerFeeSuggest(h);
    const ask = biz
      ? 'Type what you pay your manager as a percent of this business\'s revenue. There is no published average.'
      : sg.pct == null
        ? 'No published manager fee for this kind of asset yet. Type the percent you pay.'
        : `Suggested manager fee: <b>${r(sg.pct, 2)}%</b> of rent (${esc(sg.label)}). Until you accept it the plan uses the Assumptions rate (${r(S.g.mgmt, 1)}%).`;
    return `<div class="note" data-testid="mf-card" data-kind="${sg.kind}"><p>${ask}</p>${!biz && sg.pct != null ? `<button type="button" class="btn" data-mf-accept="${id}" data-testid="mf-accept">Use ${r(sg.pct, 2)}%</button> ` : ''}<button type="button" class="btn plain" data-mf-dismiss="${id}" data-testid="mf-dismiss">Not now</button></div>`;
  };
  /* Finances: one inline card counting assets still without a chosen percent, with the legacy flat pay called out */
  const mfFinCard = () => {
    const ps = E.managerFeePrompts(S);
    if (!ps.length) return '';
    const nSug = ps.filter((x) => x.suggest.pct != null).length,
      nBiz = ps.filter((x) => x.biz).length;
    return `<div class="note" data-testid="mf-fin-card"><p>${ps.length} asset${ps.length === 1 ? '' : 's'} still use the old manager setting${nBiz ? ' (' + nBiz + ' business' + (nBiz === 1 ? '' : 'es') + ' on the flat pay above)' : ''}. Manager pay is a percent of each asset's revenue: open an asset to set it.${nSug ? ` <button type="button" class="btn" data-mf-acceptall="1" data-testid="mf-accept-all">Use area averages for ${nSug} propert${nSug === 1 ? 'y' : 'ies'}</button>` : ''}</p></div>`;
  };
