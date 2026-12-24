/**
 * "Analytics lab" and "AI agents" dashboard views.
 *
 * Lab:    server-side economics (LCOE / NPV / IRR), lakehouse ranking + time travel + read-only SQL,
 *         the SIMULATED anomaly lab, and component status.
 * Agents: advisor workflow (LangGraph, optional deep analysis), specialist hand-off chat (OpenAI Agents SDK), typed site brief (PydanticAI) and the
 *         smolagents explanation of the simulated anomaly lab.
 *
 * Every figure comes from the API; failures are shown with their error code and nothing is
 * filled in locally. Loaded after /js/app.js, like the other features.
 */

import { Api, API_CONFIG } from '../api.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const METRICS = [
  ['mean_ws_ms', 'Mean wind speed (m/s)'],
  ['weibull_a', 'Weibull A (m/s)'],
  ['monthly_std_ms', 'Monthly std dev (m/s)'],
  ['physics_cf', 'Capacity factor (physics)'],
  ['physics_aep_mwh', 'AEP (physics, MWh)'],
  ['air_density', 'Air density (kg/m³)'],
];
const EXAMPLE_SQL = "SELECT state, count(*) AS sites, round(avg(mean_ws_ms), 2) AS mean_ws\nFROM reference_sites\nGROUP BY state\nORDER BY mean_ws DESC";
const SCENARIOS = ['spike', 'drift', 'dropout', 'baseline'];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const num = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v)
  ? v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }) : '—');
const pct = (v) => (typeof v === 'number' ? `${(v * 100).toFixed(1)}%` : '—');

function errText(err) {
  const code = err?.code ? `${err.code}: ` : '';
  return `${code}${err?.friendlyMessage || err?.message || 'Request failed.'}`;
}

function injectStyles() {
  if (document.getElementById('labAgentsStyles')) return;
  const style = document.createElement('style');
  style.id = 'labAgentsStyles';
  style.textContent = `
    .lab-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}
    .lab-row label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#9caab5}
    .lab-row input,.lab-row select,.lab-ta{background:#0b1117;color:#e1e8ed;border:1px solid #27333d;border-radius:5px;padding:6px 8px;font:inherit;font-size:12px}
    .lab-ta{width:100%;min-height:84px;font-family:"IBM Plex Mono",monospace;resize:vertical;box-sizing:border-box}
    .lab-btn{background:#1b2a36;color:#e7edf1;border:1px solid #34495a;border-radius:5px;padding:7px 12px;font:inherit;font-size:12px;cursor:pointer}
    .lab-btn:hover:not([disabled]){border-color:#6c8aa1}.lab-btn[disabled]{opacity:.55;cursor:wait}
    .lab-err{margin:8px 0 0;padding:8px 10px;border:1px solid #7a3a3a;border-radius:5px;background:#2a1618;color:#f2b8b8;font-size:12px}
    .lab-ok{margin:8px 0 0;padding:8px 10px;border:1px solid #2f5d46;border-radius:5px;background:#10221a;color:#b8e6cc;font-size:12px}
    .lab-sim{margin:8px 0;padding:8px 10px;border:1px solid #8a6d1f;border-radius:5px;background:#241e0e;color:#f0d98c;font-size:12px}
    .lab-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
    .lab-chip{padding:2px 8px;border-radius:999px;border:1px solid #34495a;font-size:11px;color:#c7d3db}
    .lab-chip.ok{border-color:#2f5d46;color:#9ad9b6}.lab-chip.bad{border-color:#7a3a3a;color:#f2b8b8}.lab-chip.off{color:#8996a1}
    .lab-scroll{overflow-x:auto}
    .lab-answer{white-space:pre-wrap;font-size:12.5px;line-height:1.55;color:#e1e8ed;margin:8px 0}
    .lab-chart{width:100%;height:auto;display:block;background:#0b1117;border:1px solid #27333d;border-radius:5px}
    .lab-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#9caab5;margin:6px 0}
  `;
  document.head.append(style);
}

const isRemoteId = (v) => typeof v === 'string' && UUID_RE.test(v.trim());

function remoteSiteId(app, site) {
  if (!site || site.isSample) return null;
  const synced = app?.siteSync?.getRemoteId?.(site.id);
  if (isRemoteId(synced)) return synced.trim();
  return isRemoteId(site.id) ? site.id.trim() : null;
}

/* ---------- small renderers --------------------------------------------------------------- */

const panel = (title, sub, body, id = '') =>
  `<section class="dashboard-panel dashboard-panel-wide" ${id ? `id="${id}"` : ''}>
     <div class="dashboard-panel-head"><div><h2>${esc(title)}</h2><p>${esc(sub)}</p></div></div>${body}</section>`;

const errBox = (e) => (e ? `<div class="lab-err" role="alert">${esc(e)}</div>` : '');
const need = (msg) => `<div class="dashboard-source-note">${esc(msg)}</div>`;

function table(cols, rows) {
  if (!rows.length) return '<p class="dashboard-note">No rows.</p>';
  return `<div class="lab-scroll"><table class="dashboard-table"><thead><tr>${
    cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function anomalyChart(lab) {
  const s = lab.series;
  if (!s?.length) return '';
  const W = 760, H = 240, L = 44, R = 10, T = 10, B = 24;
  const maxY = Math.max(lab.rated_power_kw, ...s.map((p) => Math.max(p.measured_power_kw, p.expected_power_kw))) * 1.05;
  const x = (h) => L + (h / Math.max(1, s.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - v / maxY) * (H - T - B);
  const line = (key) => s.map((p, i) => `${i ? 'L' : 'M'}${x(p.hour).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const inj = s.filter((p) => p.injected).map((p) => `<rect x="${x(p.hour) - 1.5}" y="${T}" width="3" height="${H - T - B}" fill="#8a6d1f" opacity=".28"/>`).join('');
  const flagged = s.filter((p) => p.flagged).map((p) => `<circle cx="${x(p.hour).toFixed(1)}" cy="${y(p.measured_power_kw).toFixed(1)}" r="3.2" fill="#ff6b6b"/>`).join('');
  const ticks = [0, 0.5, 1].map((f) => `<text x="${L - 6}" y="${y(maxY * f / 1.05) + 3}" text-anchor="end" font-size="9" fill="#8996a1">${Math.round(maxY * f / 1.05)}</text>`).join('');
  return `<svg class="lab-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulated power series with flagged hours">
    ${inj}<path d="${line('expected_power_kw')}" fill="none" stroke="#5aa9e6" stroke-width="1.4" opacity=".9"/>
    <path d="${line('measured_power_kw')}" fill="none" stroke="#e1e8ed" stroke-width="1"/>${flagged}${ticks}
    <text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="9" fill="#8996a1">hour (0–${s.length - 1})</text>
    <text x="4" y="12" font-size="9" fill="#8996a1">kW</text></svg>
    <div class="lab-legend"><span style="color:#5aa9e6">— expected power</span><span>— measured (simulated)</span>
    <span style="color:#ff6b6b">● flagged by detector</span><span style="color:#d4b44a">▌ injected fault hours</span></div>`;
}

/* ---------- mount ------------------------------------------------------------------------- */

function mount() {
  const { store, app } = window;
  if (!store || !app) return;
  injectStyles();

  const S = {
    health: { status: 'idle' },
    fin: { status: 'idle', siteId: '', data: null, error: '', params: {} },
    rank: { metric: 'mean_ws_ms', state: 'BD', data: null, error: '', busy: false },
    hist: { data: null, compare: null, error: '', busy: false },
    sql: { text: EXAMPLE_SQL, data: null, error: '', busy: false },
    anomaly: { scenario: 'spike', data: null, error: '', busy: false, siteId: '' },
    chat: { text: '', history: [], busy: false, error: '' },
    adv: { text: 'Give the financial screening and compare my site with Bangladesh and international reference sites.', deep: true, data: null, busy: false, error: '' },
    brief: { data: null, error: '', busy: false },
    explain: { scenario: 'spike', data: null, error: '', busy: false },
  };
  let ctx = { site: null, view: '', el: null };
  const getSite = () => ctx.site;
  const siteId = () => remoteSiteId(app, getSite());

  const redraw = () => { if (ctx.el && (ctx.view === 'lab' || ctx.view === 'agents')) draw(); };

  async function run(slot, fn) {
    slot.busy = true; slot.error = '';
    redraw();
    try { await fn(); } catch (err) { slot.error = errText(err); }
    slot.busy = false;
    redraw();
  }

  /* --- data actions --- */
  async function loadHealth() {
    S.health = { status: 'loading' }; redraw();
    try {
      const base = API_CONFIG.healthUrl;
      const [h, c] = await Promise.all([
        fetch(base).then((r) => r.json().then((j) => ({ ok: r.ok, ...j }))),
        fetch(`${base}/components`).then((r) => r.json()),
      ]);
      S.health = { status: 'done', h, c };
    } catch (err) {
      S.health = { status: 'error', error: 'Server not reachable (it may be waking up).' };
    }
    redraw();
  }

  async function loadFinancials() {
    const id = siteId();
    if (!id || !Api.signedIn) return;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(S.fin.params)) if (v !== '' && v != null) q.set(k, v);
    S.fin = { ...S.fin, status: 'loading', siteId: id, error: '' };
    redraw();
    try {
      S.fin.data = await Api.get(`/sites/${id}/financials${q.size ? `?${q}` : ''}`);
      S.fin.status = 'done';
    } catch (err) { S.fin.status = 'error'; S.fin.error = errText(err); }
    redraw();
  }

  const loadRank = () => run(S.rank, async () => {
    const q = new URLSearchParams({ metric: S.rank.metric, limit: '10' });
    if (S.rank.state) q.set('state', S.rank.state);
    S.rank.data = await Api.get(`/analytics/rank?${q}`);
  });
  const loadHistory = () => run(S.hist, async () => {
    S.hist.data = await Api.get('/analytics/tables/reference_sites/history');
    const versions = S.hist.data.history.map((h) => h.version);
    if (versions.length > 1) {
      S.hist.compare = await Api.get(`/analytics/tables/reference_sites/compare?from=${versions[0]}&to=${versions.at(-1)}`);
    }
  });
  const runSql = () => run(S.sql, async () => {
    S.sql.data = await Api.post('/analytics/query', { sql: S.sql.text, limit: 200 });
  });
  const runAnomaly = () => run(S.anomaly, async () => {
    const id = siteId();
    S.anomaly.siteId = id;
    S.anomaly.data = await Api.post(`/sites/${id}/anomaly-lab`, { scenario: S.anomaly.scenario });
  });
  const askAgents = () => run(S.chat, async () => {
    const text = S.chat.text.trim();
    if (!text) throw new Error('Type a question first.');
    const messages = [...S.chat.history.flatMap((t) => [{ role: 'user', content: t.q }, { role: 'assistant', content: t.a }]), { role: 'user', content: text }];
    const body = { messages: messages.slice(-10) };
    const id = siteId(); if (id) body.site_id = id;
    const out = await Api.post('/chat/handoff', body);
    S.chat.history.push({ q: text, a: out.answer, by: out.handled_by, tools: out.tools_called, model: out.model_used });
    S.chat.text = '';
  });
  const runAdvisor = () => run(S.adv, async () => {
    const q = S.adv.text.trim();
    if (!q) throw new Error('Type a question first.');
    const id = siteId();
    if (!id) throw new Error('Select a site saved to your account first.');
    S.adv.data = await Api.post('/advisor', { question: q, site_ids: [id], deep_analysis: S.adv.deep });
  });
  const runBrief = () => run(S.brief, async () => {
    const id = siteId();
    S.brief.data = await Api.post('/agents/analyze', { question: 'Brief me on this site.', site_id: id });
  });
  const runExplain = () => run(S.explain, async () => {
    S.explain.data = await Api.post('/anomaly-lab/explain', { site_id: siteId(), scenario: S.explain.scenario });
  });

  /* --- views --- */
  const gate = () => {
    if (!Api.signedIn) return need('Sign in (top right) to use the server features on this screen.');
    if (!siteId()) return need('Select a site that is saved to your account. The built-in sample sites are local only.');
    return '';
  };

  function statusPanel() {
    const h = S.health;
    let body = '<button class="lab-btn" data-act="health">Check server components</button>';
    if (h.status === 'loading') body += '<p class="dashboard-note">Checking…</p>';
    if (h.status === 'error') body += errBox(h.error);
    if (h.status === 'done') {
      const chip = (label, v) => `<span class="lab-chip ${v === 'ok' ? 'ok' : v === 'not_configured' ? 'off' : 'bad'}">${esc(label)}: ${esc(v)}</span>`;
      body += `<div class="lab-chips">${chip('database', h.h.db)}${chip('redis', h.h.redis)}${chip('lakehouse', h.c.lake)}${chip('graph (Neo4j)', h.c.graph)}</div>
        <p class="dashboard-note">“not_configured” means the optional component is not set up on this server, which is allowed.</p>`;
    }
    return panel('Server components', 'Live status from /health and /health/components.', body);
  }

  function finPanel() {
    const g = gate();
    let body = g;
    if (!g) {
      const f = S.fin;
      if (f.status === 'idle' || f.siteId !== siteId()) { queueMicrotask(loadFinancials); }
      const p = S.fin.params;
      body = `<div class="lab-row">
        <label>Capex (BDT/MW)<input data-fin="capex_bdt_per_mw" type="number" min="1" value="${esc(p.capex_bdt_per_mw ?? '')}" placeholder="default"></label>
        <label>Tariff (BDT/MWh)<input data-fin="tariff_bdt_per_mwh" type="number" min="0" value="${esc(p.tariff_bdt_per_mwh ?? '')}" placeholder="default"></label>
        <label>Discount rate (0–1)<input data-fin="discount_rate" type="number" min="0" max="1" step="0.01" value="${esc(p.discount_rate ?? '')}" placeholder="default"></label>
        <button class="lab-btn" data-act="fin">Recalculate</button></div>`;
      if (f.status === 'loading') body += '<p class="dashboard-note">Calculating…</p>';
      body += errBox(f.error);
      if (f.data) {
        const d = f.data;
        const row = (s) => [s.scenario_label, num(s.lcoe_bdt_per_mwh, 0), num(s.npv_bdt, 0), s.irr == null ? `— (${s.irr_note || 'no IRR'})` : pct(s.irr)];
        body += table(['Scenario', 'LCOE (BDT/MWh)', 'NPV (BDT)', 'IRR'], [row(d.physics), row(d.ml)]);
        body += `<dl class="dashboard-reading"><dt>Installed capacity</dt><dd>${num(d.capacity_mw, 1)} MW</dd></dl>
          <div class="dashboard-source-note">${esc(d.assumption_label)}</div><p class="dashboard-note">${esc(d.ml_caveat)}</p>
          <p class="dashboard-note">${esc(d.disclaimer)}</p>`;
      }
    }
    return panel('Project economics (server)', 'LCOE, NPV and IRR in BDT from the physics and the AI-corrected yield. Illustrative assumptions.', body);
  }

  function lakePanel() {
    const r = S.rank;
    let body = `<div class="lab-row">
      <label>Metric<select data-rank="metric">${METRICS.map(([k, l]) => `<option value="${k}" ${k === r.metric ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label>Group<select data-rank="state"><option value="BD" ${r.state === 'BD' ? 'selected' : ''}>Bangladesh sites</option><option value="" ${r.state === '' ? 'selected' : ''}>All reference sites</option></select></label>
      <button class="lab-btn" data-act="rank" ${r.busy ? 'disabled' : ''}>Rank</button></div>${errBox(r.error)}`;
    if (!Api.signedIn) body += need('Sign in to query the lakehouse.');
    if (r.data) {
      body += `<p class="dashboard-note">Delta table <b>${esc(r.data.table)}</b>, version ${esc(r.data.table_version)} · ${esc(r.data.metric_label)}</p>`;
      body += table(['#', 'Site', 'State', 'Value', 'Labelled'], r.data.results.map((x) => [x.rank, x.name, x.state, num(x.value, 3), x.is_labelled ? 'yes' : 'no']));
    }
    const h = S.hist;
    body += `<h3 class="dashboard-note" style="margin-top:14px">Table versions (time travel)</h3>
      <button class="lab-btn" data-act="hist" ${h.busy ? 'disabled' : ''}>Show history and compare</button>${errBox(h.error)}`;
    if (h.data) {
      body += table(['Version', 'Operation', 'Rows added'], h.data.history.map((x) => [x.version, x.operation, x.rows_added ?? '—']));
      if (h.compare) body += `<dl class="dashboard-reading"><dt>Rows v${esc(h.compare.from_version)} → v${esc(h.compare.to_version)}</dt><dd>${esc(h.compare.rows_from)} → ${esc(h.compare.rows_to)}</dd><dt>Added / removed</dt><dd>${esc(h.compare.added_count)} / ${esc(h.compare.removed_count)}</dd></dl>`;
    }
    const q = S.sql;
    body += `<h3 class="dashboard-note" style="margin-top:14px">Read-only SQL (DuckDB over Delta)</h3>
      <textarea class="lab-ta" data-sql aria-label="SQL query">${esc(q.text)}</textarea>
      <div class="lab-row"><button class="lab-btn" data-act="sql" ${q.busy ? 'disabled' : ''}>Run query</button></div>${errBox(q.error)}`;
    if (q.data) body += `<p class="dashboard-note">${esc(q.data.count)} row(s) · table versions ${esc(JSON.stringify(q.data.table_versions))}</p>${table(q.data.columns, q.data.rows.map((row) => q.data.columns.map((c) => row[c])))}`;
    body += '<p class="dashboard-note">Only one SELECT is accepted; writes, file access and multiple statements are rejected (QUERY_NOT_ALLOWED).</p>';
    return panel('Lakehouse analytics', 'Delta Lake tables queried with DuckDB; versioned, read-only.', body);
  }

  function anomalyPanel() {
    const g = gate();
    let body = g;
    if (!g) {
      const a = S.anomaly;
      body = `<div class="lab-sim">SIMULATED data. This lab generates a turbine power series and injects labelled faults. It is not real SCADA data and not a diagnosis of any real turbine.</div>
        <div class="lab-row"><label>Scenario<select data-an="scenario">${SCENARIOS.map((s) => `<option ${s === a.scenario ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <button class="lab-btn" data-act="anomaly" ${a.busy ? 'disabled' : ''}>Run simulation</button></div>${errBox(a.error)}`;
      if (a.data) {
        const d = a.data, m = d.summary;
        body += anomalyChart(d);
        body += `<dl class="dashboard-reading"><dt>Detector</dt><dd>${esc(d.detector.name)}</dd><dt>Threshold (modified z)</dt><dd>${num(d.detector.threshold, 1)}</dd>
          <dt>Flagged / injected hours</dt><dd>${m.flagged_count} / ${m.injected_count}</dd><dt>True / false positives</dt><dd>${m.true_positives} / ${m.false_positives}</dd>
          <dt>Missed (false negatives)</dt><dd>${m.false_negatives}</dd><dt>Precision / recall</dt><dd>${pct(m.precision)} / ${pct(m.recall)}</dd></dl>
          ${d.detector.status === 'degenerate' ? `<div class="lab-err">${esc(d.detector.note)}</div>` : ''}
          <p class="dashboard-note">${esc(d.disclaimer)} Slow drifts are only partly detected; the recall shows it.</p>`;
      }
    }
    return panel('Anomaly lab (simulated)', 'Median/MAD detector on a simulated turbine power series.', body);
  }

  function insightBlock(title, ins, render) {
    if (!ins) return '';
    const head = `<h4 style="margin:14px 0 6px">${esc(title)}</h4><div class="lab-chips"><span class="lab-chip ${ins.status === 'ok' ? 'ok' : 'bad'}">${esc(ins.status)}</span>${ins.model_used ? `<span class="lab-chip off">${esc(ins.model_used)}</span>` : ''}</div>`;
    const text = ins.status === 'ok' ? `<div class="lab-answer">${esc(ins.text)}</div>`
      : errBox(`${ins.error_code}: ${ins.error_message}`);
    return head + text + render(ins.facts) + `<p class="dashboard-note">${esc(ins.data_note)}</p>`;
  }

  function advisorPanel() {
    const a = S.adv; const g = gate();
    let body = g || `<div class="lab-row"><label style="flex:1;min-width:240px">Question<input data-adv="text" type="text" maxlength="900" value="${esc(a.text)}" style="width:100%"></label></div>
      <div class="lab-row"><label><input type="checkbox" data-adv="deep" ${a.deep ? 'checked' : ''}> Deep analysis (financial sensitivity + peer comparison, 2 extra LLM calls)</label>
      <button class="lab-btn" data-act="advisor" ${a.busy ? 'disabled' : ''}>${a.busy ? 'Working… (can take a minute)' : 'Run advisor'}</button></div>${errBox(a.error)}`;
    if (!g && a.data) {
      const d = a.data;
      body += `<div class="lab-answer">${esc(d.answer)}</div>`;
      body += insightBlock('Financial sensitivity (LLM commentary over computed cases)', d.financial_insight, (facts) => facts.map((f) => `<p class="dashboard-note">${esc(f.site)} · ${num(f.capacity_mw, 1)} MW · break-even tariff (physics) ${num(f.physics_breakeven_tariff_bdt_per_mwh, 0)} BDT/MWh vs base ${num(f.base_tariff_bdt_per_mwh, 0)}</p>`
        + table(['Case', 'Physics LCOE', 'Physics NPV (BDT)', 'Physics IRR %', 'AI NPV (BDT)', 'AI IRR %'],
          f.cases.map((c) => [c.case, num(c.physics_lcoe_bdt_per_mwh, 0), num(c.physics_npv_bdt, 0), c.physics_irr_pct ?? 'n/a', num(c.ml_npv_bdt, 0), c.ml_irr_pct ?? 'n/a']))).join(''));
      body += insightBlock('Peer comparison (Bangladesh and international reference sites)', d.comparison_insight, (facts) => facts.map((f) => {
        const rows = ['bangladesh', 'international_us_eia923'].flatMap((grp) => f[grp].nearest_by_wind_speed.map((r) => [grp === 'bangladesh' ? 'Bangladesh' : 'International (US, measured)', r.name, r.state, num(r.mean_wind_speed_ms), pct(r.physics_capacity_factor), r.measured_capacity_factor == null ? 'n/a' : pct(r.measured_capacity_factor)]));
        return `<p class="dashboard-note">${esc(f.site)} · ${num(f.mean_wind_speed_ms)} m/s · wind-speed percentile: Bangladesh ${f.bangladesh.wind_speed_percentile}, international ${f.international_us_eia923.wind_speed_percentile}</p>`
          + table(['Group', 'Nearest peer', 'State', 'Mean ws (m/s)', 'Physics CF', 'Measured CF'], rows);
      }).join(''));
      body += `<p class="dashboard-note">${esc(d.disclaimer)}</p>`;
    }
    return panel('Advisor workflow (LangGraph)', 'Technical, financial, compare and report steps; deep analysis adds guarded LLM commentary on the financial and compare steps.', body);
  }

  function chatPanel() {
    const c = S.chat;
    const g = gate();
    let body = Api.signedIn ? '' : need('Sign in to use the agents.');
    if (Api.signedIn && !siteId()) body += need('No saved site selected: site-specific questions need one; general ones still work.');
    body += c.history.map((t) => `<div style="margin:10px 0"><div class="dashboard-note"><b>You:</b> ${esc(t.q)}</div>
      <div class="lab-chips"><span class="lab-chip ok">handled by ${esc(t.by)}</span>${t.tools.map((x) => `<span class="lab-chip ${x.ok ? '' : 'bad'}">${esc(x.tool)}${x.ok ? '' : ` ✗ ${esc(x.error_code)}`}</span>`).join('')}<span class="lab-chip off">${esc(t.model)}</span></div>
      <div class="lab-answer">${esc(t.a)}</div></div>`).join('');
    body += `<div class="lab-row"><label style="flex:1;min-width:240px">Question<input data-chat type="text" maxlength="500" value="${esc(c.text)}" placeholder="e.g. Rank the Bangladesh reference sites by wind speed" style="width:100%"></label>
      <button class="lab-btn" data-act="ask" ${c.busy || !Api.signedIn ? 'disabled' : ''}>${c.busy ? 'Working…' : 'Ask'}</button></div>${errBox(c.error)}
      <p class="dashboard-note">A triage agent hands your question to a site, analytics, finance or docs specialist. Numbers come only from tools; an answer that invents a number or drops the disclaimer is rejected (AGENT_OUTPUT_INVALID).</p>`;
    void g;
    return panel('Specialist agents (OpenAI Agents SDK)', 'Triage agent with hand-offs, running on Groq.', body);
  }

  function briefPanel() {
    const g = gate(); const b = S.brief;
    let body = g || `<button class="lab-btn" data-act="brief" ${b.busy ? 'disabled' : ''}>${b.busy ? 'Working…' : 'Generate typed brief'}</button>${errBox(b.error)}`;
    if (!g && b.data) {
      const d = b.data.brief;
      body += `<dl class="dashboard-reading"><dt>Site</dt><dd>${esc(d.site_name)}</dd><dt>Mean wind speed</dt><dd>${num(d.mean_ws_ms)} m/s</dd>
        <dt>Physics AEP (baseline)</dt><dd>${num(d.physics_aep_mwh, 0)} MWh</dd><dt>Physics CF</dt><dd>${pct(d.physics_cf)}</dd>
        <dt>AI-corrected AEP (upper range)</dt><dd>${num(d.ml_aep_mwh, 0)} MWh</dd><dt>AI CF range</dt><dd>${pct(d.ml_cf_low)} – ${pct(d.ml_cf_high)}</dd>
        <dt>Extrapolating</dt><dd>${d.extrapolating ? 'yes (less reliable)' : 'no'}</dd></dl>
        <ul class="dashboard-note">${d.caveats.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="lab-answer">${esc(d.summary)}</div>
        <div class="lab-chips">${b.data.tools_called.map((x) => `<span class="lab-chip ${x.ok ? 'ok' : 'bad'}">${esc(x.tool)}</span>`).join('')}<span class="lab-chip off">${esc(b.data.model_used)}</span></div>`;
    }
    return panel('Typed site brief (PydanticAI)', 'Validated output: every number must equal a tool result.', body);
  }

  function explainPanel() {
    const g = gate(); const e = S.explain;
    let body = g || `<div class="lab-sim">All data here is simulated.</div><div class="lab-row"><label>Scenario<select data-ex="scenario">${SCENARIOS.map((s) => `<option ${s === e.scenario ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <button class="lab-btn" data-act="explain" ${e.busy ? 'disabled' : ''}>${e.busy ? 'Working…' : 'Explain with agent'}</button></div>${errBox(e.error)}`;
    if (!g && e.data) {
      const d = e.data;
      body += `<div class="lab-answer">${esc(d.explanation)}</div><dl class="dashboard-reading"><dt>Flagged hours</dt><dd>${d.flagged_count}</dd>
        <dt>Detector</dt><dd>${esc(d.detector.name)} · threshold ${num(d.detector.threshold, 1)}</dd></dl>
        ${d.warnings.length ? `<div class="lab-err">${d.warnings.map(esc).join('<br>')}</div>` : ''}
        <div class="lab-chips">${d.tools_called.map((x) => `<span class="lab-chip ${x.ok ? 'ok' : 'bad'}">${esc(x.tool)}</span>`).join('')}<span class="lab-chip off">${esc(d.model_used)}</span></div>
        <p class="dashboard-note">${esc(d.disclaimer)}</p>`;
    }
    return panel('Anomaly explanation (smolagents)', 'A tool-calling agent explains the simulated detector output. Hours and counts come from the tool, not the model.', body);
  }

  function draw() {
    const el = ctx.el;
    const focus = document.activeElement?.dataset;
    const html = ctx.view === 'lab'
      ? statusPanel() + finPanel() + lakePanel() + anomalyPanel()
      : advisorPanel() + chatPanel() + briefPanel() + explainPanel();
    el.innerHTML = `<div class="dashboard-section-list">${html}</div>`;
    if (focus?.chat !== undefined) el.querySelector('[data-chat]')?.focus();
    if (focus?.adv === 'text') el.querySelector('[data-adv="text"]')?.focus();
  }

  /* --- events (one delegated set, attached once) --- */
  function bind(el) {
    if (el.dataset.labBound) return;
    el.dataset.labBound = '1';
    el.addEventListener('click', (ev) => {
      const act = ev.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      ({ health: loadHealth, fin: loadFinancials, rank: loadRank, hist: loadHistory, sql: runSql,
        anomaly: runAnomaly, advisor: runAdvisor, ask: askAgents, brief: runBrief, explain: runExplain })[act]?.();
    });
    el.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.fin) S.fin.params[t.dataset.fin] = t.value;
      else if (t.dataset.sql !== undefined) S.sql.text = t.value;
      else if (t.dataset.chat !== undefined) S.chat.text = t.value;
      else if (t.dataset.adv === 'text') S.adv.text = t.value;
    });
    el.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.rank) S.rank[t.dataset.rank] = t.value;
      else if (t.dataset.an) S.anomaly.scenario = t.value;
      else if (t.dataset.ex) S.explain.scenario = t.value;
      else if (t.dataset.adv === 'deep') S.adv.deep = t.checked;
    });
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.dataset?.chat !== undefined) { ev.preventDefault(); askAgents(); }
    });
  }

  store.on('ui:dashboard', ({ site, view, el }) => {
    if (view !== 'lab' && view !== 'agents') return;
    ctx = { site, view, el };
    bind(el);
    if (view === 'lab' && S.health.status === 'idle') loadHealth();
    draw();
  });
  Api.onChange?.(() => { S.fin = { status: 'idle', siteId: '', data: null, error: '', params: S.fin.params }; redraw(); });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) mount();
  else window.addEventListener('DOMContentLoaded', mount, { once: true });
}
