  /* ---------- D4-6: red cash flow jumps. A JUMP is a month where the monthly left-over cash flow (finance series 'net', the number the Finances 'Your month' card shows) drops from the month before by at least JUMP.pct percent of that month's size AND at least JUMP.min dollars. Chosen from the sample plan: the typical month-to-month dip is about $250, the ones that matter (a purchase's new payment, a sale, a job ending) are 13% to 22% of that month's cash flow and $290 and up; growth-driven dips of a few thousand dollars on a multi-million cash flow (0.6% or less) are not jumps. Adjacent flagged months merge into one jump. Only differences of existing series: no new money math. The reason names the series that fell the most (and the asset bought or sold that month when there is one). ---------- */
  const JUMP = { pct: 10, min: 200, max: 6 };
  function cashFlowJumps(S, pl, f) {
    const R = f && f.series;
    if (!R || !R.net) return [];
    const T = Math.min(f.T, R.net.length - 1),
      comp = (t) => ({
        income: R.income[t],
        port: R.portfolio[t] - R.portTax[t],
        mgr: -R.gm[t],
        extra: -R.extra[t],
        living: -R.living[t],
        debts: -R.debts[t] - (R.veh ? R.veh[t] : 0),
      }),
      out = [];
    const raw = [];
    for (let t = 1; t <= T; t++) {
      const drop = R.net[t - 1] - R.net[t];
      if (drop >= JUMP.min && drop >= (JUMP.pct / 100) * Math.max(Math.abs(R.net[t - 1]), 1)) raw.push(t);
    }
    for (let i = 0; i < raw.length; ) {
      let j = i;
      while (j + 1 < raw.length && raw[j + 1] === raw[j] + 1) j++;
      const t0 = raw[i],
        t1 = raw[j],
        a = comp(t0 - 1),
        b = comp(t1),
        d = {};
      Object.keys(a).forEach((k) => (d[k] = b[k] - a[k]));
      const worst = Object.keys(d).reduce((x, k) => (d[k] < d[x] ? k : x), 'income'),
        bought = (S.houses || []).filter((h) => pl.purchase && pl.purchase[h.id] >= t0 && pl.purchase[h.id] <= t1).map((h) => h.addr || 'a planned asset'),
        sold = (S.houses || []).filter((h) => pl.exits && pl.exits[h.id] && pl.exits[h.id].month >= t0 && pl.exits[h.id].month <= t1).map((h) => h.addr || 'an asset');
      const why =
        worst === 'port'
          ? bought.length
            ? 'you buy ' + bought.slice(0, 2).join(' and ') + ' and its loan payment starts'
            : sold.length
              ? sold.slice(0, 2).join(' and ') + ' is sold, so its rent stops'
              : 'rent or loan payments change (a rent step, a loan payment or a refinance)'
          : worst === 'income'
            ? 'your job pay drops or a job ends'
            : worst === 'mgr'
              ? 'manager pay goes up'
              : worst === 'extra'
                ? 'your extra loan payments go up'
                : worst === 'living'
                  ? 'your living costs go up'
                  : 'your debt or vehicle payments go up';
      out.push({ month: t0, last: t1, from: R.net[t0 - 1], to: R.net[t1], drop: R.net[t0 - 1] - R.net[t1], pct: (100 * (R.net[t0 - 1] - R.net[t1])) / Math.max(Math.abs(R.net[t0 - 1]), 1), cause: worst, why });
      i = j + 1;
    }
    return out;
  }
