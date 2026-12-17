import { afterEach, describe, expect, it, vi } from 'vitest';
import { lunaSpeechBody } from '../../lib/openaiAudio';
import { speechGain } from '../speechLevel';
import { canSpeak, onPlaybackIssue, playbackHelp, prefersLunaVoice, setLunaSpeaker, speak, speakGreeting, stopSpeaking } from '../voice';

describe('Luna’s own voice', () => {
  afterEach(() => { setLunaSpeaker(null); stopSpeaking(); vi.unstubAllGlobals(); });

  it('can play Luna without browser speech and reports a failed fallback', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', { getItem: () => '{}' });
    const issue = vi.fn();
    const off = onPlaybackIssue(issue);
    try {
      const finished = vi.fn();
      setLunaSpeaker(() => ({cancel: vi.fn(), result: Promise.resolve('done')}));
      expect(canSpeak()).toBe(true);
      speak('Line two.', finished);
      await vi.waitFor(() => expect(finished).toHaveBeenCalledWith(true));
      expect(issue).not.toHaveBeenCalledWith(playbackHelp);
      setLunaSpeaker(() => ({cancel: vi.fn(), result: Promise.resolve('fail')}));
      speak('Line three.', finished);
      await vi.waitFor(() => expect(finished).toHaveBeenLastCalledWith(false));
      expect(issue).toHaveBeenLastCalledWith(playbackHelp);
    } finally { off(); }
  });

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

  it('uses installed speech for a greeting only and respects explicit selection', async () => {
    const installed = {name:'Hazel', voiceURI:'local',lang:'en-GB',localService:true};
    const remote = {...installed,voiceURI:'chosen',localService:false};
    let pref = '{}';
    const spoken: SpeechSynthesisUtterance[] = [];
    const synth = {speaking:false,cancel:vi.fn(),getVoices:()=>[remote,installed],speak:(u:SpeechSynthesisUtterance)=>spoken.push(u)};
    vi.stubGlobal('window',{speechSynthesis:synth});
    vi.stubGlobal('SpeechSynthesisUtterance',class {constructor(public text:string){}});
    vi.stubGlobal('localStorage',{getItem:()=>pref});
    const cloud=vi.fn(()=>({cancel:vi.fn(),result:Promise.resolve('done' as const)}));
    setLunaSpeaker(cloud);
    speakGreeting('Hello. What’s first?');
    expect(spoken[0].voice).toBe(installed);
    stopSpeaking();
    spoken[0].onerror?.({} as SpeechSynthesisErrorEvent);
    expect(cloud).not.toHaveBeenCalled();
    speak('Check the seal.');
    expect(cloud).toHaveBeenCalledTimes(1);
    speakGreeting('Morning.');
    spoken[1].onerror?.({} as SpeechSynthesisErrorEvent);
    expect(cloud).toHaveBeenCalledTimes(2);
    synth.getVoices=()=>[remote];
    speakGreeting('Good evening.');
    expect(cloud).toHaveBeenCalledTimes(3);
    pref=JSON.stringify({voiceURI:'chosen'});
    synth.getVoices=()=>[remote,installed];
    speakGreeting('Hi.');
    expect(spoken[2].voice).toBe(remote);
    expect(cloud).toHaveBeenCalledTimes(3);
  });

  it('offers fast fallback only with installed English speech, using the same voice after a stall',async()=>{
    const local={name:'Hazel',lang:'en-GB',voiceURI:'device',localService:true};
    const remote={...local,voiceURI:'online',localService:false};
    const speakOnDevice=vi.fn();
    let voices=[remote,local];
    vi.stubGlobal('window',{speechSynthesis:{speaking:false,cancel:vi.fn(),getVoices:()=>voices,speak:speakOnDevice}});
    vi.stubGlobal('SpeechSynthesisUtterance',class {});
    vi.stubGlobal('localStorage',{getItem:()=>'{}'});
    const speaker=vi.fn(()=>({cancel:vi.fn(),result:Promise.resolve('fail' as const)}));
    setLunaSpeaker(speaker);
    speak('Compare the stops.');
    await vi.waitFor(()=>expect(speakOnDevice).toHaveBeenCalledTimes(1));
    expect(speaker).toHaveBeenCalledWith(expect.any(String),expect.any(Number),expect.objectContaining({localReady:true}));
    expect(speakOnDevice.mock.calls[0][0].voice).toBe(local);
    stopSpeaking();
    voices=[remote];
    speak('Follow the same batch.');
    await Promise.resolve();
    expect(speaker).toHaveBeenLastCalledWith(expect.any(String),expect.any(Number),expect.objectContaining({localReady:false}));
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

describe('Sentence level', () => {
  const gain = (...channels: Float32Array<ArrayBuffer>[]) => speechGain({
    numberOfChannels: channels.length, sampleRate: 1000, getChannelData: i => channels[i]
  });
  const level = (x: number) => new Float32Array(1000).fill(x);
  it('rejects silence, noise below threshold and invalid samples', () => {
    expect(gain(level(0))).toBe(0);
    expect(gain(level(.0001))).toBe(0);
    expect(gain(level(.03),level(NaN))).toBe(0);
  });
  it('limits the lift and ignores pauses and empty channels', () => {
    expect(gain(level(.02))).toBe(4);
    expect(gain(level(.2))).toBe(1);
    const padded = level(0);
    padded.fill(.0625, 40, 80);
    expect(gain(padded, level(0))).toBe(2);
  });
  it('leaves headroom for isolated peaks across both channels', () => {
    const second = level(.01);
    second[20] = .72;
    expect(gain(level(.01), second)).toBeCloseTo(.89/.72);
    second[20] = .98;
    expect(gain(level(.01), second)).toBe(1);
  });
});
