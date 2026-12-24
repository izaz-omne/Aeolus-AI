// The app says AI: no page or script may show "ML" or "machine learning".
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const files = [
  ...readdirSync(root).filter((f) => f.endsWith('.html')),
  ...readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js') && f !== 'wording.js').map((f) => `js/${f}`),
  ...readdirSync(new URL('js/features/', root)).filter((f) => f.endsWith('.js')).map((f) => `js/features/${f}`),
  ...readdirSync(new URL('js/docs/', root)).map((f) => `js/docs/${f}`),
  'docs/index.html', 'grid/index.html',
];

for (const file of files) {
  test(`${file} says AI, not ML`, () => {
    // Search keywords in the FAQ bot are never shown, so a visitor may still type the old words.
    const text = readFileSync(new URL(file, root), 'utf8').replace(/keys: \[[^\]]*\]/g, '');
    assert.deepEqual(text.match(/\bML\b|machine[- ]learning/gi)?.filter((w) => w !== 'ml') ?? [], []);
  });
}
