/* THE PLAN — the job's dated work as a Gantt, on a page of its own.
 *
 * It was the last fold on the job's front page, and the longest thing on it:
 * open, it pushed what needs doing off the screen; shut, it was a line of
 * text under two other folds. Rowland, 5 October: "too much on a screen… this
 * is more about opening doors rather than keeping it linear and simple." So
 * the front page keeps one line about the plan and a door, and this is the
 * room the door opens — the same Gantt (ui/Gantt), the same marks
 * (lib/standing), the same controls and the same PDF button. Nothing was lost
 * in the move; a saved ?view=plan link lands here too.
 *
 * It wears the frame every page wears (ui/Frame): "The plan" is a line in
 * the rail under Work, so this reads as one more page under the job. */
import { PageHeader } from '../ui/parts';
import { useMemo, useRef } from 'react';
import { AccessNote } from '../ui/AccessNote';
import { useJobMoney } from '../lib/useJobMoney';
import { MONEY_WAIT, planClosing, planCounts, planTiles } from '../lib/stageGatePages';
import { LeanClosing, LeanTiles } from '../ui/Lean';
import { Gantt } from '../ui/Gantt';
import { nav } from '../state/useRoute';
import { useProjects } from '../lib/useProjects';
import { usualStages } from '../lib/install';
import { useTesting } from '../lib/useTesting';
import { useStanding } from '../lib/useStanding';
import { usePrograms } from '../lib/usePrograms';
import { useWalkSnags } from '../lib/useWalkSnags';
import { useAccess } from '../cloud/access';
import { planGaps } from '../lib/onTarget';
import { paceOf } from '../lib/pace';
import { todayISO } from '../lib/standing';
import { GATE_PATH, GATE_KEYS } from '../ui/rail';
import { planLine, planPath } from '../tools/criticalpath/plan';

const GATE_WORD: Record<(typeof GATE_KEYS)[number], string> = { install: 'Install', setup: 'Set up', testing: 'Commission', handover: 'Hand over' };

export function PlanScreen({ projectId }: { projectId: string }) {
  /* All the jobs, for each gate's list as the Install grid finds it (lib/install usualStages). */
  const { projects, loading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  /* By stage, the stages run in the order the Install grid runs them. */
  const stages = useMemo(() => (project
    ? { install: usualStages(project, projects, 'install').stages, setup: usualStages(project, projects, 'setup').stages, handover: usualStages(project, projects, 'handover').stages }
    : undefined), [project, projects]);
  const tt = useTesting(projectId);
  const all = useStanding(projectId);
  const progs = usePrograms(projectId);
  /* What the filmed walk found — one lane on the plan. */
  const walk = useWalkSnags(projectId);
  const can = useAccess(projectId);
  /* the job's money — what the slip costs, or what a day late would (lib/useJobMoney) */
  const money = useJobMoney(projectId);
  /* the Gantt prints itself as it is drawn — by machine or by stage — from Report ▾ */
  const printPlan = useRef<(() => Promise<void>) | null>(null);

  if (loading || tt.loading || all.loading || progs.loading) return <div className="wrap pace"><p className="sub">Loading…</p></div>;
  /* A link to a project that has gone is a dead end, not a crash — and it
     says where to go, the way the other pages under a job do. */
  if (!project) {
    return (
      <div className="wrap pace">
        <p className="sub" style={{ marginTop: 24 }}>That project isn’t here any more.</p>
        <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => nav('/room')}>Back to the control room</button>
      </div>
    );
  }

  const today = todayISO();
  const st = all.standing;
  /* THE LEAN PAGE (lib/stageGatePages): the plan's dated marks, as its
     sentence counted them, in tiles; the job's money last */
  const counts = planCounts(st.plan, today);
  const gaps = planGaps(tt.tests, tt.assets);
  /* THE CRITICAL PATH, a branch off the plan (FC-215 part 2): which machine's chain decides the handover, read from the same steps */
  const chain = planPath({ assets: tt.assets, tests: tt.tests, waitsFor: project.gateStages?.waitsFor, today, handoverAt: all.expectedAt ?? all.plannedAt });

  return (
    <div className="wrap pace cm-screen">
      {/* THE PAGE HEADER (docs/STRUCTURE.md §5.4, B3). The plan's counts are its tiles (the lean page, 17 October);
          what is not on it yet stays said here (lib/onTarget planGaps, docs/JOBSTART.md): the plan only draws what
          has a date. Its paper is the project's — the plan in the Reports sheet. */}
      <PageHeader title="Timeline"
        primary={{ label: 'Programs', run: () => nav(`/project/${projectId}/programs`) }}
        papers={st.plan.length > 0 ? [{ label: 'The plan — on one landscape page', for: 'For the team and the client — every machine’s stages against the days, drawn as the screen is', make: async () => { await printPlan.current?.(); } }] : []}>
        {gaps && <p className="cw-handover"><span className="sub">Not on it yet: {gaps}</span></p>}
        <p className="now-doors sub">
          {GATE_KEYS.map(k => (
            <button key={k} type="button" className="cw-link" onClick={() => nav(`/project/${projectId}/${GATE_PATH[k]}`)}>{GATE_WORD[k]} ›</button>
          ))}
        </p>
      </PageHeader>
      <AccessNote can={can} owner={project.lead} />
      {st.plan.length > 0 && <LeanTiles tiles={planTiles(counts, money ?? MONEY_WAIT)} className="sg-tiles" />}
      {chain.ok && (
        <p className="sub cpp-line" data-critical-line>{planLine(chain)}{' '}
          <button type="button" className="cw-link" onClick={() => nav(`/calc/critical-path?project=${projectId}`)}>Critical path ›</button></p>
      )}

      {st.plan.length === 0 ? (
        <p className="sub tw-note">
          Nothing on any list carries a date yet. Book a step, a test, a material or a program with a day and it appears here.
        </p>
      ) : (
        /* A GANTT, NOT A TIMELINE. Rowland: "build a proper Gantt chart view
           with dates across the top, showing easily on a calendar." The days
           are the columns and a bar sits on the days it means. Same marks —
           the control room's drawer and the customer report draw the timeline. */
        <Gantt marks={st.plan} today={today} expectedAt={all.expectedAt} plannedAt={all.plannedAt} projectId={projectId}
          paceAt={paceOf({ tests: tt.tests, assets: tt.assets, today, expectedAt: all.expectedAt, plannedAt: all.plannedAt })?.at}
          name={project.name} tests={tt.tests} items={tt.items} walk={walk ?? undefined} assets={tt.assets} programs={progs.programs}
          dayHours={project.dayHours} stages={stages} printRef={printPlan} />
      )}
      {/* THE CLOSING LINE — the plan in one sentence, the slip in money */}
      <LeanClosing closing={planClosing(counts, money ?? MONEY_WAIT, gaps || undefined)} />
    </div>
  );
}
