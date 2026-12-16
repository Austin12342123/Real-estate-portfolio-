  /* ---------- MONEY1: Money accounts (#money, opened from Finances and from Refinances). Austin, Dec 13 (his words as recorded in his main chat): "the user should be able to
     have multiple accounts that can be completely separate. The user should be able to send funds from one account to another" ... "records only for now but this
     application needs to be able to represent real bank transfers in the future".
     The ledger is RepData.money (data/money.js) in its own key 'rep-v4-money', never inside a portfolio, so Saved / Load / migrations cannot replace it. Records only: the
     plan never reads it, so no plan number moves. Every change is checked by the ledger first (nothing below $0, no future dates) and saved with a read-back.
     This file sits before 95-gestures-boot.js on purpose: the first render runs there, and a page reloaded on #money needs MNS to exist by then. ---------- */
  const MD = RepData.money;
  let MLEDG = MD.load(localStorage);
  const MNS = {
    open: {},
    all: {},
    add: false,
    addF: { name: '', kind: 'personal', opening: '', openedAt: '' },
    tr: { from: '', to: '', amount: '', date: '', memo: '' },
    edit: '',
    editF: {},
    err: '',
    errAt: '',
    allPlan: false,
    closed: false,
  };
  const MN_HIST = 8,
    MN_PLAN = 10;
  const mnToday = () => MD.today(dateAt(0));
  const mn$ = (n) => {
    const a = Math.abs(+n || 0),
      c = Math.abs(a - Math.round(a)) > 0.004;
    return (n < -0.004 ? '−' : '') + '$' + a.toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: 2 });
  };
  const mnSigned = (n) => (n < -0.004 ? '−' : '+') + mn$(Math.abs(n));
  const mnDate = (d) => {
    const t = new Date(d + 'T12:00:00');
    return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const mnKind = (k) => (MD.KINDS[k] || MD.KINDS.other).label;
  const mnOpen = () => MLEDG.accounts.filter((a) => !a.closedAt);
  /* INT5 (E-INT5-3; Austin, Dec 16: "keep the devices"): a backup's money ledger never replaces a ledger already on this device, and an empty or unreadable money section
     ({}, [], {accounts:'x'}) never replaces anything. Only an empty device takes the backup's ledger; whatever raw text was stored under the key first is kept in
     rep-v4-money-prev (one copy, never shown). A backup without money never reaches here. Returns what happened, for the message after the restore:
     'same' | 'restored' | 'kept' (the device's ledger stays, the backup's is not restored) | 'bad' (the backup's money section is empty or unreadable) | 'failed'. */
  function mnRestore(o) {
    const valid = !!o && typeof o === 'object' && !Array.isArray(o) && Array.isArray(o.accounts),
      next = valid ? MD.norm(o) : MD.fresh(),
      has = (M) => !!(M.accounts.length || M.transfers.length || Object.keys(M.picks).length),
      cur = MD.load(localStorage);
    if (!has(next)) {
      logEv('import', 'money accounts in the backup are empty or unreadable: the device ledger is kept');
      return has(cur) ? 'bad' : 'same';
    }
    if (JSON.stringify(next) === JSON.stringify(cur)) return 'same';
    if (has(cur)) {
      logEv('import', 'money accounts on this device kept; the backup has its own (' + next.accounts.length + ' accounts), not restored');
      return 'kept';
    }
    try {
      const raw = localStorage.getItem(MD.KEY);
      if (raw) localStorage.setItem(MD.KEY + '-prev', raw);
    } catch (e) {
      logEv('storage', 'money accounts safety copy not stored');
    }
    if (!MD.save(localStorage, next)) {
      logEv('storage', 'money accounts not restored');
      return 'failed';
    }
    MLEDG = MD.load(localStorage);
    logEv('import', 'money accounts restored: ' + next.accounts.length + ' accounts, ' + next.transfers.length + ' records');
    return 'restored';
  }
  /* INT5: what the person reads after a restore about their money records (null = nothing to say) */
  const MN_RESTORE_MSG = {
    kept: "Backup restored. Your accounts and money records on this device were kept; the backup's money records were not restored.",
    bad: 'Backup restored. Its money records were empty or could not be read, so your accounts and money records on this device were kept.',
    failed: 'Backup restored, but its money records could not be stored on this device. Your accounts were not changed.',
  };
  function mnSave(what) {
    if (MD.save(localStorage, MLEDG)) return true;
    logEv('storage', 'money accounts not stored: ' + what);
    MLEDG = MD.load(localStorage); /* show what is really stored, never a change that did not stick */
    MNS.err = 'Could not save on this device (storage may be full). Nothing was changed.';
    return false;
  }
  function mnToast(m) {
    let t = document.getElementById('mn-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'mn-toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.setAttribute('data-testid', 'mn-toast');
      document.body.appendChild(t);
    }
    t.textContent = m;
    toastArm(t); /* TOAST1: fades out after 3 s, on another button or a swipe up (84-toast.js) */
  }
  /* <select> of accounts; 'outside' adds the Outside choice; blank = nothing picked yet */
  const mnSel = (f, cur, o) => {
    o = o || {};
    const opts = (o.blank ? [['', o.blank]] : []).concat(mnOpen().map((a) => [a.id, a.name + ' (' + mn$(MD.balanceOf(MLEDG, a.id)) + ')'])).concat(o.outside ? [[MD.OUTSIDE, 'Outside your accounts']] : []);
    return `<select class="loansel" ${o.attr || `data-mn-f="${f}"`} aria-label="${esc(o.label || f)}" data-testid="mn-${esc(o.tid || f)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  };
  const mnIn = (f, label, val, o) => {
    o = o || {};
    return `<label class="f"><span class="lb">${label}${o.info ? ' ' + infoBtn(o.info) : ''}</span><span class="iw">${o.pre ? '<em>' + o.pre + '</em>' : ''}<input type="${o.type || 'text'}" ${o.im ? 'inputmode="' + o.im + '"' : ''} data-mn-f="${f}" data-testid="mn-${f.replace('.', '-')}" aria-label="${esc(label)}" ${o.max ? 'max="' + o.max + '"' : ''} ${o.ph ? 'placeholder="' + esc(o.ph) + '"' : ''} maxlength="${o.len || 40}" autocomplete="off" value="${esc(val == null ? '' : String(val))}"></span></label>`;
  };
  const mnErr = (where) => (MNS.err && MNS.errAt === where ? `<div class="warnbox" role="alert" data-testid="mn-err">${esc(MNS.err)}</div>` : '');
  function mnAccount(a) {
    const open = !!MNS.open[a.id],
      bal = MD.balanceOf(MLEDG, a.id),
      h = MD.history(MLEDG, a.id),
      editing = MNS.edit === a.id;
    let b = `<article class="card mncard${open ? ' open' : ''}" data-testid="mn-account" data-id="${esc(a.id)}"><button type="button" class="rfhd rftap" data-mn-open="${esc(a.id)}" aria-expanded="${open}" data-testid="mn-account-toggle"><span class="rfnm"><b>${esc(a.name)}</b><span class="note">${mnKind(a.kind)}${a.closedAt ? ' · closed ' + mnDate(a.closedAt) : ''}${a.bank ? ' · ' + esc(a.bank.institution || 'bank') + (a.bank.mask ? ' ••' + esc(a.bank.mask) : '') : ''}</span></span><b class="num" data-testid="mn-balance">${mn$(bal)}</b><span class="cx" aria-hidden="true">${open ? '▾' : '▸'}</span></button>`;
    if (!open) return b + '</article>';
    b += `<p class="note">Started with ${mn$(a.opening)} on ${mnDate(a.openedAt)}.${a.bank ? ' The balance is the one your bank reports.' : ''}</p>`;
    const rows = MNS.all[a.id] ? h : h.slice(0, MN_HIST);
    b += h.length
      ? `<ul class="rfmv mnhist" data-testid="mn-history">${rows
          .map((x) => `<li data-id="${esc(x.id)}"><span><b>${x.amount > 0 ? 'From ' : 'To '}${esc(x.other)}</b><span class="note">${mnDate(x.date)}${x.memo ? ' · ' + esc(x.memo) : ''}${x.status !== 'recorded' ? ' · ' + esc(MD.STATUS[x.status]) : ''}${x.after !== null ? ' · then ' + mn$(x.after) : ''}</span></span><b class="num ${x.amount > 0 ? 'ok' : ''}">${mnSigned(x.amount)}</b>${x.source === 'manual' ? `<button type="button" class="ic mnx" data-mn-del="${esc(x.id)}" aria-label="Delete this record" data-testid="mn-del">×</button>` : ''}</li>`)
          .join('')}</ul>${h.length > MN_HIST ? `<button type="button" class="chip link" data-mn-all="${esc(a.id)}" data-testid="mn-hist-all">${MNS.all[a.id] ? 'Show fewer' : 'Show all ' + h.length}</button>` : ''}`
      : '<p class="note" data-testid="mn-history-none">No transfers recorded yet.</p>';
    if (editing) {
      const F = MNS.editF;
      b += `<div class="mnform" data-testid="mn-edit-form">${mnIn('e.name', 'Name', F.name)}<label class="f stack"><span class="lb">Kind</span><select class="loansel" data-mn-f="e.kind" aria-label="Kind" data-testid="mn-e-kind">${Object.keys(MD.KINDS).map((k) => `<option value="${k}"${k === F.kind ? ' selected' : ''}>${MD.KINDS[k].label}</option>`).join('')}</select></label>${a.bank ? '' : mnIn('e.opening', 'Starting balance', F.opening, { pre: '$', im: 'decimal', len: 16 }) + mnIn('e.openedAt', 'Starting balance date', F.openedAt, { type: 'date', max: mnToday() })}${mnErr('edit')}<div class="mnrow"><button type="button" class="btn" data-mn-edit-save data-testid="mn-edit-save">Save</button><button type="button" class="btn plain" data-mn-edit-cancel>Cancel</button></div></div>`;
    } else
      b += `<div class="mnrow">${a.closedAt ? `<button type="button" class="chip" data-mn-reopen="${esc(a.id)}" data-testid="mn-reopen">Reopen</button>` : `<button type="button" class="chip" data-mn-edit="${esc(a.id)}" data-testid="mn-edit">Edit</button><button type="button" class="chip" data-mn-close="${esc(a.id)}" data-testid="mn-close">${h.length ? 'Close account' : 'Remove'}</button>`}</div>${mnErr('acct-' + a.id)}`;
    return b + '</article>';
  }
  /* K34 (INT2): one primary (filled) button per page. Empty page: Start with Personal and Trust; an open Add or Edit form: its Save; otherwise Record transfer. */
  function mnTransferForm() {
    const T = MNS.tr;
    if (mnOpen().length < 1) return '';
    return `<div class="sec">Move money ${infoBtn('moneyrec')}</div><section class="card mnform" data-testid="mn-transfer"><label class="f stack"><span class="lb">From</span>${mnSel('from', T.from, { blank: 'Pick an account', outside: true, label: 'From' })}</label><label class="f stack"><span class="lb">To</span>${mnSel('to', T.to, { blank: 'Pick an account', outside: true, label: 'To' })}</label>
      ${mnIn('amount', 'Amount', T.amount, { pre: '$', im: 'decimal', len: 16 })}${mnIn('date', 'Date', T.date || mnToday(), { type: 'date', max: mnToday() })}${mnIn('memo', 'Note (optional)', T.memo, { len: 120, ph: 'What it was for' })}
      ${mnErr('tr')}<button type="button" class="btn${MNS.add || MNS.edit ? ' plain' : ''}" data-mn-record data-testid="mn-record">Record transfer</button><p class="note">Choose Outside your accounts ${infoBtn('moneyout')} for money that comes in from or goes out to anyone else.</p></section>`;
  }
  function mnAddForm(first) {
    const F = MNS.addF;
    if (!MNS.add && !first) return `<button type="button" class="chip link" data-mn-add data-testid="mn-add">Add an account</button>`;
    return `<section class="card mnform" data-testid="mn-add-form">${first ? '' : '<h3>Add an account</h3>'}${mnIn('a.name', 'Name', F.name, { ph: 'Personal checking' })}<label class="f stack"><span class="lb">Kind</span><select class="loansel" data-mn-f="a.kind" aria-label="Kind" data-testid="mn-a-kind">${Object.keys(MD.KINDS).map((k) => `<option value="${k}"${k === F.kind ? ' selected' : ''}>${MD.KINDS[k].label}</option>`).join('')}</select></label>
      ${mnIn('a.opening', 'What it holds today', F.opening, { pre: '$', im: 'decimal', len: 16, ph: '0', info: 'moneystart' })}${mnIn('a.openedAt', 'As of', F.openedAt || mnToday(), { type: 'date', max: mnToday() })}${mnErr('add')}
      <div class="mnrow"><button type="button" class="btn${first ? ' plain' : ''}" data-mn-add-save data-testid="mn-add-save">Add account</button>${first ? '' : '<button type="button" class="btn plain" data-mn-add-cancel>Cancel</button>'}</div></section>`;
  }
  /* the plan's planned transfers (Refinances' moves) that land in or pass through an account */
  function mnPlanned() {
    if (!S.houses.length || typeof E.refiOverview !== 'function') return '';
    let R;
    try {
      R = E.refiOverview(S, { planOf: PLAN, _pl: PLAN(S) });
    } catch (e) {
      return '';
    }
    const mv = MD.withPicks(MLEDG, R.moves).filter((m) => m.pickable);
    if (!mv.length) return '';
    const show = MNS.allPlan ? mv : mv.slice(0, MN_PLAN),
      left = mv.filter((m) => !m.account).length;
    return `<div class="sec">Planned transfers from your plan ${infoBtn('moneyplan')}</div><section class="card" data-testid="mn-planned"><p class="note">${left ? left + ' of ' + mv.length + ' still need an account.' : 'Each one has an account.'} The amounts follow your plan.</p>${mnPlanList(show)}${mv.length > MN_PLAN ? `<button type="button" class="chip link" data-mn-allplan data-testid="mn-plan-all">${MNS.allPlan ? 'Show fewer' : 'Show all ' + mv.length}</button>` : ''}<button type="button" class="chip link" data-go="refi" data-testid="mn-refi">Open Refinances</button></section>`;
  }
  const MN_KIND = { 'refi-cash': 'Cash out', 'line-draw': 'Line draw' };
  const mnPlanList = (ms) =>
    `<ul class="rfmv mnplan">${ms
      .map(
        (m) =>
          `<li data-id="${esc(m.id)}"><span><b>${MN_KIND[m.kind]} ${mn$(Math.round(m.amount))}</b><span class="note">${m.month <= 0 ? 'this month' : dtm(m.month)} · ${esc(m.kind === 'line-draw' ? m.to.name : 'Cash-out refinance of ' + ((H(m.assetId) && H(m.assetId).addr) || 'a property'))}</span></span>${mnOpen().length ? mnSel('', m.account || '', { attr: `data-mn-pick="${esc(m.key)}"`, blank: m.kind === 'line-draw' ? 'Account it goes through' : 'Account it goes into', label: 'Account for ' + MN_KIND[m.kind] + ' ' + mn$(Math.round(m.amount)), tid: 'pick' }) : ''}</li>`,
      )
      .join('')}</ul>`;
  function moneyPage() {
    const top = '<div class="top"><button class="ic" data-go="finances" aria-label="Back">‹</button><h2>Money accounts</h2></div>';
    const lead = `<p class="note mnlead" data-testid="mn-records">Records only ${infoBtn('money')} Recording a transfer here notes money you moved yourself. It does not move real money and does not change your plan's numbers.</p>`;
    const open = mnOpen(),
      closed = MLEDG.accounts.filter((a) => a.closedAt);
    if (!MLEDG.accounts.length)
      return `${top}<section class="card" data-testid="mn-empty"><p class="rflead">Keep your money in separate accounts, like Personal, Trust and Business, and record what you move between them.</p>${lead}<div class="mnrow"><button type="button" class="btn" data-mn-starter data-testid="mn-starter">Start with Personal and Trust</button></div>${mnErr('starter')}</section><div class="sec">Or add your own</div>${mnAddForm(true)}`;
    const s = MD.summary(MLEDG);
    let b = `${top}<section class="card rfsum" data-testid="mn-summary"><div class="kg">${kpi('mn-k-total', 'Across your accounts', mn$(s.total))}${kpi('mn-k-n', 'Accounts', String(s.open))}${kpi('mn-k-tr', 'Transfers recorded', String(s.transfers))}</div>${lead}</section>`;
    b += `<div class="sec">Your accounts</div>${open.map(mnAccount).join('')}${mnAddForm(false)}`;
    if (closed.length)
      b += `<button type="button" class="chip link" data-mn-closed data-testid="mn-closed-toggle">${MNS.closed ? 'Hide' : 'Show'} ${closed.length} closed</button>${MNS.closed ? closed.map(mnAccount).join('') : ''}`;
    b += mnTransferForm();
    b += mnPlanned();
    b += `<div class="sec">Bank connection</div><section class="card" data-testid="mn-bank"><p class="note">Not connected yet. When it is, a connected account will show your bank's balance and its transfers will appear here by themselves. What you record now stays.</p></section>`;
    return b;
  }
  /* typing: keep the form values between renders (render rebuilds the page) */
  app.addEventListener('input', (e) => {
    const f = e.target && e.target.dataset && e.target.dataset.mnF;
    if (!f || routeOf() !== 'money') return;
    const [g, k] = f.indexOf('.') > 0 ? f.split('.') : ['tr', f];
    (g === 'a' ? MNS.addF : g === 'e' ? MNS.editF : MNS.tr)[k] = e.target.value;
  });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.mnF !== undefined && routeOf() === 'money') {
      const f = t.dataset.mnF,
        [g, k] = f.indexOf('.') > 0 ? f.split('.') : ['tr', f];
      (g === 'a' ? MNS.addF : g === 'e' ? MNS.editF : MNS.tr)[k] = t.value;
      return;
    }
    if (t.dataset.mnPick === undefined) return;
    const r = MD.setPick(MLEDG, t.dataset.mnPick, t.value);
    if (!r.ok) return mnToast(r.reason);
    if (!mnSave('pick')) return render();
    logEv('money-pick', t.value ? 'picked an account for a planned transfer' : 'cleared a planned transfer account');
    mnToast(t.value ? 'Planned transfer set to ' + MD.nameOf(MLEDG, t.value) + '. Your plan is unchanged.' : 'Account cleared for that planned transfer.');
    render();
  });
  const mnFail = (where, r) => {
    MNS.err = r.reason;
    MNS.errAt = where;
    render();
  };
  const mnDone = (what, msg) => {
    MNS.err = '';
    if (!mnSave(what)) return render();
    logEv('money', what);
    render();
    if (msg) mnToast(msg);
  };
  app.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-mn-open],[data-mn-all],[data-mn-add],[data-mn-add-save],[data-mn-add-cancel],[data-mn-record],[data-mn-del],[data-mn-edit],[data-mn-edit-save],[data-mn-edit-cancel],[data-mn-close],[data-mn-reopen],[data-mn-starter],[data-mn-allplan],[data-mn-closed]');
    if (!t || routeOf() !== 'money') return;
    ev.preventDefault();
    const now = dateAt(0),
      d = t.dataset;
    if (d.mnOpen !== undefined) {
      MNS.open[d.mnOpen] = !MNS.open[d.mnOpen];
      return render();
    }
    if (d.mnAll !== undefined) {
      MNS.all[d.mnAll] = !MNS.all[d.mnAll];
      return render();
    }
    if (d.mnAllplan !== undefined) {
      MNS.allPlan = !MNS.allPlan;
      return render();
    }
    if (d.mnClosed !== undefined) {
      MNS.closed = !MNS.closed;
      return render();
    }
    if (d.mnAdd !== undefined || d.mnAddCancel !== undefined) {
      MNS.add = d.mnAdd !== undefined;
      MNS.err = '';
      return render();
    }
    if (d.mnStarter !== undefined) {
      const cash = S.p && isFinite(+S.p.cash) ? Math.max(0, +S.p.cash) : 0,
        a = MD.addAccount(MLEDG, { name: 'Personal', kind: 'personal', opening: cash }, now);
      if (!a.ok) return mnFail('starter', a);
      const b = MD.addAccount(MLEDG, { name: 'Trust', kind: 'trust', opening: 0 }, now);
      if (!b.ok) return mnFail('starter', b);
      MNS.open = {};
      return mnDone('added Personal and Trust accounts', 'Personal starts at ' + mn$(cash) + ', your savings in Finances, and Trust at $0. Edit either to match your bank.');
    }
    if (d.mnAddSave !== undefined) {
      const F = MNS.addF,
        r = MD.addAccount(MLEDG, { name: F.name, kind: F.kind, opening: String(F.opening).replace(/[$,\s]/g, ''), openedAt: F.openedAt || mnToday() }, now);
      if (!r.ok) return mnFail('add', r);
      MNS.add = false;
      MNS.addF = { name: '', kind: 'personal', opening: '', openedAt: '' };
      return mnDone('added a money account', MD.nameOf(MLEDG, r.id) + ' added.');
    }
    if (d.mnRecord !== undefined) {
      const T = MNS.tr,
        r = MD.addTransfer(MLEDG, { from: T.from, to: T.to, amount: String(T.amount).replace(/[$,\s]/g, ''), date: T.date || mnToday(), memo: T.memo }, now);
      if (!r.ok) return mnFail('tr', r);
      const msg = 'Recorded ' + mn$(+String(T.amount).replace(/[$,\s]/g, '')) + ' from ' + MD.nameOf(MLEDG, T.from) + ' to ' + MD.nameOf(MLEDG, T.to) + '.';
      MNS.tr = { from: T.from, to: T.to, amount: '', date: '', memo: '' };
      return mnDone('recorded a transfer', msg);
    }
    if (d.mnDel !== undefined) {
      const r = MD.removeTransfer(MLEDG, d.mnDel);
      if (!r.ok) return mnToast(r.reason);
      return mnDone('deleted a transfer record', 'Transfer record deleted.');
    }
    if (d.mnEdit !== undefined) {
      const a = MD.acc(MLEDG, d.mnEdit);
      MNS.edit = d.mnEdit;
      MNS.editF = { name: a.name, kind: a.kind, opening: String(a.opening), openedAt: a.openedAt };
      MNS.err = '';
      return render();
    }
    if (d.mnEditCancel !== undefined) {
      MNS.edit = '';
      MNS.err = '';
      return render();
    }
    if (d.mnEditSave !== undefined) {
      const F = MNS.editF,
        a = MD.acc(MLEDG, MNS.edit),
        o = { name: F.name, kind: F.kind };
      if (a && !a.bank) Object.assign(o, { opening: String(F.opening).replace(/[$,\s]/g, ''), openedAt: F.openedAt });
      const r = MD.editAccount(MLEDG, MNS.edit, o, now);
      if (!r.ok) return mnFail('edit', r);
      MNS.edit = '';
      return mnDone('edited a money account', 'Saved.');
    }
    if (d.mnClose !== undefined) {
      const r = MD.removeAccount(MLEDG, d.mnClose, now);
      if (!r.ok) return mnFail('acct-' + d.mnClose, r);
      delete MNS.open[d.mnClose];
      return mnDone(r.removed ? 'removed a money account' : 'closed a money account', r.removed ? 'Account removed.' : 'Account closed. Its records stay under Show closed.');
    }
    if (d.mnReopen !== undefined) {
      const r = MD.reopenAccount(MLEDG, d.mnReopen);
      if (!r.ok) return mnFail('acct-' + d.mnReopen, r);
      return mnDone('reopened a money account', 'Account reopened.');
    }
  });
  /* another tab changed the ledger: read it again so this page never writes over it */
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== lsKey(MD.KEY)) return; /* INT3: the prefixed key under Account 2 / sign-in; null = the other tab cleared storage */
    MLEDG = MD.load(localStorage);
    if (routeOf() === 'money' || routeOf() === 'refi') render();
  });
