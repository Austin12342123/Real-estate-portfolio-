/* SW-HOME unit check (no browser, no dependencies): node tests/sw-home/swipe-home.unit.js
   Runs the real history-depth code of prototype/v4/src/app/82-bug-report.js and the real left-edge gesture code of
   95-gestures-boot.js against a fake browser history, and checks that a left-edge swipe on any screen lands on the main
   page (also when the browser's own edge swipe goes one step back first), does nothing on the main page, and leaves the
   history as it was (no extra entries). The screen version of these checks is I1/I1h in prototype/grader/gesture-grade.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '../../prototype/v4/src/app');
const cut = (file, from, to) => {
  const s = fs.readFileSync(path.join(SRC, file), 'utf8'), a = s.indexOf(from), b = s.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('marker not found in ' + file + ': ' + (a < 0 ? from : to));
  return s.slice(a, b);
};
const NAV = cut('82-bug-report.js', '  const navMem = new Map();', '  window.addEventListener(\'hashchange\', () => {\n    if (\n      exEdit');
const GEST0 = cut('95-gestures-boot.js', '  const EDGE = 24;', "  app.addEventListener('keydown'");

const GEST = process.env.SWH_MUTATE ? GEST0.replace(process.env.SWH_MUTATE, process.env.SWH_WITH || '') : GEST0; /* mutation self-check */
let fails = 0, n = 0;
const t = (ok, m, d) => { n++; console.log((ok ? 'PASS ' : 'FAIL ') + m + (ok || d === undefined ? '' : '  got ' + JSON.stringify(d))); if (!ok) fails++; };

function world(startHash, startState) {
  let clock = 1e6;
  const Q = [], L = { window: {}, document: {}, app: {} };
  const H = { list: [{ hash: startHash || '', state: startState || null }], i: 0 };
  const on = (o) => (ev, fn) => (o[ev] = o[ev] || []).push(fn);
  const fire = (o, ev, e) => (o[ev] || []).forEach((f) => f(e || {}));
  const fireHash = () => Q.push(() => fire(L.window, 'hashchange'));
  const history = {
    get length() { return H.list.length; },
    get state() { return H.list[H.i].state; },
    replaceState(st) { H.list[H.i].state = st; },
    go(d) { const j = H.i + d; if (j < 0 || j >= H.list.length || !d) return; const was = H.list[H.i].hash; H.i = j; if (H.list[j].hash !== was) fireHash(); },
    back() { this.go(-1); },
  };
  const norm = (h) => (h === '#' ? '' : h);
  const location = {
    get hash() { return H.list[H.i].hash; },
    set hash(v) { v = v.startsWith('#') ? v : '#' + v; if (norm(v) === norm(H.list[H.i].hash)) return; H.list.splice(H.i + 1); H.list.push({ hash: v, state: null }); H.i++; fireHash(); },
  };
  const ROUTES = { '#timeline': 'timeline', '#finances': 'finances', '#assumptions': 'settings', '#add': 'add', '#order': 'order' };
  const g = {
    window: { addEventListener: on(L.window) }, document: { addEventListener: on(L.document), activeElement: null, body: {} },
    app: { addEventListener: on(L.app) }, history, location, Date: { now: () => clock }, console,
    UI: { coll: {}, view: '' }, navRestore: null, infoKey: null, closed: 0, drag: null, tlDrag: null, afSx: 1,
    PAGES: ['planned', 'real', 'saved'], page: 'planned',
  };
  vm.createContext(g);
  vm.runInContext(`
    var routeOf = () => { const h = location.hash; return h.startsWith('#house-') ? 'h/' + h.slice(7) : ({ '#timeline':'timeline','#finances':'finances','#assumptions':'settings','#add':'add','#order':'order' })[h] || ''; };
    var goto = (p) => { location.hash = p ? (p.startsWith('h/') ? '#house-' + p.slice(2) : '#' + p) : '#'; };
    var closeInfo = () => { infoKey = null; closed++; };
    var showPage = (k) => { page = k; };
    var addEventListener = window.addEventListener;
    ${NAV}
    ${GEST}
    this.__get = () => ({ navMd, navBackAt, edgeT });
  `, g);
  const run = () => { for (let k = 0; Q.length && k < 50; k++) Q.shift()(); };
  const el = (o) => Object.assign({ nodeType: 1, scrollLeft: 0, parentElement: null, closest: (s) => (o && o.inside && s.split(',').some((x) => o.inside.includes(x.trim())) ? {} : null) }, o || {});
  const touch = (type, x, y, target) => {
    const e = { touches: type === 'touchstart' ? [{ clientX: x, clientY: y }] : [], changedTouches: [{ clientX: x, clientY: y }], target: target || el() };
    fire(L.document, type, e); run();
  };
  const W = {
    g, H, run, el,
    nav(h) { g.location.hash = h; run(); clock += 300; },
    hash: () => norm(H.list[H.i].hash),
    tick(ms) { clock += ms; },
    swipe(x0, x1, target, dy = 5) { touch('touchstart', x0, 400, target); for (let i = 1; i <= 4; i++) touch('touchmove', x0 + ((x1 - x0) * i) / 4, 400 + (dy * i) / 4, target); clock += 120; touch('touchend', x1, 400 + dy, target); clock += 300; },
    touch,
    browserBack() { g.history.back(); run(); clock += 300; },
    entries: () => H.list.map((x) => norm(x.hash) || 'main').join(' > ') + '  @' + H.i,
  };
  run();
  return W;
}

/* 1: main -> timeline -> asset: one swipe lands on the main page's own entry, nothing pushed */
{ const W = world(''); W.nav('#timeline'); W.nav('#house-maple'); W.swipe(8, 170);
  t(W.hash() === '' && W.H.i === 0 && W.H.list.length === 3, 'timeline -> asset page: a left-edge swipe goes straight to the main page (history.go back to its entry)', W.entries()); }
/* 2: main -> settings -> add (was: one step back to settings) */
{ const W = world(''); W.nav('#assumptions'); W.nav('#add'); W.swipe(10, 180);
  t(W.hash() === '' && W.H.i === 0, 'Settings -> Add: the swipe goes to the main page, not back to Settings', W.entries()); }
/* 3: a page opened from a link (no main page behind it) */
{ const W = world('#house-cedar'); W.swipe(5, 150);
  t(W.hash() === '' && W.H.list.length === 2, 'a page opened from a link goes to the main page (a new entry)', W.entries()); }
/* 4: the main page itself */
{ const W = world(''); W.nav('#finances'); W.swipe(8, 170); const n0 = W.H.list.length; W.swipe(8, 170);
  t(W.hash() === '' && W.H.i === 0 && W.H.list.length === n0, 'on the main page the swipe does nothing', W.entries()); }
/* 5: the browser's own edge swipe takes the touch (touchcancel) and goes one step back */
{ const W = world(''); W.nav('#finances'); W.nav('#timeline'); W.nav('#house-maple');
  W.touch('touchstart', 6, 400); W.touch('touchcancel', 6, 400); W.tick(500); W.browserBack();
  t(W.hash() === '' && W.H.i === 0, "the browser's own left-edge swipe (one step back) carries on to the main page", W.entries()); }
/* 6: the plain browser Back button (no edge touch) still goes one step */
{ const W = world(''); W.nav('#finances'); W.nav('#house-maple'); W.browserBack();
  t(W.hash() === '#finances', 'the browser Back button alone still goes one step back', W.entries()); }
/* 7: an edge tap that ended normally, then Back a moment later: one step only */
{ const W = world(''); W.nav('#finances'); W.nav('#house-maple'); W.touch('touchstart', 6, 400); W.touch('touchend', 6, 400); W.tick(800); W.browserBack();
  t(W.hash() === '#finances', 'an edge tap that the page kept, then Back: one step only', W.entries()); }
/* 8: browser moved AND the page got touchend: one trip to main, never past it */
{ const W = world(''); W.nav('#order'); W.nav('#house-maple'); W.touch('touchstart', 6, 400); W.touch('touchmove', 60, 402); W.browserBack(); W.touch('touchend', 170, 404);
  t(W.hash() === '' && W.H.i === 0, 'if both the browser and the page see the swipe, it still ends on the main page (not before it)', W.entries()); }
/* 9: info sheet open: closes first */
{ const W = world(''); W.nav('#house-maple'); W.g.infoKey = 'cap'; W.swipe(8, 170);
  t(W.hash() === '#house-maple' && W.g.closed === 1, 'with an info sheet open the swipe closes the sheet first', W.entries()); }
/* 10: timeline hold-to-drag on, buy-order drag, a slider, a sideways-scrolled box: no trip */
{ const W = world(''); W.nav('#timeline'); W.g.tlDrag = { on: true }; W.swipe(8, 170); t(W.hash() === '#timeline', 'during a timeline hold-to-drag the edge swipe does nothing', W.entries()); W.g.tlDrag = null;
  W.g.drag = {}; W.swipe(8, 170); t(W.hash() === '#timeline', 'during a buy-order drag the edge swipe does nothing', W.entries()); W.g.drag = null;
  W.swipe(8, 170, W.el({ inside: ['[type=range]'] })); t(W.hash() === '#timeline', 'a swipe that starts on a slider is left to the slider', W.entries());
  W.swipe(8, 170, W.el({ scrollLeft: 30 })); t(W.hash() === '#timeline', 'a swipe on a box scrolled sideways is left to its scrolling', W.entries());
  W.swipe(8, 170, W.el({ inside: ['.calcpanel'] })); t(W.hash() === '#timeline', 'a swipe on the open calculator is left to the calculator', W.entries());
  W.swipe(60, 220); t(W.hash() === '#timeline', 'a swipe that starts away from the edge does nothing', W.entries());
  W.swipe(8, 60); t(W.hash() === '#timeline', 'a short edge swipe (dx < 70) does nothing', W.entries());
  W.swipe(8, 170, null, 120); t(W.hash() === '#timeline', 'a mostly vertical edge swipe does nothing', W.entries());
  W.swipe(8, 170); t(W.hash() === '', 'then a plain edge swipe goes to the main page', W.entries()); }
/* 11: entries written before this change (no md) and an unknown depth fall back to a new main-page entry */
{ const W = world('#finances', { rid: 7 }); W.nav('#house-maple'); W.swipe(8, 170);
  t(W.hash() === '', 'an older entry with no depth recorded still ends on the main page', W.entries()); }
/* 12: Forward after going home, then swipe again */
{ const W = world(''); W.nav('#finances'); W.nav('#house-maple'); W.swipe(8, 170); W.g.history.go(2); W.run(); W.tick(2000);
  t(W.hash() === '#house-maple', 'Forward after the swipe still reaches the asset page (history kept)', W.entries());
  W.swipe(8, 170); t(W.hash() === '' && W.H.i === 0, 'and a second swipe goes home again', W.entries()); }
/* 13: the Add steps' own swipe (86-asset-flow.js) is switched off for a left-edge start: 95 clears afSx after the steps' handler */
t(/app\.addEventListener\('pointerdown'[\s\S]{0,200}clientX <= EDGE[\s\S]{0,40}afSx = null/.test(GEST), "the Add steps' swipe ignores a left-edge start (afSx cleared)");

console.log((fails ? 'FAILED ' + fails : 'ALL ' + n + ' PASS'));
process.exit(fails ? 1 : 0);
