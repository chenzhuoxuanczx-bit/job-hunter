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

function readKey(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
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

// Validate and normalize an imported backup into fresh arrays. Any structural
// problem throws before the caller writes anything, so an invalid file can never
// leave partial or corrupt data in localStorage.
function normalizeImport(data, fallbackStages) {
  if (!Array.isArray(data.applications)) throw new Error('File has no applications array');

  const nextRecords = data.applications.map((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) {
      throw new Error('Each application must be an object');
    }
    const rec = { ...r };
    if (typeof rec.id !== 'string' || !rec.id) rec.id = genRecordId();
    for (const field of ['date', 'company', 'role']) {
      if (typeof rec[field] !== 'string') throw new Error('Application ' + field + ' must be a string');
    }
    if (!Array.isArray(rec.stageHistory)) throw new Error('Application stageHistory must be an array');
    rec.stageHistory = rec.stageHistory.map((e) => {
      if (!e || typeof e !== 'object' || Array.isArray(e)) {
        throw new Error('Each stage history event must be an object');
      }
      if (typeof e.stageId !== 'string' || typeof e.date !== 'string') {
        throw new Error('Stage history event needs string stageId and date');
      }
      const event = { ...e };
      if (typeof event.id !== 'string' || !event.id) event.id = genEventId();
      return event;
    });
    if (rec.outcome === undefined) rec.outcome = null;
    if (rec.outcome !== null && (typeof rec.outcome !== 'object' || Array.isArray(rec.outcome))) {
      throw new Error('Application outcome must be null or an object');
    }
    if (rec.outcome) {
      const o = rec.outcome;
      if (o.type !== 'rejected' && o.type !== 'withdrawn') {
        throw new Error('Outcome type must be "rejected" or "withdrawn"');
      }
      if (typeof o.fromStageId !== 'string' || typeof o.date !== 'string') {
        throw new Error('Outcome needs string fromStageId and date');
      }
    }
    return rec;
  });

  let nextStages;
  if (Object.prototype.hasOwnProperty.call(data, 'stageLibrary')) {
    if (!Array.isArray(data.stageLibrary)) throw new Error('stageLibrary must be an array');
    data.stageLibrary.forEach((s) => {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string' || typeof s.name !== 'string') {
        throw new Error('Each stage library entry needs string id and name');
      }
    });
    nextStages = data.stageLibrary.length
      ? data.stageLibrary.map((s) => ({ ...s }))
      : structuredClone(fallbackStages);
  } else {
    nextStages = structuredClone(fallbackStages);
  }

  return { nextRecords, nextStages };
}

// ===== public store =====
export const store = {
  records: loadRecords(),
  stages: loadStages(),

  saveRecords() {
    adoptExternalWrite(KEYS.applications);
    const ok = writeKey(KEYS.applications, this.records);
    if (ok) knownRaw[KEYS.applications] = localStorage.getItem(KEYS.applications);
    return ok;
  },
  saveStages() {
    adoptExternalWrite(KEYS.stages);
    const ok = writeKey(KEYS.stages, this.stages);
    if (ok) knownRaw[KEYS.stages] = localStorage.getItem(KEYS.stages);
    return ok;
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

    const oldRecordsRaw = localStorage.getItem(KEYS.applications);
    const oldStagesRaw = localStorage.getItem(KEYS.stages);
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
      return false;
    }

    this.records = nextRecords;
    this.stages = nextStages;
    knownRaw[KEYS.applications] = localStorage.getItem(KEYS.applications);
    knownRaw[KEYS.stages] = localStorage.getItem(KEYS.stages);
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
    return true;
  },
};

// Raw on-disk strings last known to this tab. A save compares the current disk value
// against these snapshots to detect writes made by another tab in the meantime.
const knownRaw = {
  [KEYS.applications]: localStorage.getItem(KEYS.applications),
  [KEYS.stages]: localStorage.getItem(KEYS.stages),
};

// Adopt an external array without dropping the caller's pending local edits: local
// entries win per id, and entries that exist only on disk (added in another tab) are
// merged in so the upcoming write cannot silently overwrite them.
function mergeExternalArray(local, disk) {
  const localIds = new Set();
  local.forEach((x) => { if (x && typeof x.id === 'string') localIds.add(x.id); });
  const adopted = disk.filter((x) => x && typeof x.id === 'string' && !localIds.has(x.id));
  return local.concat(adopted);
}

// Runs before every save: if another tab changed the key since our last known
// snapshot, refresh the in-memory array from disk and announce it, then let the
// caller's write proceed on top of the refreshed array.
function adoptExternalWrite(key) {
  const raw = localStorage.getItem(key);
  if (raw === knownRaw[key]) return;
  let diskValue = null;
  try { diskValue = JSON.parse(raw); } catch { diskValue = null; }
  if (Array.isArray(diskValue)) {
    if (key === KEYS.applications) store.records = mergeExternalArray(store.records, diskValue);
    else store.stages = mergeExternalArray(store.stages, diskValue);
  }
  knownRaw[key] = raw;
  window.dispatchEvent(new CustomEvent(EXTERNAL_CHANGE_EVENT, { detail: { key } }));
}

// Another tab wrote a tracked key: reload it into the store and announce the change.
// An unreadable newValue is ignored so one bad external write cannot break this tab.
window.addEventListener('storage', (event) => {
  if (event.key !== KEYS.applications && event.key !== KEYS.stages) return;
  let value;
  try {
    value = JSON.parse(event.newValue);
  } catch {
    return;
  }
  if (!Array.isArray(value)) return;
  if (event.key === KEYS.applications) store.records = value;
  else store.stages = value;
  knownRaw[event.key] = event.newValue;
  window.dispatchEvent(new CustomEvent(EXTERNAL_CHANGE_EVENT, { detail: { key: event.key } }));
});

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
