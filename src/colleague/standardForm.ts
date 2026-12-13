import type { DocumentDraft } from './knowledgeDocuments';
import { fitDocumentSections } from './documentDesign';
import { manufacturingDesign } from './manufacturingDesign';

// Only a short, unqualified request takes the local route. The author can use
// the same renderer and checks for a new process or a different set of fields.
export function standardForm(brief: string, kind: string): DocumentDraft | undefined {
  const plan = manufacturingDesign(brief, kind);
  if (!plan.capture || plan.digital) return;
  const plain = brief
    .toLowerCase()
    .replace(/^(?:an?|the) /, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ');
  let title = '',
    setup = '',
    guidance = '',
    close = '',
    fields: string[] = [];
  if (
    plan.checks &&
    /^(?:(?:paper|printable) )?(?:(?:daily|shift|tier|production|team) )?(?:meeting )?process confirmation(?: (?:document|sheet|form|checklist))?(?: for (?:a |the )?(?:(?:daily|shift|tier|production|team) )?(?:meeting|huddle|production line|line|process))?$/.test(
      plain,
    )
  ) {
    const room = plan.checks === 'meeting';
    title = room ? 'Meeting process confirmation' : 'Process confirmation on the line';
    setup = room
      ? 'Meeting __________   Date / shift __________   Chair __________   Observer __________'
      : 'Area / station __________   Product __________   Date / shift __________   Observer __________';
    guidance = room
      ? 'Check the agreed meeting routine. For example, was the last action reviewed with evidence? Did the team decide who will respond to today’s gap? Record what happened.'
      : 'Observe one cycle with the operator. Compare each step to the current authorised standard. Record the actual condition, including any workarounds. Use the approved reaction plan for a deviation.';
    fields = room
      ? ['Agreed check', 'Observed evidence', 'Decision or gap', 'Owner', 'Due date', 'Recheck']
      : ['Step / standard', 'Actual observation', 'Gap or response', 'Owner', 'Recheck'];
    close = room
      ? 'At the next review, ask the owner to show the result. Record what changed and carry unresolved gaps forward.'
      : 'Repeat the check on another cycle. Record when, who checked and what evidence showed the standard was restored.';
  } else {
    const measured =
      /^(?:printable |blank |paper )?(?:spc|statistical process control|control chart)(?: (?:recording sheet|sheet|chart|form|document))? (?:for|to record|to monitor) (?:individual )?([a-z][a-z -]{1,36}(?:weight|thickness|diameter|length|pressure|volume|temperature|time|width|moisture|strength|torque|height|depth))(?: (?:in )?(\(?[a-z°%/]{1,6}\)?))?$/.exec(
        plain,
      );
    if (
      !measured ||
      /\b(?:and|vs|by|with|compare|versus|against|or|mean|average)\b/.test(plain) ||
      (measured[2] &&
        !/^\(?(?:kg|g|mg|mm|cm|m|um|ml|l|bar|psi|°?c|°?f|s|sec|min|%|nm|n)\)?$/.test(measured[2]))
    )
      return;
    const label = brief
      .slice(plain.indexOf(measured[1]) + brief.toLowerCase().indexOf(plain))
      .replace(/[.!?]+$/, '');
    title = 'SPC · ' + label;
    setup =
      'Product / station __________   Gauge / unit __________   Frequency __________   Date / shift __________';
    guidance =
      'Record one individual reading per sample in time order. Moving range is the absolute difference from the previous reading. Leave it blank on the first row, after a gap or after a process change.';
    fields = ['Sample / time', label, 'Moving range', 'Change / response'];
    close =
      'Review moving range first, then the individual readings. Use only limits from an approved stable baseline. For a signal, follow the site reaction plan and record the verification.';
  }
  const text =
    '| ' +
    fields.join(' | ') +
    ' |\n| ' +
    fields.map(() => '---').join(' | ') +
    ' |\n| ' +
    fields.map(() => '').join(' | ') +
    ' |';
  const result = fitDocumentSections(brief, kind, [{ kind: 'text', heading: 'Observations', text }]);
  if (result.gap) return;
  return {
    title,
    sections: [
      { kind: 'text', heading: 'Before you start', text: setup + '\n\n' + guidance },
      { kind: 'text', heading: result.sections[0].heading ?? 'Observations', text: result.sections[0].text },
      { kind: 'text', heading: 'Verify the result', text: close },
    ],
  };
}
