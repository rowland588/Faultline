import type { ByteSource } from './zip';

const BLOCK_BYTES = 4 * 1024 * 1024;

/** A versioned content identity independent of filename and filesystem timestamps.
 * Keep at most one input block in memory, including for a local-only workbook. */
export async function workbookDigest(source: ByteSource): Promise<string> {
  const leaves = new Uint8Array(32 * Math.ceil(source.size / BLOCK_BYTES));
  for (let start = 0, index = 0; start < source.size; start += BLOCK_BYTES, index++) {
    const bytes = await source.read(start, Math.min(start + BLOCK_BYTES, source.size));
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer);
    leaves.set(new Uint8Array(digest), index * 32);
  }
  const root = await crypto.subtle.digest('SHA-256', leaves);
  return 'v1-' + source.size + '-' + Array.from(new Uint8Array(root), b => b.toString(16).padStart(2,'0')).join('');
}
