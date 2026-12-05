/* LUNA DOES NOT HEAR HERSELF (10 November — Rowland: "When the AI speaks it hears its own voice, this then causes issues"):
 * the phone's own microphone is never taken for a headset, her late words after she stops are known as hers, and a short
 * real answer just after her question is still the person's. */
import { describe, expect, it } from 'vitest';
import { isEcho, isEchoTail } from '../speech';
import { DEFAULT_PREFS, isHeadset, listenWhileSpeaking } from '../voicePrefs';

describe('the phone’s own microphone is not a headset', () => {
  it('Android’s built-in names are never a headset — hands-free is available on the built-in speaker', () => {
    for (const l of ['Headset earpiece', 'Speakerphone', 'Default', 'Built-in Microphone', 'Communications - Default', 'Internal Speaker']) expect(isHeadset(l)).toBe(false);
    expect(listenWhileSpeaking(DEFAULT_PREFS, { headset: false, known: false })).toBe(true);
    expect(listenWhileSpeaking({ talkOver: 'off' }, { headset: true, known: true })).toBe(false);
    expect(listenWhileSpeaking({ talkOver: 'headset' }, { headset: isHeadset('Headset earpiece'), known: true })).toBe(false);
  });
  it('a headset the person wears is one', () => {
    for (const l of ['Bluetooth headset', 'Galaxy Buds2 Pro (Bluetooth)', 'AirPods Pro', 'Wired headset', 'Jabra Evolve hands-free']) expect(isHeadset(l)).toBe(true);
  });
});

describe('her own words, late after she stops', () => {
  const said = 'The wrapper has stopped twice this shift. Is it the wrapper or the filler that worries you most?';
  it('a run of her words in her order is hers', () => {
    expect(isEchoTail('the filler that worries you most', said)).toBe(true);
    expect(isEchoTail('worries you', said)).toBe(false);
    expect(isEchoTail('you most', said)).toBe(true);
    expect(isEchoTail('most', said)).toBe(true);
  });
  it('recognises playback after a transcription change while preserving an interruption', () => {
    for (const heard of ['the wrapper stopped twice this shift', 'the wrapper had stopped twice this shift', 'the wrapper has just stopped twice this shift']) {
      expect(isEcho(heard, said)).toBe(true);
    }
    expect(isEcho('the wrapper has stopped again', said)).toBe(false);
    expect(isEcho('Luna stop', said)).toBe(false);
    expect(isEcho('Luna stop', 'To interrupt me say Luna, stop.')).toBe(true);
  });
  it('keeps an interruption that changes a fact even when most words match the playback', () => {
    for (const [heard, playback] of [
      ['the sealer is not running', 'The sealer is running.'],
      ['line B is running', 'Line A is running.'],
      ['the sealer lost fifteen minutes', 'The sealer lost fifty minutes.'],
      ['no the sealer is running', 'The sealer is running.'],
      ['the sealer is running again', 'The sealer is running.'],
    ]) {
      expect(isEcho(heard, playback), heard).toBe(false);
      expect(isEchoTail(heard, playback), heard).toBe(false);
    }
    expect(isEchoTail('the sealer is running', 'The sealer is running.')).toBe(true);
  });
  it('a short real answer that shares her words is the person’s', () => {
    expect(isEchoTail('the wrapper', said)).toBe(false);
    expect(isEchoTail('the filler', said)).toBe(false);
    expect(isEchoTail('yes do it', said)).toBe(false);
    expect(isEchoTail('it stopped on the wrapper again after the reel change', said)).toBe(false);
  });
  it('while she speaks, her words heard back are hers and the person talking over her is not', () => {
    expect(isEcho('twice this shift is it the wrapper', said)).toBe(true);
    expect(isEcho('no hold on I meant line three', said)).toBe(false);
  });
});
