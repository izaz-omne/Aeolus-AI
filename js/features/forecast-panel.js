/**
 * Step PF2: Open-Meteo Wind & Estimated Generation Forecast Panel.
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoint (snake_case):
 * - GET /api/v1/sites/{site_id}/forecast?hours=24|48|72 (SiteForecastOut)
 */

import { Api } from '../api.js';

export const ALLOWED_FORECAST_HOURS = Object.freeze([24, 48, 72]);
export const DEFAULT_FORECAST_HOURS = 24;
export const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Escape HTML special characters for safe DOM string interpolation. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/** Validate UUID string for backend site IDs. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/** Normalize forecast window hours to an allowed value: 24, 48, or 72. */
export function normalizeForecastHours(hours) {
  const num = Number(hours);
  if (Number.isInteger(num) && ALLOWED_FORECAST_HOURS.includes(num)) {
    return num;
  }
  return DEFAULT_FORECAST_HOURS;
}

/** Build the GET /sites/{site_id}/forecast?hours=... path, or null if siteId is not a UUID. */
export function buildForecastPath(siteId, hours = DEFAULT_FORECAST_HOURS) {
  if (!isUuid(siteId)) return null;
  const cleanId = siteId.trim();
  const h = normalizeForecastHours(hours);
  return `/sites/${encodeURIComponent(cleanId)}/forecast?hours=${h}`;
}

/** Format an ISO-8601 UTC timestamp concisely (YYYY-MM-DD HH:MM UTC). */
export function formatForecastTimestamp(isoString) {
  if (typeof isoString !== 'string' || !isoString.trim()) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString.trim();
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} UTC`;
}

/** Format total estimated energy in kWh (with MWh equivalent when >= 1,000 kWh). */
export function formatEnergyKwh(kwh) {
  if (typeof kwh !== 'number' || !Number.isFinite(kwh)) return '—';
  if (Math.abs(kwh) >= 1000) {
    const mwh = kwh / 1000;
    const mwhStr = mwh.toLocaleString('en-US', {
      minimumFractionDigits: Math.abs(mwh) >= 100 ? 1 : 2,
      maximumFractionDigits: Math.abs(mwh) >= 100 ? 1 : 2,
    });
    const kwhStr = Math.round(kwh).toLocaleString('en-US');
    return `${mwhStr} MWh (${kwhStr} kWh)`;
  }
  return `${Math.round(kwh).toLocaleString('en-US')} kWh`;
}

/** Format power in kW or MW. */
export function formatPowerKw(kw) {
  if (typeof kw !== 'number' || !Number.isFinite(kw)) return '—';
  if (Math.abs(kw) >= 1000) {
    return `${(kw / 1000).toFixed(2)} MW`;
  }
  return `${Math.round(kw).toLocaleString('en-US')} kW`;
}

/** Format estimated capacity factor (0..1) or null (e.g. 0 turbines). */
export function formatCapacityFactor(cf) {
  if (typeof cf === 'number' && Number.isFinite(cf)) {
    return {
      text: `${(cf * 100).toFixed(1)}%`,
      sub: 'estimated over window',
    };
  }
  return {
    text: 'N/A',
    sub: '0 turbines / no rated capacity',
  };
}

/** Format forecast height vs turbine hub height without vertical shear scaling. */
export function formatHeightSummary(windHeightM, hubHeightM, diffM) {
  const hasWind = typeof windHeightM === 'number' && Number.isFinite(windHeightM);
  const hasHub = typeof hubHeightM === 'number' && Number.isFinite(hubHeightM);
  if (!hasWind && !hasHub) return '—';
  const wText = hasWind ? `${Math.round(windHeightM)} m wind` : '—';
  const hText = hasHub ? `${Math.round(hubHeightM)} m hub` : '—';
  const diffVal = typeof diffM === 'number' && Number.isFinite(diffM)
    ? diffM
    : (hasWind && hasHub ? windHeightM - hubHeightM : null);
  if (diffVal === null) return `${wText} vs ${hText}`;
  const sign = diffVal > 0 ? `+${Math.round(diffVal)}` : `${Math.round(diffVal)}`;
  return `${wText} vs ${hText} (${sign} m, no shear)`;
}

/** Choose MW or kW chart scaling from series estimated_power_kw values. */
export function choosePowerUnit(series) {
  if (!Array.isArray(series) || !series.length) {
    return { unit: 'kW', scale: 1 };
  }
  let maxKw = 0;
  for (const pt of series) {
    const val = Number(pt?.estimated_power_kw);
    if (Number.isFinite(val) && val > maxKw) maxKw = val;
  }
  if (maxKw >= 1000) {
    return { unit: 'MW', scale: 1000 };
  }
  return { unit: 'kW', scale: 1 };
}

/** Classify an ApiError or generic error into an explicit forecast UI state descriptor. */
export function classifyForecastError(err, fallbackMsg = 'Could not load wind forecast.') {
  const status = err?.status ?? 0;
  const code = String(err?.code || '').trim().toUpperCase();
  const retryAfter = err?.retryAfter ?? null;

  if (err?.isAuthError || status === 401 || code === 'NOT_AUTHENTICATED') {
    return {
      kind: 'auth',
      title: 'Sign in required',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again to load site forecasts.',
      retryAfter,
      requiresSignIn: true,
      canRetry: false,
    };
  }

  if (err?.isNotFound || status === 404 || code === 'SITE_NOT_FOUND') {
    return {
      kind: 'not_found',
      title: 'Site not found',
      message: err?.friendlyMessage || 'This site was not found in your account. Try reloading your sites.',
      retryAfter,
      requiresSignIn: false,
      canRetry: false,
    };
  }

  if (status === 422) {
    if (code === 'FORECAST_MISSING_COORDINATES') {
      return {
        kind: 'missing_coordinates',
        title: 'Missing site coordinates',
        message: err?.friendlyMessage || 'This site does not have valid WGS84 coordinates for a weather forecast.',
        retryAfter,
        requiresSignIn: false,
        canRetry: false,
      };
    }
    if (code === 'FORECAST_MISSING_POWER_CURVE') {
      return {
        kind: 'missing_power_curve',
        title: 'Missing power curve',
        message: err?.friendlyMessage || 'This site is missing a valid turbine class power curve for generation estimates.',
        retryAfter,
        requiresSignIn: false,
        canRetry: false,
      };
    }
    return {
      kind: 'validation',
      title: 'Invalid forecast request',
      message: err?.friendlyMessage || 'Invalid site or forecast window parameters.',
      retryAfter,
      requiresSignIn: false,
      canRetry: false,
    };
  }

  if (err?.isRateLimited || status === 429 || code === 'RATE_LIMITED') {
    const wait = retryAfter ? ` Please wait ${retryAfter} seconds before retrying.` : ' Please wait a moment before retrying.';
    return {
      kind: 'rate_limit',
      title: 'Rate limit reached',
      message: err?.friendlyMessage || `Too many requests.${wait}`,
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 503 || code === 'FORECAST_UNAVAILABLE') {
    return {
      kind: 'unavailable',
      title: 'Forecast temporarily unavailable',
      message: err?.friendlyMessage || 'External Open-Meteo forecast could not be reached and no cached data is available. The rest of the dashboard remains usable.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 502 || status === 504) {
    return {
      kind: 'waking',
      title: 'Server waking up',
      message: err?.friendlyMessage || 'The backend server is waking up or temporarily unreachable. Please try again shortly.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      title: 'Forecast timed out',
      message: err?.friendlyMessage || 'The request took too long while waiting for the server. Please retry.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isNetworkError) {
    return {
      kind: 'network',
      title: 'Connection error',
      message: err?.friendlyMessage || 'Can’t reach the backend server. Check your connection; the rest of the dashboard stays usable.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  return {
    kind: 'error',
    title: 'Forecast unavailable',
    message: err?.friendlyMessage || err?.message || fallbackMsg,
    retryAfter,
    requiresSignIn: false,
    canRetry: true,
  };
}

/** Collect clean assumptions strings for the assumptions popover. */
export function buildAssumptionsItems(data) {
  const items = [];
  if (Array.isArray(data?.assumptions)) {
    for (const raw of data.assumptions) {
      const text = String(raw ?? '').trim();
      if (text) items.push(text);
    }
  }
  if (!items.length) {
    if (typeof data?.wind_height_m === 'number' && typeof data?.hub_height_m === 'number') {
      items.push(
        `Open-Meteo wind speed queried at ${data.wind_height_m} m vs ${data.hub_height_m} m hub height without vertical shear scaling.`,
      );
    }
    items.push('Estimated generation converts forecast wind speed using the selected generic turbine power curve (no wake losses).');
    items.push('External Open-Meteo Weather Forecast API (CC BY 4.0) — not an AEOLUS trained forecast model.');
  }
  return items;
}

function niceCeilAxis(maxVal, minTop = 1, steps = 4) {
  if (!Number.isFinite(maxVal) || maxVal <= 0) return minTop;
  const rawStep = Math.max(maxVal, minTop) / steps;
  const pow = 10 ** Math.floor(Math.log10(rawStep));
  const frac = rawStep / pow;
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  return niceFrac * pow * steps;
}

function formatAxisTick(val) {
  if (val === 0) return '0';
  if (Math.abs(val) >= 100) return String(Math.round(val));
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(1);
}

function buildTimeTicks(points, X, T, H, B) {
  const n = points.length;
  if (!n) return '';
  if (n === 1) {
    const lbl = formatShortUtcTick(points[0].timestamp, true);
    return `<line x1="${X(0).toFixed(1)}" x2="${X(0).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="var(--chart-grid)"/>`
      + `<text x="${X(0).toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="8.5" fill="var(--muted)" font-family="IBM Plex Mono">${escapeHtml(lbl)}</text>`;
  }

  const stepHours = n <= 24 ? 6 : n <= 48 ? 12 : 24;
  let ticks = '';
  let drawn = 0;

  points.forEach((pt, i) => {
    const dt = new Date(pt.timestamp);
    if (Number.isNaN(dt.getTime())) return;
    const hr = dt.getUTCHours();
    if (hr % stepHours !== 0) return;
    const x = X(i);
    const lbl = hr === 0
      ? dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })
      : `${String(hr).padStart(2, '0')}h`;
    ticks += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${H - B}" stroke="var(--chart-grid)"/>`
      + `<text x="${x.toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="8.5" fill="var(--muted)" font-family="IBM Plex Mono">${escapeHtml(lbl)}</text>`;
    drawn += 1;
  });

  if (drawn === 0) {
    const first = formatShortUtcTick(points[0].timestamp, true);
    const last = formatShortUtcTick(points[n - 1].timestamp, true);
    ticks += `<text x="${X(0).toFixed(1)}" y="${H - 5}" text-anchor="start" font-size="8.5" fill="var(--muted)" font-family="IBM Plex Mono">${escapeHtml(first)}</text>`;
    ticks += `<text x="${X(n - 1).toFixed(1)}" y="${H - 5}" text-anchor="end" font-size="8.5" fill="var(--muted)" font-family="IBM Plex Mono">${escapeHtml(last)}</text>`;
  }

  return ticks;
}

function formatShortUtcTick(iso, includeDate = false) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = `${String(dt.getUTCHours()).padStart(2, '0')}:00`;
  if (!includeDate) return hh;
  const day = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  return `${day} ${hh}`;
}

/**
 * Render an inline SVG chart for forecast wind speed (m/s) matching the
 * existing dashboard `.chart` style (`js/app.js:windChart`).
 */
export function buildWindSpeedChartSvg(series, { windHeightM = null, forecastHours = 24 } = {}) {
  const heightLabel = typeof windHeightM === 'number' && Number.isFinite(windHeightM)
    ? `at ${Math.round(windHeightM)} m`
    : 'at forecast height';
  const winLabel = normalizeForecastHours(forecastHours);
  const caption = `<div class="cap"><span>Forecast wind speed ${escapeHtml(heightLabel)} · ${winLabel} h (m/s)</span><span>UTC · Open-Meteo</span></div>`;

  const points = Array.isArray(series)
    ? series
        .map((pt) => ({
          timestamp: String(pt?.timestamp ?? ''),
          speed: Number(pt?.wind_speed_ms),
          dir: typeof pt?.wind_direction_deg === 'number' && Number.isFinite(pt.wind_direction_deg)
            ? pt.wind_direction_deg
            : null,
        }))
        .filter((pt) => Number.isFinite(pt.speed) && pt.speed >= 0)
    : [];

  if (!points.length) {
    return `<div class="chart pf2-chart">${caption}<div class="pf2-empty-chart">No hourly wind speed points available for this forecast window.</div></div>`;
  }

  const speeds = points.map((p) => p.speed);
  const minWs = Math.min(...speeds);
  const maxWs = Math.max(...speeds);
  const meanWs = speeds.reduce((acc, v) => acc + v, 0) / speeds.length;

  const W = 312;
  const H = 128;
  const L = 30;
  const R = 8;
  const T = 10;
  const B = 20;
  const n = points.length;
  const vmax = Math.max(10, Math.ceil(maxWs / 5) * 5);
  const yStep = vmax <= 10 ? 2 : vmax <= 25 ? 5 : 10;

  const X = (i) => (n <= 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const Y = (y) => T + (1 - y / vmax) * (H - T - B);

  let grid = '';
  for (let y = 0; y <= vmax; y += yStep) {
    const yy = Y(y).toFixed(1);
    grid += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--chart-grid)"/>`
      + `<text x="${L - 5}" y="${(Y(y) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="var(--muted)" font-family="IBM Plex Mono">${y}</text>`;
  }
  grid += buildTimeTicks(points, X, T, H, B);

  let pathMarkup = '';
  if (n === 1) {
    const cx = X(0).toFixed(1);
    const cy = Y(points[0].speed).toFixed(1);
    pathMarkup = `<circle cx="${cx}" cy="${cy}" r="3.5" fill="var(--accent)" stroke="var(--panel)" stroke-width="1.5"/>`;
  } else {
    const line = points
      .map((pt, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(pt.speed).toFixed(1)}`)
      .join('');
    const area = `${line}L${X(n - 1).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z`;
    pathMarkup = `<path d="${area}" fill="url(#pf2-ws-area)"/>`
      + `<path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  const hoverMarkers = points
    .map((pt, i) => {
      const tipTime = formatShortUtcTick(pt.timestamp, true) || `Hour ${i + 1}`;
      const dirPart = pt.dir !== null ? ` · ${Math.round(pt.dir)}°` : '';
      return `<circle cx="${X(i).toFixed(1)}" cy="${Y(pt.speed).toFixed(1)}" r="4" fill="transparent"><title>${escapeHtml(`${tipTime}: ${pt.speed.toFixed(1)} m/s${dirPart}`)}</title></circle>`;
    })
    .join('');

  const aria = `Forecast wind speed ${heightLabel} over ${winLabel} hours (${points.length} points), peak ${maxWs.toFixed(1)} m/s`;

  return `<div class="chart pf2-chart">
    ${caption}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(aria)}">
      <defs>
        <linearGradient id="pf2-ws-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--accent)" stop-opacity="0.24"/>
          <stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      ${pathMarkup}
      ${hoverMarkers}
    </svg>
    <div class="pf2-chart-stats">
      <span>Min <b>${minWs.toFixed(1)} m/s</b></span>
      <span>Mean <b>${meanWs.toFixed(1)} m/s</b></span>
      <span>Peak <b>${maxWs.toFixed(1)} m/s</b></span>
    </div>
  </div>`;
}

/**
 * Render an inline SVG chart for estimated generation (kW or MW) from the
 * generic turbine power curve, clearly labelled as an estimate.
 */
export function buildGenerationChartSvg(
  series,
  { forecastHours = 24, nTurbines = null, ratedCapacityKw = null } = {},
) {
  const { unit, scale } = choosePowerUnit(series);
  const winLabel = normalizeForecastHours(forecastHours);
  const caption = `<div class="cap"><span>Estimated generation (${escapeHtml(unit)}) · ${winLabel} h</span><span>Estimate · power curve</span></div>`;

  const points = Array.isArray(series)
    ? series
        .map((pt) => ({
          timestamp: String(pt?.timestamp ?? ''),
          powerKw: Number(pt?.estimated_power_kw),
          energyKwh: Number(pt?.interval_energy_kwh),
        }))
        .filter((pt) => Number.isFinite(pt.powerKw) && pt.powerKw >= 0)
    : [];

  if (!points.length) {
    return `<div class="chart pf2-chart">${caption}<div class="pf2-empty-chart">No hourly generation estimate points available.</div></div>`;
  }

  const scaled = points.map((p) => p.powerKw / scale);
  const maxScaled = Math.max(...scaled);
  const maxKw = Math.max(...points.map((p) => p.powerKw));
  const meanKw = points.reduce((acc, p) => acc + p.powerKw, 0) / points.length;

  const W = 312;
  const H = 128;
  const L = 36;
  const R = 8;
  const T = 10;
  const B = 20;
  const n = points.length;
  const vmax = niceCeilAxis(maxScaled, 1, 4);
  const yStep = vmax / 4;

  const X = (i) => (n <= 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const Y = (y) => T + (1 - y / vmax) * (H - T - B);

  let grid = '';
  for (let idx = 0; idx <= 4; idx += 1) {
    const val = idx * yStep;
    const yy = Y(val).toFixed(1);
    grid += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--chart-grid)"/>`
      + `<text x="${L - 5}" y="${(Y(val) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="var(--muted)" font-family="IBM Plex Mono">${formatAxisTick(val)}</text>`;
  }
  grid += buildTimeTicks(points, X, T, H, B);

  let pathMarkup = '';
  if (n === 1) {
    const cx = X(0).toFixed(1);
    const cy = Y(scaled[0]).toFixed(1);
    pathMarkup = `<circle cx="${cx}" cy="${cy}" r="3.5" fill="var(--ok)" stroke="var(--panel)" stroke-width="1.5"/>`;
  } else {
    const line = scaled
      .map((val, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(val).toFixed(1)}`)
      .join('');
    const area = `${line}L${X(n - 1).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z`;
    pathMarkup = `<path d="${area}" fill="url(#pf2-gen-area)"/>`
      + `<path d="${line}" fill="none" stroke="var(--ok)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  const hoverMarkers = points
    .map((pt, i) => {
      const tipTime = formatShortUtcTick(pt.timestamp, true) || `Hour ${i + 1}`;
      const pText = `${(pt.powerKw / scale).toFixed(unit === 'MW' ? 2 : 0)} ${unit}`;
      const eText = Number.isFinite(pt.energyKwh) ? ` · ${Math.round(pt.energyKwh).toLocaleString('en-US')} kWh` : '';
      return `<circle cx="${X(i).toFixed(1)}" cy="${Y(pt.powerKw / scale).toFixed(1)}" r="4" fill="transparent"><title>${escapeHtml(`${tipTime}: ${pText} (est.)${eText}`)}</title></circle>`;
    })
    .join('');

  const zeroNote = (nTurbines === 0 || maxKw <= 0)
    ? `<span class="pf2-zero-note">${nTurbines === 0 ? '0 turbines placed (0 kW est.)' : 'Wind below cut-in across window'}</span>`
    : '';

  const ratedPart = typeof ratedCapacityKw === 'number' && Number.isFinite(ratedCapacityKw) && ratedCapacityKw > 0
    ? `<span>Rated <b>${escapeHtml(formatPowerKw(ratedCapacityKw))}</b></span>`
    : '';

  const aria = `Estimated generation in ${unit} over ${winLabel} hours, peak ${formatPowerKw(maxKw)}`;

  return `<div class="chart pf2-chart">
    ${caption}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(aria)}">
      <defs>
        <linearGradient id="pf2-gen-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ok)" stop-opacity="0.22"/>
          <stop offset="1" stop-color="var(--ok)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      ${pathMarkup}
      ${hoverMarkers}
    </svg>
    <div class="pf2-chart-stats">
      <span>Avg <b>${escapeHtml(formatPowerKw(meanKw))}</b></span>
      <span>Peak <b>${escapeHtml(formatPowerKw(maxKw))}</b></span>
      ${ratedPart}
    </div>
    ${zeroNote}
  </div>`;
}

function injectPf2Styles() {
  if (document.getElementById('aeolus-pf2-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-pf2-styles';
  style.textContent = `
    .pf2-forecast{border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:14px}
    .pf2-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}
    .pf2-title-wrap{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
    .pf2-title-wrap h3{margin:0}
    .pf2-actions{display:flex;align-items:center;gap:4px}
    .pf2-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
    .pf2-metrics .metric{min-width:0}
    .pf2-metrics .metric .v{white-space:normal;line-height:1.25;overflow-wrap:anywhere}
    .pf2-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}
    .pf2-hours-seg{display:inline-flex}
    .pf2-hours-seg button{padding:4px 9px;font-size:11.5px;font-family:var(--mono)}
    .pf2-stale-banner{display:flex;align-items:flex-start;gap:7px;margin-bottom:10px;padding:8px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 50%,var(--line2));background:color-mix(in srgb,var(--warn) 11%,var(--panel2));font-size:11.5px;line-height:1.4;color:var(--text)}
    .pf2-stale-banner svg{color:var(--warn);flex:none;margin-top:1px}
    .pf2-meta-card{display:flex;flex-direction:column;gap:4px;padding:7px 9px;border-radius:6px;border:1px solid var(--line);background:var(--bg2);margin-bottom:10px;font-size:11px;line-height:1.35;color:var(--text2);overflow-wrap:anywhere}
    .pf2-meta-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .pf2-meta-label{color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:.06em;flex:none}
    .pf2-meta-val{color:var(--text);font-family:var(--mono);font-size:10.5px}
    .pf2-source-text{font-size:10.5px;color:var(--text2)}
    .pf2-chart{margin-top:10px}
    .pf2-chart-stats{display:flex;align-items:center;justify-content:space-between;gap:4px 6px;flex-wrap:wrap;margin-top:4px;font-size:10px;color:var(--muted)}
    .pf2-chart-stats b{color:var(--text);font-family:var(--mono);font-weight:500}
    .pf2-zero-note{display:block;margin-top:4px;font-size:10.5px;color:var(--warn)}
    .pf2-empty-chart{padding:10px;border:1px dashed var(--line2);border-radius:6px;font-size:11.5px;color:var(--muted);background:var(--bg2);text-align:center}
    .pf2-state-box{border:1px dashed var(--line2);border-radius:7px;padding:11px;font-size:12px;line-height:1.45;color:var(--text2);background:var(--bg2)}
    .pf2-state-box.is-warn{border-color:color-mix(in srgb,var(--warn) 45%,var(--line2))}
    .pf2-state-box.is-err{border-color:color-mix(in srgb,var(--danger) 45%,var(--line2))}
    .pf2-state-title{display:flex;align-items:center;gap:6px;font-weight:500;color:var(--text);margin-bottom:4px}
    .pf2-state-box.is-warn .pf2-state-title svg{color:var(--warn)}
    .pf2-state-box.is-err .pf2-state-title svg{color:var(--danger)}
    .pf2-disclaimer{display:flex;align-items:flex-start;gap:7px;margin-top:10px;padding:7px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line2));background:color-mix(in srgb,var(--warn) 8%,var(--panel2));font-size:11px;line-height:1.4;color:var(--text2)}
    .pf2-disclaimer svg{color:var(--warn);flex:none;margin-top:1px}
    .pf2-disclaimer strong{color:var(--warn);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.05em;margin-right:4px}
    .pf2-assumptions-popover{position:fixed;inset:0;margin:auto;width:min(360px,calc(100vw - 24px));max-height:min(420px,calc(100vh - 32px));overflow:auto;padding:12px 14px;border:1px solid var(--line2);border-radius:9px;background:var(--panel);color:var(--text);box-shadow:var(--shadow);z-index:40}
    .pf2-assumptions-popover::backdrop{background:rgba(4,9,14,.55)}
    .pf2-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--line)}
    .pf2-pop-head strong{font-size:12.5px;font-weight:600}
    .pf2-pop-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:11.5px;line-height:1.45;color:var(--text2)}
    .pf2-pop-foot{margin-top:10px;padding-top:8px;border-top:1px solid var(--line);font-size:10.5px;color:var(--muted)}
    .pf2-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.pf2-spin{animation:none}}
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

function mountForecastPanel() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  injectPf2Styles();

  const forecastCache = new Map();
  let selectedHours = DEFAULT_FORECAST_HOURS;
  let forecastState = { status: 'idle', key: '', data: null, error: null };
  let forecastAbort = null;
  let forecastSeq = 0;

  function resolveRemoteSiteId(site) {
    if (!site || site.isSample) return null;
    const syncedId = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(syncedId)) return syncedId;
    if (isUuid(site.id)) return site.id;
    return null;
  }

  function cacheKeyFor(remoteId, site, hours) {
    const lat = Number(site?.lat).toFixed(5);
    const lon = Number(site?.lon).toFixed(5);
    const model = String(site?.model || '');
    const count = Array.isArray(site?.turbines) ? site.turbines.length : 0;
    return `${remoteId}:${hours}:${lat},${lon}:${model}:${count}`;
  }

  async function loadForecast(force = false) {
    const site = store.site();
    if (!site) {
      forecastAbort?.abort();
      forecastState = { status: 'idle', key: '', data: null, error: null };
      renderForecast();
      return;
    }

    if (!Api.signedIn || site.isSample) {
      forecastAbort?.abort();
      forecastState = { status: 'signed_out', key: '', data: null, error: null };
      renderForecast();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      forecastAbort?.abort();
      forecastState = { status: 'syncing', key: '', data: null, error: null };
      renderForecast();
      return;
    }

    const hours = normalizeForecastHours(selectedHours);
    const key = cacheKeyFor(remoteId, site, hours);

    if (!force && forecastCache.has(key)) {
      forecastAbort?.abort();
      forecastState = { status: 'ok', key, data: forecastCache.get(key), error: null };
      renderForecast();
      return;
    }

    if (!force && forecastState.status === 'loading' && forecastState.key === key) {
      return;
    }

    const path = buildForecastPath(remoteId, hours);
    if (!path) {
      forecastAbort?.abort();
      forecastState = {
        status: 'error',
        key,
        data: null,
        error: {
          kind: 'validation',
          title: 'Invalid site ID',
          message: 'Forecast cannot be requested until this site has a valid backend ID.',
          retryAfter: null,
          requiresSignIn: false,
          canRetry: false,
        },
      };
      renderForecast();
      return;
    }

    forecastAbort?.abort();
    const controller = new AbortController();
    forecastAbort = controller;
    const seq = ++forecastSeq;
    forecastState = { status: 'loading', key, data: null, error: null };
    renderForecast();

    try {
      const data = await Api.get(path, { signal: controller.signal });
      if (seq !== forecastSeq || controller.signal.aborted) return;
      forecastCache.set(key, data);
      forecastState = { status: 'ok', key, data, error: null };
      renderForecast();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== forecastSeq) return;
      forecastState = {
        status: 'error',
        key,
        data: null,
        error: classifyForecastError(err, 'Could not load wind forecast.'),
      };
      renderForecast();
    }
  }

  function renderHoursControl(disabled = false) {
    return `<div class="seg pf2-hours-seg" role="group" aria-label="Forecast window">
      ${ALLOWED_FORECAST_HOURS.map((h) => {
        const active = h === selectedHours;
        return `<button type="button" class="${active ? 'on' : ''}" data-pf2-hours="${h}" aria-pressed="${String(active)}" ${disabled ? 'disabled' : ''}>${h} h</button>`;
      }).join('')}
    </div>`;
  }

  function renderAssumptionsPopover(data) {
    const items = buildAssumptionsItems(data);
    const heightNote = formatHeightSummary(
      data?.wind_height_m,
      data?.hub_height_m,
      data?.height_difference_m,
    );

    return `<div id="pf2AssumptionsPopover" class="pf2-assumptions-popover" popover role="dialog" aria-label="Forecast assumptions">
      <div class="pf2-pop-head">
        <strong>Forecast assumptions &amp; attribution</strong>
        <button type="button" class="btn sm ghost" id="pf2AssumptionsClose" popovertarget="pf2AssumptionsPopover" popovertargetaction="hide" aria-label="Close assumptions">
          <i data-lucide="x"></i>
        </button>
      </div>
      <ul class="pf2-pop-list">
        ${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
      <div class="pf2-pop-foot">
        <div>Height check: <span class="mono">${escapeHtml(heightNote)}</span></div>
        <div>Estimates only — ${escapeHtml(DEFAULT_DISCLAIMER)}.</div>
      </div>
    </div>`;
  }

  function renderForecast() {
    const el = document.getElementById('windForecastSec');
    if (!el) return;

    const site = store.site();
    if (!site) {
      el.innerHTML = `<div class="pf2-forecast">
        <div class="sec-h pf2-head">
          <div class="pf2-title-wrap">
            <h3>Forecast (Open-Meteo)</h3>
            <span class="badge">Estimate</span>
          </div>
        </div>
        <div class="empty">Select a site to view Open-Meteo wind speed and estimated generation forecasts.</div>
      </div>`;
      return;
    }

    const canRefresh = Api.signedIn && !site.isSample;
    const isStale = forecastState.status === 'ok' && forecastState.data?.stale === true;
    const staleBadge = isStale
      ? '<span class="badge warn" title="Serving cached forecast because Open-Meteo was unreachable"><i></i>STALE CACHE</span>'
      : '';

    const head = `<div class="sec-h pf2-head">
      <div class="pf2-title-wrap">
        <h3>Forecast (Open-Meteo)</h3>
        <span class="badge acc"><i></i>Estimate</span>
        ${staleBadge}
      </div>
      <div class="pf2-actions">
        ${forecastState.status === 'ok' && forecastState.data
          ? '<button type="button" class="btn sm ghost" id="pf2AssumptionsBtn" popovertarget="pf2AssumptionsPopover" title="View forecast assumptions"><i data-lucide="info"></i><span>Assumptions</span></button>'
          : ''}
        ${canRefresh
          ? '<button type="button" class="btn sm ghost" id="pf2Refresh" title="Refresh forecast"><i data-lucide="refresh-cw"></i></button>'
          : ''}
      </div>
    </div>`;

    let body = '';

    if (!Api.signedIn || site.isSample) {
      body = `<div class="pf2-state-box">
        <div class="pf2-state-title"><i data-lucide="lock"></i><span>Sign in for site forecast</span></div>
        <div>Sign in to fetch 24 h / 48 h / 72 h Open-Meteo wind forecasts and estimated farm generation for your saved sites.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" id="pf2SignIn">Sign in</button></div>
      </div>`;
    } else if (forecastState.status === 'syncing' || forecastState.status === 'loading') {
      const msg = forecastState.status === 'syncing'
        ? 'Saving site changes before fetching forecast…'
        : Api.isWaking
          ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
          : `Loading ${selectedHours}-hour Open-Meteo forecast…`;
      body = `<div class="pf2-toolbar">${renderHoursControl(true)}</div>
        <div class="pf2-state-box" role="status" aria-live="polite" style="margin-bottom:8px">
          <div class="pf2-state-title"><i data-lucide="loader-circle" class="pf2-spin"></i><span>${escapeHtml(msg)}</span></div>
        </div>
        <div class="skel" style="width:100%;height:96px;border-radius:6px"></div>`;
    } else if (forecastState.status === 'error' && forecastState.error) {
      const err = forecastState.error;
      const boxCls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const actionBtn = err.requiresSignIn
        ? '<button type="button" class="btn sm" id="pf2SignIn">Sign in</button>'
        : err.canRetry
          ? '<button type="button" class="btn sm" id="pf2Retry"><i data-lucide="refresh-cw"></i>Retry</button>'
          : '';
      body = `<div class="pf2-toolbar">${renderHoursControl(false)}</div>
        <div class="pf2-state-box ${boxCls}" role="alert">
          <div class="pf2-state-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(err.title)}</span></div>
          <div>${escapeHtml(err.message)}</div>
          ${actionBtn ? `<div class="rowb" style="margin-top:8px">${actionBtn}</div>` : ''}
        </div>`;
    } else if (forecastState.status === 'ok' && forecastState.data) {
      const d = forecastState.data;
      const series = Array.isArray(d.series) ? d.series : [];
      const cf = formatCapacityFactor(d.estimated_capacity_factor);
      const heightSummary = formatHeightSummary(d.wind_height_m, d.hub_height_m, d.height_difference_m);
      const turbineInfo = `${typeof d.n_turbines === 'number' ? d.n_turbines : '—'} × ${d.turbine_class_id || '—'}`;
      const disclaimerText = (typeof d.disclaimer === 'string' && d.disclaimer.trim())
        ? d.disclaimer.trim()
        : DEFAULT_DISCLAIMER;

      const staleBanner = d.stale === true
        ? `<div class="pf2-stale-banner" role="status">
            <i data-lucide="clock-alert"></i>
            <div><strong>Stale cache:</strong> Live Open-Meteo fetch failed, so cached data from <span class="mono">${escapeHtml(formatForecastTimestamp(d.generated_at))}</span> is shown. Do not treat as live conditions.</div>
          </div>`
        : '';

      const noDataBanner = !series.length
        ? `<div class="pf2-state-box is-warn" style="margin-bottom:10px">
            <div class="pf2-state-title"><i data-lucide="cloud-off"></i><span>No forecast points returned</span></div>
            <div>The forecast response contained 0 hourly points for this ${normalizeForecastHours(d.forecast_hours)} h window.</div>
          </div>`
        : '';

      body = `<div class="pf2-toolbar">
          ${renderHoursControl(false)}
          <span class="mono" style="font-size:10.5px;color:var(--muted)">${escapeHtml(`${series.length} hourly pts`)}</span>
        </div>
        ${staleBanner}
        <div class="pf2-meta-card">
          <div class="pf2-meta-row">
            <span class="pf2-meta-label">${d.stale === true ? 'Cached at' : 'Generated'}</span>
            <span class="pf2-meta-val">${escapeHtml(formatForecastTimestamp(d.generated_at))}</span>
          </div>
          <div class="pf2-source-text">${escapeHtml(d.forecast_source || 'Open-Meteo Weather Forecast API')}</div>
        </div>
        ${noDataBanner}
        <div class="metrics pf2-metrics">
          <div class="metric">
            <div class="k">Total expected energy</div>
            <div class="v" style="font-size:13.5px">${escapeHtml(formatEnergyKwh(d.total_estimated_energy_kwh))}</div>
            <div class="s">estimate · ${normalizeForecastHours(d.forecast_hours)} h window</div>
          </div>
          <div class="metric">
            <div class="k">Est. capacity factor</div>
            <div class="v">${escapeHtml(cf.text)}</div>
            <div class="s">${escapeHtml(cf.sub)}</div>
          </div>
          <div class="metric">
            <div class="k">Wind / hub height</div>
            <div class="v" style="font-size:12px;white-space:normal">${escapeHtml(heightSummary)}</div>
            <div class="s">nearest Open-Meteo height</div>
          </div>
          <div class="metric">
            <div class="k">Turbine fleet</div>
            <div class="v" style="font-size:13px">${escapeHtml(turbineInfo)}</div>
            <div class="s">${escapeHtml(formatPowerKw(d.rated_capacity_kw))} rated</div>
          </div>
        </div>
        ${buildWindSpeedChartSvg(series, {
          windHeightM: d.wind_height_m,
          forecastHours: d.forecast_hours,
        })}
        ${buildGenerationChartSvg(series, {
          forecastHours: d.forecast_hours,
          nTurbines: d.n_turbines,
          ratedCapacityKw: d.rated_capacity_kw,
        })}
        <div class="pf2-disclaimer" role="note">
          <i data-lucide="info"></i>
          <div><strong>Screening estimate</strong>${escapeHtml(disclaimerText)} — values are estimates from an external weather model and generic power curve.</div>
        </div>
        ${renderAssumptionsPopover(d)}`;
    } else {
      body = `<div class="pf2-toolbar">${renderHoursControl(false)}</div>
        <div class="pf2-state-box">Select a forecast window to load wind and generation estimates.</div>`;
    }

    el.innerHTML = `<div class="pf2-forecast">${head}${body}</div>`;

    for (const btn of el.querySelectorAll('[data-pf2-hours]')) {
      btn.addEventListener('click', () => {
        const nextHours = normalizeForecastHours(btn.dataset.pf2Hours);
        if (nextHours === selectedHours && forecastState.status === 'ok') return;
        selectedHours = nextHours;
        loadForecast(false);
      });
    }

    el.querySelector('#pf2Refresh')?.addEventListener('click', () => loadForecast(true));
    el.querySelector('#pf2Retry')?.addEventListener('click', () => loadForecast(true));
    el.querySelector('#pf2SignIn')?.addEventListener('click', openSignInPopover);

    const pop = el.querySelector('#pf2AssumptionsPopover');
    const popBtn = el.querySelector('#pf2AssumptionsBtn');
    const popClose = el.querySelector('#pf2AssumptionsClose');
    if (pop && !('popover' in HTMLElement.prototype)) {
      pop.hidden = true;
      popBtn?.addEventListener('click', () => {
        pop.hidden = !pop.hidden;
      });
      popClose?.addEventListener('click', () => {
        pop.hidden = true;
      });
    }

    refreshIcons();
  }

  /* ------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------ */
  store.on('site:selected', () => {
    try {
      loadForecast(false);
    } catch (err) {
      console.error('PF2 site:selected error:', err);
    }
  });

  store.on('sites', ({ siteId, reason }) => {
    try {
      if (reason === 'load') {
        loadForecast(false);
        return;
      }
      if (siteId === store.selSite && ['location', 'model', 'count', 'layout'].includes(reason)) {
        loadForecast(false);
      }
    } catch (err) {
      console.error('PF2 sites event error:', err);
    }
  });

  store.on('sites:synced', ({ siteId, ok }) => {
    try {
      if (siteId !== store.selSite) return;
      if (ok) {
        loadForecast(true);
      } else if (forecastState.status === 'syncing') {
        forecastState = {
          status: 'error',
          key: '',
          data: null,
          error: {
            kind: 'error',
            title: 'Site sync failed',
            message: 'Site changes failed to save. Retry once saved.',
            retryAfter: null,
            requiresSignIn: false,
            canRetry: true,
          },
        };
        renderForecast();
      }
    } catch (err) {
      console.error('PF2 sites:synced error:', err);
    }
  });

  Api.onChange((signedIn) => {
    try {
      if (!signedIn) {
        forecastAbort?.abort();
        forecastCache.clear();
        forecastState = { status: 'signed_out', key: '', data: null, error: null };
      }
      loadForecast(false);
    } catch (err) {
      console.error('PF2 auth change error:', err);
    }
  });

  Api.onStatus(() => {
    if (forecastState.status === 'loading') {
      renderForecast();
    }
  });

  loadForecast(false);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountForecastPanel();
  } else {
    window.addEventListener('DOMContentLoaded', mountForecastPanel, { once: true });
  }
}
