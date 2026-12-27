/** Small helpers shared by the docs page, the Grid Planner Dashboard and the admin panel. */
import { Api as Server } from '../api.js';
import { showSavedBar, withSavedCopy } from './saved.js';

export const Api = withSavedCopy(Server, { onChange: savedAt => { showSavedBar(savedAt); if (!savedAt) dispatchEvent(new Event('aeolus-server-back')); } });

/* The free server sleeps when nobody visits. Say so, instead of a silent "Loading…" for a minute. */
Api.onStatus(({ waking }) => {
  if (!waking) return;
  for (const el of document.querySelectorAll('.wait')) {
    if (el.textContent.startsWith('Loading')) el.textContent = 'Loading… The server was asleep. This can take about a minute.';
  }
});
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** A dashboard keeps its size on paper and is made smaller as a whole, so its map stays as it was on the screen. */
export function fitPaper(el, box) {
  const w = box.offsetWidth, h = box.offsetHeight, k = Math.min(1015 / w, 500 / h);
  for (const [name, v] of [['--pw', `${w}px`], ['--ph', `${h}px`], ['--pk', k.toFixed(4)], ['--pv', `${Math.round(h * k)}px`]]) el.style.setProperty(name, v);
}
export const num = (v, digits = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;

/** BDT in words people use: 5.1 billion, 20 million, 4,500. */
export function bdt(v) {
  const a = Math.abs(v);
  const text = a >= 1e9 ? `${num(a / 1e9, 1)} billion` : a >= 1e6 ? `${num(a / 1e6, a < 1e7 ? 1 : 0)} million` : num(a);
  return `${v < 0 ? '−' : ''}BDT ${text}`;
}

export const hourName = h => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;

/** [23, 0, 1, 5] -> "11 pm to 2 am, 5 am to 6 am". Each hour runs until the next one. */
export function hourRanges(hours, name = hourName, to = 'to') {
  const set = new Set(hours);
  if (!set.size) return '';
  if (set.size === 24) return name === hourName ? 'any hour' : `${name(0)} ${to} ${name(0)}`;
  const wraps = set.has(23) && set.has(0); // a range over midnight comes first
  const starts = [...Array(24).keys()].filter(h => set.has(h) && !set.has((h + 23) % 24));
  if (wraps) starts.unshift(starts.pop());
  return starts.map(h => {
    let end = h;
    while (set.has((end + 1) % 24)) end = (end + 1) % 24;
    return `${name(h)} ${to} ${name((end + 1) % 24)}`;
  }).join(', ');
}

const DHAKA = { timeZone: 'Asia/Dhaka' };
export const dayName = iso => new Date(`${iso}T12:00:00+06:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', ...DHAKA });
export const timeName = iso => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', ...DHAKA });

let toastTimer;
export function toast(text) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}
