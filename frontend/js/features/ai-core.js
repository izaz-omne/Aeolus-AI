/**
 * Shared AI pieces: the insight card used on every tab and in the report, and cached reads of
 * the score, energy and improvement endpoints.
 *
 * - POST /sites/{id}/insight {topic}      -> headline, points, action (numbers are checked)
 * - GET  /sites/{id}/score                -> 0-100 with its parts
 * - GET  /sites/{id}/yield/ml             -> both energy estimates
 * - GET  /site-design/sites/{id}/suggestions
 */

import { Api } from '../api.js';
import { sayAi } from '../wording.js';
import { esc } from './charts.js';

export { esc };

export const icons = () => { try { window.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } }); } catch { /* decorative */ } };

/** The server id of a site, or null for a sample site or when signed out. */
export function remoteId(site) {
  if (!site || !Api.signedIn || window.app?.siteSync?.isSampleMode) return null;
  return window.app?.siteSync?.getRemoteId?.(site.id) || null;
}

/** "g62" is an internal code; people read "6.2 MW". */
export const plainLabel = t => String(t ?? '').replace(/\bg(\d)(\d)\b/g, '$1.$2 MW');

/** Changes whenever an edit would change the figures of a site. */
export const siteKey = s => (s ? [s.id, s.lat, s.lon, s.model, s.turbines?.length, s.radius, Math.round(s.layoutDir ?? 0)].join('|') : '');

const cache = new Map();
Api.onChange?.(() => cache.clear());

/** One request per key: callers share it, and a failed one is forgotten. */
export function cached(key, load) {
  if (!cache.has(key)) {
    if (cache.size > 300) cache.clear();
    const p = load();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return cache.get(key);
}
export const forget = part => { for (const k of cache.keys()) if (k.includes(part)) cache.delete(k); };

const read = (name, path) => site => {
  const id = remoteId(site);
  return id ? cached(`${name}|${siteKey(site)}`, () => Api.get(path(id))) : Promise.resolve(null);
};
export const getScore = read('score', id => `/sites/${id}/score`);
export const getYield = read('yield', id => `/sites/${id}/yield/ml`);
export const getOptions = read('options', id => `/site-design/sites/${id}/suggestions`);

export function getInsight(site, topic, assumptions = null) {
  const id = remoteId(site);
  if (!id) return Promise.resolve(null);
  const body = assumptions ? { topic, assumptions } : { topic };
  return cached(`insight|${siteKey(site)}|${JSON.stringify(body)}`, () => Api.post(`/sites/${id}/insight`, body))
    .then(r => r && { ...r, headline: sayAi(r.headline), points: r.points.map(sayAi), action: sayAi(r.action) });
}

/** Wait until the last edit of a site reached the server, so its figures are not out of date. */
export async function whenSaved(site, ms = 6000) {
  const end = Date.now() + ms;
  while (site && window.app?.siteSync?.isPending?.(site.id) && Date.now() < end) await new Promise(r => setTimeout(r, 150));
}

export function insightHtml(state) {
  const head = badge => `<div class="ins-head"><span class="ins-mark"><i data-lucide="sparkles"></i></span><b>AI insight</b>${badge || ''}</div>`;
  if (state.status === 'signed-out') return `${head()}<p class="ins-quiet">Sign in and choose a saved site to get an AI insight here.</p>`;
  if (state.status === 'loading') return `${head()}<div class="ins-wait" role="status" aria-label="The AI is reading this site"><i></i><i></i><i></i></div>`;
  if (state.status === 'error') return `${head()}<p class="ins-quiet">${esc(state.message)}</p><button type="button" class="btn sm" data-ins="retry">Try again</button>`;
  const d = state.data, ai = d.source === 'ai';
  if (state.compact) return `${head(`<span class="ins-badge">${ai ? 'Numbers checked' : 'Calculated'}</span>`)}<p class="ins-title">${esc(d.headline)}</p><p class="ins-action"><i data-lucide="arrow-right"></i><span>${esc(d.action)}</span></p><details class="ins-more"><summary>Why</summary><ul>${d.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>`;
  return `${head(`<span class="ins-badge" title="${ai ? 'Written by the AI. Every number was checked against the calculations.' : 'The AI was busy, so this text comes straight from the calculations.'}">${ai ? 'Numbers checked' : 'Calculated'}</span>`)}
    <p class="ins-title">${esc(d.headline)}</p>
    <ul>${d.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <p class="ins-action"><i data-lucide="arrow-right"></i><span>${esc(d.action)}</span></p>
    <div class="ins-foot">${state.stale ? '<button type="button" class="btn sm primary" data-ins="retry">Update for new inputs</button>' : ''}<button type="button" class="btn sm ghost" data-ins="ask">Ask a follow-up</button></div>`;
}

/** Fill `el` with an insight; the newest call wins when the site or the tab changes quickly. */
export async function mountInsight(el, site, topic, { assumptions = null, compact = false } = {}) {
  const turn = el._turn = (el._turn || 0) + 1;
  const show = state => { if (el._turn !== turn) return false; el.innerHTML = insightHtml({ ...state, compact }); icons(); return true; };
  el.classList.add('ins');
  el.setAttribute('aria-live', 'polite');
  if (!remoteId(site)) { show({ status: 'signed-out' }); return null; }
  show({ status: 'loading' });
  const wire = data => {
    el.querySelector('[data-ins="retry"]')?.addEventListener('click', () => mountInsight(el, site, topic, { assumptions, compact }));
    el.querySelector('[data-ins="ask"]')?.addEventListener('click', () => askAssistant(`About ${site.name}: ${data.headline}. What should I do next, and why?`, { send: false }));
  };
  try {
    await whenSaved(site);
    const data = await getInsight(site, topic, assumptions);
    if (data && show({ status: 'ok', data })) wire(data);
    return data;
  } catch (e) {
    if (show({ status: 'error', message: e?.message || 'The AI insight could not be loaded.' })) wire({});
    return null;
  }
}

/** Open the assistant with a question; `send` asks it straight away. */
export function askAssistant(question, { send = true } = {}) {
  const dialog = document.getElementById('reportDialog');
  if (dialog?.open) dialog.close();
  const tab = document.getElementById('assistantTab');
  if (tab?.getAttribute('aria-pressed') !== 'true') tab?.click();
  document.getElementById('aiModeChatBtn')?.click();
  const input = document.getElementById('aiIn');
  if (!input) return;
  input.value = question.slice(0, Number(input.maxLength) > 0 ? input.maxLength : 300);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  if (send) document.getElementById('aiForm')?.requestSubmit(); else input.focus();
}
