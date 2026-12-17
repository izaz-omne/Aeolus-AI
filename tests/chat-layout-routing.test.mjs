import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');

function sliceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `Missing start marker: ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `Missing end marker: ${endMarker}`);
  return source.slice(start, end);
}

/**
 * Load the real signed-in layout functions from js/app.js into an isolated VM context
 * so tests execute the actual production parser, validator, layout generator, and guard.
 */
function createAppLayoutHarness() {
  const helpersBlock = sliceBetween(
    APP_SOURCE,
    'const DEG = Math.PI / 180;',
    'const SITE_COLORS =',
  );
  const geoBlock = sliceBetween(
    APP_SOURCE,
    'const Geo = {',
    'const Merc = {',
  );
  const regionModelsBlock = sliceBetween(
    APP_SOURCE,
    'const REGION = (() => {',
    'const SHEAR =',
  );
  const generateLayoutBlock = sliceBetween(
    APP_SOURCE,
    'function generateLayout(s, keepManual) {',
    'function layoutStats(s) {',
  );
  const assistantSpacingBlock = sliceBetween(
    APP_SOURCE,
    'const STD = [4, 7], TIGHT = [3, 5];',
    'function siteLine(s) {',
  );
  const layoutLogicBlock = sliceBetween(
    APP_SOURCE,
    '  const POINT_KEYS =',
    '  /* ---------- questions about wind and performance',
  );

  const script = `
    ${helpersBlock}
    ${geoBlock}
    ${regionModelsBlock}
    ${generateLayoutBlock}
    ${assistantSpacingBlock}
    const store = {
      sites: [],
      scene: null,
      site() { return null; },
      addSite(o) { const s = { id: 'site-' + (this.sites.length + 1), ...o }; this.sites.push(s); return s; },
      selectSite() {},
      updateSite() {},
    };
    const UI = { config() {} };
    const toast = () => {};
    const siteWind = () => ({ available: false });
    ${layoutLogicBlock}
    globalThis.__harness = {
      REGION,
      MODELS,
      parseLayoutQuery,
      checkLayoutFields,
      signedInLayoutIntent,
      layoutIntent,
      resetDraft: () => { draft = null; },
      hasDraft: () => draft !== null,
    };
  `;

  const context = vm.createContext({
    Math,
    Object,
    Array,
    Set,
    Number,
    String,
    RegExp,
    parseFloat,
    isFinite,
    matchMedia: () => ({ matches: false }),
  });
  vm.runInContext(script, context);
  return context.__harness;
}

test('full 3-field layout & create-site commands resolve locally with Create Site actions', () => {
  const h = createAppLayoutHarness();

  const commands = [
    'wind from 270°, 21.815, 91.86, 12 turbines',
    'create a site at 21.815, 91.86, wind from 270°, 12 turbines',
    'layout 15 turbines at 21.815, 91.86 wind SW 4.5 MW',
    'add a new site at 21.815, 91.86 with 12 turbines from 200 deg',
  ];

  for (const cmd of commands) {
    h.resetDraft();
    const res = h.signedInLayoutIntent(cmd);
    assert.ok(res, `Expected local layout reply for: ${cmd}`);
    assert.equal(res.computed, true);
    assert.ok(Array.isArray(res.actions) && res.actions.length >= 1);
    assert.ok(res.actions.some((a) => a.label.startsWith('Create Site ')), `Missing Create Site button for: ${cmd}`);
    assert.equal(h.hasDraft(), false);
  }
});

test('multi-turn create-site draft collects missing fields and emits Create Site buttons', () => {
  const h = createAppLayoutHarness();

  const step1 = h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.ok(step1);
  assert.match(step1.text, /\*\*wind direction\*\*/);
  assert.equal(h.hasDraft(), true);

  const step2 = h.signedInLayoutIntent('270');
  assert.ok(step2);
  assert.equal(step2.computed, true);
  assert.equal(step2.actions.filter((a) => a.label.startsWith('Create Site ')).length, 3);
  assert.equal(h.hasDraft(), false);

  const longSingleField = h.signedInLayoutIntent('create a new site with 12 turbines on the coast');
  assert.ok(longSingleField);
  assert.match(longSingleField.text, /\*\*wind direction\*\*/);
  assert.match(longSingleField.text, /\*\*latitude and longitude\*\*/);
  assert.equal(h.hasDraft(), true);
});

test('user can leave an unfinished layout draft by asking a normal question or topic query', () => {
  const h = createAppLayoutHarness();

  // Exit via wind speed question
  let res = h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.equal(h.hasDraft(), true);
  assert.ok(res);

  res = h.signedInLayoutIntent("What is the wind speed at Cox's Bazar?");
  assert.equal(res, null);
  assert.equal(h.hasDraft(), false);
  assert.equal(h.signedInLayoutIntent('270'), null);

  // Exit via yield question containing numbers + compass direction
  h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.equal(h.hasDraft(), true);
  res = h.signedInLayoutIntent('What is the yield for 40 turbines from SW?');
  assert.equal(res, null);
  assert.equal(h.hasDraft(), false);

  // Exit via turbine comparison mentioning models (would keep draft alive without topic guard)
  h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.equal(h.hasDraft(), true);
  res = h.signedInLayoutIntent('Compare 6.2 MW and 4.5 MW turbines');
  assert.equal(res, null);
  assert.equal(h.hasDraft(), false);

  // Exit via plain prose follow-up
  h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.equal(h.hasDraft(), true);
  res = h.signedInLayoutIntent("Tell me about Cox's Bazar");
  assert.equal(res, null);
  assert.equal(h.hasDraft(), false);
});

test('messages asking how or whether to add/create a site always route to AI chat', () => {
  const h = createAppLayoutHarness();

  const queries = [
    'How do I add a site?',
    'How can I create a site?',
    'How to create a new site',
    "Should I add a site at Cox's Bazar?",
    'Can I create a site here?',
    'Whether to add a site at 21.815, 91.86',
    'How do I create a site at 21.815, 91.86 with 12 turbines from 270°?',
    'Should I create a site at 21.815, 91.86 with 12 turbines from 270°?',
    'Tell me whether to add a site at 21.815, 91.86 with 12 turbines',
  ];

  for (const q of queries) {
    h.resetDraft();
    assert.equal(h.signedInLayoutIntent(q), null, `Should route to AI chat: ${q}`);
    assert.equal(h.hasDraft(), false);
  }
});

test('"create a site where i can get 60mw" routes to AI chat without starting a draft or MW sizing', () => {
  const h = createAppLayoutHarness();

  const res = h.signedInLayoutIntent('create a site where i can get 60mw');
  assert.equal(res, null);
  assert.equal(h.hasDraft(), false);

  // Even when a draft is open, "create a site where i can get 60mw" does not invent MW sizing and clears draft
  h.signedInLayoutIntent('create a site at 21.815, 91.86 with 12 turbines');
  assert.equal(h.hasDraft(), true);
  assert.equal(h.signedInLayoutIntent('create a site where i can get 60mw'), null);
  assert.equal(h.hasDraft(), false);
});

test('regular AI chat prompts (what-if, yield, ranking, resource) are never hijacked by layoutIntent', () => {
  const h = createAppLayoutHarness();

  const chatPrompts = [
    'Try 50 turbines',
    'Simulate 60 turbines',
    'Show yield for 20 turbines',
    'Rank sites for 30 turbines',
    'Check northwest Bangladesh sites',
    "Cox's Bazar SW monsoon",
    "Calculate the ML-corrected yield for 40 turbines on Cox's Bazar",
    'Compute AEP for 25 turbines at Sirajganj',
    '30 turbines between 4.06, 7.30 m/s',
    'What is the wind speed at Kutubdia Coast?',
    'What happens to AEP with 30 turbines at 21.43, 91.99?',
  ];

  for (const q of chatPrompts) {
    h.resetDraft();
    assert.equal(h.signedInLayoutIntent(q), null, `Should NOT hijack AI chat prompt: ${q}`);
    assert.equal(h.hasDraft(), false);
  }
});

test('js/app.js signed-in ask() wiring follows A1 + B2 and leaves siteQueryIntent & REGION untouched', () => {
  const askFn = sliceBetween(APP_SOURCE, 'const ask = q => {', '$(\'#aiForm\').onsubmit');
  assert.match(askFn, /if \(signedInHandler\?\.ask\)/);
  assert.match(askFn, /signedInLayoutIntent\(q\)/);
  assert.match(askFn, /if \(!r\) \{ signedInHandler\.ask\(q\); return; \}/);
  assert.match(askFn, /deliver\(q, r\);/);

  const signedInBlock = sliceBetween(askFn, 'if (signedInHandler?.ask)', 'let r = null; try { r = layoutIntent(q)');
  assert.doesNotMatch(signedInBlock, /siteQueryIntent/);
  assert.doesNotMatch(signedInBlock, /Explain these numbers/);

  const authChangeBlock = sliceBetween(APP_SOURCE, 'Api.onChange((signedIn, expired) => {', '// r is a local reply');
  assert.match(authChangeBlock, /if \(!signedIn\) \{[^}]*draft = null;/);

  assert.match(APP_SOURCE, /const corners = \[\[89, 23\], \[93, 23\], \[93, 15\.5\], \[89, 15\.5\]\];/);
});
