
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Api, ApiError, API_CONFIG } from '/js/api.js';

/* ============================================================
   Utilities
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const fmt = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d) : '—';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COMPASS16 = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const compassName = d => COMPASS16[Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
const fmtUTC = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
const SITE_COLORS = ['#36cfc0', '#f2b350', '#7aa2ff', '#ff7a90', '#a3e635', '#c084fc'];

function toast(msg, kind = 'info', ms = 4200, action) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  const icon = kind === 'err' ? 'circle-alert' : kind === 'warn' ? 'triangle-alert' : 'info';
  el.innerHTML = `<i data-lucide="${icon}"></i><span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = action.label;
    b.onclick = () => { action.run(); el.remove(); }; el.appendChild(b);
  }
  $('#toasts').appendChild(el);
  icons();
  setTimeout(() => el.remove(), ms);
}
function icons() { try { window.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } }); } catch (e) { /* icons are decorative */ } }

/* ============================================================
   Geodesy — all positions derive from real lat/lon
   ============================================================ */
const Geo = {
  R: 6371008.8,
  destination(lat, lon, brg, d) {
    const p1 = lat * DEG, l1 = lon * DEG, th = brg * DEG, dl = d / this.R;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(dl) + Math.cos(p1) * Math.sin(dl) * Math.cos(th));
    const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(dl) * Math.cos(p1), Math.cos(dl) - Math.sin(p1) * Math.sin(p2));
    return [((l2 / DEG + 540) % 360) - 180, p2 / DEG];
  },
  distance(lat1, lon1, lat2, lon2) {
    const dp = (lat2 - lat1) * DEG, dl = (lon2 - lon1) * DEG;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dl / 2) ** 2;
    return 2 * this.R * Math.asin(Math.sqrt(a));
  },
  circle(lat, lon, r, n = 128) {
    const c = [];
    for (let i = 0; i <= n; i++) c.push(this.destination(lat, lon, (i / n) * 360, r));
    return c;
  },
  /* Local tangent-plane frame (metres). Three.js convention: +X = east, -Z = north. */
  frame(lat0, lon0) {
    const p = lat0 * DEG;
    const mLat = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
    const mLon = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p);
    return {
      lat0, lon0, mLat, mLon,
      toLocal: (lat, lon) => ({ x: (lon - lon0) * mLon, z: -(lat - lat0) * mLat }),
      toGeo: (x, z) => ({ lat: lat0 - z / mLat, lon: lon0 + x / mLon }),
    };
  },
};
const Merc = {
  px(lon, lat, z) {
    const s = 256 * 2 ** z;
    const p = clamp(lat, -85.0511, 85.0511) * DEG;
    return [(lon + 180) / 360 * s, (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * s];
  },
  tileMeters: (lat, z) => 40075016.686 * Math.cos(lat * DEG) / 2 ** z,
};

/* ============================================================
   Wind colour scale (m/s)
   ============================================================ */
const WIND_STOPS = [[0, [44, 123, 182]], [3, [0, 166, 202]], [6, [0, 204, 188]], [9, [144, 235, 157]], [12, [255, 245, 140]], [15, [249, 208, 87]], [19, [242, 158, 46]], [25, [215, 25, 28]]];
function windRGB(v) {
  v = clamp(v, 0, 25);
  for (let i = 1; i < WIND_STOPS.length; i++) {
    const [b, cb] = WIND_STOPS[i];
    if (v <= b) { const [a, ca] = WIND_STOPS[i - 1]; const t = (v - a) / (b - a); return ca.map((c, k) => c + (cb[k] - c) * t); }
  }
  return WIND_STOPS.at(-1)[1];
}
const windCss = v => { const c = windRGB(v); return `rgb(${c.map(Math.round).join(',')})`; };
const windGradientCss = () => 'linear-gradient(90deg,' + WIND_STOPS.map(([v, c]) => `rgb(${c.join(',')}) ${(v / 25 * 100).toFixed(1)}%`).join(',') + ')';

/* ============================================================
   Data providers. None of these are assumed to be unrestricted:
   each carries its attribution and usage note, and all requests
   fail gracefully. For production, swap in keyed providers.
   ============================================================ */
const A = (href, txt) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${txt}</a>`;
const PROVIDERS = {
  satellite: {
    label: 'Satellite', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], maxzoom: 19, tileSize: 256,
    attribution: `Imagery © ${A('https://www.esri.com', 'Esri')}, Maxar, Earthstar Geographics, GIS User Community`,
    note: 'Esri World Imagery — subject to Esri terms of use; production use needs an ArcGIS account/API key.',
  },
  streets: {
    label: 'Streets', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'], maxzoom: 19, tileSize: 256,
    attribution: `Map © ${A('https://www.esri.com', 'Esri')}, HERE, Garmin, FAO, NOAA, USGS, © ${A('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} contributors`,
    note: 'Esri World Street Map — subject to Esri terms of use; production use needs an ArcGIS account/API key. (CARTO basemaps were replaced: they now return “API key required” tiles.)',
  },
  topo: {
    label: 'Topographic', tiles: ['a', 'b', 'c'].map(s => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`), maxzoom: 17, tileSize: 256,
    attribution: `Map data © ${A('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} contributors, SRTM | Style © ${A('https://opentopomap.org', 'OpenTopoMap')} (CC-BY-SA)`,
    note: 'OpenTopoMap — community service with fair-use limits; not suitable for heavy production traffic.',
  },
  dark: {
    label: 'Dark', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'], maxzoom: 16, tileSize: 256,
    attribution: `Map © ${A('https://www.esri.com', 'Esri')}, HERE, Garmin, © ${A('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} contributors`,
    note: 'Esri Dark Gray Canvas — subject to Esri terms of use; production use needs an ArcGIS account/API key.',
  },
  darkRef: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
  /* land/water mask: Esri Light Gray Canvas renders water in one flat colour (coastline + rivers) */
  mask: {
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
    isWater: (r, g, b) => Math.abs(r - 208) <= 8 && Math.abs(g - 207) <= 8 && Math.abs(b - 212) <= 8 && b >= r,
  },
  labels: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
  roads: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'],
  dem: {
    tiles: ['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'], maxzoom: 15, encoding: 'terrarium',
    attribution: `Elevation: ${A('https://registry.opendata.aws/terrain-tiles/', 'AWS Terrain Tiles')} (SRTM, GMTED2010, ETOPO1, others)`,
    url: (z, x, y) => `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${x}/${y}.png`,
  },
  imagery: { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` },
  wind: {
    name: 'Open-Meteo', home: 'https://open-meteo.com/',
    note: 'Open-Meteo forecast API (CC-BY 4.0) — free for non-commercial use; commercial use needs an API plan.',
    url: (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=wind_speed_100m,wind_direction_100m,wind_speed_10m&wind_speed_unit=ms&forecast_days=3&timezone=GMT`,
  },
};

/* Four study-region vertices from the supplied plot, in [longitude, latitude] order. */
const REGION = (() => {
  const corners = [[89, 23], [93, 23], [93, 15.5], [89, 15.5]];
  const longitudes = corners.map(([lon]) => lon), latitudes = corners.map(([, lat]) => lat);
  const west = Math.min(...longitudes), east = Math.max(...longitudes);
  const south = Math.min(...latitudes), north = Math.max(...latitudes);
  return {
    name: 'Bangladesh study region', corners, west, east, south, north,
    center: { lat: (south + north) / 2, lon: (west + east) / 2 },
  };
})();
const inRegion = (lat, lon) => lat >= REGION.south && lat <= REGION.north && lon >= REGION.west && lon <= REGION.east;

/* ============================================================
   Turbine classes (generic, not vendor-specific)
   ============================================================ */
const MODELS = {
  g36: { id: 'g36', name: '3.6 MW class', D: 120, H: 90, rated: 3600, vin: 3, vr: 11.5, vout: 25, rpmMin: 5.5, rpmMax: 14.9 },
  g45: { id: 'g45', name: '4.5 MW class', D: 145, H: 105, rated: 4500, vin: 3, vr: 11, vout: 25, rpmMin: 4.8, rpmMax: 12.3 },
  g62: { id: 'g62', name: '6.2 MW class', D: 170, H: 125, rated: 6200, vin: 3, vr: 10.5, vout: 25, rpmMin: 4.0, rpmMax: 10.6 },
};
const SHEAR = 0.143; // power-law exponent used to scale 100 m wind to hub height
function powerKW(m, v) {
  if (!(v >= m.vin) || v >= m.vout) return 0;
  if (v >= m.vr) return m.rated;
  return m.rated * (v ** 3 - m.vin ** 3) / (m.vr ** 3 - m.vin ** 3);
}
function rotorRPM(m, v) {
  if (!Number.isFinite(v) || v >= m.vout) return 0;        // parked / feathered
  if (v < m.vin) return 0.8;                               // idling
  const tsr = 8, R = m.D / 2;
  return clamp(tsr * v * 60 / (2 * Math.PI * R), m.rpmMin, m.rpmMax);
}
function turbineState(m, v) {
  if (!Number.isFinite(v)) return 'no data';
  if (v >= m.vout) return 'parked (cut-out)';
  if (v < m.vin) return 'idling (below cut-in)';
  if (v >= m.vr) return 'rated';
  return 'partial load';
}

/* ============================================================
   Store — the single source of truth for map AND 3D
   ============================================================ */
class Store {
  constructor() { this.sites = []; this.selSite = null; this.selTurbine = null; this.ls = {}; this.scene = {}; }
  on(ev, fn) { (this.ls[ev] ||= []).push(fn); }
  emit(ev, p = {}) { (this.ls[ev] || []).forEach(fn => { try { fn(p); } catch (e) { console.error(ev, e); } }); }
  site(id = this.selSite) { return this.sites.find(s => s.id === id) || null; }
  turbine(siteId = this.selSite, tid = this.selTurbine) { return this.site(siteId)?.turbines.find(t => t.id === tid) || null; }

  addSite(o) {
    const s = {
      id: uid(), name: o.name || 'New site', lat: o.lat, lon: o.lon, radius: o.radius || 1800, count: o.count || 12,
      model: o.model || 'g45', layoutDir: o.layoutDir ?? 270, layoutAligned: false, isSample: !!o.isSample,
      color: SITE_COLORS[this.sites.length % SITE_COLORS.length], turbines: [], layoutInfo: null,
      wind: { status: 'idle', hour: 0, override: null, data: null },
    };
    generateLayout(s, false);
    this.sites.push(s);
    this.emit('sites', { siteId: s.id, reason: 'add' });
    fetchWind(this, s);
    return s;
  }
  updateSite(id, patch, src) {
    const s = this.site(id); if (!s) return;
    const prev = { ...s };
    Object.assign(s, patch);
    let reason = 'meta';
    if ('lat' in patch || 'lon' in patch) {
      reason = 'location'; s.turbines = []; generateLayout(s, false);
      s.wind = { status: 'idle', hour: 0, override: s.wind.override, data: null }; fetchWind(this, s);
    } else if ('radius' in patch || 'count' in patch || 'model' in patch || 'layoutDir' in patch) {
      reason = 'radius' in patch ? 'radius' : 'count' in patch ? 'count' : 'model' in patch ? 'model' : 'layout';
      generateLayout(s, true);
    }
    if (this.selSite === id && this.selTurbine && !s.turbines.some(t => t.id === this.selTurbine)) this.selectTurbine(null);
    this.emit('sites', { siteId: id, reason, src, prev });
  }
  regenerate(id) { const s = this.site(id); s.turbines = []; generateLayout(s, false); this.selectTurbine(null); this.emit('sites', { siteId: id, reason: 'layout' }); }
  removeSite(id) {
    const i = this.sites.findIndex(s => s.id === id); if (i < 0) return;
    this.sites.splice(i, 1);
    if (this.selSite === id) { this.selSite = null; this.selTurbine = null; }
    this.emit('sites', { siteId: id, reason: 'remove' });
    this.selectSite(this.sites[Math.max(0, i - 1)]?.id ?? null);
  }
  selectSite(id) {
    if (this.selSite === id) return;
    this.selSite = id; this.selTurbine = null;
    this.emit('site:selected', { siteId: id });
  }
  selectTurbine(tid, siteId = this.selSite, src) {
    if (siteId !== this.selSite) this.selectSite(siteId);
    if (this.selTurbine === tid) return;
    this.selTurbine = tid;
    this.emit('turbine:selected', { siteId, tid, src });
  }
  moveTurbine(siteId, tid, lat, lon, final, src) {
    const s = this.site(siteId); const t = s?.turbines.find(t => t.id === tid); if (!t) return;
    t.lat = lat; t.lon = lon; t.manual = true;
    t.outside = Geo.distance(s.lat, s.lon, lat, lon) > s.radius;
    this.emit('turbine:moved', { siteId, tid, final, src });
  }
  resetTurbine(siteId, tid) {
    const s = this.site(siteId); const t = s?.turbines.find(t => t.id === tid); if (!t) return;
    t.manual = false; generateLayout(s, true); this.emit('sites', { siteId, reason: 'layout' });
  }
  setWindHour(siteId, h) { const s = this.site(siteId); if (!s) return; s.wind.hour = h; this.emit('wind', { siteId, src: 'hour' }); }
  setOverride(siteId, ov, src) { const s = this.site(siteId); if (!s) return; s.wind.override = ov; this.emit('wind', { siteId, src }); }
}

/* Effective wind for a site at the selected forecast hour */
function siteWind(s) {
  if (!s) return { available: false };
  const m = MODELS[s.model];
  let v100, dir, source, time = null;
  if (s.wind.override) { ({ speed: v100, dir } = s.wind.override); source = 'manual'; }
  else if (s.wind.status === 'ok') { const d = s.wind.data, i = clamp(s.wind.hour, 0, d.time.length - 1); v100 = d.s100[i]; dir = d.d100[i]; time = d.time[i]; source = 'open-meteo'; }
  else return { available: false, status: s.wind.status };
  if (!Number.isFinite(v100) || !Number.isFinite(dir)) return { available: false, status: 'gap' };
  const hub = v100 * Math.pow(m.H / 100, SHEAR);
  return { available: true, v100, hub, dir, source, time };
}

/* ============================================================
   Layout generator — staggered rows aligned to a wind direction,
   spacing in rotor diameters, relaxed only when necessary.
   ============================================================ */
function generateLayout(s, keepManual) {
  const m = MODELS[s.model], D = m.D, f = Geo.frame(s.lat, s.lon);
  const manual = keepManual ? s.turbines.filter(t => t.manual).slice(0, s.count) : [];
  const mLocal = manual.map(t => f.toLocal(t.lat, t.lon));
  const need = Math.max(0, s.count - manual.length);
  const Rin = Math.max(s.radius - 0.6 * D, D * 0.5);
  const d = s.layoutDir * DEG;
  const dw = { e: -Math.sin(d), n: -Math.cos(d) };   // downwind unit vector
  const cw = { e: Math.cos(d), n: -Math.sin(d) };    // crosswind unit vector
  const factors = [[4, 7], [3.5, 6], [3, 5], [2.5, 4], [2, 3], [1.6, 2.2]];
  let pts = [], used = factors[0];
  for (const [a, b] of factors) {
    const su = a * D, sv = b * D, c = [];
    const nv = Math.ceil(Rin / sv), nu = Math.ceil(Rin / su) + 1;
    for (let j = -nv; j <= nv; j++) {
      const off = (j & 1) ? su / 2 : 0;
      for (let i = -nu; i <= nu; i++) {
        const u = i * su + off, v = j * sv;
        const e = u * cw.e + v * dw.e, n = u * cw.n + v * dw.n;
        if (e * e + n * n > Rin * Rin) continue;
        if (mLocal.some(p => Math.hypot(p.x - e, -p.z - n) < a * D * 0.75)) continue;
        c.push({ e, n, u, v });
      }
    }
    pts = c; used = [a, b];
    if (c.length >= need) break;
  }
  pts.sort((p, q) => Math.hypot(p.e, p.n) - Math.hypot(q.e, q.n));
  pts = pts.slice(0, need).sort((p, q) => (p.v - q.v) || (p.u - q.u));
  const gen = pts.map(p => { const g = f.toGeo(p.e, -p.n); return { lat: g.lat, lon: g.lon, manual: false, outside: false }; });
  // repositioned turbines keep their IDs; generated ones fill the free numbers in row order
  const usedIds = new Set(manual.map(t => t.id));
  let k = 1;
  for (const t of gen) { while (usedIds.has('T' + String(k).padStart(2, '0'))) k++; t.id = 'T' + String(k++).padStart(2, '0'); }
  const all = [...manual, ...gen].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  all.forEach(t => { t.outside = Geo.distance(s.lat, s.lon, t.lat, t.lon) > s.radius; });
  s.turbines = all;
  s.layoutInfo = { spacing: used, placed: all.length, requested: s.count, relaxed: used !== factors[0] };
}

function layoutStats(s) {
  const m = MODELS[s.model]; let minNN = Infinity, sumNN = 0;
  const T = s.turbines;
  for (const a of T) {
    let nn = Infinity;
    for (const b of T) if (a !== b) nn = Math.min(nn, Geo.distance(a.lat, a.lon, b.lat, b.lon));
    if (Number.isFinite(nn)) { minNN = Math.min(minNN, nn); sumNN += nn; }
  }
  return { minNN_D: T.length > 1 ? minNN / m.D : NaN, meanNN_D: T.length > 1 ? sumNN / T.length / m.D : NaN };
}
function nearestNeighbour(s, t) {
  let nn = Infinity, id = null;
  for (const b of s.turbines) if (b !== t) { const d = Geo.distance(t.lat, t.lon, b.lat, b.lon); if (d < nn) { nn = d; id = b.id; } }
  return { dist: nn, id };
}

/* Land / coastal / offshore classification from the loaded land-water lookup.
   This describes the surface only — it is NOT a feasibility assessment. */
function classifySite(s, waterAt) {
  if (!s || !waterAt) return null;
  const tw = s.turbines.map(t => waterAt(t.lat, t.lon));
  const nWater = tw.filter(x => x === true).length;
  let n = 0, w = 0;
  for (let i = 0; i < 24; i++) for (let j = 1; j <= 8; j++) {
    const [lon, lat] = Geo.destination(s.lat, s.lon, i * 15 + j * 7, s.radius * Math.sqrt(j / 8));
    const v = waterAt(lat, lon); if (v === null) continue; n++; if (v) w++;
  }
  const frac = n ? w / n : NaN;
  let type;
  if (s.turbines.length && nWater === s.turbines.length) type = 'Offshore';
  else if (nWater > 0 || frac > 0.04) type = 'Coastal / near water';
  else type = 'Onshore';
  return { type, nWater, nLand: tw.filter(x => x === false).length, waterFrac: frac, perTurbine: tw };
}

/* ============================================================
   Wind service (Open-Meteo hourly 100 m wind, next 48 h)
   ============================================================ */
async function fetchWithTimeout(url, ms, signal) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  const onAbort = () => ctl.abort(); signal?.addEventListener('abort', onAbort);
  try { return await fetch(url, { signal: ctl.signal, mode: 'cors' }); }
  finally { clearTimeout(t); signal?.removeEventListener('abort', onAbort); }
}
async function fetchWind(store, s) {
  s.wind.status = 'loading'; store.emit('wind', { siteId: s.id, src: 'fetch' });
  const lat = s.lat, lon = s.lon;
  try {
    const r = await fetchWithTimeout(PROVIDERS.wind.url(lat, lon), 12000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (s.lat !== lat || s.lon !== lon) return; // site moved meanwhile
    const T = j.hourly.time.map(x => Date.parse(x + 'Z'));
    const now = Date.now();
    let i0 = T.findIndex(t => t > now) - 1; if (i0 < 0) i0 = 0;
    const sl = a => a.slice(i0, i0 + 48);
    s.wind.data = { time: sl(T), s100: sl(j.hourly.wind_speed_100m), d100: sl(j.hourly.wind_direction_100m), s10: sl(j.hourly.wind_speed_10m), fetched: now, elevation: j.elevation };
    s.wind.hour = 0; s.wind.status = 'ok'; s.wind.error = null;
  } catch (e) {
    s.wind.status = 'error'; s.wind.error = e.name === 'AbortError' ? 'timed out' : e.message;
  }
  store.emit('wind', { siteId: s.id, src: 'fetch' });
}
function prevailingDir(s) {
  const d = s.wind.data; if (!d) return null;
  let x = 0, y = 0;
  d.d100.forEach((a, i) => { const w = d.s100[i] ** 3; x += Math.sin(a * DEG) * w; y += Math.cos(a * DEG) * w; }); // energy-weighted
  return ((Math.atan2(x, y) / DEG) + 360) % 360;
}

/* ============================================================
   Terrain service — real DEM (Terrarium) + real imagery mosaic
   ============================================================ */
async function fetchBitmap(url, signal, ms = 12000) {
  const r = await fetchWithTimeout(url, ms, signal);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return createImageBitmap(await r.blob());
}
async function mosaic(urlFn, z, x0, x1, y0, y1, signal, onTile) {
  const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const jobs = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
  let failed = 0, done = 0, k = 0;
  const n = 2 ** z;
  const worker = async () => {
    while (k < jobs.length) {
      const [x, y] = jobs[k++];
      if (signal.aborted) return;
      try {
        const bm = await fetchBitmap(urlFn(z, ((x % n) + n) % n, y), signal);
        ctx.drawImage(bm, (x - x0) * 256, (y - y0) * 256, 256, 256); bm.close?.();
      } catch (e) { if (signal.aborted) return; failed++; }
      onTile?.(++done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (signal.aborted) throw new DOMException('aborted', 'AbortError');
  return { canvas: cv, ctx, W, H, ox: x0 * 256, oy: y0 * 256, failed, total: jobs.length, z };
}
const terrainCache = new Map();
async function loadTerrainData(site, E, quality, signal, progress) {
  const key = `${site.lat.toFixed(5)},${site.lon.toFixed(5)},${Math.round(E)},${quality.imgTiles}`;
  if (terrainCache.has(key)) { const v = terrainCache.get(key); terrainCache.delete(key); terrainCache.set(key, v); return v; }
  const f = Geo.frame(site.lat, site.lon);
  const dLat = E / f.mLat, dLon = E / f.mLon;
  const bb = { s: site.lat - dLat, n: site.lat + dLat, w: site.lon - dLon, e: site.lon + dLon };
  const tileRange = z => {
    const [x0, y0] = Merc.px(bb.w, bb.n, z), [x1, y1] = Merc.px(bb.e, bb.s, z);
    return [Math.floor(x0 / 256), Math.floor(x1 / 256), Math.floor(y0 / 256), Math.floor(y1 / 256)];
  };
  // DEM zoom: aim for ~2–4 tiles across the extent
  let zD = clamp(Math.round(Math.log2(2.6 * Merc.tileMeters(site.lat, 0) / (2 * E))), 8, 14);
  const out = { key, bb, dem: { ok: false }, img: { ok: false }, mask: { ok: false } };

  let progressHook = () => {};
  const loadDem = async () => { try {
    const [x0, x1, y0, y1] = tileRange(zD);
    const M = await mosaic(PROVIDERS.dem.url, zD, x0, x1, y0, y1, signal, (d, t) => progressHook('dem', d, t));
    if (M.failed / M.total > 0.35) throw new Error(`${M.failed}/${M.total} elevation tiles failed`);
    const px = M.ctx.getImageData(0, 0, M.W, M.H).data;
    const elev = new Float32Array(M.W * M.H);
    const valid = [];
    let sea = false;
    for (let i = 0, j = 0; i < elev.length; i++, j += 4) {
      if (px[j + 3] === 0) { elev[i] = NaN; continue; }
      let e = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
      if (e < 0) { sea = true; e = 0; } // Terrarium includes bathymetry; clamp water to sea level
      elev[i] = e; if ((i & 63) === 0) valid.push(e);
    }
    if (M.failed) { valid.sort((a, b) => a - b); const med = valid[valid.length >> 1] ?? 0; for (let i = 0; i < elev.length; i++) if (Number.isNaN(elev[i])) elev[i] = med; }
    M.canvas.width = 1; // release mosaic canvas memory
    const sample = (lat, lon) => {
      const [X, Y] = Merc.px(lon, lat, zD); const fx = clamp(X - M.ox, 0, M.W - 1.001), fy = clamp(Y - M.oy, 0, M.H - 1.001);
      const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * M.W + ix;
      return lerp(lerp(elev[i], elev[i + 1], tx), lerp(elev[i + M.W], elev[i + M.W + 1], tx), ty);
    };
    out.dem = { ok: true, z: zD, tiles: M.total, failed: M.failed, sea, sample, res: Merc.tileMeters(site.lat, zD) / 256 };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    out.dem = { ok: false, error: e.message };
  } };

  const loadImg = async () => { try {
    let zI = Math.min(zD + 3, 17), r;
    for (; zI > zD; zI--) { r = tileRange(zI); if ((r[1] - r[0] + 1) * (r[3] - r[2] + 1) <= quality.imgTiles) break; }
    r = tileRange(zI);
    const M = await mosaic(PROVIDERS.imagery.url, zI, r[0], r[1], r[2], r[3], signal, (d, t) => progressHook('img', d, t));
    if (M.failed / M.total > 0.35) throw new Error(`${M.failed}/${M.total} imagery tiles failed`);
    // average colour for the surrounding ground plane
    const s = document.createElement('canvas'); s.width = s.height = 1; const sc = s.getContext('2d');
    sc.drawImage(M.canvas, 0, 0, 1, 1); const a = sc.getImageData(0, 0, 1, 1).data;
    out.img = { ok: true, z: zI, tiles: M.total, failed: M.failed, canvas: M.canvas, ox: M.ox, oy: M.oy, W: M.W, H: M.H, avg: [a[0], a[1], a[2]], res: Merc.tileMeters(site.lat, zI) / 256 };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    out.img = { ok: false, error: e.message };
  } };
  const loadMask = async () => { try {
    const zM = Math.min(zD + 1, 16), r = tileRange(zM);
    const M = await mosaic(PROVIDERS.mask.url, zM, r[0], r[1], r[2], r[3], signal, (d, t) => progressHook('mask', d, t));
    if (M.failed / M.total > 0.35) throw new Error(`${M.failed}/${M.total} land/water tiles failed`);
    const px = M.ctx.getImageData(0, 0, M.W, M.H), d = px.data, water = new Uint8Array(M.W * M.H);
    let nw = 0;
    for (let i = 0, j = 0; i < water.length; i++, j += 4) {
      const w = d[j + 3] > 0 && PROVIDERS.mask.isWater(d[j], d[j + 1], d[j + 2]);
      water[i] = w ? 1 : 0; nw += water[i]; d[j] = d[j + 1] = d[j + 2] = w ? 255 : 0; d[j + 3] = 255;
    }
    M.ctx.putImageData(px, 0, 0); // canvas now holds a white-water / black-land alpha mask
    const isWater = (lat, lon) => {
      const [X, Y] = Merc.px(lon, lat, zM), ix = Math.floor(X - M.ox), iy = Math.floor(Y - M.oy);
      if (ix < 0 || iy < 0 || ix >= M.W || iy >= M.H) return null;
      return water[iy * M.W + ix] === 1;
    };
    out.mask = { ok: true, z: zM, tiles: M.total, failed: M.failed, isWater, canvas: M.canvas, ox: M.ox, oy: M.oy, W: M.W, H: M.H, waterFrac: nw / water.length, res: Merc.tileMeters(site.lat, zM) / 256 };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    out.mask = { ok: false, error: e.message };
  } };
  const prog = { dem: [0, 1], img: [0, 1], mask: [0, 1] };
  const report = () => { const d = prog.dem[0] + prog.img[0] + prog.mask[0], t = prog.dem[1] + prog.img[1] + prog.mask[1]; progress('Fetching elevation, imagery + land/water tiles', d, t, 0, 0.92); };
  progressHook = (k, d, t) => { prog[k] = [d, t]; report(); };
  await Promise.all([loadDem(), loadImg(), loadMask()]);
  /* land/water lookup: mask first, DEM ≤ 0 m as an approximate fallback (Terrain Tiles hold no Bay of Bengal bathymetry) */
  out.waterAt = (lat, lon) => {
    if (out.mask.ok) { const w = out.mask.isWater(lat, lon); if (w !== null) return w; }
    if (out.dem.ok) return out.dem.sample(lat, lon) <= 0.05;
    return null;
  };
  out.waterSource = out.mask.ok ? 'mask' : out.dem.ok ? 'dem' : null;
  terrainCache.set(key, out);
  while (terrainCache.size > 4) terrainCache.delete(terrainCache.keys().next().value);
  return out;
}

/* ============================================================
   Quality profiles
   ============================================================ */
const QUALITY = {
  high: { name: 'high', pixelRatio: 2, shadows: true, shadowSize: 4096, segs: 256, particles: 2600, imgTiles: 64, antialias: true },
  medium: { name: 'medium', pixelRatio: 1.5, shadows: true, shadowSize: 2048, segs: 176, particles: 1600, imgTiles: 36, antialias: true },
  low: { name: 'low', pixelRatio: 1, shadows: false, shadowSize: 1024, segs: 96, particles: 700, imgTiles: 16, antialias: false },
};
function autoQuality() {
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile || mem <= 2 || cores <= 2) return 'low';
  if (mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}
function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

/* Solar position (NOAA simplified) — elevation & azimuth in degrees */
function solarPosition(lat, lon, date = new Date()) {
  const d = (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const g = 2 * Math.PI / 365 * (d - 1 + (date.getUTCHours() - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = date.getUTCHours() * 60 + date.getUTCMinutes() + eqt + 4 * lon;
  const ha = (tst / 4 - 180) * DEG, phi = lat * DEG;
  const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(clamp(cosZ, -1, 1));
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / DEG + 180;
  return { elevation: 90 - zen / DEG, azimuth: (az + 360) % 360 };
}

/* ============================================================
   MapView — real geographic map (MapLibre GL)
   ============================================================ */
/* Sandboxed hosts (opaque-origin iframes) give blob workers the origin "null", and MapLibre
   silently drops worker messages whose origin differs from the page's — GeoJSON layers then never
   load. This worker bootstrap reports the page origin, then loads MapLibre's CSP worker build. */
(function patchMapLibreWorker() {
  try {
    const o = JSON.stringify(location.origin);
    const src = `try{var __o=${o};var __L=self.location;Object.defineProperty(self,'location',{configurable:true,get:function(){return new Proxy(__L,{get:function(t,k){if(k==='origin')return __o;var v=t[k];return typeof v==='function'?v.bind(t):v;}});}});}catch(e){}
importScripts('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl-csp-worker.js');`;
    maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch (e) { console.warn('MapLibre worker patch skipped', e); }
})();
class MapView {
  constructor(el, store) {
    this.el = el; this.store = store; this.base = 'satellite'; this.ready = false;
    this.tileErrors = {}; this.warned = {}; this.drag = null; this.pick = null;
    this.map = new maplibregl.Map({
      container: el, style: this.buildStyle(), center: [REGION.center.lon, REGION.center.lat], zoom: 4.8, // no maxBounds: the region is a starting view, not a lock
      attributionControl: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 150,
      cooperativeGestures: false, renderWorldCopies: true,
    });
    const m = this.map;
    // The 2D map stays flat and north-up: mouse, touch and keys only move and zoom it.
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation();
    m.getCanvas().addEventListener('contextmenu', e => e.preventDefault());
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new RegionControl(this), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-right');
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    new ResizeObserver(() => m.resize()).observe(el);
    this.popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'tip', offset: 12 });
    this.labels = new Map();
    this.camMarkerEl = document.createElement('div');
    this.camMarkerEl.className = 'cam-marker';
    this.camMarkerEl.innerHTML = `<svg viewBox="0 0 26 26"><path d="M13 2 L20 20 L13 16 L6 20 Z" fill="#fff" stroke="#0b1117" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    this.camMarker = new maplibregl.Marker({ element: this.camMarkerEl, rotationAlignment: 'map', pitchAlignment: 'map' });
    this.windEl = document.createElement('div'); this.windEl.className = 'wind-marker';
    this.windMarker = new maplibregl.Marker({ element: this.windEl, rotationAlignment: 'map' });

    m.on('load', () => {
      this.ready = true;
      for (const step of [() => this.addOverlays(), () => this.bind(), () => this.refresh(), () => this.setBase(this.base)]) { try { step(); } catch (e) { console.error('map init', e); } }
      m.resize(); this.fitRegion(false); // open on the study area; selecting a site flies to it
    });
    m.on('error', ev => this.onError(ev));
    m.on('zoom', () => this.declutter());
    m.on('moveend', () => { $('#mapReadout').textContent = `z${m.getZoom().toFixed(1)} · ${PROVIDERS[this.base].label}`; });
    m.on('mousemove', e => {
      const { lat, lng } = e.lngLat;
      $('#mapReadout').textContent = `${lat.toFixed(6)}°, ${lng.toFixed(6)}°  ·  z${m.getZoom().toFixed(1)}`;
    });
    m.on('mouseout', () => { $('#mapReadout').textContent = `z${m.getZoom().toFixed(1)} · ${PROVIDERS[this.base].label}`; });
  }

  buildStyle() {
    const src = {}, layers = [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1016' } }];
    for (const k of ['satellite', 'streets', 'topo', 'dark']) {
      const p = PROVIDERS[k];
      src['base-' + k] = { type: 'raster', tiles: p.tiles, tileSize: p.tileSize, maxzoom: p.maxzoom, attribution: p.attribution };
      layers.push({ id: 'base-' + k, type: 'raster', source: 'base-' + k, layout: { visibility: k === 'satellite' ? 'visible' : 'none' }, paint: { 'raster-fade-duration': 200 } });
    }
    src.roads = { type: 'raster', tiles: PROVIDERS.roads, tileSize: 256, maxzoom: 19 };
    src.labels = { type: 'raster', tiles: PROVIDERS.labels, tileSize: 256, maxzoom: 19 };
    src.darkref = { type: 'raster', tiles: PROVIDERS.darkRef, tileSize: 256, maxzoom: 16 };
    layers.push({ id: 'ref-roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.65 } });
    layers.push({ id: 'ref-labels', type: 'raster', source: 'labels' });
    layers.push({ id: 'ref-dark', type: 'raster', source: 'darkref', layout: { visibility: 'none' } });
    const dem = { type: 'raster-dem', tiles: PROVIDERS.dem.tiles, encoding: 'terrarium', tileSize: 256, maxzoom: 15, attribution: PROVIDERS.dem.attribution };
    src.dem = { ...dem }; src.demhs = { ...dem };
    layers.push({ id: 'hillshade', type: 'hillshade', source: 'demhs', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#ffffff' } });
    return { version: 8, sources: src, layers };
  }

  onError(ev) {
    const id = ev.sourceId || ev.source?.id || '';
    if (!id) { console.warn('map error', ev.error?.message); return; }
    const now = Date.now();
    const rec = this.tileErrors[id] ||= [];
    rec.push(now); while (rec.length && now - rec[0] > 15000) rec.shift();
    const isActiveBase = id === 'base-' + this.base;
    if (rec.length >= 6 && !this.warned[id]) {
      this.warned[id] = true; setTimeout(() => (this.warned[id] = false), 30000);
      if (isActiveBase) {
        const alt = this.base === 'streets' ? 'satellite' : 'streets';
        toast(`${PROVIDERS[this.base].label} tiles are failing to load (network or provider limit).`, 'warn', 9000, { label: `Switch to ${PROVIDERS[alt].label}`, run: () => app.setBase(alt) });
      } else if (id === 'dem' || id === 'demhs') {
        toast('Elevation tiles are unavailable — map terrain and hillshade disabled.', 'warn', 7000);
        if (this.map.getTerrain()) this.toggleTerrain(false);
      }
      this.store.emit('map:tiles', { id, failing: true });
    }
  }

  setBase(k) {
    this.base = k; if (!this.ready) return;
    const m = this.map;
    for (const b of ['satellite', 'streets', 'topo', 'dark']) m.setLayoutProperty('base-' + b, 'visibility', b === k ? 'visible' : 'none');
    const sat = k === 'satellite';
    m.setLayoutProperty('ref-roads', 'visibility', sat ? 'visible' : 'none');
    m.setLayoutProperty('ref-labels', 'visibility', sat ? 'visible' : 'none');
    m.setLayoutProperty('ref-dark', 'visibility', k === 'dark' ? 'visible' : 'none');
    m.setLayoutProperty('hillshade', 'visibility', (k === 'dark' || k === 'streets') ? 'visible' : 'none');
    m.setPaintProperty('hillshade', 'hillshade-exaggeration', k === 'dark' ? 0.45 : 0.25);
    m.setPaintProperty('hillshade', 'hillshade-highlight-color', k === 'dark' ? '#3a4a5a' : '#ffffff');
    const light = k === 'streets' || k === 'topo';
    m.setPaintProperty('turbines', 'circle-stroke-color', light ? '#0d1b26' : '#0b1117');
    m.setPaintProperty('rotors-line', 'line-color', light ? '#173040' : '#ffffff');
    $('#mapReadout').textContent = `z${m.getZoom().toFixed(1)} · ${PROVIDERS[k].label}`;
  }

  toggleTerrain(on) {
    const m = this.map;
    if (on) { m.setTerrain({ source: 'dem', exaggeration: 1 }); m.easeTo({ pitch: 58, duration: 900 }); }
    else { m.setTerrain(null); m.easeTo({ pitch: 0, duration: 700 }); }
    this.terrainBtn?.classList.toggle('on', !!on);
    this.terrainBtn?.setAttribute('aria-pressed', String(!!on));
    const topbarButton = $('#mapTerrainToggle');
    topbarButton?.classList.toggle('on', !!on);
    topbarButton?.setAttribute('aria-pressed', String(!!on));
  }

  addOverlays() {
    const m = this.map, empty = { type: 'FeatureCollection', features: [] };
    for (const id of ['boundary', 'rotors', 'turbines', 'wind', 'ring']) m.addSource(id, { type: 'geojson', data: empty });
    const ring = [...REGION.corners, REGION.corners[0]];
    m.addSource('region', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } } });
    m.addLayer({ id: 'region-line', type: 'line', source: 'region', maxzoom: 9, paint: { 'line-color': '#f2b350', 'line-width': 1.2, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 9, 0], 'line-dasharray': [4, 3] } });
    m.addLayer({ id: 'boundary-fill', type: 'fill', source: 'boundary', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'sel'], 0.09, 0.05] } });
    m.addLayer({ id: 'boundary-glow', type: 'line', source: 'boundary', filter: ['get', 'sel'], paint: { 'line-color': ['get', 'color'], 'line-width': 8, 'line-opacity': 0.18, 'line-blur': 4 } });
    m.addLayer({ id: 'boundary-line', type: 'line', source: 'boundary', filter: ['get', 'sel'], paint: { 'line-color': ['get', 'color'], 'line-width': 2.2 } });
    m.addLayer({ id: 'boundary-line-dim', type: 'line', source: 'boundary', filter: ['!', ['get', 'sel']], paint: { 'line-color': ['get', 'color'], 'line-width': 1.3, 'line-dasharray': [3, 2] } });
    m.addLayer({ id: 'wind-lines', type: 'line', source: 'wind', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 2.2], 'line-opacity': 0.85 } });
    m.addLayer({ id: 'rotors-fill', type: 'fill', source: 'rotors', minzoom: 12.5, paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['get', 'sel'], 0.22, 0.08] } });
    m.addLayer({ id: 'rotors-line', type: 'line', source: 'rotors', minzoom: 12.5, paint: { 'line-color': '#ffffff', 'line-width': 0.8, 'line-opacity': 0.55, 'line-dasharray': [2, 2] } });
    m.addLayer({ id: 'turbine-halo', type: 'circle', source: 'turbines', filter: ['get', 'sel'], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 9, 16, 16], 'circle-color': '#36cfc0', 'circle-opacity': 0.25, 'circle-stroke-color': '#36cfc0', 'circle-stroke-width': 2 } });
    m.addLayer({
      id: 'turbines', type: 'circle', source: 'turbines', paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2, 12, 4, 16, 7],
        'circle-color': ['case', ['get', 'outside'], '#f06a6a', ['get', 'manual'], '#f2b350', '#f4f7f9'],
        'circle-stroke-color': '#0b1117', 'circle-stroke-width': 1.5,
        'circle-opacity': ['case', ['get', 'cur'], 1, 0.7],
      },
    });
  }

  bind() {
    const m = this.map;
    m.on('mouseenter', 'turbines', () => { if (!this.pick) m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'turbines', () => { if (!this.drag && !this.pick) m.getCanvas().style.cursor = ''; this.popup.remove(); });
    m.on('mousemove', 'turbines', e => {
      if (this.drag || this.pick) return;
      const p = e.features[0].properties;
      if (TurbineCard.isFor(p.tid)) { this.popup.remove(); return; }
      this.popup.setLngLat(e.lngLat).setHTML(`${esc(p.siteName)} · <b>${esc(p.tid)}</b>${p.manual ? ' · moved' : ''}<br><span style="opacity:.7">click for details · drag to move</span>`).addTo(m);
    });
    const startDrag = e => {
      if (this.pick) return;
      const f = e.features?.[0]; if (!f) return;
      e.preventDefault();
      const { siteId, tid } = f.properties;
      this.store.selectTurbine(tid, siteId, 'map');
      this.drag = { siteId, tid, moved: false };
      m.getCanvas().style.cursor = 'grabbing'; this.popup.remove();
    };
    m.on('mousedown', 'turbines', startDrag);
    m.on('touchstart', 'turbines', e => { if (e.points?.length === 1) startDrag(e); });
    const moveDrag = e => {
      if (!this.drag) return;
      this.drag.moved = true;
      this.store.moveTurbine(this.drag.siteId, this.drag.tid, e.lngLat.lat, e.lngLat.lng, false, 'map');
    };
    m.on('mousemove', moveDrag); m.on('touchmove', moveDrag);
    const endDrag = e => {
      if (!this.drag) return;
      const d = this.drag; this.drag = null; m.getCanvas().style.cursor = '';
      if (d.moved) { TurbineCard.close(); this.store.moveTurbine(d.siteId, d.tid, e.lngLat.lat, e.lngLat.lng, true, 'map'); }
      else TurbineCard.show(d.siteId, d.tid);
    };
    m.on('mouseup', endDrag); m.on('touchend', endDrag);

    m.on('click', e => {
      if (this.pick) { const cb = this.pick; this.endPick(); cb(e.lngLat.lat, e.lngLat.lng); return; }
      const t = m.queryRenderedFeatures(e.point, { layers: ['turbines'] });
      if (t.length) return; // handled by drag/select
      TurbineCard.close();
      const b = m.queryRenderedFeatures(e.point, { layers: ['boundary-fill'] });
      if (b.length) {
        const id = b[0].properties.siteId;
        if (id !== this.store.selSite) this.store.selectSite(id); else this.store.selectTurbine(null);
      }
    });
  }

  startPick(text, cb) {
    this.pick = cb; $('#pickText').textContent = text; $('#pickBanner').hidden = false;
    this.map.getCanvas().style.cursor = 'crosshair';
  }
  endPick() { this.pick = null; $('#pickBanner').hidden = true; this.map.getCanvas().style.cursor = ''; }

  /* Frame the supplied study-region rectangle without constraining map navigation. */
  fitRegion(animate = true) {
    this.map.fitBounds(
      [[REGION.west, REGION.south], [REGION.east, REGION.north]],
      { padding: 24, bearing: 0, pitch: 0, duration: animate && !reducedMotion ? 1800 : 0, essential: true },
    );
  }
  fitSite(s, animate = true) {
    const ring = Geo.circle(s.lat, s.lon, s.radius * 1.08, 64);
    const b = ring.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(ring[0], ring[0]));
    this.map.fitBounds(b, { padding: { top: 56, bottom: 56, left: 56, right: 70 }, duration: animate && !reducedMotion ? 1600 : 0, essential: true, bearing: this.map.getBearing(), pitch: this.map.getPitch() });
  }

  /* Rebuild GeoJSON from the shared store */
  refresh(only) {
    if (!this.ready) return;
    const st = this.store, m = this.map, sel = st.selSite;
    if (!only || only.boundary) {
      m.getSource('boundary').setData({ type: 'FeatureCollection', features: st.sites.map(s => ({ type: 'Feature', properties: { siteId: s.id, color: s.color, sel: s.id === sel }, geometry: { type: 'Polygon', coordinates: [Geo.circle(s.lat, s.lon, s.radius, 160)] } })) });
      this.syncLabels();
    }
    const tf = [], rf = [];
    for (const s of st.sites) {
      const D = MODELS[s.model].D;
      for (const t of s.turbines) {
        const isSel = s.id === sel && t.id === st.selTurbine;
        tf.push({ type: 'Feature', properties: { siteId: s.id, siteName: s.name, tid: t.id, manual: !!t.manual, outside: !!t.outside, sel: isSel, cur: s.id === sel }, geometry: { type: 'Point', coordinates: [t.lon, t.lat] } });
        rf.push({ type: 'Feature', properties: { sel: isSel }, geometry: { type: 'Polygon', coordinates: [Geo.circle(t.lat, t.lon, D / 2, 28)] } });
      }
    }
    m.getSource('turbines').setData({ type: 'FeatureCollection', features: tf });
    m.getSource('rotors').setData({ type: 'FeatureCollection', features: rf });
    if (!only || only.wind) this.refreshWind();
  }
  /* Wind flow arrows across the selected site, coloured by hub-height speed */
  refreshWind() {
    if (!this.ready) return;
    const s = this.store.site(), w = siteWind(s), feats = [];
    if (s && w.available) {
      const to = (w.dir + 180) % 360, col = windCss(w.hub);
      const R = s.radius, step = R / 2.4, len = R * 0.42;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const ox = i * step, oy = j * step; if (Math.hypot(ox, oy) > R * 1.05) continue;
        const [lon0, lat0] = Geo.destination(s.lat, s.lon, (Math.atan2(ox, oy) / DEG + 360) % 360, Math.hypot(ox, oy));
        const a = Geo.destination(lat0, lon0, w.dir, len / 2), b = Geo.destination(lat0, lon0, to, len / 2);
        const h1 = Geo.destination(b[1], b[0], (to + 155) % 360, len * 0.22), h2 = Geo.destination(b[1], b[0], (to + 205) % 360, len * 0.22);
        feats.push({ type: 'Feature', properties: { color: col }, geometry: { type: 'MultiLineString', coordinates: [[a, b], [h1, b, h2]] } });
      }
      this.windEl.innerHTML = `<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="21" fill="rgba(6,10,14,.7)" stroke="${col}" stroke-width="1.5"/><path d="M23 38 L23 9 M15 17 L23 8 L31 17" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      this.windMarker.setLngLat(Geo.destination(s.lat, s.lon, w.dir, s.radius * 1.12)).setRotation(to).addTo(this.map);
      this.windMarker.setOffset([0, 0]);
    } else this.windMarker.remove();
    this.map.getSource('wind').setData({ type: 'FeatureCollection', features: feats });
    this.windMarker.getElement().style.display = s && w.available ? '' : 'none';
  }
  syncLabels() {
    const st = this.store, live = new Set(st.sites.map(s => s.id));
    for (const [id, mk] of this.labels) if (!live.has(id)) { mk.remove(); this.labels.delete(id); }
    for (const s of st.sites) {
      let mk = this.labels.get(s.id);
      if (!mk) {
        const el = document.createElement('div'); el.className = 'site-label';
        el.addEventListener('click', ev => { ev.stopPropagation(); st.selectSite(s.id); TurbineCard.show(s.id, null); });
        mk = new maplibregl.Marker({ element: el, anchor: 'bottom' }); this.labels.set(s.id, mk);
      }
      const [lon, lat] = Geo.destination(s.lat, s.lon, 0, s.radius);
      mk.setLngLat([lon, lat]); if (!mk._map) mk.addTo(this.map);
      const el = mk.getElement(); el.style.color = s.color; el.classList.toggle('on', s.id === st.selSite);
      el.innerHTML = `<i style="background:${s.color}"></i><span style="color:#e8eef3">${esc(s.name)}</span>`;
    }
    this.declutter();
  }
  /* at regional zoom show only the selected site's label, and hide the wind marker */
  declutter() {
    const z = this.map.getZoom(), sel = this.store.selSite;
    for (const [id, mk] of this.labels) mk.getElement().style.display = (z >= 7 || id === sel) ? '' : 'none';
    this.windEl.style.visibility = z >= 8.5 ? '' : 'hidden';
  }
  /* 3D camera position + heading, shown on the 2D map */
  setCamera(geo, heading, visible) {
    if (!this.ready) return;
    if (!visible || !geo) { this.camMarker.remove(); return; }
    this.camMarker.setLngLat([geo.lon, geo.lat]).setRotation(heading);
    if (!this.camMarker._map) this.camMarker.addTo(this.map);
  }
}
class RegionControl {
  constructor(view) { this.view = view; }
  onAdd() {
    const c = document.createElement('div'); c.className = 'maplibregl-ctrl maplibregl-ctrl-group terrain3d';
    const b = document.createElement('button'); b.type = 'button'; b.title = `Show study region (${REGION.name})`; b.setAttribute('aria-label', 'Show study region');
    b.innerHTML = `<i data-lucide="earth"></i>`; b.onclick = () => this.view.fitRegion(true);
    c.appendChild(b); return c;
  }
  onRemove() { }
}
/* ============================================================
   Turbine geometry — tower, nacelle, hub/spinner, 3 twisted blades
   ============================================================ */
const MAT = {
  blade: new THREE.MeshStandardMaterial({ color: 0xf1f3f4, roughness: 0.36, metalness: 0.04, envMapIntensity: 0.7 }),
  tower: new THREE.MeshStandardMaterial({ color: 0xe6e9eb, roughness: 0.46, metalness: 0.12, envMapIntensity: 0.6 }),
  nacelle: new THREE.MeshStandardMaterial({ color: 0xeceff1, roughness: 0.4, metalness: 0.08, envMapIntensity: 0.7 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.95, metalness: 0 }),
  grille: new THREE.MeshStandardMaterial({ color: 0x5f666d, roughness: 0.6, metalness: 0.4 }),
  beacon: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2a1a, emissiveIntensity: 2.2, roughness: 0.4 }),
  pick: new THREE.MeshBasicMaterial({ visible: false }),
  tp: new THREE.MeshStandardMaterial({ color: 0xf0c02a, roughness: 0.5, metalness: 0.15 }),       // transition piece (safety yellow)
  pile: new THREE.MeshStandardMaterial({ color: 0x4a4f52, roughness: 0.7, metalness: 0.3 }),      // monopile
};
const WATER_NORMAL = (() => {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N);
  const h = (x, y) => Math.sin(x * 0.098 + Math.sin(y * 0.061) * 1.7) * 0.5 + Math.sin(y * 0.147 + x * 0.043) * 0.35 + Math.sin((x + y) * 0.21) * 0.15;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1), l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const HL = new Map();
for (const k of ['blade', 'tower', 'nacelle']) {
  const m = MAT[k].clone(); m.emissive = new THREE.Color(0x1bbfb0); m.emissiveIntensity = 0.42; HL.set(MAT[k], m);
}
const assetCache = new Map();

function bladeGeometry(D) {
  const R = D / 2, r0 = 0.02 * D, NS = 28, NC = 30, pos = [], idx = [];
  for (let i = 0; i < NS; i++) {
    const s = i / (NS - 1), r = r0 + (R - r0) * s;
    let c = s < 0.22 ? lerp(0.027 * D, 0.043 * D, smooth(0.02, 0.22, s)) : lerp(0.043 * D, 0.010 * D, Math.pow((s - 0.22) / 0.78, 0.8));
    if (s > 0.965) c *= lerp(1, 0.3, (s - 0.965) / 0.035);
    const w = 1 - smooth(0.02, 0.2, s);                    // root: blend to circular section
    const tau = lerp(0.26, 0.13, smooth(0.2, 1, s));       // thickness ratio
    const tw = 14 * Math.pow(1 - s, 1.8) * DEG;            // aerodynamic twist
    const cam = 0.028 * (1 - w), pa = lerp(0.3, 0.5, w);
    const ct = Math.cos(tw), st = Math.sin(tw);
    for (let k = 0; k < NC; k++) {
      const b = k / NC * Math.PI * 2, x = (1 + Math.cos(b)) / 2, sb = Math.sin(b);
      const yt = 5 * tau * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
      const yc = cam * (x < 0.4 ? (0.8 * x - x * x) / 0.16 : (0.2 + 0.8 * x - x * x) / 0.36);
      const yy = lerp(sb >= 0 ? yc + yt : yc - yt, 0.5 * sb, w);
      const X = (pa - x) * c, Z = -yy * c;                  // leading edge toward rotation (+X), suction side downwind
      pos.push(X * ct - Z * st, r, X * st + Z * ct);
    }
  }
  for (let i = 0; i < NS - 1; i++) for (let k = 0; k < NC; k++) {
    const a = i * NC + k, b = i * NC + (k + 1) % NC, c = (i + 1) * NC + k, d = (i + 1) * NC + (k + 1) % NC;
    idx.push(a, c, b, b, c, d);
  }
  const tip = pos.length / 3, last = (NS - 1) * NC; let cx = 0, cz = 0;
  for (let k = 0; k < NC; k++) { cx += pos[(last + k) * 3]; cz += pos[(last + k) * 3 + 2]; }
  pos.push(cx / NC, R + 0.002 * D, cz / NC);
  for (let k = 0; k < NC; k++) idx.push(last + (k + 1) % NC, last + k, tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function turbineAssets(m) {
  if (assetCache.has(m.id)) return assetCache.get(m.id);
  const D = m.D, H = m.H, top = H - 0.016 * D;
  const rb = 0.0185 * D, rt = 0.0105 * D, tp = [new THREE.Vector2(0.001, 0)];
  for (let i = 0; i <= 14; i++) { const t = i / 14; tp.push(new THREE.Vector2(lerp(rb, rt, Math.pow(t, 0.85)), t * top)); }
  tp.push(new THREE.Vector2(0.001, top));
  const tower = new THREE.LatheGeometry(tp, 48);
  const flange = new THREE.TorusGeometry(lerp(rb, rt, Math.pow(0.34, .85)) + 0.05, 0.08, 6, 48); flange.rotateX(Math.PI / 2); flange.translate(0, top * 0.34, 0);
  const found = new THREE.CylinderGeometry(0.052 * D, 0.058 * D, 2.4, 40); found.translate(0, -0.4, 0);
  const nac = new RoundedBoxGeometry(0.031 * D, 0.034 * D, 0.10 * D, 4, 0.0075 * D); nac.translate(0, 0.016 * D, -0.02 * D);
  const cooler = new RoundedBoxGeometry(0.022 * D, 0.011 * D, 0.022 * D, 2, 0.002 * D); cooler.translate(0, 0.0375 * D, -0.055 * D);
  const sp = [new THREE.Vector2(0.001, -0.012 * D), new THREE.Vector2(0.0225 * D, -0.012 * D)];
  for (let i = 0; i <= 14; i++) { const t = i / 14; sp.push(new THREE.Vector2(Math.max(0.001, 0.0225 * D * Math.pow(1 - t * t, 0.55)), t * 0.052 * D)); }
  const spinner = new THREE.LatheGeometry(sp, 36); spinner.rotateX(Math.PI / 2);
  const beacon = new THREE.SphereGeometry(0.0042 * D, 12, 8); beacon.translate(0, 0.045 * D, -0.06 * D);
  const blade = bladeGeometry(D);
  const pick = new THREE.CylinderGeometry(0.22 * D, 0.22 * D, H + D / 2, 8); pick.translate(0, (H + D / 2) / 2, 0);
  // offshore foundation: monopile below the surface, yellow transition piece + access platform above it
  const pile = new THREE.CylinderGeometry(0.024 * D, 0.024 * D, 30, 32); pile.translate(0, -15, 0);
  const tpg = new THREE.CylinderGeometry(0.026 * D, 0.026 * D, 16, 40); tpg.translate(0, 8, 0);
  const plat = new THREE.CylinderGeometry(0.05 * D, 0.05 * D, 0.9, 40); plat.translate(0, 16.2, 0);
  const a = { m, D, H, top, tower, flange, found, nac, cooler, spinner, beacon, blade, pick, pile, tp: tpg, plat };
  assetCache.set(m.id, a);
  return a;
}
function makeTurbine(a, tid) {
  const root = new THREE.Group(), meshes = [];
  const mk = (g, mat, parent, shadow = true) => { const o = new THREE.Mesh(g, mat); o.castShadow = shadow; o.receiveShadow = false; o.userData.shared = true; o.userData.base = mat; parent.add(o); if (HL.has(mat)) meshes.push(o); return o; };
  mk(a.tower, MAT.tower, root); mk(a.flange, MAT.tower, root, false);
  const f = mk(a.found, MAT.concrete, root, false); f.receiveShadow = true;
  const off = [mk(a.pile, MAT.pile, root, false), mk(a.tp, MAT.tp, root), mk(a.plat, MAT.grille, root)];
  off.forEach(o => o.visible = false);
  const yaw = new THREE.Group(); yaw.position.y = a.top; root.add(yaw);
  mk(a.nac, MAT.nacelle, yaw); mk(a.cooler, MAT.grille, yaw); mk(a.beacon, MAT.beacon, yaw, false);
  const tilt = new THREE.Group(); tilt.position.set(0, 0.016 * a.D, 0.033 * a.D); tilt.rotation.x = -5 * DEG; yaw.add(tilt);
  const rotor = new THREE.Group(); rotor.position.z = 0.006 * a.D; tilt.add(rotor);
  mk(a.spinner, MAT.nacelle, tilt);
  for (let k = 0; k < 3; k++) { const b = mk(a.blade, MAT.blade, rotor); b.rotation.z = k * Math.PI * 2 / 3; }
  const pick = new THREE.Mesh(a.pick, MAT.pick); pick.userData.shared = true; pick.userData.tid = tid; root.add(pick);
  rotor.rotation.z = Math.random() * Math.PI * 2;
  root.userData = { tid, yaw, rotor, meshes, pick, rpm: 0, yawSet: false, onshore: [f], offshore: off };
  return root;
}

/* ============================================================
   Wind particle streaks — advected by the site wind with shear
   ============================================================ */
const WIND_LUT = Array.from({ length: 256 }, (_, i) => windRGB(i / 255 * 25).map(c => c / 255));
class WindParticles {
  constructor(n, E, hAt, H) {
    Object.assign(this, { n, E, hAt, H });
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 8);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    this.obj = new THREE.LineSegments(this.geo, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 2;
    for (const k of ['x', 'z', 'h', 'age', 'life', 'ph']) this[k] = new Float32Array(n);
    for (let i = 0; i < n; i++) this.spawn(i, true);
  }
  spawn(i, any) {
    const E = this.E * 0.96;
    this.x[i] = (Math.random() * 2 - 1) * E; this.z[i] = (Math.random() * 2 - 1) * E;
    this.h[i] = 12 + Math.pow(Math.random(), 1.5) * this.H * 1.9;
    this.life[i] = 3.5 + Math.random() * 4; this.age[i] = any ? Math.random() * this.life[i] : 0; this.ph[i] = Math.random() * 6.28;
  }
  update(dt, w, t) {
    if (!w.available) { this.obj.visible = false; return; }
    this.obj.visible = true;
    const to = (w.dir + 180) * DEG, vx = Math.sin(to), vz = -Math.cos(to), E = this.E, P = this.pos, C = this.col;
    const scale = 13;
    for (let i = 0; i < this.n; i++) {
      const hs = w.v100 * Math.pow(Math.max(this.h[i], 5) / 100, SHEAR), spd = hs * scale;
      const sway = Math.sin(t * 0.7 + this.ph[i]) * 0.16;
      const dx = vx - vz * sway, dz = vz + vx * sway;
      this.x[i] += dx * spd * dt; this.z[i] += dz * spd * dt; this.age[i] += dt;
      if (this.age[i] > this.life[i] || Math.abs(this.x[i]) > E || Math.abs(this.z[i]) > E) this.spawn(i, false);
      const x = this.x[i], z = this.z[i], y = this.hAt(x, z) + this.h[i], tl = Math.max(spd * 0.5, 14);
      const j = i * 6; P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = x - dx * tl; P[j + 4] = y; P[j + 5] = z - dz * tl;
      const a = this.age[i], L = this.life[i], fade = smooth(0, 0.7, a) * (1 - smooth(L - 0.9, L, a));
      const c = WIND_LUT[clamp(Math.round(hs / 25 * 255), 0, 255)], q = i * 8;
      C[q] = c[0]; C[q + 1] = c[1]; C[q + 2] = c[2]; C[q + 3] = 0.95 * fade; C[q + 4] = c[0]; C[q + 5] = c[1]; C[q + 6] = c[2]; C[q + 7] = 0;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/* ============================================================
   SceneView — Three.js digital twin of the selected site
   ============================================================ */
const LIGHTING = {
  afternoon: { label: 'Afternoon', el: 30, az: 228 },
  morning: { label: 'Morning', el: 13, az: 102 },
  noon: { label: 'Midday', el: 62, az: 180 },
  golden: { label: 'Golden hour', el: 5.5, az: 256 },
  realtime: { label: 'Real sun position (now)' },
};
class SceneView {
  constructor(el, store) {
    this.el = el; this.store = store; this.token = 0; this.running = false; this.visible = true; this.orbiting = false;
    this.lighting = 'afternoon'; this.exag = 1; this.showParticles = true; this.freeMode = false; this.moveMode = false;
    this.turbines = new Map(); this.keys = new Set(); this.wind = { available: false };
    this.qName = 'high'; this.Q = QUALITY.high; this.fps = { t: 0, n: 0, low: 0 };
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.62;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.tabIndex = 0; r.domElement.setAttribute('aria-label', '3D wind farm view');
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 2, 60000);
    this.camera.position.set(0, 1500, 3000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, screenSpacePanning: false, maxPolarAngle: 85 * DEG, minDistance: 120, zoomSpeed: 0.9, rotateSpeed: 0.6, panSpeed: 0.9 });
    this.controls.listenToKeyEvents(r.domElement);
    this.controls.addEventListener('start', () => { this.tween = null; });

    this.sky = new Sky(); this.scene.add(this.sky);
    Object.assign(this.sky.material.uniforms, {});
    const u = this.sky.material.uniforms; u.turbidity.value = 2.6; u.rayleigh.value = 2.1; u.mieCoefficient.value = 0.0035; u.mieDirectionalG.value = 0.82;
    this.envScene = new THREE.Scene(); this.envSky = new Sky(); this.envSky.scale.setScalar(50); this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sun = new THREE.DirectionalLight(0xffffff, 6); this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 1.2;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5b5140, 1.6); this.scene.add(this.hemi);
    this.scene.fog = new THREE.Fog(0xbfd2e0, 4000, 20000);
    this.siteGroup = new THREE.Group(); this.scene.add(this.siteGroup);
    this.turbGroup = new THREE.Group();
    // selection ring (persistent, shared)
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 96), new THREE.MeshBasicMaterial({ color: 0x36cfc0, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 10; this.ring.visible = false; this.scene.add(this.ring);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x36cfc0, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide }));
    this.beam.visible = false; this.scene.add(this.beam);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.bindPointer(); this.bindKeys();
    new ResizeObserver(() => this.resize()).observe(el);
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); toast('3D renderer lost its GPU context — restoring…', 'warn'); });
    r.domElement.addEventListener('webglcontextrestored', () => { assetCache.clear(); this.loadSite(this.store.site(), { keepCamera: true }); this.start(); });
    document.addEventListener('visibilitychange', () => document.hidden ? this.stop() : this.start());
    this.applyLighting();
    this.resize();
  }

  setQuality(name) {
    this.qName = name; this.Q = QUALITY[name];
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.Q.pixelRatio));
    if (r.shadowMap.enabled !== this.Q.shadows) { r.shadowMap.enabled = this.Q.shadows; this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); }
    this.sun.shadow.mapSize.set(this.Q.shadowSize, this.Q.shadowSize);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.resize();
    if (this.data) { this.buildParticles(); this.buildTerrain(); this.placeAllTurbines(); this.buildBoundary(); }
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  start() {
    if (this.running || !this.visible || document.hidden) return;
    this.running = true; this.clock.getDelta();
    const loop = () => { if (!this.running) return; this.raf = requestAnimationFrame(loop); this.tick(); };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  setVisible(v) { this.visible = v; v ? (this.resize(), this.start()) : this.stop(); }

  /* ---------- lighting ---------- */
  sunAngles() {
    if (this.lighting === 'realtime' && this.site) { const p = solarPosition(this.site.lat, this.site.lon); return { el: p.elevation, az: p.azimuth, real: true }; }
    const L = LIGHTING[this.lighting] || LIGHTING.afternoon;
    const south = this.site && this.site.lat < 0;
    return { el: L.el, az: south ? (L.az + 180) % 360 : L.az, real: false }; // keep the sun on the equator side
  }
  applyLighting() {
    const { el: el0, az } = this.sunAngles(); const el = Math.max(el0, 1.5);
    this.sunInfo = { el: el0, az, night: el0 < -0.5 };
    const dir = new THREE.Vector3().setFromSphericalCoords(1, (90 - el) * DEG, Math.PI - az * DEG);
    this.sunDir = dir;
    this.sky.material.uniforms.sunPosition.value.copy(dir); this.envSky.material.uniforms.sunPosition.value.copy(dir);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) this.envSky.material.uniforms[k].value = this.sky.material.uniforms[k].value;
    const k = smooth(0, 35, el);
    this.sun.color.setRGB(1, lerp(0.7, 0.97, k), lerp(0.48, 0.92, k));
    this.sun.intensity = lerp(2.4, 6.5, k);
    this.hemi.intensity = lerp(0.9, 1.7, k);
    this.hemi.color.setRGB(lerp(0.85, 0.8, k), lerp(0.8, 0.88, k), lerp(0.85, 1, k));
    this.scene.fog.color.setRGB(lerp(0.78, 0.74, k), lerp(0.66, 0.82, k), lerp(0.6, 0.9, k));
    this.renderer.toneMappingExposure = lerp(0.5, 0.62, k);
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this.envRT.texture;
    this.placeSun();
  }
  placeSun() {
    const E = this.E || 3000, R = this.site ? this.site.radius : 2000, D = this.site ? MODELS[this.site.model].D : 140;
    this.sun.position.copy(this.sunDir).multiplyScalar(E * 1.4); this.sun.target.position.set(0, 0, 0);
    const c = this.sun.shadow.camera, b = R * 1.15 + D;
    Object.assign(c, { left: -b, right: b, top: b, bottom: -b, near: 10, far: E * 3.2 }); c.updateProjectionMatrix();
  }

  /* ---------- site lifecycle ---------- */
  extentFor(s) { return Math.max(s.radius * 1.6, 2200); }
  showLoading(on, title) {
    $('#sceneLoading').hidden = !on; this.el.classList.toggle('fading', on);
    if (title) $('#slTitle').textContent = title;
    if (on) { $('#slBar').style.width = '4%'; $('#slStep').textContent = 'Preparing…'; }
  }
  async loadSite(site, opts = {}) {
    if (this.orbiting && this.site?.id !== site?.id) this.setOrbit(false);
    const token = ++this.token; this.abort?.abort(); this.abort = new AbortController();
    $('#sceneEmpty').hidden = !!site;
    if (!site) {
      this.setOrbit(false);
      this.disposeSite(); this.site = null; this.pendingSite = null; this.data = null;
      this.store.scene = {};
      this.setWind(siteWind(null));
      this.renderTitle(); this.showLoading(false); app.syncOrbitButton(); return;
    }
    this.pendingSite = site;
    const E = this.extentFor(site);
    this.showLoading(true, `Building digital twin · ${site.name}`);
    const progress = (label, d, t, a = 0, b = 1) => {
      if (token !== this.token) return;
      $('#slStep').textContent = `${label} (${d}/${t})`; $('#slBar').style.width = `${(lerp(a, b, t ? d / t : 0) * 100).toFixed(0)}%`;
    };
    let data;
    try { data = await loadTerrainData(site, E, this.Q, this.abort.signal, progress); }
    catch (e) { if (e.name === 'AbortError') return; data = { dem: { ok: false, error: e.message }, img: { ok: false, error: e.message } }; }
    if (token !== this.token) return;
    $('#slStep').textContent = 'Building terrain mesh & turbines'; $('#slBar').style.width = '96%';
    await new Promise(r => requestAnimationFrame(r));
    if (token !== this.token) return;
    this.disposeSite();
    this.site = site; this.frame = Geo.frame(site.lat, site.lon); this.pendingSite = null;
    this.E = E; this.data = data;
    this.buildTerrain(); this.buildBoundary(); this.rebuildTurbines(); this.buildParticles();
    this.applyLighting();
    this.scene.fog.near = E * 0.9; this.scene.fog.far = E * 4.2;
    this.camera.far = E * 14; this.camera.updateProjectionMatrix(); this.sky.scale.setScalar(E * 10);
    this.controls.maxDistance = E * 4.5;
    this.setWind(siteWind(site));
    this.renderTitle(); this.showLoading(false);
    app.syncOrbitButton();
    if (!opts.keepCamera) {
      if (opts.fly && !reducedMotion) {
        const t = this.groundTarget();
        this.setSph(t, E * 3.4, 18 * DEG, -0.9);
        this.preset('reset', 2200);
      } else this.preset('reset', 0);
    }
    if (data.dem.ok === false) toast(`Elevation data unavailable for ${site.name} — 3D ground is shown flat, not as real terrain.`, 'warn', 7000);
    this.store.scene = { siteId: site.id, data, elevRange: this.elevRange, baseElev: this.baseElev, waterAt: data.waterAt, hasWater: this.hasWater };
    this.store.emit('scene:data', { siteId: site.id });
  }
  disposeSite() {
    this.particles?.dispose(); this.particles = null;
    this.siteGroup.traverse(o => {
      if (o.userData.shared) return;
      o.geometry?.dispose();
      [].concat(o.material || []).forEach(m => { for (const k of ['map', 'alphaMap']) m[k]?.dispose(); m.dispose(); }); // normalMap (WATER_NORMAL) is shared
    });
    this.siteGroup.clear(); this.turbGroup = new THREE.Group(); this.turbines.clear();
    this.terrain = null; this.water = null; this.heights = null; this.ring.visible = false; this.beam.visible = false;
  }

  /* ---------- terrain ---------- */
  buildTerrain() {
    const { site, data, frame: f, E } = this; if (!data) return;
    if (this.terrain) { this.siteGroup.remove(this.terrain, this.ground); [this.terrain, this.ground].forEach(o => { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }); }
    const segs = this.Q.segs, n = segs + 1;
    const g = new THREE.PlaneGeometry(2 * E, 2 * E, segs, segs); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position, UV = g.attributes.uv, H = new Float32Array(n * n);
    const dem = data.dem, img = data.img;
    const base = dem.ok ? dem.sample(site.lat, site.lon) : 0;
    let lo = Infinity, hi = -Infinity, minY = Infinity, nWaterV = 0;
    const W = new Uint8Array(P.count), waterAt = data.waterAt || (() => null);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), q = f.toGeo(x, z);
      const e = dem.ok ? dem.sample(q.lat, q.lon) : base;
      const wv = waterAt(q.lat, q.lon) === true; W[i] = wv ? 1 : 0; nWaterV += W[i];
      if (!wv && x * x + z * z <= site.radius * site.radius) { lo = Math.min(lo, e); hi = Math.max(hi, e); }
      const y = (e - base) * this.exag; H[i] = y; minY = Math.min(minY, y);
      if (img.ok) { const [px, py] = Merc.px(q.lon, q.lat, img.z); UV.setXY(i, (px - img.ox) / img.W, 1 - (py - img.oy) / img.H); }
    }
    // Beyond 0.86·E the mesh eases down to a flat apron that blends into the surrounding ground plane.
    // Sampling (turbines, particles, camera) always uses the real heights in H.
    const apronY = minY - 2, edge = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const k = smooth(0.86 * E, 0.995 * E, Math.max(Math.abs(P.getX(i)), Math.abs(P.getZ(i))));
      edge[i] = k; P.setY(i, lerp(H[i] - (W[i] ? 2.5 : 0), apronY - 3, k)); // bed sits 2.5 m under the water surface (no bathymetry data)
    }
    g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
    g.computeVertexNormals();
    const skirt = apronY;
    this.heights = H; this.segs = segs; this.baseElev = base; this.elevRange = dem.ok && Number.isFinite(lo) ? [lo, hi] : null; this.minY = minY; this.hasWater = nWaterV > 0;
    let tex;
    if (img.ok) {
      tex = new THREE.CanvasTexture(img.canvas); tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    } else {
      tex = proceduralGround(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(E / 180, E / 180);
    }
    const avg = img.ok ? img.avg.map(c => c / 255) : [0.33, 0.36, 0.25];
    const groundCol = new THREE.Color().setRGB(avg[0] * 0.92, avg[1] * 0.92, avg[2] * 0.92, THREE.SRGBColorSpace);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0, envMapIntensity: 0.25 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uGround = { value: groundCol };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGround; varying float vEdge;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uGround, vEdge);');
    };
    this.terrain = new THREE.Mesh(g, mat); this.terrain.receiveShadow = true;
    const gg = new THREE.PlaneGeometry(E * 60, E * 60); gg.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: groundCol, roughness: 0.96, envMapIntensity: 0.25 }));
    this.ground.position.y = skirt - 0.5;
    this.siteGroup.add(this.terrain, this.ground);
    this.buildWater(H, W, edge, apronY);
  }
  /* Water surface over every masked water cell (sea, estuaries, rivers), following the DEM surface height */
  buildWater(H, W, edge, apronY) {
    if (this.water) { this.siteGroup.remove(this.water); this.water.geometry.dispose(); this.water.material.alphaMap?.dispose(); this.water.material.dispose(); this.water = null; }
    this.openSea = false;
    if (!this.hasWater) return;
    this.openSea = (this.data.mask.ok ? this.data.mask.waterFrac : W.reduce((a, b) => a + b, 0) / W.length) > 0.6;
    const { E, segs, data, frame: f } = this, n = segs + 1, mask = data.mask;
    const g = new THREE.PlaneGeometry(2 * E, 2 * E, segs, segs); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position, UV = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      P.setY(i, this.openSea ? H[i] + 0.2 : lerp(H[i] + 0.2, apronY - 1.8, edge[i]));
      if (mask.ok) { const q = f.toGeo(P.getX(i), P.getZ(i)), [px, py] = Merc.px(q.lon, q.lat, mask.z); UV.setXY(i, (px - mask.ox) / mask.W, 1 - (py - mask.oy) / mask.H); }
    }
    g.computeVertexNormals();
    let alpha;
    if (mask.ok) alpha = new THREE.CanvasTexture(mask.canvas);
    else { // DEM-based fallback mask at grid resolution
      const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), im = c.createImageData(n, n);
      for (let i = 0; i < W.length; i++) { const v = W[i] ? 255 : 0; im.data.set([v, v, v, 255], i * 4); }
      c.putImageData(im, 0, 0); alpha = new THREE.CanvasTexture(cv);
    }
    WATER_NORMAL.repeat.set(E / 90, E / 90);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c4a60, roughness: 0.14, metalness: 0.05, transparent: true, opacity: 0.93, alphaMap: alpha, normalMap: WATER_NORMAL, normalScale: new THREE.Vector2(0.32, 0.32), depthWrite: false, envMapIntensity: 1.1 });
    this.water = new THREE.Mesh(g, mat); this.water.receiveShadow = true; this.water.renderOrder = 1;
    this.siteGroup.add(this.water);
    if (this.openSea) { // mostly-water extent: continue the sea to the horizon instead of the land-coloured apron
      this.ground.material.dispose();
      this.ground.material = new THREE.MeshStandardMaterial({ color: 0x1c4a60, roughness: 0.14, metalness: 0.05, normalMap: WATER_NORMAL, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 1.1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
      this.ground.position.y = (0 - this.baseElev) * this.exag + 0.1;
      const uv = this.ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 30); uv.needsUpdate = true; // same wave scale as the 2E water mesh
    }
  }
  waterAt(lat, lon) { return this.data?.waterAt ? this.data.waterAt(lat, lon) : null; }
  heightAt(x, z) {
    const H = this.heights; if (!H) return 0;
    const E = this.E, s = 2 * E / this.segs, n = this.segs + 1;
    const c = clamp((x + E) / s, 1, this.segs - 1.0001), r = clamp((z + E) / s, 1, this.segs - 1.0001);
    const ci = c | 0, ri = r | 0, tx = c - ci, tz = r - ri, i = ri * n + ci;
    return lerp(lerp(H[i], H[i + 1], tx), lerp(H[i + n], H[i + n + 1], tx), tz);
  }
  groundTarget() { const D = MODELS[this.site.model]; return new THREE.Vector3(0, this.heightAt(0, 0) + D.H * 0.4, 0); }

  buildBoundary() {
    if (!this.heights) return;
    if (this.boundary) { this.siteGroup.remove(this.boundary); this.boundary.traverse(o => { o.geometry?.dispose(); o.material?.alphaMap?.dispose(); o.material?.dispose(); }); }
    const s = this.site, f = this.frame, ring = Geo.circle(s.lat, s.lon, s.radius, 256), N = ring.length;
    const wallH = 10 + s.radius * 0.008, pos = [], uv = [], idx = [], line = [];
    ring.forEach(([lon, lat], i) => {
      const p = f.toLocal(lat, lon), h = this.heightAt(p.x, p.z);
      pos.push(p.x, h + 0.5, p.z, p.x, h + wallH, p.z); uv.push(i / (N - 1), 0, i / (N - 1), 1); line.push(p.x, h + 1.5, p.z);
      if (i < N - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const cv = document.createElement('canvas'); cv.width = 2; cv.height = 64; const cx = cv.getContext('2d');
    const gr = cx.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); cx.fillStyle = gr; cx.fillRect(0, 0, 2, 64);
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.55, alphaMap: new THREE.CanvasTexture(cv), side: THREE.DoubleSide, depthWrite: false, fog: true })));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    grp.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: 0.95 })));
    this.boundary = grp; this.siteGroup.add(grp);
  }

  /* ---------- turbines ---------- */
  rebuildTurbines() {
    if (!this.site) return;
    this.siteGroup.remove(this.turbGroup); this.turbGroup = new THREE.Group(); this.turbines.clear();
    const a = turbineAssets(MODELS[this.site.model]);
    for (const t of this.site.turbines) {
      const g = makeTurbine(a, t.id);
      g.userData.yaw.rotation.y = Math.PI - this.site.layoutDir * DEG;
      this.turbines.set(t.id, g); this.turbGroup.add(g); this.placeTurbine(t);
    }
    this.siteGroup.add(this.turbGroup);
    this.pickables = [...this.turbines.values()].map(g => g.userData.pick);
    this.setSelection(this.store.selTurbine);
  }
  placeTurbine(t) {
    const g = this.turbines.get(t.id); if (!g) return;
    const p = this.frame.toLocal(t.lat, t.lon); g.position.set(p.x, this.heightAt(p.x, p.z), p.z);
    const wet = this.waterAt(t.lat, t.lon) === true;
    g.userData.onshore.forEach(o => o.visible = !wet); g.userData.offshore.forEach(o => o.visible = wet);
    if (t.id === this.store.selTurbine) this.updateRing(g);
  }
  placeAllTurbines() { this.site?.turbines.forEach(t => this.placeTurbine(t)); }
  setSelection(tid) {
    for (const [id, g] of this.turbines) { const on = id === tid; g.userData.meshes.forEach(m => m.material = on ? HL.get(m.userData.base) : m.userData.base); }
    const g = this.turbines.get(tid);
    this.ring.visible = this.beam.visible = !!g; if (g) this.updateRing(g);
    $('#turbineLabel').hidden = !g;
  }
  updateRing(g) {
    const D = MODELS[this.site.model].D, H = MODELS[this.site.model].H;
    this.ring.scale.setScalar(D * 0.62); this.ring.position.set(g.position.x, g.position.y + 2, g.position.z);
    this.beam.scale.set(D * 0.5, H + D * 0.6, D * 0.5); this.beam.position.set(g.position.x, g.position.y + (H + D * 0.6) / 2, g.position.z);
  }
  buildParticles() {
    if (this.particles) { this.siteGroup.remove(this.particles.obj); this.particles.dispose(); }
    if (!this.site || !this.heights) return;
    this.particles = new WindParticles(this.Q.particles, this.E, (x, z) => this.heightAt(x, z), MODELS[this.site.model].H);
    this.particles.obj.visible = this.showParticles;
    this.siteGroup.add(this.particles.obj);
  }
  setWind(w) {
    this.wind = w;
    const chip = $('#windChip');
    if (w.available) chip.innerHTML = `<span style="color:${windCss(w.hub)}">●</span> ${fmt(w.hub, 1)} m/s hub · from ${Math.round(w.dir)}° ${compassName(w.dir)}${w.source === 'manual' ? ' · manual' : ''}`;
    else chip.textContent = w.status === 'loading' ? 'Loading wind data…' : 'No wind data — rotors parked';
    $('#compassWind').style.display = w.available ? '' : 'none';
    if (w.available) $('#compassWind').setAttribute('transform', `rotate(${w.dir} 50 50)`);
  }
  renderTitle() {
    const s = this.site, d = this.data, el = $('#sceneTitle');
    if (!s || !d) { el.innerHTML = ''; return; }
    const b = [];
    b.push(d.dem.ok ? `<span class="badge ok"><i></i>Real terrain · AWS DEM z${d.dem.z} (~${Math.round(d.dem.res)} m)</span>` : `<span class="badge warn"><i></i>Elevation unavailable · flat ground</span>`);
    b.push(d.img.ok ? `<span class="badge ok"><i></i>Esri imagery z${d.img.z} (~${fmt(d.img.res, 1)} m/px)</span>` : `<span class="badge warn"><i></i>Imagery unavailable · procedural texture</span>`);
    const cls = classifySite(s, d.waterAt);
    if (cls) b.push(`<span class="badge ${cls.type === 'Onshore' ? 'ok' : ''}"><i></i>${cls.type}${this.hasWater ? ` · water from ${d.waterSource === 'mask' ? 'Esri land/water map' : 'DEM ≤ 0 m (approx.)'} · no bathymetry` : ''}</span>`);
    b.push(`<span class="badge">Vertical ${this.exag.toFixed(1)}×${this.exag !== 1 ? ' (exaggerated)' : ' (true scale)'}</span>`);
    if (this.sunInfo?.night && this.lighting === 'realtime') b.push(`<span class="badge warn"><i></i>Night at site · light clamped to horizon</span>`);
    el.innerHTML = `<div class="st-title">${esc(s.name)}</div><div class="st-sub">${b.join('')}</div>`;
  }

  /* ---------- camera ---------- */
  sphOf(pos, target) { return new THREE.Spherical().setFromVector3(pos.clone().sub(target)); }
  setSph(target, r, phi, theta) {
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(r, phi, theta));
    this.controls.update();
  }
  flyTo(target, r, phi, theta, dur = 1200) {
    if (dur <= 0 || reducedMotion) { this.setSph(target, r, phi, theta); return; }
    const s0 = this.sphOf(this.camera.position, this.controls.target);
    let dT = theta - s0.theta; dT = Math.atan2(Math.sin(dT), Math.cos(dT));
    this.tween = { t0: performance.now(), dur, from: { t: this.controls.target.clone(), r: s0.radius, phi: s0.phi, theta: s0.theta }, to: { t: target.clone(), r, phi, theta: s0.theta + dT } };
  }
  preset(name, dur = 1200) {
    if (!this.site) return;
    const R = this.site.radius, t = this.groundTarget(), s = this.sphOf(this.camera.position, this.controls.target);
    if (name === 'reset') this.flyTo(t, R * 2.5, 60 * DEG, -0.62, dur);
    else if (name === 'top') this.flyTo(t, R * 3.1, 0.0005, 0, dur);
    else if (name === 'side') this.flyTo(t.clone().setY(t.y + 20), R * 2.3, 83 * DEG, 0, dur);
    else if (name === 'north') this.flyTo(this.controls.target.clone(), s.radius, Math.max(s.phi, 0.0005), 0, dur);
    else if (name === 'zin' || name === 'zout') this.flyTo(this.controls.target.clone(), clamp(s.radius * (name === 'zin' ? 0.7 : 1.4), this.controls.minDistance, this.controls.maxDistance), s.phi, s.theta, 450);
  }
  pan(dx, dy) {
    const s = this.sphOf(this.camera.position, this.controls.target);
    const fwd = new THREE.Vector3(-Math.sin(s.theta), 0, -Math.cos(s.theta)), right = new THREE.Vector3(Math.cos(s.theta), 0, -Math.sin(s.theta));
    const d = s.radius * 0.22, t = this.controls.target.clone().addScaledVector(fwd, dy * d).addScaledVector(right, dx * d);
    t.y = this.heightAt(t.x, t.z) + MODELS[this.site.model].H * 0.4;
    this.flyTo(t, s.radius, s.phi, s.theta, 500);
  }
  focusTurbine(tid) {
    const g = this.turbines.get(tid); if (!g) return;
    const m = MODELS[this.site.model], s = this.sphOf(this.camera.position, this.controls.target);
    this.flyTo(new THREE.Vector3(g.position.x, g.position.y + m.H * 0.75, g.position.z), m.D * 3.4, clamp(s.phi, 55 * DEG, 78 * DEG), s.theta, 1300);
  }
  setFree(on) {
    this.freeMode = on;
    Object.assign(this.controls, on ? { minDistance: 12, maxPolarAngle: 89.5 * DEG } : { minDistance: 120, maxPolarAngle: 85 * DEG });
    $('#sceneHint').textContent = on ? 'Free inspection · W/A/S/D move · Q/E down/up · Shift = fast · drag to look around' : 'Drag orbit · Right-drag pan · Scroll zoom · Double-click turbine to focus';
    if (on) this.renderer.domElement.focus();
  }
  setOrbit(on) {
    this.orbiting = Boolean(on && this.site && this.visible && app.view === '3d');
    this.controls.autoRotate = this.orbiting;
    this.controls.autoRotateSpeed = 1.2;
    if (this.orbiting) this.tween = null;
    app.syncOrbitButton();
  }

  /* ---------- input ---------- */
  setPointer(e) { const r = this.renderer.domElement.getBoundingClientRect(); this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera); }
  pickTurbine(e) { if (!this.pickables?.length) return null; this.setPointer(e); const h = this.ray.intersectObjects(this.pickables, false)[0]; return h ? h.object.userData.tid : null; }
  /* ray-march the height field instead of raycasting 65k triangles */
  groundHit(e) {
    this.setPointer(e); const o = this.ray.ray.origin, d = this.ray.ray.direction, step = this.E / 300;
    let prev = 0;
    for (let t = 0; t < this.E * 6; t += step) {
      const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t;
      if (y <= this.heightAt(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 12; k++) { const m = (a + b) / 2; (o.y + d.y * m <= this.heightAt(o.x + d.x * m, o.z + d.z * m)) ? b = m : a = m; }
        return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b);
      }
      prev = t;
    }
    return null;
  }
  bindPointer() {
    const c = this.renderer.domElement; let down = null;
    c.addEventListener('pointerdown', e => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      const tid = this.pickTurbine(e);
      if (tid && (this.moveMode || e.shiftKey) && e.button === 0) {
        this.drag = { tid, moved: false }; this.controls.enabled = false; c.setPointerCapture(e.pointerId);
        this.store.selectTurbine(tid, this.site.id, 'scene'); c.style.cursor = 'grabbing';
      }
    });
    c.addEventListener('pointermove', e => {
      if (this.drag) {
        const p = this.groundHit(e); if (!p) return;
        const E = this.E * 0.97; p.x = clamp(p.x, -E, E); p.z = clamp(p.z, -E, E);
        const q = this.frame.toGeo(p.x, p.z); this.drag.moved = true; this.drag.last = q;
        this.store.moveTurbine(this.site.id, this.drag.tid, q.lat, q.lon, false, 'scene');
        return;
      }
      if (e.buttons) return;
      const now = performance.now(); if (now - (this.hoverT || 0) < 50) return; this.hoverT = now;
      const tid = this.pickTurbine(e), tip = $('#hoverTip');
      c.style.cursor = tid ? (this.moveMode ? 'grab' : 'pointer') : '';
      if (tid && tid !== this.store.selTurbine) { const r = this.el.getBoundingClientRect(); tip.hidden = false; tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top - 8) + 'px'; tip.textContent = `${tid}${this.moveMode ? ' · drag to move' : ''}`; }
      else tip.hidden = true;
    });
    const up = e => {
      if (this.drag) {
        const d = this.drag; this.drag = null; this.controls.enabled = true; c.style.cursor = '';
        if (d.moved && d.last) this.store.moveTurbine(this.site.id, d.tid, d.last.lat, d.last.lon, true, 'scene');
        down = null; return;
      }
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
      if (moved < 5 && dt < 450 && e.button === 0) {
        const tid = this.pickTurbine(e); this.store.selectTurbine(tid, this.site?.id, 'scene');
        if (tid) TurbineCard.show(this.site.id, tid); else TurbineCard.close();
      }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { $('#hoverTip').hidden = true; });
    c.addEventListener('dblclick', e => { const tid = this.pickTurbine(e); if (tid) { this.store.selectTurbine(tid, this.site.id, 'scene'); this.focusTurbine(tid); } });
  }
  bindKeys() {
    const isField = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    window.addEventListener('keydown', e => { if (!isField()) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /* ---------- frame ---------- */
  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.1), t = this.clock.elapsedTime, now = performance.now();
    if (this.tween) {
      const tw = this.tween, k = easeInOut(clamp((now - tw.t0) / tw.dur, 0, 1));
      const tg = tw.from.t.clone().lerp(tw.to.t, k);
      this.setSph(tg, lerp(tw.from.r, tw.to.r, k), lerp(tw.from.phi, tw.to.phi, k), lerp(tw.from.theta, tw.to.theta, k));
      if (k >= 1) this.tween = null;
    }
    if (this.freeMode && this.site && this.keys.size) {
      const s = this.sphOf(this.camera.position, this.controls.target), sp = Math.max(s.radius, 150) * (this.keys.has('shift') ? 1.6 : 0.6) * dt;
      const fwd = new THREE.Vector3(-Math.sin(s.theta), 0, -Math.cos(s.theta)), right = new THREE.Vector3(Math.cos(s.theta), 0, -Math.sin(s.theta)), mv = new THREE.Vector3();
      if (this.keys.has('w')) mv.add(fwd); if (this.keys.has('s')) mv.sub(fwd); if (this.keys.has('d')) mv.add(right); if (this.keys.has('a')) mv.sub(right);
      if (this.keys.has('e')) mv.y += 0.6; if (this.keys.has('q')) mv.y -= 0.6;
      if (mv.lengthSq()) { mv.multiplyScalar(sp); this.tween = null; this.controls.target.add(mv); this.camera.position.add(mv); }
    }
    this.controls.update();
    if (this.heights) {
      const cp = this.camera.position, floor = this.heightAt(cp.x, cp.z) + 6;
      if (cp.y < floor) cp.y = floor;
      const tt = this.controls.target, tf = this.heightAt(tt.x, tt.z); if (tt.y < tf) tt.y = tf;
      const dist = cp.distanceTo(tt), near = clamp(dist / 600, 0.5, 20);
      if (Math.abs(near - this.camera.near) / this.camera.near > 0.25) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
    }
    // turbines
    if (this.site) {
      const m = MODELS[this.site.model], w = this.wind, target = w.available ? rotorRPM(m, w.hub) : 0;
      for (const g of this.turbines.values()) {
        const u = g.userData;
        u.rpm += (target - u.rpm) * Math.min(1, dt * 0.6);
        u.rotor.rotation.z -= u.rpm / 60 * Math.PI * 2 * dt;
      }
      MAT.beacon.emissiveIntensity = (t % 2) < 1 ? 2.4 : 0.05;
      if (this.water) { WATER_NORMAL.offset.x = t * 0.012; WATER_NORMAL.offset.y = t * 0.007; }
      if (this.particles && this.showParticles) this.particles.update(dt, w, t); else if (this.particles) this.particles.obj.visible = false;
      if (this.ring.visible) { const p = 1 + Math.sin(t * 3) * 0.05; this.ring.material.opacity = 0.65 + Math.sin(t * 3) * 0.25; this.ring.scale.x = this.ring.scale.y = this.ring.scale.z = MODELS[this.site.model].D * 0.62 * p; }
    }
    this.renderer.render(this.scene, this.camera);
    this.hud(now);
    this.adapt(dt);
  }
  hud(now) {
    if (now - (this.hudT || 0) < 66) return; this.hudT = now;
    const s = this.sphOf(this.camera.position, this.controls.target);
    $('#compassRose').style.transform = `rotate(${s.theta / DEG}deg)`;
    const lab = $('#turbineLabel'), g = this.turbines.get(this.store.selTurbine);
    if (g && this.site && TurbineCard.isFor(g.userData.tid)) lab.hidden = true;
    else if (g && this.site) {
      const m = MODELS[this.site.model], p = new THREE.Vector3(g.position.x, g.position.y + m.H + m.D * 0.55, g.position.z).project(this.camera);
      if (p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1) {
        lab.hidden = false; lab.style.left = clamp((p.x + 1) / 2 * this.el.clientWidth, lab.offsetWidth / 2 + 6, this.el.clientWidth - lab.offsetWidth / 2 - 6) + 'px'; lab.style.top = ((1 - p.y) / 2 * this.el.clientHeight) + 'px';
        const w = this.wind, v = w.available ? w.hub : NaN;
        lab.textContent = `${g.userData.tid} · ${fmt(g.userData.rpm, 1)} rpm · ${w.available ? fmt(powerKW(m, v) / 1000, 2) + ' MW' : 'no wind data'}`;
      } else lab.hidden = true;
    }
    if (this.frame && now - (this.camT || 0) > 150) {
      this.camT = now; const q = this.frame.toGeo(this.camera.position.x, this.camera.position.z);
      this.store.emit('camera', { geo: q, heading: ((-s.theta / DEG) % 360 + 360) % 360 });
    }
  }
  adapt(dt) {
    const f = this.fps; f.t += dt; f.n++;
    if (f.t < 2) return;
    const fps = f.n / f.t; f.t = 0; f.n = 0;
    if (app.qualityMode !== 'auto') { f.low = 0; return; }
    f.low = fps < 28 ? f.low + 1 : 0;
    if (f.low >= 2 && this.qName !== 'low') {
      const next = this.qName === 'high' ? 'medium' : 'low'; f.low = 0;
      this.setQuality(next); toast(`Frame rate was low (${Math.round(fps)} fps) — rendering quality lowered to ${next}.`, 'info');
    }
  }
}
function proceduralGround() {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d');
  c.fillStyle = '#56603f'; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = Math.random() * 6 + 1, v = Math.random();
    c.fillStyle = v < .5 ? `rgba(70,84,48,${.25 + v * .3})` : v < .8 ? `rgba(110,104,70,${.18})` : `rgba(40,52,32,.25)`;
    c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ============================================================
   Backend API — imported from /js/api.js
   Tokens live in sessionStorage['aeolusSession'] with single-flight
   refresh token rotation (30m access, 7d refresh).
   ============================================================ */
const API_BASE = Api.baseUrl;

/* ============================================================
   Saved sites. Signed out (or if the API is unreachable), the store
   holds browser-only sample sites (never auto-created on the backend).
   Signed in, it loads the account's sites from GET /sites and syncs
   changes back to the backend.
   ============================================================ */
const DEFAULT_SITES = [ // offline / signed-out sample sites only; never auto-created on the backend
  { name: 'Kutubdia Coast (study)', lat: 21.8150, lon: 91.8600, radius: 1600, count: 10, model: 'g62', layoutDir: 200 },
  { name: 'Bay of Bengal Offshore (study)', lat: 21.1500, lon: 91.5500, radius: 3000, count: 16, model: 'g62', layoutDir: 200 },
  { name: 'Rangpur Plains (study)', lat: 25.7500, lon: 89.2500, radius: 2000, count: 12, model: 'g45', layoutDir: 200 },
  { name: 'Kuakata Coast (study)', lat: 21.8300, lon: 90.1400, radius: 1800, count: 12, model: 'g45', layoutDir: 200 },
  { name: 'Sonagazi, Feni (study)', lat: 22.8000, lon: 91.3800, radius: 1600, count: 10, model: 'g45', layoutDir: 200 },
];
const SiteSync = (() => {
  const records = new Map(); // local site id -> { remoteId, timer, running, queue }
  let store, demoSites = null, generation = 0; // demoSites is set while account sites are shown
  let mode = 'sample'; // 'sample' | 'loading' | 'live' | 'offline-fallback'

  const record = remoteId => ({ remoteId, timer: null, running: 0, queue: Promise.resolve() });
  const call = async (method, path, body) => {
    const res = await Api.fetch(path, { method, body: body && JSON.stringify(body) });
    if (!res.ok) throw new Error(await Api.errorMessage(res));
    return res.status === 204 ? null : res.json();
  };
  const fields = s => ({ name: s.name.slice(0, 48), lat: s.lat, lon: s.lon, radius: Math.round(s.radius), count: s.count, model: s.model, layoutDir: Math.round(s.layoutDir) % 360 });
  const enqueue = (id, rec, what, task) => {
    rec.running++;
    rec.queue = rec.queue.then(() => Api.signedIn && task())
      .catch(e => {
        console.error(e);
        if (Api.signedIn) toast(`Couldn’t ${what}: ${e.message}`, 'err', 8000);
        store.emit('sites:synced', { siteId: id, remoteId: rec.remoteId, ok: false, error: e });
      })
      .finally(() => { rec.running--; });
  };
  const push = (id, rec) => {
    clearTimeout(rec.timer); rec.timer = null;
    enqueue(id, rec, 'save the site', async () => {
      const s = store.sites.find(x => x.id === id);
      if (!s) return;
      if (!rec.remoteId) {
        const created = await call('POST', '/sites', fields(s));
        rec.remoteId = created.id;
        s.warnings = Array.isArray(created?.warnings) ? created.warnings : [];
      }
      const patched = await call('PATCH', `/sites/${rec.remoteId}`, { ...fields(s), layoutAligned: !!s.layoutAligned, color: s.color });
      s.warnings = Array.isArray(patched?.warnings) ? patched.warnings : [];
      await call('PUT', `/sites/${rec.remoteId}/turbines`, s.turbines.map(({ id, lat, lon, manual }) => ({ id, lat, lon, manual })));
      store.emit('sites:synced', { siteId: id, remoteId: rec.remoteId, ok: true });
      app.schedule('sites');
    });
  };
  const schedule = id => { // sliders fire continuously: save once they settle
    if (!records.has(id)) records.set(id, record(null));
    const rec = records.get(id);
    clearTimeout(rec.timer);
    rec.timer = setTimeout(() => push(id, rec), 600);
  };
  const remove = id => {
    const rec = records.get(id);
    if (!rec) return;
    clearTimeout(rec.timer); rec.timer = null;
    // the record stays until the delete is done, so flush() and the unload warning wait for it
    enqueue(id, rec, 'delete the site', async () => {
      if (rec.remoteId) await call('DELETE', `/sites/${rec.remoteId}`);
      records.delete(id);
    });
  };
  // A saved site (SiteOut) as the store keeps it. In live mode the local id IS the server id.
  const toLocal = ({ id, name, lat, lon, radius, count, model, layoutDir, layoutAligned, color, turbines, layoutInfo, warnings, origin, aiNote, derivedFrom }, i = 0) =>
    ({ id, name, lat, lon, radius, count, model, layoutDir, layoutAligned, color: color || SITE_COLORS[i % SITE_COLORS.length], turbines, layoutInfo, warnings: Array.isArray(warnings) ? warnings : [], origin: origin || 'user', aiNote: aiNote || null, derivedFrom: Array.isArray(derivedFrom) ? derivedFrom : [], isSample: false, wind: { status: 'idle', hour: 0, override: null, data: null } });
  const show = sites => {
    store.selectSite(null);
    store.sites = sites;
    store.emit('sites', { reason: 'load' });
  };
  const load = async () => {
    const turn = ++generation;
    mode = 'loading';
    store.emit('sites', { reason: 'load' });
    toast('Loading your saved sites…');
    try {
      const [classes, saved] = await Promise.all([call('GET', '/turbine-classes'), call('GET', '/sites')]);
      if (turn !== generation) return;
      classes.forEach(c => { MODELS[c.id] = c; });
      const sites = saved.map(toLocal);
      records.clear();
      sites.forEach(s => records.set(s.id, record(s.id)));
      demoSites ||= store.sites;
      mode = 'live';
      show(sites);
      sites.forEach(s => fetchWind(store, s));
    } catch (e) {
      console.error(e);
      if (turn === generation && Api.signedIn) {
        mode = 'offline-fallback';
        store.emit('sites', { reason: 'load' });
        toast(`Couldn’t load your saved sites: ${e.message}. Showing offline sample sites; changes are not saved. Reload to retry.`, 'err', 10000);
      }
    }
  };
  const unload = () => {
    generation++;
    records.forEach(rec => clearTimeout(rec.timer)); records.clear();
    mode = 'sample';
    if (!demoSites) {
      store.emit('sites', { reason: 'load' });
      return;
    }
    const sites = demoSites; demoSites = null;
    show(sites);
  };

  return {
    get mode() { return mode; },
    get isSampleMode() { return mode !== 'live'; },
    getRemoteId(id) { return records.get(id)?.remoteId ?? null; },
    /** Find the local site for a server id (live mode: the same id). */
    findByRemoteId(remoteId) { return store?.sites.find(s => s.id === remoteId || records.get(s.id)?.remoteId === remoteId) || null; },
    /** Show a site the server already saved (made by the AI assistant); nothing is sent back. */
    addRemote(siteOut) {
      if (mode !== 'live' || !siteOut?.id) return null;
      const known = this.findByRemoteId(siteOut.id);
      if (known) return known;
      const s = toLocal(siteOut, store.sites.length);
      records.set(s.id, record(s.id));
      store.sites.push(s);
      store.emit('sites', { siteId: s.id, reason: 'load' });
      fetchWind(store, s);
      return s;
    },
    /** Forget a site the server already deleted (an applied proposal); nothing is sent back. */
    dropRemote(remoteId) {
      const s = this.findByRemoteId(remoteId);
      if (!s) return;
      clearTimeout(records.get(s.id)?.timer); records.delete(s.id);
      const i = store.sites.indexOf(s);
      store.sites.splice(i, 1);
      const wasSelected = store.selSite === s.id;
      if (wasSelected) { store.selSite = null; store.selTurbine = null; }
      store.emit('sites', { siteId: s.id, reason: 'load' });
      if (wasSelected) store.selectSite(store.sites[Math.max(0, i - 1)]?.id ?? null);
    },
    isPending(id) { const r = records.get(id); return !!(r && (r.timer || r.running > 0)); },
    start(appStore) {
      store = appStore;
      store.on('sites', ({ siteId, reason }) => {
        if (!demoSites || reason === 'load') return;
        if (reason === 'remove') remove(siteId); else schedule(siteId);
      });
      store.on('turbine:moved', ({ siteId, final }) => { if (demoSites && final) schedule(siteId); });
      Api.onChange((signedIn, expired) => {
        if (signedIn) { load(); return; }
        unload();
        if (expired) toast('Your session has expired. Sign in again in Settings.', 'warn', 8000);
      });
      addEventListener('beforeunload', e => { if ([...records.values()].some(r => r.timer || r.running)) e.preventDefault(); });
      if (Api.signedIn) load();
    },
    async flush() { // send waiting changes now (used before signing out)
      records.forEach((rec, id) => { if (rec.timer) push(id, rec); });
      await Promise.all([...records.values()].map(rec => rec.queue));
    },
  };
})();

/* ============================================================
   AEOLUS Assistant — two modes.
   Signed out: built-in planning guide (rule-based, runs in the
   browser). It answers questions about inputs, radius, turbine
   count and capacity using the SAME layout generator and site data
   the map and 3D view use.
   Signed in: messages go to POST /chat/stream and the reply is streamed over SSE.
   The server keeps no history and sees no site data.
   ============================================================ */
const Assistant = (() => {
  let showReport = () => {};
  const STD = [4, 7], TIGHT = [3, 5];
  const selectedSiteIds = new Set();
  let contextEdited = false;

  function fitAtSpacing(site, radius, spacing) {
    // count positions on a grid with exactly this spacing (mirrors generateLayout's grid)
    const D = MODELS[site.model].D, Rin = Math.max(radius - 0.6 * D, D * 0.5), su = spacing[0] * D, sv = spacing[1] * D;
    let n = 0; const nv = Math.ceil(Rin / sv), nu = Math.ceil(Rin / su) + 1;
    for (let j = -nv; j <= nv; j++) { const off = (j & 1) ? su / 2 : 0; for (let i = -nu; i <= nu; i++) { const u = i * su + off, v = j * sv; if (u * u + v * v <= Rin * Rin) n++; } }
    return n;
  }
  function radiusFor(site, N, spacing) {
    let lo = 200, hi = 15000;
    if (fitAtSpacing(site, hi, spacing) < N) return null;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; fitAtSpacing(site, m, spacing) >= N ? hi = m : lo = m; }
    return Math.ceil(hi / 50) * 50;
  }
  const km = m => `${(m / 1000).toFixed(2)} km`;
  const area = r => (Math.PI * (r / 1000) ** 2).toFixed(1);
  const nums = q => [...q.matchAll(/(\d+(?:\.\d+)?)\s*(mw|km|m\b|turbines?|units?)?/gi)].map(m => ({ v: parseFloat(m[1]), u: (m[2] || '').toLowerCase() }));
  const kw = (q, x) => x.length <= 4 ? new RegExp(`(^|[^a-z])${x}([^a-z]|$)`).test(q) : q.includes(x); // short words match whole words only
  const has = (q, ...w) => w.some(x => kw(q, x));

  function siteLine(s) {
    const m = MODELS[s.model];
    return `**${s.name}** — ${s.lat.toFixed(4)}°, ${s.lon.toFixed(4)}° · radius ${km(s.radius)} · ${s.turbines.length} × ${m.name} (${fmt(s.turbines.length * m.rated / 1000, 1)} MW)`;
  }

  /* ---------- intents ---------- */
  function radiusAnswer(s, N) {
    const m = MODELS[s.model], rStd = radiusFor(s, N, STD), rTight = radiusFor(s, N, TIGHT);
    if (!rStd) return { text: `${N} turbines is beyond what one site in AEOLUS can hold (max radius 6 km). Split it into two or more sites.` };
    const capped = Math.min(rStd, 6000);
    return {
      text: `For **${N} × ${m.name}** (rotor ${m.D} m):\n• **Recommended radius: ${km(rStd)}** (${area(rStd)} km²) — standard spacing 4D crosswind × 7D downwind (${4 * m.D} m × ${7 * m.D} m), lower wake losses.\n• Minimum: ${km(rTight)} (${area(rTight)} km²) — tight 3D × 5D spacing, higher wake losses.\n• Capacity: ${fmt(N * m.rated / 1000, 1)} MW.${rStd > 6000 ? '\nThe recommended radius is above the 6 km slider limit — consider a larger turbine class or two sites.' : ''}`,
      actions: s ? [{ label: `Apply ${km(capped)} · ${N} turbines`, run: () => { store.updateSite(s.id, { radius: capped, count: N }); UI.config(false); } }] : [],
    };
  }
  function fitAnswer(s, r) {
    const m = MODELS[s.model];
    const nStd = fitAtSpacing(s, r, STD), nTight = fitAtSpacing(s, r, TIGHT);
    return {
      text: `A **${km(r)}** radius (${area(r)} km²) with ${m.name}:\n• **${nStd} turbines** at standard 4D × 7D spacing → ${fmt(nStd * m.rated / 1000, 1)} MW\n• up to ${nTight} at tight 3D × 5D spacing → ${fmt(nTight * m.rated / 1000, 1)} MW`,
      actions: [{ label: `Use ${nStd} turbines`, run: () => { store.updateSite(s.id, { radius: r, count: Math.max(1, Math.min(80, nStd)) }); UI.config(false); } }],
    };
  }
  function mwAnswer(s, mw) {
    const lines = Object.values(MODELS).map(m => { const N = Math.ceil(mw * 1000 / m.rated), r = radiusFor({ ...s, model: m.id }, N, STD); return `• ${m.name}: **${N} turbines**, radius ≈ ${r ? km(r) : '>15 km'}`; });
    const m = MODELS[s.model], N = Math.ceil(mw * 1000 / m.rated), r = radiusFor(s, N, STD);
    return {
      text: `To reach **${mw} MW** installed (standard spacing):\n${lines.join('\n')}\nInstalled capacity is not annual output — check the 48 h capacity factor in the Site overview.`,
      actions: r && r <= 6000 && N <= 80 ? [{ label: `Apply to ${s.name}: ${N} × ${m.name}, ${km(r)}`, run: () => { store.updateSite(s.id, { radius: r, count: N }); UI.config(false); } }] : [],
    };
  }

  /* ---------- wind direction + coordinates + turbine count -> layout & capacity ----------
     All numbers come from the layout generator and MODELS below, never from the LLM.
     Direction = where the wind blows FROM (270° = westerly), same as layoutDir. */
  const POINT_KEYS = ['north', 'northnortheast', 'northeast', 'eastnortheast', 'east', 'eastsoutheast', 'southeast', 'southsoutheast', 'south', 'southsouthwest', 'southwest', 'westsouthwest', 'west', 'westnorthwest', 'northwest', 'northnorthwest'];
  const POINT_WORD = new RegExp('\\b(' + POINT_KEYS.filter(n => n.length > 5).sort((a, b) => b.length - a.length)
    .map(n => n.replace(/(north|south|east|west)(?=north|south|east|west)/g, '$1[-\\s]?')).join('|') + ')(?:erly|ern)?\\b');
  const POINT_ABBR = /\b(nne|ene|ese|sse|ssw|wsw|wnw|nnw|ne|se|sw|nw)\b/;
  const POINT_CTX = /\b(?:from|direction|dir|wind|facing|bearing)\s+(?:the\s+)?(north|south|east|west|n|s|e|w)\b/;
  const POINT_ERLY = /\b(north|south|east|west)erly\b/;
  const pointDeg = k => { // "sw", "s", "southwest", "south-west" -> degrees the wind blows from
    const key = k.replace(/[-\s]/g, '').toLowerCase();
    let i = COMPASS16.findIndex(c => c.toLowerCase() === key); if (i < 0) i = POINT_KEYS.indexOf(key);
    return i < 0 ? null : i * 22.5;
  };
  const LAYOUT_MAX = 6000, LAYOUT_MIN = 500;   // site radius slider limits
  let draft = null;                            // values collected while asking for the missing ones

  function parseLayoutQuery(raw) {
    let q = ' ' + raw.toLowerCase().replace(/[º˚]/g, '°').replace(/\s+/g, ' ') + ' ';
    const f = {}, num = parseFloat;
    const cut = (re, fn) => { const m = re.exec(q); if (!m) return false; fn(m); q = q.slice(0, m.index) + ' ' + q.slice(m.index + m[0].length); return true; };
    q = q.replace(/\blat(?:itude)?\s*(?:\/|,|&|and)\s*lon(?:g|gitude)?\b/g, ' coordinates ');
    cut(/\b(3\.6|4\.5|6\.2)\s*-?\s*mw\b/, m => { f.model = { '3.6': 'g36', '4.5': 'g45', '6.2': 'g62' }[m[1]]; });
    cut(/(\d+(?:\.\d+)?)\s*(?:x\s*)?(?:turbines?|wtgs?|units?)\b/, m => { f.count = num(m[1]); })
      || cut(/\b(?:turbines?|turbine count|count)\s*(?:of|is|=|:)\s*(\d+(?:\.\d+)?)\b/, m => { f.count = num(m[1]); });
    cut(/(\d+(?:\.\d+)?)\s*°?\s*([ns])\b/, m => { f.lat = (m[2] === 's' ? -1 : 1) * num(m[1]); });
    cut(/(\d+(?:\.\d+)?)\s*°?\s*([ew])\b/, m => { f.lon = (m[2] === 'w' ? -1 : 1) * num(m[1]); });
    cut(/\blat(?:itude)?\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?)/, m => { f.lat ??= num(m[1]); });
    cut(/\b(?:lon(?:gitude)?|lng)\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?)/, m => { f.lon ??= num(m[1]); });
    if (f.lat == null && f.lon == null) cut(/(-?\d+\.\d+)\s*°?\s*[,;\/\s]\s*(-?\d+\.\d+)\s*°?/, m => { f.lat = num(m[1]); f.lon = num(m[2]); });
    if (!cut(/(-?\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?\b)/, m => { f.dir = num(m[1]); })
      && !cut(/\b(?:direction|dir|bearing|azimuth|from|facing)\s*(?:of|is|=|:|at)?\s*(-?\d+(?:\.\d+)?)\b/, m => { f.dir = num(m[1]); })) {
      for (const re of [POINT_WORD, POINT_ABBR, POINT_CTX, POINT_ERLY]) if (cut(re, m => { f.dir = pointDeg(m[1]); })) break;
    }
    return f;
  }

  function checkLayoutFields(f) {
    const err = [], R = REGION;
    if (f.dir != null && !(f.dir >= 0 && f.dir <= 360)) { err.push(`Wind direction must be 0–360° (the direction the wind blows from), not ${f.dir}.`); delete f.dir; }
    if (f.lat >= R.west && f.lat <= R.east && f.lon >= R.south && f.lon <= R.north) { err.push('Latitude and longitude look swapped. Give latitude first (about 15.5–23), then longitude (about 89–93).'); delete f.lat; delete f.lon; }
    if (f.lat != null && !(f.lat >= R.south && f.lat <= R.north)) { err.push(`Latitude ${f.lat} is outside the study region (${R.south}–${R.north}°N).`); delete f.lat; }
    if (f.lon != null && !(f.lon >= R.west && f.lon <= R.east)) { err.push(`Longitude ${f.lon} is outside the study region (${R.west}–${R.east}°E).`); delete f.lon; }
    if (f.count != null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= 80)) { err.push(`Turbine count must be a whole number from 1 to 80, not ${f.count}.`); delete f.count; }
    return err;
  }

  function layoutIntent(raw) {
    const f = parseLayoutQuery(raw);
    const have = [f.dir != null, f.lat != null || f.lon != null, f.count != null].filter(Boolean).length;
    const question = /\?|^\s*(what|why|how|which|explain|can|could|is|are|does|do)\b/i.test(raw);
    if (question && have < 2) { draft = null; return null; }   // a plain question is not a layout request
    // "performance at 21.5, 91.0 with 12 turbines" asks about wind/output; a layout request always has a direction
    if (f.dir == null && /\b(speed|performance|capacity factor|cf|output|production|energy|power)\b/i.test(raw)) { draft = null; return null; }
    if (!draft) {
      // one value alone starts a request only as a short statement, or when the message says "layout"/"calculate"
      const wantsLayout = /\b(layout|lay out|calculate|compute|design)\b/i.test(raw) || raw.trim().split(/\s+/).length <= 6;
      if (have < 2 && !(have === 1 && wantsLayout)) return null;
    } else if (!have && !f.model) {
      // a bare reply ("12", "270", "SW") fills the one value still missing
      const missing = ['dir', 'lat', 'lon', 'count'].filter(k => draft[k] == null);
      const bare = raw.trim().toLowerCase(), n = /^-?\d+(?:\.\d+)?$/.test(bare) ? parseFloat(bare) : null;
      const pt = pointDeg(bare);
      if (missing.length === 1 && (n != null || (missing[0] === 'dir' && pt != null))) f[missing[0]] = n ?? pt;
      else { draft = null; return null; }
    }
    const all = { ...draft };
    for (const k of Object.keys(f)) if (f[k] != null) all[k] = f[k];
    const errors = checkLayoutFields(all);
    draft = all;
    const need = [];
    if (all.dir == null) need.push('**wind direction** (where the wind blows from, e.g. 270° or SW)');
    if (all.lat == null && all.lon == null) need.push(`**latitude and longitude** (inside ${REGION.south}–${REGION.north}°N, ${REGION.west}–${REGION.east}°E, e.g. 21.815, 91.86)`);
    else if (all.lat == null) need.push('**latitude**');
    else if (all.lon == null) need.push('**longitude**');
    if (all.count == null) need.push('**turbine count** (1–80)');
    if (need.length) {
      const got = [all.dir != null && `wind from ${Math.round(all.dir) % 360}° ${compassName(all.dir)}`, all.lat != null && `lat ${all.lat}`, all.lon != null && `lon ${all.lon}`, all.count != null && `${all.count} turbines`].filter(Boolean);
      return { text: `${errors.length ? errors.join('\n') + '\n' : ''}${got.length ? `Got so far: ${got.join(', ')}.\n` : ''}I still need: ${need.join('; ')}.\nExample: “wind from 270°, 21.815, 91.86, 12 turbines”.` };
    }
    draft = null;
    return { ...layoutAnswer(all), computed: true };
  }

  function layoutAnswer(f) {
    const { lat, lon, count: N } = f, dir = Math.round(f.dir) % 360, axis = (dir + 90) % 360;
    const probe = (model, radius) => { const s = { lat, lon, radius, count: N, model, layoutDir: dir, turbines: [], layoutInfo: null }; generateLayout(s, false); return s; };
    const results = Object.values(MODELS).map(m => {
      // smallest radius (50 m steps) where the standard spacing really fits all N turbines in the generated layout
      let r = radiusFor({ model: m.id }, N, STD);
      if (r != null) { r = Math.max(r, LAYOUT_MIN); while (r <= 15000) { const p = probe(m.id, r); if (p.layoutInfo.spacing[0] === STD[0] && p.layoutInfo.spacing[1] === STD[1] && p.layoutInfo.placed >= N) break; r += 50; } if (r > 15000) r = null; }
      const applied = r == null ? LAYOUT_MAX : Math.min(Math.max(r, LAYOUT_MIN), LAYOUT_MAX);
      const p = probe(m.id, applied);
      return { m, r, applied, p, mw: N * m.rated / 1000 };
    });
    const chosen = results.find(x => x.m.id === (f.model || 'g45'));
    const lines = results.map(({ m, r, applied, p, mw }) => {
      const [a, b] = p.layoutInfo.spacing;
      const rad = r == null ? 'more than 15 km needed' : r > LAYOUT_MAX ? `needs ${km(r)} for 4D × 7D, above the 6 km site limit; at 6.00 km the spacing tightens` : `radius **${km(r)}** (${area(r)} km²)`;
      return `• **${m.name}** (rotor ${m.D} m): **${fmt(mw, 1)} MW** (${N} × ${fmt(m.rated / 1000, 1)}) · spacing ${a}D × ${b}D (${Math.round(a * m.D)} × ${Math.round(b * m.D)} m) · ${rad}${p.layoutInfo.placed < N ? ` · ⚠ only ${p.layoutInfo.placed} fit` : ''}`;
    });
    const sc = store.scene, tw = sc?.waterAt ? chosen.p.turbines.map(t => sc.waterAt(t.lat, t.lon)).filter(v => v !== null) : [];
    const water = tw.length ? `${tw.filter(v => v === false).length} of ${tw.length} turbine positions on land, ${tw.filter(v => v === true).length} in water (${chosen.m.name} layout). This is a surface label, not a suitability check.` : 'not available here until a site exists at this location with the map loaded.';
    const near = store.sites.find(s => Geo.distance(s.lat, s.lon, lat, lon) <= 1000), w = near ? siteWind(near) : { available: false };
    const wind = w.available ? `forecast already loaded for **${near.name}**: ${fmt(w.hub, 1)} m/s at ${MODELS[near.model].H} m hub height, from ${Math.round(w.dir)}° ${compassName(w.dir)} (${w.source === 'manual' ? 'manual override' : 'Open-Meteo, next 48 h'}). Not a long-term resource.` : 'not available (no forecast loaded for this location). No energy figure is given.';
    const text = `**${N} turbines at ${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E**, wind from **${dir}° ${compassName(dir)}**\n• Rows run **${compassName(axis)}–${compassName(axis + 180)}** (${axis}° / ${(axis + 180) % 360}°), crosswind to the wind. Turbines sit along each row, rows are one behind another along the wind.\n${lines.join('\n')}\n• Land/water: ${water}\n• Wind and energy: ${wind}\n_Installed capacity only, not annual energy. Creating the site shows this same layout on the map and in 3D._`;

    const make = x => ({ lat, lon, radius: x.applied, count: N, model: x.m.id, layoutDir: dir });
    const actions = (f.model ? [chosen] : results).map(x => ({
      label: `Create Site ${store.sites.length + 1} · ${x.m.name} · ${km(x.applied)}`,
      run: () => {
        const s = store.addSite({ name: `Site ${store.sites.length + 1}`, ...make(x) }); store.selectSite(s.id);
        toast(`Created ${s.name} at ${lat.toFixed(5)}°, ${lon.toFixed(5)}°`);
      },
    }));
    const sel = store.site();
    if (sel) {
      const x = results.find(y => y.m.id === (f.model || sel.model));
      actions.push({ label: `Update ${sel.name} · ${x.m.name} · ${km(x.applied)}`, run: () => { store.updateSite(sel.id, make(x)); UI.config(false); } });
    }
    return { text, actions };
  }

  /* ---------- questions about wind and performance at a site or coordinate ----------
     Existing sites use the 48 h forecast they already loaded. A bare coordinate fetches the same
     Open-Meteo forecast once (cached 10 min). Everything is computed here, never by the LLM. */
  function forecastStats(d, m) {
    const k = Math.pow(m.H / 100, SHEAR), v = d.s100.map(x => x * k).filter(Number.isFinite);
    if (!v.length) return null;
    return { n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length, min: Math.min(...v), max: Math.max(...v), cf: v.reduce((a, x) => a + powerKW(m, x), 0) / v.length / m.rated };
  }
  const forecastCache = new Map();
  async function fetchForecast(lat, lon) {
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`, hit = forecastCache.get(key);
    if (hit && Date.now() - hit.at < 600000) return hit.data;
    const r = await fetchWithTimeout(PROVIDERS.wind.url(lat, lon), 12000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), T = j.hourly.time.map(x => Date.parse(x + 'Z'));
    let i0 = T.findIndex(t => t > Date.now()) - 1; if (i0 < 0) i0 = 0;
    const sl = a => a.slice(i0, i0 + 48);
    const data = { time: sl(T), s100: sl(j.hourly.wind_speed_100m), d100: sl(j.hourly.wind_direction_100m) };
    forecastCache.set(key, { at: Date.now(), data });
    return data;
  }
  const normName = s => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const NAME_STOP = new Set(['coast', 'plains', 'site', 'study', 'bay', 'of', 'the']);
  function findSitesByName(q) {
    const nq = ` ${normName(q)} `;
    const exact = store.sites.filter(s => nq.includes(` ${normName(s.name)} `));   // "site 1" does not match "site 12"
    if (exact.length) return exact;
    return store.sites.filter(s => normName(s.name).split(' ').some(w => w.length >= 4 && !NAME_STOP.has(w) && nq.includes(` ${w} `)));
  }
  const FOOT = '_Short 48 h Open-Meteo forecast scaled to hub height (shear 0.143), generic power curve, before wake and electrical losses. Not an annual energy estimate._';

  function siteMetrics(s, wantWind, wantPerf) {
    const m = MODELS[s.model], N = s.turbines.length;
    if (s.wind.status === 'loading' || s.wind.status === 'idle') return `**${s.name}**: the forecast is still loading. Ask again in a moment.`;
    const st = s.wind.status === 'ok' ? forecastStats(s.wind.data, m) : null;
    if (!st) return `**${s.name}**: wind data is not available${s.wind.error ? ` (${s.wind.error})` : ''}.`;
    const w = siteWind(s), lines = [`**${s.name}** · ${N} × ${m.name} · forecast from ${fmtUTC(s.wind.data.time[0])}, ${st.n} h`];
    if (wantWind) {
      lines.push(`• Wind at hub height (${m.H} m): mean **${fmt(st.mean, 1)} m/s**, range ${fmt(st.min, 1)}–${fmt(st.max, 1)} m/s${w.available ? `; selected hour ${fmt(w.hub, 1)} m/s from ${Math.round(w.dir)}° ${compassName(w.dir)}${w.source === 'manual' ? ' (manual override)' : ''}` : ''}`);
      const pd = prevailingDir(s); if (pd != null) lines.push(`• Energy-weighted wind direction: ${Math.round(pd)}° ${compassName(pd)}`);
    }
    if (wantPerf) lines.push(`• Gross capacity factor (48 h): **${fmt(st.cf * 100, 1)}%** → mean output ${fmt(st.cf * N * m.rated / 1000, 1)} MW of ${fmt(N * m.rated / 1000, 1)} MW installed`);
    return lines.join('\n');
  }

  async function coordMetrics(lat, lon, f, wantWind, wantPerf) {
    let d;
    try { d = await fetchForecast(lat, lon); }
    catch (e) { return { text: `I couldn’t get the forecast for ${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E (${e.name === 'AbortError' ? 'timed out' : e.message}). Try again in a moment.` }; }
    const lines = [`**Forecast at ${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E** (no site here) · from ${fmtUTC(d.time[0])}, 48 h`];
    if (wantWind) {
      const v = d.s100.filter(Number.isFinite);
      if (v.length) lines.push(`• Wind at 100 m: mean **${fmt(v.reduce((a, b) => a + b, 0) / v.length, 1)} m/s**, range ${fmt(Math.min(...v), 1)}–${fmt(Math.max(...v), 1)} m/s`);
      const pd = prevailingDir({ wind: { data: d } }); if (pd != null) lines.push(`• Energy-weighted wind direction: ${Math.round(pd)}° ${compassName(pd)}`);
    }
    if (wantPerf) for (const m of (f.model ? [MODELS[f.model]] : Object.values(MODELS))) {
      const st = forecastStats(d, m); if (!st) continue;
      lines.push(`• ${m.name}: gross capacity factor **${fmt(st.cf * 100, 1)}%** (hub wind ${fmt(st.mean, 1)} m/s)${f.count ? ` → mean output ${fmt(st.cf * f.count * m.rated / 1000, 1)} MW of ${fmt(f.count * m.rated / 1000, 1)} MW installed` : ''}`);
    }
    return { text: `${lines.join('\n')}\n${FOOT}`, computed: true };
  }

  function siteQueryIntent(raw) {
    const q = raw.toLowerCase();
    const wantWind = /\b(wind|speed|m\/s)\b/.test(q), wantPerf = /\b(performance|capacity factor|cf|output|production|generat\w*|energy|power)\b/.test(q);
    if (!wantWind && !wantPerf) return null;
    const f = parseLayoutQuery(raw);
    let sites = findSitesByName(q);
    if (!sites.length && /\b(all|each|every)\s+sites?\b/.test(q)) sites = store.sites.slice();
    if (!sites.length && /\b(this|selected|current)\s+site\b/.test(q) && store.site()) sites = [store.site()];
    if (!sites.length && (f.lat != null || f.lon != null)) {
      const errs = checkLayoutFields({ lat: f.lat, lon: f.lon });
      if (f.lat == null || f.lon == null) return { text: `I need both latitude and longitude (inside ${REGION.south}–${REGION.north}°N, ${REGION.west}–${REGION.east}°E), e.g. “wind speed at 21.8, 91.86”.` };
      if (errs.length) return { text: errs.join('\n') };
      const near = store.sites.find(s => Geo.distance(s.lat, s.lon, f.lat, f.lon) <= 1000);
      if (!near) return coordMetrics(f.lat, f.lon, f, wantWind, wantPerf);
      sites = [near];
    }
    if (!sites.length) return null;   // no site or coordinate named: leave it to the normal chat
    return { text: `${sites.slice(0, 6).map(s => siteMetrics(s, wantWind, wantPerf)).join('\n\n')}\n${FOOT}`, computed: true };
  }

  const TOPICS = [
    { k: ['input', 'what do i need', 'what i need', 'parameter', 'fields', 'required', 'start', 'how to use', 'how do i use'], a: () => ({ text: `To plan a site you need these inputs:\n1. **Location** — click *Add site* then click the map, or type latitude/longitude (WGS84) in *Site configuration*.\n2. **Site radius** — the circular boundary around the centre (0.5–6 km). Ask me “what radius for 20 turbines?”\n3. **Turbine count** — 1–80. The layout is generated automatically inside the boundary.\n4. **Turbine class** — 3.6, 4.5 or 6.2 MW (sets rotor diameter, hub height and spacing).\n5. **Row orientation** — the wind direction rows face. Use *Align to forecast* once wind data loads.\nWind data is fetched automatically; you can override it manually.` }) },
    { k: ['coordinate', 'latitude', 'longitude', 'lat', 'lon', 'location', 'where'], a: () => ({ text: `Use decimal degrees (WGS84): **latitude** first, e.g. 21.8150, then **longitude**, e.g. 91.8600. The AEOLUS study region is 15.5–23°N, 89–93°E. Type values in *Site configuration*, or use *Pick on map*.` }) },
    { k: ['class', 'model', 'rotor', 'hub', 'which turbine', 'turbine type', 'size'], a: () => ({ text: Object.values(MODELS).map(m => `• **${m.name}** — rotor ${m.D} m, hub ${m.H} m, rated at ${m.vr} m/s, cut-in ${m.vin} m/s`).join('\n') + `\nLarger turbines reach stronger wind at hub height but need more space (spacing scales with rotor diameter). Offshore sites usually use the largest class.` }) },
    { k: ['orientation', 'direction', 'align', 'row'], a: () => ({ text: `*Row orientation* is the wind direction the layout is designed for. Rows run crosswind, with wider spacing (7D) downwind to reduce wakes. Click **Align to forecast** to use the energy-weighted direction of the next 48 h. This is a short forecast, not long-term climate — a real project uses at least a year of measurements.` }) },
    { k: ['wind', 'forecast', 'speed', 'override', 'hour'], siteRequired: true, a: s => { const w = siteWind(s); return { text: `${w.available ? `Current selection: **${fmt(w.hub, 1)} m/s at hub height**, from ${Math.round(w.dir)}° ${compassName(w.dir)} (${w.source === 'manual' ? 'manual override' : 'Open-Meteo forecast'}).\n` : 'Wind data is not loaded for this site yet.\n'}Wind comes from Open-Meteo's 100 m forecast, scaled to hub height with a 0.143 shear exponent. Use the *Forecast hour* slider to step through 48 h, or switch on *Manual wind override* to test any speed and direction.` }; } },
    { k: ['offshore', 'onshore', 'coastal', 'water', 'sea', 'land'], siteRequired: true, a: s => { const sc = store.scene.siteId === s.id ? store.scene : null, c = sc ? classifySite(s, sc.waterAt) : null; return { text: `${c ? `**${s.name}** is classified **${c.type}**: ${c.nLand} turbines on land, ${c.nWater} in water.\n` : ''}AEOLUS marks each site Onshore, Coastal or Offshore using a land/water map. Turbines in water get monopile foundations in 3D. No seabed depth data is loaded, so water depth isn't checked. This label is **not** a suitability check.` }; } },
    { k: ['suitable', 'feasib', 'permit', 'allowed', 'legal', 'good place', 'best place'], a: () => ({ text: `AEOLUS does **not** decide whether a site is suitable. Real siting needs: long-term wind measurements, environmental and bird surveys, protected areas (e.g. the Sundarbans), flood and cyclone risk, soil or seabed studies, water depth, shipping and aviation constraints, land rights, grid connection and permits. Use AEOLUS for early screening and visualisation.` }) },
    { k: ['add site', 'add a site', 'how do i add', 'new site', 'create', 'multiple'], a: () => ({ text: `Click **Add site** (left panel), then click the map where the centre should be. You can create as many sites as you like; reopen any site from the *Sites* list. Each site has its own radius, turbine count, class and wind data.` }) },
    { k: ['2d', '3d', 'view', 'camera', 'switch'], a: () => ({ text: `Use **2D / 3D** in the top bar. 2D is the full-screen geographic map; 3D is the full-screen digital twin of the selected site, built from real terrain and imagery. In 3D: use **Orbit** for slow automatic camera rotation, drag to orbit manually, right-drag to pan, scroll to zoom, click the compass to face north, and double-click a turbine to focus it.` }) },
    { k: ['move', 'reposition', 'drag'], a: () => ({ text: `In **2D**, drag a turbine dot. In **3D**, turn on *Move* in the toolbar (or hold Shift) and drag a turbine over the terrain. Both views share the same data. Moved turbines turn amber and keep their ID; *Reset to layout* puts one back.` }) },
    { k: ['spacing', 'wake', 'distance between'], siteRequired: true, a: s => { const st = layoutStats(s), m = MODELS[s.model]; return { text: `Spacing is measured in rotor diameters (D = ${m.D} m). AEOLUS aims for 4D crosswind × 7D downwind and tightens only if needed to fit your count. This site: min ${fmt(st.minNN_D, 1)}D, mean ${fmt(st.meanNN_D, 1)}D. Below about 2.5D, wake losses and turbulence loads get high.` }; } },
    { k: ['capacity factor', 'output', 'energy', 'production', 'generate'], a: () => ({ text: `The *Site overview* shows output at the selected forecast hour and a 48 h gross capacity factor (generic power curve, no wake or electrical losses). It is a short-term indicator, not an annual energy estimate.` }) },
  ];

  function compareSites(sites) {
    const lines = sites.map(s => {
      const m = MODELS[s.model], w = siteWind(s), st = layoutStats(s);
      const wind = w.available ? `${fmt(w.hub, 1)} m/s at hub` : 'not loaded';
      const spacing = Number.isFinite(st.minNN_D) ? `${fmt(st.minNN_D, 1)}D min / ${fmt(st.meanNN_D, 1)}D mean` : 'not available';
      return `• **${s.name}** — ${s.turbines.length} × ${m.name} (${fmt(s.turbines.length * m.rated / 1000, 1)} MW); radius ${km(s.radius)} (${area(s.radius)} km²); wind ${wind}; spacing ${spacing}.`;
    });
    return { text: `**${sites.length} selected sites**\n${lines.join('\n')}\n\nWind values use each site's current forecast hour or manual override. This short forecast is not a long-term suitability assessment.` };
  }

  // Requests only the signed-in AI can carry out (create or choose a site); "how do I add a site?" stays a guide topic.
  const AI_SITE_RE = /\b(?:create|make|build|design|add|choose|find|pick|suggest|recommend|merge)\b.*\b(?:sites?|coordinates?|locations?|wind ?farms?)\b|\bbest\b.*\b(?:sites?|coordinates?|locations?|places?)\b|\bbudget\b/i;
  const HOW_TO_RE = /^\s*(?:how|what|where)\b.*\b(?:do|can|should|to)\b/i;
  const signInAnswer = () => ({
    text: `I can’t do that while you’re signed out: this is the built-in guide, not the AI.\n**Sign in** and I can choose coordinates and create sites, e.g. “create the best site for 60 MW”. To place one yourself, use **Add site** in the Sites panel.`,
    actions: [{ label: 'Sign in', quiet: true, run: () => { $('#settingsMenu').showPopover?.(); $('#loginEmail').focus(); } }],
  });

  function answer(raw, siteIds = null) {
    const layout = layoutIntent(raw) || siteQueryIntent(raw); if (layout) return layout;
    if (AI_SITE_RE.test(raw) && !HOW_TO_RE.test(raw)) return signInAnswer();
    const q = raw.toLowerCase().trim();
    const ids = siteIds ?? (store.site() ? [store.site().id] : []);
    const sites = ids.map(id => store.site(id)).filter(Boolean);
    const generalTopic = TOPICS.find(t => !t.siteRequired && t.k.some(k => kw(q, k)));
    if (generalTopic) return generalTopic.a(sites[0] || null);
    if (has(q, 'hi', 'hello', 'help', 'hey', 'salam')) return greet();
    if (!sites.length) return { text: 'Choose one or more sites with **Choose sites** above the chat. Add new sites with **Add site** in the Sites panel or here.' };
    if (has(q, 'compare', 'comparison', 'versus', 'vs', 'difference', 'differences', 'which site')) {
      return sites.length > 1
        ? compareSites(sites)
        : { text: 'Choose at least two sites with **Choose sites** to compare them.' };
    }
    if (sites.length > 1) {
      const results = sites.map(site => ({ site, result: answerForSite(raw, site) }));
      return {
        text: results.map(({ site, result }) => `**${site.name}**\n${result.text}`).join('\n\n'),
        actions: results.flatMap(({ site, result }) =>
          (result.actions || []).map(action => ({ ...action, label: `${site.name} — ${action.label}` }))
        ),
      };
    }
    return answerForSite(raw, sites[0]);
  }

  function answerForSite(raw, s) {
    const q = raw.toLowerCase().trim();
    const n = nums(q), m = MODELS[s.model];
    const mw = n.find(x => x.u === 'mw');
    const turb = n.find(x => /turbine|unit/.test(x.u)) || (has(q, 'turbine') && n.find(x => !x.u && x.v >= 1 && x.v <= 500 && Number.isInteger(x.v)));
    const dist = n.find(x => x.u === 'km' || x.u === 'm');
    if (mw && has(q, 'mw')) return mwAnswer(s, mw.v);
    if (has(q, 'radius', 'how big', 'area', 'boundary', 'how much space', 'how much land') && turb) return radiusAnswer(s, turb.v);
    if (has(q, 'how many', 'fit', 'max', 'maximum') && dist) return fitAnswer(s, dist.u === 'km' ? dist.v * 1000 : dist.v);
    if (has(q, 'how many', 'fit', 'max', 'maximum') && has(q, 'turbine')) return fitAnswer(s, s.radius);
    if (has(q, 'radius', 'boundary')) {
      if (has(q, 'what is radius', 'what is the radius', 'what does radius', 'meaning', 'mean', 'explain')) return { text: `The **site radius** is the distance from the site centre to its circular boundary. All generated turbines are placed inside it (keeping 0.6 rotor diameters clear of the edge). Bigger radius = more room and wider spacing; area = π × r². Current: ${km(s.radius)} (${area(s.radius)} km²).` };
      const r = radiusAnswer(s, s.count);
      r.text = `Your current radius is **${km(s.radius)}** (${area(s.radius)} km²) for ${s.count} turbines.\n` + r.text;
      return r;
    }
    for (const t of TOPICS) if (t.k.some(k => kw(q, k))) return t.a(s);
    if (has(q, 'this site', 'summary', 'summarise', 'summarize', 'status', 'current', 'selected site')) {
      const w = siteWind(s), st = layoutStats(s), sc = store.scene.siteId === s.id ? store.scene : null, c = sc ? classifySite(s, sc.waterAt) : null;
      return { text: `${siteLine(s)}\n• Type: ${c ? c.type : 'classifying…'}\n• Spacing: min ${fmt(st.minNN_D, 1)}D / mean ${fmt(st.meanNN_D, 1)}D${st.minNN_D < 2.5 ? ' ⚠ tight' : ''}\n• Wind: ${w.available ? `${fmt(w.hub, 1)} m/s at hub, ${turbineState(m, w.hub)}` : 'not loaded'}${s.layoutInfo.placed < s.layoutInfo.requested ? `\n⚠ Only ${s.layoutInfo.placed}/${s.layoutInfo.requested} turbines fit — increase the radius.` : ''}` };
    }
    if (turb) return radiusAnswer(s, turb.v);
    if (has(q, 'hi', 'hello', 'help', 'hey', 'salam')) return greet();
    return { text: `I can help with site inputs and sizing. Try one of these:`, chips: CHIPS };
  }

  const CHIPS = ['What inputs do I need?', 'What radius for 20 turbines?', 'How many turbines fit in 2 km?', 'How much space for 100 MW?', 'Is this site offshore?', 'Summarise this site'];
  const greet = () => {
    const chips = selectedSiteIds.size > 1
      ? ['Compare selected sites', 'Summarise selected sites', 'What is the wind at each site?']
      : selectedSiteIds.size === 1
        ? CHIPS
        : ['What inputs do I need?', 'How do I add a site?', 'What turbine classes are available?'];
    return { text: `Hi, I'm the AEOLUS planning assistant. Ask me about site radius, turbine count, turbine class, wind data, or what to enter. I use the same layout rules as the map, so my numbers match what you'll see.\n_Built-in guide — sign in to use the AI, which can also create sites for you._`, chips };
  };
  let syncActive = () => {};
  let signedInHandler = null;

  /* ---------- UI ---------- */
  const fmtText = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/_(.+?)_/g, '<span class="ai-muted">$1</span>').replace(/\n/g, '<br>');
  function mount({ onOpen, onClose }) {
    const fab = document.createElement('button'); fab.className = 'ai-fab'; fab.id = 'aiFab'; fab.title = 'AEOLUS assistant'; fab.setAttribute('aria-label', 'Open AEOLUS assistant');
    fab.setAttribute('aria-controls', 'assistantSec'); fab.setAttribute('aria-expanded', 'false');
    fab.innerHTML = `<img class="ai-logo" src="/Resources/aeolus-mark.svg" alt="" aria-hidden="true">`;
    document.body.append(fab);
    const log = $('#aiLog');
    const siteChips = $('#aiSiteChips'), sitePicker = $('#aiSitePicker');
    const renderSiteContext = rebuildPicker => {
      for (const id of selectedSiteIds) if (!store.site(id)) selectedSiteIds.delete(id);
      const selected = store.sites.filter(site => selectedSiteIds.has(site.id));
      $('#aiSiteCount').textContent = `${selected.length} selected`;
      siteChips.innerHTML = selected.length
        ? selected.map(site => `<span class="ai-site-chip"><span>${esc(site.name)}</span><button type="button" data-remove-site="${esc(site.id)}" aria-label="Remove ${esc(site.name)} from chat sites">×</button></span>`).join('')
        : `<span class="ai-context-empty">${store.sites.length ? 'No sites selected. Choose one or more sites to add them to chat.' : 'No sites yet. Add one with the Sites panel or the Add site button.'}</span>`;
      siteChips.querySelectorAll('[data-remove-site]').forEach(button => {
        button.onclick = () => {
          selectedSiteIds.delete(button.dataset.removeSite);
          contextEdited = true;
          renderSiteContext(true);
          $('#aiSitePickerToggle').focus();
        };
      });
      if (!rebuildPicker) return;
      sitePicker.innerHTML = store.sites.length
        ? store.sites.map(site => `<label class="ai-site-option"><input type="checkbox" data-site-id="${esc(site.id)}" ${selectedSiteIds.has(site.id) ? 'checked' : ''}><span>${esc(site.name)}<small>${site.lat.toFixed(4)}, ${site.lon.toFixed(4)} · ${site.turbines.length} turbines</small></span></label>`).join('')
        : '<div class="ai-context-empty">No sites available yet.</div>';
      sitePicker.querySelectorAll('input[data-site-id]').forEach(input => {
        input.onchange = () => {
          if (input.checked) selectedSiteIds.add(input.dataset.siteId);
          else selectedSiteIds.delete(input.dataset.siteId);
          contextEdited = true;
          renderSiteContext(false);
        };
      });
    };
    if (store.site()) selectedSiteIds.add(store.site().id);
    renderSiteContext(true);
    store.on('sites', ({ siteId, reason }) => {
      if (reason === 'add') { selectedSiteIds.add(siteId); contextEdited = true; }
      if (reason === 'remove') { selectedSiteIds.delete(siteId); contextEdited = true; }
      renderSiteContext(true);
    });
    $('#aiSitePickerToggle').onclick = () => {
      const open = sitePicker.hidden;
      sitePicker.hidden = !open;
      $('#aiSitePickerToggle').setAttribute('aria-expanded', String(open));
      $('#aiSitePickerToggle').textContent = open ? 'Done' : 'Choose sites';
      if (open) sitePicker.querySelector('input')?.focus();
    };
    $('#aiCreateSite').onclick = () => $('#addSite').click();
    const appendExtras = (el, res) => {
      if (!el?.isConnected) return;
      if (res.actions?.length) { const r = document.createElement('div'); r.className = 'ai-acts'; res.actions.forEach(a => { const b = document.createElement('button'); b.className = 'btn sm'; b.innerHTML = '<i data-lucide="check"></i>'; b.append(document.createTextNode(a.label)); b.onclick = () => { a.run(); if (a.quiet) return; b.disabled = true; add('bot', { text: 'Applied — the map and 3D view are updating.' }); }; r.appendChild(b); }); el.appendChild(r); }
      if (res.chips?.length) { const r = document.createElement('div'); r.className = 'ai-chips'; res.chips.forEach(c => { const b = document.createElement('button'); b.textContent = c; b.onclick = () => ask(c); r.appendChild(b); }); el.appendChild(r); }
    };
    const add = (who, res) => {
      const el = document.createElement('div'); el.className = 'ai-msg ' + who;
      el.innerHTML = `<div class="ai-bubble">${who === 'user' ? esc(res) : fmtText(res.text)}</div>`;
      if (who === 'bot') appendExtras(el, res);
      log.appendChild(el); log.scrollTop = log.scrollHeight; icons();
    };

    /* ---------- AI chat (signed in) ---------- */
    // Replies are Markdown with LaTeX: \[…\] and $$…$$ (display), \(…\) (inline). Single $ is left as text.
    // Math is cut out by Markdown extensions (otherwise Markdown eats the backslashes) and typeset after sanitizing.
    const mathExtension = (level, pattern) => ({
      name: `${level}Math`, level,
      start: src => src.match(/\\\[|\\\(|\$\$/)?.index,
      tokenizer(src) {
        const m = pattern.exec(src);
        if (m) return { type: `${level}Math`, raw: m[0], tex: m[1] ?? m[2] ?? m[3], display: m[3] === undefined };
      },
      renderer: t => `<span class="ai-math" data-display="${t.display}">${esc(t.tex)}</span>`,
    });
    window.marked?.use({ breaks: true, extensions: [
      mathExtension('block', /^ {0,3}(?:\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$)[ \t]*(?:\n|$)/),
      mathExtension('inline', /^(?:\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\))/),
    ] });
    const renderReply = (el, text) => {
      if (!window.marked || !window.DOMPurify) { // libraries blocked or offline: show plain text
        el.style.whiteSpace = 'pre-wrap';
        el.textContent = text;
        return;
      }
      el.innerHTML = DOMPurify.sanitize(marked.parse(text), { FORBID_TAGS: ['img', 'style', 'form', 'input'] });
      el.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
      if (window.katex) el.querySelectorAll('.ai-math').forEach(m =>
        katex.render(m.textContent, m, { displayMode: m.dataset.display === 'true', throwOnError: false }));
    };
    const MAX_MESSAGES = 50, MAX_CHARS = 8000; // backend limits
    const STREAM_CHAR_MS = 14; // base typing pace (ms per character)
    const STREAM_ACCEL_DIVISOR = 150; // chars per tick = 1 + floor(queueLength / 150)
    const STREAM_MAX_DISPLAY_MS = 12000; // hard cap so full reply displays within ~12 s
    const STREAM_RENDER_MS = 50; // throttle Markdown/KaTeX re-renders while draining
    const LOCAL_THINK_MIN_MS = 600; // min thinking delay for local answers (ms)
    const LOCAL_THINK_MAX_MS = 1600; // max base thinking delay for local answers (ms)
    const LOCAL_THINK_CAP_MS = 2000; // hard cap including length adjustment (ms)
    let busy = null; // busy = AbortController of the reply in progress
    const chatHistory = []; // the server stores nothing, so every request carries the conversation
    const input = $('#aiIn'), sendButton = $('#aiSendBtn'), stopButton = $('#aiStopBtn');
    stopButton.onclick = () => { if (signedInHandler?.isBusy?.()) signedInHandler.abort?.(); else busy?.abort(); };
    const renderMode = () => { // signed in: AI chat; signed out: built-in guide
      const signedIn = Api.signedIn;
      $('#aiSubtitle').textContent = signedIn ? 'AI chat' : 'Site inputs, radius & sizing';
      $('#aiContext').hidden = signedIn;
      input.placeholder = signedIn ? 'Ask the AI assistant…' : 'Ask e.g. “what radius for 15 turbines?”';
      input.maxLength = signedIn ? MAX_CHARS : 300;
      signedInHandler?.renderMode?.(signedIn);
    };
    const welcome = () => {
      if (Api.signedIn && signedInHandler?.renderWelcome) { signedInHandler.renderWelcome(); return; }
      add('bot', Api.signedIn ? { text: 'Hi, I’m the AEOLUS AI assistant. Ask me about wind energy, turbines or site selection. I can also work out a layout (give wind direction, lat/lon and turbine count) and answer wind speed or performance for a site or coordinate, e.g. “wind speed at Kutubdia Coast”.' } : greet());
    };
    const waitAbortable = (ms, signal) => new Promise(resolve => {
      if (ms <= 0 || signal.aborted) { resolve(); return; }
      const done = () => { clearTimeout(t); signal.removeEventListener('abort', done); resolve(); };
      const t = setTimeout(done, ms);
      signal.addEventListener('abort', done, { once: true });
    });
    const raceAbort = (promise, signal) => new Promise((resolve, reject) => {
      if (signal.aborted) { resolve(null); return; }
      const onAbort = () => resolve(null);
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        val => { signal.removeEventListener('abort', onAbort); resolve(val); },
        err => { signal.removeEventListener('abort', onAbort); reject(err); },
      );
    });
    const setStreamingUi = active => {
      input.disabled = active;
      sendButton.disabled = active;
      stopButton.hidden = !active;
    };
    const startTurn = userText => {
      const controller = busy = new AbortController();
      setStreamingUi(true);
      add('user', userText);
      const userEl = log.lastElementChild;
      add('bot', { text: '' });
      const botEl = log.lastElementChild, bubble = botEl.firstElementChild;
      return { controller, userEl, botEl, bubble };
    };
    const finishTurn = controller => {
      if (busy === controller) {
        const returnFocus = document.activeElement === stopButton || document.activeElement === document.body;
        busy = null;
        setStreamingUi(false);
        if (returnFocus && !$('#assistantSec').hidden) input.focus();
      }
    };
    const presentReply = async (bubble, textSource, controller) => {
      bubble.classList.add('llm', 'is-thinking');
      bubble.setAttribute('aria-busy', 'true');
      bubble.innerHTML = '<span class="ai-thinking">Thinking<span class="ai-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></span>';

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
      let sourceError = '';
      let streamFinished = false;
      let aborted = false;
      let cancelled = false;

      const queue = [];
      let queueHead = 0;
      let paceTimer = null;
      let renderTimer = null;
      let typingStartedAt = 0;
      let lastTickAt = 0;
      let lastRenderAt = 0;
      let resolveDrain = null;
      const drainPromise = new Promise(resolve => { resolveDrain = resolve; });

      const queuedCount = () => queue.length - queueHead;
      const clearRenderTimer = () => {
        if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
      };
      const finishDrain = () => {
        if (paceTimer) { clearTimeout(paceTimer); paceTimer = null; }
        resolveDrain?.();
        resolveDrain = null;
      };
      const renderState = (force = false, note = '') => {
        if (!bubble.isConnected) return;
        const body = [reply, note].filter(Boolean).join('\n\n');
        if (!body) return;
        const now = performance.now();
        if (!force && lastRenderAt && now - lastRenderAt < STREAM_RENDER_MS) {
          if (!renderTimer) {
            renderTimer = setTimeout(() => {
              renderTimer = null;
              renderState(true, note);
            }, STREAM_RENDER_MS - (now - lastRenderAt));
          }
          return;
        }
        clearRenderTimer();
        lastRenderAt = now;
        bubble.classList.remove('is-thinking');
        renderReply(bubble, body);
        if (autoScroll) scrollToBottom();
      };
      const showError = msg => {
        clearRenderTimer();
        if (!bubble.isConnected) return;
        bubble.classList.remove('is-thinking');
        bubble.classList.add('is-error');
        if (!reply) bubble.classList.add('is-empty');
        renderReply(bubble, reply ? `${reply}\n\n${msg}` : msg);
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
        if (aborted) { flushQueue(); return; }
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
      const push = chunk => {
        if (!chunk || aborted || cancelled) return;
        if (!hasToken) {
          hasToken = true;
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
        flushQueue();
        if (!bubble.isConnected) return;
        bubble.classList.remove('is-thinking');
        bubble.removeAttribute('aria-busy');
        if (!reply) {
          clearRenderTimer();
          bubble.innerHTML = '<span class="ai-muted">Stopped.</span>';
          if (autoScroll) scrollToBottom();
        }
      };
      controller.signal.addEventListener('abort', onAbort, { once: true });

      try {
        await textSource({
          signal: controller.signal,
          push,
          setError: msg => { sourceError = msg; },
          cancel: () => { cancelled = true; },
        });
        if (cancelled) return { reply: '', aborted: false, cancelled: true, error: '', autoScroll };
        streamFinished = true;
        if (sourceError) {
          flushQueue();
          showError(sourceError);
          return { reply, aborted: false, cancelled: false, error: sourceError, autoScroll };
        }
        if (aborted || controller.signal.aborted) {
          flushQueue();
        } else if (queuedCount() > 0) {
          await drainPromise;
        } else {
          if (reply) renderState(true);
          finishDrain();
        }
        if (!reply && !aborted && !controller.signal.aborted) {
          const emptyMsg = 'The assistant sent an empty reply. Try again.';
          showError(emptyMsg);
          return { reply: '', aborted: false, cancelled: false, error: emptyMsg, autoScroll };
        }
        return { reply, aborted: aborted || controller.signal.aborted, cancelled: false, error: '', autoScroll };
      } catch (e) {
        streamFinished = true;
        flushQueue();
        if (aborted || controller.signal.aborted) {
          return { reply, aborted: true, cancelled: false, error: '', autoScroll };
        }
        console.error(e);
        const msg = e?.friendlyMessage || (reply ? '(The reply was cut off. Try again.)' : 'Can’t reach the AI server. Check that the backend is running.');
        showError(msg);
        return { reply, aborted: false, cancelled: false, error: msg, autoScroll };
      } finally {
        finishDrain();
        clearRenderTimer();
        controller.signal.removeEventListener('abort', onAbort);
        log.removeEventListener('scroll', onLogScroll);
        bubble.removeAttribute('aria-busy');
      }
    };
    const sendAi = async text => {
      const { controller, userEl, botEl, bubble } = startTurn(text);
      const question = { role: 'user', content: text.slice(0, MAX_CHARS) };
      try {
        const outcome = await presentReply(bubble, async ({ signal, push, setError, cancel }) => {
          const res = await Api.fetch('/chat/stream', {
            method: 'POST',
            body: JSON.stringify({ messages: [...chatHistory, question].slice(-MAX_MESSAGES) }),
            signal,
          });
          if (res.status === 401 && !Api.signedIn) {
            // session expired: keep the conversation, give the question back
            userEl.remove(); botEl.remove();
            if (!input.value) input.value = text;
            cancel();
            return;
          }
          if (!res.ok) { setError(await Api.errorMessage(res, 'chat')); return; }
          if (!res.body) { setError('Streaming is not supported by this browser response.'); return; }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';
          let sawDone = false;
          let streamErr = '';

          const processSseBlocks = flushRemainder => {
            const blocks = sseBuffer.split('\n\n');
            sseBuffer = flushRemainder ? '' : (blocks.pop() ?? '');
            for (const block of blocks) {
              if (!block.trim()) continue;
              for (const rawLine of block.split('\n')) {
                const line = rawLine.trimEnd();
                if (!line.startsWith('data:')) continue;
                const payload = line.slice(5).trimStart();
                if (!payload) continue;
                if (payload === '[DONE]') { sawDone = true; return; }
                let evt;
                try { evt = JSON.parse(payload); }
                catch (parseErr) { console.warn('Skipping malformed SSE payload:', payload, parseErr); continue; }
                if (!evt || typeof evt !== 'object') continue;
                if (evt.type === 'thinking') {
                  // Keep the "Thinking…" indicator active without exposing reasoning text.
                } else if (evt.type === 'token') {
                  if (typeof evt.text === 'string' && evt.text) push(evt.text);
                } else if (evt.type === 'error') {
                  streamErr = (typeof evt.text === 'string' && evt.text.trim()) || 'An unexpected error occurred while streaming.';
                  setError(streamErr);
                  return;
                }
              }
            }
          };

          for (;;) {
            const { done, value } = await reader.read();
            const chunk = done ? decoder.decode() : decoder.decode(value, { stream: true });
            if (chunk) sseBuffer += chunk.replace(/\r\n/g, '\n');
            processSseBlocks(false);
            if (sawDone || streamErr) {
              reader.cancel().catch(() => {});
              break;
            }
            if (done) {
              if (sseBuffer.trim()) processSseBlocks(true);
              break;
            }
          }
        }, controller);

        if (!outcome.cancelled && !outcome.error && outcome.reply) {
          chatHistory.push(question, { role: 'assistant', content: outcome.reply.slice(0, MAX_CHARS) });
        }
      } finally {
        finishTurn(controller);
      }
    };
    Api.onChange((signedIn, expired) => {
      renderMode();
      signedInHandler?.onAuthChange?.(signedIn, expired);
      if (expired) return; // keep the conversation for after signing in again
      if (!signedIn) { busy?.abort(); chatHistory.length = 0; input.value = ''; }
      const hasHistory = chatHistory.length > 0 || !!signedInHandler?.hasHistory?.();
      if (!hasHistory) { log.replaceChildren(); welcome(); }
    });
    renderMode();

    // r is a local reply, or a Promise of one while a forecast is being fetched
    const deliver = async (q, r, record) => {
      const { controller, botEl, bubble } = startTurn(q);
      let resolvedRes = null;
      try {
        const outcome = await presentReply(bubble, async ({ signal, push, setError }) => {
          const startedAt = performance.now();
          let res;
          try {
            res = typeof r?.then === 'function' ? await raceAbort(r, signal) : r;
          } catch (err) {
            err.friendlyMessage = 'Sorry, that failed. Try again.';
            throw err;
          }
          if (signal.aborted || !res) return;
          const baseDelay = LOCAL_THINK_MIN_MS + Math.random() * (LOCAL_THINK_MAX_MS - LOCAL_THINK_MIN_MS);
          const lengthBonus = Math.min(400, Math.floor((res.text?.length || 0) / 3));
          const targetDelay = Math.min(LOCAL_THINK_CAP_MS, Math.round(baseDelay + lengthBonus));
          const remainingDelay = Math.max(0, targetDelay - (performance.now() - startedAt));
          if (remainingDelay > 0) await waitAbortable(remainingDelay, signal);
          if (signal.aborted) return;
          resolvedRes = res;
          if (res.text) push(res.text);
          else setError('The assistant sent an empty reply. Try again.');
        }, controller);

        if (!outcome.error && resolvedRes) {
          if (!outcome.aborted) {
            record?.(resolvedRes);
            appendExtras(botEl, resolvedRes);
            icons();
            if (outcome.autoScroll) log.scrollTop = log.scrollHeight;
          } else if (Api.signedIn && resolvedRes.computed && outcome.reply) {
            chatHistory.push({ role: 'user', content: q.slice(0, MAX_CHARS) }, { role: 'assistant', content: outcome.reply.slice(0, MAX_CHARS) });
          }
        }
      } finally {
        finishTurn(controller);
      }
    };
    const ask = q => {
      if (!q.trim() || busy || signedInHandler?.isBusy?.()) return;
      // dashboard commands ("switch to 3D", "show wind map", "select Teknaf") run here, without the AI model
      let cmd = null; try { cmd = app.commands?.run?.(q) || null; } catch (e) { console.error(e); }
      if (cmd) { deliver(q, cmd, res => { if (Api.signedIn) signedInHandler?.remember?.(q, res.text); }); return; }
      if (Api.signedIn) {
        if (signedInHandler?.ask) { signedInHandler.ask(q); return; }
        // layout and site maths run here first (the server can't see sites and its arithmetic is unreliable);
        // the LLM only gets involved for other questions, or to explain these numbers on request
        let r = null; try { r = layoutIntent(q) || siteQueryIntent(q); } catch (e) { console.error(e); }
        if (!r) { sendAi(q); return; }
        deliver(q, r, res => {
          if (!res.computed) return;
          chatHistory.push({ role: 'user', content: q.slice(0, MAX_CHARS) }, { role: 'assistant', content: res.text.slice(0, MAX_CHARS) });
          res.chips = ['Explain these numbers'];
        });
        return;
      }
      let r; try { r = answer(q, [...selectedSiteIds]); } catch (e) { console.error(e); r = { text: 'Sorry, I could not work that out. Try rephrasing, e.g. “radius for 12 turbines”.' }; }
      deliver(q, r);
    };
    $('#aiForm').onsubmit = e => { e.preventDefault(); const q = input.value; if (busy || signedInHandler?.isBusy?.() || !q.trim()) return; input.value = ''; ask(q); };
    showReport = (question, text) => {
      if (busy || signedInHandler?.isBusy?.()) { toast('The assistant is still answering. Try again in a moment.'); return; }
      if (Api.signedIn) chatHistory.push({ role: 'user', content: question }, { role: 'assistant', content: text.slice(0, MAX_CHARS) });
      deliver(question, { text });
    };
    syncActive = (active, focusInput) => {
      fab.classList.toggle('on', active);
      fab.hidden = active;
      fab.setAttribute('aria-expanded', String(active));
      if (active && !contextEdited && !selectedSiteIds.size && store.site()) {
        selectedSiteIds.add(store.site().id);
        renderSiteContext(true);
      }
      if (active && !log.children.length) welcome();
      if (active && focusInput) {
        requestAnimationFrame(() => $('#aiIn').focus({ preventScroll: true })); // the panel may still be sliding open
      }
    };
    fab.onclick = () => fab.classList.contains('on') ? onClose() : onOpen();
    $('#aiClose').onclick = onClose;
    icons();
  }
  return { mount, answer, report: (question, text) => showReport(question, text), setActive: (active, focusInput) => syncActive(active, focusInput), setSignedInHandler: h => { signedInHandler = h; } };
})();

/* ============================================================
   App wiring + panels
   ============================================================ */
const store = new Store();
const app = {
  qualityMode: 'auto', view: 'map', base: 'satellite', map: null, scene: null, pending: new Set(),
  schedule(...parts) { parts.forEach(p => this.pending.add(p)); if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; const p = [...this.pending]; this.pending.clear(); p.forEach(k => UI[k]?.()); }); },
  syncOrbitButton() {
    const button = $('#orbitBtn');
    if (!button) return;
    const available = this.view === '3d' && !!this.scene?.site;
    const active = available && !!this.scene.orbiting;
    button.disabled = !available;
    button.classList.toggle('on', active);
    button.setAttribute('aria-pressed', String(active));
    button.title = available ? `${active ? 'Stop' : 'Start'} automatic camera orbit` : 'Available only in 3D with a selected site';
  },
  setBase(k) {
    this.base = k; this.map?.setBase(k);
    $$('#baseSeg button').forEach(b => b.classList.toggle('on', b.dataset.base === k));
  },
  setView(v) {
    // 'wind' is the 2D map with the Global Wind Atlas layer on top (display only)
    const pane = v === 'wind' ? 'map' : v;
    this.view = v; const st = $('#stage');
    st.classList.remove('mode-map', 'mode-split', 'mode-3d', 'mode-wind'); st.classList.add('mode-' + pane);
    if (v === 'wind') st.classList.add('mode-wind');
    $$('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    if (v !== '3d' && this.scene?.orbiting) this.scene.setOrbit(false);
    this.scene?.setVisible(pane !== 'map');
    this.windMap?.setVisible(v === 'wind');
    this.syncOrbitButton();
    this.map?.setCamera(null, 0, false);
    requestAnimationFrame(() => {
      this.map?.map.resize(); this.scene?.resize();
      if (pane === 'map' && this.map?.ready && !this.map.pick) {
        const s = store.site();
        if (v === 'wind') this.map.fitRegion(true);
        else if (s) this.map.fitSite(s, false);
        else this.map.fitRegion(false);
      }
    });
  },
  setQuality(mode, user) {
    this.qualityMode = mode; const q = mode === 'auto' ? autoQuality() : mode;
    if (!this.scene) return;
    this.scene.setQuality(q);
    if (user && store.site()) this.scene.loadSite(store.site(), { keepCamera: true });
  },
};

const setP = el => { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); };
const MW = kw => (kw / 1000);

const UI = {
  crumb() {
    const s = store.site(), el = $('#crumb');
    if (!s) { el.innerHTML = ''; return; }
    const m = MODELS[s.model];
    el.innerHTML = `<span>Site</span><i data-lucide="chevron-right"></i><b>${esc(s.name)}</b><span class="mono">${s.lat.toFixed(5)}°, ${s.lon.toFixed(5)}°</span><span>·</span><span>${s.turbines.length} × ${m.name}</span>`;
    icons();
  },
  sites() {
    const el = $('#sitesSec');
    const syncMode = SiteSync.mode;
    const modeNote = syncMode === 'loading'
      ? '<div class="site-source-note" role="status">Loading your saved Bangladesh sites…</div>'
      : syncMode === 'offline-fallback'
        ? '<div class="site-source-note is-warn" role="status">Offline sample sites — backend unreachable; edits are not saved.</div>'
        : syncMode === 'sample'
          ? '<div class="site-source-note">Sample sites (signed out) — sign in to load saved sites.</div>'
          : '';
    const items = store.sites.map(s => {
      const m = MODELS[s.model], w = siteWind(s);
      const ws = s.wind.status === 'loading' ? '<span class="badge">wind…</span>' : w.available ? `<span class="mono" style="color:${windCss(w.hub)}">${fmt(w.hub, 1)} m/s</span>` : '<span class="badge warn">no wind</span>';
      return `<div class="site-item ${s.id === store.selSite ? 'on' : ''}" data-site="${s.id}" role="button" tabindex="0">
        <span class="site-dot" style="color:${s.color}"></span>
        <div style="min-width:0"><div class="site-name-row"><div class="site-name">${esc(s.name)}</div>${s.isSample || s.origin === 'seed' ? '<span class="sample-tag">Sample</span>' : ''}${s.origin === 'assistant' ? `<span class="sample-tag ai-tag" title="${esc(s.aiNote || 'Created by the AI assistant')}">AI</span>` : ''}</div><div class="site-meta mono">${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}</div></div>
        <div class="site-right"><div class="mw">${fmt(s.turbines.length * m.rated / 1000, 1)} MW</div><div>${ws}</div></div></div>`;
    }).join('');
    el.innerHTML = `<div class="sec-h"><h3>Sites <span class="count">${store.sites.length}</span></h3><div class="rowb"><button class="btn sm ghost" id="clearSite" aria-label="Clear selected site" title="Clear selected site" ${store.selSite ? '' : 'disabled'}><i data-lucide="x"></i>Clear selection</button><button class="btn sm" id="addSite"><i data-lucide="map-pin-plus"></i>Add site</button></div></div>
      ${modeNote}
      ${store.sites.length ? `<div class="site-list">${items}</div>` : `<div class="empty"><i data-lucide="map-pinned"></i><div>No sites yet.</div><div>Click <b>Add site</b>, then pick a location on the map.</div></div>`}`;
    $$('.site-item', el).forEach(n => { const go = () => store.selectSite(n.dataset.site); n.onclick = go; n.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    $('#clearSite').onclick = () => store.selectSite(null);
    $('#addSite').onclick = () => {
      if (!app.map) { const s = store.addSite({ name: `Site ${store.sites.length + 1}`, lat: 0, lon: 0 }); store.selectSite(s.id); return; }
      const back = app.view === '3d'; if (back) { app.setView('map'); setTimeout(() => app.map.fitRegion(true), 60); }
      app.map.startPick('Click the map to place the new site centre', (lat, lon) => {
        if (back) setTimeout(() => app.setView('3d'), 900);
        const s = store.addSite({ name: `Site ${store.sites.length + 1}`, lat, lon, radius: 1500, count: 10 }); store.selectSite(s.id);
        toast(`Created ${s.name} at ${lat.toFixed(5)}°, ${lon.toFixed(5)}°${inRegion(lat, lon) ? '' : ' — outside the AEOLUS study region; all features still work'}`);
      });
    };
    icons();
    store.emit('ui:sites', { el });
  },
  config(fromSelf) {
    const s = store.site(), el = $('#configSec');
    if (!s) { el.innerHTML = `<div class="sec-h"><h3>Site configuration</h3></div><div class="empty">Select a site to view or edit its configuration.</div>`; return; }
    const m = MODELS[s.model], area = Math.PI * (s.radius / 1000) ** 2;
    if (fromSelf && el.dataset.site === s.id) {
      $('#radVal').textContent = `${(s.radius / 1000).toFixed(2)} km · ${area.toFixed(2)} km²`;
      $('#cntVal').textContent = `${s.turbines.length} · ${fmt(s.turbines.length * m.rated / 1000, 1)} MW`;
      $('#dirVal').textContent = `${Math.round(s.layoutDir)}° ${compassName(s.layoutDir)}`;
      return;
    }
    el.dataset.site = s.id;
    el.innerHTML = `<div class="sec-h"><h3>Site configuration</h3></div>
      <div class="field"><label>Name</label><input class="input" id="fName" value="${esc(s.name)}" maxlength="48"></div>
      <div class="field"><label>Centre coordinates <span class="val">WGS84</span></label>
        <div class="row2"><input class="input mono" id="fLat" type="number" step="0.000001" min="-85" max="85" value="${s.lat.toFixed(6)}" aria-label="Latitude"><input class="input mono" id="fLon" type="number" step="0.000001" min="-180" max="180" value="${s.lon.toFixed(6)}" aria-label="Longitude"></div>
        <div class="rowb" style="margin-top:6px"><button class="btn sm ghost" id="fPick"><i data-lucide="crosshair"></i>Pick on map</button><button class="btn sm ghost" id="fFit"><i data-lucide="scan"></i>Fit site</button></div></div>
      <div class="field"><label>Site radius <span class="val" id="radVal">${(s.radius / 1000).toFixed(2)} km · ${area.toFixed(2)} km²</span></label><input type="range" id="fRad" min="500" max="6000" step="50" value="${s.radius}"></div>
      <div class="field"><label>Turbine count <span class="val" id="cntVal">${s.turbines.length} · ${fmt(s.turbines.length * m.rated / 1000, 1)} MW</span></label><input type="range" id="fCnt" min="1" max="80" step="1" value="${s.count}"></div>
      <div class="field"><label>Turbine direction (wind from) <span class="val" id="dirVal">${Math.round(s.layoutDir)}° ${compassName(s.layoutDir)}</span></label><input type="range" id="fDir" aria-label="Turbine direction (wind from)" min="0" max="359" step="1" value="${Math.round(s.layoutDir)}"><p class="note">Fixed until changed here or aligned to forecast.</p></div>
      <div class="field"><label>Turbine class</label><select class="input" id="fModel">${Object.values(MODELS).map(x => `<option value="${x.id}" ${x.id === s.model ? 'selected' : ''}>${x.name} — D${x.D} m · hub ${x.H} m</option>`).join('')}</select></div>
      <div class="rowb"><button class="btn sm" id="fAlign" title="Preview using the energy-weighted direction of the current 48-hour forecast" ${s.wind.status === 'ok' ? '' : 'disabled'}><i data-lucide="wind"></i>Align to forecast</button><button class="btn sm" id="fRegen"><i data-lucide="refresh-cw"></i>Regenerate</button><button class="btn sm danger" id="fDel"><i data-lucide="trash-2"></i>Delete</button></div>`;
    $$('input[type=range]', el).forEach(setP);
    $('#fName').onchange = e => store.updateSite(s.id, { name: e.target.value.trim() || s.name });
    const relocate = () => {
      const lat = parseFloat($('#fLat').value), lon = parseFloat($('#fLon').value);
      if (!(Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) { toast('Coordinates must be within ±85° latitude and ±180° longitude.', 'warn'); return; }
      store.updateSite(s.id, { lat, lon });
      if (!inRegion(lat, lon)) toast('This location is outside the AEOLUS study region (89–93°E, 15.5–23°N). It is still supported.', 'info');
    };
    $('#fLat').onchange = relocate; $('#fLon').onchange = relocate;
    $('#fPick').onclick = () => { const back = app.view === '3d'; if (back) app.setView('map'); app.map?.startPick(`Click the map to move ${s.name}`, (lat, lon) => { store.updateSite(s.id, { lat, lon }); if (back) setTimeout(() => app.setView('3d'), 900); }); };
    $('#fFit').onclick = () => { app.map?.fitSite(s); app.scene?.preset('reset'); };
    $('#fRad').oninput = e => { setP(e.target); store.updateSite(s.id, { radius: +e.target.value }, 'config'); };
    $('#fCnt').oninput = e => { setP(e.target); store.updateSite(s.id, { count: +e.target.value }, 'config'); };
    $('#fDir').oninput = e => { setP(e.target); store.updateSite(s.id, { layoutDir: +e.target.value, layoutAligned: false }, 'config'); };
    $('#fModel').onchange = e => store.updateSite(s.id, { model: e.target.value });
    $('#fAlign').onclick = () => { const d = prevailingDir(s); if (d == null) return; store.updateSite(s.id, { layoutDir: Math.round(d), layoutAligned: true }); toast(`Preview alignment: rows set to the energy-weighted 48 h forecast direction, ${Math.round(d)}° ${compassName(d)}. A model-based direction is not connected yet.`); };
    $('#fRegen').onclick = () => store.regenerate(s.id);
    $('#fDel').onclick = () => { if (confirm(`Delete ${s.name}? This cannot be undone.`)) store.removeSite(s.id); };
    icons();
  },
  summary() {
    const s = store.site(), el = $('#summaryMain') || $('#summarySec');
    if (!s) { el.innerHTML = `<div class="sec-h"><h3>Site overview</h3></div><div class="empty">Select or create a site to see its analysis.</div>`; return; }
    const m = MODELS[s.model], w = siteWind(s), N = s.turbines.length, cap = N * m.rated;
    const out = w.available ? N * powerKW(m, w.hub) : NaN;
    let cf = NaN;
    if (s.wind.status === 'ok') { const d = s.wind.data, k = Math.pow(m.H / 100, SHEAR); cf = d.s100.reduce((a, v) => a + powerKW(m, v * k), 0) / d.s100.length / m.rated; }
    const ls = layoutStats(s), sc = store.scene.siteId === s.id ? store.scene : null;
    const cls = sc ? classifySite(s, sc.waterAt) : null;
    const er = sc?.elevRange ? `${Math.round(sc.elevRange[0])}–${Math.round(sc.elevRange[1])}<small>m</small>` : sc ? (cls?.type === 'Offshore' ? 'sea level' : '<span style="color:var(--warn)">n/a</span>') : '<div class="skel" style="width:70%;margin-top:6px"></div>';
    const typeCol = cls?.type === 'Offshore' ? '#5aa9e6' : cls?.type === 'Onshore' ? 'var(--ok)' : 'var(--warn)';
    el.innerHTML = `<div class="sec-h"><h3>Site overview</h3><div class="rowb"><span class="badge" style="border-color:${s.color};color:${s.color}"><span class="dot"></span>${esc(s.name)}</span></div></div>
      <div class="metrics">
        <div class="metric"><div class="k">Installed capacity</div><div class="v">${fmt(MW(cap), 1)}<small>MW</small></div><div class="s">${N} × ${m.name}</div></div>
        <div class="metric"><div class="k">Output at selected hour</div><div class="v">${w.available ? fmt(MW(out), 1) : '—'}<small>MW</small></div><div class="s">${w.available ? fmt(out / cap * 100, 0) + '% of capacity' : 'needs wind data'}</div></div>
        <div class="metric"><div class="k">48 h forecast CF</div><div class="v">${Number.isFinite(cf) ? fmt(cf * 100, 0) : '—'}<small>%</small></div><div class="s">gross, no wake losses</div></div>
        <div class="metric"><div class="k">Site area</div><div class="v">${fmt(Math.PI * (s.radius / 1000) ** 2, 2)}<small>km²</small></div><div class="s">radius ${fmt(s.radius / 1000, 2)} km</div></div>
        <div class="metric"><div class="k">Site type</div><div class="v" style="font-size:13px;color:${typeCol}">${cls ? cls.type : '<div class="skel" style="width:70%;margin-top:6px"></div>'}</div><div class="s">${cls ? `${Number.isFinite(cls.waterFrac) ? Math.round(cls.waterFrac * 100) : '—'}% of area is water` : 'classifying…'}</div></div>
        <div class="metric"><div class="k">Turbines on land / water</div><div class="v">${cls ? `${cls.nLand} / ${cls.nWater}` : '—'}</div><div class="s">${cls ? (sc.data.waterSource === 'mask' ? 'Esri land/water map' : 'approx. from DEM') : ''}</div></div>
        <div class="metric"><div class="k">Ground elevation (land)</div><div class="v">${er}</div><div class="s">${sc?.elevRange ? 'AWS Terrain Tiles' : cls?.type === 'Offshore' ? 'no bathymetry data' : 'from 3D terrain'}</div></div>
        <div class="metric"><div class="k">Min / mean spacing</div><div class="v">${fmt(ls.minNN_D, 1)} / ${fmt(ls.meanNN_D, 1)}<small>D</small></div><div class="s" style="${ls.minNN_D < 2.5 ? 'color:var(--warn)' : ''}">${ls.minNN_D < 2.5 ? 'tight — high wake risk' : 'nearest-neighbour'}</div></div>
      </div>`;
  },
  windReadout() {
    const s = store.site(), el = $('#windReadout');
    if (!s) { el.innerHTML = `<div class="sec-h"><h3>Wind conditions</h3></div><div class="empty">Select a site to view its wind conditions.</div>`; return; }
    const w = siteWind(s), st = s.wind.status;
    const head = `<div class="sec-h"><h3>Wind conditions</h3>${w.available ? (w.source === 'manual' ? '<span class="badge warn"><i></i>Manual override</span>' : '<span class="badge ok"><i></i>Open-Meteo forecast</span>') : st === 'loading' ? '<span class="badge acc"><i></i>Loading</span>' : '<span class="badge err"><i></i>Unavailable</span>'}</div>`;
    if (!w.available) {
      el.innerHTML = head + (st === 'loading'
        ? `<div class="wind-big"><div class="skel" style="width:62px;height:62px;border-radius:50%"></div><div style="flex:1"><div class="skel" style="width:60%;height:20px"></div><div class="skel" style="width:85%;margin-top:8px"></div></div></div>`
        : `<div class="empty" style="text-align:left"><b>Wind data could not be loaded</b>${s.wind.error ? ` (${esc(s.wind.error)})` : ''}. Rotors are shown parked and wind flow is hidden — nothing is simulated without data.<div class="rowb" style="margin-top:8px"><button class="btn sm" id="wRetry"><i data-lucide="refresh-cw"></i>Retry</button></div><p class="note">Or enable a manual override below.</p></div>`);
      $('#wRetry')?.addEventListener('click', () => fetchWind(store, s));
      icons(); return;
    }
    const m = MODELS[s.model], to = (w.dir + 180) % 360, col = windCss(w.hub);
    el.innerHTML = head + `<div class="wind-big">
      <svg class="wind-dial" viewBox="0 0 62 62"><circle cx="31" cy="31" r="29" fill="none" stroke="var(--line2)"/>${[0, 90, 180, 270].map(a => `<line x1="31" y1="3" x2="31" y2="8" stroke="var(--muted)" transform="rotate(${a} 31 31)"/>`).join('')}<text x="31" y="15" text-anchor="middle" font-size="7" fill="var(--muted)" font-family="IBM Plex Sans">N</text>
        <g transform="rotate(${to} 31 31)"><path d="M31 49 L31 15 M24 22 L31 14 L38 22" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>
      <div><div class="spd">${fmt(w.hub, 1)}<small>m/s at ${m.H} m hub</small></div>
      <div class="sub">From <b>${Math.round(w.dir)}° ${compassName(w.dir)}</b> · ${fmt(w.v100, 1)} m/s at 100 m</div>
      <div class="sub">${w.time ? fmtUTC(w.time) : 'User-defined conditions'} · ${turbineState(m, w.hub)} · ${fmt(rotorRPM(m, w.hub), 1)} rpm</div></div></div>`;
  },
  windControls() {
    const s = store.site(), el = $('#windControls');
    if (!s) { el.innerHTML = ''; return; }
    const d = s.wind.data, ov = s.wind.override, ok = s.wind.status === 'ok';
    el.innerHTML = `${ok ? `<div class="field"><label>Forecast hour <span class="val" id="hourVal">+${s.wind.hour} h · ${fmtUTC(d.time[s.wind.hour])}</span></label><input type="range" id="wHour" min="0" max="${d.time.length - 1}" step="1" value="${s.wind.hour}" ${ov ? 'disabled' : ''}></div>` : ''}
      <label class="switch"><input type="checkbox" id="wOv" ${ov ? 'checked' : ''}> Manual wind override</label>
      ${ov ? `<div style="margin-top:10px"><div class="field"><label>Speed at 100 m <span class="val" id="ovSv">${fmt(ov.speed, 1)} m/s</span></label><input type="range" id="ovS" min="0" max="30" step="0.1" value="${ov.speed}"></div>
      <div class="field" style="margin-bottom:0"><label>Direction (from) <span class="val" id="ovDv">${Math.round(ov.dir)}° ${compassName(ov.dir)}</span></label><input type="range" id="ovD" min="0" max="359" step="1" value="${ov.dir}"></div></div>` : ''}`;
    $$('input[type=range]', el).forEach(setP);
    $('#wHour')?.addEventListener('input', e => { setP(e.target); store.setWindHour(s.id, +e.target.value); $('#hourVal').textContent = `+${e.target.value} h · ${fmtUTC(d.time[+e.target.value])}`; });
    $('#wOv').onchange = e => {
      const w = siteWind(s);
      store.setOverride(s.id, e.target.checked ? { speed: w.available ? +w.v100.toFixed(1) : 9, dir: w.available ? Math.round(w.dir) : 270 } : null, 'toggle');
    };
    const upd = () => { const sp = +$('#ovS').value, dr = +$('#ovD').value; $('#ovSv').textContent = `${fmt(sp, 1)} m/s`; $('#ovDv').textContent = `${dr}° ${compassName(dr)}`; store.setOverride(s.id, { speed: sp, dir: dr }, 'slider'); };
    $('#ovS')?.addEventListener('input', e => { setP(e.target); upd(); });
    $('#ovD')?.addEventListener('input', e => { setP(e.target); upd(); });
  },
  windCharts() {
    const s = store.site(), el = $('#windCharts');
    if (!s || s.wind.status !== 'ok') { el.innerHTML = ''; return; }
    el.innerHTML = windChart(s) + windRose(s);
  },
  turbine() {
    const s = store.site(), t = store.turbine(), el = $('#turbineSec');
    if (!s) { el.innerHTML = ''; return; }
    if (!t) { el.innerHTML = `<div class="sec-h"><h3>Selected turbine</h3></div><div class="empty"><i data-lucide="mouse-pointer-click"></i><div>Select a turbine on the map, in the 3D view or in the list below.</div><div class="note">Drag a turbine on the map — or use <b>Move</b> / Shift-drag in 3D — to reposition it. Both views update together.</div></div>`; icons(); return; }
    const m = MODELS[s.model], w = siteWind(s), sc = store.scene.siteId === s.id ? store.scene : null;
    const ge = sc?.data?.dem?.ok ? sc.data.dem.sample(t.lat, t.lon) : NaN, wet = sc?.waterAt ? sc.waterAt(t.lat, t.lon) : null;
    const nn = nearestNeighbour(s, t), nnD = nn.dist / m.D, dc = Geo.distance(s.lat, s.lon, t.lat, t.lon);
    const v = w.available ? w.hub : NaN;
    el.innerHTML = `<div class="sec-h"><h3>Selected turbine</h3><button class="btn sm ghost" id="tClose" title="Clear selection"><i data-lucide="x"></i></button></div>
      <div class="tcard-h"><div class="tcard-id">${t.id}</div><div class="badges">${t.manual ? '<span class="badge warn">Repositioned</span>' : '<span class="badge">Generated</span>'}${wet === true ? '<span class="badge" style="color:#5aa9e6;border-color:#5aa9e6">Offshore</span>' : ''}${t.outside ? '<span class="badge err">Outside boundary</span>' : ''}${nnD < 2.5 ? '<span class="badge warn">Tight spacing</span>' : ''}</div></div>
      <dl class="kv">
        <dt>Latitude</dt><dd>${t.lat.toFixed(6)}°</dd><dt>Longitude</dt><dd>${t.lon.toFixed(6)}°</dd>
        <dt>Surface</dt><dd>${wet === true ? 'Water (monopile shown)' : wet === false ? 'Land' : '—'}</dd>
        <dt>Ground elevation</dt><dd>${wet === true ? 'n/a (no bathymetry)' : Number.isFinite(ge) ? fmt(ge, 0) + ' m' : '—'}</dd>
        <dt>Hub height</dt><dd>${m.H} m${Number.isFinite(ge) ? ` (${fmt(ge + m.H, 0)} m a.s.l.)` : ''}</dd>
        <dt>Rotor diameter</dt><dd>${m.D} m</dd>
        <dt>From site centre</dt><dd>${fmt(dc, 0)} m</dd>
        <dt>Nearest neighbour</dt><dd>${nn.id ? `${nn.id} · ${fmt(nn.dist, 0)} m (${fmt(nnD, 1)} D)` : '—'}</dd>
        <dt>Hub wind</dt><dd>${w.available ? fmt(v, 1) + ' m/s' : 'no data'}</dd>
        <dt>Rotor speed</dt><dd>${w.available ? fmt(rotorRPM(m, v), 1) + ' rpm' : '—'}</dd>
        <dt>Output (est.)</dt><dd>${w.available ? fmt(powerKW(m, v), 0) + ' kW' : '—'}</dd>
        <dt>State</dt><dd>${w.available ? turbineState(m, v) : 'no data'}</dd>
      </dl>
      <div class="rowb" style="margin-top:12px"><button class="btn sm" id="tFocus"><i data-lucide="focus"></i>Focus in 3D</button><button class="btn sm" id="tMap"><i data-lucide="locate-fixed"></i>Show on map</button>${t.manual ? '<button class="btn sm" id="tReset"><i data-lucide="undo-2"></i>Reset to layout</button>' : ''}</div>`;
    $('#tClose').onclick = () => store.selectTurbine(null);
    $('#tFocus').onclick = () => { if (app.view !== '3d') app.setView('3d'); app.scene?.focusTurbine(t.id); };
    $('#tMap').onclick = () => { if (app.view === '3d') app.setView('map'); setTimeout(() => app.map?.map.easeTo({ center: [t.lon, t.lat], zoom: Math.max(app.map.map.getZoom(), 14.5), duration: 900 }), 80); };
    $('#tReset')?.addEventListener('click', () => store.resetTurbine(s.id, t.id));
    icons();
  },
  table() {
    const s = store.site(), el = $('#tableSec');
    if (!s) { el.innerHTML = ''; return; }
    const m = MODELS[s.model], w = siteWind(s), sc = store.scene.siteId === s.id ? store.scene : null, dem = sc?.data?.dem?.ok ? sc.data.dem : null;
    const p = w.available ? powerKW(m, w.hub) : NaN;
    el.innerHTML = `<div class="sec-h"><h3>Turbines <span class="count">${s.turbines.length}</span></h3></div><div class="ttable-wrap"><table class="ttable"><thead><tr><th>ID</th><th>Lat</th><th>Lon</th><th>Elev</th><th>kW</th></tr></thead><tbody>
      ${s.turbines.map(t => `<tr data-t="${t.id}" class="${t.id === store.selTurbine ? 'on' : ''}"><td>${t.id}${t.manual ? ' <span style="color:var(--warn)">●</span>' : ''}${t.outside ? ' <span style="color:var(--danger)">!</span>' : ''}${sc?.waterAt?.(t.lat, t.lon) ? ' <span style="color:#5aa9e6" title="in water">≈</span>' : ''}</td><td>${t.lat.toFixed(4)}</td><td>${t.lon.toFixed(4)}</td><td>${dem ? fmt(dem.sample(t.lat, t.lon), 0) : '—'}</td><td>${fmt(p, 0)}</td></tr>`).join('')}
      </tbody></table></div>`;
    $$('tr[data-t]', el).forEach(r => r.onclick = () => store.selectTurbine(r.dataset.t));
    el.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' });
  },
  legends() {
    const g = windGradientCss();
    $('#sceneLegend').innerHTML = `<div class="wind-legend"><div>Wind speed at particle height · m/s</div><div class="bar" style="background:${g}"></div><div class="ticks"><span>0</span><span>5</span><span>10</span><span>15</span><span>20</span><span>25</span></div></div>`;
    $('#mapLegend').innerHTML = `<span><i class="lg-t" style="background:#f4f7f9"></i>Turbine (generated)</span><span><i class="lg-t" style="background:#f2b350"></i>Repositioned</span><span><i class="lg-t" style="background:#f06a6a"></i>Outside boundary</span><span><i class="lg-b"></i>Site boundary</span><span><i class="lg-w"></i>Wind flow (hub speed)</span><span><i class="lg-b" style="border-top:2px dashed #f2b350"></i>Study region</span>`;
  },
  all() { ['crumb', 'sites', 'config', 'summary', 'windReadout', 'windControls', 'windCharts', 'turbine', 'table'].forEach(k => UI[k]()); },
};

const PDF_REPORT_SECTIONS = [
  { title: 'Site & Wind Resource', subtitle: 'Location, terrain and wind summary', icon: 'map-pin', matches: ['site wind resource'] },
  { title: 'Wind Direction Analysis', subtitle: 'Annual and monthly wind patterns', icon: 'wind', matches: ['wind direction analysis'] },
  { title: 'Turbine Selection', subtitle: 'Model selection and placement', icon: 'fan', matches: ['turbine selection'] },
  { title: '10-Year AEP Analysis', subtitle: 'Energy yield and exceedance', icon: 'zap', matches: ['10 year aep analysis'] },
  { title: 'ML Climate Adjustment', subtitle: 'ENSO + IOD impact', icon: 'cloud-sun', matches: ['ml climate adjustment enso iod', 'climate adjustment'] },
  { title: 'Limitations & Next Steps', subtitle: 'Assumptions and recommendations', icon: 'clipboard-list', matches: ['limitations recommended next steps', 'limitations next steps'] },
];
const PDFJS_VERSION = '4.10.38';
const PDFJS_BASE_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build`;
let pdfjsModulePromise = null;
let reportInvoker = null;
let reportCurrentSite = null;
let reportPdfDocument = null;
let reportPdfUrl = '';
let reportPdfObjectUrl = null;
let reportPageRecords = [];
let reportSectionPages = [];
let reportCurrentPage = 1;
let reportSelectedSection = -1;
let reportZoomMode = 'width';
let reportManualZoom = 1;
let reportLoadGeneration = 0;
let reportPageObserver = null;
let reportScrollFrame = 0;
let reportDownloadPending = false;
let dashboardActiveView = 'overview';

function dashboardCoordinates(site) {
  const lat = Number(site.lat), lon = Number(site.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'Coordinates unavailable';
  return `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? 'E' : 'W'}`;
}

function dashboardEmpty(message) {
  return `<div class="dashboard-empty">${esc(message)}</div>`;
}

/* The report is month by month, over the last 12 complete months. The rest of the dashboard keeps its 48-hour forecast. */
const reportYears = new Map();
let reportMonthKey = null; // "YYYY-MM"; null shows the latest month

function reportYear(site) {
  const key = `${site.lat.toFixed(4)},${site.lon.toFixed(4)}`;
  const saved = reportYears.get(key);
  if (saved) return saved;
  const entry = { status: 'loading', months: [], elevation: null, error: null };
  reportYears.set(key, entry);
  entry.ready = loadReportYear(site.id, site.lat, site.lon, entry);
  return entry;
}

async function loadReportYear(siteId, lat, lon, entry) {
  try {
    const now = new Date(), year = now.getUTCFullYear(), month = now.getUTCMonth();
    const day = time => new Date(time).toISOString().slice(0, 10);
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${day(Date.UTC(year, month - 12, 1))}&end_date=${day(Date.UTC(year, month, 0))}&hourly=wind_speed_100m,wind_direction_100m&wind_speed_unit=ms&timezone=GMT`;
    const response = await fetchWithTimeout(url, 30000);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const json = await response.json();
    const hourly = json.hourly, months = new Map();
    hourly.time.forEach((text, i) => {
      const speed = hourly.wind_speed_100m[i], dir = hourly.wind_direction_100m[i];
      if (!Number.isFinite(speed) || !Number.isFinite(dir)) return;
      const key = text.slice(0, 7);
      if (!months.has(key)) months.set(key, { key, time: [], s100: [], d100: [] });
      const data = months.get(key);
      data.time.push(Date.parse(text + 'Z')); data.s100.push(speed); data.d100.push(dir);
    });
    if (!months.size) throw new Error('no data returned');
    Object.assign(entry, { status: 'ok', months: [...months.values()], elevation: json.elevation });
  } catch (error) {
    Object.assign(entry, { status: 'error', error: error.name === 'AbortError' ? 'timed out' : error.message });
  }
  if ($('#reportDialog').open && reportCurrentSite?.id === siteId) renderAssessmentDashboard(reportCurrentSite);
}

/* The month the report is showing. */
function reportMonth(site) {
  const year = reportYear(site);
  if (year.status !== 'ok') return { status: year.status, error: year.error, data: null, months: [] };
  const picked = year.months.find(item => item.key === reportMonthKey) || year.months[year.months.length - 1];
  return { status: 'ok', error: null, data: { ...picked, elevation: year.elevation }, months: year.months };
}

const monthName = (key, options = { month: 'long', year: 'numeric' }) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

function monthStats(site, months) {
  const model = MODELS[site.model], factor = Math.pow(model.H / 100, SHEAR), capacityMW = site.turbines.length * model.rated / 1000;
  return months.map(data => {
    const speeds = data.s100.map(speed => speed * factor);
    const cf = speeds.reduce((sum, speed) => sum + powerKW(model, speed), 0) / speeds.length / model.rated;
    return {
      key: data.key, hours: speeds.length, cf,
      speed: speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length,
      energy: cf * capacityMW * speeds.length,
      direction: prevailingDir({ wind: { data } }),
    };
  });
}

/* Twelve bars, one for each month. Choosing a bar changes the month shown in the report. */
function monthPicker(stats, selected) {
  const top = Math.max(...stats.map(item => item.speed)) || 1;
  return `<section class="dashboard-panel report-months">
    <div class="dashboard-panel-head"><div><h2>Monthly report · ${esc(monthName(selected))}</h2><p>Average wind at hub height in each month, m/s. Choose a month to see its report.</p></div></div>
    <div class="report-month-bars">${stats.map(item => `<button type="button" data-report-month="${item.key}" aria-pressed="${item.key === selected}" title="${esc(monthName(item.key))}: ${fmt(item.speed, 1)} m/s">
      <span class="rm-value">${fmt(item.speed, 1)}</span><span class="rm-track"><i style="height:${Math.round(item.speed / top * 100)}%"></i></span>
      <span class="rm-month">${esc(monthName(item.key, { month: 'short' }))}</span><span class="rm-year">${item.key.slice(0, 4)}</span></button>`).join('')}</div>
  </section>`;
}

function monthTable(stats, selected) {
  if (!stats.length) return '';
  const hours = stats.reduce((sum, item) => sum + item.hours, 0);
  const average = field => stats.reduce((sum, item) => sum + item[field] * item.hours, 0) / hours;
  const mwh = value => Math.round(value).toLocaleString('en-US');
  return `<section class="dashboard-panel dashboard-panel-wide">
    <div class="dashboard-panel-head"><div><h2>Month by month</h2><p>${esc(monthName(stats[0].key))} to ${esc(monthName(stats[stats.length - 1].key))} · gross figures, before wake and electrical losses</p></div></div>
    <div class="report-table-wrap"><table class="dashboard-table report-month-table"><thead><tr><th>Month</th><th class="numeric">Mean wind</th><th class="numeric">Capacity factor</th><th class="numeric">Gross energy</th><th class="numeric">Main direction</th></tr></thead><tbody>
      ${stats.map(item => `<tr data-report-month="${item.key}" tabindex="0" class="${item.key === selected ? 'is-selected' : ''}">
        <td>${esc(monthName(item.key))}</td><td class="numeric">${fmt(item.speed, 1)} m/s</td><td class="numeric">${fmt(item.cf * 100, 1)}%</td>
        <td class="numeric">${mwh(item.energy)} MWh</td><td class="numeric">${Math.round(item.direction)}° ${compassName(item.direction)}</td></tr>`).join('')}
      <tr class="is-total"><td>12 months</td><td class="numeric">${fmt(average('speed'), 1)} m/s</td><td class="numeric">${fmt(average('cf') * 100, 1)}%</td><td class="numeric">${mwh(stats.reduce((sum, item) => sum + item.energy, 0))} MWh</td><td class="numeric">—</td></tr>
    </tbody></table></div>
  </section>`;
}

const reportDate = time => new Date(time).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/* One point per day (UTC): the average hub-height wind speed. */
function dashboardMonthChart(site, month, detailed = false) {
  if (month.status !== 'ok') {
    return dashboardEmpty(month.status === 'loading' ? 'Loading a year of wind data…' : `Wind history is unavailable: ${month.error}. Close and reopen the report to try again.`);
  }
  const model = MODELS[site.model], factor = Math.pow(model.H / 100, SHEAR), days = new Map();
  month.data.time.forEach((time, i) => {
    const day = new Date(time).toISOString().slice(0, 10);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(month.data.s100[i] * factor);
  });
  const points = [...days].map(([day, speeds]) => ({ time: Date.parse(day), speed: speeds.reduce((a, v) => a + v, 0) / speeds.length }));
  const width = 760, height = detailed ? 286 : 250, left = 48, right = 18, top = 18, bottom = 38;
  const maxSpeed = Math.max(15, Math.ceil(Math.max(...points.map(p => p.speed)) / 5) * 5);
  const x = index => left + index / Math.max(1, points.length - 1) * (width - left - right);
  const y = speed => top + (1 - speed / maxSpeed) * (height - top - bottom);
  let grid = '';
  for (let tick = 0; tick <= maxSpeed; tick += 5) {
    grid += `<line class="chart-grid" x1="${left}" x2="${width - right}" y1="${y(tick)}" y2="${y(tick)}"></line>
      <text x="${left - 8}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`;
  }
  [...new Set([0, 1, 2, 3, 4].map(step => Math.round(step * (points.length - 1) / 4)))].forEach(index => {
    grid += `<text x="${x(index)}" y="${height - 10}" text-anchor="${index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}">${reportDate(points[index].time)}</text>`;
  });
  const references = [
    { value: model.vin, label: 'Cut-in', className: 'chart-cut-in' },
    { value: model.vr, label: 'Rated', className: 'chart-rated' },
  ].filter(item => item.value < maxSpeed).map(item =>
    `<line class="${item.className}" x1="${left}" x2="${width - right}" y1="${y(item.value)}" y2="${y(item.value)}"></line>
    <text x="${width - right - 4}" y="${y(item.value) - 4}" text-anchor="end">${item.label} ${item.value} m/s</text>`
  ).join('');
  const path = points.map((p, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(p.speed).toFixed(1)}`).join(' ');
  const dots = points.map((p, index) => `<circle class="dashboard-chart-point" cx="${x(index)}" cy="${y(p.speed)}" r="2.8"><title>${reportDate(p.time)} · daily average ${fmt(p.speed, 1)} m/s</title></circle>`).join('');
  return `<div class="dashboard-chart-wrap"><svg class="dashboard-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily average hub-height wind speed in ${monthName(month.data.key)}, metres per second">
    ${grid}${references}<line class="chart-axis" x1="${left}" x2="${width - right}" y1="${height - bottom}" y2="${height - bottom}"></line>
    <path class="chart-line" d="${path}"></path>${dots}</svg></div>`;
}

function dashboardLayoutSvg(site) {
  if (!site.turbines.length) return dashboardEmpty('No turbines are placed in this site yet.');
  const frame = Geo.frame(site.lat, site.lon), radius = Math.max(100, Number(site.radius) || 100);
  const positions = site.turbines.map(turbine => ({ turbine, point: frame.toLocal(turbine.lat, turbine.lon) }));
  const maxDistance = Math.max(radius, ...positions.map(({ point }) => Math.hypot(point.x, point.z)));
  const extent = Math.max(radius * 1.08, maxDistance * 1.08);
  const centerX = 220, centerY = 208, scale = 180 / extent;
  const turbines = positions.map(({ turbine, point }) => {
    const x = centerX + point.x * scale, y = centerY + point.z * scale;
    const classes = ['dashboard-layout-point'];
    if (turbine.manual) classes.push('is-manual');
    if (turbine.outside) classes.push('is-outside');
    if (turbine.id === store.selTurbine) classes.push('is-selected');
    const label = site.turbines.length <= 16 || turbine.id === store.selTurbine
      ? `<text class="dashboard-layout-label" x="${x}" y="${y - 12}">${esc(turbine.id)}</text>`
      : '';
    return `<g data-dashboard-turbine="${esc(turbine.id)}" tabindex="0" role="button" aria-label="Select turbine ${esc(turbine.id)}">
      <circle class="${classes.join(' ')}" cx="${x}" cy="${y}" r="7.5"><title>${esc(turbine.id)} · ${turbine.manual ? 'repositioned' : 'generated'}${turbine.outside ? ' · outside boundary' : ''}</title></circle>
      ${label}
    </g>`;
  }).join('');
  const boundaryRadius = radius * scale;
  return `<svg class="dashboard-layout-svg" viewBox="0 0 440 420" role="group" aria-label="North-up plan view of ${site.turbines.length} turbine positions and the circular site boundary">
    <path class="dashboard-layout-axis" d="M ${centerX - boundaryRadius} ${centerY} H ${centerX + boundaryRadius} M ${centerX} ${centerY - boundaryRadius} V ${centerY + boundaryRadius}"></path>
    <circle class="dashboard-layout-boundary" cx="${centerX}" cy="${centerY}" r="${boundaryRadius}"></circle>
    <circle class="dashboard-layout-ring" cx="${centerX}" cy="${centerY}" r="${boundaryRadius / 2}"></circle>
    <text class="dashboard-layout-cardinal" x="${centerX}" y="20">N</text>
    <text class="dashboard-layout-cardinal" x="405" y="${centerY + 4}">E</text>
    <text class="dashboard-layout-cardinal" x="${centerX}" y="412">S</text>
    <text class="dashboard-layout-cardinal" x="35" y="${centerY + 4}">W</text>
    ${turbines}</svg>`;
}

function dashboardMetric(label, value, unit, note, title) {
  return `<div class="dashboard-kpi" title="${esc(title || note)}">
    <div class="dashboard-kpi-label">${esc(label)}</div>
    <strong class="dashboard-kpi-value">${esc(value)}${unit ? `<span class="dashboard-kpi-unit">${esc(unit)}</span>` : ''}</strong>
    <div class="dashboard-kpi-note">${esc(note)}</div>
  </div>`;
}

function dashboardTurbineRows(site) {
  return site.turbines.map(turbine => {
    const nearest = nearestNeighbour(site, turbine);
    const state = turbine.outside ? 'Outside boundary' : turbine.manual ? 'Repositioned' : 'Generated';
    return `<tr data-dashboard-turbine="${esc(turbine.id)}" tabindex="0" role="button" aria-label="Select turbine ${esc(turbine.id)}">
      <td>${esc(turbine.id)}</td><td class="numeric">${turbine.lat.toFixed(5)}, ${turbine.lon.toFixed(5)}</td>
      <td class="numeric">${Number.isFinite(nearest.dist) ? `${fmt(nearest.dist, 0)} m` : '—'}</td><td>${state}</td>
    </tr>`;
  }).join('');
}

function renderAssessmentDashboard(site) {
  if (!site) return;
  const model = MODELS[site.model];
  if (!model) return;
  const count = site.turbines.length;
  const capacityMW = count * model.rated / 1000;
  const month = reportMonth(site);
  const forecast = month.status === 'ok' && month.data;
  // The wind helpers expect a site's wind record, so give them the month in that shape.
  const monthSite = { ...site, wind: { status: month.status, data: month.data } };
  const hubFactor = Math.pow(model.H / 100, SHEAR);
  const forecastSpeeds = forecast ? month.data.s100.map(speed => speed * hubFactor) : [];
  const meanSpeed = forecastSpeeds.length ? forecastSpeeds.reduce((sum, speed) => sum + speed, 0) / forecastSpeeds.length : NaN;
  const forecastCF = forecastSpeeds.length
    ? forecastSpeeds.reduce((sum, speed) => sum + powerKW(model, speed), 0) / forecastSpeeds.length / model.rated
    : NaN;
  const outputMW = forecastCF * capacityMW;
  const energyMWh = forecast ? outputMW * forecastSpeeds.length : NaN;
  const direction = forecast ? prevailingDir(monthSite) : NaN;
  const period = forecast ? monthName(month.data.key) : 'Unavailable';
  const stats = forecast ? monthStats(site, month.months) : [];
  const area = Math.PI * (site.radius / 1000) ** 2;
  const spacing = layoutStats(site), layout = site.layoutInfo?.spacing || null;
  const status = forecast ? `Showing ${period}`
    : month.status === 'loading' ? 'Loading wind history' : 'Wind data unavailable';
  const siteSelect = $('#dashboardSiteSelect');
  siteSelect.innerHTML = store.sites.map(item => {
    const itemModel = MODELS[item.model];
    const itemCapacity = itemModel ? item.turbines.length * itemModel.rated / 1000 : 0;
    return `<option value="${esc(item.id)}">${esc(item.name)} · ${fmt(itemCapacity, 1)} MW</option>`;
  }).join('');
  siteSelect.value = site.id;
  $('#dashboardSiteName').textContent = site.name || 'Unnamed site';
  $('#dashboardSiteCoords').textContent = dashboardCoordinates(site);
  $('#dashboardSiteStatus').textContent = status;

  const descriptions = {
    overview: ['Wind site overview', `Monthly wind report · ${period}.`],
    resource: ['Site & wind resource', 'Site configuration and the wind data currently available for this location.'],
    direction: ['Wind direction analysis', `Direction distribution · ${period}.`],
    turbines: ['Turbine selection & layout', 'Configured generic turbine class, model comparison, spacing and current positions.'],
    aep: ['10-year AEP analysis', 'Long-term energy, uncertainty, annual history and monthly profile.'],
    climate: ['Climate adjustment', 'Climate indices and adjustments are shown only when supporting data are available.'],
    limitations: ['Limitations & next steps', 'What this screening view cannot establish and what a fuller assessment needs.'],
    lab: ['Analytics lab', 'Server-side economics, lakehouse analytics and the simulated anomaly lab.'],
    agents: ['AI agents', 'Specialist agents that answer only from the platform’s own tools.'],
    basis: ['Method & data', 'Sources, assumptions and calculations used by this site dashboard.'],
  };
  const [title, description] = descriptions[dashboardActiveView] || descriptions.overview;
  $('#dashboardTitle').textContent = title;
  $('#dashboardDescription').textContent = description;
  $('#dashboardNav').querySelectorAll('[data-dashboard-view]').forEach(button => {
    button.setAttribute('aria-current', button.dataset.dashboardView === dashboardActiveView ? 'page' : 'false');
  });

  const metrics = [
    dashboardMetric('Installed capacity', fmt(capacityMW, 1), 'MW', `${count} × ${model.name}`, 'Calculated from the configured turbine count and rated power.'),
    dashboardMetric('Turbines', String(count), '', `${model.D} m rotor · ${model.H} m hub`, 'Count and dimensions come from the selected turbine class.'),
    dashboardMetric('Mean hub-height wind', forecast ? fmt(meanSpeed, 1) : '—', forecast ? 'm/s' : '', forecast ? `${period} average · ${Math.round(direction)}° ${compassName(direction)}` : status, 'Average of the hourly values for the chosen month, adjusted from 100 m using the app’s 0.143 shear exponent.'),
    dashboardMetric('Gross capacity factor', Number.isFinite(forecastCF) ? fmt(forecastCF * 100, 1) : '—', Number.isFinite(forecastCF) ? '%' : '', `${period} · no wake losses`, 'Mean generic power-curve output over the chosen month, before wake and electrical losses.'),
  ].join('');
  const windChart = dashboardMonthChart(site, month);
  const rose = forecast ? windRose(monthSite, `${month.data.d100.length} hours in ${period}, hub height. Not long-term climatology.`)
    : dashboardEmpty(month.status === 'loading' ? 'Loading wind direction data…' : 'Wind direction data is unavailable.');
  const minSpacing = Number.isFinite(spacing.minNN_D) ? fmt(spacing.minNN_D * model.D, 0) : '—';
  const averageSpacing = Number.isFinite(spacing.meanNN_D) ? fmt(spacing.meanNN_D * model.D, 0) : '—';
  const meanSpeedText = Number.isFinite(meanSpeed) ? `${fmt(meanSpeed, 1)} m/s` : '—';
  const directionText = Number.isFinite(direction) ? `${Math.round(direction)}° ${compassName(direction)}` : '—';
  const outputText = Number.isFinite(outputMW) ? `${fmt(outputMW, 2)} MW` : '—';
  const energyText = Number.isFinite(energyMWh) ? `${Math.round(energyMWh).toLocaleString('en-US')} MWh` : '—';
  const siteDetails = `<dl class="dashboard-reading">
    <dt>Average output</dt><dd>${outputText}</dd>
    <dt>Gross energy this month</dt><dd>${energyText}</dd>
    <dt>Mean wind this month</dt><dd>${meanSpeedText}</dd>
    <dt>Energy-weighted direction</dt><dd>${directionText}</dd>
    <dt>Site area</dt><dd>${fmt(area, 2)} km²</dd>
    <dt>Nearest turbine spacing</dt><dd>${minSpacing} m</dd>
  </dl>`;
  const layoutSummary = layout
    ? `${fmt(layout[0] * model.D, 0)} m crosswind × ${fmt(layout[1] * model.D, 0)} m downwind (layout target)`
    : 'Spacing target unavailable';
  const allRows = dashboardTurbineRows(site);
  const windSourceText = forecast ? 'Open-Meteo history · 100 m hourly modelled wind' : 'Unavailable';
  const forecastRange = forecast ? `${period} (UTC)` : 'Unavailable';
  const minimumForecastWind = forecastSpeeds.length ? fmt(Math.min(...forecastSpeeds), 1) : '—';
  const maximumForecastWind = forecastSpeeds.length ? fmt(Math.max(...forecastSpeeds), 1) : '—';
  const gridElevation = forecast && Number.isFinite(month.data.elevation) ? `${fmt(month.data.elevation, 0)} m` : 'Unavailable';
  const candidateRows = Object.values(MODELS).map(candidate => {
    const factor = Math.pow(candidate.H / 100, SHEAR);
    const candidateOutput = forecast ? month.data.s100.reduce((sum, speed) => sum + powerKW(candidate, speed * factor), 0) / month.data.s100.length : NaN;
    const candidateCapacity = count * candidate.rated / 1000;
    return `<tr><td>${esc(candidate.name)}${candidate.id === model.id ? ' · configured' : ''}</td>
      <td class="numeric">${fmt(candidate.rated / 1000, 1)} MW</td>
      <td class="numeric">${fmt(candidate.D, 0)} m</td><td class="numeric">${fmt(candidate.H, 0)} m</td>
      <td class="numeric">${Number.isFinite(candidateOutput) ? `${fmt(candidateOutput, 0)} kW / turbine` : '—'}</td>
      <td class="numeric">${fmt(candidateCapacity, 1)} MW</td></tr>`;
  }).join('');

  const views = {
    overview: `<div class="dashboard-kpis">${metrics}</div>
      <div class="dashboard-grid">
        <section class="dashboard-panel">
          <div class="dashboard-panel-head"><div><h2>Daily wind · ${esc(period)}</h2><p>Daily average · UTC</p></div></div>
          ${windChart}<p class="dashboard-note">Modelled wind, not site measurements. One year is not a long-term wind-resource assessment.</p>
        </section>
        <section class="dashboard-panel dashboard-rose">
          <div class="dashboard-panel-head"><div><h2>Wind direction · ${esc(period)}</h2><p>Speed bands by direction</p></div></div>
          ${rose}
        </section>
        ${monthTable(stats, month.data?.key)}
        <section class="dashboard-panel">
          <div class="dashboard-panel-head"><div><h2>Turbine layout</h2><p>${count} positions · north up</p></div></div>
          ${dashboardLayoutSvg(site)}<p class="dashboard-note">Select a turbine to highlight it in the map and 3D view.</p>
        </section>
        <section class="dashboard-panel">
          <div class="dashboard-panel-head"><div><h2>Site readings</h2><p>${esc(status)}</p></div></div>
          ${siteDetails}<p class="dashboard-note">Spacing target: ${layoutSummary} · site radius ${fmt(site.radius / 1000, 2)} km.</p>
        </section>
      </div>`,
    resource: `<div class="dashboard-grid">
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Site characteristics</h2><p>Current site configuration</p></div></div>
        <dl class="dashboard-reading">
          <dt>Location</dt><dd>${esc(dashboardCoordinates(site))}</dd>
          <dt>Configured boundary radius</dt><dd>${fmt(site.radius / 1000, 2)} km</dd>
          <dt>Boundary area</dt><dd>${fmt(area, 2)} km²</dd>
          <dt>Turbines / installed capacity</dt><dd>${count} / ${fmt(capacityMW, 1)} MW</dd>
          <dt>Configured hub height</dt><dd>${fmt(model.H, 0)} m</dd>
          <dt>Wind-grid elevation</dt><dd>${gridElevation}</dd>
          <dt>Terrain class / coast distance</dt><dd>Not assessed</dd>
        </dl>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Available wind resource data</h2><p>${esc(status)}</p></div></div>
        <dl class="dashboard-reading">
          <dt>Wind source</dt><dd>${windSourceText}</dd>
          <dt>Available window</dt><dd>${esc(forecastRange)}</dd>
          <dt>Mean hub-height wind</dt><dd>${meanSpeedText}</dd>
          <dt>Hourly range at hub</dt><dd>${minimumForecastWind}–${maximumForecastWind} m/s</dd>
          <dt>Height adjustment</dt><dd>100 m to ${fmt(model.H, 0)} m · α = 0.143</dd>
        </dl>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>Daily wind · ${esc(period)}</h2><p>Daily average wind speed at hub height · UTC</p></div></div>
        ${dashboardMonthChart(site, month, true)}
        <p class="dashboard-note">One year of modelled wind is not a multi-year wind-resource analysis. No Weibull fit or long-term statistics are available.</p>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-source-note">Long-term measurements, terrain classification and site-specific bias correction are not loaded for this site. Values from the Cox’s Bazar example report are not applied here.</div>
      </section>
    </div>`,
    direction: `<div class="dashboard-grid">
      <section class="dashboard-panel dashboard-rose">
        <div class="dashboard-panel-head"><div><h2>Wind rose · ${esc(period)}</h2><p>Hours from the month grouped into 16 direction sectors and speed bands</p></div></div>
        ${rose}
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Direction summary</h2><p>Calculated only from the chosen month</p></div></div>
        <dl class="dashboard-reading">
          <dt>Energy-weighted direction</dt><dd>${directionText}</dd>
          <dt>Period</dt><dd>${esc(forecastRange)}</dd>
          <dt>Hours of data</dt><dd>${forecast ? month.data.d100.length : 'Unavailable'}</dd>
        </dl>
        <p class="dashboard-note">The wind rose describes one month, not a long-term prevailing direction.</p>
      </section>
      ${monthTable(stats, month.data?.key)}
    </div>`,
    turbines: `<div class="dashboard-grid">
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Site layout</h2><p>${count} turbines · radius ${fmt(site.radius / 1000, 2)} km · north up</p></div></div>
        ${dashboardLayoutSvg(site)}
        <div class="dashboard-layout-legend" aria-label="Turbine layout legend">
          <span><i></i>Generated</span><span><i class="manual"></i>Repositioned</span>
          <span><i class="outside"></i>Outside boundary</span><span><i class="selected"></i>Selected</span>
        </div>
        <p class="dashboard-note">Select a marker to highlight that turbine in the map and 3D view.</p>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Turbine class</h2><p>${esc(model.name)}</p></div></div>
        <dl class="dashboard-reading">
          <dt>Rated power</dt><dd>${fmt(model.rated / 1000, 1)} MW</dd>
          <dt>Rotor diameter</dt><dd>${fmt(model.D, 0)} m</dd>
          <dt>Hub height</dt><dd>${fmt(model.H, 0)} m</dd>
          <dt>Cut-in / rated / cut-out</dt><dd>${fmt(model.vin, 1)} / ${fmt(model.vr, 1)} / ${fmt(model.vout, 1)} m/s</dd>
          <dt>Installed capacity</dt><dd>${fmt(capacityMW, 1)} MW</dd>
          <dt>Layout spacing target</dt><dd>${layoutSummary}</dd>
          <dt>Observed min. spacing</dt><dd>${minSpacing} m</dd>
          <dt>Mean nearest-neighbour spacing</dt><dd>${averageSpacing} m</dd>
        </dl>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>Available generic turbine classes</h2><p>Average power in ${esc(period)}; no vendor ranking or site-specific score</p></div></div>
        <div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Class</th><th class="numeric">Rated power</th><th class="numeric">Rotor</th><th class="numeric">Hub</th><th class="numeric">Average output</th><th class="numeric">Capacity at ${count} units</th></tr></thead><tbody>${candidateRows}</tbody></table></div>
        <p class="dashboard-note">Outputs use the app’s generic power curves on the chosen month of wind, before wakes and electrical losses. They are not vendor comparisons or a turbine recommendation.</p>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>Turbine positions</h2><p>Coordinates and nearest neighbour distance from the current layout.</p></div></div>
        <div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Turbine</th><th class="numeric">Latitude, longitude</th><th class="numeric">Nearest neighbour</th><th>Placement</th></tr></thead><tbody>${allRows || '<tr><td colspan="4">No turbines placed.</td></tr>'}</tbody></table></div>
      </section>
    </div>`,
    aep: `<section class="dashboard-aep-highlight" aria-label="10-year AEP forecast">
      <div><h2>10-year AEP forecast</h2><p>Long-term annual energy production is assessed across historical wind conditions, not projected from one year of wind data.</p></div>
      <div class="dashboard-aep-status"><strong>Not assessed for ${esc(site.name || 'this site')}</strong><span>Long-term wind history and validated loss modelling are not connected.</span></div>
    </section>
    <div class="dashboard-grid">
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Exceedance outlook</h2><p>Annual energy confidence levels across long-term modeled conditions.</p></div></div>
        <dl class="dashboard-reading">
          <dt>P50 · median annual energy estimate</dt><dd>Not calculated</dd>
          <dt>P75 · conservative exceedance estimate</dt><dd>Not calculated</dd>
          <dt>P90 · downside-risk estimate</dt><dd>Not calculated</dd>
        </dl>
        <p class="dashboard-note">These estimates require a representative wind record and quantified uncertainty; none can be derived from one year of wind data.</p>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Gross-to-net energy</h2><p>Production before and after plant losses.</p></div></div>
        <dl class="dashboard-reading">
          <dt>Gross annual AEP</dt><dd>Not calculated</dd>
          <dt>Wake-loss deduction</dt><dd>Not modelled</dd>
          <dt>Net annual AEP</dt><dd>Not calculated</dd>
          <dt>Net capacity factor</dt><dd>Not calculated</dd>
        </dl>
        <p class="dashboard-note">A net yield needs turbine-specific performance, wake modelling and electrical-loss assumptions.</p>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>10-year annual energy record</h2><p>Year-by-year production compared with the long-term P50 reference.</p></div></div>
        <dl class="dashboard-reading">
          <dt>Annual history and P50 reference</dt><dd>Not available</dd>
          <dt>Interannual variability</dt><dd>Not calculated</dd>
          <dt>Best / worst production years</dt><dd>Not available</dd>
          <dt>P90-to-P50 ratio</dt><dd>Not calculated</dd>
        </dl>
        <p class="dashboard-note">A complete assessment plots each year's modeled energy against P50 and reports the spread between strong and weak wind years.</p>
      </section>
      ${monthTable(stats, month.data?.key)}
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-source-note">The report-style 10-year analysis is highlighted here, but its results are intentionally left unfilled until site-specific historical wind data, turbine performance, uncertainty analysis and loss modelling are available. No figures from the Cox’s Bazar example are reused.</div>
      </section>
    </div>`,
    climate: `<div class="dashboard-grid">
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Climate indices</h2><p>ENSO and Indian Ocean Dipole (IOD)</p></div></div>
        <dl class="dashboard-reading">
          <dt>ENSO index and adjustment</dt><dd>Not available</dd>
          <dt>IOD index and adjustment</dt><dd>Not available</dd>
          <dt>Climate model / training period</dt><dd>Not available</dd>
          <dt>Validation and confidence</dt><dd>Not available</dd>
        </dl>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Climate-adjusted yield</h2><p>Long-term baseline adjustment</p></div></div>
        <dl class="dashboard-reading">
          <dt>Combined climate adjustment</dt><dd>Not calculated</dd>
          <dt>Base P50 annual AEP</dt><dd>Not calculated</dd>
          <dt>Climate-adjusted P50</dt><dd>Not calculated</dd>
        </dl>
        <p class="dashboard-note">No climate model or historical indices are connected to this site. One year of wind is not a climate adjustment.</p>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-source-note">The sample report’s XGBoost/ENSO/IOD values are specific to its example assessment and are not reused for this site. A validated, site-relevant climate model and long-term wind baseline are required before showing an adjustment.</div>
      </section>
    </div>`,
    limitations: `<div class="dashboard-grid">
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>Known limitations</h2><p>Current application scope for ${esc(site.name || 'this site')}</p></div></div>
        <div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Limitation</th><th>Effect</th><th>What is needed</th></tr></thead><tbody>
          <tr><td>Only the last 12 months of modelled wind are used</td><td>No long-term resource, P50/P90, or year-to-year variation</td><td>Long-term measurements or validated historical reanalysis</td></tr>
          <tr><td>Fixed shear exponent (α = 0.143)</td><td>Does not represent site-specific vertical wind profile</td><td>Hub-height measurements and site-specific shear analysis</td></tr>
          <tr><td>Generic turbine power curves</td><td>No vendor, air-density, turbulence, or IEC site suitability assessment</td><td>Vendor power curves and turbine suitability review</td></tr>
          <tr><td>No wake or electrical loss model</td><td>Gross output may exceed net delivered energy</td><td>Validated wake and plant-loss modelling</td></tr>
          <tr><td>No climate, cyclone, or grid assessment</td><td>Climate variability, extreme events, and export capacity are unknown</td><td>Climate study, cyclone hazard, and grid interconnection studies</td></tr>
          <tr><td>Screening layout only</td><td>No land rights, environmental, geotechnical, or permitting checks</td><td>Site surveys, constraints review, and engineering design</td></tr>
        </tbody></table></div>
      </section>
      <section class="dashboard-panel dashboard-panel-wide">
        <div class="dashboard-panel-head"><div><h2>Recommended next steps</h2><p>Before treating this view as an investment-grade assessment</p></div></div>
        <ol class="dashboard-next-steps">
          <li>Collect at least 12 months of hub-height met-mast or lidar data and correlate it to a long-term reference.</li>
          <li>Commission high-resolution coastal or terrain modelling and calibrate it against local measurements.</li>
          <li>Obtain vendor-specific turbine curves and run wake, electrical-loss, and uncertainty analyses.</li>
          <li>Assess cyclone exposure, environmental constraints, foundations, land or seabed rights, and permitting.</li>
          <li>Complete grid-connection and accredited pre-construction energy-yield studies before financial decisions.</li>
        </ol>
        <p class="dashboard-note">These are general assessment steps, not a finding that any particular site is suitable.</p>
      </section>
    </div>`,
    lab: '<div class="dashboard-section-list" id="labRoot"></div>',
    agents: '<div class="dashboard-section-list" id="agentsRoot"></div>',
    basis: `<div class="dashboard-section-list">
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>What this screen measures</h2><p>Values are calculated from the selected site’s current model and one month of modelled wind.</p></div></div>
        <dl class="dashboard-reading">
          <dt>Wind source</dt><dd>${windSourceText}</dd>
          <dt>Period</dt><dd>${forecast ? `${period} · ${month.data.s100.length} hourly points` : '—'}</dd>
          <dt>Height adjustment</dt><dd>Power law · α = 0.143</dd>
          <dt>Turbine power curve</dt><dd>Generic class curve · ${esc(model.name)}</dd>
          <dt>Capacity factor</dt><dd>${Number.isFinite(forecastCF) ? `${fmt(forecastCF * 100, 1)}% gross in ${period}` : 'Not available'}</dd>
          <dt>Wake / electrical losses</dt><dd>Not modelled</dd>
          <dt>Wind direction summary</dt><dd>${forecast ? 'Energy-weighted over the chosen month' : 'Unavailable'}</dd>
        </dl>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-head"><div><h2>Assessment boundary</h2><p>Screening dashboard, not a bankable yield assessment</p></div></div>
        <div class="dashboard-source-note">Annual exceedance probabilities, seasonal resource, climate adjustments, net AEP, cyclone exposure, grid capacity and vendor rankings require additional site-specific data and validated models. They are marked unavailable rather than copied from an example report.</div>
        <p class="dashboard-note">The original PDF remains available from <b>Open PDF</b>; its download action is in the header.</p>
      </section>
    </div>`,
  };
  const withPicker = forecast && ['overview', 'resource', 'direction', 'turbines', 'basis'].includes(dashboardActiveView);
  $('#dashboardContent').innerHTML = (withPicker ? monthPicker(stats, month.data.key) : '') + (views[dashboardActiveView] || views.overview);
  store.emit('ui:dashboard', { site, view: dashboardActiveView, el: $('#dashboardContent') });
  icons();
}

function setReportWorkspaceView(view) {
  const showPdf = view === 'pdf';
  $('#dashboardView').hidden = showPdf;
  $('#reportViewer').hidden = !showPdf;
  const button = $('#dashboardViewToggle');
  button.setAttribute('aria-label', showPdf ? 'Back to dashboard' : 'Open original PDF report');
  button.innerHTML = `<i data-lucide="${showPdf ? 'layout-dashboard' : 'file-text'}"></i><span>${showPdf ? 'Dashboard' : 'Open PDF'}</span>`;
  if (showPdf) {
    requestAnimationFrame(() => {
      layoutPdfPages();
      const current = reportPageRecords[reportCurrentPage - 1];
      if (current) void renderPdfPage(current);
    });
  }
  icons();
}

store.on('site:selected', () => {
  if (!$('#reportDialog').open) return;
  const site = store.site();
  if (!site) return;
  reportCurrentSite = site;
  updateReportSiteCard(site);
  renderAssessmentDashboard(site);
  void loadReportPdf(site);
});
store.on('sites', ({ siteId }) => {
  if (!$('#reportDialog').open || reportCurrentSite?.id !== siteId) return;
  reportCurrentSite = store.site(siteId);
  if (reportCurrentSite) {
    updateReportSiteCard(reportCurrentSite);
    renderAssessmentDashboard(reportCurrentSite);
  }
});
store.on('wind', ({ siteId }) => {
  if ($('#reportDialog').open && reportCurrentSite?.id === siteId) renderAssessmentDashboard(reportCurrentSite);
});
store.on('turbine:moved', ({ siteId }) => {
  if ($('#reportDialog').open && reportCurrentSite?.id === siteId) renderAssessmentDashboard(reportCurrentSite);
});
store.on('turbine:selected', ({ siteId }) => {
  if ($('#reportDialog').open && reportCurrentSite?.id === siteId) renderAssessmentDashboard(reportCurrentSite);
});

function loadPdfJs() {
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = import(`${PDFJS_BASE_URL}/pdf.min.mjs`).then(pdfjs => {
      pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE_URL}/pdf.worker.min.mjs`;
      return pdfjs;
    }).catch(error => {
      pdfjsModulePromise = null;
      throw error;
    });
  }
  return pdfjsModulePromise;
}

async function resolveReportPdf(site) {
  const pipeline = window.AEOLUS_REPORT_PIPELINE;
  const pipelineSource = typeof pipeline?.resolvePdfUrl === 'function'
    ? await pipeline.resolvePdfUrl(site)
    : null;
  const querySource = new URLSearchParams(location.search).get('reportPdf');
  let source = site.reportPdfUrl || site.reportOutput?.pdfUrl || site.report?.pdfUrl || pipelineSource || querySource;
  const siteName = (site.name || '').toLocaleLowerCase().replace(/[’']/g, '');
  const isCoxsBazarSample = siteName.includes('cox') && siteName.includes('bazar')
    && Math.abs(site.lat - 21.4347) < 0.0002 && Math.abs(site.lon - 92.0053) < 0.0002;
  const isSample = !source && isCoxsBazarSample;

  if (!source && isSample) source = new URL('./AeolusAI_Sample_Report.pdf', import.meta.url).href;
  if (!source) throw new Error(`No assessment PDF is attached to ${site.name || 'this site'}.`);
  if (source instanceof Response) {
    if (!source.ok) throw new Error(`Report request failed with status ${source.status}.`);
    source = await source.blob();
  }
  if (source instanceof Blob) {
    reportPdfObjectUrl = URL.createObjectURL(source);
    return { url: reportPdfObjectUrl, isSample };
  }
  if (source instanceof URL) source = source.href;
  if (source && typeof source === 'object' && typeof source.url === 'string') source = source.url;
  if (typeof source !== 'string' || !source.trim()) throw new Error('The report pipeline did not provide a PDF URL.');
  return { url: new URL(source, import.meta.url).href, isSample };
}

function setReportViewerState(title, message, isError = false) {
  const state = $('#reportViewerState');
  const spinner = state.querySelector('.pdf-loader');
  const retry = state.querySelector('.pdf-retry');
  if (retry) retry.remove();
  state.hidden = false;
  state.classList.toggle('is-error', isError);
  state.setAttribute('role', isError ? 'alert' : 'status');
  spinner.hidden = isError;
  state.querySelector('strong').textContent = title;
  $('#reportViewerMessage').textContent = message;
  if (isError) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pdf-retry';
    button.textContent = 'Try again';
    button.addEventListener('click', () => {
      if (reportCurrentSite) void loadReportPdf(reportCurrentSite);
    });
    state.append(button);
  }
}

function updateReportSiteCard(site) {
  const model = MODELS[site.model];
  const turbineCount = Array.isArray(site.turbines) ? site.turbines.length : Number(site.count) || 0;
  const targetCapacity = Number.isFinite(site.targetCapacityMW) ? site.targetCapacityMW
    : Number.isFinite(site.targetMW) ? site.targetMW : null;
  const configuredCapacity = model && turbineCount ? turbineCount * model.rated / 1000 : null;
  $('#reportSiteName').textContent = site.name || 'Unnamed site';
  $('#reportSiteCoords').textContent = Number.isFinite(site.lat) && Number.isFinite(site.lon)
    ? `${site.lat.toFixed(4)}°N, ${site.lon.toFixed(4)}°E`
    : 'Coordinates unavailable';
  $('#reportCapacityLabel').textContent = targetCapacity == null ? 'Configured capacity' : 'Target capacity';
  const capacity = targetCapacity ?? configuredCapacity;
  $('#reportSiteCapacity').textContent = Number.isFinite(capacity) ? `${fmt(capacity, 1)} MW` : '—';
}

function updateReportPdfLink(site, url) {
  const link = $('#reportDownload');
  const safeName = (site.name || 'site-report').normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'site-report';
  link.href = url;
  link.download = `AeolusAI-${safeName}.pdf`;
  link.setAttribute('aria-disabled', 'false');
}

function normalizePdfText(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function findPdfSectionPages(pageTexts) {
  return PDF_REPORT_SECTIONS.map(section => {
    const needles = section.matches.map(normalizePdfText);
    const index = pageTexts.findIndex(text => needles.some(needle => text.includes(needle)));
    return index < 0 ? null : index + 1;
  });
}

function renderReportNavigation() {
  const nav = $('#reportNav');
  nav.innerHTML = PDF_REPORT_SECTIONS.map((section, index) => {
    const available = reportSectionPages[index] != null;
    return `<button type="button" class="pdf-section-btn" data-report-section="${index}" aria-current="false"${available ? '' : ' disabled'}>
      <span class="pdf-section-icon"><i data-lucide="${section.icon}"></i></span>
      <span class="pdf-section-copy"><strong>${esc(section.title)}</strong><small>${esc(available ? section.subtitle : 'Section not found in this PDF')}</small></span>
    </button>`;
  }).join('');
  icons();
}

function currentReportSectionForPage(pageNumber) {
  let active = -1;
  reportSectionPages.forEach((startPage, index) => {
    if (startPage != null && startPage <= pageNumber) active = index;
  });
  return active;
}

function updateReportNavigationState() {
  const selected = reportSelectedSection >= 0 && reportSectionPages[reportSelectedSection] === reportCurrentPage
    ? reportSelectedSection
    : currentReportSectionForPage(reportCurrentPage);
  $('#reportNav').querySelectorAll('[data-report-section]').forEach(button => {
    button.setAttribute('aria-current', Number(button.dataset.reportSection) === selected ? 'page' : 'false');
  });
}

function reportScaleFor(record) {
  const scroll = $('#reportPdfScroll');
  const availableWidth = Math.max(140, scroll.clientWidth - 48);
  const availableHeight = Math.max(160, scroll.clientHeight - 48);
  const fitWidth = availableWidth / record.baseViewport.width;
  const scale = reportZoomMode === 'width' ? fitWidth
    : reportZoomMode === 'page' ? Math.min(fitWidth, availableHeight / record.baseViewport.height)
      : reportManualZoom;
  return clamp(scale, 0.35, 3.2);
}

function updateReportToolbar() {
  const loaded = !!reportPdfDocument;
  const total = reportPdfDocument?.numPages || 0;
  $('#reportPageInput').max = String(Math.max(total, 1));
  $('#reportPageInput').value = String(reportCurrentPage);
  $('#reportTotalPages').textContent = total ? String(total) : '—';
  $('#reportPrev').disabled = !loaded || reportCurrentPage <= 1;
  $('#reportNext').disabled = !loaded || reportCurrentPage >= total;
  ['#reportPageInput', '#reportZoomOut', '#reportZoomIn', '#reportFitWidth', '#reportFitPage', '#reportPrint', '#reportFullscreen'].forEach(selector => {
    $(selector).disabled = !loaded;
  });
  $('#reportFitWidth').setAttribute('aria-pressed', String(reportZoomMode === 'width'));
  $('#reportFitPage').setAttribute('aria-pressed', String(reportZoomMode === 'page'));
  if (loaded && reportPageRecords.length) {
    $('#reportZoomLabel').textContent = `${Math.round(reportScaleFor(reportPageRecords[0]) * 100)}%`;
  } else {
    $('#reportZoomLabel').textContent = '—';
  }
  updateReportNavigationState();
}

function renderPdfPage(record) {
  if (!record) return Promise.resolve(false);
  const scale = record.scale;
  if (record.renderTask && Math.abs(record.renderTaskScale - scale) < 0.001) return record.renderPromise || Promise.resolve(false);
  if (!record.renderTask && record.renderedScale && Math.abs(record.renderedScale - scale) < 0.001) return Promise.resolve(true);
  if (record.renderTask) {
    record.renderTask.cancel();
    record.renderTask = null;
    record.renderPromise = null;
  }
  const renderId = ++record.renderId;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = record.page.getViewport({ scale });
  const canvas = record.canvas;
  canvas.width = Math.ceil(viewport.width * pixelRatio);
  canvas.height = Math.ceil(viewport.height * pixelRatio);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    setReportViewerState('Could not render a PDF page', `Page ${record.number} has no available canvas context.`, true);
    return Promise.resolve(false);
  }
  const task = record.page.render({
    canvasContext: context,
    viewport,
    transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0],
  });
  record.renderTask = task;
  record.renderTaskScale = scale;
  const renderPromise = task.promise.then(() => {
    if (renderId !== record.renderId) return true;
    record.renderTask = null;
    record.renderedScale = scale;
    return true;
  }).catch(error => {
    if (renderId !== record.renderId || error?.name === 'RenderingCancelledException') return false;
    console.error(`Unable to render PDF page ${record.number}.`, error);
    setReportViewerState('Could not render the PDF page', `Page ${record.number} failed to render. Try loading the report again.`, true);
    return false;
  });
  record.renderPromise = renderPromise;
  return renderPromise;
}

function observePdfPages() {
  if (reportPageObserver) reportPageObserver.disconnect();
  const scroll = $('#reportPdfScroll');
  if (!('IntersectionObserver' in window)) {
    reportPageRecords.forEach(renderPdfPage);
    return;
  }
  reportPageObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) renderPdfPage(reportPageRecords[Number(entry.target.dataset.pageNumber) - 1]);
    });
  }, { root: scroll, rootMargin: '480px 0px' });
  reportPageRecords.forEach(record => reportPageObserver.observe(record.wrapper));
}

function layoutPdfPages() {
  if (!reportPdfDocument) return;
  reportPageRecords.forEach(record => {
    const scale = reportScaleFor(record);
    if (Math.abs(record.scale - scale) > 0.002) {
      if (record.renderTask) {
        record.renderTask.cancel();
        record.renderTask = null;
        record.renderPromise = null;
      }
      record.renderedScale = 0;
      record.scale = scale;
      const viewport = record.page.getViewport({ scale });
      record.wrapper.style.width = `${viewport.width}px`;
      record.wrapper.style.height = `${viewport.height}px`;
      record.canvas.width = Math.ceil(viewport.width * Math.min(window.devicePixelRatio || 1, 2));
      record.canvas.height = Math.ceil(viewport.height * Math.min(window.devicePixelRatio || 1, 2));
      record.canvas.style.width = `${viewport.width}px`;
      record.canvas.style.height = `${viewport.height}px`;
    }
  });
  observePdfPages();
  updateReportToolbar();
}

function scrollToPdfPage(pageNumber, smooth = true) {
  const record = reportPageRecords[pageNumber - 1];
  if (!record) return;
  reportCurrentPage = pageNumber;
  updateReportToolbar();
  const scroll = $('#reportPdfScroll');
  const top = record.wrapper.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop - 20;
  scroll.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
}

function updateCurrentPdfPage() {
  reportScrollFrame = 0;
  if (!reportPageRecords.length) return;
  const scroll = $('#reportPdfScroll');
  const bounds = scroll.getBoundingClientRect();
  const probe = bounds.top + Math.min(scroll.clientHeight * 0.34, 220);
  let closestPage = reportCurrentPage;
  let closestDistance = Infinity;
  reportPageRecords.forEach(record => {
    const rect = record.wrapper.getBoundingClientRect();
    if (rect.top <= probe && rect.bottom >= probe) {
      closestPage = record.number;
      closestDistance = 0;
    } else if (closestDistance > 0) {
      const distance = Math.min(Math.abs(rect.top - probe), Math.abs(rect.bottom - probe));
      if (distance < closestDistance) {
        closestDistance = distance;
        closestPage = record.number;
      }
    }
  });
  if (closestPage !== reportCurrentPage) {
    reportCurrentPage = closestPage;
    if (reportSelectedSection >= 0 && reportSectionPages[reportSelectedSection] !== closestPage) reportSelectedSection = -1;
    updateReportToolbar();
  }
}

function setReportZoom(mode) {
  reportZoomMode = mode;
  if (mode === 'width') $('#reportPdfScroll').scrollTop = 0;
  layoutPdfPages();
  scrollToPdfPage(reportCurrentPage, false);
}

function setReportPageFromInput() {
  if (!reportPdfDocument) return;
  const value = Number.parseInt($('#reportPageInput').value, 10);
  const page = Number.isFinite(value) ? clamp(value, 1, reportPdfDocument.numPages) : reportCurrentPage;
  scrollToPdfPage(page);
}

function jumpToReportSection(index) {
  const page = reportSectionPages[index];
  if (page == null) return;
  reportSelectedSection = index;
  scrollToPdfPage(page);
  $('#reportViewer').classList.remove('drawer-open');
  $('#reportMenu').setAttribute('aria-expanded', 'false');
}

function setReportSiteSourceLabel(site, isSample) {
  $('#reportSourceState').textContent = isSample
    ? 'Bundled sample PDF · Cox’s Bazar'
    : `Generated report · ${site.name || 'selected site'}`;
}

async function loadReportPdf(site) {
  const generation = ++reportLoadGeneration;
  if (reportPageObserver) reportPageObserver.disconnect();
  reportPageObserver = null;
  reportPageRecords.forEach(record => {
    if (record.renderTask) record.renderTask.cancel();
  });
  reportPageRecords = [];
  reportPdfDocument?.destroy().catch(error => console.warn('Could not release the previous PDF document.', error));
  reportPdfDocument = null;
  if (reportPdfObjectUrl) URL.revokeObjectURL(reportPdfObjectUrl);
  reportPdfObjectUrl = null;
  reportPdfUrl = '';
  reportSectionPages = [];
  reportCurrentPage = 1;
  reportSelectedSection = -1;
  $('#reportPdfPages').replaceChildren();
  $('#reportDownload').href = '#';
  $('#reportDownload').setAttribute('aria-disabled', 'true');
  $('#reportSourceState').textContent = 'Loading report PDF';
  updateReportToolbar();
  setReportViewerState('Loading assessment report', 'Preparing the original PDF pages…');

  try {
    const source = await resolveReportPdf(site);
    if (generation !== reportLoadGeneration) return;
    reportPdfUrl = source.url;
    setReportSiteSourceLabel(site, source.isSample);
    updateReportPdfLink(site, source.url);
    const pdfjs = await loadPdfJs();
    if (generation !== reportLoadGeneration) return;
    const loadingTask = pdfjs.getDocument({ url: source.url });
    loadingTask.onProgress = progress => {
      if (generation !== reportLoadGeneration || !progress.total) return;
      $('#reportViewerMessage').textContent = `Downloading report PDF · ${Math.round(progress.loaded / progress.total * 100)}%`;
    };
    const documentProxy = await loadingTask.promise;
    if (generation !== reportLoadGeneration) {
      await documentProxy.destroy();
      return;
    }
    reportPdfDocument = documentProxy;
    $('#reportTotalPages').textContent = String(documentProxy.numPages);
    const pageTexts = [];
    for (let number = 1; number <= documentProxy.numPages; number += 1) {
      const page = await documentProxy.getPage(number);
      if (generation !== reportLoadGeneration) return;
      const text = await page.getTextContent();
      pageTexts.push(normalizePdfText(text.items.map(item => item.str || '').join(' ')));
      reportPageRecords.push({
        number, page, baseViewport: page.getViewport({ scale: 1 }), wrapper: null, canvas: null,
        scale: 0, renderedScale: 0, renderTask: null, renderPromise: null, renderTaskScale: 0, renderId: 0,
      });
      $('#reportViewerMessage').textContent = `Indexing report sections · page ${number} of ${documentProxy.numPages}`;
    }
    if (generation !== reportLoadGeneration) return;

    reportSectionPages = findPdfSectionPages(pageTexts);
    renderReportNavigation();
    const fragment = document.createDocumentFragment();
    reportPageRecords.forEach(record => {
      const wrapper = document.createElement('div');
      wrapper.className = 'pdf-page-sheet';
      wrapper.dataset.pageNumber = String(record.number);
      wrapper.setAttribute('aria-label', `PDF page ${record.number} of ${documentProxy.numPages}`);
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Original PDF page ${record.number}`);
      wrapper.append(canvas);
      record.wrapper = wrapper;
      record.canvas = canvas;
      fragment.append(wrapper);
    });
    $('#reportPdfPages').replaceChildren(fragment);
    reportZoomMode = 'width';
    layoutPdfPages();
    void renderPdfPage(reportPageRecords[0]);
    if (generation !== reportLoadGeneration) return;
    setReportViewerState('', '');
    $('#reportViewerState').hidden = true;
    scrollToPdfPage(1, false);
  } catch (error) {
    if (generation !== reportLoadGeneration) return;
    console.error('Unable to load the assessment report PDF.', error);
    $('#reportSourceState').textContent = 'No report attached';
    setReportViewerState('Assessment report unavailable', error instanceof Error ? error.message : 'Check the report URL and network connection, then try again.', true);
  }
}

function openSiteReport(site) {
  const dialog = $('#reportDialog');
  if (!site || !dialog) return;
  reportInvoker = $('#reportRailBtn');
  reportCurrentSite = site;
  // Opening the report again retries wind data that failed to load.
  reportYears.forEach((entry, key) => { if (entry.status === 'error') reportYears.delete(key); });
  reportMonthKey = null;
  dashboardActiveView = 'overview';
  updateReportSiteCard(site);
  renderAssessmentDashboard(site);
  setReportWorkspaceView('dashboard');
  $('#reportViewer').classList.remove('drawer-open');
  $('#reportMenu').setAttribute('aria-expanded', 'false');
  if (!dialog.open) dialog.showModal();
  $('#reportClose').focus();
  icons();
  void loadReportPdf(site);
}

async function printReportPdf() {
  if (!reportPdfDocument) return;
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    toast('Allow pop-ups to print this report.');
    return;
  }
  const printButton = $('#reportPrint');
  const sourceLabel = $('#reportSourceState');
  const previousLabel = sourceLabel.textContent;
  printButton.disabled = true;
  sourceLabel.textContent = 'Preparing print pages…';
  try {
    const printDocument = printWindow.document;
    printDocument.open();
    printDocument.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(reportCurrentSite?.name || 'AeolusAI report')}</title><style>@page{margin:0}html,body{margin:0;background:#fff}img{display:block;width:100%;height:auto;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}</style></head><body></body></html>`);
    printDocument.close();
    for (const record of reportPageRecords) {
      const viewport = record.page.getViewport({ scale: 2.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error(`Could not prepare page ${record.number} for printing.`);
      await record.page.render({ canvasContext: context, viewport }).promise;
      const image = printDocument.createElement('img');
      image.alt = `Report page ${record.number}`;
      image.src = canvas.toDataURL('image/png');
      printDocument.body.append(image);
      canvas.width = 0;
      canvas.height = 0;
    }
    await Promise.all(Array.from(printDocument.images, image => image.decode()));
    printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    console.error('Unable to prepare the report for printing.', error);
    printWindow.close();
    toast('Could not prepare the PDF for printing. Download the original PDF instead.');
  } finally {
    sourceLabel.textContent = previousLabel;
    updateReportToolbar();
  }
}

async function downloadReportPdf() {
  if (!reportPdfDocument || reportDownloadPending) return;
  reportDownloadPending = true;
  const link = $('#reportDownload');
  link.setAttribute('aria-disabled', 'true');
  try {
    const data = await reportPdfDocument.getData();
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = link.download || 'AeolusAI-report.pdf';
    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    console.error('Unable to download the original assessment PDF.', error);
    toast('Could not download the report. Try again or use the browser print command.');
  } finally {
    reportDownloadPending = false;
    link.setAttribute('aria-disabled', reportPdfDocument ? 'false' : 'true');
  }
}

async function toggleReportFullscreen() {
  const dialog = $('#reportDialog');
  try {
    if (document.fullscreenElement === dialog) {
      await document.exitFullscreen();
    } else {
      await dialog.requestFullscreen();
    }
  } catch (error) {
    console.error('Unable to change report full-screen mode.', error);
    toast('Full-screen mode is unavailable in this browser.');
  }
}

$('#reportClose').addEventListener('click', () => $('#reportDialog').close());
$('#reportTourClose').addEventListener('click', () => $('#reportClose').click());
$('#dashboardViewToggle').addEventListener('click', () => {
  setReportWorkspaceView($('#reportViewer').hidden ? 'pdf' : 'dashboard');
});
$('#dashboardNav').addEventListener('click', event => {
  const button = event.target.closest('[data-dashboard-view]');
  if (!button) return;
  dashboardActiveView = button.dataset.dashboardView;
  renderAssessmentDashboard(reportCurrentSite);
});
$('#dashboardSiteSelect').addEventListener('change', event => {
  const site = store.site(event.target.value);
  if (site) store.selectSite(site.id);
});
function activateDashboardElement(target) {
  const point = target.closest('[data-dashboard-hour]');
  if (point) {
    const site = store.site();
    if (site && site.wind.data) store.setWindHour(site.id, Number(point.dataset.dashboardHour));
    return true;
  }
  const picked = target.closest('[data-report-month]');
  if (picked) {
    reportMonthKey = picked.dataset.reportMonth;
    const tag = picked.tagName.toLowerCase();
    renderAssessmentDashboard(reportCurrentSite);
    $(`#dashboardContent ${tag}[data-report-month="${reportMonthKey}"]`)?.focus({ preventScroll: true });
    return true;
  }
  const turbine = target.closest('[data-dashboard-turbine]');
  if (!turbine) return false;
  store.selectTurbine(turbine.dataset.dashboardTurbine, store.site()?.id, 'dashboard');
  return true;
}
$('#dashboardContent').addEventListener('click', event => {
  activateDashboardElement(event.target);
});
$('#dashboardContent').addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const target = event.target.closest('[data-dashboard-hour], [data-dashboard-turbine], [data-report-month]');
  if (!target) return;
  event.preventDefault();
  activateDashboardElement(target);
});
$('#reportPrev').addEventListener('click', () => scrollToPdfPage(Math.max(1, reportCurrentPage - 1)));
$('#reportNext').addEventListener('click', () => scrollToPdfPage(Math.min(reportPdfDocument?.numPages || 1, reportCurrentPage + 1)));
$('#reportPageInput').addEventListener('change', setReportPageFromInput);
$('#reportPageInput').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    setReportPageFromInput();
    $('#reportPageInput').blur();
  }
});
$('#reportZoomIn').addEventListener('click', () => {
  if (!reportPageRecords.length) return;
  const currentScale = reportScaleFor(reportPageRecords[0]);
  reportZoomMode = 'manual';
  reportManualZoom = clamp(currentScale + 0.15, 0.35, 3.2);
  layoutPdfPages();
  scrollToPdfPage(reportCurrentPage, false);
});
$('#reportZoomOut').addEventListener('click', () => {
  if (!reportPageRecords.length) return;
  const currentScale = reportScaleFor(reportPageRecords[0]);
  reportZoomMode = 'manual';
  reportManualZoom = clamp(currentScale - 0.15, 0.35, 3.2);
  layoutPdfPages();
  scrollToPdfPage(reportCurrentPage, false);
});
$('#reportFitWidth').addEventListener('click', () => setReportZoom('width'));
$('#reportFitPage').addEventListener('click', () => setReportZoom('page'));
$('#reportPrint').addEventListener('click', () => { void printReportPdf(); });
$('#reportFullscreen').addEventListener('click', () => { void toggleReportFullscreen(); });
$('#reportDownload').addEventListener('click', event => {
  event.preventDefault();
  void downloadReportPdf();
});
$('#reportMenu').addEventListener('click', () => {
  const open = !$('#reportViewer').classList.contains('drawer-open');
  $('#reportViewer').classList.toggle('drawer-open', open);
  $('#reportMenu').setAttribute('aria-expanded', String(open));
});
$('#reportSidebarScrim').addEventListener('click', () => {
  $('#reportViewer').classList.remove('drawer-open');
  $('#reportMenu').setAttribute('aria-expanded', 'false');
});
$('#reportNav').addEventListener('click', event => {
  const button = event.target.closest('[data-report-section]');
  if (button && !button.disabled) jumpToReportSection(Number(button.dataset.reportSection));
});
$('#reportPdfScroll').addEventListener('scroll', () => {
  if (!reportScrollFrame) reportScrollFrame = requestAnimationFrame(updateCurrentPdfPage);
}, { passive: true });
$('#reportDialog').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    $('#reportDialog').close();
    return;
  }
  if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (event.key === 'ArrowLeft' && reportPdfDocument) {
    event.preventDefault();
    scrollToPdfPage(Math.max(1, reportCurrentPage - 1));
  } else if (event.key === 'ArrowRight' && reportPdfDocument) {
    event.preventDefault();
    scrollToPdfPage(Math.min(reportPdfDocument.numPages, reportCurrentPage + 1));
  }
});
$('#reportDialog').addEventListener('cancel', event => {
  event.preventDefault();
  $('#reportDialog').close();
});
$('#reportDialog').addEventListener('close', () => {
  $('#reportTourFinish').hidden = true;
  $('#reportClose').classList.remove('dashboard-tour-target');
  reportLoadGeneration += 1;
  if (reportPageObserver) reportPageObserver.disconnect();
  reportPageObserver = null;
  reportPageRecords.forEach(record => {
    if (record.renderTask) record.renderTask.cancel();
  });
  if (reportPdfDocument) reportPdfDocument.destroy().catch(error => console.warn('Could not release the report PDF document.', error));
  reportPdfDocument = null;
  reportPageRecords = [];
  if (reportPdfObjectUrl) URL.revokeObjectURL(reportPdfObjectUrl);
  reportPdfObjectUrl = null;
  reportPdfUrl = '';
  reportCurrentSite = null;
  $('#reportPdfPages').replaceChildren();
  if (document.fullscreenElement === $('#reportDialog')) document.exitFullscreen().catch(error => console.warn('Could not exit report full-screen mode.', error));
  if (reportInvoker?.isConnected) reportInvoker.focus();
  reportInvoker = null;
});
const reportPdfResizeObserver = new ResizeObserver(() => layoutPdfPages());
reportPdfResizeObserver.observe($('#reportPdfScroll'));
document.addEventListener('fullscreenchange', () => {
  const fullscreen = document.fullscreenElement === $('#reportDialog');
  $('#reportFullscreen').setAttribute('aria-label', fullscreen ? 'Exit full screen' : 'Enter full screen');
  $('#reportFullscreen').setAttribute('title', fullscreen ? 'Exit full screen' : 'Full screen');
  $('#reportFullscreen').innerHTML = `<i data-lucide="${fullscreen ? 'minimize' : 'maximize'}"></i>`;
  icons();
});

/* ---------- charts ---------- */
function windChart(s) {
  const d = s.wind.data, m = MODELS[s.model], k = Math.pow(m.H / 100, SHEAR), v = d.s100.map(x => x * k);
  const W = 312, H = 124, L = 26, R = 6, T = 8, B = 18, n = v.length;
  const vmax = Math.max(15, Math.ceil(Math.max(...v) / 5) * 5);
  const X = i => L + i / (n - 1) * (W - L - R), Y = y => T + (1 - y / vmax) * (H - T - B);
  const line = v.map((y, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(y).toFixed(1)}`).join('');
  const area = `${line}L${X(n - 1)},${Y(0)}L${X(0)},${Y(0)}Z`;
  let grid = '';
  for (let y = 0; y <= vmax; y += 5) grid += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--chart-grid)"/><text x="${L - 5}" y="${Y(y) + 3}" text-anchor="end" font-size="9" fill="var(--muted)" font-family="IBM Plex Mono">${y}</text>`;
  d.time.forEach((t, i) => { const hr = new Date(t).getUTCHours(); if (hr % 12 === 0) grid += `<line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${H - B}" stroke="var(--chart-grid)"/><text x="${X(i)}" y="${H - 5}" text-anchor="middle" font-size="9" fill="var(--muted)" font-family="IBM Plex Mono">${hr ? '12:00' : new Date(t).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</text>`; });
  const ref = (y, lbl, c) => `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" stroke="${c}" stroke-dasharray="3 3" opacity=".8"/><text x="${W - R - 2}" y="${Y(y) - 3}" text-anchor="end" font-size="8.5" fill="${c}">${lbl}</text>`;
  const hx = X(s.wind.hour);
  const stops = WIND_STOPS.filter(([sv]) => sv <= vmax).map(([sv, c]) => `<stop offset="${(1 - sv / vmax) * 100}%" stop-color="rgb(${c.join(',')})"/>`).reverse().join('');
  return `<div class="chart"><div class="cap"><span>Hub-height wind · next 48 h (m/s)</span><span>UTC</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="48 hour hub height wind forecast"><defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient><linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".22"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path d="${area}" fill="url(#wa)"/>${ref(m.vin, 'cut-in', 'var(--muted)')}${ref(m.vr, 'rated', 'var(--warn)')}
    <path d="${line}" fill="none" stroke="url(#wg)" stroke-width="2" stroke-linejoin="round"/>
    <line x1="${hx}" x2="${hx}" y1="${T}" y2="${H - B}" stroke="var(--text)" stroke-width="1" opacity=".7"/><circle cx="${hx}" cy="${Y(v[s.wind.hour])}" r="3.5" fill="var(--panel)" stroke="var(--text)" stroke-width="1.5"/></svg></div>`;
}
function windRose(s, caption) {
  const d = s.wind.data, k = Math.pow(MODELS[s.model].H / 100, SHEAR), bins = [4, 8, 12, Infinity], cols = [windCss(2), windCss(6), windCss(10), windCss(15)];
  const sec = Array.from({ length: 16 }, () => [0, 0, 0, 0]);
  d.d100.forEach((dir, i) => { const v = d.s100[i] * k, si = Math.round(dir / 22.5) % 16, bi = bins.findIndex(b => v < b); sec[si][bi]++; });
  const tot = d.d100.length, mx = Math.max(...sec.map(x => x.reduce((a, b) => a + b, 0))) || 1;
  const C = 66, Rm = 56, arc = (r0, r1, a0, a1) => { const p = (r, a) => `${(C + r * Math.sin(a)).toFixed(2)},${(C - r * Math.cos(a)).toFixed(2)}`; return `M${p(r0, a0)}L${p(r1, a0)}A${r1},${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 0 0 ${p(r0, a0)}Z`; };
  let g = '';
  [0.33, 0.66, 1].forEach(f => g += `<circle cx="${C}" cy="${C}" r="${Rm * f}" fill="none" stroke="var(--chart-grid)"/>`);
  sec.forEach((b, i) => {
    const a0 = (i * 22.5 - 10) * DEG, a1 = (i * 22.5 + 10) * DEG; let acc = 0;
    b.forEach((c, j) => { if (!c) return; const r0 = 4 + acc / mx * (Rm - 4); acc += c; const r1 = 4 + acc / mx * (Rm - 4); g += `<path d="${arc(r0, r1, a0, a1)}" fill="${cols[j]}" opacity=".9"/>`; });
  });
  ['N', 'E', 'S', 'W'].forEach((l, i) => { const a = i * 90 * DEG; g += `<text x="${C + (Rm + 8) * Math.sin(a)}" y="${C - (Rm + 8) * Math.cos(a) + 3}" text-anchor="middle" font-size="9" fill="var(--muted)">${l}</text>`; });
  return `<div class="rose-wrap"><svg viewBox="-6 -6 144 144" role="img" aria-label="Wind rose">${g}</svg><div class="rose-leg"><b style="color:var(--text);font-weight:500">Direction distribution</b><span style="color:var(--muted)">${caption || `${tot} forecast hours, hub height. Not long-term climatology.`}</span>${['< 4', '4–8', '8–12', '≥ 12'].map((l, j) => `<span><i style="background:${cols[j]}"></i>${l} m/s</span>`).join('')}<span style="color:var(--muted)">Outer ring = ${Math.round(mx / tot * 100)}% of hours</span></div></div>`;
}

/* ---------- WebGL fallback: schematic plan of the selected site ---------- */
function renderFallback() {
  const s = store.site(), el = $('#fallback'); el.hidden = false;
  let plan = '';
  if (s) {
    const f = Geo.frame(s.lat, s.lon), R = s.radius * 1.15;
    const pts = s.turbines.map(t => { const p = f.toLocal(t.lat, t.lon); return `<circle cx="${p.x}" cy="${p.z}" r="${R / 90}" fill="${t.manual ? '#f2b350' : '#e8eef3'}"/><text x="${p.x}" y="${p.z - R / 55}" font-size="${R / 45}" fill="#9fb0bf" text-anchor="middle">${t.id}</text>`; }).join('');
    plan = `<svg class="plan" viewBox="${-R} ${-R} ${2 * R} ${2 * R}"><circle r="${s.radius}" fill="rgba(54,207,192,.06)" stroke="${s.color}" stroke-width="${R / 250}"/>${pts}<text x="0" y="${-s.radius - R / 30}" fill="#e3eaf0" font-size="${R / 30}" text-anchor="middle">${esc(s.name)} — schematic plan (north up)</text></svg>`;
  }
  el.innerHTML = `<div class="box" style="padding-top:24px"><i data-lucide="monitor-x"></i><h4>WebGL is unavailable in this browser</h4>The interactive map and 3D digital twin need WebGL. Site configuration, layout, wind analysis and data still work; a schematic layout plan is shown instead. Try enabling hardware acceleration or another browser.</div>${plan}`;
  icons();
}

/* ---------- scene settings popover ---------- */
function renderSceneSettings() {
  const sc = app.scene, el = $('#sceneSettings');
  el.innerHTML = `<div class="field"><label>Lighting</label><select class="input" id="ssLight">${Object.entries(LIGHTING).map(([k, v]) => `<option value="${k}" ${k === sc.lighting ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
    <div class="field"><label>Vertical exaggeration</label><select class="input" id="ssExag">${[1, 1.5, 2, 3].map(v => `<option value="${v}" ${v === sc.exag ? 'selected' : ''}>${v.toFixed(1)}×${v === 1 ? ' — true scale' : ''}</option>`).join('')}</select></div>
    <p class="note">Quality: <b>${sc.qName}</b> (${app.qualityMode === 'auto' ? 'auto' : 'manual'}) · shadows ${sc.Q.shadows ? 'on' : 'off'} · ${sc.Q.segs}² terrain grid · ${sc.Q.particles} flow particles.</p>`;
  $('#ssLight').onchange = e => { sc.lighting = e.target.value; sc.applyLighting(); sc.renderTitle(); };
  $('#ssExag').onchange = e => { sc.exag = +e.target.value; if (sc.data) { sc.buildTerrain(); sc.buildBoundary(); sc.placeAllTurbines(); sc.buildParticles(); sc.renderTitle(); sc.preset('reset', 600); } };
}

/* ---------- card for a clicked turbine (map and 3D) or site name (map); tid is null for a site ---------- */
const TurbineCard = (() => {
  let popup = null, floating = null, frame = 0, open = null; // open: { siteId, tid, view }

  const current = () => {
    const site = open && store.site(open.siteId);
    if (!site || store.selSite !== site.id) return null;
    const turbine = open.tid === null ? null : site.turbines.find(t => t.id === open.tid);
    return turbine !== undefined ? { site, turbine, model: MODELS[site.model], wind: siteWind(site) } : null;
  };
  const statusOf = (model, wind) => !wind.available ? ['none', 'No wind data']
    : wind.hub >= model.vout ? ['strong', 'Stopped · wind too strong']
      : wind.hub < model.vin ? ['low', 'Idle · wind too low'] : ['on', 'Generating'];

  const menuHtml = isSite => [['analyze', 'sparkles', isSite ? 'Analyze site' : 'Analyze turbine'], ['compare', 'arrow-left-right', 'Compare nearby'], ['details', 'eye', 'View details'], ['monthly', 'calendar', 'Monthly energy']]
    .map(([action, icon, label]) => `<button type="button" data-card="${action}"><i data-lucide="${icon}"></i>${label}</button>`).join('');

  function compareHtml({ site, turbine, model }) {
    const scene = store.scene.siteId === site.id ? store.scene : null;
    const others = site.turbines.filter(t => t.id !== turbine.id)
      .map(t => ({ t, distance: Geo.distance(turbine.lat, turbine.lon, t.lat, t.lon) }))
      .sort((a, b) => a.distance - b.distance).slice(0, 3);
    const row = (t, distance) => {
      const wet = scene?.waterAt ? scene.waterAt(t.lat, t.lon) : null;
      const ground = scene?.data?.dem?.ok && wet !== true ? `${fmt(scene.data.dem.sample(t.lat, t.lon), 0)} m` : '—';
      return `<tr><td>${distance === null ? `<b>${esc(t.id)}</b>` : `<button type="button" data-turbine="${esc(t.id)}">${esc(t.id)}</button>`}</td>
        <td>${distance === null ? 'this one' : `${fmt(distance, 0)} m · ${fmt(distance / model.D, 1)} D`}</td><td>${ground}</td><td>${wet === true ? 'Water' : wet === false ? 'Land' : '—'}</td></tr>`;
    };
    if (!others.length) return '<p>There is no other turbine on this site.</p>';
    return `<table><thead><tr><th>Turbine</th><th>Distance</th><th>Ground</th><th>Surface</th></tr></thead><tbody>${row(turbine, null)}${others.map(o => row(o.t, o.distance)).join('')}</tbody></table>
      <p>Power is the same for each, because wake effects are not calculated.</p>`;
  }

  function monthlyHtml({ site, turbine }) {
    const year = reportYear(site);
    if (year.status === 'loading') { year.ready.then(() => { if (open?.view === 'monthly') render(); }); return '<p>Loading 12 months of wind…</p>'; }
    if (year.status !== 'ok') return `<p>Wind history is unavailable: ${esc(year.error)}. Open the report once to try again.</p>`;
    const rows = monthStats(site, year.months).map(item => ({ key: item.key, mwh: item.energy / (turbine ? site.turbines.length : 1) }));
    const top = Math.max(...rows.map(r => r.mwh)) || 1;
    return `<ul>${rows.map(r => `<li><span>${esc(monthName(r.key, { month: 'short', year: '2-digit' }))}</span><em><i style="width:${Math.round(r.mwh / top * 100)}%"></i></em><b>${mwh(r.mwh)} MWh</b></li>`).join('')}</ul>
      <p>12 months: <b>${mwh(rows.reduce((sum, r) => sum + r.mwh, 0))} MWh</b>. Gross estimate from modelled wind. ${turbine ? 'Each turbine here gets the same figure.' : 'Wake and electrical losses are not taken off.'}</p>`;
  }

  const mwh = value => Math.round(value).toLocaleString('en-US');
  const capacity = site => fmt(app.capacityMW(site), 1);
  const otherSites = site => store.sites.filter(o => o.id !== site.id)
    .map(o => ({ o, km: Geo.distance(site.lat, site.lon, o.lat, o.lon) / 1000 }))
    .sort((a, b) => a.km - b.km).slice(0, 3);

  function siteCompareHtml({ site }) {
    const others = otherSites(site);
    if (!others.length) return '<p>There is no other site to compare with.</p>';
    const row = (o, km) => {
      const wind = siteWind(o);
      return `<tr><td>${km === null ? `<b>${esc(o.name)}</b>` : `<button type="button" data-site="${esc(o.id)}">${esc(o.name)}</button>`}</td>
        <td>${km === null ? 'this one' : `${fmt(km, 0)} km`}</td><td>${capacity(o)} MW</td><td>${wind.available ? `${fmt(wind.hub, 1)} m/s` : '—'}</td></tr>`;
    };
    return `<table><thead><tr><th>Site</th><th>Distance</th><th>Size</th><th>Wind</th></tr></thead><tbody>${row(site, null)}${others.map(x => row(x.o, x.km)).join('')}</tbody></table>
      <p>Wind is at hub height for the selected forecast hour.</p>`;
  }

  function analyzeSite({ site, model, wind }) {
    const year = reportYear(site), nearest = otherSites(site)[0];
    const months = year.status === 'ok' ? monthStats(site, year.months) : [];
    const last = months[months.length - 1];
    const power = wind.available ? powerKW(model, wind.hub) * site.turbines.length / 1000 : NaN;
    const lines = [
      `**${site.name}**`,
      `• ${statusOf(model, wind)[1]}`,
      `• ${site.turbines.length} turbines, **${capacity(site)} MW** installed, site radius ${fmt(site.radius / 1000, 2)} km`,
      wind.available ? `• Wind at ${model.H} m hub: **${fmt(wind.hub, 1)} m/s** from ${Math.round(wind.dir)}° ${compassName(wind.dir)}` : '• Wind data is not loaded.',
      wind.available ? `• Estimated output now: **${fmt(power, 1)} MW**` : null,
      last ? `• ${monthName(last.key)}: about **${mwh(last.energy)} MWh** gross` : null,
      months.length ? `• Last ${months.length} months: about **${mwh(months.reduce((sum, m) => sum + m.energy, 0))} MWh** gross` : null,
      nearest ? `• Closest other site: ${nearest.o.name}, ${fmt(nearest.km, 0)} km` : null,
      '_Estimates from modelled wind, before wake and electrical losses._',
    ].filter(Boolean).join('\n');
    const tab = $('#assistantTab');
    if (tab.getAttribute('aria-pressed') !== 'true') tab.click();
    Assistant.report(`Analyze site ${site.name}`, lines);
  }

  function analyze({ site, turbine, model, wind }) {
    const nearest = nearestNeighbour(site, turbine), spacing = nearest.dist / model.D;
    const power = wind.available ? powerKW(model, wind.hub) : NaN;
    const year = reportYear(site);
    const last = year.status === 'ok' ? monthStats(site, year.months.slice(-1))[0] : null;
    const lines = [
      `**${turbine.id} · ${site.name}**`,
      `• ${statusOf(model, wind)[1]}`,
      wind.available ? `• Wind at ${model.H} m hub: **${fmt(wind.hub, 1)} m/s** from ${Math.round(wind.dir)}° ${compassName(wind.dir)} (starts at ${model.vin}, full power at ${model.vr}, stops at ${model.vout} m/s)` : '• Wind data is not loaded.',
      wind.available ? `• Estimated output now: **${fmt(power, 0)} kW** (${fmt(power / model.rated * 100, 0)}% of ${fmt(model.rated / 1000, 1)} MW)` : null,
      nearest.id ? `• Closest turbine: ${nearest.id}, ${fmt(nearest.dist, 0)} m (${fmt(spacing, 1)} rotor widths)${spacing < 2.5 ? '. That is tight, so expect wake losses.' : ''}` : null,
      last ? `• ${monthName(last.key)}: about **${Math.round(last.energy / site.turbines.length).toLocaleString('en-US')} MWh** gross` : null,
      '_Estimates from modelled wind, before wake and electrical losses._',
    ].filter(Boolean).join('\n');
    const tab = $('#assistantTab');
    if (tab.getAttribute('aria-pressed') !== 'true') tab.click();
    Assistant.report(`Analyze turbine ${turbine.id}`, lines);
  }

  function act(action) {
    const data = current();
    if (!data) return close();
    if (action === 'analyze') { close(); (data.turbine ? analyze : analyzeSite)(data); }
    else if (action === 'details') {
      close();
      const tab = $('#overviewTab');
      if (tab.getAttribute('aria-pressed') !== 'true') tab.click();
      setTimeout(() => $(data.turbine ? '#turbineSec' : '#summaryMain').scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' }), 350);
    } else { open.view = action; render(); }
  }

  function render() {
    if (!open || !app.map) return;
    const data = current();
    if (!data) { close(); return; }
    const { site, turbine, model, wind } = data, [tone, label] = statusOf(model, wind);
    if (!turbine && app.view === '3d') { close(); return; } // the site name is only on the map
    const titles = { compare: 'Compare nearby', monthly: 'Monthly energy' };
    const box = document.createElement('div');
    box.innerHTML = `<div class="tc-head"><span class="tc-dot is-${tone}"></span><div><b>${turbine ? `Turbine ${esc(turbine.id)}` : esc(site.name)}</b><small>${turbine ? label : `${label} · ${capacity(site)} MW`}</small></div>
        <button type="button" data-card="close" aria-label="Close card"><i data-lucide="x"></i></button></div>
      <div class="tc-body">${open.view === 'menu' ? menuHtml(!turbine)
        : `<button type="button" data-card="menu"><i data-lucide="chevron-left"></i>${titles[open.view]}</button>${open.view === 'compare' ? (turbine ? compareHtml : siteCompareHtml)(data) : monthlyHtml(data)}`}</div>`;
    box.addEventListener('click', event => {
      const other = event.target.closest('[data-turbine]');
      if (other) { const siteId = open.siteId, tid = other.dataset.turbine; store.selectTurbine(tid, siteId, 'map'); show(siteId, tid); return; }
      const site = event.target.closest('[data-site]');
      if (site) { const id = site.dataset.site; store.selectSite(id); show(id, null); return; }
      const button = event.target.closest('[data-card]');
      if (!button) return;
      if (button.dataset.card === 'close') close(); else act(button.dataset.card);
    });
    if (app.view === '3d') {
      popup?.remove();
      if (!floating?.isConnected) {
        floating = document.createElement('div'); floating.className = 'turbine-pop is-3d';
        $('#scenePane').appendChild(floating);
      }
      floating.replaceChildren(box);
    } else {
      floating?.remove();
      if (popup && popup.forSite !== !turbine) { popup.remove(); popup = null; }
      if (!popup) {
        popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'turbine-pop', offset: turbine ? 18 : 0, maxWidth: 'none', ...(turbine ? {} : { anchor: 'top' }) });
        popup.forSite = !turbine;
      }
      const [lon, lat] = turbine ? [turbine.lon, turbine.lat] : Geo.destination(site.lat, site.lon, 0, site.radius);
      popup.setLngLat([lon, lat]).setDOMContent(box);
      if (!popup.isOpen()) popup.addTo(app.map.map);
    }
    icons();
    follow();
  }

  /* Every frame: move the 3D card with its turbine, and move the card across when the view changes. */
  function follow() {
    cancelAnimationFrame(frame);
    if (!open) return;
    if ((app.view === '3d') !== Boolean(floating?.isConnected)) { render(); return; }
    const data = floating?.isConnected && current(), scene = app.scene, group = data && scene?.turbines.get(open.tid);
    if (floating?.isConnected) {
      const point = group && new THREE.Vector3(group.position.x, group.position.y + data.model.H, group.position.z).project(scene.camera);
      const visible = point && point.z < 1 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05;
      floating.style.visibility = visible ? '' : 'hidden';
      if (visible) {
        const width = scene.el.clientWidth, height = scene.el.clientHeight, w = floating.offsetWidth, h = floating.offsetHeight;
        const x = (point.x + 1) / 2 * width, y = (1 - point.y) / 2 * height;
        const left = x + 26 + w > width - 130 ? x - w - 26 : x + 26; // keep clear of the toolbar and icon bar
        floating.style.transform = `translate(${Math.round(clamp(left, 8, Math.max(8, width - w - 8)))}px, ${Math.round(clamp(y - 30, 8, Math.max(8, height - h - 8)))}px)`;
      }
    }
    frame = requestAnimationFrame(follow);
  }

  function show(siteId, tid) { open = { siteId, tid, view: 'menu' }; app.map?.popup.remove(); render(); }
  function close() { open = null; cancelAnimationFrame(frame); popup?.remove(); floating?.remove(); }

  store.on('turbine:selected', ({ tid }) => { if (open && open.tid !== tid) close(); });
  store.on('site:selected', close);
  store.on('sites', () => { if (open) render(); });
  store.on('wind', () => { if (open) render(); });
  return { show, close, isFor: tid => open?.tid === tid };
})();

/* ============================================================
   Boot
   ============================================================ */
function boot() {
  app.capacityMW = s => s.turbines.length * MODELS[s.model].rated / 1000; // used by js/features/finance.js
  window.app = app; window.store = store; app.toast = toast;
  app.siteSync = SiteSync;
  app.assistant = Assistant;
  const gl = webglAvailable();
  DEFAULT_SITES.forEach(o => store.addSite({ ...o, isSample: true }));
  // events → views (both views read the same store)
  store.on('sites', p => {
    app.map?.refresh();
    const sc = app.scene, s = store.site(p.siteId);
    if (sc && s && sc.site?.id === s.id) {
      if (p.reason === 'location') { sc.loadSite(s, { fly: true }); app.map?.fitSite(s); }
      else if (p.reason === 'radius') {
        const E = sc.extentFor(s);
        if (sc.E && (E > sc.E * 1.02 || E < sc.E * 0.62)) { sc.rebuildTurbines(); reloadTerrain(s); } else { sc.buildBoundary(); sc.rebuildTurbines(); }
      } else if (p.reason === 'model') { sc.rebuildTurbines(); sc.buildParticles(); sc.placeSun(); }
      else if (p.reason === 'count' || p.reason === 'layout') sc.rebuildTurbines();
      else if (p.reason === 'meta') sc.renderTitle();
    }
    if (p.reason === 'remove' && !store.sites.length) { sc?.loadSite(null); }
    app.schedule('crumb', 'sites', 'summary', 'turbine', 'table', 'windCharts', 'windReadout');
    UI.config(p.src === 'config');
    if (!gl) renderFallback();
  });
  store.on('site:selected', () => {
    const s = store.site();
    app.map?.refresh(); if (s) app.map?.fitSite(s); else app.map?.fitRegion();
    app.scene?.loadSite(s, { fly: true });
    UI.all();
    if (!gl) renderFallback();
  });
  store.on('turbine:selected', p => {
    app.map?.refresh({ boundary: false });
    app.scene?.setSelection(p.tid);
    const t = store.turbine();
    if (t && p.src === 'scene' && app.map && app.view !== '3d') {
      const b = app.map.map.getBounds(); if (!b.contains([t.lon, t.lat])) app.map.map.easeTo({ center: [t.lon, t.lat], duration: 700 });
    }
    app.schedule('turbine', 'table');
  });
  store.on('turbine:moved', p => {
    app.map?.refresh({ boundary: false });
    const s = store.site(p.siteId), t = s?.turbines.find(x => x.id === p.tid);
    if (t && app.scene?.site?.id === p.siteId) app.scene.placeTurbine(t);
    app.schedule('turbine', 'summary'); if (p.final) { app.schedule('table'); app.scene?.renderTitle(); }
    if (!gl) renderFallback();
  });
  store.on('wind', p => {
    const s = store.site();
    if (p.siteId === store.selSite && s) {
      app.scene?.setWind(siteWind(s));
      app.map?.refreshWind();
      if (p.src === 'fetch' || p.src === 'toggle') app.schedule('windControls', 'config');
      app.schedule('windReadout', 'windCharts', 'summary', 'turbine', 'table');
      if (p.src === 'fetch' && s.wind.status === 'ok' && !s.layoutAligned) UI.config(false);
    }
    app.schedule('sites');
  });
  store.on('scene:data', () => app.schedule('summary', 'turbine', 'table'));
  
  const reloadTerrain = debounce(s => { if (store.site()?.id === s.id) app.scene.loadSite(s, { keepCamera: true }); }, 650);

  // views
  if (gl) {
    try { app.map = new MapView($('#map'), store); } catch (e) { console.error(e); toast('Map failed to initialise: ' + e.message, 'err', 9000); }
    try {
      app.scene = new SceneView($('#scene'), store);
      app.setQuality('auto');
      app.scene.loadSite(store.site(), { fly: true });
      app.scene.start();
    } catch (e) { console.error(e); app.scene = null; $('#scenePane').innerHTML = `<div class="fallback"><div class="box"><h4>3D view unavailable</h4>${esc(e.message)}</div></div>`; }
  } else renderFallback();

  // top bar
  // Going from 2D to 3D: clouds cover the map, the view switches behind them, then we zoom in on the site.
  const CLOUD_COVER_MS = 450;
  let cloudTimer = 0;
  const clearClouds = () => { clearTimeout(cloudTimer); $('#stage .cloud-entry')?.remove(); };
  const enterThroughClouds = () => {
    const sc = app.scene, site = store.site();
    if (reducedMotion || !sc || !site) { app.setView('3d'); return; }
    const clouds = document.createElement('div');
    clouds.className = 'cloud-entry';
    clouds.setAttribute('aria-hidden', 'true');
    // Each puff: position (%), size (% of width) and the way it drifts off screen.
    clouds.innerHTML = [[12, 18, 60], [50, 8, 55], [86, 20, 62], [4, 52, 58], [34, 40, 70], [68, 44, 68], [96, 56, 55], [18, 82, 66], [52, 74, 72], [84, 84, 60], [50, 50, 64]]
      .map(([x, y, size]) => `<i style="left:${x}%;top:${y}%;width:${size}%;--dx:${(x - 50) * 1.8 || 4}vw;--dy:${(y - 50) * 1.6 || -30}vh"></i>`).join('');
    $('#stage').appendChild(clouds);
    clouds.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CLOUD_COVER_MS, easing: 'ease-in' });
    let started = 0;
    const reveal = () => {
      if (!clouds.isConnected) return;
      const ready = sc.site?.id === site.id && !sc.pendingSite;
      // Wait while the terrain is still loading.
      if (!ready && performance.now() - started < 12000) { cloudTimer = setTimeout(reveal, 100); return; }
      if (ready) {
        sc.setSph(sc.groundTarget(), sc.E * 3.4, 18 * DEG, -0.9);
        sc.preset('reset', 2600);
      }
      clouds.classList.add('part');
      cloudTimer = setTimeout(() => clouds.remove(), 1900);
    };
    // Switch only once the map is fully hidden.
    cloudTimer = setTimeout(() => {
      app.setView('3d');
      $('#scenePane').appendChild(clouds); // so the loading progress can show above the clouds
      started = performance.now();
      cloudTimer = setTimeout(reveal, 350);
    }, CLOUD_COVER_MS + 30);
  };
  $$('#viewSeg button').forEach(b => b.onclick = () => {
    const view = b.dataset.view;
    clearClouds();
    if (view === '3d' && app.view !== '3d') enterThroughClouds();
    else app.setView(view);
  });
  $('#orbitBtn').onclick = () => {
    if (app.view !== '3d' || !app.scene?.site) return;
    app.scene.setOrbit(!app.scene.orbiting);
  };
  $$('#baseSeg button').forEach(b => b.onclick = () => app.setBase(b.dataset.base));
  $('#mapTerrainToggle').onclick = () => { if (app.map) app.map.toggleTerrain(!app.map.map.getTerrain()); };
  $('#qualitySel').onchange = e => app.setQuality(e.target.value, true);
  const analysisTabs = $$('#analysisTabs [data-analysis-tab]');
  const analysisButtons = $$('#analysisTabs button');
  const analysisContent = $('#analysisContent');
  const assistantPanel = $('#assistantSec');
  let lastAnalysisTab = null;
  const resizeViews = () => setTimeout(() => { app.map?.map.resize(); app.scene?.resize(); }, 300);
  // Pass null to close the panel and leave only the icon bar.
  const activateAnalysisTab = (tab, focusAssistantInput) => {
    const active = tab?.dataset.analysisTab;
    const assistantActive = active === 'assistant';
    if (!assistantActive) lastAnalysisTab = tab;
    analysisTabs.forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
    analysisContent.hidden = !active || assistantActive;
    assistantPanel.hidden = !assistantActive;
    if (active && !assistantActive) {
      analysisContent.dataset.view = active;
      $('#windSec').hidden = active !== 'wind';
      $('#summarySec').hidden = active === 'wind';
      analysisContent.scrollTop = 0;
    }
    Assistant.setActive(assistantActive, focusAssistantInput);
    const body = document.body.classList;
    body.toggle('right-closed', !active);
    body.toggle('ai-open', assistantActive);
    resizeViews();
  };
  analysisTabs.forEach(tab => tab.addEventListener('click', () =>
    activateAnalysisTab(tab.getAttribute('aria-pressed') === 'true' ? null : tab)));
  analysisButtons.forEach((button, index) => button.addEventListener('keydown', e => {
    let next;
    if (e.key === 'ArrowDown') next = (index + 1) % analysisButtons.length;
    else if (e.key === 'ArrowUp') next = (index - 1 + analysisButtons.length) % analysisButtons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = analysisButtons.length - 1;
    if (next !== undefined) {
      e.preventDefault();
      analysisButtons[next].focus();
    }
  }));
  $('#reportRailBtn').addEventListener('click', () => {
    const site = store.site();
    if (site) openSiteReport(site);
    else toast('Select a site first to open its report.');
  });
  const themeToggle = $('#themeToggle');
  themeToggle.checked = document.documentElement.dataset.theme === 'dark';
  themeToggle.onchange = () => {
    const next = themeToggle.checked ? 'dark' : 'light'; document.documentElement.dataset.theme = next;
    if (app.base === 'dark' && next === 'light') app.setBase('streets'); else if (app.base === 'streets' && next === 'dark') app.setBase('dark');
    app.schedule('windCharts', 'windReadout');
  };

  // account (in the settings menu) and waking-server status banner
  const loginForm = $('#loginForm'), loginError = $('#loginError'), loginStatus = $('#loginStatus'), signOutButton = $('#signOutBtn');
  const authStatusBtn = $('#authStatusBtn'), authStatusLabel = $('#authStatusLabel');
  const wakingBanner = $('#wakingBanner'), wakingBannerText = $('#wakingBannerText');
  let loggingIn = false;

  const setLoginStatus = (text = '') => {
    loginStatus.textContent = text;
    loginStatus.hidden = !text;
  };
  const renderAccount = (message = '') => {
    const signedIn = Api.signedIn;
    const email = Api.user?.email || '';
    $('#account').hidden = !API_BASE;
    authStatusBtn.hidden = !API_BASE;
    authStatusBtn.classList.toggle('is-signed-in', signedIn);
    authStatusLabel.textContent = signedIn ? (email ? email.split('@')[0] : 'Account') : 'Sign in';
    $('#accountText').textContent = signedIn
      ? (email ? `Signed in as ${email} · sites are saved` : 'Signed in · sites are saved')
      : 'Sign in to save sites and use AI features.';
    loginForm.hidden = signedIn;
    signOutButton.hidden = !signedIn;
    loginError.textContent = message;
    loginError.hidden = !message;
  };
  const hydrateUser = () => {
    if (!Api.signedIn || Api.user) return;
    Api.me().then(() => renderAccount()).catch(() => {});
  };
  Api.onStatus(({ waking, message }) => {
    wakingBanner.hidden = !waking;
    if (message) wakingBannerText.textContent = message;
    if (loggingIn) setLoginStatus(waking ? message : 'Signing in…');
  });
  Api.onChange((signedIn, expired) => {
    renderAccount(expired ? 'Your session has expired. Sign in again to continue.' : '');
    if (signedIn) hydrateUser();
    if (expired) $('#settingsMenu').showPopover?.();
  });
  loginForm.onsubmit = async e => {
    e.preventDefault();
    const submit = $('#loginSubmit');
    loggingIn = true;
    submit.disabled = true;
    loginError.hidden = true;
    setLoginStatus(Api.isWaking ? wakingBannerText.textContent : 'Signing in…');
    try {
      const problem = await Api.login($('#loginEmail').value.trim(), $('#loginPassword').value);
      if (problem) { renderAccount(problem); return; }
      loginForm.reset();
    } catch (err) {
      console.error(err);
      renderAccount(err?.friendlyMessage || 'Can’t reach the server. Check that the backend is running.');
    } finally {
      loggingIn = false;
      setLoginStatus('');
      submit.disabled = false;
    }
  };
  signOutButton.onclick = async () => {
    signOutButton.disabled = true;
    await SiteSync.flush(); // save waiting changes first
    signOutButton.disabled = false;
    Api.logout();
  };
  renderAccount();
  hydrateUser();
  $('#toggleLeft').onclick = () => {
    if (!document.body.classList.toggle('left-collapsed')) document.body.classList.add('sites-seen'); // stop the hint once it has been opened
    resizeViews();
  };

  // Drag the left edge of the AI panel to make it wider.
  const aiResize = $('#aiResize');
  const setAiWidth = width => {
    if (width === null) document.documentElement.style.removeProperty('--aiw');
    else {
      const max = Math.max(345, Math.min(760, innerWidth - $('#leftPanel').offsetWidth - 240));
      document.documentElement.style.setProperty('--aiw', `${Math.round(clamp(width, 345, max))}px`);
    }
    requestAnimationFrame(() => { app.map?.map.resize(); app.scene?.resize(); });
  };
  aiResize.addEventListener('pointerdown', e => {
    e.preventDefault();
    aiResize.setPointerCapture(e.pointerId);
    document.body.classList.add('ai-resizing');
  });
  aiResize.addEventListener('pointermove', e => {
    if (aiResize.hasPointerCapture(e.pointerId)) setAiWidth(innerWidth - e.clientX);
  });
  aiResize.addEventListener('lostpointercapture', () => document.body.classList.remove('ai-resizing'));
  aiResize.addEventListener('dblclick', () => setAiWidth(null));
  aiResize.addEventListener('keydown', e => {
    const step = { ArrowLeft: 40, ArrowRight: -40 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAiWidth($('#rightPanel').offsetWidth + step);
  });
  if (innerWidth < 900) document.body.classList.add('left-collapsed');
  $('#pickCancel').onclick = () => app.map?.endPick();
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { TurbineCard.close(); app.map?.endPick(); $('#sceneSettings').hidden = true; } });

  // scene toolbar
  $$('#sceneToolbar [data-cam]').forEach(b => b.onclick = () => {
    const sc = app.scene; if (!sc) return; const k = b.dataset.cam;
    if (k === 'free') { sc.setFree(!sc.freeMode); b.classList.toggle('on', sc.freeMode); }
    else if (k === 'move') { sc.moveMode = !sc.moveMode; b.classList.toggle('on', sc.moveMode); if (sc.moveMode) toast('Reposition mode: drag a turbine across the terrain. The map updates live.'); }
    else if (k === 'particles') { sc.showParticles = !sc.showParticles; b.classList.toggle('on', sc.showParticles); }
    else if (k === 'settings') { const p = $('#sceneSettings'); p.hidden = !p.hidden; if (!p.hidden) { renderSceneSettings(); p.style.top = (b.offsetTop + $('#sceneToolbar').offsetTop - 6) + 'px'; } }
    else if (k === 'free') { }
    else sc.preset(k);
  });
  $$('#sceneToolbar [data-pan]').forEach(b => b.onclick = () => { const [x, y] = b.dataset.pan.split(',').map(Number); app.scene?.pan(x, y); });
  $('#compass').onclick = () => app.scene?.preset('north');
  const ticks = $('.c-ticks');
  for (let a = 0; a < 360; a += 15) ticks.insertAdjacentHTML('beforeend', `<line x1="50" y1="4" x2="50" y2="${a % 90 ? 8 : 11}" class="${a % 90 ? '' : 'maj'}" transform="rotate(${a} 50 50)"/>`);
  $('#sceneEmpty').innerHTML = `<div class="box"><i data-lucide="box"></i><h4>No site selected</h4>Create a site with <b>Add site</b> and pick a location on the map. The 3D twin is built from that site's real terrain and imagery.</div>`;

  // splitter
  const sp = $('#splitter'), stage = $('#stage');
  if (sp) sp.addEventListener('pointerdown', e => {
    sp.setPointerCapture(e.pointerId); sp.classList.add('drag');
    const r = stage.getBoundingClientRect(), vert = innerWidth < 900;
    const mv = ev => { const f = vert ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width; stage.style.setProperty('--split', clamp(f * 100, 18, 82) + '%'); };
    const up = () => { sp.classList.remove('drag'); sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); };
    sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up);
  });

  app.setView('map'); app.setBase('satellite');
  UI.legends(); UI.all();
  Assistant.mount({
    onOpen: () => activateAnalysisTab($('#assistantTab'), true),
    onClose: () => {
      activateAnalysisTab(lastAnalysisTab);
      (lastAnalysisTab || $('#assistantTab')).focus();
    },
  });
  // Wide screens start with the site overview open; narrow ones keep the map clear.
  if (innerWidth >= 900) activateAnalysisTab($('#overviewTab'));
  SiteSync.start(store);
  const dashboardTour = $('#dashboardTour');
  const dashboardTourTitle = $('#dashboardTourTitle');
  const dashboardTourDescription = $('#dashboardTourDescription');
  const dashboardTourProgress = $('#dashboardTourProgress');
  const dashboardTourStep = $('#dashboardTourStep');
  const dashboardTourCard = $('#dashboardTourCard');
  const dashboardTourMaskBase = $('#dashboardTourMaskBase');
  const dashboardTourMaskHole = $('#dashboardTourMaskHole');
  const dashboardTourShade = $('#dashboardTourShade');
  const dashboardTourSteps = [
    { title: 'Welcome to AEOLUS', description: 'Plan an offshore wind site, explore its wind conditions, and review an assessment. This quick tour shows you where to begin.' },
    { title: 'Start with a sample site', description: 'The first study site is selected for this walkthrough so the next steps can show its overview, wind conditions, and report. You can add your own site with Add site at any time.' , target: '#sitesSec .site-item.on' },
    { title: 'Switch to 3D view', description: 'Open the 3D digital twin to explore the selected site and its turbine layout.' , target: '#viewSeg [data-view="3d"]', view: '3d' },
    { title: 'Start with the overview', description: 'The overview brings your selected site’s capacity, output, area, and turbine layout together.' , target: '#overviewTab', tab: 'overview' },
    { title: 'Check wind conditions', description: 'Open Wind conditions for the selected site’s forecast, direction, and wind-speed details.' , target: '#windTab', tab: 'wind' },
    { title: 'Ask the AEOLUS assistant', description: 'Use the assistant for help with site inputs, turbine sizing, and the settings shown in your workspace.' , target: '#assistantTab', tab: 'assistant' },
    { title: 'Open the site report', description: 'When a site is selected, choose Report in the Analysis bar to open its monthly report.' , target: '#reportRailBtn', tab: 'overview' },
  ];
  let dashboardTourIndex = 0;
  let dashboardTourTarget = null;
  let dashboardTourInitialTab = null;
  let dashboardTourInitialPanels = null;
  let dashboardTourPositionTimer = 0;
  const clearDashboardTourTarget = () => {
    dashboardTourTarget?.classList.remove('dashboard-tour-target');
    dashboardTourTarget = null;
  };
  const positionDashboardTour = () => {
    if (!dashboardTour.open) return;
    const width = innerWidth, height = innerHeight;
    const svg = $('#dashboardTourScrim');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    for (const rect of [dashboardTourMaskBase, dashboardTourShade]) {
      rect.setAttribute('x', '0');
      rect.setAttribute('y', '0');
      rect.setAttribute('width', String(width));
      rect.setAttribute('height', String(height));
    }
    if (dashboardTourTarget?.isConnected) {
      const bounds = dashboardTourTarget.getBoundingClientRect();
      const pad = 7;
      dashboardTourMaskHole.setAttribute('x', String(Math.max(0, bounds.left - pad)));
      dashboardTourMaskHole.setAttribute('y', String(Math.max(0, bounds.top - pad)));
      dashboardTourMaskHole.setAttribute('width', String(Math.min(width, bounds.width + pad * 2)));
      dashboardTourMaskHole.setAttribute('height', String(Math.min(height, bounds.height + pad * 2)));
      dashboardTourTarget.classList.add('dashboard-tour-target');
    } else {
      dashboardTourMaskHole.setAttribute('x', '-1');
      dashboardTourMaskHole.setAttribute('y', '-1');
      dashboardTourMaskHole.setAttribute('width', '0');
      dashboardTourMaskHole.setAttribute('height', '0');
    }
    const card = dashboardTourCard.getBoundingClientRect();
    const margin = 16;
    let left = (width - card.width) / 2;
    let top = (height - card.height) / 2;
    if (dashboardTourTarget?.isConnected) {
      const bounds = dashboardTourTarget.getBoundingClientRect();
      if (width < 700) {
        top = bounds.bottom + 18;
        if (top + card.height > height - margin) top = bounds.top - card.height - 18;
      } else if (bounds.right + card.width + 20 <= width - margin) {
        left = bounds.right + 20;
        top = bounds.top + bounds.height / 2 - card.height / 2;
      } else if (bounds.left - card.width - 20 >= margin) {
        left = bounds.left - card.width - 20;
        top = bounds.top + bounds.height / 2 - card.height / 2;
      } else {
        top = bounds.bottom + 18;
        if (top + card.height > height - margin) top = bounds.top - card.height - 18;
      }
    }
    dashboardTourCard.style.left = `${clamp(left, margin, Math.max(margin, width - card.width - margin))}px`;
    dashboardTourCard.style.top = `${clamp(top, margin, Math.max(margin, height - card.height - margin))}px`;
  };
  const showDashboardTourStep = index => {
    dashboardTourIndex = index;
    clearDashboardTourTarget();
    if (index === 1 && !store.site() && store.sites.length) store.selectSite(store.sites[0].id);
    const step = dashboardTourSteps[index];
    if (step.tab) activateAnalysisTab($(`[data-analysis-tab="${step.tab}"]`));
    else if (index === 0) activateAnalysisTab(dashboardTourInitialTab);
    else if (innerWidth < 900) activateAnalysisTab(null); // keep the panel out of the way of this step
    if (innerWidth < 900 && index > 0) {
      const showSites = index === 1;
      document.body.classList.toggle('left-collapsed', !showSites);
    } else if (innerWidth < 900 && dashboardTourInitialPanels) {
      document.body.classList.toggle('left-collapsed', dashboardTourInitialPanels.left);
    }
    dashboardTourTitle.textContent = step.title;
    dashboardTourDescription.textContent = index === 1 && store.site()
      ? `We’ll use ${store.site().name} for the walkthrough, so the next steps show its site data. You can add your own site with Add site at any time.`
      : step.description;
    dashboardTourProgress.innerHTML = dashboardTourSteps.slice(1).map((_, stepIndex) =>
      `<span class="${stepIndex < index ? 'is-complete' : ''}"></span>`).join('');
    dashboardTourProgress.hidden = index === 0;
    dashboardTourStep.textContent = index === 0 ? 'About 30 seconds · 6 quick stops' : `Step ${index} of ${dashboardTourSteps.length - 1}`;
    $('#dashboardTourBack').hidden = index === 0;
    const hasReport = Boolean(store.site());
    $('#dashboardTourNext').textContent = index === 0
      ? 'Start tour'
      : step.view === '3d' && app.view !== '3d'
        ? 'Open 3D view'
        : index === dashboardTourSteps.length - 1
          ? (hasReport ? 'View report' : 'Finish tour')
          : 'Next';
    const targetSelector = index === 1 && !$('#sitesSec .site-item.on')
        ? '#addSite'
        : step.target;
    clearTimeout(dashboardTourPositionTimer);
    if (!targetSelector) {
      positionDashboardTour();
      return;
    }
    dashboardTourPositionTimer = setTimeout(() => {
      const target = $(targetSelector);
      if (!target) {
        positionDashboardTour();
        return;
      }
      dashboardTourTarget = target;
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      requestAnimationFrame(positionDashboardTour);
    }, innerWidth < 900 ? 320 : 0);
    positionDashboardTour();
  };
  const finishDashboardTour = () => {
    if (!dashboardTour.open) return;
    dashboardTour.close();
    clearDashboardTourTarget();
    activateAnalysisTab(dashboardTourInitialTab);
    if (innerWidth < 900 && dashboardTourInitialPanels) {
      document.body.classList.toggle('left-collapsed', dashboardTourInitialPanels.left);
    }
    setTimeout(() => { app.map?.map.resize(); app.scene?.resize(); }, 300);
  };
  $('#dashboardTourNext').addEventListener('click', () => {
    const step = dashboardTourSteps[dashboardTourIndex];
    if (step.view === '3d' && app.view !== '3d') {
      $('#viewSeg [data-view="3d"]').click();
      dashboardTourDescription.textContent = 'The 3D view is active. Explore the site and turbine layout, then continue to the overview.';
      $('#dashboardTourNext').textContent = 'Next';
      positionDashboardTour();
      return;
    }
    if (dashboardTourIndex === dashboardTourSteps.length - 1) {
      const reportButton = store.site() && $('#reportRailBtn');
      finishDashboardTour();
      if (reportButton) {
        reportButton.click();
        $('#reportTourFinish').hidden = false;
        $('#reportClose').classList.add('dashboard-tour-target');
        $('#reportTourClose').focus();
      }
    } else showDashboardTourStep(dashboardTourIndex + 1);
  });
  $('#dashboardTourBack').addEventListener('click', () => showDashboardTourStep(Math.max(0, dashboardTourIndex - 1)));
  $('#dashboardTourSkip').addEventListener('click', finishDashboardTour);
  dashboardTour.addEventListener('cancel', event => {
    event.preventDefault();
    finishDashboardTour();
  });
  window.addEventListener('resize', positionDashboardTour);
  dashboardTourInitialTab = $('#analysisTabs [aria-pressed="true"]');
  dashboardTourInitialPanels = {
    left: document.body.classList.contains('left-collapsed'),
  };
  requestAnimationFrame(() => {
    dashboardTour.showModal();
    showDashboardTourStep(0);
  });
  icons();
  window.addEventListener('online', () => toast('Back online — reloading unavailable data.', 'info'));
  window.addEventListener('offline', () => toast('You are offline. Cached map and terrain stay visible; new tiles and wind data cannot load.', 'warn', 8000));
}
boot();

