  /* ---------- SEP1 round 2: the same home on Real and in Planned (E.buyCopy, E.planFromReal) ---------- */
  const nameOf = (h) => h.addr || 'Untitled asset';
  /* 'Owned' on a planned asset: it stays in Planned and a copy goes on Real, with Undo. Already on Real: nothing is added, that page opens. */
  function markBought(h) {
    const snap = JSON.stringify(S),
      r = E.buyCopy(S, h.id, { on: isoToday() });
    if (r.added) {
      logEv('bought', 'copied a planned asset to Real');
      setUndo({ text: nameOf(h) + ' is on Real now. It also stays in Planned.', label: nameOf(h), snap, stay: true });
    }
    save();
    if (r.added) render();
    else goto('h/' + r.id);
  }
  /* one line under Status when the home is on the other page too */
  const onBoth = (h) => {
    const own = h.status === 'owned',
      t = own ? E.planTwin(S, h) : E.realTwin(S, h);
    return t ? `<p class="note" data-testid="on-both">${own ? 'Also in Planned.' : 'You own it: it is on Real too.'} <button type="button" class="linkbtn leftbtn" data-go="h/${esc(t.id)}" data-testid="on-both-link">${own ? 'Open the planned one' : 'Open it on Real'}</button></p>` : '';
  };
  /* 'Planned' on an owned asset. One that also has its planned twin leaves Real (Undo brings it back) and the planned one opens; any other becomes a planned asset, as before. */
  function unmarkBought(h) {
    const twin = E.planTwin(S, h);
    if (!twin) {
      h.status = 'planned';
      h.boughtOn = null;
      save();
      render();
      return;
    }
    const snap = JSON.stringify(S);
    S = E.without(S, h.id);
    const p = H(twin.id);
    if (p.realId === h.id) delete p.realId;
    setUndo({ text: nameOf(h) + ' is off Real. It is still in Planned.', label: nameOf(h), snap, stay: true });
    save();
    goto('h/' + twin.id);
  }
  /* at start: a buy month the user pinned has come. The copy is made once; realId stays after an Undo, so it is not made again. */
  function copyDue() {
    const due = E.dueCopies(S, isoToday()),
      had = due.map((h) => E.realTwin(S, h));
    if (!due.length) return;
    due.forEach((h, i) => (h.realId = had[i] ? had[i].id : h.id + '-r'));
    const snap = JSON.stringify(S),
      made = due.filter((h) => {
        const months = -E.ymIndex(isoToday(), h.buyYm);
        return E.buyCopy(S, h.id, { on: h.buyYm + '-01', paid: months }).added;
      });
    if (made.length) {
      logEv('bought', 'copied ' + made.length + ' planned assets to Real: their pinned month came');
      setUndo({
        text: (made.length === 1 ? nameOf(made[0]) + ' reached its buy month, so it is on Real now. It also stays' : made.length + ' assets reached their buy month, so they are on Real now. They also stay') + ' in Planned.',
        label: 'bought assets',
        snap,
        stay: true,
      });
    }
    save();
  }
  /* one tap on Planned: a planned copy of each Real home that is not in the plan yet, after everything already there */
  const loadRealBtn = () => {
    const n = E.realToPlan(S).length;
    return n ? `<button type="button" class="rowbtn" data-loadreal="ask" data-testid="load-real"><span>Load my Real homes into Planned</span><span class="chev" aria-hidden="true">›</span></button>${ask === 'loadreal' ? loadRealBox() : ''}` : '';
  };
  function loadRealBox() {
    const L = E.realToPlan(S),
      n = L.length,
      skip = S.houses.filter((h) => h.status === 'owned').length - n;
    return `<div class="confirm lrbox" role="alertdialog" aria-label="Load my Real homes into Planned" data-testid="load-real-box"><p>Add ${n === 1 ? 'this asset' : 'these ' + n + ' assets'} to the end of your plan?</p><ul class="lrlist">${L.map((h) => `<li>${esc(nameOf(h))} <span class="num">${$f(h.price)}</span></li>`).join('')}</ul><p class="note">${n === 1 ? 'It is' : 'They are'} added as ${n === 1 ? 'a new buy' : 'new buys'}, at the price you paid. Real and the plan above stay the same.${skip ? ' ' + skip + ' already in Planned ' + (skip === 1 ? 'is' : 'are') + ' left out.' : ''}</p><button type="button" class="btn" data-loadreal="yes" data-testid="load-real-yes">Add ${n === 1 ? 'it' : 'all ' + n}</button><button type="button" class="btn plain" data-ask-cancel>Cancel</button></div>`;
  }
  function loadReal() {
    ask = null;
    const snap = JSON.stringify(S),
      ids = E.planFromReal(S);
    if (ids.length) {
      logEv('load-real', 'copied ' + ids.length + ' Real assets into Planned');
      ids.forEach((id) => (UI.coll['cat-' + (H(id).type || 'house')] = false));
      setUndo({ text: 'Added ' + ids.length + (ids.length === 1 ? ' asset' : ' assets') + ' from Real to the end of your plan.', label: 'Real homes', snap });
    }
    save();
    render();
  }
