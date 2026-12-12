import type { ConvReport } from '../lib/data/outputs';
import { saveHtmlArtifact } from './htmlArtifacts';

export interface ObservationSheet {
  line: string;
  factor: string;
  response: string;
  massWaste: boolean;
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
  if (
    !/^(?:[\s,]*(?:hey|luna|please|okay|ok|and|also|now|can you|could you|would you|i want you to|i need you to)\b[\s,]*)*(?:make|build|create|design|print|generate|prepare|draw up)\b/i.test(
      text.trim(),
    ) ||
    /\b(?:don['’]?t|do not|should we|if we|if I)\b/i.test(text) ||
    (!/\b(?:sheet|form|paper|clipboard|recording tool|waste for line)\b/i.test(text) &&
      !/\b(?:document|documnet|documet)\s+(?:to|for)\s+(?:measure|measuring|study|studying|track|tracking|record|recording)\b/i.test(text)) ||
    /\b(?:existing|uploaded|attached|yesterday['’]s|last week['’]s)\b/i.test(text) ||
    !/\b(?:track|record|measure|study|compare|correlat\w*|against|versus|vs)\b/i.test(text)
  )
    return;
  const named = text.match(
    /\bline\s+(?:["“]([^"”]+)["”]|([^,.;:?!\n]+?)(?=\s+(?:(?:i|we)\s+(?:want|need)|(?:want|need)\s+to|to\s+(?:compare|record|track|study|measure)|where|because)\b|[,.;:?!\n]|$))/iu,
  );
  const label = cleanLabel(named?.[1] ?? named?.[2] ?? '');
  const line = label ? 'Line ' + label.replace(/^([a-z])$/, (x) => x.toUpperCase()) : '';
  if (
    /\bspeed\b/i.test(text) &&
    /\bwaste\b/i.test(text) &&
    !/\b(?:cost|energy|downtime|water|money|litres?|meters?|metres?)\b/i.test(text)
  )
    return { line, factor: 'Actual running speed', response: 'Waste rate', massWaste: true };
  const names = text.match(
    /\b(?:compare|comparison of|correlation between)\s+(.+?)\s+(?:with|and|versus|against)\s+(.+?)(?=\s+(?:on|for|at)\s+(?:the\s+)?line\b|[?.!;]|$)/i,
  );
  if (!names || names[1].length > 50 || names[2].length > 50) return;
  return { line, factor: cleanLabel(names[1]), response: cleanLabel(names[2]), massWaste: false };
}

const safe = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
export function sheetTitle(s: ObservationSheet) {
  return (s.line ? s.line + ' · ' : '') + (s.massWaste ? 'Speed and waste' : s.factor + ' and ' + s.response);
}
export function sheetColumns(s: ObservationSheet) {
  return [
    'Run',
    'From – to',
    ...(s.massWaste ? ['Waste seen at'] : []),
    s.factor,
    ...(s.massWaste ? ['Material input (kg)', 'Discarded waste (kg)', 'Waste (%)'] : [s.response]),
    'Conditions / exceptions',
  ];
}
const fields = (s: ObservationSheet) => [
  s.line || 'Line',
  'Date / shift',
  'Product / SKU and pack size',
  'Observer',
  s.factor + ' · unit and source',
  s.massWaste ? 'Waste stream included' : s.response + ' · unit and source',
];
const guidance = (s: ObservationSheet) =>
  s.massWaste
    ? [
        'Use actual average speed while running. Record the start and end of each window. Match downstream waste to the material that ran at that speed; allow for travel time.',
        'Waste (%) = 100 × discarded kg / input kg. Example only: 1.8 kg out of 120 kg = 1.50%.',
        'Use a new sheet if the product, pack size or waste definition changes. Count material once. Record interruptions. Leave missing readings blank.',
      ]
    : [
        'Record both readings for the same run and declare the units and measurement sources.',
        'Use one product and pack size per sheet. Record changes in conditions. Leave missing observations blank.',
        'Compare the paired readings across runs. An association by itself does not establish the cause.',
      ];

export function observationHtml(s: ObservationSheet) {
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
    '</h1><div class="fields">' +
    fields(s)
      .map((f) => '<span>' + safe(f) + '</span>')
      .join('') +
    '</div><p>' +
    safe(guidance(s)[0]) +
    '</p><div class="scroll"><table><thead><tr>' +
    cols.map((c) => '<th>' + safe(c) + '</th>').join('') +
    '</tr></thead><tbody>' +
    Array.from(
      { length: 8 },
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
    (s.massWaste ? '<section><h2>Plot the readings</h2><p>Plot speed and waste percentage on separate charts on the same clock scale, using the speed window end and the time waste was observed. Mark speed changes, stops and changeovers. Then plot one point per matched window: speed across, waste percentage up. The PDF has blank graph paper. The Excel workbook draws all three charts from your readings.</p></section>' : '') +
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
      [s.line, s.factor, s.response].every((x) => typeof x === 'string' && x.length <= 60) &&
      s.factor &&
      s.response
    )
      return { line: s.line, factor: s.factor, response: s.response, massWaste: s.massWaste };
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
  return saveHtmlArtifact(cid, report, observationHtml(sheet), undefined, undefined, 'observation-sheet');
}

export async function paperObservationPdf(sheet: ObservationSheet): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cell = (words: string, x: number, y: number, size: number, bold = false, width = 275) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.text(pdf.splitTextToSize(words, width), x, y);
  };
  pdf.setTextColor(14, 99, 92);
  cell('LUNA   /   FLOOR STUDY', 10, 11, 10, true);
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
    widths = sheet.massWaste ? [12, 31, 28, 41, 40, 40, 26, 59] : [12, 39, 66, 66, 94];
  let x = 10;
  pdf.setFillColor(229, 240, 233);
  pdf.rect(x, 76, 277, 14, 'F');
  cols.forEach((label, i) => {
    cell(label, x + 2, 81, 8, true, widths[i] - 4);
    pdf.line(x, 76, x, 174);
    x += widths[i];
  });
  pdf.line(x, 76, x, 174);
  for (let i = 0; i <= 8; i++) {
    const y = 90 + i * 10.5;
    pdf.line(10, y, 287, y);
    if (i < 8) cell(String(i + 1), 12, y + 7, 9);
  }
  cell(guidance(sheet)[1], 10, 184, 9, true);
  cell(guidance(sheet)[2], 10, 195, 9);
  if (sheet.massWaste) {
    pdf.addPage();
    cell('Speed and waste | Plot your observations', 12, 16, 18, true);
    cell('Use the same clock scale for the speed window end and the time waste was seen. Space times proportionally. Mark stops or product changes.', 12, 27, 10);
    const grid = (title: string, x: number, y: number, w: number, h: number, axis: string) => {
      cell(title, x, y - 4, 10, true);
      pdf.setDrawColor(176, 190, 183);
      for (let i = 0; i <= 8; i++) pdf.line(x + w * i / 8, y, x + w * i / 8, y + h);
      for (let i = 0; i <= 4; i++) pdf.line(x, y + h * i / 4, x + w, y + h * i / 4);
      cell(axis, x, y + h + 10, 8);
    };
    grid('Actual speed (unit: ______)', 18, 45, 142, 42, 'Window-end time');
    grid('Waste (% of input)', 18, 122, 142, 42, 'Waste collection time (same clock scale)');
    grid('Waste (%) against running speed', 180, 45, 100, 95, 'Actual running speed');
    cell('One point per matched material window. Compare similar products and mark any delay between the speed change and the waste collection point.', 180, 161, 9, false, 98);
    cell('What changed first? _________________________   What else changed? _________________________', 14, 193, 10);
  }
  return pdf.output('blob');
}
