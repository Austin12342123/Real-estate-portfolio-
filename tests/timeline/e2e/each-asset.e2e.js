/* TLE1 e2e (Austin, 2026-12-14, Timeline Lines view: "I should be able to individually see every asset on this screen" ... "Or at least expand a year so then I can see every asset").
   At 440 (his iPhone), 390, 320 and 1280, default plan (36 assets, 2028 has 4 buys) and the stretch sample:
   1 every bought asset has its own box (one box per asset id, no "n assets" box) and each box shows a name and a buy date;
   2 a year's row is 44px for each box in it, and the year column lines up with it;
   3 no two boxes overlap; no box covers a line of another asset that runs on past that box's year; every box stays on the board; no sideways page scroll;
   4 names readable: at 440px at least 70% of box names show in full (no ellipsis), none is under 12px;
   5 collapse a year with several buys: one "n assets" box in a thin row; tap it: the year opens again, each asset on its own, the tapped one picked;
   6 tap a stacked box: it is picked (pane title = its name); a stacked box can be dragged (hold) to another year and the ok/no tooltip shows.
   Run: NODE_PATH=$(npm root -g) node tests/timeline/e2e/each-asset.e2e.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, '')); if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const seeds = [['default plan', E.seedPlan], ['stretch', E.seedStretch]].filter((x) => typeof x[1] === 'function');
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const [w, h] of [[440, 956], [390, 852], [320, 700], [1280, 900]]) {
    for (const [sname, seed] of seeds) {
      if (sname !== 'default plan' && w !== 440) continue;
      const page = await (await browser.newContext({ viewport: { width: w, height: h }, })).newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
      const S = seed(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; const t = w + ' ' + sname + ': ';
      await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
      await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
      await page.goto(base + '/index.html?tl_coach=0#timeline'); await page.waitForSelector('[data-testid=tl-box]'); await page.waitForTimeout(300);
      const geo = () => page.evaluate(() => {
        const cv = document.querySelector('.tlp .canvas').getBoundingClientRect(), R = (e) => e.getBoundingClientRect();
        const boxes = [...document.querySelectorAll('.tlp .box')].map((b) => { const r = R(b), n = b.querySelector('.tbn'), d = b.querySelector('.tbt'); return { id: b.dataset.tlSel, grp: b.hasAttribute('data-tl-open'), l: r.left - cv.left, t: r.top - cv.top, w: r.width, h: r.height, name: n ? n.textContent : '', date: d ? d.textContent : '', cut: n ? n.scrollWidth > n.clientWidth + 1 : true, fs: n ? parseFloat(getComputedStyle(n).fontSize) : 0 }; });
        const lines = [...document.querySelectorAll('.tlp .ln')].map((l) => { const r = R(l); return { g: [...document.querySelectorAll('.tlp .ug')].indexOf(l.parentElement), x: r.left + r.width / 2 - cv.left, t: r.top - cv.top, b: r.bottom - cv.top }; });
        const ugi = {}; [...document.querySelectorAll('.tlp .ug')].forEach((g, i) => g.dataset.ids.split(' ').forEach((id) => { ugi[id] = i; }));
        const rows = [...document.querySelectorAll('.tlp .rhit')].map((r) => ({ y: +r.dataset.tlYear, t: parseFloat(r.style.top), h: parseFloat(r.style.height) }));
        const yw = [...document.querySelectorAll('.tlp .yw')].map((e) => ({ t: R(e).top - cv.top, h: R(e).height }));
        const ids = [...document.querySelectorAll('.tlp .ug')].reduce((a, g) => a.concat(g.dataset.ids.split(' ')), []);
        return { cw: cv.width, boxes: boxes.map((b) => Object.assign(b, { g: ugi[b.id] })), lines, rows, yw, ids, sx: document.documentElement.scrollWidth <= innerWidth + 1, pane: (document.querySelector('[data-testid=tl-pane] h3') || {}).textContent || '' };
      });
      const G = await geo();
      // 1 every asset its own box
      const bid = G.boxes.map((b) => b.id), uniq = new Set(bid);
      ok(G.boxes.length === G.ids.length && uniq.size === G.ids.length && G.ids.every((id) => uniq.has(id)), t + 'one box per bought asset (' + G.boxes.length + ' boxes, ' + G.ids.length + ' assets)');
      ok(!G.boxes.some((b) => b.grp || /^\d+ assets$/.test(b.name)), t + 'no grouped "n assets" box while nothing is collapsed');
      ok(G.boxes.every((b) => b.name.trim() && /(\d{4}|Owned)/.test(b.date)), t + 'every box shows a name and a buy date ' + JSON.stringify(G.boxes.find((b) => !b.name.trim() || !/(\d{4}|Owned)/.test(b.date)) || ''));
      // 2 rows 44px per box, aligned with the year column
      const per = G.rows.map((r) => G.boxes.filter((b) => b.t >= r.t - 1 && b.t < r.t + r.h - 1).length);
      ok(G.rows.every((r, i) => Math.abs(r.h - 44 * Math.max(1, per[i])) < 0.5), t + 'each year row is 44px per box in it ' + G.rows.filter((r, i) => Math.abs(r.h - 44 * Math.max(1, per[i])) >= 0.5).map((r) => r.y + ':' + r.h).join(','));
      ok(per.some((n) => n > 1) || sname !== 'default plan', t + 'a year with several buys stacks them (max ' + Math.max(...per) + ' in one year)');
      ok(G.rows.every((r, i) => G.yw[i] && Math.abs(G.yw[i].t - r.t) < 1.5 && Math.abs(G.yw[i].h - r.h) < 1.5), t + 'canvas rows line up with the year column');
      // 3 no overlap, no box over a line that runs on, on the board
      const ov = [];
      G.boxes.forEach((a, i) => G.boxes.forEach((b, j) => { if (j > i && a.l < b.l + b.w - 0.5 && b.l < a.l + a.w - 0.5 && a.t < b.t + b.h - 0.5 && b.t < a.t + a.h - 0.5) ov.push(a.name + ' / ' + b.name); }));
      ok(!ov.length, t + 'no two boxes overlap ' + ov.slice(0, 3).join(' | '));
      const cov = [];
      /* a line of another asset that ENDS in this box's year row (its 'until the next buy' line ending at this buy) may end at the box; one that runs on below the row may not be covered */
      G.boxes.forEach((b) => { const r = G.rows.find((x) => b.t >= x.t - 1 && b.t < x.t + x.h - 1) || { t: b.t, h: b.h }; G.lines.forEach((l) => { if (l.g === b.g) return; if (l.x > b.l + 1 && l.x < b.l + b.w - 1 && l.t < b.t + 2 && l.b > r.t + r.h + 2) cov.push(b.name + ' covers a line of another asset'); }); });
      ok(!cov.length, t + 'no box covers a line that runs on past it ' + cov.slice(0, 3).join(' | '));
      ok(G.boxes.every((b) => b.l >= -0.5 && b.l + b.w <= G.cw + 0.5), t + 'every box stays on the board');
      ok(G.sx, t + 'no sideways page scroll');
      // 4 names readable
      const full = G.boxes.filter((b) => !b.cut).length;
      if (w <= 440) ok(full / G.boxes.length >= 0.7, t + 'names show in full on a phone: ' + full + ' of ' + G.boxes.length + ' (cut: ' + G.boxes.filter((b) => b.cut).map((b) => b.name).slice(0, 4).join(', ') + ')');
      else ok(full / G.boxes.length >= 0.9, t + 'names show in full: ' + full + ' of ' + G.boxes.length);
      ok(G.boxes.every((b) => b.fs >= 12), t + 'no box name under 12px');
      if (sname !== 'default plan') { ok(errs.length === 0, t + 'no page errors ' + errs.join(' | ')); await page.context().close(); continue; }
      // 5 collapse a multi-buy year, then open it from its group box
      const multi = G.rows.find((r, i) => per[i] > 1), n = per[G.rows.indexOf(multi)];
      await page.locator('[data-tl-fold="' + multi.y + '"]').click(); await page.waitForTimeout(150);
      const grp = page.locator('[data-testid=tl-box-group][data-tl-open="' + multi.y + '"]');
      ok((await grp.count()) === 1 && (await grp.locator('.tbn').innerText()).trim() === n + ' assets', t + 'collapsed ' + multi.y + ' shows one "' + n + ' assets" box');
      const G2 = await geo(); ok(G2.boxes.length === G.boxes.length - n + 1, t + 'the other years still show each asset (' + G2.boxes.length + ' boxes)');
      await grp.click(); await page.waitForTimeout(200);
      const G3 = await geo(), r3 = G3.rows.find((r) => r.y === multi.y), tapped = await page.evaluate(() => (document.querySelector('.tlp .box[aria-pressed=true]') || {}).dataset);
      ok(Math.abs(r3.h - 44 * n) < 0.5 && G3.boxes.length === G.boxes.length, t + 'tapping the group box opens ' + multi.y + ' again with each asset on its own (' + r3.h + 'px)');
      ok((await page.locator('[data-tl-fold="' + multi.y + '"]').getAttribute('aria-expanded')) === 'true' && !(await page.evaluate(() => JSON.stringify((JSON.parse(localStorage.getItem('rep-v4')).ui || {}).tlFold || {}))).includes(String(multi.y)), t + 'the year is saved as open again');
      ok(!!tapped && !!tapped.tlSel, t + 'an asset of that year is picked after opening it');
      // 6 tap a stacked box -> picked; hold-drag a stacked box -> tooltip
      const stacked = G3.boxes.filter((b) => b.t >= r3.t - 1 && b.t < r3.t + r3.h - 1);
      const pick = stacked[stacked.length - 1], loc = page.locator('.tlp .box[data-tl-sel="' + pick.id + '"]');
      await loc.scrollIntoViewIfNeeded(); await loc.click({ force: true }); await page.waitForTimeout(150);
      ok((await loc.getAttribute('aria-pressed')) === 'true', t + 'tapping the last box of ' + multi.y + ' picks it (' + pick.name + ')');
      if (w < 900) await page.click('[data-testid=tl-seg-details]');
      const ph3 = (await page.locator('[data-testid=tl-pane] h3').innerText()).trim();
      ok(ph3.indexOf(pick.name.replace(/…$/, '')) === 0, t + 'the pane shows the picked asset (' + ph3 + ')');
      if (w < 900) await page.click('[data-testid=tl-seg-lines]');
      const dl = page.locator('.tlp .box[data-tl-sel="' + pick.id + '"][data-tl-drag]');
      if (await dl.count()) {
        await dl.scrollIntoViewIfNeeded(); const bb = await dl.boundingBox();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.waitForTimeout(600);
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 88, { steps: 4 });
        ok((await page.locator('[data-testid=tl-dtip]').count()) === 1, t + 'a stacked box can be held and dragged (tooltip shows)');
        await page.mouse.up(); await page.waitForTimeout(400);
      }
      ok(errs.length === 0, t + 'no page errors ' + errs.join(' | '));
      await page.context().close();
    }
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
