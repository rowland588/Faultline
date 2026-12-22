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

// A follow-up is an offer to resume typing in this tab. Keep it separate
// from the automatic photo recovery and from the customer handoff journal.
export function followupDraft(scope: PhotoDraft | undefined, customer: string, last?: {id:string; kind:string; struck?:boolean}) {
  if (!scope || customer || !last?.id || last.kind !== 'reply' || last.struck) return;
  return { key:scope.key + '.followup', scope:scope.scope, reply:last.id };
}

type Question = PhotoDraft | NonNullable<ReturnType<typeof followupDraft>>;

export function keepQuestion(draft: Question, text: string) {
  try {
    const anchor = 'reply' in draft ? draft.reply : draft.photo;
    if (!anchor || !text.trim()) sessionStorage.removeItem(draft.key);
    else sessionStorage.setItem(draft.key, JSON.stringify({
      scope: draft.scope, ...('reply' in draft ? {reply:anchor} : {photo:anchor}), at: Date.now(), text,
    }));
  } catch { /* Storage can be unavailable. Leave the editor alone. */ }
}

export function recoverQuestion(draft: Question): string {
  try {
    const raw = sessionStorage.getItem(draft.key);
    if (!raw) return '';
    const saved = JSON.parse(raw);
    const anchor = 'reply' in draft ? draft.reply : draft.photo;
    if (anchor && saved?.scope === draft.scope && ('reply' in draft ? saved.reply : saved.photo) === anchor &&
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
