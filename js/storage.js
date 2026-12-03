// storage.js — shared localStorage module, the single source of truth (L009).
// All tabs read/write through this module; no tab keeps its own copy of the data.

const APPLIED = 's-applied';
const OFFER = 's-offer';

export const KEYS = {
  // v3: empty-start era — demo seeds are no longer written for new users.
  applications: 'job-hunter:applications:demo:v3',
  applicationsV2: 'job-hunter:applications:demo:v2',
  applicationsV1: 'job-hunter:applications:demo:v1',
  stages: 'job-hunter:stage-library:demo:v1',
};

// Dispatched on window when this tab adopts a write made by another tab (either via
// the storage event or a pre-save conflict check); main.js re-renders on it.
export const EXTERNAL_CHANGE_EVENT = 'job-hunter:external-change';

// Records synthesized by demos 05/06 carry this prefix; migration drops them so the
// real app starts empty while preserving any genuinely user-created records (D018).
const isDemoRecord = (r) => typeof r?.id === 'string' && r.id.startsWith('r-seed-');

export const SYSTEM_STAGE_IDS = [APPLIED, OFFER];

const DEFAULT_STAGES = [
  { id: 's-applied', name: 'Applied' },
  { id: 's-screening', name: 'Screening call' },
  { id: 's-assessment', name: 'Assessment' },
  { id: 's-iv1', name: '1st interview' },
  { id: 's-iv2', name: '2nd interview' },
  { id: 's-final', name: 'Final interview' },
  { id: 's-reference', name: 'Reference check' },
  { id: 's-offer', name: 'Offer' },
];

function ev(stageId, date, note = '') {
  return { id: 'e-' + Math.random().toString(36).slice(2, 9), stageId, date, note };
}

// ID repair for imported data; mirrors the uid styles used when the app creates records/events.
function genRecordId() {
  return 'r-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4);
}
function genEventId() {
  return 'e-' + Math.random().toString(36).slice(2, 9);
}

// Flips to false once a storage read is denied (e.g. storage disabled by the browser).
// The app then keeps running in memory-only mode and cross-tab sync is switched off.
let storageAvailable = true;

// Every localStorage read goes through here so a denied access can never abort module
// evaluation or escape the callers' boolean/try-catch handling.
function safeGetItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    storageAvailable = false;
    return null;
  }
}

function readKey(key) {
  try { return JSON.parse(safeGetItem(key)); } catch { return null; }
}

function writeKey(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function migrateV1(old) {
  return old.map((r) => ({
    id: r.id, date: r.date, company: r.company, role: r.role, link: r.link || '',
    jd: r.jd || '', remark: r.remark || '',
    stageHistory: [ev(APPLIED, r.date)],
    outcome: r.status === 'Rejected'
      ? { type: 'rejected', fromStageId: APPLIED, date: r.date, note: 'Migrated from v1 static status.' }
      : null,
  }));
}

function loadStages() {
  const s = readKey(KEYS.stages);
  if (Array.isArray(s) && s.length && s.every((x) => x && x.id && x.name)) return s;
  const seeded = DEFAULT_STAGES.map((x) => ({ ...x }));
  writeKey(KEYS.stages, seeded);
  return seeded;
}

function loadRecords() {
  const v3 = readKey(KEYS.applications);
  if (Array.isArray(v3)) return v3;
  // One-time upgrade from the seeded v2/v1 era: keep real records, drop demo seeds (D018).
  const v2 = readKey(KEYS.applicationsV2);
  if (Array.isArray(v2)) {
    const kept = v2.filter((r) => !isDemoRecord(r));
    writeKey(KEYS.applications, kept);
    return kept;
  }
  const v1 = readKey(KEYS.applicationsV1);
  if (Array.isArray(v1) && v1.length) {
    const migrated = migrateV1(v1).filter((r) => !isDemoRecord(r));
    writeKey(KEYS.applications, migrated);
    return migrated;
  }
  // Fresh user: the workbench starts empty — no synthesized applications.
  writeKey(KEYS.applications, []);
  return [];
}

function normalizeEvent(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) {
    throw new Error('Each stage history event must be an object');
  }
  if (typeof e.stageId !== 'string' || typeof e.date !== 'string') {
    throw new Error('Stage history event needs string stageId and date');
  }
  const event = { ...e };
  if (typeof event.id !== 'string' || !event.id) event.id = genEventId();
  return event;
}

function validateOutcome(outcome) {
  if (outcome === undefined) return null;
  if (outcome !== null && (typeof outcome !== 'object' || Array.isArray(outcome))) {
    throw new Error('Application outcome must be null or an object');
  }
  if (outcome) {
    if (outcome.type !== 'rejected' && outcome.type !== 'withdrawn') {
      throw new Error('Outcome type must be "rejected" or "withdrawn"');
    }
    if (typeof outcome.fromStageId !== 'string' || typeof outcome.date !== 'string') {
      throw new Error('Outcome needs string fromStageId and date');
    }
  }
  return outcome;
}

function normalizeRecord(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    throw new Error('Each application must be an object');
  }
  const rec = { ...r };
  if (typeof rec.id !== 'string' || !rec.id) rec.id = genRecordId();
  for (const field of ['date', 'company', 'role']) {
    if (typeof rec[field] !== 'string') throw new Error('Application ' + field + ' must be a string');
  }
  if (!Array.isArray(rec.stageHistory)) throw new Error('Application stageHistory must be an array');
  rec.stageHistory = rec.stageHistory.map(normalizeEvent);
  rec.outcome = validateOutcome(rec.outcome);
  return rec;
}

function normalizeStages(data, fallbackStages) {
  if (!Object.prototype.hasOwnProperty.call(data, 'stageLibrary')) {
    return structuredClone(fallbackStages);
  }
  if (!Array.isArray(data.stageLibrary)) throw new Error('stageLibrary must be an array');
  data.stageLibrary.forEach((s) => {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || typeof s.name !== 'string') {
      throw new Error('Each stage library entry needs string id and name');
    }
  });
  return data.stageLibrary.length
    ? data.stageLibrary.map((s) => ({ ...s }))
    : structuredClone(fallbackStages);
}

// Validate and normalize an imported backup into fresh arrays. Any structural
// problem throws before the caller writes anything, so an invalid file can never
// leave partial or corrupt data in localStorage.
function normalizeImport(data, fallbackStages) {
  if (!Array.isArray(data.applications)) throw new Error('File has no applications array');
  const nextRecords = data.applications.map(normalizeRecord);
  const nextStages = normalizeStages(data, fallbackStages);
  return { nextRecords, nextStages };
}

// ===== public store =====
export const store = {
  records: loadRecords(),
  stages: loadStages(),

  saveRecords() {
    return persistArray(KEYS.applications, 'records');
  },
  saveStages() {
    return persistArray(KEYS.stages, 'stages');
  },

  stageName(id) {
    const s = this.stages.find((x) => x.id === id);
    return s ? s.name : id;
  },
  stageOrder(id) {
    const i = this.stages.findIndex((x) => x.id === id);
    return i < 0 ? 999 : i;
  },
  currentStage(record) {
    return record.stageHistory.length ? record.stageHistory[record.stageHistory.length - 1] : null;
  },

  exportJSON() {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      applications: this.records,
      stageLibrary: this.stages,
    }, null, 2);
  },
  importJSON(text) {
    const data = JSON.parse(text);
    // Full validation/normalization runs first: a throw here happens before any
    // setItem, so a bad backup can never pollute localStorage or the live store.
    const { nextRecords, nextStages } = normalizeImport(data, this.stages);

    const oldRecordsRaw = safeGetItem(KEYS.applications);
    const oldStagesRaw = safeGetItem(KEYS.stages);
    const oldRecords = structuredClone(this.records);
    const oldStages = structuredClone(this.stages);

    try {
      localStorage.setItem(KEYS.applications, JSON.stringify(nextRecords));
      localStorage.setItem(KEYS.stages, JSON.stringify(nextStages));
    } catch {
      // A write failed (e.g. quota): restore both keys and the in-memory state, leave no partial data.
      if (oldRecordsRaw === null) localStorage.removeItem(KEYS.applications);
      else localStorage.setItem(KEYS.applications, oldRecordsRaw);
      if (oldStagesRaw === null) localStorage.removeItem(KEYS.stages);
      else localStorage.setItem(KEYS.stages, oldStagesRaw);
      this.records = oldRecords;
      this.stages = oldStages;
      knownRaw[KEYS.applications] = oldRecordsRaw;
      knownRaw[KEYS.stages] = oldStagesRaw;
      baseline[KEYS.applications] = structuredClone(oldRecords);
      baseline[KEYS.stages] = structuredClone(oldStages);
      return false;
    }

    this.records = nextRecords;
    this.stages = nextStages;
    knownRaw[KEYS.applications] = safeGetItem(KEYS.applications);
    knownRaw[KEYS.stages] = safeGetItem(KEYS.stages);
    baseline[KEYS.applications] = structuredClone(nextRecords);
    baseline[KEYS.stages] = structuredClone(nextStages);
    return true;
  },

  // Re-persist a full snapshot across both keys and adopt it in memory; used to roll
  // an import back when rendering the imported data fails after a successful write.
  replaceSnapshot(snapshot) {
    const recordsRaw = JSON.stringify(snapshot.records);
    const stagesRaw = JSON.stringify(snapshot.stages);
    try {
      localStorage.setItem(KEYS.applications, recordsRaw);
      localStorage.setItem(KEYS.stages, stagesRaw);
    } catch {
      return false;
    }
    this.records = snapshot.records;
    this.stages = snapshot.stages;
    knownRaw[KEYS.applications] = recordsRaw;
    knownRaw[KEYS.stages] = stagesRaw;
    baseline[KEYS.applications] = structuredClone(snapshot.records);
    baseline[KEYS.stages] = structuredClone(snapshot.stages);
    return true;
  },
};

// Raw on-disk strings last known to this tab, plus the parsed array snapshots they
// represent. A save diffs the local array against its baseline and applies only this
// tab's changes on top of the latest disk state, so unedited entries can never be
// written back with stale values.
const knownRaw = {
  [KEYS.applications]: safeGetItem(KEYS.applications),
  [KEYS.stages]: safeGetItem(KEYS.stages),
};
const baseline = {
  [KEYS.applications]: structuredClone(store.records),
  [KEYS.stages]: structuredClone(store.stages),
};

// Three-way merge: apply this tab's changeset (added/updated/deleted relative to its
// baseline) onto the latest disk array. Entries never edited locally keep their disk
// value verbatim. When both tabs edited the same id, the already-persisted disk
// version wins and the id is reported as a conflict for the UI to ask for a redo.
function mergeWithBaseline(base, local, disk) {
  const baseById = new Map();
  base.forEach((x) => { if (x && typeof x.id === 'string') baseById.set(x.id, x); });
  const localById = new Map();
  local.forEach((x) => { if (x && typeof x.id === 'string') localById.set(x.id, x); });

  const conflicts = [];
  const merged = [];
  disk.forEach((item) => {
    if (!item || typeof item.id !== 'string') { merged.push(item); return; }
    const id = item.id;
    const localItem = localById.get(id);
    if (!localItem) {
      // Existed in the baseline but no longer locally: a local deletion. Entries that
      // exist only on disk are foreign additions and stay untouched.
      if (baseById.has(id)) return;
      merged.push(item);
      return;
    }
    if (!baseById.has(id)) {
      // Locally added id that also exists on disk: the local addition takes it.
      merged.push(localItem);
      return;
    }
    const localChanged = JSON.stringify(localItem) !== JSON.stringify(baseById.get(id));
    const diskChanged = JSON.stringify(item) !== JSON.stringify(baseById.get(id));
    if (localChanged && diskChanged) {
      conflicts.push(id);
      merged.push(item);
      return;
    }
    merged.push(localChanged ? localItem : item);
  });

  local.forEach((item) => {
    if (!item || typeof item.id !== 'string') return;
    // Local-only ids are local additions. An id present in the baseline but missing
    // on disk was deleted externally; an unedited local copy must not resurrect it.
    const onDisk = disk.some((x) => x && x.id === item.id);
    if (!onDisk && !baseById.has(item.id)) merged.push(item);
  });

  // Order reconciliation. The pass above decides each id's content; here only the array
  // order is merged, from the id sequences of baseline / local / disk. A pure reorder
  // (e.g. stage Up/Down) changes no entry JSON, so without this the disk traversal order
  // would silently overwrite the local arrangement.
  const idListOf = (arr) => {
    const ids = [];
    arr.forEach((x) => { if (x && typeof x.id === 'string') ids.push(x.id); });
    return ids;
  };
  const baseIds = idListOf(base);
  const localIds = idListOf(local);
  const diskIds = idListOf(disk);
  const localIdSet = new Set(localIds);
  const diskIdSet = new Set(diskIds);
  const commonSet = new Set(baseIds.filter((id) => localIdSet.has(id) && diskIdSet.has(id)));
  const baseOrder = baseIds.filter((id) => commonSet.has(id));
  const localOrder = localIds.filter((id) => commonSet.has(id));
  const diskOrder = diskIds.filter((id) => commonSet.has(id));
  const localReordered = JSON.stringify(localOrder) !== JSON.stringify(baseOrder);
  const diskReordered = JSON.stringify(diskOrder) !== JSON.stringify(baseOrder);

  if (localReordered && !diskReordered) {
    // Only this tab changed the order: walk the local id sequence so common ids and
    // local additions keep their local positions. Foreign disk additions are slotted in
    // by their disk adjacency — each is placed beside the nearest disk neighbour that
    // already has a position in the local arrangement, so a stage another tab inserted
    // before Offer keeps that spot instead of being dumped at the end.
    const mergedById = new Map();
    merged.forEach((item) => {
      if (item && typeof item.id === 'string') mergedById.set(item.id, item);
    });
    const reordered = [];
    const placed = new Set();
    local.forEach((item) => {
      if (!item || typeof item.id !== 'string') return;
      const hit = mergedById.get(item.id);
      if (hit && !placed.has(item.id)) {
        reordered.push(hit);
        placed.add(item.id);
      }
    });
    diskIds.forEach((id, diskIndex) => {
      if (placed.has(id) || !mergedById.has(id)) return;
      let anchorId = null;
      for (let i = diskIndex - 1; i >= 0; i -= 1) {
        if (placed.has(diskIds[i])) { anchorId = diskIds[i]; break; }
      }
      let insertAt = -1;
      if (anchorId) {
        insertAt = reordered.findIndex((item) => item && item.id === anchorId) + 1;
      } else {
        for (let i = diskIndex + 1; i < diskIds.length; i += 1) {
          if (placed.has(diskIds[i])) { anchorId = diskIds[i]; break; }
        }
        if (anchorId) {
          insertAt = reordered.findIndex((item) => item && item.id === anchorId);
        }
      }
      const item = mergedById.get(id);
      if (insertAt === -1) {
        // No local-side neighbour to anchor the position: keep it visible at the end and
        // surface it through the conflict channel so the user can redo the arrangement.
        reordered.push(item);
        if (!conflicts.includes(id)) conflicts.push(id);
      } else {
        reordered.splice(insertAt, 0, item);
      }
      placed.add(id);
    });
    merged.forEach((item) => {
      if (!item || typeof item.id !== 'string' || !placed.has(item.id)) {
        reordered.push(item);
        if (item && typeof item.id === 'string') placed.add(item.id);
      }
    });
    return { merged: reordered, conflicts };
  }

  if (localReordered && diskReordered && JSON.stringify(localOrder) !== JSON.stringify(diskOrder)) {
    // Both tabs reordered the common ids differently: order cannot be auto-merged. Keep
    // the disk order already assembled and surface the diverging ids through the existing
    // external-change conflict channel rather than dispatching a new event.
    const diskIndex = new Map(diskOrder.map((id, i) => [id, i]));
    localOrder.forEach((id, i) => {
      if (diskIndex.get(id) !== i && !conflicts.includes(id)) conflicts.push(id);
    });
  }

  return { merged, conflicts };
}

// Runs before every save. Returns null on the no-conflict fast path (disk still
// matches the last known value) or { merged, conflicts } when external writes must be
// adopted. With storage unavailable the cross-tab sync is skipped entirely.
function adoptExternalWrite(key, local) {
  if (!storageAvailable) return null;
  const diskRaw = safeGetItem(key);
  if (diskRaw === knownRaw[key]) return null;
  let diskValue = null;
  try { diskValue = JSON.parse(diskRaw); } catch { diskValue = null; }
  if (!Array.isArray(diskValue)) return null;
  return mergeWithBaseline(baseline[key], local, diskValue);
}

// Persist one store array through the baseline diff merge and refresh all snapshots.
// A failed write returns false and leaves the store, baseline and knownRaw untouched.
function persistArray(key, field) {
  const local = store[field];
  const adoption = adoptExternalWrite(key, local);
  const next = adoption ? adoption.merged : local;
  const ok = writeKey(key, next);
  if (!ok) return false;
  store[field] = next;
  knownRaw[key] = safeGetItem(key);
  baseline[key] = structuredClone(next);
  if (adoption) {
    window.dispatchEvent(new CustomEvent(EXTERNAL_CHANGE_EVENT, {
      detail: { key, conflicts: adoption.conflicts },
    }));
  }
  return true;
}

// Another tab wrote a tracked key. The event payload itself is never trusted: re-read
// the current persisted value and ignore the event when this tab already holds it
// (including its own just-written value and stale queued events). A deleted key or an
// unreadable value is ignored so the in-memory state is never clobbered.
window.addEventListener('storage', (event) => {
  if (event.key !== KEYS.applications && event.key !== KEYS.stages) return;
  if (event.newValue === null || !storageAvailable) return;
  const current = safeGetItem(event.key);
  if (current === null || current === knownRaw[event.key]) return;
  let value;
  try {
    value = JSON.parse(current);
  } catch {
    return;
  }
  if (!Array.isArray(value)) return;
  if (event.key === KEYS.applications) store.records = value;
  else store.stages = value;
  baseline[event.key] = structuredClone(value);
  knownRaw[event.key] = current;
  window.dispatchEvent(new CustomEvent(EXTERNAL_CHANGE_EVENT, {
    detail: { key: event.key, conflicts: [] },
  }));
});

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
