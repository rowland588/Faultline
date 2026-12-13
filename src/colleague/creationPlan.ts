import { editionRequest } from '../lib/data/mediaEdition';
import { conversationalDoc, formatWanted, lastAttachedSource } from './conversationalDocs';
import type { ColleagueTurn } from './conversation';
import {
  allFilesSelected,
  authorBrief,
  chatDocumentSources,
  namesFile,
  pickAuthorSources,
  siteSubject,
} from './documentGrounding';
import { documentDesign } from './documentDesign';
import { htmlDocumentRequest, presentationKind } from './knowledgeDocuments';
import { filmRequest } from './lessonFilm';
import { requestedObservationSheet } from './observationSheet';
import { dashboardAsked } from './autoChart';

// One brief for local delivery and model-assisted authoring. It grants no
// access. File identity, scope and a successful content read still have to
// be proved by the current conversation before any site document can be saved.
export function creationPlan(words: string, turns: readonly ColleagueTurn[] = [], lineId?: string) {
  const brief = authorBrief(words, turns);
  const { request, site } = brief;
  // The line's manual already has a scoped procedure reader and confirmation
  // card. An explicitly uploaded or named file must stay on its own path.
  if (lineId && (!site || site.subject === 'document') && brief.writing &&
      /^(?:sop|standard operating procedure|work instruction|task instruction)s?$/i.test(brief.writing.kind) &&
      /\b(?:from|using|based on) the (?:(?:machine|equipment|oem) )?manual\b/i.test(request) &&
      !namesFile(request) && !/\b(?:upload(?:ed)?|attached|photo|workbook|file|html)\b|[“"]/i.test(request)) {
    return {
      request, site: undefined, note: undefined, writing: undefined, source: 'machine manual',
      edition: undefined, output: 'procedure' as const, design: undefined, digital: false, dashboard: false,
      film: undefined, exportHtml: undefined, study: undefined, conversion: undefined, convertedFormat: undefined,
      instructions: 'Use the manual registered on the current line. Identify the matching document and read its procedure with list_procedures. Keep page references and warnings. If the manual or procedure is unclear, ask which one. Use make_procedure only with confirmation.',
    };
  }
  const design = brief.writing ? documentDesign(request, brief.writing.kind) : undefined;
  const source = site?.subject ?? siteSubject(request);
  const digital = !source && design?.design.digital;
  const dashboard = dashboardAsked(request);
  const conversion = conversationalDoc(request);
  const edition = editionRequest(words) ?? (conversion?.kind === 'follow-up' && formatWanted(conversion) === 'presentation' &&
    !/\binstead\b/i.test(words) ? { kind: 'presentation' as const } : undefined);
  const convertedFormat = conversion && formatWanted(conversion);
  const film = filmRequest(request);
  const exportHtml = htmlDocumentRequest(request);
  const study =
    !source && !digital && !dashboard && !film && !exportHtml && !brief.writing?.html
      ? requestedObservationSheet(request)
      : undefined;
  const writing = digital ? undefined : brief.writing;
  const output =
    conversion && 'export' in conversion && conversion.export === 'html'
      ? 'html'
      : convertedFormat === 'presentation'
        ? 'presentation'
        : convertedFormat
          ? 'document'
          : dashboard
            ? 'dashboard'
            : film
              ? 'video'
              : exportHtml
                ? 'html'
                : digital
                  ? 'form'
                  : study
                    ? 'study'
                    : writing?.html
                      ? 'html'
                      : writing && presentationKind(writing.kind)
                        ? 'presentation'
                        : writing
                          ? 'document'
                          : undefined;
  const instructions = [
    design?.prompt,
    source
      ? 'Read the selected source first. Preserve its units, limits and qualifications. Flag missing approval or ambiguous steps. Never infer site practice from a title.'
      : '',
    digital
      ? 'Use create_sheet for an editable draft with typed repeatable fields. Stay here. Do not approve or file a record.'
      : '',
    writing?.html
      ? 'Design content for an HTML artifact. Keep the source document and its evidence intact.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    ...brief,
    conversion,
    convertedFormat,
    writing,
    design,
    source,
    digital,
    dashboard,
    film,
    exportHtml,
    study,
    edition,
    output: edition ? edition.kind === 'presentation' ? 'presentation' : 'document' : output,
    instructions,
  };
}

// A follow-up can use the most recent attachment. A named source never
// falls through to another file, even if that file was uploaded later.
export async function conversionSource(words: string, actions: Parameters<typeof lastAttachedSource>[0]) {
  const files = await chatDocumentSources(actions);
  if (namesFile(words)) {
    const named = pickAuthorSources(words, files);
    return named.length === 1 && allFilesSelected(words, named) ? named[0] : undefined;
  }
  const latest = lastAttachedSource(actions);
  return files.find((f) => f.id === latest?.id);
}
