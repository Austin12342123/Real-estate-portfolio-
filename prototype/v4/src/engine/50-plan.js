  /* The whole-portfolio plan: purchase months, sales, cash, month-by-month series, plan-level KPIs.
     THE TRUST MODEL. Every asset sits in one trust and the trust borrows against all of it. Walking the list in order, a planned asset is bought the first month the POOL of
     everything before it (assets owned today plus the planned assets above it that are already bought) can pay its cash need (down payment + closing + improvements):
       pool room   = sum over pool assets of max(0, cap% x (1 - appraisal cut) x value - loan balance - liens), minus what the trust has drawn on its line so far
       cash        = cash the trust is holding: the pool's cash flow reinvested (after the line is paid off) and sale proceeds
       bought when   max(0, room) + cash >= need   (and not before the asset's own "not before" month, buyIn)
     The purchase uses held cash first and draws the rest on the line (the draw is charged to the new asset, at the Settings line rate). Each month the pool's total cash flow (income minus costs,
     loan payments, insurance and line interest; only a positive total) is swept first into paying the line down, which raises the room, then into cash. Extra payments (owner money) only speed up loan principal.
     The first asset of the whole list, with nothing before it, is bought on its own month with outside cash. An asset the trust can never fund (within 50 years) is skipped and shows as not funded. */
  function plan(S) {
    const hs = S.houses,
      g = S.g,
      V = {};
    hs.forEach((h) => (V[h.id] = view(S, h)));
    const planM = Math.round(Math.max(1, g.planYears || 20) * 12),
      hz = isFinite(+g.horizon) ? +g.horizon : GDEF.horizon,
      TS = Math.max(600, Math.min(2400, Math.round(hz)));
    /* VH2: the ONE input for vehicles: S.veh (a clean vehicle list, set by the app only while the Vehicles switch is on). VS = their month-by-month net worth, loan payments and monthly cost; null = no vehicle, and then nothing below changes. A vehicle is never an asset of the plan: it has no purchase month and never touches the buy order or the rent. */
    const VS = S.veh && S.veh.length ? vehSeries(S.veh, TS + 1) : null,
      vcost = (t) => (VS ? VS.cost[Math.min(t, TS + 1)] : 0);
    const RX = realLoad(S, (id) => P0[id]); /* SEP1: the owned assets' loans and rent, for the lender checks only (null on any list that is not a planned-only copy with owned assets) */
    const queue0 = hs.filter((h) => h.status !== 'owned'),
      skipped = {},
      hel = isFinite(+g.hrate) ? +g.hrate : GDEF.hrate;
    let P0,
      sellAt,
      mergeAt,
      dr,
      cur,
      exits,
      fund,
      readyAt,
      cashA,
      outsideA,
      reinv,
      bought,
      blocked,
      gateHeld,
      gateWaived,
      BAL,
      PAY,
      RAT,
      LS,
      AUTO,
      JOBX,
      CALLS,
      FUT = null,
      JS,
      JN,
      JU,
      JLN,
      JC,
      JLO,
      JSH,
      JAV,
      JNA,
      JAL,
      JCF,
      JCR,
      LQ,
      SALET,
      COUT,
      VAL,
      VADONE,
      best;
    const exitTimes = (h) => {
      const p = P0[h.id];
      sellAt[h.id] = Infinity;
      mergeAt[h.id] = Infinity;
      if (!isFinite(p)) return;
      const m = Math.max(Math.round(h.exitMonth || 0), p + 1);
      if (h.exit === 'sell') sellAt[h.id] = m;
      else if (h.exit === 'merge') mergeAt[h.id] = m;
    };
    /* state of an asset at month t, ignoring whether it has been sold (hl = its line draw this month) */
    function st(h, t, hl) {
      const p = P0[h.id];
      if (!isFinite(p) || t < p) return null;
      const v = V[h.id],
        age = t - p,
        B = BAL[h.id][t] || 0,
        live =
          B >
          0.005; /* the balance is simulated month by month (scheduled payments, your extra, the profit and job money that go to the loan) */
      const cmV = VADONE[h.id] === undefined ? undefined : VADONE[h.id] - p; /* VA1: a planned asset's work is done the month the plan says (Infinity until it is paid for) */
      const improved = (+h.arv > 0 || h.liftIncome) && age >= (cmV === undefined ? Math.max(0, h.capexMonths || 0) : cmV),
        merged = t >= mergeAt[h.id];
      const fv = merged ? 1 + (h.exitLift || 0) / 100 : 1;
      const fi = (improved ? 1 + (h.liftIncome || 0) / 100 : 1) * (merged ? 1 + (h.exitLift || 0) / 100 : 1);
      const val = valAt(S, h, age, cmV) * fv,
        heloc = hl === undefined ? (dr[h.id] ? dr[h.id][Math.min(t, TS)] : 0) : hl;
      return {
        v,
        age,
        live,
        B,
        val,
        valC: valCltv(S, h, age, cmV) * fv,
        heloc,
        depAge: age0(h) + age,
        gfi: (h.price > 0 ? valK(S, h, age) / valK(S, h, 0) : 1) * fi,
      }; /* income and costs grow from TODAY's entered rent: growth since the purchase (paid months) is already in today's rent */
    }
    const held = (h, t) => t < sellAt[h.id];
    /* FIN-NOW1 (Austin, Dec 16: "skip for first loan"): the Debt vs value cap (Settings > Max loan vs value, g.cap) is not applied to a home's own FIRST loan when its loan program lends more than the cap (FHA / 203(k) 3.5% down, VA 0% down). Returns the part of that first loan above cap x value, which the cap test leaves out. Everything else still counts in full: other liens, credit-line draws, a refinance when the loan comes due and an applied cash-out refinance. Homes only (not businesses); a custom loan with no program gets no allowance. */
    const firstLoanOver = (h, a) => {
      if ((h.type || 'house') !== 'house' || !(a.B > 0.005)) return 0;
      const pre = loanById(h.loanId),
        L = LS[h.id];
      if (!pre || !(pre.dp < 100) || !(100 - pre.dp > g.cap) || !L) return 0;
      if (a.age >= (L.m0 === undefined ? Infinity : L.m0) || (L.coAge !== undefined && a.age >= L.coAge)) return 0;
      /* E-RV7-3: bounded by the program's own maximum loan (100% - its minimum down payment, plus the program's upfront mortgage insurance that is financed: FHA 3.5% down = 96.5% x 1.0175 of value) and by the loan actually taken; a lower down payment typed on the asset (FHA at 0%) is never exempt beyond the program maximum */
      /* E-RV7-9: on the amount the program lends on for THIS purchase (price, or for a 203(k) price + the financed rehab, at most 110% of the after-repair value), not the value; the financed upfront fee is the program's, or the asset's own up to the program's maximum (VA subsequent use 3.3%) */
      const lendOn = pre.finRehab && h.finCapex && +h.arv > 0 ? Math.min(baseAmt(h), 1.1 * h.arv) : baseAmt(h),
        fee = Math.min(Math.max(pre.upfrontMip || 0, +h.mipUp || 0), pre.feeMax || pre.upfrontMip || 0),
        maxL = ((100 - pre.dp) / 100) * (1 + fee / 100) * lendOn;
      return Math.max(0, Math.min(a.B, maxL) - (g.cap / 100) * a.valC);
    };
    /* what the pool of held assets looks like at month t (draws are the trust's line balances, charged to the assets they bought) */
    function snapOf(t) {
      const out = [];
      for (const h of bought) {
        if (!held(h, t)) continue;
        const a = st(h, t, cur[h.id]);
        if (!a) continue;
        const v = a.v,
          hi = (cur[h.id] * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0;
        const intr = (a.live ? a.B * RAT[h.id][t] : 0) + hi,
          dep = depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge),
          biz = (h.type || 'house') === 'business';
        out.push({
          h,
          a,
          tx: v.noi * a.gfi - intr - dep,
          biz,
          live: t < mergeAt[h.id],
          inc: v.noi * a.gfi,
          sched,
          hi,
          draw: cur[h.id],
          room: Math.max(0, (capOf(S, h) / 100) * (1 - g.haircut / 100) * a.val - a.B - (h.liens || 0)),
        });
      }
      return out;
    }
    /* pooled numbers for a snapshot at month t: room, line drawn, cash flow (income minus costs, loan payments and line interest), and the part of it the trust can reinvest: the trust pays the managers of businesses you do not run and the income tax on the portfolio's profit first (only when there is a personal profile) */
    const pp = S.p || null;
    const sumSnap = (sn, t) => {
      let room = 0,
        draw = 0,
        cf = 0,
        re = 0,
        bz = 0,
        nb = 0;
      const liveBiz = [];
      sn.forEach((x) => {
        room += x.room;
        draw += x.draw;
        cf += x.inc - x.sched - x.hi;
        if (x.biz) {
          bz += x.tx;
          if (x.live) {
            nb++;
            liveBiz.push(x.h);
          }
        } else re += x.tx;
      });
      const tax = pp ? portTaxAt(S, t, re, bz) : 0,
        gm = pp
          ? bizManagerPay(pp, liveBiz, Math.pow(1 + (pp.inflation || 0) / 100, t / 12))
          : 0;
      return {
        n: sn.length,
        room,
        draw,
        head: room - draw,
        cf,
        tax,
        gm,
        re,
        bz,
        sweep: Math.max(0, cf - tax - gm),
      };
    };
    /* equal (or weighted) split of x over loans, each limited to what is still owed; what no loan can take comes back */
    function spread(x, items) {
      const got = {};
      let rem = x,
        act = items.filter((i) => i.cap > 0.005 && i.w > 0);
      for (let g2 = 0; g2 < 8 && rem > 0.005 && act.length; g2++) {
        const W = act.reduce((a2, i) => a2 + i.w, 0),
          nxt = [];
        let used = 0;
        act.forEach((i) => {
          const give = Math.min(i.cap - (got[i.id] || 0), (rem * i.w) / W);
          got[i.id] = (got[i.id] || 0) + give;
          used += give;
          if (i.cap - got[i.id] > 0.005) nxt.push(i);
        });
        rem -= used;
        act = nxt;
      }
      return { got, left: Math.max(0, rem) };
    }
    /* the loan of asset h at month t starts from balance B (and refinances when it comes due) */
    function setMonth(h, t, B) {
      const id = h.id,
        L = LS[id],
        age = t - P0[id];
      if (L.m === age && !L.refi && B > 0.005) {
        L.refi = true;
        L.ir = refiRateOf(S, h) / 1200;
        L.Pr = amort(B, L.ir, refiTermOf(S, h));
      }
      /* B1: an APPLIED cash-out refinance (h.cashOut = { after, ltv, rate, term, costPct }; after = months since the asset's start) replaces this loan in month `after`: new loan = ltv % of the value then, the old balance is paid off, the costs are paid, and what is left goes to the trust's cash (COUT, added in step 1). No cashOut = this branch never runs. */
      const co = h.cashOut;
      if (co && age === Math.round(co.after) && age >= 1 && B > 0.005 && !L.co && !(+co.ltv > coCapOf(S, h) + 1e-9)) {
        /* INT3 (E-INT3-5): a business record above Settings > Max loan vs value (business) is skipped, like one that brings no cash; the Refinances page says so */
        const nl = (co.ltv / 100) * valAt(S, h, age, VADONE[id] === undefined ? undefined : VADONE[id] - P0[id]) /* VA1: the same value the plan shows (the lift once the work is done) */,
          cash = nl - B - (co.costPct / 100) * nl;
        if (nl > B && cash > 0) {
          L.co = true;
          L.P = amort(nl, co.rate / 1200, Math.max(1, Math.round(co.term)));
          L.i = co.rate / 1200;
          L.m = Infinity;
          L.refi = false;
          COUT[id] = { t, cash };
          L.coAge = age; /* FIN-NOW1: from here the asset's loan is a cash-out loan, no longer its first loan */
          B = nl;
        }
      }
      BAL[id][t] = B;
      PAY[id][t] = B > 0.005 ? (L.refi ? L.Pr : L.P) : 0;
      RAT[id][t] = L.refi ? L.ir : L.i;
    }
    const startLoan = (h, t) => {
      const B0 = balToday(h),
        m0 = matOf(h);
      LS[h.id] = {
        P: payment(h),
        i: mi(h),
        m: m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : Infinity,
        m0: m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : Infinity /* FIN-NOW1: the month (since the start) the first loan comes due and is refinanced */,
        refi: false,
        ir: 0,
        Pr: 0,
      };
      BAL[h.id] = new Array(TS + 2).fill(0);
      PAY[h.id] = new Array(TS + 2).fill(0);
      RAT[h.id] = new Array(TS + 2).fill(0);
      AUTO[h.id] = new Array(TS + 2).fill(0);
      JOBX[h.id] = new Array(TS + 2).fill(0);
      setMonth(h, t, B0);
    };
    /* balance after month t's scheduled payment and the owner's extra payment (before any automatic extra) */
    const nextBal = (h, t) => {
      const B = BAL[h.id][t];
      return B > 0.005 ? Math.max(0, B * (1 + RAT[h.id][t]) - PAY[h.id][t] - V[h.id].X) : 0;
    };
    function run() {
      P0 = {};
      sellAt = {};
      mergeAt = {};
      dr = {};
      cur = {};
      exits = {};
      fund = {};
      readyAt = {};
      bought = [];
      blocked = null;
      gateHeld = {};
      gateWaived = {};
      best = {};
      BAL = {};
      PAY = {};
      RAT = {};
      LS = {};
      COUT = {};
      VAL = [];
      VADONE = {};
      AUTO = {};
      JOBX = {};
      CALLS = new Array(TS + 1).fill(0);
      cashA = new Array(TS + 1).fill(0);
      outsideA = new Array(TS + 1).fill(0);
      reinv = new Array(TS + 1).fill(0);
      JS = new Array(TS + 1).fill(0);
      JN = new Array(TS + 1).fill(0);
      JU = new Array(TS + 1).fill(0);
      JLN = new Array(TS + 1).fill(0);
      JC = new Array(TS + 1).fill(0);
      JLO = new Array(TS + 1).fill(0);
      JSH = new Array(TS + 1).fill(0);
      JAV = new Array(TS + 1).fill(0);
      JNA = {};
      JAL = {};
      JCF = {};
      JCR = new Array(TS + 1).fill(0);
      LQ = new Array(TS + 1).fill(0);
      SALET = new Array(TS + 1).fill(0);
      hs.forEach((h) => {
        cur[h.id] = 0;
        P0[h.id] = h.status === 'owned' ? 0 : Infinity;
        exitTimes(h);
        if (h.status === 'owned') {
          bought.push(h);
          dr[h.id] = new Array(TS + 1).fill(0);
          startLoan(h, 0);
        }
      });
      const queue = queue0.filter((h) => !skipped[h.id]);
      let C = 0,
        out = 0,
        qi = 0,
        L = pp ? +pp.cash || 0 : 0,
        outPrev = 0;
      const autoPay = g.autoPay !== false,
        infl = pp ? (pp.inflation || 0) / 100 : 0,
        apy = pp ? (pp.cashApy || 0) / 1200 : 0;
      /* VA1: a planned asset's improvement budget (paid in cash) is paid AFTER the buy, in the equal amounts of vaSplit, at most one a month:
         as soon as affordable (h.vaStart null) = the first month the trust's cash, the room left on the credit line and your savings above the cushion cover the amount (rent and job pay
         fill them; option A, Austin Dec 23: the line may pay, and the app then shows a plain warning); a set start (h.vaStart = k months after the buy) = on that month and the next ones,
         the trust's cash first, then the line up to its room, and the rest out of your savings even below the cushion (short says by how much). Same order as a purchase (cash, line, savings).
         The work is done (the new appraisal and the rent increase start) at max(first amount paid + Months to finish, last amount paid + 1). */
      const openVA = (N, t) => {
        if (!vaLater(N)) return;
        const sp = vaSplit(N),
          k = vaStartOf(N);
        VAL.push({ h: N, id: N.id, budget: sp.budget, n: sp.n, amts: sp.amts, fixed: k !== null, start: t + (k || 0), buy: t, i: 0, paid: [], lastT: -1 });
        VADONE[N.id] = Infinity;
      };
      /* VA1 (E-VA1-2, L9.SB2): what a planned asset's work budget still has unpaid now (0 for owned / financed / no budget). A home sold before its work is paid never pays the rest. */
      const vaUnpaid = (id) => {
        const r = VAL.find((x) => x.id === id);
        return r ? Math.max(0, r.budget - r.paid.reduce((a, p) => a + p.amt, 0)) : 0;
      };
      let vaSav = 0; /* this month's as-soon-as-affordable amounts paid from savings: not a cost known in advance, so not in CALLS (the second pass would hold back cash for them) */
      const payVA = (t) => {
        let wait = false,
          drew = false,
          room = null; /* VA1 option A (Austin, Dec 23): the room left on the credit line also pays for the work; computed once per call, lowered by each draw */
        const o0 = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) + (g.otherDebt || 0) + vcost(t) : 0,
          roomNow = () => (room === null ? (room = bought.length ? Math.max(0, sumSnap(snapOf(t), t).head) : 0) : room);
        for (const r of VAL) {
          if (r.i >= r.n || t < r.start + (r.fixed ? r.i : 0) || r.lastT === t || !held(r.h, t)) continue;
          if (!r.fixed && wait) continue; /* one asset's amount waiting keeps the ones bought after it waiting too */
          const amt = r.amts[r.i],
            sav = pp ? Math.max(0, L - (out - outPrev) - cushionMonthsOf(pp, r.h) * o0) : Infinity,
            c = Math.min(Math.max(0, C), amt),
            d = Math.min(roomNow(), amt - c);
          if (!r.fixed && c + d + sav < amt - 1e-6) {
            wait = true;
            continue;
          }
          const rest = Math.max(0, amt - c - d);
          C -= c;
          if (d > 0) {
            drew = true;
            cur[r.id] = (cur[r.id] || 0) + d; /* the draw is charged to the asset the work is on, at the Settings line rate, like a purchase draw */
            room -= d;
          }
          out += rest;
          if (!r.fixed) vaSav += rest;
          r.paid.push({ t, amt, cash: c, line: d, savings: rest, short: pp && r.fixed ? Math.max(0, rest - sav) : 0 });
          r.i++;
          r.lastT = t;
          if (r.i >= r.n) VADONE[r.id] = Math.max(r.paid[0].t + Math.max(0, Math.round(+r.h.capexMonths || 0)), t + 1);
        }
        return room !== null && drew;
      };
      /* what next month's amounts still need beyond the trust's cash: the month's rent and job pay go there BEFORE paying the line down ('funded later from rent and job pay') */
      const vaGap = (t) => {
        let due = 0;
        for (const r of VAL) if (r.i < r.n && held(r.h, t) && t + 1 >= r.start + (r.fixed ? r.i : 0)) due += r.amts[r.i];
        return Math.max(0, due - Math.max(0, C));
      };
      for (let t = 0; t <= TS; t++) {
        if (t === 0)
          hs.forEach((h) => {
            if (h.status === 'owned' && !h.finCapex && h.capex > 0) out += h.capex;
          }); /* improvements on assets owned today are paid with outside money */
        for (const h of bought) if (COUT[h.id] && COUT[h.id].t === t && held(h, t)) C += COUT[h.id].cash; /* cash from an applied cash-out refinance goes to the trust's cash */
        /* 1) sales put net proceeds (after the sold asset's own line draw) in the trust's cash */
        for (const h of bought)
          if (sellAt[h.id] === t) {
            const a = st(h, t, cur[h.id]);
            if (!a) continue;
            const proceeds = a.val * (1 - (h.sellCost || 0) / 100) - a.B - (h.liens || 0);
            exits[h.id] = {
              month: t,
              proceeds,
              price: a.val,
              net: a.val * (1 - (h.sellCost || 0) / 100),
              age: a.depAge,
              dep: depCum(S, h, a.depAge),
              cost: costBasis(S, h),
            };
            const vaU = vaUnpaid(h.id); /* VA1 (E-VA1-2): work not paid for by the sale is neither in the cost basis nor in the cash put in */
            if (vaU > 0.005) {
              exits[h.id].cost -= vaU;
              exits[h.id].vaUnpaid = vaU;
            }
            let taxNow = 0;
            if (pp) {
              const m0 = sumSnap(snapOf(t), t);
              taxNow =
                (
                  saleTax(S, { exits, T: TS, series: { txRE: { [t]: m0.re }, txBiz: { [t]: m0.bz } } }, h) || {
                    tax: 0,
                  }
                ).tax || 0;
              SALET[t] += taxNow;
            } /* the tax on the sale is paid out of the sale proceeds (below); only what the proceeds cannot cover comes out of your savings */
            /* the proceeds (after the sold asset's own loan) go to the trust's cash; the sold asset's own line draw stays with the trust and moves to the oldest asset still held (with nothing left, cash pays it) */
            let x = proceeds;
            if (x < 0) {
              out += -x;
              x = 0;
            }
            const own = cur[h.id];
            cur[h.id] = 0;
            if (own > 0.005) {
              const o = bought.find((q) => q !== h && held(q, t));
              if (o) cur[o.id] += own;
              else {
                const p0 = Math.min(own, x);
                x -= p0;
                out += own - p0;
              }
            }
            if (taxNow > 0 && x > 0) {
              const fromSale = Math.min(taxNow, x);
              x -= fromSale;
              SALET[t] -= fromSale;
            }
            C += x;
          }
        vaSav = 0;
        payVA(t); /* VA1: work on assets bought before this month comes first */
        /* 2) the next planned asset in the list is bought when the pool can pay for it. Nothing is ever bought before an asset above it in the list: the queue is walked in list order and stops at the first one that is not ready. */
        let snap = snapOf(t);
        const out0 = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) + (g.otherDebt || 0) + vcost(t) : 0; /* BUY1: one month of your outflow: living costs, other debts, vehicles (the new asset yields no income in this test, your job continues) */
        let rsv0 = pp ? (pp.emergencyMonths || 0) * out0 : 0; /* the cash cushion stays in your savings */
        /* E-DATE1-10 ('Always buy on my date'): a planned asset whose date the user set (buyFix) is bought IN its month, wherever it is in the list and whether or not the money is there:
           the trust's cash first, then the line up to its room, and whatever is still missing comes out of your savings (they can go below the cushion or below zero; fund.short says how much). */
        for (let k = qi; k < queue.length; k++) {
          const N = queue[k];
          if (N.buyFix !== true || isFinite(P0[N.id]) || Math.max(0, Math.round(N.buyIn || 0)) > t) continue;
          const pool = bought.length > 0,
            needAmt = needClose(S, N) /* VA1: the work is paid after the buy */,
            sm = sumSnap(snap, t),
            room = Math.max(0, sm.head);
          rsv0 = pp ? cushionMonthsOf(pp, N) * out0 : 0;
          P0[N.id] = t;
          exitTimes(N);
          dr[N.id] = new Array(TS + 1).fill(0);
          startLoan(N, t);
          if (pool) {
            const C0 = C,
              useC = Math.min(C, needAmt),
              draw = Math.min(needAmt - useC, room),
              short = Math.max(0, needAmt - useC - draw);
            C -= useC;
            cur[N.id] = draw;
            out += short;
            fund[N.id] = { pool: true, n: sm.n, room, heldCash: C0, have: room + C0, cf: sm.sweep, gross: sm.cf, cash: useC, draw, need: needAmt, fixed: true, short };
          } else {
            const own = pp ? Math.max(0, L - rsv0) : needAmt;
            out += needAmt;
            fund[N.id] = { pool: false, n: 0, room: 0, cf: 0, cash: 0, draw: 0, need: needAmt, have: own, savings: pp ? Math.min(needAmt, Math.max(0, (+pp.cash || 0) - rsv0)) : needAmt, rsv: rsv0, fixed: true, short: Math.max(0, needAmt - own), cashAt: pp ? Math.max(0, L) : needAmt /* E-RV7-10: your cash on that date (savings + job money saved by then); the row never claims more */ };
          }
          bought.push(N);
          openVA(N, t);
          snap = snapOf(t);
        }
        while (qi < queue.length) {
          const N = queue[qi],
            pool = bought.length > 0;
          if (isFinite(P0[N.id])) {
            qi++; /* E-DATE1-10: bought on the user's date above */
            continue;
          }
          rsv0 = pp ? cushionMonthsOf(pp, N) * out0 : 0; /* BUY1: this asset's own cushion (months of outflow left after closing), else the Finances cushion */
          const
            bi = Math.max(0, Math.round(N.buyIn || 0)),
            base = downAmt(N) + (N.price * clPct(S, N)) / 100;
          const cap0 = N.finCapex || vaLater(N) ? 0 : Math.max(0, N.capex || 0) /* VA1: a planned asset's work is paid after the buy, not at closing */,
            needAmt = base + cap0,
            sm = sumSnap(snap, t),
            avail = Math.max(0, sm.head) + C;
          const own = pp ? Math.max(0, L - rsv0) : Infinity; /* BUY2: nothing is owned yet: the first purchase is paid from your savings above the cushion; L is the ONE savings series (today's cash plus the job money saved each month), the same one Finances and the Home breakdown show */
          if (pool && (!best[N.id] || avail > best[N.id].avail)) best[N.id] = { avail, month: t };
          if (!pool && pp && (!best[N.id] || own > best[N.id].avail)) best[N.id] = { avail: own, month: t };
          if (pool && readyAt[N.id] === undefined && avail >= needAmt - 1e-6) readyAt[N.id] = t;
          /* months between purchases (GAP2): an asset whose date the user did not set (buyIn 0) is not bought before the asset above it plus g.gap, UNLESS the plan already has the cushion: after buying, your cash (savings + the trust's cash) still covers g.gap months of the whole portfolio's carrying outflow (loan payments, line interest, property tax, insurance, HOA, upkeep and management, all before any rent). Several assets can then buy in the same month. A dated asset stays where it is. */
          const gp = Math.max(0, Math.min(36, Math.round(isFinite(+g.gap) ? +g.gap : GDEF.gap))),
            gateM = bi <= 0 && qi > 0 && isFinite(P0[queue[qi - 1].id]) ? P0[queue[qi - 1].id] + gp : 0;
          let gateOn = t < gateM;
          if (gateOn && t >= bi && pool && readyAt[N.id] !== undefined && avail >= needAmt - 1e-6) {
            const useC0 = Math.min(C, needAmt),
              vN = V[N.id];
            let outflow = ((needAmt - useC0) * hel) / 1200 + vN.P + vN.mip + Math.max(0, vN.egi - vN.noi);
            snap.forEach((x2) => {
              outflow += x2.sched + x2.hi + Math.max(0, x2.a.v.egi - x2.a.v.noi) * x2.a.gfi;
            });
            const reserve = (pp ? Math.max(0, L) : 0) + C - useC0,
              cush = pp ? cushionMonthsOf(pp, N) : gp; /* D4-2: the waiver uses the asset's OWN editable cushion (default 4 months), not the gap */
            /* D4-2: buying sooner than the gap must also keep the monthly cash flow at or above 0 and your savings not falling. Cash flow is on the same basis as the Planned page (BUY2): the whole portfolio's rent minus loans, line interest and costs, with this asset, plus the job money left after living costs and debts. Savings move by exactly that amount each month, so one number answers both. */
            const sm0 = sumSnap(snap, t),
              assetCf = sm0.cf + vN.noi - vN.P - vN.mip - ((needAmt - useC0) * hel) / 1200,
              jobCf = pp ? jobsNet(S, t) - (pp.living || 0) * Math.pow(1 + infl, t / 12) - (g.otherDebt || 0) - vcost(t) : 0,
              cfAfter = assetCf + jobCf,
              saveDelta = cfAfter,
              cu = { month: t, reserve, outflow, months: outflow > 0.005 ? reserve / outflow : Infinity, gap: gp, cushion: cush, cfAfter, saveDelta };
            if (reserve >= cush * outflow - 1e-6 && cfAfter >= -1e-6 && saveDelta >= -1e-6) {
              gateOn = false;
              gateWaived[N.id] = cu;
            } else if (!gateHeld[N.id]) gateHeld[N.id] = cu;
          }
          if (t < bi || gateOn || (pool && readyAt[N.id] === undefined)) break;
          if (pool && avail < needAmt - 1e-6) break;
          if (!pool && pp && own < needAmt - 1e-6) break;
          P0[N.id] = t;
          exitTimes(N);
          dr[N.id] = new Array(TS + 1).fill(0);
          startLoan(N, t);
          if (pool) {
            const C0 = C,
              useC = Math.min(C, needAmt);
            C -= useC;
            cur[N.id] = needAmt - useC;
            fund[N.id] = {
              pool: true,
              n: sm.n,
              room: Math.max(0, sm.head),
              heldCash: C0,
              have: avail,
              cf: sm.sweep,
              gross: sm.cf,
              cash: useC,
              draw: needAmt - useC,
              need: needAmt,
            };
          } else {
            const nd = base + cap0;
            out += nd;
fund[N.id] = {
              pool: false,
              n: 0,
              room: 0,
              cf: 0,
              cash: 0,
              draw: 0,
              need: nd,
              have: pp ? own : nd,
              savings: pp ? Math.min(nd, Math.max(0, (+pp.cash || 0) - rsv0)) : nd,
              rsv: rsv0,
            };
          }
          bought.push(N);
          openVA(N, t);
          qi++;
          snap = snapOf(t);
        }
        if (payVA(t)) snap = snapOf(t); /* VA1: the first amount of an asset bought this month, from what is left after closing; a line draw is in this month's interest and room, like a purchase draw */
        /* 3) record the state and sweep the month's pooled cash flow. Order of use: (a) pay the trust's line down (oldest draw first); (b) while a planned asset is still waiting, hold the rest as cash for it; (c) once nothing is left to buy, the rest goes to each
           asset's own loan as an automatic extra payment, in proportion to the cash flow each asset earned. Your job money left after living costs and your cash cushion follows the same order, but is split equally across the loans. */
        snap.forEach((x) => {
          dr[x.h.id][t] = cur[x.h.id];
        });
        cashA[t] = C;
        outsideA[t] = out;
        const sm1 = sumSnap(snap, t),
          cf = sm1.sweep,
          pending = qi < queue.length || VAL.some((r) => r.i < r.n && held(r.h, t)) /* VA1: work still to pay keeps the month's money as cash for it */,
          cap = {};
        let anyLoan = false;
        snap.forEach((x) => {
          const b = nextBal(x.h, t);
          if (b > 0.005) {
            cap[x.h.id] = b;
            anyLoan = true;
          }
        });
        const payLine = (amt) => {
          let y = amt;
          for (const h of bought) {
            if (y <= 0) break;
            if (!held(h, t) || !(cur[h.id] > 0)) continue;
            const pay = Math.min(cur[h.id], y);
            cur[h.id] -= pay;
            y -= pay;
          }
          return y;
        };
        const toVA = cf > 0 && VAL.length ? Math.min(cf, vaGap(t)) : 0; /* VA1 */
        C += toVA;
        let x = cf > 0 ? payLine(cf - toVA) : 0;
        if (cf > 0 && pending) {
          C += x;
          x = 0;
        } /* x = the part of the pooled cash flow left once the line is paid and nothing is waiting: it is yours unless it can go to a loan */
        let Xu = 0;
        snap.forEach((x2) => {
          if (x2.a.live) Xu += x2.a.v.X;
        });
        const liv = pp ? (pp.living || 0) * Math.pow(1 + infl, t / 12) : 0,
          dbt = pp ? (g.otherDebt || 0) + vcost(t) : 0,
          inc = jobsNet(S, t),
          port = sm1.cf - sm1.tax - sm1.gm;
        let intr = 0,
          cI = 0,
          oT = 0,
          pCand = x,
          jCand = 0,
          scale = autoPay ? 1 : 0;
        if (pp) {
          /* Your own month first: take-home pay minus living costs, other debts and your extra payments (a portfolio loss comes out of it too). If that is not enough to live on, the portfolio profit left over pays for living first. What is left after that
             goes to the loans (profit in proportion to what each asset earned, job money equally), as long as your cash stays at or above the emergency cushion. */
          intr = t > 0 ? Math.max(0, L + cashA[t - 1]) * apy : 0;
          cI = pp.capital.reduce((a2, c) => a2 + (c.month === t ? c.amount : 0), 0);
          oT = pp.planned.reduce((a2, c) => a2 + (c.month === t ? c.amount : 0), 0);
          const calls = out - outPrev + oT + SALET[t] - cI - intr,
            G = inc - liv - dbt - Xu + Math.min(0, port),
            rsv = (pp.emergencyMonths || 0) * (liv + dbt);
          CALLS[t] = Math.max(0, out - outPrev - vaSav + oT + SALET[t]); /* one-time costs this month (VA1: not the work paid when affordable) */
          const cand = pending ? (bought.length ? Math.max(0, G) : 0) : Math.max(0, G + x);
          /* with nothing owned yet there is no trust to send job money to: it stays in your cash for the first purchase */ pCand =
            pending ? 0 : Math.min(x, cand);
          jCand = cand - pCand;
          const flow =
            inc -
            liv -
            dbt -
            Xu +
            port -
            (t > 0 ? reinv[t - 1] : 0) +
            intr +
            cI -
            oT -
            (out - outPrev) -
            SALET[
              t
            ]; /* what your cash does this month before the loan money; your cash after = L + flow - what moves, and the trust's cash (cashA[t]) counts in the cushion */
          scale =
            autoPay && cand > 0
              ? Math.min(cand, Math.max(0, L + cashA[t] + flow - rsv - (FUT ? FUT[t] : 0))) / cand
              : 0;
          JN[t] = inc - liv - dbt - Xu;
          /* FUT = costs still to come (one-time expenses, sale taxes, outside cash for purchases): that money stays in your cash */ JS[
            t
          ] = Math.max(0, G);
        }
        let pSpent = 0;
        if (!pending && pCand > 0.005 && scale > 0 && anyLoan) {
          const r = spread(
            pCand * scale,
            snap.map((x2) => ({
              id: x2.h.id,
              w: Math.max(0, x2.inc - x2.sched - x2.hi),
              cap: cap[x2.h.id] || 0,
            })),
          );
          Object.keys(r.got).forEach((id) => {
            AUTO[id][t] = r.got[id];
            cap[id] -= r.got[id];
            pSpent += r.got[id];
          });
        }
        if (cf > 0) reinv[t] = cf - (x - pSpent);
        if (pp && autoPay) {
          const J0 = Math.max(0, jCand * scale);
          let J = J0,
            want = 0;
          /* your own amount for a home (jobPay, set on its page) is paid to that loan first, never more than the loan, never more than the job money there is; what it could not get is recorded (JSH) so the page can warn */
          const jfac = Math.pow(
            1 + infl,
            t / 12,
          ); /* the amount is in today's dollars (2026*), like everything the page shows; the plan works in future dollars, so it grows with the cost increase */
          /* AL1: each owned asset gets its own amount: what you typed (jobPay), or with nothing typed (Auto) just enough to cash-flow +$50/mo today (recomputed every month as costs rise). Filled in buy order from the job money there is. The part that covers the asset's own negative cash flow is already paid by the pool, so it is counted but stays in the leftover; the rest pays this loan down. */
          JAV[t] = J0;
          let R = J0,
            need = 0,
            took = 0;
          snap.forEach((x2) => {
            const cfa = x2.inc - x2.sched - x2.hi,
              jp0 = x2.h.jobPay,
              jp = jp0 === null || jp0 === undefined ? Math.max(0, 50 * jfac - cfa) : jp0 * jfac,
              take = Math.min(jp, R),
              cov = Math.min(take, Math.max(0, -cfa)),
              give = Math.min(take - cov, cap[x2.h.id] || 0);
            JNA[x2.h.id] = JNA[x2.h.id] || new Array(TS + 1).fill(0);
            JAL[x2.h.id] = JAL[x2.h.id] || new Array(TS + 1).fill(0);
            JCF[x2.h.id] = JCF[x2.h.id] || new Array(TS + 1).fill(0);
            JCF[x2.h.id][t] = cfa;
            JNA[x2.h.id][t] = jp;
            JAL[x2.h.id][t] = take;
            need += jp;
            R -= take;
            took += take;
            if (give > 0.005) {
              JOBX[x2.h.id][t] += give;
              cap[x2.h.id] -= give;
              JLO[t] += give;
              J -= give;
            }
          });
          JSH[t] = Math.max(0, need - took);
          const toVA2 = J > 0 && VAL.length ? Math.min(J, vaGap(t)) : 0; /* VA1: job pay for the work comes before paying the line down */
          C += toVA2;
          JC[t] += toVA2;
          let y = payLine(J - toVA2);
          JLN[t] = J - toVA2 - y;
          if (pending) {
            C += y;
            JC[t] = y + toVA2; /* E-INT8-8: the job pay sent to cash for the renovation (toVA2) stays in the cash figure */
            y = 0;
          } else if (y > 0.005 && anyLoan) {
            const r = spread(
              y,
              snap.map((x2) => ({
                id: x2.h.id,
                w: x2.h.jobPay === null || x2.h.jobPay === undefined ? 1 : 0 /* a home with its own typed amount (even 0) is out of the equal split */,
                cap: cap[x2.h.id] || 0,
              })),
            );
            Object.keys(r.got).forEach((id) => {
              JOBX[id][t] += r.got[id];
              cap[id] -= r.got[id];
              JLO[t] += r.got[id];
            });
            y = r.left;
          }
          JU[t] = J0 - y;
        }
        if (pp) {
          L +=
            inc -
            liv -
            dbt -
            Xu +
            port -
            (t > 0 ? reinv[t - 1] : 0) -
            JU[t] +
            intr +
            cI -
            oT -
            (out - outPrev) -
            SALET[t];
          LQ[t] = L;
        }
        outPrev = out;
        /* 4) next month's loan balances: the scheduled payment, your extra, and the automatic extra from the asset's own profit and from your job */
        for (const h of bought) {
          if (!held(h, t) || !(BAL[h.id][t] > 0.005) || t + 1 > TS) continue;
          /* a loan keeps running through the month an asset is sold: the sale pays off its balance */ setMonth(
            h,
            t + 1,
            Math.max(0, nextBal(h, t) - (AUTO[h.id][t] || 0) - (JOBX[h.id][t] || 0)),
          );
        }
      }
      blocked = qi < queue.length ? queue[qi] : null;
    }
    const keepBest =
      {}; /* the closest an unfunded asset got to its cash (recorded in the run where it blocked the queue; the final run leaves it out) */
    const settle = () => {
      for (let i = 0; i <= queue0.length + 1; i++) {
        run();
        if (!blocked) break;
        if (best[blocked.id]) keepBest[blocked.id] = best[blocked.id];
        skipped[blocked.id] = 1;
      }
    };
    settle();
    if (pp && g.autoPay !== false && CALLS.some((c) => c > 0.5)) {
      /* second pass: now the costs still to come are known, so loan payments never use up the cash they need */
      FUT = new Array(TS + 2).fill(0);
      for (let t = TS - 1; t >= 0; t--) FUT[t] = FUT[t + 1] + CALLS[t + 1];
      settle();
    }
    const sellKeys = hs.map((h) => (isFinite(sellAt[h.id]) ? sellAt[h.id] : 0)),
      mergeKeys = hs.map((h) => (isFinite(mergeAt[h.id]) ? mergeAt[h.id] : 0));
    const finiteBuys = hs.map((h) => P0[h.id]).filter(isFinite);
    const lastEvent = Math.max(0, ...finiteBuys, ...sellKeys, ...mergeKeys);
    const lastBuy = finiteBuys.length ? Math.max.apply(null, finiteBuys) : 0;
    const planEnd = Math.max(planM, lastBuy); /* GAP2: if the last purchase lands after the plan's end, the plan is extended to include it */
    const T = Math.min(TS, g.horizon, Math.max(120, lastEvent + 60, planEnd));
    const keys = [
      'nw',
      'monthly',
      'extra',
      'noi',
      'ds',
      'cf',
      'cfx',
      'debt',
      'value',
      'valueC',
      'rent',
      'dsti',
      'dti',
      'dtiInc',
      'dtiDebt',
      'count',
      'outside',
      'sav',
      'cash',
      'intr',
      'dep',
      'txRE',
      'txBiz',
      'debtX',
      'debtXn',
    ];
    const s = {};
    keys.forEach((k) => (s[k] = new Array(T + 1).fill(0)));
    const dpCash = new Array(T + 1).fill(0),
      savA = new Array(T + 1).fill(0);
    for (let t = 1; t <= T; t++)
      dpCash[t] =
        reinv[
          Math.min(TS, t - 1)
        ]; /* pooled cash flow that moved into the trust (line paydown or cash) is no longer yours to spend */
    for (let t = 0; t <= T; t++) {
      let incAdd = 0,
        debtAdd = 0;
      const xs = []; /* E-RV7-3: the first loans that would get the FIN-NOW1 allowance this month */
      for (const h of hs) {
        if (!held(h, t)) continue;
        const a = st(h, t);
        if (!a) continue;
        const { v } = a,
          hi = (a.heloc * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0,
          ex = a.live ? v.X : 0,
          rentG = rentIn(h) * a.gfi,
          reimbG = v.reimb * a.gfi;
        const intr = (a.live ? a.B * RAT[h.id][t] : 0) + hi,
          dep = depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge),
          tx = v.noi * a.gfi - intr - dep;
        s.intr[t] += intr;
        s.dep[t] += dep;
        if ((h.type || 'house') === 'business') s.txBiz[t] += tx;
        else s.txRE[t] += tx;
        s.count[t]++;
        s.value[t] += a.val;
        s.valueC[t] += a.valC;
        s.debt[t] += a.B + (h.liens || 0) + a.heloc;
        const fx = firstLoanOver(h, a);
        if (fx > 0) xs.push({ fx, p: isFinite(P0[h.id]) ? P0[h.id] : -Infinity });
        s.nw[t] += a.val - a.B - (h.liens || 0) - a.heloc;
        s.noi[t] += v.noi * a.gfi;
        s.ds[t] += sched + hi;
        s.extra[t] += ex;
        s.rent[t] += rentG;
        s.monthly[t] += sched + ex + v.escrow + hi;
        s.dsti[t] += sched + v.escrow + hi;
        const net = (g.rentCount / 100) * (rentG + reimbG) - (sched + v.escrow + hi);
        if (net >= 0) incAdd += net;
        else debtAdd += -net;
      }
      /* E-RV7-3: the programs that lend above the cap (FHA, 203(k), VA) are for the home you live in, and you live in one home at a time: only ONE first loan gets the allowance in a month (the one bought first, list order on a tie); every other such first loan counts in full (debtXn says how many) */
      const rxf = RX ? RX.fx(t) : 0; /* SEP1: a home you already live in on such a loan has the allowance first */
      if (rxf > 0) xs.push({ fx: rxf, p: -Infinity, real: true });
      if (xs.length) {
        xs.sort((x, y) => (y.real ? 1 : 0) - (x.real ? 1 : 0) || x.p - y.p);
        s.debtX[t] = xs[0].fx;
        s.debtXn[t] = xs.length - 1 + (RX ? RX.fxn(t) : 0);
      }
      savA[t] = pp ? (t === 0 ? (+pp.cash || 0) - outsideA[0] : LQ[t]) : 0;
      s.nw[t] = netWorth(
        s.nw[t],
        savA[t],
        cashA[t],
      ); /* plan net worth = equity + your savings + the trust's cash, the same formula as today's (todayTotals). Month 0 = today's savings less what is paid out of them that month; later months = the plan's savings after every cost, so a purchase month drops net worth only by its closing costs */
      if (VS) s.nw[t] += VS.nw[Math.min(t, TS + 1)]; /* VH2: vehicles' worth minus their loans */
      s.sav[t] = savA[t];
      s.cash[t] = cashA[t];
      s.outside[t] = outsideA[t];
      s.cf[t] = s.noi[t] - s.ds[t];
      s.cfx[t] = s.cf[t] - s.extra[t];
      const inc = (g.p1 + g.p2) / 12 + jobsGross(S, t) + incAdd + (RX ? RX.inc(t) : 0) /* SEP1: lenders count the homes you already own: their rent and their loans */,
        debts = g.otherDebt + housingAt(S, t) + debtAdd + (RX ? RX.debt(t) : 0) + (VS ? VS.pay[Math.min(t, TS + 1)] : 0); /* VH2: vehicle loan payments are debt */
      s.dtiInc[t] = inc;
      s.dtiDebt[t] = debts;
      s.dti[t] = inc > 0 ? Math.min(999, (debts / inc) * 100) : debts > 0 ? 999 : 0;
    }
    const at = (t) => {
      t = Math.max(0, Math.min(T, Math.round(t)));
      const o = { month: t };
      keys.forEach((k) => (o[k] = s[k][t]));
      if (VS) o.vcost = VS.cost[Math.min(t, TS + 1)]; /* VH2: this month's vehicle loans, insurance and upkeep (the year column of the Timeline takes them off the cash flow) */
      o.cltv = o.valueC ? (o.debt / o.valueC) * 100 : 0;
      if (RX) {
        o.xDebt = RX.bal(t);
        o.xValueC = RX.valC(t);
      } /* SEP1: the loans and value of what you own today, counted in the cap test below and nowhere else */
      const cD = o.debt + (o.xDebt || 0),
        cV = o.valueC + (o.xValueC || 0);
      o.cltvCap = cV ? (Math.max(0, cD - o.debtX) / cV) * 100 : 0; /* FIN-NOW1: the debt the Debt vs value cap is tested on (first loans their program lets go above the cap are counted only up to the cap) */
      o.dscr = o.ds ? o.noi / o.ds : 0;
      return o;
    };
    /* every asset's contribution to the portfolio totals at month t; the entries sum exactly to the series values */
    const assetsAt = (t) => {
      t = Math.min(T, Math.round(t));
      const list = hs
        .map((h) => {
          if (!held(h, t)) return null;
          const a = st(h, t);
          if (!a) return null;
          const v = a.v,
            hi = (a.heloc * hel) / 1200,
            sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0,
            ex = a.live ? v.X : 0,
            inc = v.noi * a.gfi;
          return {
            id: h.id,
            addr: h.addr,
            type: h.type || 'house',
            equity: a.val - a.B - (h.liens || 0) - a.heloc,
            value: a.val,
            debt: a.B + (h.liens || 0) + a.heloc,
            payment: sched + ex + v.escrow + hi,
            cf: inc - sched - hi,
            income: inc,
            extra: ex,
          };
        })
        .filter(Boolean);
      if (Math.abs(savA[t]) > 0.5)
        list.push({
          id: '__savings',
          addr: 'Your savings',
          type: 'cash',
          equity: savA[t],
          value: 0,
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      if (VS && Math.abs(VS.nw[Math.min(t, TS + 1)]) > 0.5)
        list.push({
          id: '__vehicles',
          addr: 'Your vehicles',
          type: 'cash',
          equity: VS.nw[Math.min(t, TS + 1)],
          value: 0,
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      if (s.cash[t] > 0.5)
        list.push({
          id: '__cash',
          addr: 'Cash in the trust',
          type: 'cash',
          equity: s.cash[t],
          value: s.cash[t],
          debt: 0,
          payment: 0,
          cf: 0,
          income: 0,
        });
      return list;
    };
    /* the pool at the END of month t: how many assets, borrowing room, line drawn, room left, pooled monthly cash flow, cash held */
    const poolAt = (t) => {
      t = Math.max(0, Math.min(TS, Math.round(t)));
      const sn = [];
      for (const h of bought) {
        if (!held(h, t)) continue;
        const a = st(h, t);
        if (!a) continue;
        const v = a.v,
          hi = (a.heloc * hel) / 1200,
          sched = a.live ? PAY[h.id][t] + mipNow(h, a) : 0;
        sn.push({
          h,
          inc: v.noi * a.gfi,
          sched,
          hi,
          draw: a.heloc,
          biz: (h.type || 'house') === 'business',
          live: t < mergeAt[h.id],
          tx:
            v.noi * a.gfi -
            ((a.live ? a.B * RAT[h.id][t] : 0) + hi) -
            (depCum(S, h, a.depAge + 1) - depCum(S, h, a.depAge)),
          room: Math.max(0, (capOf(S, h) / 100) * (1 - g.haircut / 100) * a.val - a.B - (h.liens || 0)),
        });
      }
      const m = sumSnap(sn, t);
      return {
        month: t,
        n: m.n,
        room: m.room,
        drawn: m.draw,
        head: Math.max(0, m.head),
        cf: m.cf,
        tax: m.tax,
        gm: m.gm,
        sweep: m.sweep,
        cash: cashA[t],
      };
    };
    const order = queue0.filter((h) => !skipped[h.id]).concat(queue0.filter((h) => skipped[h.id]));
    const funds = {};
    hs.forEach((h) => {
      funds[h.id] = !!(fund[h.id] && fund[h.id].pool);
    });
    const trust = {};
    let prevM = 0,
      tPrev = null; /* tPrev = purchase month of the planned asset above (null for the first) */
    hs.forEach((h) => {
      if (h.status === 'owned') return;
      const m = P0[h.id],
        f = fund[h.id] || null,
        bi = Math.max(0, Math.round(h.buyIn || 0)),
        gp0 = Math.max(0, Math.min(36, Math.round(isFinite(+g.gap) ? +g.gap : GDEF.gap))),
        rd = readyAt[h.id] === undefined ? Infinity : readyAt[h.id];
      /* month = the one clock everywhere: months from today. ready = the first month the pool could pay (room + cash >= need); month = ready, or the 'not before' month if that is later (held = true). */
      trust[h.id] = {
        month: m,
        ready: rd,
        held: isFinite(m) && isFinite(rd) && m > rd && bi > 0 && !(f && f.fixed),
        gated: isFinite(m) && isFinite(rd) && m > rd && bi <= 0 && gp0 > 0 && tPrev !== null && !!gateHeld[h.id],
        gapWaived: isFinite(m) && !!gateWaived[h.id] && gateWaived[h.id].month === m ? gateWaived[h.id] : null,
        gapHeld: gateHeld[h.id] || null,
        gap: gp0,
        gateFrom: tPrev,
        buyIn: bi,
        ok: isFinite(m),
        pooled: funds[h.id],
        n: f ? f.n : 0,
        room: f ? f.room : 0,
        cf: f ? f.cf : 0,
        cash: f ? f.cash : 0,
        draw: f ? f.draw : 0,
        heldCash: f ? f.heldCash : 0,
        have: f ? f.have : 0,
        need: f ? f.need : needClose(S, h),
        savings: f ? f.savings || 0 : 0,
        rsv: f ? f.rsv || 0 : 0,
        gross: f ? f.gross : 0,
        best: best[h.id] || keepBest[h.id] || null,
      };
      if (f && f.fixed) Object.assign(trust[h.id], { fixed: true /* E-DATE1-10: bought on the user's date (buyFix) */, short: f.short || 0 /* what was missing of the cash to close on that date (came out of your savings) */ }, f.cashAt !== undefined ? { cashAt: f.cashAt } : {}); /* only on such an asset, so every other plan record is exactly what it was */
      if (isFinite(m)) tPrev = m;
    });
    /* loans: balance at any month, and the month each loan is paid off (with the extra from your own profit and your job); 0 = no loan, Infinity = not within the plan horizon */
    const loanEnd = {},
      balAt = (id, t) => (BAL[id] ? BAL[id][Math.max(0, Math.min(TS, Math.round(t)))] || 0 : 0);
    hs.forEach((h) => {
      const p = P0[h.id];
      if (!isFinite(p)) {
        loanEnd[h.id] = Infinity;
        return;
      }
      let e = Infinity;
      for (let t = p; t <= TS; t++)
        if (!(BAL[h.id][t] > 0.005)) {
          e = t;
          break;
        }
      loanEnd[h.id] = e;
    });
    const shareAt = (A) => (id, t) => (A[id] ? A[id][Math.max(0, Math.min(TS, Math.round(t)))] || 0 : 0);
    const firstPos = (A) => (id) => {
      const a = A[id];
      if (!a) return -1;
      for (let t = 0; t <= TS; t++) if (a[t] > 0.005) return t;
      return -1;
    };
    const jobs = {
      short: JSH.slice(0, T + 1),
      surplus: JS.slice(0, T + 1),
      net: JN.slice(0, T + 1) /* BUY2: your job's monthly cash flow, signed: take-home pay minus living costs, other debts, vehicles and extra payments (the part of the total cash flow that is not rent) */,
      avail: JAV.slice(0, T + 1),
      used: JU.slice(0, T + 1),
      line: JLN.slice(0, T + 1),
      cash: JC.slice(0, T + 1),
      loans: JLO.slice(0, T + 1),
      credit: JCR.slice(0, T + 1),
      liquid: LQ.slice(0, T + 1),
    };
    const rows = queue0.map((h) => {
      const m = P0[h.id],
        r = {
          id: h.id,
          target: h.id,
          start: prevM,
          locM: isFinite(m) ? Math.max(0, m - prevM) : Infinity,
          end: m,
          ok: isFinite(m),
          funds: funds[h.id],
          ready: trust[h.id].ready,
        };
      if (isFinite(m)) prevM = Math.max(prevM, m);
      return r;
    });
    let worst = { dti: 0, month: 0 };
    for (let t = 0; t <= T; t++) if (s.dti[t] > worst.dti) worst = { dti: s.dti[t], month: t };
    let extraLater = 0;
    hs.forEach((h) => {
      const v = V[h.id];
      if (isFinite(P0[h.id]) && P0[h.id] > 0 && v.L > 0 && v.payoff > 0) extraLater += v.X;
    });
    const res = {
      dpCash,
      jobUsed: jobs.used,
      outsideTotal: s.outside[T],
      extraNow: s.extra[0],
      extraLater,
      purchase: P0,
      sellAt,
      mergeAt,
      exits,
      series: s,
      T,
      lastBuy,
      lastEvent,
      planM: Math.min(T, planEnd),
      planMSet: Math.min(T, planM) /* the plan years the user set; planM above is that or, when the last purchase lands later, the extended end that includes it */,
      today: at(0),
      final: at(Math.min(T, lastEvent)),
      horizon: at(Math.min(T, planEnd)),
      saleTaxPersonal: SALET.slice(0, T + 1) /* sale tax the proceeds could not cover (comes out of savings) */,
      at,
      assetsAt,
      poolAt,
      snap: assetsAt(Math.min(T, planEnd)),
      rows,
      jobs,
      loanEnd,
      balAt,
      autoAt: shareAt(AUTO),
      jobAt: shareAt(JOBX),
      jobWantAt: (id, t) => (JNA[id] ? JNA[id][t] || 0 : 0),
      jobCfAt: (id, t) => (JCF[id] ? JCF[id][t] || 0 : 0),
      jobGivenAt: (id, t) => (JAL[id] ? JAL[id][t] || 0 : 0),
      autoFrom: firstPos(AUTO),
      jobFrom: firstPos(JOBX),
      jobWantFrom: firstPos(JNA),
      funds,
      fundedByLOC: funds,
      trust,
      V,
      worst,
      unfunded: hs.filter((h) => !isFinite(P0[h.id])).map((h) => h.id),
      skipped: Object.keys(skipped),
      queue: order.map((h) => h.id),
    };
    /* VA1: the value-add schedule of each planned asset (none = no budget, owned, or financed in the loan): budget, the equal amounts, when each was paid (cash = trust's cash, savings = your savings), first / last month paid, done = the month the lift starts (Infinity = not paid for within the plan), left = not paid for */
    res.va = {};
    VAL.forEach((r) => {
      const ps = r.paid;
      res.va[r.id] = {
        budget: r.budget,
        n: r.n,
        amts: r.amts.slice(),
        fixed: r.fixed,
        buy: r.buy,
        start: r.start,
        paid: ps.map((p) => Object.assign({}, p)),
        first: ps.length ? ps[0].t : Infinity,
        last: ps.length ? ps[ps.length - 1].t : Infinity,
        done: VADONE[r.id],
        left: Math.max(0, Math.round((r.budget - ps.reduce((a, p) => a + p.amt, 0)) * 100) / 100),
        atBuy: Math.max(0, Math.round((r.budget - ps.filter((p) => p.t === r.buy).reduce((a, p) => a + p.amt, 0)) * 100) / 100) /* still to fund after the buy month */,
        short: ps.reduce((a, p) => a + p.short, 0),
        line: Math.round(ps.reduce((a, p) => a + (p.line || 0), 0) * 100) / 100 /* VA1 option A: how much of the work the credit line paid (the app warns when > 0) */,
      };
      if (trust[r.id]) trust[r.id].va = res.va[r.id];
    });
    if (RX) res.realLoad = RX; /* SEP1: only on a planned-only copy with owned assets */
    if (VS) res.veh = VS; /* VH2: only present when vehicles are fed in, so a plan without them is byte-identical to before */
    /* CASH PROFIT of a sold asset = what the sale leaves in cash (sale price - selling costs - the loan and liens paid off) - the tax on the sale - the cash you put in (down payment + closing costs + improvements paid in cash, only the part paid before the sale: VA1). exits[id].profit; a loss is negative. */
    hs.forEach((h) => {
      const ex = exits[h.id];
      if (!ex) return;
      const sx = saleTax(S, res, h);
      ex.tax = sx ? sx.tax : 0;
      ex.cashIn = needFor(S, h) - (ex.vaUnpaid || 0); /* VA1 (E-VA1-2): only the work paid before the sale */
      ex.profit = ex.proceeds - ex.tax - ex.cashIn;
    });
    return res;
  }

