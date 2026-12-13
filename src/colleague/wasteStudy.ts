// A paper study of two separate waste streams. The setpoint is never a measured speed.
import type { jsPDF } from 'jspdf';
import type { ObservationSheet } from './observationSheet';

import { studyRequirements, type StudyRequirements } from './studyRequirements';

export type WasteStudy = StudyRequirements & { streams: [string, string] };
export function validWasteStudy(v: WasteStudy) {
  return (
    Array.isArray(v?.streams) &&
    v.streams.length === 2 &&
    v.streams.every((s) => typeof s === 'string' && /^[A-Za-z][A-Za-z -]{0,17}$/.test(s)) &&
    v.streams[0].toLowerCase() !== v.streams[1].toLowerCase() &&
    (v.speedUnit === undefined || v.speedUnit === 'rpm') &&
    (v.unit === undefined || v.unit === 'lb' || v.unit === 'g') &&
    (v.intervalMinutes === undefined || (Number.isInteger(v.intervalMinutes) && v.intervalMinutes > 0 && v.intervalMinutes <= 1440)) &&
    (v.start === undefined || (Number.isFinite(v.start) && v.start >= 0 && v.start < 1e8))
  );
}

export function wasteStreams(text: string) {
  text = text.replace(/\bwaste (?:types|streams) (?:are|of) ([a-z-]+) (?:and|&) ([a-z-]+)(?=[.,;!?]| in |$)/i, '$1 waste and $2 waste');
  const labels = [...text.matchAll(/\b([a-z][a-z-]{1,17})\s+waste\b/gi)]
    .map((m) => m[1])
    .filter(
      (w) =>
        !/^(?:and|or|with|for|to|the|of|vs|versus|each|on|link|in|by|separate|total|record|measure|from|against|actual|track|how|much|kg|speed|is|line|at|include|both|weigh|type|two|any|different|our|my|your|their|this|all|the|we|no|see|log|for|through|process)$/i.test(
          w,
        ),
    );
  const shared = /\b([a-z-]+)\s+(?:and|&)\s+([a-z-]+)\s+waste\b/i.exec(text);
  if (shared && !/^(speed|waste)$/i.test(shared[1])) labels.unshift(shared[1]);
  return [...new Set(labels.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()))];
}

export function wasteBrief(text: string): WasteStudy | undefined {
  const names = wasteStreams(text);
  const requirements = studyRequirements(text);
  if (!requirements || names.length !== 2) return;
  const value: WasteStudy = { streams: [names[0], names[1]], ...requirements };
  return validWasteStudy(value) ? value : undefined;
}

export function wasteColumns(study: WasteStudy) {
  return [
    'Run',
    'From - to',
    'Waste seen at',
    'Set speed',
    'Actual speed',
    ...study.streams.map((name) => name + ' waste (' + (study.unit ?? 'kg') + ')'),
  ];
}

const ink = '#112f47',
  muted = '#415d72',
  teal = '#006d69',
  blue = '#1759a0',
  amber = '#9e480c',
  rule = '#90a7b7';
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// One layout for the saved HTML and vector PDF. A4 coordinates in mm.
export function drawWasteStudy(sheet: ObservationSheet, title: string, pdf?: jsPDF, ref = '') {
  const spec = sheet.wasteStudy;
  if (!spec) throw new Error('Choose two waste streams first.');
  const [a, b] = spec.streams;
  const unit = spec.unit ?? 'kg';
  const total = sheet.rows ?? 12;
  const pages: string[] = [];
  let svg = '';
  const line = (x: number, y: number, x2: number, y2: number, c = rule, w = 0.2) => {
    if (pdf) pdf.setDrawColor(c).setLineWidth(w).line(x, y, x2, y2);
    else
      svg +=
        '<line x1="' +
        x +
        '" y1="' +
        y +
        '" x2="' +
        x2 +
        '" y2="' +
        y2 +
        '" stroke="' +
        c +
        '" stroke-width="' +
        w +
        '"/>';
  };
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    if (pdf) pdf.setFillColor(c).rect(x, y, w, h, 'F');
    else svg += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
  };
  const text = (
    s: string,
    x: number,
    y: number,
    size = 9,
    c = ink,
    strong = false,
    align: 'left' | 'center' | 'right' = 'left',
    max = 190,
  ) => {
    const adjusted = Math.min(size, (max * 4.55) / Math.max(s.length, 1));
    if (pdf) {
      pdf
        .setFont('helvetica', strong ? 'bold' : 'normal')
        .setFontSize(adjusted)
        .setTextColor(c);
      pdf.text(s, x, y, { align });
    } else {
      svg +=
        '<text x="' +
        x +
        '" y="' +
        y +
        '" font-size="' +
        (adjusted * 25.4) / 72 +
        '" fill="' +
        c +
        '" font-weight="' +
        (strong ? 700 : 400) +
        '" text-anchor="' +
        { left: 'start', center: 'middle', right: 'end' }[align] +
        '">' +
        escape(s) +
        '</text>';
    }
  };
  const field = (s: string, x: number, y: number, end: number) => {
    text(s, x, y, 8.5, muted, true);
    line(x, y + 8, end, y + 8);
  };
  const start = (page: number, section: string) => {
    if (page > 1 && pdf) pdf.addPage('a4', 'portrait');
    svg = '';
    box(10, 10, 3, 13, teal);
    text('LUNA    /    SPC    /    PROCESS STUDY', 16, 13, 8, teal, true);
    text(title, 16, 22, 18, ink, true, 'left', 154);
    text(section, 200, 13, 9, muted, true, 'right');
    text(ref, 200, 21, 8, muted, false, 'right');
    line(10, 281, 200, 281);
    text(
      (spec.speedUnit ? 'Speed in rpm' : 'Unit of speed as shown on the line') + '   /   Net waste in ' + unit + '   /   One run ID across both pages',
      10,
      287,
      8,
      muted,
    );
    text(String(page) + '  /  ' + String(2 * Math.ceil(total / 12)), 200, 287, 9, teal, true, 'right');
  };
  const end = () => {
    if (!pdf)
      pages.push(
        '<svg role="img" aria-label="' +
          escape(title) +
          ' page ' +
          (pages.length + 1) +
          '" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg">' +
          svg +
          '</svg>',
      );
  };
  for (let offset = 0; offset < total; offset += 12) {
    const n = Math.min(12, total - offset);
    start(1 + offset / 6, '01   RECORD');
    field('Date / shift', 10, 33, 53);
    field('Product / SKU', 58, 33, 135);
    field('Observer', 140, 33, 200);
    field(spec.speedUnit ? 'Speed unit (rpm)' : 'Speed unit', 10, 49, 53);
    field('Minutes per run', 58, 49, 100);
    field('Travel delay (min)', 105, 49, 147);
    field('Scale / tare check', 152, 49, 200);
    box(10, 63, 190, 15, '#e7f4f2');
    text(
      (spec.intervalMinutes ? 'Sample every ' + spec.intervalMinutes + ' min. Use equal windows.' : 'Keep each window the same length.') + ' Record the average running speed and match the waste to that run.',
      13,
      69,
      9,
      ink,
      true,
    );
    text(
      'Weigh each type separately after tare. Write 0 only when checked. Leave missing readings blank.',
      13,
      74,
      9,
    );
    const widths = [11, 29, 21, 19, 20, 25, 25, 40];
    const columns = [...wasteColumns(spec), ...(sheet.extra ?? []), 'Notes'];
    const extra = columns.length - 8;
    if (extra) {
      widths.splice(7, 1, ...Array(extra + 1).fill(52 / (extra + 1)));
      widths[1] -= 4;
      widths[2] -= 2;
      widths[5] -= 3;
      widths[6] -= 3;
    }
    const top = 85,
      bottom = top + 13 + n * 12;
    for (let i = 0; i < n; i++) if (i % 2 === 0) box(10, top + 13 + i * 12, 190, 12, '#f0f5f8');
    let x = 10;
    columns.forEach((label, i) => {
      const w = widths[i],
        c = i === 5 ? teal : i === 6 ? amber : i === 4 ? blue : ink;
      box(x, top, w, 13, c);
      const parts =
        i === 5 || i === 6
          ? [spec.streams[i - 5], 'waste (' + unit + ')']
          : i === 2
            ? ['Waste seen', 'at (time)']
            : i === 1
              ? ['From - to', 'hh:mm']
              : i === 3 || i === 4
                ? [label.split(' ')[0], 'speed']
                : [label];
      parts.forEach((s, k) =>
        text(
          s,
          x + w / 2,
          top + (parts.length === 1 ? 8 : 5.4 + 4 * k),
          8.6,
          '#ffffff',
          true,
          'center',
          w - 2,
        ),
      );
      line(x, top + 13, x, bottom);
      if (i === 3 && !offset && spec.start !== undefined)
        text(String(spec.start), x + w / 2, top + 20.5, 11, ink, true, 'center', w - 2);
      x += w;
    });
    line(200, top + 13, 200, bottom);
    for (let i = 0; i <= n; i++) {
      line(10, top + 13 + i * 12, 200, top + 13 + i * 12);
      if (i < n) text(String(offset + i + 1), 15.5, top + 20.6 + i * 12, 10, ink, true, 'center');
    }
    text('Changes or interruptions', 10, 252, 11, ink, true);
    text(
      'Mark affected runs. Keep start-up, stops and product changes separate from steady running.',
      10,
      258,
      9,
      muted,
    );
    line(10, 267, 200, 267);
    line(10, 276, 200, 276);
    end();

    start(2 + offset / 6, '02   PLOT');
    text(
      'Use the run numbers from page ' +
        (1 + offset / 6) +
        '. Choose an even scale for each axis. Leave gaps for missing readings.',
      10,
      31,
      9,
      muted,
    );
    function grid(x: number, y: number, w: number, h: number, nx: number, ny: number) {
      for (let i = 0; i <= ny; i++)
        line(
          x,
          y + (i * h) / ny,
          x + w,
          y + (i * h) / ny,
          i === ny ? ink : '#a6bac7',
          i === ny ? 0.36 : 0.18,
        );
      for (let i = 0; i <= nx; i++)
        line(x + (i * w) / nx, y, x + (i * w) / nx, y + h, i === 0 ? ink : '#a6bac7', i === 0 ? 0.36 : 0.18);
    }
    const series = ['Actual speed', a + ' waste (' + unit + ')', b + ' waste (' + unit + ')'];
    series.forEach((name, j) => {
      const y = 42 + j * 41,
        c = [blue, teal, amber][j];
      text(name, 10, y - 4, 10, c, true);
      text('LCL _______       CL _______       UCL _______', 200, y - 4, 8, muted, false, 'right');
      grid(25, y, 175, 28, n, 4);
      for (let i = 0; i < n; i++)
        text(String(offset + i + 1), 25 + ((i + 0.5) * 175) / n, y + 32, 8, muted, false, 'center');
    });
    text(
      'Run order   /   Draw limits only from an approved stable baseline for the same operating conditions.',
      10,
      164,
      8.5,
      muted,
    );
    text('Does waste change with actual speed?', 10, 176, 14, ink, true);
    text(
      'Plot one point per matched run on each grid. Use the same speed and weight scales on both.',
      10,
      182,
      9,
      muted,
    );
    for (let j = 0; j < 2; j++) {
      const x = 24 + 98 * j;
      text(series[j + 1], x, 192, 10, j ? amber : teal, true);
      grid(x, 196, 78, 49, 8, 7);
      text('Actual running speed', x + 39, 255, 9, ink, true, 'center');
    }
    text(
      'What changed? Compare like products and run lengths. A pattern alone does not establish the cause.',
      10,
      266,
      9,
      ink,
      true,
    );
    line(10, 276, 200, 276);
    end();
  }
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(title) +
    '</title><style>@page{size:A4 portrait;margin:0}body{margin:0;background:#e5edf3;font-family:Arial,sans-serif}svg{display:block;width:100%;max-width:794px;margin:0 auto 16px;background:white;break-after:page}svg:last-child{break-after:auto}@media print{svg{margin:0;width:210mm;height:297mm}}</style><body data-floor-sheet="' +
    escape(encodeURIComponent(JSON.stringify(sheet))) +
    '">' +
    pages.join('') +
    '</body></html>'
  );
}
