import { dataVersion, getStudy } from '../db';

export type TurnStudy = () => ReturnType<typeof getStudy>;

/** Share read-only routing checks for one submitted message. A local write,
 * sync or another tab changing the data invalidates even an in-flight read
 * for the next check. Decisions that change records still read them afresh. */
export function turnStudy(cid: string): TurnStudy {
  let current: { version: number; reading: ReturnType<typeof getStudy> } | undefined;
  return () => {
    const version = dataVersion();
    if (current?.version === version) return current.reading;
    const reading = getStudy(cid);
    current = { version, reading };
    void reading.catch(() => {
      if (current?.reading === reading) current = undefined;
    });
    return reading;
  };
}
