/** Visuals about using the wind: power cuts, the year test, safety drills, money. Numbers come from the API. */
import { aheadBlock } from './ahead.js';
import { Api, bdt, dayName, esc, num, timeName } from './util.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const bars = (title, rows, max = Math.max(...rows.map(r => r[1]))) => `<div><h4>${title}</h4>${rows.map(([name, v, text, cls]) => `<p class="${cls}"><span>${name}</span><i style="width:${(v / max * 100).toFixed(1)}%"></i><b>${text}</b></p>`).join('')}</div>`;

/** Bars per month. Two series are drawn side by side. */
export function monthly(series, unit, label) {
  const W = series.length === 1 ? 560 : 860, H = 260, slot = W / 12, max = Math.max(...series.flatMap(s => s.values)), wide = (slot - 14) / series.length;
  return `<svg class="cols" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${MONTHS.map((m, i) => `${series.map((s, k) => { const h = Math.max(1, s.values[i] / max * (H - 62)); return `<rect class="${s.cls}" x="${(i * slot + 7 + k * wide).toFixed(1)}" width="${(wide - 2).toFixed(1)}" y="${(H - 28 - h).toFixed(1)}" height="${h.toFixed(1)}" rx="3"><title>${LONG[i]}, ${s.name}: ${num(s.values[i], 0)} ${unit}</title></rect>`; }).join('')}${series.length === 1 ? `<text x="${i * slot + slot / 2}" y="${H - 36 - Math.max(1, series[0].values[i] / max * (H - 62))}" text-anchor="middle">${num(series[0].values[i])}</text>` : ''}<text x="${i * slot + slot / 2}" y="${H - 7}" text-anchor="middle">${m}</text>`).join('')}</svg>`;
}

function problem(el, { live }) {
  const g = live.grid.year, c = live.wind.check;
  el.innerHTML = `<div class="pair"><figure><h4>Electricity cut off in 2026, GWh</h4>${monthly([{ name: 'cut off', cls: 'hot', values: g.months.map(m => m.outageGwh) }], 'GWh', `Electricity cut off each month of 2026, in gigawatt hours. Most in August: ${num(Math.max(...g.months.map(m => m.outageGwh)))}.`)}<figcaption>Our count from the hourly log of Power Grid Bangladesh, ${g.days} days.</figcaption></figure>
    <figure class="versus">${bars("Cox's Bazar wind plant, GWh a year", [['Expected', c.plant.expectedGwhPerYear, num(c.plant.expectedGwhPerYear), 'is-rule'], ['Real', c.measured.gwhPerYear, num(c.measured.gwhPerYear), 'is-hot']])}<figcaption>Cox's Bazar, ${c.plant.capacityMw} MW. Expected: <a href="${esc(c.plant.url)}" target="_blank" rel="noopener noreferrer">${esc(c.plant.source)}</a>. Real: the same grid log.</figcaption></figure></div>`;
}

const steps = el => { el.innerHTML = '<ol class="flow is-five"><li><b>Site</b><span>The best places in our sea for wind farms</span></li><li><b>Usage</b><span>What the country uses, hour by hour</span></li><li><b>Forecast</b><span>Tomorrow\'s demand and wind</span></li><li><b>Control</b><span>Which use can wait, if the grid allows it</span></li><li><b>Savings</b><span>Power cuts, peak and fuel, counted</span></li></ol>'; };

function year(el, { live }) {
  const m = live.grid.year.methods, row = (k, name, cls) => [name, m[k], cls];
  const rows = [row('wind', 'New wind alone', 'is-rule'), row('rule', "Wind + simple fixed rule", 'is-rule'), row('both', 'Wind + Aeolus AI plan', 'is-plan')];
  el.innerHTML = `<figure class="versus is-three">${bars('Power cuts avoided, GWh', rows.map(([n, v, c]) => [n, v.outageAvoidedGwh, num(v.outageAvoidedGwh), c]))}${bars('Lower peak for power plants, MW', rows.map(([n, v, c]) => [n, v.peakCutMw, num(v.peakCutMw), c]))}${bars('Days with a worse peak', rows.map(([n, v, c]) => [n, v.worsePeakDays, num(v.worsePeakDays), c]))}
    <figcaption>Same ${live.grid.year.days} days and the same ${num(live.grid.year.windMw)} MW of new wind. Fixed rule: "avoid 5 pm to 11 pm, use 11 pm to 7 am", every day.</figcaption></figure>`;
}

/** Moved use without new wind: the simple rule, our plan, and the best possible one. */
function alone(el, { live }) {
  const { days, methods: m } = live.grid.alone, rows = [['Simple fixed rule', m.rule, 'is-rule'], ['Our timetable, one a month', m.timetable, 'is-plan'], ['Our plan, new each day', m.plan, 'is-plan'], ['With a perfect forecast', m.perfect, 'is-rule']];
  const chart = (title, key) => bars(title, rows.map(([n, v, c]) => [n, v[key], num(v[key]), c]));
  el.innerHTML = `<figure class="versus is-three">${chart('Average cut of the highest hour, MW', 'peakCutMw')}${chart('Power cuts avoided, GWh', 'outageAvoidedGwh')}${chart('Days with a higher peak', 'worsePeakDays')}
    <figcaption>A simulation on ${num(days)} real days, no new wind. Fixed rule: "avoid 5 pm to 11 pm, use 11 pm to 7 am", every day.</figcaption></figure>`;
}

function months(el, { live }) {
  const m = live.grid.year.months;
  el.innerHTML = `<figure><div class="legend"><span><i class="sq rule"></i>New wind alone</span><span><i class="sq plan"></i>Wind and moved use</span></div>${monthly([{ name: 'wind alone', cls: 'rule', values: m.map(v => v.windAvoidedGwh) }, { name: 'wind and moved use', cls: 'plan', values: m.map(v => v.bothAvoidedGwh) }], 'GWh', `Power cuts avoided each month. In October wind alone avoids ${num(m[9].windAvoidedGwh, 1)} gigawatt hours, and wind with moved use ${num(m[9].bothAvoidedGwh, 1)}.`)}<figcaption>Power cuts avoided, GWh in each month of 2026. In windy July moving use adds nothing. In calm October it does most of the work.</figcaption></figure>`;
}

async function drills(el) {
  el.innerHTML = '<p class="wait">Loading the drills…</p>';
  const run = async () => {
    try {
      const d = await Api.get('/demand/drills');
      el.innerHTML = `<div class="drills"><ul>${d.drills.map(r => `<li class="${r.ok ? 'is-ok' : 'is-bad'}"><b>${esc(r.name)}</b><span>${esc(r.got)}</span></li>`).join('')}</ul><p><strong>${d.passed} of ${d.drills.length} stopped.</strong> Run on our server just now. <button type="button" class="b">Run again</button></p></div>`;
      el.querySelector('button').onclick = e => { e.target.disabled = true; run(); };
    } catch (err) { el.innerHTML = `<p class="wait">The drills cannot run right now. ${esc(err.message)}</p>`; }
  };
  await run();
}

/** What Aeolus AI earns and spends in a year when it manages this much flexible use. */
export function company(mw, e, a) {
  const income = mw * 1000 * e.feeBdtPerKwYear, own = mw * 1000 * e.ownCostBdtPerKwYear + a.business.teamBdtPerYear;
  return { income, own, left: income - own, usd: income / a.programme.bdtPerUsd.value };
}

const STOPS = [10, 50, 100, 250, 500, 1050, 2000, 4200, 10000, 20500];
async function scale(el, { live }) {
  const a = await Api.get('/demand/assumptions'), e = live.grid.year.economics;
  el.innerHTML = `<div class="bill is-scale"><label>Use that Aeolus AI plans <output></output><input type="range" min="0" max="${STOPS.length - 1}" step="1" value="5"></label><p class="answer"><b></b><span></span></p><p class="note-line"></p><small>Fee BDT ${num(e.feeBdtPerKwYear)} per kW a year. Our cost BDT ${num(e.ownCostBdtPerKwYear)} per kW, plus a team of ${bdt(a.business.teamBdtPerYear)} a year. All are our assumptions; nobody has paid yet.</small></div>`;
  const input = el.querySelector('input'), say = { 1050: 'Our first full programme in Bangladesh', 4200: 'About all the use in our four groups that could wait in Bangladesh', 10000: 'Needs neighbouring countries too', 20500: 'More than the record demand of Bangladesh. This needs many countries' };
  const show = () => {
    const mw = STOPS[input.value], c = company(mw, e, a);
    el.querySelector('output').textContent = `${num(mw)} MW`; input.setAttribute('aria-valuetext', `${num(mw)} megawatts`);
    el.querySelector('.answer b').textContent = `${num(c.usd / 1e6, c.usd < 1e7 ? 1 : 0)} million dollars a year`;
    el.querySelector('.answer span').textContent = c.left >= 0 ? `income. ${bdt(c.left)} is left after our own costs` : `income. ${bdt(-c.left)} short of our own costs`;
    el.querySelector('.note-line').textContent = say[mw] || (mw < e.breakEvenMw ? `Below ${e.breakEvenMw} MW the company loses money` : `Above ${e.breakEvenMw} MW the company covers its costs`);
  };
  input.oninput = show; show();
}

async function bill(el) {
  const { tariffs: t } = await Api.get('/demand/assumptions');
  el.innerHTML = `<div class="bill"><label>Customer <select>${t.classes.map(c => `<option value="${c.key}">${esc(c.name)}</option>`).join('')}</select></label><label>Moved out of the evening <output></output><input type="range" min="0" max="2000" step="50" value="500"></label><p class="answer"><b></b><span></span></p><small>Prices before VAT: <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.source)}</a>. Evening means ${esc(t.peakHours)}.</small></div>`;
  const sel = el.querySelector('select'), range = el.querySelector('input');
  const show = () => {
    const c = t.classes.find(k => k.key === sel.value), per = c.peak - c.offPeak;
    el.querySelector('output').textContent = `${num(range.value)} kWh a day`;
    el.querySelector('.answer b').textContent = per > 0 ? `${bdt(per * range.value * 30)} a month` : 'Nothing today';
    el.querySelector('.answer span').textContent = per > 0 ? `saved: Tk ${c.peak.toFixed(2)} in the evening, Tk ${c.offPeak.toFixed(2)} at other hours` : `this customer pays Tk ${c.peak.toFixed(2)} at every hour`;
  };
  sel.onchange = show; range.oninput = show; show();
}

/** How much use could move in each month, and what that takes off the highest hour. */
function planMonths(el, { live }) {
  const m = live.grid.alone.months;
  el.innerHTML = `<figure><div class="legend"><span><i class="sq rule"></i>Use that could move, our assumption</span><span><i class="sq plan"></i>Off the highest hour, in the replay</span></div>${monthly([{ name: 'could move', cls: 'rule', values: m.map(v => v.canMoveMw) }, { name: 'off the highest hour', cls: 'plan', values: m.map(v => v.peakCutMw) }], 'MW', `Megawatts in each month. Most can move in April and May: ${num(Math.max(...m.map(v => v.canMoveMw)))}. Least in November and December: ${num(Math.min(...m.map(v => v.canMoveMw)))}.`)}<figcaption>MW in each month of 2026. Irrigation pumps run from January to May, large cooling from April to October.</figcaption></figure>`;
}

/** The nine zones: how much of its own evening use each one lost, and its part of all cuts. */
function zones(el, { live }) {
  const z = live.grid.year.zones, rows = [...z.zones].sort((a, b) => b.cutOfOwnPct - a.cutOfOwnPct), cls = r => (r === rows[0] ? 'is-hot' : 'is-rule');
  el.innerHTML = `<figure class="versus is-zones">${bars('Lost of its own evening use, %', rows.map(r => [esc(r.name), r.cutOfOwnPct, num(r.cutOfOwnPct, 1), cls(r)]))}${bars('Part of all evening cuts, %', rows.map(r => [esc(r.name), r.cutSharePct, num(r.cutSharePct, 1), cls(r)]))}
    <figcaption>${num(z.days)} days, ${dayName(z.from)} to ${dayName(z.to)}. One value a day for each zone, from the <a href="https://misc.bpdb.gov.bd/area-wise-demand" target="_blank" rel="noopener noreferrer">Power Development Board</a>.</figcaption></figure>`;
}

/** Forecasts written down before the day, and what the grid measured afterwards. */
export function sealedTable({ days }) {
  if (!days.length) return '<p class="wait">No day is sealed yet.</p>';
  const pct = v => (v == null ? '–' : `${num(v, 1)} %`);
  return `<div class="scroll"><table><thead><tr><th>Day</th><th>Written down</th><th>Hours measured</th><th>Forecast missed by</th><th>"Same as yesterday" missed by</th><th>Fingerprint of the file</th></tr></thead><tbody>${days.map(r => `<tr><td>${dayName(r.day)}</td><td>${timeName(r.madeAt)}${r.beforeTheDay ? '' : ', too late'}</td><td>${num(r.hoursMeasured)} of 24</td><td><strong>${pct(r.missPct)}</strong></td><td>${pct(r.yesterdayMissPct)}</td><td><code title="${esc(r.sha256)}">${esc(String(r.sha256).slice(0, 12))}</code> ${r.unchanged ? '✓ unchanged' : '✗ changed'}</td></tr>`).join('')}</tbody></table></div>`;
}

async function sealed(el) {
  el.innerHTML = '<p class="wait">Reading the sealed days…</p>';
  try { el.innerHTML = sealedTable(await Api.get('/demand/sealed')); } catch (err) { el.innerHTML = `<p class="wait">The sealed days cannot be read right now. ${esc(err.message)}</p>`; }
}

/** [name, label in the admin panel, draw, live block it needs] */
export const GRID = [
  ['grid-problem', 'Charts: power cuts by month, and the real wind plant', problem, ['grid', 'wind']],
  ['grid-steps', 'Five steps: site to savings', steps],
  ['grid-year', 'Charts: the year test, three methods', year, 'grid'],
  ['grid-alone', 'Charts: the demand planner, three ways to plan', alone, 'grid'],
  ['grid-plan-months', 'Chart: how much use could move in each month', planMonths, 'grid'],
  ['grid-months', 'Chart: power cuts avoided by month', months, 'grid'],
  ['grid-drills', 'Live safety drills', drills],
  ['grid-zones', 'Charts: power cuts in the nine zones', zones, 'grid'],
  ['grid-sealed', 'Live table: forecasts sealed before the day', sealed],
  ['grid-ahead', 'Chart: the forecast for the next six months', aheadBlock, 'grid'],
  ['grid-scale', 'Slider: income and cost at each size', scale, 'grid'],
  ['grid-bill', 'Calculator: what a customer saves', bill],
];
