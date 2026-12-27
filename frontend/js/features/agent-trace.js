/**
 * Agent trace: shows who is working on an answer (main agent -> specialists -> steps -> writing).
 *
 * Fed by the `agent` frames of POST /api/v1/chat/stream (backend: app/services/chat_agents.py):
 * routing | plan {agents:[{id,label}], routed_by} | step_start {id, agent, label}
 * | step_end {id, ok} | waiting {seconds} | guard {score}
 * | tokens {calls, read, written, reused}
 *
 * `reduceTrace` is pure (tested in tests/agent-trace.test.mjs); `mountTrace` draws it.
 */

const ICONS = {
  main: 'sparkles',
  site: 'wind',
  analytics: 'chart-column',
  finance: 'circle-dollar-sign',
  design: 'map-pin-plus',
  docs: 'book-open',
  navigator: 'layout-dashboard',
  grid: 'zap',
  general: 'message-circle',
};

export const initialTrace = () => ({ phase: 'routing', agents: [], steps: [], waitSeconds: 0 });

/** state + one frame -> new state. Unknown frames change nothing. */
export function reduceTrace(state, frame) {
  switch (frame?.event) {
    case 'routing':
      return { ...state, phase: 'routing' };
    case 'plan': {
      const agents = (Array.isArray(frame.agents) ? frame.agents : [])
        .filter((a) => a && typeof a.id === 'string' && typeof a.label === 'string')
        .map(({ id, label }) => ({ id, label }));
      return { ...state, phase: 'working', agents };
    }
    case 'guard':
      return {
        ...state,
        steps: [...state.steps, { id: 'guard', agent: 'main', label: 'Unusual instructions found, strict rules are on', status: 'done' }],
      };
    case 'step_start':
      return {
        ...state,
        phase: 'working',
        steps: [
          ...state.steps,
          { id: frame.id, agent: String(frame.agent ?? ''), label: String(frame.label ?? 'Working'), status: 'running' },
        ],
      };
    case 'step_end':
      return {
        ...state,
        phase: 'working',
        steps: state.steps.map((s) => (s.id === frame.id ? { ...s, status: frame.ok ? 'done' : 'failed' } : s)),
      };
    case 'waiting':
      return { ...state, phase: 'waiting', waitSeconds: Math.max(0, Number(frame.seconds) || 0) };
    case 'tokens': {
      const n = (v) => Math.max(0, Math.round(Number(v)) || 0);
      return { ...state, tokens: { calls: n(frame.calls), read: n(frame.read), written: n(frame.written) } };
    }
    case 'writing':
      return { ...state, phase: 'writing' };
    case 'finished':
    case 'stopped':
    case 'failed':
      return {
        ...state,
        phase: frame.event,
        // a step still open when the stream ended never reported a result
        steps: state.steps.map((s) => (s.status === 'running' ? { ...s, status: 'failed' } : s)),
      };
    default:
      return state;
  }
}

const joinLabels = (agents) => agents.map((a) => a.label).join(' + ');

/** The one-line status above the steps. */
export function traceHeadline(state) {
  const team = joinLabels(state.agents) || 'Assistant';
  const running = state.steps.findLast((s) => s.status === 'running');
  const runner = state.agents.find((a) => a.id === running?.agent)?.label ?? team;
  switch (state.phase) {
    case 'routing': return 'Main agent is choosing a specialist';
    case 'waiting': return `AI is busy, continuing in ${state.waitSeconds} s`;
    case 'writing': return `${team} ${state.agents.length > 1 ? 'are' : 'is'} writing the answer`;
    case 'finished': return `Answered by ${team}`;
    case 'stopped': return 'Stopped';
    case 'failed': return `${team} could not finish`;
    default:
      if (running) return `${runner} is working`;
      return `${team} ${state.agents.length > 1 ? 'are' : 'is'} thinking`;
  }
}

/** What this answer cost, or '' when the server did not say. */
export function tokenLine({ tokens: t }) {
  if (!t) return '';
  const n = (v) => v.toLocaleString('en-US');
  return `${n(t.calls)} AI ${t.calls === 1 ? 'call' : 'calls'}: ${n(t.read)} tokens read, ${n(t.written)} written`;
}

const isActive = (phase) => ['routing', 'working', 'waiting', 'writing'].includes(phase);

function injectStyles() {
  if (document.getElementById('aeolus-trace-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-trace-styles';
  style.textContent = `
    .agt{align-self:stretch;border:1px solid var(--line2);border-radius:10px;background:var(--panel);font-size:12px;overflow:hidden}
    .agt.is-active{border-color:color-mix(in srgb,var(--accent) 45%,var(--line2))}
    .agt summary{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;list-style:none;color:var(--text2)}
    .agt summary::-webkit-details-marker{display:none}
    .agt summary:focus-visible{outline:2px solid var(--accent);outline-offset:-2px;border-radius:10px}
    .agt-title{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--text);font-weight:500}
    .agt.is-active .agt-title{animation:agt-pulse 1.6s ease-in-out infinite}
    .agt-time{font-family:var(--mono);font-size:10.5px;color:var(--muted);flex:none}
    .agt-ring{width:14px;height:14px;flex:none;border-radius:50%;border:2px solid color-mix(in srgb,var(--accent) 25%,transparent);border-top-color:var(--accent);animation:agt-spin .8s linear infinite}
    .agt svg.lucide{width:14px;height:14px;flex:none}
    .agt-ok{color:var(--ok)}
    .agt-bad{color:var(--warn)}
    .agt-body{display:flex;flex-direction:column;gap:7px;padding:0 10px 10px}
    .agt-team{display:flex;flex-wrap:wrap;align-items:center;gap:5px;color:var(--muted)}
    .agt-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--line2);background:var(--panel2);color:var(--text2);font-size:11px}
    .agt-chip.is-on{border-color:var(--accent);color:var(--text);background:color-mix(in srgb,var(--accent) 14%,var(--panel2))}
    .agt-chip svg.lucide{width:12px;height:12px}
    .agt-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
    .agt-steps li{display:flex;align-items:center;gap:7px;color:var(--text2)}
    .agt-steps .agt-ring{width:12px;height:12px}
    .agt-cost{font-size:11px;color:var(--muted)}
    @keyframes agt-spin{to{transform:rotate(360deg)}}
    @keyframes agt-pulse{50%{opacity:.6}}
    @media (prefers-reduced-motion:reduce){.agt-ring,.agt.is-active .agt-title{animation:none}}
  `;
  document.head.appendChild(style);
}

function icon(name, className = '') {
  const el = document.createElement('i');
  el.dataset.lucide = name;
  if (className) el.className = className;
  return el;
}

function ring() {
  const el = document.createElement('span');
  el.className = 'agt-ring';
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function chip(id, label, on) {
  const el = document.createElement('span');
  el.className = `agt-chip${on ? ' is-on' : ''}`;
  el.append(icon(ICONS[id] ?? 'bot'), label);
  return el;
}

/** Create the trace element at the top of a bot message; returns { push(frame) }. */
export function mountTrace(messageEl, { onChange } = {}) {
  injectStyles();
  let state = initialTrace();
  const startedAt = performance.now();
  let countdown = null;

  const root = document.createElement('details');
  root.className = 'agt is-active';
  root.open = true;
  const summary = document.createElement('summary');
  const mark = document.createElement('span');
  mark.style.display = 'contents';
  const title = document.createElement('span');
  title.className = 'agt-title';
  title.setAttribute('role', 'status');
  const time = document.createElement('span');
  time.className = 'agt-time';
  summary.append(mark, title, time);
  const body = document.createElement('div');
  body.className = 'agt-body';
  root.append(summary, body);
  messageEl.prepend(root);

  const showTime = () => { time.textContent = `${((performance.now() - startedAt) / 1000).toFixed(1)} s`; };
  const clock = setInterval(() => {
    if (!root.isConnected) { clearInterval(clock); clearInterval(countdown); return; }
    showTime();
  }, 200);

  const render = () => {
    const active = isActive(state.phase);
    root.classList.toggle('is-active', active);
    title.textContent = traceHeadline(state);
    mark.replaceChildren(
      active ? ring() : state.phase === 'finished' ? icon('circle-check', 'agt-ok') : icon('circle-alert', 'agt-bad'),
    );

    const running = state.steps.findLast((s) => s.status === 'running')?.agent;
    const team = document.createElement('div');
    team.className = 'agt-team';
    team.append(chip('main', 'Main agent', state.phase === 'routing'));
    state.agents.forEach((a) => team.append('→', chip(a.id, a.label, active && (!running || running === a.id))));

    const steps = document.createElement('ol');
    steps.className = 'agt-steps';
    state.steps.forEach((s) => {
      const li = document.createElement('li');
      li.append(
        s.status === 'running' ? ring() : s.status === 'done' ? icon('check', 'agt-ok') : icon('x', 'agt-bad'),
        s.status === 'failed' ? `${s.label} (no result)` : s.label,
      );
      steps.append(li);
    });
    const cost = document.createElement('div');
    cost.className = 'agt-cost';
    cost.textContent = tokenLine(state);
    body.replaceChildren(team, ...(state.steps.length ? [steps] : []), ...(state.tokens ? [cost] : []));
    try { window.lucide?.createIcons?.(); } catch { /* icons are decorative */ }
    onChange?.();
  };

  const push = (frame) => {
    const wasActive = isActive(state.phase);
    if (!wasActive) return;
    state = reduceTrace(state, frame);
    clearInterval(countdown);
    if (state.phase === 'waiting') {
      countdown = setInterval(() => {
        state = { ...state, waitSeconds: Math.max(0, state.waitSeconds - 1) };
        title.textContent = traceHeadline(state);
      }, 1000);
    }
    if (!isActive(state.phase)) {
      clearInterval(clock);
      showTime();
      root.open = state.phase === 'failed'; // finished: one line, click to see the steps
    }
    render();
  };

  showTime();
  render();
  return { push };
}
