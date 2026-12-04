/* Austin's bug report part 2, group C (+B3): consistency and validation rules in the engine. Used by logic-grade.js (category L10, ids L10.61-64) and runnable on its own against any engine copy.
   C1 kind counts (a fourplex, duplexes and a pack are not 'single-family homes'), C3 assumption ranges (Max loan vs value 0-100, LTV 0-100, rates not negative, a job must end after it starts), B3 required Add fields. */
const clone = (o) => JSON.parse(JSON.stringify(o));
exports.checks = (E) => ({
  'L10.61': { name: 'Summaries count the real kinds: E.kindGroups splits single-family homes, multi-family buildings (duplex, fourplex ...), packs of houses, commercial and businesses; a fourplex, two duplexes and a 5-house pack are never "single-family homes"', fn: () => {
    if (!E.kindGroups) return { pass: false, detail: 'E.kindGroups missing' };
    const S = E.normalize(E.seedPlan()); S.houses = [];
    const add = (t, l, o) => { const h = E.newAsset(t, l, o); E.register(S, h); S.houses.push(h); return h; };
    add('house', 'conv30', { addr: 'SFH', price: 200000, rent: 1800 });
    add('house', undefined, Object.assign({ kind: 'multi', units: 4 }, E.mfDefaults(4, false)));
    add('house', undefined, Object.assign({ kind: 'multi', units: 2 }, E.mfDefaults(2, false)));
    add('house', undefined, Object.assign({ kind: 'multi', units: 2 }, E.mfDefaults(2, false)));
    add('house', undefined, Object.assign({ kind: 'multi', units: 5, pack: true }, E.mfDefaults(5, true)));
    add('commercial'); add('business');
    const g = E.kindGroups(S, S.houses.map((h) => h.id)), by = {}; g.forEach((x) => { by[x.key] = x; });
    const ok = by.single && by.single.n === 1 && by.multi && by.multi.n === 3 && by.pack && by.pack.n === 1 && by.commercial.n === 1 && by.business.n === 1 && g.length === 5 && !/single/i.test(by.multi.label) && !/single/i.test(by.pack.label);
    const only = E.kindGroups(S, [S.houses[1].id]);
    return { pass: !!ok && only.length === 1 && only[0].key === 'multi', detail: JSON.stringify(g.map((x) => [x.key, x.n, x.label])) };
  } },
  'L10.62': { name: 'Ranges: E.rangeCheck refuses Max loan vs value (and the business one) outside 0-100%, down payment / LTV outside 0-100%, negative rates, and returns null for good values', fn: () => {
    if (!E.rangeCheck) return { pass: false, detail: 'E.rangeCheck missing' };
    const S = E.normalize(E.seedPlan()), id = S.houses[0].id, bad = [];
    const must = (p, v, why) => { const m = E.rangeCheck(S, p, v); if (typeof m !== 'string' || !m) bad.push(p + '=' + v + ' accepted (' + why + ')'); };
    const fine = (p, v) => { const m = E.rangeCheck(S, p, v); if (m !== null) bad.push(p + '=' + v + ' refused: ' + m); };
    must('g.cap', 150, 'max loan vs value 150%'); must('g.cap', -5, 'negative'); must('g.capBiz', 101, '101%'); fine('g.cap', 85); fine('g.cap', 100); fine('g.capBiz', 50);
    must('h.' + id + '.dp', 120, 'down payment 120%'); must('h.' + id + '.dp', -1, 'negative'); fine('h.' + id + '.dp', 25); fine('h.' + id + '.dp', 0); must('a.add.dp', 101, 'add screen down payment');
    must('h.' + id + '.rate', -0.5, 'negative rate'); fine('h.' + id + '.rate', 6.75); must('g.hrate', -1, 'negative line rate'); must('g.refiRate', -1, 'negative refi rate'); must('h.' + id + '.rate', 101, 'rate over 100');
    fine('h.' + id + '.growth', -3); /* appreciation may be negative */
    return { pass: !bad.length, detail: bad.join('; ') };
  } },
  'L10.63': { name: 'A job must end after it starts: E.rangeCheck refuses an end before the start and a start after the end (start 6, end 3); ending in the very month it starts is still allowed (the existing ends-in-0-months rule), and E.assumptionIssues flags a stored job that ends before it starts or a Max loan vs value above 100% (nothing is silently $0 or clamped)', fn: () => {
    if (!E.rangeCheck || !E.assumptionIssues) return { pass: false, detail: 'E.rangeCheck / E.assumptionIssues missing' };
    const S = E.normalize(E.seedPlan()); S.p.jobs = [{ id: 'jx', name: 'Side job', kind: 'salary', gross: 60000, hours: 40, start: 6, end: null }]; E.normalize(S);
    const bad = [], m1 = E.rangeCheck(S, 'j.jx.end', 3), m2 = E.rangeCheck(S, 'j.jx.end', 5), m3 = E.rangeCheck(S, 'j.jx.end', 12), m4 = E.rangeCheck(S, 'j.jx.start', 2);
    if (typeof m1 !== 'string' || !/start/i.test(m1)) bad.push('end 3 before start 6 accepted: ' + m1);
    if (typeof m2 !== 'string') bad.push('end 5 before start 6 accepted');
    if (m3 !== null) bad.push('end 12 refused: ' + m3);
    if (m4 !== null) bad.push('start 2 refused: ' + m4);
    const S2 = clone(S); S2.p.jobs[0].end = 3; const i2 = E.assumptionIssues(S2);
    if (!Array.isArray(i2) || !i2.some((x) => /^job/.test(x.id) && /Side job/.test(x.msg))) bad.push('stored job end 3 < start 6 not flagged: ' + JSON.stringify(i2));
    const S3 = clone(S); S3.g.cap = 150; const i3 = E.assumptionIssues(S3);
    if (!i3.some((x) => x.id === 'g.cap')) bad.push('stored cap 150 not flagged: ' + JSON.stringify(i3));
    if (E.assumptionIssues(S).length) bad.push('a clean portfolio is flagged: ' + JSON.stringify(E.assumptionIssues(S)));
    if (E.assumptionIssues(E.normalize(E.seedPlan())).length) bad.push('the default plan is flagged');
    return { pass: !bad.length, detail: bad.join('; ') };
  } },
  'L10.64': { name: 'Add screen: E.addMissing lists what is missing (name, price, rent / profit) and never fills a silent default; a picked example needs nothing typed; a typed price + rent + name is complete', fn: () => {
    if (!E.addMissing) return { pass: false, detail: 'E.addMissing missing' };
    const bad = [], a = E.addMissing('house', {}, false), b = E.addMissing('house', { addr: '12 Oak', price: 250000 }, false), c = E.addMissing('house', { addr: '12 Oak', price: 250000, rent: 2000 }, false);
    if (a.length !== 3 || !/name|address/i.test(a[0]) || !/price/i.test(a.join())) bad.push('nothing typed: ' + JSON.stringify(a));
    if (b.length !== 1 || !/rent/i.test(b[0])) bad.push('price + name typed: ' + JSON.stringify(b));
    if (c.length) bad.push('all typed: ' + JSON.stringify(c));
    if (E.addMissing('house', {}, true).length) bad.push('an example is chosen: still missing');
    if (!/profit/i.test(E.addMissing('business', { addr: 'x', price: 1 }, false).join())) bad.push('business asks for owner profit');
    if (E.addMissing('house', { addr: '  ', price: 0, rent: 0 }, false).length !== 3) bad.push('blank / zero are not values');
    return { pass: !bad.length, detail: bad.join('; ') };
  } },
});
