/* Contacts Luna can email, on this device, synced like the other workspace rows (supabase/MAIL_CONTACTS.sql).
 * Saving one writes this store only. It does not invite anyone and does not create an account. */
import { checkContact, type ContactDraft, type MailContact } from '../lib/mail/contacts';
import { now, uid } from '../lib/ids';
import { getDB, signalWrite } from './core';
import { recordTombstones } from './sync';

export async function listMailContacts(): Promise<MailContact[]> {
  const rows = await (await getDB()).getAll('mail_contacts');
  return rows.filter(c => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'en-GB') || a.email.localeCompare(b.email));
}

export async function getMailContact(id: string): Promise<MailContact | undefined> {
  const row = await (await getDB()).get('mail_contacts', id);
  return row && !row.deletedAt ? row : undefined;
}

export async function saveMailContact(draft: ContactDraft): Promise<{ ok: true; row: MailContact } | { ok: false; why: string }> {
  const existing = await (await getDB()).getAll('mail_contacts');
  const checked = checkContact(draft, existing);
  if (!checked.ok) return checked;
  const t = now();
  const prev = draft.id ? existing.find(c => c.id === draft.id) : undefined;
  const row: MailContact = {
    id: prev?.id ?? draft.id ?? uid(),
    ...checked.value,
    createdAt: prev?.createdAt ?? t,
    updatedAt: t,
  };
  await (await getDB()).put('mail_contacts', row);
  signalWrite();
  return { ok: true, row };
}

export async function removeMailContact(id: string): Promise<void> {
  const db = await getDB();
  const cur = await db.get('mail_contacts', id);
  if (!cur || cur.deletedAt) return;
  const t = now();
  await db.put('mail_contacts', { ...cur, deletedAt: t, updatedAt: t });
  await recordTombstones('mail_contacts', [id]);
  signalWrite();
}
