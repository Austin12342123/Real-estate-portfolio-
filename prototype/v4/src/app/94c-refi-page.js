  /* ---------- REFI1: Refinances page (#refi, opened from the main page header). Austin, 2026-12-13: "an overview of the refinances that they'll need to preform throughout the plan ...
     an explanation as to how the refinance would work, ... allow them to choose the refinance method ... a complete, wholistic, and in depth overview of the refinance side of their portfolio ...
     closely linked to the upcoming finance feature."
     Everything comes from E.refiOverview (pure). A method choice writes or removes one h.cashOut record (the same record the Timeline's cash-out refinance writes), with a safety copy,
     an event in the diagnostics log and a toast; Undo = pick the other method. The page lists every money movement in the shape the money accounts feature will use for a transfer. ---------- */
  const RFS = { open: {}, allPulls: false, allMoves: false, how: false };
  const RF_PULLS = 8, /* rows shown before 'Show all' (100+ assets stay readable) */
    RF_MOVES = 10;
  const rfMon = (m) => (m <= 0 ? 'this month' : dtm(m));
  const rfRow = (k, v, cls, i) => `<div class="rfr"><span>${k}${i ? ' ' + infoBtn(i) : ''}</span><b class="num${cls ? ' ' + cls : ''}">${v}</b></div>`;
  const rfTo = (a, b, signed) => (signed ? $s(a) : $f(a)) + ' → ' + (signed ? $s(b) : $f(b));
  const rfYears = (m) => r(m / 12, 1) + ' years';
  function rfToast(m) {
    let t = document.getElementById('rf-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'rf-toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'rf-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* a two-choice method switch (radio group); the chosen one is pressed */
  const rfSeg = (kind, id, cur, opts) =>
    `<div class="seg rfseg" role="radiogroup" aria-label="Refinance method" data-testid="rf-seg-${esc(id)}">${opts
      .map(([k, l, ok]) => `<button type="button" role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-rf-${kind}="${esc(id)}" data-m="${k}" ${ok === false && cur !== k ? 'aria-disabled="true"' : ''} data-testid="rf-${kind}-${esc(id)}-${k}">${l}</button>`)
      .join('')}</div>`;
  /* INT5 (E-INT5-1): under a business's cash-out boxes, the limit the box keeps to and where it is set */
  const rfCapHelp = (h) =>
    h && h.cashOut && isFinite(E.coCapOf(S, h))
      ? `<p class="note" data-testid="rf-co-cap-help">A business can borrow at most ${r(E.coCapOf(S, h), 1)}% of its value here (Settings: Max loan vs value (business)). A higher number is set to ${r(E.coCapOf(S, h), 1)}%.</p>`
      : '';
  function rfDue(e) {
    const rt = e.options.rateterm,
      cx = e.options.cashout,
      c = e.method === 'cashout' ? cx : rt,
      h = H(e.id),
      P = 'h.' + e.id + '.';
    let b = `<article class="card rfcard" data-testid="rf-due" data-id="${esc(e.id)}"><div class="rfhd"><h3>${esc(e.name)}${e.own ? ' <span class="tag" data-testid="rf-own">Owned</span>' : ''}</h3><span class="vchip ${e.method === 'cashout' ? 'tight' : 'yes'}">${rfMon(e.month)}</span></div>
      <p class="note">${esc(e.whyText)}${e.loanName ? ' on its loan (' + esc(e.loanName) + ')' : ''}, so the plan has to refinance ${$f(e.balance)} in ${rfMon(e.month)}.</p>
      ${rfSeg('due', e.id, e.method, [['rateterm', 'Rate and term'], ['cashout', 'Cash-out', cx.ok]])}`;
    b += rfRow('Owed then', $f(e.balance)) + rfRow('Worth then', $f(e.value)) + rfRow('Owed vs worth', isFinite(e.ltvNow) ? r(e.ltvNow, 1) + '%' : '—', '', 'refiltv');
    b += rfRow('New loan', $f(c.newLoan)) + rfRow('Rate and term', r(c.rate, 2) + '%, ' + rfYears(c.term));
    if (e.method === 'cashout') b += rfRow('Closing costs', $f(c.costs), '', 'reficost') + rfRow('Cash to your plan', $f(c.cash), 'ok');
    else b += rfRow('Closing costs (estimate)', $f(c.costs), '', 'reficost'); /* INT3: REFI_COST % of the new loan; the plan itself rolls the balance over without them */
    b += rfRow('Loan payment a month', isFinite(e.payBefore) ? rfTo(e.payBefore, c.payAfter) : $f(c.payAfter)) + rfRow('Cash flow a month', isFinite(e.cfBefore) ? rfTo(e.cfBefore, c.cfAfter, true) : $s(c.cfAfter), cfc(c.cfAfter));
    b += rfRow('Break-even', c.breakEven === null || c.breakEven === undefined ? 'never (the payment does not go down)' : c.breakEven + ' month' + (c.breakEven === 1 ? '' : 's'), c.breakEven === null || c.breakEven === undefined ? 'warn' : '', 'reficost');
    if (e.method !== 'cashout') b += `<p class="note" data-testid="rf-rt-costs">The plan rolls the balance into the new loan and does not count these closing costs yet. Plan for about ${$f(c.costs)} in ${rfMon(e.month)}.</p>`;
    /* the other method in one line, so the two can be compared without switching */
    const o = e.method === 'cashout' ? rt : cx;
    b +=
      e.method === 'cashout'
        ? `<p class="note" data-testid="rf-alt">Rate and term instead: no cash out, about ${$f(o.costs)} of closing costs (not counted in the plan), cash flow ${$s(o.cfAfter)} a month.</p>`
        : cx.ok
          ? `<p class="note" data-testid="rf-alt">Cash-out instead, at ${r(cx.ltv, 0)}% of the value: ${$f(cx.cash)} to your plan after ${$f(cx.costs)} of costs, cash flow ${$s(cx.cfAfter)} a month.</p>`
          : `<p class="note" data-testid="rf-alt">Cash-out is not possible here. ${esc(cx.reason)}</p>`;
    b +=
      e.method === 'cashout' && h && h.cashOut
        ? `<div class="rfin">${field('New loan vs value', P + 'coLtv', r(h.cashOut.ltv, 2), { suf: '%', info: 'refiltv' })}${field('Rate', P + 'coRate', r(h.cashOut.rate, 3), { suf: '%' })}${field('Term (years)', P + 'coTermY', r(h.cashOut.term / 12, 2))}</div>${rfCapHelp(h)}`
        : `<div class="rfin">${field('Refinance rate', P + 'refiRate', h && h.refiRate != null ? r(h.refiRate, 3) : '', { suf: '%', ph: 'auto ' + r(S.g.refiRate, 2), info: 'refi' })}${field('Refinance term (years)', P + 'refiTermY', h && h.refiTerm != null ? r(h.refiTerm / 12, 2) : '', { ph: 'auto ' + r(S.g.refiTerm / 12, 1), info: 'refi' })}</div>`;
    if (e.laterCashOut !== null && e.laterCashOut !== undefined) b += `<p class="note">A cash-out refinance is also planned for ${rfMon(e.laterCashOut)}. Choosing Cash-out here replaces it.</p>`;
    return b + `<button type="button" class="chip link" data-go="h/${esc(e.id)}">Open ${esc(e.name)}</button></article>`;
  }
  function rfPull(u) {
    const open = !!RFS.open[u.id],
      L = u.options.line,
      cx = u.options.cashout;
    let b = `<article class="card rfcard rfpull${open ? ' open' : ''}" data-testid="rf-pull" data-id="${esc(u.id)}"><button type="button" class="rfhd rftap" data-rf-open="${esc(u.id)}" aria-expanded="${open}" data-testid="rf-pull-toggle"><span class="rfnm"><b>${esc(u.name)}</b><span class="note">${rfMon(u.month)} · borrows ${$f(u.amount)}</span></span><span class="vchip ${u.method === 'cashout' ? 'tight' : 'yes'}">${u.method === 'cashout' ? 'Cash-out' : 'Line'}</span><span class="cx" aria-hidden="true">${open ? '▾' : '▸'}</span></button>`;
    if (!open) return b + '</article>';
    b += `<p class="note">To buy ${esc(u.name)} the plan needs ${$f(u.need)}. ${u.cashUsed > 0.5 ? $f(u.cashUsed) + ' comes from cash and ' : ''}${$f(u.amount)} is borrowed against the properties you hold by then.</p>`;
    b += rfSeg('pull', u.id, u.method, [['line', 'Line of credit'], ['cashout', 'Cash-out', cx.ok]]);
    if (u.method === 'line') {
      b += rfRow('Drawn on the line', $f(L.amount)) + rfRow('Line rate', r(L.rate, 2) + '%', '', 'refiline') + rfRow('Interest at first', $f(L.interest) + ' a month');
      b += `<p class="note">The plan pays the line down from your properties' cash flow, oldest draw first.</p>`;
      b += cx.ok
        ? `<p class="note" data-testid="rf-alt">Cash-out instead: refinance ${esc(cx.srcName)} at ${r(cx.ltv, 0)}% of its value in ${rfMon(cx.month)}. ${$f(cx.cash)} comes out after ${$f(cx.costs)} of costs${cx.full ? ', enough for this purchase' : ', so the line pays the other ' + $f(u.amount - cx.cash)}. Its cash flow goes from ${$s(cx.cfBefore)} to ${$s(cx.cfAfter)} a month.</p>`
        : `<p class="note" data-testid="rf-alt">Cash-out is not possible here. ${esc(cx.reason)}</p>`;
    } else {
      const h = H(cx.srcId),
        P = 'h.' + cx.srcId + '.';
      b += rfRow('Refinanced', esc(cx.srcName)) + rfRow('Owed then', $f(cx.payoff)) + rfRow('New loan', $f(cx.newLoan)) + rfRow('Closing costs', $f(cx.costs)) + rfRow('Cash to your plan', $f(cx.cash), 'ok');
      b += rfRow('Its loan payment a month', rfTo(cx.payBefore, cx.newPay)) + rfRow('Its cash flow a month', rfTo(cx.cfBefore, cx.cfAfter, true), cfc(cx.cfAfter));
      if (!cx.full) b += `<p class="note">This covers ${$f(cx.covers)} of the ${$f(u.amount)}. The line pays the rest.</p>`;
      if (h && h.cashOut) b += `<div class="rfin">${field('New loan vs value', P + 'coLtv', r(h.cashOut.ltv, 2), { suf: '%', info: 'refiltv' })}${field('Rate', P + 'coRate', r(h.cashOut.rate, 3), { suf: '%' })}${field('Term (years)', P + 'coTermY', r(h.cashOut.term / 12, 2))}</div>${rfCapHelp(h)}`;
      b += `<p class="note">Line instead: draw ${$f(L.amount)} at ${r(L.rate, 2)}%, about ${$f(L.interest)} a month of interest at first.</p>`;
    }
    return b + '</article>';
  }
  function rfPlanned(e) {
    const why = e.for ? 'Pays for ' + esc(e.forName) : e.replacesDue !== null ? 'Replaces the loan before it comes due in ' + rfMon(e.replacesDue) : 'Cash goes to your next down payment';
    return `<article class="card rfcard" data-testid="rf-planned" data-id="${esc(e.id)}"><div class="rfhd"><h3>${esc(e.name)}${e.own ? ' <span class="tag" data-testid="rf-own">Owned</span>' : ''}</h3><span class="vchip tight">${rfMon(e.month)}</span></div><p class="note">${why}.</p>
      ${rfRow('Owed then', $f(e.balance))}${rfRow('New loan', $f(e.newLoan) + ' (' + r(e.ltv, 0) + '%)')}${rfRow('Rate and term', r(e.rate, 2) + '%, ' + rfYears(e.term))}${rfRow('Closing costs', $f(e.costs))}${rfRow('Cash to your plan', $f(e.cash), 'ok')}${rfRow('Cash flow a month', rfTo(e.cfBefore, e.cfAfter, true), cfc(e.cfAfter))}
      ${e.ok ? '' : `<div class="warnbox">⚠ ${esc(e.reason)} The plan skips this refinance until it can.${e.overCap ? ' <button type="button" class="chip link" data-go="settings">Open Settings</button>' : ''}</div>`}${rfCapHelp(H(e.id))}<button type="button" class="chip" data-rf-undo="${esc(e.id)}" data-testid="rf-undo">Remove this refinance</button></article>`;
  }
  function rfMoves(R) {
    const ms = MD.withPicks(MLEDG, R.moves) /* MONEY1: each cash-out and line draw carries the money account picked for it (records only) */,
      show = RFS.allMoves ? ms : ms.slice(0, RF_MOVES),
      KIND = { 'refi-payoff': 'Pays off the old loan', 'refi-costs': 'Closing costs', 'refi-cash': 'Cash out', 'line-draw': 'Line draw' };
    if (!ms.length) return '<p class="note">No money moves for refinancing in your plan.</p>';
    return `<ul class="rfmv" data-testid="rf-moves">${show
      .map(
        (m) =>
          `<li data-kind="${m.kind}"${m.pickable ? ' class="rfpick"' : ''}><span><b>${KIND[m.kind] || m.kind}</b><span class="note">${rfMon(m.month)} · ${esc(m.from.name)} → ${esc(m.kind === 'refi-cash' && m.accountName ? m.accountName : m.to.name)}${m.kind === 'line-draw' && m.accountName ? ' through ' + esc(m.accountName) : ''}</span></span><b class="num">${$f(m.amount)}</b>${m.pickable && mnOpen().length ? mnSel('', m.account || '', { attr: `data-mn-pick="${esc(m.key)}"`, blank: m.kind === 'line-draw' ? 'Account it goes through' : 'Account it goes into', label: 'Account for ' + (KIND[m.kind] || m.kind) + ' ' + $f(m.amount), tid: 'rf-pick' }) : ''}</li>`,
      )
      .join('')}</ul>${ms.length > RF_MOVES ? `<button type="button" class="chip link" data-rf-all="moves" data-testid="rf-moves-all">${RFS.allMoves ? 'Show fewer' : 'Show all ' + ms.length}</button>` : ''}`;
  }
  /* INT5 (E-INT5-1): the loan sizes the ideas really use (each idea's own ltv: REFI_LTV, or a business's limit when lower), never a number none of them uses */
  const rfIdeaLtv = (R) => {
    const re = R.ideas.filter((x) => (S.houses.find((h) => h.id === x.id) || {}).type !== 'business'),
      bz = R.ideas.filter((x) => (S.houses.find((h) => h.id === x.id) || {}).type === 'business'),
      u = (L) => [...new Set(L.map((x) => r(x.ltv || R.ltv, 1) + '%'))].join(' or ');
    return bz.length && re.length ? u(re) + ' (real estate) or ' + u(bz) + ' (a business: your business limit in Settings)' : bz.length ? u(bz) + ' (a business: your business limit in Settings)' : u(re);
  };
  function refiPage() {
    const top = '<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Refinances</h2></div>';
    if (!S.houses.length) return `${top}<section class="card"><p class="note" data-testid="rf-empty">Add an asset to see the refinances in your plan.</p></section>`;
    const R = E.refiAll((VEH_SYNC(), S), { planOf: PLANX }) /* SEP1: planned and bought loans, each from its own plan */,
      due = R.events.filter((e) => e.kind === 'due'),
      planned = R.events.filter((e) => e.kind === 'cashout'),
      pulls = RFS.allPulls ? R.pulls : R.pulls.slice(0, RF_PULLS),
      s = R.sum;
    const lead =
      s.due + s.pulls === 0
        ? 'Your plan has no refinance to do: no loan comes due and no purchase borrows against your properties.'
        : [s.due ? s.due + ' loan' + (s.due === 1 ? ' comes' : 's come') + ' due and must be refinanced' : '', s.pulls ? s.pulls + ' purchase' + (s.pulls === 1 ? '' : 's') + ' borrow' + (s.pulls === 1 ? 's' : '') + ' against your properties' : ''].filter(Boolean).join(', and ') + '.';
    let b = `${top}${coCapNote(true)}<section class="card rfsum" data-testid="rf-summary"><p class="rflead">${lead}</p><div class="kg">${kpi('rf-k-due', 'Loans that come due', String(s.due))}${kpi('rf-k-pulls', 'Purchases that borrow', String(s.pulls))}${kpi('rf-k-cash', 'Cash out planned', $f(s.cash))}</div>
      ${s.next ? `<p class="note" data-testid="rf-next">Next: ${esc(s.next.name)}, ${rfMon(s.next.month)}.</p>` : ''}<p class="note">Figures are in ${UNIT()}, from your plan as it stands.</p></section>`;
    /* how it works: the three ways the plan can raise or reset a loan */
    b += `<details class="card rfhow" data-testid="rf-how"${RFS.how ? ' open' : ''}><summary data-rf-how>How refinancing works</summary>
      <p>A refinance is a new loan that pays off the old one. It is how you reset a loan that comes due, lower or fix a payment, or pull out the value a property has gained.</p>
      <p><b>Rate and term</b> ${infoBtn('refirt')} The new loan is the balance you owe. You get a new rate and a new length, and no cash comes out. This is what the plan does when a loan comes due unless you pick another way.</p>
      <p><b>Cash-out</b> ${infoBtn('reficash')} The new loan is a share of what the property is worth now (often 70% to 80%). It pays off the old loan and the closing costs, and the rest is cash for your next down payment. The payment goes up because you owe more. Lenders usually want you to own the property about ${R.seasoning} months first.</p>
      <p><b>Line of credit</b> ${infoBtn('refiline')} A line secured by your properties. You draw only what a purchase needs and pay interest on what you drew. Your plan uses a line for down payments today and pays it down from your cash flow.</p>
      <p class="note">Not in the plan: paying a loan off from savings, selling instead, or a lender extending the due date. Selling and due dates are set on the asset.</p></details>`;
    b += `<div class="sec">Loans that come due ${infoBtn('refidue')}</div>`;
    b += due.length
      ? due.map(rfDue).join('')
      : `<section class="card"><p class="note" data-testid="rf-due-none">No loan comes due before your plan ends. Interest-only loans, loans with a balloon and lines with a draw period come due; yours pay themselves off.</p></section>`;
    b += `<div class="sec">Borrowing for down payments ${infoBtn('refipull')}</div>`;
    b += R.pulls.length
      ? `<p class="note rfnote">Pick how each one is raised: the line your plan uses now, or a cash-out refinance of a property you hold.</p>${pulls.map(rfPull).join('')}${R.pulls.length > RF_PULLS ? `<button type="button" class="chip link" data-rf-all="pulls" data-testid="rf-pulls-all">${RFS.allPulls ? 'Show fewer' : 'Show all ' + R.pulls.length}</button>` : ''}`
      : `<section class="card"><p class="note" data-testid="rf-pull-none">No purchase in your plan borrows against your properties. Each one is paid from cash.</p></section>`;
    if (planned.length) b += `<div class="sec">Cash-out refinances you planned</div>${planned.map(rfPlanned).join('')}`;
    if (R.ideas.length)
      b += `<div class="sec">Could cash out ${infoBtn('brrrr')}</div><section class="card" data-testid="rf-ideas"><p class="note">A cash-out ${R.seasoning} months after buying, at ${rfIdeaLtv(R)} of the value. Best return on the cash you leave in first.</p><ul class="rfmv">${R.ideas
        .map((x) => `<li><span><b>${esc(x.name)}</b><span class="note">${rfMon(x.month)} · at ${r(x.ltv || R.ltv, 1)}% · ${$f(x.proceeds)} out · ${x.cashLeft > 0.5 ? $f(x.cashLeft) + ' left in, ' + (isFinite(x.coc) ? r(x.coc, 1) + '% a year' : '') : 'all your cash back'}</span></span><button type="button" class="chip" data-rf-plan="${esc(x.id)}" data-m="${x.month}" data-ltv="${x.ltv || R.ltv}" data-testid="rf-plan-it">Plan it</button></li>`)
        .join('')}</ul></section>`;
    const Ln = R.line;
    b += `<div class="sec">Your credit line ${infoBtn('refiline')}</div><section class="card" data-testid="rf-line">${rfRow('Line rate', r(Ln.rate, 2) + '%')}${rfRow('Owed on it now', $f(Ln.now))}${rfRow('Most owed', Ln.peak > 0.5 ? $f(Ln.peak) + ', ' + rfMon(Ln.peakMonth) : $f(0))}${rfRow('Owed when the plan ends', $f(Ln.end))}
      <p class="note">Lenders let you borrow up to ${r(Ln.cap, 0)}% of what your properties are worth, less what you owe. <button type="button" class="chip link" data-go="settings">Change in Settings</button></p></section>`;
    b += `<div class="sec">Where the money goes ${infoBtn('refimoves')}</div><section class="card" data-testid="rf-money">${rfMoves(R)}<p class="note" data-testid="rf-money-note">${
      !MLEDG.accounts.length
        ? 'Each line is a planned transfer. Add your money accounts to choose the account each cash-out goes into and each line draw goes through.'
        : 'Each line is a planned transfer. Choose the account each cash-out goes into and each line draw goes through. This is a record only: your plan’s numbers stay the same.'
    }</p><button type="button" class="chip link" data-go="money" data-testid="rf-money-link">${MLEDG.accounts.length ? 'Open money accounts' : 'Add money accounts'}</button><button type="button" class="chip link" data-go="finances" data-testid="rf-finances">Open Finances</button></section>`;
    if (R.later.length)
      b += `<div class="sec">Due after your plan</div><section class="card" data-testid="rf-later">${R.later.map((x) => rfRow(esc(x.name), x.sold ? 'sold first' : rfMon(x.month))).join('')}</section>`;
    return b;
  }
  /* actions */
  function rfWrite(set) {
    set.forEach((x) => {
      const h = H(x.id);
      if (!h) return;
      if (x.cashOut === undefined) delete h.cashOut;
      else h.cashOut = x.cashOut;
    });
  }
  app.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-rf-due],[data-rf-pull],[data-rf-open],[data-rf-undo],[data-rf-plan],[data-rf-all],[data-rf-how]');
    if (!t || routeOf() !== 'refi') return;
    if (t.matches('[data-rf-how]')) {
      RFS.how = !t.closest('details').open; /* the summary toggles the details itself; remember it for the next render */
      return;
    }
    ev.preventDefault();
    if (t.matches('[data-rf-open]')) {
      RFS.open[t.dataset.rfOpen] = !RFS.open[t.dataset.rfOpen];
      return render();
    }
    if (t.matches('[data-rf-all]')) {
      if (t.dataset.rfAll === 'moves') RFS.allMoves = !RFS.allMoves;
      else RFS.allPulls = !RFS.allPulls;
      return render();
    }
    if (t.getAttribute('aria-checked') === 'true') return;
    const nm = (id) => (H(id) && H(id).addr) || 'Asset';
    if (t.matches('[data-rf-due]')) {
      const id = t.dataset.rfDue,
        a = E.refiSetMethod(SOF(H(id)), id, t.dataset.m);
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before changing a refinance method');
      logEv('refi-method', 'set a refinance to ' + t.dataset.m);
      rfWrite([{ id, cashOut: a.cashOut }]);
      save();
      render();
      return rfToast(nm(id) + ': ' + (t.dataset.m === 'cashout' ? 'cash-out refinance' : 'rate and term refinance') + ' when the loan comes due. Your plan is updated.');
    }
    if (t.matches('[data-rf-pull]')) {
      const id = t.dataset.rfPull,
        a = E.refiSetPull(SP(), id, t.dataset.m);
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before changing how a purchase is paid for');
      logEv('refi-pull', 'set a purchase to ' + t.dataset.m);
      rfWrite(a.set);
      save();
      render();
      const w = a.what;
      return rfToast(
        nm(id) +
          ': ' +
          (t.dataset.m === 'cashout'
            ? 'paid for with a cash-out refinance of ' + nm(a.set[a.set.length - 1].id) + '.' + (w && w.before && w.after && w.before.nextMonth !== w.after.nextMonth && w.after.nextMonth != null ? ' The next purchase moves to ' + rfMon(w.after.nextMonth) + '.' : '')
            : 'paid for with the line of credit again.') +
          ' Your plan is updated.',
      );
    }
    if (t.matches('[data-rf-undo]')) {
      const id = t.dataset.rfUndo,
        h = H(id);
      if (!h || !h.cashOut) return;
      safeCopy('before removing a cash-out refinance');
      logEv('refi-undo', 'removed a cash-out refinance');
      delete h.cashOut;
      save();
      render();
      return rfToast(nm(id) + ': refinance removed. Your plan is back to before it.');
    }
    if (t.matches('[data-rf-plan]')) {
      const id = t.dataset.rfPlan,
        a = E.applyCashOut(SOF(H(id)), id, { month: +t.dataset.m, ltv: +t.dataset.ltv || 75 });
      if (!a.ok) return rfToast(a.reason);
      safeCopy('before a cash-out refinance');
      logEv('refi-apply', 'applied a cash-out refinance');
      H(id).cashOut = a.cashOut;
      save();
      render();
      return rfToast(nm(id) + ': cash-out refinance planned for ' + rfMon(+t.dataset.m) + '. Remove it under Cash-out refinances you planned.');
    }
  });
