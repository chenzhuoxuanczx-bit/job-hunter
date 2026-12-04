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
async function callOpenAi(cfg, system, userPrompt, signal) {
  const resp = await fetch(joinUrl(cfg.baseUrl, chatPath(cfg)), {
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

// Single entry point for every tab: dispatches on provider, throws normalized errors.
export async function callLlm(settings, systemPrompt, userPrompt, signal) {
  return settings.provider === 'anthropic'
    ? callAnthropic(settings, systemPrompt, userPrompt, signal)
    : callOpenAi(settings, systemPrompt, userPrompt, signal);
}

// Markdown → safe HTML for print windows: entity-escape first, then structural
// transforms, so model/imported markup can never inject (L022).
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
    if (/^<(h1|h2|h3|ul|ol|hr)/.test(lines[0])) return block;
    return '<p>' + lines.join('<br>') + '</p>';
  });
  return blocks.join('\n');
}
