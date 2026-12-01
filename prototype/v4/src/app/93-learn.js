  /* ---------- Learn (L1): lessons, resources and a word list; reached from Settings, no tab, no Home card ---------- */
  /* Content is data/learn.json bundled by build.py as RepLearn.raw (works offline). Progress is meta.learn.done (schema v22); without IndexedDB it is kept in UI.learnDone. Sections are colSec (DC1: open state is never restored). */
  const LRN = { live: false, ans: {}, tag: 'all', q: '', term: null };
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
    return `<p><a class="chip link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-testid="learn-link">${esc(l.title || u)}</a> ${l.type ? `<span class="tag">${esc(l.type)}</span>` : ''}<br><span class="note">${esc([l.author, l.why].filter(Boolean).join('. '))}</span></p>`;
  };
  const learnTerm = (v) =>
    `<p data-testid="learn-term"><b>${esc(v.term)}</b><br>${esc(v.definition)}${v.example ? `<br><span class="note">Example: ${esc(v.example)}</span>` : ''}</p>`;
  const learnWords = () => {
    const list = RepLearn.board.searchVocab(learnData().vocab, LRN.q);
    return list.length ? list.map(learnTerm).join('') : '<p class="note" data-testid="learn-noterm">No word matches. Try fewer letters.</p>';
  };
  const learnBoard = () => {
    const list = RepLearn.board.filterByTag(learnData().board, LRN.tag);
    return list.length ? list.map(learnLink).join('') : '<p class="note">Nothing under that tag.</p>';
  };
  const learnModule = (m, done) => {
    const a = LRN.ans[m.id],
      vocab = learnData().vocab,
      chips = (m.vocab || []).map((id) => vocab.find((v) => v.id === id)).filter(Boolean),
      sel = chips.find((v) => v.id === LRN.term),
      c = m.check || {};
    const inner = `<section class="card"><p>${esc(m.summary || '')}</p><p><b>Key points</b></p><ul>${(m.keyPoints || []).map((k) => `<li>${esc(k)}</li>`).join('')}</ul>${
      chips.length
        ? `<p><b>Words</b></p>${chips.map((v) => `<button type="button" class="chip${sel === v ? ' on' : ''}" data-lrn-term="${esc(v.id)}" aria-pressed="${sel === v}">${esc(v.term)}</button>`).join('')}${sel ? learnTerm(sel) : ''}`
        : ''
    }${(m.links || []).length ? `<p><b>Links</b></p>${m.links.map(learnLink).join('')}` : ''}<p><b>Check yourself</b></p><p data-testid="learn-q">${esc(c.question || '')}</p>${
      Array.isArray(c.choices)
        ? c.choices.map((t, i) => `<button type="button" class="btn plain" data-lrn-ans="${esc(m.id)}:${i}" data-testid="learn-choice">${a && a.pick === i ? (a.ok ? '✓ ' : '✗ ') : ''}${esc(t)}</button>`).join('')
        : `<button type="button" class="btn plain" data-lrn-ans="${esc(m.id)}:-1">I know this</button>`
    }<p class="note" role="status" data-testid="learn-result">${a ? (a.ok ? 'Correct. This lesson is done.' : 'Not quite. Read the key points and try again.') : done ? 'Done. You can try the question again any time.' : ''}</p>${done ? `<button type="button" class="btn plain" data-lrn-undo="${esc(m.id)}" data-testid="learn-undone">Mark as not done</button>` : ''}</section>`;
    return `<div data-testid="learn-module" data-mod="${esc(m.id)}" data-done="${done}">${colSec('lrn-m-' + m.id, esc(m.title) + (done ? ' ✓' : ''), (m.minutes ? m.minutes + ' min' : 'open') + (done ? ' · done' : ''), inner)}</div>`;
  };
  function learnPage() {
    if (!LRN.live) {
      LRN.live = true;
      LRN.ans = {};
      LRN.tag = 'all';
      LRN.q = '';
      LRN.term = null;
    }
    const d = learnData(),
      meta = learnMeta(),
      ids = d.modules.map((m) => m.id),
      sm = RepLearn.progress.summary(meta, ids),
      tags = RepLearn.board.tags(d.board);
    return `<div class="top"><button class="ic" data-go="settings" aria-label="Back">‹</button><h2>Learn</h2></div>
    <p class="note" data-testid="learn-progress">${sm.done} of ${sm.total} lessons done. Short lessons on how rentals make money, with the key words and a few good places to learn more. Nothing here changes your plan.</p>
    <div class="sec">Lessons</div>${d.modules.map((m) => learnModule(m, RepLearn.progress.isDone(meta, m.id))).join('') || '<p class="note">No lessons are available.</p>'}
    <div class="sec">More to explore</div>
    ${colSec('lrn-res', 'Resources', d.board.length + ' links', `<section class="card">${['all'].concat(tags).map((t) => `<button type="button" class="chip${LRN.tag === t ? ' on' : ''}" data-lrn-tag="${esc(t)}" aria-pressed="${LRN.tag === t}">${esc(t)}</button>`).join('')}<div id="lrn-board">${learnBoard()}</div></section>`)}
    ${colSec('lrn-words', 'Word list', d.vocab.length + ' words', `<section class="card"><label class="f"><span class="lb">Search words</span><span class="iw" style="flex:1;margin-left:var(--gm)"><input style="width:100%;text-align:left" type="search" id="lrn-q" data-lrn-q aria-label="Search words" autocomplete="off" value="${esc(LRN.q)}"></span></label><div id="lrn-words">${learnWords()}</div></section>`)}
    <p class="note">Links open in a new tab and need a connection. Everything else works offline.</p>`;
  }
  const learnRedraw = (focusSel) => {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    const f = focusSel && document.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  };
  document.getElementById('app').addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-lrn-term],[data-lrn-tag],[data-lrn-ans],[data-lrn-undo]');
    if (!t || routeOf() !== 'learn') return;
    const d = t.dataset,
      ids = learnData().modules.map((m) => m.id);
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
      return learnRedraw('[data-coll="lrn-m-' + d.lrnUndo + '"]');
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
