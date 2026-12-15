import { useId } from 'react';
import { PERSONAL, setActiveClient, type ClientScope } from '../lib/activeClient';
import { useMenu } from './parts';
import { Icon } from './Icon';
import { nav } from '../state/useRoute';
import { useCanStartProjects, useAccess } from '../cloud/access';
import { useVisits } from '../lib/useVisits';
import { customerKey } from '../lib/customers';
import { openStartVisit } from './StartVisit';

export function ClientSwitch({ cs, here = [], onGoTo, always = false }: {
  cs: ClientScope & { ready: boolean };
  always?: boolean;
  /** The clients of the line or project the page is of — another chosen there opens that client’s named work in Luna, never left on a page
   *  the bar no longer says. */
  here?: readonly string[];
  /** On a phone this button stands where Go to ▾ stood (no room for both) — its menu offers Go to as well. */
  onGoTo?: () => void;
}) {
  const m = useMenu();
  const mayAdd = useCanStartProjects();
  const mayCapture = useAccess('').edit;
  const id = useId();
  const { inHand } = useVisits();
  if (!cs.ready || (!always && !cs.several && !inHand)) return null;
  const pick = (c: string) => { m.setOpen(false); setActiveClient(c); if ((here.length && !here.includes(c)) || location.hash.startsWith('#/visit/')) nav('/ai?find=work'); };
  const now = cs.client || (cs.filtering ? 'Personal' : cs.several ? 'All customers' : 'Customers');
  const currentVisit = inHand && cs.client && customerKey(inHand.client) === customerKey(cs.client) ? inHand : undefined;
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
              <b>{c}</b>
            </button>
          ))}
          <button type="button" role="menuitemradio" aria-checked={cs.filtering && !cs.client} className={'part-menu-i' + (cs.filtering && !cs.client ? ' is-on' : '')} onClick={() => pick(PERSONAL)}>
            <b>Personal</b>
          </button>
          {cs.several && <button type="button" role="menuitemradio" aria-checked={cs.all} className={'part-menu-i' + (!cs.client ? ' is-on' : '')} onClick={() => pick('')}>
            <b>All customers</b>
          </button>}
          {currentVisit ? <button type="button" role="menuitem" className="part-menu-i" data-customer-visit={currentVisit.id}
            onClick={() => { m.setOpen(false); nav('/visit/' + encodeURIComponent(currentVisit.id)); }}>
            <b>Open visit report</b><span>{currentVisit.site || currentVisit.client} · {currentVisit.day}</span>
          </button> : mayCapture && <button type="button" role="menuitem" className="part-menu-i" data-client-start-visit
            onClick={() => { m.setOpen(false); openStartVisit(cs.client || undefined); }}>
            <b>Start a visit report</b><span>Collect observations from one period on site</span>
          </button>}
          {/* C2a: a new customer, added by name before it has a line — on the Set up tab's Customers */}
          {mayAdd && (
            <button type="button" role="menuitem" className="part-menu-i nv-client-new" onClick={() => { m.setOpen(false); nav('/clients?customer=new'); }}>
              <b>＋ A new customer…</b><span>Name and optional site</span>
            </button>
          )}
          {/* the customers themselves — archive one, continue one (21 November: "Can't find archive client?") */}
          <button type="button" role="menuitem" className="part-menu-i nv-client-manage" data-client-manage onClick={() => { m.setOpen(false); nav('/clients?customer=manage'); }}>
            <b>Manage customers…</b><span>Archive one you have finished with, or bring one back</span>
          </button>
          {onGoTo && (
            <button type="button" role="menuitem" className="part-menu-i nv-client-goto" onClick={() => { m.setOpen(false); onGoTo(); }}>
              <b>Go to a line or project…</b><span>Search lines and projects</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
