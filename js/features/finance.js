/**
 * Finance estimator: simple pre-tax figures from the visitor's own cost and price inputs.
 * Loaded after /js/app.js. Nothing is sent or saved.
 *
 * Assumes the same energy, price and running cost every year (no inflation, tax or debt).
 */

const HOURS_PER_YEAR = 8760;
const Z_P90 = 1.2816; // one-sided 90% point of a normal distribution

/** Present value of 1 per year for `years` years at `rate`. */
function annuity(rate, years) {
  return rate === 0 ? years : (1 - (1 + rate) ** -years) / rate;
}

/** Rate at which the yearly cash flows are worth exactly the investment. */
function irr(investment, cash, years) {
  if (!(investment > 0 && cash > 0)) return NaN;
  let low = -0.99, high = 10;
  if (cash * annuity(high, years) > investment) return NaN;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (cash * annuity(mid, years) > investment) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

/**
 * capacityMW; capexPerMW in USD million; opexPerMW in USD thousand per year; price in USD per MWh;
 * capacityFactor, discount and uncertainty in percent. A missing input leaves the figures that need it as NaN.
 */
export function computeFinance({ capacityMW, capexPerMW, opexPerMW, price, capacityFactor, life, discount, uncertainty }) {
  const capex = capexPerMW * capacityMW * 1e6;
  const opex = opexPerMW * capacityMW * 1e3;
  const p50 = capacityMW * HOURS_PER_YEAR * capacityFactor / 100;
  const p90 = p50 * Math.max(0, 1 - Z_P90 * uncertainty / 100);
  const revenue = p50 * price;
  const cash = revenue - opex;
  const factor = life > 0 ? annuity(discount / 100, life) : NaN;
  const lcoe = p50 > 0 ? (capex + opex * factor) / (p50 * factor) : NaN;
  const payback = cash > 0 ? capex / cash : cash <= 0 ? Infinity : NaN;
  return { capex, opex, p50, p90, revenue, cash, lcoe, irr: irr(capex, cash, life), payback };
}

const money = (v) => (Number.isFinite(v)
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
  : '—');
const energy = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—');

function mountFinance() {
  const { app, store } = window;
  const form = document.getElementById('financeForm');
  if (!app || !store || !form) return;

  const set = (key, text) => { form.parentElement.querySelector(`[data-fin="${key}"]`).textContent = text; };

  const render = () => {
    const site = store.site();
    const capacityMW = site ? app.capacityMW(site) : NaN;
    set('site', site ? `${site.name} · ${capacityMW.toFixed(1)} MW` : 'Select a site to see estimates.');

    const input = { capacityMW };
    for (const field of form.elements) {
      // Empty or out-of-range entries count as missing.
      input[field.name] = field.value !== '' && field.validity.valid ? Number(field.value) : NaN;
    }
    const f = computeFinance(input);

    set('capex', money(f.capex));
    set('opex', money(f.opex));
    set('lcoe', Number.isFinite(f.lcoe) ? `$${f.lcoe.toFixed(1)}` : '—');
    set('irr', Number.isFinite(f.irr) ? `${(f.irr * 100).toFixed(1)}%` : '—');
    set('payback', Number.isNaN(f.payback) || Number.isNaN(f.capex) ? '—'
      : f.payback > input.life ? 'Not within life' : `${f.payback.toFixed(1)} years`);
    set('p50', energy(f.p50));
    set('p90', energy(f.p90));
    set('revenue', money(f.revenue));
  };

  form.addEventListener('input', render);
  form.addEventListener('submit', (e) => e.preventDefault());
  store.on('site:selected', render);
  store.on('sites', render);
  render();
}

if (typeof document !== 'undefined') mountFinance();
