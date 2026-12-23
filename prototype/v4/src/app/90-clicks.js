  app.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('input,select,textarea,label.filebtn')) return;
    if (notesClick(t)) return;
    const snapEl = t.closest('[data-snap]');
    if (snapEl && !t.closest('button')) {
      const sid = snapEl.dataset.snap;
      ask = ask === 'snap:' + sid ? null : 'snap:' + sid;
      savedMsg = '';
      render();
      return;
    }
    const bpd = t.closest('[data-bought-paid]');
    if (bpd) {
      /* DATE1: Months already paid set to the months since the Bought on day (one tap, can be undone) */
      const hh = H(bpd.dataset.boughtPaid);
      if (hh && hh.status === 'owned' && hh.boughtOn) {
        const snap = JSON.stringify(S),
          n = E.monthsSince(hh.boughtOn, isoToday());
        setField('h.' + hh.id + '.paid', String(n));
        setUndo({ text: (hh.addr || 'Asset') + ': Months already paid set to ' + Math.round(+hh.paid || 0) + '.', label: hh.addr || 'Asset', snap, stay: true /* DATE1: shown on the asset page */ });
        save();
        render();
      }
      return;
    }
    if (timelineClick(t)) return;
    if (t.dataset.copyprompt !== undefined) {
      const m = document.getElementById('cpm');
      try {
        navigator.clipboard.writeText(PROMPT).then(
          () => {
            m.textContent = '✓ Copied. Paste it into any AI chat.';
          },
          () => {
            m.textContent = 'Could not copy — open “Show the prompt” and copy it by hand.';
          },
        );
      } catch (x) {
        m.textContent = 'Could not copy — open “Show the prompt” and copy it by hand.';
      }
      return;
    }
    if (t.dataset.readListing !== undefined) {
      const ta = document.querySelector('[data-listing-text]');
      readListing(ta ? ta.value : '');
      return;
    }
    if (t.dataset.applyListing) {
      applyListing(t.dataset.applyListing);
      return;
    }
    if (t.closest('[data-jaauto]')) {
      S.houses.forEach((h) => {
        h.jobPay = null;
      });
      setUndo(null);
      save();
      render();
      return true;
    }
    const ap = t.closest('[data-autopay]');
    if (ap) {
      S.g.autoPay = ap.dataset.autopay === 'on';
      setUndo(null);
      save();
      render();
      return;
    }
    const pg = t.closest('[data-page]');
    if (pg) {
      showPage(pg.dataset.page);
      return;
    }
    const thp = t.closest('[data-theme-pick]');
    if (thp) {
      UI.theme = thp.dataset.themePick;
      applyTheme();
      save();
      render();
      return;
    }
    const un = t.closest('[data-mv]');
    if (un) {
      UI.moneyView = ['future', 'todaySub'].indexOf(un.dataset.mv) >= 0 ? un.dataset.mv : 'today';
      syncMV();
      save();
      render();
      return;
    }
    const fv = t.closest('[data-finview]');
    if (fv) {
      UI.finView = fv.dataset.finview === 'real' ? 'real' : 'plan';
      save();
      render();
      return;
    }
    const sv = t.closest('[data-startview]');
    if (sv) {
      UI.startView = STARTVIEWS.indexOf(sv.dataset.startview) >= 0 ? sv.dataset.startview : 'both';
      applyStartView();
      save();
      render();
      return;
    }
    const oo = t.closest('[data-openon]');
    if (oo) {
      UI.openOn = PAGES.indexOf(oo.dataset.openon) >= 0 ? oo.dataset.openon : 'planned';
      save();
      render();
      return;
    }
    if (t.dataset.saveOpen !== undefined) {
      saveName = 'Portfolio ' + portNo();
      savedMsg = '';
      ask = 'save';
      render();
      const i = app.querySelector('[data-saved-name]');
      if (i) {
        i.focus();
        try {
          i.select();
        } catch (x) {}
      }
      return;
    }
    if (t.dataset.saveYes !== undefined) {
      if (doSave(saveName)) ask = null;
      render();
      return;
    }
    if (t.dataset.rename) {
      const x = SAVED.find((q) => q.id === t.dataset.rename);
      if (x) {
        renameName = x.name;
        savedMsg = '';
        ask = 'ren:' + x.id;
        render();
        const i = app.querySelector('[data-renamed-name]');
        if (i) {
          i.focus();
          try {
            i.select();
          } catch (e2) {}
        }
      }
      return;
    }
    if (t.dataset.renYes) {
      const x = SAVED.find((q) => q.id === t.dataset.renYes),
        old = x && x.name;
      if (x) {
        x.name = String(renameName).trim().slice(0, 60) || old;
        if (saveSaved()) savedMsg = 'Renamed to “' + x.name + '”.';
        else {
          x.name = old;
          savedMsg = 'Could not rename: this device has no storage space left.';
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.sdup) {
      const x = SAVED.find((q) => q.id === t.dataset.sdup);
      if (x) {
        if (SAVED.length >= MAXSAVED)
          savedMsg = 'You can keep up to ' + MAXSAVED + ' saved portfolios. Delete one first.';
        else {
          SAVED.splice(SAVED.indexOf(x) + 1, 0, {
            id: newSid(),
            name: (x.name + ' (copy)').slice(0, 60),
            ts: Date.now(),
            savedAt: new Date().toISOString(),
            state: JSON.parse(JSON.stringify(x.state)),
          });
          if (saveSaved()) savedMsg = 'Duplicated “' + x.name + '”.';
          else {
            SAVED.splice(SAVED.indexOf(x) + 1, 1);
            savedMsg = 'Could not duplicate: this device has no storage space left.';
          }
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.sdel) {
      ask = 'sdel:' + t.dataset.sdel;
      savedMsg = '';
      render();
      return;
    }
    if (t.dataset.sdelYes) {
      const i = SAVED.findIndex((q) => q.id === t.dataset.sdelYes);
      if (i >= 0) {
        const gone = SAVED.splice(i, 1)[0];
        if (saveSaved()) savedMsg = 'Deleted “' + gone.name + '”.';
        else {
          SAVED.splice(i, 0, gone);
          savedMsg = 'Could not delete: storage is unavailable.';
        }
      }
      ask = null;
      render();
      return;
    }
    if (t.dataset.load) {
      ask = 'load:' + t.dataset.load;
      savedMsg = '';
      render();
      return;
    }
    if (t.dataset.loadYes) {
      loadSaved(t.dataset.loadYes);
      return;
    }
    if (t.dataset.addOwned !== undefined) {
      UI.addOwned = true;
      UI.addType = 'house';
      UI.addLoan = '';
      UI.addKind = 'single';
      UI.addUnits = 2;
      UI.addPack = false;
      UI.addEx = '';
      exOpen = false;
      UI.addDeck = false;
      UI.addClassic = !AF_DECK_DEFAULT;
      if (AF_DECK_DEFAULT) afStart('house', true);
      else goto('add');
      return;
    }
    const vw = t.closest('[data-view]');
    if (vw) {
      UI.view = vw.dataset.view;
      prev = {};
      save();
      render();
      return;
    }
    const ex = t.closest('[data-exit]');
    if (ex) {
      const hh = H(routeOf().slice(2));
      if (hh) {
        hh.exit = ex.dataset.exit;
        if (hh.exit !== 'hold') UI.coll.exit = false; /* D4: the section with the month and the details opens */
        save();
        render();
        tlToast(
          hh.exit === 'sell'
            ? 'Sell chosen: set the month and the selling costs in Value-add & exit below.'
            : hh.exit === 'merge'
              ? 'Merge chosen: pick what it joins and the month in Value-add & exit below.'
              : 'Hold chosen: this asset stays in your plan.',
        );
        if (hh.exit !== 'hold') {
          const sx = document.querySelector('[data-testid=exit-section]');
          if (sx) sx.scrollIntoView({ block: 'nearest' });
        }
      }
      return;
    }
    if (t.dataset.tab) {
      UI.open = t.dataset.tab !== 'hide'; /* TT1: Show (both charts) or Hide; UI.tab is never changed */
      save();
      render();
      return;
    }
    const ib = t.closest('[data-info]');
    if (ib) {
      const key = ib.dataset.info,
        idx = [...app.querySelectorAll(`[data-info="${key}"]`)].indexOf(ib);
      if (infoKey === key && infoIdx === idx) closeInfo();
      else {
        infoKey = key;
        infoIdx = idx;
        placeInfo();
      }
      return;
    }
    if (t.dataset.addjob !== undefined) {
      const hourly = t.dataset.addjob === 'hourly';
      S.p.jobs.push(
        hourly
          ? {
              id: 'job' + Date.now().toString(36),
              name: 'Hourly job',
              kind: 'hourly',
              wage: 15,
              tips: 0,
              weeks: 50,
              hours: 25,
              raise: 0,
              tax: null,
              start: 0,
              end: null,
            }
          : {
              id: 'job' + Date.now().toString(36),
              name: 'New job',
              kind: 'salary',
              gross: 60000,
              raise: 0,
              tax: null,
              hours: 40,
              start: 0,
              end: null,
            },
      );
      S.p = E.normalizePersonal(S.p);
      save();
      render();
      return;
    }
    const jk = t.closest('[data-jobkind]');
    if (jk) {
      const [jid, kind] = jk.dataset.jobkind.split(':'),
        jb = S.p.jobs.find((q) => q.id === jid);
      if (jb) {
        jb.kind = kind;
        if (kind === 'hourly' && !(jb.wage > 0)) {
          jb.wage = 15;
          jb.hours = Math.min(jb.hours || 25, 40);
        }
        S.p = E.normalizePersonal(S.p);
        save();
        render();
      }
      return;
    }
    if (t.dataset.addplanned !== undefined) {
      S.p.planned.push({ id: 'pl' + Date.now().toString(36), name: 'New expense', amount: 10000, month: 12 });
      save();
      render();
      return;
    }
    if (t.dataset.addcap !== undefined) {
      S.p.capital.push({
        id: 'cap' + Date.now().toString(36),
        name: 'Partner or investor',
        amount: 100000,
        month: 12,
      });
      save();
      render();
      return;
    }
    if (t.dataset.dp) {
      ask = 'dp:' + t.dataset.dp;
      render();
      return;
    }
    if (t.dataset.dpYes) {
      const [kind, id] = t.dataset.dpYes.split(':'),
        key = { job: 'jobs', pl: 'planned', cap: 'capital' }[kind];
      if (key) S.p[key] = S.p[key].filter((q) => q.id !== id);
      ask = null;
      save();
      render();
      return;
    }
    if (t.dataset.add !== undefined) {
      if (E.TYPES[t.dataset.add]) {
        UI.addType = t.dataset.add;
        UI.addLoan = '';
      }
      UI.addKind = 'single';
      UI.addUnits = 2;
      UI.addPack = false;
      UI.addOwned = false;
      UI.addEx = '';
      exOpen = false;
      UI.addDeck = false;
      UI.addClassic = !AF_DECK_DEFAULT; /* the + Add row keeps the classic form; the deck opens from the summary's Add an asset (data-dkadd) */
      if (UI.addClassic) goto('add');
      else afStart(E.TYPES[t.dataset.add] ? t.dataset.add : 'house', false);
      return;
    }
    const at = t.closest('[data-addtype]');
    if (at) {
      UI.addType = at.dataset.addtype;
      UI.addLoan = '';
      UI.addEx = '';
      exOpen = false;
      render();
      return;
    }
    const ak = t.closest('[data-kind]');
    if (ak) {
      UI.addKind = ak.dataset.kind === 'multi' ? 'multi' : 'single';
      UI.addLoan = '';
      UI.addEx = '';
      exOpen = false;
      save();
      render();
      return;
    }
    const apr = t.closest('[data-preset]');
    if (apr) {
      const pk = /p$/.test(apr.dataset.preset);
      UI.addUnits = parseInt(apr.dataset.preset, 10);
      UI.addPack = pk;
      UI.addLoan = '';
      UI.addEx = '';
      save();
      render();
      return;
    }
    const apk = t.closest('[data-addpack]');
    if (apk) {
      UI.addPack = apk.dataset.addpack === '1';
      UI.addLoan = '';
      UI.addEx = '';
      save();
      render();
      return;
    }
    const hpk = t.closest('[data-pack]');
    if (hpk) {
      const hh = H(routeOf().slice(2));
      if (hh && E.isMulti(hh)) {
        hh.pack = hpk.dataset.pack === '1';
        save();
        render();
      }
      return;
    }
    const mfa = t.closest('[data-mf-accept],[data-mf-usebiz],[data-mf-dismiss],[data-mf-reset],[data-mf-acceptall],[data-mf-gmauto]');
    if (mfa) {
      if (mfa.dataset.mfGmauto) {
        S.p.gmAuto = mfa.dataset.mfGmauto === '1'; /* MF2 Settings switch: size-based manager pay on/off */
        save();
        render();
        return;
      }
      const d = mfa.dataset,
        use = (h) => {
          const sg = E.managerFeeSuggest(h);
          if (sg.pct != null && (h.type || 'house') !== 'business') {
            h.mgmtPct = sg.pct;
            h.mgmtSrc = 'area';
          }
        };
      if (d.mfUsebiz) {
        const hb = H(d.mfUsebiz);
        if (hb && isFinite(+d.pct)) {
          hb.managerPct = Math.min(100, Math.max(0, +d.pct));
          hb.mgmtSrc = 'typed';
        }
      } else if (d.mfAcceptall) E.managerFeePrompts(S).forEach((x) => use(H(x.id)));
      else {
        const hm = H(d.mfAccept || d.mfDismiss || d.mfReset);
        if (hm && d.mfAccept) use(hm);
        else if (hm && d.mfDismiss) hm.mgmtDismissed = true;
        else if (hm && d.mfReset) {
          hm.mgmtPct = null;
          hm.managerPct = null;
          hm.mgmtSrc = null;
          hm.mgmtDismissed = false;
          use(hm); /* auto = the area average when one exists (else the Settings rate / flat pay) */
        }
      }
      save();
      render();
      return;
    }
    const jr = t.closest('[data-jobreset]');
    if (jr) {
      const hj = H(jr.dataset.jobreset);
      if (hj) {
        hj.jobPay = null;
        save();
        render();
      }
      return;
    }
    const lo2 = t.closest('[data-loanopen]');
    if (lo2) {
      UI.addLoanOpen = !UI.addLoanOpen;
      save();
      render();
      const n = app.querySelector('[data-loanopen]');
      if (n) n.focus();
      return;
    }
    const am = t.closest('[data-addmore]');
    if (am) {
      UI.addMore = !UI.addMore;
      save();
      render();
      const n = app.querySelector('[data-addmore]');
      if (n) n.focus();
      return;
    }
    const pk = t.closest('[data-pickloan]');
    if (pk) {
      UI.addLoan = pk.dataset.pickloan;
      UI.addEx = '';
      render();
      return;
    }
    if (EXED) {
      const ee = t.closest('[data-exedit]');
      if (ee) {
        const sx = E.exampleShipped(ee.dataset.exedit);
        if (sx) {
          const cur = Object.assign({}, E.exOverrides()[sx.id] || {});
          exEdit = { id: sx.id, draft: cur, base: Object.assign({}, cur) };
          ask = null;
          exMsg = '';
          render();
          window.scrollTo(0, 0);
          const f0 = app.querySelector('[data-testid=ex-fields] input');
          if (f0) f0.focus({ preventScroll: true });
        }
        return;
      }
      if (t.closest('[data-exback],[data-excancel]')) {
        exBack();
        return;
      }
      if (t.closest('[data-exsave]')) {
        if (!exEdit) return;
        const sx = E.exampleShipped(exEdit.id),
          ok = E.exCommit(localStorage, sx.id, exEdit.draft);
        exStoreOK = ok;
        exCloseEditor(
          ok
            ? 'Saved: “' + sx.name + '” now starts from your numbers.'
            : 'Saved for now, but this device would not keep it.',
        );
        return;
      }
      if (t.closest('[data-exreset]')) {
        ask = 'exreset';
        render();
        const n = app.querySelector('[data-testid=ex-reset-confirm]');
        if (n) {
          n.scrollIntoView({ block: 'center' });
          n.focus();
        }
        return;
      }
      if (t.closest('[data-exreset-yes]')) {
        if (!exEdit) return;
        const sx = E.exampleShipped(exEdit.id);
        exStoreOK = E.exCommit(localStorage, sx.id, {});
        exCloseEditor('Reset “' + sx.name + '” to the original numbers.');
        return;
      }
      if (t.closest('[data-exdiscard-yes]')) {
        exCloseEditor('');
        return;
      }
    }
    const exo = t.closest('[data-exopen]');
    if (exo) {
      exOpen = !exOpen;
      exMsg = '';
      render();
      const n = app.querySelector('[data-exopen]');
      if (n) n.focus();
      return;
    }
    const exp = t.closest('[data-expick]');
    if (exp) {
      const ex = E.exampleById(exp.dataset.expick);
      if (ex) {
        UI.addEx = ex.id;
        UI.addLoan = ex.loanId;
        if (ex.cat === 'multi') {
          UI.addUnits = ex.units;
          UI.addPack = !!ex.pack;
        }
        exOpen = false;
        save();
        render();
        const n = app.querySelector('[data-exopen]');
        if (n) n.focus();
      }
      return;
    }
    if (t.closest('[data-exclear]')) {
      UI.addEx = '';
      UI.addLoan = '';
      save();
      render();
      const n = app.querySelector('[data-exopen]');
      if (n) n.focus();
      return;
    }
    if (t.dataset.confirmAdd) {
      const [tp, lid] = t.dataset.confirmAdd.split('|');
      {
        /* B3: nothing is made from the grey placeholder numbers: Address, Price and Rent / profit must be typed (a picked example supplies them) */
        const ex0 = !UI.addOwned && UI.addEx ? E.exampleById(UI.addEx) : null,
          mf0 = tp === 'house' && UI.addKind === 'multi',
          useEx0 = !!(ex0 && ex0.type === tp && ex0.cat === E.exCat(tp, mf0));
        if (E.addMissing(tp, UI.addF || {}, useEx0).length) {
          UI.addTried = true;
          render();
          const n0 = app.querySelector('[data-testid=add-missing]');
          if (n0) n0.scrollIntoView({ block: 'center' });
          return;
        }
      }
      UI.addTried = false;
      const own = !!UI.addOwned,
        mf = tp === 'house' && UI.addKind === 'multi',
        mu = Math.min(500, Math.max(2, Math.round(+UI.addUnits) || 2)),
        mp = mf && !!UI.addPack,
        ex = !own && UI.addEx ? E.exampleById(UI.addEx) : null,
        usex = ex && ex.type === tp && ex.cat === E.exCat(tp, mf),
        h = usex
          ? E.exampleAsset(ex)
          : E.newAsset(
              tp,
              lid,
              Object.assign(
                { fresh: true },
                own ? { status: 'owned', paid: 12 } : {},
                mf ? Object.assign({ kind: 'multi', units: mu, pack: mp }, E.mfDefaults(mu, mp)) : {},
              ),
            );
      UI.addEx = '';
      exOpen = false;
      UI.addKind = 'single';
      UI.addPack = false;
      UI.addOwned = false;
      E.register(S, h);
      S.houses.push(h);
      {
        const AF = UI.addF || {};
        if (AF.addr && AF.addr.trim()) Object.assign(h, addrFromTyped(AF.addr, tp === 'house' ? (mf ? (mp ? 'pack' : 'multi') : 'single') : tp)); /* AS2: a state, county or zip alone, or a pasted listing link */
        if (AF.price > 0) setField('h.' + h.id + '.price', String(AF.price));
        if (AF.rent > 0)
          setField(
            'h.' + h.id + '.' + (tp === 'business' ? 'revenue' : 'rent'),
            String(tp === 'business' ? Math.round((AF.rent * 100) / Math.max(1, E.marginOf(h))) : AF.rent),
          );
        if (AF.dp !== undefined) setField('h.' + h.id + '.dp', String(AF.dp));
        if (AF.rehab > 0) setField('h.' + h.id + '.capex', String(AF.rehab));
        if (AF.closing !== undefined && +h.price > 0) h.closingPct = Math.round(((AF.closing * 100) / h.price) * 1e4) / 1e4;
        if (AF.movein && own) h.boughtOn = AF.movein;
        if (AF.job !== undefined && !own) h.jobPay = Math.max(0, +AF.job || 0);
        if (AF.mgr !== undefined) {
          h[tp === 'business' ? 'managerPct' : 'mgmtPct'] = Math.min(tp === 'business' ? 100 : 30, AF.mgr);
          h.mgmtSrc = 'typed';
        } else {
          if (tp !== 'business' && h.mgmtPct == null) {
            h.mgmtPct = 0;
            h.mgmtSrc = 'blank';
          }
        } /* MF1: left blank = 0% (never a guess), flagged 'blank' so the asset page asks the user to fill it in; an example or building default that carries its own fee keeps it; a business has none, so its card asks */
        mfRearm();
        UI.addF = {};
        UI.addMore = false;
        UI.addLoanOpen = false;
      }
      UI.coll[(own ? 'cat-owned-' : 'cat-') + tp] = false;
      selId = null;
      page = own ? 'real' : 'planned';
      save();
      goto('h/' + h.id);
      return;
    }
    if (t.dataset.del) {
      ask = 'del:' + t.dataset.del;
      render();
      return;
    }
    if (t.dataset.loadreal !== undefined) {
      if (t.dataset.loadreal === 'yes') loadReal();
      else {
        ask = 'loadreal';
        render();
      }
      return;
    }
    if (t.dataset.clearAsk !== undefined) {
      ask = 'clearplan';
      render();
      return;
    }
    if (t.dataset.clearYes !== undefined) {
      clearPlanned();
      return;
    }
    if (t.dataset.delYes) {
      const gone = H(t.dataset.delYes);
      safeCopy('before removing an asset');
      logEv('removed', 'removed one asset');
      setUndo(gone ? { label: gone.addr, snap: JSON.stringify(S) } : null);
      S = E.without(S, t.dataset.delYes);
      E.relink(S);
      if (selId === t.dataset.delYes) selId = null;
      ask = null;
      save();
      goto('');
      render();
      return;
    }
    if (t.dataset.undo !== undefined) {
      if (undo && undo.snap) {
        logEv('undo', 'undo');
        S = E.normalize(JSON.parse(undo.snap));
        S.v = DATA_V;
        E.applyAdditions(S);
        if (undo.sid) {
          SAVED = SAVED.filter((q) => q.id !== undo.sid);
          saveSaved();
        }
        setUndo(null);
        page = 'planned';
        selId = null;
        save();
        render();
      }
      return;
    }
    if (t.dataset.vehon !== undefined) {
      VEH.on = t.dataset.vehon === 'on';
      vehSave();
      render();
      return;
    }
    if (t.dataset.vkind !== undefined || t.dataset.vcoll !== undefined) {
      const v = vehById(t.dataset.vkind !== undefined ? t.dataset.vkind : t.dataset.vcoll);
      if (v) {
        if (t.dataset.vkind !== undefined) v.kind = t.dataset.val;
        else v.coll = t.dataset.val === '1';
        Object.assign(v, E.vehClean(v));
        vehSave();
        render();
      }
      return;
    }
    if (t.dataset.vadd !== undefined) {
      vehAdd('car');
      render();
      return;
    }
    if (t.dataset.vopen !== undefined) {
      vehOpen = vehOpen === t.dataset.vopen ? '' : t.dataset.vopen;
      ask = null;
      render();
      return;
    }
    if (t.dataset.vdel !== undefined) {
      ask = 'vdel:' + t.dataset.vdel;
      render();
      return;
    }
    if (t.dataset.vdelYes !== undefined) {
      VEH.items = VEH.items.filter((v) => v.id !== t.dataset.vdelYes);
      vehOpen = '';
      ask = null;
      vehSave();
      render();
      return;
    }
    if (t.dataset.migDismiss !== undefined) {
      UI.migNote = null;
      save();
      render();
      return;
    }
    if (t.dataset.undoDismiss !== undefined) {
      setUndo(null);
      render();
      return;
    }
    if (t.dataset.askCancel !== undefined) {
      ask = null;
      pendingImport = null;
      render();
      return;
    }
    if (t.dataset.hidelegend !== undefined) {
      UI.hideLegend = true;
      save();
      render();
      return;
    }
    if (D) {
      /* safety copies, the anomaly notices and the bug report */
      const sr = t.closest('[data-safe-restore]');
      if (sr) {
        ask = 'srest:' + sr.dataset.safeRestore;
        render();
        return;
      }
      const sry = t.closest('[data-safe-restore-yes]');
      if (sry) {
        restoreSafety(+sry.dataset.safeRestoreYes);
        return;
      }
      const scp = t.closest('[data-safe-copy]');
      if (scp) {
        safeCopyText(+scp.dataset.safeCopy);
        return;
      }
      const bn = t.closest('[data-bugnum]');
      if (bn) {
        bugNums = bn.dataset.bugnum === 'on';
        bugShown = false;
        render();
        return;
      }
      if (t.closest('[data-bugcopy]')) {
        copyBug();
        return;
      }
      if (t.closest('[data-bugissue]')) {
        openIssue();
        return;
      }
      if (t.closest('[data-stale-reload]')) {
        location.reload();
        return;
      }
      if (t.closest('[data-anom-copy]')) {
        quickCopy();
        return;
      }
      if (t.closest('[data-anom-dismiss]')) {
        anomActive().forEach((c) => {
          ANOMDIS[c] = 1;
        });
        ANOMCOPIED = false;
        injectNotes();
        return;
      }
      if (t.closest('[data-replaced-restore]')) {
        const cand = D.restoreCandidate(safeList(), S);
        if (cand) restoreSafety(cand.ts, true);
        return;
      }
      if (t.closest('[data-replaced-dismiss]')) {
        delete DG.flags.replaced;
        DG.fp = D.fingerprint(S, NOW());
        dgSave();
        injectNotes();
        return;
      }
    }
    const cs = t.closest('[data-coll]');
    if (cs) {
      const id = cs.dataset.coll,
        cur = UI.coll[id] === undefined ? !!CDEF[id] : UI.coll[id],
        had = document.activeElement === cs;
      UI.coll[id] = !cur;
      save();
      render();
      if (had) {
        const n = app.querySelector(`[data-coll="${id}"]`);
        if (n) n.focus();
      }
      return;
    }
    if (t.dataset.status) {
      const h = H(routeOf().slice(2));
      if (h.status === t.dataset.status) return;
      if (t.dataset.status === 'owned') markBought(h);
      else unmarkBought(h);
      return;
    }
    const ca = t.closest('[data-closing-auto]');
    if (ca) {
      const hc = H(ca.dataset.closingAuto),
        lc = hc && E.loanById(hc.loanId);
      if (hc) {
        hc.closingPct = lc ? lc.closing : null;
        save();
        render();
      }
      return;
    }
    const au = t.closest('[data-arv-auto]');
    if (au) {
      const hh = H(au.dataset.arvAuto);
      if (hh && (hh.capex > 0 || hh.comp > 0)) {
        hh.arvAuto = true;
        hh.gain = null;
        hh.arv = E.autoArv(hh);
        save();
        render();
      }
      return;
    } /* Use auto: the appraisal follows the budget again */
    if (t.dataset.export !== undefined) {
      exportOpen = !exportOpen;
      if (exportOpen) {
        try {
          localStorage.setItem('rep-v4-backup', String(Date.now()));
        } catch (x) {}
      }
      render();
      return;
    }
    if (t.dataset.copybackup !== undefined) {
      const m = document.getElementById('cbm'),
        ta = document.getElementById('bkout');
      const fail = () => {
        ta.focus();
        ta.select();
        m.textContent = 'Select the text above and copy it by hand.';
      };
      try {
        navigator.clipboard.writeText(ta.value).then(() => {
          m.textContent = 'Copied.';
        }, fail);
      } catch (x) {
        fail();
      }
      return;
    }
    if (t.dataset.restoreText !== undefined) {
      const ta = document.getElementById('bkin');
      stageBackup(ta ? ta.value : '');
      return;
    }
    if (t.dataset.importYes !== undefined) {
      safeCopy('before restoring a backup');
      logEv('import', 'backup restored');
      const bk = { saved: pendingImport.saved, openOn: pendingImport.openOn, exOv: pendingImport.exOv, vehicles: pendingImport.vehicles, money: pendingImport.money };
      S = E.normalize(pendingImport);
      E.pinSync(S, isoToday()); /* PIN1: a backup carries each pinned date's calendar month (buyYm); a backup made before PIN1 has none and counts from today (it has no date of its own) */
      delete S.saved;
      delete S.openOn;
      delete S.exOv;
      delete S.vehicles;
      delete S.money;
      const mnr = bk.money !== undefined ? mnRestore(bk.money) : 'none'; /* INT3: an old backup without money accounts leaves the ledger on this device alone; INT5: so does any backup when the device has one */
      if (Array.isArray(bk.vehicles)) {
        VEH.items = E.vehList(bk.vehicles);
        vehSave();
      } /* an old backup without vehicles leaves the ones on this device alone */
      if (EXED && bk.exOv && typeof bk.exOv === 'object') {
        try {
          exStoreOK = E.exImport(bk.exOv, localStorage);
        } catch (e2) {
          exStoreOK = false;
        }
      }
      /* an old backup without example edits leaves the ones on this device alone */ if (!S.p)
        S.p = E.samplePersonal();
      S.v = DATA_V;
      E.applyAdditions(S);
      fixOrder(S);
      if (Array.isArray(bk.saved)) {
        SAVED = cleanSaved(bk.saved);
        saveSaved();
      }
      if (PAGES.indexOf(bk.openOn) >= 0) UI.openOn = bk.openOn;
      page = UI.openOn;
      pendingImport = null;
      bkText = ''; /* the pasted text was used: do not leave the old backup in the box (a failed read still keeps it, D4) */
      notice = '';
      setUndo(MN_RESTORE_MSG[mnr] ? { text: MN_RESTORE_MSG[mnr], label: 'money records' } : null); /* INT5 (E-INT5-3): a plain note, no Undo (no snap) */
      save();
      goto('');
      render();
      return;
    }
    {
      const bt = t.closest('button') || t,
        sc = SCN.find((x) => bt.dataset[x.k] !== undefined || bt.dataset[x.k + 'Yes'] !== undefined);
      if (sc) {
        if (bt.dataset[sc.k + 'Yes'] !== undefined) loadScenario(sc);
        else {
          ask = sc.k;
          render();
        }
        return;
      }
    }
    const om = t.closest('[data-ordmove]');
    if (om) {
      const [id, d] = om.dataset.ordmove.split(':'),
        ids = E.plannedIds(S),
        i = ids.indexOf(id),
        j = i + +d;
      if (i >= 0 && j >= 0 && j < ids.length) {
        const before = JSON.stringify(S),
          hh = H(id),
          r0 = E.moveTo(S, id, j + 1);
        if (r0.changed) {
          setUndo({
            text: 'Moved ' + hh.addr + ' to #' + r0.pos + '. Every number is updated.',
            label: hh.addr,
            snap: before,
            order: true,
          });
          save();
        }
        render();
        const nb =
          app.querySelector(`[data-ordmove="${id}:${d}"]`) ||
          app.querySelector(`[data-ordmove="${id}:${-d}"]`);
        if (nb && !nb.disabled) nb.focus();
      }
      return;
    }
    const ot = t.closest('[data-ordtop]');
    if (ot) {
      const id = ot.dataset.ordtop,
        hh = H(id),
        before = JSON.stringify(S),
        r0 = E.moveTo(S, id, 1);
      if (r0.changed) {
        setUndo({
          text: 'Moved ' + hh.addr + ' to the top (#1). Every number is updated.',
          label: hh.addr,
          snap: before,
          order: true,
        });
        save();
      }
      render();
      return;
    }
    const mvb = t.closest('[data-move]');
    if (mvb) {
      const [id, d] = mvb.dataset.move.split(':');
      moveBy(id, +d);
      return;
    }
    const dpb = t.closest('[data-dup]');
    if (dpb) {
      const c = E.duplicate(S, dpb.dataset.dup);
      if (c) {
        ask = null;
        UI.coll['cat-' + (c.type || 'house')] = false;
        save();
        if (routeOf().startsWith('h/')) {
          selId = null;
          keepScrollY = window.scrollY; /* D3: the copy is the same page: same scroll position, sections stay open */
          window.__dc1Route = 'h/' + c.id + '|' + UI.view;
          goto('h/' + c.id);
        } else {
          selId = c.id;
          page = 'planned';
          /* the copy is always planned */ render();
        }
      }
      return;
    }
    const rwEl = t.closest('[data-row]');
    if (rwEl && !t.closest('[data-go]') && !t.closest('.panel')) {
      if (Date.now() - lastDragEnd < 350) return;
      if (t.closest('[data-panel]')) {
        selId = selId === rwEl.dataset.row ? null : rwEl.dataset.row;
        ask = null;
        render();
        return;
      }
      if (!t.closest('select,input,textarea,a,[data-info],button:not(.addrbtn)')) {
        goto('h/' + rwEl.dataset.row);
        return;
      }
    }
    const go = t.closest('[data-go]');
    if (go) goto(go.dataset.go);
  });

  /* SP1b: Escape in a confirm dialog = Cancel (nothing changes) */
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const c = app.querySelector('.confirm[role=alertdialog] [data-ask-cancel]');
    if (c) {
      e.preventDefault();
      c.click();
    }
  });
  app.addEventListener('keydown', (e) => {
    const el = e.target && e.target.closest && e.target.closest('[data-snap]');
    if (el && el === e.target && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      el.click();
    }
  });
