import { useEffect, useState } from 'react';
import { useSession } from '../cloud/session';
import { onDataChange } from '../db/core';
import { useStoredClient } from '../lib/activeClient';
import { filesInHand } from './filesInHand';
import type { InHand } from './keepUp';

// All customers and Personal both have a blank display name. Use the actual
// selection and account so neither can briefly render the previous file list.
export function useFilesInHand() {
  const selected = useStoredClient();
  const userId = useSession().session?.user.id;
  const [result, setResult] = useState<{ selected: string; userId?: string; files: InHand[] }>();
  useEffect(() => {
    let generation = 0;
    const load = () => {
      const request = ++generation;
      void filesInHand().catch(() => []).then(files => {
        if (request === generation) setResult({ selected, userId, files });
      });
    };
    const off = onDataChange(load);
    load();
    return () => { generation++; off(); };
  }, [selected, userId]);
  return result?.selected === selected && result.userId === userId ? result.files : null;
}
