/** Wind visuals for /docs. Every number comes from the API: the page text never repeats one by hand. */
import { Api, esc, num } from './util.js';
import { AROUND, COUNTRY, RIVERS } from './bangladesh.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RAMP = [[190, 208, 246], [120, 150, 228], [53, 87, 201], [28, 50, 130]];
const LABELS = ["Cox's Bazar", 'Chattogram', 'Hatiya', 'Kuakata', 'Mongla', 'Teknaf'];
const INLAND = { Dhaka: [23.81, 90.41], Rajshahi: [24.37, 88.6], Khulna: [22.82, 89.55], Sylhet: [24.9, 91.87], Rangpur: [25.75, 89.25] };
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
 * Bangladesh and its sea, one square per 5 km cell. Blue cells can be built on.
 * `marks`: [{ lat, lon, text, on }]. Numbered marks are buttons when `pick` is given.
 * `tap(lat, lon)` is called when any other place on the map is pressed.
 * `dark` turns the scale round for a dark slide and draws the sea as a smooth glow. Returns `farms(cells)`, which paints those cells orange.
 */
export function seaMap(el, d, { marks = [], south = 20.3, north = 23.1, west = 88.95, east = 92.75, towns = LABELS, pick, tap, label, dark = false }) {
  const half = d.step_deg / 2, W = 1000, scale = W / ((east - west) * SHAPE), H = Math.round((north - south) * scale);
  const X = lon => (lon - west) * SHAPE * scale, Y = lat => (north - lat) * scale;
  const at = n => d.places[n] || INLAND[n], unit = scale / 100;
  el.innerHTML = `<div class="sea${dark ? ' is-dark' : ''}" style="aspect-ratio:${W}/${H}"><canvas width="${W}" height="${H}" role="img" aria-label="${esc(label)}"></canvas>
    <svg class="shore" viewBox="0 0 ${W} ${H}" aria-hidden="true"><g transform="translate(${X(86).toFixed(1)} ${Y(28).toFixed(1)}) scale(${(unit * SHAPE).toFixed(4)} ${unit.toFixed(4)})"><path class="around" d="${AROUND}"/><path class="country" d="${COUNTRY}"/><path class="river" d="${RIVERS}"/></g>${towns.filter(at).map(n => { const [la, lo] = at(n); return `<circle class="town${n === 'Dhaka' ? ' is-capital' : ''}" cx="${X(lo)}" cy="${Y(la)}" r="${n === 'Dhaka' ? 8 : 5}"/><text x="${X(lo) + (lo > 91.7 ? 12 : 0)}" y="${Y(la) + (lo > 91.7 ? 7 : -12)}" text-anchor="${lo > 91.7 ? 'start' : 'middle'}">${esc(n)}</text>`; }).join('')}</svg>
    ${marks.map((m, i) => `<${pick ? 'button type="button"' : 'i'} class="pin${m.on ? ' is-on' : ''}" data-i="${i}" style="left:${X(m.lon) / W * 100}%;top:${Y(m.lat) / H * 100}%"${pick ? ` aria-label="${esc(m.name)}" aria-pressed="${!!m.on}"` : ''}>${m.text || ''}</${pick ? 'button' : 'i'}>`).join('')}</div>`;
  const c = el.querySelector('canvas').getContext('2d'), size = d.step_deg * scale;
  const open = d.blocks.indexOf('open');
  const cell = (i, colour) => {
    if (d.lat[i] < south - half || d.lat[i] > north + half) return;
    c.fillStyle = colour;
    c.fillRect(X(d.lon[i] - half), Y(d.lat[i] + half), size * SHAPE + 0.6, size + 0.6);
  };
  // On a dark slide: one pixel per cell, enlarged smoothly, so the sea glows instead of showing squares.
  const soft = () => {
    const small = document.createElement('canvas'), cols = Math.round((east - west) / d.step_deg), rows = Math.round((north - south) / d.step_deg);
    small.width = cols; small.height = rows;
    const s = small.getContext('2d');
    d.lat.forEach((la, i) => { if (d.block[i] !== open) return; s.fillStyle = glow(d.cf_pct[i]); s.fillRect(Math.round((d.lon[i] - half - west) / d.step_deg), Math.round((north - la - half) / d.step_deg), 1, 1); });
    c.clearRect(0, 0, W, H); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, W, H);
  };
  const base = () => (dark ? soft() : d.lat.forEach((_, i) => cell(i, d.block[i] !== open ? '#e6eaf0' : shade(d.cf_pct[i]))));
  base();
  if (pick) el.querySelectorAll('.pin').forEach(b => { b.onclick = () => pick(Number(b.dataset.i)); });
  if (tap) { const sea = el.querySelector('.sea'); sea.classList.add('can-tap'); sea.onclick = e => { if (e.target.closest('.pin')) return; const b = sea.getBoundingClientRect(); tap(north - (e.clientY - b.top) / b.height * (north - south), west + (e.clientX - b.left) / b.width * (east - west)); }; }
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
    <figcaption>Blue band: the range of our AI. It held 8 of 10 US farms. Here it is ${o.lowPct.toFixed(1)} to ${o.highPct.toFixed(1)} %. It is wide, so the owner's figure fits in it too. Physics alone gives ${o.physicsPct} %. The AI learned from US wind farms and never saw this plant.</figcaption></figure>`;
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

export function monthBars(values, unit, cls = 'plan', digits = 1) {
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

// --- for the live demo in plant.js
/** What the numbers mean for the next step. `price` is the sale price in BDT per unit. */
export function verdict(money, price) {
  if (money.physics.bdtPerKwh <= price) return ['good', 'Yes: measure the wind here', 'It pays even on the careful physics estimate.'];
  if (money.ai.bdtPerKwh <= price) return ['maybe', 'Maybe: measure before you build', 'It pays only if the wind is closer to the AI estimate. A year of measurement would tell.'];
  return ['bad', 'No: not at this price', 'It does not pay even on the hopeful AI estimate. Better to know now than after a mast.'];
}

/** [name, label in the admin panel, draw, needs the live wind facts] */
/** Nine places where wind was really measured, against the wind source of the app. */
function masts(el, { live }) {
  if (!live.wind.masts) { el.innerHTML = '<p class="wait">The server is being renewed. Please load the page again in some minutes.</p>'; return; }
  const m = live.wind.masts, W = 860, row = 40, H = m.sites.length * row + 34, X = v => 190 + (v - 2) / 4 * (W - 270);
  el.innerHTML = `<figure><div class="legend keys"><span><i class="dot" style="--c:var(--ink)"></i>Measured</span><span><i class="dot" style="--c:var(--blue)"></i>Our wind source, ERA5</span><span>Average wind, metres per second</span></div><svg class="masts" viewBox="0 0 ${W} ${H}" role="img" aria-label="${m.sites.map(s => `${esc(s.name)}: measured ${num(s.measuredMs, 1)}, ERA5 ${num(s.era5Ms, 1)} metres per second`).join('. ')}.">${[2, 3, 4, 5, 6].map(v => `<line class="g" x1="${X(v)}" x2="${X(v)}" y1="6" y2="${H - 26}"/><text x="${X(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join('')}${[...m.sites].sort((a, b) => b.measuredMs - a.measuredMs).map((s, i) => { const y = 24 + i * row; return `<g><title>${esc(s.name)}: measured ${num(s.measuredMs, 2)}, ERA5 ${num(s.era5Ms, 2)}</title><text x="0" y="${y + 6}">${esc(s.name)}</text><line class="gap" x1="${X(s.era5Ms).toFixed(1)}" x2="${X(s.measuredMs).toFixed(1)}" y1="${y}" y2="${y}"/><circle class="era" cx="${X(s.era5Ms).toFixed(1)}" cy="${y}" r="7"/><circle cx="${X(s.measuredMs).toFixed(1)}" cy="${y}" r="7"/><text class="v" x="${W}" y="${y + 6}" text-anchor="end">${s.diffMs > 0 ? '+' : '−'}${num(Math.abs(s.diffMs), 1)}</text></g>`; }).join('')}</svg><figcaption>Measured on seven masts and at two sites with a sound radar, 2014 to 2017: <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">NREL, 2018</a>. About 80 m high; Chandpur 60 m. Same months for both. On the right: our source minus measured.</figcaption></figure>`;
}

export const WIND = [
  ['wind-hero', 'Map: the sea and the best 10 places', hero],
  ['wind-plan-real', "Chart: Cox's Bazar, expected against real", planReal, 'wind'],
  ['wind-steps', 'Four steps: search to decision', steps],
  ['wind-check', 'Chart: our estimate against the real plant', check, 'wind'],
  ['wind-masts', 'Chart: our wind source against nine measured sites', masts, 'wind'],
  ['wind-error', 'Chart: physics against the AI correction', error, 'wind'],
  ['wind-build', 'Slider: how much wind farms at sea could make', build, 'wind'],
  ['wind-months', 'Charts: wind and real output by month', months, 'wind'],
  ['wind-zones', 'Table: six kinds of sea', zones, 'wind'],
  ['wind-references', 'Table: 40 reference places', references, 'wind'],
  ['wind-cases', "Table: nine money cases for Cox's Bazar", cases, 'wind'],
  ['mcp', 'Live list of tools for AI assistants', mcp, 'mcp'],
];
