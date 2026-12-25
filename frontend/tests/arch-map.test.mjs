import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, labelAt, picture, route, VIEWS } from '../js/docs/arch.js';
import { MAP } from '../js/docs/arch-map.js';

const cross = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const bare = b => ({ x: b.x + 3, y: b.y + 2, w: b.w - 6, h: b.h - 4 });

for (const view of VIEWS) test(`figure ${view[0]}: nothing overlaps, and every line ends at a known box`, () => {
  const id = view[0], m = MAP[id], [W, H] = m.size, wrong = [];
  const boxes = Object.keys(m.at).map(n => ({ n, ...bare(boxOf(id, n)) }));
  assert.deepEqual(Object.keys(m.at).sort(), view[3].flatMap(s => s[1]).sort(), 'the steps name exactly the boxes');
  for (const [i, a] of boxes.entries()) {
    if (a.x < 0 || a.y < 0 || a.x + a.w > W || a.y + a.h > H) wrong.push(`${a.n} leaves the picture`);
    for (const b of boxes.slice(i + 1)) if (cross(a, b)) wrong.push(`${a.n} touches ${b.n}`);
    for (const [z, x, y, w, h, title] of m.zones) {
      const [cx, cy] = m.at[a.n], inZone = cx > x && cx < x + w && cy > y && cy < y + h;
      if (inZone && (a.x < x || a.x + a.w > x + w || a.y < y + (title ? 24 : 2) || a.y + a.h > y + h)) wrong.push(`${a.n} does not fit into the frame ${z}`);
      if (!inZone && cross(a, { x, y, w, h })) wrong.push(`${a.n} touches the frame ${z}`);
    }
  }
  const titles = m.zones.filter(z => z[5]).map(([, x, y, , , title, , note, dx = 12]) => ({ x: x + dx, y: y + 7, w: title.length * 7.7 + (note ? note.length * 6.4 + 9 : 0), h: 17, title }));
  for (const [i, z] of m.zones.entries()) if (z[5]) { const s = titles.find(s => s.title === z[5]); if (s.x + s.w > z[1] + z[3]) wrong.push(`the title "${s.title}" is wider than frame ${i}`); }
  for (const line of m.lines) {
    const pts = route(id, line), own = line.slice(0, 2).map(t => t.split(/[.@]/)[0]);
    for (const [i, q] of pts.slice(1).entries()) {
      const p = pts[i];
      assert.ok(p[0] === q[0] || p[1] === q[1], `${line[0]} to ${line[1]} is not straight`);
      const s = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
      for (const b of boxes) if (!own.includes(b.n) && cross(s, b)) wrong.push(`${line[0]} to ${line[1]} runs through ${b.n}`);
      for (const b of titles) if (cross(s, b)) wrong.push(`${line[0]} to ${line[1]} runs through the title "${b.title}"`);
    }
    if (line[2]) { const [x, y] = labelAt(pts, line[3]?.at), w = line[2].length * 6.7 + 12; for (const b of boxes) if (cross({ x: x - w / 2, y: y - 10, w, h: 20 }, b)) wrong.push(`the words "${line[2]}" cover ${b.n}`); }
  }
  assert.deepEqual(wrong, []);
  assert.doesNotMatch(picture(view), /NaN|undefined|null/);
});
