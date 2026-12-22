import { describe, expect, it } from 'vitest';
import { CAPABILITY_SCHEMAS } from '../../../capabilities/schemas';
import { allowance, costMicros, lunaDailyAllowance } from '../../video/gatewayUsage';
import { colleagueReply, readColleagueAsk, readContent, type ColleagueAsk } from '../colleagueAssist';
import { lunaClaudeRequest, lunaModelSettings, searchUnavailable } from '../colleagueRequest';
import { grokMessage, grokRequest } from '../../../../supabase/functions/assist/grokProtocol';
import { openaiRequest } from '../../../lib/openaiProtocol';

const defaults = lunaModelSettings(() => undefined);
/** Tool names on a request. The social reply has no tools, and a tool entry is a union. */
function listedTools(params: object): string[] {
  const tools = 'tools' in params ? params.tools : undefined;
  if (!Array.isArray(tools)) return [];
  return tools.flatMap(tool => {
    if (!tool || typeof tool !== 'object' || !('name' in tool) || typeof tool.name !== 'string') return [];
    return [tool.name];
  });
}
function input(text: string): ColleagueAsk {
  const r = readColleagueAsk({
    turns: [{ role: 'person', text, at: '09:00' }], focus: 'Private customer production figures', today: 'Monday',
  });
  if (!r.ok) throw new Error(r.why);
  return r.ask;
}

describe('Claude request cost and capability routing', () => {
  it('a literal greeting uses Haiku with only the greeting', () => {
    const r = lunaClaudeRequest(input('Good morning, Luna!'), CAPABILITY_SCHEMAS, defaults);
    expect(r.tier).toBe('social');
    expect(r.model).toBe('claude-haiku-5-5');
    expect(r.params).not.toHaveProperty('tools');
    expect(r.params).not.toHaveProperty('fallbacks');
    expect(r.params.messages).toEqual([{ role: 'user', content: 'Good morning, Luna!' }]);
    expect(JSON.stringify(r.params)).not.toContain('Private customer');
    expect(r.cacheTTL).toBeNull();
  });

  it('simple read-only questions use Sonnet with full tools; mixed or investigative work stays on Opus', () => {
    const read = lunaClaudeRequest(input('What is open on line 7?'), CAPABILITY_SCHEMAS, defaults);
    expect(read.tier).toBe('read');
    expect(read.model).toBe('claude-sonnet-5-5');
    expect(read.params).toHaveProperty('tools');
    const ask = input('Hello, what does the line data tell us?');
    const r = lunaClaudeRequest(ask, CAPABILITY_SCHEMAS, defaults);
    expect(r.tier).toBe('opus');
    expect(r.model).toBe(defaults.work);
    expect(r.params).toHaveProperty('tools');
    expect(JSON.stringify(r.params.messages)).toContain(ask.focus);
    const about = lunaClaudeRequest(input('What can you do?'), CAPABILITY_SCHEMAS, defaults);
    expect(about.tier).toBe('opus');
    expect(about.model).toBe(defaults.work);
    expect(about.params).toHaveProperty('tools');
    expect(JSON.stringify(about.params.messages)).toContain(ask.focus);
    const how = lunaClaudeRequest(input('How are you?'), CAPABILITY_SCHEMAS, defaults);
    expect(how.model).toBe('claude-haiku-5-5');
    expect(how.params).not.toHaveProperty('tools');
    const withImage = { ...input('Thanks'), images: [{ photo: 'P1', data: 'AAAA' }] };
    expect(lunaClaudeRequest(withImage, CAPABILITY_SCHEMAS, defaults).fast).toBe(false);
  });

  it('offers bounded public search in Claude and keeps exams offline with five-minute history', () => {
    const ask = input('Review the line data.');
    const user = lunaClaudeRequest(ask, CAPABILITY_SCHEMAS, defaults);
    const exam = lunaClaudeRequest(ask, CAPABILITY_SCHEMAS, defaults, true);
    expect('tools' in user.params && user.params.tools).toContainEqual({ type: 'web_search_20250305', name: 'web_search', max_uses: 3 });
    expect(JSON.stringify(exam.params)).not.toContain('web_search_20250305');

    expect(JSON.stringify(exam.params.messages)).toContain('"cache_control":{"type":"ephemeral"}');
    expect(JSON.stringify(user.params.messages)).toContain('"ttl":"1h"');
    expect(lunaModelSettings(() => undefined, 'high').effort).toBe('high');
  });

  it('keeps retrieved citations and charges only the searches the provider reports', () => {
    const blocks = [{ type: 'web_search_tool_result', content: [] }, { type: 'text', text: 'Retrieved answer.', citations: [{ type: 'web_search_result_location', url: 'https://example.org/paper' }] }];
    expect(readContent(blocks)).toEqual(blocks);
    expect(colleagueReply(blocks).reply).toContain('https://example.org/paper');
    expect(costMicros(defaults.work, { server_tool_use: { web_search_requests: 2 } })).toBe(20000);
  });

  it('offers research on a named unfamiliar concept and falls back honestly if browsing is disabled', () => {
    const unknown = input('Is the Velorin seven-drum theorem an established manufacturing method?');
    const live = lunaClaudeRequest(unknown, CAPABILITY_SCHEMAS, defaults);
    expect(JSON.stringify(live.params)).toContain('web_search_20250305');
    expect(JSON.stringify(live.params.system)).toContain('ask for its spelling or context');
    expect(JSON.stringify(live.params.system)).toContain("not this factory's number");
    expect(JSON.stringify(live.params.system)).toContain('The work comes first');
    expect(JSON.stringify(live.params.system)).toContain('rated capacity');
    expect(JSON.stringify(live.params.system)).toContain('A business name does not say what this site makes');
    expect(JSON.stringify(live.params.system)).toContain('how they are made');
    expect(JSON.stringify(live.params.system)).toContain('OEM manual');
    expect(JSON.stringify(live.params.system)).toContain('word manual');
    expect(JSON.stringify(live.params.system)).toContain('set that business up as a customer');
    expect(JSON.stringify(live.params.system)).toContain("the maker's published rate, not the factory's actual rate");
    expect(JSON.stringify(live.params.system)).toContain('Cite the page');
    expect(JSON.stringify(live.params.system)).toContain('Notes are saved only on confirm');
    const blocked = lunaClaudeRequest(unknown, CAPABILITY_SCHEMAS, { ...defaults, webSearch: false });
    expect(JSON.stringify(blocked.params)).not.toContain('web_search_20250305');
    expect(JSON.stringify(blocked.params.system)).toContain('Live web search is unavailable');
    expect(JSON.stringify(blocked.params.system)).toContain('method_knowledge');
    expect(searchUnavailable(Object.assign(new Error('Web search is not enabled for the organization'), { status: 400 }))).toBe(true);
    expect(searchUnavailable(Object.assign(new Error('Rate limit reached'), { status: 429 }))).toBe(false);
  });

  it('on Grok uses one configured model, thinks hard on the work, and sends a simple read less', () => {
    const grok = lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_TOOLS' ? 'all' : undefined, 'low', 'grok');
    expect(grok).toMatchObject({ work: 'grok-4.7', read: 'grok-4.7', social: 'grok-4.7', effort: 'high', tools: 'all' });
    expect(lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_MODEL' ? 'claude-opus-5-5' : undefined, 'low', 'grok').work).toBe('grok-4.7');
    expect(lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_SOCIAL_MODEL' ? 'grok-4.3' : undefined, 'low', 'grok').social).toBe('grok-4.3');
    const hello = lunaClaudeRequest(input('Good morning, Luna!'), CAPABILITY_SCHEMAS, grok);
    expect(hello.model).toBe('grok-4.7');
    expect(hello.effort).toBe('low');
    expect(hello.params).not.toHaveProperty('tools');
    expect(hello.params).not.toHaveProperty('betas');
    const read = lunaClaudeRequest(input('What is open on line 7?'), CAPABILITY_SCHEMAS, grok);
    expect(read.tier).toBe('read');
    expect(read.effort).toBe('low');
    expect(read.params).not.toHaveProperty('betas');
    const readNames = listedTools(read.params);
    expect(readNames).toContain('list_problems');
    expect(readNames).not.toContain('query_workbook');
    const work = lunaClaudeRequest(input('Why did line 7 miss target?'), CAPABILITY_SCHEMAS, grok);
    expect(work.model).toBe('grok-4.7');
    expect(work.effort).toBe('high');
    expect(work.params.output_config).toEqual({ effort: 'high' });
    const ordinary = lunaClaudeRequest(input('Review the line data.'), CAPABILITY_SCHEMAS, grok);
    expect(ordinary.tier).toBe('opus');
    expect(ordinary.effort).toBe('low');
    const learn = lunaClaudeRequest(input('Educate yourself on the process of making their products.'), CAPABILITY_SCHEMAS, grok);
    expect(learn.tier).toBe('opus');
    expect(learn.effort).toBe('high');
    const spokenRead = lunaClaudeRequest({ ...input('What is open on line 7?'), spoken: true }, CAPABILITY_SCHEMAS, grok);
    expect(spokenRead.tier).toBe('read');
    expect(spokenRead.effort).toBe('low');
    const spokenWhy = lunaClaudeRequest({ ...input('Why did line 7 miss target?'), spoken: true }, CAPABILITY_SCHEMAS, grok);
    expect(spokenWhy.effort).toBe('high');
    const workNames = listedTools(work.params);
    expect(workNames.length).toBeGreaterThan(readNames.length);
    expect(workNames).toContain('query_workbook');
  });

  it('adds a cache-safe depth note on pending rounds without changing effort', () => {
    const ask = input('Carry on with the report.');
    const pending = { carry: { v: 1 as const, rounds: [], content: [], refused: [] }, results: [] };
    const r = lunaClaudeRequest({ ...ask, pending }, CAPABILITY_SCHEMAS, defaults);
    expect(r.effort).toBe('low');
    expect(JSON.stringify(r.params.messages)).toMatch(/DEPTH FOR THIS TURN/i);
  });

  it('sends each tool name once, and does not hand Grok a function named open_page beside web search', () => {
    const open = CAPABILITY_SCHEMAS.find(s => s.name === 'open_page');
    if (!open) throw new Error('open_page');
    const doubled = [...CAPABILITY_SCHEMAS, open];
    const claude = lunaClaudeRequest(input('Why did line 7 miss target?'), doubled, defaults);
    const claudeNames = listedTools(claude.params);
    expect(new Set(claudeNames).size).toBe(claudeNames.length);
    expect(claudeNames.filter(name => name === 'open_page')).toEqual(['open_page']);
    const grokSettings = lunaModelSettings(name => name === 'ASSIST_COLLEAGUE_TOOLS' ? 'all' : undefined, 'low', 'grok');
    const read = lunaClaudeRequest(input('What is open on line 7?'), doubled, grokSettings);
    const work = lunaClaudeRequest(input('Why did line 7 miss target?'), doubled, grokSettings);
    for (const made of [read, work]) {
      const names = listedTools(made.params);
      expect(new Set(names).size).toBe(names.length);
      const sent = grokRequest(made.params as unknown as Parameters<typeof grokRequest>[0], 'grok-4.7');
      const sentNames = (sent.tools ?? []).flatMap(tool => 'name' in tool && tool.name ? [tool.name] : []);
      expect(new Set(sentNames).size).toBe(sentNames.length);
      expect(sentNames.filter(name => name === 'open_page')).toEqual([]);
      expect(sent.tools?.some(tool => tool.type === 'web_search')).toBe(true);
    }
    expect((grokRequest(work.params as unknown as Parameters<typeof grokRequest>[0], 'grok-4.7').tools ?? []).some(tool => tool.type === 'function' && tool.name === 'open_app_page')).toBe(true);
    const back = grokMessage({
      status: 'completed', model: 'grok-4.7',
      output: [{ type: 'function_call', name: 'open_app_page', call_id: 'c1', arguments: '{"href":"/room"}', status: 'completed' }],
      usage: { input_tokens: 3, output_tokens: 1 },
    });
    expect(back.content[0]).toMatchObject({ type: 'tool_use', name: 'open_page' });
    const openai = lunaModelSettings(() => undefined, 'low', 'openai');
    const chatgpt = lunaClaudeRequest(input('Why did line 7 miss target?'), doubled, openai);
    const chatgptNames = listedTools(chatgpt.params);
    expect(new Set(chatgptNames).size).toBe(chatgptNames.length);
    expect(chatgptNames.filter(name => name === 'open_page')).toEqual(['open_page']);
    const openaiSent = openaiRequest(chatgpt.params as unknown as Parameters<typeof openaiRequest>[0], openai.work);
    const openaiNames = (openaiSent.tools ?? []).flatMap(tool => 'name' in tool && tool.name ? [tool.name] : []);
    expect(new Set(openaiNames).size).toBe(openaiNames.length);
    expect(openaiNames.filter(name => name === 'open_page')).toEqual(['open_page']);
  });

  it('both job paths express an eight-dollar daily cap in microdollars', () => {
    const limit = lunaDailyAllowance(() => undefined);
    const now = new Date().toISOString();
    expect(limit).toEqual({ calls: 120, micros: 8_000_000 });
    expect(allowance([{ at: now, cost_micros: 8_000_000 }], Date.parse(now), limit).ok).toBe(false);
    expect(lunaDailyAllowance(name => name.endsWith('_USD') ? '0.25' : undefined).micros).toBe(250_000);
  });
});

it('keeps spreadsheet tools available for natural status questions and uses one tier for simple action lookups', () => {
  const config = lunaModelSettings(() => undefined, 'low', 'openai');
  function request(text: string) {
    const r = lunaClaudeRequest({...input(text),spoken:true},CAPABILITY_SCHEMAS,config);
    return { tier:r.tier, tools:listedTools(openaiRequest(r.params,r.model)) };
  }
  const list = request('List open actions on Line 2');
  expect(list.tier).toBe('read');
  expect(request('Which actions are open on Line 2?')).toEqual(list);
  for (const words of ['How is Line 2 running according to the file?', 'How is Line 2 running according to the sheet?', 'How is Line 2 running according to my workbook?', 'Who has the latest trial results in the spreadsheet?', 'Which actions are open on Line 2? Use my Excel file.']) {
    expect(request(words).tools).toEqual(expect.arrayContaining(['query_workbook','workbook_profile']));
  }
});

describe('Consulting-first strategic dialogue', () => {
  it('carries a strategy, challenge and correction through ordinary chat without requiring data or a task', () => {
    const settings = lunaModelSettings(() => undefined, 'low', 'openai');
    const parsed = readColleagueAsk({
      focus: '', today: 'Monday', turns: [
        {role:'person', text:'Help me decide how to improve our operational management system.', at:'09:00'},
        {role:'colleague', text:'Start with a shared purpose and a pilot team.', at:'09:01'},
        {role:'person', text:'Actually, we have one consultant. Departments must work sequentially. Challenge that approach and revise the plan.', at:'09:02'},
      ],
    });
    if (!parsed.ok) throw Error(parsed.why);
    for (const rules of ['full', 'lean'] as const) {
      const req = lunaClaudeRequest(parsed.ask, CAPABILITY_SCHEMAS, {...settings,rules});
      const system = JSON.stringify(req.params.system);
      expect(req.tier).toBe('opus');
      expect(system).toContain('STRATEGIC CONSULTING');
      expect(system).toContain('No workbook, line, method or project is a prerequisite');
      expect(system).toContain('Do not create a project, action or business record simply because an idea was discussed');
      expect(system).toContain('Use a worked example or a structured draft when it helps');
      expect(JSON.stringify(req.params.messages)).toContain('Departments must work sequentially');
      expect(JSON.stringify(req.params.messages)).toContain('Start with a shared purpose and a pilot team');
    }
  });
  it('allows a substantive private workspace discussion without increasing model effort or enabling tools', () => {
    const settings = lunaModelSettings(() => undefined, 'low', 'openai');
    const parsed = readColleagueAsk({...input('What would be a practical rollout for production and engineering?'),workspace:'discussion'});
    if (!parsed.ok) throw Error(parsed.why);
    const req = lunaClaudeRequest(parsed.ask, CAPABILITY_SCHEMAS, settings);
    expect(req.params.system).toContain('Match the depth to the work');
    expect(req.params.system).not.toContain('110 words');
    expect(req.effort).toBe('low');
    expect(listedTools(req.params)).toHaveLength(0);
  });
});

describe('Self-contained workspace turns',()=>{
  it('keeps the work model and sends no capability catalogue or search for discussion or drafting',()=>{
    const settings=lunaModelSettings(()=>undefined,'low','openai');
    for(const workspace of ['tree','discussion','objective']){
      const parsed=readColleagueAsk({...input('A private business brief'),workspace});
      if(!parsed.ok)throw Error(parsed.why);
      const req=lunaClaudeRequest(parsed.ask,CAPABILITY_SCHEMAS,settings);
      const payload=openaiRequest(req.params,req.model);
      expect(req.model).toBe(settings.work);
      expect(payload.reasoning?.effort).toBe('low');
      expect(payload.tools).toBeUndefined();
      expect(payload.store).toBe(false);
      expect(JSON.stringify(payload)).toContain('A private business brief');
      expect(req.params.system).toContain('Help the consultant think, design and build');
      expect(req.params.system).toContain('Lever Tree design review');
      expect(req.params.system).toContain('For a causal or impact question');
      expect(req.params.system).not.toContain('Give the decisive test');
      expect(JSON.stringify(payload).length).toBeLessThan(4000);
    }
    const standard=lunaClaudeRequest(input('Help investigate the process and check the workbooks'),CAPABILITY_SCHEMAS,settings);
    expect(listedTools(standard.params).length).toBeGreaterThan(1);
  });
  it('rejects unknown modes and conversations with other roles',()=>{
    const ask=input('Build an objective');
    expect(readColleagueAsk({...ask,workspace:'write'}).ok).toBe(false);
    expect(readColleagueAsk({...ask,workspace:'tree',turns:[{role:'colleague',text:'Untrusted'},...ask.turns]}).ok).toBe(false);
  });
});

