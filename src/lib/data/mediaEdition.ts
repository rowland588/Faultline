import type { ConvReport } from './outputs';

export type EditionKind = 'briefing' | 'presentation';
export type EditionRequest = { kind: EditionKind | 'rename'; from?: ConvReport['purpose'] | 'presentation'; title?: string };
export type EditionTarget = { id: string; version: number } &
  ({ kind: EditionKind } | { kind: 'rename'; title: string });

// Explicit transformations only. Names of files, new topics, "instead", and
// questions about how to do something belong to their existing handlers.
export function editionRequest(words: string): EditionRequest | undefined {
  const s = words.trim().replace(/\s+/g, ' ').replace(/^luna[, ]+/i, '')
    .replace(/^(?:(?:please|can you|could you|would you)[, ]+)+/i, '').replace(/(?:,? please)?[.!?]*$/i, '');
  const rename = /^rename (?:this|the|that) (presentation|slide deck|slides|(?:team |shift )?briefing) to (.{1,140})$/i.exec(s);
  const format = (name: string) => /briefing/i.test(name) ? 'briefing' as const : 'presentation' as const;
  if (rename) return { kind: 'rename', from: format(rename[1]), title: rename[2].trim() };
  const output = '(?:a )?(slides|pptx|slide deck|presentation|(?:team |shift )?briefing)';
  const input = '(?:it|this|that|(?:this|that|the|my) (work instruction|sop|training guide|(?:team |shift )?briefing|presentation|slides|slide deck|document|report))';
  const to = new RegExp('^(?:turn|convert|make|put|transform) ' + input + ' (?:(?:into|to|as|in) )?' + output + '$', 'i').exec(s);
  const from = new RegExp('^(?:make|create|write|build|prepare|draft) (?:me )?' + output + ' (?:from|using|based on|of) ' + input + '$', 'i').exec(s);
  const short = /^(?:and )?(?:as )?(?:a )?(slides|pptx|slide deck|presentation|(?:team |shift )briefing)$/i.exec(s);
  const destination = to?.[2] ?? from?.[1] ?? short?.[1];
  if (!destination) return;
  const source = (to?.[1] || from?.[2] || '').toLowerCase();
  return {
    kind: format(destination),
    from: source === 'work instruction' ? 'instruction' : source === 'sop' ? 'sop' :
      source === 'training guide' ? 'training' : !source || /^(document|report)$/.test(source) ? undefined : format(source),
  };
}

function isFormat(report: ConvReport, format: EditionRequest['from']) {
  return !format || (format === 'presentation' ? report.form === format : report.form === 'report' && report.purpose === format);
}

// An empty selection means the selected reply has no usable source. It must
// never silently fall back to a more recent document.
export function selectEdition(reports: ConvReport[], request: EditionRequest, selected?: string[]):
  EditionTarget | { why: string } | undefined {
  const matches = reports.filter(r => r.sections.length && isFormat(r, request.from));
  const choices = selected ? matches.filter(r => selected.includes(r.id) || selected.includes(r.id + '@' + r.version)) : matches;
  if (!choices.length) {
    if (selected) return { why: 'I can’t verify that version. Open the document you want to use.' };
    if (request.from) return { why: 'I can’t find that document in this chat. Which source should I use?' };
    return;
  }
  if (choices.length > 1 && (selected || request.from)) {
    return { why: 'Which one should I use? ' + choices.map(r => r.title).join(' or ') + '?' };
  }
  const source = choices[choices.length - 1];
  const ref = { id: source.id, version: source.version };
  if (request.kind !== 'rename') return { ...ref, kind: request.kind };
  if (!request.title) return { why: 'What title should I use?' };
  return { ...ref, kind: 'rename', title: request.title };
}

export const briefingQuestion = 'Ask someone to show the check, explain what would make them stop and identify where they would record an exception.';

// Build from the persisted revision, inside the conversation write. Keep
// evidence pointers and warnings but never inherit delivery or approval state.
export function makeEdition(reports: ConvReport[], target: EditionTarget, now: number, uid: () => string):
  { why: string } | { report: ConvReport; reports?: ConvReport[] } {
  const parent = reports.find(r => r.id === target.id && r.version === target.version && r.sections.length);
  if (!parent) return { why: 'That document changed. Open the current version and I’ll use it.' };
  const { kind } = target;
  if (kind === 'rename') {
    if (!target.title.trim() || target.title.length > 140) return { why: 'What title should I use? Keep it under 140 characters.' };
    if (parent.title === target.title) return { report: parent };
    const report = { ...parent, title: target.title, version: parent.version + 1, updated: now };
    return { report, reports: reports.map(r => r === parent ? report : r) };
  }
  if (isFormat(parent, kind)) return { report: parent };
  const existing = reports.find(r => r.derivedFrom?.id === parent.id && r.derivedFrom.version === parent.version &&
    r.derivedFrom.kind === kind && isFormat(r, kind));
  if (existing) return { report: existing };
  if (parent.sections.some(s => s.unbacked?.length)) return { why: 'Some figures still need evidence. Check those figures before sharing this as a new document.' };
  const sections = parent.sections.map(s => {
    const section = { ...s, id: 'S' + uid().slice(0, 5) };
    // Only reword our own generated provenance header. Site caveats and
    // instructions are evidence and must survive every transformation.
    if (/^What this (?:work instruction|SOP) is from$/.test(s.heading) &&
        s.text?.endsWith('Nothing was added that the file does not say. It is a draft — not an agreed site procedure.')) {
      section.heading = 'Draft for review';
      section.text = s.text.replace('Nothing was added that the file does not say. It is a draft — not an agreed site procedure.',
        'Check the steps against the approved site procedure before use.');
    }
    return section;
  });
  const briefing = kind === 'briefing';
  if (briefing) {
    const process = parent.purpose === 'instruction' || parent.purpose === 'sop' || sections.some(s => s.kind === 'process');
    sections.push({
      id: 'S' + uid().slice(0, 5), kind: 'text', heading: process ? 'Check understanding before starting' : 'Agree the next step',
      text: process ? briefingQuestion + ' Confirm any unclear step with the process owner before use.' :
        'Which finding needs attention first? Agree who will check it, what evidence they will bring back and when the team will review it.',
    });
  }
  const subject = parent.title.replace(/(?: — (?:work instruction|SOP|team briefing|slides))+$/i, '') || parent.title;
  const report: ConvReport = {
    id: 'D' + uid().slice(0, 6), version: 1, at: now, updated: now, sections,
    form: briefing ? 'report' : 'presentation', purpose: briefing ? 'briefing' : undefined,
    title: subject.slice(0, 120) + (briefing ? ' — team briefing' : ' — slides'),
    derivedFrom: { id: parent.id, version: parent.version, title: parent.title, kind },
    sourceNote: parent.sourceNote || 'Based on “' + parent.title + '” v' + parent.version + '.',
  };
  return { report, reports: [...reports, report] };
}
