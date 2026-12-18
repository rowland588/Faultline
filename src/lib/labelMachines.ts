import { lineOfMachine, machineKey, machinesOnLine } from './lineRecords';
import type { ClientScope } from './activeClient';
import type { LineRecords } from './useLineRecords';
import type { Asset } from './testing';

export const labelRoute = '/tools?view=machine-labels';
export const labelFor = (id: string) => labelRoute + '&machine=' + encodeURIComponent(id);

export type LabelChoice = { name: string; location: string; lineId?: string; asset?: Asset };

/** The printed key is the record ID. Never redirect a retired label to a
 * different machine that happens to have the same name. */
export function labelMachines(rec: Pick<LineRecords, 'machines' | 'lines' | 'jobs' | 'jobLines'>, scope: ClientScope) {
  const choices: LabelChoice[] = [];
  const projects = new Map(rec.jobs.filter(j => !j.archivedAt && !j.deletedAt).map(j => [j.id,j]));
  const lines = new Map(rec.lines.filter(l => scope.line(l.id)).map(l => [l.id,l]));
  const current = rec.machines.filter(a => !a.deletedAt && !a.replacedBy && !a.mergedInto);
  for (const asset of current) {
    const lineId = lineOfMachine(asset, rec.jobLines);
    const line = lineId ? lines.get(lineId) : undefined;
    const job = projects.get(asset.projectId);
    if ((lineId && !line) || (asset.projectId && !job) || (!job && !line) || !scope.record(asset)) continue;
    if (!job && !line?.assets?.some(n => machineKey(n) === machineKey(asset.name))) continue;
    const location = [scope.whose(asset), line?.name, job?.name].filter(Boolean).join(' · ');
    choices.push({asset, lineId, location, name: asset.name.trim() || 'Unnamed machine'});
  }
  // A name in the line layout may have no record until its first use.
  for (const line of lines.values()) {
    for (const m of machinesOnLine(line, rec.machines, rec.jobLines)) {
      if (!m.record) choices.push({lineId: line.id, name:m.name, location: [scope.lineClient(line.id), line.name].filter(Boolean).join(' · ')});
    }
  }
  return choices.sort((a,b) => a.location.localeCompare(b.location) || a.name.localeCompare(b.name));
}
