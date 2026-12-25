/** Pitch figures: why wind, who uses it, what each price step unlocks, the goals of the UN, and the vision. */
import { count, mill, range, wait } from './pitch.js';
import { esc, num } from './util.js';
import { loadAtlas, seaMap } from './wind.js';
import { WORLD } from './world.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

// Why wind: one average day from noon to noon, so the night stands in the middle
const NOON = range(24).map(i => (i + 12) % 24), X0 = 210, SLOT = 33, ROW = 88;
function windDay(el, { live }) {
  const p = live.grid.picture, d = p.sunAndWind, wind = live.grid.year.methods.wind, area = live.wind.area, burnt = p.perThousand.gas + p.perThousand.coal + p.perThousand.liquid;
  const X = i => X0 + i * SLOT, night = [X(6), X(18)];
  const curve = (values, y) => { const top = Math.max(...values), v = NOON.map(h => values[h] / top * (ROW - 22)); return `M${X(0)} ${y}V${(y - (v[0] + v[23]) / 2).toFixed(1)}${v.map((a, i) => `L${X(i) + SLOT / 2} ${(y - a).toFixed(1)}`).join('')}L${X(24)} ${(y - (v[0] + v[23]) / 2).toFixed(1)}V${y}Z`; };
  const rows = [['Sun', d.sunMw, 'sun', d.nightPct.sun], ['Wind at sea', d.seaPct, 'sea', d.nightPct.sea], ['Power cuts', d.cutMw, 'cut', d.nightPct.cut]], base = k => 116 + k * 92;
  const bars = y => { const top = Math.max(...d.cutMw); return NOON.map((h, i) => `<rect class="k-cut fx-rise" ${wait(1.5 + i * 0.03)} x="${X(i) + 4}" width="${SLOT - 8}" y="${(y - d.cutMw[h] / top * (ROW - 22)).toFixed(1)}" height="${(d.cutMw[h] / top * (ROW - 22)).toFixed(1)}" rx="3"/>`).join(''); };
  const reasons = [['No fuel to buy', `Today ${num(burnt / 10)} % of our power comes from burning fuel`], ['The right season', `April to September: ${d.aprilToSeptemberPct.sea} % of the sea wind, ${d.aprilToSeptemberPct.cut} % of the cuts`], ['No farmland needed', `${num(area.counts.open)} squares of sea can hold turbines, 5 km wide each`], ['No smoke', `Ten farms: ${num(Math.round(wind.co2AvoidedT / 1000))},000 t less CO₂ in ${num(live.grid.year.days)} days, simulated`]];
  el.innerHTML = `<figure class="wind-day"><div class="wide-fig"><svg viewBox="0 0 1210 338" role="img" aria-label="Average day of 2026. Between 6 pm and 6 am the sun makes ${d.nightPct.sun} percent of its power, wind at sea ${d.nightPct.sea} percent, and ${d.nightPct.cut} percent of the power cuts happen.">
      <rect class="night" x="${night[0]}" y="0" width="${night[1] - night[0]}" height="304" rx="14"/>${range(16).map(i => `<circle class="star" cx="${night[0] + 112 + (i * 137) % 270}" cy="${8 + (i * 53) % 24}" r="${i % 3 ? 1.3 : 2}"/>`).join('')}<path class="moon" d="M${X(12) + 9} 12a13 13 0 1 0 10 21a11 11 0 0 1 -10 -21Z"/>
      <text class="night-text" x="${X(7.6)}" y="29" text-anchor="middle">Night</text>
      ${rows.map(([name, values, cls, share], k) => `<text class="row-name" x="0" y="${base(k) - 24}">${name}</text><line class="floor" x1="${X0}" x2="${X(24)}" y1="${base(k)}" y2="${base(k)}"/>${cls === 'cut' ? bars(base(k)) : `<path class="k-${cls} fx" ${wait(0.3 + k * 0.6)} d="${curve(values, base(k))}"/>`}<g class="fx-pop" ${wait(0.8 + k * 0.6)}><text class="at-night k-${cls}" x="${X(24) + 26}" y="${base(k) - 26}">${share} %</text><text x="${X(24) + 26}" y="${base(k) - 4}">at night</text></g>`).join('')}
      ${[[0, 'noon'], [6, '6 pm'], [12, 'midnight'], [18, '6 am'], [24, 'noon']].map(([i, t]) => `<text x="${X(i)}" y="329" text-anchor="middle">${t}</text>`).join('')}</svg></div><small class="swipe">Swipe sideways to see the whole day.</small>
    <figcaption>Average of ${num(d.days)} days. Each row is drawn against its own highest hour. The number is the share that falls between 6 pm and 6 am.</figcaption></figure>
    <ul class="reasons">${reasons.map(([name, text], i) => `<li class="fx-rise" ${wait(2 + i * 0.25)}><b>${name}</b><span>${text}</span></li>`).join('')}</ul>`;
}

// Market: the wind that is wanted, and everyone who needs an answer first
const WHO = {
  build: '<path d="M24 44V21" class="stroke"/><path d="M24 21l-2-17h4ZM24 21l15 8-2 3ZM24 21L9 29l2 3Z"/>', study: '<circle cx="20" cy="20" r="12" class="stroke"/><path class="stroke" d="M29 29l12 12"/>',
  invest: '<path class="stroke" d="M6 38L17 26l8 6L42 10M42 10H32M42 10v10"/>', bank: '<path d="M24 5L6 15v4h36v-4Z"/><path class="stroke" d="M12 22v14M20 22v14M28 22v14M36 22v14M6 41h36"/>',
  gov: '<path d="M8 6h4v38H8ZM14 8h26l-7 9 7 9H14Z"/>', grid: '<path class="stroke" d="M16 44L21 5h6l5 39M10 14h28M13 24h22M18 30l12 13M30 30L18 43"/>', learn: '<path d="M24 8L3 18l21 10 21-10Z"/><path class="stroke" d="M12 24v10q12 9 24 0V24"/>',
};
function users(el, { live }) {
  const f = live.grid.facts, b = live.grid.business, on = Object.fromEntries(b.prospects), farms = Math.round(f.windTargetMw / f.windTodayMw), [from, to] = f.siteSoftwareUsdMillion;
  const list = n => `${n} on our contact list`;
  const people = [
    ['build', 'Wind plant developers', 'Where do we build?', 'Best places in order, with energy, cost and risk', `Pay first. ${list(on['Wind developers'])}`, 'first'],
    ['study', 'Consultants and engineers', 'Which place is worth a full study?', 'A ready first check and a report as PDF', list(on['Energy consultants'] + on['Independent engineers']), 'next'],
    ['invest', 'Investors', 'Which project is the best?', 'Projects side by side: return in nine cases', list(on.Investors), 'next'],
    ['learn', 'Universities', 'Can we check the method?', 'Open steps, sources and test results', list(on['Research partners']), 'next'],
    ['bank', 'Banks', 'Is this plan too hopeful?', "A careful second number beside the owner's plan", 'Later. We must ask them first', 'later'],
    ['gov', 'Government', 'Which sea area do we offer?', 'The whole sea compared by the same rules', 'Later. We must ask them first', 'later'],
    ['grid', 'Grid company', 'What does a new farm change?', 'Usage, forecast, plan and savings, hour by hour', 'Later. It would first only watch', 'later'],
  ];
  el.innerHTML = `<figure class="users"><div class="wanted"><p class="huge">${count(f.windTargetMw)}<span> MW</span></p><p class="of">of wind wanted by 2030 (${out(f.windTargetUrl, 'source')}). One turbine is one plant like Cox's Bazar: one stands, ${farms - 1} are missing.</p>
      <svg viewBox="0 0 760 104" role="img" aria-label="${farms} wind plants: one stands, ${farms - 1} are not built yet.">${range(farms).map(i => mill(20 + i * 34.3, 94, 0.62 + (i % 3) * 0.17, i ? 'ghost' : 'old', 0.3 + i * 0.05)).join('')}<path class="sea-a" d="M-60 94${'q15 -7 30 0t30 0'.repeat(15)}V104H-60Z"/></svg></div>
    <h4>Who will use it, and what for</h4><ul class="people">${people.map(([icon, name, ask, gets, when, cls], i) => `<li class="fx-rise is-${cls}" ${wait(0.7 + i * 0.22)}><svg viewBox="0 0 48 48" aria-hidden="true">${WHO[icon]}</svg><b>${name}</b><em>${ask}</em><span>${gets}</span><small>${when}</small></li>`).join('')}
      <li class="fx-rise sums" ${wait(2.4)}><b>About ${num((farms - 1) * 10)} site checks</b><span>wait in Bangladesh alone (<a href="#market-demand">our sum</a>)</span><b>$${num(to[1])} million a year</b><span>worldwide for site software by ${to[0]}. In ${from[0]}: $${from[1]} million (${out(f.siteSoftwareUrl, 'source')})</span></li></ul></figure>`;
}

// Business model: four steps. Each one keeps what was there and unlocks more
function priceSteps(el, { live }) {
  const b = live.grid.business, plans = b.plans, months = b.payment.yearlyMonthsPaid, team = plans.find(p => p.name === 'Business').usdPerMonth, own = b.businessPlanCostUsdPerMonth, once = b.services.map(s => [s.name, s.usd]);
  let yearly = false;
  const price = p => {
    if (!p.usdPerMonth) return ['$0', 'free, no end date'];
    const v = yearly ? p.usdPerMonth * months : p.usdPerMonth, high = p.usdPerMonthHigh && (yearly ? p.usdPerMonthHigh * months : p.usdPerMonthHigh);
    return [`$${num(v)}${high ? '+' : ''}`, `${yearly ? 'a year' : 'a month'}${high ? `, up to $${num(high)} by size` : p.checks ? `. One check: about $${num(v / p.checks / (yearly ? 12 : 1), 0)}` : ''}`];
  };
  el.innerHTML = `<figure class="price"><div class="price-top"><div class="seg" role="group" aria-label="How to pay"><button type="button" data-pay="" aria-pressed="true">Pay each month</button><button type="button" data-pay="1" aria-pressed="false">Pay for a year: ${12 - months} months free</button></div><p>Not sure? Buy one check first. Its price counts towards the first month.</p></div>
    <ol class="unlock">${plans.map((p, i) => `<li class="fx-rise" style="--d:${(0.2 + i * 0.35).toFixed(2)}s;--up:${i}"><header><b>${esc(p.name)}</b><small>${esc(p.who)}</small></header><p class="cost"><b data-price="${i}"></b><span data-per="${i}"></span></p>${i ? `<p class="keeps">All of ${esc(plans[i - 1].name)}, and it unlocks:</p>` : '<p class="keeps">You start with:</p>'}<ul>${p.checks ? `<li><strong>${num(p.checks)} site checks a month</strong></li>` : i ? '<li><strong>As many checks as agreed</strong></li>' : ''}${p.unlocks.map(t => `<li>${esc(t)}</li>`).join('')}</ul></li>`).join('')}</ol>
    <div class="price-foot"><p class="left-over fx" ${wait(1.8)}><b>$${team - own} of $${team}</b><span>stays with us from one Business plan. About $${own} pays for servers and data</span></p><ul>${once.map(([name, [lo, hi]], i) => `<li class="fx" ${wait(2 + i * 0.15)}><b>$${num(lo)} to $${num(hi)}</b><span>${esc(name)}, once</span></li>`).join('')}<li class="mast-cost fx" ${wait(2.6)}><b>$80,000 or more</b><span>One wind mast (${out('https://windai.tech/blog/wind-resource-assessment-guide', 'source')}). Check first</span></li></ul></div></figure>`;
  const show = () => plans.forEach((p, i) => { const [v, per] = price(p); el.querySelector(`[data-price="${i}"]`).textContent = v; el.querySelector(`[data-per="${i}"]`).textContent = per; });
  el.querySelector('.seg').onclick = e => { const x = e.target.closest('[data-pay]'); if (!x) return; yearly = !!x.dataset.pay; el.querySelectorAll('[data-pay]').forEach(y => y.setAttribute('aria-pressed', String(y === x))); show(); };
  show();
}

// The goals of the United Nations that this work serves
function goals(el, { live }) {
  const m = live.grid.year.methods, plan = live.grid.business.plans.find(p => p.name === 'Professional').usdPerMonth, thousand = v => `${num(Math.round(v / 1000))},000 t`;
  const list = [
    [7, 'Goal 7: Affordable and clean energy', 'First checks are slow and dear, so clean plants start late.', `One check takes seconds. Five cost $${plan} a month.`, 'Seconds, not weeks'],
    [9, 'Goal 9: Industry, innovation and infrastructure', 'A plant in the wrong place cannot be moved.', 'We build it on screen first, and test it on the real days of the national grid.', `${num(live.grid.year.days)} real days`],
    [11, 'Goal 11: Sustainable cities and communities', `Power was cut on ${num(live.grid.alone.cutDays)} days this year.`, `Ten wind farms could end ${num(m.wind.outageAvoidedPct)} % of the cuts, with moved use ${num(m.both.outageAvoidedPct)} %, if oil plants can give more.`, `${num(m.wind.outageAvoidedPct)} to ${num(m.both.outageAvoidedPct)} % fewer cuts`],
    [13, 'Goal 13: Climate action', 'Burning fuel makes most of our electricity.', `Ten wind farms save this much. With moved use it is ${thousand(m.both.co2AvoidedT)}, as more people get power.`, `${thousand(m.wind.co2AvoidedT)} less CO₂`],
    [14, 'Goal 14: Life below water', 'Farms at sea can harm nature.', 'The search leaves out the Sundarbans and warns near protected sea areas.', 'Nature is a rule'],
  ];
  el.innerHTML = `<ul class="goals">${list.map(([file, name, was, now, big], i) => `<li class="fx-rise" ${wait(0.2 + i * 0.35)}><img src="/Resources/sdg/goal-${file}.png" width="400" height="400" alt="${esc(name)}, icon of the United Nations"><p class="was">${was}</p><b>${big}</b><p>${now}</p></li>`).join('')}</ul>`;
}

// Vision: first our own sea fills up, then the light goes round the world
const HOME = [23, 90.5];
const far = ([la, lo]) => { const r = Math.PI / 180; return Math.acos(Math.min(1, Math.sin(la * r) * Math.sin(HOME[0] * r) + Math.cos(la * r) * Math.cos(HOME[0] * r) * Math.cos((lo - HOME[1]) * r))) / Math.PI; };
/** The land as dots: coasts (they light up, near ones first) and the land behind them. */
export function worldDots(rings = 7) {
  const { rows, north, west, step } = WORLD, sea = (y, x) => rows[y] && rows[y][(x + rows[0].length) % rows[0].length] !== '#', land = [], coast = range(rings).map(() => []);
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== '#') return;
    const mark = `M${x * 10 + 5} ${y * 10 + 5}h.01`, la = north - (y + 0.5) * step, lo = west + (x + 0.5) * step;
    if (Math.abs(la) < 62 && (sea(y, x - 1) || sea(y, x + 1) || sea(y - 1, x) || sea(y + 1, x))) coast[Math.min(rings - 1, Math.floor(far([la, lo]) * rings / 0.9))].push(mark); else land.push(mark);
  }));
  return { land: land.join(''), coast: coast.map(c => c.join('')), at: ([la, lo]) => [(lo - west) / step * 10, (north - la) / step * 10], size: [rows[0].length * 10, rows.length * 10] };
}
async function vision(el, { live }) {
  const plan = live.wind.area.plan, d = await loadAtlas(), now = live.wind.check.measured.gwhPerYear, w = worldDots(), [hx, hy] = w.at(HOME), [W, H] = w.size;
  const world = [['Ready as it is', 'Weather, sea depth and storm records cover the whole world'], ['Each country adds', 'Its real wind plants, its grid log and its prices'], ['Both dashboards go along', 'Wind power: where to build. Grid planner: what it brings, hour by hour']];
  el.innerHTML = `<div class="two-worlds"><figure class="at-home"><h4><i>1</i> Bangladesh <small>first the country we know</small></h4><div class="m"></div><div class="grow"><label>Wind farms at sea <output></output><input type="range" min="0" max="${plan.length - 1}" step="1" value="${plan.length - 1}"></label><button type="button" class="b">Play</button></div><p class="answer"><b></b> <span></span></p><figcaption>Each orange square: one farm of 100 MW. 10 % is taken off for losses.</figcaption></figure>
    <figure class="abroad"><h4><i>2</i> The world <small>then every coast that asks the same question</small></h4><svg viewBox="0 20 ${W} ${H - 40}" role="img" aria-label="Map of the world. From Bangladesh the coasts light up, one after another."><path class="land" d="${w.land}"/>${w.coast.map((c, i) => `<path class="coast fx" style="--d:${(4.6 + i * 0.45).toFixed(2)}s" d="${c}"/>`).join('')}${range(3).map(i => `<circle class="ring" ${wait(i * 1.4)} cx="${hx}" cy="${hy}" r="150"/>`).join('')}<circle class="home" cx="${hx}" cy="${hy}" r="15"/><g class="tag"><rect x="${hx - 285}" y="${hy + 70}" width="190" height="52" rx="10"/><path d="M${hx - 95} ${hy + 92}L${hx - 12} ${hy + 12}"/><text x="${hx - 190}" y="${hy + 106}" text-anchor="middle">Bangladesh</text></g></svg>
      <p class="answer"><b>${count(71000)} GW</b> <span>of sea wind are possible in 115 countries, by wind and depth alone</span></p><ul class="ready">${world.map(([name, text], i) => `<li class="fx-rise" ${wait(5 + i * 0.5)}><b>${name}</b><span>${text}</span></li>`).join('')}</ul></figure></div>`;
  const map = seaMap(el.querySelector('.m'), d, { dark: true, south: 20.45, north: 22.95, label: 'Map of the sea of Bangladesh. Wind farms appear from the best place to the hundredth.' });
  const input = el.querySelector('input'), button = el.querySelector('button'), home = el.querySelector('.at-home');
  let timer = 0;
  const show = () => {
    const p = plan[input.value];
    map.farms(d.order.slice(0, Math.round(p.gw * 10)));
    home.querySelector('output').textContent = `${num(p.gw, p.gw < 1 ? 1 : 0)} GW`; input.setAttribute('aria-valuetext', `${p.gw} gigawatts`);
    home.querySelector('.answer b').textContent = `${num(p.gwh)} GWh a year`;
    home.querySelector('.answer span').textContent = `${num(p.gwh / now)} times the wind power made today`;
  };
  const stop = () => { clearInterval(timer); timer = 0; button.textContent = 'Play'; };
  const play = () => { stop(); input.value = 0; show(); button.textContent = 'Stop'; timer = setInterval(() => { if (!el.isConnected || Number(input.value) >= plan.length - 1) return stop(); input.value = Number(input.value) + 1; show(); }, 360); };
  input.oninput = () => { stop(); show(); };
  button.onclick = () => (timer ? stop() : play());
  el.play = () => { if (!calm()) play(); };
  el.stop = stop;
  el.finish = () => { stop(); input.value = plan.length - 1; show(); };
  show();
}

/** [name, label in the admin panel, draw, live block it needs] */
export const PITCH_MORE = [
  ['pitch-wind-day', 'Figure: sun, sea wind and power cuts, day and night', windDay, ['grid', 'wind']],
  ['pitch-demand', 'Figure: the wind that is wanted and who will use Aeolus AI', users, 'grid'],
  ['pitch-prices', 'Figure: four price steps and what each unlocks', priceSteps, 'grid'],
  ['pitch-goals', 'Figure: five goals of the United Nations', goals, 'grid'],
  ['pitch-vision', 'Animated maps: Bangladesh up to 10 GW, then the world', vision, 'wind'],
];
