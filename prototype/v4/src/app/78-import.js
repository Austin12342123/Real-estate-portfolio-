  /* ---------- import from listing ---------- */
  const PROMPT = `Here is a Zillow listing: <PASTE THE LINK HERE, or paste the listing text / attach screenshots>

Create a file named house.json for my real estate portfolio app. Use only facts you can actually read from the listing. Do not guess. If a value is not shown, set it to null and mark its source "missing". If you can only estimate a value (for example insurance), mark its source "estimate" and say how in "note".

Reply with JSON only, in exactly this format:

{
  "schema": "house-listing/1",
  "listingUrl": "<url or null>",
  "capturedOn": "YYYY-MM-DD",
  "address": "street, city, state zip",
  "price":       { "value": 0, "source": "listing" },
  "rentMonthly": { "value": 0, "source": "listing|estimate|missing", "note": "" },
  "taxAnnual":   { "value": 0, "source": "listing|estimate|missing" },
  "insuranceAnnual": { "value": 0, "source": "listing|estimate|missing" },
  "hoaMonthly":  { "value": 0, "source": "listing|missing" },
  "info": { "beds": 0, "baths": 0, "sqft": 0, "yearBuilt": 0, "propertyType": "" }
}

Money is US dollars as plain numbers. taxAnnual and insuranceAnnual are per YEAR; rentMonthly and hoaMonthly are per MONTH. Do not include interest rate or down payment.`;
  /* D4: the pasted text is kept (a failed read never clears it) and the error says where the text is wrong */
  let impText = '',
    bkText = '';
  /* where does JSON.parse stop? (the engine message does not always carry a position, so the text is scanned the same way) */
  const jsonErrPos = (t) => {
    let i = 0;
    const n = t.length,
      ws = () => {
        while (i < n && ' \t\r\n'.indexOf(t[i]) >= 0) i++;
      },
      fail = (p) => {
        throw p;
      },
      str = () => {
        i++;
        while (i < n && t[i] !== '"') {
          if (t[i] === '\\') i++;
          if (t[i] === '\n') fail(i);
          i++;
        }
        if (i >= n) fail(n);
        i++;
      },
      val = () => {
        ws();
        const c = t[i];
        if (c === '{') {
          i++;
          ws();
          if (t[i] === '}') {
            i++;
            return;
          }
          for (;;) {
            ws();
            if (t[i] !== '"') fail(i);
            str();
            ws();
            if (t[i] !== ':') fail(i);
            i++;
            val();
            ws();
            if (t[i] === ',') {
              i++;
              continue;
            }
            if (t[i] === '}') {
              i++;
              return;
            }
            fail(i);
          }
        }
        if (c === '[') {
          i++;
          ws();
          if (t[i] === ']') {
            i++;
            return;
          }
          for (;;) {
            val();
            ws();
            if (t[i] === ',') {
              i++;
              continue;
            }
            if (t[i] === ']') {
              i++;
              return;
            }
            fail(i);
          }
        }
        if (c === '"') return str();
        const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(t.slice(i, i + 40));
        if (!m) fail(i);
        i += m[0].length;
      };
    try {
      val();
      ws();
      return i < n ? i : -1;
    } catch (p) {
      return typeof p === 'number' ? p : -1;
    }
  };
  const jsonWhere = (text, err) => {
    const m = String((err && err.message) || ''),
      lc = /line (\d+) column (\d+)/.exec(m),
      ps = /position (\d+)/.exec(m),
      lines = text.split('\n');
    let pos = jsonErrPos(text);
    if (pos < 0) {
      pos = text.length;
      if (lc) pos = lines.slice(0, +lc[1] - 1).reduce((a, l) => a + l.length + 1, 0) + (+lc[2] - 1);
      else if (ps) pos = +ps[1];
    }
    pos = Math.max(0, Math.min(pos, text.length));
    const head = text.slice(0, pos).split('\n'),
      line = head.length,
      col = head[head.length - 1].length + 1,
      snip = (lines[line - 1] || '').trim().slice(0, 60),
      end = pos >= text.length && text.trim() !== '';
    return {
      pos,
      msg: end
        ? 'The text ends too early (line ' + line + ', column ' + col + '): a closing } or ] or quote is missing.'
        : 'Line ' + line + ', column ' + col + (snip ? ', near “' + snip + '”' : '') + ': a quote, comma or bracket is wrong or missing here.',
    };
  };
  const listingWhere = (m) =>
    /schema/i.test(m) ? ' (look at the "schema" line)' : /price/i.test(m) ? ' (look at "price" and its "value")' : '';
  function importPage(id) {
    const target = id === 'new' ? null : H(id),
      res = imp && imp.res;
    const badge = (x) => `<span class="src ${x}">${x}</span>`;
    const preview = !res
      ? ''
      : res.ok
        ? `<section class="card" data-testid="import-preview"><b>Preview of ${esc((imp && imp.name) || 'your file')}</b><br><span class="note">listing = from the page · estimate = a guess</span><table class="cmp">${res.rows.map((x) => `<tr><td>${x[0]}</td><td>${esc(x[1])}</td><td>${badge(x[2])}</td></tr>`).join('')}</table>
      ${res.rows.some((x) => x[2] === 'missing') ? '<p class="note">Anything missing keeps a default; edit it afterward.</p>' : ''}
      <button class="btn" style="width:100%;margin-top:8px" data-apply-listing="${id}" data-testid="import-apply">${target ? 'Fill this house' : 'Add it, then review'}</button></section>`
        : `<div class="warnbox" data-testid="import-error">⚠ ${esc(res.error)}</div>`;
    return `<div class="top"><button class="ic" data-go="${target ? 'h/' + id : ''}" aria-label="Back">‹</button><h2>Import from listing</h2></div>
    <section class="card"><p class="note" style="margin:0 0 6px">Takes about a minute.</p><ol class="steps"><li>Copy the prompt.</li><li>Paste it into a Claude chat with your Zillow link. If Claude cannot open the page, paste the listing text or screenshots instead.</li><li>Paste Claude's reply into the box below, or drop the <code>.json</code> file on this page. It is read as soon as it lands.</li></ol>
      <button class="btn plain" data-copyprompt data-testid="copy-prompt">Copy Claude prompt</button><p class="note" id="cpm"></p>
      <details><summary class="note" style="font-size:14px;padding:8px 0">Show the prompt</summary><pre class="pre">${esc(PROMPT)}</pre></details>
      <label class="btn ${res && res.ok ? 'plain ' : ''}filebtn" style="margin-top:8px">${res && res.ok ? 'Choose a different file' : 'Choose listing file'}<input type="file" accept=".json,application/json,text/plain" hidden data-listing-file data-testid="import-listing-file" aria-label="Choose listing file"></label>
      <textarea data-listing-text id="lt" rows="5" aria-label="Paste the listing file contents" ${res && !res.ok ? 'aria-invalid="true"' : ''} placeholder="Paste listing JSON here">${esc(impText)}</textarea><button class="btn plain" data-read-listing>Read pasted text</button></section>${preview}`;
  }
  function readListing(text) {
    let o = null,
      w = null;
    impText = text;
    try {
      o = JSON.parse(text);
    } catch (e) {
      o = null;
      w = jsonWhere(text, e);
    }
    const r0 = o === null ? { ok: false, error: 'That text is not valid JSON. ' + w.msg } : E.fromListing(o);
    if (!r0.ok && o !== null) r0.error += listingWhere(r0.error);
    imp = { name: impName, res: r0 };
    render();
    const ta = document.querySelector('[data-listing-text]');
    if (ta && w) {
      try {
        ta.setSelectionRange(w.pos, Math.min(ta.value.length, w.pos + 1));
      } catch (e) {}
    }
  }
  /* D4: paste or drop a listing straight onto the page: no copy-prompt / save-file / upload round trip needed */
  document.getElementById('app').addEventListener('paste', (e) => {
    const t = e.target;
    if (!(t && t.dataset && t.dataset.listingText !== undefined)) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (!txt) return;
    e.preventDefault();
    readListing(txt);
  });
  document.getElementById('app').addEventListener('input', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.listingText !== undefined) impText = t.value;
    else if (t && t.id === 'bkin') bkText = t.value;
  });
  document.addEventListener('dragover', (e) => {
    if (routeOf().startsWith('import/')) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (!routeOf().startsWith('import/')) return;
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      impName = f.name;
      const rd = new FileReader();
      rd.onload = () => readListing(String(rd.result));
      rd.readAsText(f);
    } else {
      const txt = e.dataTransfer && e.dataTransfer.getData('text');
      if (txt) readListing(txt);
    }
  });
  function applyListing(id) {
    if (!imp || !imp.res || !imp.res.ok) return;
    const x = imp.res,
      extra = { listingUrl: x.url || '', info: x.info || {}, fresh: false };
    let h = id === 'new' ? null : H(id);
    if (h) Object.assign(h, x.patch, extra);
    else {
      h = E.newHouse(Object.assign({}, x.patch, extra));
      E.register(S, h);
      S.houses.push(h);
    }
    imp = null;
    impText = '';
    save();
    goto('h/' + h.id);
  }

  function stageBackup(text) {
    try {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.houses) || !d.g) throw 0;
      pendingImport = d;
      notice = '';
    } catch (x) {
      pendingImport = null;
      let wh = '';
      try {
        JSON.parse(text);
        wh = ' The text is JSON but is not a backup (it needs "houses" and "g").';
      } catch (e2) {
        wh = ' ' + jsonWhere(text, e2).msg;
      }
      notice = 'That is not a valid backup. Nothing was changed.' + wh;
    }
    bkText = text; /* D4: the pasted text stays in the box */
    render();
  }
