/* Weekly briefing when a standing job has run — said above Luna's conversation (G7). */
import { useEffect, useRef, useState } from 'react';
import { useClientScope } from '../lib/activeClient';
import { useRoute } from '../state/useRoute';
import { onDataChange } from '../db';
import { ackDigest, digestAcked, openDigest, runDueStandingJobs, type PendingDigest } from '../lib/standingJob/run';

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
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{id:string; text:string}>();
  const opening = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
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
    return () => { mounted.current = false; generation++; unsubscribe(); };
  }, [client, owner]);

  function dismiss(p: PendingDigest) {
    ackDigest(p.job.id, p.run.periodKey);
    setPending(list => list.filter(q => q.run.id !== p.run.id));
  }

  function finishOpening() {
    opening.current = false;
    if (mounted.current) setBusy('');
  }

  async function show(p: PendingDigest) {
    if (opening.current) return;
    opening.current = true;
    const id = p.run.id;
    setBusy(id);
    setNotice(undefined);
    try {
      const fresh = await openDigest(p, owner);
      if (!mounted.current) return;
      if (!fresh) {
        setNotice({id, text:'I couldn’t verify this briefing. Check your access or connection and try again.'});
        return;
      }
      if (p.scheduled && (fresh.at !== p.run.at || fresh.digest !== p.run.digest)) {
        setPending(list => list.map(q => q.run.id === id ? {...q, run:fresh} : q));
        setNotice({id, text:'The saved briefing changed. Choose Show me to open the updated version.'});
        return;
      }
      if (await onShow(fresh.digest, client)) dismiss(p);
      else setNotice({id, text:'Reopen this customer’s conversation to read the briefing.'});
    } catch {
      setNotice({id, text:'I couldn’t open this briefing. Check your connection and try again.'});
    } finally {
      finishOpening();
    }
  }

  if (!pending.length) return null;

  return (
    <div className="keep-up-news standing-digest-news" data-standing-digest role="note">
      {pending.map(p => (
        <section key={p.run.id} className="keep-up-card">
          <h3 className="keep-up-h">{p.job.schedule === 'daily' ? 'Daily' : 'Weekly'} briefing · {p.job.client}</h3>
          <p className="sub">{p.scheduled ? p.run.sections[0].title : 'From this device'}</p>
          {notice?.id === p.run.id && <p role="status">{notice.text}</p>}
          <div className="row-inline">
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void show(p)}>{busy === p.run.id ? 'Checking…' : 'Show me'}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => dismiss(p)}>OK</button>
          </div>
        </section>
      ))}
    </div>
  );
}
