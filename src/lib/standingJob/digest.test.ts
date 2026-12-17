import { describe, expect, it } from 'vitest';
import type { Source, SourceFacts } from '../data/sources';
import { briefingSources, filesSection } from './digest';

function reading(id: string, day: number, total: number, status: SourceFacts['status'] = 'ready', linked = true): Source {
  const at = Date.UTC(2026,11,day,6), name = 'Trim loss.xlsx';
  return {id, at, facts: {name, named:'file', fileName:name, kind:'workbook', bytes:4096, at, fileId:id,
    client:'Forge', status, ...(linked ? {origin:{kind:'link', service:'web', url:'https://example.test/trim.xlsx',
      host:'example.test', path:'/trim.xlsx', said:name, hash:id, modifiedAt:at, checkedAt:at}} : {}),
    look:{snap:{at, name, fileId:id, sheet:'Press', rows:2000, headings:['Trim kg'], headline:'Trim kg',
      total, months:[], splits:[]}}}};
}

const brief = (...rows: Source[]) => filesSection(rows,{files:true})!.lines.join('\n');
describe('Meeting briefing workbook coverage', () => {
  const last = reading('last',10,812);
  it('accepts direct assignments and rejects mixed and unassigned files', () => {
    const unassigned = reading('personal',12,900);
    unassigned.facts.client = undefined;
    const rows = [last, unassigned, {...last, id:'mixed', lineId:'other'}, {...last,id:'mixed2',projectId:'shared'}];
    expect(briefingSources(rows,'Forge',{lineClient:()=> 'Mill',projectClients:()=>['Forge','Mill']})).toEqual([last]);
  });
  it.each(['reading','interrupted','failed','partial'] as const)('withholds both readings when the new one is %s', status => {
    const text = brief(reading('new',17,415,status),last);
    expect(text).toContain('Trim loss.xlsx');
    expect(text).toContain('17 Dec');
    expect(text).not.toMatch(/812|415/);
    expect(text).toContain(status);
  });
  it('reports the correction once and preserves independent uploads with the same name', () => {
    const text = brief(last,reading('new',17,415),reading('upload',11,273,'ready',false));
    expect(text).toContain('415');
    expect(text).toContain('273');
    expect(text).not.toContain('812');
    expect(text).toContain('London');
  });
  it('surfaces an exception even among many files and accounts for the display limit', () => {
    const text = brief(...Array.from({length:7},(_,i)=>reading('other'+i,16-i,500+i,'ready',false)),
      reading('new',9,415,'failed'));
    expect(text).toContain('failed');
    expect(text).toContain('2 more');
    expect(filesSection([last],{files:false})).toBeUndefined();
  });
});
