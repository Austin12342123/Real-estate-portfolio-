/* PFP1 e2e: the round account picture in the header, the Accounts page and the picture picker.
   Run: NODE_PATH=$(npm root -g) PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node tests/pfp1/pfp1.e2e.js   (SHOTS=dir to save screenshots) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const V4 = path.resolve(__dirname, '../../prototype/v4');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(V4, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(V4) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const T = (id) => '[data-testid=' + id + ']';
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errs = [];
  const open = async (w, scheme) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme || 'light' }), page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); fails++; errs.push(e.message); });
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random());
    await page.waitForSelector(T('page-tabs'));
    return { ctx, page };
  };
  /* E07 regression (full grader run 20261212T213835-17674): hash changes while the app is still starting must never throw (the Accounts-page hashchange handler used routeOf before it existed) */
  for (const w of [390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }), page = await ctx.newPage(), early = [];
    page.on('pageerror', (e) => early.push(e.message));
    await page.addInitScript(() => { let n = 0; const t = setInterval(() => { try { location.hash = '#h' + (n++ % 3); } catch (e) {} if (n > 60) clearInterval(t); }, 1); });
    await page.goto(base + '/index.html?tl_coach=0&y=' + Math.random(), { waitUntil: 'commit' });
    await page.waitForTimeout(1500);
    ok(early.length === 0, w + ': hash changes during start-up throw nothing (' + early.slice(0, 1).join('') + ')');
    await ctx.close();
  }
  /* a generated 600 x 300 PNG: left half one colour, right half another (so the centred crop is checkable) */
  const png = await (async () => {
    const p = await browser.newPage(); await p.goto('about:blank');
    const b64 = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 300; const x = c.getContext('2d'); x.fillStyle = 'rgb(200,30,30)'; x.fillRect(0, 0, 300, 300); x.fillStyle = 'rgb(30,30,200)'; x.fillRect(300, 0, 300, 300); return c.toDataURL('image/png').split(',')[1]; });
    await p.close(); return Buffer.from(b64, 'base64');
  })();
  const go = async (page) => { await page.click(T('acct-avatar')); await page.waitForSelector(T('acct-page')); };
  const headerKind = (page) => page.evaluate(() => { const b = document.querySelector('[data-testid=acct-avatar]'); return b.querySelector('img') ? 'photo' : b.querySelector('svg') ? 'svg:' + b.querySelector('svg').getAttribute('class') : 'initial'; });
  const reload = async (page) => { await page.reload(); await page.waitForSelector(T('page-tabs') + ',' + T('acct-page')); };

  for (const w of [320, 390, 1280]) {
    const { ctx, page } = await open(w);
    const m = await page.evaluate(() => { const b = document.querySelector('[data-testid=acct-avatar]'), r = b.getBoundingClientRect(); return { h: r.height, w: r.width, right: r.right, label: b.getAttribute('aria-label'), sw: document.documentElement.scrollWidth, iw: innerWidth, rad: getComputedStyle(b).borderRadius }; });
    ok(m.h >= 44 && m.w >= 44 && Math.abs(m.h - m.w) < 1, w + ': avatar visible in the header, round and >= 44px (' + m.w + 'x' + m.h + ')');
    ok(m.label === 'Account: Account 1', w + ': aria-label names the account (' + m.label + ')');
    ok(m.right <= m.iw && m.sw <= m.iw, w + ': header has no horizontal overflow');
    ok((await headerKind(page)) === 'initial', w + ': default avatar is the initial');
    if (SHOTS && w === 390) await page.screenshot({ path: path.join(SHOTS, 'pfp1-header-390.png') });
    await go(page);
    ok(/#account$/.test(page.url()), w + ': tap opens the Accounts page (#account)');
    const txt = await page.locator('#app').innerText();
    ok(/Account 1/.test(txt) && /Planned assets/.test(txt) && /Saved plans/.test(txt), w + ': page shows name, which account is open and portfolio facts');
    ok(await page.locator(T('acct-signin-btn')).isDisabled() && await page.locator(T('acct-signout-btn')).isDisabled() && /Sign-in and sign-out come once online sign-in is live\. Your accounts stay on this device\./.test(txt), w + ': sign in / sign out are disabled with the plain note');
    const sz = await page.evaluate(() => { const bad = []; document.querySelectorAll('#app button, #app label.btn').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) bad.push(b.dataset.testid || b.className); if (r.right > innerWidth + 1) bad.push('overflow:' + (b.dataset.testid || b.className)); }); return { bad, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
    ok(sz.bad.length === 0 && sz.sw <= sz.iw, w + ': page buttons >= 44px, nothing overflows (' + sz.bad.join(',') + ')');
    if (SHOTS && w === 390) await page.screenshot({ path: path.join(SHOTS, 'pfp1-accounts-390.png'), fullPage: true });
    await page.click(T('acct-change-photo')); await page.waitForSelector(T('acct-picker'));
    ok((await page.locator('[data-testid=acct-base] button').count()) === 12, w + ': picker offers 12 built-in pictures');
    const pk = await page.evaluate(() => { const o = [...document.querySelectorAll('[data-testid=acct-base] button')].map((b) => b.getBoundingClientRect()); return { sizes: o.slice(0, 2).map((r) => r.width + 'x' + r.height), small: o.filter((r) => r.width < 43.5 || r.height < 43.5).length, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
    ok(pk.small === 0 && pk.sw <= pk.iw, w + ': picker items >= 44px, no overflow');
    if (SHOTS && w === 390) await page.screenshot({ path: path.join(SHOTS, 'pfp1-picker-390.png'), fullPage: true });
    await page.click(T('acct-cancel')); await page.click(T('acct-back'));
    await page.waitForSelector(T('page-tabs'));
    ok(!/#account/.test(page.url()), w + ': Back returns to the portfolio');
    await ctx.close();
  }

  { const { ctx, page } = await open(390);
    await go(page); await page.click(T('acct-change-photo')); await page.click(T('acct-av-a5'));
    await page.waitForSelector(T('acct-msg'));
    await page.click(T('acct-back')); await page.waitForSelector(T('page-tabs'));
    ok((await headerKind(page)).startsWith('svg:'), 'built-in avatar changes the header avatar');
    const k1 = await headerKind(page);
    await reload(page); await page.waitForSelector(T('page-tabs'));
    ok((await headerKind(page)) === k1, 'built-in avatar persists after reload');
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-avatar')).id === 'a5'), 'stored as rep-v4-avatar for Account 1');
    /* upload: too big first */
    await go(page); await page.click(T('acct-change-photo'));
    await page.setInputFiles(T('acct-file'), { name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 10, 1) });
    await page.waitForSelector(T('acct-msg'));
    ok(/too big.*8 MB/.test(await page.locator(T('acct-msg')).innerText()), 'an input over 8 MB is rejected with a plain message');
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('rep-v4-avatar')).t === 'b'), 'the rejected file did not change the stored picture');
    await page.setInputFiles(T('acct-file'), { name: 'a.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('rep-v4-avatar')).t === 'p'; } catch (e) { return false; } });
    const st = await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('rep-v4-avatar')); return { len: v.u.length, jpeg: /^data:image\/jpeg;base64,/.test(v.u) }; });
    ok(st.jpeg && st.len < 160000, 'uploaded photo is stored as a small JPEG data URL (' + st.len + ' chars)');
    /* the crop is the centred square: 600x300 -> middle 300x300 spans both colours half and half */
    const px = await page.evaluate(() => new Promise((res) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const g = (a, b) => [...x.getImageData(a, b, 1, 1).data]; res({ w: im.width, h: im.height, l: g(30, 128), r: g(225, 128) }); }; im.src = JSON.parse(localStorage.getItem('rep-v4-avatar')).u; }));
    ok(px.w === 256 && px.h === 256 && px.l[0] > 150 && px.l[2] < 80 && px.r[2] > 150 && px.r[0] < 80, 'photo is a 256 px centred square (left red, right blue)');
    await page.click(T('acct-back')); await page.waitForSelector(T('page-tabs'));
    ok((await headerKind(page)) === 'photo', 'the header shows the uploaded photo');
    await reload(page); ok((await headerKind(page)) === 'photo', 'the photo persists after reload');
    /* Account 2 is separate */
    await go(page); await page.click(T('acct-opt-add')); await page.waitForSelector(T('acct-add-box'));
    await Promise.all([page.waitForNavigation({ timeout: 3000 }), page.click(T('acct-add-empty'))]); await page.waitForSelector(T('acct-page'));
    await page.click(T('acct-back')); await page.waitForSelector(T('page-tabs'));
    ok((await headerKind(page)) === 'initial', 'Account 2 starts with its own default avatar (not Account 1\'s photo)');
    await go(page); await page.click(T('acct-change-photo')); await page.click(T('acct-av-a2'));
    await page.waitForSelector(T('acct-msg'));
    const keys = await page.evaluate(() => { const f = document.createElement('iframe'); document.body.appendChild(f); const raw = f.contentWindow.localStorage; const o = { a2: raw.getItem('rep-acct2:rep-v4-avatar'), a1: JSON.parse(raw.getItem('rep-v4-avatar')).t }; f.remove(); return o; }); /* the real storage, beside the Account 2 look-alike the page uses */
    ok(/"a2"/.test(keys.a2) && keys.a1 === 'p', 'Account 2 picture is stored under rep-acct2: and Account 1 photo is untouched');
    await Promise.all([page.waitForNavigation({ timeout: 8000 }), page.click(T('acct-opt-switch'))]); await page.waitForSelector(T('acct-page'));
    await page.click(T('acct-back')); await page.waitForSelector(T('page-tabs'));
    ok((await headerKind(page)) === 'photo', 'switching back to Account 1 shows its photo');
    /* reset */
    await go(page); await page.click(T('acct-change-photo')); await page.click(T('acct-av-reset')); await page.waitForSelector(T('acct-msg'));
    ok(await page.evaluate(() => localStorage.getItem('rep-v4-avatar') === null), 'Remove picture clears it for this account only');
    ok(await page.evaluate(() => localStorage.getItem('rep-acct2:rep-v4-avatar') !== null), 'Account 2 picture still there');
    /* the page keeps working when sign-in is touched: no network calls were made by it */
    await ctx.close(); }

  /* PFP2: keyboard focus. The photo control is reachable by Tab with a visible ring, Enter opens the picker, Escape/Done give focus back, focus never drops to the body */
  for (const w of [320, 390, 1280]) {
    const { ctx, page } = await open(w);
    const ae = async () => { await page.waitForTimeout(60); return page.evaluate(() => { const a = document.activeElement; return { body: a === document.body, id: a.dataset && a.dataset.testid || a.id || a.tagName }; }); };
    await go(page);
    await page.focus(T('acct-change-photo')); await page.keyboard.press('Enter'); await page.waitForSelector(T('acct-picker'));
    ok(/^acct-av-/.test((await ae()).id), w + ': opening the picker moves focus to its first control (' + (await ae()).id + ')');
    let n = 0; while ((await ae()).id !== 'acct-file' && n++ < 30) await page.keyboard.press('Tab');
    ok((await ae()).id === 'acct-file', w + ': Tab reaches the Choose from photos control (' + n + ' tabs)');
    const ring = await page.evaluate(() => { const l = document.querySelector('[data-testid=acct-photo-btn]'), cs = getComputedStyle(l), r = l.getBoundingClientRect(); return { st: cs.outlineStyle, wd: parseFloat(cs.outlineWidth), r: r.width }; });
    ok(ring.st !== 'none' && ring.wd >= 2 && ring.r > 100, w + ': the focused photo control shows a visible outline (' + ring.st + ' ' + ring.wd + 'px)');
    const fc = page.waitForEvent('filechooser', { timeout: 8000 }).then(() => true, () => false);
    /* wait until focus has really settled on the input (the page's own follow-up focus pass can land a task later), then assert it, then press Enter */
    await page.waitForFunction(() => document.activeElement && document.activeElement.dataset.testid === 'acct-file', null, { timeout: 3000 }).catch(() => {});
    const pre = (await ae()).id; ok(pre === 'acct-file', w + ': focus is on the photo control before Enter (' + pre + ')');
    await page.keyboard.press('Enter');
    ok(await fc, w + ': Enter on the focused photo control opens the file picker');
    await page.keyboard.press('Escape');
    await page.waitForSelector(T('acct-picker'), { state: 'detached' });
    ok((await ae()).id === 'acct-change-photo', w + ': Escape closes the picker and returns focus to the opener (' + (await ae()).id + ')');
    await page.focus(T('acct-avatar-big')); await page.keyboard.press('Enter'); await page.waitForSelector(T('acct-picker'));
    await page.click(T('acct-cancel'));
    ok((await ae()).id === 'acct-avatar-big', w + ': Done returns focus to the avatar that opened the picker');
    await page.focus(T('acct-opt-rename')); await page.keyboard.press('Enter'); await page.waitForSelector(T('acct-rename'));
    ok((await ae()).id === 'acct-name-input', w + ': rename moves focus into the name box');
    await page.keyboard.press('Escape');
    ok((await ae()).id === 'acct-opt-rename', w + ': Escape from rename returns focus to the Rename button');
    await page.focus(T('acct-opt-add')); await page.keyboard.press('Enter'); await page.waitForSelector(T('acct-add-box'));
    ok(!(await ae()).body, w + ': add panel holds focus');
    await page.click(T('acct-cancel'));
    ok((await ae()).id === 'acct-opt-add', w + ': Cancel from add returns focus to Add a second account');
    await ctx.close();
  }

  /* PFP2: a file that is not an image (named .png) shows the plain message, no page error; "Picture saved" clears when leaving #account */
  { const { ctx, page } = await open(390);
    await go(page); await page.click(T('acct-change-photo'));
    await page.setInputFiles(T('acct-file'), { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('this is not an image') });
    await page.waitForSelector(T('acct-msg'));
    ok(/Could not read that picture\. Try a JPEG, PNG or WebP photo\./.test(await page.locator(T('acct-msg')).innerText()), 'a non-image .png shows the plain "Could not read that picture" message');
    ok(await page.evaluate(() => localStorage.getItem('rep-v4-avatar') === null), 'the non-image file did not change the stored picture');
    ok(!(await page.evaluate(() => document.activeElement === document.body)), 'focus is not on the body after the failed upload');
    await page.click(T('acct-av-a5')); await page.waitForSelector(T('acct-msg'));
    await page.click(T('acct-back')); await page.waitForSelector(T('page-tabs')); await go(page);
    ok((await page.locator(T('acct-msg')).count()) === 0, 'the "Picture saved" message is gone after leaving and returning to #account');
    await ctx.close(); }

  /* no network calls from the accounts page */
  { const { ctx, page } = await open(390); const reqs = [];
    page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) reqs.push(r.url()); });
    await go(page); await page.click(T('acct-signin-btn'), { force: true, timeout: 800 }).catch(() => {}); await page.waitForTimeout(300);
    ok(reqs.length === 0, 'Accounts page makes no outside network calls (' + reqs.join(',') + ')');
    await ctx.close(); }

  /* every theme: the avatar button text and the picker stay readable */
  { const { ctx, page } = await open(390);
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    for (const th of ['oxford', 'clay', 'cottagecore', 'technoir', 'darkacademia', 'ember']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), th);
      const c = await page.evaluate(() => { const b = document.querySelector('[data-testid=acct-avatar] .av-init'), cv = document.createElement('canvas').getContext('2d'); const rgb = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; }; const cs = getComputedStyle(b); return { fg: rgb(cs.color), bg: rgb(cs.backgroundColor), fs: parseFloat(cs.fontSize) }; });
      const L1 = lum(c.fg), L2 = lum(c.bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      ok(cr >= 4.5 && c.fs >= 12, 'theme ' + th + ': avatar initial contrast ' + cr.toFixed(2) + ' >= 4.5, ' + c.fs + 'px');
    }
    await ctx.close(); }

  await browser.close(); srv.close();
  ok(errs.length === 0, 'no page errors');
  console.log(fails ? 'PFP1 E2E FAILED: ' + fails : 'PFP1 E2E OK'); process.exit(fails ? 1 : 0);
})();
