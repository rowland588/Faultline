/* THE FILES LUNA CAN READ, FOR THE CUSTOMER IN HAND — one reader for the list in the context panel (colleague/LunaFiles) and for the
 * look she takes by herself (colleague/keepUp). WHOSE EACH FILE IS decides what is here (capabilities/data standingOf, 21 November —
 * "links and data for Luna also need to be included in the current customer"): the customer in hand's files and those truly no one's;
 * every customer's in use when all are shown, each named; never an archived customer's — put away with it, back when it is continued. */
import { chosenClient, clientScope, PERSONAL } from '../lib/activeClient';
import { archivedKeys, customersOf } from '../lib/customers';
import { standingOf } from '../capabilities/data';
import { sourcesOf } from '../lib/data/sources';
import { listWorkspaces } from '../db/workspaces';
import { listAllStudies } from '../db/studies';
import { dataVersion } from '../db/core';
import type { InHand } from './keepUp';

// The drawer, file panel and background checks often start together. Share
// just their in-flight reads. No completed register or selection is cached.
function readRegister() {
  return Promise.all([listWorkspaces(), listAllStudies()]);
}
let pending: { version: number; rows: ReturnType<typeof readRegister> } | undefined;

export async function filesInHand(): Promise<InHand[]> {
  const version = dataVersion();
  const selected = chosenClient();
  const request = pending?.version === version ? pending : { version, rows: readRegister() };
  pending = request;
  try {
    const [lines, studies] = await request.rows;
    // The next change notification loads the new scope. Never give a caller
    // that started in a different customer the new customer's files.
    if (version !== dataVersion() || selected !== chosenClient()) return [];
    const scope = clientScope(lines, [], selected, customersOf(lines, studies));
    const active = {
      client: scope.client, clients: scope.clients, personal: selected === PERSONAL,
      archived: archivedKeys(scope.archived),
    };
    const files: InHand[] = [];
    for (const source of sourcesOf(studies)) {
      const visibility = standingOf(source, active, scope.lineClient);
      if (visibility.in) files.push({ ...source, whose: visibility.customer });
    }
    return files.sort((a, b) => b.facts.at - a.facts.at);
  } finally {
    if (pending === request) pending = undefined;
  }
}
