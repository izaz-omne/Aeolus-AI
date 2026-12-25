/**
 * The demand planner, a simulation: virtual wind farms on one real day of Bangladesh.
 * Usage -> forecast -> plan -> savings. It only suggests. The government and its grid company decide.
 */
import { Api, bdt, dayName, esc, hourName, hourRanges, num, timeName, toast } from './util.js';
import { hourAt, hourPanel } from './hour.js';
import { mountMeter } from './meter.js';
import { KEY, loadAtlas, seaMap } from './wind.js';

const STEPS = [
  ['usage', 'Usage', 'What the country used'],
  ['forecast', 'Forecast', 'What we expected, before the day'],
  ['plan', 'Plan', 'Which use could move, and when'],
  ['savings', 'Savings', 'What it would have changed'],
];
const DEFAULT_DAY = '2026-09-23', FARM_MW = 100, MAX_WIND = 1000;
const W = 900, H = 330, L = 62, R = 14, T = 16, B = 30;
const BN = '০১২৩৪৫৬৭৮৯';
const bnHour = h => `${h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত'} ${String(h % 12 || 12).replace(/\d/g, d => BN[d])}টা`;
const NAMES = {
  irrigation: ['সেচ পাম্প', 'Irrigation pumps'], rickshaws: ['রিকশার ব্যাটারি চার্জ', 'Rickshaw charging'],
  cooling: ['ভবনের এসি', 'Building cooling'], industry: ['যেসব কাজ পরে করা যায়', 'Work that can wait'],
};

/** What to change: the hours with clearly less and clearly more use than usual. */
export function advice(load) {
  const diff = load.planned.map((v, h) => v - load.usual[h]), big = Math.max(1, ...diff.map(Math.abs)) * 0.2;
  const hours = sign => diff.flatMap((v, h) => (v * sign > big ? [h] : []));
  return { less: hours(-1), more: hours(1) };
}

const x = h => L + h / 23 * (W - L - R);
const path = (values, y) => values.map((v, h) => (v == null ? '' : `${h && values[h - 1] != null ? 'L' : 'M'}${x(h).toFixed(1)},${y(v).toFixed(1)}`)).join('');

/** The lines that a step shows: what they are and their 24 values. */
export function linesOf(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step), sea = plan.seaReal || plan.seaForecast, base = plan.usage || plan.forecast, out = [];
  if (plan.usage || plan.usageSoFar) out.push({ cls: 'l-usage', name: plan.usage ? 'Demand' : 'Demand so far', values: plan.usage || plan.usageSoFar });
  if (at === 1 || (at >= 2 && !plan.usage)) out.push({ cls: 'l-forecast', name: 'Forecast', values: at === 1 && plan.sealed || plan.forecast });
  if (at >= 2) out.push({ cls: 'l-plan', name: 'With moved use', values: base.map((v, h) => v + plan.change[h]) });
  if (at >= 2 && plan.windMw > 0) out.push({ cls: 'l-left', name: 'Left for power plants', values: base.map((v, h) => v + plan.change[h] - sea[h]) });
  return out;
}

/** The hour that is shown first: the highest use between 5 pm and 11 pm. */
export function firstHour(plan) {
  const v = plan.usage || plan.forecast;
  return [17, 18, 19, 20, 21, 22].reduce((a, h) => (v[h] > v[a] ? h : a), 17);
}

/** The numbers of one hour, as a sum that can be followed: demand, wind, moved use, what is left. */
export function hourRows(plan, step, h) {
  const real = plan.usage || plan.usageSoFar || [], u = real[h], f = (step === 'forecast' && plan.sealed || plan.forecast)[h];
  const demand = { cls: 'l-usage', name: 'Demand', ...(u == null ? { text: 'not published yet', unit: ' ' } : { value: u }) };
  if (step === 'usage') return [demand, ...(plan.usage ? [{ name: 'Never supplied: power cut', value: plan.shed[h] }, { name: 'Made with oil, the most expensive', value: plan.oil[h] }] : plan.yesterday ? [{ cls: 'l-newest', name: 'Yesterday', value: plan.yesterday[h] }] : [])];
  const expected = { cls: 'l-forecast', name: 'Forecast', value: f };
  if (step === 'forecast') return [expected, demand, ...(u == null ? [] : [{ name: 'The forecast missed by', value: Math.abs(u - f), unit: `MW, ${num(100 * Math.abs(u - f) / u, 1)} %`, total: true }])];
  const base = plan.usage ? u : plan.forecast[h], sea = (plan.seaReal || plan.seaForecast)[h];
  return [plan.usage ? demand : { ...expected, value: base }, ...(plan.windMw > 0 ? [{ name: 'New wind', value: -sea, change: true }] : []), { cls: 'l-plan', name: 'Moved use', value: plan.change[h], change: true },
    { cls: plan.windMw > 0 ? 'l-left' : '', name: 'Left for power plants', value: base + plan.change[h] - (plan.windMw > 0 ? sea : 0), total: true }];
}

/** One sentence above the chart: what to look at. */
export function chartTitle(plan, step) {
  if (step === 'usage') return plan.usage ? 'How much electricity the country needed in each hour' : 'What the country has used today, hour by hour. Dotted: yesterday';
  if (step === 'forecast') return plan.usage ? 'Orange is what we expected, black is what happened. The closer, the better' : 'What we expect for today. The real use will be close to this line';
  const hours = sign => hourRanges(longest(plan.change.flatMap((v, h) => (v * sign > 5 ? [h] : []))));
  if (!hours(1) || !hours(-1)) return 'Nothing would move on this day';
  return step === 'plan' ? `Blue is lower ${hours(-1)}, because some use waits for a better hour` : `Green is what power plants must still make, after ${plan.windMw > 0 ? 'new wind and ' : ''}moved use`;
}

/** The lines of the chosen step. The axis does not start at zero, and says so. */
export function lineChart(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step);
  const usage = plan.usage || plan.usageSoFar || [];
  const sea = plan.seaReal || plan.seaForecast;
  const left = at >= 2 && sea ? (plan.usage || plan.forecast).map((v, h) => v + plan.change[h] - sea[h]) : [];
  const sealed = at === 1 && plan.sealed ? plan.sealed : null;
  const before = at === 0 && !plan.usage && plan.yesterday || [];
  const all = [...usage, ...before, ...(sealed || []), ...plan.forecastLow, ...plan.forecastHigh, ...plan.planned, ...left].filter(v => v != null);
  const lo = Math.floor(Math.min(...all) / 1000) * 1000, hi = Math.ceil(Math.max(...all) / 1000) * 1000;
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const every = (hi - lo) / 1000 > 7 ? 2000 : 1000;
  const grid = [];
  for (let v = lo; v <= hi; v += every) grid.push(`<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="${v === lo ? 'lo' : ''}" x="${L - 9}" y="${y(v) + 4.5}" text-anchor="end">${v / 1000}k</text>`);
  const band = `M${plan.forecastHigh.map((v, h) => `${x(h).toFixed(1)},${y(v).toFixed(1)}`).join('L')}L${plan.forecastLow.map((v, h) => `${x(h).toFixed(1)},${y(v).toFixed(1)}`).reverse().join('L')}Z`;
  const after = plan.usage ? plan.usage.map((v, h) => v + plan.change[h]) : plan.planned;
  const base = plan.usage || plan.forecast;
  const shift = at >= 2 ? `<path class="shift" d="${path(base, y)}${after.map((v, h) => [v, h]).reverse().map(([v, h]) => `L${x(h).toFixed(1)},${y(v).toFixed(1)}`).join('')}Z"/>` : '';
  const said = [`Hourly electricity demand on ${dayName(plan.day)}.`];
  if (usage.length) said.push(`Highest use ${num(Math.max(...usage.filter(v => v != null)))} megawatts.`);
  if (at >= 1) said.push(`Highest forecast ${num(Math.max(...plan.forecast))}.`);
  if (at >= 2) said.push(`Highest after the plan ${num(Math.max(...after))}.`);
  if (left.length) said.push(`Highest left for power plants after the new wind ${num(Math.max(...left))}.`);
  const main = at === 1 && !plan.usage ? sealed || plan.forecast : base, high = main.indexOf(Math.max(...main)), side = high < 3 ? 'start' : high > 20 ? 'end' : 'middle';
  const top = plan.usage || at >= 1 ? `<circle class="top" cx="${x(high)}" cy="${y(main[high])}" r="5"/><text class="top" x="${x(high) + (side === 'start' ? 10 : side === 'end' ? -10 : 0)}" y="${Math.max(T + 12, y(main[high]) - 11)}" text-anchor="${side}">highest: ${num(main[high])} MW</text>` : '';
  return `<svg class="lines is-main" viewBox="0 0 ${W} ${H}" data-lo="${lo}" data-hi="${hi}" role="img" aria-label="${esc(said.join(' '))}">
    <rect class="evening" x="${x(17)}" y="${T}" width="${x(22.5) - x(17)}" height="${H - T - B}"/><text class="ev" x="${x(19.75)}" y="${H - B - 8}" text-anchor="middle">peak-price hours</text>
    ${grid.join('')}${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${hourName(h)}</text>`).join('')}
    ${at === 1 ? `<path class="band" d="${band}"/>` : ''}${shift}
    ${before.length ? `<path class="l-newest l-before" d="${path(before, y)}"/>` : ''}${usage.length ? `<path class="l-usage" d="${path(usage, y)}"/>` : ''}
    ${sealed ? `<path class="l-newest" d="${path(plan.forecast, y)}"/><path class="l-forecast" d="${path(sealed, y)}"/>` : at === 1 || (at >= 2 && !plan.usage) ? `<path class="l-forecast" d="${path(plan.forecast, y)}"/>` : ''}
    ${at >= 2 ? `<path class="l-plan" d="${path(after, y)}"/>` : ''}
    ${left.length ? `<path class="l-left" d="${path(left, y)}"/>` : ''}
    ${top}<line class="cross" y1="${T}" y2="${H - B}"/><g class="dots"></g></svg>`;
}

export function legend(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step), out = [];
  if (plan.usage || plan.usageSoFar) out.push(['l-usage', plan.usage ? 'Demand that day' : 'Demand so far today']);
  if (at === 0 && !plan.usage && plan.yesterday) out.push(['l-newest', 'Yesterday, as measured']);
  if (at === 1 && plan.sealed) out.push(['l-forecast', 'Forecast, sealed the evening before'], ['l-newest', 'Newest forecast']);
  else if (at === 1 || (at >= 2 && !plan.usage)) out.push(['l-forecast', 'Forecast']);
  if (at === 1) out.push(['band', 'Usual error']);
  if (at >= 2) out.push(['l-plan', 'With moved use']);
  if (at >= 2 && plan.windMw > 0) out.push(['l-left', 'Left for power plants, after the new wind']);
  return `<div class="legend">${out.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}<span class="unit">MW. The scale does not start at 0</span></div>`;
}

function changeBars(plan) {
  const ranges = sign => hourRanges(plan.change.flatMap((v, i) => (v * sign > 5 ? [i] : [])));
  if (!ranges(1) && !ranges(-1)) return '';
  const h = 100, mid = 50, top = Math.max(100, ...plan.change.map(Math.abs)), slot = (W - L - R) / 23;
  return `<div class="bars-key"><span><i class="up"></i><b>Use more</b> ${ranges(1)}</span><span><i class="down"></i><b>Use less</b> ${ranges(-1)}</span></div><svg class="bars" viewBox="0 0 ${W} ${h}" role="img" aria-label="Change per hour. Use less: ${esc(hourRanges(plan.change.flatMap((v, i) => (v < -5 ? [i] : []))))}. Use more: ${esc(hourRanges(plan.change.flatMap((v, i) => (v > 5 ? [i] : []))))}.">
    <text x="0" y="24">more</text><text x="0" y="${h - 14}">less</text>
    ${plan.change.map((v, i) => { const len = Math.abs(v) / top * 40; return `<rect data-h="${i}" class="${v > 0 ? 'up' : 'down'}" x="${(x(i) - slot * 0.36).toFixed(1)}" width="${(slot * 0.72).toFixed(1)}" y="${(v > 0 ? mid - len : mid).toFixed(1)}" height="${Math.max(0.5, len).toFixed(1)}" rx="3"><title>${hourName(i)}: ${v > 0 ? '+' : '−'}${num(Math.abs(v))} MW</title></rect>`; }).join('')}
    <line class="g is-zero" x1="${L - 8}" x2="${W - R}" y1="${mid}" y2="${mid}"/></svg>`;
}

/** Who changes in this hour: one row for each kind of use. */
export function whoMoves(plan, h) {
  const rows = plan.loads.map(l => ({ name: l.name, diff: l.planned[h] - l.usual[h], ...advice(l) })), top = Math.max(1, ...plan.loads.flatMap(l => l.planned.map((v, i) => Math.abs(v - l.usual[i]))));
  return `<ul class="movers">${rows.map(r => `<li><b>${esc(r.name)}</b><span class="lane"><i class="${r.diff > 0 ? 'up' : 'down'}" style="width:${(50 * Math.abs(r.diff) / top).toFixed(1)}%"></i></span><output>${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${num(Math.abs(r.diff))} MW</output><small>less ${hourRanges(r.less) || '–'}; more ${hourRanges(r.more) || '–'}</small></li>`).join('')}</ul>`;
}

const tile = (value, label, tone = '') => `<div class="tile ${tone}"><b>${value}</b><span>${label}</span></div>`;

/** Wind of the new farms: what was forecast the day before, and the wind of the day itself. */
function windChart(plan) {
  const h = 150, top = Math.max(50, plan.windMw), y = v => 12 + (1 - v / top) * (h - 40);
  return `<svg class="lines" viewBox="0 0 ${W} ${h}" role="img" aria-label="Power of the new wind farms. Highest forecast ${num(Math.max(...plan.seaForecast))} megawatts.${plan.seaReal ? ` Highest real ${num(Math.max(...plan.seaReal))}.` : ''}">
    ${[0, top].map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 9}" y="${y(v) + 5}" text-anchor="end">${num(v)}</text>`).join('')}
    ${[0, 6, 12, 18].map(i => `<text x="${x(i)}" y="${h - 6}" text-anchor="middle">${hourName(i)}</text>`).join('')}
    ${plan.seaReal ? `<path class="l-usage" d="${path(plan.seaReal, y)}"/>` : ''}<path class="l-forecast" d="${path(plan.seaForecast, y)}"/></svg>`;
}

function farmPanel(windMw) {
  return `<div class="side"><h4>Where the new wind farms stand</h4><div class="m" data-farms></div>${KEY}
    <p class="small">${num(windMw / FARM_MW)} farms of ${FARM_MW} MW, in the build order of our Sea Atlas.${windMw >= 2 * FARM_MW ? ' One stands next to the place that our search put first.' : ''} They do not exist yet: this is a simulation with the wind of that day from a weather model.</p></div>`;
}

function forecastPanel(plan, facts) {
  const c = plan.dataCheck, g = facts.year.guard.ways;
  return `<div class="side">${plan.windMw > 0 ? `<h4>Power from the new wind farms, MW</h4>${windChart(plan)}<p class="small">Orange: forecast of the day before.${plan.seaReal ? ' Black: from the wind of the day itself.' : ''}</p>` : ''}
    <h4>Can we trust yesterday's data?</h4><p class="trust ${c.ok ? 'is-ok' : 'is-held'}">${c.ok ? `Yes. ${esc(c.why)}, meters against our forecast.${plan.openHours ? ` The last ${num(plan.openHours)} hours are not published yet; the AI filled them in.` : ''}${plan.filledHours ? ` ${num(plan.filledHours)} missing ${plan.filledHours === 1 ? 'hour' : 'hours'} of the last week: filled with a straight line.` : ''}` : `Not yet. ${esc(c.why)}. A person must check it before the plan is given out.`}</p><p>Here the AI is the guard. If a whole day is false by 15 %, it notices <strong>${num(Math.min(g.ai.wholeDay15, g.ai.wholeDayLow15))} of 100</strong> cases. The plain formula we tried notices ${num(Math.max(g.formulaStrict.wholeDay15, g.formulaStrict.wholeDayLow15))} at most. Both raise ${num(g.ai.falseAlarms)} false alarms in ${num(facts.year.days)} days. "Same as yesterday" notices ${num(Math.max(g.yesterday.wholeDay15, g.yesterday.wholeDayLow15))}.</p>${c.ok ? '' : !plan.needsPerson ? '<p class="small">An operator checked it. The decision is in the log.</p>' : Api.signedIn ? '<button type="button" class="b" data-decide="data_checked">I checked the data</button>' : '<p class="small">Only a signed-in operator can release it.</p>'}</div>`;
}

/** Power cuts are not shared equally: the zone hit hardest, beside the capital. */
function unequal(z) {
  const worst = z.zones.reduce((a, b) => (b.cutOfOwnPct > a.cutOfOwnPct ? b : a)), capital = z.zones.find(v => v.name === 'Dhaka');
  return `<p>Not everybody was hit the same: until October the ${esc(worst.name)} zone lost <strong>${num(worst.cutOfOwnPct, 1)} %</strong> of its use at 9 pm, Dhaka ${num(capital.cutOfOwnPct, 1)} %. <a href="#zones">All nine zones</a></p>`;
}

/** The forecast of today that was written down yesterday evening, marked by the hours measured since. */
export function sealedLine(row) {
  if (!row) return '';
  const so = row.hoursMeasured ? `Of today, ${num(row.hoursMeasured)} hours are measured: it missed by <strong>${num(row.missPct, 1)} %</strong>${row.yesterdayMissPct == null ? '' : `, "same as yesterday" by ${num(row.yesterdayMissPct, 1)} %`}.` : 'No hour of today is measured yet.';
  return `<p>${row.unchanged && row.beforeTheDay ? `<strong>Sealed before the day,</strong> ${timeName(row.madeAt)}.` : '<strong>This file was changed or made too late. Do not count it.</strong>'} ${so} <a href="#sealed">Every sealed day</a></p>`;
}

function stepText(plan, step, facts) {
  const s = plan.savings;
  if (step === 'usage') {
    if (!plan.usage) {
      const known = (plan.usageSoFar || []).filter(v => v != null).length;
      return `<p>${known ? `The grid operator has published <strong>${num(known)} ${known === 1 ? 'hour' : 'hours'}</strong> of today so far.` : 'The grid operator has not published an hour of today yet; its log runs a few hours late.'} The dotted line is yesterday.</p>${unequal(facts.year.zones)}`;
    }
    const peak = plan.usage.indexOf(Math.max(...plan.usage));
    return `<p>Demand was highest at <strong>${hourName(peak)}</strong>: ${num(plan.usage[peak])} MW. ${s.outageMwh > 1 ? `Over the whole day, <strong>${num(s.outageMwh / 1000, 1)} GWh</strong> was never supplied.` : 'There were no power cuts.'}</p>${unequal(facts.year.zones)}`;
  }
  if (step === 'forecast') {
    const peak = plan.forecast.indexOf(Math.max(...plan.forecast));
    return plan.usage
      ? `<p>The AI saw only the days before and the weather forecast. It missed by <strong>${num(plan.forecastErrorPct, 1)} %</strong> on average. Over all of 2026 it misses by ${num(facts.forecastMapePct, 1)} %; the best plain formula by ${num(facts.year.plainFormula.missPct, 1)} %, "same as yesterday" by ${num(facts.yesterdayMapePct, 1)} %.</p>
        <p>The AI matters most on unusual days. On the ${num(facts.year.unusualDays.days)} days for which it expected the biggest change, it missed by <strong>${num(facts.year.unusualDays.missPct, 1)} %</strong>, the plain formula by <strong>${num(facts.year.unusualDays.formulaMissPct, 1)} %</strong>, "same as yesterday" by ${num(facts.year.unusualDays.yesterdayMissPct, 1)} %.</p>`
      : `<p>Expected peak today: <strong>${num(plan.forecast[peak])} MW at ${hourName(peak)}</strong>. Over 2026, forecasts made at midnight missed by ${num(facts.forecastMapePct, 1)} %, made in the afternoon before by ${num(facts.year.madeAtEight.missPctAtFive, 1)} %.</p>${sealedLine(facts.sealed?.find(r => r.day === plan.day))}`;
  }
  if (step === 'plan') return '';
  const when = plan.usage ? '' : ' if the power plants run like yesterday';
  return `<p>${plan.usage ? 'Scored on what the power plants really did that day.' : `An estimate${when}. The real score is known tomorrow.`}</p>`;
}

/** A plan may be empty for a good reason: say which. */
const nothingMoves = plan => `<li>${plan.limits.careful && plan.limits.maxAddedMw ? 'Nothing would move. Power was cut almost all day yesterday, and the careful plan adds nothing in such hours.' : 'Nothing would move.'}</li>`;

const LAST = [23, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
/** The amounts are for the curious: closed at first, so the hour has the room. */
function amounts(plan, inputs, a) {
  const month = Number(plan.day.slice(5, 7)), inSeason = l => !l.months || l.months.includes(month);
  return `<details class="tune"><summary>Try other amounts <small>now ${num(a.loads.filter(inSeason).reduce((n, l) => n + inputs[l.key], 0))} MW can move${inputs.blockedHours.length ? `, closed ${esc(hourRanges(inputs.blockedHours))}` : ''}</small></summary><div class="loads">
    ${a.loads.map(l => `<label class="slide${inSeason(l) ? '' : ' is-off'}"><span>${esc(l.name)}</span><output>${inSeason(l) ? `${num(inputs[l.key])} MW` : 'not in season'}</output>
      <input type="range" min="0" max="${l.max}" step="25" value="${inputs[l.key]}" data-in="${l.key}" ${inSeason(l) ? '' : 'disabled'}></label>`).join('')}</div>
    <p class="small">Hours in which nothing may be added:</p><div class="hrs" role="group" aria-label="Hours in which no use may be added">${LAST.map(h => `<button type="button" data-hour="${h}" aria-pressed="${inputs.blockedHours.includes(h)}">${hourName(h)}</button>`).join('')}</div></details>`;
}

function planPanel(plan, inputs, a, facts) {
  const moves = plan.change.some(v => v);
  return `<div class="ctl side"><div class="hour" data-hour-panel></div>${moves ? '<div><h4>Who would change in this hour</h4><div data-who></div></div>' : `<ul class="hours">${nothingMoves(plan)}</ul>`}
    <div><h4>The government's control room decides</h4>
    <div class="room"><div class="seg kind" role="group" aria-label="Kind of plan"><button type="button" data-careful="" aria-pressed="${!inputs.careful}">Normal plan</button><button type="button" data-careful="1" aria-pressed="${!!inputs.careful}" title="Adds nothing in hours that had power cuts the day before">Careful plan</button></div>
    <button type="button" class="b stop${inputs.maxAddedMw ? '' : ' is-on'}" data-stop aria-pressed="${!inputs.maxAddedMw}">${inputs.maxAddedMw ? 'Stop: move nothing' : 'Stopped. Start again'}</button></div>${amounts(plan, inputs, a)}</div></div>
    <div class="wide">${plan.addedInCutHoursMw ? `<p class="look"><b>Look first.</b> Up to ${num(plan.addedInCutHoursMw)} MW go into hours that had power cuts the day before. No spare oil power? Choose the careful plan.</p>` : ''}<h4>Checks on the forecast: all passed. <span>On the real days the peak still rose on ${num(facts.year.methods.both.worsePeakDays)} of ${num(facts.year.days)}.</span></h4><ul class="checks">${plan.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="tries"><button type="button" class="b" data-drills>Try to break it</button> <span role="status">False meter, changed plan, wind stops: nine safety tests on this day, live on our server.</span></p><p class="small decided" data-state></p></div>
    <div class="wide extra" data-log></div>`;
}

const WAYS = ['wind', 'timetable', 'both', 'careful'];
/** One day proves little, so the whole year comes first: with the wind farms, and moved use alone. */
export function yearStrip({ days, economics: e, methods: { plan: p, rule: r, timetable: t } }, year, careful = false) {
  const cuts = k => `${num(100 * year.noSpareOilGwh[k] / year.outageGwh, 1)} %`, money = year.economics;
  const w = year.timetableWorth;
  const row = (name, k, cls = '') => `<tr class="${cls}"><th scope="row">${name}</th><td>${num(year.methods[k].peakCutMw)} MW</td><td class="extra">${num(year.methods[k].worsePeakDays)}</td><td>${num(year.methods[k].outageAvoidedPct, 1)} %</td><td>${cuts(k)}</td></tr>`;
  const big = (k, label, cls = '') => `<div class="${cls}"><b>${num(year.methods[k].peakCutMw)} MW</b><span>${label}</span></div>`;
  return `<div class="year-strip"><h4>The whole year, replayed: ${num(year.days)} days with ${num(year.windMw)} MW of virtual wind</h4>
    <div class="big-three"><p>Off each day's highest hour, on average</p>${big('wind', 'New wind alone')}${big('timetable', '+ one timetable a month')}${careful ? big('careful', '+ our careful plan, new each day', 'is-plan') : big('both', '+ our plan, new each day', 'is-plan')}</div>
    <div class="scroll"><table class="cuts"><thead><tr><th scope="col">Power cuts avoided, against today</th><th scope="col">Wind alone</th><th scope="col">+ timetable</th><th scope="col">+ our plan</th><th scope="col">+ careful plan</th></tr></thead><tbody><tr><th scope="row">Oil plants can give more</th>${WAYS.map(k => `<td class="${k === 'timetable' || k === 'both' ? 'is-best' : ''}">${num(year.methods[k].outageAvoidedPct)} %</td>`).join('')}</tr><tr><th scope="row">They cannot</th>${WAYS.map(k => `<td class="${k === 'wind' || k === 'careful' ? 'is-best' : ''}">${num(100 * year.noSpareOilGwh[k] / year.outageGwh)} %</td>`).join('')}</tr></tbody></table></div>
    <p><b>Start with the timetable:</b> worth BDT ${num(w.bdtPerYear / 1e9, 1)} billion a year, ${num(w.ofDailyPlanPct)} % of the daily plan, if oil plants can give more. If not, wind alone is better.</p>
    <p><b>The daily plan</b> pays back in about <b>${num(money.movePaybackYears)} years</b> against doing nothing, on the same condition, before interest and payments to users, but not on top of a timetable. <span class="only-talk">Without AI the average is the same (${num(year.methods.week.peakCutMw)} MW). The AI pays off on unusual days and as the guard.</span></p>
    <details class="year-more extra"><summary>All rivals, costs and conditions</summary>
    <div class="scroll"><table class="year-ways"><thead><tr><td></td><th scope="col">Off each day's highest hour, average</th><th scope="col" class="extra">Days with a higher peak</th><th scope="col">Power cuts avoided*</th><th scope="col">If oil has no spare power</th></tr></thead><tbody>${row('Wind alone', 'wind')}${row('+ best simple rule', 'betterRule', 'extra')}${row('+ monthly timetable', 'timetable')}${row('+ careful timetable', 'carefulTable', 'extra')}${row('+ timetable, new plan on unusual days', 'mix', 'extra')}${row('+ our planner, no AI', 'week', 'extra')}${row('+ our normal plan', 'both', careful ? '' : 'is-plan')}${row('+ our careful plan', 'careful', careful ? 'is-plan' : '')}</tbody></table></div>
    <p><b>Power cuts*:</b> wind alone avoids ${num(year.methods.wind.outageAvoidedPct)} %, with the timetable or our plan ${num(year.methods.both.outageAvoidedPct)} %, if oil plants can give a little more. If they cannot, both help less than wind alone (${num(100 * year.noSpareOilGwh.timetable / year.outageGwh)} to ${num(100 * year.noSpareOilGwh.both / year.outageGwh)} %). The careful plan then does hardly any harm (${num(year.noSpareOilGwh.careful)} against ${num(year.noSpareOilGwh.wind)} GWh with wind alone), but on ${num(year.carefulPlan.idleDays)} of ${num(year.days)} days it moves nothing.</p>
    <p class="small">* Part of the power cuts of these days. The careful plan adds nothing in hours that had cuts the day before. A timetable cannot do that: it does not know yesterday.</p>
    <p>The daily plan adds only BDT ${num(w.dailyPlanAddsBdtPerYear / 1e9, 2)} billion a year to the timetable, less than the BDT ${num(money.moveRunBdtPerYear / 1e9, 1)} billion it costs to run. So it is for days when oil is short, an hour is closed or the AI expects something unusual. If a new plan goes out only on the ${num(w.mixDays)} unusual days, ${num(year.methods.mix.peakCutMw)} MW come off. The best simple rule takes off ${num(year.methods.betterRule.peakCutMw)} MW; our planner without AI ${num(year.methods.week.peakCutMw)}, with a plain formula ${num(year.plainFormula.peakCutMw)}.</p>
    <p>Fuel: BDT ${num(year.methods.wind.fuelSavedBdt / 1e9, 1)} billion less with wind, ${num(year.methods.both.fuelSavedBdt / 1e9, 1)} with our plan. Set-up costs BDT ${num(money.moveSetupBdt / 1e9)} billion. The careful plan pays back in ${num(year.carefulPlan.paybackYears)} years. The wind farms themselves would cost BDT ${num(money.windBuildBdt / 1e9)} billion: about ${num(money.windPaybackYears)} years.</p>
    <p>CO₂: wind alone saves ${num(1000 * Math.round(year.methods.wind.co2AvoidedT / 1000))} tonnes. Our plan leaves ${num(1000 * Math.round(year.methods.both.co2AvoidedT / 1000))}, because more people get power.</p>
    <p>The one highest hour of the year: ${num(year.highestHourMw.before)} MW, with wind ${num(year.highestHourMw.wind)}, with wind and plan <b>${num(year.highestHourMw.both)} MW</b>.</p>
    <p>Without new wind: <b>${num(p.peakCutMw)} MW</b> off the highest hour, a timetable ${num(t.peakCutMw)}, the fixed rule ${num(r.peakCutMw)}. There the set-up pays back in about ${num(e.paybackYears)} years, before payments to users. The best simple rule (not 5 pm to 1 am, use 2 am to 10 am) was chosen afterwards, with the year known. "No AI" means that the planner expects the average of the last 7 days.</p></details></div>`;
}

/** This one day, under its own chart. Its value is the main result, so it stands out. */
export function dayResult(plan) {
  const s = plan.savings, w = s.wind, t = s.total || s, fuel = t.fuelSavedBdt, co2 = t.co2AvoidedT;
  const tiles = [
    tile(`${num(Math.max(0, t.outageAvoidedMwh))} MWh`, s.outageMwh > 1 ? `less electricity cut off, of ${num(s.outageMwh)}` : 'no power cuts to avoid', t.outageAvoidedMwh > 1 ? 'is-good' : ''),
    tile(`${num(t.peakCutMw)} MW`, 'off the highest hour for power plants', t.peakCutMw > 0 ? 'is-good' : ''),
    tile(bdt(Math.abs(fuel)), fuel >= 0 ? 'less spent on fuel' : 'more spent on fuel, as more people get power', fuel > 0 ? 'is-good' : ''),
  ];
  return `<div class="day-result"><div class="worth${t.valueBdt > 0 ? ' is-main' : ''}"><b>${bdt(t.valueBdt)}</b><span>${t.valueBdt > 0 ? 'is what this one day would be worth' : 'would be gained on this one day'}. <small>Each kWh no longer cut off counts at the price of oil power.${t.outageAvoidedMwh > 0.5 * s.outageMwh && w && s.outageMwh > 1 ? ' Much better than most days.' : ''}</small></span></div>
    <div class="tiles is-day extra">${tiles.join('')}</div>
    ${w && s.outageMwh > 1 ? `<h4>Power cuts of this day: who ends them?</h4>${shares(w.outageAvoidedMwh, s.planAdds.outageAvoidedMwh, s.outageMwh)}` : ''}
    <p class="small extra">CO₂: ${num(Math.abs(co2))} tonnes ${co2 >= 0 ? 'less' : 'more'}${co2 < 0 ? ', because coal and gas fill the new hours' : ''}. Plan ID <code>${esc(plan.planId)}</code>: the same inputs always give the same ID.</p></div>`;
}

function savingsPanel(plan, facts) {
  return `<div class="side">${yearStrip(facts, facts.year, plan.limits.careful)}
    <div class="msg"><h4>The message people would get</h4><div class="seg" role="group" aria-label="Language"><button type="button" data-lang="bn" aria-pressed="true">বাংলা</button><button type="button" data-lang="en" aria-pressed="false">English</button></div><p data-msg></p><small>Preview only. Aeolus AI does not send messages or control equipment.</small></div>
    <p class="take"><button type="button" class="b" data-take="csv">Save as a table (CSV)</button> <button type="button" class="b" data-take="event">Save for a utility's system (OpenADR 3 shape)</button></p></div>`;
}

/** Who ended the power cuts: the new wind, the moved use, or nobody yet. */
function shares(wind, moved, cut) {
  const w = Math.min(cut, Math.max(0, wind)), m = Math.min(cut - w, Math.max(0, moved)), rest = cut - w - m, pct = v => (100 * v / cut).toFixed(1);
  return `<div class="split"><div class="split-bar" aria-hidden="true"><i class="w" style="width:${pct(w)}%"></i><i class="m" style="width:${pct(m)}%"></i></div>
    <p><span class="w">New wind ${num(w)} MWh</span> <span class="m">Our plan adds ${num(m)} MWh</span> <span class="r">Still cut off ${num(rest)} MWh</span></p></div>`;
}

/** Runs the nine safety tests on the server and says which were passed. */
export async function tryToBreak(button, day) {
  const says = button.nextElementSibling;
  button.disabled = true; says.textContent = 'Trying…';
  try {
    const d = await Api.get(`/demand/drills${day ? `?day=${day}` : ''}`);
    says.innerHTML = `<b>${d.passed} of ${d.drills.length} passed, just now, on the plan for ${dayName(d.day).replace(' 2026', '')}.</b> ${d.drills.map(r => `<i class="${r.ok ? 'is-ok' : 'is-bad'}" title="${esc(r.name)}: ${esc(r.got)}">${r.ok ? '✓' : '✗'}</i>`).join('')} <a href="#planner-safety">See each test</a>`;
  } catch (err) { says.textContent = err.message; }
  button.disabled = false;
}

export const SAID = { approved: 'Approved', rejected: 'Rejected', data_checked: 'Strange data checked', stopped: 'All plans stopped', started: 'Plans allowed again' };

/** Who decided what. Everybody can read it; only a signed-in operator gets the buttons. */
/** One line for the slide: did an operator approve the plan that is shown? */
export function stateLine(log, plan) {
  const mine = log.decisions.find(d => d.planId === plan.planId);
  if (log.stopped) return '<strong>An operator has stopped all plans.</strong>';
  return `${mine ? `<strong>${SAID[mine.decision]}</strong> by a test operator (our team), ${timeName(mine.at)}.${plan.isReplay ? ' Practice: this day is over.' : ''} Row ${num(mine.number)} of the log.` : `<strong>Not approved.</strong> Only a signed-in operator can approve it.${plan.isReplay ? ' This day is over, so it is practice.' : ''}`} ${log.unchanged ? (log.total ? 'Every decision is logged; the log is unchanged.' : 'Every decision will be logged; there is none yet.') : 'The log was changed. Do not trust it.'}`;
}

/** Beside that line, for a signed-in operator: the decision itself, so it also works on the slide. */
export function approveButton(log, plan, signedIn) {
  if (!signedIn || log.stopped || plan.needsPerson || log.decisions.find(d => d.planId === plan.planId)?.decision === 'approved') return '';
  return ' <button type="button" class="b is-main" data-decide="approved">Approve this plan</button>';
}

export function logBlock(log, plan, signedIn) {
  const mine = log.decisions.find(d => d.planId === plan.planId), last = log.decisions.slice(0, 4);
  const buttons = signedIn ? `<p class="take"><button type="button" class="b is-main" data-decide="approved" ${log.stopped || plan.needsPerson ? 'disabled' : ''}>Approve this plan</button> <button type="button" class="b" data-decide="rejected">Reject</button> <button type="button" class="b" data-decide="${log.stopped ? 'started' : 'stopped'}">${log.stopped ? 'Allow plans again' : 'Stop all plans'}</button></p>` : '<p class="small">Only a signed-in operator can approve, reject or stop. You can read what they decided.</p>';
  return `<h4>Decision log</h4><p>${log.stopped ? '<strong>An operator has stopped all plans.</strong>' : mine ? `This plan: <strong>${SAID[mine.decision].toLowerCase()}</strong>.` : 'Nobody has decided about this plan yet. Until then it is only a suggestion.'}</p>${buttons}
    ${last.length ? `<ul class="hours">${last.map(d => `<li>${timeName(d.at)}: ${SAID[d.decision]}${d.day ? `, ${dayName(d.day)}` : ''}${d.planId ? ` <code>${esc(d.planId)}</code>` : ''}, operator ${esc(d.operator)}</li>`).join('')}</ul>` : ''}
    <p class="small">${log.unchanged ? '✓ No row was changed since it was written.' : '✗ A row was changed. Do not trust this log.'} The database accepts new rows only. A test log for the simulation: nothing is switched.</p>`;
}

export async function saveFile(kind, body, id) {
  const got = await Api.post(`/demand/plan/${kind}`, body), link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([typeof got === 'string' ? got : JSON.stringify(got, null, 1)], { type: kind === 'csv' ? 'text/csv' : 'application/json' })); link.download = `aeolus-plan-${id}.${kind === 'csv' ? 'csv' : 'json'}`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The longest run of hours: a message must be short. The full list is in the plan step. */
export function longest(hours) {
  const runs = hours.filter(h => !hours.includes((h + 23) % 24)).map(h => { const run = [h]; while (hours.includes((run.at(-1) + 1) % 24) && run.length < 24) run.push((run.at(-1) + 1) % 24); return run; });
  return runs.sort((a, b) => b.length - a.length)[0] || hours;
}

export function message(plan, lang) {
  const lines = plan.loads.map(l => {
    const [less, more] = [advice(l).less, advice(l).more].map(longest), [bn, en] = NAMES[l.key];
    if (!less.length || !more.length) return '';
    return lang === 'bn' ? `${bn}: ${hourRanges(less, bnHour, 'থেকে')} কম, ${hourRanges(more, bnHour, 'থেকে')} বেশি` : `${en}: less ${hourRanges(less)}, more ${hourRanges(more)}`;
  }).filter(Boolean);
  return lines.length ? lines.map(t => `<span>${esc(t)}</span>`).join('') : '<span>–</span>';
}

const tableView = plan => `<details class="as-table"><summary>Show the numbers</summary><div class="scroll"><table><thead><tr><th>Hour</th>${plan.usage ? '<th>Demand</th>' : ''}<th>Forecast</th><th>Change</th><th>Oil plants</th><th>Cut off</th></tr></thead><tbody>${plan.forecast.map((v, h) => `<tr><td>${hourName(h)}</td>${plan.usage ? `<td>${num(plan.usage[h])}</td>` : ''}<td>${num(v)}</td><td>${plan.change[h] > 0 ? '+' : ''}${num(plan.change[h])}</td><td>${num(plan.oil[h])}</td><td>${num(plan.shed[h])}</td></tr>`).join('')}</tbody></table></div><p class="small">MW.${plan.usage ? '' : ' Oil plants and cuts are yesterday\'s.'}</p></details>`;

export async function mountDemo(el) {
  el.classList.add('demo');
  el.innerHTML = '<p class="wait">Loading the grid log…</p>';
  let a, days, facts;
  try {
    let year, sealed;
    [a, days, facts, year, sealed] = await Promise.all([Api.get('/demand/assumptions'), Api.get('/demand/days'), Api.get('/demand/backtest'), Api.get('/demand/wind-backtest'), Api.get('/demand/sealed').then(r => r.days).catch(() => [])]);
    facts = { ...facts, year, sealed };
  } catch (err) {
    el.innerHTML = `<p class="wait">The planner cannot be reached. ${esc(err.message)} <button type="button" class="b" data-retry>Try again</button></p>`;
    el.querySelector('[data-retry]').onclick = () => mountDemo(el);
    return;
  }
  const inputs = { windMw: MAX_WIND, maxAddedMw: 900, blockedHours: [], careful: false, ...Object.fromEntries(a.loads.map(l => [l.key, l.mw])) };
  let day = days.suggested.find(d => d.day === DEFAULT_DAY)?.day || days.days.at(-1), step = 'usage', plan = null, lang = 'bn', turn = 0, playing = 0, hour = null;
  const usable = new Set(days.days);

  el.innerHTML = `<div class="seg scale" role="group" aria-label="For whom"><button type="button" data-scale="" aria-pressed="true">The whole country</button><button type="button" data-scale="site" aria-pressed="false">One business</button></div>
    <div class="pick"><div class="seg" role="group" aria-label="Day"><button type="button" data-day="">Today, live</button>${days.suggested.map(d => `<button type="button" data-day="${d.day}" title="${esc(d.why)}">${dayName(d.day).replace(' 2026', '')}</button>`).join('')}</div>
      <label class="other">Other day <input type="date" min="${days.days[0]}" max="${days.days.at(-1)}"></label>
      <label class="size">New wind farms at sea <output>${num(inputs.windMw)} MW</output><input type="range" min="0" max="${MAX_WIND}" step="${FARM_MW}" value="${inputs.windMw}" data-wind></label></div>
    <p class="why" data-why></p>
    <div class="steps" role="tablist" aria-label="Steps">${STEPS.map(([k, name, sub], i) => `<button type="button" role="tab" data-step="${k}"><i>${i + 1}</i><b>${name}</b><span>${sub}</span></button>`).join('')}</div>
    <div class="stage" role="tabpanel" aria-live="polite"></div>
    <p class="small sim-note"><b>A simulation.</b> Aeolus AI only suggests. The government and its grid company decide. Nothing is sent or switched.</p>
    <div class="play"><button type="button" class="b is-main" data-play>Play the four steps</button><span class="small">Source: hourly log of Power Grid Bangladesh PLC</span></div>
    <div class="demo" data-meter></div>`;
  const stage = el.querySelector('.stage'), playBtn = el.querySelector('[data-play]');

  function draw() {
    for (const b of el.querySelectorAll('[data-step]')) { b.setAttribute('aria-selected', String(b.dataset.step === step)); b.tabIndex = b.dataset.step === step ? 0 : -1; }
    for (const b of el.querySelectorAll('[data-day]')) b.setAttribute('aria-pressed', String(b.dataset.day === day));
    const why = days.suggested.find(d => d.day === day)?.why;
    el.querySelector('[data-why]').textContent = plan ? `${dayName(plan.day)}${why ? `. ${why}` : ''}${plan.readAt ? `. Log read ${timeName(plan.readAt)}` : ''}${plan.weatherFrom === 'MET Norway' ? '. Weather from MET Norway (CC BY 4.0); wind at turbine height is estimated from wind at 10 m' : ''}` : '';
    if (!plan) return;
    const focus = stage.contains(document.activeElement) ? document.activeElement.dataset.in : null;
    const open = [...stage.querySelectorAll('details[open]')].map(d => d.className);
    const moved = step === 'plan' || step === 'savings';
    stage.innerHTML = `<div class="see"><h4 class="chart-title">${chartTitle(plan, step)}</h4>${legend(plan, step)}<div class="plot">${lineChart(plan, step)}</div>${moved ? changeBars(plan) : ''}
      ${step === 'plan' ? '' : '<div class="hour is-row" data-hour-panel></div>'}${step === 'savings' ? dayResult(plan) : ''}${stepText(plan, step, facts)}</div>${step === 'usage' ? farmPanel(inputs.windMw) : step === 'forecast' ? forecastPanel(plan, facts) : step === 'plan' ? planPanel(plan, inputs, a, facts) : savingsPanel(plan, facts)}${tableView(plan)}`;
    showHour();
    const map = stage.querySelector('[data-farms]');
    if (map) loadAtlas().then(d => map.isConnected && seaMap(map, d, { marks: d.order.slice(0, inputs.windMw / FARM_MW).map(i => ({ lat: d.lat[i], lon: d.lon[i] })), label: `Map of the sea of Bangladesh with ${inputs.windMw / FARM_MW} new wind farms.` })).catch(() => { map.innerHTML = '<p class="small">The map cannot be loaded right now.</p>'; });
    for (const d of stage.querySelectorAll('details')) if (open.includes(d.className)) d.open = true;
    if (focus) stage.querySelector(`[data-in="${focus}"]`)?.focus();
    const logAt = stage.querySelector('[data-log]');
    if (logAt) showLog(logAt);
    const msg = stage.querySelector('[data-msg]');
    if (msg) {
      msg.lang = lang; msg.innerHTML = message(plan, lang);
      stage.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    }
  }

  /** Writes the numbers of the chosen hour and marks it on every chart of the step. */
  function showHour() {
    const h = hour ?? firstHour(plan), svg = stage.querySelector('.lines.is-main'), lo = Number(svg.dataset.lo), hi = Number(svg.dataset.hi), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const line = svg.querySelector('.cross'); line.setAttribute('x1', x(h)); line.setAttribute('x2', x(h));
    svg.querySelector('.dots').innerHTML = linesOf(plan, step).filter(l => l.values[h] != null).map(l => `<circle class="${l.cls}" cx="${x(h)}" cy="${y(l.values[h]).toFixed(1)}" r="6"/>`).join('');
    for (const r of stage.querySelectorAll('.bars rect')) r.classList.toggle('is-now', Number(r.dataset.h) === h);
    const c = plan.change[h];
    stage.querySelector('[data-hour-panel]').innerHTML = hourPanel(h, hourRows(plan, step, h), step !== 'plan' ? '' : c < -5 ? `In this hour <strong>${num(-c)} MW</strong> of use waits. It comes back at a better hour.` : c > 5 ? `In this hour <strong>${num(c)} MW</strong> of moved use comes back.` : 'Nothing moves in this hour.');
    const who = stage.querySelector('[data-who]');
    if (who) who.innerHTML = whoMoves(plan, h);
  }

  let log = null;
  async function showLog(at) {
    const show = () => { at.innerHTML = logBlock(log, plan, Api.signedIn); const line = stage.querySelector('[data-state]'); if (line) line.innerHTML = stateLine(log, plan) + approveButton(log, plan, Api.signedIn); };
    if (log) show();
    try {
      log = await Api.get('/demand/decisions', { auth: false });
      if (at.isConnected && plan) show();
    } catch { if (!log) at.innerHTML = '<p class="small">The decision log cannot be read right now.</p>'; }
  }
  async function decide(button) {
    const decision = button.dataset.decide, about = !['stopped', 'started'].includes(decision);
    button.disabled = true;
    try {
      log = await Api.post('/demand/decisions', { decision, ...(about ? { plan: wanted() } : {}) });
      toast(SAID[decision] + '. Written to the log.');
      if (decision === 'data_checked') await load(); else draw();
    } catch (err) { button.disabled = false; toast(err.message); }
  }

  const wanted = () => ({ ...(day ? { day } : {}), ...inputs });
  async function load() {
    const mine = ++turn;
    stage.classList.add('is-busy');
    try {
      const got = await Api.post('/demand/plan', wanted());
      if (mine !== turn) return;
      const kept = facts.sealed.find(r => r.day === got.day && r.unchanged && r.beforeTheDay);
      plan = kept && !got.usage ? { ...got, sealed: kept.forecast } : got; draw();
    } catch (err) {
      if (mine !== turn) return;
      plan = null; draw();
      stage.innerHTML = `<p class="wait">${esc(err.message)}</p>`;
    } finally {
      if (mine === turn) stage.classList.remove('is-busy');
    }
  }

  const stop = () => { clearInterval(playing); playing = 0; playBtn.textContent = 'Play the four steps'; };
  playBtn.onclick = () => {
    if (playing) return stop();
    step = 'usage'; draw(); playBtn.textContent = 'Stop';
    playing = setInterval(() => {
      const next = STEPS[STEPS.findIndex(s => s[0] === step) + 1];
      if (!next || !el.isConnected) return stop();
      step = next[0]; draw();
      if (step === 'savings') stop();
    }, 5000);
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.scale != null) {
      stop(); el.classList.toggle('is-site', !!b.dataset.scale);
      for (const s of el.querySelectorAll('[data-scale]')) s.setAttribute('aria-pressed', String(s === b));
      const site = el.querySelector('[data-meter]');
      if (b.dataset.scale) site.childElementCount ? site.show(step) : mountMeter(site, step);
    }
    if (b.dataset.step) { stop(); step = b.dataset.step; draw(); }
    if (b.dataset.day != null) { stop(); day = b.dataset.day; el.querySelector('[type=date]').value = ''; load(); }
    if (b.dataset.turn && plan) { const by = Number(b.dataset.turn); hour = ((hour ?? firstHour(plan)) + by + 24) % 24; showHour(); stage.querySelector(`[data-turn="${by}"]`).focus(); }
    if (b.dataset.lang) { lang = b.dataset.lang; draw(); }
    if ('stop' in b.dataset) { stop(); inputs.maxAddedMw = inputs.maxAddedMw ? 0 : 900; load(); }
    if (b.dataset.hour) { const h = Number(b.dataset.hour), shut = inputs.blockedHours; inputs.blockedHours = shut.includes(h) ? shut.filter(v => v !== h) : [...shut, h]; load(); }
    if (b.dataset.careful != null) { stop(); inputs.careful = !!b.dataset.careful; load(); }
    if (b.dataset.decide) { stop(); decide(b); }
    if ('drills' in b.dataset) { stop(); tryToBreak(b, plan?.isReplay ? plan.day : ''); }
    if (b.dataset.take && plan) { b.disabled = true; saveFile(b.dataset.take, wanted(), plan.planId).catch(err => { b.textContent = err.message; }).finally(() => { b.disabled = false; }); }
  });
  el.querySelector('.steps').addEventListener('keydown', e => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault(); e.stopPropagation(); stop();
    step = STEPS[(STEPS.findIndex(s => s[0] === step) + move + 4) % 4][0]; draw();
    el.querySelector(`[data-step="${step}"]`).focus();
  });
  el.querySelector('[type=date]').addEventListener('change', e => {
    if (!e.target.value) return;
    if (!usable.has(e.target.value)) { turn++; plan = null; day = e.target.value; draw(); stage.innerHTML = '<p class="wait">The grid log has gaps on that day. Pick another one.</p>'; return; }
    stop(); day = e.target.value; load();
  });
  let slide;
  el.querySelector('[data-wind]').addEventListener('input', e => {
    inputs.windMw = Number(e.target.value);
    el.querySelector('.size output').textContent = `${num(inputs.windMw)} MW`;
    clearTimeout(slide); slide = setTimeout(load, 200);
  });
  stage.addEventListener('input', e => {
    const key = e.target.dataset?.in;
    if (!key) return;
    inputs[key] = Number(e.target.value);
    e.target.closest('label').querySelector('output').textContent = `${num(inputs[key])} MW`;
    clearTimeout(slide); slide = setTimeout(load, 250);
  });
  const point = e => {
    const svg = e.target.closest('.lines.is-main, .bars');
    if (!svg || !plan) return;
    const h = hourAt(e, svg, { W, L, R });
    if (h !== hour) { hour = h; showHour(); }
  };
  stage.addEventListener('pointermove', point);
  stage.addEventListener('pointerdown', point);
  await load();
}

