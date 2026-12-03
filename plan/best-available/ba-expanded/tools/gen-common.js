// Shared helpers for the card generators.
'use strict';
const { evalCard } = require('./model.js');

const r5k = x => Math.round(x / 5000) * 5000;
const r1k = x => Math.round(x / 1000) * 1000;
const r25 = x => Math.round(x / 25) * 25;
const r5 = x => Math.round(x / 5) * 5;
const money = x => x >= 1e6 ? '$' + (x / 1e6).toFixed(x % 1e6 === 0 ? 0 : 2).replace(/\.?0+$/, '') + 'M' : '$' + Math.round(x / 1000) + 'k';
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function tierOf(cashIn, extra) {
  let t = cashIn <= 50000 ? 1 : cashIn <= 150000 ? 2 : cashIn <= 600000 ? 3 : 4;
  return Math.min(4, t + (extra || 0));
}

// Smallest down payment (whole percent, from lo to hi) that passes every gate, or null.
function fitDown(card, lo, hi, step) {
  for (let d = lo; d <= hi; d += step || 1) {
    card.f.dp = d;
    const e = evalCard(card);
    if (e.ok) return e;
  }
  return null;
}

// Deterministic pseudo-random so every run writes the same cards.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Pick up to n cards, round-robin across groups so no one idea floods the set.
function spread(cands, n, groupOf) {
  const groups = new Map();
  for (const c of cands) { const g = groupOf(c); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
  const lists = [...groups.values()];
  const out = [];
  let i = 0;
  while (out.length < n && lists.some(l => l.length)) {
    const l = lists[i % lists.length];
    if (l.length) out.push(l.shift());
    i++;
  }
  return out;
}

// Same, but inside each group the cards take turns by market, so one market never fills a group.
function spreadByMarket(cands, n, groupOf, marketOf) {
  const groups = new Map();
  for (const c of cands) { const g = groupOf(c); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
  const ordered = [];
  for (const [g, list] of groups) {
    const bym = new Map();
    for (const c of list) { const m = marketOf(c); if (!bym.has(m)) bym.set(m, []); bym.get(m).push(c); }
    const ms = [...bym.values()]; const out = []; let i = 0;
    while (ms.some(l => l.length)) { const l = ms[i % ms.length]; if (l.length) out.push(l.shift()); i++; }
    ordered.push(...out);
  }
  return spread(ordered, n, groupOf);
}

module.exports = { spreadByMarket, r5k, r1k, r25, r5, money, slug, tierOf, fitDown, rng, spread, evalCard };
