/** The map of the product demo: satellite picture, the sea that can hold turbines, the best places and the virtual plant. */
import { num } from './util.js';

const LIB = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl';
const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const BLADE = 'M0 0C1.8-3 1.4-8 0-11.5-1.2-8-1.2-3 0 0Z';
export const ROTOR = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><g>${[0, 120, 240].map(r => `<path d="${BLADE}" transform="rotate(${r})"/>`).join('')}</g><circle r="1.7"/></svg>`;
export const DOTS = ['#36cfc0', '#f2b350', '#8fa8ff', '#ff8fb0'];

let lib;
/** The map library, loaded once and only when the demo is shown. */
export const loadMap = () => (lib ||= new Promise((done, fail) => {
  if (globalThis.maplibregl) return done(globalThis.maplibregl);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${LIB}.css` }));
  const s = Object.assign(document.createElement('script'), { src: `${LIB}.js`, onload: () => done(globalThis.maplibregl), onerror: () => { lib = null; fail(new Error('The map cannot be loaded.')); } });
  document.head.append(s);
}));

const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties });
const many = features => ({ type: 'FeatureCollection', features });
/** Metres east and north of a place, as longitude and latitude. */
export const offset = ([lon, lat], [x, y]) => [lon + x / (111320 * Math.cos(lat * Math.PI / 180)), lat + y / 110574];
const circle = (at, r) => [...Array(73).keys()].map(i => offset(at, [r * Math.sin(i * Math.PI / 36), r * Math.cos(i * Math.PI / 36)]));

export class PlantMap {
  constructor(gl, el, atlas, { tap, pick }) {
    this.gl = gl; this.el = el; this.pick = pick; this.marks = []; this.mills = []; this.near = false;
    const half = atlas.step_deg / 2, open = atlas.blocks.indexOf('open');
    const cells = atlas.lat.flatMap((la, i) => { if (atlas.block[i] !== open) return []; const lo = atlas.lon[i]; return [feature('Polygon', [[[lo - half, la - half], [lo + half, la - half], [lo + half, la + half], [lo - half, la + half], [lo - half, la - half]]], { cf: atlas.cf_pct[i] })]; });
    const m = this.map = new gl.Map({
      container: el, bounds: this.sea(), fitBoundsOptions: { padding: 24 }, attributionControl: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0, keyboard: false, minZoom: 5, cooperativeGestures: true, preserveDrawingBuffer: true, trackResize: false, // so that it can be printed: a new size would empty the picture
      style: { version: 8, sources: { sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 12, attribution: `Imagery © ${link('https://www.esri.com', 'Esri')}, Maxar, Earthstar Geographics` } }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1a26' } }, { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-brightness-max': 0.78, 'raster-saturation': -0.15 } }] },
    });
    m.addControl(new gl.NavigationControl({ showCompass: false }), 'top-left');
    m.addControl(new gl.AttributionControl({ compact: true }), 'bottom-right');
    m.on('load', () => { const a = el.querySelector('.maplibregl-ctrl-attrib'); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open'); });
    m.on('click', e => tap(e.lngLat.lat, e.lngLat.lng));
    new ResizeObserver(() => { if (matchMedia('print').matches) return; m.resize(); this.look(false); }).observe(el);
    this.ready = new Promise(done => { m.on('load', () => {
      m.addSource('cells', { type: 'geojson', data: many(cells) });
      m.addLayer({ id: 'cells', type: 'fill', source: 'cells', paint: { 'fill-color': ['interpolate', ['linear'], ['get', 'cf'], 18, '#17507a', 21, '#1f9fb0', 24.5, '#7df0d8'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 10, 0.1], 'fill-antialias': false } });
      for (const id of ['area', 'wind']) m.addSource(id, { type: 'geojson', data: many([]) });
      m.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#36cfc0', 'fill-opacity': 0.1 } });
      m.addLayer({ id: 'edge', type: 'line', source: 'area', paint: { 'line-color': '#36cfc0', 'line-width': 1.6 } });
      m.addLayer({ id: 'wind', type: 'line', source: 'wind', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#f4d35e', 'line-width': 2, 'line-opacity': 0.75, 'line-dasharray': [0, 3, 3] } });
      done();
    }); });
  }

  sea() { return [[89.2, 20.55], [92.55, 22.75]]; }

  places(list) {
    for (const x of this.marks) x.remove();
    this.marks = list.map((p, i) => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = `spot${p.on ? ' is-on' : ''}`; el.style.setProperty('--dot', DOTS[i % DOTS.length]); el.setAttribute('aria-label', p.name); el.setAttribute('aria-pressed', String(!!p.on)); el.innerHTML = `${ROTOR}<span>${p.text}</span>`;
      el.onclick = e => { e.stopPropagation(); this.pick(i); };
      return new this.gl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(this.map);
    });
    this.show();
  }

  /** The turbines of the plant, where the layout engine puts them. */
  async plant(p) {
    this.at = [p.lon, p.lat]; this.radius = p.layout.radiusM;
    await this.ready;
    for (const x of this.mills) x.remove();
    this.mills = p.layout.xy.map(xy => { const el = document.createElement('i'); el.className = 'turbine'; el.innerHTML = ROTOR; return new this.gl.Marker({ element: el }).setLngLat(offset(this.at, xy)).addTo(this.map); });
    const R = p.layout.radiusM, a = p.layout.windFromDeg * Math.PI / 180, to = [-Math.sin(a), -Math.cos(a)], side = [to[1], -to[0]];
    this.map.getSource('area').setData(many([feature('Polygon', [circle(this.at, R * 1.1)])]));
    this.map.getSource('wind').setData(many([-0.8, -0.4, 0, 0.4, 0.8].map(k => feature('LineString', [-1.55, -1.15].map(t => offset(this.at, [side[0] * k * R + to[0] * t * R, side[1] * k * R + to[1] * t * R]))))));
    this.show(); this.look();
  }

  /** `near`: the plant from above. Otherwise the whole sea. */
  view(near) { if (near !== this.near) { this.near = near; this.show(); this.look(); } }
  show() {
    this.el.classList.toggle('is-near', this.near);
    if (this.map.getLayer('wind')) this.map.setLayoutProperty('wind', 'visibility', this.near ? 'visible' : 'none');
  }
  look(slow = true) {
    const duration = slow && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1400 : 0, room = Math.min(70, this.el.clientHeight * 0.12);
    if (!this.near || !this.at) this.map.fitBounds(this.sea(), { padding: 24, duration });
    else { const R = this.radius * 1.5; this.map.fitBounds([offset(this.at, [-R, -R]), offset(this.at, [R, R])], { padding: { top: room * 0.5, left: 20, right: 20, bottom: room + 30 }, duration }); }
  }
  /** The finished picture, for paper. */
  still() { this.look(false); return Promise.race([new Promise(done => this.map.once('idle', done)), new Promise(done => setTimeout(done, 3500))]); }
  /** On a slide the wheel zooms the map; on the page it scrolls the page. */
  onSlide(yes) { const g = this.map.cooperativeGestures; if (yes) g?.disable(); else g?.enable(); }
}

/** The line under the map: the plant in four numbers. */
export const readout = (p, verdict) => `<span><strong>${num(p.yield.capacityMw)} MW</strong> ${num(p.turbines)} turbines</span><span><strong>${num(p.yield.physicsMwh / 1000)} to ${num(p.yield.aiMwh / 1000)} GWh</strong> a year</span><span><strong>BDT ${num(p.money.ai.breakEvenBdtPerKwh, 1)} to ${num(p.money.physics.breakEvenBdtPerKwh, 1)}</strong> needed for a unit</span><em class="is-${verdict[0]}">${verdict[1].split(':')[0]}</em>`;
