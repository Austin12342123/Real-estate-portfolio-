  /* ---------- sample portfolios: loading one never loses the current plan ---------- */
  const SCN = [
    {
      k: 'reset',
      test: 'load-realistic',
      title: 'Realistic sample',
      name: 'realistic sample',
      sub: 'A few assets already bought; market-checked prices and loans',
      seed: () => E.seed(),
      what: 'It keeps a few assets already bought, to show the Real page.',
    },
    {
      k: 'stretch',
      test: 'load-stretch',
      title: 'Stretch: 607 Siena Way',
      name: 'stretch scenario (607 Siena Way)',
      sub: 'Stretch scenario: buys 607 Siena Way, Bel Air ($135M) in month 170',
      seed: () => E.seedStretch(),
      what: 'It buys 607 Siena Way, Bel Air, for $135M in month 170 and needs 21-25% yearly business growth.',
    },
    {
      k: 'big',
      test: 'load-big',
      title: '$120M scenario',
      name: '$120M scenario',
      sub: 'The trust buys a $35M waterfront estate in month 200',
      seed: () => E.seedBig(),
      what: 'The trust buys a $35M waterfront estate in month 200.',
    },
    {
      k: 'stradella',
      test: 'load-stradella',
      title: '$38.7M house scenario',
      name: '$38.7M house scenario',
      sub: 'Buys 900 Stradella Rd for cash in month 200',
      seed: () => E.seedStradella(),
      what: 'It buys 900 Stradella Rd for cash in month 200.',
    },
  ];
  const scnConfirm = (sc) => {
    let ny = null;
    try {
      ny = sc.seed().g.planYears;
    } catch (e) {}
    const cy = S.g.planYears;
    return (
      'Load the ' +
      esc(sc.name) +
      '? ' +
      (S.houses.length
        ? 'Your current plan (' +
          S.houses.length +
          ' asset' +
          (S.houses.length === 1 ? '' : 's') +
          ') is kept in Saved first, and Undo brings it back. '
        : '') +
      (ny && ny !== cy
        ? 'The projection length changes from ' + cy + ' to ' + ny + (ny === 1 ? ' year. ' : ' years. ')
        : '') +
      esc(sc.what)
    );
  };
  const planCount = () => S.houses.filter((h) => h.status !== 'owned').length;
  const clearBox = () => {
    const n = planCount();
    return n
      ? confirmBox(
          'Remove all ' +
            n +
            ' planned asset' +
            (n === 1 ? '' : 's') +
            '? ' +
            (S.houses.length > n
              ? S.houses.length -
                n +
                ' bought asset' +
                (S.houses.length - n === 1 ? ' stays' : 's stay') +
                '. '
              : '') +
            'Your current portfolio is kept in Saved first, and Undo brings it back.',
          'data-clear-yes data-testid="clear-plan-confirm"',
          'Yes, remove all',
        )
      : '<div class="confirm" role="status"><p>There are no planned assets to remove.</p><button class="btn plain" data-ask-cancel>OK</button></div>';
  };
  function clearPlanned() {
    ask = null;
    const n = planCount();
    if (!n) {
      render();
      return;
    }
    safeCopy('before removing all planned assets');
    logEv('clear-planned', 'removed ' + n + ' planned assets');
    const snap = JSON.stringify(S);
    let sid = null;
    if (SAVED.length < MAXSAVED) {
      const rec = {
        id: newSid(),
        name: ('Portfolio ' + portNo() + ' (before removing planned assets)').slice(0, 60),
        ts: Date.now(),
        state: JSON.parse(snap),
      };
      SAVED.unshift(rec);
      if (saveSaved()) sid = rec.id;
      else SAVED.shift();
    }
    setUndo({
      text:
        'Removed ' +
        n +
        ' planned asset' +
        (n === 1 ? '' : 's') +
        '. ' +
        (sid
          ? 'The earlier portfolio is kept in Saved.'
          : 'It could not be filed in Saved, but Undo brings it back.'),
      label: 'planned assets',
      snap,
      sid,
    });
    S.houses
      .filter((h) => h.status !== 'owned')
      .forEach((h) => {
        S = E.without(S, h.id);
      });
    E.relink(S);
    selId = null;
    prev = {};
    save();
    goto('');
    render();
  }
  function loadScenario(sc) {
    ask = null;
    safeCopy('before loading a sample portfolio');
    logEv('scenario', 'loaded the ' + sc.k + ' sample');
    const snap = JSON.stringify(S);
    let sid = null;
    if (S.houses.length && SAVED.length < MAXSAVED) {
      const rec = {
        id: newSid(),
        name: ('Portfolio ' + portNo() + ' (before ' + sc.title + ')').slice(0, 60),
        ts: Date.now(),
        state: JSON.parse(snap),
      };
      SAVED.unshift(rec);
      if (saveSaved()) sid = rec.id;
      else SAVED.shift();
    }
    setUndo({
      text:
        'Loaded the ' +
        sc.name +
        '. ' +
        (sid
          ? 'Your previous plan is kept in Saved.'
          : 'Your previous plan could not be filed in Saved, but Undo brings it back.'),
      label: 'previous plan',
      snap,
      sid,
    });
    S = sc.seed();
    S.v = DATA_V;
    fixOrder(S);
    selId = null;
    page = 'planned';
    prev = {};
    savedMsg = '';
    save();
    goto('');
    render();
    window.scrollTo(0, 0);
  }
  /* AL1: job money per owned asset (Paying loans down). Reads the same plan engine as the asset page (month 0); box = h.jobPay, empty = Auto. */
  function jobAllocUI(g) {
    if (g.autoPay === false) return '';
    const pl = PLAN(S),
      own = S.houses.filter((h) => h.status === 'owned'),
      waiting = S.houses.some((h) => h.status === 'planned'),
      avail = (pl.jobs && pl.jobs.avail && pl.jobs.avail[0]) || 0;
    if (!own.length) return '';
    let used = 0;
    const rows = own
      .map((h) => {
        const cf = pl.jobCfAt(h.id, 0),
          got = pl.jobGivenAt(h.id, 0),
          set = h.jobPay !== null && h.jobPay !== undefined,
          after = cf + got;
        used += got;
        return `<div data-testid="ja-row" data-id="${esc(h.id)}" style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">${field(h.name || h.id, 'h.' + h.id + '.jobPay', set ? grp(h.jobPay) : '', { pre: '$', ph: grp(Math.round(pl.jobWantAt(h.id, 0))) })}</div><b class="${after >= 0 ? 'ok' : 'bad'}" data-testid="ja-after" style="white-space:nowrap">${after >= 0 ? '+' : '-'}${$f(Math.abs(after))}/mo</b></div>`;
      })
      .join('');
    const short = (pl.jobs.short && pl.jobs.short[0]) || 0,
      left = Math.max(0, avail - used);
    return `<div class="f" style="border-top:0"><span class="lb">Job money to each asset</span><button class="chip" data-testid="ja-auto" data-jaauto="1">Auto</button></div>${rows}<p class="note" data-testid="ja-total" data-left="${Math.round(left)}">Your income left each month: <b>${$f(left)}</b> ${waiting ? "to the trust's line and cash" : 'split across your loans'}.</p>${short > 0.5 ? `<p class="note bad" data-testid="ja-short">Short ${$f(short)}/mo to reach +$50 on every asset</p>` : ''}`;
  }
  /* ---------- settings ---------- */
  function settings() {
    const g = S.g,
      F = (l, k, o) => field(l, 'g.' + k, o && o.pre === '$' ? grp(g[k]) : g[k], o);
    return `<div class="top"><button class="ic" data-go="" aria-label="Back">‹</button><h2>Settings</h2></div>
    <p class="note" style="margin:0 4px 6px">Defaults work for most people. Change them when you know your lender. You can type simple math in any number box, like 650*3.${infoBtn('calc')} Keyboard shortcuts${infoBtn('shortcuts')}</p>${issuesBox()}
    <div class="sec">Borrowing</div><section class="card">${F('Max loan vs value', 'cap', { suf: '%' })}${F('Max loan vs value (business)', 'capBiz', { suf: '%' })}${F('Appraisal cut', 'haircut', { suf: '%' })}${F('Closing costs', 'closing', { suf: '%' })}<p class="note" data-testid="closing-g-note">Used by homes with no loan picked (${S.houses.filter((x) => x.closingPct == null).length} use it). A home with a loan uses that loan's own closing %.</p>${F('Line of credit rate', 'hrate', { suf: '%' })}${F('Refinance rate', 'refiRate', { suf: '%' })}${field('Refinance term (years)', 'g.refiTermY', r(g.refiTerm / 12, 1), { info: 'refi' })}<p class="note">Appraisal cut: what lenders subtract from a home's value. Rent counted: the share of rent lenders accept as income.</p></section>
    ${colSec('set-pay', 'Paying loans down', g.autoPay === false ? 'off' : 'on', `<section class="card" data-testid="autopay-card"><div class="subh"><h3>Paying loans down</h3>${infoBtn('autopay')}</div><div class="f" style="border-top:0;min-height:36px"><span class="lb">Send profit and job money to loans</span></div><div class="seg" style="margin-top:0" role="tablist" aria-label="Send profit and job money to loans"><button data-autopay="on" class="${g.autoPay !== false ? 'on' : ''}" data-testid="autopay-on">On</button><button data-autopay="off" class="${g.autoPay === false ? 'on' : ''}" data-testid="autopay-off">Off</button></div>${jobAllocUI(g)}</section>`, true)}
    ${colSec('set-qual', 'Who helps you qualify', 'DTI limit ' + g.dti + '%', `<section class="card"><div class="subh"><h3>Who helps you qualify</h3>${infoBtn('qualifying')}</div>${F('Co-signer 1 / yr', 'p1', { pre: '$' })}${F('Co-signer 2 / yr', 'p2', { pre: '$' })}${F('Debt-to-income limit', 'dti', { suf: '%' })}${F('Rent counted', 'rentCount', { suf: '%' })}${F('Other monthly debts', 'otherDebt', { pre: '$' })}</section>`, true)}
    ${colSec('set-ops', 'Operating costs', 'vacancy ' + g.vac + '%', `<section class="card">${F('Vacancy', 'vac', { suf: '%' })}${F('Management (of rent)', 'mgmt', { suf: '%' })}${F('Repairs / yr', 'maint', { suf: '%' })}${F('Value growth / yr', 'appr', { suf: '%', wa: 1 })}${F('Projection length (years)', 'planYears', {})}${F('Months between purchases', 'gap', {})}<p class="note" data-testid="gap-help" style="margin:2px 0 6px">Applies only to homes you did not date. Two homes can still buy in the same month when, after buying, your cash (savings plus the trust's cash) covers this many months of everything the whole portfolio costs to carry: loan payments, tax, insurance, HOA, upkeep and management, before any rent. Otherwise the next home waits this many months after the one above it. Homes you gave a date never move.</p><div class="f stack"><span class="lb">DSCR basis${infoBtn('dscr')}</span><select class="loansel" data-dscrbasis aria-label="DSCR basis" data-testid="dscr-basis-sel"><option value="lender"${E.dscrBasisOf(S) === 'lender' ? ' selected' : ''}>Lender: rent / full payment (homes)</option><option value="noi"${E.dscrBasisOf(S) === 'noi' ? ' selected' : ''}>Income after costs / loan payment</option></select></div></section>`, true)}
    <div class="sec">Money view${infoBtn('units')}</div><section class="card" data-testid="unit-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Money view">${[
      ['today', "Today's money only"],
      ['future', 'Future money only'],
      ['todaySub', "Today's, with future below"],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-mv="${k}" class="${UI.moneyView === k ? 'on' : ''}" aria-checked="${UI.moneyView === k}" data-testid="mv-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><div class="f stack"><span class="lb">Future year</span><select class="loansel" data-fyear aria-label="Future year" data-testid="future-year">${Array.from({ length: Math.max(1, Math.round(g.planYears || 20)) }, (_, i) => i + 1)
      .map((n) => `<option value="${n}"${n === FY(S) ? ' selected' : ''}>${new Date().getFullYear() + n} (year ${n})</option>`)
      .join('')}</select></div><p class="note" data-testid="unit-help">Today's money: every figure at the end of the plan is divided by the cost increase of those years, so it reads in what money buys today. Future money: the same figures in the dollars of the year you pick, using the Cost increase per year you typed. Changing this changes no saved number. Prices of planned assets are today's prices; nothing is inflated.</p></section>
    <div class="sec">Display</div><section class="card" data-testid="theme-card"><div class="swgrid" role="radiogroup" aria-label="Theme">${THEMES.map(
      ([k, l, m]) =>
        `<button type="button" role="radio" class="sw thp-${k}${themeNow() === k ? ' on' : ''}" data-theme-pick="${k}" aria-checked="${themeNow() === k}" data-testid="theme-${k}"><b>${l}</b><span class="n">$12,345</span><span class="dots"><i></i><i></i><i></i><i></i></span><small>${m === 'dark' ? 'Dark' : 'Light'}</small></button>`,
    ).join('')}</div><p class="note">Looks only; no figure changes. Oxford is the default in light mode, Tech Noir in dark mode.</p></section>
    <div class="sec">Open the app on${infoBtn('openon')}</div><section class="card" data-testid="openon-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Open the app on">${[
      ['planned', 'Planned'],
      ['real', 'Real'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-openon="${k}" class="${UI.openOn === k ? 'on' : ''}" aria-checked="${UI.openOn === k}" data-testid="openon-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><p class="note">Planned is the default.</p></section>
    <div class="sec">Planned page opens with${infoBtn('startview')}</div><section class="card" data-testid="startview-card"><div class="seg" style="margin-top:0" role="radiogroup" aria-label="Planned page opens with">${[
      ['both', 'Timeline and net worth'],
      ['hide', 'Hidden'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" role="radio" data-startview="${k}" class="${UI.startView === k ? 'on' : ''}" aria-checked="${UI.startView === k}" data-testid="startview-${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div><p class="note">Timeline and net worth together is the default.</p></section>
    ${nwSettingsHtml()}
    ${vehSettings()}
    <details class="card" data-testid="model-notes" style="margin:0 0 8px;padding:10px 12px"><summary style="cursor:pointer;font-weight:600">How the numbers are built</summary><ul class="note" style="margin:8px 0 0 16px;padding:0">
      <li>The main screen has three pages. Planned is the plan and its math (net worth and cash flow at the end of the plan, every planned asset). Real is only what you have already bought: its totals are the sum of its rows. Saved holds copies of whole portfolios (assets, assumptions and finances) that you can open later; they are kept on this device and are part of the backup. Choose which page opens first at the top of this screen.</li>
      <li>Any number box accepts simple math: type 650*3 or (2000-300)/2 and the box shows the answer when you leave it. Every month number is counted from today (month 0), and the date it falls on is shown beside it.</li>
      <li>Figures for a future month are shown in today's dollars by default (choose Future dollars at the top of this screen): each is divided by the cost increase of those years (3% a year by default), so $1 reads as what $1 buys today. Prices of planned assets are today's prices; nothing is inflated. Inside the math, rents and values grow at each asset's growth rate, living costs and manager pay rise by the cost-increase rate, and loan payments stay fixed.</li>
      <li>Rent, profit and costs of each asset grow at that asset's growth rate, the same rate as its value. Property taxes are assumed to rise with value (some states cap this).</li>
      <li>Every asset sits in one trust and the trust borrows against all of it. Walking down the list, each planned asset is bought the first month the pool of everything before it (what you own today plus the planned assets above it) can pay its down payment, closing costs and improvements: the pool's borrowing room plus the cash it holds. Each asset adds room up to the max loan vs value (85% is the regulators' ceiling for real estate) less the appraisal cut, its own loan balance and other liens; a business is not backed by real estate, so it uses a separate, lower cap (50% by default, a conservative choice you can change). What the trust has already drawn on its line is subtracted. The pool's whole cash flow (income minus costs, loan payments and line interest, after the managers and taxes) goes first to paying the line down, which raises the room, then is held for the next purchase. Each asset's cash flow grows with its income, and extra payments still shorten loans and raise room. Move an asset up or down the list and the funding order changes with it. Savings are not counted; sale proceeds are held as cash. Planned assets are always funded in list order, so none is bought before one above it. Every time on screen is one clock: months from today.</li>
      <li>Where the money goes, in order: (1) the trust's pooled cash flow pays the line of credit down; (2) while a planned asset is waiting, the rest is held as cash for it; (3) once nothing is left to buy, each asset's profit pays down its own loan as an automatic extra payment (in proportion to the profit it earned), so its payoff comes sooner. Your job's take-home pay minus living costs, other debts and your extra payments is split the same way (equally across the loans at the end), and it never takes your cash below the cushion you set (none unless you type one under Finances). Both can be switched off under Paying loans down.</li>
      <li>Debt-to-income counts 75% of rent (minus the property's payment) plus your other debts and your own rent or mortgage (set in Finances). Banks also look at each asset's DSCR (income over loan payment): about 1.25 for bank loans, 1.15 for SBA.</li>
      <li>Taxes are worked out: profit = net operating income - loan interest - depreciation (27.5 / 39 years for buildings, 15 years for business goodwill, 7 for equipment), taxed at the extra rate your wages plus the profit owe, plus 3.8% where it applies. Sales pay capital-gains rates, up to 25% on depreciation taken, and 3.8% where it applies. State tax is 0 until you enter it. You can type your own flat rates. Closing costs are a percent of price. FHA insurance is charged on the falling loan balance.</li>
      <li>Interest-only and short loans come due: the balance left is refinanced at the refinance rate and term below, so payments and DSCR change after that month. Commercial tenants repay part of tax, insurance and CAM (NNN %), set on each commercial asset.</li>
      <li>Vacancy defaults to 7%, about the Census Bureau's rental vacancy rate. Business growth defaults to 4% a year, about the Federal Reserve's long-run nominal growth of the economy. Growth rates, management and repair costs are assumptions, not forecasts.</li></ul></details>
    ${colSec(
      'backup',
      'Backup and restore',
      'copy or restore',
      `<section class="card">
      ${notice ? `<div class="warnbox">${esc(notice)}</div>` : ''}
      <button class="btn plain" data-export data-testid="export">${exportOpen ? 'Hide backup' : 'Show backup to copy'}</button>
      ${exportOpen ? `<textarea readonly rows="5" id="bkout" aria-label="Backup data" data-testid="backup-text">${esc(backupJson())}</textarea><button class="btn plain" data-copybackup>Copy backup</button><p class="note" id="cbm">Save this text somewhere safe, such as a note or file. Paste it below to restore.</p>` : ''}
      <label class="btn plain filebtn">Restore from backup file<input type="file" accept="application/json,.json,text/plain" hidden id="imp" aria-label="Choose backup file" data-testid="import-file"></label>
      <textarea rows="2" id="bkin" aria-label="Or paste backup text" placeholder="…or paste backup text here">${esc(bkText)}</textarea><button class="btn plain" data-restore-text>Restore from pasted text</button>
      ${pendingImport ? confirmBox('Replace all current data with this backup?', 'data-import-yes', 'Yes, replace') : ''}
      <p class="note">${(() => {
        try {
          const t = localStorage.getItem('rep-v4-backup');
          return t
            ? 'Backup last shown: ' + new Date(+t).toLocaleDateString()
            : 'No backup yet. Copy one regularly.';
        } catch (e) {
          return '';
        }
      })()}</p></section>`,
      true,
    )}
    ${colSec(
      'samples',
      'Sample portfolios',
      'load a sample',
      `<section class="card" data-testid="samples-card">${SCN.map((sc) => (ask === sc.k ? confirmBox(scnConfirm(sc), 'data-' + sc.k + '-yes', 'Yes, load it') : `<button type="button" class="scn" data-${sc.k} data-testid="${sc.test}"><b>${sc.title}</b><span>${sc.sub}</span></button>`)).join('')}
      <p class="note">Loading one files your current plan in Saved first (as “Portfolio N (before …)”) and shows an Undo, so nothing is lost. The samples keep a few assets already bought, to show the Real page; your default plan starts with nothing bought. Every scenario is funded by the trust: an asset is bought when the pooled cash flow and borrowing room of the assets before it can pay for it. None of them needs outside money for the purchases.</p></section>`,
      true,
    )}
    ${ACCT.on ? acctSettingsHtml() : ''}
    ${D ? lazySec('safety', 'Safety copies', safeList().length + (safeList().length === 1 ? ' copy' : ' copies'), safetyCard, true) : ''}
    <button type="button" class="scn" data-go="learn" data-testid="learn-row"><b>Learn</b><span>Short lessons, key words and resources</span></button>
    ${D ? lazySec('report', 'Report a problem', 'copy a bug report', reportCard, true) : ''}`;
  }

