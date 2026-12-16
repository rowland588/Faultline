import { assignmentKind, readAssignment } from '../lib/data/assignmentPlan';
import { deliverableGap, deliverableRequirements } from './deliverableQuality';
import { manufacturingDesign, instrumentGap } from './manufacturingDesign';
import type { ReportSection } from '../lib/data/outputs';

type Purpose = 'compare' | 'observe' | 'investigate' | 'decide' | 'instruct' | 'communicate' | 'custom';
const method: Record<Purpose, string> = {
  compare:
    'Define the outcome, comparison and common unit. For two continuous variables collect matched pairs and use a scatter plot. For categories compare groups and show denominators. Separate time order from association. Identify confounders and a practical verification step.',
  observe:
    'Design for someone using a pen during the work. Show what to observe, how often, the unit, a repeatable blank table, exceptions and how to interpret it. Choose a tally for discrete events, a time study for durations or a run chart for a sequence. Establish a consistent start and finish.',
  investigate:
    'Start with the decision and rival explanations. Choose observations that distinguish them. Give a practical sampling plan, comparable conditions and a way to disprove each explanation. For a prospective study supply a blank capture table. Separate clues from confirmed causes.',
  decide:
    'State the decision and intended reader first. Compare options against the same criteria, show the trade-offs, evidence gaps, responsible person and next check. Distinguish measured benefits from estimates.',
  instruct:
    'Start with the outcome. Include prerequisites, ordered steps, a visible acceptance criterion, what to do when it fails and who checks. Leave unconfirmed site settings and sign-off blank.',
  communicate:
    'Write directly to the named audience in the requested tone. Make the decision or request clear, with relevant evidence and a precise next action. Keep the output ready for the reader. Do not send it.',
  custom:
    'Choose the structure a practitioner would actually use. Honour the requested audience and constraints. Include only sections that help achieve the stated purpose.',
};

export function requestedRows(words: string) {
  const count = /\b(\d{1,3})\s+(?:blank\s+)?(?:observations?|rows?|readings?|samples?|runs?|entries)\b/i.exec(words);
  return count ? Number(count[1]) : undefined;
}

export function documentDesign(words: string, kind: string) {
  let purpose: Purpose = 'custom';
  if (/letter|memo|briefing|notice|communication/i.test(kind)) purpose = 'communicate';
  else if (/sop|procedure|instruction|standard work/i.test(kind)) purpose = 'instruct';
  else if (/proposal|business case|decision|options appraisal/i.test(kind)) purpose = 'decide';
  else if (/\b(correlat\w*|relationship between|compare|versus|against)\b/i.test(words)) purpose = 'compare';
  else if (/\b(investigat\w*|diagnos\w*|find out why|root cause)\b/i.test(words)) purpose = 'investigate';
  else if (/form|worksheet|logbook|recording|observation|tally|capture|register|field study/i.test(kind))
    purpose = 'observe';

  const rows = requestedRows(words);
  const design = manufacturingDesign(words, kind);
  const capture =
    design.capture ||
    /\b(?:recording sheet|capture sheet|observation sheet|tally sheet|data collection form)\b/i.test(words) ||
    (rows !== undefined && /\b(?:blank|room for|space for|record|writable)\b/i.test(words));
  const requirements = deliverableRequirements(words, kind);
  const prompt = [
    requirements.length ? 'Required for this job: ' + requirements.map(([,name]) => name).join(', ') + '.' : '',
    method[purpose],
    design.method,
    capture
      ? 'For the writable grid supply a dedicated text section containing a Markdown pipe table with two to ten labelled columns, separator and one blank row using underscores. Luna expands that row for the requested count. Add brief instructions for interpreting the readings in another section.'
      : '',
    'Review the finished document against the requested job. Reuse the user’s words for named fields. Treat gaps in site evidence as unknowns.',
  ]
    .filter(Boolean)
    .join(' ');
  return { purpose, rows, capture, prompt, design, requirements };
}

/** Validate and size the actual recorded document before the normal report tool saves it. */
export function fitDocumentSections(
  words: string,
  kind: string,
  sections: readonly Partial<ReportSection>[],
) {
  const design = documentDesign(words, kind);
  const quality = deliverableGap(design.requirements, sections);
  // A field pack has more than one table. Never turn the first
  // (instructions) table into a blank worksheet.
  const assignment=assignmentKind(words);
  if (!quality && assignment && !design.design.plot && !design.design.checks) {
    const plan = readAssignment(sections);
    if (plan?.kind === assignment && assignment === 'investigation pack') {
      let start = 1;
      const investigation = deliverableRequirements('investigation pack', 'investigation pack');
      for (const group of plan.groups) {
        const end = start + group.tasks.length + 2;
        const gap = deliverableGap(investigation, sections.slice(start, end));
        if (gap) return {sections, gap: group.tasks[0].name + ' — ' + gap};
        start = end;
      }
      const count = design.rows ?? 10;
      if (count < 1 || count > 100)
        return { sections, gap: 'Choose 1 to 100 rows per investigation or use a workbook.' };
      // Expand each blank grid in the editable edition too. Preserve different
      // headings and explicit row counts across independently measured areas.
      const fitted = sections.map(s => {
        const lines = s.text?.trim().split(/\r?\n/);
        if (!lines || !/^\|[_\s|]+\|$/.test(lines[2]?.trim() ?? '')) return s;
        if (design.rows === undefined && lines.length > 3) return s;
        return { ...s, text: [...lines.slice(0,2), ...Array<string>(count).fill(lines[2])].join('\n') };
      });
      return { sections: fitted, gap: undefined };
    }
    if (!design.capture && plan?.kind === assignment) return { sections, gap: undefined };
    if (assignment === 'investigation pack' || (!design.capture && /^(?:assignment brief|A3 brief)$/i.test(assignment)))
      return { sections, gap: 'Rebuild the full A3 draft with the requested opening section, work table, review and, for each investigation, a separate recording table with blank writable cells.' };
  }
  if (quality || !design.capture) return { sections, gap: quality };
  const rows = design.rows ?? 8;
  if (rows < 1 || rows > 100)
    return {
      sections,
      gap: 'Use a workbook for more than 100 rows, or confirm a printable count from 1 to 100.',
    };
  let fitted = false;
  let gap = '';
  const result = sections.map((section) => {
    if (fitted || (section?.kind && section.kind !== 'text') || typeof section?.text !== 'string')
      return section;
    const lines = section.text.trim().split(/\r?\n/);
    const cells = (line: string) =>
      line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((s) => s.trim());
    if (lines.length < 3 || !lines[0].includes('|')) return section;
    const labels = cells(lines[0]);
    if (labels.length < 2 || labels.some((label) => !label)) return section;
    const rule = cells(lines[1]);
    if (rule.length !== labels.length || !rule.every((c) => /^:?-{2,}:?$/.test(c))) return section;
    if (
      !lines
        .slice(2)
        .every((line) => cells(line).length === labels.length && cells(line).every((c) => /^[_\s]*$/.test(c)))
    )
      return section;
    if (labels.length > 10 || labels.some((label) => label.length > 55)) {
      gap = 'Keep the grid to ten short headings and put supporting fields in another section.';
      return section;
    }
    gap = instrumentGap(design.design, labels);
    if (gap) return section;
    const row = '| ' + labels.map(() => '_____').join(' | ') + ' |';
    const text = [
      '| ' + labels.join(' | ') + ' |',
      '| ' + labels.map(() => '---').join(' | ') + ' |',
      ...Array<string>(rows).fill(row),
    ].join('\n');
    if (text.length > 6000) return section;
    fitted = true;
    return { ...section, text, ...(design.design.plot ? { heading: 'Plot · ' + design.design.plot } : {}) };
  });
  return {
    sections: result,
    gap: fitted
      ? ''
      : gap ||
        'The requested form needs writable rows. Provide a separate text section containing only a Markdown table with headings, a separator and one empty row. Keep instructions in another section.',
  };
}
