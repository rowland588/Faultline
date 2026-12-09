/* The walk controls. Stop, Continue and Photo stay on the note, large enough for one hand.
 * Stop pauses her replies and keeps the microphone. Continue lets her answer again. Photo opens
 * the phone camera without leaving the note. */

import { Icon } from '../ui/Icon';
import { walkStatus, type WalkVoiceMode } from './liveWalk';

export function LiveWalkBar({ mode, onStop, onContinue, onPhoto }: {
  mode: WalkVoiceMode;
  onStop: () => void;
  onContinue: () => void;
  onPhoto: () => void;
}) {
  const status = walkStatus(mode);
  const quiet = mode !== 'replying';
  return (
    <div className="walk-live" data-live-walk={mode}>
      {status ? <p className="ai-state is-listening" role="status" data-walk-status>{status}</p> : null}
      <div className="walk-live-btns" role="group" aria-label="Walk">
        <button type="button" className={'btn' + (quiet ? '' : ' btn-primary')} data-walk-stop aria-pressed={mode === 'paused'} onClick={onStop}>
          <Icon name="stop" size="1.1em" />Stop
        </button>
        <button type="button" className={'btn' + (quiet ? ' btn-primary' : '')} data-walk-continue onClick={onContinue}>
          Continue
        </button>
        <button type="button" className="btn" data-walk-photo onClick={onPhoto}>
          <Icon name="camera" size="1.1em" />Photo
        </button>
      </div>
    </div>
  );
}
