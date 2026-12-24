/**
 * AI copilot in the left column:
 * - Find: size, priority and area -> the best sea places, one click to create a site there.
 * - Improve: the score of the selected site, what holds it back and one-click better versions
 *   (always saved as a NEW site; the original is never changed).
 * - Opportunity map: every ~5 km sea cell coloured by its energy; click one to check it.
 * - A score on every site in the list, and an AI insight at the top of each analysis tab.
 */

import { Api } from '../api.js';
import { askAssistant, cached, esc, forget, getOptions, getScore, icons, mountInsight, plainLabel, remoteId, siteKey, whenSaved } from './ai-core.js';
import { scoreRing, scoreTone } from './charts.js';
import { clearCandidateMarkers, showCandidateMarkers } from './site-candidates.js';

const PRIORITIES = [['balanced', 'Balanced'], ['energy', 'Most energy'], ['near_shore', 'Near the coast'], ['shallow', 'Shallow water'], ['fewer_cyclones', 'Fewer cyclones']];
const PLACES = ['Kuakata', 'Payra', 'Bhola', 'Nijhum Dwip', 'Hatiya', 'Sandwip', 'Chattogram', 'Kutubdia', 'Matarbari', 'Moheshkhali', "Cox's Bazar", 'Teknaf', "St. Martin's"];
const LAYER = 'opportunity-fill';
export const OPP_COLORS = ['#253a6e', '#2a6f97', '#1fa187', '#8fd14f', '#fde725'];

/** Sea cells as map polygons; ruled-out cells carry no opportunity value. */
export function heatmapGeoJson(d) {
  const h = d.stepDeg / 2;
  return {
    type: 'FeatureCollection',
    features: d.lat.map((lat, i) => {
      const lon = d.lon[i], r = v => Number(v.toFixed(4));
      const [w, e, s, n] = [r(lon - h), r(lon + h), r(lat - h), r(lat + h)];
      const o = d.opportunity[i];
      return { type: 'Feature', properties: { ok: o !== null, o: o ?? 0, i }, geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } };
    }),
  };
}

function mountCopilot() {
  const { app, store } = window;
  const root = document.getElementById('aiCopilotSec');
  if (!app || !store || !root) return;
  const toast = (...x) => app.toast?.(...x);
  const find = { mw: 60, priority: 'balanced', near: '' };
  let mode = 'find', scores = new Map(), scoresFor = '', improveTurn = 0, mapOn = false, results = null;

  root.innerHTML = `
    <div class="sec-h"><h3><i data-lucide="sparkles" class="cop-spark"></i>AI copilot</h3><button type="button" class="btn sm cop-map" data-c="map" aria-pressed="false" title="Colour the sea by wind energy opportunity"><i data-lucide="map"></i>Opportunity map</button></div>
    <form class="cop-ask" data-c="ask"><input class="input" maxlength="300" aria-label="Tell the AI what you want" placeholder="Tell the AI what you want…"><button class="btn sm primary" aria-label="Ask the AI"><i data-lucide="arrow-up"></i></button></form>
    <div class="cop-tabs" role="tablist" aria-label="AI copilot"><button type="button" role="tab" data-mode="find" aria-selected="true">Find a site</button><button type="button" role="tab" data-mode="improve" aria-selected="false">Improve this site</button></div>
    <div data-c="find"></div><div data-c="improve" hidden></div>`;
  const at = n => root.querySelector(`[data-c="${n}"]`);

  /* ---- find ---- */
  at('find').innerHTML = `
    <div class="field"><label for="copMw">Size <span class="val" data-c="mw">60 MW</span></label><input type="range" id="copMw" min="10" max="300" step="10" value="60"></div>
    <div class="cop-chips" role="group" aria-label="What matters most">${PRIORITIES.map(([id, name]) => `<button type="button" data-priority="${id}" aria-pressed="${id === 'balanced'}">${name}</button>`).join('')}</div>
    <div class="field"><label for="copNear">Where</label><select class="input" id="copNear"><option value="">Anywhere in the Bay of Bengal</option>${PLACES.map(p => `<option value="${esc(p)}">Near ${esc(p)}</option>`).join('')}</select></div>
    <button type="button" class="btn sm block primary" data-c="go"><i data-lucide="search"></i>Find the best places</button>
    <div data-c="results" aria-live="polite"></div>`;
  const mwEl = at('find').querySelector('#copMw');
  const paintMw = () => { at('mw').textContent = `${find.mw} MW`; mwEl.style.setProperty('--p', `${(find.mw - 10) / 290 * 100}%`); };
  mwEl.oninput = () => { find.mw = Number(mwEl.value); paintMw(); };
  paintMw();
  at('find').querySelector('#copNear').onchange = e => { find.near = e.target.value; };
  at('find').querySelectorAll('[data-priority]').forEach(b => {
    b.onclick = () => { find.priority = b.dataset.priority; at('find').querySelectorAll('[data-priority]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); };
  });

  const needSignIn = () => {
    if (Api.signedIn && !app.siteSync?.isSampleMode) return false;
    toast('Sign in first: the AI copilot works with your saved sites.');
    document.getElementById('settingsMenu')?.showPopover?.();
    document.getElementById('loginEmail')?.focus();
    return true;
  };
  const showNew = res => {
    const local = app.siteSync?.addRemote?.(res.site);
    clearCandidateMarkers();
    scoresFor = '';
    if (local) store.selectSite(local.id);
    app.commands?.apply?.({ action: 'show_view', view: '2d' });
    toast(`Created ${res.site.name}`);
  };
  const create = async (button, path, body) => {
    const text = button.innerHTML;
    button.disabled = true; button.textContent = 'Creating…';
    try { showNew(await Api.post(path, body)); } catch (e) { toast(`Could not create the site: ${e?.message || 'request failed'}`, 'err'); }
    button.disabled = false; button.innerHTML = text;
  };

  const drawResults = () => {
    const box = at('results');
    if (!results) { box.innerHTML = ''; return; }
    const { candidates, search } = results;
    box.innerHTML = `<p class="note">Checked ${search.cellsSearched.toLocaleString('en-US')} sea areas, ${search.cellsSuitable.toLocaleString('en-US')} are suitable.${search.widened ? ` ${esc(search.widened)}` : ''}</p>
      <ol class="cop-found">${candidates.map((c, i) => `<li><button type="button" class="cop-place" data-fly="${i}" title="Show on the map"><span class="ai-place-no">${c.rank}</span><span><b>${esc(c.name)}</b><small>${(c.metrics.physicsAepMwh / 1000).toFixed(0)} GWh a year · ${c.metrics.meanWsMs.toFixed(1)} m/s · ${c.depthM.toFixed(0)} m deep</small><small>${c.suggestedCount} × ${esc(c.turbine.split(',')[0])}, ${c.metrics.installedCapacityMw.toFixed(0)} MW</small></span></button><button type="button" class="btn sm" data-create="${i}">Create</button></li>`).join('')}</ol>
      <button type="button" class="btn sm ghost" data-c="clear">Clear results</button>`;
    box.querySelectorAll('[data-fly]').forEach(b => { b.onclick = () => showCandidateMarkers(app.map?.map, candidates, { focus: Number(b.dataset.fly) }); });
    box.querySelectorAll('[data-create]').forEach(b => {
      const c = candidates[Number(b.dataset.create)];
      b.onclick = () => create(b, '/site-design/sites', { lat: c.lat, lon: c.lon, model: c.turbineClassId, count: c.suggestedCount, layoutDir: c.suggestedLayoutDir, name: `AI: ${c.name}`.slice(0, 48) });
    });
    box.querySelector('[data-c="clear"]').onclick = () => { results = null; clearCandidateMarkers(); drawResults(); };
  };
  at('go').onclick = async () => {
    if (needSignIn()) return;
    const go = at('go'), text = go.innerHTML;
    go.disabled = true; go.textContent = 'Searching the whole sea…';
    try {
      const q = new URLSearchParams({ targetMw: find.mw, priority: find.priority, limit: 3 });
      if (find.near) q.set('near', find.near);
      results = await Api.get(`/site-design/suggestions?${q}`);
      drawResults();
      app.commands?.apply?.({ action: 'show_view', view: '2d' });
      showCandidateMarkers(app.map?.map, results.candidates);
    } catch (e) { results = null; at('results').innerHTML = `<p class="cop-err">${esc(e?.message || 'The search failed. Try again.')}</p>`; }
    go.disabled = false; go.innerHTML = text; icons();
  };

  /* ---- improve ---- */
  const drawImprove = async () => {
    const box = at('improve'), site = store.site(), turn = ++improveTurn;
    if (mode !== 'improve') return;
    if (!site) { box.innerHTML = '<div class="empty">Select a site above and the AI will score it.</div>'; return; }
    if (!remoteId(site)) { box.innerHTML = '<div class="empty">Sign in to score and improve your saved sites.</div>'; return; }
    box.innerHTML = '<div class="ins-wait" role="status" aria-label="Scoring this site"><i></i><i></i><i></i></div>';
    try {
      await whenSaved(site);
      const [score, more] = await Promise.all([getScore(site), getOptions(site)]);
      if (turn !== improveTurn) return;
      const better = more.options.filter(o => (o.physicsAepChangePct ?? 0) > 0.5).slice(0, 4);
      box.innerHTML = `
        <div class="cop-score">${scoreRing(score.score)}<div><b>${{ strong: 'Strong site', promising: 'Promising site', weak: 'Weak site', poor: 'Poor site' }[score.verdict]}</b><span>${esc(score.siteName)}</span></div></div>
        ${score.cautions.map(c => `<p class="cop-caution"><i data-lucide="triangle-alert"></i><span>${esc(c)}</span></p>`).join('')}
        <ul class="cop-parts">${score.parts.map(p => `<li title="${esc(p.detail)}"><span>${esc(p.label)}</span>${p.score === null ? '<em>not checked</em>' : `<i class="cop-bar is-${scoreTone(p.score)}"><u style="width:${p.score}%"></u></i><b>${p.score}</b>`}</li>`).join('')}</ul>
        ${better.length ? `<div class="cop-h">Better versions</div><ul class="cop-better">${better.map((o, i) => `<li><span><b>+${Math.round(o.physicsAepChangePct)} % energy</b><small>${esc(plainLabel(o.label))}</small></span><button type="button" class="btn sm" data-better="${i}">Create copy</button></li>`).join('')}</ul><p class="note">A copy is a new site. ${esc(site.name)} stays as it is.</p>` : '<p class="note">No better turbine or nearby sea place was found.</p>'}
        <button type="button" class="btn sm ghost" data-c="why">Ask the AI why</button>`;
      box.querySelectorAll('[data-better]').forEach(b => {
        const o = better[Number(b.dataset.better)];
        const change = o.kind === 'turbine_class' ? { model: o.metrics.turbineClassId } : { lat: o.lat, lon: o.lon };
        b.onclick = () => create(b, `/site-design/sites/${remoteId(site)}/variant`, change);
      });
      box.querySelector('[data-c="why"]').onclick = () => askAssistant(`Why does ${site.name} score ${score.score} out of 100, and what should I change first?`);
      icons();
    } catch (e) { if (turn === improveTurn) box.innerHTML = `<p class="cop-err">${esc(e?.message || 'The score could not be loaded.')}</p>`; }
  };
  root.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      mode = b.dataset.mode;
      root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      at('find').hidden = mode !== 'find'; at('improve').hidden = mode !== 'improve';
      drawImprove();
    };
  });
  at('ask').onsubmit = e => {
    e.preventDefault();
    const input = at('ask').querySelector('input'), q = input.value.trim();
    if (!q) { input.focus(); return; }
    input.value = '';
    askAssistant(q);
  };

  /* ---- scores in the site list ---- */
  const badges = () => {
    document.querySelectorAll('#sitesSec .site-item').forEach(el => {
      el.querySelector('.site-score')?.remove();
      const s = store.site(el.dataset.site), v = s && scores.get(remoteId(s));
      if (v === undefined || v === null) return;
      el.querySelector('.site-meta')?.insertAdjacentHTML('beforeend', `<span class="site-score is-${scoreTone(v)}" title="AI copilot score: ${v} out of 100">${v}</span>`);
    });
  };
  const loadScores = async () => {
    if (!Api.signedIn || app.siteSync?.isSampleMode) { scores = new Map(); scoresFor = ''; badges(); return; }
    const want = store.sites.map(siteKey).join(';');
    if (want === scoresFor || store.sites.some(s => app.siteSync.isPending?.(s.id))) return;
    scoresFor = want;
    try {
      const rows = await cached(`scores|${want}`, () => Api.get('/site-design/scores'));
      if (scoresFor === want) { scores = new Map(rows.map(r => [r.siteId, r.score])); badges(); }
    } catch (e) { console.error(e); if (scoresFor === want) scoresFor = ''; }
  };
  let scoreTimer = 0;
  const scoresSoon = () => { clearTimeout(scoreTimer); scoreTimer = setTimeout(loadScores, 500); };

  /* ---- opportunity map ---- */
  const legend = document.createElement('div');
  legend.className = 'opp-legend'; legend.hidden = true;
  document.getElementById('mapPane')?.append(legend);
  let popup = null, shown = null;
  const readyMap = () => new Promise((done, fail) => {
    const end = Date.now() + 15000;
    (function look() { if (app.map?.ready) done(app.map.map); else if (Date.now() > end) fail(new Error('The map is not ready.')); else setTimeout(look, 100); })();
  });
  const cellPopup = async (m, lngLat) => {
    popup?.remove();
    const box = document.createElement('div');
    box.className = 'opp-pop'; box.textContent = 'Checking this place…';
    popup = new maplibregl.Popup({ closeButton: true, maxWidth: '270px' }).setLngLat(lngLat).setDOMContent(box).addTo(m);
    try {
      const c = await Api.get(`/site-design/check?lat=${lngLat.lat.toFixed(4)}&lon=${lngLat.lng.toFixed(4)}`);
      box.innerHTML = `<b>${esc(c.place)}</b>${c.metrics ? `<p>${c.metrics.meanWsMs.toFixed(1)} m/s · capacity factor ${(c.metrics.physicsCf * 100).toFixed(1)} %${c.depthM === null ? '' : ` · ${c.depthM.toFixed(0)} m deep · ${c.coastKm.toFixed(0)} km to the coast`}</p>` : ''}
        ${c.betterThanPctOfSuitableCells === null ? '' : `<p>Better than <strong>${c.betterThanPctOfSuitableCells.toFixed(0)} %</strong> of the suitable sea.</p>`}
        ${c.problems.map(x => `<p class="cop-caution">${esc(x)}</p>`).join('')}
        ${c.metrics && c.atSea ? '<button type="button" class="btn sm primary">Create a site here</button>' : ''}`;
      const b = box.querySelector('button');
      if (b) b.onclick = async () => { await create(b, '/site-design/sites', { lat: Number(c.lat.toFixed(5)), lon: Number(c.lon.toFixed(5)), model: c.metrics.turbineClassId, name: `AI: ${c.place}`.slice(0, 48) }); popup?.remove(); };
    } catch (e) { box.textContent = e?.message || 'This place could not be checked.'; }
  };
  const showMap = async on => {
    mapOn = on;
    at('map').setAttribute('aria-pressed', String(on));
    at('map').classList.toggle('on', on);
    try {
      if (!on) { legend.hidden = true; popup?.remove(); const m = app.map?.map; if (m?.getLayer(LAYER)) m.setLayoutProperty(LAYER, 'visibility', 'none'); return; }
      app.commands?.apply?.({ action: 'show_view', view: '2d' });
      legend.hidden = false; legend.innerHTML = '<b>Loading the opportunity map…</b>';
      const [m, d] = await Promise.all([readyMap(), cached('heatmap', () => Api.get('/site-design/heatmap'))]);
      if (!mapOn) return;
      shown = d;
      if (!m.getSource('opportunity')) {
        m.addSource('opportunity', { type: 'geojson', data: heatmapGeoJson(d) });
        m.addLayer({ id: LAYER, type: 'fill', source: 'opportunity', paint: {
          'fill-antialias': false,
          'fill-color': ['case', ['get', 'ok'], ['interpolate', ['linear'], ['get', 'o'], ...OPP_COLORS.flatMap((c, i) => [i * 25, c])], '#0b0f14'],
          'fill-opacity': ['case', ['get', 'ok'], 0.72, 0.28],
        } }, m.getLayer('region-line') ? 'region-line' : undefined);
        m.on('click', LAYER, e => { if (mapOn && !app.map.pick) cellPopup(m, e.lngLat); });
        m.on('mousemove', LAYER, e => { const i = e.features?.[0]?.properties.i, hint = legend.querySelector('[data-hint]'); if (!mapOn || i === undefined || !hint) return; hint.textContent = shown.opportunity[i] === null ? `Ruled out · ${shown.depthM[i]} m deep · ${shown.coastKm[i]} km out` : `Better than ${shown.opportunity[i]} % · capacity factor ${shown.capacityFactorPct[i].toFixed(1)} %`; });
      }
      m.setLayoutProperty(LAYER, 'visibility', 'visible');
      legend.innerHTML = `<b>Wind energy opportunity</b><div class="opp-bar" style="background:linear-gradient(90deg,${OPP_COLORS.join(',')})"></div><div class="opp-ends"><span>less energy</span><span>most energy</span></div><p data-hint>Click any coloured area to check it.</p><small title="${esc(d.how)}">${d.cellsSuitable.toLocaleString('en-US')} of ${d.lat.length.toLocaleString('en-US')} sea areas suitable. Dark areas are ruled out.</small>`;
      app.map.fitRegion?.(true);
    } catch (e) { console.error(e); toast(e?.message || 'The opportunity map could not be loaded.', 'err'); if (on) showMap(false); }
  };
  at('map').onclick = () => { if (mapOn || !needSignIn()) showMap(!mapOn); };
  document.querySelectorAll('#viewSeg button').forEach(b => b.addEventListener('click', () => { if (mapOn && b.dataset.view !== 'map') showMap(false); }));

  /* ---- an insight on top of each tab (Finance has its own, tied to its inputs) ---- */
  const content = document.getElementById('analysisContent'), box = document.getElementById('aiInsightSec');
  let insightOn = '', insightTimer = 0;
  const insight = () => {
    clearTimeout(insightTimer);
    insightTimer = setTimeout(() => {
      const view = content.dataset.view, site = store.site();
      box.hidden = !site || !['overview', 'wind', 'yield'].includes(view);
      if (box.hidden || content.hidden) return;
      const want = `${view}|${siteKey(site)}|${remoteId(site)}`;
      if (want === insightOn) return;
      insightOn = want;
      mountInsight(box, site, view);
    }, 350);
  };
  new MutationObserver(insight).observe(content, { attributes: true, attributeFilter: ['data-view', 'hidden'] });

  const refresh = () => { insight(); drawImprove(); scoresSoon(); };
  store.on('ui:sites', () => { badges(); scoresSoon(); });
  store.on('site:selected', refresh);
  store.on('sites:synced', ({ ok }) => { if (ok) { forget('scores|'); refresh(); } });
  Api.onChange?.(signedIn => { results = null; drawResults(); clearCandidateMarkers(); insightOn = ''; if (!signedIn && mapOn) showMap(false); refresh(); });
  app.copilot = {
    showMap,
    scores: () => scores,
    /** Create a site at a sea place; `body` is {lat, lon, name}. */
    async createAt(button, { lat, lon, name }) {
      if (needSignIn()) return;
      await create(button, '/site-design/sites', { lat, lon, name, model: 'g62' });
    },
    /** Run a search from outside: {mw, priority, near}. */
    find(o = {}) {
      root.querySelector('[data-mode="find"]').click();
      if (o.mw) { find.mw = Math.max(10, Math.min(300, Math.round(o.mw / 10) * 10)); mwEl.value = find.mw; paintMw(); }
      if (o.priority) at('find').querySelector(`[data-priority="${o.priority}"]`)?.click();
      find.near = o.near || ''; at('find').querySelector('#copNear').value = find.near;
      document.body.classList.remove('left-collapsed');
      root.scrollIntoView({ block: 'start' });
      at('go').click();
    },
    improve() { document.body.classList.remove('left-collapsed'); root.querySelector('[data-mode="improve"]').click(); root.scrollIntoView({ block: 'start' }); },
  };
  icons();
  refresh();
}

if (typeof document !== 'undefined') mountCopilot();
