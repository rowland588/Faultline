import { dataVersion } from '../db/core';
import { listAllStudies } from '../db/studies';
import type { ToolStudy } from './study';

/** Read-only projections in one synchronous screen refresh. Do not edit rows
 * or use this for writes or decisions. Stop accepting readers at the next
 * microtask, even if the read is still pending. A queued write can precede
 * a later refresh before its commit advances the data version. */
export function displayRead<T>(read: () => Promise<T>) {
  let batch: { version: number; rows: Promise<T> } | undefined;
  return () => {
    const version = dataVersion();
    if (batch?.version === version) return batch.rows;
    const current = { version, rows: read() };
    batch = current;
    queueMicrotask(() => { if (batch === current) batch = undefined; });
    return current.rows;
  };
}

export const displayStudies = displayRead<readonly ToolStudy[]>(() => listAllStudies());
