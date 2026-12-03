import type { Ref } from 'react';
import type { VoiceState } from './speech';

interface Props {
  className: string;
  size?: 'mark' | 'stage';
  state?: VoiceState | 'thinking';
  globeRef?: Ref<HTMLSpanElement>;
}

/** Luna's globe. The app is her name; the sphere does not write it. */
export function LunaGlobe({ className, size = 'mark', state, globeRef }: Props) {
  return <span ref={globeRef} className={`luna-globe ${className}${state ? ' is-' + state : ''}`} data-globe-size={size} aria-hidden>
    <span className="luna-globe-halo" />
    <span className="luna-globe-sphere" />
    <span className="luna-globe-core" />
    <span className="luna-globe-orbit orbit-one" />
    <span className="luna-globe-orbit orbit-two" />
    {size === 'stage' && <span className="luna-globe-orbit orbit-three" />}
  </span>;
}
