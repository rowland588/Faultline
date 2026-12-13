import type { ReportSection } from '../lib/data/outputs';

// A production brief must tell the operator what to do, the investigator what
// to test, or the observer what to record. The same requirements guide the
// author and inspect what was actually returned before a new report is saved.
type Requirement = [RegExp, string];
export function deliverableRequirements(words: string, kind: string): Requirement[] {
  const request = kind + ' ' + words;
  if (/\b(?:excerpt|title only|one sentence|outline only|translate|transcribe|verbatim)\b/i.test(words)) return [];
  if (/\b(?:work instruction|sop|standard operating procedure)\b/i.test(kind)) {
    return [
      [/(?:^|\n)\s*(?:step\s*)?\d+[.):\s-]|(?:^|\n)step \d+|\b(?:first|then|next|before|after)\b/i,'ordered work steps'],
      [/\b(?:check|verify|confirm|inspect|accept\w*|pass|conform\w*)\b/i, 'an observable acceptance check'],
      [/\b(?:if|unless|fail\w*|exception|reject\w*|stop|escalat\w*|hold)\b/i, 'what to do if the check fails'],
    ];
  }
  if (/\bshift (?:briefing|brief|handover)\b/i.test(request)) return [
    [/\b(?:priority|priorities|risk\w*|issue\w*|change\w*|status|target\w*|focus|deviation\w*|safety|condition)\b/i,'the shift priority or risk'],
    [/\b(?:owner|lead|operator\w*|supervisor\w*|who|responsible|assigned|check|confirm|review|escalat\w*)\b/i,'a next action and who will check it'],
  ];
  if (/\b(?:training|lesson|slides?|teach|guide|presentation|summary|explain)\b/i.test(request)) return [];
  if (/\bcapacity\b/i.test(words) && /\b(?:study|measure|observe|record)\b/i.test(words)) return [
    [/\|[^\n]*\b(?:asset|station|machine|operation|equipment)\b[^\n]*\|/i,'a writable table by asset'],
    [/\b(?:minutes?|min|seconds?|sec|duration|cycle time|interval)\b/i,'an observation time with units'],
    [/\b(?:good|accepted|conforming) (?:units?|output|pieces|quantity|packs?)\b/i,'good output in a common unit'],
    [/\bstarv\w*\b/i,'time starved of input'],
    [/\bblock\w*\b/i,'time blocked downstream'],
    [/\b(?:own|internal|equipment|machine)[ -](?:stops?|loss\w*|downtime)\b/i,'own stops'],
  ];
  if (/\b(?:investigat\w*|diagnos\w*|find out why)\b/i.test(words)) return [
    [/\b(?:observ\w*|evidence|measur\w*|baseline|record\w*)\b/i,'what evidence to collect'],
    [/\b(?:hypothes\w*|cause\w*|candidate\w*|explanation\w*|suspect\w*|constraint\w*)\b/i,'a possible explanation to test'],
    [/\b(?:test\w*|compar\w*|refut\w*|disprov\w*|verify|rule out|reject\w*|check\w*)\b/i,'how to test the explanation'],
  ];
  return [];
}

export function deliverableGap(requirements: Requirement[], sections: readonly Partial<ReportSection>[]) {
  if (!requirements.length) return '';
  const content = sections.map(s => [s?.heading, s?.text].filter(Boolean).join('\n')).join('\n');
  const missing = requirements.filter(([test]) => !test.test(content)).map(([, name]) => name);
  if (missing.length) return 'Before saving, include ' + missing.join(', ') + '. Leave unverified site facts blank.';
  return '';
}
