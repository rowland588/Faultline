import type { Ref } from 'react';
import type { VoiceState } from './speech';

interface Props {
  className: string;
  size?: 'mark' | 'stage';
  state?: VoiceState | 'thinking';
  globeRef?: Ref<HTMLSpanElement>;
}

/** Luna's globe. A small mark stays quiet. The stage globe says the line. */
export function LunaGlobe({ className, size = 'mark', state, globeRef }: Props) {
  const stage = size === 'stage';
  return <span ref={globeRef} className={`luna-globe ${className}${state ? ' is-' + state : ''}`} data-globe-size={size} aria-hidden={stage ? undefined : true}>
    <span className="luna-globe-halo" aria-hidden />
    <span className="luna-globe-sphere" aria-hidden />
    <span className="luna-globe-core" aria-hidden />
    <span className="luna-globe-orbit orbit-one" aria-hidden />
    <span className="luna-globe-orbit orbit-two" aria-hidden />
    {stage && <span className="luna-globe-orbit orbit-three" aria-hidden />}
    {stage && <span className="luna-globe-gleam" aria-hidden />}
    {stage && <span className="luna-globe-motes" aria-hidden />}
    {stage && <span className="luna-globe-name luna-globe-future"><span>I am</span><span>the future</span></span>}
  </span>;
}
