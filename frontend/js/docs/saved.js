/**
 * When the server is away, /docs and the Grid Planner show a saved copy that the website carries itself
 * (frontend/data/saved, made by tools/save-copy.mjs). A bar says so, with the date of the copy.
 * Only public answers are saved. Everything else still fails with its own message.
 */
export const PATIENCE_MS = 9000; // a sleeping server needs up to two minutes; nobody waits that long for a first look

const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
export const savedKey = (method, path, body) => `${method} ${path}${body === undefined ? '' : ` ${JSON.stringify(sorted(body))}`}`;
const isAway = err => !!(err?.isUnavailable || err?.isNetworkError || err?.isTimeout);

/** `api` with a saved copy behind it. `onChange(date or null)`: the copy is in use since `date`, or the server is back. */
export function withSavedCopy(api, { fetchFn = (...x) => fetch(...x), onChange = () => {}, patience = PATIENCE_MS } = {}) {
  let list = null, using = false;
  const index = () => (list ||= fetchFn('/data/saved/index.json').then(r => (r.ok ? r.json() : null)).catch(() => { list = null; return null; }));
  const copy = async key => {
    const all = await index(), [file, part] = all?.files?.[key]?.split('#') ?? []; // "plans.json#3": the fourth answer in that file
    if (!file) return null;
    try { const r = await fetchFn(`/data/saved/${file}`); if (!r.ok) return null; const value = await r.json(); return { value: part ? value[part] : value, savedAt: all.savedAt }; } catch { return null; }
  };
  async function ask(key, request) {
    const real = request().then(value => { if (using) { using = false; onChange(null); } return { value }; }, error => ({ error }));
    let timer;
    const first = await Promise.race([real, new Promise(done => { timer = setTimeout(done, patience, null); })]);
    clearTimeout(timer);
    if (first && !isAway(first.error)) { if (first.error) throw first.error; return first.value; }
    const kept = await copy(key);
    if (kept) { using = true; onChange(kept.savedAt); return kept.value; }
    const late = first || await real;
    if (late.error) throw late.error;
    return late.value;
  }
  return {
    ...api,
    get: (path, opts) => ask(savedKey('GET', path), () => api.get(path, opts)),
    post: (path, body, opts) => ask(savedKey('POST', path, body), () => api.post(path, body, opts)),
  };
}

/** The bar on top of the page. */
export function showSavedBar(savedAt) {
  let bar = document.getElementById('savedBar');
  if (!savedAt) { bar?.remove(); return; }
  if (bar) return;
  bar = document.createElement('div');
  bar.id = 'savedBar'; bar.className = 'saved-bar'; bar.setAttribute('role', 'status');
  const day = new Date(savedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  bar.textContent = `Our server does not answer right now. You see the saved copy of ${day}. New calculations work again when it is back; we keep trying.`;
  document.body.prepend(bar);
}
