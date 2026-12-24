/**
 * AI Sea Atlas: five maps of the whole study area from one saved analysis
 * (GET /site-design/atlas, made once by backend/scripts/build_sea_atlas.py; no sign-in needed).
 *
 * plan     - where to build first: a build order for up to 10 GW, with a slider
 * partners - when one place is calm, where does the wind still blow?
 * months   - the wind of every month, playable
 * zones    - six kinds of sea the AI found
 * limits   - what rules each area out
 *
 * Nothing is recalculated: the map colours come from columns of the saved file.
 */

import { Api } from '../api.js';
import { askAssistant, esc, icons } from './ai-core.js';

const SOURCE = 'sea-atlas', FILL = 'sea-atlas-fill', TALL = 'sea-atlas-3d';
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RAMP = ['#253a6e', '#2a6f97', '#1fa187', '#8fd14f', '#fde725'];
const ZONE_COLORS = { 'Deep western bay': '#3987e5', 'Deep eastern bay': '#199e70', 'Western shelf': '#c98500', 'Eastern shelf': '#d55181', 'Meghna shallows': '#9085e9', 'Teknaf coast': '#d95926' };
const LIMIT_COLORS = ['#36cfc0', '#24456f', '#b98a4a', '#8b98a5', '#d55181', '#4f9a5a'];
const LIMIT_TEXT = { open: 'Can be built on', 'too deep': 'Too deep for standard foundations', 'too shallow': 'Too shallow, shifting seabed', 'too close to shore': 'Within 5 km of the shore', 'sea border': 'Near a sea border', Sundarbans: 'Next to the Sundarbans' };
/** Bangladesh's electricity in 2023-24, reported from BPDB's accounts: 95,996 million kWh. */
const COUNTRY_GWH = 95996;
const MODES = [['plan', 'Build plan', 'list-ordered'], ['partners', 'Wind partners', 'git-compare-arrows'], ['months', 'Wind calendar', 'calendar-days'], ['zones', 'Zones', 'shapes'], ['limits', 'Limits', 'ban']];

export function atlasGeoJson(d) {
  const h = d.step_deg / 2, rank = new Map(d.order.map((i, n) => [i, n + 1])), r = v => Number(v.toFixed(4));
  return {
    type: 'FeatureCollection',
    features: d.lat.map((lat, i) => {
      const lon = d.lon[i], [w, e, s, n] = [r(lon - h), r(lon + h), r(lat - h), r(lat + h)], p = { i, z: d.zone[i], b: d.block[i], n: d.node[i], r: rank.get(i) || 0, c: d.cf_pct[i] };
      d.month_ms.forEach((m, k) => { p[`m${k}`] = m[i]; });
      return { type: 'Feature', id: i, properties: p, geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } };
    }),
  };
}

/** Totals of the first `farms` steps of the build order. */
export function planTotals(d, farms) {
  const cells = d.order.slice(0, farms), gwh = cells.reduce((s, i) => s + d.block_mw * 8.76 * d.cf_pct[i] / 100, 0);
  return { farms: cells.length, mw: cells.length * d.block_mw, gwh, share: gwh / COUNTRY_GWH * 100, cf: cells.length ? gwh / (cells.length * d.block_mw * 8.76) * 100 : 0, coast: cells.length ? cells.reduce((s, i) => s + d.coast_km[i], 0) / cells.length : 0 };
}

/** "38 km SW of Kutubdia", the same rule as the server. */
export function placeName(d, i) {
  const lat = d.lat[i], lon = d.lon[i], rad = Math.PI / 180;
  let best = null;
  for (const [name, [a, b]] of Object.entries(d.places)) {
    const h = Math.sin((a - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(a * rad) * Math.sin((b - lon) * rad / 2) ** 2, km = 2 * 6371 * Math.asin(Math.sqrt(h));
    if (!best || km < best.km) best = { name, km, a, b };
  }
  if (best.km < 3) return best.name;
  const bearing = Math.atan2((lon - best.b) * Math.cos(lat * rad), lat - best.a) / rad;
  return `${best.km.toFixed(0)} km ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round(bearing / 45) + 8) % 8]} of ${best.name}`;
}

/** The buildable place that works most often while `i` is calm. */
export function bestPartner(d, i) {
  const row = d.partner_pct[d.node[i]];
  let best = -1;
  d.block.forEach((b, j) => { if (b === 0 && (best < 0 || row[d.node[j]] > row[d.node[best]])) best = j; });
  return { cell: best, pct: row[d.node[best]] };
}

let loading = null;
export const loadAtlas = () => (loading ||= Api.get('/site-design/atlas').catch(e => { loading = null; throw e; }));

const bars = (values, on, cls = '') => { const top = Math.max(...values); return `<div class="atl-bars ${cls}">${values.map((v, k) => `<button type="button" data-month="${k}" aria-pressed="${k === on}" aria-label="${LONG[k]}, ${v.toFixed(1)} metres per second" title="${LONG[k]}: ${v.toFixed(1)} m/s"><i style="height:${(v / top * 100).toFixed(0)}%"></i><span>${MONTHS[k][0]}</span></button>`).join('')}</div>`; };

function mount() {
  const { app } = window, pane = document.getElementById('mapPane');
  if (!app || !pane) return;
  const box = document.createElement('section');
  box.className = 'atl'; box.hidden = true; box.setAttribute('aria-label', 'AI Sea Atlas');
  pane.append(box);
  let d = null, on = false, mode = 'plan', farms = 10, month = 6, from = -1, tall = false, timer = 0, zone = -1, popup = null, labels = [];
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const stop = () => { clearInterval(timer); timer = 0; const b = box.querySelector('[data-play]'); if (b) { b.innerHTML = '<i data-lucide="play"></i>Play'; icons(); } };
  const readyMap = () => new Promise((done, fail) => { const end = Date.now() + 15000; (function look() { if (app.map?.ready) done(app.map.map); else if (Date.now() > end) fail(new Error('The map is not ready.')); else setTimeout(look, 100); })(); });
  const ramp = (value, lo, hi) => ['interpolate', ['linear'], value, ...RAMP.flatMap((c, k) => [lo + (hi - lo) * k / 4, c])];

  const paint = () => {
    const m = app.map?.map;
    if (!d || !m?.getLayer(FILL)) return;
    let color, opacity = 0.74, height = 0;
    if (mode === 'plan') {
      const built = ['all', ['>', ['get', 'r'], 0], ['<=', ['get', 'r'], farms]];
      color = ['case', built, ramp(['-', 0, ['get', 'r']], -farms - 1, -1), ['==', ['get', 'b'], 0], '#5b8794', '#0b0f14'];
      opacity = ['case', built, 0.95, ['==', ['get', 'b'], 0], 0.32, 0.22];
      height = ['case', built, ['*', ['max', 1, ['-', ['get', 'c'], 12]], 6000], 0];
    } else if (mode === 'partners') {
      const pct = ['at', ['get', 'n'], ['literal', from < 0 ? d.calm_pct : d.partner_pct[d.node[from]]]];
      color = ramp(pct, from < 0 ? 25 : 0, from < 0 ? 55 : 35);
      height = ['*', pct, 900];
    } else if (mode === 'months') {
      color = ramp(['get', `m${month}`], 3, 10); height = ['*', ['max', 0, ['-', ['get', `m${month}`], 2]], 5000];
    } else if (mode === 'zones') {
      color = ['match', ['get', 'z'], ...d.zones.flatMap((z, k) => [k, ZONE_COLORS[z.name]]), '#888'];
      opacity = zone < 0 ? 0.62 : ['case', ['==', ['get', 'z'], zone], 0.85, 0.18];
    } else {
      color = ['match', ['get', 'b'], ...LIMIT_COLORS.flatMap((c, k) => [k, c]), '#888'];
      opacity = ['case', ['==', ['get', 'b'], 0], 0.85, 0.6];
    }
    const up = tall && height !== 0;
    m.setPaintProperty(FILL, 'fill-color', color);
    m.setPaintProperty(FILL, 'fill-opacity', opacity);
    m.setLayoutProperty(FILL, 'visibility', on ? 'visible' : 'none');
    if (up) { m.setPaintProperty(TALL, 'fill-extrusion-color', color); m.setPaintProperty(TALL, 'fill-extrusion-height', height); }
    m.setLayoutProperty(TALL, 'visibility', on && up ? 'visible' : 'none');
    if (mode === 'plan') m.setFilter(TALL, ['all', ['>', ['get', 'r'], 0], ['<=', ['get', 'r'], farms]]); else m.setFilter(TALL, null);
    drawLabels(m);
  };

  const pin = (m, i, text, cls = '') => { const el = document.createElement('div'); el.className = `atl-pin ${cls}`; el.textContent = text; labels.push(new maplibregl.Marker({ element: el }).setLngLat([d.lon[i], d.lat[i]]).addTo(m)); };
  const drawLabels = m => {
    labels.forEach(x => x.remove()); labels = [];
    if (!on) return;
    if (mode === 'zones') d.zones.forEach((z, k) => {
      const cells = d.zone.flatMap((v, i) => (v === k ? [i] : [])), la = cells.reduce((s, i) => s + d.lat[i], 0) / cells.length, lo = cells.reduce((s, i) => s + d.lon[i], 0) / cells.length;
      pin(m, cells.reduce((b, i) => ((d.lat[i] - la) ** 2 + (d.lon[i] - lo) ** 2 < (d.lat[b] - la) ** 2 + (d.lon[b] - lo) ** 2 ? i : b), cells[0]), z.name, 'is-zone');
    });
    if (mode === 'plan') d.order.slice(0, Math.min(5, farms)).forEach((i, n) => pin(m, i, String(n + 1)));
    if (mode === 'partners' && from >= 0) { pin(m, from, 'Calm here', 'is-calm'); const b = bestPartner(d, from); if (b.pct > 0) pin(m, b.cell, `${b.pct} %`); }
  };

  const legend = (left, right, colors = RAMP) => `<div class="opp-bar" style="background:linear-gradient(90deg,${colors.join(',')})"></div><div class="opp-ends"><span>${left}</span><span>${right}</span></div>`;
  const body = () => {
    if (mode === 'plan') {
      const t = planTotals(d, farms);
      return `<label class="atl-slide" for="atlGw"><span>Build</span><b>${(t.mw / 1000).toFixed(1)} GW</b></label><input type="range" id="atlGw" min="1" max="${d.order.length}" value="${farms}" style="--p:${(farms - 1) / (d.order.length - 1) * 100}%" aria-label="Capacity to build">
        <div class="atl-facts"><div><b>${t.farms}</b><span>farm${t.farms === 1 ? '' : 's'} of ${d.block_mw} MW</span></div><div><b>${Math.round(t.gwh).toLocaleString('en-US')}</b><span>GWh a year</span></div><div><b>${t.share.toFixed(1)} %</b><span>of the country’s electricity</span></div></div>
        ${legend('last', 'build first')}
        <p>First: <button type="button" class="atl-link" data-go="${d.order[0]}">${esc(placeName(d, d.order[0]))}</button>. Then: ${d.order.slice(1, 3).map(i => `<button type="button" class="atl-link" data-go="${i}">${esc(placeName(d, i))}</button>`).join(', ')}.</p>
        <button type="button" class="btn sm" data-play><i data-lucide="play"></i>Play</button>
        <small>Conservative energy before losses. Order: energy, less distance and storms, plus places that blow while the others are calm. Country total 2023-24: 95,996 GWh.</small>`;
    }
    if (mode === 'partners') {
      if (from < 0) return `<p class="atl-big">Click any place in the sea.</p>${legend('calm 25 % of the time', '55 %')}<p>Now showing how often each place is calm. After your click the map shows where the wind still blows when your place is calm.</p><button type="button" class="btn sm" data-from="${d.order[0]}">Try ${esc(placeName(d, d.order[0]))}</button>`;
      const b = bestPartner(d, from);
      return `<p class="atl-big">When ${esc(placeName(d, from))} is calm, ${b.pct >= 15 ? `the wind works at <button type="button" class="atl-link" data-go="${b.cell}">${esc(placeName(d, b.cell))}</button> ${b.pct} % of the time` : `the rest of the sea is mostly calm too`}.</p>${legend('0 %', '35 % and more')}
        <p>It is calm here ${d.calm_pct[d.node[from]]} % of the year. ${b.pct >= 15 ? 'Two such farms together give steadier power than one big farm.' : 'A second farm will not help much here: plan for storage or other power.'}</p><button type="button" class="btn sm ghost" data-from="-1">Clear</button>
        <small>Calm: under ${d.calm_ms} m/s. Working wind: ${d.working_ms} m/s or more, at 100 m, in the same hour, 2000-2018.</small>`;
    }
    if (mode === 'months') {
      const v = d.month_ms[month], mean = v.reduce((a, b) => a + b, 0) / v.length;
      return `<p class="atl-big">${LONG[month]}: ${mean.toFixed(1)} m/s</p>${bars(d.month_ms.map(m => m.reduce((a, b) => a + b, 0) / m.length), month)}${legend('3 m/s', '10 m/s')}<button type="button" class="btn sm" data-play><i data-lucide="play"></i>Play</button><p>On average, July has twice the wind of November. October and November are the calmest months, good for repairs when no cyclone is near.</p>`;
    }
    if (mode === 'zones') return `<ul class="atl-zones">${d.zones.map((z, k) => ({ z, k })).sort((a, b) => b.z.open - a.z.open).map(({ z, k }) => `<li><button type="button" data-zone="${k}" aria-pressed="${zone === k}"><i style="background:${ZONE_COLORS[z.name]}"></i><span><b>${esc(z.name)}</b><small>${z.wind_ms} m/s · ${z.depth_m} m deep · ${z.cyclones} cyclones</small></span><em>${z.open ? `${Math.round(z.open / z.cells * 100)} %<small>buildable</small>` : 'too deep'}</em></button></li>`).join('')}</ul>${zone >= 0 ? `<p>${esc(d.zones[zone].name)}, month by month:</p>${bars(d.zones[zone].month_ms, -1, 'is-small')}` : '<p>The AI sorted the sea into six groups by wind, monsoon, depth, distance and storms.</p>'}`;
    const count = d.blocks.map((_, k) => d.block.filter(b => b === k).length), all = d.block.length;
    return `<p class="atl-big">${count[0].toLocaleString('en-US')} of ${all.toLocaleString('en-US')} areas can be built on.</p><div class="atl-stack" aria-hidden="true">${count.map((c, k) => `<i style="flex:${c};background:${LIMIT_COLORS[k]}"></i>`).join('')}</div><ul class="atl-limits">${d.blocks.map((b, k) => `<li><i style="background:${LIMIT_COLORS[k]}"></i><span>${LIMIT_TEXT[b]}</span><b>${count[k].toLocaleString('en-US')}</b></li>`).join('')}</ul><p>Deep water rules out ${(count[1] / all * 100).toFixed(0)} % of the sea. Floating turbines would open part of it, at a higher cost.</p>`;
  };
  const draw = () => {
    if (!d) return;
    box.innerHTML = `<header><b>AI Sea Atlas</b><button type="button" class="btn sm ${tall ? 'on' : ''}" data-tall aria-pressed="${tall}" ${['zones', 'limits'].includes(mode) ? 'disabled' : ''}>3D</button><button type="button" class="atl-x" data-close aria-label="Close the atlas"><i data-lucide="x"></i></button></header>
      <nav role="tablist" aria-label="Atlas maps">${MODES.map(([id, name, icon]) => `<button type="button" role="tab" data-mode="${id}" aria-selected="${id === mode}"><i data-lucide="${icon}"></i><span>${name}</span></button>`).join('')}</nav>
      <div class="atl-body">${body()}</div>`;
    const slider = box.querySelector('#atlGw');
    if (slider) slider.oninput = () => { stop(); farms = Number(slider.value); paint(); refreshPlan(); };
    icons();
  };
  // while dragging, only the figures change: the slider keeps the pointer
  const refreshPlan = () => {
    const t = planTotals(d, farms), s = box.querySelector('#atlGw');
    if (!s) return;
    s.value = farms; s.style.setProperty('--p', `${(farms - 1) / (d.order.length - 1) * 100}%`);
    box.querySelector('.atl-slide b').textContent = `${(t.mw / 1000).toFixed(1)} GW`;
    const v = [t.farms, Math.round(t.gwh).toLocaleString('en-US'), `${t.share.toFixed(1)} %`];
    box.querySelectorAll('.atl-facts b').forEach((el, k) => { el.textContent = v[k]; });
  };
  const play = () => {
    if (timer) { stop(); return; }
    const step = () => {
      if (mode === 'plan') { farms = farms >= d.order.length ? 1 : farms + 1; refreshPlan(); paint(); if (farms >= d.order.length) stop(); } else { month = (month + 1) % 12; paint(); box.querySelector('.atl-body').innerHTML = body(); const b = box.querySelector('[data-play]'); if (b) b.innerHTML = '<i data-lucide="pause"></i>Pause'; icons(); }
    };
    if (mode === 'plan' && farms >= d.order.length) farms = 0;
    timer = setInterval(step, mode === 'plan' ? 160 : reduced() ? 2000 : 1100);
    const b = box.querySelector('[data-play]'); if (b) { b.innerHTML = '<i data-lucide="pause"></i>Pause'; icons(); }
  };
  // frame what matters beside the panel: the buildable sea for the plan, the whole sea for the rest
  const frame = m => {
    const cells = mode === 'plan' ? d.order : d.lat.map((_, i) => i), up = tall && !['zones', 'limits'].includes(mode), wide = m.getContainer().clientWidth > 700;
    const la = cells.map(i => d.lat[i]), lo = cells.map(i => d.lon[i]);
    m.stop();
    m.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: wide ? { left: 356, right: 90, top: 40, bottom: 50 } : { left: 16, right: 16, top: 50, bottom: m.getContainer().clientHeight * 0.56 }, pitch: up ? 55 : 0, bearing: up ? -12 : 0, duration: reduced() ? 0 : 900, essential: true });
  };

  const show = (m, i) => {
    popup?.remove();
    const el = document.createElement('div'), name = placeName(d, i), rank = d.order.indexOf(i) + 1, open = d.block[i] === 0;
    el.className = 'opp-pop';
    el.innerHTML = `<b>${esc(name)}</b><p>${esc(d.zones[d.zone[i]].name)} · ${d.mean_ms[i]} m/s · ${d.depth_m[i]} m deep · ${d.coast_km[i]} km out · ${d.cyclones[i]} cyclones since 1980</p>${bars(d.month_ms.map(x => x[i]), month, 'is-small')}<p>${open ? `Can be built on. Capacity factor ${d.cf_pct[i]} %.${rank ? ` Number ${rank} in the build plan.` : ''}` : `${LIMIT_TEXT[d.blocks[d.block[i]]]}.`}</p>
      <div class="atl-acts">${open ? '<button type="button" class="btn sm primary" data-a="create">Create a site here</button>' : ''}<button type="button" class="btn sm" data-a="partner">Find its wind partner</button></div>`;
    popup = new maplibregl.Popup({ maxWidth: '290px' }).setLngLat([d.lon[i], d.lat[i]]).setDOMContent(el).addTo(m);
    el.querySelector('[data-a="partner"]').onclick = () => { popup.remove(); from = i; setMode('partners'); };
    const c = el.querySelector('[data-a="create"]');
    if (c) c.onclick = () => app.copilot?.createAt(c, { lat: d.lat[i], lon: d.lon[i], name: `AI: ${name}`.slice(0, 48) });
  };
  const setMode = (next, o = {}) => {
    const move = (mode === 'plan') !== (next === 'plan') || tall;
    stop(); popup?.remove(); mode = next; zone = -1;
    if (o.month !== undefined) month = o.month;
    if (o.gw) farms = Math.max(1, Math.min(d?.order.length || 100, Math.round(o.gw * 10)));
    draw(); paint();
    if (on && move && app.map?.ready) frame(app.map.map);
  };
  const ensure = async () => {
    const [m, data] = await Promise.all([readyMap(), loadAtlas()]);
    d = data;
    if (!m.getSource(SOURCE)) {
      m.addSource(SOURCE, { type: 'geojson', data: atlasGeoJson(d) });
      const under = m.getLayer('region-line') ? 'region-line' : undefined;
      m.addLayer({ id: FILL, type: 'fill', source: SOURCE, layout: { visibility: 'none' }, paint: { 'fill-antialias': false, 'fill-color-transition': { duration: 500 } } }, under);
      m.addLayer({ id: TALL, type: 'fill-extrusion', source: SOURCE, layout: { visibility: 'none' }, paint: { 'fill-extrusion-opacity': 0.88, 'fill-extrusion-height-transition': { duration: 700 } } }, under);
      m.on('click', FILL, e => {
        const i = e.features?.[0]?.properties.i;
        if (!on || app.map.pick || i === undefined) return;
        if (mode === 'partners') { from = i; draw(); paint(); } else show(m, i);
      });
      m.on('mousemove', FILL, () => { if (on) m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', FILL, () => { m.getCanvas().style.cursor = ''; });
    }
    return m;
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const s = b.dataset;
    if (s.mode) setMode(s.mode);
    else if (s.close !== undefined) document.querySelector('#viewSeg [data-view="map"]')?.click();
    else if (s.tall !== undefined) { tall = !tall; draw(); paint(); frame(app.map.map); }
    else if (s.play !== undefined) play();
    else if (s.month) { stop(); if (mode === 'months') { month = Number(s.month); draw(); paint(); } }
    else if (s.zone) { zone = zone === Number(s.zone) ? -1 : Number(s.zone); draw(); paint(); }
    else if (s.from) { from = Number(s.from); draw(); paint(); }
    else if (s.go) { const m = app.map.map, i = Number(s.go); m.easeTo({ center: [d.lon[i], d.lat[i]], offset: m.getContainer().clientWidth > 700 ? [150, 90] : [0, -40], zoom: Math.max(m.getZoom(), 7.6), duration: reduced() ? 0 : 900 }); show(m, i); }
  });
  const setVisible = async next => {
    if (on === next) return;
    on = next;
    if (!on) { stop(); box.hidden = true; popup?.remove(); if (d) paint(); tall = false; return; }
    app.copilot?.showMap(false);
    box.hidden = false;
    if (!d) box.innerHTML = '<div class="atl-body"><p>Opening the atlas…</p></div>';
    try {
      const m = await ensure();
      if (!on) return;
      draw(); paint();
      m.resize(); frame(m);
    } catch (e) {
      console.error(e);
      if (!on) return;
      box.innerHTML = `<div class="atl-body"><p>${esc(e?.message || 'The atlas could not be loaded.')}</p><button type="button" class="btn sm" data-again>Try again</button></div>`;
      box.querySelector('[data-again]').onclick = () => { on = false; setVisible(true); };
    }
  };
  app.atlas = {
    setVisible,
    /** Open one of the maps: open('months', {month: 6}), open('plan', {gw: 2}). */
    open(next = mode, o = {}) { if (d) setMode(next, o); else { mode = next; if (o.month !== undefined) month = o.month; if (o.gw) farms = Math.max(1, Math.min(100, Math.round(o.gw * 10))); } if (!on) document.querySelector('#viewSeg [data-view="atlas"]')?.click(); },
    ask: () => askAssistant('What is the AI Sea Atlas and how was it made?'),
  };
}
if (typeof document !== 'undefined') mount();
