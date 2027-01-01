  /* Can the plan buy this planned asset? One test list (E.feasible): funding from the pool on the one clock (months from today), the lender tests, reserves, income fit, deal quality, stress tests and concentration.
     The result is worked out again from the live state every time (memoised only per plan object, so an edit, an added / removed / reordered asset always shows). */
  const FEM = new WeakMap();
  /* the lender result in the dollars of the plan it is given (feasFor works on the raw plan, in future dollars: its amounts are never shown as today's). Kept with the plan, so a redraw does not work it out again. */
  const FINM = new WeakMap();
  const finFor = (s, pl) => {
    let f = FINM.get(pl);
    if (!f) FINM.set(pl, (f = E.finance(s, pl)));
    return f;
  };
  function feasFor(pl) {
    const raw = pl.raw || pl;
    let m = FEM.get(raw);
    if (!m) {
      const sx = SFOR(pl) /* SEP1: the portfolio this plan was made from */,
        fin = S.p ? E.finance(sx, raw) : null;
      m = { fin, fe: fin && fin.feas ? fin.feas : E.feasible(sx, raw, null) };
      FEM.set(raw, m);
    }
    return m;
  }
  /* E-DATE1-10: 'Bought on your date, but you are $X short (what is missing)' for an asset whose buy date the user set while the money or a lender rule is not there (asset page, Timeline, Can I buy this?, Finances) */
  function dateWarnBox(A, tid, pre) {
    return A && A.dateWarn ? `<div class="warnbox" data-testid="${tid}">⚠ ${pre ? esc(pre) + ': ' : ''}${esc(A.dateWarn.text)}</div>` : '';
  }
  /* A3: the one-line explanation of the DSCR every screen shows */
  function dscrBasisLine() {
    return E.dscrBasisOf(S) === 'noi'
      ? 'DSCR = income after costs / loan payment (principal, interest, mortgage insurance), for every asset. Change the basis in Settings.'
      : 'DSCR = rent / full payment (loan, mortgage insurance, tax, insurance, HOA) for homes, which is how DSCR lenders count; commercial and business use income after costs / loan payment. Change the basis in Settings.';
  }
  function verdictFor(pl, h) {
    const tr = pl.trust[h.id],
      A = feasFor(pl).fe.assets[h.id];
    if (A) {
      const cls = A.verdict === 'no' ? 'bad' : A.verdict === 'tight' ? 'warn' : 'ok';
      return {
        cls,
        word: cls === 'bad' ? (A.kind === 'nolender' ? 'Lender rule not met' : A.kind === 'nocashflow' && A.monthly && A.monthly.covered ? 'Plan rule not met' : 'Not possible') : cls === 'warn' ? 'Possible, tight' : 'Possible', /* A5: a lender rule is not the same as the plan not affording it */
        why: A.short ? A.short.replace(/^(Not possible|Lender rule|Plan rule|Tight|Late) - /, '') : '',
        verdict: A.verdict,
        kind: A.kind,
      };
    }
    const a = E.afford(S, h, pl);
    if (!tr.ok) return { cls: 'bad', word: 'Not possible', why: '' };
    if (a.cls === 'bad')
      return {
        cls: 'bad',
        word: 'Not possible',
        why:
          a.dti >= 999
            ? 'no qualifying income is set'
            : 'lenders would decline: debt-to-income ' + r(a.dti) + '% vs ' + S.g.dti + '% limit',
      };
    if (a.cls === 'warn')
      return {
        cls: 'warn',
        word: 'Possible, tight',
        why: 'debt-to-income ' + r(a.dti) + '% is near the ' + S.g.dti + '% limit',
      };
    return { cls: 'ok', word: 'Possible', why: '' };
  }
  /* INT5 (E-INT5-1): a planned cash-out refinance the plan skips because it asks for more than the business limit (E.coOverCap, the plan's own test). Shown on the dashboard
     (above Health), the Timeline and the Refinances page, so a money change is never silent: the asset, the % asked, the limit used, and where to change either one. Display only. */
  const coCapNote = (onRefi, on) => {
    const L = E.coOverCap(on || (onRefi ? S : SP()));
    if (!L.length) return '';
    const one = (x) => `<div data-testid="co-cap-item" data-id="${esc(x.id)}">${esc(x.name)} asks for a new loan of ${r(x.ltv, 1)}% of its value, more than your business limit of ${r(x.cap, 1)}%.</div>`;
    return `<div class="warnbox" role="status" data-testid="co-cap-note"><b>${L.length === 1 ? 'Your plan skips 1 planned cash-out refinance.' : 'Your plan skips ' + L.length + ' planned cash-out refinances.'}</b>${L.map(one).join('')}<p class="note">The plan keeps ${L.length === 1 ? 'that loan' : 'those loans'} as ${L.length === 1 ? 'it is' : 'they are'} and no cash comes out. To use it, lower the new loan on the Refinances page or raise Max loan vs value (business) in Settings.</p><button type="button" class="chip link" data-go="settings">Open Settings</button>${onRefi ? '' : '<button type="button" class="chip link" data-go="refi">Open Refinances</button>'}</div>`;
  };
  /* TL1b: plain words for why a planned asset has no buy month (display only; every number is the engine's: RepTimeline.whyNot reads pl.trust[id].need / .best and the plan years). Used by the Timeline section, the Planned notice and the row label. */
  const whyWords = (w) => {
    if (!w) return 'The plan cannot fund it.';
    if (w.month !== null && w.month !== undefined)
      return 'the cash is there from ' + dtm(w.month) + ', but the plan cannot place the buy (check Not before)';
    if (w.kind === 'first')
      return 'needs ' + $f(w.need) + ' of your own cash; ' + (S.p && S.p.emergencyMonths > 0 ? 'your savings above the cushion you set' : 'your savings') + ' plus the pay you save from your job reach at most ' + $f(w.have) + ', short ' + $f(w.short) + ', and never get there within ' + w.years + ' years';
    return 'needs ' + $f(w.need) + ' of cash; what your portfolio can pay (cash flow plus borrowing room) reaches at most ' + $f(w.have) + ', short ' + $f(w.short) + ', and never gets there within ' + w.years + ' years';
  };
  const unfundedList = (pl) => S.houses.filter((h) => h.status !== 'owned' && !isFinite(pl.purchase[h.id])).map((h) => ({ h, why: RepTimeline.whyNot(SFOR(pl), pl, h.id) }));
  /* the shortfall panel (planned assets that are not 'yes') and the 'Can I buy this?' scorecard (every planned asset): both read E.feasible / E.shortfall for the live plan */
  /* stored values that break the allowed ranges (an old or imported portfolio): shown, never silently clamped or turned into $0 */
  const issuesBox = () => {
    const l = E.assumptionIssues(S);
    return l.length
      ? `<div class="warnbox" role="status" data-testid="assumption-issues">${l.map((x) => esc(x.msg)).join('<br>')}</div>`
      : '';
  };
  const LVC = { ok: 'ok', caution: 'warn', fail: 'bad' };
  /* BC2: these checks still run in E.feasible (they drive the verdict, the tag and the why line) but are not listed as rows in Details */
  const HIDE_CHK = { ltv: 1, loanmax: 1, dti: 1, carry: 1, cap: 1, balloon: 1, 'stress-vac': 1, 'stress-rate': 1, concentration: 1 };
  function buyPanel(pl, h) {
    const m = feasFor(pl),
      A = m.fe.assets[h.id];
    if (!A) return '';
    const raw = pl.raw || pl,
      sf = A.verdict !== 'yes' ? E.shortfall(SFOR(pl), raw, m.fin, h.id, { sim: true }) : null,
      vd = verdictFor(pl, h);
    const sgnv = (n) => (n < -0.5 ? '−' : '') + $f(Math.abs(n));
    const ln = (k, cls, tid) => {
      const l = sf.lines[k],
        v = l.value;
      /* SFT1 (user, 12-14: "the text on this screen is unappealing"): label and figure share the top line and the figure never wraps; the suffix (months of cushion) and the how-line sit under it at the card's full width */
      return `<div class="f sfl" data-testid="${tid || 'sf-' + k}"><span class="lb">${esc(l.label)}</span><b class="${cls}" data-v="${Math.round(v)}">${sgnv(v)}</b>${l.suf ? '<small class="sfsuf">' + esc(l.suf) + '</small>' : ''}<small class="dh">${esc(l.how)}</small></div>`;
    };
    let panel = '';
    if (sf) {
      const c = sf.cash,
        mo = sf.monthly,
        top = A.top;
      panel = `<section class="card sfp" data-vd="${vd.cls}" data-testid="shortfall-panel" data-verdict="${A.verdict}" data-kind="${A.kind}"><div class="f head"><span class="lb"><b>What it takes to buy this</b>${infoBtn('buyscore')}</span><span class="vchip ${vd.cls}" data-testid="sf-verdict">${vd.word}</span></div>
        <p class="note sfwhy" data-testid="sf-why">${esc(top ? top.text || top.short || top.how : '')}</p>
        <div class="sfh">Cash to close${c.month > 0 || !isFinite(c.month) ? ' · ' + mondH(c.month) : ''}${c.closest ? ' (closest the plan gets)' : ''}</div>
        ${ln('cashNeeded', '')}${ln('savings', '')}${ln('trustCash', '')}${c.short > 0.5 ? ln('downShort', 'bad', 'sf-downShort') : ''}${sf.lines.afterClose ? ln('afterClose', sf.lines.afterClose.value < 0 ? 'bad' : '', 'sf-afterClose') : ''}
        <div class="sfh">Every month</div>
        ${ln('payment', '')}${ln('available', cfc(sf.lines.available.value))}${ln('monthShort', mo.covered ? 'ok' : 'bad')}
        <div class="sfh">What needs to change</div>${sf.changes.length ? `<ol class="sfch" data-testid="sf-changes">${sf.changes.map((x) => `<li data-testid="sf-change-${x.id}">${esc(x.text)}</li>`).join('')}</ol>` : '<p class="note" data-testid="sf-changes">Nothing in the numbers is short. The note above says what is tight.</p>'}
        <p class="note">Worked out from your live plan each time.</p></section>`;
    }
    const cs = A.criteria.filter((x) => !HIDE_CHK[x.id]),
      worst = cs.reduce((a2, x) => Math.max(a2, x.status === 'fail' ? 2 : x.status === 'caution' ? 1 : 0), 0),
      open = !(UI.coll.score === undefined ? (CDEF.score = true) : UI.coll.score),
      nBad = cs.filter((x) => x.status !== 'ok').length;
    const card = `<section class="card checks ${worst === 0 ? 'safe' : worst === 2 ? 'over' : 'caution'}" data-testid="scorecard" data-verdict="${A.verdict}"><div class="chkh"><h2 class="chkt">Can I buy this?${infoBtn('buyscore')}</h2><button type="button" class="chip link chkbtn" data-coll="score" aria-expanded="${open}" data-testid="scorecard-details">Details ${open ? '▾' : '▸'}</button></div>${dateWarnBox(A, 'sc-date-warn')}${A.verdict === 'yes' ? '<p class="chkok" data-testid="scorecard-ok">✓ Possible · every test passes</p>' : `<p class="chkflag ${A.verdict === 'no' ? 'bad' : 'warn'}" data-testid="scorecard-flag">${A.verdict === 'no' ? 'Not affordable' : 'Tight'}: ${esc(vd.why || (A.top ? A.top.text : ''))}${nBad > 1 ? ' (' + nBad + ' to look at)' : ''}</p>`}${open ? `<div class="chklist" data-testid="scorecard-list">${cs.map((x) => `<div class="chk lv-${LVC[x.status]}" data-testid="sc-${x.id}" data-lvl="${LVC[x.status]}" data-status="${x.status}"><div class="ct"><b>${esc(x.label)}</b><span class="cv lv-${LVC[x.status]}">${x.id === 'cashflow' ? '<span class="' + (/^[−-]/.test(String(x.measured)) ? 'bad' : x.status === 'ok' ? 'ok' : '') + '">' + esc(x.measured) + '</span>' : esc(x.measured)}</span></div><small>${esc(x.how)}${x.limit ? ' · limit: ' + esc(x.limit) : ''}</small></div>`).join('')}</div>` : ''}</section>`;
    return panel + card;
  }
  /* the one-line math under a planned row: what it needs, what the pool has, and the month (full numbers are in the row's panel and on the asset page) */
  function shortFor(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    if (!tr.ok)
      return `needs ${$f(need)} · the pool never gets there${tr.best ? ' (closest ' + $f(tr.best.avail) + ')' : ''}`;
    if (!tr.pooled)
      return S.p
        ? `needs ${$f(need)} · ${tr.rsv > 0.5 ? 'your savings above the cushion you set' : 'your savings'} + job money reach ${$f(tr.have)} by ${mondH(tr.month)}`
        : `needs ${$f(need)} · paid from your own cash`;
    return `needs ${$f(need)} · pool of ${tr.n} asset${tr.n === 1 ? '' : 's'} has ${$f(tr.have)} (room ${$f(tr.room)} + cash ${$f(tr.heldCash)}) · by ${mondH(tr.ready)}${tr.held ? ', held to ' + mondH(tr.buyIn) : ''}${tr.gated ? ', ' + tr.gap + '-mo gap' : ''}${tr.gapWaived ? ', gap waived (cash covers ' + tr.gapWaived.months.toFixed(1) + ' mo of costs)' : ''}`;
  }
  /* BUY1: how many months of your outflow (living costs, other debts, vehicles) this purchase must leave in cash after closing; empty = the Finances cushion. The plan buys on the earliest month that leaves it, assuming your job continues and this asset earns nothing. */
  function cushionRow(h) {
    if (!S.p || h.status === 'owned') return '';
    const own = h.cushion !== null && h.cushion !== undefined;
    return (
      field('Cash cushion after buying (months)', 'h.' + h.id + '.cushion', own ? String(h.cushion) : '', { ph: String(S.p.emergencyMonths || 0), info: 'cashcushion' }) +
      `<p class="note" data-testid="cushion-note">${own ? 'You set this for this asset.' : 'Blank uses your Finances cushion (' + (S.p.emergencyMonths || 0) + ' months).'}</p>`
    );
  }
  /* WA2/A7: the short line for the asset page when the trust pays (the full pool math sits under Details) */
  function mathShort(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    return `Needs ${$f(need)} cash · trust has ${$f(tr.have)} · funded ${at(tr.ready)}${tr.held ? ', held until your date (' + mond(tr.buyIn) + ')' : ''}${tr.gated ? ' · waits for the ' + tr.gap + '-month gap after the asset above (Settings; cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs)' : ''}${tr.gapWaived ? ' · the ' + tr.gap + '-month gap is waived: after buying, cash still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs (Settings)' : ''}`;
  }
  function mathFor(pl, h) {
    const tr = pl.trust[h.id],
      need = tr.need || E.needFor(S, h);
    if (!tr.ok)
      return `needs ${$f(need)} cash · the pool of everything above it never gets there${tr.best ? ' (closest: ' + $f(tr.best.avail) + ' ' + inm(tr.best.month) + ')' : ''}`;
    if (!tr.pooled)
      return S.p
        ? `needs ${$f(need)} cash · ${tr.rsv > 0.5 ? 'savings above the cushion you set' : 'your savings'} ${$f(tr.savings)} + job pay saved by then ${$f(Math.max(0, tr.have - tr.savings))} = ${$f(tr.have)} · ready ${inm(tr.month)}${tr.rsv > 0.5 ? ` (the ${$f(tr.rsv)} cushion at that month grows with inflation)` : ''}`
        : `needs ${$f(need)} cash · nothing above it to borrow against, so it is paid from your own cash`;
    return `needs ${$f(need)} cash · pool of ${tr.n} asset${tr.n === 1 ? '' : 's'}: borrowing room ${$f(tr.room)} + cash ${$f(tr.heldCash)} = ${$f(tr.have)} · +${$f(tr.cf)}/mo reinvested · funded by the trust ${at(tr.ready)}${tr.held ? ', held until your date (' + mond(tr.buyIn) + ')' : ''}${tr.gated ? ' · waits for the ' + tr.gap + '-month gap after the asset above (Settings; cash after buying would cover only ' + (tr.gapHeld ? tr.gapHeld.months.toFixed(1) : '0') + ' months of costs)' : ''}${tr.gapWaived ? ' · the ' + tr.gap + '-month gap is waived: after buying, cash still covers ' + tr.gapWaived.months.toFixed(1) + ' months of costs (Settings)' : ''}`;
  }

