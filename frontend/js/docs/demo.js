/** Usage -> forecast -> control -> savings on one day of Bangladesh's grid. */
import { Api, bdt, dayName, esc, hourName, hourRanges, num, timeName } from './util.js';

const STEPS = [
  ['usage', 'Usage', 'What the country used'],
  ['forecast', 'Forecast', 'What we expected, the evening before'],
  ['control', 'Control', 'Which use moves, and when'],
  ['savings', 'Savings', 'What it would have changed'],
];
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

/** The lines of the chosen step. The axis does not start at zero, and says so. */
export function lineChart(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step);
  const usage = plan.usage || plan.usageSoFar || [];
  const all = [...usage, ...plan.forecastLow, ...plan.forecastHigh, ...plan.planned].filter(v => v != null);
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
  return `<svg class="lines" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(said.join(' '))}">
    <rect class="evening" x="${x(17)}" y="${T}" width="${x(22.5) - x(17)}" height="${H - T - B}"/><text class="ev" x="${x(19.75)}" y="${H - B - 8}" text-anchor="middle">peak-price hours</text>
    ${grid.join('')}${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${hourName(h)}</text>`).join('')}
    ${at === 1 ? `<path class="band" d="${band}"/>` : ''}${shift}
    ${usage.length ? `<path class="l-usage" d="${path(usage, y)}"/>` : ''}
    ${at === 1 || (at >= 2 && !plan.usage) ? `<path class="l-forecast" d="${path(plan.forecast, y)}"/>` : ''}
    ${at >= 2 ? `<path class="l-plan" d="${path(after, y)}"/>` : ''}
    <line class="cross" y1="${T}" y2="${H - B}" hidden/></svg>`;
}

export function legend(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step), out = [];
  if (plan.usage || plan.usageSoFar) out.push(['l-usage', plan.usage ? 'Demand that day' : 'Demand so far today']);
  if (at === 1 || (at >= 2 && !plan.usage)) out.push(['l-forecast', 'Forecast']);
  if (at === 1) out.push(['band', 'Usual error']);
  if (at >= 2) out.push(['l-plan', 'With the plan']);
  return `<div class="legend">${out.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}<span class="unit">MW, scale does not start at 0</span></div>`;
}

function changeBars(plan) {
  const h = 116, mid = 52, top = Math.max(100, ...plan.change.map(Math.abs)), slot = (W - L - R) / 23;
  return `<svg class="bars" viewBox="0 0 ${W} ${h}" role="img" aria-label="Change per hour. Use less: ${esc(hourRanges(plan.change.flatMap((v, i) => (v < -5 ? [i] : []))))}. Use more: ${esc(hourRanges(plan.change.flatMap((v, i) => (v > 5 ? [i] : []))))}.">
    <text x="${L - 9}" y="16" text-anchor="end">more</text><text x="${L - 9}" y="${h - 14}" text-anchor="end">less</text>
    ${plan.change.map((v, i) => { const len = Math.abs(v) / top * 40; return `<rect class="${v > 0 ? 'up' : 'down'}" x="${(x(i) - slot * 0.36).toFixed(1)}" width="${(slot * 0.72).toFixed(1)}" y="${(v > 0 ? mid - len : mid).toFixed(1)}" height="${Math.max(0.5, len).toFixed(1)}" rx="3"><title>${hourName(i)}: ${v > 0 ? '+' : '−'}${num(Math.abs(v))} MW</title></rect>`; }).join('')}
    <line class="g is-zero" x1="${L - 8}" x2="${W - R}" y1="${mid}" y2="${mid}"/></svg>`;
}

const tile = (value, label, tone = '') => `<div class="tile ${tone}"><b>${value}</b><span>${label}</span></div>`;

function stepText(plan, step, facts) {
  const s = plan.savings;
  if (step === 'usage') {
    if (!plan.usage) return `<p>The grid operator's log shows the hours so far today. The rest of the day is still open.</p>`;
    const peak = plan.usage.indexOf(Math.max(...plan.usage));
    return `<p>Demand was highest at <strong>${hourName(peak)}</strong>: ${num(plan.usage[peak])} MW. ${s.outageMwh > 1 ? `<strong>${num(s.outageMwh / 1000, 1)} GWh</strong> of it was never supplied.` : 'There were no power cuts.'}</p>`;
  }
  if (step === 'forecast') {
    const peak = plan.forecast.indexOf(Math.max(...plan.forecast));
    return plan.usage
      ? `<p>The AI saw only the days before and the weather forecast. It missed by <strong>${num(plan.forecastErrorPct, 1)} %</strong> on average. Over all of 2026 it misses by ${num(facts.forecastMapePct, 1)} %; guessing "same as yesterday" misses by ${num(facts.yesterdayMapePct, 1)} %.</p>`
      : `<p>Expected peak today: <strong>${num(plan.forecast[peak])} MW at ${hourName(peak)}</strong>. Over 2026 this forecast missed by ${num(facts.forecastMapePct, 1)} % on average.</p>`;
  }
  if (step === 'control') return '';
  const when = plan.usage ? '' : ' if the power plants run like yesterday';
  return `<p>${plan.usage ? 'Scored on what the power plants really did that day.' : `An estimate${when}. The real score is known tomorrow.`}</p>`;
}

function controlPanel(plan, inputs, a) {
  const month = Number(plan.day.slice(5, 7));
  return `<div class="ctl side"><div><h4>How much can move?</h4>
    ${a.loads.map(l => {
    const off = l.months && !l.months.includes(month);
    return `<label class="slide${off ? ' is-off' : ''}"><span>${esc(l.name)}</span><output>${off ? 'not in season' : `${num(inputs[l.key])} MW`}</output>
      <input type="range" min="0" max="${l.max}" step="25" value="${inputs[l.key]}" data-in="${l.key}" ${off ? 'disabled' : ''}></label>`;
  }).join('')}
    <label class="slide"><span>New wind farms</span><output>${num(inputs.windMw)} MW</output><input type="range" min="0" max="2000" step="50" value="${inputs.windMw}" data-in="windMw"></label></div>
    <div><h4>What changes</h4><ul class="hours">${plan.loads.map(l => `<li><strong>${esc(l.name)}</strong> more ${hourRanges(advice(l).more) || '–'}; less ${hourRanges(advice(l).less) || '–'}</li>`).join('') || '<li>Nothing moves.</li>'}</ul>
    <h4>Grid checks</h4><ul class="checks">${plan.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div></div>`;
}

function savingsPanel(plan) {
  const s = plan.savings, w = s.wind, fuel = s.fuelSavedBdt;
  const tiles = [
    tile(`${num(s.peakCutMw)} MW`, s.peakCutMw >= 0 ? 'lower peak' : 'peak change', s.peakCutMw > 0 ? 'is-good' : ''),
    tile(`${num(Math.max(0, s.outageAvoidedMwh))} MWh`, s.outageMwh > 1 ? `less electricity cut off, of ${num(s.outageMwh)}` : 'no power cuts to avoid', s.outageAvoidedMwh > 1 ? 'is-good' : ''),
    tile(bdt(Math.abs(fuel)), fuel >= 0 ? 'less spent on fuel' : 'more spent on fuel, as more people get power', fuel > 0 ? 'is-good' : ''),
    tile(bdt(s.valueBdt), 'value of the day, with each kWh no longer cut off priced as oil power'),
  ];
  const co2 = s.co2AvoidedT + (w?.co2AvoidedT || 0);
  return `<div class="side"><div class="tiles">${tiles.join('')}</div>
    ${w ? `<p>New wind farms add <strong>${num(w.energyMwh)} MWh</strong>, worth ${bdt(w.valueBdt)}. ${num(Math.max(0, w.outageAvoidedMwh))} MWh of that ends power cuts.</p>` : ''}
    <p class="small">CO₂: ${num(Math.abs(co2))} tonnes ${co2 >= 0 ? 'less' : 'more'}${co2 < 0 ? ', because coal and gas fill the new hours' : ''}. Plan ID <code>${esc(plan.planId)}</code>: the same inputs always give the same ID.</p>
    <div class="msg"><h4>The message people would get</h4><div class="seg" role="group" aria-label="Language"><button type="button" data-lang="bn" aria-pressed="true">বাংলা</button><button type="button" data-lang="en" aria-pressed="false">English</button></div><p data-msg></p><small>Preview only. AEOLUS does not send messages or control equipment.</small></div></div>`;
}

/** The longest run of hours: a message must be short. The full list is in the control step. */
export function longest(hours) {
  const runs = hours.filter(h => !hours.includes((h + 23) % 24)).map(h => { const run = [h]; while (hours.includes((run.at(-1) + 1) % 24) && run.length < 24) run.push((run.at(-1) + 1) % 24); return run; });
  return runs.sort((a, b) => b.length - a.length)[0] || hours;
}

function message(plan, lang) {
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
    [a, days, facts] = await Promise.all([Api.get('/demand/assumptions'), Api.get('/demand/days'), Api.get('/demand/backtest')]);
  } catch (err) {
    el.innerHTML = `<p class="wait">The planner cannot be reached. ${esc(err.message)} <button type="button" class="b" data-retry>Try again</button></p>`;
    el.querySelector('[data-retry]').onclick = () => mountDemo(el);
    return;
  }
  const inputs = { windMw: 0, ...Object.fromEntries(a.loads.map(l => [l.key, l.mw])) };
  let day = days.suggested.find(d => d.day === '2026-10-12')?.day || days.days.at(-1), step = 'usage', plan = null, lang = 'bn', turn = 0, playing = 0;
  const usable = new Set(days.days);

  el.innerHTML = `<div class="pick"><div class="seg" role="group" aria-label="Day"><button type="button" data-day="">Today, live</button>${days.suggested.map(d => `<button type="button" data-day="${d.day}" title="${esc(d.why)}">${dayName(d.day).replace(' 2026', '')}</button>`).join('')}</div>
      <label>Other day <input type="date" min="${days.days[0]}" max="${days.days.at(-1)}"></label></div>
    <p class="why" data-why></p>
    <div class="steps" role="tablist" aria-label="Steps">${STEPS.map(([k, name, sub], i) => `<button type="button" role="tab" data-step="${k}"><i>${i + 1}</i><b>${name}</b><span>${sub}</span></button>`).join('')}</div>
    <div class="stage" role="tabpanel" aria-live="polite"></div>
    <div class="play"><button type="button" class="b is-main" data-play>Play the four steps</button><span class="small">Source: hourly log of Power Grid Bangladesh PLC</span></div>`;
  const stage = el.querySelector('.stage'), playBtn = el.querySelector('[data-play]');

  function draw() {
    for (const b of el.querySelectorAll('[data-step]')) { b.setAttribute('aria-selected', String(b.dataset.step === step)); b.tabIndex = b.dataset.step === step ? 0 : -1; }
    for (const b of el.querySelectorAll('[data-day]')) b.setAttribute('aria-pressed', String(b.dataset.day === day));
    const why = days.suggested.find(d => d.day === day)?.why;
    el.querySelector('[data-why]').textContent = plan ? `${dayName(plan.day)}${why ? `. ${why}` : ''}${plan.readAt ? `. Log read ${timeName(plan.readAt)}` : ''}` : '';
    if (!plan) return;
    const focus = stage.contains(document.activeElement) ? document.activeElement.dataset.in : null;
    const open = stage.querySelector('.as-table')?.open;
    stage.innerHTML = `<div class="see">${legend(plan, step)}<div class="plot">${lineChart(plan, step)}<div class="read" hidden></div></div>${step === 'control' || step === 'savings' ? changeBars(plan) : ''}
      ${stepText(plan, step, facts)}</div>${step === 'control' ? controlPanel(plan, inputs, a) : step === 'savings' ? savingsPanel(plan) : ''}${tableView(plan)}`;
    if (open) stage.querySelector('.as-table').open = true;
    if (focus) stage.querySelector(`[data-in="${focus}"]`)?.focus();
    const msg = stage.querySelector('[data-msg]');
    if (msg) {
      msg.lang = lang; msg.innerHTML = message(plan, lang);
      stage.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    }
  }

  async function load() {
    const mine = ++turn;
    stage.classList.add('is-busy');
    try {
      const got = await Api.post('/demand/plan', { ...(day ? { day } : {}), ...inputs });
      if (mine !== turn) return;
      plan = got; draw();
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
    if (b.dataset.step) { stop(); step = b.dataset.step; draw(); }
    if (b.dataset.day != null) { stop(); day = b.dataset.day; el.querySelector('[type=date]').value = ''; load(); }
    if (b.dataset.lang) { lang = b.dataset.lang; draw(); }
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
  stage.addEventListener('input', e => {
    const key = e.target.dataset?.in;
    if (!key) return;
    inputs[key] = Number(e.target.value);
    e.target.closest('label').querySelector('output').textContent = `${num(inputs[key])} MW`;
    clearTimeout(slide); slide = setTimeout(load, 250);
  });
  stage.addEventListener('pointermove', e => {
    const svg = e.target.closest('.lines');
    if (!svg || !plan) return;
    const box = svg.getBoundingClientRect(), h = Math.min(23, Math.max(0, Math.round(((e.clientX - box.left) / box.width * W - L) / (W - L - R) * 23)));
    const line = svg.querySelector('.cross'), read = stage.querySelector('.read'), u = (plan.usage || plan.usageSoFar || [])[h];
    line.removeAttribute('hidden'); line.setAttribute('x1', x(h)); line.setAttribute('x2', x(h));
    read.hidden = false; read.style.left = `${Math.min(82, Math.max(8, x(h) / W * 100))}%`;
    read.innerHTML = `<b>${hourName(h)}</b>${u != null ? `<span>Demand ${num(u)}</span>` : ''}${step !== 'usage' ? `<span>Forecast ${num(plan.forecast[h])}</span>` : ''}${step === 'control' || step === 'savings' ? `<span>Change ${plan.change[h] > 0 ? '+' : ''}${num(plan.change[h])}</span>` : ''}`;
  });
  stage.addEventListener('pointerleave', () => { stage.querySelector('.cross')?.setAttribute('hidden', ''); const r = stage.querySelector('.read'); if (r) r.hidden = true; });
  await load();
}

