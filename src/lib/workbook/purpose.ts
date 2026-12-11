import { dateHeading } from './dateHeading';
import { rolesOf } from './firstLook';
import type { WorkbookProfile } from './read';

/** Explain the decision a workbook can support, with evidence the person can follow back to Excel. */
export function workbookPurpose(profile: WorkbookProfile, description?: string): { summary: string; identified: boolean } {
  const physical = profile.sheets.filter(s => !s.partOf && !s.derived);
  const role = rolesOf(profile);
  const lead = profile.sheets.find(s => s.name === role?.sheet);
  const sheet = physical.find(s => s.name === (lead?.partOf ?? lead?.derived?.from[0] ?? lead?.name))
    ?? physical.find(s => s.read && s.rows);
  const partial = profile.status === 'partial' ? 'From the part I could read: ' : '';
  if (!sheet) return {summary: description?.trim() || partial + 'I could not identify a table with enough evidence to explain what this workbook is used for.', identified: !!description?.trim()};

  const fields = sheet.columns.filter(c => c.named && !c.colour && c.name !== 'Shown by the filter' && c.type !== 'empty');
  const labels = fields.map(c => c.name);
  const measured = fields.filter(c => c.counts.number > 0).map(c => c.name);
  const contains = (pattern: RegExp) => measured.some(name => pattern.test(name));
  const groups = labels.filter(name => /^(?:shift|line|product|sku|machine|department)$/i.test(name));
  const output = contains(/\b(?:output|units produced|packs produced|tonnes|production volume)\b/i);
  const cost = contains(/\b(?:cost|spend|expenditure)\b/i);
  const target = contains(/\b(?:budget|target|standard)\b/i);
  const variance = contains(/\bvariance\b/i);
  const minutes = contains(/\b(?:minutes|mins|duration|downtime)\b/i);
  const reasons = labels.some(name => /\b(?:stop reason|reason|fault)\b/i.test(name));

  const days = fields.filter(field => dateHeading(field.name));
  const rowLabel = fields.find(field => !days.includes(field) && field.type === 'text');

  let reading: string;
  let identified = true;
  if (description?.trim()) {
    reading = 'The saved description for this workbook is “' + description.trim() + '”.';
  } else if (output && groups.length && cost && target && variance) {
    const labour = labels.some(name => /\b(?:labour|labor|staff|operator|agency)\b/i.test(name));
    const dimensions = groups.map(name => name.toLowerCase());
    const last = dimensions.pop();
    const breakdown = dimensions.length ? dimensions.join(', ') + ' and ' + last : last;
    reading = `This looks like a production performance and ${labour ? 'labour cost' : 'cost'} workbook. It can help you see how actual performance compares with target and investigate differences by ${breakdown}.`;
  } else if (minutes && reasons) {
    reading = 'This workbook records durations by reason. It can show which recorded reasons account for the most time.';
  } else if (days.length >= 2 && rowLabel) {
    const examples = rowLabel.top?.slice(0, 2).map(([label]) => '“' + label + '”').join(' and ');
    reading = '“' + sheet.name + '” is organised by date. Each row is labelled by “' + rowLabel.name + '”'
      + (examples ? ', for example ' + examples : '') + '. Read across a row to see its entry for each day, including '
      + days.slice(0, 2).map(field => '“' + field.name + '”').join(' and ') + '.';
  } else {
    identified = false;
    reading = 'The business purpose needs interpretation from the sheet map and the contents of the relevant sheets.';
  }

  const evidence = [
    measured.find(name => /\b(?:units produced|output|tonnes)\b/i.test(name)),
    measured.find(name => /\btotal\b.*\bcost\b/i.test(name)) ?? measured.find(name => /\bcost\b/i.test(name)),
    measured.find(name => /\bactual\b.*\bvariance\b/i.test(name)) ?? measured.find(name => /\bvariance\b/i.test(name)),
    measured.find(name => /\b(?:target|budget)\b/i.test(name)),
    ...groups, ...(role?.measures.map(m => m.column) ?? []), ...labels,
  ];
  const examples = [...new Set(evidence.filter((x): x is string => !!x))].slice(0, 4);
  const reports = physical.filter(s => s !== sheet && s.refersTo.some(name => name.toLowerCase() === sheet.name.toLowerCase()))
    .sort((a,b) => Number(/\b(board|overview|summary)\b/i.test(b.name)) - Number(/\b(board|overview|summary)\b/i.test(a.name)));
  const summary = [partial + reading,
    `“${sheet.name}” has ${sheet.rows.toLocaleString('en-GB')} data rows${examples.length ? ' with fields including ' + examples.map(name => '“' + name + '”').join(', ') : ''}.`,
    reports.length ? `Formulas on ${reports.slice(0, 3).map(s => '“' + s.name + '”').join(', ')} reference that sheet.` : '',
    variance ? 'For a variance, the heading alone does not tell me whether a positive value is favourable.' : '',
  ].filter(Boolean).join(' ');
  return {summary, identified};
}
