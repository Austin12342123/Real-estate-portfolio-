/* TLE1 (Austin, 2026-12-14, Timeline Lines view: "I should be able to individually see every asset on this screen" ... "Or at least expand a year so then I can see every asset").
   Node-only checks of the pure Lines-view geometry in data/timeline.js (RepTimeline.stackOf, RepTimeline.boxSpans), on every loadable sample and the default plan.
   Used by logic-grade.js (category L10, ids L10.TE1-TE3). The on-screen part (boxes really drawn, no overlap, names not cut) is tests/timeline/e2e/each-asset.e2e.js. */
const path = require('path');
const T = require(path.join(__dirname, '../../../data/timeline.js'));
const TODAY = new Date(2026, 11, 14);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plans = (E) => [['default plan', E.seedPlan], ['realistic', E.seed], ['stretch', E.seedStretch], ['$120M', E.seedBig], ['$38.7M', E.seedStradella]]
  .filter((x) => typeof x[1] === 'function')
  .map(([name, f]) => { const S = f(); if (!S.p) S.p = E.samplePersonal(); const M = T.model(S, E.plan(S), TODAY); return { name, M, U: M.units.filter((u) => u.ids.every((id) => M.assets[id].buyYear !== null)) }; });
exports.checks = (E) => ({
  'L10.TE1': { name: 'TLE1: every bought asset has its own box on the Timeline Lines view: a year with several buys stacks one box per asset (its row is that many rows tall), so no "n assets" box is drawn unless the person collapses that year; a collapsed year groups them in one box again', fn: () => {
    const bad = [];
    let many = 0;
    plans(E).forEach(({ name, M, U }) => {
      const st = T.stackOf(U, () => false), boxes = U.reduce((a, u) => a + u.ids.length, 0), rows = Object.keys(st).reduce((a, y) => a + st[y], 0);
      if (boxes !== M.order.length) bad.push(name + ': ' + boxes + ' boxes for ' + M.order.length + ' bought assets');
      if (rows !== boxes) bad.push(name + ': ' + rows + ' box rows for ' + boxes + ' assets');
      U.forEach((u) => { if (u.ids.length > 1) many++; if (st[u.year] !== u.ids.length) bad.push(name + ' ' + u.year + ': row holds ' + st[u.year] + ' of ' + u.ids.length); });
      const fo = T.stackOf(U, () => true);
      if (Object.keys(fo).some((y) => fo[y] !== 1)) bad.push(name + ': a collapsed year is not one row');
    });
    if (!many) bad.push('no sample has a year with several buys, so stacking is not exercised');
    return { pass: !bad.length, detail: (bad.length ? bad.slice(0, 6).join('; ') : many + ' multi-buy years stacked') };
  } },
  'L10.TE2': { name: 'TLE1: a Timeline box whose name would be cut short grows through free space in its year\'s row (right first, then left, up to its cap): never past the board edges, never into another box in that year, never over a line that runs on past that year (a line that ends at this buy may end at the box); a box whose name fits keeps the normal width at its lane', fn: () => {
    const bad = [], opts = { min: 80, max: 210, lo: 0, lim: 270, gap: 8 };
    const B = [{ x: 8, year: 2027, k: 0, need: 150 }, { x: 8, year: 2027, k: 1, need: 400 }, { x: 96, year: 2028, k: 0, need: 40 }, { x: 8, year: 2030, k: 0, need: 300 }, { x: 96, year: 2030, k: 0, need: 300 }, { x: 184, year: 2031, k: 0, need: 300 }, { x: 184, year: 2032, k: 0, need: 200 }];
    const L = [{ x: 108, from: 2029, to: 2040 }, { x: 20, from: 2028, to: 2050 }, { x: 140, from: 2030, to: 2031 }];
    const sp = T.boxSpans(B, L, opts),
      got = sp.map((r) => r.x + ':' + r.w);
    /* worked examples (board 270 wide, gap 8, so the right limit is 262):
       2027 (two stacked boxes, no line runs through 2027): the first grows right to its need, 8:150; the second to the cap, 8:210.
       2028: the name fits: 96:80 at its lane.
       2030: the box at x 96 stops the box at x 8 at its min, 8:80. The box at x 96 grows right to 262 (96:166); the line at 108 is inside its own min width (its own lane).
       2031: x 184 has no room to the right (184 + 80 = 264). It grows left over the line at 140, which ends in 2031 (at this buy), and stops 8 after the line at 108 (2029-2040 runs on; 108 + 6 + 8 = 122): 122:142.
       2032: the line at 140 has ended; the line at 108 still runs on: 122:142 again (it wants 200 but cannot cover the line at 108). */
    const exp = ['8:150', '8:210', '96:80', '8:80', '96:166', '122:142', '122:142'];
    exp.forEach((e, i) => { if (got[i] !== e) bad.push('box ' + i + ' ' + got[i] + ' want ' + e); });
    /* the general rules, on every box */
    sp.forEach((r, i) => {
      const b = B[i];
      if (r.x < opts.lo + opts.gap - 0.01 && r.x !== b.x) bad.push('box ' + i + ' past the left edge');
      if (r.x + r.w > Math.max(b.x + opts.min, opts.lim - opts.gap) + 0.01) bad.push('box ' + i + ' past the right edge');
      if (r.x > b.x || r.x + r.w < b.x + opts.min) bad.push('box ' + i + ' does not cover its own lane');
      if (r.w > Math.max(opts.min, Math.min(opts.max, b.need))) bad.push('box ' + i + ' wider than it needs');
      L.forEach((l) => { if (b.year >= l.from && b.year < l.to && l.x > r.x && l.x < r.x + r.w && !(l.x >= b.x && l.x < b.x + opts.min)) bad.push('box ' + i + ' covers a line that runs on'); });
      sp.forEach((o, j) => { if (j !== i && B[j].year === b.year && B[j].k === b.k && o.x < r.x + r.w && r.x < o.x + o.w) bad.push('boxes ' + i + ' and ' + j + ' overlap'); });
    });
    return { pass: !bad.length, detail: bad.join('; ') || got.join(' ') };
  } },
  'L10.TE3': { name: 'TLE1: on a phone-width board (440px iPhone, 260px for boxes) of every loadable sample and the default plan, with the first asset picked (its loan and cash flow lines run to the end), at least 70% of asset names show in full (at 13px, or at 12px when 13px would be cut; an address shows its street part) and no box overlaps another box or covers a line that runs on past its year', fn: () => {
    const bad = [], out = [];
    plans(E).filter((p) => p.M.compact).forEach(({ name, M, U }) => {
      /* the same lane rule as the view (79-timeline.js, compact): the picked unit (the first) draws its lines to the end; every other one only its 'until the next buy' line, cut at the next buy's year */
      const lanes = [], pos = [];
      U.forEach((u, i) => { const nu = U[i + 1], end = i === 0 ? M.show : nu ? Math.max(u.year, nu.year) : M.show; let li = 0; while (li < lanes.length && !(lanes[li] < u.year)) li++; lanes[li] = end; pos.push({ li, end, full: i === 0 }); });
      const avail = 260, boxW = Math.max(48, Math.min(96, Math.floor((avail - 8) / Math.max(1, lanes.length)) - 8)), off = boxW < 80 ? [10, 22, 34] : [12, 24, 36];
      const BX = [], busy = [];
      U.forEach((u, i) => {
        const x = 8 + pos[i].li * (boxW + 8);
        u.ids.forEach((id, k) => { const r = M.assets[id], c = r.name.indexOf(','), nm = c >= 6 ? r.name.slice(0, c) : r.name, tg = ('◷ ' + MON[r.buyMo] + ' ' + r.buyYear).length * 7; BX.push({ x, year: u.year, k, name: nm, need: Math.max(nm.length * 8, tg) + 26, need12: Math.max(nm.length * 7.3, tg) + 26 }); });
        (pos[i].full ? [0, 1, 2] : [1]).forEach((k) => busy.push({ x: x + off[k], from: u.year + 1, to: pos[i].end }));
      });
      const sp = T.boxSpans(BX, busy, { min: boxW, max: 220, lo: 0, lim: avail, gap: 8 });
      let full = 0;
      BX.forEach((b, i) => {
        if (sp[i].w >= b.need12) full++; /* the view shows a name at 12px when 13px would be cut (79-timeline.js, class sm) */
        BX.forEach((o, j) => { if (j !== i && o.year === b.year && o.k === b.k && sp[j].x < sp[i].x + sp[i].w && sp[i].x < sp[j].x + sp[j].w) bad.push(name + ' ' + b.year + ': boxes overlap'); });
        busy.forEach((l) => { if (b.year >= l.from && b.year < l.to && l.x > sp[i].x && l.x < sp[i].x + sp[i].w && !(l.x >= b.x && l.x < b.x + boxW)) bad.push(name + ' ' + b.year + ': box covers a line that runs on past its year'); });
      });
      out.push(name + ' ' + full + '/' + BX.length);
      if (full / BX.length < 0.7) bad.push(name + ': only ' + full + ' of ' + BX.length + ' names show in full');
    });
    return { pass: !bad.length, detail: (bad.length ? bad.slice(0, 6).join('; ') + ' | ' : '') + out.join(', ') };
  } },
});
