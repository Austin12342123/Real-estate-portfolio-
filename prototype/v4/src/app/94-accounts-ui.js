  /* ---------- ACC1a: Account page (Sign-in, Backups, Accounts), Notices page and bell, Owner screen. All of it exists only while the gate is on (ACCT.on),
     so a normal build shows none of it. Data comes from RepData.accounts (one client, one place for network calls). Notice and account text is escaped
     and shown as plain text. ---------- */
  const ACC_ROUTES = ['account', 'notices', 'owner'];
  const isOwnerNow = () => !!(ACCT.acc && ACCT.acc.role === 'owner');
  const acctTop = (t) => `<div class="top"><button class="ic" data-go="${t === 'Owner' ? 'account' : ''}" aria-label="Back">‹</button><h2>${t}</h2></div>`;
  const unreadN = () => ACCT.notices.filter((n) => !n.read).length;
  const acctBusy = {};
  function acctRefresh(kind) {
    if (!ACCT.on || !ACCT.client || acctBusy[kind]) return;
    if (kind === 'notices' && !ACCT.force && Date.now() - (ACCT.nt || 0) < 30000) return; /* at most every 30 s unless the app just came back to the screen */
    ACCT.force = false; if (kind === 'notices') ACCT.nt = Date.now();
    acctBusy[kind] = true;
    const c = ACCT.client;
    const job = kind === 'notices' ? c.notices().then((l) => { ACCT.notices = l; })
      : c.listAccounts().then(async (l) => { ACCT.ui.accts = l; ACCT.ui.settings = await c.getSettings(); ACCT.ui.sent = await c.notices(); ACCT.ui.counts = await c.readCounts(); ACCT.ui.events = ACCT.ui.sel ? await c.accountEvents(ACCT.ui.sel) : []; });
    job.catch(() => {}).then(() => { acctBusy[kind] = false; ACCT.ui.loaded = ACCT.ui.loaded || {}; ACCT.ui.loaded[kind] = true; render(); });
  }
  /* the account page's Settings entries */
  const acctSettingsHtml = () => !ACCT.on || !ACCT.acc ? '' : `<div class="sec">Account</div><section class="card" data-testid="acct-settings">
    <button class="btn plain" data-go="account" data-testid="set-signin">Sign-in</button>
    <button class="btn plain" data-go="account" data-testid="set-backups">Backups</button>
    ${isOwnerNow() ? '<button class="btn plain" data-go="owner" data-testid="set-accounts">Accounts</button>' : ''}</section>`;
  const confirmIt = (key, msg, yes) => (ACCT.ui.confirm === key ? `<div class="confirm" data-testid="acct-confirm"><p>${aEsc(msg)}</p><button class="btn danger" data-ac="${yes}" data-testid="acct-confirm-yes">Yes</button><button class="btn plain" data-ac="cancel">Cancel</button></div>` : '');
  const freshBox = () => `<div class="warnbox" data-testid="acct-reauth">Confirm it's you: type your password to continue.<input id="a-reauth" type="password" autocomplete="current-password" data-testid="a-reauth"><button class="btn" data-ac="reauth" data-testid="acct-reauth-go">Confirm</button></div>`;
  function acctPage(route) {
    if (!ACCT.on || !ACCT.acc) return '';
    const u = ACCT.ui, me = ACCT.acc;
    if (route === 'notices') {
      acctRefresh('notices');
      const rows = ACCT.notices.map((n) => `<article class="card nrow ${n.read ? '' : 'unread'}" data-testid="notice" data-nid="${n.id}"><button class="btn plain" data-ac="read" data-id="${n.id}">${n.read ? '' : '<b>● </b>'}${aEsc(n.title)}</button>${u.open === n.id ? `<p data-testid="notice-body">${aEsc(n.body).replace(/\n/g, '<br>')}</p><p class="note">${aEsc(new Date(n.created_at).toLocaleDateString())}</p>` : ''}</article>`).join('');
      return `${acctTop('Notices')}${rows || '<p class="note" data-testid="notices-empty">No notices.</p>'}`;
    }
    if (route === 'owner') {
      if (!isOwnerNow()) return `${acctTop('Owner')}<p class="note">Only the app's owner can open this.</p>`;
      if (!(u.loaded && u.loaded.owner)) acctRefresh('owner');
      const q = (u.q || '').toLowerCase(), list = (u.accts || []).filter((a) => !q || (a.display_name + ' ' + a.email).toLowerCase().indexOf(q) >= 0);
      const cards = list.map((a) => `<article class="card" data-testid="acct-card" data-uid="${a.uid}"><button class="btn plain" data-ac="sel" data-id="${a.uid}"><b>${aEsc(a.display_name || '(no name)')}</b> ${aEsc(a.email)} · ${a.provider === 'google' ? 'Google' : 'password'} · ${a.role === 'owner' ? 'Owner' : a.status}${Date.now() - new Date(a.created_at) < 6048e5 ? ' <span class="chip">New</span>' : ''}</button>
        ${u.sel === a.uid ? acctDetail(a) : ''}</article>`).join('');
      const people = (u.accts || []).filter((a) => a.uid !== me.uid);
      const set = u.settings || {};
      return `${acctTop('Owner')}<p class="note" data-testid="owner-privacy">Nobody, you included, can see another person's portfolio from here.</p>
      ${u.fresh === false ? freshBox() : ''}${u.msg ? `<div class="warnbox" data-testid="owner-msg">${aEsc(u.msg)}</div>` : ''}
      <input id="a-q" placeholder="Search accounts" value="${aEsc(u.q || '')}" data-testid="owner-search" autocomplete="off">${cards || '<p class="note">No accounts.</p>'}
      <div class="sec">New accounts</div><section class="card"><button class="btn plain" data-ac="allow" data-testid="owner-allow">Allow new accounts: ${set.allow_new_accounts === false ? 'off' : 'on'}</button></section>
      <div class="sec">Send a notice</div><section class="card" data-testid="notice-form">
        <label class="gl" for="n-title">Title (up to 80 characters)</label><input id="n-title" maxlength="80" value="${aEsc(u.dt || '')}" data-testid="n-title" autocomplete="off">
        <label class="gl" for="n-body">Message (up to 2,000 characters, plain text)</label><textarea id="n-body" rows="3" maxlength="2000" data-testid="n-body">${aEsc(u.db || '')}</textarea>
        <div class="seg" role="radiogroup"><button type="button" role="radio" data-ac="aud-all" class="${u.aud === 'some' ? '' : 'on'}" aria-checked="${u.aud !== 'some'}" data-testid="n-all">Everyone</button><button type="button" role="radio" data-ac="aud-some" class="${u.aud === 'some' ? 'on' : ''}" aria-checked="${u.aud === 'some'}" data-testid="n-some">Choose people</button></div>
        ${u.aud === 'some' ? people.map((a) => `<label class="chk"><input type="checkbox" data-pick="${a.uid}" ${(u.pick || []).indexOf(a.uid) >= 0 ? 'checked' : ''}> ${aEsc(a.display_name || '(no name)')} · ${aEsc(a.email)}</label>`).join('') : ''}
        <button class="btn" data-ac="n-preview" data-testid="n-preview">Preview</button>
        ${u.preview ? `<div class="card" data-testid="n-preview-card"><b>${aEsc(u.preview.title)}</b><p>${aEsc(u.preview.body)}</p><button class="btn" data-ac="n-send" data-testid="n-send">Send to ${u.preview.n} ${u.preview.n === 1 ? 'person' : 'people'}</button></div>` : ''}</section>
      <div class="sec">Sent notices</div>${(u.sent || []).map((n) => `<article class="card" data-testid="sent-notice">${aEsc(n.title)} · read by ${(u.counts || {})[n.id] || 0}<button class="btn ghost" data-ac="takeback" data-id="${n.id}" data-testid="n-takeback">Take back</button></article>`).join('') || '<p class="note">None sent.</p>'}`;
    }
    /* account page: Sign-in, Backups, Accounts */
    const claimable = !rawLS.getItem(AC.prefixOf(me.uid) + '__claimed') && AC.legacyAssets(rawLS);
    return `${acctTop('Account')}<div class="sec">Sign-in</div><section class="card" data-testid="acct-signin"><p>Signed in as <b>${aEsc(me.display_name || me.email)}</b> (${aEsc(me.email)}) · ${isOwnerNow() ? 'Owner' : 'Member'}.</p>
      ${u.msg ? `<div class="warnbox">${aEsc(u.msg)}</div>` : ''}
      <label class="gl" for="a-name">Your name</label><input id="a-name" value="${aEsc(me.display_name)}" data-testid="a-name" maxlength="60" autocomplete="off"><button class="btn plain" data-ac="rename" data-testid="a-rename">Save name</button>
      ${ACCT.ui.pk === undefined ? '' : `<p class="note" data-testid="pk-state">${ACCT.ui.pk ? 'A passkey can be used on this device.' : 'Passkeys are not available in this browser.'}</p>`}
      <button class="btn plain" data-ac="signout" data-testid="a-signout">Sign out</button>
      <button class="btn ghost" data-ac="wipe-ask" data-testid="a-wipe">Sign out and remove my data from this device</button>${confirmIt('wipe', 'This saves a backup file, then removes this account\'s portfolio from this device. It stays in any backup you saved.', 'wipe')}</section>
      <div class="sec">Backups</div><section class="card" data-testid="acct-backups"><p class="note">Backup and restore are under Assumptions > Backup and restore. Your data is kept for this account only.</p>${claimable ? '<button class="btn plain" data-ac="claim-later" data-testid="a-claim">Make this device\'s old portfolio mine</button>' : ''}<button class="btn plain" data-go="settings">Open backup and restore</button></section>
      ${isOwnerNow() ? '<div class="sec">Accounts</div><section class="card"><button class="btn plain" data-go="owner" data-testid="a-owner">Owner screen: accounts and notices</button></section>' : `<section class="card"><button class="btn ghost" data-ac="del-ask" data-testid="a-delete">Delete my account</button>${confirmIt('del', 'This saves a backup file of your portfolio, then deletes your sign-in and account online. Your data on this device stays here.', 'del')}</section>`}`;
  }
  /* a backup file of the open portfolio (the app's own backup text) before anything is wiped or deleted */
  function acctBackupFile() {
    try {
      const blob = new Blob([backupJson()], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'portfolio-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
    } catch (e) { return false; }
  }
  function acctDetail(a) {
    const u = ACCT.ui, own = a.role === 'owner';
    return `<div data-testid="acct-detail">${a.created_at ? `<p class="note">Joined ${aEsc(new Date(a.created_at).toLocaleDateString())}</p>` : ''}
      ${own ? '' : AC.PERMS.map((k) => `<label class="chk"><input type="checkbox" data-perm="${k}" ${a.perms && a.perms[k] === false ? '' : 'checked'}> ${({ assets: 'Add and edit assets', settings: 'Edit Settings and Finances', importExport: 'Import and export', saved: 'Saved portfolios', learn: 'Learn' })[k]}</label>`).join('')}
      ${own ? '' : `<p class="note">Suspending stops new sign-ins and refreshes at once. A person already signed in is signed out when their current sign-in runs out, up to an hour.</p><button class="btn plain" data-ac="${a.status === 'active' ? 'suspend' : 'restore'}" data-id="${a.uid}" data-testid="acct-suspend">${a.status === 'active' ? 'Suspend' : 'Restore'}</button>
      <button class="btn plain" data-ac="redo" data-id="${a.uid}">Ask to redo setup: ${a.require_setup ? 'on' : 'off'}</button>
      ${a.provider === 'google' ? '' : `<button class="btn plain" data-ac="temp" data-id="${a.uid}" data-testid="acct-temp">Email a temporary password</button>`}
      <button class="btn ghost" data-ac="remove-ask" data-id="${a.uid}" data-testid="acct-remove">Remove account</button>${confirmIt('rm', 'Remove ' + a.email + '? Their device data is theirs.', 'remove')}`}
      <p class="note">History</p>${(u.events || []).slice(0, 8).map((e) => `<p class="note">${aEsc(new Date(e.at).toLocaleString())} · ${aEsc(e.action)}</p>`).join('') || '<p class="note">None.</p>'}</div>`;
  }
  /* the bell on the top bar (added after each draw; one per page) */
  function acctDecorate() {
    if (!ACCT.on || !ACCT.acc) return;
    const mast = document.querySelector('#app .mast .hb');
    if (mast && !mast.querySelector('[data-testid="bell"]')) { acctRefresh('notices'); mast.insertAdjacentHTML('afterbegin', `<button class="ic bell" data-go="notices" aria-label="Notices, ${unreadN()} unread" data-testid="bell">🔔<span class="badge" data-testid="bell-n">${unreadN() || ''}</span></button><button class="ic" data-go="account" aria-label="Account" data-testid="acct-btn">☺</button>`); }
  }
  const ownerDo = async (fn, okMsg) => { const r = await fn(); const u = ACCT.ui; if (r && r.confirm) { u.fresh = false; u.msg = ''; } else { u.fresh = true; u.msg = r && r.ok === false ? r.message || 'That did not work.' : okMsg || ''; } acctBusy.owner = false; await acctReload(); };
  const acctReload = () => { acctBusy.owner = false; (ACCT.ui.loaded = ACCT.ui.loaded || {}).owner = false; acctRefresh('owner'); };
  async function acctClick(e) {
    const b = e.target.closest('[data-ac],[data-perm],[data-pick]'); if (!b || !ACCT.on) return;
    const u = ACCT.ui, c = ACCT.client, id = b.dataset.id, a = b.dataset.ac;
    if (b.dataset.perm) { const t = (u.accts || []).find((x) => x.uid === u.sel); if (t) { const p = Object.assign({}, t.perms); p[b.dataset.perm] = b.checked; return ownerDo(() => c.setPerms(t.uid, p)); } return; }
    if (b.dataset.pick) { u.pick = (u.pick || []).filter((x) => x !== b.dataset.pick); if (b.checked) u.pick.push(b.dataset.pick); return; }
    if (a === 'cancel') { u.confirm = null; return render(); }
    if (a === 'read') { u.open = u.open === +id ? null : +id; const n = ACCT.notices.find((x) => x.id === +id); if (n && !n.read) { n.read = true; await c.markRead(n.id); } return render(); }
    if (a === 'sel') { u.sel = u.sel === id ? null : id; u.confirm = null; return acctReload(); }
    if (a === 'reauth') { const r = await c.signIn(ACCT.acc.email, (document.getElementById('a-reauth') || {}).value); u.fresh = r.ok ? true : false; u.msg = r.ok ? '' : "That password doesn't match."; return render(); }
    if (a === 'suspend' || a === 'restore') return ownerDo(() => c.admin(a, id));
    if (a === 'temp') return ownerDo(() => c.admin('temp-password', id));
    if (a === 'redo') { const t = u.accts.find((x) => x.uid === id); return ownerDo(() => c.setRequireSetup(id, !t.require_setup)); }
    if (a === 'remove-ask') { u.confirm = 'rm'; u.rmId = id; return render(); }
    if (a === 'remove') { u.confirm = null; return ownerDo(() => c.admin('remove', u.rmId)); }
    if (a === 'allow') return ownerDo(() => c.setSettings({ allow_new_accounts: !(u.settings && u.settings.allow_new_accounts !== false) }));
    if (a === 'aud-all' || a === 'aud-some') { u.aud = a === 'aud-some' ? 'some' : 'all'; return render(); }
    if (a === 'n-preview') {
      const title = document.getElementById('n-title').value, body = document.getElementById('n-body').value; u.draft = { title, body };
      const n = u.aud === 'some' ? (u.pick || []).length : (u.accts || []).length;
      if (!title.trim() || !body.trim()) { u.msg = 'Write a title and a message first.'; u.preview = null; } else if (u.aud === 'some' && !n) { u.msg = 'Pick at least one person.'; u.preview = null; } else { u.msg = ''; u.preview = { title, body, n }; }
      return render();
    }
    if (a === 'n-send') { const d = u.draft; return ownerDo(async () => { const r = await c.sendNotice({ title: d.title, body: d.body, to: u.aud === 'some' ? u.pick : null }); if (r.ok) { u.preview = null; u.dt = ''; u.db = ''; } return r; }, 'Sent.'); }
    if (a === 'takeback') return ownerDo(() => c.takeBack(+id));
    if (a === 'rename') { const r = await c.renameMe(document.getElementById('a-name').value); u.msg = r.ok ? 'Saved.' : 'Could not save the name.'; ACCT.acc = (await c.me()) || ACCT.acc; return render(); }
    if (a === 'signout') { await c.signOut(); location.hash = ''; return location.reload(); }
    if (a === 'wipe-ask') { u.confirm = 'wipe'; return render(); }
    if (a === 'wipe') {
      acctBackupFile(); const uid = ACCT.acc.uid, pre = AC.prefixOf(uid);
      const r = await new Promise((ok) => { /* delete this account's IndexedDB first; a blocked delete (another tab holds it) is reported, not ignored */
        if (typeof indexedDB === 'undefined') return ok('ok');
        let q; try { q = indexedDB.deleteDatabase(RepData.DB_NAME + '-' + uid); } catch (x) { return ok('error'); }
        const t = setTimeout(() => ok('blocked'), 4000);
        q.onsuccess = () => { clearTimeout(t); ok('ok'); }; q.onerror = () => { clearTimeout(t); ok('error'); }; q.onblocked = () => { clearTimeout(t); ok('blocked'); };
      });
      if (r !== 'ok') { u.confirm = null; u.msg = r === 'blocked' ? 'Close the other tabs of this app, then try again. Nothing was removed, and a backup file was saved.' : 'Could not remove the saved portfolio from this device. Nothing was signed out; a backup file was saved.'; return render(); }
      try { const m = new Map(); Object.defineProperty(window, 'localStorage', { configurable: true, get: () => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] || null, get length() { return m.size; } }) }); } catch (x) {} /* anything the page writes while it closes goes nowhere, not back into the removed account */
      try { const dead = []; for (let i = 0; i < rawLS.length; i++) { const k = rawLS.key(i); if (k && k.indexOf(pre) === 0) dead.push(k); } dead.forEach((k) => rawLS.removeItem(k)); } catch (x) {}
      await c.signOut(); location.hash = ''; return location.reload();
    }
    if (a === 'del-ask') { u.confirm = 'del'; return render(); }
    if (a === 'del') { acctBackupFile(); const r = await c.deleteMe(); if (!r.ok) { u.msg = 'Could not delete the account.'; u.confirm = null; return render(); } location.hash = ''; return location.reload(); }
    if (a === 'claim-later') { const r = await AC.claimDevice(rawLS, ACCT.acc.uid, RepData.claimStore); u.msg = r.ok ? 'Copied your old portfolio (settings and the saved portfolio). Reload the app to use it.' : 'Could not copy (' + r.error + '). Nothing was changed; try again.'; return render(); }
  }
  if (ACCT.on) {
    document.getElementById('app').addEventListener('click', acctClick);
    document.getElementById('app').addEventListener('input', (e) => { if (e.target.id === 'n-title') ACCT.ui.dt = e.target.value; if (e.target.id === 'n-body') ACCT.ui.db = e.target.value; if (e.target.id === 'a-q') { ACCT.ui.q = e.target.value; clearTimeout(ACCT.qt); ACCT.qt = setTimeout(() => { render(); const i = document.getElementById('a-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { ACCT.force = true; acctRefresh('notices'); } });
    AC.passkey.supported().then((v) => { ACCT.ui.pk = v; });
  }
