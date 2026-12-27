/**
 * Step PF1: LangGraph Advisor Panel, Execution Trace, BDT Financial Results,
 * and Print-to-PDF Report Integration.
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoint (snake_case):
 * - POST /api/v1/advisor (AdvisorIn -> AdvisorOut)
 */

import { sayAi } from '../wording.js';
import { Api } from '../api.js';

export const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';
export const DEFAULT_ASSUMPTION_LABEL = 'illustrative assumption, not Bangladesh market data';
export const MAX_QUESTION_CHARS = 1000;
export const MAX_SITE_IDS = 5;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ASSUMPTION_FIELDS = Object.freeze([
  Object.freeze({
    key: 'capex_bdt_per_mw',
    label: 'CAPEX',
    unit: 'BDT/MW',
    min: 1,
    max: 2000000000,
    step: 'any',
    isInt: false,
  }),
  Object.freeze({
    key: 'fixed_opex_bdt_per_mw_year',
    label: 'Fixed OPEX',
    unit: 'BDT/MW·yr',
    min: 0,
    max: 500000000,
    step: 'any',
    isInt: false,
  }),
  Object.freeze({
    key: 'variable_opex_bdt_per_mwh',
    label: 'Variable OPEX',
    unit: 'BDT/MWh',
    min: 0,
    max: 500000,
    step: 'any',
    isInt: false,
  }),
  Object.freeze({
    key: 'tariff_bdt_per_mwh',
    label: 'Tariff',
    unit: 'BDT/MWh',
    min: 0,
    max: 500000,
    step: 'any',
    isInt: false,
  }),
  Object.freeze({
    key: 'discount_rate',
    label: 'Discount rate',
    unit: 'fraction/yr (0–1)',
    min: 0,
    max: 1,
    step: '0.005',
    isInt: false,
  }),
  Object.freeze({
    key: 'project_life_years',
    label: 'Project life',
    unit: 'years (1–40)',
    min: 1,
    max: 40,
    step: '1',
    isInt: true,
  }),
  Object.freeze({
    key: 'degradation_per_year',
    label: 'Degradation',
    unit: 'fraction/yr (0–0.05)',
    min: 0,
    max: 0.05,
    step: '0.001',
    isInt: false,
  }),
  Object.freeze({
    key: 'debt_share',
    label: 'Paid with a loan',
    unit: 'fraction (0–0.95)',
    min: 0,
    max: 0.95,
    step: '0.05',
    isInt: false,
  }),
  Object.freeze({
    key: 'debt_interest',
    label: 'Loan interest',
    unit: 'fraction/yr (0–0.5)',
    min: 0,
    max: 0.5,
    step: '0.005',
    isInt: false,
  }),
  Object.freeze({
    key: 'debt_years',
    label: 'Loan time',
    unit: 'years (1–30)',
    min: 1,
    max: 30,
    step: '1',
    isInt: true,
  }),
]);

const ASSUMPTION_KEY_SET = new Set(ASSUMPTION_FIELDS.map((f) => f.key));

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

/** Normalize optional language selection to `"en"`, `"bn"`, or `null`. */
export function normalizeLanguage(lang) {
  const clean = String(lang ?? '').trim().toLowerCase();
  if (clean === 'bn') return 'bn';
  if (clean === 'en') return 'en';
  return null;
}

/**
 * Compute partial financial assumptions overrides containing ONLY fields
 * whose numeric values differ from the backend-echoed defaults/values.
 * Returns `null` when nothing changed.
 */
export function diffAssumptions(echoed, draft) {
  if (!draft || typeof draft !== 'object') return null;
  const out = {};
  let changedCount = 0;

  for (const field of ASSUMPTION_FIELDS) {
    const raw = draft[field.key];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) continue;

    const baseRaw = echoed && typeof echoed === 'object' ? echoed[field.key] : undefined;
    const base = baseRaw === undefined || baseRaw === null || String(baseRaw).trim() === ''
      ? NaN
      : Number(baseRaw);

    if (!Number.isFinite(base) || Math.abs(parsed - base) > 1e-12) {
      out[field.key] = parsed;
      changedCount += 1;
    }
  }

  return changedCount > 0 ? out : null;
}

/**
 * Build a validated `AdvisorIn` request body for `POST /api/v1/advisor`.
 * Respects `additionalProperties: false` on root and `assumptions`.
 */
export function buildAdvisorPayload({ question, siteIds, language, assumptions } = {}) {
  const cleanQuestion = String(question ?? '').trim().slice(0, MAX_QUESTION_CHARS);
  if (!cleanQuestion) return null;

  const payload = { question: cleanQuestion };

  if (Array.isArray(siteIds) && siteIds.length > 0) {
    const seen = new Set();
    const deduped = [];
    for (const id of siteIds) {
      if (!isUuid(id)) continue;
      const trimmed = id.trim();
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(trimmed);
      if (deduped.length >= MAX_SITE_IDS) break;
    }
    if (deduped.length > 0) {
      payload.site_ids = deduped;
    }
  }

  const normalizedLang = normalizeLanguage(language);
  if (normalizedLang) {
    payload.language = normalizedLang;
  }

  if (assumptions && typeof assumptions === 'object' && !Array.isArray(assumptions)) {
    const cleanAssumptions = {};
    let hasAny = false;
    for (const [key, val] of Object.entries(assumptions)) {
      if (!ASSUMPTION_KEY_SET.has(key)) continue;
      if (val === undefined || val === null || String(val).trim() === '') continue;
      const num = Number(val);
      if (!Number.isFinite(num)) continue;
      cleanAssumptions[key] = num;
      hasAny = true;
    }
    if (hasAny) {
      payload.assumptions = cleanAssumptions;
    }
  }

  return payload;
}

/**
 * Normalize `response.actions[]` into honest execution trace rows.
 * Never fabricates steps not present in the API response.
 */
export function normalizeActions(actions) {
  if (!Array.isArray(actions)) return [];
  const validKinds = new Set(['llm', 'service', 'node']);
  const validStatuses = new Set(['completed', 'failed', 'skipped']);
  const out = [];

  for (const item of actions) {
    if (!item || typeof item !== 'object') continue;
    const rawKind = typeof item.kind === 'string' ? item.kind.trim().toLowerCase() : '';
    const rawStatus = typeof item.status === 'string' ? item.status.trim().toLowerCase() : '';
    const duration = typeof item.duration_ms === 'number' && Number.isFinite(item.duration_ms)
      ? item.duration_ms
      : null;

    out.push({
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'step',
      kind: validKinds.has(rawKind) ? rawKind : 'node',
      status: validStatuses.has(rawStatus) ? rawStatus : 'unknown',
      summary: typeof item.summary === 'string' ? item.summary.trim() : '',
      duration_ms: duration,
    });
  }

  return out;
}

/**
 * Classify an `ApiError` or generic error from `POST /api/v1/advisor`.
 */
export function classifyAdvisorError(err, fallbackMsg = 'Could not run the AI advisor.') {
  const status = err?.status ?? 0;
  const code = err?.code ?? '';
  const retryAfter = err?.retryAfter ?? null;

  if (err?.isAuthError || status === 401) {
    return {
      kind: 'auth',
      title: 'Sign-in required',
      message: err?.friendlyMessage || 'Your session has expired. Please sign in again to run the advisor.',
      retryAfter,
      requiresSignIn: true,
      canRetry: false,
    };
  }

  if (status === 422) {
    return {
      kind: 'validation',
      title: 'Invalid request',
      message: err?.friendlyMessage || 'Please check your question, selected sites, or assumption bounds.',
      retryAfter,
      requiresSignIn: false,
      canRetry: false,
    };
  }

  if (err?.isRateLimited || status === 429) {
    const secs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : 60;
    return {
      kind: 'rate_limit',
      title: 'Rate limit reached (20/min)',
      message: err?.friendlyMessage || `Too many advisor requests. Please wait ${secs}s before trying again.`,
      retryAfter: secs,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 503 || code === 'CHAT_UNAVAILABLE') {
    return {
      kind: 'unavailable',
      title: 'Advisor unavailable',
      message:
        err?.friendlyMessage
        || 'AI advisor is temporarily unavailable (503). Wind resource, yield, and other dashboard tabs remain usable.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (status === 502 || status === 504 || err?.isUnavailable) {
    return {
      kind: 'waking',
      title: 'Server waking up',
      message: err?.friendlyMessage || 'The server is waking up or temporarily unreachable. Please try again shortly.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isTimeout) {
    return {
      kind: 'timeout',
      title: 'Request timed out',
      message: err?.friendlyMessage || 'The server took too long while waking up. Please try again.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  if (err?.isNetworkError) {
    return {
      kind: 'network',
      title: 'Connection error',
      message: err?.friendlyMessage || 'Can’t reach the backend server. Check your connection and try again.',
      retryAfter,
      requiresSignIn: false,
      canRetry: true,
    };
  }

  return {
    kind: 'error',
    title: 'Advisor error',
    message: err?.friendlyMessage || err?.message || fallbackMsg,
    retryAfter,
    requiresSignIn: false,
    canRetry: true,
  };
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

/** Format BDT monetary amounts cleanly with sign and thousands separators. */
export function formatBdt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs === 0) return 'BDT 0';
  if (abs >= 1e9) {
    return `${sign}BDT ${(abs / 1e9).toFixed(2)}B (${sign}${Math.round(abs).toLocaleString('en-US')})`;
  }
  if (abs >= 1e6) {
    return `${sign}BDT ${(abs / 1e6).toFixed(2)}M (${sign}${Math.round(abs).toLocaleString('en-US')})`;
  }
  return `${sign}BDT ${Math.round(abs).toLocaleString('en-US')}`;
}

/** Format BDT LCOE value or return explicit N/A with backend `lcoe_note`. */
export function formatLcoe(lcoe, note = null) {
  if (typeof lcoe === 'number' && Number.isFinite(lcoe)) {
    return {
      text: `BDT ${Math.round(lcoe).toLocaleString('en-US')} / MWh`,
      note: null,
    };
  }
  const cleanNote = typeof note === 'string' && note.trim()
    ? note.trim()
    : 'LCOE not defined (zero or negative AEP)';
  return { text: 'N/A', note: cleanNote };
}

/** Format action duration in milliseconds or seconds. */
export function formatDurationMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/** Format an individual echoed financial assumption value with units. */
export function formatAssumptionValue(key, val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  switch (key) {
    case 'capex_bdt_per_mw':
      return `BDT ${Math.round(val).toLocaleString('en-US')} / MW`;
    case 'fixed_opex_bdt_per_mw_year':
      return `BDT ${Math.round(val).toLocaleString('en-US')} / MW·yr`;
    case 'variable_opex_bdt_per_mwh':
    case 'tariff_bdt_per_mwh':
      return `BDT ${Math.round(val).toLocaleString('en-US')} / MWh`;
    case 'discount_rate':
      return `${(val * 100).toFixed(1)}% (${val})`;
    case 'debt_share':
    case 'debt_interest':
      return `${(val * 100).toFixed(1)}% (${val})`;
    case 'debt_years':
    case 'project_life_years':
      return `${Math.round(val)} years`;
    case 'degradation_per_year':
      return `${(val * 100).toFixed(2)}%/yr (${val})`;
    default:
      return String(val);
  }
}

/**
 * Render advisor Markdown safely with `marked` + `DOMPurify`, preserving UTF-8 / Bengali script.
 * Falls back to escaped paragraphs when libraries are unavailable.
 */
export function renderAdvisorMarkdown(text, libs = {}) {
  text = sayAi(text);
  const raw = String(text ?? '').trim();
  if (!raw) return '<p class="pf1-muted">No narrative answer returned.</p>';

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

/** Extract the first non-null echoed assumptions object from an `AdvisorOut` response. */
export function extractEchoedAssumptions(result) {
  if (!result || typeof result !== 'object') return null;
  if (Array.isArray(result.sites)) {
    for (const site of result.sites) {
      if (site?.financial?.assumptions && typeof site.financial.assumptions === 'object') {
        return site.financial.assumptions;
      }
    }
  }
  const sections = result.report?.sections;
  if (Array.isArray(sections)) {
    const fin = sections.find((s) => s?.key === 'financial' && s?.data?.assumptions);
    if (fin?.data?.assumptions && typeof fin.data.assumptions === 'object') {
      return fin.data.assumptions;
    }
  }
  return null;
}

function renderScenarioFinancialCells(scenario) {
  if (!scenario || typeof scenario !== 'object') {
    return '<span>—</span>';
  }
  const lcoe = formatLcoe(scenario.lcoe_bdt_per_mwh, scenario.lcoe_note);
  const npv = formatBdt(scenario.npv_bdt);
  const label = scenario.scenario_label ? `<div class="pf1-subnote">${escapeHtml(scenario.scenario_label)}</div>` : '';
  const lcoeNote = lcoe.note ? `<div class="pf1-subnote">${escapeHtml(lcoe.note)}</div>` : '';
  return `
    ${label}
    <div><strong>LCOE:</strong> <span class="mono">${escapeHtml(lcoe.text)}</span></div>
    ${lcoeNote}
    <div><strong>NPV:</strong> <span class="mono">${escapeHtml(npv)}</span></div>
    ${typeof scenario.irr === 'number' ? `<div><strong>IRR:</strong> <span class="mono">${escapeHtml(formatPercent(scenario.irr, 1))}</span></div>` : ''}
    ${typeof scenario.dscr_min === 'number'
      ? `<div><strong>DSCR, weakest year:</strong> <span class="mono">${escapeHtml(formatNumber(scenario.dscr_min, 2))}</span></div><div class="pf1-subnote">Money left for each 1 of loan payment. Banks often want 1.3 or more.</div>`
      : scenario.dscr_note ? `<div class="pf1-subnote">DSCR: ${escapeHtml(scenario.dscr_note)}</div>` : ''}
  `;
}

const pct = (v, digits = 1) => (typeof v === 'number' && Number.isFinite(v) ? `${formatNumber(v, digits)} %` : '—');

function renderClimateHtml(title, sites) {
  const rows = sites.map(({ name, climate: c }) => `
    <tr>
      <td><strong>${escapeHtml(name || 'Site')}</strong>${(c.notes || []).map((n) => `<div class="pf1-subnote">${escapeHtml(n)}</div>`).join('')}</td>
      <td>${escapeHtml({ low: 'Low', medium: 'Medium', high: 'High' }[c.level] || 'Not known')}</td>
      <td class="numeric mono">${escapeHtml(c.storms_since_1980 ?? '—')}</td>
      <td class="numeric mono">${c.chance_in_plant_life == null ? '—' : escapeHtml(formatPercent(c.chance_in_plant_life, 0))}</td>
      <td class="numeric mono">${c.depth_m == null ? '—' : `${escapeHtml(formatNumber(c.depth_m, 0))} m`}</td>
      <td class="numeric mono">${c.coast_km == null ? '—' : `${escapeHtml(formatNumber(c.coast_km, 0))} km`}</td>
    </tr>`).join('');
  return `
    <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="climate_risk">
      <div class="dashboard-panel-head"><div><h2>${title}</h2><p>${escapeHtml(sites[0].climate.method || '')}</p></div></div>
      <div class="report-table-wrap"><table class="dashboard-table">
        <thead><tr><th>Site</th><th>Storm risk</th><th class="numeric">Storms since 1980</th><th class="numeric">Chance in ${escapeHtml(sites[0].climate.plant_years ?? 20)} years</th><th class="numeric">Depth</th><th class="numeric">Coast</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
}

function renderRangeHtml(title, sites) {
  const rows = sites.map(({ name, wake: w, energy_range: e }) => `
    <tr>
      <td><strong>${escapeHtml(name || 'Site')}</strong></td>
      <td class="numeric mono">${escapeHtml(pct(w.loss_pct))}</td>
      <td class="numeric mono">${escapeHtml(formatMwh(e.physics_after_wake_mwh))}</td>
      <td class="numeric mono">${escapeHtml(formatMwh(e.p50_mwh))}</td>
      <td class="numeric mono">${escapeHtml(formatMwh(e.p75_mwh))}</td>
      <td class="numeric mono">${escapeHtml(formatMwh(e.p90_mwh))}</td>
    </tr>`).join('');
  const why = sites.map(({ name, ai_explanation: x }) => `<li><strong>${escapeHtml(name || 'Site')}:</strong> ${escapeHtml(x.text)}${x.verified ? '' : ` <span class="f5-extrap-badge">UNVERIFIED, R² ${escapeHtml(formatNumber(x.validation_r2, 2))}</span>`}</li>`).join('');
  return `
    <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="energy_range">
      <div class="dashboard-panel-head"><div><h2>${title}</h2><p>MWh a year, after the losses between turbines</p></div></div>
      <div class="report-table-wrap"><table class="dashboard-table">
        <thead><tr><th>Site</th><th class="numeric">Lost between turbines</th><th class="numeric">Physics</th><th class="numeric">AI, P50</th><th class="numeric">AI, P75</th><th class="numeric">AI, P90</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="dashboard-note">${escapeHtml(sites[0].energy_range.note || '')} ${escapeHtml(sites[0].wake.note || '')}</p>
      <h3>Why the AI changes the physics number</h3>
      <ul class="pf1-report-list">${why}</ul>
      ${sites.some((s) => !s.ai_explanation.verified) ? '<p class="dashboard-note">R² was measured on farms the AI had not seen. Below 0.85 we call the AI number unverified. Use the physics number to be careful.</p>' : ''}
    </section>`;
}

function renderProvenanceHtml(title, p) {
  const row = (k, v) => `<dt>${escapeHtml(k)}</dt><dd class="mono" style="overflow-wrap:anywhere">${escapeHtml(v ?? '—')}</dd>`;
  return `
    <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="provenance">
      <div class="dashboard-panel-head"><div><h2>${title}</h2><p>With the same data, code and inputs you get the same numbers.</p></div></div>
      <dl class="dashboard-reading">
        ${row('Made at', p.made_at)}${row('Code version', p.code_version)}
        ${row('Wind data', p.wind_years)}${row('Storm data', p.storm_years)}
        ${row('AI', p.ai_model)}${row('AI fingerprint (SHA-256)', p.ai_model_sha256)}
        ${row('Inputs fingerprint (SHA-256)', p.inputs_sha256)}
      </dl>
    </section>`;
}

function renderReportSectionHtml(section) {
  if (!section || typeof section !== 'object') return '';
  const key = String(section.key || '');
  const title = escapeHtml(section.title || key || 'Section');
  const data = section.data && typeof section.data === 'object' ? section.data : null;
  if (!data) return '';

  if (key === 'site_overview') {
    const sites = Array.isArray(data.sites) ? data.sites : [];
    if (!sites.length) return '';
    const rows = sites.map((s) => `
      <tr>
        <td><strong>${escapeHtml(s.name || 'Site')}</strong>${s.extrapolating ? ' <span class="f5-extrap-badge">EXTRAPOLATING</span>' : ''}</td>
        <td class="mono">${escapeHtml(s.turbine_class_id || '—')}</td>
        <td class="numeric mono">${s.n_turbines != null ? escapeHtml(s.n_turbines) : '—'}</td>
        <td class="numeric mono">${s.rated_power_kw != null ? escapeHtml(Math.round(s.rated_power_kw).toLocaleString('en-US')) : '—'}</td>
        <td class="numeric mono">${escapeHtml(formatNumber(s.capacity_mw, 2))}</td>
      </tr>
    `).join('');
    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="site_overview">
        <div class="dashboard-panel-head"><div><h2>${title}</h2><p>${escapeHtml(data.site_count ?? sites.length)} evaluated site(s)</p></div></div>
        <div class="report-table-wrap"><table class="dashboard-table">
          <thead><tr><th>Site</th><th>Turbine</th><th class="numeric">Count</th><th class="numeric">Rated kW</th><th class="numeric">Capacity MW</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </section>
    `;
  }

  if (key === 'wind_resource') {
    const sites = Array.isArray(data.sites) ? data.sites : [];
    if (!sites.length) return '';
    const rows = sites.map((s) => {
      const ref = s.matched_reference;
      const refText = ref ? `${ref.name || '—'} (${ref.code || '—'}, ${ref.state || '—'})` : '—';
      return `
        <tr>
          <td><strong>${escapeHtml(s.name || 'Site')}</strong></td>
          <td class="numeric mono">${escapeHtml(formatNumber(s.mean_ws_ms, 2))} m/s</td>
          <td class="numeric mono">${escapeHtml(formatNumber(s.weibull_a, 2))} / ${escapeHtml(formatNumber(s.weibull_k, 2))}</td>
          <td class="numeric mono">${s.dominant_dir_deg != null ? `${escapeHtml(Math.round(s.dominant_dir_deg))}°` : '—'}</td>
          <td class="numeric mono">${escapeHtml(formatNumber(s.air_density, 3))}</td>
          <td>${escapeHtml(refText)}</td>
        </tr>
      `;
    }).join('');
    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="wind_resource">
        <div class="dashboard-panel-head"><div><h2>${title}</h2><p>ERA5 screening wind resource &amp; matched US reference sites</p></div></div>
        <div class="report-table-wrap"><table class="dashboard-table">
          <thead><tr><th>Site</th><th class="numeric">Mean wind</th><th class="numeric">Weibull A / k</th><th class="numeric">Dir</th><th class="numeric">Air density</th><th>Matched reference</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </section>
    `;
  }

  if (key === 'climate_risk' || key === 'energy_range') {
    const needs = key === 'climate_risk' ? ['climate'] : ['wake', 'energy_range', 'ai_explanation'];
    const sites = (Array.isArray(data?.sites) ? data.sites : []).filter((s) => s && needs.every((n) => s[n] && typeof s[n] === 'object'));
    if (!sites.length) return '';
    return key === 'climate_risk' ? renderClimateHtml(title, sites) : renderRangeHtml(title, sites);
  }

  if (key === 'provenance') return data?.inputs_sha256 ? renderProvenanceHtml(title, data) : '';

  if (key === 'yield_comparison') {
    const sites = Array.isArray(data.sites) ? data.sites : [];
    const ranking = Array.isArray(data.ranking) ? data.ranking : [];
    if (!sites.length && !ranking.length) return '';

    const siteCards = sites.map((s) => {
      const phys = s.physics || {};
      const ml = s.ml || {};
      const extrap = s.extrapolating === true;
      const range = ml.range_cf || {};
      return `
        <div class="pf1-report-site-block">
          <div class="pf1-report-site-head">
            <strong>${escapeHtml(s.name || 'Site')}</strong>
            ${extrap ? '<span class="f5-extrap-badge">EXTRAPOLATING</span>' : ''}
          </div>
          <div class="f5-yield-grid">
            <article class="f5-yield-card is-physics">
              <div class="f5-yield-head"><span class="f5-yield-title">Physics screening</span><span class="f5-yield-tag">Conservative baseline</span></div>
              <div class="f5-yield-val">${escapeHtml(formatMwh(phys.aep_mwh))}<small>MWh/yr</small></div>
              <dl class="f5-yield-dl">
                <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(phys.capacity_factor, 1))}</dd></div>
              </dl>
            </article>
            <article class="f5-yield-card is-ml${extrap ? ' is-extrap' : ''}">
              <div class="f5-yield-head"><span class="f5-yield-title">AI upper-range</span>${extrap ? '<span class="f5-extrap-pill">EXTRAPOLATING</span>' : '<span class="f5-yield-tag is-ml">US wind farms</span>'}</div>
              <div class="f5-yield-val">${escapeHtml(formatMwh(ml.aep_mwh))}<small>MWh/yr</small></div>
              <dl class="f5-yield-dl">
                <div><dt>Capacity factor</dt><dd class="mono">${escapeHtml(formatPercent(ml.capacity_factor, 1))}</dd></div>
                <div><dt>Correction factor</dt><dd class="mono">${escapeHtml(formatFactor(ml.correction_factor))}</dd></div>
                <div><dt>Uncertainty band</dt><dd class="mono">${escapeHtml(formatPercent(range.low, 1))} – ${escapeHtml(formatPercent(range.high, 1))}</dd></div>
              </dl>
            </article>
          </div>
          ${ml.caveat ? `<p class="dashboard-note">${escapeHtml(ml.caveat)}</p>` : ''}
        </div>
      `;
    }).join('');

    const rankingHtml = ranking.length
      ? `<div class="report-table-wrap" style="margin-top:10px"><table class="dashboard-table">
          <thead><tr><th>Rank</th><th>Site</th><th class="numeric">Physics AEP</th><th class="numeric">Physics CF</th><th class="numeric">AI AEP</th><th class="numeric">AI CF</th><th class="numeric">Factor</th></tr></thead>
          <tbody>${ranking.map((r) => `
            <tr>
              <td class="mono">${escapeHtml(r.rank)} / ${escapeHtml(r.total)}</td>
              <td>${escapeHtml(r.name || 'Site')}${r.extrapolating ? ' <span class="f5-extrap-badge">EXTRAPOLATING</span>' : ''}</td>
              <td class="numeric mono">${escapeHtml(formatMwh(r.physics_aep_mwh))} MWh</td>
              <td class="numeric mono">${escapeHtml(formatPercent(r.physics_cf, 1))}</td>
              <td class="numeric mono">${escapeHtml(formatMwh(r.ml_aep_mwh))} MWh</td>
              <td class="numeric mono">${escapeHtml(formatPercent(r.ml_cf, 1))}</td>
              <td class="numeric mono">${escapeHtml(formatFactor(r.ml_correction_factor))}</td>
            </tr>
          `).join('')}</tbody>
        </table></div>`
      : '';

    const noteHtml = data.note ? `<p class="dashboard-note">${escapeHtml(data.note)}</p>` : '';

    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="yield_comparison">
        <div class="dashboard-panel-head"><div><h2>${title}</h2><p>Physics conservative baseline vs. AI upper-range scenario</p></div></div>
        ${siteCards}
        ${rankingHtml}
        ${noteHtml}
      </section>
    `;
  }

  if (key === 'financial') {
    const sites = Array.isArray(data.sites) ? data.sites : [];
    if (!sites.length) return '';
    const assumptionLabel = data.assumption_label || DEFAULT_ASSUMPTION_LABEL;
    const mlCaveat = data.ml_caveat || '';
    const rows = sites.map((s) => `
      <tr>
        <td>
          <strong>${escapeHtml(s.name || 'Site')}</strong>
          ${s.extrapolating ? ' <span class="f5-extrap-badge">EXTRAPOLATING</span>' : ''}
          <div class="pf1-subnote mono">${escapeHtml(formatNumber(s.capacity_mw, 2))} MW</div>
        </td>
        <td>${renderScenarioFinancialCells(s.physics)}</td>
        <td>${renderScenarioFinancialCells(s.ml)}</td>
      </tr>
    `).join('');

    const assumptions = data.assumptions && typeof data.assumptions === 'object' ? data.assumptions : null;
    const assumptionsDl = assumptions
      ? `<dl class="dashboard-reading" style="margin-top:10px">${ASSUMPTION_FIELDS.map((f) => (
          `<dt>${escapeHtml(f.label)} <span class="pf1-subnote">(${escapeHtml(f.unit)})</span></dt><dd class="mono">${escapeHtml(formatAssumptionValue(f.key, assumptions[f.key]))}</dd>`
        )).join('')}</dl>`
      : '';

    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="financial">
        <div class="dashboard-panel-head">
          <div>
            <h2>${title} (${escapeHtml(data.currency || 'BDT')})</h2>
            <p>${escapeHtml(assumptionLabel)}</p>
          </div>
          <span class="f5-extrap-badge">${escapeHtml(assumptionLabel)}</span>
        </div>
        <div class="report-table-wrap"><table class="dashboard-table">
          <thead><tr><th>Site</th><th>Physics screening (BDT)</th><th>AI upper-range (BDT)</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        ${mlCaveat ? `<div class="dashboard-source-note" style="margin-top:8px">${escapeHtml(mlCaveat)}</div>` : ''}
        ${assumptionsDl}
      </section>
    `;
  }

  if (key === 'forecast') {
    const sites = Array.isArray(data.sites) ? data.sites : [];
    if (!sites.length) return '';
    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="forecast">
        <div class="dashboard-panel-head"><div><h2>${title}</h2></div></div>
        <ul class="pf1-report-list">${sites.map((s) => `<li>${escapeHtml(typeof s === 'string' ? s : (s?.name || JSON.stringify(s)))}</li>`).join('')}</ul>
      </section>
    `;
  }

  if (key === 'data_sources') {
    const sources = Array.isArray(data.sources) ? data.sources : [];
    if (!sources.length) return '';
    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="data_sources">
        <div class="dashboard-panel-head"><div><h2>${title}</h2></div></div>
        <ul class="pf1-report-list mono">${sources.map((src) => `<li>${escapeHtml(src)}</li>`).join('')}</ul>
      </section>
    `;
  }

  if (key === 'limitations') {
    const items = Array.isArray(data.items) ? data.items : [];
    const extrapSites = Array.isArray(data.extrapolating_sites) ? data.extrapolating_sites : [];
    const failedActions = Array.isArray(data.failed_actions) ? data.failed_actions : [];
    return `
      <section class="dashboard-panel dashboard-panel-wide" data-pf1-section="limitations">
        <div class="dashboard-panel-head"><div><h2>${title}</h2></div></div>
        ${extrapSites.length ? `<div class="f5-extrap-banner"><span class="f5-extrap-badge">EXTRAPOLATING</span><span>${escapeHtml(extrapSites.join(', '))}</span></div>` : ''}
        ${items.length ? `<ul class="pf1-report-list">${items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>` : ''}
        ${failedActions.length ? `<div class="f5-warnings" style="margin-top:8px"><div class="f5-warnings-head">Partial step failures</div><ul class="f5-warnings-list">${failedActions.map((fa) => `<li><span class="mono">${escapeHtml(fa?.name || 'step')}</span>: ${escapeHtml(fa?.summary || 'failed')}</li>`).join('')}</ul></div>` : ''}
      </section>
    `;
  }

  if (key === 'disclaimer') {
    const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : DEFAULT_DISCLAIMER;
    return `
      <div class="f5-disclaimer" data-pf1-section="disclaimer" role="note">
        <div><strong>Screening</strong>${escapeHtml(text)}</div>
      </div>
    `;
  }

  return '';
}

/**
 * Pure HTML builder extending `#reportDialog` (`#dashboardView`) with the Advisor
 * narrative and structured `report.sections[]` when an advisor result exists.
 * Shows `P50`/`P75`/`P90`, `IRR` and `DSCR` only when the server sent them, and omits missing sections.
 */
export function buildAdvisorReportMarkup(result, options = {}) {
  if (!result || typeof result !== 'object') return '';

  const lang = normalizeLanguage(result.report?.language ?? result.language) || 'en';
  const isBn = lang === 'bn';
  const langLabel = isBn ? 'বাংলা (bn)' : 'English (en)';
  const siteCount = Array.isArray(result.sites) ? result.sites.length : 0;
  const answerHtml = renderAdvisorMarkdown(result.answer, options.libs);
  const sections = Array.isArray(result.report?.sections) ? result.report.sections : [];
  const sectionsHtml = sections.map(renderReportSectionHtml).filter(Boolean).join('');
  const hasDisclaimerSection = sections.some((s) => s?.key === 'disclaimer');
  const disclaimerText = result.report?.disclaimer || result.disclaimer || DEFAULT_DISCLAIMER;

  const fallbackDisclaimerHtml = hasDisclaimerSection
    ? ''
    : `<div class="f5-disclaimer" role="note"><div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div></div>`;

  return `
    <div class="pf1-report-wrapper" aria-label="AEOLUS Advisor report">
      <section class="dashboard-panel dashboard-panel-wide pf1-report-hero">
        <div class="dashboard-panel-head">
          <div>
            <h2>AEOLUS Advisor Report</h2>
            <p>${escapeHtml(siteCount)} evaluated site(s) · ${escapeHtml(langLabel)}</p>
          </div>
          <div class="f7-no-print pf1-report-actions">
            <span class="pf1-print-tip">Use <strong>Download PDF</strong> in the header for the full report</span>
            <button type="button" class="btn sm ghost" data-pf1-clear-report>Hide advisor report</button>
          </div>
        </div>
        <div class="f5-md${isBn ? ' is-bn' : ''}" lang="${lang}">${answerHtml}</div>
      </section>
      ${sectionsHtml}
      ${fallbackDisclaimerHtml}
    </div>
  `;
}

function injectPf1Styles() {
  if (document.getElementById('aeolus-pf1-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-pf1-styles';
  style.textContent = `
    .pf1-mode-bar{
      display:flex;align-items:center;gap:4px;padding:6px 12px;
      border-bottom:1px solid var(--line);background:var(--panel);flex:0 0 auto;
    }
    .pf1-mode-btn{
      flex:1;padding:5px 10px;border-radius:6px;border:1px solid var(--line2);
      background:var(--bg2);color:var(--text2);font-size:11.5px;font-weight:500;
      cursor:pointer;line-height:1.25;transition:background .14s,color .14s,border-color .14s;
    }
    .pf1-mode-btn:hover{border-color:var(--accent);color:var(--text)}
    .pf1-mode-btn.is-active{
      background:var(--accent);border-color:var(--accent);color:#04110f;font-weight:600;
    }
    [data-theme="light"] .pf1-mode-btn.is-active{color:#ffffff}

    #assistantSec.is-advisor-mode > :not(.ai-h):not(#aiModeSwitch):not(#advisorSec){
      display:none !important;
    }

    .pf1-advisor{
      flex:1 1 auto;min-height:0;overflow-y:auto;
      display:flex;flex-direction:column;gap:10px;padding:10px 12px 14px;
    }
    .pf1-advisor[hidden]{display:none}
    .pf1-card{
      border:1px solid var(--line);border-radius:8px;background:var(--bg2);
      padding:9px 10px;display:flex;flex-direction:column;gap:8px;
    }
    .pf1-head-row{
      display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
    }
    .pf1-head-row strong{font-size:12px;font-weight:600;color:var(--text)}
    .pf1-sub{font-size:10.5px;color:var(--muted)}
    .pf1-lang-seg{
      display:inline-flex;align-items:center;background:var(--panel);
      border:1px solid var(--line2);border-radius:6px;padding:2px;gap:2px;
    }
    .pf1-lang-btn{
      border:0;background:none;color:var(--text2);font-size:11px;font-weight:500;
      padding:2px 8px;border-radius:4px;cursor:pointer;line-height:1.25;
    }
    .pf1-lang-btn.on{background:var(--accent);color:#04110f;font-weight:600}
    [data-theme="light"] .pf1-lang-btn.on{color:#ffffff}

    .pf1-site-bar{
      display:flex;flex-direction:column;gap:6px;padding:7px 8px;
      border-radius:6px;border:1px solid var(--line);background:var(--panel);
    }
    .pf1-site-summary{
      display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;
      font-size:11px;color:var(--text2);
    }
    .pf1-site-pills{display:flex;flex-wrap:wrap;gap:4px}
    .pf1-site-pill{
      display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;
      border:1px solid var(--line2);background:var(--panel2);font-size:10.5px;color:var(--text);
    }
    .pf1-site-picker{
      display:flex;flex-direction:column;gap:4px;max-height:140px;overflow-y:auto;
      padding-top:6px;border-top:1px solid var(--line);
    }
    .pf1-site-opt{
      display:flex;align-items:center;justify-content:space-between;gap:8px;
      font-size:11px;color:var(--text2);padding:3px 4px;border-radius:4px;cursor:pointer;
    }
    .pf1-site-opt:hover{background:var(--panel2)}
    .pf1-site-opt label{display:flex;align-items:center;gap:6px;cursor:pointer;min-width:0;flex:1}
    .pf1-site-opt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

    .pf1-form{display:flex;flex-direction:column;gap:7px}
    .pf1-textarea{
      width:100%;min-height:66px;resize:vertical;padding:8px 9px;border-radius:6px;
      border:1px solid var(--line2);background:var(--panel);color:var(--text);
      font:inherit;font-size:12px;line-height:1.45;
    }
    .pf1-textarea:focus{outline:1px solid var(--accent);border-color:var(--accent)}
    .pf1-form-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .pf1-char-count{font-family:var(--mono);font-size:10.5px;color:var(--muted)}
    .pf1-btn-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    #rightPanel .pf1-advisor .btn.primary{
      background:var(--accent);border-color:var(--accent);color:#04110f;font-weight:600;
    }
    #rightPanel .pf1-advisor .btn.primary:hover:not(:disabled){
      background:var(--accent2);border-color:var(--accent2);color:#04110f;
    }
    [data-theme="light"] #rightPanel .pf1-advisor .btn.primary,
    [data-theme="light"] #rightPanel .pf1-advisor .btn.primary:hover:not(:disabled){
      color:#ffffff;
    }
    #rightPanel .pf1-advisor .btn:disabled{opacity:.55;cursor:not-allowed}

    .pf1-chips{display:flex;flex-wrap:wrap;gap:5px}
    .pf1-chip{
      border:1px solid var(--line2);background:var(--panel);color:var(--text2);
      border-radius:12px;padding:3px 8px;font-size:10.5px;cursor:pointer;text-align:left;
    }
    .pf1-chip:hover{border-color:var(--accent);color:var(--text)}

    .pf1-trace-list{display:flex;flex-direction:column;gap:5px}
    .pf1-trace-row{
      display:flex;flex-direction:column;gap:2px;padding:6px 8px;border-radius:6px;
      border:1px solid var(--line);background:var(--panel);font-size:11px;
    }
    .pf1-trace-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .pf1-trace-name{font-family:var(--mono);font-size:10.5px;color:var(--text);font-weight:500}
    .pf1-trace-badges{display:flex;align-items:center;gap:4px}
    .pf1-trace-kind{
      font-family:var(--mono);font-size:9.5px;padding:1px 5px;border-radius:4px;
      border:1px solid var(--line2);color:var(--muted);background:var(--panel2);
    }
    .pf1-trace-status{
      font-family:var(--mono);font-size:9.5px;font-weight:600;padding:1px 6px;
      border-radius:999px;text-transform:uppercase;letter-spacing:.03em;
    }
    .pf1-trace-status.is-completed{
      color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent);
      border:1px solid color-mix(in srgb,var(--ok) 45%,transparent);
    }
    .pf1-trace-status.is-failed{
      color:var(--danger);background:color-mix(in srgb,var(--danger) 14%,transparent);
      border:1px solid color-mix(in srgb,var(--danger) 45%,transparent);
    }
    .pf1-trace-status.is-skipped{
      color:var(--muted);background:var(--panel2);border:1px solid var(--line2);
    }
    .pf1-trace-status.is-pending{
      color:var(--accent);background:var(--accent-weak);
      border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);
    }
    .pf1-trace-sum{color:var(--text2);font-size:10.5px;line-height:1.35}

    .pf1-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    @media(max-width:420px){.pf1-grid-2{grid-template-columns:1fr}}
    .pf1-mini-card{
      border:1px solid var(--line);border-radius:7px;padding:8px 9px;
      background:var(--panel);display:flex;flex-direction:column;gap:4px;min-width:0;
    }
    .pf1-mini-card.is-physics{border-top:2px solid var(--accent)}
    .pf1-mini-card.is-ml{border-top:2px solid var(--ok)}
    .pf1-mini-card.is-ml.is-extrap{border-top-color:var(--warn)}
    .pf1-mini-title{
      display:flex;align-items:center;justify-content:space-between;gap:5px;
      font-size:11px;font-weight:600;color:var(--text);
    }
    .pf1-big-val{
      font-family:var(--mono);font-size:14px;font-weight:600;color:var(--text);
      font-variant-numeric:tabular-nums;
    }
    .pf1-dl{margin:2px 0 0;padding-top:4px;border-top:1px dashed var(--line);display:flex;flex-direction:column;gap:3px}
    .pf1-dl div{display:flex;justify-content:space-between;gap:6px;font-size:10.5px}
    .pf1-dl dt{color:var(--muted)}
    .pf1-dl dd{margin:0;color:var(--text);text-align:right;overflow-wrap:anywhere}

    .pf1-assump-label{
      display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:4px;
      border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line2));
      background:color-mix(in srgb,var(--warn) 10%,var(--panel));
      color:var(--warn);font-size:10px;font-weight:600;
    }
    .pf1-subnote{font-size:10px;color:var(--muted);line-height:1.35}
    .pf1-muted{color:var(--muted);font-size:11px}
    .pf1-details summary{
      cursor:pointer;font-size:11.5px;font-weight:600;color:var(--accent);padding:3px 0;
    }
    .pf1-assump-grid{
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:7px;
    }
    @media(max-width:420px){.pf1-assump-grid{grid-template-columns:1fr}}
    .pf1-field{display:flex;flex-direction:column;gap:2px}
    .pf1-field label{font-size:10px;color:var(--text2)}
    .pf1-field input{
      width:100%;padding:5px 7px;border-radius:5px;border:1px solid var(--line2);
      background:var(--panel);color:var(--text);font-family:var(--mono);font-size:11px;
    }
    .pf1-rank-table{width:100%;border-collapse:collapse;font-size:10.5px}
    .pf1-rank-table th,.pf1-rank-table td{
      padding:4px 5px;border-bottom:1px solid var(--line);text-align:left;
    }
    .pf1-rank-table th{color:var(--muted);font-weight:600}
    .pf1-rank-table td.num,.pf1-rank-table th.num{text-align:right}
    .pf1-sources{display:flex;flex-wrap:wrap;gap:4px}
    .pf1-source-pill{
      font-family:var(--mono);font-size:10px;padding:2px 6px;border-radius:4px;
      border:1px solid var(--line);background:var(--panel);color:var(--text2);
    }

    /* Report dialog (#dashboardView) contrast overrides matching f5-report-summary */
    .pf1-report-wrapper{
      --bg2:#0c1218;--panel:#101820;--panel2:#131d26;--line:#27333d;--line2:#34414c;
      --text:#e3eaf0;--text2:#a8b5c0;--muted:#8696a4;--accent:#51c6bb;
      --accent-weak:rgba(81,198,187,.14);--warn:#f2b350;--danger:#f06a6a;--ok:#58d38c;
      display:flex;flex-direction:column;gap:12px;margin-bottom:12px;color:var(--text);
    }
    .pf1-report-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .pf1-print-tip{font-size:11px;color:var(--text2)}
    .pf1-report-site-block{margin-bottom:10px}
    .pf1-report-site-block:last-child{margin-bottom:0}
    .pf1-report-site-head{display:flex;align-items:center;gap:8px;margin-bottom:4px;font-size:12.5px}
    .pf1-report-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:3px;font-size:11.5px;color:var(--text2)}
    .pf1-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.pf1-spin{animation:none}}
  `;
  document.head.appendChild(style);
}

function refreshIcons() {
  try {
    window.lucide?.createIcons?.({ attrs: { 'aria-hidden': 'true' } });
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
      /* ignore close errors */
    }
  }
  const menu = document.getElementById('settingsMenu');
  if (!menu) return;
  try {
    menu.showPopover?.();
  } catch {
    /* ignore popover errors */
  }
  document.getElementById('loginEmail')?.focus();
}

function decorateLinks(root) {
  if (!root) return;
  root.querySelectorAll('.f5-md a').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
}

function mountAdvisorPanel() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  const assistantSec = document.getElementById('assistantSec');
  const advisorSec = document.getElementById('advisorSec');
  const chatBtn = document.getElementById('aiModeChatBtn');
  const advisorBtn = document.getElementById('aiModeAdvisorBtn');
  const subtitleEl = document.getElementById('aiSubtitle');

  if (!assistantSec || !advisorSec || !chatBtn || !advisorBtn) return;

  injectPf1Styles();

  let mode = 'chat';
  let question = '';
  let language = 'en';
  let selectedSiteIds = [];
  let userEditedSites = false;
  let sitePickerOpen = false;
  let editAssumptionsOpen = false;
  let assumptionDraft = {};
  let assumptionNotice = '';
  let status = 'idle'; // idle | loading | ok | error
  let result = null;
  let errorInfo = null;
  let activeAbort = null;
  let requestSeq = 0;
  let cooldownUntil = 0;
  let cooldownTimer = null;

  const resolveRemoteSiteId = (site) => {
    if (!site || site.isSample) return null;
    const mapped = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(mapped)) return mapped.trim();
    return isUuid(site.id) ? site.id.trim() : null;
  };

  const getSavedSites = () => {
    const out = [];
    const seen = new Set();
    for (const s of store.sites || []) {
      const rid = resolveRemoteSiteId(s);
      if (!rid) continue;
      const key = rid.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ localId: s.id, remoteId: rid, name: s.name || 'Saved site' });
    }
    return out;
  };

  const syncSelectionFromActiveSite = () => {
    if (userEditedSites) return;
    const active = store.site();
    const rid = resolveRemoteSiteId(active);
    selectedSiteIds = rid ? [rid] : [];
  };

  const clearCooldown = () => {
    cooldownUntil = 0;
    if (cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  };

  const getCooldownRemaining = () => {
    if (!cooldownUntil) return 0;
    const secs = Math.ceil((cooldownUntil - Date.now()) / 1000);
    if (secs <= 0) {
      clearCooldown();
      return 0;
    }
    return secs;
  };

  const startCooldown = (seconds) => {
    clearCooldown();
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    cooldownUntil = Date.now() + Math.ceil(seconds) * 1000;
    cooldownTimer = setInterval(() => {
      if (getCooldownRemaining() <= 0) clearCooldown();
      if (mode === 'advisor') renderAdvisor();
    }, 1000);
  };

  const syncDraftFromResult = (res) => {
    const echoed = extractEchoedAssumptions(res);
    assumptionDraft = {};
    if (!echoed) return;
    for (const f of ASSUMPTION_FIELDS) {
      if (typeof echoed[f.key] === 'number' && Number.isFinite(echoed[f.key])) {
        assumptionDraft[f.key] = String(echoed[f.key]);
      }
    }
  };

  const setMode = (nextMode) => {
    mode = nextMode === 'advisor' ? 'advisor' : 'chat';
    const isAdv = mode === 'advisor';
    assistantSec.classList.toggle('is-advisor-mode', isAdv);
    advisorSec.hidden = !isAdv;
    chatBtn.classList.toggle('is-active', !isAdv);
    chatBtn.setAttribute('aria-selected', !isAdv ? 'true' : 'false');
    advisorBtn.classList.toggle('is-active', isAdv);
    advisorBtn.setAttribute('aria-selected', isAdv ? 'true' : 'false');
    if (subtitleEl) {
      if (isAdv) {
        subtitleEl.textContent = 'AI advisor · Technical & Financial';
      } else {
        subtitleEl.textContent = Api.signedIn ? 'Site-aware AI · Tools & Docs' : 'Site inputs, radius & sizing';
      }
    }
    if (isAdv) {
      syncSelectionFromActiveSite();
      renderAdvisor();
    }
  };

  chatBtn.addEventListener('click', () => setMode('chat'));
  advisorBtn.addEventListener('click', () => setMode('advisor'));

  async function runAdvisor(assumptionsOverride = null) {
    if (status === 'loading') return;
    if (!Api.signedIn) {
      openSignInPopover();
      return;
    }
    const waitSecs = getCooldownRemaining();
    if (waitSecs > 0) return;

    const payload = buildAdvisorPayload({
      question,
      siteIds: selectedSiteIds,
      language,
      assumptions: assumptionsOverride,
    });
    if (!payload) {
      status = 'error';
      errorInfo = {
        kind: 'validation',
        title: 'Question required',
        message: 'Enter a wind-farm question (1–1000 characters) before running the advisor.',
        requiresSignIn: false,
        canRetry: false,
      };
      renderAdvisor();
      return;
    }

    activeAbort?.abort();
    const controller = new AbortController();
    activeAbort = controller;
    const seq = ++requestSeq;
    status = 'loading';
    errorInfo = null;
    assumptionNotice = '';
    renderAdvisor();

    try {
      const data = await Api.post('/advisor', payload, {
        signal: controller.signal,
        context: 'chat',
      });
      if (seq !== requestSeq || controller.signal.aborted) return;
      result = data;
      status = 'ok';
      errorInfo = null;
      syncDraftFromResult(data);
      renderAdvisor();
      syncOpenReportDialog();
    } catch (err) {
      if (seq !== requestSeq || controller.signal.aborted || err?.name === 'AbortError') return;
      const classified = classifyAdvisorError(err);
      status = 'error';
      errorInfo = classified;
      if (classified.kind === 'rate_limit' && classified.retryAfter) {
        startCooldown(classified.retryAfter);
      }
      renderAdvisor();
    } finally {
      if (activeAbort === controller) {
        activeAbort = null;
      }
    }
  }

  function openAdvisorReportDialog() {
    if (!result) return;
    if (!store.site()) {
      const saved = getSavedSites();
      const firstEvaluated = Array.isArray(result.sites) && result.sites[0]?.site_id
        ? saved.find((s) => s.remoteId.toLowerCase() === String(result.sites[0].site_id).toLowerCase())
        : null;
      const fallback = firstEvaluated?.localId || store.sites?.[0]?.id;
      if (fallback) store.selectSite(fallback);
    }

    const dialog = document.getElementById('reportDialog');
    if (!dialog?.open) {
      document.getElementById('reportRailBtn')?.click();
    } else {
      const overviewBtn = document.querySelector('#dashboardNav [data-dashboard-view="overview"]');
      overviewBtn?.click();
      syncOpenReportDialog();
    }

    setTimeout(() => {
      document.querySelector('#dashboardContent .pf1-report-wrapper')?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  }

  function renderTraceHtml() {
    if (status === 'loading') {
      const pendingLabel = Api.isWaking
        ? 'Server is waking up (up to 2 min) — running advisor workflow…'
        : 'Running advisor workflow…';
      return `
        <section class="pf1-card" aria-label="Execution trace">
          <div class="pf1-head-row"><strong>Execution trace</strong><span class="pf1-sub">Live status</span></div>
          <div class="pf1-trace-list">
            <div class="pf1-trace-row">
              <div class="pf1-trace-top">
                <span class="pf1-trace-name">advisor.graph</span>
                <span class="pf1-trace-badges"><span class="pf1-trace-status is-pending">pending</span></span>
              </div>
              <div class="pf1-trace-sum">${escapeHtml(pendingLabel)}</div>
            </div>
          </div>
        </section>
      `;
    }

    const actions = normalizeActions(result?.actions);
    if (!actions.length) return '';

    return `
      <section class="pf1-card" aria-label="Execution trace">
        <div class="pf1-head-row"><strong>Execution trace</strong><span class="pf1-sub">${escapeHtml(actions.length)} step(s)</span></div>
        <div class="pf1-trace-list">
          ${actions.map((act) => {
            const stCls = ['completed', 'failed', 'skipped'].includes(act.status) ? `is-${act.status}` : 'is-skipped';
            return `
              <div class="pf1-trace-row">
                <div class="pf1-trace-top">
                  <span class="pf1-trace-name">${escapeHtml(act.name)}</span>
                  <span class="pf1-trace-badges">
                    <span class="pf1-trace-kind">${escapeHtml(act.kind)}</span>
                    <span class="pf1-trace-status ${stCls}">${escapeHtml(act.status)}</span>
                  </span>
                </div>
                ${act.summary ? `<div class="pf1-trace-sum">${escapeHtml(act.summary)} · <span class="mono">${escapeHtml(formatDurationMs(act.duration_ms))}</span></div>` : `<div class="pf1-trace-sum mono">${escapeHtml(formatDurationMs(act.duration_ms))}</div>`}
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderRankingHtml() {
    const ranking = Array.isArray(result?.ranking) ? result.ranking : [];
    if (!ranking.length) return '';
    const note = ranking.find((r) => typeof r?.note === 'string' && r.note.trim())?.note || '';
    const metric = ranking[0]?.sort_metric || 'physics_cf';

    return `
      <section class="pf1-card" aria-label="Site ranking">
        <div class="pf1-head-row">
          <strong>Site ranking</strong>
          <span class="pf1-sub mono">sort: ${escapeHtml(metric)}</span>
        </div>
        <table class="pf1-rank-table">
          <thead><tr><th>#</th><th>Site</th><th class="num">Physics CF</th><th class="num">AI CF</th></tr></thead>
          <tbody>
            ${ranking.map((r) => `
              <tr>
                <td class="mono">${escapeHtml(r.rank)}/${escapeHtml(r.total)}</td>
                <td>${escapeHtml(r.name || 'Site')}${r.extrapolating ? ' <span class="f5-extrap-badge">EXTRAPOLATING</span>' : ''}</td>
                <td class="num mono">${escapeHtml(formatPercent(r.physics_cf, 1))}</td>
                <td class="num mono">${escapeHtml(formatPercent(r.ml_cf, 1))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${note ? `<div class="pf1-subnote">${escapeHtml(note)}</div>` : ''}
      </section>
    `;
  }

  function renderSiteCardsHtml() {
    const sites = Array.isArray(result?.sites) ? result.sites : [];
    if (!sites.length) return '';

    return sites.map((site) => {
      const extrap = site.extrapolating === true;
      const tech = site.technical || {};
      const res = tech.resource || {};
      const phys = tech.physics || {};
      const ml = tech.ml || {};
      const range = ml.range_cf || {};
      const ref = res.matched_reference;
      const fin = site.financial;
      const physLcoe = fin ? formatLcoe(fin.physics?.lcoe_bdt_per_mwh, fin.physics?.lcoe_note) : null;
      const mlLcoe = fin ? formatLcoe(fin.ml?.lcoe_bdt_per_mwh, fin.ml?.lcoe_note) : null;

      const finHtml = fin
        ? `
          <div class="pf1-head-row" style="margin-top:4px">
            <strong>Financial (${escapeHtml(fin.currency || 'BDT')})</strong>
            <span class="pf1-assump-label">${escapeHtml(fin.assumption_label || DEFAULT_ASSUMPTION_LABEL)}</span>
          </div>
          <div class="pf1-grid-2">
            <article class="pf1-mini-card is-physics">
              <div class="pf1-mini-title"><span>Physics financial</span><span class="pf1-sub">${escapeHtml(formatNumber(fin.capacity_mw, 2))} MW</span></div>
              <dl class="pf1-dl">
                <div><dt>LCOE</dt><dd class="mono">${escapeHtml(physLcoe.text)}</dd></div>
                <div><dt>NPV</dt><dd class="mono">${escapeHtml(formatBdt(fin.physics?.npv_bdt))}</dd></div>
              </dl>
              ${physLcoe.note ? `<div class="pf1-subnote">${escapeHtml(physLcoe.note)}</div>` : ''}
            </article>
            <article class="pf1-mini-card is-ml${extrap ? ' is-extrap' : ''}">
              <div class="pf1-mini-title"><span>AI financial</span><span class="pf1-sub">Upper range</span></div>
              <dl class="pf1-dl">
                <div><dt>LCOE</dt><dd class="mono">${escapeHtml(mlLcoe.text)}</dd></div>
                <div><dt>NPV</dt><dd class="mono">${escapeHtml(formatBdt(fin.ml?.npv_bdt))}</dd></div>
              </dl>
              ${mlLcoe.note ? `<div class="pf1-subnote">${escapeHtml(mlLcoe.note)}</div>` : ''}
            </article>
          </div>
          ${fin.ml_caveat ? `<div class="pf1-subnote">${escapeHtml(fin.ml_caveat)}</div>` : ''}
        `
        : `<div class="pf1-subnote">Financial evaluation was not completed for this site.</div>`;

      return `
        <section class="pf1-card" aria-label="Results for ${escapeHtml(site.name || 'Site')}">
          <div class="pf1-head-row">
            <strong>${escapeHtml(site.name || 'Site')}</strong>
            ${extrap ? '<span class="f5-extrap-badge">EXTRAPOLATING</span>' : '<span class="pf1-sub mono">Within US wind range</span>'}
          </div>
          <div class="pf1-subnote mono">
            Mean wind ${escapeHtml(formatNumber(res.mean_ws_ms, 2))} m/s · A=${escapeHtml(formatNumber(res.weibull_a, 2))} · k=${escapeHtml(formatNumber(res.weibull_k, 2))}
            ${ref ? ` · Ref: ${escapeHtml(ref.name || '—')} (${escapeHtml(ref.state || '—')})` : ''}
          </div>
          <div class="pf1-grid-2">
            <article class="pf1-mini-card is-physics">
              <div class="pf1-mini-title"><span>Physics</span><span class="pf1-sub">${escapeHtml(phys.n_turbines ?? '—')} × ${escapeHtml(phys.turbine_class_id || '—')}</span></div>
              <div class="pf1-big-val">${escapeHtml(formatMwh(phys.aep_mwh))} <span class="pf1-sub">MWh/yr</span></div>
              <dl class="pf1-dl">
                <div><dt>CF</dt><dd class="mono">${escapeHtml(formatPercent(phys.capacity_factor, 1))}</dd></div>
              </dl>
            </article>
            <article class="pf1-mini-card is-ml${extrap ? ' is-extrap' : ''}">
              <div class="pf1-mini-title"><span>AI upper-range</span>${extrap ? '<span class="f5-extrap-pill">EXTRAP</span>' : ''}</div>
              <div class="pf1-big-val">${escapeHtml(formatMwh(ml.aep_mwh))} <span class="pf1-sub">MWh/yr</span></div>
              <dl class="pf1-dl">
                <div><dt>CF</dt><dd class="mono">${escapeHtml(formatPercent(ml.capacity_factor, 1))}</dd></div>
                <div><dt>Factor</dt><dd class="mono">${escapeHtml(formatFactor(ml.correction_factor))}</dd></div>
                <div><dt>Band</dt><dd class="mono">${escapeHtml(formatPercent(range.low, 1))}–${escapeHtml(formatPercent(range.high, 1))}</dd></div>
              </dl>
            </article>
          </div>
          ${ml.caveat ? `<div class="pf1-subnote">${escapeHtml(ml.caveat)}</div>` : ''}
          ${finHtml}
        </section>
      `;
    }).join('');
  }

  function renderAssumptionsHtml() {
    const echoed = extractEchoedAssumptions(result);
    if (!echoed) return '';
    const waitSecs = getCooldownRemaining();
    const isBusy = status === 'loading';

    return `
      <section class="pf1-card" aria-label="Financial assumptions">
        <div class="pf1-head-row">
          <strong>Financial assumptions</strong>
          <span class="pf1-assump-label">${escapeHtml(DEFAULT_ASSUMPTION_LABEL)}</span>
        </div>
        <dl class="pf1-dl">
          ${ASSUMPTION_FIELDS.map((f) => (
            `<div><dt>${escapeHtml(f.label)}</dt><dd class="mono">${escapeHtml(formatAssumptionValue(f.key, echoed[f.key]))}</dd></div>`
          )).join('')}
        </dl>
        <details class="pf1-details" id="pf1EditAssumptionsDetails" ${editAssumptionsOpen ? 'open' : ''}>
          <summary>Edit assumptions and re-run</summary>
          <form id="pf1AssumptionsForm" novalidate>
            <div class="pf1-assump-grid">
              ${ASSUMPTION_FIELDS.map((f) => {
                const val = assumptionDraft[f.key] ?? (echoed[f.key] ?? '');
                return `
                  <div class="pf1-field">
                    <label for="pf1-assump-${escapeHtml(f.key)}">${escapeHtml(f.label)} (${escapeHtml(f.unit)})</label>
                    <input id="pf1-assump-${escapeHtml(f.key)}" data-assump-key="${escapeHtml(f.key)}" type="number" step="${escapeHtml(f.step)}" min="${escapeHtml(f.min)}" max="${escapeHtml(f.max)}" value="${escapeHtml(val)}">
                  </div>
                `;
              }).join('')}
            </div>
            ${assumptionNotice ? `<div class="pf1-subnote" style="color:var(--warn);margin-top:6px">${escapeHtml(assumptionNotice)}</div>` : ''}
            <div class="pf1-btn-row" style="margin-top:8px">
              <button type="submit" class="btn sm primary" ${(isBusy || waitSecs > 0) ? 'disabled' : ''}>${waitSecs > 0 ? `Wait ${escapeHtml(waitSecs)}s` : 'Re-run with changed assumptions'}</button>
            </div>
          </form>
        </details>
      </section>
    `;
  }

  function renderResultHtml() {
    if (!result) return '';
    const lang = normalizeLanguage(result.language) || 'en';
    const isBn = lang === 'bn';
    const sources = Array.isArray(result.sources) ? result.sources : [];

    return `
      <section class="pf1-card" aria-label="Advisor answer">
        <div class="pf1-head-row">
          <strong>Advisor response</strong>
          <div class="pf1-btn-row">
            <span class="pf1-sub">${isBn ? 'বাংলা (bn)' : 'English (en)'}</span>
            <button type="button" class="btn sm primary" id="pf1DownloadReportBtn"><i data-lucide="file-down"></i><span>Download report (PDF)</span></button>
          </div>
        </div>
        <div class="f5-md${isBn ? ' is-bn' : ''}" id="pf1AnswerMd" lang="${lang}">${renderAdvisorMarkdown(result.answer)}</div>
      </section>
      ${renderTraceHtml()}
      ${renderRankingHtml()}
      ${renderSiteCardsHtml()}
      ${renderAssumptionsHtml()}
      ${sources.length ? `<section class="pf1-card" aria-label="Sources"><div class="pf1-head-row"><strong>Data &amp; model sources</strong></div><div class="pf1-sources">${sources.map((s) => `<span class="pf1-source-pill">${escapeHtml(s)}</span>`).join('')}</div></section>` : ''}
    `;
  }

  function renderErrorHtml() {
    if (status !== 'error' || !errorInfo) return '';
    const waitSecs = errorInfo.kind === 'rate_limit' ? getCooldownRemaining() : 0;
    let actionHtml = '';
    if (errorInfo.requiresSignIn) {
      actionHtml = '<button type="button" class="btn sm primary" id="pf1ErrSignIn">Sign in</button>';
    } else if (errorInfo.canRetry) {
      const label = waitSecs > 0 ? `Retry in ${waitSecs}s` : 'Retry';
      actionHtml = `<button type="button" class="btn sm" id="pf1ErrRetry" ${waitSecs > 0 ? 'disabled' : ''}><i data-lucide="refresh-cw"></i><span>${escapeHtml(label)}</span></button>`;
    }
    return `
      <section class="f5-state-box ${errorInfo.kind === 'auth' || errorInfo.kind === 'rate_limit' ? 'is-warn' : 'is-err'}" role="alert">
        <div class="f5-state-title"><i data-lucide="triangle-alert"></i><span>${escapeHtml(errorInfo.title)}</span></div>
        <div>${escapeHtml(errorInfo.message)}</div>
        ${actionHtml ? `<div class="pf1-btn-row" style="margin-top:8px">${actionHtml}</div>` : ''}
      </section>
    `;
  }

  function renderAdvisor() {
    const savedSites = getSavedSites();
    const validRemoteSet = new Set(savedSites.map((s) => s.remoteId.toLowerCase()));
    selectedSiteIds = selectedSiteIds.filter((id) => validRemoteSet.has(id.toLowerCase())).slice(0, MAX_SITE_IDS);

    const selectedSet = new Set(selectedSiteIds.map((id) => id.toLowerCase()));
    const selectedNames = savedSites
      .filter((s) => selectedSet.has(s.remoteId.toLowerCase()))
      .map((s) => s.name);

    const waitSecs = getCooldownRemaining();
    const isBusy = status === 'loading';
    const signedIn = Api.signedIn;

    const sitePillsHtml = selectedNames.length
      ? selectedNames.map((n) => `<span class="pf1-site-pill">${escapeHtml(n)}</span>`).join('')
      : '<span class="pf1-site-pill">Auto (advisor picks from question)</span>';

    const sitePickerHtml = sitePickerOpen
      ? `<div class="pf1-site-picker">
          ${savedSites.length
            ? savedSites.map((s) => {
                const checked = selectedSet.has(s.remoteId.toLowerCase());
                const disableUnchecked = !checked && selectedSiteIds.length >= MAX_SITE_IDS;
                return `
                  <div class="pf1-site-opt">
                    <label>
                      <input type="checkbox" data-pf1-site-id="${escapeHtml(s.remoteId)}" ${checked ? 'checked' : ''} ${disableUnchecked ? 'disabled' : ''}>
                      <span>${escapeHtml(s.name)}</span>
                    </label>
                  </div>
                `;
              }).join('')
            : '<div class="pf1-muted">No saved sites available yet. Sign in or add a site.</div>'}
          <div class="pf1-btn-row" style="margin-top:4px">
            <button type="button" class="btn sm ghost" id="pf1UseActiveSite">Use active site</button>
            <button type="button" class="btn sm ghost" id="pf1AutoSites">Auto (0 selected)</button>
          </div>
        </div>`
      : '';

    const activeSiteName = store.site()?.name || 'Cox\'s Bazar';
    const exampleChips = [
      { lang: 'en', text: `Compare Cox's Bazar and Teknaf and tell me which is financially better` },
      { lang: 'en', text: `Summarize technical yield and BDT LCOE/NPV for ${activeSiteName}` },
      { lang: 'bn', text: `${activeSiteName} সাইটের বায়ু সম্পদ ও আর্থিক বিশ্লেষণ সংক্ষেপে বলুন` },
    ];

    const signedOutHtml = !signedIn
      ? `<div class="f5-state-box is-warn">
          <div class="f5-state-title"><i data-lucide="lock"></i><span>Sign in required</span></div>
          <div>Sign in to run the AEOLUS AI advisor (technical yield, BDT LCOE/NPV, and PDF report).</div>
          <div class="pf1-btn-row" style="margin-top:8px"><button type="button" class="btn sm primary" id="pf1SignInBtn">Sign in</button></div>
        </div>`
      : '';

    const emptyHtml = signedIn && status === 'idle' && !result
      ? `<div class="f5-state-box">
          <div class="f5-state-title"><i data-lucide="sparkles"></i><span>AI wind advisor</span></div>
          <div>Ask about one or up to 5 Bangladesh sites to see the execution trace, physics vs. AI yield, BDT LCOE/NPV, and a printable PDF report.</div>
        </div>`
      : '';

    const disclaimerText = result?.disclaimer || DEFAULT_DISCLAIMER;

    advisorSec.innerHTML = `
      ${signedOutHtml}
      <section class="pf1-card" aria-label="Advisor query">
        <div class="pf1-head-row">
          <strong>Ask Advisor</strong>
          <div class="pf1-lang-seg" role="group" aria-label="Response language">
            <button type="button" class="pf1-lang-btn ${language === 'en' ? 'on' : ''}" data-pf1-lang="en" aria-pressed="${language === 'en'}">EN</button>
            <button type="button" class="pf1-lang-btn ${language === 'bn' ? 'on' : ''}" data-pf1-lang="bn" aria-pressed="${language === 'bn'}">বাংলা</button>
          </div>
        </div>

        <div class="pf1-site-bar">
          <div class="pf1-site-summary">
            <span>Sites (${escapeHtml(selectedSiteIds.length)}/${MAX_SITE_IDS})</span>
            <button type="button" class="btn sm ghost" id="pf1ToggleSitePicker" aria-expanded="${sitePickerOpen ? 'true' : 'false'}">${sitePickerOpen ? 'Done' : 'Choose sites'}</button>
          </div>
          <div class="pf1-site-pills">${sitePillsHtml}</div>
          ${sitePickerHtml}
        </div>

        <form class="pf1-form" id="pf1Form">
          <textarea class="pf1-textarea" id="pf1Question" maxlength="${MAX_QUESTION_CHARS}" placeholder="e.g. Compare Cox's Bazar and Teknaf on wind resource, physics vs AI yield, and LCOE/NPV…" aria-label="Advisor question" ${isBusy ? 'disabled' : ''}>${escapeHtml(question)}</textarea>
          <div class="pf1-form-foot">
            <span class="pf1-char-count" id="pf1CharCount">${escapeHtml(question.length)}/${MAX_QUESTION_CHARS}</span>
            <div class="pf1-btn-row">
              ${isBusy
                ? '<button type="button" class="btn sm danger" id="pf1CancelBtn">Cancel</button>'
                : `<button type="submit" class="btn sm primary" id="pf1SubmitBtn" ${(!signedIn || waitSecs > 0) ? 'disabled' : ''}>${waitSecs > 0 ? `Wait ${escapeHtml(waitSecs)}s` : 'Run Advisor'}</button>`}
            </div>
          </div>
        </form>

        <div class="pf1-chips">
          ${exampleChips.map((c) => `<button type="button" class="pf1-chip" data-pf1-chip-lang="${escapeHtml(c.lang)}" data-pf1-chip-text="${escapeHtml(c.text)}">${escapeHtml(c.text)}</button>`).join('')}
        </div>
      </section>

      ${renderErrorHtml()}
      ${status === 'loading' ? renderTraceHtml() : ''}
      ${result ? renderResultHtml() : emptyHtml}

      <div class="f5-disclaimer" role="note">
        <i data-lucide="info"></i>
        <div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div>
      </div>
    `;

    bindAdvisorEvents();
    decorateLinks(advisorSec);
    refreshIcons();
  }

  function bindAdvisorEvents() {
    advisorSec.querySelector('#pf1SignInBtn')?.addEventListener('click', openSignInPopover);
    advisorSec.querySelector('#pf1ErrSignIn')?.addEventListener('click', openSignInPopover);
    advisorSec.querySelector('#pf1ErrRetry')?.addEventListener('click', () => runAdvisor(null));

    advisorSec.querySelectorAll('[data-pf1-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        language = normalizeLanguage(btn.dataset.pf1Lang) || 'en';
        renderAdvisor();
      });
    });

    advisorSec.querySelector('#pf1ToggleSitePicker')?.addEventListener('click', () => {
      sitePickerOpen = !sitePickerOpen;
      renderAdvisor();
    });

    advisorSec.querySelectorAll('[data-pf1-site-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        userEditedSites = true;
        const id = cb.dataset.pf1SiteId;
        if (!id) return;
        if (cb.checked) {
          if (!selectedSiteIds.some((x) => x.toLowerCase() === id.toLowerCase()) && selectedSiteIds.length < MAX_SITE_IDS) {
            selectedSiteIds = [...selectedSiteIds, id];
          }
        } else {
          selectedSiteIds = selectedSiteIds.filter((x) => x.toLowerCase() !== id.toLowerCase());
        }
        renderAdvisor();
      });
    });

    advisorSec.querySelector('#pf1UseActiveSite')?.addEventListener('click', () => {
      userEditedSites = false;
      syncSelectionFromActiveSite();
      renderAdvisor();
    });

    advisorSec.querySelector('#pf1AutoSites')?.addEventListener('click', () => {
      userEditedSites = true;
      selectedSiteIds = [];
      renderAdvisor();
    });

    const qInput = advisorSec.querySelector('#pf1Question');
    const charCount = advisorSec.querySelector('#pf1CharCount');
    qInput?.addEventListener('input', () => {
      question = qInput.value.slice(0, MAX_QUESTION_CHARS);
      if (charCount) charCount.textContent = `${question.length}/${MAX_QUESTION_CHARS}`;
    });

    advisorSec.querySelector('#pf1Form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runAdvisor(null);
    });

    advisorSec.querySelector('#pf1CancelBtn')?.addEventListener('click', () => {
      requestSeq += 1;
      activeAbort?.abort();
      activeAbort = null;
      status = result ? 'ok' : 'idle';
      renderAdvisor();
    });

    advisorSec.querySelectorAll('[data-pf1-chip-text]').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (status === 'loading') return;
        question = chip.dataset.pf1ChipText || '';
        language = normalizeLanguage(chip.dataset.pf1ChipLang) || 'en';
        renderAdvisor();
      });
    });

    advisorSec.querySelector('#pf1DownloadReportBtn')?.addEventListener('click', openAdvisorReportDialog);

    const detailsEl = advisorSec.querySelector('#pf1EditAssumptionsDetails');
    detailsEl?.addEventListener('toggle', () => {
      editAssumptionsOpen = detailsEl.open;
    });

    advisorSec.querySelectorAll('[data-assump-key]').forEach((inp) => {
      inp.addEventListener('input', () => {
        assumptionDraft[inp.dataset.assumpKey] = inp.value;
        assumptionNotice = '';
      });
    });

    advisorSec.querySelector('#pf1AssumptionsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const echoed = extractEchoedAssumptions(result);
      const changed = diffAssumptions(echoed, assumptionDraft);
      if (!changed) {
        assumptionNotice = 'Change at least one assumption value to re-run.';
        renderAdvisor();
        return;
      }
      runAdvisor(changed);
    });
  }

  function updateReportDashboardAdvisor(site, view, container) {
    if (!container) return;
    container.querySelectorAll('.pf1-report-wrapper').forEach((n) => n.remove());
    if (!result || view !== 'overview') return;

    const markup = buildAdvisorReportMarkup(result);
    if (!markup) return;

    const tpl = document.createElement('template');
    tpl.innerHTML = markup.trim();
    const wrapper = tpl.content.firstElementChild;
    if (!wrapper) return;

    decorateLinks(wrapper);
    wrapper.querySelector('[data-pf1-clear-report]')?.addEventListener('click', () => {
      wrapper.remove();
    });

    const disclaimer = container.querySelector('.f7-report-disclaimer');
    if (disclaimer) {
      disclaimer.insertAdjacentElement('beforebegin', wrapper);
    } else {
      container.appendChild(wrapper);
    }
    refreshIcons();
  }

  function syncOpenReportDialog() {
    const dialog = document.getElementById('reportDialog');
    if (!dialog?.open) return;
    const container = document.getElementById('dashboardContent');
    const activeBtn = document.querySelector('#dashboardNav [data-dashboard-view][aria-current="page"]');
    const activeView = activeBtn?.dataset.dashboardView || 'overview';
    updateReportDashboardAdvisor(store.site(), activeView, container);
  }

  store.on('ui:dashboard', ({ site, view, el }) => {
    updateReportDashboardAdvisor(site, view, el);
  });

  store.on('site:selected', () => {
    syncSelectionFromActiveSite();
    if (mode === 'advisor') renderAdvisor();
  });

  store.on('sites', () => {
    syncSelectionFromActiveSite();
    if (mode === 'advisor') renderAdvisor();
  });

  store.on('sites:synced', () => {
    syncSelectionFromActiveSite();
    if (mode === 'advisor') renderAdvisor();
  });

  Api.onStatus(() => {
    if (mode === 'advisor' && status === 'loading') {
      renderAdvisor();
    }
  });

  Api.onChange((signedIn, expired) => {
    if (!signedIn && !expired) {
      requestSeq += 1;
      activeAbort?.abort();
      activeAbort = null;
      clearCooldown();
      result = null;
      errorInfo = null;
      status = 'idle';
      assumptionDraft = {};
      assumptionNotice = '';
      editAssumptionsOpen = false;
      syncOpenReportDialog();
    }
    if (mode === 'advisor') {
      renderAdvisor();
    }
  });

  syncSelectionFromActiveSite();
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountAdvisorPanel();
  } else {
    window.addEventListener('DOMContentLoaded', mountAdvisorPanel, { once: true });
  }
}
