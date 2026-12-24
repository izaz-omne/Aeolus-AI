/**
 * Step F2: 10 Bangladesh Sites Selector + Wind Resource Panel.
 * Loaded after /js/app.js as a separate ES module in js/features/.
 *
 * Consumes verified backend endpoints (snake_case for F2 screening/reference):
 * - GET /api/v1/reference-sites?state=BD
 * - GET /api/v1/sites/{site_id}/resource
 * Plus camelCase warnings[] hydrated on SiteOut from GET/POST/PATCH /api/v1/sites.
 */

import { Api } from '../api.js';

const COMPASS16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';
const EARTH_RADIUS_M = 6371008.8;
const DEG = Math.PI / 180;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const dp = (lat2 - lat1) * DEG;
  const dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2
    + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

function normalizeName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Validate UUID string for backend site IDs. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/** Format distance in metres (<1000) or kilometres (>=1000). */
export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(2) : km.toFixed(1)} km`;
}

/** Convert compass degrees (0..360) to 16-point wind direction label. */
export function compassName16(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '—';
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS16[Math.round(norm / 22.5) % 16];
}

/** Format finite numeric value with fixed decimals, or em-dash fallback. */
export function formatNumber(value, decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) : '—';
}

/** Convert a 0..1 fraction into a formatted percentage string. */
export function formatPercent(fraction, decimals = 1) {
  if (typeof fraction !== 'number' || !Number.isFinite(fraction)) return '—';
  return `${(fraction * 100).toFixed(decimals)}%`;
}

/**
 * Match a reference-site row to a site in store.sites.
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
export function classifyApiError(err, fallbackMsg = 'Unable to load data right now.') {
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
      message: err?.friendlyMessage || 'Site resource data was not found for this site.',
      retryAfter,
    };
  }
  if (status === 422) {
    return {
      kind: 'validation',
      message: err?.friendlyMessage || 'Invalid request parameters for wind resource lookup.',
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

function warningShortLabel(code) {
  if (code === 'OUTSIDE_STUDY_REGION') return 'Outside region';
  return String(code || 'Warning')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function injectF2Styles() {
  if (document.getElementById('aeolus-f2-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f2-styles';
  style.textContent = `
    .f2-filter-wrap{margin-bottom:8px}
    .f2-filter-input{padding:5px 8px;font-size:12px}
    .site-list.f2-scrollable{max-height:280px;overflow-y:auto;padding-right:2px}
    .site-list.f2-scrollable::-webkit-scrollbar{width:6px}
    .site-list.f2-scrollable::-webkit-scrollbar-thumb{background:var(--line2);border-radius:6px}
    .f2-warn-pill{display:inline-flex;align-items:center;gap:3px;font-size:9.5px;line-height:1.2;padding:1px 5px;border-radius:4px;border:1px solid color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 12%,transparent);color:var(--warn);flex:none;white-space:nowrap}
    .f2-filter-empty{padding:10px 8px;font-size:11.5px;color:var(--muted);text-align:center}
    .f2-warnings-box{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line2));background:color-mix(in srgb,var(--warn) 9%,var(--panel2));margin-bottom:10px}
    .f2-warnings-box:last-child{margin-bottom:0}
    .f2-warning-row{display:flex;align-items:flex-start;gap:7px;font-size:11.5px;line-height:1.4;color:var(--text)}
    .f2-warning-row svg{color:var(--warn);margin-top:2px;flex:none}
    .f2-warning-code{font-family:var(--mono);font-size:10.5px;color:var(--warn);font-weight:500;display:block}
    .f2-ref-panel{display:flex;flex-direction:column;gap:8px}
    .f2-ref-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:6px;border:1px solid var(--line2);background:var(--panel2);color:var(--text);font-size:12px;cursor:pointer;text-align:left}
    .f2-ref-toggle:hover{border-color:var(--accent)}
    .f2-ref-toggle-left{display:flex;align-items:center;gap:6px;min-width:0;font-weight:500}
    .f2-ref-body{display:flex;flex-direction:column;gap:8px}
    .f2-ref-toolbar{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:var(--muted)}
    .f2-ref-list{display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;padding-right:2px}
    .f2-ref-list::-webkit-scrollbar{width:6px}
    .f2-ref-list::-webkit-scrollbar-thumb{background:var(--line2);border-radius:6px}
    .f2-ref-card{padding:8px 9px;border-radius:6px;border:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;gap:5px;transition:border-color .15s,background .15s}
    .f2-ref-card.is-clickable{cursor:pointer}
    .f2-ref-card.is-clickable:hover{border-color:var(--accent);background:var(--panel2)}
    .f2-ref-card.is-active{border-color:color-mix(in srgb,var(--accent) 55%,var(--line));background:var(--accent-weak)}
    .f2-ref-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
    .f2-ref-title{font-weight:500;font-size:12px;color:var(--text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .f2-ref-code{font-family:var(--mono);font-size:10px;color:var(--muted)}
    .f2-ref-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 6px;font-size:10.5px;color:var(--text2)}
    .f2-ref-grid span{display:block;font-size:9.5px;color:var(--muted)}
    .f2-ref-grid b{font-family:var(--mono);font-weight:500;color:var(--text)}
    .f2-ref-unlabelled{font-size:10.5px;color:var(--muted);padding-top:2px;border-top:1px dashed var(--line)}
    .f2-resource{border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:14px}
    .f2-res-actions{display:flex;align-items:center;gap:6px}
    .f2-ref-pill{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 8px;margin-bottom:10px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);font-size:11px;color:var(--text2)}
    .f2-ref-pill strong{color:var(--text);font-weight:500}
    .f2-ref-pill .mono{color:var(--accent);font-size:10.5px;white-space:nowrap}
    .f2-quarters{margin-top:10px;padding:9px 10px;border:1px solid var(--line);border-radius:7px;background:var(--bg2)}
    .f2-quarters-h{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:var(--muted);margin-bottom:8px}
    .f2-q-bars{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end}
    .f2-q-col{display:flex;flex-direction:column;align-items:center;gap:4px}
    .f2-q-val{font-family:var(--mono);font-size:10.5px;color:var(--text)}
    .f2-q-track{width:100%;height:54px;display:flex;align-items:end;justify-content:center;background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:3px}
    .f2-q-fill{width:100%;border-radius:2px;background:linear-gradient(180deg,var(--accent),var(--accent2));min-height:4px;transition:height .25s var(--ease)}
    .f2-q-lbl{font-size:10px;color:var(--muted);text-align:center;line-height:1.2}
    .f2-q-lbl b{display:block;color:var(--text2);font-weight:500}
    .f2-disclaimer{display:flex;align-items:flex-start;gap:7px;margin-top:10px;padding:7px 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line2));background:color-mix(in srgb,var(--warn) 8%,var(--panel2));font-size:11px;line-height:1.4;color:var(--text2)}
    .f2-disclaimer svg{color:var(--warn);flex:none;margin-top:1px}
    .f2-disclaimer strong{color:var(--warn);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.05em;margin-right:4px}
    .f2-state-box{border:1px dashed var(--line2);border-radius:7px;padding:12px 11px;font-size:12px;line-height:1.45;color:var(--text2);background:var(--bg2)}
    .f2-state-box.is-warn{border-color:color-mix(in srgb,var(--warn) 45%,var(--line2))}
    .f2-state-box.is-err{border-color:color-mix(in srgb,var(--danger) 45%,var(--line2))}
    .f2-state-title{display:flex;align-items:center;gap:6px;font-weight:500;color:var(--text);margin-bottom:4px}
    .f2-state-box.is-warn .f2-state-title svg{color:var(--warn)}
    .f2-state-box.is-err .f2-state-title svg{color:var(--danger)}
    .f2-forecast-sep{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
    .f2-forecast-sep::after{content:"";flex:1;height:1px;background:var(--line)}
    .f2-spin{animation:aeolus-spin 1.1s linear infinite}
    @media(prefers-reduced-motion:reduce){.f2-spin{animation:none}}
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

function mountF2Features() {
  const store = window.store;
  const app = window.app;
  if (!store || !app) return;

  injectF2Styles();

  let siteFilterQuery = '';
  let refPanelOpen = false;
  let refState = { status: 'idle', data: null, error: null };
  let refAbort = null;
  let refSeq = 0;

  const resourceCache = new Map();
  let resourceState = { status: 'idle', key: '', data: null, error: null };
  let resourceAbort = null;
  let resourceSeq = 0;

  function resolveRemoteSiteId(site) {
    if (!site || site.isSample) return null;
    const syncedId = app.siteSync?.getRemoteId?.(site.id);
    if (isUuid(syncedId)) return syncedId;
    if (isUuid(site.id)) return site.id;
    return null;
  }

  function resourceCacheKey(remoteId, site) {
    return `${remoteId}:${Number(site.lat).toFixed(5)},${Number(site.lon).toFixed(5)}`;
  }

  /* ------------------------------------------------------------
     1. Enhance #sitesSec (10 BD sites filter/scroll + warnings)
     ------------------------------------------------------------ */
  function applySiteFilter(el) {
    const list = el.querySelector('.site-list');
    if (!list) return;
    const needle = siteFilterQuery.trim().toLowerCase();
    let visible = 0;
    for (const item of list.querySelectorAll('.site-item')) {
      const siteId = item.dataset.site;
      const site = store.sites.find((s) => s.id === siteId);
      const haystack = `${site?.name || ''} ${(site?.warnings || []).map((w) => w.code).join(' ')}`.toLowerCase();
      const match = !needle || haystack.includes(needle);
      item.hidden = !match;
      if (match) visible += 1;
    }
    let emptyNote = list.querySelector('.f2-filter-empty');
    if (needle && visible === 0) {
      if (!emptyNote) {
        emptyNote = document.createElement('div');
        emptyNote.className = 'f2-filter-empty';
        list.appendChild(emptyNote);
      }
      emptyNote.textContent = `No sites matching “${siteFilterQuery.trim()}”`;
    } else if (emptyNote) {
      emptyNote.remove();
    }
  }

  function enhanceSiteList(el = document.getElementById('sitesSec')) {
    if (!el) return;
    const syncMode = app.siteSync?.mode;
    const list = el.querySelector('.site-list');

    if (syncMode === 'live' && store.sites.length > 0 && !el.querySelector('.site-source-note')) {
      const note = document.createElement('div');
      note.className = 'site-source-note';
      note.textContent = `Saved Bangladesh sites (${store.sites.length}) — synced with your account.`;
      const header = el.querySelector('.sec-h');
      if (header) header.insertAdjacentElement('afterend', note);
      else el.prepend(note);
    }

    if (list) {
      if (store.sites.length > 6) {
        list.classList.add('f2-scrollable');
      }

      for (const item of list.querySelectorAll('.site-item')) {
        const site = store.sites.find((s) => s.id === item.dataset.site);
        const warnings = Array.isArray(site?.warnings) ? site.warnings : [];
        if (!warnings.length) continue;
        const nameRow = item.querySelector('.site-name-row');
        if (!nameRow || nameRow.querySelector('.f2-warn-pill')) continue;
        const first = warnings[0];
        const pill = document.createElement('span');
        pill.className = 'f2-warn-pill';
        pill.title = warnings.map((w) => `${w.code}: ${w.message}`).join(' | ');
        pill.textContent = warningShortLabel(first.code);
        nameRow.appendChild(pill);
      }

      if (store.sites.length > 5 && !el.querySelector('#f2SiteFilter')) {
        const wrap = document.createElement('div');
        wrap.className = 'f2-filter-wrap';
        const input = document.createElement('input');
        input.id = 'f2SiteFilter';
        input.type = 'search';
        input.className = 'input f2-filter-input';
        input.placeholder = `Filter sites (${store.sites.length})…`;
        input.setAttribute('aria-label', 'Filter sites');
        input.value = siteFilterQuery;
        input.addEventListener('input', (e) => {
          siteFilterQuery = e.target.value;
          applySiteFilter(el);
        });
        wrap.appendChild(input);
        list.parentNode.insertBefore(wrap, list);
      }
      applySiteFilter(el);
    } else if (siteFilterQuery) {
      siteFilterQuery = '';
    }
  }

  /* ------------------------------------------------------------
     2. Active Site Warnings + BD Reference Sites Browser (#siteExtrasSec)
     ------------------------------------------------------------ */
  async function fetchReferenceSites(force = false) {
    if (!Api.signedIn) return;
    if (!force && refState.status === 'ok' && refState.data) return;

    refAbort?.abort();
    const controller = new AbortController();
    refAbort = controller;
    const seq = ++refSeq;
    refState = { status: 'loading', data: refState.data, error: null };
    renderSiteExtras();

    try {
      const data = await Api.get('/reference-sites?state=BD', { signal: controller.signal });
      if (seq !== refSeq || controller.signal.aborted) return;
      refState = { status: 'ok', data, error: null };
      renderSiteExtras();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== refSeq) return;
      refState = {
        status: 'error',
        data: null,
        error: classifyApiError(err, 'Could not load Bangladesh reference sites.'),
      };
      renderSiteExtras();
    }
  }

  function renderReferenceBody() {
    if (refState.status === 'loading') {
      const wakingText = Api.isWaking
        ? 'Server is waking up — first request can take up to 2 minutes…'
        : 'Loading 10 Bangladesh reference sites…';
      return `<div class="f2-state-box">
        <div class="f2-state-title"><i data-lucide="loader-circle" class="f2-spin"></i><span>${escapeHtml(wakingText)}</span></div>
      </div>`;
    }

    if (refState.status === 'error' && refState.error) {
      const err = refState.error;
      const boxCls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const actionBtn = err.kind === 'auth'
        ? `<button type="button" class="btn sm" id="f2RefSignIn">Sign in</button>`
        : `<button type="button" class="btn sm" id="f2RefRetry"><i data-lucide="refresh-cw"></i>Retry</button>`;
      return `<div class="f2-state-box ${boxCls}">
        <div class="f2-state-title"><i data-lucide="triangle-alert"></i><span>Reference sites unavailable</span></div>
        <div>${escapeHtml(err.message)}</div>
        <div class="rowb" style="margin-top:8px">${actionBtn}</div>
      </div>`;
    }

    const payload = refState.data;
    const rows = Array.isArray(payload?.sites) ? payload.sites : [];
    if (!rows.length) {
      return '<div class="f2-state-box">No Bangladesh reference sites returned.</div>';
    }

    const activeSite = store.site();
    const cards = rows.map((row, idx) => {
      const matched = matchReferenceToSite(row, store.sites);
      const isActive = matched && activeSite && matched.id === activeSite.id;
      const unlabelled = row.actual_cf === null || row.is_labelled === false;
      return `<div class="f2-ref-card ${matched ? 'is-clickable' : ''} ${isActive ? 'is-active' : ''}" data-ref-idx="${idx}" ${matched ? 'role="button" tabindex="0"' : ''}>
        <div class="f2-ref-head">
          <span class="f2-ref-title">${escapeHtml(row.name)}</span>
          <span class="f2-ref-code">${escapeHtml(row.code)} · ${escapeHtml(row.state)}</span>
        </div>
        <div class="f2-ref-grid">
          <div><span>Mean WS</span><b>${formatNumber(row.mean_ws_ms, 2)} m/s</b></div>
          <div><span>Weibull A/k</span><b>${formatNumber(row.weibull_a, 2)} / ${formatNumber(row.weibull_k, 2)}</b></div>
          <div><span>Physics CF</span><b>${formatPercent(row.physics_cf, 1)}</b></div>
          <div><span>Air density</span><b>${formatNumber(row.air_density, 3)} kg/m³</b></div>
          <div style="grid-column:span 2"><span>Actual CF</span><b>${unlabelled ? 'Unlabelled' : formatPercent(row.actual_cf, 1)}</b></div>
        </div>
        ${unlabelled ? '<div class="f2-ref-unlabelled">Unlabelled (no measured generation)</div>' : ''}
      </div>`;
    }).join('');

    const disclaimerText = (typeof payload?.disclaimer === 'string' && payload.disclaimer.trim())
      ? payload.disclaimer.trim()
      : DEFAULT_DISCLAIMER;
    const disclaimer = `<div class="f2-disclaimer" role="note"><i data-lucide="info"></i><div><strong>Screening</strong>${escapeHtml(disclaimerText)}</div></div>`;

    return `<div class="f2-ref-toolbar">
      <span>${rows.length} reference points (${escapeHtml(rows[0]?.state || 'BD')})</span>
      <button type="button" class="btn sm ghost" id="f2RefRefresh" title="Refresh Bangladesh reference sites"><i data-lucide="refresh-cw"></i>Refresh</button>
    </div>
    <div class="f2-ref-list">${cards}</div>
    ${disclaimer}`;
  }

  function renderSiteExtras() {
    const el = document.getElementById('siteExtrasSec');
    if (!el) return;

    const site = store.site();
    const warnings = Array.isArray(site?.warnings) ? site.warnings : [];
    const showRef = Api.signedIn;

    if (!warnings.length && !showRef) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }

    el.hidden = false;

    const warningsHtml = warnings.length
      ? `<div class="f2-warnings-box" role="status" aria-label="Site warnings">
          ${warnings.map((w) => `
            <div class="f2-warning-row">
              <i data-lucide="triangle-alert"></i>
              <div>
                <span class="f2-warning-code">${escapeHtml(w.code)}</span>
                <span>${escapeHtml(w.message)}</span>
              </div>
            </div>
          `).join('')}
        </div>`
      : '';

    const refCount = refState.data?.count ?? refState.data?.sites?.length;
    const refHtml = showRef
      ? `<div class="f2-ref-panel">
          <button type="button" class="f2-ref-toggle" id="f2RefToggle" aria-expanded="${String(refPanelOpen)}">
            <span class="f2-ref-toggle-left">
              <i data-lucide="database"></i>
              <span>BD reference sites</span>
              ${refCount != null ? `<span class="badge">${escapeHtml(refCount)}</span>` : ''}
            </span>
            <i data-lucide="${refPanelOpen ? 'chevron-up' : 'chevron-down'}"></i>
          </button>
          ${refPanelOpen ? `<div class="f2-ref-body">${renderReferenceBody()}</div>` : ''}
        </div>`
      : '';

    el.innerHTML = warningsHtml + refHtml;

    el.querySelector('#f2RefToggle')?.addEventListener('click', () => {
      refPanelOpen = !refPanelOpen;
      renderSiteExtras();
      if (refPanelOpen && refState.status === 'idle') {
        fetchReferenceSites(false);
      }
    });
    el.querySelector('#f2RefRefresh')?.addEventListener('click', () => fetchReferenceSites(true));
    el.querySelector('#f2RefRetry')?.addEventListener('click', () => fetchReferenceSites(true));
    el.querySelector('#f2RefSignIn')?.addEventListener('click', openSignInPopover);

    const rows = Array.isArray(refState.data?.sites) ? refState.data.sites : [];
    for (const card of el.querySelectorAll('.f2-ref-card.is-clickable')) {
      const selectMatched = () => {
        const idx = Number(card.dataset.refIdx);
        const matched = matchReferenceToSite(rows[idx], store.sites);
        if (!matched) return;
        store.selectSite(matched.id);
        const item = document.querySelector(`#sitesSec .site-item[data-site="${CSS.escape(matched.id)}"]`);
        item?.scrollIntoView({ block: 'nearest' });
      };
      card.addEventListener('click', selectMatched);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectMatched();
        }
      });
    }

    refreshIcons();
  }

  /* ------------------------------------------------------------
     3. Wind Resource Panel (#windResourceSec inside #windSec)
     ------------------------------------------------------------ */
  async function loadWindResource(force = false) {
    const site = store.site();
    if (!site) {
      resourceAbort?.abort();
      resourceState = { status: 'idle', key: '', data: null, error: null };
      renderWindResource();
      return;
    }

    if (!Api.signedIn || site.isSample) {
      resourceAbort?.abort();
      resourceState = { status: 'signed_out', key: '', data: null, error: null };
      renderWindResource();
      return;
    }

    const remoteId = resolveRemoteSiteId(site);
    const pendingSync = app.siteSync?.isPending?.(site.id);
    if (!remoteId || pendingSync) {
      resourceAbort?.abort();
      resourceState = { status: 'syncing', key: '', data: null, error: null };
      renderWindResource();
      return;
    }

    const key = resourceCacheKey(remoteId, site);
    if (!force && resourceCache.has(key)) {
      resourceAbort?.abort();
      resourceState = { status: 'ok', key, data: resourceCache.get(key), error: null };
      renderWindResource();
      return;
    }

    if (!force && resourceState.status === 'loading' && resourceState.key === key) {
      return;
    }

    resourceAbort?.abort();
    const controller = new AbortController();
    resourceAbort = controller;
    const seq = ++resourceSeq;
    resourceState = { status: 'loading', key, data: null, error: null };
    renderWindResource();

    try {
      const data = await Api.get(`/sites/${encodeURIComponent(remoteId)}/resource`, {
        signal: controller.signal,
      });
      if (seq !== resourceSeq || controller.signal.aborted) return;
      resourceCache.set(key, data);
      resourceState = { status: 'ok', key, data, error: null };
      renderWindResource();
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== resourceSeq) return;
      resourceState = {
        status: 'error',
        key,
        data: null,
        error: classifyApiError(err, 'Could not load wind resource parameters.'),
      };
      renderWindResource();
    }
  }

  function renderQuarterlyBars(q) {
    const entries = [
      { key: 'q1', label: 'Q1', sub: 'Jan–Mar', val: q?.q1 },
      { key: 'q2', label: 'Q2', sub: 'Apr–Jun', val: q?.q2 },
      { key: 'q3', label: 'Q3', sub: 'Jul–Sep', val: q?.q3 },
      { key: 'q4', label: 'Q4', sub: 'Oct–Dec', val: q?.q4 },
    ];
    const finiteVals = entries.map((e) => e.val).filter((v) => typeof v === 'number' && Number.isFinite(v));
    const maxVal = finiteVals.length ? Math.max(...finiteVals, 1) : 1;

    return `<div class="f2-quarters">
      <div class="f2-quarters-h">
        <span>Quarterly mean wind speed</span>
        <span class="mono">m/s</span>
      </div>
      <div class="f2-q-bars">
        ${entries.map((entry) => {
          const hasVal = typeof entry.val === 'number' && Number.isFinite(entry.val);
          const pct = hasVal ? Math.max(8, Math.round((entry.val / maxVal) * 100)) : 8;
          return `<div class="f2-q-col">
            <span class="f2-q-val">${formatNumber(entry.val, 2)}</span>
            <div class="f2-q-track"><div class="f2-q-fill" style="height:${pct}%"></div></div>
            <div class="f2-q-lbl"><b>${entry.label}</b>${entry.sub}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  function renderWindResource() {
    const el = document.getElementById('windResourceSec');
    if (!el) return;

    const site = store.site();
    const sepHtml = site ? '<div class="f2-forecast-sep">Live 48-hour forecast · Open-Meteo</div>' : '';

    if (!site) {
      el.innerHTML = `<div class="f2-resource">
        <div class="sec-h"><h3>Long-term wind resource</h3><span class="badge">ERA5 screening</span></div>
        <div class="empty">Select a site to view long-term ERA5 screening wind resource.</div>
      </div>`;
      return;
    }

    const canRefresh = Api.signedIn && !site.isSample;
    const header = `<div class="sec-h">
      <h3>Long-term wind resource</h3>
      <div class="f2-res-actions">
        <span class="badge acc"><i></i>ERA5 screening</span>
        ${canRefresh ? '<button type="button" class="btn sm ghost" id="f2ResRefresh" title="Refresh wind resource"><i data-lucide="refresh-cw"></i></button>' : ''}
      </div>
    </div>`;

    let body = '';

    if (!Api.signedIn || site.isSample) {
      body = `<div class="f2-state-box">
        <div class="f2-state-title"><i data-lucide="lock"></i><span>Sample site (signed out)</span></div>
        <div>Sign in to view long-term ERA5 wind resource parameters (Weibull A &amp; k, quarterly speeds, dominant direction, and air density) for the 10 saved Bangladesh sites.</div>
        <div class="rowb" style="margin-top:8px"><button type="button" class="btn sm" id="f2ResSignIn">Sign in</button></div>
      </div>`;
    } else if (resourceState.status === 'syncing' || resourceState.status === 'loading') {
      const msg = resourceState.status === 'syncing'
        ? 'Saving updated site coordinates before fetching ERA5 resource…'
        : Api.isWaking
          ? 'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.'
          : 'Loading long-term ERA5 wind resource…';
      body = `<div class="f2-state-box" style="margin-bottom:8px">
        <div class="f2-state-title"><i data-lucide="loader-circle" class="f2-spin"></i><span>${escapeHtml(msg)}</span></div>
      </div>
      <div class="wind-big">
        <div class="skel" style="width:62px;height:62px;border-radius:50%"></div>
        <div style="flex:1">
          <div class="skel" style="width:55%;height:20px"></div>
          <div class="skel" style="width:82%;margin-top:8px"></div>
        </div>
      </div>`;
    } else if (resourceState.status === 'error' && resourceState.error) {
      const err = resourceState.error;
      const cls = err.kind === 'auth' ? 'is-warn' : 'is-err';
      const action = err.kind === 'auth'
        ? '<button type="button" class="btn sm" id="f2ResSignIn">Sign in</button>'
        : '<button type="button" class="btn sm" id="f2ResRetry"><i data-lucide="refresh-cw"></i>Retry</button>';
      body = `<div class="f2-state-box ${cls}">
        <div class="f2-state-title"><i data-lucide="triangle-alert"></i><span>Wind resource unavailable</span></div>
        <div>${escapeHtml(err.message)}</div>
        <div class="rowb" style="margin-top:8px">${action}</div>
      </div>`;
    } else if (resourceState.status === 'ok' && resourceState.data) {
      const d = resourceState.data;
      const ref = d.matched_reference || {};
      const deg = typeof d.dominant_dir_deg === 'number' && Number.isFinite(d.dominant_dir_deg)
        ? d.dominant_dir_deg
        : null;
      const toDeg = deg === null ? 0 : (deg + 180) % 360;
      const dirLabel = deg === null ? '—' : `${Math.round(deg)}° ${compassName16(deg)}`;

      body = `
        <div class="f2-ref-pill">
          <span>${String(ref.code || '').startsWith('grid_')
    ? `ERA5 wind: <strong>${escapeHtml(ref.name)}</strong>`
    : `Nearest ERA5 ref: <strong>${escapeHtml(ref.name || '—')}</strong> (${escapeHtml(ref.code || '—')}, ${escapeHtml(ref.state || '—')})`}</span>
          <span class="mono">${escapeHtml(formatDistance(ref.distance_m))}</span>
        </div>
        <div class="wind-big">
          <svg class="wind-dial" viewBox="0 0 62 62" aria-hidden="true">
            <circle cx="31" cy="31" r="29" fill="none" stroke="var(--line2)"/>
            ${[0, 90, 180, 270].map((a) => `<line x1="31" y1="3" x2="31" y2="8" stroke="var(--muted)" transform="rotate(${a} 31 31)"/>`).join('')}
            <text x="31" y="15" text-anchor="middle" font-size="7" fill="var(--muted)" font-family="IBM Plex Sans">N</text>
            ${deg !== null ? `<g transform="rotate(${toDeg} 31 31)"><path d="M31 49 L31 15 M24 22 L31 14 L38 22" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>` : ''}
          </svg>
          <div>
            <div class="spd">${formatNumber(d.mean_ws_ms, 2)}<small>m/s mean</small></div>
            <div class="sub">Dominant from <b>${escapeHtml(dirLabel)}</b></div>
            <div class="sub">Weibull A ${formatNumber(d.weibull_a, 2)} m/s · k ${formatNumber(d.weibull_k, 2)}</div>
          </div>
        </div>
        <div class="metrics">
          <div class="metric"><div class="k">Mean wind speed</div><div class="v">${formatNumber(d.mean_ws_ms, 2)}<small>m/s</small></div><div class="s">long-term ERA5</div></div>
          <div class="metric"><div class="k">Dominant direction</div><div class="v">${deg !== null ? `${Math.round(deg)}°` : '—'}<small>${deg !== null ? compassName16(deg) : ''}</small></div><div class="s">prevailing flow from</div></div>
          <div class="metric"><div class="k">Weibull A (scale)</div><div class="v">${formatNumber(d.weibull_a, 2)}<small>m/s</small></div><div class="s">shape k = ${formatNumber(d.weibull_k, 2)}</div></div>
          <div class="metric"><div class="k">Weibull k (shape)</div><div class="v">${formatNumber(d.weibull_k, 2)}</div><div class="s">wind variability</div></div>
          <div class="metric"><div class="k">Monthly std dev</div><div class="v">${formatNumber(d.monthly_std_ms, 2)}<small>m/s</small></div><div class="s">seasonal spread</div></div>
          <div class="metric"><div class="k">Air density</div><div class="v">${formatNumber(d.air_density, 3)}<small>kg/m³</small></div><div class="s">site reference</div></div>
        </div>
        ${renderQuarterlyBars(d.quarterly_mean_ws)}
        <div class="f2-disclaimer" role="note"><i data-lucide="info"></i><div><strong>Screening</strong>${escapeHtml((typeof d.disclaimer === 'string' && d.disclaimer.trim()) ? d.disclaimer.trim() : DEFAULT_DISCLAIMER)}</div></div>
      `;
    }

    el.innerHTML = `<div class="f2-resource">${header}${body}</div>${sepHtml}`;

    el.querySelector('#f2ResRefresh')?.addEventListener('click', () => loadWindResource(true));
    el.querySelector('#f2ResRetry')?.addEventListener('click', () => loadWindResource(true));
    el.querySelector('#f2ResSignIn')?.addEventListener('click', openSignInPopover);

    refreshIcons();
  }

  /* ------------------------------------------------------------
     4. Event wiring
     ------------------------------------------------------------ */
  store.on('ui:sites', ({ el }) => enhanceSiteList(el));

  store.on('site:selected', () => {
    renderSiteExtras();
    loadWindResource(false);
  });

  store.on('sites', ({ siteId, reason }) => {
    if (reason === 'load') {
      renderSiteExtras();
      loadWindResource(false);
      return;
    }
    if (siteId === store.selSite && reason === 'location') {
      renderSiteExtras();
      loadWindResource(false);
    }
  });

  store.on('sites:synced', ({ siteId, ok }) => {
    if (siteId !== store.selSite) return;
    renderSiteExtras();
    if (ok) {
      loadWindResource(true);
    } else if (resourceState.status === 'syncing') {
      resourceState = {
        status: 'error',
        key: '',
        data: null,
        error: { kind: 'error', message: 'Site coordinates failed to save. Retry once saved.', retryAfter: null },
      };
      renderWindResource();
    }
  });

  Api.onChange((signedIn) => {
    if (!signedIn) {
      refAbort?.abort();
      refState = { status: 'idle', data: null, error: null };
      resourceAbort?.abort();
      resourceCache.clear();
      resourceState = { status: 'signed_out', key: '', data: null, error: null };
    }
    renderSiteExtras();
    loadWindResource(false);
  });

  Api.onStatus(() => {
    if (refState.status === 'loading') renderSiteExtras();
    if (resourceState.status === 'loading') renderWindResource();
  });

  enhanceSiteList();
  renderSiteExtras();
  loadWindResource(false);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF2Features();
  } else {
    window.addEventListener('DOMContentLoaded', mountF2Features, { once: true });
  }
}
