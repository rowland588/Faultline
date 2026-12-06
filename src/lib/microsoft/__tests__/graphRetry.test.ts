/* Graph reads wait out a busy service. A file over 60 MB is not downloaded; the person drags it in. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GRAPH_FILE_LIMIT, download, graphRetryDelay, itemOf, myFiles } from '../graph';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  store.set('faultline.ms.session', JSON.stringify({ access: 'A1', expiresAt: Date.now() + 10 * 60_000 }));
});

describe('how long a Graph read waits', () => {
  it('honours Retry-After in seconds or as a date, and caps it', () => {
    expect(graphRetryDelay(1, '0')).toBe(0);
    expect(graphRetryDelay(1, '2')).toBe(2_000);
    expect(graphRetryDelay(1, '120')).toBe(8_000);
    const now = Date.parse('Wed, 21 Oct 2015 07:28:00 GMT');
    expect(graphRetryDelay(1, 'Wed, 21 Oct 2015 07:28:03 GMT', now)).toBe(3_000);
    expect(graphRetryDelay(1, 'Wed, 21 Oct 2015 07:28:00 GMT', now + 2_000)).toBe(0);
    expect(graphRetryDelay(1, 'soon')).toBe(250);
    expect(graphRetryDelay(1, null)).toBe(250);
    expect(graphRetryDelay(2, null)).toBe(500);
    expect(graphRetryDelay(8, null)).toBe(8_000);
  });
});

describe('a busy or unreachable Graph', () => {
  it('retries a 429 and a lost connection, then lists the folder', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      n += 1;
      if (n === 1) return new Response('{}', { status: 429, headers: { 'Retry-After': '0' } });
      if (n === 2) throw new TypeError('Failed to fetch');
      return Response.json({ value: [{ id: '1', name: 'May.xlsx', file: {}, parentReference: { driveId: 'D1' } }] });
    }));
    expect((await myFiles()).map(x => x.name)).toEqual(['May.xlsx']);
    expect(n).toBe(3);
  });

  it('gives up after three tries when the service stays unavailable', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 503, headers: { 'Retry-After': '0' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(myFiles()).rejects.toThrow(/Microsoft returned 503/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry a refusal', async () => {
    const fetchMock = vi.fn(async () => Response.json({ error: { code: 'accessDenied', message: 'no' } }, { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(myFiles()).rejects.toThrow(/403/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('a download over 60 MB', () => {
  it('does not fetch a file the picker already knows is over the cap', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const item = itemOf({
      id: 'big', name: 'huge.xlsx', size: GRAPH_FILE_LIMIT + 1024 * 1024, file: {}, parentReference: { driveId: 'D' },
      '@microsoft.graph.downloadUrl': 'https://dl.example/huge',
    });
    await expect(download(item, 'Operations › huge.xlsx')).rejects.toThrow(/huge\.xlsx.*more than 60 MB.*Drag the file in instead/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops when the download itself says it is over 60 MB', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('graph.microsoft.com')) {
        return Response.json({ id: 'x', name: 'big.csv', size: 10, parentReference: { driveId: 'D' }, '@microsoft.graph.downloadUrl': 'https://dl.example/big' });
      }
      return new Response('x', { status: 200, headers: { 'content-length': String(GRAPH_FILE_LIMIT + 1024 * 1024) } });
    }));
    const item = itemOf({ id: 'x', name: 'big.csv', size: 0, file: {}, parentReference: { driveId: 'D' } });
    await expect(download(item, 'Operations › big.csv')).rejects.toThrow(/Drag the file in instead/);
  });

  it('stops when the bytes arrive larger than 60 MB', async () => {
    const big = new Blob([new Uint8Array(8)]);
    Object.defineProperty(big, 'size', { value: GRAPH_FILE_LIMIT + 1024 * 1024 });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, headers: { get: () => null }, blob: async () => big })));
    const item = itemOf({
      id: 'big', name: 'late.xlsx', size: 4, file: {}, parentReference: { driveId: 'D' },
      '@microsoft.graph.downloadUrl': 'https://dl.example/late',
    });
    await expect(download(item, 'Operations › late.xlsx')).rejects.toThrow(/Drag the file in instead/);
  });

  it('still downloads a file at the 60 MB cap', async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes, { status: 200, headers: { 'content-length': '4' } })));
    const item = itemOf({
      id: 'ok', name: 'KPI.xlsx', size: GRAPH_FILE_LIMIT, file: {}, parentReference: { driveId: 'D9' },
      '@microsoft.graph.downloadUrl': 'https://dl.example/kpi',
    });
    const { file } = await download(item, 'Operations › KPI.xlsx');
    expect(file.name).toBe('KPI.xlsx');
    expect(file.size).toBe(4);
  });
});
