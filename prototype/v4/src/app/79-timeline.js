  /* ---------- TL1: the Timeline page (#timeline). Boxes by year, three lines per box, labels, a year column with cash flow and net worth, a pane for the picked asset with what-if controls. Every figure comes from the plan the engine built; the pure model is data/timeline.js (RepTimeline). Selection, what-ifs and the Lines/Details switch are never saved. A what-if changes a COPY of the portfolio, never the real one. Moving a box (drag, or Alt + arrow) sets the asset's real "Not before (months)" like typing it. ---------- */
  const TLS = { sel: null, year: null, pane: 0, wi: {}, tip: null, rf: { ltv: 75, season: 6, rate: null, reinvest: true }, br: false };
  const TL_WI = [
    { k: 'buyIn', label: 'Not before (months)', min: 0, max: 240, step: 1 },
    { k: 'rent', label: 'Rent a month', min: 0, max: 20000, step: 25 },
    { k: 'rate', label: 'Loan rate %', min: 0, max: 15, step: 0.125 },
    { k: 'dp', label: 'Down payment %', min: 0, max: 100, step: 1 },
    { k: 'extra', label: 'Extra loan payment a month', min: 0, max: 5000, step: 25 },
  ];
  const TL_FOLDH = 26;
  const tlPhone = () => window.innerWidth < 700;
  const tlClone = (over) => {
    const C = E.cloneS(SP()); /* SEP1: the Timeline is the planned portfolio's */
    C.houses.forEach((h) => Object.assign(h, over[h.id] || {}));
    return C;
  };
  const tlWhatIf = () => Object.keys(TLS.wi).some((id) => Object.keys(TLS.wi[id]).length);
  /* A5: the Timeline never schedules a planned asset the Plan marks 'no' (Not possible / lender rule not met): they are listed as not scheduled */
  const tlBlocked = (Sx, plx) => {
    const o = {};
    try {
      const F = E.feasible(Sx, plx.raw || plx, null);
      Object.keys(F.assets).forEach((id) => {
        if (F.assets[id].verdict === 'no') o[id] = 1;
      });
    } catch (e) {}
    return o;
  };
  /* D4-13: the Timeline and its net worth chart run ten years past the end of the plan, on the engine's own longer plan (E.planWide: same months, same figures, ten more years). Kept for the last two inputs so a redraw does not recompute it. */
  const TLX = { k: [], v: [] };
  const tlWide = (Sx, pl) => {
    const key = UI.unit + '|' + FY(Sx) + '|' + JSON.stringify([Sx.houses, Sx.g, Sx.p, Sx.veh, Sx.realx]),
      i = TLX.k.indexOf(key);
    if (i >= 0) return TLX.v[i];
    const w = E.planWide(Sx, UI.unit, FY(S) * 12, pl);
    TLX.k.push(key);
    TLX.v.push(w);
    if (TLX.k.length > 2) {
      TLX.k.shift();
      TLX.v.shift();
    }
    return w;
  };
  const tlModel = () => {
    const C = tlWhatIf() ? tlClone(TLS.wi) : SP(),
      pl = tlWhatIf() ? E.planIn(C, UI.unit, FY(S) * 12) : PLANX(C);
    const M = RepTimeline.model(C, pl, TODAY0, tlBlocked(C, pl), tlWide(C, pl));
    M.pl = pl; /* the plan behind these figures (what-ifs included): the pane's loan payment comes from it */
    M.wide = tlWide(C, pl); /* the longer plan behind the net worth chart and the last ten years */
    return M;
  };
  const tlBase = () => {
    const C = SP(),
      pl = PLANX(C);
    return RepTimeline.model(C, pl, TODAY0, tlBlocked(C, pl), tlWide(C, pl));
  };
  const tlName = (r) => esc(r.name);
  /* TLE1: the name a Timeline box shows: an address with its city and state ('704 Lost Creek Cir, Stone Mountain, GA 30088') shows its street part; the full name is in the box's title and the pane */
  const tlShort = (r) => {
    const n = String(r.name || ''),
      c = n.indexOf(',');
    return c >= 6 ? n.slice(0, c) : n;
  };
  const tlWhen = (r) => (r.owned ? 'Owned' : r.buyMo === null ? '' : MON[r.buyMo] + ' ' + r.buyYear);
  const tlTip = (t, x) => {
    TLS.tips.push([t, x]);
    return ' data-tl-tip="' + (TLS.tips.length - 1) + '"';
  };
  TLS.tips = [];
  const tlUnits = (M) => M.units.filter((u) => u.ids.every((id) => M.assets[id].buyYear !== null));
  /* can the asset be bought in year Y? Try it on a copy: the engine decides. */
  function tlTry(id, y) {
    const c = RepTimeline.clock(TODAY0),
      n = Math.max(0, c.indexOf(y, 0)),
      C = tlClone(Object.assign({}, TLS.wi, { [id]: Object.assign({}, TLS.wi[id] || {}, { buyIn: n, buyFix: false }) })),
      pl2 = E.planIn(C, UI.unit, FY(S) * 12),
      M = RepTimeline.model(C, pl2, TODAY0, tlBlocked(C, pl2)),
      r = M.assets[id],
      m = pl2 && pl2.purchase ? pl2.purchase[id] : undefined;
    return { ok: !!r && r.buyYear === y, got: r ? r.buyYear : null, n, m: isFinite(m) ? m : n }; /* m = the month the plan can buy it in that year: a drop pins it there (E-DATE1-10) */
  }
  function tlToast(m) {
    let t = document.getElementById('tl-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'tl-toast';
      t.className = 'toast tl-toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'tl-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* D4-12: where every box sits now (by asset), so the boxes can glide from there to their new place after a drop re-flows the plan around the dropped one */
  const tlBoxPos = () => {
    const o = {};
    document.querySelectorAll('.tlp .box[data-tl-sel]').forEach((b) => {
      o[b.dataset.tlSel] = { l: parseFloat(b.style.left) || 0, t: parseFloat(b.style.top) || 0 };
    });
    return o;
  };
  function tlGlide(was) {
    let calm = false;
    try {
      calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {}
    if (calm) return;
    const mv = [];
    document.querySelectorAll('.tlp .box[data-tl-sel]').forEach((b) => {
      const o = was[b.dataset.tlSel],
        dx = o ? o.l - (parseFloat(b.style.left) || 0) : 0,
        dy = o ? o.t - (parseFloat(b.style.top) || 0) : 0;
      if (dx || dy) mv.push([b, dx, dy]);
    });
    if (!mv.length) return;
    mv.forEach(([b, dx, dy]) => {
      b.classList.add('flip0');
      b.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    void document.body.offsetHeight; /* the start position is painted without a glide, then the glide to the real place */
    mv.forEach(([b]) => {
      b.classList.remove('flip0');
      b.style.transform = '';
    });
  }
  function tlMove(id, y) {
    const h = H(id),
      M = tlBase(),
      v = tlTry(id, y);
    if (!h || h.status === 'owned') return;
    if (!v.ok) {
      tlToast((h.addr || 'This asset') + ' cannot be bought in ' + y + (v.got ? '; the earliest the plan allows near then is ' + v.got + '.' : ': the trust cannot fund it.'));
      return;
    }
    h.buyIn = v.m;
    h.buyFix = true; /* E-DATE1-10: a drop is the user's buy date: the plan buys on it */
    h.buyYm = E.ymAt(isoToday(), v.m); /* PIN1: kept as its calendar month, so it does not drift */
    h.buyPin = h.buyYm; /* E-SEP1-6: pinned in a version that copies to Real when the month comes */
    save();
    TLS.sel = id;
    const was = tlBoxPos();
    render();
    tlGlide(was);
    tlToast((h.addr || 'Asset') + ' moved to ' + dtm(v.m) + '. The plan buys on this date.'); /* E-RV7-4: a drop pins month v.m (buyFix), so the note names that month, not 'not before' */
  }
  /* labels: placed on the picked box's lines, dropped when they would cover a box or another label */
  function tlLabels(M, pos, U, sel, geo) {
    const rects = [],
      out = [];
    if (geo.boxes) geo.boxes.forEach((b) => rects.push(b)); /* TLE1: every drawn box, at its own width */
    else U.forEach((u, i) => rects.push({ x: pos[i].x, y: geo.top(u.year), w: geo.boxW, h: geo.rhY(u.year) }));
    const place = (cls, x, y, txt, tipHtml) => {
      const w = txt.replace(/<[^>]*>/g, '').length * 7 + 18;
      for (const x0 of [x, x - w - 20, x + 40]) {
        if (x0 < 2 || x0 + w > geo.lim) continue;
        if (rects.some((b) => x0 < b.x + b.w && x0 + w > b.x && y < b.y + b.h && y + 22 > b.y)) continue;
        rects.push({ x: x0, y, w, h: 22 });
        out.push(`<button type="button" class="lbl ${cls}" style="left:${x0}px;top:${y}px"${tipHtml}>${txt}</button>`);
        return;
      }
    };
    const iu = U.findIndex((u) => u.ids.indexOf(sel) >= 0);
    if (iu < 0) return '';
    const u = U[iu],
      p = pos[iu],
      r = M.assets[sel],
      c = RepTimeline.clock(TODAY0);
    p.L.forEach((l) => {
      const lx = p.x + geo.off[l.k],
        yc = (yy) => geo.top(yy) + geo.rhY(yy) / 2 - 11;
      if (l.cf) {
        for (let yy = l.from; yy <= l.to; yy++)
          if ((yy - l.from) % 5 === 0 || yy === l.to) {
            const cm = r.cfM[yy] || 0;
            place('c3', lx + 8, yc(yy), '<span class="' + cfc(cm) + '">' + (cm < 0 ? '▼ −' : '▲ +') + $k(Math.abs(cm)) + '/mo</span>', tlTip('Cash flow, ' + yy, esc(r.name) + (cm < 0 ? ' loses ' : ' brings in ') + $f(Math.abs(cm)) + ' a month in ' + yy + ', after every cost and the loan payment.'));
          }
      } else if (l.k === 0 && !l.off) {
        place('c1', lx + 10, geo.top(l.to) + geo.rhY(l.to) / 2 - 11, '✔ Paid off ' + l.to, tlTip('Paid off, ' + l.to, esc(r.name) + '’s loan reaches $0 in ' + l.to + '. The loan payment stops and cash flow rises.'));
      } else if (l.k === 1) {
        const nx = r.nextId ? M.assets[r.nextId] : null;
        if (nx) place('c2', lx + 10, geo.top(l.to) + geo.rhY(l.to) / 2 - 11, '➜ Can buy ' + nx.name.slice(0, 18), tlTip('Can buy ' + nx.name, 'By ' + l.to + ', the trust (borrowing room plus cash from every asset before it) can pay for the next buy.'));
        else
          for (let yy = l.from + 1; yy <= l.to; yy += 5) {
            const room = PLAN(S).poolAt(Math.min(PLAN(S).T, c.endOf(yy))).room;
            if (room >= 1000) place('c2 po', lx + 10, yc(yy), 'Pull out ' + $k(room), tlTip('Pull out, ' + yy, 'In ' + yy + ', the trust has about ' + $f(room) + ' of borrowing room across every asset it holds (a cash-out refinance or a draw on the line could free it).'));
          }
      }
    });
    return out.join('');
  }
  /* the quick tour: shown on 1 in 10 opens (random per open) unless turned off for good (UI.tlCoachOff, saved with the other settings; storage errors are caught inside save()). ?tl_coach=1 forces it, ?tl_coach=0 never, so tests are deterministic. */
  const tlRoll = () => {
    let q = null;
    try {
      q = new URLSearchParams(location.search).get('tl_coach');
    } catch (e) {}
    return q === '1' ? true : q === '0' ? false : Math.random() < 0.1;
  };
  window.addEventListener('hashchange', () => {
    if (routeOf() !== 'timeline') TLS.opened = false;
  });
  const tlCoachHtml = () =>
    TLS.coach
      ? `<section class="card tlcoach" role="dialog" aria-label="Quick tour" data-testid="tl-coach"><b>Quick tour</b><ol><li>Each box is an asset, placed on the year it is bought.</li><li>Tap a box to see its lines and details. The dashed line is the loan, the hollow line runs until you can buy the next one, the solid line is cash flow.</li><li>Hold a box and drag it up or down to try another buy year. Tap a label or an (i) for what it means.</li></ol><div><button type="button" class="chip" data-tl-coach-ok data-testid="tl-coach-ok">Got it</button><button type="button" class="chip" data-tl-coach-off data-testid="tl-coach-off">Do not show this again</button></div></section>`
      : '';
  function timelinePage() {
    TLS.tips = [];
    if (!TLS.opened) {
      TLS.opened = true;
      TLS.coach = !UI.tlCoachOff && tlRoll();
    }
    const M = tlModel(),
      B = tlBase();
    if (!TLS.sel || !M.assets[TLS.sel] || !M.assets[TLS.sel].funded) TLS.sel = M.order[0] || null;
    const sel = TLS.sel,
      ph = tlPhone(),
      first = M.years[0],
      lastY = M.years[M.years.length - 1],
      wi = tlWhatIf();
    const planned = S.houses.filter((h) => h.status !== 'owned'),
      next = planned.map((h) => M.assets[h.id]).filter((r) => r.funded).sort((a, b) => a.buyMonth - b.buyMonth)[0];
    const hero = M.none
      ? `<h1 class="hero c-hero" data-testid="tl-hero">Nothing on your plan is affordable yet.</h1>`
      : `<h1 class="hero c-hero" data-testid="tl-hero">Cash flow grows from ${$s(first.cfM)}/mo in ${M.Y0} to ${$s(lastY.cfM)}/mo by ${M.show}.</h1>`;
    const sub = `<p class="sub" data-testid="tl-sub">${next ? 'Next buy: ' + tlName(next) + ', ' + mond(next.buyMonth) + '.' : 'No planned buys.'}${M.unfunded.length ? ' ' + M.unfunded.length + (M.unfunded.length === 1 ? ' asset is' : ' assets are') + ' not funded within the plan.' : ''}${wi ? ' <b>What-if on:</b> your portfolio is not changed. <button type="button" class="chip link" data-tl-reset data-testid="tl-reset">Reset what-ifs</button>' : ''}</p>${tlCoachHtml()}`;
    /* ONE scroll only (the page): the board is as wide as its column, never a scroller of its own. Lanes and boxes shrink to fit; many assets share a box per year. */
    const appEl = document.getElementById('app'),
      acs = appEl ? getComputedStyle(appEl) : null,
      appW = appEl ? appEl.clientWidth - parseFloat(acs.paddingLeft) - parseFloat(acs.paddingRight) : window.innerWidth - 40,
      yw = ph ? 136 : 162, /* year button 92 / 118 wide plus its own 44px fold column (TLY1: the fold button never covers the year button or a neighbouring row) */
      avail = Math.max(160, (window.innerWidth >= 900 ? appW - 340 - 14 : appW) - 2 - yw),
      U = tlUnits(M),
      rowH = 44,
      boxW0 = ph ? 96 : 120,
      step = ph ? 62 : 88,
      rows = M.show - M.Y0 + 1,
      FOLD = UI.tlFold || {},
      folded = (y) => !!FOLD[y], /* TLY1: a collapsed year is a thin row (year and its cash flow only); saved per device in UI.tlFold */
      STK = RepTimeline.stackOf(U, folded), /* TLE1: a year with several buys shows one box per asset, stacked, so its row is that many rows tall; collapsing it groups them again */
      rhY = (y) => (folded(y) ? TL_FOLDH : rowH * (STK[y] || 1)),
      tops = [0];
    for (let y = M.Y0; y <= M.show; y++) tops.push(tops[tops.length - 1] + rhY(y));
    const top = (y) => tops[Math.max(0, Math.min(M.show - M.Y0 + 1, y - M.Y0))];
    TLS.lay = { Y0: M.Y0, show: M.show, tops };
    let fullW = 8,
      pu = null;
    U.forEach((u) => {
      if (pu) fullW += pu.year === u.year ? boxW0 + 8 : step;
      pu = u;
    });
    fullW += boxW0 + 8;
    const compact = M.compact || fullW > avail;
    let boxW = boxW0,
      off = ph ? [12, 24, 36] : [14, 28, 42];
    const linesOf = (u, full) => {
      const r = M.assets[u.ids.indexOf(sel) >= 0 ? sel : u.ids[0]],
        f = M.assets[u.ids[0]],
        L = [{ k: 1, from: u.year, to: f.nextId ? Math.min(f.nextYear, M.show) : M.show, cls: 'l2' }];
      if (full) {
        if (r.payoffYear !== null || r.offPlan) L.unshift({ k: 0, from: u.year, to: Math.min(r.payoffYear || M.show, M.show), cls: 'l1', off: r.payoffYear === null || r.payoffYear > M.show });
        L.push({ k: 2, from: u.year, to: M.show, cls: 'l3', cf: r.id });
      }
      return L;
    };
    /* TL1b: a planned asset the plan cannot buy never disappears: it sits in this 'Not affordable yet' section with its price and the reason (the engine's own numbers). When nothing at all is affordable it comes first and says what to change. */
    const unSec = M.unfunded.length
      ? `<section class="card" data-testid="tl-unfunded"><h3>Not affordable yet</h3>${M.none ? '<p class="note" data-testid="tl-unfunded-help">Nothing can be bought yet. To change that: add savings, lower your living costs, or put a cheaper asset first.</p>' : ''}${M.unfunded
          .map((id) => M.assets[id])
          .map((r) => `<div data-testid="tl-unfunded-box" data-id="${esc(r.id)}"><div class="drv"><span>${tlName(r)}</span><span><b>${$f(r.price)}</b></span></div><small class="note">${whyWords(r.why)}</small></div>`)
          .join('')}</section>`
      : '';
    const lanes = [],
      pos = [];
    let x = 8,
      prev = null;
    U.forEach((u, i) => {
      const full = !compact || u.ids.indexOf(sel) >= 0,
        L = linesOf(u, full),
        nu = U[i + 1];
      let end = u.year;
      if (compact && !full && nu) L.forEach((l) => { if (l.k === 1 && l.to >= nu.year) l.to = nu.year > l.from ? nu.year : l.from; });
      L.forEach((l) => { if (l.to > end) end = l.to; });
      if (compact) {
        let li = 0;
        while (li < lanes.length && !(lanes[li] < u.year)) li++;
        lanes[li] = Math.max(end, u.year);
        pos.push({ li, L, full });
      } else {
        if (prev) x += prev.year === u.year ? boxW + 8 : step;
        prev = u;
        pos.push({ x, L, full });
      }
    });
    if (compact) {
      boxW = Math.max(48, Math.min(boxW0, Math.floor((avail - 8) / Math.max(1, lanes.length)) - 8));
      if (boxW < 80) off = [10, 22, 34];
      pos.forEach((p) => (p.x = 8 + p.li * (boxW + 8)));
    }
    const lim = avail;
    let h = `<div class="tlp" data-testid="timeline-page" data-pane="${TLS.pane}"><div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="tl-back">‹</button><h2>Timeline</h2></div>${hero}${sub}${coCapNote()}`;
    h += `<details class="tlkey" data-testid="tl-key"><summary class="chip">Show key</summary><div class="legend c-leg" data-testid="tl-legend"><span><i class="sw2 l1"></i>Loan, until paid off ${infoBtn('tllines')}</span><span><i class="sw2 l2"></i>Until you can buy the next one</span><span><i class="sw2 l3"></i>Cash flow a month, by year</span><span><i class="ptl"></i>Pull out (borrowing room) ${infoBtn('tlpull')}</span><span>⠿ Hold a box and drag up or down to move its buy year ${infoBtn('tldrag')}</span><span><button type="button" class="chip" data-tl-coach-show data-testid="tl-coach-show">Show the quick tour</button></span></div></details>`;
    if (compact) h += '<p class="note c-note" data-testid="tl-compact-note">To fit the screen, only the box you pick shows its loan and cash flow lines. A year with several buys lists each one; collapse the year (▾) to group them.</p>';
    h += `<section class="card" data-testid="tl-networth"><b>Net worth</b>${nwChart(M.wide)}</section>`; /* TT1: the net worth chart sits on the Timeline page too, from the same plan as the boxes (what-ifs included) */
    h += `<div class="tlseg" role="group" aria-label="Show"><button type="button" class="chip${TLS.pane ? '' : ' on'}" data-tl-pane="0" aria-pressed="${!TLS.pane}" data-testid="tl-seg-lines">Lines</button><button type="button" class="chip${TLS.pane ? ' on' : ''}" data-tl-pane="1" aria-pressed="${!!TLS.pane}" data-testid="tl-seg-details">Details</button></div>${M.none ? unSec : ''}<div class="tlsplit"><div class="tlbd">`;
    h += `<div class="board" id="tl-board" data-testid="tl-board"><div class="cgrid" style="grid-template-columns:minmax(0,1fr) ${yw}px"><div class="canvas" style="height:${tops[tops.length - 1]}px">`;
    if (TLS.year !== null && TLS.year >= M.Y0 && TLS.year <= M.show) h += `<div class="rsel" style="top:${top(TLS.year)}px;height:${rhY(TLS.year)}px"></div>`;
    for (let y = M.Y0; y <= M.show; y++) h += `<div class="rhit" data-tl-year="${y}" style="top:${top(y)}px;height:${rhY(y)}px" aria-hidden="true"></div><i class="rdiv" style="top:${top(y + 1) - 1}px"></i>`;
    /* TLE1: every asset gets its own box (a year with several buys stacks them); only a COLLAPSED year shows them as one 'n assets' box, and tapping that box opens the year.
       A box whose name would be cut short grows through free space in its year's row, right first, then left (RepTimeline.boxSpans); its lines still hang from its lane. */
    const BX = [];
    U.forEach((u, i) => {
      const grp = u.ids.length > 1 && folded(u.year);
      (grp ? [u.ids.indexOf(sel) >= 0 ? sel : u.ids[0]] : u.ids).forEach((id, k) => {
        const r = M.assets[id],
          nm = grp ? u.ids.length + ' assets' : tlShort(r),
          tg = grp ? (u.ids.indexOf(sel) >= 0 ? tlShort(r) : '') : r.owned ? '✔ Owned' : '◷ ' + tlWhen(r);
        /* need: the width the name (13px bold, about 8px a letter) and the date (12px, about 7px a letter) want, plus padding and border; need12: the name at 12px (the smallest text the app uses) */
        BX.push({ u, i, id, k, grp, x: pos[i].x, year: u.year, need: Math.max(nm.length * 8, tg.length * 7) + 26, need12: Math.max(nm.length * 7.3, tg.length * 7) + 26 });
      });
    });
    const busy = [];
    U.forEach((u, i) => pos[i].L.forEach((l) => busy.push({ x: pos[i].x + off[l.k], from: u.year + 1, to: l.to })));
    const BS = RepTimeline.boxSpans(BX, busy, { min: boxW, max: ph ? 220 : 260, lo: 0, lim: avail, gap: 8 }),
      bTop = (b) => top(b.year) + b.k * rowH + (ph || folded(b.year) ? 0 : 3);
    U.forEach((u, i) => {
      const p = pos[i],
        isSel = u.ids.indexOf(sel) >= 0,
        dimc = !compact && !isSel ? ' dim' : '';
      h += `<div class="ug" data-ids="${u.ids.map(esc).join(' ')}">`;
      p.L.forEach((l) => {
        const lx = p.x + off[l.k],
          y1 = top(l.from + 1) - 4,
          y2 = Math.max(top(l.to) + rhY(l.to) / 2, y1 + rowH * 0.6);
        if (l.cf) {
          const cr = M.assets[l.cf].cfM;
          let s = l.from,
            neg = (cr[s] || 0) < 0;
          for (let yy = l.from + 1; yy <= l.to + 1; yy++) {
            const n2 = yy <= l.to ? (cr[yy] || 0) < 0 : !neg;
            if (n2 !== neg) {
              const a1 = s === l.from ? y1 : top(s),
                a2 = yy - 1 === l.to ? top(l.to + 1) : top(yy);
              h += `<i class="ln l3${dimc}${neg ? ' neg' : ''}" style="left:${lx}px;top:${a1}px;height:${a2 - a1}px"></i>`;
              s = yy;
              neg = n2;
            }
          }
          return;
        }
        h += `<i class="ln ${l.cls}${dimc}${l.off ? ' off' : ' en'}" style="left:${lx}px;top:${y1}px;height:${y2 - y1 + (l.off ? rhY(l.to) / 2 : 0)}px"></i>`;
      });
      h += '</div>';
      BX.forEach((b, j) => {
        if (b.i !== i) return;
        const r = M.assets[b.id],
          on = b.grp ? isSel : b.id === sel,
          name = b.grp ? u.ids.length + ' assets' : esc(tlShort(r)),
          sm = BS[j].w < b.need ? ' sm' : '', /* the name would be cut at 13px: show it at 12px, which fits most names */
          vtb = b.grp ? null : E.timeLines(S, M.pl || PLAN(S), b.id, dtm) /* VA1: when it can be bought and when the renovations happen */,
          tag = b.grp ? (isSel ? esc(tlShort(M.assets[sel])) : '') : r.owned ? '✔ Owned' : (r.blocked ? '⚠ ' : '◷ ') + tlWhen(r) + (vtb.box ? ' · ' + vtb.box + (vtb.warn ? ' (credit line)' : '') : ''), /* A5: ⚠ = the Plan marks it Not possible; VA1: the renovation months, '(credit line)' when the line pays part of it (the full warning is in the title and the pane) */
          drg = !b.grp && !r.owned ? ' data-tl-drag="1"' : '',
          tip = b.grp ? u.ids.map((id) => M.assets[id].name).join(', ') + '. Tap to show each one.' : r.name + (vtb.reno ? '. ' + vtb.reno : '') + (vtb.warn ? '. ' + vtb.warn : '') + (drg ? '. Hold and drag up or down to change the buy year, or press Alt with the up or down arrow.' : '');
        h += `<button class="box${on ? ' on' : ''}${sm}" data-tl-sel="${esc(b.id)}"${drg}${b.grp ? ` data-tl-open="${u.year}" data-testid="tl-box-group"` : ''} data-testid="tl-box"${folded(u.year) ? ' data-fold="1"' : ''}${!b.grp && r.blocked ? ' data-blocked="1"' : ''} aria-pressed="${on}"${b.grp ? ` aria-label="${u.ids.length} assets bought in ${u.year}. Show each one"` : ''} style="left:${BS[j].x}px;top:${bTop(b)}px;width:${BS[j].w}px;height:${folded(u.year) ? TL_FOLDH - 2 : ph ? rowH : rowH - 6}px" title="${esc(tip)}">${drg ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}<span class="tbn">${name}</span><span class="tbt">${tag}</span></button>`;
      });
    });
    h += tlLabels(M, pos, U, sel, { top, rowH, rhY, boxW, off, lim, boxes: BX.map((b, j) => ({ x: BS[j].x, y: bTop(b), w: BS[j].w, h: folded(b.year) ? TL_FOLDH : rowH })) });
    h += `</div><div class="ycol${ph ? ' sm' : ''}">`;
    M.years.forEach((Y, i) => {
      const dcf = Y.cfM - (B.years[i] ? B.years[i].cfM : Y.cfM),
        chg = wi && Math.abs(dcf) >= 1;
      const fd = folded(Y.year);
      h += `<div class="yw${fd ? ' fd' : ''}" style="height:${rhY(Y.year)}px"><button class="by${Y.year === TLS.year ? ' sel' : ''}${chg ? ' chg' : ''}" data-tl-year="${Y.year}" data-testid="tl-year" aria-label="${Y.year} details: cash flow ${$s(Y.cfM)} a month, net worth ${$f(Y.nw)}${chg ? ', changed by your what-if ' + Math.round(dcf) + ' a month' : ''}"><b class="num">${chg ? '✎ ' : ''}${Y.year}</b><span class="ycf ${cfc(Y.cfM)}">${Math.abs(Y.cfM) >= 1e5 ? (Y.cfM < 0 ? '−' : '+') + $k(Math.abs(Y.cfM)) : $s(Y.cfM)}/mo</span><span class="dl">NW ${$k(Y.nw)}</span></button><button type="button" class="fold" data-tl-fold="${Y.year}" data-testid="tl-fold" aria-expanded="${!fd}" aria-label="${fd ? 'Expand' : 'Collapse'} ${Y.year}">${fd ? '▸' : '▾'}</button></div>`;
    });
    h += '</div></div></div></div>' + tlPane(M, sel) + '</div>' + (M.none ? '' : unSec) + (M.none ? '' : tlBrrrr()) + '</div>';
    return h;
  }
  const tlSlider = (r, w) => {
    const hh = H(r.id),
      cur = TLS.wi[r.id] && TLS.wi[r.id][w.k] !== undefined ? TLS.wi[r.id][w.k] : +hh[w.k] || 0,
      id = 'tlw-' + w.k;
    return `<div class="tlsl"><label for="${id}">${w.label}</label><input type="range" min="${w.min}" max="${w.max}" step="${w.step}" value="${cur}" data-tl-wi="${w.k}" data-tl-lnk="${id}" aria-label="${w.label}"><input id="${id}" class="tlnum" inputmode="decimal" value="${cur}" data-tl-wi="${w.k}" aria-label="${w.label}, type a value"></div>`;
  };
  /* the buy date: a month, then early (1st to 10th), mid (11th to 20th) or late (21st to the end) inside it. The engine counts whole months from today (no day of the month), so the month sets the real 'Not before (months)' and the part is a saved, displayed field (h.buyPart); it moves no figure. */
  /* DATE1: one asset's buy month for the Buy date panel (Timeline and asset page). plan = when the plan buys it; shown = the user's own date when set (buyIn > 0: the plan never moves it, it buys no sooner), else the plan's month (or this month when the plan cannot buy it). */
  function bdRow(id) {
    const h = H(id);
    if (!h || h.status === 'owned') return null;
    const c = RepTimeline.clock(TODAY0),
      d = E.buyDate(S, id, PLAN(S), isoToday()),
      m = d.userSet ? d.want : d.month !== null ? d.month : 0;
    return { id, d, none: !d.userSet && d.month === null /* E-DATE1-6: the plan cannot buy it at all: the panel says so instead of showing this month */, buyMonth: m, buyYear: c.yearOf(m), buyMo: c.monthOf(m), planWhen: d.month === null ? '' : MON[c.monthOf(d.month)] + ' ' + c.yearOf(d.month) };
  }
  /* the plain sentence under the panel: whose date it is and whether the money is there by then */
  /* PIN1: the user's pinned month, written 'Mar 2027' (from h.buyYm) */
  const ymName = (ym) => (ym && /^\d{4}-\d{2}$/.test(ym) ? MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : '');
  /* PIN1: one plain sentence when a pinned month is already behind this month: the month is kept, the plan buys it now */
  const pinPassedSay = (d) => (d && d.passed ? 'Your date, ' + ymName(d.ym) + ', has passed, so the plan buys it now (' + dtm(0) + ').' : '');
  function bdSay(b) {
    if (b.d.passed) return pinPassedSay(b.d) + ' Pick a month or a day to set a new date.';
    if (b.none) return 'The app picks this date, but the money is not there within the plan, so it cannot buy it. Pick a month or a day to set your own.';
    if (b.d.fixed) return 'Your date: ' + MON[b.buyMo] + ' ' + b.buyYear + '. The plan buys it on this date' + (b.warn ? ', even though the money or a lender rule is not there.' : '.');
    if (!b.d.userSet) return 'The app picks this date: as soon as the money is there' + (b.planWhen ? ' (' + b.planWhen + ')' : '') + '. Pick a month or a day to set your own.';
    return 'Your date: no sooner than ' + MON[b.buyMo] + ' ' + b.buyYear + '. The plan keeps it and never moves it.' + (b.d.met ? '' : b.d.month === null ? ' The money is not there within the plan, so it cannot buy it yet; your date is kept.' : ' The money is not there by then, so the plan buys it in ' + b.planWhen + '; your date is kept.');
  }
  /* the buy date: a month, then early (1st to 10th), mid (11th to 20th) or late (21st to the end) inside it. The engine counts whole months from today (no day of the month), so the month sets the real 'Not before (months)' and the part is a saved, displayed field (h.buyPart); it moves no figure. DATE1: the same panel is on every planned asset's page (TLS.sel = that asset); there a pick can be undone. */
  function tlPick(mo, yr, part) {
    const id = TLS.sel,
      h = id && H(id),
      r = id && bdRow(id);
    if (!h || h.status === 'owned' || !r) return;
    const c = RepTimeline.clock(TODAY0),
      y = yr !== null ? yr : r.buyYear,
      m = mo !== null ? mo : r.buyMo === null ? 0 : r.buyMo,
      snap = JSON.stringify(S),
      onAsset = routeOf() !== 'timeline';
    h.buyIn = Math.max(0, c.indexOf(y, m));
    h.buyFix = true; /* E-DATE1-4/10: a date picked here is the user's buy date (also this month, buyIn 0): the plan buys on it; buyIn alone keeps its old meaning */
    h.buyYm = E.ymAt(isoToday(), h.buyIn); /* PIN1: the picked calendar month (YYYY-MM): it stays this month as time passes */
    h.buyPin = h.buyYm; /* E-SEP1-6: as in tlMove */
    h.buyPart = RepTimeline.PARTS.indexOf(part || h.buyPart) >= 0 ? part || h.buyPart : 'early';
    const wasOpen = !!(document.querySelector('[data-testid=tl-when]') || {}).open; /* D4-4: the panel stays open (and the tapped day keeps focus) after a pick */
    const r2 = bdRow(id),
      pr = RepTimeline.partRange(h.buyPart, y, m),
      msg = (h.addr || 'Asset') + ': ' + MON[m] + ' ' + y + ', ' + h.buyPart + ' (' + ordn(pr[0]) + ' to ' + ordn(pr[1]) + '). The plan buys it ' + (r2 && r2.planWhen ? r2.planWhen : 'later') + '.';
    if (onAsset) setUndo({ text: msg, label: h.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
    save();
    render();
    if (wasOpen) {
      const dt = document.querySelector('[data-testid=tl-when]');
      if (dt) dt.open = true;
      const fd = TLS.calDay && document.querySelector('[data-tl-day="' + TLS.calDay + '"]');
      if (fd) fd.focus({ preventScroll: true });
    }
    if (!onAsset) tlToast(msg);
  }
  /* DATE1: 'Let the app pick' = back to automatic (buyIn 0, no part); can be undone on the asset page */
  function bdAuto(id) {
    const h = H(id);
    if (!h || h.status === 'owned') return;
    const snap = JSON.stringify(S),
      onAsset = routeOf() !== 'timeline',
      wasOpen = !!(document.querySelector('[data-testid=tl-when]') || {}).open;
    E.buyDateAuto(S, id);
    const r2 = bdRow(id),
      msg = (h.addr || 'Asset') + ': the app picks the date again. The plan buys it ' + (r2 && r2.planWhen ? r2.planWhen : 'when the money is there') + '.';
    if (onAsset) setUndo({ text: msg, label: h.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
    save();
    render();
    if (wasOpen) {
      const dt = document.querySelector('[data-testid=tl-when]');
      if (dt) dt.open = true;
    }
    if (!onAsset) tlToast(msg);
  }
  const ordn = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 < 4 ? n % 10 : 0]);
  function tlWhenPicker(r0) {
    const r = bdRow(r0.id);
    if (!r) return '';
    const c = RepTimeline.clock(TODAY0),
      h = H(r.id),
      part = h.buyPart && RepTimeline.PARTS.indexOf(h.buyPart) >= 0 ? h.buyPart : 'early',
      yrs = [];
    for (let y = c.ty; y <= c.ty + 40; y++) yrs.push(y);
    const rg = RepTimeline.partRange(part, r.buyYear, r.buyMo || 0),
      nm = { early: 'Early', mid: 'Mid', late: 'Late' },
      mine = r.d.userSet,
      A = feasFor(PLAN(S)).fe.assets[r.id];
    r.warn = !!(A && A.dateWarn);
    return `<p class="note" data-testid="bd-mark" data-bd-user="${mine ? 1 : 0}" data-bd-passed="${r.d.passed ? 1 : 0}" data-bd-ym="${r.d.ym || ''}">${mine ? (r.d.passed ? 'Buy date set by you. ' + pinPassedSay(r.d) : r.d.fixed ? 'Buy date set by you. The plan buys on this date.' : 'Buy date set by you. The plan buys no sooner than this date.') : 'Buy date picked by the app.'}</p>${dateWarnBox(A, 'date-warn')}<details class="tlwhen" data-testid="tl-when" data-bd-id="${esc(r.id)}" data-bd-user="${mine ? 1 : 0}"><summary class="chip">Buy date: ${r.none ? 'not within the plan' : MON[r.buyMo] + ' ' + r.buyYear + ', ' + part}</summary><div class="tlsl"><label for="tl-mo">Month</label><select id="tl-mo" data-tl-mo data-testid="tl-month" aria-label="Month">${MON.map((n, i) => `<option value="${i}"${i === r.buyMo ? ' selected' : ''}>${n}</option>`).join('')}</select><label for="tl-yr">Year</label><select id="tl-yr" data-tl-yr data-testid="tl-yearsel" aria-label="Year">${yrs.map((y) => `<option value="${y}"${y === r.buyYear ? ' selected' : ''}>${y}</option>`).join('')}</select></div>${tlCalHtml(r, part)}<div class="tlseg2" role="group" aria-label="Part of the month">${RepTimeline.PARTS.map((q) => `<button type="button" class="chip${q === part ? ' on' : ''}" data-tl-part="${q}" aria-pressed="${q === part}" data-testid="tl-part-${q}">${nm[q]} (${RepTimeline.partRange(q, r.buyYear, r.buyMo || 0)[0]}-${RepTimeline.partRange(q, r.buyYear, r.buyMo || 0)[1]})</button>`).join('')}</div><p class="note" data-testid="tl-when-note">${nm[part]} means the ${ordn(rg[0])} to ${part === 'late' ? 'the end of the month' : 'the ' + ordn(rg[1])}. The plan can still buy it later if the money is not there yet.</p><p class="note" data-testid="bd-say">${bdSay(r)}</p>${mine ? `<button type="button" class="chip" data-bd-auto="${esc(r.id)}" data-testid="bd-auto">Let the app pick</button>` : ''}</details>`;
  }
  /* the picked year: cash flow, cash and net worth from the plan, and the debt at the end of that year with each loan's due month */
  function tlYearPane(M) {
    if (TLS.year === null || TLS.year < M.Y0 || TLS.year > M.show) return '';
    const Y = M.years[TLS.year - M.Y0],
      rows = RepTimeline.debtRows(SP(), M.wide || PLAN(S), M, TLS.year, TODAY0);
    const tb = rows.length
      ? `<table class="tlt" data-testid="tl-debt"><thead><tr><th>Asset</th><th>Loan left</th><th>Rate</th><th>Due</th></tr></thead><tbody>${rows.map((q) => `<tr><td>${esc(q.name)}</td><td class="num">${q.paid ? 'Paid off' : $f(q.left)}</td><td class="num">${r1(q.rate)}%</td><td class="num">${q.matYear === null ? '–' : MON[q.matMo] + ' ' + q.matYear}</td></tr>`).join('')}</tbody></table>`
      : '<p class="note">No loans yet.</p>';
    return `<section class="card tlyr" data-testid="tl-yearpane"><h3>${TLS.year}</h3><div class="tlrow"><span>Cash flow a month</span><b class="num ${cfc(Y.cfM)}">${$s(Y.cfM)}</b></div><div class="tlrow"><span>Net worth</span><b class="num">${$f(Y.nw)}</b></div><div class="tlrow"><span>Cash in the trust</span><b class="num">${$f(Y.cash)}</b></div><details class="tldebt"><summary class="chip">Debt, end of ${TLS.year}</summary>${tb}</details></section>`;
  }
  const r1 = (n) => (isFinite(n) ? String(+(+n).toFixed(3)) : '–');
  /* TL2: cash-out refinance what-if + BRRRR ranking for the picked asset. Read-only: E.cashOutRefi / E.rankRefi never change the portfolio or the plan; nothing is saved. */
  const tlMonthName = (m) => {
    const c = RepTimeline.clock(TODAY0);
    return MON[c.monthOf(m)] + ' ' + c.yearOf(m);
  };
  const tlRfOpts = (r) => {
    const f = TLS.rf,
      p = PLAN(S),
      o = { ltv: f.ltv, reinvest: f.reinvest, _pl: p, month: (r.owned ? 0 : r.buyMonth) + f.season };
    if (f.rate !== null) o.rate = f.rate;
    return o;
  };
  function tlRefiOut(r) {
    const rf = E.cashOutRefi(SP(), r.id, tlRfOpts(r)),
      row = (k, v) => `<div class="tlrow"><span>${k}</span><b class="num">${v}</b></div>`;
    if (rf.month === undefined || !isFinite(rf.value))
      return `<p class="note" data-testid="tl-refi-msg">${esc(rf.reason || 'Nothing to show.')}</p>`;
    let h = row('Refinance month', tlMonthName(rf.month)) + row('Home worth then', $f(rf.value)) + row('Old loan paid off', $f(rf.payoff)) + row('New loan', $f(rf.newLoan)) + row('Costs', $f(rf.costs)) + row('Cash you receive', $f(rf.proceeds));
    h += row('Loan payment a month', $f(rf.oldPay) + ' to ' + $f(rf.newPay)) + row('Cash flow a month', $s(rf.cfBefore) + ' to ' + $s(rf.cfAfter));
    if (!rf.ok) h += `<p class="note" data-testid="tl-refi-msg">${esc(rf.reason)}</p>`;
    if (rf.next)
      h += row('Next purchase: ' + esc(rf.next.name), tlMonthName(rf.next.monthBefore) + (rf.next.monthsEarlier > 0 ? ', with this cash ' + tlMonthName(rf.next.monthAfter) + ' (' + rf.next.monthsEarlier + ' months earlier)' : ', no earlier'));
    if (rf.ok)
      h += `<button type="button" class="chip" data-tl-rf-apply data-testid="tl-refi-apply">Apply to plan</button><p class="note" data-testid="tl-refi-honest">Apply replaces this loan in ${tlMonthName(rf.month)} and sends ${$f(rf.proceeds)} to the trust.${rf.next ? ' ' + esc(rf.next.name) + ' moves from ' + tlMonthName(rf.next.monthBefore) + ' to ' + tlMonthName(rf.next.monthAfter) + '.' : ''} You can undo it. Mortgage insurance loans (FHA) cannot be applied.</p>`;
    h += `<p class="note">Your plan already borrows against your properties up to ${S.g.cap}% of their value, so a refinance only adds money for the next purchase above that.</p>`;
    return h;
  }
  /* T6: the BRRRR ranking lives at page level (a collapsed section), not inside one asset's panel */
  function tlBrrrr() {
    return `<section class="card tlbr" data-testid="tl-brrrr"><div class="tlbrh"><button type="button" class="chip link" data-tl-br aria-expanded="${!!TLS.br}" data-testid="tl-brrrr-toggle">Best returns on cash left in (BRRRR) ${TLS.br ? '▾' : '▸'}</button>${infoBtn('brrrr')}</div>${TLS.br ? `<div data-tl-rf-rank data-testid="tl-refi-rank">${tlRankTable()}</div>` : ''}</section>`;
  }
  function tlRankTable() {
    const rows = E.rankRefi(SP(), { ltv: TLS.rf.ltv, seasoning: TLS.rf.season, _pl: PLAN(S) }).filter((x) => x.ok).slice(0, 8);
    if (!rows.length) return '<p class="note">No asset can cash out at this loan size.</p>';
    return `<table class="tlt" data-testid="tl-rank"><thead><tr><th>#</th><th>Asset</th><th>Cash left in</th><th>Return</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="num">${x.rank}</td><td>${esc(x.name)}</td><td class="num">${x.cashLeft > 0.5 ? $f(x.cashLeft) : 'None'}</td><td class="num">${isFinite(x.coc) ? x.coc.toFixed(1) + '%' : 'All cash back'}</td></tr>`).join('')}</tbody></table>`;
  }
  function tlRefiApplied(r) {
    const h = H(r.id),
      c = h.cashOut,
      start = r.owned ? 0 : r.buyMonth;
    return `<div class="tlwi" data-testid="tl-refi-applied"><div class="tlrow"><span>Cash-out refinance applied</span><b class="num">${tlMonthName(start + c.after)}</b></div><div class="tlrow"><span>New loan</span><b class="num">${r1(c.ltv)}% of the value, ${r1(c.rate)}% over ${Math.round(c.term / 12)} years</b></div>${+c.ltv > E.coCapOf(S, h) + 1e-9 ? `<div class="warnbox" data-testid="tl-refi-skipped">⚠ Your plan skips this refinance: ${r1(c.ltv)}% is more than your business limit of ${r1(E.coCapOf(S, h))}% (Settings: Max loan vs value (business)). The loan stays as it is.</div>` : `<p class="note">Your plan uses this refinance now: this asset's loan is replaced in that month and the cash goes to the trust.</p>`}<button type="button" class="chip" data-tl-rf-undo data-testid="tl-refi-undo">Undo refinance</button></div>`;
  }
  function tlRefiApply() {
    const id = TLS.sel,
      h = id && H(id),
      r = id && tlBase().assets[id];
    if (!h || !r) return;
    const a = E.applyCashOut(SP(), id, tlRfOpts(r));
    if (!a.ok) return tlToast(a.reason);
    safeCopy('before a cash-out refinance');
    logEv('refi-apply', 'applied a cash-out refinance');
    h.cashOut = a.cashOut;
    save();
    render();
    tlToast((h.addr || 'Asset') + ': refinance applied to your plan. Use Undo refinance in its pane to remove it.');
  }
  function tlRefiUndo() {
    const h = TLS.sel && H(TLS.sel);
    if (!h || !h.cashOut) return;
    safeCopy('before undoing a cash-out refinance');
    logEv('refi-undo', 'undid a cash-out refinance');
    delete h.cashOut;
    save();
    render();
    tlToast((h.addr || 'Asset') + ': refinance removed. Your plan is back to before.');
  }
  function tlRefiPane(r) {
    if (H(r.id) && H(r.id).cashOut) return tlRefiApplied(r);
    const f = TLS.rf,
      nb = (k, label, v, hint) => `<div class="tlsl"><label for="tlrf-${k}">${label}</label><input id="tlrf-${k}" class="tlnum" inputmode="decimal" value="${v}" data-tl-rf="${k}" aria-label="${label}${hint ? ', ' + hint : ''}"></div>`;
    return `<details class="tlwi" data-testid="tl-refi"><summary class="chip">Cash-out refinance (what if, does not change your portfolio)</summary>${nb('season', 'Refinance this many months after buying', f.season, 'months')}${nb('ltv', 'New loan as % of the home value', f.ltv, 'percent')}${nb('rate', 'New loan rate % (blank = Settings)', f.rate === null ? '' : f.rate, 'percent')}<button type="button" class="chip" data-tl-rf-re aria-pressed="${f.reinvest}" data-testid="tl-refi-reinvest">Cash goes to the next down payment: ${f.reinvest ? 'Yes' : 'No'}</button><div data-tl-rf-out data-testid="tl-refi-out">${tlRefiOut(r)}</div></details>`;
  }
  function tlPane(M, sel) {
    const r = sel ? M.assets[sel] : null;
    if (!r) return '<aside class="tlpane card" data-testid="tl-pane"><p class="note">Nothing to show yet.</p></aside>';
    const hh = H(sel),
      V = (M.pl || PLAN(S)).V[sel] || PLAN(S).V[sel],
      tr = (M.pl || PLAN(S)).trust[sel];
    const row = (k, v, i, c) => `<div class="tlrow"><span>${k}${i ? ' ' + infoBtn(i) : ''}</span><b class="num${c ? ' ' + c : ''}">${v}</b></div>`;
    const cf = r.cfM[M.show] || 0;
    const vt = E.timeLines(S, M.pl || PLAN(S), sel, dtm), /* VA1: when it can be bought and when the renovations happen */
      vtl = [vt.buy, vt.reno].filter(Boolean).join(' · ');
    let h = `<aside class="tlpane card" data-testid="tl-pane" aria-label="Selected asset"><h3>${tlName(r)}</h3>${vtl ? `<p class="note" data-testid="tl-times">${esc(vtl)}</p>` : ''}${vt.warn ? `<p class="note" data-testid="tl-va-warn">${esc(vt.warn)}</p>` : ''}${r.blocked ? '<div class="warnbox" data-testid="tl-blocked">⚠ The Plan marks this asset Not possible (see Can I buy this? on its page). It is shown here, not dropped.</div>' : ''}${row(r.owned ? 'Owned since' : 'Buy', r.owned ? M.Y0 : tlWhen(r) + (tr && tr.fixed ? ' (your date)' : tr && tr.held ? ' (held to your date)' : +hh.buyIn > 0 ? ' (your date)' : ''))}${row('Loan paid off', r.payoffYear ? r.payoffYear : r.noLoan ? 'No loan' : 'Not within the plan', 'tllines')}${row('Can buy the next one', r.nextYear || '–', 'nextdp')}${row('Cash flow a month, ' + M.show, $s(cf), '', cfc(cf))}${row('Price', $f(hh.price))}${row('Monthly loan payment', $f(V.payment))}`;
    if (!r.owned)
      h += `<details class="tlwi" data-testid="tl-whatif"><summary class="chip">What if? (does not change your portfolio)</summary>${TL_WI.map((w) => tlSlider(r, w)).join('')}<button type="button" class="chip" data-tl-reset data-testid="tl-reset2">Reset what-ifs</button></details>`;
    if (!r.owned) h += tlWhenPicker(r);
    if (r.buyMonth !== null) h += tlRefiPane(r);
    return h + '</aside>' + tlYearPane(M);
  }
  function timelineClick(t) {
    if (t.closest('[data-tl-br]')) {
      TLS.br = !TLS.br;
      render();
      const nb = document.querySelector('[data-tl-br]');
      if (nb) nb.focus({ preventScroll: true });
      return true;
    }
    const fb = t.closest('[data-tl-fold]');
    if (fb) {
      const y = fb.dataset.tlFold;
      UI.tlFold = Object.assign({}, UI.tlFold || {});
      if (UI.tlFold[y]) delete UI.tlFold[y];
      else UI.tlFold[y] = true;
      save();
      render();
      const nb = document.querySelector('[data-tl-fold="' + y + '"]'); /* keyboard focus stays on the same year's fold button after the page is rebuilt */
      if (nb) nb.focus({ preventScroll: true });
      return true;
    }
    if (t.closest('[data-tl-coach-ok],[data-tl-coach-show],[data-tl-coach-off]')) {
      const off = t.closest('[data-tl-coach-off]');
      TLS.coach = !!t.closest('[data-tl-coach-show]');
      if (off) {
        UI.tlCoachOff = true;
        save();
      }
      render();
      return true;
    }
    if (t.closest('[data-tl-rf-apply]')) {
      tlRefiApply();
      return true;
    }
    if (t.closest('[data-tl-rf-undo]')) {
      tlRefiUndo();
      return true;
    }
    if (t.closest('[data-tl-rf-re]')) {
      TLS.rf.reinvest = !TLS.rf.reinvest;
      const b = t.closest('[data-tl-rf-re]');
      b.setAttribute('aria-pressed', TLS.rf.reinvest);
      b.textContent = 'Cash goes to the next down payment: ' + (TLS.rf.reinvest ? 'Yes' : 'No');
      tlRfRefresh();
      return true;
    }
    if (tlCalClick(t)) return true;
    const ba = t.closest('[data-bd-auto]');
    if (ba) {
      bdAuto(ba.dataset.bdAuto);
      return true;
    }
    const mp = t.closest('[data-tl-part]');
    if (mp) {
      tlPick(null, null, mp.dataset.tlPart);
      return true;
    }
    const tip = t.closest('[data-tl-tip]');
    document.querySelectorAll('.tlpop').forEach((n) => n.remove());
    if (tip && TLS.tips[+tip.dataset.tlTip]) {
      const [tt, tx] = TLS.tips[+tip.dataset.tlTip],
        d = document.createElement('div'),
        rc = tip.getBoundingClientRect();
      d.className = 'tlpop';
      d.setAttribute('role', 'dialog');
      d.setAttribute('data-testid', 'tl-pop');
      d.innerHTML = `<b>${tt}</b><p>${tx}</p>`;
      d.style.top = Math.min(window.innerHeight - 120, rc.bottom + 6) + 'px';
      d.style.left = Math.max(8, Math.min(window.innerWidth - 268, rc.left)) + 'px';
      document.body.appendChild(d);
      return true;
    }
    const sg = t.closest('[data-tl-pane]');
    if (sg) {
      TLS.pane = +sg.dataset.tlPane;
      render();
      return true;
    }
    if (t.closest('[data-tl-reset]')) {
      TLS.wi = {};
      render();
      return true;
    }
    if (TLS.dragged) {
      TLS.dragged = false;
      return true;
    }
    const og = t.closest('[data-tl-open]'); /* TLE1: a collapsed year's 'n assets' box opens the year, so each asset shows on its own */
    if (og) {
      UI.tlFold = Object.assign({}, UI.tlFold || {});
      delete UI.tlFold[og.dataset.tlOpen];
      save();
      TLS.sel = og.dataset.tlSel;
      render();
      return true;
    }
    const b = t.closest('[data-tl-sel]');
    if (b) {
      TLS.sel = b.dataset.tlSel;
      render();
      return true;
    }
    const y = t.closest('[data-tl-year]');
    if (y) {
      TLS.year = TLS.year === +y.dataset.tlYear ? null : +y.dataset.tlYear;
      render();
      return true;
    }
    return false;
  }
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.dataset || (t.dataset.tlMo === undefined && t.dataset.tlYr === undefined) || (routeOf() !== 'timeline' && !routeOf().startsWith('h/'))) return; /* DATE1: the panel is also on the asset page */
    const mo = document.getElementById('tl-mo'),
      yr = document.getElementById('tl-yr');
    tlPick(+mo.value, +yr.value, null);
    const back = document.getElementById(t.id); /* E-DATE1-7: the boxes are drawn again; keyboard focus goes back to the box that was changed (not to the page) */
    if (back) back.focus({ preventScroll: true });
  });
  /* refinance boxes: update the result and the ranking in place (the box being typed in is never replaced) */
  function tlRfRefresh() {
    const r = TLS.sel && tlBase().assets[TLS.sel],
      o = document.querySelector('[data-tl-rf-out]'),
      k = document.querySelector('[data-tl-rf-rank]');
    if (!r || !o) return;
    o.innerHTML = tlRefiOut(r);
    if (k) k.innerHTML = tlRankTable();
  }
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset || t.dataset.tlRf === undefined) return;
    const raw = String(t.value).replace(/[^0-9.\-]/g, ''),
      v = raw === '' ? null : +raw;
    if (t.dataset.tlRf === 'rate') TLS.rf.rate = v !== null && isFinite(v) ? v : null;
    else if (v !== null && isFinite(v)) TLS.rf[t.dataset.tlRf] = t.dataset.tlRf === 'season' ? Math.max(0, Math.round(v)) : Math.max(0, Math.min(100, v));
    tlRfRefresh();
  });
  /* what-if boxes and sliders (a copy of the portfolio, never saved) */
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset || t.dataset.tlWi === undefined || !TLS.sel) return;
    const v = +String(t.value).replace(/[^0-9.\-]/g, '');
    if (!isFinite(v)) return;
    (TLS.wi[TLS.sel] = TLS.wi[TLS.sel] || {})[t.dataset.tlWi] = v;
    if (t.type === 'range') {
      const n = document.getElementById(t.dataset.tlLnk);
      if (n) n.value = v;
    }
    /* live, in place: the page is rebuilt on a short throttle (not a debounce, so it follows a continuous drag) but the What if box itself is never replaced, so the slider being dragged keeps its element, its touch and its focus */
    if (TLS.rt) return;
    TLS.rt = setTimeout(() => {
      TLS.rt = 0;
      tlLiveRefresh();
    }, 40);
  });
  function tlLiveRefresh() {
    const root = document.querySelector('[data-testid=timeline-page]'),
      keep = root && root.querySelector('[data-testid=tl-whatif]');
    if (!root || !keep || routeOf() !== 'timeline') return render();
    const tmp = document.createElement('div');
    tmp.innerHTML = timelinePage();
    const nroot = tmp.firstElementChild,
      nkeep = nroot && nroot.querySelector('[data-testid=tl-whatif]');
    if (!nkeep) return render();
    /* walk down the path to the kept box: at each level keep the one child that holds it and swap everything before and after it for the new page's */
    const path = (el, top) => {
      const p = [];
      for (let e = el; e && e !== top; e = e.parentNode) p.unshift(e);
      return p;
    };
    const lp = path(keep, root),
      np = path(nkeep, nroot);
    if (lp.length !== np.length || lp.some((x, k) => x.nodeName !== np[k].nodeName)) return render();
    let L = root,
      N = nroot;
    for (let k = 0; k < lp.length; k++) {
      const lc = lp[k],
        nc = np[k];
      while (L.firstChild !== lc) L.removeChild(L.firstChild);
      while (lc.nextSibling) L.removeChild(lc.nextSibling);
      while (N.firstChild !== nc) L.insertBefore(N.firstChild, lc);
      while (nc.nextSibling) L.appendChild(nc.nextSibling);
      if (lc !== keep) Array.from(nc.attributes).forEach((at) => lc.getAttribute(at.name) !== at.value && lc.setAttribute(at.name, at.value));
      L = lc;
      N = nc;
    }
    Array.from(nroot.attributes).forEach((at) => root.getAttribute(at.name) !== at.value && root.setAttribute(at.name, at.value));
  }
  /* hold a box and drag up or down to another year; ok / no tooltip while dragging; Alt + arrow moves one year */
  let tlDrag = null;
  const tlYearAt = (b0, dy) => {
    const M = tlBase();
    const L = TLS.lay,
      pt = b0 + dy + 22; /* the dragged box's middle, matched to the year whose row holds it (collapsed years are thinner) */
    let y = M.Y0;
    if (L && L.tops) for (let i = 0; i < L.tops.length - 1; i++) if (pt >= L.tops[i]) y = L.Y0 + i;
    if (!L || !L.tops) y = M.Y0 + Math.round((b0 + dy) / 44);
    return Math.max(M.Y0 + 1, Math.min(M.show, y));
  };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tl-drag]');
    if (!b || routeOf() !== 'timeline') return;
    const id = b.dataset.tlSel,
      y0 = e.clientY,
      top0 = parseFloat(b.style.top) || 0;
    tlDrag = { id, y0, x0: e.clientX, top0, on: false, b, pid: e.pointerId };
    tlDrag.t = setTimeout(() => {
      if (!tlDrag) return;
      tlDrag.on = true;
      b.classList.add('drag');
      document.body.classList.add('tl-dragging');
      try {
        b.setPointerCapture(tlDrag.pid);
      } catch (x) {}
      try {
        if (navigator.vibrate) navigator.vibrate(15);
      } catch (x) {}
    }, e.pointerType === 'mouse' ? 120 : 450);
  });
  document.addEventListener('pointermove', (e) => {
    if (!tlDrag) return;
    if (!tlDrag.on) {
      if (Math.abs(e.clientY - tlDrag.y0) > 8 || Math.abs(e.clientX - tlDrag.x0) > 8) {
        clearTimeout(tlDrag.t);
        tlDrag = null;
      }
      return;
    }
    e.preventDefault();
    const y = tlYearAt(tlDrag.top0, e.clientY - tlDrag.y0),
      v = tlTry(tlDrag.id, y);
    tlDrag.year = y;
    tlDrag.b.style.transform = 'translateY(' + (e.clientY - tlDrag.y0) + 'px)';
    let d = document.getElementById('tl-dtip');
    if (!d) {
      d = document.createElement('div');
      d.id = 'tl-dtip';
      d.className = 'tlpop';
      d.setAttribute('data-testid', 'tl-dtip');
      document.body.appendChild(d);
    }
    d.textContent = v.ok ? '✔ ' + y + ': release to move here' : '✖ ' + y + ': not possible (' + (v.got ? 'earliest is near ' + v.got : 'not funded') + ')';
    d.style.top = Math.max(8, e.clientY - 56) + 'px';
    d.style.left = Math.max(8, Math.min(window.innerWidth - 268, e.clientX - 60)) + 'px';
  }, { passive: false });
  /* once the long press has fired, a touch move must not scroll the page: non-passive listener */
  document.addEventListener('touchmove', (e) => {
    if (tlDrag && tlDrag.on && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest && e.target.closest('[data-tl-drag]')) e.preventDefault();
  });
  const tlDragEnd = (e) => {
    if (!tlDrag) return;
    if (e && e.type === 'pointercancel') {
      clearTimeout(tlDrag.t);
      const b = tlDrag.b;
      tlDrag = null;
      document.body.classList.remove('tl-dragging');
      const dd = document.getElementById('tl-dtip');
      if (dd) dd.remove();
      b.classList.remove('drag');
      b.style.transform = '';
      return;
    }
    const d0 = tlDrag;
    tlDrag = null;
    clearTimeout(d0.t);
    document.body.classList.remove('tl-dragging');
    const d = document.getElementById('tl-dtip');
    if (d) d.remove();
    d0.b.classList.remove('drag');
    d0.b.style.transform = '';
    if (d0.on && d0.year) {
      TLS.dragged = true;
      setTimeout(() => (TLS.dragged = false), 400);
      tlMove(d0.id, d0.year);
    }
  };
  document.addEventListener('pointerup', tlDragEnd);
  document.addEventListener('pointercancel', tlDragEnd);
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tl-drag]');
    if (!b || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const id = b.dataset.tlSel,
      r = tlBase().assets[id];
    if (r && r.buyYear) tlMove(id, r.buyYear + (e.key === 'ArrowDown' ? 1 : -1));
  });
