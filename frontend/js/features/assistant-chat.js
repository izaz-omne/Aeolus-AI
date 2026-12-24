/**
 * Step F4: Site-Aware Assistant Chat (POST /api/v1/chat/stream) + RAG Docs Search (GET /api/v1/docs/search).
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoints (snake_case):
 * - POST /api/v1/chat/stream  ({ messages, site_id? } -> SSE thinking/token/error/[DONE])
 * - GET /api/v1/docs/search   (?q=&limit=4 -> { query, count, results: [{ source, content, score }] })
 */

import { sayAi } from '../wording.js';
import { Api, formatHttpError } from '../api.js';
import { mountTrace } from './agent-trace.js';
import { candidatesHtml, showCandidateMarkers, clearCandidateMarkers } from './site-candidates.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGES = 50;
const MAX_CHARS = 8000;
const STREAM_CHAR_MS = 14;
const STREAM_ACCEL_DIVISOR = 150;
const STREAM_MAX_DISPLAY_MS = 12000;
const STREAM_RENDER_MS = 50;
const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function parseRetryAfterHeader(headers) {
  const raw = headers?.get?.('Retry-After');
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** Validate UUID string for backend site IDs. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/**
 * Build a validated ChatIn payload for POST /api/v1/chat/stream.
 * - Caps each message at 8000 chars and the array at 50 messages.
 * - Includes snake_case `site_id` only when a valid backend UUID is provided.
 */
export function buildChatPayload(history, userText, siteId = null) {
  const trimmed = String(userText ?? '').trim().slice(0, MAX_CHARS);
  if (!trimmed) return null;

  const cleanHistory = Array.isArray(history)
    ? history
      .filter((msg) => msg && (msg.role === 'user' || msg.role === 'assistant'))
      .map((msg) => ({
        role: msg.role,
        content: String(msg.content ?? '').trim().slice(0, MAX_CHARS),
      }))
      .filter((msg) => msg.content.length > 0)
    : [];

  const messages = [...cleanHistory, { role: 'user', content: trimmed }].slice(-MAX_MESSAGES);
  const payload = { messages };
  if (isUuid(siteId)) {
    payload.site_id = siteId.trim();
  }
  return payload;
}

/**
 * Parse buffered SSE text into typed events and any trailing incomplete block.
 * Supports CRLF normalization, `thinking`, `token`, `error`, and `data: [DONE]`.
 */
export function parseSseBuffer(buffer, flushRemainder = false) {
  const normalized = String(buffer ?? '').replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = flushRemainder ? '' : (blocks.pop() ?? '');
  const events = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    for (const rawLine of block.split('\n')) {
      const line = rawLine.trimEnd();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trimStart();
      if (!payload) continue;
      if (payload === '[DONE]') {
        events.push({ type: 'done' });
        return { events, rest };
      }
      let evt;
      try {
        evt = JSON.parse(payload);
      } catch {
        continue;
      }
      if (!evt || typeof evt !== 'object') continue;
      if (evt.type === 'thinking') {
        events.push({ type: 'thinking', text: typeof evt.text === 'string' ? evt.text : '' });
      } else if (evt.type === 'token') {
        if (typeof evt.text === 'string' && evt.text) {
          events.push({ type: 'token', text: evt.text });
        }
      } else if (evt.type === 'error') {
        events.push({
          type: 'error',
          text: (typeof evt.text === 'string' && evt.text.trim()) || 'An unexpected error occurred while streaming.',
        });
      } else if ((evt.type === 'site_action' || evt.type === 'ui_action')
        && evt.action && typeof evt.action === 'object' && !Array.isArray(evt.action)) {
        // for the app: a site the assistant created / a delete proposal / a dashboard change
        events.push({ type: evt.type, action: evt.action });
      } else if (evt.type === 'agent' && typeof evt.event === 'string') {
        // progress of the agent team, drawn by agent-trace.js
        events.push(evt);
      }
    }
  }

  return { events, rest };
}

/**
 * Extract cited markdown documentation filenames (e.g. `05_data_notes_and_caveats.md`)
 * from an assistant reply while ignoring external URLs and deduplicating in order.
 */
export function extractDocSources(text) {
  const raw = String(text ?? '');
  if (!raw) return [];
  const withoutUrls = raw.replace(/https?:\/\/[^\s)\]>]+/gi, ' ');
  const pattern = /(?:^|[\s`(*\[:"'])(?:rag_docs\/)?([A-Za-z0-9][A-Za-z0-9_-]*\.md)(?=$|[\s`)*\]:,;."'!?'\/])/g;
  const seen = new Set();
  const sources = [];
  let match;
  while ((match = pattern.exec(withoutUrls)) !== null) {
    const filename = match[1];
    const key = filename.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      sources.push(filename);
    }
  }
  return sources;
}

/** Convert a RAG source filename (e.g. `05_data_notes_and_caveats.md`) into a readable search query. */
export function sourceToSearchQuery(filename) {
  return String(filename ?? '')
    .trim()
    .replace(/^rag_docs\//i, '')
    .replace(/\.md$/i, '')
    .replace(/^\d+[_-]+/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

/** Format a cosine similarity score (0..1) cleanly. */
export function formatSimilarityScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return '—';
  return score.toFixed(2);
}

/** Classify an HTTP failure, SSE error, or ApiError from chat streaming into a UI descriptor. */
export function classifyChatError({ status = 0, code = '', body = null, headers = null, err = null } = {}) {
  const effectiveStatus = status || err?.status || 0;
  const effectiveCode = code || err?.code || body?.error?.code || '';
  const retryAfter = parseRetryAfterHeader(headers) ?? err?.retryAfter ?? null;

  if (effectiveStatus === 401 || err?.isAuthError) {
    return {
      kind: 'auth',
      title: 'Sign-in required',
      message: 'Your session has expired. Please sign in again to continue.',
      retryAfter,
      canRetry: false,
      canRetryWithoutSite: false,
      requiresSignIn: true,
    };
  }

  if (effectiveStatus === 404 || err?.isNotFound) {
    return {
      kind: 'not_found',
      title: 'Site not found',
      message: body?.error?.message || err?.friendlyMessage || 'The selected site was not found on the server.',
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: true,
      requiresSignIn: false,
    };
  }

  if (effectiveStatus === 422) {
    return {
      kind: 'validation',
      title: 'Invalid request',
      message: formatHttpError(422, body, headers, 'chat'),
      retryAfter,
      canRetry: false,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  if (effectiveStatus === 429 || err?.isRateLimited) {
    const waitNote = retryAfter ? ` Please wait ${retryAfter}s and retry.` : ' Please wait a moment and retry.';
    return {
      kind: 'rate_limited',
      title: 'Rate limit reached (20/min)',
      message: `Too many assistant requests.${waitNote}`,
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  if (effectiveStatus === 503 || effectiveCode === 'CHAT_UNAVAILABLE') {
    return {
      kind: 'unavailable',
      title: 'AI assistant unavailable',
      message:
        body?.error?.message
        || 'AI chat is temporarily unavailable (503). Site overview, wind resource, and yield tabs remain available.',
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  if (effectiveStatus === 502 || effectiveStatus === 504) {
    return {
      kind: 'waking',
      title: 'Server waking up',
      message: 'The backend is waking up or temporarily unreachable. Please wait a moment and retry.',
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      title: 'Request timed out',
      message: err.friendlyMessage || 'The server took too long while waking up. Please try again.',
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  if (err?.isNetworkError) {
    return {
      kind: 'network',
      title: 'Connection error',
      message: err.friendlyMessage || 'Can’t reach the AI server. Check your connection or backend status.',
      retryAfter,
      canRetry: true,
      canRetryWithoutSite: false,
      requiresSignIn: false,
    };
  }

  return {
    kind: 'error',
    title: 'Assistant error',
    message:
      effectiveStatus
        ? formatHttpError(effectiveStatus, body, headers, 'chat')
        : (err?.friendlyMessage || err?.message || 'An unexpected error occurred.'),
    retryAfter,
    canRetry: true,
    canRetryWithoutSite: false,
    requiresSignIn: false,
  };
}

/** Classify an error from GET /api/v1/docs/search into a UI descriptor. */
export function classifyDocsError(err) {
  const status = err?.status ?? 0;
  const code = err?.code ?? '';
  const retryAfter = err?.retryAfter ?? null;

  if (err?.isAuthError || status === 401) {
    return {
      kind: 'auth',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again.',
      retryAfter,
    };
  }
  if (status === 503 || code === 'RAG_UNAVAILABLE') {
    return {
      kind: 'rag_unavailable',
      message: 'Documentation search unavailable (RAG service / GEMINI_API_KEY not configured). Chat and other tabs remain available.',
      retryAfter,
    };
  }
  if (status === 422) {
    return {
      kind: 'validation',
      message: err?.friendlyMessage || 'Enter a search query (1–500 characters).',
      retryAfter,
    };
  }
  if (err?.isRateLimited || status === 429) {
    return {
      kind: 'rate_limited',
      message: err?.friendlyMessage || 'Too many requests. Please wait a moment and try again.',
      retryAfter,
    };
  }
  if (status === 502 || status === 504 || err?.isTimeout) {
    return {
      kind: 'waking',
      message: err?.friendlyMessage || 'Server is waking up or temporarily unreachable. Please try again.',
      retryAfter,
    };
  }
  return {
    kind: 'error',
    message: err?.friendlyMessage || err?.message || 'Unable to search documentation right now.',
    retryAfter,
  };
}

function injectF4Styles() {
  if (document.getElementById('aeolus-f4-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f4-styles';
  style.textContent = `
    .f4-site-bar{
      display:flex;flex:0 0 auto;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;
      padding:8px 12px;border-bottom:1px solid var(--line);background:var(--panel);
    }
    .f4-site-pill{
      display:flex;align-items:center;gap:7px;min-width:0;flex:1;
      font-size:11.5px;color:var(--text2);
    }
    .f4-site-dot{
      width:7px;height:7px;border-radius:50%;flex:none;background:var(--muted);
    }
    .f4-site-dot.is-live{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent)}
    .f4-site-dot.is-sync{background:var(--warn)}
    .f4-site-name{
      min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      color:var(--text);font-weight:500;
    }
    .f4-site-tag{
      flex:none;font-size:10px;padding:1px 6px;border-radius:999px;
      border:1px solid var(--line2);background:var(--panel2);color:var(--muted);
    }
    .f4-site-tag.is-warn{
      color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,transparent);
      background:color-mix(in srgb,var(--warn) 10%,transparent);
    }
    .f4-bar-actions{display:flex;align-items:center;gap:5px;flex:none}
    .f4-bar-btn{
      display:inline-flex;align-items:center;gap:4px;padding:4px 8px;
      border:1px solid var(--line2);border-radius:6px;background:var(--panel2);
      color:var(--text2);font-size:11px;cursor:pointer;line-height:1.2;
    }
    .f4-bar-btn:hover{border-color:var(--accent);color:var(--text)}
    .f4-bar-btn[aria-expanded="true"]{
      border-color:var(--accent);color:var(--text);
      background:color-mix(in srgb,var(--accent) 12%,var(--panel2));
    }
    .f4-bar-btn svg.lucide{width:13px;height:13px}

    .f4-docs-drawer{
      flex:0 0 auto;display:flex;flex-direction:column;gap:8px;
      max-height:46%;overflow-y:auto;padding:10px 12px;
      border-bottom:1px solid var(--line);background:var(--bg2);
    }
    .f4-docs-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .f4-docs-head strong{font-size:12px;font-weight:600;color:var(--text)}
    .f4-docs-head span{font-size:10.5px;color:var(--muted)}
    .f4-docs-close{
      width:22px;height:22px;display:grid;place-items:center;border:1px solid transparent;
      border-radius:5px;background:none;color:var(--muted);cursor:pointer;
    }
    .f4-docs-close:hover{border-color:var(--line2);color:var(--text)}
    .f4-docs-form{display:flex;gap:6px;align-items:center}
    .f4-docs-form .input{flex:1;min-width:0;font-size:12px;padding:6px 8px}
    #rightPanel .f4-docs-form .btn.primary,
    #rightPanel .f4-err-acts .btn.primary{
      background:var(--accent);
      border-color:var(--accent);
      color:#04110f;
      font-weight:600;
    }
    #rightPanel .f4-docs-form .btn.primary:hover:not(:disabled),
    #rightPanel .f4-err-acts .btn.primary:hover:not(:disabled){
      background:var(--accent2);
      border-color:var(--accent2);
      color:#04110f;
    }
    [data-theme="light"] #rightPanel .f4-docs-form .btn.primary,
    [data-theme="light"] #rightPanel .f4-err-acts .btn.primary,
    [data-theme="light"] #rightPanel .f4-docs-form .btn.primary:hover:not(:disabled),
    [data-theme="light"] #rightPanel .f4-err-acts .btn.primary:hover:not(:disabled){
      color:#ffffff;
    }
    #rightPanel .f4-docs-form .btn.primary:disabled,
    #rightPanel .f4-err-acts .btn.primary:disabled{
      opacity:.55;
      cursor:not-allowed;
    }
    .f4-docs-chips{display:flex;flex-wrap:wrap;gap:5px}
    .f4-docs-chip{
      border:1px solid var(--line2);background:var(--panel);color:var(--text2);
      border-radius:12px;padding:3px 8px;font-size:11px;cursor:pointer;
    }
    .f4-docs-chip:hover{border-color:var(--accent);color:var(--text)}
    .f4-docs-results{display:flex;flex-direction:column;gap:7px}
    .f4-docs-status{
      display:flex;align-items:flex-start;gap:7px;padding:8px 9px;border-radius:6px;
      border:1px solid var(--line2);background:var(--panel);font-size:11.5px;
      color:var(--text2);line-height:1.45;
    }
    .f4-docs-status.is-warn{
      border-color:color-mix(in srgb,var(--warn) 45%,transparent);
      background:color-mix(in srgb,var(--warn) 8%,var(--panel));
    }
    .f4-docs-status.is-err{
      border-color:color-mix(in srgb,var(--danger) 45%,transparent);
      background:color-mix(in srgb,var(--danger) 8%,var(--panel));
    }
    .f4-doc-card{
      border:1px solid var(--line2);border-radius:7px;background:var(--panel);
      padding:8px 9px;display:flex;flex-direction:column;gap:6px;
    }
    .f4-doc-card.is-cited{
      border-color:var(--accent);
      box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 25%,transparent);
    }
    .f4-doc-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .f4-doc-src{font-family:var(--mono);font-size:11px;color:var(--accent);font-weight:500;word-break:break-all}
    .f4-doc-badges{display:flex;align-items:center;gap:4px;flex:none}
    .f4-doc-score{
      font-family:var(--mono);font-size:10.5px;padding:1px 6px;border-radius:4px;
      border:1px solid var(--line2);background:var(--panel2);color:var(--text2);
    }
    .f4-doc-cited{
      font-size:10px;font-weight:600;padding:1px 5px;border-radius:4px;
      background:var(--accent-weak);color:var(--accent);text-transform:uppercase;letter-spacing:.03em;
    }
    .f4-doc-body{
      font-size:11.5px;line-height:1.45;color:var(--text2);
      max-height:140px;overflow-y:auto;overflow-wrap:anywhere;
    }
    .f4-doc-body>:first-child{margin-top:0}
    .f4-doc-body>:last-child{margin-bottom:0}
    .f4-doc-body :is(p,ul,ol){margin:4px 0}
    .f4-doc-body :is(ul,ol){padding-left:16px}
    .f4-doc-body code{font-family:var(--mono);font-size:11px}
    .f4-doc-foot{display:flex;justify-content:flex-end}
    .f4-doc-ask{
      border:1px solid var(--line2);background:var(--panel2);color:var(--text2);
      border-radius:5px;padding:3px 7px;font-size:10.5px;cursor:pointer;
    }
    .f4-doc-ask:hover{border-color:var(--accent);color:var(--text)}

    .f4-sources{
      display:flex;flex-wrap:wrap;align-items:center;gap:5px;
      margin-top:2px;font-size:11px;color:var(--muted);
    }
    .f4-sources-lbl{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--muted)}
    .f4-sources-lbl svg.lucide{width:12px;height:12px}
    .f4-source-chip{
      display:inline-flex;align-items:center;gap:4px;
      padding:2px 7px;border-radius:12px;border:1px solid var(--line2);
      background:var(--panel);color:var(--accent);font-family:var(--mono);
      font-size:10.5px;cursor:pointer;
    }
    .f4-source-chip:hover{
      border-color:var(--accent);
      background:color-mix(in srgb,var(--accent) 10%,var(--panel));
    }

    .f4-err-card{display:flex;flex-direction:column;gap:6px}
    .f4-err-title{display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px;color:var(--danger)}
    .f4-err-card.is-warn .f4-err-title{color:var(--warn)}
    .f4-err-msg{font-size:12px;line-height:1.45;color:var(--text2)}
    .f4-err-countdown{font-family:var(--mono);font-size:11px;color:var(--warn)}
    .f4-err-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}

    .f4-context-divider{
      align-self:center;font-size:10.5px;color:var(--muted);
      padding:2px 9px;border-radius:999px;border:1px solid var(--line);
      background:var(--panel);text-align:center;
    }
    .f4-disclaimer-strip{
      flex:0 0 auto;display:flex;align-items:center;gap:6px;
      padding:5px 12px;border-top:1px solid var(--line);
      background:var(--panel);font-size:10.5px;color:var(--muted);
    }
    .f4-disclaimer-strip svg.lucide{width:12px;height:12px;color:var(--accent);flex:none}
    .f4-spin{animation:f4-spin 1s linear infinite}
    @keyframes f4-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
  `;
  document.head.appendChild(style);
}

function mountF4Features() {
  const store = window.store;
  const app = window.app;
  if (!store || !app || !app.assistant?.setSignedInHandler) return;

  injectF4Styles();

  const log = document.getElementById('aiLog');
  const input = document.getElementById('aiIn');
  const sendButton = document.getElementById('aiSendBtn');
  const stopButton = document.getElementById('aiStopBtn');
  const subtitle = document.getElementById('aiSubtitle');
  const siteBar = document.getElementById('aiSiteContextBar');
  const docsDrawer = document.getElementById('aiDocsDrawer');
  const disclaimerStrip = document.getElementById('aiDisclaimerStrip');

  if (!log || !input || !sendButton || !stopButton || !siteBar || !docsDrawer || !disclaimerStrip) return;

  const chatHistory = [];
  let activeTurn = null; // { controller, setWakingNote? }
  let docsAbort = null;
  let docsOpen = false;
  let docsState = { status: 'idle', query: '', data: null, error: null, highlightedSource: '' };
  let activeTimers = new Set();
  let lastDividerKey = '';

  const refreshIcons = () => {
    try {
      window.lucide?.createIcons?.();
    } catch {
      /* ignore icon refresh errors */
    }
  };

  const openSignInPopover = () => {
    const menu = document.getElementById('settingsMenu');
    if (!menu) return;
    try {
      menu.showPopover?.();
    } catch {
      /* popover may already be open or unsupported */
    }
    document.getElementById('loginEmail')?.focus();
  };

  const resolveRemoteSiteId = (site) => {
    if (!site || site.isSample) return null;
    const mapped = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(mapped)) return mapped.trim();
    return isUuid(site.id) ? site.id.trim() : null;
  };

  const clearTimers = () => {
    for (const id of activeTimers) clearInterval(id);
    activeTimers.clear();
  };

  const renderMarkdown = (el, text) => {
    text = sayAi(text);
    if (!window.marked || !window.DOMPurify) {
      el.style.whiteSpace = 'pre-wrap';
      el.textContent = text;
      return;
    }
    el.innerHTML = window.DOMPurify.sanitize(window.marked.parse(text), {
      FORBID_TAGS: ['img', 'style', 'form', 'input', 'script', 'iframe'],
    });
    el.querySelectorAll('a').forEach((a) => {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });
    if (window.katex) {
      el.querySelectorAll('.ai-math').forEach((m) => {
        window.katex.render(m.textContent, m, {
          displayMode: m.dataset.display === 'true',
          throwOnError: false,
        });
      });
    }
  };

  const setStreamingUi = (active) => {
    input.disabled = active;
    sendButton.disabled = active;
    stopButton.hidden = !active;
  };

  const renderDisclaimerStrip = () => {
    const show = Api.signedIn;
    disclaimerStrip.hidden = !show;
    if (!show) return;
    disclaimerStrip.innerHTML = `<i data-lucide="info"></i><span>Screening assistant · ${escapeHtml(DEFAULT_DISCLAIMER)}</span>`;
    refreshIcons();
  };

  const renderSiteBar = () => {
    if (!Api.signedIn) {
      siteBar.hidden = true;
      return;
    }
    siteBar.hidden = false;
    const site = store.site();
    const remoteId = resolveRemoteSiteId(site);
    const isPending = !!(site && app.siteSync?.isPending?.(site.id));
    const hasRegionWarn = !!(site?.warnings?.some?.((w) => w?.code === 'OUTSIDE_STUDY_REGION'));

    let dotClass = 'f4-site-dot';
    let label = 'No saved site (general Q&A)';
    const tags = [];

    if (remoteId && site) {
      dotClass += isPending ? ' is-sync' : ' is-live';
      label = site.name || 'Saved site';
      if (isPending) tags.push('<span class="f4-site-tag">Syncing…</span>');
      if (hasRegionWarn) tags.push('<span class="f4-site-tag is-warn">Outside region</span>');
    } else if (site && !site.isSample) {
      dotClass += ' is-sync';
      label = `${site.name || 'Site'} (saving…)`;
    }

    siteBar.innerHTML = `
      <div class="f4-site-pill" title="${escapeHtml(label)}">
        <span class="${dotClass}" aria-hidden="true"></span>
        <span class="f4-site-name">${escapeHtml(label)}</span>
        ${tags.join('')}
      </div>
      <div class="f4-bar-actions">
        <button type="button" class="f4-bar-btn" id="f4DocsToggle" aria-expanded="${docsOpen ? 'true' : 'false'}" aria-controls="aiDocsDrawer" title="Search methodology &amp; caveat docs">
          <i data-lucide="book-open"></i><span>Docs</span>
        </button>
        <button type="button" class="f4-bar-btn" id="f4ClearChat" title="Clear conversation">
          <i data-lucide="rotate-ccw"></i><span>Clear</span>
        </button>
      </div>
    `;

    siteBar.querySelector('#f4DocsToggle')?.addEventListener('click', () => {
      docsOpen = !docsOpen;
      renderSiteBar();
      renderDocsDrawer();
      if (docsOpen) docsDrawer.querySelector('#f4DocsInput')?.focus();
    });

    siteBar.querySelector('#f4ClearChat')?.addEventListener('click', () => {
      activeTurn?.controller?.abort();
      clearTimers();
      chatHistory.length = 0;
      lastDividerKey = '';
      log.replaceChildren();
      renderWelcome();
    });

    refreshIcons();
  };

  const renderDocsDrawer = () => {
    if (!Api.signedIn || !docsOpen) {
      docsDrawer.hidden = true;
      return;
    }
    docsDrawer.hidden = false;

    const queryVal = docsState.query || '';
    let contentHtml = '';

    if (docsState.status === 'idle') {
      contentHtml = `
        <div class="f4-docs-status">
          <i data-lucide="search"></i>
          <div>Search the AEOLUS methodology and data caveat docs, or pick a topic below.</div>
        </div>
        <div class="f4-docs-chips">
          ${['data caveats', 'AI correction', 'physics Weibull AEP', 'Sirajganj extrapolating']
            .map((q) => `<button type="button" class="f4-docs-chip" data-doc-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
            .join('')}
        </div>
      `;
    } else if (docsState.status === 'loading') {
      const msg = Api.isWaking
        ? 'Server is waking up — documentation search may take up to 2 minutes…'
        : `Searching documentation for “${escapeHtml(queryVal)}”…`;
      contentHtml = `
        <div class="f4-docs-status">
          <i data-lucide="loader-circle" class="f4-spin"></i>
          <div>${msg}</div>
        </div>
      `;
    } else if (docsState.status === 'error' && docsState.error) {
      const err = docsState.error;
      const cls = err.kind === 'rag_unavailable' || err.kind === 'auth' ? 'is-warn' : 'is-err';
      const actionBtn = err.kind === 'auth'
        ? '<button type="button" class="btn sm" id="f4DocsSignIn">Sign in</button>'
        : err.kind !== 'rag_unavailable'
          ? '<button type="button" class="btn sm" id="f4DocsRetry">Retry</button>'
          : '';
      contentHtml = `
        <div class="f4-docs-status ${cls}">
          <i data-lucide="triangle-alert"></i>
          <div style="flex:1">
            <div>${escapeHtml(err.message)}</div>
            ${actionBtn ? `<div style="margin-top:6px">${actionBtn}</div>` : ''}
          </div>
        </div>
      `;
    } else if (docsState.status === 'ok' && docsState.data) {
      const results = Array.isArray(docsState.data.results) ? docsState.data.results : [];
      if (!results.length) {
        contentHtml = `
          <div class="f4-docs-status">
            <i data-lucide="file-search"></i>
            <div>No matching documentation chunks found for “${escapeHtml(queryVal)}”. (Document embeddings may not be ingested yet.)</div>
          </div>
        `;
      } else {
        contentHtml = `<div class="f4-docs-results">${results.map((r, idx) => {
          const isCited = docsState.highlightedSource
            && String(r.source || '').toLowerCase() === docsState.highlightedSource.toLowerCase();
          return `
            <article class="f4-doc-card ${isCited ? 'is-cited' : ''}" data-doc-idx="${idx}">
              <div class="f4-doc-head">
                <span class="f4-doc-src">${escapeHtml(r.source || 'Unknown source')}</span>
                <span class="f4-doc-badges">
                  ${isCited ? '<span class="f4-doc-cited">Cited</span>' : ''}
                  <span class="f4-doc-score">Score ${escapeHtml(formatSimilarityScore(r.score))}</span>
                </span>
              </div>
              <div class="f4-doc-body" data-doc-body="${idx}"></div>
              <div class="f4-doc-foot">
                <button type="button" class="f4-doc-ask" data-ask-source="${escapeHtml(r.source || '')}">Ask in chat</button>
              </div>
            </article>
          `;
        }).join('')}</div>`;
      }
    }

    docsDrawer.innerHTML = `
      <div class="f4-docs-head">
        <div><strong>Methodology &amp; Docs</strong> <span>RAG search</span></div>
        <button type="button" class="f4-docs-close" id="f4DocsClose" aria-label="Close documentation search" title="Close"><i data-lucide="x"></i></button>
      </div>
      <form class="f4-docs-form" id="f4DocsForm">
        <input class="input" id="f4DocsInput" type="search" maxlength="500" placeholder="Search methodology, caveats, AI model…" value="${escapeHtml(queryVal)}" aria-label="Search methodology documentation">
        <button type="submit" class="btn sm primary">Search</button>
      </form>
      ${contentHtml}
    `;

    if (docsState.status === 'ok' && Array.isArray(docsState.data?.results)) {
      docsState.data.results.forEach((r, idx) => {
        const bodyEl = docsDrawer.querySelector(`[data-doc-body="${idx}"]`);
        if (bodyEl) renderMarkdown(bodyEl, String(r.content || ''));
      });
    }

    docsDrawer.querySelector('#f4DocsClose')?.addEventListener('click', () => {
      docsOpen = false;
      renderSiteBar();
      renderDocsDrawer();
    });

    docsDrawer.querySelector('#f4DocsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = docsDrawer.querySelector('#f4DocsInput')?.value?.trim() || '';
      if (q) searchDocs(q, '');
    });

    docsDrawer.querySelectorAll('[data-doc-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.docQ || '';
        if (q) searchDocs(q, '');
      });
    });

    docsDrawer.querySelector('#f4DocsSignIn')?.addEventListener('click', openSignInPopover);
    docsDrawer.querySelector('#f4DocsRetry')?.addEventListener('click', () => {
      if (docsState.query) searchDocs(docsState.query, docsState.highlightedSource);
    });

    docsDrawer.querySelectorAll('[data-ask-source]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const src = btn.dataset.askSource;
        if (!src || activeTurn) return;
        docsOpen = false;
        renderSiteBar();
        renderDocsDrawer();
        ask(`Explain the key points from ${src} relevant to this site.`);
      });
    });

    refreshIcons();
  };

  async function searchDocs(rawQuery, highlightedSource = '') {
    const q = String(rawQuery ?? '').trim().slice(0, 500);
    if (!q) return;

    docsOpen = true;
    renderSiteBar();

    docsAbort?.abort();
    const controller = new AbortController();
    docsAbort = controller;

    docsState = { status: 'loading', query: q, data: null, error: null, highlightedSource };
    renderDocsDrawer();

    try {
      const data = await Api.get(`/docs/search?q=${encodeURIComponent(q)}&limit=4`, {
        signal: controller.signal,
        context: 'docs',
      });
      if (docsAbort !== controller || controller.signal.aborted) return;
      docsState = { status: 'ok', query: q, data, error: null, highlightedSource };
      renderDocsDrawer();
    } catch (err) {
      if (err?.name === 'AbortError' || docsAbort !== controller) return;
      docsState = {
        status: 'error',
        query: q,
        data: null,
        error: classifyDocsError(err),
        highlightedSource,
      };
      renderDocsDrawer();
    }
  }

  const openSourceInDrawer = (filename) => {
    const query = sourceToSearchQuery(filename) || filename;
    searchDocs(query, filename);
  };

  const appendSourceChips = (msgEl, replyText) => {
    if (!msgEl?.isConnected) return;
    const sources = extractDocSources(replyText);
    if (!sources.length) return;
    msgEl.querySelector('.f4-sources')?.remove();
    const wrap = document.createElement('div');
    wrap.className = 'f4-sources';
    wrap.innerHTML = `<span class="f4-sources-lbl"><i data-lucide="file-text"></i>Sources:</span>`;
    sources.forEach((src) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'f4-source-chip';
      chip.title = `Search ${src} in methodology docs`;
      chip.textContent = src;
      chip.addEventListener('click', () => openSourceInDrawer(src));
      wrap.appendChild(chip);
    });
    msgEl.appendChild(wrap);
    refreshIcons();
  };

  const renderWelcome = () => {
    if (!Api.signedIn) return;
    const site = store.site();
    const remoteId = resolveRemoteSiteId(site);
    const siteName = remoteId && site?.name ? site.name : null;
    lastDividerKey = remoteId || 'none';

    const el = document.createElement('div');
    el.className = 'ai-msg bot';
    const bubble = document.createElement('div');
    bubble.className = 'ai-bubble llm';

    const intro = `Hi, I’m the **AEOLUS AI assistant**. Ask me anything: my main agent picks the right specialist for wind, energy, finance, site design, documentation or the dashboard, and you can watch it work.${siteName ? `\n\nActive site: **${siteName}**` : ''}`;
    renderMarkdown(bubble, intro);
    el.appendChild(bubble);

    const chips = [
      'Create the best site for 60 MW',
      siteName ? `Is ${siteName} profitable, and how much energy does it make?` : 'Rank all 10 Bangladesh sites',
      'How accurate is AEOLUS?',
    ];

    const chipRow = document.createElement('div');
    chipRow.className = 'ai-chips';
    chips.forEach((text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = text;
      btn.addEventListener('click', () => ask(text));
      chipRow.appendChild(btn);
    });
    el.appendChild(chipRow);

    log.replaceChildren(el);
    log.scrollTop = log.scrollHeight;
    refreshIcons();
  };

  const renderErrorInsideBubble = (msgEl, bubble, errInfo, originalText, partialReply = '') => {
    if (!bubble.isConnected) return;
    bubble.classList.remove('is-thinking');
    bubble.classList.add('is-error');
    if (!partialReply) bubble.classList.add('is-empty');

    const card = document.createElement('div');
    card.className = `f4-err-card ${errInfo.kind === 'auth' || errInfo.kind === 'rate_limited' ? 'is-warn' : ''}`;
    card.innerHTML = `
      <div class="f4-err-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(errInfo.title)}</span></div>
      <div class="f4-err-msg">${escapeHtml(errInfo.message)}</div>
    `;

    let countdownEl = null;
    let countdownTimer = null;
    let retryBtn = null;
    if (errInfo.kind === 'rate_limited' && errInfo.retryAfter) {
      let remaining = errInfo.retryAfter;
      countdownEl = document.createElement('div');
      countdownEl.className = 'f4-err-countdown';
      countdownEl.textContent = `Retry available in ${remaining}s`;
      card.appendChild(countdownEl);
      countdownTimer = setInterval(() => {
        if (!countdownEl.isConnected) {
          clearInterval(countdownTimer);
          activeTimers.delete(countdownTimer);
          return;
        }
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(countdownTimer);
          activeTimers.delete(countdownTimer);
          countdownEl.textContent = 'You can retry now.';
          if (retryBtn) retryBtn.disabled = false;
        } else {
          countdownEl.textContent = `Retry available in ${remaining}s`;
        }
      }, 1000);
      activeTimers.add(countdownTimer);
    }

    const acts = document.createElement('div');
    acts.className = 'f4-err-acts';

    if (errInfo.requiresSignIn) {
      const signInBtn = document.createElement('button');
      signInBtn.type = 'button';
      signInBtn.className = 'btn sm primary';
      signInBtn.textContent = 'Sign in';
      signInBtn.addEventListener('click', openSignInPopover);
      acts.appendChild(signInBtn);
    }

    if (errInfo.canRetryWithoutSite) {
      const noSiteBtn = document.createElement('button');
      noSiteBtn.type = 'button';
      noSiteBtn.className = 'btn sm';
      noSiteBtn.textContent = 'Retry without site context';
      noSiteBtn.addEventListener('click', () => {
        if (!activeTurn) ask(originalText, { omitSiteId: true });
      });
      acts.appendChild(noSiteBtn);
    }

    if (errInfo.canRetry) {
      retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn sm';
      retryBtn.innerHTML = '<i data-lucide="refresh-cw"></i><span>Retry</span>';
      if (errInfo.kind === 'rate_limited' && errInfo.retryAfter > 0) {
        retryBtn.disabled = true;
      }
      retryBtn.addEventListener('click', () => {
        if (!activeTurn) ask(originalText);
      });
      acts.appendChild(retryBtn);
    }

    if (acts.children.length) card.appendChild(acts);

    if (partialReply) {
      renderMarkdown(bubble, partialReply);
      const sep = document.createElement('hr');
      bubble.appendChild(sep);
      bubble.appendChild(card);
    } else {
      bubble.replaceChildren(card);
    }

    if (partialReply) appendSourceChips(msgEl, partialReply);
    refreshIcons();
  };

  /** "Copy" under a finished answer (the Markdown text, as the model wrote it). */
  const appendCopyButton = (bubble, text) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'f4-bar-btn';
    btn.style.alignSelf = 'flex-start';
    btn.innerHTML = '<i data-lucide="copy"></i><span>Copy</span>';
    btn.addEventListener('click', async () => {
      const label = btn.querySelector('span');
      try {
        await navigator.clipboard.writeText(text);
        label.textContent = 'Copied';
      } catch {
        label.textContent = 'Copy failed';
      }
      setTimeout(() => { label.textContent = 'Copy'; }, 1500);
    });
    bubble.after(btn);
    refreshIcons();
  };

  async function ask(rawText, options = {}) {
    const cleanText = String(rawText ?? '').trim().slice(0, MAX_CHARS);
    if (!cleanText || activeTurn || !Api.signedIn) return;

    const site = store.site();
    const siteId = options.omitSiteId ? null : resolveRemoteSiteId(site);
    const payload = buildChatPayload(chatHistory, cleanText, siteId);
    if (!payload) return;
    const dashboard = app.commands?.dashboardState?.();
    if (dashboard) payload.dashboard = dashboard;

    const controller = new AbortController();
    const turn = { controller, headerReceived: false };
    activeTurn = turn;
    setStreamingUi(true);

    const userMsgEl = document.createElement('div');
    userMsgEl.className = 'ai-msg user';
    userMsgEl.innerHTML = `<div class="ai-bubble">${escapeHtml(cleanText)}</div>`;
    log.appendChild(userMsgEl);

    const botMsgEl = document.createElement('div');
    botMsgEl.className = 'ai-msg bot';
    const bubble = document.createElement('div');
    bubble.className = 'ai-bubble llm is-thinking';
    bubble.setAttribute('aria-busy', 'true');
    botMsgEl.appendChild(bubble);
    log.appendChild(botMsgEl);

    const setStatusText = (label) => {
      if (!bubble.isConnected || !bubble.classList.contains('is-thinking')) return;
      bubble.innerHTML = `<span class="ai-thinking">${escapeHtml(label)}<span class="ai-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></span>`;
    };

    const initialStatus = siteId ? 'Checking site data' : 'Thinking';
    setStatusText(Api.isWaking ? 'Server is waking up (up to 2 min)' : initialStatus);

    turn.onStatusChange = (waking) => {
      if (!turn.headerReceived && waking) {
        setStatusText('Server is waking up (up to 2 min)');
      }
    };

    // The agent trace replaces the plain "Thinking" bubble as soon as the server reports progress.
    let trace = null;
    const showBubble = () => { bubble.style.display = ''; };
    const traceEvent = (frame) => {
      if (!trace) {
        trace = mountTrace(botMsgEl, { onChange: () => { if (autoScroll) scrollToBottom(); } });
        bubble.style.display = 'none';
      }
      trace.push(frame);
    };

    let autoScroll = true;
    let lastScrollTop = log.scrollHeight;
    const scrollToBottom = () => {
      log.scrollTop = log.scrollHeight;
      lastScrollTop = log.scrollTop;
    };
    scrollToBottom();

    const onLogScroll = () => {
      const dist = log.scrollHeight - log.scrollTop - log.clientHeight;
      if (dist <= 4) autoScroll = true;
      else if (log.scrollTop < lastScrollTop - 2 || dist > 32) autoScroll = false;
    };
    log.addEventListener('scroll', onLogScroll, { passive: true });

    let reply = '';
    let hasToken = false;
    let streamFinished = false;
    let aborted = false;
    let streamErrorInfo = null;

    const queue = [];
    let queueHead = 0;
    let paceTimer = null;
    let renderTimer = null;
    let typingStartedAt = 0;
    let lastTickAt = 0;
    let lastRenderAt = 0;
    let resolveDrain = null;
    const drainPromise = new Promise((resolve) => { resolveDrain = resolve; });

    const queuedCount = () => queue.length - queueHead;
    const clearRenderTimer = () => {
      if (renderTimer) {
        clearTimeout(renderTimer);
        renderTimer = null;
      }
    };
    const finishDrain = () => {
      if (paceTimer) {
        clearTimeout(paceTimer);
        paceTimer = null;
      }
      resolveDrain?.();
      resolveDrain = null;
    };

    const renderState = (force = false) => {
      if (!bubble.isConnected || !reply) return;
      const now = performance.now();
      if (!force && lastRenderAt && now - lastRenderAt < STREAM_RENDER_MS) {
        if (!renderTimer) {
          renderTimer = setTimeout(() => {
            renderTimer = null;
            renderState(true);
          }, STREAM_RENDER_MS - (now - lastRenderAt));
        }
        return;
      }
      clearRenderTimer();
      lastRenderAt = now;
      bubble.classList.remove('is-thinking');
      renderMarkdown(bubble, reply);
      if (autoScroll) scrollToBottom();
    };

    const flushQueue = () => {
      if (queueHead < queue.length) {
        reply += queue.slice(queueHead).join('');
        queue.length = 0;
        queueHead = 0;
      }
      if (reply) renderState(true);
      finishDrain();
    };

    const stepQueue = () => {
      paceTimer = null;
      if (aborted) {
        flushQueue();
        return;
      }
      const remaining = queuedCount();
      if (!remaining) {
        if (streamFinished) {
          if (reply) renderState(true);
          finishDrain();
        }
        return;
      }
      const now = performance.now();
      if (!typingStartedAt) typingStartedAt = now;
      const tickElapsed = lastTickAt ? now - lastTickAt : STREAM_CHAR_MS;
      lastTickAt = now;
      const budgetLeft = STREAM_MAX_DISPLAY_MS - (now - typingStartedAt);
      let count;
      if (budgetLeft <= STREAM_CHAR_MS) {
        count = remaining;
      } else {
        const adaptive = 1 + Math.floor(remaining / STREAM_ACCEL_DIVISOR);
        const tickScale = Math.max(1, Math.floor(tickElapsed / STREAM_CHAR_MS));
        count = adaptive * tickScale;
        const ticksLeft = Math.max(1, Math.floor(budgetLeft / STREAM_CHAR_MS));
        count = Math.max(count, Math.ceil(remaining / ticksLeft));
        count = Math.min(remaining, count);
      }
      reply += queue.slice(queueHead, queueHead + count).join('');
      queueHead += count;
      if (queueHead >= queue.length) {
        queue.length = 0;
        queueHead = 0;
      }
      const emptyAfter = queuedCount() === 0;
      renderState(!lastRenderAt || (emptyAfter && streamFinished));
      if (!emptyAfter) paceTimer = setTimeout(stepQueue, STREAM_CHAR_MS);
      else if (streamFinished) finishDrain();
    };

    const pushToken = (chunk) => {
      if (!chunk || aborted) return;
      if (!hasToken) {
        hasToken = true;
        showBubble();
        trace?.push({ event: 'writing' });
        bubble.classList.remove('is-thinking');
      }
      queue.push(...chunk);
      if (!paceTimer) {
        lastTickAt = performance.now();
        if (!typingStartedAt) typingStartedAt = lastTickAt;
        if (!reply) stepQueue();
        else paceTimer = setTimeout(stepQueue, STREAM_CHAR_MS);
      }
    };

    const onAbort = () => {
      aborted = true;
      trace?.push({ event: 'stopped' });
      showBubble();
      flushQueue();
      if (!bubble.isConnected) return;
      bubble.classList.remove('is-thinking');
      bubble.removeAttribute('aria-busy');
      if (!reply) {
        clearRenderTimer();
        bubble.innerHTML = '<span class="ai-muted">Stopped.</span>';
      } else {
        appendSourceChips(botMsgEl, reply);
      }
      if (autoScroll) scrollToBottom();
    };
    controller.signal.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await Api.fetch('/chat/stream', {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      turn.headerReceived = true;

      if (!res.ok) {
        const errBody = await res.clone().json().catch(() => null);
        streamErrorInfo = classifyChatError({
          status: res.status,
          code: errBody?.error?.code || '',
          body: errBody,
          headers: res.headers,
        });
        if (streamErrorInfo.requiresSignIn && !input.value) {
          input.value = cleanText;
        }
        renderErrorInsideBubble(botMsgEl, bubble, streamErrorInfo, cleanText);
        if (autoScroll) scrollToBottom();
        return;
      }

      if (!res.body) {
        streamErrorInfo = classifyChatError({
          err: { message: 'Streaming is not supported by this browser response.' },
        });
        renderErrorInsideBubble(botMsgEl, bubble, streamErrorInfo, cleanText);
        return;
      }

      if (!hasToken && !aborted) {
        setStatusText(siteId ? 'Checking site data & methodology' : 'Thinking');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let sawDone = false;

      for (;;) {
        const { done, value } = await reader.read();
        const chunk = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (chunk) sseBuffer += chunk;
        const parsed = parseSseBuffer(sseBuffer, done);
        sseBuffer = parsed.rest;

        for (const evt of parsed.events) {
          if (evt.type === 'done') {
            sawDone = true;
            break;
          }
          if (evt.type === 'thinking') {
            if (!hasToken && !aborted) {
              setStatusText(siteId ? 'Checking site data & methodology' : 'Thinking');
            }
          } else if (evt.type === 'token') {
            pushToken(evt.text);
          } else if (evt.type === 'agent') {
            if (!aborted) traceEvent(evt);
          } else if (evt.type === 'ui_action') {
            const done = app.commands?.apply?.(evt.action);
            if (done && !done.ok) appendActionNote(botMsgEl, done.text, true);
          } else if (evt.type === 'site_action') {
            handleSiteAction(botMsgEl, evt.action);
          } else if (evt.type === 'error') {
            streamErrorInfo = classifyChatError({ err: { message: evt.text } });
            break;
          }
        }

        if (sawDone || streamErrorInfo) {
          reader.cancel().catch(() => {});
          break;
        }
        if (done) break;
      }

      streamFinished = true;
      if (aborted || controller.signal.aborted) {
        flushQueue();
        return;
      }
      if (streamErrorInfo) {
        flushQueue();
        trace?.push({ event: 'failed' });
        showBubble();
        renderErrorInsideBubble(botMsgEl, bubble, streamErrorInfo, cleanText, reply);
        if (autoScroll) scrollToBottom();
        return;
      }
      if (queuedCount() > 0) {
        await drainPromise;
      } else {
        if (reply) renderState(true);
        finishDrain();
      }

      if (!reply) {
        trace?.push({ event: 'failed' });
        showBubble();
        const emptyInfo = classifyChatError({
          err: { message: 'The assistant sent an empty reply. Try again.' },
        });
        renderErrorInsideBubble(botMsgEl, bubble, emptyInfo, cleanText);
        if (autoScroll) scrollToBottom();
        return;
      }

      trace?.push({ event: 'finished' });
      appendCopyButton(bubble, reply);
      appendSourceChips(botMsgEl, reply);
      chatHistory.push(
        { role: 'user', content: cleanText },
        { role: 'assistant', content: reply.slice(0, MAX_CHARS) },
      );
      if (chatHistory.length > MAX_MESSAGES) {
        chatHistory.splice(0, chatHistory.length - MAX_MESSAGES);
      }
      if (autoScroll) scrollToBottom();
    } catch (err) {
      streamFinished = true;
      flushQueue();
      if (aborted || controller.signal.aborted || err?.name === 'AbortError') {
        return;
      }
      console.error(err);
      trace?.push({ event: 'failed' });
      showBubble();
      const errInfo = classifyChatError({ err });
      renderErrorInsideBubble(botMsgEl, bubble, errInfo, cleanText, reply);
      if (autoScroll) scrollToBottom();
    } finally {
      finishDrain();
      clearRenderTimer();
      controller.signal.removeEventListener('abort', onAbort);
      log.removeEventListener('scroll', onLogScroll);
      bubble.removeAttribute('aria-busy');
      if (activeTurn === turn) {
        const returnFocus = document.activeElement === stopButton || document.activeElement === document.body;
        activeTurn = null;
        setStreamingUi(false);
        const panel = document.getElementById('assistantSec');
        if (returnFocus && panel && !panel.hidden) input.focus();
      }
    }
  }

  /* ------------------------------------------------------------
     Hook into Assistant & store events
     ------------------------------------------------------------ */
  /* ------------------------------------------------------------
     Site actions from the assistant (POST /chat/stream `site_action`)
     ------------------------------------------------------------ */
  function appendActionNote(botMsgEl, text, isWarn = false) {
    const note = document.createElement('div');
    note.className = `ai-action-note${isWarn ? ' is-warn' : ''}`;
    note.textContent = text;
    botMsgEl.appendChild(note);
  }

  function siteCreatedCard(botMsgEl, action) {
    const site = action.site || {};
    const local = app.siteSync?.addRemote?.(site);
    const card = document.createElement('div');
    card.className = 'ai-action-card';
    const verb = { variant: 'New variant site', merged: 'New merged site' }[action.action] || 'New site';
    const warnings = Array.isArray(action.warnings) ? action.warnings : [];
    card.innerHTML = `
      <div class="ai-action-head"><span class="sample-tag ai-tag">AI</span><b>${escapeHtml(verb)}: ${escapeHtml(site.name || '')}</b></div>
      <div class="ai-action-meta mono">${escapeHtml(site.model || '')} · ${escapeHtml(site.count ?? '')} turbines · radius ${escapeHtml(site.radius ?? '')} m · ${Number(site.lat).toFixed(4)}, ${Number(site.lon).toFixed(4)}</div>
      ${warnings.length ? `<ul class="ai-action-warn">${warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
      <div class="ai-action-buttons"><button type="button" class="btn sm" data-act="show">Show on map</button><button type="button" class="btn sm ghost" data-act="3d">Open in 3D</button></div>`;
    card.querySelector('[data-act="show"]').onclick = () => {
      const s = app.siteSync?.findByRemoteId?.(site.id);
      if (s) store.selectSite(s.id);
      app.commands?.apply?.({ action: 'show_view', view: '2d' });
    };
    card.querySelector('[data-act="3d"]').onclick = () => {
      const s = app.siteSync?.findByRemoteId?.(site.id);
      if (s) store.selectSite(s.id);
      app.commands?.apply?.({ action: 'show_view', view: '3d' });
    };
    botMsgEl.appendChild(card);
    if (local) store.selectSite(local.id);
    else if (app.siteSync?.isSampleMode) appendActionNote(botMsgEl, 'Saved on the server. Sign in again or reload to see it on the dashboard.', true);
  }

  function candidatesCard(botMsgEl, action) {
    const list = Array.isArray(action.candidates) ? action.candidates : [];
    if (!list.length) return;
    const card = document.createElement('div');
    card.className = 'ai-action-card';
    card.innerHTML = candidatesHtml(action);
    const status = card.querySelector('.ai-action-status');
    const show = (focus = null) => {
      app.commands?.apply?.({ action: 'show_view', view: '2d' });
      showCandidateMarkers(app.map?.map, list, { focus });
    };
    card.querySelector('[data-act="all"]').onclick = () => show();
    card.querySelectorAll('[data-fly]').forEach(b => {
      b.onclick = () => show(Number(b.dataset.fly));
    });
    card.querySelectorAll('[data-create]').forEach(b => {
      b.onclick = async () => {
        const c = list[Number(b.dataset.create)];
        b.disabled = true;
        status.textContent = 'Creating the site…';
        try {
          const res = await Api.post('/site-design/sites', {
            lat: c.lat, lon: c.lon, model: c.turbineClassId, count: c.suggestedCount,
            layoutDir: c.suggestedLayoutDir, name: `AI: ${c.name}`.slice(0, 48),
          });
          status.textContent = '';
          clearCandidateMarkers();
          siteCreatedCard(botMsgEl, res);
          chatHistory.push({ role: 'user', content: `[Created a site at option ${c.rank}: ${res.site.name}]` }, { role: 'assistant', content: `Created ${res.site.name}.` });
        } catch (err) {
          console.error(err);
          b.disabled = false;
          status.textContent = `Could not create the site: ${err?.message || 'request failed'}`;
        }
      };
    });
    // Above the answer: below a long one it is easy to miss.
    botMsgEl.insertBefore(card, botMsgEl.querySelector('.ai-bubble'));
    show();
  }

  function deleteProposalCard(botMsgEl, action) {
    const card = document.createElement('div');
    card.className = 'ai-action-card is-danger';
    const expires = action.expiresAt ? new Date(action.expiresAt) : null;
    card.innerHTML = `
      <div class="ai-action-head"><b>Delete “${escapeHtml(action.siteName || 'this site')}”?</b></div>
      <div class="ai-action-meta">The assistant proposed this. Nothing is deleted until you click Apply${expires ? ` (before ${escapeHtml(expires.toLocaleTimeString())})` : ''}. This cannot be undone.</div>
      <div class="ai-action-buttons"><button type="button" class="btn sm danger" data-act="apply">Apply: delete</button><button type="button" class="btn sm ghost" data-act="discard">Discard</button></div>
      <div class="ai-action-status" aria-live="polite"></div>`;
    const status = card.querySelector('.ai-action-status');
    const buttons = card.querySelectorAll('button');
    const finish = text => { buttons.forEach(b => { b.disabled = true; }); status.textContent = text; };
    card.querySelector('[data-act="discard"]').onclick = () => finish('Discarded. The site was kept.');
    card.querySelector('[data-act="apply"]').onclick = async () => {
      buttons.forEach(b => { b.disabled = true; });
      status.textContent = 'Deleting…';
      try {
        await Api.post('/site-design/proposals/apply', { proposalId: action.proposalId });
        app.siteSync?.dropRemote?.(action.siteId);
        finish(`Deleted “${action.siteName}”.`);
        chatHistory.push({ role: 'user', content: `[Applied: deleted the site ${action.siteName}]` }, { role: 'assistant', content: `Deleted ${action.siteName}.` });
      } catch (err) {
        console.error(err);
        buttons.forEach(b => { b.disabled = false; });
        status.textContent = `Could not delete: ${err?.message || 'request failed'}`;
      }
    };
    botMsgEl.appendChild(card);
  }

  function handleSiteAction(botMsgEl, action) {
    try {
      if (action.type === 'site_created') siteCreatedCard(botMsgEl, action);
      else if (action.type === 'candidates') candidatesCard(botMsgEl, action);
      else if (action.type === 'delete_proposal') deleteProposalCard(botMsgEl, action);
    } catch (err) {
      console.error('site action', err);
    }
  }

  app.assistant.setSignedInHandler({
    remember: (q, text) => {
      chatHistory.push(
        { role: 'user', content: String(q).slice(0, MAX_CHARS) },
        { role: 'assistant', content: String(text).slice(0, MAX_CHARS) },
      );
      if (chatHistory.length > MAX_MESSAGES) chatHistory.splice(0, chatHistory.length - MAX_MESSAGES);
    },
    isBusy: () => !!activeTurn,
    abort: () => activeTurn?.controller?.abort(),
    hasHistory: () => chatHistory.length > 0,
    ask: (q) => ask(q),
    renderWelcome,
    renderMode: (signedIn) => {
      if (signedIn) {
        subtitle.textContent = 'Main agent + 7 specialists';
      }
      renderSiteBar();
      renderDocsDrawer();
      renderDisclaimerStrip();
    },
    onAuthChange: (signedIn, expired) => {
      if (expired) return;
      if (!signedIn) {
        activeTurn?.controller?.abort();
        clearCandidateMarkers();
        docsAbort?.abort();
        clearTimers();
        chatHistory.length = 0;
        lastDividerKey = '';
        docsOpen = false;
        docsState = { status: 'idle', query: '', data: null, error: null, highlightedSource: '' };
      }
      renderSiteBar();
      renderDocsDrawer();
      renderDisclaimerStrip();
    },
  });

  const handleSiteContextChange = () => {
    renderSiteBar();
    if (!Api.signedIn) return;
    const site = store.site();
    const remoteId = resolveRemoteSiteId(site);
    const key = remoteId || 'none';
    if (!chatHistory.length && !activeTurn && !log.querySelector('.ai-msg.user')) {
      renderWelcome();
      return;
    }
    if (key !== lastDividerKey) {
      lastDividerKey = key;
      const div = document.createElement('div');
      div.className = 'f4-context-divider';
      div.textContent = remoteId && site?.name
        ? `Site context: ${site.name}`
        : 'Site context: general Q&A (no saved site)';
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    }
  };

  store.on('site:selected', handleSiteContextChange);
  store.on('sites', ({ reason }) => {
    if (reason === 'load' || reason === 'meta') {
      renderSiteBar();
    }
  });
  store.on('sites:synced', ({ siteId, ok }) => {
    if (ok && siteId === store.selSite) {
      renderSiteBar();
    }
  });

  Api.onStatus(({ waking }) => {
    if (activeTurn?.onStatusChange) activeTurn.onStatusChange(waking);
    if (docsState.status === 'loading') renderDocsDrawer();
  });

  // Initial hydration if already signed in before assistant-chat.js mounted
  if (Api.signedIn) {
    subtitle.textContent = 'Main agent + 7 specialists';
    renderSiteBar();
    renderDocsDrawer();
    renderDisclaimerStrip();
    if (!log.querySelector('.ai-msg.user')) {
      renderWelcome();
    }
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF4Features();
  } else {
    window.addEventListener('DOMContentLoaded', mountF4Features, { once: true });
  }
}
