/**
 * Places the assistant suggests for a new site (`site_action` of type `candidates`):
 * the list in the chat and numbered markers on the 2D map. Nothing is saved until the user
 * clicks "Create here".
 */

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));
const num = (value, digits = 0) => (Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—');

export function candidatesHtml({ region, candidates }) {
  const rows = candidates.map((c, i) => `
    <li class="ai-place">
      <button type="button" class="ai-place-main" data-fly="${i}" title="Show on the map">
        <span class="ai-place-no">${esc(c.rank)}</span>
        <span><b>${esc(c.name)}</b>
          <span class="mono">${num(c.metrics?.meanWsMs, 1)} m/s · CF ${num((c.metrics?.physicsCf ?? NaN) * 100, 1)}% · ${num(c.depthM)} m deep · ${num(c.coastKm)} km to coast</span></span>
      </button>
      <button type="button" class="btn sm ghost" data-create="${i}">Create here</button>
    </li>`).join('');
  return `
    <div class="ai-action-head"><span class="sample-tag ai-tag">AI</span><b>Best places found</b></div>
    <div class="ai-action-meta">${esc(region)}</div>
    <ol class="ai-places">${rows}</ol>
    <div class="ai-action-buttons"><button type="button" class="btn sm" data-act="all">Show all on map</button></div>
    <div class="ai-action-status" aria-live="polite"></div>`;
}

let markers = [];

export function clearCandidateMarkers() {
  markers.forEach(m => m.remove());
  markers = [];
}

/** Pixels of the map hidden behind the open chat panel and its tab rail (0 when it covers the
 * whole map, as on a phone: there is no visible part to aim at). */
function hiddenRight(map) {
  const area = map.getContainer().getBoundingClientRect();
  const left = [...document.querySelectorAll('#assistantSec, [data-analysis-tab]')]
    .map(el => el.getBoundingClientRect())
    .filter(r => r.width > 0)
    .reduce((x, r) => Math.min(x, r.left), area.right);
  return left - area.left < 160 ? 0 : Math.max(0, area.right - left);
}

/** Numbered markers; the view then shows all of them, or centres on `focus` (an index). */
export function showCandidateMarkers(map, candidates, { focus = null } = {}) {
  if (!map || typeof maplibregl === 'undefined') return;
  clearCandidateMarkers();
  const bounds = new maplibregl.LngLatBounds();
  for (const c of candidates) {
    const el = document.createElement('div');
    el.className = 'ai-place-no ai-place-pin';
    el.textContent = c.rank;
    el.title = `${c.name}: suggested place, not saved`;
    markers.push(new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map));
    bounds.extend([c.lon, c.lat]);
  }
  const right = hiddenRight(map);
  if (focus !== null) {
    const c = candidates[focus];
    map.flyTo({ center: [c.lon, c.lat], zoom: 9, offset: [-right / 2, 0], duration: 1200 });
  } else {
    const side = Math.min(50, (map.getContainer().clientWidth - right) / 5);
    map.fitBounds(bounds, {
      padding: { top: 90, bottom: 90, left: side, right: right + side }, maxZoom: 9, duration: 1200,
    });
  }
}
