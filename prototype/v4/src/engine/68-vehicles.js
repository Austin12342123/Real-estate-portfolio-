  /* ---------- VH1: the Vehicles category (cars, trucks, boats ...). Pure maths on a vehicle list kept OUTSIDE the plan: the plan, its verdict, lender and DTI numbers never see a vehicle. ---------- */
  const VEH_TYPES = [
    { k: 'car', label: 'Car', price: 35000, dep: 15, term: 5, ins: 150, upkeep: 150 },
    { k: 'truck', label: 'Truck', price: 50000, dep: 14, term: 6, ins: 180, upkeep: 200 },
    { k: 'motorcycle', label: 'Motorcycle', price: 15000, dep: 12, term: 4, ins: 80, upkeep: 60 },
    { k: 'rv', label: 'RV', price: 90000, dep: 10, term: 10, ins: 150, upkeep: 250 },
    { k: 'boat', label: 'Boat', price: 60000, dep: 8, term: 10, ins: 120, upkeep: 400 },
    { k: 'jetski', label: 'Jet ski', price: 12000, dep: 12, term: 5, ins: 60, upkeep: 80 },
    { k: 'trailer', label: 'Trailer', price: 8000, dep: 8, term: 4, ins: 30, upkeep: 20 },
    { k: 'other', label: 'Other vehicle', price: 20000, dep: 10, term: 5, ins: 80, upkeep: 100 },
  ];
  const vehType = (k) => VEH_TYPES.find((t) => t.k === k) || VEH_TYPES[VEH_TYPES.length - 1];
  const vnum = (v, lo, hi, d) => {
    const n = parseFloat(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  /* a clean vehicle from anything stored: strings cut, numbers clamped, an unknown type becomes Other vehicle */
  const vehClean = (o) => {
    o = o && typeof o === 'object' ? o : {};
    const t = vehType(o.type);
    return {
      id: String(o.id || 'v' + Math.random().toString(36).slice(2, 9)).slice(0, 24),
      name: String(o.name == null ? t.label : o.name).slice(0, 80),
      type: t.k,
      price: vnum(o.price, 0, 1e9, t.price),
      down: vnum(o.down, 0, 1e9, 0),
      rate: vnum(o.rate, 0, 100, 7.5),
      termY: vnum(o.termY, 1, 40, t.term),
      ins: vnum(o.ins, 0, 1e7, t.ins),
      upkeep: vnum(o.upkeep, 0, 1e7, t.upkeep),
      dep: vnum(o.dep, 0, 100, t.dep),
      owned: vnum(o.owned, 0, 80, 0),
    };
  };
  const vehList = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object').slice(0, 200).map(vehClean) : []);
  const vehNew = (type, id) => vehClean({ id, type, name: vehType(type).label });
  /* worth, loan and monthly money for one vehicle, today and `y` years from today. Loan = price - down payment, level payments; costs = insurance + fuel/upkeep. */
  const vehCalc = (v, y) => {
    y = y || 0;
    const L = Math.max(0, v.price - v.down),
      i = v.rate / 1200,
      n = Math.round(v.termY * 12),
      pay = L <= 0 ? 0 : i ? (L * i) / (1 - Math.pow(1 + i, -n)) : L / n,
      bal = (k) => (L <= 0 || k >= n ? 0 : i ? Math.max(0, L * Math.pow(1 + i, k) - (pay * (Math.pow(1 + i, k) - 1)) / i) : L * (1 - k / n)),
      at = (t) => {
        const k = Math.round((v.owned + t) * 12),
          value = v.price * Math.pow(1 - v.dep / 100, v.owned + t),
          debt = bal(k),
          payNow = k < n ? pay : 0;
        return { value, debt, nw: value - debt, payment: payNow, cost: payNow + v.ins + v.upkeep };
      };
    return Object.assign({ loan: L, term: n }, at(y));
  };
  const vehTotals = (list) =>
    (list || []).reduce(
      (a, v) => {
        const c = vehCalc(v, 0);
        return { n: a.n + 1, value: a.value + c.value, debt: a.debt + c.debt, nw: a.nw + c.nw, cost: a.cost + c.cost, payment: a.payment + c.payment };
      },
      { n: 0, value: 0, debt: 0, nw: 0, cost: 0, payment: 0 },
    );
  /* VH2: month-by-month vehicle series for the plan, t = 0..T: nw = worth minus loans, pay = loan payments, cost = loan payments + insurance + upkeep (flat dollars, like the card; worth falls by its yearly value loss, the loan by its amortisation). Memoised per list object. */
  const VSER = new WeakMap();
  const vehSeries = (list, T) => {
    const hit = VSER.get(list);
    if (hit && hit.T === T) return hit.s;
    const r = { nw: new Array(T + 1).fill(0), pay: new Array(T + 1).fill(0), cost: new Array(T + 1).fill(0) };
    (list || []).forEach((v) => {
      for (let t = 0; t <= T; t++) {
        const c = vehCalc(v, t / 12);
        r.nw[t] += c.nw;
        r.pay[t] += c.payment;
        r.cost[t] += c.cost;
      }
    });
    if (list && typeof list === 'object') VSER.set(list, { T, s: r });
    return r;
  };
  /* attach the vehicle list to a portfolio as the plan's one extra input (non-enumerable: never saved, never in a backup). The list must already be clean (E.vehList). Pass null/[] to remove it. Returns S. */
  const withVeh = (S, list) => {
    if (S && typeof S === 'object') Object.defineProperty(S, 'veh', { value: list && list.length ? list : undefined, writable: true, configurable: true, enumerable: false });
    return S;
  };
  /* today's vehicle figures a page adds to its headline: worth minus loans, monthly cost (loan + insurance + upkeep), loan payments. Zeros when no vehicle is fed in. One source for the card, the net worth note and the headline. */
  const vehNow = (S) => {
    const t = vehTotals(S && S.veh ? S.veh : []);
    return { n: t.n, nw: t.nw, cost: t.cost, pay: t.payment };
  };
  /* a deep copy of a portfolio that keeps its vehicle input */
  const cloneS = (S) => withVeh(JSON.parse(JSON.stringify(S)), S && S.veh);
