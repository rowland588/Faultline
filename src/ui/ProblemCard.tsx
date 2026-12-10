/* THE PROBLEM, WORKED — Problem · Why · Fix · Did it work (docs/SIXM.md, "The
 * working method"). Rowland, 5 October: "I want it simple … as automated as
 * possible, as intelligent as possible, and simplistic as possible."
 *
 * One card, four parts, top to bottom, in plain words:
 *   PROBLEM      the head of the fish, its number, where it came from, and
 *                where it is and is not (read from the stops — nothing typed);
 *   WHY          one block per chain of whys (a Cause on its bone: its text
 *                the first answer, its whys the rest, the root marked), each
 *                answer saying how it is known — seen · data · counted · told;
 *   FIX          the countermeasures — the board's own actions pointing at
 *                the chains (causeRef), with who, when and what they should
 *                change;
 *   DID IT WORK  the problem's own number before → now, each fix's
 *                prediction beside what happened, then close / hold / reopen.
 *
 * WHICH RECORD: nothing new. The problem is a Case, a chain a Cause on it, a
 * fix an action (pace_todos) with causeRef + expect, "did it work" is
 * lib/fishbone measureOf. WHERE IT SHOWS: the fishbone page and the line's
 * fishbone lens; the customer report prints each problem as the same four parts
 * beside its fish. Access: a client reads every part and is offered no
 * button; can.edit works it, can.agree closes or reopens, can.remove removes.
 * Pure: the page loads and saves.
 *
 * IN PARTS, FOR THE FISHBONE PAGE (5 October — ui/FishbonePanels): a cause's
 * panel reuses one chain's WHY (ChainWhy — the same Chain, Ask the next why,
 * Say the whys under it) and its FIX (ChainFix — the same FixRows, + Add a
 * fix); the problem panel is this card with chainsOnFish, its chains left on
 * the fish. One set of words and controls, wherever they are drawn. */
import { counterWorth } from '../lib/sixmMoney';
import { useState, type ReactNode } from 'react';
import type { Can } from '../lib/access';
import type { ProblemView } from '../lib/problems';
import { PHASE_WORD } from '../lib/problems';
import type { PaceAction } from '../lib/actionShapes';
import type { PaceTodoRow } from '../db';
import type { Case } from '../types';
import type { ProblemFacts, StartingWhy } from '../lib/fishbone';
import { refIsCause, therefore } from '../lib/fishbone';
import {
  blamesAPerson, boneOfStop, boneOfSub, everyWords, holdDue, KNOWN_WORD, SIXM, sixmLabel, WHY_OF_CAUSE,
  type Cause, type Grade, type SixM, type Why,
} from '../lib/sixm';
import { whysFill, type VoiceResult } from '../lib/voice';
import type { VoiceContext } from '../../api/voice';
import { statusOfAction } from '../lib/treeBind';
import { plural } from '../lib/format';
import { isRoot, lossWords, STATUS_WORD } from './fishbone/layout';
import { WhatToCheck } from './WhatToCheck';
import { isTree, readTree, treeSays, whyForest, type WhyNode } from '../lib/whyTree';
import { StatusGlyph } from './fishbone/marks';
import { Measure } from './Fishbone';
import { VoiceNote } from './Voice';
import { LineField } from './fishbone/LineField';
import { DateInput } from './DateInput';
import { niceDay, todayISO } from '../lib/weeks';

/* ================================ pure words ================================ */

/** The house colour of a phase: under way indigo, holding or closed the quiet
 *  green, slipped back red (CLAUDE.md, visual management). */
export const phaseTone = (p: ProblemView['phase']): 'w' | 'g' | 'r' =>
  p === 'slipped' ? 'r' : p === 'holding' || p === 'closed' ? 'g' : 'w';

/** WHETHER THE CHECK THAT KEEPS THE GAIN IS OWED (lib/sixm holdDue), beside
 *  a closed problem's phase wherever the problem is named — the fishbone's
 *  strip and its chips. Said only when it is abnormal: amber coming due, red
 *  missed (the day has gone); a check further off is normal, and its day is
 *  said on the card's "Kept by" line. */
export function HoldTag({ problem, today = todayISO() }: { problem: Case; today?: string }) {
  if (problem.status !== 'closed' || !problem.hold) return null;
  const d = holdDue(problem.hold, today);
  if (d.state === 'ok') return null;
  return <span className={'pc-hold is-' + (d.state === 'missed' ? 'r' : 'a')}>{d.words}</span>;
}

/** Where the head of the fish came from, in words. */
export function sourceWords(s: NonNullable<Case['source']>): string {
  switch (s.kind) {
    case 'gap': return 'the line’s gap';
    case 'pareto': return `the Pareto${s.category ? ` — ${s.category}${s.asset ? `, ${s.asset}` : ''}` : ''}`;
    case 'constraint': return `the constraint${s.station ? ` — ${s.station}` : ''}`;
    default: return 'something seen';
  }
}

/** One answer in a chain, as the card reads it. */
export interface Answer { text: string; grade?: Grade; root: boolean; /** how deep in the why tree (a chain: its place in the chain) */ depth?: number; /** "Same root as …" — the root it ends at */ sameAs?: string }

/** A chain's answers in order: the first answer (the cause's own words and
 *  grade), then each why. The root is the last answer of a rooted chain. */
export function answersOf(c: Cause): Answer[] {
  if (isTree(c)) {
    /* a why tree (FC-148): depth first, each answer under what it answers, a branch's end marked */
    const out: Answer[] = [{ text: c.text.trim(), grade: c.grade, root: false, depth: 0 }];
    const walk = (n: WhyNode) => {
      out.push({ text: n.why.text.trim(), grade: n.why.grade, root: n.end === 'root', depth: n.depth, ...(n.end === 'same' && n.sameAs ? { sameAs: n.sameAs.why.text.trim() } : {}) });
      n.children.forEach(walk);
    };
    whyForest(c).top.forEach(walk);
    return out;
  }
  const whys = c.whys.filter(w => w.text.trim());
  const all: Answer[] = [
    { text: c.text.trim(), grade: c.grade, root: false },
    ...whys.map(w => ({ text: w.text.trim(), grade: w.grade, root: false })),
  ];
  if (isRoot(c) && whys.length) all[all.length - 1].root = true;
  return all;
}

/** AN ANSWER NOBODY CAN BACK IS THE CUE TO GO AND LOOK (docs/SIXM.md, step
 *  3 — the verification step, folded in): the chain's deepest answer is only
 *  "told", and nothing on it was seen (no photo on a chain that is still its
 *  first answer). A ruled-out chain needs nothing more. */
export function needsLook(c: Cause): boolean {
  if (c.status === 'ruled_out') return false;
  const a = answersOf(c);
  const last = a[a.length - 1];
  if (last.grade !== 'reported') return false;
  return !(a.length === 1 && (c.media?.length ?? 0) > 0);
}

/** The bone a new chain on this problem starts on: the sub-category's usual
 *  bone (the shipped map), else guessed from the bar's words, else Machine —
 *  a suggestion the cause sheet's bone chips change in one tap. */
export function defaultBone(p: Case): SixM {
  const s = p.source;
  return boneOfSub(s?.subcategory) ?? (s?.category ? boneOfStop(s.category, s.subcategory) : 'machine');
}

/** The starting answers not yet on the fish — one tap each, so one already
 *  taken (the same words, any case) is not offered twice. */
export function freshStarts(starts: StartingWhy[], causes: Cause[]): StartingWhy[] {
  const have = new Set(causes.map(c => c.text.trim().toLowerCase()));
  return starts.filter(s => s.text.trim() && !have.has(s.text.trim().toLowerCase()));
}

/** A starting answer taken in one tap: the chain's first answer on its bone,
 *  known from the data (it came from the stops), suspected until checked. */
export function causeFromStart(s: StartingWhy, o: { id: string; at: number; by?: string }): Cause {
  return {
    id: o.id, m: s.m, text: s.text.trim(), grade: 'measured', status: 'suspected', whys: [], at: o.at,
    source: { kind: 'pareto', ...(s.ref ? { ref: s.ref } : {}), label: s.text.trim(), ...(s.minutesWeek > 0 ? { minutesWeek: s.minutesWeek } : {}) },
    ...(o.by ? { by: o.by } : {}),
  };
}

/** A spoken chain, as put on the fish: the first answer and the whys under
 *  it, told (it was said, not yet seen), suspected, and no root until the
 *  person says so. Null when nothing was said. */
export function causeFromWords(words: string[], m: SixM, o: { newId: () => string; at: number; by?: string }): Cause | null {
  const said = words.map(w => w.trim()).filter(Boolean);
  if (!said.length) return null;
  return {
    id: o.newId(), m, text: said[0], grade: 'reported', status: 'suspected', at: o.at,
    whys: said.slice(1).map(text => ({ id: o.newId(), text, grade: 'reported' as const })),
    ...(o.by ? { by: o.by } : {}),
  };
}

/** The board's words for where an action stands — the house colours by name. */
export const FIX_STATE: Record<string, string> = {
  n: 'not started', w: 'under way', a: 'waiting on someone', r: 'past due', g: 'done',
};

/** "Did it work", in words, with its tone: grey until it can be measured,
 *  indigo while it is being checked, quiet green when it moved the right way,
 *  red when it moved the wrong way. Not moving stays neutral words — the
 *  phase says "Slipped back" once it was closed on a hold. */
export function workedWords(v: ProblemView): { tone: 'n' | 'w' | 'g' | 'r'; text: string } {
  const m = v.measure;
  const anyDone = v.actions.some(a => statusOfAction(a) === 'g');
  if (!m || (m.before == null && m.now == null)) return { tone: 'n', text: 'Not measured yet — nothing timed or read in its scope' };
  /* The number is read already — what cannot be said yet is whether the
     fixes moved it, so "measured" would not be true here. */
  if (!anyDone) return { tone: 'n', text: 'Not judged yet — a full week after the last fix is done' };
  if (!m.moved) return { tone: 'w', text: 'Checking it worked — measured a full week after the last fix' };
  if (m.moved === 'better') return { tone: 'g', text: 'It moved the right way' };
  if (m.moved === 'worse') return { tone: 'r', text: 'It moved the wrong way' };
  return { tone: 'n', text: 'Not moved yet' };
}

/* ================================ the card ================================ */

export interface ProblemCardProps {
  view: ProblemView;
  can: Can;
  /** Is / Is not, read from the stops (lib/fishbone factsOf). */
  facts: ProblemFacts;
  /** The bar's breakdown as one-tap first answers (lib/fishbone startingWhys). */
  starts: StartingWhy[];
  /** The board's rows, for each fix's outcome — what happened. */
  steps: PaceTodoRow[];
  /** Who is working it — written on a chain they put on. */
  by?: string;
  voiceContext: () => VoiceContext;
  /** Today's id maker — a new chain and each of its whys. */
  newId: () => string;
  /** The old five whys, when the problem has them (the page's own block). */
  oldWhys?: ReactNode;
  onOpenCause: (c: Cause) => void;
  /** A blank first answer on a bone, in the cause sheet. */
  onWriteCause: (m: SixM) => void;
  onSaveCause: (c: Cause) => Promise<void>;
  onAddFix: (c: Cause) => void;
  onOpenFix: (a: PaceAction) => void;
  onClose: () => void;
  onReopen: () => void;
  /** The day it was closed, changed — whoever may close it may correct it. */
  onClosedOn?: (iso: string) => void;
  onChecked: () => void;
  onRemove: () => void;
  /** The problem in better words — the head of the fish changed where it sits
   *  (lib/useProblems retitleProblem). Whoever does the work may (can.edit). */
  onRetitle?: (title: string) => void;
  /** The chains are drawn on the fish beside this card (the fishbone page's
   *  problem panel): WHY says how many and offers a new one, rather than
   *  listing them a second time. */
  chainsOnFish?: boolean;
}

export function ProblemCard(p: ProblemCardProps) {
  const { view: v, can } = p;
  return (
    <article className={'pc is-' + phaseTone(v.phase)} aria-label={`The problem: ${v.problem.title}`}>
      <ProblemPart {...p} />
      <WhyPart {...p} />
      <WhatToCheck view={v} can={can} today={todayISO()} onSaveCause={p.onSaveCause} onOpenCause={p.onOpenCause} />
      <FixPart {...p} />
      <WorkedPart {...p} />
      {/* A PROBLEM OPENED BY MISTAKE IS REMOVED, NOT CLOSED: closing asks how
          the gain is kept, which is wrong for a problem that was never real.
          Owner only (the database lets only the owner set deleted_at), quiet,
          and undone for a few seconds like every delete (ui/Undo). */}
      {can.remove && (
        <div className="pc-foot">
          <button type="button" className="btn btn-ghost cw-del fj-remove" onClick={p.onRemove}>Remove this problem</button>
        </div>
      )}
    </article>
  );
}

function PartHead({ n, title, state, tone }: { n: number; title: string; state?: ReactNode; tone?: string }) {
  return (
    <header className="pc-h">
      <span className="pc-n" aria-hidden>{n}</span>
      <h3 className="pc-t">{title}</h3>
      {state && <span className={'pc-state' + (tone ? ' is-' + tone : '')}>{state}</span>}
    </header>
  );
}

/* --------------------------------- problem --------------------------------- */

export function ProblemPart({ view: v, facts, can, onRetitle }: ProblemCardProps) {
  const src = v.problem.source;
  const none = !facts.is.length && !facts.isNot.length;
  /* ITS WORDS, CHANGED WHERE THEY ARE (the audit's bar 2) — a problem opened
     in a hurry is put into better words without removing it and opening it
     again: its causes and countermeasures stay with it. */
  const [words, setWords] = useState<string | null>(null);
  const save = () => { if (words !== null && words.trim()) onRetitle?.(words); setWords(null); };
  return (
    <section className="pc-part pc-problem">
      <PartHead n={1} title="Problem" state={<span className={'fj-phase is-' + phaseTone(v.phase)}>{PHASE_WORD[v.phase]}</span>} />
      {words === null ? (
        <>
          <h2 className="pc-title">{v.problem.title}</h2>
          {/* beside the title, not in it: the fishbone's panel names the
              problem in its own header and hides the card's title */}
          {can.edit && onRetitle && <button type="button" className="linkish pc-retitle" onClick={() => setWords(v.problem.title)}>Change the words</button>}
        </>
      ) : (
        <form className="pc-retitle-f" onSubmit={e => { e.preventDefault(); save(); }}>
          <textarea className="text-area" rows={2} autoFocus value={words} maxLength={200} aria-label="The problem, in words"
            onChange={e => setWords(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') setWords(null); }} />
          <span className="pc-retitle-acts">
            <button type="submit" className="btn btn-primary btn-sm" disabled={!words.trim()}>Save</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWords(null)}>Cancel</button>
          </span>
        </form>
      )}
      {v.measure && <p className="pc-num"><Measure m={v.measure} /></p>}
      {/* the same in money — one output beside the number, never the headline (lib/sixmMoney, FC-146) */}
      {v.money && <p className="ie-say ie-money pc-money">{v.money.words}</p>}
      {v.says && v.says !== v.problem.title && <p className="pc-says">{v.says}</p>}
      {src && (
        <p className="pc-src">
          From {sourceWords(src)}{src.why?.trim() ? <> · opened for <b>{src.why.trim()}</b></> : null}
        </p>
      )}
      {none ? (
        <p className="pc-quiet">Where it is and is not is read from the stops timed in its scope — nothing to read yet.</p>
      ) : (
        <dl className="pc-facts">
          {facts.is.length > 0 && <div><dt>Is</dt><dd>{facts.is.join(' · ')}</dd></div>}
          {facts.isNot.length > 0 && <div><dt>Is not</dt><dd>{facts.isNot.join(' · ')}</dd></div>}
        </dl>
      )}
    </section>
  );
}

/* ----------------------------------- why ----------------------------------- */

export function WhyPart(p: ProblemCardProps) {
  const { view: v, can, starts, onOpenCause, onWriteCause, onSaveCause, newId, by } = p;
  const chains = v.bones.flatMap(b => b.causes);
  const roots = chains.filter(isRoot).length;
  const [asking, setAsking] = useState(false);
  const [heard, setHeard] = useState<VoiceResult | null>(null);
  const [busy, setBusy] = useState(false);
  const offered = freshStarts(starts, chains);
  const title = v.problem.title.trim() || 'it';

  const askWhy = () => {
    /* Nothing to offer: straight to writing the first answer. */
    if (!offered.length) { onWriteCause(defaultBone(v.problem)); return; }
    setAsking(a => !a);
  };
  const take = async (s: StartingWhy) => {
    if (busy) return;
    setBusy(true);
    try { await onSaveCause(causeFromStart(s, { id: newId(), at: Date.now(), by })); setAsking(false); } finally { setBusy(false); }
  };

  return (
    <section className="pc-part pc-why">
      <PartHead n={2} title="Why"
        state={chains.length ? `${plural(chains.length, 'chain')} · ${roots ? plural(roots, 'root') : 'no root yet'}` : undefined} />
      {p.oldWhys}
      {chains.length === 0 && !p.oldWhys && (
        <p className="pc-quiet">{can.edit ? 'No why yet — ask why.' : 'No why yet.'}</p>
      )}
      {chains.length > 0 && p.chainsOnFish && (
        <p className="pc-quiet">Each chain is on the fish — tap one to open its whys and its fixes.</p>
      )}
      {chains.length > 0 && !p.chainsOnFish && (
        <ul className="pc-chains">
          {chains.map(c => <li key={c.id}><Chain c={c} problemTitle={title} can={can} onOpen={() => onOpenCause(c)} /></li>)}
        </ul>
      )}

      {can.edit && !heard && (
        <div className="pc-acts">
          <button type="button" className="btn pc-ask" aria-expanded={offered.length ? asking : undefined} onClick={askWhy}>Ask why</button>
          <VoiceNote form="whys" label="Say the whys" context={p.voiceContext} onHeard={r => { setAsking(false); setHeard(r); }} />
        </div>
      )}
      {can.edit && asking && !heard && (
        <div className="pc-asking" role="group" aria-label="The first answer">
          <p className="pc-q">Why does “{title}” happen?</p>
          <p className="pc-quiet">From the stops — one tap puts it on as the first answer, known from the data, suspected until it is checked.</p>
          <div className="pc-starts">
            {offered.map(s => (
              <button key={s.text} type="button" className="pc-start" disabled={busy} onClick={() => void take(s)}>
                <span className="pc-start-t">{s.text}</span>
                <span className="pc-start-s">{[lossWords(s.minutesWeek), sixmLabel(s.m)].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </div>
          <div className="pc-acts">
            <button type="button" className="btn btn-ghost" onClick={() => { setAsking(false); onWriteCause(defaultBone(v.problem)); }}>Write another answer</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>
      )}
      {can.edit && heard && (
        <WhysReview heard={heard} problem={v.problem}
          onDiscard={() => setHeard(null)}
          onSave={async (words, m) => {
            const c = causeFromWords(words, m, { newId, at: Date.now(), by });
            if (c) await onSaveCause(c);
            setHeard(null);
          }} />
      )}
    </section>
  );
}

/** One chain: the first answer, each why indented under it, how each is
 *  known, the root marked, its bone, and the read-back under a root. The
 *  whole block opens the cause sheet — where the whys are worked. */
export function Chain({ c, problemTitle, can, onOpen }: { c: Cause; problemTitle: string; can: Can; onOpen: () => void }) {
  const answers = answersOf(c);
  const root = isRoot(c);
  const back = root ? therefore(c, problemTitle) : [];
  const look = needsLook(c);
  return (
    <button type="button" className={'pc-chain is-' + c.status + (root ? ' is-root' : '')} onClick={onOpen}
      aria-label={`${sixmLabel(c.m)} chain: ${answers.map(a => a.text).join(', because ')} — ${STATUS_WORD[c.status]}${root ? ', the root found' : ''}. Tap to ${can.edit ? 'work it' : 'read it'}.`}>
      <span className="pc-chain-k">
        <span className="pc-bone">{sixmLabel(c.m)}</span>
        <StatusGlyph status={c.status} root={root} />
        <span>{STATUS_WORD[c.status]}</span>
      </span>
      {/* Spans, not a list: a button holds phrasing content only. */}
      <span className="pc-answers" role="list">
        {answers.map((a, i) => (
          <span key={i} role="listitem" className={'pc-a' + (a.root ? ' is-root' : '')} style={{ ['--d' as string]: Math.min(a.depth ?? i, 5) }}>
            <span className="pc-a-t">{a.text || 'An answer with no words yet'}</span>
            {a.grade && <span className="pc-known">{KNOWN_WORD[a.grade]}</span>}
            {a.root && <span className="pc-root">the root</span>}
            {a.sameAs && <span className="pc-known">same root as “{a.sameAs}”</span>}
          </span>
        ))}
      </span>
      {isTree(c) && c.whys.some(w => w.text.trim()) && <span className="pc-look">{treeSays(c)}</span>}
      {/* Read back from the root to the head, one link a line — each has to hold. */}
      {back.length > 0 && <span className="pc-backs">{back.map((l, i) => <span key={i} className="pc-back">{l}.</span>)}</span>}
      {look && <span className="pc-look">{root ? 'Told, not seen — go and look before acting on it.' : 'Go and look before the next why.'}</span>}
      {!root && !look && c.status !== 'ruled_out' && can.edit && <span className="pc-next">Why? — ask the next why ›</span>}
    </button>
  );
}

/** SAY THE WHYS, REVIEWED: the chain as heard, each answer editable, its bone,
 *  and the blame prompt — nothing is put on the fish until "Put it on".
 *  "under": the whys go on under that chain's deepest answer (a cause's panel
 *  on the fishbone page), so there is no bone to pick — it is the chain's. */
function WhysReview({ heard, problem, under, onSave, onDiscard }: {
  heard: VoiceResult; problem: Case; under?: Cause;
  onSave: (words: string[], m: SixM) => Promise<void>; onDiscard: () => void;
}) {
  const deepest = under ? answersOf(under).slice(-1)[0]?.text : undefined;
  const fill = whysFill(heard);
  const [words, setWords] = useState<string[]>(() =>
    fill.chain.length ? fill.chain : heard.transcript.trim() ? [heard.transcript.trim()] : ['']);
  const [m, setM] = useState<SixM>(fill.m ?? defaultBone(problem));
  const [busy, setBusy] = useState(false);
  const said = words.map(w => w.trim()).filter(Boolean);
  const last = said[said.length - 1] ?? '';
  const unchanged = said.join('\n') === fill.chain.join('\n');
  const blame = last ? (blamesAPerson(last) ?? (unchanged ? fill.blames : null)) : null;
  const save = async () => {
    if (busy || !said.length) return;
    setBusy(true);
    try { await onSave(said, m); } finally { setBusy(false); }
  };
  return (
    <section className="vo-review pc-review" aria-label="The whys as heard">
      <p className="vo-said"><span className="vo-said-l">You said</span> “{heard.transcript || '…'}”</p>
      {!fill.chain.length && <p className="sub">That did not split into whys — put it right below, or discard it and say it again.</p>}
      <ol className="pc-rv">
        {words.map((w, i) => (
          <li key={i} className="pc-rv-a">
            <span className="vo-row-l">{i === 0 && !under ? `Why does “${problem.title.trim() || 'it'}” happen?` : i === 0 && deepest ? `Why “${short(deepest, 60)}”?` : 'Why?'}</span>
            <span className="pc-rv-row">
              <LineField label={i === 0 && !under ? 'The first answer' : `Why ${i + (under ? 1 : 0)}`} value={w} placeholder="Because…"
                onChange={x => setWords(ws => ws.map((y, j) => (j === i ? x : y)))} />
              {words.length > 1 && (
                <button type="button" className="cs-x" aria-label={`Take out answer ${i + 1}`}
                  onClick={() => setWords(ws => ws.filter((_, j) => j !== i))}>×</button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-ghost pc-rv-add" disabled={!words[words.length - 1]?.trim()}
        onClick={() => setWords(ws => [...ws, ''])}>+ Another why</button>
      {!under && <div className="pc-rv-bone">
        <span className="vo-row-l">On the bone</span>
        <div className="cs-chips" role="radiogroup" aria-label="Which bone">
          {SIXM.map(b => (
            <button key={b.key} type="button" role="radio" aria-checked={m === b.key} title={b.blurb}
              className={'cs-chip' + (m === b.key ? ' on' : '')} onClick={() => setM(b.key)}>{b.label}</button>
          ))}
        </div>
      </div>}
      {blame && <p className="cs-ask" role="note">{blame}</p>}
      <p className="pc-quiet">{under
        ? 'They go on under the chain as told — said, not yet seen. Mark the root in the chain when it is one.'
        : 'It goes on as told — said, not yet seen — and suspected. Mark the root in the chain when it is one.'}</p>
      <div className="vo-go">
        <button type="button" className="btn btn-primary" disabled={busy || !said.length} onClick={() => void save()}>
          {busy ? 'Putting it on…' : under ? 'Put them on the chain' : 'Put it on the fishbone'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDiscard}>Discard</button>
      </div>
    </section>
  );
}

/** Spoken whys put on under a chain's deepest answer: told (said, not yet
 *  seen), each its own why. The chain's root and status do not change — the
 *  person marks the root when it is one. */
export function chainWithWhys(c: Cause, words: string[], newId: () => string): Cause {
  const said = words.map(w => w.trim()).filter(Boolean);
  if (isTree(c)) {
    /* a why tree (FC-148): the spoken chain goes on under the last open branch (else under the cause), each answering the one before */
    let under: string = WHY_OF_CAUSE;
    const open = readTree(c).open;
    if (open.length) under = open[open.length - 1].id;
    const added: Why[] = [];
    said.forEach(text => { const id = newId(); added.push({ id, text, grade: 'reported' as const, of: under }); under = id; });
    return { ...c, whys: [...c.whys, ...added] };
  }
  return { ...c, whys: [...c.whys, ...said.map(text => ({ id: newId(), text, grade: 'reported' as const }))] };
}

/** ONE CHAIN'S WHY — the fishbone page's cause panel. The same chain the
 *  card's WHY part lists (its answers, how each is known, the root, the read
 *  back), and the same ways to work it: the next why is asked in the cause
 *  sheet (the one editor), or said, and the spoken whys go on under the
 *  chain's deepest answer. A client reads it; the chain opens to read in full. */
export function ChainWhy({ view: v, c, can, voiceContext, newId, onOpenCause, onSaveCause }: {
  view: ProblemView; c: Cause; can: Can; voiceContext: () => VoiceContext; newId: () => string;
  onOpenCause: () => void; onSaveCause: (c: Cause) => Promise<void>;
}) {
  const [heard, setHeard] = useState<VoiceResult | null>(null);
  const root = isRoot(c);
  const more = !root && c.status !== 'ruled_out';
  const n = answersOf(c).length;
  return (
    <section className="pc-part pc-why">
      <PartHead n={2} title="Why" state={`${plural(n, 'answer')}${root ? ' · the root found' : ''}`} />
      <Chain c={c} problemTitle={v.problem.title.trim() || 'it'} can={can} onOpen={onOpenCause} />
      {can.edit && !heard && (
        <div className="pc-acts">
          <button type="button" className="btn pc-ask" onClick={onOpenCause}>{more ? 'Ask the next why' : 'Edit the whys'}</button>
          {more && <VoiceNote form="whys" label="Say the whys" context={voiceContext} onHeard={setHeard} />}
        </div>
      )}
      {can.edit && heard && (
        <WhysReview heard={heard} problem={v.problem} under={c}
          onDiscard={() => setHeard(null)}
          onSave={async words => { await onSaveCause(chainWithWhys(c, words, newId)); setHeard(null); }} />
      )}
    </section>
  );
}

/* ----------------------------------- fix ----------------------------------- */

export function FixPart({ view: v, can, onAddFix, onOpenFix }: ProblemCardProps) {
  const chains = v.bones.flatMap(b => b.causes);
  const rooted = chains.filter(isRoot);
  const fixes = v.actions;
  const tones = fixes.map(a => statusOfAction(a));
  const late = tones.filter(t => t === 'r').length;
  const done = tones.filter(t => t === 'g').length;
  const open = fixes.length - done;
  return (
    <section className="pc-part pc-fix">
      <PartHead n={3} title="Fix" tone={late ? 'r' : undefined}
        state={fixes.length ? <>{plural(fixes.length, 'fix', 'fixes')} · {open} open{late ? <> · <b>{late} past due</b></> : null}</> : undefined} />
      {fixes.length === 0 && (
        <p className="pc-quiet">{rooted.length ? (can.edit ? 'No fix yet — add one on the root.' : 'No fix yet.') : 'No fix yet — find the root first.'}</p>
      )}
      {fixes.length > 0 && <FixRows view={v} fixes={fixes} onOpenFix={onOpenFix} />}
      {can.edit && rooted.length > 0 && (
        <div className="pc-acts">
          {rooted.map(c => (
            <button key={c.id} type="button" className="btn cs-cm-add" onClick={() => onAddFix(c)}>
              + Add a fix{rooted.length > 1 ? <> for “{short(answersOf(c).slice(-1)[0]?.text ?? c.text)}”</> : null}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** The fixes as rows — what, what it should change, who, when, where it
 *  stands, and the root it is for; the whole row opens the board's own
 *  action. Shared by the card's FIX part and a cause's panel on the fishbone
 *  page, so the two say a fix in the same words. */
export function FixRows({ view: v, fixes, onOpenFix }: { view: ProblemView; fixes: PaceAction[]; onOpenFix: (a: PaceAction) => void }) {
  const chains = v.bones.flatMap(b => b.causes);
  const causeOf = (a: PaceAction) => chains.find(c => refIsCause(a.causeRef, v.problem.id, c.id));
  return (
    <ul className="pc-fixes">
      {fixes.map(a => {
        const t = statusOfAction(a);
        const c = causeOf(a);
        const root = c ? answersOf(c).slice(-1)[0]?.text : undefined;
        return (
          <li key={a.uid ?? a.ref}>
            <button type="button" className={'pc-fixrow is-' + t} onClick={() => onOpenFix(a)}
              aria-label={`${a.action || 'An action with no words yet'} — ${FIX_STATE[t]}. Tap to open it.`}>
              <i className={'cs-dot is-' + t} aria-hidden />
              <span className="cs-cm-main">
                <span className="cs-cm-t">{a.action || a.problem || 'An action with no words yet'}</span>
                {a.expect && <span className="cs-cm-x">Should change: {a.expect}</span>}
                {(() => { const w = counterWorth(a.expectPct, v.money); return w ? <span className="cs-cm-x cs-cm-worth">{w.words}</span> : null; })()}
                <span className="cs-cm-s">
                  {[a.owner || a.who || 'No one named', a.due ? `due ${a.due}` : 'no date'].join(' · ')} · <span className={'cs-cm-st is-' + t}>{FIX_STATE[t]}</span>
                </span>
                {root && <span className="cs-cm-s">For: {root}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The fixes pointing at one chain (its causeRef). */
export const fixesOf = (v: ProblemView, c: Cause): PaceAction[] =>
  v.actions.filter(a => refIsCause(a.causeRef, v.problem.id, c.id));

/** ONE CHAIN'S FIX — the fishbone page's cause panel: the fixes pointing at
 *  this chain, in the card's words, and "+ Add a fix" on it (the cause sheet
 *  offers the same on any chain that is not ruled out). */
export function ChainFix({ view: v, c, can, onAddFix, onOpenFix }: {
  view: ProblemView; c: Cause; can: Can; onAddFix: () => void; onOpenFix: (a: PaceAction) => void;
}) {
  const fixes = fixesOf(v, c);
  const tones = fixes.map(a => statusOfAction(a));
  const late = tones.filter(t => t === 'r').length;
  const open = fixes.length - tones.filter(t => t === 'g').length;
  const out = c.status === 'ruled_out';
  return (
    <section className="pc-part pc-fix">
      <PartHead n={3} title="Fix" tone={late ? 'r' : undefined}
        state={fixes.length ? <>{plural(fixes.length, 'fix', 'fixes')} · {open} open{late ? <> · <b>{late} past due</b></> : null}</> : undefined} />
      {fixes.length === 0 && (
        <p className="pc-quiet">{out ? 'Ruled out — nothing to fix.'
          : isRoot(c) ? (can.edit ? 'No fix yet — add one on the root.' : 'No fix yet.')
          : can.edit ? 'No fix yet — a fix usually waits for the root, so ask the next why first.' : 'No fix yet — the root is not found yet.'}</p>
      )}
      {fixes.length > 0 && <FixRows view={v} fixes={fixes} onOpenFix={onOpenFix} />}
      {can.edit && !out && (
        <div className="pc-acts"><button type="button" className="btn cs-cm-add" onClick={onAddFix}>+ Add a fix</button></div>
      )}
    </section>
  );
}

const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/* ------------------------------- did it work ------------------------------- */

export function WorkedPart({ view: v, can, steps, onClose, onReopen, onClosedOn, onChecked }: ProblemCardProps) {
  const m = v.measure;
  const w = workedWords(v);
  const open = v.problem.status === 'open';
  const hold = v.problem.hold;
  const told = v.actions.filter(a => a.expect || steps.find(s => s.id === a.uid)?.outcome?.trim());
  return (
    <section className="pc-part pc-worked">
      <PartHead n={4} title="Did it work" tone={w.tone === 'r' ? 'r' : undefined}
        state={!open || v.phase === 'proving' ? PHASE_WORD[v.phase] : undefined} />
      <p className={'pc-moved is-' + w.tone}>
        {m && (m.before != null || m.now != null) && <Measure m={m} />}
        {v.money && <span className="ie-say ie-money pc-money">{v.money.words}</span>}
        <b>{w.text}</b>
      </p>
      {told.length > 0 && (
        <ul className="pc-told">
          {told.map(a => {
            const out = steps.find(s => s.id === a.uid)?.outcome?.trim();
            return (
              <li key={a.uid ?? a.ref}>
                <span className="pc-told-t">{a.action || 'A fix'}</span>
                <span className="pc-told-s">Should change: {a.expect || 'not said'} · What happened: {out || (statusOfAction(a) === 'g' ? 'not written yet' : 'not done yet')}</span>
              </li>
            );
          })}
        </ul>
      )}
      {/* KEPT BY — the check, whose, how often, and when it is next owed
          (lib/sixm holdDue): the day in the app's words, and the one part
          that is abnormal — coming due amber, missed red — in its colour. */}
      {!open && hold && (() => {
        const due = holdDue(hold, todayISO());
        return (
          <p className="fj-holdline">
            Kept by: <b>{hold.what}</b>{hold.who ? ` · ${hold.who}` : ''} · {everyWords(hold.everyDays)}
            {' '}· {hold.standardUpdated ? 'standard updated' : 'standard not updated yet'}
            {hold.lastChecked ? ` · last checked ${niceDay(hold.lastChecked)}` : ' · not checked yet'}
            {' · '}{due.state === 'ok' ? due.words : <span className={'pc-hold is-' + (due.state === 'missed' ? 'r' : 'a')}>{due.words}</span>}
          </p>
        );
      })()}
      {!open && !hold && <p className="pc-quiet">Closed with no check to keep it.</p>}
      {/* THE DAY IT CLOSED — printed on the 6M report, so it is shown, and
          not locked (Rowland, 6 October: "I make mistakes"). */}
      {!open && v.problem.closedAt != null && (can.agree && onClosedOn ? (
        <label className="cw-f pc-closed-on"><span>CLOSED ON</span>
          <DateInput value={todayISO(new Date(v.problem.closedAt))} aria-label="Day it was closed"
            onCommit={d => { if (d) onClosedOn(d); }} /></label>
      ) : <p className="pc-quiet">Closed {niceDay(todayISO(new Date(v.problem.closedAt)))}.</p>)}
      <div className="pc-acts">
        {!open && hold && can.edit && <button type="button" className="btn" onClick={onChecked}>Checked today</button>}
        {/* "It worked" is only true once something was done about it. */}
        {open && can.agree && <button type="button" className="btn" onClick={onClose}>{v.actions.length ? 'It worked — close it' : 'Close it'}</button>}
        {!open && can.agree && <button type="button" className="btn btn-ghost" onClick={onReopen}>Reopen</button>}
      </div>
    </section>
  );
}
