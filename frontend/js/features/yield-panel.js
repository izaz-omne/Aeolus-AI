/**
 * Step F3: Screening Yield Panel (Physics Lower Estimate + AI Upper-Range Scenario).
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoint (snake_case):
 * - GET /api/v1/sites/{site_id}/yield/ml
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

/** Format AI correction scaling factor (e.g. 2.46×). */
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

/** Convert a capacity-factor MAE fraction into a percentage string. */
export function formatMaePercent(fraction) {
  return formatPercent(fraction, 1);
}

/**
 * Compute clamped percentage positions for the compact Physics vs AI CF comparison bar.
 */
export function computeCfBarPositions(physicsCf, correctedCf, rangeCf) {
  const toPct = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v * 100) : null);
  const phys = toPct(physicsCf);
  const corr = toPct(correctedCf);
  const low = toPct(rangeCf?.low);
  const high = toPct(rangeCf?.high);

  const candidates = [phys, corr, low, high].filter((v) => v !== null);
  const maxRaw = candidates.length ? Math.max(...candidates) : 40;
  let maxScale = Math.max(40, Math.ceil(maxRaw / 10) * 10);
  if (maxRaw <= 100) {
    maxScale = Math.min(100, maxScale);
  }

  const clampPos = (pct) => (pct === null ? null : Math.max(0, Math.min(100, (pct / maxScale) * 100)));
  const rangeLeft = clampPos(low);
  const rangeRight = clampPos(high);
  const rangeWidth = rangeLeft !== null && rangeRight !== null
    ? Math.max(2, Math.max(0, rangeRight - rangeLeft))
    : null;

  return {
    maxScale,
    physicsPct: clampPos(phys),
    correctedPct: clampPos(corr),
    rangeLeftPct: rangeLeft,
    rangeWidthPct: rangeWidth,
  };
}

/** Classify an ApiError or generic error into an explicit UI state descriptor. */
export function classifyYieldError(err, fallbackMsg = 'Unable to load screening yield right now.') {
  const status = err?.status ?? 0;
  const retryAfter = err?.retryAfter ?? null;
  if (err?.isAuthError || status === 401) {
    return {
      kind: 'auth',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again.',
      retryAfter,
    };
  }
  if (err?.isNotFound || status === 404) {
    return {
      kind: 'not_found',
      message: err?.friendlyMessage || 'Screening yield data was not found for this site.',
      retryAfter,
    };
  }
  if (status === 422) {
    return {
      kind: 'validation',
      message: err?.friendlyMessage || 'Invalid site configuration for screening yield calculation.',
      retryAfter,
    };
  }
  if (err?.isRateLimited || status === 429) {
    const wait = retryAfter ? ` Please wait ${retryAfter} seconds and retry.` : ' Please wait a moment and retry.';
    return {
      kind: 'rate_limit',
      message: err?.friendlyMessage || `Rate limit reached.${wait}`,
      retryAfter,
    };
  }
  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      message: err?.friendlyMessage || 'The server took too long while waking up. Please retry.',
      retryAfter,
    };
  }
  if (err?.isUnavailable || status === 502 || status === 503 || status === 504) {
    return {
      kind: 'unavailable',
      message: err?.friendlyMessage || 'The server is waking up or temporarily unavailable. Please retry.',
      retryAfter,
    };
  }
  if (err?.isNetworkError) {
    return {
      kind: 'network',
      message: err?.friendlyMessage || 'Can’t reach the backend server. Check your connection and retry.',
      retryAfter,
    };
  }
  return {
    kind: 'error',
    message: err?.friendlyMessage || err?.message || fallbackMsg,
    retryAfter,
  };
}

/**
 * Pure HTML builder for SiteYieldMLOut (GET /api/v1/sites/{site_id}/yield/ml).
 * Always renders Physics Screening Yield side-by-side with the AI-Corrected Upper-Range Scenario.
 */
export function buildYieldMarkup(data, options = {}) {
  if (!data || typeof data !== 'object') {
    return '<div class="f3-state-box">No screening yield data available.</div>';
  }

  const ref = data.matched_reference || {};
  const range = data.range_cf || {};
  const model = data.model || {};
  const isExtrapolating = data.extrapolating === true;
  const nTurbines = typeof data.n_turbines === 'number' && Number.isFinite(data.n_turbines)
    ? data.n_turbines
    : null;
  const zeroTurbines = nTurbines === 0;
  const disclaimerText = (typeof data.disclaimer === 'string' && data.disclaimer.trim())
    ? data.disclaimer
    : DEFAULT_DISCLAIMER;

  const physGwh = formatGwhHint(data.physics_aep_mwh);
  const mlGwh = formatGwhHint(data.corrected_aep_mwh);
  const bar = computeCfBarPositions(data.physics_cf, data.corrected_cf, range);

  const extrapBanner = isExtrapolating
    ? `<div class="f3-extrap-banner" role="alert">
        <i data-lucide="triangle-alert"></i>
        <div>
          <span class="f3-extrap-badge">EXTRAPOLATING</span>
          <span>Site mean wind speed (${formatNumber(data.mean_ws_ms, 2)} m/s) is below the US training wind-speed range (4.06–7.30 m/s). Treat the AI upper-range estimate with extra caution.</span>
        </div>
      </div>`
    : '';

  const zeroTurbineNotice = zeroTurbines
    ? `<div class="f3-zero-note" role="status">
        <i data-lucide="info"></i>
        <span>0 turbines configured — annual output is 0 MWh/yr while capacity factor reflects per-turbine screening performance (${escapeHtml(data.turbine_class_id || '—')}).</span>
      </div>`
    : '';

  const cfTrackHtml = `
    <div class="f3-cf-bar" aria-label="Capacity factor comparison">
      <div class="f3-cf-bar-head">
        <span>Capacity factor spread</span>
        <span class="mono">0% – ${bar.maxScale}%</span>
      </div>
      <div class="f3-cf-track">
        ${bar.rangeLeftPct !== null && bar.rangeWidthPct !== null
          ? `<div class="f3-cf-band" style="left:${bar.rangeLeftPct.toFixed(1)}%;width:${bar.rangeWidthPct.toFixed(1)}%" title="AI uncertainty band: ${formatPercent(range.low, 1)} – ${formatPercent(range.high, 1)}"></div>`
          : ''}
        ${bar.physicsPct !== null
          ? `<div class="f3-cf-mark is-physics" style="left:${bar.physicsPct.toFixed(1)}%" title="Physics CF: ${formatPercent(data.physics_cf, 1)}"></div>`
          : ''}
        ${bar.correctedPct !== null
          ? `<div class="f3-cf-mark is-ml" style="left:${bar.correctedPct.toFixed(1)}%" title="AI upper-range CF: ${formatPercent(data.corrected_cf, 1)}"></div>`
          : ''}
      </div>
      <div class="f3-cf-legend">
        <span><i class="is-physics"></i>Physics ${formatPercent(data.physics_cf, 1)}</span>
        <span><i class="is-band"></i>AI band ${formatPercent(range.low, 1)}–${formatPercent(range.high, 1)}</span>
        <span><i class="is-ml"></i>AI ${formatPercent(data.corrected_cf, 1)}</span>
      </div>
    </div>
  `;

  // Physics with the wind raised or lowered as at the sites in Bangladesh where wind was measured. Not AI.
  const local = data.local_band;
  const localHtml = local ? `
    <div class="f3-context-strip">
      <div class="f3-context-row">
        <span>Range from <strong>${escapeHtml(local.sites)} measured sites</strong> in Bangladesh</span>
        <span class="mono">${escapeHtml(formatPercent(local.low, 1))} – ${escapeHtml(formatPercent(local.high, 1))}</span>
      </div>
      <p class="f3-caveat">${escapeHtml(local.note)}</p>
    </div>` : '';

  const provenanceRows = [
    model.trained_on != null ? `<span><b>Trained on:</b> ${escapeHtml(model.trained_on)} US farms</span>` : '',
    model.physics_mae_cf != null ? `<span><b>Physics MAE:</b> ${formatMaePercent(model.physics_mae_cf)} CF</span>` : '',
    model.loo_mae_cf != null ? `<span><b>LOO AI MAE:</b> ${formatMaePercent(model.loo_mae_cf)} CF</span>` : '',
  ].filter(Boolean).join('');

  return `
    ${extrapBanner}
    ${zeroTurbineNotice}
    <div class="f3-context-strip">
      <div class="f3-context-row">
        <span>Ref: <strong>${escapeHtml(ref.name || '—')}</strong> (${escapeHtml(ref.code || '—')}, ${escapeHtml(ref.state || '—')})</span>
        <span class="mono">${escapeHtml(formatDistance(ref.distance_m))}</span>
      </div>
      <div class="f3-context-row">
        <span>${nTurbines !== null ? escapeHtml(nTurbines) : '—'} × <strong>${escapeHtml(data.turbine_class_id || '—')}</strong> · ${escapeHtml(formatRatedPower(data.rated_power_kw))}</span>
        <span class="mono">${formatNumber(data.mean_ws_ms, 2)} m/s mean</span>
      </div>
    </div>
    <div class="f3-compare-grid${options.compact ? ' is-compact' : ''}">
      <article class="f3-card is-physics" aria-label="Physics Screening Yield">
        <div class="f3-card-head">
          <span class="f3-card-title">Physics screening</span>
          <span class="f3-card-tag">Lower baseline</span>
        </div>
        <div class="f3-card-sub">Conservative Lower Estimate</div>
        <div class="f3-aep-val">${escapeHtml(formatMwh(data.physics_aep_mwh))}<small>MWh/yr</small></div>
        ${physGwh ? `<div class="f3-gwh-hint mono">${escapeHtml(physGwh)}</div>` : ''}
        <dl class="f3-card-dl">
          <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(data.physics_cf, 1))}</dd></div>
          <div><dt>Basis</dt><dd>ERA5 Weibull + power curve</dd></div>
        </dl>
      </article>
      <article class="f3-card is-ml${isExtrapolating ? ' is-extrap' : ''}" aria-label="AI-Corrected Upper-Range Scenario">
        <div class="f3-card-head">
          <span class="f3-card-title">AI upper-range</span>
          ${isExtrapolating
            ? '<span class="f3-extrap-pill">EXTRAPOLATING</span>'
            : '<span class="f3-card-tag is-ml">US wind farms</span>'}
        </div>
        <div class="f3-card-sub">Upper-range scenario learned from US wind farms</div>
        <div class="f3-aep-val">${escapeHtml(formatMwh(data.corrected_aep_mwh))}<small>MWh/yr</small></div>
        ${mlGwh ? `<div class="f3-gwh-hint mono">${escapeHtml(mlGwh)}</div>` : ''}
        <dl class="f3-card-dl">
          <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(data.corrected_cf, 1))}</dd></div>
          <div><dt>Correction factor</dt><dd class="mono">${escapeHtml(formatFactor(data.factor))}</dd></div>
          <div><dt>Uncertainty band</dt><dd class="mono">${escapeHtml(formatPercent(range.low, 1))} – ${escapeHtml(formatPercent(range.high, 1))}</dd></div>
        </dl>
      </article>
    </div>
    ${cfTrackHtml}
    ${localHtml}
    ${(provenanceRows || data.caveat) ? `
      <div class="f3-provenance">
        ${provenanceRows ? `<div class="f3-prov-metrics">${provenanceRows}</div>` : ''}
        ${data.caveat ? `<p class="f3-caveat">${escapeHtml(data.caveat)}</p>` : ''}
      </div>
    ` : ''}
    <div class="f3-disclaimer" role="note">
      <i data-lucide="info"></i>
      <div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div>
    </div>
  `;
}

function injectF3Styles() {
  if (document.getElementById('aeolus-f3-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f3-styles';
  style.textContent = `
    .f3-yield{border-top:1px solid var(--line);padding-top:14px;margin-top:14px}
    .f3-yield-actions{display:flex;align-items:center;gap:6px}
    .f3-extrap-banner{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;margin-bottom:10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 65%,var(--line2));background:color-mix(in srgb,var(--warn) 14%,var(--panel2));font-size:11.5px;line-height:1.4;color:var(--text)}
    .f3-extrap-banner svg{color:var(--warn);flex:none;margin-top:2px}
    .f3-extrap-badge,.f3-extrap-pill{display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-family:var(--mono);font-size:9.5px;font-weight:600;letter-spacing:.05em;background:color-mix(in srgb,var(--warn) 22%,transparent);border:1px solid color-mix(in srgb,var(--warn) 65%,transparent);color:var(--warn);white-space:nowrap}
    .f3-extrap-badge{margin-right:6px}
    .f3-zero-note{display:flex;align-items:flex-start;gap:7px;padding:7px 9px;margin-bottom:10px;border-radius:6px;border:1px solid var(--line2);background:var(--panel2);font-size:11px;line-height:1.4;color:var(--text2)}
    .f3-zero-note svg{color:var(--accent);flex:none;margin-top:1px}
    .f3-context-strip{display:flex;flex-direction:column;gap:4px;padding:7px 9px;margin-bottom:10px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:11px;color:var(--text2)}
    .f3-context-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .f3-context-row strong{color:var(--text);font-weight:500}
    .f3-context-row .mono{color:var(--accent);font-size:10.5px;white-space:nowrap}
    .f3-compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px}
    .f3-card{padding:9px 10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;gap:5px;min-width:0}
    .f3-card.is-physics{border-top:2px solid var(--accent)}
    .f3-card.is-ml{border-top:2px solid var(--ok);background:color-mix(in srgb,var(--accent-weak) 55%,var(--bg2))}
    .f3-card.is-ml.is-extrap{border-top-color:var(--warn)}
    .f3-card-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .f3-card-title{font-size:11.5px;font-weight:600;color:var(--text)}
    .f3-card-tag{font-size:9.5px;padding:1px 5px;border-radius:4px;border:1px solid var(--line2);background:var(--panel);color:var(--text2);white-space:nowrap}
    .f3-card-tag.is-ml{border-color:color-mix(in srgb,var(--ok) 45%,var(--line2));color:var(--ok)}
    .f3-card-sub{font-size:10px;line-height:1.35;color:var(--muted)}
    .f3-aep-val{font-family:var(--mono);font-size:18px;font-weight:600;line-height:1.15;color:var(--text);font-variant-numeric:tabular-nums;margin-top:2px}
    .f3-aep-val small{display:block;font-family:var(--font);font-size:10px;font-weight:400;color:var(--muted);margin-top:2px}
    .f3-gwh-hint{font-size:10px;color:var(--text2)}
    .f3-card-dl{margin:4px 0 0;padding-top:6px;border-top:1px dashed var(--line);display:flex;flex-direction:column;gap:4px}
    .f3-card-dl div{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-size:10.5px}
    .f3-card-dl dt{color:var(--muted)}
    .f3-card-dl dd{margin:0;color:var(--text);text-align:right}
    .f3-cf-bar{padding:8px 9px;border:1px solid var(--line);border-radius:7px;background:var(--bg2);margin-bottom:10px}
    .f3-cf-bar-head{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:var(--muted);margin-bottom:7px}
    .f3-cf-track{position:relative;height:12px;border-radius:6px;background:var(--panel);border:1px solid var(--line2);overflow:visible}
    .f3-cf-band{position:absolute;top:2px;bottom:2px;border-radius:4px;background:color-mix(in srgb,var(--ok) 28%,transparent);border:1px solid color-mix(in srgb,var(--ok) 60%,transparent)}
    .f3-cf-mark{position:absolute;top:-2px;bottom:-2px;width:3px;border-radius:2px;transform:translateX(-50%)}
    .f3-cf-mark.is-physics{background:var(--accent)}
    .f3-cf-mark.is-ml{background:var(--ok)}
    .f3-cf-legend{display:flex;flex-wrap:wrap;gap:6px 10px;margin-top:7px;font-size:10px;color:var(--text2)}
    .f3-cf-legend span{display:inline-flex;align-items:center;gap:4px}
    .f3-cf-legend i{width:8px;height:8px;border-radius:2px;display:inline-block}
    .f3-cf-legend i.is-physics{background:var(--accent)}
    .f3-cf-legend i.is-band{background:color-mix(in srgb,var(--ok) 35%,transparent);border:1px solid var(--ok)}
    .f3-cf-legend i.is-ml{background:var(--ok)}
    .f3-provenance{padding:8px 9px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:10.5px;line-height:1.45;color:var(--text2);margin-bottom:10px}
    .f3-prov-metrics{display:flex;flex-wrap:wrap;gap:4px 10px;margin-bottom:4px}
    .f3-prov-metrics b{color:var(--text);font-weight:500}
    .f3-caveat{margin:0;color:var(--muted)}
    .f3-disclaimer{display:flex;align-items:flex-start;gap:7px;padding:7px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line2));background:color-mix(in srgb,var(--warn) 8%,var(--panel2));font-size:11px;line-height:1.4;color:var(--text2)}
    .f3-disclaimer svg{color:var(--warn);flex:none;margin-top:1px}
    .f3-disclaimer strong{color:var(--warn);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.05em;margin-right:4px}
    .f3-state-box{border:1px dashed var(--line2);border-radius:7px;padding:11px;font-size:12px;line-height:1.45;color:var(--text2);background:var(--bg2)}
    .f3-state-box.is-warn{border-color:color-mix(in srgb,var(--warn) 45%,var(--line2))}
    .f3-state-box.is-err{border-color:color-mix(in srgb,var(--danger) 45%,var(--line2))}
    .f3-state-title{display:flex;align-items:center;gap:6px;font-weight:500;color:var(--text);margin-bottom:4px}
    .f3-state-box.is-warn .f3-state-title svg{color:var(--warn)}
    .f3-state-box.is-err .f3-state-title svg{color:var(--danger)}
    .f3-skel-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}
    .f3-skel-card{padding:10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2)}
    .f3-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.f3-spin{animation:none}}
    .f3-report-yield{
      --bg2:#0c1218;--panel:#101820;--panel2:#131d26;--line:#27333d;--line2:#34414c;
      --text:#e3eaf0;--text2:#a8b5c0;--muted:#8696a4;--accent:#51c6bb;
      --accent-weak:rgba(81,198,187,.14);--warn:#f2b350;--danger:#f06a6a;--ok:#58d38c;
      margin-bottom:12px;color:var(--text);
    }
    .f3-report-yield .f3-aep-val{font-size:21px}
    .f3-report-yield .f3-aep-val small{display:inline;margin-left:5px}
    @media(max-width:420px){
      .f3-compare-grid,.f3-skel-grid{grid-template-columns:1fr}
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

function mountF3Features() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  injectF3Styles();

  const yieldCache = new Map();
  let yieldState = { status: 'idle', key: '', data: null, error: null };
  let yieldAbort = null;
  let yieldSeq = 0;

  function resolveRemoteSiteId(site) {
    if (!site || site.isSample) return null;
    const syncedId = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(syncedId)) return syncedId;
    if (isUuid(site.id)) return site.id;
    return null;
  }

  function yieldCacheKey(remoteId, site) {
    const count = Array.isArray(site.turbines) ? site.turbines.length : (Number(site.count) || 0);
    return `${remoteId}:${site.model || ''}:${count}:${Number(site.lat).toFixed(5)},${Number(site.lon).toFixed(5)}`;
  }

  function renderYieldBody(site) {
    if (!Api.signedIn || site.isSample) {
      return `<div class="f3-state-box">
        <div class="f3-state-title"><i data-lucide="lock"></i><span>Sample site (signed out)</span></div>
        <div>Sign in to view screening physics yield and the AI-corrected upper-range scenario (with uncertainty range and extrapolation warnings) for saved Bangladesh sites.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" data-f3-signin>Sign in</button></div>
      </div>`;
    }

    if (yieldState.status === 'syncing' || yieldState.status === 'loading') {
      const msg = yieldState.status === 'syncing'
        ? 'Saving site changes before recalculating screening yield…'
        : Api.isWaking
          ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
          : 'Loading screening yield (physics + AI)…';
      return `<div class="f3-state-box">
        <div class="f3-state-title"><i data-lucide="loader-circle" class="f3-spin"></i><span>${escapeHtml(msg)}</span></div>
      </div>
      <div class="f3-skel-grid">
        <div class="f3-skel-card"><div class="skel" style="width:60%;height:12px"></div><div class="skel" style="width:80%;height:22px;margin-top:8px"></div><div class="skel" style="width:70%;margin-top:8px"></div></div>
        <div class="f3-skel-card"><div class="skel" style="width:65%;height:12px"></div><div class="skel" style="width:80%;height:22px;margin-top:8px"></div><div class="skel" style="width:70%;margin-top:8px"></div></div>
      </div>`;
    }

    if (yieldState.status === 'error' && yieldState.error) {
      const err = yieldState.error;
      const cls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const action = err.kind === 'auth'
        ? '<button type="button" class="btn sm" data-f3-signin>Sign in</button>'
        : '<button type="button" class="btn sm" data-f3-retry><i data-lucide="refresh-cw"></i>Retry</button>';
      return `<div class="f3-state-box ${cls}">
        <div class="f3-state-title"><i data-lucide="triangle-alert"></i><span>Screening yield unavailable</span></div>
        <div>${escapeHtml(err.message)}</div>
        <div class="rowb" style="margin-top:8px">${action}</div>
      </div>`;
    }

    if (yieldState.status === 'ok' && yieldState.data) {
      return buildYieldMarkup(yieldState.data);
    }

    return `<div class="f3-state-box">
      <div class="f3-state-title"><i data-lucide="loader-circle" class="f3-spin"></i><span>Preparing screening yield…</span></div>
    </div>`;
  }

  function bindYieldActions(root) {
    if (!root) return;
    root.querySelectorAll('[data-f3-refresh]').forEach((btn) => {
      btn.addEventListener('click', () => loadYield(true));
    });
    root.querySelectorAll('[data-f3-retry]').forEach((btn) => {
      btn.addEventListener('click', () => loadYield(true));
    });
    root.querySelectorAll('[data-f3-signin]').forEach((btn) => {
      btn.addEventListener('click', openSignInPopover);
    });
  }

  function renderYieldPanel() {
    const el = document.getElementById('yieldSec');
    if (!el) return;

    const site = store.site();
    if (!site) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    el.hidden = false;
    const canRefresh = Api.signedIn && !site.isSample;
    const header = `<div class="sec-h">
      <h3>Screening yield</h3>
      <div class="f3-yield-actions">
        <span class="badge acc"><i></i>Physics + AI</span>
        ${canRefresh ? '<button type="button" class="btn sm ghost" id="f3YieldRefresh" data-f3-refresh title="Refresh screening yield"><i data-lucide="refresh-cw"></i></button>' : ''}
      </div>
    </div>`;

    el.innerHTML = `<div class="f3-yield">${header}${renderYieldBody(site)}</div>`;
    bindYieldActions(el);
    refreshIcons();
  }

  function buildReportYieldPanel(site) {
    const canRefresh = Api.signedIn && !site.isSample;
    const panel = document.createElement('section');
    panel.className = 'dashboard-panel dashboard-panel-wide f3-report-yield';
    panel.setAttribute('aria-label', 'Screening yield comparison');
    panel.innerHTML = `
      <div class="dashboard-panel-head">
        <div>
          <h2>Screening yield (physics vs AI upper-range)</h2>
          <p>Conservative ERA5 physics baseline alongside the US-trained AI upper-range scenario</p>
        </div>
        ${canRefresh ? '<button type="button" class="btn sm ghost" data-f3-refresh title="Refresh screening yield"><i data-lucide="refresh-cw"></i>Refresh</button>' : ''}
      </div>
      ${renderYieldBody(site)}
    `;
    bindYieldActions(panel);
    return panel;
  }

  function updateReportDashboardYield(site, view, container) {
    if (!site || !container) return;
    if (view !== 'aep' && view !== 'overview') return;

    container.querySelectorAll('.f3-report-yield').forEach((node) => node.remove());

    if (view === 'aep') {
      const highlight = container.querySelector('.dashboard-aep-highlight');
      const statusEl = container.querySelector('.dashboard-aep-status');
      if (statusEl && Api.signedIn && !site.isSample && yieldState.status === 'ok' && yieldState.data) {
        statusEl.innerHTML = '<strong>Screening yield loaded (not bankable)</strong><span>Physics and AI screening estimates are shown below; bankable P50/P75/P90 exceedance figures remain unassessed.</span>';
      }
      const panel = buildReportYieldPanel(site);
      if (highlight) {
        highlight.insertAdjacentElement('afterend', panel);
      } else {
        container.prepend(panel);
      }
      refreshIcons();
      return;
    }

    if (view === 'overview' && Api.signedIn && !site.isSample) {
      const grid = container.querySelector('.dashboard-grid');
      const panel = buildReportYieldPanel(site);
      if (grid) {
        grid.appendChild(panel);
      } else {
        container.appendChild(panel);
      }
      refreshIcons();
    }
  }

  function syncOpenReportDialog() {
    const dialog = document.getElementById('reportDialog');
    if (!dialog?.open) return;
    const site = store.site();
    const container = document.getElementById('dashboardContent');
    const activeBtn = document.querySelector('#dashboardNav [data-dashboard-view][aria-current="page"]');
    const activeView = activeBtn?.dataset.dashboardView || 'overview';
    updateReportDashboardYield(site, activeView, container);
  }

  async function loadYield(force = false) {
    const site = store.site();
    if (!site) {
      yieldAbort?.abort();
      yieldState = { status: 'idle', key: '', data: null, error: null };
      renderYieldPanel();
      return;
    }

    if (!Api.signedIn || site.isSample) {
      yieldAbort?.abort();
      yieldState = { status: 'signed_out', key: '', data: null, error: null };
      renderYieldPanel();
      syncOpenReportDialog();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      yieldAbort?.abort();
      yieldState = { status: 'syncing', key: '', data: null, error: null };
      renderYieldPanel();
      syncOpenReportDialog();
      return;
    }

    const key = yieldCacheKey(remoteId, site);
    if (!force && yieldCache.has(key)) {
      yieldAbort?.abort();
      yieldState = { status: 'ok', key, data: yieldCache.get(key), error: null };
      renderYieldPanel();
      syncOpenReportDialog();
      return;
    }

    if (!force && yieldState.status === 'loading' && yieldState.key === key) {
      return;
    }

    yieldAbort?.abort();
    const controller = new AbortController();
    yieldAbort = controller;
    const seq = ++yieldSeq;
    yieldState = { status: 'loading', key, data: null, error: null };
    renderYieldPanel();
    syncOpenReportDialog();

    try {
      const data = await Api.get(`/sites/${encodeURIComponent(remoteId)}/yield/ml`, {
        signal: controller.signal,
      });
      if (seq !== yieldSeq || controller.signal.aborted) return;
      yieldCache.set(key, data);
      yieldState = { status: 'ok', key, data, error: null };
      renderYieldPanel();
      syncOpenReportDialog();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== yieldSeq) return;
      yieldState = {
        status: 'error',
        key,
        data: null,
        error: classifyYieldError(err, 'Could not load screening yield.'),
      };
      renderYieldPanel();
      syncOpenReportDialog();
    }
  }

  /* ------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------ */
  store.on('site:selected', () => {
    loadYield(false);
  });

  store.on('sites', ({ siteId, reason }) => {
    if (reason === 'load') {
      loadYield(false);
      return;
    }
    if (siteId === store.selSite && ['location', 'radius', 'count', 'model', 'layout'].includes(reason)) {
      loadYield(false);
    }
  });

  store.on('turbine:moved', ({ siteId, final }) => {
    if (siteId === store.selSite && final) {
      loadYield(false);
    }
  });

  store.on('sites:synced', ({ siteId, ok }) => {
    if (siteId !== store.selSite) return;
    if (ok) {
      loadYield(true);
    } else if (yieldState.status === 'syncing') {
      yieldState = {
        status: 'error',
        key: '',
        data: null,
        error: { kind: 'error', message: 'Site changes failed to save. Retry once saved.', retryAfter: null },
      };
      renderYieldPanel();
      syncOpenReportDialog();
    }
  });

  store.on('ui:dashboard', ({ site, view, el }) => {
    updateReportDashboardYield(site, view, el);
  });

  Api.onChange((signedIn) => {
    if (!signedIn) {
      yieldAbort?.abort();
      yieldCache.clear();
      yieldState = { status: 'signed_out', key: '', data: null, error: null };
    }
    loadYield(false);
  });

  Api.onStatus(() => {
    if (yieldState.status === 'loading') {
      renderYieldPanel();
      syncOpenReportDialog();
    }
  });

  loadYield(false);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF3Features();
  } else {
    window.addEventListener('DOMContentLoaded', mountF3Features, { once: true });
  }
}
