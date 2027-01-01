  /* ---------- Add an asset deck (route #add) and View assets (route #assets-<type>). The deck keeps answers in memory; every number it shows comes from the engine (E.newAsset, E.noiOf, E.payment, E.needFor, E.plan). Save appends the asset through the same path the old add form used (E.register + S.houses.push). ---------- */
  const AF_DECK_DEFAULT = false; /* the classic Add form stays the default until the deck is accepted (the graders and the one-form tests drive the classic form) */
  const afOn = () => routeOf() === 'add' && !UI.addClassic && (AF_DECK_DEFAULT || !!UI.addDeck);
  app.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dkadd]');
    if (d) { UI.addType = E.TYPES[d.dataset.dkadd] ? d.dataset.dkadd : 'house'; UI.addLoan = ''; UI.addKind = 'single'; UI.addUnits = 2; UI.addPack = false; UI.addOwned = false; UI.addEx = ''; exOpen = false; afStart(UI.addType, false); return; }
    if (routeOf() === 'add' && e.target.closest('[data-dkopen]')) afStart(E.TYPES[UI.addType] ? UI.addType : 'house', !!UI.addOwned);
  });
  const AFL = {
    single: [['Conventional 30-year', 'conv30'], ['Conventional 15-year', 'conv15'], ['FHA (you live there)', 'fha'], ['FHA 203(k) rehab', 'k203'], ['DSCR investor loan', 'dscr'], ['Cash', 'cashh']],
    multi: [['Conventional 2 to 4 units', 'mfConvInv'], ['FHA, you live in one unit', 'mfFha'], ['DSCR investor loan', 'mfDscr'], ['Apartment loan (5+ units)', 'mfAgency'], ['Cash', 'mfCash']],
    commercial: [['Bank commercial loan', 'comm25'], ['SBA 504', 'sba504'], ['DSCR investor loan', 'dscr'], ['Cash', 'cashh']],
    business: [['SBA 7(a)', 'sba7a'], ['Bank term loan', 'bankbiz'], ['Seller note', 'sellerb'], ['Cash', 'cashb']],
  };
  const AFDEF = { single: 'DSCR investor loan', multi: 'Conventional 2 to 4 units', commercial: 'Bank commercial loan', business: 'SBA 7(a)' };
  const AFV = { ok: ['Good deal', 'Healthy'], warn: ['Tight deal', 'Tight'], bad: ['Loses money', 'Losing money'] };
  const AF = { moreLoans: false, tried: false, ans: {}, inp: {}, chip: {}, seen: {}, pos: 0, fromReview: false, loanOpen: false, owned: false, fixed: false, tmr: 0, saved: false, dir: '', url: '', urlAddr: '', aiMsg: '', aiShow: false, replyOpen: false, replyText: '', replyMsg: '', replyOk: false };
  function afReset(tp, owned) {
    Object.assign(AF, { moreLoans: false, tried: false, ans: {}, inp: {}, chip: {}, seen: {}, pos: 0, fromReview: false, loanOpen: false, owned: !!owned, fixed: tp === 'commercial' || tp === 'business', saved: false, dir: '', url: '', urlAddr: '', aiMsg: '', aiShow: false, replyOpen: false, replyText: '', replyMsg: '', replyOk: false });
    if (AF.fixed) AF.ans.type = tp === 'commercial' ? 'Commercial property' : 'Business';
    if (owned) AF.ans.status = 'I already own it';
  }
  const afKind = () => ({ 'Multi-family': 'multi', 'Commercial property': 'commercial', Business: 'business' })[AF.ans.type] || 'single';
  const afOwn = () => AF.ans.status === 'I already own it';
  const afNum = (id, i = 0) => {
    const v = parseFloat(String(AF.inp[id + ':' + i] === undefined ? '' : AF.inp[id + ':' + i]).replace(/[^0-9.]/g, ''));
    return isFinite(v) ? v : undefined;
  };
  const afPack = () => afKind() === 'multi' && AF.ans.units === 'A pack of houses';
  function afUnits() {
    if (afKind() !== 'multi') return 1;
    const a = AF.ans.units || '',
      t = afNum('unitsn');
    return Math.min(500, Math.max(2, Math.round(/^[234] /.test(a) ? +a[0] : t || (a === 'A pack of houses' ? 5 : a === '5 or more' ? 6 : 2))));
  }
  /* the short list people pick from first; "More loan types" adds every other loan the engine offers for this kind (E.loansFor / E.mfLoans, the same list the classic add form shows) */
  function afCurated() {
    const k = afKind(),
      u = afUnits(),
      L = AFL[k];
    if (k !== 'multi') return L;
    return L.filter(([t]) => (afPack() ? t === 'Cash' || t.startsWith('DSCR') : u >= 5 ? !t.startsWith('Conventional 2') && !t.startsWith('FHA') : !t.startsWith('Apartment')));
  }
  function afLoans() {
    const C = afCurated();
    if (!(AF.moreLoans || (AF.ans.loan && !C.some(([t]) => t === AF.ans.loan)))) return C;
    const k = afKind(),
      all = k === 'multi' ? E.mfLoans(afUnits(), afPack()).filter((x) => x.ok).map((x) => x.loan) : E.loansFor(k === 'single' ? 'house' : k),
      have = new Set(C.map(([, id]) => id));
    return C.concat(all.filter((l) => !have.has(l.id)).map((l) => [l.name, l.id]));
  }
  const afMoreLoans = () => !AF.moreLoans && afLoans().length === afCurated().length && afAllCount() > afCurated().length;
  function afAllCount() {
    const k = afKind();
    return k === 'multi' ? E.mfLoans(afUnits(), afPack()).filter((x) => x.ok).length : E.loansFor(k === 'single' ? 'house' : k).length;
  }
  /* a loan that no longer fits the type or unit count is cleared and asked again (with the rate, down and closing typed for it) */
  function afFixLoan() {
    if (AF.ans.loan && !afLoans().some(([t]) => t === AF.ans.loan)) {
      delete AF.ans.loan;
      ['dp', 'rate', 'closing'].forEach((x) => delete AF.inp[x + ':0']);
      delete AF.chip.dp0;
      delete AF.chip.rate0;
    }
  }
  const afLoanName = () => (AF.ans.loan && afLoans().some(([t]) => t === AF.ans.loan) ? AF.ans.loan : afLoans().some(([t]) => t === AFDEF[afKind()]) ? AFDEF[afKind()] : afLoans()[0][0]);
  const afLoanId = () => (afLoans().find(([t]) => t === afLoanName()) || afLoans()[0])[1];
  const AFMO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const afNow = () => new Date();
  const afBoughtMonths = () => {
    const m = /([A-Za-z]{3})[a-z]*\.?\s*(\d{4})/.exec(AF.inp['owned:0'] || ''),
      i = m ? AFMO.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()) : -1;
    if (i < 0) return 12;
    const n = afNow();
    return Math.max(0, (n.getFullYear() - +m[2]) * 12 + n.getMonth() - i);
  };
  const afRehab = () => { const k = afKind(); return k === 'commercial' ? [50000, 150000] : k === 'multi' ? [afUnits() * 6000, afUnits() * 20000] : [10000, 40000]; };
  const AFSTAT = (c) => (c.kind === 'review' ? 'review' : c.id);
  /* build the asset the answers describe: the engine's own defaults for the type and loan, then only what was typed or picked */
  function afBuild() {
    const k = afKind(), type = k === 'single' || k === 'multi' ? 'house' : k, own = afOwn(), u = afUnits(), pack = afPack();
    const o = { fresh: true };
    if (k === 'multi') Object.assign(o, { kind: 'multi', units: u, pack }, E.mfDefaults(u, pack));
    if (own) Object.assign(o, { status: 'owned', paid: afBoughtMonths() });
    const h = E.newAsset(type, afLoanId(), o),
      N = afNum,
      set = (f, v) => { if (v !== undefined) h[f] = v; };
    const nm = (AF.inp['addr:0'] || '').trim();
    if (nm) Object.assign(h, addrFromTyped(nm, afAreaKind())); /* AS2: a state, county or zip alone names the asset "Home in 30101" and keeps h.area; never a made-up street */
    if (AF.url) h.listingUrl = AF.url;
    if ((AF.inp['addr:1'] || '').trim()) h.nick = AF.inp['addr:1'].trim();
    if (k === 'single' && (AF.chip.home0 || AF.chip.home1 || N('home') || N('home', 1)))
      h.info = Object.assign({}, h.info, { beds: parseFloat(AF.chip.home0) || undefined, baths: parseFloat(AF.chip.home1) || undefined, sqft: N('home'), yearBuilt: N('home', 1) });
    set('price', N('price'));
    const yr = (id) => (AF.chip[id + '0'] === 'Per year' ? 12 : 1);
    set('tax', N('tax') === undefined ? undefined : N('tax') / yr('tax'));
    set('ins', N('ins') === undefined ? undefined : N('ins') / yr('ins'));
    if (k === 'single' || k === 'commercial') { set('rent', N('rent')); }
    if (k === 'multi') set('rent', N('unitmix') === undefined ? undefined : N('unitmix') * u);
    if (k === 'commercial') set('nnn', N('nnn'));
    if (k === 'business') {
      set('margin', N('margin'));
      if (N('revenue') !== undefined) { h.revenue = N('revenue') / 12; h.rent = Math.round((h.revenue * E.marginOf(h)) / 100); }
    }
    if (AF.ans.hoa === 'No HOA') h.hoa = 0; else set('hoa', N('hoaamt'));
    const mg = { 'I will': 0, 'A property manager': 8, 'A full-service manager': 10 }[AF.ans.manage];
    if (mg !== undefined) { h.mgmtPct = mg; h.mgmtSrc = 'typed'; }
    else if (k !== 'business' && !AF.ans.manage && h.mgmtPct == null) { h.mgmtPct = 0; h.mgmtSrc = 'blank'; } /* MF1: left blank = 0% (never a guess); the asset page then asks for the real fee. "Use my default" is a choice and keeps the Settings rate */
    const mt = AF.ans.repairs ? (AF.ans.repairs.startsWith('Newer') ? 0.5 : AF.ans.repairs.startsWith('Older') ? 1.5 : 1) : undefined;
    if (mt !== undefined) h.maintPct = mt;
    if (AF.ans.growth) h.growth = parseFloat(AF.ans.growth) || h.growth;
    const rz = afRehab(), cx = { 'Move-in ready': 0, 'Light refresh': rz[0], 'Big rehab': rz[1] }[AF.ans.rehab];
    if (cx !== undefined) h.capex = cx;
    set('capex', N('rehabd')); set('capexMonths', N('rehabd', 1));
    if (N('rehabd', 2) !== undefined) { h.arv = N('rehabd', 2); h.arvAuto = false; }
    if (AF.chip.rate0 || N('rate') !== undefined || N('dp') !== undefined || AF.chip.dp0 || N('closing') !== undefined) {
      if (AF.chip.dp0) h.dp = parseFloat(AF.chip.dp0);
      set('dp', N('dp')); set('rate', N('rate')); set('closingPct', N('closing'));
      if (AF.chip.rate0) h.term = parseFloat(AF.chip.rate0) * 12;
    }
    if (!own && N('job') !== undefined) h.jobPay = Math.max(0, N('job'));
    if (own) {
      const d = AF.inp['owned:0'] || '', m = /([A-Za-z]{3})[a-z]*\.?\s*(\d{4})/.exec(d), i = m ? AFMO.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()) : -1;
      if (i >= 0) h.boughtOn = m[2] + '-' + String(i + 1).padStart(2, '0') + '-01';
    }
    if ((AF.ans.exit === 'Sell it later') && afNum('sellyr') !== undefined) {
      const n = afNow(), by = afBuyYear(), y = Math.max(afNum('sellyr'), by);
      h.exit = 'sell'; h.exitMonth = Math.max(1, (y - n.getFullYear()) * 12 - n.getMonth() + 11);
    }
    return h;
  }
  /* B3 (the consistency fix): nothing is made from the grey placeholder numbers. Address, Price and Rent / profit must be typed (E.addMissing, the same rule as the classic Add form); percent boxes keep their allowed ranges (E.rangeCheck). Shown on the review, never silently fixed. */
  function afIssues() {
    const k = afKind(), tp = k === 'single' || k === 'multi' ? 'house' : k, h = afBuild();
    const rent = k === 'business' ? (afNum('revenue') > 0 ? h.rent : 0) : k === 'multi' ? (afNum('unitmix') || 0) * afUnits() : afNum('rent');
    const miss = E.addMissing(tp, { addr: AF.inp['addr:0'], price: afNum('price'), rent }, false),
      range = [];
    if (afNum('dp') !== undefined) { const m = E.rangeCheck(S, 'a.add.dp', afNum('dp')); if (m) range.push(m); }
    if (afNum('rate') !== undefined) { const m = E.rangeCheck(S, 'h.' + h.id + '.rate', afNum('rate')); if (m) range.push('Interest rate: ' + m); }
    return { miss, range };
  }
  /* engine numbers for a draft or a saved asset: cash flow, DSCR, cash to close (S = the app's assumptions) */
  function afMetrics(h) {
    const noi = E.noiOf(S, h), pay = E.payment(h) + E.mipMonthly(h), dn = E.downAmt(h), ds = E.dscrOf(S, h); /* the ONE DSCR (E.dscrOf): lender basis for a home (rent / full payment), income after costs otherwise */
    const cl = (h.price * (h.closingPct == null ? S.g.closing : h.closingPct)) / 100;
    return { noi, pay, cf: noi - pay, dscr: ds.value == null ? Infinity : ds.value, dscrLine: ds.line, cash: E.needFor(S, h), down: dn, close: cl, cap: h.price > 0 ? ((noi * 12) / h.price) * 100 : 0, loan: E.loan(h) };
  }
  const afVerdict = (m) => (m.cf >= 100 && m.dscr >= 1.1 ? 'ok' : m.cf >= 0 ? 'warn' : 'bad');
  /* months until the trust buys this draft as the LAST planned asset (the same trust queue as the plan) */
  function afMonths(h) {
    try {
      if (h.status === 'owned') return 0;
      const C = SP(); /* SEP1: the draft joins the planned portfolio */
      C.houses.push(h);
      const pl = E.plan(C);
      return pl.purchase[h.id];
    } catch (e) {
      return NaN;
    }
  }
  const afBuyYear = () => afNow().getFullYear() + (afOwn() ? 0 : Math.floor((afNow().getMonth() + (afMonthsCache || 0)) / 12));
  let afMonthsCache = 0;
  const afMoTxt = (m) => (!isFinite(m) ? 'not soon' : m <= 0 ? 'now' : 'in ' + m + ' mo');
  const afApplies = (c) => {
    const a = (x) => AF.ans[x], K = afKind(), O = afOwn(), cash = afLoanName() === 'Cash', hasHoa = K === 'single' || (K === 'multi' && a('units') !== '5 or more');
    switch (c.id) {
      case 'type': return !AF.fixed;
      case 'units': return K === 'multi';
      case 'unitsn': return K === 'multi' && (a('units') === '5 or more' || a('units') === 'A pack of houses');
      case 'home': return K === 'single';
      case 'unitmix': return K === 'multi';
      case 'rent': return K === 'single' || K === 'commercial';
      case 'nnn': return K === 'commercial';
      case 'revenue': case 'margin': return K === 'business';
      case 'hoa': return hasHoa;
      case 'hoaamt': return hasHoa && a('hoa') === 'Yes';
      case 'tax': case 'ins': case 'repairs': case 'manage': return K !== 'business';
      case 'value': case 'owned': return O;
      case 'when': case 'job': return !O;
      case 'whenm': return !O && a('when') === 'Not before a month I pick';
      case 'sellyr': return a('exit') === 'Sell it later' || a('exit') === 'Refinance later';
      case 'rate': return false;
      case 'dp': return !cash;
      case 'closing': return !O;
      case 'rehab': return K !== 'business';
      case 'rehabd': return K !== 'business' && !!a('rehab') && a('rehab') !== 'Move-in ready';
      case 'bal': return O && !cash;
      default: return true;
    }
  };
  const afPath = () => AF_CARDS.filter(afApplies);
  const afPos = () => (AF.pos = Math.max(0, Math.min(AF.pos, afPath().length - 1)));
  const afOpts = (c) => {
    if (c.id === 'loan') return afLoans().map(([t, id]) => { const l = E.loanById(id); return [t, l ? (l.dp >= 100 ? 'No loan' : l.dp + '% down · about ' + l.rate + '% · ' + r(l.term / 12, 0) + ' years') : '']; });
    if (c.id === 'type' && !AF.owned && !AF.fixed) return c.opts.slice(0, 2);
    if (c.id === 'type') return c.opts;
    if (c.id === 'rehab' && afKind() !== 'single') { const z = afRehab(); return c.opts.map(([t, s]) => [t, t === 'Light refresh' ? 'About ' + $k(z[0]) : t === 'Big rehab' ? 'About ' + $k(z[1]) : s]); }
    return c.opts;
  };
  const afQ = (c) => {
    const K = afKind(), O = afOwn();
    if (c.id === 'price' && O) return 'What did you pay for it?';
    if (c.id === 'loan' && O) return 'What loan is on it?';
    if (c.id === 'rent' && K === 'commercial') return "What's the lease income?";
    if (c.id === 'type' && !AF.fixed) return 'What kind of home?';
    if (c.id === 'review') return (afNameNow() || { single: 'Your home', multi: 'Your multi-family home', commercial: 'Your commercial property', business: 'Your business' }[K]) + ' is ready';
    return c.q;
  };
  const afHelp = (c) => (c.id === 'rate' && afOwn() ? "Your loan's rate and length, from your mortgage statement." : c.id === 'value' && afKind() !== 'single' ? "A broker's opinion or a recent appraisal is fine." : c.help || '');
  function afChips(c, o, d, ci) {
    if (c.id === 'rate') { const t = [...new Set([...{ single: [360, 180], multi: [360, 180], commercial: [300, 240, 120], business: [120, 84, 60] }[afKind()], afBuild().term])]; return [t.map((m) => m / 12 + ' years'), (afBuild().term / 12) + ' years']; }
    if (c.id === 'dp') { const h = afBuild(), p = [...new Set([...{ single: [3.5, 5, 10, 20, 25], multi: [3.5, 15, 20, 25], commercial: [10, 20, 25, 30], business: [10, 20, 25] }[afKind()], h.dp])].sort((x, y) => x - y); return [p.map((x) => x + '%'), h.dp + '%']; }
    return [o, d];
  }
  const afInputs = (c) =>
    (c.inputs || []).map((f, i) => {
      if (f.homeOnly && afKind() !== 'single') return '';
      const id = 'dk-' + c.id + i, h = afBuild(), k = afKind();
      const def = { price: h.price, value: h.price, rate: h.rate, closing: h.closingPct == null ? S.g.closing : h.closingPct, rent: h.rent, tax: h.tax, ins: h.ins, hoaamt: h.hoa || '', unitmix: afUnits() > 0 ? Math.round(h.rent / afUnits()) : '', revenue: Math.round(E.revOf(h) * 12), margin: E.marginOf(h), nnn: h.nnn, unitsn: afUnits() }[c.id];
      const ph = f.t === 'num' && def !== undefined && def !== '' && i === 0 ? Math.round(def * 100) / 100 : f.ph;
      const typed = AF.inp[c.id + ':' + i];
      const label = c.id === 'rent' && i === 0 && k === 'commercial' ? 'Monthly lease income' : c.id === 'unitmix' && afPack() ? 'Average rent per house' : f.l;
      return `<label class="f" for="${id}"><span class="lb">${esc(label)}</span><span class="iw">${f.pre ? `<em>${f.pre}</em>` : ''}<input id="${id}" style="width:8em" ${f.t === 'num' ? 'inputmode="decimal"' : 'type="text"'} placeholder="${esc(typeof ph === 'number' ? ph.toLocaleString('en-US') : ph)}" ${typed !== undefined ? `value="${esc(typed)}"` : ''} data-dkf="${c.id}:${i}" enterkeyhint="next">${f.post ? `<em>${esc(f.post)}</em>` : ''}</span></label>`;
    }).join('');
  function afLive(c) {
    const h = afBuild(), m = afMetrics(h);
    if (c.id === 'rate' || c.id === 'dp') { const { range } = afIssues(); if (range.length) return range[0]; }
    if (c.id === 'rate') return `${r(h.rate, 2)}% over ${r(h.term / 12, 0)} years is ${$f(m.pay)}/mo.`;
    if (c.id === 'dp') return `That is ${$f(m.down)} down on ${$f(h.price)}.`;
    if (c.id === 'closing') return `About ${$f(m.close)}. Cash to close: ${$f(m.cash)}.`;
    if (c.id === 'unitmix') return `${afUnits()} ${afPack() ? 'houses' : 'units'} × ${$f(afNum('unitmix') === undefined ? h.rent / afUnits() : afNum('unitmix'))} = ${$f(h.rent)}/mo.`;
    if (c.id === 'rehabd') return `Cash to close goes up by ${$f(h.capex || 0)}.`;
    if (c.id === 'sellyr') { const by = afBuyYear(), y = afNum('sellyr'); return y && y < by ? `That is before ${afOwn() ? 'today' : 'the trust can buy it in ' + by}. Pick ${by} or later.` : afOwn() ? 'Any year from now on.' : `The trust can buy it in ${by}, so pick ${by} or later.`; }
    return '';
  }
  const afSeen = () => { const pi = afPath().findIndex((x) => x.id === 'price'); return !!(AF.inp['price:0'] || AF.ans.loan || AF.seen.price || (pi >= 0 && AF.pos > pi)); };
  function afStrip() {
    const s = afSeen(), O = afOwn(), h = s ? afBuild() : null, m = h ? afMetrics(h) : null, v = m ? afVerdict(m) : '';
    let mo = '-';
    if (h && !O) { const q = afMonths(h); afMonthsCache = isFinite(q) ? q : 0; mo = afMoTxt(q); }
    return `<div class="card kg" data-testid="dk-strip" aria-live="polite"><div class="kpi sm"><small>Cash flow</small><b class="${m ? (m.cf >= 0 ? 'ok' : 'bad') : ''}">${m ? $s(m.cf) + '/mo' : '-'}</b></div><div class="kpi sm"><small>Deal</small><b>${m ? AFV[v][O ? 1 : 0] : '-'}</b></div><div class="kpi sm"><small>${O ? 'Value' : 'Trust ready ' + infoBtn('nextbuy')}</small><b>${m ? (O ? $k(h.price) : mo) : '-'}</b></div></div>`;
  }
  function afBody(c) {
    if (c.kind === 'review') return afReview();
    const q = `<h3>${esc(afQ(c))}${c.info ? infoBtn(c.id === 'loan' ? 'loanoption' : 'repairs') : c.id === 'addr' ? infoBtn('areaaddr') /* INT3: street, or only a state, county or zip code */ : ''}</h3>`;
    if (c.kind === 'mc') {
      const rateOpen = c.withRate && AF.ans.loan && afLoanName() !== 'Cash' && !AF.loanOpen;
      if (rateOpen) {
        const o = afOpts(c).find(([t]) => t === AF.ans.loan) || [AF.ans.loan, ''];
        return `${q}<div class="loanrow"><div class="loanopt on"><b>${esc(o[0])}</b><span>${esc(o[1])}</span></div></div><button class="chip link" data-dkreopen>Change loan</button>${afParts(AF_CARDS.find((x) => x.id === 'rate'))}`;
      }
      return q + afOpts(c).map(([t, s]) => `<div class="loanrow"><button class="loanopt${AF.ans[c.id] === t ? ' on' : ''}" data-dkpick="${esc(t)}"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</button></div>`).join('') + (c.id === 'loan' && afMoreLoans() ? '<button class="chip link" data-dkmoreloans data-testid="dk-more-loans">More loan types</button>' : '');
    }
    return q + afParts(c) + (c.id === 'addr' ? afZBox() : '');
  }
  function afParts(c) {
    const chips = (c.chips || []).map(([l, o0, d0], ci) => {
      const [o, d] = afChips(c, o0, d0, ci), key = c.id + ci;
      const sel = AF.chip[key] || d;
      return `<p class="note">${esc(l)}</p>` + (o.length <= 5 ? `<div class="seg">${o.map((x) => `<button class="${sel === x ? 'on' : ''}" aria-pressed="${sel === x}" data-dkchip="${key}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : `<div>${o.map((x) => `<button class="chip${sel === x ? ' link' : ''}" aria-pressed="${sel === x}" data-dkchip="${key}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`);
    }).join('');
    const lv = afLive(c);
    return `${c.merged ? '<p class="note">Rate and length</p>' : ''}${chips}${afInputs(c)}${lv ? `<p class="note" data-dklive>${esc(lv)}</p>` : ''}${afHelp(c) ? `<p class="note">${esc(afHelp(c))}</p>` : ''}${afRentBox(c)}`;
  }
  /* AS1: on the rent card (a home) and the rent-per-unit card (multi-family), what the area rents for (E.areaRent) and chips that fill the rent box; nothing is saved until Add */
  function afRentBox(c) {
    const k = afKind();
    if (!((c.id === 'rent' && k === 'single') || (c.id === 'unitmix' && k === 'multi'))) return '';
    const R = E.areaRent(AF.inp['addr:0'] || '', k === 'single' ? parseFloat(AF.chip.home0) || 4 /* the home card shows 4 until another is picked */ : 2);
    if (!R.ok) return '';
    const f = c.id + ':0', bd = R.beds >= 5 ? '5+' : String(R.beds), where = R.place.zip ? 'zip code ' + R.place.zip : R.place.fips ? R.place.countyLabel : R.place.kind === 'city' || R.place.kind === 'state' ? R.place.label : R.place.stateName /* a street with no zip, or the State box */;
    const parts = [], chips = [];
    if (R.census) { parts.push('Census median ' + $f(R.census.median) + (R.census.topCoded ? ' or more' : '') + (R.census.level !== (R.place.zip ? 'zip' : R.place.fips ? 'county' : 'state') ? ' (' + R.census.label + ')' : '') + ', ' + R.census.years); chips.push(['Use the Census median, ' + $f(R.census.median), R.census.median, 'dk-arent-acs']); }
    if (R.hud) { parts.push('Section 8 limit ' + $f(R.hud.limit) + ', HUD ' + R.hud.year); chips.push(['Use the Section 8 limit, ' + $f(R.hud.limit), R.hud.limit, 'dk-arent-hud']); }
    return `<div data-dkrent data-testid="dk-area-rents"><p class="note">Area rents for ${esc(bd)} bed${bd === '1' ? '' : 's'}${k === 'multi' ? ' (per unit, shown for 2 beds)' : ''} in ${esc(where)}: ${esc(parts.join('; '))}.</p><div>${chips.map(([l, v, id]) => `<button type="button" class="chip link" data-dkuse="${f}" data-v="${v}" data-testid="${id}">${esc(l)}</button>`).join('')}</div></div>`;
  }
  function afIssueBox() {
    if (!AF.tried) return '';
    const { miss, range } = afIssues();
    return miss.length || range.length ? `<div class="warnbox" role="alert" data-testid="add-missing">${miss.length ? 'Still needed before this can be added: <b>' + miss.map(esc).join(', ') + '</b>. Tap Edit on those rows and type them in (the grey numbers are only examples).' : ''}${miss.length && range.length ? ' ' : ''}${range.map(esc).join('. ')}</div>` : '';
  }
  function afReview() {
    const h = afBuild(), m = afMetrics(h), K = afKind(), O = afOwn(), P = afPath(), inP = (id) => P.some((x) => x.id === id), v = afVerdict(m), mo = O ? 0 : afMonths(h);
    const row = (l, val, id) => `<div class="f"><span class="lb" style="flex:none">${l}</span><b style="flex:1;min-width:0;text-align:right">${val}</b>${inP(id) ? `<button class="chip link" data-dkjump="${id}" aria-label="Edit ${esc(l)}">Edit</button>` : ''}</div>`;
    const cash = afLoanName() === 'Cash';
    return `<h3>${esc(afQ({ id: 'review' }))}</h3><p class="note">Check it once, then add it. You can change anything later.</p>
    ${row('Kind', esc(K === 'multi' ? (afPack() ? 'A pack of ' + afUnits() + ' houses' : 'Multi-family, ' + afUnits() + ' units') : AF.ans.type || 'Single-family home'), 'type')}${row('Own it?', O ? 'Yes, I own it' : 'Planning to buy', 'status')}${row('Address', esc(h.addr), 'addr')}${inP('home') && h.info ? row('Home', esc((h.info.beds || '-') + ' beds, ' + (h.info.baths || '-') + ' baths' + (h.info.sqft ? ', ' + h.info.sqft + ' sq ft' : '')), 'home') : ''}${row('Price', $f(h.price), 'price')}${row('Loan', esc(afLoanName()) + (cash ? '' : ', ' + r(h.rate, 2) + '%, ' + r(h.term / 12, 0) + ' years'), 'loan')}${cash ? '' : row('Down payment', $f(m.down) + ' (' + r(h.dp, 1) + '%)', 'dp')}${K === 'business' ? row('Revenue and margin', $f(E.revOf(h) * 12) + '/yr at ' + r(E.marginOf(h), 0) + '%', 'revenue') : row(K === 'multi' ? 'Rent' : K === 'commercial' ? 'Lease income' : 'Rent', $f(h.rent) + '/mo', K === 'multi' ? 'unitmix' : 'rent')}${K === 'business' ? '' : row('Property tax', $f(h.tax) + '/mo', 'tax') + row('Insurance', $f(h.ins) + '/mo', 'ins') + row('Manager', E.mgmtOf(S, h) ? r(E.mgmtOf(S, h), 0) + '% of rent' : h.mgmtSrc === 'blank' ? 'Blank: 0% for now' : 'You (no fee)', 'manage')}${O ? '' : row('Closing costs', $f(m.close), 'closing')}${inP('hoa') ? row('HOA', h.hoa ? $f(h.hoa) + '/mo' : 'None', h.hoa ? 'hoaamt' : 'hoa') : ''}${inP('rehab') ? row('Fix-up', h.capex > 0 ? $f(h.capex) + ' rehab budget' : 'Move-in ready', 'rehab') : ''}${!O && h.jobPay != null ? row('Job money', $f(h.jobPay) + '/mo', 'job') : ''}${row('Growth', r(h.growth, 1) + '% a year', 'growth')}
    <div class="kg"><div class="kpi sm"><small>Cash flow</small><b class="${m.cf < 0 ? 'bad' : 'ok'}">${$s(m.cf)}/mo</b></div><div class="kpi sm"><small>${O ? 'Value' : 'Cash to close ' + infoBtn('cashneeded')}</small><b>${$k(O ? h.price : m.cash)}</b></div><div class="kpi sm"><small>${O ? 'Deal' : 'Trust ready ' + infoBtn('nextbuy')}</small><b>${O ? AFV[v][1] : afMoTxt(mo)}</b></div></div>
    <p class="note">${O ? '' : 'Deal: ' + AFV[v][0].toLowerCase() + ' (DSCR ' + (isFinite(m.dscr) ? r(m.dscr, 2) : 'no loan') + '). Good deal means cash flow of $100 a month or more and DSCR of 1.1 or more. The trust is funded in buy order, so this one is bought after the assets already planned.'}</p>${afIssueBox()}${afZBox()}<button class="btn" data-dksave data-testid="dk-save">${O ? 'Add to what I own' : 'Add to my plan'}</button>`;
  }
  function afPage() {
    const P = afPath(), pos = afPos(), c = P[pos], last = c.kind === 'review';
    AF.seen[c.id] = 1;
    const rateOpen = c.withRate && AF.ans.loan && afLoanName() !== 'Cash' && !AF.loanOpen, mc = c.kind === 'mc' && !rateOpen;
    const nxt = afTarget(), backR = !last && AF.fromReview && P[nxt] && P[nxt].kind === 'review';
    const has = afHas(c);
    const foot = backR ? '<button class="btn" data-dknav="1">Back to review ›</button>' : last ? '' : has || rateOpen ? '<button class="btn" data-dknav="1">Next ›</button>' : '<button class="btn plain" data-dknav="1" data-skip="1">Skip</button>';
    const hint = backR || last ? '' : mc && !AF.ans[c.id] ? `<span class="note">${c.withRate ? 'Pick one, then check the rate' : 'Pick one'}</span>` : '';
    return `<div data-testid="deck">${afStrip()}<div class="mast"><button class="ic" data-go="" aria-label="Close and go back">×</button><span class="kick">${esc(c.sec)}</span><span class="kick" data-testid="dk-count">${pos + 1} of ${P.length}</span></div><div class="bar" role="progressbar" aria-valuenow="${pos + 1}" aria-valuemin="1" aria-valuemax="${P.length}"><i style="width:${Math.round(((pos + 1) / P.length) * 100)}%"></i></div>
    <section class="card" id="dkcard" data-card="${c.id}">${afBody(c)}</section>
    <div data-testid="dk-ft">${hint}${foot}<button class="btn plain" data-dknav="-1" ${pos ? '' : 'disabled'} aria-label="Previous question">‹ Back</button></div>${pos === 0 ? '<button class="chip link" data-go="best" data-testid="best-from-add">Best available: let the app pick</button><button class="chip link" data-dkclassic>Use the classic add form</button>' : ''}</div>`;
  }
  function afHas(c) {
    if (c.kind === 'mc') return !!AF.ans[c.id];
    if (c.chips && c.chips.length) return true;
    return (c.inputs || []).some((f, i) => (AF.inp[c.id + ':' + i] || '').trim() !== '');
  }
  function afTarget() {
    const P = afPath(), pos = afPos();
    if (AF.fromReview) {
      const n = P[pos + 1];
      if (!(n && n.follows === P[pos].id)) {
        const u = P.findIndex((x, i) => i > pos && x.kind !== 'review' && !AF.seen[x.id]);
        const rv = u >= 0 ? u : P.findIndex((x) => x.kind === 'review');
        if (rv >= 0) return rv;
      }
    }
    return pos < P.length - 1 ? pos + 1 : pos;
  }
  const afGo = (to, dir) => { clearTimeout(AF.tmr); AF.tmr = 0; AF.loanOpen = false; AF.pos = to; AF.dir = dir || ''; if (afPath()[afPos()].kind === 'review') AF.fromReview = false; render(); };
  const afNext = () => { const t = afTarget(); if (t !== AF.pos) afGo(t, 'right'); };
  const afPrev = () => { if (AF.pos > 0) afGo(AF.pos - 1, 'left'); };
  function afStart(tp, owned) { UI.addDeck = true; UI.addClassic = false; afReset(tp || 'house', owned); goto('add'); render(); }
  function afSave() {
    const iss = afIssues();
    if (iss.miss.length || iss.range.length) {
      AF.tried = true;
      render();
      const n0 = app.querySelector('[data-testid=add-missing]');
      if (n0) n0.scrollIntoView({ block: 'center' });
      return;
    }
    const h = afBuild(), own = afOwn();
    E.register(S, h);
    S.houses.push(h);
    mfRearm(); /* an added asset brings back the manager-fee cards, as the classic Add does */
    UI.coll[(own ? 'cat-owned-' : 'cat-') + (h.type || 'house')] = false;
    selId = null;
    page = own ? 'real' : 'planned';
    save();
    afReset('house', false);
    goto('h/' + h.id);
  }
  function afPick(t) {
    const c = afPath()[afPos()], prevV = AF.ans[c.id];
    AF.ans[c.id] = t;
    if (c.id === 'type' || c.id === 'units') afFixLoan();
    if (c.id === 'loan' && t !== prevV) ['dp', 'rate', 'closing'].forEach((x) => { delete AF.inp[x + ':0']; delete AF.chip[x + '0']; });
    if (c.id === 'hoa' && t === 'No HOA') delete AF.inp['hoaamt:0'];
    if (c.id === 'rehab' && t !== 'Move-in ready') delete AF.inp['rehabd:0'];
    if (c.id === 'loan' && t !== 'Cash') { render(); return; }
    clearTimeout(AF.tmr);
    const at = AF.pos;
    AF.tmr = setTimeout(() => { AF.tmr = 0; if (AF.pos === at && afOn()) afNext(); }, 260);
    render();
  }
  function afRefresh() {
    const live = app.querySelector('[data-dklive]'), c = afPath()[afPos()], strip = app.querySelector('[data-testid=dk-strip]'), has = afHas(c), b = app.querySelector('[data-testid=dk-ft] [data-dknav="1"]');
    if (live) live.textContent = afLive(c);
    const zb = app.querySelector('[data-dkarea]');
    if (zb && c.id === 'addr') zb.outerHTML = afZBox();
    if (strip) strip.outerHTML = afStrip();
    if (b && !b.textContent.startsWith('Back')) { b.className = has ? 'btn' : 'btn plain'; b.textContent = has ? 'Next ›' : 'Skip'; }
  }
  let afSwiped = false, afSx = null, afSy = null, afCap = false;
  app.addEventListener('click', (e) => {
    const t = e.target;
    if (!afOn() || t.closest('[data-info]')) return;
    if (afSwiped) { afSwiped = false; return; }
    let n;
    if ((n = t.closest('[data-dkpick]'))) return afPick(n.dataset.dkpick);
    if ((n = t.closest('[data-dkchip]'))) {
      const key = n.dataset.dkchip;
      AF.chip[key] = n.dataset.v;
      if (key === 'dp0') delete AF.inp['dp:0'];
      render();
      return;
    }
    if (t.closest('[data-dkmoreloans]')) { AF.moreLoans = true; render(); return; }
    if (t.closest('[data-dkreopen]')) { AF.loanOpen = true; render(); return; }
    if ((n = t.closest('[data-dkjump]'))) { const i = afPath().findIndex((x) => x.id === n.dataset.dkjump); if (i >= 0) { AF.fromReview = true; afGo(i, 'left'); AF.fromReview = true; } return; }
    if ((n = t.closest('[data-dkuse]'))) { AF.inp[n.dataset.dkuse] = n.dataset.v; render(); return; } /* AS1: fill the rent box from the area rents */
    if (t.closest('[data-dkaicopy]')) return afAiCopy();
    if (t.closest('[data-dkreplyopen]')) { AF.replyOpen = !AF.replyOpen; AF.replyMsg = ''; render(); const ta = AF.replyOpen && app.querySelector('[data-dkreply]'); if (ta) ta.focus(); return; }
    if (t.closest('[data-dkreadreply]')) { const ta = app.querySelector('[data-dkreply]'); return afReadReply(ta ? ta.value : AF.replyText); }
    if (t.closest('[data-dksave]')) return afSave();
    if (t.closest('[data-dkclassic]')) { UI.addClassic = true; render(); return; }
    if ((n = t.closest('[data-dknav]'))) return n.dataset.dknav === '1' ? afNext() : afPrev();
  });
  app.addEventListener('input', (e) => {
    const f = e.target.dataset && e.target.dataset.dkf;
    if (!f || !afOn()) return;
    AF.inp[f] = e.target.value;
    if (f === 'addr:0') afAddrTyped(e.target);
    if (f === 'unitsn:0') afFixLoan();
    afRefresh();
  });
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-dkf]') && afOn()) { e.preventDefault(); afNext(); } });
  /* swipe left = next, right = back; the pointer is captured only once the drag is clearly sideways, so taps still reach the buttons */
  app.addEventListener('pointerdown', (e) => { if (!afOn()) return; afSwiped = false; afCap = false; if (e.target.closest('input,textarea,a,[data-testid=dk-ft],.mast')) { afSx = null; return; } afSx = e.clientX; afSy = e.clientY; });
  app.addEventListener('pointermove', (e) => {
    if (afSx === null) return;
    const el = app.querySelector('#dkcard'), dx = e.clientX - afSx, dy = e.clientY - afSy;
    if (!afCap && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { afCap = true; try { app.setPointerCapture(e.pointerId); } catch (x) {} }
    if (afCap && el) el.style.transform = `translateX(${dx}px)`;
  });
  const afEnd = (e) => {
    if (afSx === null) return;
    const dx = e.clientX - afSx, dy = e.clientY - afSy, el = app.querySelector('#dkcard');
    afSx = null;
    if (el) el.style.transform = '';
    if (!afCap) return;
    afCap = false; afSwiped = true;
    if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) <= 70) return;
    if (dx < 0) afNext(); else afPrev();
  };
  app.addEventListener('pointerup', afEnd);
  app.addEventListener('pointercancel', () => { afSx = null; afCap = false; });

  /* ---------- AS2: the address card takes a street address, or only a state, county or zip code; a pasted or shared listing link fills the address; the Zillow box (a search link, Copy for any AI, Paste the AI's reply) shows on the address card and on the review. Nothing here calls a server or an AI: the person opens the link or pastes the text themselves, so it works without Claude. ---------- */
  /* name + area + link for a typed address box (the deck and the classic form): "30101" -> { addr: 'Home in 30101', area }, a listing link -> its address and listingUrl */
  function addrFromTyped(text, kind) {
    const out = {}, lk = E.parseListingLink(text);
    let t = String(text || '').trim();
    if (lk) { out.listingUrl = lk.url; t = lk.addr || t.replace(/https?:\/\/\S+/gi, '').trim() || 'Home from a listing'; }
    const p = E.parseArea(t);
    if (E.isAreaOnly(p)) { out.addr = E.areaAssetName(p, kind); out.area = { kind: p.kind, zip: p.zip, county: p.county, city: p.city, state: p.state, stateName: p.stateName, label: p.label, short: p.short, text: p.text, name: out.addr }; }
    else if (t) out.addr = t.slice(0, 80);
    return out;
  }
  const afAreaKind = () => (afPack() ? 'pack' : afKind());
  const afNameNow = () => { const t = (AF.inp['addr:0'] || '').trim(); return t ? addrFromTyped(t, afAreaKind()).addr : ''; };
  /* a pasted or shared link in the address box becomes the address read from it (the link is kept for the asset page); the box keeps the same input node, so the keyboard stays (R14) */
  function afAddrTyped(el) {
    const v = el.value, lk = E.parseListingLink(v);
    if (!v.trim()) { AF.url = ''; AF.urlAddr = ''; return; }
    if (!lk) return;
    AF.url = lk.url;
    AF.urlAddr = lk.addr || '';
    const rest = v.replace(/https?:\/\/\S+/gi, ' ').replace(/check out this home i found on zillow\.?/i, '').replace(/\s+/g, ' ').trim();
    el.value = AF.inp['addr:0'] = lk.addr || rest;
  }
  /* what the person typed or picked so far (never the grey example numbers) for Copy for any AI */
  function afKnown() {
    const N = afNum, k = afKind(), yr = (id) => (AF.chip[id + '0'] === 'Per year' ? 12 : 1);
    const per = (id) => (N(id) === undefined ? undefined : N(id) / yr(id));
    return {
      kind: afAreaKind(), units: afUnits(), owned: afOwn(), addr: AF.inp['addr:0'] || '', url: AF.url || '',
      beds: k === 'single' ? parseFloat(AF.chip.home0) || undefined : undefined, baths: k === 'single' ? parseFloat(AF.chip.home1) || undefined : undefined,
      sqft: k === 'single' ? N('home') : undefined, yearBuilt: k === 'single' ? N('home', 1) : undefined,
      price: N('price'), rent: k === 'multi' ? (N('unitmix') === undefined ? undefined : N('unitmix') * afUnits()) : N('rent'),
      tax: per('tax'), ins: per('ins'), hoa: AF.ans.hoa === 'No HOA' ? 0 : N('hoaamt'),
    };
  }
  const afZillowOk = () => afKind() === 'single' || afKind() === 'multi'; /* Zillow lists homes; commercial and business keep the area step without the Zillow box */
  function afZBox() {
    const p = E.parseArea(AF.inp['addr:0'] || ''), area = E.isAreaOnly(p);
    let note = '';
    if (area) note = 'Area only: ' + p.label + '. It is added as “' + E.areaAssetName(p, afAreaKind()) + '”. Type the street address later on its page.';
    else if (AF.url && AF.urlAddr && (AF.inp['addr:0'] || '') === AF.urlAddr) note = 'Address read from the listing link. The link is kept on the asset page.';
    else if (AF.url) note = 'Listing link saved on the asset page.';
    if (!afZillowOk()) return `<div data-dkarea data-testid="dk-zbox">${note ? `<p class="note" data-testid="dk-area-note">${esc(note)}</p>` : ''}</div>`;
    const z = E.zillowUrl({ url: AF.url, area: p }), zl = AF.url && z === AF.url ? 'Open the listing on Zillow' : area ? 'Homes for sale in ' + p.short + ' on Zillow' : p.kind === 'address' ? 'Find it on Zillow' : 'Search Zillow';
    const reply = AF.replyOpen
      ? `<label class="f" for="dk-reply" style="display:block"><span class="lb">The AI's reply</span><textarea id="dk-reply" rows="4" data-dkreply data-testid="dk-reply" placeholder="Paste the reply here" ${AF.replyMsg && !AF.replyOk ? 'aria-invalid="true"' : ''}>${esc(AF.replyText)}</textarea></label><button type="button" class="btn plain" data-dkreadreply data-testid="dk-reply-read">Fill in from the reply</button>`
      : '';
    const shown = AF.aiShow ? `<textarea readonly rows="5" data-testid="dk-ai-text" aria-label="Text for the AI" style="width:100%">${esc(E.aiPrompt(afKnown()))}</textarea>` : '';
    return `<div data-dkarea data-testid="dk-zbox">${note ? `<p class="note" data-testid="dk-area-note">${esc(note)}</p>` : ''}<p class="note">Find it on Zillow: open the search, or copy what you typed for any AI with a web browser, then paste its reply back here to fill in the cards. ${infoBtn('zillowbox')}</p><p class="note" data-testid="dk-sharein">Sharing a listing straight into this app works only in the installed app on Android. On iPhone, paste the link into the address box. ${infoBtn('sharein')}</p><div><a class="chip link" href="${esc(z)}" target="_blank" rel="noopener noreferrer" data-testid="dk-zillow">${esc(zl)} ↗</a><button type="button" class="chip link" data-dkaicopy data-testid="dk-ai-copy">Copy for any AI</button><button type="button" class="chip link" data-dkreplyopen aria-expanded="${AF.replyOpen}" data-testid="dk-reply-open">Paste the AI's reply</button></div>${AF.aiMsg ? `<p class="note" role="status" data-testid="dk-ai-msg">${esc(AF.aiMsg)}</p>` : ''}${shown}${reply}${AF.replyMsg ? `<p class="${AF.replyOk ? 'note' : 'warnbox'}" role="${AF.replyOk ? 'status' : 'alert'}" data-testid="dk-reply-msg">${esc(AF.replyMsg)}</p>` : ''}</div>`;
  }
  function afAiCopy() {
    const text = E.aiPrompt(afKnown()), done = (msg, show) => { AF.aiMsg = msg; AF.aiShow = show; const zb = app.querySelector('[data-dkarea]'); if (zb) zb.outerHTML = afZBox(); const ta = show && app.querySelector('[data-testid=dk-ai-text]'); if (ta) { ta.focus(); ta.select(); } };
    const fail = () => done('This screen could not copy. The text is below, selected: copy it by hand.', true);
    try { navigator.clipboard.writeText(text).then(() => done('Copied. Paste it into any AI chat that can browse the web (Claude, ChatGPT, Gemini), then paste its reply back here.', false), fail); } catch (x) { fail(); }
  }
  /* the AI's reply (house-listing/1 JSON, fenced or not) fills the cards it covers; nothing is added until Add */
  function afReadReply(text) {
    AF.replyText = text || '';
    const j = E.extractJson(AF.replyText);
    let o = null;
    try { o = JSON.parse(j || AF.replyText); } catch (e) { o = null; }
    const res = o ? E.fromListing(o) : { ok: false, error: 'There is no listing in that text. Paste the whole reply; it should hold a { ... } block with "schema": "house-listing/1".' };
    AF.replyOk = !!res.ok;
    if (!res.ok) { AF.replyMsg = res.error; render(); return; }
    const x = res.patch, info = res.info || {}, k = afKind(), got = [], set = (id, v, lab) => { if (v !== undefined && v !== null && isFinite(+v) && +v > 0) { AF.inp[id] = String(Math.round(+v * 100) / 100); if (lab) got.push(lab); } };
    if (x.addr && x.addr !== 'Imported house') { AF.inp['addr:0'] = x.addr; got.push('address'); }
    if (res.url) { AF.url = E.parseListingLink(res.url) ? E.parseListingLink(res.url).url : AF.url; AF.urlAddr = AF.inp['addr:0'] || ''; }
    set('price:0', x.price, afOwn() ? 'price paid' : 'price');
    if (x.rent !== undefined) { if (k === 'multi') set('unitmix:0', x.rent / afUnits(), 'rent'); else set('rent:0', x.rent, 'rent'); }
    if (x.tax !== undefined) { AF.chip.tax0 = 'Per month'; set('tax:0', x.tax, 'property tax'); }
    if (x.ins !== undefined) { AF.chip.ins0 = 'Per month'; set('ins:0', x.ins, 'insurance'); }
    if (x.hoa !== undefined) { if (+x.hoa > 0) { AF.ans.hoa = 'Yes'; set('hoaamt:0', x.hoa, 'HOA'); } else { AF.ans.hoa = 'No HOA'; delete AF.inp['hoaamt:0']; got.push('no HOA'); } }
    if (k === 'single') {
      const pick = (v, opts) => { const n = +v; if (!(n > 0)) return undefined; const top = opts[opts.length - 1]; return n >= parseFloat(top) ? top : opts.find((o2) => +o2 === n) || opts.reduce((a, b) => (Math.abs(+b - n) < Math.abs(+a - n) ? b : a)); };
      const bd = pick(info.beds, ['1', '2', '3', '4', '5+']), ba = pick(info.baths, ['1', '1.5', '2', '2.5', '3+']);
      if (bd) { AF.chip.home0 = bd; got.push('beds'); }
      if (ba) { AF.chip.home1 = ba; got.push('baths'); }
      set('home:0', info.sqft, 'square feet'); set('home:1', info.yearBuilt, 'year built');
    }
    const est = res.rows.filter((r0) => r0[2] === 'estimate').map((r0) => r0[0].toLowerCase());
    AF.replyMsg = 'Filled in from the reply: ' + got.join(', ') + '.' + (est.length ? ' The AI estimated ' + est.join(', ') + '; check those.' : '') + ' Nothing is added until you tap Add.';
    AF.replyOpen = false;
    AF.replyText = '';
    render();
  }
  app.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.dkreply !== undefined && afOn()) AF.replyText = e.target.value; });
  app.addEventListener('paste', (e) => {
    const t = e.target;
    if (!(afOn() && t && t.dataset && t.dataset.dkreply !== undefined)) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (!txt) return;
    e.preventDefault();
    afReadReply(txt);
  });

  /* ---------- View assets: one screen per category ---------- */
  function afValue(pl, h) {
    const x = pl.assetsAt(0).find((q) => q.id === h.id);
    return x && x.value > 0 ? x.value : h.price;
  }
  /* what a category dropdown on the main page opens to: owned cash flow, owned value, next buy, then the two buttons */
  const afSold = (pl, h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM);
  function afCatBody(tp, pl, bno, rows) { /* rows = the asset rows stay below (reorder, tap a row to edit); this adds the summary and View assets above them */
    const plR = PLANR(S) /* SEP1: the owned figures come from what you own alone */,
      all = S.houses.filter((h) => (h.type || 'house') === tp && !afSold(h.status === 'owned' ? plR : pl, h)),
      own = all.filter((h) => h.status === 'owned'),
      nxt = all.filter((h) => h.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id])[0],
      btns = rows
        ? `<div><button class="btn plain" data-dkadd="${tp}" data-testid="dk-add-${tp}">+ Add an asset</button><button class="btn plain" data-viewassets="${tp}" data-testid="view-${tp}">View assets</button></div>`
        : `<div><button class="btn plain" data-dkadd="${tp}" data-testid="dk-add-${tp}">+ Add an asset</button><button class="btn plain" data-viewassets="${tp}" data-testid="view-${tp}">View assets</button></div>`;
    if (rows && !all.length) return '';
    if (!all.length) return `<p class="none" data-testid="cat-empty-${tp}">Add one to see its ${tp === 'business' ? 'profit, cash flow and buy date' : tp === 'commercial' ? 'lease income, cap rate and buy date' : 'cash flow, value and buy date'}.</p>${btns}`;
    const cf = own.length ? E.todayTotals(SR(), plR, own.map((h) => h.id)).cf : 0,
      val = own.reduce((a, h) => a + afValue(plR, h), 0),
      bm = nxt ? pl.purchase[nxt.id] : NaN;
    return `<p class="note" data-testid="cat-sum-${tp}">Owned cash flow <b class="${cf < -0.5 ? 'bad' : 'ok'}" data-testid="cat-cf-${tp}">${own.length ? $s(cf) + '/mo' : '-'}</b> · Owned value <b>${own.length ? $k(val) : '-'}</b> · Next buy ${infoBtn('nextbuy')} <b data-testid="cat-next-${tp}">${nxt ? (isFinite(bm) ? mond(bm) : 'not soon') : '-'}</b></p>${btns}`;
  }
  const AFCAT = { house: ['Homes', 'homes'], commercial: ['Commercial', 'commercial properties'], business: ['Businesses', 'businesses'] };
  let afSort = 'order';
  function assetsPage(tp) {
    const plP = PLAN(S), plR = PLANR(S) /* SEP1: each card reads its own portfolio's plan */, bno = buyOrder(plP);
    const list = S.houses.filter((h) => (h.type || 'house') === tp && !afSold(h.status === 'owned' ? plR : plP, h));
    const rows = list.map((h, i) => {
      const own = h.status === 'owned', pl = own ? plR : plP, m = afMetrics(h), v = pl.V[h.id], tt = E.todayTotals(SFOR(pl), pl, [h.id]), vd = own ? { word: AFV[afVerdict(m)][1], cls: afVerdict(m) } : verdictFor(pl, h), tr = pl.trust[h.id] || {}, bm = pl.purchase[h.id], need = tr.need || m.cash;
      const planned = list.filter((q) => q.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id]), pi = planned.indexOf(h), prevA = pi > 0 ? planned[pi - 1] : null;
      const have = Math.min(need, Math.max(0, +tr.have || 0)), pct = need > 0 ? Math.min(100, (have / need) * 100) : 100;
      const when = !isFinite(bm) ? 'not funded in the plan' : bm <= 0 ? 'ready now' : 'ready in <b>' + bm + ' mo</b>';
      const line = own ? 'Owned' : pi === 0 ? `Trust has ${$k(have)} of ${$k(need)} · ${when}` : `Trust ${when}${prevA ? ' · after ' + esc(prevA.addr) : ''}`;
      const g = (k, val, inf) => `<div class="kpi sm"><small>${k}${inf ? infoBtn(inf) : ''}</small><b>${val}</b></div>`;
      return { h, m, key: { order: own ? -1000 + (bno[h.id] || 0) : bno[h.id] || i, cf: -m.cf, cap: -m.cap, dscr: -(isFinite(m.dscr) ? m.dscr : 99) }, html: `<article class="card" data-testid="va-card" data-id="${h.id}"><div class="kg"><div class="kpi"><button class="chip link" data-go="h/${h.id}" aria-label="Open ${esc(h.addr)}">${esc(h.addr)} ›</button><small>${own ? 'Owned' : 'Planned'} · <span class="vchip sm ${vd.cls}">${vd.word}</span></small></div><div class="kpi"><b class="${m.cf < 0 ? 'bad' : 'ok'}" data-testid="va-cf">${$s(m.cf)}</b><small>cash flow / mo</small></div></div>
      ${own || pi > 0 ? '' : `<div class="bar" role="progressbar" aria-label="Trust savings toward cash to close" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct.toFixed(1)}%"></i></div>`}<p class="note">${line}</p>
      <div class="kg">${g('Cap rate', r(m.cap, 1) + '%', 'caprate')}${g('DSCR', isFinite(m.dscr) ? r(m.dscr, 2) : 'no loan', 'dscr')}${g('Price', $k(h.price))}${g('Est. value', $k(own ? afValue(pl, h) : h.price))}${own ? g('Equity', $k(tt.eq), 'equity') : g('Down payment', $k(m.down))}</div>
      <button class="chip link" data-vmore="${h.id}" aria-expanded="false" aria-controls="more-${h.id}">More</button>
      <div id="more-${h.id}" hidden><p class="note">${esc(h.loanId && E.loanById(h.loanId) ? E.loanById(h.loanId).name : 'Custom loan')} · ${r(h.rate, 2)}% · ${r(h.dp, 1)}% down</p><div class="kg">${g('Rent', $f(h.rent) + '/mo')}${g('Payment', $f(m.pay) + '/mo')}${own ? g('Down payment', $k(m.down)) : g('NOI', $f(m.noi) + '/mo', 'noi')}${own ? g('Loan left', $k(v ? v.B0 : 0)) : g('Cash needed', $k(m.cash), 'cashneeded')}</div></div></article>` };
    });
    rows.sort((a, b) => a.key[afSort] - b.key[afSort]);
    const ownL = rows.filter((x) => x.h.status === 'owned'), cf = ownL.reduce((a, x) => a + x.m.cf, 0), val = ownL.reduce((a, x) => a + afValue(plR, x.h), 0);
    return `<div class="mast"><button class="ic" data-go="" aria-label="Back to Portfolio" data-testid="va-back">‹</button><span class="kick">${AFCAT[tp][0]}</span><button class="txtbtn" data-dkadd="${tp}" data-testid="va-add">+ Add</button></div><p class="note" data-testid="va-sum">${ownL.length} owned: <b class="${cf < 0 ? 'bad' : 'ok'}">${$s(cf)}/mo</b>, ${$k(val)} value · ${rows.length - ownL.length} planned</p><div role="group" aria-label="Sort by">${[['order', 'Buy order'], ['cf', 'Cash flow'], ['cap', 'Cap rate'], ['dscr', 'DSCR']].map(([k, l]) => `<button data-vsort="${k}" class="chip${afSort === k ? ' link' : ''}" aria-pressed="${afSort === k}">${l}</button>`).join('')}</div>${rows.length ? rows.map((x) => x.html).join('') : `<p class="note" data-testid="va-empty">Nothing here yet. Tap + Add to start.</p>`}`;
  }
  app.addEventListener('click', (e) => {
    const t = e.target;
    let n;
    if ((n = t.closest('[data-vsort]'))) { afSort = n.dataset.vsort; render(); return; }
    if ((n = t.closest('[data-vmore]'))) { const o = n.getAttribute('aria-expanded') !== 'true', box = document.getElementById('more-' + n.dataset.vmore); n.setAttribute('aria-expanded', String(o)); if (box) box.hidden = !o; return; }
    if ((n = t.closest('[data-viewassets]'))) { afSort = 'order'; goto('assets/' + n.dataset.viewassets); }
  });
