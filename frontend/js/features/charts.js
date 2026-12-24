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
    ${bars.map((b, i) => { const x = L + slot * i + (slot - bw) / 2; return `<rect class="ch-bar ${b.cls || ''}" x="${n1(x)}" y="${n1(y(b.value))}" width="${n1(bw)}" height="${n1(Math.max(1, height - B - y(b.value)))}" rx="4"><title>${esc(b.title || b.name)}: ${b.value.toFixed(digits)} ${esc(unit)}</title></rect>${b.label ? `<text class="ch-val" x="${n1(x + bw / 2)}" y="${n1(y(b.value) - 5)}" text-anchor="middle">${esc(b.label)}</text>` : ''}<text x="${n1(x + bw / 2)}" y="${height - 10}" text-anchor="middle">${esc(b.name)}</text>`; }).join('')}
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

/** Shares of 100 % in each column; parts go from the bottom up. */
export function stackChart(cols, { width = 620, height = 250, names = [] } = {}) {
  const L = 40, R = 8, T = 14, B = 26, slot = (width - L - R) / cols.length, bw = Math.min(38, slot * 0.72), h = height - T - B;
  return `<svg class="ch ch-wide" viewBox="0 0 ${width} ${height}" role="img" aria-label="Shares per month: ${esc(names.join(', '))}">
    ${[0, 50, 100].map(v => `<line class="ch-grid" x1="${L}" x2="${width - R}" y1="${n1(T + h * (1 - v / 100))}" y2="${n1(T + h * (1 - v / 100))}"/><text x="${L - 6}" y="${n1(T + h * (1 - v / 100) + 4)}" text-anchor="end">${v} %</text>`).join('')}
    ${cols.map((c, i) => {
    const x = L + slot * i + (slot - bw) / 2;
    let y = T + h;
    return c.parts.map((p, j) => { const ph = p / 100 * h; y -= ph; return ph < 0.5 ? '' : `<rect class="ch-s${j + 1}" x="${n1(x)}" y="${n1(y + 1)}" width="${n1(bw)}" height="${n1(Math.max(0.5, ph - 2))}" rx="2"><title>${esc(c.name)}, ${esc(names[j] || '')}: ${p.toFixed(0)} %</title></rect>`; }).join('') + `<text x="${n1(x + bw / 2)}" y="${height - 8}" text-anchor="middle">${esc(c.name)}</text>`;
  }).join('')}</svg>`;
}

/** A mean line inside its usual range. rows: {name, mean, low, high}. */
export function rangeChart(rows, { width = 620, height = 250, unit = '', refs = [] } = {}) {
  const L = 36, R = 12, T = 22, B = 26, max = Math.max(...rows.map(r => r.high), ...refs.map(r => r[0])) * 1.08;
  const x = i => L + (i + 0.5) / rows.length * (width - L - R), y = v => T + (1 - v / max) * (height - T - B);
  const line = f => rows.map((r, i) => `${n1(x(i))},${n1(y(r[f]))}`);
  return `<svg class="ch ch-wide" viewBox="0 0 ${width} ${height}" role="img" aria-label="Average wind and its usual range per month">
    <text x="2" y="11">${esc(unit)}</text>${ticks(0, max).map(v => `<line class="ch-grid" x1="${L}" x2="${width - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text x="${L - 6}" y="${n1(y(v) + 4)}" text-anchor="end">${v}</text>`).join('')}
    <path class="ch-range" d="M${line('high').join('L')}L${line('low').reverse().join('L')}Z"/>
    ${refs.map(([v, name]) => `<line class="ch-ref is-soft" x1="${L}" x2="${width - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text x="${width - R}" y="${n1(y(v) - 5)}" text-anchor="end">${esc(name)} ${v}</text>`).join('')}
    <path class="ch-line is-a" d="M${line('mean').join('L')}"/>
    ${rows.map((r, i) => `<circle class="ch-dot is-a" cx="${n1(x(i))}" cy="${n1(y(r.mean))}" r="4"/><text x="${n1(x(i))}" y="${height - 8}" text-anchor="middle">${esc(r.name)}</text><rect class="ch-hover" x="${n1(x(i) - (width - L - R) / rows.length / 2)}" y="${T}" width="${n1((width - L - R) / rows.length)}" height="${height - T - B}"><title>${esc(r.name)}: average ${r.mean.toFixed(1)}, usually ${r.low.toFixed(1)} to ${r.high.toFixed(1)} ${esc(unit)}</title></rect>`).join('')}</svg>`;
}

/** Lines over a number axis, or over names (xNames). series: {name, cls, points:[{x,y}]}. */
export function lineChart(series, { width = 620, height = 280, xUnit = '', yUnit = '', xNames = null, mark = null, xMin = null, yMin = 0 } = {}) {
  const L = 46, R = 14, T = 24, B = xNames ? 26 : 38, xs = series.flatMap(s => s.points.map(p => p.x)), ys = series.flatMap(s => s.points.map(p => p.y));
  const x0 = xMin ?? Math.min(...xs), x1 = Math.max(...xs) * (xNames ? 1 : 1.02), y1 = Math.max(...ys) * 1.08;
  const x = v => L + (v - x0) / (x1 - x0 || 1) * (width - L - R), y = v => T + (1 - (v - yMin) / (y1 - yMin || 1)) * (height - T - B);
  return `<svg class="ch ch-wide" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(series.map(s => s.name).join(', '))} ${esc(yUnit)}">
    <text x="2" y="12">${esc(yUnit)}</text>${ticks(yMin, y1).map(v => `<line class="ch-grid" x1="${L}" x2="${width - R}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text x="${L - 6}" y="${n1(y(v) + 4)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`).join('')}
    ${xNames ? xNames.map((n, i) => `<text x="${n1(x(i))}" y="${height - 8}" text-anchor="middle">${esc(n)}</text>`).join('') : ticks(x0, x1, 6).map(v => `<text x="${n1(x(v))}" y="${height - 20}" text-anchor="middle">${v}</text>`).join('') + `<text x="${width - R}" y="${height - 5}" text-anchor="end">${esc(xUnit)}</text>`}
    ${series.map(s => `<path class="ch-line ${s.cls}" d="M${s.points.map(p => `${n1(x(p.x))},${n1(y(p.y))}`).join('L')}"/>${(xNames ? s.points : []).map(p => `<circle class="ch-dot ${s.cls}" cx="${n1(x(p.x))}" cy="${n1(y(p.y))}" r="3.5"><title>${esc(s.name)}, ${esc(xNames[p.x])}: ${Math.round(p.y).toLocaleString('en-US')} ${esc(yUnit)}</title></circle>`).join('')}`).join('')}
    ${mark ? `<line class="ch-ref is-soft" x1="${L}" x2="${n1(x(mark.x))}" y1="${n1(y(mark.y))}" y2="${n1(y(mark.y))}"/><circle class="ch-mark" cx="${n1(x(mark.x))}" cy="${n1(y(mark.y))}" r="6"/><text class="ch-ref-t" x="${n1(x(mark.x) - 12)}" y="${n1(y(mark.y) - 9)}" text-anchor="end">${esc(mark.label)}</text>` : ''}</svg>`;
}

/** Wind rose of 16 sectors x 4 speed bands; `top` is the share (%) at the rim. */
export function miniRose(sectors, total, top, size = 120) {
  const C = 60, R = 46, rad = d => d * Math.PI / 180, at = (r, a) => `${n1(C + r * Math.sin(a))},${n1(C - r * Math.cos(a))}`;
  return `<svg class="ch rep-rose" viewBox="0 0 120 120" style="max-width:${size}px" role="img" aria-label="Wind rose">
    ${[0.5, 1].map(f => `<circle class="ch-ring" cx="${C}" cy="${C}" r="${R * f}"/>`).join('')}
    ${sectors.map((bands, i) => {
    let sum = 0;
    const a0 = rad(i * 22.5 - 9), a1 = rad(i * 22.5 + 9), all = bands.reduce((a, b) => a + b, 0) / total * 100;
    return `<g><title>${all.toFixed(0)} % of the time</title>${bands.map((b, j) => { if (!b) return ''; const r0 = 3 + sum / total * 100 / top * (R - 3); sum += b; const r1 = 3 + sum / total * 100 / top * (R - 3); return `<path class="rb${j}" d="M${at(r0, a0)}L${at(r1, a0)}A${n1(r1)},${n1(r1)} 0 0 1 ${at(r1, a1)}L${at(r0, a1)}A${n1(r0)},${n1(r0)} 0 0 0 ${at(r0, a0)}Z"/>`; }).join('')}</g>`;
  }).join('')}
    ${['N', 'E', 'S', 'W'].map((n, i) => `<text x="${n1(C + 54 * Math.sin(rad(i * 90)))}" y="${n1(C - 54 * Math.cos(rad(i * 90)) + 3)}" text-anchor="middle">${n}</text>`).join('')}</svg>`;
}

/** 0-100 on each axis. axes: {name, value, title}. */
export function radarChart(axes, { width = 330, height = 236 } = {}) {
  const cx = width / 2, cy = height / 2, R = 78, a = i => i / axes.length * 2 * Math.PI, at = (i, v) => [cx + R * v / 100 * Math.sin(a(i)), cy - R * v / 100 * Math.cos(a(i))];
  const ring = v => axes.map((_, i) => at(i, v).map(n1).join(',')).join(' ');
  return `<svg class="ch rep-radar" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(axes.map(x => `${x.name} ${x.value}`).join(', '))}">
    ${[25, 50, 75, 100].map(v => `<polygon class="ch-ring" points="${ring(v)}"/>`).join('')}${axes.map((_, i) => `<line class="ch-ring" x1="${cx}" y1="${cy}" x2="${n1(at(i, 100)[0])}" y2="${n1(at(i, 100)[1])}"/>`).join('')}
    <polygon class="ch-radar" points="${axes.map((x, i) => at(i, x.value).map(n1).join(',')).join(' ')}"/>
    ${axes.map((x, i) => { const [px, py] = at(i, x.value), [tx, ty] = at(i, 118), side = Math.abs(tx - cx) < 8 ? 'middle' : tx > cx ? 'start' : 'end'; return `<circle class="ch-dot is-a" cx="${n1(px)}" cy="${n1(py)}" r="4"><title>${esc(x.title || x.name)}</title></circle><text x="${n1(tx)}" y="${n1(ty + (ty < cy - 40 ? -4 : ty > cy + 40 ? 8 : 0))}" text-anchor="${side}">${esc(x.name)} <tspan class="ch-name">${x.value}</tspan></text>`; }).join('')}</svg>`;
}

/** One share as a ring. */
export function donut(share, label, size = 190) {
  const c = 2 * Math.PI * 42;
  return `<svg class="ch rep-donut" viewBox="0 0 110 110" style="max-width:${size}px" role="img" aria-label="${share.toFixed(0)} percent ${esc(label)}"><circle class="sr-track" cx="55" cy="55" r="42"/><circle class="dn-value" cx="55" cy="55" r="42" stroke-dasharray="${n1(share / 100 * c)} ${n1(c)}" transform="rotate(-90 55 55)"/><text class="dn-big" x="55" y="58" text-anchor="middle">${share.toFixed(0)} %</text><text class="dn-small" x="55" y="70" text-anchor="middle">${esc(label)}</text></svg>`;
}
