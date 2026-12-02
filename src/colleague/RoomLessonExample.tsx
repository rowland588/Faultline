import { DemoFilm, DemoSop, DemoTracker, type TrackerEdit } from './RoomShowcaseMedia';
import { demoStops, entries, minutes, ranked, type RoomDemo } from './roomDemo';
import { lessonAt } from './roomTutorial';
import { libraryDocument, writingRequest } from './knowledgeDocuments';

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
  if (lesson.id === 'video') return <DemoFilm paused={demo.words.startsWith('Paused.')} onEnded={() => { if (demo.playing) respond('Next'); }} />;
  if (lesson.id === 'sop') return <DemoSop session={demo.session} />;
  if (lesson.id === 'tracker') return <DemoTracker demo={demo} onEdit={onEdit} />;
  if (lesson.id === 'losses') return <DemoLossBars respond={respond} />;
  let items: [string, string][];
  switch (lesson.id) {
    case 'sources':
      items = [
        ['Packing stop log', demoStops.length + ' recorded stops'],
        ['Fields Luna can use', 'Day · machine · loss · minutes'],
        [
          'First record',
          demoStops[0].asset + ' · ' + demoStops[0].category + ' · ' + minutes(demoStops[0]) + ' min',
        ],
      ];
      break;
    case 'evidence':
      items = entries(demo.selected).map((r) => [
        r.id + ' · ' + r.asset,
        minutes(r) + ' min · ' + r.category,
      ]);
      break;
    case 'projects':
      items = [
        ['Loss Engine', group.category + ' · ' + group.mins + ' measured minutes'],
        ['Proposed action', 'Observe the next stop at the ' + lead.asset.toLowerCase()],
        ['Review', 'Compare the next week on the same basis'],
      ];
      break;
    case 'tools': {
      const machines = [
        { name: 'Filler', cycle: 4 },
        { name: 'Bagger', cycle: 6 },
        { name: 'Labeller', cycle: 5 },
      ];
      items = machines.map((m) => [
        m.name,
        m.cycle + ' seconds per pack → ' + 3600 / m.cycle + ' packs/hour',
      ]);
      items.push(['Check on the floor', 'Observe the queue, starvation and blocking over a representative run.'],
        ['Test the constraint', 'Relieve the suspected constraint and compare good end-of-line packs per running hour for the same product.']);
      break;
    }
    case 'training': {
      const request = writingRequest(lesson.example);
      const document = request && libraryDocument(request);
      items = (document?.sections ?? [])
        .slice(0, 3)
        .map((section) => [section.heading, section.text?.split(/(?<=[.!?])\s/)[0] ?? '']);
      break;
    }
    case 'handover':
      items = [
        ['Finding', group.category + ' · ' + group.mins + ' minutes'],
        [
          'Evidence',
          entries(demo.selected)
            .map((r) => r.id)
            .join(' and '),
        ],
        ['Next shift', 'Observe the next stop and record the conditions'],
      ];
      break;
    case 'followup':
      items = [
        ['Source', 'Packing stop log'],
        ['Watch', 'Recorded ' + group.category.toLowerCase() + ' minutes per week'],
        ['On refresh', 'Compare the latest week with ' + group.mins + ' baseline minutes'],
      ];
      break;
  }
  return (
    <div className="room-demo-events">
      {items.map(([name, value]) => (
        <article key={name}>
          <b>{name}</b>
          <span>{value}</span>
        </article>
      ))}
    </div>
  );
}

export function DemoLossBars({ respond }: { respond: (s: string) => void }) {
  return (
    <div className="room-demo-bars">
      {ranked.rows.map((r) => (
        <button key={r.category} onClick={() => respond(r.category)}>
          <span>{r.category}</span>
          <i style={{ width: (r.mins / ranked.rows[0].mins) * 100 + '%' }} />
          <b>{r.mins} min</b>
        </button>
      ))}
    </div>
  );
}
