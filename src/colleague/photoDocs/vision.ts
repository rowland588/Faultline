/* The board is read by the same assist task that types a photographed page (`brief-read`):
 * the same function, the same allowance, [unclear] where a word cannot be read.
 * Tests pass a reader and never call this. */

import { BRIEF_LIMITS } from '../../tools/story/briefAssist';
import { askAssist } from '../../tools/story/briefAsk';
import { pictureForAssistant } from '../../tools/talk/talkPictures';
import { joinTranscriptions } from './reading';

export type BoardReader = (pages: readonly string[]) => Promise<{ ok: true; text: string } | { ok: false; why: string }>;

const SAY = {
  cloud: 'Reading the board needs the cloud — this device is not signed in. Tell me what it says and I will use your words.',
  signal: 'No signal — tell me what the board says, or ask again when the signal is back.',
  notNow: 'I could not read the board just now. Tell me what it says, or try the photo again.',
};

/** Several photos, in batches of the size the existing page reader takes. */
export async function readBoardPages(pages: readonly string[]): Promise<{ ok: true; text: string } | { ok: false; why: string }> {
  if (!pages.length) return { ok: false, why: 'Take a photo of the board first — with the camera, or one already on this note.' };
  const parts: string[] = [];
  const limit = Math.min(pages.length, 12);
  for (let i = 0; i < limit; i += BRIEF_LIMITS.pages) {
    const batch = pages.slice(i, i + BRIEF_LIMITS.pages);
    const r = await askAssist({ task: 'brief-read', pages: [...batch] }, SAY);
    if (!r.ok) return r;
    const text = typeof r.data.text === 'string' ? r.data.text.trim() : '';
    if (text) parts.push(text);
  }
  if (!parts.length) return { ok: false, why: 'I could not read any words on the photo. Take it again, or tell me what the board says.' };
  const note = pages.length > 12 ? '\n\nI read the first 12 photos.' : '';
  return { ok: true, text: joinTranscriptions(parts) + note };
}

export async function pagesFromKeys(keys: readonly string[]): Promise<{ ok: true; pages: string[]; used: string[] } | { ok: false; why: string }> {
  const pages: string[] = [];
  const used: string[] = [];
  for (const key of keys.slice(0, 12)) {
    const data = await pictureForAssistant(key, BRIEF_LIMITS.pageBytes);
    if (data) { pages.push(data); used.push(key); }
  }
  if (!pages.length) return { ok: false, why: 'Take a photo of the board first — with the camera, or one already on this note.' };
  return { ok: true, pages, used };
}
