/* CHECK BEFORE SENDING — what the checks found when a report was handed over (lib/data/investigation/checks), held for the bar that offers
 * the file (ui/PdfReady), by the file's name. A list to read, never a lock: Send still sends. */
import type { CheckIssue } from './data/investigation/checks';

let held: { filename: string; issues: CheckIssue[] } | null = null;
const subs = new Set<() => void>();
export function setHandChecks(filename: string, issues: readonly CheckIssue[]): void { held = { filename, issues: [...issues] }; subs.forEach(f => f()); }
export const handChecksFor = (filename: string): CheckIssue[] | null => (held && held.filename === filename ? held.issues : null);
export function onHandChecks(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
export function clearHandChecks(): void { held = null; subs.forEach(f => f()); }
