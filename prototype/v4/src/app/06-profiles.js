  /* ---------- ACC2: two accounts (portfolios) on one device, switched from the header. Runs BEFORE any portfolio is read (like the gate above).
     Account 1 is exactly what the app has always stored: nothing about it moves or is rewritten. Account 2 keeps its own copy of every app key under the prefix
     'rep-acct2:' and its own IndexedDB database ('rep-v4-store-acct2'), through the same kind of storage look-alike the gate uses. A switch saves the open account,
     writes the one-line index (data/profiles.js) and reloads the page onto the other account, so the two can never mix. No server, no sign-in. It is off while the
     sign-in gate (ACC1a) is on: that has its own per-person storage. ---------- */
  const PFD = RepData.profiles;
  const PF = { on: !ACCT.on && !!rawLS, idx: { active: 1, has2: false, names: ['Account 1', 'Account 2'], pendingDelete: false }, ui: null, msg: '', busy: false };
  const PF_IDB = RepData.DB_NAME + '-' + PFD.IDB_SUFFIX;
  /* remove Account 2 from this device: its keys, then its IndexedDB database (waits a moment for a closing page to let go) */
  const pfPurge = () =>
    new Promise((res) => {
      let ok = false,
        done = false;
      try {
        ok = PFD.removeAccount2(rawLS);
      } catch (e) {}
      const fin = (v) => {
        if (!done) {
          done = true;
          res(ok && v);
        }
      };
      if (typeof indexedDB === 'undefined') return fin(true);
      try {
        const q = indexedDB.deleteDatabase(PF_IDB);
        q.onsuccess = () => fin(true);
        q.onerror = () => fin(false);
        q.onblocked = () => setTimeout(() => fin(false), 2500);
      } catch (e) {
        fin(false);
      }
    });
  if (PF.on) {
    PF.idx = PFD.readIndex(rawLS);
    if (PF.idx.pendingDelete && !PF.idx.has2 && (await pfPurge())) {
      PF.idx.pendingDelete = false;
      PFD.writeIndex(rawLS, PF.idx);
    }
    if (PF.idx.has2 && PF.idx.active === 2) {
      const sh2 = PFD.shim(rawLS);
      Object.defineProperty(window, 'localStorage', { configurable: true, get: () => sh2 });
      RepData.setAccount(PFD.IDB_SUFFIX);
    }
  }
  const pfName = (n) => PF.idx.names[(n || PF.idx.active) - 1];
  /* save the open account and say whether it landed: '' = saved, otherwise the reason */
  async function pfFlush() {
    try {
      if (IDBMODE) {
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (IDB_DIRTY || IDB_BUSY || RW.ok === false) {
          IDB_DIRTY = true;
          if (!IDB_BUSY) idbPump();
          for (let i = 0; i < 80 && (IDB_BUSY || IDB_DIRTY) && !STALE; i++) {
            await IDBP;
            if (IDB_BUSY || IDB_DIRTY) await new Promise((r) => setTimeout(r, 25));
          }
        }
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (IDB_BUSY || IDB_DIRTY || !storageOK || RW.ok === false) return 'your latest changes could not be saved on this device (' + (RW.err || 'storage may be full') + '). Nothing was changed.';
      } else {
        save();
        if (STALE) return 'this page is not allowed to save right now (another tab changed the portfolio). Reload the app first.';
        if (!storageOK || RW.ok === false) return 'your latest changes could not be saved on this device (' + (RW.err || 'storage may be full') + '). Nothing was changed.';
      }
    } catch (e) {
      return 'saving failed (' + String((e && e.message) || e).slice(0, 60) + '). Nothing was changed.';
    }
    return '';
  }
  /* save, write the index, reload. mut(idx) returns the new index; pre() may write Account 2's first data and returns false on failure. Any failure leaves everything as it was. */
  async function pfCommit(mut, pre) {
    if (PF.busy) return;
    PF.busy = true;
    PF.msg = '';
    const bad = await pfFlush();
    if (bad) {
      PF.busy = false;
      PF.msg = 'Did not switch: ' + bad;
      return render();
    }
    /* a second tab may have changed the accounts since this page loaded: never write from a stale view */
    if (JSON.stringify(PFD.readIndex(rawLS)) !== JSON.stringify(PF.idx)) {
      PF.busy = false;
      PF.ui = null;
      PF.msg = 'Did not switch: the accounts were changed in another tab. Reload this page and try again. Nothing was changed.';
      return render();
    }
    const next = mut({ active: PF.idx.active, has2: PF.idx.has2, names: PF.idx.names.slice(), pendingDelete: PF.idx.pendingDelete });
    let wrote = true;
    if (pre) wrote = await pre();
    if (!wrote || !PFD.writeIndex(rawLS, next)) {
      if (pre && !PF.idx.has2) PFD.removeAccount2(rawLS);
      PF.busy = false;
      PF.msg = 'Did not switch: this device could not store the account setting (storage may be full). Nothing was changed.';
      return render();
    }
    PF.idx = PFD.readIndex(rawLS);
    location.reload();
  }
  const pfEmptyState = () => {
    const s = E.seedPlan();
    s.houses = [];
    s.g = Object.assign({}, E.GDEF);
    s.p = E.samplePersonal();
    s.seq = 0;
    s.v = DATA_V;
    return s;
  };
  async function pfAdd(empty) {
    PF.idx = PFD.readIndex(rawLS);
    if (PF.idx.has2) {
      /* another tab already made Account 2: adding again would write over its portfolio */
      PF.ui = null;
      PF.msg = 'Did not add: a second account already exists (it was made in another tab). Nothing was changed.';
      return render();
    }
    if (PF.idx.pendingDelete && !(await pfPurge())) {
      PF.msg = 'Did not switch: the old Account 2 is still being removed. Close other tabs of this app and try again.';
      PF.busy = false;
      return render();
    }
    return pfCommit(
      (i) => Object.assign(i, { has2: true, active: 2, pendingDelete: false }),
      async () => {
        if (!PF.idx.has2 && rawLS.getItem(PFD.PREFIX + 'rep-v4') != null) return false; /* never write over account-2 data that already exists */
        if (!empty) return true; /* the example plan is what an account with nothing stored starts on */
        try {
          const sh = PFD.shim(rawLS);
          const js = JSON.stringify(pfEmptyState());
          sh.setItem('rep-v4', js);
          return sh.getItem('rep-v4') === js;
        } catch (e) {
          return false;
        }
      },
    );
  }
  const pfBar = () => {
    if (!PF.on) return '';
    const i = PF.idx,
      other = i.active === 1 ? 2 : 1;
    let panel = '';
    const msg = PF.msg ? `<p class="note pfmsg" role="status" data-testid="acct-msg">${esc(PF.msg)}</p>` : '';
    const cancel = '<button type="button" class="btn plain" data-pf="cancel" data-ask-cancel data-testid="acct-cancel">Cancel</button>';
    if (PF.ui === 'menu')
      panel = `<div class="pfpanel" data-testid="acct-menu" role="group" aria-label="Accounts"><p class="pfhead">Two accounts on this device${infoBtn('accounts')}</p>
        ${i.has2 ? `<button type="button" class="btn plain" data-pf="switch" data-testid="acct-opt-switch">Switch to ${esc(pfName(other))}</button>` : ''}
        <button type="button" class="btn plain" data-pf="rename" data-testid="acct-opt-rename">Rename ${esc(pfName())}</button>
        ${!i.has2 ? '<button type="button" class="btn plain" data-pf="add" data-testid="acct-opt-add">Add a second account</button>' : ''}
        ${i.has2 && i.active === 2 ? `<button type="button" class="btn plain dngrow" data-pf="del" data-testid="acct-opt-delete">Delete ${esc(pfName(2))}</button>` : ''}
        ${i.has2 && i.active === 1 ? `<p class="note">To delete ${esc(pfName(2))}, switch to it first.</p>` : ''}${msg}</div>`;
    else if (PF.ui === 'rename')
      panel = `<div class="pfpanel" data-testid="acct-rename" role="group" aria-label="Rename this account"><label class="f"><span class="lb">Name (up to ${PFD.MAXNAME} characters)</span><span class="iw"><input type="text" id="pf-name" maxlength="${PFD.MAXNAME}" autocomplete="off" autocorrect="off" enterkeyhint="done" data-testid="acct-name-input" aria-label="Account name" value="${esc(pfName())}"></span></label><button type="button" class="btn" data-pf="rename-save" data-testid="acct-name-save">Save name</button>${cancel}${msg}</div>`;
    else if (PF.ui === 'add')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Add a second account" data-testid="acct-add-box"><p>Add a second account with its own portfolio. Your current one stays exactly as it is. How should the new one start?</p><button type="button" class="btn" data-pf="add-example" data-testid="acct-add-example">Start from the example plan</button><button type="button" class="btn" data-pf="add-empty" data-testid="acct-add-empty">Start empty</button>${cancel}${msg}</div>`;
    else if (PF.ui === 'del')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Delete this account" data-testid="acct-delete-box"><p>This will permanently delete ${esc(pfName(2))} and its whole portfolio from this device: its assets, settings, notes and Saved list. ${esc(pfName(1))} is not touched. This cannot be undone.</p><button type="button" class="btn plain" data-pf="backup" data-testid="acct-delete-backup">Save a backup file first</button><button type="button" class="btn danger" data-pf="del-yes" data-testid="acct-delete-yes">Yes, delete ${esc(pfName(2))}</button>${cancel}${msg}</div>`;
    else if (PF.msg) panel = msg;
    return `<div class="pfbar" data-testid="acct-bar"><button type="button" class="pfsw" data-pf="toggle" data-testid="acct-switch" aria-haspopup="true" aria-expanded="${PF.ui === 'menu'}" aria-label="Account: ${esc(pfName())}. Open the account menu"><span class="pfn">${esc(pfName())}</span><span class="pfc" aria-hidden="true">▾</span></button>${infoBtn('accounts')}${panel}</div>`;
  };
  document.getElementById('app').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pf]');
    if (!b || !PF.on) return;
    const a = b.dataset.pf;
    PF.msg = a === 'toggle' || a === 'cancel' ? '' : PF.msg;
    if (a === 'toggle') PF.ui = PF.ui ? null : 'menu';
    else if (a === 'cancel') PF.ui = null;
    else if (a === 'rename') PF.ui = 'rename';
    else if (a === 'add') PF.ui = 'add';
    else if (a === 'del') PF.ui = 'del';
    else if (a === 'switch') return pfCommit((i) => Object.assign(i, { active: i.active === 1 ? 2 : 1 }));
    else if (a === 'add-example') return pfAdd(false);
    else if (a === 'add-empty') return pfAdd(true);
    else if (a === 'backup') {
      PF.msg = acctBackupFile() ? 'A backup file was saved.' : 'Could not save a backup file here. Use Settings > Backup and restore instead.';
    } else if (a === 'del-yes') return pfCommit((i) => Object.assign(i, { active: 1, has2: false, pendingDelete: true }));
    else if (a === 'rename-save') {
      const el = document.getElementById('pf-name'),
        idx = Object.assign({}, PF.idx, { names: PF.idx.names.slice() });
      idx.names[PF.idx.active - 1] = PFD.cleanName(el ? el.value : '', PF.idx.active);
      if (PFD.writeIndex(rawLS, idx)) {
        PF.idx = PFD.readIndex(rawLS);
        PF.ui = null;
        PF.msg = '';
      } else PF.msg = 'Did not rename: this device could not store it (storage may be full).';
    }
    render();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && PF.on && PF.ui && !PF.busy) {
      PF.ui = null;
      PF.msg = '';
      render();
    }
  });
