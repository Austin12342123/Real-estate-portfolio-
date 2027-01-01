  function normalize(S) {
    S.g = Object.assign({}, GDEF, S.g || {});
    S.g.autoPay = S.g.autoPay !== false;
    S.g.gap = isFinite(+S.g.gap) ? Math.max(0, Math.min(36, Math.round(+S.g.gap))) : GDEF.gap; /* months between purchases (additive: an old portfolio gets the default) */
    ['cap', 'capBiz', 'vac', 'refiRate', 'refiTerm'].forEach((k) => {
      if (!isFinite(+S.g[k])) S.g[k] = GDEF[k];
    });
    if (S.p) S.p = normalizePersonal(S.p);
    if (Array.isArray(S.added))
      S.added = S.added.filter((k, i, a) => typeof k === 'string' && a.indexOf(k) === i);
    else delete S.added; /* keys of ADDITIONS already applied to this portfolio */
    S.houses = (S.houses || [])
      .filter((h) => h && h.id)
      .map((h) => {
        const type = TYPES[h.type] ? h.type : 'house';
        const b = Object.assign(newAsset(type, undefined, { id: h.id }), h, { type });
        if (type === 'business') {
          if (!('revenue' in h)) b.revenue = null;
          if (!('margin' in h)) b.margin = null;
        }
        return b;
      }); /* an old business without revenue / margin keeps them empty (its revenue is shown as owner profit / margin; nothing is rewritten) */
    S.houses.forEach((h) => {
      [
        'price',
        'dp',
        'rate',
        'term',
        'extra',
        'rent',
        'tax',
        'ins',
        'hoa',
        'liens',
        'paid',
        'buyIn',
        'wait',
        'capex',
        'capexMonths',
        'arv',
        'liftIncome',
        'exitMonth',
        'exitLift',
        'sellCost',
        'mat',
        'nnn',
      ].forEach((k) => {
        if (!isFinite(+h[k])) h[k] = newAsset(h.type, undefined)[k];
        else h[k] = +h[k];
      });
      ['revenue', 'margin'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      if (h.margin !== null) h.margin = Math.min(100, h.margin);
      if (h.type !== 'business') {
        h.revenue = null;
        h.margin = null;
      }
      if (+h.liftValue > 0 && !(+h.arv > 0)) {
        /* old data stored a % lift: convert it to a dollar appraisal at completion */
        const gv = h.growth == null || !isFinite(+h.growth) ? S.g.appr : +h.growth;
        h.arv = Math.round(
          h.price * Math.pow(1 + gv / 100, (h.capexMonths || 0) / 12) * (1 + h.liftValue / 100),
        );
      }
      delete h.liftValue;
      if (!(h.arv > 0)) h.arv = 0;
      h.arvAuto = !!h.arvAuto && +h.arv > 0;
      h.gain =
        h.gain !== null && h.gain !== '' && h.gain !== undefined && isFinite(+h.gain)
          ? +h.gain
          : null; /* if set, the appraisal follows price + rehab + gain */
      h.kind = h.type === 'house' && h.kind === 'multi' ? 'multi' : 'single';
      h.units = h.kind === 'multi' ? Math.min(500, Math.max(2, Math.round(+h.units || 2))) : 1;
      h.pack = h.kind === 'multi' && !!h.pack;
      h.mfRes = isFinite(+h.mfRes) && h.mfRes !== null && h.mfRes !== '' ? Math.max(0, +h.mfRes) : 300;
      h.mfOther =
        isFinite(+h.mfOther) && h.mfOther !== null && h.mfOther !== '' ? Math.max(0, +h.mfOther) : 0;
      ['mgmtPct', 'maintPct'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      h.boughtOn =
        h.status === 'owned' &&
        dateOk(h.boughtOn) /* DATE1: 1900-01-01 or later, a real day */
          ? h.boughtOn
          : null; /* the day the user marked it bought (YYYY-MM-DD); old owned assets have none: the page says 'date not recorded' */
      if (!(h.buyFix === true && h.status !== 'owned')) delete h.buyFix;
      if (h.buyFix !== true || !ymOk(h.buyYm)) delete h.buyYm; /* PIN1: buyYm = the calendar month ('YYYY-MM') of a user-set (buyFix) buy date; additive: a legacy buyFix without it gets one from E.pinSync (its save date + buyIn), once */ /* E-DATE1-4/10: buyFix = the user set this buy date on the Buy date panel or by a Timeline drag: the plan buys ON it (additive; old saves have none, so their buyIn stays 'not before') */
      if (!h.buyYm || h.buyPin !== h.buyYm) delete h.buyPin; /* E-SEP1-6: buyPin = the month the user pinned in a version that copies a bought asset to Real. Additive: a pin saved before has none, and one changed later by an older version no longer matches; neither is ever copied by itself */
      /* BUY2: the "Job money saved up" box is gone (it replaced the plan's own savings and froze them). A stored value is never lost: a nonzero one becomes ONE note on the asset (fixed id, so it is added once); 0 or empty carries no information and is dropped. */
      if ('jobSavedOverride' in h) {
        const jv = +h.jobSavedOverride;
        if (isFinite(jv) && jv > 0) {
          if (!Array.isArray(S.notes)) S.notes = [];
          const nid = 'jsv-' + h.id;
          if (!S.notes.some((q) => q && q.id === nid))
            S.notes.push({ id: nid, text: 'Job money saved up (an old box on this asset page, now removed; the plan counts your savings and job pay itself): ' + Math.round(jv).toLocaleString('en-US') + ' dollars.', pinned: false, assetId: h.id, createdAt: Date.now(), updatedAt: Date.now() });
        }
        delete h.jobSavedOverride;
      }
      h.cushion = h.cushion === null || h.cushion === '' || h.cushion === undefined || !isFinite(+h.cushion) ? null : Math.min(36, Math.max(0, +h.cushion)); /* BUY1: months of outflow this asset's purchase must leave in cash; null = the Finances cushion */
      ['vaStart', 'vaMonths'].forEach((k) => {
        if (h[k] === null || h[k] === undefined) return;
        h[k] = h[k] === '' || !isFinite(+h[k]) ? null : Math.max(k === 'vaMonths' ? 1 : 0, Math.min(k === 'vaMonths' ? 60 : 600, Math.round(+h[k])));
      }); /* VA1: optional; null = as soon as affordable / the default split (no field added to older saves) */
      h.comp =
        h.comp === null || h.comp === '' || h.comp === undefined || !isFinite(+h.comp) || +h.comp <= 0
          ? null
          : +h.comp; /* average value of nearby comparable homes; null = not used */
      h.jobPay =
        h.jobPay === null || h.jobPay === '' || h.jobPay === undefined || !isFinite(+h.jobPay)
          ? null
          : Math.max(
              0,
              +h.jobPay,
            ); /* your job money sent to this home's loan each month; null = the plan's own split (default) */
      if (h.type === 'business') h.mgmtPct = null;
      h.managerPct =
        h.type === 'business' && h.managerPct !== null && h.managerPct !== '' && isFinite(+h.managerPct)
          ? Math.min(100, Math.max(0, +h.managerPct))
          : null; /* MF1: a business's manager pay as a % of its revenue; null = the flat Finances manager pay (unchanged until the user accepts a percent) */
      h.mgmtSrc = h.mgmtSrc === 'area' || h.mgmtSrc === 'typed' || h.mgmtSrc === 'blank' || h.mgmtSrc === 'size' ? h.mgmtSrc : null; /* where the chosen manager % came from */
      h.mgmtDismissed = !!h.mgmtDismissed; /* the inline manager-fee card was dismissed for this asset */
      ['mipUp', 'mipAnn'].forEach((k) => {
        h[k] = isFinite(+h[k]) ? Math.max(0, +h[k]) : 0;
      });
      h.finCapex = !!h.finCapex;
      h.ownerOcc = !!h.ownerOcc;
      if (h.loanId === 'custom') {
        h.mipUp = 0; /* A3: a custom loan carries no mortgage insurance (an older save may still hold the last program's) */
        h.mipAnn = 0;
        h.ownerOcc = false;
      }
      h.liveUnits = h.liveUnits === null || h.liveUnits === '' || h.liveUnits === undefined || !isFinite(+h.liveUnits) ? null : Math.max(0, Math.round(+h.liveUnits)); /* null = not answered yet (asked on the asset page; counts as none) */
      h.state = typeof h.state === 'string' ? h.state.toUpperCase().slice(0, 2) : '';
      h.taxAuto = !!h.taxAuto;
      h.insAuto = !!h.insAuto;
      if (h.term < 12 && !h.io) h.term = 360;
      h.io = !!h.io;
      if (h.growth != null && !isFinite(+h.growth)) h.growth = null;
      h.mat = Math.max(0, Math.round(h.mat || 0));
      h.nnn = Math.min(100, Math.max(0, h.nnn || 0));
      ['refiRate', 'refiTerm'].forEach((k) => {
        h[k] =
          h[k] === null || h[k] === '' || h[k] === undefined || !isFinite(+h[k]) ? null : Math.max(0, +h[k]);
      });
      if (h.cashOut !== undefined) { /* an applied cash-out refinance (Timeline): a complete record or removed; assets without one are left exactly as they were */
        const c = h.cashOut,
          n = (v) => v !== null && v !== '' && isFinite(+v);
        const ok =
          c && typeof c === 'object' && n(c.after) && +c.after >= 1 && n(c.ltv) && +c.ltv > 0 && +c.ltv <= 100 && n(c.rate) && +c.rate >= 0 && n(c.term) && +c.term >= 12
            ? Object.assign({ after: Math.round(+c.after), ltv: +c.ltv, rate: +c.rate, term: Math.round(+c.term), costPct: n(c.costPct) ? Math.max(0, +c.costPct) : 2 }, typeof c.for === 'string' && c.for ? { for: c.for } : {}) /* REFI1: for = the purchase this cash-out pays for (Refinances page); the plan itself does not read it */
            : null;
        if (ok) h.cashOut = ok;
        else delete h.cashOut;
      }
      if (h.closingPct != null && !isFinite(+h.closingPct)) h.closingPct = null;
      if (typeof h.loanId !== 'string') h.loanId = '';
      if (['hold', 'sell', 'merge'].indexOf(h.exit) < 0) h.exit = 'hold';
      if (typeof h.mergeInto !== 'string') h.mergeInto = '';
    });
    return S;
  }
  function fromListing(o) {
    const err = (m) => ({ ok: false, error: m });
    if (!o || typeof o !== 'object') return err('That file is not a listing file.');
    if (o.schema !== 'house-listing/1') return err('Unrecognized file. Expected schema "house-listing/1".');
    const val = (f) =>
      f && typeof f === 'object' && f.value !== null && isFinite(+f.value) && +f.value >= 0 ? +f.value : null;
    const src = (f, v) =>
      v === null ? 'missing' : f && ['listing', 'estimate'].includes(f.source) ? f.source : 'estimate';
    const price = val(o.price);
    if (!price) return err('The file has no purchase price.');
    const rent = val(o.rentMonthly),
      taxA = val(o.taxAnnual),
      insA = val(o.insuranceAnnual),
      hoa = val(o.hoaMonthly);
    const patch = {
      price,
      addr:
        typeof o.address === 'string' && o.address.trim() ? o.address.trim().slice(0, 80) : 'Imported house',
    };
    if (rent !== null) patch.rent = rent;
    if (taxA !== null) patch.tax = Math.round(taxA / 12);
    if (insA !== null) patch.ins = Math.round(insA / 12);
    if (hoa !== null) patch.hoa = hoa;
    const rows = [
      ['Address', patch.addr, 'listing'],
      ['Price', '$' + price.toLocaleString('en-US'), src(o.price, price)],
      [
        'Monthly rent',
        rent === null
          ? 'default $' + DEFAULTS.house.rent.toLocaleString('en-US')
          : '$' + rent.toLocaleString('en-US'),
        src(o.rentMonthly, rent),
      ],
      [
        'Property tax / mo',
        taxA === null
          ? 'default $' + DEFAULTS.house.tax.toLocaleString('en-US')
          : '$' + Math.round(taxA / 12).toLocaleString('en-US'),
        src(o.taxAnnual, taxA),
      ],
      [
        'Insurance / mo',
        insA === null
          ? 'default $' + DEFAULTS.house.ins.toLocaleString('en-US')
          : '$' + Math.round(insA / 12).toLocaleString('en-US'),
        src(o.insuranceAnnual, insA),
      ],
      [
        'HOA / mo',
        hoa === null
          ? 'default $' + DEFAULTS.house.hoa.toLocaleString('en-US')
          : '$' + hoa.toLocaleString('en-US'),
        src(o.hoaMonthly, hoa),
      ],
    ];
    const info = o.info && typeof o.info === 'object' ? o.info : {};
    return { ok: true, patch, rows, info, url: typeof o.listingUrl === 'string' ? o.listingUrl : '' };
  }
  function without(S, id) {
    const c = cloneS(S);
    c.houses = c.houses.filter((h) => h.id !== id);
    c.houses.forEach((h) => {
      if (h.target === id) h.target = '';
      if (h.mergeInto === id) h.mergeInto = '';
    });
    return c;
  }
  /* STRETCH scenario (listed in the order the assets are bought; the trust decides every purchase month): about $540M of net worth and +$1.5M/mo of cash flow after 20 years, and it buys 607 Siena Way, Bel Air, Los Angeles CA 90077 ("Villa Siena", about 35,000 sq ft; relisted at about $135,000,000 in December 2025, price may have changed) outright in month 170 (14 years in): $137.7M of cash (price plus 2% closing) = about $54M of cash the trust holds (sale proceeds and reinvested cash flow) + about $83M drawn on its line of credit against the other assets. Its rent is the amount the house would rent for ($520,000/mo), so the carry (tax $135,000, insurance $40,000, upkeep 1% of value a year) shows and the house never cash-flows negative; the line interest is paid from the portfolio's cash flow, which is still about $1.9M/mo after the purchase. It leans on two large business exits at 21-25%/yr growth. Not a forecast. */
  /* The older samples and scenarios list commercial costs net of what tenants repay, so their tenants repay 0% (their numbers are unchanged by the NNN field). */
  const netCosts = (S) => {
    S.houses.forEach((h) => {
      if (h.type === 'commercial') h.nnn = 0;
    });
    return S;
  };
  /* DATE1: the date controls on every asset. A bought-on day is a YYYY-MM-DD from 1900-01-01 to today (todayIso, the device's day). */
  /* E-DATE1-9: function declarations (hoisted), because vehClean in 68-vehicles uses them and sits earlier in the bundle */
  function dateOk(s, todayIso) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < '1900-01-01' || (todayIso && s > todayIso)) return false;
    const [y, m, d] = s.split('-').map(Number),
      t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  }
  /* whole months from a bought-on day to today (a month counts once its day of the month is reached; the 31st counts on the last day of a shorter month) */
  function monthsSince(iso, todayIso) {
    const [y0, m0, d0] = iso.split('-').map(Number),
      [y1, m1, d1] = todayIso.split('-').map(Number),
      last1 = new Date(Date.UTC(y1, m1, 0)).getUTCDate();
    let n = (y1 - y0) * 12 + (m1 - m0);
    if (d1 < Math.min(d0, last1)) n--;
    return Math.max(0, n);
  }
  /* a planned asset's buy date. buyIn > 0 = the user's date (set on the asset page, in the Timeline Buy date panel or by a Timeline drag): the plan never moves it and buys no sooner; when the money is not there by then it buys later and the date is kept (met = false). buyIn 0 = the app picks (as soon as the money is there), unless buyFix is true. E-DATE1-10 ('Always buy on my date'): buyFix = set on the Buy date panel or by a Timeline drag: the plan buys IN that month even when the money or a lender rule is not there (fixed; the shortfall is reported); buyIn > 0 without the flag (older saves, the typed Not before box) keeps 'no sooner than'. */
  const buyDate = (S, id, pl, todayIso) => {
    const h = (S.houses || []).find((x) => x.id === id);
    if (!h) return null;
    const want = Math.max(0, Math.round(+h.buyIn || 0)),
      m = pl && pl.purchase ? pl.purchase[id] : undefined,
      month = isFinite(m) ? m : null;
    const fixed = h.buyFix === true,
      userSet = want > 0 || fixed,
      ym = fixed && ymOk(h.buyYm) ? h.buyYm : null,
      passed = !!(ym && todayIso && ymIndex(todayIso, ym) < 0); /* PIN1: the pinned month is already behind this month: the plan buys it now (month 0) and the month is kept, not moved */
    return { userSet, fixed, want, month, ym, passed, met: !userSet || (month !== null && (fixed ? month === want : month <= want)) };
  };
  /* 'Let the app pick': back to automatic */
  const buyDateAuto = (S, id) => {
    const h = (S.houses || []).find((x) => x.id === id);
    if (!h || h.status === 'owned') return false;
    h.buyIn = 0;
    delete h.buyPart;
    delete h.buyFix;
    delete h.buyYm;
    delete h.buyPin;
    return true;
  };
  /* PIN1 (Austin 12-17, 'Yes' to storing pinned buy dates as a calendar month): a buy date the user SET (buyFix) is kept as its calendar month h.buyYm ('YYYY-MM'), so it never drifts as the months go by; buyIn (months from today) is derived from it.
     ymOk: a 'YYYY-MM' from 1900-01 to 2999-12. ymAt(iso, n): the month n months after the month of iso. ymIndex(todayIso, ym): months from today's month to ym (negative = already passed). */
  function ymOk(s) {
    return typeof s === 'string' && /^(19|2\d)\d{2}-(0[1-9]|1[0-2])$/.test(s);
  }
  function ymAt(iso, n) {
    const y = +String(iso).slice(0, 4),
      m = +String(iso).slice(5, 7) - 1 + Math.round(+n || 0),
      yy = y + Math.floor(m / 12),
      mm = ((m % 12) + 12) % 12;
    return yy + '-' + String(mm + 1).padStart(2, '0');
  }
  function ymIndex(todayIso, ym) {
    return (+ym.slice(0, 4) - +String(todayIso).slice(0, 4)) * 12 + (+ym.slice(5, 7) - +String(todayIso).slice(5, 7));
  }
  /* pinSync(S, todayIso, savedIso): for each planned buyFix asset, buyIn = max(0, months from today's month to buyYm); a date whose month has passed buys this month (buyIn 0) and keeps its buyYm.
     A legacy buyFix without buyYm (saved before PIN1) gets buyYm ONCE from the save's own date (savedIso, a YYYY-MM-DD or ISO time string) plus its buyIn, or today when the save has no date. Assets without buyFix are not touched (their buyIn keeps its meaning: months from today, 'not before'). Returns the number of assets changed. */
  function pinSync(S, todayIso, savedIso) {
    if (!S || !Array.isArray(S.houses) || typeof todayIso !== 'string' || !/^\d{4}-\d{2}/.test(todayIso)) return 0;
    const base = typeof savedIso === 'string' && /^\d{4}-\d{2}/.test(savedIso) && savedIso.slice(0, 7) <= todayIso.slice(0, 7) ? savedIso : todayIso;
    let n = 0;
    S.houses.forEach((h) => {
      if (!h || h.buyFix !== true || h.status === 'owned') return;
      if (!ymOk(h.buyYm)) h.buyYm = ymAt(base, Math.max(0, Math.round(+h.buyIn || 0)));
      const b = Math.max(0, ymIndex(todayIso, h.buyYm));
      if (h.buyIn !== b) {
        h.buyIn = b;
        n++;
      }
    });
    return n;
  }
