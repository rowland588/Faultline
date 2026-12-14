# Camera in walking conversations

On the Notes menu start a line walk, or use the full-screen walk. Say where you are and then “Luna, just listen”. Watch for the listening indicator and check your first observation.

Use Photo inside the voice screen. The microphone pauses when opening the phone camera. Return to the same walk and tap Talk. Check the saved photo count. Say “Luna, that photo shows…” to caption the latest shot. The same note can also be opened in Text.

Review photo sends the selected image and up to two recent spoken or typed observations preceding it to Luna. Review new photos with Luna opts into this for subsequent camera shots in that voice view. An unsuccessful review leaves the image available for retry. Inspect the proposed reading and explicitly choose whether to include it in reports. This updates a building draft, never a finished edition. Older photographs have to be present in the same note on this device. An interrupted or unsaved photograph cannot be recovered from the voice session.

## Exercise

Run scripts/acceptance/luna-walk-camera.mjs with the standard synthetic Vite session, then repeat with HALL=1. The browser simulates the microphone, file picker and gateway including a failed review and retry. The walkJourney tests check that only approved readings follow their own photo into both report builders. Physical device capture, background suspension and real visual accuracy still require device testing.

## Waste walk findings

Say “Luna, complete the waste walk report” in a note with evidence. With no existing draft this builds a private report directly. It never sends anything. A building report keeps its agreed audience. An already finished report stays unchanged.

Exercise a diverter build-up, a double at the prover, a visually estimated container weight and a second sighting of the same unweighed container. Check the suggested verification steps, the separate process stages and the estimate label in the investigation. No weight, hourly rate or action is generated from the check prompts. Figures a reviewer accepts from Luna’s visual suggestions remain reported readings unless independently measured. The prompts use recognised wording and cannot identify duplicate objects from images alone.

## Conversation across the walk

On a phone with camera access, Live camera uses a video-only stream inside the note. Check the listening indicator first. The app leaves existing speech recognition running. The phone or browser can still interrupt it. Capture or close releases the camera. Photo remains available as a separate route that pauses listening.

Walk so far shows corrected words, captions, approved readings and suggested checks, scoped to the open note. For automatic photo review the text context includes up to 22 entries, with the opening four retained on longer walks. An explicit repeat reference can link an unambiguous earlier load. When several are possible, specify the photo number. No image similarity match establishes identity.

Try “Luna, compare photos one and two” or “Luna, compare these two” for the latest two. That sends the two selected photos and bounded walk context for comparison. Use “Luna, use that comparison” if only one is pending, or identify the second image by number. Use “Luna, use the review for photo two” to include a single reading. A comparison is stored against its second photo. Check it before approval. Finished reports do not change. Ask “Luna, what have we found so far?” for a local summary.

The phone exercise simulates a camera with canvas video and checks the microphone survives capture, both selected images reach the simulated gateway, and approved findings persist. Run the existing walk-camera acceptance test, walk story, walk journey and investigation suites. Real hardware, speech recognition and model accuracy require separate verification. Never commit customer photos or replay records.

## Discuss the walk

Choose **Work with me** or say “Luna, work with me”. Describe what you see, then ask a follow-up without repeating her name. “What can you see on that screen?” sends the latest walk photo for a provisional interpretation. “Read photo two” selects an earlier picture. Automatic review is a separate switch. Use “Just listen” for quiet capture. “Include that in the report” keeps the previous suggestion separate from observations and actions.

Run scripts/acceptance/luna-walk-partner.mjs with the local acceptance server to check the voice transitions with simulated speech and model responses. Use a real phone to verify recognition in production noise and compare actual model readings with the original displays.

## Starting from chat
Walk with Luna opens a new voice walk with discussion enabled. Walk notes opens the existing capture workflow. A direct request such as “I’m going on a waste walk” opens a fresh walk. A typed request stays in text. The voice screen shows up to 24 recent turns, including local photo previews. Text opens the full conversation. Automatic photo review stays optional. The transcript view does not change PDF contents.
