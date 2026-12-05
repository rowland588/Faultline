/* A pivot, a chart, a comment, and a macro are named. None of them becomes a figure. The minutes are the cells. */
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { xlsx } from '../../__tests__/xlsxFixture';
import { readWorkbook } from '../read';
import { runQuery } from '../query';
import { MemoryStore } from '../store';
import { ZipError, type ByteSource } from '../zip';

const asSource = (buf: ArrayBuffer | Uint8Array): ByteSource => {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return { size: u.length, read: async (s, e) => u.subarray(s, e) };
};

const pivot = `<?xml version="1.0" encoding="UTF-8"?>
<pivotTableDefinition xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" name="Minutes by line">
  <rowFields count="1"><field x="0"/></rowFields>
  <colFields count="1"><field x="2"/></colFields>
  <pageFields count="1"><pageField fld="1"/></pageFields>
  <dataFields count="1"><dataField name="Sum of Minutes" fld="3"/></dataFields>
</pivotTableDefinition>`;
const cache = `<?xml version="1.0" encoding="UTF-8"?>
<pivotCacheDefinition xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cacheSource type="worksheet"><worksheetSource ref="A1:B4" sheet="Downtime"/></cacheSource>
  <cacheFields count="4">
    <cacheField name="Line"/><cacheField name="Shift"/><cacheField name="Reason"/><cacheField name="Minutes"/>
  </cacheFields>
</pivotCacheDefinition>`;
const pivotRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotCacheDefinition" Target="../pivotCache/pivotCacheDefinition1.xml"/>
</Relationships>`;
const drawn = `<?xml version="1.0" encoding="UTF-8"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>Minutes by line</a:t></a:r></a:p></c:rich></c:tx></c:title>
  <c:plotArea><c:barChart><c:ser>
    <c:cat><c:strRef><c:f>Downtime!$A$2:$A$4</c:f></c:strRef></c:cat>
    <c:val><c:numRef><c:f>Downtime!$B$2:$B$4</c:f><c:numCache><c:pt idx="0"><c:v>999</c:v></c:pt></c:numCache></c:numRef></c:val>
  </c:ser></c:barChart></c:plotArea></c:chart>
</c:chartSpace>`;
const elsewhere = `<?xml version="1.0" encoding="UTF-8"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>From elsewhere</a:t></a:r></a:p></c:rich></c:tx></c:title>
  <c:plotArea><c:barChart><c:ser><c:val><c:numRef><c:f>Other!$A$1:$A$3</c:f></c:numRef></c:val></c:ser></c:barChart></c:plotArea></c:chart>
</c:chartSpace>`;
const comments = `<?xml version="1.0" encoding="UTF-8"?>
<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><commentList>
  <comment ref="B2" authorId="0"><text><t>120</t></text></comment>
  <comment ref="A3" authorId="0"><text><t>late start</t></text></comment>
</commentList></comments>`;

describe('a workbook says what it holds and does not treat it as numbers', () => {
  it('names the pivot fields, redraws a chart only from cells already read, lists comments, and names a macro it does not run', async () => {
    const file = xlsx(
      { Downtime: [['Line', 'Minutes'], ['A', 10], ['A', 5], ['B', 7]] },
      {
        'xl/pivotCache/pivotCacheDefinition1.xml': cache,
        'xl/pivotTables/pivotTable1.xml': pivot,
        'xl/pivotTables/_rels/pivotTable1.xml.rels': pivotRels,
        'xl/charts/chart1.xml': drawn,
        'xl/charts/chart2.xml': elsewhere,
        'xl/comments1.xml': comments,
        'xl/vbaProject.bin': new TextEncoder().encode('Module=RefreshBoard\r\nDocument=ThisWorkbook\r\n'),
      },
    );
    const p = await readWorkbook(asSource(file), new MemoryStore(), { id: 'aside', name: 'aside.xlsx' });
    const said = (what: string) => p.notRead.filter(n => n.what === what).map(n => n.detail).join('\n');
    expect(said('A pivot table’s cache')).toMatch(/built from Downtime!A1:B4/);
    expect(said('A pivot table')).toMatch(/Minutes by line/);
    expect(said('A pivot table')).toMatch(/Rows: Line/);
    expect(said('A pivot table')).toMatch(/Columns: Reason/);
    expect(said('A pivot table')).toMatch(/Filters: Shift/);
    expect(said('A pivot table')).toMatch(/Values: Sum of Minutes/);
    expect(said('A pivot table')).toMatch(/not a second set of numbers/);
    const charts = said('A chart');
    expect(charts).toMatch(/Minutes by line/);
    expect(charts).toMatch(/Downtime!\$A\$2:\$A\$4/);
    expect(charts).toMatch(/cells already read/);
    expect(charts).not.toMatch(/999/);
    expect(charts).toMatch(/From elsewhere/);
    expect(charts).toMatch(/not redrawn/);
    expect(charts).toMatch(/Other!\$A\$1:\$A\$3/);
    expect(said('Comments')).toMatch(/B2 “120”/);
    expect(said('Comments')).toMatch(/A3 “late start”/);
    expect(said('Comments')).toMatch(/not added up/);
    expect(said('Macros')).toBe('Named, never run: RefreshBoard, ThisWorkbook.');
  });

  it('the minutes are the three cells, not the comment and not the chart’s saved 999', async () => {
    const file = xlsx(
      { Downtime: [['Line', 'Minutes'], ['A', 10], ['A', 5], ['B', 7]] },
      { 'xl/comments1.xml': comments, 'xl/charts/chart1.xml': drawn },
    );
    const store = new MemoryStore();
    const p = await readWorkbook(asSource(file), store, { id: 'cells', name: 'cells.xlsx' });
    const q = await runQuery(store, p, { sheet: 'Downtime', measures: [{ op: 'sum', column: 'Minutes' }] });
    expect(q.totals[0]).toBe(22);
    expect(p.notRead.find(n => n.what === 'A chart')!.detail).not.toMatch(/999/);
    expect(p.notRead.find(n => n.what === 'Comments')!.detail).toMatch(/not added up/);
  });

  it('an old .xls and a binary .xlsb are still refused in words', async () => {
    const old = new Uint8Array(64);
    old.set(new TextEncoder().encode('this is an old spreadsheet, not a zip'));
    await expect(readWorkbook(asSource(old), new MemoryStore(), { id: 'x', name: 'old.xls' })).rejects.toThrow(/old \.xls/);
    const bin = zipSync({ 'xl/workbook.bin': strToU8('no') });
    await expect(readWorkbook(asSource(bin), new MemoryStore(), { id: 'b', name: 'book.xlsb' })).rejects.toThrow(ZipError);
    await expect(readWorkbook(asSource(bin), new MemoryStore(), { id: 'b', name: 'book.xlsb' })).rejects.toThrow(/binary workbook \(\.xlsb\)/);
  });

  it('a macro project with no readable name is still not run', async () => {
    const file = xlsx({ Downtime: [['Line', 'Minutes'], ['A', 1]] }, { 'xl/vbaProject.bin': new Uint8Array([0, 1, 2, 3, 4]) });
    const p = await readWorkbook(asSource(file), new MemoryStore(), { id: 'mac', name: 'mac.xlsx' });
    expect(p.notRead.find(n => n.what === 'Macros')!.detail).toMatch(/not run/);
    expect(p.notRead.find(n => n.what === 'Macros')!.detail).not.toMatch(/Named, never run/);
  });
});
