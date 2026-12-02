import { RoomLessonExample } from './RoomLessonExample';
import { roomLessons, lessonAt } from './roomTutorial';
import { useEffect, useRef, useState } from 'react';
import { entries, minutes, period, ranked, stamp, type RoomDemo } from './roomDemo';
import { LunaGlobe } from './LunaGlobe';
import './roomDemo.css';

export function RoomDemoStage({
  demo,
  respond,
  finish,
  busy,
  voice,
  listen,
  pause,
}: {
  demo: RoomDemo;
  busy: boolean;
  finish: () => void;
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
          <LunaGlobe className="room-demo-globe" />
          <strong>Luna</strong>
          <span>Demo data · Packing line</span>
          <button onClick={finish}>Finish demo</button>
        </header>
        <main>
          <p>{period}</p>
          <h1>
            {demo.view === 'tutorial'
              ? lesson.title
              : demo.view === 'analysis'
                ? demo.analysis?.question
                : demo.view === 'overview'
                  ? 'Where did we lose time?'
                  : demo.view === 'handover'
                    ? 'Shift handover'
                    : demo.view === 'record'
                      ? demo.selected + ' · stop log'
                      : demo.selected + ' in detail'}
          </h1>
          {demo.view === 'tutorial' ? (
            <>
              <blockquote>“{lesson.example}”</blockquote>
              <RoomLessonExample demo={demo} respond={respond} />
            </>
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
            <div className="room-demo-bars">
              {ranked.rows.map((r) => (
                <button key={r.category} onClick={() => respond(r.category)}>
                  <span>{r.category}</span>
                  <i style={{ width: (r.mins / ranked.rows[0].mins) * 100 + '%' }} />
                  <b>{r.mins} min</b>
                </button>
              ))}
            </div>
          ) : demo.view === 'handover' ? (
            <>
              <p>Saved in Artifacts</p>
              <iframe sandbox="allow-same-origin" title="Saved demo handover" srcDoc={demo.artifact} />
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
          <p className="room-demo-caption" aria-live="polite">
            {busy ? 'Checking the demo records…' : demo.words}
          </p>
        </main>
        <nav aria-label="Tutorial chapters" className="room-demo-tour-nav">
          <label>
            Chapter{' '}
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
          {demo.playing && <button onClick={() => respond('Pause the tutorial')}>Pause tour</button>}
          <button onClick={() => respond('Next')}>
            {demo.lesson === roomLessons.length - 1 ? 'Open Q&A' : 'Next'}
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
