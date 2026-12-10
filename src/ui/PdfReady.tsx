/* THE DOCUMENT JUST MADE — read it, then send it.
 *
 * Rowland, 5 October: "I press PDF, it says making it, then it gives me the
 * option to send via email, but it never downloads to my device. I want an
 * actual download so I can view it before I send it."
 *
 * Every PDF the app makes is downloaded (lib/savePdf deliverBlob), and this
 * bar stays up until it is closed: Open shows the file — the browser's own
 * viewer, where it can also be saved — and Send is the share sheet, as a tap
 * of its own once it has been read. One bar for the whole app, as Undo is,
 * because the screen that made it may not be the screen you are on. */
import { useEffect, useState } from 'react';
import { canSend, dropReady, onReady, readyNow, sendReady, type Ready } from '../lib/savePdf';
import { Icon } from './Icon';
import { handChecksFor, onHandChecks } from '../lib/handChecks';
import { CheckBeforeSending } from './CheckBeforeSending';

/** How long the bar for a file just made outlives a change of page. */
const STALE_MS = 5 * 60_000;

export function PdfReadyHost() {
  const [r, setR] = useState<Ready | null>(readyNow());
  const [note, setNote] = useState<string | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => onReady(() => { setR(readyNow()); setNote(null); }), []);
  useEffect(() => onHandChecks(() => setTick(t => t + 1)), []);
  /* NOT FOR EVER. It stays up while it is new — the screen that made it may
     not be the screen you are on — but a bar from a paper made long ago was
     still riding over every page (walkthrough, 25 October: a factory report's
     bar over a problem's form, half an hour on). Moving page once it is
     STALE_MS old puts it away; the file is in the downloads all the same. */
  useEffect(() => {
    const on = () => { const now = readyNow(); if (now && Date.now() - now.at > STALE_MS) dropReady(); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  if (!r) return null;
  const isPdf = r.file.type === 'application/pdf';
  const checks = handChecksFor(r.filename);
  return (
    <div className="pdfr" role="status" aria-live="polite">
      {checks && <CheckBeforeSending issues={checks} />}
      <span className="pdfr-m">
        <b>{r.filename}</b>
        <span className="sub">{note ?? (r.saved ? 'Download started.' : 'Your file is ready.')}</span>
      </span>
      <span className="pdfr-acts">
        {/* A real link, so the tap itself opens it — no pop-up to be blocked. */}
        {isPdf && <a className="btn pdfr-btn" href={r.url} target="_blank" rel="noopener">Open</a>}
        {canSend(r.file) && (
          <button className="btn btn-primary pdfr-btn" onClick={() => void sendReady(r).then(h => {
            if (h === 'sent') setNote('Sent.');
            else if (h === 'failed') setNote('This phone would not share it — open it and share from there.');
          })}>Send</button>
        )}
        <button className="pdfr-x" aria-label="Close" onClick={dropReady}><Icon name="close" size="1.1em" /></button>
      </span>
    </div>
  );
}
