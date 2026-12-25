/**
 * The animated figures of the pitch. Each one shows one idea as a picture; numbers come from the API.
 * Movement lives in css/pitch.css and starts when a slide gets the class `is-in`. Without movement
 * (print, or a visitor who asked for less motion) every figure stands in its final state.
 */
import { Api, esc, num } from './util.js';
import { loadAtlas, seaMap } from './wind.js';

/** Colour theme of each slide; `split` puts the figure beside the text, `beside` puts the main sentence beside the title. Slides made later in the admin panel take turns. */
const THEME = {
  background: 'sky split', problem: 'night beside', barriers: 'rose beside', solution: 'navy beside', 'why-now': 'dawn beside', demo: 'clear', 'site-to-grid': 'sea beside', planner: 'clear', market: 'royal split', 'business-model': 'leaf beside',
  traction: 'night beside', competition: 'sand beside', advantage: 'sea beside', 'go-to-market': 'sky beside', team: 'dawn', vision: 'royal split', thanks: 'navy beside',
};
export const themeOf = (id, i) => (THEME[id] || ['sky', 'sea', 'dawn', 'leaf', 'sand'][i % 5]).split(' ').map(x => (['split', 'beside'].includes(x) ? `is-${x}` : `th-${x}`)).join(' ');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const wait = s => `style="--d:${s.toFixed(2)}s"`;
export const range = n => [...Array(n).keys()];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that counts up when its slide appears. The final value is in the page from the start. */
export const count = (v, digits = 0) => `<b class="count" data-to="${v}" data-digits="${digits}">${num(v, digits)}</b>`;
export function countUp(root) {
  if (calm()) return;
  for (const el of root.querySelectorAll('.count')) {
    const to = Number(el.dataset.to), digits = Number(el.dataset.digits), start = performance.now(), run = (el.run = {});
    const tick = now => {
      if (el.run !== run) return;
      const t = Math.min(1, (now - start) / 1300);
      el.textContent = num(to * (1 - (1 - t) ** 3), digits);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => { if (el.run === run) { el.run = null; el.textContent = num(to, digits); } }, 1500); // also when frames stop
  }
}

const BLADE = 'M0 0C4.5 -9 3.5 -32 0 -46C-2.5 -32 -3.5 -9 0 0Z';
/** A wind turbine, foot at (x, y). */
export const mill = (x, y, s = 1, cls = '', d = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="mill ${cls}" ${wait(d)}><path d="M-3 0L-1.4 -80H1.4L3 0Z"/><g transform="translate(0 -80)"><g class="spin">${[0, 120, 240].map(r => `<path d="${BLADE}" transform="rotate(${r})"/>`).join('')}</g><circle r="3.4"/></g></g></g>`;

/** Whole numbers that add up to `total` and stay closest to the shares. */
export function shares(values, total) {
  const sum = values.reduce((a, b) => a + b, 0), exact = values.map(v => v / sum * total), out = exact.map(Math.floor);
  const order = range(values.length).sort((a, b) => (exact[b] - out[b]) - (exact[a] - out[a]));
  for (let i = 0; out.reduce((a, b) => a + b, 0) < total; i++) out[order[i]] += 1;
  return out;
}

// 1. Background: 1,000 units of electricity
function mix(el, { live }) {
  const p = live.grid.picture.perThousand;
  const kinds = [['Gas', p.gas, 'gas'], ['Coal', p.coal, 'coal'], ['Bought from abroad', p.imports, 'imports'], ['Oil', p.liquid, 'oil'], ['Sun and water', p.solar + p.hydro, 'sun'], ['Wind', p.wind, 'wind']];
  const parts = shares(kinds.map(k => k[1]), 1000);
  let n = 0;
  const dot = i => [Math.floor(i / 20) * 20 + 10, (i % 20) * 20 + 10];
  const groups = kinds.map(([, , cls], k) => {
    const from = n; n += parts[k];
    if (cls === 'wind') { const [x, y] = dot(from); return `<g class="fx-pop" ${wait(1.7)}><circle class="ring" cx="${x}" cy="${y}" r="13"/><circle class="f-wind" cx="${x}" cy="${y}" r="10"/><path class="lead-line" d="M${x} ${y + 14}V432H${x - 26}"/><text class="call" x="${x - 34}" y="441" text-anchor="end">This one dot is wind</text></g>`; }
    return `<g class="fx f-${cls}" ${wait(0.15 + k * 0.22)}>${range(parts[k]).map(i => { const [x, y] = dot(from + i); return `<circle cx="${x}" cy="${y}" r="7"/>`; }).join('')}</g>`;
  }).join('');
  el.innerHTML = `<figure><div><svg class="mix" viewBox="0 0 1000 456" role="img" aria-label="Of 1,000 units of electricity in 2026: ${kinds.map((k, i) => `${k[0]} ${parts[i]}`).join(', ')}.">${groups}</svg></div>
    <div class="legend keys">${kinds.map(([name, , cls], i) => `<span><i class="dot f-${cls}"></i>${name} <b>${cls === 'wind' ? 'less than 1' : num(parts[i])}</b></span>`).join('')}</div></figure>`;
}

// 2. Problem: a city of twelve houses, one window for each day
function city(el, { live }) {
  const cuts = live.grid.picture.cutGwh, c = live.wind.check;
  const foot = [26, 60, 14, 44, 76, 30, 52, 18, 66, 36, 58, 22];
  let day = 0;
  const houses = MONTHS.map((name, m) => {
    const days = new Date(Date.UTC(2026, m + 1, 0)).getUTCDate(), x = m * 100 + 8, top = 322 - 224 - foot[m];
    let dark = 0;
    const windows = range(days).map(i => {
      const v = cuts[day++], cls = v == null ? 'none' : v > 0 ? 'cut' : 'lit';
      if (v > 0) dark += 1;
      return `<rect class="w-${cls}" ${wait(0.5 + day * 0.007)} x="${x + 10 + (i % 4) * 17}" y="${top + 14 + Math.floor(i / 4) * 26}" width="12" height="17" rx="1.5"><title>${i + 1} ${name}: ${v == null ? 'no full log' : v > 0 ? `${num(v, 1)} GWh cut off` : 'no power cut'}</title></rect>`;
    }).join('');
    return `<g><path class="house" d="M${x} 322V${top}h${m % 3 === 1 ? '20v-14h24v14h40' : m % 3 === 2 ? '38v-20h4v20h42' : '84'}V322Z"/>${windows}<text x="${x + 42}" y="346" text-anchor="middle">${name}</text><text class="strong" x="${x + 42}" y="368" text-anchor="middle">${dark}</text></g>`;
  }).join('');
  const got = Math.round(10 * c.measured.gwhPerYear / c.plant.expectedGwhPerYear);
  el.innerHTML = `<figure><div class="wide-fig"><svg class="city" viewBox="0 0 1200 376" role="img" aria-label="One window for each day of 2026. Power was cut on ${live.grid.alone.cutDays} of ${live.grid.alone.days} days with a full log.">${houses}</svg></div><small class="swipe">Swipe sideways to see the whole year.</small>
    <div class="legend keys"><span><i class="sq w-lit"></i>A day without a power cut</span><span><i class="sq w-cut"></i>A day with power cuts, counted under each month</span></div></figure>
    <figure class="mills"><svg viewBox="0 0 640 116" role="img" aria-label="The Cox's Bazar plant makes ${num(c.measured.gwhPerYear)} of the ${num(c.plant.expectedGwhPerYear)} gigawatt hours a year that were expected.">${range(10).map(i => mill(36 + i * 63, 112, 0.84, i < got ? '' : 'ghost', 1.2 + i * 0.1)).join('')}</svg><figcaption>Cox's Bazar wind plant: ${num(c.plant.expectedGwhPerYear)} GWh a year <a href="${esc(c.plant.url)}" target="_blank" rel="noopener noreferrer">expected</a>, ${num(c.measured.gwhPerYear)} GWh real. That is about ${got} turbines of every 10.</figcaption></figure>`;
}

// 3. Solution: from the sea to the city, and the five steps
const STEP = {
  pin: '<path d="M24 5c-8 0-14 6-14 14 0 10 14 24 14 24s14-14 14-24c0-8-6-14-14-14Z"/><circle class="hole" cx="24" cy="19" r="5"/>',
  meter: '<path d="M8 42V24h8v18Zm12 0V8h8v34Zm12 0V17h8v25Z"/>',
  cloud: '<path d="M14 31a8 8 0 0 1 1-16 11 11 0 0 1 21 3 7 7 0 0 1-1 13Z"/><path class="stroke" d="M8 41h12m6 0h14"/>',
  hand: '<path class="stroke" d="M8 14h32M8 24h32M8 34h32"/><circle cx="17" cy="14" r="5"/><circle cx="31" cy="24" r="5"/><circle cx="20" cy="34" r="5"/>',
  bulb: '<path d="M24 5a13 13 0 0 0-7 24v5h14v-5a13 13 0 0 0-7-24Zm-6 32h12v5H18Z"/>',
};
function scene(el) {
  const pylon = (x, h = 128) => `<path class="wire" d="M${x - 15} 262L${x - 4} ${262 - h}h8L${x + 15} 262M${x - 24} ${280 - h}h48M${x - 19} ${298 - h}h38M${x - 9} 214L${x + 12} 240M${x + 9} 214L${x - 12} 240"/>`;
  const block = (x, w, h, d) => `<g class="fx" ${wait(d)}><rect class="wall" x="${x}" y="${262 - h}" width="${w}" height="${h}"/>${range(Math.floor((h - 10) / 20)).map(r => range(Math.floor((w - 6) / 15)).map(c => `<rect class="glow" ${wait(1.6 + ((r * 7 + c * 5 + x) % 11) * 0.12)} x="${x + 7 + c * 15}" y="${272 - h + r * 20}" width="8" height="11"/>`).join('')).join('')}</g>`;
  const line = 'M404 196C450 168 480 146 520 136C570 160 610 160 660 136C690 152 706 164 726 176';
  const out = 'M862 176C880 166 892 150 908 136C940 160 960 170 984 178';
  const steps = [['pin', 'Site', 'The best places in our sea'], ['meter', 'Usage', 'What the country uses, by hour'], ['cloud', 'Forecast', "Tomorrow's demand and wind"], ['hand', 'Control', 'Which use can wait, if the grid allows'], ['bulb', 'Savings', 'Fewer cuts, lower peak, less fuel']];
  el.innerHTML = `<figure><div class="wide-fig"><svg class="scene" viewBox="0 0 1200 310" role="img" aria-label="Wind farms at sea send power over lines to a control room, where a person decides, and on to the city.">
    ${mill(74, 262, 1.7, '', 0.1)}${mill(176, 270, 1.35, '', 0.25)}${mill(276, 258, 1.85, '', 0.4)}${mill(384, 268, 1.4, '', 0.55)}
    <clipPath id="sceneSea"><rect x="0" y="240" width="470" height="70"/></clipPath><g clip-path="url(#sceneSea)"><path class="sea-a" d="M-60 262${'q15 -9 30 0t30 0'.repeat(9)}V310H-60Z"/></g>
    <path class="ground" d="M470 262H1200V310H470Z"/>${pylon(520)}${pylon(660)}${pylon(908)}
    <path class="cable" d="${line}"/><path class="cable" d="${out}"/><path class="pulse" d="${line}"/><path class="pulse" d="${out}"/>
    <g class="fx" ${wait(0.9)}><rect class="room" x="726" y="156" width="136" height="106" rx="8"/><rect class="screen" x="740" y="170" width="70" height="44" rx="4"/><path class="curve" d="M746 204c10 0 12-22 24-22s12 16 22 16 8-10 12-12"/><circle class="person" cx="836" cy="194" r="10"/><path class="person" d="M818 246c0-24 6-34 18-34s18 10 18 34Z"/><text x="794" y="292" text-anchor="middle" class="on-ground">A person decides</text></g>
    ${block(984, 44, 94, 1)}${block(1034, 52, 140, 1.1)}${block(1092, 38, 74, 1.2)}${block(1136, 50, 112, 1.3)}<text x="1084" y="292" text-anchor="middle" class="on-ground">Homes, farms and factories</text><text x="236" y="296" text-anchor="middle" class="on-sea">Wind farms at sea</text></svg></div><small class="swipe">Swipe sideways to follow the power.</small>
    <ol class="stations">${steps.map(([icon, name, text], i) => `<li ${wait(i * 1.6)}><svg viewBox="0 0 48 48" aria-hidden="true">${STEP[icon]}</svg><b>${name}</b><span>${text}</span></li>`).join('')}</ol></figure>`;
}

// 4. Why now: three pictures
function now(el, { live }) {
  const f = live.grid.facts, peaks = live.grid.picture.monthPeakMw, W = 340, H = 190, lo = 10000, hi = 20000;
  const at = peaks.map((v, i) => [18 + i * 27.5, H - 30 - (v - lo) / (hi - lo) * (H - 60)]), top = peaks.indexOf(Math.max(...peaks));
  const coins = (n, x, cls, d) => range(n).map(i => `<g class="fx-drop" ${wait(d + i * 0.07)}><ellipse class="coin ${cls}" cx="${x}" cy="${160 - i * 9.4}" rx="38" ry="9"/></g>`).join('');
  const want = Math.round(f.windTargetMw / f.windTodayMw);
  el.innerHTML = `<div class="trio">
    <figure><h4>Demand set a new record</h4><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Highest hour of each month of 2026 in the grid log, from ${num(peaks[0])} MW in January to ${num(peaks[top])} MW in ${MONTHS[top]}."><path class="area fx" ${wait(0.9)} d="M${at.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}L${at[11][0]} ${H - 30}L${at[0][0]} ${H - 30}Z"/><path class="draw" pathLength="1" d="M${at.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}"/><circle class="tip fx-pop" ${wait(1.5)} cx="${at[top][0]}" cy="${at[top][1]}" r="8"/>${[0, 3, 7, 11].map(i => `<text x="${at[i][0]}" y="${H - 9}" text-anchor="middle">${MONTHS[i]}</text>`).join('')}</svg><p><b>${num(f.recordMw)} MW</b> on ${esc(f.recordDay)}</p></figure>
    <figure><h4>Other hours got cheaper</h4><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="A charging station pays ${f.eveningTk} taka for a unit in the evening and ${f.otherTk} at other hours.">${coins(Math.round(f.eveningTk), 105, 'dear', 0.2)}${coins(Math.round(f.otherTk), 235, 'cheap', 0.5)}<text x="105" y="184" text-anchor="middle">Evening</text><text x="235" y="184" text-anchor="middle">Other hours</text></svg><p><b>Tk ${f.eveningTk.toFixed(2)}</b> or <b>Tk ${f.otherTk.toFixed(2)}</b> a unit</p></figure>
    <figure><h4>Wind has a target for 2030</h4><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="From ${f.windTodayMw} MW of wind today to ${num(f.windTargetMw)} MW: ${want} times as much.">${range(want).map(i => mill(22 + (i % 8) * 42, 62 + Math.floor(i / 8) * 60, 0.42, i ? 'new' : 'old', 0.3 + i * 0.06)).join('')}</svg><p><b>${f.windTodayMw} MW</b> now, <b>${num(f.windTargetMw)} MW</b> wanted</p></figure></div>`;
}

// 6. Market: 100 coins of one million dollars
function income(el, { live }) {
  const b = live.grid.business, u = b.usd100m, m = live.grid.year.economics.usd100mMix;
  const rows = [['managed', m.managed, 'Moving electricity use', `${num(u.managedMw)} MW for utilities, BDT ${num(b.feeBdtPerKwYear)} a kW each year`], ['enterprise', m.enterprise, 'Large companies', `${num(u.enterprise.count)} at $${num(u.enterprise.usdPerMonth)} a month`], ['business', m.business, 'Teams', `${num(u.business.count)} at $${u.business.usdPerMonth} a month`], ['studies', m.studies, 'Regional wind studies', `${num(u.studies.count)} a year at $${num(u.studies.usd)}`]].filter(r => r[1] > 0);
  const parts = shares(rows.map(r => r[1]), 100);
  let i = 0;
  el.innerHTML = `<figure><div class="coins" role="img" aria-label="One way to 100 million dollars a year: ${rows.map((r, k) => `${r[2]} ${parts[k]} million`).join(', ')}.">${rows.map(([key], k) => range(parts[k]).map(() => `<i class="c-${key} fx-drop" ${wait(0.2 + i++ * 0.018)}>$</i>`).join('')).join('')}</div>
    <ul class="streams">${rows.map(([key, , name, text], k) => `<li class="fx" ${wait(0.4 + k * 0.4)}><i class="c-${key}">$</i><b>${count(parts[k])} million</b><span><strong>${name}</strong> ${text}</span></li>`).join('')}</ul>
    <ol class="route" aria-label="Order of countries">${b.markets.map((name, k) => `<li class="fx" ${wait(1.6 + k * 0.2)}>${esc(name)}</li>`).join('')}</ol></figure>`;
}

// 7. Business model: price ladder, one subscription, payback
function plans(el, { live }) {
  const b = live.grid.business, e = live.grid.year.economics, price = b.plans.find(p => p.name === 'Business').usdPerMonth, own = b.businessPlanCostUsdPerMonth;
  const part = own / price, R = 52, L = 2 * Math.PI * R, tall = [54, 96, 140, 190];
  const years = 22, X = y => `${(y / years * 100).toFixed(1)}%`;
  el.innerHTML = `<div class="money"><figure><h4>Site checks for wind developers, dollars a month</h4><ol class="ladder">${b.plans.map((p, i) => `<li class="fx-rise" ${wait(0.15 + i * 0.18)}><b>${p.usdPerMonth ? `$${num(p.usdPerMonth)}${p.usdPerMonthHigh ? '+' : ''}` : 'Free'}</b><div style="height:${tall[i]}px"><strong>${esc(p.name)}</strong></div><span>${esc(p.gets)}</span></li>`).join('')}</ol></figure>
    <figure class="ring-fig"><h4>What we keep of one Business plan</h4><svg viewBox="0 0 140 140" role="img" aria-label="Of ${price} dollars, about ${own} pay for servers and data and ${price - own} are left."><circle class="r-own" cx="70" cy="70" r="${R}"/><circle class="r-keep" cx="70" cy="70" r="${R}" stroke-dasharray="${(L * (1 - part)).toFixed(1)} ${L.toFixed(1)}" style="--len:${L.toFixed(1)}" transform="rotate(-90 70 70)"/><text class="mid" x="70" y="79" text-anchor="middle">$${price - own}</text></svg><figcaption>of $${price}. About $${own} pays for servers and data.</figcaption></figure>
    <figure class="pay"><h4>When the country gets its money back</h4>${[['Moving use', e.movePaybackYears, 'fast'], ['Wind farms at sea', e.windPaybackYears, 'slow']].map(([name, y, cls], i) => `<div class="bar-row"><span>${name}</span><div><i class="fx-grow ${cls}" style="--d:${0.5 + i * 0.4}s;width:${X(y)}"></i><b style="left:${X(y)}">${num(y)} years</b></div></div>`).join('')}</figure></div>`;
}

// 8. Traction: 100 houses, each 1 % of the power that was cut off
const HOUSE = 'M2 17L15 5L28 17V31H2Z';
function lights(el, { live }) {
  const m = live.grid.year.methods, wind = Math.round(m.wind.outageAvoidedPct), both = Math.round(m.both.outageAvoidedPct);
  el.innerHTML = `<figure><svg class="homes" viewBox="0 0 640 210" role="img" aria-label="Of every 100 units of power that were cut off, new wind brings back ${wind} and the Aeolus AI plan ${both - wind} more. ${100 - both} stay cut off.">${range(100).map(i => { const k = i < wind ? 'by-wind' : i < both ? 'by-plan' : 'dark'; return `<g transform="translate(${(i % 20) * 32} ${Math.floor(i / 20) * 42})"><g class="home ${k}" ${wait(0.4 + i * 0.05)}><path d="${HOUSE}"/><rect x="11" y="18" width="8" height="8"/></g></g>`; }).join('')}</svg>
    <div class="legend keys"><span><i class="sq by-wind"></i>Power back, thanks to new wind <b>${wind}</b></span><span><i class="sq by-plan"></i>More, thanks to our plan <b>${both - wind}</b></span><span><i class="sq dark"></i>Still cut off <b>${100 - both}</b></span></div>
    <ul class="facts"><li>${count(Math.round(m.both.outageAvoidedGwh))}<span>GWh of power cuts avoided</span></li><li>${count(m.both.peakCutMw)}<span>MW lower peak. Wind alone: ${num(m.wind.peakCutMw)}</span></li><li>${count(m.both.worsePeakDays)}<span>days with a worse peak. Today's fixed rule: ${m.rule.worsePeakDays}</span></li></ul></figure>`;
}

// 9. Competition: two circles
function venn(el) {
  const link = (x, y, url, name) => `<a href="${url}" target="_blank" rel="noopener noreferrer"><text class="who" x="${x}" y="${y}" text-anchor="middle">${name}</text></a>`;
  el.innerHTML = `<figure><svg class="venn" viewBox="0 0 760 440" role="img" aria-label="WAsP and Vortex find wind sites. AutoGrid, Enel X and today's fixed notice move electricity use. We found only Aeolus AI doing both for Bangladesh.">
    <g class="from-left"><circle class="v-site" cx="270" cy="222" r="208"/></g><g class="from-right"><circle class="v-use" cx="490" cy="222" r="208"/></g>
    <g class="fx" ${wait(0.8)}><text class="head" x="172" y="110" text-anchor="middle">Finds</text><text class="head" x="172" y="140" text-anchor="middle">wind sites</text>${link(160, 212, 'https://wasp.dtu.dk/', 'WAsP')}${link(160, 252, 'https://vortexfdc.com/', 'Vortex')}<text x="160" y="284" text-anchor="middle">deeper than ours</text></g>
    <g class="fx" ${wait(1.1)}><text class="head" x="588" y="110" text-anchor="middle">Plans use</text><text class="head" x="588" y="140" text-anchor="middle">that can wait</text>${link(600, 202, 'https://uplight.com/press/tata-power-and-autogrid-expand-ai-enabled-smart-energy-management-in-mumbai-supporting-indias-net-zero-goals/', 'AutoGrid')}${link(600, 240, 'https://www.enelx.com/ie/en/resources/blog/celebrating-10-gw-of-flexibility', 'Enel X')}<text x="600" y="270" text-anchor="middle">years of real use</text><text class="who" x="600" y="312" text-anchor="middle">Today's notice</text><text x="600" y="340" text-anchor="middle">same hours daily</text></g>
    <g class="fx-pop" ${wait(1.5)}>${mill(380, 214, 1.25)}<text class="us" x="380" y="256" text-anchor="middle">Aeolus AI</text><text x="380" y="286" text-anchor="middle">both, tested</text><text x="380" y="308" text-anchor="middle">on our grid</text></g></svg></figure>`;
}

// 10. Unique advantage: nine live safety tests of the plan
async function shield(el) {
  el.innerHTML = '<p class="wait">Loading the safety tests…</p>';
  const run = async () => {
    try {
      const d = await Api.get('/demand/drills');
      const card = (r, i) => `<li class="${r.ok ? 'is-ok' : 'is-bad'} fx" ${wait(0.2 + i * 0.22)}><b>${esc(r.name)}</b><span>${esc(r.got)}</span></li>`, half = Math.ceil(d.drills.length / 2);
      el.innerHTML = `<div class="guard"><ul>${d.drills.slice(0, half).map(card).join('')}</ul><div class="shield"><svg viewBox="0 0 200 230" role="img" aria-label="${d.passed} of ${d.drills.length} stopped"><path class="wave" d="M100 8L188 38V112C188 168 148 206 100 224C52 206 12 168 12 112V38Z"/><path class="plate" d="M100 20L176 46V112C176 160 142 194 100 210C58 194 24 160 24 112V46Z"/><text class="score" x="100" y="122" text-anchor="middle">${d.passed} / ${d.drills.length}</text><text class="say" x="100" y="150" text-anchor="middle">stopped</text></svg><button type="button" class="b">Attack again</button><small>Run on our server just now</small></div><ul>${d.drills.slice(half).map((r, i) => card(r, i + half)).join('')}</ul></div>`;
      el.querySelector('button').onclick = e => { e.target.disabled = true; run(); };
    } catch (err) { el.innerHTML = `<p class="wait">The safety tests cannot run right now. ${esc(err.message)}</p>`; }
  };
  await run();
}

// 11. Go-to-market: the first year, and the steps with a utility
function path(el, { live }) {
  const steps = live.grid.business.firstYear.funnel, top = steps[0][1];
  const stairs = [['Month 1', 'Watch only', 'We send plans, nobody acts'], ['Months 2 to 6', '10 MW', 'Charging stations and factories'], ['Year 1', '100 MW', 'Pumps join']];
  el.innerHTML = `<div class="ways"><figure><h4>Wind developers: our targets for year one</h4><ol class="funnel">${steps.map(([name, n], i) => `<li class="fx-rise" ${wait(0.15 + i * 0.25)}><i style="width:${Math.max(13, 100 * Math.sqrt(n / top)).toFixed(0)}%">${count(n)}</i><span>${esc(name)}</span></li>`).join('')}</ol></figure>
    <figure><h4>A utility: trust grows step by step</h4><ol class="stairs">${stairs.map(([when, size, text], i) => `<li class="fx-rise" style="--d:${0.5 + i * 0.35}s;--up:${i}"><small>${when}</small><b>${size}</b><span>${text}</span></li>`).join('')}</ol></figure></div>`;
}

// 13. Vision: the sea fills up, farm by farm
async function vision(el, { live }) {
  const plan = live.wind.area.plan, d = await loadAtlas(), now = live.wind.check.measured.gwhPerYear;
  el.innerHTML = `<figure><div class="m"></div><div class="grow"><label>Wind farms at sea <output></output><input type="range" min="0" max="${plan.length - 1}" step="1" value="${plan.length - 1}"></label><button type="button" class="b">Play</button></div><p class="answer"><b></b> <span></span></p><figcaption>Each square is one farm of 100 MW. 10 % is taken off for losses.</figcaption></figure>`;
  const map = seaMap(el.querySelector('.m'), d, { dark: true, south: 20.45, north: 22.75, label: 'Map of the sea of Bangladesh. Wind farms appear from the best place to the hundredth.' });
  const input = el.querySelector('input'), button = el.querySelector('button');
  let timer = 0;
  const show = () => {
    const p = plan[input.value];
    map.farms(d.order.slice(0, Math.round(p.gw * 10)));
    el.querySelector('output').textContent = `${num(p.gw, p.gw < 1 ? 1 : 0)} GW`; input.setAttribute('aria-valuetext', `${p.gw} gigawatts`);
    el.querySelector('.answer b').textContent = `${num(p.gwh)} GWh a year`;
    el.querySelector('.answer span').textContent = `${num(p.gwh / now)} times the wind power made today`;
  };
  const stop = () => { clearInterval(timer); timer = 0; button.textContent = 'Play'; };
  const play = () => { stop(); input.value = 0; show(); button.textContent = 'Stop'; timer = setInterval(() => { if (!el.isConnected || Number(input.value) >= plan.length - 1) return stop(); input.value = Number(input.value) + 1; show(); }, 420); };
  input.oninput = () => { stop(); show(); };
  button.onclick = () => (timer ? stop() : play());
  el.play = () => { if (!calm()) play(); };
  el.stop = stop;
  el.finish = () => { stop(); input.value = plan.length - 1; show(); };
  show();
}

// The first screen: the sea at night, wind moving over it
async function hero(el) {
  const d = await loadAtlas(), marks = d.order.slice(0, 10).map(i => ({ lat: d.lat[i], lon: d.lon[i] }));
  el.innerHTML = `<figure><div class="m"></div><figcaption>The sea of Bangladesh. Brighter blue: more wind energy, and turbines can stand there. Orange: the ten best places for wind farms.</figcaption></figure>`;
  seaMap(el.querySelector('.m'), d, { marks, dark: true, south: 20.2, north: 26.8, west: 87.35, east: 93.45, towns: ['Dhaka', 'Rajshahi', 'Rangpur', 'Khulna', 'Sylhet', 'Chattogram', "Cox's Bazar"], label: 'Map of Bangladesh and its sea, with the ten best places for wind farms.' });
  el.querySelectorAll('.pin').forEach((pin, i) => pin.style.setProperty('--d', `${0.5 + i * 0.13}s`));
  // under the land: the wind is seen only over the sea
  el.querySelector('.shore').insertAdjacentHTML('beforebegin', `<svg class="gusts" viewBox="0 0 1000 780" preserveAspectRatio="none" aria-hidden="true">${range(9).map(i => `<path ${wait(-i * 1.3)} pathLength="1" d="M${-80 + (i % 3) * 60} ${760 - i * 74}C${240 + i * 12} ${700 - i * 78} ${460 + i * 9} ${640 - i * 62} ${1080} ${430 - i * 60}"/>`).join('')}</svg>`);
}

/** [name, label in the admin panel, draw, live block it needs] */
export const PITCH = [
  ['pitch-hero', 'Animated map: the sea and the best 10 places', hero],
  ['pitch-mix', 'Figure: 1,000 units of electricity', mix, 'grid'],
  ['pitch-city', 'Figure: a city with a window for each day', city, ['grid', 'wind']],
  ['pitch-scene', 'Figure: from the sea to the city, five steps', scene],
  ['pitch-now', 'Figure: three things that changed', now, 'grid'],
  ['pitch-income', 'Figure: 100 coins, income at full size', income, 'grid'],
  ['pitch-plans', 'Figure: prices, what we keep, payback', plans, 'grid'],
  ['pitch-lights', 'Figure: 100 houses, the year test', lights, 'grid'],
  ['pitch-venn', 'Figure: two circles, other products', venn],
  ['pitch-shield', 'Live: nine safety tests of our plan', shield],
  ['pitch-path', 'Figure: first customers and steps with a utility', path, 'grid'],
  ['pitch-vision', 'Animated map: wind farms up to 10 GW', vision, 'wind'],
];
