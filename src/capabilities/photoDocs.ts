/* PHOTO TO DOCUMENT — the two writes. The reading is kept, and the document is saved, only on a yes. */
import { anyone } from './access';
import { checkObject } from './check';
import { keepReading, saveBoardDocument } from '../colleague/photoDocs/commit';
import type { Capability } from './types';

export const confirmBoardReading: Capability = {
  name: 'confirm_board_reading',
  title: 'Keep the board reading',
  kind: 'write',
  validate: raw => checkObject(raw, { edited: { kind: 'string', label: 'the corrected reading', max: 20000 } }),
  allowed: anyone,
  async preview() {
    return 'I will keep this reading as the source for the documents. I will not save a document yet.';
  },
  async run(ctx, input: { edited?: string }) {
    if (!ctx.conversationId) return { ok: false, why: 'A reading is kept in a conversation.' };
    const kept = await keepReading(ctx.conversationId, true, input.edited, ctx.now);
    if (!kept.ok) return { ok: false, why: kept.why };
    return { ok: true, says: kept.words, refs: [] };
  },
};

export const saveBoardDocumentCap: Capability = {
  name: 'save_board_document',
  title: 'Save the board document',
  kind: 'write',
  validate: raw => checkObject(raw, {}),
  allowed: anyone,
  async preview() {
    return 'I will save this document in Artifacts, from the confirmed reading. A figure stays only where the photo, your words, or an earlier document already has it.';
  },
  async run(ctx) {
    if (!ctx.conversationId) return { ok: false, why: 'A document is saved from a conversation.' };
    const saved = await saveBoardDocument(ctx.conversationId, true, ctx.now);
    if (!saved.ok) return { ok: false, why: saved.why };
    const show = { kind: 'artifact' as const, id: saved.artifactId, label: saved.title, href: `/ai?work=artifact:${encodeURIComponent(saved.artifactId)}` };
    return { ok: true, says: saved.words, refs: [show], show };
  },
};

export const PHOTO_DOCS: readonly Capability[] = [confirmBoardReading, saveBoardDocumentCap];
