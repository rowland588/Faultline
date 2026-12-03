/* CONVERSATION MODE — Luna Hall full viewport (23 November, docs/LUNA-ROOM.md §5 C1): no frame, voice-first, same conversation engine. */
import { useEffect } from 'react';
import { AiModeScreen } from './AiModeScreen';
import { useAiMode } from '../colleague/aiMode';
import { useRoute } from '../state/useRoute';
import { LunaPaused } from '../colleague/LunaPaused';

export function LunaConversationScreen() {
  const route = useRoute();
  const on = useAiMode();
  useEffect(() => {
    document.documentElement.dataset.lunaHall = '1';
    return () => { delete document.documentElement.dataset.lunaHall; };
  }, []);

  if (!on) return <LunaPaused />;

  return <AiModeScreen route={route} shown hall />;
}