/* CONTACTS LUNA CAN EMAIL (9 December 2026). People in the business — a name, an address, a role, an optional team.
 * They are not app users. Nothing here invites anyone or creates an account. Pure: no database. */
import { EMAIL, normEmail } from '../../org/organisation';
import type { Person } from './people';

export interface MailContact {
  id: string;
  name: string;
  email: string;
  role?: string;
  team?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface ContactDraft {
  id?: string;
  name: string;
  email: string;
  role?: string;
  team?: string;
}

export function checkContact(
  draft: ContactDraft,
  existing: readonly MailContact[],
): { ok: true; value: Pick<MailContact, 'name' | 'email' | 'role' | 'team'> } | { ok: false; why: string } {
  const name = draft.name.trim();
  if (!name) return { ok: false, why: 'Give their name.' };
  if (name.length > 120) return { ok: false, why: 'The name is too long.' };
  const email = normEmail(draft.email);
  if (!EMAIL.test(email)) return { ok: false, why: 'That is not an email address.' };
  const role = (draft.role ?? '').trim();
  const team = (draft.team ?? '').trim();
  if (role.length > 80) return { ok: false, why: 'The role is too long.' };
  if (team.length > 80) return { ok: false, why: 'The team is too long.' };
  const dup = existing.find(c => !c.deletedAt && c.id !== draft.id && normEmail(c.email) === email);
  if (dup) return { ok: false, why: `${dup.name} is already saved with ${dup.email}.` };
  return { ok: true, value: { name, email, ...(role ? { role } : {}), ...(team ? { team } : {}) } };
}

/** A saved contact as someone find_person can match. how says Contacts, so it is never an invitation. */
export function contactAsPerson(c: MailContact): Person {
  return {
    name: c.name,
    email: c.email,
    ...(c.role ? { role: c.role } : {}),
    ...(c.team ? { team: c.team } : {}),
    how: 'Contacts',
  };
}
