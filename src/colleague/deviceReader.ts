import {useEffect, useRef, useState} from 'react';
import {playbackHelp} from './voice';

// Workspace text stays on the existing browser speech path. No cloud
// speech request is made for a private plan, slide or answer key.
export function useDeviceReader(scope?: string) {
  const active = useRef<SpeechSynthesisUtterance>();
  const [issue, setIssue] = useState('');
  const stop = () => {
    const u = active.current;
    active.current = undefined;
    if (!u) return;
    u.onend = u.onerror = null;
    window.speechSynthesis?.cancel();
  };
  useEffect(() => {
    setIssue('');
    return stop;
  }, [scope]);
  function say(text: string) {
    stop();
    setIssue('');
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      setIssue(playbackHelp);
      return;
    }
    try {
      synth.cancel();
      if (synth.paused) synth.resume();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      u.volume = 1;
      active.current = u;
      u.onend = () => { if (active.current === u) active.current = undefined; };
      u.onerror = e => {
        if (active.current !== u) return;
        active.current = undefined;
        if (e.error !== 'interrupted' && e.error !== 'canceled') setIssue(playbackHelp);
      };
      synth.speak(u);
    } catch {
      active.current = undefined;
      setIssue(playbackHelp);
    }
  }
  return {say, stop, issue};
}
