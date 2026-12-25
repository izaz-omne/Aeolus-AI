/**
 * The same planner for one site: a real meter, or the visitor's own file.
 * Usage -> forecast -> plan -> savings. The file is sent, read and forgotten. The owner decides.
 */
import { resolveApiBase } from '../api.js';
import { hourAt, hourPanel } from './hour.js';
import { Api, bdt, dayName, esc, hourName, hourRanges, num } from './util.js';

const STEPS = [
  ['usage', 'Usage', 'What the meter showed'],
  ['forecast', 'Forecast', 'What we expected, before the day'],
  ['plan', 'Plan', 'Which work could move, and when'],
  ['savings', 'Savings', 'What the owner would save'],
];
const DELHI = 'https://eta-publications.lbl.gov/sites/default/files/lbnl-6994e.pdf';
const W = 900, H = 330, L = 62, R = 14, T = 16, B = 30, MAX_FILE = 2_000_000;
const x = h => L + h / 23 * (W - L - R);
const path = (values, y) => values.map((v, h) => `${h ? 'L' : 'M'}${x(h).toFixed(1)},${y(v).toFixed(1)}`).join('');

/** A round step for the axis, so that 4 to 6 lines fit. */
export function gridStep(top) {
  const raw = top / 5, ten = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find(n => n * ten >= raw) * ten;
}

/** One day of the meter in kW. The axis starts at zero, so the bars and lines can be compared. */
export function meterChart(site, step) {
  const d = site.day, at = STEPS.findIndex(s => s[0] === step), every = gridStep(Math.max(d.limitKw, ...d.usage, ...d.forecast, ...d.after)), top = Math.ceil(Math.max(d.limitKw, ...d.usage, ...d.forecast, ...d.after) / every) * every;
  const y = v => T + (1 - v / top) * (H - T - B), lines = [];
  for (let v = 0; v <= top + 1e-9; v += every) lines.push(`<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 9}" y="${y(v) + 4.5}" text-anchor="end">${num(v)}</text>`);
  const said = `Power use on ${dayName(d.date)}. Highest ${num(Math.max(...d.usage))} kilowatts.${at >= 2 ? ` After the plan ${num(Math.max(...d.after))}.` : ''}`;
  return `<svg class="lines is-main" data-top="${top}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(said)}"><rect class="evening" x="${x(17)}" y="${T}" width="${x(22.5) - x(17)}" height="${H - T - B}"/><text class="ev" x="${x(19.75)}" y="${H - B - 8}" text-anchor="middle">high price</text>
    ${lines.join('')}${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${hourName(h)}</text>`).join('')}
    ${at >= 2 ? `<path class="shift" d="${path(d.usage, y)}${d.after.map((v, h) => [v, h]).reverse().map(([v, h]) => `L${x(h).toFixed(1)},${y(v).toFixed(1)}`).join('')}Z"/>` : ''}
    <path class="l-usage" d="${path(d.usage, y)}"/>${at === 1 ? `<path class="l-forecast" d="${path(d.forecast, y)}"/>` : ''}${at >= 2 ? `<path class="l-plan" d="${path(d.after, y)}"/><line class="limit" x1="${L}" x2="${W - R}" y1="${y(d.limitKw)}" y2="${y(d.limitKw)}"/>` : ''}<line class="cross" y1="${T}" y2="${H - B}"/><g class="dots"></g></svg>`;
}

const kw = v => num(v, Math.abs(v) < 10 ? 1 : 0);
const key = step => `<div class="legend"><span><i class="l-usage"></i>Meter that day</span>${step === 'forecast' ? '<span><i class="l-forecast"></i>Forecast</span>' : ''}${['plan', 'savings'].includes(step) ? '<span><i class="l-plan"></i>With the plan</span><span><i class="limit"></i>Own limit</span>' : ''}<span class="unit">kW</span></div>`;

const TITLE = { usage: 'How much electricity the site used in each hour', forecast: 'Orange is what we expected, black is what the meter showed. The closer, the better', plan: 'Blue is lower in the evening, because some work waits for a cheaper hour', savings: 'Blue is the day with the plan. The evening, when a unit costs most, is lower' };

/** The numbers of one hour, and what a unit costs then. */
export function meterRows(site, step, h) {
  const d = site.day, moved = d.after[h] - d.usage[h], digits = Math.max(...d.usage) < 100 ? 1 : 0, row = (cls, name, v, more) => ({ cls, name, text: num(v, digits), unit: 'kW', ...more });
  return [row('l-usage', 'Meter', d.usage[h]), ...(step === 'forecast' ? [row('l-forecast', 'Forecast', d.forecast[h]), row('', 'The forecast missed by', Math.abs(d.usage[h] - d.forecast[h]), { total: true })] : []),
    ...(step === 'plan' || step === 'savings' ? [row('', 'Moved work', moved, { text: `${moved > 0 ? '+' : moved < 0 ? '−' : ''}${num(Math.abs(moved), digits)}` }), row('l-plan', 'With the plan', d.after[h], { total: true })] : []),
    ...(step === 'forecast' ? [] : [{ name: 'Price of a unit', text: num(h >= 17 && h < 23 ? site.tariff.peak : site.tariff.offPeak, 2), unit: 'taka' }])];
}

/** Is it worth the price? The tool also says no. */
export function worth(s) {
  if (s.leftMonthBdt <= 0) return ['is-held', 'Not worth it.', 'It would save less than our price.'];
  if (s.leftMonthBdt < s.feeMonthBdt) return ['is-held', 'Hardly worth it.', `Only ${bdt(s.leftMonthBdt)} a month would be left after our price.`];
  return ['is-ok', 'Worth a try.', `${bdt(s.leftMonthBdt)} a month would be left after our price. It pays only if the staff time costs less than that.`];
}

export function panel(site, step, test, own) {
  const t = site.tariff, s = site.savings;
  if (step === 'usage') return `<div class="side"><h4>${esc(site.name)}</h4><p>It uses <strong>${kw(site.meanKw)} kW</strong> on average.${site.filledHours ? ` ${num(site.filledHours)} missing hours were filled in.` : ''} In Bangladesh this would cost about <strong>${bdt(s.billMonthBdt)}</strong> a month.</p>
    <p>From 5 pm to 11 pm a unit costs <strong>${num(t.peak, 2)}</strong> taka, in all other hours <strong>${num(t.offPeak, 2)}</strong> (${esc(t.name[0].toLowerCase() + t.name.slice(1))}). So work that can wait is worth moving.</p>${own}</div>`;
  if (step === 'forecast') {
    const most = Math.max(...site.forecasts.map(f => f.missPct)), least = Math.min(...site.forecasts.map(f => f.missPct));
    return `<div class="side"><h4>We test five forecasts on this site's own past</h4><ul class="misses">${site.forecasts.map(f => `<li class="${f.missPct === least ? 'is-best' : ''}"><span>${esc(f.name)}</span><i style="width:${(100 * f.missPct / most).toFixed(1)}%"></i><b>${num(f.missPct, 1)} %</b></li>`).join('')}</ul><p class="small">Average miss over ${num(site.days)} days. Each day the planner takes the way that missed least in the four weeks before.</p>
      <p>The AI learned from ${num(test.taught)} other businesses. On <strong>${num(test.unseen)} it had never seen</strong> it missed by <strong>${num(test.missPct.ai, 1)} %</strong>, the best simple way by ${num(Math.min(test.missPct.yesterday, test.missPct.week, test.missPct.fourWeeks, test.missPct.sevenDays), 1)} %. It was better than every simple way on ${num(test.aiBestOn)} of ${num(test.unseen)}.</p></div>`;
  }
  if (step === 'plan') {
    const n = site.next, hours = sign => hourRanges(n.change.flatMap((v, h) => (v * sign > least ? [h] : []))), least = 0.02 * Math.max(0.1, ...n.change.map(Math.abs));
    return `<div class="side"><h4>The plan for the next day, ${dayName(n.date)}</h4>${n.needsPerson ? `<p class="trust is-held">No plan yet. ${esc(n.warnings.join(' '))} Check the meter first.</p>` : hours(1) ? `<ul class="hours"><li><strong>Less</strong> ${hours(-1)}: up to ${kw(-Math.min(...n.change))} kW</li><li><strong>More</strong> ${hours(1)}: up to ${kw(Math.max(...n.change))} kW</li></ul>` : '<p>Nothing would move on that day.</p>'}
      <h4>Checked before it is shown</h4><ul class="checks">${site.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <p><strong>The owner decides.</strong> Aeolus AI switches no machine.</p><p class="take"><button type="button" class="b" data-msave>Save this plan as a table</button></p></div>`;
  }
  const [tone, short, long] = worth(s);
  return `<div class="side"><h4>${esc(site.name)}, at Bangladesh's prices</h4><div class="tiles"><div class="tile is-good"><b>${bdt(s.savedMonthBdt)}</b><span>saved a month, ${num(s.savedPct, 1)} % of the bill</span></div><div class="tile"><b>${bdt(s.feeMonthBdt)}</b><span>our price, an assumption: 49 dollars a month</span></div></div>
    <p class="trust ${tone}"><strong>${short}</strong> ${long}</p>
    <p>${s.paybackMonths && s.paybackMonths < 120 ? `By hand there is nothing to buy, but the staff's time is not counted here. With automatic switches (80 dollars per kW, as in Delhi) it is paid back in about <strong>${num(s.paybackMonths)} months</strong>.` : 'Automatic switches would not pay back here. It can only be done by hand.'} The plan would have pushed the site above its own limit on ${num(s.daysPushedAboveLimit)} of ${num(site.days)} days.</p>
    <p class="small">Can ${num(site.sharePct)} % really move? In Delhi 144 businesses were measured in 17 events: they used <a href="${DELHI}">10 % less</a> at the asked hours. The saving here is a replay of ${num(site.days)} real days, each planned only from the days before it. It is not measured.</p></div>`;
}

const table = site => `hour,forecast_kw,change_kw,planned_kw\n${site.next.forecast.map((v, h) => `${h},${v},${site.next.change[h]},${(v + site.next.change[h]).toFixed(1)}`).join('\n')}\n`;

export async function mountMeter(el, step = 'usage') {
  let site = null, turn = 0, wait, file = null, hour = 18;
  const ask = { example: 'business', sharePct: 10, tariff: 'industry', anyHour: false };
  let test;
  el.innerHTML = `<div class="pick"><div class="seg" role="group" aria-label="Site"><button type="button" data-site="business">A business, 350 kW</button><button type="button" data-site="steel">A small steel factory</button><button type="button" data-site="own">Your own meter</button></div>
      <label class="size">Evening use that can move <output>10 %</output><input type="range" min="0" max="50" step="5" value="10" data-share></label>
      <label class="other">Price group <select data-tariff><option value="industry">Factory</option><option value="office">Office or shop</option><option value="charging">Rickshaw charging</option><option value="pumps">Pumps</option></select></label>
      <label class="other"><input type="checkbox" data-any> May also run at night</label></div>
    <p class="why" data-about></p>
    <div class="steps" role="tablist" aria-label="Steps for one site">${STEPS.map(([k, name, sub], i) => `<button type="button" role="tab" data-mstep="${k}"><i>${i + 1}</i><b>${name}</b><span>${sub}</span></button>`).join('')}</div>
    <div class="stage" role="tabpanel" aria-live="polite"><p class="wait">Loading the meter…</p></div>
    <p class="small sim-note"><b>Real meters, simulated saving.</b> The owner decides about their own machines. Bills use Bangladesh's prices of June 2026, without the fixed monthly charge.</p>
    <div class="play"><span class="small">Meters: <a href="https://archive.ics.uci.edu/dataset/321/electricityloaddiagrams20112014">370 customers in Portugal</a> and <a href="https://archive.ics.uci.edu/dataset/851/steel+industry+energy+consumption">a steel factory in Korea</a>, open data (CC BY 4.0)</span></div>`;
  const stage = el.querySelector('.stage'), own = () => `<div class="own-file${ask.example === 'own' ? '' : ' extra'}"><h4>Your own meter</h4><p>A CSV file with a time and a value in each row, every 15, 30 or 60 minutes, at least 35 days. <a href="${resolveApiBase()}/demand/meter/example.csv" data-sample>Example file</a></p><p class="take"><label class="b">Choose a file<input type="file" accept=".csv,.txt,text/csv,text/plain" data-file class="unseen"></label> <label>Values are <select data-unit><option value="kwh">kWh per row</option><option value="kw">average kW</option></select></label></p><p class="small">We read it once and forget it. Nothing is stored.</p></div>`;

  const setUnit = () => { const unit = stage.querySelector('[data-unit]'); if (unit) unit.value = ask.unit || 'kwh'; };
  function press() { for (const b of el.querySelectorAll('[data-site]')) b.setAttribute('aria-pressed', String(b.dataset.site === ask.example)); }
  function draw() {
    for (const b of el.querySelectorAll('[data-mstep]')) { b.setAttribute('aria-selected', String(b.dataset.mstep === step)); b.tabIndex = b.dataset.mstep === step ? 0 : -1; }
    press();
    if (ask.example === 'own' && !file) { el.querySelector('[data-about]').textContent = ''; stage.innerHTML = `<div class="side">${own()}</div>`; setUnit(); return; }
    if (!site) return;
    el.querySelector('[data-about]').textContent = `${site.name}. ${num(site.days)} days tested. Shown: ${dayName(site.day.date)}`;
    stage.innerHTML = `<div class="see"><h4 class="chart-title">${TITLE[step]}</h4>${key(step)}<div class="plot">${meterChart(site, step)}</div><div class="hour is-row" data-hour-panel></div>${step === 'forecast' ? `<p>On this day the planner used: <strong>${esc(site.day.way)}</strong>.</p>` : step === 'plan' || step === 'savings' ? `<p>On this day it would have saved <strong>${bdt(site.day.savedBdt)}</strong> of ${bdt(site.day.billBdt)}.</p>` : ''}</div>${panel(site, step, test, own())}`;
    setUnit(); showHour();
  }
  function showHour() {
    const svg = stage.querySelector('.lines.is-main');
    if (!svg || !site) return;
    const d = site.day, y = v => T + (1 - v / Number(svg.dataset.top)) * (H - T - B), line = svg.querySelector('.cross');
    line.setAttribute('x1', x(hour)); line.setAttribute('x2', x(hour));
    svg.querySelector('.dots').innerHTML = [['l-usage', d.usage], ...(step === 'forecast' ? [['l-forecast', d.forecast]] : []), ...(step === 'plan' || step === 'savings' ? [['l-plan', d.after]] : [])].map(([cls, v]) => `<circle class="${cls}" cx="${x(hour)}" cy="${y(v[hour]).toFixed(1)}" r="6"/>`).join('');
    stage.querySelector('[data-hour-panel]').innerHTML = hourPanel(hour, meterRows(site, step, hour));
  }
  const point = e => { const svg = e.target.closest('.lines.is-main'); if (svg) { hour = hourAt(e, svg, { W, L, R }); showHour(); } e.stopPropagation(); };
  stage.addEventListener('pointermove', point); stage.addEventListener('pointerdown', point);
  async function load() {
    const mine = ++turn;
    if (ask.example === 'own' && !file) { site = null; draw(); return; }
    press(); stage.classList.add('is-busy');
    try {
      const { example, unit, ...rest } = ask;
      test ||= await Api.get('/demand/meter/test', { auth: false });
      const got = await Api.post('/demand/meter', example === 'own' ? { ...rest, unit: unit || 'kwh', text: file.text, name: file.name } : { ...rest, example });
      if (mine !== turn) return;
      site = got; draw();
    } catch (err) {
      if (mine !== turn) return;
      site = null; stage.innerHTML = `<div class="side"><p class="trust is-held">${esc(err.message)}</p>${ask.example === 'own' ? own() : ''}</div>`; el.querySelector('[data-about]').textContent = ''; setUnit();
    } finally { if (mine === turn) stage.classList.remove('is-busy'); }
  }
  el.addEventListener('click', e => {
    e.stopPropagation(); // the country view around this one has its own buttons
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.turn && site) { hour = (hour + Number(b.dataset.turn) + 24) % 24; showHour(); stage.querySelector(`[data-turn="${b.dataset.turn}"]`).focus(); }
    if (b.dataset.mstep) { step = b.dataset.mstep; draw(); }
    if (b.dataset.site) { ask.example = b.dataset.site; if (ask.example === 'own') step = 'usage'; load(); }
    if ('msave' in b.dataset && site) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([table(site)], { type: 'text/csv' })); a.download = `plan-${site.next.date}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  });
  el.addEventListener('keydown', e => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move || !e.target.closest('[role=tab]')) return;
    e.preventDefault(); e.stopPropagation();
    step = STEPS[(STEPS.findIndex(s => s[0] === step) + move + 4) % 4][0]; draw(); el.querySelector(`[data-mstep="${step}"]`).focus();
  });
  el.addEventListener('input', e => {
    e.stopPropagation();
    if (!('share' in e.target.dataset)) return;
    ask.sharePct = Number(e.target.value); el.querySelector('.size output').textContent = `${ask.sharePct} %`;
    clearTimeout(wait); wait = setTimeout(load, 250);
  });
  el.addEventListener('change', async e => {
    e.stopPropagation();
    const d = e.target.dataset;
    if ('tariff' in d) { ask.tariff = e.target.value; load(); }
    if ('any' in d) { ask.anyHour = e.target.checked; load(); }
    if ('unit' in d) { ask.unit = e.target.value; if (file) load(); }
    if ('file' in d && e.target.files[0]) {
      const f = e.target.files[0]; stage.querySelectorAll('.too-large').forEach(x => x.remove());
      if (f.size > MAX_FILE) { stage.insertAdjacentHTML('afterbegin', '<p class="trust is-held too-large">The file is too large. One year of values is enough.</p>'); e.target.value = ''; return; }
      file = { text: await f.text(), name: f.name.slice(0, 60) }; ask.example = 'own'; load();
    }
  });
  el.show = s => { step = s; draw(); };
  draw(); await load();
}
