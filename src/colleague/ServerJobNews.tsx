/* OVERNIGHT JOBS — what Luna finished on the server (24 November 2026, docs/LUNA-G6-SERVER.md G6 job slice). */
import { useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import {
  fetchOpenServerJobs,
  finishServerJob,
  runDeviceLeg,
  serverJobSaid,
  type ServerJobRow,
} from './serverJobClient';
import type { CapCtx } from '../capabilities/types';

const mergeable = (s: ServerJobRow['status']): boolean => s === 'done' || s === 'stopped' || s === 'failed';

export function ServerJobNews({ conversationId, ctx, run, onMerged }: {
  conversationId?: string;
  ctx: () => CapCtx;
  run: (call: { id: string; name: string; input: unknown }) => Promise<{ id: string; ok: boolean; says: string; data?: unknown; declined?: boolean }>;
  onMerged: (row: ServerJobRow) => Promise<void>;
}) {
  const [rows, setRows] = useState<ServerJobRow[]>([]);
  const [busy, setBusy] = useState('');

  const [problem,setProblem] = useState('');
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let active = true;
    const read = async () => {
      setProblem('');
      const scoped = async () => (await fetchOpenServerJobs()).filter(r=> !conversationId || r.conversation_id === conversationId);
      const current = await scoped();
      if (!active) return;
      setRows(current);
      // Never run a different chat's pending calls in an unfiled or newly opened chat.
      const waiting = current.filter(r=>r.status === 'waiting_device' && r.conversation_id === conversationId);
      for (const row of waiting) {
        if (!active) return;
        await runDeviceLeg(row,ctx(),call=>run(call));
      }
      if (active && waiting.length) {
        const updated = await scoped();
        if (active) setRows(updated);
      }
    };
    void read().catch(()=>{if (active) setProblem('I couldn’t resume the saved job.');});
    return () => { active = false; };
  }, [conversationId,attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- resume only on entering the chat or an explicit retry

  const merge = async (row: ServerJobRow) => {
    setBusy(row.id);
    setProblem('');
    try {
      await onMerged(row);
      await finishServerJob(row);
      setRows(all => all.filter(x => x.id !== row.id));
    } catch {
      setProblem('I couldn’t confirm the result in its original chat. The job is still available.');
    } finally { setBusy(''); }
  };

  const shown = rows.filter(r => (!conversationId || r.conversation_id === conversationId) && r.status !== 'queued' && !r.merged_at);
  if (!shown.length && !problem) return null;

  return (
    <section className="ai-news" aria-label="A job Luna carried on while you were away" data-server-job>
      <p className="ai-news-h"><Icon name="spark" size={14} /><b>Luna carried on while you were away</b></p>
      {problem && <p role="alert">{problem} <button type="button" className="linkish" onClick={()=>retry(n=>n+1)}>Refresh</button></p>}
      <ul className="ai-news-l">
        {shown.map(row => (
          <li key={row.id} className="ai-news-row" data-server-job-row={row.thread_id} data-server-job-status={row.status}>
            <span className="ai-news-w">
              <b>{row.snapshot.job?.goal?.slice(0, 80) || 'Your job'}</b>
              <span className="sub">{serverJobSaid(row).slice(0, 240)}{serverJobSaid(row).length > 240 ? '…' : ''}</span>
            </span>
            {mergeable(row.status) && (
              <span className="ai-news-acts">
                <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void merge(row)} data-server-job-read>
                  {busy === row.id ? 'Putting it in the conversation…' : 'Read it'}
                </button>
                <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => void merge(row)} data-server-job-ok aria-label="OK — put this job away">
                  OK
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
