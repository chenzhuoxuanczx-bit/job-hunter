// history.js — Application History tab: record CRUD, stage timelines, terminal
// outcomes, editable stage library, filters and sorting. All data flows through
// the shared store (L009 — no duplicated status fields; the Summary reads the same records).
import { store, SYSTEM_STAGE_IDS, esc } from './storage.js';

const APPLIED = 's-applied';
const OFFER = 's-offer';

const openIds = new Set();
let focusPlan = null;
let lastFocus = null;
const sortState = { key: 'date', dir: 'desc' };
const filters = { text: '', stage: '', outcome: '' };

const uid = (p) => (p || 'r') + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4);
const ev = (stageId, date, note = '') => ({ id: 'e-' + Math.random().toString(36).slice(2, 9), stageId, date, note: note || '' });
function todayLocal() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + mm + '-' + dd;
}
function usedStageIds() {
  const set = new Set();
  store.records.forEach((r) => {
    r.stageHistory.forEach((e) => set.add(e.stageId));
    if (r.outcome) set.add(r.outcome.fromStageId);
  });
  return set;
}

// ===== alert (shared #globalAlert region; main.js owns import/export messaging) =====
const alertEl = () => document.getElementById('globalAlert');
function showAlert(msg) {
  const el = alertEl();
  el.textContent = msg || 'Browser storage is unavailable or full. Your latest change is kept in this session only and will be lost on page reload.';
  el.classList.add('show');
}
function clearAlert() {
  const el = alertEl();
  el.classList.remove('show');
  el.textContent = '';
}
function showInlineError(el, msg) { showAlert(msg); el.focus(); }

// ===== filtering + sorting =====
function matchesText(r, q) {
  return !q || (r.company + ' ' + r.role + ' ' + (r.jd || '') + ' ' + (r.remark || '')).toLowerCase().includes(q);
}
function matchesStage(r) {
  if (!filters.stage) return true;
  const cur = store.currentStage(r);
  return Boolean(cur && cur.stageId === filters.stage);
}
function matchesOutcome(r) {
  if (!filters.outcome) return true;
  const f = filters.outcome;
  if (f === 'progress') return !(r.outcome || store.currentStage(r)?.stageId === OFFER);
  if (f === 'offer') return store.currentStage(r)?.stageId === OFFER && !r.outcome;
  if (f === 'rejected' || f === 'withdrawn') return r.outcome?.type === f;
  return true;
}
function visibleRecords() {
  const q = filters.text.trim().toLowerCase();
  const rows = store.records.filter((r) => matchesText(r, q) && matchesStage(r) && matchesOutcome(r));
  const dir = sortState.dir === 'asc' ? 1 : -1;
  return rows.sort((a, b) => {
    let va; let vb;
    if (sortState.key === 'company') { va = a.company.toLowerCase(); vb = b.company.toLowerCase(); }
    else if (sortState.key === 'role') { va = a.role.toLowerCase(); vb = b.role.toLowerCase(); }
    else { va = a.date; vb = b.date; }
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return a.id.localeCompare(b.id);
  });
}

function hasActiveFilters() {
  return Boolean(filters.text || filters.stage || filters.outcome);
}

// ===== meta + badges =====
function renderMeta() {
  const offers = store.records.filter((r) => store.currentStage(r)?.stageId === OFFER && !r.outcome).length;
  const rejected = store.records.filter((r) => r.outcome?.type === 'rejected').length;
  const withdrawn = store.records.filter((r) => r.outcome?.type === 'withdrawn').length;
  const active = store.records.length - rejected - withdrawn - offers;
  document.getElementById('metaRow').innerHTML =
    'Total <b>' + store.records.length + '</b> applications · In progress <b>' + active + '</b> · Offers <b>' +
    offers + '</b> · Rejected <b>' + rejected + '</b> · Withdrawn <b>' + withdrawn + '</b>';
}

// Imported outcome.type is untrusted (L012): emit only the two whitelisted outcome classes, never the raw value.
function outcomeTagClass(type) {
  return type === 'rejected' ? 'rejected' : 'withdrawn';
}

function outcomeBadge(r) {
  if (r.outcome) {
    const cls = r.outcome.type === 'rejected' ? 'b-rejected' : 'b-withdrawn';
    const label = r.outcome.type === 'rejected' ? 'Rejected' : 'Withdrawn';
    return '<span class="badge ' + cls + '">' + label + '</span>';
  }
  const cur = store.currentStage(r);
  if (cur && cur.stageId === OFFER) return '<span class="badge b-offer">Offer received</span>';
  return '<span class="badge b-progress">In progress</span>';
}

// ===== table render =====
function renderHistory() {
  renderMeta();
  renderStageFilterOptions();
  document.getElementById('clearFiltersBtn').hidden = !hasActiveFilters();
  renderSortHeaders();

  const tbody = document.getElementById('historyTbody');
  if (!store.records.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty"><h2 class="serif">No applications yet</h2><p>Click “＋ Add record” to log your first application.</p></div></td></tr>';
    applyFocusPlan();
    return;
  }
  const rows = visibleRecords();
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty"><h2 class="serif">No records match your filters</h2><p>Adjust or clear the filters above to see more applications.</p></div></td></tr>';
    applyFocusPlan();
    return;
  }
  tbody.innerHTML = rows.map((r) => {
    const cur = store.currentStage(r);
    const isOpen = openIds.has(r.id);
    const detailId = 'detail-' + esc(r.id);
    // Imported data is untrusted (L012): only http(s) URLs become anchors; anything else renders as text.
    const safeLink = /^https?:\/\/.+/i.test(r.link || '');
    const linkCell = safeLink
      ? '<a href="' + esc(r.link) + '" target="_blank" rel="noopener noreferrer">Open posting ↗</a>'
      : (r.link ? '<span class="cell-empty">' + esc(r.link) + '</span>' : '<span class="cell-empty">—</span>');
    const row = '<tr class="record' + (isOpen ? ' open' : '') + '" data-id="' + esc(r.id) + '">' +
      '<td class="cell-date">' + esc(r.date) + '</td>' +
      '<td><button type="button" class="row-toggle" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + detailId + '"><span class="chevron" aria-hidden="true">▶</span>' + esc(r.company) + '</button></td>' +
      '<td>' + esc(r.role) + '</td>' +
      '<td><span class="badge b-stage">' + esc(cur ? store.stageName(cur.stageId) : '—') + '</span></td>' +
      '<td>' + outcomeBadge(r) + '</td>' +
      '<td class="cell-link">' + linkCell + '</td>' +
      '<td><div class="actions">' +
        '<button type="button" class="icon-btn" data-action="edit" data-id="' + esc(r.id) + '">Edit</button>' +
        '<button type="button" class="icon-btn del" data-action="delete" data-id="' + esc(r.id) + '">Delete</button>' +
      '</div></td></tr>';
    const detail = isOpen ? '<tr class="detail" id="' + detailId + '"><td colspan="7"><div class="detail-inner">' +
      '<div class="detail-block timeline"><h3>Stage timeline</h3>' + renderTimeline(r) + '</div>' +
      '<div class="detail-block"><h3>Job description</h3><div class="jd-text">' +
        (r.jd ? esc(r.jd) : '<em class="cell-empty">No JD saved.</em>') + '</div></div>' +
      '<div class="detail-block"><h3>Remark <span class="save-state" id="save-' + esc(r.id) + '"></span></h3>' +
        '<textarea class="remark" data-action="remark" data-id="' + esc(r.id) + '">' + esc(r.remark || '') + '</textarea></div>' +
      '</div></td></tr>' : '';
    return row + detail;
  }).join('');
  if (!document.getElementById('recordBackdrop').classList.contains('open')) applyFocusPlan();
}

function renderStageFilterOptions() {
  const sel = document.getElementById('histStageFilter');
  const current = sel.value;
  sel.innerHTML = '<option value="">All stages</option>' +
    store.stages.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join('');
  if ([...sel.options].some((o) => o.value === current)) sel.value = current;
  filters.stage = sel.value;
}

function renderSortHeaders() {
  document.querySelectorAll('.sort-btn').forEach((btn) => {
    const active = btn.dataset.sort === sortState.key;
    const mark = btn.querySelector('.sort-mark');
    if (!active) { btn.setAttribute('aria-sort', 'none'); mark.textContent = ''; }
    else {
      btn.setAttribute('aria-sort', sortState.dir === 'asc' ? 'ascending' : 'descending');
      mark.textContent = sortState.dir === 'asc' ? '▲' : '▼';
    }
  });
}

// ===== timeline inside an expanded row =====
function renderTimeline(r) {
  const used = new Set(r.stageHistory.map((e) => e.stageId));
  const available = store.stages.filter((s) => !used.has(s.id));
  const items = r.stageHistory.map((e, i) => {
    const isLast = i === r.stageHistory.length - 1;
    const locked = i === 0 || (r.outcome && r.outcome.fromStageId === e.stageId);
    return '<li class="tl-item"><span class="tl-date">' + esc(e.date) + '</span><div>' +
      '<div class="tl-name">' + esc(store.stageName(e.stageId)) +
      (isLast ? ' <span class="badge b-progress" style="margin-left:6px">current</span>' : '') + '</div>' +
      (e.note ? '<div class="tl-note">' + esc(e.note) + '</div>' : '') +
      (r.outcome && r.outcome.fromStageId === e.stageId
        ? '<div style="margin-top:6px"><span class="outcome-tag ' + outcomeTagClass(r.outcome.type) + '">' + esc(r.outcome.type) + ' · ' + esc(r.outcome.date) + '</span></div>'
        : '') + '</div>' +
      '<button type="button" class="icon-btn del" data-action="remove-event" data-rid="' + esc(r.id) + '" data-eid="' + esc(e.id) + '" ' +
        (locked ? 'disabled title="Cannot remove the first event or the stage carrying the outcome"' : '') + '>Remove</button></li>';
  }).join('');
  const stageOptions = available.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join('');
  // Offer without an outcome is terminal too: no Add/Create stage controls, only the "Offer stage reached" hint.
  const offerTerminal = !r.outcome && store.currentStage(r)?.stageId === OFFER;
  if (r.outcome || offerTerminal) return '<ul class="tl-list">' + items + '</ul><div class="tl-add">' + outcomeControls(r) + '</div>';
  const addBlock = available.length ?
    '<div class="tl-add"><select id="sel-' + esc(r.id) + '" aria-label="Add stage"><option value="">Select stage…</option>' + stageOptions + '</select>' +
    '<input type="date" id="ev-date-' + esc(r.id) + '" value="' + todayLocal() + '" aria-label="Stage date">' +
    '<button type="button" class="btn small forest" data-action="add-event" data-id="' + esc(r.id) + '">Add stage</button>' +
    '<button type="button" class="btn small" data-action="toggle-new-stage" data-id="' + esc(r.id) + '">＋ New stage</button>' +
    '<div class="new-stage-row" id="newStageRow-' + esc(r.id) + '"><input type="text" id="newStageName-' + esc(r.id) + '" maxlength="50" placeholder="Name the new stage">' +
    '<button type="button" class="btn small primary" data-action="create-stage" data-id="' + esc(r.id) + '">Create &amp; log</button></div>' +
    outcomeControls(r) + '</div>' :
    '<div class="tl-add">' + outcomeControls(r) + '</div>';
  return '<ul class="tl-list">' + items + '</ul>' + addBlock;
}

function outcomeControls(r) {
  if (r.outcome) {
    return '<div class="outcome-row"><span class="outcome-tag ' + outcomeTagClass(r.outcome.type) + '">' + esc(r.outcome.type) +
      ' at ' + esc(store.stageName(r.outcome.fromStageId)) + ' · ' + esc(r.outcome.date) + '</span>' +
      '<button type="button" class="btn small" data-action="clear-outcome" data-id="' + esc(r.id) + '">Clear outcome</button></div>';
  }
  const cur = store.currentStage(r);
  if (cur && cur.stageId === OFFER) {
    return '<div class="outcome-row"><span class="stage-hint" style="margin:0">Offer stage reached — no further outcome needed.</span></div>';
  }
  return '<div class="outcome-row"><span class="stage-hint" style="margin:0">Close the application:</span>' +
    '<input type="date" id="out-date-' + esc(r.id) + '" value="' + todayLocal() + '" aria-label="Outcome date">' +
    '<button type="button" class="btn small" data-action="mark" data-type="rejected" data-id="' + esc(r.id) + '">Mark rejected</button>' +
    '<button type="button" class="btn small" data-action="mark" data-type="withdrawn" data-id="' + esc(r.id) + '">Mark withdrawn</button></div>';
}

// ===== focus restoration after re-render =====
function applyFocusPlan() {
  if (!focusPlan) return false;
  const plan = focusPlan;
  focusPlan = null;
  let target = null;
  const tbody = document.getElementById('historyTbody');
  if (plan.control === 'toggle') target = tbody.querySelector('tr.record[data-id="' + CSS.escape(plan.id) + '"] .row-toggle');
  else if (plan.control === 'edit') target = tbody.querySelector('button[data-action="edit"][data-id="' + CSS.escape(plan.id) + '"]');
  else if (plan.control === 'delete') {
    const rows = tbody.querySelectorAll('tr.record');
    const planned = rows[plan.index];
    if (planned) target = planned.querySelector('button[data-action="edit"]');
    if (!target && rows[0]) target = rows[0].querySelector('button[data-action="edit"]');
  }
  if (target && typeof target.focus === 'function') { target.focus(); return true; }
  document.getElementById('addBtn').focus();
  return true;
}

// ===== record mutations =====
function addEvent(id) {
  const rec = store.records.find((r) => r.id === id);
  if (!rec) return;
  // L011 guard: Offer is terminal — appending stages would corrupt Offer counts and the Sankey.
  if (store.currentStage(rec)?.stageId === OFFER) { showAlert('Offer stage reached — no further stages can be added.'); return; }
  const sel = document.getElementById('sel-' + id);
  const dateEl = document.getElementById('ev-date-' + id);
  if (!sel.value) { showInlineError(sel, 'Pick a stage first.'); return; }
  if (!dateEl.value) { showInlineError(dateEl, 'Pick a date.'); return; }
  rec.stageHistory.push(ev(sel.value, dateEl.value));
  if (!store.saveRecords()) { rec.stageHistory.pop(); return; }
  focusPlan = { id, control: 'toggle' };
  openIds.add(id);
  renderHistory();
}

function createStageAndLog(id) {
  const rec = store.records.find((r) => r.id === id);
  if (!rec) return;
  // L011 guard: Offer is terminal — appending stages would corrupt Offer counts and the Sankey.
  if (store.currentStage(rec)?.stageId === OFFER) { showAlert('Offer stage reached — no further stages can be added.'); return; }
  const nameEl = document.getElementById('newStageName-' + id);
  const dateEl = document.getElementById('ev-date-' + id);
  const name = nameEl.value.trim();
  if (!name) { showInlineError(nameEl, 'Name the stage.'); return; }
  if (store.stages.some((s) => s.name.toLowerCase() === name.toLowerCase())) { showInlineError(nameEl, 'That stage already exists.'); return; }
  const newStage = { id: uid('s'), name };
  const insertAt = Math.max(0, store.stages.findIndex((s) => s.id === OFFER)); // keep Offer last
  store.stages.splice(insertAt, 0, newStage);
  if (!store.saveStages()) { store.stages = store.stages.filter((s) => s.id !== newStage.id); return; }
  rec.stageHistory.push(ev(newStage.id, dateEl.value || todayLocal()));
  if (!store.saveRecords()) {
    rec.stageHistory.pop();
    store.stages = store.stages.filter((s) => s.id !== newStage.id);
    store.saveStages();
    return;
  }
  focusPlan = { id, control: 'toggle' };
  openIds.add(id);
  renderHistory();
}

function markOutcome(id, type) {
  const rec = store.records.find((r) => r.id === id);
  if (!rec) return;
  const cur = store.currentStage(rec);
  if (!cur) return;
  const dateEl = document.getElementById('out-date-' + id);
  rec.outcome = { type, fromStageId: cur.stageId, date: dateEl ? dateEl.value : todayLocal(), note: '' };
  if (!store.saveRecords()) { rec.outcome = null; return; }
  focusPlan = { id, control: 'toggle' };
  renderHistory();
}

function clearOutcome(id) {
  const rec = store.records.find((r) => r.id === id);
  if (!rec || !rec.outcome) return;
  const backup = rec.outcome;
  rec.outcome = null;
  if (!store.saveRecords()) { rec.outcome = backup; return; }
  renderHistory();
}

function removeEvent(rid, eid) {
  const rec = store.records.find((r) => r.id === rid);
  if (!rec) return;
  const idx = rec.stageHistory.findIndex((e) => e.id === eid);
  if (idx <= 0) return;
  const backup = rec.stageHistory[idx];
  rec.stageHistory.splice(idx, 1);
  if (!store.saveRecords()) { rec.stageHistory.splice(idx, 0, backup); return; }
  renderHistory();
}

function deleteRecord(id) {
  const rec = store.records.find((r) => r.id === id);
  if (!rec) return;
  if (!window.confirm('Delete the ' + rec.role + ' application at ' + rec.company + '? This cannot be undone.')) return;
  const idx = store.records.findIndex((r) => r.id === id);
  focusPlan = { control: 'delete', index: idx };
  store.records = store.records.filter((r) => r.id !== id);
  openIds.delete(id);
  store.saveRecords();
  renderHistory();
}

// ===== modals =====
let editingId = null;
function openRecordModal(id) {
  const backdrop = document.getElementById('recordBackdrop');
  const form = document.getElementById('recordForm');
  const error = document.getElementById('recordError');
  const f = {
    date: document.getElementById('f-date'), company: document.getElementById('f-company'),
    role: document.getElementById('f-role'), link: document.getElementById('f-link'), jd: document.getElementById('f-jd'),
  };
  lastFocus = document.activeElement;
  editingId = id || null;
  error.classList.remove('show');
  form.reset();
  if (id) {
    const r = store.records.find((x) => x.id === id);
    if (!r) return;
    document.getElementById('recordModalTitle').textContent = 'Edit record';
    f.date.value = r.date; f.company.value = r.company; f.role.value = r.role; f.link.value = r.link || ''; f.jd.value = r.jd || '';
  } else {
    document.getElementById('recordModalTitle').textContent = 'Add record';
    f.date.value = todayLocal();
  }
  backdrop.classList.add('open');
  f.company.focus();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  if (id === 'recordBackdrop') editingId = null;
  if (lastFocus && lastFocus.isConnected) { lastFocus.focus(); return; }
  if (id === 'recordBackdrop') {
    if (!applyFocusPlan()) document.getElementById('addBtn').focus();
  } else {
    document.getElementById('manageStagesBtn').focus();
  }
}

// ===== stage library manager =====
function renderStageManager() {
  const used = usedStageIds();
  document.getElementById('stageList').innerHTML = store.stages.map((s, i) =>
    '<div class="stage-row"><input type="text" value="' + esc(s.name) + '" data-stage-id="' + esc(s.id) + '" aria-label="Stage name">' +
    '<button type="button" class="icon-btn" data-move="up" data-id="' + esc(s.id) + '" ' + (i === 0 ? 'disabled' : '') + '>Up</button>' +
    '<button type="button" class="icon-btn" data-move="down" data-id="' + esc(s.id) + '" ' + (i === store.stages.length - 1 ? 'disabled' : '') + '>Down</button>' +
    '<button type="button" class="icon-btn del" data-del="' + esc(s.id) + '" ' +
      ((used.has(s.id) || SYSTEM_STAGE_IDS.includes(s.id))
        ? 'disabled title="' + (used.has(s.id) ? 'Used by one or more applications' : 'Applied and Offer are system stages and cannot be deleted') + '"'
        : '') + '>Delete</button></div>'
  ).join('');
}

// ===== one-time binding =====
function initHistory() {
  const tbody = document.getElementById('historyTbody');

  document.getElementById('addBtn').addEventListener('click', () => openRecordModal(null));
  document.getElementById('manageStagesBtn').addEventListener('click', () => {
    lastFocus = document.activeElement;
    renderStageManager();
    document.getElementById('stageBackdrop').classList.add('open');
    document.querySelector('#stageBackdrop input, #stageBackdrop button:not([disabled])')?.focus();
  });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
  // Backdrop clicks intentionally do not close the dialog: an outside misclick must not
  // discard form input. Close via the ✕ button, Cancel/Done, or Escape.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const open = document.querySelector('.modal-backdrop.open');
    if (!open) return;
    if (e.key === 'Escape') { closeModal(open.id); return; }
    const focusables = open.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]:not([disabled])');
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // Filters and sorting.
  document.getElementById('histSearch').addEventListener('input', (e) => { filters.text = e.target.value; renderHistory(); });
  document.getElementById('histStageFilter').addEventListener('change', (e) => { filters.stage = e.target.value; renderHistory(); });
  document.getElementById('histOutcomeFilter').addEventListener('change', (e) => { filters.outcome = e.target.value; renderHistory(); });
  document.getElementById('clearFiltersBtn').addEventListener('click', () => {
    filters.text = ''; filters.stage = ''; filters.outcome = '';
    document.getElementById('histSearch').value = '';
    document.getElementById('histStageFilter').value = '';
    document.getElementById('histOutcomeFilter').value = '';
    renderHistory();
  });
  document.querySelectorAll('.sort-btn').forEach((btn) => btn.addEventListener('click', () => {
    const key = btn.dataset.sort;
    if (sortState.key === key) sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
    else {
      sortState.key = key;
      sortState.dir = key === 'date' ? 'desc' : 'asc';
    }
    renderHistory();
  }));

  // Table-level event delegation (rows, timeline actions, remark autosave).
  tbody.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (btn) {
      e.stopPropagation();
      const a = btn.dataset.action;
      const id = btn.dataset.id;
      if (a === 'edit') openRecordModal(id);
      else if (a === 'delete') deleteRecord(id);
      else if (a === 'add-event') addEvent(id);
      else if (a === 'toggle-new-stage') document.getElementById('newStageRow-' + id).classList.toggle('open');
      else if (a === 'create-stage') createStageAndLog(id);
      else if (a === 'mark') markOutcome(id, btn.dataset.type);
      else if (a === 'clear-outcome') clearOutcome(id);
      else if (a === 'remove-event') removeEvent(btn.dataset.rid, btn.dataset.eid);
      return;
    }
    if (e.target.closest('a')) return;
    const row = e.target.closest('tr.record');
    if (row) {
      focusPlan = { id: row.dataset.id, control: 'toggle' };
      if (openIds.has(row.dataset.id)) openIds.delete(row.dataset.id);
      else openIds.add(row.dataset.id);
      renderHistory();
    }
  });
  tbody.addEventListener('input', (e) => {
    const ta = e.target.closest('textarea.remark');
    if (!ta) return;
    const rec = store.records.find((r) => r.id === ta.dataset.id);
    if (!rec) return;
    rec.remark = ta.value;
    const ok = store.saveRecords();
    const state = document.getElementById('save-' + rec.id);
    if (!state) return;
    if (!ok) { clearTimeout(state._t); state.textContent = 'Not saved'; return; }
    state.textContent = 'Saving…';
    clearTimeout(state._t);
    state._t = setTimeout(() => { state.textContent = 'Saved'; }, 400);
  });

  // Record add/edit form.
  document.getElementById('recordForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const error = document.getElementById('recordError');
    const data = {
      date: document.getElementById('f-date').value,
      company: document.getElementById('f-company').value.trim(),
      role: document.getElementById('f-role').value.trim(),
      link: document.getElementById('f-link').value.trim(),
      jd: document.getElementById('f-jd').value.trim(),
    };
    if (!data.date || !data.company || !data.role) {
      error.textContent = 'Date, company and role are required.';
      error.classList.add('show');
      return;
    }
    if (data.link && !/^https?:\/\/.+/i.test(data.link)) {
      error.textContent = 'Link must start with http:// or https://.';
      error.classList.add('show');
      return;
    }
    error.classList.remove('show');
    let newId = null;
    if (editingId) {
      const rec = store.records.find((x) => x.id === editingId);
      if (rec) {
        const dateChanged = data.date !== rec.date;
        // The Applied date must stay on or before every later stage event and the outcome date.
        if (dateChanged) {
          const laterDates = rec.stageHistory.slice(1).map((x) => x.date);
          if (rec.outcome?.date) laterDates.push(rec.outcome.date);
          let nextDate = '';
          laterDates.forEach((d) => { if (!nextDate || d < nextDate) nextDate = d; });
          if (nextDate && data.date > nextDate) {
            error.textContent = 'Application date cannot be later than the next stage on ' + nextDate + '.';
            error.classList.add('show');
            return;
          }
        }
        Object.assign(rec, data);
        // Keep the Applied (first) event date in sync so the timeline and Summary use the edited date.
        if (dateChanged && rec.stageHistory[0]) rec.stageHistory[0].date = data.date;
      }
      focusPlan = { id: editingId, control: 'edit' };
    } else {
      newId = uid('r');
      store.records.unshift({ id: newId, ...data, remark: '', stageHistory: [ev(APPLIED, data.date)], outcome: null });
      focusPlan = { id: newId, control: 'edit' };
      openIds.add(newId);
    }
    if (!store.saveRecords()) {
      error.textContent = 'Could not save: browser storage is unavailable or full. Keep this dialog open and copy your content elsewhere.';
      error.classList.add('show');
      if (!editingId) {
        store.records = store.records.filter((r) => r.id !== newId);
        openIds.delete(newId);
        focusPlan = null;
      }
      return;
    }
    clearAlert();
    renderHistory();
    closeModal('recordBackdrop');
  });

  // Stage manager: reorder, rename, delete, create.
  const stageBackdrop = document.getElementById('stageBackdrop');
  stageBackdrop.addEventListener('click', (e) => {
    const moveBtn = e.target.closest('button[data-move]');
    const delBtn = e.target.closest('button[data-del]');
    if (moveBtn) {
      const i = store.stages.findIndex((s) => s.id === moveBtn.dataset.id);
      const j = moveBtn.dataset.move === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= store.stages.length) return;
      const copy = store.stages.slice();
      [copy[i], copy[j]] = [copy[j], copy[i]];
      store.stages = copy;
      if (!store.saveStages()) return;
      renderStageManager();
      renderHistory();
    } else if (delBtn) {
      if (SYSTEM_STAGE_IDS.includes(delBtn.dataset.del)) return;
      if (usedStageIds().has(delBtn.dataset.del)) return;
      store.stages = store.stages.filter((s) => s.id !== delBtn.dataset.del);
      if (!store.saveStages()) return;
      renderStageManager();
      renderHistory();
    }
  });
  stageBackdrop.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-stage-id]');
    if (!input) return;
    const name = input.value.trim();
    if (!name) { input.value = store.stageName(input.dataset.stageId); return; }
    const target = store.stages.find((s) => s.id === input.dataset.stageId);
    if (!target) return;
    const old = target.name;
    target.name = name;
    if (!store.saveStages()) { target.name = old; return; }
    renderHistory();
  });
  document.getElementById('addStageBtn').addEventListener('click', () => {
    const el = document.getElementById('newStageName');
    const name = el.value.trim();
    if (!name) { el.focus(); return; }
    if (store.stages.some((s) => s.name.toLowerCase() === name.toLowerCase())) { showAlert('That stage already exists.'); el.focus(); return; }
    const newStage = { id: uid('s'), name };
    const insertAt = Math.max(0, store.stages.findIndex((s) => s.id === OFFER));
    store.stages.splice(insertAt, 0, newStage);
    if (!store.saveStages()) { store.stages = store.stages.filter((s) => s.id !== newStage.id); return; }
    el.value = '';
    renderStageManager();
    renderHistory();
  });
}

export { initHistory, renderHistory, visibleRecords };
