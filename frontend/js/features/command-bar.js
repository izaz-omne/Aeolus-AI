/**
 * The AI bar at the bottom of the map (Ctrl K): one box to ask the AI, find sites, open any screen or map.
 *
 * `readIntent` (pure, tested) turns plain words into actions at once, without a call to the AI:
 * "60 MW near Kutubdia", "wind in July", "build 2 GW", "compare my sites". Anything else goes to
 * the assistant. With nothing typed it shows what the AI suggests for the sites of the user.
 */

import { Api } from '../api.js';
import { askAssistant, cached, esc, icons, remoteId, siteKey } from './ai-core.js';
import { scoreTone } from './charts.js';
import { findSite, parseCommand } from './dashboard-commands.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const PLACES = ['Kuakata', 'Payra', 'Bhola', 'Nijhum Dwip', 'Hatiya', 'Sandwip', 'Chattogram', 'Kutubdia', 'Matarbari', 'Moheshkhali', "Cox's Bazar", 'Teknaf', "St. Martin's"];
const plain = t => t.toLowerCase().replace(/['’.]/g, '');

/** Plain words -> [{icon, title, note, run: {type, ...}}], best first. */
export function readIntent(text, sites = []) {
  const t = plain(text).trim(), out = [];
  if (!t) return out;
  const add = (icon, title, note, run) => out.push({ icon, title, note, run });
  const near = PLACES.find(p => t.includes(plain(p))) || '';
  const size = t.match(/(\d+(?:\.\d+)?)\s*(mw|gw)\b/);
  const mw = size ? Number(size[1]) * (size[2] === 'gw' ? 1000 : 1) : 0;
  const question = /\?|^(why|how|what|who|when|is|are|can|does|do|should|explain|compare .* with)\b/.test(t);
  if (mw >= 400) add('list-ordered', `Plan ${(mw / 1000).toFixed(1)} GW of wind farms`, 'Atlas: which places to build first', { type: 'atlas', mode: 'plan', gw: mw / 1000 });
  else if (mw || /\b(best|find|search|new)\b.*\b(site|place|location|spot|sea)\b/.test(t)) {
    const priority = /cyclone|storm|safe/.test(t) ? 'fewer_cyclones' : /shallow/.test(t) ? 'shallow' : /coast|shore|near land/.test(t) ? 'near_shore' : /energy|windiest|strong/.test(t) ? 'energy' : 'balanced';
    add('map-pin-plus', `Find the best place${mw ? ` for ${mw} MW` : ''}${near ? ` near ${near}` : ''}`, 'Searches 3,615 sea areas', { type: 'find', mw: mw || 60, near, priority });
  }
  const month = MONTHS.findIndex(m => new RegExp(`\\b(${m}|${m.slice(0, 3)})\\b`).test(t) && (m !== 'may' || /\b(in|wind|month)\b.*may|^may$/.test(t)));
  if (month >= 0) add('calendar-days', `Wind over the sea in ${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)}`, 'Atlas: wind calendar', { type: 'atlas', mode: 'months', month });
  const has = (re, ...a) => { if (re.test(t)) add(...a); };
  has(/partner|calm|steady|steadier|backup/, 'git-compare-arrows', 'Where does it blow when a place is calm?', 'Atlas: wind partners', { type: 'atlas', mode: 'partners' });
  has(/zone|kinds? of sea|region|area/, 'shapes', 'Six zones of the sea', 'Atlas: zones found by the AI', { type: 'atlas', mode: 'zones' });
  has(/deep|depth|blocked|not allowed|ruled out|stops|sundarban/, 'ban', 'What stops us from building', 'Atlas: limits of every area', { type: 'atlas', mode: 'limits' });
  has(/\batlas\b/, 'map', 'Open the AI Sea Atlas', 'Five saved maps of the study area', { type: 'atlas' });
  has(/improve|better|fix|upgrade/, 'wand-sparkles', 'Improve this site', 'Score and better versions', { type: 'improve' });
  has(/compar|versus|\bvs\b|rank|my sites/, 'trophy', 'Compare all my sites', 'Lab: site against site', { type: 'report', view: 'lab', lab: 'sites' });
  has(/profit|money|risk|chance|future/, 'dices', 'Will it make money?', 'Lab: 10,000 futures', { type: 'report', view: 'lab', lab: 'futures' });
  has(/price|cost|tariff|break.?even/, 'grid-3x3', 'Price against cost', 'Lab: where profit begins', { type: 'report', view: 'lab', lab: 'prices' });
  has(/fault|fail|broken|turbine doctor|anomal/, 'stethoscope', 'Turbine doctor', 'Lab: find a failing turbine', { type: 'report', view: 'lab', lab: 'doctor' });
  has(/agent|team/, 'bot', 'Work with the AI team', 'Report: AI agents', { type: 'report', view: 'agents' });
  has(/pdf|download|print/, 'download', 'Download the PDF report', 'For the selected site', { type: 'pdf' });
  has(/season|monsoon|climate/, 'cloud-sun', 'Seasons of this site', 'Report: ten years of months', { type: 'report', view: 'climate' });
  has(/rose|direction/, 'wind', 'Wind direction, month by month', 'Report: twelve wind roses', { type: 'report', view: 'direction' });
  has(/report/, 'file-text', 'Open the report', 'For the selected site', { type: 'report', view: 'overview' });
  const command = parseCommand(text, sites);
  if (command && command.action !== 'help') out.unshift({ icon: 'zap', title: text.trim(), note: 'Do it now', run: { type: 'command', command } });
  else {
    const site = findSite(text, sites);
    if (site) out.unshift({ icon: 'map-pin', title: site.name, note: 'Open this site', run: { type: 'site', id: site.id } });
  }
  const ask = { icon: 'sparkles', title: `Ask the AI: “${text.trim()}”`, note: 'The right agent answers', run: { type: 'ask', text: text.trim() } };
  if (question && !(command && command.action !== 'help')) out.unshift(ask); else out.push(ask);
  return out.slice(0, 7);
}

function mount() {
  const { app, store } = window, button = document.getElementById('aiBar'), dialog = document.getElementById('aiPalette');
  if (!app || !store || !button || !dialog) return;
  const input = dialog.querySelector('input'), list = dialog.querySelector('[role="listbox"]');
  let items = [], at = 0, scores = [];

  const run = a => {
    dialog.close();
    const report = (view, lab) => { const d = document.getElementById('reportDialog'); if (!d.open) document.getElementById('reportRailBtn')?.click(); document.querySelector(`#dashboardNav [data-dashboard-view="${view}"]`)?.click(); if (lab) document.querySelector(`[data-lab="${lab}"]`)?.click(); };
    switch (a.type) {
      case 'ask': askAssistant(a.text); break;
      case 'atlas': app.atlas?.open(a.mode, a); break;
      case 'find': app.copilot?.find(a); break;
      case 'improve': app.copilot?.improve(); break;
      case 'site': store.selectSite(a.id); break;
      case 'report': if (store.site()) report(a.view, a.lab); else app.toast?.('Select a site first.'); break;
      case 'pdf': if (store.site()) { report('overview'); document.getElementById('reportDownload')?.click(); } else app.toast?.('Select a site first.'); break;
      case 'command': { const r = app.commands?.apply(a.command); if (r && !r.ok) app.toast?.(r.text); break; }
      default:
    }
  };
  const suggestions = () => {
    const out = [], site = store.site(), bad = scores.at(-1), top = scores[0];
    const local = r => store.sites.find(s => remoteId(s) === r?.siteId);
    if (top && local(top) && local(top) !== site) out.push({ icon: 'trophy', title: `Your best site is ${top.siteName}`, note: `Score ${top.score}. Open it`, run: { type: 'site', id: local(top).id } });
    const mine = scores.find(r => local(r) === site);
    if (mine) out.push({ icon: 'wand-sparkles', title: mine.score >= 75 ? `See why ${site.name} is strong` : `Improve ${site.name}`, note: `Score ${mine.score}. Weakest part: ${[...mine.parts].filter(p => p.score !== null).sort((x, y) => x.score - y.score)[0]?.label.toLowerCase()}`, run: { type: 'improve' } });
    if (bad && bad !== mine && bad !== top && local(bad) && bad.score < 50) out.push({ icon: 'triangle-alert', title: `${bad.siteName} needs attention`, note: `Lowest score, ${bad.score}`, run: { type: 'site', id: local(bad).id } });
    out.push({ icon: 'list-ordered', title: 'Where should the country build its first 2 GW?', note: 'Atlas: build plan', run: { type: 'atlas', mode: 'plan', gw: 2 } });
    out.push({ icon: 'git-compare-arrows', title: 'Where does it blow when a place is calm?', note: 'Atlas: wind partners', run: { type: 'atlas', mode: 'partners' } });
    if (site) out.push({ icon: 'dices', title: `Will ${site.name} make money?`, note: 'Lab: 10,000 futures', run: { type: 'report', view: 'lab', lab: 'futures' } });
    out.push({ icon: 'map-pin-plus', title: 'Find the best place for 60 MW', note: 'Searches 3,615 sea areas', run: { type: 'find', mw: 60, priority: 'balanced', near: '' } });
    return out.slice(0, 7);
  };
  const paint = () => {
    list.innerHTML = `${input.value.trim() ? '' : '<div class="pal-h">The AI suggests</div>'}${items.map((x, i) => `<div role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === at}"><i data-lucide="${x.icon}"></i><span><b>${esc(x.title)}</b><small>${esc(x.note)}</small></span><kbd>Enter</kbd></div>`).join('')}`;
    input.setAttribute('aria-activedescendant', items.length ? `pal-${at}` : '');
    icons();
  };
  const refresh = () => { items = input.value.trim() ? readIntent(input.value, store.sites) : suggestions(); at = 0; paint(); };
  const open = () => { if (dialog.open) return; input.value = ''; dialog.showModal(); refresh(); input.focus(); loadScores().then(() => { if (dialog.open && !input.value) refresh(); }); };
  input.oninput = refresh;
  input.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[at]) run(items[at].run); }
  };
  list.onclick = e => { const o = e.target.closest('[data-i]'); if (o) run(items[Number(o.dataset.i)].run); };
  list.onpointermove = e => { const o = e.target.closest('[data-i]'), i = o ? Number(o.dataset.i) : at; if (i !== at) { at = i; list.querySelectorAll('[data-i]').forEach((el, k) => el.setAttribute('aria-selected', String(k === at))); } };
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  button.onclick = open;
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const r = document.getElementById('reportDialog'); if (r?.open) r.close(); if (!document.querySelector('dialog[open]')) open(); } });

  /* ---- the live line in the bar and the score next to the site name ---- */
  const loadScores = async () => {
    if (!Api.signedIn || app.siteSync?.isSampleMode || !store.sites.length) { scores = []; return; }
    if (store.sites.some(s => app.siteSync.isPending?.(s.id))) return;
    try { scores = await cached(`scores|${store.sites.map(siteKey).join(';')}`, () => Api.get('/site-design/scores')); } catch (e) { console.error(e); }
  };
  const text = button.querySelector('[data-hint]'), chip = document.getElementById('aiScore');
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let turn = 0, timer = 0, typing = 0, shown = '';
  const lines = () => {
    const site = store.site(), mine = scores.find(r => r.siteId === remoteId(site));
    return [site ? `Ask about ${site.name}` : 'Ask anything', mine && mine.score < 75 ? `Improve ${site.name}` : 'Where to build 2 GW first?', site ? 'Will it make money?' : 'Find a place for 60 MW', 'Wind over the sea in July'];
  };
  // The example types itself, waits, is wiped and the next one follows.
  const wipe = () => {
    if (document.hidden || dialog.open) { typing = setTimeout(wipe, 1000); return; }
    text.textContent = text.textContent.slice(0, -1);
    if (text.textContent) typing = setTimeout(wipe, 22); else { turn++; typing = setTimeout(hint, 350); }
  };
  const hint = () => {
    clearTimeout(typing);
    const l = lines(), line = l[turn % l.length];
    if (still) { text.textContent = line; return; }
    let n = 0;
    text.classList.add('is-typing');
    (function type() {
      text.textContent = line.slice(0, ++n);
      if (n < line.length) typing = setTimeout(type, 45 + Math.random() * 45);
      else { text.classList.remove('is-typing'); typing = setTimeout(() => { text.classList.add('is-typing'); wipe(); }, 3200); }
    })();
  };
  const pulse = async () => {
    await loadScores();
    const s = scores.find(r => r.siteId === remoteId(store.site()));
    chip.hidden = !s;
    if (s) { chip.className = `ai-score is-${scoreTone(s.score)}`; chip.textContent = s.score; chip.title = `AI score ${s.score} out of 100. Open the reasons`; }
    const key = lines().join('|'); // start again only when the examples changed
    if (key !== shown) { shown = key; turn = 0; hint(); }
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(pulse, 600); };
  chip.onclick = () => app.copilot?.improve();
  store.on('site:selected', soon); store.on('sites:synced', soon); store.on('sites', soon); Api.onChange?.(() => { scores = []; soon(); });
  soon();
}
if (typeof document !== 'undefined' && typeof window !== 'undefined' && window.app) mount();
