import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WHATIF_PRESETS,
  getWhatIfBaseline,
  buildWhatIfPresets,
  resolveWhatIfPreset,
  buildWhatIfPayload,
  buildWhatIfMarkup,
  buildSitePatch,
} from '../js/features/ranking-whatif.js';

function makeWhatIfResponse({
  extrapolating = false,
  baseCount = 10,
  baseClass = 'g36',
  scenCount = 15,
  scenClass = 'g36',
} = {}) {
  return {
    site_id: '11111111-1111-1111-1111-111111111111',
    site_name: extrapolating ? 'Sirajganj' : "Cox's Bazar",
    matched_reference: {
      code: extrapolating ? 'SRJ' : 'CXB',
      name: extrapolating ? 'Sirajganj' : "Cox's Bazar",
      state: 'BD',
      distance_m: 1200,
    },
    mean_ws_ms: extrapolating ? 3.85 : 5.42,
    factor: 2.5,
    extrapolating,
    baseline: {
      turbine_class_id: baseClass,
      n_turbines: baseCount,
      rated_power_kw: 3600,
      installed_capacity_mw: 36,
      physics_aep_mwh: 42000,
      physics_cf: 0.133,
      corrected_aep_mwh: 105000,
      corrected_cf: 0.333,
      range_cf: { low: 0.28, high: 0.38 },
    },
    scenario: {
      turbine_class_id: scenClass,
      n_turbines: scenCount,
      rated_power_kw: 3600,
      installed_capacity_mw: 54,
      physics_aep_mwh: 63000,
      physics_cf: 0.133,
      corrected_aep_mwh: 157500,
      corrected_cf: 0.333,
      range_cf: { low: 0.28, high: 0.38 },
    },
    delta: {
      n_turbines: scenCount - baseCount,
      installed_capacity_mw: 18,
      physics_aep_mwh: 21000,
      corrected_aep_mwh: 52500,
      physics_aep_pct_change: 50,
      corrected_aep_pct_change: 50,
    },
    model: {
      trained_on: 30,
      physics_mae_cf: 0.12,
      loo_mae_cf: 0.05,
    },
    caveat: 'Upper-range screening scenario.',
    disclaimer: 'demo screening data, not bankable',
  };
}

test('buildWhatIfPresets generates 5 approved presets with actual counts and valid WhatIfIn payloads', () => {
  assert.equal(WHATIF_PRESETS.length, 5);
  const presets = buildWhatIfPresets({ count: 10, model: 'g36' }, ['g36', 'g45', 'g62']);
  assert.deepEqual(
    presets.map((p) => ({
      id: p.id,
      label: p.label,
      count: p.count,
      turbine_class_id: p.turbine_class_id,
      capped: p.capped,
      payload: p.payload,
    })),
    [
      {
        id: 'half',
        label: 'Half (5)',
        count: 5,
        turbine_class_id: 'g36',
        capped: false,
        payload: { count: 5, turbine_class_id: 'g36' },
      },
      {
        id: 'x1.5',
        label: '+50% (15)',
        count: 15,
        turbine_class_id: 'g36',
        capped: false,
        payload: { count: 15, turbine_class_id: 'g36' },
      },
      {
        id: 'x2',
        label: '×2 (20)',
        count: 20,
        turbine_class_id: 'g36',
        capped: false,
        payload: { count: 20, turbine_class_id: 'g36' },
      },
      {
        id: 'g45',
        label: 'Try 4.5 MW (g45)',
        count: 10,
        turbine_class_id: 'g45',
        capped: false,
        payload: { count: 10, turbine_class_id: 'g45' },
      },
      {
        id: 'g62',
        label: 'Try 6.2 MW (g62)',
        count: 10,
        turbine_class_id: 'g62',
        capped: false,
        payload: { count: 10, turbine_class_id: 'g62' },
      },
    ],
  );
  for (const p of presets) {
    assert.deepEqual(Object.keys(p.payload).sort(), ['count', 'turbine_class_id']);
  }
});

test('buildWhatIfPresets rounds odd counts and clamps to 1..80 with honest capped labels', () => {
  const odd = buildWhatIfPresets({ count: 15, model: 'g45' }, ['g36', 'g45', 'g62']);
  assert.equal(odd[0].count, 8);
  assert.equal(odd[0].label, 'Half (8)');
  assert.equal(odd[0].turbine_class_id, 'g45');
  assert.equal(odd[1].count, 23);
  assert.equal(odd[1].label, '+50% (23)');
  assert.equal(odd[2].count, 30);
  assert.equal(odd[2].label, '×2 (30)');

  const minSite = buildWhatIfPresets({ count: 1, model: 'g36' });
  assert.equal(minSite[0].count, 1);
  assert.equal(minSite[0].cappedMin, true);
  assert.equal(minSite[0].capped, true);
  assert.match(minSite[0].label, /1/);
  assert.match(minSite[0].label, /capped/);

  const exact80 = buildWhatIfPresets({ count: 40, model: 'g36' });
  assert.equal(exact80[2].count, 80);
  assert.equal(exact80[2].cappedMax, false);
  assert.equal(exact80[2].label, '×2 (80)');

  const fifty = buildWhatIfPresets({ count: 50, model: 'g36' });
  assert.equal(fifty[1].count, 75);
  assert.equal(fifty[1].cappedMax, false);
  assert.equal(fifty[1].label, '+50% (75)');
  assert.equal(fifty[2].count, 80);
  assert.equal(fifty[2].cappedMax, true);
  assert.match(fifty[2].label, /80/);
  assert.match(fifty[2].label, /capped/);

  for (const count of [54, 60, 80]) {
    const high = buildWhatIfPresets({ count, model: 'g36' });
    for (const id of ['x1.5', 'x2']) {
      const p = high.find((item) => item.id === id);
      assert.equal(p.count, 80);
      assert.equal(p.cappedMax, true);
      assert.match(p.label, /80/);
      assert.match(p.label, /capped/);
    }
  }
});

test('resolveWhatIfPreset starts fresh from saved baseline and respects available classes', () => {
  const site = { count: 12, model: 'g45' };
  assert.deepEqual(getWhatIfBaseline(site, ['g36', 'g45', 'g62']), {
    count: 12,
    turbine_class_id: 'g45',
  });

  const g62 = resolveWhatIfPreset('g62', site, ['g36', 'g45', 'g62']);
  assert.deepEqual(g62.payload, { count: 12, turbine_class_id: 'g62' });

  const x2 = resolveWhatIfPreset('x2', site, ['g36', 'g45', 'g62']);
  assert.deepEqual(x2.payload, { count: 24, turbine_class_id: 'g45' });

  assert.equal(resolveWhatIfPreset('unknown', site), null);
  assert.equal(resolveWhatIfPreset('g62', site, ['g36', 'g45']), null);
});

test('buildWhatIfPayload enforces 1..80 integer count and emits only count and optional turbine_class_id', () => {
  assert.deepEqual(buildWhatIfPayload(10), { count: 10 });
  assert.deepEqual(buildWhatIfPayload(15, 'g45'), { count: 15, turbine_class_id: 'g45' });
  assert.throws(() => buildWhatIfPayload(0, 'g36'), RangeError);
  assert.throws(() => buildWhatIfPayload(81, 'g36'), RangeError);
  assert.throws(() => buildWhatIfPayload(12.5, 'g36'), RangeError);
});

test('buildWhatIfMarkup keeps baseline vs scenario, physics + ML, extrapolating badge, and disclaimer', () => {
  const normalHtml = buildWhatIfMarkup(makeWhatIfResponse({ extrapolating: false }), {
    site: { id: '11111111-1111-1111-1111-111111111111', name: "Cox's Bazar", count: 10, model: 'g36' },
  });
  assert.match(normalHtml, /Preview only — saved site layout is unchanged/);
  assert.match(normalHtml, /Baseline \(saved\)/);
  assert.match(normalHtml, /Scenario \(preview\)/);
  assert.match(normalHtml, /Physics screening/);
  assert.match(normalHtml, /ML upper-range/);
  assert.match(normalHtml, /42,000/);
  assert.match(normalHtml, /105,000/);
  assert.match(normalHtml, /63,000/);
  assert.match(normalHtml, /157,500/);
  assert.match(normalHtml, /demo screening data, not bankable/);
  assert.doesNotMatch(normalHtml, /EXTRAPOLATING/);

  const extrapHtml = buildWhatIfMarkup(makeWhatIfResponse({ extrapolating: true }), {
    site: { id: '22222222-2222-2222-2222-222222222222', name: 'Sirajganj', count: 10, model: 'g36' },
  });
  assert.match(extrapHtml, /EXTRAPOLATING/);
  assert.match(extrapHtml, /demo screening data, not bankable/);

  const unchangedPatch = buildSitePatch(
    { count: 10, model: 'g36' },
    { n_turbines: 10, turbine_class_id: 'g36' },
  );
  assert.deepEqual(unchangedPatch, {});
});
