/** What the four steps of the Grid Planner Dashboard say. Pure functions: a plan goes in, HTML comes out. */
import { dayName, esc, hourName, hourRanges, num } from '../docs/util.js';
import { chartTitle, dayResult, firstHour, linesOf, sealedLine, whoMoves, yearStrip } from '../docs/demo.js';
import { aheadPanel } from '../docs/ahead.js';
import { ZONES, cutColour } from './map.js';

export const STEPS = [
  ['usage', 'Usage', 'What the country used', 'activity'],
  ['forecast', 'Forecast', 'What we expected, before the day', 'line-chart'],
  ['plan', 'Plan', 'Which use could move, and when', 'arrow-left-right'],
  ['savings', 'Savings', 'What it would have changed', 'piggy-bank'],
];
/** Sentences shared with /docs link to sections of that page. */
export const toDocs = html => html.replaceAll('href="#', 'target="_blank" rel="noopener" href="/docs#');

export const CHART = { W: 380, H: 206, L: 30, R: 8, T: 18, B: 20 };
const { W, H, L, R, T, B } = CHART;
export const x = h => L + h / 23 * (W - L - R);
const path = (values, y) => values.map((v, h) => (v == null ? '' : `${h && values[h - 1] != null ? 'L' : 'M'}${x(h).toFixed(1)},${y(v).toFixed(1)}`)).join('');
const area = (top, low, y) => `M${top.map((v, h) => `${x(h).toFixed(1)},${y(v).toFixed(1)}`).join('L')}L${low.map((v, h) => `${x(h).toFixed(1)},${y(v).toFixed(1)}`).reverse().join('L')}Z`;

/** The lowest and highest value of the axis, in whole thousands. */
export function axis(plan, step) {
  const all = [...linesOf(plan, step).flatMap(l => l.values), ...(step === 'usage' ? plan.usage ? plan.usage.map((v, h) => v - plan.shed[h]) : plan.yesterday || [] : []), ...(step === 'forecast' ? [...plan.forecastLow, ...plan.forecastHigh] : [])].filter(v => v != null);
  return [Math.floor(Math.min(...all) / 1000) * 1000, Math.ceil(Math.max(...all) / 1000) * 1000];
}

export function dayChart(plan, step) {
  const [lo, hi] = axis(plan, step), y = v => T + (hi - v) / (hi - lo) * (H - T - B), every = (hi - lo) / 1000 > 5 ? 2000 : 1000, base = plan.usage || plan.forecast, grid = [];
  for (let v = lo; v <= hi; v += every) grid.push(`<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 5}" y="${y(v) + 3.5}" text-anchor="end">${v / 1000}k</text>`);
  const lines = linesOf(plan, step), said = lines.map(l => `${l.name}: highest ${num(Math.max(...l.values.filter(v => v != null), 0))} megawatts`).join('. ');
  return `<svg class="day-chart" viewBox="0 0 ${W} ${H}" data-lo="${lo}" data-hi="${hi}" role="img" aria-label="${dayName(plan.day)}. ${esc(said)}.">
    <rect class="evening" x="${x(17)}" y="${T}" width="${x(22.5) - x(17)}" height="${H - T - B}"/><text x="${x(19.75)}" y="${T - 6}" text-anchor="middle">peak-price hours</text>${grid.join('')}
    ${[0, 6, 12, 18].map(h => `<text x="${x(h)}" y="${H - 5}" text-anchor="middle">${hourName(h)}</text>`).join('')}
    ${step === 'usage' && plan.usage ? `<path class="cut" d="${area(plan.usage, plan.usage.map((v, h) => v - plan.shed[h]), y)}"/>` : ''}
    ${step === 'usage' && !plan.usage && plan.yesterday ? `<path class="l-newest" d="${path(plan.yesterday, y)}"/>` : ''}
    ${step === 'forecast' ? `<path class="band" d="${area(plan.forecastHigh, plan.forecastLow, y)}"/>` : ''}
    ${step === 'plan' ? `<path class="shift" d="${area(base, base.map((v, h) => v + plan.change[h]), y)}"/>` : ''}
    ${lines.map(l => `<path class="${l.cls}" d="${path(l.values, y)}"/>`).join('')}<line class="cross" y1="${T}" y2="${H - B}"/><g class="dots"></g></svg>`;
}

export function key(plan, step) {
  const rows = linesOf(plan, step).map(l => [l.cls, l.name]);
  if (step === 'usage') rows.push(plan.usage ? ['cut', 'Never supplied: power cut'] : ['l-newest', 'Yesterday']);
  if (step === 'forecast') rows.push(['band', 'Usual error']);
  return `<p class="key">${rows.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}<small>MW. The scale does not start at 0</small></p>`;
}

/** Orange down: use waits. Blue up: it comes back. */
export function changeBars(plan) {
  const top = Math.max(100, ...plan.change.map(Math.abs)), slot = (W - L - R) / 23, mid = 32;
  if (!plan.change.some(v => Math.abs(v) > 5)) return '';
  return `<svg class="day-chart is-bars" viewBox="0 0 ${W} 64" role="img" aria-label="Moved use in each hour. Less: ${hourRanges(plan.change.flatMap((v, h) => (v < -5 ? [h] : [])))}. More: ${hourRanges(plan.change.flatMap((v, h) => (v > 5 ? [h] : [])))}."><text x="0" y="16">more</text><text x="0" y="54">less</text>
    ${plan.change.map((v, h) => { const len = Math.abs(v) / top * 28; return `<rect data-h="${h}" class="${v > 0 ? 'up' : 'down'}" x="${(x(h) - slot * 0.36).toFixed(1)}" width="${(slot * 0.72).toFixed(1)}" y="${(v > 0 ? mid - len : mid).toFixed(1)}" height="${Math.max(0.5, len).toFixed(1)}" rx="1.5"/>`; }).join('')}<line class="g" x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}"/></svg>`;
}

const metric = (k, v, unit, s, cls = '') => `<div class="metric ${cls}"><div class="k">${k}</div><div class="v">${v}<small>${unit}</small></div><div class="s">${s}</div></div>`;
const sum = v => v.reduce((a, b) => a + b, 0);

/** The three or four numbers at the top of a step. */
export function metrics(plan, step, facts) {
  const s = plan.savings, out = [];
  if (step === 'usage') {
    const v = plan.usage || plan.yesterday || plan.forecast, peak = v.indexOf(Math.max(...v)), day = plan.usage ? '' : ', yesterday';
    out.push(metric('Highest demand', num(v[peak]), 'MW', `at ${hourName(peak)}${day}`), metric('Never supplied', num(sum(plan.shed) / 1000, 1), 'GWh', plan.usage ? 'power cuts of this day' : 'power cuts of yesterday', sum(plan.shed) > 1 ? 'is-bad' : ''));
  }
  if (step === 'forecast') {
    out.push(plan.usage ? metric('Missed by', num(plan.forecastErrorPct, 1), '%', 'on this day', 'is-main') : metric('Expected peak', num(Math.max(...plan.forecast)), 'MW', `at ${hourName(plan.forecast.indexOf(Math.max(...plan.forecast)))}`, 'is-main'),
      metric('Usual miss', num(facts.forecastMapePct, 1), '%', 'all of 2026'), metric('Plain formula', num(facts.year.plainFormula.missPct, 1), '%', 'all of 2026'), metric('"Same as yesterday"', num(facts.yesterdayMapePct, 1), '%', 'all of 2026'));
  }
  if (step === 'plan' && plan.change.some(v => Math.abs(v) > 5)) {
    const long = sign => hourRanges(plan.change.flatMap((v, h) => (v * sign > 5 ? [h] : []))) || 'no hour';
    out.push(metric('Use less', long(-1), '', `up to ${num(Math.max(0, ...plan.change.map(v => -v)))} MW`, 'is-words is-down'), metric('Use more', long(1), '', `up to ${num(Math.max(0, ...plan.change))} MW`, 'is-words is-up'));
  }
  return out.length ? `<div class="metrics">${out.join('')}</div>` : '';
}

/** Power cuts are not shared equally. A press shows the zone on the map. */
export function zoneList(z) {
  const top = Math.max(...z.zones.map(v => v.cutOfOwnPct));
  return `<h4>Who was cut off most, at 9 pm</h4><ul class="zone-list">${[...z.zones].sort((a, b) => b.cutOfOwnPct - a.cutOfOwnPct).map(v => `<li><button type="button" data-zone="${esc(v.name)}"><b>${esc(ZONES[v.name]?.[0] || v.name)}</b><span><i style="width:${(v.cutOfOwnPct / top * 100).toFixed(0)}%;background:${cutColour(v.cutOfOwnPct)}"></i></span><output>${num(v.cutOfOwnPct, 1)} %</output></button></li>`).join('')}</ul><p class="note">Part of each zone's own use that was cut off. Average of ${num(z.days)} days, January to October 2026.</p>`;
}

function forecastMore(plan, facts) {
  const c = plan.dataCheck, u = facts.year.unusualDays;
  return `${plan.usage ? `<p>The AI saw only the days before and the weather forecast. On the ${num(u.days)} days with the biggest expected change it missed by <strong>${num(u.missPct, 1)} %</strong>, the plain formula by ${num(u.formulaMissPct, 1)} %.</p>` : sealedLine(facts.sealed?.find(r => r.day === plan.day))}
    ${plan.windMw > 0 ? `<h4>Power from the new wind farms</h4>${windChart(plan)}` : ''}
    <h4>Can we trust yesterday's data?</h4><p class="trust ${c.ok ? 'is-ok' : 'is-held'}">${c.ok ? `Yes. ${esc(c.why)}, meters against our forecast.${plan.openHours ? ` The last ${num(plan.openHours)} hours are not published yet; the AI filled them in.` : ''}` : `Not yet. ${esc(c.why)}. A person must check it before the plan is given out.`}</p>${aheadPanel(facts.ahead)}`;
}

function windChart(plan) {
  const h = 92, y = v => 10 + (1 - v / plan.windMw) * (h - 30);
  return `<svg class="day-chart is-wind" viewBox="0 0 ${W} ${h}" role="img" aria-label="Highest forecast ${num(Math.max(...plan.seaForecast))} megawatts.">${[0, plan.windMw].map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 5}" y="${y(v) + 3.5}" text-anchor="end">${num(v)}</text>`).join('')}${[0, 6, 12, 18].map(i => `<text x="${x(i)}" y="${h - 4}" text-anchor="middle">${hourName(i)}</text>`).join('')}
    ${plan.seaReal ? `<path class="l-wind" d="${path(plan.seaReal, y)}"/>` : ''}<path class="l-forecast" d="${path(plan.seaForecast, y)}"/><line class="cross" y1="10" y2="${h - 20}"/></svg><p class="key"><span><i class="l-forecast"></i>Forecast, the day before</span>${plan.seaReal ? '<span><i class="l-wind"></i>From the wind of the day</span>' : ''}</p>`;
}

function planMore(plan, facts) {
  const idle = plan.limits.careful && plan.limits.maxAddedMw ? 'Nothing would move. Power was cut almost all day yesterday, and the careful plan adds nothing in such hours.' : 'Nothing would move.';
  return `${plan.change.some(v => v) ? '<h4>Who would change in this hour</h4><div data-who></div>' : `<p>${idle}</p>`}
    ${plan.addedInCutHoursMw ? `<p class="trust is-held"><b>Look first.</b> Up to ${num(plan.addedInCutHoursMw)} MW go into hours that had power cuts the day before. No spare oil power? Choose the careful plan.</p>` : ''}
    <details class="fold"><summary>${num(plan.checks.length)} safety checks, all passed</summary><ul class="checks">${plan.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="note">On the real days the peak still rose on ${num(facts.year.methods.both.worsePeakDays)} of ${num(facts.year.days)}.</p></details>
    <p class="tries"><button type="button" class="b" data-drills>Try to break it</button> <span role="status">Nine safety tests on this day, live on our server</span></p><div data-log></div>`;
}

const savingsMore = () => `<div class="msg"><h4>The message people would get</h4><div class="seg" role="group" aria-label="Language"><button type="button" data-lang="bn">বাংলা</button><button type="button" data-lang="en">English</button></div><p data-msg></p><p class="note">A preview. Aeolus AI sends no messages and controls nothing.</p></div>
    <p class="take"><button type="button" class="b" data-take="csv">Save as a table</button><button type="button" class="b" data-take="event" title="OpenADR 3 shape">Save for a utility's system</button></p>`;

/** The page of the docs is white, so it says "black"; here the demand is a solid line. */
const title = (plan, step) => (step === 'forecast' && plan.usage ? 'Dashed is what we expected, solid is what happened. The closer, the better' : chartTitle(plan, step));

/** One step, from its title to its last button. */
export function stepView(plan, step, facts) {
  const at = STEPS.findIndex(s => s[0] === step), [, name, sub] = STEPS[at];
  return toDocs(`<header class="step-h"><small>Step ${at + 1} of 4</small><h2>${name}</h2><p>${sub}</p></header>${metrics(plan, step, facts)}${step === 'savings' ? dayResult(plan) : ''}
    <h4>${title(plan, step)}</h4>${dayChart(plan, step)}${key(plan, step)}${step === 'plan' || step === 'savings' ? changeBars(plan) : ''}<div class="hour" data-hour-panel></div>
    ${step === 'usage' ? zoneList(facts.year.zones) : step === 'forecast' ? forecastMore(plan, facts) : step === 'plan' ? planMore(plan, facts) : savingsMore()}
    <p class="note is-last">${plan.usage || step === 'usage' || step === 'forecast' ? '' : 'An estimate, if the power plants run like yesterday. '}A simulation. Aeolus AI only suggests; the government and its grid company decide.</p>`);
}

export const yearView = (plan, facts) => toDocs(`<header class="step-h"><small>All days</small><h2>The whole year</h2><p>One day proves little, so we replayed ${num(facts.year.days)} days</p></header>${yearStrip(facts, facts.year, !!plan?.limits.careful)}`);

/** What an hour means on the map: a sentence, a colour for the country and how strongly it is coloured. */
export function hourOnMap(plan, step, h) {
  const real = (plan.usage || plan.usageSoFar || [])[h], base = plan.usage ? plan.usage[h] : plan.forecast[h], sea = (plan.seaReal || plan.seaForecast)[h], c = plan.change[h], power = plan.windMw > 0 ? sea / plan.windMw : 0;
  const wind = plan.windMw > 0 ? `New wind: ${num(sea)} MW, ${num(100 * power)} % of full power` : 'No new wind farms';
  const out = (big, text, colour = '#f06a6a', strength = 0, tone = '') => ({ big, text, wind, power, colour, strength, tone });
  if (step === 'usage') {
    if (!plan.usage) return out(real == null ? 'Not published yet' : `${num(real)} MW`, real == null ? 'The grid log runs a few hours late' : 'needed in this hour');
    const cut = plan.shed[h];
    return out(`${num(real)} MW needed`, cut > 1 ? `${num(cut)} MW of it cut off, nationwide` : 'No power cut in this hour', '#f0565b', cut > 1 ? 0.08 + 3 * cut / real : 0, cut > 1 ? 'is-bad' : 'is-good');
  }
  if (step === 'forecast') { const f = (plan.sealed || plan.forecast)[h]; return out(`${num(f)} MW expected`, real == null ? 'The real use is not known yet' : `Real: ${num(real)} MW. Missed by ${num(100 * Math.abs(real - f) / real, 1)} %`, '#f2a04e', 0.1); }
  if (step === 'plan') return Math.abs(c) <= 5 ? out('Nothing moves', 'in this hour') : c < 0 ? out(`${num(-c)} MW of use waits`, 'and comes back at a better hour', '#f2a04e', 0.08 + 0.34 * -c / 900, 'is-down') : out(`${num(c)} MW of use comes back`, 'in this better hour', '#6ea2ff', 0.08 + 0.34 * c / 900, 'is-up');
  const less = base - (base + c - (plan.windMw > 0 ? sea : 0));
  return out(`${num(base - less)} MW`, `left for power plants. ${Math.abs(less) <= 5 ? 'As much as before' : `That is ${num(Math.abs(less))} MW ${less > 0 ? 'less' : 'more'}`}`, less > 0 ? '#4fd39a' : '#f2a04e', Math.abs(less) <= 5 ? 0 : 0.06 + 2.6 * Math.abs(less) / base, less > 0 ? 'is-good' : '');
}

/** The 24 hours under the map: the main number of the step, from zero. In the plan step: what moves, up for more and down for less. */
export function hourBars(plan, step) {
  if (step === 'plan') {
    const most = Math.max(100, ...plan.change.map(Math.abs));
    return plan.change.map((v, h) => `<i data-h="${h}" class="is-change"><u class="${v < 0 ? 'down' : 'up'}" style="height:${(48 * Math.abs(v) / most).toFixed(1)}%;bottom:${(v < 0 ? 50 - 48 * -v / most : 50).toFixed(1)}%"></u></i>`).join('');
  }
  const lines = linesOf(plan, step), shown = step === 'usage' ? plan.usage || plan.yesterday || plan.forecast : lines.at(-1).values, before = plan.usage || plan.forecast, top = Math.max(...before, ...shown.filter(v => v != null));
  return Array.from({ length: 24 }, (_, h) => `<i data-h="${h}"><b style="height:${(100 * before[h] / top).toFixed(1)}%"></b><u style="height:${(100 * (shown[h] ?? 0) / top).toFixed(1)}%"></u>${step === 'usage' && plan.usage && plan.shed[h] > 1 ? `<s style="height:${(100 * plan.shed[h] / top).toFixed(1)}%;bottom:${(100 * (plan.usage[h] - plan.shed[h]) / top).toFixed(1)}%"></s>` : ''}</i>`).join('');
}
export { firstHour, whoMoves };
