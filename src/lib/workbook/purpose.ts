import { dateHeading } from './dateHeading';
import { rolesOf } from './firstLook';
import type { WorkbookProfile, SheetProfile } from './read';

const quoted = (s: string) => '“' + s + '”';

/** Describe the relationship the rows actually record when the business aim is unfamiliar. */
function describeLayout(sheet: SheetProfile): string {
  const fields = sheet.columns.filter(c => c.named && !c.hidden && !c.colour && c.name !== 'Shown by the filter' && c.type !== 'empty');
  if (sheet.form) return '“' + sheet.name + '” is laid out as a form. It keeps the answers beside the prompts they belong to.';
  const label = fields.find(c => c.type === 'text' && c.unique) ?? fields.find(c => c.type === 'text' || c.type === 'date');
  const values = fields.filter(c => c !== label && c.type === 'number' && !c.seq);
  const others = (values.length ? values : fields.filter(c => c !== label)).slice(0, 2);
  if (label && others.length) {
    return 'On ' + quoted(sheet.name) + ', each entry records ' + others.map(c => quoted(c.name)).join(' and ')
      + ' against ' + quoted(label.name) + '.';
  }
  if (fields.length) return 'On ' + quoted(sheet.name) + ', I can see entries for ' + fields.slice(0, 2).map(c => quoted(c.name)).join(' and ')
    + '. The headings alone don’t establish what these entries are used to decide.';
  return 'I can read entries on ' + quoted(sheet.name) + ', but there are no clear labels to tell me what they represent.';
}

/** Explain the decision a workbook can support, with evidence the person can follow back to Excel. */
export function workbookPurpose(profile: WorkbookProfile, description?: string): { opening: string; summary: string; identified: boolean } {
  const physical = profile.sheets.filter(s => !s.partOf && !s.derived);
  const role = rolesOf(profile);
  const lead = profile.sheets.find(s => s.name === role?.sheet);
  const sheet = physical.find(s => s.name === (lead?.partOf ?? lead?.derived?.from[0] ?? lead?.name))
    ?? physical.find(s => s.state === 'visible' && s.read && s.rows)
    ?? physical.find(s => s.read && s.rows);
  const partial = profile.status === 'partial' ? 'From the part I could read: ' : '';
  if (!sheet) {
    const opening = description?.trim() ? 'The saved description is ' + quoted(description.trim()) + '.'
      : 'I couldn’t find readable entries that show what this workbook is used for.';
    return { opening, summary: partial + opening, identified: !!description?.trim() };
  }

  const fields = sheet.columns.filter(c => c.named && !c.hidden && !c.colour && c.name !== 'Shown by the filter' && c.type !== 'empty');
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
  } else if (labels.some(name => /^(?:action|task|action item)$/i.test(name)) &&
      labels.some(name => /^(?:owner|assignee|assigned to)$/i.test(name)) &&
      labels.some(name => /^(?:due|due date|deadline)$/i.test(name))) {
    reading = quoted(sheet.name) + ' is an action tracker. Each row ties a task to the person responsible and the date it is due.';
  } else if (minutes && reasons) {
    const reason = fields.find(c => /\b(?:stop reason|reason|fault)\b/i.test(c.name));
    const example = reason?.top?.find(([value]) => value.trim() && value.length <= 60)?.[0];
    reading = '“' + sheet.name + '” records time by reason' + (example ? ', including ' + quoted(example) : '') + '. It can show which reasons account for the most time.';
  } else if (days.length >= 2 && rowLabel) {
    const examples = rowLabel.top?.slice(0, 2).map(([label]) => '“' + label + '”').join(' and ');
    const statuses = [...new Set(days.flatMap(day => day.top?.map(([entry]) => entry) ?? []))]
      .filter(entry => /^(?:green|amber|red|pass|fail|open|closed|complete|pending)$/i.test(entry)).slice(0, 2);
    reading = '“' + sheet.name + '” is organised by date. Each row is labelled by “' + rowLabel.name + '”'
      + (examples ? ', for example ' + examples : '') + '. Read across a row to see its entry for each day, including '
      + days.slice(0, 2).map(field => '“' + field.name + '”').join(' and ') + '.'
      + (statuses.length ? ' The recorded statuses include ' + statuses.map(quoted).join(' and ') + '.' : '');
  } else {
    identified = false;
    reading = describeLayout(sheet);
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
  const report = reports[0];
  const opening = reading + (report ? ' The ' + quoted(report.name) + ' sheet draws on ' + quoted(sheet.name) + '.' : '');
  const summary = [partial + opening,
    `“${sheet.name}” has ${sheet.rows.toLocaleString('en-GB')} data rows${examples.length ? ' with fields including ' + examples.map(name => '“' + name + '”').join(', ') : ''}.`,
    variance ? 'For a variance, the heading alone does not tell me whether a positive value is favourable.' : '',
  ].filter(Boolean).join(' ');
  return {opening, summary, identified};
}
