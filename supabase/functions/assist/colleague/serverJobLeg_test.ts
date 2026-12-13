import assert from 'node:assert/strict';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runServerJobLeg } from './serverJobLeg.ts';
import type { ModelClient } from '../provider.ts';

// Real SDK, in-memory REST transport. No network, content, secrets or model fees.
function fixture() {
  const row = {
    id: 'j1',
    conversation_id: 'c1',
    owner_id: 'o1',
    client: 'test',
    status: 'queued',
    legs: 0,
    max_legs: 4,
    updated_at: new Date(Date.now() - 1000).toISOString(),
    deadline_at: new Date(Date.now() + 60000).toISOString(),
    snapshot: {
      today: '2026-12-12',
      focus: '',
      turns: [{ role: 'person', text: 'Summarise the trial.', at: 'now' }],
    },
  };
  let calls = 0;
  const db = createClient('https://fixture.invalid', 'anon', {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const req = new Request(input, init);
        const url = new URL(req.url);
        if (url.pathname.endsWith('/assist_usage')) return Response.json([]);
        assert.ok(url.pathname.endsWith('/luna_server_jobs'));
        const patch = req.method === 'PATCH' ? await req.json() : null;
        const matches = [...url.searchParams].every(
          ([k, v]) => !v.startsWith('eq.') || String(Reflect.get(row, k)) === v.slice(3),
        );
        if (req.method === 'PATCH' && matches) Object.assign(row, patch);
        const single = req.headers.get('accept')?.includes('vnd.pgrst.object');
        return Response.json(single ? (matches ? row : null) : matches ? [row] : []);
      },
    },
  });
  let during = () => {};
  const client = {
    beta: {
      messages: {
        create: async () => {
          calls++;
          during();
          return {
            model: 'gpt-6-luna',
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: 'Trial summary.' }],
            usage: { input_tokens: 12, output_tokens: 3 },
          };
        },
      },
    },
  } as unknown as ModelClient;
  return {
    row,
    run: () => runServerJobLeg(client, db, 'j1'),
    calls: () => calls,
    whileRunning: (fn: () => void) => {
      during = fn;
    },
  };
}
Deno.test('phone and scheduler cannot buy the same job leg twice', async () => {
  const f = fixture();
  await Promise.all([f.run(), f.run()]);
  assert.equal(f.calls(), 1);
  assert.equal(f.row.status, 'done');
});
Deno.test('a stop during generation wins over a late completion', async () => {
  const f = fixture();
  f.whileRunning(() => {
    f.row.status = 'stopped';
  });
  await f.run();
  assert.equal(f.calls(), 1);
  assert.equal(f.row.status, 'stopped');
});
Deno.test('an exhausted job is not labelled finished without a result', async () => {
  const f = fixture();
  f.row.legs = f.row.max_legs;
  await f.run();
  assert.equal(f.calls(), 0);
  assert.equal(f.row.status, 'stopped');
});
Deno.test('a healthy worker is left alone and a stale one can resume', async () => {
  const f = fixture();
  f.row.status = 'running';
  await f.run();
  assert.equal(f.calls(), 0);
  f.row.updated_at = new Date(Date.now() - 3600000).toISOString();
  await f.run();
  assert.equal(f.calls(), 1);
  assert.equal(f.row.status, 'done');
});
