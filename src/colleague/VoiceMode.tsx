import {partnerOn} from './walkPartner';
import {VoiceThread} from './VoiceThread';
import type {ColleagueTurn} from './conversation';
import { LunaGlobe } from './LunaGlobe';
/* THE VOICE CONVERSATION — AI Mode's own conversation, spoken (9 November; docs/VOICE.md).
 *
 * Rowland: "a dedicated immersive voice screen … a distinctive central animated visual that communicates the assistant's state …
 * Keep the experience simple." One screen over the conversation, never a second assistant: what is heard goes into the same
 * conversation through the same Send, the reply comes from the same gateway with the same capabilities and is written in the chat
 * as ever; here it is also said. The orb is the state — its colour and movement set by the state the screen holds
 * (colleague/speech voiceStep) and moved by real events only: each piece of words the recogniser gives, each word the phone's voice
 * says (onPulse). Light, as every Faultline screen: no words on a dark fill.
 *
 * Controls: the orb (tap — talk, or interrupt while it speaks), Mute, Interrupt, Chat (back to the text, the conversation kept),
 * End, and the voice settings in a sheet. What the phone cannot do (pick the speaker, listen with the screen off) is said, not
 * offered. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { onPlaybackIssue, onPulse, speak, prefersLunaVoice } from './voice';
import { armLunaVoice, useLunaReady, warmLunaAudio } from './lunaSpeak';
import { voiceHeardHint, voiceStatus, type VoiceState } from './speech';
import { useConfirmEnd, useLastHeard } from './endConfirm';

/** A sample in her settings — units, a range, a figure and a question, said the way she says them (colleague/delivery). */
const SAMPLE = 'Line 2A ran at 58 ppm for 42 min, about 3 short of target. The film jams cost us £1,273 last week. Shall I time the next stops with you?';
function usePlaybackIssue() {
  const [issue, setIssue] = useState('');
  useEffect(() => onPlaybackIssue(setIssue), []);
  return issue;
}
import { ON_DEVICE_SAID, installOnDevice, isNatural, onDeviceStatus, recommendedVoiceUri, useDeviceVoices, type AudioRoute, type OnDevice, type VoicePrefs } from './voicePrefs';

export interface VoiceModeProps {
  saveMarks?:import('./VoiceThread').SavePhotoMarks;
  turns?:readonly ColleagueTurn[];
  walkCamera?: React.ReactNode;
  state: VoiceState;
  title: string;
  /** What is being heard now (the person's words), or '' */
  heard: string;
  /** What Faultline is saying or last said. */
  saying: string;
  /** A line about something that went wrong or changed (a headset gone, the microphone refused) — '' when none. */
  note: string;
  route: AudioRoute;
  prefs: VoicePrefs;
  setPrefs: (p: Partial<VoicePrefs>) => void;
  /** Bumped by the screen each time the recogniser gives words — the orb moves with the person's voice. */
  heardTick: number;
  /** Whether a card waits for a yes — said, with the words that answer it. */
  cardWaiting: boolean;
  /** A note is taking speech down. The screen says so. She does not answer each phrase. */
  takingDown?: boolean;
  onTap: () => void;
  onInterrupt: () => void;
  onMute: () => void;
  onChat: () => void;
  onEnd: () => void;
  /** Beside a page, or with Luna parked while the person works elsewhere (docs/LUNA-WORKSPACE.md W6): a bar at the foot of the
   *  screen over whatever page is open — the orb small, the words, Mute, Talk or Interrupt, Full screen, End — so the work stays in
   *  view while talking. Drawn outside Luna's own box (a portal), so it shows wherever she is. Full screen is the immersive voice. */
  bar?: boolean;
}

const BARS = 28;

export function VoiceMode(p: VoiceModeProps) {
  const note = usePlaybackIssue() || p.note;
  const orb = useRef<HTMLSpanElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const level = useRef(0);
  const history = useRef<number[]>(Array(BARS).fill(0));
  const [settings, setSettings] = useState(false);
  /* the bar opened full screen (W6) — Chat or Escape puts it back to the bar */
  const [full, setFull] = useState(false);
  /* the full screen drawn over everything from the bar (outside Luna's box), else where it always was */
  const wrap = (el: React.ReactElement) => (p.bar ? createPortal(el, document.body) : el);

  /* the level is raised by events — a word heard, a word said — and falls away between them; the frame only draws it */
  const bump = (n: number) => { level.current = Math.min(1, level.current + n); };
  useEffect(() => onPulse(() => bump(0.55)), []);
  useEffect(() => { if (p.heardTick) bump(0.5); }, [p.heardTick]);
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (t: number) => {
      const dt = Math.min(64, t - last); last = t;
      level.current = Math.max(0, level.current - dt / 520);
      acc += dt;
      if (acc >= 50) { acc = 0; history.current = [...history.current.slice(1), level.current]; }
      const el = orb.current;
      if (el) el.style.setProperty('--lvl', level.current.toFixed(3));
      const b = bars.current;
      if (b) history.current.forEach((v, i) => (b.children[i] as HTMLElement | undefined)?.style.setProperty('--h', Math.max(0.06, v).toFixed(3)));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || settings) return; if (p.bar && full) setFull(false); else p.onEnd(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [p, settings, full]);

  const speaking = p.state === 'speaking' || p.state === 'preparing';
  const live = p.state === 'listening' || p.state === 'transcribing' || p.state === 'interrupted';
  const working=p.takingDown&&partnerOn(p.turns||[]);
  const said = working&&live&&!p.cardWaiting?'Listening':voiceStatus(p.state, !!p.takingDown, p.cardWaiting && !speaking);
  const hint = working?'':voiceHeardHint(!!p.takingDown);
  const liveWord = p.takingDown ? 'Done' : 'Done — answer';
  const words = live ? p.heard : p.saying;
  const recent=p.turns?.filter(t=>!t.struck&&!t.answering);
  const latest=recent?.[recent.length-1];
  const duplicate=!!words&&latest?.kind==='reply'&&latest.text===words&&!live;
  const muted = p.state === 'idle';
  const muteIcon = muted ? 'mic' : 'stop';
  const confirmedEnd = useConfirmEnd(p.onEnd);
  const end = p.takingDown ? { label: 'Finish walk', armed: false, press: p.onEnd } : confirmedEnd;
  const lastHeard = useLastHeard(p.heard);
  if (p.bar && !full) {
    return createPortal(
      <div className="vm-bar" data-voice-mode data-voice-bar data-voice-state={p.state} role="region" aria-label="Voice conversation with Luna">
        <button type="button" className="vm-bar-orb" onClick={speaking ? p.onInterrupt : p.onTap} aria-label={speaking ? 'Interrupt Luna' : p.state === 'idle' ? 'Talk' : 'Luna is listening'} data-voice-orb>
          <LunaGlobe className="vm-orb" state={p.state} globeRef={orb} />
        </button>
        <div className="vm-bar-w">
          <p className="vm-bar-s" role="status" aria-live="polite" data-voice-said>{said}</p>
          <p className={'vm-bar-words' + (live ? ' is-heard' : '')} data-voice-words>{words || (live ? hint : p.title)}</p>
          {note && <p className="vm-note" role="alert" data-voice-note>{note}</p>}
        </div>
        <div className="vm-bar-acts">
          {!muted && <button type="button" className="vm-bar-b" onClick={p.onMute} aria-pressed={false} data-voice-mute aria-label="Mute" title="Mute"><Icon name={muteIcon} size="1.15em" /></button>}
          <button type="button" className="vm-bar-b is-main" onClick={speaking ? p.onInterrupt : muted ? p.onMute : p.onTap} disabled={p.state === 'processing'} data-voice-main {...(muted ? { 'data-voice-mute': '' } : {})}>
            <Icon name={speaking ? 'stop' : 'mic'} size="1.15em" /><span>{speaking ? 'Interrupt' : p.state === 'processing' ? 'Thinking…' : live && p.heard.trim() ? 'Done' : live ? 'Listening' : 'Talk'}</span>
          </button>
          <button type="button" className="vm-bar-b" onClick={() => setFull(true)} data-voice-full aria-label="Voice full screen" title="Full screen"><Icon name="arrowUp" size="1.15em" /></button>
          <button type="button" className={'vm-bar-b is-end' + (end.armed ? ' is-armed' : '')} onClick={end.press} data-voice-end aria-label={p.takingDown ? 'Finish walk' : end.armed ? 'Tap again to end the voice conversation' : 'End the voice conversation'} title={end.label}><Icon name="close" size="1.15em" />{end.armed && <span>{end.label}</span>}</button>
        </div>
      </div>,
      document.body,
    );
  }
  // Talk keeps the globe in place across turns. The walk still needs
  // its running record and camera, even when entered from a typed chat.
  if (!p.takingDown && !partnerOn(p.turns || [])) {
    const action = speaking ? 'Interrupt Luna' : muted ? 'Talk' :
      live && p.heard.trim() ? 'Done — answer' : live ? 'Luna is listening' : said;
    const caption = live ? p.heard.trim() : '';
    const toChat = () => { if (p.bar && full) setFull(false); else p.onChat(); };
    return wrap((
      <div className="vm vm-focus" data-voice-mode data-voice-state={p.state} role="dialog" aria-modal="true" aria-label="Voice conversation with Luna">
        <button type="button" className="vf-options" aria-label="Voice settings" aria-haspopup="dialog"
          title="Photos, conversation and voice settings" onClick={() => setSettings(true)}>
          <Icon name="more" size={24}/>
        </button>
        <div className="vf-stage">
          <button type="button" className="vm-orb-b" data-voice-orb data-voice-main aria-label={action}
            disabled={p.state==='processing'} onClick={speaking?p.onInterrupt:muted?p.onMute:p.onTap}>
            <LunaGlobe className="vm-orb" size="stage" state={p.state} globeRef={orb}/>
          </button>
          <div className="vf-feedback">
            <p className="vm-state" role="status" aria-live="polite" data-voice-said>{said}</p>
            {note ? <p className="vm-note" role="alert" data-voice-note>{note}</p> :
              <p className="vf-caption" data-voice-words>{caption || (speaking ? 'Tap to interrupt' : '')}</p>}
          </div>
        </div>
        <footer className="vf-actions">
          <button type="button" onClick={toChat} data-voice-chat aria-label="Text — read and type the conversation" title="Back to chat">
            <Icon name="list" size={23}/>
          </button>
          <button type="button" onClick={p.onMute} aria-pressed={muted} data-voice-mute aria-label={muted?'Resume microphone':'Mute'} title={muted?'Resume microphone':'Mute'}>
            <Icon name="mic" size={23}/>
          </button>
          <button type="button" className="vf-end" onClick={end.press} data-voice-end aria-label={end.armed?'Tap again to end the voice conversation':'End the voice conversation'} title={end.label}>
            <Icon name="close" size={24}/>
            {end.armed && <span role="status">{end.label}</span>}
          </button>
        </footer>
        <Sheet open={settings} onClose={()=>setSettings(false)} title="Voice settings">
          {p.walkCamera}
          {!!recent?.length && <details className="vf-recent"><summary>Recent conversation</summary>
            <VoiceThread turns={recent} saveMarks={p.saveMarks}/>
          </details>}
          <VoiceSettings prefs={p.prefs} setPrefs={p.setPrefs} route={p.route}/>
        </Sheet>
      </div>
    ));
  }
  return wrap((
    <div className={recent?.length ? "vm vm-thread":"vm"} data-voice-mode data-voice-state={p.state} role="dialog" aria-modal="true" aria-label="Voice conversation with Luna">
      <header className="vm-top">
        <div className="vm-top-main">
          <p className="vm-eyebrow"><Icon name="spark" size={13} />VOICE</p>
          <p className="vm-title">{p.title}</p>
        </div>
        <button type="button" className="vm-icon" aria-label="Voice settings" title="Voice settings" onClick={() => setSettings(true)}><Icon name="pencil" size="1.15em" /></button>
      </header>

      <div className="vm-stage">
        <button type="button" className="vm-orb-b" onClick={speaking ? p.onInterrupt : p.onTap} aria-label={speaking ? 'Interrupt Luna' : p.state === 'idle' ? 'Talk' : 'Luna is listening'} data-voice-orb>
          <LunaGlobe className="vm-orb" size="stage" state={p.state} globeRef={orb} />
        </button>
        <p className="vm-state" role="status" aria-live="polite" data-voice-said>{said}</p>
        <div className={'vm-wave' + (live ? ' is-in' : speaking ? ' is-out' : '')} ref={bars} aria-hidden>
          {Array.from({ length: BARS }, (_, i) => <span key={i} />)}
        </div>
        {recent&&<VoiceThread turns={recent} saveMarks={p.saveMarks}/>}
        <p hidden={duplicate} className={'vm-words' + (live ? ' is-heard' : '')} data-voice-words>{words || (live ? hint : '')}</p>
        {!live && !recent?.length && lastHeard && <p className="vm-last sub" data-voice-last-heard>Luna heard: “{lastHeard}”</p>}
        {note && <p className="vm-note" role="alert" data-voice-note>{note}</p>}
      </div>

      {p.walkCamera}
      <footer className="vm-acts">
        {!muted && (
          <button type="button" className="vm-act" onClick={p.onMute} aria-pressed={false} data-voice-mute>
            <Icon name={muteIcon} size="1.25em" /><span>Mute</span>
          </button>
        )}
        <button type="button" className="vm-act is-main" onClick={speaking ? p.onInterrupt : muted ? p.onMute : p.onTap} disabled={p.state === 'processing'} data-voice-main {...(muted ? { 'data-voice-mute': '' } : {})}>
          <Icon name={speaking ? 'stop' : 'mic'} size="1.35em" /><span>{speaking ? 'Interrupt' : p.state === 'processing' ? 'Thinking…' : live && p.heard.trim() ? liveWord : live ? 'Listening' : 'Talk'}</span>
        </button>
        <button type="button" className="vm-act" onClick={() => { if (p.bar && full) { setFull(false); return; } p.onChat(); }} data-voice-chat aria-label="Text — read and type the conversation"><Icon name="list" size="1.25em" /><span>Text</span></button>
        <button type="button" className={'vm-act is-end' + (end.armed ? ' is-armed' : '')} onClick={end.press} data-voice-end aria-label={p.takingDown ? 'Finish walk' : end.armed ? 'Tap again to end the voice conversation' : 'End the voice conversation'}><Icon name="close" size="1.25em" /><span>{end.label}</span></button>
      </footer>

      <Sheet open={settings} onClose={() => setSettings(false)} title="Voice settings">
        <VoiceSettings prefs={p.prefs} setPrefs={p.setPrefs} route={p.route} />
      </Sheet>
    </div>
  ));
}

/** The few settings that matter, each saying what this phone offers. */
export function VoiceSettings({ prefs, setPrefs, route }: { prefs: VoicePrefs; setPrefs: (p: Partial<VoicePrefs>) => void; route: AudioRoute }) {
  const issue = usePlaybackIssue();
  const voices = useDeviceVoices();
  const [local, setLocal] = useState<OnDevice>('unknown');
  useEffect(() => { void onDeviceStatus().then(setLocal); }, []);
  const english = voices.filter(v => /^en/i.test(v.lang));
  const shown = english.length ? english : voices;
  const recommended = recommendedVoiceUri(shown);
  const luna = useLunaReady();
  const hers = luna && prefersLunaVoice(prefs.voiceURI);
  useEffect(() => { void armLunaVoice(); }, []);
  return (
    <div className="vm-set" data-voice-settings>
      <label className="vm-set-row">
        <span className="vm-set-k">Luna’s voice</span>
        {shown.length || luna ? (
          <select className="input" value={hers ? '' : (prefs.voiceURI ?? '')} onChange={e => { warmLunaAudio(); setPrefs({ voiceURI: e.target.value || undefined }); }} data-voice-pick>
            <option value="">{luna ? 'Luna — her own voice' : recommended ? 'Her recommended voice (British English)' : 'British English, the phone’s own'}</option>
            {shown.map(v => <option key={v.uri} value={v.uri}>{v.name} — {v.lang}{v.uri === recommended ? ' · recommended' : ''}{isNatural(v) ? ' · natural' : ''}{v.local ? '' : ' (needs signal)'}</option>)}
          </select>
        ) : <span className="sub">This phone lists no voices yet — Luna uses its default voice.</span>}
      </label>
      <label className="vm-set-row">
        <span className="vm-set-k">How fast it speaks — {prefs.rate.toFixed(2)}×</span>
        <input type="range" min={0.8} max={1.3} step={0.05} value={prefs.rate} onChange={e => setPrefs({ rate: Number(e.target.value) })} data-voice-rate />
      </label>
      <label className="vm-set-row">
        <span className="vm-set-k">How high her voice sits — {prefs.pitch === 1 ? 'the voice’s own' : `${prefs.pitch.toFixed(2)}×`}</span>
        <input type="range" min={0.9} max={1.1} step={0.02} value={prefs.pitch} onChange={e => setPrefs({ pitch: Number(e.target.value) })} data-voice-pitch />
      </label>
      <div className="vm-set-row">
        <button type="button" className="btn" onClick={() => { warmLunaAudio(); speak(SAMPLE); }} data-voice-sample>Hear her with these settings</button>
        {issue && <p role="alert">{issue}</p>}
        <span className="sub">{hers
          ? 'Quiet replies are boosted automatically. If Luna’s voice is unavailable, she tries the device voice.'
          : 'The voice itself is your device’s — its engine decides how human it sounds. British English female voices are listed first; the one marked recommended is what Luna picks when you leave the choice on her default.'}</span>
      </div>
      <div className="vm-set-row" role="group" aria-label="How long it waits when you pause">
        <span className="vm-set-k">When you pause to think, it waits</span>
        <div className="vm-chips">
          {(['short', 'normal', 'long'] as const).map(k => <button key={k} type="button" className={'chip' + (prefs.pause === k ? ' is-on' : '')} aria-pressed={prefs.pause === k} onClick={() => setPrefs({ pause: k })} data-voice-pause={k}>{k === 'short' ? 'A moment' : k === 'normal' ? 'Two seconds' : 'Longer'}</button>)}
        </div>
      </div>
      <div className="vm-set-row" role="group" aria-label="Talk over Luna">
        <span className="vm-set-k">Talk over Luna while she speaks</span>
        <div className="vm-chips">
          {(['on', 'headset', 'off'] as const).map(k => <button key={k} type="button" className={'chip' + (prefs.talkOver === k ? ' is-on' : '')} aria-pressed={prefs.talkOver === k} onClick={() => setPrefs({ talkOver: k })} data-voice-talkover={k}>{k === 'headset' ? 'Headset only' : k === 'on' ? 'Hands-free' : 'Tap to interrupt'}</button>)}
        </div>
        <span className="sub">On the phone’s speaker Luna can hear herself, so tapping is safer; with a headset you can just talk.</span>
      </div>
      <div className="vm-set-row">
        <span className="vm-set-k">Where your words are written down</span>
        <span className="sub" data-voice-ondevice={local}>{ON_DEVICE_SAID[local]}</span>
        {local === 'available' && <label className="vm-tick"><input type="checkbox" checked={prefs.onDevice} onChange={e => setPrefs({ onDevice: e.target.checked })} /> Write them down on the phone itself</label>}
        {local === 'downloadable' && <button type="button" className="btn" onClick={() => void installOnDevice().then(ok => { if (ok) { setLocal('available'); setPrefs({ onDevice: true }); } })}>Fetch the phone’s model</button>}
      </div>
      <div className="vm-set-row">
        <span className="vm-set-k">Where you hear Luna</span>
        <span className="sub" data-voice-route>{route.headset ? `Through ${route.name ?? 'your headset'} — check your device output.` : route.known ? 'Check your selected audio output.' : 'Check the selected output and make sure your browser tab is unmuted.'} Luna cannot pick the speaker. Check your device sound settings.</span>
      </div>
      {/Android/i.test(navigator.userAgent) && prefs.talkOver === 'on' && <p className="sub">On speaker, say “Luna, stop” to interrupt. When she finishes, speak normally.</p>}
      <p className="sub vm-set-limit">Luna listens only while this screen is on and in front. Nothing of your voice is recorded or kept — only the words, in the conversation.</p>
    </div>
  );
}
