/* CONTACTS — people Luna can email a report to (9 December 2026). Settings → Contacts.
 * Add, edit and delete stay on this screen. A contact is not an app user: saving one never invites them. */
import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { listMailContacts, onDataChange, removeMailContact, saveMailContact } from '../db';
import type { MailContact } from '../lib/mail/contacts';
import { nav } from '../state/useRoute';
import { PageHeader } from '../ui/parts';

const empty = { name: '', email: '', role: '', team: '' };

export function MailContactsScreen() {
  const [rows, setRows] = useState<MailContact[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | undefined>();
  const [why, setWhy] = useState('');
  const [pending, setPending] = useState<string | undefined>();

  const load = useCallback(() => { void listMailContacts().then(setRows); }, []);
  useEffect(() => { load(); return onDataChange(load); }, [load]);

  const set = (k: keyof typeof empty) => (e: ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setWhy('');
    const r = await saveMailContact({ ...(editing ? { id: editing } : {}), ...form });
    if (!r.ok) { setWhy(r.why); return; }
    setForm(empty);
    setEditing(undefined);
  };

  const startEdit = (c: MailContact) => {
    setPending(undefined);
    setWhy('');
    setEditing(c.id);
    setForm({ name: c.name, email: c.email, role: c.role ?? '', team: c.team ?? '' });
  };

  return (
    <div className="page" data-contacts>
      <PageHeader
        eyebrow="SETTINGS"
        title="Contacts"
        says="People Luna can email a report to. Adding one does not invite them to Faultline and does not create an account."
        back={{ label: 'Luna', to: '/ai' }}
      />
      <form className="card" data-contact-form onSubmit={e => { e.preventDefault(); void save(); }}>
        <label>Name<input className="input" value={form.name} onChange={set('name')} aria-label="Name" autoComplete="name" maxLength={120} required /></label>
        <label>Email<input className="input" value={form.email} onChange={set('email')} aria-label="Email" autoComplete="email" inputMode="email" maxLength={200} required /></label>
        <label>Role<input className="input" value={form.role} onChange={set('role')} aria-label="Role" placeholder="Shift manager" maxLength={80} /></label>
        <label>Team<input className="input" value={form.team} onChange={set('team')} aria-label="Team" placeholder="Nights" maxLength={80} /></label>
        {why && <p className="sub" role="alert" data-contact-error>{why}</p>}
        <span className="ai-out-acts">
          <button type="submit" className="btn btn-primary">{editing ? 'Save changes' : 'Add contact'}</button>
          {editing && <button type="button" className="btn" onClick={() => { setEditing(undefined); setForm(empty); setWhy(''); }}>Cancel</button>}
        </span>
      </form>
      {rows.length === 0 ? <p className="sub">No contacts yet. Add a name and an email, and Luna can send a report to them after you confirm.</p> : (
        <ul className="card" data-contact-list>
          {rows.map(c => (
            <li key={c.id} data-contact={c.id}>
              <b>{c.name}</b>
              <span className="sub">{c.email}{c.role ? ` · ${c.role}` : ''}{c.team ? ` · ${c.team}` : ''}</span>
              <span className="ai-out-acts">
                <button type="button" className="btn btn-sm" onClick={() => startEdit(c)}>Edit</button>
                {pending === c.id ? (
                  <>
                    <button type="button" className="btn btn-sm" onClick={() => { void removeMailContact(c.id); setPending(undefined); }}>Remove them</button>
                    <button type="button" className="btn btn-sm" onClick={() => setPending(undefined)}>Keep them</button>
                  </>
                ) : <button type="button" className="btn btn-sm" onClick={() => setPending(c.id)}>Delete</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="sub">Kept on this device and copied to your other signed-in devices with the rest of your work. They are not People in the business, and they cannot sign in.</p>
      <button type="button" className="linkish" onClick={() => nav('/ai')}>Back to Luna</button>
    </div>
  );
}
