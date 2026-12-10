/* REPORTS (10 December 2026, the UI review #10 — the reports Luna made were only in the drawer's Artifacts fold).
 * One page: every conversation or walk with a report, each with Open and Hand over (the same colleague/handOver the conversation's
 * button calls — the report's rendering is not touched here), then every saved artifact with Open and Download. Read from the
 * device; nothing here asks Luna's AI. */
import { useCallback, useEffect, useState } from 'react';
import { listAllStudies, onDataChange } from '../db';
import type { ToolStudy } from '../lib/study';
import { outputsOfConversation } from '../capabilities/data';
import { conversationTitle, factsOfConversation, isConversation } from '../colleague/conversation';
import { downloadableArtifact, standingArtifacts, type StandingArtifact } from '../colleague/htmlArtifacts';
import { handOver } from '../colleague/handOver';
import { deliverBlob } from '../lib/savePdf';
import { niceDay, todayISO } from '../lib/weeks';
import { nav } from '../state/useRoute';
import { PageHeader } from '../ui/parts';

interface ReportRow { id: string; chat: string; title: string; count: number; at: number }

function reportRows(all: ToolStudy[]): ReportRow[] {
  const rows: ReportRow[] = [];
  for (const s of all) {
    if (s.deletedAt || !isConversation(s)) continue;
    const reports = outputsOfConversation(s).reports;
    if (!reports.length) continue;
    const last = reports.reduce((a, b) => (b.updated > a.updated ? b : a));
    rows.push({ id: s.id, chat: conversationTitle(factsOfConversation(s), s.name), title: last.title, count: reports.length, at: last.updated });
  }
  return rows.sort((a, b) => b.at - a.at);
}

const made = (at: number) => niceDay(todayISO(new Date(at)));

export function LunaReportsScreen() {
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [arts, setArts] = useState<StandingArtifact[]>([]);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<{ id: string; words: string } | null>(null);
  const load = useCallback(async () => {
    const [all, standing] = await Promise.all([listAllStudies(), standingArtifacts()]);
    setRows(reportRows(all));
    setArts(standing);
  }, []);
  useEffect(() => { void load(); return onDataChange(() => void load()); }, [load]);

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
        says="Every report Luna has made with you, the newest first. Open one to read or change it, or hand it over as a PDF or Word file."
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
                    <span className="sub">{r.chat !== r.title ? `${r.chat} · ` : ''}{made(r.at)}{r.count > 1 ? ` · ${r.count} reports` : ''}</span>
                    {said?.id === r.id && <span className="sub lr-said" role="status">{said.words}</span>}
                  </div>
                  <span className="lr-acts">
                    <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void hand(r, 'pdf')} aria-label={`Hand over “${r.title}” as a PDF`} data-luna-report-hand>{busy === r.id + 'pdf' ? 'Making…' : 'Hand over'}</button>
                    <button type="button" className="btn" disabled={!!busy} onClick={() => void hand(r, 'docx')} aria-label={`“${r.title}” as a Word file`}>{busy === r.id + 'docx' ? 'Making…' : 'Word'}</button>
                    <button type="button" className="btn" onClick={() => nav(`/ai?c=${encodeURIComponent(r.id)}`)} aria-label={`Open “${r.title}”`} data-luna-report-open>Open</button>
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
                <div className="lr-w"><b>{a.title}</b><span className="sub">Made {made(a.at)}</span></div>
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
