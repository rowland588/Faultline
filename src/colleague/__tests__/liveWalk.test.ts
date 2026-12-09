import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LiveWalkBar } from '../LiveWalkBar';
import {
  CONTINUING, STOPPING, attachPhotoCaption, decideWalk, isLongMonologue, photoFit, readWalkCue, shouldShrinkPhoto,
  walkClock, walkPhotoLine, walkPhotoRecord, walkReceipt, walkStatus, walkVoiceStep, type WalkVoiceMode,
} from '../liveWalk';

const at = new Date(2026, 11, 9, 9, 14, 0).getTime();

describe('walk phrases', () => {
  it('hears Luna stop, Luna continue, and the listen lines', () => {
    for (const line of ['Luna stop', 'Luna, stop', 'stop Luna', 'Hey Luna, stop', 'Luna please stop', 'Stop, Luna', 'Luna, stop!', 'Luna, stop talking', 'Luna, stop speaking']) {
      expect(readWalkCue(line).kind, line).toBe('stop');
    }
    for (const line of ['Luna continue', 'Luna, continue', 'continue Luna', 'Hey Luna, continue', 'Luna, carry on', 'Luna please continue']) {
      expect(readWalkCue(line).kind, line).toBe('continue');
    }
    for (const line of ["don't reply, just listen", 'do not reply, just listen', 'wait', 'Wait.', "I'll talk, you listen", 'I will talk, you listen', 'Luna, just listen', 'you listen, I’ll talk', "don't reply"]) {
      expect(readWalkCue(line).kind, line).toBe('listen');
    }
  });

  it('does not treat the line, a bus stop, or a longer order as a stop', () => {
    for (const line of ['bus stop', 'the bus stop is blocked', "don't stop the line", 'stop the line', 'Luna, stop the line', 'Luna, don’t stop', 'please don’t stop the line', 'wait for the filler', "I'll talk to the engineer", 'continue the run']) {
      expect(readWalkCue(line).kind, line).not.toBe('stop');
      expect(readWalkCue(line).kind, line).not.toBe('listen');
      expect(readWalkCue(line).kind, line).not.toBe('continue');
    }
    expect(readWalkCue('bus stop').kind).toBe('none');
    expect(readWalkCue("don't stop the line").kind).toBe('none');
    expect(readWalkCue('Luna, stop the line').kind).toBe('none');
  });

  it('reads a photo caption, a recap, and a write-up, and leaves an ordinary line alone', () => {
    expect(readWalkCue('Luna, that photo is the filler jam')).toEqual({ kind: 'caption', caption: 'the filler jam' });
    expect(readWalkCue('that picture shows the guide rail')).toEqual({ kind: 'caption', caption: 'the guide rail' });
    expect(readWalkCue('Luna, what did you get?').kind).toBe('recap');
    expect(readWalkCue('Luna, write that up').kind).toBe('write');
    expect(readWalkCue('write this up').kind).toBe('write');
    expect(readWalkCue('The filler jammed on lane two').kind).toBe('none');
    expect(readWalkCue('What is the OEE?').kind).toBe('none');
  });
});

describe('the walk voice', () => {
  it('moves stop, continue, listen and a monologue, and a pause ignores someone else', () => {
    expect(walkVoiceStep('replying', 'stop')).toBe('paused');
    expect(walkVoiceStep('paused', 'continue')).toBe('replying');
    expect(walkVoiceStep('replying', 'listen')).toBe('listening');
    expect(walkVoiceStep('replying', 'monologue')).toBe('listening');
    expect(walkVoiceStep('paused', 'monologue')).toBe('paused');
    expect(walkVoiceStep('paused', 'address')).toBe('paused');
    expect(walkVoiceStep('listening', 'address')).toBe('replying');
    expect(walkVoiceStep('paused', 'aside')).toBe('paused');
    expect(walkVoiceStep('listening', 'recap')).toBe('replying');
  });

  it('says one word for stop and continue, stays silent for listen, and holds the walk', () => {
    const stopped = decideWalk('replying', 'Luna, stop');
    expect(stopped).toMatchObject({ mode: 'paused', hold: true, say: STOPPING, cue: 'stop', recap: false });
    expect(decideWalk('paused', 'Luna continue')).toMatchObject({ mode: 'replying', hold: true, say: CONTINUING, cue: 'continue' });
    expect(decideWalk('replying', "don't reply, just listen")).toMatchObject({ mode: 'listening', hold: true, cue: 'listen' });
    expect(decideWalk('listening', 'wait').say).toBeUndefined();
  });

  it('while paused, another person talking does not get a reply, including a question to Luna', () => {
    for (const line of ['Sarah, can you check the capper?', "don't stop the line", 'bus stop is by dispatch', 'Luna, what is the OEE?']) {
      const d = decideWalk('paused', line);
      expect(d.mode, line).toBe('paused');
      expect(d.hold, line).toBe(true);
      expect(d.say, line).toBeUndefined();
      expect(d.recap, line).toBe(false);
    }
  });

  it('a listen mode waits for a clear address, then answers, and a long monologue is not answered', () => {
    expect(decideWalk('listening', 'The capper is slow again').hold).toBe(true);
    expect(decideWalk('listening', 'The capper is slow again').mode).toBe('listening');
    const asked = decideWalk('listening', 'Luna, what is the OEE?');
    expect(asked.hold).toBe(false);
    expect(asked.mode).toBe('replying');
    const got = decideWalk('paused', 'Luna, what did you get?');
    expect(got).toMatchObject({ mode: 'replying', hold: true, recap: true, cue: 'recap' });
    expect(decideWalk('listening', 'Luna, write that up')).toMatchObject({ mode: 'replying', hold: false, cue: 'write' });
    const monologue = 'The filler jammed on the second lane and then the capper waited for caps. '.repeat(8);
    expect(isLongMonologue(monologue)).toBe(true);
    expect(isLongMonologue("don't stop the line")).toBe(false);
    expect(isLongMonologue('Luna, ' + monologue)).toBe(false);
    const heard = decideWalk('replying', monologue);
    expect(heard.mode).toBe('listening');
    expect(heard.hold).toBe(true);
    expect(heard.say).toBeUndefined();
  });

  it('an ordinary line while she is replying is left to the note', () => {
    const d = decideWalk('replying', 'The filler jammed on lane two');
    expect(d).toMatchObject({ mode: 'replying', hold: false, cue: 'none', recap: false });
    expect(decideWalk('replying', 'bus stop').cue).toBe('none');
    expect(walkStatus('paused')).toBe('Paused, listening');
    expect(walkStatus('listening')).toBe('Listening, not replying');
    expect(walkStatus('replying')).toBe('');
  });

  it('walks a sequence: stop, someone else, continue, listen, then what she got', () => {
    let mode: WalkVoiceMode = 'replying';
    mode = decideWalk(mode, 'stop Luna').mode;
    expect(mode).toBe('paused');
    expect(decideWalk(mode, 'Can you hear me, Luna?').hold).toBe(true);
    mode = decideWalk(mode, 'Luna, continue').mode;
    expect(mode).toBe('replying');
    mode = decideWalk(mode, "I'll talk, you listen").mode;
    expect(mode).toBe('listening');
    expect(decideWalk(mode, 'Luna, what did you get?').recap).toBe(true);
  });
});

describe('the walk controls', () => {
  it('names Stop, Continue and Photo, and says Paused, listening', () => {
    const html = renderToStaticMarkup(createElement(LiveWalkBar, { mode: 'paused', onStop: () => undefined, onContinue: () => undefined, onPhoto: () => undefined }));
    expect(html).toContain('data-walk-stop');
    expect(html).toContain('data-walk-continue');
    expect(html).toContain('data-walk-photo');
    expect(html).toContain('Paused, listening');
    expect(html).toContain('>Stop<');
    expect(html).toContain('>Continue<');
    expect(html).toContain('>Photo<');
    expect(html).toContain('aria-pressed="true"');
  });
});

describe('a photograph on the walk', () => {
  const where = { at, how: 'said' as const, line: 'Line 3', machine: 'Filler', area: 'Packing' };

  it('keeps the time, the place and the file, and puts a spoken caption on the latest photograph', () => {
    const photo = walkPhotoRecord({ id: 'p1', at, blobKey: 'talk-p1', where });
    expect(photo).toMatchObject({
      id: 'p1', at, kind: 'photo',
      media: { blobKey: 'talk-p1', mime: 'image/jpeg', capturedAt: at },
      where: { line: 'Line 3', machine: 'Filler' },
    });
    expect(photo.text).toBeUndefined();
    const earlier = walkPhotoRecord({ id: 'p0', at: at - 60_000, blobKey: 'talk-p0' });
    const said = { id: 's', at, kind: 'said' as const, text: 'The filler jammed on lane two.' };
    const attached = attachPhotoCaption([earlier, said, photo], 'the filler jam');
    expect(attached.photoId).toBe('p1');
    expect(attached.turns[0].text).toBeUndefined();
    expect(attached.turns[1].text).toBe('The filler jammed on lane two.');
    expect(attached.turns[2].text).toBe('the filler jam');
    expect(attachPhotoCaption([said], 'the filler jam').photoId).toBeUndefined();
    expect(attachPhotoCaption([{ ...photo, struck: true }], 'the filler jam').photoId).toBeUndefined();
  });

  it('puts the photograph in the write-up with the recorded time, place and caption, and adds no figure', () => {
    expect(walkClock(at)).toBe('09:14');
    const photo = { ...walkPhotoRecord({ id: 'p1', at, blobKey: 'talk-p1', where }), text: 'the filler jam' };
    const line = walkPhotoLine(photo, 'P1');
    expect(line).toBe('09:14 — Photo P1 at Packing › Line 3 › Filler. Caption: the filler jam');
    const receipt = walkReceipt([
      { id: 'a', at, kind: 'said', heard: 'The filler jammed on lane two.' },
      { id: 'b', at: at + 60_000, kind: 'said', text: 'Luna, stop' },
      { id: 'c', at: at + 61_000, kind: 'reply', text: STOPPING },
      photo,
    ]);
    expect(receipt).toContain('09:14 — The filler jammed on lane two.');
    expect(receipt).toContain('09:14 — Photo P1 at Packing › Line 3 › Filler. Caption: the filler jam');
    expect(receipt).not.toContain('Luna, stop');
    expect(receipt).not.toContain(STOPPING);
    expect(receipt).toContain('The sound was not kept.');
    expect(receipt).not.toMatch(/£|\bOEE\b|\d+(?:\.\d+)?\s*%/);
    expect(walkReceipt([])).toContain('Nothing has been taken down yet.');
    expect(walkPhotoLine(walkPhotoRecord({ id: 'p2', at, blobKey: 'talk-p2' }))).toContain('No caption was said');
  });

  it('scales a large photograph down and leaves a small one', () => {
    expect(photoFit(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(photoFit(800, 600)).toEqual({ width: 800, height: 600 });
    expect(photoFit(0, 0)).toEqual({ width: 0, height: 0 });
    expect(shouldShrinkPhoto(4000, 3000, 100)).toBe(true);
    expect(shouldShrinkPhoto(800, 600, 100)).toBe(false);
    expect(shouldShrinkPhoto(800, 600, 2_000_000)).toBe(true);
  });
});
