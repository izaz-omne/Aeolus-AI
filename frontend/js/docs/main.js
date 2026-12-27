/** The /docs page: pitch, documentation and live system, all from one published document. */
import { blocks, drawDiagram } from './blocks.js';
import { LOGO } from './pitch-wind.js';
import { countUp, themeOf } from './pitch.js';
import { Api, esc, timeName, toast } from './util.js';

const PARTS = [['pitch', 'YC pitch deck'], ['proof', 'Proof'], ['product', 'Product'], ['technical', 'Technical']];
const DECK = 'YC-STYLE PITCH DECK';
const REFRESH_MS = 60_000, LOOK_MS = 20_000; // live numbers; is there a new version?
const $ = id => document.getElementById(id);
const root = $('content');
const query = new URLSearchParams(location.search);
const isPreview = query.has('preview');
const isAdmin = query.has('edit') || /^\/admin\/?$/.test(location.pathname); // /admin shows this same page (vercel.json)
let page = null, watcher = null, seen = null, refreshTimer = 0, mark = '';

const plain = html => { const d = document.createElement('template'); d.innerHTML = html; for (const n of d.content.querySelectorAll('p,li,td,th,h3,h4')) n.append(' '); return d.content.textContent.replace(/\s+/g, ' ').trim(); };
const of = part => page.doc.sections.filter(s => s.part === part);

function inner(s) {
  return `${s.lead ? `<p class="lead">${esc(s.lead)}</p>` : ''}${s.visual ? `<div class="viz" data-visual="${esc(s.visual)}"><p class="wait">Loading…</p></div>` : ''}${s.diagram ? `<div class="scroll diagram" data-diagram="${esc(s.id)}" role="img" aria-label="${esc(`Diagram: ${s.title}`)}"><p class="wait">Loading…</p></div>` : ''}${s.body ? `<div class="body">${s.body.replaceAll('<table>', '<div class="scroll"><table>').replaceAll('</table>', '</table></div>')}</div>` : ''}`;
}
const anchor = s => `<a class="anchor" href="#${s.id}" aria-label="Link to ${esc(s.title)}">#</a>`;

/** Each slide ends with a question. The next slide starts with it, and its title is the answer. */
const ask = (hook, next) => (hook && next ? `<p class="hook"><a href="#${next.id}">${esc(hook)}</a></p>` : '');
const asked = (pitch, i, doc) => { const q = i ? pitch[i - 1].hook : doc.hook; return q ? `<em class="asked">${esc(q)}</em>` : ''; };

/** Fill a block the first time it comes near the screen. */
async function fill(el) {
  if (el.dataset.done) return el.dataset.done === '1' ? el.ready : undefined;
  el.dataset.done = '1';
  el.ready = (async () => {
    if (el.dataset.diagram) return drawDiagram(el, page.doc.sections.find(s => s.id === el.dataset.diagram).diagram);
    const block = blocks.get(el.dataset.visual);
    try {
      if (!block) throw new Error('This block is not known.');
      await block.draw(el, page);
    } catch (err) { el.innerHTML = `<p class="wait">${esc(err.message)}</p>`; }
  })();
  return el.ready;
}

/** Play the figure of a slide, once it is drawn. */
async function enter(el) {
  await Promise.all([...el.querySelectorAll('[data-visual]')].map(fill));
  el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in');
  countUp(el);
  el.querySelectorAll('[data-visual]').forEach(v => v.play?.());
}

/** The slide list, told as four chapters. A chapter begins at the named slide; a new slide joins the one before it. */
const CHAPTERS = [['background', 'The problem'], ['solution', 'What we built'], ['market', 'The business'], ['team', 'The team']];
function chapters(pitch) {
  const parts = [];
  pitch.forEach((s, i) => {
    const name = CHAPTERS.find(c => c[0] === s.id)?.[1];
    if (name || !parts.length) parts.push({ name: name || CHAPTERS[0][1], slides: [] });
    parts.at(-1).slides.push([s, i + 1]);
  });
  return parts.map(p => `<div><h2>${p.name}</h2><ol>${p.slides.map(([s, n]) => `<li><a href="#${s.id}" title="${esc(s.title)}"><b>${n}</b>${esc(s.label || s.title)}</a></li>`).join('')}</ol></div>`).join('');
}

/**
 * Goes to a heading and keeps it at the top while the figures around it are still being drawn: they are drawn only
 * when they come near, so the page above and below grows after the jump. The reader's first move lets go.
 */
let letGo = () => {};
function jump(id) {
  letGo();
  const el = document.getElementById(id);
  if (!el) return;
  const put = () => el.scrollIntoView({ behavior: 'instant' });
  const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'], sizes = new ResizeObserver(put), end = setTimeout(() => letGo(), 8000);
  letGo = () => { sizes.disconnect(); clearTimeout(end); for (const m of moves) removeEventListener(m, letGo, true); letGo = () => {}; };
  for (const m of moves) addEventListener(m, letGo, { capture: true, passive: true });
  put(); sizes.observe(root);
}

function draw() {
  const { doc } = page;
  document.title = `${doc.title} | ${doc.tagline}`.slice(0, 120);
  document.querySelector('meta[name=description]').content = doc.tagline;
  const pitch = of('pitch'), rest = PARTS.slice(1).filter(([p]) => of(p).length);
  $('parts').innerHTML = PARTS.filter(([p]) => of(p).length).map(([p, name]) => `<a href="#part-${p}">${name}</a>`).join('');
  $('parts').hidden = false; $('actions').hidden = false;
  root.innerHTML = `
    <section class="hero th th-night" id="cover"><div><p class="lockup">${LOGO}Aeolus AI</p><p class="deck-name">${DECK}</p><h1>${esc(doc.tagline)}</h1>${doc.teamName || doc.team.length ? `<div class="by">${doc.teamName ? `<b>${esc(doc.teamName)}</b>` : ''}<span>${doc.team.map(m => esc(m.name)).join(', ')}</span></div>` : ''}
      <p class="go"><a class="b is-main" href="/dashboard">Live demo</a> <button type="button" class="b" data-present>Present the pitch</button> <a class="b" href="#part-proof">See the proof</a></p>${ask(doc.hook, pitch[0])}</div><div class="viz" data-visual="pitch-hero"></div></section>
    <nav class="index" aria-label="${DECK}">${chapters(pitch)}</nav>
    <div class="deck" id="part-pitch">${pitch.map((s, i) => `<section class="slide th ${themeOf(s.id, i)}" id="${s.id}" data-section="${s.id}"><header><p class="no"><b>${i + 1}</b> <span>${esc(s.label)}</span>${asked(pitch, i, doc)}</p><h2>${esc(s.title)}${anchor(s)}</h2></header>${s.id === 'demo' ? '<p class="live-link"><a class="b is-main" href="/dashboard" target="_blank" rel="noopener">Open the full platform</a></p>' : ''}${inner(s)}${ask(s.hook, pitch[i + 1])}</section>`).join('')}</div>
    ${rest.length ? `<div class="docs"><details class="toc" ${innerWidth > 900 ? 'open' : ''}><summary>Sections</summary><nav aria-label="Sections">${rest.map(([p, name]) => `<b>${name}</b>${of(p).map(s => `<a href="#${s.id}">${esc(s.title)}</a>`).join('')}`).join('')}</nav></details>
      <div class="articles">${rest.map(([p, name]) => `<div class="part" id="part-${p}"><p class="part-name">${name}</p>${of(p).map(s => `<article id="${s.id}" data-section="${s.id}"><h2>${esc(s.title)}${anchor(s)}</h2>${inner(s)}</article>`).join('')}</div>`).join('')}</div></div>` : ''}`;

  watcher?.disconnect();
  watcher = new IntersectionObserver(seen => { for (const e of seen) if (e.isIntersecting) { fill(e.target); watcher.unobserve(e.target); } }, { rootMargin: '500px' });
  root.querySelectorAll('[data-visual],[data-diagram]').forEach(el => watcher.observe(el));
  seen?.disconnect();
  seen = new IntersectionObserver(list => {
    for (const e of list) { e.target.classList.toggle('is-near', e.isIntersecting); if (e.isIntersecting && !e.target.classList.contains('is-in') && !talk) enter(e.target); }
  }, { threshold: 0.2 });
  root.querySelectorAll('.slide, .hero').forEach(el => { el.classList.add('is-armed'); seen.observe(el); });
  const spy = new IntersectionObserver(near => {
    for (const e of near) if (e.isIntersecting) for (const a of document.querySelectorAll('.toc a')) a.toggleAttribute('aria-current', a.hash === `#${e.target.id}`);
  }, { rootMargin: '-15% 0px -75%' });
  root.querySelectorAll('article').forEach(a => spy.observe(a));
  fresh();
}

function fresh() {
  $('fresh').textContent = `Live numbers read ${timeName(page.live.readAt)}, Bangladesh time. ${page.version ? `Page version ${page.version}.` : ''}`;
}

function closed(details) {
  clearInterval(refreshTimer); stopTalk(); mark = 'closed';
  page = null; watcher?.disconnect();
  $('parts').hidden = true; $('actions').hidden = true; $('fresh').textContent = '';
  document.title = 'Not available | Aeolus AI';
  root.innerHTML = `<section class="closed"><h1>Not available</h1><p>${details?.opensAt ? `This page opens on ${timeName(details.opensAt)}, Bangladesh time.` : 'This page is closed right now.'}</p><p><a class="b" href="/">Go to the Aeolus AI home page</a> <a class="b" href="/dashboard">Open the app</a></p></section>`;
}

/** `quiet`: an update of a page that is already open. If it fails, the open page stays. */
async function load(quiet = false) {
  try {
    page = await Api.get(isPreview ? '/showcase/admin/preview' : '/showcase', isPreview ? {} : { auth: false });
  } catch (err) {
    if (err.code === 'SHOWCASE_CLOSED') { closed(err.details); return false; }
    if (quiet && page) return false;
    root.innerHTML = `<section class="closed"><h1>${isPreview && err.status === 401 ? 'Sign in first' : 'The page could not be loaded'}</h1><p>${esc(err.message)}</p><p><button type="button" class="b is-main" id="retry">Try again</button></p></section>`;
    $('retry').onclick = () => { root.innerHTML = '<p class="wait">Loading…</p>'; load(); };
    return false;
  }
  mark = isPreview ? mark : page.savedCopy ? 'saved' : stamp(page.version, page.publishedAt); // a saved copy is replaced as soon as the server is back
  if (isPreview) { $('previewNote').hidden = false; $('previewNote').textContent = 'Preview of the draft. Visitors do not see this version.'; }
  draw();
  if (!quiet && location.hash.length > 1) jump(decodeURIComponent(location.hash.slice(1)));
  if (!isPreview) { clearInterval(refreshTimer); refreshTimer = setInterval(refresh, REFRESH_MS); }
  return true;
}

/** A new version, a changed draft in the preview, or the page being opened or closed: show it without a reload. */
const stamp = (...x) => x.join('|');
let looking = false;
async function look() {
  if (document.hidden || talk || looking || document.querySelector('dialog[open]')) return; // never change a slide or a figure while someone shows it
  looking = true;
  try {
    let now;
    if (isPreview) { const s = await Api.get('/showcase/admin/state'); now = stamp(s.revision); } else { const s = await Api.get('/showcase/version', { auth: false }); now = stamp(s.version, s.publishedAt); }
    if (now !== mark && !talk) {
      const y = scrollY;
      if (!mark && page) mark = now;
      else if (await load(true)) { if (isPreview) mark = now; scrollTo({ top: y, behavior: 'instant' }); }
    }
  } catch (err) { if (err.code === 'SHOWCASE_CLOSED' && mark !== 'closed') closed(err.details); } finally { looking = false; }
}

/** Keep the live numbers of an open page true. */
async function refresh() {
  if (document.hidden || !page) return;
  try {
    const live = await Api.get('/showcase/live', { auth: false });
    page.live = live; fresh();
    for (const name of ['health', 'views', 'features']) {
      for (const el of root.querySelectorAll(`[data-visual="${name}"][data-done]`)) blocks.get(name).draw(el, page);
    }
  } catch (err) { if (err.code === 'SHOWCASE_CLOSED') closed(err.details); }
}

// --- search -----------------------------------------------------------------------------
function results(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return page.doc.sections.map(s => ({ id: s.id, title: s.title, kind: s.label || PARTS.find(p => p[0] === s.part)[1] }));
  const hit = text => { const t = text.toLowerCase(); return words.every(w => t.includes(w)); };
  const out = [];
  for (const s of page.doc.sections) {
    const text = `${s.lead} ${plain(s.body)}`;
    if (!hit(`${s.label} ${s.title} ${text}`)) continue;
    const at = Math.max(0, text.toLowerCase().indexOf(words[0]) - 40);
    out.push({ id: s.id, title: s.title, kind: s.label || PARTS.find(p => p[0] === s.part)[1], text: hit(s.title) ? s.lead : `${at ? '…' : ''}${text.slice(at, at + 110)}…`, score: hit(s.title) ? 0 : 1 });
  }
  const has = id => page.doc.sections.some(s => s.id === id);
  if (has('features')) for (const f of page.live.features?.features || []) if (hit(`${f.name} ${f.group}`)) out.push({ id: 'features', title: f.name, kind: 'Feature', score: 2 });
  if (has('api')) for (const e of page.live.api?.endpoints || []) if (hit(`${e.method} ${e.path} ${e.summary}`)) out.push({ id: 'api', title: `${e.method} ${e.path}`, text: e.summary, kind: 'API', score: q.includes('/') ? -1 : 3, q: e.path });
  return out.sort((a, b) => a.score - b.score).slice(0, 30);
}
let found = [], pick = 0;
function showResults() {
  found = results($('searchIn').value); pick = 0;
  $('searchList').innerHTML = found.length ? found.map((r, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${!i}"><small>${esc(r.kind)}</small><b>${esc(r.title)}</b>${r.text ? `<span>${esc(r.text)}</span>` : ''}</button>`).join('') : '<p class="wait">Nothing found. Try a shorter word.</p>';
}
function openSearch() { if (!page || talk) return; $('searchIn').value = ''; showResults(); $('search').showModal(); }
async function goTo(r) {
  $('search').close();
  const el = document.getElementById(r.id);
  history.replaceState(null, '', `#${r.id}`); jump(r.id);
  if (r.q) { const block = el.querySelector('[data-visual]'); await fill(block); const input = block.querySelector('input'); if (input) { input.value = r.q; input.dispatchEvent(new Event('input')); } }
}
$('searchBtn').onclick = openSearch;
$('searchIn').oninput = showResults;
$('searchList').onclick = e => { const b = e.target.closest('[data-i]'); if (b) goTo(found[b.dataset.i]); };
$('search').addEventListener('click', e => { if (e.target === $('search')) $('search').close(); });
$('searchIn').onkeydown = e => {
  if (e.key === 'Enter' && found[pick]) { e.preventDefault(); goTo(found[pick]); }
  const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!move || !found.length) return;
  e.preventDefault(); pick = (pick + move + found.length) % found.length;
  $('searchList').querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-selected', String(i === pick)); if (i === pick) b.scrollIntoView({ block: 'nearest' }); });
};

// --- share and export ---------------------------------------------------------------------
const fillAll = () => Promise.all([...root.querySelectorAll('[data-visual],[data-diagram]')].map(fill));
const act = {
  async link() {
    const url = `${location.origin}${location.pathname}${location.hash}`;
    try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { prompt('Copy this link', url); }
  },
  async pdf() {
    toast('Preparing every section…');
    await Promise.race([fillAll(), new Promise(r => setTimeout(r, 20_000))]);
    const opened = [...root.querySelectorAll('.api details')].filter(d => !d.open);
    opened.forEach(d => { d.open = true; });
    // The paper copy shows the result of the demo, not its first step.
    root.querySelectorAll('[data-visual]').forEach(v => v.finish?.());
    await Promise.all([...document.querySelectorAll('[data-visual]')].map(v => v.finish?.()));
    $('toast').hidden = true; print();
    opened.forEach(d => { d.open = false; });
  },
  async md() {
    try {
      const res = await Api.fetch('/showcase/export.md', { auth: false });
      if (!res.ok) throw new Error(isPreview ? 'Publish the page and turn it on to download it.' : 'The file could not be made. Try again.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob()); a.download = 'aeolus-docs.md'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) { toast(err.message); }
  },
};
$('shareMenu').onclick = e => { const b = e.target.closest('[data-act]'); if (b) { $('shareMenu').open = false; act[b.dataset.act](); } };
document.addEventListener('click', e => {
  if (!e.target.closest('#shareMenu')) $('shareMenu').open = false;
  const go = e.target.closest('[data-go]');
  if (e.target.closest('[data-present]')) startTalk();
  if (go) jump(go.dataset.go);
  const link = !talk && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.target.closest('a[href^="#"]');
  if (link) setTimeout(() => jump(link.getAttribute('href').slice(1))); // after the browser has set the address
  if (e.target.closest('.toc a') && innerWidth <= 900) document.querySelector('.toc').open = false;
});

// --- present ------------------------------------------------------------------------------
let talk = null;
function startTalk() {
  if (!page || talk) return;
  if (!of('pitch').length) return;
  letGo();
  const ids = ['cover', ...of('pitch').map(s => s.id)]; // the cover opens the talk and has no number
  const bar = document.createElement('div');
  bar.className = 'talk-bar';
  bar.innerHTML = `<span class="deck-name-bar">${DECK}</span><span class="dots"></span><button type="button" class="b ask-next" data-t="1" hidden></button><span class="clock" title="Click to restart the clock"><b>0:00</b></span><button type="button" class="b" data-t="-1" aria-label="Previous slide">←</button><button type="button" class="b" data-t="1" aria-label="Next slide">→</button><a class="b is-live" href="/dashboard" target="_blank" rel="noopener">Live demo</a><button type="button" class="b" data-t="end">Close</button>`;
  document.body.append(bar);
  talk = { ids, at: 0, start: Date.now(), bar, y: scrollY };
  document.body.classList.add('is-talk');
  document.documentElement.requestFullscreen?.().catch(() => {});
  bar.onclick = e => {
    if (e.target.closest('.clock')) { talk.start = Date.now(); return clock(); }
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    if (t === 'end') stopTalk(); else step(Number(t));
  };
  talk.timer = setInterval(clock, 500);
  slide();
}
function clock() {
  const s = Math.floor((Date.now() - talk.start) / 1000);
  talk.bar.querySelector('.clock b').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
async function slide() {
  const list = talk.ids, id = list[talk.at];
  for (const el of root.querySelectorAll('.slide, .hero')) { el.classList.toggle('is-now', el.id === id); if (el.id !== id) el.querySelectorAll('[data-visual]').forEach(v => v.stop?.()); }
  talk.bar.querySelector('.dots').textContent = talk.at ? `${talk.at} / ${list.length - 1}` : 'Cover';
  clock();
  const q = talk.at ? page.doc.sections.find(s => s.id === id)?.hook : page.doc.hook, next1 = talk.bar.querySelector('.ask-next'); // the question stands in the bar, so it takes no room from the slide
  next1.textContent = q || ''; next1.hidden = !q || talk.at === list.length - 1; talk.bar.classList.toggle('has-ask', !next1.hidden);
  const now = document.getElementById(id);
  now.scrollTop = 0;
  fit(now);
  await Promise.all([...now.querySelectorAll('[data-visual],[data-diagram]')].map(fill));
  if (talk && talk.ids[talk.at] === id) { fit(now); now.classList.add('is-near'); enter(now); }
  if (talk) { talk.size?.disconnect(); talk.size = new ResizeObserver(() => { if (talk) fit(now); }); now.querySelectorAll('.stage, .demo').forEach(el => talk.size.observe(el)); }
  const next = document.getElementById(list[talk ? talk.at + 1 : -1]);
  next?.querySelectorAll('[data-visual],[data-diagram]').forEach(fill);
}
/** Shrink a slide a little when it is taller than the screen; below 60 % it scrolls instead. */
function fit(el) {
  const zoom = z => { el.style.zoom = z; el.style.setProperty('--z', z); };
  zoom(1);
  for (let z = 0.95; el.scrollHeight > el.clientHeight + 2 && z > 0.59; z -= 0.05) zoom(z);
}
function step(n) { const next = talk.at + n; if (next >= 0 && next < talk.ids.length) { talk.at = next; slide(); } }
/** A link on a slide opens its section over the slide, so the talk goes on where it was. */
function peek(id) {
  const s = page.doc.sections.find(x => x.id === id), old = document.querySelector('.peek');
  if (!s) return false;
  const box = old || document.createElement('dialog');
  box.className = 'peek'; box.setAttribute('aria-label', s.title);
  box.innerHTML = `<div class="peek-top"><h2>${esc(s.title)}</h2><button type="button" class="b is-main" data-back>Back to the slide</button></div><div class="peek-in">${inner(s)}</div>`;
  if (!old) {
    document.body.append(box); box.showModal();
    box.onclose = () => { box.querySelectorAll('[data-visual]').forEach(v => v.stop?.()); box.remove(); };
    box.onclick = e => { if (e.target === box || e.target.closest('[data-back]')) box.close(); };
  }
  box.scrollTop = 0; box.querySelector('[data-back]').focus();
  box.querySelectorAll('[data-visual],[data-diagram]').forEach(fill);
  return true;
}
document.addEventListener('click', e => {
  const a = talk && !e.ctrlKey && !e.metaKey && e.target.closest('.is-now a[href^="#"], .peek a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href').slice(1), at = talk.ids.indexOf(id);
  e.preventDefault();
  if (at >= 0) { document.querySelector('.peek')?.close(); talk.at = at; slide(); } else peek(id);
});
function stopTalk() {
  if (!talk) return;
  document.querySelector('.peek')?.close();
  clearInterval(talk.timer); talk.size?.disconnect(); talk.bar.remove();
  document.body.classList.remove('is-talk');
  root.querySelectorAll('.slide, .hero').forEach(el => { el.classList.remove('is-now'); el.style.zoom = ''; });
  const y = talk.y; talk = null; scrollTo(0, y); setTimeout(look, 500);
  if (document.fullscreenElement) document.exitFullscreen();
}
$('presentBtn').onclick = startTalk;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) stopTalk(); });
addEventListener('resize', () => { if (talk) fit(document.getElementById(talk.ids[talk.at])); });
document.addEventListener('keydown', e => {
  const typing = e.target.closest?.('input,textarea,select,[contenteditable]');
  if (talk) {
    if (document.querySelector('.peek')) return; // Escape closes the section, the arrows scroll it
    if (e.key === 'Escape') stopTalk();
    else if (typing || e.defaultPrevented) return;
    else if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.target.closest('button'))) { e.preventDefault(); step(1); } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
  } else if (!typing && e.key === '/' && !$('search').open) { e.preventDefault(); openSearch(); }
});

$('adminBtn').onclick = () => { location.href = '/admin'; };
if (isAdmin) import('./admin.js').then(m => m.start(root));
else {
  load().then(look);
  setInterval(look, LOOK_MS);
  document.addEventListener('visibilitychange', () => { look(); refresh(); }); // not in the admin panel, which draws in the same place
  addEventListener('aeolus-server-back', () => setTimeout(look, 100));
  try { new BroadcastChannel('aeolus-docs').onmessage = () => setTimeout(look, 100); } catch { /* an old browser waits for the timer */ } // the admin panel in another tab
}
