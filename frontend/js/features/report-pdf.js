/**
 * The PDF report: an A4 template drawn with jsPDF (vector charts and text, so it prints sharply).
 * Input is the object from report-data.js collectReport(); nothing is computed from the screen.
 */

const JSPDF = { url: 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', integrity: 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3' };

import { DEFAULTS, bdt, breakEven, evaluate, sensitivity } from './finance-model.js';
import { verdict } from './finance.js';
import { MONTHS } from './report-data.js';
import { ticks } from './charts.js';
import { plainLabel } from './ai-core.js';

const C = {
  ink: '#14222d', soft: '#4d5f6d', faint: '#8695a1', line: '#d9e1e6', wash: '#f2f6f7', navy: '#0c1a24', white: '#ffffff',
  teal: '#0b8f82', tealSoft: '#9fd6cf', ai: '#6a4fd0', aiSoft: '#efecfb', low: '#5d7489', warn: '#a86a00', bad: '#c03f3f', good: '#1c8657',
};
const TONE = s => (s >= 75 ? C.good : s >= 55 ? C.teal : s >= 35 ? C.warn : C.bad);
const W = 210, H = 297, M = 18, CW = W - 2 * M, TOP = 30, BOTTOM = H - 22;
const DISCLAIMER = 'Screening level. Based on modelled wind and generic turbines. Not a bankable energy assessment.';

/** Keep only characters the embedded font can draw. */
export function clean(text) {
  return String(text ?? '')
    .replace(/[\u2000-\u200a\u202f\u00a0]/g, ' ').replace(/[\u2010\u2011]/g, '-').replace(/\u2192/g, 'to').replace(/\u2265/g, 'at least ')
    .replace(/\u2264/g, 'at most ').replace(/\u2248/g, 'about ').replace(/\*\*/g, '')
    .replace(/[^\n\u0020-\u007e\u00a1-\u00ff\u0131\u0152\u0153\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2212]/g, '')
    .replace(/ {2,}/g, ' ').trim();
}

let library = null;
function loadLibrary() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  library ||= new Promise((done, fail) => {
    const s = document.createElement('script');
    Object.assign(s, { src: JSPDF.url, integrity: JSPDF.integrity, crossOrigin: 'anonymous' });
    s.onload = () => (window.jspdf?.jsPDF ? done(window.jspdf.jsPDF) : fail(new Error('The PDF tool did not start.')));
    s.onerror = () => { library = null; s.remove(); fail(new Error('The PDF tool could not be downloaded. Check the internet connection.')); };
    document.head.append(s);
  });
  return library;
}

const base64 = buffer => { const b = new Uint8Array(buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
let fonts = null;
function loadFonts() {
  fonts ||= Promise.all([400, 600].map(async w => {
    const r = await fetch(`/Resources/fonts/IBMPlexSans-${w}.ttf`);
    if (!r.ok) throw new Error('The report font could not be loaded.');
    return base64(await r.arrayBuffer());
  })).catch(e => { fonts = null; throw e; });
  return fonts;
}

const R_EARTH = 6378137;
const mercX = lon => lon * Math.PI / 180 * R_EARTH;
const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * R_EARTH;

/** Satellite picture around the site; `at(lat, lon)` gives 0..1 positions in it. Null when offline. */
async function satellite(site, aspect, spread) {
  const half = site.radius * spread / Math.cos(site.lat * Math.PI / 180), cx = mercX(site.lon), cy = mercY(site.lat);
  const hx = aspect >= 1 ? half * aspect : half, hy = aspect >= 1 ? half : half / aspect;
  const box = [cx - hx, cy - hy, cx + hx, cy + hy], px = aspect >= 1 ? [1500, Math.round(1500 / aspect)] : [Math.round(1500 * aspect), 1500];
  const at = (lat, lon) => [(mercX(lon) - box[0]) / (2 * hx), (box[3] - mercY(lat)) / (2 * hy)];
  const radius = half / spread / (2 * hx); // site radius as a share of the picture width
  try {
    const r = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${box.map(v => v.toFixed(1)).join(',')}&bboxSR=3857&imageSR=3857&size=${px.join(',')}&format=jpg&f=image`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok || !/^image\/jpe?g/.test(r.headers.get('content-type') || '')) throw new Error(`HTTP ${r.status}`);
    return { data: `data:image/jpeg;base64,${base64(await r.arrayBuffer())}`, at, radius };
  } catch (e) { console.warn('No satellite picture for the report.', e); return { data: null, at, radius }; }
}

const n0 = v => Math.round(v).toLocaleString('en-US');
const pct = (v, d = 1) => (v === null || !Number.isFinite(v) ? 'none' : `${(v * 100).toFixed(d)} %`.replace('-', '\u2212'));
const compass = d => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];

/** Drawing helpers over one jsPDF document; all lengths in millimetres. */
function pen(doc) {
  const p = {
    y: TOP,
    font(size, color = C.ink, bold = false) { doc.setFont('Plex', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color); return p; },
    text(t, x, y, o = {}) { doc.text(clean(t), x, y, o); return p; },
    lines(t, width) { return doc.splitTextToSize(clean(t), width); },
    /** Wrapped text at p.y; moves p.y below it. */
    para(t, x, width, size = 9.5, color = C.soft, bold = false, leading = 1.45) {
      p.font(size, color, bold);
      const rows = p.lines(t, width), step = size * 0.3528 * leading;
      rows.forEach((r, i) => doc.text(r, x, p.y + i * step));
      p.y += rows.length * step;
      return p;
    },
    rect(x, y, w, h, color, r = 0) { doc.setFillColor(color); if (r) doc.roundedRect(x, y, w, h, r, r, 'F'); else doc.rect(x, y, w, h, 'F'); return p; },
    line(x1, y1, x2, y2, color = C.line, w = 0.2, dash = null) { doc.setDrawColor(color); doc.setLineWidth(w); doc.setLineDashPattern(dash || [], 0); doc.line(x1, y1, x2, y2); if (dash) doc.setLineDashPattern([], 0); return p; },
    path(points, color, w = 0.7) { doc.setDrawColor(color); doc.setLineWidth(w); doc.setLineJoin('round'); doc.lines(points.slice(1).map((q, i) => [q[0] - points[i][0], q[1] - points[i][1]]), points[0][0], points[0][1], [1, 1], 'S'); return p; },
    fill(points, color) { doc.setFillColor(color); doc.lines(points.slice(1).map((q, i) => [q[0] - points[i][0], q[1] - points[i][1]]), points[0][0], points[0][1], [1, 1], 'F', true); return p; },
    h2(t, note) {
      p.font(11.5, C.ink, true).text(t, M, p.y); p.y += 5;
      if (note) { p.y -= 0.4; p.para(note, M, CW, 8.5, C.soft); p.y += 1; }
      return p;
    },
  };
  return p;
}

function facts(p, items, columns = 4) {
  const w = CW / columns, rowH = 18;
  items.forEach((it, i) => {
    const x = M + (i % columns) * w, y = p.y + Math.floor(i / columns) * rowH;
    p.font(8, C.soft).text(it[0], x, y);
    p.font(14, it[3] || C.ink, true).text(it[1], x, y + 6.4);
    if (it[2]) p.font(7.5, C.faint).text(it[2], x, y + 10.6);
  });
  p.y += Math.ceil(items.length / columns) * rowH;
}

/** AI text block. Says whether the AI or the calculator wrote it. */
function aiBlock(p, doc, d) {
  if (!d) return;
  const inner = CW - 14, measure = (t, size, bold, width = inner - 5) => { p.font(size, C.ink, bold); return p.lines(t, width).length * size * 0.3528 * 1.45; };
  const h = 14 + measure(d.headline, 12, true, inner) + d.points.reduce((s, t) => s + measure(t, 9.2) + 1.3, 0) + measure(d.action, 9.2, true, inner - 11) + 3.5;
  if (p.y + h > H - 18) { doc.addPage(); p.y = TOP; }
  const top = p.y;
  p.rect(M, top, CW, h, C.aiSoft, 2.5);
  p.font(8, C.ai, true).text(d.source === 'ai' ? 'AI assessment' : 'Assessment', M + 7, top + 7.5);
  p.font(7.5, C.soft).text(d.source === 'ai' ? 'Written by AI, every number checked against the calculations' : 'Calculated text (the AI was not available)', M + CW - 7, top + 7.5, { align: 'right' });
  p.y = top + 14.5;
  p.para(d.headline, M + 7, inner, 12, C.ink, true);
  p.y += 0.8;
  for (const t of d.points) { doc.setFillColor(C.ai); doc.circle(M + 8, p.y - 1.1, 0.6, 'F'); p.para(t, M + 11.5, inner - 5, 9.2, C.ink); p.y += 1.3; }
  p.y += 1;
  p.font(9.2, C.ai, true).text('Next:', M + 7, p.y);
  p.para(d.action, M + 17, inner - 11, 9.2, C.ink, true);
  p.y = top + h + 9;
}

function table(p, columns, rows, { newPage, size = 8.6, rowH = 6.4, strong = () => false } = {}) {
  const head = () => {
    p.font(7.8, C.soft, true);
    columns.forEach(c => p.text(c.name, c.right ? c.x + c.w : c.x, p.y, { align: c.right ? 'right' : 'left' }));
    p.y += 2.2; p.line(M, p.y, M + CW, p.y, C.soft, 0.25); p.y += 4.4;
  };
  head();
  rows.forEach((r, ri) => {
    p.font(size, C.ink, strong(r, ri));
    const cells = r.map((v, i) => p.lines(v, columns[i].w)), h = Math.max(...cells.map(c => c.length)) * size * 0.3528 * 1.35 + rowH - size * 0.3528 * 1.35;
    if (newPage && p.y + h > BOTTOM) { newPage(); head(); }
    p.font(size, C.ink, strong(r, ri));
    cells.forEach((c, i) => c.forEach((l, li) => p.text(l, columns[i].right ? columns[i].x + columns[i].w : columns[i].x, p.y + li * size * 0.3528 * 1.35, { align: columns[i].right ? 'right' : 'left' })));
    p.y += h - 2.2; p.line(M, p.y - 1.6, M + CW, p.y - 1.6); p.y += 2.2;
  });
}

function bars(p, data, { h = 52, unit, ref, x = M, w = CW, color = C.teal, digits = 0, values = true }) {
  const top = p.y + 5, L = 12, max = Math.max(...data.map(d => d.value), ref?.value ?? 0) * 1.14 || 1, base = top + h, slot = (w - L) / data.length, bw = Math.min(11, slot * 0.64), y = v => base - v / max * h;
  p.font(7.4, C.soft).text(unit, x, p.y);
  ticks(0, max, 4).forEach(v => { p.line(x + L, y(v), x + w, y(v), v ? C.line : C.soft, 0.2); p.font(7.2, C.soft).text(v.toLocaleString('en-US'), x + L - 2, y(v) + 1, { align: 'right' }); });
  data.forEach((d, i) => {
    const cx = x + L + slot * (i + 0.5);
    p.rect(cx - bw / 2, y(d.value), bw, Math.max(0.3, base - y(d.value)), d.color || color, Math.min(0.9, (base - y(d.value)) / 2));
    // With an average line the labels go inside the bars, so the line never crosses them
    if (values) p.font(7.2, ref && d.dark ? C.white : C.ink).text(d.value.toFixed(digits), cx, ref ? base - 2.6 : y(d.value) - 1.4, { align: 'center' });
    p.font(7.4, C.soft).text(d.name, cx, base + 4.2, { align: 'center' });
  });
  if (ref) { p.line(x + L, y(ref.value), x + w, y(ref.value), C.ink, 0.35, [1.4, 1]); }
  p.y = base + 10;
}

function ring(p, doc, score, cx, cy, r, track, ink) {
  const arc = (from, to, color, w) => { const pts = []; for (let i = 0; i <= 60; i++) { const a = (from + (to - from) * i / 60) * 2 * Math.PI; pts.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]); } doc.setLineCap('round'); p.path(pts, color, w); doc.setLineCap('butt'); };
  arc(0, 1, track, r * 0.17); if (score > 0) arc(0, score / 100, TONE(score), r * 0.17);
  p.font(r * 1.95, ink, true).text(String(score), cx, cy + r * 0.24, { align: 'center' });
}

function siteOverlay(p, doc, img, site, x, y, w, h, dot = 0.75) {
  const [cx, cy] = img.at(site.lat, site.lon);
  doc.setDrawColor('#3fd9c8'); doc.setLineWidth(0.6); doc.circle(x + cx * w, y + cy * h, img.radius * w, 'S');
  doc.setDrawColor(C.navy); doc.setLineWidth(0.2);
  site.turbines.forEach(t => { const [tx, ty] = img.at(t.lat, t.lon); if (tx < 0 || tx > 1 || ty < 0 || ty > 1) return; doc.setFillColor(t.outside ? '#f06a6a' : t.manual ? '#f2b350' : C.white); doc.circle(x + tx * w, y + ty * h, dot, 'FD'); });
}

function rose(p, doc, data, cx, cy, r) {
  const cols = ['#c5dedb', '#7dbfb7', '#2f9d91', '#0b5f57'], max = Math.max(...data.sectors.map(s => s.reduce((a, b) => a + b, 0))) || 1;
  [1 / 3, 2 / 3, 1].forEach(f => { doc.setDrawColor(C.line); doc.setLineWidth(0.2); doc.circle(cx, cy, r * f, 'S'); });
  p.font(6.8, C.faint).text(`${(max / data.total * 100).toFixed(0)} % of hours`, cx + r * 0.72, cy - r * 0.86);
  data.sectors.forEach((bands, i) => {
    let acc = 0;
    bands.forEach((n, j) => {
      if (!n) return;
      const r0 = acc / max * r, r1 = (acc += n) / max * r, a0 = (i * 22.5 - 9) * Math.PI / 180, a1 = (i * 22.5 + 9) * Math.PI / 180, pts = [];
      for (let s = 0; s <= 6; s++) { const a = a0 + (a1 - a0) * s / 6; pts.push([cx + r1 * Math.sin(a), cy - r1 * Math.cos(a)]); }
      for (let s = 6; s >= 0; s--) { const a = a0 + (a1 - a0) * s / 6; pts.push([cx + r0 * Math.sin(a), cy - r0 * Math.cos(a)]); }
      p.fill(pts, cols[j]);
    });
  });
  ['N', 'E', 'S', 'W'].forEach((l, i) => p.font(8.5, C.ink, true).text(l, cx + (r + 4) * Math.sin(i * Math.PI / 2), cy - (r + 4) * Math.cos(i * Math.PI / 2) + 1.2, { align: 'center' }));
  return cols;
}

function layoutPlan(p, doc, site, x, y, size) {
  const k = Math.cos(site.lat * Math.PI / 180) * 111320, pts = site.turbines.map(t => [(t.lon - site.lon) * k, (t.lat - site.lat) * 110540, t]);
  const reach = Math.max(site.radius, ...pts.map(q => Math.hypot(q[0], q[1]))) * 1.06, s = size / 2 / reach, cx = x + size / 2, cy = y + size / 2;
  doc.setFillColor(C.wash); doc.setDrawColor(C.teal); doc.setLineWidth(0.4); doc.circle(cx, cy, site.radius * s, 'FD');
  doc.setLineWidth(0.15); doc.setDrawColor(C.ink);
  pts.forEach(q => { doc.setFillColor(q[2].outside ? C.bad : q[2].manual ? '#f2b350' : C.teal); doc.circle(cx + q[0] * s, cy - q[1] * s, 0.95, 'FD'); });
  p.font(8.5, C.ink, true).text('N', cx, y - 0.5, { align: 'center' });
}

function heat(p, stats) {
  const L = 12, w = (CW - L) / 12, h = 6.6, all = stats.grid.map(g => g.speed), lo = Math.min(...all), hi = Math.max(...all);
  const mix = f => { const a = [238, 246, 245], b = [11, 110, 100]; return `#${a.map((v, i) => Math.round(v + (b[i] - v) * f).toString(16).padStart(2, '0')).join('')}`; };
  MONTHS.forEach((m, i) => p.font(7.4, C.soft).text(m, M + L + w * (i + 0.5), p.y, { align: 'center' }));
  p.y += 2;
  stats.years.forEach((yr, row) => {
    p.font(7.8, C.soft).text(String(yr.y), M, p.y + row * h + 4.4);
    stats.grid.filter(g => g.y === yr.y).forEach(g => { const f = (g.speed - lo) / (hi - lo || 1), x = M + L + w * g.m; p.rect(x + 0.3, p.y + row * h + 0.3, w - 0.6, h - 0.6, mix(f), 0.8); p.font(7.6, f > 0.55 ? C.white : C.ink).text(g.speed.toFixed(1), x + w / 2, p.y + row * h + 4.4, { align: 'center' }); });
  });
  p.y += stats.years.length * h + 8;
}

function cash(p, low, high, same) {
  const L = 14, h = 34, top = p.y + 5, w = CW - L - 28, n = low.length - 1, all = [...low, ...high, 0], min = Math.min(...all), max = Math.max(...all), pad = (max - min) * 0.07 || 1;
  const x = i => M + L + i / n * w, y = v => top + (max + pad - v) / (max - min + 2 * pad) * h;
  p.font(7.4, C.soft).text('Total cash over the project life, billion BDT', M, p.y);
  ticks(min - pad, max + pad, 4).forEach(v => { p.line(M + L, y(v), M + L + w, y(v), v ? C.line : C.soft, v ? 0.2 : 0.35); p.font(7.2, C.soft).text((v / 1e9).toFixed(max - min < 4e9 ? 1 : 0).replace('-', '\u2212'), M + L - 2, y(v) + 1, { align: 'right' }); });
  if (!same) p.path(high.map((v, i) => [x(i), y(v)]), C.ai, 0.8);
  p.path(low.map((v, i) => [x(i), y(v)]), C.low, 0.8);
  let yl = y(low[n]) + 1, yh = y(high[n]) + 1;
  if (Math.abs(yl - yh) < 5) { yh -= 2.5; yl += 2.5; }
  p.font(7.8, C.low, true).text(same ? 'Example' : 'Conservative', M + L + w + 2, yl);
  if (!same) p.font(7.8, C.ai, true).text('AI upper range', M + L + w + 2, yh);
  [0, Math.round(n / 2), n].forEach(i => p.font(7.4, C.soft).text(i ? `Year ${i}` : 'Build', x(i), top + h + 4.5, { align: 'center' }));
  p.y = top + h + 12;
}

function tornado(p, rows, base) {
  const mid = M + 100, half = 66, reach = Math.max(...rows.flatMap(r => [Math.abs(r.low - base), Math.abs(r.high - base)])) || 1;
  p.font(7.4, C.soft).text('20 % worse', mid - 2, p.y, { align: 'right' }).text('20 % better', mid + 2, p.y); p.y += 2.5;
  rows.forEach(r => {
    p.font(8.6, C.ink).text(r.key, M, p.y + 4);
    const a = (base - r.low) / reach * half, b = (r.high - base) / reach * half;
    p.rect(mid - 0.3 - a, p.y + 0.8, Math.max(0.3, a), 4.2, C.bad); p.rect(mid + 0.3, p.y + 0.8, Math.max(0.3, b), 4.2, C.teal);
    p.y += 6.2;
  });
  p.y += 5;
}

/** Build the document; returns a PDF Blob. */
export async function buildPdf(d, onStep = () => {}) {
  onStep('Loading the template');
  const [JsPDF, [regular, bold], cover, near] = await Promise.all([loadLibrary(), loadFonts(), satellite(d.site, W / 172, 1.7), satellite(d.site, CW / 78, 1.25)]);
  onStep('Drawing the pages');
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('p400.ttf', regular); doc.addFont('p400.ttf', 'Plex', 'normal');
  doc.addFileToVFS('p600.ttf', bold); doc.addFont('p600.ttf', 'Plex', 'bold');
  const p = pen(doc), { site, model, stats, energy, score, insight } = d;
  const coords = `${Math.abs(site.lat).toFixed(4)}°${site.lat < 0 ? 'S' : 'N'}, ${Math.abs(site.lon).toFixed(4)}°${site.lon < 0 ? 'W' : 'E'}`;
  const name = clean(site.name) || `Site at ${coords}`;
  const date = d.made.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  doc.setProperties({ title: `Wind site assessment: ${name}`, subject: DISCLAIMER, creator: 'AEOLUS' });
  const page = title => { doc.addPage(); p.y = TOP; if (title) { p.font(20, C.ink, true).text(title, M, p.y + 3); p.y += 13; } };
  const missing = what => p.para(what, M, CW, 9.5, C.soft) && (p.y += 6);

  /* cover */
  p.rect(0, 0, W, H, C.navy);
  const ph = 172;
  if (cover.data) doc.addImage(cover.data, 'JPEG', 0, 0, W, ph);
  siteOverlay(p, doc, cover, site, 0, 0, W, ph, 0.9);
  p.rect(0, ph, W, H - ph, C.navy);
  p.rect(M, 14, 31, 9, C.navy, 1.5).font(11, C.white, true).text('AEOLUS', M + 15.5, 20, { align: 'center' });
  p.y = ph + 18;
  p.font(10.5, '#5fd3c6', true).text('Wind farm site assessment', M, p.y); p.y += 12;
  p.font(28, C.white, true);
  p.lines(name, score ? 128 : CW).slice(0, 2).forEach(l => { p.text(l, M, p.y); p.y += 11.5; });
  p.font(10.5, '#a9bac6').text(coords, M, p.y); p.y += 16;
  [['Capacity', `${d.capacityMW.toFixed(1)} MW`], ['Turbines', `${site.turbines.length} x ${(model.rated / 1000).toFixed(1)} MW`], ['Report date', date]].forEach((f, i) => { p.font(8, '#8fa2af').text(f[0], M + i * 46, p.y); p.font(12, C.white, true).text(f[1], M + i * 46, p.y + 6); });
  if (score) { ring(p, doc, score.score, W - M - 17, ph + 31, 15, '#26394a', C.white); p.font(8.5, '#a9bac6').text('Site score of 100', W - M - 17, ph + 54, { align: 'center' }); }
  p.font(7.8, '#8fa2af').text(DISCLAIMER, M, H - 13);
  if (cover.data) p.font(6.5, '#8fa2af').text('Imagery: Esri, Maxar, Earthstar Geographics', M, H - 8.5);

  /* summary */
  page('Executive summary');
  if (insight.overview) aiBlock(p, doc, insight.overview);
  else { p.para(d.signedIn ? 'The AI assessment could not be loaded when this report was made.' : 'This report was made without signing in. Sign in and open a saved site to add the AI assessment, the site score and the calculated energy.', M, CW, 9.8); p.y += 7; }
  const cf = mwh => mwh / (d.capacityMW * 8760);
  const a = d.inputs || DEFAULTS, own = !!energy, lowE = energy?.physics_aep_mwh ?? stats?.mean ?? null, highE = energy?.corrected_aep_mwh ?? lowE;
  const low = lowE === null ? null : evaluate(lowE, d.capacityMW, a), high = low && evaluate(highE, d.capacityMW, a);
  const speed = energy?.mean_ws_ms ?? stats?.speed ?? null;
  facts(p, [
    ['Mean wind at hub', speed === null ? 'n/a' : `${speed.toFixed(1)} m/s`, `${model.H} m above ground`],
    [own ? 'Energy, conservative' : 'Energy, gross', lowE === null ? 'n/a' : `${n0(lowE / 1000)} GWh`, own ? 'a year' : 'a year, before losses'],
    ['Energy, AI upper range', own ? `${n0(highE / 1000)} GWh` : 'n/a', own ? 'a year, a scenario' : 'sign in to calculate', C.ai],
    ['Capacity factor', lowE === null ? 'n/a' : pct(cf(lowE)), own ? `up to ${pct(cf(highE))}` : 'gross'],
    ['Cost of energy', low?.lcoe ? low.lcoe.toFixed(1) : 'n/a', 'BDT per kWh'],
    ['Project value (NPV)', low ? bdt(low.npv) : 'n/a', own && high ? `up to ${bdt(high.npv)}` : 'example inputs', low ? (low.npv < 0 ? C.bad : C.good) : C.ink],
    ['Best wind year', stats ? String(stats.best.y) : 'n/a', stats ? `${n0(stats.best.mwh / 1000)} GWh` : ''],
    ['Weakest wind year', stats ? String(stats.worst.y) : 'n/a', stats ? `${n0(stats.worst.mwh / 1000)} GWh` : ''],
  ]);
  p.y += 5;
  if (score) {
    p.h2('What the site score is made of');
    p.y += 1;
    score.parts.forEach(s => {
      p.font(9, C.ink).text(s.label, M, p.y + 1);
      p.rect(M + 38, p.y - 1.6, 42, 2.8, C.line, 1.4);
      if (s.score !== null) { if (s.score > 3) p.rect(M + 38, p.y - 1.6, 42 * s.score / 100, 2.8, TONE(s.score), 1.4); p.font(9, C.ink, true).text(String(s.score), M + 89, p.y + 1, { align: 'right' }); }
      const keep = p.y; p.y += 1; p.para(s.detail, M + 94, CW - 94, 8, C.soft, false, 1.35); p.y = Math.max(p.y, keep + 6) + 2.4;
    });
    score.cautions.forEach(c => { p.y += 1; p.para(`Caution: ${c}`, M, CW, 9, C.warn, true); });
  }

  /* site and wind */
  page('Site & wind resource');
  if (near.data) { doc.addImage(near.data, 'JPEG', M, p.y, CW, 78); siteOverlay(p, doc, near, site, M, p.y, CW, 78, 0.8); p.y += 82; p.font(7, C.faint).text('Site boundary and turbine positions. Imagery: Esri, Maxar, Earthstar Geographics', M, p.y); p.y += 9; }
  const mean12 = d.months.length ? d.months.reduce((s, m) => s + m.speed * m.hours, 0) / d.months.reduce((s, m) => s + m.hours, 0) : null;
  facts(p, [
    ['Location', coords.split(', ')[0], coords.split(', ')[1]], ['Site radius', `${(site.radius / 1000).toFixed(1)} km`, `${(Math.PI * (site.radius / 1000) ** 2).toFixed(1)} km²`],
    ['Last 12 months', mean12 === null ? 'n/a' : `${mean12.toFixed(1)} m/s`, 'mean at hub height'], ['Ten-year mean', stats ? `${stats.speed.toFixed(1)} m/s` : 'n/a', 'ERA5, hub height'],
  ]);
  p.y += 3;
  if (d.months.length) {
    p.h2('Wind in the last 12 months', 'Average wind speed at hub height in each month.');
    p.y += 2;
    bars(p, d.months.map(m => ({ name: MONTHS[Number(m.key.slice(5)) - 1], value: m.speed })), { unit: 'm/s', digits: 1, h: 48 });
  } else missing('The wind history of the last 12 months could not be loaded when this report was made.');

  /* direction */
  page('Wind direction analysis');
  if (d.rose) {
    const cy = p.y + 38, cols = rose(p, doc, d.rose, M + 46, cy, 34), order = d.rose.sectors.map((s, i) => [i, s.reduce((x, y) => x + y, 0) / d.rose.total]).sort((x, y) => y[1] - x[1]);
    const x = M + 116; let y = p.y + 8;
    p.font(11.5, C.ink, true).text('Where the wind comes from', x, y); y += 8;
    order.slice(0, 4).forEach(([i, f]) => { p.font(9.2, C.ink, true).text(compass(i * 22.5), x, y); p.rect(x + 13, y - 2.6, 34 * f / order[0][1], 3, C.teal, 1); p.font(9.2, C.soft).text(`${(f * 100).toFixed(0)} %`, x + 50, y); y += 6.4; });
    y += 5; p.font(8.5, C.soft).text('Wind speed at hub height', x, y); y += 6;
    ['below 4 m/s', '4 to 8 m/s', '8 to 12 m/s', '12 m/s and more'].forEach((l, i) => { p.rect(x, y - 2.7, 4, 3.4, cols[i], 0.6); p.font(8.6, C.ink).text(l, x + 6.5, y); y += 5.6; });
    p.y = cy + 46;
  } else missing('Wind direction data could not be loaded when this report was made.');
  aiBlock(p, doc, insight.wind);
  if (d.months.length) table(p, [{ name: 'Month', x: M, w: 40 }, { name: 'Mean wind', x: M + 45, w: 25, right: true }, { name: 'Main direction', x: M + 85, w: 30, right: true }, { name: 'Gross capacity factor', x: M + 135, w: 39, right: true }], d.months.map(m => [`${MONTHS[Number(m.key.slice(5)) - 1]} ${m.key.slice(0, 4)}`, `${m.speed.toFixed(1)} m/s`, `${Math.round(m.direction)}° ${compass(m.direction)}`, pct(m.cf)]), { newPage: () => page(), rowH: 5.3, size: 8.2 });

  /* turbines */
  page('Turbine selection & layout');
  const top = p.y; layoutPlan(p, doc, site, M, top + 3, 84);
  p.y = top + 5;
  const D = d.layout, two = [['Turbine', model.name], ['Rotor diameter', `${model.D} m`], ['Hub height', `${model.H} m`], ['Starts / full power / stops', `${model.vin} / ${model.vr} / ${model.vout} m/s`], ['Installed capacity', `${d.capacityMW.toFixed(1)} MW`], ['Closest turbines', Number.isFinite(D.minNN_D) ? `${n0(D.minNN_D * model.D)} m (${D.minNN_D.toFixed(1)} rotors)` : 'n/a'], ['Average spacing', Number.isFinite(D.meanNN_D) ? `${n0(D.meanNN_D * model.D)} m` : 'n/a'], ['Outside the boundary', String(site.turbines.filter(t => t.outside).length)]];
  two.forEach(r => { p.font(9, C.soft).text(r[0], M + 94, p.y); p.font(9, C.ink, true).text(r[1], M + CW, p.y, { align: 'right' }); p.line(M + 94, p.y + 2.6, M + CW, p.y + 2.6); p.y += 9; });
  p.y = top + 98;
  aiBlock(p, doc, insight.layout);
  const better = (d.options?.options || []).filter(o => (o.physicsAepChangePct ?? 0) > 0.5).slice(0, 5);
  if (better.length) {
    p.h2('Better versions found by the AI copilot', 'Conservative energy compared with the current design, same number of turbines.');
    p.y += 3;
    table(p, [{ name: 'Change', x: M, w: 104 }, { name: 'Energy a year', x: M + 108, w: 32, right: true }, { name: 'Difference', x: M + 144, w: 30, right: true }], better.map(o => [plainLabel(o.label), `${n0(o.metrics.physicsAepMwh / 1000)} GWh`, `+${Math.round(o.physicsAepChangePct)} %`]));
  }

  /* ten years */
  page('10-year AEP analysis');
  if (stats) {
    p.para(stats.ownEnergy ? 'The conservative yearly energy of this site, moved up and down with the real wind of each of the last ten years.' : 'Gross energy of these turbines in the real wind of each of the last ten years, before any losses.', M, CW, 9.5); p.y += 6;
    facts(p, [['Average year (P50)', `${n0(stats.mean / 1000)} GWh`, 'half of all years are better'], ['Weak year (P90)', `${n0(stats.p90 / 1000)} GWh`, 'nine in ten years are better'], ['Year-to-year spread', `± ${pct(stats.variation)}`, 'standard deviation'], ['Best to weakest', `${stats.best.y} / ${stats.worst.y}`, `${n0(stats.best.mwh / 1000)} and ${n0(stats.worst.mwh / 1000)} GWh`]]);
    p.y += 3;
    bars(p, stats.years.map(r => ({ name: String(r.y), value: r.mwh / 1000, color: r.y === stats.best.y ? C.teal : r.y === stats.worst.y ? C.warn : C.tealSoft, dark: r.y === stats.best.y || r.y === stats.worst.y })), { unit: 'GWh a year', ref: { value: stats.mean / 1000 }, h: 62, digits: stats.mean < 5e4 ? 1 : 0 });
    p.font(7.6, C.soft).text('Dark green: best year. Orange: weakest year. Dashed line: ten-year average.', M, p.y - 2); p.y += 7;
    aiBlock(p, doc, insight.yield);
    p.para('P50 and P90 here cover only the change in wind from year to year. A bankable P90 also includes measurement, wake, loss and model uncertainty, and is lower.', M, CW, 8.5, C.soft);
  } else { missing('The ten-year wind record could not be loaded when this report was made. Open the 10-year energy page of the report and try again.'); aiBlock(p, doc, insight.yield); }

  /* seasons */
  if (stats) {
    page('Seasons & climate');
    facts(p, [['Monsoon share of energy', pct(stats.monsoonShare, 0), 'June to September'], ['Windiest month', [...stats.season].sort((x, y) => y.speed - x.speed)[0].name, `${Math.max(...stats.season.map(s => s.speed)).toFixed(1)} m/s`], ['Calmest month', [...stats.season].sort((x, y) => x.speed - y.speed)[0].name, `${Math.min(...stats.season.map(s => s.speed)).toFixed(1)} m/s`], ['Strongest hour', `${stats.maxHour.toFixed(0)} m/s`, 'hourly mean, ten years']]);
    p.y += 3; p.h2('Energy through the year', 'Average share of each month in a year of energy.'); p.y += 2;
    bars(p, stats.season.map((s, i) => ({ name: s.name, value: s.share * 100, color: i >= 5 && i <= 8 ? C.teal : C.tealSoft })), { unit: '% of yearly energy (dark: monsoon)', digits: 0, h: 46 });
    p.y += 3; p.h2('Every month of ten years', 'Average wind at hub height in m/s. Darker is windier.'); p.y += 4;
    heat(p, stats);
    p.para(`Wind changed by ${stats.trendPerDecade >= 0 ? '+' : '\u2212'}${Math.abs(stats.trendPerDecade).toFixed(2)} m/s over the decade. Ten years are too short to separate a climate trend from normal variation. ERA5 smooths cyclones, so real gusts are far stronger than the strongest hour above.`, M, CW, 8.5);
  }

  /* economics */
  page('Economics');
  if (low) {
    const v = verdict(low.npv, high.npv), range = (x, y) => (own && x !== y ? `up to ${y}` : '');
    const tone = { good: C.good, weak: C.warn, poor: C.bad }[v.tone];
    p.rect(M, p.y - 2, 1.6, 12, tone); p.font(13, C.ink, true).text(own ? v.text : low.npv >= 0 ? 'Makes money on gross energy' : 'Loses money, even on gross energy', M + 6, p.y + 3); p.font(8.8, C.soft).text('With the example costs and prices at the bottom of this page.', M + 6, p.y + 8.4); p.y += 20;
    const yrs = x => (x === null ? 'never' : `${x.toFixed(1)} years`);
    facts(p, [['Project value (NPV)', bdt(low.npv), range(bdt(low.npv), bdt(high.npv)), low.npv < 0 ? C.bad : C.good], ['Cost of energy', low.lcoe.toFixed(1), own ? `BDT/kWh, down to ${high.lcoe.toFixed(1)}` : 'BDT/kWh'], ['Yearly return (IRR)', pct(low.irr), range(pct(low.irr), pct(high.irr))], ['Pays back in', yrs(low.payback), own ? `AI upper range: ${yrs(high.payback)}` : '']]);
    p.y += 2; cash(p, low.cumulative, high.cumulative, !own);
    p.h2('What matters most', 'Change in project value when one input moves by 20 %.'); p.y += 3; tornado(p, sensitivity(lowE, d.capacityMW, a), low.npv);
    const e = breakEven(lowE, d.capacityMW, a);
    p.para(`To break even on ${own ? 'the conservative' : 'this'} energy, change one of these: a price of ${e.tariff.toFixed(1)} BDT/kWh${e.capex ? `, or a build cost of ${e.capex.toFixed(0)} million BDT/MW` : ''}${e.energy ? `, or a capacity factor of ${pct(cf(e.energy))}` : ''}.`, M, CW, 9.5, C.ink); p.y += 3;
    p.para(`Inputs: price ${a.tariff} BDT/kWh, build cost ${a.capex} million BDT/MW, running cost ${a.opex} million BDT/MW a year, discount rate ${a.discount} %, ${a.life} years, output falling ${a.degradation} % a year. Example values, not Bangladesh market data. Tax, debt and inflation are left out.`, M, CW, 8.3);
    if (insight.finance) { p.y += 5; aiBlock(p, doc, insight.finance); }
  } else missing('No energy figure was available, so the economics could not be calculated.');

  /* limits */
  page('Limitations & recommended next steps');
  p.para('This report helps to compare places and decide where to look closer. It cannot support an investment decision.', M, CW, 9.8); p.y += 7;
  table(p, [{ name: 'Not covered', x: M, w: 48 }, { name: 'Why it matters', x: M + 52, w: 56 }, { name: 'What closes the gap', x: M + 112, w: 62 }], [
    ['Measured wind', 'All wind here is modelled. Real wind at hub height can differ clearly.', 'At least 12 months of mast or lidar measurements'],
    ['Exact turbines', 'Generic power curves, no supplier data.', 'Supplier curves and a site suitability check'],
    ['Seabed or ground', 'Depth is a map value; soil is unknown.', 'Survey and soil investigation'],
    ['Cyclone loads', 'Only the storm history nearby is counted.', 'Extreme wind and wave study'],
    ['Grid and cable', 'Connection, distance and capacity are not priced.', 'Grid connection study'],
    ['Permits, people, nature', 'Land rights, shipping, fishing and wildlife are not checked.', 'Environmental and social assessment'],
  ], { rowH: 7 });
  p.y += 8; p.h2('Recommended next steps'); p.y += 2;
  [insight.overview?.action, insight.layout?.action, 'Measure the wind for at least a year and compare it with this report.', 'Ask turbine suppliers for real power curves and prices.', 'Check grid connection, cyclone loads, seabed and permits before any spending decision.'].filter(Boolean).forEach((t, i) => { p.font(9.5, C.teal, true).text(String(i + 1), M, p.y); p.para(t, M + 7, CW - 7, 9.5, C.ink); p.y += 2.6; });

  /* method */
  page('Method & data');
  [['Long-term wind and energy', own ? 'The conservative energy comes from the AEOLUS wind model (Global Wind Atlas climate, generic power curves). The AI upper range applies a correction learned from operating wind farms abroad; it is a scenario, not a prediction for Bangladesh.' : 'Made without signing in, so the calculated site energy is not included. Energy is gross output from ERA5 wind.'],
    ['Ten-year record', 'ERA5 reanalysis (Copernicus / ECMWF) through Open-Meteo: hourly wind at 100 m for ten complete calendar years, moved to hub height with a power law (exponent 0.143).'],
    ['Last 12 months', 'Open-Meteo historical wind at 100 m, hourly. It uses a newer weather model than the ten-year record, so the two averages can differ.'],
    ['Site score', 'A weighted average: wind 35, economics 30, sea depth 10, distance to coast 10, cyclone history 10, turbine spacing 5. Parts without data are left out. It ranks places for a first look only.'],
    ['Economics', 'Yearly cash flow over the project life. NPV discounts it, IRR is the rate that brings NPV to zero, cost of energy is discounted cost divided by discounted energy.'],
    ['AI text', 'The AI receives only the calculated figures and explains them. Text with a number that is not in the calculations is rejected and replaced.'],
  ].forEach(([h, t]) => { p.font(10.5, C.ink, true).text(h, M, p.y); p.y += 5; p.para(t, M, CW, 9.2); p.y += 5; });

  if (site.turbines.length) {
    p.y += 3; if (p.y > BOTTOM - 50) page();
    p.h2('Turbine coordinates', 'WGS84, degrees.'); p.y += 3;
    const cell = CW / 3;
    const head = () => { for (let i = 0; i < 3; i++) { p.font(7.8, C.soft, true).text('Turbine', M + i * cell, p.y).text('Latitude, longitude', M + i * cell + 16, p.y); } p.y += 2; p.line(M, p.y, M + CW, p.y, C.soft, 0.25); p.y += 4.4; };
    head();
    for (let i = 0; i < site.turbines.length; i += 3) {
      if (p.y > BOTTOM) { page(); head(); }
      site.turbines.slice(i, i + 3).forEach((t, j) => { p.font(8.2, C.ink, true).text(t.id, M + j * cell, p.y); p.font(8.2, C.soft).text(`${t.lat.toFixed(5)}, ${t.lon.toFixed(5)}`, M + j * cell + 16, p.y); });
      p.y += 5.2;
    }
  }

  const total = doc.getNumberOfPages();
  for (let i = 2; i <= total; i++) {
    doc.setPage(i);
    p.font(8, C.teal, true).text('AEOLUS', M, 14); p.font(8, C.soft).text(name.slice(0, 60), W - M, 14, { align: 'right' }); p.line(M, 17.5, W - M, 17.5);
    p.line(M, H - 15, W - M, H - 15); p.font(7.2, C.soft).text(DISCLAIMER, M, H - 10.5); p.text(`${i} / ${total}`, W - M, H - 10.5, { align: 'right' });
  }
  return doc.output('blob');
}
