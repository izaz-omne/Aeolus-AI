/**
 * Data behind the report: ten complete years of hourly ERA5 wind (one consistent source, so years
 * can be compared), kept as small monthly histograms, plus everything the server knows of the site.
 */

import { Api } from '../api.js';
import { getInsight, getOptions, getScore, getYield, remoteId, whenSaved } from './ai-core.js';

export const YEARS = 10;
const BIN = 0.5; // m/s
const BINS = 100;
const HOURS_PER_YEAR = 8760;
const Z90 = 1.2816; // one-sided 90 % of a normal distribution

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The last ten complete calendar years; the newest year needs a week to arrive in the archive. */
export function lastYears(now = new Date()) {
  const last = new Date(now.getTime() - 8 * 86400000).getUTCFullYear() - 1;
  return Array.from({ length: YEARS }, (_, i) => last - YEARS + 1 + i);
}

/** Hourly speeds -> per month {y, m, n, sum, hist, max}. */
export function toMonths(times, speeds) {
  const out = new Map();
  for (let i = 0; i < times.length; i++) {
    const v = speeds[i];
    if (!Number.isFinite(v)) continue;
    const d = new Date(times[i] * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth(), key = y * 12 + m;
    let rec = out.get(key);
    if (!rec) out.set(key, rec = { y, m, n: 0, sum: 0, max: 0, hist: new Array(BINS).fill(0) });
    rec.n++; rec.sum += v; rec.max = Math.max(rec.max, v);
    rec.hist[Math.min(BINS - 1, Math.floor(v / BIN))]++;
  }
  return [...out.values()].sort((a, b) => a.y - b.y || a.m - b.m);
}

/**
 * Year-by-year and month-by-month energy of one turbine class at hub height.
 * `baseMwh` is the site's own conservative yearly energy: the ten years then show how that figure
 * moves with good and bad wind years. Without it the gross ERA5 energy is used.
 */
export function longTermStats(months, { powerKW, model, shear, capacityMW, baseMwh = null }) {
  const k = (model.H / 100) ** shear;
  const power = Array.from({ length: BINS }, (_, i) => powerKW(model, (i + 0.5) * BIN * k) / model.rated);
  const withCf = months.map(r => ({ ...r, cfHours: r.hist.reduce((s, c, i) => s + c * power[i], 0) }));
  const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0);
  const cfOf = rows => { const n = sum(rows, r => r.n); return n ? sum(rows, r => r.cfHours) / n : 0; };
  const speedOf = rows => { const n = sum(rows, r => r.n); return n ? sum(rows, r => r.sum) / n * k : 0; };
  const meanCf = cfOf(withCf);
  const base = baseMwh ?? meanCf * capacityMW * HOURS_PER_YEAR;
  const years = [...new Set(withCf.map(r => r.y))].map(y => {
    const rows = withCf.filter(r => r.y === y), cf = cfOf(rows);
    return { y, speed: speedOf(rows), cf, mwh: meanCf ? base * cf / meanCf : 0 };
  });
  const mean = years.reduce((s, r) => s + r.mwh, 0) / years.length;
  const sd = years.length > 1 ? Math.sqrt(years.reduce((s, r) => s + (r.mwh - mean) ** 2, 0) / (years.length - 1)) : 0;
  const allCf = sum(withCf, r => r.cfHours) || 1;
  const season = MONTHS.map((name, m) => {
    const rows = withCf.filter(r => r.m === m), share = sum(rows, r => r.cfHours) / allCf;
    return { name, speed: speedOf(rows), share, mwh: base * share };
  });
  const order = [...years].sort((a, b) => a.mwh - b.mwh);
  const mx = years.reduce((s, r) => s + r.y, 0) / years.length, mv = years.reduce((s, r) => s + r.speed, 0) / years.length;
  const slope = years.reduce((s, r) => s + (r.y - mx) * (r.speed - mv), 0) / (years.reduce((s, r) => s + (r.y - mx) ** 2, 0) || 1);
  return {
    years, season, mean, sd, variation: mean ? sd / mean : 0, p90: mean - Z90 * sd, best: order.at(-1), worst: order[0],
    speed: speedOf(withCf), maxHour: Math.max(...withCf.map(r => r.max)) * k, trendPerDecade: slope * 10,
    monsoonShare: [5, 6, 7, 8].reduce((s, m) => s + season[m].share, 0),
    grid: withCf.map(r => ({ y: r.y, m: r.m, speed: r.sum / r.n * k })), ownEnergy: baseMwh !== null,
  };
}

/* ---- loading ---- */
const memory = new Map();
const storeKey = (lat, lon, years) => `aeolus.era5.v1.${lat.toFixed(2)},${lon.toFixed(2)},${years[0]}-${years.at(-1)}`;

function readSaved(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function save(key, months) {
  const text = JSON.stringify(months);
  try { localStorage.setItem(key, text); } catch {
    // Full: drop older wind records only, then try once more. Nothing else is touched.
    try {
      Object.keys(localStorage).filter(k => k.startsWith('aeolus.era5.')).forEach(k => localStorage.removeItem(k));
      localStorage.setItem(key, text);
    } catch { /* private mode: the page keeps it in memory */ }
  }
}

/** The free wind archive counts calls per minute; a refused call works again shortly after. */
const BUSY_WAIT = 20000;

async function loadYears(lat, lon, from, to, tries = 2, busy = 3) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${from}-01-01&end_date=${to}-12-31&hourly=wind_speed_100m&models=era5&wind_speed_unit=ms&timezone=GMT&timeformat=unixtime`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
    if (r.status === 429 && busy > 0) {
      await new Promise(done => setTimeout(done, BUSY_WAIT));
      return loadYears(lat, lon, from, to, tries, busy - 1);
    }
    if (!r.ok) throw new Error(r.status === 429 ? 'the wind archive is busy, try again in a minute' : `HTTP ${r.status}`);
    const j = await r.json();
    return toMonths(j.hourly.time, j.hourly.wind_speed_100m);
  } catch (e) {
    if (tries > 1) return loadYears(lat, lon, from, to, tries - 1, 0);
    throw e.name === 'TimeoutError' ? new Error('the wind archive took too long') : e;
  }
}

/** Ten years of monthly wind for a place; `onProgress(0..1)`. */
export function loadLongTerm(site, onProgress) {
  const years = lastYears(), key = storeKey(site.lat, site.lon, years);
  let job = memory.get(key);
  if (!job) {
    job = { done: 0, listeners: new Set() };
    memory.set(key, job);
    const saved = readSaved(key);
    if (saved?.length === YEARS * 12) { job.done = 1; job.promise = Promise.resolve(saved); }
    else {
      const { lat, lon } = site, parts = [];
      for (let i = 0; i < YEARS; i += 2) parts.push(loadYears(lat, lon, years[i], years[i + 1]).then(v => { job.done += 2 / YEARS; job.listeners.forEach(f => f(job.done)); return v; }));
      job.promise = Promise.all(parts).then(list => {
        const months = list.flat();
        if (months.length !== YEARS * 12 || months.some(r => r.n < 600)) throw new Error('the wind archive has gaps for this place');
        save(key, months);
        return months;
      });
      job.promise.catch(() => memory.delete(key));
    }
  }
  if (onProgress) { job.listeners.add(onProgress); onProgress(job.done); }
  return job.promise;
}

const soft = p => p.catch(e => { console.error('Report part unavailable.', e); return null; });

/** Everything the PDF needs. A part that cannot be loaded is null and says so in the document. */
export async function collectReport(site, onStep = () => {}) {
  const lib = window.AEOLUS_REPORT, model = lib.models[site.model], capacityMW = window.app.capacityMW(site);
  await whenSaved(site);
  onStep('Reading ten years of wind');
  const year = lib.year(site);
  const [longMonths, energy, score, options] = await Promise.all([
    soft(loadLongTerm(site)), soft(getYield(site)), soft(getScore(site)), soft(getOptions(site)), soft(Promise.resolve(year.ready)),
  ]);
  onStep('Asking the AI for its assessment');
  const topics = ['overview', 'wind', 'layout', 'yield', 'finance'];
  const texts = await Promise.all(topics.map(t => soft(getInsight(site, t, t === 'finance' ? window.app.finance?.assumptions() : null))));
  const stats = longMonths && longTermStats(longMonths, { powerKW: lib.powerKW, model, shear: lib.shear, capacityMW, baseMwh: energy?.physics_aep_mwh ?? null });
  return {
    site: { name: site.name, lat: site.lat, lon: site.lon, radius: site.radius, turbines: site.turbines.map(t => ({ id: t.id, lat: t.lat, lon: t.lon, manual: !!t.manual, outside: !!t.outside })) },
    model, models: Object.values(lib.models), capacityMW, layout: lib.layoutStats(site), stats, energy, score, options,
    months: year.status === 'ok' ? lib.monthStats(site, year.months) : [], rose: year.status === 'ok' ? roseBins(year.months, (model.H / 100) ** lib.shear) : null,
    insight: Object.fromEntries(topics.map((t, i) => [t, texts[i]])), inputs: window.app.finance?.inputs(), signedIn: Api.signedIn && !!remoteId(site),
    made: new Date(),
  };
}

/** Hours of a year in 16 directions and four speed bands. */
export function roseBins(months, k) {
  const sectors = Array.from({ length: 16 }, () => [0, 0, 0, 0]);
  let total = 0;
  for (const r of months) r.d100.forEach((dir, i) => {
    const v = r.s100[i] * k;
    sectors[Math.round(dir / 22.5) % 16][v < 4 ? 0 : v < 8 ? 1 : v < 12 ? 2 : 3]++; total++;
  });
  return { sectors, total };
}
