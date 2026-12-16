  /* ---------- TOAST1 (Austin 12-16, about the toast 'Removed Precision Auto Care.' with Undo and X): "This bar should quickly fade whenever the user
     interacts with a button on the screen, whenever the user swipes up, or when 3 seconds have passed."
     Every bottom toast (the Undo toast and the timeline / money / refinance notes) fades out in about 0.2 s (at once with reduced motion) and then
     leaves the page when: 3 seconds pass, the user taps any other button, or the user swipes up. The toast's own Undo and X act as before; Undo
     still works while the toast fades by itself (its state is kept until the fade ends). ---------- */
  const TOAST_MS = 3000,
    TOAST_FADE = 200;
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
      n.remove();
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
    n._t = setTimeout(() => toastFade(n), TOAST_MS);
  }
  const undoNode = () => document.querySelector('#app [data-testid=undo-banner]');
  /* the 3 seconds are up: the Undo toast fades where it is and stays usable while it fades; the Undo state ends with the fade */
  function undoTimeUp() {
    const u = undo;
    if (!u) return;
    const n = undoNode();
    if (!n) return setUndo(null);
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
    if (undo) {
      const n = undoNode(),
        fading = undo.fading;
      setUndo(null);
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
  }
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
