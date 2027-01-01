  /* SEP1 round 2: the same home on both pages. Real and Planned are two separate portfolios, so a home that is on both is two assets, one in each:
     - a planned asset you buy STAYS in Planned and a copy of it goes on Real (buyCopy);
     - 'Load my Real homes into Planned' puts a planned copy of each Real home at the end of the plan (planFromReal).
     The planned one keeps h.realId = the id of its Real twin (additive; it also stays after the Real one is deleted, so the app never adds it again by itself). Two assets with the same address are twins too. */
  const NAMELESS = /^(untitled|new (home|commercial property|business)\b)/;
  function addrKey(h) {
    const a = String((h && h.addr) || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return !a || (h && h.area) || NAMELESS.test(a) ? '' : a; /* a default name or an area-only name ('Home in 30101') does not say which home it is */
  }
  function isTwin(planned, real) {
    if (planned.realId && planned.realId === real.id) return true;
    const k = addrKey(planned);
    return !!k && k === addrKey(real);
  }
  const realTwin = (S, h) => (S.houses || []).find((r) => r.status === 'owned' && r.id === h.realId) || (S.houses || []).find((r) => r.status === 'owned' && isTwin(h, r)) || null;
  const planTwin = (S, r) => (S.houses || []).find((h) => h.status !== 'owned' && h.realId === r.id) || (S.houses || []).find((h) => h.status !== 'owned' && isTwin(h, r)) || null;
  function freeId(list, want) {
    let id = want,
      n = 2;
    while (list.some((h) => h.id === id)) id = want + n++;
    return id;
  }
  /* a planned asset was bought: it stays in Planned, and Real gets one copy. A home that is already on Real is only linked: nothing there is changed or added. o = { on: 'YYYY-MM-DD' the day it was bought, paid: months since }. Returns { id, added } (null: no such planned asset). */
  function buyCopy(S, id, o) {
    const h = S.houses.find((x) => x.id === id && x.status !== 'owned');
    if (!h) return null;
    const have = realTwin(S, h);
    if (have) {
      h.realId = have.id;
      return { id: have.id, added: false };
    }
    const c = JSON.parse(JSON.stringify(h));
    c.id = freeId(S.houses, id + '-r');
    ['realId', 'buyFix', 'buyYm', 'buyPin'].forEach((k) => delete c[k]);
    Object.assign(c, { status: 'owned', buyIn: 0, target: '', paid: Math.max(0, Math.round((o && +o.paid) || 0)), boughtOn: (o && o.on) || null });
    const into = c.mergeInto && S.houses.find((x) => x.id === c.mergeInto),
      twin = into && into.status !== 'owned' && realTwin(S, into);
    if (twin) c.mergeInto = twin.id;
    S.houses.push(c);
    register(S, c);
    h.realId = c.id;
    return { id: c.id, added: true };
  }
  /* planned assets whose own pinned buy month (h.buyYm, set by the user) has come and that were never copied to Real. Only a month pinned in this version or later counts (h.buyPin = h.buyYm, E-SEP1-6): a pin from before keeps its old meaning, the plan buys it that month and Real is not touched. A date the plan picks itself moves with the plan, so it never counts as bought. */
  const dueCopies = (S, todayIso) => (S.houses || []).filter((h) => h.status !== 'owned' && h.buyFix === true && !h.realId && ymOk(h.buyYm) && h.buyPin === h.buyYm && ymIndex(todayIso, h.buyYm) <= 0);
  /* the owned assets that have no planned twin yet, in Real's order */
  const realToPlan = (S) => (S.houses || []).filter((r) => r.status === 'owned' && !planTwin(S, r));
  /* one tap: a planned copy of each of them after everything already planned. Nothing on Real changes and nothing planned is replaced or moved. Returns the new ids. */
  function planFromReal(S) {
    const map = {},
      made = realToPlan(S).map((r) => {
        const c = JSON.parse(JSON.stringify(r));
        c.id = map[r.id] = freeId(S.houses, r.id + '-p');
        Object.assign(c, { status: 'planned', paid: 0, buyIn: 0, boughtOn: null, target: '', realId: r.id });
        S.houses.push(c);
        register(S, c);
        return c;
      });
    made.forEach((c) => {
      if (map[c.mergeInto]) c.mergeInto = map[c.mergeInto];
    });
    return made.map((c) => c.id);
  }
