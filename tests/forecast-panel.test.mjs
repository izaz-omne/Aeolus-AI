import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALLOWED_FORECAST_HOURS,
  DEFAULT_DISCLAIMER,
  DEFAULT_FORECAST_HOURS,
  buildAssumptionsItems,
  buildForecastPath,
  buildGenerationChartSvg,
  buildWindSpeedChartSvg,
  choosePowerUnit,
  classifyForecastError,
  escapeHtml,
  formatCapacityFactor,
  formatEnergyKwh,
  formatForecastTimestamp,
  formatHeightSummary,
  formatPowerKw,
  isUuid,
  normalizeForecastHours,
} from '../js/features/forecast-panel.js';
import { ApiError } from '../js/api.js';

const UUID_1 = '11111111-1111-1111-1111-111111111111';

function makeSeries(hours, { baseSpeed = 6.2, basePowerKw = 1800 } = {}) {
  const start = Date.UTC(2026, 11, 15, 0, 0, 0);
  return Array.from({ length: hours }, (_, i) => {
    const ts = new Date(start + i * 3600 * 1000).toISOString().replace('.000Z', 'Z');
    const ws = Math.max(0, Number((baseSpeed + Math.sin(i / 4) * 2.1).toFixed(2)));
    const kw = Math.max(0, Number((basePowerKw + Math.sin(i / 4) * 650).toFixed(1)));
    return {
      timestamp: ts,
      wind_speed_ms: ws,
      wind_direction_deg: (210 + i * 3) % 360,
      estimated_power_kw: kw,
      interval_energy_kwh: kw,
    };
  });
}

test('ALLOWED_FORECAST_HOURS and normalizeForecastHours enforce 24, 48, 72', () => {
  assert.deepEqual(ALLOWED_FORECAST_HOURS, [24, 48, 72]);
  assert.equal(DEFAULT_FORECAST_HOURS, 24);
  assert.equal(normalizeForecastHours(24), 24);
  assert.equal(normalizeForecastHours('48'), 48);
  assert.equal(normalizeForecastHours(72), 72);
  assert.equal(normalizeForecastHours(12), 24);
  assert.equal(normalizeForecastHours('invalid'), 24);
  assert.equal(normalizeForecastHours(null), 24);
});

test('isUuid and buildForecastPath validate UUID and build query string', () => {
  assert.equal(isUuid(UUID_1), true);
  assert.equal(isUuid('local-site-1'), false);

  assert.equal(buildForecastPath('local-site-1', 24), null);
  assert.equal(
    buildForecastPath(` ${UUID_1} `, 48),
    `/sites/${UUID_1}/forecast?hours=48`,
  );
  assert.equal(
    buildForecastPath(UUID_1, 999),
    `/sites/${UUID_1}/forecast?hours=24`,
  );
});

test('formatting helpers handle timestamps, energy, power, capacity factor, and height summary', () => {
  assert.equal(formatForecastTimestamp('2026-12-15T06:30:00Z'), '2026-12-15 06:30 UTC');
  assert.equal(formatForecastTimestamp(''), '—');
  assert.equal(formatForecastTimestamp('not-a-date'), 'not-a-date');

  assert.equal(formatEnergyKwh(450.2), '450 kWh');
  assert.equal(formatEnergyKwh(12450), '12.45 MWh (12,450 kWh)');
  assert.equal(formatEnergyKwh(NaN), '—');

  assert.equal(formatPowerKw(850.4), '850 kW');
  assert.equal(formatPowerKw(2500), '2.50 MW');
  assert.equal(formatPowerKw(null), '—');

  assert.deepEqual(formatCapacityFactor(0.314), {
    text: '31.4%',
    sub: 'estimated over window',
  });
  assert.deepEqual(formatCapacityFactor(null), {
    text: 'N/A',
    sub: '0 turbines / no rated capacity',
  });

  assert.equal(formatHeightSummary(80, 90, -10), '80 m wind vs 90 m hub (-10 m, no shear)');
  assert.equal(formatHeightSummary(120, 105, 15), '120 m wind vs 105 m hub (+15 m, no shear)');
  assert.equal(formatHeightSummary(null, null, null), '—');
});

test('choosePowerUnit selects kW below 1000 kW and MW at or above 1000 kW', () => {
  assert.deepEqual(choosePowerUnit([]), { unit: 'kW', scale: 1 });
  assert.deepEqual(choosePowerUnit([{ estimated_power_kw: 650 }]), { unit: 'kW', scale: 1 });
  assert.deepEqual(choosePowerUnit([{ estimated_power_kw: 1000 }]), { unit: 'MW', scale: 1000 });
});

test('buildWindSpeedChartSvg and buildGenerationChartSvg render 24h/48h/72h SVG charts with units and no NaN', () => {
  for (const hours of [24, 48, 72]) {
    const series = makeSeries(hours);
    const wsHtml = buildWindSpeedChartSvg(series, { windHeightM: 80, forecastHours: hours });
    assert.match(wsHtml, /<svg viewBox="0 0 312 128"/);
    assert.match(wsHtml, /at 80 m/);
    assert.match(wsHtml, new RegExp(`${hours} h \\(m\\/s\\)`));
    assert.match(wsHtml, /UTC · Open-Meteo/);
    assert.doesNotMatch(wsHtml, /NaN/);

    const genHtml = buildGenerationChartSvg(series, {
      forecastHours: hours,
      nTurbines: 6,
      ratedCapacityKw: 18000,
    });
    assert.match(genHtml, /<svg viewBox="0 0 312 128"/);
    assert.match(genHtml, /Estimated generation \(MW\)/);
    assert.match(genHtml, /Estimate · power curve/);
    assert.doesNotMatch(genHtml, /NaN/);
  }
});

test('SVG chart builders handle single-point, 0-turbine all-zero, and empty series cleanly', () => {
  const emptyWs = buildWindSpeedChartSvg([], { windHeightM: 120, forecastHours: 24 });
  assert.match(emptyWs, /No hourly wind speed points available/);
  assert.doesNotMatch(emptyWs, /<svg/);

  const emptyGen = buildGenerationChartSvg([], { forecastHours: 24 });
  assert.match(emptyGen, /No hourly generation estimate points available/);
  assert.doesNotMatch(emptyGen, /<svg/);

  const single = makeSeries(1, { baseSpeed: 5.5, basePowerKw: 400 });
  const singleWs = buildWindSpeedChartSvg(single, { windHeightM: 80, forecastHours: 24 });
  assert.match(singleWs, /<circle /);
  assert.doesNotMatch(singleWs, /NaN/);

  const singleGen = buildGenerationChartSvg(single, { forecastHours: 24, nTurbines: 1, ratedCapacityKw: 3000 });
  assert.match(singleGen, /Estimated generation \(kW\)/);
  assert.match(singleGen, /<circle /);
  assert.doesNotMatch(singleGen, /NaN/);

  const zeroSeries = makeSeries(24, { baseSpeed: 0, basePowerKw: 0 }).map((p) => ({
    ...p,
    wind_speed_ms: 1.5,
    estimated_power_kw: 0,
    interval_energy_kwh: 0,
  }));
  const zeroGen = buildGenerationChartSvg(zeroSeries, {
    forecastHours: 24,
    nTurbines: 0,
    ratedCapacityKw: 0,
  });
  assert.match(zeroGen, /0 turbines placed \(0 kW est\.\)/);
  assert.doesNotMatch(zeroGen, /NaN/);
});

test('buildAssumptionsItems returns backend assumptions or safe fallback', () => {
  const fromApi = buildAssumptionsItems({
    assumptions: ['  Height diff -10 m without shear  ', '', 'Open-Meteo CC BY 4.0'],
  });
  assert.deepEqual(fromApi, [
    'Height diff -10 m without shear',
    'Open-Meteo CC BY 4.0',
  ]);

  const fallback = buildAssumptionsItems({ wind_height_m: 120, hub_height_m: 105 });
  assert.equal(fallback.length, 3);
  assert.match(fallback[0], /120 m vs 105 m hub height without vertical shear scaling/);
});

test('classifyForecastError maps 401, 404, 422 variants, 429, 503, 502/504, timeout, and network', () => {
  const e401 = classifyForecastError(new ApiError('Expired', { status: 401, code: 'NOT_AUTHENTICATED' }));
  assert.equal(e401.kind, 'auth');
  assert.equal(e401.requiresSignIn, true);
  assert.equal(e401.canRetry, false);

  const e404 = classifyForecastError(new ApiError('Missing site', { status: 404, code: 'SITE_NOT_FOUND' }));
  assert.equal(e404.kind, 'not_found');
  assert.equal(e404.canRetry, false);

  const eCoords = classifyForecastError(
    new ApiError('Site missing coordinates', { status: 422, code: 'FORECAST_MISSING_COORDINATES' }),
  );
  assert.equal(eCoords.kind, 'missing_coordinates');
  assert.equal(eCoords.canRetry, false);

  const eCurve = classifyForecastError(
    new ApiError('Site missing power curve', { status: 422, code: 'FORECAST_MISSING_POWER_CURVE' }),
  );
  assert.equal(eCurve.kind, 'missing_power_curve');
  assert.equal(eCurve.canRetry, false);

  const e422 = classifyForecastError(
    new ApiError('hours must be 24, 48, or 72', { status: 422, code: 'VALIDATION_ERROR' }),
  );
  assert.equal(e422.kind, 'validation');

  const e429 = classifyForecastError(
    new ApiError('Too many requests', { status: 429, code: 'RATE_LIMITED', retryAfter: 30 }),
  );
  assert.equal(e429.kind, 'rate_limit');
  assert.equal(e429.retryAfter, 30);
  assert.equal(e429.canRetry, true);

  const e503 = classifyForecastError(
    new ApiError('Open-Meteo down', { status: 503, code: 'FORECAST_UNAVAILABLE' }),
  );
  assert.equal(e503.kind, 'unavailable');
  assert.equal(e503.canRetry, true);

  const e502 = classifyForecastError(new ApiError('Waking', { status: 502 }));
  assert.equal(e502.kind, 'waking');

  const eTimeout = classifyForecastError(new ApiError('Timed out', { isTimeout: true }));
  assert.equal(eTimeout.kind, 'timeout');

  const eNet = classifyForecastError(new ApiError('Offline', { isNetworkError: true }));
  assert.equal(eNet.kind, 'network');
});

test('escapeHtml neutralizes HTML/script payloads and DEFAULT_DISCLAIMER matches contract', () => {
  assert.equal(DEFAULT_DISCLAIMER, 'demo screening data, not bankable');
  assert.equal(
    escapeHtml('<img src=x onerror="alert(1)"> & \'test\''),
    '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;test&#39;',
  );
});
