import {Fragment} from 'react';
import {FieldWriter} from '../../ui/FieldWriter';
/* THE METHOD'S OWN QUESTIONS, ANSWERED IN THE PROJECT (docs/METHODS.md §16; lib/methodSheet). One section's fields as boxes:
 * the question, what a good answer holds, the box; kept when the person leaves the box (a note scoped method:<method>:<field>),
 * so it is the project's and every device's. Where a tool answers the question it is offered beside it — "Use a tool" — and the
 * box is answered in words whether or not one was used. A client reads the answers and writes nothing. */
import { useEffect, useState } from 'react';
import { listPaceTodos, listTestItems, onDataChange, putTestItem } from '../../db';
import type { TestItem } from '../../lib/testing';
import { answerScope, fieldsOf, methodAnswerItems, methodAnswerValues, sectionState } from '../../lib/methodSheet';
import type { MethodKey } from '../../lib/methods';
import { howTool, openable, toolStateWord } from './methodTools';
import { uid } from '../../lib/ids';
import { offerUndo } from '../../ui/Undo';
import { useLunaAnswers } from '../../colleague/lunaAnswers';
import { isLunaDraft, LunaMark } from '../../colleague/LunaMark';

import { isActionWorksheet, worksheetAnswers } from './worksheetActions';

const EMPTY_ITEMS = new Map<string, TestItem>();

export function useAnswers(projectId: string, method: MethodKey): { answers: Record<string, string>; items: Map<string, TestItem>; ready: boolean } {
  const [loaded, setLoaded] = useState<{ projectId: string; method: MethodKey; items: Map<string, TestItem>; answers: Record<string, string> } | null>(null);
  /* A fallback method may be read before the project arrives. That read cannot make another method ready. */
  const ready = loaded?.projectId === projectId && loaded.method === method;
  const items = ready ? loaded.items : EMPTY_ITEMS;
  useEffect(() => {
    let live = true;
    let revision = 0;
    const load = () => {
      const requested = ++revision;
      void Promise.all([listTestItems(projectId), isActionWorksheet(method) ? listPaceTodos(projectId) : []]).then(([rows, todos]) => {
        if (!live || requested !== revision) return;
        const items = methodAnswerItems(rows, projectId, method);
        setLoaded({ projectId, method, items, answers: worksheetAnswers(method, methodAnswerValues(items), todos) });
      });
    };
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [projectId, method]);
  return { answers: ready ? loaded.answers : {}, items, ready };
}

/** Write one answer of the method's sheet — shared by the boxes under each section and by a method's own shape. */
export function useSaveAnswer(projectId: string, method: MethodKey, items: Map<string, TestItem>) {
  return async (field: string, what: string, label?: string) => {
    const scope = answerScope(method, field);
    const had = items.get(scope);
    if ((had?.what ?? '') === what) return;
    const t = Date.now();
    const next: TestItem = had ? { ...had, what, updatedAt: t } : { id: uid(), projectId, testId: scope, kind: 'note', what, sort: t, createdAt: t, updatedAt: t };
    await putTestItem(next);
    offerUndo(`Saved — ${label ?? field}`, async () => { await putTestItem(had ?? { ...next, deletedAt: Date.now() }); });
  };
}

export function MethodSheet({ projectId, method, section, answers, items, canEdit, onTool }: {
  projectId: string; method: MethodKey; section: string; answers: Record<string, string>; items: Map<string, TestItem>; canEdit: boolean;
  onTool: (id: string) => void;
}) {
  const fields = fieldsOf(method, section);
  /* what Luna wrote here and the person has not looked at yet — marked where it stands (W5) */
  const luna = useLunaAnswers(projectId, fields);
  if (!fields.length) return null;
  const st = sectionState(method, section, answers);
  const save = (field: string, what: string) => {
    const scope = answerScope(method, field);
    const had = items.get(scope);
    if ((had?.what ?? '') === what) return;
    const t = Date.now();
    const next: TestItem = had ? { ...had, what, updatedAt: t } : { id: uid(), projectId, testId: scope, kind: 'note', what, sort: t, createdAt: t, updatedAt: t };
    void putTestItem(next);
    offerUndo(`Saved — ${fields.find(x => x.id === field)?.label ?? field}`, async () => { await putTestItem(had ?? { ...next, deletedAt: Date.now() }); });
  };
  return (
    <div className="msheet" aria-label={`${section} — what the method asks`}>
      <p className="msheet-state" role="status"><b>{st.word}</b> · {st.written} of {st.fields} written</p>
      {fields.map(fl => {
        const value = answers[fl.id] ?? '';
        const tools = (fl.tools ?? []).map(id => ({ id, h: howTool(id) })).filter(x => x.h.how !== 'unknown' && x.h.how !== 'notyet');
        const editable = canEdit && !(method === 'a3' && fl.id === 'counter' && answers['tracked@1']);
        const mark = luna.get(fl.id);
        const fromLuna = isLunaDraft(mark, value);
        return (
          <Fragment key={fl.id}><label className={'msheet-f' + (fromLuna ? ' is-luna' : '')} data-luna-answer={fromLuna ? fl.id : undefined}>
            <span className="msheet-q">{fl.label}</span>
            <span className="msheet-hint">{fl.hint}</span>
            {fromLuna && <LunaMark mark={mark} canEdit={editable} onNot={() => save(fl.id, '')} />}
            {editable
              ? (fl.line
                ? <input className="text-input msheet-in" defaultValue={value} key={value} aria-label={fl.label} onBlur={e => save(fl.id, e.target.value.trim())} />
                : <textarea className="text-input msheet-in" rows={3} defaultValue={value} key={value} aria-label={fl.label} onBlur={e => save(fl.id, e.target.value.trim())} />)
              : <span className="msheet-ro">{value || 'Not written yet.'}</span>}
            {tools.length > 0 && (
              <span className="msheet-tools">
                <span className="sub">A tool that answers it:</span>
                {tools.map(({ id, h }) => {
                  const o = openable(h);
                  return o
                    ? <button key={id} type="button" className="chip msheet-tool" onClick={() => onTool(id)} aria-label={`Use ${h.how === 'unknown' ? id : h.entry.name} for ${fl.label}`}>{h.how === 'unknown' ? id : h.entry.name}<span className="sub"> — {toolStateWord(h)}</span></button>
                    : null;
                })}
              </span>
            )}
          </label>
          {editable&&!fl.line&&<FieldWriter label={fl.label} value={value} apply={v=>save(fl.id,v)} persists/>}
          </Fragment>
        );
      })}
    </div>
  );
}
