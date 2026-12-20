import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Case } from '../../types';

const today = '2026-11-22';
const now = Date.parse(today + 'T12:00:00Z');

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function fixture() {
  const db = await import('../../db');
  const {addLineToFactory, liveProductionLines} = await import('../../lib/lines');
  const {clientScope} = await import('../../lib/activeClient');
  const {loadClientEveryAction} = await import('../../lib/useProjectActions');
  const a = await addLineToFactory('Fill'), b = await addLineToFactory('Cut');
  await db.updateWorkspace({...a,clientName:'Douglas Dairy'});
  await db.updateWorkspace({...b,clientName:'Peak Press'});
  const board = (name:string, line:string, recovery = false) =>
    db.createProject(name,'blue',undefined,undefined,'board',undefined,recovery ? 'line-recovery' : undefined,{lineIds:[line]});
  const checks: Case[] = [];
  async function hold(id:string, workspaceId:string, projectId?:string, lastChecked?:string) {
    const row: Case = {
      id, workspaceId, projectId, title:id, path:[], status:'closed', baselineMsWeek:0,
      openedAt:now - 30*86400000 + checks.length, closedAt:now - 12*86400000, updatedAt:now,
      hold:{what:id,who:'Jules',everyDays:7,since:'2026-11-10',lastChecked},
    };
    await db.addCase(row);
    checks.unshift(row);
  }
  async function work(projectId:string, workspaceId:string, label:string) {
    await db.putStudy({
      id:label+'-log', tool:'log', projectId, workspaceId, name:label+' log',
      facts:{}, uses:[], startedAt:now, createdAt:now, updatedAt:now,
      agreed:{log:{key:'calibration',since:now - 3*3600000,checks:[
        {id:'one',name:label+' calibration',kind:'passfail',when:{every:60,unit:'min'}},
      ]}},
    });
    await db.putPaceTodo({
      id:label+'-task',projectId,workspaceId,what:label+' study',where:'',why:'',who:'Jo',when:'',
      state:'todo',due:today,createdAt:now,updatedAt:now,
    });
  }
  async function read(customer:string, full = false) {
    const workspaces = await db.listWorkspaces();
    const scope = clientScope(workspaces,await db.allPaceLines(),customer);
    const base = {workspaces,floor:await liveProductionLines(workspaces),snags:await db.listAllSnags(),todos:await db.listAllPaceTodos()};
    const snapshot = full ? base : {...base,checks,studies:await db.listAllStudies()};
    return loadClientEveryAction(scope,await db.allProjects(),today,snapshot);
  }
  return {a,b,board,hold,work,read,db};
}

it('matches the full board reader for a legacy hold, explicit recovery checks, a check log and a task', async () => {
  const {a,b,board,hold,work,read} = await fixture();
  const regular = await board('Fill accuracy',a.id);
  const recovery = await board('Restart',a.id,true);
  const other = await board('Blade',b.id);
  await hold('Weigh sample',a.id);
  await hold('Check restart',a.id,recovery.id,'2026-11-15');
  await hold('Check sensor',a.id,regular.id,'2026-11-18');
  await hold('Later check',a.id,regular.id,'2026-11-19');
  await hold('Blade wear',b.id,other.id);
  await work(regular.id,a.id,'Fill');
  const narrow = await read('Douglas Dairy');
  expect(narrow).toEqual(await read('Douglas Dairy',true));
  expect(narrow.rows.map(r => r.what).sort()).toEqual(['Check restart','Check sensor','Fill calibration','Fill study','Weigh sample']);
  expect(narrow.rows.find(r => r.what === 'Weigh sample')).toMatchObject({
    project:{id:regular.id},who:'Jules',late:true,soon:false,due:'2026-11-17',
  });
  expect(narrow.rows.find(r => r.what === 'Check restart')).toMatchObject({
    project:{id:recovery.id},late:false,soon:true,due:today,
  });
  expect(narrow.rows.find(r => r.what === 'Check sensor')).toMatchObject({late:false,soon:true,due:'2026-11-25'});
},60_000);

it('keeps checks, log readings and actions on their own customer even for a legacy project spanning two clients', async () => {
  const {a,b,board,hold,work,read,db} = await fixture();
  const shared = await board('Process control',a.id);
  await db.addPaceLine({projectId:shared.id,workspaceId:b.id,key:'cut',name:b.name});
  await hold('Weigh sample',a.id,shared.id);
  await hold('Blade wear',b.id,shared.id);
  await work(shared.id,a.id,'Fill');
  await work(shared.id,b.id,'Cut');
  const dairy = await read('Douglas Dairy');
  expect(dairy.rows.map(r => r.what).sort()).toEqual(['Fill calibration','Fill study','Weigh sample']);
  const press = await read('Peak Press');
  expect(press.rows.map(r => r.what).sort()).toEqual(['Blade wear','Cut calibration','Cut study']);
},60_000);
