/**
 * Grid Planner Dashboard: one real day of Bangladesh with virtual wind farms, in four steps.
 * Left: what to choose. Middle: the real grid on a map, hour by hour. Right: the chosen step.
 */
import { Api, dayName, esc, hourName, hourRanges, num, timeName, toast } from '../docs/util.js';
import { hourAt, hourPanel } from '../docs/hour.js';
import { SAID, hourRows, linesOf, logBlock, message, saveFile, tryToBreak } from '../docs/demo.js';
import { loadAtlas } from '../docs/wind.js';
import { GridMap, VOLTAGES } from './map.js';
import { CHART, STEPS, firstHour, hourBars, hourOnMap, stepView, whoMoves, x, yearView } from './panels.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const FARM_MW = 100, MAX_WIND = 1000, DEFAULT_DAY = '2026-09-23', SWEEP_MS = 260;
const icons = () => window.lucide?.createIcons();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let a, days, facts, map, atlas, plan = null, day = '', step = 'usage', hour = null, lang = 'bn', turn = 0, log = null, timer = 0, playing = '';
const inputs = { windMw: MAX_WIND, maxAddedMw: 900, blockedHours: [], careful: false };
const wanted = () => ({ ...(day ? { day } : {}), ...inputs });
const hourNow = () => hour ?? firstHour(plan);

// --- left: the choices --------------------------------------------------------------------
function dayList() {
  const row = (key, name, sub, cls = '') => `<button type="button" class="day ${cls}" data-day="${key}" aria-pressed="${key === day}"><i></i><span><b>${name}</b><small>${esc(sub)}</small></span></button>`;
  $('#daySec').innerHTML = `<div class="sec-h"><h3>Day</h3></div>${row('', 'Today, live', 'The grid log as it is published', 'is-live')}${days.suggested.map(d => row(d.day, dayName(d.day), d.why)).join('')}
    <label class="field other"><span class="flabel">Any other day of 2026</span><input class="input" type="date" min="${days.days[0]}" max="${days.days.at(-1)}" value="${day && !days.suggested.some(d => d.day === day) ? day : ''}"></label>`;
}

const LAST = [23, ...Array(23).keys()];
function choices() {
  const month = plan ? Number(plan.day.slice(5, 7)) : 0, inSeason = l => !month || !l.months || l.months.includes(month), open = $('#moveSec details')?.open;
  $('#windSec').innerHTML = `<div class="sec-h"><h3>New wind farms at sea</h3></div><div class="field"><label><span data-farms>${num(inputs.windMw / FARM_MW)} farms of ${FARM_MW} MW</span><span class="val">${num(inputs.windMw)} MW</span></label><input type="range" min="0" max="${MAX_WIND}" step="${FARM_MW}" value="${inputs.windMw}" data-wind aria-label="New wind farms at sea, megawatts" style="--p:${inputs.windMw / MAX_WIND * 100}%"></div><p class="note">Virtual. They stand at the best places of our Sea Atlas.</p>`;
  $('#moveSec').innerHTML = `<div class="sec-h"><h3>Use that can move</h3></div>${a.loads.map(l => `<div class="field${inSeason(l) ? '' : ' is-off'}"><label><span>${esc(l.name)}</span><span class="val">${inSeason(l) ? `${num(inputs[l.key])} MW` : 'not in season'}</span></label><input type="range" min="0" max="${l.max}" step="25" value="${inputs[l.key]}" data-in="${l.key}" aria-label="${esc(l.name)}, megawatts" title="${esc(l.basis)}" style="--p:${inputs[l.key] / l.max * 100}%" ${inSeason(l) ? '' : 'disabled'}></div>`).join('')}
    <details class="fold"${open ? ' open' : ''}><summary>Closed hours <small>${inputs.blockedHours.length ? esc(hourRanges(inputs.blockedHours)) : 'none'}</small></summary><p class="note">In these hours no use may be added.</p><div class="hrs" role="group" aria-label="Hours in which no use may be added">${LAST.map(h => `<button type="button" data-shut="${h}" aria-pressed="${inputs.blockedHours.includes(h)}">${hourName(h)}</button>`).join('')}</div></details>`;
  $('#roomSec').innerHTML = `<div class="sec-h"><h3>The control room decides</h3></div><div class="seg" role="group" aria-label="Kind of plan"><button type="button" data-careful="" class="${inputs.careful ? '' : 'on'}" aria-pressed="${!inputs.careful}">Normal plan</button><button type="button" data-careful="1" class="${inputs.careful ? 'on' : ''}" aria-pressed="${inputs.careful}" title="Adds nothing in hours that had power cuts the day before">Careful plan</button></div>
    <button type="button" class="btn block${inputs.maxAddedMw ? ' danger' : ' primary'}" data-stop aria-pressed="${!inputs.maxAddedMw}">${inputs.maxAddedMw ? 'Stop: move nothing' : 'Stopped. Start again'}</button>`;
}

// --- right: the step ------------------------------------------------------------------------
function draw() {
  for (const b of $$('.analysis-rail [data-step]')) b.setAttribute('aria-pressed', String(b.dataset.step === step && !document.body.classList.contains('right-closed')));
  for (const b of $$('#daySec [data-day]')) b.setAttribute('aria-pressed', String(b.dataset.day === day));
  const at = STEPS.findIndex(s => s[0] === step), view = $('#stepView');
  $('#prevStep').disabled = at === 0; $('#nextStep').innerHTML = at < 0 || at === 3 ? 'Back to step 1' : `Next: ${STEPS[at + 1][1]}`;
  if (!plan) return;
  const why = days.suggested.find(d => d.day === plan.day)?.why;
  $('#crumb').innerHTML = `<b>${dayName(plan.day)}</b><span>${plan.isReplay ? 'Replay of a real day' : `Live. Log read ${timeName(plan.readAt)}`}${plan.weatherFrom === 'MET Norway' ? '. Weather: MET Norway (CC BY 4.0), wind at turbine height estimated from 10 m' : ''}</span>`;
  $('#crumb').title = why || '';
  const open = [...view.querySelectorAll('details[open]')].map(d => d.className);
  view.innerHTML = step === 'year' ? yearView(plan, facts) : stepView(plan, step, facts);
  for (const d of view.querySelectorAll('details')) if (open.includes(d.className)) d.open = true;
  $('#hours').innerHTML = hourBars(plan, mapStep()); $('#timeline').dataset.step = mapStep();
  showMessage(); showLog(); showHour();
}
/** The view of the whole year keeps the last step on the map. */
let lastStep = 'usage';
const mapStep = () => (step === 'year' ? lastStep : step);

function showMessage() {
  const at = $('#stepView [data-msg]');
  if (!at) return;
  at.lang = lang; at.innerHTML = message(plan, lang);
  for (const b of $$('#stepView [data-lang]')) { b.classList.toggle('on', b.dataset.lang === lang); b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); }
}

/** One hour at the same time on the map, under it and in the charts. */
function showHour() {
  if (!plan) return;
  const h = hourNow(), s = mapStep(), now = hourOnMap(plan, s, h);
  $('#nowHour').textContent = hourName(h); $('#nowBig').textContent = now.big; $('#nowBig').className = now.tone; $('#nowText').textContent = now.text; $('#nowWind').textContent = now.wind;
  map?.setHour(now);
  for (const b of $$('#hours i')) b.classList.toggle('is-now', Number(b.dataset.h) === h);
  const slider = $('#hours'); slider.setAttribute('aria-valuenow', h); slider.setAttribute('aria-valuetext', `${hourName(h)}. ${now.big}, ${now.text}`);
  const view = $('#stepView'), svg = view.querySelector('.day-chart[data-lo]');
  if (!svg) return;
  const { T, B, H } = CHART, lo = Number(svg.dataset.lo), hi = Number(svg.dataset.hi);
  for (const c of view.querySelectorAll('.cross')) { c.setAttribute('x1', x(h)); c.setAttribute('x2', x(h)); }
  svg.querySelector('.dots').innerHTML = linesOf(plan, step).filter(l => l.values[h] != null).map(l => `<circle class="${l.cls}" cx="${x(h)}" cy="${(T + (hi - l.values[h]) / (hi - lo) * (H - T - B)).toFixed(1)}" r="3.2"/>`).join('');
  for (const r of view.querySelectorAll('.is-bars rect')) r.classList.toggle('is-now', Number(r.dataset.h) === h);
  view.querySelector('[data-hour-panel]').innerHTML = hourPanel(h, hourRows(plan, step, h));
  const who = view.querySelector('[data-who]'); if (who) who.innerHTML = whoMoves(plan, h);
}

async function showLog() {
  const show = () => { const at = $('#stepView [data-log]'); if (at && log && plan) at.innerHTML = logBlock(log, plan, Api.signedIn); };
  if (!$('#stepView [data-log]')) return;
  show();
  try { log = await Api.get('/demand/decisions', { auth: false }); show(); } catch { const at = $('#stepView [data-log]'); if (at && !log) at.innerHTML = '<p class="note">The decision log cannot be read right now.</p>'; }
}
async function decide(button) {
  const decision = button.dataset.decide, about = !['stopped', 'started'].includes(decision);
  button.disabled = true;
  try {
    log = await Api.post('/demand/decisions', { decision, ...(about ? { plan: wanted() } : {}) });
    toast(`${SAID[decision]}. Written to the log.`);
    if (decision === 'data_checked') await load(); else draw();
  } catch (err) { button.disabled = false; toast(err.message); }
}

// --- data ------------------------------------------------------------------------------------
async function load() {
  const mine = ++turn, view = $('#stepView');
  map?.hush();
  view.classList.add('is-busy');
  try {
    const got = await Api.post('/demand/plan', wanted());
    if (mine !== turn) return;
    const kept = facts.sealed.find(r => r.day === got.day && r.unchanged && r.beforeTheDay), season = plan?.day !== got.day;
    plan = kept && !got.usage ? { ...got, sealed: kept.forecast } : got;
    if (season) choices(); // some uses exist only in their season
    draw();
  } catch (err) {
    if (mine !== turn) return;
    plan = null; stop(); draw(); $('#crumb').textContent = ''; $('#nowBig').textContent = 'No plan'; $('#nowText').textContent = $('#nowWind').textContent = ''; $('#hours').innerHTML = '';
    view.innerHTML = `<div class="empty">${esc(err.message)}<br><button type="button" class="btn sm" data-again>Try again</button></div>`;
  } finally { if (mine === turn) view.classList.remove('is-busy'); }
}
function farms() {
  if (atlas && map) map.setFarms(atlas.order.slice(0, inputs.windMw / FARM_MW).map(i => ({ lat: atlas.lat[i], lon: atlas.lon[i] })));
}

function setStep(next) { map?.hush(); if (next !== 'year') lastStep = next; step = next; document.body.classList.remove('right-closed'); $('.panel.right .panel-scroll').scrollTop = 0; $('#stepView').scrollTop = 0; draw(); }

// --- play: the hours run, and with `all` also the four steps -----------------------------------
function stop() {
  clearInterval(timer); timer = 0; playing = '';
  $('#playAll span').textContent = 'Play the simulation'; $('#playDay').classList.remove('is-on'); $('#playDay').setAttribute('aria-label', 'Play the 24 hours');
}
function play(kind) {
  if (playing === kind) return stop();
  stop();
  if (!plan) return;
  playing = kind;
  if (kind === 'all') { $('#playAll span').textContent = 'Stop'; setStep('usage'); } else { $('#playDay').classList.add('is-on'); $('#playDay').setAttribute('aria-label', 'Stop'); }
  if (kind === 'all' && calm) { timer = setInterval(() => { const next = STEPS[STEPS.findIndex(s => s[0] === step) + 1]; if (!next) return stop(); setStep(next[0]); }, 6000); return; }
  let h = -3; hour = 0; showHour();
  timer = setInterval(() => {
    h++;
    if (h < 0) return; // a moment to read the title
    if (h < 24) { hour = h; showHour(); return; }
    if (h < 28) { hour = null; showHour(); return; } // rests on the evening peak
    const next = kind === 'all' && STEPS[STEPS.findIndex(s => s[0] === step) + 1];
    if (!next) return stop();
    h = -3; hour = 0; setStep(next[0]);
  }, SWEEP_MS);
}

// --- what a press does -------------------------------------------------------------------------
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !facts) return;
  const d = b.dataset;
  if (b.id === 'playAll') return play('all');
  if (b.id === 'playDay') return play('day');
  if (d.step) { stop(); if (d.step === step && !document.body.classList.contains('right-closed') && innerWidth > 900) { document.body.classList.add('right-closed'); draw(); } else setStep(d.step); }
  if (b.id === 'nextStep' || b.id === 'prevStep') { stop(); const at = STEPS.findIndex(s => s[0] === step); setStep(STEPS[b.id === 'prevStep' ? Math.max(0, at - 1) : at < 0 || at === 3 ? 0 : at + 1][0]); }
  if (d.day != null) { stop(); day = d.day; $('#daySec [type=date]').value = ''; load(); }
  if (d.careful != null) { stop(); inputs.careful = !!d.careful; choices(); load(); }
  if ('stop' in d) { stop(); inputs.maxAddedMw = inputs.maxAddedMw ? 0 : 900; choices(); load(); }
  if (d.shut) { stop(); const h = Number(d.shut), shut = inputs.blockedHours; inputs.blockedHours = shut.includes(h) ? shut.filter(v => v !== h) : [...shut, h]; choices(); $(`[data-shut="${h}"]`).focus(); load(); }
  if (d.turn && plan) { stop(); hour = (hourNow() + Number(d.turn) + 24) % 24; showHour(); $(`#stepView [data-turn="${d.turn}"]`)?.focus(); }
  if (d.zone && b.closest('#stepView')) map.showZone(d.zone);
  if (d.lang) { lang = d.lang; showMessage(); }
  if (d.decide) { stop(); decide(b); }
  if ('drills' in d) { stop(); tryToBreak(b, plan?.isReplay ? plan.day : '').then(() => { for (const link of $$('#stepView a[href^="#"]')) { link.href = `/docs${link.hash}`; link.target = '_blank'; } }); }
  if ('again' in d) load();
  if (d.take && plan) { b.disabled = true; saveFile(d.take, wanted(), plan.planId).catch(err => toast(err.message)).finally(() => { b.disabled = false; }); }
  if (d.base) { for (const o of $$('[data-base]')) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); } map.setBase(d.base); }
  if (b.id === 'homeBtn') map.home();
  if (b.id === 'toggleLeft') document.body.classList.toggle('left-collapsed');
  if (b.id === 'businessBtn') { stop(); const box = $('#business'); if (!box.querySelector('iframe').src) box.querySelector('iframe').src = '/grid/business/'; box.showModal(); }
  if (b.id === 'businessClose') $('#business').close();
});

let wait;
document.addEventListener('input', e => {
  const t = e.target;
  if ('layer' in t.dataset) { map.toggle(t.dataset.layer, t.checked); return; }
  if (t.type !== 'range' || !facts) return;
  stop();
  if ('wind' in t.dataset) { inputs.windMw = Number(t.value); $('[data-farms]').textContent = `${num(inputs.windMw / FARM_MW)} farms of ${FARM_MW} MW`; farms(); } else inputs[t.dataset.in] = Number(t.value);
  t.style.setProperty('--p', `${t.value / t.max * 100}%`); t.closest('.field').querySelector('.val').textContent = `${num(t.value)} MW`;
  clearTimeout(wait); wait = setTimeout(load, 220);
});
document.addEventListener('change', e => {
  if (e.target.type !== 'date' || !e.target.value) return;
  if (!days.days.includes(e.target.value)) { toast('The grid log has gaps on that day. Pick another one.'); return; }
  stop(); day = e.target.value; load();
});
document.addEventListener('pointermove', e => {
  const svg = e.target.closest?.('#stepView .day-chart');
  if (!svg || !plan || playing) return;
  const h = hourAt(e, svg, CHART); if (h !== hour) { hour = h; showHour(); }
});

function timeline() {
  const bar = $('#hours'), pick = e => { const b = bar.getBoundingClientRect(), h = Math.min(23, Math.max(0, Math.floor((e.clientX - b.left) / b.width * 24))); if (h !== hour) { hour = h; showHour(); } };
  bar.onpointerdown = e => { if (!plan) return; stop(); bar.setPointerCapture(e.pointerId); pick(e); bar.onpointermove = pick; };
  bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
  bar.onkeydown = e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], to = { Home: 0, End: 23 }[e.key];
    if (!plan || (by == null && to == null)) return;
    e.preventDefault(); stop(); hour = to ?? (hourNow() + by + 24) % 24; showHour();
  };
}

// --- account and settings: the same sign-in as the Wind Power Dashboard ------------------------
function account() {
  const show = (problem = '') => {
    $('#authStatusBtn').classList.toggle('is-signed-in', Api.signedIn); $('#authStatusLabel').textContent = Api.signedIn ? 'Signed in' : 'Sign in';
    $('#accountText').textContent = Api.signedIn ? 'Signed in. You can approve, reject or stop a plan in step 3.' : 'Sign in to approve, reject or stop a plan.';
    $('#loginForm').hidden = Api.signedIn; $('#signOutBtn').hidden = !Api.signedIn; $('#loginError').textContent = problem; $('#loginError').hidden = !problem;
  };
  $('#loginForm').onsubmit = async e => {
    e.preventDefault(); const go = $('#loginSubmit'); go.disabled = true;
    try { const problem = await Api.login($('#loginEmail').value.trim(), $('#loginPassword').value); show(problem); if (!problem) { $('#loginForm').reset(); $('#settingsMenu').hidePopover?.(); } } catch (err) { show(err.friendlyMessage || err.message); }
    go.disabled = false;
  };
  $('#signOutBtn').onclick = () => Api.logout();
  Api.onChange(() => { show(); if (plan && step === 'plan') showLog(); });
  const theme = $('#themeToggle'); theme.checked = true;
  theme.onchange = () => { document.documentElement.dataset.theme = theme.checked ? 'dark' : 'light'; };
  show();
}

const legend = km => `<details${innerWidth > 900 ? ' open' : ''}><summary>On the map</summary><div>${[400, 230, 132].map(v => `<label><input type="checkbox" data-layer="${v}" checked><i class="line" style="--c:${VOLTAGES[v].colour};--w:${VOLTAGES[v].width + 0.6}px"></i>${v} kV lines<small>${num(km[v])} km</small></label>`).join('')}<label><input type="checkbox" data-layer="subs" checked><i class="ring"></i>Substations</label><label><input type="checkbox" data-layer="plants"><i class="dot"></i>Power plants</label><label><input type="checkbox" data-layer="zones" checked><i class="zoned"></i>Zones: use and cuts</label><label><input type="checkbox" data-layer="farms" checked><i class="mill"></i>New wind, virtual</label><small class="by">Lines: © OpenStreetMap</small></div></details>`;

async function start() {
  const view = $('#stepView');
  view.innerHTML = '<p class="wait">Loading the grid log…</p>';
  try {
    let year, sealed, grid;
    [a, days, facts, year, sealed, grid] = await Promise.all([Api.get('/demand/assumptions'), Api.get('/demand/days'), Api.get('/demand/backtest'), Api.get('/demand/wind-backtest'), Api.get('/demand/sealed').then(r => r.days).catch(() => []), fetch('/data/bd-grid.json').then(r => r.json())]);
    facts = { ...facts, year, sealed };
    Object.assign(inputs, Object.fromEntries(a.loads.map(l => [l.key, l.mw])));
    day = days.suggested.find(d => d.day === DEFAULT_DAY)?.day || days.days.at(-1);
    dayList(); choices(); $('#mapLegend').innerHTML = legend(grid.km);
    try { map = new GridMap($('#map'), grid, year.zones); } catch { $('#map').innerHTML = '<div class="empty">This browser cannot draw the map (WebGL is off). The simulation still works.</div>'; }
    const first = load();
    if (map) { await map.ready; loadAtlas().then(d => { atlas = d; farms(); showHour(); }).catch(() => toast('The places of the wind farms cannot be loaded right now.')); }
    await first;
  } catch (err) {
    facts = null;
    view.innerHTML = `<div class="empty">The planner cannot be reached. ${esc(err.message)}<br><button type="button" class="btn sm" id="retry">Try again</button></div>`;
    $('#retry').onclick = start;
  }
}
if (innerWidth <= 1100 && innerWidth > 900) document.body.classList.add('left-collapsed');
icons(); account(); timeline(); start();
