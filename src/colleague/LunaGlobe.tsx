import type { Ref } from 'react';
import type { VoiceState } from './speech';

interface Props {
  className: string;
  size?: 'mark' | 'stage';
  state?: VoiceState | 'thinking';
  globeRef?: Ref<HTMLSpanElement>;
}

/** Luna's globe. A small mark stays quiet. The stage globe is the instrument, and it writes nothing. */
export function LunaGlobe({ className, size = 'mark', state, globeRef }: Props) {
  const stage = size === 'stage';
  return <span ref={globeRef} className={`luna-globe ${className}${state ? ' is-' + state : ''}`} data-globe-size={size} aria-hidden>
    <span className="luna-globe-halo" />
    <span className="luna-globe-sphere" />
    <span className="luna-globe-core" />
    <span className="luna-globe-orbit orbit-one" />
    <span className="luna-globe-orbit orbit-two" />
    {stage && <span className="luna-globe-orbit orbit-three" />}
    {stage && <span className="luna-globe-iris" />}
    {stage && <span className="luna-globe-gleam" />}
    {stage && <span className="luna-globe-motes" />}
  </span>;
}
