/**
 * The live demo: a visitor builds a virtual wind plant and sees what a pre-feasibility check says.
 * Place, plant, energy, money, decision. Every number comes from the API; nothing is saved or built.
 */
import { Api, bdt, esc, num } from './util.js';
import { KEY, loadAtlas, monthBars, seaMap, verdict } from './wind.js';

const STEPS = [['place', 'Place', 'Where?'], ['plant', 'Plant', 'Which turbines?'], ['energy', 'Energy', 'How much a year?'], ['money', 'Money', 'What does it cost?'], ['decision', 'Decision', 'Measure here?']];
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

export async function plantBuilder(el, { live }) {
  const real = live.wind.check, owner = real.plant, turbines = live.wind.turbines;
  const paid = { capex: Math.round(owner.costMillionUsd * owner.bdtPerUsd / owner.capacityMw), price: Math.round(owner.tariffUsdPerKwh * owner.bdtPerUsd * 10) / 10 };
  const sea = live.grid ? Math.round(live.grid.year.economics.windBuildBdt / live.grid.year.windMw / 1e6) : paid.capex; // million BDT per MW, world average at sea
  const ask = { model: 'g62', count: 17, capexBdtPerMw: sea * 1e6, tariffBdtPerMwh: paid.price * 1000 };
  let step = 'place', priority = 'balanced', at = 0, found = null, plant = null, turn = 0, timer = 0, own = false; // own: the visitor chose turbines, so the advice of the search no longer replaces them
  el.innerHTML = `<div class="demo finder"><div class="steps" role="tablist">${STEPS.map(([k, n, t], i) => `<button type="button" role="tab" data-s="${k}" aria-selected="${!i}"><i>${i + 1}</i><b>${n}</b><span>${t}</span></button>`).join('')}</div>
    <div class="stage"><div class="see"><div class="m"></div>${KEY}</div><div class="side" aria-live="polite"><p class="wait">Loading…</p></div></div><p class="small screening">A virtual plant. For a first check only, not for a bank. Nothing is saved.</p></div>`;
  const atlas = await loadAtlas(), side = el.querySelector('.side'), map = el.querySelector('.m');
  const mw = () => ask.count * turbines.find(t => t.id === ask.model).ratedMw;
  const edge = p => (p?.warnings || []).filter(w => /marine protected/.test(w)).map(w => `<p class="own"><strong>Careful:</strong> ${esc(w)}</p>`).join('');
  const facts = p => `${num(p.yield.windMs, 1)} m/s wind, ${num(p.depthM)} m deep, ${num(p.coastKm)} km to the coast, ${num(p.cyclones)} strong storms since 1980`;

  const panels = {
    place: () => `<div class="seg" role="group" aria-label="What matters most">${PRIORITY.map(([k, n]) => `<button type="button" data-p="${k}" aria-pressed="${k === priority}">${n}</button>`).join('')}</div>
      <p>Checked <strong>${num(found.searched)}</strong> places at sea. A plant can stand on <strong>${num(found.suitable)}</strong>. The best three:</p>
      <ol class="places">${found.places.map((q, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === at}"><i>${i + 1}</i><b>${esc(q.name)}</b><span>${facts(q)}</span></button></li>`).join('')}</ol>
      ${edge(plant)}${at < 0 ? `<p class="own"><strong>Your place: ${esc(plant.name)}</strong><br>${facts(plant)}</p>` : '<p class="small">Or press any place on the map.</p>'}`,
    plant: p => `<h4>${num(p.turbines)} turbines of ${num(p.turbine.ratedMw, 1)} MW: ${num(p.yield.capacityMw)} MW</h4><div class="seg" role="group" aria-label="Turbine type">${TYPES.map(([k, n]) => `<button type="button" data-m="${k}" aria-pressed="${k === ask.model}">${n}</button>`).join('')}</div>
      <label class="slide"><span>Number of turbines</span><output>${num(ask.count)}</output><input type="range" min="1" max="80" value="${ask.count}" data-in="count"></label>${layoutPlan(p)}
      <p class="small">Each turbine is ${p.turbine.rotorM} m wide on a ${p.turbine.hubM} m tower. ${num(p.layout.spacing[0])} rotor widths apart sideways, ${num(p.layout.spacing[1])} along the wind. The line shows where the wind comes from.${p.turbines < ask.count ? ` Only ${num(p.turbines)} fit in one site.` : ''}</p>`,
    energy: p => { const y = p.yield; return `<div class="tiles"><div class="tile"><b>${num(y.physicsMwh / 1000)} GWh</b><span>a year, careful physics: ${y.physicsPct} % of full power</span></div><div class="tile is-good"><b>${num(y.aiMwh / 1000)} GWh</b><span>a year, AI upper estimate: ${y.lowPct} to ${y.highPct} %</span></div></div><p>The wind is stronger than at <strong>${num(p.windierThan)} of our ${num(p.homePlaces)}</strong> reference places in Bangladesh. The real Cox's Bazar plant makes ${real.realPct} % of full power.</p>${p.monthMs ? `<h4>Wind by month, m/s</h4>${monthBars(p.monthMs, 'metres per second')}` : ''}`; },
    money: p => `<div class="tiles"><div class="tile"><b>BDT ${num(p.money.physics.breakEvenBdtPerKwh, 1)}</b><span>price it needs per unit (kWh), careful physics</span></div><div class="tile is-good"><b>BDT ${num(p.money.ai.breakEvenBdtPerKwh, 1)}</b><span>price it needs, AI upper estimate</span></div></div>
      <label class="slide"><span>Sale price per unit</span><output>BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}</output><input type="range" min="5" max="30" step="0.1" value="${ask.tariffBdtPerMwh / 1000}" data-in="price"></label>
      <label class="slide"><span>Build cost per MW</span><output>${bdt(ask.capexBdtPerMw)}</output><input type="range" min="120" max="700" step="1" value="${ask.capexBdtPerMw / 1e6}" data-in="capex"></label>
      ${caseGrid(p)}<p class="small">${bdt(p.costBdt)} to build. The cost starts at the <a href="#planner-cost">world average at sea</a>; Cox's Bazar on land cost BDT ${num(paid.capex)} million per MW. The price is what that plant is paid (<a href="${esc(owner.url)}" target="_blank" rel="noopener noreferrer">${esc(owner.source)}</a>).</p>`,
    decision: p => {
      const [tone, head, why] = verdict({ physics: { bdtPerKwh: p.money.physics.breakEvenBdtPerKwh }, ai: { bdtPerKwh: p.money.ai.breakEvenBdtPerKwh } }, ask.tariffBdtPerMwh / 1000);
      return `<div class="verdict is-${tone}"><h4>${head}</h4><p>${why}</p></div>${p.warnings.length ? `<p class="own"><strong>Careful:</strong> ${p.warnings.map(esc).join(' ')}</p>` : ''}<p><strong>${esc(p.name)}</strong>, ${num(p.yield.capacityMw)} MW, ${num(p.yield.physicsMwh / 1000)} to ${num(p.yield.aiMwh / 1000)} GWh a year (${num(p.yield.physicsPct)} to ${num(p.yield.aiPct)} % of full power; the real Cox's Bazar plant: ${num(real.realPct)} %). It needs BDT ${num(p.money.ai.breakEvenBdtPerKwh, 1)} to ${num(p.money.physics.breakEvenBdtPerKwh, 1)} per unit; the sale price is BDT ${num(ask.tariffBdtPerMwh / 1000, 1)}. Losses between turbines and in cables come on top.</p><h4>What people still do before anyone builds</h4><ul class="todo-list"><li>Measure the wind for at least one year</li><li>Test the seabed; check ships, fishing and nature</li><li>Agree the grid connection with the government</li></ul><p><a class="b is-main" href="/dashboard">Open the full app</a></p>`;
    },
  };

  function show() {
    seaMap(map, atlas, { marks: [...found.places.map((q, i) => ({ lat: q.lat, lon: q.lon, name: q.name, text: i + 1, on: i === at })), ...(at < 0 ? [{ lat: plant.lat, lon: plant.lon, name: plant.name, text: '★', on: true }] : [])], pick: i => { if (i < found.places.length) choose(i); }, tap: (lat, lon) => evaluate({ lat, lon }), label: `Map of the sea of Bangladesh. Best places: ${found.places.map(q => q.name).join('; ')}.` });
    side.innerHTML = panels[step](plant);
    side.querySelectorAll('.places button').forEach(b => { b.onclick = () => choose(Number(b.dataset.i)); });
    side.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { priority = b.dataset.p; search(`[data-p=${priority}]`); }; });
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
      show(); if (focus) side.querySelector(focus)?.focus();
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
  el.querySelector('.steps').onclick = e => { const b = e.target.closest('[data-s]'); if (!b || !plant) return; step = b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-selected', x === b)); show(); };
  await search();
}
