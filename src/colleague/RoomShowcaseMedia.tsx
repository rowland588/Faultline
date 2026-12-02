import { useEffect, useState, useRef } from 'react';
import {
  makeShowcaseSop,
  sourceFile,
  trackerHtml,
  validTracker,
  type Kpi,
  type TrackerReadings,
} from './roomShowcase';
import type { RoomDemo } from './roomDemo';

export function DemoFilm({ paused }: { paused: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (paused) player.current?.pause();
    else void player.current?.play().catch(() => {});
  }, [paused]);
  return (
    <video
      ref={player}
      className="room-demo-film"
      controls
      muted
      playsInline
      autoPlay={!paused}
      preload="auto"
      aria-label="OEE in motion, prepared training film"
    >
      <source src="/demo/oee-in-motion.mp4" type="video/mp4" />
      <source src="/demo/oee-in-motion.webm" type="video/webm" />
      <a href="/demo/oee-in-motion.mp4">Open the OEE example film</a>
    </video>
  );
}
export function DemoSop({ session }: { session: string }) {
  const [output, setOutput] = useState<Awaited<ReturnType<typeof makeShowcaseSop>>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void makeShowcaseSop(session)
        .then((r) => {
          if (active) setOutput(r);
        })
        .catch(() => {
          if (active) setError(true);
        });
    }, 900);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [session]);
  return (
    <div className="room-demo-transform">
      <article>
        <b>Sample upload</b>
        <a href={'/demo/' + sourceFile} download>
          {sourceFile}
        </a>
        <p>{output?.source ?? 'Reading the sample document…'}</p>
      </article>
      <article aria-live="polite">
        <b>Standard operating procedure · draft</b>
        {output ? (
          <ol>
            {output.procedure.steps.map((s) => (
              <li key={s.n}>
                {s.text} <small>p. {s.page}</small>
              </li>
            ))}
          </ol>
        ) : (
          <p>{error ? 'The sample could not be opened.' : 'Preparing the steps…'}</p>
        )}
      </article>
    </div>
  );
}
export type TrackerEdit = (metric: Kpi, readings: TrackerReadings) => void;
export function DemoTracker({ demo, onEdit }: { demo: RoomDemo; onEdit: TrackerEdit }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== 'null') return;
      const update = e.data;
      if (
        update?.kind === 'demo-kpi-edit' &&
        (update.metric === 'Downtime' || update.metric === 'Good output') &&
        validTracker(update.series)
      )
        onEdit(update.metric, update.series);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onEdit]);
  return (
    <iframe
      ref={frame}
      title="Working HTML KPI tracker"
      sandbox="allow-scripts"
      srcDoc={trackerHtml(demo.kpi, demo.extraReading)}
    />
  );
}
