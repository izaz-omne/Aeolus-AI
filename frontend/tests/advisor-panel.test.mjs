import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ASSUMPTION_FIELDS,
  DEFAULT_ASSUMPTION_LABEL,
  DEFAULT_DISCLAIMER,
  MAX_QUESTION_CHARS,
  MAX_SITE_IDS,
  buildAdvisorPayload,
  buildAdvisorReportMarkup,
  classifyAdvisorError,
  diffAssumptions,
  escapeHtml,
  extractEchoedAssumptions,
  formatAssumptionValue,
  formatBdt,
  formatDurationMs,
  formatLcoe,
  normalizeActions,
  normalizeLanguage,
  renderAdvisorMarkdown,
} from '../js/features/advisor-panel.js';
import { ApiError } from '../js/api.js';

const UUID_1 = '11111111-1111-1111-1111-111111111111';
const UUID_2 = '22222222-2222-2222-2222-222222222222';
const UUID_3 = '33333333-3333-3333-3333-333333333333';
const UUID_4 = '44444444-4444-4444-4444-444444444444';
const UUID_5 = '55555555-5555-5555-5555-555555555555';
const UUID_6 = '66666666-6666-6666-6666-666666666666';

const SAMPLE_ASSUMPTIONS = {
  capex_bdt_per_mw: 180000000,
  fixed_opex_bdt_per_mw_year: 4500000,
  variable_opex_bdt_per_mwh: 0,
  tariff_bdt_per_mwh: 12000,
  discount_rate: 0.1,
  project_life_years: 20,
  degradation_per_year: 0.005,
  debt_share: 0.7,
  debt_interest: 0.09,
  debt_years: 12,
};

test('ASSUMPTION_FIELDS defines all 10 financial assumptions', () => {
  assert.equal(ASSUMPTION_FIELDS.length, 10);
  const keys = ASSUMPTION_FIELDS.map((f) => f.key);
  assert.deepEqual(keys, Object.keys(SAMPLE_ASSUMPTIONS));
});

test('normalizeLanguage supports en, bn, and omits invalid values', () => {
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage(' BN '), 'bn');
  assert.equal(normalizeLanguage('fr'), null);
  assert.equal(normalizeLanguage(''), null);
  assert.equal(normalizeLanguage(null), null);
});

test('buildAdvisorPayload trims question, bounds length, deduplicates/caps site_ids, and filters unknown keys', () => {
  assert.equal(buildAdvisorPayload({ question: '   ' }), null);
  assert.equal(buildAdvisorPayload({ question: '' }), null);

  const longQuestion = 'a'.repeat(MAX_QUESTION_CHARS + 50);
  const longPayload = buildAdvisorPayload({ question: `  ${longQuestion}  ` });
  assert.equal(longPayload.question.length, MAX_QUESTION_CHARS);
  assert.equal('site_ids' in longPayload, false);
  assert.equal('language' in longPayload, false);
  assert.equal('assumptions' in longPayload, false);

  const fullPayload = buildAdvisorPayload({
    question: 'Compare sites',
    siteIds: [UUID_1, 'not-a-uuid', UUID_1.toUpperCase(), UUID_2, UUID_3, UUID_4, UUID_5, UUID_6],
    language: 'bn',
    assumptions: {
      tariff_bdt_per_mwh: 14000,
      variable_opex_bdt_per_mwh: 0,
      unknown_extra_field: 999,
      blank_field: '',
    },
  });

  assert.equal(fullPayload.question, 'Compare sites');
  assert.deepEqual(fullPayload.site_ids, [UUID_1, UUID_2, UUID_3, UUID_4, UUID_5]);
  assert.equal(fullPayload.site_ids.length, MAX_SITE_IDS);
  assert.equal(fullPayload.language, 'bn');
  assert.deepEqual(fullPayload.assumptions, {
    tariff_bdt_per_mwh: 14000,
    variable_opex_bdt_per_mwh: 0,
  });
});

test('diffAssumptions returns null when unchanged and sends only changed fields including zero', () => {
  assert.equal(diffAssumptions(SAMPLE_ASSUMPTIONS, { ...SAMPLE_ASSUMPTIONS }), null);

  const draftStrings = Object.fromEntries(
    Object.entries(SAMPLE_ASSUMPTIONS).map(([k, v]) => [k, String(v)]),
  );
  assert.equal(diffAssumptions(SAMPLE_ASSUMPTIONS, draftStrings), null);

  const modified = {
    ...draftStrings,
    tariff_bdt_per_mwh: '14000',
    discount_rate: '0',
    variable_opex_bdt_per_mwh: '250',
    extra_key: '123',
  };
  assert.deepEqual(diffAssumptions(SAMPLE_ASSUMPTIONS, modified), {
    variable_opex_bdt_per_mwh: 250,
    tariff_bdt_per_mwh: 14000,
    discount_rate: 0,
  });
});

test('normalizeActions preserves real actions without inventing entries', () => {
  assert.deepEqual(normalizeActions(null), []);
  assert.deepEqual(normalizeActions([]), []);

  const normalized = normalizeActions([
    { name: 'understand.select_sites', kind: 'llm', status: 'skipped', summary: 'site_ids provided', duration_ms: 0 },
    { name: 'technical.physics_yield', kind: 'service', status: 'completed', summary: 'Computed AEP', duration_ms: 42.3 },
    { name: 'financial.evaluate_site', kind: 'node', status: 'failed', summary: 'Missing curve', duration_ms: 11 },
    null,
  ]);

  assert.equal(normalized.length, 3);
  assert.deepEqual(normalized[0], {
    name: 'understand.select_sites',
    kind: 'llm',
    status: 'skipped',
    summary: 'site_ids provided',
    duration_ms: 0,
  });
  assert.equal(normalized[1].status, 'completed');
  assert.equal(normalized[2].status, 'failed');
});

test('classifyAdvisorError handles 401, 422, 429, 502/504, 503, timeout, and network errors', () => {
  const err401 = classifyAdvisorError(new ApiError('Expired', { status: 401, code: 'NOT_AUTHENTICATED' }));
  assert.equal(err401.kind, 'auth');
  assert.equal(err401.requiresSignIn, true);
  assert.equal(err401.canRetry, false);

  const err422 = classifyAdvisorError(new ApiError('discount_rate must be <= 1', { status: 422, code: 'VALIDATION_ERROR' }));
  assert.equal(err422.kind, 'validation');
  assert.match(err422.message, /discount_rate/);
  assert.equal(err422.canRetry, false);

  const err429 = classifyAdvisorError(new ApiError('Rate limited', { status: 429, code: 'RATE_LIMITED', retryAfter: 45 }));
  assert.equal(err429.kind, 'rate_limit');
  assert.equal(err429.retryAfter, 45);
  assert.equal(err429.canRetry, true);

  const err503 = classifyAdvisorError(new ApiError('Groq unavailable', { status: 503, code: 'CHAT_UNAVAILABLE' }));
  assert.equal(err503.kind, 'unavailable');

  const err502 = classifyAdvisorError(new ApiError('Bad gateway', { status: 502 }));
  assert.equal(err502.kind, 'waking');

  const errTimeout = classifyAdvisorError(new ApiError('Timed out', { isTimeout: true }));
  assert.equal(errTimeout.kind, 'timeout');

  const errNet = classifyAdvisorError(new ApiError('Network down', { isNetworkError: true }));
  assert.equal(errNet.kind, 'network');
});

test('formatting helpers handle BDT, null LCOE, duration, assumptions, and HTML escaping', () => {
  assert.equal(formatBdt(0), 'BDT 0');
  assert.match(formatBdt(-12500000), /^-BDT 12\.50M/);
  assert.match(formatBdt(2400000000), /^BDT 2\.40B/);
  assert.equal(formatBdt(NaN), '—');

  assert.deepEqual(formatLcoe(8500.4, null), {
    text: 'BDT 8,500 / MWh',
    note: null,
  });
  assert.deepEqual(formatLcoe(null, '0 turbines configured'), {
    text: 'N/A',
    note: '0 turbines configured',
  });

  assert.equal(formatDurationMs(250), '250 ms');
  assert.equal(formatDurationMs(1500), '1.50 s');
  assert.equal(formatDurationMs(null), '—');

  assert.match(formatAssumptionValue('discount_rate', 0.1), /10\.0%/);
  assert.equal(formatAssumptionValue('project_life_years', 20), '20 years');

  assert.equal(
    escapeHtml('<script>alert("x")</script> & \'y\''),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
  );
});

test('renderAdvisorMarkdown uses DOMPurify FORBID_TAGS and safe fallback', () => {
  const fallback = renderAdvisorMarkdown('<script>alert(1)</script>\n\nLine 2');
  assert.match(fallback, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(fallback, /<script>/);

  let receivedOpts = null;
  const sanitized = renderAdvisorMarkdown('**Cox\'s Bazar**', {
    marked: { parse: (s) => `<p>${s}</p>` },
    DOMPurify: {
      sanitize: (html, opts) => {
        receivedOpts = opts;
        return html;
      },
    },
  });
  assert.equal(sanitized, '<p>**Cox\'s Bazar**</p>');
  assert.deepEqual(receivedOpts.FORBID_TAGS, ['img', 'style', 'form', 'input', 'script', 'iframe']);
});

test('extractEchoedAssumptions and buildAdvisorReportMarkup render real sections, EXTRAPOLATING badge, BN text, null LCOE, and escape XSS', () => {
  const sampleResult = {
    answer: '## তুলনামূলক সারাংশ\n\nসিরাজগঞ্জ সাইটে বাতাসের গতি কম। <img src=x onerror=alert(1)>',
    language: 'bn',
    sites: [
      {
        site_id: UUID_1,
        name: 'Sirajganj <script>alert(1)</script>',
        extrapolating: true,
        technical: {
          resource: { mean_ws_ms: 3.4, weibull_k: 1.9, weibull_a: 3.8 },
          physics: { aep_mwh: 0, capacity_factor: 0.11, turbine_class_id: 'g36', n_turbines: 0, rated_power_kw: 0 },
          ml: { aep_mwh: 0, capacity_factor: 0.28, correction_factor: 2.55, range_cf: { low: 0.2, high: 0.35 }, caveat: 'Upper range' },
        },
        financial: {
          currency: 'BDT',
          capacity_mw: 0,
          physics: { lcoe_bdt_per_mwh: null, npv_bdt: -1000, lcoe_note: '0 turbines configured', scenario_label: 'conservative physics screening estimate' },
          ml: { lcoe_bdt_per_mwh: null, npv_bdt: -500, lcoe_note: '0 turbines configured', scenario_label: 'AI upper-range scenario (not a prediction)' },
          assumptions: SAMPLE_ASSUMPTIONS,
          assumption_label: DEFAULT_ASSUMPTION_LABEL,
          ml_caveat: 'AI-based financial figures are an upper-range screening scenario.',
          disclaimer: DEFAULT_DISCLAIMER,
        },
      },
    ],
    report: {
      language: 'bn',
      sections: [
        {
          key: 'site_overview',
          title: 'Site overview',
          data: {
            site_count: 1,
            sites: [
              { site_id: UUID_1, name: 'Sirajganj <script>alert(1)</script>', turbine_class_id: 'g36', n_turbines: 0, rated_power_kw: 0, capacity_mw: 0, extrapolating: true },
            ],
          },
        },
        {
          key: 'yield_comparison',
          title: 'Physics vs AI yield',
          data: {
            sites: [
              {
                site_id: UUID_1,
                name: 'Sirajganj',
                extrapolating: true,
                physics: { aep_mwh: 0, capacity_factor: 0.11 },
                ml: { aep_mwh: 0, capacity_factor: 0.28, correction_factor: 2.55, range_cf: { low: 0.2, high: 0.35 }, caveat: 'Extrapolating below US range' },
              },
            ],
            note: 'single site, no comparison',
          },
        },
        {
          key: 'financial',
          title: 'Financial screening',
          data: {
            currency: 'BDT',
            assumption_label: DEFAULT_ASSUMPTION_LABEL,
            ml_caveat: 'Upper-range screening scenario only.',
            assumptions: SAMPLE_ASSUMPTIONS,
            sites: [
              {
                site_id: UUID_1,
                name: 'Sirajganj',
                extrapolating: true,
                capacity_mw: 0,
                physics: { lcoe_bdt_per_mwh: null, npv_bdt: -1000, lcoe_note: '0 turbines configured' },
                ml: { lcoe_bdt_per_mwh: null, npv_bdt: -500, lcoe_note: '0 turbines configured' },
              },
            ],
          },
        },
        {
          key: 'limitations',
          title: 'Limitations',
          data: {
            items: ['Screening level only'],
            extrapolating_sites: ['Sirajganj'],
            failed_actions: [{ name: 'forecast.fetch', summary: 'Not enabled in v1' }],
          },
        },
        {
          key: 'disclaimer',
          title: 'Disclaimer',
          data: { text: DEFAULT_DISCLAIMER },
        },
      ],
      disclaimer: DEFAULT_DISCLAIMER,
    },
    disclaimer: DEFAULT_DISCLAIMER,
  };

  assert.deepEqual(extractEchoedAssumptions(sampleResult), SAMPLE_ASSUMPTIONS);

  const html = buildAdvisorReportMarkup(sampleResult);
  assert.match(html, /class="f5-md is-bn" lang="bn"/);
  assert.match(html, /EXTRAPOLATING/);
  assert.match(html, /0 turbines configured/);
  assert.match(html, /illustrative assumption, not Bangladesh market data/);
  assert.match(html, /demo screening data, not bankable/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  // Absent sections must be omitted, and P50/P75/P90, IRR, DSCR must never be invented
  assert.doesNotMatch(html, /data-pf1-section="forecast"/);
  assert.doesNotMatch(html, /data-pf1-section="wind_resource"/);
  assert.doesNotMatch(html, /\bP50\b|\bP75\b|\bP90\b|\bIRR\b|\bDSCR\b/);
});
