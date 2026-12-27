/** The next six months of the country's use: a forecast with a range, written down before they begin. Shared by /docs and the Grid Planner. */
import { esc, num, timeName } from './util.js';

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (iso, long = true) => { const [y, m] = iso.split('-').map(Number); return long ? `${LONG[m - 1]} ${y}` : LONG[m - 1].slice(0, 3); };

/** Bars of the last year, then the forecast with its range. */
export function aheadChart({ past, sealed }, { W = 860, H = 300 } = {}) {
  const rows = [...past.map(p => ({ month: p.month, v: p.peakMw })), ...sealed[0].months.map(m => ({ month: m.month, v: m.peakMw, lo: m.lowMw, hi: m.highMw, real: m.realPeakMw }))].filter((r, i, all) => all.findLastIndex(x => x.month === r.month) === i);
  const slot = W / rows.length, top = Math.max(...rows.map(r => r.hi ?? r.v)) * 1.08, base = H - 26, y = v => base - v / top * (base - 14), wide = slot * 0.68, said = rows.filter(r => r.lo);
  return `<svg class="ahead" viewBox="0 0 ${W} ${H}" role="img" aria-label="Highest hour of a usual day, in megawatts. Forecast: ${said.map(r => `${monthName(r.month)} ${num(r.v)}, between ${num(r.lo)} and ${num(r.hi)}`).join('. ')}.">${rows.map((r, i) => { const mid = i * slot + slot / 2; return `<g><title>${monthName(r.month)}: ${num(r.v)} MW${r.lo ? `, between ${num(r.lo)} and ${num(r.hi)}` : ''}</title><rect class="${r.lo ? 'soon' : 'was'}" x="${(mid - wide / 2).toFixed(1)}" width="${wide.toFixed(1)}" y="${y(r.v).toFixed(1)}" height="${(base - y(r.v)).toFixed(1)}" rx="2"/>${r.lo ? `<path class="range" d="M${mid} ${y(r.lo).toFixed(1)}V${y(r.hi).toFixed(1)}M${mid - 6} ${y(r.lo).toFixed(1)}h12M${mid - 6} ${y(r.hi).toFixed(1)}h12"/>` : ''}${r.real ? `<circle cx="${mid}" cy="${y(r.real).toFixed(1)}" r="5"/>` : ''}${r.lo || W > 500 ? `<text class="v" x="${mid}" y="${(y(r.hi ?? r.v) - 6).toFixed(1)}" text-anchor="middle">${num(r.v / 1000, 1)}</text>` : ''}<text x="${mid}" y="${H - 8}" text-anchor="middle">${monthName(r.month, false)}</text></g>`; }).join('')}</svg>`;
}

const fair = s => s.unchanged && s.beforeTheMonths;
/** One sentence on when it was written. A changed or late file must not look like a good one. */
export const aheadLine = s => (fair(s) ? `<strong>Written down ${esc(timeName(s.madeAt))},</strong> before these months begin.` : '<strong>This file was changed or made too late. Do not count it.</strong>');

export function aheadTable({ sealed }) {
  const s = sealed[0];
  return `<div class="scroll"><table><thead><tr><th>Month</th><th>Highest hour of a usual day</th><th>Range</th><th>Same month a year before</th><th>Electricity in the month</th><th>What really came</th></tr></thead><tbody>${s.months.map(m => `<tr><td>${monthName(m.month)}</td><td><strong>${num(m.peakMw)} MW</strong></td><td>${num(m.lowMw)} to ${num(m.highMw)} MW</td><td>${num(m.lastYearPeakMw)} MW</td><td>${num(m.energyGwh)} GWh</td><td>${m.realPeakMw == null ? 'Not known yet' : `${num(m.realPeakMw)} MW`}</td></tr>`).join('')}</tbody></table></div>`;
}

/** The block of /docs. */
export function aheadBlock(el, { live }) {
  const a = live.grid.ahead, s = a?.sealed[0];
  if (!s) { el.innerHTML = '<p class="wait">No months are written down yet.</p>'; return; }
  el.innerHTML = `<figure><div class="legend"><span><i class="sq rule"></i>Measured</span><span><i class="sq plan"></i>Forecast, with its range</span></div>${aheadChart(a)}<figcaption>Highest hour of a usual day in each month, thousand MW. ${aheadLine(s)} Known then: the grid log until ${esc(s.knownUntil)}. Fingerprint <code title="${esc(s.sha256)}">${esc(String(s.sha256).slice(0, 12))}</code>.</figcaption></figure>${aheadTable(a)}`;
}

/** The short view in the Grid Planner. */
export function aheadPanel(a) {
  const s = a?.sealed?.[0];
  if (!s) return '';
  return `<h4>The next six months</h4>${aheadChart(a, { W: 380, H: 170 })}<p class="note">Highest hour of a usual day, thousand MW. Grey: measured. Colour: forecast, with its range. ${aheadLine(s)}</p><p class="note">In a test on ${esc(a.test.year)} it missed by ${num(a.test.missPct, 1)} %; "same month last year" missed by ${num(a.test.lastYearMissPct, 1)} %. The first range was too narrow. <a href="#months-ahead">All results</a></p>`;
}
