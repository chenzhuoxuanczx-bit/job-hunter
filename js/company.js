// company.js — Company Report Generator tab.
// One company input, an intensity selector and a single Generate button; the report
// always has the same three sections. LLM calls and settings reuse llm-client so the
// provider/key configured on the Resume tab works here unchanged.
import { loadLlmSettings, isConfigured, callLlm, mdToHtml } from './llm-client.js';
import { openSettingsModal as openLlmSettingsModal } from './resume.js';

const INPUTS_KEY = 'job-hunter:company-inputs:demo:v1';
const REPORT_KEY = 'job-hunter:company-report:demo:v1';

const INTENSITIES = {
  concise: { label: 'Concise', hint: '~300 words · highest-signal bullets', instruction: 'Keep the report around 300 words. Use short, dense bullets and only the highest-signal facts; omit anything uncertain.' },
  standard: { label: 'Standard', hint: '~600 words · balanced', instruction: 'Keep the report around 600 words. Balance bullets and short paragraphs, covering every subsection.' },
  detailed: { label: 'Detailed', hint: '~1000+ words · deep analysis', instruction: 'Write 1000-1200 words with sub-bullets, an explicit Singapore angle in section 1, and fuller reasoning throughout.' },
};

const SYSTEM_PROMPT = 'You are a company research analyst helping a job applicant evaluate an employer. ' +
  'Produce a clean, concise Markdown report with exactly three top-level sections, in this order:\n' +
  '## 1. Company overall profile\n' +
  'Cover revenue trajectory and notable changes (give approximate years and flag uncertainty), current hiring trend, ' +
  'the main business lines, and specifically the Singapore presence, office or market angle when information exists.\n' +
  '## 2. Hiring demographic and preferred styles\n' +
  'Describe typical backgrounds and roles hired, seniority and tenure patterns, the personalities and work styles the ' +
  'company appears to prefer, and interview/culture signals a candidate should expect.\n' +
  '## 3. Glassdoor summary\n' +
  'You have no internet access and no review database, so base this section ONLY on the "Glassdoor review material ' +
  'provided by the user" block in the user prompt; never present your own prior knowledge or assumptions as a review ' +
  'synthesis. If no review material is supplied, output exactly this note and nothing else for the section: ' +
  '"Glassdoor data unavailable — no review material was provided." — do not invent any rating, pros/cons, leadership ' +
  'or interview summary. When material is supplied, synthesize its themes (overall rating sentiment, common pros and ' +
  'cons, leadership/culture, interview experience) and cite the source and date attached to each claim; remind the ' +
  'reader to verify current figures on glassdoor.com.\n' +
  'Rules: never invent precise figures, ratings or reviews — only report ratings or quotes that appear in the supplied ' +
  'material, and mark uncertain or dated claims with "approx." or "as of"; if the company is small or obscure, say so ' +
  'plainly and narrow the claims rather than padding. Output only the report in Markdown, with no preamble or commentary.';

function safeParse(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
let inputs = safeParse(localStorage.getItem(INPUTS_KEY), {
  company: '', region: 'Singapore', context: '', glassdoor: '', glassdoorFor: '', intensity: 'standard',
});
function emptyReport() {
  return { version: 2, company: '', glassdoorUsed: false, unverified: false, markdown: '' };
}
// REPORT_KEY historically held a JSON-encoded markdown string; migrate those legacy
// values on read so reports predating review-source tracking can be marked unverified.
function loadReport() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(REPORT_KEY) || 'null'); } catch { stored = null; }
  if (typeof stored === 'string') {
    return { version: 1, company: '', glassdoorUsed: false, unverified: true, markdown: stored };
  }
  if (stored && typeof stored === 'object') return { ...emptyReport(), ...stored };
  return emptyReport();
}
let report = loadReport();
let activeController = null;

const alertEl = () => document.getElementById('globalAlert');
function showAlert(msg) { const el = alertEl(); el.textContent = msg; el.classList.add('show'); }
function setState(msg, isError = false) {
  const el = document.getElementById('companyState');
  el.textContent = msg || '';
  el.classList.toggle('error', Boolean(isError));
}
function persistInputs() {
  try { localStorage.setItem(INPUTS_KEY, JSON.stringify(inputs)); } catch { /* surfaced on generate */ }
}
function persistReport() {
  try { localStorage.setItem(REPORT_KEY, JSON.stringify(report)); } catch { /* non-fatal */ }
}
function reportMarkdown() {
  return report.markdown;
}

// Glassdoor material is only valid for the company it was entered for; after a
// company change the block must be re-entered (rebound) before it can be sent.
function glassdoorMaterialReady() {
  return inputs.glassdoor.trim() !== '' && inputs.glassdoorFor === (inputs.company || '').trim();
}

function buildUserPrompt() {
  const lines = [
    'Company: ' + (inputs.company || '(missing)'),
    'Region of interest: ' + (inputs.region || 'Singapore'),
    'Report intensity: ' + INTENSITIES[inputs.intensity].instruction,
  ];
  if (inputs.context.trim()) lines.push('Additional context (job posting URL, notes, signals):\n' + inputs.context.trim());
  if (glassdoorMaterialReady()) lines.push('Glassdoor review material provided by the user:\n' + inputs.glassdoor.trim());
  return lines.join('\n\n');
}

async function generate() {
  setState('');
  const settings = loadLlmSettings();
  if (!isConfigured(settings)) {
    setState('Open LLM settings (same configuration as the Resume tab) and fill in provider, model and API key first.', true);
    openLlmSettingsModal();
    return;
  }
  if (!inputs.company.trim()) {
    setState('Enter a company name first.', true);
    document.getElementById('companyName').focus();
    return;
  }
  const glassdoorReady = glassdoorMaterialReady();
  const staleGlassdoor = Boolean(inputs.glassdoor.trim() && !glassdoorReady);
  const btn = document.getElementById('companyGenerateBtn');
  const abortBtn = document.getElementById('companyAbortBtn');
  btn.disabled = true;
  abortBtn.hidden = false;
  if (staleGlassdoor) {
    setState('Glassdoor material belongs to “' + (inputs.glassdoorFor || 'another company') +
      '” and was not sent for “' + inputs.company.trim() + '” — re-enter or edit it to reconfirm.');
  } else {
    setState('Researching ' + inputs.company + ' (' + INTENSITIES[inputs.intensity].label + ')…');
  }
  activeController = new AbortController();
  try {
    const text = await callLlm(settings, SYSTEM_PROMPT, buildUserPrompt(), activeController.signal);
    report = {
      version: 2,
      company: inputs.company,
      glassdoorUsed: glassdoorReady,
      unverified: false,
      markdown: text,
    };
    persistReport();
    renderReport();
    // Keep the stale-material signal visible after completion instead of overwriting it.
    setState(staleGlassdoor
      ? 'Report ready — note: the Glassdoor material bound to “' + (inputs.glassdoorFor || 'another company') +
        '” was not sent for “' + inputs.company.trim() + '”.'
      : 'Report ready — review the three sections below.');
  } catch (e) {
    if (e.name === 'AbortError') setState('Generation stopped.', true);
    else setState('Generation failed: ' + (e.message || 'unknown error'), true);
  } finally {
    activeController = null;
    btn.disabled = false;
    abortBtn.hidden = true;
  }
}

function renderReport() {
  const card = document.getElementById('companyResultCard');
  const out = document.getElementById('companyResultText');
  const markdown = reportMarkdown();
  if (!markdown) { card.hidden = true; return; }
  card.hidden = false;
  out.value = markdown;
  const notice = document.getElementById('companyReportNotice');
  if (notice) {
    if (report.unverified) {
      notice.textContent = 'Legacy report generated before review-source tracking — its Glassdoor section is unverified; regenerate to validate it.';
      notice.hidden = false;
    } else {
      notice.textContent = '';
      notice.hidden = true;
    }
  }
}

// Exports (copy/print) carry an explicit warning for legacy reports that predate
// Glassdoor review-source tracking; the on-screen textarea keeps the raw markdown.
function exportedMarkdown() {
  const markdown = reportMarkdown();
  if (!report.unverified) return markdown;
  return '> ⚠ Unverified legacy report: generated before Glassdoor review-source tracking. Section 3 has no verified review source — regenerate to validate.\n\n' + markdown;
}

function renderIntensity() {
  document.querySelectorAll('[data-intensity]').forEach((b) => {
    const active = b.dataset.intensity === inputs.intensity;
    b.classList.toggle('intensity-btn--active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  const hint = document.getElementById('intensityHint');
  if (hint) hint.textContent = INTENSITIES[inputs.intensity].hint;
}

function initCompany() {
  const f = (id) => document.getElementById(id);
  f('companyName').value = inputs.company;
  f('companyRegion').value = inputs.region;
  f('companyContext').value = inputs.context;
  f('companyGlassdoor').value = inputs.glassdoor;
  renderIntensity();
  renderReport();

  f('companyName').addEventListener('input', (e) => { inputs.company = e.target.value; persistInputs(); });
  f('companyRegion').addEventListener('input', (e) => { inputs.region = e.target.value; persistInputs(); });
  f('companyContext').addEventListener('input', (e) => { inputs.context = e.target.value; persistInputs(); });
  f('companyGlassdoor').addEventListener('input', (e) => {
    inputs.glassdoor = e.target.value;
    // Bind the material to the company it was entered for so it cannot be
    // submitted as the review source after the company name changes.
    inputs.glassdoorFor = e.target.value.trim() ? (inputs.company || '').trim() : '';
    persistInputs();
  });

  document.querySelectorAll('[data-intensity]').forEach((b) => b.addEventListener('click', () => {
    inputs.intensity = b.dataset.intensity;
    persistInputs();
    renderIntensity();
  }));

  f('companyGenerateBtn').addEventListener('click', generate);
  f('companyAbortBtn').addEventListener('click', () => activeController?.abort());
  f('companyCopyBtn').addEventListener('click', async () => {
    if (!reportMarkdown()) return;
    try {
      await navigator.clipboard.writeText(exportedMarkdown());
      setState('Markdown copied to clipboard.');
    } catch {
      setState('Clipboard unavailable — select and copy manually.', true);
    }
  });
  f('companyPrintBtn').addEventListener('click', () => {
    if (!reportMarkdown()) return;
    const win = window.open('', '_blank');
    if (!win) { setState('Popup blocked — allow popups to print.', true); return; }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title></title><style>body{font-family:Georgia,serif;max-width:820px;margin:40px auto;' +
      'padding:0 24px;line-height:1.55;color:#222}h1,h2,h3{line-height:1.25}code{background:#f2f2f2;padding:1px 5px;' +
      'border-radius:3px}hr{border:0;border-top:1px solid #ccc}</style></head><body>' + mdToHtml(exportedMarkdown()) + '</body></html>');
    win.document.close();
    // Set the title via a DOM property after close(): the company name is serialized as text, never parsed as HTML.
    win.document.title = 'Company report — ' + (inputs.company || '');
    win.focus();
    win.print();
  });
  // The shared LLM settings modal lives in the DOM from the Resume view; open it in place.
  f('companySettingsBtn').addEventListener('click', openLlmSettingsModal);
}

function renderCompany() {
  renderIntensity();
  renderReport();
}

export { initCompany, renderCompany, INTENSITIES };
