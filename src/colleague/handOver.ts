/* THE REPORT, HANDED OVER (10 December — Rowland: "a report that I can physically hand to somebody"). One door for the button "Hand over" and
 * the words "hand it over", "give me the PDF", "export as Word": the walk's report finished if it was still building, then made as a PDF
 * (or Word file) with its photos as pictures, and put in the person's hands the way every paper in the app is — downloaded to the device,
 * kept under Saved copies, and held in the bar at the foot (ui/PdfReady) with Open, to read it first, and Send, the phone's share sheet.
 * Nothing is asked of the AI and nothing in the file was not already in the report. */
import { getStudy } from '../db';
import { outputsOfConversation } from '../capabilities/data';
import type { ConvReport } from '../lib/data/outputs';
import type { PhotoImage } from '../lib/data/reportPhotos';
import { FILE_PHOTO_BUDGET, photosOf, reportPhotoImages } from '../lib/data/reportPhotos';
import { reportDocxBlob } from '../lib/data/reportDocx';
import { factsOfConversation } from './conversation';
import { isNote } from './note';
import { handOverIntent, type HandFormat } from './handIntent';
import { finishWalkReport, type WalkReportState, type WalkReportTurn } from './walkReport';
import { checksSaid } from '../lib/investigation/checks';
import { setHandChecks } from '../lib/handChecks';

export interface HandOverDeps {
  images(report: ConvReport): Promise<ReadonlyMap<string, PhotoImage>>;
  pdf(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string): Promise<Blob>;
  docx(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string): Blob;
  /** Download it and hold it for the bar. 'ready' = the browser would not download; the bar still has it. */
  deliver(blob: Blob, filename: string, keep: boolean): Promise<'downloaded' | 'ready'>;
  /** THE TRUSTED INVESTIGATION REPORT (lib/investigation): a walk's report drawn as fixed A4 pages and checked before it goes. Absent, the
   *  report is made as before. */
  investigation?: {
    /** The pages as a PDF, and any page the browser measured as spilling. */
    pdf(html: string): Promise<{ blob: Blob; overflow: string[] }>;
    rules(): Promise<import('../lib/investigation/houseRules').HouseRule[]>;
  };
}
const browser: HandOverDeps = {
  images: report => reportPhotoImages(report, FILE_PHOTO_BUDGET),
  pdf: async (report, images, printed) => (await import('../lib/data/reportFiles')).reportPdf({ report, results: new Map(), charts: new Map(), printed, images }),
  docx: (report, images, printed) => reportDocxBlob(report, images, printed),
  deliver: async (blob, filename, keep) => (await import('../lib/savePdf')).deliverBlob(blob, filename, { keep }),
  investigation: {
    pdf: async html => (await import('../lib/investigation/pdf')).investigationPdf(html),
    rules: async () => (await import('../lib/investigation/houseRuleStore')).loadHouseRules().catch(() => []),
  },
};
/** The doors, replaceable by a test. */
export const handLab: { deps: HandOverDeps } = { deps: browser };

const fileName = (title: string): string => title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Walk report';
const label = (f: HandFormat) => (f === 'docx' ? 'Word file' : 'PDF');
const NONE = 'There is no report to hand over yet. Say “build this note into a report” and I will start one from this walk.';

/** The words are a request for the file: made and handed over. Undefined when they are not — or when this is not a walk and holds no report,
 *  so the line goes on to Luna as it would have. */
export async function handOverTurn(cid: string, text: string, now: number, deps: HandOverDeps = handLab.deps): Promise<WalkReportTurn | undefined> {
  const asked = handOverIntent(text);
  return asked ? handOver(cid, asked.format, now, deps) : undefined;
}

export async function handOver(cid: string, format: HandFormat, now: number, deps: HandOverDeps = handLab.deps): Promise<WalkReportTurn | undefined> {
  let study = await getStudy(cid);
  if (!study) return undefined;
  const state = (factsOfConversation(study) as { walkReport?: WalkReportState }).walkReport;
  const note = isNote(factsOfConversation(study));
  let finished = false;
  if (state?.status === 'building') {
    finished = !!(await finishWalkReport(cid, now));
    study = (await getStudy(cid)) ?? study;
  }
  const reports = outputsOfConversation(study).reports;
  const report = state ? reports.find(r => r.id === state.reportId) : reports[reports.length - 1];
  if (!report) return note || state ? { words: NONE } : undefined;
  const artifact = (state?.artifactId ? { id: state.artifactId, title: report.title } : undefined);
  if (state && deps.investigation) {
    const made = await handInvestigation(study, state, report, format, now, deps, deps.investigation);
    return { words: `${finished ? 'The report is finished. ' : ''}${made}`, ...(artifact ? { artifact } : {}) };
  }
  try {
    const images = await deps.images(report).catch(() => new Map<string, PhotoImage>());
    const printed = new Date(now).toLocaleDateString('en-GB');
    const blob = format === 'docx' ? deps.docx(report, images, printed) : await deps.pdf(report, images, printed);
    const how = await deps.deliver(blob, `${fileName(report.title)}.${format}`, format === 'pdf');
    const photos = photosOf(report).length;
    const shown = photosOf(report).filter(p => images.has(p.blobKey)).length;
    const pics = photos ? ` with ${shown} photo${shown === 1 ? '' : 's'}` : '';
    const missing = photos > shown ? ` ${photos - shown} of the ${photos} photos ${photos - shown === 1 ? 'was' : 'were'} not on this device, so ${photos - shown === 1 ? 'it is' : 'they are'} named but not shown.` : '';
    const where = how === 'downloaded'
      ? 'It is downloaded to this device. Tap Open to read it first, then Send to share it from your phone or hand over the printout.'
      : 'It is ready below. Tap Open to read it first, then Send to share it.';
    return { words: `${finished ? 'The report is finished. ' : ''}Your walk report “${report.title}” is made as a ${label(format)}${pics}. ${where}${missing}`, ...(artifact ? { artifact } : {}) };
  } catch (e) {
    return { words: `I could not make the ${label(format)}: ${e instanceof Error ? e.message : 'something went wrong'}. The report is still in Artifacts.`, ...(artifact ? { artifact } : {}) };
  }
}

/** A walk's report through the investigation engine: filed, drawn, checked, made as a PDF or Word file, and the checks said with it and
 *  shown in the bar (ui/PdfReady, "Check before sending"). The person can still send it: the checks are said, never hidden. */
async function handInvestigation(study: import('../lib/study').ToolStudy, state: WalkReportState, report: ConvReport, format: HandFormat, now: number, deps: HandOverDeps, engine: NonNullable<HandOverDeps['investigation']>): Promise<string> {
  try {
    const { walkInvestigation, drawInvestigation, photoCarrier } = await import('./walkInvestigation');
    const inv0 = walkInvestigation(study, state, report.title);
    const images = await deps.images(photoCarrier(inv0, now)).catch(() => new Map<string, PhotoImage>());
    const printed = new Date(now).toLocaleDateString('en-GB');
    const drawn = drawInvestigation(inv0, images, printed, await engine.rules());
    let checks = drawn.checks;
    let blob: Blob;
    if (format === 'docx') {
      const { investigationReport } = await import('../lib/investigation/toReport');
      blob = deps.docx(investigationReport(drawn.inv, now, report.version), images, printed);
    } else {
      const made = await engine.pdf(drawn.html);
      blob = made.blob;
      checks = [...made.overflow.map(text => ({ level: 'block' as const, text })), ...checks];
    }
    const filename = `${fileName(report.title)}.${format}`;
    setHandChecks(filename, checks);
    const how = await deps.deliver(blob, filename, format === 'pdf');
    const shown = drawn.inv.photos.filter(p => p.blobKey && images.has(p.blobKey)).length;
    const pics = drawn.inv.photos.length ? ` with ${shown} photo${shown === 1 ? '' : 's'}` : '';
    const where = how === 'downloaded' ? 'It is downloaded to this device. Tap Open to read it first, then Send.' : 'It is ready below. Tap Open to read it first, then Send.';
    return `Your report “${report.title}” is made as a ${label(format)}${pics}, laid out and checked by the app. ${where} ${checksSaid(checks)}`;
  } catch (e) {
    return `I could not make the ${label(format)}: ${e instanceof Error ? e.message : 'something went wrong'}. The report is still in Artifacts.`;
  }
}
