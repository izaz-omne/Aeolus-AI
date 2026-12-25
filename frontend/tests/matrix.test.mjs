import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANSWER, ARCH, pairs, PARTS, VIEWS } from '../js/docs/arch.js';
import { ICONS, KINDS, LOOK, SAY } from '../js/docs/arch-look.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const doc = JSON.parse(read('../../backend/app/data/showcase_default.json'));
const plain = html => html.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').trim();
const rows = doc.sections.filter(s => s.id.startsWith('matrix-')).flatMap(s => [...s.body.matchAll(/<tr>(.*?)<\/tr>/gs)])
  .map(m => [...m[1].matchAll(/<td>(.*?)<\/td>/gs)].map(c => plain(c[1]))).filter(r => r.length === 4);
const low = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const points = rows.map(r => low(r[0]));

// Every point of the submission form, in the words of the form.
const FORM = `Project name|Elevator pitch|Public summary|Domain|Challenge|Problem statement|Solution description|Data lifecycle|Graph DB used|Vector DB used|Lakehouse / Warehouse
Multiple advanced scrapers / extractors|Advanced parsing|Data source types|Storage targets used|Formats handled|Visualization tools|Orchestration details|Streaming / real-time details
Privacy & compliance notes|Lineage / observability notes|Data quality measures|Data sources selected|Data source details|Acquisition methods|Acquisition details|Scrapers / crawlers used|MCP servers for data access
Parsers used|Formatters / converters|Data cleaning & enrichment|Schema validation|Storage details|Visualization details|Dashboards & reports|AI and analytics methods|AI details|Non-AI analytics|Insights delivery
Scheduling / triggers|Outbound APIs|Webhooks & exports|Embeddings / model serving|Open-source data stack|Cost & performance|Other data stack notes|Publish local environment to internet|Tunneling usage notes
LLMs / Models used|Prompt strategy|Prompt usage|Token optimization|RAG techniques used|Contextual RAG (Anthropic-style)|Variable / Semantic chunking|Combo: Contextual + Variable chunking|Graph RAG / Knowledge Graph
Frontend AI / visual builders|Workflow automation tools|n8n workflow automation|Local LLM runtimes|Ollama runtime|Local / open-weight models|Token-optimization tools selected|Agentic frameworks used
AI Development Lifecycle (AI-DLC) frameworks|AI-DLC process notes|Agent / orchestration notes|Fine-tuning / adaptation|Evaluation & quality measurement|Guardrails / safety / privacy|MCP servers we built|MCP servers we used
MCP transports used|LLM usage commentary|RAG architecture details|MCP clients / hosts|MCP reuse / architecture notes|Open-source AI tools & libraries|Frontend AI / visual builder notes|Workflow automation notes
Local LLM hardware / quantization notes|Other AI notes|YouTube video|GitHub repo|Live demo link|Figma / design link|Other links|Tooling / IDE listed|IDE and editor|MCP usage disclosed|Prompt library|Frameworks & libraries
Deployment method|Context / memory files|MCP servers list|MCP tools exposed|MCP permissions|Team members|NRB member|Female member`.split(/[|\n]/);

test('every point of the submission form has a row in the matrix', () => {
  for (const p of FORM) assert.ok(points.some(x => x.includes(low(p))), `no row for "${p}"`);
});

test('every row has an answer and one of the known statuses', () => {
  const known = ANSWER.map(a => a[0]);
  for (const [point, answer, , status] of rows) { assert.ok(known.includes(status), `${point}: ${status}`); assert.ok(answer.length > 5, point); }
  assert.equal(new Set(points).size, points.length, 'a point is written twice');
});

test('things that do not run are never shown as running', () => {
  const status = name => rows.find(r => low(r[0]).startsWith(low(name)))[3];
  assert.equal(status('Graph DB used'), 'Built, switched off');
  assert.equal(status('n8n workflow automation'), 'Built, switched off');
  for (const p of ['Ollama runtime', 'Local LLM runtimes', 'Contextual RAG', 'Tunneling usage notes']) assert.equal(status(p), 'Not used', p);
  assert.equal(PARTS.graph[5], 'ready'); assert.equal(PARTS.robot[5], 'ready');
});

test('a prompt library of at least 14 prompts, and texts of the needed length', () => {
  const body = id => doc.sections.find(s => s.id === id).body;
  assert.ok((body('matrix-prompts').match(/<tr><td>\d+\. /g) || []).length >= 14);
  const text = body('matrix-texts'), part = (a, b) => plain(text.slice(text.indexOf(a) + a.length, b ? text.indexOf(b) : undefined)).length;
  assert.ok(part('<h3>Public summary</h3>', '<h3>Problem statement</h3>') >= 1300);
  assert.ok(part('<h3>Problem statement</h3>', '<h3>Solution description</h3>') >= 1400);
  assert.ok(part('<h3>Solution description</h3>') >= 1800);
});

test('architecture figures: every box and line is known, and its points are in the matrix', () => {
  assert.equal(VIEWS.length, 10);
  for (const view of VIEWS) {
    const [id, , , bands] = view;
    const ids = bands.flatMap(b => b[1]);
    assert.equal(new Set(ids).size, ids.length, `${id}: a box is drawn twice`);
    for (const n of ids) assert.ok(PARTS[n], `${id}: ${n}`);
    for (const [a, b] of pairs(view)) assert.ok(ids.includes(a) && ids.includes(b), `${id}: ${a}-${b}`);
  }
  for (const [id, part] of Object.entries(PARTS)) for (const p of part[4]) assert.ok(points.some(x => x.includes(low(p))), `${id}: "${p}" is not in the matrix`);
});

test('the files named in the figures exist', () => {
  for (const [id, part] of Object.entries(PARTS)) for (const f of part[3].split(/, | and (?=app\/)/)) {
    if (!f || f.includes('lab folder')) continue; // the lab folder is only on the team's computer
    assert.ok(existsSync(new URL(`../../${f.startsWith('app/') ? 'backend/' : ''}${f}`, import.meta.url)), `${id}: ${f}`);
  }
});

test('the cover opens the presentation, with logo, name and team', () => {
  const js = read('../js/docs/main.js');
  assert.match(js, /ids = \['cover', \.\.\.of\('pitch'\)/);
  assert.match(js, /id="cover"><div><p class="lockup">\$\{LOGO\}Aeolus AI/);
  assert.match(js, /esc\(doc\.teamName\)/);
});

test('no private name is stored in the public page file', () => {
  assert.deepEqual(doc.team, []); assert.equal(doc.teamName, '');
});

test('the nine-step method is complete and says what is live and what is lab', () => {
  const s = doc.sections.find(x => x.id === 'method'), parts = s.body.split('<h3>Step ').slice(1);
  assert.equal(parts.length, 9);
  parts.forEach((x, i) => { assert.ok(x.startsWith(`${i + 1}: `)); for (const row of ['What goes in', 'Data source', 'What happens', 'AI', 'What comes out', 'Why it matters', 'In the live platform', 'In our lab']) assert.ok(x.includes(`<td>${row}</td>`), `step ${i + 1}: ${row}`); });
  for (const n of ['fpyd', 'foai', 'fsmol', 'worker']) assert.equal(PARTS[n][5], 'local', `${n} does not run on the free server`);
  for (const n of [3, 4, 9]) assert.equal(PARTS[`n${n}`][5], 'lab');
  assert.match(s.body, /1,000 calculated examples/); const short = doc.sections.find(x => x.id === 'nine-steps').body; assert.match(short, /it now gives 96 GWh/); assert.match(short, /multiplied twice/);
});

test('the page shows which data each agent uses, with tools that exist', () => {
  const s = doc.sections.find(x => x.id === 'agent-data'); assert.equal(s.visual, 'arch-feed');
  const code = ['chat_service', 'design_tools', 'assistant_tools', 'chat_agents'].map(f => read(`../../backend/app/services/${f}.py`)).join('');
  const tools = [...s.body.matchAll(/<code>(\w+)<\/code>/g)].map(m => m[1]); assert.ok(tools.length >= 9);
  for (const t of tools) assert.ok(code.includes(`"${t}"`), t);
});

test('the figures need no live data, so they are always drawn', () => { for (const block of ARCH) assert.equal(block.length, 3, block[0]); });

test('each box of the figures has an icon, a colour and short plain words; each step has one sentence', () => {
  const hard = /\b(API|RAG|MCP|JSON|SQL|vector|embedding|cosine|schema|queue|LLM|backend|frontend|endpoint|cache|token)s?\b/i;
  assert.deepEqual(Object.keys(LOOK).sort(), Object.keys(PARTS).sort());
  for (const [id, [pic, kind, hint]] of Object.entries(LOOK)) {
    assert.ok(ICONS[pic], `${id}: icon ${pic}`); assert.ok(KINDS[kind], `${id}: kind ${kind}`);
    assert.ok(hint.length > 4 && hint.length <= 34, `${id}: "${hint}" is ${hint.length} letters`);
    assert.doesNotMatch(`${PARTS[id][0]} ${hint}`, hard, id);
  }
  for (const [id, , , steps] of VIEWS) {
    assert.equal(SAY[id].length, steps.length, id);
    for (const text of SAY[id]) assert.doesNotMatch(text, hard, text);
  }
});
