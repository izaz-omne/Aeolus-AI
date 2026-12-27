/**
 * Makes the saved copy that /docs and the Grid Planner show when the server is away.
 *   node tools/save-copy.mjs                                  from this computer (http://localhost:8000)
 *   node tools/save-copy.mjs https://aeolus-planner-api.onrender.com
 * Run it after the text of /docs was published. The code is public, so the team and its photos are left out,
 * and nothing is written if a name or an e-mail address is still inside.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { firstPlant } from '../js/docs/plant.js';
import { savedKey } from '../js/docs/saved.js';

const base = `${(process.argv[2] || 'http://localhost:8000').replace(/\/+$/, '')}/api/v1`;
const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'saved');
const ask = async (method, at, body) => {
  const r = await fetch(base + at, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${at}: ${r.status}`);
  return r.json();
};

const page = await ask('GET', '/showcase'), assumptions = await ask('GET', '/demand/assumptions');
const people = (page.doc.team || []).flatMap(p => [p.name, p.email, ...String(p.name || '').split(/\s+/).filter(w => w.length > 4)]).concat(page.doc.teamName).filter(Boolean);
page.doc.team = []; page.doc.teamName = ''; page.photos = {}; page.changelog = [];
page.savedCopy = true;

const days = await ask('GET', '/demand/days');
// The planner starts with 1,000 MW on the slide, and with the sample sites (231 MW) in its own window,
// where it also tries 300, 600 and 1,000 MW of new farms.
const plan = (day, windMw) => ({ day, windMw, maxAddedMw: 900, blockedHours: [], careful: false, ...Object.fromEntries(assumptions.loads.map(l => [l.key, l.mw])) });
const wanted = [
  ['GET', '/demand/backtest'], ['GET', '/demand/wind-backtest'], ['GET', '/demand/sealed'], ['GET', '/demand/months'], ['GET', '/site-design/atlas'],
  ...days.suggested.flatMap(d => [1000, 231, 531, 831, 1231].map(mw => ['POST', '/demand/plan', plan(d.day, mw)])),
];
const out = [['GET', '/showcase', undefined, page], ['GET', '/demand/assumptions', undefined, assumptions], ['GET', '/demand/days', undefined, days]];
for (const [method, at, body] of wanted) out.push([method, at, body, await ask(method, at, body)]);

for (const priority of ['balanced', 'energy', 'near_shore', 'shallow', 'fewer_cyclones']) {
  const search = { targetMw: 100, priority }, found = await ask('POST', '/site-design/try', search);
  out.push(['POST', '/site-design/try', search, found]);
  for (const q of found.places) {
    const plant = { ...firstPlant(page.live).ask, model: q.turbineId, count: q.turbines, lat: q.lat, lon: q.lon };
    if (!out.some(([, at, body]) => at === '/site-design/plant' && savedKey('', '', body) === savedKey('', '', plant))) out.push(['POST', '/site-design/plant', plant, await ask('POST', '/site-design/plant', plant)]);
  }
}

const files = {}, texts = {}, answers = [];
for (const [method, at, body, value] of out) {
  if (method === 'POST') { files[savedKey(method, at, body)] = `answers.json#${answers.push(value) - 1}`; continue; }
  const name = `${at.slice(1).replaceAll('/', '-')}.json`;
  files[savedKey(method, at, body)] = name; texts[name] = JSON.stringify(value);
}
texts['answers.json'] = JSON.stringify(answers);
texts['index.json'] = JSON.stringify({ savedAt: new Date().toISOString(), version: page.version, files }, null, 1);
const all = Object.values(texts).join('\n');
const found = people.filter(w => all.includes(w)), mails = all.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) || [];
if (found.length || mails.length) throw new Error(`Nothing written: ${found.length} names and ${mails.length} e-mail addresses are still in the copy.`);
fs.mkdirSync(folder, { recursive: true });
for (const [name, text] of Object.entries(texts)) fs.writeFileSync(path.join(folder, name), text);
console.log(`Version ${page.version}: ${Object.keys(texts).length} files, ${Math.round(all.length / 1024)} KB`);
