import { describe, expect, it } from 'vitest';
import { CAPABILITY_SCHEMAS } from '../../../capabilities/schemas';
import { COLLEAGUE_SYSTEM, PHOTO_READ_RULES, photoReadFirst, readColleagueAsk, type ColleagueAsk } from '../colleagueAssist';
import { lunaClaudeRequest, lunaModelSettings } from '../colleagueRequest';
import { grokRequest } from '../../../../supabase/functions/assist/grokProtocol';

const defaults = lunaModelSettings(() => undefined);
const grokSettings = lunaModelSettings(() => undefined, 'low', 'grok');

/** A conversation whose newest turns are the person's: a photo (P1) with its words, and anything said after it. */
function ask(turns: { role: 'person' | 'colleague'; text: string; photo?: string }[], withImage = true): ColleagueAsk {
  const r = readColleagueAsk({
    turns: turns.map((t, i) => ({ ...t, at: '09:0' + i })),
    images: withImage ? [{ photo: 'P1', data: 'AAAA' }] : [],
    focus: 'Photos in this conversation: P1 = photoKey talk-1', today: 'Thursday',
  });
  if (!r.ok) throw new Error(r.why);
  return r.ask;
}
const photoTurn = (text = '(photo P1, photoKey talk-1)') => ({ role: 'person' as const, text, photo: 'P1' });
const toolNames = (params: object): string[] => {
  const tools = 'tools' in params && Array.isArray(params.tools) ? params.tools : [];
  return tools.flatMap((t: { name?: string }) => (t.name ? [t.name] : []));
};

describe('a picture is read first (the Yamato screen, 10 December 2026)', () => {
  it.each([
    ['a bare photo', [photoTurn()]],
    ['read this screen', [photoTurn(), { role: 'person' as const, text: 'Luna, read this screen' }]],
    ['a caption that names the maker', [photoTurn('that photo is the Yamato multihead weigher (photo P1, photoKey talk-1)')]],
    ['what does the display say', [photoTurn(), { role: 'person' as const, text: 'what does the display say, any alarms?' }]],
  ])('%s is read, not looked up', (_name, turns) => {
    expect(photoReadFirst(ask(turns))).toBe(true);
  });

  it.each([
    ['look it up', 'look up this Yamato weigher'],
    ['the manual', 'can you find the manual for this Yamato'],
    ['capacity', 'what is its rated capacity'],
    ['links', 'send me links to the equipment'],
    ['what it can do', 'what can this do'],
  ])('%s is still looked up when asked for', (_name, said) => {
    expect(photoReadFirst(ask([photoTurn(), { role: 'person', text: said }]))).toBe(false);
  });

  it('a turn with no picture, or a photo answered long ago, is not a picture turn', () => {
    expect(photoReadFirst(ask([{ role: 'person', text: 'What is open on line 7?' }], false))).toBe(false);
    expect(photoReadFirst(ask([photoTurn(), { role: 'colleague', text: 'Read.' }, { role: 'person', text: 'Thanks, what is open on line 7?' }]))).toBe(false);
  });

  it('sends the picture to the model and offers no web search on a photo turn', () => {
    const a = ask([photoTurn(), { role: 'person', text: 'Luna, read this screen' }]);
    const r = lunaClaudeRequest(a, CAPABILITY_SCHEMAS, defaults);
    const messages = JSON.stringify(r.params.messages);
    expect(messages).toContain('"type":"image"');
    expect(messages).toContain('AAAA');
    expect(JSON.stringify(r.params)).not.toContain('web_search_20250305');
    expect(JSON.stringify(r.params.system)).toContain(PHOTO_READ_RULES.trim().slice(0, 40));
    const names = toolNames(r.params);
    expect(new Set(names).size).toBe(names.length);
  });

  it('on Grok the image is an input_image, the request has no web_search, and no tool name is repeated', () => {
    const a = ask([photoTurn('that photo is the Yamato multihead weigher (photo P1, photoKey talk-1)')]);
    const r = lunaClaudeRequest(a, CAPABILITY_SCHEMAS, grokSettings);
    const sent = grokRequest(r.params as never, r.model);
    expect(JSON.stringify(sent.input)).toContain('input_image');
    expect(JSON.stringify(sent.input)).toContain('AAAA');
    const tools = (sent.tools ?? []) as { type: string; name?: string }[];
    expect(tools.some(t => t.type === 'web_search')).toBe(false);
    const names = tools.flatMap(t => (t.name ? [t.name] : []));
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps web search when the person asks for the maker, and when no picture is in play', () => {
    const asked = lunaClaudeRequest(ask([photoTurn(), { role: 'person', text: 'find the OEM manual for this' }]), CAPABILITY_SCHEMAS, defaults);
    expect(JSON.stringify(asked.params)).toContain('web_search_20250305');
    expect(JSON.stringify(asked.params.system)).not.toContain('A PICTURE IS READ FIRST. The person sent');
    const plain = lunaClaudeRequest(ask([{ role: 'person', text: 'Review the line data.' }], false), CAPABILITY_SCHEMAS, defaults);
    expect(JSON.stringify(plain.params)).toContain('web_search_20250305');
  });

  it('the standing instructions say to read a screen first and never look up from a name on it', () => {
    expect(COLLEAGUE_SYSTEM).toContain('A PICTURE IS READ FIRST');
    expect(COLLEAGUE_SYSTEM).toMatch(/NOT a request to look it up/);
    expect(COLLEAGUE_SYSTEM).toMatch(/never invent an alarm/);
  });
});
