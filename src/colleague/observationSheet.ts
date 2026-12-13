import { drawWasteStudy, wasteStreams, wasteBrief, validWasteStudy, wasteColumns, type WasteStudy } from './wasteStudy';
import { workedPage, workedPlots } from './speedPlots';
import type { ConvReport } from '../lib/data/outputs';
import { requestedRows } from './documentDesign';
import { getStudy } from '../db';
import { standingArtifacts, patchHtmlArtifact, saveHtmlArtifact, type StandingArtifact } from './htmlArtifacts';

import { speedEdit } from './studyRequirements';

export interface ObservationSheet {
  output?: 'excel';
  line: string;
  factor: string;
  response: string;
  massWaste: boolean;
  wasteStudy?: WasteStudy;
  shiftTrend?: boolean;
  rows?: number;
  extra?: string[];
  lastEdit?: string;
}

function cleanLabel(value: string) {
  return value
    .trim()
    .replace(/[.!?,;]+$/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 50);
}

/** A request to collect new observations. Questions about existing data go to the analyst. */
export function requestedObservationSheet(text: string): ObservationSheet | undefined {
  text = text.trim()
    .replace(/\bdocu(?:mnet|met)\b/gi,'document')
    .replace(/\blune (?=s[op]eed\b)/gi,'line ')
    .replace(/\bsoeed\b/gi,'speed')
    .replace(/\bunits (?=\d+ production line\b)/gi,'unit ')
    .replace(/^(?:(?:hey )?luna[, ]+)?(?:please )?(?:i (?:want(?:ed)?|need|would like)|i['’]d like) (?:you )?to (?=(?:make|build|create|design|print|prepare|write)\b)/i, '')
    .replace(/^(?:i (?:want|need)|i['’]d like) (?:a |the )?(?=(?:speed|waste|document|sheet|form)\b)/i,'Make a ')
    .replace(/\bspeed[-– ](?:and|&)[-– ]waste\b/ig,'speed and waste');
  if (/\b(?:online|digital|interactive|meeting|process confirmation|fillable|checklist|procedure|sop|training)\b/i.test(text)) return;
  if (/^on (?:unit|line) \w+ we need to measure\b/i.test(text) && /\bcan you draw up the paperwork\??$/i.test(text))
    text = 'Make a sheet ' + text;
  const pair = /\bspeed\b/i.test(text) && /\bwaste\b/i.test(text);
  const pairedForm = pair && /\b(?:document|recording sheet|sheet|form|paper|worksheet|pdf)\b/i.test(text)
    && !/\b(?:report|analyse|analyze|analysis|instructions?|sop|summari[sz]e|findings|results?|data from|figures|using|email|send|upload|export as html|powerpoint|guide)\b/i.test(text);
  const streams = pairedForm ? wasteBrief(text) : undefined;
  if (streams) text = text.replace(/\binclud(?:e|ing) (?=[a-z-]+(?: waste)? (?:and|&) [a-z-]+ waste\b)/i, 'record ');
  if (!streams && /\bwaste\b/i.test(text) && /\b(?:ounces?|oz|lbs?|pounds?|g|grams?|tonnes?|mg|tons?|ml)\b/i.test(text)) return;
  const excelOnly = /\b(?:excel only|only (?:in |as )?excel|xlsx only)\b/i.test(text);
  if (/\b(?:word document|docx|csv|powerpoint)\b/i.test(text) || (excelOnly && !streams)) return;
  const rows = requestedRows(text);
  if (rows !== undefined && (rows < 1 || rows > 100)) return;
  const trend =
    /\bwaste\b/i.test(text) &&
    /\b(?:throughout|across|during|over|into|through|end of) (?:a |the |each )?shift\b/i.test(text);
  const count = rows ? { rows } : {};
  // A mixed brief belongs with the author, instead of silently dropping requested fields.
  if (
    /\b(?:include|including|add|plus|with (?:an? |the )?(?:field|column)|separate (?:section|page) for)\b/i.test(
      text,
    )
  )
    return;
  if (
    !/^(?:[\s,]*(?:hey|luna|please|okay|ok|and|also|now|can you|could you|would you|i want you to|i need you to)\b[\s,]*)*(?:make|build|create|design|print|generate|prepare|draw up|write|give me)\b/i.test(
      text.trim(),
    ) ||
    /\b(?:don['’]?t|do not|should we|if we|if I)\b/i.test(text) ||
    (!trend && !pairedForm &&
      !/\b(?:sheet|form|paper|clipboard|recording tool|waste for line)\b/i.test(text) &&
      !/\b(?:document|documnet|documet)\s+(?:to|for)\s+(?:measure|measuring|study|studying|track|tracking|record|recording)\b/i.test(
        text,
      )) ||
    /\b(?:existing|uploaded|attached|yesterday['’]s|last week['’]s)\b/i.test(text) ||
    (!trend && !pairedForm && !/\b(?:track|record|measure|study|compare|correlat\w*|against|versus|vs)\b/i.test(text))
  )
    return;
  const named = text.match(
    /\bline\s+(?:["“]([^"”]+)["”]|([^,.;:?!\n]+?)(?=\s+(?:(?:i|we)\s+(?:want|need)|(?:want|need)\s+to|to\s+(?:compare|record|track|study|measure)|speed|waste|where|because)\b|[,.;:?!\n]|$))/iu,
  );
  const label = cleanLabel(named?.[1] ?? named?.[2] ?? '');
  const unit = /\b(unit|cell|plant|area|station|site)\s+(\d+[A-Za-z]?|[a-z]|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(text);
  const line = unit ? unit[0].replace(/^./,x=>x.toUpperCase()) : label ? 'Line ' + label.replace(/^([a-z])$/, (x) => x.toUpperCase()) : '';
  if (
    /\b(?:explain|training|presentation|lesson|yesterday|last shift|from (?:this|my|the) (?:file|workbook|data)|dashboard)\b/i.test(
      text,
    )
  )
    return;
  if (
    trend &&
    !/\b(?:speed|cost|litres?|volume|rejects?|defects?|pieces|units|temperature|humidity|counts?)\b/i.test(
      text,
    )
  )
    return {
      line,
      ...count,
      factor: 'Minutes into shift',
      response: 'Waste rate',
      massWaste: true,
      shiftTrend: true,
    };
  if (
    /\bspeed\b/i.test(text) &&
    /\bwaste\b/i.test(text) &&
    !/\b(?:cost|energy|downtime|water|money|litres?|meters?|metres?)\b/i.test(text)
  )
  {
    if (streams) return {
      line: unit && /\bproduction line\b/i.test(text) ? line + ' production line' : line,
      rows: rows ?? 12, factor: 'Actual running speed', response: 'Waste (' + (streams.unit ?? 'kg') + ')', massWaste: false, wasteStudy: streams,
      ...(excelOnly ? {output: 'excel' as const} : {}),
    };
    if (wasteStreams(text).length || /\b(?:start|starting|initial|setpoint|pounds?|lbs?|grams?|minutes?|intervals?)\b|\bwaste (?:types?|streams?)\b|\b(?:bread|dough) waste\b/i.test(text)) return;
    return { line, ...count, factor: 'Actual running speed', response: 'Waste rate', massWaste: true };
  }
  if (/\b(?:spc|control chart|statistical process control)\b/i.test(text)) return;
  const names = text.match(
    /\b(?:compare|comparison of|correlation between)\s+(.+?)\s+(?:with|and|versus|against)\s+(.+?)(?=\s+(?:on|for|at)\s+(?:the\s+)?line\b|[?.!;]|$)/i,
  );
  if (
    names &&
    /\b(?:operators?|shifts?|brands?|categories|lines?|machines?|teams?|colou?rs?)\b/i.test(
      names[1] + ' ' + names[2],
    )
  )
    return;
  if (!names || names[1].length > 50 || names[2].length > 50) return;
  return { line, ...count, factor: cleanLabel(names[1]), response: cleanLabel(names[2]), massWaste: false };
}

const safe = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export function sheetTitle(s: ObservationSheet) {
  if (s.wasteStudy) return (s.line ? s.line + ' · ' : '') + 'Speed and waste by type';
  return (
    (s.line ? s.line + ' · ' : '') +
    (s.shiftTrend
      ? 'Waste through the shift'
      : s.massWaste
        ? 'Speed and waste'
        : s.factor + ' and ' + s.response)
  );
}
export function sheetColumns(s: ObservationSheet) {
  if (s.wasteStudy) return [...wasteColumns(s.wasteStudy), ...(s.extra ?? []), 'Notes'];
  return [
    'Run',
    ...(s.massWaste ? ['From – to', 'Waste seen at'] : ['First reading at', 'Second reading at']),
    s.factor,
    ...(s.massWaste ? ['Material input (kg)', 'Discarded waste (kg)', 'Waste (%)'] : [s.response]),
    ...(s.extra ?? []),
    'Conditions / exceptions',
  ];
}
const fields = (s: ObservationSheet) => [
  s.line || 'Line',
  'Date / shift',
  'Product / SKU and pack size',
  'Observer',
  s.shiftTrend ? 'Shift start time' : s.factor + ' · unit and source',
  s.massWaste ? 'Waste stream included' : s.response + ' · unit and source',
];
const guidance = (s: ObservationSheet) =>
  s.massWaste
    ? [
        s.shiftTrend
          ? 'Use equal windows from shift start. Record elapsed minutes at each window end. Match waste to input. Note product, restarts, breaks and rework.'
          : 'Use actual average speed while running. Record the start and end of each window. Match downstream waste to the material that ran at that speed; allow for travel time.',
        'Waste (%) = 100 × discarded kg / input kg. Example only: 1.8 kg out of 120 kg = 1.50%.',
        'Use a new sheet if the product, pack size or waste definition changes. Count material once. Record interruptions. Leave missing readings blank.',
      ]
    : [
        'Record both readings for the same run and declare the units and measurement sources.',
        'Use one product and pack size per sheet. Record changes in conditions. Leave missing observations blank.',
        'Compare the paired readings across runs. An association by itself does not establish the cause.',
      ];

export function observationHtml(s: ObservationSheet) {
  if (s.wasteStudy) return drawWasteStudy(s, sheetTitle(s));
  const cols = sheetColumns(s),
    title = sheetTitle(s);
  const encoded = encodeURIComponent(JSON.stringify(s));
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    safe(title) +
    '</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font:15px/1.45 system-ui;color:#193435;padding:2vw;margin:0}h1{font-size:clamp(25px,4vw,36px);margin:0}header{color:#0e6961;font-weight:700}.fields{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:18px 0}.fields span{padding-bottom:17px;border-bottom:1px solid #889792}table{width:100%;border-collapse:collapse}th,td{border:1px solid #b2c0b8;padding:5px;text-align:left}th{background:#e9f3ef}td{height:34px}p{margin:.5em 0}.scroll{overflow:auto}@media print{body{font-size:10pt;padding:0}td{height:10mm}.scroll{overflow:visible}}@media screen and (max-width:500px){.fields{grid-template-columns:1fr 1fr}table{min-width:650px}}</style><body data-floor-sheet="' +
    safe(encoded) +
    '"><header>LUNA · Floor study</header><h1>' +
    safe(title) +
    '</h1>' + (s.massWaste && !s.shiftTrend ? workedPlots() : '') + '<div class="fields">' +
    fields(s)
      .map((f) => '<span>' + safe(f) + '</span>')
      .join('') +
    '</div><p>' +
    safe(guidance(s)[0]) +
    '</p><div class="scroll"><table><thead><tr>' +
    cols.map((c) => '<th>' + safe(c) + '</th>').join('') +
    '</tr></thead><tbody>' +
    Array.from(
      { length: s.rows ?? 8 },
      (_, i) =>
        '<tr><td>' +
        (i + 1) +
        '</td>' +
        cols
          .slice(1)
          .map(() => '<td></td>')
          .join('') +
        '</tr>',
    ).join('') +
    '</tbody></table></div>' +
    guidance(s)
      .slice(1)
      .map((g) => '<p>' + safe(g) + '</p>')
      .join('') +
    (s.shiftTrend
      ? '<section><h2>Does the waste rate rise?</h2><p>Plot waste percentage against minutes from shift start. Mark restarts and product changes. Repeat on similar shifts to see whether the pattern follows elapsed time or a particular event.</p></section>'
      : s.massWaste
        ? '<section><h2>Plot the readings</h2><p>Plot speed and waste percentage on separate charts on the same clock scale, using the speed window end and the time waste was observed. Mark speed changes, stops and changeovers. Then plot one point per matched window: speed across, waste percentage up. The PDF has blank graph paper. The Excel workbook draws all three charts from your readings.</p></section>'
        : '<p>Compare the time plots and paired readings. For numerical observations, use the workbook to see the scatter plot.</p>') +
    '</body></html>'
  );
}

export function readObservationSheet(html: string): ObservationSheet | undefined {
  const attr = html.match(/data-floor-sheet="([^"]{1,2500})"/)?.[1];
  if (!attr) return;
  try {
    const s = JSON.parse(decodeURIComponent(attr.replace(/&#39;/g, "'")));
    if (
      s &&
      typeof s.massWaste === 'boolean' &&
      (s.wasteStudy === undefined || (!s.massWaste && validWasteStudy(s.wasteStudy))) &&
      [s.line, s.factor, s.response].every((x) => typeof x === 'string' && x.length <= 60) &&
      s.factor &&
      s.response &&
      (s.rows === undefined || (Number.isInteger(s.rows) && s.rows >= 1 && s.rows <= 100)) &&
      (s.extra === undefined ||
        (Array.isArray(s.extra) &&
          s.extra.length <= 3 &&
          s.extra.every((x: unknown) => typeof x === 'string' && x.length <= 30))) &&
      (s.shiftTrend === undefined || (s.shiftTrend === true && s.massWaste))
    )
      return {
        ...(s.output === 'excel' && s.wasteStudy ? {output: 'excel' as const} : {}),
        line: s.line,
        factor: s.factor,
        response: s.response,
        massWaste: s.massWaste,
        ...(s.wasteStudy ? {wasteStudy:s.wasteStudy} : {}),
        ...(s.rows ? { rows: s.rows } : {}),
        ...(s.shiftTrend ? { shiftTrend: true } : {}),
        ...(s.extra?.length ? { extra: s.extra } : {}),
        ...(typeof s.lastEdit === 'string' ? { lastEdit: s.lastEdit.slice(0, 100) } : {}),
      };
  } catch {
    /* An old or damaged sheet still has its original HTML. */
  }
}

export async function keepObservationSheet(cid: string, turnId: string, sheet: ObservationSheet) {
  const now = Date.now();
  const report: ConvReport = {
    id: 'observation-' + turnId,
    title: sheetTitle(sheet),
    form: 'report',
    sections: [],
    version: 1,
    at: now,
    updated: now,
  };
  const html = observationHtml(sheet);
  const saved = await saveHtmlArtifact(cid, report, html, undefined, undefined, 'observation-sheet');
  const stored = await getStudy(saved.id);
  const readBack = stored && (await standingArtifacts([stored])).find(a => a.id === saved.id);
  if (!readBack || readBack.conversationId !== cid || readBack.html !== html || !readObservationSheet(readBack.html))
    throw new Error('I could not verify the saved study. Check Artifacts before trying again.');
  return saved;
}

export function studyReference(file: {id:string; reportVersion:number}) {
  return file.id.slice(0,8).toUpperCase() + '-R' + file.reportVersion;
}

export async function paperObservationPdf(sheet: ObservationSheet, reference?:string): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  if (sheet.wasteStudy) {
    const copy = new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
    drawWasteStudy(sheet,sheetTitle(sheet),copy,reference);
    return copy.output('blob');
  }
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cell = (words: string, x: number, y: number, size: number, bold = false, width = 275) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.text(pdf.splitTextToSize(words, width), x, y);
  };
  if (sheet.massWaste && !sheet.shiftTrend) {
    workedPage(pdf);
    pdf.addPage();
    pdf.setLineWidth(.2);
  }
  const total = sheet.rows ?? 8;
  for (let first = 0; first < total; first += 8) {
    if (first) pdf.addPage();
    const pageRows = Math.min(8, total - first);
    pdf.setTextColor(14, 99, 92);
    cell('LUNA   /   FLOOR STUDY', 10, 11, 10, true);
    if (reference) cell('Study ' + reference + '   /   Page ' + (first/8+1) + ' of ' + Math.ceil(total/8), 207, 11, 10, true);
    pdf.setTextColor(24, 48, 49);
    cell(sheetTitle(sheet), 10, 22, 18, true);
    fields(sheet).forEach((label, i) => {
      const x = 10 + (i % 3) * 92,
        y = 38 + Math.floor(i / 3) * 16;
      cell(label, x, y, 8, true, 88);
      pdf.setDrawColor(157, 172, 166);
      pdf.line(x, y + 6, x + 86, y + 6);
    });
    cell(guidance(sheet)[0], 10, 70, 9);
    const cols = sheetColumns(sheet),
      sizes = sheet.massWaste ? [12, 31, 28, 41, 40, 40, 26] : [12, 34, 34, 57, 57];
    const widths = [...sizes, ...(sheet.extra ?? []).map(() => 37), sheet.massWaste ? 59 : 94];
    const scale = 277 / widths.reduce((a, b) => a + b, 0);
    const bottom = 90 + 10.5 * pageRows;
    let x = 10;
    pdf.setFillColor(229, 240, 233);
    pdf.rect(x, 76, 277, 14, 'F');
    cols.forEach((label, i) => {
      cell(label, x + 2, 81, 8, true, widths[i] * scale - 3);
      pdf.line(x, 76, x, bottom);
      x += widths[i] * scale;
    });
    pdf.line(x, 76, x, bottom);
    for (let i = 0; i <= pageRows; i++) {
      const y = 90 + i * 10.5;
      pdf.line(10, y, 287, y);
      if (i < pageRows) cell(String(first + i + 1), 12, y + 7, 9);
    }
    cell(guidance(sheet)[1], 10, 184, 9, true);
    cell(guidance(sheet)[2], 10, 195, 9);
  }
  {
    pdf.addPage();
    if (reference) cell('Study ' + reference + '   /   Graphs', 211, 9, 9, true);
    cell(sheetTitle(sheet).slice(0, 65) + ' | Plot your observations', 12, 16, 13, true);
    cell(
      'Use the same clock scale on the left. Space times proportionally. Mark stops, breaks and product changes.',
      12,
      27,
      10,
    );
    const grid = (title: string, x: number, y: number, w: number, h: number, axis: string) => {
      cell(title, x, y - 4, 10, true, w);
      pdf.setDrawColor(176, 190, 183);
      for (let i = 0; i <= 8; i++) pdf.line(x + (w * i) / 8, y, x + (w * i) / 8, y + h);
      for (let i = 0; i <= 4; i++) pdf.line(x, y + (h * i) / 4, x + w, y + (h * i) / 4);
      cell(axis, x, y + h + 10, 8, false, w);
    };
    const outcome = sheet.massWaste ? 'Waste (% of input)' : sheet.response;
    grid(
      sheet.shiftTrend ? sheet.factor : sheet.factor + ' (unit: ______)',
      18,
      45,
      142,
      42,
      sheet.massWaste ? 'Window-end time' : 'First reading time',
    );
    grid(
      outcome,
      18,
      122,
      142,
      42,
      sheet.massWaste ? 'Waste collection time (same clock scale)' : 'Second reading time (same clock scale)',
    );
    grid(outcome, 180, 45, 100, 95, sheet.factor);
    cell(
      sheet.shiftTrend
        ? 'Check for an upward trend. Repeat on comparable shifts. Check whether a rise follows a restart or a change of product.'
        : 'One point per matched pair. Compare similar products. Allow for delays between the two readings.',
      180,
      161,
      9,
      false,
      98,
    );
    cell(
      'What changed first? _________________________   What else changed? _________________________',
      14,
      193,
      10,
    );
  }
  return pdf.output('blob');
}

export function studyChange(words: string) {
  const instruction = words.trim().replace(/^(?:luna[, ]+)?(?:please )?(?:(?:can|could|would) you )?/i, '');
  const setpoint = speedEdit(instruction);
  if (setpoint) return { setpoint, rows: undefined, field: undefined, remove: false, separate: false };
  if (
    !/^(?:add|include|record|move|put|change|allow|give|make|remove|drop|use|increase|reduce|expand|leave)\b/i.test(
      instruction,
    ) ||
    /\b(?:instead of|don.t|do not|new sheet|copy|project|task|action|dashboard|customer|email|remind|report)\b/i.test(
      instruction,
    )
  )
    return;
  const rows = requestedRows(instruction);
  const field =
    /^(?:add|include|record|remove|drop)\s+(?:(?:an?|the) )?(?:(?:field|column) (?:for|called) )?([\p{L}][\p{L}\d °%()/-]{0,29}?)(?=\s+(?:and |to (?:it|this|the)|from (?:it|this|the)|column\b)|[,.;!?]|$)/iu
      .exec(instruction)?.[1]
      ?.trim();
  const separate = /\b(?:plots?|graphs?|charts?)\b.*\b(?:separate|own|another|next|second) page\b/i.test(
    instruction,
  );
  if (
    field &&
    /\b(?:graph|plot|chart|observations?|rows?|samples?|runs?|readings?|entries|photos?|pictures?|date range|filter)\b/i.test(
      field,
    )
  )
    return;
  if (!field && rows === undefined && !separate) return;
  return { rows, field, remove: /^(?:remove|drop)/i.test(instruction), separate };
}

export async function reviseObservationSheet(
  file: StandingArtifact,
  change: NonNullable<ReturnType<typeof studyChange>>,
  turnId: string,
) {
  let words = '';
  const artifact = await patchHtmlArtifact(file.id, (current) => {
    const sheet = readObservationSheet(current.html);
    if (!sheet || current.format !== 'observation-sheet') {
      words = 'I could not read this sheet. The original is still saved.';
      return current;
    }
    if (sheet.lastEdit === turnId) return current;
    if (change.rows !== undefined && (change.rows < 1 || change.rows > 100)) {
      words = 'How many rows would you like on paper, from 1 to 100?';
      return current;
    }
    if (change.setpoint) {
      if (!sheet.wasteStudy || (change.setpoint.implicit && sheet.wasteStudy.start === undefined)) {
        words = 'Which setting do you want to change?';
        return current;
      }
      sheet.wasteStudy.start = change.setpoint.value;
    }
    const field = change.field;
    const extra = sheet.extra ?? [];
    if (field) {
      const same = (name: string) => field.toLowerCase() === name.toLowerCase();
      if (change.remove && !extra.some(same)) {
        words = 'Which extra column should I remove? The calculation needs its original measurements.';
        return current;
      }
      if (change.remove) sheet.extra = extra.filter((name) => !same(name));
      else if (!sheetColumns(sheet).some(same)) {
        if (extra.length >= 3) {
          words =
            'There are three extra fields already. Which one should I replace to keep the paper legible?';
          return current;
        }
        sheet.extra = [...extra, field[0].toUpperCase() + field.slice(1)];
      }
    }
    if (change.rows) sheet.rows = change.rows;
    sheet.lastEdit = turnId;
    words = studyDescription(sheet);
    return { ...current, html: observationHtml(sheet), reportVersion: current.reportVersion + 1 };
  });
  if (!artifact) return { words: 'That sheet is no longer available.' };
  return { words: words || 'This edit was already saved.', artifact };
}

export function studyDescription(sheet: ObservationSheet) {
  const detail = sheet.extra?.length ? ' Extra fields: ' + sheet.extra.join(', ') + '.' : '';
  if (sheet.wasteStudy) {
    const {streams:[a,b],start} = sheet.wasteStudy;
    return (start !== undefined ? 'The first speed setting is ' + start + '. ' : '') +
      'Record actual speed, ' + a.toLowerCase() + ' waste and ' + b.toLowerCase() +
      ' waste in separate columns. Both weights are in ' + (sheet.wasteStudy.unit ?? 'kg') + '. ' +
      (sheet.wasteStudy.intervalMinutes ? 'Sample every ' + sheet.wasteStudy.intervalMinutes + ' min. ' : '') +
      (sheet.output === 'excel' ? 'Download the Excel workbook with three run charts and two scatter plots.' : 'Page 2 has three run charts and two scatter plots.') + detail;
  }
  const method = sheet.shiftTrend
    ? 'Compare waste as a percentage of input at equal intervals from shift start. Mark breaks and restarts so you can see whether they explain a rise.'
    : sheet.massWaste
      ? 'Match the waste to the material that ran at each speed. The plots preserve any delay before collection.'
      : 'Record both measurements for each run. Use the scatter plot for numeric pairs.';
  return (
    method + ' The sheet in Artifacts has ' + (sheet.rows ?? 8) + ' rows and separate graph paper. Photograph the completed pages here and say “Here are our trial results.”' + detail
  );
}
