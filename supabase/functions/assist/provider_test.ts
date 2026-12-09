import assert from 'node:assert/strict';

Deno.test('the background and streaming clients carry tool results through the xAI SDK', async () => {
  const previous = Deno.env.get('LUNA_PROVIDER');
  const previousModel = Deno.env.get('LUNA_GROK_MODEL');
  const fetcher = globalThis.fetch;
  Deno.env.set('LUNA_PROVIDER', 'claude');
  Deno.env.set('LUNA_GROK_MODEL', 'grok-4.7');
  try {
    const response = {model: 'grok-4.7', status:'completed', output:[{type:'message',content:[{type:'output_text',text:'Ready',annotations:[{type:'url_citation',url:'https://example.org/fixture'}]}]}],
      usage:{input_tokens:10,output_tokens:1}};
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init);
      assert.equal(req.url, 'https://api.x.ai/v1/responses');
      assert.equal(req.headers.get('authorization'), 'Bearer fixture');
      const payload = await req.json();
      assert.equal(payload.model, 'grok-4.7');
      assert.equal(payload.input[1].call_id, 'saved');
      assert.equal(payload.input[1].output, 'Done');
      assert.deepEqual(payload.tools, [{type:'web_search'}]);
      assert.equal(payload.max_turns, 3);
      if (!payload.stream) return Response.json(response);
      const events = [{type:'response.output_text.delta',delta:'Ready'}, {type:'response.completed',response}];
      return new Response(events.map(e => 'data: '+JSON.stringify(e)+'\n\n').join(''), {headers:{'Content-Type':'text/event-stream'}});
    };
    const {modelClient, modelSetting} = await import('./provider.ts');
    assert.equal(modelSetting('ASSIST_COLLEAGUE_TOOLS', 'grok'), 'all');
    assert.equal(modelSetting('ASSIST_COLLEAGUE_TOOLS', 'openai'), 'all');
    const client = modelClient('fixture', 0, 'grok');
    const params = {model:'claude-placeholder',system:'Use the job records',max_tokens:80,tools:[{type:'web_search_20250305' as const,name:'web_search' as const,max_uses:3}],messages:[
      {role:'assistant' as const,content:[{type:'tool_use' as const,name:'plan_job',id:'saved',input:{}}]},
      {role:'user' as const,content:[{type:'tool_result' as const,tool_use_id:'saved',content:'Done'}]},
    ]};
    const message = await client.beta.messages.create(params);
    assert.ok('stop_reason' in message);
    assert.equal(message.stop_reason, 'end_turn');
    const stream = client.beta.messages.stream(params);
    const deltas: string[] = [];
    stream.on('text',(text:string)=>deltas.push(text));
    const final = await stream.finalMessage();
    assert.equal(final.stop_reason, 'end_turn');
    assert.deepEqual(final.content, message.content);
    assert.match(JSON.stringify(final.content), /https:\/\/example\.org\/fixture/);
    assert.deepEqual(deltas,['Ready']);
  } finally {
    globalThis.fetch = fetcher;
    if (previous === undefined) Deno.env.delete('LUNA_PROVIDER'); else Deno.env.set('LUNA_PROVIDER',previous);
    if (previousModel === undefined) Deno.env.delete('LUNA_GROK_MODEL'); else Deno.env.set('LUNA_GROK_MODEL', previousModel);
  }
});

Deno.test('catalogue check uses the configured Grok model and performs only a read', async () => {
  const fetcher = globalThis.fetch;
  const key = Deno.env.get('XAI_API_KEY'), model = Deno.env.get('LUNA_GROK_MODEL');
  try {
    Deno.env.set('XAI_API_KEY', 'fixture');
    Deno.env.set('LUNA_GROK_MODEL', 'grok-fixture');
    const {checkGrokModel} = await import('./provider.ts');
    globalThis.fetch = async (input, init) => {
      const r = new Request(input, init);
      assert.equal(r.method,'GET');
      assert.equal(r.url,'https://api.x.ai/v1/models/grok-fixture');
      assert.equal(r.headers.get('authorization'),'Bearer fixture');
      return Response.json({id:'grok-fixture-001'});
    };
    assert.deepEqual(await checkGrokModel(), {ok:true,requested:'grok-fixture',model:'grok-fixture-001'});
    globalThis.fetch = async () => new Response(null,{status:403});
    assert.equal((await checkGrokModel()).ok,false);
  } finally {
    globalThis.fetch=fetcher;
    for (const [k,v] of [['XAI_API_KEY',key],['LUNA_GROK_MODEL',model]] as const)
      if (v === undefined) Deno.env.delete(k); else Deno.env.set(k,v);
  }
});

Deno.test('ChatGPT uses the Responses API and a missing key is said without a call', async () => {
  const fetcher = globalThis.fetch;
  const key = Deno.env.get('OPENAI_API_KEY');
  const model = Deno.env.get('LUNA_OPENAI_MODEL');
  try {
    Deno.env.delete('OPENAI_API_KEY');
    const {checkOpenAI, modelClient} = await import('./provider.ts');
    const missed = await checkOpenAI();
    assert.equal(missed.ok, false);
    if (!missed.ok) assert.equal(missed.why, "ChatGPT key isn't set yet");
    Deno.env.set('OPENAI_API_KEY', 'fixture');
    Deno.env.set('LUNA_OPENAI_MODEL', 'gpt-6.2-sol');
    let called = false;
    globalThis.fetch = async (input, init) => {
      called = true;
      const req = new Request(input, init);
      assert.equal(req.url, 'https://api.openai.com/v1/responses');
      assert.equal(req.headers.get('authorization'), 'Bearer fixture');
      const payload = await req.json();
      assert.equal(payload.model, 'gpt-6.2-sol');
      assert.equal(payload.store, false);
      assert.equal(payload.input[0].content[0].type, 'input_image');
      assert.equal(payload.tools[0].type, 'function');
      assert.equal(payload.text.format.type, 'json_schema');
      const response = {model:'gpt-6.2-sol', status:'completed', output:[{type:'message', content:[{type:'output_text', text:'Ready'}]}], usage:{input_tokens:3, output_tokens:1}};
      if (!payload.stream) return Response.json(response);
      const events = [{type:'response.output_text.delta', delta:'Ready'}, {type:'response.completed', response}];
      return new Response(events.map(e => 'data: '+JSON.stringify(e)+'\n\n').join(''), {headers:{'Content-Type':'text/event-stream'}});
    };
    const client = modelClient('fixture', 0, 'openai');
    const params = {model:'claude-sonnet-5-5', system:'Words only', max_tokens:40, output_config:{effort:'low' as const, format:{schema:{type:'object'}}}, tools:[{name:'read_project', input_schema:{type:'object'}}], messages:[
      {role:'user' as const, content:[{type:'image' as const, source:{type:'base64' as const, media_type:'image/jpeg' as const, data:'abcd'}}]},
    ]};
    const message = await client.beta.messages.create(params as never) as {stop_reason?: string};
    assert.equal(message.stop_reason, 'end_turn');
    const stream = client.beta.messages.stream(params as never);
    const deltas: string[] = [];
    stream.on('text', (text: string) => deltas.push(text));
    const final = await stream.finalMessage();
    assert.equal(final.stop_reason, 'end_turn');
    assert.deepEqual(deltas, ['Ready']);
    assert.equal(called, true);
    globalThis.fetch = async (input) => {
      const req = new Request(input);
      assert.equal(req.method, 'GET');
      assert.equal(req.url, 'https://api.openai.com/v1/models/gpt-6.2-sol');
      return Response.json({id:'gpt-6.2-sol'});
    };
    assert.deepEqual(await checkOpenAI(), {ok:true, requested:'gpt-6.2-sol', model:'gpt-6.2-sol'});
  } finally {
    globalThis.fetch = fetcher;
    if (key === undefined) Deno.env.delete('OPENAI_API_KEY'); else Deno.env.set('OPENAI_API_KEY', key);
    if (model === undefined) Deno.env.delete('LUNA_OPENAI_MODEL'); else Deno.env.set('LUNA_OPENAI_MODEL', model);
  }
});
