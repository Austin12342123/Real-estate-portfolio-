  /* ---------- TOAST1 (Austin 12-16, about the toast 'Removed Precision Auto Care.' with Undo and X): "This bar should quickly fade whenever the user
     interacts with a button on the screen, whenever the user swipes up, or when 3 seconds have passed."
     Every bottom toast (the Undo toast and the timeline / money / refinance notes) fades out in about 0.2 s (at once with reduced motion) and then
     leaves the page when: 3 seconds pass, the user taps any other button, or the user swipes up. The toast's own Undo and X act as before; Undo
     still works while the toast fades by itself (its state is kept until the fade ends). ---------- */
  const TOAST_MS = 3000,
    TOAST_FADE = 200,
    TOAST_RESUME = 1500; /* E-RV7-2: after focus, the pointer or a finger leaves the toast, it stays this long more */
  /* E-RV7-2 (WCAG 2.2.1 Timing adjustable): the 3 seconds stand still while the toast or one of its buttons has keyboard focus, the mouse is over it or a finger is on it; when they leave, the toast gets a fresh short delay (TOAST_RESUME). When a toast leaves while focus is inside it, focus goes back to the control that opened the action (or the page). Escape dismisses the toasts. */
  let toastTouch = null,
    toastHover = null,
    toastOpener = null,
    undoDue = 0; /* when the Undo toast's own 3 seconds end (a resume never shortens them) */
  const toastHeld = (n) => {
    if (!n || !n.isConnected) return false;
    if (n.contains(document.activeElement)) return true;
    if (toastTouch && n.contains(toastTouch)) return true;
    return !!(toastHover && n.contains(toastHover)); /* the mouse moved onto the toast and has not left it (a pointer that merely sits where a toast appears does not hold it) */
  };
  /* remember the control that opened the action (it gets focus back when the toast leaves with focus inside) */
  const toastNoteOpener = () => {
    const a = document.activeElement;
    toastOpener = null; /* E-RV7-11: each new action starts afresh, so a control from an earlier action never gets focus back */
    if (a && a !== document.body && !(a.closest && a.closest('.toast'))) toastOpener = a;
  };
  /* focus was inside a toast that is leaving: put it on the opener (found again by its id or data-* key after a redraw) or on the page */
  function toastRefocus(had) {
    if (!had) return;
    setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected && !(a.closest && a.closest('.toast'))) return; /* something else already took focus (Undo's redraw restores its own) */
      let t = toastOpener && toastOpener.isConnected ? toastOpener : null;
      if (!t && toastOpener) {
        const o = toastOpener,
          key = o.id ? '#' + CSS.escape(o.id) : o.dataset && o.dataset.testid ? '[data-testid="' + CSS.escape(o.dataset.testid) + '"]' : '';
        t = key ? document.querySelector(key) : null;
      }
      if (!t) {
        /* E-RV7-11: the page itself takes focus for a moment (no focus ring: data-tfocus, see style.css); the tabindex it needed is taken away again when focus leaves */
        t = document.getElementById('app');
        if (t && !t.hasAttribute('tabindex')) {
          t.setAttribute('tabindex', '-1');
          t.setAttribute('data-tfocus', '1');
          t.addEventListener(
            'blur',
            () => {
              if (t.getAttribute('data-tfocus') === '1') {
                t.removeAttribute('tabindex');
                t.removeAttribute('data-tfocus');
              }
            },
            { once: true },
          );
        }
      }
      if (t && t.focus) t.focus({ preventScroll: true });
    }, 0);
  }
  const toastQuick = () => {
    try {
      return matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  };
  /* fade one toast node, then take it out of the page; done() runs once it is gone */
  function toastFade(n, done) {
    if (!n || n._fading) return;
    n._fading = true;
    clearTimeout(n._t);
    const end = () => {
      clearTimeout(n._fo);
      n._fading = false;
      const had = n.contains(document.activeElement);
      n.remove();
      toastRefocus(had);
      if (done) done();
    };
    if (toastQuick()) return end();
    void n.offsetWidth; /* the browser has the shown state before the class asks for opacity 0, so it really fades */
    n.classList.add('toast-out');
    n._fo = setTimeout(end, TOAST_FADE);
  }
  /* (re)show a page-level toast (timeline, money, refinance): a fade in progress stops, and its 3 seconds start again */
  function toastArm(n) {
    clearTimeout(n._t);
    clearTimeout(n._fo);
    n._fading = false;
    n.classList.remove('toast-out');
    toastNoteOpener();
    n._due = Date.now() + TOAST_MS;
    n._t = setTimeout(() => toastTimeUp(n), TOAST_MS);
  }
  /* a page-level toast's time is up: it fades unless it is held (focus, mouse, finger); a held one waits and checks again */
  function toastTimeUp(n) {
    if (toastHeld(n)) {
      n._t = setTimeout(() => toastTimeUp(n), TOAST_RESUME);
      return;
    }
    toastFade(n);
  }
  const undoNode = () => document.querySelector('#app [data-testid=undo-banner]');
  /* the 3 seconds are up: the Undo toast fades where it is and stays usable while it fades; the Undo state ends with the fade */
  function undoTimeUp() {
    const u = undo;
    if (!u) return;
    const n = undoNode();
    if (!n) return setUndo(null);
    if (toastHeld(n)) {
      undoTimer = setTimeout(undoTimeUp, TOAST_RESUME); /* E-RV7-2: held (focus, mouse, finger): wait, then check again */
      return;
    }
    u.fading = true;
    toastFade(n, () => {
      if (undo === u) setUndo(null);
      const m = undoNode();
      if (m && !undo) m.remove(); /* a redraw during the fade replaced the node: the copy goes too */
    });
  }
  /* another button, or a swipe up: every toast goes. The Undo toast's state ends now (the tapped button's own redraw must not bring it back);
     the node fades out on its own, outside the redrawn screen, inert (no taps, no focus, hidden from screen readers: it was already announced) */
  function toastsAway() {
    const inT = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.toast'));
    if (undo) {
      const n = undoNode(),
        fading = undo.fading;
      setUndo(null);
      if (n && n.contains(document.activeElement)) toastOpener && toastOpener.isConnected ? toastOpener.focus({ preventScroll: true }) : document.activeElement.blur(); /* E-RV7-2: focus never stays on a toast that leaves */
      if (n && !fading) {
        if (toastQuick()) n.remove();
        else {
          n.inert = true;
          n.setAttribute('aria-hidden', 'true');
          n.classList.add('toast-ghost');
          document.body.appendChild(n);
          toastFade(n);
        }
      }
    }
    document.querySelectorAll('.toast:not([data-testid=undo-banner])').forEach((n) => toastFade(n));
    toastRefocus(inT);
  }
  /* E-RV7-2: the toast's own timer is paused while it holds focus, the mouse or a finger; leaving restarts it with a fresh short delay */
  function toastResume(n) {
    if (!n || n._fading) return;
    if (n.matches('[data-testid=undo-banner]')) {
      if (!undo || undo.fading) return;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(undoTimeUp, Math.max(TOAST_RESUME, undoDue - Date.now()));
    } else {
      clearTimeout(n._t);
      n._t = setTimeout(() => toastTimeUp(n), Math.max(TOAST_RESUME, (n._due || 0) - Date.now()));
    }
  }
  document.addEventListener('focusout', (e) => {
    const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
    if (n && !(e.relatedTarget && n.contains(e.relatedTarget))) toastResume(n);
  });
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
      if (n) toastHover = e.target;
      else if (toastHover) {
        const was = toastHover.closest && toastHover.closest('.toast');
        toastHover = null;
        if (was && was.isConnected) toastResume(was);
      }
    },
    { capture: true, passive: true },
  );
  document.addEventListener('mouseout', (e) => {
    const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
    if (n && !(e.relatedTarget && n.contains(e.relatedTarget)) && toastHover && n.contains(toastHover)) {
      toastHover = null;
      toastResume(n);
    }
  });
  document.addEventListener(
    'touchstart',
    (e) => {
      const n = e.target && e.target.closest ? e.target.closest('.toast') : null;
      toastTouch = n ? e.target : null;
    },
    { capture: true, passive: true },
  );
  const toastTouchEnd = () => {
    const t = toastTouch;
    toastTouch = null;
    if (t && t.closest) toastResume(t.closest('.toast'));
  };
  document.addEventListener('touchend', toastTouchEnd, { capture: true, passive: true });
  document.addEventListener('touchcancel', toastTouchEnd, { capture: true, passive: true });
  /* Escape dismisses the toasts when focus is in one, or when no dialog, popover or panel is open to take the key first */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !toastAny()) return;
    const a = document.activeElement,
      inT = !!(a && a.closest && a.closest('.toast'));
    if (!inT && (e.defaultPrevented || document.querySelector('[role=dialog], [role=alertdialog], dialog[open], [data-testid=info-pop], #calcpanel'))) return;
    /* E-RV7-11: Escape closes ONE thing: an open panel (the info popover, the Add screen's example list or editor, the account panel, a chart readout) takes it and the toast stays; with focus in the toast only the toast goes */
    const tip = document.getElementById('nwtip');
    if (!inT && (infoKey || (routeOf() === 'add' && (exOpen || exEdit)) || (PF.on && PF.ui) || (tip && !tip.hidden))) return;
    if (inT) e.stopPropagation(); /* the window-level Escape handlers (chart readout, Add screen panels) do not also run */
    toastsAway();
  });
  /* any button-like control outside the toast (a row, a tab, a checkbox, a link); the toast's own Undo / X / text are left alone */
  const TOAST_CTRL =
    'button,a[href],select,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[role=radio],[role=menuitem],[role=option],input[type=checkbox],input[type=radio],input[type=button],input[type=submit],[data-row]';
  const toastAny = () => !!(undo || document.querySelector('.toast:not(.toast-out)'));
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || !toastAny()) return;
      const t = e.target && e.target.closest ? e.target : e.target && e.target.parentElement;
      if (!t || t.closest('.toast') || !t.closest(TOAST_CTRL) || t.closest('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea')) return; /* a text box is not a button (typing in one ends the Undo anyway) */
      toastsAway();
    },
    true,
  ); /* capture: runs before the tapped button's own handler, so a toast that button shows (a new Undo) replaces this one */
  let toastY0 = null;
  document.addEventListener(
    'touchstart',
    (e) => {
      toastY0 = e.touches && e.touches.length === 1 ? e.touches[0].clientY : null;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (toastY0 === null || !e.touches || e.touches.length !== 1) return;
      if (toastY0 - e.touches[0].clientY >= 24) {
        toastY0 = null;
        if (toastAny()) toastsAway();
      }
    },
    { capture: true, passive: true },
  ); /* a swipe up: the finger moves up 24 px or more */
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.isTrusted && e.deltaY > 0 && toastAny()) toastsAway();
    },
    { capture: true, passive: true },
  ); /* the same gesture on a trackpad or a mouse wheel (the page scrolls on) */
