import {StrategyExample} from './work/StrategyMap';
import { wasteBrief, wasteColumns } from './wasteStudy';
import { briefingQuestion } from '../lib/data/mediaEdition';
import { useEffect, useState, useRef } from 'react';
import {
  handoverBoard,
  makeShowcaseSop,
  sourceFile,
  trackerHtml,
  trackerSeries,
  type Kpi,
  type TrackerReadings,
} from './roomShowcase';
import type { RoomDemo } from './roomDemo';

export function DemoFilm({ paused, onEnded }: { paused: boolean; onEnded: () => void }) {
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = player.current;
    if (!el) return;
    if (paused) { el.pause(); return; }
    let current = true;
    void el.play().catch((error: DOMException) => {
      if (!current || error.name !== 'NotAllowedError') return;
      el.muted = true;
      if (el.textTracks[0]) el.textTracks[0].mode = 'showing';
      void el.play().catch(() => {});
    });
    return () => { current = false; };
  }, [paused]);
  return (
    <video
      ref={player}
      className="room-demo-film"
      controls
      onEnded={onEnded}
      playsInline
      preload="auto"
      aria-label="OEE in motion, prepared training film"
    >
      <source src="/demo/oee-in-motion.mp4" type="video/mp4" />
      <source src="/demo/oee-in-motion.webm" type="video/webm" />
      <track kind="captions" src="/demo/oee-in-motion.vtt" srcLang="en" label="English" />
      <a href="/demo/oee-in-motion.mp4">Open the OEE example film</a>
    </video>
  );
}
function SampleStudy() {
  const [corrected, setCorrected] = useState(false);
  const brief = 'Start at 1000. Record bread and dough waste in lb. Sample every 15 minutes.';
  const change = ' Actually use 1200 instead.';
  const study = wasteBrief(brief + (corrected ? change : ''));
  if (!study) return null;
  return <details>
    <summary>Try a trial sheet</summary>
    <p>{brief}{corrected && change}</p>
    <button type="button" className="linkish" onClick={() => setCorrected(!corrected)}>
      {corrected ? 'Undo correction' : 'Change starting speed to 1200'}
    </button>
    <p aria-live="polite">Set speed {study.start} · Every {study.intervalMinutes} min · {wasteColumns(study).slice(5).join(' · ')}</p>
  </details>;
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
          <>
            <ol>
              {output.procedure.steps.map((s) => (
                <li key={s.n}>
                  {s.text} <small>p. {s.page}</small>
                </li>
              ))}
            </ol>
            <details>
              <summary>Team briefing</summary>
              <p>{briefingQuestion}</p>
            </details>
            <SampleStudy />
            <details>
              <summary>From a problem to a wider plan</summary>
              <StrategyExample/>
              <p>Start with the sealing fault. In the Strategy map choose Add above, then create a wider reliability tree. Link the fault to its condition. Open the connected tree and zoom out to the same branch. Choose which trees and evidence the room can see.</p>
            </details>
            <details>
              <summary>Machine labels · floor example</summary>
              <p>In Tools, choose Machine labels and pick the machine. Attach the approved instruction and training video. Scan the same code after a revision.</p>
              <a href={'/demo/' + sourceFile}>Open sample document</a>
              <a href="/demo/oee-in-motion.mp4">Open sample training video</a>
            </details>
          </>
        ) : (
          <p>{error ? 'The sample could not be opened.' : 'Preparing the steps…'}</p>
        )}
      </article>
    </div>
  );
}
export type TrackerEdit = (metric: Kpi, readings: TrackerReadings) => void;
export function DemoTracker({ demo, onEdit }: { demo: RoomDemo; onEdit: TrackerEdit }) {
  const metric = demo.editedMetric ?? demo.kpi;
  const readings = demo.readings ?? {
    Downtime: trackerSeries('Downtime', demo.extraReading && metric === 'Downtime'),
    'Good output': trackerSeries('Good output', demo.extraReading && metric === 'Good output'),
  };
  const [open,setOpen]=useState(false);
  const [html,setHtml]=useState('');
  const sample=JSON.stringify(readings);
  useEffect(()=>{
    if (!open) return;
    let active=true;
    void handoverBoard(JSON.parse(sample)).then(doc=>{if(active) setHtml(doc);}).catch(()=>{if(active) setHtml('');});
    return ()=>{active=false;};
  },[open,sample]);
  return <><KpiTracker metric={metric} readings={readings} onEdit={onEdit} />
    <details onToggle={event=>setOpen(event.currentTarget.open)}>
      <summary>Explore the shift handover dashboard</summary>
      {open && html && <iframe allowFullScreen title="Sample shift handover dashboard" sandbox="allow-same-origin" style={{width:'100%',height:'62vh',border:0}} srcDoc={html}/>}
    </details></>;
}
export function KpiTracker({
  metric,
  readings,
  onEdit,
}: {
  metric: Kpi;
  readings: TrackerReadings;
  onEdit: TrackerEdit;
}) {
  const [value, setValue] = useState('');
  return (
    <div className="room-kpi-tracker">
      <iframe
        title="Working HTML KPI tracker"
        sandbox="allow-same-origin"
        srcDoc={trackerHtml(metric, false, readings, true)}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(value);
          if (
            !value.trim() ||
            !Number.isFinite(n) ||
            n < 0 ||
            (metric === 'Good output' && n > 100) ||
            readings[metric].length >= 1000
          )
            return;
          onEdit(metric, { ...readings, [metric]: [...readings[metric], n] });
          setValue('');
        }}
      >
        <label>
          Measure{' '}
          <select
            value={metric}
            onChange={(e) => onEdit(e.target.value === 'Downtime' ? 'Downtime' : 'Good output', readings)}
          >
            <option>Downtime</option>
            <option>Good output</option>
          </select>
        </label>
        <label>
          New weekly reading{' '}
          <input
            type="number"
            min="0"
            max={metric === 'Good output' ? 100 : undefined}
            step="any"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button type="submit">Add reading</button>
      </form>
    </div>
  );
}
