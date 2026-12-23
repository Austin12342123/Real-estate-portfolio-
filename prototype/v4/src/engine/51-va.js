  /* VA1 (Austin, Dec 17): 'Every timeline in the app should show when the home can be bought and when the renovations can happen.' The ONE wording for those lines, read by the
     Timeline, the Planned list, the asset page and the Best available cards: timeLines(S, pl, id, dtm) = { buy, reno, todo } ('' when it does not apply).
       buy  'Can be bought: Mar 2027' (a planned asset; 'Can be bought: not within the plan' when the plan never funds it)
       reno 'Renovations: Mar-Jul 2027' (first amount paid to the month the work is done; pl.va), 'Renovations: finish Mar 2027' (an owned asset: paid today, done Months to finish from today),
            'Renovations: not paid for within the plan' when the plan never pays it all
       todo '$4,000 of work still to fund, planned for Mar-Jun 2027' (what the buy month leaves unpaid and the months the plan pays it)
       warn 'Warning: $5,000 of the renovation money is borrowed on the credit line' (option A, Austin Dec 23: the line may pay for the work when cash and savings do not; pl.va[id].line > 0)
       box  'Reno Mar-Jul' (the short form for a Timeline box: months only, with 2-digit years when the work crosses a year end; '' when there is no schedule)
     dtm(m) = the calendar month of month m ('Mar 2027'); the app passes RepDate.dtm. Month numbers are months from today, as everywhere. */
  const vaRange = (a, b, dtm) => {
    const A = dtm(a),
      B = dtm(b);
    if (a === b || A === B) return A;
    const ya = A.slice(-4),
      yb = B.slice(-4);
    return ya === yb ? A.slice(0, -5) + '-' + B : A + '-' + B;
  };
  const vaBox = (a, b, dtm) => {
    const A = dtm(a),
      B = dtm(b);
    if (!/^[A-Z][a-z]{2} \d{4}$/.test(A) || !/^[A-Z][a-z]{2} \d{4}$/.test(B)) return '';
    return 'Reno ' + (A === B ? A.slice(0, 3) : A.slice(-4) === B.slice(-4) ? A.slice(0, 3) + '-' + B.slice(0, 3) : A.slice(0, 3) + ' ' + A.slice(-2) + '-' + B.slice(0, 3) + ' ' + B.slice(-2));
  };
  const vaUsd = (n) => '$' + Math.round(n).toLocaleString('en-US');
  function timeLines(S, pl, id, dtm) {
    dtm = dtm || (root.RepDate && root.RepDate.dtm) || ((m) => 'month ' + m);
    const h = (S.houses || []).find((x) => x.id === id),
      out = { buy: '', reno: '', todo: '', warn: '', box: '' };
    if (!h || !pl) return out;
    const cap = (+h.capex || 0) > 0,
      cm = Math.max(0, Math.round(+h.capexMonths || 0));
    if (h.status === 'owned') {
      if (cap && cm > 0) out.reno = 'Renovations: finish ' + dtm(cm);
      return out;
    }
    const m = pl.purchase ? pl.purchase[id] : Infinity;
    if (!isFinite(m)) {
      out.buy = 'Can be bought: not within the plan';
      return out;
    }
    out.buy = 'Can be bought: ' + dtm(m);
    if (!cap) return out;
    const va = pl.va && pl.va[id];
    if (!va) {
      out.reno = 'Renovations: ' + vaRange(m, m + cm, dtm); /* a rehab financed in the loan starts at the buy */
      out.box = vaBox(m, m + cm, dtm);
      return out;
    }
    out.reno = isFinite(va.done) ? 'Renovations: ' + vaRange(va.first, va.done, dtm) : 'Renovations: not paid for within the plan';
    if (isFinite(va.done)) out.box = vaBox(va.first, va.done, dtm);
    if ((va.line || 0) > 0.5) out.warn = 'Warning: ' + vaUsd(va.line) + ' of the renovation money is borrowed on the credit line';
    if (va.atBuy > 0.5) {
      const later = va.paid.filter((p) => p.t > va.buy);
      out.todo = vaUsd(va.atBuy) + ' of work still to fund, ' + (later.length && va.left < 0.5 ? 'planned for ' + vaRange(later[0].t, later[later.length - 1].t, dtm) : 'not paid for within the plan');
    }
    return out;
  }
