import { useEffect, useMemo, useState } from 'react';
import { listAllStudies, onDataChange } from '../db';
import type { ToolStudy } from '../lib/study';
import { useClientScope, type ClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { customerOfChat, customerOfFolder, folderIdOf, isLunaFolder } from '../colleague/lunaFolder';
import { outputsOfConversation } from '../capabilities/data';
import { conversationTitle, factsOfConversation, isConversation } from '../colleague/conversation';
import { downloadableArtifact, standingArtifacts, type StandingArtifact } from '../colleague/htmlArtifacts';
import { handOver, reportForHandover } from '../colleague/handOver';
import { deliverBlob } from '../lib/savePdf';
import { niceDay, todayISO } from '../lib/weeks';
import { nav } from '../state/useRoute';
import { PageHeader } from '../ui/parts';

interface ReportRow { id: string; reportId: string; chat: string; title: string; count: number; at: number; customer: string }

function reportShelf(studies: ToolStudy[], artifacts: StandingArtifact[], scope: ClientScope) {
  const byId = new Map(studies.map(s => [s.id, s]));
  const archived = new Set(scope.archived.map(c => customerKey(c.name)));
  const folderCustomer = (id?: string) => {
    const folder = id && byId.get(id);
    return folder && isLunaFolder(folder) ? customerOfFolder(folder) : '';
  };
  const owner = (s?: ToolStudy) => s
    ? customerOfChat(s, scope.lineClient) || folderCustomer(folderIdOf(s)) || scope.whose(s)
    : '';
  const visible = (customer: string) => !archived.has(customerKey(customer))
    && (customer ? !scope.client || customerKey(customer) === customerKey(scope.client) : !scope.filtering);
  const rows: ReportRow[] = [];
  for (const s of studies) {
    if (s.deletedAt || !isConversation(s)) continue;
    const customer = owner(s);
    if (!visible(customer)) continue;
    const reports = outputsOfConversation(s).reports;
    const last = reportForHandover(s, reports);
    if (!last) continue;
    rows.push({ id: s.id, reportId: last.id, chat: conversationTitle(factsOfConversation(s), s.name), title: last.title, count: reports.length, at: last.updated, customer });
  }
  const arts = artifacts.flatMap(a => {
    const customer = a.client || folderCustomer(a.folderId) || owner(byId.get(a.conversationId));
    return visible(customer) ? [{ ...a, customer }] : [];
  });
  return { rows: rows.sort((a, b) => b.at - a.at), arts };
}

const made = (at: number) => niceDay(todayISO(new Date(at)));

export function LunaReportsScreen() {
  const scope = useClientScope();
  const [snapshot, setSnapshot] = useState<{ studies: ToolStudy[]; artifacts: StandingArtifact[] }>();
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<{ id: string; words: string } | null>(null);
  useEffect(() => {
    let generation = 0;
    const load = async () => {
      const requested = ++generation;
      const studies = await listAllStudies();
      const artifacts = await standingArtifacts(studies);
      if (requested === generation) setSnapshot({ studies, artifacts });
    };
    void load();
    const off = onDataChange(() => void load());
    return () => { generation++; off(); };
  }, []);
  const { rows, arts } = useMemo(() => scope.ready && snapshot
    ? reportShelf(snapshot.studies, snapshot.artifacts, scope) : { rows: null, arts: [] }, [snapshot, scope]);

  const hand = async (r: ReportRow, format: 'pdf' | 'docx') => {
    setBusy(r.id + format);
    try {
      const turn = await handOver(r.id, format, Date.now());
      setSaid({ id: r.id, words: turn?.words ?? 'There is no report in this conversation to hand over yet.' });
    } catch (e) {
      setSaid({ id: r.id, words: `The file could not be made: ${e instanceof Error ? e.message : 'something went wrong'}.` });
    } finally { setBusy(''); }
  };
  const download = async (a: StandingArtifact) => {
    void deliverBlob(await downloadableArtifact(a, a.conversationId), `${a.title.replace(/[^a-z0-9 -]+/gi, '').trim() || 'Luna artifact'}.html`, { keep: false });
  };

  return (
    <div className="page lr" data-luna-reports>
      <PageHeader
        eyebrow="LUNA"
        title="Reports"
        says={scope.filtering ? `Reports for ${scope.client}. Open a report or hand it over as a PDF or Word file.` : 'Open a report or hand it over as a PDF or Word file.'}
        back={{ label: 'Luna', to: '/ai' }}
      />
      <section className="lr-sec" aria-label="Reports">
        <h2 className="lr-h">Reports</h2>
        {rows === null ? <p className="sub">Loading your reports…</p>
          : rows.length === 0 ? <p className="sub" data-luna-reports-none>No reports yet. Ask Luna for a report at the end of a walk or a conversation.</p>
          : (
            <ul className="lr-list">
              {rows.map(r => (
                <li key={r.id} className="lr-row" data-luna-report={r.id}>
                  <div className="lr-w">
                    <b>{r.title}</b>
                    <span className="sub">{scope.all && `${r.customer || 'Unfiled'} · `}{r.chat !== r.title ? `${r.chat} · ` : ''}{made(r.at)}{r.count > 1 ? ` · ${r.count} reports` : ''}</span>
                    {said?.id === r.id && <span className="sub lr-said" role="status">{said.words}</span>}
                  </div>
                  <span className="lr-acts">
                    <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void hand(r, 'pdf')} aria-label={`Hand over “${r.title}” as a PDF`} data-luna-report-hand>{busy === r.id + 'pdf' ? 'Making…' : 'Hand over'}</button>
                    <button type="button" className="btn" disabled={!!busy} onClick={() => void hand(r, 'docx')} aria-label={`“${r.title}” as a Word file`}>{busy === r.id + 'docx' ? 'Making…' : 'Word'}</button>
                    <button type="button" className="btn" onClick={() => nav(`/ai?c=${encodeURIComponent(r.id)}&work=convreport:${encodeURIComponent(r.reportId)}`)} aria-label={`Open “${r.title}”`} data-luna-report-open>Open</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
      </section>
      {arts.length > 0 && (
        <section className="lr-sec" aria-label="Saved pages">
          <h2 className="lr-h">Saved pages</h2>
          <ul className="lr-list">
            {arts.map(a => (
              <li key={`${a.conversationId}:${a.id}`} className="lr-row" data-luna-artifact={a.id}>
                <div className="lr-w"><b>{a.title}</b><span className="sub">{scope.all && `${a.customer || 'Unfiled'} · `}Made {made(a.at)}</span></div>
                <span className="lr-acts">
                  <button type="button" className="btn" onClick={() => nav(`/ai?c=${encodeURIComponent(a.conversationId)}&work=${encodeURIComponent('artifact:' + a.id)}`)} aria-label={`Open “${a.title}”`}>Open</button>
                  <button type="button" className="btn" onClick={() => void download(a)} aria-label={`Download “${a.title}”`}>Download</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
