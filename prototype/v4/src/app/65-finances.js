  /* ---------- finances page: your jobs, cash and expenses, and whether the plan is affordable ---------- */
  function finChart(f) {
    const T = f.T,
      tot = f.series.total.slice(0, T + 1),
      rsv = f.series.reserve.slice(0, T + 1),
      /* E-FIN2-2: the upper line = your cash plus the job money and rental profit the plan has paid onto your loans so far (it leaves your cash, so the cash line alone looks flat); drawn only when something is paid */
      ahv = (f.series.ahead || []).slice(0, T + 1),
      hasAh = ahv.length === T + 1 && ahv.some((v, t) => v - tot[t] > 0.5),
      ah = hasAh ? ahv : [];
    const W = 340,
      Hh = 170,
      pad = 10,
      min = Math.min(0, ...tot, ...rsv, ...ah),
      max = Math.max(1, ...tot, ...rsv, ...ah);
    const x = (t) => pad + (t / T) * (W - 2 * pad),
      y = (v) => Hh - 24 - ((v - min) / (max - min || 1)) * (Hh - 44);
    const path = (arr) => {
      let d = '';
      const st = Math.max(1, Math.ceil(T / 160));
      for (let t = 0; t <= T; t += st) d += (d ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(arr[t]).toFixed(1);
      return d + 'L' + x(T).toFixed(1) + ' ' + y(arr[T]).toFixed(1);
    };
    const ys = T <= 60 ? 1 : T <= 120 ? 2 : 5;
    const ticks = [];
    for (let yr = 0; yr * 12 <= T; yr += ys) ticks.push([x(yr * 12), yr ? yr + 'y' : 'Now']);
    const mm0 =
      f.kpis.minLiquidMonth <= T
        ? `<circle class="lowpt" cx="${x(f.kpis.minLiquidMonth)}" cy="${y(tot[f.kpis.minLiquidMonth])}" r="5"><title>Lowest cash: ${mond(f.kpis.minLiquidMonth)}</title></circle>`
        : '';
    return `<div class="chartwrap"><svg class="nw" data-testid="cash-chart" viewBox="0 0 ${W} ${Hh}" data-w="${W}" data-h="${Hh}" data-pad="${pad}" data-t="${T}" data-min="${min}" data-max="${max}" data-nw="${tot.map((v) => Math.round(v)).join(',')}" data-cf="${f.series.net.slice(0, T + 1).map((v) => Math.round(v)).join(',')}" data-cflbl="Left over" ${hasAh ? `data-ah="${ah.map((v) => Math.round(v)).join(',')}"` : ''} data-ev="" role="img" aria-label="Your cash over time. Lowest point ${$f(f.kpis.minLiquid)} ${f.kpis.minLiquidMonth <= 0 ? 'today' : 'in ' + mond(f.kpis.minLiquidMonth)}.${hasAh ? ' Upper line: your cash plus extra loan payments, ' + $f(ah[T]) + ' at the end.' : ''} Hover or drag to read values.">
      <line class="ax" x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}"/><path class="rs" d="${path(rsv)}"/>${hasAh ? `<path class="ahd" data-testid="cash-ahead-line" d="${path(ah)}"/>` : ''}<path class="ln" d="${path(tot)}"/>${mm0}
      <line class="xh" id="nwx" y1="14" y2="${Hh - 24}" x1="0" x2="0" visibility="hidden"/><circle class="hv" id="nwd" r="5.5" cx="0" cy="0" visibility="hidden"/><rect class="hit" x="0" y="0" width="${W}" height="${Hh}"/></svg>
      ${axLabels(W, Hh, pad, ticks, max, min, y(min))}<div class="tip" id="nwtip" hidden></div></div><p class="note" data-testid="cash-legend">Solid line: your cash. Dashed line: the reserve you want to keep.${hasAh ? ' Thin upper line: your cash plus the extra payments made on your loans so far.' : ''} Hover to read the money left over each month.</p>`;
  }
  function finances() {
    if (!S.p) S.p = E.samplePersonal();
    const real = UI.finView === 'real',
      SF = real ? SR() : SP(); /* SEP1: each view runs the plan and finance on its own portfolio's copy; S is never changed */
    const topbar = '<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Finances</h2></div>',
      finToggle = `<div class="seg" role="radiogroup" aria-label="Finances view" data-testid="fin-view">${[
        ['plan', 'Planned'],
        ['real', 'Real'],
      ]
        .map(
          ([k, l]) =>
            `<button type="button" role="radio" data-finview="${k}" class="${real === (k === 'real') ? 'on' : ''}" aria-checked="${real === (k === 'real')}" data-testid="finview-${k}">${l}</button>`,
        )
        .join('')}</div><p class="note" data-testid="fin-view-note">${real ? 'Only what you own, no planned buys.' : 'Only your planned buys.' + (S.houses.some((h) => h.status === 'owned') ? ' What you own is on Real; its loans and rent count in the lender checks.' : '')}</p>`;
    if (real && !SF.houses.length)
      return `${topbar}${finToggle}<section class="card realempty" data-testid="real-empty"><b data-testid="bought-empty">Nothing bought yet</b><p class="note">Add a property or business you own to track its loan, line of credit and payoff.</p><button class="btn" data-add-owned data-testid="add-owned" aria-label="Add something you already own">+ Add owned</button></section>`;
    const pl = PLANX(SF),
      f = E.finance(SF, pl),
      p = S.p,
      g = S.g,
      k = f.kpis,
      R = f.series,
      vS =
        pl.worst.dti > g.dti && f.status === 'tight'
          ? 'no'
          : f.status; /* lenders who would decline = red, the same as the Checks on the Planned page */
    const icon = { ok: '✓', warn: '△', bad: '✗' };
    const listRow = (
      kind,
      it,
      label,
    ) => `<div class="lr" data-testid="${kind}-row"><input class="t2" data-p="${kind === 'pl' ? 'o' : 'c'}.${it.id}.name" type="text" value="${esc(it.name)}" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" aria-label="${label} name">
      ${field('Amount', (kind === 'pl' ? 'o' : 'c') + '.' + it.id + '.amount', grp(it.amount), { pre: '$' })}${field('Happens in (months)', (kind === 'pl' ? 'o' : 'c') + '.' + it.id + '.month', it.month, { date: 1 })}
      ${ask === 'dp:' + kind + ':' + it.id ? confirmBox('Remove ' + esc(it.name || label) + '?', 'data-dp-yes="' + kind + ':' + it.id + '"', 'Yes, remove') : `<button class="rm" data-dp="${kind}:${it.id}" aria-label="Remove ${esc(it.name || label)}">Remove</button>`}</div>`;
    const jobs = p.jobs
      .map((j) => {
        const tp = E.taxPctFor(j),
          take = E.jobMonthly(j, 0) * (1 - tp / 100),
          more = UI.coll['jmo:' + j.id] === true,
          hourly = j.kind === 'hourly';
        return `<section class="card" data-testid="job-card"><input class="t2" data-p="j.${j.id}.name" type="text" value="${esc(j.name)}" autocorrect="on" autocapitalize="words" spellcheck="true" autocomplete="off" enterkeyhint="done" aria-label="Job name">
      <div class="seg" role="tablist" aria-label="How you are paid"><button data-jobkind="${j.id}:salary" class="${!hourly ? 'on' : ''}">Salary</button><button data-jobkind="${j.id}:hourly" class="${hourly ? 'on' : ''}" data-testid="kind-hourly">Hourly</button></div>
      ${hourly ? `${field('Hourly wage', `j.${j.id}.wage`, r(j.wage, 2), { pre: '$' })}${field('Hours / week', `j.${j.id}.hours`, r(j.hours, 0))}${field('Tips per hour (optional)', `j.${j.id}.tips`, r(j.tips, 2), { pre: '$' })}` : `${field('Gross pay / year', `j.${j.id}.gross`, grp(j.gross), { pre: '$' })}${field('Hours / week', `j.${j.id}.hours`, r(j.hours, 0))}`}
      ${ymField('Starts', `j.${j.id}.start`, j.start, { info: 'jobstartym' })}${ymField('Ends', `j.${j.id}.end`, j.end, { info: 'jobendym', phY: 'never', phM: 'mo' })}
      ${field('Ends in (months)', `j.${j.id}.end`, j.end === null ? '' : j.end, { ph: 'never', date: 1 })}
      <p class="note" data-testid="job-take">About ${$f(take)}/mo take-home${hourly ? ' (' + $f(j.gross) + '/yr before tax)' : ''}. Tax ${j.tax === null ? 'estimated at ' + r(tp, 1) + '%' : 'set to ' + r(j.tax, 1) + '%'}.</p>
      <button class="chip link morebtn" data-coll="jmo:${j.id}" aria-expanded="${more}">${more ? 'Fewer details ▾' : 'More details (optional) ▸'}</button>
      ${more ? `${hourly ? field('Weeks worked / year', `j.${j.id}.weeks`, r(j.weeks, 0)) : ''}${field('Yearly raise', `j.${j.id}.raise`, r(j.raise, 1), { suf: '%' })}${field('Tax rate (blank = estimate)', `j.${j.id}.tax`, j.tax === null ? '' : r(j.tax, 1), { suf: '%', ph: 'auto ' + r(tp, 1) })}${field('Starts in (months)', `j.${j.id}.start`, j.start, { date: 1 })}` : ''}
      ${ask === 'dp:job:' + j.id ? confirmBox('Remove ' + esc(j.name) + '?', 'data-dp-yes="job:' + j.id + '"', 'Yes, remove') : `<button class="rm" data-dp="job:${j.id}" aria-label="Remove ${esc(j.name)}">Remove job</button>`}</section>`;
      })
      .join('');
    /* when a job ends, and when no job income is left while living costs go on */
    const jobWarns = (() => {
      const wb = (id, txt) => `<div class="warnbox" role="status" data-testid="job-warning" data-w="${id}">⚠ ${txt}</div>`,
        out = [];
      p.jobs
        .filter((j) => j.end !== null && j.end !== undefined)
        .sort((a, b) => a.end - b.end)
        .forEach((j) => {
          const take = E.jobMonthly(j, Math.max(0, j.end - 1)) * (1 - E.taxPctFor(j) / 100);
          out.push(
            wb(
              'end:' + j.id,
              `<b>${esc(j.name)}</b> ${j.end <= 0 ? 'has ended' : 'ends ' + dtm(j.end) + ' (' + mAgo(j.end) + ')'}. Its pay, about ${$f(take)}/mo take-home, ${j.end <= 0 ? 'no longer counts' : 'stops counting then'}.`,
            ),
          );
        });
      const costs = (p.living || 0) + (g.otherDebt || 0);
      if (p.jobs.length && costs > 0) {
        const T = 600;
        let t0 = -1;
        for (let t = 0; t <= T; t++)
          if (E.jobsGross(S, t) <= 0) {
            t0 = t;
            break;
          }
        if (t0 >= 0) {
          let t1 = -1;
          for (let t = t0 + 1; t <= T; t++)
            if (E.jobsGross(S, t) > 0) {
              t1 = t;
              break;
            }
          out.push(
            wb(
              'none',
              `No job income ${t0 <= 0 ? 'now' : 'from ' + dtm(t0)}${t1 < 0 ? '' : ' until ' + dtm(t1)}, but your living costs and debts (${$f(costs)}/mo) go on. Rent and business income, or your savings, have to cover them.`,
            ),
          );
        }
      }
      return out.join('');
    })();
    const row = (label, v, cls, bold) =>
      `<tr class="${bold ? 'tot' : ''}"><td>${label}</td><td>${cls ? '<span class="' + cls + '">' : ''}${bold ? '<b>' + $s(v) + '</b>' : $s(v)}${cls ? '</span>' : ''}</td></tr>`;
    /* The step names are drawn from data-l by CSS (::before), not written as text: the picture is role=img with an aria-label that carries them, and the table below is the only place these labels exist as text. */
    /* D4-11: the same seven numbers as the table below, drawn as steps (a waterfall): each bar starts where the one above stopped, the last bar is what is left over each month. The table is its text alternative. Display only: every number is a k.* value the table already shows. */
    const ymSteps = (() => {
      const st = [['Take-home pay', k.takeHome], ['Portfolio cash flow', k.portfolioAfterTax], ['Managers (not you)', -k.managerCost0], ['Extra payments', -k.extra], ['Living costs', -k.living], ['Other debts', -k.debts]];
      if (k.vehicles > 0.5) st.push(['Vehicles', -k.vehicles]);
      let run = 0;
      const rows = st.map(([lb, v]) => { const a = run; run += v; return { lb, v, a, b: run }; });
      const all = [0, ...rows.flatMap((x) => [x.a, x.b])],
        lo = Math.min.apply(null, all),
        hi = Math.max.apply(null, all),
        span = hi - lo || 1,
        X = (n) => ((n - lo) / span) * 100,
        bar = (a, b, cls) => `<span class="ymtr"><i class="ymz" style="left:${X(0).toFixed(2)}%"></i><i class="ymb ${cls}" style="left:${X(Math.min(a, b)).toFixed(2)}%;width:${Math.max(0.8, Math.abs(X(b) - X(a))).toFixed(2)}%"></i></span>`,
        line = (lb, v, a, b, cls, tot) => `<div class="yms${tot ? ' tot' : ''}" data-testid="ym-step" data-v="${Math.round(v)}"><span class="ymh"><span class="yml" data-l="${esc(lb)}"></span><b class="${cls === 'neg' || (tot && v < 0) ? 'bad' : ''}">${$s(v)}</b></span>${bar(a, b, tot ? (v < 0 ? 'neg tot' : 'tot') : cls)}</div>`;
      const alt = rows.map((x) => x.lb + ' ' + $s(x.v)).join(', ') + '; left over each month ' + $s(run);
      return `<div class="ymsteps" data-testid="ym-steps" role="img" aria-label="${esc('Your month as steps: ' + alt + '. The table below has the same numbers.')}">${rows.map((x) => line(x.lb, x.v, x.a, x.b, x.v < -0.5 ? 'neg' : 'pos', false)).join('')}${line('Left over each month', run, 0, run, '', true)}</div><p class="note" data-testid="ym-est">Estimates for planning. Nothing here is charged or paid by the app.</p>`;
    })();
    const picture = `${ymSteps}<table class="cmp" data-testid="monthly-picture"><tbody>
      ${row('Your take-home pay', k.takeHome)}${row('Portfolio cash flow', k.portfolioAfterTax, cfc(k.portfolioAfterTax))}${row('Managers (not you)', -k.managerCost0)}${row('Extra payments', -k.extra)}${row('Living costs', -k.living)}${row('Other debts', -k.debts)}${k.vehicles > 0.5 ? row('Vehicles', -k.vehicles) : ''}${row('Left over each month', k.net0, k.net0 < 0 ? 'bad' : '', true)}</tbody></table>`;
    /* where your job money goes: pay minus living costs, other debts and your extra payments is the job surplus; it is split across the assets (the trust while something is waiting, then the loans equally) and never takes your cash below the cushion */
    const jobNote = (() => {
      if (!p.jobs.length || !(R.income[0] > 0))
        return '<p class="note" data-testid="job-split">You have no job income right now, so no job money is split between your assets.</p>';
      const js = k.jobSurplus0,
        waiting = SF.houses.some((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id])),
        nLoans = SF.houses.filter((h) => h.status === 'owned' && pl.balAt(h.id, 0) > 0.005).length,
        nPool = pl.poolAt(0).n;
      if (g.autoPay === false)
        return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, ${$f(js)}/mo is left after living costs. Automatic payments are switched off in Settings, so it stays in your cash.</p>`;
      const tail = (p.emergencyMonths || 0) > 0 ? ' Your cash never drops below the cushion you set because of it.' : '',
        cush = k.reserveTarget0,
        cash0 = +p.cash || 0;
      const body =
        js <= 0.5
          ? 'Nothing is left after living costs, other debts and your extra payments, so nothing is split.'
          : cash0 < cush - 0.5
            ? `Your cash (${$f(cash0)}) is below the ${p.emergencyMonths}-month cushion you set (${$f(cush)}), so the job money first rebuilds the cushion` +
              (k.jobSplit0 > 0.5
                ? ` and only ${$f(k.jobSplit0)}/mo is split now.`
                : ', so nothing is split yet.')
            : k.jobSplit0 < js - 0.5 && (waiting || !real)
              ? 'The plan assumes it stays in your cash for now: it builds up toward the first purchase, which is paid from your savings (above any cushion you set) plus this money. It is split across the trust and the loans once nothing is waiting on it.' +
                tail
              : waiting
                ? `The plan assumes it goes to the trust's pool, which holds ${nPool} of your ${SF.houses.length} asset${SF.houses.length === 1 ? '' : 's'} today (it grows as each planned asset is bought): first it pays down the trust's line of credit, then it builds cash for the next planned purchase. After the last purchase it is split equally across the loans of ${nLoans || 'your'} asset${nLoans === 1 ? '' : 's'}.` +
                  tail
                : `The plan assumes it is split equally across ${nLoans} asset${nLoans === 1 ? '' : 's'} with a loan, as extra payments.` +
                  tail;
      if (js > 0.5 && cash0 >= cush - 0.5 && waiting) /* F2 */
        return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Until the first buy, the plan adds this <b>${$s(js)}</b> a month to your cash. After that it goes to the trust and the loans${(p.emergencyMonths || 0) > 0 ? ', never below your cushion' : ''}.</p>`;
      return `<p class="note" data-testid="job-split" data-v="${Math.round(js)}">Of your job income, <b>${$f(js)}/mo</b> is left after living costs, other debts and extra payments. With the portfolio's after-tax cash flow (less managers) that is the <b>${$s(k.net0)}</b> left over each month in the table above. ${body}</p>`;
    })();
    /* FIN-NOW1 (Austin: "Why is there no positive portfolio cash flow when the asset I have is plus 350"): the table above is THIS month, so a planned home is not in it until it is bought. One line says when the first planned buy starts paying and what it adds: that asset's cash flow in its buy month from the plan (rent after costs, loan payment and any line interest, before tax), in the page's dollars. Planned view only; nothing planned = no line. */
    const nextBuy = (() => {
      if (real) return '';
      const pls = SF.houses.filter((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id])).sort((a, b) => pl.purchase[a.id] - pl.purchase[b.id]);
      if (!pls.length) return '';
      const h = pls[0],
        m = Math.max(0, Math.round(pl.purchase[h.id])),
        a = pl.assetsAt(m).find((x) => x.id === h.id);
      if (!a) return '';
      const kind = (h.type || 'house') === 'house' ? 'home' : 'asset',
        who = (pls.length > 1 ? 'Your first planned ' : 'Your planned ') + kind + (h.addr ? ' (' + esc(h.addr) + ')' : ''),
        amt = '<b>' + $s(a.cf) + '/mo</b>';
      return `<p class="note" data-testid="fin-next-buy" data-m="${m}" data-v="${Math.round(a.cf)}">${
        m <= 0
          ? `${who} is bought this month, so its ${amt} is already in the table above (before tax, ${UNIT()}).`
          : `${who} starts paying in ${dtm(m)}, ${a.cf >= 0 ? 'adding' : 'changing it by'} ${amt} (before tax, ${UNIT()}).`
      }</p>`;
    })();
    /* E-RV7-6: the month-now table is this month: the homes you own today plus any planned asset the plan buys this month (month 0), so the heading is 'Right now' and this line says which homes are in it */
    const nowSub = (() => {
      const names = (l) => (l.length > 3 ? l.slice(0, 3).map((h) => esc(h.addr || 'Asset')).join(', ') + ' and ' + (l.length - 3) + ' more' : l.map((h) => esc(h.addr || 'Asset')).join(', ')),
        own = SF.houses.filter((h) => h.status === 'owned'),
        now0 = real ? [] : SF.houses.filter((h) => h.status !== 'owned' && isFinite(pl.purchase[h.id]) && pl.purchase[h.id] <= 0);
      return `<p class="note" data-testid="fin-now-sub" data-own="${own.length}" data-now="${now0.length}">${own.length ? 'Owned today: ' + names(own) : !real && S.houses.some((h) => h.status === 'owned') ? 'What you own is on Real, not in this table' /* SEP1 */ : 'Nothing is owned today'}${now0.length ? '. Bought this month in the plan, so also in this table: ' + names(now0) : ''}.</p>`;
    })();
    /* D4-6: red cash flow jumps = the months the engine (E.cashFlowJumps) says the monthly left-over drops sharply from the month before; shown in red with the plain reason */
    const cfJumpsCard = () => {
      const js = E.cashFlowJumps(SF, pl, f),
        top = js.slice().sort((a, b) => b.drop - a.drop).slice(0, E.CF_JUMP.max).sort((a, b) => a.month - b.month),
        rule = `A drop of at least ${E.CF_JUMP.pct}% and ${$f(E.CF_JUMP.min)} a month from one month to the next.`;
      return `<div class="sec">Cash flow drops${infoBtn('cfjump')}</div><section class="card" data-testid="cf-jumps" data-n="${js.length}">${
        js.length
          ? top.map((j) => `<div class="cfj" data-testid="cf-jump" data-month="${j.month}"><span class="cfjh"><span>${cap(mond(j.month))}</span><b class="bad">${$s(-j.drop)}/mo</b></span><span class="note">${esc(cap(j.why))}. Cash flow goes from ${$s(j.from)} to ${$s(j.to)} a month (down ${Math.round(j.pct)}%).</span></div>`).join('') + (js.length > top.length ? `<p class="note">Showing the ${top.length} biggest of ${js.length}.</p>` : '')
          : `<p class="note" data-testid="cf-jump-none">No sharp drops: your monthly cash flow never falls ${E.CF_JUMP.pct}% or more from one month to the next.</p>`
      }<p class="note">${rule}</p></section>`;
    };
    const taxEff = R.taxable[0] > 0 ? (R.portTax[0] / R.taxable[0]) * 100 : 0;
    const calls = f.calls
      .slice(0, 3)
      .map(
        (c) =>
          `<div class="drv"><span>${cap(mond(c.month))}${c.assets.length ? ' · ' + esc(c.assets.join(', ')) : ''}</span><span><b>${$f(c.amount)}</b></span></div>`,
      )
      .join('');
    /* CO1 hook: the "never bought" note under the chart belongs to the Planned view only; show it when !real */
    /* REFI1: Finances links to the Refinances page (refinances, cash-outs and line draws are the money moves the accounts feature will carry) */
    const refiLink = real ? '' : '<button class="card rflink" data-go="refi" data-testid="fin-refi-link"><span class="rfnm"><b>Refinances and borrowing</b><span class="note">Which loans get refinanced, how each down payment is paid for, and where that money goes.</span></span><span aria-hidden="true">›</span></button>';
    /* MONEY1: separate money accounts (records only), on both views because the accounts are real money, not part of either page's plan */
    const mnS = MLEDG.accounts.length ? MD.summary(MLEDG) : null;
    const moneyLink = `<button class="card rflink" data-go="money" data-testid="fin-money-link"><span class="rfnm"><b>Money accounts</b><span class="note">${mnS ? mn$(mnS.total) + ' across ' + mnS.open + ' account' + (mnS.open === 1 ? '' : 's') + '. Record money you move between them.' : 'Keep Personal, Trust and Business apart and record the money you move between them.'}</span></span><span aria-hidden="true">›</span></button>`;
    /* E-FIN2-2 (Austin: "the graph shows no job income and nothing from the portfolio"): after a buy the money left over each month goes to extra loan payments, so the cash line is flat; this line says so with the plan's own numbers (f.series.toLoans, page dollars) */
    const loansNote = (() => {
      const tl = R.toLoans || [],
        t1 = tl.findIndex((v) => v > 0.5);
      if (t1 < 0) return '';
      const t2 = Math.min(k.planEnd.month, t1 + 11) + 1,
        yr = tl.slice(t1, t2).reduce((a, b) => a + b, 0),
        jb = (R.toLoansJob || []).slice(t1, t2).reduce((a, b) => a + b, 0),
        src = jb > 0.5 && yr - jb > 0.5 ? 'your job money and the rental profit' : jb > 0.5 ? 'your job money' : 'the rental profit'; /* E-RV7-13: name only the money that actually pays the loans */
      return `<p class="note" data-testid="fin-loans-note" data-m="${t1}" data-v="${Math.round(yr)}">From ${mond(t1)}, the money left over each month (${src}) goes to extra payments on your loans, so your cash stays about flat while your debt falls: ${$f(yr)} extra paid off in the first year (${UNIT()}). You can switch this off in Settings, under Paying loans down.</p>`;
    })();
    /* E-FIN2-1 (Austin's living costs were still the sample $3,600 the app starts with): when that sample amount is why you spend more than you earn, say so */
    const sampleLiving = E.samplePersonal().living,
      sampleWarn =
        k.net0 < -0.5 && +p.living === sampleLiving
          ? `<div class="warnbox" role="status" data-testid="fin-sample-living">⚠ Living costs are ${$f(sampleLiving)} a month, the sample amount the app starts with. If yours are different, type them under Your cash and expenses: with ${$f(sampleLiving)} you spend ${$f(-k.net0)} a month more than you bring in.</div>`
          : '';
    const dateWarns = real || !f.feas || !f.feas.assets ? '' : Object.values(f.feas.assets).map((a) => dateWarnBox(a, 'fin-date-warn', a.addr || 'Asset')).join(''); /* E-DATE1-10 */
    return `${topbar}${finToggle}${issuesBox()}${sampleWarn}${dateWarns}${refiLink}${moneyLink}
    <section class="card vcard ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-card"><div class="vrow" style="cursor:default"><span class="vchip ${f.feas && f.feas.none ? 'yes' : vS}" data-testid="verdict-chip">${f.feas && f.feas.none ? (real ? 'Owned only' : 'Nothing planned') : VL[vS]}</span><b data-testid="verdict-headline">${!(f.feas && f.feas.none) && vS === f.status && /^Yes\.\s/.test(f.headline) ? '' + esc(f.headline.replace(/^Yes\.\s*/, '')) + '' : esc(f.feas && f.feas.none ? (real ? 'Only what you own is counted here.' : 'Nothing planned yet. Add an asset to see whether you can afford it.') : vS !== f.status ? 'Not yet. Lenders may decline a loan around ' + mond(pl.worst.month) + '.' : f.headline)}</b></div>
      ${
        f.feas && f.feas.none
          ? ''
          : f.reasons
              .filter((x) => x.sev !== 'ok')
              .map((x0) => {
                const x =
                  vS !== f.status && /^Lenders may decline/.test(x0.text)
                    ? Object.assign({}, x0, { sev: 'bad' })
                    : x0;
                return `<div class="rsn ${x.sev}"><span aria-hidden="true">${icon[x.sev]}</span><span>${esc(x.text)}</span></div>`;
              })
              .join('')
      }
      ${
        !(f.feas && f.feas.none) && f.reasons.some((x) => x.sev === 'ok')
          ? `<div class="rsn ok" data-testid="reasons-ok"><span aria-hidden="true">✓</span><span>Looks fine: ${esc(
              f.reasons
                .filter((x) => x.sev === 'ok')
                .map((x) => x.short || x.text)
                .join(' · '),
            )}</span></div>`
          : ''
      }
      ${(() => {
        const jm = E.jobMoney(SF, pl);
        return jm.over || jm.shortMonths > 0
          ? `<div class="rsn warn" data-testid="jobmoney-shortfall"><span aria-hidden="true">!</span><span>Job money you set for your homes: ${$f(jm.assigned)} a month, but your job leaves ${$f(jm.surplus0)} after living costs${jm.shortMonths ? ', so ' + jm.shortMonths + ' month' + (jm.shortMonths === 1 ? '' : 's') + ' of the plan cannot pay the full amount' : ''}. Lower an amount on a home page or raise your pay.</span></div>`
          : '';
      })()}
      ${!(f.feas && f.feas.none) && f.fixes.length ? `<div class="fixes" data-testid="fixes"><b>What would fix it</b><ul>${f.fixes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</section>
    <div class="sec" data-testid="fin-now-head">Right now</div><section class="card">${nowSub}${picture}${nextBuy}${jobNote}
    ${(() => {
      const later = pl.extraLater,
        pe = k.planEnd;
      return `${later > 0.5 ? `<p class="note">Plus ${$f(later)}/mo of extra payments on assets you have not bought yet.</p>` : ''}
    <div data-testid="finances-sync" style="border-top:2px solid var(--line);margin-top:8px;padding-top:6px"><b>At plan end (${dateAt(pe.month).getFullYear()})</b><div class="f"><span class="lb">Before tax</span><b data-testid="sync-cf">${$s(pe.cfBefore)}</b></div><div class="f"><span class="lb">After tax</span><b>${$s(pe.cfAfter)}</b></div><div class="f"><span class="lb">Left over each month</span><b>${$s(pe.net)}</b></div>
    </div>`;
    })()}</section>
    ${cfJumpsCard()}
    ${colSec('fin-inc', 'Your income', p.jobs.length + (p.jobs.length === 1 ? ' job' : ' jobs') + ' · ' + $f(p.jobs.reduce((s0, j) => s0 + E.jobMonthly(j, 0) * (1 - E.taxPctFor(j) / 100), 0)) + '/mo', `${jobs}${jobWarns}<button class="addrow cardbtn" data-addjob="salary" data-testid="add-job">+ Add a salaried job</button><button class="addrow cardbtn" data-addjob="hourly" data-testid="add-hourly-job">+ Add an hourly job (wage and tips)</button>`, true)}
    ${colSec('fin-cash', 'Your cash and expenses', $f(p.cash) + ' saved · living ' + $f(p.living) + '/mo', `<section class="card">${field('Savings you have now', 'p.cash', grp(p.cash), { pre: '$' })}${field('Cash interest', 'p.cashApy', r(p.cashApy, 2), { suf: '%' })}${field('Cash cushion (months)', 'p.emergencyMonths', r(p.emergencyMonths, 1))}${field('Living costs / month', 'p.living', grp(p.living), { pre: '$' })}${field('Your own rent or mortgage / month', 'p.housing', grp(p.housing), { pre: '$' })}<p class="note">Already part of living costs.</p>${field('Cost increases / year', 'p.inflation', r(p.inflation, 1), { suf: '%' })}${field('Other debts / month', 'g.otherDebt', grp(g.otherDebt), { pre: '$' })}</section>`, true)}
    <div class="sec">Cash over time</div><section class="card" data-testid="cash-card">${finChart(f)}
      <div class="f"><span class="lb">Lowest cash</span><b data-testid="lowest-cash">${$f(k.minLiquid)} · ${mond(k.minLiquidMonth)}</b></div>
      <div class="f stack"><span class="lb">Months you could last if your job income stops</span><b>${isFinite(k.minRunway) ? r(k.minRunway, 1) : 'No limit — your other income covers it'}</b></div>
      <p class="note" data-testid="funding-line">Estimated cash the plan needs from outside the trust: ${$f(pl.outsideTotal)} over the plan, for down payments the trust cannot cover.${k.capitalTotal > 0 ? ` Partners and investors you listed cover ${$f(Math.min(k.totalOutside, k.capitalTotal))}.` : ''}</p>
      ${loansNote}${calls ? `<p class="note" style="margin-top:8px">Largest one-time cash needs (estimate)</p>${calls}` : ''}</section>
    ${colSec(
      'fin-tax',
      'Taxes',
      p.portfolioTaxPct === null && p.salesTaxPct === null ? 'worked out' : 'you set',
      `<section class="card" data-testid="tax-card">${field('Tax on portfolio income (blank = worked out)', 'p.portfolioTaxPct', p.portfolioTaxPct === null ? '' : r(p.portfolioTaxPct, 1), { suf: '%', ph: 'auto ' + r(taxEff, 1), info: 'portfoliotax' })}${field('Tax on gains when you sell (blank = worked out)', 'p.salesTaxPct', p.salesTaxPct === null ? '' : r(p.salesTaxPct, 1), { suf: '%', ph: 'auto', info: 'salestax' })}${field('State income tax', 'p.statePct', r(p.statePct, 1), { suf: '%' })}${field('Land share of a property purchase', 'p.landPct', r(p.landPct, 0), { suf: '%' })}${field('Goodwill share of a business price', 'p.bizIntPct', r(p.bizIntPct, 0), { suf: '%' })}
      <div class="f"><span class="lb">Depreciation now (per month)</span><b data-testid="tax-dep">${$f(R.dep[0])}</b></div><div class="f"><span class="lb">Taxable portfolio profit now (per month)</span><b data-testid="tax-taxable">${$s(R.taxable[0])}</b></div><div class="f"><span class="lb">Income tax on it now (per month)</span><b data-testid="tax-now">${$f(R.portTax[0])}</b></div>
      <div class="f"><span class="lb">Income tax at plan end (per month)</span><b data-testid="tax-end">${$f(k.planEnd.tax)}</b> </div>
      ${
        Object.keys(f.saleInfo).length
          ? `<p class="note" data-testid="sale-taxes">Sales in this plan: ${Object.keys(f.saleInfo)
              .map(
                (id) =>
                  esc(H(id).addr) +
                  ' ' +
                  $c(f.saleInfo[id].tax) +
                  ' tax (' +
                  r(f.saleInfo[id].rate, 0) +
                  '% of gain)',
              )
              .join('; ')}.</p>`
          : ''
      }
      <p class="note">Worked out: profit = net operating income - loan interest - depreciation. Homes are written off over 27.5 years and commercial buildings over 39 (land excluded); a business price is split into goodwill (15 years) and equipment (7 years). Tax is the extra federal tax your wages plus this profit owe (2026 single brackets), plus 3.8% on rental profit above $200,000 of income. A loss pays no tax. Sales: long-term gains 0/15/20%, depreciation on buildings taxed up to 25%, business depreciation as ordinary income, 3.8% on property gains above $200,000. Short holds are ordinary income. Type a rate to use your own flat rate instead.</p></section>`,
      true,
    )}
    ${colSec('fin-time', 'Time and managers', p.operating + ' run by you', `<section class="card">${field('Businesses you run yourself', 'p.operating', p.operating)}${field('Hours / week each takes', 'p.bizHours', r(p.bizHours, 0))}${field('Manager pay per other business / mo', 'p.gmMonthly', grp(p.gmMonthly), { pre: '$' })}<p class="note">A business profit figure assumes the owner does the work. Businesses beyond the ones you run need a paid manager.</p><p class="note" data-testid="gm-auto-note">Manager pay by business size${infoBtn('mgrsize')}: ${(p.gmAuto === true) ? 'on. A business with no percent of its own pays a share of its revenue that is larger for small businesses and smaller for big ones.' : 'off. Each business with no percent of its own pays the flat amount above.'}</p><button type="button" class="btn plain" data-mf-gmauto="${p.gmAuto === true ? 0 : 1}" data-testid="gm-auto-toggle">${p.gmAuto === true ? 'Use the flat amount' : 'Pay by business size'}</button>${mfFinCard()}</section>`, true)}
    ${colSec('fin-planned', 'Money going out', p.planned.length ? p.planned.length + ' planned' : 'none planned', `<section class="card"><div class="subh"><h3>Planned one-time expenses</h3>${infoBtn('planned')}</div>${p.planned.length ? p.planned.map((it) => listRow('pl', it, 'Expense')).join('') : ''}<button class="addrow" data-addplanned data-testid="add-planned">+ Add an expense</button></section>`, true)}
    ${colSec('fin-capital', 'Money coming in', p.capital.length ? p.capital.length + ' lined up' : 'none lined up', `<section class="card"><div class="subh"><h3>Outside capital you have lined up</h3>${infoBtn('capital')}</div>${p.capital.length ? p.capital.map((it) => listRow('cap', it, 'Capital')).join('') : ''}<button class="addrow" data-addcap data-testid="add-capital">+ Add capital</button></section>`, true)}`;
  }

