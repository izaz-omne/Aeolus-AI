/**
 * The visual blocks a section can show. To add one: write a function here (or call `register`
 * from another module) and put its name in the section's "Visual" field in the admin panel.
 * A block gets its element and { live, doc, photos, changelog }.
 */
import { legend, lineChart, mountDemo } from './demo.js';
import { Api, bdt, dayName, esc, hourName, num, plural, timeName } from './util.js';

export const blocks = new Map();
export const register = (name, label, draw) => blocks.set(name, { label, draw });
const need = (value, el) => { if (value) return true; el.innerHTML = '<p class="wait">This live block is not available right now.</p>'; return false; };

register('dr-profile', 'Chart: oil power by hour', (el, { live }) => {
  if (!need(live.demand, el)) return;
  const v = live.demand.profile.oil, max = Math.max(...v), W = 760, H = 300, slot = W / 24;
  el.innerHTML = `<figure><svg viewBox="0 0 ${W} ${H}" class="cols" role="img" aria-label="Average oil power by hour in 2026: ${num(Math.min(...v))} megawatts at dawn, ${num(max)} in the evening.">
    ${v.map((mw, h) => { const y = mw / max * (H - 62), label = mw === max || mw === Math.min(...v); return `<rect class="${h >= 17 && h < 23 ? 'hot' : ''}" x="${(h * slot + 2).toFixed(1)}" y="${(H - 28 - y).toFixed(1)}" width="${(slot - 4).toFixed(1)}" height="${y.toFixed(1)}" rx="3"><title>${hourName(h)}: ${num(mw)} MW</title></rect>${label && v.indexOf(mw) === h ? `<text class="val" x="${h * slot + slot / 2}" y="${H - (h < 12 ? 52 : 38) - y}" text-anchor="middle">${num(mw)} MW</text>` : ''}`; }).join('')}
    ${[0, 6, 12, 18, 23].map(h => `<text x="${h * slot + slot / 2}" y="${H - 6}" text-anchor="middle">${hourName(h)}</text>`).join('')}</svg>
    <figcaption>Power made from oil, average day of 2026. Orange: 5 pm to 11 pm.</figcaption></figure>`;
});

register('dr-hero', 'Chart: one day before and after', async el => {
  const plan = await Api.post('/demand/plan', { day: '2026-10-12' });
  el.innerHTML = `<figure>${legend(plan, 'savings')}${lineChart(plan, 'savings')}<figcaption>12 October 2026, a day near the yearly average: ${num(plan.savings.peakCutMw)} MW off the peak, by moving pumps, charging and cooling. Simulated on the real grid log.</figcaption></figure>`;
});

register('dr-steps', 'Four steps: usage to savings', el => {
  el.innerHTML = `<ol class="flow"><li><b>Usage</b><span>Read the grid's hourly log</span></li><li><b>Forecast</b><span>Tomorrow, hour by hour</span></li><li><b>Control</b><span>Pick better hours, check the grid limits</span></li><li><b>Savings</b><span>Score it on what really happened</span></li></ol>`;
});

register('dr-demo', 'Live demo: grid planner', el => mountDemo(el));

const big = (value, label) => `<div><b>${value}</b><span>${label}</span></div>`;
register('dr-proof', 'Numbers: test results', (el, { live }) => {
  if (!need(live.demand, el)) return;
  const d = live.demand, p = d.methods.plan;
  el.innerHTML = `<div class="bigs">${big(`${num(p.outageAvoidedGwh)} GWh`, `less cut off, of ${num(p.outageGwh)}`)}${big(`${num(p.peakCutMw)} MW`, 'off the daily peak, on average')}${big(`${num(d.forecastMapePct, 1)} %`, `forecast error; "same as yesterday" gives ${num(d.yesterdayMapePct, 1)} %`)}</div>`;
});

register('dr-methods', 'Chart: fixed rule against AEOLUS', (el, { live }) => {
  if (!need(live.demand, el)) return;
  const { rule, plan } = live.demand.methods, days = live.demand.days;
  const rows = [['Lower peak', rule.peakCutMw, plan.peakCutMw, 'MW'], ['Electricity no longer cut off', rule.outageAvoidedGwh, plan.outageAvoidedGwh, 'GWh'], ['Days with a worse peak', rule.worsePeakDays, plan.worsePeakDays, `of ${days}`]];
  el.innerHTML = `<figure class="versus">${rows.map(([name, a, b, unit]) => { const max = Math.max(a, b); return `<div><h4>${name}</h4>${[['Fixed rule', a, 'is-rule'], ['AEOLUS', b, 'is-plan']].map(([who, v, cls]) => `<p class="${cls}"><span>${who}</span><i style="width:${(v / max * 100).toFixed(1)}%"></i><b>${num(v)} ${unit}</b></p>`).join('')}</div>`; }).join('')}
    <figcaption>Fixed rule: "avoid 5 pm to 11 pm, use 11 pm to 7 am", every day of the year.</figcaption></figure>`;
});

register('dr-daily', 'Chart: peak cut on every test day', async el => {
  const d = await Api.get('/demand/backtest'), v = d.daily, W = 900, H = 260, L = 56, B = 28, T = 14;
  const hi = Math.max(...v.map(r => r.peakCutMw)), lo = Math.min(0, ...v.map(r => r.peakCutMw)), y = n => T + (hi - n) / (hi - lo) * (H - T - B), slot = (W - L) / v.length;
  const months = v.flatMap((r, i) => (i === 0 || r.day.slice(0, 7) !== v[i - 1].day.slice(0, 7) ? [[i, r.day]] : []));
  el.innerHTML = `<figure><svg viewBox="0 0 ${W} ${H}" class="cols" role="img" aria-label="Peak cut on each of ${v.length} days, average ${num(d.methods.plan.peakCutMw)} megawatts.">
    ${[0, 400, 800].filter(n => n <= hi).map(n => `<line class="g${n ? '' : ' is-zero'}" x1="${L}" x2="${W}" y1="${y(n)}" y2="${y(n)}"/><text x="${L - 8}" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')}
    ${v.map((r, i) => `<rect class="${r.peakCutMw < 0 ? 'bad' : 'plan'}" x="${(L + i * slot).toFixed(1)}" width="${(slot * 0.8).toFixed(2)}" y="${Math.min(y(r.peakCutMw), y(0)).toFixed(1)}" height="${Math.max(0.8, Math.abs(y(r.peakCutMw) - y(0))).toFixed(1)}"><title>${dayName(r.day)}: ${num(r.peakCutMw)} MW</title></rect>`).join('')}
    ${months.map(([i, day]) => `<text x="${L + i * slot + 2}" y="${H - 6}">${new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short' })}</text>`).join('')}</svg>
    <figcaption>Megawatts off the peak, every test day of 2026. Below the line, the peak rose (${plural(d.methods.plan.worsePeakDays, 'day')}). It is higher from January to May, when irrigation can move.</figcaption></figure>`;
});

register('dr-bill', 'Calculator: what a customer saves', async el => {
  const { tariffs: t } = await Api.get('/demand/assumptions');
  el.innerHTML = `<div class="bill"><label>Customer <select>${t.classes.map(c => `<option value="${c.key}">${esc(c.name)}</option>`).join('')}</select></label>
    <label>Moved out of the evening <output></output><input type="range" min="0" max="2000" step="50" value="500"></label>
    <p class="answer"><b></b><span></span></p><small>Prices before VAT: <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.source)}</a>. Evening means ${esc(t.peakHours)}.</small></div>`;
  const [sel, range] = [el.querySelector('select'), el.querySelector('input')];
  const show = () => {
    const c = t.classes.find(k => k.key === sel.value), per = c.peak - c.offPeak;
    el.querySelector('output').textContent = `${num(range.value)} kWh a day`;
    el.querySelector('.answer b').textContent = per > 0 ? `${bdt(per * range.value * 30)} a month` : 'Nothing today';
    el.querySelector('.answer span').textContent = per > 0 ? `saved: Tk ${c.peak.toFixed(2)} in the evening, Tk ${c.offPeak.toFixed(2)} at other hours` : `this customer pays Tk ${c.peak.toFixed(2)} at every hour`;
  };
  sel.onchange = show; range.oninput = show; show();
});

register('dr-wind', 'Chart: shifting with and without wind', async el => {
  const p = await Api.post('/demand/plan', { day: '2026-08-30', windMw: 500 }), s = p.savings;
  const rows = [['Shifting use', s.outageAvoidedMwh], ['Shifting use and 500 MW of wind', s.outageAvoidedMwh + s.wind.outageAvoidedMwh]], max = rows[1][1];
  el.innerHTML = `<figure class="versus"><div><h4>Electricity no longer cut off, 30 August 2026</h4>${rows.map(([n, v], i) => `<p class="${i ? 'is-plan' : 'is-rule'}"><span>${n}</span><i style="width:${(v / max * 100).toFixed(1)}%"></i><b>${num(v)} MWh</b></p>`).join('')}</div><figcaption>Of ${num(s.outageMwh)} MWh cut off that day. Wind is scaled up from the real output of the Cox's Bazar wind farm.</figcaption></figure>`;
});

register('dr-checks', 'List: grid checks', async el => {
  const p = await Api.post('/demand/plan', { day: '2026-08-30' });
  el.innerHTML = `<ul class="checks is-big">${p.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`;
});

const initials = name => name.trim().split(/\s+/).map(w => [...w][0]).slice(0, 2).join('').toUpperCase();
register('team', 'Team cards', (el, { doc, photos }) => {
  if (!doc.team.length) { el.innerHTML = '<p class="wait">The team has not been added yet.</p>'; return; }
  el.innerHTML = `${doc.teamName ? `<p class="team-name">${esc(doc.teamName)}</p>` : ''}<ul class="team">${doc.team.map(m => `<li>${photos[m.photoId] ? `<img src="${esc(photos[m.photoId])}" alt="" width="400" height="400">` : `<span class="ini" aria-hidden="true">${esc(initials(m.name))}</span>`}<b>${esc(m.name)}</b><span>${esc(m.role)}</span>${m.email ? `<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : ''}</li>`).join('')}</ul>`;
});

const STATUS = { live: 'Live', off: 'Switched off', missing: 'Not on this server' };
register('features', 'Live feature matrix', (el, { live }) => {
  if (!need(live.features, el)) return;
  el.innerHTML = `<div class="scroll"><table><thead><tr><th>Feature</th><th>Group</th><th>Status</th></tr></thead><tbody>${live.features.features.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.group)}</td><td><span class="st is-${f.status}">${STATUS[f.status]}</span>${f.why ? ` <small>${esc(f.why)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
});

register('api', 'Live API list', (el, { live }) => {
  if (!need(live.api, el)) return;
  const groups = Map.groupBy ? Map.groupBy(live.api.endpoints, e => e.group) : live.api.endpoints.reduce((m, e) => m.set(e.group, [...(m.get(e.group) || []), e]), new Map());
  el.innerHTML = `<label class="filter">Filter <input type="search" placeholder="for example: demand"></label><div class="api">${[...groups].map(([g, list]) => `<details><summary>${esc(g)} <small>${list.length}</small></summary>${list.map(e => `<div class="ep" data-t="${esc(`${e.method} ${e.path} ${e.summary}`.toLowerCase())}"><code><b class="m-${e.method.toLowerCase()}">${e.method}</b> ${esc(e.path)}</code><span>${e.auth ? '<abbr title="Needs sign-in">🔒</abbr> ' : ''}${esc(e.summary)}</span></div>`).join('')}</details>`).join('')}</div>`;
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
