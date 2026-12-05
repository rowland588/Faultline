import assert from 'node:assert/strict';
import { grokMessage, grokRequest } from './grokProtocol.ts';

Deno.test('a saved tool call keeps its identity when Grok takes the next turn', () => {
  const request = grokRequest({
    system: [{text: 'Only authorised project records.'}], max_tokens: 240,
    messages: [
      {role: 'assistant', content: [{type: 'tool_use', id: 'call-7', name: 'read_project', input: {id: 'p'}}]},
      {role: 'user', content: [{type: 'tool_result', tool_use_id: 'call-7', content: 'Saved project'}]},
    ],
    tools: [{name: 'read_project', input_schema: {type: 'object'}}],
  }, 'grok-4.7');
  assert.equal(request.store, false);
  assert.equal('reasoning' in request, false);
  const light = grokRequest({ system: 'Only authorised project records.', max_tokens: 32, messages: [], output_config: { effort: 'low' } }, 'grok-4.7');
  assert.deepEqual(light.reasoning, { effort: 'low' });
  const off = grokRequest({ system: 'Only authorised project records.', max_tokens: 32, messages: [], output_config: { effort: 'none' } }, 'grok-4.7');
  assert.equal('reasoning' in off, false);
  assert.equal(request.instructions, 'Only authorised project records.');
  assert.deepEqual(request.input.map(item => item.call_id), ['call-7', 'call-7']);
  assert.deepEqual(request.tools?.[0], { type: 'function', name: 'read_project', parameters: {type: 'object'}, strict: false, description: undefined });
});

Deno.test('only complete calls are handed to the action runner', () => {
  const result = {model: 'grok-4.7', output: [{type: 'function_call', name: 'read_project', call_id: 'abc', arguments: '{"id":"p"}'}],
    usage: {input_tokens: 20, input_tokens_details: {cached_tokens: 8}, output_tokens: 4, cost_in_usd_ticks: 12001}};
  const message = grokMessage({...result, status: 'completed'});
  assert.deepEqual(message.content, [{type: 'tool_use', id: 'abc', name: 'read_project', input: {id:'p'}}]);
  assert.equal(message.usage.input_tokens, 12);
  assert.equal(message.usage.provider_cost_micros, 2);
  const cut = grokMessage({...result, status: 'incomplete', incomplete_details: {reason: 'max_output_tokens'}});
  assert.equal(cut.stop_reason, 'max_tokens');
  assert.deepEqual(cut.content, []);
  assert.throws(() => grokMessage({...result, status: 'failed'}));
});

Deno.test('Grok searches through its own service and carries citations into later authoring rounds', () => {
  const tool = { type: 'web_search_20250305', name: 'web_search', max_uses: 3 };
  const params = { system: 'Use public sources', messages: [], max_tokens: 200, tools: [tool] };
  const request = grokRequest(params, 'grok-4.7');
  assert.deepEqual(request.tools, [{ type: 'web_search' }]);
  assert.equal(request.max_turns, 3);
  const url = 'https://example.org/research';
  const result = grokMessage({ model: 'grok-4.7', status: 'completed', usage: { input_tokens: 20, output_tokens: 5 }, output: [
    { type: 'web_search_call', status: 'completed' }, { type: 'web_search_call', status: 'failed' },
    { type: 'message', content: [{ type: 'output_text', text: 'The published result.', annotations: [{type: 'url_citation', url}] }] },
  ] });
  assert.equal(result.usage.server_tool_use.web_search_requests, 1);
  assert.deepEqual(result.content[0].citations, [{ type: 'web_search_result_location', url }]);
  const next = grokRequest({ ...params, messages: [{ role: 'assistant', content: result.content }] }, 'grok-4.7');
  assert.ok(String(next.input[0].content).includes(url));
});

Deno.test('a tool failure stays explicit and attached to its original call', () => {
  const request = grokRequest({system: '', max_tokens: 20, messages: [{role: 'user', content: [
    {type: 'tool_result', tool_use_id: 'w1', content: 'Approval declined', is_error: true},
    {type: 'tool_result', tool_use_id: 'r2', content: 'Read complete'},
  ]}]}, 'fixture');
  assert.deepEqual(request.input.map(x => [x.call_id, x.output]), [
    ['w1', JSON.stringify({ok: false, error: 'Approval declined'})], ['r2', 'Read complete'],
  ]);
  assert.throws(() => grokMessage({status:'completed', model:'fixture', usage:{input_tokens:1, output_tokens:2},
    output:[{type:'function_call',status:'incomplete', call_id:'w', name:'update',arguments:'{}'}]}), /unfinished/);
});
