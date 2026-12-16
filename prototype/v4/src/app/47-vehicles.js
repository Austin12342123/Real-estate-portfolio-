  /* ---------- VH1: the Vehicles category. Off by default (Settings > Vehicles category). The switch and the vehicles live in ONE key, 'rep-v4-vehicles', never inside a portfolio, so no migration, backup restore or plan can replace them. The key starts with rep-v4, so when sign-in is on it is stored under the signed-in account's own prefix (data/accounts.js): another account sees its own list, and the same account sees the same list on every visit. ---------- */
  const VKEY = 'rep-v4-vehicles';
  let VEH = { on: false, items: [] },
    vehOpen = '';
  const vehLoad = () => {
    try {
      const o = JSON.parse(localStorage.getItem(VKEY));
      if (o && typeof o === 'object') VEH = { on: o.on === true, items: E.vehList(o.items) };
    } catch (e) {}
  };
  const vehSave = () => {
    try {
      localStorage.setItem(VKEY, JSON.stringify({ v: 1, on: VEH.on, items: VEH.items }));
    } catch (e) {
      logEv('storage', 'vehicles not stored: ' + String((e && e.message) || e).slice(0, 80));
    }
  };
  vehLoad();
  /* VH2: the plan's one vehicle input. While the switch is on and a vehicle exists, S.veh is that list (never saved: S.veh is not enumerable); otherwise it is removed and the plan is exactly what it was. Called before every draw and every PLAN(S). */
  let VSIG = null,
    VEHL = null;
  const vehSync = () => {
    VEH.items.forEach((v) => {
      if (v.boughtOn) v.owned = E.vehOwnedNow(v, isoToday()); /* E-DATE1-3: counted from Bought on every day, never frozen at the day the date was picked */
    });
    const sig = VEH.on ? JSON.stringify(VEH.items) : '';
    if (sig !== VSIG) {
      VSIG = sig;
      VEHL = VEH.on && VEH.items.length ? E.vehList(VEH.items) : null;
    }
    if (S && S.veh !== (VEHL || undefined)) E.withVeh(S, VEHL);
  };
  VEH_SYNC = vehSync;
  vehSync();
  const vehById = (id) => VEH.items.find((v) => v.id === id);
  /* a number box or name box edit: p = 'v.<id>.<field>' */
  function vehSet(id, k, s) {
    const v = vehById(id);
    if (!v) return false;
    if (k === 'name') v.name = String(s).slice(0, 80);
    else if ((k === 'dep' || k === 'miles') && String(s).trim() === '') {
      v[k] = null; /* blank = automatic (value loss) / not given (miles) */
    } else {
      const n = parseFloat(String(s).replace(/,/g, '').replace(/[^0-9.\-eE+]/g, ''));
      if (isNaN(n) || ['price', 'down', 'rate', 'termY', 'ins', 'upkeep', 'dep', 'owned', 'age', 'miles'].indexOf(k) < 0) return false;
      const was = v[k];
      v[k] = n;
      if (k === 'owned' && v.boughtOn && Math.abs(n - was) > 0.004) {
        v.boughtOn = null; /* E-DATE1-3: a typed Years you have owned it is kept only without a date, so typing it clears the date (the page says so) */
        vehTyped = id;
      }
      Object.assign(v, E.vehClean(v));
    }
    vehSave();
    return true;
  }
  const vehAdd = (type) => {
    const v = E.vehNew(type || 'car', 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
    VEH.items.push(v);
    vehOpen = v.id;
    vehSave();
  };
  const vehNote = () => {
    if (!VEH.on || !VEH.items.length) return '';
    const t = E.vehTotals(VEH.items);
    return `<p class="note" data-testid="veh-nw-note">Vehicles count in the figures above: net worth includes <b>${$s(t.nw)}</b> (worth minus loans) and cash flow includes <b class="${cfc(-t.cost)}">${$s(-t.cost)}/mo</b> (loan, insurance, upkeep).${infoBtn('vehicles')}</p>`;
  };
  /* DATE1: a vehicle's bought-on day. It sets 'Years you have owned it' (whole months / 12), which sets its worth today and its loan left; the page says so. Vehicles are always owned. */
  const vehMinDate = () => TODAY0.getFullYear() - 80 + '-01-01';
  const vehBoughtRow = (v) => {
    const fromDate = v.boughtOn ? E.vehOwnedNow(v, isoToday()) : null,
      say = vehBad === v.id
        ? 'That date is not saved: pick a day from ' + vehMinDate().slice(0, 4) + ' to today.'
        : !v.boughtOn
          ? vehTyped === v.id
            ? 'You typed Years you have owned it, so the Bought on date was cleared. Pick a date to count from it again.'
            : 'Date not recorded. Picking it sets Years you have owned it.'
          : 'Owned ' + fromDate + ' years (since ' + esc(v.boughtOn) + ', counted again every day): this sets its worth today and the loan left below.';
    return `<div class="f" data-testid="veh-bought-on"><span class="lb">Bought on</span><span class="iw"><input type="date" data-vbought="${v.id}" value="${v.boughtOn || ''}" min="${vehMinDate()}" max="${isoToday()}" aria-label="Bought on" data-testid="veh-bought-input"></span></div><p class="note" data-testid="veh-bought-say">${say}</p>`;
  };
  let vehBad = null,
    vehTyped = null;
  function vehBought(id, v0) {
    const v = vehById(id);
    if (!v) return;
    const ok = v0 === '' || (E.dateOk(v0, isoToday()) && v0 >= vehMinDate());
    vehBad = ok ? null : id;
    if (ok) {
      v.boughtOn = v0 || null;
      if (v.boughtOn) v.owned = E.vehOwnedNow(v, isoToday());
      vehTyped = null;
      vehSave();
      vehSync();
    }
    render();
  }
  const vehEditor = (v) => {
    const P = 'v.' + v.id + '.',
      c = E.vehCalc(v, 0),
      f5 = E.vehCalc(v, 5),
      au = E.vehAuto(v),
      hasMiles = ['car', 'truck', 'motorcycle', 'other'].indexOf(v.type) >= 0,
      kinds = E.vehType(v.type).kinds,
      kindSeg = kinds ? `<div class="f head"><span class="lb">${esc(E.vehType(v.type).label)} kind</span></div><div class="seg" style="margin-top:0" role="radiogroup" aria-label="${esc(E.vehType(v.type).label)} kind">${kinds.map(([k, l]) => `<button type="button" role="radio" data-vkind="${v.id}" data-val="${k}" class="${v.kind === k ? 'on' : ''}" aria-checked="${v.kind === k}" data-testid="veh-kind-${k}">${l}</button>`).join('')}</div>` : '',
      L = (a, b, cls) => `<div class="bkr ${cls || ''}"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="vhed" data-testid="veh-editor" data-vid="${v.id}">
      <label class="f"><span class="lb">Name</span><span class="iw"><input class="t" data-p="${P}name" type="text" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" value="${esc(v.name)}" aria-label="Vehicle name" data-testid="veh-name"></span></label>
      <div class="f stack"><span class="lb">Type</span><select class="loansel" data-vtype="${v.id}" aria-label="Vehicle type" data-testid="veh-type">${E.VEH_TYPES.map((t) => `<option value="${t.k}"${t.k === v.type ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
      ${kindSeg}
      ${field('Price paid', P + 'price', grp(v.price), { pre: '$' })}${field('Down payment', P + 'down', grp(v.down), { pre: '$' })}${field('Loan rate', P + 'rate', v.rate, { suf: '%' })}${field('Loan years', P + 'termY', v.termY, {})}
      ${field('Insurance a month', P + 'ins', grp(v.ins), { pre: '$' })}${field('Fuel, upkeep and storage a month', P + 'upkeep', grp(v.upkeep), { pre: '$' })}${field('Years old when you bought it', P + 'age', v.age, { info: 'vehdep' })}${vehBoughtRow(v)}${field('Years you have owned it', P + 'owned', v.owned, {})}${hasMiles ? field('Miles a year (optional)', P + 'miles', v.miles == null ? '' : grp(v.miles), { ph: 'not given', info: 'vehdep' }) : ''}
      <div class="f head"><span class="lb">Collector or appreciating${infoBtn('vehdep')}</span></div><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Collector vehicle">${[['0', 'No'], ['1', 'Yes, no loss']].map(([k, l]) => `<button type="button" role="radio" data-vcoll="${v.id}" data-val="${k}" class="${(v.coll ? '1' : '0') === k ? 'on' : ''}" aria-checked="${(v.coll ? '1' : '0') === k}" data-testid="veh-coll-${k}">${l}</button>`).join('')}</div>
      ${field('Loses value a year', P + 'dep', v.dep == null ? '' : v.dep, { suf: '%', ph: 'Auto ' + Math.round(au.avg), info: 'vehdep' })}
      <p class="note" data-testid="veh-auto-hint">${v.dep == null ? 'Auto: about ' + Math.round(au.avg) + '%/yr (' + esc(au.tier) + ').' : 'You typed ' + v.dep + '%/yr, so the automatic rate (about ' + Math.round(au.avg) + '%/yr, ' + esc(au.tier) + ') is not used. Clear the box to go back to it.'}</p>
      <div class="bk" data-testid="veh-sum"><h4>Today <small>${esc(E.vehType(v.type).label)}</small></h4>
        ${L('Worth today', $f(c.value))}${L('Loan left', c.debt > 0.5 ? '−' + $f(c.debt) : 'none')}${L('Net worth from it', $s(c.nw), 'tot')}${L('Loan payment a month', c.payment > 0.5 ? '−' + $f(c.payment) : 'none')}${L('Insurance, fuel and upkeep', '−' + $f(v.ins + v.upkeep))}${L('Cash flow a month', $s(-c.cost), 'tot ' + cfc(-c.cost))}
        <h4 style="margin-top:10px">In 5 years</h4>${L('Worth', $f(f5.value))}${L('Loan left', f5.debt > 0.5 ? '−' + $f(f5.debt) : 'none')}${L('Net worth from it', $s(f5.nw), 'tot')}</div>
      ${ask === 'vdel:' + v.id ? confirmBox('Remove ' + esc(v.name) + '?', 'data-vdel-yes="' + v.id + '"', 'Yes, remove') : `<button class="btn ghost" data-vdel="${v.id}" data-testid="veh-remove">Remove this vehicle</button>`}</div>`;
  };
  /* the category card, shaped like Homes / Commercial / Businesses; nothing at all while the switch is off */
  const vehCard = () => {
    if (!VEH.on) return '';
    CDEF['cat-vehicles'] = true;
    const open = !(UI.coll['cat-vehicles'] === undefined ? CDEF['cat-vehicles'] : UI.coll['cat-vehicles']),
      t = E.vehTotals(VEH.items),
      sub = VEH.items.length
        ? `<span class="cstrip" data-testid="cat-strip-vehicles"><b data-testid="cat-count-vehicles">${t.n}</b> ${t.n === 1 ? 'vehicle' : 'vehicles'} · <b class="${cfc(-t.cost)}" data-testid="cat-cf-vehicles">${$s(-t.cost)}/mo</b> · <span data-testid="cat-price-vehicles">${$k(t.value)}</span></span>`
        : 'None yet';
    const rows = VEH.items
      .map((v) => {
        const c = E.vehCalc(v, 0),
          on = vehOpen === v.id;
        return `<div class="vh" data-testid="veh-row" data-vid="${v.id}"><button type="button" class="rowbtn" data-vopen="${v.id}" aria-expanded="${on}" data-testid="veh-toggle"><span><b>${esc(v.name || 'Vehicle')}</b> · ${esc(E.vehType(v.type).label)} · worth ${$f(c.value)}</span><span class="chev" aria-hidden="true">${on ? '▾' : '›'}</span></button>${on ? vehEditor(v) : ''}</div>`;
      })
      .join('');
    return `<section class="card cat${open ? ' open' : ''}" data-testid="cat-vehicles"><div class="cathw"><div class="cath" data-coll="cat-vehicles" role="button" tabindex="0" aria-expanded="${open}" data-testid="cat-header-vehicles"><span class="catt"><b>Vehicles</b></span><span class="chev" aria-hidden="true">›</span></div><div class="cats" data-testid="cat-sub-vehicles">${sub}</div></div>
      ${open ? `<div class="catbody" data-catbody="vehicles">${rows || '<p class="none" data-testid="cat-empty-vehicles">None yet</p>'}<button class="addrow" data-vadd="1" data-testid="add-vehicle">+ Add a vehicle</button></div>` : ''}</section>`;
  };
  /* the Settings row: the only place the category is switched on or off. Switching off hides it and keeps every vehicle. */
  const vehSettings = () =>
    `<div class="sec">Vehicles category${infoBtn('vehicles')}</div><section class="card" data-testid="veh-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Vehicles category">${[
      ['off', 'Hidden'],
      ['on', 'Shown'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-vehon="${k}" class="${VEH.on === (k === 'on') ? 'on' : ''}" aria-checked="${VEH.on === (k === 'on')}" data-testid="veh-${k}">${l}${k === 'off' ? ' (default)' : ''}</button>`,
      )
      .join('')}</div><p class="note">Shown adds a Vehicles card to the Planned page and counts your vehicles in net worth, cash flow, cash on hand and debt-to-income (never as rent). Each loses value on its own by kind and price${infoBtn('vehdep')}. Hiding the card keeps your vehicles.</p></section>`;
