  /* ---------- Learn (L1): lessons, resources and a word list; reached from Settings, no tab, no Home card ---------- */
  /* Content is data/learn.json bundled by build.py as RepLearn.raw (works offline). Progress is meta.learn.done (schema v22); without IndexedDB it is kept in UI.learnDone. Open/closed state is NOT stored: every visit starts collapsed. */
  const LRN = { live: false, open: {}, ans: {}, tag: 'all', q: '', term: null };
  let LRN_C = null;
  const learnData = () => LRN_C || (LRN_C = RepLearn.content.load(RepLearn.raw));
  const learnMeta = () => (IDBMODE && IDBMETA ? IDBMETA : { learn: { done: Array.isArray(UI.learnDone) ? UI.learnDone : [] } });
  const learnSet = (m) => {
    if (IDBMODE && IDBMETA) IDBMETA = m;
    else UI.learnDone = RepLearn.progress.doneList(m);
    save();
  };
  const learnLink = (l) => {
    const u = String((l && l.url) || '');
    if (!/^https:\/\//i.test(u)) return '';
    return `<li class="lrn-link"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-testid="learn-link">${esc(l.title || u)}</a>${l.type ? ` <span class="lrn-kind">${esc(l.type)}</span>` : ''}${l.author ? `<span class="lrn-by">${esc(l.author)}</span>` : ''}${l.why ? `<span class="lrn-why">${esc(l.why)}</span>` : ''}</li>`;
  };
  const learnTerm = (v) =>
    `<div class="lrn-term" data-testid="learn-term"><b>${esc(v.term)}</b><span>${esc(v.definition)}</span>${v.example ? `<span class="lrn-ex">Example: ${esc(v.example)}</span>` : ''}</div>`;
  const learnWords = () => {
    const list = RepLearn.board.searchVocab(learnData().vocab, LRN.q);
    return list.length ? list.map(learnTerm).join('') : '<p class="note" data-testid="learn-noterm">No word matches. Try fewer letters.</p>';
  };
  const learnBoard = () => {
    const list = RepLearn.board.filterByTag(learnData().board, LRN.tag);
    return list.length ? `<ul class="lrn-list">${list.map(learnLink).join('')}</ul>` : '<p class="note">Nothing under that tag.</p>';
  };
  const learnHead = (key, title, sum, open, extra) =>
    `<button type="button" class="lrn-h" data-lrn-sec="${esc(key)}" aria-expanded="${open}" data-testid="learn-h-${esc(key)}"><span>${esc(title)}${extra || ''}</span><span class="cx">${open ? 'Hide ▾' : esc(sum) + ' ▸'}</span></button>`;
  const learnModule = (m, done) => {
    const key = 'm:' + m.id,
      open = !!LRN.open[key],
      a = LRN.ans[m.id],
      vocab = learnData().vocab,
      chips = (m.vocab || []).map((id) => vocab.find((v) => v.id === id)).filter(Boolean),
      sel = chips.find((v) => v.id === LRN.term),
      c = m.check || {};
    const inner = open
      ? `<div class="lrn-body">${m.summary ? `<p>${esc(m.summary)}</p>` : ''}<h4>Key points</h4><ul>${(m.keyPoints || []).map((k) => `<li>${esc(k)}</li>`).join('')}</ul>${
          chips.length
            ? `<h4>Words</h4><div class="lrn-chips">${chips.map((v) => `<button type="button" class="lrn-chip${sel === v ? ' on' : ''}" data-lrn-term="${esc(v.id)}" aria-pressed="${sel === v}">${esc(v.term)}</button>`).join('')}</div>${sel ? learnTerm(sel) : ''}`
            : ''
        }${(m.links || []).length ? `<h4>Links</h4><ul class="lrn-list">${m.links.map(learnLink).join('')}</ul>` : ''}<h4>Check yourself</h4><p class="lrn-q" data-testid="learn-q">${esc(c.question || '')}</p>${
          Array.isArray(c.choices)
            ? `<div class="lrn-choices" role="group" aria-label="Answers">${c.choices.map((t, i) => `<button type="button" class="lrn-choice${a && a.pick === i ? (a.ok ? ' right' : ' wrong') : ''}" data-lrn-ans="${esc(m.id)}:${i}" data-testid="learn-choice">${esc(t)}</button>`).join('')}</div>`
            : `<button type="button" class="btn plain" data-lrn-ans="${esc(m.id)}:-1">I know this</button>`
        }<p class="note" role="status" data-testid="learn-result">${a ? (a.ok ? 'Correct. This lesson is done.' : 'Not quite. Read the key points and try again.') : done ? 'Done. You can try the question again any time.' : ''}</p>${done ? `<button type="button" class="btn plain" data-lrn-undo="${esc(m.id)}" data-testid="learn-undone">Mark as not done</button>` : ''}</div>`
      : '';
    return `<section class="card lrn-mod" data-testid="learn-module" data-mod="${esc(m.id)}" data-done="${done}">${learnHead(key, m.title, (m.minutes ? m.minutes + ' min' : 'open') + (done ? ' · done' : ''), open, done ? ' <span class="lrn-tick" aria-label="done">✓</span>' : '')}${inner}</section>`;
  };
  function learnPage() {
    if (!LRN.live) {
      LRN.live = true;
      LRN.open = {};
      LRN.ans = {};
      LRN.tag = 'all';
      LRN.q = '';
      LRN.term = null;
    }
    const d = learnData(),
      meta = learnMeta(),
      ids = d.modules.map((m) => m.id),
      sm = RepLearn.progress.summary(meta, ids),
      tags = RepLearn.board.tags(d.board),
      rOpen = !!LRN.open.res,
      wOpen = !!LRN.open.words;
    return `<div class="top"><button class="ic" data-go="settings" aria-label="Back">‹</button><h2>Learn</h2></div>
    <p class="note" style="margin:0 4px 6px" data-testid="learn-progress">${sm.done} of ${sm.total} lessons done. Short lessons on how rentals make money, with the key words and a few good places to learn more. Nothing here changes your plan.</p>
    <div class="sec">Lessons</div>${d.modules.map((m) => learnModule(m, RepLearn.progress.isDone(meta, m.id))).join('') || '<p class="note">No lessons are available.</p>'}
    <div class="sec">More to explore</div>
    <section class="card lrn-mod">${learnHead('res', 'Resources', d.board.length + ' links', rOpen)}${
      rOpen
        ? `<div class="lrn-body"><div class="lrn-chips" role="group" aria-label="Filter resources by tag">${['all'].concat(tags).map((t) => `<button type="button" class="lrn-chip${LRN.tag === t ? ' on' : ''}" data-lrn-tag="${esc(t)}" aria-pressed="${LRN.tag === t}">${esc(t)}</button>`).join('')}</div><div id="lrn-board">${learnBoard()}</div></div>`
        : ''
    }</section>
    <section class="card lrn-mod">${learnHead('words', 'Word list', d.vocab.length + ' words', wOpen)}${
      wOpen
        ? `<div class="lrn-body"><input type="search" id="lrn-q" class="lrn-search" data-lrn-q aria-label="Search words" placeholder="Search words" autocomplete="off" value="${esc(LRN.q)}"><div id="lrn-words">${learnWords()}</div></div>`
        : ''
    }</section>
    <p class="note" style="margin:8px 4px">Links open in a new tab and need a connection. Everything else works offline.</p>`;
  }
  const learnRedraw = (focusSel) => {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    const f = focusSel && document.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  };
  document.getElementById('app').addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-lrn-sec],[data-lrn-term],[data-lrn-tag],[data-lrn-ans],[data-lrn-undo]');
    if (!t || routeOf() !== 'learn') return;
    const d = t.dataset,
      ids = learnData().modules.map((m) => m.id);
    if (d.lrnSec !== undefined) {
      LRN.open[d.lrnSec] = !LRN.open[d.lrnSec];
      return learnRedraw('[data-lrn-sec="' + d.lrnSec + '"]');
    }
    if (d.lrnTerm !== undefined) {
      LRN.term = LRN.term === d.lrnTerm ? null : d.lrnTerm;
      return learnRedraw('[data-lrn-term="' + d.lrnTerm + '"]');
    }
    if (d.lrnTag !== undefined) {
      LRN.tag = d.lrnTag;
      return learnRedraw('[data-lrn-tag="' + d.lrnTag + '"]');
    }
    if (d.lrnUndo !== undefined) {
      learnSet(RepLearn.progress.markUndone(learnMeta(), d.lrnUndo));
      delete LRN.ans[d.lrnUndo];
      return learnRedraw('[data-lrn-sec="m:' + d.lrnUndo + '"]');
    }
    const [mid, pick] = d.lrnAns.split(':'),
      m = learnData().modules.find((x) => x.id === mid),
      ok = !!m && (+pick < 0 || +pick === m.check.answer);
    LRN.ans[mid] = { pick: +pick, ok };
    if (ok) learnSet(RepLearn.progress.markDone(learnMeta(), mid, ids));
    learnRedraw('[data-lrn-ans="' + d.lrnAns + '"]');
  });
  document.getElementById('app').addEventListener('input', (e) => {
    if (e.target.dataset.lrnQ === undefined) return;
    LRN.q = e.target.value;
    const w = document.getElementById('lrn-words');
    if (w) w.innerHTML = learnWords();
  });
  window.addEventListener('hashchange', () => {
    if (routeOf() !== 'learn') LRN.live = false;
  });
