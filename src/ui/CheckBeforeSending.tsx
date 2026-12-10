/* CHECK BEFORE SENDING (lib/data/investigation/checks) — the short list shown with a report just handed over: what to fix and what to look
 * at. Never a lock: Open and Send still work, so the person decides. */
import { useState } from 'react';
import type { CheckIssue } from '../lib/data/investigation/checks';

export const CHECKS_SHOWN = 4;

export function CheckBeforeSending({ issues }: { issues: readonly CheckIssue[] }) {
  const [all, setAll] = useState(false);
  if (!issues.length) return <div className="pdfr-checks ok">Checked: every finding has its evidence, every number is worked, every page fits.</div>;
  const shown = all ? issues : issues.slice(0, CHECKS_SHOWN);
  return (
    <div className="pdfr-checks" role="note" aria-label="Check before sending">
      <b>Check before sending</b>
      <ul>{shown.map((i, n) => <li key={n} className={i.level}>{i.level === 'block' ? 'Fix: ' : ''}{i.text}</li>)}</ul>
      {issues.length > CHECKS_SHOWN && <button className="link" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${issues.length}`}</button>}
      <span className="sub">You can still send it.</span>
    </div>
  );
}
