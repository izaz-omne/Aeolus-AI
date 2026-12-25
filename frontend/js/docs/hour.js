/** The numbers of one hour, always visible beside a chart. The visitor chooses the hour on the chart or with the arrows. */
import { hourName, num } from './util.js';

const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}`;

/** `rows`: [{ cls, name, value, unit, change, total, text }]. `cls` is the colour of the line that the number belongs to. */
export function hourPanel(h, rows, said = '') {
  return `<div class="hour-head"><button type="button" data-turn="-1" aria-label="One hour earlier">‹</button><b>${hourName(h)}</b><button type="button" data-turn="1" aria-label="One hour later">›</button><span>Point at the chart to see another hour</span></div>
    <dl>${rows.map(r => `<div class="${r.total ? 'is-total' : ''}"><dt>${r.cls ? `<i class="${r.cls}"></i>` : ''}${r.name}</dt><dd>${r.text ?? (r.change ? signed(r.value) : num(r.value))} <small>${r.unit || 'MW'}</small></dd></div>`).join('')}</dl>${said ? `<p>${said}</p>` : ''}`;
}

/** Which hour is under the pointer? */
export function hourAt(e, svg, { W, L, R }) {
  const box = svg.getBoundingClientRect();
  return Math.min(23, Math.max(0, Math.round(((e.clientX - box.left) / box.width * W - L) / (W - L - R) * 23)));
}
