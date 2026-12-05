/* Pictures and videos Luna keeps as files. The bytes are in the media store.
 * The shelf says what each file is, so she can find it. A link is not a file. */
import { getStudy, putBlob, putStudy } from '../db';
import { uid } from '../lib/ids';
import type { ToolStudy } from '../lib/study';

export interface KeptMedia {
  id: string;
  kind: 'video' | 'picture';
  title: string;
  /** What the file is, in a sentence. She matches an ask against this and the title. */
  about: string;
  blobKey: string;
  mime: string;
  at: number;
}

const SHELF = 'luna-media-library';
const skip = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'film', 'video', 'about', 'picture']);

type ShelfFacts = { lunaLibrary?: true; mediaLibrary?: KeptMedia[] };

function itemsOf(s: ToolStudy | undefined): KeptMedia[] {
  return ((s?.facts as ShelfFacts | undefined)?.mediaLibrary ?? []).filter(m => m.blobKey && m.title);
}

export async function mediaLibrary(): Promise<KeptMedia[]> {
  return itemsOf(await getStudy(SHELF)).sort((a, b) => b.at - a.at);
}

/** The blob keys the cloud should carry with the shelf. */
export function libraryMediaKeys(facts: object): { key: string; mime: string }[] {
  const items = (facts as { mediaLibrary?: KeptMedia[] }).mediaLibrary ?? [];
  return items.filter(m => m.blobKey).map(m => ({ key: m.blobKey, mime: m.mime || (m.kind === 'picture' ? 'image/jpeg' : 'video/mp4') }));
}

export async function keepMedia(file: Blob, meta: { title: string; about: string }): Promise<KeptMedia> {
  const title = meta.title.trim();
  const about = meta.about.trim();
  if (!title || !about) throw new Error('A file needs a name and a sentence of what it is.');
  const mime = file.type || '';
  const kind = mime.startsWith('video/') ? 'video' : mime.startsWith('image/') ? 'picture' : undefined;
  if (!kind) throw new Error('The library keeps a picture or a video. This file is neither.');
  const item: KeptMedia = { id: uid(), kind, title: title.slice(0, 80), about: about.slice(0, 240), blobKey: `library-${uid()}`, mime, at: Date.now() };
  await putBlob(item.blobKey, file);
  const cur = await getStudy(SHELF);
  const items = [item, ...itemsOf(cur)];
  const t = item.at;
  await putStudy({
    id: SHELF,
    tool: 'talk',
    name: 'Library',
    facts: { ...(cur?.facts ?? {}), lunaLibrary: true, mediaLibrary: items } as ToolStudy['facts'],
    uses: cur?.uses ?? [],
    startedAt: cur?.startedAt ?? t,
    createdAt: cur?.createdAt ?? t,
    updatedAt: t,
  });
  return item;
}

/** A stored file whose title or description contains the words of the ask. */
export function findKept(items: readonly KeptMedia[], subject: string): KeptMedia | undefined {
  const words = subject.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !skip.has(w));
  if (!words.length) return;
  let best: { item: KeptMedia; score: number } | undefined;
  for (const item of items) {
    const hay = `${item.title} ${item.about}`.toLowerCase();
    const score = words.filter(w => hay.includes(w)).length;
    if (score === 0) continue;
    if (score === words.length || score >= 2) {
      if (!best || score > best.score) best = { item, score };
    }
  }
  return best?.item;
}
