  /* ---------- CONSISTENCY AND VALIDATION (bug report part 2, group C + B3) ----------
     kindOf / kindGroups: what an asset really is, so every summary counts a fourplex, a duplex and a pack of houses as what they are (never as 'single-family homes').
     rangeCheck: the one table of allowed ranges for typed numbers (percent boxes 0-100, rates not negative, a job ends after it starts); null = fine, else the message the box shows.
     assumptionIssues: the same rules applied to what is STORED (an old or imported portfolio), so a bad value is shown, never silently turned into $0 or clamped.
     addMissing: what the Add screen still needs before it makes an asset (no silent default price). */
  const KIND_ORDER = ['single', 'multi', 'pack', 'commercial', 'business'];
  const KIND_LABEL = {
    single: 'Single-family homes',
    multi: 'Multi-family buildings',
    pack: 'Packs of houses',
    commercial: 'Commercial properties',
    business: 'Businesses',
  };
  const kindOf = (h) => {
    const t = h.type || 'house';
    if (t === 'commercial' || t === 'business') return t;
    return isMulti(h) ? (h.pack ? 'pack' : 'multi') : 'single';
  };
  function kindGroups(S, ids) {
    const by = {};
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const h = H(S, id);
      if (!h) return;
      const k = kindOf(h);
      (by[k] = by[k] || { key: k, label: KIND_LABEL[k], n: 0, ids: [] }).n++;
      by[k].ids.push(id);
    });
    return KIND_ORDER.filter((k) => by[k]).map((k) => by[k]);
  }
  const RANGE_G = {
    cap: 'Max loan vs value',
    capBiz: 'Max loan vs value (business)',
    haircut: 'Appraisal cut',
    closing: 'Closing costs',
    vac: 'Vacancy',
    dti: 'Debt-to-income limit',
    rentCount: 'Rent counted',
  };
  const RATE_G = { hrate: 'Line of credit rate', refiRate: 'Refinance rate', mgmt: 'Management', maint: 'Repairs' };
  function rangeCheck(S, p, v) {
    v = +v;
    if (!isFinite(v)) return null;
    const pct = (label) => (v < 0 || v > 100 ? label + ' is 0 to 100%' : null),
      rate = (label) => (v < 0 ? "Can't be negative" : v > 100 ? label + ' is 0 to 100%' : null);
    const [t, x, k] = String(p).split('.');
    if (t === 'g' && RANGE_G[x]) return pct(RANGE_G[x]);
    if (t === 'g' && RATE_G[x]) return rate(RATE_G[x]);
    if (t === 'a' && x === 'add' && k === 'dp') return pct('Down payment');
    if (t === 'h' && k === 'dp') return pct('Down payment');
    if (t === 'h' && k === 'rate') return rate('Interest rate');
    if (t === 'h' && k === 'down') {
      const h = H(S, x);
      return h && +h.price > 0 && (v < 0 || v > +h.price) ? 'Down payment is 0 to 100% of the price' : null;
    }
    if (t === 'j' && (k === 'end' || k === 'start')) {
      const j = ((S.p && S.p.jobs) || []).find((q) => q.id === x);
      if (!j) return null;
      if (k === 'end' && v < (+j.start || 0))
        return 'A job must end after it starts (it starts in month ' + Math.round(+j.start || 0) + ')';
      if (k === 'start' && j.end !== null && j.end !== undefined && v > +j.end)
        return 'A job must start before it ends (it ends in month ' + Math.round(+j.end) + ')';
    }
    return null;
  }
  function assumptionIssues(S) {
    const out = [],
      g = S.g || {};
    Object.keys(RANGE_G).forEach((k) => {
      const m = isFinite(+g[k]) ? rangeCheck(S, 'g.' + k, g[k]) : null;
      if (m) out.push({ id: 'g.' + k, msg: RANGE_G[k] + ' is ' + g[k] + '%: it must be 0 to 100%.' });
    });
    Object.keys(RATE_G).forEach((k) => {
      if (isFinite(+g[k]) && +g[k] < 0) out.push({ id: 'g.' + k, msg: RATE_G[k] + ' is ' + g[k] + '%: a rate cannot be negative.' });
    });
    ((S.p && S.p.jobs) || []).forEach((j) => {
      if (j.end !== null && j.end !== undefined && +j.end < (+j.start || 0))
        out.push({
          id: 'job:' + j.id,
          msg:
            (j.name || 'A job') +
            ' ends in month ' +
            Math.round(+j.end) +
            ' but starts in month ' +
            Math.round(+j.start || 0) +
            ', so it adds no income. Change the months.',
        });
    });
    return out;
  }
  function addMissing(tp, f, hasExample) {
    if (hasExample) return [];
    f = f || {};
    const out = [];
    if (!String(f.addr || '').trim()) out.push(tp === 'business' ? 'Business name' : 'Address or name');
    if (!(+f.price > 0)) out.push('Price');
    if (!(+f.rent > 0)) out.push(tp === 'business' ? 'Owner profit / month' : 'Rent / month');
    return out;
  }
