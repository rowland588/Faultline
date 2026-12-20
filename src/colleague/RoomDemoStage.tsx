import type { TrackerEdit } from './RoomShowcaseMedia';
import { RoomLessonExample, DemoLossBars } from './RoomLessonExample';
import { roomLessons, lessonAt } from './roomTutorial';
import { useEffect, useRef, useState } from 'react';
import { entries, minutes, period, stamp, type RoomDemo } from './roomDemo';
import { LunaGlobe } from './LunaGlobe';
import { VisualKey } from './work/VisualKey';
import './roomDemo.css';

export function RoomDemoStage({
  demo,
  respond,
  onEdit,
  finish,
  busy,
  voice,
  listen,
  pause,
}: {
  demo: RoomDemo;
  busy: boolean;
  finish: () => void;
  onEdit: TrackerEdit;
  respond: (words: string) => void;
  voice: boolean;
  listen: () => void;
  pause: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState('');
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const lesson = lessonAt(demo.lesson);
  const beats = [
    { id: 'partner', n: '01', label: 'Your partner' },
    { id: 'sources', n: '02', label: 'I take the data' },
    { id: 'losses', n: '03', label: 'I work it' },
    { id: 'projects', n: '04', label: 'I plan the action' },
    { id: 'tracker', n: '05', label: 'I build the HTML' },
    { id: 'sop', n: '06', label: 'I write the training' },
    { id: 'handover', n: '07', label: 'I brief the room' },
  ];
  return (
    <dialog
      ref={dialog}
      className="room-demo"
      aria-label="Luna live demo"
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
    >
      <div className="room-demo-frame">
        <header>
          <LunaGlobe className="room-demo-globe is-alive" size="stage" />
          <div className="room-demo-live">
            <span>Live · packing line · prepared</span>
          </div>
          <button onClick={finish}>Finish demo</button>
        </header>
        <ol className="room-demo-rail" aria-label="The story">
          {beats.map((beat) => (
            <li key={beat.id} className={demo.view === 'tutorial' && lesson.id === beat.id ? 'is-now' : undefined}>
              <b>{beat.n}</b>
              {beat.label}
            </li>
          ))}
        </ol>
        <main className="room-demo-stage">
          <div className="room-demo-say">
            <p>{demo.view === 'tutorial' ? `${demo.lesson + 1} of ${roomLessons.length}`
              : (demo.view === 'film' || demo.view === 'handover' || (demo.view === 'analysis' && demo.analysis?.page)) ? 'Fictional room example' : period}</p>
            <h1>
              {demo.view === 'tutorial'
                ? lesson.title
                : demo.view === 'analysis'
                  ? demo.analysis?.question
                  : demo.view === 'overview'
                    ? 'Where did we lose time?'
                    : (demo.view === 'handover' || demo.view === 'film')
                      ? (demo.artifactTitle ?? 'Shift handover')
                      : demo.view === 'record'
                        ? demo.selected + ' · stop log'
                        : demo.selected + ' in detail'}
            </h1>
            <p className="room-demo-caption" aria-live="polite">
              {busy ? 'Checking the demo records…' : demo.words}
            </p>
          </div>
          <section className="room-demo-screen" key={demo.view + ':' + demo.lesson + ':' + demo.selected} aria-label={demo.view === 'tutorial' ? lesson.shows : 'The view'}>
            <div className="room-demo-screen-bar"><span>Screen</span></div>
            <div className="room-demo-view">
            {demo.view === 'tutorial' && <p className="room-demo-view-k">{lesson.shows}</p>}
            {demo.view === 'tutorial' ? (
              <RoomLessonExample demo={demo} respond={respond} onEdit={onEdit} />
            ) : demo.view === 'analysis' && demo.analysis?.page ? (
              <VisualKey page={demo.analysis.page} />
            ) : demo.view === 'analysis' ? (
              <div className="room-demo-events">
                {demo.analysis?.rows.map((r) => (
                  <article key={r.label}>
                    <strong>{r.value}</strong>
                    <span>{r.label}</span>
                  </article>
                ))}
              </div>
            ) : demo.view === 'overview' ? (
              <DemoLossBars respond={respond} />
            ) : demo.view === 'handover' || demo.view === 'film' ? (
              <>
                <p className="room-demo-view-k">Saved in Artifacts</p>
                <iframe sandbox={demo.interactiveArtifact ? 'allow-scripts' : 'allow-same-origin'}
                  title={demo.artifactTitle ?? 'Saved demo handover'} srcDoc={demo.artifact} />
              </>
            ) : (
              <div className="room-demo-events">
                {entries(demo.selected).map((r) => (
                  <article key={r.id}>
                    <strong>{minutes(r)} min</strong>
                    <span>
                      {r.asset} · {stamp(r)} UTC
                    </span>
                    {demo.view === 'record' && (
                      <small>
                        Stop record {r.id} · {r.category}
                      </small>
                    )}
                  </article>
                ))}
              </div>
            )}
            </div>
          </section>
        </main>
        <nav aria-label="Demo examples" className="room-demo-tour-nav">
          <label>
            Show{' '}
            <select
              aria-label="Choose tutorial chapter"
              value={demo.lesson}
              onChange={(e) => respond('Jump to ' + roomLessons[Number(e.target.value)].id)}
            >
              {roomLessons.map((l, i) => (
                <option key={l.id} value={i}>
                  {i + 1}. {l.title}
                </option>
              ))}
            </select>
          </label>
          {demo.playing && <button onClick={() => respond('Pause the tutorial')}>Pause demo</button>}
          <button onClick={() => respond('Next')}>
            {demo.lesson === roomLessons.length - 1 && demo.outcomeFollowup ? 'Open Q&A' : 'Next'}
          </button>
        </nav>
        <footer>
          <button onClick={voice ? pause : listen}>{voice ? 'Pause voice' : 'Talk to Luna'}</button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) {
                respond(question);
                setQuestion('');
              }
            }}
          >
            <input
              aria-label="Ask the demo line"
              placeholder="Ask the demo line…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" disabled={busy || !question.trim()}>
              Send
            </button>
          </form>
        </footer>
      </div>
    </dialog>
  );
}
