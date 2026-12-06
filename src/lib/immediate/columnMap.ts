/* A client's column mapping, on this device. The layout is the sheet names and the normalised
 * headings. Confirming a column writes the role. The next confirm of that role overwrites it.
 * Nothing here is synced — a saved map is this device's, and a blocked store leaves the report
 * to guess as it always did. */

import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { normHead } from './guessColumns';

export interface LayoutSheet { name: string; columns: readonly { name: string }[] }
export interface SavedColumn { role: string; column: string; sheet: string }

interface Row {
  signature: string;
  customer: string;
  sheets: { name: string; headers: string[] }[];
  map: SavedColumn[];
  at: number;
}

interface MapDB extends DBSchema {
  layouts: { key: string; value: Row };
}

const DB_NAME = 'faultline-column-maps';
let dbp: Promise<IDBPDatabase<MapDB>> | null = null;

function headersOf(names: readonly string[]): string[] {
  return [...new Set(names.map(normHead).filter(Boolean))].sort();
}

function describe(sheets: readonly LayoutSheet[]): { name: string; headers: string[] }[] {
  return sheets.map(s => ({ name: normHead(s.name), headers: headersOf(s.columns.map(c => c.name)) })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The layout key: the customer when we know it, then each sheet's sorted headings. */
export function layoutSignature(sheets: readonly LayoutSheet[], customer?: string): string {
  const body = describe(sheets).map(s => `${s.name}\t${s.headers.join('\t')}`).join('\n');
  return `${normHead(customer ?? '')}\n${body}`;
}

/** Same sheet names, and at most one heading added, removed or renamed on a sheet. */
export function nearLayout(a: readonly { name: string; headers: readonly string[] }[], b: readonly { name: string; headers: readonly string[] }[]): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const right = new Map(b.map(s => [s.name, s.headers]));
  for (const sheet of a) {
    const other = right.get(sheet.name);
    if (!other || !nearHeaders(sheet.headers, other)) return false;
  }
  return true;
}

function nearHeaders(a: readonly string[], b: readonly string[]): boolean {
  const A = new Set(a);
  const B = new Set(b);
  let onlyA = 0;
  let onlyB = 0;
  for (const x of A) if (!B.has(x)) onlyA += 1;
  for (const x of B) if (!A.has(x)) onlyB += 1;
  return onlyA <= 1 && onlyB <= 1;
}

function db(): Promise<IDBPDatabase<MapDB>> {
  if (dbp) return dbp;
  dbp = openDB<MapDB>(DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains('layouts')) database.createObjectStore('layouts', { keyPath: 'signature' });
    },
  });
  return dbp;
}

/** Drop the cached connection. Tests open a fresh database after this. */
export async function resetColumnMapStore(): Promise<void> {
  const open = dbp;
  dbp = null;
  try { (await open)?.close(); } catch { /* already closed */ }
}

/** Sign-out clears the maps with the rest of this device. */
export async function clearColumnMaps(): Promise<void> {
  await resetColumnMapStore();
  try { await deleteDB(DB_NAME); } catch { /* nothing kept, or the store is blocked */ }
}

function usable(map: readonly SavedColumn[], sheets: readonly LayoutSheet[]): SavedColumn[] {
  const have = new Map(describe(sheets).map(s => [s.name, new Set(s.headers)]));
  return map.filter(p => have.get(normHead(p.sheet))?.has(normHead(p.column)));
}

/** The saved roles for this layout, exact first, then a near-identical heading set. */
export async function recallColumns(sheets: readonly LayoutSheet[], customer?: string): Promise<SavedColumn[]> {
  try {
    const store = await db();
    const signature = layoutSignature(sheets, customer);
    const exact = await store.get('layouts', signature);
    if (exact) return usable(exact.map, sheets);
    const want = normHead(customer ?? '');
    const described = describe(sheets);
    const rows = await store.getAll('layouts');
    const near = rows
      .filter(r => r.customer === want && nearLayout(r.sheets, described))
      .sort((a, b) => b.at - a.at);
    return near.length ? usable(near[0].map, sheets) : [];
  } catch {
    return [];
  }
}

/** Write these roles onto the layout. A role already saved is replaced. */
export async function rememberColumns(sheets: readonly LayoutSheet[], picks: readonly SavedColumn[], customer?: string): Promise<void> {
  if (!picks.length) return;
  try {
    const store = await db();
    const signature = layoutSignature(sheets, customer);
    const existing = await store.get('layouts', signature);
    const map = new Map((existing?.map ?? []).map(p => [`${normHead(p.sheet)}:${p.role}`, p]));
    for (const p of picks) map.set(`${normHead(p.sheet)}:${p.role}`, { role: p.role, column: p.column, sheet: p.sheet });
    const row: Row = { signature, customer: normHead(customer ?? ''), sheets: describe(sheets), map: [...map.values()], at: Date.now() };
    await store.put('layouts', row);
  } catch { /* the report still runs; this device will ask again */ }
}

/** Forget this layout, including a near-identical one, so the next file asks again. */
export async function forgetColumns(sheets: readonly LayoutSheet[], customer?: string): Promise<void> {
  try {
    const store = await db();
    const want = normHead(customer ?? '');
    const described = describe(sheets);
    const signature = layoutSignature(sheets, customer);
    const rows = await store.getAll('layouts');
    const tx = store.transaction('layouts', 'readwrite');
    for (const row of rows) {
      if (row.customer !== want) continue;
      if (row.signature === signature || nearLayout(row.sheets, described)) await tx.store.delete(row.signature);
    }
    await tx.done;
  } catch { /* nothing to clear */ }
}
