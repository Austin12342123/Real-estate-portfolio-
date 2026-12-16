  /* D4-4: the buy-date calendar. A real month grid inside the Buy date panel. It writes exactly what the Month/Year boxes and the Early/Mid/Late buttons write (h.buyIn whole months from today, h.buyPart); the calendar only offers a day to tap: 1st-10th early, 11th-20th mid, 21st-end late. No data model change. */
  const TL_DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  function tlCalHtml(r, part) {
    const y = r.buyYear,
      m = r.buyMo || 0,
      c = RepTimeline.clock(TODAY0),
      last = new Date(y, m + 1, 0).getDate(),
      lead = new Date(y, m, 1).getDay(),
      rg = RepTimeline.partRange(part, y, m),
      pm = m === 0 ? 11 : m - 1,
      py = m === 0 ? y - 1 : y,
      nm = m === 11 ? 0 : m + 1,
      ny = m === 11 ? y + 1 : y,
      canPrev = c.indexOf(py, pm) >= 0,
      canNext = ny <= c.ty + 40,
      keep = TLS.calDay || null,
      tabDay = keep && keep >= rg[0] && keep <= rg[1] ? keep : rg[0];
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="tlcal-b" aria-hidden="true"></span>';
    for (let d = 1; d <= last; d++) {
      const p = RepTimeline.partOf(d),
        on = d >= rg[0] && d <= rg[1];
      cells += `<button type="button" class="tlcal-d${on ? ' on' : ''}" data-tl-day="${d}" tabindex="${d === tabDay ? 0 : -1}" aria-pressed="${on}" aria-label="${MON[m]} ${d}, ${y}, ${p}" data-testid="tl-day-${d}">${d}</button>`;
    }
    return `<div class="tlcal" data-testid="tl-cal" role="group" aria-label="Pick the buy day in ${MON[m]} ${y}"><div class="tlcal-h"><button type="button" class="tlcal-n" data-tl-cal-nav="-1" aria-label="Previous month"${canPrev ? '' : ' disabled'} data-testid="tl-cal-prev"><span aria-hidden="true">‹</span></button><b data-testid="tl-cal-title">${MON[m]} ${y}</b><button type="button" class="tlcal-n" data-tl-cal-nav="1" aria-label="Next month"${canNext ? '' : ' disabled'} data-testid="tl-cal-next"><span aria-hidden="true">›</span></button></div><div class="tlcal-g">${TL_DOW.map((x) => `<span class="tlcal-w" aria-hidden="true">${x}</span>`).join('')}${cells}</div></div>`;
  }
  /* a tap on a day or on the month arrows; true when it was ours */
  function tlCalClick(t) {
    const d = t.closest('[data-tl-day]');
    if (d) {
      TLS.calDay = +d.dataset.tlDay;
      tlPick(null, null, RepTimeline.partOf(TLS.calDay));
      return true;
    }
    const n = t.closest('[data-tl-cal-nav]');
    if (n && !n.disabled) {
      const id = TLS.sel,
        r = id && bdRow(id); /* DATE1: the month the panel shows (the user's date when set) */
      if (!r) return true;
      const k = +n.dataset.tlCalNav,
        mm = (r.buyMo || 0) + k;
      TLS.calDay = null;
      tlPick(((mm % 12) + 12) % 12, r.buyYear + Math.floor(mm / 12), null);
      return true;
    }
    return false;
  }
  /* keyboard: arrows move between days (left/right a day, up/down a week), Home/End the first/last day; Enter or Space (a native button press) picks */
  document.addEventListener('keydown', (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-tl-day]');
    if (!b) return;
    const all = [...b.parentElement.querySelectorAll('[data-tl-day]')],
      cur = +b.dataset.tlDay,
      step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let to = step ? cur + step : e.key === 'Home' ? 1 : e.key === 'End' ? all.length : 0;
    if (!to) return;
    e.preventDefault();
    to = Math.max(1, Math.min(all.length, to));
    all.forEach((x) => (x.tabIndex = -1));
    const nb = all[to - 1];
    nb.tabIndex = 0;
    nb.focus();
  });
