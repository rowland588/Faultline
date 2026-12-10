/* A WALK AS A TRUSTED INVESTIGATION REPORT (10 December — Rowland: "how is Luna going to be better than Grok? … I need to trust her").
 * The walk's note — every line said, each photo with what she read from it — filed into the investigation model by code
 * (lib/investigation/fromWalk), then drawn as fixed A4 pages (lib/investigation/html) and checked before it is handed over
 * (lib/investigation/checks). The same engine draws the HTML in Artifacts, the PDF and the Word file. No AI writes a word of the layout
 * and no figure is made. */
import type { ToolStudy } from '../lib/study';
import type { PhotoImage } from '../lib/data/reportPhotos';
import { investigationFromWalk, investigationHtml, investigationReport, preHandoverChecks, type CheckIssue, type HouseRule, type Investigation, type Picture, type Plan, type WalkLine } from '../lib/investigation';
import { factsOfConversation, turnsOfConversation } from './conversation';
/* LUNA's two faces, for the report's pages (laid out in their own frame, which does not share the app's fonts). */
import displayFont from '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?url';
import bodyFont from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import { walkOf, placeSpoken } from './walks';
import { isControl, type WalkReportState } from './walkReport';

/** The walk in order: what was said (never a command to her) and each photo with what she read from it. */
export function walkLinesOf(study: Pick<ToolStudy, 'id' | 'name' | 'facts' | 'updatedAt' | 'deletedAt'>): WalkLine[] {
  const turns = turnsOfConversation(factsOfConversation(study as ToolStudy)).filter(t => !t.struck);
  const out: WalkLine[] = [];
  turns.forEach((t, i) => {
    if (t.kind === 'photo') {
      const next = turns.slice(i + 1).find(x => x.kind !== 'photo');
      const read = next && next.kind === 'reply' && !(next as { byCode?: boolean }).byCode && next.at - t.at < 15 * 60_000 ? (next.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 600) : '';
      const blobKey = (t as { media?: { blobKey?: string } }).media?.blobKey ?? '';
      out.push({ at: t.at, kind: 'photo', text: (t.text ?? '').trim(), ...(blobKey ? { blobKey } : {}), ...(read ? { read } : {}) });
      return;
    }
    if (t.kind === 'reply') return;
    const words = (t.text || t.heard || t.transcript || '').trim();
    if (!words || isControl(words)) return;
    out.push({ at: t.at, kind: 'said', text: words });
  });
  return out;
}

/** The walk, filed. */
export function walkInvestigation(study: Pick<ToolStudy, 'id' | 'name' | 'facts' | 'updatedAt' | 'deletedAt'>, state: Pick<WalkReportState, 'reportId' | 'audience'>, title?: string): Investigation {
  const walk = walkOf(study as ToolStudy);
  const place = walk?.place ? placeSpoken(walk.place) : '';
  return investigationFromWalk(walkLinesOf(study), { id: state.reportId, audience: state.audience, ...(place ? { place } : walk?.title ? { place: walk.title } : {}), ...(title ? { title } : {}) });
}

/** The pictures by photo id, and each photo's shape so the page sizes its frame. */
export function picturesOf(inv: Investigation, images: ReadonlyMap<string, PhotoImage>): { inv: Investigation; pictures: Map<string, Picture> } {
  const pictures = new Map<string, Picture>();
  const photos = inv.photos.map(p => {
    const img = p.blobKey ? images.get(p.blobKey) : undefined;
    if (!img) return p;
    pictures.set(p.id, { dataUrl: img.dataUrl, width: img.width, height: img.height });
    return { ...p, aspect: img.height / img.width };
  });
  return { inv: { ...inv, photos }, pictures };
}

export interface DrawnInvestigation { inv: Investigation; html: string; plan: Plan; checks: CheckIssue[] }
/** Drawn and checked: the pages, and what to look at before sending. */
export function drawInvestigation(inv0: Investigation, images: ReadonlyMap<string, PhotoImage>, printed: string, rules: readonly HouseRule[]): DrawnInvestigation {
  const { inv, pictures } = picturesOf(inv0, images);
  const { html, plan } = investigationHtml({ inv, images: pictures, printed, rules, fonts: { display: displayFont, body: bodyFont } });
  return { inv, html, plan, checks: preHandoverChecks(inv, { overflow: plan.overflow, images: new Set(pictures.keys()) }) };
}

/** The report the photos are read for (lib/data/reportPhotos reads a ConvReport's photos by their keys). */
export const photoCarrier = (inv: Investigation, now: number) => investigationReport(inv, now);
