// The browser's economics must agree with the server's formulas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, bdt, breakEven, evaluate, sensitivity } from '../js/features/finance-model.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const AEP = 206000, MW = 108;

test('NPV, revenue and capex of a hand-made two-year project', () => {
  const a = { capex: 1, opex: 0, tariff: 1, discount: 10, life: 2, degradation: 0 };
  const r = evaluate(1000, 1, a); // 1 m BDT build cost, 1 m BDT a year
  near(r.npv, -1e6 + 1e6 / 1.1 + 1e6 / 1.21);
  near(r.payback, 1);
  near(r.irr, (Math.sqrt(5) - 1) / 2, 1e-4);
});

test('the cost of energy is exactly the break-even price', () => {
  const e = breakEven(AEP, MW, DEFAULTS);
  near(evaluate(AEP, MW, DEFAULTS).lcoe, e.tariff);
  near(evaluate(AEP, MW, { ...DEFAULTS, tariff: e.tariff }).npv / 1e9, 0, 1e-6);
  near(evaluate(AEP, MW, { ...DEFAULTS, capex: e.capex }).npv / 1e9, 0, 1e-6);
  near(evaluate(e.energy, MW, DEFAULTS).npv / 1e9, 0, 1e-6);
});

test('no energy gives no cost of energy, no return and no break-even', () => {
  const r = evaluate(0, MW, DEFAULTS);
  assert.equal(r.lcoe, null); assert.equal(r.irr, null); assert.equal(r.payback, null);
  assert.deepEqual(breakEven(0, MW, DEFAULTS), { tariff: null, capex: null, energy: null });
});

test('sensitivity: better inputs never lower the value, largest effect first', () => {
  const base = evaluate(AEP, MW, DEFAULTS).npv, rows = sensitivity(AEP, MW, DEFAULTS);
  rows.forEach(r => assert.ok(r.low <= base && r.high >= base, r.key));
  const spans = rows.map(r => r.high - r.low);
  assert.deepEqual(spans, [...spans].sort((x, y) => y - x));
});

test('money labels', () => {
  assert.equal(bdt(-16.44e9), '\u2212BDT 16.4 bn'); assert.equal(bdt(881e6), 'BDT 881 m'); assert.equal(bdt(NaN), '\u2014');
});
