/* E-SEP1-6: a buy month pinned before this version never puts a home on Real by itself; a month pinned in this version does, once, when it comes, with Undo.
   Run: node tests/sep1/pin.e2e.js   (V4_DIR=<v4 folder> for another build) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V = process.env.V4_DIR || path.join(__dirname, '../../prototype/v4'), E = require(V + '/engine.js'), BOOT = require('../../prototype/grader/boot.js');
const DV = +/const DATA_V = (\d+)/.exec(fs.readFileSync(V + '/app.js', 'utf8'))[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json' };
const NOW = new Date('2027-01-10T12:00:00'), LATER = new Date('2027-05-10T12:00:00');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' :: ' + x)); if (!c) fails++; };
const serve = (q, r) => {
  const f = path.join(V, q.url.split('?')[0]);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'x/y' });
  fs.createReadStream(f).pipe(r);
};
(async () => {
  const srv = http.createServer(serve);
  await new Promise((r) => srv.listen(0, r));
  const b = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch({ args: ['--no-sandbox'] });
  const plan5 = () => { const S = E.seedPlan(); S.p = S.p || E.samplePersonal(); S.houses = S.houses.slice(0, 5); S.v = DV; return S; };
  const start = async (S) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.clock.setFixedTime(NOW);
    await BOOT.boot(p, { base: b, tag: 'pin', S, DATA_V: DV, write: [BOOT.writeS, ['rep-v4', S]] });
    await p.waitForTimeout(300);
    const st = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    const own = async () => (await st()).houses.filter((h) => h.status === 'owned');
    const open = async (hash) => { await p.goto(b + '/index.html?r=' + Math.random() + (hash || '')); await p.waitForSelector('#app > *'); await p.waitForTimeout(400); };
    const toast = async () => { const t = p.locator('[data-testid=undo-banner]').first(); return (await t.count()) ? (await t.innerText()).replace(/\s+/g, ' ') : ''; };
    return { c, p, st, own, open, toast, errs };
  };
  /* saved by an older version: three pins (passed, this month, next month) and no marker */
  {
    const S = plan5(), ids = S.houses.map((h) => h.id);
    Object.assign(S.houses[1], { buyFix: true, buyYm: '2026-10', buyIn: 0 });
    Object.assign(S.houses[2], { buyFix: true, buyYm: '2027-01', buyIn: 0 });
    Object.assign(S.houses[3], { buyFix: true, buyYm: '2027-02', buyIn: 1 });
    const a = await start(S);
    ok((await a.own()).length === 0 && !/on Real/.test(await a.toast()), 'an old pin that has passed adds nothing to Real at the first start, and no message', JSON.stringify((await a.own()).map((h) => h.addr)) + ' ' + (await a.toast()));
    await a.p.clock.setFixedTime(LATER);
    await a.open();
    const s = await a.st(), h = s.houses[1];
    ok((await a.own()).length === 0, 'nor when another old pin passes later');
    ok(s.houses.map((x) => x.id).join() === ids.join() && h.buyFix === true && h.buyYm === '2026-10' && h.buyIn === 0 && !h.realId && h.buyPin === undefined, 'the old pin is kept as it was', JSON.stringify([h.buyFix, h.buyYm, h.buyIn, h.realId, h.buyPin]));
    ok(!a.errs.length, 'no page errors', a.errs.join());
    await a.c.close();
  }
  /* pinned on the asset page in this version; also when the same asset had an old pin */
  for (const undo of [false, true]) {
    const S = plan5(), id = S.houses[2].id, n = undo ? 'with Undo: ' : '';
    if (undo) Object.assign(S.houses[2], { buyFix: true, buyYm: '2026-10', buyIn: 0 });
    const a = await start(S);
    await a.open('#house-' + id);
    await a.p.evaluate(() => { for (let i = 0; i < 20; i++) { const x = document.querySelector('#app [data-coll][aria-expanded=false]'); if (!x) break; x.click(); } const d = document.querySelector('[data-testid=tl-when]'); if (d) d.open = true; });
    await a.p.waitForTimeout(200);
    await a.p.selectOption('#tl-yr', '2027');
    await a.p.waitForTimeout(200);
    await a.p.selectOption('#tl-mo', '2');
    await a.p.waitForTimeout(300);
    const h = (await a.st()).houses.find((x) => x.id === id);
    ok(h.buyFix === true && h.buyYm === '2027-03', n + 'March 2027 is pinned on the asset page', JSON.stringify([h.buyFix, h.buyYm]));
    await a.open();
    ok((await a.own()).length === 0, n + 'before March nothing is on Real');
    await a.p.clock.setFixedTime(LATER);
    await a.open();
    let o = await a.own();
    ok(o.length === 1 && o[0].id === id + '-r' && o[0].paid === 2 && o[0].boughtOn === '2027-03-01' && (await a.st()).houses.filter((x) => x.status !== 'owned').length === 5, n + 'in May one copy is on Real, bought in March, and the plan still has all five', JSON.stringify(o.map((x) => [x.id, x.paid, x.boughtOn])));
    ok(/reached its buy month/.test(await a.toast()), n + 'the message says so', await a.toast());
    if (undo) {
      await a.p.locator('[data-undo]').first().click();
      await a.p.waitForTimeout(300);
      ok((await a.own()).length === 0, n + 'Undo takes it off Real');
    }
    await a.open();
    o = await a.own();
    ok(o.length === (undo ? 0 : 1), n + (undo ? 'it does not come back at the next start' : 'the next start adds no second copy'), o.length);
    ok(!a.errs.length, n + 'no page errors', a.errs.join());
    await a.c.close();
  }
  await br.close();
  srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exitCode = fails ? 1 : 0;
})();
