  /* ---------- TL1: the Timeline page (#timeline). Boxes by year, three lines per box, a year column with cash flow and net worth. Every figure comes from the plan the engine built (PLAN(S)); the pure model is data/timeline.js (RepTimeline). Open/closed state and the selection are never saved. ---------- */
  const TLS = { sel: null, year: null };
  const tlPhone = () => window.innerWidth < 700;
  const tlModel = () => RepTimeline.model(S, PLAN(S), TODAY0);
  const tlName = (r) => esc(r.name);
  const tlWhen = (r) => (r.owned ? 'Owned' : r.buyMo === null ? '' : MON[r.buyMo] + ' ' + r.buyYear);
  function tlUnits(M) {
    return M.units.filter((u) => u.ids.every((id) => M.assets[id].buyYear !== null));
  }
  function timelinePage() {
    const M = tlModel();
    if (!TLS.sel || !M.assets[TLS.sel] || !M.assets[TLS.sel].funded) TLS.sel = M.order[0] || null;
    const sel = TLS.sel,
      ph = tlPhone(),
      first = M.years[0],
      lastY = M.years[M.years.length - 1];
    const planned = S.houses.filter((h) => h.status !== 'owned'),
      next = planned.map((h) => M.assets[h.id]).filter((r) => r.funded).sort((a, b) => a.buyMonth - b.buyMonth)[0];
    const hero = `<h1 class="hero c-hero" data-testid="tl-hero">Cash flow grows from ${$s(first.cfM)}/mo in ${M.Y0} to ${$s(lastY.cfM)}/mo by ${M.show}.</h1>`;
    const sub = `<p class="sub" data-testid="tl-sub">${next ? 'Next buy: ' + tlName(next) + ' in ' + tlWhen(next) + '.' : 'No planned buys.'}${M.unfunded.length ? ' ' + M.unfunded.length + (M.unfunded.length === 1 ? ' asset is' : ' assets are') + ' not funded within the plan.' : ''} Figures are in ${UNIT()}.</p>`;
    const U = tlUnits(M),
      compact = M.compact || U.length * 100 > (ph ? window.innerWidth - 24 : 640),
      rowH = 44,
      boxW = ph ? 96 : 120,
      step = ph ? 62 : 88,
      off = ph ? [12, 24, 36] : [14, 28, 42],
      rows = M.show - M.Y0 + 1,
      laneW = boxW + 12,
      top = (y) => (y - M.Y0) * rowH;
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
        pos.push({ x: 8 + li * laneW, L, full });
      } else {
        if (prev) x += prev.year === u.year ? boxW + 8 : step;
        prev = u;
        pos.push({ x, L, full });
      }
    });
    let W = 0;
    pos.forEach((p) => (W = Math.max(W, p.x + boxW + 8)));
    const yw = ph ? 92 : 118;
    let h = `<div class="tlp" data-testid="timeline-page"><div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="tl-back">‹</button><h2>Timeline</h2></div>${hero}${sub}`;
    h += `<div class="legend c-leg" data-testid="tl-legend"><span><i class="sw2 l1"></i>Loan, until paid off</span><span><i class="sw2 l2"></i>Until you can buy the next one</span><span><i class="sw2 l3"></i>Cash flow a month, by year</span></div>`;
    if (compact) h += '<p class="note c-note" data-testid="tl-compact-note">To fit the screen, only the box you pick shows its loan and cash flow lines.</p>';
    h += `<div class="board" id="tl-board" data-testid="tl-board"><div class="cgrid" style="grid-template-columns:minmax(${W}px,1fr) ${yw}px;--rh:${rowH}px"><div class="canvas" style="height:${rows * rowH}px">`;
    if (TLS.year !== null && TLS.year >= M.Y0 && TLS.year <= M.show) h += `<div class="rsel" style="top:${top(TLS.year)}px"></div>`;
    for (let y = M.Y0; y <= M.show; y++) h += `<div class="rhit" data-tl-year="${y}" style="top:${top(y)}px" aria-hidden="true"></div>`;
    U.forEach((u, i) => {
      const p = pos[i],
        isSel = u.ids.indexOf(sel) >= 0,
        many = u.ids.length > 1,
        bid = isSel ? sel : u.ids[0],
        r0 = M.assets[u.ids[0]],
        dimc = !compact && !isSel ? ' dim' : '';
      h += `<div class="ug" data-ids="${u.ids.map(esc).join(' ')}">`;
      p.L.forEach((l) => {
        const lx = p.x + off[l.k],
          y1 = top(l.from) + rowH - 4,
          y2 = Math.max(top(l.to) + rowH / 2, y1 + rowH * 0.6);
        if (l.cf) {
          const cr = M.assets[l.cf].cfM;
          let s = l.from,
            neg = (cr[s] || 0) < 0;
          for (let yy = l.from + 1; yy <= l.to + 1; yy++) {
            const n2 = yy <= l.to ? (cr[yy] || 0) < 0 : !neg;
            if (n2 !== neg) {
              const a1 = s === l.from ? y1 : top(s),
                a2 = yy - 1 === l.to ? top(l.to) + rowH : top(yy);
              h += `<i class="ln l3${dimc}${neg ? ' neg' : ''}" style="left:${lx}px;top:${a1}px;height:${a2 - a1}px"></i>`;
              s = yy;
              neg = n2;
            }
          }
          return;
        }
        h += `<i class="ln ${l.cls}${dimc}${l.off ? ' off' : ' en'}" style="left:${lx}px;top:${y1}px;height:${y2 - y1 + (l.off ? rowH / 2 : 0)}px"></i>`;
      });
      const name = many ? u.ids.length + ' assets' : tlName(r0),
        tag = many ? (isSel ? tlName(M.assets[sel]) : '') : r0.owned ? '✔ Owned' : '◷ ' + tlWhen(r0);
      h += `</div><button class="box${isSel ? ' on' : ''}" data-tl-sel="${esc(bid)}" data-testid="tl-box" aria-pressed="${isSel}" style="left:${p.x}px;top:${top(u.year) + (ph ? 0 : 3)}px;width:${boxW}px;height:${ph ? rowH : rowH - 6}px" title="${esc(r0.name)}"><span class="bn">${name}</span><span class="bt">${tag}</span></button>`;
    });
    h += `</div><div class="ycol${ph ? ' sm' : ''}">`;
    M.years.forEach((Y) => {
      h += `<button class="by${Y.year === TLS.year ? ' sel' : ''}" data-tl-year="${Y.year}" data-testid="tl-year" aria-label="${Y.year} details: cash flow ${$s(Y.cfM)} a month, net worth ${$f(Y.nw)}"><b class="num">${Y.year}</b><span class="ycf">${$s(Y.cfM)}/mo</span><span class="dl">NW ${$k(Y.nw)}</span></button>`;
    });
    h += '</div></div></div>';
    h += tlPane(M, sel);
    return h + '</div>';
  }
  /* the selected asset's pane (segment 2 adds the what-ifs and the Lines/Details switch) */
  function tlPane(M, sel) {
    const r = sel ? M.assets[sel] : null;
    if (!r) return '<aside class="tlpane card" data-testid="tl-pane"><p class="note">Nothing to show yet.</p></aside>';
    const hh = H(sel),
      V = PLAN(S).V[sel];
    const row = (k, v) => `<div class="tlrow"><span>${k}</span><b class="num">${v}</b></div>`;
    return `<aside class="tlpane card" data-testid="tl-pane" aria-label="Selected asset"><h3>${tlName(r)}</h3>${row(r.owned ? 'Owned since' : 'Buy', r.owned ? M.Y0 : tlWhen(r))}${row('Loan paid off', r.payoffYear ? r.payoffYear : r.noLoan ? 'No loan' : 'Not within the plan')}${row('Can buy the next one', r.nextYear || '–')}${row('Cash flow a month, ' + M.show, $s(r.cfM[M.show] || 0))}${row('Price', $f(hh.price))}${row('Monthly loan payment', $f(V.payment))}</aside>`;
  }
  function timelineClick(t) {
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
