/**
 * The visual blocks a section can show. To add one: write a function here (or call `register`
 * from another module) and put its name in the section's "Visual" field in the admin panel.
 * A block gets its element and { live, doc, photos, changelog }.
 */
import { ARCH } from './arch.js';
import { dayName, esc, num, timeName } from './util.js';
import { GRID } from './grid.js';
import { PITCH } from './pitch.js';
import { PITCH_MORE } from './pitch-more.js';
import { PITCH_WIND } from './pitch-wind.js';
import { plannerFrame } from './planner-frame.js';
import { plantBuilder } from './plant.js';
import { WIND } from './wind.js';

export const blocks = new Map();
export const register = (name, label, draw) => blocks.set(name, { label, draw });
const need = (value, el) => { if (value) return true; el.innerHTML = '<p class="wait">This live block is not available right now.</p>'; return false; };

for (const [name, label, draw, needs] of [...PITCH, ...PITCH_WIND, ...PITCH_MORE, ...WIND, ...GRID, ...ARCH, ['wind-demo', 'Live demo: build a virtual wind plant', plantBuilder, 'wind'], ['grid-demo', 'Live demo: the Grid Planner Dashboard (a simulation)', plannerFrame]]) register(name, label, (el, page) => (needs && ![needs].flat().every(n => need(page.live[n], el)) ? undefined : draw(el, page)));

const big = (value, label) => `<div><b>${value}</b><span>${label}</span></div>`;

const initials = name => name.trim().split(/\s+/).map(w => [...w][0]).slice(0, 2).join('').toUpperCase();
register('team', 'Team cards', (el, { doc, photos, savedCopy }) => {
  if (!doc.team.length) { el.innerHTML = `<p class="wait">${savedCopy ? 'The team is shown here when our server is back.' : 'The team has not been added yet.'}</p>`; return; }
  el.innerHTML = `${doc.teamName ? `<p class="team-name">${esc(doc.teamName)}</p>` : ''}<ul class="team">${doc.team.map(m => `<li>${photos[m.photoId] ? `<img src="${esc(photos[m.photoId])}" alt="" width="400" height="400">` : `<span class="ini" aria-hidden="true">${esc(initials(m.name))}</span>`}<b>${esc(m.name)}</b><span>${esc(m.role)}</span>${m.org ? `<span class="org">${esc(m.org)}</span>` : ''}${m.work ? `<small>${esc(m.work)}</small>` : ''}${m.email ? `<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : ''}</li>`).join('')}</ul>`;
});

const STATUS = { live: 'Live', off: 'Switched off', missing: 'Not on this server' };
register('features', 'Live feature matrix', (el, { live }) => {
  if (!need(live.features, el)) return;
  el.innerHTML = `<div class="scroll"><table><thead><tr><th>Feature</th><th>Group</th><th>Status</th></tr></thead><tbody>${live.features.features.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.group)}</td><td><span class="st is-${f.status}">${STATUS[f.status]}</span>${f.why ? ` <small>${esc(f.why)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
});

register('api', 'Live API list', (el, { live }) => {
  if (!need(live.api, el)) return;
  const groups = Map.groupBy ? Map.groupBy(live.api.endpoints, e => e.group) : live.api.endpoints.reduce((m, e) => m.set(e.group, [...(m.get(e.group) || []), e]), new Map());
  el.innerHTML = `<label class="filter">Filter <input type="search" placeholder="for example: yield"></label><div class="api">${[...groups].map(([g, list]) => `<details><summary>${esc(g)} <small>${list.length}</small></summary>${list.map(e => `<div class="ep" data-t="${esc(`${e.method} ${e.path} ${e.summary}`.toLowerCase())}"><code><b class="m-${e.method.toLowerCase()}">${e.method}</b> ${esc(e.path)}</code><span>${e.auth ? '<abbr title="Needs sign-in">🔒</abbr> ' : ''}${esc(e.summary)}</span></div>`).join('')}</details>`).join('')}</div>`;
  el.querySelector('input').oninput = ev => {
    const q = ev.target.value.trim().toLowerCase();
    for (const d of el.querySelectorAll('details')) {
      let any = false;
      for (const r of d.querySelectorAll('.ep')) { r.hidden = !!q && !r.dataset.t.includes(q); any ||= !r.hidden; }
      d.hidden = !any; d.open = !!q && any;
    }
  };
});

register('agents', 'Live list of AI agents', (el, { live }) => {
  if (!need(live.agents, el)) return;
  el.innerHTML = `<div class="scroll"><table><thead><tr><th>Agent</th><th>What it handles</th></tr></thead><tbody>${live.agents.agents.map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.does)}</td></tr>`).join('')}</tbody></table></div><p class="small">Language models: ${live.agents.models.map(m => `<code>${esc(m)}</code>`).join(', ')}</p>`;
});

const PART = { ok: ['is-live', 'Working'], not_configured: ['is-off', 'Switched off'], missing: ['is-off', 'Not here'], down: ['is-missing', 'Down'] };
register('health', 'Live system status', (el, { live }) => {
  if (!need(live.health, el)) return;
  const h = live.health;
  el.innerHTML = `<ul class="health">${Object.entries(h.parts).map(([n, s]) => `<li><span>${esc(n)}</span><span class="st ${(PART[s] || PART.missing)[0]}">${(PART[s] || ['', esc(s)])[1]}</span></li>`).join('')}</ul>
    <div class="bigs is-small">${big(num(h.requests), 'requests since the last restart')}${big(h.medianMs == null ? '–' : `${num(h.medianMs)} ms`, 'usual answer time')}${big(h.p95Ms == null ? '–' : `${num(h.p95Ms)} ms`, '19 of 20 answers are faster')}${big(num(h.serverErrors), 'server errors')}</div>
    <p class="small">Read ${timeName(live.readAt)}, running since ${timeName(h.since)}. Version ${esc(h.version)}, database schema ${esc(h.schema)}.</p>`;
});

register('views', 'Live page visits', (el, { live }) => {
  if (!need(live.views, el)) return;
  const max = Math.max(1, ...live.views.days.map(d => d.views));
  el.innerHTML = `<figure class="versus"><div><h4>Visits to this page: ${num(live.views.total)}</h4>${live.views.days.map(d => `<p class="is-plan"><span>${dayName(d.day)}</span><i style="width:${(d.views / max * 100).toFixed(1)}%"></i><b>${num(d.views)}</b></p>`).join('')}</div></figure>`;
});

register('changelog', 'Versions of this page', (el, { changelog }) => {
  el.innerHTML = `<div class="scroll"><table><thead><tr><th>Version</th><th>Published</th><th>Change</th></tr></thead><tbody>${changelog.map(v => `<tr><td>${v.number}</td><td>${timeName(v.createdAt)}</td><td>${esc(v.note)}</td></tr>`).join('')}</tbody></table></div>`;
});

let mermaid;
export async function drawDiagram(el, source) {
  try {
    mermaid ||= import('https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs').then(m => {
      m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: 'IBM Plex Sans, sans-serif', themeVariables: { primaryColor: '#eef2fb', primaryBorderColor: '#3557c9', primaryTextColor: '#101828', lineColor: '#5b6779', clusterBkg: '#fafbfc', clusterBorder: '#d5dbe3', edgeLabelBackground: '#ffffff', fontSize: '16px' }, flowchart: { wrappingWidth: 150, nodeSpacing: 22, rankSpacing: 38, padding: 10 } });
      return m.default;
    });
    const { svg } = await (await mermaid).render(`d${Math.random().toString(36).slice(2)}`, source);
    el.innerHTML = svg;
    const drawn = el.querySelector('svg'); // small screens scroll sideways instead of shrinking the text
    drawn.style.minWidth = `${Math.min(620, drawn.viewBox.baseVal.width)}px`;
    el.classList.remove('is-text');
    return true;
  } catch (err) {
    document.querySelectorAll('body > [id^="dd"]').forEach(n => n.remove()); // left over by a failed drawing
    if (String(err?.message || '').includes('import')) mermaid = null; // offline: try again next time
    el.classList.add('is-text'); el.textContent = source;
    return false;
  }
}
