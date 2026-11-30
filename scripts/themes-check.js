/* TH1: loads the app in each of the six themes (saved choice via localStorage 'rep-theme', the same key the head script reads),
   checks fonts / radii / tokens / clipping at 320, 393, 820, 1280 and writes one 393px screenshot per theme.
   Usage: node scripts/themes-check.js <v4 dir> <out dir>   (needs playwright; no app change, no grader) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const V4 = path.resolve(process.argv[2] || 'prototype/v4'), OUT = path.resolve(process.argv[3] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const THEMES = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/themes-v2.json'), 'utf8'));
const NAMES = ['oxford', 'clay', 'cottagecore', 'technoir', 'darkacademia', 'ember'];
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = http.createServer((q, rs) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(V4, path.normalize(p)); if (!fs.existsSync(f)) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); rs.end(fs.readFileSync(f)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port; const browser = await chromium.launch(); let bad = 0;
  const say = (ok, m) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + m); };
  for (const n of NAMES) {
    const t = THEMES[n]; const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript((k) => { try { localStorage.setItem('rep-theme', k); } catch (e) {} }, n); const page = await ctx.newPage();
    await page.goto(BASE + '/index.html'); await page.waitForSelector('#app [data-go=settings]'); await page.click('#app [data-go=settings]'); await page.waitForSelector('[data-testid=theme-card]'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const cs = getComputedStyle(document.body), root = getComputedStyle(document.documentElement); const px = (e) => getComputedStyle(e); const fam = cs.fontFamily; const used = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')); return { attr: document.documentElement.getAttribute('data-theme'), fam, used, bg: cs.backgroundColor, rm: root.getPropertyValue('--rm').trim(), num: root.getPropertyValue('--th-font-numbers'), card: px(document.querySelector('.card')).borderRadius, tnum: cs.fontVariantNumeric, sw: document.querySelectorAll('.sw').length, on: document.querySelector('.sw.on') && document.querySelector('.sw.on').dataset.themePick }; });
    say(r.attr === n && r.on === n, n + ': saved choice applied at first paint (data-theme=' + r.attr + ', selected swatch ' + r.on + ')');
    say(r.sw === 6, n + ': six swatches'); say(r.fam.includes(THEMES[n].fontBody.split(' (')[0]), n + ': body font stack starts with ' + r.fam.slice(0, 40));
    say(r.card === t.radiusLg, n + ': card radius ' + r.card + ' = theme large radius ' + t.radiusLg);
    say(r.used.some((f) => f.startsWith(THEMES[n].fontBody.split(' (')[0].split(' ')[0])), n + ': font file loaded (' + r.used.join(', ') + ')');
    for (const w of [320, 393, 820, 1280]) { await page.setViewportSize({ width: w, height: 852 }); await page.waitForTimeout(150); const o = await page.evaluate(() => { const W = document.documentElement.clientWidth; const off = [...document.querySelectorAll('#app *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > W + 1 || b.left < -1) && !e.closest('[hidden]') && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map((e) => (e.className || e.tagName) + ''); return { sx: document.documentElement.scrollWidth - W, off }; }); say(o.sx <= 1 && !o.off.length, n + ' @' + w + ': no horizontal overflow ' + (o.off.join(',') || '')); }
    const CLIP = () => [...document.querySelectorAll('#app *')].filter((e) => { const cs = getComputedStyle(e); if (!e.offsetParent || !(e.textContent || '').trim() || e.children.length > 3) return false; const t = (e.textContent || '').trim(), ell = cs.textOverflow === 'ellipsis' && t.length > 12; return cs.overflowX !== 'visible' && !ell && e.clientWidth > 4 && e.scrollWidth > e.clientWidth + 4; }).slice(0, 4).map((e) => (e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 18));
    for (const w of [320, 393, 820, 1280]) { await page.setViewportSize({ width: w, height: 852 }); await page.goto(BASE + '/index.html'); await page.waitForSelector('#app [data-go=settings]'); await page.waitForTimeout(250); const sets = [];
      sets.push(['planned', await page.evaluate(CLIP)]); await page.click('#app [data-go=settings]'); await page.waitForSelector('[data-testid=theme-card]'); sets.push(['settings', await page.evaluate(CLIP)]);
      await page.goto(BASE + '/index.html'); await page.waitForSelector('[data-go^="h/"]', { state: 'attached' }); await page.evaluate(() => document.querySelector('[data-go^="h/"]').click()); await page.waitForTimeout(400); sets.push(['asset', await page.evaluate(CLIP)]);
      for (const [pg, c] of sets) say(!c.length, n + ' @' + w + ' ' + pg + ': no clipped text ' + c.join(' | ')); }
    await page.setViewportSize({ width: 393, height: 852 }); await page.goto(BASE + '/index.html'); await page.waitForSelector('#app [data-go=settings]'); await page.click('#app [data-go=settings]'); await page.waitForSelector('[data-testid=theme-card]'); await page.evaluate(() => document.querySelector('[data-testid=theme-card]').scrollIntoView()); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, 'th1-' + n + '-settings-393.png'), fullPage: false });
    await page.goto(BASE + '/index.html'); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, 'th1-' + n + '-main-393.png') }); await ctx.close();
  }
  await browser.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
