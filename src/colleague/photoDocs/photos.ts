/* Photos already on the conversation. A live walk stores each photograph as a note turn
 * (`walkPhotoRecord`: kind `photo`, `media.blobKey`, and the caption on `text`). An older list
 * may also put `{ blobKey }` on `walkPhotos`. Both are read. Nothing is copied. */

export interface BoardPhoto {
  blobKey: string;
  /** The caption he gave that photograph, when one was said. */
  caption?: string;
}

export function boardPhotosOf(facts: unknown): BoardPhoto[] {
  const f = (facts ?? {}) as {
    turns?: { kind?: string; struck?: boolean; text?: string; media?: { blobKey?: string } }[];
    walkPhotos?: { blobKey?: string; caption?: string }[];
  };
  const out: BoardPhoto[] = [];
  const seen = new Set<string>();
  const push = (blobKey: string | undefined, caption?: string) => {
    if (!blobKey || seen.has(blobKey)) return;
    seen.add(blobKey);
    const text = caption?.trim();
    out.push(text ? { blobKey, caption: text } : { blobKey });
  };
  for (const t of f.turns ?? []) {
    if (t.kind === 'photo' && !t.struck) push(t.media?.blobKey, t.text);
  }
  for (const p of f.walkPhotos ?? []) push(p.blobKey, p.caption);
  return out;
}

export function photoKeysOf(facts: unknown): string[] {
  return boardPhotosOf(facts).map(p => p.blobKey);
}
