/* PHOTOS IN A REPORT, AS PICTURES (10 December — Rowland: "a report I can physically hand to someone"). A section that carries photos
 * (ReportSection.photos: the key of the picture on this device, its caption, and what she read from it) is drawn with the pictures in the
 * HTML file, the PDF and the Word file. The bytes are never kept in the report itself — only the key — so the conversation stays small;
 * they are read from this device's picture store when a file is made, and made small enough for paper and for email.
 *
 * SIZE. A picture is scaled to fit and stored as JPEG; the whole set must come under a budget (the HTML file travels as an email attachment,
 * which the mail path caps, the PDF is printed and shared). The set is tried at the largest size first and stepped down together until it
 * fits, so every picture in one report is the same quality. A picture that is not on this device is said so; it is never replaced by another.
 * Pure but for the two doors (the picture store and the canvas), which a test replaces. */
import type { ConvReport, ReportPhoto } from './outputs';

export interface PhotoImage { dataUrl: string; width: number; height: number; bytes: number }
export interface PhotoDeps {
  load(blobKey: string): Promise<Blob | undefined>;
  shrink(blob: Blob, edge: number, quality: number): Promise<PhotoImage | null>;
}

/** Largest first. Each step is a long edge in pixels and a JPEG quality. 1000 px across half an A4 page is about 190 dpi. */
export const PHOTO_STEPS: readonly { edge: number; quality: number }[] = [
  { edge: 1000, quality: 0.72 }, { edge: 800, quality: 0.66 }, { edge: 640, quality: 0.6 }, { edge: 480, quality: 0.55 }, { edge: 360, quality: 0.5 },
];
/** The HTML file (Artifacts, and the email attachment — the mail path refuses an attachment over about 1.5 MB). */
export const HTML_PHOTO_BUDGET = 850_000;
/** The PDF and Word files. */
export const FILE_PHOTO_BUDGET = 3_000_000;

/** The picture's size once its long edge is at most edge — never made larger. */
export function fitEdge(width: number, height: number, edge: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > 0) || longest <= edge) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const k = edge / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
/** What a data: URL's picture weighs, in bytes. */
export const dataUrlBytes = (url: string): number => { const i = url.indexOf(','); const b64 = i < 0 ? '' : url.slice(i + 1); return Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0); };

/** Every photo a report carries, in order. */
export const photosOf = (report: Pick<ConvReport, 'sections'>): ReportPhoto[] => report.sections.flatMap(s => s.photos ?? []);

const browserDeps: PhotoDeps = {
  async load(key) { return (await import('../../db/blobs')).getBlob(key); },
  async shrink(blob, edge, quality) {
    if (typeof document === 'undefined' || !blob.type.startsWith('image/')) return null;
    let url: string | undefined;
    try {
      url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('photo')); img.src = url as string; });
      const w = img.naturalWidth || img.width; const h = img.naturalHeight || img.height;
      const fit = fitEdge(w, h, edge);
      const cv = document.createElement('canvas'); cv.width = fit.width; cv.height = fit.height;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, fit.width, fit.height);   /* a transparent picture is printed on white */
      ctx.drawImage(img, 0, 0, fit.width, fit.height);
      const dataUrl = cv.toDataURL('image/jpeg', quality);
      return { dataUrl, width: fit.width, height: fit.height, bytes: dataUrlBytes(dataUrl) };
    } catch { return null; } finally { if (url) URL.revokeObjectURL(url); }
  },
};
/** The doors, replaceable by a test. */
export const photoLab: { deps: PhotoDeps } = { deps: browserDeps };

const made = new Map<string, PhotoImage | null>();
const remember = (k: string, v: PhotoImage | null) => { made.set(k, v); if (made.size > 80) made.delete(made.keys().next().value as string); };

/** The pictures of a report, by the photo's key, all at one size that brings the set under the budget. A photo not on this device, or not
 *  a picture this device can read, is simply absent from the map. */
export async function reportPhotoImages(report: Pick<ConvReport, 'sections'>, budget: number, deps: PhotoDeps = photoLab.deps): Promise<Map<string, PhotoImage>> {
  const keys = [...new Set(photosOf(report).map(p => p.blobKey).filter(Boolean))];
  const out = new Map<string, PhotoImage>();
  if (!keys.length) return out;
  const blobs = new Map<string, Blob>();
  for (const k of keys) { const b = await deps.load(k).catch(() => undefined); if (b) blobs.set(k, b); }
  for (let n = 0; n < PHOTO_STEPS.length; n++) {
    const { edge, quality } = PHOTO_STEPS[n];
    out.clear();
    let total = 0;
    for (const [k, b] of blobs) {
      const id = k + '@' + edge + '/' + quality + '/' + b.size;
      let img = made.get(id);
      if (img === undefined) { img = await deps.shrink(b, edge, quality).catch(() => null); remember(id, img); }
      if (img) { out.set(k, img); total += img.bytes; }
    }
    if (total <= budget || n === PHOTO_STEPS.length - 1) break;
  }
  return out;
}
