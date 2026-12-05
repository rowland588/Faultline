import { LunaGlobe } from './LunaGlobe';
import { setAiMode } from './aiMode';
import './lunaPaused.css';

export function LunaPaused() {
  return (
    <section className="luna-paused" data-ai-off aria-labelledby="luna-paused-title">
      <LunaGlobe className="luna-paused-orb" />
      <h1 id="luna-paused-title">Luna</h1>
      <p>AI is paused on this device.</p>
      <button type="button" className="btn btn-primary" onClick={() => setAiMode(true)}>Resume Luna</button>
    </section>
  );
}
