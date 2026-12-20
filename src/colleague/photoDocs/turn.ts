/* A phrase in the conversation. The model is asked only to read the photo, through the existing page reader.
 * Making the document is the app's layout. */

import type { TurnStudy } from '../turnStudy';
import { getStudy } from '../../db';
import { uid } from '../../lib/ids';
import { runCall } from '../../capabilities/registry';
import type { CapCtx } from '../../capabilities/types';
import { flowPhotoDoc, proposeReading } from './flow';
import { photoDocIntent } from './intent';
import { boardPhotosOf, photoKeysOf } from './photos';
import { emptySet } from './shape';
import { setFromFacts, savePhotoSet } from './store';
import { pagesFromKeys, readBoardPages, type BoardReader } from './vision';

export interface PhotoTurnResult {
  words: string;
  suggestions: string[];
  byCode: boolean;
  photoReading?: boolean;
  artifact?: { id: string; title: string };
}

function photoRequest(facts: unknown, text: string, now: number) {
  const set = setFromFacts(facts) ?? emptySet(now);
  const photos = photoKeysOf(facts);
  const intent = photoDocIntent(text, { pending: set.pending, hasReading: !!(set.confirmed || set.draft), hasPhotos: photos.length > 0 });
  return { set, photos, intent };
}

export async function takePhotoDocumentTurn(conversationId: string, text: string, ctx: CapCtx, read: BoardReader = readBoardPages, readStudy?: TurnStudy): Promise<PhotoTurnResult | undefined> {
  // A possible photo request still needs the latest pages and pending confirmation.
  if (readStudy) {
    const chat = await readStudy();
    if (chat?.id !== conversationId || !photoRequest(chat.facts, text, ctx.now).intent) return undefined;
  }
  const study = await getStudy(conversationId);
  if (!study) return undefined;
  const { set, photos, intent } = photoRequest(study.facts, text, ctx.now);
  if (!intent) return undefined;

  if (intent.kind === 'read') {
    const pages = await pagesFromKeys(photos);
    if (!pages.ok) return { words: pages.why, suggestions: [], byCode: true };
    const heard = await read(pages.pages);
    if (!heard.ok) return { words: heard.why, suggestions: [], byCode: true };
    const flow = proposeReading(set, heard.text, pages.used, ctx.now);
    const captions = boardPhotosOf(study.facts).filter(p => p.caption && pages.used.includes(p.blobKey)).map(p => p.caption as string);
    const had = new Set(flow.set.additions.map(a => a.text));
    const additions = [...flow.set.additions, ...captions.filter(text => !had.has(text)).map(text => ({ text, about: 'photo', at: ctx.now }))];
    const next = additions.length === flow.set.additions.length ? flow.set : { ...flow.set, additions };
    await savePhotoSet(conversationId, next);
    return { words: flow.words, suggestions: flow.suggestions, byCode: flow.byCode, photoReading: flow.photoReading };
  }

  if (intent.kind === 'confirm-reading') {
    const kept = await runCall({ ...ctx, conversationId }, { id: uid(), name: 'confirm_board_reading', input: intent.edited ? { edited: intent.edited } : {} }, { confirmed: true });
    if (!kept.ok) return { words: kept.why, suggestions: [], byCode: true };
    return { words: kept.says, suggestions: ['Make the document', 'Meeting agenda', 'SIPOC'], byCode: true };
  }

  if (intent.kind === 'confirm-document') {
    const saved = await runCall({ ...ctx, conversationId }, { id: uid(), name: 'save_board_document', input: {} }, { confirmed: true });
    if (!saved.ok) return { words: saved.why, suggestions: [], byCode: true };
    const artifact = saved.show?.kind === 'artifact' ? { id: saved.show.id, title: saved.show.label } : undefined;
    return { words: saved.says, suggestions: [], byCode: true, ...(artifact ? { artifact } : {}) };
  }

  const flow = flowPhotoDoc(set, intent, ctx.now);
  if (!flow.words && intent.kind !== 'decline') return undefined;
  await savePhotoSet(conversationId, flow.set);
  return { words: flow.words, suggestions: flow.suggestions, byCode: flow.byCode, photoReading: flow.photoReading };
}
