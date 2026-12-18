/**
 * Wind map view: the Global Wind Atlas (GWA) mean wind speed at 100 m over the 2D map.
 * DISPLAY ONLY: nothing in AEOLUS calculates from it (yields use the reference points).
 *
 * Backend (no sign-in needed; the backend calls GWA's API once and caches the file):
 * - GET /api/v1/wind-map/gwa        -> { bounds, imageUrl, legend, attribution, note, ... }
 * - GET /api/v1/wind-map/gwa.png    -> the coloured image
 * - GET /api/v1/wind-map/gwa/point  -> { meanWsMs } under the cursor
 *
 * app.setView('wind') calls app.windMap.setVisible(true).
 */

import { Api } from '../api.js';

const SOURCE = 'gwa';
const LAYER = 'gwa-layer';
const BEFORE_LAYER = 'region-line'; // under the sites and turbines
const OPACITY = 0.8;
const HOVER_MS = 140;

const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** CSS gradient for the legend bar, from the backend's stops. */
export function legendGradient(legend) {
  if (!Array.isArray(legend) || legend.length < 2) return 'transparent';
  const lo = legend[0].wsMs, hi = legend[legend.length - 1].wsMs;
  const stops = legend.map(s => `${s.color} ${(((s.wsMs - lo) / (hi - lo)) * 100).toFixed(1)}%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

function mount() {
  const app = window.app;
  if (!app) return false;
  let meta = null;
  let loading = null;
  let visible = false;
  let hoverTimer = 0;
  let hoverSeq = 0;
  const pointCache = new Map();

  const pane = document.getElementById('mapPane');
  const box = document.createElement('div');
  box.className = 'gwa-legend';
  box.hidden = true;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Wind map legend');
  pane?.appendChild(box);

  const renderLegend = () => {
    if (!meta) return;
    const lo = meta.legend[0].wsMs, hi = meta.legend[meta.legend.length - 1].wsMs;
    box.innerHTML = `
      <div class="gwa-title">Wind map <span>mean wind speed at ${meta.heightM} m</span></div>
      <div class="gwa-bar" style="background:${legendGradient(meta.legend)}"></div>
      <div class="gwa-ticks mono"><span>≤${lo}</span><span>m/s</span><span>≥${hi}</span></div>
      <div class="gwa-hover mono" aria-live="polite">Move over the map to read the wind speed.</div>
      <div class="gwa-note">Display only: not used in any AEOLUS calculation.</div>
      <div class="gwa-attr">${esc(meta.attribution)}</div>`;
  };

  const renderError = message => {
    box.hidden = false;
    box.innerHTML = `
      <div class="gwa-title">Wind map unavailable</div>
      <div class="gwa-note">${esc(message)}</div>
      <button type="button" class="btn sm gwa-retry">Try again</button>`;
    box.querySelector('.gwa-retry').onclick = () => { if (visible) show(); };
  };

  const whenMapReady = () => new Promise(resolve => {
    const mv = app.map;
    if (mv?.ready) { resolve(mv.map); return; }
    const wait = setInterval(() => { if (app.map?.ready) { clearInterval(wait); resolve(app.map.map); } }, 100);
  });

  const ensureLayer = async () => {
    if (!meta) meta = await Api.get('/wind-map/gwa');
    const m = await whenMapReady();
    if (!m.getSource(SOURCE)) {
      const [w, s, e, n] = meta.bounds;
      m.addSource(SOURCE, { type: 'image', url: Api.baseUrl + meta.imageUrl, coordinates: [[w, n], [e, n], [e, s], [w, s]] });
      m.addLayer({
        id: LAYER, type: 'raster', source: SOURCE,
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': OPACITY, 'raster-resampling': 'linear', 'raster-fade-duration': 0 },
      }, m.getLayer(BEFORE_LAYER) ? BEFORE_LAYER : undefined);
      m.on('mousemove', onMove);
      m.on('mouseout', () => { if (visible) setHover('Move over the map to read the wind speed.'); });
    }
    return m;
  };

  const setHover = text => { const el = box.querySelector('.gwa-hover'); if (el) el.textContent = text; };

  const onMove = e => {
    if (!visible || !meta) return;
    clearTimeout(hoverTimer);
    const { lat, lng } = e.lngLat;
    const [w, s, east, n] = meta.bounds;
    if (lat < s || lat > n || lng < w || lng > east) { setHover('Outside the wind map.'); return; }
    hoverTimer = setTimeout(async () => {
      const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      const seq = ++hoverSeq;
      try {
        let value = pointCache.get(key);
        if (value === undefined) {
          const p = await Api.get(`/wind-map/gwa/point?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`);
          value = p.meanWsMs;
          if (pointCache.size > 500) pointCache.clear();
          pointCache.set(key, value);
        }
        if (seq !== hoverSeq || !visible) return;
        setHover(value == null ? `No GWA data at ${lat.toFixed(3)}°, ${lng.toFixed(3)}°` : `${value.toFixed(2)} m/s at ${lat.toFixed(3)}°, ${lng.toFixed(3)}°`);
      } catch { /* a missed hover value is harmless */ }
    }, HOVER_MS);
  };

  const show = async () => {
    box.hidden = false;
    if (!meta) box.innerHTML = '<div class="gwa-title">Loading the wind map…</div><div class="gwa-note">The first load fetches it from the Global Wind Atlas.</div>';
    try {
      loading ||= ensureLayer();
      const m = await loading;
      if (!visible) return;
      renderLegend();
      m.setLayoutProperty(LAYER, 'visibility', 'visible');
    } catch (err) {
      loading = null;
      console.error('wind map', err);
      renderError(err?.message || 'The Global Wind Atlas could not be reached.');
    }
  };

  const hide = () => {
    box.hidden = true;
    clearTimeout(hoverTimer);
    const m = app.map?.map;
    if (m?.getLayer(LAYER)) m.setLayoutProperty(LAYER, 'visibility', 'none');
  };

  app.windMap = {
    get visible() { return visible; },
    setVisible(on) {
      if (on === visible) return;
      visible = on;
      if (on) show(); else hide();
    },
  };
  if (app.view === 'wind') app.windMap.setVisible(true);
  return true;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!mount()) window.addEventListener('DOMContentLoaded', mount, { once: true });
}
