/* THE WORKBOOK, ASKED FROM THE APP (docs/WORKBOOKS.md): one background worker a tab reads and answers; in the tests (no workers) the same
 * code runs here on a store in memory. The capabilities and AI Mode call only this. */
import type { DayCoverage } from './recordedDays';
import type { WorkbookProfile } from './read';
import type { Query, QueryResult, Filter, LookupSides } from './query';
import type { WorkerIn, WorkerOut } from './worker';
import type { Amend } from './amend';

export type RowsQuery = { sheet: string; filters?: Filter[]; columns?: string[]; limit?: number };
export type GridQuery = { sheet: string; columns?: string[]; limit?: number };
export type GridResult = { sheet: string; matched: number; capped: boolean; columns: string[]; rows: (number | string | boolean | null)[][] };
export type RowsResult = { sheet: string; matched: number; columns: string[]; rows: { row: number; cells: Record<string, { value: number | string | boolean | null; ref: string }> }[] };
export type Progress = { stage: string; done: number; total: number };

export interface WorkbookBackend {
  read(id: string, name: string, file: File, onProgress?: (p: Progress) => void): Promise<WorkbookProfile>;
  stop(id: string): void;
  forget?(id: string): Promise<void>;
  profile(id: string): Promise<WorkbookProfile>;
  recordedDays(id: string, sheet: string, fields: string[], heading?: string): Promise<DayCoverage>;
  query(id: string, q: Query, sides?: LookupSides, weeks?: string[]): Promise<QueryResult>;
  rows(id: string, q: RowsQuery): Promise<RowsResult>;
  grid(id: string, q: GridQuery): Promise<GridResult>;
  /** The headings as the person says them (lib/workbook/amend) — the profile changed on this device, and what changed in words. */
  amend(id: string, a: Amend): Promise<{ profile: WorkbookProfile; said: string[] }>;
}

/** The workbook's id: its name, size and when it was last changed — the same file attached twice is the same workbook. */
export function workbookId(f: { name: string; size: number; lastModified?: number }): string {
  let h = 0x811c9dc5;
  for (const c of `${f.name}|${f.size}|${f.lastModified ?? 0}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return `wb-${h.toString(36)}-${f.size.toString(36)}`;
}

/** How long the worker may be silent while it works before it is said to have stopped. */
const STALL_MS = 60_000;

/** A message to the worker, before its job number is put on. */
type JobMsg = WorkerIn extends infer U ? (U extends { job: number } ? Omit<U, 'job'> : never) : never;

class WorkerBackend implements WorkbookBackend {
  private w: Worker | null = null;
  private job = 0;
  private waits = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void; progress?: (p: Progress) => void; heard: number }>();
  private watch: ReturnType<typeof setInterval> | null = null;
  /** A worker the browser has stopped (out of memory, most often) sends no error: one silent for a minute while it works is said to have
   *  stopped, ended, and every question waiting on it answered — never left reading for ever. */
  private watchdog(): void {
    if (this.watch) return;
    this.watch = setInterval(() => {
      if (!this.waits.size) { if (this.watch) clearInterval(this.watch); this.watch = null; return; }
      const quiet = [...this.waits.values()].every(w => Date.now() - w.heard > STALL_MS);
      if (!quiet) return;
      this.w?.terminate(); this.w = null;
      for (const [, w] of this.waits) w.no(new Error('The workbook reader stopped without finishing — the browser may have run out of memory for a workbook this size. It was not read; nothing was kept from it.'));
      this.waits.clear();
    }, 5000);
  }
  private worker(): Worker {
    if (this.w) return this.w;
    this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data, wt = this.waits.get(m.job);
      if (!wt) return;
      wt.heard = Date.now();
      if (m.t === 'beat') return;
      if (m.t === 'progress') { wt.progress?.({ stage: m.stage, done: m.done, total: m.total }); return; }
      this.waits.delete(m.job);
      if (m.t === 'done') wt.ok(m.value); else wt.no(new Error(m.why));
    };
    this.w.onerror = e => { for (const [, wt] of this.waits) wt.no(new Error(e.message || 'The workbook reader stopped.')); this.waits.clear(); this.w = null; };
    return this.w;
  }
  private ask<T>(m: JobMsg, progress?: (p: Progress) => void, transfer?: Transferable[]): Promise<T> {
    const job = (this.job += 1);
    this.watchdog();
    return new Promise<T>((ok, no) => { this.waits.set(job, { ok: v => ok(v as T), no, heard: Date.now(), ...(progress ? { progress } : {}) }); this.worker().postMessage({ ...m, job } as WorkerIn, transfer ?? []); });
  }
  read(id: string, name: string, file: File, onProgress?: (p: Progress) => void): Promise<WorkbookProfile> { return this.ask({ t: 'read', id, name, file }, onProgress); }
  stop(id: string): void { this.w?.postMessage({ t: 'stop', id } satisfies WorkerIn); }
  async forget(id: string): Promise<void> { await this.ask({ t: 'forget', id }); }
  recordedDays(id: string, sheet: string, fields: string[], heading?: string): Promise<DayCoverage> { return this.ask({ t: 'days', id, sheet, fields, heading }); }
  profile(id: string): Promise<WorkbookProfile> { return this.ask({ t: 'profile', id }); }
  query(id: string, q: Query, sides?: LookupSides, weeks?: string[]): Promise<QueryResult> { return this.ask({ t: 'query', id, q, sides, weeks }); }
  rows(id: string, q: RowsQuery): Promise<RowsResult> { return this.ask({ t: 'rows', id, q }); }
  grid(id: string, q: GridQuery): Promise<GridResult> { return this.ask({ t: 'grid', id, q }); }
  amend(id: string, a: Amend): Promise<{ profile: WorkbookProfile; said: string[] }> { return this.ask({ t: 'amend', id, a }); }
}

let backend: WorkbookBackend | null = null;
/** The backend in use — the worker in a browser; the tests set their own. */
export function workbooks(): WorkbookBackend {
  if (!backend) {
    if (typeof Worker === 'undefined') throw new Error('Workbooks are read in a background worker, which this browser does not offer.');
    backend = new WorkerBackend();
  }
  return backend;
}
export function setWorkbookBackend(b: WorkbookBackend | null): void { backend = b; }

/** A backend that runs here, on stores in memory — for the tests, and the same code the worker runs. */
export async function directBackend(): Promise<WorkbookBackend> {
  const [{ readWorkbook }, { runQuery, sourceRows, sheetGrid }, { MemoryStore, getJson }, { fromBlob }, { amendProfile }] = await Promise.all([import('./read'), import('./query'), import('./store'), import('./zip'), import('./amend')]);
  const stores = new Map<string, InstanceType<typeof MemoryStore>>();
  const signals = new Map<string, { stopped: boolean }>();
  const prof = async (id: string): Promise<WorkbookProfile> => {
    const s = stores.get(id); const p = s ? await getJson<WorkbookProfile>(s, 'profile') : undefined;
    if (!s || !p) throw new Error('This workbook is not on this device — it was read on another one, or this device’s storage was cleared. Attach it again here.');
    return p;
  };
  return {
    async read(id, name, file, onProgress) { const s = new MemoryStore(); stores.set(id, s); const signal = { stopped: false }; signals.set(id, signal); return readWorkbook(fromBlob(file), s, { id, name, signal, ...(onProgress ? { onProgress } : {}) }); },
    stop(id) { const s = signals.get(id); if (s) s.stopped = true; },
    async forget(id) { await stores.get(id)?.remove(); stores.delete(id); signals.delete(id); },
    profile: prof,
    async recordedDays(id, sheet, fields, heading) {
      const { recordedDays } = await import('./recordedDays');
      const p = await prof(id);
      return recordedDays(stores.get(id) as InstanceType<typeof MemoryStore>, p, sheet, fields, heading);
    },
    async query(id, q, sides, weeks) {
      if (weeks?.length) {
        const { querySeries } = await import('./series');
        return querySeries(await Promise.all([id,...weeks].map(async key => {
          const profile = await prof(key), store = stores.get(key);
          if (!store) throw new Error('This weekly workbook is unavailable.');
          return {profile,store};
        })), q, sides);
      }
      const p = await prof(id); return runQuery(stores.get(id) as InstanceType<typeof MemoryStore>, p, q, sides); },
    async rows(id, q) { const p = await prof(id); return sourceRows(stores.get(id) as InstanceType<typeof MemoryStore>, p, q); },
    async grid(id, q) { const p = await prof(id); return sheetGrid(stores.get(id) as InstanceType<typeof MemoryStore>, p, q); },
    async amend(id, a) { const p = await prof(id); return amendProfile(stores.get(id) as InstanceType<typeof MemoryStore>, p, a); },
  };
}
