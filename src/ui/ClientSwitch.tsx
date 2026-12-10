/* THE CLIENT YOU ARE IN — named in the top bar, and switched there (11 November, docs/CONSULTANT-WORKSPACE.md C1; lib/activeClient).
 *
 * Rowland: "I need to be able to move between these businesses without losing context or mixing their information." Drawn only when
 * the lines name more than one client — with one or none the bar is as it was. `Branston ▾` opens a small menu: each client, and All
 * clients (the consultant's own view, where every list says whose each row is). A choice changes every page at once, no reload, and is
 * kept on this device — the same choice as the Lines tab's chips. */
import { useId } from 'react';
import { setActiveClient, type ClientScope } from '../lib/activeClient';
import { useMenu } from './parts';
import { Icon } from './Icon';
import { nav } from '../state/useRoute';
import { useCanStartProjects } from '../cloud/access';
import { openStartVisit } from './StartVisit';

export function ClientSwitch({ cs, here = [], onGoTo }: {
  cs: ClientScope;
  /** The clients of the line or project the page is of — another chosen there opens that client’s named work in Luna, never left on a page
   *  the bar no longer says. */
  here?: readonly string[];
  /** On a phone this button stands where Go to ▾ stood (no room for both) — its menu offers Go to as well. */
  onGoTo?: () => void;
}) {
  const m = useMenu();
  const mayAdd = useCanStartProjects();
  const id = useId();
  if (!cs.several) return null;
  const pick = (c: string) => { m.setOpen(false); setActiveClient(c); if (c && here.length && !here.includes(c)) nav('/ai?find=work'); };
  const now = cs.client || 'All customers';
  return (
    <div className="part-menu nv-client" ref={m.box} data-client-switch={cs.client}>
      <button ref={m.button} type="button" className="nv-client-b" aria-haspopup="menu" aria-expanded={m.open} aria-controls={id}
        onClick={() => m.setOpen(o => !o)} aria-label={`The customer you are in: ${now} — change it`} title={`The customer you are in: ${now}`}>
        <span className="nv-client-l">{now}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {m.open && (
        <div className="part-menu-list nv-client-list" role="menu" id={id} aria-label="Which customer">
          {cs.clients.map(c => (
            <button key={c} type="button" role="menuitemradio" aria-checked={cs.client === c} className={'part-menu-i' + (cs.client === c ? ' is-on' : '')} onClick={() => pick(c)}>
              <b>{c}</b><span>Only {c}’s lines, problems, projects and papers</span>
            </button>
          ))}
          <button type="button" role="menuitemradio" aria-checked={!cs.client} className={'part-menu-i' + (!cs.client ? ' is-on' : '')} onClick={() => pick('')}>
            <b>All customers</b><span>Every business at once — each row says whose it is</span>
          </button>
          {/* C3: START A VISIT — the consultant's one primary, at the client chosen or a new one */}
          <button type="button" role="menuitem" className="part-menu-i nv-client-visit" data-client-start-visit onClick={() => { m.setOpen(false); openStartVisit(cs.client || undefined); }}>
            <b>Start a visit…</b><span>A day at a customer — {cs.client || 'pick which'}, or a new one by its name</span>
          </button>
          {/* C2a: a new customer, added by name before it has a line — on the Set up tab's Customers */}
          {mayAdd && (
            <button type="button" role="menuitem" className="part-menu-i nv-client-new" onClick={() => { m.setOpen(false); nav('/factory?customer=new'); }}>
              <b>＋ A new customer…</b><span>Add a business by its name — its lines come later</span>
            </button>
          )}
          {/* the customers themselves — archive one, continue one (21 November: "Can't find archive client?") */}
          <button type="button" role="menuitem" className="part-menu-i nv-client-manage" data-client-manage onClick={() => { m.setOpen(false); nav('/factory?customer=manage'); }}>
            <b>Manage customers…</b><span>Archive one you have finished with, or bring one back</span>
          </button>
          {onGoTo && (
            <button type="button" role="menuitem" className="part-menu-i nv-client-goto" onClick={() => { m.setOpen(false); onGoTo(); }}>
              <b>Go to a line or project…</b><span>Every line and project of {cs.client || 'every client'}, found by typing</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
