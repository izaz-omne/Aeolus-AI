/**
 * Step F5: Bilingual AI Executive Summary (English / বাংলা) + Report Dashboard Integration.
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoint (snake_case):
 * - POST /api/v1/sites/{site_id}/summary  ({ language: "en" | "bn" })
 */

import { Api } from '../api.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/** Validate UUID string for backend site IDs. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/** Normalize language selection to supported `"en"` or `"bn"`. */
export function normalizeLanguage(lang) {
  return String(lang ?? '').trim().toLowerCase() === 'bn' ? 'bn' : 'en';
}

/** Build validated POST /api/v1/sites/{site_id}/summary request payload. */
export function buildSummaryPayload(language) {
  return { language: normalizeLanguage(language) };
}

/**
 * Normalize SiteSummaryOut.warnings (`string[]`) into clean non-empty strings.
 * Also guards safely if an object with `.message` is encountered.
 */
export function normalizeWarnings(warnings) {
  if (!Array.isArray(warnings)) return [];
  const out = [];
  for (const item of warnings) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed) out.push(trimmed);
    } else if (item && typeof item === 'object' && typeof item.message === 'string') {
      const trimmed = item.message.trim();
      if (trimmed) out.push(trimmed);
    }
  }
  return out;
}

/** Format finite numeric value with fixed decimals, or em-dash fallback. */
export function formatNumber(value, decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) : '—';
}

/** Format annual energy in MWh/yr, handling 0 explicitly and separating thousands. */
export function formatMwh(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  if (Math.abs(value) < 10) return value.toFixed(1);
  return Math.round(value).toLocaleString('en-US');
}

/** Format optional GWh/yr parenthetical hint when >= 1,000 MWh. */
export function formatGwhHint(mwh) {
  if (typeof mwh !== 'number' || !Number.isFinite(mwh) || mwh < 1000) return '';
  return `(${(mwh / 1000).toFixed(1)} GWh/yr)`;
}

/** Convert a 0..1 capacity factor fraction into a formatted percentage string. */
export function formatPercent(fraction, decimals = 1) {
  if (typeof fraction !== 'number' || !Number.isFinite(fraction)) return '—';
  return `${(fraction * 100).toFixed(decimals)}%`;
}

/** Format ML correction scaling factor (e.g. 2.46×). */
export function formatFactor(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value.toFixed(2)}×`;
}

/** Format distance in metres (<1000) or kilometres (>=1000). */
export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(2) : km.toFixed(1)} km`;
}

/** Format rated power in kW with MW equivalent. */
export function formatRatedPower(kw) {
  if (typeof kw !== 'number' || !Number.isFinite(kw)) return '—';
  const mw = (kw / 1000).toFixed(1);
  return `${Math.round(kw).toLocaleString('en-US')} kW (${mw} MW)`;
}

/**
 * Render summary Markdown safely with `marked` + `DOMPurify`, preserving UTF-8 / Bengali script.
 * Falls back to escaped paragraphs when Markdown/sanitizer libraries are unavailable.
 */
export function renderSummaryMarkdown(text, libs = {}) {
  const raw = String(text ?? '').trim();
  if (!raw) return '<p class="f5-muted">No summary text returned.</p>';

  const markedLib = libs.marked ?? globalThis.marked;
  const purifyLib = libs.DOMPurify ?? globalThis.DOMPurify;

  if (markedLib && typeof markedLib.parse === 'function' && purifyLib && typeof purifyLib.sanitize === 'function') {
    const parsed = markedLib.parse(raw);
    return purifyLib.sanitize(parsed, {
      FORBID_TAGS: ['img', 'style', 'form', 'input', 'script', 'iframe'],
    });
  }

  return raw
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Classify an ApiError or generic error from POST /summary into an explicit UI descriptor. */
export function classifySummaryError(err, fallbackMsg = 'Could not generate AI executive summary.') {
  const status = err?.status ?? 0;
  const code = err?.code ?? '';
  const retryAfter = err?.retryAfter ?? null;

  if (err?.isAuthError || status === 401) {
    return {
      kind: 'auth',
      title: 'Sign-in required',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again to generate a summary.',
      retryAfter,
      requiresSignIn: true,
      canRetry: false,
    };
  }

  if (err?.isNotFound || status === 404) {
    return {
      kind: 'not_found',
      title: 'Site not found',
      message: err?.friendlyMessage || 'This site was not found on the server. Try reloading sites.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 422) {
    return {
      kind: 'validation',
      title: 'Invalid request',
      message: err?.friendlyMessage || 'Invalid summary request parameters for this site.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isRateLimited || status === 429) {
    const wait = retryAfter ? ` Please wait ${retryAfter}s and retry.` : ' Please wait a moment and retry.';
    return {
      kind: 'rate_limit',
      title: 'Rate limit reached (20/min)',
      message: err?.friendlyMessage || `AI summary rate limit reached (20/min).${wait}`,
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 503 || code === 'CHAT_UNAVAILABLE') {
    return {
      kind: 'unavailable',
      title: 'AI summary unavailable',
      message:
        err?.friendlyMessage
        || 'AI executive summary is temporarily unavailable (503). Yield, resource, and report tabs remain available.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 502 || status === 504 || err?.isUnavailable) {
    return {
      kind: 'waking',
      title: 'Server waking up',
      message: err?.friendlyMessage || 'The server is waking up or temporarily unreachable. Please retry shortly.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      title: 'Request timed out',
      message: err?.friendlyMessage || 'The server took too long while waking up. Please retry.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isNetworkError) {
    return {
      kind: 'network',
      title: 'Connection error',
      message: err?.friendlyMessage || 'Can’t reach the backend server. Check your connection and retry.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  return {
    kind: 'error',
    title: 'Summary error',
    message: err?.friendlyMessage || err?.message || fallbackMsg,
    retryAfter,
    requiresSignIn: false,
    canRetry: true,
  };
}

/**
 * Pure HTML builder for SiteSummaryOut (POST /api/v1/sites/{site_id}/summary).
 * - Renders `summary` (sanitized Markdown with UTF-8/Bengali support), `model_used` badge,
 *   all `warnings[]` (`string[]`), embedded side-by-side `physics_yield` and `ml_yield`
 *   (never ML alone; prominent `EXTRAPOLATING` warning when `extrapolating === true`),
 *   and the mandatory API `disclaimer` (`"demo screening data, not bankable"`).
 */
export function buildSummaryMarkup(data, options = {}) {
  if (!data || typeof data !== 'object') {
    return '<div class="f5-state-box">No AI summary data available.</div>';
  }

  const lang = normalizeLanguage(data.language);
  const isBn = lang === 'bn';
  const langLabel = isBn ? 'বাংলা (bn)' : 'English (en)';
  const modelUsed = (typeof data.model_used === 'string' && data.model_used.trim()) ? data.model_used.trim() : 'LLM';
  const siteName = (typeof data.site_name === 'string' && data.site_name.trim()) ? data.site_name.trim() : '';
  const disclaimerText = (typeof data.disclaimer === 'string' && data.disclaimer.trim())
    ? data.disclaimer.trim()
    : DEFAULT_DISCLAIMER;

  const warnings = normalizeWarnings(data.warnings);
  const warningsHtml = warnings.length
    ? `<div class="f5-warnings" role="alert">
        <div class="f5-warnings-head"><i data-lucide="triangle-alert"></i><span>Site screening warnings (${warnings.length})</span></div>
        <ul class="f5-warnings-list">${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>`
    : '';

  const resource = data.resource && typeof data.resource === 'object' ? data.resource : null;
  const physics = data.physics_yield && typeof data.physics_yield === 'object' ? data.physics_yield : null;
  const ml = data.ml_yield && typeof data.ml_yield === 'object' ? data.ml_yield : null;

  const isExtrapolating = ml?.extrapolating === true;
  const meanWs = ml?.mean_ws_ms ?? resource?.mean_ws_ms ?? null;
  const extrapBanner = isExtrapolating
    ? `<div class="f5-extrap-banner" role="alert">
        <i data-lucide="triangle-alert"></i>
        <div>
          <span class="f5-extrap-badge">EXTRAPOLATING</span>
          <span>Site mean wind speed (${escapeHtml(formatNumber(meanWs, 2))} m/s) is below the US training wind-speed range (4.06–7.30 m/s). Treat the ML upper-range estimate with extra caution.</span>
        </div>
      </div>`
    : '';

  const ref = resource?.matched_reference || physics?.matched_reference || ml?.matched_reference || null;
  const resourceStrip = (resource || ref)
    ? `<div class="f5-resource-strip">
        ${ref ? `<span>Ref: <strong>${escapeHtml(ref.name || '—')}</strong> (${escapeHtml(ref.code || '—')}, ${escapeHtml(ref.state || '—')}) · <span class="mono">${escapeHtml(formatDistance(ref.distance_m))}</span></span>` : ''}
        ${resource ? `<span class="mono">${escapeHtml(formatNumber(resource.mean_ws_ms, 2))} m/s · A=${escapeHtml(formatNumber(resource.weibull_a, 2))} · k=${escapeHtml(formatNumber(resource.weibull_k, 2))}</span>` : ''}
      </div>`
    : '';

  const summaryHtml = renderSummaryMarkdown(data.summary, options.libs);

  const nTurbines = physics?.n_turbines ?? ml?.n_turbines ?? null;
  const turbineClass = physics?.turbine_class_id ?? ml?.turbine_class_id ?? null;
  const ratedPowerKw = physics?.rated_power_kw ?? ml?.rated_power_kw ?? null;
  const zeroTurbines = typeof nTurbines === 'number' && nTurbines === 0;

  const physAep = physics?.physics_aep_mwh ?? ml?.physics_aep_mwh;
  const physCf = physics?.physics_cf ?? ml?.physics_cf;
  const physGwh = formatGwhHint(physAep);

  let yieldSnapshotHtml = '';
  if (physics || ml) {
    const mlRange = ml?.range_cf || {};
    const mlGwh = formatGwhHint(ml?.corrected_aep_mwh);
    const mlCard = ml
      ? `<article class="f5-yield-card is-ml${isExtrapolating ? ' is-extrap' : ''}" aria-label="ML-Corrected Upper-Range Scenario">
          <div class="f5-yield-head">
            <span class="f5-yield-title">ML upper-range</span>
            ${isExtrapolating
              ? '<span class="f5-extrap-pill">EXTRAPOLATING</span>'
              : '<span class="f5-yield-tag is-ml">US wind farms</span>'}
          </div>
          <div class="f5-yield-sub">Upper-range scenario learned from US wind farms</div>
          <div class="f5-yield-val">${escapeHtml(formatMwh(ml.corrected_aep_mwh))}<small>MWh/yr</small></div>
          ${mlGwh ? `<div class="f5-yield-gwh mono">${escapeHtml(mlGwh)}</div>` : ''}
          <dl class="f5-yield-dl">
            <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(ml.corrected_cf, 1))}</dd></div>
            <div><dt>Correction factor</dt><dd class="mono">${escapeHtml(formatFactor(ml.factor))}</dd></div>
            <div><dt>Uncertainty band</dt><dd class="mono">${escapeHtml(formatPercent(mlRange.low, 1))} – ${escapeHtml(formatPercent(mlRange.high, 1))}</dd></div>
          </dl>
        </article>`
      : `<article class="f5-yield-card is-ml" aria-label="ML-Corrected Upper-Range Scenario">
          <div class="f5-yield-head">
            <span class="f5-yield-title">ML upper-range</span>
            <span class="f5-yield-tag">Unavailable</span>
          </div>
          <div class="f5-yield-sub">Upper-range scenario learned from US wind farms</div>
          <div class="f5-muted" style="margin-top:6px">Not included in this summary response.</div>
        </article>`;

    yieldSnapshotHtml = `
      <div class="f5-yield-section">
        <div class="f5-yield-bar">
          <span>Embedded screening yield</span>
          <span class="mono">${nTurbines != null ? escapeHtml(nTurbines) : '—'} × ${escapeHtml(turbineClass || '—')}${ratedPowerKw != null ? ` · ${escapeHtml(formatRatedPower(ratedPowerKw))}` : ''}</span>
        </div>
        ${zeroTurbines
          ? '<div class="f5-zero-note">0 turbines configured — annual output is 0 MWh/yr while capacity factor reflects per-turbine screening performance.</div>'
          : ''}
        <div class="f5-yield-grid">
          <article class="f5-yield-card is-physics" aria-label="Physics Screening Yield">
            <div class="f5-yield-head">
              <span class="f5-yield-title">Physics screening</span>
              <span class="f5-yield-tag">Lower baseline</span>
            </div>
            <div class="f5-yield-sub">Conservative Lower Estimate</div>
            <div class="f5-yield-val">${escapeHtml(formatMwh(physAep))}<small>MWh/yr</small></div>
            ${physGwh ? `<div class="f5-yield-gwh mono">${escapeHtml(physGwh)}</div>` : ''}
            <dl class="f5-yield-dl">
              <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(physCf, 1))}</dd></div>
              <div><dt>Basis</dt><dd>ERA5 Weibull + power curve</dd></div>
            </dl>
          </article>
          ${mlCard}
        </div>
      </div>
    `;
  }

  return `
    <div class="f5-meta-row">
      ${siteName ? `<span class="f5-site-pill">${escapeHtml(siteName)}</span>` : ''}
      <span class="f5-model-badge" title="LLM used for summary"><i data-lucide="sparkles"></i><span class="mono">${escapeHtml(modelUsed)}</span></span>
      <span class="f5-lang-badge">${escapeHtml(langLabel)}</span>
    </div>
    ${resourceStrip}
    ${warningsHtml}
    ${extrapBanner}
    <div class="f5-md${isBn ? ' is-bn' : ''}" lang="${isBn ? 'bn' : 'en'}">${summaryHtml}</div>
    ${yieldSnapshotHtml}
    <div class="f5-disclaimer" role="note">
      <i data-lucide="info"></i>
      <div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div>
    </div>
  `;
}

function injectF5Styles() {
  if (document.getElementById('aeolus-f5-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f5-styles';
  style.textContent = `
    .f5-summary{border-top:1px solid var(--line);padding-top:14px;margin-top:14px}
    .f5-head-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .f5-lang-seg{display:inline-flex;align-items:center;background:var(--bg2);border:1px solid var(--line2);border-radius:6px;padding:2px;gap:2px}
    .f5-lang-btn{border:0;background:none;color:var(--text2);font-size:11px;font-weight:500;padding:3px 8px;border-radius:4px;cursor:pointer;line-height:1.25;transition:background .14s,color .14s}
    .f5-lang-btn:hover{color:var(--text)}
    .f5-lang-btn.on,.f5-lang-btn[aria-pressed="true"]{background:var(--accent);color:#04110f;font-weight:600}
    [data-theme="light"] .f5-summary .f5-lang-btn.on,[data-theme="light"] .f5-summary .f5-lang-btn[aria-pressed="true"]{color:#fff}
    .f5-lang-btn:disabled{opacity:.5;cursor:not-allowed}
    #rightPanel .f5-summary .btn.primary,
    .f5-report-summary .btn.primary{background:var(--accent);border-color:var(--accent);color:#04110f;font-weight:600}
    #rightPanel .f5-summary .btn.primary:hover:not(:disabled),
    .f5-report-summary .btn.primary:hover:not(:disabled){background:var(--accent2);border-color:var(--accent2);color:#04110f}
    [data-theme="light"] #rightPanel .f5-summary .btn.primary,
    [data-theme="light"] #rightPanel .f5-summary .btn.primary:hover:not(:disabled){color:#ffffff}
    #rightPanel .f5-summary .btn.primary:disabled,
    .f5-report-summary .btn.primary:disabled{opacity:.55;cursor:not-allowed}
    .f5-meta-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px}
    .f5-site-pill{font-size:11px;font-weight:600;color:var(--text);padding:2px 7px;border-radius:5px;border:1px solid var(--line2);background:var(--panel2)}
    .f5-model-badge{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--accent);padding:2px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 40%,var(--line2));background:var(--accent-weak)}
    .f5-model-badge svg{width:12px;height:12px}
    .f5-lang-badge{font-size:10.5px;color:var(--text2);padding:2px 7px;border-radius:5px;border:1px solid var(--line);background:var(--bg2)}
    .f5-resource-strip{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 9px;margin-bottom:9px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:11px;color:var(--text2)}
    .f5-resource-strip strong{color:var(--text);font-weight:500}
    .f5-resource-strip .mono{color:var(--accent);font-size:10.5px}
    .f5-warnings{padding:8px 10px;margin-bottom:9px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 55%,var(--line2));background:color-mix(in srgb,var(--warn) 11%,var(--panel2));font-size:11.5px;line-height:1.45;color:var(--text)}
    .f5-warnings-head{display:flex;align-items:center;gap:6px;font-weight:600;color:var(--warn);margin-bottom:4px;font-size:11px}
    .f5-warnings-head svg{width:14px;height:14px;flex:none}
    .f5-warnings-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:2px}
    .f5-extrap-banner{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;margin-bottom:10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 65%,var(--line2));background:color-mix(in srgb,var(--warn) 14%,var(--panel2));font-size:11.5px;line-height:1.4;color:var(--text)}
    .f5-extrap-banner svg{color:var(--warn);flex:none;margin-top:2px}
    .f5-extrap-badge,.f5-extrap-pill{display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-family:var(--mono);font-size:9.5px;font-weight:600;letter-spacing:.05em;background:color-mix(in srgb,var(--warn) 22%,transparent);border:1px solid color-mix(in srgb,var(--warn) 65%,transparent);color:var(--warn);white-space:nowrap}
    .f5-extrap-badge{margin-right:6px}
    .f5-stale-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 9px;margin-bottom:9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 50%,var(--line2));background:color-mix(in srgb,var(--warn) 10%,var(--panel2));font-size:11px;color:var(--text2)}
    .f5-md{padding:10px 11px;margin-bottom:10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2);font-size:12px;line-height:1.58;color:var(--text);overflow-wrap:anywhere}
    .f5-md.is-bn{font-family:"Noto Sans Bengali","Nirmala UI","Kohinoor Bangla","Hind Siliguri","Bangla Sangam MN",var(--font);font-size:12.5px;line-height:1.72}
    .f5-md>:first-child{margin-top:0}
    .f5-md>:last-child{margin-bottom:0}
    .f5-md h1,.f5-md h2,.f5-md h3,.f5-md h4{margin:10px 0 5px;font-size:12.5px;font-weight:600;color:var(--text);line-height:1.35}
    .f5-md p{margin:0 0 8px}
    .f5-md ul,.f5-md ol{margin:0 0 8px;padding-left:18px}
    .f5-md li+li{margin-top:3px}
    .f5-md strong{color:var(--text);font-weight:600}
    .f5-md code{font-family:var(--mono);font-size:11px;padding:1px 4px;border-radius:4px;background:var(--panel2);border:1px solid var(--line)}
    .f5-md pre{margin:6px 0;padding:8px;border-radius:6px;background:var(--panel);border:1px solid var(--line);overflow-x:auto}
    .f5-md blockquote{margin:6px 0;padding:4px 10px;border-left:3px solid var(--accent);color:var(--text2);background:var(--panel2)}
    .f5-md table{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse;font-size:11px;margin:6px 0}
    .f5-md th,.f5-md td{padding:5px 7px;border:1px solid var(--line);text-align:left}
    .f5-md th{background:var(--panel2);color:var(--text);font-weight:600}
    .f5-md a{color:var(--accent);text-decoration:underline}
    .f5-yield-section{margin-bottom:10px}
    .f5-yield-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--text2);margin-bottom:6px}
    .f5-yield-bar .mono{color:var(--accent);font-size:10.5px}
    .f5-zero-note{padding:6px 9px;margin-bottom:8px;border-radius:6px;border:1px solid var(--line2);background:var(--panel2);font-size:11px;color:var(--text2);line-height:1.4}
    .f5-yield-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .f5-yield-card{padding:9px 10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;gap:4px;min-width:0}
    .f5-yield-card.is-physics{border-top:2px solid var(--accent)}
    .f5-yield-card.is-ml{border-top:2px solid var(--ok);background:color-mix(in srgb,var(--accent-weak) 55%,var(--bg2))}
    .f5-yield-card.is-ml.is-extrap{border-top-color:var(--warn)}
    .f5-yield-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .f5-yield-title{font-size:11.5px;font-weight:600;color:var(--text)}
    .f5-yield-tag{font-size:9.5px;padding:1px 5px;border-radius:4px;border:1px solid var(--line2);background:var(--panel);color:var(--text2);white-space:nowrap}
    .f5-yield-tag.is-ml{border-color:color-mix(in srgb,var(--ok) 45%,var(--line2));color:var(--ok)}
    .f5-yield-sub{font-size:10px;line-height:1.35;color:var(--muted)}
    .f5-yield-val{font-family:var(--mono);font-size:17px;font-weight:600;line-height:1.15;color:var(--text);font-variant-numeric:tabular-nums;margin-top:2px}
    .f5-yield-val small{display:block;font-family:var(--font);font-size:10px;font-weight:400;color:var(--muted);margin-top:2px}
    .f5-yield-gwh{font-size:10px;color:var(--text2)}
    .f5-yield-dl{margin:4px 0 0;padding-top:6px;border-top:1px dashed var(--line);display:flex;flex-direction:column;gap:4px}
    .f5-yield-dl div{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-size:10.5px}
    .f5-yield-dl dt{color:var(--muted)}
    .f5-yield-dl dd{margin:0;color:var(--text);text-align:right}
    .f5-disclaimer{display:flex;align-items:flex-start;gap:7px;padding:7px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line2));background:color-mix(in srgb,var(--warn) 8%,var(--panel2));font-size:11px;line-height:1.4;color:var(--text2)}
    .f5-disclaimer svg{color:var(--warn);flex:none;margin-top:1px}
    .f5-disclaimer strong{color:var(--warn);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.05em;margin-right:4px}
    .f5-state-box{border:1px dashed var(--line2);border-radius:7px;padding:11px;font-size:12px;line-height:1.45;color:var(--text2);background:var(--bg2)}
    .f5-state-box.is-warn{border-color:color-mix(in srgb,var(--warn) 45%,var(--line2))}
    .f5-state-box.is-err{border-color:color-mix(in srgb,var(--danger) 45%,var(--line2))}
    .f5-state-title{display:flex;align-items:center;gap:6px;font-weight:500;color:var(--text);margin-bottom:4px}
    .f5-state-box.is-warn .f5-state-title svg{color:var(--warn)}
    .f5-state-box.is-err .f5-state-title svg{color:var(--danger)}
    .f5-muted{color:var(--muted)}
    .f5-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.f5-spin{animation:none}}

    /* Report dialog (#dashboardView) overrides so contrast holds regardless of app light/dark theme */
    .f5-report-summary{
      --bg2:#0c1218;--panel:#101820;--panel2:#131d26;--line:#27333d;--line2:#34414c;
      --text:#e3eaf0;--text2:#a8b5c0;--muted:#8696a4;--accent:#51c6bb;
      --accent-weak:rgba(81,198,187,.14);--warn:#f2b350;--danger:#f06a6a;--ok:#58d38c;
      margin-bottom:12px;color:var(--text);
    }
    .f5-report-summary .f5-lang-btn.on,.f5-report-summary .f5-lang-btn[aria-pressed="true"]{color:#04110f}
    .f5-report-summary .f5-md{font-size:13px;padding:13px 15px}
    .f5-report-summary .f5-md.is-bn{font-size:13.5px}
    .f5-report-summary .f5-yield-val{font-size:20px}
    .f5-report-summary .f5-yield-val small{display:inline;margin-left:5px}
    @media(max-width:420px){
      .f5-yield-grid{grid-template-columns:1fr}
    }
  `;
  document.head.appendChild(style);
}

function refreshIcons() {
  try {
    window.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* icons are decorative */
  }
}

function openSignInPopover() {
  const dialog = document.getElementById('reportDialog');
  if (dialog?.open) {
    try {
      dialog.close();
    } catch {
      /* ignore close failures */
    }
  }
  const menu = document.getElementById('settingsMenu');
  if (!menu) return;
  try {
    menu.showPopover?.();
  } catch {
    /* popover may already be open or unsupported */
  }
  document.getElementById('loginEmail')?.focus();
}

function decorateRenderedLinks(root) {
  if (!root) return;
  root.querySelectorAll('.f5-md a').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
}

function mountF5Features() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  injectF5Styles();

  const summaryCache = new Map();
  let selectedLang = 'en';
  let summaryState = {
    status: 'idle',
    siteKey: '',
    lang: 'en',
    data: null,
    error: null,
    staleNotice: false,
  };
  let summaryAbort = null;
  let summarySeq = 0;
  let cooldownUntil = 0;
  let cooldownTimer = null;
  let lastRenderedSummary = null;

  function clearCooldown() {
    cooldownUntil = 0;
    if (cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }

  function getCooldownRemaining() {
    if (!cooldownUntil) return 0;
    const secs = Math.ceil((cooldownUntil - Date.now()) / 1000);
    if (secs <= 0) {
      clearCooldown();
      return 0;
    }
    return secs;
  }

  function startCooldown(seconds) {
    clearCooldown();
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    cooldownUntil = Date.now() + Math.ceil(seconds) * 1000;
    cooldownTimer = setInterval(() => {
      if (getCooldownRemaining() <= 0) {
        clearCooldown();
      }
      renderAll();
    }, 1000);
  }

  function resolveRemoteSiteId(site) {
    if (!site || site.isSample) return null;
    const mapped = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(mapped)) return mapped.trim();
    return isUuid(site.id) ? site.id.trim() : null;
  }

  function computeSiteKey(remoteId, site) {
    const count = Array.isArray(site.turbines) ? site.turbines.length : (Number(site.count) || 0);
    return `${remoteId}:${site.model || ''}:${count}:${Number(site.lat).toFixed(5)},${Number(site.lon).toFixed(5)}`;
  }

  function cacheKey(siteKey, lang) {
    return `${siteKey}:${normalizeLanguage(lang)}`;
  }

  function renderLanguageSwitch(disabled = false) {
    const isEn = selectedLang === 'en';
    const isBn = selectedLang === 'bn';
    return `<div class="f5-lang-seg" role="group" aria-label="Summary language">
      <button type="button" class="f5-lang-btn${isEn ? ' on' : ''}" data-f5-lang="en" aria-pressed="${isEn ? 'true' : 'false'}" ${disabled ? 'disabled' : ''}>English</button>
      <button type="button" class="f5-lang-btn${isBn ? ' on' : ''}" data-f5-lang="bn" aria-pressed="${isBn ? 'true' : 'false'}" ${disabled ? 'disabled' : ''}>বাংলা</button>
    </div>`;
  }

  function renderSummaryBody(site) {
    if (!Api.signedIn || site.isSample) {
      return `<div class="f5-state-box">
        <div class="f5-state-title"><i data-lucide="lock"></i><span>Sample site (signed out)</span></div>
        <div>Sign in to generate an AI executive summary in English or বাংলা using saved Bangladesh site metrics and screening yields.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" data-f5-signin>Sign in</button></div>
      </div>`;
    }

    if (summaryState.status === 'syncing') {
      return `<div class="f5-state-box">
        <div class="f5-state-title"><i data-lucide="loader-circle" class="f5-spin"></i><span>Saving site changes before generating summary…</span></div>
        <div>Your layout or site configuration is syncing to the backend. Generate will unlock once saved.</div>
      </div>`;
    }

    if (summaryState.status === 'loading') {
      const langName = selectedLang === 'bn' ? 'বাংলা (Bangla)' : 'English';
      const msg = Api.isWaking
        ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
        : `Generating AI executive summary in ${langName}…`;
      return `<div class="f5-state-box">
        <div class="f5-state-title"><i data-lucide="loader-circle" class="f5-spin"></i><span>${escapeHtml(msg)}</span></div>
        <div class="skel" style="width:92%;height:11px;margin-top:8px"></div>
        <div class="skel" style="width:84%;height:11px;margin-top:6px"></div>
        <div class="skel" style="width:68%;height:11px;margin-top:6px"></div>
        <div class="rowb" style="margin-top:10px"><button type="button" class="btn sm ghost" data-f5-cancel>Cancel</button></div>
      </div>`;
    }

    if (summaryState.status === 'error' && summaryState.error) {
      const err = summaryState.error;
      const cls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const waitSecs = err.kind === 'rate_limit' ? getCooldownRemaining() : 0;
      let actionHtml = '';
      if (err.requiresSignIn) {
        actionHtml = '<button type="button" class="btn sm" data-f5-signin>Sign in</button>';
      } else if (err.canRetry) {
        const label = waitSecs > 0 ? `Retry in ${waitSecs}s` : 'Retry';
        actionHtml = `<button type="button" class="btn sm" data-f5-generate ${waitSecs > 0 ? 'disabled' : ''}><i data-lucide="refresh-cw"></i>${escapeHtml(label)}</button>`;
      }
      return `<div class="f5-state-box ${cls}">
        <div class="f5-state-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(err.title || 'AI summary unavailable')}</span></div>
        <div>${escapeHtml(err.message)}</div>
        ${actionHtml ? `<div class="rowb" style="margin-top:8px">${actionHtml}</div>` : ''}
      </div>`;
    }

    if (summaryState.status === 'ok' && summaryState.data) {
      const staleBanner = summaryState.staleNotice
        ? `<div class="f5-stale-banner" role="status">
            <span>Site configuration changed since this summary was generated.</span>
            <button type="button" class="btn sm" data-f5-generate><i data-lucide="refresh-cw"></i>Regenerate</button>
          </div>`
        : '';
      return `${staleBanner}${buildSummaryMarkup(summaryState.data)}`;
    }

    const langLabel = selectedLang === 'bn' ? 'বাংলা (Bangla)' : 'English';
    const hasWarn = Array.isArray(site.warnings) && site.warnings.length > 0;
    const waitSecs = getCooldownRemaining();
    const btnLabel = waitSecs > 0 ? `Wait ${waitSecs}s` : `Generate ${langLabel} summary`;
    return `<div class="f5-state-box">
      <div class="f5-state-title"><i data-lucide="sparkles"></i><span>Bilingual AI Executive Summary</span></div>
      <div>Generate a screening executive summary for <strong>${escapeHtml(site.name || 'this site')}</strong> in <strong>${escapeHtml(langLabel)}</strong> using verified wind resource, physics yield, and ML upper-range figures${hasWarn ? ' (including site warnings)' : ''}.</div>
      <div class="rowb" style="margin-top:9px">
        <button type="button" class="btn sm primary" data-f5-generate ${waitSecs > 0 ? 'disabled' : ''}><i data-lucide="sparkles"></i>${escapeHtml(btnLabel)}</button>
      </div>
    </div>`;
  }

  function bindSummaryActions(root) {
    if (!root) return;
    root.querySelectorAll('[data-f5-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = normalizeLanguage(btn.dataset.f5Lang);
        handleLanguageSwitch(nextLang);
      });
    });
    root.querySelectorAll('[data-f5-generate]').forEach((btn) => {
      btn.addEventListener('click', () => generateSummary(true));
    });
    root.querySelectorAll('[data-f5-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        summaryAbort?.abort();
        summaryAbort = null;
        summarySeq += 1;
        syncSiteStateFromStore(false);
      });
    });
    root.querySelectorAll('[data-f5-signin]').forEach((btn) => {
      btn.addEventListener('click', openSignInPopover);
    });
  }

  function renderOverviewPanel() {
    const el = document.getElementById('aiSummarySec');
    if (!el) return;

    const site = store.site();
    if (!site) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    el.hidden = false;
    const canGenerate = Api.signedIn && !site.isSample && summaryState.status !== 'syncing';
    const isLoading = summaryState.status === 'loading';
    const hasData = summaryState.status === 'ok' && !!summaryState.data;
    const waitSecs = getCooldownRemaining();

    const header = `<div class="sec-h">
      <h3>AI executive summary</h3>
      <div class="f5-head-actions">
        ${renderLanguageSwitch(!Api.signedIn || site.isSample)}
        ${canGenerate && hasData && !isLoading
          ? `<button type="button" class="btn sm ghost" id="f5SummaryRefresh" data-f5-generate title="Refresh AI summary" ${waitSecs > 0 ? 'disabled' : ''}><i data-lucide="refresh-cw"></i></button>`
          : ''}
      </div>
    </div>`;

    el.innerHTML = `<div class="f5-summary">${header}${renderSummaryBody(site)}</div>`;
    decorateRenderedLinks(el);
    bindSummaryActions(el);
    refreshIcons();
  }

  function buildReportSummaryPanel(site) {
    const canGenerate = Api.signedIn && !site.isSample && summaryState.status !== 'syncing';
    const isLoading = summaryState.status === 'loading';
    const hasData = summaryState.status === 'ok' && !!summaryState.data;
    const waitSecs = getCooldownRemaining();

    const panel = document.createElement('section');
    panel.className = 'dashboard-panel dashboard-panel-wide f5-report-summary';
    panel.setAttribute('aria-label', 'AI executive summary');
    panel.innerHTML = `
      <div class="dashboard-panel-head">
        <div>
          <h2>AI executive summary</h2>
          <p>Screening executive brief grounded in site wind resource, physics yield, and ML upper-range metrics</p>
        </div>
        <div class="f5-head-actions">
          ${renderLanguageSwitch(!Api.signedIn || site.isSample)}
          ${canGenerate && !isLoading
            ? `<button type="button" class="btn sm ghost" data-f5-generate title="${hasData ? 'Refresh AI summary' : 'Generate AI summary'}" ${waitSecs > 0 ? 'disabled' : ''}><i data-lucide="refresh-cw"></i>${hasData ? 'Refresh' : 'Generate'}</button>`
            : ''}
        </div>
      </div>
      ${renderSummaryBody(site)}
    `;
    decorateRenderedLinks(panel);
    bindSummaryActions(panel);
    return panel;
  }

  function updateReportDashboardSummary(site, view, container) {
    if (!site || !container) return;
    if (view !== 'overview') return;

    container.querySelectorAll('.f5-report-summary').forEach((node) => node.remove());

    const panel = buildReportSummaryPanel(site);
    const kpis = container.querySelector('.dashboard-kpis');
    if (kpis) {
      kpis.insertAdjacentElement('afterend', panel);
    } else {
      container.prepend(panel);
    }
    refreshIcons();
  }

  function syncOpenReportDialog() {
    const dialog = document.getElementById('reportDialog');
    if (!dialog?.open) return;
    const site = store.site();
    const container = document.getElementById('dashboardContent');
    const activeBtn = document.querySelector('#dashboardNav [data-dashboard-view][aria-current="page"]');
    const activeView = activeBtn?.dataset.dashboardView || 'overview';
    updateReportDashboardSummary(site, activeView, container);
  }

  function renderAll() {
    renderOverviewPanel();
    syncOpenReportDialog();
  }

  function syncSiteStateFromStore(preserveStaleData = false) {
    if (!preserveStaleData) {
      lastRenderedSummary = null;
    }

    const site = store.site();
    if (!site) {
      summaryAbort?.abort();
      lastRenderedSummary = null;
      summaryState = { status: 'idle', siteKey: '', lang: selectedLang, data: null, error: null, staleNotice: false };
      renderAll();
      return;
    }

    if (!Api.signedIn || site.isSample) {
      summaryAbort?.abort();
      lastRenderedSummary = null;
      summaryState = { status: 'signed_out', siteKey: '', lang: selectedLang, data: null, error: null, staleNotice: false };
      renderAll();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      summaryAbort?.abort();
      summaryState = { status: 'syncing', siteKey: '', lang: selectedLang, data: null, error: null, staleNotice: false };
      renderAll();
      return;
    }

    const nextKey = computeSiteKey(remoteId, site);
    const cKey = cacheKey(nextKey, selectedLang);
    if (summaryCache.has(cKey)) {
      const cached = summaryCache.get(cKey);
      lastRenderedSummary = { remoteId, data: cached };
      summaryState = {
        status: 'ok',
        siteKey: nextKey,
        lang: selectedLang,
        data: cached,
        error: null,
        staleNotice: false,
      };
      renderAll();
      return;
    }

    if (preserveStaleData && lastRenderedSummary && lastRenderedSummary.remoteId === remoteId) {
      summaryState = {
        status: 'ok',
        siteKey: nextKey,
        lang: selectedLang,
        data: lastRenderedSummary.data,
        error: null,
        staleNotice: true,
      };
      renderAll();
      return;
    }

    lastRenderedSummary = null;
    summaryState = { status: 'idle', siteKey: nextKey, lang: selectedLang, data: null, error: null, staleNotice: false };
    renderAll();
  }

  async function generateSummary(force = false) {
    const site = store.site();
    if (!site) return;

    if (!Api.signedIn || site.isSample) {
      summaryState = { status: 'signed_out', siteKey: '', lang: selectedLang, data: null, error: null, staleNotice: false };
      renderAll();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      summaryState = { status: 'syncing', siteKey: '', lang: selectedLang, data: null, error: null, staleNotice: false };
      renderAll();
      return;
    }

    if (getCooldownRemaining() > 0) {
      renderAll();
      return;
    }

    const lang = normalizeLanguage(selectedLang);
    const nextKey = computeSiteKey(remoteId, site);
    const cKey = cacheKey(nextKey, lang);

    if (!force && summaryCache.has(cKey)) {
      summaryState = {
        status: 'ok',
        siteKey: nextKey,
        lang,
        data: summaryCache.get(cKey),
        error: null,
        staleNotice: false,
      };
      renderAll();
      return;
    }

    summaryAbort?.abort();
    const controller = new AbortController();
    summaryAbort = controller;
    const seq = ++summarySeq;

    clearCooldown();
    summaryState = {
      status: 'loading',
      siteKey: nextKey,
      lang,
      data: null,
      error: null,
      staleNotice: false,
    };
    renderAll();

    try {
      const data = await Api.post(
        `/sites/${encodeURIComponent(remoteId)}/summary`,
        buildSummaryPayload(lang),
        { signal: controller.signal, context: 'chat' },
      );
      if (seq !== summarySeq || controller.signal.aborted) return;
      summaryCache.set(cKey, data);
      lastRenderedSummary = { remoteId, data };
      summaryState = {
        status: 'ok',
        siteKey: nextKey,
        lang,
        data,
        error: null,
        staleNotice: false,
      };
      renderAll();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== summarySeq) return;
      const classified = classifySummaryError(err);
      if (classified.kind === 'rate_limit' && classified.retryAfter) {
        startCooldown(classified.retryAfter);
      }
      summaryState = {
        status: 'error',
        siteKey: nextKey,
        lang,
        data: null,
        error: classified,
        staleNotice: false,
      };
      renderAll();
    }
  }

  function handleLanguageSwitch(nextLang) {
    const normalized = normalizeLanguage(nextLang);
    if (normalized === selectedLang && summaryState.status !== 'error') return;

    const wasDisplayedOrLoading = summaryState.status === 'ok' || summaryState.status === 'loading';
    selectedLang = normalized;

    const site = store.site();
    if (!site || !Api.signedIn || site.isSample) {
      syncSiteStateFromStore(false);
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      syncSiteStateFromStore(false);
      return;
    }

    const nextKey = computeSiteKey(remoteId, site);
    const cKey = cacheKey(nextKey, selectedLang);
    if (summaryCache.has(cKey)) {
      summaryAbort?.abort();
      const cached = summaryCache.get(cKey);
      lastRenderedSummary = { remoteId, data: cached };
      summaryState = {
        status: 'ok',
        siteKey: nextKey,
        lang: selectedLang,
        data: cached,
        error: null,
        staleNotice: false,
      };
      renderAll();
      return;
    }

    if (wasDisplayedOrLoading) {
      generateSummary(true);
    } else {
      syncSiteStateFromStore(false);
    }
  }

  /* ------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------ */
  store.on('site:selected', () => {
    summaryAbort?.abort();
    clearCooldown();
    syncSiteStateFromStore(false);
  });

  store.on('sites', ({ siteId, reason }) => {
    if (reason === 'load') {
      syncSiteStateFromStore(false);
      return;
    }
    if (siteId === store.selSite && ['location', 'radius', 'count', 'model', 'layout'].includes(reason)) {
      syncSiteStateFromStore(true);
    }
  });

  store.on('turbine:moved', ({ siteId, final }) => {
    if (siteId === store.selSite && final) {
      syncSiteStateFromStore(true);
    }
  });

  store.on('sites:synced', ({ siteId, ok }) => {
    if (siteId !== store.selSite) return;
    if (ok) {
      syncSiteStateFromStore(true);
    } else if (summaryState.status === 'syncing') {
      summaryState = {
        status: 'error',
        siteKey: '',
        lang: selectedLang,
        data: null,
        error: {
          kind: 'error',
          title: 'Site sync failed',
          message: 'Site changes failed to save. Retry once saved.',
          retryAfter: null,
          requiresSignIn: false,
          canRetry: false,
        },
        staleNotice: false,
      };
      renderAll();
    }
  });

  store.on('ui:dashboard', ({ site, view, el }) => {
    updateReportDashboardSummary(site, view, el);
  });

  Api.onChange((signedIn) => {
    if (!signedIn) {
      summaryAbort?.abort();
      clearCooldown();
      summaryCache.clear();
      lastRenderedSummary = null;
    }
    syncSiteStateFromStore(false);
  });

  Api.onStatus(() => {
    if (summaryState.status === 'loading') {
      renderAll();
    }
  });

  syncSiteStateFromStore(false);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF5Features();
  } else {
    window.addEventListener('DOMContentLoaded', mountF5Features, { once: true });
  }
}
