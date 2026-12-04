// resume.js — Resume Modification tab (D006, browser-direct LLM).
// Four input containers (template / background / JD / optional prompt), LLM settings
// kept in this browser only, .docx parsing via the vendored mammoth UMD global, and
// provider calls through fetch with an abortable request. No secrets leave the device
// except in the request to the provider the user explicitly configured.
import { esc } from './storage.js';
import { HANDOFF_KEY } from './postings.js';

const SETTINGS_KEY = 'job-hunter:llm-settings:demo:v1';
const INPUTS_KEY = 'job-hunter:resume-inputs:demo:v1';
const PROVIDER_DEFAULTS = {
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-20250514' },
  openai: { baseUrl: 'https://api.openai.com', model: 'gpt-4o-mini' },
  // DeepSeek speaks the OpenAI chat-completions protocol, so it reuses that adapter with Bearer auth.
  deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
};

const DEFAULT_SYSTEM_PROMPT = 'You are an expert technical resume writer. Rewrite the candidate\'s resume to target ' +
  'the provided job description, drawing supporting detail from the background notes. Rules: use only facts present ' +
  'in the resume or background — never invent employers, job titles, dates, degrees, certifications or metrics; keep ' +
  'all truthful details intact; optimize wording, ordering and keyword relevance for the JD; output the complete ' +
  'tailored resume in clean Markdown with no preamble or commentary.';

const inputIds = ['tplText', 'bgText', 'jdText', 'promptText'];
let settings = loadSettings();
let inputs = loadInputs();
let lastFocus = null;
let activeController = null;

function safeParse(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
function loadSettings() {
  const fallback = { provider: 'anthropic', baseUrl: PROVIDER_DEFAULTS.anthropic.baseUrl, model: PROVIDER_DEFAULTS.anthropic.model, apiKey: '' };
  return safeParse(localStorage.getItem(SETTINGS_KEY), fallback);
}
function loadInputs() {
  const fallback = { tplText: '', bgText: '', jdText: '', promptText: '' };
  return safeParse(localStorage.getItem(INPUTS_KEY), fallback);
}
function persistInputs() {
  try { localStorage.setItem(INPUTS_KEY, JSON.stringify(inputs)); } catch { /* storage alerts are surfaced on save/generate paths */ }
}
function persistSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; }
  catch { return false; }
}

const alertEl = () => document.getElementById('globalAlert');
function showAlert(msg) { const el = alertEl(); el.textContent = msg; el.classList.add('show'); }
function setGenerateState(msg, isError = false) {
  const el = document.getElementById('generateState');
  el.textContent = msg || '';
  el.classList.toggle('error', Boolean(isError));
}

// ===== markdown rendering for the print window (escape first, then structural transforms) =====
function mdToHtml(md) {
  let html = esc(md || '');
  html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/^---+$/gm, '<hr>');
  // Lists and paragraphs: group consecutive plain lines.
  const blocks = html.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^[-*] /.test(l))) {
      return '<ul>' + lines.map((l) => '<li>' + l.replace(/^[-*] /, '') + '</li>').join('') + '</ul>';
    }
    if (lines.every((l) => /^\d+\. /.test(l))) {
      return '<ol>' + lines.map((l) => '<li>' + l.replace(/^\d+\. /, '') + '</li>').join('') + '</ol>';
    }
    if (/^<(h1|h2|h3|ul|ol|hr)/.test(lines[0])) return block;
    return '<p>' + lines.join('<br>') + '</p>';
  });
  return blocks.join('\n');
}

// ===== LLM request adapters =====
function joinUrl(base, path) {
  const b = String(base || '').replace(/\/+$/, '');
  if (path.startsWith('/v1/') && b.endsWith('/v1')) return b + path.slice(3);
  return b + path;
}
async function callAnthropic(cfg, system, userPrompt, signal) {
  const resp = await fetch(joinUrl(cfg.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: cfg.model, max_tokens: 4096, system, messages: [{ role: 'user', content: userPrompt }] }),
    signal,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || ('Anthropic API error ' + resp.status));
  const text = data?.content?.map?.((c) => c.text || '').join('') || '';
  if (!text) throw new Error('Anthropic returned an empty message');
  return text;
}
async function callOpenAi(cfg, system, userPrompt, signal) {
  const resp = await fetch(joinUrl(cfg.baseUrl, '/v1/chat/completions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
    body: JSON.stringify({
      model: cfg.model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: userPrompt }],
    }),
    signal,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || ('OpenAI-compatible API error ' + resp.status));
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('The API returned an empty choice');
  return text;
}

function buildUserPrompt() {
  const parts = [
    '## Current resume template\n' + (inputs.tplText || '(none provided)'),
    '## Candidate background\n' + (inputs.bgText || '(none provided)'),
    '## Target job description\n' + (inputs.jdText || '(none provided)'),
  ];
  if (inputs.promptText.trim()) parts.push('## Additional instructions from the candidate\n' + inputs.promptText.trim());
  return parts.join('\n\n');
}

async function generate() {
  setGenerateState('');
  if (!settings.baseUrl || !settings.model || !settings.apiKey) {
    setGenerateState('Open LLM settings and fill in provider, base URL, model and API key first.', true);
    openSettingsModal();
    return;
  }
  if (!inputs.tplText.trim()) { setGenerateState('A resume template (container ①) is required.', true); return; }
  if (!inputs.jdText.trim()) { setGenerateState('A job description (container ③) is required.', true); return; }

  const btn = document.getElementById('generateBtn');
  const abortBtn = document.getElementById('abortBtn');
  btn.disabled = true;
  abortBtn.hidden = false;
  setGenerateState('Calling ' + settings.provider + '…');
  activeController = new AbortController();
  try {
    const text = settings.provider === 'anthropic'
      ? await callAnthropic(settings, DEFAULT_SYSTEM_PROMPT, buildUserPrompt(), activeController.signal)
      : await callOpenAi(settings, DEFAULT_SYSTEM_PROMPT, buildUserPrompt(), activeController.signal);
    document.getElementById('resultCard').hidden = false;
    document.getElementById('resultText').value = text;
    setGenerateState('Done — review the tailored resume below.');
  } catch (e) {
    if (e.name === 'AbortError') setGenerateState('Generation stopped.', true);
    else setGenerateState('Generation failed: ' + (e.message || 'unknown error'), true);
  } finally {
    activeController = null;
    btn.disabled = false;
    abortBtn.hidden = true;
  }
}

// ===== file ingestion =====
function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read ' + file.name));
    reader.readAsText(file);
  });
}
async function ingestTemplate(file) {
  if (!file) return;
  const stateEl = document.getElementById('tplFileState');
  if (stateEl) stateEl.textContent = 'Reading ' + file.name + '…';
  try {
    let text;
    if (/\.docx$/i.test(file.name)) {
      if (!window.mammoth) throw new Error('docx parser failed to load');
      const buf = await file.arrayBuffer();
      const result = await window.mammoth.extractRawText({ arrayBuffer: buf });
      text = result.value || '';
    } else {
      text = await readTextFile(file);
    }
    inputs.tplText = text;
    document.getElementById('tplText').value = text;
    persistInputs();
    if (stateEl) stateEl.textContent = 'Loaded ' + file.name + ' (' + text.length + ' chars)';
  } catch (e) {
    if (stateEl) stateEl.textContent = 'Upload failed: ' + (e.message || 'unknown error');
  }
}
async function ingestBackground(file) {
  if (!file) return;
  const stateEl = document.getElementById('bgFileState');
  if (stateEl) stateEl.textContent = 'Reading ' + file.name + '…';
  try {
    const text = await readTextFile(file);
    inputs.bgText = text;
    document.getElementById('bgText').value = text;
    persistInputs();
    if (stateEl) stateEl.textContent = 'Loaded ' + file.name + ' (' + text.length + ' chars)';
  } catch (e) {
    if (stateEl) stateEl.textContent = 'Upload failed: ' + (e.message || 'unknown error');
  }
}

// ===== resume handoff from the Postings tab =====
function checkHandoff() {
  const banner = document.getElementById('handoffBanner');
  let payload = null;
  try { payload = JSON.parse(localStorage.getItem(HANDOFF_KEY) || 'null'); } catch { payload = null; }
  if (!payload || !payload.title) { banner.hidden = true; return; }
  banner.hidden = false;
  banner.innerHTML = 'A JD from <strong>' + esc(payload.company || '') + ' — ' + esc(payload.title) +
    '</strong> is staged from New Job Postings. ' +
    '<button type="button" class="btn small" id="handoffLoad">Load into ③ JD</button> ' +
    '<button type="button" class="btn small" id="handoffDismiss">Dismiss</button>';
  document.getElementById('handoffLoad').addEventListener('click', () => {
    inputs.jdText = payload.jd || '';
    document.getElementById('jdText').value = inputs.jdText;
    persistInputs();
    localStorage.removeItem(HANDOFF_KEY);
    banner.hidden = true;
  });
  document.getElementById('handoffDismiss').addEventListener('click', () => {
    localStorage.removeItem(HANDOFF_KEY);
    banner.hidden = true;
  });
}

// ===== settings modal =====
function openSettingsModal() {
  lastFocus = document.activeElement;
  const f = (id) => document.getElementById(id);
  f('llmProvider').value = settings.provider;
  f('llmBaseUrl').value = settings.baseUrl;
  f('llmModel').value = settings.model;
  f('llmApiKey').value = settings.apiKey;
  f('llmFormError').classList.remove('show');
  document.getElementById('llmBackdrop').classList.add('open');
  f('llmBaseUrl').focus();
}
function closeSettingsModal() {
  document.getElementById('llmBackdrop').classList.remove('open');
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  else document.getElementById('llmSettingsBtn').focus();
}

// ===== one-time binding =====
function initResume() {
  inputIds.forEach((id) => {
    const el = document.getElementById(id);
    el.value = inputs[id] || '';
    el.addEventListener('input', () => { inputs[id] = el.value; persistInputs(); });
  });

  if (!window.mammoth) {
    const tplState = document.getElementById('tplFileState');
    if (tplState) tplState.textContent = '.docx parser unavailable — use .txt/.md or paste text';
  }

  document.getElementById('tplFile').addEventListener('change', (e) =>
    ingestTemplate(e.target.files[0]));
  document.getElementById('bgFile').addEventListener('change', (e) =>
    ingestBackground(e.target.files[0]));

  document.getElementById('llmSettingsBtn').addEventListener('click', openSettingsModal);
  document.querySelectorAll('#llmBackdrop [data-close]').forEach((b) =>
    b.addEventListener('click', () => closeSettingsModal()));
  // No backdrop-click dismissal (D021); Esc / Cancel / ✕ only.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const open = document.querySelector('#llmBackdrop.open');
    if (!open) return;
    if (e.key === 'Escape') { closeSettingsModal(); return; }
    const focusables = open.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]');
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.getElementById('llmProvider').addEventListener('change', (e) => {
    const d = PROVIDER_DEFAULTS[e.target.value];
    if (d) {
      document.getElementById('llmBaseUrl').value = d.baseUrl;
      document.getElementById('llmModel').value = d.model;
    }
  });
  document.getElementById('llmForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const error = document.getElementById('llmFormError');
    const next = {
      provider: document.getElementById('llmProvider').value,
      baseUrl: document.getElementById('llmBaseUrl').value.trim(),
      model: document.getElementById('llmModel').value.trim(),
      apiKey: document.getElementById('llmApiKey').value.trim(),
    };
    if (!/^https?:\/\/.+/i.test(next.baseUrl)) {
      error.textContent = 'Base URL must start with http:// or https://.';
      error.classList.add('show');
      return;
    }
    if (!next.model || !next.apiKey) {
      error.textContent = 'Model and API key are required.';
      error.classList.add('show');
      return;
    }
    settings = next;
    if (!persistSettings()) {
      error.textContent = 'Could not save settings — browser storage is unavailable or full.';
      error.classList.add('show');
      return;
    }
    error.classList.remove('show');
    closeSettingsModal();
  });

  document.getElementById('generateBtn').addEventListener('click', generate);
  document.getElementById('abortBtn').addEventListener('click', () => activeController?.abort());
  document.getElementById('copyResultBtn').addEventListener('click', async () => {
    const text = document.getElementById('resultText').value;
    try {
      await navigator.clipboard.writeText(text);
      setGenerateState('Markdown copied to clipboard.');
    } catch {
      setGenerateState('Clipboard unavailable — select and copy manually.', true);
    }
  });
  document.getElementById('printResultBtn').addEventListener('click', () => {
    const md = document.getElementById('resultText').value;
    const win = window.open('', '_blank');
    if (!win) { setGenerateState('Popup blocked — allow popups to print.', true); return; }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Tailored resume</title>' +
      '<style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:0 24px;line-height:1.5;color:#222}' +
      'h1,h2,h3{line-height:1.25}code{background:#f2f2f2;padding:1px 5px;border-radius:3px}hr{border:0;border-top:1px solid #ccc}</style>' +
      '</head><body>' + mdToHtml(md) + '</body></html>');
    win.document.close();
    win.focus();
    win.print();
  });
}

function renderResume() {
  checkHandoff();
}

export { initResume, renderResume };
