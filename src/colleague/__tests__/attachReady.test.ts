import { readTiny } from '../../lib/workbook/__tests__/tinyBook';
/* A workbook that has been read stays ready when the register refuses it. Several files each keep their own column card,
 * so a later file’s “I am not sure which column” words have that file’s chips. One ordinary file stays one turn. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColleagueTurn } from '../conversation';

const h = vi.hoisted(() => {
  const notes: { status?: string }[] = [];
  return {
    notes,
    profile: vi.fn(),
    read: vi.fn(),
    registerFile: vi.fn(),
    keepWorkbookFile: vi.fn(),
    immediateFromWorkbook: vi.fn(),
    makerAskFor: vi.fn(),
    getWorkspace: vi.fn(async () => undefined as unknown),
    appendTurn: vi.fn(),
    appendAction: vi.fn(),
    getStudy: vi.fn(),
    noteWorkbook: vi.fn(async (_c: unknown, w: { status?: string }) => { notes.push(w); }),
  };
});

vi.mock('../../db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db')>();
  return { ...actual, getStudy: h.getStudy, patchStudy: vi.fn() };
});
vi.mock('../../db/workspaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/workspaces')>();
  return { ...actual, getWorkspace: h.getWorkspace };
});
vi.mock('../../capabilities/data', () => ({ registerFile: h.registerFile }));
vi.mock('../../lib/workbook/carry', () => ({ keepWorkbookFile: h.keepWorkbookFile }));
vi.mock('../../capabilities/workbook', () => ({
  noteWorkbook: h.noteWorkbook,
  withWorkbookRead: async (_id: string, read: () => Promise<unknown>) => read(),
}));
vi.mock('../../capabilities/look', () => ({ workLook: vi.fn(async () => undefined) }));
vi.mock('../notebook', () => ({ readNotebooks: vi.fn(async () => ({})), liveEntries: () => [] }));
vi.mock('../../lib/activeClient', () => ({ activeClientNow: async () => ({ client: 'Packing', clients: ['Packing'] }) }));
vi.mock('../immediateAttach', () => ({ immediateFromWorkbook: h.immediateFromWorkbook }));
vi.mock('../makerRateFlow', async () => {
  const actual = await vi.importActual<typeof import('../makerRateFlow')>('../makerRateFlow');
  return { ...actual, makerAskFor: h.makerAskFor };
});
vi.mock('../../lib/workbook/client', async () => {
  const actual = await vi.importActual<typeof import('../../lib/workbook/client')>('../../lib/workbook/client');
  return { ...actual, workbooks: () => ({ profile: h.profile, read: h.read, stop() { /* unused */ } }) };
});
vi.mock('../conversation', async () => {
  const actual = await vi.importActual<typeof import('../conversation')>('../conversation');
  return { ...actual, appendTurn: h.appendTurn, appendAction: h.appendAction };
});

import { clearCalendarQuestion } from '../workbookReceipt';
import { attachWorkbook, attachWorkbooks, speakColumn, speakReady } from '../attachWorkbook';

const ctx = { now: Date.UTC(2026, 11, 6), conversationId: 'conv-1', me: 'Rowland' };
const { p: readyProfile } = await readTiny({ Stops: [
  ['Stop reason', 'Minutes'], ['Jam', 5], ['Waiting', 12], ['Jam', 7],
] }, 'stops.xlsx');
const plain = (text: string, extra: Record<string, unknown> = {}) => ({
  text, suggestions: ['Show this as a Pareto'], analysable: true, input: { fileName: 'f', sheets: [] }, ...extra,
});
const unsure = (role: string, cols: string[]) => `I am not sure which column is the ${role} — ${cols.join(' and ')} both look like it. I have not added either up.`;
const mapping = (role: string, cols: string[]) => ({
  role, roleLabel: role, options: cols.map(column => ({ column, sheet: 'Stops' })),
});
const turns = () => h.appendTurn.mock.calls.map(c => c[2] as ColleagueTurn);
const file = () => new File(['abcd'], 'stops.xlsx');

beforeEach(() => {
  h.notes.length = 0;
  h.profile.mockReset().mockResolvedValue(readyProfile);
  h.read.mockReset().mockResolvedValue(readyProfile);
  h.registerFile.mockReset();
  h.keepWorkbookFile.mockReset().mockResolvedValue('kept');
  h.immediateFromWorkbook.mockReset().mockResolvedValue(plain('Nothing to add up.', { analysable: false, suggestions: [] }));
  h.makerAskFor.mockReset().mockResolvedValue(undefined);
  h.getWorkspace.mockReset().mockResolvedValue(undefined);
  h.appendTurn.mockReset().mockResolvedValue(undefined);
  h.appendAction.mockReset().mockResolvedValue(undefined);
  h.getStudy.mockReset().mockResolvedValue(undefined);
});

describe('a register failure leaves the read ready', () => {
  it('says the workbook is not in the register and does not mark the attach failed', async () => {
    h.registerFile.mockRejectedValue(new Error('the register could not be written'));
    const got = await attachWorkbook(ctx, file());
    expect(got.status).toBe('ready');
    expect(got.sourceId).toBeUndefined();
    expect(got.said).toMatch(/It isn’t in the register\. The register could not be written\./);
    expect(h.notes.map(n => n.status)).toEqual(['reading', 'ready']);
    expect(h.keepWorkbookFile).not.toHaveBeenCalled();
    const action = h.appendAction.mock.calls[0][2] as { name: string; status: string; says: string };
    expect(action).toMatchObject({ name: 'workbook_read', status: 'done' });
    expect(action.says).toMatch(/It isn’t in the register/);
  });

  it('keeps a partial read partial', async () => {
    h.read.mockResolvedValue({ ...readyProfile, status: 'partial' });
    h.registerFile.mockRejectedValue(new Error('no'));
    const got = await attachWorkbook(ctx, file());
    expect(got.status).toBe('partial');
    expect(h.notes.map(n => n.status)).toEqual(['reading', 'partial']);
  });

  it('a file that cannot be read is still failed', async () => {
    h.read.mockRejectedValue(new Error('File damaged.'));
    await expect(attachWorkbook(ctx, file())).rejects.toThrow('File damaged.');
    expect(h.notes[h.notes.length - 1]?.status).toBe('failed');
    expect(h.registerFile).not.toHaveBeenCalled();
  });

  it('a normal file is still named in the register', async () => {
    h.registerFile.mockResolvedValue({ id: 'src-1', facts: { name: 'Line stops' } });
    const got = await attachWorkbook(ctx, file());
    expect(got).toMatchObject({ status: 'ready', sourceId: 'src-1' });
    expect(got.said).toMatch(/It is in the register as “Line stops”/);
    expect(got.said).not.toMatch(/isn’t in the register/);
    expect(h.keepWorkbookFile).toHaveBeenCalledOnce();
  });
});

describe('each file keeps its own column card', () => {
  it('one ordinary file is one turn, with that file’s suggestions', async () => {
    h.immediateFromWorkbook.mockResolvedValue(plain('March: 40 minutes.', { suggestions: ['Show March'] }));
    await speakReady(ctx, [{ id: 'a', name: 'March.xlsx', status: 'ready' }]);
    expect(turns()).toHaveLength(1);
    expect(turns()[0]).toMatchObject({ text: 'March: 40 minutes.', suggestions: ['Show March'] });
    expect(turns()[0].mappingAsk).toBeUndefined();
  });

  it('two ordinary files stay one turn, and the suggestions are the first file’s', async () => {
    h.immediateFromWorkbook.mockImplementation(async (id: string) => plain(id === 'a' ? 'March: 40 minutes.' : 'April: 12 minutes.', {
      suggestions: id === 'a' ? ['Show March'] : ['Show April'],
    }));
    await speakReady(ctx, [
      { id: 'a', name: 'March.xlsx', status: 'ready' },
      { id: 'b', name: 'April.xlsx', status: 'ready' },
    ]);
    expect(turns()).toHaveLength(1);
    expect(turns()[0].text).toBe('March: 40 minutes.\n\nApril: 12 minutes.');
    expect(turns()[0].suggestions).toEqual(['Show March']);
    expect(turns()[0].mappingAsk).toBeUndefined();
  });

  it('a later file that is also unsure has its own chips', async () => {
    h.immediateFromWorkbook.mockImplementation(async (id: string) => {
      const role = id === 'a' ? 'minutes' : 'reason';
      const cols = id === 'a' ? ['Stop mins', 'Down mins'] : ['Fault', 'Cause'];
      return plain(unsure(role, cols), { analysable: false, suggestions: [], mapping: mapping(role, cols) });
    });
    await speakReady(ctx, [
      { id: 'a', name: 'March.xlsx', status: 'ready' },
      { id: 'b', name: 'April.xlsx', status: 'ready' },
    ]);
    expect(turns()).toHaveLength(2);
    expect(turns()[0].text).toBe(unsure('minutes', ['Stop mins', 'Down mins']));
    expect(turns()[0].mappingAsk?.fileId).toBe('a');
    expect(turns()[0].mappingAsk?.options.map(o => o.column)).toEqual(['Stop mins', 'Down mins']);
    expect(turns()[1].text).toBe(unsure('reason', ['Fault', 'Cause']));
    expect(turns()[1].mappingAsk?.fileId).toBe('b');
    expect(turns()[1].mappingAsk?.options.map(o => o.column)).toEqual(['Fault', 'Cause']);
  });

  it('a saved column map and a maker-rate card stay with the file they came from', async () => {
    h.immediateFromWorkbook.mockImplementation(async (id: string) => plain(id === 'a' ? 'March used the saved columns.' : 'April used the saved columns.', { usedMemory: true }));
    h.makerAskFor.mockImplementation(async (_input: unknown, _line: string, fileId: string) => ({
      lineId: 'line-1', fileId, maker: 'Acme', model: 'F1', ratedSpeed: 100, unit: 'packs a minute', packsPerMin: 100,
      sourceUrl: 'https://example.test/rate', pageTitle: 'Acme F1', foundOn: '2026-12-06',
      effect: "OEE performance would be based on the maker's published rate.",
    }));
    await speakReady(ctx, [
      { id: 'a', name: 'March.xlsx', status: 'ready', lineId: 'line-1' },
      { id: 'b', name: 'April.xlsx', status: 'ready', lineId: 'line-1' },
    ]);
    expect(turns().map(t => t.columnMemory?.fileId)).toEqual(['a', 'b']);
    expect(turns().map(t => t.makerRateAsk?.fileId)).toEqual(['a', 'b']);
  });

  it('answering an earlier file’s chip uses that file, not the latest card', async () => {
    h.getStudy.mockResolvedValue({
      id: 'conv-1',
      facts: {
        turns: [
          { id: 't1', at: 1, kind: 'reply', who: 'The app', text: unsure('minutes', ['Stop mins', 'Down mins']), mappingAsk: { ...mapping('minutes', ['Stop mins', 'Down mins']), fileId: 'a' } },
          { id: 't2', at: 2, kind: 'reply', who: 'The app', text: unsure('reason', ['Fault', 'Cause']), mappingAsk: { ...mapping('reason', ['Fault', 'Cause']), fileId: 'b' } },
        ],
      },
    });
    h.immediateFromWorkbook.mockResolvedValue(plain('Minutes are Stop mins.', { suggestions: [] }));
    await expect(speakColumn(ctx, 'Use “Stop mins” on Stops as the minutes')).resolves.toBe(true);
    expect(h.immediateFromWorkbook).toHaveBeenCalledWith('a', readyProfile, expect.objectContaining({
      force: { role: 'minutes', column: 'Stop mins', sheet: 'Stops' },
    }));
    expect(turns()[0].text).toBe('Minutes are Stop mins.');
  });

  it.each(['Lost time', 'use lost time please', 'the second one'])('uses the ordinary reply “%s” for the outstanding question', async answer => {
    const turn: ColleagueTurn = {id:'q', at:1, kind:'reply', mappingAsk:{...mapping('minutes',['Duration','Lost time']),fileId:'current'}};
    h.immediateFromWorkbook.mockResolvedValue(plain('The log records 27 minutes.'));
    const spoken = vi.fn();
    expect(await speakColumn(ctx, answer, spoken, [turn])).toBe(true);
    expect(h.immediateFromWorkbook).toHaveBeenCalledWith('current', readyProfile, expect.objectContaining({
      force:{role:'minutes', column:'Lost time', sheet:'Stops'},
    }));
    expect(spoken).toHaveBeenCalledWith('The log records 27 minutes.');
  });

  it('leaves an uncertain choice open and honours an explicit skip without mapping a column', async () => {
    const turn: ColleagueTurn = {id:'q', at:1, kind:'reply', mappingAsk:{...mapping('minutes',['Duration','Lost time']),fileId:'current'}};
    for (const words of ['Lost time?', 'yes', 'why use lost time?', 'the third one']) {
      expect(await speakColumn(ctx, words, undefined, [turn])).toBe(false);
    }
    expect(await speakColumn(ctx, 'the second one', undefined, [turn,{id:'later',at:2,kind:'reply',text:'Another topic.'}])).toBe(false);
    expect(await speakColumn(ctx, 'neither', undefined, [turn])).toBe(true);
    expect(turns()[0]?.text).toContain('leave minutes out');
    expect(h.immediateFromWorkbook).not.toHaveBeenCalled();
  });

  it('a first drop with no line still asks which line, and nothing is written', async () => {
    h.makerAskFor.mockResolvedValue({
      fileId: 'a', maker: 'Acme', model: 'F1', ratedSpeed: 100, unit: 'packs a minute', packsPerMin: 100,
      sourceUrl: 'https://example.test/rate', pageTitle: 'Acme F1', foundOn: '2026-12-06',
      effect: 'Which line should this apply to?\nNothing is written until you name the line and confirm.',
      lineChoices: [{ id: 'l1', name: 'Line 2' }],
    });
    await speakReady(ctx, [{ id: 'a', name: 'March.xlsx', status: 'ready', client: 'Acme' }]);
    expect(h.makerAskFor).toHaveBeenCalledWith(expect.anything(), undefined, 'a', undefined, { customer: 'Acme' });
    expect(turns()[0].makerRateAsk?.lineId).toBeUndefined();
    expect(turns()[0].makerRateAsk?.effect).toMatch(/Nothing is written until you name the line and confirm/);
  });

  it('uses the line’s own packs a minute, not a saved maker snapshot', async () => {
    h.getWorkspace.mockResolvedValue({
      id: 'line-1', name: 'Line 2', packsPerMin: 80,
      lossEngineEconomics: { packsPerMin: 120, packsPerMinSource: 'maker', makerPageTitle: 'Delta' },
    });
    await speakReady(ctx, [{ id: 'a', name: 'March.xlsx', status: 'ready', lineId: 'line-1' }]);
    const opts = h.immediateFromWorkbook.mock.calls[0][2] as { line: { packsPerMin?: number; rateBasis?: string } };
    expect(opts.line.packsPerMin).toBe(80);
    expect(opts.line.rateBasis).toBeUndefined();
  });
});

it('acknowledges a local batch once and identifies unreadable files without asking about columns', async () => {
  h.read.mockRejectedValueOnce(new Error('Damaged file.')).mockResolvedValue(readyProfile);
  await attachWorkbooks(ctx, [new File([], 'bad.xlsx'), file()], { conversationOnly: true });
  expect(turns().map(t => t.text)).toEqual(['stops.xlsx is ready on this device. Couldn’t open bad.xlsx. Damaged file. “Stops” records time by reason, including “Jam”. It can show which reasons account for the most time.']);
  expect(h.immediateFromWorkbook).not.toHaveBeenCalled();
  expect(h.registerFile).not.toHaveBeenCalled();
  expect(h.keepWorkbookFile).not.toHaveBeenCalled();
});

it('removes an obsolete date choice from an older report and keeps its measured findings', () => {
  const turn: ColleagueTurn = { id: 'old', at: 1, kind: 'reply', byCode: true, workbookReceipt: true,
    text: 'Packing stopped for 20 minutes. I am not sure which column is the person — 7th Aug and 8th Aug both look like it from the values. I have not added either up.',
    mappingAsk: { ...mapping('person', ['7th Aug', '8th Aug']), fileId: 'a' } };
  expect(clearCalendarQuestion(turn)).toMatchObject({ text: 'Packing stopped for 20 minutes.', mappingAsk: undefined });
});
