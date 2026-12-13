import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import streams from '../assets/waste-streams.xlsx?url';
import paired from '../assets/paired-study.xlsx?url';
import waste from '../assets/speed-waste-study.xlsx?url';
import { sheetTitle, type ObservationSheet } from './observationSheet';

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Bind labels as XML text only. Expressions and chart ranges stay in the tested workbook.
export function bindStudyWorkbook(template: Uint8Array, study: ObservationSheet) {
  const files = unzipSync(template);
  const labels: Record<string, string> = {
    FIELD_TITLE: sheetTitle(study),
    FIELD_STREAM_A: study.wasteStudy?.streams[0] ?? '',
    FIELD_STREAM_B: study.wasteStudy?.streams[1] ?? '',
    FIELD_FACTOR: study.factor,
    FIELD_RESPONSE: study.response,
    FIELD_RELATION: study.response + ' vs ' + study.factor,
    FIELD_METHOD:
      'Enter matched observations on Readings. Use one product and unit convention. Compare both time plots on the same clock and check the paired scatter plot.',
  };
  for (let n = 0; n < 3; n++) labels['FIELD_EXTRA' + n] = study.extra?.[n] ?? '';
  for (const name of Object.keys(files)) {
    if (!/^xl\/(?:charts\/chart\d+|sharedStrings)\.xml$/.test(name)) continue;
    let content = strFromU8(files[name]);
    if (study.wasteStudy) {
      content = content.replace(/\bkg\b/g, study.wasteStudy.unit ?? 'kg');
      if (study.wasteStudy.speedUnit) content = content.replace('Speed unit', 'Speed unit (rpm)');
      if (study.wasteStudy.intervalMinutes)
        content = content.replace('Use equal windows for the same product.', 'Sample every ' + study.wasteStudy.intervalMinutes + ' min. Use equal windows.');
    }
    if (study.massWaste && study.line) {
      content = content.replace(
        /Line study {2}\| {2}(Speed and waste|Run observations)/g,
        (_, label) =>
          escapeXml(study.line) +
          '  |  ' +
          (study.shiftTrend && label === 'Speed and waste' ? 'Waste through the shift' : label),
      );
    }
    if (study.shiftTrend) {
      content = content
        .replace(/faster runs/g, 'later windows')
        .replace(/speed caused waste/g, 'the time of day caused waste')
        .replace(/actual running speed \(unit on Review\)/gi, 'Minutes into shift')
        .replace(/running speed unit/gi, 'Time unit (minutes)')
        .replace(/actual speed \(declared unit\)/gi, 'Minutes into shift')
        .replace(/running speed over time/gi, 'Elapsed minutes by window')
        .replace(/running speed vs/gi, 'Minutes into shift vs')
        .replace(/speed and waste/gi, 'Shift time and waste')
        .replace(/speed-window/gi, 'sample window')
        .replace(/speed/gi, 'elapsed minutes');
    }
    files[name] = strToU8(
      content.replace(/FIELD_(?:TITLE|FACTOR|RESPONSE|RELATION|METHOD|STREAM_[AB]|EXTRA[0-2])/g, (key) =>
        escapeXml(labels[key]),
      ),
    );
  }
  const start = study.wasteStudy?.start;
  if (start !== undefined) {
    const path = 'xl/worksheets/sheet1.xml';
    const content = strFromU8(files[path]).replace(
      /(<c r="D5"[^>]*)\/>/,
      (_, cell) => cell + '><v>' + start + '</v></c>',
    );
    if (content === strFromU8(files[path])) throw new Error('The first speed setting could not be saved.');
    files[path] = strToU8(content);
  }
  if (study.massWaste && study.extra?.length) {
    const path = 'xl/worksheets/sheet2.xml';
    const last = 18 + study.extra.length;
    const headers = study.extra
      .map(
        (field, i) =>
          '<c r="' +
          String.fromCharCode(83 + i) +
          '4" t="inlineStr"><is><t>' +
          escapeXml(field) +
          '</t></is></c>',
      )
      .join('');
    const content = strFromU8(files[path])
      .replace('A1:R204', 'A1:' + String.fromCharCode(64 + last) + '204')
      .replace('</cols>', '<col min="19" max="' + last + '" width="28" customWidth="1"/></cols>')
      .replace(/<row r="4"[^>]*>.*?<\/row>/, (row) =>
        row.replace('spans="1:18"', 'spans="1:' + last + '"').replace('</row>', () => headers + '</row>'),
      );
    if (content === strFromU8(files[path])) throw new Error('The first speed setting could not be saved.');
    files[path] = strToU8(content);
  }
  return zipSync(files);
}

export async function studyWorkbook(study: ObservationSheet) {
  const response = await fetch(study.wasteStudy ? streams : study.massWaste ? waste : paired);
  if (!response.ok) throw new Error('The workbook could not be loaded. Reconnect and try again.');
  const bytes = bindStudyWorkbook(new Uint8Array(await response.arrayBuffer()), study);
  return new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
