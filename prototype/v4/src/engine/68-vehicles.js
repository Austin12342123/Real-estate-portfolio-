  /* ---------- VH1: the Vehicles category (cars, trucks, boats ...). Pure maths on a vehicle list kept OUTSIDE the plan: the plan, its verdict, lender and DTI numbers never see a vehicle. ---------- */
  /* VH3: dep0 = the old flat default (%/yr) of VH1/VH2 saves: a saved vehicle whose number equals it never had a typed value and now follows the automatic rate; kinds = the small sub-choice a type needs (first = default). */
  const VEH_TYPES = [
    { k: 'car', label: 'Car', price: 35000, dep0: 15, term: 5, ins: 150, upkeep: 150, kinds: [['gas', 'Gas'], ['hybrid', 'Hybrid'], ['ev', 'Electric'], ['sports', 'Sports']] },
    { k: 'truck', label: 'Truck', price: 50000, dep0: 14, term: 6, ins: 180, upkeep: 200 },
    { k: 'motorcycle', label: 'Motorcycle', price: 15000, dep0: 12, term: 4, ins: 80, upkeep: 60 },
    { k: 'rv', label: 'RV', price: 90000, dep0: 10, term: 10, ins: 150, upkeep: 250, kinds: [['C', 'Class C'], ['A', 'Class A'], ['B', 'Class B']] },
    { k: 'boat', label: 'Boat', price: 60000, dep0: 8, term: 10, ins: 120, upkeep: 400, kinds: [['power', 'Power'], ['sail', 'Sail']] },
    { k: 'jetski', label: 'Jet ski', price: 12000, dep0: 12, term: 5, ins: 60, upkeep: 80 },
    { k: 'atv', label: 'ATV, UTV or snowmobile', price: 12000, dep0: 12, term: 5, ins: 60, upkeep: 60 },
    { k: 'trailer', label: 'Trailer', price: 8000, dep0: 8, term: 4, ins: 30, upkeep: 20, kinds: [['travel', 'Travel or pop-up'], ['fifth', 'Fifth wheel']] },
    { k: 'other', label: 'Other vehicle', price: 20000, dep0: 10, term: 5, ins: 80, upkeep: 100 },
  ];
  const vehType = (k) => VEH_TYPES.find((t) => t.k === k) || VEH_TYPES[VEH_TYPES.length - 1];
  const vnum = (v, lo, hi, d) => {
    const n = parseFloat(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  /* a clean vehicle from anything stored: strings cut, numbers clamped, an unknown type becomes Other vehicle. dep = null means "automatic". A vehicle saved before VH3 (no ver) whose number is its old flat default never had a typed value: it becomes automatic; any other saved number is kept as typed. */
  const vehClean = (o) => {
    o = o && typeof o === 'object' ? o : {};
    const t = vehType(o.type),
      kinds = (t.kinds || []).map((x) => x[0]),
      blank = (x) => x === undefined || x === null || (typeof x === 'string' && x.trim() === ''),
      dp = blank(o.dep) ? null : vnum(o.dep, -50, 100, null);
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
      dep: o.ver !== 2 && dp !== null && dp === t.dep0 ? null : dp,
      owned: vnum(o.owned, 0, 80, 0),
      age: vnum(o.age, 0, 80, 0),
      kind: kinds.indexOf(o.kind) >= 0 ? o.kind : kinds[0] || '',
      coll: o.coll === true,
      miles: blank(o.miles) ? null : vnum(o.miles, 0, 1e6, null),
      boughtOn: dateOk(o.boughtOn) ? o.boughtOn : null /* DATE1: the day it was bought (sets 'Years you have owned it'); additive, old saves have none */,
      ver: 2,
    };
  };
  /* E-DATE1-3: years owned today. With a Bought on date it is counted from that date on every day (whole months / 12, 2 decimals), so it never goes stale; with no date the typed number is kept. */
  const vehOwnedNow = (v, todayIso) => (v && v.boughtOn && todayIso && dateOk(v.boughtOn) ? Math.round((monthsSince(v.boughtOn, todayIso) / 12) * 100) / 100 : v ? v.owned : 0);
  const vehList = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object').slice(0, 200).map(vehClean) : []);
  const vehNew = (type, id) => vehClean({ id, type, name: vehType(type).label });
  /* VH3: automatic value loss. Yearly rates in % [year 1..5, each of years 6-10, each of year 11 on] and the lowest worth as % of the NEW price. Researched table; no network, no AI at runtime. */
  const VR = {
    car: [18, 12, 11, 10, 8, 8, 6],
    moto: [13, 10, 8, 8, 8, 6, 4],
    boatS: [15, 10, 7, 6, 5, 4, 3],
    boatM: [16, 10, 7, 6, 5, 4.5, 3],
    boatL: [18, 12, 11, 10, 10, 6, 4],
    atv: [13, 10, 10, 7, 7, 4, 3],
    rvA: [20, 7, 6, 6, 6, 5, 4],
    rvB: [15, 6, 6, 6, 6, 5, 4],
    rvC: [18, 6.5, 6.5, 6.5, 6.5, 5, 4],
    trav: [20, 6.5, 6.5, 6.5, 6.5, 6, 5],
    fifth: [20, 9, 9, 9, 9, 12, 6],
  };
  const CAR_M = [[25e3, 0.9], [45e3, 1], [80e3, 1.25], [150e3, 1.4], [3e5, 0.9], [1e6, 0.5], [2e6, 0.2]],
    CAR_F = [[150e3, 8], [3e5, 30], [1e6, 45], [2e6, 60]],
    CAR_K = { gas: 1, hybrid: 0.9, ev: 1.3, sports: 0.5 },
    CAR_CAP = 40;
  /* linear in ln(price) between the points, flat beyond both ends */
  const lnLerp = (pts, P) => {
    const x = Math.log(Math.max(P, 1));
    if (x <= Math.log(pts[0][0])) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const x1 = Math.log(pts[i][0]);
      if (x <= x1) {
        const x0 = Math.log(pts[i - 1][0]);
        return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  };
  const rateIdx = (y) => (y <= 5 ? y - 1 : y <= 10 ? 5 : 6);
  const kfmt = (P) => (P >= 1e6 ? '$' + +(P / 1e6).toFixed(P >= 1e7 ? 0 : 2) + 'M' : '$' + Math.round(P / 1000) + 'k');
  /* the rate table for a vehicle, given its new price P: { rates (%/yr, 7 numbers), floor (% of new price), k, m, cap, tier } */
  const vehTable = (v, P) => {
    const ty = v.type,
      sc = (a, f) => a.map((x) => x * f);
    let rates, floor, tier, k = 1, m = 1, cap = 100;
    if (ty === 'car' || ty === 'truck') {
      k = ty === 'truck' ? 0.85 : CAR_K[v.kind] || 1;
      m = lnLerp(CAR_M, P);
      floor = lnLerp(CAR_F, P);
      cap = CAR_CAP;
      rates = sc(VR.car, m * k);
      tier = (ty === 'truck' ? 'Truck' : 'Car, ' + (vehKindLabel(v) || 'gas').toLowerCase()) + ', ' + kfmt(P) + ' new';
    } else if (ty === 'other') {
      rates = VR.car.slice();
      floor = 8;
      cap = CAR_CAP;
      tier = 'Other vehicle, car rates';
    } else if (ty === 'motorcycle') {
      rates = VR.moto;
      floor = 15;
      tier = 'Motorcycle';
    } else if (ty === 'boat') {
      const big = P >= 1.5e6, mid = P >= 150e3;
      rates = big ? VR.boatL : mid ? VR.boatM : VR.boatS;
      floor = big ? 20 : 30;
      if (v.kind === 'sail') rates = sc(rates, 0.85);
      tier = (v.kind === 'sail' ? 'Sailboat, ' : 'Boat, ') + (big ? '$1.5M and up' : mid ? '$150k to $1.5M' : 'under $150k');
    } else if (ty === 'jetski' || ty === 'atv') {
      rates = VR.atv;
      floor = 25;
      tier = ty === 'jetski' ? 'Jet ski' : 'ATV, UTV or snowmobile';
    } else if (ty === 'rv') {
      rates = v.kind === 'A' ? VR.rvA : v.kind === 'B' ? VR.rvB : VR.rvC;
      floor = v.kind === 'B' ? 20 : 15;
      tier = 'RV, class ' + (v.kind || 'C');
    } else {
      rates = v.kind === 'fifth' ? VR.fifth : VR.trav;
      floor = 10;
      tier = v.kind === 'fifth' ? 'Fifth wheel' : 'Travel trailer or pop-up';
    }
    /* optional miles a year: +1 point per 5,000 over 12,000, -1 per 5,000 under (never below 0), cars, trucks, motorcycles and other vehicles */
    const pts = v.miles != null && ['car', 'truck', 'motorcycle', 'other'].indexOf(ty) >= 0 ? (v.miles - 12000) / 5000 : 0;
    return { rates: rates.map((x) => Math.min(cap, Math.max(0, x + pts))), floor, k, m, cap, tier };
  };
  const vehKindLabel = (v) => {
    const kd = (vehType(v.type).kinds || []).find((x) => x[0] === v.kind);
    return kd ? kd[1] : '';
  };
  /* R(n): what is left of the new price after n years (n may have months): the product of (1 - rate) over the years, never below the floor */
  const vehR = (tb, n) => {
    let r = 1;
    const w = Math.floor(n + 1e-9);
    for (let y = 1; y <= w; y++) r *= 1 - tb.rates[rateIdx(y)] / 100;
    if (n - w > 1e-9) r *= Math.pow(1 - tb.rates[rateIdx(w + 1)] / 100, n - w);
    return Math.max(r, tb.floor / 100);
  };
  /* the model of one vehicle: its table and its new price P (for a used one, P = price paid / what the base rates leave after its age) */
  const vehModel = (v) => {
    const age = v.age || 0;
    let P = v.price;
    if (age > 0) {
      const base = (p) => {
        const b = Object.assign({}, v, { kind: v.type === 'car' ? 'gas' : v.kind, miles: null, type: v.type === 'truck' ? 'car' : v.type }),
          tb = vehTable(b, p);
        if (v.type === 'car' || v.type === 'truck') tb.rates = VR.car.slice();
        return vehR(tb, age);
      };
      P = v.price / base(v.price);
      P = v.price / base(P); /* one more pass: tier / floor follow the new price */
    }
    const tb = vehTable(v, P);
    return { tb, P, age };
  };
  /* worth of one vehicle e years after it was bought (e = years owned + years from today). A typed %/yr wins (flat, a negative number is a gain); else a collector flag is 0%/yr; else the automatic table. */
  const vehValueAt = (v, e) => {
    if (v.dep != null) return v.price * Math.pow(1 - v.dep / 100, e);
    if (v.coll) return v.price;
    const md = vehModel(v);
    return (v.price * vehR(md.tb, md.age + e)) / vehR(md.tb, md.age);
  };
  /* the automatic rate for display: average %/yr over the next 5 years and the words naming the kind and tier */
  const vehAuto = (v) => {
    if (v.coll) return { avg: 0, tier: 'Collector, no loss' };
    const md = vehModel(v),
      a = vehValueAt(Object.assign({}, v, { dep: null }), v.owned),
      b = vehValueAt(Object.assign({}, v, { dep: null }), v.owned + 5);
    return { avg: a > 0 ? 100 * (1 - Math.pow(b / a, 0.2)) : 0, tier: md.tb.tier + (v.age > 0 ? ', ' + v.age + ' yr old' : '') };
  };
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
          value = vehValueAt(v, v.owned + t),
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
  /* SEP1 (Austin 12-17): Real and Planned are two separate plans. Homes you own do NOT fund or reorder a planned buy, but their loans and rent COUNT in every lender check.
     S.realx = the owned assets a planned-only copy carries for those checks only (non-enumerable like S.veh: never saved, never in a backup). plan() never buys with them, borrows against them, or adds them to a total. */
  const withRealx = (S, list) => {
    if (S && typeof S === 'object' && ((list && list.length) || S.realx)) Object.defineProperty(S, 'realx', { value: list && list.length ? list : undefined, writable: true, configurable: true, enumerable: false });
    return S;
  };
  /* a deep copy of a portfolio that keeps its vehicle input (and the owned assets a planned-only copy counts in its lender checks) */
  const cloneS = (S) => withRealx(withVeh(JSON.parse(JSON.stringify(S)), S && S.veh), S && S.realx);
  const ownedOf = (S) => {
    const l = ((S && S.houses) || []).filter((h) => h.status === 'owned');
    return l.length ? l : (S && S.realx) || [];
  };
  /* the two portfolios as plans of their own. realOnly: only what you own, as if nothing else is bought. plannedOnly: only the planned assets. Both share the house objects, savings, job pay and settings with S; S is not changed, and each may be applied twice. */
  const realOnly = (S) => withVeh(Object.assign({}, S, { houses: ownedOf(S) }), S.veh);
  const plannedOnly = (S) => withRealx(withVeh(Object.assign({}, S, { houses: (S.houses || []).filter((h) => h.status !== 'owned') }), S.veh), ownedOf(S));
  /* what the owned assets add to a lender's view at month t, from the Real plan's own series (null = nothing owned): inc / debt = the debt-to-income parts (the counted rent less payments when positive, the shortfall when negative, asset by asset);
     bal / valC / fx / fxn = loans, value, the one first loan allowed above the cap, and the others; cf = cash flow after loan payments, extra payments and tax; biz = the businesses held. After the Real plan's last month the last figures hold. Memoised on everything it reads. */
  const REALLOAD = new Map();
  function realLoadOf(S, list) {
    if (!list || !list.length) return null;
    const key = JSON.stringify([list, S.g, S.p, S.veh || null]);
    let r = REALLOAD.get(key);
    if (r) return r;
    const q = plan(withVeh(Object.assign({}, S, { houses: list }), S.veh)),
      s = q.series,
      T = q.T,
      at = (t) => Math.max(0, Math.min(T, Math.round(t))),
      VS = q.veh || null,
      base = (t) => ((+S.g.p1 || 0) + (+S.g.p2 || 0)) / 12 + jobsGross(S, t),
      owed = (t) => (+S.g.otherDebt || 0) + housingAt(S, t) + (VS ? VS.pay[Math.min(t, VS.pay.length - 1)] : 0),
      inc = [],
      debt = [],
      cf = [];
    for (let t = 0; t <= T; t++) {
      inc.push(Math.max(0, s.dtiInc[t] - base(t)));
      debt.push(Math.max(0, s.dtiDebt[t] - owed(t)));
      cf.push(s.cf[t] - s.extra[t] - portTaxAt(S, t, s.txRE[t], s.txBiz[t]));
    }
    const of = (a) => (t) => a[at(t)] || 0;
    r = {
      n: list.length,
      T,
      inc: of(inc),
      debt: of(debt),
      cf: of(cf),
      bal: of(s.debt),
      valC: of(s.valueC),
      fx: of(s.debtX),
      fxn: of(s.debtXn),
      biz: (t) => list.filter((h) => h.type === 'business' && at(t) < Math.min(q.sellAt[h.id], q.mergeAt[h.id])),
    };
    if (REALLOAD.size >= 6) REALLOAD.delete(REALLOAD.keys().next().value);
    REALLOAD.set(key, r);
    return r;
  }
  /* SEP1 round 2: a home can be on Real AND be a planned asset (a bought asset is copied to Real; Real homes can be copied into Planned). It is one home with one loan, so a lender sees it once:
     its Real loan and rent count until the plan buys its planned twin, and from that month the planned one counts instead. buyAt(id) = the month the plan buys planned asset id. */
  function realLoad(S, buyAt) {
    const list = S.realx,
      all = realLoadOf(S, list);
    if (!all) return null;
    const pairs = [];
    list.forEach((r) => (S.houses || []).forEach((h) => h.status !== 'owned' && isTwin(h, r) && pairs.push([r.id, h.id])));
    if (!pairs.length) return all;
    const memo = {},
      none = { inc: () => 0, debt: () => 0, cf: () => 0, bal: () => 0, valC: () => 0, fx: () => 0, fxn: () => 0, biz: () => [] },
      pick = (t) => {
        const out = pairs.filter((x) => buyAt(x[1]) <= t).map((x) => x[0]),
          k = out.join('|');
        if (!(k in memo)) memo[k] = out.length ? realLoadOf(S, list.filter((r) => out.indexOf(r.id) < 0)) || none : all;
        return memo[k];
      };
    const o = { n: all.n, T: all.T };
    Object.keys(none).forEach((f) => (o[f] = (t) => pick(t)[f](t)));
    return o;
  }
