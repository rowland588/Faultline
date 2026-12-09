/* The two yeses. Without a yes, the reading stays a draft and the document stays a preview. */

import { patchStudy } from '../../db';
import type { ToolStudy } from '../../lib/study';
import { saveHtmlArtifact } from '../htmlArtifacts';
import { flowPhotoDoc } from './flow';
import { documentHtml, photoDocForMail } from './layout';
import { loadPhotoSet } from './store';
import type { PhotoDocSet } from './shape';

export function mayKeepReading(confirmed: boolean): { ok: true } | { ok: false; why: string } {
  if (!confirmed) return { ok: false, why: 'Keeping the reading waits for you to say yes.' };
  return { ok: true };
}

export function maySaveDocument(confirmed: boolean): { ok: true } | { ok: false; why: string } {
  if (!confirmed) return { ok: false, why: 'Saving the document waits for you to say yes.' };
  return { ok: true };
}

export async function keepReading(conversationId: string, confirmed: boolean, edited?: string, at = Date.now()): Promise<{ ok: true; words: string; set: PhotoDocSet } | { ok: false; why: string }> {
  const gate = mayKeepReading(confirmed);
  if (!gate.ok) return gate;
  const set = await loadPhotoSet(conversationId);
  const flow = flowPhotoDoc(set, { kind: 'confirm-reading', ...(edited ? { edited } : {}) }, at);
  if (!flow.set.confirmed) return { ok: false, why: flow.words };
  await patchStudy(conversationId, cur => ({ facts: { ...cur.facts, photoDocs: flow.set } as ToolStudy['facts'] }));
  return { ok: true, words: flow.words, set: flow.set };
}

export async function saveBoardDocument(conversationId: string, confirmed: boolean, at = Date.now()): Promise<{ ok: true; words: string; artifactId: string; title: string; html: string } | { ok: false; why: string }> {
  const gate = maySaveDocument(confirmed);
  if (!gate.ok) return gate;
  const set = await loadPhotoSet(conversationId);
  if (!set.confirmed) return { ok: false, why: 'Confirm what I read from the board before I save a document on it.' };
  const id = set.pending?.kind === 'document' ? set.pending.documentId : undefined;
  const doc = set.documents.find(d => d.id === id && d.status === 'preview');
  if (!doc) return { ok: false, why: 'There is no document waiting to be saved.' };
  const built = await documentHtml(doc, new Date(at).toLocaleDateString('en-GB'), at);
  const artifact = await saveHtmlArtifact(conversationId, built.report, built.html);
  const saved = { ...doc, status: 'saved' as const, artifactId: artifact.id, reportId: built.report.id, at };
  const next: PhotoDocSet = { ...set, documents: set.documents.map(d => d.id === doc.id ? saved : d), pending: undefined, updatedAt: at };
  await patchStudy(conversationId, cur => {
    const facts = cur.facts as ToolStudy['facts'] & { results?: unknown[]; reports?: { id: string }[] };
    return {
      facts: {
        ...facts,
        photoDocs: next,
        results: [...(facts.results ?? []), ...built.results].slice(-60),
        reports: [...(facts.reports ?? []).filter(r => r.id !== built.report.id), built.report],
      } as ToolStudy['facts'],
    };
  });
  if (!photoDocForMail(saved, built.html)) return { ok: false, why: 'The document was saved but could not be prepared to send.' };
  return { ok: true, words: `I saved “${saved.title}” in Artifacts. You can download it, and it can be emailed later.`, artifactId: artifact.id, title: saved.title, html: built.html };
}
