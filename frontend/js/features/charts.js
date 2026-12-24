/** Small SVG charts shared by the dashboard and the report. They return markup, coloured by CSS. */

import { bdt } from './finance-model.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = v => v.toFixed(1);

/** Round axis steps that cover [min, max]. */
export function ticks(min, max, count = 4) {
  if (!(max > min)) return [min];
  const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(s => s * mag >= raw) * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

/** Money in the bank over the project life, for the two energy estimates. */
export function cashChart(low, high, { width = 320, height = 190 } = {}) {
  const L = 44, R = 10, T = 16, B = 26, years = low.length - 1;
  const all = [...low, ...high, 0], min = Math.min(...all), max = Math.max(...all), pad = (max - min) * 0.06 || 1;
  const lo = min - pad, hi = max + pad;
  const x = i => L + i / years * (width - L - R), y = v => T + (hi - v) / (hi - lo) * (height - T - B);
  const path = s => s.map((v, i) => `${i ? 'L' : 'M'}${n1(x(i))},${n1(y(v))}`).join('');
  const dots = (s, cls, name) => s.map((v, i) => `<circle class="ch-hit ${cls}" cx="${n1(x(i))}" cy="${n1(y(v))}" r="6"><title>${name}, year ${i}: ${esc(bdt(v))}</title></circle>`).join('');
  const band = `${path(high)}${[...low].map((v, i) => [v, i]).reverse().map(([v, i]) => `L${n1(x(i))},${n1(y(v))}`).join('')}Z`;
  return `<svg class="ch" viewBox="0 0 ${width} ${height}" role="img" aria-label="Total cash after each year. After ${years} years: ${esc(bdt(low[years]))} conservative, ${esc(bdt(high[years]))} AI upper range.">
    ${ticks(lo, hi).map(v => `<line class="ch-grid${v === 0 ? ' is-zero' : ''}" x1="${L}" x2="${width - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text x="${L - 6}" y="${n1(y(v) + 3.5)}" text-anchor="end">${esc((v / 1e9).toFixed(Math.abs(hi - lo) < 4e9 ? 1 : 0))}</text>`).join('')}
    <text x="${L}" y="9">billion BDT</text>
    ${[0, Math.round(years / 2), years].map(i => `<text x="${n1(x(i))}" y="${height - 8}" text-anchor="${i === 0 ? 'start' : i === years ? 'end' : 'middle'}">${i === 0 ? 'Build' : `Year ${i}`}</text>`).join('')}
    <path class="ch-band" d="${band}"/><path class="ch-line is-low" d="${path(low)}"/><path class="ch-line is-high" d="${path(high)}"/>
    ${dots(low, 'is-low', 'Conservative')}${dots(high, 'is-high', 'AI upper range')}</svg>`;
}

/** Which input moves the value most: bars either side of today's NPV. */
export function tornadoChart(rows, base, { width = 320 } = {}) {
  const L = 88, R = 12, row = 26, T = 18, height = T + rows.length * row + 6;
  const reach = Math.max(...rows.flatMap(r => [Math.abs(r.low - base), Math.abs(r.high - base)])) || 1;
  const mid = L + (width - L - R) / 2, half = (width - L - R) / 2;
  return `<svg class="ch" viewBox="0 0 ${width} ${height}" role="img" aria-label="Effect of a 20 percent change of each input on the project value">
    <text x="${mid - 6}" y="10" text-anchor="end">worse</text><text x="${mid + 6}" y="10">better</text>
    ${rows.map((r, i) => {
    const y = T + i * row, bad = (base - r.low) / reach * half, good = (r.high - base) / reach * half;
    return `<text x="${L - 8}" y="${y + 14}" text-anchor="end" class="ch-name">${esc(r.key)}</text>
      <rect class="ch-bad" x="${n1(mid - bad - 1)}" y="${y + 3}" width="${n1(Math.max(1, bad))}" height="15" rx="3"><title>${esc(r.key)} 20 % worse: ${esc(bdt(r.low))}</title></rect>
      <rect class="ch-good" x="${n1(mid + 1)}" y="${y + 3}" width="${n1(Math.max(1, good))}" height="15" rx="3"><title>${esc(r.key)} 20 % better: ${esc(bdt(r.high))}</title></rect>`;
  }).join('')}<line class="ch-grid is-zero" x1="${mid}" x2="${mid}" y1="${T - 2}" y2="${height - 4}"/></svg>`;
}

/** Vertical bars with an optional dashed reference line. */
export function barChart(bars, { width = 720, height = 240, unit = '', ref = null, digits = 0, label = '' } = {}) {
  const L = 46, R = 12, T = 24, B = 28, max = Math.max(...bars.map(b => b.value), ref?.value ?? 0) * 1.12 || 1;
  const slot = (width - L - R) / bars.length, bw = Math.min(46, slot * 0.66), y = v => T + (1 - v / max) * (height - T - B);
  return `<svg class="ch ch-wide" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
    ${ticks(0, max).map(v => `<line class="ch-grid" x1="${L}" x2="${width - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text x="${L - 7}" y="${n1(y(v) + 4)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`).join('')}
    <text x="4" y="12">${esc(unit)}</text>
    ${bars.map((b, i) => { const x = L + slot * i + (slot - bw) / 2; return `<rect class="ch-bar ${b.cls || ''}" x="${n1(x)}" y="${n1(y(b.value))}" width="${n1(bw)}" height="${n1(Math.max(1, height - B - y(b.value)))}" rx="4"><title>${esc(b.name)}: ${b.value.toFixed(digits)} ${esc(unit)}</title></rect><text x="${n1(x + bw / 2)}" y="${height - 10}" text-anchor="middle">${esc(b.name)}</text>`; }).join('')}
    ${ref ? `<line class="ch-ref" x1="${L}" x2="${width - R}" y1="${n1(y(ref.value))}" y2="${n1(y(ref.value))}"/><text class="ch-ref-t" x="${width - R}" y="${n1(y(ref.value) - 6)}" text-anchor="end">${esc(ref.label)}</text>` : ''}</svg>`;
}

/** 0-100 ring. */
export function scoreRing(score, size = 74) {
  const r = 31, c = 2 * Math.PI * r, tone = scoreTone(score);
  return `<svg class="score-ring is-${tone}" width="${size}" height="${size}" viewBox="0 0 74 74" role="img" aria-label="Site score ${score} out of 100">
    <circle cx="37" cy="37" r="${r}" class="sr-track"/><circle cx="37" cy="37" r="${r}" class="sr-value" stroke-dasharray="${(score / 100 * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 37 37)"/>
    <text x="37" y="43" text-anchor="middle">${score}</text></svg>`;
}
export const scoreTone = s => (s >= 75 ? 'good' : s >= 55 ? 'fair' : s >= 35 ? 'weak' : 'poor');
