import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { labourPenceForMinutes } from '../lossEngine/money';
import { ProviderPanel, ProviderSwitchCard } from '../../colleague/ProviderSetting';
import {
  CHATGPT_KEY_MISSING, DEFAULT_PROVIDER, OPENAI_MODELS, OPENAI_RESPONSES_URL, fastModel, openAIHealth, openaiHealthUrl,
  openaiModel, parseProvider, providerCacheDecision, providerForTask, providerStatusBody, selectProvider, strongModel, switchConfirm,
} from '../lunaProvider';
import { openAITextDelta, openaiMessage, openaiRequest } from '../openaiProtocol';
import { lunaModelSettings } from '../../tools/colleague/colleagueRequest';

describe('who speaks', () => {
  it('stays on OpenAI unless a saved row or the env names another provider', () => {
    expect(DEFAULT_PROVIDER).toBe('openai');
    expect(selectProvider(undefined, null)).toEqual({ provider: 'openai', source: 'default' });
    expect(selectProvider('', undefined)).toEqual({ provider: 'openai', source: 'default' });
    expect(selectProvider('grok', null)).toEqual({ provider: 'grok', source: 'env' });
    expect(selectProvider('claude', null).provider).toBe('claude');
    expect(selectProvider('openai', null)).toEqual({ provider: 'openai', source: 'env' });
    expect(selectProvider('grok', 'openai')).toEqual({ provider: 'openai', source: 'saved' });
    expect(parseProvider('gemini')).toBeNull();
    expect(selectProvider('gemini', null).provider).toBe('openai');
  });

  it('allows a task override and ignores a bad one', () => {
    expect(providerForTask('talk', 'openai', 'talk=grok')).toBe('openai');
    expect(providerForTask('colleague', 'openai', 'colleague=claude')).toBe('openai');
    expect(providerForTask('talk', 'grok', undefined)).toBe('grok');
    expect(providerForTask('talk', 'grok', 'talk=openai,story=claude')).toBe('openai');
    expect(providerForTask('colleague', 'grok', 'talk=openai')).toBe('grok');
    expect(providerForTask('story', 'grok', 'story=nope')).toBe('grok');
  });

  it('says the ChatGPT key is missing and does not put a key in the status', () => {
    expect(CHATGPT_KEY_MISSING).toBe("ChatGPT key isn't set yet");
    const body = providerStatusBody({ provider: 'grok', source: 'env' }, false);
    expect(body).toMatchObject({ ok: true, provider: 'grok', label: 'Grok', openaiKey: false });
    expect(JSON.stringify(body)).not.toMatch(/sk-|api[_-]?key/i);
    expect(body.models).toEqual(OPENAI_MODELS);
    const missing = openAIHealth(401, { error: { message: 'bad' } }, OPENAI_MODELS.work);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.why).toMatch(/refused the key/);
    expect(openAIHealth(200, { id: 'gpt-6.2-sol' }, 'gpt-6.2-sol')).toEqual({ ok: true, requested: 'gpt-6.2-sol', model: 'gpt-6.2-sol' });
    expect(openAIHealth(200, {}, 'gpt-6.2-sol').ok).toBe(false);
  });

  it('keeps the model ids in one place and lets an env override name another gpt id', () => {
    expect(openaiModel('work')).toBe('gpt-6.2-sol');
    expect(openaiModel('fast')).toBe('gpt-6-luna');
    expect(openaiModel('vision')).toBe(OPENAI_MODELS.work);
    expect(openaiModel('work', name => name === 'LUNA_OPENAI_MODEL' ? 'gpt-6.1-terra' : undefined)).toBe('gpt-6.1-terra');
    expect(openaiModel('work', () => 'claude-opus-5-5')).toBe(OPENAI_MODELS.work);
    expect(strongModel('grok', () => undefined)).toBe('grok-4.7');
    expect(fastModel('grok', name => name === 'LUNA_GROK_MODEL' ? 'grok-4.3' : undefined)).toBe('grok-4.3');
    expect(strongModel('claude', () => undefined)).toBe('claude-sonnet-5-5');
    expect(fastModel('openai', () => undefined)).toBe(OPENAI_MODELS.fast);
    expect(openaiHealthUrl('gpt-6.2-sol')).toBe('https://api.openai.com/v1/models/gpt-6.2-sol');
    expect(OPENAI_RESPONSES_URL).toBe('https://api.openai.com/v1/responses');
  });

  it('reads a missing table again only after ten minutes', () => {
    const state = { at: 1_000, absent: true };
    expect(providerCacheDecision(state, 1_000 + 60_000, false)).toBe('use');
    expect(providerCacheDecision(state, 1_000 + 600_000, false)).toBe('read');
    expect(providerCacheDecision({ at: 1_000, absent: false }, 1_001, false)).toBe('read');
    expect(providerCacheDecision(state, 2_000, true)).toBe('read');
  });

  it('does not change a figure the app works out when the provider changes', () => {
    const figure = labourPenceForMinutes(1500, 90);
    expect(figure).toBe(2250);
    for (const env of [undefined, 'grok', 'claude', 'openai'] as const) {
      expect(selectProvider(env, null).provider).toBe(env ?? 'openai');
      expect(labourPenceForMinutes(1500, 90)).toBe(figure);
    }
    expect(selectProvider('grok', 'openai').provider).toBe('openai');
    expect(labourPenceForMinutes(1500, 90)).toBe(2250);
  });
});

describe('the ChatGPT request', () => {
  const image = { type: 'image' as const, source: { type: 'base64', media_type: 'image/jpeg', data: 'abcd' } };
  const schema = { type: 'object', properties: { text: { type: 'string' } } };

  it('sends tools, a photograph, structured output and no store', () => {
    const request = openaiRequest({
      system: [{ text: 'Only authorised project records.' }],
      max_tokens: 240,
      messages: [
        { role: 'user', content: [image, { type: 'text', text: 'What is in the photo?' }] },
        { role: 'assistant', content: [{ type: 'tool_use', id: 'call-7', name: 'read_project', input: { id: 'p' } }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-7', content: 'Saved project' }] },
      ],
      tools: [
        { name: 'read_project', description: 'Read one project', input_schema: { type: 'object' } },
        { type: 'web_search_20250305', name: 'web_search', max_uses: 3 },
      ],
      output_config: { effort: 'low', format: { schema } },
    }, 'gpt-6.2-sol');
    expect(request.model).toBe('gpt-6.2-sol');
    expect(request.store).toBe(false);
    expect(request.reasoning).toEqual({ effort: 'low' });
    expect(request.max_output_tokens).toBe(240);
    expect(request.instructions).toBe('Only authorised project records.');
    expect('max_turns' in request).toBe(false);
    expect(request.input[0]).toMatchObject({ role: 'user', content: [{ type: 'input_image', image_url: 'data:image/jpeg;base64,abcd' }] });
    expect(request.input.flatMap(item => item.call_id ? [item.call_id] : [])).toEqual(['call-7', 'call-7']);
    expect(request.tools?.[0]).toMatchObject({ type: 'function', name: 'read_project', parameters: { type: 'object' }, strict: false });
    expect(request.tools?.[1]).toEqual({ type: 'web_search' });
    expect(request.text).toEqual({ format: { type: 'json_schema', name: 'luna_output', schema, strict: true } });
    const off = openaiRequest({ system: 'Only words.', max_tokens: 32, messages: [], output_config: { effort: 'none' } }, 'gpt-6-luna');
    expect('reasoning' in off).toBe(false);
  });

  it('returns a tool call, a citation and usage, and a streamed delta', () => {
    const message = openaiMessage({
      model: 'gpt-6.2-sol', status: 'completed',
      usage: { input_tokens: 20, input_tokens_details: { cached_tokens: 8 }, output_tokens: 4 },
      output: [
        { type: 'web_search_call', status: 'completed' },
        { type: 'function_call', status: 'completed', name: 'read_project', call_id: 'abc', arguments: '{"id":"p"}' },
        { type: 'message', content: [{ type: 'output_text', text: 'Ready', annotations: [{ type: 'url_citation', url: 'https://example.org/fixture' }] }] },
      ],
    });
    expect(message.stop_reason).toBe('tool_use');
    expect(message.content[0]).toMatchObject({ type: 'tool_use', id: 'abc', name: 'read_project', input: { id: 'p' } });
    expect(message.usage.input_tokens).toBe(12);
    expect(message.usage.cache_read_input_tokens).toBe(8);
    expect(message.usage.server_tool_use.web_search_requests).toBe(1);
    expect(message.usage.provider_cost_micros).toBeUndefined();
    expect(message.content[1].citations).toEqual([{ type: 'web_search_result_location', url: 'https://example.org/fixture' }]);
    expect(openAITextDelta({ type: 'response.output_text.delta', delta: 'Ready' })).toBe('Ready');
    expect(openAITextDelta({ type: 'response.completed' })).toBeNull();
    expect(() => openaiMessage({ model: 'gpt-6.2-sol', status: 'failed', output: [], usage: { input_tokens: 1, output_tokens: 1 } })).toThrow(/ChatGPT did not complete/);
  });

  it('keeps a failed tool result on its call', () => {
    const request = openaiRequest({
      system: '', max_tokens: 20, messages: [{ role: 'user', content: [
        { type: 'tool_result', tool_use_id: 'w1', content: 'Approval declined', is_error: true },
      ] }],
    }, 'gpt-6.2-sol');
    expect(request.input[0]).toMatchObject({ call_id: 'w1', output: JSON.stringify({ ok: false, error: 'Approval declined' }) });
  });
});

describe('colleague settings', () => {
  it('keeps Claude and Grok as they are, and names ChatGPT models only when selected', () => {
    expect(lunaModelSettings(() => undefined)).toMatchObject({ work: 'claude-opus-5-5', read: 'claude-sonnet-5-5', social: 'claude-haiku-5-5', effort: 'low' });
    expect(lunaModelSettings(() => undefined, 'low', 'grok')).toMatchObject({ work: 'grok-4.7', read: 'grok-4.7', social: 'grok-4.7', effort: 'high' });
    const openai = lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_TOOLS' ? 'all' : undefined, 'low', 'openai');
    expect(openai).toMatchObject({ work: OPENAI_MODELS.work, read: OPENAI_MODELS.fast, social: OPENAI_MODELS.fast, effort: 'high', tools: 'all' });
    expect(lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_MODEL' ? 'claude-opus-5-5' : undefined, 'low', 'openai').work).toBe(OPENAI_MODELS.work);
    expect(lunaModelSettings(name => name === 'LUNA_OPENAI_MODEL' ? 'gpt-6.1-terra' : undefined, 'low', 'openai').work).toBe('gpt-6.1-terra');
  });
});

describe('the owner sees the switch and the test, and a confirm sits in front of the write', () => {
  it('renders the active provider, the confirm card and Test ChatGPT', () => {
    const html = renderToStaticMarkup(
      <ProviderPanel
        now={{ provider: 'grok', label: 'Grok', openaiKey: false }}
        pending="openai"
        note=""
        busy={false}
        onPick={() => undefined}
        onTest={() => undefined}
        onSwitch={() => undefined}
        onCancel={() => undefined}
      />,
    );
    const text = html.replace(/&#x27;/g, "'");
    expect(text).toContain('Chat is on Grok');
    expect(text).toContain(CHATGPT_KEY_MISSING);
    expect(text).toContain('Test ChatGPT');
    expect(text).toContain('Figures stay the app');
    expect(text).toContain(switchConfirm('openai'));
    expect(html).toContain('>Switch<');
    expect(html).toContain('>Cancel<');
    const card = renderToStaticMarkup(<ProviderSwitchCard pending="claude" onSwitch={() => undefined} onCancel={() => undefined} />).replace(/&#x27;/g, "'");
    expect(card).toContain('Switch Luna\'s chat to Claude?');
    expect(card).not.toContain('sk-');
  });
});

describe('the gateway copies', () => {
  it('match the app sources', () => {
    for (const f of ['lunaProvider', 'openaiProtocol']) {
      const src = readFileSync(`src/lib/${f}.ts`, 'utf8');
      const copy = readFileSync(`supabase/functions/assist/${f}.ts`, 'utf8');
      expect(copy.split('\n')[0]).toBe('// COPIED FROM src/lib by scripts/sync-assist.mjs — edit the source, then run it.');
      expect(copy.split('\n').slice(1).join('\n')).toBe(src);
    }
  });
});

describe('OpenAI tool call integrity', () => {
  const call = { type:'function_call', name:'build_report', call_id:'write-1', arguments:'{}' };
  const reply = { model:'gpt-6-luna', status:'completed', usage:{ input_tokens:10, output_tokens:5 } };
  it.each(['{','null','[]','false',''])('rejects malformed arguments %s before any write',args=>{
    expect(()=>openaiMessage({...reply,output:[{...call,arguments:args}]})).toThrow();
  });
  it('rejects a repeated operation id before tools run',()=>{
    expect(()=>openaiMessage({...reply,output:[call,call]})).toThrow();
  });
  it('does not expose a write alongside a refusal, in either order',()=>{
    const refusal={type:'message',content:[{type:'refusal'}]};
    for (const output of [[call,refusal],[refusal,call]]) {
      const result=openaiMessage({...reply,output});
      expect(result.stop_reason).toBe('refusal');
      expect(result.content.some(x=>x.type==='tool_use')).toBe(false);
    }
  });
  it('retains independent calls with distinct ids',()=>{
    const result=openaiMessage({...reply,output:[call,{...call,call_id:'write-2'}]});
    expect(result.content).toHaveLength(2);
  });
});
