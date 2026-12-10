  /* ---------- Saved page: portfolios kept on this device ---------- */
  const savedMemo = new Map();
  /* D1: the green Saved / Duplicated / Renamed banner leaves by itself (same idea as the 'Kept $3,600' note) */
  let savedMsgT = null,
    savedMsgSeen = '';
  const armSavedMsg = () => {
    if (!savedMsg) {
      savedMsgSeen = '';
      return;
    }
    if (savedMsgSeen === savedMsg && savedMsgT) return;
    savedMsgSeen = savedMsg;
    clearTimeout(savedMsgT);
    savedMsgT = setTimeout(() => {
      savedMsgT = null;
      savedMsg = '';
      savedMsgSeen = '';
      document.querySelectorAll('[data-testid=saved-msg]').forEach((n) => n.remove());
    }, 4000);
  };
  const statsOf = (rec) => {
    const k = rec.id + ':' + rec.ts + ':' + UI.unit + ':' + FY(rec.state);
    let m = savedMemo.get(k);
    if (!m) {
      try {
        const st = E.normalize(JSON.parse(JSON.stringify(rec.state)));
        if (!st.p) st.p = E.samplePersonal();
        st.p = E.normalizePersonal(st.p);
        const p = E.plan(st),
          q = E.realPlan(st, p),
          qf = E.realPlan(st, p, FY(st) * 12),
          pf = UI.unit === 'future' ? qf : q,
          pa = UI.unit === 'future' ? q : qf;
        m = {
          n: st.houses.length,
          nw: pf.horizon.nw,
          cf: hzCf(pf),
          nwA: pa.horizon.nw,
          cfA: hzCf(pa),
          yrs: Math.round(p.planM / 12),
        };
        savedMemo.set(k, m);
      } catch (e) {
        m = null;
      }
    }
    return m;
  };
  const savedDate = (rec) => {
    const d = rec.savedAt ? new Date(rec.savedAt) : rec.ts > 0 ? new Date(rec.ts) : null;
    return d && !isNaN(d) ? d : null;
  };
  /* read-only look inside a saved portfolio: nothing here touches the working portfolio */
  const snapshotView = (rec) => {
    const st = rec.state || {},
      g = st.g || {},
      hs = (st.houses || []).map((h, i) => {
        const T = E.TYPES && E.TYPES[h.type],
          kind = h.kind === 'multi' ? 'Multi-family (' + (+h.units || 2) + ' units)' : T ? T.label : String(h.type || 'Asset'),
          when = h.status === 'owned' ? (h.boughtOn ? 'Bought ' + esc(h.boughtOn) : 'Owned') : 'Planned (buy #' + (i + 1) + ')',
          loan = +h.dp >= 100 ? 'Cash purchase' : 'Loan: ' + (100 - (+h.dp || 0)) + '% financed, ' + (+h.rate || 0) + '%, ' + Math.round((+h.term || 0) / 12) + ' yr';
        return `<li data-testid="snap-asset"><b>${i + 1}. ${esc(h.addr || 'Untitled asset')}</b><small class="smeta" style="display:block">${esc(kind)} · price ${$f(+h.price || 0)} · ${when}<br>${loan} · ${h.type === 'business' ? 'owner profit' : 'rent'} ${$f(+h.rent || 0)}/mo</small></li>`;
      });
    const rows = [['Vacancy', g.vac, '%'], ['Management', g.mgmt, '%'], ['Repairs', g.maint, '%'], ['Appreciation', g.appr, '%/yr'], ['Plan length', g.planYears, ' yr'], ['Months between purchases', g.gap, ''], ['Other debt payments', g.otherDebt, '/mo']]
      .filter((r) => r[1] !== undefined && r[1] !== null && r[1] !== '')
      .map((r) => esc(r[0]) + ' ' + esc(String(r[1])) + r[2]);
    return `<div style="margin-top:6px;border-top:1px solid #8884;padding-top:4px" data-testid="saved-snapshot"><p class="note" style="margin:6px 0">Read-only. Looking here changes nothing in your portfolio.</p><ol style="margin:0;padding:0;list-style:none">${hs.join('') || '<li>No assets</li>'}</ol><p class="note" data-testid="snap-settings">Finance settings saved with it: ${rows.join(' · ') || 'none'}</p></div>`;
  };
  function savedPage(pl) {
    const th = pl.horizon,
      yrs = Math.round(pl.planM / 12),
      nm = (id) => {
        const x = SAVED.find((q) => q.id === id);
        return x ? x.name : '';
      };
    const form =
      ask === 'save'
        ? `<div class="confirm" data-testid="save-form" role="group" aria-label="Save current portfolio"><label class="f"><span class="lb">Name</span><span class="iw"><input type="text" data-saved-name autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" data-testid="save-name" maxlength="60" aria-label="Name for this saved portfolio" value="${esc(saveName)}"></span></label><button class="btn" data-save-yes data-testid="save-confirm">Save</button><button class="btn plain" data-ask-cancel>Cancel</button></div>`
        : `<button class="btn" data-save-open data-testid="save-current">Save current portfolio</button>`;
    const cards = SAVED.map((rec) => {
      const m = statsOf(rec),
        id = rec.id,
        d = savedDate(rec);
      const snapOpen = ask === 'snap:' + id;
      const info = `<div style="cursor:pointer;min-height:44px" data-snap="${id}" role="button" tabindex="0" aria-expanded="${snapOpen}" data-testid="saved-info">
        <div class="smeta" data-testid="saved-date">${d ? 'Saved ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date unknown'}</div>
        ${m ? `<div class="sstat"><span data-testid="saved-assets"><b>${m.n}</b> asset${m.n === 1 ? '' : 's'}</span><span data-testid="saved-nw">Net worth <b>${$f(m.nw)}</b></span><span data-testid="saved-cf">Cash flow (rent + job) <b class="${cfc(m.cf)}">${$s(m.cf)}/mo</b></span></div><div class="smeta" data-testid="saved-alt">${$f(m.nwA)} and ${$s(m.cfA)}/mo ${altLbl()}</div><div class="smeta" data-testid="saved-scope">whole portfolio (planned and bought) · numbers at year ${m.yrs}, in ${UNIT()}</div>` : '<p class="note">This saved portfolio could not be read.</p>'}
        <div class="smeta">${snapOpen ? 'Tap to hide what is in it' : 'Tap to see what is in it'}</div></div>${snapOpen ? snapshotView(rec) : ''}`;
      return `<section class="card scard" data-testid="saved-card" data-sid="${id}">
        ${ask === 'ren:' + id ? `<label class="f"><span class="lb">Name</span><span class="iw"><input type="text" data-renamed-name autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" data-testid="rename-input" maxlength="60" aria-label="New name" value="${esc(renameName)}"></span></label><button class="btn" data-ren-yes="${id}" data-testid="rename-confirm">Save name</button><button class="btn plain" data-ask-cancel>Cancel</button>` : `<b class="sname" data-testid="saved-name">${esc(rec.name)}</b>`}
        ${ask === 'ren:' + id ? '' : info}
        ${ask === 'load:' + id ? confirmBox('Replace your current portfolio with “' + esc(rec.name) + '”? Your current portfolio is saved here first, so nothing is lost, and Undo brings it back.', 'data-load-yes="' + id + '" data-testid="load-confirm"', 'Yes, replace it') : ask === 'sdel:' + id ? confirmBox('Delete “' + esc(rec.name) + '”? This cannot be undone.', 'data-sdel-yes="' + id + '" data-testid="delete-confirm"', 'Yes, delete') : `<div class="sact"><button class="btn" data-load="${id}" data-testid="saved-open">Replace current portfolio</button><button class="pbtn" data-rename="${id}" data-testid="saved-rename">Rename</button><button class="pbtn" data-sdup="${id}" data-testid="saved-duplicate">Duplicate</button><button class="pbtn" data-sdel="${id}" data-testid="saved-delete">Delete</button></div>`}</section>`;
    }).join('');
    return `<div class="sec">Saved portfolios${infoBtn('saved')}</div><section class="card" data-testid="save-card"><p class="note" style="margin:4px 0 8px" data-testid="save-now">${isExample() ? 'Built-in example plan, not your data. ' : ''}Working portfolio now (whole portfolio, planned and bought): ${S.houses.length} asset${S.houses.length === 1 ? '' : 's'} · net worth ${$f(th.nw)} · cash flow (rent + job) ${$s(hzCf(pl))}/mo in year ${yrs} (${UNIT()}). The Planned and Real pages each show their own part of this.</p>${savedMsg ? `<div class="warnbox okbox" data-testid="saved-msg">${esc(savedMsg)}</div>` : ''}${form}</section>
      ${SAVED.length ? cards : '<p class="note" style="margin:8px 4px" data-testid="saved-empty">Nothing saved yet.</p>'}
      ${SAVED.length ? '<p class="note" style="margin:0 4px">Stays on this device and in your backup. Replacing your portfolio saves the current one first; Undo brings it back.</p>' : ''}<section class="card" data-testid="clear-card"><b class="sn">Planned portfolio</b><p class="note" style="margin:4px 0 8px">${planCount()} planned asset${planCount() === 1 ? '' : 's'} in the working portfolio.</p>${ask === 'clearplan' ? clearBox() : `<button class="btn danger-o" data-clear-ask data-testid="saved-clear-plan">Remove every planned asset</button>`}</section>`; /* the saved list comes before the destructive clear-the-plan card */
  }

