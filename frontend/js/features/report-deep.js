/**
 * Report additions: the AI summary on top of the overview, the ten-year energy, economics and
 * seasons pages, and the PDF made from the template in report-pdf.js.
 */

import { Api } from '../api.js';
import { esc, getScore, getYield, icons, mountInsight, remoteId, siteKey } from './ai-core.js';
import { barChart, scoreRing, scoreTone } from './charts.js';
import { DEFAULTS } from './finance-model.js';
import { financeHtml } from './finance.js';
import { MONTHS, collectReport, loadLongTerm, longTermStats } from './report-data.js';
import { buildPdf } from './report-pdf.js';

const { app, store } = window;
const gwh = v => (v / 1000).toLocaleString('en-US', { maximumFractionDigits: v < 5e4 ? 1 : 0 });
const pct = (v, d = 1) => `${(v * 100).toFixed(d)} %`;
const panel = (title, note, body, wide = true) => `<section class="dashboard-panel${wide ? ' dashboard-panel-wide' : ''}"><div class="dashboard-panel-head"><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div></div>${body}</section>`;
const factRow = items => `<div class="rep-facts">${items.map(([n, v, s]) => `<div><span>${esc(n)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`).join('')}</div>`;
const insightBox = topic => `<section class="dashboard-panel dashboard-panel-wide" data-rep-insight="${topic}"></section>`;
const alive = (el, turn) => el.dataset.repTurn === turn;
const mountInsights = (el, site) => el.querySelectorAll('[data-rep-insight]').forEach(box => mountInsight(box, site, box.dataset.repInsight, box.dataset.repInsight === 'finance' ? { assumptions: app.finance?.assumptions() } : {}));

async function statsOf(site, onProgress) {
  const lib = window.AEOLUS_REPORT;
  const [months, energy] = await Promise.all([loadLongTerm(site, onProgress), getYield(site).catch(() => null)]);
  return longTermStats(months, { powerKW: lib.powerKW, model: lib.models[site.model], shear: lib.shear, capacityMW: app.capacityMW(site), baseMwh: energy?.physics_aep_mwh ?? null });
}

function tenYearHtml(s) {
  return `${factRow([['Average year (P50)', `${gwh(s.mean)} GWh`, 'half of all years are better'], ['Weak year (P90)', `${gwh(s.p90)} GWh`, 'nine in ten years are better'], ['Year-to-year spread', `± ${pct(s.variation)}`, 'standard deviation'], ['Mean wind', `${s.speed.toFixed(1)} m/s`, 'ten years, hub height']])}
    <div class="dashboard-grid">${panel('Energy in each of the last ten years', s.ownEnergy ? 'The site’s conservative yearly energy, moved up and down with the real wind of each year.' : 'Gross energy in the real wind of each year, before losses. Sign in to use the site’s own estimate.',
    `${barChart(s.years.map(r => ({ name: String(r.y), value: r.mwh / 1000, cls: r.y === s.best.y ? '' : r.y === s.worst.y ? 'is-worst' : 'is-dim' })), { width: 1100, height: 270, unit: 'GWh', digits: 1, ref: { value: s.mean / 1000, label: 'Average' }, label: `Energy per year from ${s.years[0].y} to ${s.years.at(-1).y}` })}
     <p class="dashboard-note">Best year ${s.best.y} with ${gwh(s.best.mwh)} GWh, weakest ${s.worst.y} with ${gwh(s.worst.mwh)} GWh.</p>`)}
    ${insightBox('yield')}
    ${panel('Year by year', '', `<div class="report-table-wrap"><table class="dashboard-table"><thead><tr><th>Year</th><th class="numeric">Mean wind</th><th class="numeric">Energy</th><th class="numeric">Against average</th></tr></thead><tbody>${s.years.map(r => `<tr><td>${r.y}</td><td class="numeric">${r.speed.toFixed(2)} m/s</td><td class="numeric">${gwh(r.mwh)} GWh</td><td class="numeric">${r.mwh >= s.mean ? '+' : '−'}${Math.abs((r.mwh / s.mean - 1) * 100).toFixed(1)} %</td></tr>`).join('')}</tbody></table></div>`)}
    <section class="dashboard-panel dashboard-panel-wide"><div class="dashboard-source-note">P50 and P90 cover only the change in wind from year to year. A bankable P90 also includes measurement, wake, loss and model uncertainty, and is lower. Wind: ERA5 reanalysis, one source for all years.</div></section></div>`;
}

function seasonsHtml(s) {
  const top = [...s.season].sort((a, b) => b.speed - a.speed), all = s.grid.map(g => g.speed), lo = Math.min(...all), hi = Math.max(...all);
  const cell = g => `<td style="background:rgba(54,207,192,${(0.05 + (g.speed - lo) / (hi - lo || 1) * 0.5).toFixed(2)})" title="${MONTHS[g.m]} ${g.y}: ${g.speed.toFixed(1)} m/s">${g.speed.toFixed(1)}</td>`;
  return `${factRow([['Monsoon share of energy', pct(s.monsoonShare, 0), 'June to September'], ['Windiest month', top[0].name, `${top[0].speed.toFixed(1)} m/s on average`], ['Calmest month', top.at(-1).name, `${top.at(-1).speed.toFixed(1)} m/s on average`], ['Strongest hour', `${s.maxHour.toFixed(0)} m/s`, 'hourly mean, ten years']])}
    <div class="dashboard-grid">${panel('Energy through the year', 'Average share of each month. Bright bars are the monsoon.', barChart(s.season.map((m, i) => ({ name: m.name, value: m.share * 100, cls: i >= 5 && i <= 8 ? '' : 'is-dim' })), { width: 1100, height: 240, unit: '%', digits: 1, label: 'Share of yearly energy by month' }))}
    ${insightBox('wind')}
    ${panel('Every month of ten years', 'Average wind at hub height, m/s. Brighter is windier.', `<div class="report-table-wrap"><table class="rep-heat"><thead><tr><th></th>${MONTHS.map(m => `<th>${m}</th>`).join('')}</tr></thead><tbody>${s.years.map(y => `<tr><th>${y.y}</th>${s.grid.filter(g => g.y === y.y).map(cell).join('')}</tr>`).join('')}</tbody></table></div>`)}
    <section class="dashboard-panel dashboard-panel-wide"><div class="dashboard-source-note">Wind changed by ${s.trendPerDecade >= 0 ? '+' : '−'}${Math.abs(s.trendPerDecade).toFixed(2)} m/s over the decade. Ten years are too short to separate a climate trend from normal variation, and no climate-index model (El Niño, Indian Ocean Dipole) is applied. ERA5 smooths cyclones: real gusts are far stronger.</div></section></div>`;
}

async function longTermPage(site, el, turn, html) {
  el.innerHTML = '<div class="rep-load" role="status"><span>Reading ten years of hourly wind…</span><progress max="1" value="0"></progress></div>';
  try {
    const s = await statsOf(site, done => { const bar = el.querySelector('.rep-load progress'); if (bar && alive(el, turn)) bar.value = done; });
    if (!alive(el, turn)) return;
    el.innerHTML = html(s);
    mountInsights(el, site);
  } catch (e) {
    if (!alive(el, turn)) return;
    el.innerHTML = `<div class="rep-load" role="alert"><span>The ten-year wind record could not be loaded: ${esc(e?.message || 'unknown error')}.</span><div><button type="button" class="btn sm">Try again</button></div></div>`;
    el.querySelector('button').onclick = () => longTermPage(site, el, turn, html);
  }
}

async function economicsPage(site, el, turn) {
  el.innerHTML = '<div class="rep-load" role="status"><span>Calculating…</span></div>';
  try {
    const energy = await getYield(site), base = energy ? null : await statsOf(site);
    if (!alive(el, turn)) return;
    const h = financeHtml({ site, mw: app.capacityMW(site), low: energy?.physics_aep_mwh ?? base.mean, high: energy?.corrected_aep_mwh ?? base.mean, real: !!energy, basis: 'on gross energy from ten years of wind' }, app.finance?.inputs() || { ...DEFAULTS }, { cash: { width: 1000, height: 250 }, tornado: { width: 560 } });
    el.innerHTML = `${h.top}<div class="dashboard-grid">${insightBox('finance')}${panel('Total cash over the years', '', h.cash)}${panel('What matters most', 'Each input 20 % worse or better', h.tornado, false)}${panel('What it takes to break even', '', h.even, false)}
      <section class="dashboard-panel dashboard-panel-wide"><div class="dashboard-source-note">Example costs and prices, not Bangladesh market data. Change them in the Finance tab; this page and the PDF use the same inputs. Tax, debt and inflation are left out.</div></section></div>`;
    mountInsights(el, site);
  } catch (e) { if (alive(el, turn)) el.innerHTML = `<div class="rep-load" role="alert"><span>The economics could not be calculated: ${esc(e?.message || 'unknown error')}.</span></div>`; }
}

async function hero(site, el) {
  const box = document.createElement('section');
  box.className = 'rep-hero';
  box.innerHTML = '<div data-h="ai"></div><div class="rep-side" data-h="score"></div>';
  el.prepend(box);
  mountInsight(box.querySelector('[data-h="ai"]'), site, 'overview');
  const side = box.querySelector('[data-h="score"]');
  if (!remoteId(site)) { side.innerHTML = '<p class="ins-quiet">The site score needs a saved site.</p>'; return; }
  try {
    const s = await getScore(site);
    side.innerHTML = `<div class="cop-score">${scoreRing(s.score, 92)}<div><b>${{ strong: 'Strong site', promising: 'Promising site', weak: 'Weak site', poor: 'Poor site' }[s.verdict]}</b><span>AI copilot score of 100</span></div></div>
      <ul class="cop-parts">${s.parts.map(p => `<li title="${esc(p.detail)}"><span>${esc(p.label)}</span>${p.score === null ? '<em>not checked</em>' : `<i class="cop-bar is-${scoreTone(p.score)}"><u style="width:${p.score}%"></u></i><b>${p.score}</b>`}</li>`).join('')}</ul>`;
  } catch (e) { side.innerHTML = `<p class="ins-quiet">${esc(e?.message || 'The score could not be loaded.')}</p>`; }
}

let turns = 0;
store.on('ui:dashboard', ({ site, view, el }) => {
  el.querySelector('.rep-hero')?.remove();
  el.querySelectorAll('.rep-page').forEach(n => n.remove());
  if (view === 'overview') hero(site, el);
  const pages = { aep: (e, t) => longTermPage(site, e, t, tenYearHtml), climate: (e, t) => longTermPage(site, e, t, seasonsHtml), economics: (e, t) => economicsPage(site, e, t) };
  if (pages[view]) {
    const page = document.createElement('div');
    page.className = 'rep-page';
    page.dataset.repTurn = String(++turns);
    el.prepend(page);
    pages[view](page, page.dataset.repTurn);
  } else if (view === 'direction' || view === 'turbines') {
    const box = document.createElement('div');
    box.className = 'rep-page';
    box.innerHTML = insightBox(view === 'direction' ? 'wind' : 'layout');
    el.append(box);
    mountInsights(box, site);
  }
  icons();
});

/* ---- PDF ---- */
let last = { key: '', blob: null };
const step = text => { const el = document.getElementById('reportSourceState'); if (el) el.textContent = text ? `${text}…` : ''; const msg = document.getElementById('reportViewerMessage'); if (msg && text) msg.textContent = `${text}…`; };

window.AEOLUS_REPORT_PIPELINE = {
  /** A PDF Blob of the site as it is now. The last one is reused while nothing has changed. */
  async resolvePdfUrl(site) {
    const key = JSON.stringify([siteKey(site), site.name, app.finance?.inputs(), Api.signedIn, new Date().toDateString()]);
    if (last.key === key) return last.blob;
    try {
      const data = await collectReport(site, step);
      const blob = await buildPdf(data, step);
      // A report with missing parts is shown, but made again next time.
      const whole = data.stats && data.months.length && (!data.signedIn || (data.energy && data.score && Object.values(data.insight).every(i => i?.source === 'ai')));
      last = whole ? { key, blob } : { key: '', blob: null };
      return blob;
    } finally { step(''); }
  },
};
