import type { ColleagueDraft } from '../capabilities/types';
import type { ColleagueTurn } from './conversation';
import { normalise } from './floor';
import { requestedObservationSheet, type ObservationSheet } from './observationSheet';

const pair = (text: string) => /\bspeed\b/i.test(text) && /\bwaste\b/i.test(text);
const accepted =
  /^(?:yes|yeah|yep|ok|okay|sure|go ahead|do it|yes do it|yes go ahead|yes please|yeah please|please do)$/;
const deliver =
  /^(?:(?:luna|please|can you|could you|will you|just|now|actually) )*(?:(?:make|create|finish|produce|print|give me|show me|open|display|prepare|build|write|generate) (?:me )?(?:(?:the|that|this|a|my|our) )?(?:it|one|sheet|document|form|pdf|recording sheet|worksheet|draft)|put (?:it|that|the sheet|the document) up)(?: (?:now|please|for me|as a document|as a pdf|for confirmation))*$/;

// Only the active chat can supply the object of "make it". A blank form can be
// printed without creating equipment, approving a write or inventing readings.
export function unfinishedStudy(
  words: string,
  turns: readonly ColleagueTurn[],
  drafts: readonly ColleagueDraft[],
): ObservationSheet | 'choose' | undefined {
  const input = normalise(words);
  const prior = turns.filter((t) => !t.struck);
  const last = [...prior].reverse().find((t) => t.kind === 'reply');
  const offered =
    last &&
    !last.answering &&
    /\b(?:sheet|form|document|pdf|draft)\b/i.test(last.text ?? '') &&
    /\b(?:shall i|would you like|do you want|i['’]ll|i will|ready to|put it up)\b/i.test(last.text ?? '') &&
    !/\b(?:email|send|share|delete|remove|assign|publish|upload)\b/i.test(last.text ?? '');
  if (!deliver.test(input) && !(offered && accepted.test(input))) return;
  if (
    last?.artifactId ||
    last?.used?.some((u) => u.status === 'done' && u.refs.some((r) => r.kind === 'convreport'))
  )
    return;
  const active = drafts.filter((d) => d.kind === 'custom' && d.status === 'draft');
  const named = active.filter((d) => normalise(last?.text ?? '').includes(normalise(d.title)));
  const eligible = named.length ? named : active;
  if (eligible.length > 1 && eligible.some((d) => pair(d.title))) return 'choose';
  if (eligible.length === 1) {
    const d = eligible[0];
    if (
      !pair(d.title) ||
      Object.keys(d.values).length ||
      /\b(?:cost|litres?|water|energy|downtime)\b/i.test(d.title)
    )
      return;
    const fields =
      d.structure?.sections.flatMap((s) => s.fields.flatMap<{ label: string }>((f) => f.columns ?? [f])) ??
      [];
    const original = last && prior[prior.lastIndexOf(last) - 1];
    const brief =
      original && ['said', 'typed'].includes(original.kind)
        ? requestedObservationSheet(original.text || original.heard || '')
        : undefined;
    const title = 'Make a sheet to track ' + d.title;
    const labels = fields.filter((f) => /\bwaste\b/i.test(f.label)).map((f) => f.label);
    const draft = requestedObservationSheet([title, ...labels].join(', '));
    // A generic draft title cannot override a more precise request or a different location.
    if (brief && draft && brief.line && draft.line && brief.line !== draft.line) return 'choose';
    if (original && pair(original.text || original.heard || '') && !brief &&
        /\b(?:start|initial|instead|types?|streams?|kg|lb|intervals?|excel)\b/i.test(original.text || original.heard || '')) return;
    const sheet = brief?.wasteStudy && draft ? {...brief, line: brief.line || draft.line} : draft;
    if (!sheet?.massWaste && !sheet?.wasteStudy) return;
    const extra = [
      ...new Set(
        fields
          .map((f) => f.label)
          .filter(
            (name) =>
              !/\b(?:date|time|start|end|window|run|speed|input|waste|shift|product|operator|observer|notes?|conditions?|comments?|line|unit|sku)\b/i.test(
                name,
              ),
          ),
      ),
    ];
    if (extra.length > 3 || extra.some((f) => f.length > 30)) return;
    return extra.length ? { ...sheet, extra } : sheet;
  }
  if (!offered || !pair(last?.text ?? '')) return;
  const prev = prior[prior.lastIndexOf(last) - 1];
  if (!prev || !['said', 'typed'].includes(prev.kind)) return;
  const original = prev.text || prev.heard || '';
  if (!pair(original)) return;
  return requestedObservationSheet(original);
}
