import type { DocumentDraft } from './knowledgeDocuments';

interface Worksheet {
  title: string;
  topics: string[];
  decision: string;
  columns: string[];
  check: string;
}

const worksheets: Worksheet[] = [
  { title: 'Shift handover', topics: ['shift handover', 'shift changeover handover'], decision: 'What must the incoming shift do first, and why?', columns: ['Line or asset', 'Condition at handover', 'Evidence or record', 'Next action', 'Owner and check time'], check: 'The incoming lead repeats the priority and knows where to find the original record.' },
  { title: 'Daily performance review', topics: ['daily performance review', 'daily tier meeting'], decision: 'Which deviation needs a decision today?', columns: ['Measure and unit', 'Period and target', 'Actual and source', 'Decision or escalation', 'Owner and review time'], check: 'Confirm period, unit and scope match before comparing actual with target. Assign the next review.' },
  { title: 'Bottleneck observation', topics: ['bottleneck observation', 'constraint observation'], decision: 'Where does work wait, and what would confirm the constraint?', columns: ['Time and station', 'Product or mix', 'Upstream queue', 'Downstream condition', 'Good units and observed interval'], check: 'Observe comparable intervals. Verify whether recovering time at the candidate increases finished output.' },
  { title: 'Improvement trial', topics: ['improvement trial', 'countermeasure trial'], decision: 'Did the change improve the agreed measure under comparable conditions?', columns: ['Change and prediction', 'Baseline and source', 'Trial result and source', 'Other changes', 'Adopt, adapt or stop'], check: 'Agree on a success criterion before the trial. Record unintended effects and the follow-up owner.' },
  { title: 'Changeover observation', topics: ['changeover observation'], decision: 'Which changeover activity is worth testing first?', columns: ['Observed activity', 'Start and end time', 'Machine running or stopped', 'Delay observed', 'Change to test'], check: 'Agree the boundary from last good unit to first good unit. Keep concurrent activities separate from elapsed machine time.' },
  { title: 'Customer visit brief', topics: ['customer visit', 'site visit planning'], decision: 'What decision must the visit enable?', columns: ['Question to resolve', 'Person or area', 'Evidence to request', 'Access agreed', 'Follow-up'], check: 'Confirm the scope with the customer and identify which records may be shared.' },
  { title: 'KPI definition', topics: ['kpi definition', 'measure definition'], decision: 'Could two people reproduce the same measure for the same period?', columns: ['Measure and purpose', 'Calculation and unit', 'Scope and exclusions', 'Source and frequency', 'Owner and response'], check: 'Test one period against source records. Specify how missing values and a zero denominator are handled.' },
  { title: 'Action effectiveness review', topics: ['action effectiveness review', 'countermeasure review'], decision: 'Is there enough evidence to close the action?', columns: ['Original problem', 'Action and owner', 'Expected change', 'Observed outcome and source', 'Close or follow up'], check: 'Check performance after implementation over the agreed period. Record any recurrence and who will review it.' },
];

export function operationsWorksheet(subject: string): DocumentDraft | undefined {
  const topic = subject.replace(/^blank\s+(?:(?:for|on)\s+)?/, '').trim();
  const sheet = worksheets.find(entry => entry.topics.includes(topic));
  if (!sheet) return;
  return { title: sheet.title + ' worksheet', sections: [
    { kind: 'text', heading: 'Decision', text: sheet.decision },
    { kind: 'text', heading: 'Record your observations', text: [
      '| ' + sheet.columns.join(' | ') + ' |',
      '| ' + sheet.columns.map(() => '---').join(' | ') + ' |',
      ...Array.from({ length: 3 }, () => '| ' + sheet.columns.map(() => '________').join(' | ') + ' |'),
    ].join('\n') },
    { kind: 'text', heading: 'Before you finish', text: sheet.check },
  ] };
}

// Match only a plain request. A more detailed brief belongs with the open-ended writer.
export function capacityFieldStudy(topic: string): DocumentDraft | undefined {
  const match = /^(?:to (?:go and )?(?:study|measure|observe) |(?:a )?(?:study of )?)line capacity (?:across|on|for) (?:a |the )?line (?:that has|with) (\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:assets?|stations?|machines?)$/.exec(topic);
  if (!match) return;
  const count = Number(match[1]) || 'zero one two three four five six seven eight nine ten'.split(' ').indexOf(match[1]);
  if (count < 1 || count > 20) return;
  const rows = Array.from({ length: count }, (_, i) => '| ' + (i + 1) + ' ______ | ______ | ______ | ______ | ______ | ______ |');
  return { title: 'Line capacity study · ' + count + ' assets', sections: [
    { kind: 'text', heading: 'Set up one observation window', text: 'Line ______   Product / pack ______   Date / shift ______   Observer ______\nStart ______   End ______   Common finished-unit equivalent ______\nSketch the flow and mark parallel paths, buffers and unit conversions. Repeat the sheet for a different product or window.' },
    { kind: 'text', heading: 'Record assets in flow order', text: ['| Asset | Running min | Own stop min | Starved min | Blocked min | Good units |', '|---|---|---|---|---|---|', ...rows].join('\n') },
    { kind: 'text', heading: 'Check what limited output', text: 'Record good units in the common unit. Use mutually exclusive times for each asset. Flag any uncovered minutes. Compare good units / running minutes with good units / (running minutes + own-stop minutes). Leave a rate blank when its denominator is zero. Starved means waiting for input. Blocked means unable to pass work downstream.' },
    { kind: 'text', heading: 'Verify at the line exit', text: 'Finished good units ______   Elapsed min ______   Actual good units/min ______\nQueue or buffer change ______   Candidate constraint and evidence ______\nGroup parallel assets before comparing serial stages. Check whether the suspected constraint had work available and space downstream. Agree a trial and see whether finished output rises on a comparable run.' },
  ] };
}
