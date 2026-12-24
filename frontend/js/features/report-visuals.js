/**
 * The report's picture pages, all month by month over the last 12 complete months:
 * overview, site & wind, direction, turbines, limits and method. Everything is drawn from the
 * same figures as the PDF (window.AEOLUS_REPORT); no daily or hourly curve is shown.
 */

import { esc, getScore, getYield, icons, mountInsight, remoteId } from './ai-core.js';
import { barChart, donut, lineChart, miniRose, radarChart, rangeChart, scoreRing, scoreTone, stackChart } from './charts.js';
import { DEFAULTS, evaluate } from './finance-model.js';
import { roseBins } from './report-data.js';

const { app, store } = window;
const lib = window.AEOLUS_REPORT;
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass = d => COMPASS[Math.round(d / 22.5) % 16];
const n0 = v => Math.round(v).toLocaleString('en-US');
const short = key => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'short' });
const long = key => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });

export const panel = (title, note, body, wide = false) => `<section class="dashboard-panel${wide ? ' dashboard-panel-wide' : ''}"><div class="dashboard-panel-head"><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div></div>${body}</section>`;
export const factRow = items => `<div class="rep-facts">${items.map(([n, v, s]) => `<div><span>${esc(n)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`).join('')}</div>`;
const more = (title, body) => `<details class="rep-more dashboard-panel-wide"><summary>${title}</summary>${body}</details>`;
const key = items => `<div class="rep-key">${items.map(([cls, name]) => `<span><i class="${cls}"></i>${name}</span>`).join('')}</div>`;

/** Figures of each month at hub height: mean, usual range and how the hours split by output. */
export function monthDetail(months, model, powerKW, shear) {
  const k = (model.H / 100) ** shear;
  return months.map(m => {
    const v = m.s100.map(s => s * k).sort((a, b) => a - b), at = q => v[Math.min(v.length - 1, Math.floor(q * v.length))];
    const share = f => v.filter(f).length / v.length * 100;
    const none = share(s => powerKW(model, s) === 0), full = share(s => powerKW(model, s) >= model.rated);
    return { key: m.key, mean: v.reduce((a, b) => a + b, 0) / v.length, low: at(0.1), high: at(0.9), none, full, part: 100 - none - full };
  });
}

/** Share of all hours in 1 m/s steps. */
export function speedShares(months, k, top = 20) {
  const bins = new Array(top + 1).fill(0);
  let n = 0;
  for (const m of months) for (const s of m.s100) { bins[Math.min(top, Math.floor(s * k))]++; n++; }
  return bins.map(b => b / (n || 1) * 100);
}

function facts(site) {
  const year = lib.year(site), model = lib.models[site.model];
  if (year.status !== 'ok') return { wait: year.status === 'loading', error: year.error };
  const stats = lib.monthStats(site, year.months), hours = stats.reduce((s, m) => s + m.hours, 0);
  const mean = f => stats.reduce((s, m) => s + m[f] * m.hours, 0) / hours;
  const order = [...stats].sort((a, b) => b.energy - a.energy);
  return { year, model, stats, months: year.months, detail: monthDetail(year.months, model, lib.powerKW, lib.shear), speed: mean('speed'), cf: mean('cf'), energy: stats.reduce((s, m) => s + m.energy, 0), best: order[0], calm: order.at(-1), rose: roseBins(year.months, (model.H / 100) ** lib.shear) };
}

const monthTable = f => `<div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Month</th><th class="numeric">Mean wind</th><th class="numeric">Capacity factor</th><th class="numeric">Gross energy</th><th class="numeric">Main direction</th></tr></thead><tbody>${f.stats.map(m => `<tr><td>${esc(long(m.key))}</td><td class="numeric">${m.speed.toFixed(1)} m/s</td><td class="numeric">${(m.cf * 100).toFixed(1)} %</td><td class="numeric">${n0(m.energy)} MWh</td><td class="numeric">${Math.round(m.direction)}° ${compass(m.direction)}</td></tr>`).join('')}</tbody></table></div>`;
const energyBars = (f, size) => barChart(f.stats.map(m => ({ name: short(m.key), value: m.energy / 1000, cls: m === f.best ? '' : m === f.calm ? 'is-worst' : 'is-dim', label: (m.energy / 1000).toFixed(1) })), { unit: 'GWh', digits: 1, label: 'Gross energy in each of the last 12 months', ...size });

/* ---- pages ---- */
function overview(site, f) {
  const mw = app.capacityMW(site);
  return `<section class="rep-lead"><div data-v="score" class="rep-lead-score"></div><div data-v="radar" class="rep-lead-radar"></div><div data-insight="overview"></div></section>
    ${factRow([['Installed capacity', `${mw.toFixed(1)} MW`, `${site.turbines.length} × ${f.model.name}`], ['Mean wind', `${f.speed.toFixed(1)} m/s`, 'last 12 months, hub height'], ['Best month', short(f.best.key), `${(f.best.energy / 1000).toFixed(1)} GWh`], ['Calmest month', short(f.calm.key), `${(f.calm.energy / 1000).toFixed(1)} GWh`]])}
    <div class="rep-two">
      ${panel('Energy each month', 'Gross energy over the last 12 months. Bright is the best month, orange the weakest.', energyBars(f, { width: 620, height: 250 }))}
      ${panel('How the turbines spend each month', 'Share of the time in each state, from the wind at hub height.', stackChart(f.detail.map(d => ({ name: short(d.key), parts: [d.full, d.part, d.none] })), { width: 620, height: 250, names: ['Full power', 'Part power', 'Standing still'] }) + key([['s1', 'Full power'], ['s2', 'Part power'], ['s3', 'Standing still']]))}
      ${panel('Wind each month', 'Line: average. Band: the usual range, without the calmest and windiest 10 % of the time.', rangeChart(f.detail.map(d => ({ name: short(d.key), ...d })), { width: 620, height: 250, unit: 'm/s', refs: [[f.model.vin, 'starts'], [f.model.vr, 'full power']] }))}
      ${panel('Turbine layout', `${site.turbines.length} positions, north up. Select a turbine to highlight it on the map.`, lib.layoutSvg(site))}
    </div>
    ${more('Table: month by month', monthTable(f))}`;
}

const mercX = lon => lon * Math.PI / 180 * 6378137;
const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137;
function satellite(site) {
  const half = site.radius * 1.5 / Math.cos(site.lat * Math.PI / 180), aspect = 1.55, cx = mercX(site.lon), cy = mercY(site.lat), hx = half * aspect;
  const box = [cx - hx, cy - half, cx + hx, cy + half].map(v => v.toFixed(1)).join(',');
  const W = 620, H = W / aspect, s = W / (2 * hx), r = site.radius / Math.cos(site.lat * Math.PI / 180) * s;
  const dot = t => `<circle cx="${((mercX(t.lon) - cx + hx) * s).toFixed(1)}" cy="${((cy + half - mercY(t.lat)) * s).toFixed(1)}" r="4" class="sat-dot"/>`;
  return `<div class="rep-sat"><img alt="Satellite picture of ${esc(site.name)}" loading="lazy" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${box}&bboxSR=3857&imageSR=3857&size=1000,${Math.round(1000 / aspect)}&format=jpg&f=image" onerror="this.remove()">
    <svg viewBox="0 0 ${W} ${H.toFixed(0)}" aria-hidden="true"><circle cx="${W / 2}" cy="${(H / 2).toFixed(1)}" r="${r.toFixed(1)}" class="sat-edge"/>${site.turbines.map(dot).join('')}</svg></div>
    <p class="dashboard-note">${site.lat.toFixed(4)}°, ${site.lon.toFixed(4)}° · radius ${(site.radius / 1000).toFixed(2)} km · Imagery: Esri, Maxar, Earthstar Geographics</p>`;
}

function resource(site, f) {
  const k = (f.model.H / 100) ** lib.shear, shares = speedShares(f.months, k), base = f.speed / k;
  const heights = [10, 40, 70, 100, 130, 160, 200].map(h => ({ x: base * (h / 100) ** lib.shear, y: h }));
  return `${factRow([['Mean wind', `${f.speed.toFixed(1)} m/s`, `at ${f.model.H} m, last 12 months`], ['Windiest month', short([...f.stats].sort((a, b) => b.speed - a.speed)[0].key), `${Math.max(...f.stats.map(m => m.speed)).toFixed(1)} m/s average`], ['Capacity factor', `${(f.cf * 100).toFixed(1)} %`, 'gross, before losses'], ['Ground level of the wind data', Number.isFinite(f.year.elevation) ? `${Math.round(f.year.elevation)} m` : 'n/a', 'height of the weather grid cell']])}
    <div class="rep-two">
      ${panel('The place', 'Site boundary and turbines', satellite(site))}
      ${panel('Wind each month', 'Line: average. Band: the usual range, without the calmest and windiest 10 % of the time.', rangeChart(f.detail.map(d => ({ name: short(d.key), ...d })), { width: 620, height: 330, unit: 'm/s', refs: [[f.model.vin, 'turbine starts'], [f.model.vr, 'full power']] }))}
      ${panel('How often each wind speed blows', 'Share of the year. Dim bars are too weak to run the turbine; bright bars reach full power.', barChart(shares.map((v, i) => ({ name: i === shares.length - 1 ? `${i}+` : String(i), value: v, cls: i < f.model.vin ? 'is-off' : i >= f.model.vr ? '' : 'is-dim' })), { width: 620, height: 260, unit: '% of the year', digits: 1, label: 'Share of the year by wind speed' }) + '<p class="dashboard-note">Wind speed in m/s</p>')}
      ${panel('Wind grows with height', `Average wind from the ground up. The turbine hub is at ${f.model.H} m.`, lineChart([{ name: 'Average wind', cls: 'is-a', points: heights }], { width: 620, height: 285, xUnit: 'm/s', yUnit: 'm above ground', mark: { x: f.speed, y: f.model.H, label: `Hub: ${f.speed.toFixed(1)} m/s` }, xMin: 0 }))}
    </div>
    ${more('Table: month by month', monthTable(f))}`;
}

function direction(site, f) {
  const k = (f.model.H / 100) ** lib.shear, roses = f.months.map(m => ({ key: m.key, ...roseBins([m], k) }));
  const share = r => r.sectors.map(s => s.reduce((a, b) => a + b, 0) / r.total * 100), all = share(f.rose), top = Math.max(...roses.flatMap(share));
  const best = all.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
  const summer = f.stats.filter(m => ['Jun', 'Jul', 'Aug', 'Sep'].includes(short(m.key))), winter = f.stats.filter(m => ['Nov', 'Dec', 'Jan', 'Feb'].includes(short(m.key)));
  const mean = list => { const x = list.reduce((s, m) => s + Math.sin(m.direction * Math.PI / 180), 0), y = list.reduce((s, m) => s + Math.cos(m.direction * Math.PI / 180), 0); return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360; };
  return `${factRow([['Most common direction', COMPASS[best[0][1]], `${best[0][0].toFixed(0)} % of the year`], ['Second', COMPASS[best[1][1]], `${best[1][0].toFixed(0)} % of the year`], ['Monsoon wind', summer.length ? compass(mean(summer)) : 'n/a', 'June to September'], ['Winter wind', winter.length ? compass(mean(winter)) : 'n/a', 'November to February']])}
    <div class="dashboard-grid">
      ${panel('A wind rose for every month', 'A long petal means the wind often comes from there. All twelve use the same scale.', `<div class="rep-roses">${roses.map(r => `<figure>${miniRose(r.sectors, r.total, top)}<figcaption>${esc(short(r.key))} <small>${r.key.slice(0, 4)}</small></figcaption></figure>`).join('')}</div>${key([['r0', 'below 4 m/s'], ['r1', '4 to 8'], ['r2', '8 to 12'], ['r3', '12 and more']])}`, true)}
      ${panel('The wind turns with the seasons', 'Share of each month by direction. Brighter means more often.', `<div class="report-table-wrap"><table class="rep-heat rep-dir"><thead><tr><th></th>${roses.map(r => `<th>${esc(short(r.key))}</th>`).join('')}</tr></thead><tbody>${COMPASS.map((c, i) => `<tr><th>${c}</th>${roses.map(r => { const v = share(r)[i]; return `<td style="background:rgba(54,207,192,${(0.04 + v / top * 0.8).toFixed(2)})" title="${c}, ${esc(long(r.key))}: ${v.toFixed(0)} % of the time">${v >= 8 ? v.toFixed(0) : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="dashboard-note">Numbers in %, shown from 8 %.</p>`)}
      ${panel('The whole year', 'All 12 months together', `<div class="rep-rose-big">${miniRose(f.rose.sectors, f.rose.total, Math.max(...all), 240)}</div><div data-insight="wind" class="rep-ins"></div>`)}
    </div>`;
}

function turbines(site, f) {
  const models = Object.values(lib.models), own = f.model, cls = ['is-a', 'is-b', 'is-c'];
  const curve = m => Array.from({ length: 53 }, (_, i) => ({ x: i / 2, y: lib.powerKW(m, Math.min(i / 2, m.vout - 0.01)) / 1000 }));
  const monthly = models.map(m => f.months.map(d => { const k = (m.H / 100) ** lib.shear; return d.s100.reduce((s, v) => s + lib.powerKW(m, v * k), 0) / 1000; }));
  const totals = monthly.map(r => r.reduce((a, b) => a + b, 0)), top = Math.max(...totals);
  const gaps = site.turbines.map(t => ({ id: t.id, d: lib.nearest(site, t).dist / own.D })).filter(g => Number.isFinite(g.d));
  return `<div class="rep-two">
      ${panel('Your layout', `${site.turbines.length} turbines, north up. Select one to highlight it on the map.`, lib.layoutSvg(site) + key([['t0', 'Placed by AEOLUS'], ['t1', 'Moved by you'], ['t2', 'Outside the boundary']]))}
      ${panel('Room between the turbines', 'Distance to the closest neighbour, in rotor diameters. Five or more keeps wind losses low.', gaps.length ? barChart(gaps.map(g => ({ name: gaps.length > 16 ? '' : g.id, title: g.id, value: g.d, cls: g.d < 5 ? 'is-worst' : '' })), { width: 620, height: 300, unit: 'rotor diameters', digits: 1, ref: { value: 5, label: 'Good spacing' }, label: 'Closest neighbour of each turbine' }) : '<div class="dashboard-empty">Add at least two turbines to see their spacing.</div>')}
      ${panel('Power at each wind speed', 'Generic curve of the three classes', lineChart(models.map((m, i) => ({ name: m.name.replace(' class', ''), cls: cls[i], points: curve(m) })), { width: 620, height: 280, xUnit: 'm/s', yUnit: 'MW' }) + key(models.map((m, i) => [`l${i}`, m.name])))}
      ${panel('Energy of one turbine, month by month', 'The same wind, three different turbines', lineChart(models.map((m, i) => ({ name: m.name.replace(' class', ''), cls: cls[i], points: monthly[i].map((v, j) => ({ x: j, y: v })) })), { width: 620, height: 280, yUnit: 'MWh a month', xNames: f.stats.map(s => short(s.key)), yMin: 0 }) + key(models.map((m, i) => [`l${i}`, m.name])))}
    </div>
    <div class="rep-classes">${models.map((m, i) => `<section class="${m.id === own.id ? 'is-own' : ''}"><div class="tb-pic" aria-hidden="true">${turbinePicture(m)}</div><div><h3>${esc(m.name)}${m.id === own.id ? ' <em>yours</em>' : ''}</h3><b>${n0(totals[i])} MWh</b><span>a year from one turbine</span><i class="cop-bar is-fair"><u style="width:${(totals[i] / top * 100).toFixed(0)}%"></u></i><small>${m.D} m rotor · ${m.H} m hub · full power at ${m.vr} m/s</small></div></section>`).join('')}</div>
    <section class="dashboard-panel rep-ins" data-insight="layout"></section>
    ${more('Table: turbine positions', `<div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Turbine</th><th class="numeric">Latitude, longitude</th><th class="numeric">Closest neighbour</th></tr></thead><tbody>${site.turbines.map(t => { const d = lib.nearest(site, t).dist; return `<tr data-dashboard-turbine="${esc(t.id)}" tabindex="0"><td>${esc(t.id)}</td><td class="numeric">${t.lat.toFixed(5)}, ${t.lon.toFixed(5)}</td><td class="numeric">${Number.isFinite(d) ? `${n0(d)} m` : '—'}</td></tr>`; }).join('')}</tbody></table></div>`)}`;
}

/** The three classes to the same scale (hub height and rotor). */
function turbinePicture(m) {
  const s = 0.42, base = 96, hub = base - m.H * s, r = m.D / 2 * s, blade = a => `<line x1="42" y1="${hub.toFixed(1)}" x2="${(42 + r * Math.sin(a)).toFixed(1)}" y2="${(hub - r * Math.cos(a)).toFixed(1)}"/>`;
  return `<svg viewBox="0 0 84 100" width="84" height="100"><circle cx="42" cy="${hub.toFixed(1)}" r="${r.toFixed(1)}"/><path d="M40.6 ${base}L41.4 ${hub.toFixed(1)}h1.2L43.4 ${base}z"/>${blade(0.3)}${blade(0.3 + 2.094)}${blade(0.3 + 4.189)}</svg>`;
}

const EVIDENCE = [
  ['Wind', 'cloud', 2, 'Modelled, ten years', 'Measure 12 months at hub height'],
  ['Wind at hub height', 'arrow-up-from-line', 1, 'Fixed rule from 100 m', 'Mast or lidar profile'],
  ['Turbine output', 'fan', 2, 'Generic power curves', 'Curves from the maker'],
  ['Losses between turbines', 'waves', 1, 'Spacing check only', 'Wake and cable loss study'],
  ['Sea depth and coast', 'anchor', 2, 'Global sea map', 'Seabed survey'],
  ['Cyclones', 'tornado', 2, 'Past storm tracks', 'Extreme wind and wave design'],
  ['Costs and price', 'banknote', 1, 'Example values', 'Quotes and a power contract'],
  ['Grid connection', 'plug-zap', 0, 'Not checked', 'Study with the grid company'],
  ['Permits and nature', 'leaf', 0, 'Sundarbans zone only', 'Environmental assessment'],
];
const LEVELS = ['Missing', 'Rough', 'Modelled', 'Measured'];
const STEPS = [['wind', 'Measure', 'Mast or lidar at the site', '12 months or more'], ['database', 'Calibrate', 'Match it to long-term wind', ''], ['fan', 'Design', 'Real turbines, wakes, seabed', ''], ['file-check-2', 'Permits', 'Environment, sea use, grid', ''], ['landmark', 'Finance', 'Independent energy study', '']];
function limitations() {
  const done = EVIDENCE.reduce((s, e) => s + e[2], 0), share = done / (EVIDENCE.length * 3) * 100;
  return `<div class="dashboard-grid"><section class="dashboard-panel"><div class="dashboard-panel-head"><div><h2>How solid is each part today</h2><p>Four levels, from missing to measured on site. The next column is what lifts it.</p></div></div>
      <ul class="rep-evidence">${EVIDENCE.map(([name, icon, level, now, need]) => `<li><i data-lucide="${icon}"></i><b>${name}</b><span class="ev-dots lv-${level}" role="img" aria-label="${LEVELS[level]}">${[1, 2, 3].map(i => `<u class="${i <= level ? 'on' : ''}"></u>`).join('')}</span><span>${now}</span><small>${need}</small></li>`).join('')}</ul></section>
    <section class="dashboard-panel"><div class="dashboard-panel-head"><div><h2>Evidence collected</h2><p>Out of what a bank would ask for</p></div></div>${donut(share, 'of the evidence')}<p class="dashboard-note">Counts the levels on the left equally. It is a checklist, not a probability.</p></section></div>
    <section class="dashboard-panel rep-road"><div class="dashboard-panel-head"><div><h2>The road to a real project</h2><p>What comes after this screening</p></div></div><ol>${STEPS.map(([icon, name, text, time], i) => `<li><span><i data-lucide="${icon}"></i></span><b>${i + 1}. ${name}</b><small>${text}${time ? `<br>${time}` : ''}</small></li>`).join('')}</ol></section>`;
}

async function method(site, f, box) {
  const energy = await getYield(site).catch(() => null), mw = app.capacityMW(site);
  if (!box.isConnected) return;
  const gross = f.energy, low = energy?.physics_aep_mwh ?? gross, high = energy?.corrected_aep_mwh ?? null;
  const a = app.finance?.inputs() || { ...DEFAULTS }, e = evaluate(low, mw, a), k = (f.model.H / 100) ** lib.shear;
  const flow = [
    ['cloud', 'Weather model', `${(f.speed / k).toFixed(1)} m/s`, 'wind at 100 m, every hour of the last 12 months'],
    ['arrow-up-from-line', 'Move to the hub', `${f.speed.toFixed(1)} m/s`, `at ${f.model.H} m, with a 0.143 height rule`],
    ['fan', 'Turbine curve', `${(f.cf * 100).toFixed(1)} %`, 'gross capacity factor of these months'],
    ['zap', energy ? 'Conservative energy' : 'Gross energy', `${(low / 1000).toFixed(0)} GWh`, energy ? 'a year, from the long-term wind of the site' : 'last 12 months, before losses'],
    ['sparkles', 'AI upper range', high ? `${(high / 1000).toFixed(0)} GWh` : 'Sign in', high ? 'correction learned from 30 US wind farms' : 'to add the AI estimate'],
    ['landmark', 'Money', e.lcoe ? `${e.lcoe.toFixed(1)} BDT` : '—', 'cost of one kWh with your inputs'],
  ];
  box.innerHTML = `<section class="dashboard-panel"><div class="dashboard-panel-head"><div><h2>From wind to money, with the numbers of this site</h2><p>Each step uses the result of the one before it. The AI writes text only after the calculation, and its numbers are checked.</p></div></div>
      <ol class="rep-flow">${flow.map(([icon, name, value, note]) => `<li class="${icon === 'sparkles' ? 'is-ai' : ''}"><span><i data-lucide="${icon}"></i></span><small>${name}</small><b>${value}</b><p>${note}</p></li>`).join('')}</ol></section>
    <div class="rep-sources">${[['satellite', 'ERA5 and Open-Meteo', 'Hourly wind: ten years for the long record, 12 months for this report'], ['waves', 'GEBCO 2023', 'Sea depth for every sea area'], ['tornado', 'IBTrACS', 'Cyclone tracks since 1980'], ['wind', 'US EIA-923', 'Measured output of 30 wind farms, behind the AI upper range'], ['map', 'Bangladesh Gazette 2015', 'Sea borders'], ['image', 'Esri World Imagery', 'Satellite pictures']].map(([icon, name, text]) => `<div><i data-lucide="${icon}"></i><b>${name}</b><span>${text}</span></div>`).join('')}</div>
    <p class="dashboard-note">Not included: wake and cable losses, vendor turbine data, full uncertainty, and the grid.</p>`;
  icons();
}

/* ---- wiring ---- */
async function score(site, box) {
  const ring = box.querySelector('[data-v="score"]'), radar = box.querySelector('[data-v="radar"]');
  if (!remoteId(site)) { box.querySelector('.rep-lead').classList.add('no-score'); return; }
  try {
    const s = await getScore(site);
    if (!s || !ring.isConnected) return;
    ring.innerHTML = `${scoreRing(s.score, 132)}<b>${{ strong: 'Strong site', promising: 'Promising site', weak: 'Weak site', poor: 'Poor site' }[s.verdict]}</b><span>AI score out of 100</span>`;
    const parts = s.parts.filter(p => p.score !== null);
    radar.innerHTML = parts.length > 2 ? radarChart(parts.map(p => ({ name: p.label, value: p.score, title: p.detail }))) : `<ul class="cop-parts">${parts.map(p => `<li title="${esc(p.detail)}"><span>${esc(p.label)}</span><i class="cop-bar is-${scoreTone(p.score)}"><u style="width:${p.score}%"></u></i><b>${p.score}</b></li>`).join('')}</ul>`;
  } catch (e) { ring.innerHTML = `<p class="ins-quiet">${esc(e?.message || 'The score could not be loaded.')}</p>`; }
}

const PAGES = { overview, resource, direction, turbines, limitations, basis: () => '<div data-v="method"><div class="rep-load" role="status"><span>Calculating…</span></div></div>' };

store.on('ui:dashboard', ({ site, view, el }) => {
  if (!PAGES[view]) return;
  const box = document.createElement('div');
  box.className = 'rep-view';
  const f = view === 'limitations' ? {} : facts(site);
  if (f.wait) box.innerHTML = '<div class="rep-load" role="status"><span>Loading a year of wind…</span><progress></progress></div>';
  else if (f.error) box.innerHTML = `<div class="rep-load" role="alert"><span>Wind history is unavailable: ${esc(f.error)}. Close and reopen the report to try again.</span></div>`;
  else box.innerHTML = PAGES[view](site, f);
  el.prepend(box);
  if (!f.wait && !f.error) {
    if (view === 'overview') score(site, box);
    if (view === 'basis') method(site, f, box.querySelector('[data-v="method"]'));
    box.querySelectorAll('[data-insight]').forEach(b => mountInsight(b, site, b.dataset.insight, { compact: true }));
  }
  icons();
});
