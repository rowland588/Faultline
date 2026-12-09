/* Contacts Luna can email: match a name, a role or a team, and never invite. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { checkContact, contactAsPerson, type MailContact } from '../contacts';
import { matchPerson } from '../people';

const root = join(__dirname, '..', '..', '..', '..');
const dave = (over: Partial<MailContact> = {}): MailContact => ({
  id: 'c1', name: 'Dave Smith', email: 'dave.smith@acme.test', role: 'Shift manager', team: 'Nights',
  createdAt: 1, updatedAt: 1, ...over,
});

describe('matching a contact', () => {
  const book = [
    contactAsPerson(dave()),
    contactAsPerson(dave({ id: 'c2', name: 'Dana Cole', email: 'dana@acme.test', role: 'Engineer', team: 'Days' })),
  ];

  it('matches an exact name, a first name, a role and a team', () => {
    expect(matchPerson('Dave Smith', book)).toMatchObject({ kind: 'one', hits: [{ email: 'dave.smith@acme.test' }] });
    expect(matchPerson('Dave', book)).toMatchObject({ kind: 'one', hits: [{ email: 'dave.smith@acme.test' }] });
    expect(matchPerson('shift managers', book)).toMatchObject({ kind: 'one', hits: [{ name: 'Dave Smith' }] });
    expect(matchPerson('the nights', book)).toMatchObject({ kind: 'one', hits: [{ team: 'Nights' }] });
  });

  it('asks when more than one matches, and when none do, and does not guess', () => {
    const two = [...book, contactAsPerson(dave({ id: 'c3', name: 'Dave Jones', email: 'dave.jones@acme.test', role: 'Shift manager', team: 'Days' }))];
    const several = matchPerson('Dave', two);
    expect(several.kind).toBe('several');
    if (several.kind === 'several') expect(several.hits.map(p => p.email).sort()).toEqual(['dave.jones@acme.test', 'dave.smith@acme.test']);
    const roles = matchPerson('shift managers', two);
    expect(roles.kind).toBe('several');
    expect(matchPerson('Pat', book).kind).toBe('none');
    expect(JSON.stringify(matchPerson('Dave', two))).not.toMatch(/"kind":"one"/);
  });
});

describe('a contact is checked before it is saved', () => {
  const existing = [dave()];
  it('refuses a bad address and a duplicate, and keeps a good one', () => {
    expect(checkContact({ name: 'Pat', email: 'not-an-email' }, [])).toMatchObject({ ok: false });
    expect(checkContact({ name: '', email: 'pat@acme.test' }, [])).toMatchObject({ ok: false });
    const dup = checkContact({ name: 'David', email: 'Dave.Smith@acme.test' }, existing);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.why).toMatch(/already saved/);
    const edited = checkContact({ id: 'c1', name: 'Dave Smith', email: 'dave.smith@acme.test', role: 'Shift manager' }, existing);
    expect(edited.ok).toBe(true);
    const fresh = checkContact({ name: 'Pat Lee', email: 'pat@acme.test', role: 'Viewer' }, existing);
    expect(fresh.ok).toBe(true);
    if (fresh.ok) expect(fresh.value).toMatchObject({ name: 'Pat Lee', email: 'pat@acme.test', role: 'Viewer' });
  });
});

describe('saving a contact never invites', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
    });
    vi.resetModules();
  });

  it('writes the contacts store only', async () => {
    const db = await import('../../../db');
    const before = await (await db.getDB()).getAll('organisation_members');
    const saved = await db.saveMailContact({ name: 'Dave Smith', email: 'dave@acme.test', role: 'Shift manager', team: 'Nights' });
    expect(saved.ok).toBe(true);
    expect(await (await db.getDB()).getAll('organisation_members')).toEqual(before);
    expect((await db.listMailContacts()).map(c => c.email)).toEqual(['dave@acme.test']);
    const again = await db.saveMailContact({ name: 'Other Dave', email: 'dave@acme.test' });
    expect(again.ok).toBe(false);
  });

  it('the contact code and its table do not invite', () => {
    const files = ['src/db/mailContacts.ts', 'src/lib/mail/contacts.ts', 'src/screens/MailContactsScreen.tsx', 'supabase/MAIL_CONTACTS.sql']
      .map(f => readFileSync(join(root, f), 'utf8')).join('\n');
    expect(files).not.toMatch(/allowed_emails/);
    expect(files).not.toMatch(/organisation_members/);
    expect(files).not.toMatch(/inviteUser|auth\.admin|signInWithOtp/);
    expect(readFileSync(join(root, 'supabase/MAIL_CONTACTS.sql'), 'utf8')).toMatch(/does not invite/i);
  });
});
