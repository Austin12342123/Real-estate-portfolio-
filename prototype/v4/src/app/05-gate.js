  /* ---------- ACC1a: the sign-in gate (runs BEFORE any portfolio is read, so before the diagnostics, the state and the hash routing below).
     OFF by default: window.REP_ACCOUNTS.enabled must be true (a config switch; nothing sets it in a normal build), so with no account the app starts
     exactly as before, with no extra await. With it on, the gate shows inline screens (no modals) in #app and the rest of the app starts only after a
     full sign-in; then localStorage and IndexedDB are namespaced to that account (data/accounts.js, data/store.js) and the Owner may claim the
     device's existing portfolio (copied, verified, the old keys untouched). All network calls go through RepData.accounts.createClient. ---------- */
  const ACFG = (typeof window !== 'undefined' && window.REP_ACCOUNTS) || {};
  const ACCT = { on: ACFG.enabled === true, cfg: ACFG, client: null, acc: null, lastFull: 0, notices: [], note: '', ui: {} };
  const AC = RepData.accounts;
  const aEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const VAULT = 'rep-acct-vault'; /* not a rep-v4 key, so the account namespace never hides it */
  const rawLS = typeof localStorage !== 'undefined' ? localStorage : null; /* the real localStorage (the app sees a namespaced one after sign-in) */
  const vaultGet = () => { try { return JSON.parse(rawLS.getItem(VAULT)); } catch (e) { return null; } };
  const gateScreen = (st) => {
    const E1 = st.err ? `<div class="warnbox" role="alert" data-testid="gate-err">${aEsc(st.err)}</div>` : '';
    const priv = '<p class="note" data-testid="gate-privacy">Your portfolio stays on this device. Never sold. No emails or texts, except a temporary password you ask for.</p>';
    const head = '<h1 class="gtitle">Portfolio</h1>';
    const inp = (id, t, l, ac) => `<label class="gl" for="${id}">${l}</label><input id="${id}" type="${t}" autocomplete="${ac || 'off'}" data-testid="${id}">`;
    const g = ACFG.google ? '<button class="btn plain" data-ag="google" data-testid="gate-google">Continue with Google</button>' : '';
    if (st.s === 'create') return `<div class="gate card" data-testid="gate">${head}<h2>Create an account</h2>${E1}${inp('g-name', 'text', 'Name', 'name')}${inp('g-email', 'email', 'Email', 'email')}${inp('g-pw', 'password', 'Password (12 or more characters)', 'new-password')}<button class="btn" data-ag="create" data-testid="gate-create">Create account</button>${g}<button class="btn plain" data-ag="to-signin">I have an account</button>${priv}</div>`;
    if (st.s === 'forgot') return `<div class="gate card" data-testid="gate">${head}<h2>Forgot password?</h2>${E1}${inp('g-email', 'email', 'Email', 'email')}<button class="btn" data-ag="forgot-send" data-testid="gate-forgot-send">Email me a temporary password</button><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'temp') return `<div class="gate card" data-testid="gate">${head}<h2>Temporary password</h2><p class="note" data-testid="gate-forgot-note">${st.google ? 'Use Continue with Google for a Gmail address.' : "If there's an account with a password for that email, a temporary password is on its way. It works once, for 15 minutes."}</p>${E1}${inp('g-email', 'email', 'Email', 'email')}${inp('g-code', 'text', 'Temporary password (8 digits)', 'one-time-code')}<button class="btn" data-ag="temp-go" data-testid="gate-temp-go">Continue</button><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'newpw') return `<div class="gate card" data-testid="gate">${head}<h2>Set a new password</h2>${E1}${inp('g-pw', 'password', 'New password (12 or more characters)', 'new-password')}${inp('g-pw2', 'password', 'Type it again', 'new-password')}<button class="btn" data-ag="newpw-go" data-testid="gate-newpw-go">Save and sign in</button></div>`;
    if (st.s === 'blocked') return `<div class="gate card" data-testid="gate">${head}<h2>This account is suspended</h2><p class="note">Ask the app's owner. Nothing on this device was changed.</p><button class="btn plain" data-ag="to-signin">Back</button></div>`;
    if (st.s === 'claim') return `<div class="gate card" data-testid="gate-claim">${head}<h2>Make this portfolio yours?</h2><p>This device has a portfolio (${st.n} asset${st.n === 1 ? '' : 's'}). It is copied into your account, checked, and the original stays untouched here.</p>${E1}<a class="btn plain" download="portfolio-before-claim.json" href="data:application/json;charset=utf-8,${encodeURIComponent(st.backup || '')}" data-testid="gate-claim-backup">Save a backup file first</a><button class="btn" data-ag="claim-yes" data-testid="gate-claim-yes">Make it mine</button><button class="btn plain" data-ag="claim-no" data-testid="gate-claim-no">Not now</button></div>`;
    if (st.s === 'passkey') return `<div class="gate card" data-testid="gate-passkey-offer">${head}<h2>Sign in with a passkey next time?</h2><p class="note">A passkey uses this device's own lock (Face ID, Touch ID, Windows Hello or the device PIN).</p>${E1}<button class="btn" data-ag="pk-yes" data-testid="gate-pk-yes">Use a passkey</button><button class="btn plain" data-ag="pk-no" data-testid="gate-pk-no">Not now</button></div>`;
    const pk = st.vault ? `<button class="btn" data-ag="pk-go" data-testid="gate-pk-go">Continue with passkey</button><p class="note">Or use your password below.</p>` : '';
    const off = st.offline ? '<div class="warnbox" data-testid="gate-offline">Offline: sign-in needs the internet, or a passkey saved on this device.</div>' : '';
    return `<div class="gate card" data-testid="gate">${head}<h2>${st.vault ? 'Welcome back' : 'Sign in'}</h2>${E1}${off}${pk}${inp('g-email', 'email', 'Email', 'email')}${inp('g-pw', 'password', 'Password', 'current-password')}<button class="btn" data-ag="signin" data-testid="gate-signin">Sign in</button>${g}<button class="btn plain" data-ag="to-forgot" data-testid="gate-forgot">Forgot password?</button><button class="btn plain" data-ag="to-create" data-testid="gate-to-create">Create an account</button>${priv}</div>`;
  };
  async function acctGate() {
    const root = document.getElementById('app');
    const client = (ACCT.client = AC.createClient({ url: ACFG.url, anonKey: ACFG.anonKey, fetch: ACFG.fetch }));
    const st = { s: 'signin', err: '', vault: null, offline: false };
    if (ACFG.passkey !== false && vaultGet() && (await AC.passkey.supported())) st.vault = vaultGet();
    let tries = { n: 0, until: 0 }, pending = null;
    const draw = () => { root.innerHTML = gateScreen(st); const f = root.querySelector('input'); if (f && !st.keep) f.focus(); };
    const val = (id) => { const e = root.querySelector('#' + id); return e ? e.value : ''; };
    /* after a full sign-in: read the account row, refuse suspended accounts, namespace the storage, offer the claim, then let the app start */
    const entered = async () => {
      const me = await client.me();
      if (!me) { st.s = 'signin'; st.err = 'Could not read your account. Try again.'; await client.signOut(); return draw(); }
      if (me.status !== 'active') { await client.signOut(); st.s = 'blocked'; return draw(); }
      ACCT.acc = me; ACCT.lastFull = Date.now();
      const sh = AC.storageShim(rawLS, me.uid);
      Object.defineProperty(window, 'localStorage', { configurable: true, get: () => sh });
      RepData.setAccount(me.uid);
      const legacy = AC.legacyAssets(rawLS);
      let idbN = 0;
      try { idbN = await legacyIdbAssets(); } catch (e) {}
      if (me.role === 'owner' && (legacy || idbN) && !rawLS.getItem(AC.prefixOf(me.uid) + '__claimed') && !rawLS.getItem(AC.prefixOf(me.uid) + '__declined')) {
        const bk = {}; AC.legacyKeys(rawLS).forEach((k) => { bk[k] = rawLS.getItem(k); });
        st.s = 'claim'; st.n = Math.max(legacy, idbN); st.backup = JSON.stringify(bk); st.err = ''; return draw();
      }
      return finishAfterClaim();
    };
    const legacyIdbAssets = async () => { /* read-only look at the legacy IndexedDB portfolio */
      if (typeof indexedDB === 'undefined') return 0;
      const s = RepData.createStore({ name: RepData.DB_NAME, locks: null, BroadcastChannel: null });
      try { await s.open(); const r = await s.load(); return r ? RepData.countAssets(r.portfolio) : 0; } finally { s.close(); }
    };
    let done;
    const finish = () => { ACCT.session = client.session; root.innerHTML = ''; root.removeEventListener('click', onClick); acctWatch(client); done(); };
    const fail = (m) => { st.err = m; draw(); };
    const onClick = async (e) => {
      const b = e.target.closest('[data-ag]'); if (!b) return;
      const a = b.dataset.ag; st.err = ''; st.keep = false;
      if (a === 'to-signin') { st.s = 'signin'; return draw(); }
      if (a === 'to-create') { st.s = 'create'; return draw(); }
      if (a === 'to-forgot') { st.s = 'forgot'; return draw(); }
      if (a === 'signin') {
        if (Date.now() < tries.until) return fail('Too many tries. Wait a minute, then try again.');
        const r = await client.signIn(val('g-email'), val('g-pw'));
        if (r.offline) { st.offline = true; return fail(r.message); }
        if (!r.ok) { tries = AC.triesAfterFail(tries, Date.now()); return fail(r.message); }
        tries = { n: 0, until: 0 }; pending = val('g-email');
        if (r.mustSetPassword) { st.s = 'newpw'; return draw(); }
        return afterFull();
      }
      if (a === 'create') { const r = await client.signUp(val('g-name'), val('g-email'), val('g-pw')); if (!r.ok) return fail(r.message); return afterFull(); }
      if (a === 'forgot-send') { const em = val('g-email'); const r = await client.requestTemp(em); pending = em; st.s = 'temp'; st.google = !!r.google; return draw(); }
      if (a === 'temp-go') { pending = val('g-email'); const r = await client.verifyTemp(pending, val('g-code')); if (!r.ok) return fail(r.message); st.s = 'newpw'; return draw(); }
      if (a === 'newpw-go') {
        if (val('g-pw') !== val('g-pw2')) return fail('The two passwords are different.');
        const r = await client.setPassword(val('g-pw'), pending); if (!r.ok) return fail(r.message); return afterFull();
      }
      if (a === 'claim-yes') {
        const uid = ACCT.acc.uid, ls = AC.claimLocalStorage(rawLS, uid);
        let ids = { ok: true }; try { ids = await RepData.claimStore({ uid }); } catch (x) { ids = { ok: false, error: String(x && x.message || x) }; }
        if (!ls.ok || !ids.ok) return fail('Could not copy the portfolio (' + (ls.error || ids.error) + '). Nothing was changed; the original is still here.');
        return finishAfterClaim();
      }
      if (a === 'claim-no') { try { rawLS.setItem(AC.prefixOf(ACCT.acc.uid) + '__declined', '1'); } catch (x) {} return finishAfterClaim(); }
      if (a === 'pk-yes') { const r = await AC.passkey.enrol(ACCT.acc.uid, ACCT.acc.display_name, client.session.refresh); if (r.ok) { try { rawLS.setItem(VAULT, JSON.stringify(r.vault)); } catch (x) {} return finish(); } return fail("This browser can't keep a passkey here. Password stays your sign-in."); }
      if (a === 'pk-no') return finish();
      if (a === 'pk-go') { const r = await AC.passkey.unlock(st.vault); if (!r.ok) return fail('The passkey did not open. Use your password.'); const x = await client.resume(r.refreshToken); if (!x.ok) return fail('Sign in again with your password.'); return entered(); }
      if (a === 'google') { window.location.href = client.googleUrl(location.origin + location.pathname); }
    };
    const finishAfterClaim = async () => { if (ACFG.passkey !== false && !st.vault && (await AC.passkey.supported())) { st.s = 'passkey'; st.err = ''; return draw(); } return finish(); };
    const afterFull = () => entered();
    root.addEventListener('click', onClick);
    /* the Google redirect returns tokens in the address hash */
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('access_token') && h.get('refresh_token')) { const r = await client.adopt(h.get('access_token'), h.get('refresh_token')); history.replaceState(null, '', location.pathname + location.search); if (r.ok) { await new Promise((ok) => { done = ok; entered(); }); return; } }
    draw();
    await new Promise((ok) => { done = ok; });
  }
  /* sign back in after 15 minutes in the background: the in-memory sign-in is dropped and the page reloads onto the gate */
  function acctWatch(client) {
    let hid = null;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hid = Date.now();
      else { if (AC.shouldLock(hid, Date.now())) { client.signOut().catch(() => {}); location.reload(); } hid = null; }
    });
  }
  if (ACCT.on) await acctGate();
