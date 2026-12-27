/**
 * The live demo, in the look of the Wind Power Dashboard: a visitor builds a virtual wind plant and sees what a pre-feasibility check says.
 * Left the best places, in the middle the map, right the chosen step.
 * Place, plant, energy, money, decision. Every number comes from the API; nothing is saved or built.
 */
import { Api, bdt, esc, num, fitPaper } from './util.js';
import { DOTS, PlantMap, loadMap, readout } from './plant-map.js';
import { loadAtlas, monthBars, seaMap, verdict } from './wind.js';

const STEPS = [
  ['place', 'Place', '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>'], ['plant', 'Plant', '<path d="M12 21v-9M12 12l-1-9M12 12l7.5 4.5M12 12l-7 5"/>'],
  ['energy', 'Energy', '<path d="M13 2L4 14h7l-1 8 10-13h-7Z"/>'], ['money', 'Money', '<path d="M12 2v20M17 6H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"/>'], ['decision', 'Decision', '<path d="M4 12l5 5L20 6"/>'],
];
const PRIORITY = [['balanced', 'Best balance'], ['energy', 'Most energy'], ['near_shore', 'Near the coast'], ['shallow', 'Shallow water'], ['fewer_cyclones', 'Fewer storms']];
const TYPES = [['g36', '3.6 MW'], ['g45', '4.5 MW'], ['g62', '6.2 MW']];
const CASE = { base: 'Start values', 'capex -20%': 'Building 20 % cheaper', 'capex +20%': 'Building 20 % dearer', 'tariff -20%': 'Price 20 % lower', 'tariff +20%': 'Price 20 % higher', 'discount rate -4 points': 'Interest 4 points lower', 'discount rate +4 points': 'Interest 4 points higher', 'combined downside (capex +20%, tariff -20%)': 'Dearer and lower price', 'combined upside (capex -20%, tariff +20%)': 'Cheaper and higher price' };

/** The virtual plant from above. Turbines stand where the layout engine puts them. */
export function layoutPlan(p) {
  const R = p.layout.radiusM * 1.12, dot = Math.max(p.turbine.rotorM / 2, R / 38), a = p.layout.windFromDeg * Math.PI / 180;
  const from = [Math.sin(a) * R * 0.99, -Math.cos(a) * R * 0.99], to = [from[0] * 0.8, from[1] * 0.8];
  return `<svg class="plan" viewBox="${-R * 1.15} ${-R * 1.08} ${R * 2.3} ${R * 2.16}" role="img" aria-label="The virtual plant from above: ${p.turbines} turbines in a circle ${num(p.layout.radiusM * 2 / 1000, 1)} km wide.">
    <circle class="area" r="${p.layout.radiusM}"/>${p.layout.xy.map(([x, y], i) => `<g class="fx-pop" style="--d:${(i * 0.015).toFixed(2)}s"><circle class="rotor" cx="${x}" cy="${-y}" r="${dot * 1.5}"/><circle class="tower" cx="${x}" cy="${-y}" r="${dot * 0.5}"/></g>`).join('')}
    <path class="from" stroke-width="${R / 40}" d="M${from}L${to}"/><circle class="from-end" cx="${to[0]}" cy="${to[1]}" r="${R / 26}"/></svg>`;
}

/** Nine what-if cases: does the plant pay, on each of the two energy numbers? */
export function caseGrid(p) {
  const row = (name, pays, irr) => `<tr><th scope="row">${name}</th>${p.cases.map(c => `<td class="${c[pays] ? 'pays' : 'loses'}" title="${esc(CASE[c.name] || c.name)}: ${c[irr] == null ? 'no return' : `${num(c[irr], 1)} % a year`}">${c[pays] ? '✓' : '–'}</td>`).join('')}</tr>`;
  const good = key => p.cases.filter(c => c[key]).length;
  return `<table class="nine-cases"><tbody>${row('Careful', 'physicsPays', 'physicsIrrPct')}${row('AI', 'aiPays', 'aiIrrPct')}</tbody></table><p class="small">Nine cases with other costs, prices and interest. It pays in ${good('physicsPays')} of 9 on the careful number and in ${good('aiPays')} of 9 on the AI number.</p>`;
}

/** The first question of the demo: price of the real plant, cost of a plant at sea. The saved copy asks the same (tools/save-copy.mjs). */
export function firstPlant(live) {
  const owner = live.wind.check.plant;
  const paid = { capex: Math.round(owner.costMillionUsd * owner.bdtPerUsd / owner.capacityMw), price: Math.round(owner.tariffUsdPerKwh * owner.bdtPerUsd * 10) / 10 };
  const sea = live.grid ? Math.round(live.grid.year.economics.windBuildBdt / live.grid.year.windMw / 1e6) : paid.capex; // million BDT per MW, world average at sea
  return { paid, sea, ask: { model: 'g62', count: 17, capexBdtPerMw: sea * 1e6, tariffBdtPerMwh: paid.price * 1000 } };
}

export async function plantBuilder(el, { live }) {
  const real = live.wind.check, owner = real.plant, turbines = live.wind.turbines, { paid, sea, ask } = firstPlant(live);
  let step = 'place', priority = 'balanced', at = 0, found = null, plant = null, turn = 0, timer = 0, own = false; // own: the visitor chose turbines, so the advice of the search no longer replaces them
  el.innerHTML = `<div class="wpd"><div class="wpd-top"><img src="/Resources/aeolus-mark.svg" alt=""><p><b>AEOLUS</b><small>Wind Power Dashboard</small></p><span class="wpd-tag"><i></i>Live. A virtual plant, for a first check only. Nothing is saved.</span><a class="wpd-open" href="/dashboard" target="_blank" rel="noopener">Open the full dashboard</a></div>
    <div class="wpd-main"><div class="wpd-left"><p class="wait">Searching our sea…</p></div><div class="wpd-map"><div class="m"></div><div class="wpd-key"><span><i class="ramp"></i>Turbines can stand here. Brighter: more energy</span><span><i class="blow"></i>The wind comes from here</span></div><p class="wpd-read" aria-live="polite"></p></div>
      <div class="wpd-right"><div class="steps" role="tablist">${STEPS.map(([k, n, icon], i) => `<button type="button" role="tab" data-s="${k}" aria-selected="${!i}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><b>${n}</b></button>`).join('')}</div><div class="side" aria-live="polite"><p class="wait">Loading…</p></div><button type="button" class="wpd-next" data-next></button></div></div></div>`;
  const atlas = await loadAtlas(), side = el.querySelector('.side'), left = el.querySelector('.wpd-left'), box = el.querySelector('.wpd-map .m');
  const mw = () => ask.count * turbines.find(t => t.id === ask.model).ratedMw;
  const edge = p => (p?.warnings || []).filter(w => /marine protected/.test(w)).map(w => `<p class="own"><strong>Careful:</strong> ${esc(w)}</p>`).join('');
  const metric = (k, v, unit = '', note = '') => `<div class="metric"><span>${k}</span><b>${v}${unit ? ` <small>${unit}</small>` : ''}</b>${note ? `<em>${note}</em>` : ''}</div>`;
  let map = null;
  loadMap().then(gl => new PlantMap(gl, box, atlas, { tap: (lat, lon) => evaluate({ lat, lon }), pick: i => { if (i < found.places.length) choose(i); } }))
    .then(m => { map = m; m.onSlide(document.body.classList.contains('is-talk')); if (plant) show(); }).catch(() => { map = false; if (plant) show(); }); // no map library or no WebGL: the drawn map

  const panels = {
    place: p => `<h4>Site overview</h4><p class="site-name">${esc(p.name)}</p><div class="metrics">${metric('Wind, 100 m high', num(p.yield.windMs, 1), 'm/s')}${metric('Sea depth', num(p.depthM), 'm')}${metric('To the coast', num(p.coastKm), 'km')}${metric('Strong storms', num(p.cyclones), 'since 1980')}</div>
      ${p.monthMs ? `<h5>Wind by month, m/s</h5>${monthBars(p.monthMs, 'metres per second')}` : ''}${edge(p)}`,
    plant: p => `<h4>${num(p.turbines)} turbines of ${num(p.turbine.ratedMw, 1)} MW</h4><div class="seg" role="group" aria-label="Turbine type">${TYPES.map(([k, n]) => `<button type="button" data-m="${k}" aria-pressed="${k === ask.model}">${n}</button>`).join('')}</div>
      <label class="knob"><span>Number of turbines</span><output>${num(ask.count)}</output><input type="range" min="1" max="80" value="${ask.count}" data-in="count"></label>${map === false ? layoutPlan(p) : ''}
      <div class="metrics">${metric('Full power', num(p.yield.capacityMw), 'MW')}${metric('The plant is wide', num(p.layout.radiusM * 2 / 1000, 1), 'km')}${metric('One rotor', num(p.turbine.rotorM), 'm wide')}${metric('One tower', num(p.turbine.hubM), 'm high')}</div>
      <p class="small">${num(p.layout.spacing[0])} rotor widths apart sideways, ${num(p.layout.spacing[1])} along the wind, so they do not take each other's wind.${p.turbines < ask.count ? ` Only ${num(p.turbines)} fit in one site.` : ''}</p>`,
    energy: p => { const y = p.yield; return `<h4>Energy in a year</h4><div class="metrics is-two">${metric('Careful physics', num(y.physicsMwh / 1000), 'GWh', `${y.physicsPct} % of full power`)}${metric('AI upper estimate', num(y.aiMwh / 1000), 'GWh', `${y.lowPct} to ${y.highPct} %`)}</div>
      <h5>Share of full power</h5><div class="gauge">${[['Careful', y.physicsPct, ''], ['AI', y.aiPct, 'ai'], ["Cox's Bazar, real", real.realPct, 'real']].map(([n, v, c]) => `<p class="${c}"><span>${n}</span><i style="width:${(v / 45 * 100).toFixed(1)}%"></i><b>${num(v, 1)} %</b></p>`).join('')}</div>${y.localPct == null ? '' : `<p>If the wind differs from our source as it did at nine measured sites on land: <strong>${num(y.localLowPct, 1)} to ${num(y.localHighPct, 1)} %</strong>. <a href="#data-checks">How we checked</a></p>`}<p>The wind is stronger than at <strong>${num(p.windierThan)} of our ${num(p.homePlaces)}</strong> reference places in Bangladesh.</p>`; },
    money: p => `<h4>Does it pay?</h4><div class="metrics is-two">${metric('Careful physics', num(p.money.physics.breakEvenBdtPerKwh, 1), 'BDT', 'needed for a unit (kWh)')}${metric('AI upper estimate', num(p.money.ai.breakEvenBdtPerKwh, 1), 'BDT', 'needed for a unit')}</div>
      <label class="knob"><span>Sale price per unit</span><output>BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}</output><input type="range" min="5" max="30" step="0.1" value="${ask.tariffBdtPerMwh / 1000}" data-in="price"></label>
      <label class="knob"><span>Build cost per MW</span><output>${bdt(ask.capexBdtPerMw)}</output><input type="range" min="120" max="700" step="1" value="${ask.capexBdtPerMw / 1e6}" data-in="capex"></label>
      ${caseGrid(p)}<p class="small">${bdt(p.costBdt)} to build. The cost starts at the <a href="#planner-cost">world average at sea</a>; Cox's Bazar on land cost BDT ${num(paid.capex)} million per MW. The price is what that plant is paid (<a href="${esc(owner.url)}" target="_blank" rel="noopener noreferrer">${esc(owner.source)}</a>).</p>`,
    decision: p => {
      const [tone, head, why] = says(p);
      return `<div class="verdict is-${tone}"><h4>${head}</h4><p>${why}</p></div>${p.warnings.length ? `<p class="own"><strong>Careful:</strong> ${p.warnings.map(esc).join(' ')}</p>` : ''}<p>It needs BDT ${num(p.money.ai.breakEvenBdtPerKwh, 1)} to ${num(p.money.physics.breakEvenBdtPerKwh, 1)} for a unit; the sale price is BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}. Losses between turbines and in cables come on top.</p><h5>What people still do before anyone builds</h5><ul class="todo-list"><li>Measure the wind for at least one year</li><li>Test the seabed; check ships, fishing and nature</li><li>Agree the grid connection with the government</li></ul>`;
    },
  };
  const says = p => verdict({ physics: { bdtPerKwh: p.money.physics.breakEvenBdtPerKwh }, ai: { bdtPerKwh: p.money.ai.breakEvenBdtPerKwh } }, ask.tariffBdtPerMwh / 1000);

  function drawLeft() {
    left.innerHTML = `<h4>What matters most</h4><div class="chips" role="group" aria-label="What matters most">${PRIORITY.map(([k, n]) => `<button type="button" data-p="${k}" aria-pressed="${k === priority}">${n}</button>`).join('')}</div>
      <h4>Best places <small>${num(found.suitable)} of ${num(found.searched)} can hold a plant</small></h4><ol class="places">${found.places.map((q, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === at}" style="--dot:${DOTS[i]}"><i></i><b>${esc(q.name)}</b><span>${num(q.lat, 2)}, ${num(q.lon, 2)}</span><em>${num(q.yield.windMs, 1)} m/s</em></button></li>`).join('')}${at < 0 ? `<li><button type="button" aria-pressed="true" style="--dot:${DOTS[3]}"><i></i><b>Your place: ${esc(plant.name)}</b><span>${num(plant.lat, 2)}, ${num(plant.lon, 2)}</span><em>${num(plant.yield.windMs, 1)} m/s</em></button></li>` : ''}</ol><p class="small">Or press any place in the sea.</p>`;
    left.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => choose(Number(b.dataset.i)); });
    left.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { priority = b.dataset.p; search(`[data-p=${priority}]`); }; });
  }

  function show() {
    const spots = [...found.places.map((q, i) => ({ lat: q.lat, lon: q.lon, name: q.name, text: i + 1, on: i === at })), ...(at < 0 ? [{ lat: plant.lat, lon: plant.lon, name: plant.name, text: '★', on: true }] : [])];
    if (map) { map.places(spots); map.view(step !== 'place'); if (map.shown !== plant) { map.shown = plant; map.plant(plant); } } else if (map === false) seaMap(box, atlas, { dark: true, marks: spots, pick: i => { if (i < found.places.length) choose(i); }, tap: (lat, lon) => evaluate({ lat, lon }), label: `Map of the sea of Bangladesh. Best places: ${found.places.map(q => q.name).join('; ')}.` });
    drawLeft();
    el.querySelector('.wpd-read').innerHTML = readout(plant, says(plant));
    const i = STEPS.findIndex(s => s[0] === step); el.querySelector('[data-next]').textContent = i < STEPS.length - 1 ? `Next: ${STEPS[i + 1][1]}` : 'Start again with the place';
    side.innerHTML = panels[step](plant);
    side.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { own = true; ask.model = b.dataset.m; evaluate({}, `[data-m=${ask.model}]`); }; });
    side.querySelectorAll('input[data-in]').forEach(input => { input.oninput = () => {
      const k = input.dataset.in, v = Number(input.value), text = { count: num(v), price: `BDT ${num(v, 1)}`, capex: bdt(v * 1e6) }[k];
      if (k === 'count') { own = true; ask.count = v; } else if (k === 'price') ask.tariffBdtPerMwh = Math.round(v * 1000); else ask.capexBdtPerMw = v * 1e6;
      input.previousElementSibling.textContent = text;
      clearTimeout(timer); timer = setTimeout(() => evaluate({}, `[data-in=${k}]`), 180);
    }; });
  }
  /** Ask the server about the plant: here (nothing given), or at another place. */
  async function evaluate(where, focus) {
    const mine = ++turn, place = { lat: where.lat ?? plant.lat, lon: where.lon ?? plant.lon };
    try {
      const next = await Api.post('/site-design/plant', { ...ask, ...place }, { auth: false });
      if (mine !== turn) return;
      plant = next; if (where.lat != null) at = where.i ?? -1;
      show(); if (focus) el.querySelector(focus)?.focus();
    } catch (err) {
      if (mine !== turn) return;
      side.querySelector('.err')?.remove();
      side.insertAdjacentHTML('afterbegin', `<p class="err" role="alert">${esc(err.message.replace(/^(lat|lon): /, ''))}</p>`);
    }
  }
  const choose = (i, focus = `[data-i="${i}"]`) => { const q = found.places[i]; if (!own) { ask.model = q.turbineId; ask.count = q.turbines; } return evaluate({ ...q, i }, focus); };
  async function search(focus) {
    const mine = ++turn; // an older, slower answer must not replace a newer one
    try {
      const got = await Api.post('/site-design/try', { targetMw: own ? Math.min(280, Math.max(10, mw())) : 100, priority }, { auth: false });
      if (mine !== turn) return;
      found = got;
      await choose(0, focus || null); // the first load moves no focus
    } catch (err) { if (mine === turn) side.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
  }
  const goTo = k => { if (!plant) return; step = k; el.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-selected', String(x.dataset.s === k))); show(); side.scrollTop = 0; };
  el.querySelector('.steps').onclick = e => { const b = e.target.closest('[data-s]'); if (b) goTo(b.dataset.s); };
  el.querySelector('[data-next]').onclick = () => goTo(STEPS[(STEPS.findIndex(s => s[0] === step) + 1) % STEPS.length][0]);
  el.finish = async () => { goTo('money'); fitPaper(el, el.querySelector('.wpd')); if (map) await map.still(); };
  el.play = () => { if (map) map.onSlide(document.body.classList.contains('is-talk')); };
  await search();
}
