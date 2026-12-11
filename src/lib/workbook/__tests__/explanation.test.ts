import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { workbookPurpose } from '../purpose';
import { runQuery } from '../query';
import { readWorkbook } from '../read';
import { MemoryStore } from '../store';
import { readTiny, tinyBook } from './tinyBook';

describe('workbook explanations', () => {
  it('counts whitespace, a blank and an uncached formula while preserving numeric zero', async () => {
    const files = unzipSync(tinyBook({ Figures: [
      ['Line', 'Actual'], ['A', 5], ['A', 0], ['A', 11], ['B', null], ['B', 12], ['B', 13],
    ] }));
    const part = 'xl/worksheets/sheet1.xml';
    files[part] = strToU8(strFromU8(files[part])
      .replace('<c r="B4"><v>11</v></c>', '<c r="B4" t="str"><f>IF(A4="A"," ",0)</f><v xml:space="preserve"> </v></c>')
      .replace('<v>12</v>', '<f>1+1</f>')
      .replace('<v>13</v>', '<f>2+1</f><v xml:space="preserve">3</v>'));
    const bytes = zipSync(files);
    const store = new MemoryStore();
    const profile = await readWorkbook({size:bytes.length,read:async (start,end) => bytes.subarray(start,end)}, store, {id:'fixture',name:'figures.xlsx'});
    expect(profile.sheets[0].columns[1]).toMatchObject({formulas:3,formulasNoValue:1});
    const base = {sheet:'Figures',measures:[{op:'sum' as const,column:'Actual'}]};
    const all = await runQuery(store,profile,base);
    expect(all.totals).toEqual([8]);
    expect(all.skipped[0].count).toBe(3);
    expect(all.notes.join(' ')).toContain('3 of 6 rows');
    expect(all.notes.join(' ')).toContain('Excluded 3 (2 blank, 1 whitespace-only)');
    const line = await runQuery(store,profile,{...base,filters:[{column:'Line',op:'eq',value:'A'}]});
    expect(line.totals).toEqual([5]);
    expect(line.notes.join(' ')).toContain('2 of 3 rows');
  });

  it('uses workbook evidence and a saved description, even with a misleading filename', async () => {
    const {p} = await readTiny({Readings:[['Serial', 'Voltage'], ['A', 5], ['B', 7], ['C', 9]]}, 'Factory labour variance.xlsx');
    expect(workbookPurpose(p).identified).toBe(false);
    expect(workbookPurpose(p).summary).not.toContain('labour cost workbook');
    expect(workbookPurpose(p).opening).toMatch(/Voltage.*Serial/);
    expect(workbookPurpose(p).opening).not.toMatch(/labour|formula|data rows|what would/i);
    expect(workbookPurpose(p,'Battery acceptance inspection').summary).toContain('Battery acceptance inspection');
  });
});

it('explains calendar dates and row labels from a sheet of status words', async () => {
  const {p} = await readTiny({'Station checks': [
    ['Workstation', '7th Aug', '8th Aug', '9th Aug'],
    ['Packing', 'Green', 'Amber', 'Green'], ['Sealing', 'Amber', 'Green', 'Amber'],
    ['Filling', 'Green', 'Amber', 'Amber'], ['Labelling', 'Amber', 'Green', 'Green'],
  ]}, 'August.xlsx');
  expect(workbookPurpose(p).opening).toContain('Read across a row');
  expect(workbookPurpose(p).opening).toMatch(/statuses include.*Green.*Amber/);
});

it('explains a task register from its headings even when the file name suggests costs', async () => {
  const {p} = await readTiny({Followups:[
    ['Action','Owner','Due date'], ['Replace label','Jan','Monday'], ['Check guard','Kim','Tuesday'], ['Verify setting','Jan','Friday'],
  ]}, 'Costs.xlsx');
  expect(workbookPurpose(p).opening).toMatch(/action tracker.*person responsible.*due/);
});

it('states when the entries do not establish a business purpose', async () => {
  const {p} = await readTiny({Notes:[['Code'], ['AX'], ['TY'], ['QR']]}, 'OEE losses.xlsx');
  expect(workbookPurpose(p)).toMatchObject({identified:false});
  expect(workbookPurpose(p).opening).not.toMatch(/OEE|losses|cost|what would/i);
});
