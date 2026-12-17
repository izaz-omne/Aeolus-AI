/**
 * Step F6: Bangladesh 10-Site Ranking + Non-Mutating What-If Simulator.
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoints:
 * - GET   /api/v1/turbine-classes                    (camelCase + D, H)
 * - GET   /api/v1/reference-sites/rank               (snake_case)
 * - POST  /api/v1/sites/{site_id}/what-if            (snake_case)
 * - PATCH /api/v1/sites/{site_id}                    (camelCase SitePatch)
 */

import { Api } from '../api.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';
const EARTH_RADIUS_M = 6371008.8;
const DEG = Math.PI / 180;

export const SORT_OPTIONS = Object.freeze([
  { value: 'physics_cf', label: 'Physics CF (lower baseline)' },
  { value: 'corrected_cf', label: 'ML Upper-Range CF' },
  { value: 'mean_ws_ms', label: 'Mean wind speed (m/s)' },
  { value: 'physics_aep_mwh', label: 'Physics AEP (MWh/yr)' },
  { value: 'corrected_aep_mwh', label: 'ML Upper-Range AEP (MWh/yr)' },
]);

export const DEFAULT_TURBINE_CLASSES = Object.freeze([
  { id: 'g36', name: '3.6 MW class', D: 120, H: 90, rated: 3600 },
  { id: 'g45', name: '4.5 MW class', D: 145, H: 105, rated: 4500 },
  { id: 'g62', name: '6.2 MW class', D: 170, H: 125, rated: 6200 },
]);

const SORT_OPTION_VALUES = new Set(SORT_OPTIONS.map((o) => o.value));

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function normalizeName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const dp = (lat2 - lat1) * DEG;
  const dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2
    + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/** Validate UUID string for backend site IDs. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/** Normalize ranking sort_by query parameter to a verified enum value. */
export function normalizeSortBy(value) {
  const clean = typeof value === 'string' ? value.trim() : '';
  return SORT_OPTION_VALUES.has(clean) ? clean : 'physics_cf';
}

/** Normalize turbine_class_id against known class IDs (defaults to 'g36'). */
export function normalizeTurbineClassId(value, availableIds = null) {
  const clean = typeof value === 'string' ? value.trim() : '';
  const validSet = Array.isArray(availableIds) && availableIds.length
    ? new Set(availableIds.map((id) => String(id).trim()).filter(Boolean))
    : new Set(DEFAULT_TURBINE_CLASSES.map((c) => c.id));
  if (clean && validSet.has(clean)) return clean;
  if (validSet.has('g36')) return 'g36';
  const first = validSet.values().next().value;
  return first || 'g36';
}

/** Build the verified GET /reference-sites/rank path with query params. */
export function buildRankQueryPath(sortBy = 'physics_cf', turbineClassId = 'g36') {
  const s = normalizeSortBy(sortBy);
  const t = typeof turbineClassId === 'string' && turbineClassId.trim()
    ? turbineClassId.trim().slice(0, 32)
    : 'g36';
  return `/reference-sites/rank?sort_by=${encodeURIComponent(s)}&turbine_class_id=${encodeURIComponent(t)}`;
}

/** Build validated WhatIfIn payload for POST /sites/{site_id}/what-if. */
export function buildWhatIfPayload(count, turbineClassId = null) {
  const num = Number(count);
  if (!Number.isInteger(num) || num < 1 || num > 80) {
    throw new RangeError('Turbine count must be an integer between 1 and 80.');
  }
  const payload = { count: num };
  if (typeof turbineClassId === 'string' && turbineClassId.trim()) {
    payload.turbine_class_id = turbineClassId.trim().slice(0, 32);
  }
  return payload;
}

export const WHATIF_COUNT_MIN = 1;
export const WHATIF_COUNT_MAX = 80;

export const WHATIF_PRESETS = Object.freeze([
  { id: 'half', kind: 'count', multiplier: 0.5, shortLabel: 'Half' },
  { id: 'x1.5', kind: 'count', multiplier: 1.5, shortLabel: '+50%' },
  { id: 'x2', kind: 'count', multiplier: 2, shortLabel: '×2' },
  { id: 'g45', kind: 'class', turbineClassId: 'g45', label: 'Try 4.5 MW (g45)' },
  { id: 'g62', kind: 'class', turbineClassId: 'g62', label: 'Try 6.2 MW (g62)' },
]);

/** Extract the saved baseline { count, turbine_class_id } for what-if presets. */
export function getWhatIfBaseline(site, availableIds = null) {
  const rawCount = Number(site?.count);
  const count = Number.isFinite(rawCount) && rawCount >= WHATIF_COUNT_MIN
    ? Math.min(WHATIF_COUNT_MAX, Math.round(rawCount))
    : 10;
  const turbine_class_id = normalizeTurbineClassId(site?.model, availableIds);
  return { count, turbine_class_id };
}

/**
 * Build one-click what-if presets starting fresh from the saved site baseline.
 * Uses only WhatIfIn parameters (count, turbine_class_id) and never runs yield math.
 */
export function buildWhatIfPresets(site, availableIds = null) {
  const baseline = getWhatIfBaseline(site, availableIds);
  const validSet = Array.isArray(availableIds) && availableIds.length
    ? new Set(availableIds.map((id) => String(id).trim()).filter(Boolean))
    : new Set(DEFAULT_TURBINE_CLASSES.map((c) => c.id));

  const presets = [];
  for (const def of WHATIF_PRESETS) {
    if (def.kind === 'count') {
      const rawScaled = baseline.count * def.multiplier;
      const rounded = Math.round(rawScaled);
      const cappedMax = rounded > WHATIF_COUNT_MAX;
      const cappedMin = rawScaled < WHATIF_COUNT_MIN;
      const count = Math.min(WHATIF_COUNT_MAX, Math.max(WHATIF_COUNT_MIN, rounded));
      let label;
      if (cappedMax) label = `${def.shortLabel} · ${WHATIF_COUNT_MAX} max (capped)`;
      else if (cappedMin) label = `${def.shortLabel} · ${WHATIF_COUNT_MIN} min (capped)`;
      else label = `${def.shortLabel} (${count})`;
      const payload = buildWhatIfPayload(count, baseline.turbine_class_id);
      presets.push({
        id: def.id,
        label,
        count,
        turbine_class_id: baseline.turbine_class_id,
        capped: cappedMax || cappedMin,
        cappedMax,
        cappedMin,
        payload,
      });
    } else if (def.kind === 'class' && validSet.has(def.turbineClassId)) {
      const payload = buildWhatIfPayload(baseline.count, def.turbineClassId);
      presets.push({
        id: def.id,
        label: def.label,
        count: baseline.count,
        turbine_class_id: def.turbineClassId,
        capped: false,
        cappedMax: false,
        cappedMin: false,
        payload,
      });
    }
  }
  return presets;
}

/** Resolve a single preset by ID from the saved site baseline, or null if unavailable. */
export function resolveWhatIfPreset(presetId, site, availableIds = null) {
  return buildWhatIfPresets(site, availableIds).find((p) => p.id === presetId) || null;
}

/**
 * Build a minimal camelCase SitePatch containing ONLY changed keys from { count, model }.
 * Never emits turbine_class_id and never emits null/undefined values.
 */
export function buildSitePatch(site, scenario) {
  if (!site || typeof site !== 'object' || !scenario || typeof scenario !== 'object') {
    return {};
  }
  const patch = {};
  const nextCount = Number(scenario.n_turbines);
  const currentCount = Number(site.count);
  if (Number.isInteger(nextCount) && nextCount >= 1 && nextCount <= 80 && nextCount !== currentCount) {
    patch.count = nextCount;
  }
  const nextModel = typeof scenario.turbine_class_id === 'string' ? scenario.turbine_class_id.trim() : '';
  const currentModel = typeof site.model === 'string' ? site.model.trim() : '';
  if (nextModel && nextModel !== currentModel) {
    patch.model = nextModel;
  }
  return patch;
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
  if (typeof mwh !== 'number' || !Number.isFinite(mwh) || Math.abs(mwh) < 1000) return '';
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

/** Format rated power in kW with MW equivalent. */
export function formatRatedPower(kw) {
  if (typeof kw !== 'number' || !Number.isFinite(kw)) return '—';
  const mw = (kw / 1000).toFixed(1);
  return `${Math.round(kw).toLocaleString('en-US')} kW (${mw} MW)`;
}

/** Format distance in metres (<1000) or kilometres (>=1000). */
export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(2) : km.toFixed(1)} km`;
}

/** Convert a capacity-factor MAE fraction into a percentage string. */
export function formatMaePercent(fraction) {
  return formatPercent(fraction, 1);
}

/** Format a signed numeric delta (+5, -3, 0). */
export function formatSignedNumber(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value === 0) return (0).toFixed(decimals);
  const sign = value > 0 ? '+' : '-';
  return `${sign}${Math.abs(value).toFixed(decimals)}`;
}

/** Format a signed annual energy delta in MWh/yr (+12,400, -1,200, 0). */
export function formatSignedMwh(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const sign = value > 0 ? '+' : '-';
  const abs = Math.abs(value);
  const formatted = abs < 10 ? abs.toFixed(1) : Math.round(abs).toLocaleString('en-US');
  return `${sign}${formatted}`;
}

/**
 * Format a percentage change returned by WhatIfDeltaOut.
 * Returns "N/A" when null/undefined/non-finite (e.g. baseline has 0 turbines).
 */
export function formatPctChange(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'N/A';
  if (value === 0) return `${(0).toFixed(decimals)}%`;
  const sign = value > 0 ? '+' : '-';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

/**
 * Match a reference/ranked BD site row to a site in store.sites.
 * Checks normalized name first, then nearest coordinate within 3000 m.
 */
export function matchReferenceToSite(refSite, sites) {
  if (!refSite || !Array.isArray(sites) || !sites.length) return null;
  const targetName = normalizeName(refSite.name);
  if (targetName) {
    const byName = sites.find((s) => normalizeName(s?.name) === targetName);
    if (byName) return byName;
  }
  const rLat = Number(refSite.lat);
  const rLon = Number(refSite.lon);
  if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) return null;
  let best = null;
  let bestDist = 3000;
  for (const s of sites) {
    const sLat = Number(s?.lat);
    const sLon = Number(s?.lon);
    if (!Number.isFinite(sLat) || !Number.isFinite(sLon)) continue;
    const d = haversineMeters(rLat, rLon, sLat, sLon);
    if (d <= bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/** Classify an ApiError or generic error into an explicit UI state descriptor. */
export function classifyF6Error(err, fallbackMsg = 'Unable to complete request right now.') {
  const status = err?.status ?? 0;
  const retryAfter = err?.retryAfter ?? null;
  if (err?.isAuthError || status === 401) {
    return {
      kind: 'auth',
      title: 'Sign-in required',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again.',
      retryAfter,
      requiresSignIn: true,
    };
  }
  if (err?.isNotFound || status === 404) {
    return {
      kind: 'not_found',
      title: 'Not found',
      message: err?.friendlyMessage || 'The requested site or turbine class was not found.',
      retryAfter,
      requiresSignIn: false,
    };
  }
  if (status === 422) {
    return {
      kind: 'validation',
      title: 'Invalid input',
      message: err?.friendlyMessage || 'Please check the selected count or turbine class and try again.',
      retryAfter,
      requiresSignIn: false,
    };
  }
  if (err?.isRateLimited || status === 429) {
    const wait = retryAfter ? ` Please wait ${retryAfter}s and retry.` : ' Please wait a moment and retry.';
    return {
      kind: 'rate_limit',
      title: 'Rate limit reached',
      message: err?.friendlyMessage || `Rate limit reached.${wait}`,
      retryAfter,
      requiresSignIn: false,
    };
  }
  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      title: 'Request timed out',
      message: err?.friendlyMessage || 'The server took too long while waking up. Please retry.',
      retryAfter,
      requiresSignIn: false,
    };
  }
  if (err?.isUnavailable || status === 502 || status === 503 || status === 504) {
    return {
      kind: 'unavailable',
      title: 'Server waking up',
      message: err?.friendlyMessage || 'The server is waking up or temporarily unavailable. Please retry.',
      retryAfter,
      requiresSignIn: false,
    };
  }
  if (err?.isNetworkError) {
    return {
      kind: 'network',
      title: 'Connection error',
      message: err?.friendlyMessage || 'Can’t reach the backend server. Check your connection and retry.',
      retryAfter,
      requiresSignIn: false,
    };
  }
  return {
    kind: 'error',
    title: 'Request failed',
    message: err?.friendlyMessage || err?.message || fallbackMsg,
    retryAfter,
    requiresSignIn: false,
  };
}

function renderProvenanceAndDisclaimer(model, caveat, disclaimer) {
  const m = model && typeof model === 'object' ? model : {};
  const provRows = [
    m.trained_on != null ? `<span><b>Trained on:</b> ${escapeHtml(m.trained_on)} US farms</span>` : '',
    m.physics_mae_cf != null ? `<span><b>Physics MAE:</b> ${escapeHtml(formatMaePercent(m.physics_mae_cf))} CF</span>` : '',
    m.loo_mae_cf != null ? `<span><b>LOO ML MAE:</b> ${escapeHtml(formatMaePercent(m.loo_mae_cf))} CF</span>` : '',
  ].filter(Boolean).join('');

  const provHtml = (provRows || caveat)
    ? `<div class="f6-provenance">
        ${provRows ? `<div class="f6-prov-metrics">${provRows}</div>` : ''}
        ${caveat ? `<p class="f6-caveat">${escapeHtml(caveat)}</p>` : ''}
      </div>`
    : '';

  const disclaimerText = typeof disclaimer === 'string' && disclaimer.trim()
    ? disclaimer.trim()
    : DEFAULT_DISCLAIMER;

  const discHtml = `<div class="f6-disclaimer" role="note">
    <i data-lucide="info"></i>
    <div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div>
  </div>`;

  return `${provHtml}${discHtml}`;
}

/**
 * Pure HTML builder for BangladeshRankingOut (GET /api/v1/reference-sites/rank).
 */
export function buildRankingMarkup(data, options = {}) {
  if (!data || typeof data !== 'object') {
    return '<div class="f6-state-box">No ranking data available.</div>';
  }

  const rows = Array.isArray(data.sites) ? data.sites : [];
  if (!rows.length) {
    return '<div class="f6-state-box">No ranked Bangladesh sites returned.</div>';
  }

  const sortBy = normalizeSortBy(options.sortBy ?? data.sort_by);
  const sitesList = Array.isArray(options.sites) ? options.sites : [];
  const activeSiteId = options.activeSiteId ?? null;
  const extrapCount = rows.filter((r) => r?.extrapolating === true).length;

  const metaStrip = `<div class="f6-context-strip">
    <div class="f6-context-row">
      <span><strong>${escapeHtml(data.count ?? rows.length)} BD reference sites</strong> · class <strong>${escapeHtml(data.turbine_class_id || 'g36')}</strong></span>
      <span class="mono">${escapeHtml(formatRatedPower(data.rated_power_kw))}</span>
    </div>
    ${extrapCount > 0
      ? `<div class="f6-context-row"><span>${extrapCount} site${extrapCount === 1 ? '' : 's'} below US training wind range (4.06–7.30 m/s)</span><span class="f6-extrap-pill">EXTRAPOLATING</span></div>`
      : ''}
  </div>`;

  const cards = rows.map((row, idx) => {
    const matched = matchReferenceToSite(row, sitesList);
    const isActive = Boolean(matched && activeSiteId && matched.id === activeSiteId);
    const isExtrap = row.extrapolating === true;
    const range = row.range_cf || {};
    const physHighlight = sortBy === 'physics_cf' || sortBy === 'physics_aep_mwh';
    const mlHighlight = sortBy === 'corrected_cf' || sortBy === 'corrected_aep_mwh';

    return `<article class="f6-rank-card${matched ? ' is-clickable' : ''}${isActive ? ' is-active' : ''}${isExtrap ? ' is-extrap' : ''}" data-rank-idx="${idx}" ${matched ? 'role="button" tabindex="0" aria-label="Select site ' + escapeHtml(row.name || '') + '"' : ''}>
      <div class="f6-rank-head">
        <div class="f6-rank-title-wrap">
          <span class="f6-rank-num mono">#${escapeHtml(row.rank)}</span>
          <div class="f6-rank-names">
            <div class="f6-rank-name">${escapeHtml(row.name || '—')}</div>
            <div class="f6-rank-sub mono">${escapeHtml(row.code || '—')} · ${escapeHtml(row.n_turbines ?? '—')} turbines</div>
          </div>
        </div>
        <div class="f6-rank-badges">
          ${isExtrap ? '<span class="f6-extrap-pill" title="Mean wind speed is below the US training wind-speed range (4.06–7.30 m/s)">EXTRAPOLATING</span>' : ''}
          <span class="f6-ws-pill mono${sortBy === 'mean_ws_ms' ? ' is-sort-metric' : ''}">${escapeHtml(formatNumber(row.mean_ws_ms, 2))} m/s</span>
        </div>
      </div>
      <div class="f6-rank-pair">
        <div class="f6-rank-col is-physics${physHighlight ? ' is-sort-metric' : ''}">
          <div class="f6-rank-col-lbl">Physics screening <small>(lower baseline)</small></div>
          <div class="f6-rank-col-val mono">${escapeHtml(formatPercent(row.physics_cf, 1))} <small>${escapeHtml(formatMwh(row.physics_aep_mwh))} MWh/yr</small></div>
        </div>
        <div class="f6-rank-col is-ml${mlHighlight ? ' is-sort-metric' : ''}">
          <div class="f6-rank-col-lbl">ML upper-range <small>(US wind farms)</small></div>
          <div class="f6-rank-col-val mono">${escapeHtml(formatPercent(row.corrected_cf, 1))} <small>${escapeHtml(formatMwh(row.corrected_aep_mwh))} MWh/yr</small></div>
          <div class="f6-rank-col-meta mono">Band ${escapeHtml(formatPercent(range.low, 1))}–${escapeHtml(formatPercent(range.high, 1))} · ${escapeHtml(formatFactor(row.factor))}</div>
        </div>
      </div>
      ${matched ? `<div class="f6-rank-action">${isActive ? 'Selected in workspace' : 'Click to select site in workspace'}</div>` : ''}
    </article>`;
  }).join('');

  return `
    ${metaStrip}
    <div class="f6-rank-list" aria-label="Ranked Bangladesh sites">${cards}</div>
    ${renderProvenanceAndDisclaimer(data.model, data.caveat, data.disclaimer)}
  `;
}

function renderWhatIfMetricsCard(title, badgeText, metrics, highlight = false) {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const range = m.range_cf || {};
  return `<section class="f6-wi-col${highlight ? ' is-scenario' : ''}" aria-label="${escapeHtml(title)}">
    <div class="f6-wi-col-head">
      <strong>${escapeHtml(title)}</strong>
      <span class="f6-card-tag${highlight ? ' is-accent' : ''}">${escapeHtml(badgeText)}</span>
    </div>
    <div class="f6-wi-config mono">
      ${escapeHtml(m.n_turbines ?? '—')} × ${escapeHtml(m.turbine_class_id || '—')} · ${escapeHtml(formatNumber(m.installed_capacity_mw, 1))} MW
    </div>
    <div class="f6-wi-pair">
      <div class="f6-wi-metric is-physics">
        <div class="f6-wi-m-title">Physics screening</div>
        <div class="f6-wi-m-sub">Conservative Lower Estimate</div>
        <div class="f6-wi-m-val mono">${escapeHtml(formatMwh(m.physics_aep_mwh))} <small>MWh/yr</small></div>
        <div class="f6-wi-m-cf mono">CF ${escapeHtml(formatPercent(m.physics_cf, 1))}</div>
      </div>
      <div class="f6-wi-metric is-ml">
        <div class="f6-wi-m-title">ML upper-range</div>
        <div class="f6-wi-m-sub">Upper-range scenario learned from US wind farms</div>
        <div class="f6-wi-m-val mono">${escapeHtml(formatMwh(m.corrected_aep_mwh))} <small>MWh/yr</small></div>
        <div class="f6-wi-m-cf mono">CF ${escapeHtml(formatPercent(m.corrected_cf, 1))} · Band ${escapeHtml(formatPercent(range.low, 1))}–${escapeHtml(formatPercent(range.high, 1))}</div>
      </div>
    </div>
  </section>`;
}

/**
 * Pure HTML builder for SiteWhatIfOut (POST /api/v1/sites/{site_id}/what-if).
 */
export function buildWhatIfMarkup(data, options = {}) {
  if (!data || typeof data !== 'object') {
    return '<div class="f6-state-box">No what-if simulation results yet.</div>';
  }

  const ref = data.matched_reference || {};
  const base = data.baseline || {};
  const scen = data.scenario || {};
  const delta = data.delta || {};
  const isExtrap = data.extrapolating === true;
  const site = options.site || null;
  const patch = buildSitePatch(site, scen);
  const patchKeys = Object.keys(patch);
  const hasPatch = patchKeys.length > 0;
  const confirming = Boolean(options.confirming && hasPatch);
  const applyBusy = Boolean(options.applyBusy);
  const applyError = options.applyError || '';
  const applySuccess = options.applySuccess || '';

  const previewBanner = `<div class="f6-preview-banner" role="status">
    <i data-lucide="flask-conical"></i>
    <span><strong>Preview only — saved site layout is unchanged</strong></span>
  </div>`;

  const extrapBanner = isExtrap
    ? `<div class="f6-extrap-banner" role="alert">
        <i data-lucide="triangle-alert"></i>
        <div>
          <span class="f6-extrap-badge">EXTRAPOLATING</span>
          <span>Site mean wind speed (${escapeHtml(formatNumber(data.mean_ws_ms, 2))} m/s) is below the US training wind-speed range (4.06–7.30 m/s).</span>
        </div>
      </div>`
    : '';

  const contextStrip = `<div class="f6-context-strip">
    <div class="f6-context-row">
      <span>Ref: <strong>${escapeHtml(ref.name || '—')}</strong> (${escapeHtml(ref.code || '—')}, ${escapeHtml(ref.state || '—')})</span>
      <span class="mono">${escapeHtml(formatDistance(ref.distance_m))}</span>
    </div>
    <div class="f6-context-row">
      <span>Mean WS <strong class="mono">${escapeHtml(formatNumber(data.mean_ws_ms, 2))} m/s</strong></span>
      <span class="mono">ML factor ${escapeHtml(formatFactor(data.factor))}</span>
    </div>
  </div>`;

  const deltaGrid = `<div class="f6-delta-grid" aria-label="Scenario delta vs saved baseline">
    <div class="f6-delta-card">
      <span class="f6-delta-k">Turbines</span>
      <strong class="f6-delta-v mono">${escapeHtml(formatSignedNumber(delta.n_turbines, 0))}</strong>
      <small class="mono">${escapeHtml(formatSignedNumber(delta.installed_capacity_mw, 1))} MW</small>
    </div>
    <div class="f6-delta-card is-physics">
      <span class="f6-delta-k">Physics AEP delta</span>
      <strong class="f6-delta-v mono">${escapeHtml(formatSignedMwh(delta.physics_aep_mwh))} <small>MWh/yr</small></strong>
      <small class="mono">${escapeHtml(formatPctChange(delta.physics_aep_pct_change))}</small>
    </div>
    <div class="f6-delta-card is-ml">
      <span class="f6-delta-k">ML upper-range delta</span>
      <strong class="f6-delta-v mono">${escapeHtml(formatSignedMwh(delta.corrected_aep_mwh))} <small>MWh/yr</small></strong>
      <small class="mono">${escapeHtml(formatPctChange(delta.corrected_aep_pct_change))}</small>
    </div>
  </div>`;

  const comparisonGrid = `<div class="f6-wi-compare">
    ${renderWhatIfMetricsCard('Baseline (saved)', 'Current', base, false)}
    ${renderWhatIfMetricsCard('Scenario (preview)', 'What-If', scen, true)}
  </div>`;

  const changeItems = [];
  if ('count' in patch) {
    changeItems.push(`<li><code>count</code>: ${escapeHtml(site?.count ?? '—')} → <strong>${escapeHtml(patch.count)}</strong></li>`);
  }
  if ('model' in patch) {
    changeItems.push(`<li><code>model</code>: ${escapeHtml(site?.model ?? '—')} → <strong>${escapeHtml(patch.model)}</strong></li>`);
  }

  let applySection = '';
  if (applySuccess) {
    applySection = `<div class="f6-apply-ok" role="status"><i data-lucide="circle-check"></i><span>${escapeHtml(applySuccess)}</span></div>`;
  } else if (site && !site.isSample) {
    if (!hasPatch) {
      applySection = `<div class="f6-apply-noop">Scenario matches your saved site configuration (no changes to apply).</div>`;
    } else if (confirming) {
      applySection = `<div class="f6-confirm-box" role="alertdialog" aria-label="Confirm applying scenario to saved site">
        <div class="f6-confirm-title"><i data-lucide="triangle-alert"></i><span>Save scenario changes to <strong>${escapeHtml(site.name || 'site')}</strong>?</span></div>
        <p class="f6-confirm-copy">This will update the saved site on the server and regenerate turbine placement:</p>
        <ul class="f6-confirm-list">${changeItems.join('')}</ul>
        ${applyError ? `<div class="f6-inline-err" role="alert">${escapeHtml(applyError)}</div>` : ''}
        <div class="rowb" style="margin-top:8px">
          <button type="button" class="btn sm f6-primary-btn" data-f6-apply-confirm ${applyBusy ? 'disabled' : ''}>${applyBusy ? 'Saving…' : 'Confirm &amp; Save'}</button>
          <button type="button" class="btn sm ghost" data-f6-apply-cancel ${applyBusy ? 'disabled' : ''}>Cancel</button>
        </div>
      </div>`;
    } else {
      applySection = `<div class="f6-apply-bar">
        ${applyError ? `<div class="f6-inline-err" role="alert">${escapeHtml(applyError)}</div>` : ''}
        <button type="button" class="btn sm" data-f6-apply-open><i data-lucide="check"></i>Apply Scenario to Site</button>
      </div>`;
    }
  }

  return `
    ${previewBanner}
    ${extrapBanner}
    ${contextStrip}
    ${deltaGrid}
    ${comparisonGrid}
    ${applySection}
    ${renderProvenanceAndDisclaimer(data.model, data.caveat, data.disclaimer)}
  `;
}

function injectF6Styles() {
  if (document.getElementById('aeolus-f6-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f6-styles';
  style.textContent = `
    .f6-section{border-top:1px solid var(--line);padding-top:14px;margin-top:14px}
    .f6-head-actions{display:flex;align-items:center;gap:6px}
    .f6-toggle-btn{display:inline-flex;align-items:center;gap:5px}
    .f6-controls-grid{display:grid;grid-template-columns:1fr;gap:8px;margin-bottom:10px;padding:9px 10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2)}
    .f6-control-row{display:grid;grid-template-columns:1fr auto;gap:6px;align-items:center}
    .f6-control-label{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text2);margin-bottom:3px}
    .f6-control-label .mono{color:var(--accent);font-size:10.5px}
    .f6-num-input{width:68px;padding:4px 6px;font-size:12px;text-align:right}
    .f6-preset-row{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
    .f6-preset-btn{border:1px solid var(--line2);background:var(--panel2);color:var(--text2);font-size:10.5px;padding:2px 7px;border-radius:4px;cursor:pointer}
    .f6-preset-btn:hover:not(:disabled){border-color:var(--accent);color:var(--text)}
    .f6-preset-btn:disabled{opacity:.5;cursor:not-allowed}
    .f6-preset-btn.is-active{border-color:var(--accent);background:var(--accent-weak);color:var(--text);font-weight:600}
    .f6-preset-reset{border-style:dashed;color:var(--muted)}
    #rightPanel .f6-primary-btn{background:var(--accent);border-color:var(--accent);color:#04110f;font-weight:600}
    #rightPanel .f6-primary-btn:hover:not(:disabled){background:var(--accent2);border-color:var(--accent2)}
    [data-theme="light"] #rightPanel .f6-primary-btn{color:#ffffff}
    #rightPanel .f6-primary-btn:disabled{opacity:.55;cursor:not-allowed}
    .f6-preview-banner{display:flex;align-items:center;gap:7px;padding:7px 9px;margin-bottom:9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line2));background:var(--accent-weak);font-size:11px;color:var(--text)}
    .f6-preview-banner svg{color:var(--accent);width:14px;height:14px;flex:none}
    .f6-stale-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 9px;margin-bottom:9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 50%,var(--line2));background:color-mix(in srgb,var(--warn) 10%,var(--panel2));font-size:11px;color:var(--text2)}
    .f6-extrap-banner{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;margin-bottom:9px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 65%,var(--line2));background:color-mix(in srgb,var(--warn) 14%,var(--panel2));font-size:11.5px;line-height:1.4;color:var(--text)}
    .f6-extrap-banner svg{color:var(--warn);flex:none;margin-top:2px}
    .f6-extrap-badge,.f6-extrap-pill{display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-family:var(--mono);font-size:9.5px;font-weight:600;letter-spacing:.05em;background:color-mix(in srgb,var(--warn) 22%,transparent);border:1px solid color-mix(in srgb,var(--warn) 65%,transparent);color:var(--warn);white-space:nowrap}
    .f6-extrap-badge{margin-right:6px}
    .f6-context-strip{display:flex;flex-direction:column;gap:4px;padding:7px 9px;margin-bottom:9px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:11px;color:var(--text2)}
    .f6-context-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .f6-context-row strong{color:var(--text);font-weight:500}
    .f6-context-row .mono{color:var(--accent);font-size:10.5px;white-space:nowrap}
    .f6-delta-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:9px}
    .f6-delta-card{padding:7px 8px;border-radius:6px;border:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;gap:2px;min-width:0}
    .f6-delta-card.is-physics{border-top:2px solid var(--accent)}
    .f6-delta-card.is-ml{border-top:2px solid var(--ok)}
    .f6-delta-k{font-size:9.5px;color:var(--muted)}
    .f6-delta-v{font-size:12.5px;color:var(--text);font-variant-numeric:tabular-nums;line-height:1.2}
    .f6-delta-v small{font-family:var(--font);font-size:9.5px;font-weight:400;color:var(--muted)}
    .f6-delta-card>small{font-size:10px;color:var(--text2)}
    .f6-wi-compare{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
    .f6-wi-col{padding:9px 10px;border-radius:7px;border:1px solid var(--line);background:var(--bg2)}
    .f6-wi-col.is-scenario{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));background:color-mix(in srgb,var(--accent-weak) 45%,var(--bg2))}
    .f6-wi-col-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;margin-bottom:4px}
    .f6-card-tag{font-size:9.5px;padding:1px 5px;border-radius:4px;border:1px solid var(--line2);background:var(--panel);color:var(--text2);white-space:nowrap}
    .f6-card-tag.is-accent{border-color:color-mix(in srgb,var(--accent) 45%,var(--line2));color:var(--accent)}
    .f6-wi-config{font-size:10.5px;color:var(--text2);margin-bottom:7px}
    .f6-wi-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    .f6-wi-metric{padding:7px 8px;border-radius:6px;border:1px solid var(--line);background:var(--panel);min-width:0}
    .f6-wi-metric.is-physics{border-top:2px solid var(--accent)}
    .f6-wi-metric.is-ml{border-top:2px solid var(--ok)}
    .f6-wi-m-title{font-size:10.5px;font-weight:600;color:var(--text)}
    .f6-wi-m-sub{font-size:9.5px;line-height:1.3;color:var(--muted);margin-bottom:4px}
    .f6-wi-m-val{font-size:14px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums}
    .f6-wi-m-val small{font-family:var(--font);font-size:9.5px;font-weight:400;color:var(--muted)}
    .f6-wi-m-cf{font-size:10px;color:var(--text2);margin-top:3px}
    .f6-apply-bar{margin-bottom:10px;display:flex;flex-direction:column;gap:6px}
    .f6-apply-noop{font-size:11px;color:var(--muted);padding:6px 8px;margin-bottom:10px;border-radius:6px;border:1px dashed var(--line2);background:var(--panel2)}
    .f6-apply-ok{display:flex;align-items:center;gap:6px;padding:7px 9px;margin-bottom:10px;border-radius:6px;border:1px solid color-mix(in srgb,var(--ok) 45%,var(--line2));background:color-mix(in srgb,var(--ok) 12%,var(--panel2));font-size:11.5px;color:var(--text)}
    .f6-apply-ok svg{color:var(--ok);width:14px;height:14px;flex:none}
    .f6-confirm-box{padding:9px 10px;margin-bottom:10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 55%,var(--line2));background:color-mix(in srgb,var(--warn) 10%,var(--panel2));font-size:11.5px}
    .f6-confirm-title{display:flex;align-items:center;gap:6px;color:var(--text);margin-bottom:4px}
    .f6-confirm-title svg{color:var(--warn);width:14px;height:14px;flex:none}
    .f6-confirm-copy{margin:0 0 5px;color:var(--text2);font-size:11px}
    .f6-confirm-list{margin:0;padding-left:18px;font-size:11px;color:var(--text)}
    .f6-confirm-list code{font-family:var(--mono);font-size:10.5px}
    .f6-inline-err{padding:6px 8px;margin-top:6px;border-radius:5px;border:1px solid color-mix(in srgb,var(--danger) 50%,var(--line2));background:color-mix(in srgb,var(--danger) 10%,var(--panel2));font-size:11px;color:var(--danger)}
    .f6-rank-list{display:flex;flex-direction:column;gap:7px;max-height:430px;overflow-y:auto;padding-right:2px;margin-bottom:10px}
    .f6-rank-list::-webkit-scrollbar{width:6px}
    .f6-rank-list::-webkit-scrollbar-thumb{background:var(--line2);border-radius:6px}
    .f6-rank-card{padding:8px 9px;border-radius:7px;border:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;gap:6px;transition:border-color .15s,background .15s}
    .f6-rank-card.is-clickable{cursor:pointer}
    .f6-rank-card.is-clickable:hover{border-color:var(--accent);background:var(--panel2)}
    .f6-rank-card.is-active{border-color:color-mix(in srgb,var(--accent) 60%,var(--line));background:var(--accent-weak)}
    .f6-rank-card.is-extrap{border-left:3px solid var(--warn)}
    .f6-rank-head{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:6px}
    .f6-rank-title-wrap{display:flex;align-items:flex-start;gap:7px;min-width:0}
    .f6-rank-num{font-size:11px;font-weight:600;padding:2px 5px;border-radius:4px;background:var(--panel2);border:1px solid var(--line2);color:var(--accent);flex:none}
    .f6-rank-names{min-width:0}
    .f6-rank-name{font-size:12px;font-weight:600;color:var(--text);line-height:1.25}
    .f6-rank-sub{font-size:10px;color:var(--muted)}
    .f6-rank-badges{display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end}
    .f6-ws-pill{font-size:10.5px;padding:1px 6px;border-radius:4px;border:1px solid var(--line2);background:var(--panel);color:var(--text2);white-space:nowrap}
    .f6-ws-pill.is-sort-metric{border-color:var(--accent);color:var(--accent);font-weight:600}
    .f6-rank-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    .f6-rank-col{padding:6px 7px;border-radius:5px;border:1px solid var(--line);background:var(--panel);min-width:0}
    .f6-rank-col.is-physics{border-top:2px solid var(--accent)}
    .f6-rank-col.is-ml{border-top:2px solid var(--ok)}
    .f6-rank-col.is-sort-metric{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 45%,transparent)}
    .f6-rank-col-lbl{font-size:10px;font-weight:600;color:var(--text2);line-height:1.25}
    .f6-rank-col-lbl small{font-weight:400;color:var(--muted);display:block;font-size:9px}
    .f6-rank-col-val{font-size:12.5px;font-weight:600;color:var(--text);margin-top:3px;font-variant-numeric:tabular-nums}
    .f6-rank-col-val small{display:block;font-size:9.5px;font-weight:400;color:var(--text2)}
    .f6-rank-col-meta{font-size:9.5px;color:var(--muted);margin-top:2px}
    .f6-rank-action{font-size:10px;color:var(--accent)}
    .f6-provenance{padding:8px 9px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:10.5px;line-height:1.45;color:var(--text2);margin-bottom:9px}
    .f6-prov-metrics{display:flex;flex-wrap:wrap;gap:4px 10px;margin-bottom:4px}
    .f6-prov-metrics b{color:var(--text);font-weight:500}
    .f6-caveat{margin:0;color:var(--muted)}
    .f6-disclaimer{display:flex;align-items:flex-start;gap:7px;padding:7px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line2));background:color-mix(in srgb,var(--warn) 8%,var(--panel2));font-size:11px;line-height:1.4;color:var(--text2)}
    .f6-disclaimer svg{color:var(--warn);flex:none;margin-top:1px}
    .f6-disclaimer strong{color:var(--warn);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.05em;margin-right:4px}
    .f6-state-box{border:1px dashed var(--line2);border-radius:7px;padding:11px;font-size:12px;line-height:1.45;color:var(--text2);background:var(--bg2)}
    .f6-state-box.is-warn{border-color:color-mix(in srgb,var(--warn) 45%,var(--line2))}
    .f6-state-box.is-err{border-color:color-mix(in srgb,var(--danger) 45%,var(--line2))}
    .f6-state-title{display:flex;align-items:center;gap:6px;font-weight:500;color:var(--text);margin-bottom:4px}
    .f6-state-box.is-warn .f6-state-title svg{color:var(--warn)}
    .f6-state-box.is-err .f6-state-title svg{color:var(--danger)}
    .f6-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.f6-spin{animation:none}}
    @media(max-width:420px){
      .f6-delta-grid,.f6-wi-pair,.f6-rank-pair{grid-template-columns:1fr}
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
  const menu = document.getElementById('settingsMenu');
  if (!menu) return;
  try {
    menu.showPopover?.();
  } catch {
    /* popover may already be open or unsupported */
  }
  document.getElementById('loginEmail')?.focus();
}

function mountF6Features() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  injectF6Styles();

  let turbineClasses = [...DEFAULT_TURBINE_CLASSES];
  let turbineClassesLoaded = false;
  let turbineClassesPromise = null;

  // Ranking state
  let rankOpen = true;
  let rankSortBy = 'physics_cf';
  let rankTurbineClass = 'g36';
  const rankCache = new Map();
  let rankState = { status: 'idle', key: '', data: null, error: null };
  let rankAbort = null;
  let rankSeq = 0;

  // What-If state
  let whatIfSiteId = null;
  let whatIfCount = 10;
  let whatIfTurbineClass = 'g36';
  let whatIfActivePreset = null;
  let whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
  let whatIfAbort = null;
  let whatIfSeq = 0;
  let applyState = { confirming: false, busy: false, error: '', success: '' };

  function resolveRemoteSiteId(site) {
    if (!site || site.isSample) return null;
    const syncedId = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(syncedId)) return syncedId.trim();
    return isUuid(site.id) ? site.id.trim() : null;
  }

  function availableClassIds() {
    return turbineClasses.map((c) => c.id);
  }

  async function ensureTurbineClasses() {
    if (!Api.signedIn || turbineClassesLoaded) return turbineClasses;
    if (turbineClassesPromise) return turbineClassesPromise;
    turbineClassesPromise = Api.get('/turbine-classes')
      .then((list) => {
        if (Array.isArray(list) && list.length) {
          turbineClasses = list;
          turbineClassesLoaded = true;
          rankTurbineClass = normalizeTurbineClassId(rankTurbineClass, availableClassIds());
          whatIfTurbineClass = normalizeTurbineClassId(whatIfTurbineClass, availableClassIds());
          renderRanking();
          renderWhatIf();
        }
        return turbineClasses;
      })
      .catch(() => turbineClasses)
      .finally(() => {
        turbineClassesPromise = null;
      });
    return turbineClassesPromise;
  }

  /* ------------------------------------------------------------
     1. Bangladesh 10-Site Ranking (#rankingSec)
     ------------------------------------------------------------ */
  async function loadRanking(force = false) {
    if (!Api.signedIn) {
      rankAbort?.abort();
      rankState = { status: 'signed_out', key: '', data: null, error: null };
      renderRanking();
      return;
    }

    ensureTurbineClasses();

    const sortBy = normalizeSortBy(rankSortBy);
    const classId = normalizeTurbineClassId(rankTurbineClass, availableClassIds());
    const key = `${sortBy}:${classId}`;

    if (!force && rankCache.has(key)) {
      rankAbort?.abort();
      rankState = { status: 'ok', key, data: rankCache.get(key), error: null };
      renderRanking();
      return;
    }

    if (!force && rankState.status === 'loading' && rankState.key === key) {
      return;
    }

    rankAbort?.abort();
    const controller = new AbortController();
    rankAbort = controller;
    const seq = ++rankSeq;
    rankState = { status: 'loading', key, data: null, error: null };
    renderRanking();

    try {
      const data = await Api.get(buildRankQueryPath(sortBy, classId), { signal: controller.signal });
      if (seq !== rankSeq || controller.signal.aborted) return;
      rankCache.set(key, data);
      rankState = { status: 'ok', key, data, error: null };
      renderRanking();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== rankSeq) return;
      rankState = {
        status: 'error',
        key,
        data: null,
        error: classifyF6Error(err, 'Could not load Bangladesh site ranking.'),
      };
      renderRanking();
    }
  }

  function renderRankingBody() {
    if (!Api.signedIn) {
      return `<div class="f6-state-box">
        <div class="f6-state-title"><i data-lucide="lock"></i><span>Sign in to rank all 10 Bangladesh sites</span></div>
        <div>Compare all 10 Bangladesh screening sites side-by-side by Physics CF, ML upper-range CF, wind speed, or annual energy for any turbine class.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" data-f6-signin>Sign in</button></div>
      </div>`;
    }

    const controlsHtml = `<div class="f6-controls-grid">
      <div>
        <div class="f6-control-label"><label for="f6RankSort">Rank by</label></div>
        <select class="input" id="f6RankSort">
          ${SORT_OPTIONS.map((opt) => `<option value="${opt.value}" ${opt.value === rankSortBy ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
        </select>
      </div>
      <div>
        <div class="f6-control-label"><label for="f6RankClass">Turbine class</label></div>
        <select class="input" id="f6RankClass">
          ${turbineClasses.map((tc) => `<option value="${escapeHtml(tc.id)}" ${tc.id === rankTurbineClass ? 'selected' : ''}>${escapeHtml(tc.name || tc.id)} (${escapeHtml(tc.id)} · D${escapeHtml(tc.D)} m)</option>`).join('')}
        </select>
      </div>
    </div>`;

    if (rankState.status === 'loading') {
      const msg = Api.isWaking
        ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
        : 'Ranking all 10 Bangladesh sites…';
      return `${controlsHtml}<div class="f6-state-box">
        <div class="f6-state-title"><i data-lucide="loader-circle" class="f6-spin"></i><span>${escapeHtml(msg)}</span></div>
        <div class="skel" style="width:90%;height:12px;margin-top:8px"></div>
        <div class="skel" style="width:78%;height:12px;margin-top:6px"></div>
      </div>`;
    }

    if (rankState.status === 'error' && rankState.error) {
      const err = rankState.error;
      const cls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const action = err.requiresSignIn
        ? '<button type="button" class="btn sm" data-f6-signin>Sign in</button>'
        : '<button type="button" class="btn sm" id="f6RankRetry"><i data-lucide="refresh-cw"></i>Retry</button>';
      return `${controlsHtml}<div class="f6-state-box ${cls}">
        <div class="f6-state-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(err.title || 'Ranking unavailable')}</span></div>
        <div>${escapeHtml(err.message)}</div>
        <div class="rowb" style="margin-top:8px">${action}</div>
      </div>`;
    }

    if (rankState.status === 'ok' && rankState.data) {
      const markup = buildRankingMarkup(rankState.data, {
        sites: store.sites,
        activeSiteId: store.selSite,
        sortBy: rankSortBy,
      });
      return `${controlsHtml}${markup}`;
    }

    return `${controlsHtml}<div class="f6-state-box">Select a metric and turbine class to rank Bangladesh sites.</div>`;
  }

  function renderRanking() {
    const el = document.getElementById('rankingSec');
    if (!el) return;

    const header = `<div class="sec-h">
      <h3>BD 10-site ranking</h3>
      <div class="f6-head-actions">
        ${Api.signedIn ? '<button type="button" class="btn sm ghost" id="f6RankRefresh" title="Refresh ranking"><i data-lucide="refresh-cw"></i></button>' : ''}
        <button type="button" class="btn sm ghost f6-toggle-btn" id="f6RankToggle" aria-expanded="${String(rankOpen)}">
          <span>${rankOpen ? 'Hide' : 'Show'}</span>
          <i data-lucide="${rankOpen ? 'chevron-up' : 'chevron-down'}"></i>
        </button>
      </div>
    </div>`;

    el.innerHTML = `<div class="f6-section">${header}${rankOpen ? renderRankingBody() : ''}</div>`;

    el.querySelector('#f6RankToggle')?.addEventListener('click', () => {
      rankOpen = !rankOpen;
      renderRanking();
      if (rankOpen && Api.signedIn && rankState.status === 'idle') {
        loadRanking(false);
      }
    });
    el.querySelector('#f6RankRefresh')?.addEventListener('click', () => loadRanking(true));
    el.querySelector('#f6RankRetry')?.addEventListener('click', () => loadRanking(true));
    el.querySelectorAll('[data-f6-signin]').forEach((b) => b.addEventListener('click', openSignInPopover));

    el.querySelector('#f6RankSort')?.addEventListener('change', (e) => {
      rankSortBy = normalizeSortBy(e.target.value);
      loadRanking(false);
    });
    el.querySelector('#f6RankClass')?.addEventListener('change', (e) => {
      rankTurbineClass = normalizeTurbineClassId(e.target.value, availableClassIds());
      loadRanking(false);
    });

    const rankedRows = Array.isArray(rankState.data?.sites) ? rankState.data.sites : [];
    for (const card of el.querySelectorAll('.f6-rank-card.is-clickable')) {
      const pick = () => {
        const idx = Number(card.dataset.rankIdx);
        const matched = matchReferenceToSite(rankedRows[idx], store.sites);
        if (!matched) return;
        store.selectSite(matched.id);
        const item = document.querySelector(`#sitesSec .site-item[data-site="${CSS.escape(matched.id)}"]`);
        item?.scrollIntoView({ block: 'nearest' });
      };
      card.addEventListener('click', pick);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    }

    refreshIcons();
  }

  /* ------------------------------------------------------------
     2. Non-Mutating What-If Simulator (#whatIfSec)
     ------------------------------------------------------------ */
  function syncWhatIfSite(resetResults = true) {
    const site = store.site();
    if (!site) {
      whatIfAbort?.abort();
      whatIfSiteId = null;
      whatIfActivePreset = null;
      whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
      applyState = { confirming: false, busy: false, error: '', success: '' };
      renderWhatIf();
      return;
    }

    const isSameSite = whatIfSiteId === site.id;
    if (!isSameSite || resetResults) {
      whatIfAbort?.abort();
      whatIfSiteId = site.id;
      const base = getWhatIfBaseline(site, availableClassIds());
      whatIfCount = base.count;
      whatIfTurbineClass = base.turbine_class_id;
      whatIfActivePreset = null;
      whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
      applyState = { confirming: false, busy: false, error: '', success: '' };
    } else if (whatIfState.status === 'ok') {
      whatIfActivePreset = null;
      whatIfState = { ...whatIfState, stale: true };
      applyState = { ...applyState, confirming: false, error: '', success: '' };
    }

    renderWhatIf();
  }

  async function runWhatIf() {
    const site = store.site();
    if (!site) return;

    if (!Api.signedIn || site.isSample) {
      whatIfState = { status: 'signed_out', data: null, error: null, dirty: false, stale: false };
      renderWhatIf();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      whatIfState = { status: 'syncing', data: null, error: null, dirty: false, stale: false };
      renderWhatIf();
      return;
    }

    let payload;
    try {
      payload = buildWhatIfPayload(whatIfCount, whatIfTurbineClass);
    } catch (err) {
      whatIfState = {
        status: 'error',
        data: null,
        error: { kind: 'validation', title: 'Invalid turbine count', message: err.message },
        dirty: false,
        stale: false,
      };
      renderWhatIf();
      return;
    }

    whatIfAbort?.abort();
    const controller = new AbortController();
    whatIfAbort = controller;
    const seq = ++whatIfSeq;
    applyState = { confirming: false, busy: false, error: '', success: '' };
    whatIfState = { status: 'loading', data: whatIfState.data, error: null, dirty: false, stale: false };
    renderWhatIf();

    try {
      const data = await Api.post(
        `/sites/${encodeURIComponent(remoteId)}/what-if`,
        payload,
        { signal: controller.signal },
      );
      if (seq !== whatIfSeq || controller.signal.aborted) return;
      whatIfState = { status: 'ok', data, error: null, dirty: false, stale: false };
      renderWhatIf();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== whatIfSeq) return;
      whatIfState = {
        status: 'error',
        data: null,
        error: classifyF6Error(err, 'Could not run what-if simulation.'),
        dirty: false,
        stale: false,
      };
      renderWhatIf();
    }
  }

  async function applyScenarioToSite() {
    const site = store.site();
    const scenario = whatIfState.data?.scenario;
    if (!site || !scenario || !Api.signedIn || site.isSample) return;

    const remoteId = resolveRemoteSiteId(site);
    if (!remoteId || app.siteSync?.isPending?.(site.id)) {
      applyState = {
        ...applyState,
        error: 'Site is still syncing with the server. Please wait a moment and try again.',
      };
      renderWhatIf();
      return;
    }

    const patch = buildSitePatch(site, scenario);
    if (!Object.keys(patch).length) {
      applyState = { confirming: false, busy: false, error: '', success: '' };
      renderWhatIf();
      return;
    }

    applyState = { ...applyState, busy: true, error: '', success: '' };
    renderWhatIf();

    try {
      const prevModel = site.model;
      const patched = await Api.patch(`/sites/${encodeURIComponent(remoteId)}`, patch);

      // Update store site in-place from server SiteOut without triggering a duplicate SiteSync push
      if (patched && typeof patched === 'object') {
        if (Number.isFinite(patched.count)) site.count = patched.count;
        if (typeof patched.model === 'string' && patched.model) site.model = patched.model;
        if (Array.isArray(patched.turbines)) site.turbines = patched.turbines;
        if (patched.layoutInfo && typeof patched.layoutInfo === 'object') site.layoutInfo = patched.layoutInfo;
        if (Array.isArray(patched.warnings)) site.warnings = patched.warnings;
      } else {
        if ('count' in patch) site.count = patch.count;
        if ('model' in patch) site.model = patch.model;
      }

      if (store.selTurbine && !site.turbines?.some((t) => t.id === store.selTurbine)) {
        store.selectTurbine(null);
      }

      app.map?.refresh();
      if (app.scene?.site?.id === site.id) {
        app.scene.rebuildTurbines();
        if (site.model !== prevModel) {
          app.scene.buildParticles();
          app.scene.placeSun();
        }
      }
      app.schedule('crumb', 'sites', 'config', 'summary', 'turbine', 'table', 'windCharts', 'windReadout');

      whatIfCount = Number(site.count) || whatIfCount;
      whatIfTurbineClass = normalizeTurbineClassId(site.model, availableClassIds());
      whatIfActivePreset = null;
      whatIfState = {
        status: 'ok',
        data: {
          ...whatIfState.data,
          baseline: { ...scenario },
          delta: {
            n_turbines: 0,
            installed_capacity_mw: 0,
            physics_aep_mwh: 0,
            corrected_aep_mwh: 0,
            physics_aep_pct_change: scenario.physics_aep_mwh ? 0 : null,
            corrected_aep_pct_change: scenario.corrected_aep_mwh ? 0 : null,
          },
        },
        error: null,
        dirty: false,
        stale: false,
      };
      applyState = {
        confirming: false,
        busy: false,
        error: '',
        success: `Saved to ${site.name}: ${site.count} × ${site.model}.`,
      };
      renderWhatIf();
      store.emit('sites:synced', { siteId: site.id, remoteId, ok: true });
    } catch (err) {
      const classified = classifyF6Error(err, 'Could not save scenario changes to site.');
      applyState = { ...applyState, busy: false, error: classified.message };
      renderWhatIf();
    }
  }

  function renderWhatIfBody(site) {
    if (!Api.signedIn || site.isSample) {
      return `<div class="f6-state-box">
        <div class="f6-state-title"><i data-lucide="lock"></i><span>Sample site (signed out)</span></div>
        <div>Sign in to run non-mutating what-if turbine count (1–80) and turbine class simulations against saved Bangladesh sites.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" data-f6-signin>Sign in</button></div>
      </div>`;
    }

    if (app.siteSync?.isPending?.(site.id) || whatIfState.status === 'syncing') {
      return `<div class="f6-state-box">
        <div class="f6-state-title"><i data-lucide="loader-circle" class="f6-spin"></i><span>Saving site changes before simulation…</span></div>
        <div>Your layout edits are syncing to the backend. What-if preview will unlock once saved.</div>
      </div>`;
    }

    const selectedClassObj = turbineClasses.find((c) => c.id === whatIfTurbineClass) || DEFAULT_TURBINE_CLASSES[0];
    const previewMw = ((whatIfCount * (selectedClassObj?.rated || 3600)) / 1000).toFixed(1);
    const isLoading = whatIfState.status === 'loading';
    const baseline = getWhatIfBaseline(site, availableClassIds());
    const presets = buildWhatIfPresets(site, availableClassIds());
    const atBaselineIdle = !whatIfActivePreset
      && whatIfState.status === 'idle'
      && whatIfCount === baseline.count
      && whatIfTurbineClass === baseline.turbine_class_id;

    const controlsHtml = `<div class="f6-controls-grid">
      <div>
        <div class="f6-control-label">
          <label for="f6WhatIfCountRange">Preview turbine count (1–80)</label>
          <span class="mono" id="f6WhatIfCapPreview">${escapeHtml(whatIfCount)} · ${escapeHtml(previewMw)} MW</span>
        </div>
        <div class="f6-control-row">
          <input type="range" id="f6WhatIfCountRange" min="1" max="80" step="1" value="${escapeHtml(whatIfCount)}" ${isLoading ? 'disabled' : ''}>
          <input type="number" class="input mono f6-num-input" id="f6WhatIfCountNum" min="1" max="80" step="1" value="${escapeHtml(whatIfCount)}" aria-label="Preview turbine count" ${isLoading ? 'disabled' : ''}>
        </div>
      </div>
      <div>
        <div class="f6-control-label"><label for="f6WhatIfClass">Preview turbine class</label></div>
        <select class="input" id="f6WhatIfClass" ${isLoading ? 'disabled' : ''}>
          ${turbineClasses.map((tc) => `<option value="${escapeHtml(tc.id)}" ${tc.id === whatIfTurbineClass ? 'selected' : ''}>${escapeHtml(tc.name || tc.id)} (${escapeHtml(tc.id)} · D${escapeHtml(tc.D)} m)</option>`).join('')}
        </select>
      </div>
      <div class="f6-preset-row">
        ${presets.map((preset) => {
          const active = preset.id === whatIfActivePreset;
          const title = `Baseline ${baseline.count} × ${baseline.turbine_class_id} → ${preset.count} × ${preset.turbine_class_id}`;
          return `<button type="button" class="f6-preset-btn${active ? ' is-active' : ''}" data-f6-preset="${escapeHtml(preset.id)}" aria-pressed="${String(active)}" title="${escapeHtml(title)}" ${isLoading ? 'disabled' : ''}>${escapeHtml(preset.label)}</button>`;
        }).join('')}
        <button type="button" class="f6-preset-btn f6-preset-reset" id="f6WhatIfReset" ${(isLoading || atBaselineIdle) ? 'disabled' : ''}>Reset to baseline</button>
      </div>
      <div class="rowb">
        <button type="button" class="btn sm f6-primary-btn" id="f6WhatIfRun" ${isLoading ? 'disabled' : ''}>
          <i data-lucide="play"></i>${isLoading ? 'Simulating…' : 'Run preview'}
        </button>
        ${isLoading ? '<button type="button" class="btn sm ghost" id="f6WhatIfCancel">Cancel</button>' : ''}
      </div>
    </div>`;

    if (isLoading) {
      const msg = Api.isWaking
        ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
        : 'Running non-mutating what-if simulation…';
      return `${controlsHtml}<div class="f6-state-box">
        <div class="f6-state-title"><i data-lucide="loader-circle" class="f6-spin"></i><span>${escapeHtml(msg)}</span></div>
        <div class="skel" style="width:90%;height:12px;margin-top:8px"></div>
        <div class="skel" style="width:74%;height:12px;margin-top:6px"></div>
      </div>`;
    }

    if (whatIfState.status === 'error' && whatIfState.error) {
      const err = whatIfState.error;
      const cls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const action = err.requiresSignIn
        ? '<button type="button" class="btn sm" data-f6-signin>Sign in</button>'
        : '<button type="button" class="btn sm" id="f6WhatIfRetry"><i data-lucide="refresh-cw"></i>Retry</button>';
      return `${controlsHtml}<div class="f6-state-box ${cls}">
        <div class="f6-state-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(err.title || 'What-if failed')}</span></div>
        <div>${escapeHtml(err.message)}</div>
        <div class="rowb" style="margin-top:8px">${action}</div>
      </div>`;
    }

    if (whatIfState.status === 'ok' && whatIfState.data) {
      const notice = whatIfState.stale
        ? '<div class="f6-stale-banner" role="status"><span>Saved site changed since this preview ran.</span><button type="button" class="btn sm" id="f6WhatIfRerun">Re-run</button></div>'
        : whatIfState.dirty
          ? '<div class="f6-stale-banner" role="status"><span>Preview inputs changed — click <b>Run preview</b> to update results.</span></div>'
          : '';
      const markup = buildWhatIfMarkup(whatIfState.data, {
        site,
        confirming: applyState.confirming,
        applyBusy: applyState.busy,
        applyError: applyState.error,
        applySuccess: applyState.success,
      });
      return `${controlsHtml}${notice}${markup}`;
    }

    return `${controlsHtml}<div class="f6-state-box">
      <div class="f6-state-title"><i data-lucide="sliders-horizontal"></i><span>Preview only — saved site layout is unchanged</span></div>
      <div>Adjust turbine count or class above and click <b>Run preview</b> to compare baseline vs scenario AEP and capacity factor without modifying your site.</div>
    </div>`;
  }

  function renderWhatIf() {
    const el = document.getElementById('whatIfSec');
    if (!el) return;

    const site = store.site();
    if (!site) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    el.hidden = false;
    const header = `<div class="sec-h">
      <h3>What-if simulator</h3>
      <span class="badge acc"><i></i>Preview only</span>
    </div>`;

    el.innerHTML = `<div class="f6-section">${header}${renderWhatIfBody(site)}</div>`;

    const rangeEl = el.querySelector('#f6WhatIfCountRange');
    const numEl = el.querySelector('#f6WhatIfCountNum');
    const capEl = el.querySelector('#f6WhatIfCapPreview');
    const resetEl = el.querySelector('#f6WhatIfReset');

    const clearActivePresetUi = () => {
      whatIfActivePreset = null;
      el.querySelectorAll('[data-f6-preset]').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      if (resetEl) {
        const base = getWhatIfBaseline(site, availableClassIds());
        const atBaseIdle = whatIfState.status === 'idle'
          && whatIfCount === base.count
          && whatIfTurbineClass === base.turbine_class_id;
        resetEl.disabled = whatIfState.status === 'loading' || atBaseIdle;
      }
    };

    const updateCapLabel = () => {
      const selectedClassObj = turbineClasses.find((c) => c.id === whatIfTurbineClass) || DEFAULT_TURBINE_CLASSES[0];
      const previewMw = ((whatIfCount * (selectedClassObj?.rated || 3600)) / 1000).toFixed(1);
      if (capEl) capEl.textContent = `${whatIfCount} · ${previewMw} MW`;
    };

    const setRangeProgress = (slider) => {
      if (!slider) return;
      const pct = ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100;
      slider.style.setProperty('--p', `${pct}%`);
    };
    setRangeProgress(rangeEl);

    rangeEl?.addEventListener('input', (e) => {
      whatIfCount = Math.min(80, Math.max(1, Math.round(Number(e.target.value) || 1)));
      if (numEl) numEl.value = String(whatIfCount);
      setRangeProgress(rangeEl);
      updateCapLabel();
      clearActivePresetUi();
      if (whatIfState.status === 'ok') whatIfState.dirty = true;
    });

    numEl?.addEventListener('input', (e) => {
      const raw = Math.round(Number(e.target.value));
      if (Number.isFinite(raw)) {
        whatIfCount = Math.min(80, Math.max(1, raw));
        if (rangeEl) {
          rangeEl.value = String(whatIfCount);
          setRangeProgress(rangeEl);
        }
        updateCapLabel();
        clearActivePresetUi();
        if (whatIfState.status === 'ok') whatIfState.dirty = true;
      }
    });

    numEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runWhatIf();
      }
    });

    el.querySelector('#f6WhatIfClass')?.addEventListener('change', (e) => {
      whatIfTurbineClass = normalizeTurbineClassId(e.target.value, availableClassIds());
      updateCapLabel();
      clearActivePresetUi();
      if (whatIfState.status === 'ok') whatIfState.dirty = true;
    });

    el.querySelectorAll('[data-f6-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const resolved = resolveWhatIfPreset(btn.dataset.f6Preset, site, availableClassIds());
        if (!resolved) return;
        whatIfCount = resolved.count;
        whatIfTurbineClass = resolved.turbine_class_id;
        whatIfActivePreset = resolved.id;
        runWhatIf();
      });
    });

    resetEl?.addEventListener('click', () => {
      whatIfAbort?.abort();
      whatIfSeq += 1;
      const base = getWhatIfBaseline(site, availableClassIds());
      whatIfCount = base.count;
      whatIfTurbineClass = base.turbine_class_id;
      whatIfActivePreset = null;
      whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
      applyState = { confirming: false, busy: false, error: '', success: '' };
      renderWhatIf();
    });

    el.querySelector('#f6WhatIfRun')?.addEventListener('click', runWhatIf);
    el.querySelector('#f6WhatIfRetry')?.addEventListener('click', runWhatIf);
    el.querySelector('#f6WhatIfRerun')?.addEventListener('click', runWhatIf);
    el.querySelector('#f6WhatIfCancel')?.addEventListener('click', () => {
      whatIfAbort?.abort();
      whatIfSeq += 1;
      whatIfActivePreset = null;
      whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
      renderWhatIf();
    });

    el.querySelector('[data-f6-apply-open]')?.addEventListener('click', () => {
      applyState = { confirming: true, busy: false, error: '', success: '' };
      renderWhatIf();
    });
    el.querySelector('[data-f6-apply-cancel]')?.addEventListener('click', () => {
      applyState = { confirming: false, busy: false, error: '', success: '' };
      renderWhatIf();
    });
    el.querySelector('[data-f6-apply-confirm]')?.addEventListener('click', applyScenarioToSite);
    el.querySelectorAll('[data-f6-signin]').forEach((b) => b.addEventListener('click', openSignInPopover));

    refreshIcons();
  }

  /* ------------------------------------------------------------
     3. Event wiring
     ------------------------------------------------------------ */
  store.on('site:selected', () => {
    renderRanking();
    syncWhatIfSite(true);
  });

  store.on('sites', ({ siteId, reason }) => {
    if (reason === 'load') {
      renderRanking();
      syncWhatIfSite(true);
      return;
    }
    if (siteId === store.selSite && ['location', 'radius', 'count', 'model', 'layout'].includes(reason)) {
      syncWhatIfSite(false);
    }
  });

  store.on('sites:synced', ({ siteId, ok }) => {
    if (siteId !== store.selSite) return;
    if (ok) {
      if (whatIfState.status === 'syncing') {
        whatIfState = { status: 'idle', data: null, error: null, dirty: false, stale: false };
      }
      renderWhatIf();
    } else if (whatIfState.status === 'syncing') {
      whatIfState = {
        status: 'error',
        data: null,
        error: { kind: 'error', title: 'Sync failed', message: 'Site changes failed to save. Retry once saved.' },
        dirty: false,
        stale: false,
      };
      renderWhatIf();
    }
  });

  Api.onChange((signedIn) => {
    if (!signedIn) {
      turbineClasses = [...DEFAULT_TURBINE_CLASSES];
      turbineClassesLoaded = false;
      rankAbort?.abort();
      rankCache.clear();
      rankState = { status: 'signed_out', key: '', data: null, error: null };
      whatIfAbort?.abort();
      whatIfActivePreset = null;
      whatIfState = { status: 'signed_out', data: null, error: null, dirty: false, stale: false };
      applyState = { confirming: false, busy: false, error: '', success: '' };
      renderRanking();
      renderWhatIf();
      return;
    }
    ensureTurbineClasses();
    if (rankOpen) loadRanking(false);
    else renderRanking();
    syncWhatIfSite(true);
  });

  Api.onStatus(() => {
    if (rankState.status === 'loading') renderRanking();
    if (whatIfState.status === 'loading') renderWhatIf();
  });

  if (Api.signedIn) {
    ensureTurbineClasses();
    if (rankOpen) loadRanking(false);
  }
  renderRanking();
  syncWhatIfSite(true);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF6Features();
  } else {
    window.addEventListener('DOMContentLoaded', mountF6Features, { once: true });
  }
}
