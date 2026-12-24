/**
 * Project economics in BDT: the same formulas as the server (app/services/financial_service.py),
 * so the sliders answer at once and agree with the Advisor. Pure functions, no DOM.
 */

/** Example inputs, equal to the server's app/data/financial_assumptions.json. Not market data. */
export const DEFAULTS = Object.freeze({
  capex: 180, // million BDT per MW
  opex: 4.5, // million BDT per MW a year
  tariff: 12, // BDT per kWh
  discount: 10, // % a year
  life: 20, // years
  degradation: 0.5, // % a year
});

/** Yearly cash flows in BDT: index 0 is the build cost, then one net figure a year. */
export function cashFlows(aepMwh, capacityMW, a) {
  const flows = [-a.capex * 1e6 * capacityMW];
  for (let t = 1; t <= a.life; t++) {
    const energy = aepMwh * (1 - a.degradation / 100) ** (t - 1);
    flows.push(energy * a.tariff * 1000 - a.opex * 1e6 * capacityMW);
  }
  return flows;
}

const npvAt = (flows, rate) => flows.reduce((sum, v, t) => sum + v / (1 + rate) ** t, 0);

/** Yearly return, by bisection between -50 % and +100 %; null when there is none. */
export function irr(flows) {
  let low = -0.5, high = 1;
  if (!flows.some(v => v > 0) || npvAt(flows, low) * npvAt(flows, high) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (npvAt(flows, low) * npvAt(flows, mid) <= 0) high = mid; else low = mid;
  }
  return (low + high) / 2;
}

/** All figures of one energy estimate. Money in BDT, LCOE in BDT per kWh. */
export function evaluate(aepMwh, capacityMW, a) {
  const flows = cashFlows(aepMwh, capacityMW, a);
  const rate = a.discount / 100;
  let pvCost = -flows[0], pvEnergy = 0, sum = flows[0], payback = null;
  const cumulative = [sum];
  for (let t = 1; t <= a.life; t++) {
    const df = (1 + rate) ** t;
    pvCost += a.opex * 1e6 * capacityMW / df;
    pvEnergy += aepMwh * (1 - a.degradation / 100) ** (t - 1) / df;
    if (payback === null && sum < 0 && sum + flows[t] >= 0) payback = t - 1 + -sum / flows[t];
    sum += flows[t];
    cumulative.push(sum);
  }
  return {
    capex: -flows[0], opex: a.opex * 1e6 * capacityMW, revenue: aepMwh * a.tariff * 1000,
    npv: npvAt(flows, rate), irr: irr(flows), payback, cumulative,
    lcoe: pvEnergy > 0 ? pvCost / pvEnergy / 1000 : null,
  };
}

/** What one input alone must become for NPV = 0; null when no value of it is enough. */
export function breakEven(aepMwh, capacityMW, a) {
  const base = evaluate(aepMwh, capacityMW, a);
  if (base.lcoe === null) return { tariff: null, capex: null, energy: null };
  const spare = base.npv + base.capex; // what the operating years can pay for
  const capex = spare > 0 ? spare / capacityMW / 1e6 : null;
  // NPV rises in a straight line with energy, from the no-energy case
  const none = evaluate(0, capacityMW, a).npv;
  const energy = base.npv > none ? aepMwh * -none / (base.npv - none) : null;
  return { tariff: base.lcoe, capex, energy };
}

/** NPV change when each input moves 20 % either way, largest effect first. */
export function sensitivity(aepMwh, capacityMW, a) {
  const npv = (energy, changed) => evaluate(energy, capacityMW, { ...a, ...changed }).npv;
  return [
    { key: 'Energy', low: npv(aepMwh * 0.8), high: npv(aepMwh * 1.2) },
    { key: 'Price', low: npv(aepMwh, { tariff: a.tariff * 0.8 }), high: npv(aepMwh, { tariff: a.tariff * 1.2 }) },
    { key: 'Build cost', low: npv(aepMwh, { capex: a.capex * 1.2 }), high: npv(aepMwh, { capex: a.capex * 0.8 }) },
    { key: 'Discount rate', low: npv(aepMwh, { discount: a.discount * 1.2 }), high: npv(aepMwh, { discount: a.discount * 0.8 }) },
    { key: 'Running cost', low: npv(aepMwh, { opex: a.opex * 1.2 }), high: npv(aepMwh, { opex: a.opex * 0.8 }) },
  ].sort((x, y) => (y.high - y.low) - (x.high - x.low));
}

/** "BDT 16.4 bn"; keeps the sign. */
export function bdt(v, digits = 1) {
  if (!Number.isFinite(v)) return '—';
  const n = Math.abs(v), sign = v < 0 ? '−' : '';
  if (n >= 999.5e6) return `${sign}BDT ${(n / 1e9).toFixed(digits)} bn`;
  return `${sign}BDT ${(n / 1e6).toFixed(0)} m`;
}

/** Small seeded generator (mulberry32): the same project always gives the same futures. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Many possible futures of one project. Energy falls between the two estimates, the conservative
 * one being the most likely; price, build cost and running cost move evenly within +-`spread` (%).
 * Returns the project values (NPV, BDT) sorted from worst to best, and the chance of a profit.
 */
export function futures(low, high, capacityMW, a, { n = 10000, seed = 7, spread = { tariff: 15, capex: 20, opex: 20 } } = {}) {
  const rnd = seeded(seed), lo = Math.min(low, high), hi = Math.max(low, high), move = p => 1 + (rnd() * 2 - 1) * p / 100;
  // NPV is a straight line in energy, price and both costs, so two factors replace the yearly sums
  const rate = 1 + a.discount / 100;
  let soldPerMwh = 0, years = 0;
  for (let t = 1; t <= a.life; t++) { soldPerMwh += (1 - a.degradation / 100) ** (t - 1) / rate ** t; years += 1 / rate ** t; }
  const values = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const energy = hi - Math.sqrt(1 - rnd()) * (hi - lo); // triangle with its peak at the conservative end
    values[i] = energy * a.tariff * move(spread.tariff) * 1000 * soldPerMwh - a.capex * move(spread.capex) * 1e6 * capacityMW - a.opex * move(spread.opex) * 1e6 * capacityMW * years;
  }
  values.sort();
  const at = q => values[Math.min(n - 1, Math.floor(q * n))];
  return { values, chance: values.reduce((s, v) => s + (v > 0 ? 1 : 0), 0) / n, bad: at(0.1), middle: at(0.5), good: at(0.9) };
}
