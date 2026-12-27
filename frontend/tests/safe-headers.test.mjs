// The website must send its protection headers, whichever of the two vercel.json files is used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const inner = read('../vercel.json'), outer = read('../../vercel.json');

test('both vercel.json files send the same headers and rewrites', () => {
  assert.deepEqual(outer.headers, inner.headers);
  assert.deepEqual(outer.rewrites, inner.rewrites);
});

test('no other website can put our pages in a frame, but the planner slide still can', () => {
  const sent = Object.fromEntries(inner.headers.find((r) => r.source === '/(.*)').headers.map((h) => [h.key, h.value]));
  assert.equal(sent['X-Frame-Options'], 'SAMEORIGIN');
  assert.match(sent['Content-Security-Policy'], /frame-ancestors 'self'/);
  assert.equal(sent['X-Content-Type-Options'], 'nosniff');
});
