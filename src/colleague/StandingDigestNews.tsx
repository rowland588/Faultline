/* Weekly briefing when a standing job has run — said above Luna's conversation (G7). */
import { useEffect, useState } from 'react';
import { useClientScope } from '../lib/activeClient';
import { useRoute } from '../state/useRoute';
import { onDataChange } from '../db';
import { ackDigest, digestAcked, runDueStandingJobs, type PendingDigest } from '../lib/standingJob/run';

import { customerKey } from '../lib/customers';
import type { ToolStudy } from '../lib/study';
import { customerOfChat } from './lunaFolder';

type Props = {
  chat: ToolStudy | null | undefined;
  lineId?: string;
  folderId?: string;
  owner?: string;
  onShow: (text: string, client: string) => Promise<boolean>;
};

export function StandingDigestNews({ chat, lineId, folderId, owner, onShow }: Props) {
  const cs = useClientScope();
  const route = useRoute();
  // The scheduler uses an empty string for all jobs. A personal chat has no
  // customer, so it must never invoke that mode or inherit a previous card.
  if (!cs.ready || !cs.client || (route.name !== 'ai' && route.name !== 'home')) return null;
  if (chat === undefined || (!chat && folderId)) return null;
  const key = customerKey(cs.client);
  if (!key || (chat && customerKey(customerOfChat(chat, cs.lineClient)) !== key)) return null;
  if (lineId && customerKey(cs.lineClient(lineId)) !== key) return null;
  return <ClientDigest key={JSON.stringify([key, chat?.id, owner])}
    client={cs.client} owner={owner} onShow={onShow} />;
}

function ClientDigest({ client, owner, onShow }: Pick<Props,'owner'|'onShow'> & {client: string}) {
  const [pending, setPending] = useState<PendingDigest[]>([]);
  useEffect(() => {
    let generation = 0;
    const run = async () => {
      const request = ++generation;
      const got = await runDueStandingJobs(client, Date.now(), owner).catch(() => []);
      if (request !== generation) return;
      setPending(got.filter(({job, run}) =>
        (!job.ownerId || job.ownerId === owner) && (!run.ownerId || run.ownerId === owner) &&
        customerKey(run.client) === customerKey(client) && customerKey(job.client) === customerKey(client) &&
        !digestAcked(job.id, run.periodKey)));
    };
    void run();
    const unsubscribe = onDataChange(() => void run());
    return () => { generation++; unsubscribe(); };
  }, [client, owner]);

  if (!pending.length) return null;

  return (
    <div className="keep-up-news standing-digest-news" data-standing-digest role="note">
      {pending.map(p => (
        <section key={p.run.id} className="keep-up-card">
          <h3 className="keep-up-h">{p.job.schedule === 'daily' ? 'Daily' : 'Weekly'} briefing · {p.job.client}</h3>
          <p className="sub">{p.scheduled ? p.run.sections[0].title : 'From this device'}</p>
          <p>{p.run.sections[0]?.lines[0]?.slice(0, 220) ?? 'Ready.'}</p>
          <div className="row-inline">
            <button type="button" className="btn btn-primary btn-sm" onClick={async () => { if (!await onShow(p.run.digest, client)) return; ackDigest(p.job.id, p.run.periodKey); setPending(x => x.filter(q => q.run.id !== p.run.id)); }}>Show me</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { ackDigest(p.job.id, p.run.periodKey); setPending(x => x.filter(q => q.run.id !== p.run.id)); }}>OK</button>
          </div>
        </section>
      ))}
    </div>
  );
}
