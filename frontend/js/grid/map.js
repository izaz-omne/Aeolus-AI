/**
 * The map of the Grid Planner Dashboard: Bangladesh, its real high-voltage lines and the virtual wind farms.
 * Lines, substations and power plants: OpenStreetMap contributors, ODbL (data/bd-grid.json). They are drawn, not simulated:
 * the hourly numbers of the grid log are for the whole country, so an hour colours the whole country, never one line.
 */
import { esc, num } from '../docs/util.js';

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const ESRI = `© ${link('https://www.esri.com', 'Esri')}`, OSM = `© ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} contributors`;
const tiles = (name, ext = '') => [`https://server.arcgisonline.com/ArcGIS/rest/services/${name}/MapServer/tile/{z}/{y}/{x}${ext}`];
const BASES = {
  satellite: { tiles: tiles('World_Imagery'), maxzoom: 19, attribution: `Imagery ${ESRI}, Maxar, Earthstar Geographics`, paint: { 'raster-brightness-max': 0.62, 'raster-saturation': -0.35 } },
  dark: { tiles: tiles('Canvas/World_Dark_Gray_Base'), maxzoom: 16, attribution: `Map ${ESRI}, HERE, Garmin, ${OSM}`, paint: {} },
  streets: { tiles: tiles('World_Street_Map'), maxzoom: 19, attribution: `Map ${ESRI}, HERE, Garmin, ${OSM}`, paint: {} },
};
/** Pink, violet, blue: told apart also by width. Orange, blue and green of the charts mean something else. */
export const VOLTAGES = { 400: { colour: '#ff6f91', width: 2.6 }, 230: { colour: '#c9a2ff', width: 1.9 }, 132: { colour: '#5cc8f2', width: 1.2 } };

/** The nine zones of the grid log, drawn at their main city. */
export const ZONES = {
  Dhaka: ['Dhaka', 23.81, 90.41], Chittagong: ['Chattogram', 22.36, 91.8], Khulna: ['Khulna', 22.82, 89.55], Rajshahi: ['Rajshahi', 24.37, 88.6], Comilla: ['Cumilla', 23.46, 91.18],
  Mymensingh: ['Mymensingh', 24.75, 90.41], Sylhet: ['Sylhet', 24.9, 91.87], Barisal: ['Barishal', 22.7, 90.37], Rangpur: ['Rangpur', 25.75, 89.25],
};
/** Share of its own use that a zone lost: yellow (little) to red (much). */
export const cutColour = pct => (pct < 3 ? '#f4d35e' : pct < 6 ? '#f79d4c' : '#f0565b');

export function km(a, b) {
  const p = Math.PI / 180, h = Math.sin((b[1] - a[1]) * p / 2) ** 2 + Math.cos(a[1] * p) * Math.cos(b[1] * p) * Math.sin((b[0] - a[0]) * p / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** The mapped substation that is closest to a farm, in a straight line. */
export const nearest = (at, substations) => substations.reduce((best, s) => { const d = km(at, s.at); return d < best.km ? { ...s, km: d } : best; }, { km: Infinity });

const feature = (geometry, properties = {}) => ({ type: 'Feature', geometry, properties });
const many = features => ({ type: 'FeatureCollection', features });
const ROTOR = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><g><path d="M0 0C1.8-3 1.4-8 0-11.5-1.2-8-1.2-3 0 0Z"/><path d="M0 0C1.8-3 1.4-8 0-11.5-1.2-8-1.2-3 0 0Z" transform="rotate(120)"/><path d="M0 0C1.8-3 1.4-8 0-11.5-1.2-8-1.2-3 0 0Z" transform="rotate(240)"/></g><circle r="1.7"/></svg>';

export class GridMap {
  constructor(el, grid, zones, slide = false) {
    this.el = el; this.grid = grid; this.zones = zones; this.farms = []; this.sites = []; this.hidden = new Set(['plants', 'subs', '132']);
    const layers = [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1016' } }], sources = {};
    for (const [k, b] of Object.entries(BASES)) {
      sources[k] = { type: 'raster', tiles: b.tiles, tileSize: 256, maxzoom: b.maxzoom, attribution: b.attribution };
      layers.push({ id: `base-${k}`, type: 'raster', source: k, layout: { visibility: k === 'satellite' ? 'visible' : 'none' }, paint: { 'raster-fade-duration': 200, ...b.paint } });
    }
    this.map = new window.maplibregl.Map({ container: el, style: { version: 8, sources, layers }, bounds: this.box(), fitBoundsOptions: { padding: this.room() }, attributionControl: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, minZoom: 4, ...(slide ? { keyboard: false, cooperativeGestures: true, preserveDrawingBuffer: true, trackResize: false } : {}) }); // on a slide the arrow keys turn the slides, the page still scrolls, and the map can be printed
    const m = this.map;
    m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
    m.addControl(new window.maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    m.addControl(new window.maplibregl.AttributionControl({ compact: true, customAttribution: `Grid lines ${OSM} (ODbL)` }), 'bottom-right');
    const credit = el.querySelector('.maplibregl-ctrl-attrib'), shrink = new MutationObserver(() => { // starts as the small (i) button, like the other dashboard
      if (!credit.classList.contains('maplibregl-compact-show')) return;
      shrink.disconnect(); credit.classList.remove('maplibregl-compact-show'); credit.removeAttribute('open');
    });
    shrink.observe(credit, { attributes: true, attributeFilter: ['class'] });
    this.popup = new window.maplibregl.Popup({ closeButton: false, className: 'tip', offset: 12, maxWidth: '260px' });
    let moved = false; m.on('dragstart', () => { moved = true; });
    new ResizeObserver(() => { if (slide && matchMedia('print').matches) return; m.resize(); if (!moved) this.home(false); }).observe(el);
    this.ready = new Promise(done => { m.on('load', () => { this.overlays(); done(); }); });
  }

  box() { return [[88.02, 20.45], [92.7, 26.65]]; }
  room() { const el = this.el, phone = innerWidth <= 900; return phone ? { top: 12, bottom: 112, left: 10, right: 10 } : { top: 14, bottom: 116, left: 50, right: 50 }; }
  home(slow = true) { this.map.fitBounds(this.box(), { padding: this.room(), duration: slow ? 700 : 0 }); }

  overlays() {
    const m = this.map, g = this.grid, add = (id, data) => m.addSource(id, { type: 'geojson', data });
    const world = [[60, 0], [120, 0], [120, 45], [60, 45], [60, 0]];
    add('around', feature({ type: 'Polygon', coordinates: [world, ...g.outline] }));
    add('country', feature({ type: 'MultiPolygon', coordinates: g.outline.map(r => [r]) }));
    add('lines', many(g.lines.map(l => feature({ type: 'LineString', coordinates: l.at }, { kv: l.kv, km: l.km, name: l.name }))));
    add('subs', many(g.substations.map(s => feature({ type: 'Point', coordinates: s.at }, { kv: s.kv, name: s.name }))));
    add('plants', many(g.plants.map(p => feature({ type: 'Point', coordinates: p.at }, { mw: p.mw, fuel: p.fuel, name: p.name }))));
    add('links', many([]));
    m.addLayer({ id: 'around', type: 'fill', source: 'around', paint: { 'fill-color': '#05080b', 'fill-opacity': 0.42 } });
    m.addLayer({ id: 'tint', type: 'fill', source: 'country', paint: { 'fill-color': '#f06a6a', 'fill-opacity': 0, 'fill-opacity-transition': { duration: 180 }, 'fill-color-transition': { duration: 180 } } });
    m.addLayer({ id: 'border', type: 'line', source: 'country', paint: { 'line-color': '#dfe9ee', 'line-width': 1, 'line-opacity': 0.55 } });
    const colour = ['match', ['get', 'kv'], 400, VOLTAGES[400].colour, 230, VOLTAGES[230].colour, VOLTAGES[132].colour];
    for (const kv of [132, 230, 400]) {
      const { width } = VOLTAGES[kv], filter = ['==', ['get', 'kv'], kv], layout = { 'line-cap': 'round', 'line-join': 'round' };
      m.addLayer({ id: `glow-${kv}`, type: 'line', source: 'lines', filter, layout, paint: { 'line-color': colour, 'line-width': width * 3.4, 'line-opacity': 0.16, 'line-blur': 3 } });
      m.addLayer({ id: `line-${kv}`, type: 'line', source: 'lines', filter, layout, paint: { 'line-color': colour, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, width * 0.7, 8, width * 1.25, 12, width * 2.2], 'line-opacity': 0.95 } });
    }
    for (const id of ['subs', 'plants', 'line-132', 'glow-132']) this.off = [...(this.off || []), id];
    m.addLayer({ id: 'links', type: 'line', source: 'links', paint: { 'line-color': '#7df0d8', 'line-width': 1.4, 'line-dasharray': [2, 2], 'line-opacity': 0.85 } });
    m.addLayer({ id: 'subs', type: 'circle', source: 'subs', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.4, 8, 3.4, 12, 6], 'circle-color': '#0b1117', 'circle-stroke-color': colour, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 9, 1.8] } });
    m.addLayer({ id: 'plants', type: 'circle', source: 'plants', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'mw']], 7, 3, 36, 11], 'circle-color': '#f2d06b', 'circle-opacity': 0.75, 'circle-stroke-color': '#0b1117', 'circle-stroke-width': 1 } });

    const say = { subs: p => `<b>${esc(p.name || 'Grid station')}</b><br>Grid station, ${p.kv} kV`, plants: p => `<b>${esc(p.name)}</b><br>Power plant, ${num(p.mw)} MW${p.fuel ? `, ${esc(p.fuel)}` : ''}`, line: p => `<b>${p.kv} kV line</b>${p.name ? `<br>${esc(p.name)}` : ''}<br>This section: ${num(p.km, p.km < 10 ? 1 : 0)} km` };
    const look = e => {
      const near = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]];
      const f = m.queryRenderedFeatures(near, { layers: ['plants', 'subs', 'line-400', 'line-230', 'line-132'] })[0];
      m.getCanvas().style.cursor = f ? 'pointer' : '';
      if (!f) { if (!this.held) this.popup.remove(); return; }
      this.held = false; this.popup.options.anchor = undefined;
      this.popup.setLngLat(f.geometry.type === 'Point' ? f.geometry.coordinates : e.lngLat).setHTML((say[f.layer.id] || say.line)(f.properties)).addTo(m);
    };
    m.on('mousemove', look); m.on('click', look);
    m.on('mouseout', () => { if (!this.held) this.popup.remove(); });
    this.off.forEach(id => m.setLayoutProperty(id, 'visibility', 'none'));
    this.drawZones();
  }

  /** A press on a zone or a farm keeps its text open. In the north it opens downwards. */
  tell(at, html) { this.held = true; this.popup.options.anchor = at[1] > 24 ? 'top' : undefined; this.popup.setLngLat(at).setHTML(html).addTo(this.map); }

  hush() { this.held = false; this.popup.remove(); }

  drawZones() {
    this.zoneMarks = this.zones.zones.map(z => {
      const [name, lat, lon] = ZONES[z.name] || [z.name], el = document.createElement('button');
      if (lat == null) return null;
      el.type = 'button'; el.className = 'zone'; el.dataset.zone = z.name; el.style.setProperty('--cut', cutColour(z.cutOfOwnPct));
      el.innerHTML = `<i></i><span>${esc(name)}</span>`;
      el.onclick = e => { e.stopPropagation(); this.showZone(z.name); };
      return new window.maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(this.map);
    }).filter(Boolean);
  }

  showZone(key) {
    const z = this.zones.zones.find(v => v.name === key), [name, lat, lon] = ZONES[key];
    this.tell([lon, lat], `<b>${esc(name)} zone</b><br>${num(z.demandSharePct, 1)} % of the country's use at 9 pm.<br>${num(z.cutOfOwnPct, 1)} % of its own use was cut off then.<br><small>Average of ${num(this.zones.days)} days, January to October 2026</small>`);
  }

  /** The virtual wind farms, each with a straight line to the closest mapped substation. */
  setFarms(places) {
    for (const f of this.farms) f.mark.remove();
    this.farms = places.map((p, i) => {
      const at = [p.lon, p.lat], sub = nearest(at, this.grid.substations), el = document.createElement('button');
      el.type = 'button'; el.className = 'farm'; el.setAttribute('aria-label', `Virtual wind farm ${i + 1}, 100 megawatts`); el.innerHTML = ROTOR; el.hidden = this.hidden.has('farms');
      el.onclick = e => { e.stopPropagation(); this.tell(at, `<b>Virtual wind farm ${i + 1}</b><br>100 MW. It does not exist yet.<br>${num(sub.km)} km in a straight line to ${sub.name ? esc(sub.name) : 'a substation'} (${sub.kv} kV).<br><small>The closest mapped substation, not a cable design</small>`); };
      return { at, sub, el, mark: new window.maplibregl.Marker({ element: el }).setLngLat(at).addTo(this.map) };
    });
    this.link();
  }

  /** The sites of the Wind Power Dashboard that take part: with their names, above everything else. */
  setSites(sites) {
    for (const s of this.sites) s.mark.remove();
    this.sites = sites.map(s => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'site-pin'; el.dataset.pin = s.id; el.setAttribute('aria-label', `${s.name}, ${num(s.mw)} megawatts`); el.innerHTML = `${ROTOR}<span>${esc(s.name.replace(/ \((study|assistant)\)$/i, ''))}</span>`;
      el.onclick = e => { e.stopPropagation(); this.showSite(s.id); };
      return { ...s, el, mark: new window.maplibregl.Marker({ element: el }).setLngLat(s.at).addTo(this.map) };
    });
    this.link();
  }
  showSite(id) {
    const s = this.sites.find(v => v.id === id);
    if (s) this.tell(s.at, `<b>${esc(s.name)}</b><br>${num(s.mw)} MW, your site. Virtual.<br>${num(s.sub.km)} km in a straight line to ${s.sub.name ? esc(s.sub.name) : 'a grid station'} (${s.sub.kv} kV).<br><small>The closest mapped station. Not a cable design</small>`);
  }
  link() { this.map.getSource('links').setData(many([...this.farms, ...this.sites].map(f => feature({ type: 'LineString', coordinates: [f.at, f.sub.at] })))); }

  /** `power` 0 to 1: how hard the wind blows on the new farms in this hour. */
  setHour({ colour, strength, power }) {
    if (!this.map.getLayer('tint')) return; // the first plan can be faster than the map
    this.map.setPaintProperty('tint', 'fill-color', colour);
    this.map.setPaintProperty('tint', 'fill-opacity', Math.min(0.5, strength));
    for (const f of [...this.farms, ...this.sites]) { f.el.style.setProperty('--turn', `${(7 - 5.8 * Math.sqrt(power)).toFixed(1)}s`); f.el.style.setProperty('--glow', power.toFixed(2)); f.el.classList.toggle('is-still', power < 0.03); }
  }

  setBase(k) { for (const b of Object.keys(BASES)) this.map.setLayoutProperty(`base-${b}`, 'visibility', b === k ? 'visible' : 'none'); this.map.setPaintProperty('around', 'fill-opacity', k === 'streets' ? 0.12 : 0.42); this.map.setPaintProperty('border', 'line-color', k === 'streets' ? '#1c2b36' : '#dfe9ee'); }

  toggle(what, on) {
    if (on) this.hidden.delete(what); else this.hidden.add(what);
    const show = id => this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    if (VOLTAGES[what]) { show(`line-${what}`); show(`glow-${what}`); } else if (what === 'zones') for (const z of this.zoneMarks) z.getElement().hidden = !on;
    else if (what === 'farms') { show('links'); for (const f of [...this.farms, ...this.sites]) f.el.hidden = !on; } else show(what);
  }
}
