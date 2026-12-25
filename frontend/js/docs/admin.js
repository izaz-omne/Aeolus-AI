/** Admin panel of the docs page: who sees it and when, the text, the team, and old versions. */
import { blocks, drawDiagram } from './blocks.js';
import { cropPhoto } from './crop.js';
import { adopt, merge } from './merge.js';
import { Api, esc, timeName, toast } from './util.js';

const PARTS = [['pitch', 'Pitch slides'], ['proof', 'Proof'], ['product', 'Product'], ['technical', 'Technical']];
const A = '/showcase/admin';
const LIVE_AFTER = 1500, LOOK_MS = 15_000;
let root, s, base = null, view = { kind: 'access' }, saveTimer = 0, liveTimer = 0, isDirty = false, saving = null, problem = '';
let auto = localStorage.getItem('aeolusAutoLive') !== 'off';
let channel = null; try { channel = new BroadcastChannel('aeolus-docs'); } catch { /* other tabs look by themselves */ }
const tell = () => channel?.postMessage('changed');

const $ = q => root.querySelector(q);
const dhaka = date => new Date(date.getTime() + 6 * 3600e3).toISOString().slice(0, 16); // for a datetime-local box
const toIso = local => `${local}:00+06:00`;
const fail = err => toast(err.message);
const uid = () => Math.random().toString(36).slice(2, 10);

export async function start(el) {
  root = el; document.body.classList.add('is-admin'); document.title = 'Edit the docs page | Aeolus AI';
  addEventListener('beforeunload', e => { if (isDirty) e.preventDefault(); });
  setInterval(follow, LOOK_MS); document.addEventListener('visibilitychange', follow); // it waits until someone is signed in
  if (!Api.signedIn) return login();
  await open();
}

function login(note = '') {
  root.innerHTML = `<form class="login"><h1>Admin</h1><p>${esc(note || 'Sign in with your AEOLUS account.')}</p>
    <label>Email <input type="email" autocomplete="username" required maxlength="254"></label>
    <label>Password <input type="password" autocomplete="current-password" required maxlength="128"></label>
    <p class="err" role="alert"></p><button class="b is-main">Sign in</button> <a class="b" href="/docs/">Back to the page</a></form>`;
  $('form').onsubmit = async e => {
    e.preventDefault();
    const b = $('button'); b.disabled = true;
    try {
      const err = await Api.login($('[type=email]').value, $('[type=password]').value);
      if (err) $('.err').textContent = err; else await open();
    } catch (err) { $('.err').textContent = err.message; } finally { b.disabled = false; }
  };
}

async function open() {
  try { take(await Api.get(A)); } catch (err) {
    if (err.status === 401) return login('Your session has ended. Sign in again.');
    root.innerHTML = `<section class="closed"><h1>${err.code === 'ADMIN_ONLY' ? 'Admins only' : 'Could not open the panel'}</h1><p>${err.code === 'ADMIN_ONLY' ? 'This account cannot edit the page. A super admin can change that on the server with: <code>python -m app.cli set-role &lt;email&gt; admin</code>' : esc(err.message)}</p><p><a class="b" href="/docs/">Back to the page</a></p></section>`;
    return;
  }
  draw();
}

/** The server's answer becomes the state. `base` is the draft as the server has it. */
function take(out) { s = out; base = structuredClone(out.draft); }

/** Someone else, or another tab, changed the page: show it, unless a form is being filled in. */
async function follow() {
  const busy = () => isDirty || saving || liveTimer || problem || document.hidden || !s || $('.adm-main')?.contains(document.activeElement) && document.activeElement.matches('input,textarea,select,[contenteditable]');
  if (busy()) return;
  try {
    const now = await Api.get(`${A}/state`);
    if (now.revision === s.revision && now.publishedVersion === s.publishedVersion && now.publishedAt === s.publishedAt && now.isOpen === s.access.isOpen && now.mode === s.access.mode) return;
    const out = await Api.get(A);
    if (busy()) return;
    take(out); frame(); show();
  } catch { /* the next look tries again */ }
}

// --- frame -------------------------------------------------------------------------------
function draw() {
  root.innerHTML = `<div class="adm"><div class="adm-bar"><span class="state"></span><span class="saved" role="status"></span><label class="check" title="When this is off, visitors see a change only after you press Publish."><input type="checkbox" data-auto ${auto ? 'checked' : ''}> Changes go live by themselves</label><button type="button" class="b" data-a="preview">Preview</button><button type="button" class="b is-main" data-a="publish">Publish</button></div>
    <aside><nav aria-label="Edit"></nav></aside><div class="adm-main"></div></div>`;
  root.onclick = clicks;
  $('[data-auto]').onchange = e => { auto = e.target.checked; localStorage.setItem('aeolusAutoLive', auto ? 'on' : 'off'); if (auto && s.unpublishedChanges) goLive(); else clearLive(); frame(); };
  frame(); show();
}

function frame() {
  const a = s.access;
  $('.state').innerHTML = `<i class="${a.isOpen ? 'on' : ''}"></i>${a.isOpen ? 'Public now' : 'Not available to visitors'}${a.mode === 'scheduled' ? `<small>${timeName(a.startsAt)} to ${timeName(a.endsAt)}</small>` : ''}`;
  $('.saved').textContent = problem || (isDirty || saving ? 'Saving…' : liveTimer ? 'Saved. Going live…' : s.unpublishedChanges ? 'Draft saved, not published' : a.isOpen ? 'Saved. Visitors see it' : 'Saved. Visitors see it once the page is on');
  $('.saved').classList.toggle('is-bad', !!problem);
  $('[data-a=publish]').textContent = s.unpublishedChanges ? 'Publish' : 'Name this version';
  const item = (kind, id, text, extra = '') => `<button type="button" data-v="${kind}" data-id="${id}" ${view.kind === kind && (view.id || '') === id ? 'aria-current="true"' : ''}>${text}</button>${extra}`;
  $('aside nav').innerHTML = `${item('access', '', 'Who can see it')}${item('team', '', `Team${s.missing.length ? ' <em>to do</em>' : ''}`)}${item('page', '', 'Title and tagline')}${item('versions', '', 'Versions')}
    ${PARTS.map(([p, name]) => `<b>${name}</b><ul data-part="${p}">${s.draft.sections.filter(x => x.part === p).map(x => `<li draggable="true" data-id="${x.id}" class="${x.hidden ? 'is-hidden' : ''}"><span class="grip" aria-hidden="true">⠿</span>${item('section', x.id, `${x.label ? `${esc(x.label)}: ` : ''}${esc(x.title)}${x.hidden ? ' <em>hidden</em>' : ''}`)}<span class="mv"><button type="button" data-mv="-1" data-id="${x.id}" aria-label="Move ${esc(x.title)} up">↑</button><button type="button" data-mv="1" data-id="${x.id}" aria-label="Move ${esc(x.title)} down">↓</button></span></li>`).join('')}</ul><button type="button" class="add" data-add="${p}">+ Add a section</button>`).join('')}`;
  drag($('aside nav'));
}

function show() {
  ({ access: accessView, team: teamView, page: pageView, versions: versionsView, section: sectionView })[view.kind]($('.adm-main'));
}

// --- saving --------------------------------------------------------------------------------
function changed() { isDirty = true; problem = ''; clearLive(); frame(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 900); }
function clearLive() { clearTimeout(liveTimer); liveTimer = 0; }

/** Publish on its own, a moment after the last change. Changes made close together stay one version. */
function goLive() {
  clearLive();
  liveTimer = setTimeout(async () => {
    while (saving) await saving;
    if (isDirty) { liveTimer = 0; return; } // the next save starts this again
    saving = Api.post(`${A}/publish`, { revision: s.revision, auto: true }).then(settle).catch(err => { if (err.code !== 'DRAFT_CHANGED') fail(err); }).finally(() => { saving = null; liveTimer = 0; });
    await saving; tell(); if ($('.saved')) { frame(); if (view.kind === 'versions') show(); }
  }, LIVE_AFTER);
}

/** After a save: the open form keeps its objects, so what is typed next is not lost. */
function settle(out) { const mine = s.draft; take(out); s.draft = isDirty ? mine : adopt(mine, out.draft); return true; }

/** The host's firewall refuses text that looks like an attack, for example some commands. The browser then only sees "no answer". */
async function whyNotSaved(err) {
  if (err.status === 422) return ['Not saved: fill in every title and name', new Error('Not saved. Check that every title is filled in and every email is complete.')];
  const isUp = err.isNetworkError && await Api.get(`${A}/state`).then(() => true, () => false);
  return isUp ? ['Not saved: the host refused the text', new Error('Not saved. The server works, but its firewall refused something in the text, often a command or a piece of code. Reword your last change. Keep this page open: your edits are still here.')] : ['Not saved', err];
}

/** Save the draft. One request at a time; edits made meanwhile are saved by the next one. */
async function save() {
  clearTimeout(saveTimer);
  while (saving) await saving;
  if (!isDirty) return true;
  isDirty = false;
  const sent = s.draft;
  saving = Api.put(`${A}/draft`, { revision: s.revision, doc: sent }).then(settle).catch(async err => {
    isDirty = true;
    if (err.code === 'DRAFT_CHANGED') {
      const mine = s.draft, was = base; // both changes are kept
      try { take(await Api.get(A)); s.draft = merge(was, mine, s.draft); show(); toast('The page was also changed somewhere else. Both changes are kept.'); saveTimer = setTimeout(save, 50); } catch (e) { s.draft = mine; problem = 'Not saved'; fail(e); }
    } else { const [short, full] = await whyNotSaved(err); problem = short; fail(full); }
    return false;
  }).finally(() => { saving = null; });
  const ok = await saving;
  if (ok && auto && s.unpublishedChanges && !isDirty) goLive();
  if (ok) tell();
  if ($('.saved')) frame();
  return ok;
}

/** The form opens at the top, also when the button was far down in the list. */
function toForm() { if (innerWidth <= 900) $('.adm-main').scrollIntoView(); else scrollTo(0, 0); }

async function clicks(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.v) { view = { kind: d.v, id: d.id }; frame(); show(); toForm(); }
  if (d.mv) {
    const list = s.draft.sections, x = list.find(y => y.id === d.id), same = list.filter(y => y.part === x.part), other = same[same.indexOf(x) + Number(d.mv)];
    if (!other) return;
    const i = list.indexOf(x), j = list.indexOf(other);
    [list[i], list[j]] = [other, x]; changed();
    $(`[data-mv="${d.mv}"][data-id="${d.id}"]`)?.focus();
  }
  if (d.add) {
    const x = { id: `section-${uid()}`, part: d.add, title: 'New section', label: '', lead: '', hook: '', body: '', visual: null, diagram: '', hidden: false };
    s.draft.sections.push(x); view = { kind: 'section', id: x.id }; changed(); show(); toForm();
    $('.adm-main [name=title]').select();
  }
  if (d.a === 'preview') {
    const tab = window.open('', 'aeolus-preview');
    if (await save() && tab) tab.location = '/docs/?preview'; else tab?.close();
  }
  if (d.a === 'publish') publish();
}

async function publish() {
  clearLive();
  if (!await save()) return;
  clearLive();
  const note = prompt('What changed? This line is shown in the changelog.', '');
  if (note === null) { if (auto && s.unpublishedChanges) goLive(); frame(); return; }
  try { take(await Api.post(`${A}/publish`, { revision: s.revision, note: note.trim() })); tell(); frame(); show(); toast(`Version ${s.publishedVersion} is published.${s.access.isOpen ? '' : ' Visitors see it once the page is on.'}`); } catch (err) { fail(err); }
}

function drag(nav) {
  let held = null;
  nav.ondragstart = e => { held = e.target.closest('li'); held?.classList.add('is-held'); e.dataTransfer.effectAllowed = 'move'; };
  nav.ondragover = e => {
    const over = e.target.closest('li'), list = e.target.closest('ul');
    if (!held || !list) return;
    e.preventDefault();
    if (over && over !== held) over[e.offsetY > over.offsetHeight / 2 ? 'after' : 'before'](held); else if (!over) list.append(held);
  };
  nav.ondrop = e => e.preventDefault();
  nav.ondragend = () => {
    if (!held) return;
    held = null;
    s.draft.sections = [...nav.querySelectorAll('ul')].flatMap(ul => [...ul.children].map(li => ({ ...s.draft.sections.find(x => x.id === li.dataset.id), part: ul.dataset.part })));
    changed(); show();
  };
}

// --- who can see it -------------------------------------------------------------------------
function accessView(el) {
  const a = s.access, day = new Date(Date.now() + 6 * 3600e3), year = day.getUTCFullYear() + (day.toISOString().slice(5, 16) > '06-14T23:59' ? 1 : 0);
  const today = day.toISOString().slice(0, 10), tomorrow = new Date(day.getTime() + 864e5).toISOString().slice(0, 10);
  el.innerHTML = `<h1>Who can see it</h1>
    <div class="switches"><button type="button" class="b ${a.mode === 'on' ? 'is-main' : ''}" data-m="on" aria-pressed="${a.mode === 'on'}">On for everyone</button><button type="button" class="b ${a.mode === 'off' ? 'is-main' : ''}" data-m="off" aria-pressed="${a.mode === 'off'}">Off</button><button type="button" class="b ${a.mode === 'scheduled' ? 'is-main' : ''}" data-m="scheduled" aria-pressed="${a.mode === 'scheduled'}">Only on set dates</button></div>
    <p class="hint">${{ on: 'Anyone with the link can read the page, until you turn it off.', off: 'Visitors see "Not available".', scheduled: a.isOpen ? 'Open now. It closes by itself.' : 'Closed now. It opens and closes by itself.' }[a.mode]} Changes work at once.</p>
    <form class="dates"><h2>Dates, Bangladesh time</h2>
      <p>${[['Today', `${today}T00:00`, `${today}T23:59`], ['Tomorrow', `${tomorrow}T00:00`, `${tomorrow}T23:59`], ['10 to 14 June', `${year}-06-10T00:00`, `${year}-06-14T23:59`]].map(([n, f, t]) => `<button type="button" class="b" data-from="${f}" data-to="${t}">${n}</button>`).join(' ')}</p>
      <label>Opens <input type="datetime-local" name="from" required value="${a.startsAt ? dhaka(new Date(a.startsAt)) : ''}"></label>
      <label>Closes <input type="datetime-local" name="to" value="${a.endsAt ? dhaka(new Date(a.endsAt)) : ''}"></label>
      <label>Or stays open for <span><input type="number" name="hours" min="0.5" max="8784" step="0.5" placeholder="hours"> hours</span></label>
      <button class="b is-main">Use these dates</button></form>`;
  const set = async body => { try { s.access = await Api.put(`${A}/access`, body); tell(); frame(); show(); toast(s.access.isOpen ? 'The page is public now.' : 'Visitors cannot see the page now.'); } catch (err) { fail(err); } };
  const form = el.querySelector('form');
  el.querySelector('.switches').onclick = e => { const m = e.target.dataset.m; if (m === 'scheduled') form.requestSubmit(); else if (m) set({ mode: m }); };
  form.onclick = e => { const { from, to } = e.target.dataset; if (from) { form.from.value = from; form.to.value = to; form.hours.value = ''; } };
  form.onsubmit = e => {
    e.preventDefault();
    if (!form.to.value && !form.hours.value) return toast('Set when the page closes.');
    set({ mode: 'scheduled', startsAt: toIso(form.from.value), ...(form.hours.value ? { durationHours: Number(form.hours.value) } : { endsAt: toIso(form.to.value) }) });
  };
}

// --- sections --------------------------------------------------------------------------------
const TOOLS = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['h3', 'Heading', 'Heading'], ['p', 'Text', 'Normal text'], ['insertUnorderedList', '• List', 'List'], ['insertOrderedList', '1. List', 'Numbered list'], ['link', 'Link', 'Link'], ['table', 'Table', 'Table'], ['row', '+ Row', 'Add a table row'], ['undo', 'Undo', 'Undo'], ['redo', 'Redo', 'Redo']];

function sectionView(el) {
  const x = s.draft.sections.find(y => y.id === view.id);
  if (!x) { view = { kind: 'access' }; frame(); return show(); }
  el.innerHTML = `<h1>Edit section</h1>
    ${x.part === 'pitch' ? `<label>Section name on the slide, such as Problem <input name="label" maxlength="30" value="${esc(x.label)}"></label>` : ''}<label>Title <input name="title" maxlength="140" value="${esc(x.title)}"></label>
    <label>The one idea, in one sentence <textarea name="lead" rows="2" maxlength="400">${esc(x.lead)}</textarea></label>
    ${x.part === 'pitch' ? `<label>Question at the end. The next slide answers it <input name="hook" maxlength="140" value="${esc(x.hook || '')}"></label>` : ''}
    <div class="field"><span id="bodyLabel">Text</span><div class="tools" role="toolbar" aria-label="Text tools">${TOOLS.map(([c, t, n]) => `<button type="button" data-c="${c}" title="${n}" aria-label="${n}">${t}</button>`).join('')}
      <select aria-label="Insert a live number"><option value="">Live number…</option>${Object.entries(s.values).map(([k, v]) => `<option value="{{${k}}}">${esc(k)}: ${esc(v)}</option>`).join('')}</select></div>
    <div class="editor body" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="bodyLabel"></div></div>
    <p class="hint">Text like {{live.sites}} is replaced by the real number when the page is shown.</p>
    <label>Chart or live block <select name="visual"><option value="">None</option>${[...blocks].map(([k, b]) => `<option value="${k}" ${x.visual === k ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}</select></label>
    <label>Diagram (Mermaid text) <textarea name="diagram" rows="${x.diagram ? 12 : 2}" class="code" spellcheck="false" maxlength="8000">${esc(x.diagram)}</textarea></label>
    <div class="scroll diagram"></div>
    <p class="row"><label class="check"><input type="checkbox" name="hidden" ${x.hidden ? 'checked' : ''}> Hide this section</label><button type="button" class="b is-danger" data-del>Delete section</button></p>`;
  const editor = el.querySelector('.editor'), box = el.querySelector('.diagram:not(textarea)');
  editor.innerHTML = x.body;
  document.execCommand('defaultParagraphSeparator', false, 'p');
  const keep = () => { x.body = editor.innerHTML; changed(); };
  let timer; const redraw = () => { clearTimeout(timer); box.innerHTML = ''; if (x.diagram.trim()) timer = setTimeout(() => drawDiagram(box, x.diagram), 500); };
  redraw();
  el.oninput = e => {
    const { name } = e.target;
    if (e.target === editor) return keep();
    if (name === 'hidden') x.hidden = e.target.checked;
    else if (name === 'visual') x.visual = e.target.value || null;
    else if (name) x[name] = e.target.value; else return;
    if (name === 'diagram') redraw();
    changed();
  };
  editor.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
  const tools = el.querySelector('.tools');
  tools.onmousedown = e => { if (e.target.closest('button')) e.preventDefault(); }; // keeps the selection
  tools.onclick = e => {
    const c = e.target.closest('button')?.dataset.c;
    if (!c) return;
    editor.focus();
    if (c === 'h3' || c === 'p') document.execCommand('formatBlock', false, c);
    else if (c === 'link') { const url = prompt('Link address (https://… or #section)', 'https://'); if (url) document.execCommand('createLink', false, url.trim()); } else if (c === 'table') document.execCommand('insertHTML', false, '<table><thead><tr><th>Title</th><th>Title</th></tr></thead><tbody><tr><td>Text</td><td>Text</td></tr></tbody></table><p><br></p>');
    else if (c === 'row') { const row = getSelection().anchorNode?.parentElement?.closest('tbody tr') || getSelection().anchorNode?.parentElement?.closest('table')?.querySelector('tbody tr:last-child'); if (!row) return toast('Click inside a table first.'); const copy = row.cloneNode(true); copy.querySelectorAll('td').forEach(t => { t.textContent = 'Text'; }); row.after(copy); } else document.execCommand(c);
    keep();
  };
  tools.querySelector('select').onchange = e => { editor.focus(); document.execCommand('insertText', false, e.target.value); e.target.value = ''; keep(); };
  el.querySelector('[data-del]').onclick = () => { if (confirm(`Delete "${x.title}" for good? To only take it off the page, close this and hide it.`)) { s.draft.sections = s.draft.sections.filter(y => y !== x); view = { kind: 'access' }; changed(); show(); } };
}

function pageView(el) {
  el.innerHTML = `<h1>Title and tagline</h1><label>Name <input name="title" maxlength="80" value="${esc(s.draft.title)}"></label><label>Tagline: what it does, in one sentence <textarea name="tagline" rows="2" maxlength="200">${esc(s.draft.tagline)}</textarea></label><label>Question on the cover. The first slide answers it <input name="hook" maxlength="140" value="${esc(s.draft.hook || '')}"></label>`;
  el.oninput = e => { s.draft[e.target.name] = e.target.value; changed(); };
}

// --- team -------------------------------------------------------------------------------------
function teamView(el) {
  const { team } = s.draft;
  el.innerHTML = `<h1>Team</h1>${s.missing.length ? `<ul class="todo">${s.missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    <label>Team name, if you have one <input name="teamName" maxlength="80" value="${esc(s.draft.teamName)}"></label>
    ${team.map((m, i) => `<fieldset data-i="${i}"><legend>Member ${i + 1}</legend><div class="pic">${s.photos[m.photoId] ? `<img src="${esc(s.photos[m.photoId])}" alt="">` : '<span class="ini">?</span>'}<label class="b">${m.photoId ? 'New photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden></label>${s.photos[m.photoId] ? '<button type="button" class="b" data-crop>Move or zoom</button>' : ''}</div>
      <div><label>Full name <input name="name" maxlength="80" value="${esc(m.name)}"></label><label>Role <input name="role" maxlength="120" value="${esc(m.role)}"></label><label>University or company <input name="org" maxlength="200" value="${esc(m.org || '')}"></label><label>What they did <input name="work" maxlength="240" value="${esc(m.work || '')}"></label><label>Email, shown to visitors <input name="email" type="email" maxlength="254" value="${esc(m.email)}"></label>
      <p><button type="button" class="b" data-up aria-label="Move up">↑</button> <button type="button" class="b" data-down aria-label="Move down">↓</button> <button type="button" class="b is-danger" data-rm>Remove</button></p></div></fieldset>`).join('')}
    <button type="button" class="b is-main" data-new>Add a member</button><p class="hint">After you choose a photo you drag it until the face fits. To get back a part that was cut off, choose the photo again. Location data in the photo is removed.</p>`;
  el.oninput = e => {
    const i = e.target.closest('fieldset')?.dataset.i;
    if (e.target.type === 'file') return;
    if (i == null) s.draft.teamName = e.target.value; else team[i][e.target.name] = e.target.value;
    if (team.every(m => m.name.trim()) && [...el.querySelectorAll('[type=email]')].every(x => x.checkValidity())) changed();
    else { problem = 'Not saved yet: finish the name and the email'; frame(); }
  };
  const setPhoto = async (m, from) => {
    try {
      const square = await cropPhoto(from, m.name.split(' ')[0]);
      if (!square) return;
      const res = await Api.fetch(`${A}/photos`, { method: 'POST', body: square, headers: { 'Content-Type': 'application/octet-stream' }, timeoutMs: 60_000 });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error?.message || 'The photo could not be used.');
      s.photos[out.id] = out.dataUrl; m.photoId = out.id; changed(); show();
    } catch (err) { fail(err); }
  };
  el.onchange = e => {
    const file = e.target.type === 'file' && e.target.files[0];
    if (!file) return;
    e.target.value = ''; // the same file can be chosen again
    setPhoto(team[e.target.closest('fieldset').dataset.i], file);
  };
  el.onclick = e => {
    const b = e.target.closest('button'), i = Number(e.target.closest('fieldset')?.dataset.i);
    if (!b) return;
    if ('crop' in b.dataset) { setPhoto(team[i], s.photos[team[i].photoId]); return; }
    if ('new' in b.dataset) { team.push({ id: uid(), name: `Member ${team.length + 1}`, role: '', org: '', work: '', email: '', photoId: null }); }
    else if ('rm' in b.dataset) { if (!confirm(`Remove ${team[i].name}?`)) return; team.splice(i, 1); }
    else if ('up' in b.dataset && i > 0) team.splice(i - 1, 0, team.splice(i, 1)[0]);
    else if ('down' in b.dataset) team.splice(i + 1, 0, team.splice(i, 1)[0]);
    else return;
    changed(); show();
  };
}

// --- versions -----------------------------------------------------------------------------------
function versionsView(el) {
  el.innerHTML = `<h1>Versions</h1><p class="hint">Restoring copies an old version into the draft. Changes made close together are kept as one version.</p>
    <div class="scroll"><table><thead><tr><th>Version</th><th>Published</th><th>Change</th><th></th></tr></thead><tbody>${s.versions.map(v => `<tr><td>${v.number}${v.number === s.publishedVersion ? ' <em>live</em>' : ''}</td><td>${timeName(v.createdAt)}</td><td>${esc(v.note)}</td><td><button type="button" class="b" data-r="${v.number}">Restore</button></td></tr>`).join('')}</tbody></table></div>
    <p><button type="button" class="b" data-r="built-in">Start again from the built-in text</button></p>`;
  el.onclick = async e => {
    const r = e.target.closest('[data-r]')?.dataset.r;
    if (!r || !confirm(r === 'built-in' ? 'Replace the draft with the built-in text? Your team stays.' : `Replace the draft with version ${r}?`)) return;
    if (!await save()) return;
    clearLive();
    try { take(await Api.post(r === 'built-in' ? `${A}/draft/built-in` : `${A}/versions/${r}/restore`)); tell(); if (auto && s.unpublishedChanges) goLive(); frame(); show(); toast(auto ? 'The text was replaced. It goes live now.' : 'The draft was replaced. Publish it when you are ready.'); } catch (err) { fail(err); }
  };
}
