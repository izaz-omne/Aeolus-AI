/**
 * What the demand planner says, as pure functions: the lines, the hour, the results, the message and the decision log.
 * The Grid Planner Dashboard (js/grid/) shows them. It only suggests. The government and its grid company decide.
 */
import { Api, bdt, dayName, esc, hourRanges, num, timeName } from './util.js';

const STEPS = [
  ['usage', 'Usage', 'What the country used'],
  ['forecast', 'Forecast', 'What we expected, before the day'],
  ['plan', 'Plan', 'Which use could move, and when'],
  ['savings', 'Savings', 'What it would have changed'],
];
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

/** The lines that a step shows: what they are and their 24 values. */
export function linesOf(plan, step) {
  const at = STEPS.findIndex(s => s[0] === step), sea = plan.seaReal || plan.seaForecast, base = plan.usage || plan.forecast, out = [];
  if (plan.usage || plan.usageSoFar) out.push({ cls: 'l-usage', name: plan.usage ? 'Demand' : 'Demand so far', values: plan.usage || plan.usageSoFar });
  if (at === 1 || (at >= 2 && !plan.usage)) out.push({ cls: 'l-forecast', name: 'Forecast', values: at === 1 && plan.sealed || plan.forecast });
  if (at >= 2) out.push({ cls: 'l-plan', name: 'With moved use', values: base.map((v, h) => v + plan.change[h]) });
  if (at >= 2 && plan.windMw > 0) out.push({ cls: 'l-left', name: 'Left for power plants', values: base.map((v, h) => v + plan.change[h] - sea[h]) });
  return out;
}

/** The hour that is shown first: the highest use between 5 pm and 11 pm. */
export function firstHour(plan) {
  const v = plan.usage || plan.forecast;
  return [17, 18, 19, 20, 21, 22].reduce((a, h) => (v[h] > v[a] ? h : a), 17);
}

/** The numbers of one hour, as a sum that can be followed: demand, wind, moved use, what is left. */
export function hourRows(plan, step, h) {
  const real = plan.usage || plan.usageSoFar || [], u = real[h], f = (step === 'forecast' && plan.sealed || plan.forecast)[h];
  const demand = { cls: 'l-usage', name: 'Demand', ...(u == null ? { text: 'not published yet', unit: ' ' } : { value: u }) };
  if (step === 'usage') return [demand, ...(plan.usage ? [{ name: 'Never supplied: power cut', value: plan.shed[h] }, { name: 'Made with oil, the most expensive', value: plan.oil[h] }] : plan.yesterday ? [{ cls: 'l-newest', name: 'Yesterday', value: plan.yesterday[h] }] : [])];
  const expected = { cls: 'l-forecast', name: 'Forecast', value: f };
  if (step === 'forecast') return [expected, demand, ...(u == null ? [] : [{ name: 'The forecast missed by', value: Math.abs(u - f), unit: `MW, ${num(100 * Math.abs(u - f) / u, 1)} %`, total: true }])];
  const base = plan.usage ? u : plan.forecast[h], sea = (plan.seaReal || plan.seaForecast)[h];
  return [plan.usage ? demand : { ...expected, value: base }, ...(plan.windMw > 0 ? [{ name: 'New wind', value: -sea, change: true }] : []), { cls: 'l-plan', name: 'Moved use', value: plan.change[h], change: true },
    { cls: plan.windMw > 0 ? 'l-left' : '', name: 'Left for power plants', value: base + plan.change[h] - (plan.windMw > 0 ? sea : 0), total: true }];
}

/** One sentence above the chart: what to look at. */
export function chartTitle(plan, step) {
  if (step === 'usage') return plan.usage ? 'How much electricity the country needed in each hour' : 'What the country has used today, hour by hour. Dotted: yesterday';
  if (step === 'forecast') return plan.usage ? 'Orange is what we expected, black is what happened. The closer, the better' : 'What we expect for today. The real use will be close to this line';
  const hours = sign => hourRanges(longest(plan.change.flatMap((v, h) => (v * sign > 5 ? [h] : []))));
  if (!hours(1) || !hours(-1)) return 'Nothing would move on this day';
  return step === 'plan' ? `Blue is lower ${hours(-1)}, because some use waits for a better hour` : `Green is what power plants must still make, after ${plan.windMw > 0 ? 'new wind and ' : ''}moved use`;
}

/** Who changes in this hour: one row for each kind of use. */
export function whoMoves(plan, h) {
  const rows = plan.loads.map(l => ({ name: l.name, diff: l.planned[h] - l.usual[h], ...advice(l) })), top = Math.max(1, ...plan.loads.flatMap(l => l.planned.map((v, i) => Math.abs(v - l.usual[i]))));
  return `<ul class="movers">${rows.map(r => `<li><b>${esc(r.name)}</b><span class="lane"><i class="${r.diff > 0 ? 'up' : 'down'}" style="width:${(50 * Math.abs(r.diff) / top).toFixed(1)}%"></i></span><output>${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${num(Math.abs(r.diff))} MW</output><small>less ${hourRanges(r.less) || '–'}; more ${hourRanges(r.more) || '–'}</small></li>`).join('')}</ul>`;
}

const tile = (value, label, tone = '') => `<div class="tile ${tone}"><b>${value}</b><span>${label}</span></div>`;

/** The forecast of today that was written down yesterday evening, marked by the hours measured since. */
export function sealedLine(row) {
  if (!row) return '';
  const so = row.hoursMeasured ? `Of today, ${num(row.hoursMeasured)} hours are measured: it missed by <strong>${num(row.missPct, 1)} %</strong>${row.yesterdayMissPct == null ? '' : `, "same as yesterday" by ${num(row.yesterdayMissPct, 1)} %`}.` : 'No hour of today is measured yet.';
  return `<p>${row.unchanged && row.beforeTheDay ? `<strong>Sealed before the day,</strong> ${timeName(row.madeAt)}.` : '<strong>This file was changed or made too late. Do not count it.</strong>'} ${so} <a href="#sealed">Every sealed day</a></p>`;
}

const WAYS = ['wind', 'timetable', 'both', 'careful'];
/** One day proves little, so the whole year comes first: with the wind farms, and moved use alone. */
export function yearStrip({ days, economics: e, methods: { plan: p, rule: r, timetable: t } }, year, careful = false) {
  const cuts = k => `${num(100 * year.noSpareOilGwh[k] / year.outageGwh, 1)} %`, money = year.economics;
  const w = year.timetableWorth;
  const row = (name, k, cls = '') => `<tr class="${cls}"><th scope="row">${name}</th><td>${num(year.methods[k].peakCutMw)} MW</td><td class="extra">${num(year.methods[k].worsePeakDays)}</td><td>${num(year.methods[k].outageAvoidedPct, 1)} %</td><td>${cuts(k)}</td></tr>`;
  const big = (k, label, cls = '') => `<div class="${cls}"><b>${num(year.methods[k].peakCutMw)} MW</b><span>${label}</span></div>`;
  return `<div class="year-strip"><h4>The whole year, replayed: ${num(year.days)} days with ${num(year.windMw)} MW of virtual wind</h4>
    <div class="big-three"><p>Off each day's highest hour, on average</p>${big('wind', 'New wind alone')}${big('timetable', '+ one timetable a month')}${careful ? big('careful', '+ our careful plan, new each day', 'is-plan') : big('both', '+ our plan, new each day', 'is-plan')}</div>
    <div class="scroll"><table class="cuts"><thead><tr><th scope="col">Power cuts avoided, against today</th><th scope="col">Wind alone</th><th scope="col">+ timetable</th><th scope="col">+ our plan</th><th scope="col">+ careful plan</th></tr></thead><tbody><tr><th scope="row">Oil plants can give more</th>${WAYS.map(k => `<td class="${k === 'timetable' || k === 'both' ? 'is-best' : ''}">${num(year.methods[k].outageAvoidedPct)} %</td>`).join('')}</tr><tr><th scope="row">They cannot</th>${WAYS.map(k => `<td class="${k === 'wind' || k === 'careful' ? 'is-best' : ''}">${num(100 * year.noSpareOilGwh[k] / year.outageGwh)} %</td>`).join('')}</tr></tbody></table></div>
    <p><b>Start with the timetable:</b> worth BDT ${num(w.bdtPerYear / 1e9, 1)} billion a year, ${num(w.ofDailyPlanPct)} % of the daily plan, if oil plants can give more. If not, wind alone is better.</p>
    <p><b>The daily plan</b> pays back in about <b>${num(money.movePaybackYears)} years</b> against doing nothing, on the same condition, before interest and payments to users, but not on top of a timetable. <span class="only-talk">Without AI the average is the same (${num(year.methods.week.peakCutMw)} MW). The AI pays off on unusual days and as the guard.</span></p>
    <details class="year-more extra"><summary>All rivals, costs and conditions</summary>
    <div class="scroll"><table class="year-ways"><thead><tr><td></td><th scope="col">Off each day's highest hour, average</th><th scope="col" class="extra">Days with a higher peak</th><th scope="col">Power cuts avoided*</th><th scope="col">If oil has no spare power</th></tr></thead><tbody>${row('Wind alone', 'wind')}${row('+ best simple rule', 'betterRule', 'extra')}${row('+ monthly timetable', 'timetable')}${row('+ careful timetable', 'carefulTable', 'extra')}${row('+ timetable, new plan on unusual days', 'mix', 'extra')}${row('+ our planner, no AI', 'week', 'extra')}${row('+ our normal plan', 'both', careful ? '' : 'is-plan')}${row('+ our careful plan', 'careful', careful ? 'is-plan' : '')}</tbody></table></div>
    <p><b>Power cuts*:</b> wind alone avoids ${num(year.methods.wind.outageAvoidedPct)} %, with the timetable or our plan ${num(year.methods.both.outageAvoidedPct)} %, if oil plants can give a little more. If they cannot, both help less than wind alone (${num(100 * year.noSpareOilGwh.timetable / year.outageGwh)} to ${num(100 * year.noSpareOilGwh.both / year.outageGwh)} %). The careful plan then does hardly any harm (${num(year.noSpareOilGwh.careful)} against ${num(year.noSpareOilGwh.wind)} GWh with wind alone), but on ${num(year.carefulPlan.idleDays)} of ${num(year.days)} days it moves nothing.</p>
    <p class="small">* Part of the power cuts of these days. The careful plan adds nothing in hours that had cuts the day before. A timetable cannot do that: it does not know yesterday.</p>
    <p>The daily plan adds only BDT ${num(w.dailyPlanAddsBdtPerYear / 1e9, 2)} billion a year to the timetable, less than the BDT ${num(money.moveRunBdtPerYear / 1e9, 1)} billion it costs to run. So it is for days when oil is short, an hour is closed or the AI expects something unusual. If a new plan goes out only on the ${num(w.mixDays)} unusual days, ${num(year.methods.mix.peakCutMw)} MW come off. The best simple rule takes off ${num(year.methods.betterRule.peakCutMw)} MW; our planner without AI ${num(year.methods.week.peakCutMw)}, with a plain formula ${num(year.plainFormula.peakCutMw)}.</p>
    <p>Fuel: BDT ${num(year.methods.wind.fuelSavedBdt / 1e9, 1)} billion less with wind, ${num(year.methods.both.fuelSavedBdt / 1e9, 1)} with our plan. Set-up costs BDT ${num(money.moveSetupBdt / 1e9)} billion. The careful plan pays back in ${num(year.carefulPlan.paybackYears)} years. The wind farms themselves would cost BDT ${num(money.windBuildBdt / 1e9)} billion: about ${num(money.windPaybackYears)} years.</p>
    <p>CO₂: wind alone saves ${num(1000 * Math.round(year.methods.wind.co2AvoidedT / 1000))} tonnes. Our plan leaves ${num(1000 * Math.round(year.methods.both.co2AvoidedT / 1000))}, because more people get power.</p>
    <p>The one highest hour of the year: ${num(year.highestHourMw.before)} MW, with wind ${num(year.highestHourMw.wind)}, with wind and plan <b>${num(year.highestHourMw.both)} MW</b>.</p>
    <p>Without new wind: <b>${num(p.peakCutMw)} MW</b> off the highest hour, a timetable ${num(t.peakCutMw)}, the fixed rule ${num(r.peakCutMw)}. There the set-up pays back in about ${num(e.paybackYears)} years, before payments to users. The best simple rule (not 5 pm to 1 am, use 2 am to 10 am) was chosen afterwards, with the year known. "No AI" means that the planner expects the average of the last 7 days.</p></details></div>`;
}

/** This one day, under its own chart. Its value is the main result, so it stands out. */
export function dayResult(plan) {
  const s = plan.savings, w = s.wind, t = s.total || s, fuel = t.fuelSavedBdt, co2 = t.co2AvoidedT;
  const tiles = [
    tile(`${num(Math.max(0, t.outageAvoidedMwh))} MWh`, s.outageMwh > 1 ? `less electricity cut off, of ${num(s.outageMwh)}` : 'no power cuts to avoid', t.outageAvoidedMwh > 1 ? 'is-good' : ''),
    tile(`${num(t.peakCutMw)} MW`, 'off the highest hour for power plants', t.peakCutMw > 0 ? 'is-good' : ''),
    tile(bdt(Math.abs(fuel)), fuel >= 0 ? 'less spent on fuel' : 'more spent on fuel, as more people get power', fuel > 0 ? 'is-good' : ''),
  ];
  return `<div class="day-result"><div class="worth${t.valueBdt > 0 ? ' is-main' : ''}"><b>${bdt(t.valueBdt)}</b><span>${t.valueBdt > 0 ? 'is what this one day would be worth' : 'would be gained on this one day'}. <small>Each kWh no longer cut off counts at the price of oil power.${t.outageAvoidedMwh > 0.5 * s.outageMwh && w && s.outageMwh > 1 ? ' Much better than most days.' : ''}</small></span></div>
    <div class="tiles is-day extra">${tiles.join('')}</div>
    ${w && s.outageMwh > 1 ? `<h4>Power cuts of this day: who ends them?</h4>${shares(w.outageAvoidedMwh, s.planAdds.outageAvoidedMwh, s.outageMwh)}` : ''}
    <p class="small extra">CO₂: ${num(Math.abs(co2))} tonnes ${co2 >= 0 ? 'less' : 'more'}${co2 < 0 ? ', because coal and gas fill the new hours' : ''}. Plan ID <code>${esc(plan.planId)}</code>: the same inputs always give the same ID.</p></div>`;
}

/** Who ended the power cuts: the new wind, the moved use, or nobody yet. */
function shares(wind, moved, cut) {
  const w = Math.min(cut, Math.max(0, wind)), m = Math.min(cut - w, Math.max(0, moved)), rest = cut - w - m, pct = v => (100 * v / cut).toFixed(1);
  return `<div class="split"><div class="split-bar" aria-hidden="true"><i class="w" style="width:${pct(w)}%"></i><i class="m" style="width:${pct(m)}%"></i></div>
    <p><span class="w">New wind ${num(w)} MWh</span> <span class="m">Our plan adds ${num(m)} MWh</span> <span class="r">Still cut off ${num(rest)} MWh</span></p></div>`;
}

/** Runs the nine safety tests on the server and says which were passed. */
export async function tryToBreak(button, day) {
  const says = button.nextElementSibling;
  button.disabled = true; says.textContent = 'Trying…';
  try {
    const d = await Api.get(`/demand/drills${day ? `?day=${day}` : ''}`);
    says.innerHTML = `<b>${d.passed} of ${d.drills.length} passed, just now, on the plan for ${dayName(d.day).replace(' 2026', '')}.</b> ${d.drills.map(r => `<i class="${r.ok ? 'is-ok' : 'is-bad'}" title="${esc(r.name)}: ${esc(r.got)}">${r.ok ? '✓' : '✗'}</i>`).join('')} <a href="#planner-safety">See each test</a>`;
  } catch (err) { says.textContent = err.message; }
  button.disabled = false;
}

export const SAID = { approved: 'Approved', rejected: 'Rejected', data_checked: 'Strange data checked', stopped: 'All plans stopped', started: 'Plans allowed again' };

export function logBlock(log, plan, signedIn) {
  const mine = log.decisions.find(d => d.planId === plan.planId), last = log.decisions.slice(0, 4);
  const buttons = signedIn ? `<p class="take"><button type="button" class="b is-main" data-decide="approved" ${log.stopped || plan.needsPerson ? 'disabled' : ''}>Approve this plan</button> <button type="button" class="b" data-decide="rejected">Reject</button> <button type="button" class="b" data-decide="${log.stopped ? 'started' : 'stopped'}">${log.stopped ? 'Allow plans again' : 'Stop all plans'}</button></p>` : '<p class="small">Only a signed-in operator can approve, reject or stop. You can read what they decided.</p>';
  return `<h4>Decision log</h4><p>${log.stopped ? '<strong>An operator has stopped all plans.</strong>' : mine ? `This plan: <strong>${SAID[mine.decision].toLowerCase()}</strong>.` : 'Nobody has decided about this plan yet. Until then it is only a suggestion.'}</p>${buttons}
    ${last.length ? `<ul class="hours">${last.map(d => `<li>${timeName(d.at)}: ${SAID[d.decision]}${d.day ? `, ${dayName(d.day)}` : ''}${d.planId ? ` <code>${esc(d.planId)}</code>` : ''}, operator ${esc(d.operator)}</li>`).join('')}</ul>` : ''}
    <p class="small">${log.unchanged ? '✓ No row was changed since it was written.' : '✗ A row was changed. Do not trust this log.'} The database accepts new rows only. A test log for the simulation: nothing is switched.</p>`;
}

export async function saveFile(kind, body, id) {
  const got = await Api.post(`/demand/plan/${kind}`, body), link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([typeof got === 'string' ? got : JSON.stringify(got, null, 1)], { type: kind === 'csv' ? 'text/csv' : 'application/json' })); link.download = `aeolus-plan-${id}.${kind === 'csv' ? 'csv' : 'json'}`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The longest run of hours: a message must be short. The full list is in the plan step. */
export function longest(hours) {
  const runs = hours.filter(h => !hours.includes((h + 23) % 24)).map(h => { const run = [h]; while (hours.includes((run.at(-1) + 1) % 24) && run.length < 24) run.push((run.at(-1) + 1) % 24); return run; });
  return runs.sort((a, b) => b.length - a.length)[0] || hours;
}

export function message(plan, lang) {
  const lines = plan.loads.map(l => {
    const [less, more] = [advice(l).less, advice(l).more].map(longest), [bn, en] = NAMES[l.key];
    if (!less.length || !more.length) return '';
    return lang === 'bn' ? `${bn}: ${hourRanges(less, bnHour, 'থেকে')} কম, ${hourRanges(more, bnHour, 'থেকে')} বেশি` : `${en}: less ${hourRanges(less)}, more ${hourRanges(more)}`;
  }).filter(Boolean);
  return lines.length ? lines.map(t => `<span>${esc(t)}</span>`).join('') : '<span>–</span>';
}

