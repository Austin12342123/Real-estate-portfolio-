  /* ---------- router + render ---------- */
  let prev = {};
  let inRender = false; /* a box removed by a re-render fires focusout: that is not the user leaving it */
  let cfTrig = null; /* SP1b: selector of the control that opened the confirm dialog */
  let navRestore = null; /* D4-17: the sections and scroll of the history entry Back returned to (set by the hashchange handler in 82-bug-report.js) */
  let keepScrollY = null; /* D3: set by Duplicate on an asset page: the copy opens at the same scroll position */
  function render() {
    /* D3: a redraw of the same page never moves the scroll position (the page shrinks for a moment while it is rebuilt, and a click-away commit or Duplicate used to land somewhere else) */
    const y = window.scrollY,
      k0 = routeOf() + '|' + page;
    /* SP1b: confirm dialogs (confirmBox): remember what had the focus before a dialog opens, move focus into it when it opens, give it back when it closes */
    const hadDlg = !!app.querySelector('.confirm[role=alertdialog]');
    if (!hadDlg) {
      const ae = document.activeElement;
      cfTrig = null;
      if (ae && ae !== document.body && ae.closest && app.contains(ae)) {
        const a = [...ae.attributes].find((q) => /^data-(?!ask-cancel)/.test(q.name));
        cfTrig = a ? ae.tagName.toLowerCase() + '[' + a.name + (a.value ? '="' + a.value.replace(/["\\]/g, '\\$&') + '"' : '') + ']' : null;
      }
    }
    inRender = true;
    try {
      render0();
    } finally {
      inRender = false;
    }
    const dlg = app.querySelector('.confirm[role=alertdialog]');
    if (dlg && !hadDlg) {
      const f = dlg.querySelector('[data-ask-cancel]') || dlg.querySelector('button');
      if (f) f.focus({ preventScroll: true });
    } else if (!dlg && hadDlg && cfTrig) {
      try {
        const n = app.querySelector(cfTrig);
        if (n) n.focus({ preventScroll: true });
      } catch (e) {}
    }
    if (y > 0 && k0 === routeOf() + '|' + page && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  }
  /* A number or text box that has the focus is NEVER replaced: replacing it dismisses the phone keyboard and brings back the letter layer, even when the new box is given the focus again. So while a box in the page is focused (typing, or tapping from one box to the next) the page is redrawn "softly": the new page is built off-screen and the live page is patched to match it, node by node, leaving the focused box (and the box you just tapped) exactly as it is. A full redraw only happens when no box is focused or when the screen itself changes. */
  const syncAttrs = (a, b) => {
    [...a.attributes].forEach((x) => {
      if (!b.hasAttribute(x.name)) a.removeAttribute(x.name);
    });
    [...b.attributes].forEach((x) => {
      if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    });
  };
  /* patchAround: keep the focused box and the chain of elements it sits in (label, wrapper, card ...) exactly as they are, and swap everything beside them for the freshly built page. Nothing is touched unless the new page has the same box in the same nesting (returns false, and the page simply keeps what it shows). */
  function patchAround(app, host, act) {
    const key = act.dataset && act.dataset.p;
    if (key === undefined) return false;
    const pick = (root) =>
        [...root.querySelectorAll('input[data-p],textarea[data-p]')].filter((x) => x.dataset.p === key),
      idx = pick(app).indexOf(act),
      fa = pick(host)[idx];
    if (!fa || fa.nodeName !== act.nodeName) return false;
    const lp = [],
      fp = [];
    for (let e = act; e && e !== app; e = e.parentNode) lp.unshift(e);
    for (let e = fa; e && e !== host; e = e.parentNode) fp.unshift(e);
    if (lp.length !== fp.length || lp.some((x, k) => x.nodeName !== fp[k].nodeName)) return false;
    let L = app,
      F = host;
    for (let k = 0; k < lp.length; k++) {
      const lc = lp[k],
        fc = fp[k];
      while (L.firstChild !== lc) L.removeChild(L.firstChild);
      while (lc.nextSibling) L.removeChild(lc.nextSibling);
      while (F.firstChild !== fc) L.insertBefore(F.firstChild, lc);
      while (fc.nextSibling) L.appendChild(fc.nextSibling);
      if (lc !== act) syncAttrs(lc, fc);
      L = lc;
      F = fc;
    }
    if (act.dataset.num !== undefined && editGood && editGood.p === key && !editGood.landed && act.value !== editGood.text)
      editGood.text = fa.value; /* E-SEP1-4: you are already typing: what the box goes back to when the entry is refused is the number the new page shows */
    if (
      act.dataset.num !== undefined &&
      editGood &&
      editGood.p === key &&
      act.value === editGood.text &&
      fa.value !== act.value
    ) {
      let all = false;
      try {
        all = act.value.length > 0 && act.selectionStart === 0 && act.selectionEnd === act.value.length;
      } catch (e) {}
      act.value = fa.value;
      editGood.text = fa.value;
      if (all)
        try {
          act.setSelectionRange(0, act.value.length); /* E-INT8-6: setting the value drops the selection (caret at the end); a box you tapped (all selected) stays all selected, so what you type replaces the new number instead of being appended to it ('38,00020000') */
        } catch (e) {}
    } /* the box you are in, still untouched: if the number it shows changed because of the box you just left (down payment $ after a % edit), show the new number so leaving it never writes the old one back */
    return true;
  }
  let SRN = 0,
    lastSig = null;
  function render0() {
    VEH_SYNC();
    if (txt)
      flushText(
        false,
      ); /* a pending name always lands before anything is redrawn (route change, Back, another control) */
    const route = routeOf();
    if (window.__dc1Route !== undefined && window.__dc1Route !== route + '|' + UI.view) {
      UI.coll = navRestore ? Object.assign({}, navRestore.coll) : { drivers: true }; /* D4-17: Back returns with the sections as they were left */
      applyStartView();
      if (navRestore && navRestore.view !== undefined) UI.view = navRestore.view;
      UI.addLoanOpen = false;
      UI.addMore = false;
    } /* DC1: leaving a page folds everything */
    window.__dc1Route = route + '|' + UI.view;
    const
      a = document.activeElement,
      app = document.getElementById('app');
    if (selId && !H(selId)) selId = null;
    const sig = route + '|' + page + '|' + selId,
      boxFocus = !!(
        a &&
        app.contains(a) &&
        (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') &&
        a.dataset &&
        a.dataset.p !== undefined &&
        !/^(file|checkbox|radio|button)$/.test(a.type)
      );
    let soft = boxFocus && sig === lastSig;
    const id = !soft && a && a.dataset && a.dataset.sel;
    const host = soft ? document.createElement('div') : app;
    const wide =
      route.startsWith('h/') &&
      H(route.slice(2)) &&
      window.matchMedia &&
      window.matchMedia('(min-width:900px)')
        .matches; /* desktop: the asset page opens beside the list (master-detail) */
    app.dataset.pg = wide
      ? 'md'
      : route === ''
        ? page
        : route.startsWith('h/')
          ? 'asset'
          : route.split('/')[0]; /* lets the stylesheet give Planned and Add their wide desktop layout */
    if (!soft) {
      RN++;
      app.innerHTML = '';
    }
    if (route !== 'add') UI.addTried = false; /* the 'still needed' list of the Add screen shows only after a tap on Add */
    host.innerHTML =
      route === 'finances'
        ? finances()
        : route === 'best'
          ? bestPage()
        : route === 'refi'
          ? refiPage()
        : route === 'money'
          ? moneyPage()
        : route === 'order'
          ? orderPage()
          : route.startsWith('assets/')
            ? assetsPage(route.slice(7))
            : route === 'add'
            ? UI.addClassic || !(AF_DECK_DEFAULT || UI.addDeck)
              ? addPage()
              : afPage()
            : route.startsWith('import/')
              ? importPage(route.slice(7))
              : ACCT.on && (route === 'account' || route === 'notices' || route === 'owner')
                ? acctPage(route)
              : PF.on && route === 'account'
                ? pfPage()
              : route === 'settings'
                ? settings()
                : route === 'learn'
                  ? learnPage()
                  : route === 'timeline'
                    ? timelinePage()
                    : route.startsWith('h/') && H(route.slice(2))
                  ? wide
                    ? `<div class="mdw"><div class="mdl">${main()}</div><div class="mdd" data-testid="md-detail">${house(H(route.slice(2)))}</div></div>`
                    : house(H(route.slice(2)))
                  : main();
    if (undo && !undo.fading && (route === '' || (undo.order && (route === 'order' || route.startsWith('h/'))) || (undo.stay && route.startsWith('h/'))))
      host.insertAdjacentHTML(
        'beforeend',
        `<div class="toast" role="status" aria-live="polite" data-testid="undo-banner"><span class="tmsg">${undo.text ? esc(undo.text) : 'Removed ' + esc(undo.label) + '.'}</span>${undo.snap ? '<button class="chip link" data-undo>Undo</button>' : ''}<button class="tx" data-undo-dismiss aria-label="Dismiss this message">×</button></div>`,
      ); /* a floating note that never moves the page; TOAST1: it fades out after 3 seconds, on a tap on any other button or a swipe up (84-toast.js); while it fades by itself a redraw does not bring it back */
    if (route.startsWith('h/') && !UI.seenLegend) {
      UI.seenLegend = true;
      save();
    }
    if (soft) {
      app.querySelectorAll('.chint').forEach((n) => n.remove());
      if (patchAround(app, host, a)) SRN++;
      else {
        RN++;
        soft = false;
        app.innerHTML = '';
        while (host.firstChild) app.appendChild(host.firstChild);
      }
    } /* the new screen has no such box (the editor closed, a section went away): a full redraw, as before */
    if (id) {
      const el = app.querySelector(`[data-sel="${id}"]`);
      if (el) el.focus();
    }
    lastSig = sig;
    if (wide)
      app
        .querySelectorAll('.mdl [data-row="' + route.slice(2) + '"]')
        .forEach((el) => el.classList.add('cur'));
    placeHint();
    placeInfo();
    armSavedMsg();
    if (ACCT.on) acctDecorate();
    const cur = {};
    app.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k,
        v = el.tagName === 'INPUT' ? el.value : el.textContent;
      cur[k] = v;
      if (k in prev && prev[k] !== v && el !== document.activeElement)
        (el.closest('label,.kpi,tr') || el).classList.add('flash');
    });
    prev = cur;
    injectStale();
    scheduleMonitor();
  }
