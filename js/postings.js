// postings.js — New Job Postings tab.
// Two data planes: collected postings (read-only, fetched from data/postings.json,
// later written by the Mon/Fri GitHub Actions collector) and local records in
// localStorage. Local records carry an explicit kind:
//   - kind='manual': user-created full postings (the user's own data, removed only
//     via an explicit Delete);
//   - kind='overlay': triage overlays for collected rows, holding only the matching
//     identity (dedupeKey/canonicalUrl) plus status and notes.
// The view merges both planes by canonical URL and a normalized company|title|city
// key, collapsing duplicates into one card with a stable rowId.
import { esc } from './storage.js';

const POSTINGS_KEY = 'job-hunter:postings:demo:v1';
const HANDOFF_KEY = 'job-hunter:resume-handoff:demo:v1';
const DATA_URL = 'data/postings.json';
const STATUSES = ['new', 'reviewing', 'archived'];
const STATUS_LABEL = { new: 'New', reviewing: 'Reviewing', archived: 'Archived' };

const uid = () => 'p-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4);
const nowIso = () => new Date().toISOString();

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

// Lazy compatibility for records written before the kind field existed: a legacy
// record with source='manual' is a manual entry, anything else is an overlay.
function recordKind(record) {
  if (record && (record.kind === 'manual' || record.kind === 'overlay')) return record.kind;
  return record && record.source === 'manual' ? 'manual' : 'overlay';
}
function matchesIdentity(record, cUrl, cKey) {
  const rUrl = record.canonicalUrl || canonicalUrl(record.url);
  const rKey = record.dedupeKey;
  return Boolean((cUrl && rUrl && rUrl === cUrl) || (cKey && rKey && rKey === cKey));
}

// ===== disk-backed persistence (never hold a stale whole-table snapshot) =====
function readDiskState() {
  let raw = null;
  try {
    raw = localStorage.getItem(POSTINGS_KEY);
  } catch {
    raw = null;
  }
  let rows = [];
  if (raw != null) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) rows = parsed;
    } catch {
      rows = [];
    }
  }
  return { raw, rows };
}

const initialState = readDiskState();
// Raw on-disk string last known to this tab; every write re-reads the disk first so
// another tab's save can never be overwritten by a stale in-memory array.
let lastKnownRaw = initialState.raw;
let local = initialState.rows;

// One-time compatibility migration for data written before manual entries became the
// sole owner of status/notes on a merged card: each manual sharing an identity with an
// overlay absorbs the overlay's status by STATUSES precedence — the overlay status is
// adopted only when its new → reviewing → archived ordinal is higher than the manual
// record's effective status (a missing manual status counts as 'new'), so an archived
// overlay folded into a reviewing manual entry stays archived instead of being lost
// when the overlay is removed — and its notes (only when the manual notes are empty).
// The folded overlay is then removed. Runs once at startup, writes back only when
// something changed, and on a failed write keeps the normalized array in memory
// instead of blocking the tab.
function normalizeManualOverlays() {
  const { rows } = readDiskState();
  const mergedById = new Map();
  rows.forEach((r) => {
    if (!r || recordKind(r) !== 'manual') return;
    const url = r.canonicalUrl || canonicalUrl(r.url);
    const key = r.dedupeKey || dedupeKey(r.company, r.title, r.location);
    const overlay = rows.find((o) => recordKind(o) === 'overlay' && matchesIdentity(o, url, key));
    if (!overlay) return;
    const merged = { ...r, kind: 'manual' };
    // Status precedence follows the STATUSES order: the overlay status is adopted
    // only when its ordinal is higher than the manual record's effective status
    // (a missing manual status counts as 'new'). An archived overlay folded into a
    // reviewing manual entry therefore stays archived, while an already-archived
    // manual record is never downgraded and equal/lower overlay statuses are ignored.
    const manualOrdinal = STATUSES.indexOf(merged.status || 'new');
    const overlayOrdinal = STATUSES.indexOf(overlay.status);
    if (overlayOrdinal > manualOrdinal) {
      merged.status = overlay.status;
    }
    if (!merged.notes && overlay.notes) merged.notes = overlay.notes;
    mergedById.set(r.id, merged);
  });
  if (!mergedById.size) return;
  const next = rows.filter((r) => {
    if (!r || recordKind(r) !== 'overlay') return true;
    const folded = [...mergedById.values()].some((m) =>
      matchesIdentity(r, m.canonicalUrl || canonicalUrl(m.url),
        m.dedupeKey || dedupeKey(m.company, m.title, m.location)));
    return !folded;
  }).map((r) => (r && mergedById.get(r.id)) || r);
  local = next;
  try {
    const serialized = JSON.stringify(next);
    localStorage.setItem(POSTINGS_KEY, serialized);
    lastKnownRaw = serialized;
  } catch {
    // The normalized in-memory state stays usable; startup must not block.
  }
}
normalizeManualOverlays();

// Apply one single-record change on top of the freshest disk array. A failed write
// (e.g. quota) returns false and leaves both memory and the snapshot untouched.
function commitChange(apply) {
  const { rows } = readDiskState();
  const next = apply(rows);
  let serialized;
  try {
    serialized = JSON.stringify(next);
    localStorage.setItem(POSTINGS_KEY, serialized);
  } catch {
    return false;
  }
  local = next;
  lastKnownRaw = serialized;
  return true;
}
function upsertRecord(record) {
  return commitChange((rows) => {
    const idx = rows.findIndex((r) => r && r.id === record.id);
    if (idx >= 0) rows[idx] = record;
    else rows.push(record);
    return rows;
  });
}
function removeRecord(id) {
  return commitChange((rows) => rows.filter((r) => !r || r.id !== id));
}
// Reset touches overlay records only; manual records are structurally preserved.
function removeOverlaysMatching(key, url) {
  return commitChange((rows) => rows.filter((r) =>
    recordKind(r) !== 'overlay' || !matchesIdentity(r, url, key)));
}
// Upsert a manual record and drop every same-identity overlay in one write, so the
// manual entry's status/notes ownership never leaves a half-applied overlay behind.
function commitManualWithCleanup(record, url, key) {
  return commitChange((rows) => {
    const next = [];
    rows.forEach((r) => {
      if (!r) {
        next.push(r);
        return;
      }
      if (r.id === record.id) return;
      if (recordKind(r) === 'overlay' && matchesIdentity(r, url, key)) return;
      next.push(r);
    });
    next.push(record);
    return next;
  });
}

let collected = [];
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
function collectedIdentity(c) {
  return {
    key: c.dedupe_key || dedupeKey(c.company, c.title, c.location?.city),
    url: canonicalUrl(c.url),
  };
}

// Collected rows from multiple sources describing the same posting collapse into
// one group, matched by dedupe key or canonical URL.
function groupCollected() {
  const groups = [];
  collected.forEach((c) => {
    const id = collectedIdentity(c);
    const group = groups.find((g) =>
      (id.key && g.key === id.key) || (id.url && g.url && g.url === id.url));
    if (group) {
      group.items.push(c);
      if (id.url && !group.url) group.url = id.url;
      if (id.key && !group.key) group.key = id.key;
    } else {
      groups.push({ key: id.key, url: id.url, items: [c] });
    }
  });
  return groups;
}

function manualScore(m) {
  return ['title', 'company', 'url', 'location', 'postedAt', 'notes', 'jd'].filter((k) => m[k]).length;
}

// Merge duplicate manual entries (same canonical URL or dedupe key): keep the most
// complete record, breaking ties by the newest updatedAt, and join distinct notes.
function mergeManualGroup(records) {
  const sorted = [...records].sort((a, b) => {
    const diff = manualScore(b) - manualScore(a);
    if (diff !== 0) return diff;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
  const survivor = { ...sorted[0], kind: 'manual' };
  const notes = [];
  records.forEach((m) => {
    const note = (m.notes || '').trim();
    if (note && !notes.includes(note)) notes.push(note);
  });
  if (notes.length > 1) survivor.notes = notes.join(' · ');
  return survivor;
}
function mergeManuals(manuals) {
  const groups = [];
  manuals.forEach((m) => {
    const url = m.canonicalUrl || canonicalUrl(m.url);
    const key = m.dedupeKey || dedupeKey(m.company, m.title, m.location);
    const group = groups.find((g) =>
      (url && g.url && g.url === url) || (key && g.key && g.key === key));
    if (group) {
      group.records.push(m);
      if (url) group.url = url;
      if (key) group.key = key;
    } else {
      groups.push({ url, key, records: [m] });
    }
  });
  return groups.map((g) => ({ url: g.url, key: g.key, record: mergeManualGroup(g.records) }));
}

// On a merged card the manual record is the sole owner of status/notes; an overlay
// never overrides what is shown or filtered. Field resolution lives in named pure
// helpers so buildManualCard itself stays a flat object assembly (low complexity).
function resolveManualStatus(m) {
  return m.status || 'new';
}
function resolveManualNotes(m) {
  return m.notes || '';
}
function resolveManualJd(m, collectedExcerpt) {
  return m.jd || collectedExcerpt || '';
}

function buildManualCard(m, overlay, collectedExcerpt) {
  return {
    rowKind: 'manual',
    rowId: 'manual:' + m.id,
    localId: m.id,
    manualId: m.id,
    overlayId: overlay?.id || null,
    hasOverlay: Boolean(overlay),
    source: 'manual',
    title: m.title || '(untitled)',
    company: m.company || '',
    url: m.url || '',
    location: m.location || '',
    postedAt: m.postedAt || '',
    notes: resolveManualNotes(m),
    status: resolveManualStatus(m),
    jd: resolveManualJd(m, collectedExcerpt),
    dedupeKey: m.dedupeKey || dedupeKey(m.company, m.title, m.location),
    canonicalUrl: m.canonicalUrl || canonicalUrl(m.url),
  };
}
function buildCollectedCard(c, group, overlay) {
  return {
    rowKind: 'collected',
    rowId: 'collected:' + group.key,
    localId: overlay?.id || null,
    manualId: null,
    overlayId: overlay?.id || null,
    hasOverlay: Boolean(overlay),
    source: c.source || 'unknown',
    title: c.title || '(untitled)',
    company: c.company || '',
    url: c.url || '',
    location: c.location?.city || '',
    postedAt: c.posted_at || '',
    notes: overlay?.notes || '',
    status: overlay?.status || 'new',
    jd: c.description_excerpt || '',
    dedupeKey: group.key,
    canonicalUrl: group.url,
  };
}

function buildRows() {
  const manuals = mergeManuals(local.filter((l) => recordKind(l) === 'manual'));
  const overlays = local.filter((l) => recordKind(l) === 'overlay');
  const usedManual = new Set();
  const rows = [];

  groupCollected().forEach((group) => {
    const c = group.items[0];
    const mi = manuals.findIndex((m, i) =>
      !usedManual.has(i) && matchesIdentity(m.record, group.url, group.key));
    const overlay = overlays.find((o) => matchesIdentity(o, group.url, group.key)) || null;
    if (mi >= 0) {
      // A matching manual entry folds into the card while keeping its manual identity.
      // The group's collected description rides along so its JD is still handoff-able.
      usedManual.add(mi);
      rows.push(buildManualCard(manuals[mi].record, overlay, c.description_excerpt));
    } else {
      rows.push(buildCollectedCard(c, group, overlay));
    }
  });

  manuals.forEach((m, i) => {
    if (usedManual.has(i)) return;
    // Match the overlay's own identity against this manual card — the previous
    // predicate ignored `o` and attached the first unrelated overlay to every card.
    const overlay = overlays.find((o) => matchesIdentity(o, m.url, m.key)) || null;
    rows.push(buildManualCard(m.record, overlay));
  });
  return rows;
}

function findRow(rowId) {
  return buildRows().find((r) => r.rowId === rowId) || null;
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

// ===== local writes =====
function saveManual(form) {
  const existing = editingId ? local.find((l) => l.id === editingId) : null;
  const formUrl = canonicalUrl(form.url);
  const formKey = dedupeKey(form.company, form.title, form.location);
  // Save-time dedupe: another manual entry with the same canonical URL or key is
  // updated in place instead of inserting a duplicate.
  const duplicate = existing ? null : local.find((l) =>
    recordKind(l) === 'manual' && matchesIdentity(l, formUrl, formKey));
  // A triage overlay on the same identity is folded into this manual entry, which is
  // the sole status/notes owner of a merged card.
  const overlay = local.find((l) =>
    recordKind(l) === 'overlay' && matchesIdentity(l, formUrl, formKey)) || null;
  const record = {
    id: existing ? editingId : (duplicate ? duplicate.id : uid()),
    kind: 'manual',
    source: 'manual',
    sourceId: null,
    title: form.title,
    company: form.company,
    url: form.url,
    location: form.location,
    postedAt: form.postedAt || nowIso().slice(0, 10),
    notes: form.notes,
    jd: form.jd || '',
    status: existing ? (existing.status || 'new') : (duplicate ? (duplicate.status || 'new') : 'new'),
    dedupeKey: formKey,
    canonicalUrl: formUrl,
    updatedAt: nowIso(),
    createdAt: existing ? (existing.createdAt || nowIso())
      : (duplicate ? (duplicate.createdAt || nowIso()) : nowIso()),
  };
  if (overlay) {
    // Same STATUSES precedence rule as the startup migration: adopt the overlay
    // status only when its new → reviewing → archived ordinal is higher than the
    // manual record's, so folding (and deleting) an archived overlay into a
    // reviewing entry can never erase the archived state.
    const manualOrdinal = STATUSES.indexOf(record.status || 'new');
    const overlayOrdinal = STATUSES.indexOf(overlay.status);
    if (overlayOrdinal > manualOrdinal) {
      record.status = overlay.status;
    }
    if (!record.notes && overlay.notes) record.notes = overlay.notes;
  }
  // Prepare and persist first: on failure editingId and the modal inputs stay intact,
  // so retrying saves the same entry instead of creating a new one. The manual upsert
  // and the matching overlay removal go out as one single storage write.
  if (!commitManualWithCleanup(record, formUrl, formKey)) {
    showAlert('Browser storage is unavailable or full — your edit is kept on screen, try saving again.');
    return false;
  }
  editingId = null;
  return true;
}

function setStatus(row, status) {
  if (!STATUSES.includes(status)) return;
  if (row.rowKind === 'manual') {
    const existing = local.find((l) => l.id === row.manualId);
    if (!existing) return;
    const record = { ...existing, kind: 'manual', status, updatedAt: nowIso() };
    if (!upsertRecord(record)) {
      showAlert('Browser storage is unavailable or full — this change is kept only for this session.');
    }
    return;
  }
  const existing = row.overlayId ? local.find((l) => l.id === row.overlayId) : null;
  const record = existing
    ? { ...existing, kind: 'overlay', status, updatedAt: nowIso() }
    : {
        id: uid(),
        kind: 'overlay',
        dedupeKey: row.dedupeKey,
        canonicalUrl: row.canonicalUrl,
        status,
        notes: row.notes || '',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
  if (!upsertRecord(record)) {
    showAlert('Browser storage is unavailable or full — this change is kept only for this session.');
  }
}

function saveNotes(row, notes) {
  if (row.rowKind === 'manual') {
    const existing = local.find((l) => l.id === row.manualId);
    if (!existing) return;
    const record = { ...existing, kind: 'manual', notes, updatedAt: nowIso() };
    if (!upsertRecord(record)) {
      showAlert('Browser storage is unavailable or full — this change is kept only for this session.');
    }
    return;
  }
  const existing = row.overlayId ? local.find((l) => l.id === row.overlayId) : null;
  const record = existing
    ? { ...existing, kind: 'overlay', notes, updatedAt: nowIso() }
    : {
        id: uid(),
        kind: 'overlay',
        dedupeKey: row.dedupeKey,
        canonicalUrl: row.canonicalUrl,
        status: row.status || 'new',
        notes,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
  if (!upsertRecord(record)) {
    showAlert('Browser storage is unavailable or full — this change is kept only for this session.');
  }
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
    const resetBtn = '<button type="button" class="btn small" data-action="reset" data-row-key="' + esc(r.rowId) + '">Reset status</button>';
    const manualBtns = '<button type="button" class="btn small" data-action="edit" data-row-key="' + esc(r.rowId) + '">Edit</button>' +
      '<button type="button" class="btn small del" data-action="delete" data-row-key="' + esc(r.rowId) + '">Delete</button>' +
      (r.hasOverlay ? resetBtn : '');
    return '<article class="hard card posting-card" data-row-id="' + esc(r.rowId) + '">' +
      '<div class="posting-head">' +
        '<div><h3 class="posting-title">' + esc(r.title) + '</h3>' +
        '<div class="posting-company">' + esc(r.company) + ' · ' + location + '</div></div>' +
        '<div class="posting-badges"><span class="badge b-progress">' + esc(r.source) + '</span>' + statusBadge(r.status) + '</div>' +
      '</div>' +
      (r.notes ? '<p class="posting-notes">' + esc(r.notes) + '</p>' : '') +
      '<div class="posting-foot">' +
        '<span class="posting-link">' + link + '</span>' +
        '<div class="posting-actions">' +
          '<label class="sr-only" style="position:absolute;left:-9999px" for="status-' + esc(r.rowId) + '">Status</label>' +
          '<select id="status-' + esc(r.rowId) + '" class="status-select" data-action="status" data-row-key="' + esc(r.rowId) + '">' + options + '</select>' +
          '<button type="button" class="btn small" data-action="tailor" data-row-key="' + esc(r.rowId) + '">Tailor resume</button>' +
          (r.rowKind === 'manual' ? manualBtns : resetBtn) +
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
  const record = local.find((l) => l.id === row.manualId);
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
  // Never stage an empty handoff: it would overwrite a JD already sitting on the
  // Resume Modification tab.
  if (!row.jd && !row.notes) {
    showAlert('This posting has no JD or notes to hand off — add notes or wait for the collector feed first.');
    return;
  }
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

// Another tab wrote the postings key. The event payload is never trusted: re-read
// the current persisted value (mirroring js/storage.js) and adopt it only when it
// differs from what this tab last knew. Unreadable values are ignored.
window.addEventListener('storage', (event) => {
  if (event.key !== POSTINGS_KEY) return;
  let raw = null;
  try {
    raw = localStorage.getItem(POSTINGS_KEY);
  } catch {
    return;
  }
  if (raw === null || raw === lastKnownRaw) return;
  let rows;
  try {
    rows = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(rows)) return;
  local = rows;
  lastKnownRaw = raw;
  if (location.hash === '#/postings') renderPostings();
});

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
    const row = findRow(sel.dataset.rowKey);
    if (row) { setStatus(row, sel.value); renderPostings(); }
  });
  mount.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const row = findRow(btn.dataset.rowKey);
    if (!row) return;
    const a = btn.dataset.action;
    if (a === 'edit') openEditModal(row);
    else if (a === 'delete') {
      if (!window.confirm('Delete the posting "' + row.title + '"? This cannot be undone.')) return;
      if (row.manualId && !removeRecord(row.manualId)) {
        showAlert('Browser storage is unavailable or full — the deletion may not persist.');
      }
      renderPostings();
    } else if (a === 'reset') {
      // Only overlay records are removed; a folded manual entry stays untouched.
      if (!removeOverlaysMatching(row.dedupeKey, row.canonicalUrl)) {
        showAlert('Browser storage is unavailable or full — the reset may not persist.');
      }
      renderPostings();
    } else if (a === 'tailor') {
      tailorHandoff(row);
    }
  });
}

export { initPostings, renderPostings, loadCollected, HANDOFF_KEY, STATUSES };
