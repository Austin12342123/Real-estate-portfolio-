  /* ---------- ACC2: two accounts (portfolios) on one device, switched from the header. Runs BEFORE any portfolio is read (like the gate above).
     Account 1 is exactly what the app has always stored: nothing about it moves or is rewritten. Account 2 keeps its own copy of every app key under the prefix
     'rep-acct2:' and its own IndexedDB database ('rep-v4-store-acct2'), through the same kind of storage look-alike the gate uses. A switch saves the open account,
     writes the one-line index (data/profiles.js) and reloads the page onto the other account, so the two can never mix. No server, no sign-in. It is off while the
     sign-in gate (ACC1a) is on: that has its own per-person storage. ---------- */
  const PFD = RepData.profiles;
  const PF = { on: !ACCT.on && !!rawLS, idx: { active: 1, has2: false, names: ['Account 1', 'Account 2'], pendingDelete: false }, ui: null, msg: '', busy: false, opener: '' };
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
  /* focus: opening a panel moves focus into it; closing it (Cancel, Done, Save, Escape, a pick) returns focus to the control that opened it, so a redraw never drops focus on the page body */
  const pfFocus = (sel) => {
    const n = sel && document.querySelector('#app ' + sel);
    if (n && n.focus) {
      n.focus({ preventScroll: true });
      return document.activeElement === n;
    }
    return false;
  };
  function pfRender(open) {
    render();
    pfSettle(open);
    setTimeout(() => pfSettle(open, true), 0); /* the page's own Cancel handler redraws once more after this one: put focus back again if that dropped it */
  }
  function pfSettle(open, again) {
    if (!PF.on || routeOf() !== 'account') return;
    const ae = document.activeElement,
      lost = !ae || ae === document.body || !document.getElementById('app').contains(ae);
    if (again && !lost) return;
    const first = open && PF.ui ? { photo: '.pfpick .pfopt', rename: '#pf-name', add: '.pfpanel [data-ask-cancel]', del: '.pfpanel [data-ask-cancel]' }[PF.ui] : '';
    if (first && pfFocus(first)) return;
    if (!open && !PF.ui && PF.opener && pfFocus('[data-testid="' + PF.opener + '"]')) return;
    if (lost) pfFocus(PF.ui ? '.pfpanel button, .pfpanel input' : '[data-testid="acct-avatar-big"]') || pfFocus('[data-testid="acct-back"]');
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
      return pfRender();
    }
    /* a second tab may have changed the accounts since this page loaded: never write from a stale view */
    if (JSON.stringify(PFD.readIndex(rawLS)) !== JSON.stringify(PF.idx)) {
      PF.busy = false;
      PF.ui = null;
      PF.msg = 'Did not switch: the accounts were changed in another tab. Reload this page and try again. Nothing was changed.';
      return pfRender();
    }
    const next = mut({ active: PF.idx.active, has2: PF.idx.has2, names: PF.idx.names.slice(), pendingDelete: PF.idx.pendingDelete });
    let wrote = true;
    if (pre) wrote = await pre();
    if (!wrote || !PFD.writeIndex(rawLS, next)) {
      if (pre && !PF.idx.has2) PFD.removeAccount2(rawLS);
      PF.busy = false;
      PF.msg = 'Did not switch: this device could not store the account setting (storage may be full). Nothing was changed.';
      return pfRender();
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
      return pfRender();
    }
    if (PF.idx.pendingDelete && !(await pfPurge())) {
      PF.msg = 'Did not switch: the old Account 2 is still being removed. Close other tabs of this app and try again.';
      PF.busy = false;
      return pfRender();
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
  /* PFP1: the account picture (header button and Accounts page). The picture is stored per account by RepData.profiles (key rep-v4-avatar); it never leaves the device. */
  const pfAvatarInner = () => {
    const v = PFD.getAvatar(localStorage);
    if (v && v.t === 'p') return `<img class="av-img" src="${v.u}" alt="" draggable="false">`;
    if (v && v.t === 'b') return PFD.avatarSvg(v.id);
    return `<span class="av-init" aria-hidden="true">${esc(PFD.initialOf(pfName()))}</span>`;
  };
  const pfAvatarBtn = () =>
    PF.on ? `<button type="button" class="ic pfav" data-go="account" data-testid="acct-avatar" aria-label="Account: ${esc(pfName())}">${pfAvatarInner()}</button>` : '';
  const pfPicker = () =>
    `<div class="pfpanel pfpick" role="group" aria-label="Choose a picture" data-testid="acct-picker"><p class="pfhead">Choose a picture</p>
      <div class="pfgrid" data-testid="acct-base">${PFD.BASE.map((b) => `<button type="button" class="pfopt" data-pf="pick" data-av="${b.id}" data-testid="acct-av-${b.id}" aria-label="${esc(b.name)}">${PFD.avatarSvg(b.id)}</button>`).join('')}</div>
      <input type="file" id="pf-file" class="pffile" accept="image/*" data-testid="acct-file"><label class="btn" for="pf-file" data-testid="acct-photo-btn">Choose from photos</label>
      ${PFD.getAvatar(localStorage) ? '<button type="button" class="btn plain" data-pf="av-reset" data-testid="acct-av-reset">Remove picture (use my initial)</button>' : ''}
      <p class="note">Your picture is saved only on this device, for this account. It is never uploaded and is not part of backups. Photos are cropped to a square and made small.</p>
      <button type="button" class="btn plain" data-pf="cancel" data-ask-cancel data-testid="acct-cancel">Done</button></div>`;
  const pfPage = () => {
    const i = PF.idx,
      other = i.active === 1 ? 2 : 1,
      planned = S.houses.filter((h) => h.status !== 'owned').length,
      owned = S.houses.length - planned;
    const msg = PF.msg ? `<p class="note pfmsg" role="status" data-testid="acct-msg">${esc(PF.msg)}</p>` : '';
    const cancel = '<button type="button" class="btn plain" data-pf="cancel" data-ask-cancel data-testid="acct-cancel">Cancel</button>';
    let panel = '';
    if (PF.ui === 'photo') panel = pfPicker();
    else if (PF.ui === 'rename')
      panel = `<div class="pfpanel" data-testid="acct-rename" role="group" aria-label="Rename this account"><label class="f"><span class="lb">Name (up to ${PFD.MAXNAME} characters)</span><span class="iw"><input type="text" id="pf-name" maxlength="${PFD.MAXNAME}" autocomplete="off" autocorrect="off" enterkeyhint="done" data-testid="acct-name-input" aria-label="Account name" value="${esc(pfName())}"></span></label><button type="button" class="btn" data-pf="rename-save" data-testid="acct-name-save">Save name</button>${cancel}</div>`;
    else if (PF.ui === 'add')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Add a second account" data-testid="acct-add-box"><p>Add a second account with its own portfolio. Your current one stays exactly as it is. How should the new one start?</p><button type="button" class="btn" data-pf="add-example" data-testid="acct-add-example">Start from the example plan</button><button type="button" class="btn plain" data-pf="add-empty" data-testid="acct-add-empty">Start empty</button>${cancel}</div>`;
    else if (PF.ui === 'del')
      panel = `<div class="confirm pfpanel" role="alertdialog" aria-label="Delete this account" data-testid="acct-delete-box"><p>This will permanently delete ${esc(pfName(2))} and its whole portfolio from this device: its assets, settings, notes and Saved list. ${esc(pfName(1))} is not touched. This cannot be undone.</p><button type="button" class="btn plain" data-pf="backup" data-testid="acct-delete-backup">Save a backup file first</button><button type="button" class="btn danger" data-pf="del-yes" data-testid="acct-delete-yes">Yes, delete ${esc(pfName(2))}</button>${cancel}</div>`;
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="acct-back">‹</button><h2>Accounts</h2></div>
      <section class="card pfhero" data-testid="acct-page"><button type="button" class="pfbig" data-pf="photo" data-testid="acct-avatar-big" aria-label="Change picture for ${esc(pfName())}">${pfAvatarInner()}</button>
        <div class="pfwho"><h3 class="pfnm" data-testid="acct-cur-name">${esc(pfName())}</h3><p class="note" data-testid="acct-which">${i.has2 ? 'Account ' + i.active + ' of 2 is open' : 'Account 1 is open. It is your only account.'}</p></div>
        <button type="button" class="btn plain" data-pf="photo" data-testid="acct-change-photo">Change picture</button></section>
      ${msg}${panel}
      <div class="sec">This account${infoBtn('accounts')}</div><section class="card pffacts" data-testid="acct-facts"><dl class="bkv"><div><dt>Planned assets</dt><dd>${planned}</dd></div><div><dt>Owned assets</dt><dd>${owned}</dd></div><div><dt>Saved plans</dt><dd>${SAVED.length}</dd></div></dl></section>
      <section class="card pfpanel" data-testid="acct-menu" role="group" aria-label="Account actions">
        ${i.has2 ? `<button type="button" class="btn plain" data-pf="switch" data-testid="acct-opt-switch">Switch to ${esc(pfName(other))}</button>` : ''}
        <button type="button" class="btn plain" data-pf="rename" data-testid="acct-opt-rename">Rename ${esc(pfName())}</button>
        ${!i.has2 ? '<button type="button" class="btn plain" data-pf="add" data-testid="acct-opt-add">Add a second account</button>' : ''}
        ${i.has2 && i.active === 2 ? `<button type="button" class="btn plain dngrow" data-pf="del" data-testid="acct-opt-delete">Delete ${esc(pfName(2))}</button>` : ''}
        ${i.has2 && i.active === 1 ? `<p class="note">To delete ${esc(pfName(2))}, switch to it first.</p>` : ''}</section>
      <div class="sec">Backup</div><section class="card pfpanel" data-testid="acct-backup"><p class="note">A backup file holds this account's portfolio. Save one before you delete an account or clear this device.</p><button type="button" class="btn plain" data-go="settings" data-testid="acct-open-backup">Open backup and restore</button></section>
      <div class="sec">Sign in</div><section class="card pfpanel" data-testid="acct-signin"><button type="button" class="btn plain" disabled aria-disabled="true" data-testid="acct-signin-btn">Sign in</button><button type="button" class="btn plain" disabled aria-disabled="true" data-testid="acct-signout-btn">Sign out</button><p class="note" data-testid="acct-signin-note">Sign-in and sign-out come once online sign-in is live. Your accounts stay on this device.</p></section>`;
  };
  /* shrink a chosen photo to a centred 256 px square (JPEG) and keep it for the open account */
  async function pfPhoto(file) {
    const bad = PFD.checkUpload(file);
    if (bad) {
      PF.msg = bad;
      return pfRender();
    }
    let url = '';
    try {
      url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('decode'));
        im.src = url;
      });
      const w = img.naturalWidth || img.width,
        h = img.naturalHeight || img.height,
        c = PFD.cropSquare(w, h),
        cv = document.createElement('canvas');
      cv.width = cv.height = PFD.PHOTO_PX;
      const cx = cv.getContext('2d');
      cx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card') || 'white';
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, c.sx, c.sy, c.s, c.s, 0, 0, cv.width, cv.height);
      const u = cv.toDataURL('image/jpeg', 0.85);
      if (PFD.setAvatar(localStorage, { t: 'p', u })) {
        PF.msg = 'Picture saved on this device.';
        PF.ui = null;
      } else PF.msg = 'Could not save that picture on this device (storage may be full). Nothing was changed.';
    } catch (e) {
      PF.msg = 'Could not read that picture. Try a JPEG, PNG or WebP photo.';
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
    pfRender();
  }
  document.getElementById('app').addEventListener('change', (e) => {
    const t = e.target;
    if (!PF.on || !t || t.id !== 'pf-file') return;
    const f = t.files && t.files[0];
    t.value = '';
    if (f) pfPhoto(f);
  });
  document.getElementById('app').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pf]');
    if (!b || !PF.on) return;
    const a = b.dataset.pf;
    const opens = a === 'photo' || a === 'rename' || a === 'add' || a === 'del';
    if (opens && b.dataset.testid) PF.opener = b.dataset.testid;
    PF.msg = a === 'cancel' ? '' : PF.msg;
    if (a === 'cancel') PF.ui = null;
    else if (a === 'photo') PF.ui = PF.ui === 'photo' ? null : 'photo';
    else if (a === 'pick') {
      PF.msg = PFD.setAvatar(localStorage, { t: 'b', id: b.dataset.av }) ? 'Picture saved on this device.' : 'Could not save the picture on this device (storage may be full). Nothing was changed.';
      PF.ui = null;
    } else if (a === 'av-reset') {
      PF.msg = PFD.clearAvatar(localStorage) ? 'Picture removed.' : 'Could not remove the picture.';
      PF.ui = null;
    } else if (a === 'rename') PF.ui = 'rename';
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
    pfRender(opens);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && PF.on && PF.ui && !PF.busy) {
      PF.ui = null;
      PF.msg = '';
      pfRender();
    }
  });
  /* "Picture saved" and the other notes belong to the Accounts page: leaving it clears them (and any open panel) */
  addEventListener('hashchange', () => {
    if (PF.on && !/^#account\b/.test(location.hash)) {
      PF.msg = '';
      PF.ui = null;
    }
  });
