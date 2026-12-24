import test from 'node:test';
import assert from 'node:assert/strict';

import { initialTrace, reduceTrace, traceHeadline } from '../js/features/agent-trace.js';
import { parseSseBuffer } from '../js/features/assistant-chat.js';

const play = (...frames) => frames.reduce(reduceTrace, initialTrace());
const PLAN = { event: 'plan', agents: [{ id: 'design', label: 'Design agent' }, { id: 'finance', label: 'Finance agent' }] };

test('starts with the main agent choosing', () => {
  assert.equal(traceHeadline(initialTrace()), 'Main agent is choosing a specialist');
});

test('names the specialist whose step is running', () => {
  const s = play(PLAN, { event: 'step_start', id: 1, agent: 'finance', label: 'Calculating' });
  assert.equal(traceHeadline(s), 'Finance agent is working');
});

test('a step ends as done or failed', () => {
  const s = play(
    PLAN,
    { event: 'step_start', id: 1, agent: 'design', label: 'A' }, { event: 'step_end', id: 1, ok: true },
    { event: 'step_start', id: 2, agent: 'finance', label: 'B' }, { event: 'step_end', id: 2, ok: false },
    { event: 'finished' },
  );
  assert.deepEqual(s.steps.map((x) => x.status), ['done', 'failed']);
  assert.equal(traceHeadline(s), 'Answered by Design agent + Finance agent');
});

test('a step left open by a failure is not shown as done', () => {
  const s = play(PLAN, { event: 'step_start', id: 1, agent: 'design', label: 'A' }, { event: 'failed' });
  assert.equal(s.steps[0].status, 'failed');
});

test('waiting for the rate limit is reported, unknown frames are ignored', () => {
  const s = play(PLAN, { event: 'waiting', seconds: 7 });
  assert.match(traceHeadline(s), /7 s/);
  assert.equal(reduceTrace(s, { event: 'later-version' }), s);
});

test('the SSE parser passes agent frames through', () => {
  const { events } = parseSseBuffer('data: {"type":"agent","event":"routing"}\n\ndata: {"type":"token","text":"Hi"}\n\n');
  assert.deepEqual(events, [{ type: 'agent', event: 'routing' }, { type: 'token', text: 'Hi' }]);
});
