/* ONE WAY TO TALK ON EVERY PAGE (10 December — Rowland: "there is actually no voice button to even press"). The voice lens's door,
 * the same button on every page of the app with AI Mode on: one tap opens Luna beside the page and starts her voice conversation there
 * (lunaPanel talkToLuna — the same start as Today's Talk), the page kept, so what is on the screen goes to her with each turn. Shown
 * only while she is put away; once open, her own Talk and microphone are in her panel. Not on her own pages (she is the page there). */
import { talkToLuna, useLunaPanel } from './lunaPanel';
import { useAiMode } from './aiMode';
import { Icon } from '../ui/Icon';

export function LunaTalk({ hidden = false }: { hidden?: boolean }) {
  const on = useAiMode();
  const panel = useLunaPanel();
  if (!on || hidden || panel !== 'closed') return null;
  return (
    <button type="button" className="luna-talk" data-luna-talk onClick={talkToLuna} aria-label="Talk to Luna about this page"
      title="Talk to Luna — she opens beside this page, listens, answers out loud and listens again. Say “continue” to carry on your last conversation here.">
      <Icon name="wave" size={20} />
      <span className="luna-talk-w">Talk</span>
    </button>
  );
}
