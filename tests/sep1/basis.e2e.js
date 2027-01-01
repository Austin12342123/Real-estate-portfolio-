/* The Checks card and the after-tax target line on Planned are in the dollars the page shows (today's by default), on the first drawing and on every redraw, also after an edit and its undo.
   Run: node tests/sep1/basis.e2e.js   (V4_DIR=<v4 folder> for another build) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V = process.env.V4_DIR || path.join(__dirname, '../../prototype/v4'), E = require(V + '/engine.js'), BOOT = require('../../prototype/grader/boot.js');
const DV = +/const DATA_V = (\d+)/.exec(fs.readFileSync(V + '/app.js', 'utf8'))[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json' };
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : ' :: ' + x)); if (!c) fails++; };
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
  for (const [name, mk] of [['default plan', E.seedPlan], ['sample with owned homes', E.seed]]) {
    const S = E.normalize(mk());
    S.p = S.p || E.samplePersonal();
    S.v = DV;
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage();
    await BOOT.boot(p, { base: b, tag: 'basis', S, DATA_V: DV, write: [BOOT.writeS, ['rep-v4', S]] });
    const same = async (when) => {
      if (!(await p.locator('[data-testid=checks-list]').count())) { await p.click('[data-testid=checks-details]'); await p.waitForTimeout(100); }
      const o = await p.evaluate(() => ({
        S: window.__app.state,
        v: [...document.querySelectorAll('[data-testid=checks-list] .chk')].map((r) => r.querySelector('.cv').textContent.trim()),
        pct: (document.querySelector('[data-testid=cf-progress]') || { dataset: {} }).dataset.pct,
      }));
      const q = E.plannedOnly(E.normalize(o.S)), pl = E.planR(q), fin = E.finance(q, pl), want = E.checkList(q, pl, fin).map((x) => String(x.value).trim());
      ok(o.v.length > 0 && JSON.stringify(o.v) === JSON.stringify(want), name + ', ' + when + ": the checks show the engine's values in today's dollars", JSON.stringify([o.v, want]));
      const pct = Math.round((fin.kpis.planEnd.cfAfter / 1.3e6) * 100);
      if (o.pct !== undefined) ok(+o.pct === pct, name + ', ' + when + ": the after-tax target is in today's dollars", o.pct + ' vs ' + pct);
    };
    const setCap = async (v) => {
      await p.evaluate(() => { location.hash = '#assumptions'; });
      await p.waitForTimeout(300);
      for (const x of await p.$$('#app [data-coll][aria-expanded=false]')) await x.click().catch(() => {});
      const e = p.locator('[data-p="g.cap"]').first(), was = await e.inputValue();
      await e.fill(String(v));
      await e.press('Enter');
      await p.waitForTimeout(300);
      await p.evaluate(() => { location.hash = '#'; });
      await p.waitForTimeout(500);
      return was;
    };
    await same('first drawing');
    const was = await setCap(60);
    await same('after an edit');
    await setCap(was);
    await same('after putting it back');
    /* the plans are kept between redraws and shared by the pages: no page may change one */
    for (const h of ['#timeline', '#finances', '#refi', '#money', '#order', '#house-' + S.houses[3].id, '#']) { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(400); }
    await same('after visiting the other pages');
    await c.close();
  }
  await br.close();
  srv.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exitCode = fails ? 1 : 0;
})();
