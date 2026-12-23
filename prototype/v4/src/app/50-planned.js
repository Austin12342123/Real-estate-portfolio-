  /* ---------- main page ---------- */
  function main() {
    const pl = PLAN(S);
    LASTPL = { S, pl, rn: RN };
    const t0 = pl.today,
      tf = pl.final,
      th = pl.horizon,
      g = S.g,
      yrs = Math.max(g.planYears, Math.ceil(pl.planM / 12)),
      owned = S.houses.filter((h) => h.status === 'owned');
    /* The Planned page totals cover the planned assets only: take the bought (Real) assets out of the plan totals, so each page's finances are its own */
    const ownSn = pl.snap.filter(
        (x) => x.type !== 'cash' && S.houses.some((q) => q.id === x.id && q.status === 'owned'),
      ),
      osum = (k) => ownSn.reduce((a, x) => a + (x[k] || 0), 0);
    const subOwn = (px) => {
        const th = px.horizon,
          ownSn = px.snap.filter(
            (x) => x.type !== 'cash' && S.houses.some((q) => q.id === x.id && q.status === 'owned'),
          ),
          osum = (k) => ownSn.reduce((a, x) => a + (x[k] || 0), 0);
        if (!ownSn.length) return th;
        const o = Object.assign({}, th);
        o.nw = th.nw - osum('equity');
        o.monthly = th.monthly - osum('payment');
        o.cf = th.cf - osum('cf');
        o.cfx = th.cfx - osum('cf');
        o.noi = th.noi - osum('income');
        o.value = th.value - osum('value');
        o.debt = th.debt - osum('debt');
        o.count = Math.max(0, (th.count || 0) - ownSn.length);
        o.extra = Math.max(0, th.extra - osum('extra'));
        const dsv = o.noi - o.cf;
        o.ds = dsv;
        o.dscr = dsv > 0.5 ? o.noi / dsv : 0;
        o.cltv = o.value > 0 ? (o.debt / o.value) * 100 : 0;
        return o;
      },
      sn = subOwn(pl),
      snAlt = subOwn(isToday() ? E.realPlan(S, pl.raw || pl, FY(S) * 12) : E.realPlan(S, pl.raw || pl)),
      snapBy = {};
    pl.snap.forEach((x) => (snapBy[x.id] = x));
    const tot = S.houses.reduce((s, h) => s + E.view(S, h).X, 0),
      totNow = Math.max(
        0,
        pl.extraNow -
          pl
            .assetsAt(0)
            .filter((x) => S.houses.some((q) => q.id === x.id && q.status === 'owned'))
            .reduce((s, x) => s + (x.extra || 0), 0),
      ) /* the bought assets' extra belongs to the Real page */,
      totLater = pl.extraLater;
    const n = S.houses.length,
      sched = n - pl.unfunded.length;
    const paySub = (h2, v2) => {
      const parts = [];
      if (v2.P > 0) parts.push((h2.io ? 'interest ' : 'P&amp;I ') + $f(v2.P));
      if (v2.X > 0.5) parts.push('extra ' + $f(v2.X));
      if (v2.escrow > 0) parts.push('costs ' + $f(v2.escrow));
      if (v2.mip > 0) parts.push('insurance ' + $f(v2.mip));
      return parts.length > 1 ? parts.join(' + ') : '';
    };
    /* the expanded panel under a selected row: the extra payment and what it does, plus move / duplicate / details / remove */
    const panelOf = (h, soldBy, vis, ci) => {
      const v = pl.V[h.id],
        X = v.X,
        P = 'h.' + h.id + '.';
      let eff = '';
      if (!soldBy) {
        const p0 = X > 0.5 ? planWith(h, 0) : pl,
          pay0 = lifeOf(p0, h),
          payX = lifeOf(pl, h),
          hasLoan = v.L > 0;
        const term = !hasLoan
          ? 'No loan on this asset'
          : !isFinite(payX)
            ? h.io
              ? 'Interest-only: not paid off'
              : 'Not paid off in this plan'
            : 'Paid off in ' + ym(payX) + (h.status === 'owned' ? '' : ' after it is bought');
        const termSub = !hasLoan
          ? ''
          : X > 0.5
            ? !isFinite(pay0)
              ? isFinite(payX)
                ? 'it never pays off without the extra'
                : ''
              : pay0 - payX > 0
                ? ym(pay0 - payX) + ' sooner than with no extra'
                : 'same as with no extra'
            : 'extra payments pay it off sooner';
        let nxt,
          nxtSub = '',
          nxtAttr = '';
        const nx = nextPlanned(h);
        if (!nx) {
          nxt = 'Nothing left to buy';
          nxtSub = 'No planned asset below this one in the list, so no purchase is waiting on its cash flow.';
        } else {
          const open = pl.purchase[nx.id],
            m0 = p0.purchase[nx.id],
            soon = isFinite(open) && isFinite(m0) ? m0 - open : 0,
            tr = pl.trust[nx.id];
          nxt = !isFinite(open) ? 'not reachable' : open <= 0 ? 'now' : monY(open);
          nxtSub =
            (X > 0.5
              ? soon > 0
                ? ym(soon) + ' sooner than with no extra'
                : 'no faster than with no extra'
              : 'extra payments make it sooner') +
            ' · ' +
            (tr && tr.pooled
              ? 'the trust reinvests ' + $f(tr.cf) + '/mo of cash flow toward it'
              : 'bought with cash on hand');
          nxtAttr = ` data-open="${isFinite(open) ? open : ''}" data-sooner="${soon}"`;
        }
        eff = `<div class="eff" data-testid="extra-effects">
          <div class="el"><span class="elk">Loan</span><b data-testid="eff-term" data-k="eff-term-${h.id}" data-months="${isFinite(payX) ? payX : ''}" data-base="${isFinite(pay0) ? pay0 : ''}">${term}</b><small>${termSub}</small></div>
          <div class="el"><span class="elk">Payment now</span><b data-testid="eff-payment" data-k="eff-pay-${h.id}">${$f(v.payment)}</b><small>${paySub(h, v) || 'no loan payment'}</small></div>
          <div class="el"><span class="elk">Next the trust funds${nx ? ' · ' + esc(nx.addr) : ''}${infoBtn('nextdp')}</span><b data-testid="eff-next" data-k="eff-next-${h.id}"${nxtAttr}>${nxt}</b><small>${nxtSub}</small></div></div>`;
      }
      const mv =
        !soldBy &&
        h.status !== 'owned' &&
        vis.length > 1; /* only planned assets have an order that matters; owned ones sit oldest first */
      return `<div class="panel" data-testid="asset-panel" data-for="${h.id}">
        ${soldBy ? '<p class="note" style="margin:0 0 6px">Sold in this plan; no extra payment.</p>' : `<label class="f ex"><span class="lb">Extra payment / month${infoBtn('extra')}</span><span class="iw"><em>$</em><input inputmode="text" data-num="1" data-pre="$" data-suf="" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" data-testid="extra-input" data-p="${P}extra" data-k="x-${h.id}" aria-label="Extra monthly payment for ${esc(h.addr)}" value="${grp(X)}"></span></label>`}
        ${eff}
        ${!soldBy && h.status !== 'owned' ? field('Buy position', P + 'pos', bno[h.id], { info: 'buypos' }) : ''}
        <div class="pact">${mv ? `<button class="pbtn" data-move="${h.id}:-1" data-testid="move-up" ${ci === 0 ? 'disabled' : ''}>↑ Move up</button><button class="pbtn" data-move="${h.id}:1" data-testid="move-down" ${ci === vis.length - 1 ? 'disabled' : ''}>↓ Move down</button>` : ''}<button class="pbtn" data-dup="${h.id}" data-testid="row-duplicate">Duplicate</button><button class="pbtn" data-go="h/${h.id}" data-testid="open-details">Open details ›</button></div>
        ${ask === 'del:' + h.id ? confirmBox('Remove ' + esc(h.addr) + '? The trust re-works the funding of every asset after it.', 'data-del-yes="' + h.id + '"', 'Yes, remove') : `<button class="rm" data-del="${h.id}" data-testid="row-remove" aria-label="Remove ${esc(h.addr)}">Remove</button>`}</div>`;
    };
    const isSold = (h) => !!(pl.exits[h.id] && pl.sellAt[h.id] <= pl.planM);
    const bno = buyOrder(pl);
    const verdictOf = (h) => verdictFor(pl, h),
      mathOf = (h) => mathFor(pl, h),
      shortMath = (h) => shortFor(pl, h);
    /* Planned rows show only whether the plan works and the math. Bought rows show the loan: what is still due, the credit line it opens, and when it is paid off. Neither says how long ago anything was bought, and no row compares itself with the asset before it. */
    const factsOf = (h, soldBy) => {
      if (soldBy) return null;
      const v = pl.V[h.id];
      if (h.status === 'owned') {
        const due = v.B0,
          end = pl.loanEnd[h.id];
        return `<span class="fx" data-testid="loan-due" data-v="${Math.round(due)}">Loan due <b>${$f(due)}</b></span> · <span class="fx" data-testid="line-avail" data-v="${Math.round(v.head0)}">Credit line <b>${$f(v.head0)}</b></span> · <span class="fx" data-testid="payoff-in">${due <= 0.5 ? 'No loan to pay off' : 'Paid off in <b>' + ym(end) + '</b>'}</span>`;
      }
      const vd = verdictOf(h),
        tr = pl.trust[h.id],
        need = tr.need || E.needFor(S, h),
        bm = pl.purchase[h.id];
      const when = !isFinite(bm)
        ? 'never funded'
        : bm <= 0
          ? 'today'
          : 'in ' +
            bm +
            ' mo (' +
            '<span class="nb">' +
            dtm(bm) +
            '</span>)'; /* months from today, with the calendar date */
      const shortFix = tr.fixed && tr.short > 0.5 ? tr.short : 0; /* E-RV7-1: bought on the user's date (buyFix) short of cash: the shortfall is paid out of savings too */
      /* E-RV7-10: never more saved cash than you have on that date (tr.cashAt): the part beyond all your cash is 'short'; the part inside it below your cushion 'dips into your cushion' */
      const spl = E.shortSplit(tr) /* E-RV7-12: the one split every page uses (asset note, Can I buy, date warnings) */,
        usedFix = spl.used,
        beyond = spl.beyond;
      const needTxt =
        tr.ok && !tr.pooled && S.p
          ? 'uses ' + $f(shortFix ? usedFix : tr.savings) + ' saved cash'
          : 'needs ' +
            $f(
              need,
            ); /* the first asset has nothing to borrow against: it is paid from the saved cash above the cushion plus job pay */
      return `<span class="vchip sm ${vd.cls}" data-testid="plan-verdict">${vd.word}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-math">${needTxt}</span><span class="vsep" aria-hidden="true"> · </span><span data-testid="plan-when" data-month="${isFinite(bm) ? bm : ''}">${vd.cls === 'bad' && vd.why ? '<span class="badtxt">' + esc(vd.why) + '</span>' : when}</span>${shortFix && !(vd.cls === 'bad' && /on your date/.test(vd.why || '')) ? `<span class="vsep" aria-hidden="true"> · </span><span class="badtxt" data-testid="plan-short" data-v="${Math.round(beyond > 0.5 ? beyond : shortFix)}" data-kind="${beyond > 0.5 ? 'short' : 'cushion'}">${beyond > 0.5 ? 'Bought on your date, ' + $f(beyond) + ' short' : 'Bought on your date, dips ' + $f(shortFix) + ' into your cushion'}</span>` : ''}`; /* a "Not possible" row says what is short instead of a date */
    };
    const endYr = Math.round(
      pl.planM / 12,
    ); /* the row shows cash flow at the end of the plan, and the asset's own cash flow on today's terms */
    const rowOf = (h, vis, ci) => {
      const v = pl.V[h.id],
        type = h.type || 'house',
        sel = selId === h.id;
      const exitTxt =
        h.exit === 'sell' && isFinite(pl.sellAt[h.id])
          ? `sells in ${mm(pl.sellAt[h.id])}`
          : h.exit === 'merge' && isFinite(pl.mergeAt[h.id])
            ? `merges${H(h.mergeInto) ? ' into ' + esc(H(h.mergeInto).addr) : ''} in ${mm(pl.mergeAt[h.id])}`
            : '';
      const sp = snapBy[h.id],
        soldBy = isSold(h),
        pm = (t) => t.replace(/\.0M$/, 'M');
      const loses =
        type === 'house' && v.cf < 0 ? '<span class="hi">loses money at today\'s terms</span>' : '';
      const hi = v.X > 2000 && v.X > 3 * v.P ? '<span class="hi">unusually high extra</span>' : '';
      const unaff = !soldBy && h.status !== 'owned' && !isFinite(pl.purchase[h.id]) ? '<span class="hi" data-testid="row-unaffordable">not affordable yet</span>' : ''; /* TL1b */
      return `<div class="rw" data-rw="${h.id}"><div class="row${soldBy ? ' sold' : ''}${sel ? ' sel' : ''}" data-row="${h.id}" data-testid="ledger-row"${soldBy || h.status === 'owned' ? ' data-nodrag' : ''}><div class="r1"><span class="nm"><button type="button" class="addrbtn" aria-expanded="${sel}" data-testid="row-toggle"><span class="addr" data-go="h/${h.id}" data-testid="row-edit"><b class="bn" data-testid="buy-no" aria-label="Buy number ${bno[h.id]}">${bno[h.id]}</b>${addrNb(h.addr, '<i class="ed" aria-hidden="true">edit ›</i>')}</span><span class="pay" data-testid="row-payment" data-k="pay-${h.id}" data-equity="${sp ? Math.round(sp.equity) : ''}" data-pay="${sp && !soldBy ? Math.round(v.payment) : ''}">${E.isMulti(h) ? `<span class="tag" data-testid="row-units">${h.pack ? 'Pack of ' + E.unitsOf(h) + ' houses' : E.unitsOf(h) + ' units'}</span>` : ''}${soldBy ? '' : pm($c(h.price)) + ' · ' + $f(h.rent) + '/mo ' + (type === 'business' ? 'profit' : 'rent') + (h.capex > 0 ? ' · +' + $k(h.capex) + ' reno' : '')} ${hi}${loses}${unaff}</span>${(() => {
        const parts = [];
        if (soldBy) parts.push('sold for ' + $c(pl.exits[h.id].price) + ' in ' + inmH(pl.sellAt[h.id]));
        else if (exitTxt) parts.push(exitTxt);
        return parts.length ? `<span class="exitline">${parts.join(' · ')}</span>` : '';
      })()}</button></span>
        <span class="cfl ${soldBy ? (pl.exits[h.id].profit < 0 ? 'bad' : 'ok') : (sp ? v.cf : 0) < 0 ? 'bad' : 'ok'}" data-testid="row-cashflow"><b data-k="cf-${h.id}" ${soldBy ? 'data-profit="' + Math.round(pl.exits[h.id].profit) + '"' : ''}>${soldBy ? $cs(pl.exits[h.id].profit) : !sp ? '—' : $s(v.cf) + '/mo'}</b><small>${soldBy ? 'cash profit' : !sp ? 'not counted' : v.cf < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div>
        <div class="r2"><div class="fcol">${(() => {
          const w = factsOf(h, soldBy),
            vt = !soldBy && h.capex > 0 ? E.timeLines(S, pl, h.id, dtm) : null, /* VA1: a row with renovation work says when it can be bought and when the work happens */
            vtl = vt ? [vt.buy, vt.reno].filter(Boolean).join(' · ') : '';
          return (w ? `<span class="locline" data-testid="dp-line">${w}</span>` : '') + (vtl ? `<span class="locline vat" data-testid="row-times">${esc(vtl)}</span>` : '') + (vt && vt.warn ? `<span class="locline vat" data-testid="row-va-warn">${esc(vt.warn)}</span>` : '') /* VA1 option A: the credit line pays for work */;
        })()}</div>${soldBy ? '' : `<button type="button" class="xtog" data-panel="${h.id}" aria-expanded="${sel}" data-testid="row-extra-toggle" aria-label="Extra payment">Extra ${sel ? '▴' : '▾'}</button>`}</div></div>${sel ? panelOf(h, soldBy, vis, ci) : ''}</div>`;
    };
    const NOUN = {
        house: ['home', 'homes'],
        commercial: ['commercial property', 'commercial properties'],
        business: ['business', 'businesses'],
      },
      ADD = { house: 'home', commercial: 'commercial property', business: 'business' };
    const empty = !S.houses.length;
    const fin = S.p ? E.finance(S, pl) : null;
    /* the strip under a category name: number of assets, cash flow before and after the loans, total worth, DSCR, and how long cash lasts if ~45% of the assets stop earning (the biggest earners, rent gone, costs and loans still due) */
    const statStrip = (tp, list, key) => {
      const sn2 = pl.snap.filter((x) => x.type === tp && list.some((h) => h.id === x.id)),
        n2 = list.length;
      if (!tp) {
        const pr = list.reduce((a2, h2) => a2 + ((pl.exits[h2.id] || {}).profit || 0), 0);
        return `<span class="cnt" data-testid="cat-count-${key}">${n2}</span><span class="sc"><b class="${pr < 0 ? 'bad' : ''}" data-testid="cat-profit-${key}">${$cs(pr)}</b><small>cash profit</small></span>`;
      }
      const nn = NOUN[tp][n2 === 1 ? 0 : 1];
      if (!sn2.length)
        return `<span class="cstrip" data-testid="cat-strip-${key}"><b data-testid="cat-count-${key}">${n2}</b> ${nn} · not funded in the plan</span>`;
      const tt = E.todayTotals(
        S,
        pl,
        sn2.map((x) => x.id),
      ); /* today's terms (2026*): the assets' own numbers, nothing grown */
      return `<span class="cstrip" data-testid="cat-strip-${key}"><b data-testid="cat-count-${key}">${n2}</b> ${nn} · <b class="${cfc(tt.cf)}" data-testid="cat-cf-${key}">${$s(tt.cf)}/mo</b> · <span data-testid="cat-price-${key}">${$k(tt.price)}</span></span>`;
    };
    /* income and expenses per month for a list of assets, in today's terms (month 0): every line is summed from the assets' own numbers and the last line equals the sum of the "now" cash flows on the rows */
    const costBreakdown = (list, tid) => {
      const g = S.g,
        T = {
          rent: 0,
          reimb: 0,
          vac: 0,
          tax: 0,
          ins: 0,
          hoa: 0,
          maint: 0,
          mgmt: 0,
          res: 0,
          oth: 0,
          pay: 0,
          mip: 0,
          noi: 0,
          cf: 0,
        };
      let biz = 0,
        nb = 0,
        rev = 0;
      const own = list.some(
        (h) =>
          ((h.type || 'house') !== 'business' && h.mgmtPct != null) || (E.isMulti(h) && h.maintPct != null),
      ); /* an asset with its own management / repairs % makes those two lines a mix */
      list.forEach((h) => {
        const v = pl.V[h.id];
        if (!v) return;
        if ((h.type || 'house') === 'business') {
          biz += h.rent;
          rev += E.revOf(h);
          T.rent += h.rent;
          T.noi += v.noi;
          T.pay += v.P;
          T.mip += v.mip;
          T.cf += v.cf;
          return;
        }
        const inc = h.rent + v.reimb;
        T.rent += h.rent;
        T.reimb += v.reimb;
        T.vac += inc - v.egi;
        T.tax += h.tax;
        T.ins += h.ins;
        T.hoa += h.hoa;
        T.maint += ((E.maintOf(S, h) / 100) * h.price) / 12;
        T.mgmt += (E.mgmtOf(S, h) / 100) * v.egi;
        T.res += E.mfReserve(h);
        T.oth += E.mfOther(h);
        T.noi += v.noi;
        T.pay += v.P;
        T.mip += v.mip;
        T.cf += v.cf;
      });
      const L = (label, val, cls, bc) =>
          `<div class="bkr ${cls || ''}"><span>${label}</span><b${bc ? ' class="' + bc + '"' : ''}>${val}</b></div>`,
        m = (x) => '−' + $f(Math.abs(x)),
        inc = T.rent + T.reimb;
      const allBiz =
        biz > 0 &&
        list.every(
          (h) => (h.type || 'house') === 'business',
        ); /* a list of businesses: Revenue, then the costs it takes to keep only the margin, so the lines add up to owner profit */
      const rows = [
        allBiz
          ? L('Revenue per month', $f(rev)) +
            L(
              'Operating costs (' + r(rev > 0 ? 100 - (T.rent / rev) * 100 : 0, 1) + '% of revenue)',
              m(Math.max(0, rev - T.rent)),
            )
          : L((biz && !T.tax && !T.maint ? 'Owner profit' : 'Rent') + ' per month', $f(T.rent)),
        T.reimb > 0.5 ? L('Costs tenants pay back (NNN)', $f(T.reimb)) : '',
        L('Total income <small>(cash flow without any expense)</small>', $f(inc), 'tot'),
        T.vac > 0.5 ? L('Vacancy (' + r(g.vac, 1) + '% of income)', m(T.vac)) : '',
        T.tax > 0.5 ? L('Property tax', m(T.tax)) : '',
        T.ins > 0.5 ? L('Insurance', m(T.ins)) : '',
        T.hoa > 0.5 ? L('HOA', m(T.hoa)) : '',
        T.maint > 0.5
          ? L(
              own ? 'Maintenance and repairs' : 'Maintenance (' + r(g.maint, 1) + '% of price a year)',
              m(T.maint),
            )
          : '',
        T.mgmt > 0.5
          ? L(own ? 'Property management' : 'Property management (' + r(g.mgmt, 1) + '%)', m(T.mgmt))
          : '',
        T.res > 0.5 ? L('Replacement reserves', m(T.res)) : '',
        T.oth > 0.5 ? L('Other owner-paid costs', m(T.oth)) : '',
        L('Cash flow before the loan payment', $s(T.noi), 'tot', cfc(T.noi)),
        T.pay > 0.5 ? L('Loan payment (principal and interest)', m(T.pay)) : L('Loan payment', 'none'),
        T.mip > 0.5 ? L('Mortgage insurance', m(T.mip)) : '',
        L('Cash flow after all expenses', $s(T.cf), 'tot fin', cfc(T.cf)),
      ].join('');
      return `<div class="bk" data-testid="cat-breakdown"><h4>Monthly income and expenses <small>today</small></h4>${rows}</div>`;
    };
    const secOf = (id, title, list, tp, pre) => {
      CDEF[id] = true; /* DC1 */
      const open = !(UI.coll[id] === undefined ? CDEF[id] : UI.coll[id]),
        tid = (pre || '') + (tp || 'sold'),
        lt = E.latestOf(list);
      const nn = tp ? NOUN[tp] : ['sold', 'sold'],
        sub = list.length ? statStrip(tp, list, tid) : 'None yet';
      return `<section class="card cat${open ? ' open' : ''}${tp ? '' : ' soldcat'}" data-testid="cat-${tid}"><div class="cathw"><div class="cath" data-coll="${id}" role="button" tabindex="0" aria-expanded="${open}" data-testid="cat-header-${tid}"><span class="catt"><b>${title}</b></span><span class="chev" aria-hidden="true">›</span></div><div class="cats" data-testid="cat-sub-${tid}" aria-label="Latest added, for information only">${sub}</div></div>
        ${open ? `<div class="catbody" data-catbody="${tid}">${tp && !pre ? afCatBody(tp, pl, bno, true) : ''}${list.length ? list.map((h, i) => rowOf(h, list, i)).join('') : `<p class="none" data-testid="cat-empty-${tid}">None yet</p>`}${tp && !pre ? `<button class="addrow" data-add="${tp}" data-testid="add-${tp}">+ Add ${ADD[tp]}</button>` : ''}${list.length && tp ? costBreakdown(list, tid) : ''}${!tp && list.length ? '<p class="note" data-testid="sold-note">Numbers follow purchase order on this page only; a sold asset keeps its number.</p>' : ''}${list.length > 1 && tp && !pre ? '<p class="note hold">Hold and drag ⋮⋮ to reorder. An asset is never bought before the ones above it, and they fund it.</p>' : ''}</div>` : ''}</section>`;
    };
    const CATS = [
      ['house', 'Homes'],
      ['commercial', 'Commercial'],
      ['business', 'Businesses'],
    ];
    const soldAll = S.houses.filter(isSold),
      soldOwned = soldAll.filter((h) => h.status === 'owned').sort((a, b) => bno[a.id] - bno[b.id]),
      soldPlanned = soldAll.filter((h) => h.status !== 'owned').sort((a, b) => bno[a.id] - bno[b.id]);
    const typeList = (tp, own) =>
      S.houses
        .filter((h) => (h.type || 'house') === tp && (h.status === 'owned') === own && !isSold(h))
        .sort(
          own ? (a, b) => bno[a.id] - bno[b.id] : () => 0,
        ); /* bought rows are shown oldest first = by their number; planned rows stay in list order (stable sort) */
    const ownedAll = S.houses.filter((h) => h.status === 'owned' && !isSold(h)),
      plannedAll = S.houses.filter((h) => h.status !== 'owned');
    const ownedSecs = CATS.filter(([tp]) => typeList(tp, true).length)
      .map(([tp, title]) => secOf('cat-owned-' + tp, title, typeList(tp, true), tp, 'owned-'))
      .join('');
    const plannedSecs =
      CATS.map(([tp, title]) => secOf('cat-' + tp, title, typeList(tp, false), tp, '')).join('') + vehCard();
    const soldSecP = soldPlanned.length ? secOf('cat-sold', 'Sold', soldPlanned, null) : '',
      soldSecO = soldOwned.length ? secOf('cat-owned-sold', 'Sold', soldOwned, null, 'owned-') : '';
    const sections = plannedSecs + soldSecP;
    const dueTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].B0, 0),
      lineTot = ownedAll.reduce((a2, h) => a2 + pl.V[h.id].head0, 0);
    const lastPayoff = Math.max(
      0,
      ...ownedAll.filter((h) => pl.V[h.id].B0 > 0.5).map((h) => pl.loanEnd[h.id]),
    );
    const head = `<div class="mast"><span class="kick"><span class="kl">The </span>Portfolio<span class="kl"> Review</span></span><span class="hb">${page === 'planned' && S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="btn reorderbtn" data-go="order" data-testid="reorder-main-btn" aria-label="Reorder the buy order"><span class="ri" aria-hidden="true">⇅</span><span class="rl">Reorder</span></button>' : ''}<button class="txtbtn" data-go="finances" data-testid="finances-link"><span class="fd" aria-hidden="true">$</span><span class="tl">Finances</span></button><button class="txtbtn" data-go="refi" data-testid="refi-link" aria-label="Refinances"><span class="fd" aria-hidden="true">↻</span><span class="tl">Refinances</span></button><button type="button" class="ic calcbtn" data-calc-open aria-expanded="false" aria-label="Calculator" data-testid="calc-btn"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><rect x="4.5" y="2.5" width="15" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="7.2" y="5.3" width="9.6" height="4" rx="1" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.2"/><path d="M8.6 13h.01M12 13h.01M15.4 13h.01M8.6 16h.01M12 16h.01M15.4 16h.01M8.6 19h.01M12 19h.01M15.4 19h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><button class="ic" data-go="settings" aria-label="Settings" data-testid="settings-link">⚙</button>${pfAvatarBtn()}</span>
<h1 class="disp sr">Portfolio</h1><div class="seg pagetabs pill" role="tablist" aria-label="Portfolio pages" data-testid="page-tabs">${[
      ['planned', 'Planned'],
      ['real', 'Real'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="tab" id="tab-${k}" data-page="${k}" class="${page === k ? 'on' : ''}" aria-selected="${page === k}" data-testid="tab-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div></div>
        ${storageOK ? '' : '<div class="warnbox">⚠ Storage is unavailable, so changes will not be saved. Export a backup from Settings.</div>'}
${page === 'planned' && isExample() ? '<p class="note" role="status" data-testid="example-note"><b>Built-in example plan, not your data.</b> Every device starts with this same plan. Change anything and it becomes your own plan, kept only on this device.</p>' : ''}${userNotesBtn()}${userNotesSheet()}${page === 'planned' ? notesHtml() : ''}${page === 'planned' && UI.migNote ? `<div class="migrate" role="status" data-testid="migrate-note"><span>Your earlier portfolio is saved in Saved as “${esc(UI.migNote)}”.</span><button type="button" class="chip link" data-mig-dismiss data-testid="migrate-dismiss" aria-label="Dismiss this note">Dismiss</button></div>` : ''}`;
    /* the quiet group at the bottom of Planned: the actions that are not the plan itself */
    const manage =
      page === 'planned'
        ? `<section class="card listg" data-testid="manage">${S.houses.filter((x) => x.status !== 'owned').length > 1 ? '<button type="button" class="rowbtn" data-go="order" data-testid="buy-order-link"><span>Change the buy order</span><span class="chev" aria-hidden="true">›</span></button>' : ''}<button class="rowbtn" data-go="best" data-testid="best-link"><span>Best available: let the app pick</span><span class="chev" aria-hidden="true">›</span></button><button class="rowbtn" data-go="import/new" data-testid="import-link"><span>Import from a listing</span><span class="chev" aria-hidden="true">›</span></button><button class="rowbtn dngrow" data-clear-ask data-testid="clear-plan-btn"><span>Remove all planned assets</span></button>${ask === 'clearplan' ? clearBox() : ''}</section>`
        : '';
    if (page === 'saved') return head + savedPage(pl);
    /* ---------- Real: only what you have bought. Its totals are the sums of the rows shown (plan-end numbers, like every row) ---------- */
    if (page === 'real') {
      if (!ownedAll.length && !soldOwned.length)
        return (
          head +
          `<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">Add a property or business you own to track its loan, line of credit and payoff.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`
        );
      const rSn = pl.snap.filter((x) => ownedAll.some((h) => h.id === x.id)),
        rs = rSn.reduce((a, x) => ({ nw: a.nw + x.equity, pay: a.pay + x.payment, cf: a.cf + x.cf }), {
          nw: 0,
          pay: 0,
          cf: 0,
        }),
        plAlt = isToday() ? E.realPlan(S, pl.raw || pl, FY(S) * 12) : E.realPlan(S, pl.raw || pl),
        rsA = plAlt.snap
          .filter((x) => ownedAll.some((h) => h.id === x.id))
          .reduce((a, x) => ({ nw: a.nw + x.equity, pay: a.pay + x.payment, cf: a.cf + x.cf }), {
            nw: 0,
            pay: 0,
            cf: 0,
          });
      const tdR = E.todayTotals(
          S,
          pl,
          ownedAll.map((h) => h.id),
        ),
        xOwn = pl
          .assetsAt(0)
          .filter((x) => S.houses.some((h) => h.id === x.id && h.status === 'owned'))
          .reduce(
            (a, x) => a + (x.extra || 0),
            0,
          ); /* the engine's extra now for the bought assets, so Planned + Real = the whole plan */
      const y28 = isToday() ? rsA : rs,
        y28inc = ((isToday() ? plAlt : pl).snap || [])
          .filter((x) => ownedAll.some((h) => h.id === x.id))
          .reduce((a, x) => a + x.income, 0),
        y28ds = y28inc - y28.cf,
        y28dscr =
          y28ds > 0.5 && E.dscrBasisOf(S) === 'noi' ? y28inc / y28ds : null; /* year-28 amounts in future dollars (the small lines) */
      const cfRealTot = totCf(tdR.cf, pl, 0); /* BUY2: rent from the bought assets + your job pay left after living costs: one series */
      const signR = cfRealTot < -0.5 ? 'Negative income' : 'Positive total income',
        fut = ' (future dollars)';
      const badOwn = ownedAll.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
      const payTxt = !ownedAll.some((h) => pl.V[h.id].B0 > 0.5)
        ? 'no loans to pay off'
        : isFinite(lastPayoff)
          ? 'every loan paid off in <b>' + ym(lastPayoff) + '</b>'
          : 'not every loan is paid off within the plan';
      return (
        head +
        `<section class="card" data-testid="summary"><div class="kg">
        ${kpi('kpi-networth', 'Net worth', $f(isToday() ? tdR.nw : rs.nw), `${ownedAll.length} bought asset${ownedAll.length === 1 ? '' : 's'}`, '', 0, `${$f(rsA.nw)} at year ${endYr}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(rs.nw))}
        ${kpi('kpi-monthly', 'Total monthly payments', $f(tdR.payment), signR, '', 0, `${$f(y28.pay)}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-cashflow', 'Cash flow / mo', $s(cfRealTot), cfRealTot < -0.5 ? 'Negative income' : 'Positive total income', cfc(cfRealTot), 1, `${$s(y28.cf + E.jobCfAt(isToday() ? plAlt : pl, Math.min(pl.T, pl.planM)))}/mo at year ${endYr}${fut}`)}
        ${kpi('kpi-dscr', 'DSCR', tdR.dscr !== null ? r(tdR.dscr, 2) : '—', tdR.dscr !== null ? signR : 'no loan left', tdR.dscr !== null && tdR.dscr < 1 ? 'bad' : '', 1, y28dscr !== null ? `${r(y28dscr, 2)} at year ${endYr}${fut}` : '')}</div>
       <p class="note" data-testid="cf-basis">Cash flow / mo = rent from the bought assets after their costs and loan payments + your job pay left after living costs${E.jobCfAt(pl, 0) !== 0 ? ' (job ' + $s(E.jobCfAt(pl, 0)) + '/mo)' : ''}.</p>
       <p class="note" data-testid="dscr-basis">${esc(dscrBasisLine())}${infoBtn('dscr')}</p>
        <p class="plan-line" data-testid="real-loans">Loans due today <b data-testid="real-due">${$f(dueTot)}</b> · credit line <b data-testid="real-line">${$f(lineTot)}</b>${infoBtn('creditline')} · ${payTxt}.</p><p class="note unitnote" data-testid="unit-note">${isToday() ? "2026*: net worth is in today's dollars (no inflation); payments, cash flow and DSCR are today's." + (isSub() ? ' The small lines are the year-' + endYr + ' amounts.' : '') : "Net worth is in the dollars of year " + FY(S) + "; payments, cash flow and DSCR are today's."}</p></section>
      <section class="card" id="ledger" style="margin-top:10px" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Bought total</span><div class="pay">${$f(tdR.payment)}/mo payments<br><span data-testid="total-extra" data-k="tot">${$f(xOwn)}/mo extra now</span></div></span><span class="cfl ${cfRealTot < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(cfRealTot)}/mo</b><small>${cfRealTot < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
      ${badOwn.length ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badOwn.map((h) => esc(h.addr)).join(', ')}.</div>` : ''}
      <div class="sech" data-testid="sec-bought"><b>Bought</b><span class="sechs" data-testid="bought-sum">${ownedAll.length} asset${ownedAll.length === 1 ? '' : 's'} · loans due <b>${$f(dueTot)}</b> · credit line <b>${$f(lineTot)}</b></span></div>${ownedSecs}${ownedAll.length ? '<button class="addrow" data-add-owned data-testid="add-owned">+ Add something you already own</button>' : ''}${soldSecO}`
      );
    }
    /* ---------- Planned (the default page): the plan and its math ---------- */
    const nOwn0 = S.houses.filter((x) => x.status === 'owned').length;
    /* with nothing planned there is no plan to grade: the owned assets are shown and judged on Real, so no zero KPIs, verdict, Checks or target line here */
    if (empty || nOwn0 === S.houses.length)
      return (
        head +
        `<section class="card" data-testid="saved-now">${field('How much do you have saved now?', 'p.cash', grp(S.p.cash), { pre: '$' })}<p class="note">Before your first home this pays its down payment and closing costs. You can change it later under Finances, "Savings you have now".</p></section><p class="note" style="margin:0 4px 8px" data-testid="empty-note">${empty ? 'Nothing added yet.' : 'Nothing planned yet.'}</p>${nOwn0 ? `<p class="note" style="margin:0 4px 8px" data-testid="empty-bought-note">${nOwn0} bought asset${nOwn0 === 1 ? ' is' : 's are'} counted on Real. <button type="button" class="linkbtn" data-page="real" data-testid="empty-real-link">Open Real</button></p>` : ''}${sections}${manage}`
      );
    const c3 = (label, a, b, c, f, cls) =>
      `<tr><td>${label}</td><td data-k="c-${label}-a">${f(a)}</td><td data-k="c-${label}-b">${f(b)}</td><td class="${cls || ''}" data-k="c-${label}-c"><b>${f(c)}</b></td></tr>`;
    const nws = nwState(S, pl) /* NW1: the year the card shows; the breakdown follows it once a year is chosen or a non-default rule is set, else it stays at the plan end */,
      bm = nws.explicit ? nws.m : Math.min(pl.T, pl.planM),
      bf = nws.explicit ? E.nwAtMonth(S, pl, bm) : { assets: pl.snap.filter((x) => !ownSn.includes(x)), sav: sn.sav, cash: sn.cash, nw: sn.nw } /* the default view is exactly the old plan-end breakdown */,
      bYr = dtm(bm),
      bJm = nws.explicit && bm > 0 ? bm : 0 /* BUY2: the month the breakdown's job pay is taken at: the chosen year, else today (same as the KPI) */,
      restSn = bf.assets,
      td = E.todayTotals(
        S,
        pl,
        restSn.map((x) => x.id),
      ),
      bt = (ids) => {
        const rs2 = restSn.filter((x) => ids.includes(x.id)),
          o = rs2.reduce((a, x) => ({ n: a.n + 1, value: a.value + x.value, equity: a.equity + x.equity }), {
            n: 0,
            value: 0,
            equity: 0,
          });
        o.cf = nws.explicit && bm > 0 ? rs2.reduce((a, x) => a + x.cf, 0) : E.todayTotals(
          S,
          pl,
          rs2.map((x) => x.id),
        ).cf;
        return o;
      }; /* value and equity are at the plan end (2026* dollars); cash flow is today's (2026*) */
    const bcs = (n) => (Math.abs(n) >= 1e6 && Math.abs(n) < 1e7 ? (n < 0 ? '−' : '+') + '$' + (Math.abs(n) / 1e6).toFixed(3) + 'M' : $cs(n)) /* BUY2: three decimals in the millions, so the Portfolio row agrees with the KPI within 0.1% */;
    const bRow = (label, o, cls, attrs) =>
      `<tr class="${cls || ''}"${attrs || ''}><td>${label}</td><td>${$c(o.value)}</td><td>${$c(o.equity)}</td><td><span class="${cfc(o.cf)}">${bcs(o.cf)}</span></td></tr>`;
    const bCfAt = nws.explicit && bm > 0 ? 'per month in ' + bYr : 'per month today';
    const breakdown = `<table class="cmp" data-testid="breakdown"><caption class="byr" data-testid="bd-years">Value and equity at ${bm > 0 ? bYr : 'today'}; cash flow ${bCfAt}</caption><thead><tr><th></th><th>Value</th><th><span class="nw">Equity${infoBtn('equity')}</span></th><th><span class="nw">Cash flow/mo</span></th></tr></thead><tbody>
      ${E.kindGroups(
        S,
        restSn.filter((x) => x.type !== 'cash').map((x) => x.id),
      )
        .map((g) => bRow(g.label + ' (' + g.n + ')', bt(g.ids), '', ` data-testid="bd-kind-${g.key}" data-n="${g.n}"`))
        .join('')}
      ${Math.abs(bf.sav || 0) > 0.5 || Math.abs(E.jobCfAt(pl, bJm)) > 0.5 ? bRow('Your savings', { value: bf.sav, equity: bf.sav, cf: E.jobCfAt(pl, bJm) }, '', ' data-testid="bd-savings"') : ''}
      ${bf.cash > 0.5 ? bRow('Trust cash', { value: bf.cash, equity: bf.cash, cf: 0 }) : ''}
      ${bRow('Portfolio', { value: restSn.reduce((a, x) => a + x.value, 0), equity: bf.nw, cf: (nws.explicit && bm > 0 ? restSn.reduce((a, x) => a + x.cf, 0) : td.cf) + E.jobCfAt(pl, bJm) }, 'tot')}</tbody></table>`;
    const savNote = nws.explicit && Math.abs(bf.sav || 0) > 0.5
      ? (() => {
          const rem = bf.sav - bf.startSav - bf.jobSaved;
          return `<p class="note" data-testid="sav-breakdown" data-total="${Math.round(bf.sav)}">Your savings at ${bYr} (${UNIT()}): ${$f(bf.startSav)} saved now + ${$f(bf.jobSaved)} job money saved through ${dateAt(bm).getFullYear()}${Math.abs(rem) > 0.5 ? (rem < 0 ? ' − ' : ' + ') + $f(Math.abs(rem)) + (rem < 0 ? ' spent on purchases and other costs' : ' from rent and other changes') : ''} = <b>${$f(bf.sav)}</b>.</p>`;
        })()
      : '';
    /* Checks: one plain row per number; a row is highlighted only when its number passes a safe amount (see SAFE). One root cause is one row: debt-to-income covers the lenders too. */
    const kp = fin ? fin.kpis : null,
      hasCap = !!(S.p && S.p.capital.some((c) => c.amount > 0));
    const dtiOver = pl.worst.dti > g.dti,
      affS = fin
        ? dtiOver && fin.status === 'tight'
          ? 'no'
          : fin.status
        : null; /* lenders who would decline mean "not yet" everywhere: chip, Checks and rows agree */
    const chkRows = [],
      nPlan0 = S.houses.filter((h) => h.status !== 'owned').length,
      noStart = nPlan0 > 0 && pl.unfunded.length === nPlan0,
      anyOwned = S.houses.some(
        (h) => h.status === 'owned',
      ); /* noStart: not one planned asset can be funded, so there is no plan to measure (no purchase month, no loan, no peak) */
    /* every check the app runs, from the engine's one list (E.checkList): value, limit, status, (i). The card cannot drift from the tests because it is generated from them. */
    const LVMAP = { ok: 'ok', caution: 'warn', fail: 'bad' },
      STW = { ok: 'Safe', caution: 'Watch', fail: 'Over the limit' };
    const checkItems = E.checkList(S, pl, fin);
    checkItems.forEach((c) =>
      chkRows.push({
        id: c.id,
        lvl: LVMAP[c.status],
        label: esc(c.label),
        val: esc(c.value),
        info: c.info,
        sub: `<b class="cst" data-testid="${c.id}-status">${STW[c.status]}</b>${c.limit ? ' · limit: <span data-testid="' + c.id + '-limit">' + esc(c.limit) + '</span>' : ''} · ${esc(c.how)}`,
      }),
    );
    /* HP1: the Health line never contradicts the plan verdict (the chip). When the engine's plan verdict is Tight / Not yet, the line says so with the engine's own why text, even if all 4 rows are safe. */
    const vRs = fin && fin.feas && !fin.feas.none ? fin.feas.reasons[0] || null : null,
      vLv = fin && fin.feas && !fin.feas.none ? (affS === 'no' ? 2 : affS === 'tight' ? 1 : 0) : 0,
      rowsWorst = Math.max(0, ...chkRows.map((x) => LV[x.lvl])),
      vWhy = vLv > rowsWorst ? (vRs ? (vLv === 2 ? vRs.text : vRs.short || vRs.text) : vLv === 2 ? 'the plan does not work yet' : 'it works, but with thin margins') : '';
    const chkWorst = Math.max(rowsWorst, vLv),
      chkAll = chkWorst === 0,
      chkTop = chkRows.find((x) => LV[x.lvl] === chkWorst) || chkRows[0], /* DC1: the worst row's own engine label and value, no money computed here */
      chkCollapsed = UI.coll.checks === undefined ? true : UI.coll.checks,
      chkOpen = !chkCollapsed;
    CDEF.checks =
      true; /* all safe: the rows stay folded behind Details; something to look at: they start open. The Details button is there in both states and never moves. */
    const nFlag = chkRows.filter((x) => x.lvl !== 'ok').length;
    const chkList = chkRows
      .map(
        (x) =>
          `<div class="chk lv-${x.lvl}" data-testid="${x.id}" data-lvl="${x.lvl}"><div class="ct"><b>${x.label}</b>${infoBtn(x.info)}<span class="cv lv-${x.lvl}">${x.val}</span></div><small>${x.sub}</small></div>`,
      )
      .join('');
    const checks = `<section class="card checks ${chkAll ? 'safe' : chkWorst === 2 ? 'over' : 'caution'}" data-testid="checks" data-n="${chkRows.length}"><div class="chkh"><h2 class="chkt">Health${infoBtn('checks')}</h2><button type="button" class="chip link chkbtn" data-coll="checks" aria-expanded="${chkOpen}" data-testid="checks-details">Details ${chkOpen ? '▾' : '▸'}</button></div>${chkAll ? `<p class="chkok" data-testid="checks-ok">✓ All ${chkRows.length} checks are in the safe range</p>` : `<p class="chkflag ${chkWorst === 2 ? 'bad' : 'warn'}" data-testid="checks-flag">${chkWorst === 2 ? 'Not affordable' : 'Tight'}: ${vWhy ? esc(vWhy.replace(/\.$/, '')) : `${chkTop.label}, ${chkTop.val} (${nFlag} of ${chkRows.length} to look at)`}</p>`}${chkOpen ? `<div class="chklist" data-testid="checks-list">${chkList}</div>` : ''}${fin ? '<button type="button" class="linkbtn leftbtn" data-go="finances" data-testid="checks-finances">Open Finances ›</button>' : ''}</section>`;
    /* TL1b: assets the plan cannot buy are never hidden: this notice lists every one with its reason (the rows below carry a 'not affordable yet' label), and when nothing is affordable it says so plainly with the first blocker and what to change. Display only. */
    const unfList = unfundedList(pl),
      unfundedNote = unfList.length
        ? `<div class="warnbox" role="status" data-testid="unfunded-note" data-none="${noStart ? 1 : 0}"><b>${noStart ? 'Nothing can be bought yet.' : unfList.length + (unfList.length === 1 ? ' planned asset is' : ' planned assets are') + ' not affordable yet.'}</b> First blocker: ${esc(unfList[0].h.addr || 'Untitled asset')}, ${whyWords(unfList[0].why)}.${noStart ? ' To change that: add savings, lower your living costs, or put a cheaper asset first.' : ''}${unfList.map((u) => `<div data-testid="unfunded-item" data-id="${esc(u.h.id)}"><div class="drv"><span>${esc(u.h.addr || 'Untitled asset')}</span><span><b>${$f(u.h.price)}</b></span></div><small class="note">${whyWords(u.why)}</small></div>`).join('')}</div>`
        : '';
    const badHomes = S.houses.filter((h) => (h.type || 'house') === 'house' && pl.V[h.id].cf < 0);
    const homeWarn = badHomes.length
      ? `<div class="warnbox" data-testid="home-warning">⚠ Homes must cash flow positive. Losing money each month at today's terms: ${badHomes.map((h) => esc(h.addr)).join(', ')}.</div>`
      : '';
    const
      nb = S.houses
        .filter((h) => h.status === 'planned' && isFinite(pl.purchase[h.id]))
        .sort((a, b) => pl.purchase[a.id] - pl.purchase[b.id])[0];
    const nPl = S.houses.filter((h) => h.status !== 'owned').length,
      lastReady = Math.max(
        0,
        ...S.houses
          .filter((h) => h.status !== 'owned')
          .map((h) => pl.purchase[h.id])
          .filter(isFinite),
      );
    const extraCash = S.p
      ? Math.max(0, pl.outsideTotal - (+S.p.cash || 0))
      : 0; /* the cash beyond your savings the plan needs: the headline and Checks say the same thing */
    const headline = nPl
      ? pl.unfunded.length
        ? `${n - nPl ? n - nPl + ' bought. ' : 'Nothing bought yet. '}${nPl - pl.unfunded.length} of ${nPl} planned ${nPl === 1 ? 'is' : 'are'} possible; ${pl.unfunded.length} cannot. `
        : extraCash <= 0.5
          ? `${n - nPl ? n - nPl + ' bought' : 'Nothing bought yet'} · last buy <b>${mond(lastReady)}</b>`
          : `${n - nPl ? n - nPl + ' bought. ' : 'Nothing bought yet. '}${nPl === 1 ? 'The 1 planned asset is possible; it is' : 'All ' + nPl + ' planned are possible once you add ' + $f(extraCash) + ' from your own pocket; the last is'} funded at <b>${mond(lastReady)}</b>. `
      : n === 1
        ? 'Your 1 asset is bought. '
        : `All ${n} assets are bought. `;
    const drv = pl
        .assetsAt(pl.planM)
        .filter((x) => !ownSn.some((o) => o.id === x.id))
        .sort((a, b) => b.equity - a.equity),
      drvOpen = !UI.coll.drivers;
    const drivers = `<button class="linkbtn leftbtn" data-coll="drivers" aria-expanded="${drvOpen}">What drives net worth ${drvOpen ? '▾' : '▸'}</button>${
      drvOpen
        ? `<div data-testid="drivers">${drv
            .slice(0, 6)
            .map(
              (d) =>
                `<div class="drv"><span>${esc(d.addr)}</span><span><b>${$f(d.equity)}</b> <small>${sn.nw > 0 ? r((d.equity / sn.nw) * 100) : 0}%</small></span></div>`,
            )
            .join(
              '',
            )}<p class="note">Equity = value − loans − credit lines drawn. A sample like this leans on a few fast-growing businesses; check the growth rate on each.</p></div>`
        : ''
    }`;
    const dM = nPl > 0 && isFinite(pl.lastBuy) && pl.unfunded.length < nPl ? Math.min(pl.lastBuy, pl.T == null ? pl.lastBuy : pl.T) : 0,
      dQ = pl.at ? pl.at(dM) : sn,
      dPct = dQ.cltvCap !== undefined ? dQ.cltvCap : dQ.cltv; /* FIN-NOW1: the same number the Debt vs value check tests (a home's first loan its program lets go above the cap counts only up to the cap) */ /* the debt the Debt vs value check measures: all debt / all value when the last planned asset is bought (today when nothing is planned); the plan end is years later, when loans are mostly paid */
    const bar = `<div class="bar"><i class="${dPct > g.cap ? 'over' : ''}" style="width:${Math.min(100, (dPct / g.cap) * 100)}%"></i></div><div class="cap"><span data-k="cltv">${(dQ.debtX || 0) > 0.5 ? 'Debt tested vs the cap' : 'Debt'} ${r(dPct, 0)}% of value ${dM > 0 ? 'at the last buy' : 'today'}</span><span>cap ${g.cap}%</span></div>`;
    const vn = E.vehNow(S) /* VH2: vehicles counted today (zeros when none): worth minus loans, and the monthly cost */,
      nwNow =
        E.todayTotals(
          S,
          pl,
          ownedAll.map((h) => h.id),
        ).nw + vn.nw; /* net worth NOW: bought assets + savings (one engine function, same as the Real page) + vehicles */
    const tdPlan = E.plannedToday(S, pl) /* E-PT1: the Portfolio total, Total monthly payments and DSCR are the planned assets the plan holds at its end (the rows below), in today's terms; they never follow the year the net worth card shows (td does, for the breakdown) */,
      cfPlanTot = S.p ? totCf(tdPlan.cf, pl, 0) : tdPlan.cf - vn.cost; /* BUY2: vehicles are already inside the job part (E.jobCfAt takes the vehicle cost off) */
    const nwF = nws.m > 0 ? E.nwAtMonth(S, pl, nws.m) : null /* NW1: figures at the chosen year (null = today, the unchanged default) */;
    const plSn = pl.snap.filter((x) => x.type !== 'cash'),
      isOwnSn = (x) => S.houses.some((h) => h.id === x.id && h.status === 'owned'),
      bCf = plSn.filter(isOwnSn).reduce((a, x) => a + x.cf, 0),
      bN = plSn.filter(isOwnSn).length;
    return (
      head +
      `
    <div class="pg"><aside class="side">
    <section class="card hero" data-testid="summary"><p class="plantarget" data-testid="plan-target">${isToday() ? nwPickHtml(nws, `<b data-testid="unit-label">${nws.year}*</b>`) : `<b data-testid="unit-label">Future dollars, year ${FY(S)}</b><span class="note" data-testid="unit-foot"> every figure in the dollars of that year · net worth for </span>${nwPickHtml(nws, nws.year)}`}${infoBtn('units')}</p>
      <div class="kg herokg">
      ${nwF ? kpi('kpi-networth', 'Net worth', $f(nwF.nw), 'end of ' + nws.year, '', 0, '', $f(sn.nw)) : kpi('kpi-networth', 'Net worth', $f(isToday() ? nwNow : sn.nw), `${n - nPl} bought${nPl ? ' · ' + nPl + ' planned' : ''}`, '', 0, `${$f(snAlt.nw)} at year ${yrs}${isToday() ? '' : ' (' + altLbl() + ')'}`, $f(sn.nw))}
      ${nwF ? kpi('kpi-cashflow', 'Cash flow / mo', $s(nwF.cf), 'per month in ' + nws.year, cfc(nwF.cf), 1, '') : kpi('kpi-cashflow', 'Cash flow / mo', $s(cfPlanTot), cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', cfc(cfPlanTot), 1, '')}</div>
      ${S.p ? `<p class="note" data-testid="cf-basis">Includes ${$s(E.jobCfAt(pl, nwF ? nws.m : 0))}/mo of job pay.</p>` : ''}
      <p class="note" data-testid="nw-note">${nwF ? '' : (n - nPl ? 'Net worth today: the ' + (n - nPl) + ' bought asset' + (n - nPl === 1 ? '' : 's') + ' plus your savings' + (vn.n ? ' and your vehicles' : '') : 'Net worth today is your savings' + (vn.n ? ' and your vehicles' : '') + ' only: nothing is bought yet') + '. '}Plan end (${nws.list[nws.list.length - 1]}): <b data-testid="nw-planend">${$f(sn.nw)}</b>${nwF && vn.n ? ', vehicles included' : ''}</p>${vehNote()}
      ${fin ? `<div class="vrow big ${affS}" data-go="finances" data-testid="afford-line" role="link"><span class="vq"><b>Can I afford this?</b><span class="note">${esc(affS !== fin.status ? 'Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : fin.headline.replace(/^(Yes|Tight|Not yet)\.\s*/, ''))}</span></span><span class="vgo"><span class="vchip ${affS}" data-testid="afford-chip" data-lvl="${affS === 'yes' ? 'ok' : affS === 'tight' ? 'warn' : 'bad'}">${VL[affS]}</span> ›</span></div>` : ''}
      ${(() => {
        CDEF.afford = true;
        const ao = !(UI.coll.afford === undefined ? CDEF.afford : UI.coll.afford);
        return `<button type="button" class="chip link chkbtn" data-coll="afford" aria-expanded="${ao}" data-testid="afford-details">Details ${ao ? '▾' : '▸'}</button><div class="fold" data-testid="afford-body"${ao ? '' : ' hidden'}><p class="plan-line${extraCash > 0.5 ? ' warn' : ''}" data-testid="plan-headline">${headline}</p></div>`;
      })()}</section>
    ${unfundedNote}
    ${coCapNote()}
    ${checks}
    <section class="card foldc" data-testid="more-figures">${(() => {
      CDEF.more = true;
      const mo = !(UI.coll.more === undefined ? CDEF.more : UI.coll.more);
      return `<button type="button" class="rowbtn" data-coll="more" aria-expanded="${mo}" data-testid="more-toggle"><span>More figures</span><span class="chev" aria-hidden="true">›</span></button><div class="fold" data-testid="more-body"${mo ? '' : ' hidden'}>`;
    })()}
      ${(() => {
        const pe = fin && fin.kpis && fin.kpis.planEnd,
          v = pe ? (isToday() ? pe.cfAfter : pe.cfAfter / E.dfac(S, pe.month)) : null;
        /* progress = the AFTER-TAX cash flow at plan end, always in today's dollars (2026*) */ return `<p class="plantarget" data-testid="cf-target"><b data-testid="cf-target-label">After-tax cash flow target $1.3M/mo (2026*)</b>${v === null || !isFinite(v) ? '' : `<span class="note" data-testid="cf-progress" data-pct="${Math.round((v / E.CF_TARGET) * 100)}"> Plan end, after tax: ${$f(v)}/mo, ${Math.round((v / E.CF_TARGET) * 100)}% of the target</span>`}</p>`;
      })()}<div class="kg">
      ${kpi('kpi-monthly', 'Total monthly payments', $f(tdPlan.payment), cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', '', 0, '')}
      ${kpi('kpi-dscr', 'DSCR', tdPlan.dscr !== null ? r(tdPlan.dscr, 2) : '—', cfPlanTot < -0.5 ? 'Negative income' : 'Positive total income', tdPlan.dscr !== null && tdPlan.dscr < 1 ? 'bad' : '', 1)}</div>
      ${(() => {
        const pp = S.p || {},
          inf = +pp.inflation || 0,
          open = !!UI.coll.tgt,
          snT = isToday() ? sn : snAlt,
          snF = isToday() ? snAlt : sn;
        return `<div class="tgt" data-testid="target-years"><button type="button" class="linkbtn leftbtn tgtb" data-coll="tgt" aria-expanded="${open}" data-testid="target-toggle">By year ${yrs}: ${$f(snAlt.nw)} ${isToday() ? 'in future' : "in today's"} <span class="nw">dollars ${open ? '▾' : '▸'}</span></button>${open ? `<div class="tgtf">${field('Years to reach this net worth', 'g.planYears', g.planYears, { info: 'projection' })}${S.p ? field('Cost increase / year', 'p.inflation', r(pp.inflation, 2), { suf: '%', info: 'inflation' }) : ''}</div><p class="note" data-testid="real-nw">${$f(snF.nw)} in ${yrs} year${+yrs === 1 ? '' : 's'} buys what ${$f(snT.nw)} buys today, at ${r(inf, 1)}% cost increase a year. Planned prices are today's; nothing is inflated. Change the years to move the target date.</p>` : ''}</div>`;
      })()}
    <section class="card plain" id="ledger" data-testid="ledger"><div class="row totrow" data-testid="ledger-total"><div class="r1"><span class="nm"><span class="addr">Portfolio total</span><div class="pay"><span data-testid="total-extra" data-k="tot">${$f(totNow)}/mo extra now${totLater > 0.5 ? ' · +' + $f(totLater) + ' later' : ''}</span></div></span><span class="cfl ${cfPlanTot < 0 ? 'bad' : 'ok'}"><b data-testid="total-cf">${$s(cfPlanTot)}/mo</b><small>${cfPlanTot < -0.5 ? 'Negative income' : 'Positive income'}</small></span></div></div></section>
    </div></section>${soldSecP}</aside>
    <div class="mainc">
    <div class="listh"><h2>The buy order</h2></div>
    ${plannedSecs}
    <section class="card" data-testid="plan-card"><b>Portfolio breakdown</b> <span class="note">· ${nPl} asset${nPl === 1 ? '' : 's'} · ${noStart ? 'no purchase can be funded' : 'last buy ' + mond(pl.lastBuy)}${infoBtn('planpace')}</span>
      ${bar}${breakdown}${savNote}
      ${homeWarn}${sn.cash > 0.5 ? `<p class="note" data-testid="cash-note">Trust cash = cash the trust holds: what is kept after selling costs and the loan payoff, and pooled cash flow not yet spent${infoBtn('cashfromselling')}. It counts in net worth.</p>` : ''}${drivers}
      <div class="seg" role="group" aria-label="Timeline and net worth"><button data-tab="show" class="${UI.open ? 'on' : ''}" aria-pressed="${UI.open}" data-testid="chart-show">Timeline and net worth</button><button data-tab="hide" class="${!UI.open ? 'on' : ''}" aria-pressed="${!UI.open}" data-testid="chart-hide">Hide</button></div>
      ${UI.open ? `<div class="sec" data-testid="pl-timeline-h">Timeline</div>${timeline(pl)}<div class="sec" data-testid="pl-nw-h">Net worth</div>${nwChart(pl)}` : ''}</section>
    ${manage}</div></div>`
    );
  }

