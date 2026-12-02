  /* ---------- TL1: the Timeline page (#timeline). Boxes by year, three lines per box, labels, a year column with cash flow and net worth, a pane for the picked asset with what-if controls. Every figure comes from the plan the engine built; the pure model is data/timeline.js (RepTimeline). Selection, what-ifs and the Lines/Details switch are never saved. A what-if changes a COPY of the portfolio, never the real one. Moving a box (drag, or Alt + arrow) sets the asset's real "Not before (months)" like typing it. ---------- */
  const TLS = { sel: null, year: null, pane: 0, wi: {}, tip: null };
  const TL_WI = [
    { k: 'buyIn', label: 'Not before (months)', min: 0, max: 240, step: 1 },
    { k: 'rent', label: 'Rent a month', min: 0, max: 20000, step: 25 },
    { k: 'rate', label: 'Loan rate %', min: 0, max: 15, step: 0.125 },
    { k: 'dp', label: 'Down payment %', min: 0, max: 100, step: 1 },
    { k: 'extra', label: 'Extra loan payment a month', min: 0, max: 5000, step: 25 },
  ];
  const tlPhone = () => window.innerWidth < 700;
  const tlClone = (over) => {
    const C = JSON.parse(JSON.stringify(S));
    C.houses.forEach((h) => Object.assign(h, over[h.id] || {}));
    return C;
  };
  const tlWhatIf = () => Object.keys(TLS.wi).some((id) => Object.keys(TLS.wi[id]).length);
  const tlModel = () => {
    const C = tlWhatIf() ? tlClone(TLS.wi) : S;
    return RepTimeline.model(C, tlWhatIf() ? E.planIn(C, UI.unit, FY(S) * 12) : PLAN(S), TODAY0);
  };
  const tlBase = () => RepTimeline.model(S, PLAN(S), TODAY0);
  const tlName = (r) => esc(r.name);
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
      C = tlClone(Object.assign({}, TLS.wi, { [id]: Object.assign({}, TLS.wi[id] || {}, { buyIn: n }) })),
      M = RepTimeline.model(C, E.planIn(C, UI.unit, FY(S) * 12), TODAY0),
      r = M.assets[id];
    return { ok: !!r && r.buyYear === y, got: r ? r.buyYear : null, n };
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
    clearTimeout(t._t);
    t._t = setTimeout(() => t.remove(), 4500);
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
    h.buyIn = v.n;
    save();
    TLS.sel = id;
    render();
    tlToast((h.addr || 'Asset') + ' moved to ' + y + ' (not before month ' + v.n + ').');
  }
  /* labels: placed on the picked box's lines, dropped when they would cover a box or another label */
  function tlLabels(M, pos, U, sel, geo) {
    const rects = [],
      out = [];
    U.forEach((u, i) => rects.push({ x: pos[i].x, y: geo.top(u.year), w: geo.boxW, h: geo.rowH }));
    const place = (cls, x, y, txt, tipHtml) => {
      const w = txt.length * 7 + 18;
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
        yc = (yy) => geo.top(yy) + geo.rowH / 2 - 11;
      if (l.cf) {
        for (let yy = l.from; yy <= l.to; yy++)
          if ((yy - l.from) % 5 === 0 || yy === l.to) {
            const cm = r.cfM[yy] || 0;
            place('c3', lx + 8, yc(yy), (cm < 0 ? '▼ −' : '▲ +') + $k(Math.abs(cm)) + '/mo', tlTip('Cash flow, ' + yy, esc(r.name) + (cm < 0 ? ' loses ' : ' brings in ') + $f(Math.abs(cm)) + ' a month in ' + yy + ', after every cost and the loan payment.'));
          }
      } else if (l.k === 0 && !l.off) {
        place('c1', lx + 10, geo.top(l.to) + geo.rowH / 2 - 11, '✔ Paid off ' + l.to, tlTip('Paid off, ' + l.to, esc(r.name) + '’s loan reaches $0 in ' + l.to + '. The loan payment stops and cash flow rises.'));
      } else if (l.k === 1) {
        const nx = r.nextId ? M.assets[r.nextId] : null;
        if (nx) place('c2', lx + 10, geo.top(l.to) + geo.rowH / 2 - 11, '➜ Can buy ' + nx.name.slice(0, 18), tlTip('Can buy ' + nx.name, 'By ' + l.to + ', the trust (borrowing room plus cash from every asset before it) can pay for the next buy.'));
        else
          for (let yy = l.from + 1; yy <= l.to; yy += 5) {
            const room = PLAN(S).poolAt(Math.min(PLAN(S).T, c.endOf(yy))).room;
            if (room >= 1000) place('c2 po', lx + 10, yc(yy), 'Pull out ' + $k(room), tlTip('Pull out, ' + yy, 'In ' + yy + ', the trust has about ' + $f(room) + ' of borrowing room across every asset it holds (a cash-out refinance or a draw on the line could free it).'));
          }
      }
    });
    return out.join('');
  }
  function timelinePage() {
    TLS.tips = [];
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
    const hero = `<h1 class="hero c-hero" data-testid="tl-hero">Cash flow grows from ${$s(first.cfM)}/mo in ${M.Y0} to ${$s(lastY.cfM)}/mo by ${M.show}.</h1>`;
    const sub = `<p class="sub" data-testid="tl-sub">${next ? 'Next buy: ' + tlName(next) + ' in ' + tlWhen(next) + '.' : 'No planned buys.'}${M.unfunded.length ? ' ' + M.unfunded.length + (M.unfunded.length === 1 ? ' asset is' : ' assets are') + ' not funded within the plan.' : ''} Figures are in ${UNIT()}.${wi ? ' <b>What-if on:</b> your portfolio is not changed. <button type="button" class="chip link" data-tl-reset data-testid="tl-reset">Reset what-ifs</button>' : ''}</p>`;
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
    const yw = ph ? 92 : 118,
      lim = Math.max(W, 300) + 80;
    let h = `<div class="tlp" data-testid="timeline-page" data-pane="${TLS.pane}"><div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="tl-back">‹</button><h2>Timeline</h2></div>${hero}${sub}`;
    h += `<details class="tlkey" data-testid="tl-key"><summary class="chip">Show key</summary><div class="legend c-leg" data-testid="tl-legend"><span><i class="sw2 l1"></i>Loan, until paid off ${infoBtn('tllines')}</span><span><i class="sw2 l2"></i>Until you can buy the next one</span><span><i class="sw2 l3"></i>Cash flow a month, by year</span><span><i class="ptl"></i>Pull out (borrowing room) ${infoBtn('tlpull')}</span><span>⠿ Hold a box and drag up or down to move its buy year ${infoBtn('tldrag')}</span><span>Not shown: auto-buy, refinance and spare-cash markers. This plan buys through the trust, which draws on its line and sweeps cash flow by itself.</span></div></details>`;
    if (compact) h += '<p class="note c-note" data-testid="tl-compact-note">To fit the screen, only the box you pick shows its loan and cash flow lines.</p>';
    h += `<div class="tlseg" role="group" aria-label="Show"><button type="button" class="chip${TLS.pane ? '' : ' on'}" data-tl-pane="0" aria-pressed="${!TLS.pane}" data-testid="tl-seg-lines">Lines</button><button type="button" class="chip${TLS.pane ? ' on' : ''}" data-tl-pane="1" aria-pressed="${!!TLS.pane}" data-testid="tl-seg-details">Details</button></div><div class="tlsplit"><div class="tlbd">`;
    h += `<div class="board" id="tl-board" data-testid="tl-board"><div class="cgrid" style="grid-template-columns:minmax(${W}px,1fr) ${yw}px"><div class="canvas" style="height:${rows * rowH}px">`;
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
        tag = many ? (isSel ? tlName(M.assets[sel]) : '') : r0.owned ? '✔ Owned' : '◷ ' + tlWhen(r0),
        drg = !many && !r0.owned ? ' data-tl-drag="1"' : '';
      h += `</div><button class="box${isSel ? ' on' : ''}" data-tl-sel="${esc(bid)}"${drg} data-testid="tl-box" aria-pressed="${isSel}" style="left:${p.x}px;top:${top(u.year) + (ph ? 0 : 3)}px;width:${boxW}px;height:${ph ? rowH : rowH - 6}px" title="${esc(r0.name)}${drg ? '. Hold and drag up or down to change the buy year, or press Alt with the up or down arrow.' : ''}">${drg ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}<span class="bn">${name}</span><span class="bt">${tag}</span></button>`;
    });
    h += tlLabels(M, pos, U, sel, { top, rowH, boxW, off, lim });
    h += `</div><div class="ycol${ph ? ' sm' : ''}">`;
    M.years.forEach((Y, i) => {
      const dcf = Y.cfM - (B.years[i] ? B.years[i].cfM : Y.cfM),
        chg = wi && Math.abs(dcf) >= 1;
      h += `<button class="by${Y.year === TLS.year ? ' sel' : ''}${chg ? ' chg' : ''}" data-tl-year="${Y.year}" data-testid="tl-year" aria-label="${Y.year} details: cash flow ${$s(Y.cfM)} a month, net worth ${$f(Y.nw)}${chg ? ', changed by your what-if ' + Math.round(dcf) + ' a month' : ''}"><b class="num">${chg ? '✎ ' : ''}${Y.year}</b><span class="ycf">${$s(Y.cfM)}/mo</span><span class="dl">NW ${$k(Y.nw)}</span></button>`;
    });
    h += '</div></div></div></div>' + tlPane(M, sel) + '</div></div>';
    return h;
  }
  const tlSlider = (r, w) => {
    const hh = H(r.id),
      cur = TLS.wi[r.id] && TLS.wi[r.id][w.k] !== undefined ? TLS.wi[r.id][w.k] : +hh[w.k] || 0,
      id = 'tlw-' + w.k;
    return `<div class="tlsl"><label for="${id}">${w.label}</label><input type="range" min="${w.min}" max="${w.max}" step="${w.step}" value="${cur}" data-tl-wi="${w.k}" data-tl-lnk="${id}" aria-label="${w.label}"><input id="${id}" class="tlnum" inputmode="decimal" value="${cur}" data-tl-wi="${w.k}" aria-label="${w.label}, type a value"></div>`;
  };
  function tlPane(M, sel) {
    const r = sel ? M.assets[sel] : null;
    if (!r) return '<aside class="tlpane card" data-testid="tl-pane"><p class="note">Nothing to show yet.</p></aside>';
    const hh = H(sel),
      V = PLAN(S).V[sel],
      tr = PLAN(S).trust[sel];
    const row = (k, v, i) => `<div class="tlrow"><span>${k}${i ? ' ' + infoBtn(i) : ''}</span><b class="num">${v}</b></div>`;
    const cf = r.cfM[M.show] || 0;
    let h = `<aside class="tlpane card" data-testid="tl-pane" aria-label="Selected asset"><h3>${tlName(r)}</h3>${row(r.owned ? 'Owned since' : 'Buy', r.owned ? M.Y0 : tlWhen(r) + (tr && tr.held ? ' (held to your date)' : ''))}${row('Loan paid off', r.payoffYear ? r.payoffYear : r.noLoan ? 'No loan' : 'Not within the plan', 'tllines')}${row('Can buy the next one', r.nextYear || '–', 'nextdp')}${row('Cash flow a month, ' + M.show, $s(cf))}${row('Price', $f(hh.price))}${row('Monthly loan payment', $f(V.payment))}`;
    if (!r.owned)
      h += `<details class="tlwi" data-testid="tl-whatif"><summary class="chip">What if? (does not change your portfolio)</summary>${TL_WI.map((w) => tlSlider(r, w)).join('')}<button type="button" class="chip" data-tl-reset data-testid="tl-reset2">Reset what-ifs</button></details>`;
    return h + '</aside>';
  }
  function timelineClick(t) {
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
    clearTimeout(TLS.rt);
    TLS.rt = setTimeout(() => {
      const open = document.querySelector('.tlwi') && document.querySelector('.tlwi').open,
        ae = document.activeElement && document.activeElement.id;
      render();
      const d = document.querySelector('.tlwi');
      if (d && open) d.open = true;
      if (ae) {
        const el = document.getElementById(ae);
        if (el) el.focus();
      }
    }, 250);
  });
  /* hold a box and drag up or down to another year; ok / no tooltip while dragging; Alt + arrow moves one year */
  let tlDrag = null;
  const tlYearAt = (b0, dy) => {
    const M = tlBase();
    return Math.max(M.Y0 + 1, Math.min(M.show, M.Y0 + Math.round((b0 + dy) / 44)));
  };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tl-drag]');
    if (!b || routeOf() !== 'timeline') return;
    const id = b.dataset.tlSel,
      y0 = e.clientY,
      top0 = parseFloat(b.style.top) || 0;
    tlDrag = { id, y0, top0, on: false, b };
    tlDrag.t = setTimeout(() => {
      if (!tlDrag) return;
      tlDrag.on = true;
      b.classList.add('drag');
      document.body.classList.add('tl-dragging');
    }, e.pointerType === 'mouse' ? 120 : 400);
  });
  document.addEventListener('pointermove', (e) => {
    if (!tlDrag) return;
    if (!tlDrag.on) {
      if (Math.abs(e.clientY - tlDrag.y0) > 8) {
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
  const tlDragEnd = (e) => {
    if (!tlDrag) return;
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
      setTimeout(() => (TLS.dragged = false), 50);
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
