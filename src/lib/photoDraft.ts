// A typed question for a saved photo, never a conversation turn. Keep the words
// in this tab only. The conversation already holds the image and permissions.
const prefix = 'faultline.photo-question.';
const maxAge = 12 * 60 * 60 * 1000;

export interface PhotoDraft {
  key: string;
  scope: string;
  photo: string;
}

export function photoDraft(user: string | undefined, chat: {
  id: string; ownerId?: string; deletedAt?: unknown; facts: unknown;
} | null | undefined, customer: string, folder: string, subject: string,
last?: {id: string; kind: string; struck?: boolean}): PhotoDraft | undefined {
  if (!user || !chat || chat.deletedAt || (chat.ownerId && chat.ownerId !== user) ||
      (chat.facts as {archivedChat?: boolean})?.archivedChat) return;
  return {
    key: prefix + JSON.stringify([user, chat.id]),
    scope: JSON.stringify([chat.ownerId, customer, folder, subject]),
    photo: last?.kind === 'photo' && !last.struck ? last.id : '',
  };
}

export function keepQuestion(draft: PhotoDraft, text: string) {
  try {
    if (!draft.photo || !text.trim()) sessionStorage.removeItem(draft.key);
    else sessionStorage.setItem(draft.key, JSON.stringify({
      scope: draft.scope, photo: draft.photo, at: Date.now(), text,
    }));
  } catch { /* Storage can be unavailable. Leave the editor alone. */ }
}

export function recoverQuestion(draft: PhotoDraft): string {
  try {
    const raw = sessionStorage.getItem(draft.key);
    if (!raw) return '';
    const saved = JSON.parse(raw);
    if (draft.photo && saved?.scope === draft.scope && saved.photo === draft.photo &&
        typeof saved.text === 'string' && saved.text.length <= 4000 &&
        Number.isFinite(saved.at) && saved.at <= Date.now() && Date.now() - saved.at < maxAge) return saved.text;
    sessionStorage.removeItem(draft.key);
  } catch { /* No usable draft. */ }
  return '';
}

export function clearPhotoQuestions() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Sign-out must also work without session storage. */ }
}
