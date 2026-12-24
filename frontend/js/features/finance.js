/**
 * Finance tab: live project economics of the selected site. The inputs start at example values,
 * the energy comes from the site's own two estimates, and everything updates while dragging.
 */

import { getYield, icons, mountInsight, remoteId, siteKey } from './ai-core.js';
import { cashChart, esc, tornadoChart } from './charts.js';
import { DEFAULTS, bdt, breakEven, evaluate, sensitivity } from './finance-model.js';

const HOURS = 8760;
const INPUTS = [
  { key: 'tariff', label: 'Electricity price', unit: 'BDT/kWh', min: 4, max: 40, step: 0.5 },
  { key: 'capex', label: 'Build cost', unit: 'million BDT/MW', min: 60, max: 400, step: 5 },
  { key: 'opex', label: 'Running cost', unit: 'million BDT/MW a year', min: 0, max: 15, step: 0.5 },
  { key: 'discount', label: 'Discount rate', unit: '%', min: 0, max: 20, step: 0.5 },
  { key: 'life', label: 'Project life', unit: 'years', min: 10, max: 35, step: 1 },
];
const SAMPLE_CF = 20; // signed out: an example the visitor can move, clearly labelled

/** The verdict in one line, from the values of the two estimates. */
export function verdict(low, high) {
  if (low >= 0) return { tone: 'good', text: 'Makes money, even on the conservative estimate' };
  if (high >= 0) return { tone: 'weak', text: 'Only makes money if the AI upper range comes true' };
  return { tone: 'poor', text: 'Loses money on both estimates' };
}

/** Markup of the economics, shared with the report. c = {site, mw, low, high, real}. */
export function financeHtml(c, a, size = {}) {
  const low = evaluate(c.low, c.mw, a), high = evaluate(c.high, c.mw, a), v = verdict(low.npv, high.npv);
  const pct = x => (x === null ? 'none' : `${(x * 100).toFixed(1).replace('-', '−')} %`);
  const years = x => (x === null ? 'never' : `${x.toFixed(1)} years`);
  const range = (x, y) => (x === y ? x : `${x}<em>to</em>${y}`);
  const top = `
    <div class="fin-verdict is-${v.tone}"><span>${esc(c.site.name)} · ${c.mw.toFixed(1)} MW</span><b>${c.real ? v.text : `${low.npv >= 0 ? 'Makes' : 'Loses'} money ${c.basis || 'at this example output'}`}</b></div>
    <div class="fin-kpis">
      <div class="is-wide"><span>Project value (NPV)</span><b>${range(...[low.npv, high.npv].map(v => `<span class="${v < 0 ? 'neg' : 'pos'}">${bdt(v)}</span>`))}</b></div>
      <div><span>Cost of energy</span><b>${low.lcoe === null ? '—' : range(low.lcoe.toFixed(1), high.lcoe.toFixed(1))}</b><small>BDT/kWh</small></div>
      <div><span>Yearly return (IRR)</span><b>${range(pct(low.irr), pct(high.irr))}</b></div>
      <div><span>Pays back in</span><b>${range(years(low.payback), years(high.payback))}</b></div>
      <div><span>Income a year</span><b>${range((low.revenue / 1e9).toFixed(1), (high.revenue / 1e9).toFixed(1))}</b><small>billion BDT</small></div>
    </div>${c.real ? '<p class="note">First figure: conservative estimate. Second: AI upper range.</p>' : '<p class="note">Sign in to use the calculated energy of your own sites.</p>'}`;
  
  const e = breakEven(c.low, c.mw, a);
  const row = (name, now, need, unit, better) => `<li class="${better ? 'ok' : ''}"><span>${name}</span><b>${need === null ? 'not enough alone' : `${need.toFixed(1)} ${unit}`}</b><small>now ${now.toFixed(1)}</small></li>`;
  const even = `<ul class="fin-even">
    ${row('Price', a.tariff, e.tariff, 'BDT/kWh', a.tariff >= e.tariff)}
    ${row('Build cost', a.capex, e.capex, 'm BDT/MW', e.capex !== null && a.capex <= e.capex)}
    ${row('Capacity factor', c.low / c.mw / HOURS * 100, e.energy === null ? null : e.energy / c.mw / HOURS * 100, '%', low.npv >= 0)}</ul>
    <p class="note">Each line changes one input alone, on the ${c.real ? 'conservative' : c.basis ? 'gross' : 'example'} energy.</p>`;
  return { top, even, cash: cashChart(low.cumulative, high.cumulative, size.cash), tornado: tornadoChart(sensitivity(c.low, c.mw, a), low.npv, size.tornado) };
}

function mountFinance() {
  const { app, store } = window;
  const root = document.getElementById('financeSec');
  if (!app || !store || !root) return;
  const a = { ...DEFAULTS };
  let cf = SAMPLE_CF, energy = null, key = '', insightFor = '', failed = false;

  root.innerHTML = `
    <div class="sec-h"><h3>Finance</h3><span class="badge warn">Example costs</span></div>
    <div class="fin-top" data-f="top"></div>
    <div class="fin-ins" data-f="insight"></div>
    <div class="fin-card"><div class="fin-h"><b>Cash over time</b><span class="ch-key"><i class="is-low"></i>Conservative<i class="is-high"></i>AI upper range</span></div><div data-f="cash"></div></div>
    <form class="fin-card fin-sliders" data-f="form"><div class="fin-h"><b>Try your own numbers</b><button type="button" class="btn sm ghost" data-f="reset">Reset</button></div>
      ${INPUTS.map(i => `<div class="field"><label for="fin-${i.key}">${i.label}<span class="val" data-v="${i.key}"></span></label><input type="range" id="fin-${i.key}" name="${i.key}" min="${i.min}" max="${i.max}" step="${i.step}" value="${a[i.key]}"></div>`).join('')}
      <div class="field" data-f="cf" hidden><label for="fin-cf">Example capacity factor<span class="val" data-v="cf"></span></label><input type="range" id="fin-cf" name="cf" min="5" max="60" step="1" value="${cf}"></div></form>
    <div class="fin-card"><div class="fin-h"><b>What it takes to break even</b></div><div data-f="even"></div></div>
    <div class="fin-card"><div class="fin-h"><b>What matters most</b><span class="note">each input ±20 %</span></div><div data-f="tornado"></div></div>
    <p class="note">Screening estimate, not financial advice. Costs and prices are example inputs, not Bangladesh market data. Tax, debt and inflation are left out.</p>`;
  const at = name => root.querySelector(`[data-f="${name}"]`);

  const current = () => {
    const site = store.site();
    if (!site) return null;
    const mw = app.capacityMW(site);
    if (remoteId(site)) return energy ? { site, mw, low: energy.physics_aep_mwh, high: energy.corrected_aep_mwh, real: true } : { site, mw, wait: true };
    const aep = mw * HOURS * cf / 100;
    return { site, mw, low: aep, high: aep, real: false };
  };

  const render = () => {
    for (const i of INPUTS) {
      root.querySelector(`[data-v="${i.key}"]`).textContent = `${a[i.key]} ${i.unit}`;
      const el = root.querySelector(`#fin-${i.key}`);
      el.value = a[i.key];
      el.style.setProperty('--p', `${(a[i.key] - i.min) / (i.max - i.min) * 100}%`);
    }
    const cfEl = root.querySelector('#fin-cf');
    root.querySelector('[data-v="cf"]').textContent = `${cf} %`;
    cfEl.style.setProperty('--p', `${(cf - 5) / 55 * 100}%`);
    const c = current();
    at('cf').hidden = !c || !!(c.real || c.wait);
    if (!c || c.wait) {
      at('top').innerHTML = `<div class="empty">${!c ? 'Select a site to see its economics.' : failed ? 'The energy of this site could not be loaded. Select it again to retry.' : 'Calculating this site’s energy…'}</div>`;
      for (const n of ['cash', 'even', 'tornado']) at(n).innerHTML = '';
      return;
    }
    const h = financeHtml(c, a);
    for (const n of ['top', 'cash', 'even', 'tornado']) at(n).innerHTML = h[n];
  };

  const assumptions = () => ({
    capex_bdt_per_mw: a.capex * 1e6, fixed_opex_bdt_per_mw_year: a.opex * 1e6, tariff_bdt_per_mwh: a.tariff * 1000,
    discount_rate: a.discount / 100, project_life_years: a.life, degradation_per_year: a.degradation / 100,
  });
  const visible = () => document.getElementById('analysisContent')?.dataset.view === 'finance' && !document.getElementById('analysisContent').hidden;
  const insight = (force = false) => {
    const site = store.site();
    if (!visible() || !site) { if (!site) at('insight').innerHTML = ''; return; }
    const want = `${siteKey(site)}|${JSON.stringify(a)}`;
    if (want === insightFor) return;
    if (!force && insightFor.startsWith(`${siteKey(site)}|`)) {
      // only the inputs moved: offer an update instead of asking the AI at every drag
      if (!at('insight').querySelector('.ins-stale')) at('insight').insertAdjacentHTML('beforeend', '<button type="button" class="btn sm ins-stale">Ask the AI about these new inputs</button>');
      at('insight').querySelector('.ins-stale').onclick = () => insight(true);
      return;
    }
    insightFor = want;
    mountInsight(at('insight'), site, 'finance', { assumptions: assumptions() });
  };
  const refresh = async () => {
    const site = store.site(), now = `${siteKey(site)}|${remoteId(site)}`;
    if (now !== key) {
      key = now; energy = null; failed = false;
      render();
      if (remoteId(site)) {
        try { const y = await getYield(site); if (key !== now) return; energy = y; } catch (err) { if (key !== now) return; failed = true; key = ''; console.error(err); }
      }
    }
    render();
    insight();
  };

  at('form').addEventListener('input', ev => {
    const { name, value } = ev.target;
    if (name === 'cf') cf = Number(value); else a[name] = Number(value);
    render();
    insight();
  });
  at('form').addEventListener('submit', ev => ev.preventDefault());
  at('reset').addEventListener('click', () => { Object.assign(a, DEFAULTS); cf = SAMPLE_CF; root.querySelector('#fin-cf').value = cf; render(); insight(); });
  store.on('site:selected', refresh);
  store.on('sites:synced', refresh);
  store.on('sites', ({ reason }) => { if (reason !== 'meta') { if (remoteId(store.site())) return; refresh(); } });
  new MutationObserver(() => insight()).observe(document.getElementById('analysisContent'), { attributes: true, attributeFilter: ['data-view', 'hidden'] });
  app.finance = { inputs: () => ({ ...a }), assumptions };
  refresh();
  icons();
}

if (typeof document !== 'undefined') mountFinance();
