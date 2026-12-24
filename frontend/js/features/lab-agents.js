/**
 * "Analytics lab" and "AI agents" pages of the report.
 *
 * Lab (four experiments, one at a time):
 * - futures: 10,000 simulated outcomes of the project -> the chance of a profit
 * - prices:  value of the project for every pair of electricity price and build cost
 * - sites:   all saved sites against each other, part by part (GET /site-design/scores)
 * - doctor:  the detector finds faults in SIMULATED turbine data (POST /sites/{id}/anomaly-lab)
 *
 * Agents: the assistant's real team (POST /chat/stream) drawn as a network that lights up as it
 * works. Labels and tools follow backend/app/services/chat_agents.py.
 */

import { Api } from '../api.js';
import { sayAi } from '../wording.js';
import { initialTrace, reduceTrace, traceHeadline } from './agent-trace.js';
import { cached, esc, getYield, icons, remoteId, siteKey } from './ai-core.js';
import { buildChatPayload, parseSseBuffer } from './assistant-chat.js';
import { scoreTone, ticks } from './charts.js';
import { DEFAULTS, bdt, evaluate, futures } from './finance-model.js';
import { statsOf } from './report-deep.js';

const { app, store } = window;
const errText = e => e?.friendlyMessage || e?.message || 'The request failed.';
const n1 = v => v.toFixed(1);
const live = el => el?.isConnected;

/* ==== lab ================================================================================== */
const LAB = [['futures', 'Will it make money?', 'dices', '10,000 possible futures'], ['prices', 'Price against cost', 'grid-3x3', 'Where profit begins'], ['sites', 'Site against site', 'trophy', 'All your sites, part by part'], ['doctor', 'Turbine doctor', 'stethoscope', 'Find a failing turbine']];
const FAULTS = [['spike', 'Sudden jumps', 'A sensor fault: the power reading jumps for single hours.'], ['drift', 'Slow decline', 'Wear or dirt on the blades: power sinks a little every hour.'], ['dropout', 'Full stop', 'The turbine stands still although the wind blows.'], ['baseline', 'Healthy turbine', 'Nothing is wrong. A good detector stays quiet.']];
let lab = 'futures', fault = 'spike', basis = 'low';
const tune = { tariff: null, capex: null };

async function energyOf(site) {
  const y = await getYield(site).catch(() => null), mw = app.capacityMW(site);
  if (y) return { low: y.physics_aep_mwh, high: y.corrected_aep_mwh, mw, own: true };
  const s = await statsOf(site);
  return { low: s.p90, high: s.mean + (s.mean - s.p90), mw, own: false };
}
const inputs = () => { const a = app.finance?.inputs() || { ...DEFAULTS }; return { ...a, tariff: tune.tariff ?? a.tariff, capex: tune.capex ?? a.capex }; };

function futuresChart(f, shown = 1) {
  const W = 760, H = 270, L = 12, R = 12, T = 26, B = 34, lo = f.values[Math.floor(f.values.length * 0.004)], hi = f.values[Math.floor(f.values.length * 0.996)], N = 48;
  const bins = new Array(N).fill(0), w = (hi - lo) / N || 1;
  f.values.forEach(v => { const k = Math.floor((v - lo) / w); if (k >= 0 && k < N) bins[k]++; }); // the few extreme futures lie outside the picture
  const top = Math.max(...bins), x = v => L + (v - lo) / (hi - lo || 1) * (W - L - R), bw = (W - L - R) / N;
  const line = (v, name, cls = '', dy = 0) => (v < lo || v > hi ? '' : `<line class="ch-ref ${cls}" x1="${n1(x(v))}" x2="${n1(x(v))}" y1="${T - 6 + dy}" y2="${H - B}"/><text class="ch-ref-t" x="${n1(x(v))}" y="${T - 10 + dy}" text-anchor="${x(v) > W - 70 ? 'end' : x(v) < 70 ? 'start' : 'middle'}">${name}</text>`);
  return `<svg class="ch ch-wide" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spread of the project value over 10,000 simulated futures">
    ${bins.map((b, i) => { const mid = lo + (i + 0.5) * w, h = b / top * (H - T - B) * shown; return `<rect class="${mid > 0 ? 'ch-win' : 'ch-loss'}" x="${n1(L + i * bw + 1)}" y="${n1(H - B - h)}" width="${n1(bw - 2)}" height="${n1(h)}" rx="2"><title>${esc(bdt(mid))}: ${b} of 10,000 futures</title></rect>`; }).join('')}
    <line class="ch-grid is-zero" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${ticks(lo, hi, 6).map(v => `<text x="${n1(x(v))}" y="${H - 16}" text-anchor="middle">${(v / 1e9).toFixed(Math.abs(hi - lo) < 5e9 ? 1 : 0)}</text>`).join('')}<text x="${W - R}" y="${H - 2}" text-anchor="end">project value, billion BDT</text>
    ${line(0, 'Break even')}</svg>`;
}
const slider = (key, label, unit, min, max, step, v) => `<div class="field"><label for="lab-${key}">${label}<span class="val" data-val="${key}">${v} ${unit}</span></label><input type="range" id="lab-${key}" data-tune="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${v}" style="--p:${(v - min) / (max - min) * 100}%"></div>`;

async function labFutures(site, box) {
  const e = await energyOf(site);
  if (!live(box)) return;
  const a = inputs();
  box.innerHTML = `<div class="lab-split"><div class="lab-side"><div class="lab-chance" data-l="chance"></div>
      ${slider('tariff', 'Electricity price', 'BDT/kWh', 4, 40, 0.5, a.tariff)}${slider('capex', 'Build cost', 'million BDT/MW', 60, 400, 5, a.capex)}
      <p class="dashboard-note">Move a slider: the 10,000 futures are played again at once.</p></div><div><div data-l="chart"></div><div class="rep-facts lab-three" data-l="facts"></div></div></div>
    <p class="dashboard-note">Simulated. In each future the energy falls between ${e.own ? 'the conservative estimate and the AI upper range, closer to the conservative one more often' : 'a weak and a strong wind year'}; the price moves by up to 15 %, the costs by up to 20 %. Costs and prices are examples, not market data.</p>`;
  const draw = shown => {
    const f = futures(e.low, e.high, e.mw, inputs()), c = Math.round(f.chance * 100);
    box.querySelector('[data-l="chance"]').innerHTML = `<b class="${c >= 60 ? 'pos' : c < 40 ? 'neg' : 'mid'}">${c} in 100</b><span>futures make a profit</span><div class="lab-dots" aria-hidden="true">${Array.from({ length: 100 }, (_, i) => `<i class="${i < c ? 'on' : ''}"></i>`).join('')}</div>`;
    box.querySelector('[data-l="chart"]').innerHTML = futuresChart(f, shown);
    if (shown === 1) box.querySelector('[data-l="facts"]').innerHTML = [['Bad luck', f.bad, 'one in ten is worse'], ['Middle', f.middle, 'half are better'], ['Good luck', f.good, 'one in ten is better']].map(([n, v, s]) => `<div><span>${n}</span><b class="${v < 0 ? 'neg' : 'pos'}">${bdt(v)}</b><small>${s}</small></div>`).join('');
  };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) draw(1); else { const t0 = performance.now(); (function grow(t) { if (!live(box)) return; const p = Math.min(1, (t - t0) / 700); draw(1 - (1 - Math.max(0.02, p)) ** 3); if (p < 1) requestAnimationFrame(grow); else draw(1); })(t0); }
  box.querySelectorAll('[data-tune]').forEach(s => { s.oninput = () => { tune[s.dataset.tune] = Number(s.value); s.style.setProperty('--p', `${(s.value - s.min) / (s.max - s.min) * 100}%`); box.querySelector(`[data-val="${s.dataset.tune}"]`).textContent = `${s.value} ${s.dataset.unit}`; draw(1); }; });
}

async function labPrices(site, box) {
  const e = await energyOf(site);
  if (!live(box)) return;
  const a = inputs(), prices = Array.from({ length: 13 }, (_, i) => 6 + i * 2), costs = Array.from({ length: 9 }, (_, i) => 300 - i * 30);
  const draw = () => {
    const mwh = basis === 'low' ? e.low : e.high, grid = costs.map(c => prices.map(p => evaluate(mwh, e.mw, { ...a, tariff: p, capex: c }).npv)), top = Math.max(...grid.flat().map(Math.abs));
    const near = (list, v) => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b] - v) ? i : b), 0), pi = near(prices, a.tariff), ci = near(costs, a.capex);
    const need = evaluate(mwh, e.mw, a).lcoe;
    box.innerHTML = `<div class="lab-row2"><div class="lab-seg" role="group" aria-label="Energy estimate">${[['low', e.own ? 'Conservative energy' : 'Weak wind year'], ['high', e.own ? 'AI upper range' : 'Strong wind year']].map(([id, n]) => `<button type="button" data-basis="${id}" aria-pressed="${basis === id}">${n}</button>`).join('')}</div><b data-l="read">Point at a square to read it</b></div>
      <div class="lab-grid" style="grid-template-columns:58px repeat(${prices.length},minmax(0,1fr))"><span class="lab-axis">m BDT per MW</span>${prices.map(() => '<span></span>').join('')}
      ${costs.map((c, y) => `<span>${Math.round(c)}</span>${prices.map((p, x) => { const v = grid[y][x], s = Math.min(1, Math.abs(v) / top * 1.4); return `<i class="${x === pi && y === ci ? 'is-now' : ''}" data-read="${p} BDT/kWh and ${Math.round(c)} million BDT/MW: ${esc(bdt(v))}" style="background:color-mix(in srgb,${v > 0 ? '#35b8a8' : '#e0685f'} ${(18 + s * 82).toFixed(0)}%,#26313b)">${x === pi && y === ci ? 'now' : ''}</i>`; }).join('')}`).join('')}
      <span></span>${prices.map(p => `<span>${p}</span>`).join('')}</div>
      <p class="lab-xname">Electricity price, BDT/kWh</p>
      <div class="rep-key"><span><i style="background:#e0685f"></i>Loses money</span><span><i style="background:#26313b"></i>Near zero</span><span><i style="background:#35b8a8"></i>Makes money</span></div>
      <p class="lab-say">${need === null ? '' : `At today’s build cost of ${a.capex} million BDT per MW, the price must reach <b>${need.toFixed(1)} BDT/kWh</b>. The example price is ${a.tariff}.`}</p>`;
    box.querySelectorAll('[data-basis]').forEach(b => { b.onclick = () => { basis = b.dataset.basis; draw(); }; });
    box.querySelector('.lab-grid').onpointermove = ev => { const t = ev.target.dataset?.read; if (t) box.querySelector('[data-l="read"]').textContent = t; };
  };
  draw();
}

async function labSites(site, box) {
  if (!Api.signedIn || app.siteSync?.isSampleMode) { box.innerHTML = '<div class="dashboard-empty">Sign in to compare your saved sites.</div>'; return; }
  const rows = await cached(`scores|${store.sites.map(siteKey).join(';')}`, () => Api.get('/site-design/scores'));
  if (!live(box)) return;
  const parts = rows[0]?.parts || [], me = remoteId(site);
  if (!rows.length) { box.innerHTML = '<div class="dashboard-empty">Create a site first.</div>'; return; }
  const champion = parts.map((p, k) => { const best = Math.max(...rows.map(r => r.parts[k].score ?? -1)), at = rows.filter(r => r.parts[k].score === best); return at.length === 1 ? at[0] : null; });
  box.innerHTML = `<div class="report-table-wrap"><table class="lab-matrix"><thead><tr><th>Site</th><th>Score</th>${parts.map(p => `<th>${esc(p.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.siteId === me ? 'is-me' : ''}"><th><button type="button" data-site="${esc(r.siteId)}">${esc(r.siteName)}</button></th><td class="lab-total is-${scoreTone(r.score)}"><i style="width:${r.score}%"></i><b>${r.score}</b></td>${r.parts.map((p, k) => `<td title="${esc(p.detail)}" class="${p.score === null ? 'is-none' : ''}" style="${p.score === null ? '' : `background:rgba(54,207,192,${(0.05 + p.score / 100 * 0.6).toFixed(2)})`}">${p.score === null ? '–' : p.score}${champion[k] === r && p.score !== null ? '<sup>★</sup>' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="dashboard-note">Scores out of 100, brighter is better. ★ best site in that column. A dash means land, where the sea checks do not apply. Select a name to open that site.</p>`;
  box.querySelectorAll('[data-site]').forEach(b => { b.onclick = () => { const s = store.sites.find(x => remoteId(x) === b.dataset.site); if (s) store.selectSite(s.id); }; });
}

function doctorChart(d) {
  const W = 1040, H = 250, L = 46, R = 10, T = 22, B = 26, s = d.series, max = d.rated_power_kw * 1.08, x = h => L + h / (s.length - 1) * (W - L - R), y = v => T + (1 - Math.max(0, v) / max) * (H - T - B);
  const path = k => s.map((p, i) => `${i ? 'L' : 'M'}${n1(x(p.hour))},${n1(y(p[k]))}`).join('');
  return `<svg class="ch ch-wide lab-doc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulated power of one turbine for a week, with the hours the detector flagged">
    <text x="2" y="12">MW</text>${ticks(0, max / 1000, 3).map(v => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${n1(y(v * 1000))}" y2="${n1(y(v * 1000))}"/><text x="${L - 6}" y="${n1(y(v * 1000) + 4)}" text-anchor="end">${v}</text>`).join('')}
    ${s.filter(p => p.injected).map(p => `<rect class="doc-fault" x="${n1(x(p.hour) - (W - L - R) / s.length / 2)}" y="${T}" width="${n1((W - L - R) / s.length + 0.4)}" height="${H - T - B}"/>`).join('')}
    <path class="ch-line doc-want" d="${path('expected_power_kw')}"/><path class="ch-line is-a doc-real" pathLength="1" d="${path('measured_power_kw')}"/>
    ${s.filter(p => p.flagged).map(p => `<circle class="doc-flag" cx="${n1(x(p.hour))}" cy="${n1(y(p.measured_power_kw))}" r="4.5"><title>Hour ${p.hour}: flagged</title></circle>`).join('')}
    <text x="${W - R}" y="${H - 7}" text-anchor="end">hours of one simulated run</text></svg>`;
}
async function labDoctor(site, box) {
  const tabs = `<div class="lab-faults" role="group" aria-label="Simulated condition">${FAULTS.map(([id, name, text]) => `<button type="button" data-fault="${id}" aria-pressed="${id === fault}"><b>${name}</b><small>${text}</small></button>`).join('')}</div>`;
  const wire = () => box.querySelectorAll('[data-fault]').forEach(b => { b.onclick = () => { fault = b.dataset.fault; labDoctor(site, box); }; });
  const id = remoteId(site), want = fault;
  if (!id) { box.innerHTML = '<div class="dashboard-empty">Sign in and select a saved site to run the turbine doctor.</div>'; return; }
  box.innerHTML = `${tabs}<div class="rep-load" role="status"><span>Running the turbine…</span></div>`; wire();
  const d = await cached(`doctor|${id}|${want}|${siteKey(site)}`, () => Api.post(`/sites/${id}/anomaly-lab`, { scenario: want }));
  if (!live(box) || fault !== want) return;
  const m = d.summary, hit = m.injected_count ? Math.round(m.true_positives / m.injected_count * 100) : null;
  const say = want === 'baseline' ? (m.flagged_count ? `${m.flagged_count} false alarm${m.flagged_count === 1 ? '' : 's'} in ${d.hours} hours.` : 'All quiet: no false alarm.') : `Found ${m.true_positives} of ${m.injected_count} faulty hours${m.false_positives ? `, with ${m.false_positives} false alarm${m.false_positives === 1 ? '' : 's'}` : ' and gave no false alarm'}.`;
  box.innerHTML = `${tabs}<div class="lab-verdict"><b class="${hit === null ? (m.flagged_count ? 'mid' : 'pos') : hit >= 70 ? 'pos' : hit >= 35 ? 'mid' : 'neg'}">${hit === null ? (m.flagged_count ? 'Check' : 'Healthy') : `${hit} % found`}</b><span>${say}${want === 'drift' && hit < 70 ? ' Slow wear is the hardest to see in one week of data.' : ''}</span></div>${doctorChart(d)}
    <div class="rep-key"><span><i class="l0"></i>Measured power (simulated)</span><span><i class="doc-w"></i>Expected from the wind</span><span><i class="doc-f"></i>Hours with a fault</span><span><i class="doc-c"></i>Flagged by the detector</span></div>
    <p class="dashboard-note"><b>Simulated data.</b> The faults are put in on purpose to test the detector. It is not a reading of a real turbine.</p>`;
  wire();
}

function drawLab(site, el) {
  const box = document.createElement('div');
  box.className = 'rep-view lab2';
  box.innerHTML = `<div class="lab-tabs" role="tablist" aria-label="Experiments">${LAB.map(([id, name, icon, note]) => `<button type="button" role="tab" data-lab="${id}" aria-selected="${id === lab}"><i data-lucide="${icon}"></i><span><b>${name}</b><small>${note}</small></span></button>`).join('')}</div><section class="dashboard-panel" data-l="stage"></section>`;
  el.prepend(box);
  const run = async () => {
    const old = box.querySelector('[data-l="stage"]'), stage = old.cloneNode(false); // a late answer of the last experiment has no place to go
    old.replaceWith(stage);
    stage.innerHTML = '<div class="rep-load" role="status"><span>Calculating…</span></div>';
    try { await ({ futures: labFutures, prices: labPrices, sites: labSites, doctor: labDoctor })[lab](site, stage); } catch (e) { if (live(stage)) { stage.innerHTML = `<div class="rep-load" role="alert"><span>${esc(errText(e))}</span><div><button type="button" class="btn sm">Try again</button></div></div>`; stage.querySelector('button').onclick = run; } }
    icons();
  };
  box.querySelectorAll('[data-lab]').forEach(b => { b.onclick = () => { lab = b.dataset.lab; box.querySelectorAll('[data-lab]').forEach(x => x.setAttribute('aria-selected', String(x === b))); run(); }; });
  run();
}

/* ==== agents =============================================================================== */
export const TEAM = [
  { id: 'site', name: 'Site agent', icon: 'wind', does: 'Wind, energy and forecasts of your sites', tools: ['Wind data', 'Energy yield', 'What-if', 'Forecast'], ask: 'How much energy does this site make, and in which months?' },
  { id: 'analytics', name: 'Analytics agent', icon: 'chart-column', does: 'Ranks and compares sites', tools: ['Rank sites', 'Compare energy'], ask: 'Rank my saved sites by energy in a table.' },
  { id: 'finance', name: 'Finance agent', icon: 'circle-dollar-sign', does: 'Cost of energy, value and return', tools: ['Cost of energy', 'Project value'], ask: 'Is this site profitable, and what price would it need?' },
  { id: 'design', name: 'Design agent', icon: 'map-pin-plus', does: 'Searches the whole sea and creates sites', tools: ['Search the sea', 'Check a place', 'Create a site', 'Improve a site'], ask: 'Which are the three best places for a 60 MW wind farm?' },
  { id: 'grid', name: 'Grid agent', icon: 'zap', does: 'Demand, power cuts and better hours', tools: ['Plan a day', 'Test results'], ask: 'How much can moving pumps and charging cut the evening peak today?' },
  { id: 'docs', name: 'Knowledge agent', icon: 'book-open', does: 'Explains methods and sources', tools: ['Project documents'], ask: 'How accurate is AEOLUS, and what are its limits?' },
  { id: 'navigator', name: 'Dashboard agent', icon: 'layout-dashboard', does: 'Operates the screen for you', tools: ['Change the view', 'Open a panel'], ask: 'Show the wind map.' },
  { id: 'general', name: 'General agent', icon: 'message-circle', does: 'Any other question', tools: ['General knowledge'], ask: 'Explain in two sentences how a wind turbine works.' },
];
const MISSIONS = [['Full check', 'Check this site for me: energy, cost of energy and profit, and the biggest risk. Keep it short.'], ['Find a place', 'Which are the three best places for a 60 MW wind farm?'], ['Money', 'Is this site profitable, and what price would it need?'], ['Challenge it', 'Why should a judge trust these numbers?']];
const W = 1000, H = 430, HUB = [170, 215];
const MID = (TEAM.length - 1) / 2;
const spot = i => [HUB[0] + 265 + 75 * Math.cos((i - MID) * 0.45), HUB[1] + (i - MID) * 53];
let chat = null; // {q, trace, answer, error, busy, started, ms}
let picked = 'design', agentsBox = null, control = null;

function network() {
  const t = chat?.trace, running = t?.steps.findLast(s => s.status === 'running')?.agent, team = new Set(t?.agents.map(a => a.id)), used = new Set(t?.steps.map(s => s.agent)), busy = chat?.busy;
  const wire = (x1, y1, x2, y2) => `M${x1},${y1}C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
  return `<svg class="ag-net ${busy ? 'is-busy' : ''}" viewBox="0 0 ${W} ${H}" role="group" aria-label="The AI team">
    ${TEAM.map((a, i) => { const [x, y] = spot(i), on = team.has(a.id); return `<path class="ag-wire ${on ? 'on' : ''} ${on && busy && (!running || running === a.id) ? 'flow' : ''}" d="${wire(HUB[0] + 46, HUB[1], x - 26, y)}"/>${a.tools.map((_, k) => { const ty = y + (k - (a.tools.length - 1) / 2) * 13; return `<path class="ag-wire is-thin ${used.has(a.id) || (on && !busy) ? 'on' : ''}" d="${wire(x + 190, y, 790, ty)}"/>`; }).join('')}`; }).join('')}
    <g class="ag-hub ${busy && t?.phase === 'routing' ? 'is-active' : ''}"><circle cx="${HUB[0]}" cy="${HUB[1]}" r="60" class="ag-halo"/><circle cx="${HUB[0]}" cy="${HUB[1]}" r="46"/><text x="${HUB[0]}" y="${HUB[1] - 2}" text-anchor="middle">Main</text><text x="${HUB[0]}" y="${HUB[1] + 15}" text-anchor="middle">agent</text></g>
    ${TEAM.map((a, i) => { const [x, y] = spot(i), on = team.has(a.id), act = busy && on && (!running || running === a.id); return `<g class="ag-node ${on ? 'on' : ''} ${act ? 'is-active' : ''} ${picked === a.id ? 'is-picked' : ''}" data-agent="${a.id}" tabindex="0" role="button" aria-label="${a.name}: ${a.does}"><rect x="${x - 26}" y="${y - 23}" width="216" height="46" rx="23"/><circle cx="${x}" cy="${y}" r="17"/><foreignObject x="${x - 9}" y="${y - 9}" width="18" height="18"><i data-lucide="${a.icon}"></i></foreignObject><text x="${x + 27}" y="${y + 4.5}">${a.name}</text></g>${a.tools.map((n, k) => `<text class="ag-tool ${on ? 'on' : ''}" x="798" y="${(y + (k - (a.tools.length - 1) / 2) * 13 + 3.5).toFixed(1)}">${n}</text>`).join('')}`; }).join('')}</svg>`;
}
const answerHtml = text => { const html = window.marked?.parse ? window.marked.parse(text, { breaks: true }) : esc(text); return window.DOMPurify ? window.DOMPurify.sanitize(html) : esc(text); };

function paintAgents() {
  const box = agentsBox;
  if (!live(box)) return;
  box.querySelector('[data-g="net"]').innerHTML = network();
  const a = TEAM.find(x => x.id === picked), t = chat?.trace;
  box.querySelector('[data-g="who"]').innerHTML = `<b>${a.name}</b><span>${a.does}</span><button type="button" class="btn sm" data-ask="${esc(a.ask)}">Try: ${esc(a.ask)}</button>`;
  const out = box.querySelector('[data-g="out"]');
  out.hidden = !chat;
  if (chat) out.innerHTML = `<div class="ag-status"><b>${esc(traceHeadline(t))}</b><span>${((chat.busy ? performance.now() - chat.started : chat.ms) / 1000).toFixed(1)} s</span></div><p class="ag-q">${esc(chat.q)}</p>
    ${t.steps.length ? `<ol class="ag-steps">${t.steps.map(s => `<li class="is-${s.status}"><i data-lucide="${s.status === 'done' ? 'check' : s.status === 'failed' ? 'x' : 'loader-circle'}"></i>${esc(s.label)}</li>`).join('')}</ol>` : ''}
    ${chat.answer ? `<div class="ag-answer">${answerHtml(sayAi(chat.answer))}</div>` : ''}${chat.note ? `<p class="ag-note">${esc(chat.note)}</p>` : ''}${chat.error ? `<p class="cop-err" role="alert">${esc(chat.error)}</p>` : ''}`;
  box.querySelector('[data-g="go"]').disabled = !!chat?.busy;
  icons();
}
async function askTeam(q) {
  q = q.trim();
  if (!q || chat?.busy) return;
  if (!Api.signedIn) { chat = { q, trace: { ...initialTrace(), phase: 'failed' }, answer: '', error: 'Sign in to give the team a job.', busy: false, ms: 0 }; paintAgents(); return; }
  const me = chat = { q, trace: initialTrace(), answer: '', error: '', busy: true, started: performance.now(), ms: 0 };
  control = new AbortController();
  paintAgents();
  let queued = false;
  const soon = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (chat === me) paintAgents(); }, 120); };
  try {
    const r = await Api.fetch('/chat/stream', { method: 'POST', body: JSON.stringify(buildChatPayload([], q, remoteId(store.site()))), signal: control.signal });
    if (!r.ok) { const b = await r.json().catch(() => null); throw new Error(b?.error?.message || (r.status === 429 ? 'The AI is busy. Try again in a minute.' : `The request failed (${r.status}).`)); }
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buffer = '';
    for (let end = false; !end;) {
      const { done, value } = await reader.read();
      buffer += done ? dec.decode() : dec.decode(value, { stream: true });
      const parsed = parseSseBuffer(buffer, done);
      buffer = parsed.rest; end = done;
      for (const ev of parsed.events) {
        if (ev.type === 'done') end = true;
        else if (ev.type === 'agent') me.trace = reduceTrace(me.trace, ev);
        else if (ev.type === 'token') { if (!me.answer) me.trace = reduceTrace(me.trace, { event: 'writing' }); me.answer += ev.text; }
        else if (ev.type === 'error') me.error = ev.text || 'The AI could not finish this answer.';
        else if (ev.type === 'ui_action') { const done = app.commands?.apply?.(ev.action); if (done) me.note = done.ok ? 'Done on the dashboard. Close the report to see it.' : done.text; } else if (ev.type === 'site_action') {
          if (ev.action.type === 'site_created') { app.siteSync?.addRemote?.(ev.action.site); me.note = `Created ${ev.action.site?.name || 'the site'}. It is in your site list.`; } else if (ev.action.type === 'delete_proposal') me.note = 'Nothing was deleted. To delete a site, ask in the chat and approve it there.';
        }
      }
      soon();
    }
    if (!me.answer && !me.error) me.error = 'The AI gave no answer. Try again.';
  } catch (e) { me.error = errText(e); }
  me.busy = false; me.ms = performance.now() - me.started;
  me.trace = reduceTrace(me.trace, { event: me.error ? 'failed' : 'finished' });
  if (chat !== me) return;
  paintAgents();
  if (live(agentsBox)) agentsBox.querySelector('[data-g="out"]').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function drawAgents(el) {
  const box = agentsBox = document.createElement('div');
  box.className = 'rep-view ag';
  box.innerHTML = `<form class="ag-form"><input class="input" maxlength="500" aria-label="A job for the AI team" placeholder="Give the team a job…"><button class="btn primary" data-g="go"><i data-lucide="send"></i>Go</button></form>
    <div class="ag-missions">${MISSIONS.map(([n, q]) => `<button type="button" data-ask="${esc(q)}">${n}</button>`).join('')}</div>
    <section class="dashboard-panel ag-stage"><div data-g="net"></div><div class="ag-who" data-g="who"></div></section>
    <section class="dashboard-panel ag-out" data-g="out" aria-live="polite" hidden></section>
    <p class="dashboard-note">The main agent reads your question and picks up to three specialists. They get project numbers from their tools and are told never to invent one.</p>`;
  el.prepend(box);
  box.querySelector('form').onsubmit = e => { e.preventDefault(); const i = box.querySelector('input'); askTeam(i.value); i.value = ''; };
  const pick = e => { const g = e.target.closest('[data-agent]'); if (g) { picked = g.dataset.agent; paintAgents(); return true; } return false; };
  box.addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) askTeam(b.dataset.ask); else pick(e); });
  box.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && pick(e)) e.preventDefault(); });
  paintAgents();
}

store.on('ui:dashboard', ({ site, view, el }) => { if (view === 'lab') drawLab(site, el); if (view === 'agents') drawAgents(el); });
Api.onChange?.(() => { control?.abort(); chat = null; paintAgents(); });
