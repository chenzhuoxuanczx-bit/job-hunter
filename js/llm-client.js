// llm-client.js — shared browser-direct LLM settings and request adapters.
// Both the Resume Modification and Company Report tabs use this so provider
// configuration, key storage and request semantics live in exactly one place.
import { esc } from './storage.js';

export const SETTINGS_KEY = 'job-hunter:llm-settings:demo:v1';
export const PROVIDER_DEFAULTS = {
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-20250514' },
  openai: { baseUrl: 'https://api.openai.com', model: 'gpt-4o-mini' },
  // DeepSeek speaks the OpenAI chat-completions protocol, so it reuses that adapter with Bearer auth.
  // deepseek-chat was retired on 2026-07-24; deepseek-flash is the current default model.
  deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
  // Volcengine Ark is OpenAI-compatible but serves chat under /api/v3 (no /v1 segment);
  // its model field takes an inference endpoint id (ep-...) or a model name, so no default.
  ark: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '' },
};

// Chat-completions path relative to each provider's base URL.
function chatPath(cfg) {
  return cfg.provider === 'ark' ? '/chat/completions' : '/v1/chat/completions';
}

function safeParse(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

export function defaultSettings() {
  return {
    provider: 'anthropic',
    baseUrl: PROVIDER_DEFAULTS.anthropic.baseUrl,
    model: PROVIDER_DEFAULTS.anthropic.model,
    apiKey: '',
  };
}

// Read-time migration: the deepseek-chat alias was retired on the official
// DeepSeek API origin (https://api.deepseek.com, default HTTPS port) on
// 2026-07-24. Normalize saved configs still pinning it without writing to
// localStorage; the next explicit settings save persists deepseek-flash.
// The rewrite is scoped to that exact origin: a custom-compatible gateway,
// proxy, IP, non-default port or other protocol pointed at by baseUrl may
// still serve a model named deepseek-chat, so its configured name is kept.
function normalizeLegacyDeepSeekModel(settings) {
  if (settings.provider === 'deepseek' && settings.model === 'deepseek-chat') {
    try {
      const officialOrigin = new URL(PROVIDER_DEFAULTS.deepseek.baseUrl).origin;
      if (new URL(settings.baseUrl).origin === officialOrigin) {
        return { ...settings, model: 'deepseek-flash' };
      }
    } catch {
      // Unparseable baseUrl: leave settings unchanged, never throw.
    }
  }
  return settings;
}
export function loadLlmSettings() {
  return normalizeLegacyDeepSeekModel(safeParse(localStorage.getItem(SETTINGS_KEY), defaultSettings()));
}
export function saveLlmSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
export function isConfigured(settings) {
  return Boolean(settings && settings.baseUrl && settings.model && settings.apiKey);
}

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
// Provider-side live web search. The browser itself never calls third-party sites —
// the search runs on the provider's servers and citations return in the same response.
// Returns the request contract to use, or null when the provider/model cannot search.
export function webSearchMode(settings) {
  if (!settings) return null;
  if (settings.provider === 'deepseek' && settings.model === 'deepseek-flash') {
    // The deepseek_web_search server tool exists only on the official DeepSeek origin.
    try {
      if (new URL(settings.baseUrl).origin === new URL(PROVIDER_DEFAULTS.deepseek.baseUrl).origin) {
        return 'deepseek-tool';
      }
    } catch { /* unparseable baseUrl: treat as unsupported */ }
    return null;
  }
  // Ark's built-in online-content plugin is enabled per request via web_search_options
  // (the component must also be activated in the Ark console; otherwise the API errors
  // honestly and the existing error path surfaces that message).
  if (settings.provider === 'ark') return 'ark-options';
  return null;
}

// Both providers return citations as url_citation annotations on the choice message;
// Ark nests them under url_citation, DeepSeek may use the same or a flatter shape.
function extractSources(message) {
  const seen = new Set();
  const out = [];
  const annotations = Array.isArray(message?.annotations) ? message.annotations : [];
  for (const a of annotations) {
    const c = a && typeof a === 'object' && a.url_citation && typeof a.url_citation === 'object' ? a.url_citation : a;
    const url = c && typeof c.url === 'string' ? c.url : '';
    if (/^https?:\/\//.test(url) && !seen.has(url)) {
      seen.add(url);
      out.push({ title: typeof c.title === 'string' && c.title.trim() ? c.title : url, url });
    }
  }
  return out;
}
function renderSources(sources) {
  return '**Sources (live web search):**\n' +
    sources.map((s) => '- [' + s.title + '](' + s.url + ')').join('\n');
}

async function callOpenAi(cfg, system, userPrompt, signal, options = {}) {
  const body = {
    model: cfg.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userPrompt }],
  };
  if (options.webSearch) {
    const mode = webSearchMode(cfg);
    if (mode === 'deepseek-tool') body.tools = [{ type: 'deepseek_web_search' }];
    else if (mode === 'ark-options') body.web_search_options = {};
  }
  const resp = await fetch(joinUrl(cfg.baseUrl, chatPath(cfg)), {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
    body: JSON.stringify(body),
    signal,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || ('OpenAI-compatible API error ' + resp.status));
  const message = data?.choices?.[0]?.message;
  const text = message?.content || '';
  if (!text) throw new Error('The API returned an empty choice');
  const sources = extractSources(message);
  return sources.length ? text + '\n\n' + renderSources(sources) : text;
}

// Single entry point for every tab: dispatches on provider, throws normalized errors.
// options.webSearch enables provider-side live search for adapters that support it.
export async function callLlm(settings, systemPrompt, userPrompt, signal, options = {}) {
  return settings.provider === 'anthropic'
    ? callAnthropic(settings, systemPrompt, userPrompt, signal)
    : callOpenAi(settings, systemPrompt, userPrompt, signal, options);
}

// GFM pipe table: a header row, a |---| separator and body rows, all in one block.
// Cell content is already entity-escaped at this point, so only structural markup is added.
function tableBlock(lines) {
  if (lines.length < 2) return null;
  const isRow = (l) => /^\s*\|.*\|\s*$/.test(l);
  if (!lines.every(isRow)) return null;
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const sep = cells(lines[1]);
  if (!sep.length || !sep.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, '')))) return null;
  const head = cells(lines[0]);
  const body = lines.slice(2);
  const thead = '<thead><tr>' + head.map((c) => '<th>' + c + '</th>').join('') + '</tr></thead>';
  const tbody = '<tbody>' + body.map((l) =>
    '<tr>' + cells(l).map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody>';
  return '<table>' + thead + tbody + '</table>';
}

// Markdown → safe HTML for report views and print windows: entity-escape first, then
// structural transforms, so model/imported markup can never inject (L022).
export function mdToHtml(md) {
  let html = esc(md || '');
  html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/^---+$/gm, '<hr>');
  const blocks = html.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^[-*] /.test(l))) {
      return '<ul>' + lines.map((l) => '<li>' + l.replace(/^[-*] /, '') + '</li>').join('') + '</ul>';
    }
    if (lines.every((l) => /^\d+\. /.test(l))) {
      return '<ol>' + lines.map((l) => '<li>' + l.replace(/^\d+\. /, '') + '</li>').join('') + '</ol>';
    }
    if (lines.every((l) => /^&gt;\s?/.test(l))) {
      const inner = lines.map((l) => l.replace(/^&gt;\s?/, '')).join('<br>');
      return '<blockquote><p>' + inner + '</p></blockquote>';
    }
    const table = tableBlock(lines);
    if (table) return table;
    if (/^<(h1|h2|h3|ul|ol|hr|blockquote|table)/.test(lines[0])) return block;
    return '<p>' + lines.join('<br>') + '</p>';
  });
  return blocks.join('\n');
}
