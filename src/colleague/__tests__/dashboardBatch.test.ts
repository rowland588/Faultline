import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { getStudy, patchStudy, putStudy } from '../../db';
import { stageDashboardFiles } from '../../capabilities/workbook';
import { newConversation } from '../conversation';

it('commits the workbook notes and dashboard together, including an older embedded dashboard', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  try {
    const chat = newConversation({ id: 'chat', at: 1, name: 'Review', client: 'Bakery' });
    const board = newConversation({ id: 'dashboard', at: 1, name: 'Before' });
    await putStudy(chat);
    await putStudy(board);
    const file = { id: 'qty', name: 'Line.xlsx', bytes: 1234, at: 1, status: 'ready' as const };
    const batch = stageDashboardFiles(chat.id, 'Bakery', undefined, [file]);
    // The second put fails after writing the first row. Both must roll back.
    const invalid = { ...board.facts, unsupported: () => false };
    await expect(patchStudy(board.id, { facts: invalid }, batch)).rejects.toMatchObject({ name: 'DataCloneError' });
    expect(await getStudy(chat.id)).toMatchObject({ facts: chat.facts });
    expect((await getStudy(chat.id))?.facts).not.toHaveProperty('workbooks');
    expect((await getStudy(board.id))?.name).toBe('Before');
    await patchStudy(board.id, { name: 'After' }, batch);
    expect((await getStudy(chat.id))?.facts).toMatchObject({workbooks:[file]});
    expect((await getStudy(board.id))?.name).toBe('After');
    const embedded = stageDashboardFiles(chat.id, 'Bakery', undefined, [{ ...file, id: 'time' }]);
    await patchStudy(chat.id, s => ({ facts: { ...s.facts, title: 'Revised' } }), embedded);
    const saved = (await getStudy(chat.id))!;
    expect(saved.facts).toMatchObject({ title: 'Revised' });
    expect(saved.facts).toMatchObject({workbooks:[file,{ ...file, id:'time' }]});
    const wrong = stageDashboardFiles(chat.id, 'Mill', undefined, [file]);
    await expect(patchStudy(board.id, { name: 'Wrong' }, wrong)).rejects.toThrow(/original conversation/);
    expect((await getStudy(board.id))?.name).toBe('After');
    expect(await getStudy(chat.id)).toEqual(saved);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(['reassigned line','archived line','reassigned original','interrupted original','interrupted retained week'])(
  'keeps the issued edition and latest chat if a source changes after the last query (%s)', async change => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.resetModules();
    try {
      const db = await import('../../db');
      const { registerFile, resolveId } = await import('../../capabilities/data');
      const { stageDashboardFiles, noteWorkbook } = await import('../../capabilities/workbook');
      const { saveHtmlArtifact, patchHtmlArtifact } = await import('../htmlArtifacts');
      const ctx = { conversationId:'weekly-chat', now:1 };
      await db.putStudy(newConversation({id:ctx.conversationId, at:1, name:'Weekly review', client:'Bakery'}));
      const original = await registerFile(ctx, {
        fileId:'wb-initial', fileName:'Initial.xlsx', kind:'workbook', bytes:100, status:'ready', client:'Bakery',
      });
      if (!original) throw new Error('Missing fixture workbook');
      const inherited = change.endsWith(' line');
      const line = { ...await db.createWorkspace('Oven'), clientName:'Bakery' };
      if (inherited) {
        await db.updateWorkspace(line);
        await db.patchStudy(original.id,s => ({workspaceId:line.id,
          facts:{...s.facts,source:{...original.facts,client:undefined}} as typeof s.facts}));
      }
      const week = {id:'wb-week-retained', name:'Week 2.xlsx', bytes:200, at:2, status:'ready' as const, conversationOnly:true};
      await noteWorkbook(ctx,week);
      const board = await saveHtmlArtifact(ctx.conversationId, {
        id:'weekly', title:'Shift output', form:'report', sections:[], version:1, at:2, updated:2,
      }, '<p>106 units</p>');
      const issued = await db.getStudy(board.id);
      expect(issued).toBeDefined();
      const incoming = {...week, id:'wb-week-corrected', name:'Corrected.xlsx'};
      const stage = stageDashboardFiles(ctx.conversationId,'Bakery',undefined,[incoming]);
      for (const id of [original.id,week.id,incoming.id]) {
        expect(await resolveId(id,ctx,stage)).toMatchObject({kind:'workbook'});
      }
      // Another tab changes the registration or a retained attachment between rendering and saving.
      if (inherited) {
        await db.updateWorkspace(change === 'archived line' ? {...line, archived:true} : {...line, clientName:'Mill'});
      } else if (change === 'interrupted retained week') {
        await noteWorkbook(ctx,{...week,status:'interrupted'});
      } else {
        const moved = change === 'reassigned original' ? {conversationId:'another-chat'} : {status:'interrupted'};
        await db.patchStudy(original.id,s => ({
          facts:{...s.facts,source:{...original.facts,...moved}} as typeof s.facts,
        }));
      }
      const chatBeforeSave = await db.getStudy(ctx.conversationId);
      const sourceBeforeSave = await db.getStudy(original.id);
      await expect(patchHtmlArtifact(board.id, a => ({...a,html:'<p>136 units</p>'}),stage))
        .rejects.toThrow(/Source access changed/);
      expect(await db.getStudy(board.id)).toEqual(issued);
      expect(await db.getStudy(ctx.conversationId)).toEqual(chatBeforeSave);
      expect(await db.getStudy(original.id)).toEqual(sourceBeforeSave);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 60_000,
);
