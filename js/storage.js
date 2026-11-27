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

// ===== public store =====
export const store = {
  records: loadRecords(),
  stages: loadStages(),

  saveRecords() { return writeKey(KEYS.applications, this.records); },
  saveStages() { return writeKey(KEYS.stages, this.stages); },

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
    if (!Array.isArray(data.applications)) throw new Error('File has no applications array');
    // Validate into locals first; the live store and localStorage stay untouched until both writes succeed.
    const nextRecords = data.applications;
    const nextStages = (Array.isArray(data.stageLibrary) && data.stageLibrary.length)
      ? data.stageLibrary
      : this.stages;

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
      return false;
    }

    this.records = nextRecords;
    this.stages = nextStages;
    return true;
  },
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
