/* JB1 e2e (Austin, 12-07): several jobs with start and end year + month on Finances.
   Run: NODE_PATH=/opt/node-tools/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/jb1/e2e/jb1.e2e.js
   At 320 and 393 px, light and dark: year / month boxes for Starts and Ends, a typed end date lands as months-from-today, a job end shows a warning, with no
   job left the "no job income" warning shows, add a second job (overlap), remove a job, the default new profile has co-signers at $0; screenshots at 320 px -> prototype/v4/screens/jb1/. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const OUT = path.join(V4, 'screens/jb1'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const TODAY = '2026-12-07'; /* month 0 = Dec 2026 */
const state = () => {
  const S = E.seedPlan(); S.v = DATA_V; S.p = E.samplePersonal(); S.p.living = 3000; S.g.otherDebt = 0; S.houses = [];
  S.p.jobs = [{ id: 'job1', name: 'Day job', kind: 'salary', gross: 96000, raise: 0, tax: 24, hours: 40, start: 0, end: 9 }];
  return S;
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 640], [393, 852]]) for (const cs of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: cs });
    const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const tag = w + ' ' + cs + ': ';
    const open = async (S) => {
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
      await page.goto(base + '/index.html?tl_coach=0&today=' + TODAY + '&y=' + Math.random() + '#finances');
      await page.waitForSelector('[data-testid=verdict-card], [data-testid=job-card], [data-coll]');
      const hd = await page.$('[data-testid=job-card]');
      if (!hd) { const b = await page.$('[data-coll=fin-inc]'); if (b) { await b.click(); await page.waitForTimeout(80); } }
      await page.waitForSelector('[data-testid=job-card]');
    };
    const set = async (p, v) => { const el = page.locator(`[data-p="${p}"]`); await el.fill(String(v)); await el.press('Enter'); await page.waitForTimeout(150); };
    const store = async () => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.state)));
    await open(state());
    const vals = async (id, k) => [await page.inputValue(`[data-p="j.${id}.${k}Y"]`), await page.inputValue(`[data-p="j.${id}.${k}M"]`)];
    let v = await vals('job1', 'start');
    ok(v[0] === '2026' && v[1] === '12', tag + 'start (month 0) shows today: Dec 2026 -> ' + v);
    v = await vals('job1', 'end');
    ok(v[0] === '2027' && v[1] === '9', tag + 'end (month 9) shows Sep 2027 -> ' + v);
    const wtxt = (await page.locator('[data-testid=job-warning]').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
    ok(/Day job.*ends Sep 2027/.test(wtxt), tag + 'a job end shows a warning: ' + wtxt.slice(0, 120));
    ok(/No job income from Sep 2027.*living costs/.test(wtxt), tag + 'no job income left while costs continue shows a warning');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'no sideways page scroll');
    /* typing a new end date lands as months from today */
    await set('j.job1.endY', 2028); await set('j.job1.endM', 3);
    let st = await store();
    ok(st.p.jobs[0].end === 15, tag + 'end Mar 2028 stored as month 15 (is ' + st.p.jobs[0].end + ')');
    ok(await page.inputValue('[data-p="j.job1.end"]') === '15', tag + 'the months box follows the year / month boxes');
    await set('j.job1.end', 20);
    v = await vals('job1', 'end'); ok(v[0] === '2028' && v[1] === '8', tag + 'the months box moves the year / month boxes (month 20 = Aug 2028): ' + v);
    /* blank end year = open-ended, the warnings go away */
    await set('j.job1.endY', '');
    st = await store(); ok(st.p.jobs[0].end === null, tag + 'blank end year = no end date');
    ok((await page.locator('[data-testid=job-warning]').count()) === 0, tag + 'no warning when the job has no end');
    /* bad month is refused, the old value stays */
    await set('j.job1.startM', 13); st = await store(); ok(st.p.jobs[0].start === 0, tag + 'month 13 is refused');
    /* add a second job that starts in Mar 2027 and ends Jun 2027: overlap */
    await page.click('[data-testid=add-job]'); await page.waitForTimeout(150);
    st = await store(); ok(st.p.jobs.length === 2, tag + 'add a job -> 2 jobs');
    const id2 = st.p.jobs[1].id;
    await set(`j.${id2}.startY`, 2027); await set(`j.${id2}.startM`, 3); await set(`j.${id2}.endY`, 2027); await set(`j.${id2}.endM`, 6);
    st = await store(); const j2 = st.p.jobs[1];
    ok(j2.start === 3 && j2.end === 6, tag + 'second job Mar-Jun 2027 = months 3..6 (is ' + j2.start + '..' + j2.end + ')');
    const S2 = E.normalize(JSON.parse(JSON.stringify(st)));
    ok(Math.abs(E.jobsGross(S2, 4) - (96000 / 12 + 60000 / 12)) < 0.01 && Math.abs(E.jobsGross(S2, 7) - 8000) < 0.01 && Math.abs(E.jobsGross(S2, 2) - 8000) < 0.01, tag + 'overlap: months 3-5 pay both jobs, outside only job 1');
    ok(/New job.*ends Jun 2027/.test((await page.locator('[data-testid=job-warning]').allInnerTexts()).join(' ').replace(/\s+/g, ' ')), tag + 'the second job end warns');
    if (w === 320) { await page.locator('[data-testid=job-card]').first().scrollIntoViewIfNeeded(); await page.locator('#app').screenshot({ path: path.join(OUT, 'jobs-two-' + w + '-' + cs + '.png') }); }
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + 'two jobs: no sideways page scroll');
    /* remove job 1, then the other */
    await page.click('[data-dp="job:job1"]'); await page.click('[data-dp-yes="job:job1"]'); await page.waitForTimeout(150);
    st = await store(); ok(st.p.jobs.length === 1 && st.p.jobs[0].id === id2, tag + 'remove job 1 -> only the second job is left');
    await page.click(`[data-dp="job:${id2}"]`); await page.click(`[data-dp-yes="job:${id2}"]`); await page.waitForTimeout(150);
    st = await store(); ok(st.p.jobs.length === 0, tag + 'remove the last job');
    ok(errs.length === 0, tag + 'no page errors ' + errs.join(' | '));
    /* a new install: co-signers 0 */
    await page.goto(base + '/manifest.webmanifest?x=' + Math.random()); await page.evaluate(() => localStorage.clear());
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + '#assumptions'); await page.waitForTimeout(400);
    const b = await page.$('[data-coll=set-qual]'); if (b && !(await page.$('[data-p="g.p1"]'))) { await b.click(); await page.waitForTimeout(100); }
    const c1 = await page.inputValue('[data-p="g.p1"]').catch(() => 'missing'), c2 = await page.inputValue('[data-p="g.p2"]').catch(() => 'missing');
    ok(c1 === '0' && c2 === '0', tag + 'a new install shows co-signer 1 / 2 at $0 (' + c1 + ', ' + c2 + ')');
    if (w === 320) { await page.locator('[data-p="g.p1"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'cosigner-zero-' + w + '-' + cs + '.png') }); }
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
