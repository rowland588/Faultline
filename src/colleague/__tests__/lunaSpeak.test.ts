import { afterEach, describe, expect, it, vi } from 'vitest';
import { lunaSpeechBody } from '../../lib/openaiAudio';
import { prefersLunaVoice, setLunaSpeaker, speak, stopSpeaking } from '../voice';

describe('Luna’s own voice', () => {
  afterEach(() => { setLunaSpeaker(null); stopSpeaking(); });

  it('asks the speech API for the OpenAI voice and nothing else', () => {
    const body = lunaSpeechBody('Line 10 is where the money sits.', 0.5);
    expect(body.voice).toBe('coral');
    expect(body.model).toBe('gpt-4o-mini-tts');
    expect(body.input).toBe('Line 10 is where the money sits.');
    expect(body.speed).toBe(0.7);
    expect(body.response_format).toBe('mp3');
    expect(JSON.stringify(body)).not.toMatch(/api[_-]?key/i);
  });

  it('uses her voice unless a phone voice was chosen', () => {
    expect(prefersLunaVoice(undefined)).toBe(true);
    expect(prefersLunaVoice('')).toBe(true);
    expect(prefersLunaVoice('xai:luna')).toBe(true);
    expect(prefersLunaVoice('Microsoft Hazel')).toBe(false);
  });

  it('says a sentence with the armed speaker, not the phone', async () => {
    const said: string[] = [];
    const synth = { speaking: false, cancel: vi.fn(), getVoices: () => [], speak: vi.fn() };
    vi.stubGlobal('window', { speechSynthesis: synth });
    vi.stubGlobal('localStorage', { getItem: () => '{}', setItem: () => undefined });
    setLunaSpeaker((words, speed) => {
      said.push(`${words}@${speed}`);
      return { cancel: () => undefined, result: Promise.resolve('done') };
    });
    let finished: boolean | undefined;
    speak('Line 10.', ok => { finished = ok; });
    await vi.waitFor(() => expect(finished).toBe(true));
    expect(said[0]).toMatch(/^Line 10\./);
    expect(synth.speak).not.toHaveBeenCalled();
  });
});
