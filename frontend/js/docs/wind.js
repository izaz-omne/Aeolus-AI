/** Wind visuals for /docs. Every number comes from the API: the page text never repeats one by hand. */
import { Api, bdt, esc, num } from './util.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RAMP = [[190, 208, 246], [120, 150, 228], [53, 87, 201], [28, 50, 130]];
const LABELS = ["Cox's Bazar", 'Chattogram', 'Hatiya', 'Kuakata', 'Mongla', 'Teknaf'];
const SHAPE = Math.cos(21.5 * Math.PI / 180);

let atlas;
export const loadAtlas = () => (atlas ||= Api.get('/site-design/atlas', { auth: false }).catch(err => { atlas = null; throw err; }));

/** Light to dark blue for 18 % to 24.5 % of full power. */
export function shade(cf, lo = 18, hi = 24.5) {
  const t = Math.min(0.999, Math.max(0, (cf - lo) / (hi - lo))) * (RAMP.length - 1), i = Math.floor(t);
  return `rgb(${RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * (t - i))).join(' ')})`;
}

/** For a dark slide: dark to bright blue over the same range. */
const glow = cf => { const t = Math.min(1, Math.max(0, (cf - 18) / 6.5)); return `rgb(${[[38, 128], [84, 214], [150, 255]].map(([a, b]) => Math.round(a + (b - a) * t)).join(' ')})`; };

/**
 * The sea of Bangladesh, one square per 5 km cell. Blue cells can be built on.
 * `marks`: [{ lat, lon, text, on }]. Numbered marks are buttons when `pick` is given.
 * `dark` turns the scale round for a dark slide. Returns `farms(cells)`, which paints those cells orange.
 */
export function seaMap(el, d, { marks = [], south = 20.3, north = 23.1, pick, label, dark = false }) {
  const west = 88.95, east = 92.75, half = d.step_deg / 2, W = 1000, scale = W / ((east - west) * SHAPE), H = Math.round((north - south) * scale);
  const X = lon => (lon - west) * SHAPE * scale, Y = lat => (north - lat) * scale;
  el.innerHTML = `<div class="sea" style="aspect-ratio:${W}/${H}"><canvas width="${W}" height="${H}" role="img" aria-label="${esc(label)}"></canvas>
    <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${LABELS.filter(n => d.places[n]).map(n => { const [la, lo] = d.places[n]; return `<circle class="town" cx="${X(lo)}" cy="${Y(la)}" r="5"/><text x="${X(lo) + (lo > 91.7 ? 12 : 0)}" y="${Y(la) + (lo > 91.7 ? 7 : -12)}" text-anchor="${lo > 91.7 ? 'start' : 'middle'}">${esc(n)}</text>`; }).join('')}</svg>
    ${marks.map((m, i) => `<${pick ? 'button type="button"' : 'i'} class="pin${m.on ? ' is-on' : ''}" data-i="${i}" style="left:${X(m.lon) / W * 100}%;top:${Y(m.lat) / H * 100}%"${pick ? ` aria-label="${esc(m.name)}" aria-pressed="${!!m.on}"` : ''}>${m.text || ''}</${pick ? 'button' : 'i'}>`).join('')}</div>`;
  const c = el.querySelector('canvas').getContext('2d'), size = d.step_deg * scale;
  const open = d.blocks.indexOf('open');
  const cell = (i, colour) => {
    if (d.lat[i] < south - half || d.lat[i] > north + half) return;
    c.fillStyle = colour;
    c.fillRect(X(d.lon[i] - half), Y(d.lat[i] + half), size * SHAPE + 0.6, size + 0.6);
  };
  const colour = i => (d.block[i] !== open ? (dark ? '#22314f' : '#e6eaf0') : dark ? glow(d.cf_pct[i]) : shade(d.cf_pct[i]));
  const base = () => d.lat.forEach((_, i) => cell(i, colour(i)));
  base();
  if (pick) el.querySelectorAll('.pin').forEach(b => { b.onclick = () => pick(Number(b.dataset.i)); });
  return { farms: cells => { base(); cells.forEach(i => cell(i, '#ffab2e')); } };
}
export const KEY = '<div class="legend sea-key"><span><i class="ramp"></i>Turbines can stand here. Darker means more energy.</span><span><i class="shut"></i>Ruled out</span></div>';

async function hero(el) {
  const d = await loadAtlas();
  const marks = d.order.slice(0, 10).map(i => ({ lat: d.lat[i], lon: d.lon[i] }));
  el.innerHTML = '<figure><div class="m"></div><figcaption>The sea of Bangladesh. Blue: turbines can stand here. Orange: the first 10 places Aeolus AI would build, 100 MW each.</figcaption></figure>';
  seaMap(el.querySelector('.m'), d, { marks, label: 'Map of the sea of Bangladesh with the ten best places for wind farms.' });
}

const bars = (title, rows, max = Math.max(...rows.map(r => r[1]))) => `<div>${title ? `<h4>${title}</h4>` : ''}${rows.map(([name, v, text, cls]) => `<p class="${cls}"><span>${name}</span><i style="width:${(v / max * 100).toFixed(1)}%"></i><b>${text}</b></p>`).join('')}</div>`;

function planReal(el, { live }) {
  const c = live.wind.check, p = c.plant;
  el.innerHTML = `<figure class="versus">${bars('Electricity in one year', [['Owner expected', p.expectedGwhPerYear, `${num(p.expectedGwhPerYear)} GWh`, 'is-rule'], ['Real output', c.measured.gwhPerYear, `${num(c.measured.gwhPerYear)} GWh`, 'is-hot']])}
    <figcaption>Cox's Bazar wind plant, ${p.capacityMw} MW. Expected: <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.source)}</a>. Made: our count from the national grid log, ${c.measured.days} days. A newspaper reports about the same, ${p.reportedCfPct} % of full power (<a href="${esc(p.reportedUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.reportedSource)}</a>).</figcaption></figure>`;
}

const steps = el => { el.innerHTML = '<ol class="flow"><li><b>Search</b><span>Check every 5 km of our sea</span></li><li><b>Energy</b><span>A careful number and an AI range</span></li><li><b>Money</b><span>The price it needs, in taka</span></li><li><b>Decision</b><span>Measure here, or walk away</span></li></ol>'; };

/** Real output against our range, on one scale. */
function check(el, { live }) {
  const small = el.clientWidth && el.clientWidth < 600; // a phone: fewer units across, so the text stays readable
  const c = live.wind.check, o = c.ours, W = small ? 560 : 1000, H = 250, max = 34, X = v => 20 + v / max * (W - 40);
  const tick = (v, y, text, cls, anchor = 'middle') => `<line class="${cls}" x1="${X(v)}" x2="${X(v)}" y1="${y}" y2="150"/><text class="${cls}" x="${X(v) + (anchor === 'end' ? -10 : anchor === 'start' ? 10 : 0)}" y="${y + 18}" text-anchor="${anchor}">${text}</text>`;
  el.innerHTML = `<figure><svg class="range" viewBox="0 ${small ? 14 : 46} ${W} ${small ? H - 24 : H - 66}" role="img" aria-label="The real plant makes ${c.realPct} percent of full power. Aeolus AI estimates ${o.lowPct} to ${o.highPct} percent. The owner expected ${c.expectedPct} percent.">
    <rect class="rail" x="${X(0)}" y="112" width="${X(max) - X(0)}" height="38" rx="4"/><rect class="ours" x="${X(o.lowPct)}" y="112" width="${X(o.highPct) - X(o.lowPct)}" height="38" rx="4"/><line class="mid" x1="${X(o.aiPct)}" x2="${X(o.aiPct)}" y1="100" y2="162"/><text class="mid" x="${X(o.aiPct)}" y="90" text-anchor="middle">${small ? 'Ours' : 'Aeolus AI'}: ${o.aiPct} %</text>
    ${tick(c.realPct, 62, `Real: ${c.realPct} %`, 'real', 'end')}${small ? tick(c.expectedPct, 26, `Owner: ${c.expectedPct} %`, 'plan', 'end') : tick(c.expectedPct, 62, `Owner: ${c.expectedPct} %`, 'plan', 'start')}
    ${[0, 10, 20, 30].map(v => `<text x="${X(v)}" y="184" text-anchor="middle">${v} %</text>`).join('')}<text x="${X(0)}" y="222">Share of full power, average over a year</text></svg>
    <figcaption>Blue band: the usual error of our AI, ${o.lowPct.toFixed(1)} to ${o.highPct.toFixed(1)} %. It is wide, and the owner's figure also fits at its top. Physics alone gives ${o.physicsPct} %. The AI learned from US wind farms and never saw this plant.</figcaption></figure>`;
}

function error(el, { live }) {
  const e = live.wind.error;
  el.innerHTML = `<figure class="versus">${bars('Average miss, in points of full power', [['Physics alone', e.physicsPoints, `${e.physicsPoints} points`, 'is-rule'], ['With our AI correction', e.aiPoints, `${e.aiPoints} points`, 'is-plan']])}<figcaption>${e.farms} real US wind farms with measured output. Each farm was left out in turn and then estimated.</figcaption></figure>`;
}

function build(el, { live }) {
  const plan = live.wind.area.plan;
  el.innerHTML = `<div class="bill"><label>Wind farms at sea <output></output><input type="range" min="0" max="${plan.length - 1}" step="1" value="${plan.length - 1}"></label><p class="answer"><b></b><span></span></p><small>Careful physics estimate in the build order of the Sea Atlas. It leaves out losses between turbines, cables and the grid.</small></div>`;
  const input = el.querySelector('input'), show = () => {
    const p = plan[input.value];
    el.querySelector('output').textContent = `${num(p.gw, p.gw < 1 ? 1 : 0)} GW`;
    el.querySelector('.answer b').textContent = `${num(p.gwh)} GWh a year`;
    el.querySelector('.answer span').textContent = `${num(p.gwh / live.wind.check.measured.gwhPerYear)} times the wind power made today`;
    input.setAttribute('aria-valuetext', `${p.gw} gigawatts`);
  };
  input.oninput = show; show();
}

function monthBars(values, unit, cls = 'plan', digits = 1) {
  const W = 760, H = 230, slot = W / 12, max = Math.max(...values), top = values.indexOf(max), low = values.indexOf(Math.min(...values));
  return `<svg class="cols" viewBox="0 0 ${W} ${H}" role="img" aria-label="Highest in ${LONG[top]}: ${num(max, digits)} ${unit}. Lowest in ${LONG[low]}: ${num(values[low], digits)} ${unit}.">${values.map((v, i) => { const h = v / max * (H - 66); return `<rect class="${cls}" x="${i * slot + 5}" width="${slot - 10}" y="${H - 28 - h}" height="${h}" rx="3"><title>${LONG[i]}: ${num(v, digits)} ${unit}</title></rect>${i === top || i === low ? `<text class="val" x="${i * slot + slot / 2}" y="${H - 36 - h}" text-anchor="middle">${num(v, digits)}</text>` : ''}<text x="${i * slot + slot / 2}" y="${H - 7}" text-anchor="middle">${MONTHS[i]}</text>`; }).join('')}</svg>`;
}

function months(el, { live }) {
  const zone = live.wind.area.zones.find(z => z.name === 'Eastern shelf'), real = live.wind.check.measured.monthMw;
  el.innerHTML = `<div class="pair"><figure><h4>Wind at sea near Cox's Bazar, m/s</h4>${monthBars(zone.month_ms, 'metres per second')}<figcaption>Average of 2000 to 2018, 100 m high, eastern shelf.</figcaption></figure><figure><h4>Real output of the Cox's Bazar plant, MW</h4>${monthBars(real, 'megawatts', 'hot', 0)}<figcaption>Average of each month in our copy of the grid log, December 2025 to December 2026.</figcaption></figure></div>`;
}

const table = (head, rows, wide = head.length > 4) => `<div class="scroll"><table${wide ? ' class="is-wide"' : ''}><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function zones(el, { live }) {
  const best = z => MONTHS[z.month_ms.indexOf(Math.max(...z.month_ms))];
  el.innerHTML = table(['Kind of sea', 'Wind', 'Energy', 'Depth', 'To the coast', 'Strongest month', 'Squares that can be built on'], live.wind.area.zones.map(z => [esc(z.name), `${z.wind_ms} m/s`, `${z.cf_pct} %`, `${num(z.depth_m)} m`, `${num(z.coast_km)} km`, best(z), `${num(z.open)} of ${num(z.cells)}`]));
}

function references(el, { live }) {
  const row = r => [esc(r.name) + (r.state === 'BD' ? '' : `, ${esc(r.state)}`), `${r.windMs.toFixed(2)} m/s`, `${r.physicsPct.toFixed(1)} %`, r.measuredPct == null ? 'Not measured' : `${r.measuredPct.toFixed(1)} %`];
  const all = live.wind.references, head = ['Place', 'Wind', 'Physics estimate', 'Really made'];
  el.innerHTML = `<h3>10 places in Bangladesh</h3>${table(head.slice(0, 3), all.filter(r => r.state === 'BD').map(r => row(r).slice(0, 3)))}<details class="more"><summary>30 US wind farms with measured output</summary>${table(head, all.filter(r => r.state !== 'BD').map(row))}</details>`;
}

const CASES = { base: 'Base case', 'capex -20%': 'Build cost 20 % lower', 'capex +20%': 'Build cost 20 % higher', 'tariff -20%': 'Sale price 20 % lower', 'tariff +20%': 'Sale price 20 % higher', 'discount rate -4 points': 'Interest 4 points lower', 'discount rate +4 points': 'Interest 4 points higher', 'combined downside (capex +20%, tariff -20%)': 'Both worse', 'combined upside (capex -20%, tariff +20%)': 'Both better' };
function cases(el, { live }) {
  const x = live.wind.example, pct = v => (v == null ? 'None' : `${v.toFixed(1)} %`), tk = v => (v / 1000).toFixed(1);
  el.innerHTML = table(['Case', 'Cost per unit, physics', 'Return, physics', 'Cost per unit, AI', 'Return, AI'], x.cases.map(c => [CASES[c.name] || esc(c.name), `BDT ${tk(c.physicsLcoe)}`, pct(c.physicsIrrPct), `BDT ${tk(c.aiLcoe)}`, pct(c.aiIrrPct)]));
}

function mcp(el, { live }) {
  el.innerHTML = table(['Address', 'Tools', 'Names'], live.mcp.servers.map(s => [`<code class="nowrap">${esc(s.path)}</code>`, s.tools.length, s.tools.map(t => `<code>${esc(t)}</code>`).join(' ')]), true);
}

// --- the live site finder ---------------------------------------------------------------
const STEPS = [['search', 'Search', 'Where can we build?'], ['energy', 'Energy', 'How much will it make?'], ['money', 'Money', 'What price does it need?'], ['decision', 'Decision', 'Spend money here?']];
const PRIORITY = [['balanced', 'Best balance'], ['energy', 'Most energy'], ['near_shore', 'Near the coast'], ['shallow', 'Shallow water'], ['fewer_cyclones', 'Fewer storms']];
const WHY = { 'deeper than 50 m': 'too deep', 'shallower than 5 m': 'too shallow', 'closer than 5 km to the coast': 'too close to the coast', 'within 10 km of the Indian or Myanmar sea border': 'near a sea border', 'next to the Sundarbans World Heritage forest': 'next to the Sundarbans' };

/** What the numbers mean for the next step. `price` is the sale price in BDT per unit. */
export function verdict(money, price) {
  if (money.physics.bdtPerKwh <= price) return ['good', 'Yes: measure the wind here', 'It pays even on the careful physics estimate.'];
  if (money.ai.bdtPerKwh <= price) return ['maybe', 'Maybe: measure before you build', 'It pays only if the wind is closer to the AI estimate. A year of measurement would tell.'];
  return ['bad', 'No: not at this price', 'It does not pay even on the hopeful AI estimate.'];
}

export async function siteFinder(el, { live }) {
  const plant = live.wind.check.plant, real = live.wind.check.measured.gwhPerYear;
  const ask = { targetMw: 100, priority: 'balanced', capexBdtPerMw: Math.round(plant.costMillionUsd * plant.bdtPerUsd / plant.capacityMw) * 1e6, tariffBdtPerMwh: Math.round(plant.tariffUsdPerKwh * plant.bdtPerUsd * 10) * 100 };
  const paid = { capex: ask.capexBdtPerMw / 1e6, price: ask.tariffBdtPerMwh / 1000 };
  let step = 'search', at = 0, got = null, turn = 0, timer = 0;
  el.innerHTML = `<div class="demo finder"><div class="pick"><label class="size">Plant size <output></output><input type="range" min="10" max="500" step="10" value="100" data-in="targetMw"></label><div class="seg" role="group" aria-label="What matters most">${PRIORITY.map(([k, n]) => `<button type="button" data-p="${k}" aria-pressed="${k === ask.priority}">${n}</button>`).join('')}</div></div>
    <div class="steps" role="tablist">${STEPS.map(([k, n, t], i) => `<button type="button" role="tab" data-s="${k}" aria-selected="${!i}"><i>${i + 1}</i><b>${n}</b><span>${t}</span></button>`).join('')}</div>
    <div class="stage"><div class="see"><div class="m"></div>${KEY}</div><div class="side" aria-live="polite"><p class="wait">Loading…</p></div></div></div>`;
  const d = await loadAtlas(), side = el.querySelector('.side'), map = el.querySelector('.m');
  const said = () => { el.querySelector('.size output').textContent = `${num(ask.targetMw)} MW`; };

  const cards = () => `<ol class="places">${got.places.map((p, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === at}"><i>${i + 1}</i><b>${esc(p.name)}</b><span>${num(p.yield.windMs, 1)} m/s wind, ${num(p.depthM)} m deep, ${num(p.coastKm)} km to the coast, ${num(p.cyclones)} strong storms since 1980</span></button></li>`).join('')}</ol>`;
  const panels = {
    search: () => `<p>Checked <strong>${num(got.searched)}</strong> places, each 5 km wide. <strong>${num(got.suitable)}</strong> can be built on. These three fit you best:</p>${cards()}<p class="small">Ruled out: ${Object.entries(got.excluded).map(([k, n]) => `${num(n)} ${WHY[k] || esc(k)}`).join(', ')}. Some have more than one reason.</p>`,
    energy: p => { const y = p.yield; return `<h4>${esc(p.name)}</h4><div class="tiles"><div class="tile"><b>${num(y.physicsMwh / 1000)} GWh</b><span>a year, careful physics: ${y.physicsPct} % of full power</span></div><div class="tile is-good"><b>${num(y.aiMwh / 1000)} GWh</b><span>a year, AI upper estimate: ${y.lowPct} to ${y.highPct} %</span></div></div><p>${num(p.turbines)} turbines of ${esc(p.turbine.split(',')[0])}. Even the careful number is <strong>${num(y.physicsMwh / 1000 / real, 1)} times</strong> what the Cox's Bazar plant makes today.</p>${p.monthMs ? `<h4>Wind by month, m/s</h4>${monthBars(p.monthMs, 'metres per second')}` : ''}`; },
    money: p => `<h4>${esc(p.name)}: ${bdt(p.costBdt)} to build</h4><div class="tiles"><div class="tile"><b>BDT ${num(p.money.physics.bdtPerKwh, 1)}</b><span>needed per unit (kWh), careful physics</span></div><div class="tile is-good"><b>BDT ${num(p.money.ai.bdtPerKwh, 1)}</b><span>needed per unit, AI upper estimate</span></div></div>
      <label class="slide"><span>Sale price per unit</span><output>BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}</output><input type="range" min="5" max="30" step="0.1" value="${ask.tariffBdtPerMwh / 1000}" data-in="price"></label>
      <label class="slide"><span>Build cost per MW</span><output>${bdt(ask.capexBdtPerMw)}</output><input type="range" min="120" max="700" step="1" value="${ask.capexBdtPerMw / 1e6}" data-in="capex"></label>
      <p class="small">Both start at what the Cox's Bazar plant on land was paid: BDT ${num(paid.price, 1)} per unit and BDT ${num(paid.capex)} million per MW (<a href="${esc(plant.url)}" target="_blank" rel="noopener noreferrer">${esc(plant.source)}</a>, at ${plant.bdtPerUsd} taka per dollar). Building at sea costs more, so move the second slider up.</p>`,
    decision: p => { const [tone, head, why] = verdict(p.money, ask.tariffBdtPerMwh / 1000); return `<div class="verdict is-${tone}"><h4>${head}</h4><p>${why}</p></div><p><strong>${esc(p.name)}</strong> needs BDT ${num(p.money.ai.bdtPerKwh, 1)} to ${num(p.money.physics.bdtPerKwh, 1)} per unit. The sale price is BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}.</p><h4>Before anyone builds</h4><ul class="todo-list"><li>Measure the wind for at least one year</li><li>Test the seabed; check ships, fishing and the grid connection</li><li>Ask for a sea price from a builder</li></ul><p><a class="b is-main" href="/dashboard">Open the full app</a></p>`; },
  };
  function show() {
    const p = got.places[at];
    seaMap(map, d, { marks: got.places.map((q, i) => ({ lat: q.lat, lon: q.lon, name: q.name, text: i + 1, on: i === at })), pick: i => { at = i; show(); }, label: `Map of the sea of Bangladesh. Best places: ${got.places.map(q => q.name).join('; ')}.` });
    side.innerHTML = panels[step](p);
    side.querySelectorAll('.places button').forEach(b => { b.onclick = () => { at = Number(b.dataset.i); show(); }; });
    side.querySelectorAll('input[data-in]').forEach(input => { input.oninput = () => {
      if (input.dataset.in === 'price') ask.tariffBdtPerMwh = Math.round(input.value * 1000); else ask.capexBdtPerMw = input.value * 1e6;
      input.previousElementSibling.textContent = input.dataset.in === 'price' ? `BDT ${num(input.value, 1)}` : bdt(input.value * 1e6);
      soon(input.dataset.in);
    }; });
  }
  async function run(focus) {
    const mine = ++turn;
    try {
      const next = await Api.post('/site-design/try', ask, { auth: false });
      if (mine !== turn) return;
      got = next; at = Math.min(at, got.places.length - 1); show();
      if (focus) side.querySelector(`[data-in=${focus}]`)?.focus();
    } catch (err) { if (mine === turn) side.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
  }
  const soon = focus => { clearTimeout(timer); timer = setTimeout(() => run(focus), 180); };
  el.querySelector('[data-in=targetMw]').oninput = e => { ask.targetMw = Number(e.target.value); said(); soon(); };
  el.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; ask.priority = b.dataset.p; at = 0; el.querySelectorAll('[data-p]').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); };
  el.querySelector('.steps').onclick = e => { const b = e.target.closest('[data-s]'); if (!b || !got) return; step = b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-selected', x === b)); show(); };
  said(); await run();
}

/** [name, label in the admin panel, draw, needs the live wind facts] */
export const WIND = [
  ['wind-hero', 'Map: the sea and the best 10 places', hero],
  ['wind-plan-real', "Chart: Cox's Bazar, expected against real", planReal, 'wind'],
  ['wind-steps', 'Four steps: search to decision', steps],
  ['wind-demo', 'Live demo: site finder', siteFinder, 'wind'],
  ['wind-check', 'Chart: our estimate against the real plant', check, 'wind'],
  ['wind-error', 'Chart: physics against the AI correction', error, 'wind'],
  ['wind-build', 'Slider: how much wind farms at sea could make', build, 'wind'],
  ['wind-months', 'Charts: wind and real output by month', months, 'wind'],
  ['wind-zones', 'Table: six kinds of sea', zones, 'wind'],
  ['wind-references', 'Table: 40 reference places', references, 'wind'],
  ['wind-cases', "Table: nine money cases for Cox's Bazar", cases, 'wind'],
  ['mcp', 'Live list of tools for AI assistants', mcp, 'mcp'],
];
