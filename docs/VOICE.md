# Voice — dictation and the two-way voice conversation (9 November)

## Talking on an Android phone speaker

While Luna speaks, say “Luna, stop” or use the interrupt control. Give the next instruction once she is listening. Recognition during loudspeaker playback handles the stop command only. The app discards late results from that session before it accepts another question. The headset-only preference retains free-form interruption when a headset is detected.

## Cloud speech and interruptions

Luna requests one MP3 sentence at a time. The server shares a seven-second deadline between sign-in verification and speech retrieval, checks the response format and carries cancellation upstream. The browser allows eight seconds for the audio to start. If startup fails it speaks the sentence with the device voice and uses that voice for the next 30 seconds. A spoken stop cancels the pending sentence or the playing audio and leaves the microphone available.

The voice browser check uses a synthetic signed-in session, a delayed request and a silent MP3. It exercises interruption during loading and actual browser audio playback. Acoustic behaviour on a physical handset requires a device check.

**2 December — Luna’s own voice.** When `XAI_API_KEY` is set, replies are spoken with the library voice `luna` (`/api/luna-speak`, signed-in only). The key is not in the browser. Speed still follows the existing delivery. Pitch stays with the phone’s voice. If the server has no key, the person has picked a phone voice, or a sentence fails, she uses `speechSynthesis` as before.

**25 November — interrupting Luna.** Conversation listens during playback on speakers and headsets by default. Say “Luna, stop” to silence her and leave the microphone ready, or speak a new question to take the floor. A recognised command stays out of the chat. The first distinct words on speakers interrupt playback. On a recognised headset speech onset can silence it sooner. Voice settings also offer headset-only or tap-to-interrupt. The browser and device still supply speech recognition.


**25 November — spoken navigation.** “Luna, open Projects, go to [project name], open it” searches the projects in the current customer scope and opens one match. “Open Projects” then “Go to [name], open it” works as a follow-up. Factory, Lines, Projects, Tools, Actions and Problems can be opened by name. Luna says what she opened; ambiguous or missing projects lead to Projects with a clear reply. The voice bar stays available over the destination on desktop and phone. These short routes are handled by the app from its own records, with no AI request or change to a record.

Rowland, 9 November: *"We are evolving one assistant … Functionality A — microphone input within the existing chat …
Functionality B — full two-way voice conversation … It must not create a new conversation engine … The user primarily accesses
Faultline on a Samsung Android phone."*

Not to be confused with `docs/VIDEO.md` (the video study) or the forms' voice note (`api/voice`, Gemini — unrelated and untouched).

## 1. What was already there

AI Mode (`screens/AiModeScreen`, `docs/AI-MODE.md`) already had:

- **The microphone in the box** — `tools/talk/hearing` `Ear` over the browser's Web Speech API (`SpeechRecognition`), British
  English, words written into the box as they are said (interim and final), then Send. Line Talk's own hearing, proved by
  `line-talk.mjs`.
- **Speak replies** — `colleague/voice` over the browser's `speechSynthesis` (on Android, the phone's text-to-speech engine),
  British English first, markdown taken out.
- **Conversation** (Phase 4, `colleague/floor`) — after a reply is spoken the microphone opens again; the screen kept on (Wake
  Lock); a headset's button (Media Session) starts, sends and stops; barge-in (words heard while speaking stop it); a write card
  answered by "yes, do it" / "not now", matched in code; *Before you walk the floor* checks.

What it did **not** have: the end of a turn found by itself (the person pressed Send or the headset button), a dedicated voice
screen with its states, the reply said sentence by sentence as it is written, voice and speed and pause settings, a cancel for
dictation, telling its own voice from the person's, talk-over with a headset, and a reply written for the ear.

## 2. The decision — the web app, not a native Android wrapper (yet)

| | Web app (Chrome on Android) | Native bridge (Capacitor + an Android plugin) |
|---|---|---|
| Recognition | `SpeechRecognition` — in Chrome on Android, Google's speech service; on-device where Chrome offers it (`SpeechRecognition.available({processLocally})`, Chrome 139+, detected at run time) | `android.speech.SpeechRecognizer` — the device's default service (Samsung's or Google's), `EXTRA_PREFER_OFFLINE`, `isOnDeviceRecognitionAvailable` |
| Speech | `speechSynthesis` — the phone's own TTS engine (Samsung's or Google's) and its voices | `TextToSpeech` — the same engine, plus audio focus and `UtteranceProgressListener` |
| Bluetooth | follows the phone's routing — a connected headset plays Faultline; the headset's microphone is the phone's choice; no page can pick either | can request SCO / communication device routing |
| Screen off / background | **not possible** — a page stops listening when the phone locks or another app is in front | possible with a foreground service and its notification |
| Delivery | live the moment `main` is built — the same app, the same updates | an APK built, signed and installed or published; a second release path for every change |
| Effort and risk | done on the existing engine, testable here | a new build chain (Android SDK, Gradle, signing) that cannot be built or tested in this environment, and no Samsung phone to prove it on |

**Chosen: the web app**, because it reaches Rowland's phone today with no second app or release path, uses the phone's own
recognition and voices, and every part of it can be tested here. Its two real limits are said on the screen, never hidden:
**no listening with the screen off**, and **the phone, not Faultline, decides the speaker and microphone** (a connected headset is
used when the phone routes to it).

**When to add the native bridge:** if Rowland's physical tests show that (a) he needs Faultline to listen with the phone in a pocket
and the screen off, or (b) Chrome on his Samsung will not use his headset's microphone. The voice layer is built so that this is an
addition, not a rewrite: everything the screen needs goes through four seams — the `Ear` (start, stop, words heard, trouble), the
voice (`speak`, `queueStart/queuePush/queueClose`, `stopSpeaking`, `onSpeaking`, `onPulse`), `colleague/voicePrefs` (voices,
on-device status, audio route) and the states (`colleague/speech` `voiceStep`). A Capacitor plugin would implement those same seams
over `SpeechRecognizer` and `TextToSpeech`; the voice screen, the turn-taking, the conversation engine and the gateway would not
change.

## 3. What was built

**Functionality A — dictation in the chat.** The box's microphone (as before) now shows *Listening…* with **Cancel** (the box put
back as it was) and **Done** (the words left to edit), then Send through the same conversation. No recognition in this browser,
a refusal, a busy microphone or no signal are each said in words with the keyboard's own microphone as the way round.

**Functionality B — the voice conversation** (`colleague/VoiceMode`, opened by the box's **Voice** button):

- **One engine.** What is heard goes into the same conversation through the same `send()`; the reply comes from the same gateway
  with the same capabilities, permissions and threads, and is written in the chat as ever. The request carries `spoken: true`, so
  the colleague answers for the ear (`SPOKEN_NOTE` in `tools/colleague/colleagueAssist`: two to four short sentences, the most
  important first, no lists or ids, one question at most). Chat closes the screen; Voice again resumes the same conversation.
- **The states** (`colleague/speech` `VOICE_STATES`): idle · initialising · listening · transcribing · processing · preparing ·
  speaking · interrupted · recovering · error · ended — moved only by real events (`voiceStep`): the recogniser starting and giving
  words, the end of the turn, the gateway's words, the voice starting and ending, a tap, a trouble.
- **The end of a turn** (`turnEnd`): nothing still forming, and quiet for the pause the person chose (a moment · two seconds ·
  longer); **longer after a word a sentence does not end on** ("…and", "…so the", "um"), shorter after a whole short answer ("yes",
  "stop"). The silence is measured from the recogniser's last words — never a decorative timer.
- **Said sentence by sentence** (`nextChunks`, the voice's queue): each round's finished sentences are said while the colleague is
  still working; `forSpeech` takes out markdown, ids, links, JSON, the *Suggestions* line and step names.
- **Interruption**: the orb or **Interrupt** stops the voice at once and every piece waiting with it (one `stopSpeaking`), then
  listens; by default the microphone stays open while Faultline speaks, so the person can just talk over it —
  words that are Faultline's own voice coming back (`isEcho`) are ignored. "Stop" said alone clears; "end the conversation" ends.
- **The screen**: an orb in the middle whose movement is the state — breathing while listening, a turning arc while thinking,
  pulsing with each word said (the voice's boundary events) — the state in words under it, a waveform from the same events, the
  words heard or being said, a note when something changes (a headset gone, the microphone refused, out of sight), and four presses:
  Mute · Talk / Interrupt · Chat · End. Light, as every Faultline screen.
- **Settings** (on this device only, `faultline.voice`): the phone's own voices (each saying if it needs signal), speed, how long
  a pause is waited, talk over (hands-free · headset only · tap to interrupt), writing words down on the phone itself where Chrome offers it
  (with *Fetch the phone's model* when it can be downloaded), and where the sound goes — said, not picked.
- **On the floor**: the screen kept on and the headset's button taken while the voice screen is open (as Conversation does); a
  headset paired or dropped said; out of sight — paused and said, carried on with a tap.
- **Said as it is written (11 November)**: the reply is streamed from the gateway (docs/AI-MODE.md §4, As it is written), so the
  first sentence is spoken while Claude is still writing the rest — `nextChunks` hands each finished sentence to the queue as the
  words grow, and the rest once the answer is complete, nothing twice. `voice.mjs` B5b proves the first sentence said before the
  final event goes.
- **Hello in the app (26 November):** a spoken or typed hello is answered in the app (`colleague/hello`) so the first words start
  without a gateway wait; `warmVoice` still wakes the synth on Luna’s page. Remaining small talk still streams from Haiku.
- **Faster first words, phone PWA (24 November):** the first spoken phrase is not joined to the next (`delivery` `phrases`), so
  the engine starts at once — except a one-word stub (“Yes.”), which still joins the next sentence so it is not said alone, and
  never cut at e.g. or 2.5; `warmVoice` lists voices and `resume()`s Chrome’s paused synth when Luna’s page loads and before each
  utterance; on-device voices (`localService`) and Samsung / high-quality names rank above a network voice. No external TTS.
  **Natural feminine Luna** (`docs/LUNA-PRODUCT.md` §4): prefer the device’s own female British voice; she talks as a colleague,
  not a report. Do not add a character or an external TTS to “sound more female”.
  **MediaSession is still fully cleared on leave** (`floor` `clearMediaSession`) — metadata, handlers and the silent loop — so
  Android’s notification drops. Do not regress that path.

### Luna does not hear herself (10 November)

Rowland, 10 November: *"When the AI speaks it hears its own voice, this then causes issues."* Three causes, each fixed:

- **The phone's own microphone was taken for a headset.** Android names its built-in microphone *Headset earpiece* (and
  *Speakerphone*); the headset test matched the word, so *With a headset* (the default) kept the microphone open while Luna spoke
  through the phone's speaker. Now a device is a headset only when its name says so and is not the phone's own (`voicePrefs`
  `isHeadset` — earpiece, speaker, built-in, internal, default are never one). On the speaker the microphone is closed while she
  speaks; tap to interrupt, as the setting has always said.
- **Her words were checked against the one sentence being said.** A phone hands its recogniser's words over late — a sentence
  said a moment ago still arriving while the next is spoken, or after she has stopped. Now everything she said in the last minute
  is kept (`voice` `saidLately`) and words heard while she speaks, or within 2.5 s after (`ECHO_TAIL_MS`), are checked against
  all of it — in the voice screen and in Conversation alike. Just after she stops, only her own phrasing (a run of three or more
  of her words in her order, or her very last words) counts as hers (`speech` `isEchoTail`), so a short real answer — *"the
  wrapper"* to *"the wrapper or the filler?"* — is still the person's. Words judged hers are cut from what the recogniser holds
  (`Ear.cut`), so they are never joined to what the person says next, and their end finishing a moment late is known as hers too.
- **The microphone opened the instant she stopped.** It now opens 600 ms after (`REOPEN_AFTER_MS`) — the speaker still ringing,
  the voice's end said a little early — and the voice screen says *Listening* only when it has; a mute, a tap or a new reply in
  that moment cancels it.

Proved by `src/colleague/__tests__/echo.test.ts` and `scripts/acceptance/voice.mjs` B4b (her own words fed back while she speaks
and after she stops send nothing and do not cut her off; *"the wrapper"* said just after is sent alone). Not measurable here: a
real phone's speaker in a real room — Rowland's Samsung is the test.

## 4. Conversation mode — Luna Hall (23 November, C1)

**Built:** `colleague/ConversationMode`, `#/ai/conversation` — full viewport, minimal chrome, the same voice turn-taking and cards as
Functionality B (`docs/LUNA-ROOM.md` §5). The chat thread is hidden; **Chat** reveals it. Proof: `scripts/acceptance/luna-conversation-mode.mjs`.

## 5. Privacy — where speech goes

- **The sound of the voice** goes only to the browser's speech service: in Chrome on Android, Google's (usually over the network);
  on the phone itself when on-device recognition is offered and chosen. **Faultline never receives, records or keeps audio**; no
  microphone stream is opened by Faultline itself.
- **The words** (the transcript) go to Faultline's `assist` gateway as the conversation's turns, as typed words do, and are kept in
  the conversation (the person's own records, under RLS). A note keeps those words in the chat and does not send them on until
  the person addresses Luna. The note desk has Record the room, Take a photo, a line to write, and Done for now.
  Saying “record the room” presses that same control. Stop recording stops it. Done for now leaves the note in Notes.
  Opening it again continues the same note. While the room is on, the screen says *Recording the room*.
  A line that is only a place asks once, on the screen, whether to keep it as where the person is. Yes sets the place. Not now leaves the words. The sentence alone does not.
  Faultline still does not receive, record, or keep the audio.
- **Faultline's voice** is the phone's own text-to-speech; the reply's words are not sent anywhere to be spoken.
- The Claude key stays server-side in the gateway; nothing of this changes the security model.

## 6. How it is proved

- `src/colleague/__tests__/speech.test.ts` — `forSpeech`, `speechChunks`, `nextChunks`, `turnEnd` (thinking pauses, short answers,
  a phone that never finalises), `voiceCommand`, `isEcho`, `voiceStep` (a whole turn, interrupted, muted, recovered, an error, late
  events, closed), and the voice's queue on a fake synthesis (in order, closed, one stop cutting all).
- `scripts/acceptance/voice.mjs` — in the browser with the phone's recognition and voice played by the script: dictation with
  Cancel and Done, no recognition and a refusal said; the voice conversation — listening, a pause after "and" not taken as the end,
  sent into the same conversation with `spoken: true`, the first sentences said while the next round is being worked out, nothing
  but words said, listening again by itself, interrupted at once with nothing more said, mute and unmute, "stop", a refusal as an
  error, across voice and text in one conversation, the settings kept, out of sight paused, the phone at 390.

**Not proved here — needs Rowland's Samsung** (the script plays the phone's parts): how well Chrome's recognition hears him on the
floor and through noise; which voices his phone offers and how they sound; whether his Bluetooth headset's microphone is used by
Chrome's recognition (the phone decides); what an incoming call, battery saver or a locked screen do to a session on his phone;
whether on-device recognition is offered by his Chrome version. *Before you walk the floor* (More ▾ in AI Mode) checks the
microphone, recognition, a British voice, the screen kept on and the headset's button on the phone itself.

## Delivery — sounding like a colleague, with the device's own voice (11 November)

Rowland: *"I want LUNA to sound more like a natural conversational colleague and less like a device reading text aloud … using our
existing code and existing device speech engines only … Do not pretend code can change the underlying voice's actual vocal quality."*
Nothing new is called: the voice is still the device's own text-to-speech through the browser's `speechSynthesis`.

| What | Before | Now (`colleague/delivery`, used by `colleague/voice`) |
|---|---|---|
| The words | the reply's text, markdown removed | **as a person says them** (`spokenForm`): `42 min` → 42 minutes, `58 ppm` → 58 packs a minute, `178–182 °C` → 178 to 182 degrees, `£1,273` → 1,273 pounds, `35p` → 35 pence, `2026-11-05` → 5th November 2026, `3 x 60` → 3 times 60, `Line 2A` → Line 2 A; the trade's letters said as letters (O E E, M T B F, C C P, F M E A, P P K) and its words as words (hassup, smed, D-MAIC, cue-sum, eight D, A three, five S); **LUNAR → Lunar, LUNA → Luna** (never spelled out); e.g. → for example; dashes and brackets → the commas a speaker pauses on; semicolons → full stops. Never a decade (1990s), a time (21:35), 24/7 or a code (BX-200). |
| The pieces | up to 220 characters, several sentences in one utterance | **a sentence a piece** (`phrases`): each gets the engine's own sentence intonation; a clipped one ("Got it.") joined to the next; a long one broken at a clause, never past 180 characters — below the length at which Chrome's network voices fall silent part way |
| Between pieces | the next said the instant the last ended | **a breath** (`deliveryOf` pauseAfterMs): ~200 ms after a sentence, ~120 ms after a clause, ~420 ms after a question, ~380 ms after a colon, a little longer when explaining; none after the last. She stays *speaking* through it — the screen, the echo guard and the microphone never take it for the end, and Interrupt or Stop still cuts at once (the breath's timer cleared with the queue) |
| Pace and pitch | one rate (1.02) for everything | around the person's own setting, a few percent only: a sentence with several figures **slower** (to −8%) so each is heard; a short acknowledgement a touch **quicker**; a long reply (*explaining*, from its fourth sentence) 3% slower; a question's pitch 3% higher |
| The voice | a British woman's first, else … | the same tiers, and **within a tier the system's better voice first** (`voiceRank`): Microsoft's *Natural* / *Online (Natural)* and *Neural* voices (Edge on Windows), Apple's *Enhanced*/*Premium*, Google's network voices on a computer; on the device before needing signal. A voice the person picks always wins |
| Settings | voice, speed, pause, talk-over | and **pitch** (0.9–1.1), the voice list with natural voices first and marked, and **Hear her with these settings** — a sample with units, a range, money and a question |
| Speak replies (not the voice screen) | the whole reply one utterance | the same phrases and breaths |

**What code cannot change** (the device's engine): the timbre and the quality of the voice itself; SSML is not honoured by Chrome on
Android or Windows, so there is no per-word emphasis, breath or stress mark-up — rate, pitch and volume apply to a whole utterance;
how the engine inflects a sentence; how long a phone's engine takes to start each utterance (Samsung's and Google's add their own short
gap). On Android, Chrome usually lists the voices of the phone's chosen engine (Samsung TTS or Google Speech Services) — often one or two
per language — so the best voice is the one chosen in the phone's own settings (Settings › General management › Text-to-speech), and a
voice downloaded there as "high quality" is the biggest single improvement a phone can make.

Listening and thinking say nothing (her aura shows them); a filler such as "let me look" was considered and left out — it would be the
same few words every turn, and a voice that answers within a few seconds needs none.

## Feminine colleague delivery — 23 November

Rowland: Luna's voice more **natural** and clearly **feminine** — presentation and delivery only; still the device's own engine
(`docs/DIRECTION.md` — no external TTS APIs).

| Change | Where |
|---|---|
| **British natural female first** | `colleague/delivery` `isFemaleVoice`, `isMaleVoice`, `voicePickScore`; `colleague/voice` `pickVoice` — Sonia, Google UK English Female, Hazel, Samantha and the like before George, Daniel or other male defaults; Samsung/Android still picks the phone's UK English Female when that is what the engine lists |
| **Warmer defaults** | `colleague/voicePrefs` — rate **0.98**, pitch **1.04** (new installs and when the person has not set them) |
| **More natural breaths** | `deliveryOf` — slightly longer pauses (~220 ms between sentences, ~460 ms after a question); conversational rate 0.99×; questions pitch 1.04×; short acknowledgements still a touch quicker |
| **Replies for the ear** | Gateway `SPOKEN_NOTE` (`colleagueAssist`) — warm British colleague, contractions where natural, no bullet-reading, not a stiff report voice |
| **Settings** | `VoiceMode` — the voice `pickVoice` would choose marked **· recommended**; default option "Her recommended voice (British English)" |

Timbre is still the phone's or laptop's text-to-speech engine — the biggest improvement on a Samsung remains downloading the engine's
high-quality female voice in the phone's own TTS settings.
