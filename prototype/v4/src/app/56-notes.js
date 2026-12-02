  /* ---------- N1: your notes. Stored in S.notes (saved as the portfolio's top-level notes[] by data/schema.js, so a backup carries them). The sheet is never saved open. ---------- */
  const NOTE_MAX = 2000;
  const userNotes = () =>
    Array.isArray(S.notes) ? S.notes.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string') : [];
  const sortedNotes = (list) =>
    list
      .map((n, i) => [n, i])
      .sort((a, b) => (b[0].pinned ? 1 : 0) - (a[0].pinned ? 1 : 0) || b[1] - a[1])
      .map((x) => x[0]); /* pinned first, then newest first */
  const noteAssetName = (id) => {
    if (!id) return '';
    const h = S.houses.find((x) => x.id === id);
    return h ? h.addr || 'Untitled asset' : 'an asset that was removed';
  };
  function noteForm(n) {
    const id = n ? n.id : '';
    const opts = S.houses
      .map((h) => `<option value="${esc(h.id)}"${n && n.assetId === h.id ? ' selected' : ''}>${esc(h.addr || 'Untitled asset')}</option>`)
      .join('');
    return `<div class="nform" data-testid="note-form"><textarea rows="3" maxlength="${NOTE_MAX}" data-note-text aria-label="Note text" placeholder="Write a note">${n ? esc(n.text) : ''}</textarea>
      <label class="note">Link to an asset (optional)<select data-note-asset aria-label="Link this note to an asset" data-testid="note-asset"><option value="">None</option>${opts}</select></label>
      <div><button type="button" class="btn" data-note-save="${esc(id)}" data-testid="note-save">${n ? 'Save note' : 'Add note'}</button>${n ? '<button type="button" class="chip" data-note-cancel data-testid="note-cancel">Cancel</button>' : ''}</div></div>`;
  }
  function userNotesSheet() {
    if (!UI.notesOpen) return '';
    const list = sortedNotes(userNotes());
    const rows = list
      .map((n) => {
        if (UI.noteEdit === n.id) return `<div class="card nitem" data-testid="note-item" data-note-id="${esc(n.id)}">${noteForm(n)}</div>`;
        const nm = noteAssetName(n.assetId);
        return `<div class="card nitem" data-testid="note-item" data-note-id="${esc(n.id)}">${n.pinned ? '<span class="tag" style="margin:0">Pinned</span>' : ''}<p class="ntext" data-testid="note-text">${esc(n.text)}</p>${nm ? `<p class="note">About: ${esc(nm)}</p>` : ''}
        <div><button type="button" class="chip" data-note-pin="${esc(n.id)}" aria-pressed="${n.pinned ? 'true' : 'false'}" data-testid="note-pin">${n.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="chip" data-note-edit="${esc(n.id)}" data-testid="note-edit">Edit</button><button type="button" class="chip dng" data-note-del="${esc(n.id)}" data-testid="${UI.noteDel === n.id ? 'note-del-yes' : 'note-del'}">${UI.noteDel === n.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`;
      })
      .join('');
    return `<section class="card notesheet" data-testid="notes-sheet" aria-label="Notes"><div class="nhead"><b>Notes</b><button type="button" class="chip" data-notes-close data-testid="notes-close" aria-label="Close notes">Close</button></div>
      ${UI.noteEdit ? '' : noteForm(null)}
      ${list.length ? `<div class="nlist" data-testid="notes-list">${rows}</div>` : '<p class="note" data-testid="notes-empty">No notes yet.</p>'}</section>`;
  }
  const userNotesBtn = () =>
    `<button type="button" class="chip" data-notes-open data-testid="notes-link" aria-expanded="${UI.notesOpen ? 'true' : 'false'}">Notes${userNotes().length ? ' (' + userNotes().length + ')' : ''}</button><button type="button" class="chip" data-go="timeline" data-testid="timeline-link">Timeline</button>`;
  function assetNotesHtml(h) {
    const list = sortedNotes(userNotes().filter((n) => n.assetId === h.id));
    if (!list.length) return '';
    return `<section class="card" data-testid="asset-notes"><b>Notes</b><div class="nlist">${list.map((n) => `<div class="card nitem"><p class="ntext">${esc(n.text)}</p></div>`).join('')}</div><p class="note">Edit notes from the Notes button on the main page.</p></section>`;
  }
  /* returns true when the click was a notes action */
  function notesClick(t) {
    const d = t.dataset;
    const find = (id) => (Array.isArray(S.notes) ? S.notes.find((n) => n && n.id === id) : null);
    const now = Date.now();
    if (d.notesOpen !== undefined || d.notesClose !== undefined) {
      UI.notesOpen = d.notesOpen !== undefined ? !UI.notesOpen : false;
      UI.noteEdit = null;
      UI.noteDel = null;
      render();
      return true;
    }
    if (d.noteSave !== undefined) {
      const box = t.closest('.nform');
      const text = String((box.querySelector('[data-note-text]') || {}).value || '').trim().slice(0, NOTE_MAX);
      const sel = box.querySelector('[data-note-asset]');
      const assetId = sel && sel.value && S.houses.some((h) => h.id === sel.value) ? sel.value : null;
      if (!text) return true;
      if (d.noteSave) {
        const n = find(d.noteSave);
        if (n) Object.assign(n, { text, assetId, updatedAt: now });
      } else {
        if (!Array.isArray(S.notes)) S.notes = [];
        S.notes.push({ id: RepData.uuid(), text, pinned: false, assetId, createdAt: now, updatedAt: now });
      }
      UI.noteEdit = null;
      save();
      render();
      return true;
    }
    if (d.noteCancel !== undefined || d.noteEdit !== undefined) {
      UI.noteEdit = d.noteEdit !== undefined ? d.noteEdit : null;
      UI.noteDel = null;
      render();
      return true;
    }
    if (d.notePin !== undefined) {
      const n = find(d.notePin);
      if (n) {
        n.pinned = !n.pinned;
        n.updatedAt = now;
        save();
      }
      render();
      return true;
    }
    if (d.noteDel !== undefined) {
      if (UI.noteDel !== d.noteDel) UI.noteDel = d.noteDel;
      else {
        S.notes = (S.notes || []).filter((n) => n && n.id !== d.noteDel);
        UI.noteDel = null;
        save();
      }
      render();
      return true;
    }
    return false;
  }
