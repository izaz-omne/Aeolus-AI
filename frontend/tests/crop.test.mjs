import assert from 'node:assert/strict';
import test from 'node:test';
import { centre, place } from '../js/docs/crop.js';

test('a photo always fills the whole square, wherever it is dragged', () => {
  for (const size of [{ w: 400, h: 400 }, { w: 3000, h: 4000 }, { w: 4000, h: 1000 }]) for (const zoom of [0.2, 1, 2.5, 9]) for (const c of [-3, 0, 0.4, 1, 7]) {
    const p = place(size, { zoom, cx: c, cy: 1 - c });
    assert.ok(p.x <= 0 && p.y <= 0 && p.x + p.width >= 1 - 1e-9 && p.y + p.height >= 1 - 1e-9);
    assert.ok(Math.abs(p.width / p.height - size.w / size.h) < 1e-9, 'never stretched');
  }
});

test('zoom keeps the middle of the picture in the middle', () => {
  const p = place({ w: 3000, h: 4000 }, { zoom: 2, cx: 0.45, cy: 0.4 }), next = place({ w: 3000, h: 4000 }, { zoom: 3, ...centre(p) });
  assert.ok(Math.abs(centre(next).cx - 0.45) < 1e-9 && Math.abs(centre(next).cy - 0.4) < 1e-9);
});
