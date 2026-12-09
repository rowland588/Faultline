/* THE CAMERA'S AI AT THE GATEWAY — what an answer costs, a person's day, and
 * the gateway's copies of the video files the same as the app's
 * (supabase/functions/assist, task `video-label`; docs/DIRECTION.md). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { examAllowance, allowance, costMicros } from '../gatewayUsage';

describe('what naming the work costs, and the day’s allowance', () => {
  it('prices an answer by its model — cache reads at a tenth — and an unknown model as the dearest', () => {
    expect(costMicros('claude-opus-5-5', { input_tokens: 2100, output_tokens: 3400 })).toBe(Math.round((2100 * 4 + 3400 * 20)));
    /* cache reads: $0.20 a million on Opus 5.5 and $0.10 on Sonnet 5.5 (a twentieth), a tenth elsewhere */
    expect(costMicros('claude-opus-5-5', { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBe(200_000);
    expect(costMicros('claude-sonnet-5-5', { cache_read_input_tokens: 1_000_000 })).toBe(100_000);
    expect(costMicros('claude-haiku-5-5', { cache_read_input_tokens: 1_000_000 })).toBe(10_000);
    /* cache writes: a quarter more for five minutes, double for an hour — told apart when the API says which */
    expect(costMicros('claude-opus-5-5', { cache_creation_input_tokens: 1_000_000 })).toBe(5_000_000);
    expect(costMicros('claude-opus-5-5', { cache_creation_input_tokens: 1_000_000, cache_creation: { ephemeral_1h_input_tokens: 1_000_000, ephemeral_5m_input_tokens: 0 } })).toBe(8_000_000);
    expect(costMicros('claude-opus-5-5', { cache_creation_input_tokens: 50_000, cache_creation: { ephemeral_1h_input_tokens: 45_000, ephemeral_5m_input_tokens: 5_000 } })).toBe(45_000 * 8 + 5_000 * 5);
    expect(costMicros('mystery', { input_tokens: 1_000_000 })).toBe(10_000_000);
    /* Grok 4.7 short context is $2 / $0.50 cached / $6. At 200k prompt tokens the whole request doubles.
       A search is $5 per 1,000 calls. Grok 4.3 is the published cheaper text model, not the dearest stand-in. */
    expect(costMicros('grok-4.7', { input_tokens: 1_000, output_tokens: 100, cache_read_input_tokens: 4_000 })).toBe(Math.ceil(2 * 1_000 + 0.5 * 4_000 + 6 * 100));
    expect(costMicros('grok-4.7', { input_tokens: 200_000, output_tokens: 1 })).toBe(Math.ceil(2 * (2 * 200_000 + 6)));
    expect(costMicros('grok-4.3', { input_tokens: 1_000, output_tokens: 0 })).toBe(Math.ceil(1.25 * 1_000));
    expect(costMicros('grok-4.3', { input_tokens: 200_000 })).toBe(Math.ceil(2 * 1.25 * 200_000));
    expect(costMicros('grok-4.7', { server_tool_use: { web_search_requests: 1 } })).toBe(5_000);
    /* ChatGPT short context, published 9 December 2026. A search is $10 per 1,000 calls. An unknown gpt id is the dearest flagship. */
    expect(costMicros('gpt-6.2-sol', { input_tokens: 1_000, output_tokens: 100, cache_read_input_tokens: 4_000 })).toBe(Math.ceil(2 * 1_000 + 0.1 * 4_000 + 10 * 100));
    expect(costMicros('gpt-6-luna', { input_tokens: 1_000, output_tokens: 0 })).toBe(Math.ceil(0.1 * 1_000));
    expect(costMicros('gpt-6.2-sol', { input_tokens: 272_000, output_tokens: 1 })).toBe(Math.ceil(4 * 272_000 + 15));
    expect(costMicros('gpt-6.2-sol', { server_tool_use: { web_search_requests: 1 } })).toBe(10_000);
    expect(costMicros('gpt-unknown', { input_tokens: 1_000, output_tokens: 0 })).toBe(Math.ceil(10 * 1_000));
  });

  it('holds a person to their day, by number and by cost', () => {
    const now = Date.parse('2026-10-20T12:00:00Z');
    const rows = Array.from({ length: 3 }, (_, i) => ({ at: new Date(now - i * 3_600_000).toISOString(), cost_micros: 500_000 }));
    expect(allowance(rows, now, { calls: 25, micros: 3_000_000 })).toMatchObject({ ok: true, used: { calls: 3, micros: 1_500_000 } });
    expect(allowance(rows, now, { calls: 3, micros: 3_000_000 })).toMatchObject({ ok: false, why: expect.stringMatching(/3 readings named in a day/) });
    expect(allowance(rows, now, { calls: 25, micros: 1_000_000 })).toMatchObject({ ok: false, why: expect.stringMatching(/allowance for naming the work is spent \(\$1\.00\)/) });
    expect(allowance([{ at: now - 2 * 86_400_000, cost_micros: 9e9 }], now, { calls: 1, micros: 1 })).toMatchObject({ ok: true });
  });
});

describe('the gateway’s copies', () => {
  it('are the app’s own files, word for word, with the .ts Deno asks for', () => {
    const root = process.cwd();
    for (const f of ['record', 'visionCore', 'gatewayUsage']) {
      const src = readFileSync(join(root, 'src/tools/video', `${f}.ts`), 'utf8');
      const copy = readFileSync(join(root, 'supabase/functions/assist/video', `${f}.ts`), 'utf8');
      const back = copy.split('\n').slice(1).join('\n').replace(/from '\.\/([A-Za-z]+)\.ts'/g, "from './$1'");
      expect(back, `video/${f}.ts differs from its copy — run node scripts/sync-assist.mjs`).toBe(src);
    }
    /* Line Talk's assistant and its toolsets (tools/talk): the same rules on both sides; each file shared with the gateway, its relative imports given the .ts Deno asks for (scripts/sync-assist.mjs forDeno) */
    /* the Story's chapter (tools/story/storyAssist, docs/STORY.md §5), the same way */
    /* AI Mode's colleague and the capabilities it may call (docs/AI-MODE.md): the gateway's check of every call is these schemas */
    for (const [dir, f] of [['src/tools/colleague', 'colleagueAssist'], ['src/capabilities', 'schemas'], ['src/capabilities', 'factoryRead']]) {
      const src = readFileSync(join(root, dir, `${f}.ts`), 'utf8').replace(/from '\.\/([A-Za-z]+)'/g, "from './$1.ts'");
      const copy = readFileSync(join(root, 'supabase/functions/assist/colleague', `${f}.ts`), 'utf8');
      expect(copy.split('\n')[0]).toBe(`// COPIED FROM ${dir} by scripts/sync-assist.mjs — edit the source, then run it.`);
      expect(copy.split('\n').slice(1).join('\n'), `colleague/${f}.ts differs from its copy — run node scripts/sync-assist.mjs`).toBe(src);
    }
    /* and the Story's brief, read and asked of (STORY S6–S7) */
    for (const f of ['storyAssist', 'briefAssist']) {
      const src = readFileSync(join(root, 'src/tools/story', `${f}.ts`), 'utf8').replace(/from '\.\/([A-Za-z]+)'/g, "from './$1.ts'");
      const copy = readFileSync(join(root, 'supabase/functions/assist/story', `${f}.ts`), 'utf8');
      expect(copy.split('\n').slice(1).join('\n'), `story/${f}.ts differs from its copy — run node scripts/sync-assist.mjs`).toBe(src);
    }
    for (const f of ['talkSets', 'talkAssist']) {
      const src = readFileSync(join(root, 'src/tools/talk', `${f}.ts`), 'utf8').replace(/from '\.\/([A-Za-z]+)'/g, "from './$1.ts'");
      const copy = readFileSync(join(root, 'supabase/functions/assist/talk', `${f}.ts`), 'utf8');
      expect(copy.split('\n').slice(1).join('\n'), `${f}.ts differs from its copy — run node scripts/sync-assist.mjs`).toBe(src);
      expect(copy.split('\n')[0]).toBe('// COPIED FROM src/tools/talk by scripts/sync-assist.mjs — edit the source, then run it.');
    }
  });

  it('a task’s refusal is said in its own words', () => {
    const now = Date.parse('2026-10-21T12:00:00Z');
    const rows = [{ at: now - 1000, cost_micros: 100 }];
    expect(allowance(rows, now, { calls: 1, micros: 1e9 }, { calls: n => `${n} answers`, spent: u => `$${u} spent` })).toMatchObject({ ok: false, why: '1 answers' });
    expect(allowance(rows, now, { calls: 9, micros: 100 }, { calls: n => `${n} answers`, spent: u => `$${u} spent` })).toMatchObject({ ok: false, why: '$0.00 spent' });
  });
});

it('counts Grok and Claude exam responses separately and all billed costs together', () => {
  const now = Date.now();
  const limit = {calls: 2, micros: 300};
  const claude = {at:now, model:'claude-opus', cost_micros:100};
  const grok = {...claude, model:'grok-4.7'};
  const unknown = {...claude, model:null};
  expect(examAllowance([claude,claude],now,limit,'grok')).toMatchObject({ok:true,used:{calls:0,micros:200}});
  expect(examAllowance([claude,claude],now,limit,'claude').ok).toBe(false);
  expect(examAllowance([claude,claude,grok],now,limit,'grok')).toMatchObject({ok:false,used:{calls:1,micros:300}});
  expect(examAllowance([grok,unknown],now,limit,'grok').ok).toBe(false);
  expect(examAllowance([grok,{...unknown,at:now-86400000}],now,limit,'grok').ok).toBe(true);
  const chatgpt = {...claude, model:'gpt-6.2-sol'};
  expect(examAllowance([chatgpt],now,limit,'grok')).toMatchObject({ok:true,used:{calls:0,micros:100}});
  expect(examAllowance([chatgpt,chatgpt],now,limit,'openai').ok).toBe(false);
  expect(examAllowance([chatgpt],now,limit,'claude')).toMatchObject({ok:true,used:{calls:0,micros:100}});
});
