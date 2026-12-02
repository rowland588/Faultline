import type { Ref } from 'react';
import type { VoiceState } from './speech';

interface Props {
  className: string;
  size?: 'mark' | 'stage';
  state?: VoiceState | 'thinking';
  globeRef?: Ref<HTMLSpanElement>;
  /** The word sits in the sphere. Small marks stay unnamed. */
  named?: boolean;
}

/** Luna's globe, from a quiet conversation avatar to the responsive voice stage. */
export function LunaGlobe({ className, size = 'mark', state, globeRef, named = false }: Props) {
  return <span ref={globeRef} className={`luna-globe ${className}${state ? ' is-' + state : ''}`} data-globe-size={size} aria-hidden="true">
    <span className="luna-globe-halo" />
    <span className="luna-globe-sphere" />
    {named && <span className="luna-globe-name">Luna</span>}
    <span className="luna-globe-core" />
    <span className="luna-globe-orbit orbit-one" />
    <span className="luna-globe-orbit orbit-two" />
    {size === 'stage' && <span className="luna-globe-orbit orbit-three" />}
  </span>;
}
