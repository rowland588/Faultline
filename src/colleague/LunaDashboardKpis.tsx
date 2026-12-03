import { useEffect, useState } from 'react';
import { onDataChange } from '../db';
import { dashboardTimes } from './dashboardTracking';
import { useSession } from '../cloud/session';
import { readProjectDashboard, type DashboardWatch } from './projectDashboardWatch';

export function LunaDashboardKpis({ projectId, watch }: { projectId: string; watch: DashboardWatch }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [reading, setReading] = useState<Awaited<ReturnType<typeof readProjectDashboard>>>();
  const [error, setError] = useState(false);
  const watchKey = JSON.stringify(watch);
  useEffect(() => {
    const baseline: DashboardWatch = JSON.parse(watchKey);
    const inFlight = new Set<string>();
    let closed = false, timer: number | undefined;
    const read = async () => {
      if (closed || inFlight.has(projectId) || document.hidden) return;
      inFlight.add(projectId);
      try {
        const result = await readProjectDashboard({ now: Date.now(), userId }, projectId, baseline);
        if (!closed) { setReading(result); setError(false); }
      } catch { if (!closed) setError(true); }
      finally { inFlight.delete(projectId); }
    };
    const queue = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void read(), 500); };
    void read();
    const off = onDataChange(queue);
    const poll = window.setInterval(queue, 300000);
    document.addEventListener('visibilitychange', queue);
    return () => { closed = true; off(); window.clearTimeout(timer); window.clearInterval(poll); document.removeEventListener('visibilitychange', queue); };
  }, [watchKey, projectId, userId]);
  return <section><h3>{watch.title}</h3>
    {error && <p role="status">{reading ? 'Source unavailable. Showing the last checked figures.' : 'Current source unavailable.'}</p>}
    {reading ? <table><thead><tr><th>Metric</th><th>Baseline</th><th>Latest</th></tr></thead>
      <tbody>{reading.metrics.map((m, i) => <tr key={i}><th scope="row">{m.label}</th><td>{m.baseline}</td><td>{m.latest}</td></tr>)}</tbody></table>
      : !error && <p role="status">Reading linked sources…</p>}
    {reading && <p>{dashboardTimes(reading)}</p>}
  </section>;
}
