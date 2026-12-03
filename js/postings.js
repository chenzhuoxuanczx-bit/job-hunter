// postings.js — New Job Postings tab.
// Two data planes: collected postings (read-only, fetched from data/postings.json,
// later written by the Mon/Fri GitHub Actions collector) and local overlays/entries
// in localStorage (manual adds, notes, triage status). The view merges both by
// canonical URL and a normalized company|title|city key.
import { esc } from './storage.js';

const POSTINGS_KEY = 'job-hunter:postings:demo:v1';
const HANDOFF_KEY = 'job-hunter:resume-handoff:demo:v1';
const DATA_URL = 'data/postings.json';
const STATUSES = ['new', 'reviewing', 'archived'];
const STATUS_LABEL = { new: 'New', reviewing: 'Reviewing', archived: 'Archived' };

const uid = () => 'p-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4);
const nowIso = () => new Date().toISOString();

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(POSTINGS_KEY));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
function writeLocal(rows) {
  try {
    localStorage.setItem(POSTINGS_KEY, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}
function norm(s) {
  return String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}
function dedupeKey(company, title, city = '') {
  return norm(company) + '|' + norm(title) + '|' + norm(city);
}
function canonicalUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const u = new URL(url);
    u.hash = '';
    return u.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

let collected = [];
let local = readLocal();
let fetchFailed = false;
const filters = { text: '', status: 'active', source: '' };
let editingId = null;
let lastFocus = null;

const alertEl = () => document.getElementById('globalAlert');
function showAlert(msg) {
  const el = alertEl();
  el.textContent = msg;
  el.classList.add('show');
}
function clearAlert() {
  const el = alertEl();
  el.classList.remove('show');
  el.textContent = '';
}

// ===== view model: merge collected rows with local overlays/manual entries =====
function findOverlayFor(collectedRow) {
  const cUrl = canonicalUrl(collectedRow.url);
  const cKey = collectedRow.dedupe_key || dedupeKey(collectedRow.company, collectedRow.title, collectedRow.location?.city);
  return local.find((l) =>
    (cUrl && l.url && canonicalUrl(l.url) === cUrl) ||
    (l.dedupeKey && l.dedupeKey === cKey)) || null;
}

function buildRows() {
  const collectedIds = new Set();
  const rows = collected.map((c) => {
    collectedIds.add(c.dedupe_key || dedupeKey(c.company, c.title, c.location?.city));
    const overlay = findOverlayFor(c);
    return {
      rowKind: 'collected',
      localId: overlay?.id || null,
      source: c.source || 'unknown',
      title: c.title || '(untitled)',
      company: c.company || '',
      url: c.url || '',
      location: c.location?.city || '',
      postedAt: c.posted_at || '',
      notes: overlay?.notes || '',
      status: overlay?.status || 'new',
      jd: c.description_excerpt || '',
      dedupeKey: c.dedupe_key || dedupeKey(c.company, c.title, c.location?.city),
    };
  });
  // Manual entries that do not correspond to any collected posting.
  local.forEach((l) => {
    if (l.source !== 'manual') return;
    const matched = collected.some((c) => {
      const cUrl = canonicalUrl(c.url);
      const cKey = c.dedupe_key || dedupeKey(c.company, c.title, c.location?.city);
      return (cUrl && l.url && canonicalUrl(l.url) === cUrl) || (l.dedupeKey && l.dedupeKey === cKey);
    });
    if (!matched) {
      rows.push({
        rowKind: 'manual',
        localId: l.id,
        source: 'manual',
        title: l.title,
        company: l.company,
        url: l.url || '',
        location: l.location || '',
        postedAt: l.postedAt || '',
        notes: l.notes || '',
        status: l.status || 'new',
        jd: l.jd || '',
        dedupeKey: l.dedupeKey,
      });
    }
  });
  return rows;
}

function visibleRows() {
  const q = filters.text.trim().toLowerCase();
  return buildRows().filter((r) => {
    if (filters.status === 'active' && r.status === 'archived') return false;
    if (filters.status !== 'all' && filters.status !== 'active' && r.status !== filters.status) return false;
    if (filters.source && r.source !== filters.source) return false;
    if (q && !(r.title + ' ' + r.company + ' ' + r.notes + ' ' + r.location).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => {
    const da = b.postedAt || b.localId || '';
    const db = a.postedAt || a.localId || '';
    return da < db ? -1 : da > db ? 1 : 0;
  });
}

// ===== local persistence helpers =====
function upsertLocal(record) {
  const idx = local.findIndex((l) => l.id === record.id);
  if (idx >= 0) local[idx] = record;
  else local.push(record);
  if (!writeLocal(local)) {
    showAlert('Browser storage is unavailable or full — this change is kept only for this session.');
    return false;
  }
  return true;
}
function removeLocal(id) {
  local = local.filter((l) => l.id !== id);
  if (!writeLocal(local)) {
    showAlert('Browser storage is unavailable or full — the deletion may not persist.');
    return false;
  }
  return true;
}

function saveManual(form) {
  const record = {
    id: editingId || uid(),
    source: 'manual',
    sourceId: null,
    title: form.title,
    company: form.company,
    url: form.url,
    location: form.location,
    postedAt: form.postedAt || nowIso().slice(0, 10),
    notes: form.notes,
    jd: form.jd || '',
    status: editingId ? (local.find((l) => l.id === editingId)?.status || 'new') : 'new',
    dedupeKey: dedupeKey(form.company, form.title, form.location),
    updatedAt: nowIso(),
    createdAt: editingId ? (local.find((l) => l.id === editingId)?.createdAt || nowIso()) : nowIso(),
  };
  editingId = null;
  return upsertLocal(record);
}

function setStatus(row, status) {
  if (!STATUSES.includes(status)) return;
  const existing = row.localId ? local.find((l) => l.id === row.localId) : null;
  const record = existing || {
    id: uid(),
    source: row.source === 'manual' ? 'manual' : row.source,
    sourceId: row.rowKind === 'collected' ? (row.dedupeKey) : null,
    title: row.title,
    company: row.company,
    url: row.url,
    location: row.location,
    postedAt: row.postedAt,
    jd: row.jd,
    notes: row.notes,
    dedupeKey: row.dedupeKey,
    createdAt: nowIso(),
  };
  record.status = status;
  record.updatedAt = nowIso();
  upsertLocal(record);
}

function saveNotes(row, notes) {
  const existing = row.localId ? local.find((l) => l.id === row.localId) : null;
  const record = existing || {
    id: uid(),
    source: row.source === 'manual' ? 'manual' : row.source,
    sourceId: null,
    title: row.title,
    company: row.company,
    url: row.url,
    location: row.location,
    postedAt: row.postedAt,
    jd: row.jd,
    status: 'new',
    dedupeKey: row.dedupeKey,
    createdAt: nowIso(),
  };
  record.notes = notes;
  record.updatedAt = nowIso();
  upsertLocal(record);
}

// ===== rendering =====
function statusBadge(status) {
  const cls = status === 'archived' ? 'b-withdrawn' : status === 'reviewing' ? 'b-offer' : 'b-stage';
  return '<span class="badge ' + cls + '">' + esc(STATUS_LABEL[status] || status) + '</span>';
}

function sourceOptions() {
  const names = new Set(buildRows().map((r) => r.source));
  return [...names].sort();
}

function renderSourceFilter() {
  const sel = document.getElementById('postSourceFilter');
  const current = sel.value;
  sel.innerHTML = '<option value="">All sources</option>' +
    sourceOptions().map((s) => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');
  if ([...sel.options].some((o) => o.value === current)) sel.value = current;
  filters.source = sel.value;
}

function renderMeta() {
  const all = buildRows();
  const counts = STATUSES.reduce((acc, s) => {
    acc[s] = all.filter((r) => r.status === s).length;
    return acc;
  }, {});
  document.getElementById('postingsMeta').innerHTML =
    'Total <b>' + all.length + '</b> · New <b>' + counts.new + '</b> · Reviewing <b>' + counts.reviewing +
    '</b> · Archived <b>' + counts.archived + '</b>' +
    (fetchFailed ? ' · <span style="color:var(--rejected-fg)">collected feed unavailable (local entries still shown)</span>' : '');
}

function renderPostings() {
  renderMeta();
  renderSourceFilter();
  document.getElementById('clearPostFiltersBtn').hidden =
    !(filters.text || filters.status !== 'active' || filters.source);
  const mount = document.getElementById('postingsMount');
  const rows = visibleRows();
  if (!buildRows().length) {
    mount.innerHTML = '<div class="hard card empty"><h2 class="serif">No postings yet</h2>' +
      '<p>Add one manually, or wait for the scheduled collector to populate the shared feed.</p></div>';
    return;
  }
  if (!rows.length) {
    mount.innerHTML = '<div class="hard card empty"><h2 class="serif">No postings match your filters</h2>' +
      '<p>Adjust or clear the filters above.</p></div>';
    return;
  }
  mount.innerHTML = rows.map((r) => {
    const safeUrl = /^https?:\/\/.+/i.test(r.url || '');
    const link = safeUrl
      ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">Open posting ↗</a>'
      : (r.url ? '<span class="cell-empty">' + esc(r.url) + '</span>' : '<span class="cell-empty">—</span>');
    const location = r.location ? esc(r.location) : '<span class="cell-empty">—</span>';
    const options = STATUSES.map((s) =>
      '<option value="' + s + '"' + (r.status === s ? ' selected' : '') + '>' + STATUS_LABEL[s] + '</option>').join('');
    return '<article class="hard card posting-card" data-local-id="' + esc(r.localId || '') + '">' +
      '<div class="posting-head">' +
        '<div><h3 class="posting-title">' + esc(r.title) + '</h3>' +
        '<div class="posting-company">' + esc(r.company) + ' · ' + location + '</div></div>' +
        '<div class="posting-badges"><span class="badge b-progress">' + esc(r.source) + '</span>' + statusBadge(r.status) + '</div>' +
      '</div>' +
      (r.notes ? '<p class="posting-notes">' + esc(r.notes) + '</p>' : '') +
      '<div class="posting-foot">' +
        '<span class="posting-link">' + link + '</span>' +
        '<div class="posting-actions">' +
          '<label class="sr-only" style="position:absolute;left:-9999px" for="status-' + esc(r.localId || r.dedupeKey) + '">Status</label>' +
          '<select id="status-' + esc(r.localId || r.dedupeKey) + '" class="status-select" data-action="status" data-row-key="' + esc(r.dedupeKey) + '">' + options + '</select>' +
          '<button type="button" class="btn small" data-action="tailor" data-row-key="' + esc(r.dedupeKey) + '">Tailor resume</button>' +
          (r.rowKind === 'manual'
            ? '<button type="button" class="btn small" data-action="edit" data-row-key="' + esc(r.dedupeKey) + '">Edit</button>' +
              '<button type="button" class="btn small del" data-action="delete" data-row-key="' + esc(r.dedupeKey) + '">Delete</button>'
            : '<button type="button" class="btn small" data-action="reset" data-row-key="' + esc(r.dedupeKey) + '">Reset status</button>') +
        '</div>' +
      '</div></article>';
  }).join('');
}

// ===== data fetch (collected feed) =====
async function loadCollected() {
  try {
    const resp = await fetch(DATA_URL, { cache: 'no-store' });
    if (!resp.ok) {
      fetchFailed = resp.status !== 404; // 404 before the collector first runs is expected
      collected = [];
      return;
    }
    const data = await resp.json();
    collected = Array.isArray(data.postings) ? data.postings : [];
    fetchFailed = false;
  } catch {
    fetchFailed = true;
    collected = [];
  }
}

// ===== modal =====
function openModal(id) {
  lastFocus = document.activeElement;
  document.getElementById(id).classList.add('open');
  document.querySelector('#' + id + ' input')?.focus();
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  else document.getElementById('addPostingBtn').focus();
}

function openAddModal() {
  editingId = null;
  const form = document.getElementById('postingForm');
  form.reset();
  document.getElementById('postingModalTitle').textContent = 'Add posting';
  document.getElementById('p-postedAt').value = nowIso().slice(0, 10);
  document.getElementById('postingFormError').classList.remove('show');
  openModal('postingBackdrop');
}
function openEditModal(row) {
  const record = local.find((l) => l.id === row.localId);
  if (!record) return;
  editingId = record.id;
  document.getElementById('postingModalTitle').textContent = 'Edit posting';
  document.getElementById('p-title').value = record.title;
  document.getElementById('p-company').value = record.company;
  document.getElementById('p-url').value = record.url || '';
  document.getElementById('p-location').value = record.location || '';
  document.getElementById('p-postedAt').value = record.postedAt || '';
  document.getElementById('p-notes').value = record.notes || '';
  document.getElementById('postingFormError').classList.remove('show');
  openModal('postingBackdrop');
}

// ===== handoff to Resume Modification (tab 4, built later) =====
function tailorHandoff(row) {
  const payload = {
    title: row.title,
    company: row.company,
    url: row.url,
    jd: row.jd || row.notes || '',
    createdAt: nowIso(),
  };
  try {
    localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
  } catch {
    showAlert('Could not stage the JD for Resume Modification — storage is unavailable.');
    return;
  }
  location.hash = '#/resume';
}

// ===== one-time binding =====
function initPostings() {
  const mount = document.getElementById('postingsMount');

  document.getElementById('addPostingBtn').addEventListener('click', openAddModal);
  document.querySelectorAll('#postingBackdrop [data-close]').forEach((b) =>
    b.addEventListener('click', () => closeModal('postingBackdrop')));
  // No backdrop-click dismissal, matching the History modals (D021): close via ✕, Cancel or Escape.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const open = document.querySelector('#postingBackdrop.open');
    if (!open) return;
    if (e.key === 'Escape') { closeModal('postingBackdrop'); return; }
    const focusables = open.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]');
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  document.getElementById('postingForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const error = document.getElementById('postingFormError');
    const form = {
      title: document.getElementById('p-title').value.trim(),
      company: document.getElementById('p-company').value.trim(),
      url: document.getElementById('p-url').value.trim(),
      location: document.getElementById('p-location').value.trim(),
      postedAt: document.getElementById('p-postedAt').value,
      notes: document.getElementById('p-notes').value.trim(),
      jd: '',
    };
    if (!form.title || !form.company) {
      error.textContent = 'Title and company are required.';
      error.classList.add('show');
      return;
    }
    if (form.url && !/^https?:\/\/.+/i.test(form.url)) {
      error.textContent = 'Link must start with http:// or https://.';
      error.classList.add('show');
      return;
    }
    if (!saveManual(form)) return;
    clearAlert();
    closeModal('postingBackdrop');
    renderPostings();
  });

  document.getElementById('postSearch').addEventListener('input', (e) => { filters.text = e.target.value; renderPostings(); });
  document.getElementById('postStatusFilter').addEventListener('change', (e) => { filters.status = e.target.value; renderPostings(); });
  document.getElementById('postSourceFilter').addEventListener('change', (e) => { filters.source = e.target.value; renderPostings(); });
  document.getElementById('clearPostFiltersBtn').addEventListener('click', () => {
    filters.text = ''; filters.status = 'active'; filters.source = '';
    document.getElementById('postSearch').value = '';
    document.getElementById('postStatusFilter').value = 'active';
    document.getElementById('postSourceFilter').value = '';
    renderPostings();
  });

  mount.addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-action="status"]');
    if (!sel) return;
    const row = buildRows().find((r) => r.dedupeKey === sel.dataset.rowKey);
    if (row) { setStatus(row, sel.value); renderPostings(); }
  });
  mount.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const row = buildRows().find((r) => r.dedupeKey === btn.dataset.rowKey);
    if (!row) return;
    const a = btn.dataset.action;
    if (a === 'edit') openEditModal(row);
    else if (a === 'delete') {
      if (!window.confirm('Delete the posting "' + row.title + '"? This cannot be undone.')) return;
      if (row.localId) removeLocal(row.localId);
      renderPostings();
    } else if (a === 'reset') {
      if (row.localId) removeLocal(row.localId);
      renderPostings();
    } else if (a === 'tailor') {
      tailorHandoff(row);
    }
  });
}

export { initPostings, renderPostings, loadCollected, HANDOFF_KEY, STATUSES };
