import type { ToolStudy } from '../study';
import { sourceOf, type Source } from './sources';

// Keep the identity and scope that resolveId authorised. A weekly replacement
// may retire the original before the dashboard asks its questions again.
export function sourceAccess(s: Source) {
  const f = s.facts;
  return JSON.stringify([s.id,s.lineId,s.projectId,f.fileId,f.kind,f.client,f.conversationId,
    f.folderId,f.projectId,f.status,f.origin]);
}

export function sourceChecks() {
  const changed = 'Source access changed. Reopen the dashboard and try again.';
  const guards = new Map<string,(row: ToolStudy | undefined) => void>();
  const lineOwners = new Map<string,string>();
  const guardSource = (source:Source, lineClient:string) => {
    // Older registrations can inherit their customer from a factory line.
    if (!source.facts.client?.trim() && source.lineId && !lineOwners.has(source.lineId))
      lineOwners.set(source.lineId,lineClient);
    if (guards.has(source.id)) return;
    const expected = sourceAccess(source);
    guards.set(source.id, row => {
      const current = row && sourceOf(row);
      if (!current || sourceAccess(current) !== expected) throw new Error(changed);
    });
  };
  return {guards,lineOwners,guardSource};
}
