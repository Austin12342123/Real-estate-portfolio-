const http = require('http'), fs = require('fs'), path = require('path');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const E = require(path.join(V4, 'engine.js'));
const DATA_V = +/const DATA_V = (\d+)/.exec(fs.readFileSync(path.join(V4, 'app.js'), 'utf8'))[1];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
async function start() {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return 'http://127.0.0.1:' + srv.address().port;
}
async function openApp(browser, base, w, h, hash, mut) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); S.v = DATA_V; if (mut) mut(S);
  await page.goto(base + '/manifest.webmanifest?x=' + Math.random());
  await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, ['rep-v4', S]);
  await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random() + (hash || ''));
  await page.waitForTimeout(500);
  return { ctx, page, errs, S };
}
module.exports = { E, srv, start, openApp, V4 };
