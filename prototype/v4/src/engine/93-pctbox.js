  /* ---------- D4-21: A PERCENT TYPED IN A DOLLAR BOX. E.pctToDollars(path, text, ctx) -> { ok, v, live, note } | { ok:false, reason, live, end }
     Pure (no DOM, no storage). Austin's decision: "Yes accept it". The percent is turned into dollars with that field's NATURAL BASE, at the moment of typing:
     a SNAPSHOT, never a live link (the dollars are stored; nothing remembers the percent). ctx = { price, rent, units, wage } = what the form holds right now.
     PCT_RULES is the data-driven map: field path -> base. A path with no rule has no meaningful base (default: nothing to take a percent of, so it is explained, not guessed).
       price   the purchase price: down payment, closing, rehab / improvement budget, new appraised value, comp value, other liens, a vehicle's down payment
       price/yr  a yearly rate of the price, shown as dollars a MONTH (property tax, insurance: 1.2% of the price a year = price x 1.2% / 12)  [CONVENTION: tax and insurance are quoted a year]
       rent    the asset's rent (revenue for a business) a month: other owner-paid costs
       priceUnit  the price of ONE unit, a year: the multifamily replacement reserve per unit per year  [CONVENTION]
       wage    the hourly wage on the same form: tips per hour */
  const PCT_BASES = {
    price: { word: 'the price', get: (c) => +c.price },
    rent: { word: 'the rent', get: (c) => +c.rent },
    priceUnit: { word: 'the price per unit', get: (c) => (+c.price || 0) / Math.max(1, +c.units || 1) },
    wage: { word: 'the hourly wage', get: (c) => +c.wage },
  };
  const PCT_RULES = [
    [/^h\.[^.]+\.(down|capex|arv|comp|liens)$/, 'price', 1, ''],
    [/^h\.[^.]+\.(tax|ins)$/, 'price', 12, 'a year'],
    [/^h\.[^.]+\.mfOther$/, 'rent', 1, ''],
    [/^h\.[^.]+\.mfRes$/, 'priceUnit', 1, 'a year'],
    [/^a\.add\.(closing|rehab)$/, 'price', 1, ''],
    [/^a\.add\.mgr$/, 'rent', 1, ''],
    [/^x\.(capex|arv)$/, 'price', 1, ''],
    [/^x\.(tax|ins)$/, 'price', 12, 'a year'],
    [/^v\.[^.]+\.down$/, 'price', 1, ''],
    [/^j\.[^.]+\.tips$/, 'wage', 1, ''],
  ];
  const pctRule = (p) => {
    for (const r of PCT_RULES) if (r[0].test(p || '')) return { base: r[1], div: r[2], per: r[3] };
    return null;
  };
  const pctUsd = (x) => '$' + (Math.round(x * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const pctToDollars = (p, text, ctx) => {
    const m = /^\s*\$?\s*(\d[\d,]*\.?\d*|\.\d+)\s*%\s*$/.exec(String(text == null ? '' : text)),
      rule = pctRule(p);
    if (!rule)
      return { ok: false, reason: 'nobase', live: 'There is nothing to take a percent of here, type dollars', end: 'Nothing to take a percent of here, kept' };
    if (!m)
      return { ok: false, reason: 'form', live: 'Type one percent, like 20%', end: 'Type one percent like 20%, kept' };
    const B = PCT_BASES[rule.base],
      b = B.get(ctx || {}),
      pct = parseFloat(m[1].replace(/,/g, ''));
    if (!isFinite(pct)) return { ok: false, reason: 'form', live: 'Type one percent, like 20%', end: 'Type one percent like 20%, kept' };
    if (!(b > 0))
      return { ok: false, reason: 'nobase', live: 'Set ' + B.word + ' first, then a percent can use it', end: 'Set ' + B.word + ' first, kept' };
    const v = Math.round(((b * pct) / 100 / rule.div) * 100) / 100,
      ps = pct.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '%',
      per = rule.div === 12 ? ' a month' : '';
    return {
      ok: true,
      v,
      pct,
      base: b,
      live: ps + ' of ' + B.word + (rule.per ? ' ' + rule.per : '') + ' = ' + pctUsd(v) + per,
      note:
        'Converted from ' + ps + ' of ' + B.word + (rule.per ? ' ' + rule.per : '') + ' (' + pctUsd(b) + "), fixed at today's " + B.word.replace(/^the /, '') + '; it does not follow later ' + B.word.replace(/^the /, '') + ' changes.',
    };
  };
