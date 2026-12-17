/* THE VOICE CONVERSATION'S PURE PARTS (colleague/speech, docs/VOICE.md): what is said out loud, in what pieces, when a pause is the
 * end of a turn, the spoken commands, the echo, and the states moved only by events. And the voice's queue (colleague/voice) on a
 * fake speech synthesis: pieces said in order, one Stop cutting every one. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { wordCount } from '../job';
import { afterProgress, forSpeech, isEcho, nextChunks, speechChunks, SPOKEN_WORD_CAP, turnEnd, turnWait, voiceOpening, voiceCommand, voiceStep, VOICE_STATES, type VoiceEvent, type VoiceState } from '../speech';

describe('forSpeech — the words a person hears, nothing of how the app works inside', () => {
  it('takes out markdown, ids, links, JSON, the Suggestions line and thread tags; a list item a sentence', () => {
    const reply = [
      'There are **4 open problems** on [Line 7](/lines/abc) [thread 3f2a]:',
      '- the wrapper film breaks',
      '- the labeller skews',
      'Record 8e2b7c1e-1234-4abc-9def-0123456789ab is the latest. See https://faultline.opexelevate.co.uk/x.',
      '```json\n{"lineId":"w1"}\n```',
      'Suggestions: Show me Line 3 | Park this',
    ].join('\n');
    const s = forSpeech(reply);
    expect(s).toBe('There are 4 open problems on Line 7: the wrapper film breaks. the labeller skews. Record is the latest. See.');
    expect(s).not.toMatch(/Suggestions|thread|```|lineId|http|\*\*|8e2b7c1e/);
  });
});

describe('speechChunks and nextChunks — said a sentence at a time', () => {
  it('a short first piece, whole sentences, never cut at e.g. or 2.5', () => {
    const c = speechChunks('Yes. The changeover is about 2.5 hours, e.g. on the filler. That is long for a line like this, because the cleaning waits for the fitter every time. We should time it element by element.');
    expect(c[0]).toBe('Yes. The changeover is about 2.5 hours, e.g. on the filler.');
    expect(c.join(' ')).toContain('We should time it element by element.');
    expect(c.every(x => x.length <= 220)).toBe(true);
  });
  it('a reply still being written gives only its finished sentences; done, the rest', () => {
    const a = nextChunks('Line 4 has two open problems. The film', 0, false);
    expect(a.chunks).toEqual(['Line 4 has two open problems.']);
    const b = nextChunks('Line 4 has two open problems. The film breaks twice a shift.', a.upTo, false);
    expect(b.chunks).toEqual([]);   /* the last sentence waits for what comes after it */
    const c = nextChunks('Line 4 has two open problems. The film breaks twice a shift.', a.upTo, true);
    expect(c.chunks).toEqual(['The film breaks twice a shift.']);
  });
  it('a one-word Yes. waits for the next sentence while the reply is still being written', () => {
    expect(nextChunks('Yes. The changeover', 0, false).chunks).toEqual([]);
    const ready = nextChunks('Yes. The changeover is about 2.5 hours, e.g. on the filler. That is long.', 0, false);
    expect(ready.chunks).toEqual(['Yes. The changeover is about 2.5 hours, e.g. on the filler.']);
  });
});

describe('the ear cap — eighty words, the screen keeps the rest', () => {
  const long = Array.from({ length: 12 }, (_, i) => `Sentence ${i + 1} says the filler lost two minutes on the wrapper and the labeller.`).join(' ');
  it('a spoken reply is at most the cap, and it ends on a sentence', () => {
    const said = speechChunks(long).join(' ');
    expect(wordCount(said)).toBeLessThanOrEqual(SPOKEN_WORD_CAP);
    expect(said.endsWith('.')).toBe(true);
    expect(said).not.toMatch(/Sentence 12/);
    expect(forSpeech(long).length).toBeGreaterThan(said.length);
  });
  it('a reply still being written stops at the cap and does not hand the rest to the voice', () => {
    const n = nextChunks(long, 0, false);
    const said = n.chunks.join(' ');
    expect(wordCount(said)).toBeLessThanOrEqual(SPOKEN_WORD_CAP);
    expect(n.upTo).toBe(forSpeech(long).length);
    expect(nextChunks(long, n.upTo, true).chunks).toEqual([]);
  });
});

describe('turnEnd — a pause to think is not the end of a turn', () => {
  it('only answers complete spoken checks locally and keeps unfinished questions open',()=>{
    for(const text of ['Hello Luna, can you hear me?', 'Can you hear me now, Luna?', 'Hey, Luna. Are you there?', 'Hi Luna, how are you today?']){
      expect(voiceOpening(text)).toBeTruthy();
      expect(turnWait({final:text,interim:''},0)).toBe(600);
      expect(turnWait({final:text,interim:''},0,'long')).toBe(3000);
    }
    for(const text of ['Hello Luna, are you there for the night shift?', 'Can you hear me over the motor?', 'How are you calculating waste?', 'Can you hear me? Make the plan.']){
      expect(voiceOpening(text)).toBeUndefined();
    }
    expect(turnWait({final:'What changed on the press?',interim:''},0)).toBe(1000);
    expect(turnWait({final:'What changed on the press?',interim:''},0,'long')).toBe(3000);
    expect(turnEnd({final:'What changed on the press?',interim:'after'},1200)).toBe('wait');
    expect(turnEnd({final:'What changed at the?',interim:''},1200)).toBe('wait');
  });
  it('waits while words are still forming, ends after the pause chosen, longer after "and", shorter after "yes"', () => {
    expect(turnEnd({ final: 'Line four', interim: 'has' }, 3000)).toBe('wait');
    expect(turnEnd({ final: 'Look at line four', interim: '' }, 1700)).toBe('wait');
    expect(turnEnd({ final: 'Look at line four', interim: '' }, 1800)).toBe('end');
    expect(turnEnd({ final: 'Look at line four and', interim: '' }, 2500)).toBe('wait');
    expect(turnEnd({ final: 'Look at line four and', interim: '' }, 3300)).toBe('end');
    expect(turnWait({ final: 'Hello, Luna!', interim: '' }, 0)).toBe(600);
    expect(turnWait({ final: 'Hi.', interim: '' }, 0, 'long')).toBe(3000);
    expect(turnEnd({ final: 'Hello', interim: 'can you' }, 700)).toBe('wait');
    expect(turnEnd({ final: 'Hello Luna, check the line', interim: '' }, 700)).toBe('wait');
    expect(turnEnd({ final: 'yes', interim: '' }, 900)).toBe('end');
    expect(turnEnd({ final: 'Look at line four', interim: '' }, 1200, 'short')).toBe('end');
    expect(turnEnd({ final: 'Look at line four', interim: '' }, 2500, 'long')).toBe('wait');
    expect(turnEnd({ final: '', interim: '' }, 9000)).toBe('wait');
    /* a phone that never finalises the last words is waited out, not hung on */
    expect(turnEnd({ final: '', interim: 'line four' }, 4500)).toBe('end');
    expect(turnWait({ final: 'Look at line four', interim: '' }, 0)).toBe(1800);
  });
});

describe('voiceCommand and isEcho', () => {
  it('stop and end only as whole phrases', () => {
    expect(voiceCommand('Stop.')).toBe('stop');
    expect(voiceCommand('Hey Luna, please stop talking.')).toBe('stop');
    expect(voiceCommand('Luna, stop!')).toBe('stop');
    expect(voiceCommand('Luna, stop the line when it jams')).toBeNull();
    expect(voiceCommand('hold on')).toBe('stop');
    expect(voiceCommand('End the conversation')).toBe('end');
    expect(voiceCommand('stop the filler when it jams')).toBeNull();
  });
  it('its own voice coming back is told from the person', () => {
    expect(isEcho('there are several figures in the report', 'There are several different figures in the report.')).toBe(true);
    expect(isEcho('check a different machine on the line', 'Check a machine on the line.')).toBe(false);
    expect(isEcho('the carton sealer is not running', 'The carton sealer is running.')).toBe(false);
    expect(isEcho('the sealer is running', 'The sealer is not running.')).toBe(false);
    expect(isEcho('the wrapper film breaks twice', 'Line 7 has two open problems: the wrapper film breaks twice a shift.')).toBe(true);
    expect(isEcho('no I meant line three', 'Line 7 has two open problems: the wrapper film breaks twice a shift.')).toBe(false);
  });
});

describe('voiceStep — the states move only on events', () => {
  const run = (from: VoiceState, evs: VoiceEvent[]) => evs.reduce(voiceStep, from);
  it('a whole turn: open, listen, hear, end the turn, think, speak, listen again', () => {
    const seen: VoiceState[] = [];
    let s: VoiceState = 'ended';
    for (const e of [{ type: 'open' }, { type: 'ready' }, { type: 'heard', words: 'line four' }, { type: 'turn-end' }, { type: 'reply-words' }, { type: 'speak-start' }, { type: 'speak-end' }] as VoiceEvent[]) { s = voiceStep(s, e); seen.push(s); }
    expect(seen).toEqual(['initialising', 'listening', 'transcribing', 'processing', 'preparing', 'speaking', 'listening']);
    expect(seen.every(x => (VOICE_STATES as readonly string[]).includes(x))).toBe(true);
  });
  it('interrupted, muted, a dropped signal recovered, a refusal an error; a late event changes nothing; closed is closed', () => {
    expect(run('speaking', [{ type: 'interrupt' }, { type: 'ready' }])).toBe('listening');
    expect(run('listening', [{ type: 'mute' }])).toBe('idle');
    expect(run('listening', [{ type: 'trouble', fatal: false }, { type: 'recovered' }])).toBe('listening');
    expect(run('listening', [{ type: 'trouble', fatal: true }])).toBe('error');
    expect(run('listening', [{ type: 'speak-end' }])).toBe('listening');
    expect(run('processing', [{ type: 'heard', words: 'x' }])).toBe('processing');
    expect(run('speaking', [{ type: 'close' }, { type: 'ready' }])).toBe('ended');
  });
});

/* the queue on a fake speech synthesis */
describe('the voice’s queue', () => {
  let said: string[] = [];
  let live: { onend?: () => void; text: string } | null = null;
  beforeEach(() => {
    said = []; live = null;
    vi.resetModules();
    class U { text: string; onend?: () => void; onerror?: () => void; onboundary?: () => void; voice?: unknown; lang = ''; rate = 1; constructor(t: string) { this.text = t; } }
    vi.stubGlobal('SpeechSynthesisUtterance', U);
    vi.stubGlobal('window', { speechSynthesis: { speak: (u: U) => { said.push(u.text); live = u; }, cancel: () => { live = null; }, getVoices: () => [], speaking: false } });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  });
  it('says the pieces in order, finishes when closed, and one stop cuts every piece left', async () => {
    const v = await import('../voice');
    const done: boolean[] = [];
    v.queueStart(f => done.push(f));
    v.queuePush('First sentence.'); v.queuePush('Second sentence.');
    expect(said).toEqual(['First sentence.']);
    live?.onend?.();
    /* a breath between two sentences (colleague/delivery) — still speaking through it, so nothing takes it for the end */
    expect(said).toEqual(['First sentence.']);
    expect(v.isSpeaking()).toBe(true);
    await new Promise(r => setTimeout(r, 450));
    expect(said).toEqual(['First sentence.', 'Second sentence.']);
    v.queueClose();
    live?.onend?.();
    expect(done).toEqual([true]);
    v.queueStart(f => done.push(f));
    v.queuePush('Third.'); v.queuePush('Fourth.');
    live?.onend?.();
    expect(v.isSpeaking()).toBe(true);
    v.stopSpeaking();
    expect(v.isSpeaking()).toBe(false);
    await new Promise(r => setTimeout(r, 450));
    expect(done).toEqual([true, false]);
    expect(said).toEqual(['First sentence.', 'Second sentence.', 'Third.']);
    expect(v.queueActive()).toBe(false);
  });
});

describe('a spoken result replaces progress', () => {
  const progress = 'I’ll check **both sheets**. Then I’ll save the dashboard.';
  const answer = 'Your dashboard is in Artifacts. Open it to view the figures.';
  it('starts a short answer from its first word even after a longer progress message', () => {
    const offset = afterProgress(progress, forSpeech(progress).length);
    expect(nextChunks('Saved in Artifacts.', offset, true).chunks).toEqual(['Saved in Artifacts.']);
  });
  it('does not repeat the first sentence if it was already streamed', () => {
    const streamed = nextChunks(progress + '\n\n' + answer, 0, false);
    const offset = afterProgress(progress, streamed.upTo);
    expect(nextChunks(answer, offset, true).chunks).toEqual(['Open it to view the figures.']);
  });
});
