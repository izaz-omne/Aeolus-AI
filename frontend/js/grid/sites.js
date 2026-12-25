/**
 * The sites that a person built in the Wind Power Dashboard, seen from the power grid: what they bring on the chosen
 * day, and which plan Aeolus AI suggests with them. The numbers come from the planner's own API; nothing is estimated here
 * except the wind of a site, which is read from the closest point of the Sea Atlas.
 */
import { bdt, dayName, esc, hourName, hourRanges, num, plural } from '../docs/util.js';
import { km, nearest } from './map.js';

export const STORE = 'aeolus.gridSites', MAX_SITES_MW = 1000, NEAR_KM = 25, STEPS_MW = [0, 300, 600, 1000];

/** What the Wind Power Dashboard left in this browser. Sites of an account are shown only while signed in. */
export function savedSites(signedIn, store = globalThis.localStorage) {
  try {
    const kept = JSON.parse(store.getItem(STORE));
    return kept && (signedIn || !kept.account) && Array.isArray(kept.sites) ? kept : null;
  } catch { return null; }
}
/** Sites from the server, for a person who signs in here first. */
export function fromServer(sites, classes) {
  const rated = Object.fromEntries(classes.map(c => [c.id, c.rated]));
  return sites.map(s => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, mw: s.turbines.length * (rated[s.model] || 0) / 1000 }));
}

/**
 * The planner knows the hourly wind of the ten best sea places. A site gets that wind, made stronger or weaker by its own
 * yearly wind in the Sea Atlas: `counts` is the size the planner uses. Far from the sea there is no such wind: not counted.
 */
export function placeSites(sites, atlas, substations) {
  const best = atlas.order.slice(0, 10).reduce((a, i) => a + atlas.cf_pct[i], 0) / 10;
  return sites.filter(s => s.mw > 0).map(s => {
    const at = [s.lon, s.lat];
    let cell = 0, away = Infinity;
    for (let i = 0; i < atlas.lat.length; i++) { const d = Math.abs(atlas.lat[i] - s.lat) > 0.6 ? Infinity : km(at, [atlas.lon[i], atlas.lat[i]]); if (d < away) { away = d; cell = i; } }
    const known = away <= NEAR_KM;
    return { ...s, at, known, counts: known ? s.mw * atlas.cf_pct[cell] / best : 0, sub: nearest(at, substations) };
  });
}
/** The first sites that fit into the simulation; the rest starts switched off. */
export function firstChoice(placed) {
  let sum = 0;
  return new Set(placed.filter(s => s.known && sum + s.counts <= MAX_SITES_MW && (sum += s.counts)).map(s => s.id));
}

const cutsEnded = s => (s.total || s).outageAvoidedMwh, worth = s => (s.total || s).valueBdt;
const windOnly = s => s.wind?.outageAvoidedMwh || 0;

/**
 * Aeolus AI tries every size and takes the smallest one that comes within a tenth of the best. `tries`: [{ extraMw, plan }],
 * the first one without new farms. Moving use is suggested only if it ends more cuts than the wind alone, or saves money.
 */
export function suggest(tries) {
  const score = t => (t.plan.savings.outageMwh > 50 ? cutsEnded(t.plan.savings) : worth(t.plan.savings)), top = Math.max(...tries.map(score));
  const pick = top > 0 ? tries.find(t => score(t) >= 0.9 * top) : tries[0], s = pick.plan.savings, none = tries[0].plan.savings;
  const all = s.outageMwh, sites = Math.min(all, windOnly(none)), farms = Math.max(0, windOnly(s) - sites), more = cutsEnded(s) - windOnly(s);
  const move = pick.plan.change.some(v => Math.abs(v) > 5) && (more > 0.01 * all || (all <= 50 && worth(s) > (s.wind?.valueBdt || 0)));
  const moved = move ? Math.max(0, more) : 0;
  return { extraMw: pick.extraMw, plan: pick.plan, move, all, sites, farms, moved, left: Math.max(0, all - sites - farms - moved), valueBdt: move ? worth(s) : s.wind?.valueBdt || 0, siteMwh: none.wind?.energyMwh || 0 };
}

const share = (part, all) => (all > 0 ? 100 * part / all : 0);
const pct = (part, all) => { const v = share(part, all); return `${num(v, v > 0 && v < 1 ? 1 : 0)} %`; };
const gwh = mwh => (mwh >= 1000 ? `${num(mwh / 1000, 1)} GWh` : `${num(mwh)} MWh`);

/** The left list: which sites take part. */
export function siteList(placed, on, info) {
  if (!placed.length) return '<p class="note">No site yet. Build one in the Wind Power Dashboard and it appears here.</p><a class="btn sm block" href="/dashboard">Build a wind site</a>';
  return `<ul class="site-list">${placed.map(s => `<li class="${s.known ? '' : 'is-off'}"><label><input type="checkbox" data-site="${esc(s.id)}" ${on.has(s.id) ? 'checked' : ''} ${s.known ? '' : 'disabled'}><span>${esc(s.name)}</span><b>${num(s.mw)} MW</b></label>${s.known ? '' : '<small>Too far from the sea: no hourly wind for it here</small>'}</li>`).join('')}</ul>${info?.sample ? '<p class="note">Sample sites. Yours take their place when you build or sign in.</p>' : ''}`;
}

/** The first page on the right: the gap, what the sites close of it, and what Aeolus AI would add. */
export function sitesView(plan, placed, on, tip, facts) {
  const mine = placed.filter(s => on.has(s.id)), mw = mine.reduce((a, s) => a + s.mw, 0), counts = mine.reduce((a, s) => a + s.counts, 0);
  const cuts = plan.savings.outageMwh, worst = plan.shed.indexOf(Math.max(...plan.shed)), day = plan.usage ? dayName(plan.day) : 'the day before this one';
  const gap = cuts > 50 ? `<b>${gwh(cuts)}</b><span>of electricity were needed on ${day}, but never supplied. The worst hour was ${hourName(worst)}, with ${num(plan.shed[worst])} MW cut off.</span>` : `<b>No real gap</b><span>Almost no power was cut on ${day}. New wind would save fuel instead.</span>`;
  const head = `<header class="step-h"><small>Start here</small><h2>Your sites and the grid</h2></header><div class="gap">${gap}</div>`;
  const row = s => { const mwh = tip ? tip.siteMwh * s.counts / counts : 0; return `<li><button type="button" data-find="${esc(s.id)}"><b>${esc(s.name)}</b><output>${tip ? `+${gwh(mwh)}` : '…'}</output><small>${num(s.mw)} MW. Closest grid station: ${s.sub.name ? `${esc(s.sub.name)}, ` : ''}${num(s.sub.km)} km away</small></button></li>`; };
  const yours = mine.length
    ? `<h4>What your ${plural(mine.length, 'site')} would bring that day</h4>${tip ? `<p>${num(mw)} MW${mine.length > 1 ? ' together' : ''}, with the sea wind at ${num(100 * tip.siteMwh / 24 / counts)} % of full power on average. ${cuts > 50 ? `${mine.length > 1 ? 'They' : 'It'} would end <strong>${pct(tip.sites, tip.all)}</strong> of the power cuts.` : `${mine.length > 1 ? 'They' : 'It'} would make ${gwh(tip.siteMwh)}.`}</p>` : ''}<ul class="gain">${mine.map(row).join('')}</ul>`
    : `<h4>Your sites</h4><p>${placed.length ? 'None is switched on. Choose them on the left.' : 'None yet. A site that you build in the Wind Power Dashboard appears here, with what it does for the grid.'}</p>${placed.length ? '' : '<p><a class="b is-main" href="/dashboard">Build a wind site</a></p>'}`;
  return `${head}${yours}${tip ? advice(plan, tip, mine.length, facts) : '<div class="tip-box"><h4>Aeolus AI suggests</h4><p class="wait">Trying different plans…</p></div>'}
    <p class="note is-last">A site gets the hourly wind of the ten best sea places, weaker or stronger by its own wind in our Sea Atlas. Whether a grid station has room for it is not checked. A simulation: the government and its grid company decide.</p>`;
}

function advice(plan, tip, sites, facts) {
  const p = tip.plan, long = sign => hourRanges(p.change.flatMap((v, h) => (v * sign > 5 ? [h] : []))), less = Math.max(0, ...p.change.map(v => -v)), hasGap = tip.all > 50, m = facts.year.methods;
  const steps = [];
  if (sites) steps.push(['Keep your sites', hasGap ? `End ${pct(tip.sites, tip.all)} of the cuts.` : 'Save fuel.']);
  steps.push(tip.extraMw ? [`Add ${num(tip.extraMw / 100)} wind farms of 100 MW`, `At the best sea places of our atlas.${hasGap ? ` End ${pct(tip.farms, tip.all)}${sites ? ' more' : ' of the cuts'}.` : ''}`] : ['Add no more farms for this day', 'The sea was almost calm. More farms would hardly help.']);
  steps.push(tip.move ? [`Move up to ${num(less)} MW of use`, `Away from ${long(-1)}, to ${long(1)}.${tip.moved ? ` End ${pct(tip.moved, tip.all)} more.` : ' Saves fuel.'}`] : ['Move no use on this day', 'It would end no more power cuts than the wind alone.']);
  const parts = [['s', 'Your sites', tip.sites], ['w', 'New farms', tip.farms], ['m', 'Moved use', tip.moved], ['c', 'Still cut off', tip.left]].filter(v => v[2] > 0.5);
  return `<div class="tip-box"><h4>Aeolus AI suggests</h4>
    ${hasGap ? `<p class="tip-main"><b>${pct(tip.all - tip.left, tip.all)}</b> of that day's power cuts could end</p><div class="parts" role="img" aria-label="${parts.map(v => `${v[1]} ${pct(v[2], tip.all)}`).join(', ')}">${parts.map(([c, , v]) => `<i class="${c}" style="width:${share(v, tip.all).toFixed(1)}%"></i>`).join('')}</div><p class="parts-key">${parts.map(([c, n, v]) => `<span class="${c}">${n} ${pct(v, tip.all)}</span>`).join('')}</p>` : ''}
    <ol>${steps.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol>
    <p><button type="button" class="b is-main" data-accept>Show this plan</button></p>
    <p class="note">Worth ${bdt(tip.valueBdt)} on this day${p.addedInCutHoursMw && tip.move ? ', if the oil plants can give more in the hours with extra use' : ''}. One day cannot size a wind farm: over ${num(facts.year.days)} days, 1,000 MW at sea end ${num(m.wind.outageAvoidedPct)} % of the cuts, with moved use ${num(m.both.outageAvoidedPct)} %. <button type="button" class="link" data-step="year">See the whole year</button></p></div>`;
}
