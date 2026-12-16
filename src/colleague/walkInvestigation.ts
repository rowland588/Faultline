import {checkIntent} from './walkFollowUp';
import {partnerQuestion} from './walkPartner';
import {walkStory} from './walkStory';
import { walkReadings, unresolvedWalkCorrection, correctionReview } from './walkReadings';
/* A WALK AS A TRUSTED INVESTIGATION REPORT (10 December — Rowland: "how is Luna going to be better than Grok? … I need to trust her").
 * The walk's note — every line said, each photo with what she read from it — filed into the findings model by code
 * (lib/data/investigation/fromWalk), poured into the report kit's own sections (lib/data/investigation/toReport) and checked before it is
 * handed over (lib/data/investigation/checks). The kit's builders make the PDF and the Word file. No AI writes a word of the layout and
 * no figure is made. */
import type { ToolStudy } from '../lib/study';
import type { PhotoImage } from '../lib/data/reportPhotos';
import type { ConvReport } from '../lib/data/outputs';
import { investigationFromWalk, investigationReport, photoKey, preHandoverChecks, type CheckIssue, type HouseRule, type Investigation, type WalkLine } from '../lib/data/investigation';
import { factsOfConversation, turnsOfConversation } from './conversation';
import { walkOf, placeSpoken } from './walks';
import { skipWalkEvidence, type WalkReportState } from './walkReport';

/** The walk in order: what was said (never a command to her) and each photo with what she read from it. */
export function walkLinesOf(study: Pick<ToolStudy, 'id' | 'name' | 'facts' | 'updatedAt' | 'deletedAt'>): WalkLine[] {
  const turns = walkReadings(turnsOfConversation(factsOfConversation(study as ToolStudy))).filter(t => !t.struck);
  const out: WalkLine[] = [];
  turns.forEach((t, i) => {
    if (t.kind === 'photo') {
      const next = turns.slice(i + 1).find(x => x.kind !== 'photo');
      const read = t.walkReview ? (t.walkApproved ? 'Visual review · '+t.walkReview : '') : next && next.kind === 'reply' && !next.walkAdvice && !next.walkOrigin && !next.byCode && next.at - t.at < 15 * 60_000 ? (next.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 600) : '';
      const blobKey = (t as { media?: { blobKey?: string } }).media?.blobKey ?? '';
      out.push({ at: t.at, kind: 'photo', text: (t.text ?? '').trim(), ...(blobKey ? { blobKey } : {}), ...(read ? { read } : {}) });
      return;
    }
    if (t.kind === 'reply') return;
    const words = (t.text || t.heard || t.transcript || '').trim();
    if (!words || skipWalkEvidence(words)||(turns[i+1]?.walkAdvice&&(partnerQuestion(words)||checkIntent(words)))) return;
    out.push({ at: t.at, kind: 'said', text: words, ...(unresolvedWalkCorrection(words) ? { review: correctionReview(words) } : {}) });
  });
  return out;
}

/** The walk, filed. */
export function walkInvestigation(study: Pick<ToolStudy, 'id' | 'name' | 'facts' | 'updatedAt' | 'deletedAt'>, state: Pick<WalkReportState, 'reportId' | 'audience'>, title?: string): Investigation {
  const walk = walkOf(study as ToolStudy);
  const place = walk?.place ? placeSpoken(walk.place) : '';
  const inv=investigationFromWalk(walkLinesOf(study), { id: state.reportId, audience: state.audience, ...(place ? { place } : walk?.title ? { place: walk.title } : {}), ...(title ? { title } : {}) });
  const story=walkStory(turnsOfConversation(factsOfConversation(study as ToolStudy)),skipWalkEvidence);
  const suggestions=turnsOfConversation(factsOfConversation(study as ToolStudy)).filter(t=>!t.struck&&t.walkAdvice&&t.walkIncluded&&t.text).map(t=>'Suggestion for review · '+t.text);
  return {...inv,keyPoints:[...story.points,...suggestions,...inv.keyPoints]};
}

export interface DrawnInvestigation { inv: Investigation; report: ConvReport; checks: CheckIssue[] }
/** Poured into the kit's report and checked: what to hand over, and what to look at before sending. */
export function drawInvestigation(inv: Investigation, images: ReadonlyMap<string, PhotoImage>, now: number, version: number, rules: readonly HouseRule[]): DrawnInvestigation {
  const report = investigationReport(inv, now, version, rules);
  const have = new Set(inv.photos.filter(p => images.has(photoKey(p))).map(p => p.id));
  return { inv, report, checks: preHandoverChecks(inv, { images: have }) };
}

/** The report the photos are read for (lib/data/reportPhotos reads a ConvReport's photos by their keys). */
export const photoCarrier = (inv: Investigation, now: number) => investigationReport(inv, now);
