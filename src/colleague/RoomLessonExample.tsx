import { DemoFilm, DemoSop, DemoTracker, type TrackerEdit } from './RoomShowcaseMedia';
import { demoStops, entries, minutes, ranked, stamp, type RoomDemo } from './roomDemo';
import { lessonAt } from './roomTutorial';
import { libraryDocument, writingRequest } from './knowledgeDocuments';

function Bars({
  rows,
  onPick,
}: {
  rows: { key: string; label: string; value: string; share: number }[];
  onPick?: (key: string) => void;
}) {
  const max = Math.max(...rows.map((r) => r.share), 1);
  return (
    <div className="room-demo-bars">
      {rows.map((r) => {
        const inner = (
          <>
            <span>{r.label}</span>
            <i style={{ width: (r.share / max) * 100 + '%' }} />
            <b>{r.value}</b>
          </>
        );
        return onPick ? (
          <button key={r.key} type="button" onClick={() => onPick(r.key)}>
            {inner}
          </button>
        ) : (
          <div key={r.key} className="room-demo-bar">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

function StopTable({ rows }: { rows: typeof demoStops }) {
  return (
    <table className="room-demo-log">
      <thead>
        <tr>
          <th>When</th>
          <th>Machine</th>
          <th>Loss</th>
          <th>Min</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{stamp(r)}</td>
            <td>{r.asset}</td>
            <td>{r.category}</td>
            <td>{minutes(r)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RoomLessonExample({
  demo,
  respond,
  onEdit,
}: {
  demo: RoomDemo;
  respond: (s: string) => void;
  onEdit: TrackerEdit;
}) {
  const lesson = lessonAt(demo.lesson);
  const lead = entries(demo.selected)[0];
  const group = ranked.rows.find((r) => r.category === demo.selected) ?? ranked.rows[0];
  if (lesson.id === 'video')
    return <DemoFilm paused={demo.words.startsWith('Paused.')} onEnded={() => { if (demo.playing) respond('Next'); }} />;
  if (lesson.id === 'sop') return <DemoSop session={demo.session} />;
  if (lesson.id === 'tracker') return <DemoTracker demo={demo} onEdit={onEdit} />;
  if (lesson.id === 'losses') return <DemoLossBars respond={respond} />;
  if (lesson.id === 'sources') return <StopTable rows={[...demoStops]} />;
  if (lesson.id === 'evidence') return <StopTable rows={entries(demo.selected)} />;
  if (lesson.id === 'tools') {
    const machines = [
      { name: 'Filler', rate: 3600 / 4 },
      { name: 'Bagger', rate: 3600 / 6 },
      { name: 'Labeller', rate: 3600 / 5 },
    ];
    return (
      <>
        <Bars
          rows={machines.map((m) => ({
            key: m.name,
            label: m.name,
            value: m.rate + '/h',
            share: m.rate,
          }))}
        />
        <p className="room-demo-note">Same pack on each machine. Look for a queue in front of the slowest, then test whether relieving it raises good output from the whole line.</p>
      </>
    );
  }
  if (lesson.id === 'training') {
    const request = writingRequest(lesson.example);
    const document = request && libraryDocument(request);
    const section = document?.sections[0];
    return (
      <article className="room-demo-slide">
        <p>Lesson · not this factory</p>
        <h2>{section?.heading ?? 'Theory of constraints'}</h2>
        <p>{section?.text?.split(/(?<=[.!?])\s/).slice(0, 2).join(' ')}</p>
      </article>
    );
  }
  if (lesson.id === 'handover') {
    return (
      <article className="room-demo-brief">
        <p>For the next shift</p>
        <h2>{group.category} · {group.mins} minutes</h2>
        <DemoLossBars respond={respond} />
        <p className="room-demo-note">Records {entries(demo.selected).map((r) => r.id).join(' and ')}. Next check: observe the next stop at the {lead.asset.toLowerCase()} and record the conditions.</p>
      </article>
    );
  }
  if (lesson.id === 'projects') {
    return (
      <article className="room-demo-project">
        <p>Line recovery · Loss Engine</p>
        <h2>{group.category} on the {lead.asset}</h2>
        <ol>
          <li><b>Finding</b> {group.mins} measured minutes. Where the time sits.</li>
          <li><b>Action</b> Observe the next stop at the {lead.asset.toLowerCase()}.</li>
          <li><b>Check</b> Compare the next week on the same basis.</li>
        </ol>
      </article>
    );
  }
  return (
    <article className="room-demo-project">
      <p>Follow-up rule</p>
      <h2>{group.category} minutes, each week</h2>
      <ol>
        <li><b>Source</b> The packing stop log.</li>
        <li><b>Baseline</b> {group.mins} minutes, this demo week.</li>
        <li><b>On the next reading</b> Compare it with that baseline. Do not treat a movement as a cause.</li>
      </ol>
    </article>
  );
}

export function DemoLossBars({ respond }: { respond: (s: string) => void }) {
  return (
    <Bars
      rows={ranked.rows.map((r) => ({
        key: r.category,
        label: r.category,
        value: r.mins + ' min',
        share: r.mins,
      }))}
      onPick={respond}
    />
  );
}
