/* The set lives on the conversation. A normal file is not touched. */

import { getStudy, patchStudy } from '../../db';
import type { ToolStudy } from '../../lib/study';
import { emptySet, type PhotoDocSet, type PhotoDocument } from './shape';

const KEY = 'photoDocs';

export function setFromFacts(facts: unknown): PhotoDocSet | undefined {
  const raw = (facts as { photoDocs?: PhotoDocSet } | undefined)?.photoDocs;
  if (!raw || !Array.isArray(raw.documents) || !Array.isArray(raw.additions)) return undefined;
  return raw;
}

export async function loadPhotoSet(conversationId: string): Promise<PhotoDocSet> {
  const study = await getStudy(conversationId);
  return (study && setFromFacts(study.facts)) || emptySet();
}

export async function savePhotoSet(conversationId: string, set: PhotoDocSet): Promise<void> {
  await patchStudy(conversationId, cur => ({ facts: { ...cur.facts, [KEY]: set } as ToolStudy['facts'] }));
}

export function documentByArtifact(set: PhotoDocSet, artifactId: string): PhotoDocument | undefined {
  return set.documents.find(d => d.artifactId === artifactId);
}
