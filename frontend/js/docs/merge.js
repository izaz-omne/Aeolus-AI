/** Two people (or two tabs) can change the docs page at once. These helpers keep both changes. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** One section or person changed by both: my fields that I changed, their fields otherwise. */
const fields = (base, mine, newest) => ({ ...newest, ...Object.fromEntries(Object.entries(mine).filter(([k, v]) => !same(v, base[k]))) });

/** `mine` and `newest` both began as `base`. What I changed wins; everything else comes from the newest. */
export function merge(base, mine, newest) {
  const out = structuredClone(newest);
  for (const k of ['title', 'tagline', 'teamName']) if (mine[k] !== base[k]) out[k] = mine[k];
  for (const list of ['sections', 'team']) {
    const was = new Map(base[list].map(x => [x.id, x]));
    const kept = new Set(mine[list].map(x => x.id));
    out[list] = out[list].filter(x => kept.has(x.id) || !was.has(x.id)); // what I removed stays removed
    mine[list].forEach((x, i) => {
      if (same(x, was.get(x.id))) return;
      const at = out[list].findIndex(y => y.id === x.id);
      if (at >= 0) out[list][at] = was.has(x.id) ? fields(was.get(x.id), x, out[list][at]) : x;
      else { const before = out[list].findIndex(y => y.id === mine[list][i - 1]?.id); out[list].splice(before < 0 ? out[list].length : before + 1, 0, x); }
    });
    const order = l => l[list].map(x => x.id);
    if (!same(order(base), order(mine)) && same(order(base), order(newest))) out[list].sort((a, b) => order(mine).indexOf(a.id) - order(mine).indexOf(b.id));
  }
  return out;
}

/** Take over what the server cleaned (for example an email without spaces) in the same objects, because open forms still hold them. */
export function adopt(mine, saved) {
  for (const list of ['sections', 'team']) for (const x of mine[list]) { const y = saved[list].find(z => z.id === x.id); if (y) Object.assign(x, y); }
  return mine;
}
