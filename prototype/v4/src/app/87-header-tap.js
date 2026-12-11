  /* D4-18: a card's header row is one big tap target for its dropdown. The real toggle (chip, arrow button, Saved details) stays the accessible control; a tap on blank space or the title in the row presses it. Inputs, buttons, links, (i) and the toggles themselves keep their own behaviour. Header rows: Health / Can I buy this (.chkh), Best returns (.tlbrh), the name line of a Saved card. */
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest || t.closest('input,select,textarea,button,a,summary,label,[data-info],[data-coll],[data-snap],[data-tl-br]')) return;
    const row = t.closest('.chkh,.tlbrh,[data-testid=saved-name]');
    if (!row) return;
    const tg = row.matches('[data-testid=saved-name]') ? (row.closest('.scard') || document).querySelector('[data-snap]') : row.querySelector('[data-coll],[data-tl-br]');
    if (!tg) return;
    e.stopImmediatePropagation();
    tg.click();
  });
