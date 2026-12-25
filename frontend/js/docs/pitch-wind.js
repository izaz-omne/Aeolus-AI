/** Pitch figures about the wind-site business: the problem, the answer, the demand and the way to customers. */
import { LAND } from './land.js';
import { count, mill, range, wait } from './pitch.js';
import { Api, esc, num } from './util.js';

const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const BLADE = 'M-1.9 -29a1.9 1.9 0 0 1 3.8 0L4 -9.4C4 -7 2.8 -5 1.4 -5H-1.4C-2.8 -5 -4 -7 -4 -9.4Z';
/** The Aeolus AI logo, with blades that turn. The still version is Resources/aeolus-ai.svg. */
export const LOGO = `<svg class="logo" viewBox="0 0 100 100" role="img" aria-label="Aeolus AI logo"><circle class="disc" cx="50" cy="50" r="48"/><g transform="translate(50 55.6)"><g class="spin">${[0, 120, 240].map(r => `<path d="${BLADE}" transform="rotate(${r})"/>`).join('')}</g><circle class="hub" r="4.4"/></g></svg>`;

// The problem and the solution use the same three columns, so each answer stands where its problem stood
const JOBS = ['Collect the data', 'Model the wind', 'Add the turbines', 'Count the money'];
const card = (name, svg, label, big, small, parts) => `<figure><h4>${name}</h4><svg viewBox="0 0 340 146" role="img" aria-label="${label}">${svg}</svg><p class="top-line"><b>${big}</b> ${small}</p><dl>${parts.map(([term, text]) => `<div><dt>${term}</dt><dd>${text}</dd></div>`).join('')}</dl></figure>`;
const stairs = (ghost, d) => JOBS.map((job, i) => `<g class="fx-grow job${ghost ? ' ghost' : ''}" ${wait(d + i * 0.5)}><rect x="${6 + i * 62}" y="${4 + i * 31}" width="62" height="24" rx="5"/></g>${ghost ? '' : `<text x="${i < 3 ? 76 + i * 62 : i * 62 - 2}" y="${21 + i * 31}"${i < 3 ? '' : ' text-anchor="end"'}>${job}</text>`}`).join('');
const coins = (full, d) => range(20).map(i => `<circle class="${i < full ? 'cash' : 'cash maybe'} fx" ${wait(d + i * 0.03)} cx="${26 + (i % 10) * 32}" cy="${14 + Math.floor(i / 10) * 29}" r="11.5"/>`).join('');
const tiles = (marks, cls) => marks.map((m, i) => `<g class="fx" ${wait(0.5 + i * 0.16)}><rect class="${cls}" x="${16 + (i % 3) * 105}" y="${4 + Math.floor(i / 3) * 71}" width="98" height="64" rx="4"/><text class="ask" x="${65 + (i % 3) * 105}" y="${(cls === 'coarse' ? 51 : 42) + Math.floor(i / 3) * 71}" text-anchor="middle">${m}</text></g>`).join('');

// The problem we solve: why today's way is slow, costly and a guess, and what it leads to
function barriers(el) {
  const mast = (i, state) => `<g transform="translate(${34 + i * 63} 112)"><g class="mast ${state}" ${wait(1.6 + i * 0.12)}><path d="M-5 0L0 -92L5 0M-4 -18L3.4 -30M-3 -42L2.4 -52M0 -86L-20 0M0 -86L20 0"/><path d="M-9 -92H9M-9 -96v8M9 -96v8"/></g></g>`;
  el.innerHTML = `<div class="trio why">${card('Slow', stairs(false, 0.2) + '<path class="weeks" d="M6 136H254"/><text x="262" y="141">weeks</text>', 'Four jobs, one after another: collect the data, model the wind, add the turbines, count the money.', '2 to 6 weeks', 'for a first study of one place', [['Why', 'Experts do four jobs by hand, one after another.'], ['Leads to', '20 places take <strong>40 to 120 weeks</strong>. Work on the ground cannot start.']])}
    ${card('Costly', coins(5, 0.4), 'Twenty coins of 1,000 dollars. A first study of one place costs 5 to 20 of them.', '$5,000 to $20,000', 'for a first study of one place', [['Why', 'Each place is a new project for a consultant.'], ['Leads to', '20 places cost <strong>$100,000 to $400,000</strong>. Small companies can pay for only a few.']])}
    ${card('A guess', tiles(Array(6).fill('?'), 'coarse'), 'Weather data for the region comes in large squares that hide the coast and the storms.', '28 km squares', 'in world weather data', [['Why', 'It misses the local coast, monsoon wind up high, humid air and cyclone stops. We know of <strong>no public tool</strong> made for South and Southeast Asia.'], ['Leads to', 'Teams pick places by feeling.']])}</div>
    <figure class="mills"><svg viewBox="0 0 640 118" role="img" aria-label="Of ten masts that measure wind, six to seven stand on sites that fail.">${range(10).map(i => mast(i, i < 6 ? 'down' : i === 6 ? 'down half' : 'up')).join('')}</svg><figcaption><strong>Then comes a wind mast: $80,000 or more, and a year of waiting.</strong> On a wrong place both are lost. We estimate that this happens at 6 to 7 of 10 sites. And we found no free tool for Bangladesh that shows if the power would come at the hour people need it.</figcaption></figure>`;
}

// Solution: the same three problems, each with its answer, and a search anyone can start
function answer(el, { live }) {
  const cells = num(live.wind.area.cells), plan = name => live.grid.business.plans.find(p => p.name === name).usdPerMonth, farms = live.wind.error.farms;
  const was = (name, old) => `<s>${name}: ${old}</s>`;
  el.innerHTML = `<div class="trio why fixed">${card(was('Slow', '2 to 6 weeks'), stairs(true, 0) + JOBS.map((job, i) => `<rect class="quick fx" ${wait(1.6 + i * 0.12)} x="${6 + i * 6}" y="${4 + i * 31}" width="6" height="24" rx="2"/>`).join(''), 'The same four jobs, now done in one short run.', 'Seconds', 'for the whole sea', [['How', 'The data is ready before you ask. One run does all four jobs.'], ['Now', `<strong>${cells} places</strong> are compared at once, so none is left out.`]])}
    ${card(was('Costly', '$5,000 or more'), coins(0, 0) + `<circle class="cash fx-pop" ${wait(1.7)} cx="26" cy="14" r="3"/>`, 'Twenty empty coins of 1,000 dollars. Five checks cost a small part of the first coin.', `$${plan('Professional')} a month`, 'for 5 checks', [['How', 'Software does the repeated work. Experts look only at the best places.'], ['Now', `20 places fit in one month of the <strong>$${plan('Business')} plan</strong>. Small companies can compare too.`]])}
    ${card(was('A guess', 'wind data only'), tiles(['Depth', 'Coast', 'Borders', 'Storms', 'Monsoon', 'Air'], 'known'), 'For every place we know the depth, the distance to the coast, the borders, the storms, the wind of each month and the weight of the air.', 'Checked for our coast', '', [['How', `Local facts for each place, and an AI correction from <strong>${farms} US wind farms</strong>.`], ['Now', 'You see a careful number, an AI number and the usual error. The wind still comes from 28 km squares; finer steps are in our lab.']])}</div>
    <div class="brand">${LOGO}<p><strong>First the right place, then the right hour. Only then a mast.</strong><span class="ran" role="status">Try it: 100 MW, live on our server</span></p><button type="button" class="b is-main">Search our sea now</button></div>`;
  const button = el.querySelector('button'), says = el.querySelector('.ran');
  button.onclick = async () => {
    button.disabled = true; says.textContent = 'Searching…';
    const start = performance.now();
    try {
      const d = await Api.post('/site-design/try', { target_mw: 100 }, { auth: false }), s = (performance.now() - start) / 1000;
      says.innerHTML = `<b>${num(d.searched)} places in ${num(s, s < 1 ? 2 : 1)} seconds.</b> Best for 100 MW: ${esc(d.places[0].name)}`;
    } catch (err) { says.textContent = err.message; }
    button.disabled = false;
  };
}

// Why now: the gap to the target, and the calendar of one wind farm
function clock(el, { live }) {
  const f = live.grid.facts, p = live.grid.picture.perThousand, now = (p.hydro + p.solar + p.wind) / 10;
  const bars = [['Now', now, 'now'], ...f.renewTargets.map(([year, share]) => [year, share, 'goal'])], H = 200, y = v => v / 32 * H;
  const X = year => 20 + (year - 2027) * 145;
  const tasks = [['Choose the site', 2027, 2027.5, 'first'], ['Measure the wind', 2027.5, 2029, ''], ['Build', 2029, 2031, '']];
  const why = [['Demand', `Record of ${num(f.recordMw)} MW on ${esc(f.recordDay)}`], ['Sea', `The first ${num(f.seaFarmMw)} MW farm is being studied. None is built`], ['Data', 'Open weather, depth and storm records for every place'], ['AI', 'Can now search, compare and explain in plain words']];
  el.innerHTML = `<div class="clock-fig"><figure><h4>Electricity from sun, water and wind</h4><svg viewBox="0 0 400 262" role="img" aria-label="Now ${num(now)} percent. ${f.renewTargets.map(([yr, s]) => `Target for ${yr}: ${s} percent`).join('. ')}.">${bars.map(([name, v, cls], i) => `<g transform="translate(${30 + i * 125} ${H + 26})"><g class="col ${cls}" ${wait(0.3 + i * 0.5)}><rect x="0" y="${-y(v)}" width="88" height="${y(v)}" rx="5"/></g><text class="big" x="44" y="${-y(v) - 9}" text-anchor="middle">${num(v)} %</text><text x="44" y="25" text-anchor="middle">${name}</text></g>`).join('')}</svg></figure>
    <figure><h4>One wind farm, ready for the end of 2030</h4><svg viewBox="0 0 620 262" role="img" aria-label="Choose the site in early 2027, measure the wind for one and a half years, then build for two years.">${range(5).map(i => `<line class="grid" x1="${X(2027 + i)}" x2="${X(2027 + i)}" y1="6" y2="218"/>${i < 4 ? `<text x="${X(2027.5 + i)}" y="246" text-anchor="middle">${2027 + i}</text>` : ''}`).join('')}${tasks.map(([name, a, b, cls], i) => `<g class="fx-grow task ${cls}" ${wait(0.8 + i * 0.6)}><rect x="${X(a)}" y="${14 + i * 68}" width="${X(b) - X(a)}" height="54" rx="7"/></g><text class="task-name" x="${i ? X(a) + 16 : X(b) + 14}" y="${49 + i * 68}">${name}${i ? '' : ': now'}</text>`).join('')}</svg></figure></div>
    <ul class="reasons">${why.map(([name, text], i) => `<li class="fx-rise" ${wait(1.6 + i * 0.2)}><b>${name}</b><span>${text}</span></li>`).join('')}</ul>`;
}

// Market: the wind that is wanted, then who needs a site check
function demand(el, { live }) {
  const f = live.grid.facts, [from, to] = f.siteSoftwareUsdMillion, farms = Math.round(f.windTargetMw / f.windTodayMw);
  const steps = [['Clean power', `${num(f.renewGapMw)} MW`, `more needed to reach ${f.renewTargets[0][1]} % by ${f.renewTargets[0][0]}`, f.renewGapUrl], ['Site checks here', `About ${(farms - 1) * 10}`, `if each of the ${farms - 1} missing farms compares 10 places. For us 2,000 to 42,000 dollars, so other countries must follow`, '#market-demand'], ['Site software', `$${num(to[1])} million`, `a year worldwide by ${to[0]}. In ${from[0]}: $${from[1]} million`, f.siteSoftwareUrl]];
  el.innerHTML = `<figure class="bay"><p class="huge">${count(f.windTargetMw)}<span> MW</span></p><p class="of">of wind wanted in Bangladesh by 2030 (${out(f.windTargetUrl, 'source')}). Each turbine below is one plant like Cox's Bazar: one stands, ${farms - 1} are missing.</p>
    <svg viewBox="0 0 760 150" role="img" aria-label="${farms} wind plants: one stands, ${farms - 1} are not built yet.">${range(farms).map(i => mill(20 + i * 34.3, 118 + (i % 3) * 8, 0.56 + (i % 3) * 0.15, i ? 'ghost' : 'old', 0.4 + i * 0.07)).join('')}<path class="sea-a" d="M-60 132${'q15 -7 30 0t30 0'.repeat(15)}V150H-60Z"/></svg>
    <ol class="chain">${steps.map(([name, size, text, url], i) => `<li class="fx-rise" ${wait(1.1 + i * 0.45)}><small>${name}</small><b>${size}</b><span>${text} (${url[0] === '#' ? `<a href="${url}">our sum</a>` : out(url, 'source')})</span></li>`).join('')}</ol></figure>`;
}

// Traction: from 100 companies to the first customers
function connect(el, { live }) {
  const b = live.grid.business, [a, talks, demos, pilots, first] = b.firstYear.funnel.map(x => x[1]);
  let n = 0;
  const who = b.prospects.flatMap(([, size], k) => range(size).map(() => `<i class="p-${k} fx-pop" ${wait(0.1 + n++ * 0.01)}></i>`)).join('');
  const dots = (size, d) => range(size).map(i => `<i class="fx-pop" ${wait(d + i * 0.03)}></i>`).join('');
  const steps = [[a, 'Find', 'Industry groups, LinkedIn, energy events, introductions', 'December', who], [talks, 'Talk', 'How do you choose a site today?', 'January', dots(talks, 1.2)], [demos, 'Show', 'A live check of their own site', 'February', dots(demos, 2)], [pilots, 'Pilot', 'A paid test on a real project', 'From April', dots(pilots, 2.6)], [first, 'Keep', 'A monthly plan', 'From May', dots(first, 3)]];
  el.innerHTML = `<figure><ol class="reach">${steps.map(([size, name, text, when, marks], i) => `<li class="fx" ${wait(i * 0.5)}><small>${when}</small><b>${count(size)} <em>${name}</em></b><span>${text}</span><div class="crowd" aria-hidden="true">${marks}</div></li>`).join('')}</ol>
    <div class="legend keys">${b.prospects.map(([name, size], k) => `<span><i class="dot p-${k}"></i>${esc(name)} <b>${size}</b></span>`).join('')}</div>
    <ul class="ready"><li><b>Ready today</b><span>The software runs, with six of nine steps</span></li><li><b>Compared with reality</b><span>${live.wind.error.farms} US wind farms and the Cox\'s Bazar plant</span></li><li><b>Goal, November 2027</b><span>15 to 20 paying accounts in 2 countries</span></li></ul></figure>`;
}

// Competition: what a developer can buy today
const YES = '<i class="yes" role="img" aria-label="Yes">✓</i>', NO = '<i class="no" role="img" aria-label="No">–</i>';
function compare(el, { live }) {
  const price = live.grid.business.plans.find(p => p.name === 'Professional').usdPerMonth;
  const rows = [
    ['Answer in', 'Weeks', 'Days to weeks', '2 to 5 minutes', 'Seconds'],
    ['Price', 'From $5,000 a site', '€2,100 first year', '$49.99 a site', `$${price} a month, 5 sites (planned)`],
    ['Finds the place for you', YES, 'Not stated', NO, YES],
    ['Storms, depth, sea borders', YES, 'Not stated', 'Not stated', YES],
    ['Energy as a range', YES, YES, YES, YES, 1],
    ['Its power set against the country\'s day', 'Not stated', 'Not stated', 'Not stated', 'Simulated'],
    ['Cost and return', YES, 'Not stated', 'Separate tool', 'Same run', 1],
    ['Trusted by banks', YES, YES, 'Not stated', '<span>Not yet</span>'],
  ];
  el.innerHTML = `<figure><div class="wide-fig"><table class="versus-table"><thead><tr><td></td><th scope="col">Consultants</th><th scope="col">${out('https://wasp.dtu.dk/prices', 'WAsP')}<small>expert software</small></th><th scope="col">${out('https://windai.tech/', 'WindAI')}<small>online check</small></th><th scope="col" class="us">${LOGO}Aeolus AI</th></tr></thead><tbody>${rows.map(([name, a, b, c, us, more], r) => [name, [a, b, c, us], more, r]).map(([name, cells, more, r]) => `<tr class="fx${more ? ' more' : ''}" ${wait(0.3 + r * 0.25)}><th scope="row">${name}</th>${cells.map((c, i) => `<td${i === 3 ? ' class="us"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div><small class="swipe">Swipe sideways to see every column.</small></figure>`;
}

// Unique advantage: nine steps
const I = {
  place: '<path d="M4 34l12-16 8 10 6-7 14 13Z"/><path class="stroke" d="M4 41q5-4 10 0t10 0 10 0 10 0"/>', wind: '<path class="stroke" d="M4 17h24a6 6 0 1 0-6-6M4 25h34a6 6 0 1 1-6 6M4 33h18a5 5 0 1 1-5 5"/>',
  tune: '<path class="stroke" d="M8 14h32M8 24h32M8 34h32"/><circle cx="17" cy="14" r="5"/><circle cx="31" cy="24" r="5"/><circle cx="20" cy="34" r="5"/>', height: '<path class="stroke" d="M12 42V6M6 12l6-6 6 6M26 40h8M26 30h12M26 20h16"/>',
  air: '<path d="M24 5s13 15 13 24a13 13 0 0 1-26 0C11 20 24 5 24 5Z"/>', mill: '<path class="stroke" d="M24 44V20"/><path d="M24 20l-2-16h4ZM24 20l15 7-2 3ZM24 20L9 27l2 3Z"/>',
  energy: '<path d="M27 3L9 27h12l-3 18 20-26H25Z"/>', storm: '<path class="stroke" d="M24 24m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M24 10a14 14 0 0 0-14 14c0 9 6 15 15 18M24 38a14 14 0 0 0 14-14c0-9-6-15-15-18"/>', years: '<path class="stroke" d="M6 38L17 26l8 6L42 10M42 10H32M42 10v10"/>',
};
function nine(el, { live }) {
  const m = live.grid.year.methods, t = live.grid.year.drillsAllYear, g = live.grid.year.guard.ways;
  const steps = [['place', 'Place', 'Land or sea, depth, distance to the coast', 1], ['wind', 'Wind', '15 years and more, hour by hour', 1], ['tune', 'Local wind', 'Corrected with the Global Wind Atlas', 0], ['height', 'Height', 'AI finds the wind at the top of the tower', 0], ['air', 'Air', 'Warm, wet air is lighter and gives less power', 1], ['mill', 'Turbine', 'The best type for this wind', 1], ['energy', 'Energy', 'A year of power, corrected by AI', 1], ['storm', 'Storms', 'Strong cyclones near the site since 1980', 1], ['years', 'Next 10 years', 'A normal, a poor and a bad year', 0]];
  el.innerHTML = `<figure><ol class="nine">${steps.map(([icon, name, text, on], i) => `<li class="${on ? 'is-live' : 'is-lab'} fx-rise" ${wait(0.2 + i * 0.28)}><em>${i + 1}</em><svg viewBox="0 0 48 48" aria-hidden="true">${I[icon]}</svg><b>${name}</b><span>${text}</span><small>${on ? 'In the live platform' : 'In our lab version'}</small></li>`).join('')}<li class="goal fx-pop" ${wait(2.9)}><b>Report</b><span>Energy, risk and money on one page</span></li></ol>
    <ul class="ready"><li><b>${num(m.both.peakCutMw)} MW off the highest hour</b><span>on average, in a replay of ${t.days} days with virtual wind. Same planner without AI: ${num(m.week.peakCutMw)}. Best simple rule: ${num(m.betterRule.peakCutMw)}</span></li><li><b>One timetable a month is nearly enough</b><span>${num(m.timetable.peakCutMw)} MW, with no daily message</span></li><li><b>The AI is the guard: ${num(Math.min(g.ai.wholeDay15, g.ai.wholeDayLow15))} of 100</b><span>false days noticed, if a whole day is 15 % wrong. A plain formula: ${num(Math.max(g.formulaStrict.wholeDay15, g.formulaStrict.wholeDayLow15))}. Small or slow errors can pass</span></li></ul></figure>`;
}

// Go-to-market: the order of countries, on a map
const STEP = 10, SHAPE = 0.94, P = ([lat, lon]) => [((lon - LAND.west) / LAND.step * STEP * SHAPE), ((LAND.north - lat) / LAND.step * STEP)];
function route(el, { live }) {
  const b = live.grid.business, s = Object.fromEntries(b.services.map(x => [x.name, x.usd])), check = s['One site check'], plan = name => b.plans.find(p => p.name === name).usdPerMonth;
  const stops = [
    { name: 'Bangladesh', at: [23.7, 90.4], side: 1, when: 'Now', why: '<strong>20 % clean power by 2030</strong>, a sea without wind farms, and our data is ready' },
    { name: 'India', at: [14.5, 78], side: -1, when: 'From June 2027', why: `<strong>${out('https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287725', '57 GW of wind')}</strong> already, so many developers, on the same bay` },
    { name: 'Vietnam', at: [13.5, 108.3], side: 1, when: 'From September 2027', why: `<strong>${out('https://www.dfdl.com/insights/legal-and-tax-updates/vietnam-pdp-8-revised-vietnams-2030-installed-power-capacity-targets/', '26 GW or more')}</strong> of wind planned by 2030, much of it on the coast` },
    { name: 'Philippines', at: [15.5, 121], side: -1, up: 32, when: 'From September 2027', why: `Its <strong>${out('https://offshorewind.biz/2026/07/30/philippines-sets-new-timeline-for-recalibrated-offshore-wind-auction-targets-december-2026-bidding', 'first sea wind auction')}</strong>, 3.3 GW, in a typhoon zone` },
    { name: 'Sri Lanka', at: [7.6, 80.7], side: -1, from: 1, when: 'Later', why: 'Windy coast, small market: with a local partner' },
  ].map((c, i) => ({ ...c, n: i + 1, xy: P(c.at) }));
  const W = LAND.rows[0].length * STEP * SHAPE, H = LAND.rows.length * STEP;
  const land = LAND.rows.map((r, y) => [...r].map((c, x) => (c === '#' ? `M${(x * STEP * SHAPE + 4.7).toFixed(1)} ${y * STEP + 5}h.01` : '')).join('')).join('');
  const bow = (p, q) => `M${p[0]} ${p[1]}Q${(p[0] + q[0]) / 2} ${(p[1] + q[1]) / 2 + 26} ${q[0]} ${q[1]}`;
  const ladder = [['First', `$${check[0]} to $${check[1]}`, 'one site check'], ['Then', `$${plan('Professional')} a month`, 'one engineer'], ['Then', `$${plan('Business')} a month`, 'the team'], ['Later', `$${plan('Enterprise')}+ a month`, 'the whole company']];
  el.innerHTML = `<div class="route-fig"><figure><svg class="asia" viewBox="0 40 ${W} ${H - 40}" role="img" aria-label="Map of South and Southeast Asia. Order: ${stops.map(c => c.name).join(', ')}."><path class="land" d="${land}"/>${stops.slice(1).map((c, i) => `<path class="hop draw" pathLength="1" style="--d:${(0.5 + i * 0.6).toFixed(1)}s" d="${bow(stops[c.from ?? i].xy, c.xy)}"/>`).join('')}${stops.map((c, i) => `<g class="fx-pop" ${wait(0.3 + i * 0.6)}><circle class="stop${i ? '' : ' is-first'}" cx="${c.xy[0]}" cy="${c.xy[1]}" r="17"/><text class="no-text" x="${c.xy[0]}" y="${c.xy[1] + 7}" text-anchor="middle">${c.n}</text><text class="land-name" x="${c.xy[0] + (c.up ? 40 : c.side * 24)}" y="${c.xy[1] + 7 - (c.up || 0)}" text-anchor="${c.side > 0 ? 'start' : 'end'}">${c.name}</text></g>`).join('')}</svg></figure>
    <ol class="stops">${stops.map((c, i) => `<li class="fx" ${wait(0.4 + i * 0.6)}><em>${c.n}</em><div><b>${c.name}</b> <small>${c.when}</small><span>${c.why}</span></div></li>`).join('')}</ol></div>
    <figure><h4>How one customer grows</h4><ol class="grows">${ladder.map(([when, size, text], i) => `<li class="fx-rise" style="--d:${(1 + i * 0.3).toFixed(1)}s;--up:${i}"><small>${when}</small><b>${size}</b><span>${text}</span></li>`).join('')}</ol></figure>`;
}

// Problem: what the real plant was expected to make, and what it makes
function promise(el, { live }) {
  const c = live.wind.check, n = 22, real = c.measured.gwhPerYear, hoped = c.plant.expectedGwhPerYear, turning = Math.round(n * real / hoped);
  const row = (on, d) => `<svg viewBox="0 0 1100 118" aria-hidden="true">${range(n).map(i => mill(26 + i * 49.8, 114, 0.86, i < on ? '' : 'ghost', d + i * 0.05)).join('')}</svg>`;
  el.innerHTML = `<figure class="promise" role="img" aria-label="Cox's Bazar wind plant: ${num(hoped)} gigawatt hours a year planned, ${num(real)} made."><div><p><b>${count(hoped)} GWh</b> a year were planned at Cox's Bazar</p>${row(n, 0.2)}</div><div class="real"><p><b>${count(real)} GWh</b> a year are really made</p>${row(turning, 1.4)}</div></figure>
    <ul class="ready"><li><b>As if ${turning} to ${Math.round(n * real / c.otherPlanGwhPerYear)} of ${n} turbines worked</b><span>Cox's Bazar, 60 MW. There are two plans, so we show a range</span></li><li><b>BDT ${num(Math.round((c.otherPlanGwhPerYear - real) * c.plant.tariffUsdPerKwh * c.plant.bdtPerUsd / 10) * 10)} to ${num(Math.round((hoped - real) * c.plant.tariffUsdPerKwh * c.plant.bdtPerUsd / 10) * 10)} million a year</b><span>of electricity that is not made or sold</span></li><li><b>A plant cannot move</b><span>It stands there for 20 years or more</span></li></ul>`;
}

// Business model: what a developer pays, before the big money is spent
function prices(el, { live }) {
  const b = live.grid.business, price = b.plans.find(p => p.name === 'Business').usdPerMonth, own = b.businessPlanCostUsdPerMonth, tall = [54, 92, 130, 170];
  const R = 52, L = 2 * Math.PI * R, top = 80000, one = b.services.map(s => [s.name, s.usd]);
  el.innerHTML = `<div class="money"><figure><h4>Every month</h4><ol class="ladder">${b.plans.map((p, i) => `<li class="fx-rise" ${wait(0.15 + i * 0.18)}><b>${p.usdPerMonth ? `$${num(p.usdPerMonth)}${p.usdPerMonthHigh ? '+' : ''}` : 'Free'}</b><div style="height:${tall[i]}px"><strong>${esc(p.name)}</strong></div><span>${esc(p.gets)}</span></li>`).join('')}</ol></figure>
    <figure class="ring-fig"><h4>What we keep of one Business plan</h4><svg viewBox="0 0 140 140" role="img" aria-label="Of ${price} dollars, about ${own} pay for servers and data and ${price - own} are left."><circle class="r-own" cx="70" cy="70" r="${R}"/><circle class="r-keep" cx="70" cy="70" r="${R}" stroke-dasharray="${(L * (1 - own / price)).toFixed(1)} ${L.toFixed(1)}" style="--len:${L.toFixed(1)}" transform="rotate(-90 70 70)"/><text class="mid" x="70" y="79" text-anchor="middle">$${price - own}</text></svg><figcaption>of $${price}. About $${own} pays for servers and data.</figcaption></figure>
    <figure class="single"><h4>Or once, without a plan</h4><ul>${one.map(([name, [lo, hi]], i) => `<li class="fx" ${wait(0.9 + i * 0.2)}><b>$${num(lo)} to $${num(hi)}</b><span>${esc(name)}</span></li>`).join('')}<li class="mast-cost fx" ${wait(1.9)}><b>$${num(top)} or more</b><span>One wind mast (${out('https://windai.tech/blog/wind-resource-assessment-guide', 'source')}). Check first, then pay for this</span></li></ul></figure></div>`;
}

// Thank you: three facts to remember, the sea with turbines, and the people to ask
function thanks(el, { live, doc }) {
  const facts = [[num(live.wind.area.cells), 'places in our sea, compared in seconds'], [num(live.grid.alone.days), 'real days of the country, to test the hour'], ['1st', 'check, before anyone pays for a mast']];
  const here = globalThis.location, at = !here || ['localhost', '127.0.0.1'].includes(here.hostname) ? '' : `${here.host}/docs`;
  el.innerHTML = `<figure class="bye"><ul class="ready">${facts.map(([n, text], i) => `<li class="fx-rise" ${wait(0.3 + i * 0.25)}><b>${n}</b><span>${text}</span></li>`).join('')}</ul>
    <svg viewBox="0 0 1100 196" role="img" aria-label="Wind turbines turning in the sea.">${range(13).map(i => mill(44 + i * 84, 176 + (i % 3) * 4, 1.02 + (i % 3) * 0.2, '', 0.5 + i * 0.07)).join('')}<path class="sea-a" d="M-60 172${'q15 -7 30 0t30 0'.repeat(21)}V196H-60Z"/></svg>
    ${doc.team.length ? `<ul class="ask-us">${doc.team.map((m, i) => `<li class="fx" ${wait(1.1 + i * 0.12)}><b>${esc(m.name)}</b><span>${esc(m.role)}</span>${m.email ? `<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : ''}</li>`).join('')}</ul>` : ''}${at ? `<p class="where">${esc(at)}</p>` : ''}</figure>`;
}

/** [name, label in the admin panel, draw, live block it needs] */
// From site to grid: how the two dashboards answer the power cuts together
async function bridge(el, { live }) {
  const ask = windMw => Api.post('/demand/plan', { day: '2026-09-23', windMw }, { auth: false }), [one, ten] = await Promise.all([ask(100), ask(1000)]);
  const all = ten.savings.outageMwh, a = one.savings.wind.outageAvoidedMwh, b = ten.savings.wind.outageAvoidedMwh, c = ten.savings.total.outageAvoidedMwh, m = live.grid.year.methods, pc = v => num(100 * v / all);
  const steps = [
    ['place', 'The gap', `${num(all / 1000, 1)} GWh`, 'needed on this day, but never supplied', ''],
    ['mill', 'Wind Power Dashboard', 'Where?', 'You choose the place. It works out energy, cost and risk', '/dashboard'],
    ['energy', 'Grid Planner Dashboard', 'What does it bring?', 'Your site joins the national grid, hour by hour', '/grid/'],
    ['tune', 'Aeolus AI suggests', 'What is still missing?', 'How many farms more, and which use can wait', '/grid/'],
  ];
  const rows = [['Today', 0, 0, 0], ['One site, 100 MW', a, 0, 0], ['Ten sites', a, b - a, 0], ['Ten sites and moved use', a, b - a, c - b]];
  el.innerHTML = `<figure class="bridge"><ol class="bridge-steps">${steps.map(([icon, name, big, text, url], i) => `<li class="fx-rise" ${wait(0.2 + i * 0.5)}><svg viewBox="0 0 48 48" aria-hidden="true">${i ? I[icon] : '<path d="M24 5a14 14 0 0 0-8 25v5h16v-5a14 14 0 0 0-8-25ZM17 38h14v4H17Z"/><path class="stroke" d="M7 43L41 7"/>'}</svg><small>${name}</small><b>${big}</b><span>${text}</span>${url && i < 3 ? `<a href="${url}" target="_blank" rel="noopener">Open it</a>` : ''}</li>`).join('')}</ol>
    <div class="bridge-bars" role="img" aria-label="Part of the power cuts of 23 September that would end: one site ${pc(a)} percent, ten sites ${pc(b)}, with moved use ${pc(c)}.">${rows.map(([name, x, y, z], i) => `<div class="fx" ${wait(2 + i * 0.45)}><span>${name}</span><p><i class="s" style="width:${100 * x / all}%"></i><i class="w" style="width:${100 * y / all}%"></i><i class="m" style="width:${100 * z / all}%"></i></p><b>${i ? `${pc(x + y + z)} % of the cuts end` : 'All cuts stay'}</b></div>`).join('')}</div>
    <p class="bridge-year fx" ${wait(4)}>Over ${num(live.grid.year.days)} days, windy or not: <b>${num(m.wind.outageAvoidedPct)} %</b> with ten sites, <b>${num(m.both.outageAvoidedPct)} %</b> with moved use, if oil plants can give more.</p></figure>`;
}

export const PITCH_WIND = [
  ['pitch-bridge', 'Figure: from a wind site to the power grid', bridge, 'grid'],
  ['pitch-promise', 'Figure: the real plant, expected and made', promise, 'wind'],
  ['pitch-prices', 'Figure: prices for site checks', prices, 'grid'],
  ['pitch-barriers', 'Figure: why it is slow, costly and a guess, and ten masts', barriers],
  ['pitch-answer', 'Figure: the answer to each of the three problems, with a live search', answer, ['grid', 'wind']],
  ['pitch-clock', 'Figure: the 2030 target and the time a farm needs', clock, 'grid'],
  ['pitch-demand', 'Figure: the wind that is wanted and who needs a site check', demand, 'grid'],
  ['pitch-connect', 'Figure: from 100 companies to first customers', connect, ['grid', 'wind']],
  ['pitch-compare', 'Table: consultants, WAsP, WindAI and us', compare, 'grid'],
  ['pitch-nine', 'Figure: nine steps to a report', nine, 'grid'],
  ['pitch-route', 'Map: the order of countries', route, 'grid'],
  ['pitch-thanks', 'Figure: thank you, with the team', thanks, ['grid', 'wind']],
];
