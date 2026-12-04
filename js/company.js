// company.js — Company Report Generator tab.
// One company input, an intensity selector and a single Generate button; the report
// always has the same three sections. LLM calls and settings reuse llm-client so the
// provider/key configured on the Resume tab works here unchanged.
import { esc } from './storage.js';
import { loadLlmSettings, isConfigured, callLlm, mdToHtml, webSearchMode } from './llm-client.js';
import { openSettingsModal as openLlmSettingsModal } from './resume.js';

const INPUTS_KEY = 'job-hunter:company-inputs:demo:v1';
const REPORT_KEY = 'job-hunter:company-report:demo:v1';

const INTENSITIES = {
  concise: { label: 'Concise', hint: '~300 words · highest-signal bullets', instruction: 'Keep the report around 300 words. Use short, dense bullets and only the highest-signal facts; omit anything uncertain.' },
  standard: { label: 'Standard', hint: '~600 words · balanced', instruction: 'Keep the report around 600 words. Balance bullets and short paragraphs, covering every subsection.' },
  detailed: { label: 'Detailed', hint: '~1000+ words · deep analysis', instruction: 'Write 1000-1200 words with sub-bullets, an explicit Singapore angle in section 1, and fuller reasoning throughout.' },
};

// Standalone print/PDF documents cannot load app.css, so the report's typographic rules
// are mirrored here against the same .report-doc class names to keep screen and PDF identical.
const REPORT_PRINT_CSS = 'body{margin:0;font-family:Georgia,"Times New Roman",serif;color:#1f1b14;background:#fff}' +
  '.report-doc{max-width:820px;margin:0 auto;padding:44px 40px;line-height:1.6}' +
  '.report-cover{border-bottom:3px solid #1f4d3a;padding-bottom:18px;margin-bottom:26px}' +
  '.report-eyebrow{margin:0 0 6px;font-family:system-ui,sans-serif;font-size:.72rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#1f4d3a}' +
  '.report-cover h1{margin:0 0 10px;font-size:2rem;line-height:1.2}' +
  '.report-meta{font-family:system-ui,sans-serif;font-size:.82rem;color:#6b6255;display:flex;gap:18px;flex-wrap:wrap;margin-bottom:12px}' +
  '.report-badges{display:flex;gap:8px;flex-wrap:wrap}' +
  '.report-badge{font-family:system-ui,sans-serif;font-size:.72rem;font-weight:700;border:1.5px solid #1f4d3a;color:#1f4d3a;border-radius:99px;padding:3px 10px;background:#eef4f0}' +
  '.report-doc h2{font-size:1.25rem;margin:28px 0 12px;padding-bottom:6px;border-bottom:1.5px solid #d8d2c6;line-height:1.3}' +
  '.report-doc h3{font-size:1.05rem;margin:18px 0 8px}' +
  '.report-doc p{margin:8px 0}.report-doc ul,.report-doc ol{margin:8px 0;padding-left:24px}' +
  '.report-doc li{margin:4px 0}.report-doc strong{font-weight:800}' +
  '.report-doc a{color:#1f4d3a;text-decoration:underline}' +
  '.report-doc code{background:#f2f0ea;padding:1px 5px;border-radius:3px;font-size:.9em}' +
  '.report-doc hr{border:0;border-top:1px solid #d8d2c6;margin:22px 0}' +
  '.report-doc blockquote{margin:14px 0;padding:12px 16px;border-left:4px solid #b7ac97;background:#f7f5f0;border-radius:0 6px 6px 0}' +
  '.report-doc blockquote p{margin:0}' +
  '.report-callout--warning{border-left-color:#9a3b2e;background:#fbf0ee}' +
  '.report-doc table{width:100%;border-collapse:collapse;margin:14px 0;font-size:.9em}' +
  '.report-doc th,.report-doc td{border:1px solid #cfc8bb;padding:8px 10px;text-align:left;vertical-align:top}' +
  '.report-doc th{background:#f2f0ea;font-family:system-ui,sans-serif}';

const SECTIONS_1_2 = 'You are a company research analyst helping a job applicant evaluate an employer. ' +
  'Produce a clean, concise Markdown report with exactly three top-level sections, in this order:\n' +
  '## 1. Company overall profile\n' +
  'Cover revenue trajectory and notable changes (give approximate years and flag uncertainty), current hiring trend, ' +
  'the main business lines, and specifically the Singapore presence, office or market angle when information exists.\n' +
  '## 2. Hiring demographic and preferred styles\n' +
  'Describe typical backgrounds and roles hired, seniority and tenure patterns, the personalities and work styles the ' +
  'company appears to prefer, and interview/culture signals a candidate should expect.\n';

// Section 3 has three trust modes. User-pasted material always wins; otherwise the
// provider's server-side web search may run; otherwise the section stays knowledge-free.
const SECTION3_MATERIAL = '## 3. Glassdoor summary\n' +
  'Base this section ONLY on the "Glassdoor review material provided by the user" block in the user prompt; never ' +
  'present your own prior knowledge or assumptions as a review synthesis. Synthesize its themes (overall rating ' +
  'sentiment, common pros and cons, leadership/culture, interview experience) and cite the source and date attached ' +
  'to each claim; remind the reader to verify current figures on glassdoor.com.\n';
const SECTION3_LIVE = '## 3. Glassdoor summary\n' +
  'A server-side web search tool is available FOR THIS SECTION ONLY — do not run searches for sections 1 or 2. Use it ' +
  'to find CURRENT public employer-review information for the named company: Glassdoor ratings and review themes, ' +
  'interview experience reports, employer awards, and news articles that cite Glassdoor data. The tool cannot open ' +
  'logged-in Glassdoor pages, so rely on publicly indexed pages only. Attach the source title, URL and publication ' +
  'date to every claim (inline or in a source list). If the searches return no usable review information, say so ' +
  'plainly and instead give a general-knowledge overview that opens with exactly: "General background (not verified ' +
  'against live review sources):" — never invent ratings, review counts or quotes, and never present general knowledge ' +
  'as fetched reviews.\n';
const SECTION3_OFFLINE = '## 3. Glassdoor summary\n' +
  'You have no internet access and no review database, and no review material was supplied. Output exactly this note ' +
  'and nothing else for the section: "Glassdoor data unavailable — no review material was provided." — do not invent ' +
  'any rating, pros/cons, leadership or interview summary.\n';
const REPORT_RULES = 'Rules: never invent precise figures, ratings or reviews; mark uncertain or dated claims with ' +
  '"approx." or "as of"; if the company is small or obscure, say so plainly and narrow the claims rather than padding. ' +
  'Output only the report in Markdown, with no preamble or commentary.';

function buildSystemPrompt(webMode, materialReady) {
  const section3 = materialReady ? SECTION3_MATERIAL : (webMode ? SECTION3_LIVE : SECTION3_OFFLINE);
  return SECTIONS_1_2 + section3 + REPORT_RULES;
}

function safeParse(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
let inputs = safeParse(localStorage.getItem(INPUTS_KEY), {
  company: '', region: 'Singapore', context: '', glassdoor: '', glassdoorFor: '', liveSearch: true, intensity: 'standard',
});
function emptyReport() {
  return {
    version: 2, company: '', glassdoorUsed: false, webSearchUsed: false,
    unverified: false, generatedAt: '', intensity: '', markdown: '',
  };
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
  // Pasted material takes precedence over live search; otherwise honor the toggle when
  // the configured provider/model supports a server-side search tool.
  const webMode = (!glassdoorReady && inputs.liveSearch !== false) ? webSearchMode(settings) : null;
  const btn = document.getElementById('companyGenerateBtn');
  const abortBtn = document.getElementById('companyAbortBtn');
  btn.disabled = true;
  abortBtn.hidden = false;
  const notices = [];
  if (staleGlassdoor) {
    notices.push('Glassdoor material belongs to “' + (inputs.glassdoorFor || 'another company') +
      '” and was not sent for “' + inputs.company.trim() + '” — re-enter or edit it to reconfirm.');
  }
  if (!glassdoorReady && inputs.liveSearch !== false && !webMode) {
    notices.push('Live web search is only supported by DeepSeek deepseek-flash on the official API and by Ark — ' +
      'section 3 is generated without live search.');
  }
  setState(notices.length
    ? notices.join(' ')
    : 'Researching ' + inputs.company + ' (' + INTENSITIES[inputs.intensity].label +
      (webMode ? ', live web search on section 3' : '') + ')…');
  activeController = new AbortController();
  try {
    const text = await callLlm(settings, buildSystemPrompt(webMode, glassdoorReady),
      buildUserPrompt(), activeController.signal, { webSearch: Boolean(webMode) });
    report = {
      version: 2,
      company: inputs.company,
      glassdoorUsed: glassdoorReady,
      webSearchUsed: Boolean(webMode),
      unverified: false,
      generatedAt: new Date().toISOString(),
      intensity: inputs.intensity,
      markdown: text,
    };
    persistReport();
    renderReport();
    // Keep the stale-material/unsupported signals visible after completion instead of overwriting them.
    setState(notices.length
      ? 'Report ready — note: ' + notices.join(' ')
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

// Cover metadata shown above the generated sections; every interpolated user value is
// entity-escaped because the whole document is assigned via innerHTML.
function reportBadges() {
  const badges = [];
  const intensityKey = report.intensity || inputs.intensity;
  if (intensityKey && INTENSITIES[intensityKey]) badges.push(INTENSITIES[intensityKey].label + ' intensity');
  if (report.webSearchUsed) badges.push('Live web sources');
  if (report.glassdoorUsed) badges.push('Pasted review material');
  if (report.unverified) badges.push('Unverified legacy report');
  return badges.map((b) => '<span class="report-badge">' + esc(b) + '</span>').join('');
}
function formatGeneratedDate() {
  if (!report.generatedAt) return '';
  const d = new Date(report.generatedAt);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}
function reportCoverHtml() {
  const date = formatGeneratedDate();
  const meta = [
    '<span>Region: ' + esc(inputs.region || 'Singapore') + '</span>',
    date ? '<span>Generated: ' + esc(date) + '</span>' : '',
  ].join('');
  return '<header class="report-cover">' +
    '<p class="report-eyebrow">Company research report</p>' +
    '<h1>' + esc(report.company || inputs.company || 'Unknown company') + '</h1>' +
    (meta ? '<div class="report-meta">' + meta + '</div>' : '') +
    (reportBadges() ? '<div class="report-badges">' + reportBadges() + '</div>' : '') +
    '</header>';
}
// Full rendered document shared by the on-page view and the print/PDF window, so both
// show identical content including the legacy-unverified callout.
function reportDocumentHtml() {
  const callout = report.unverified
    ? '<blockquote class="report-callout report-callout--warning"><p>⚠ Unverified legacy report: generated before ' +
      'Glassdoor review-source tracking. Section 3 has no verified review source — regenerate to validate.</p></blockquote>'
    : '';
  return reportCoverHtml() + callout + mdToHtml(reportMarkdown());
}

function renderReport() {
  const card = document.getElementById('companyResultCard');
  const out = document.getElementById('companyReportHtml');
  if (!reportMarkdown()) { card.hidden = true; return; }
  card.hidden = false;
  out.innerHTML = reportDocumentHtml();
  const notice = document.getElementById('companyReportNotice');
  if (notice) {
    notice.hidden = !report.unverified;
    notice.textContent = report.unverified
      ? 'Legacy report generated before review-source tracking — its Glassdoor section is unverified; regenerate to validate it.'
      : '';
  }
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
  const liveSearchEl = f('companyLiveSearch');
  liveSearchEl.checked = inputs.liveSearch !== false;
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

  liveSearchEl.addEventListener('change', (e) => {
    inputs.liveSearch = Boolean(e.target.checked);
    persistInputs();
  });

  document.querySelectorAll('[data-intensity]').forEach((b) => b.addEventListener('click', () => {
    inputs.intensity = b.dataset.intensity;
    persistInputs();
    renderIntensity();
  }));

  f('companyGenerateBtn').addEventListener('click', generate);
  f('companyAbortBtn').addEventListener('click', () => activeController?.abort());
  f('companyPrintBtn').addEventListener('click', () => {
    if (!reportMarkdown()) return;
    const win = window.open('', '_blank');
    if (!win) { setState('Popup blocked — allow popups to print.', true); return; }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title></title><style>' +
      REPORT_PRINT_CSS + '</style></head><body><main class="report-doc">' +
      reportDocumentHtml() + '</main></body></html>');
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
