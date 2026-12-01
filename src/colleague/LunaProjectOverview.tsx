import { useState } from 'react';
import { patchStudy } from '../db';
import { useProjects } from '../lib/useProjects';
import { useClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import type { ToolStudy } from '../lib/study';
import { useMethodReport } from '../project/method/reportData';
import { customerOfFolder, type LunaFolderFacts } from './lunaFolder';

function ProjectFindings({ id }: { id: string }) {
  const [retry, setRetry] = useState(0);
  const data = useMethodReport(id, retry);
  if (data === undefined) return <p role="status">Reading project evidence…</p>;
  if (data instanceof Error) return <button type="button" onClick={() => setRetry(n => n + 1)}>Retry project overview</button>;
  const href = '#/project/' + encodeURIComponent(id);
  return <section aria-label="Project dashboard">
    <a href={href}>{data?.projectName ?? 'Open Faultline project'}</a>
    {data && <>
      <p>{data.report.dash.says}</p>
      {data.report.dash.findings.length ? <ul>{data.report.dash.findings.map(f =>
        <li key={f.id}><a href={'#' + f.href}>{f.title}</a><p>{f.says}</p></li>)}</ul> : <p>Project tool findings appear here when recorded.</p>}
      <a href={href + '/method-report'}>Open customer report</a>
    </>}
  </section>;
}

export function LunaProjectOverview({ folder }: { folder: ToolStudy }) {
  const { projects } = useProjects();
  const scope = useClientScope();
  const customer = customerKey(customerOfFolder(folder));
  const available = projects.filter(p => scope.ready && scope.project(p.id) &&
    (!customer || (scope.projectClients(p.id).length > 0 && scope.projectClients(p.id).every(c => customerKey(c) === customer))));
  const id = (folder.facts as LunaFolderFacts).faultlineProjectId;
  const [error, setError] = useState('');
  const bind = async (value: string) => {
    setError('');
    try {
      await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, faultlineProjectId: value || undefined } }));
    } catch { setError('Could not save the project link. Try again.'); }
  };
  return <section className="ai-drawer-sec">
    {id && available.some(p => p.id === id) && <ProjectFindings id={id} />}
    <details><summary>{id ? 'Project link' : 'Link Faultline project'}</summary>
      <label>Faultline project <select value={id ?? ''} onChange={e => void bind(e.target.value)}>
        <option value="">Unlinked</option>{id && !available.some(p => p.id === id) && <option value={id}>Unavailable project</option>}
        {available.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
    </details>
    {error && <p role="alert">{error}</p>}
  </section>;
}
