// main.js — bootstrap: storage, routing, summary, history, postings, JSON backup/restore.
import { store, EXTERNAL_CHANGE_EVENT } from './storage.js';
import { initRouter } from './router.js';
import { renderSummary } from './summary.js';
import { initHistory, renderHistory } from './history.js';
import { initPostings, renderPostings, loadCollected } from './postings.js';
import { initResume, renderResume } from './resume.js';
import { initCompany, renderCompany } from './company.js';

const alertEl = document.getElementById('globalAlert');
function showAlert(msg) {
  alertEl.textContent = msg;
  alertEl.classList.add('show');
}
function clearAlert() {
  alertEl.classList.remove('show');
  alertEl.textContent = '';
}

// Export: download the full personal dataset as a timestamped JSON file.
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([store.exportJSON()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'job-hunter-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

// Import: validate before touching the live store (L010 — no partial state).
const importFile = document.getElementById('importFile');
document.getElementById('importBtn').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  const file = importFile.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const snapshot = { records: structuredClone(store.records), stages: structuredClone(store.stages) };
    try {
      const ok = store.importJSON(String(reader.result));
      if (!ok) {
        showAlert('Import read successfully but browser storage is full — data is not persisted.');
      } else {
        try {
          clearAlert();
          renderSummary();
          renderHistory();
        } catch (renderErr) {
          // The imported data was persisted but the view cannot render it: roll both
          // keys and memory back to the pre-import snapshot so no bad state survives a reload.
          const rolledBack = store.replaceSnapshot(snapshot);
          if (rolledBack) {
            showAlert('Import could not be rendered and has been undone — your previous data is fully restored.');
          } else {
            // Rollback write failed (typically a storage quota error): memory is restored
            // for this page only, while disk may still hold the unrenderable import.
            store.records = snapshot.records;
            store.stages = snapshot.stages;
            showAlert('Import could not be rendered. Your previous data is temporarily restored on this page, but the rollback write to browser storage failed (often because storage is full), so the unrenderable import may still be saved on disk. Free up browser storage space and re-import a backup, and do not refresh this page until that is done.');
          }
        }
      }
    } catch (e) {
      store.records = snapshot.records;
      store.stages = snapshot.stages;
      showAlert('Import failed: ' + (e.message || 'invalid file') + ' — your existing data was kept.');
    } finally {
      importFile.value = '';
    }
  };
  reader.readAsText(file);
});

initHistory();
initPostings();
initResume();
initCompany();
loadCollected().then(() => { if (location.hash === '#/postings') renderPostings(); });

initRouter((route) => {
  if (route === 'summary') renderSummary();
  if (route === 'history') renderHistory();
  if (route === 'postings') renderPostings();
  if (route === 'resume') renderResume();
  if (route === 'company') renderCompany();
});

// Another tab wrote the shared store: refresh the view currently on screen.
window.addEventListener(EXTERNAL_CHANGE_EVENT, () => rerenderActiveView());

function rerenderActiveView() {
  if (location.hash === '#/history') renderHistory();
  else if (location.hash === '#/postings') renderPostings();
  else if (location.hash === '#/resume') renderResume();
  else if (location.hash === '#/company') renderCompany();
  else if (currentViewIsSummary()) renderSummary();
}

if (currentViewIsSummary()) renderSummary();

function currentViewIsSummary() {
  return !location.hash || location.hash === '#/summary';
}
