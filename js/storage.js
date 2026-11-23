// storage.js — shared localStorage module, the single source of truth (L009).
// All tabs read/write through this module; no tab keeps its own copy of the data.

const APPLIED = 's-applied';
const OFFER = 's-offer';

export const KEYS = {
  applications: 'job-hunter:applications:demo:v2',
  applicationsV1: 'job-hunter:applications:demo:v1',
  stages: 'job-hunter:stage-library:demo:v1',
};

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

function seedRecords() {
  return [
    { id: 'r-seed-1', date: '2026-11-12', company: 'Shopee', role: 'Data Engineer', link: '', jd: 'Spark/Flink pipelines on a lakehouse; SQL and Python; data quality monitoring.', remark: 'Referral from ex-teammate. Follow up in 5 days.',
      stageHistory: [ev(APPLIED, '2026-11-12'), ev('s-assessment', '2026-11-14'), ev('s-iv1', '2026-11-18')],
      outcome: { type: 'rejected', fromStageId: 's-iv1', date: '2026-11-21', note: 'Wanted more streaming experience.' } },
    { id: 'r-seed-2', date: '2026-11-10', company: 'Grab', role: 'Analytics Engineer', link: '', jd: 'dbt models on BigQuery, metrics semantics, Looker self-serve datasets.', remark: '',
      stageHistory: [ev(APPLIED, '2026-11-10'), ev('s-screening', '2026-11-11'), ev('s-assessment', '2026-11-13'), ev('s-iv1', '2026-11-17'), ev('s-iv2', '2026-11-20')],
      outcome: null },
    { id: 'r-seed-3', date: '2026-11-07', company: 'GovTech', role: 'Data Analyst', link: '', jd: 'Policy analysis, recurring reports, administrative data integration, Tableau.', remark: 'Tailored resume to public-sector dashboard project.',
      stageHistory: [ev(APPLIED, '2026-11-07'), ev('s-screening', '2026-11-08'), ev('s-iv1', '2026-11-12'), ev('s-final', '2026-11-18'), ev(OFFER, '2026-11-22')],
      outcome: null },
    { id: 'r-seed-4', date: '2026-11-03', company: 'Sea Group', role: 'BI Analyst', link: '', jd: 'Live-ops dashboards, KPI frameworks, automated weekly reporting.', remark: 'Screening rejection — they needed 3+ years.',
      stageHistory: [ev(APPLIED, '2026-11-03'), ev('s-screening', '2026-11-04')],
      outcome: { type: 'rejected', fromStageId: 's-screening', date: '2026-11-06', note: 'Experience threshold.' } },
    { id: 'r-seed-5', date: '2026-10-28', company: 'TikTok', role: 'Data Engineer, MarTech', link: '', jd: 'Marketing signal ingestion, identity resolution, experimentation event data.', remark: '',
      stageHistory: [ev(APPLIED, '2026-10-28'), ev('s-assessment', '2026-10-30')],
      outcome: { type: 'rejected', fromStageId: 's-assessment', date: '2026-11-02', note: 'No Kafka exposure.' } },
    { id: 'r-seed-6', date: '2026-10-24', company: 'DBS', role: 'Junior Data Engineer', link: '', jd: 'Regulated ETL workflows, data quality controls, lineage, cloud migration.', remark: '',
      stageHistory: [ev(APPLIED, '2026-10-24'), ev('s-screening', '2026-10-26'), ev('s-assessment', '2026-10-30')],
      outcome: null },
    { id: 'r-seed-7', date: '2026-10-20', company: 'Endowus', role: 'Data Analyst', link: '', jd: 'Fund performance analytics, growth reporting, experiment analysis.', remark: 'Withdrew — role shifted to senior scope.',
      stageHistory: [ev(APPLIED, '2026-10-20')],
      outcome: { type: 'withdrawn', fromStageId: APPLIED, date: '2026-10-22', note: 'Scope mismatch.' } },
    { id: 'r-seed-8', date: '2026-10-15', company: 'Singtel', role: 'Data Engineer', link: '', jd: 'Telco data platform, batch/stream ingestion, warehouse modelling, governance.', remark: '',
      stageHistory: [ev(APPLIED, '2026-10-15'), ev('s-screening', '2026-10-16'), ev('s-assessment', '2026-10-20'), ev('s-iv1', '2026-10-24'), ev('s-final', '2026-10-29'), ev('s-reference', '2026-11-03'), ev(OFFER, '2026-11-08')],
      outcome: null },
  ];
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
  const v2 = readKey(KEYS.applications);
  if (Array.isArray(v2)) return v2;
  const v1 = readKey(KEYS.applicationsV1);
  if (Array.isArray(v1) && v1.length) {
    const migrated = migrateV1(v1);
    writeKey(KEYS.applications, migrated);
    return migrated;
  }
  const seed = seedRecords();
  writeKey(KEYS.applications, seed);
  return seed;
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
