import { afterEach, expect, it, vi } from 'vitest';
import type { HtmlArtifact } from '../htmlArtifacts';
import { refreshDashboard, sameUploadDestination } from '../dashboardTracking';

const { allSources, resolveId, askSource, getStanding, patchArtifact, check } = vi.hoisted(() => ({
  allSources: vi.fn(), resolveId: vi.fn(), askSource: vi.fn(), getStanding: vi.fn(), patchArtifact: vi.fn(), check: vi.fn(),
}));
vi.mock('../../capabilities/data', () => ({ allSources, resolveId, askSource }));
vi.mock('../../db', () => ({ getStudy: async () => undefined, patchStudy: vi.fn() }));
vi.mock('../../lib/activeClient', () => ({ activeClientNow: async () => ({client:'Packing'}) }));
vi.mock('../../lib/fileLink/link', () => ({linkNewerThan:check}));
vi.mock('../readQuietly', () => ({readQuietly:vi.fn()}));
vi.mock('../htmlArtifacts', () => ({getStandingArtifact:getStanding, patchHtmlArtifact:patchArtifact, metricsFromResults:() => []}));
vi.mock('../../lib/data/reportHtml', () => ({reportHtml: () => new Blob(['<p>20</p>'])}));
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

it('reuses the successful remote check time, stamps a forced unchanged read, and retries a failed check', async () => {
  let clock = 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => clock);
  const origin = {kind:'link', url:'https://example.test/packing.csv', hash:'v1'};
  const source = {id:'s1', facts:{fileId:'f1', name:'Packing', client:'Packing', origin}};
  const binding = {id:'q', title:'Total', source:{id:'s1', name:'Packing', kind:'workbook' as const}, query:{sheet:'Line', measures:[]}};
  const recipe = {client:'Packing', queries:[binding], charts:[], report:{id:'r', form:'report' as const, title:'Packing', sections:[], at:1, updated:1, version:1}};
  let saved: HtmlArtifact = {id:'a',title:'Packing',html:'<p>20</p>',at:1,updatedAt:1,reportId:'r',reportVersion:1,recipe,tracking:'live'};
  getStanding.mockImplementation(() => saved);
  patchArtifact.mockImplementation((_id, change) => (saved = change(saved)));
  allSources.mockResolvedValue([source]);
  resolveId.mockResolvedValue({kind:'workbook',source});
  check.mockResolvedValue({newer:false,origin});
  askSource.mockResolvedValue({ok:true,id:'s1',name:'Packing',result:{}});
  const refresh = (force = false) => refreshDashboard({now:clock,conversationId:'conv'},'conv','a',false,force);
  expect(await refresh()).toMatchObject({checkedAt:1000,recalculatedAt:1000});
  clock = 2000;
  expect(await refresh()).toMatchObject({checkedAt:1000,recalculatedAt:1000});
  expect(await refresh(true)).toMatchObject({checkedAt:2000,recalculatedAt:1000});
  clock = 3000;
  check.mockRejectedValueOnce(new Error('Offline'));
  await expect(refresh(true)).rejects.toThrow('Offline');
  expect(saved).toMatchObject({checkedAt:2000,recalculatedAt:1000});
  clock = 4000;
  await Promise.all([refresh(), refresh(true)]);
  expect(saved).toMatchObject({checkedAt:4000,recalculatedAt:1000});
  expect(check).toHaveBeenCalledTimes(4);
  expect(askSource).toHaveBeenCalledTimes(1);
});

it('only resumes a staged workbook upload after a refresh of the same dashboard', () => {
  const recipe = {client:'Packing', queries:[], charts:[], report:{id:'r', form:'report' as const, title:'Packing', sections:[], at:1, updated:1, version:1}};
  const a = {id:'a',title:'Packing',html:'old',at:1,updatedAt:1,reportId:'r',reportVersion:1,recipe,studyId:'s',conversationId:'c',folderId:'f'};
  const b = {...a,updatedAt:2,refreshedAt:2,html:'current'};
  expect(sameUploadDestination(a,b)).toBe(true);
  expect(sameUploadDestination(b,{...b,updatedAt:3})).toBe(false);
  for (const change of [{folderId:'moved'},{conversationId:'other'},{title:'Other'},{recipe:{...recipe,client:'Other'}},
    {recipe:{...recipe,manual:{}}},{recipe:{...recipe,targets:{}}},{recipe:undefined}]) {
    expect(sameUploadDestination(a,{...b,...change})).toBe(false);
  }
});
