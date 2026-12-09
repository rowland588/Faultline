/* Owner-only chat provider. Grok stays on until a confirmed switch. Test ChatGPT does not switch.
 * The key never comes to the browser. Figures stay the app's. */
import { useEffect, useState } from 'react';
import { supabase } from '../cloud/client';
import { useProfile } from '../cloud/admin';
import { CHATGPT_KEY_MISSING, PROVIDER_LABEL, switchConfirm, type LunaProvider } from '../lib/lunaProvider';

export interface ProviderNow { provider: LunaProvider; label: string; openaiKey: boolean }

export function ProviderSwitchCard({ pending, onSwitch, onCancel }: { pending: LunaProvider; onSwitch: () => void; onCancel: () => void }) {
  return (
    <div className="card" data-provider-confirm>
      <p>{switchConfirm(pending)}</p>
      <button type="button" className="btn" onClick={onSwitch}>Switch</button>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
    </div>
  );
}

export function ProviderPanel({ now, pending, note, busy, onPick, onTest, onSwitch, onCancel }: {
  now: ProviderNow | null;
  pending: LunaProvider | null;
  note: string;
  busy: boolean;
  onPick: (next: LunaProvider) => void;
  onTest: () => void;
  onSwitch: () => void;
  onCancel: () => void;
}) {
  return (
    <div data-chat-provider>
      <p><b>Chat provider</b></p>
      <p data-provider-now>{now ? `Chat is on ${now.label}` : 'Reading the chat provider…'}</p>
      <p className="sub">Words only. Figures stay the app's.{now && !now.openaiKey ? ` ${CHATGPT_KEY_MISSING}` : ''}</p>
      <div className="ai-sugs" role="group" aria-label="Chat provider">
        {(['grok', 'claude', 'openai'] as const).map(p => (
          <button key={p} type="button" className="chip" disabled={busy || now?.provider === p} onClick={() => onPick(p)}>{PROVIDER_LABEL[p]}</button>
        ))}
      </div>
      {pending && <ProviderSwitchCard pending={pending} onSwitch={onSwitch} onCancel={onCancel} />}
      <button type="button" className="btn btn-ghost" data-test-chatgpt disabled={busy} onClick={onTest}>Test ChatGPT</button>
      {note ? <p role="status" data-provider-note>{note}</p> : null}
    </div>
  );
}

export function ProviderSetting({ open }: { open: boolean }) {
  const { profile } = useProfile();
  const owner = !!profile?.is_super;
  const [now, setNow] = useState<ProviderNow | null>(null);
  const [pending, setPending] = useState<LunaProvider | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !owner || !supabase) return;
    let live = true;
    void supabase.functions.invoke('assist', { body: { task: 'provider-status' } }).then(({ data, error }) => {
      if (!live) return;
      const d = data as { ok?: boolean; provider?: LunaProvider; label?: string; openaiKey?: boolean } | null;
      if (error || !d?.ok || !d.provider || !d.label) { setNote('The chat provider could not be read just now.'); return; }
      setNow({ provider: d.provider, label: d.label, openaiKey: !!d.openaiKey });
    }).catch(() => { if (live) setNote('The chat provider could not be read just now.'); });
    return () => { live = false; };
  }, [open, owner]);

  if (!owner) return null;

  const test = async () => {
    if (!supabase) { setNote('Sign in to test ChatGPT.'); return; }
    setBusy(true);
    setNote('');
    try {
      const { data, error } = await supabase.functions.invoke('assist', { body: { task: 'chatgpt-test' } });
      const d = data as { ok?: boolean; why?: string; model?: string } | null;
      if (error || !d) setNote('ChatGPT could not be tested just now.');
      else if (d.ok) setNote(`ChatGPT is ready (${d.model ?? 'ok'}). The chat provider was not changed.`);
      else setNote(d.why ?? 'ChatGPT could not be tested just now.');
    } catch { setNote('ChatGPT could not be tested just now.'); }
    setBusy(false);
  };

  const confirm = async () => {
    if (!pending || !supabase) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('assist', { body: { task: 'provider-switch', provider: pending, confirm: true } });
      const d = data as { ok?: boolean; why?: string; provider?: LunaProvider } | null;
      if (error || !d?.ok || !d.provider) setNote(d?.why ?? 'The chat provider was not changed.');
      else {
        setNow({ provider: d.provider, label: PROVIDER_LABEL[d.provider], openaiKey: now?.openaiKey ?? false });
        setNote(`Chat is on ${PROVIDER_LABEL[d.provider]}. Figures stay the app's.`);
        setPending(null);
      }
    } catch { setNote('The chat provider was not changed.'); }
    setBusy(false);
  };

  if (!open) return null;
  return (
    <ProviderPanel now={now} pending={pending} note={note} busy={busy} onPick={setPending} onTest={() => void test()} onSwitch={() => void confirm()} onCancel={() => setPending(null)} />
  );
}
