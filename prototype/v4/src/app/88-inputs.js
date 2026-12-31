  /* what a number box cannot hold: a percent in a box that is not a percent box, and a negative number where the value cannot be below zero. Returns null when the text is fine. */
  const UNITSBOX = (p) => p === 'a.add.units' || p === 'x.units' || /^h\.[^.]+\.units$/.test(p);
  const NEGOK = (p) => /\.(growth|gain|raise)$/.test(p) || p === 'g.appr';
  /* D4-21: a percent typed in a dollar box is ACCEPTED: it becomes dollars of that field's natural base (E.pctToDollars: the data-driven map of field -> base), a snapshot taken now. null = this box holds no percent (or is not a dollar box). */
  function pctCtx(p) {
    const m = /^([a-z])\.([^.]+)\.([^.]+)$/.exec(p || '') || /^(x)\.([^.]+)$/.exec(p || '') || [],
      ph = (k) => {
        const n = document.querySelector('#app input[data-p="a.add.' + k + '"]');
        return n ? parseFloat(String(n.placeholder).replace(/[^0-9.]/g, '')) : NaN;
      };
    if (m[1] === 'h') {
      const h = H(m[2]);
      return h ? { price: h.price, rent: h.type === 'business' ? E.revOf(h) : h.rent, units: E.unitsOf(h) } : {};
    }
    if (m[1] === 'a') {
      const AF = UI.addF || {};
      return { price: AF.price > 0 ? AF.price : ph('price'), rent: AF.rent > 0 ? AF.rent : ph('rent') };
    }
    if (m[1] === 'x') return exEdit && exEdit.draft ? { price: exEdit.draft.price, rent: exEdit.draft.rent } : {};
    if (m[1] === 'v') {
      const v = vehById(m[2]);
      return v ? { price: v.price } : {};
    }
    if (m[1] === 'j') {
      const j = S.p.jobs.find((q) => q.id === m[2]);
      return j ? { wage: j.wage } : {};
    }
    return {};
  }
  const pctOf = (el) =>
    el && el.dataset && el.dataset.pre === '$' && el.dataset.suf !== '%' && /%/.test(String(el.value))
      ? E.pctToDollars(el.dataset.p, el.value, pctCtx(el.dataset.p))
      : null;
  function boxBad(el, c) {
    const t = String(el.value),
      pct = /%/.test(t) && el.dataset.suf !== '%',
      pr = pctOf(el);
    if (pct && !(pr && pr.ok))
      return pr
        ? { live: pr.live, end: pr.end }
        : { live: 'No % in this box', end: 'No % in this box, kept' };
    const v = pr ? pr.v : c.kind === 'plain' ? parseFloat(t.replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
    if (UNITSBOX(el.dataset.p) && isFinite(v) && (v !== Math.round(v) || v < 2 || v > 500))
      return {
        live: 'Use a whole number, 2 to 500',
        end: 'Use 2 to 500, kept',
      }; /* the unit count: a whole number from 2 to 500 */
    if (/^x\./.test(el.dataset.p) && exEdit && isFinite(v)) {
      const sh = E.exampleShipped(exEdit.id),
        q = sh && E.exCheck(sh.cat, el.dataset.p.slice(2), v);
      if (q && !q.ok) return { live: q.msg, end: q.msg + ', kept' };
    } /* the example editor's own ranges */
    const pj = /^j\.([^.]+)\.(start|end)([YM])$/.exec(el.dataset.p || ''),
      jj = pj && S.p.jobs.find((q) => q.id === pj[1]);
    if (pj && jj && isFinite(v)) {
      const mv = jobYMOffset(jj, pj[2] + pj[3], t);
      if (mv === undefined) return { live: pj[3] === 'M' ? 'Month is 1 to 12' : 'Use a year like 2027', end: (pj[3] === 'M' ? 'Month is 1 to 12' : 'Use a year like 2027') + ', kept' };
      const rj = mv === null ? null : E.rangeCheck(S, 'j.' + pj[1] + '.' + pj[2], mv);
      if (rj) return { live: rj, end: rj + ', kept' };
    } /* the year / month boxes of a job: a real month, and a job that ends after it starts */
    const rg = isFinite(v) && !pj ? E.rangeCheck(S, el.dataset.p, v) : null;
    if (rg) return { live: rg, end: rg + ', kept' }; /* the allowed ranges (percent boxes 0-100, rates not negative, a job ends after it starts) live in E.rangeCheck */
    if (v < 0 && !NEGOK(el.dataset.p)) return { live: "Can't be negative", end: "Can't be negative, kept" };
    /* A1: a down payment can never be more than the price (or more than 100%): the box says so while you type and keeps the old value */
    const mDp = /^h\.([^.]+)\.(down|dp)$/.exec(el.dataset.p || '');
    if (mDp && isFinite(v)) {
      const hd = H(mDp[1]);
      if (mDp[2] === 'down' && hd && v > (+hd.price || 0) + 0.5)
        return { live: "Can't be more than the price", end: "Can't be more than the price, kept" };
      if (mDp[2] === 'dp' && v > 100) return { live: "Can't be more than 100%", end: "Can't be more than 100%, kept" };
    }
    return null;
  }
  /* A1: would this number turn a named loan option (FHA, Conventional ...) into Custom? Returns the loan, or null. Same figures as the loan's own = no change. */
  const loanFlip = (p, v) => {
    const m = /^h\.([^.]+)\.(dp|down|rate|termY)$/.exec(p || '');
    if (!m || !isFinite(v)) return null;
    const h = H(m[1]),
      lo = h && h.loanId && h.loanId !== 'custom' ? E.loanById(h.loanId) : null;
    if (!lo) return null;
    const nv = m[2] === 'down' ? ((+h.price || 0) > 0 ? (v / h.price) * 100 : NaN) : m[2] === 'termY' ? v * 12 : v,
      cur = m[2] === 'termY' ? lo.term : m[2] === 'rate' ? lo.rate : lo.dp;
    return !isFinite(nv) || Math.abs(nv - cur) < 0.005 ? null : lo;
  };
  /* a box where blank is a real answer (no end date, estimate the tax): everywhere else a blank box is not a value */
  const EMPTYOK = (p) =>
    /^j\.[^.]+\.(end|tax|endY|endM)$/.test(p) ||
    /^p\.(portfolioTaxPct|salesTaxPct)$/.test(p) ||
    /^h\.[^.]+\.(refiRate|refiTermY|mgmtPct|managerPct|jobPay|comp|cushion|vaStart|vaMonths)$/.test(p) ||
    /^v\.[^.]+\.(dep|miles)$/.test(p) ||
    /^a\.add\.(price|rent|job|mgr|dp|closing|rehab)$/.test(p);
  /* whole-month boxes (dates counted in months from today, months already paid, ...): rounded to a whole number and capped at 600 months (or the plan length + 10 years when that is longer), with a 'Rounded / Capped' note */
  const MONTHSBOX = (p) =>
    /^h\.[^.]+\.(buyIn|wait|paid|mat|payoff|capexMonths|exitMonth|vaStart|vaMonths)$/.test(p) ||
    p === 'x.capexMonths' ||
    /^[oc]\.[^.]+\.month$/.test(p) ||
    /^j\.[^.]+\.(end|start)$/.test(p);
  const POSBOX = (p) =>
    /^h\.[^.]+\.pos$/.test(
      p,
    ); /* the buy position: a whole number from 1 to the number of planned assets, moved on blur / Enter */
  const monthsCap = () => Math.max(600, Math.round((S.g.planYears || 20) * 12) + 120);
  let pendT = null;
  const clearHintDom = () => {
    clearTimeout(hintTimer);
    calcHint = null;
    document.querySelectorAll('#app .chint').forEach((n) => n.remove());
  };
  /* what a box shows when it is at rest: the number without %, $ or typed math; thousands grouped in dollar-style boxes */
  const fmtBox = (el, v, was) => {
    const dd = /\.dp$/.test(el.dataset.p || '') ? 2 : 4; /* A1: the down payment % shows at most 2 decimals (the exact value stays stored) */
    const t = (Math.round(v * Math.pow(10, dd)) / Math.pow(10, dd)).toLocaleString('en-US', {
      maximumFractionDigits: dd,
      useGrouping: el.dataset.suf !== '%' && (el.dataset.pre === '$' || /,/.test(was || '')),
    });
    return t;
  };
  const boxNum = (el, c) =>
    pctOf(el) && pctOf(el).ok ? pctOf(el).v : c.kind === 'plain' ? parseFloat(String(el.value).replace(/[,$%\s]/g, '')) : c.ok ? c.v : NaN;
  /* commit what is in the box right now, only if it is a complete valid entry for this box (never a prefix of something that turns out invalid) */
  /* leaving the down payment $ or % box: the other one of the pair shows the new value right now (same formats as the asset page), without waiting for the deferred render */
  const syncDownPair = (p, from) => {
    const m = /^h\.([^.]+)\.(dp|down)$/.exec(p || ''),
      h = m && H(m[1]);
    if (!h) return;
    const box = (k) => app.querySelector('input[data-p="h.' + m[1] + '.' + k + '"]');
    const dp = box('dp'),
      dn = box('down');
    if (dp && dp !== from) dp.value = String(Math.round(h.dp * 100) / 100);
    if (dn && dn !== from) dn.value = grp(E.downAmt(h));
  };
  const liveCommit = (el, quiet) => {
    const p = el.dataset.p,
      c = evalBox(el);
    if (boxBad(el, c)) return false;
    let ok = false;
    const pr = pctOf(el);
    if (pr && pr.ok) ok = setField(p, String(pr.v)); /* the dollars are stored, never the percent */
    else if (c.kind === 'plain') ok = setField(p, el.value);
    else if (c.ok) ok = setField(p, String(c.v));
    if (ok) {
      save();
      if (!quiet) render();
    }
    return ok;
  };
  app.addEventListener('input', (e) => {
    const d = e.target.dataset;
    if (d.bugdesc !== undefined) {
      bugDesc = e.target.value.slice(0, 500);
      return;
    }
    if (d.savedName !== undefined) {
      saveName = e.target.value;
      return;
    }
    if (d.renamedName !== undefined) {
      renameName = e.target.value;
      return;
    }
    const p = d.p;
    if (!p) return;
    if (d.num !== undefined) {
      /* a number box: the answer to complete math shows as a hint ('= 1,950'); half-typed or invalid math (650*, 5/0, 5%) changes nothing at all. The value itself lands only on blur / Enter. */
      const c = evalBox(e.target),
        bd = boxBad(e.target, c);
      clearTimeout(hintTimer);
      clearTimeout(pendT);
      if (bd) {
        calcHint = { p, text: bd.live, bad: true };
        placeHint();
        return;
      }
      if (c.kind !== 'plain' && !c.ok) {
        calcHint = { p, text: c.msg || 'Check the math', bad: true };
        placeHint();
        return;
      }
      const flip = loanFlip(p, boxNum(e.target, c)),
        pr = pctOf(e.target),
        base = pr ? pr.live : c.kind === 'plain' ? '' : c.hint || '= ' + c.v.toLocaleString('en-US', { maximumFractionDigits: 4 });
      calcHint =
        base || flip
          ? { p, text: base + (base && flip ? ' · ' : '') + (flip ? 'Loan becomes Custom' : '') }
          : null; /* A1: a change that would turn the named loan into Custom says so before it lands */
      const dh = e.target.closest('label') && e.target.closest('label').querySelector('.dh');
      if (dh) {
        const tv = boxNum(e.target, c);
        if (isFinite(tv) && String(e.target.value).trim() !== '') {
          const mv = Math.min(Math.round(tv), monthsCap());
          dh.textContent = mv <= 0 ? 'today (' + dt(0) + ')' : 'on ' + dt(mv);
        }
      } /* the date under a months box follows what you type (display only) */
      if (
        c.kind === 'plain' &&
        !dh &&
        !pr &&
        !POSBOX(p) &&
        String(e.target.value).trim() !== '' &&
        isFinite(boxNum(e.target, c)) &&
        !flip
      ) {
        const el = e.target;
        pendT = setTimeout(() => {
          if (document.activeElement === el && el.dataset.p === p && setField(p, el.value)) {
            if (editGood && editGood.p === p) editGood.landed = true; /* part of what you type is stored now: a refused entry has to put the old value back */
            save();
            render();
          }
        }, 700);
      } /* a plain number you stop typing for a moment lands by itself so the calculated boxes beside it (down payment $, loan amount, ratios) always match what the box shows; math (650*3, 5/0) and % never land until you leave the box */
      placeHint();
      return;
    } /* nothing is committed while you type: the value lands when you leave the box or press Enter, so a half-typed prefix ('5' of '5/0') can never become the live number */
    txtInput(e.target);
  }); /* free text (names): nothing is redrawn while you type, so the keyboard's autocorrect and predictions keep working and typing stays fast */
  /* A name box keeps the SAME element while you type. The text is saved after a short pause and the page is redrawn only when you leave the box (blur / Enter / Back / another tap / leaving the app); Escape puts the old name back. */
  let txt = null,
    txtT = 0;
  const TXT_IDLE = 800;
  function txtInput(el) {
    const p = el.dataset.p;
    if (!txt || txt.el !== el) {
      flushText();
      txt = {
        p,
        el,
        orig: el._orig != null ? el._orig : el.defaultValue,
        val: el.value,
        saved: true,
        dirty: false,
      };
    }
    txt.val = el.value;
    txt.saved = false;
    clearTimeout(txtT);
    txtT = setTimeout(() => {
      if (txt && !txt.saved) {
        txt.saved = true;
        if (setField(txt.p, txt.val)) {
          txt.dirty = true;
          save();
        }
      }
    }, TXT_IDLE);
  }
  function flushText(draw) {
    clearTimeout(txtT);
    const t = txt;
    txt = null;
    if (!t) return false;
    let ch = t.dirty;
    if (!t.saved) {
      if (setField(t.p, t.val)) {
        ch = true;
        save();
      }
    }
    if (ch && draw) render();
    return ch;
  }
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.tagName === 'INPUT' && el.dataset && el.dataset.p && el.dataset.num === undefined)
      el._orig = el.value;
  });
  app.addEventListener('focusout', (e) => {
    const el = e.target;
    if (inRender || !txt || txt.el !== el) return;
    const nxt = e.relatedTarget;
    flushText(false);
    if (nxt && !(nxt.dataset && nxt.dataset.p)) deferRender();
    else if (nxt) setTimeout(render, 0);
    else render();
  });
  app.addEventListener('keydown', (e) => {
    const el = e.target;
    if (
      e.key !== 'Escape' ||
      !el ||
      el.tagName !== 'INPUT' ||
      !el.dataset ||
      !el.dataset.p ||
      el.dataset.num !== undefined
    )
      return;
    const o = el._orig;
    if (o == null) return;
    e.preventDefault();
    const t = txt && txt.el === el ? txt : null;
    clearTimeout(txtT);
    txt = null;
    el.value = o;
    if (t) {
      setField(t.p, o);
      save();
    }
    el.blur();
    if (t) render();
  });
  window.addEventListener('pagehide', () => flushText(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushText(false);
  });
  /* section headers are role=button divs, so Enter and Space must open them like a real button */
  app.addEventListener('keydown', (e) => {
    const cs = e.target.closest && e.target.closest('[data-coll][role=button]');
    if (cs && cs === e.target && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      cs.click();
    }
  });
  app.addEventListener('keydown', (e) => {
    const tb = e.target.closest && e.target.closest('[data-page]');
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const i = PAGES.indexOf(page) + (e.key === 'ArrowRight' ? 1 : -1);
      if (i >= 0 && i < PAGES.length) {
        showPage(PAGES[i]);
        const n = app.querySelector('[data-page="' + PAGES[i] + '"]');
        if (n) n.focus();
      }
    }
  });
  app.addEventListener('pointermove', nwHover);
  app.addEventListener('pointerdown', nwHover);
  document.addEventListener(
    'pointerdown',
    (e) => {
      const tp = document.getElementById('nwtip');
      if (tp && !tp.hidden && !(e.target.closest && e.target.closest('svg.nw'))) nwHide();
    },
    true,
  ); /* D1: a tap or click anywhere else dismisses the chart readout */
  app.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
  });
  /* leaving a number box that holds math: the box shows the answer. A half-typed or invalid expression goes back to the last valid value and says so for a moment ("Kept $3,600"). */
  /* A1: tapping or tabbing into a number box selects its whole value, so typing REPLACES it (never appends to the old digits). The mouse-up that ends the tap would drop the selection, so it is cancelled once; a second tap places the cursor as usual. */
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!(el.tagName === 'INPUT' && el.dataset && el.dataset.num !== undefined && !el.readOnly)) return;
    el._selUp = true;
    try {
      el.select();
    } catch (x) {}
    setTimeout(() => {
      if (el._selUp && document.activeElement === el)
        try {
          el.setSelectionRange(0, el.value.length);
        } catch (x) {}
    }, 0);
  });
  app.addEventListener(
    'mouseup',
    (e) => {
      if (e.target && e.target._selUp) {
        e.preventDefault();
        e.target._selUp = false;
      }
    },
    true,
  );
  app.addEventListener('keydown', (e) => {
    if (e.target && e.target._selUp) e.target._selUp = false;
  });
  app.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.num !== undefined && el.tagName === 'INPUT') {
      if (inRender && editGood && editGood.p === el.dataset.p) return;
      editGood = { p: el.dataset.p, text: el.value, landed: false };
    }
  }); /* editGood = the value the box had when you tapped into it; a re-render that gives the box its focus back never overwrites it with half-typed text */
  let clickRender = false; /* a state change made as you leave a box for a button is drawn after that tap's click, so the tap is never swallowed */
  const deferRender = () => {
    if (clickRender) return;
    clickRender = true;
    const go = () => {
      if (!clickRender) return;
      clickRender = false;
      document.removeEventListener('click', go);
      setTimeout(render, 0);
    };
    document.addEventListener('click', go);
    setTimeout(go, 1500);
  };
  app.addEventListener('focusout', (e) => {
    const el = e.target;
    if (!(el.dataset && el.dataset.num !== undefined && el.tagName === 'INPUT') || inRender) return;
    clearTimeout(pendT);
    const p = el.dataset.p,
      nxt = e.relatedTarget,
      nxtP = !!(nxt && nxt.dataset && nxt.dataset.p),
      c = evalBox(el),
      bd = boxBad(el, c),
      blank = String(el.value).trim() === '',
      n = boxNum(el, c);
    const fix =
      (blank && !EMPTYOK(p)) || (c.kind === 'expr' && !c.ok) || (c.kind === 'plain' && !blank && isNaN(n))
        ? 'Kept'
        : bd
          ? bd.end
          : null;
    if (fix) {
      /* back to what the box held when you started (always the stored value it showed then, never a blank or half-typed text): the value, the data and every total */
      const orig = editGood && editGood.p === p ? editGood.text : '';
      if (editGood && editGood.p === p && editGood.landed) setField(p, orig); /* E-SEP1-4: with nothing landed from this box the stored value is still the right one, and the text it showed when you tapped it can be older than it (the price beside it just changed) */
      save();
      el.value = orig;
      showNote(
        p,
        fix +
          ' ' +
          (String(orig).trim() === '' ? 'blank' : (el.dataset.pre || '') + orig + (el.dataset.suf || '')),
      );
      if (nxtP) setTimeout(render, 0);
      else if (nxt) deferRender();
      else render();
      return;
    }
    let mnote = null,
      n2 = n;
    if (!blank && POSBOX(p) && isFinite(n)) {
      const cnt = E.plannedIds(S).length,
        rn = Math.round(n),
        q = Math.max(1, Math.min(cnt, rn));
      n2 = q;
      mnote = q !== n ? (q !== rn ? 'Moved to ' + q + ' (1 to ' + cnt + ')' : 'Rounded to ' + q) : null;
      if (n2 !== n) el.value = String(n2);
    }
    if (!blank && MONTHSBOX(p) && isFinite(n)) {
      const cp = monthsCap(),
        rn = Math.round(n);
      n2 = Math.min(cp, rn);
      if (n2 > cp) n2 = cp;
      mnote = n > cp ? 'Capped at ' + cp + ' months' : rn !== n ? 'Rounded to ' + rn + ' months' : null;
      if (n2 !== n) {
        el.value = String(n2);
      }
    }
    /* INT5 (E-INT5-1): a cash-out's 'New loan vs value' is kept within 1 to 95%, and a business within Settings > Max loan vs value (business): the box shows the value used and says why */
    const coM = !blank && isFinite(n) && /^h\.([^.]+)\.coLtv$/.exec(p),
      coH = coM && H(coM[1]);
    if (coH && coH.cashOut) {
      const cap = E.coCapOf(S, coH),
        hi = Math.min(95, cap),
        q = Math.min(hi, Math.max(1, n));
      if (q !== n) {
        n2 = q;
        el.value = String(q);
        mnote = n > hi ? (cap < 95 ? 'Set to ' + q + '%: a business can borrow at most ' + q + '% of its value (Settings: Max loan vs value (business))' : 'Set to ' + q + '%, the most a cash-out can borrow') : 'Set to ' + q + '%, the least a cash-out can borrow';
      }
    }
    const prc = pctOf(el);
    const had = !!calcHint || !!document.querySelector('#app .chint'),
      flipLo = blank ? null : loanFlip(p, n2);
    clearHintDom();
    const changed = liveCommit(el, true),
      txt = blank ? '' : fmtBox(el, n2, editGood && editGood.p === p ? editGood.text : '');
    if (mnote) showNote(p, mnote, !!coH);
    if (changed && prc && prc.ok) showNote(p, prc.note + (flipLo ? ' Loan is now Custom.' : ''), true);
    else if (changed && flipLo) showNote(p, 'Loan is now Custom');
    if (el.value !== txt) el.value = txt;
    if (changed) syncDownPair(p, el); /* the down payment % and the down $ boxes follow at once when you leave either one, never 0.3 to 2 s later via the deferred render */
    if (nxtP) {
      if (changed || had) setTimeout(render, 0);
    } else if (nxt) {
      if (changed) deferRender();
    } else if (changed || had) render();
  });
  app.addEventListener('focusout', (e) => {
    if (e.target.dataset && e.target.dataset.p && e.target.tagName === 'INPUT' && !e.relatedTarget)
      setTimeout(() => {
        const a = document.activeElement;
        if (!(a && a.dataset && (a.dataset.p || a.dataset.sel))) render();
      }, 0);
  });
  app.addEventListener('change', (e) => {
    if (e.target.dataset.vtype !== undefined) {
      const v = vehById(e.target.dataset.vtype);
      if (v) {
        const was = E.vehType(v.type).label;
        v.type = E.vehType(e.target.value).k;
        v.kind = ''; /* the kind choice belongs to the type: back to its default */
        Object.assign(v, E.vehClean(v));
        if (v.name === was) v.name = E.vehType(v.type).label; /* a name you typed is never replaced */
        vehSave();
        render();
      }
      return;
    }
    if (e.target.dataset.nwyear !== undefined) {
      NWPICK = Math.round(+e.target.value) || null; /* a year outside the plan is not found in the list and falls back to the default */
      { const L = E.nwYearList(PLAN(S), nwBase()); if (NWPICK != null) NWPICK = Math.max(L[0], Math.min(L[L.length - 1], NWPICK)); }
      render();
      return;
    }
    if (e.target.dataset.nwrule !== undefined) {
      NWR.rule = NWRULES.some((x) => x[0] === e.target.value) ? e.target.value : 'now';
      NWPICK = null; /* a new rule applies at once */
      nwSaveRule();
      render();
      return;
    }
    if (e.target.dataset.nwn !== undefined) {
      NWR.n = Math.max(0, Math.min(99, Math.round(+e.target.value) || 0));
      NWPICK = null;
      nwSaveRule();
      render();
      return;
    }
    if (e.target.dataset.fyear !== undefined) {
      const y = Math.round(+e.target.value),
        last = Math.max(1, Math.round(S.g.planYears || 20));
      UI.futureYear = y >= 1 && y < last ? y : null; /* the last year is the default: stored as null */
      save();
      render();
      return;
    }
    if (e.target.dataset.exloan !== undefined && exEdit) {
      const r2 = E.exDraftSet(E.exampleShipped(exEdit.id), exEdit.draft, 'loanId', e.target.value);
      if (r2.ok) exEdit.draft = r2.draft;
      render();
      return;
    }
    if (e.target.dataset.dscrbasis !== undefined) {
      S.g.dscrBasis = e.target.value === 'noi' ? 'noi' : 'lender';
      save();
      render();
      return;
    }
    const stt = e.target.dataset.state;
    if (stt) {
      const h = H(stt);
      if (h) {
        h.state = String(e.target.value || '').toUpperCase().slice(0, 2);
        h.taxAuto = !!h.state; /* A7: picking a state makes tax and insurance follow it until you type your own */
        h.insAuto = !!h.state;
        E.applyStateDefaults(h);
      }
      save();
      render();
      return;
    }
    const ln = e.target.dataset.loan;
    if (ln) {
      const h = H(ln);
      if (e.target.value === 'custom') E.applyLoan(h, 'custom');
      else E.applyLoan(h, e.target.value);
      save();
      render();
      return;
    }
    if (e.target.dataset.addmovein !== undefined) {
      const v0 = String(e.target.value || '');
      UI.addF = UI.addF || {};
      if (v0 === '') delete UI.addF.movein;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v0) && isFinite(Date.parse(v0)) && v0 <= isoToday()) UI.addF.movein = v0;
      return;
    } /* the Add screen's bought / move-in date draft (something you own) */
    const bo = e.target.dataset.bought;
    if (bo) {
      const hh = H(bo),
        v0 = String(e.target.value || '');
      if (hh && hh.status === 'owned') {
        /* DATE1: a day from 1900 to today (E.dateOk); anything else is not saved and the page says so */
        const ok = v0 === '' || E.dateOk(v0, isoToday());
        UI.boughtBad = ok ? null : bo;
        if (ok) {
          const snap = JSON.stringify(S),
            was = hh.boughtOn;
          hh.boughtOn = v0 || null;
          if (was !== hh.boughtOn) setUndo({ text: (hh.addr || 'Asset') + ': bought on ' + (hh.boughtOn || 'not recorded') + '. No money moved.', label: hh.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
          save();
        }
        render();
      }
      return;
    }
    const vb = e.target.dataset.vbought;
    if (vb) {
      vehBought(vb, String(e.target.value || '')); /* DATE1: a vehicle's bought-on day */
      return;
    }
    const mg = e.target.dataset.merge;
    if (mg) {
      H(mg).mergeInto = e.target.value;
      save();
      render();
      return;
    }
    if (e.target.dataset.listingFile !== undefined && e.target.files[0]) {
      impName = e.target.files[0].name;
      const rd = new FileReader();
      rd.onload = () => readListing(String(rd.result));
      rd.readAsText(e.target.files[0]);
      return;
    }
    if (e.target.id === 'imp' && e.target.files[0]) {
      const rd = new FileReader();
      rd.onload = () => stageBackup(String(rd.result));
      rd.readAsText(e.target.files[0]);
    }
  });
